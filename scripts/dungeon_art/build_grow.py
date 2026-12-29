"""자라는 적 여섯 계통 → preview/cast/mob_g_*.glb

존재 이유: 적의 가짓수만 늘리지 않고, 한 마리가 작은 간판 조각에서 거리만 한 덩치까지 계속 자라게 한다
    (사용자 2026-12-29 「몹도 다양하게 만들고 특히 그냥 다양성만 하지말고 성장가능한 형태로 만들어 하나가 계속 성장하는 형태로 만들어」).
콘셉트: 누구나 '붉은 심을 품은 간판 조각 하나'로 태어난다. 거리의 간판을 끌어다 제 몸에 붙이며 자라고, 무엇을 붙이느냐에 따라 계통이 갈린다.
    심은 끝까지 가운데 남아 있어 커진 뒤에도 그놈인 줄 안다. 여섯 계통은 다 자란 윤곽이 서로 다르다:
    글자 = 위로 벌어지는 회오리 · 연등 = 아래로 퍼지는 등 무리 · 연꽃 = 줄기 위의 꽃 · 화살 = 앞으로 뻗은 화살표 · 상자 = 모난 탑 · 고리 = 둥근 바퀴
    실제 동물·사람을 닮게 하지 않는다(CBT-02): 눈·입·머리·다리가 없다. 노랑은 위험 예고에만 쓰므로 넣지 않는다.
방식: 다 자란 모습을 한 모델로 만들고, 조각마다 '몇 단계에 붙는지'를 적는다. 조각은 뼈 둘을 갖는다 — G_이름(크기·자리만, 자랄 때 움직임)과 이름(동작).
    변신: 3단계부터 체력이 절반이 되면 크기는 그대로 두고 제 조각을 다시 짜 맞춰 다른 모양이 된다(사용자 2026-12-29 "싸움 중에 바뀌는 거는 조금 다른 형태로 그 변환", 때는 "체력이 절반일 때").
      성장은 등급이 정하고, 변신은 싸움 중에만 일어난다. 동작 Shift 로 바뀌고, 그 뒤 동작은 이름 끝에 B 가 붙은 것을 쓴다.
    자라게 하는 쪽은 web/dungeon/grow.js. 동작 이름은 다른 적과 같은 여섯(Idle Walking Running Punch Jump Death).

사용: .venv/bin/python scripts/dungeon_art/build_grow.py [이름 …]
"""
import os, sys
import numpy as np
from cast_kit import *
from build_cast import OUT, pi, sin, cos, lin, cable, sign_blade, glyph_uv, mix, petal

N = 5; TAU = 2 * pi


class Seed:
    """뼈를 먼저 적어 두었다가 모델을 만든다. b = 붙는 단계, s = 단계별 크기, p = 단계별 자리 어긋남, still = 동작 없는 조각"""
    def __init__(self, name, y, scale):
        self.name, self.scale, self.B, self.g, self.k = name, scale, [("root", None, (0, y, 0))], {}, 0

    def part(self, n, par, pos, b=1, s=None, p=None, still=False, fly=1.0):
        pos = tuple(map(float, pos)); s = [0 if i + 1 < b else 1 for i in range(N)] if s is None else s; p = [(0, 0, 0)] * N if p is None else p
        o = A(*pos) - A(*self.at("root")); d = nrm(o * A(1, .6, 1) + A(.01, .02, .01)) * fly * 1.6; self.k = (self.k + .382) % 1              # 붙을 때 날아오는 쪽 = 몸 바깥
        self.g["G_" + n] = dict(b=b, s=[list(map(float, v)) if np.ndim(v) else float(v) for v in s], p=[list(map(float, v)) for v in p], f=np.round(d, 3).tolist(), w=round(self.k, 3))
        self.B.append(("G_" + n, par, pos))
        if not still: self.B.append((n, "G_" + n, pos))
        return ("G_" + n) if still else n

    def at(self, n): return next(q for m, _, q in self.B if m == n)

    def model(self, **phys):
        m = Model(self.name, self.B); m.phys = {**dict(hz=4.0, z=.45, sway=.40, drift=.012), **phys}; m.seed = self; return m


def rest(m, k):
    """k 단계(0부터)의 기본 자세에서 뼈마다 (크기, 자리)"""
    R = []
    for i, n in enumerate(m.bn):
        p = m.par[i]; S, T = R[p] if p >= 0 else (A(1, 1, 1), A(0, 0, 0)); home = m.bp[i] - (m.bp[p] if p >= 0 else 0); g = m.seed.g.get(n)
        R.append((S * (A(*(g["s"][k] if isinstance(g["s"][k], list) else [g["s"][k]] * 3)) if g else 1), T + S * (home + (A(*g["p"][k]) if g else 0))))
    return R


def turned(m, k, pose, P, W):
    """k 단계에서 자세 pose 를 취했을 때 점들의 자리"""
    G = []
    for i, n in enumerate(m.bn):
        p = m.par[i]; g = m.seed.g.get(n); d = pose.get(n, {}); x = m.bp[i] - (m.bp[p] if p >= 0 else 0) + (A(*g["p"][k]) if g else 0) + A(*d.get("m", (0, 0, 0))); sc = A(*np.broadcast_to(g["s"][k], 3)) if g else A(1, 1, 1); L = np.eye(4); L[:3, :3] = np.stack([rot(e, "x", 0) for e in np.eye(3)], 1)
        for ax, an in d.get("r", []): L[:3, :3] = np.stack([rot(v, ax, an) for v in L[:3, :3].T], 1)
        L[:3, :3] = L[:3, :3] * (sc * d.get("s", 1)); L[:3, 3] = x; G.append(G[p] @ L if p >= 0 else L)
    return np.einsum("nb,bij,nj->ni", W, np.stack([g[:3, :3] for g in G]), P) - np.einsum("nb,bi->ni", W, np.stack([g[:3, :3] @ m.bp[i] - g[:3, 3] for i, g in enumerate(G)]))


def finish(m, form=None, last=None):
    """단계마다 실제 키·반지름을 재서 모델에 적고 저장한다"""
    up = [1] * len(m.bn)
    for i, n in enumerate(m.bn): up[i] = max(up[m.par[i]] if m.par[i] >= 0 else 1, m.seed.g[n]["b"] if n in m.seed.g else 1)
    P = np.concatenate([np.concatenate(d["P"]) for d in m.prim.values()]); W = np.concatenate([np.concatenate(d["M"]) for d in m.prim.values()]); born = (np.where(W > .01, 1, 0) * np.array(up)).max(1); size, wide = [], []
    for k in range(N):
        R = rest(m, k); S = np.array([r[0] for r in R]); T = np.array([r[1] for r in R]); q = born <= k + 1; w = W[q] / W[q].sum(1, keepdims=True)
        V = (np.einsum("nb,bi->ni", w, T - S * m.bp) + np.einsum("nb,bi->ni", w, S) * P[q]) * m.seed.scale[k]; size.append(round(float(V[:, 1].max()), 2)); wide.append(round(float(np.abs(V[:, [0, 2]]).max()), 2))
        print(f"   {k + 1}단계 키 {size[-1]:.2f} 바닥 {V[:, 1].min():+.2f} 폭 {np.ptp(V[:, 0]):.2f} 길이 {np.ptp(V[:, 2]):.2f}")
    extra = {}
    if form:                                                             # 변신한 모습의 키·폭(체력 막대·맞는 크기)
        B = [[0, 0]] * 2
        for k in range(2, N): q = born <= k + 1; V = turned(m, k, form, P[q], W[q] / W[q].sum(1, keepdims=True)) * m.seed.scale[k]; B.append([round(float(V[:, 1].max()), 2), round(float(np.abs(V[:, [0, 2]]).max()), 2)]); print(f"   변신 {k + 1}단계 키 {B[-1][0]:.2f} 바닥 {V[:, 1].min():+.2f} 폭 {np.ptp(V[:, 0]):.2f} 길이 {np.ptp(V[:, 2]):.2f}")
        extra = dict(form=3, sizeB=[b[0] for b in B], wideB=[b[1] for b in B])
    if last:                                                             # 두 번째 변신(보스만)
        C = [[0, 0]] * 2
        for k in range(2, N): q = born <= k + 1; V = turned(m, k, last, P[q], W[q] / W[q].sum(1, keepdims=True)) * m.seed.scale[k]; C.append([round(float(V[:, 1].max()), 2), round(float(np.abs(V[:, [0, 2]]).max()), 2)]); print(f"   마지막 {k + 1}단계 키 {C[-1][0]:.2f} 바닥 {V[:, 1].min():+.2f} 폭 {np.ptp(V[:, 0]):.2f}")
        extra.update(sizeC=[c[0] for c in C], wideC=[c[1] for c in C])
    m.growth = dict(**extra, name=m.name, size=size, wide=wide, scale=m.seed.scale, bones=m.seed.g); m.save(os.path.join(OUT, m.name + ".glb"))


# ═════════ 여섯이 함께 쓰는 것 ═════════
def heart(m, w, c, r=.15, ax="z"):
    """심: 하얗게 타는 알 + 끊긴 네온 고리 + 붙들고 있는 검은 집게 넷. 여섯 계통이 똑같이 품는다(게임이 성질 색을 칠하는 곳)"""
    c = A(*c); m.ball(c, r, w, "core", 14); m.ring(c, r * 1.55, r * .10, w, ax=ax, N=28, arc=(.05, .80), grad=1); m.ring(c, r * 1.55, r * .10, w, ax=ax, N=6, arc=(.86, .98), grad=0)
    X, Y = (A(1, 0, 0), A(0, 1, 0)) if ax == "z" else (A(0, 0, 1), A(0, 1, 0)) if ax == "x" else (A(1, 0, 0), A(0, 0, 1)); Z = np.cross(X, Y)
    for i in range(4): a = (i + .5) * pi / 2; d = X * sin(a) + Y * cos(a); m.bar(c + d * r * 1.25 - Z * r * .5, c + d * r * 1.95 + Z * r * .2, r * .42, r * .5, "frame", w, line=.006, taper=.6)


LETTER = [[(0, 4, 2, 4), (1, 4, 1, 2), (0, 2, 2, 2), (2, 2, 1.2, 0), (0, 1, .6, 0)], [(0, 4, 0, 1), (0, 3, 1.4, 3), (2, 4, 2, 0), (0, 1, 1.3, .4)], [(0, 3.6, 2, 4), (1, 3.8, 0, 2), (1, 3, 2, 2), (0, 1.2, 2, 1.2), (1, 1.2, 1, 0)],
          [(0, 4, 2, 4), (2, 4, 2, 2.6), (0, 2.6, 2, 2.6), (0, 2.6, 0, .6), (0, .6, 2, .2)], [(.2, 4, 0, 2.4), (.2, 3.4, 2, 3.4), (1.2, 3.4, 1, 0), (0, 1.6, 2, 1.6)], [(0, 4, 1, 2.6), (2, 4, 1, 2.6), (1, 2.6, 1, 1.4), (0, 1.2, 2, 1.2), (.4, .2, 1.6, .2)]]


def letter(m, w, c, h, x, k, y=(0, 1, 0), thick=1.0):
    """떠다니는 네온 글자 한 자(실제 글자가 아닌 획 조합). 검은 뒤판 획 앞뒤로 네온관. x = 글자의 가로 방향"""
    X, Y = nrm(A(*x)), nrm(A(*y)); Z = np.cross(X, Y); u = h / 4; f = lambda a, b: A(*c) + X * (a - 1) * u * 1.25 + Y * (b - 2) * u
    for a, b, p, q in LETTER[k % 6]:
        P, Q = f(a, b), f(p, q); d = nrm(Q - P); m.bar(P - d * u * .22, Q + d * u * .22, u * .52 * thick, u * .34, "frame", w, up=Z, line=.007)
        for g in (1, -1): m.tube([P + Z * g * u * .24, Q + Z * g * u * .24], u * .12 * thick, w, "hot" if g > 0 else "tube", N=5, grad=.3)


def shards(m, w, c, n, r0, L, wd, up=(-.4, .6), arc=(0, 1), y=0.0, lean=0.0):
    """심 둘레로 삐쳐 나온 붉은 결정 조각"""
    for i in range(n): a = TAU * (arc[0] + (arc[1] - arc[0]) * (i + m.rng.uniform(.2, .8)) / n); e = m.rng.uniform(*up); d = A(sin(a) * cos(e) + cos(a) * lean, sin(e), cos(a) * cos(e) - sin(a) * lean); m.spike(A(*c) + d * r0 + A(0, y, 0), d, L * m.rng.uniform(.7, 1.2), wd * m.rng.uniform(.8, 1.2), w)


