"""사람 동작 원본을 러너 몸으로 옮긴다(리타깃). 원본 뼈가 기본 자세에서 돈 만큼 러너 뼈도 돌리고, 발은 다시 땅에 맞춘다.
존재 이유: 손으로 각도를 적어 만든 동작은 무게가 실리지 않아 부자연스러웠다(사용자 2026-12-22 "캐릭터 애니메이션이 너무 부자연스럽거든").
  실제 사람 기록(100STYLE, CC BY 4.0, Ian Mason 외)과 무료 동작(Mesh2Motion, CC0)을 바탕으로 쓴다. 출처 표기는 README 「동작 원본」."""
import numpy as np
from motion_src import *

SIDES = (("l", 1), ("r", -1))
FING = [f"{f}_0{k}_" for f in ("index", "middle", "ring", "pinky", "thumb") for k in (1, 2, 3)]
BVH = {"pelvis": "Hips", "spine_01": "Chest", "spine_02": "Chest3", "spine_03": "Chest4", "neck_01": "Neck", "Head": "Head"}
for s, S in (("l", "Left"), ("r", "Right")):
    BVH |= {f"clavicle_{s}": S + "Collar", f"upperarm_{s}": S + "Shoulder", f"lowerarm_{s}": S + "Elbow", f"hand_{s}": S + "Wrist", f"thigh_{s}": S + "Hip", f"calf_{s}": S + "Knee", f"foot_{s}": S + "Ankle", f"ball_{s}": S + "Toe"}
NEXT = {}
for s, _ in SIDES:
    NEXT |= {f"upperarm_{s}": f"lowerarm_{s}", f"lowerarm_{s}": f"hand_{s}", f"hand_{s}": f"middle_01_{s}", f"thigh_{s}": f"calf_{s}", f"calf_{s}": f"foot_{s}", f"foot_{s}": f"ball_{s}"}
    for f in ("index", "middle", "ring", "pinky", "thumb"): NEXT |= {f"{f}_01_{s}": f"{f}_02_{s}", f"{f}_02_{s}": f"{f}_03_{s}"}


class Rig:
    """러너 뼈대(runner.glb 에서 읽음)"""
    def __init__(s, path):
        m = read_glb(path, None, lower=False); keep = [k for k, n in enumerate(m.names) if n == "pelvis" or n.startswith(("spine", "neck", "Head", "clav", "upper", "lower", "hand_", "thigh", "calf", "foot", "ball", "index", "middle", "ring", "pinky", "thumb"))]
        order = []
        def add(k):
            if k in order or k not in keep: return
            if m.parent[k] in keep: add(m.parent[k])
            order.append(k)
        for k in keep: add(k)
        s.names = [m.names[k] for k in order]; s.i = {n: k for k, n in enumerate(s.names)}; s.parent = [order.index(m.parent[k]) if m.parent[k] in order else -1 for k in order]
        s.q = m.rest_q[order]; s.p = m.rest_p[order]; s.root_q = m.rest_q[m.parent[order[0]]]; s.root_p = m.rest_p[m.parent[order[0]]]
        s.off = np.array([qrot(qinv(s.q[j]), s.p[k] - s.p[j]) if (j := s.parent[k]) >= 0 else s.p[k] for k in range(len(order))])
        s.leg = s.p[s.i["thigh_r"], 1] - s.p[s.i["foot_r"], 1]
        b = next((json.loads(n["extras"]["nv_body"]) for n in glb_json(path)[0]["nodes"] if "nv_body" in n.get("extras", {})), {}); u = 1.72 / 636      # 몸집이 다른 러너는 모델이 치수를 들고 있다(없으면 여자 러너의 시트 값)
        s.stance = b.get("stance", .088); s.sole = {x: np.array([[c + a, 0, z] for a in (-b.get("sole_w", .036), b.get("sole_w", .036)) for z in b.get("sole_z", [(410 - sy) * u for sy in (376, 400, 461)])]) for x, c in zip("lr", b.get("sole_x", (100 * u, -41.3 * u)))}      # 밑창 앞·가운데·뒤

    def fk(s, D, pel):
        """D[프레임, 뼈, 4] = 기본 자세에서 돈 세계 회전 → 뼈 머리 위치"""
        P = np.zeros(D.shape[:2] + (3,))
        for k, j in enumerate(s.parent): P[:, k] = pel if j < 0 else P[:, j] + qrot(D[:, j], s.p[k] - s.p[j])
        return P

    def soles(s, D, P, x):                                               # 발바닥 점의 세계 위치 [프레임, 점, 3]
        k = s.i["foot_" + x]; return P[:, k, None] + qrot(D[:, k, None], s.sole[x][None] - s.p[k])

    def local(s, D):                                                    # glTF 노드 회전
        W = qmul(D, s.q[None]); out = np.zeros_like(W)
        for k, j in enumerate(s.parent): out[:, k] = qmul(qinv(W[:, j]) if j >= 0 else np.broadcast_to(qinv(s.root_q), W[:, k].shape), W[:, k])
        return np.stack([unwrap(qnorm(out[:, k])) for k in range(out.shape[1])], 1)


