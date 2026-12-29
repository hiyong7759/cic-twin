"""행인 몸 만들기 → web/people-body.js (브라우저가 읽는 점·면·뼈 움직임).

왜: 상자 인형 같던 행인을 사람 모양으로 바꾼다(사용자 2026-12-22 "행인: 상자 인형 → 사람 모양"). 몸은 저장소에 이미 있는 공개(CC0) 자료
    scripts/dungeon_art/preview/runner.glb(Quaternius 'Universal Base Characters')에서 읽기만 한다. 양팔을 벌린 기본 자세에서 몸을 부위별로 잘라
    바깥으로 부풀려 윗옷·바지·신발·머리카락 겹을 만들고, 점 수를 줄여 가까운 모양·중간 모양·먼 모양을 만든다. 색은 화면(web/people.js)에서 사람마다 정한다.
걷는 자세의 관절 각도도 여기서 정한다. 바뀌는 정보: 없음(옷차림·머리 모양은 꾸밈이고 실제 사람 자료가 아니다). 실행: .venv/bin/python scripts/build_people_body.py
"""
import base64, heapq, json, struct
from multiprocessing import Pool
import numpy as np
from common import ROOT
SRC = ROOT / "scripts/dungeon_art/preview/runner.glb"; DST = ROOT / "web/people-body.js"
WALK, IDLE = 12, 4                                             # 한 걸음 주기·서 있는 동작을 몇 장으로 담는지(사이는 화면에서 이어 그린다)
BUDGET = {"near": 1.0, "mid": .26, "far": .06}                 # 가까운 모양의 점 수 목표에 곱하는 비율

# ---------- glb 읽기 ----------
raw = SRC.read_bytes(); n = struct.unpack("<I", raw[12:16])[0]; J = json.loads(raw[20:20 + n]); BIN = raw[28 + n:]; NODE = J["nodes"]
def acc(i):
    a = J["accessors"][i]; v = J["bufferViews"][a["bufferView"]]; c = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
    return np.frombuffer(BIN, {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32}[a["componentType"]], a["count"] * c, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(a["count"], c)
skin = J["skins"][0]; INV = acc(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); names = [NODE[j]["name"] for j in skin["joints"]]
parent = {c: i for i, x in enumerate(NODE) for c in x.get("children", [])}
def fold(nm):
    """손가락은 손에, 끝 뼈는 앞 뼈에 합친다(멀리서 안 보이고 자료만 커진다)"""
    if any(k in nm for k in ("index", "middle", "ring", "pinky", "thumb")): return "hand" + nm[-2:]
    return nm.replace("_leaf", "")
BONES = sorted({fold(x) for x in names} - {"root"}); BI = {b: i for i, b in enumerate(BONES)}
def weld(P, F, W):
    """이음매에서 갈라진 점을 하나로 합친다"""
    _, a, inv = np.unique(np.round(P * 2e4).astype(int), axis=0, return_index=True, return_inverse=True); F = inv.reshape(-1)[F]
    return P[a], F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])], W[a]
def mesh(k):
    q = J["meshes"][k]["primitives"][0]; at = q["attributes"]; P = acc(at["POSITION"]).astype(float); F = acc(q["indices"]).reshape(-1, 3).astype(int); W = np.zeros((len(P), len(BONES)))
    if "JOINTS_0" in at:
        jn, w = acc(at["JOINTS_0"]), acc(at["WEIGHTS_0"])
        for c in range(4):
            for i in range(len(P)):
                if w[i, c] > 0: W[i, BI.get(fold(names[jn[i, c]]), BI["pelvis"])] += w[i, c]
    else: W[:, BI["Head"]] = 1
    return weld(P, F, W)
BODY, HAIR = mesh(0), mesh(1)

