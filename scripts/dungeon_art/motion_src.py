"""동작 원본 읽기: BVH(100STYLE)와 glb(Mesh2Motion)를 같은 모양(프레임마다 뼈의 세계 회전·위치)으로 읽는다.
존재 이유: 두 자료는 뼈 이름·단위·기본 자세가 다르다. 옮기는 쪽(runner_mocap.py)이 원본 형식을 몰라도 되게 여기서 맞춘다.
좌표는 glTF 식(위 +Y, 앞 +Z, 왼쪽 +X), 길이는 미터. 원본은 저장소에 없다(out/motion_src, README 「동작 원본 받기」)."""
import json
import re
import struct
import numpy as np


# ── 사원수(x, y, z, w) ──
def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(np.asarray(a, float), -1, 0); bx, by, bz, bw = np.moveaxis(np.asarray(b, float), -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def qinv(q): return np.asarray(q, float) * np.array([-1, -1, -1, 1.0])
def qnorm(q): q = np.asarray(q, float); return q / np.linalg.norm(q, axis=-1, keepdims=True)


def qrot(q, v):
    q = np.asarray(q, float); v = np.asarray(v, float); u = q[..., :3]; w = q[..., 3:]
    t = 2 * np.cross(np.broadcast_to(u, np.broadcast_shapes(u.shape, v.shape)), v); return v + w * t + np.cross(np.broadcast_to(u, t.shape), t)


def qaxis(ax, ang):
    ax = np.asarray({"X": (1, 0, 0), "Y": (0, 1, 0), "Z": (0, 0, 1)}[ax] if isinstance(ax, str) else ax, float); ang = np.asarray(ang, float)[..., None]
    return np.concatenate([np.sin(ang / 2) * ax, np.cos(ang / 2)], -1)


def qbetween(a, b):                                                     # a 를 b 로 보내는 가장 짧은 회전
    a = np.asarray(a, float); b = np.asarray(b, float); a = a / np.linalg.norm(a, axis=-1, keepdims=True); b = b / np.linalg.norm(b, axis=-1, keepdims=True)
    a, b = np.broadcast_arrays(a, b); return qnorm(np.concatenate([np.cross(a, b), 1 + (a * b).sum(-1, keepdims=True)], -1))


def qslerp(a, b, t):
    a = np.asarray(a, float); b = np.asarray(b, float); t = np.asarray(t, float)[..., None]; d = (a * b).sum(-1, keepdims=True); b = np.where(d < 0, -b, b); d = np.clip(np.abs(d), 0, 1)
    th = np.arccos(d); s = np.sin(th); lin = s < 1e-5; s = np.where(lin, 1, s)
    return qnorm(np.where(lin, a + (b - a) * t, np.sin((1 - t) * th) / s * a + np.sin(t * th) / s * b))


def unwrap(q):                                                          # 이웃 프레임끼리 부호를 맞춘다(q 와 -q 는 같은 회전)
    q = q.copy()
    for i in range(1, len(q)): q[i] = np.where((q[i] * q[i - 1]).sum(-1, keepdims=True) < 0, -q[i], q[i])
    return q


class Motion:
    """names, parent, rest_q/rest_p(기본 자세 세계값), q[프레임, 뼈, 4], p[프레임, 뼈, 3], fps"""
    def __init__(s, names, parent, rest_q, rest_p, q, p, fps):
        s.names = names; s.i = {n: k for k, n in enumerate(names)}; s.parent = parent; s.rest_q = rest_q; s.rest_p = rest_p; s.q = q; s.p = p; s.fps = fps


def _fk(parent, lq, lp):
    F, N = lq.shape[:2]; q = np.zeros((F, N, 4)); p = np.zeros((F, N, 3)); done = set()
    def go(i):
        if i in done: return
        j = parent[i]
        if j < 0: q[:, i] = lq[:, i]; p[:, i] = lp[:, i]
        else: go(j); q[:, i] = qmul(q[:, j], lq[:, i]); p[:, i] = p[:, j] + qrot(q[:, j], lp[:, i])
        done.add(i)
    for i in range(N): go(i)
    return qnorm(q), p


def read_bvh(path, scale=.01):
    head, mot = open(path).read().split("MOTION"); names, parent, off, chan, st = [], [], [], [], []; end = False
    for ln in head.splitlines():
        t = ln.split()
        if not t: continue
        if t[0] in ("ROOT", "JOINT"): names.append(t[1]); parent.append(st[-1] if st else -1); cur = len(names) - 1
        elif t[0] == "End": end = True
        elif t[0] == "{": st.append(cur if not end else "end")
        elif t[0] == "}":
            if st.pop() == "end": end = False
        elif t[0] == "OFFSET" and not end: off.append([float(v) for v in t[1:4]])
        elif t[0] == "CHANNELS": chan.append(t[2:])
    lines = mot.strip().splitlines(); fps = round(1 / float(lines[1].split()[-1])); D = np.array([np.fromstring(l, sep=" ") if hasattr(np, "fromstring") else np.array(l.split(), float) for l in lines[2:]])
    F, N = len(D), len(names); lq = np.zeros((F, N, 4)); lq[..., 3] = 1; lp = np.repeat(np.array(off)[None], F, 0) * scale; c = 0
    for i, ch in enumerate(chan):
        for nm in ch:
            v = D[:, c]; c += 1
            if nm.endswith("position"): lp[:, i, "XYZ".index(nm[0])] = v * scale
            else: lq[:, i] = qmul(lq[:, i], qaxis(nm[0], np.radians(v)))
    q, p = _fk(parent, lq, lp); r0 = np.zeros((1, N, 4)); r0[..., 3] = 1; rq, rp = _fk(parent, r0, np.array(off)[None] * scale)
    toe = [k for k, n in enumerate(names) if n.endswith("Toe")]; rp = rp + [0, np.percentile(p[:, toe, 1], 5) - rp[0, toe[0], 1], 0]      # BVH 의 기본 자세는 골반이 원점 → 발이 땅에 닿는 높이로 올린다
    return Motion(names, parent, rq[0], rp[0], q, p, fps)


def glb_json(path):
    raw = open(path, "rb").read(); n = struct.unpack("<I", raw[12:16])[0]; js = json.loads(raw[20:20 + n]); return js, raw[20 + n + 8:]


def acc(js, bin_, k):
    a = js["accessors"][k]; v = js["bufferViews"][a["bufferView"]]; w = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]; dt = {5126: "<f4", 5123: "<u2", 5121: "u1", 5125: "<u4", 5122: "<i2", 5120: "i1"}[a["componentType"]]
    st = v.get("byteStride"); o = v.get("byteOffset", 0) + a.get("byteOffset", 0); sz = np.dtype(dt).itemsize * w
    if st and st != sz: x = np.stack([np.frombuffer(bin_, dt, w, o + i * st) for i in range(a["count"])])
    else: x = np.frombuffer(bin_, dt, a["count"] * w, o).reshape(-1, w)
    x = x.astype(float)
    if a.get("normalized"): x = np.maximum(x / {"<i2": 32767, "i1": 127, "<u2": 65535, "u1": 255}[dt], -1)
    return x