def retarget(rig, m, names=None):
    """원본 동작 → (D, 골반 위치, 발목 목표 {l, r}). 길이는 다리 길이 비율로 줄인다"""
    nm = names or {}; at = lambda n: m.i.get(nm.get(n, n.lower()), -1); F = len(m.q); D = np.zeros((F, len(rig.names), 4)); D[..., 3] = 1
    for k, n in enumerate(rig.names):
        a = at(n)
        if a < 0: D[:, k] = D[:, rig.parent[k]]; continue
        d = qmul(m.q[:, a], qinv(m.rest_q[a])); A = np.array([0, 0, 0, 1.0]); c = NEXT.get(n); b = at(c) if c else -1
        if n.startswith("hand") and b < 0: A = qbetween(rig.p[rig.i[c]] - rig.p[k], (m.rest_p[a] - m.rest_p[at("lowerarm" + n[4:])]))
        elif b >= 0:
            u, v = rig.p[rig.i[c]] - rig.p[k], m.rest_p[b] - m.rest_p[a]
            if n.startswith("foot"): u, v = u * (1, 0, 1), v * (1, 0, 1)
            A = qbetween(u, v)
        elif n[-4:-2] == "03" and "spine" not in n: A = qbetween(rig.p[k] - rig.p[rig.parent[k]], m.rest_p[a] - m.rest_p[m.parent[a]])
        D[:, k] = qmul(d, A)
    hip = lambda p, x: p[..., at("thigh_" + x), :]; ank = lambda p, x: p[..., at("foot_" + x), :]
    k_ = rig.leg / np.linalg.norm(hip(m.rest_p, "r") - ank(m.rest_p, "r")); a = at("pelvis"); pel = rig.p[0] + (m.p[:, a] - m.rest_p[a]) * k_
    tgt = {}
    for x, g in SIDES:
        r = m.rest_p[at("foot_" + x)]; o = np.array([g * rig.stance, rig.p[rig.i["foot_" + x], 1], rig.p[rig.i["foot_" + x], 2]]); tgt[x] = o + (ank(m.p, x) - r) * k_
    return D, pel, tgt


def leg_ik(rig, D, pel, x, tgt, reach=.9985):
    """허벅지·종아리를 돌려 발목을 tgt 에 놓는다. 무릎이 굽는 쪽은 지금 자세를 따른다"""
    h, k, a = (rig.i[n + x] for n in ("thigh_", "calf_", "foot_")); P = rig.fk(D, pel); H, K, A = P[:, h], P[:, k], P[:, a]; L1 = np.linalg.norm(rig.p[k] - rig.p[h]); L2 = np.linalg.norm(rig.p[a] - rig.p[k])
    v = tgt - H; d = np.linalg.norm(v, axis=1, keepdims=True); n = v / d; d = np.clip(d, .25, (L1 + L2) * reach); fwd = qrot(D[:, h], np.array([0, 0, 1.0]))      # 무릎 앞쪽
    pole = K - H + .15 * fwd; pole = pole - (pole * n).sum(1, keepdims=True) * n; pole /= np.linalg.norm(pole, axis=1, keepdims=True)
    c = np.clip((L1 ** 2 + d ** 2 - L2 ** 2) / (2 * L1 * d), -1, 1); K2 = H + n * L1 * c + pole * L1 * np.sqrt(1 - c * c); A2 = H + n * d
    q1 = qmul(qbetween(K - H, K2 - H), D[:, h]); kv = qrot(q1, rig.p[k] - rig.p[h]); q1 = qmul(qbetween(kv, K2 - H), q1); D[:, h] = q1
    av = qrot(D[:, k], rig.p[a] - rig.p[k]); D[:, k] = qmul(qbetween(av, A2 - K2), D[:, k]); return D