def six(m, fn, cyc=(2.6, 1.1, .65), hit=(.75, .6, 1.2), alt=None, cycB=None, hitB=None, shift=1.3, last=None, cycC=None, hitC=None, shiftC=1.6):
    """동작 여섯. fn(동작, t) 가 자세를 준다. alt(동작, t) = 변신한 뒤의 자세("Shift" 는 바뀌는 과정). last = 두 번째로 변신한 뒤의 자세(보스만)"""
    for n, s in zip(("Idle", "Walking", "Running"), cyc): m.anim(n, s, lambda t, n=n: fn(n, t))
    for n, s in zip(("Jump", "Punch", "Death"), hit): m.anim(n, s, lambda t, n=n: fn(n, t))
    high = [[t[1] for _, t in rest(m, k)] for k in range(N)]; mid = m.bn.index(next(b for b in ("mid", "bloom", "G_body") if b in m.bn))
    for k in range(N - 1):                                              # 어린 적은 떠 있는 높이가 낮다 → 그만큼만 내려앉게 단계마다 쓰러짐을 따로 둔다(Death1~4, 다 자라면 Death)
        def low(b, h=0.0, k=k): i = m.bn.index(b); i = mid if i == 0 else i; return min(1.0, max(0.0, (high[k][i] + h) / max(.01, high[-1][i] + h)))
        def small(t, low=low, fn=fn, base={}):                          # base = 변신한 자세의 자리. 거기서 떨어지는 만큼만 줄인다
            d = fn("Death", t)
            for b, v in d.items():
                if "m" in v: h = base.get(b, {}).get("m", (0, 0, 0))[1]; v["m"] = (v["m"][0], h + (v["m"][1] - h) * low(b, h) if v["m"][1] < h else v["m"][1], v["m"][2])
            return d
        m.anim(f"Death{k + 1}", hit[2], small)
        if alt and k >= 2: m.anim(f"Death{k + 1}B", hit[2], lambda t, small=small: small(t, fn=alt, base=alt("Idle", 0)))
    if alt:
        m.anim("Shift", shift, lambda t: alt("Shift", t))
        for n, s in zip(("Idle", "Walking", "Running", "Jump", "Punch", "Death"), (*(cycB or cyc), *(hitB or hit))): m.anim(n + "B", s, lambda t, n=n: alt(n, t))
    if last:
        m.anim("ShiftC", shiftC, lambda t: last("Shift", t))
        for n, s in zip(("Idle", "Walking", "Running", "Jump", "Punch", "Death"), (*(cycC or cyc), *(hitC or hit))): m.anim(n + "C", s, lambda t, n=n: last(n, t))
    finish(m, alt("Idle", 0) if alt else None, last("Idle", 0) if last else None)


wv = lambda t, k=0.0, f=1: sin(TAU * (f * t - k))
swing = lambda names, t, x, z, f=1, lag=.13: {b: dict(r=[("x", x * wv(t, i * lag, f)), ("z", z * wv(t, i * lag + .25, f))]) for i, b in enumerate(names)}
aim = lambda t: (1 - ss(t * 3.2), ss(t * 3.2) * (1 - ss(t * 2.2 - 1.2)))                      # 때리기: (움츠림이 풀리는 정도, 내지르는 정도)


# ═════════ 1. 글자 — 회오리 ═════════
def g_letter():
    """떨어진 글자 한 자가 다른 간판의 글자를 끌어모아 돈다. 층이 쌓일수록 위가 넓은 회오리가 된다"""
    y = 2.05; q = Seed("mob_g_letter", y, [.62, .72, .82, .92, 1]); up = [(0, v, 0) for v in (-1.22, -1.05, -.55, -.05, 0)]
    c = q.part("mid", "root", (0, y, 0), 1, [1, 1.05, 1.12, 1.2, 1.3], up)
    TI = [("a", 2, .02, .92, 3, .62, 0), ("b", 3, .82, 1.18, 4, .72, 1), ("d", 4, -.72, .62, 3, .46, 2), ("e", 4, 1.62, 1.55, 6, .95, 3), ("f", 5, 2.45, 2.05, 8, 1.15, 4)]       # 이름, 붙는 단계, 높이, 반지름, 글자 수, 글자 크기, 모양
    # 고리는 심(mid)이 아니라 몸(root)에 매여 심이 커져도 겹치지 않는다
    for n, b, dy, R, cnt, h, k in TI:
        q.part("o" + n, "root", (0, y + dy, 0), b, None, up, fly=.0)
        for i in range(cnt): a = TAU * (i + .13 * k) / cnt; q.part(f"{n}{i}", "o" + n, (R * sin(a), y + dy, R * cos(a)), b)
    TP = {"b": (3, .82, .95, .19, .42), "e": (4, 1.62, 1.25, .25, .72), "f": (5, 2.45, 1.70, .34, .98)}                       # 가운데 솟은 결정(붙는 단계, 높이, 길이, 굵기, 변신하면 앞으로 나가는 거리) → 변신하면 창끝
    for n, (b, dy, *_) in TP.items(): q.part("p" + n, "o" + n, (0, y + dy, 0), b)
    q.part("tail", "mid", (0, y - .55, 0), 3)
    m = q.model(hz=4.2, soft={"tail": 2.4, "a": 3.2, "b": 3.0}, sway=.45)
    heart(m, "mid", (0, y, .02), .15); heart(m, "mid", (0, y, -.36), .15); letter(m, "mid", (0, y, -.16), 1.15, (1, 0, 0), 0, thick=1.15); shards(m, "mid", (0, y, -.10), 7, .26, .26, .055)
    m.sweep([(0, y - .62, -.16), (0, y - .5, -.16), (0, y + .5, -.16), (0, y + .62, -.16)], [(.02, .02), (.05, .05), (.05, .05), (.02, .02)], "toon", "mid", 6, col="steel", flat=True, caps=True, line=.007)
    for n, b, dy, R, cnt, h, k in TI:
        o = "o" + n; Y = y + dy; m.ring((0, Y - h * .5, 0), R * .93, .014 + .003 * k, o, "hot" if k % 2 else "tube", N=44, n=5, arc=(.04, .70), grad=.6); m.ring((0, Y - h * .5 - .05, 0), R * .96, .008, o, N=40, n=4, arc=(.16, .97), grad=1)
        for i in range(cnt):
            a = TAU * (i + .13 * k) / cnt; d = A(sin(a), 0, cos(a)); s = A(cos(a), 0, -sin(a)); w = f"{n}{i}"; p = d * R + A(0, Y, 0); lean = .10 + .10 * k
            if k < 3: letter(m, w, p, h, s, i + k * 2 + 1, nrm(A(0, 1, 0) + d * lean), 1.1)
            else: sign_blade(m, p - A(0, h * .5, 0), A(0, 1, 0) + d * lean + s * .18, s - d * .15, h * (1.0 if i % 2 else 1.28), h * .40, i % 8, w, th=.06, rows=3, start=i % 4); m.tube([p + d * .06 - A(0, h * .55, 0), d * R * .93 + A(0, Y - h * .5, 0) - s * .25], .012, w, "toon", N=5, col="steel")
        for i in range(cnt + 2): a = TAU * (i + .55) / (cnt + 2); d = A(sin(a), 0, cos(a)); s = A(cos(a), .22, -sin(a)); m.spike(d * R * m.rng.uniform(.82, 1.05) + A(0, Y + m.rng.uniform(-.3, .25) * h, 0), s, h * .55, .045 + .012 * k, o)      # 도는 쪽으로 흐르는 조각
    cable(m, [(0, y - .55, -.1), (.12, y - .85, -.2), (-.05, y - 1.15, -.1), (.14, y - 1.42, -.25)], "tail", .018); cable(m, [(.05, y - .5, 0), (-.16, y - .8, .1), (-.04, y - 1.05, .2)], "tail", .014)
    for n, (_, dy, L, wd, _) in TP.items():
        o = A(0, y + dy, 0); m.spike(o - A(0, L * .30, 0), (0, 1, 0), L, wd, "p" + n); m.spike(o - A(0, L * .22, 0), (0, -1, 0), L * .34, wd * .8, "p" + n)
        for i in range(3): a = TAU * i / 3; m.spike(o + A(sin(a), -.9, cos(a)) * wd * .8, (sin(a) * .22, 1, cos(a) * .22), L * .52, wd * .5, "p" + n)
    dirs = {"oa": 1, "ob": -1, "od": 1, "oe": 1, "of": -1}; tl = {"of": .10, "oe": .06, "ob": .05}

    def fn(n, t):
        turn = lambda k=1: {b: dict(r=[("z", tl.get(b, .03) * wv(t, .2)), ("y", g * TAU * t * k)]) for b, g in dirs.items()}; bits = {f"a{i}": dict(r=[("y", .35 * wv(t, i / 3))]) for i in range(3)}
        if n == "Idle": return mix(turn(), bits, {"mid": dict(r=[("y", .20 * wv(t))]), "root": dict(m=(0, .05 * wv(t), 0))})
        if n == "Walking": return mix(turn(), bits, {"root": dict(r=[("x", .14), ("z", .06 * wv(t))], m=(0, .05 * wv(t, 0, 1), 0)), "mid": dict(r=[("y", .3 * wv(t))])})
        if n == "Running": return mix(turn(), {"root": dict(r=[("x", .26), ("z", .06 * wv(t))])})
        if n == "Jump": k = ss(t * 1.5); return {**{b: dict(r=[("y", -g * 1.1 * k)], s=1 - .24 * k, m=(0, 0, 0)) for b, g in dirs.items()}, "mid": dict(s=1 + .25 * k, r=[("z", .10 * k * sin(26 * pi * t))]), "root": dict(m=(0, .10 * k, -.12 * k))}                       # 바짝 조이며 부르르 떤다
        if n == "Punch": a, d = aim(t); return {**{b: dict(r=[("y", -g * 1.1 * a + g * 1.5 * d)], s=1 - .24 * a + .30 * d) for b, g in dirs.items()}, "mid": dict(s=1 + .25 * a - .1 * d), "root": dict(r=[("x", .30 * d)], m=(0, .10 * a, -.12 * a + .45 * d))}       # 풀리며 확 퍼진다
        k = ss(t); return {**{b: dict(r=[("z", (.35, -.28, .2, -.22, .26)[i] * k), ("y", g * .9 * k)], m=(0, -(.9, 1.5, .4, 2.0, 2.4)[i] * .62 * bounce(min(1, t * (1.05 + .04 * i)), .6, .05), 0), s=1 + .10 * k) for i, (b, g) in enumerate(dirs.items())}, "mid": dict(r=[("x", -.5 * k), ("z", .3 * k)], m=(0, -.25 * bounce(t), 0)), "tail": dict(r=[("x", .9 * k)])}
    # 변신 = 긴 창: 층마다 앞으로 눕혀 좁히고, 글자를 안으로 오므려 한 줄로 꿴다. 늦게 붙은 층일수록 앞날이 된다
    # 층마다 (앞뒤 자리, 굵기, 오므림, 글자끼리 앞뒤로 어긋남). 붙은 층까지만으로도 끝이 뾰족해야 해서(3단계 b, 4단계 e, 5단계 f) 바깥 셋은 모두 끝이 모인다
    LN = {"od": (-1.75, .20, .10, .50), "oa": (-.95, .26, .10, .62), "ob": (1.30, .13, .38, .62), "oe": (2.45, .17, .52, .95), "of": (3.95, .15, .60, 1.15)}; RR = {"o" + t[0]: t[3] for t in TI}; DY = {"o" + t[0]: t[2] for t in TI}

    def spear(k=lambda b: 1.0, spin=0.0, tight=0.0, far=0.0):
        d = {"mid": dict(r=[("x", -.5 * pi * k("mid"))]), "tail": dict(r=[("x", .92 * pi * k("tail"))])}              # 심은 위를 본다(게임은 위에서 내려다본다), 꼬리 줄은 뒤로
        for b, (z, w, _, _) in LN.items(): u = k(b); d[b] = dict(r=[("y", dirs[b] * spin), ("x", .5 * pi * u)], m=(0, -DY[b] * u, (z + far * (z > 0) * (1 + .35 * z)) * u), s=(1 - u) + u * w / RR[b])
        for n, b, dy, R, cnt, h, kk in TI:
            z, w, lean, gap = LN["o" + n]; u = k("o" + n); sc = d["o" + n]["s"]
            for i in range(cnt): a = TAU * (i + .13 * kk) / cnt; back = (i % 2) if cnt > 3 else i - 1; d[f"{n}{i}"] = dict(r=[((cos(a), 0, -sin(a)), -(lean * (1 - .12 * (cnt > 3) * back) + tight) * u)], s=1 / sc, m=(sin(a) * .13 * back * (cnt > 3) * u / sc, -gap * back * u / sc, cos(a) * .13 * back * (cnt > 3) * u / sc))
        for n, (*_, go) in TP.items(): u = k("o" + n); d["p" + n] = dict(m=(0, (go + .3 * far) * u / d["o" + n]["s"], 0), s=1 / d["o" + n]["s"])
        return d

    def alt(n, t):
        if n == "Shift": late = {"mid": 0, "tail": .1, "oa": .05, "ob": .12, "od": .18, "oe": .24, "of": .32}; return mix(spear(lambda b: ss((t - late[b]) / .52), TAU * ss(t)), {"mid": dict(s=1 + .5 * sin(pi * t)), "root": dict(m=(0, .30 * sin(pi * t), -.35 * sin(pi * t)))})      # 층이 차례로 눕고 돌면서 한 줄로 꿰인다
        if n == "Idle": return mix(spear(spin=TAU * t), {"root": dict(m=(0, .05 * wv(t), .06 * wv(t, .2)), r=[("y", .05 * wv(t, .1))])})
        if n == "Walking": return mix(spear(spin=TAU * t), {"root": dict(r=[("z", .06 * wv(t)), ("y", .05 * wv(t, .2))], m=(0, .05 * wv(t), 0))})
        if n == "Running": return mix(spear(spin=TAU * t, tight=.06, far=.06), {"root": dict(r=[("z", .05 * wv(t))])})
        if n == "Jump": k = ss(t * 1.4); return mix(spear(spin=1.6 * k, tight=-.22 * k, far=-.16 * k), {"mid": dict(s=1 + .3 * k), "root": dict(m=(.01 * k * sin(26 * pi * t), .06 * k, -.75 * k), r=[("x", -.05 * k)])})         # 뒤로 당기며 날을 벌린다
        if n == "Punch": a, d = aim(t); return mix(spear(spin=1.6 * a + 2.6 * ss(t * 2), tight=-.22 * a + .02 * d, far=-.16 * a + .24 * d), {"mid": dict(s=1 + .3 * a), "root": dict(m=(0, .06 * a, -.75 * a + 1.5 * d), r=[("x", -.05 * a + .04 * d)])})      # 길게 뻗어 찌른다
        k = ss(t); return mix(spear(spin=.8 * k, tight=-.55 * k), {b: dict(m=(g * .10 * k, 0, 0), r=[("y", .12 * g * k)]) for b, g in dirs.items()}, {"mid": dict(s=1 - .3 * k), "root": dict(m=(0, -1.30 * bounce(t, .5, .06), .2 * k), r=[("x", .06 * k), ("z", .25 * k)])})
    six(m, fn, (3.4, 1.5, .85), alt=alt, cycB=(2.4, 1.2, .7))