def read_glb(path, anim=0, fps=30, lower=True):
    """anim 이름/번호의 동작을 fps 로 다시 뽑는다. anim=None 이면 기본 자세만"""
    js, b = glb_json(path); N = len(js["nodes"]); names = [n.get("name", str(i)) for i, n in enumerate(js["nodes"])]; parent = [-1] * N
    for i, n in enumerate(js["nodes"]):
        for c in n.get("children", []): parent[c] = i
    r = np.array([n.get("rotation", (0, 0, 0, 1)) for n in js["nodes"]], float); t = np.array([n.get("translation", (0, 0, 0)) for n in js["nodes"]], float); sc = np.array([n.get("scale", (1, 1, 1)) for n in js["nodes"]], float)
    # 뼈의 기본 자세는 스킨의 역행렬에서 얻는다(노드 값은 첫 프레임 자세일 수 있다)
    rq, rp = _fk(parent, r[None], t[None]); rq, rp = rq[0], rp[0]
    for sk in js.get("skins", []):
        if "inverseBindMatrices" not in sk: continue
        for j, m in zip(sk["joints"], acc(js, b, sk["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)):
            M = np.linalg.inv(m); R = M[:3, :3] / np.linalg.norm(M[:3, :3], axis=0); rp[j] = M[:3, 3]; rq[j] = mat2q(R)
        break
    if anim is None: q, p = rq[None], rp[None]
    else:
        A = js["animations"][anim] if isinstance(anim, int) else next(a for a in js["animations"] if a["name"] == anim); T = max(acc(js, b, s["input"]).max() for s in A["samplers"]); F = int(round(T * fps)) + 1; ts = np.minimum(np.arange(F) / fps, T)
        lq = np.repeat(r[None], F, 0); lp = np.repeat(t[None], F, 0)
        for c in A["channels"]:
            pth = c["target"]["path"]; i = c["target"]["node"]; s = A["samplers"][c["sampler"]]; k = acc(js, b, s["input"])[:, 0]; v = acc(js, b, s["output"])
            if s.get("interpolation") == "CUBICSPLINE": v = v.reshape(-1, 3, v.shape[-1])[:, 1]
            j = np.clip(np.searchsorted(k, ts, "right") - 1, 0, len(k) - 1); j2 = np.minimum(j + 1, len(k) - 1); f = np.where(k[j2] > k[j], (ts - k[j]) / np.maximum(k[j2] - k[j], 1e-9), 0)
            if pth == "rotation": lq[:, i] = qslerp(v[j], v[j2], f)
            elif pth == "translation": lp[:, i] = v[j] + (v[j2] - v[j]) * f[:, None]
        q, p = _fk(parent, lq, lp)
    return Motion([n.lower() for n in names] if lower else names, parent, rq, rp, q, p, fps)


def mat2q(R):
    w = np.sqrt(max(0, 1 + R[0, 0] + R[1, 1] + R[2, 2])) / 2; x = np.sqrt(max(0, 1 + R[0, 0] - R[1, 1] - R[2, 2])) / 2; y = np.sqrt(max(0, 1 - R[0, 0] + R[1, 1] - R[2, 2])) / 2; z = np.sqrt(max(0, 1 - R[0, 0] - R[1, 1] + R[2, 2])) / 2
    return qnorm(np.array([np.copysign(x, R[2, 1] - R[1, 2]), np.copysign(y, R[0, 2] - R[2, 0]), np.copysign(z, R[1, 0] - R[0, 1]), w]))