# ---------- 모양 도구. 겹 하나 = (점, 면, 뼈 무게) ----------
def normals(P, F):
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; f = np.cross(b - a, c - a); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, F[:, k], f)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def keep(m, fn):
    """fn(점) >= 0 인 쪽만 남긴다. 경계에 걸친 면은 잘라 옷단이 곧게 나온다"""
    P, F, W = m; d = fn(P); d = np.where(abs(d) < 1e-5, 1e-5, d); PP, WW, new, out = list(P), list(W), {}, []
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in new: a, b = k; t = d[a] / (d[a] - d[b]); new[k] = len(PP); PP.append(P[a] + (P[b] - P[a]) * t); WW.append(W[a] + (W[b] - W[a]) * t)
        return new[k]
    for f in F:
        q = []
        for i in range(3):
            a, b = f[i], f[(i + 1) % 3]
            if d[a] > 0: q.append(a)
            if (d[a] > 0) != (d[b] > 0): q.append(cut(a, b))
        out += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
    return pack(np.array(PP), np.array(out, int).reshape(-1, 3), np.array(WW))
def pack(P, F, W):
    use = np.unique(F); mp = np.full(len(P), -1); mp[use] = np.arange(len(use)); return P[use], mp[F], W[use]
def puff(m, fn, fold_=0.):
    P, F, W = m; k = fn(P); w = (np.sin(P[:, 1] * 61 + P[:, 0] * 23) * np.sin(P[:, 2] * 37 + P[:, 0] * 31 + 1.3) + .6 * np.sin(P[:, 0] * 74 + P[:, 1] * 19)) * fold_       # w = 옷 주름
    return P + normals(P, F) * (k + w)[:, None], F, W
def join(*ms):
    P, F, W, o = [], [], [], 0
    for p, f, w in ms: P.append(p); F.append(f + o); W.append(w); o += len(p)
    return np.concatenate(P), np.concatenate(F), np.concatenate(W)
def rigid(P, F, bone): W = np.zeros((len(P), len(BONES))); W[:, BI[bone]] = 1; return np.array(P, float), np.array(F, int), W
def tube(rings, n=14, cap=False):
    """(x, y, z, 반경 x, 반경 z) 고리를 위에서 아래로 이은 통"""
    P = [(x + rx * np.sin(6.28319 * k / n), y, z + rz * np.cos(6.28319 * k / n)) for x, y, z, rx, rz in rings for k in range(n)]; F = []
    for j in range(len(rings) - 1):
        for k in range(n): a, b, c, d = j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k; F += [(a, d, c), (a, c, b)]
    if cap: F += [(0, k, k + 1) for k in range(1, n - 1)]
    return np.array(P), np.array(F)
def pod(c, r, n=10, m=5, p=.55):
    """모서리를 둥글린 상자(가방). c = 가운데, r = 반 크기"""
    s = lambda v: np.sign(v) * abs(v) ** p; P = [(c[0] + r[0] * s(np.sin(a)) * s(np.cos(b)), c[1] + r[1] * s(np.sin(b)), c[2] + r[2] * s(np.cos(a)) * s(np.cos(b))) for b in np.linspace(1.5, -1.5, m) for a in np.arange(n) * 6.28319 / n]; F = []
    for j in range(m - 1):
        for k in range(n): a, b, e, d = j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k; F += [(a, d, e), (a, e, b)]
    F += [(0, k, k + 1) for k in range(1, n - 1)] + [((m - 1) * n, (m - 1) * n + k + 1, (m - 1) * n + k) for k in range(1, n - 1)]
    return np.array(P), np.array(F)