# ═════════ 2. 연등 — 등 무리 ═════════
def lamp(m, w, c, R, h, k=0, tas=.6):
    """등 하나: 깨진 붉은 껍질 틈으로 심 빛이 새고, 위아래에 검은 테, 아래에 술"""
    c = A(*c); q = lin(-1, 1, 13); r = R * (1 - .50 * abs(q) ** 2.4); m.sweep(np.stack([c[0] + 0 * q, c[1] + h * q, c[2] + 0 * q], 1), np.stack([r, r], 1), "Main", w, 24, (1, 0, 0), scale=(-6, 12), grad=.3)
    for s in (1, -1): y = c + A(0, s * h, 0); m.sweep([y - A(0, s * h * .06, 0), y + A(0, s * h * .16, 0)], [(R * .58, R * .58), (R * .46, R * .46)], "toon", w, 8, (1, 0, 0), col="frame", flat=True, caps=True, line=.008); m.ring(y - A(0, s * h * .04, 0), R * .62, R * .035 + .004, w, "hot" if s > 0 else "tube", N=20, n=5, grad=.5)
    for i in range(6): a = TAU * (i + .5) / 6; z = q[1:-1:2]; rr = R * (1 - .50 * abs(z) ** 2.4) * 1.05; m.tube(np.stack([c[0] + sin(a) * rr, c[1] + h * z, c[2] + cos(a) * rr], 1), R * .028 + .003, w, "toon", N=4, col="inner")
    b = c - A(0, h * 1.16, 0); L = R * tas * 1.7; m.ball(b - A(0, R * .10, 0), R * .12, w, "toon", 8, col="rust", line=.005)
    for i in range(4): a = TAU * i / 4 + .4; m.tube([b - A(0, R * .15, 0), b + A(sin(a) * R * .16, -L * .6, cos(a) * R * .16), b + A(sin(a) * R * .12, -L, cos(a) * R * .12)], (R * .035, R * .03, R * .008), w, N=4, n=3, grad=lin(.2, 1, 3))


def g_lantern():
    """줄이 끊긴 연등 하나가 처마 토막을 붙들고, 그 끝에 다른 등을 거두어 매단다. 자랄수록 아래로 넓게 퍼지는 등 무리가 된다"""
    y = 3.45; q = Seed("mob_g_lantern", y, [.62, .72, .82, .92, 1]); up = [(0, v, 0) for v in (-1.95, -1.55, -1.45, -.95, 0)]
    q.part("mid", "root", (0, y, 0), 1, [.86, .9, .96, 1.06, 1.18], up); q.part("beam", "root", (0, y + .78, 0), 2, None, up); q.part("cross", "root", (0, y + .74, 0), 3, None, up)
    H = [("h0", "beam", 2, (1.05, -.30, .47), .30), ("h1", "beam", 2, (-1.05, -.42, -.47), .27), ("h2", "cross", 3, (-.92, -.36, .64), .28), ("h3", "cross", 3, (.92, -.28, -.64), .30)]
    q.part("hoop", "root", (0, y - .95, 0), 4, None, up); q.part("wide", "root", (0, y - 2.0, 0), 5); q.part("top", "root", (0, y + 1.0, 0), 5); q.part("roof", "root", (0, y + .85, 0), 3, [0, 0, .62, .82, 1], up)
    q.part("hoopc", "root", (0, y - .95, 0), 4, None, up, fly=0); q.part("widec", "root", (0, y - 2.0, 0), 5, fly=0)                       # 테를 매단 줄(변신하면 테는 넓어지고 줄은 눕는다)
    for i in range(5): a = TAU * (i + .5) / 5; H.append((f"i{i}", "hoop", 4, (1.42 * sin(a), -.38 - .06 * (i % 2), 1.42 * cos(a)), .29))
    for i in range(8): a = TAU * i / 8; H.append((f"j{i}", "wide", 5, (2.15 * sin(a), -.40 - .10 * (i % 2), 2.15 * cos(a)), .31))
    for n, p, b, d, R in H: q.part(n, p, A(*q.at(p)) + A(d[0], -.02, d[2]), b)
    m = q.model(hz=2.8, z=.34, soft={"h": 1.9, "i": 1.7, "j": 1.5, "hoop": 2.6, "wide": 2.2}, sway=.60)
    lamp(m, "mid", (0, y, 0), .60, .52, tas=.75); m.sweep([(0, y, .42), (0, y, .60)], [(.30, .30), (.26, .26)], "toon", "mid", 8, (1, 0, 0), col="frame", flat=True, caps=True, line=.010); heart(m, "mid", (0, y, .64), .15); heart(m, "mid", (0, y, -.64), .15); shards(m, "mid", (0, y + .62, 0), 5, .12, .30, .05, (.5, 1.3)); m.tube([(0, y + .60, 0), (.03, y + .80, .02), (-.05, y + 1.02, -.03)], .022, "mid", "toon", N=5, n=6, col="inner")
    for n, a_, b_, w in (("beam", (-1.23, .06, -.55), (1.20, -.05, .54), .15), ("cross", (1.07, -.03, -.75), (-1.07, .05, .75), .13)):
        o = A(*q.at(n)); a_, b_ = o + A(*a_), o + A(*b_); m.bar(a_, b_, w, w * .9, "frame", n, line=.010); d = nrm(b_ - a_)
        for e, s in ((a_, -1), (b_, 1)): m.spike(e, d * s + A(0, .25, 0), .34, .075, n); m.spike(e, d * s * .6 - A(0, .5, 0), .22, .06, n)
        m.tube([a_ + A(0, w * .52, 0), b_ + A(0, w * .52, 0)], .018, n, "hot", N=5)
        for t in (.22, .5, .78): c = a_ + (b_ - a_) * t; m.bar(c - A(0, w * .62, 0), c + A(0, w * .62, 0), w * 1.25, w * 1.2, "steel", n, up=d, line=.006)
    for n, p, b, d, R in H: o = A(*q.at(n)); c = A(*q.at(p)) + A(*d); m.tube([o + A(0, .04, 0), c + A(0, R * .9, 0)], .014, n, "toon", N=5, col="inner"); lamp(m, n, c, R, R * .84); m.ball(c, R * .32, n, "hot", 8)
    # 둘레 테 두 겹(끊긴 고리)과 그것을 매단 줄
    for n, R, w in (("hoop", 1.42, .10), ("wide", 2.15, .12)):
        o = A(*q.at(n)); t = lin(0, TAU * .94, 34); m.sweep(o + np.stack([np.sin(t) * R, 0 * t, np.cos(t) * R], 1), [(w * .5, w * .5)], "toon", n, 4, (0, 1, 0), col="frame", flat=True, caps=True, line=.009); m.ring(o + A(0, w * .62, 0), R, .016, n, "hot", N=44, n=5, arc=(.02, .72))
        for i in range(6): a = TAU * (i + .25) / 6; e = o + A(sin(a) * R, 0, cos(a) * R); m.spike(e, (sin(a), -.35 if n == "wide" else .35, cos(a)), .34, .075, n)
        for i in range(4): a = TAU * (i + .5) / 4; e = o + A(sin(a) * R, 0, cos(a) * R); m.tube([e, e * (.55, 1, .55) + A(0, .42, 0), A(sin(a) * .16, y + .55 if n == "hoop" else y - .2, cos(a) * .16)], .014, n + "c", "toon", N=5, n=7, col="inner")
    # 부서진 처마 지붕 조각
    for i in range(6): a = TAU * i / 6; d = A(sin(a), 0, cos(a)); s = A(cos(a), 0, -sin(a)); o = A(0, y + .98, 0); L = (.98, .74, .92, .62, .96, .80)[i]; t = lin(0, 1, 6)[:, None]; m.grid(np.stack([o + d * (.10 + L * t) + A(0, .34, 0) * (1 - t) ** 1.8 + s * g * (.10 + .42 * L * t) for g in (-1, 0, 1)], 1), "Main", "roof", out=(0, y + .2, 0)); m.tube(np.concatenate([o + d * (.10 + L * t) + A(0, .36, 0) * (1 - t) ** 1.8 + A(0, .02, 0)]), .020, "roof", "tube", N=5, grad=.4)
    for i in range(4): a = TAU * (i + .5) / 4; d = A(sin(a), 0, cos(a)); sign_blade(m, A(0, y + 1.18, 0) + d * .22, A(0, 1, 0) + d * .22, A(cos(a), 0, -sin(a)), (1.25, .95, 1.10, .82)[i], .34, i, "top", th=.05, rows=4, start=i)
    m.tube([(0, y + 1.1, 0), (0, y + 2.65, 0)], (.05, .03), "top", "toon", N=6, col="steel"); m.spike((0, y + 2.62, 0), (0, 1, 0), .42, .07, "top"); [m.ring((0, y + v, 0), r, .014, "top", "hot", N=20, n=5) for v, r in ((1.5, .30), (1.95, .22), (2.35, .15))]
    HG = [h[0] for h in H]; D = {h[0]: nrm(A(h[3][0], 0, h[3][2])) for h in H}
    out = lambda k: {b: dict(r=[((d[2], 0, -d[0]), -k)]) for b, d in D.items()}                       # + = 등이 바깥으로 들린다

    def fn(n, t): d = hang(n, t); return {**d, "hoopc": dict(d["hoop"]), "widec": dict(d["wide"])}

    def hang(n, t):
        br = {"hoop": dict(r=[("y", .10 * wv(t))]), "wide": dict(r=[("y", -.08 * wv(t, .1))]), "beam": dict(r=[("z", .05 * wv(t, .1))]), "cross": dict(r=[("x", .05 * wv(t, .2))])}
        if n == "Idle": return mix(swing(HG, t, .10, .08), br, {"root": dict(m=(0, .06 * wv(t), 0)), "mid": dict(r=[("z", .06 * wv(t))])})
        if n == "Walking": return mix(swing(HG, t, .18, .14), br, {b: dict(r=[("x", .14)]) for b in HG}, {"root": dict(r=[("x", .10), ("z", .07 * wv(t))], m=(0, .05 * wv(t, 0, 2), 0)), "mid": dict(r=[("x", .12 * wv(t, .1))])})
        if n == "Running": return mix(swing(HG, t, .16, .20), br, {b: dict(r=[("x", .42)]) for b in HG}, {"root": dict(r=[("x", .20), ("z", .08 * wv(t))])})
        if n == "Jump": k = ss(t * 1.5); return mix(out(-.45 * k), {"root": dict(m=(0, .24 * k, -.14 * k), r=[("y", .35 * k)]), "mid": dict(s=1 + .16 * k), "hoop": dict(r=[("y", .5 * k)]), "wide": dict(r=[("y", .8 * k)])}, {b: dict(r=[("z", .05 * k * sin(24 * pi * t + i))]) for i, b in enumerate(HG)})
        if n == "Punch": a, d = aim(t); return mix(out(-.45 * a + 1.25 * d), {"root": dict(m=(0, .24 * a - .16 * d, -.14 * a + .30 * d), r=[("y", .35 * a - .75 * d)]), "mid": dict(s=1 + .16 * a), "hoop": dict(r=[("y", .5 * a - 1.0 * d)]), "wide": dict(r=[("y", .8 * a - .85 * d)])})      # 빙글 돌며 등을 휘두른다
        k = ss(t); f = lambda v, h=.6: -v * bounce(t, h, .05); return mix(out(.30 * k), {"mid": dict(m=(0, f(1.0), 0), r=[("z", .5 * k)]), "beam": dict(m=(0, f(1.0, .55), 0), r=[("z", .30 * k)]), "cross": dict(m=(0, f(1.0, .62), 0), r=[("x", -.26 * k)]), "hoop": dict(m=(0, f(.75), 0), r=[("z", -.16 * k)]), "wide": dict(m=(0, f(.45), 0), r=[("x", .10 * k)]), "roof": dict(m=(0, f(.95, .6), 0), r=[("z", .34 * k)]), "top": dict(m=(0, f(.9, .65), 0), r=[("z", -.6 * k)])})
    # 변신 = 넓은 고리: 층층이 매달린 등이 내려와 납작하고 넓은 고리 셋으로 퍼진다. 돌면서 러너를 둘러싸고, 때릴 때 안으로 조인다
    HP = {"beam": (-1.35, 1.75, 1), "cross": (-1.35, 1.75, 1), "hoop": (-.30, 1.85, .30), "wide": (.25, 1.80, .30)}; HB = {h[0]: h[1] for h in H}; WAY = {"beam": 1, "cross": 1, "hoop": -1, "wide": 1}      # (내려가는 높이, 퍼지는 배율, 줄이 눕는 배율)

    def circle(k=lambda b: 1.0, spin=0.0, wide=1.0, lift=0.0, sag=0.0):
        d = {}
        for b, (dy, w, f) in HP.items(): u = k(b); x = (1 - u) + u * w * wide; d[b] = dict(r=[("y", WAY[b] * spin)], m=(0, (dy + lift) * u, 0), s=x)
        for b in ("hoop", "wide"): d[b + "c"] = dict(d[b], s=A(1, 0, 1) * d[b]["s"] + A(0, (1 - k(b)) + k(b) * HP[b][2], 0))
        for h, b in HB.items(): d[h] = dict(r=[((D[h][2], 0, -D[h][0]), -sag)], s=1 / d[b]["s"])
        u = k("mid"); d["mid"] = dict(m=(0, (-.55 + lift) * u, 0)); d["roof"] = dict(m=(0, (-1.0 + lift) * u, 0), s=A(1 - .48 * u, 1 - .25 * u, 1 - .48 * u)); d["top"] = dict(m=(0, (-1.0 + lift) * u, 0), s=1 - .38 * u)
        return d

    def alt(n, t):
        d = ring(n, t)
        for b in ("hoop", "wide"): d[b + "c"] = {**d[b + "c"], **{k: v for k, v in d[b].items() if k != "s"}}
        return d

    def ring(n, t):
        if n == "Shift": late = dict(mid=0, beam=.10, cross=.16, hoop=.24, wide=.34); return mix(circle(lambda b: ss((t - late[b]) / .56), TAU * .5 * ss(t) * 2, sag=.55 * sin(pi * t)), {"mid": dict(s=1 + .18 * sin(pi * t)), "root": dict(m=(0, .22 * sin(pi * t), 0))})
        if n == "Idle": return mix(circle(spin=TAU * t, sag=.10 + .05 * wv(t, 0, 2)), {"root": dict(m=(0, .05 * wv(t), 0))})
        if n == "Walking": return mix(circle(spin=TAU * t, sag=.20 + .05 * wv(t, .1, 2)), {"root": dict(r=[("x", .05), ("z", .04 * wv(t))])})
        if n == "Running": return mix(circle(spin=TAU * t, sag=.36), {"root": dict(r=[("x", .08), ("z", .04 * wv(t))])})
        if n == "Jump": k = ss(t * 1.4); return mix(circle(spin=.5 * k, wide=1 + .20 * k, lift=.38 * k, sag=.10 + .75 * k), {"mid": dict(s=1 + .16 * k)}, {b: dict(r=[("z", .05 * k * sin(24 * pi * t + i))]) for i, b in enumerate(HG)})                 # 넓게 벌리며 들린다
        if n == "Punch": a, d = aim(t); return mix(circle(spin=.5 * a - 1.5 * ss(t * 1.8), wide=1 + .20 * a - .42 * d, lift=.38 * a - .10 * d, sag=.10 + .75 * a - .35 * d), {"mid": dict(s=1 + .16 * a)})                                     # 확 조여 가둔다
        k = ss(t); f = lambda v, h=.55: -v * bounce(t, h, .05); return mix(circle(spin=.7 * k, sag=.10 + .30 * k), {"mid": dict(m=(0, f(1.35), 0), r=[("z", .45 * k)]), "beam": dict(m=(0, f(1.45, .52), 0), r=[("z", .10 * k)]), "cross": dict(m=(0, f(1.45, .60), 0), r=[("x", -.10 * k)]), "hoop": dict(m=(0, f(1.0), 0), r=[("z", -.09 * k)]), "wide": dict(m=(0, f(.62), 0), r=[("x", .05 * k)]), "roof": dict(m=(0, f(1.3, .58), 0), r=[("z", .30 * k)]), "top": dict(m=(0, f(1.3, .62), 0), r=[("z", -.6 * k)])})
    six(m, fn, (3.0, 1.3, .75), alt=alt, cycB=(6.0, 3.4, 1.9))


