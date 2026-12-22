"""가까이 온 행인과 차만 바꿔 그릴 정교한 모형 → preview/crowd_near.bin · cars_near.bin (gzip). 멀리서는 가벼운 원형(assets/crowd.json)을 쓴다.

왜: 가벼운 원형(삼각형 1300개)은 코앞에서 얼굴과 옷 끝이 거칠다. 렌더용 고해상도(out/crowd_hi.npz, 4만 개)를 9천 개로 줄여, 화면은 12 m 안쪽 몇 명에게만 쓴다.
    첫 화면이 뜬 뒤에 따로 받으므로 처음 여는 시간은 그대로다. 걷는 사람은 build_walk.py 와 같은 방법으로 12장의 점 이동을 함께 담는다.
정교한 차(nv_cars.py)도 여기서 같이 담는다 → preview/cars_near.bin.
실행: python build_crowd.py --hi && python build_near.py   (차만: --cars)
"""
import gzip, json, math, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from scipy.spatial import cKDTree
from nv_common import *
import nv_props as NP
from build_crowd import KINDS, SRC, DST
from build_walk import rig, pose_at, F, K

TARGET = 9000


def main():
    z = np.load(os.path.join(HERE, "out", "crowd_hi.npz")); low = json.load(open(DST)); sc = reset_scene(); arm, body, names, W, head = rig(); head_, blob = {"frames": F, "scale": K, "kinds": {}}, bytearray()
    def put(a): o = len(blob); blob.extend(a.tobytes()); blob.extend(b"\0" * (-len(blob) % 4)); return [o, a.size]
    for (nm, act, ph, sex, *_ ) in KINDS:
        cols = z[nm + "_n"].tolist(); me = bpy.data.meshes.new(nm); me.from_pydata(z[nm + "_v"].tolist(), [], z[nm + "_f"].tolist()); [me.materials.append(bpy.data.materials.new(c)) for c in cols]; me.polygons.foreach_set("material_index", z[nm + "_c"].astype(np.int32)); me.update()
        ob = bpy.data.objects.new(nm, me); sc.collection.objects.link(ob); F_, C_ = z[nm + "_f"], z[nm + "_c"]; first = np.full(len(me.vertices), -1); edge = np.zeros(len(me.vertices), bool)
        for k in range(3):      # 옷 색이 갈리는 점: 줄일 때 되도록 건드리지 않아야 지퍼·옷단이 톱니가 되지 않는다
            v = F_[:, k]; new = first[v] < 0; first[v[new]] = C_[new]; edge[v[first[v] != C_]] = True
        for k in range(3): edge[F_[:, k][first[F_[:, k]] != C_]] = True
        vg = ob.vertex_groups.new(name="keep"); vg.add(np.flatnonzero(~edge).tolist(), 1.0, "REPLACE"); vg.add(np.flatnonzero(edge).tolist(), 0.0, "REPLACE")
        m = ob.modifiers.new("d", "DECIMATE"); m.vertex_group = "keep"; m.vertex_group_factor = 60; m.ratio = TARGET / len(me.polygons); m.use_collapse_triangulate = True; bpy.context.view_layer.update()
        q = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); q.polygons.foreach_set("use_smooth", [True] * len(q.polygons)); q.set_sharp_from_angle(angle=math.radians(62)); q.calc_loop_triangles()
        cn = np.empty(len(q.loops) * 3, np.float32); q.corner_normals.foreach_get("vector", cn); cn = cn.reshape(-1, 3); vs = np.array([v.co for v in q.vertices]); key, ix, out = {}, [], []
        for t in q.loop_triangles:
            for l, v in zip(t.loops, t.vertices):
                k = (v, t.material_index, *np.round(cn[l] * 6).astype(int).tolist())
                if k not in key: key[k] = len(out); out.append((v, l, t.material_index))
                ix.append(key[k])
        vi = np.array([o[0] for o in out]); V = vs[vi]; N = cn[[o[1] for o in out]]; UV = np.array([NP.uv(cols[o[2]]) for o in out], np.float32); UV[:, 1] = 1 - UV[:, 1]      # glTF 는 그림 위쪽이 0
        g = lambda a: np.stack([-a[:, 1], a[:, 2], -a[:, 0]], -1); L = g(np.array(low[nm]["v"])); lo = L.min(0); ext = float((L.max(0) - lo).max())      # 가벼운 원형과 같은 자리 행렬을 쓰도록 같은 기준으로 맞춘다
        e = {"n": len(V), "p": put(((g(V) - lo) / ext).astype(np.float32)), "nr": put(np.round(g(N) * 127).astype(np.int8)), "uv": put(UV), "ix": put(np.array(ix, np.uint16))}
        if act == "walk":
            f0, q0, M0, B, org, sk = pose_at(sc, arm, body, names, head, act, ph, sex); P = V / sk + org; d, nn = cKDTree(B).query(P, k=8); w = 1 / (d + .01) ** 2; w /= w.sum(1, keepdims=True); PW = (W[nn] * w[..., None]).sum(1); H = np.c_[P, np.ones(len(P))]; I0 = np.linalg.inv(M0); fr = []
            for k in range(F): o = ((np.einsum("vb,bij,vj->vi", PW, f0(q0 + k / F) @ I0, H)[:, :3] - org) * sk - V) / ext; fr.append(g(o))
            e["o"] = put(np.clip(np.round(np.stack(fr) * K) + 128, 0, 255).astype(np.uint8))
        head_["kinds"][nm] = e; print(nm, "경계점", int(edge.sum()), "점", len(V), "삼각형", len(ix) // 3)
    h = json.dumps(head_, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4); f = os.path.join(HERE, "preview", "crowd_near.bin"); open(f, "wb").write(gzip.compress(struct.pack("<I", len(h)) + h + bytes(blob), 9, mtime=0)); print(os.path.getsize(f) // 1024, "KB")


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
    if "--cars" not in sys.argv: main()
    cars()