def simplify(m, target):
    """변을 하나씩 접어 점 수를 줄인다(이차 오차, 원래 점만 남겨 뼈 무게가 그대로 간다). 열린 가장자리는 곧게 지킨다"""
    P, F, W = m
    if len(P) <= target: return m
    F = [tuple(f) for f in F]; at = [set() for _ in P]; Q = np.zeros((len(P), 4, 4)); edge = {}
    for i, f in enumerate(F):
        nn = np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]); l = np.linalg.norm(nn)
        for a in f: at[a].add(i)
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): edge.setdefault((min(a, b), max(a, b)), []).append(nn)
        if l > 1e-12: q = np.append(nn / l, -nn @ P[f[0]] / l); K = np.outer(q, q) * l; Q[list(f)] += K
    for (a, b), fs in edge.items():
        if len(fs) == 1:
            e = P[b] - P[a]; q = np.cross(e, fs[0]); l = np.linalg.norm(q)
            if l > 1e-12: q = np.append(q / l, -q @ P[a] / l); K = np.outer(q, q) * (e @ e) * 3; Q[a] += K; Q[b] += K
    ver = [0] * len(P); alive = [True] * len(P); cnt = len(P); hp = []
    def push(a, b):
        K = Q[a] + Q[b]; o = []
        for s, t in ((a, b), (b, a)): v = np.append(P[t], 1); o.append((float(v @ K @ v) + 1e-9 * float((P[a] - P[b]) @ (P[a] - P[b])), s, t))
        for c, s, t in o: heapq.heappush(hp, (c, s, t, ver[s], ver[t]))
    for a, b in edge: push(a, b)
    near = lambda a: {x for i in at[a] for x in F[i]} - {a}
    while cnt > target and hp:
        c, s, t, vs, vt = heapq.heappop(hp)
        if not (alive[s] and alive[t]) or ver[s] != vs or ver[t] != vt: continue
        if len(near(s) & near(t)) > 2: continue                                    # 살이 두 겹으로 붙는 접기는 피한다
        bad = False
        for i in at[s]:
            f = F[i]
            if t in f: continue
            g = [P[t] if x == s else P[x] for x in f]; o = np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]); q = np.cross(g[1] - g[0], g[2] - g[0])
            if o @ q < .15 * np.linalg.norm(o) * np.linalg.norm(q): bad = True; break      # 뒤집히는 면
        if bad: continue
        for i in list(at[s]):
            f = F[i]
            if t in f: [at[x].discard(i) for x in f]
            else: F[i] = tuple(t if x == s else x for x in f); at[t].add(i)
        Q[t] += Q[s]; alive[s] = False; ver[t] += 1; cnt -= 1
        for x in near(t): push(t, x)
    live = sorted({i for a in range(len(P)) if alive[a] for i in at[a]}); return pack(P, np.array([F[i] for i in live], int).reshape(-1, 3), W)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---------- 체형: 바탕은 여자 몸 하나. 남자·아이는 기본 자세에서 고친다 ----------
def shape(m, sex):
    P, F, W = m; P = P.copy(); x, y, z = P.T; arm = ss(.13, .19, abs(x)) * (y > 1.25)
    if sex in "mc":
        tr = (1 - arm) * (y > .6) * (y < 1.5); w = 1 + tr * (.16 * np.exp(-((y - 1.14) / .11) ** 2) - .07 * np.exp(-((y - .88) / .12) ** 2) + .08 * ss(1.2, 1.4, y)); P[:, 0] = x * w + np.sign(x) * arm * .016
        P[:, 2] = np.where((y > 1.1) & (y < 1.42) & (arm < .5), np.minimum(z, .070), z); P[:, 2] = np.where((y > .78) & (y < 1.05), np.maximum(P[:, 2], -.125), P[:, 2])
        nk = np.exp(-((y - 1.5) / .05) ** 2) * (abs(x) < .1); P[:, 0] *= 1 + .16 * nk
    if sex == "c": h = np.array([0, 1.50, -.01]); q = W[:, BI["Head"]][:, None]; P += (P - h) * .24 * q
    return P, F, W

# ---------- 겹 ----------
hairline = lambda P: P[:, 1] - (1.705 + (P[:, 2] - .085) * 1.02)      # 0 보다 크면 머리카락 자리(이마는 높고 목덜미는 낮은 비스듬한 면)
def head(b): return puff(keep(b, lambda P: np.minimum(.115 - abs(P[:, 0]), P[:, 1] - 1.42)), lambda P: -.010 * ss(.0, .02, hairline(P)))      # 머리카락 밑 살은 조금 들여 비집고 나오지 않게
def hands(b):
    """손: 손가락을 하나하나 만들지 않고 손목 + 모아 쥔 둥근 손"""
    o = [keep(keep(b, lambda P: abs(P[:, 0]) - .645), lambda P: .70 - abs(P[:, 0]))]
    for s, sg in (("l", 1), ("r", -1)): o += [rigid(*pod((sg * .728, 1.412, -.045), (.062, .015, .037), 8, 4, .7), "hand_" + s), rigid(*pod((sg * .705, 1.408, -.002), (.036, .011, .011), 5, 3, .8), "hand_" + s)]
    return join(*o)
