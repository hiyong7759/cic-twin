"""적·동네 사람을 깎는 도구 모음(build_cast.py 가 쓴다). Blender 없이 numpy 만으로 glb 를 바로 쓴다.

왜: 이 캐릭터들은 사람 몸이 아니라 '간판에서 뜯겨 나온 홀로그램'이라, 곡선을 따라 단면을 쌓고 얇은 판·관을 붙이는 것만으로 충분하다.
    Blender 를 거치지 않으면 아홉 개를 몇 초에 다시 만들 수 있어 그림을 보며 고치기 쉽다.

좌표: 미터, Y 위, +Z 앞, +X 캐릭터의 왼쪽(게임·three.js 와 같다). 뼈는 모두 기본 자세에서 회전이 0 이라 동작을 세계 축 각도로 적는다.
재질 이름: Main(홀로그램 몸, 게임이 성질 색으로 칠함) · holo_fin(지느러미·꽃잎) · tube(네온관) · core(하얗게 타는 심)
          · toon(러너와 같은 만화식 색표) · sign(간판 글자) · outline(외곽선).
          적(mob_)은 Main·holo_fin 을 grid 가 저절로 각진 조각으로 깬다(shatter). 편을 가르는 테두리는 게임이 두른다(web/dungeon/rim.js). 홀로그램 셋의 무늬·지직거림은 web/dungeon/holo.js 가 그린다.
"""
import io, json, math, struct
import numpy as np
from PIL import Image, ImageDraw

A = lambda *v: np.array(v, float)
LIGHT = A(-.35, .62, .75) / np.linalg.norm([-.35, .62, .75])            # 러너와 같은 빛 방향(왼쪽 위 앞)

# ───────── 색표: 러너(runner_kit.RAMP)와 같은 세 단계. 앞 넷은 러너와 같은 값 ─────────
RAMP = {
    "jacket": ((33, 31, 46), (46, 44, 63), (58, 56, 78)), "frame": ((29, 29, 44), (48, 49, 72), (63, 64, 93)),
    "grey": ((58, 58, 86), (84, 85, 120), (112, 113, 152)), "inner": ((15, 14, 22), (19, 18, 27), (24, 23, 34)),
    "steel": ((66, 72, 104), (104, 112, 150), (150, 160, 200)), "white": ((150, 154, 196), (184, 188, 226), (206, 210, 240)),
    "skin": ((192, 150, 167), (220, 182, 195), (228, 192, 204)),
    "rust": ((92, 40, 40), (150, 66, 48), (196, 96, 62)), "amber": ((150, 86, 30), (214, 138, 48), (246, 184, 92)),
    "teal": ((18, 52, 66), (28, 80, 96), (44, 112, 126)), "plum": ((52, 26, 66), (82, 42, 100), (112, 62, 132)),
    "cloak": ((36, 33, 62), (56, 52, 92), (80, 75, 124)), "cream": ((150, 134, 150), (206, 192, 200), (232, 222, 226)),
}
# 피아식별(사용자 2026-12-22): 색마다 뜻을 하나씩만 준다. 적 = 빨강, 동네 사람 = 주황·호박색. 노랑은 위험 예고에만 쓰므로 누구의 색표에도 넣지 않는다.
SIDE_RAMP = {
    "mob": {"jacket": ((26, 14, 20), (38, 20, 28), (52, 28, 38)), "frame": ((24, 13, 19), (40, 21, 29), (60, 32, 42)), "grey": ((42, 24, 32), (64, 36, 46), (92, 52, 64)), "inner": ((12, 6, 10), (17, 8, 13), (24, 11, 18)),
            "steel": ((60, 34, 42), (92, 52, 62), (134, 78, 90)), "white": ((120, 60, 70), (170, 84, 96), (206, 110, 122)), "rust": ((84, 10, 20), (140, 16, 30), (190, 30, 44)), "amber": ((84, 10, 20), (140, 16, 30), (190, 30, 44)), "cream": ((104, 44, 54), (160, 70, 82), (204, 104, 116))},
    "npc": {"jacket": ((44, 30, 28), (62, 43, 38), (84, 60, 50)), "frame": ((52, 38, 36), (78, 58, 52), (108, 82, 70)), "grey": ((84, 66, 60), (120, 96, 84), (156, 128, 110)), "inner": ((22, 14, 14), (30, 20, 18), (42, 28, 24)),
            "steel": ((104, 84, 74), (150, 124, 106), (196, 166, 142)), "white": ((150, 116, 90), (190, 152, 120), (216, 180, 146)), "rust": ((112, 62, 28), (166, 98, 42), (208, 132, 62)), "amber": ((158, 80, 22), (222, 122, 36), (250, 156, 66)),
            "teal": ((124, 70, 26), (182, 110, 40), (222, 144, 62)), "plum": ((82, 48, 30), (118, 72, 42), (154, 100, 60)), "cloak": ((84, 50, 34), (128, 78, 48), (172, 110, 68)), "cream": ((138, 106, 82), (180, 144, 112), (208, 172, 138)), "skin": ((196, 146, 126), (226, 178, 154), (238, 196, 172))},
}
KEYS = list(RAMP); CUT = (.36, .86); PW, PH = 128, 16 * len(KEYS)


def png(im):
    b = io.BytesIO(); im.save(b, "PNG", optimize=True); return b.getvalue()


def palette(glow=1.0, side=""):
    ramp = {**RAMP, **SIDE_RAMP.get(side, {})}
    a = np.zeros((PH, PW, 3), np.uint8); u = np.linspace(0, 1, PW)
    for i, k in enumerate(KEYS):
        a[i * 16:i * 16 + 16] = (np.array(ramp[k])[np.where(u < CUT[0], 0, np.where(u > CUT[1], 2, 1))] * glow).astype(np.uint8)[None]
    return png(Image.fromarray(a))


SIGN_COLS = {"mob": ((255, 34, 52), (214, 22, 44), (255, 74, 84), (168, 16, 36)), "npc": ((255, 132, 36), (255, 164, 84), (255, 108, 30), (255, 190, 132))}


