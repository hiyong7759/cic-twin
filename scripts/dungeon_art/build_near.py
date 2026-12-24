"""가까이 온 행인과 차만 바꿔 그릴 정교한 모형 → preview/crowd_near.bin · cars_near.bin (gzip). 멀리서는 가벼운 원형(assets/crowd.json)을 쓴다.

왜: 가벼운 원형(삼각형 1300개)은 코앞에서 얼굴과 옷 끝이 거칠다. 옷을 겹겹이 입힌 모형(nv_folk.py, 1만~2만 개)을 13 m 안쪽 몇 명에게만 쓴다.
    첫 화면이 뜬 뒤에 따로 받으므로 처음 여는 시간은 그대로다. 걷는 사람은 build_walk.py 와 같은 방법으로 12장의 점 이동을 함께 담는다.
정교한 차(nv_cars.py) → preview/cars_near.bin, 노점·자판기 같은 거리 물건(nv_props_near.py) → preview/props_near.bin 도 여기서 담는다.
실행: python build_near.py   (하나만: --folk · --cars · --props)
"""
import gzip, json, math, os, struct, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from scipy.spatial import cKDTree
from nv_common import *
import nv_props as NP
from build_crowd import KINDS, DST
from nv_folk import Folk
from build_walk import rig, pose_at, F, K


def relax(V, W, N, names, M0, org, sk, nm):
    """인형처럼 벌어진 팔을 어깨부터 내린다: 어깨에서 손까지의 기울기를 재서 몸 옆 8도까지만 남기고 돌린다. 앞뒤로 흔드는 각도는 그대로다. 가벼운 원형은 70 m 밖에서만 보여 두었다."""
    V, N = V.copy(), N.copy(); low = [n.lower() for n in names]; at = lambda i: (M0[i][:3, 3] - org) * sk
    for s in (("_l", ".l", "left"), ("_r", ".r", "right")):
        side = lambda n: n.endswith(s[:2]) or s[2] in n; arm = [i for i, n in enumerate(low) if side(n) and any(k in n for k in ("upperarm", "upper_arm", "lowerarm", "forearm", "hand", "thumb", "index", "middle", "ring", "pinky"))]
        up, hand = next(i for i in arm if "upper" in low[i]), next(i for i in arm if "hand" in low[i]); a, b = at(up), at(hand); out = math.atan2(abs(b[0] - a[0]), a[2] - b[2]); turn = max(0.0, out - math.radians(8)) * (1 if b[0] < a[0] else -1)
        k = np.clip(W[:, arm].sum(1), 0, 1); k = k * k * (3 - 2 * k); c, n = np.cos(turn * k), np.sin(turn * k); d = V - a; V[:, 0], V[:, 2] = a[0] + d[:, 0] * c - d[:, 2] * n, a[2] + d[:, 0] * n + d[:, 2] * c; N[:, 0], N[:, 2] = N[:, 0] * c - N[:, 2] * n, N[:, 0] * n + N[:, 2] * c
        print(nm, "팔", s[0], "벌어짐", round(math.degrees(out), 1), "도")
    return V, N