def arms(b, x0): return keep(keep(b, lambda P: abs(P[:, 0]) - x0), lambda P: .66 - abs(P[:, 0]))      # 반팔 밖으로 나온 팔
def drape(m, loose):
    """몸통 옷은 살에 붙지 않고 늘어진다: 높이마다 몸 둘레를 감싼 둥근 통보다 안쪽인 점(가슴 사이·허리·가랑이)을 통까지 밀어낸다. loose = 허리가 얼마나 곧게 떨어지는지(0~1)"""
    P, F, W = m; P, W = P.copy(), W.copy(); T = P[abs(P[:, 0]) < .21]; ys = np.arange(.95, 1.37, .035); S = [T[abs(T[:, 1] - y) < .035] for y in ys]
    a = np.array([min(np.abs(q[:, 0]).max(), .185) for q in S]); f = np.array([q[:, 2].max() for q in S]); r = np.array([q[:, 2].min() for q in S]); i = int(np.argmax(f)); f[:i] = np.maximum(f[:i], f[i] * loose + f[:i] * (1 - loose) - .012); a = np.maximum(a, a.max() * loose * .93); r = np.minimum(r, r.min() * loose + r * (1 - loose))
    x, y, z = P.T; A, B, C = (np.interp(y, ys, v) for v in (a, f, r)); cz = (B + C) / 2; D = (B - C) / 2; R = np.maximum(np.hypot(x, z - cz), 1e-6); u, v = abs(x) / R, abs(z - cz) / R; t = ((u / A) ** 2.4 + (v / D) ** 2.4) ** (-1 / 2.4)
    on = ss(.205, .165, abs(x)) * ss(1.40, 1.33, y); k = 1 + np.maximum(t / R - 1, 0) * on; P[:, 0] = x * k; P[:, 2] = cz + (z - cz) * k
    lo = y < .97; h = .55 * ss(.97, .78, y[lo]); s_ = ss(-.1, .1, P[lo, 0]); W[lo] = 0; W[lo, BI["thigh_l"]] = h * s_; W[lo, BI["thigh_r"]] = h * (1 - s_); W[lo, BI["pelvis"]] = 1 - h; return P, F, W
def top(b, hem, body, arm_, fold_, neck=1.488, flare=.012, loose=.6, sleeve=.672):
    m = keep(keep(keep(b, lambda P: P[:, 1] - hem), lambda P: sleeve - abs(P[:, 0])), lambda P: neck - .30 * (P[:, 2] + .03) - P[:, 1])      # 목둘레는 앞이 낮은 비스듬한 선
    m = drape(m, loose); f = lambda P: np.where(abs(P[:, 0]) > .215, arm_, body + flare * ss(hem + .12, hem, P[:, 1])) + .010 * ss(1.455, 1.49, P[:, 1]) * (abs(P[:, 0]) < .12)
    P, F, W = puff(m, f, fold_); return P, F, W
def legs(b, thigh, calf, hi=.90, lo=.075, fold_=0.): return puff(keep(b, lambda P: np.minimum(hi - P[:, 1], P[:, 1] - lo)), lambda P: (calf + (thigh - calf) * ss(.45, .75, P[:, 1])) * (1 - .8 * ss(hi - .09, hi, P[:, 1])), fold_)
def shoes(b):
    P, F, W = puff(keep(b, lambda P: .13 - P[:, 1]), lambda P: .012 + 0 * P[:, 0]); P[:, 1] = np.where(P[:, 1] < .03, -.014, P[:, 1]); return P, F, W