def smooth(x, w, loop=False):                                           # 가우스 흐리기(프레임 축)
    if w <= 0: return x
    r = int(3 * w) + 1; g = np.exp(-.5 * (np.arange(-r, r + 1) / w) ** 2); g /= g.sum(); y = x[np.arange(-r, len(x) + r) % len(x)] if loop else np.concatenate([np.repeat(x[:1], r, 0), x, np.repeat(x[-1:], r, 0)])
    return sum(g[i] * y[i:i + len(x)] for i in range(2 * r + 1))


def mirror(m, names=None):
    """왼쪽·오른쪽을 바꾼 동작(원본의 기본 자세가 좌우 대칭이라 가능)"""
    def other(n):
        for a, b in (("_l", "_r"), ("Left", "Right")):
            if n.endswith(a) and a[0] == "_": return n[:-2] + b
            if n.endswith(b) and a[0] == "_": return n[:-2] + a
            if a[0] != "_" and n.startswith(a): return b + n[len(a):]
            if a[0] != "_" and n.startswith(b): return a + n[len(b):]
        return n
    o = [m.i.get(other(n), k) for k, n in enumerate(m.names)]; S = np.array([1, -1, -1, 1.0]); X = np.array([-1, 1, 1.0])
    d = qmul(m.q[:, o], qinv(m.rest_q[o])[None]) * S
    return Motion(m.names, m.parent, m.rest_q, m.rest_p, qmul(d, m.rest_q[None]), m.p[:, o] * X, m.fps)


def sample(x, t):                                                       # 프레임 축을 실수 위치 t 로 다시 뽑기(위치)
    i = np.clip(np.floor(t).astype(int), 0, len(x) - 1); j = np.minimum(i + 1, len(x) - 1); return x[i] + (x[j] - x[i]) * (t - i).reshape((-1,) + (1,) * (x.ndim - 1))


def sampleq(x, t):
    i = np.clip(np.floor(t).astype(int), 0, len(x) - 1); j = np.minimum(i + 1, len(x) - 1); return qslerp(x[i], x[j], np.broadcast_to((t - i)[:, None], x[i].shape[:-1]))


class Clip:
    """러너로 옮긴 동작 하나. D = 뼈마다 돈 세계 회전, pel = 골반 위치, ank = 발목 목표"""
    def __init__(s, D, pel, ank, fps): s.D = D; s.pel = pel; s.ank = ank; s.fps = fps
    def at(s, t):                                                       # t = 초 단위 배열 → 그 순간들로 다시 뽑은 동작
        f = np.clip(np.asarray(t, float) * s.fps, 0, len(s.D) - 1); return Clip(sampleq(s.D, f), sample(s.pel, f), {x: sample(a, f) for x, a in s.ank.items()}, s.fps)
    def mix(s, o, w):                                                   # w(0~1, 프레임마다) 만큼 o 로 섞기
        w = np.broadcast_to(w, len(s.D)); v = w[:, None]; return Clip(qslerp(s.D, o.D, np.broadcast_to(v, s.D.shape[:2])), s.pel + (o.pel - s.pel) * v, {x: s.ank[x] + (o.ank[x] - s.ank[x]) * v for x in "lr"}, s.fps)


def join(rig, parts, fps=30, blend=.08):
    """[(동작, 원본 시작, 원본 끝, 나올 길이[, 완급])…] 을 이어 붙인다. 이음매는 blend 초 동안 섞는다"""
    out = None
    for c, a, b, d, *e in parts:
        n = max(2, int(round(d * fps)) + 1); u = np.linspace(0, 1, n); u = e[0](u) if e else u; k = c.at(a + (b - a) * u)
        if out is None: out = k; continue
        m = min(int(round(blend * fps)), len(out.D) - 1, n - 1)
        if not m: out = Clip(np.concatenate([out.D[:-1], k.D]), np.concatenate([out.pel[:-1], k.pel]), {x: np.concatenate([out.ank[x][:-1], k.ank[x]]) for x in "lr"}, fps); continue
        hold = c.at(np.full(m, a)); tail = out
        w = (np.arange(1, m + 1) / (m + 1)); w = w * w * (3 - 2 * w); mixed = Clip(tail.D[-m - 1:-1], tail.pel[-m - 1:-1], {x: v[-m - 1:-1] for x, v in tail.ank.items()}, fps).mix(hold, w)
        cat = lambda *v: np.concatenate(v); out = Clip(cat(tail.D[:-m - 1], mixed.D, k.D), cat(tail.pel[:-m - 1], mixed.pel, k.pel), {x: cat(tail.ank[x][:-m - 1], mixed.ank[x], k.ank[x]) for x in "lr"}, fps)
    out.fps = fps; return out