def sign_atlas(side):
    """간판 글자: 실제 글자·상호가 아니라 획을 조합해 만든 가짜 글자. 세로 간판 8칸(색 넷 × 두 벌)"""
    W, H = 512, 512; im = Image.new("RGB", (W, H), (10, 6, 24)); d = ImageDraw.Draw(im); rng = np.random.default_rng(7)
    for c in range(8):
        col = SIGN_COLS[side][c % 4]; x0 = c * 64; dim = tuple(int(v * .13) + 6 for v in col)
        d.rectangle((x0 + 3, 3, x0 + 60, 508), fill=dim, outline=col, width=4)
        for r in range(8):
            y0 = 14 + r * 61; g = [(x0 + 15 + 17 * i, y0 + 5 + 14 * j) for j in range(4) for i in range(3)]
            if rng.random() < .1: continue                              # 꺼진 글자
            for _ in range(5):
                i, j = rng.integers(0, 3), rng.integers(0, 4); k = rng.integers(0, 4)
                a = g[j * 3 + i]; b = {0: g[j * 3 + 2 - i], 1: g[(3 - j) * 3 + i], 2: g[j * 3 + (i + 1) % 3], 3: g[((j + 1) % 4) * 3 + i]}[k]
                d.line((a, b), fill=col, width=6)
                for q in (a, b): d.ellipse((q[0] - 3, q[1] - 3, q[0] + 3, q[1] + 3), fill=col)
    return png(im)