def cloth(hem, w0, w1, top_y=1.0, n=14, deep=.86, k=5, full=.68):
    """외투·치마·윗옷 자락: 허리에서 내려온 통. 아래로 갈수록 두 넓적다리를 따라 움직인다"""
    ys = np.linspace(top_y, hem, k); P, F = tube([(0, y, -.028 + .016 * i / (k - 1), w0 + (w1 - w0) * (i / (k - 1)) ** .8, (w0 + (w1 - w0) * (i / (k - 1)) ** .8) * deep) for i, y in enumerate(ys)], n); W = np.zeros((len(P), len(BONES))); t = ss(.97, full, P[:, 1]); r = ss(-.09, .09, P[:, 0])
    W[:, BI["thigh_l"]] = t * r; W[:, BI["thigh_r"]] = t * (1 - r); W[:, BI["pelvis"]] = 1 - t; return P, F, W
def jacket(b, hem, w0, w1, *a, cut=.925, **kw):
    """윗옷 + 자락. 가랑이 위에서 몸통을 자르고 통으로 이어, 걸을 때 옷이 바지처럼 갈라지지 않게"""
    return join(top(b, cut, *a, **kw), cloth(hem, w0, w1, cut + .03, 12, .80, 3, .76))
def short_hair(b, k=1.):
    P, F, W = keep(keep(b, lambda P: P[:, 1] - 1.5), hairline); P[:, 0] = np.clip(P[:, 0], -.076, .076); return puff((P, F, W), lambda P: .004 + .016 * k * ss(0, .05, hairline(P)), .002 * k)      # 귀는 눌러 머리카락이 날개처럼 뜨지 않게
def cap():
    a = rigid(*tube([(0, 1.80, -.008, .035, .045), (0, 1.785, -.006, .078, .095), (0, 1.745, -.002, .098, .122), (0, 1.69, .0, .101, .126)], 16, True), "Head"); P = [(x, 1.697 - .02 * i, z) for i, z, w in ((0, .108, .085), (1, .195, .06)) for x in (-w, 0, w)]
    P[1] = (0, 1.703, .126); P[4] = (0, 1.683, .213); F = [(0, 3, 4), (0, 4, 1), (1, 4, 5), (1, 5, 2)]; return join(a, rigid(P, F, "Head"), rigid(P, [f[::-1] for f in F], "Head"))
def eyes(b):
    """눈과 눈썹: 얼굴 면에 붙인 작은 어두운 조각"""
    P, F, _ = b; N = normals(P, F); f = P[(P[:, 2] > .02) & (P[:, 1] > 1.55)]; out = []
    for s in (1, -1):
        for y, w, h, t in ((1.648, .0125, .0052, 0), (1.672, .0175, .0030, .003)):
            q = [(s * .031 + dx * w, y + dy * h + (t if dx * s > 0 else 0)) for dx, dy in ((-1, -.3), (0, -1), (1, -.3), (1, .3), (0, 1), (-1, .3))]; p = []
            for x_, y_ in q: d = np.linalg.norm(f[:, :2] - (x_, y_), axis=1); i = np.argsort(d)[:4]; g = 1 / (d[i] + 1e-4); p.append((x_, y_, (f[i, 2] * g).sum() / g.sum() + .009))
            out.append(rigid(p, [(0, i, i + 1) for i in range(1, 5)], "Head"))
    return join(*out)
def strap(pts, w, bones):
    """어깨끈: 점들을 잇는 얇은 띠"""
    P, F = [], []
    for x, y, z in pts: P += [(x - w, y, z), (x + w, y, z)]
    for i in range(len(pts) - 1): a = i * 2; F += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
    F += [f[::-1] for f in F]; W = np.zeros((len(P), len(BONES)))
    for i in range(len(pts)): W[i * 2:i * 2 + 2, BI[bones[i]]] = 1
    return np.array(P), np.array(F), W
