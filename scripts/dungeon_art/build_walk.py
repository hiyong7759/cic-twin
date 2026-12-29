"""행인을 걷게 하는 자료 → preview/walk.json.gz. 거리 행인 원형(assets/crowd.json)은 한 자세로 굳어 있어, 걷기 동작 한 바퀴의 점 이동을 12장으로 뽑아 둔다.

왜: 차는 달리는데 사람이 멈춰 있으면 사진처럼 보인다. 뼈대를 수백 명에게 붙이면 휴대폰에서 무거워서, 점마다 어디로 움직이는지만 그림처럼 저장하고 GPU 가 읽는다.
방법: 굳힌 자세의 몸에서 가까운 점 여덟 개의 뼈 무게를 빌려 와 다른 장면의 자세로 옮긴다. 몸은 build_crowd.py 와 같은 공개(CC0) 몸.
실행: python build_walk.py   (crowd.json 을 바꾸면 다시)
"""
import base64, gzip, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from scipy.spatial import cKDTree
from nv_common import *
from build_crowd import KINDS, SRC, DST, region

F, K = 12, 250.0      # 장면 수, 옮긴 거리(사람 키 비율)를 8비트로 담는 배율


def rig():
    """공개 몸을 불러와 (뼈대, 몸, 뼈 이름, 점마다 뼈 무게, 머리 점 번호)."""
    bpy.ops.import_scene.gltf(filepath=SRC)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE"); body = max((o for o in bpy.data.objects if o.type == "MESH" and o.vertex_groups), key=lambda o: len(o.data.vertices))
    names = [g.name for g in body.vertex_groups]; W = np.zeros((len(body.data.vertices), len(names)), np.float32); head = []
    for v in body.data.vertices:
        for g in v.groups: W[v.index, g.group] = g.weight
        g = max(v.groups, key=lambda g: g.weight, default=None)
        if g and region(names[g.group]) == "head": head.append(v.index)
    return arm, body, names, W / np.maximum(W.sum(1, keepdims=True), 1e-6), head


def pose_at(sc, arm, body, names, head, act, ph, sex):
    """원형을 굳힌 자세로 맞추고 (자세 함수, 그 자세의 위치 0~1, 뼈 행렬, 몸의 점, 원점, 배율)을 돌려준다. 원점·배율은 build_crowd.py 와 같다."""
    a = next(x for x in bpy.data.actions if x.name.lower().startswith(act)); ad = arm.animation_data_create()
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    ad.action = a
    if a.slots: ad.action_slot = a.slots[0]
    f0, f1 = a.frame_range
    def pose(q):
        f = f0 + (f1 - f0) * (q % 1.0); sc.frame_set(int(f), subframe=f - int(f)); ae = arm.evaluated_get(bpy.context.evaluated_depsgraph_get())
        return np.stack([np.array(ae.matrix_world @ ae.pose.bones[b].matrix) if b in ae.pose.bones else np.eye(4) for b in names])
    q0 = (int(f0 + (f1 - f0) * ph) - f0) / (f1 - f0); M0 = pose(q0); me = bpy.data.meshes.new_from_object(body.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(body.matrix_world)
    B = np.array([v.co for v in me.vertices]); org = np.array([B[:, 0].mean(), B[:, 1].mean(), B[:, 2].min()]); s = (1.78 if sex == "m" else 1.66) / (B[head][:, 2].max() - org[2])
    return pose, q0, M0, B, org, np.array([1.07, 1.05, 1.0] if sex == "m" else [1.0, 1.0, 1.0]) * s


def main():
    sc = reset_scene(); arm, body, names, W, head = rig(); crowd = json.load(open(DST)); out = {}
    for (nm, act, ph, sex, *_ ) in KINDS:
        if act != "walk": continue
        pose, q0, M0, B, org, sk = pose_at(sc, arm, body, names, head, act, ph, sex); V = np.array(crowd[nm]["v"]); P = V / sk + org
        d, ix = cKDTree(B).query(P, k=8); w = 1 / (d + .01) ** 2; w /= w.sum(1, keepdims=True); PW = (W[ix] * w[..., None]).sum(1); H = np.c_[P, np.ones(len(P))]; I0 = np.linalg.inv(M0); ext = float((V.max(0) - V.min(0)).max()); fr = []
        for k in range(F):
            T = pose(q0 + k / F) @ I0; Q = np.einsum("vb,bij,vj->vi", PW, T, H)[:, :3]; o = ((Q - org) * sk - V) / ext
            fr.append(np.stack([-o[:, 1], o[:, 2], -o[:, 0]], -1))      # crowd(앞 -y) → glTF(앞 +x, 위 y)
        O = np.stack(fr); print(nm, len(V), "가장 큰 이동", round(float(np.abs(O).max()), 3), "첫 장", round(float(np.abs(O[0]).max()), 4)); O = np.clip(np.round(O * K) + 128, 0, 255).astype(np.uint8)
        out[nm] = {"v": np.round(np.stack([-V[:, 1], V[:, 2], -V[:, 0]], -1), 3).tolist(), "o": base64.b64encode(O.tobytes()).decode()}
    p = os.path.join(HERE, "preview", "walk.json.gz"); open(p, "wb").write(gzip.compress(json.dumps({"frames": F, "scale": K, "kinds": out}, separators=(",", ":")).encode(), 9, mtime=0)); print(os.path.getsize(p) // 1024, "KB")


if __name__ == "__main__":
    main()