# ═════════ 3. 연꽃 ═════════
def g_lotus():
    """투영기에서 솟은 봉오리 하나. 줄기를 뽑아 올리며 꽃잎을 겹겹이 두르고, 다 자라면 곁줄기마다 작은 꽃이 핀다"""
    y0, y = .34, 3.05; q = Seed("mob_g_lotus", y0, [.62, .72, .82, .92, 1]); off = (-2.10, -1.75, -1.15, -.55, 0); up = [(0, v, 0) for v in off]; st = [(w, (y + v - y0 - .1) / (y - y0 - .1), w) for v, w in zip(off, (.55, .65, .78, .9, 1))]
    q.part("base", "root", (0, y0, 0), 1, [.62, .72, .85, .95, 1], still=True); q.part("stem", "root", (0, y0 + .10, 0), 1, st, still=True); q.part("bloom", "root", (0, y, 0), 1, None, up); q.B.append(("core", "bloom", (0, y + .56, 0)))
    LAY = (("i", 1, 5, .09, .66, .19, 1.02), ("n", 2, 7, .13, .98, .25, .86), ("o", 3, 8, .17, 1.28, .30, .42), ("w", 4, 9, .20, 1.72, .34, .06), ("z", 5, 9, .22, 2.12, .36, -.30))      # 이름, 단계, 장수, 밑동 반지름, 길이, 폭, 들린 각
    for n, b, c, r, L, w, l in LAY:
        q.part("L" + n, "bloom", (0, y, 0), b, [0 if k + 1 < b else (.86 if k + 1 == b and b < 5 else 1) for k in range(N)], fly=.0)
        for i in range(c): a = TAU * (i + (.5 if b % 2 else 0)) / c; q.B.append((f"{n}{i}", "L" + n, (r * sin(a), y, r * cos(a))))
    LF = [(3, .95, .62, .9, .50), (3, .90, .85, 3.3, .46), (4, 1.25, .48, 2.2, .62), (4, 1.20, 1.15, 5.2, .58), (5, 1.65, .75, .1, .74), (5, 1.60, .55, 4.3, .70)]                  # 연잎: 단계, 거리, 높이, 방향, 크기
    for i, (b, R, h, a, s) in enumerate(LF): q.part(f"leaf{i}", "root", (R * sin(a), y0 + h, R * cos(a)), b)
    BD = [(5, 1.45, 1.75, 1.35), (5, 1.55, 1.35, 3.75), (5, 1.35, 2.05, 5.75)]                        # 곁봉오리: 단계, 거리, 높이, 방향
    for i, (b, R, h, a) in enumerate(BD): q.part(f"bud{i}", "root", (R * sin(a), y0 + h, R * cos(a)), b)
    m = q.model(hz=3.2, z=.40, soft={"leaf": 2.0, "bud": 1.9, "w": 2.4, "z": 2.0}, sway=.50)
    # 투영기: 팔각 통 + 발톱 셋
    P = [(y0 - .24, .22), (y0 - .18, .36), (y0 - .02, .44), (y0 + .08, .40), (y0 + .13, .28)]; m.sweep([(0, a, 0) for a, _ in P], [(r, r) for _, r in P], "toon", "G_base", 8, col="frame", flat=True, caps=True, line=.011); m.ring((0, y0 + .03, 0), .455, .020, "G_base", "hot", N=32); m.ring((0, y0 + .145, 0), .22, .018, "G_base", N=24, grad=1); shards(m, "G_base", (0, y0 - .08, 0), 6, .38, .40, .07, (-.5, .05)); shards(m, "G_base", (0, y0 + .02, 0), 5, .30, .34, .06, (.5, 1.1))
    # 줄기: 전선 셋이 꼬여 올라간다
    t = lin(0, 1, 22)
    for i in range(3): a = TAU * i / 3; r = .085 + .02 * np.cos(t * TAU); m.tube(np.stack([np.sin(a + t * 9) * r, y0 + .10 + (y - y0 - .10) * t, np.cos(a + t * 9) * r], 1), .052, "G_stem", "toon" if i else "tube", N=6, **(dict(col=("steel", "inner")[i - 1], line=.008) if i else dict(grad=.4)))
    for v in (.22, .5, .76): h = y0 + .1 + (y - y0 - .1) * v; [m.spike((sin(a) * .10, h + .05 * j, cos(a) * .10), (sin(a), .9, cos(a)), .34, .05, "G_stem") for j, a in enumerate((v * 9, v * 9 + 2.4))]
    # 꽃
    P = [(y - .20, .08), (y - .12, .20), (y - .02, .27), (y + .04, .22)]; m.sweep([(0, a, 0) for a, _ in P], [(r, r) for _, r in P], "toon", "bloom", 8, col="frame", flat=True, caps=True, line=.009); m.ring((0, y - .01, 0), .285, .014, "bloom", "hot", N=24)
    heart(m, "core", (0, y + .56, 0), .17, "z"); m.tube([(0, y, 0), (0, y + .42, 0)], (.09, .05), "bloom", "toon", N=8, col="steel", line=.007); [m.tube([(.10 * sin(a), y + .05, .10 * cos(a)), (.24 * sin(a), y + .34, .24 * cos(a)), (.34 * sin(a), y + .52, .34 * cos(a))], .012, "bloom", N=4, n=5, grad=1) for a in lin(0, TAU * 6 / 7, 7)]
    for n, b, c, r, L, w, l in LAY:
        for i in range(c): a = TAU * (i + (.5 if b % 2 else 0)) / c; petal(m, (0, y, 0), a, r, L, w, l, f"{n}{i}", curl=.55 if b > 2 else .30, cup=.42, grad=(.8, .1), ribs=7, rows=11, cols=7); u = lin(.12, .92, 6); al = l - (.55 if b > 2 else .30) * (u - .35); dr = r + np.append(0, np.cumsum(np.cos(al[1:]) * L * .16)) + .12 * L * cos(l); dy = np.append(0, np.cumsum(np.sin(al[1:]) * L * .16)) + .12 * L * sin(l) + .012; m.tube(np.stack([dr * sin(a), y + dy, dr * cos(a)], 1), (.016, .016, .014, .012, .009, .005), f"{n}{i}", N=4, grad=.5)      # 꽃잎 등줄기 네온
    # 연잎 = 깨진 전광판 접시
    for i, (b, R, h, a, s) in enumerate(LF):
        o = A(*q.at(f"leaf{i}")); d = A(sin(a), 0, cos(a)); w = f"leaf{i}"; tl = nrm(A(0, 1, 0) + d * .22); X = nrm(np.cross(tl, d)); Y = np.cross(tl, X); e = [(s * (.92 if j % 3 else .74) * sin(TAU * (j + .3) / 9), s * cos(TAU * (j + .3) / 9)) for j in range(8)]; m.plate(e, .06, "toon", w, o, X, -Y, col="frame", line=.009)
        for g in (1, -1): m.plate([(x * .80, v * .80) for x, v in e], .006, "sign", w, o + tl * .036 * g, X * g, -Y, uvbox=(i % 8 / 8 + .012, .1, i % 8 / 8 + .11, .45))
        f = o * (1, 0, 1) * .16 + A(0, y0 - .02, 0); m.tube([o - tl * .02, o * (.75, 1, .75) - A(0, h * .35, 0), f], .026, w, "toon", N=5, n=9, col="steel", line=.006); m.spike(o + d * s * .8, d + A(0, .25, 0), .30, .06, w)
    for i, (b, R, h, a) in enumerate(BD):
        o = A(*q.at(f"bud{i}")); w = f"bud{i}"; d = A(sin(a), 0, cos(a)); m.tube([o, o * (1.02, 1, 1.02) - A(0, h * .45, 0), o * (.5, 0, .5) + A(0, y0 + h * .12, 0), o * (.12, 0, .12) + A(0, y0, 0)], (.040, .044, .05, .056, .06, .06, .06, .06, .06, .06), w, "toon", N=6, n=10, col="inner", line=.007); m.ball(o + A(0, .16, 0), .10, w, "hot", 10)
        for j, (cn, L, l) in enumerate(((4, .52, 1.25), (6, .66, .62))): [petal(m, o, TAU * (v + j * .5) / cn, .05, L, .15, l, w, curl=.4, cup=.4, grad=(.8, .1), rows=8, cols=5) for v in range(cn)]
    PT = [(n, i, TAU * (i + (.5 if b % 2 else 0)) / c, j) for j, (n, b, c, *_) in enumerate(LAY) for i in range(c)]
    op = lambda v, rip=0.0, t=0.0: {f"{n}{i}": dict(r=[((cos(a), 0, -sin(a)), -v * (.45 + .28 * j) - rip * wv(t, a / TAU + .1 * j))]) for n, i, a, j in PT}             # + = 오므림, − = 활짝
    LV = [f"leaf{i}" for i in range(len(LF))] + [f"bud{i}" for i in range(len(BD))]

    def fn(n, t):
        if n == "Idle": return mix(op(0, .06, t), swing(LV, t, .05, .05), {"bloom": dict(r=[("z", .05 * wv(t)), ("x", .04 * wv(t, .3))]), "root": dict(m=(0, .025 * wv(t), 0))})
        if n == "Walking": return mix(op(.12, .09, t), swing(LV, t, .09, .08), {"root": dict(r=[("x", .07), ("z", .05 * wv(t))], m=(0, .05 * wv(t, 0, 2), 0)), "bloom": dict(r=[("x", .10 + .06 * wv(t, .2))])})
        if n == "Running": return mix(op(.40, .08, t), swing(LV, t, .12, .10), {b: dict(r=[("x", -.12)]) for b in LV}, {"root": dict(r=[("x", .16), ("z", .05 * wv(t))]), "bloom": dict(r=[("x", .20)])})
        if n == "Jump": k = ss(t * 1.5); return mix(op(.92 * k), {"bloom": dict(r=[("x", -.18 * k), ("z", .03 * k * sin(24 * pi * t))]), "root": dict(m=(0, .05 * k, -.05 * k))}, {b: dict(r=[("x", -.16 * k)]) for b in LV})
        if n == "Punch": a, d = aim(t); return mix(op(.92 * a - .55 * d), {"bloom": dict(r=[("x", -.18 * a + .55 * d)]), "root": dict(m=(0, .05 * a, -.05 * a - .10 * d))}, {b: dict(r=[("x", -.16 * a + .12 * d)]) for b in LV})
        k = ss(t); return mix(op(-.85 * k), {"bloom": dict(r=[("x", .95 * k), ("z", .35 * k)]), "root": dict(r=[("z", -.10 * k)], m=(0, -.05 * bounce(t), 0))}, {b: dict(r=[("x", .3 * k), ("z", .2 * k)], m=(0, -.35 * bounce(min(1, t * 1.1)), 0)) for b in LV})
    # 변신 = 닫힌 봉오리: 꽃잎을 겹겹이 세워 두꺼운 껍질이 되고, 앞쪽만 벌어진 틈으로 심이 보인다. 잎도 접어 줄기를 감싼다. 막으며 힘을 모아 한 번에 쏜다
    LIFT = {n: 1.50 - l + .05 * j for j, (n, *_, l) in enumerate(LAY)}; LVD = {**{f"leaf{i}": (R, a, .34) for i, (_, R, _, a, _) in enumerate(LF)}, **{f"bud{i}": (R, a, .22) for i, (_, R, _, a) in enumerate(BD)}}
    DOWN = {n: -.95 - l for n, *_, l in LAY}; front = lambda a: ss((.98 - abs((a + pi) % TAU - pi)) / .40)                                                          # 정면의 꽃잎 두세 장은 아래로 젖혀져 심을 드러낸다

    def shut(k=lambda j: 1.0, slit=1.0, open_=0.0, twist=0.0, fold=1.0):
        d = {f"{n}{i}": dict(r=[((cos(a), 0, -sin(a)), -(LIFT[n] * (1 - slit * front(a)) * (1 - open_) + DOWN[n] * slit * front(a)) * k(j)), ("y", twist * k(j))]) for n, i, a, j in PT}; d["bloom"] = dict(s=1 - .12 * k(0)); u = min(1.0, slit) * k(0); d["core"] = dict(m=(0, -.10 * u, .40 * u), s=1 + .25 * u)
        for b, (R, a, w) in LVD.items(): u = fold; d[b] = dict(r=[((cos(a), 0, -sin(a)), -w * u)], m=(-sin(a) * R * .16 * u, .04 * u, -cos(a) * R * .16 * u))
        return d

    def alt(n, t):
        if n == "Shift": return mix(shut(lambda j: ss((t - .09 * (4 - j)) / .55), twist=.5 * sin(pi * t), fold=ss(t * 1.3)), {"root": dict(m=(0, -.02 * sin(pi * t), 0)), "bloom": dict(r=[("x", .22 * ss(t))], m=(0, -.12 * sin(pi * t), 0))})        # 바깥 꽃잎부터 차례로 닫힌다
        if n == "Idle": return mix(shut(open_=.03 + .03 * wv(t)), {"bloom": dict(r=[("x", .22), ("z", .03 * wv(t))]), "root": dict(m=(0, .02 * wv(t), 0))})
        if n in ("Walking", "Running"): g = 1 if n == "Walking" else 1.7; return mix(shut(open_=.03 + .02 * wv(t, 0, 2)), {"bloom": dict(r=[("x", .22 + .06 * g), ("z", .05 * g * wv(t, .1))]), "root": dict(r=[("x", .05 * g), ("z", .04 * g * wv(t))], m=(0, .04 * wv(t, 0, 2), 0))})
        if n == "Jump": k = ss(t * 1.3); return mix(shut(slit=1.0 - .85 * k, open_=.03 - .09 * k, twist=.16 * k), {"bloom": dict(r=[("x", .22 - .34 * k), ("z", .035 * k * sin(26 * pi * t))], s=1 + .05 * k, m=(0, -.10 * k, -.10 * k))})                       # 꽉 다물고 부풀며 떤다
        if n == "Punch": a, d = aim(t); return mix(shut(slit=1.0 - .85 * a, open_=.03 - .09 * a + .26 * d, twist=.16 * a), {"bloom": dict(r=[("x", .22 - .34 * a + .55 * d)], s=1 + .05 * a + .06 * d, m=(0, -.10 * a, -.10 * a + .22 * d))})          # 앞을 터뜨려 쏘고 곧바로 다문다
        k = ss(t); return mix(shut(open_=.03 + .72 * k, slit=1.0 * (1 - k)), {"bloom": dict(r=[("x", .22 + .85 * k), ("z", .30 * k)]), "root": dict(r=[("z", -.10 * k)])}, {b: dict(r=[("x", .3 * k), ("z", .2 * k)], m=(0, -.35 * bounce(min(1, t * 1.1)), 0)) for b in LV})
    six(m, fn, (3.4, 1.5, .9), (.85, .65, 1.2), alt=alt)