# ───────── 수학 ─────────
def nrm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def ss(t): t = min(1.0, max(0.0, t)); return t * t * (3 - 2 * t)
def quat(axis, ang): a = {"x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}.get(axis, axis); a = nrm(A(*a)); s = math.sin(ang / 2); return np.append(a * s, math.cos(ang / 2))
def qmul(p, q):
    x, y, z, w = p; X, Y, Z, W = q
    return A(w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z)
def rot(p, axis, ang):
    q = quat(axis, ang); u, w = q[:3], q[3]; p = np.asarray(p, float); return p + 2 * np.cross(u, np.cross(u, p) + w * p)


LOOPS = {"Idle": 3, "Walking": 2, "Running": 2}                          # 반복 동작 → 몇 바퀴를 한 동작으로 묶나(바퀴마다 크기가 조금씩 달라 되풀이가 덜 보인다)


def rvec(q): q = q if q[3] >= 0 else -q; s = float(np.linalg.norm(q[:3])); return q[:3] / s * 2 * math.atan2(s, float(q[3])) if s > 1e-9 else q[:3] * 0


def simulate(m, name, sec, fn, hz=4.0, z=.5, soft={}, sway=.35, drift=.05, settle=.45):
    """정해 준 자세를 목표로만 삼고, 조각마다 스프링으로 따라가게 한다 → 늦게 따라오고, 지나쳤다 돌아오고, 몸이 움직이면 끝이 끌린다.
    스프링 때문에 늦는 만큼(2z/w) 목표를 앞당겨 읽어 때리는 순간은 어긋나지 않는다. (시각, 프레임마다 fn 과 같은 모양) 을 돌려준다"""
    turned = name.endswith(("B", "C")); base = name[:-1] if turned else name; cyc = LOOPS.get(base, 0); dur = sec * (cyc or 1) + (settle if name.startswith("Death") or base == "Shift" else 0); H = 1 / 240; B = len(m.bn); N = round(dur / H); wrap = {}; seed = sum(map(ord, m.name + name)); rnd = np.random.default_rng(seed).uniform(0, 2 * math.pi, (3, 3))
    if cyc:
        a, b = fn(0), fn(1)                                             # 한 바퀴에 끝까지 돌아오지 않는 뼈(빙글 도는 고리)는 돈 만큼 쌓아 간다
        for k in b:
            if "r" in b[k]:
                q0, q1 = qlist(a.get(k, {}).get("r")), qlist(b[k]["r"]); d = rvec(qmul(q1, A(-q0[0], -q0[1], -q0[2], q0[3]))); full = sum(abs(x[1]) for x in b[k]["r"]) > 1.9 * math.pi
                if np.linalg.norm(d) > 1e-3 or full: wrap[k] = d

    else:
        for u in np.linspace(0, 1, 25):
            for k, v in fn(u).items():
                if sum(abs(x[1]) for x in v.get("r", [])) > 1.9 * math.pi: wrap[k] = np.zeros(3)      # 한 바퀴 가까이 도는 뼈

    def goal(tm):                                                       # 목표: 회전 벡터·이동·크기
        if cyc: u = tm / sec; f = u - math.floor(u); f = f + (.38 if base != "Idle" else .15) * math.sin(2 * math.pi * f) / (2 * math.pi); amp = 1 if turned else 1 + .22 * math.sin(2 * math.pi * u / cyc + seed)      # 변신한 자세(B)는 크기를 흔들면 조각 자리가 어긋나므로 그대로. 빠르게 치고 천천히 되돌린다
        else: f, amp = min(1.0, max(0.0, tm / sec)), 1
        return fn(f), amp

    raw = []
    for k in range(N + (0 if cyc else 1)):
        d, amp = goal(k * H); R = np.zeros((B, 3)); M = np.zeros((B, 3)); Z = np.ones((B, 3))
        for i, b in enumerate(m.bn):
            v = d.get(b)
            if not v: continue
            if "r" in v and b not in wrap:
                R[i] = rvec(qlist(v["r"])) * amp; a = np.linalg.norm(R[i])
                if raw and a > 1.5: o = R[i] * (1 - 2 * math.pi / a); R[i] = o if np.linalg.norm(o - raw[-1][0][i]) < np.linalg.norm(R[i] - raw[-1][0][i]) else R[i]      # 반 바퀴를 넘겨도 이어지게
            if "m" in v: M[i] = A(*v["m"]) * amp
            if "s" in v: Z[i] = v["s"]
        if cyc:                                                         # 떠 있는 몸이 제멋대로 흘러 다닌다(한 동작 길이에 맞아떨어져 이음매가 없다)
            T = 2 * math.pi * k / N; size = float(np.ptp(m.bp[:, 1])) or 1; M[0] += drift * size * np.sin(A(1, 2, 1) * T + rnd[0]) * (.6, .5, .6); R[0] += drift * 1.2 * np.sin(A(1, 1, 2) * T + rnd[1])
        raw.append((R, M, Z))
    def at(k): return raw[k % N if cyc else min(k, N)]
    f0 = np.array([next((h for p, h in soft.items() if b.startswith(p)), hz) for b in m.bn]); f0[0] = max(9.0, hz * 2); w = 2 * math.pi * f0; ze = np.full(B, z); ze[0] = .8; lead = 2 * ze / w; spin = np.array([b in wrap for b in m.bn]); L = np.round(lead / H).astype(int)
    kid = [next((j for j, p in enumerate(m.par) if p == i), None) for i in range(B)]; tip = np.array([nrm(m.bp[kid[i]] - m.bp[i]) if kid[i] is not None and np.linalg.norm(m.bp[kid[i]] - m.bp[i]) > 1e-6 else (nrm(m.bp[i] - m.bp[m.par[i]]) if m.par[i] >= 0 and np.linalg.norm(m.bp[i] - m.bp[m.par[i]]) > 1e-6 else A(0, 0, 0)) for i in range(B)])
    par = np.array([over(m, i) for i in range(B)]); still = np.array([b.startswith("G_") for b in m.bn]); x, mv, sc = (v.copy() for v in at(0)); vx, vm, vs = np.zeros((B, 3)), np.zeros((B, 3)), np.zeros((B, 3)); ax = np.zeros((B, 3)); T, K = [], []; step = 8; runs = 3 if cyc else 1; I = np.arange(B)
    for k in range(N * runs + 1):
        keep = k >= N * (runs - 1)
        if keep and (k - N * (runs - 1)) % step == 0 or k == N * runs:
            kk = k - N * (runs - 1); fr = {}
            for i, b in enumerate(m.bn):
                a = float(np.linalg.norm(x[i])); fr[b] = dict(r=[(tuple(x[i] / a) if a > 1e-9 else "x", a)], m=tuple(mv[i]), s=sc[i].copy())
                if spin[i]:                                             # 도는 고리는 스프링 없이 고르게 돈다
                    u = kk * H / sec if cyc else min(1.0, kk * H / sec); c = math.floor(u + 1e-9) if cyc else 0; a = float(np.linalg.norm(wrap[b])); q = qlist(([(tuple(wrap[b] / a), a * c)] if a > 1e-3 else []) + list(fn(max(0.0, u - c)).get(b, {}).get("r", []))); n = float(np.linalg.norm(q[:3])); fr[b]["r"] = [(tuple(q[:3] / n) if n > 1e-9 else "x", 2 * math.atan2(n, float(q[3])))]
            T.append(kk * H); K.append(fr)
        G = [at(k + l) for l in sorted(set(L))]; ix = {l: n for n, l in enumerate(sorted(set(L)))}; gr = np.array([G[ix[l]][0][i] for i, l in enumerate(L)]); gm = np.array([G[ix[l]][1][i] for i, l in enumerate(L)]); gs = np.array([G[ix[l]][2][i] for i, l in enumerate(L)])
        W = w[:, None]; Z_ = ze[:, None]; am = W * W * (gm - mv) - 2 * Z_ * W * vm; pull = np.zeros((B, 3)); q = par >= 0; pull[q] = -sway * ax[par[q]]; pull[1:] -= sway * np.cross(tip[1:], am[0]) * .6; pull[still] = 0      # 몸이 갑자기 움직이면 끝은 뒤에 남으려 한다
        ax = np.clip(W * W * (gr - x) - 2 * Z_ * W * vx + np.clip(pull, -120, 120), -4000, 4000); vx += ax * H; x = x + vx * H; vm += am * H; mv = mv + vm * H; vs += (W * W * (gs - sc) - 2 * Z_ * W * vs) * H; sc = sc + vs * H
    if cyc: K[-1] = {b: {**K[0][b], "r": K[-1][b]["r"] if b in wrap else K[0][b]["r"]} for b in K[0]}
    for b in m.bn:                                                      # 한 번도 안 움직인 값은 뺀다(파일 크기)
        if all(abs(k[b]["r"][0][1]) < 1e-4 for k in K): [k[b].pop("r") for k in K]
        if all(max(map(abs, k[b]["m"])) < 1e-5 for k in K): [k[b].pop("m") for k in K]
        if all(np.abs(k[b]["s"] - 1).max() < 1e-4 for k in K): [k[b].pop("s") for k in K]
    return np.array(T), K


def over(m, i):
    """부모 뼈. 자라는 크기만 맡는 뼈(G_, build_grow.py)는 건너뛰어 흔들림이 그 너머로 이어지게 한다"""
    i = m.par[i]
    while i >= 0 and m.bn[i].startswith("G_"): i = m.par[i]
    return i


def qlist(r):
    q = A(0, 0, 0, 1)
    for a, g in r or []: q = qmul(quat(a, g), q)
    return q


def bounce(t, hit=.55, b=.10):
    """떨어져 부딪고 두 번 튄다: 0 → 1. 떨어질 때는 점점 빨라진다"""
    if t < hit: return (t / hit) ** 2
    for w, h in ((.26, b), (.16, b * .25)):
        if t < hit + w: u = (t - hit) / w; return 1 - 4 * h * u * (1 - u)
        hit += w
    return 1.0


def curve(pts, n):
    """점들을 지나는 매끈한 곡선(Catmull-Rom)을 같은 간격 n 점으로"""
    P = np.asarray(pts, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for t in np.linspace(0, 1, 24, endpoint=False): out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.array(out + [P[-2]]); s = np.append(0, np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1)))
    return np.stack([np.interp(np.linspace(0, s[-1], n), s, out[:, k]) for k in range(P.shape[1])], 1)