def backpack(d):
    """배낭. d = 옷 두께만큼 어깨끈을 앞·위로 띄우는 거리(옷 속에 묻혀 군데군데 비치지 않게)"""
    f = lambda s: [(s * .105, 1.40, -.15), (s * .112, 1.475 + d * .8, -.05), (s * .108, 1.43 + d * .5, .075 + d), (s * .108, 1.30, .118 + d), (s * .13, 1.13, .085 + d)]; b = ["spine_03"] * 4 + ["spine_02"]
    return join(rigid(*pod((0, 1.245, -.205), (.145, .20, .085)), "spine_03"), strap(f(1), .018, b), strap(f(-1), .018, b))
def tote(): return join(rigid(*pod((.235, .90, -.05), (.045, .115, .13)), "pelvis"), strap([(.215, 1.0, .02), (.140, 1.482, -.03), (.215, 1.0, -.11)], .012, ["pelvis", "spine_03", "pelvis"]))

# 색 칸 번호(web/people.js 의 색 표와 같은 순서). 겹마다 (칸, 가까운 모양 점 수 목표, 모양)
SKIN, TOP, BOTTOM, SHOE, HAIRC, BAG, DARK, LEG = range(8)
def kinds():
    m, w, c = shape(BODY, "m"), shape(BODY, "w"), shape(BODY, "c"); lh = HAIR
    base = lambda b, hd=130: [(SKIN, hd, head(b)), (SKIN, 110, hands(b)), (SHOE, 60, shoes(b)), (DARK, 24, eyes(b))]
    yield "man", base(m) + [(TOP, 210, jacket(m, .80, .203, .212, .028, .026, .004, flare=.0)), (BOTTOM, 120, legs(m, .018, .034, .86, fold_=.004)), (HAIRC, 60, short_hair(m))]
    yield "padding", base(m) + [(TOP, 210, jacket(m, .79, .222, .218, .050, .042, .006, 1.50, flare=.0)), (BOTTOM, 120, legs(m, .018, .030, .86, fold_=.004)), (HAIRC, 50, short_hair(m, .15)), (BAG, 42, cap()), (BAG, 90, backpack(.034))]
    yield "woman", base(w) + [(TOP, 210, jacket(w, .84, .203, .207, .018, .018, .003, flare=.0, loose=.35)), (BOTTOM, 110, legs(w, .008, .012, .93)), (HAIRC, 120, lh), (BAG, 70, tote())]
    yield "coat", base(w) + [(TOP, 210, top(w, .97, .026, .026, .003, 1.50, .004, .5)), (TOP, 70, cloth(.50, .204, .250, 1.01)), (BOTTOM, 90, legs(w, .006, .010, .64)), (HAIRC, 120, lh)]
    yield "skirt", base(w) + [(TOP, 210, jacket(w, .86, .208, .214, .022, .022, .003, flare=.0, loose=.45)), (BOTTOM, 60, cloth(.53, .172, .222, .93)), (LEG, 90, legs(w, .002, .002, .66)), (HAIRC, 120, lh)]
    yield "child", base(c) + [(TOP, 210, jacket(c, .79, .220, .218, .046, .038, .005, flare=.0)), (BOTTOM, 110, legs(c, .020, .032, .86, fold_=.004)), (HAIRC, 60, short_hair(c)), (BAG, 90, backpack(.030))]
    # 여름 차림: 반팔
    yield "tee", base(m) + [(TOP, 180, jacket(m, .81, .203, .208, .020, .030, .003, flare=.0, sleeve=.36)), (SKIN, 70, arms(m, .33)), (BOTTOM, 120, legs(m, .018, .030, .86, fold_=.004)), (HAIRC, 60, short_hair(m))]
    yield "dress", base(w) + [(TOP, 180, top(w, .95, .018, .024, .003, flare=.004, loose=.35, sleeve=.33)), (TOP, 60, cloth(.52, .190, .245, .99)), (SKIN, 70, arms(w, .30)), (SKIN, 80, legs(w, .0, .0, .62)), (HAIRC, 120, lh), (BAG, 70, tote())]
    yield "kid", base(c) + [(TOP, 180, jacket(c, .80, .208, .210, .024, .032, .003, flare=.0, sleeve=.38)), (SKIN, 70, arms(c, .35)), (BOTTOM, 80, legs(c, .026, .040, .86, .50, .003)), (SKIN, 70, legs(c, .0, .0, .56)), (HAIRC, 60, short_hair(c)), (BAG, 90, backpack(.020))]