# ═════════ 4. 화살 — 화살표 간판 ═════════
def chev(m, w, tip, hw, L, th, front=1, wide=1.0):
    """꺾쇠 하나(앞 +Z 가 뾰족). 납작하고 넓은 화살표 획: 검은 판 + 위에 켜진 네온 두 줄 + 앞날의 붉은 조각"""
    tip = A(*tip); bw = th * 3.0 * wide
    for g in (1, -1):
        e = tip + A(g * hw, 0, -L); d = nrm(e - tip); b = A(0, 0, -bw); q = [tip, e, e + b, tip + b]; q = q if g > 0 else q[::-1]; o = tip * 0; poly = [(v[0], v[2]) for v in q]
        m.plate([(x, -z) for x, z in poly], th, "toon", w, (0, tip[1], 0), (1, 0, 0), (0, 0, -1), col="frame", line=.010)
        for k, mt in ((.26, "hot"), (.70, "tube")): u = b * k + A(0, th * .62, 0); m.tube([tip + u - A(0, 0, .0), e + u - d * bw * .16], th * .20, w, mt, N=5, grad=.3); m.tube([tip + b * k - A(0, th * .62, 0), e + b * k - A(0, th * .62, 0) - d * bw * .16], th * .16, w, "tube", N=4, grad=.6)
        n = max(3, round(hw * 4.2)); t = (np.arange(n) + .5) / n
        for v in t: c = tip + (e - tip) * v; m.spike(c, (g * .25, m.rng.uniform(-.2, .35), 1), th * m.rng.uniform(1.8, 3.0), th * .62, w)                 # 앞날을 따라 돋은 붉은 조각
    m.spike(tip, (0, 0, 1), L * .42 * front, th * .95, w)


def board(m, w, c, wd, L, k, th=.12):
    """화살대: 눕혀 놓은 긴 간판 상자. 위에서 글자가 읽힌다"""
    c = A(*c); m.bar(c - A(0, 0, L / 2), c + A(0, 0, L / 2), wd, th, "frame", w, line=.010)
    for g in (1, -1): m.plate([(-wd * .40, -L * .45), (wd * .40, -L * .45), (wd * .40, L * .45), (-wd * .40, L * .45)], .008, "sign", w, c + A(0, g * (th / 2 + .006), 0), (g, 0, 0), (0, 0, -1), uvbox=(k % 8 / 8 + .012, .02, k % 8 / 8 + .11, min(1, .02 + .125 * round(L / wd)))); m.tube([c + A(g * wd * .54, 0, -L * .46), c + A(g * wd * .54, 0, L * .46)], .018, w, "hot", N=5)
    for z in (-1, 1): m.bar(c + A(-wd * .56, 0, z * L * .5), c + A(wd * .56, 0, z * L * .5), .07, th * 1.5, "steel", w, line=.007)