def lerp_tab(tab, s):
    """[(위치, 값…)…] 표를 부드럽게 읽는다"""
    T = np.array(tab, float); s = np.asarray(s, float); i = np.clip(np.searchsorted(T[:, 0], s, "right") - 1, 0, len(T) - 2)
    f = np.clip((s - T[i, 0]) / (T[i + 1, 0] - T[i, 0]), 0, 1); m = np.gradient(T[:, 1:], T[:, 0], axis=0); h = (T[i + 1, 0] - T[i, 0])[:, None]; f = f[:, None]
    return (2 * f ** 3 - 3 * f ** 2 + 1) * T[i, 1:] + (f ** 3 - 2 * f ** 2 + f) * h * m[i] + (3 * f ** 2 - 2 * f ** 3) * T[i + 1, 1:] + (f ** 3 - f ** 2) * h * m[i + 1]


def frames(path, side=(1, 0, 0)):
    """곡선 위 좌표축(앞 T, 왼쪽 S, 위 U). 꼬이지 않게 앞 점의 축을 이어 간다"""
    P = np.asarray(path, float); T = nrm(np.gradient(P, axis=0)); S = np.zeros_like(P); s = A(*side)
    for i, t in enumerate(T): s = nrm(s - t * s.dot(t)); S[i] = s
    return T, S, np.cross(T, S)