def main():
    low = json.load(open(DST)); sc = reset_scene(); arm, body, names, W, head = rig(); head_, blob = {"frames": F, "scale": K, "kinds": {}, "uv": {n: [round(NP.uv(n)[0], 5), round(1 - NP.uv(n)[1], 5)] for n in NP.NAMES}}, bytearray()      # glTF 는 그림 위쪽이 0
    def put(a): o = len(blob); blob.extend(a.tobytes()); blob.extend(b"\0" * (-len(blob) % 4)); return [o, a.size]
    for (nm, act, ph, sex, top, bot, hd, ext) in KINDS:
        f0, q0, M0, B, org, sk = pose_at(sc, arm, body, names, head, act, ph, sex); me = bpy.data.meshes.new_from_object(body.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(body.matrix_world)
        folk = Folk(arm, body, me, W, names, org); parts = folk.dress(nm, act, sex, top, bot, hd, ext); cols = sorted({p[2] for p in parts}); V, N, C, ix, PW = [], [], [], [], []
        for (P, T, c), (_, _, _, (rp, rw)) in zip(parts, folk.parts):      # 겹마다 매끈한 면으로, 꺾인 곳만 각지게
            q = bpy.data.meshes.new("p"); q.from_pydata(P.tolist(), [], T.tolist()); q.shade_smooth(); q.set_sharp_from_angle(angle=math.radians(62)); q.calc_loop_triangles(); cn = np.empty(len(q.loops) * 3, np.float32); q.corner_normals.foreach_get("vector", cn); cn = cn.reshape(-1, 3); key = {}
            for t in q.loop_triangles:
                for l, v in zip(t.loops, t.vertices):
                    k = (v, *np.round(cn[l] * 6).astype(int).tolist())
                    if k not in key: key[k] = len(V); V.append(P[v]); N.append(cn[l]); C.append(cols.index(c))
                    ix.append(key[k])
            d, nn = cKDTree(rp).query(np.array([P[k[0]] for k in key]) / folk.k, k=4); w = 1 / (d + .003) ** 2; w /= w.sum(1, keepdims=True); PW.append((rw[nn] * w[..., None]).sum(1))      # 뼈 무게는 그 옷이 되기 전 자리의 몸에서(손 옆 옷자락이 손에 붙지 않게)
        PW = np.vstack(PW); PW /= np.maximum(PW.sum(1, keepdims=True), 1e-6); V, N = relax(np.array(V), PW, np.array(N), names, M0, org, sk, nm); assert len(V) < 65536
        g = lambda a: np.stack([-a[:, 1], a[:, 2], -a[:, 0]], -1); L = g(np.array(low[nm]["v"])); lo = L.min(0); ext_ = float((L.max(0) - lo).max())      # 가벼운 원형과 같은 자리 행렬을 쓰도록 같은 기준으로 맞춘다
        e = {"n": len(V), "cols": cols, "q": put(np.clip(np.round((((g(V) - lo) / ext_) * .8 + .1) * 65535), 0, 65535).astype(np.uint16)), "nr": put(np.round(g(N) * 127).astype(np.int8)), "c": put(np.array(C, np.uint8)), "ix": put(np.array(ix, np.uint16))}
        if act == "walk":
            P = V / sk + org; H = np.c_[P, np.ones(len(P))]; I0 = np.linalg.inv(M0); fr = []
            for k in range(F): o = ((np.einsum("vb,bij,vj->vi", PW, f0(q0 + k / F) @ I0, H)[:, :3] - org) * sk - V) / ext_; fr.append(g(o))
            e["o"] = put(np.clip(np.round(np.stack(fr) * K) + 128, 0, 255).astype(np.uint8))
        head_["kinds"][nm] = e; print(nm, "점", len(V), "삼각형", len(ix) // 3)
    h = json.dumps(head_, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4); f = os.path.join(HERE, "preview", "crowd_near.bin"); open(f, "wb").write(gzip.compress(struct.pack("<I", len(h)) + h + bytes(blob), 9, mtime=0)); print(os.path.getsize(f) // 1024, "KB")


def props():
    """노점·오토바이·자판기·안내기·쓰레기통 → preview/props_near.bin. 전용 그림 세 장(바탕·빛·거칠기)도 같이 담는다. 점마다 틈 그늘(0~255)을 넣어 붙어 보이게 한다."""
    import io
    import nv_props_near as PN
    A = PN.paint(); head_, blob = {"kinds": {}, "img": []}, bytearray(); low = NP.props(); reset_scene()
    def put(a): a = a if isinstance(a, bytes) else a.tobytes(); o = len(blob); blob.extend(a); blob.extend(b"\0" * (-len(blob) % 4)); return o
    for im, ql in zip(A.pack(), (88, 86, 80)): b = io.BytesIO(); im.save(b, "WEBP", quality=ql, method=6); head_["img"].append([put(b.getvalue()), len(b.getvalue())])
    g = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], -1)
    for nm, sh in PN.props(A).items():
        L = g(np.array(low[nm].v)); lo = L.min(0); ext = float((L.max(0) - lo).max()); me = bpy.data.meshes.new(nm); me.from_pydata(sh.v, [], [f for f, _ in sh.f]); l = me.uv_layers.new(name="u"); l.data.foreach_set("uv", [c for _, u in sh.f for q in u for c in q])
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(40)); me.calc_loop_triangles(); cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get("vector", cn); cn = cn.reshape(-1, 3); vs = np.array([v.co for v in me.vertices]); key, ix, out = {}, [], []
        for t in me.loop_triangles:
            for i, v in zip(t.loops, t.vertices):
                k = (v, *np.round(cn[i] * 10).astype(int).tolist(), *[round(c * 2048) for c in l.data[i].uv])
                if k not in key: key[k] = len(out); out.append((v, i))
                ix.append(key[k])
        V = vs[[o[0] for o in out]]; assert len(V) < 65536; ao = PN.shade(V, np.array(ix).reshape(-1, 3).tolist()); UV = np.array([l.data[o[1]].uv for o in out]); n = len(V)
        head_["kinds"][nm] = {"n": n, "t": len(ix), "q": put(np.clip(np.round((((g(V) - lo) / ext) * .8 + .1) * 65535), 0, 65535).astype(np.uint16)), "nr": put(np.round(g(cn[[o[1] for o in out]]) * 127).astype(np.int8)), "uv": put(np.round(UV * 65535).astype(np.uint16)), "ao": put(np.round((.36 + .64 * ao) * 255).astype(np.uint8)), "ix": put(np.array(ix, np.uint16))}; print(nm, "점", n, "삼각형", len(ix) // 3, "그늘 평균", round(float(ao.mean()), 2))
    h = json.dumps(head_, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4); f = os.path.join(HERE, "preview", "props_near.bin"); open(f, "wb").write(gzip.compress(struct.pack("<I", len(h)) + h + bytes(blob), 9, mtime=0)); print(os.path.getsize(f) // 1024, "KB")


def cars():
    """정교한 차 다섯 종 → preview/cars_near.bin. 도장 색만 화면에서 바꿔 입힌다(점마다 색 이름 번호를 담는다)."""
    import bmesh
    import nv_cars as NC
    head_, blob = {"kinds": {}, "uv": {n: [round(NP.uv(n)[0], 5), round(1 - NP.uv(n)[1], 5)] for n in NP.NAMES}}, bytearray(); reset_scene()
    def put(a): o = len(blob); blob.extend(a.tobytes()); blob.extend(b"\0" * (-len(blob) % 4)); return [o, a.size]
    for kind in NP.CARS:
        L = np.array(NP.car(kind, "paint_blk").v); g = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], -1); lo = g(L).min(0); ext = float((g(L).max(0) - lo).max()); s = NC.car(kind); cols = sorted({c for _, c in s.f}); e = {"cols": cols}
        for part in ("kit", "glass"):
            fs = [(f, cols.index(c)) for f, c in s.f if (c == "glass") == (part == "glass")]; me = bpy.data.meshes.new(kind); me.from_pydata(s.v, [], [f for f, _ in fs]); me.attributes.new("c", "INT", "FACE").data.foreach_set("value", [c for _, c in fs])
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS"); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0006); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
            me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38)); me.calc_loop_triangles(); cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get("vector", cn); cn = cn.reshape(-1, 3); vs = np.array([v.co for v in me.vertices]); ca = me.attributes["c"].data; key, ix, out = {}, [], []
            for t in me.loop_triangles:
                c = ca[t.polygon_index].value
                for l, v in zip(t.loops, t.vertices):
                    k = (v, c, *np.round(cn[l] * 12).astype(int).tolist())
                    if k not in key: key[k] = len(out); out.append((v, l, c))
                    ix.append(key[k])
            V = vs[[o[0] for o in out]]; assert len(V) < 65536
            e[part] = {"n": len(V), "q": put(np.round((((g(V) - lo) / ext) * .8 + .1) * 65535).astype(np.uint16)), "nr": put(np.round(g(cn[[o[1] for o in out]]) * 127).astype(np.int8)), "c": put(np.array([o[2] for o in out], np.uint8)), "ix": put(np.array(ix, np.uint16))}; print(kind, part, "점", len(V), "삼각형", len(ix) // 3)
        head_["kinds"][kind] = e
    h = json.dumps(head_, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4); f = os.path.join(HERE, "preview", "cars_near.bin"); open(f, "wb").write(gzip.compress(struct.pack("<I", len(h)) + h + bytes(blob), 9, mtime=0)); print(os.path.getsize(f) // 1024, "KB")


if __name__ == "__main__":
    pick = [k for k in ("--folk", "--cars", "--props") if k in sys.argv] or ["--folk", "--cars", "--props"]      # 고르지 않으면 모두
    if "--folk" in pick: main()
    if "--cars" in pick: cars()
    if "--props" in pick: props()
    subprocess.run(["node", os.path.join(HERE, "pack_near.mjs"), *(os.path.join(HERE, "preview", {"--folk": "crowd", "--cars": "cars", "--props": "props"}[k] + "_near.bin") for k in pick)], check=True)      # 다시 싸서 절반으로(잃는 것 없음)