def g_arrow():
    """길을 가리키던 화살표 간판의 꺾쇠 하나. 제가 가리키는 쪽으로 달려들며 화살대와 다른 꺾쇠를 이어 붙여 거대한 화살표가 된다"""
    y = 1.35; q = Seed("mob_g_arrow", y, [.62, .72, .82, .92, 1]); up = [(0, v, 0) for v in (-.55, -.50, -.36, -.16, 0)]
    q.part("mid", "root", (0, y, 0), 1, [1, 1.02, 1.05, 1.1, 1.15], up)
    CH = [("s1", 2, -.72), ("c1", 2, -1.20), ("s2", 4, -1.85), ("c2", 4, -2.45), ("c3", 5, -3.05), ("c4", 5, -3.60)]                      # 화살대 토막(s)과 뒤따르는 꺾쇠(c)
    for n, b, z in CH: q.part(n, "root", (0, y, z), b, None, up)
    for g, n in ((1, "l"), (-1, "r")): q.part("wing" + n, "root", (g * .92, y + .06, -.62), 3, None, up); q.part("far" + n, "root", (g * 1.85, y + .16, -1.75), 5)
    q.part("ram", "root", (0, y, .85), 4, None, up); q.part("big", "root", (0, y, 1.0), 5); q.part("trail", "root", (0, y, -.45), 1, [.35, .5, .7, .9, 1], up)
    m = q.model(hz=5.0, soft={"c": 3.4, "s": 4.0, "wing": 3.2, "far": 2.6, "trail": 3.0}, sway=.38)
    chev(m, "mid", (0, y, .62), .62, .62, .10); m.sweep([(0, y - .06, -.05), (0, y + .10, -.05)], [(.26, .26), (.21, .21)], "toon", "mid", 8, col="frame", flat=True, caps=True, line=.009); heart(m, "mid", (0, y + .20, -.05), .15, "y"); m.bar((0, y - .02, -.40), (0, y - .02, .3), .10, .08, "steel", "mid", line=.007)
    for n, z, w, L, k in (("s1", -.72, .34, .62, 1), ("s2", -1.85, .40, .78, 6)): board(m, n, (0, y, z), w, L, k)
    for n, z, hw in (("c1", -1.02, .60), ("c2", -2.12, .82), ("c3", -2.78, .66), ("c4", -3.40, .48)): chev(m, n, (0, y, z), hw, hw * .95, .10, front=.45)
    for g, n in ((1, "l"), (-1, "r")): c = A(*q.at("wing" + n)); chev(m, "wing" + n, c + A(0, 0, .42), .40, .40, .085); board(m, "wing" + n, c - A(0, 0, .34), .22, .56, 3 + g); c = A(*q.at("far" + n)); chev(m, "far" + n, c + A(0, 0, .60), .60, .58, .11); board(m, "far" + n, c - A(0, 0, .52), .32, .92, 5 + g); chev(m, "far" + n, c - A(0, 0, 1.02), .44, .42, .085, front=.3)
    chev(m, "ram", (0, y - .02, 1.62), 1.12, 1.10, .14, front=1.1); m.bar((0, y - .10, .4), (0, y - .08, 1.2), .16, .12, "steel", "ram", line=.009)
    chev(m, "big", (0, y - .06, 2.75), 2.05, 1.95, .20, front=.9); [m.bar((g * .55, y - .16, .6), (g * 1.0, y - .10, 1.35), .14, .12, "steel", "big", line=.009) for g in (1, -1)]
    for g in (1, -1): m.tube([(g * .30, y + .02, -.35), (g * .34, y + .02, -.9), (g * .30, y + .02, -1.7)], (.026, .015, .003), "trail", "hot", N=5, n=3); m.tube([(g * .50, y + .02, -.45), (g * .56, y + .02, -.9), (g * .54, y + .02, -1.4)], (.014, .009, .002), "trail", N=5, n=3, grad=1)
    cable(m, [(.05, y - .10, -.2), (.12, y - .30, -.45), (.02, y - .38, -.8), (.15, y - .46, -1.1)], "mid", .014)
    CN = [c[0] for c in CH]; SD = [("wingl", 1), ("wingr", -1), ("farl", 1), ("farr", -1)]; W = lambda v, z=0, x=0: {b: dict(r=[("y", -g * v), ("z", g * z)], m=(g * x, 0, 0)) for b, g in SD}

    def fn(n, t):
        tr = lambda s: {"trail": dict(s=s)}; fl = lambda k, f=1: {**{b: dict(m=(.05 * k * wv(t, .10 * i + .1, f), .04 * k * wv(t, .10 * i, f), 0), r=[("z", .09 * k * wv(t, .10 * i, f))]) for i, b in enumerate(CN)}, **{b: dict(m=(0, .07 * k * wv(t, .2 * i, f), 0)) for i, (b, g) in enumerate(SD)}}
        if n == "Idle": return mix(fl(1), tr(.55), W(.04 * wv(t), .06 * wv(t, .2)), {"root": dict(m=(0, .05 * wv(t), 0), r=[("z", .04 * wv(t, .1))])})
        if n == "Walking": return mix(fl(1.4), tr(.85), W(.05 * wv(t), .08 * wv(t, .2)), {"root": dict(r=[("z", .09 * wv(t)), ("y", .06 * wv(t, .2))], m=(0, .03 * wv(t, 0, 2), 0))})
        if n == "Running": return mix(fl(.7, 1), tr(1.5), W(0, 0, -.12), {b: dict(m=(0, 0, -.07 * (i + 1))) for i, b in enumerate(CN)}, {"root": dict(r=[("x", .04), ("z", .03 * wv(t))])})
        if n == "Jump": k = ss(t * 1.4); return mix(tr(.4 + 1.0 * k), W(-.22 * k, 0, .16 * k), {b: dict(m=(0, 0, .13 * (i + 1) * k)) for i, b in enumerate(CN)}, {"ram": dict(m=(0, 0, -.35 * k)), "big": dict(m=(0, 0, -.60 * k)), "root": dict(r=[("x", -.10 * k)], m=(.012 * k * sin(24 * pi * t), .05 * k, -.45 * k))})       # 뒤로 당겨 겹쳐진다 = 시위를 당김
        if n == "Punch": a, d = aim(t); return mix(tr(1.4 * a + .8), W(-.22 * a, 0, .16 * a - .20 * d), {b: dict(m=(0, 0, .13 * (i + 1) * a - .08 * (i + 1) * d)) for i, b in enumerate(CN)}, {"ram": dict(m=(0, 0, -.35 * a + .40 * d)), "big": dict(m=(0, 0, -.60 * a + .45 * d)), "root": dict(r=[("x", -.10 * a + .05 * d)], m=(0, .05 * a, -.45 * a + .75 * d))})
        k = ss(t); f = lambda v, h=.55: -v * bounce(t, h, .08); return mix(tr(.03 + .5 * (1 - ss(t * 2))), {"trail": dict(m=(0, f(1.1), 0))}, {b: dict(m=((.15, .25, -.2, -.35, .4, -.2)[i] * k, f(1.15, .48 + .03 * i), .1 * k), r=[("y", (.3, .5, -.3, -.5, .5, -.8)[i] * k), ("z", (.1, .2, -.12, -.25, .2, .3)[i] * k)]) for i, b in enumerate(CN)}, {b: dict(m=(g * .25 * k, f(1.15, .52 + .04 * i), 0), r=[("y", g * .5 * k), ("z", g * -.14 * k)]) for i, (b, g) in enumerate(SD)}, {"mid": dict(m=(0, f(1.0), 0), r=[("z", .22 * k)]), "ram": dict(m=(.1 * k, f(1.1), .15 * k), r=[("y", -.2 * k)]), "big": dict(m=(0, f(1.05), 0), r=[("y", .12 * k)])})
    # 변신 = 흩어진 떼: 이어 붙였던 토막이 풀려 저마다 작은 화살표가 된다. 심을 품은 것이 가운데 앞에 서고 나머지가 부채꼴로 퍼져 여러 방향에서 달려든다
    HOME = {**{n: (0, 0, z) for n, _, z in CH}, "wingl": (.92, .06, -.62), "wingr": (-.92, .06, -.62), "farl": (1.85, .16, -1.75), "farr": (-1.85, .16, -1.75), "ram": (0, 0, .85), "big": (0, 0, 1.0), "mid": (0, 0, 0)}
    FLOCK = dict(mid=(0, .05, .45, 1), wingl=(1.75, -.20, .20, 1), wingr=(-1.70, .15, .05, 1), c1=(-.75, .75, -1.20, 1), s1=(-.75, .75, -1.68, 1), c2=(1.05, .95, -1.75, .85), s2=(1.05, .95, -2.12, .85), ram=(1.05, -.45, 1.15, .62), farl=(3.35, .30, -.95, 1), farr=(-3.30, .55, -.70, 1), c3=(2.35, 1.25, -2.35, 1), c4=(-2.35, 1.35, -2.25, 1.1), big=(-1.35, -.30, .95, .42)); FN = list(FLOCK); PAIR = {"s1": "c1", "s2": "c2"}

    def flock(k=lambda b: 1.0, out=1.0, back=0.0, turn=0.0, hop=0.0, dash=lambda b: 0.0):
        """out = 퍼진 정도, back = 뒤로 물러남, turn = 가운데 앞을 겨누는 정도, dash = 저마다 내지른 정도"""
        d = {}
        for b, (x, dy, z, w) in FLOCK.items():
            u = k(PAIR.get(b, b)); g = dash(PAIR.get(b, b)); X, Z = x * out * (1 - .80 * g), z - back * (1 + .12 * abs(x)) + g * (2.3 - .45 * z); yaw = -turn * .30 * x * out; lead = z - FLOCK[PAIR[b]][2] if b in PAIR else 0; X += lead * sin(yaw); T = A(X, dy * (1 - .45 * g), Z)
            d[b] = dict(r=[("y", (yaw + hop * TAU * (1 if x >= 0 else -1)) * u if b != "mid" else 0.0)], m=tuple((T - A(*HOME[b])) * u + A(0, .55 * sin(pi * u) * (hop > 0) * (b != "mid"), 0)), s=(1 - u) + u * w)
        d["trail"] = dict(m=tuple(A(*d["mid"]["m"])), s=.6)
        return d

    PHB = {b: (.382 * FN.index(PAIR.get(b, b))) % 1 for b in FN}; bob = lambda t, k, f=1: {b: dict(m=(.10 * k * wv(t, PHB[b] + .25, f), .12 * k * wv(t, PHB[b], f), .10 * k * wv(t, PHB[b] + .4, f)), r=[("z", .16 * k * wv(t, PHB[b] + .1, f))]) for b in FN}

    def alt(n, t):
        if n == "Shift": return mix(flock(lambda b: ss((t - .35 * PHB[b]) / .6), hop=.0), {b: dict(r=[("z", TAU * ss((t - .35 * PHB[b]) / .6) * (1 if FLOCK[b][0] >= 0 else -1))], m=(0, .5 * sin(pi * ss((t - .35 * PHB[b]) / .6)), 0)) for b in FN if b not in ("mid", *PAIR, *PAIR.values())}, {"mid": dict(s=1 + .22 * sin(pi * t))})      # 토막마다 빙글 돌며 튕겨 나간다
        if n == "Idle": return mix(flock(turn=.35), bob(t, 1), {"root": dict(m=(0, .04 * wv(t), 0))})
        if n == "Walking": return mix(flock(turn=.35), bob(t, 1.5), {"root": dict(r=[("z", .05 * wv(t))])})
        if n == "Running": return mix(flock(out=.82, turn=.15), bob(t, 1.1), {"trail": dict(s=2.2), "root": dict(r=[("x", .03)])})
        if n == "Jump": k = ss(t * 1.4); return mix(flock(out=1 + .22 * k, back=.55 * k, turn=.35 + .85 * k), {b: dict(m=(.012 * k * sin(24 * pi * t + 6 * PHB[b]), 0, 0)) for b in FN})                                             # 넓게 벌려 저마다 한 점을 겨눈다
        if n == "Punch": a, _ = aim(t); hit = lambda b: ss((t - .22 * PHB[b]) * 4.2) * (1 - ss((t - .22 * PHB[b]) * 2.1 - .95)); return mix(flock(out=1 + .22 * a, back=.55 * a, turn=.35 + .85 * (1 - ss(t * 1.6 - .55)), dash=hit), {"trail": dict(s=2.6)})       # 하나씩 어긋나게 꽂힌다
        k = ss(t); return mix(flock(turn=.35 * (1 - k)), {b: dict(m=(.25 * k * (1 if FLOCK[b][0] >= 0 else -1), -(1.20 + FLOCK[b][1]) * bounce(t, .46 + .16 * PHB[b], .08), 0), r=[("y", (PHB[b] - .5) * 1.8 * k), ("z", (PHB[b] - .4) * .5 * k)]) for b in FN}, {"trail": dict(m=(0, -1.1 * bounce(t, .5), 0), s=.06 + .9 * (1 - ss(t * 2)))})
    six(m, fn, (2.4, 1.1, .5), (.8, .5, 1.1), alt=alt, cycB=(2.8, 1.3, .7))


# ═════════ 5. 상자 — 간판 상자 탑 ═════════
def crate(m, w, c, s, ry=0.0, rz=0.0, k=0, hurt=1, face=4):
    """네모 간판 상자. 네 면에 글자판, 모서리에 네온, 깨진 귀퉁이에서 붉은 조각이 삐져나온다"""
    c = A(*c); X, Y, Z = (rot(rot(A(*v), "z", rz), "y", ry) for v in ((1, 0, 0), (0, 1, 0), (0, 0, 1))); hx, hy, hz = A(*s) / 2; f = lambda a, b, d: c + X * a * hx + Y * b * hy + Z * d * hz
    m.bar(f(0, -1, 0), f(0, 1, 0), hx * 2, hz * 2, "inner", w, up=Z, line=.012)
    for a, d in ((1, 1), (1, -1), (-1, 1), (-1, -1)): m.bar(f(a, -1.02, d), f(a, 1.02, d), .09 * hx * 2 + .02, .09 * hx * 2 + .02, "frame", w, up=Z, line=.007)
    for b in (1, -1):
        for a, d, e, g in ((-1, 1, 1, 1), (-1, -1, 1, -1), (1, -1, 1, 1), (-1, -1, -1, 1)): m.bar(f(a, b, d), f(e, b, g), .07 * hx * 2 + .02, .07 * hx * 2 + .02, "frame", w, up=Y, line=.007)
    for i, (n, u, hw, hn) in enumerate(((Z, X, hx, hz), (-Z, -X, hx, hz), (X, -Z, hz, hx), (-X, Z, hz, hx))[:face]):
        o = c + n * (hn + .010); a, b = hw * .80, hy * .78; cc = (k + i * 3) % 8
        if (k + i) % 4 == 3: m.grid(np.stack([o + u * v * a + Y * lin(-b, b, 5)[:, None] for v in lin(-1, 1, 5)], 1), "Main", w, out=c); continue                                  # 유리가 깨져 붉은 속이 드러난 면
        cols = max(1, round(a / b * 1.0)); [m.plate([(-a / cols * .94, -b), (a / cols * .94, -b), (a / cols * .94, b), (-a / cols * .94, b)], .012, "sign", w, o + u * a * (2 * j + 1 - cols) / cols, u, Y, uvbox=((cc + j) % 8 / 8 + .014, .03 + .12 * (k % 5), (cc + j) % 8 / 8 + .108, .03 + .12 * (k % 5) + .12 * max(1, round(2 * b / (2 * a / cols) * 1.2)))) for j in range(cols)]
    for a, d in ((1, 1), (-1, 1)): m.tube([f(a * 1.07, -.9, d * 1.07), f(a * 1.07, .9, d * 1.07)], .016 + hx * .02, w, "hot" if a > 0 else "tube", N=5, grad=.3)
    for i in range(hurt): a, b, d = ((1, 1, 1), (-1, 1, -1), (1, -1, -1), (-1, -1, 1))[(i + k) % 4]; [m.spike(f(a * .8, b * .8, d * .8), X * a * m.rng.uniform(.4, 1) + Y * b * m.rng.uniform(.4, 1.2) + Z * d * m.rng.uniform(.4, 1), hx * m.rng.uniform(.7, 1.1), .05 + hx * .10, w) for _ in range(3)]