class Model:
    def __init__(self, name, bones):
        """bones: [(이름, 부모, (x, y, z))] — 부모가 먼저"""
        self.name = name; self.bn = [b[0] for b in bones]; self.par = [self.bn.index(b[1]) if b[1] else -1 for b in bones]; self.bp = np.array([b[2] for b in bones], float)
        self.prim = {}; self.anims = []; self.side = name[:3]; self.foe = self.side == "mob"; self.rng = np.random.default_rng(sum(map(ord, name)))

    # 가중치 ----------------------------------------------------------------------------------
    def W(self, w, P, ring=None):
        n = len(P); M = np.zeros((n, len(self.bn)))
        if isinstance(w, str): M[:, self.bn.index(w)] = 1
        elif callable(w): M = w(P)
        else:                                                          # (뼈줄, 고리마다 0~1 위치): 관절에서 반반씩 섞는다
            names, t = w; t = np.asarray(t, float); t = np.repeat(t, n // len(t)) if len(t) != n else t; u = np.clip(t * len(names) - .5, 0, len(names) - 1 - 1e-6); k = u.astype(int); f = u - k
            ids = np.array([self.bn.index(x) for x in names]); M[np.arange(n), ids[k]] += 1 - f; M[np.arange(n), ids[np.minimum(k + 1, len(ids) - 1)]] += f
        return M

    def add(self, mat, P, F, w, uv=None, grad=None, col=None, flat=False, line=0.0, N=None, tone=None):
        P = np.asarray(P, float); F = np.asarray(F, int); M = self.W(w, P); uv = np.zeros((len(P), 2)) if uv is None else np.asarray(uv, float); g = np.zeros(len(P)) if grad is None else np.broadcast_to(np.asarray(grad, float), (len(P),))
        # 같은 자리 점은 법선을 함께 쓴다(이음매·외곽선이 벌어지지 않게)
        fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); _, ix = np.unique(np.round(P, 5), axis=0, return_inverse=True); ix = ix.ravel()
        acc = np.zeros((ix.max() + 1, 3)); [np.add.at(acc, ix[F[:, k]], fn) for k in range(3)]; SN = nrm(acc)[ix]
        if line:
            self._push("outline", P + SN * line, F[:, ::-1], SN, uv * 0, g, M)
        if flat:
            q = F.ravel(); P, M, uv, g = P[q], M[q], uv[q], g[q]; NN = np.repeat(nrm(fn), 3, 0); F = np.arange(len(q)).reshape(-1, 3)
        else: NN = SN if N is None else N
        if mat == "toon":
            u = .5 + .5 * NN @ LIGHT if tone is None else np.full(len(P), (.18, .6, .93)[tone]); uv = np.stack([np.clip(u, .02, .98), np.full(len(P), (KEYS.index(col) * 16 + 8) / PH)], 1)
        self._push(mat, P, F, NN, uv, g, M)

    def _push(self, mat, P, F, N, uv, g, M):
        d = self.prim.setdefault(mat, dict(P=[], F=[], N=[], uv=[], g=[], M=[], n=0)); d["F"].append(F + d["n"]); d["n"] += len(P)
        for k, v in zip(("P", "N", "uv", "g", "M"), (P, N, uv, g, M)): d[k].append(np.array(v))

    # 면 --------------------------------------------------------------------------------------
    def grid(self, G, mat, w, closed=False, uv=None, grad=None, col=None, flat=False, line=0.0, caps=False, tone=None, out=None):
        """G: (줄, 칸, 3) 점판. closed 면 칸 방향으로 닫힌 통. 통은 바깥을 보게 뒤집는다"""
        G = np.asarray(G, float); R, C = G.shape[:2]
        if closed: G = np.concatenate([G, G[:, :1]], 1); C += 1
        uvg = np.stack(np.meshgrid(np.linspace(0, 1, C), np.linspace(0, 1, R)), -1)[..., ::-1] if uv is None else np.asarray(uv, float).reshape(R, C, 2)
        if self.foe and mat in ("Main", "holo_fin") and self.shatter(G, mat, w, closed, out): return
        g_ = np.asarray(0 if grad is None else grad, float); gr = (np.concatenate([g_, g_[:, :1]], 1) if closed else g_).ravel() if g_.ndim == 2 else np.repeat(np.broadcast_to(g_, (R,)), C)
        i = np.arange(R * C).reshape(R, C); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel(); F = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
        P = G.reshape(-1, 3)
        if closed or out is not None:
            ctr = np.repeat(G[:, :-1].mean(1) if closed else np.broadcast_to(A(*out), (R, 3)), C, 0); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
            if (fn * (P[F].mean(1) - ctr[F].mean(1))).sum() < 0: F = F[:, ::-1]
        if isinstance(w, tuple): w = (w[0], np.repeat(np.asarray(w[1], float), C))
        self.add(mat, P, F, w, uvg.reshape(-1, 2), gr, col, flat, line, tone=tone)
        if caps:
            for r, e in ((0, G[0] - G[1]), (R - 1, G[-1] - G[-2])):
                ring = G[r, :-1]; n = len(ring); Q = np.vstack([ring, ring.mean(0)]); f = np.array([(k, (k + 1) % n, n) for k in range(n)]); q = np.cross(Q[f[:, 1]] - Q[f[:, 0]], Q[f[:, 2]] - Q[f[:, 0]]).sum(0)
                if q @ e.mean(0) < 0: f = f[:, ::-1]
                self.add(mat, Q, f, (w[0], np.full(n + 1, w[1][r * C])) if isinstance(w, tuple) else w, None, gr[r * C], col, True, 0, tone=tone)

    # 적의 몸 = 깨진 조각 -----------------------------------------------------------------------
    def shatter(self, G, mat, w, closed, out):
        """점판을 큰 각진 조각으로 쪼개 틈을 벌리고 들쭉날쭉 띄운다. 조각마다 뼈 무게를 하나로 맞춰 휘지 않고 통째로 움직인다.
        왜: 적은 '사람도 동물도 아닌 각진 조각 모양'이어야 색을 못 가려도 모양으로 알아본다"""
        R, C = G.shape[:2]; rng = self.rng; n = C - 1; ctr = G[:, :-1].mean(1) if closed else np.broadcast_to(A(*out), (R, 3)) if out is not None else None
        L = np.linalg.norm(np.diff(G.mean(1), axis=0), axis=1).sum(); ring = np.linalg.norm(np.diff(G, axis=1), axis=2).sum(1); rad = ring.max() / (2 * np.pi) if closed else ring.max() / 2
        if rad < 1e-4: return False
        W = self.W((w[0], np.repeat(np.asarray(w[1], float), C)) if isinstance(w, tuple) else w, G.reshape(-1, 3)).reshape(R, C, -1); thin = rad < .05
        nc = (4 if thin else int(np.clip(round(3.6 + rad * 7), 4, 7))) if closed else (1 if thin else 2); nc = min(nc, n); nr = int(np.clip(round(L / max(rad * (1.5 if closed else 1.7), .05)), 1, R - 1)); nr = min(nr, 34)
        rb = np.unique(np.round(np.linspace(0, R - 1, nr + 1) + np.r_[0, rng.uniform(-.25, .25, max(0, nr - 1)) * (R - 1) / nr, 0]).astype(int))
        for i in range(len(rb) - 1):
            r0, r1 = rb[i], rb[i + 1]; cb = np.unique(np.round(np.linspace(0, n, nc + 1) + (np.r_[0, rng.uniform(-.28, .28, max(0, nc - 1)) * n / nc, 0])).astype(int)); shift = (i % 2) * (n // (2 * nc)) if closed else 0
            for j in range(len(cb) - 1):
                k0, k1 = cb[j] + shift, cb[j + 1] + shift; ix = [(r0, k0), (r0, k1), (r1, k1), (r1, k0)]; q = np.array([G[a, b % n if closed else b] for a, b in ix]); c = q.mean(0); N = np.cross(q[2] - q[0], q[3] - q[1]); ln = np.linalg.norm(N)
                if ln < 1e-7: continue
                N /= ln
                if ctr is not None and N @ (c - (ctr[r0] + ctr[r1]) / 2) < 0: N = -N; q = q[::-1]
                M = np.repeat(W[r0:r1 + 1, [b % n if closed else b for b in range(k0, k1 + 1)]].mean((0, 1))[None], 4, 0); idn = rng.random()
                if closed:
                    lift = rng.uniform(.0, .20, 4) + (rng.random(4) < .10) * rng.uniform(.2, .42); lift = lift * rad * (.35 if thin else 1); q = c + (q - c) * (.98 if thin else rng.uniform(.88, .97)) + N * lift[:, None]
                    b = c + (q - c) * .74 - N * rad * .30
                    self._shard(mat, q, 2000, idn, M)
                    for a in range(4): e = (a + 1) % 4; self._shard(mat, np.array([q[a], b[a], b[e], q[e]]), 2010, idn, M)
                else: self._shard(mat, c + (q - c) * (1 if thin else .93) + N * rng.uniform(-.05, .05) * rad, 2000, idn, M)
        if closed and not thin:                                          # 안쪽 불씨: 틈으로 붉은 빛이 샌다
            rr = np.unique(np.linspace(0, R - 1, min(R, nr + 2)).astype(int)); cc = np.unique(np.linspace(0, n, 9).astype(int))[:-1]; I = ctr[rr][:, None] + (G[rr][:, cc] - ctr[rr][:, None]) * .80; J = W[rr][:, cc]; K = len(cc)
            for a in range(len(rr) - 1):
                for b in range(K): e = (b + 1) % K; q = np.array([I[a, b], I[a, e], I[a + 1, e], I[a + 1, b]]); N = np.cross(q[2] - q[0], q[3] - q[1]); f = N @ (q.mean(0) - (ctr[rr[a]] + ctr[rr[a + 1]]) / 2) < 0; M = np.array([J[a, b], J[a, e], J[a + 1, e], J[a + 1, b]]); self._shard(mat, q[::-1] if f else q, 3000, .5, M[::-1] if f else M)
        return True

    def _shard(self, mat, q, kind, idn, M):
        uv = np.array([(kind + .001, .001), (kind + .999, .001), (kind + .999, .999), (kind + .001, .999)]) if kind != 2010 else np.array([(2010.5, 1.), (2010.5, 0.), (2010.5, 0.), (2010.5, 1.)])
        self._push(mat, q, np.array([(0, 1, 2), (0, 2, 3)]), np.repeat(nrm(np.cross(q[2] - q[0], q[3] - q[1]))[None], 4, 0), uv, np.full(4, idn), M)

    def spike(self, c, d, L, wd, w, back=.35, mat="Main", tw=None):
        """날 선 조각 하나: c 에서 d 로 L 만큼 뾰족하게, 뒤로는 back·L. 네 모 결정"""
        c, d = A(*c), nrm(A(*d)); u = nrm(np.cross(d, A(0, 1, .2) if abs(d[1]) < .85 else A(1, 0, 0))); v = np.cross(d, u); a = self.rng.uniform(0, 1.5) if tw is None else tw; idn = self.rng.random()
        ring = [c + wd * ((cos_ * u + sin_ * v) * k) for cos_, sin_, k in ((math.cos(a), math.sin(a), 1), (-math.sin(a), math.cos(a), .55), (-math.cos(a), -math.sin(a), .9), (math.sin(a), -math.cos(a), .6))]
        for tip in (c + d * L, c - d * L * back):
            for i in range(4):
                p, q = ring[i], ring[(i + 1) % 4]; T = np.array([p, q, tip, tip]); N = np.cross(q - p, tip - p)
                if N @ ((p + q + tip) / 3 - c) < 0: T = np.array([q, p, tip, tip]); N = -N
                M = self.W(w, T); uv = np.array([(2000.001, .02), (2000.999, .02), (2000.5, .5), (2000.5, .5)]); self._push(mat, T, np.array([(0, 1, 2)]), np.repeat(nrm(N)[None], 4, 0), uv, np.full(4, idn), M)

    def sweep(self, path, prof, mat, w, N=20, side=(1, 0, 0), pw=2.0, scale=(0, 0), **k):
        """곡선을 따라 단면을 쌓은 통. prof: (줄, 2|3) = 가로 반폭, 위 반폭(, 아래 반폭). scale: (길이 방향, 둘레 방향) 비늘 수, 길이를 음수로 주면 비늘 대신 격자"""
        T, S, U = frames(path, side); pr = np.asarray(prof, float); pr = np.broadcast_to(pr, (len(path), pr.shape[-1])) if pr.ndim == 1 else pr
        ph = np.arange(N) / N * 2 * np.pi; cx, sy = np.sin(ph), np.cos(ph); cx = np.sign(cx) * abs(cx) ** (2 / pw); sy = np.sign(sy) * abs(sy) ** (2 / pw)
        b = np.where(sy[None] > 0, pr[:, 1:2], pr[:, -1:]); G = np.asarray(path)[:, None] + S[:, None] * (pr[:, :1] * cx[None])[..., None] + U[:, None] * (b * sy[None])[..., None]
        uv = np.stack(np.meshgrid(np.linspace(0, 1, N + 1) * scale[1], np.linspace(0, 1, len(path)) * abs(scale[0]) + (1000 if scale[0] < 0 else 0)), -1)[..., ::-1] if scale[0] else None
        self.grid(G, mat, w, True, uv=uv, **k); return T, S, U

    def tube(self, pts, r, w, mat="tube", N=6, n=None, caps=True, **k):
        """네온관·전선. pts 를 n 점 곡선으로 매끈하게"""
        P = curve(pts, n) if n else np.asarray(pts, float); T = nrm(P[-1] - P[0]) if len(P) else 0; side = (1, 0, 0) if abs(nrm(P[1] - P[0])[0]) < .8 else (0, 1, 0)
        rr = np.broadcast_to(np.asarray(r, float), (len(P),)); self.sweep(P, np.stack([rr, rr], 1), mat, w, N, side, caps=caps, **k)

    def fan(self, base, tip, w, mat="holo_fin", rows=6, bow=(0, 0, 0), ribs=7, grad=(0, 1), **k):
        """지느러미·꽃잎: 뿌리 곡선에서 끝 곡선까지 펼친 얇은 판. bow = 가운데를 부풀리는 방향"""
        B, Tp = np.asarray(base, float), np.asarray(tip, float); C = len(B); t = np.linspace(0, 1, rows)[:, None, None]; G = B[None] * (1 - t) + Tp[None] * t + np.sin(t * np.pi) * A(*bow)
        uv = np.stack(np.meshgrid(np.linspace(0, ribs, C), np.linspace(0, 1, rows)), -1)[..., ::-1]
        self.grid(G, mat, w, False, uv=uv, grad=np.linspace(*grad, rows), **k)

    def plate(self, poly, h, mat, w, o=(0, 0, 0), x=(1, 0, 0), y=(0, 1, 0), bevel=0.0, line=0.0, uvbox=None, **k):
        """평평한 다각형 판(두께 h). poly 는 (x, y) — o 를 원점으로 x·y 축 방향, 앞면은 x×y 쪽"""
        X, Y = nrm(A(*x)), A(*y); Y = nrm(Y - X * X.dot(Y)); Z = np.cross(X, Y); q = np.asarray(poly, float); n = len(q); c = q.mean(0)
        area = sum(q[i][0] * q[(i + 1) % n][1] - q[(i + 1) % n][0] * q[i][1] for i in range(n))
        if area < 0: q = q[::-1]
        f = lambda q, z: A(*o) + q[:, :1] * X + q[:, 1:] * Y + Z * z
        P = np.vstack([f(q, -h / 2), f(c + (q - c) * (1 - bevel), h / 2)]); F = [(0, i + 1, i) for i in range(1, n - 1)] + [(n, n + i, n + i + 1) for i in range(1, n - 1)]
        for i in range(n): j = (i + 1) % n; F += [(i, j, n + j), (i, n + j, n + i)]
        uv = None
        if uvbox: u0, v0, u1, v1 = uvbox; m, M = q.min(0), q.max(0); t = (q - m) / (M - m); uv = np.tile(np.stack([u0 + (u1 - u0) * t[:, 0], v1 + (v0 - v1) * t[:, 1]], 1), (2, 1))
        self.add(mat, P, F, w, uv, flat=True, line=line, **k)

    def bar(self, a, b, wd, dp, col, w, up=(0, 1, 0), mat="toon", line=.006, taper=1.0, **k):
        """a→b 네모 막대"""
        a, b = A(*a), A(*b); d = nrm(b - a); u = A(*up); u = (0, 0, 1) if abs(d @ u) > .95 else u; s = nrm(np.cross(u, d)); u = np.cross(d, s); q = ((-1, -1), (1, -1), (1, 1), (-1, 1))
        P = np.array([c + s * i * wd * m / 2 + u * j * dp * m / 2 for c, m in ((a, 1), (b, taper)) for i, j in q]); F = []
        for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): F += [(f[0], f[1], f[2]), (f[0], f[2], f[3])]
        F = np.array(F); c = P.mean(0); s = (np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) * (P[F].mean(1) - c)).sum(1) < 0; F[s] = F[s][:, ::-1]
        self.add(mat, P, F, w, None, col=col, flat=True, line=line, **k)

    def ball(self, c, r, w, mat="core", N=12, **k):
        r = np.broadcast_to(np.asarray(r, float), (3,)); th = np.linspace(.02, np.pi - .02, N // 2 + 2); ph = np.arange(N) / N * 2 * np.pi
        G = A(*c) + np.stack([np.outer(np.sin(th), np.sin(ph)) * r[0], np.repeat(np.cos(th)[:, None], N, 1) * r[1], np.outer(np.sin(th), np.cos(ph)) * r[2]], -1); self.grid(G, mat, w, True, **k)

    def ring(self, c, R, r, w, mat="tube", ax="y", N=36, n=6, arc=(0, 1), flat_=1.0, **k):
        """고리(arc 로 일부만). ax = 고리 축"""
        t = np.linspace(arc[0], arc[1], N + 1) * 2 * np.pi; P = np.stack([np.sin(t) * R, t * 0, np.cos(t) * R], 1); P = P if ax == "y" else P[:, [0, 2, 1]] if ax == "z" else P[:, [1, 0, 2]]
        U = A(*{"y": (0, 1, 0), "z": (0, 0, 1), "x": (1, 0, 0)}[ax]); O = nrm(P); ph = np.arange(n) / n * 2 * np.pi + .4
        G = A(*c) + P[:, None] + O[:, None] * (np.cos(ph) * r)[None, :, None] + U * (np.sin(ph) * r * flat_)[None, :, None]; self.grid(G, mat, w, True, **k)

    def grow(self, bones, c, k):
        """bones 에만 붙은 모양과 그 뼈 자리를 c 를 중심으로 k 배(머리만 키울 때)"""
        ids = [self.bn.index(b) for b in bones]; c = A(*c); self.bp[ids] = c + (self.bp[ids] - c) * k
        for d in self.prim.values():
            for P, M in zip(d["P"], d["M"]): q = M[:, ids].sum(1) > .99 * M.sum(1); P[q] = c + (P[q] - c) * k

    def tag(self, *_): """여기부터 그리는 것이 몇 단계에 붙는 조각인지 적는 자리. 보통 모델은 무시하고, 자라는 모델(build_grow_cast.py)만 쓴다"""

    # 동작 ------------------------------------------------------------------------------------
    growth = None                                                        # 자라는 적만 쓴다: 단계마다 뼈의 크기·자리(build_grow.py 가 채우고 web/dungeon/grow.js 가 읽는다)
    phys = None                                                          # 적만 쓴다: dict(hz=되돌아오는 빠르기, z=멎는 정도, soft={뼈 이름 앞부분: hz}, sway=흔들림 세기)

    def anim(self, name, sec, fn, fps=15):
        """fn(t 0~1) → {뼈: dict(r=[(축, 각)…], m=(이동), s=크기)}"""
        if self.phys: return self.anims.append((name, *simulate(self, name, sec, fn, **self.phys)))
        n = max(2, round(sec * fps) + 1); self.anims.append((name, np.linspace(0, sec, n), [fn(i / (n - 1)) for i in range(n)]))

    # glb 쓰기 ---------------------------------------------------------------------------------
    def save(self, path):
        bin_, views, acc = bytearray(), [], []

        def view(b, target=None):
            while len(bin_) % 4: bin_.append(0)
            views.append(dict(buffer=0, byteOffset=len(bin_), byteLength=len(b), **({"target": target} if target else {}))); bin_.extend(b); return len(views) - 1

        def put(a, ty, target=None, mm=False, norm=False):
            a = np.ascontiguousarray(a); ct = {"f": 5126, "H": 5123, "I": 5125, "B": 5121}[a.dtype.char if a.dtype.char != "L" else "I"]
            acc.append(dict(bufferView=view(a.tobytes(), target), componentType=ct, count=len(a), type=ty, **({"normalized": True} if norm else {}), **({"min": np.atleast_1d(a.min(0)).tolist(), "max": np.atleast_1d(a.max(0)).tolist()} if mm else {}))); return len(acc) - 1
        E = lambda c, k=1.0: [round((v / 255) ** 2.2 * k, 4) for v in c]
        MAT = {
            "Main": dict(pbrMetallicRoughness=dict(baseColorFactor=[.75, .02, .55, 1], roughnessFactor=.5, metallicFactor=0), emissiveFactor=[.35, .01, .25]),
            "holo_fin": dict(pbrMetallicRoughness=dict(baseColorFactor=[.01, .6, .75, 1], roughnessFactor=.5, metallicFactor=0), emissiveFactor=[.004, .3, .36], doubleSided=True),
            "tube": dict(pbrMetallicRoughness=dict(baseColorFactor=[.01, .7, .85, 1], roughnessFactor=.5, metallicFactor=0), emissiveFactor=[.01, .75, .9]),
            "hot": dict(pbrMetallicRoughness=dict(baseColorFactor=[1, .15, .04, 1], roughnessFactor=.5, metallicFactor=0), emissiveFactor=[1, .15, .035]),
            "core": dict(pbrMetallicRoughness=dict(baseColorFactor=[1, .9, 1, 1], roughnessFactor=.5, metallicFactor=0), emissiveFactor=[1, .86, 1]),
            "toon": dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), roughnessFactor=.9, metallicFactor=0), emissiveTexture=dict(index=1), emissiveFactor=[1, 1, 1]),
            "sign": dict(pbrMetallicRoughness=dict(baseColorFactor=[.05, .05, .08, 1], roughnessFactor=.6, metallicFactor=0), emissiveTexture=dict(index=2), emissiveFactor=[1, 1, 1]),
            "outline": dict(pbrMetallicRoughness=dict(baseColorFactor=[.006, .005, .012, 1], roughnessFactor=1, metallicFactor=0)),
        }
        glow = {"mob": ((1, .045, .075), (1, .03, .05)), "npc": ((1, .30, .05), (1, .20, .03))}[self.side]      # 관·불빛도 편 색으로(게임 밖에서 그냥 열어도 구분되게)
        for m_, c in (("Main", glow[0]), ("holo_fin", glow[0]), ("tube", glow[0]), ("hot", glow[1])): MAT[m_]["pbrMetallicRoughness"]["baseColorFactor"] = [*c, 1]; MAT[m_]["emissiveFactor"] = [v * (.4 if m_ in ("Main", "holo_fin") else 1) for v in c]
        if self.side == "npc": MAT["core"]["emissiveFactor"] = [1, .72, .42]
        used = [m for m in MAT if m in self.prim]; prims, tris = [], 0
        for i, m in enumerate(used):
            d = self.prim[m]; P, N, uv, g, M = (np.concatenate(d[k]) for k in ("P", "N", "uv", "g", "M")); F = np.concatenate(d["F"]); tris += len(F)
            top = np.argsort(-M, 1)[:, :4]; wt = np.take_along_axis(M, top, 1); wt = wt / wt.sum(1, keepdims=True); top[wt < 1e-4] = 0
            if top.shape[1] < 4: top = np.pad(top, ((0, 0), (0, 4 - top.shape[1]))); wt = np.pad(wt, ((0, 0), (0, 4 - wt.shape[1])))
            at = dict(POSITION=put(P.astype("f"), "VEC3", 34962, True), NORMAL=put(N.astype("f"), "VEC3", 34962), JOINTS_0=put(top.astype("B"), "VEC4", 34962), WEIGHTS_0=put(wt.astype("f"), "VEC4", 34962))
            if m != "outline": at["TEXCOORD_0"] = put(uv.astype("f"), "VEC2", 34962)
            if m in ("Main", "holo_fin", "tube"): at["_GRAD"] = put(g.astype("f"), "SCALAR", 34962)
            prims.append(dict(attributes=at, indices=put(F.astype("H" if len(P) < 65536 else "I").ravel(), "SCALAR", 34963), material=i))
        B = len(self.bn); nodes = [dict(name=n, translation=(self.bp[i] - (self.bp[self.par[i]] if self.par[i] >= 0 else 0)).tolist()) for i, n in enumerate(self.bn)]
        for i, p in enumerate(self.par):
            if p >= 0: nodes[p].setdefault("children", []).append(i)
        ibm = np.tile(np.eye(4), (B, 1, 1)); ibm[:, 3, :3] = -self.bp; roots = [i for i, p in enumerate(self.par) if p < 0]
        nodes += [dict(name=self.name + "_mesh", mesh=0, skin=0), dict(name=self.name, children=roots + [B], **({"extras": {"grow": self.growth}} if self.growth else {}))]
        an = []
        for name, T, K in self.anims:
            ti = put(T.astype("f"), "SCALAR", mm=True); ch, sa = [], []
            for i, b in enumerate(self.bn):
                for key, chan in (("r", "rotation"), ("m", "translation"), ("s", "scale")):
                    if not any(key in k.get(b, {}) for k in K): continue
                    out, last = [], None
                    for k in K:
                        v = k.get(b, {}).get(key)
                        if key == "r":
                            q = A(0, 0, 0, 1)
                            for ax, ang in v or []: q = qmul(quat(ax, ang), q)
                            if last is not None and q @ last < 0: q = -q
                            last = q; out.append(q)
                        elif key == "m": out.append(A(*nodes[i]["translation"]) + (A(*v) if v is not None else 0))
                        else: out.append(A(1, 1, 1) * (v if v is not None else 1))
                    sa.append(dict(input=ti, output=put(np.array(out).astype("f"), "VEC4" if key == "r" else "VEC3"))); ch.append(dict(sampler=len(sa) - 1, target=dict(node=i, path=chan)))
            an.append(dict(name=name, samplers=sa, channels=ch))
        js = dict(asset=dict(version="2.0", generator="cic-twin cast_kit"), scene=0, scenes=[dict(nodes=[B + 1])], nodes=nodes, meshes=[dict(name=self.name, primitives=prims)],
                  skins=[dict(joints=list(range(B)), inverseBindMatrices=put(ibm.astype("f"), "MAT4"), skeleton=roots[0])], animations=an)
        sd = self.side; imgs = [palette(1, sd), palette(.42 if self.foe else .55, sd)] + ([sign_atlas(sd)] if "sign" in used else [])
        js["images"] = [dict(bufferView=view(b), mimeType="image/png") for b in imgs]; js["samplers"] = [dict(magFilter=9728, minFilter=9728), dict(magFilter=9729, minFilter=9987)]
        js["textures"] = [dict(source=i, sampler=1 if i == 2 else 0) for i in range(len(imgs))]; js["materials"] = [dict(name=m, **MAT[m]) for m in used]
        while len(bin_) % 4: bin_.append(0)
        js.update(bufferViews=views, accessors=acc, buffers=[dict(byteLength=len(bin_))]); j = json.dumps(js, separators=(",", ":"), ensure_ascii=False).encode(); j += b" " * (-len(j) % 4)
        open(path, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(bin_)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(bin_), b"BIN\0") + bin_)
        P = np.concatenate([np.concatenate(self.prim[m]["P"]) for m in used]); print(f"{self.name:12s} {tris:6d}면 {B:2d}뼈 {(28 + len(j) + len(bin_)) / 1024:6.0f}KB  크기 {np.round(P.max(0) - P.min(0), 2)}  바닥 {P[:, 1].min():.2f}")