def solve(rig, c, floor=True, iters=2):
    """발목 목표로 다리를 풀고, 발바닥이 땅을 파고들지 않게 올린다"""
    D = c.D.copy()
    for _ in range(iters):
        for x in "lr":
            leg_ik(rig, D, c.pel, x, c.ank[x]); 
            if floor: P = rig.fk(D, c.pel); lo = rig.soles(D, P, x)[..., 1].min(1); c.ank[x][:, 1] += np.maximum(0, -lo)
    c.D = D; return c


def gait(rig, c, dur, n, stride=1.0, contact=.03, speed=None):
    """한 바퀴(왼발 디딤 → 다음 왼발 디딤) 동작을 다듬는다: 처음과 끝을 잇고, 디딘 발이 일정한 속도로 뒤로 가게 한다 → (동작, 그 동작에 맞는 이동 속도 m/s)"""
    N = len(c.D) - 1; u = np.linspace(0, 1, N + 1)
    # 처음·끝 차이를 한 바퀴에 고르게 나눠 없앤다
    e = qmul(c.D[0], qinv(c.D[-1])); e = np.where(e[..., 3:] < 0, -e, e); I = np.zeros_like(e); I[..., 3] = 1; f = (u - .5)[:, None]
    half = lambda w: qslerp(I[None].repeat(N + 1, 0), np.where(w[..., None] < 0, qinv(e)[None], e[None]), np.broadcast_to(np.abs(w), (N + 1, e.shape[0])))
    c.D = qmul(half(f), c.D); dp = c.pel[0] - c.pel[-1]; c.pel = c.pel + f * dp; c.ank = {x: a + f * (a[0] - a[-1]) for x, a in c.ank.items()}
    c = c.at(np.linspace(0, N, n + 1) / c.fps); c = Clip(c.D[:-1], c.pel[:-1], {x: a[:-1] for x, a in c.ank.items()}, n / dur)
    for x, g in SIDES: c.ank[x] = c.ank[x] * (1, 1, stride)
    solve(rig, c); P = rig.fk(c.D, c.pel); con = {}; vs = []
    for x in "lr":
        S = rig.soles(c.D, P, x); lo = S[..., 1].min(1); con[x] = lo < contact; z = c.ank[x][:, 2]; dz = (np.roll(z, -1) - np.roll(z, 1)) / 2 * n / dur; ok = con[x] & (dz < 0); vs += list(-dz[ok])
    v = speed or float(np.median(vs)); step = v * dur / n
    for x in "lr":                                                       # 디딘 구간의 발목을 일정한 속도의 직선에 맞추고, 떼는 구간으로 부드럽게 넘긴다
        k = np.where(con[x])[0]
        if not len(k): continue
        gaps = np.diff(np.r_[k, k[0] + n]); s0 = k[(np.argmax(gaps) + 1) % len(k)]; m = 0
        while con[x][(s0 + m) % n]: m += 1
        idx = (s0 + np.arange(m)) % n; z = c.ank[x][idx, 2]; line = -step * np.arange(m); line += (z - line).mean(); d = np.zeros((n, 1)); d[idx, 0] = line - z
        rest = (s0 + m + np.arange(n - m)) % n; w = np.linspace(0, 1, len(rest) + 2)[1:-1]; w = w * w * (3 - 2 * w); d[rest, 0] = d[idx[-1], 0] * (1 - w) + d[idx[0], 0] * w; c.ank[x][:, 2] += d[:, 0]
        S = rig.soles(c.D, P, x)[idx]; low = S[..., 1].min(1); c.ank[x][idx, 1] -= low * .85                      # 디딘 동안 밑창을 바닥에 붙인다
        c.ank[x] = smooth(c.ank[x], .6, True)
    return solve(rig, c), v