def g_box():
    """떨어진 간판 상자 하나. 아무 간판 상자나 위아래로 쌓고 옆에 거느려 모난 탑이 된다. 느리고 단단하다"""
    y = 2.15; q = Seed("mob_g_box", y, [.62, .72, .82, .92, 1]); up = [(0, v, 0) for v in (-1.50, -.82, -.80, -.02, 0)]
    q.part("mid", "root", (0, y, 0), 1, [1, 1.02, 1.05, 1.1, 1.15], up)
    BX = [("b1", 2, (.10, .88, -.04), (.80, .66, .78), .35, .05, 1), ("b2", 2, (-.06, -.86, .02), (1.18, .60, 1.10), -.18, 0, 2), ("b3", 3, (-.14, 1.48, .04), (.62, .46, .60), -.4, -.07, 3), ("b4", 4, (.04, -1.60, 0), (1.70, .72, 1.55), .12, 0, 4), ("b5", 5, (.22, 2.10, 0), (1.05, .62, .95), .22, .06, 6)]
    for n, b, d, *_ in BX: q.part(n, "root", A(0, y, 0) + A(*d), b, None, up)
    SL = [("l", 3, (1.12, .15, .12), (.42, 1.30, .56), 0), ("r", 3, (-1.14, -.02, .10), (.42, 1.45, .56), 5), ("L", 5, (1.98, .75, -.02), (.60, 2.30, .80), 1), ("R", 5, (-2.02, .55, 0), (.60, 2.55, .80), 7)]
    for n, b, d, *_ in SL: q.part("s" + n, "root", A(0, y, 0) + A(*d), b, None, up)
    SH = [("l", 4, (.98, 1.42, -.10), (.70, .52, .66), 2), ("r", 4, (-1.00, 1.30, -.06), (.64, .48, .62), 5)]
    for n, b, d, *_ in SH: q.part("t" + n, "root", A(0, y, 0) + A(*d), b, None, up)
    q.part("top", "root", (.1, y + 2.38, 0), 5); q.part("cord", "root", (0, y - .3, -.5), 3, None, up)
    m = q.model(hz=4.6, z=.50, soft={"s": 3.0, "t": 3.0, "cord": 1.8, "top": 3.0}, sway=.30)
    crate(m, "mid", (0, y, 0), (.98, .98, .94), 0, 0, 0, hurt=2); m.sweep([(0, y, .40), (0, y, .56)], [(.33, .33), (.29, .29)], "toon", "mid", 8, (1, 0, 0), col="frame", flat=True, caps=True, line=.010); heart(m, "mid", (0, y, .60), .15); m.sweep([(0, y, -.40), (0, y, -.56)], [(.33, .33), (.29, .29)], "toon", "mid", 8, (1, 0, 0), col="frame", flat=True, caps=True, line=.010); heart(m, "mid", (0, y, -.60), .15); shards(m, "mid", (0, y, .50), 6, .26, .20, .05, (-.2, .4))
    for n, b, d, s, ry, rz, k in BX: crate(m, n, A(0, y, 0) + A(*d), s, ry, rz, k, hurt=2)
    for n, b, d, s, k in SL: g = 1 if d[0] > 0 else -1; c = A(0, y, 0) + A(*d); crate(m, "s" + n, c, s, g * -.12, g * .04, k, hurt=2); [m.spike(c + A(g * s[0] * .1, -s[1] * .5, z * s[2] * .3), (g * .1, -1, z * .3 + .15), s[1] * .26, s[0] * .20, "s" + n) for z in (1, 0, -1)]
    for n, b, d, s, k in SH: g = 1 if d[0] > 0 else -1; crate(m, "t" + n, A(0, y, 0) + A(*d), s, g * .3, g * -.10, k, hurt=2)
    o = A(*q.at("top")); [sign_blade(m, o + A(x, 0, z), (x * .35, 1, z * .3), (cos(a), 0, sin(a)), h, .36, i * 2 + 1, "top", th=.06, rows=4, start=i) for i, (x, z, a, h) in enumerate(((0, .05, .2, 1.35), (.36, -.12, -.5, 1.0), (-.36, -.10, .7, .84)))]
    cable(m, [(.2, y - .2, -.5), (.34, y - .55, -.75), (.22, y - 1.0, -.95), (.40, y - 1.35, -1.25)], "cord", .024); cable(m, [(-.25, y - .3, -.5), (-.42, y - .8, -.8), (-.30, y - 1.3, -.95)], "cord", .020)
    ST = ["b4", "b2", "mid", "b1", "b3", "b5", "top"]; HT = dict(b4=0, b2=1, mid=2, b1=3, b3=4, b5=5, top=6); SD = ["sl", "sr", "sL", "sR", "tl", "tr"]; G = dict(sl=1, sr=-1, sL=1, sR=-1, tl=1, tr=-1)

    def fn(n, t):
        hop = lambda k, ph=0: abs(sin(pi * (t - ph))) ** 1.5 * k
        if n == "Idle": return mix({b: dict(r=[("y", .05 * wv(t, .10 * HT[b])), ("z", .015 * wv(t, .1 * HT[b]))], m=(0, .012 * HT[b] * wv(t, .1), 0)) for b in ST}, {b: dict(m=(0, .07 * wv(t, .15 + .2 * i), 0), r=[("y", .06 * wv(t, .2 * i))]) for i, b in enumerate(SD)})
        if n in ("Walking", "Running"): h = .16 if n == "Walking" else .22; return mix({b: dict(m=(0, hop(h + .02 * HT[b], .035 * HT[b]), 0), r=[("z", .05 * wv(t, .04 * HT[b], .5) if False else .04 * wv(t, .04 * HT[b])), ("x", (.03 if n == "Walking" else .06) * HT[b] / 3)]) for b in ST}, {b: dict(m=(0, hop(h * 1.3, .12), 0), r=[("x", .16 * wv(t, .1) * G[b] + (.2 if n == "Running" else 0))]) for b in SD})      # 들썩들썩 뛰며 다가온다
        if n == "Jump": k = ss(t * 1.4); return mix({b: dict(m=(.008 * k * sin(24 * pi * t + HT[b]), .11 * HT[b] * k, 0), r=[("y", (-1) ** HT[b] * .22 * k)]) for b in ST}, {b: dict(m=(G[b] * .35 * k, .55 * k, -.10 * k), r=[("z", G[b] * .35 * k), ("x", -.3 * k)]) for b in SD})                                       # 쌓인 상자가 벌어지고 옆 상자를 치켜든다
        if n == "Punch": a, d = aim(t); return mix({b: dict(m=(0, .11 * HT[b] * a - .02 * HT[b] * d, .06 * HT[b] * d), r=[("y", (-1) ** HT[b] * .22 * a), ("x", .035 * HT[b] * d)]) for b in ST}, {b: dict(m=(G[b] * (.35 * a - .35 * d), .55 * a - .55 * d, -.10 * a + .85 * d), r=[("z", G[b] * .35 * a), ("x", -.3 * a + .9 * d)]) for b in SD})
        k = ss(t); H = dict(b4=0, b2=.25, mid=.55, b1=.95, b3=1.25, b5=1.6, top=2.0); return mix({b: dict(m=((-1) ** HT[b] * .20 * HT[b] * .5 * k, -H[b] * bounce(min(1, t * 1.1), .5 + .03 * HT[b], .05), .10 * HT[b] * .5 * k), r=[("z", (-1) ** HT[b] * .10 * HT[b] * .7 * k), ("y", .14 * HT[b] * k)]) for b in ST}, {b: dict(m=(G[b] * .3 * k, -(.6 if b[0] == "s" else 1.1) * bounce(t, .5, .05), 0), r=[("z", G[b] * -.45 * k)]) for b in SD})
    # 변신 = 벽: 심 상자를 문처럼 가운데 두고 나머지가 양옆에 내려선다. 4·5단계에 붙은 상자는 그 아래와 바깥을 받친다(단계마다 떠 있는 높이가 달라서)
    REST = {**{b[0]: b[2] for b in BX}, **{"s" + b[0]: b[2] for b in SL}, **{"t" + b[0]: b[2] for b in SH}, "top": (.1, 2.38, 0), "mid": (0, 0, 0)}
    WALL = dict(mid=(0, -.02, .06), b2=(0, -.88, .02), sl=(.80, -.36, .04), b1=(1.44, -.98, .02), sr=(-.80, -.24, .04), b3=(-1.36, -1.08, .02), b4=(0, -1.62, 0), tl=(1.26, -1.74, .02), tr=(-1.24, -1.76, .02), sL=(2.16, -.38, -.04), sR=(-2.06, -.22, -.04), b5=(3.02, -1.78, 0), top=(-2.88, -2.02, 0))
    LATE = dict(mid=0, top=0, b5=.05, tl=.10, tr=.13, b3=.12, b1=.17, sL=.22, sR=.25, sl=.27, sr=.30, b2=.33, b4=.35); WX = sorted(WALL, key=lambda b: WALL[b][0]); PH = {b: abs(WALL[b][0]) / 3.2 for b in WALL}

    def wall(k=lambda b: 1.0, gap=0.0, hop=0.0):
        d = {}
        for b, w in WALL.items(): u = k(b); q = A(*w) - A(*REST[b]); d[b] = dict(m=tuple(q * u + A(w[0] * gap, hop * sin(pi * u) * (.5 + .12 * abs(q[1])), hop * .9 * sin(pi * u) * (1 if w[0] > 0 else -.6))), r=[("y", (.5 if w[0] > 0 else -.5) * sin(pi * u) * (hop > 0)), ("z", 0.0)])
        return d

    def alt(n, t):
        if n == "Shift": return mix(wall(lambda b: ss((t - LATE[b]) / .55), hop=1.0), {"mid": dict(s=1 + .12 * sin(pi * t))})                                       # 위에서부터 차례로 뛰어내려 옆에 선다
        if n == "Idle": return mix(wall(), {b: dict(m=(0, .025 * wv(t, .5 * PH[b]), 0), r=[("y", .03 * wv(t, .4 * PH[b]))]) for b in WALL})
        if n in ("Walking", "Running"): h = .12 if n == "Walking" else .20; return mix(wall(), {b: dict(m=(0, h * abs(sin(pi * (t - .22 * PH[b]))) ** 1.5, .10 * wv(t, .22 * PH[b])), r=[("x", (.04 if n == "Walking" else .10))]) for b in WALL})       # 가운데부터 물결치듯 들썩이며 밀고 온다
        if n == "Jump": k = ss(t * 1.4); return mix(wall(gap=.10 * k), {b: dict(m=(.008 * k * sin(24 * pi * t + 5 * PH[b]), (.10 + .22 * PH[b]) * k, -.45 * k), r=[("x", -.16 * k)]) for b in WALL})                             # 몸을 젖혀 틈을 벌리고
        if n == "Punch": a, d = aim(t); return mix(wall(gap=.10 * a - .03 * d), {b: dict(m=(0, (.10 + .22 * PH[b]) * a, -.45 * a + (1.25 - .25 * PH[b]) * d), r=[("x", -.16 * a + .20 * d)]) for b in WALL})                     # 통째로 밀어붙인다
        k = ss(t); return mix(wall(gap=.14 * k), {b: dict(m=(0, -.10 * bounce(min(1, t * (1.1 - .1 * PH[b]))) * (b not in ("b4", "tl", "tr", "b5", "top")), (.45 if i % 2 else -.30) * k), r=[("y", (-1) ** i * (.35 + .25 * PH[b]) * k), ("z", (-1) ** i * .10 * k), ("x", .10 * k)]) for i, b in enumerate(WX)}, {"mid": dict(s=1 - .08 * k)})
    six(m, fn, (3.4, 1.2, .75), (.95, .75, 1.3), alt=alt, cycB=(3.0, 1.1, .7))