# ---------- 움직임. 원본의 걷는 동작은 발이 끌리고 뒤로 처져 쓰지 않고, 보통 걸음의 관절 각도(보행 분석에서 흔히 쓰는 대략의 곡선)로 만든다 ----------
JOINT0 = {b: np.linalg.inv(INV[names.index(b)])[:3, 3] for b in BONES}
CHAIN = [("pelvis", None), ("spine_01", "pelvis"), ("spine_02", "spine_01"), ("spine_03", "spine_02"), ("neck_01", "spine_03"), ("Head", "neck_01")] + [x for s in "lr" for x in ((f"clavicle_{s}", "spine_03"), (f"upperarm_{s}", f"clavicle_{s}"), (f"lowerarm_{s}", f"upperarm_{s}"), (f"hand_{s}", f"lowerarm_{s}"), (f"thigh_{s}", "pelvis"), (f"calf_{s}", f"thigh_{s}"), (f"foot_{s}", f"calf_{s}"), (f"ball_{s}", f"foot_{s}"))]
# 0 % = 발뒤꿈치가 닿는 때, 10 % 간격의 각도(도). 엉덩이(+앞) · 무릎(+굽힘) · 발목(+발끝 듦) · 발가락(+젖힘)
HIP = (25, 22, 14, 5, -4, -10, -5, 11, 23, 27); KNEE = (4, 14, 16, 10, 6, 13, 36, 58, 44, 14); ANKLE = (0, -5, 3, 7, 9, 4, -15, -8, 0, 2); TOE = (0, 0, 0, 0, 6, 22, 22, 4, 0, 0)
def curve(c, t):
    """주기 곡선을 매끈하게 읽는다"""
    t = t % 1 * 10; i = int(t); u = t - i; a, b, d, e = (c[(i + k) % 10] for k in (-1, 0, 1, 2)); return b + .5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a)))