# ═════════ 6. 고리 — 굴러오는 바퀴 ═════════
def rim(m, w, c, R, r, ax="x", arc=(0, 1), n=30):
    """붉은 조각으로 된 굵은 테 + 바깥 네온. 끊긴 틈이 있다"""
    m.ring(c, R, r, w, "Main", ax=ax, N=n, n=10, arc=arc); m.ring(c, R + r * 1.02, r * .20 + .004, w, "hot", ax=ax, N=n + 8, n=5, arc=(arc[0] + .02, arc[1] - .03))
    for e in arc if arc[1] - arc[0] < .99 else ():
        a = TAU * e; d = {"x": A(0, sin(a), cos(a)), "y": A(sin(a), 0, cos(a)), "z": A(sin(a), cos(a), 0)}[ax]; m.ball(A(*c) + d * R, r * 1.15, w, "toon", 8, col="frame", line=.008)


def g_wheel():
    """깨진 네온 고리 하나가 저 혼자 구른다. 다른 고리를 겹쳐 두르다가 끝내 간판을 매단 커다란 바퀴가 된다"""
    y = 2.75; R5 = 2.15; q = Seed("mob_g_wheel", y, [.62, .72, .82, .92, 1]); up = [(0, v, 0) for v in (-2.02, -1.92, -1.30, -1.05, 0)]
    q.part("mid", "root", (0, y, 0), 1, [1, 1, 1.05, 1.1, 1.2], up); q.part("r1", "root", (0, y, 0), 1, None, up); q.part("r2", "root", (0, y, 0), 2, None, up); q.part("r3", "root", (0, y, 0), 3, None, up, fly=0); q.part("r4", "root", (0, y, 0), 4, None, up, fly=0); q.part("r5", "root", (0, y, 0), 5, None, up, fly=0)
    for i in range(6): a = TAU * i / 6; q.part(f"p{i}", "r3", (0, y + 1.12 * sin(a), 1.12 * cos(a)), 3, still=True)
    for i in range(9): a = TAU * (i + .5) / 9; q.part(f"k{i}", "r4", (0, y + 1.30 * sin(a), 1.30 * cos(a)), 4, still=True)
    for i in range(10): a = TAU * i / 10; q.part(f"g{i}", "r5", (0, y + R5 * sin(a), R5 * cos(a)), 5, still=True)
    m = q.model(hz=4.0, soft={"r2": 2.6}, sway=.35); c = A(0, y, 0); d_ = lambda a: A(0, sin(a), cos(a)); s_ = lambda a: A(0, cos(a), -sin(a))
    heart(m, "mid", c, .17, "x"); shards(m, "mid", c, 6, .20, .16, .05); m.bar(c - A(.30, 0, 0), c + A(.30, 0, 0), .09, .09, "steel", "mid", line=.007)
    rim(m, "r1", c, .56, .085, "x", (.10, .92))
    for a in (.9, 2.1, 3.6, 5.0): m.spike(c + d_(a) * .60, d_(a) + s_(a) * -.7, .30, .06, "r1")                                                                   # 구르는 반대쪽으로 눕는 가시
    for a in (1.2, 3.2, 5.3): m.bar(c + d_(a) * .22, c + d_(a) * .52, .045, .045, "steel", "r1", line=.006)
    rim(m, "r2", c, .76, .060, "y", (.05, .80)); m.ring(c, .82, .012, "r2", ax="z", N=36, n=5, arc=(.1, .88), grad=.5); [m.spike(c + A(sin(a), 0, cos(a)) * .78, (sin(a), .25, cos(a)), .30, .055, "r2") for a in (.2, 1.7, 3.0, 4.4)]
    rim(m, "r3", c, 1.08, .11, "x", (.04, .97), 40); [m.bar(c + d_(TAU * (i + .5) / 6) * .24, c + d_(TAU * (i + .5) / 6) * 1.02, .07, .10, "frame", "r3", up=(1, 0, 0), line=.008) for i in range(6)]; [m.tube([c + d_(TAU * (i + .5) / 6) * .3 + A(g * .06, 0, 0), c + d_(TAU * (i + .5) / 6) * .98 + A(g * .06, 0, 0)], .014, "r3", N=5, grad=.5) for i in range(6) for g in (1, -1)]
    for i in range(6): a = TAU * i / 6; o = c + d_(a) * 1.12; crate(m, f"G_p{i}", o, (.36, .34, .30), 0, 0, i, hurt=0, face=4) if i % 2 else sign_blade(m, o - d_(a) * .05, d_(a), s_(a), .46, .30, i, f"G_p{i}", th=.10, rows=2, start=i % 5)
    for g in (1, -1): cc = c + A(g * .36, 0, 0); rim(m, "r4", cc, .92, .065, "x", (.52, 1.40) if g > 0 else (.05, .90), 36); [m.bar(cc + d_(a) * .90, c + A(g * .06, 0, 0) + d_(a) * 1.04, .06, .06, "steel", "r4", line=.006) for a in (.4, 1.9, 3.5, 5.1)]
    for i in range(9): a = TAU * (i + .5) / 9; o = c + d_(a) * 1.16; m.spike(o, d_(a) - s_(a) * .75, .56, .12, f"G_k{i}"); m.bar(o - d_(a) * .06, o + d_(a) * .10, .16, .16, "frame", f"G_k{i}", up=(1, 0, 0), line=.008)
    for g in (1, -1): rim(m, "r5", c + A(g * .30, 0, 0), R5, .10, "x", (.03, .60) if g > 0 else (.36, 1.22), 48); m.ring(c + A(g * .30, 0, 0), R5 - .32, .020, "r5", ax="x", N=56, n=5, arc=(.1, .95), grad=.4)
    for i in range(10): a = TAU * i / 10; m.bar(c + d_(a) * 1.15, c + d_(a) * (R5 - .05), .085, .11, "frame", "r5", up=(1, 0, 0), line=.010); m.bar(c + d_(a) * R5 - A(.36, 0, 0), c + d_(a) * R5 + A(.36, 0, 0), .10, .10, "steel", "r5", line=.008); m.tube([c + d_(a) * 1.3 + A(.065, 0, 0), c + d_(a) * 2.0 + A(.065, 0, 0)], .018, "r5", "hot" if i % 2 else "tube", N=5, grad=.4)
    for i in range(10):
        a = TAU * i / 10; o = c + d_(a) * (R5 + .02); w = f"G_g{i}"
        if i % 2: crate(m, w, o, (.62, .46, .42), 0, 0, i, hurt=1, face=4)
        else: sign_blade(m, o, d_(a) - s_(a) * .25, A(1, 0, 0), .62, .50, i % 8, w, th=.08, rows=2, start=i % 6); m.spike(o, d_(a) - s_(a) * .9, .60, .10, w)

    def fn(n, t):
        roll = lambda k: {"r1": dict(r=[("x", TAU * t * k)]), "r3": dict(r=[("x", TAU * t * k)]), "r4": dict(r=[("x", TAU * t * k)]), "r5": dict(r=[("x", TAU * t * k)])}; gy = {"r2": dict(r=[("x", .22 * wv(t, .1)), ("y", -TAU * t)])}
        if n == "Idle": return mix({b: dict(r=[("x", a * wv(t, l))]) for b, a, l in (("r1", .40, 0), ("r3", .22, .1), ("r4", .22, .1), ("r5", .10, .15))}, gy, {"root": dict(r=[("z", .05 * wv(t, .2))], m=(0, .03 * wv(t), 0)), "mid": dict(s=1 + .06 * wv(t, 0, 2))})
        if n == "Walking": return mix(roll(1), gy, {"root": dict(r=[("z", .08 * wv(t)), ("y", .06 * wv(t, .2))])})
        if n == "Running": return mix(roll(1), gy, {"root": dict(r=[("z", .05 * wv(t))], m=(0, .05 * abs(sin(TAU * t)), 0))})
        if n == "Jump": k = ss(t * 1.3); return {**{b: dict(r=[("x", -(1.6 * k + .06 * k * sin(24 * pi * t)))]) for b in ("r1", "r3", "r4", "r5")}, "r2": dict(r=[("z", 1.1 * k)]), "mid": dict(s=1 + .3 * k), "root": dict(m=(0, .04 * k, -.40 * k), r=[("x", -.05 * k)])}                       # 뒤로 감았다가
        if n == "Punch": a, d = aim(t); return {**{b: dict(r=[("x", -1.6 * a + 3.0 * ss(t * 1.6))]) for b in ("r1", "r3", "r4", "r5")}, "r2": dict(r=[("z", 1.1 * a - .6 * d)]), "mid": dict(s=1 + .3 * a), "root": dict(m=(0, .04 * a + .22 * d, -.40 * a + .80 * d), r=[("x", -.05 * a + .10 * d)])}      # 풀리며 튀어나간다
        k = ss(t); w = 1 - k; return {**{b: dict(r=[("x", .8 * k)]) for b in ("r1", "r3", "r4", "r5")}, "r2": dict(r=[("z", .9 * k)], s=1 - .1 * k), "mid": dict(s=1 - .4 * k), "root": dict(r=[("z", 1.12 * bounce(t, .62, .06) + .10 * w * sin(9 * t))], m=(-.5 * k, -1.45 * bounce(t, .62, .04), 0))}                   # 비틀거리다 옆으로 눕는다
    # 변신 = 누운 톱날: 고리마다 옆으로 누워 낮게 깔리고, 매단 간판과 가시가 톱니가 되어 쉬지 않고 돈다. 심은 위에 솟아 보인다
    LOW = dict(mid=-.62, r1=-.80, r2=-.70, r3=-.95, r4=-1.08, r5=-1.62); LT = dict(mid=0, r1=0, r2=.05, r3=.10, r4=.16, r5=.24); RP = dict(r1=1.5, r3=1.0, r4=1.0, r5=1.0)

    def saw(k=lambda b: 1.0, spin=0.0, grow=1.0, lift=0.0):
        d = {b: dict(r=[("x", spin * RP.get(b, 0) if b != "r1" else spin), ("z", .5 * pi * k(b))], m=(0, (y_ + lift) * k(b), 0), s=(1 - k(b)) + k(b) * (grow if b in ("r3", "r4", "r5") else 1.15 if b == "mid" else 1)) for b, y_ in LOW.items() if b != "r2"}
        u = k("r2"); d["r2"] = dict(r=[("y", -spin)], m=(0, (LOW["r2"] + lift) * u, 0), s=1 - .38 * u); return d

    def alt(n, t):
        if n == "Shift": return mix(saw(lambda b: ss((t - LT[b]) / .56), TAU * ss(t)), {"root": dict(m=(0, .30 * sin(pi * t), 0), r=[("y", .4 * sin(pi * t))])})                                                             # 안쪽 고리부터 차례로 눕는다
        if n == "Idle": return mix(saw(spin=TAU * t), {"root": dict(m=(0, .02 * wv(t), 0), r=[("z", .03 * wv(t, .1)), ("x", .03 * wv(t, .35))])})
        if n in ("Walking", "Running"): g = 1 if n == "Walking" else 1.5; return mix(saw(spin=TAU * t), {"root": dict(r=[("x", .05 * g), ("z", .04 * g * wv(t))])})
        if n == "Jump": k = ss(t * 1.3); return mix(saw(spin=-(1.4 * k + .05 * k * sin(24 * pi * t)), grow=1 - .14 * k, lift=.18 * k), {"mid": dict(s=1 + .3 * k), "root": dict(m=(0, 0, -.35 * k), r=[("x", -.08 * k)])})                                 # 움츠리며 거꾸로 감았다가
        if n == "Punch": a, d = aim(t); return mix(saw(spin=-1.4 * a + 5.4 * ss(t * 1.4), grow=1 - .14 * a + .26 * d, lift=.18 * a), {"mid": dict(s=1 + .3 * a), "root": dict(m=(1.1 * sin(TAU * ss(t * 1.3)) * (t < .77), 0, -.35 * a + 1.0 * d), r=[("x", -.08 * a + .05 * d)])})      # 커지며 둘레를 크게 쓸어 낸다
        k = ss(t); return mix(saw(spin=1.2 * k * (2 - k)), {b: dict(m=(0, -(v) * bounce(t, .50 + .04 * i, .07), 0), r=[("x", (-1) ** i * .10 * k)]) for i, (b, v) in enumerate(dict(r5=1.0, r4=1.42, r3=1.50, r1=1.55, r2=1.55, mid=1.45).items())}, {"mid": dict(s=1 - .35 * k)})
    six(m, fn, (3.0, 1.6, .8), (.85, .65, 1.4), alt=alt, cycB=(2.6, 1.6, .9))


GROW = {"mob_g_letter": g_letter, "mob_g_lantern": g_lantern, "mob_g_lotus": g_lotus, "mob_g_arrow": g_arrow, "mob_g_box": g_box, "mob_g_wheel": g_wheel}
if __name__ == "__main__":
    for n in sys.argv[1:] or GROW: GROW[n]()