def rot(ax, deg): c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg)); return np.array({"x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]], "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
SOLE = [(.0, .0, -.135), (.0, .0, .06), (.0, .0, .13)]          # 뒤꿈치·앞꿈치·발끝(발목 가운데 기준 x)
def pose(kind, t):
    """kind = walk(t = 주기 0~1) 또는 idle(0~1) → 뼈마다 3×4 행렬(기본 자세의 점에 바로 곱한다)"""
    R = {b: np.eye(3) for b in BONES}; sway = np.sin(6.28319 * t)
    for s, sg, ph in (("l", 1, t), ("r", -1, t + .5)):
        if kind == "walk":
            arm = -np.cos(6.28319 * (ph + .02)); hip, knee, ank, toe = (curve(c, ph) for c in (HIP, KNEE, ANKLE, TOE)); up, fore = 3 + 19 * arm, 20 + 11 * arm
        else: hip, knee, ank, toe, up, fore = (1, 3, 2, 0, 1 + sway, 14 + 2 * sway) if sg > 0 else (7, 13, 6, 0, 3 - sway, 20)
        R["thigh_" + s] = rot("z", -sg * (1.5 if kind == "walk" else -2.5)) @ rot("x", -hip); R["calf_" + s] = rot("x", knee); R["foot_" + s] = rot("y", sg * 6) @ rot("x", -ank); R["ball_" + s] = rot("x", -toe)
        R["clavicle_" + s] = rot("z", -sg * 7); R["upperarm_" + s] = rot("x", -up) @ rot("z", -sg * 72); R["lowerarm_" + s] = rot("y", -sg * fore); R["hand_" + s] = rot("y", -sg * 8)
    if kind == "walk":
        tw = np.cos(6.28319 * t); R["pelvis"] = rot("y", -4 * tw) @ rot("z", 1.5 * np.sin(6.28319 * t)) @ rot("x", 2); R["spine_02"] = rot("y", 5 * tw); R["spine_03"] = rot("y", 5 * tw); R["neck_01"] = rot("y", -6 * tw)
    else: R["pelvis"] = rot("z", 1.5); R["spine_02"] = rot("z", -2 + .6 * sway) @ rot("x", 1); R["Head"] = rot("y", 7 * sway) @ rot("x", 4)
    G = {}
    for b, up_ in CHAIN: A = np.eye(4); j = JOINT0[b]; A[:3, :3] = R[b]; A[:3, 3] = j - R[b] @ j; G[b] = G[up_] @ A if up_ else A
    low = min((G[bn + s] @ np.array([JOINT0["foot_" + s][0], y, z, 1]))[1] for s in "lr" for (x, y, z), bn in zip(SOLE, ("foot_", "foot_", "ball_")))      # 낮은 발바닥이 땅에 닿게 몸 전체를 올리고 내린다
    for b in G: G[b][1, 3] -= low
    return np.stack([G[b][:3] for b in BONES])
if __name__ == "__main__":
    M = np.stack([pose("walk", i / WALK) for i in range(WALK)] + [pose("idle", i / IDLE) for i in range(IDLE)])
    # 보폭: 땅에 닿은 발이 뒤로 가는 거리를 재서 한 주기에 몸이 나아가는 거리를 구한다 → 화면에서 발이 미끄러지지 않게
    z = [(pose("walk", t)[BI["foot_l"]] @ np.array([.111, 0, 0, 1]))[2] for t in np.linspace(.12, .42, 7)]; stride = float((z[0] - z[-1]) / .30); print("보폭(한 주기)", round(stride, 3), "m")
    P8, JN, WT, FC, table = [], [], [], [], {}; v0 = f0 = 0
    KS = list(kinds()); goal = lambda lod, aim: max(6 if lod == "far" else 10, round(aim * BUDGET[lod]))
    with Pool() as pool: done = iter(pool.starmap(simplify, [(m, goal(l, aim)) for _, ls in KS for l in BUDGET for slot, aim, m in ls if slot != DARK or l == "near"], chunksize=1))
    for name, layers in KS:
        table[name] = {}
        for lod in BUDGET:
            vs, runs, fs = 0, [], []
            for slot, aim, m in layers:
                if (slot == DARK and lod != "near"): continue
                P, F, W = next(done)
                if len(F) == 0: continue
                o = np.argsort(-W, axis=1)[:, :3]; w = np.take_along_axis(W, o, 1); w = np.round(w / w.sum(1, keepdims=True) * 255).astype(int); w[:, 0] = 255 - w[:, 1] - w[:, 2]
                P8.append(np.round(P * 10000).astype("<i2")); JN.append(o.astype("u1")); WT.append(w.astype("u1")); FC.append((F + vs).astype("<u2")); fs.append(len(F)); runs.append([slot, len(P)]); vs += len(P)
            table[name][lod] = {"v": [v0, vs], "f": [f0, sum(fs)], "s": runs}; v0 += vs; f0 += sum(fs)
        print(name, {l: (table[name][l]["v"][1], table[name][l]["f"][1]) for l in BUDGET})
    e = lambda a: base64.b64encode(np.concatenate(a).tobytes()).decode()
    DST.write_text(f'''// 행인 몸 자료: 점·면·뼈 무게와 걷는·서 있는 동작. scripts/build_people_body.py 가 만든다(직접 고치지 않는다).
// 몸의 원본: Quaternius 'Universal Base Characters' (CC0 1.0). 읽는 곳: people.js.
export const BODY = {json.dumps({"walk": WALK, "idle": IDLE, "bones": len(BONES), "stride": round(stride, 3), "kinds": table}, separators=(",", ":"))};
export const POS = "{e(P8)}";
export const JOINT = "{e(JN)}";
export const WEIGHT = "{e(WT)}";
export const FACE = "{e(FC)}";
export const POSE = "{base64.b64encode(M.astype("<f4").tobytes()).decode()}";
'''); print(DST.name, DST.stat().st_size // 1024, "KB")
