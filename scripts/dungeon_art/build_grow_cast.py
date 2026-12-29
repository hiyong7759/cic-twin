"""처음 만든 적 여섯도 자라고 변신하게 한다 → preview/cast/mob_g_{glyph,chain,rush,pond,giant,dragon}.glb

존재 이유: 새 여섯(build_grow.py)만 자라면 거리에 '자라는 놈'과 '안 자라는 놈'이 섞여 규칙이 둘로 보인다. 적이면 모두 자라고 모두 변신한다
    (사용자 2026-12-29 「기존 것도 하고 성장도 싹 다 만들어」).
방식: 모양은 build_cast.py 의 것을 그대로 가져온다(같은 그림을 두 번 적지 않는다). 거기 적힌 m.tag(이름, 단계, 자리) 를 읽어 조각마다 자라는 뼈(G_…)를 끼우고,
    그 위에 4·5단계 조각을 더 붙인다. 원래 파일 mob_*.glb 는 그대로 남아 지금 게임은 달라지지 않는다. 원래 모습 = 3단계.
    뼈가 줄줄이 매달린 적(연등·폭주차·거인)은 뼈를 한 몸에 나란히 풀어 놓아야 조각을 아무 데나 다시 짤 수 있다 → flat() 이 원래 동작을 그대로 옮겨 준다.

사용: .venv/bin/python scripts/dungeon_art/build_grow_cast.py [이름 …]
"""
import sys
import numpy as np
import build_cast as C
from cast_kit import *
from build_cast import pi, sin, cos, lin, cable, sign_blade, mix, petal, swim, rotq
from build_grow import N, TAU, Seed, six, wv, swing, aim, heart, letter, shards, lamp, crate, rim

UP0 = [(0, 0, 0)] * N


def turn_of(q):
    """돌림(사원수) → 동작에 적는 (축, 각)"""
    v = rvec(q); a = float(np.linalg.norm(v)); return [(tuple(v / a), a)] if a > 1e-7 else []


class Grown(Model):
    """build_cast.py 의 함수가 만드는 모델을 가로채 자라는 뼈를 끼운다.
    wrap = {뼈: 붙는 단계·단계별 크기}, move = {뼈: 새 부모}, hubs = [(함께 도는 뼈, 부모, 자리)], up = 단계별 높이"""
    def __init__(self, name, scale, bones, wrap={}, move={}, hubs=(), up=UP0, one=False):
        self.one = one                                                   # 심을 새로 하나만 둔다: 원래 모양 속에 묻혀 안 보이던 심(등 속·손에 쥔 구슬·받침)은 붉은 불씨로 바꾼다
        r = bones[0]; q = self.seed = Seed(name, r[2][1], scale); q.B = [r]; q.part("body", "root", r[2], 1, None, up, still=True, fly=0); self.mark = None; self.acts = {}; self.live = False
        fix = lambda p: "G_body" if p == "root" else p; done = {"root"}; hubs = list(hubs)
        for n, p, pos in bones[1:]:
            for h in [h for h in hubs if fix(h[1]) in [b[0] for b in q.B]]: q.B.append((h[0], fix(h[1]), h[2])); hubs.remove(h)
            p = fix(move.get(n, p)); w = wrap.get(n); q.part(n, p, pos, **w) if w else q.B.append((n, p, pos))
        super().__init__(name, q.B); self.old = {n: p for n, p, _ in bones}

    def part(self, n, par, pos, b, was=None, **k):
        """4·5단계에 새로 붙는 조각. was = 평소 매달려 있던 곳(flat 이 쓴다)"""
        i = len(self.seed.B); r = self.seed.part(n, par, pos, b, **k)
        for a, p, x in self.seed.B[i:]: self.bn.append(a); self.par.append(self.bn.index(p)); self.bp = np.vstack([self.bp, x])
        self.old[n] = was or par; return r

    def _shard(self, mat, q, kind, idn, M):
        """몸 조각은 뼈 하나에만 붙인다. 두 뼈에 걸친 조각은 맞아서 부품이 떨어질 때 고무줄처럼 늘어난다"""
        one = np.zeros_like(M); one[:, int(M.mean(0).argmax())] = 1; super()._shard(mat, q, kind, idn, one)

    def _push(self, mat, *a): super()._push("hot" if mat == "core" and self.one else mat, *a)

    def core(self, par, c, r, up, post, ax="z"):
        """어느 쪽에서 봐도 보이게 몸 꼭대기에 올린 심 하나(up = 단계별로 더 올리는 높이, post = 받침대가 내려가는 길이).
        왜: 심은 어디를 때릴지 알려 주는 곳이라 가려지면 안 된다(사용자 2026-12-29 "저게 숨어버리면은 안 될 것 같은데")"""
        self.one = False; c = A(*c); w = self.part("heart", par, c, 1, p=up); heart(self, w, c, r, ax); self.tube([c - A(0, post, 0), c - A(0, r * .9, 0)], (.030, .045), w, "toon", N=6, n=2, col="steel", line=.005)

    def tag(self, n=None, b=1, at=None): self.mark = (n, b, at) if n else None

    def W(self, w, P, ring=None):
        def f(b):
            b = "G_body" if b == "root" else b
            if not self.mark: return b
            n = f"{self.mark[0]}_{b}"
            if "G_" + n not in self.bn: at = self.mark[2]; self.part(n, b, self.bp[self.bn.index(b)] if at is None else at, self.mark[1], still=True)
            return "G_" + n
        return super().W(f(w) if isinstance(w, str) else ([f(b) for b in w[0]], w[1]), P, ring)

    def pad(self):
        for d in self.prim.values(): d["M"] = [np.pad(M, ((0, 0), (0, len(self.bn) - M.shape[1]))) for M in d["M"]]

    def grow(self, bones, c, k):
        self.pad(); own = set(bones)
        for i, n in enumerate(self.bn):
            if self.par[i] >= 0 and self.bn[self.par[i]] in own: own.add(n)
        super().grow([n for n in self.bn if n in own], c, k)

    def anim(self, name, sec, fn, **k):
        if self.live: return super().anim(name, sec, fn, **k)
        self.acts[name] = fn                                             # 원래 동작은 받아 두었다가 새 조각의 움직임과 섞는다

    def at(self, n): return self.bp[self.bn.index(n)]

    def flat(self, d, names):
        """원래 매달린 순서대로 셈한 자세를, 몸에 나란히 달린 뼈의 자세로 옮긴다"""
        G = {}
        def g(n):
            if n not in G:
                if n == "root": G[n] = A(0, 0, 0, 1), self.at("root")
                else: p = self.old[n]; Q, T = g(p); v = d.get(n, {}); G[n] = qmul(Q, qlist(v.get("r"))), T + rotq(Q, self.at(n) - self.at(p) + A(*v.get("m", (0, 0, 0))))
            return G[n]
        out = {b: v for b, v in d.items() if b not in names}
        for n in names: Q, T = g(n); out[n] = dict(r=turn_of(Q), m=tuple(T - self.at(n)), s=d.get(n, {}).get("s", 1))
        return out


def born(fn, **spec):
    """build_cast.py 의 fn 을 돌리되 모델만 자라는 모델로 바꿔 끼운다"""
    keep = C.Model; C.Model = lambda name, bones: Grown(spec.pop("name"), spec.pop("scale"), bones, **spec)
    try: return fn()
    finally: C.Model = keep


def end(m, fn, cyc, hit, alt, cycB, **phys): m.pad(); m.live = True; m.phys = {**m.phys, **{k: v for k, v in phys.items() if k != "soft"}, "soft": {**m.phys.get("soft", {}), **phys.get("soft", {})}}; six(m, fn, cyc, hit, alt=alt, cycB=cycB)


def put(m, n, center, q, target, s=1.0, u=1.0):
    """조각 n 을 통째로 들어 center 가 target 에 오게 놓는다. u = 옮겨 간 정도"""
    h = m.at(n); return dict(r=[(a, v * u) for a, v in turn_of(q)], m=tuple((A(*target) - rotq(q, (A(*center) - h) * s) - h) * u), s=(1 - u) + u * s)


B_ = lambda b, s=None, **k: dict(b=b, s=s, **k)
yaw = lambda a: quat("y", a)


# ═════════ 1. 글자 떼 → 글자 병풍 ⇄ 바람개비 ═════════
def g_glyph():
    """획 하나로 떠다니다 짝을 만나 글자가 되고, 양옆으로 글자판을 이어 붙여 접었다 펴는 병풍이 된다"""
    m = born(C.glyph, name="mob_g_glyph", scale=[.80, .95, 1.10, 1.30, 1.55], wrap={"wl": B_(1, [1.25, 1.1, 1, 1, 1]), "wr": B_(2), "tail": B_(2)}, move={"wl": "hub", "wr": "hub"}, hubs=[("hub", "root", (0, .58, 0))])
    y = .58; TH = {"w": -.398, "p": .44, "q": -.44, "z": .44}; x, z = .47, -.167; PN = []
    for n, b, h, k in (("p", 3, .74, 1), ("q", 4, .90, 3), ("z", 5, 1.06, 4)):
        L = h * .625; d = A(cos(TH[n]), 0, sin(TH[n])); yc = y + (h - .62) * .42
        for g, e in ((1, "l"), (-1, "r")):
            o = A(g * x, y, z); D = d * (g, 1, 1); w = m.part(n + e, "hub", o, b, was={"p": "w", "q": "p", "z": "q"}[n] + e); PN.append(w); c = o + D * L * .5 + A(0, yc - y, 0); X = D * g
            letter(m, w, c, h, X, k + (g < 0), thick=1.15)
            for v in (.5, -.5): m.bar(c + A(0, h * v, 0) - X * L * .56, c + A(0, h * v, 0) + X * L * .56, .035, .045, "frame", w, line=.006)                      # 병풍 살
            m.tube([c + A(0, h * .54, 0) - X * L * .5, c + A(0, h * .54, 0) + X * L * .5], .011, w, "hot", N=5)
            for v in (.45, -.45): m.bar(o + A(0, yc - y + h * v * .8, 0) - D * .03, o + A(0, yc - y + h * v * .8, 0) + D * .05, .05, .05, "steel", w, line=.005)            # 경첩
            for i in range(3): u = (i + .5) / 3; m.spike(o + D * L * u + A(0, yc - y + h * .52, 0), D * .55 + A(0, 1, 0), h * .20, .035, w)
        x, z = x + d[0] * (L + .03), z + d[2] * (L + .03)
    o = A(0, y + .20, -.02); w = m.part("crest", "hub", o, 4, s=[0, 0, 0, .8, 1.15]); [sign_blade(m, o + A(v * .05, 0, -.03 * abs(v)), (v * .42, 1, -.1), (1, -v * .42, 0), h, .17, 2 + i, w, th=.035, rows=3, start=i) for i, (v, h) in enumerate(((0, .62), (1, .44), (-1, .44)))]
    w = m.part("mid", "hub", (0, y, .07), 1, s=[.8, .9, 1, 1.25, 1.55]); heart(m, w, (0, y, .07), .085); heart(m, w, (0, y, -.12), .085)          # 앞뒤로 하나씩: 글자가 가운데를 막아 뒤에서 안 보인다
    ALL = ["wl", "wr"] + PN; act = m.acts

    def fn(n, t):
        d = act[n](t); f = {"l": d["wl"]["r"], "r": d["wr"]["r"]}; k = {e: sum(a for ax, a in f[e] if ax == "y") * .80 for e in "lr"}
        if n == "Death": k = {"l": .55 * ss(t), "r": -.55 * ss(t)}                                                                              # 폭마다 엇갈려 구겨진다
        for i, (a, b) in enumerate(zip("pqz", "wpq")):
            for e in "lr": d[a + e] = dict(r=[("y", (-1) ** (i + 1) * 2 * k[e])])                                                                # 옆 폭과 거울처럼 접힌다
        return m.flat(d, ALL)
    # 변신 = 바람개비: 폭이 떨어져 나와 경첩을 축으로 둘러선다. 짝마다 마주 보게 놓아 몇 단계에서 바뀌어도 균형이 맞는다
    FAN = dict(wl=(45, .26), wr=(225, .26), pl=(135, .28), pr=(315, .28), ql=(0, .74), qr=(180, .74), zl=(90, .74), zr=(270, .74))

    def fan(k=lambda b: 1.0, spin=0.0, out=1.0, pitch=.5, tilt=-.75):
        d = {"hub": dict(r=[("z", spin), ("x", tilt * k("wl"))], m=(0, .74 * k("wl"), 0)), "mid": dict(m=(0, 0, .10 * k("wl")), s=1 + .35 * k("wl")), "crest": dict(s=1 - .45 * k("wl"))}; h = m.at("hub")
        for b, (a, r) in FAN.items(): g = 1 if b[1] == "l" else -1; a = np.radians(a); u = k(b); base = 0 if g > 0 else pi; q = (a - base + pi) % TAU - pi; r = r * out + .06 * (out - 1); d[b] = dict(r=[("y", g * TH[b[0]] * u), ("x", g * pitch * u), ("z", q * u)], m=tuple((h + A(cos(a) * r, sin(a) * r, 0) - m.at(b)) * u))
        d["tail"] = dict(r=[("x", .5 * k("wl"))], m=(0, .70 * k("wl"), -.05)); return d

    LT = dict(wl=0, wr=0, pl=.1, pr=.1, ql=.2, qr=.2, zl=.28, zr=.28)

    def alt(n, t):
        if n == "Shift": return mix(fan(lambda b: ss((t - LT[b]) / .6), TAU * ss(t)), {"root": dict(m=(0, .22 * sin(pi * t), 0))})
        if n == "Idle": return mix(fan(spin=TAU * t), {"root": dict(m=(0, .05 * wv(t), 0), r=[("y", .10 * wv(t, .2))])})
        if n in ("Walking", "Running"): g = 1 if n == "Walking" else 2; return mix(fan(spin=TAU * t, tilt=-.75 + .16 * g), {"root": dict(r=[("z", .07 * wv(t)), ("x", .05 * g)], m=(0, .04 * wv(t, .1), 0))})
        if n == "Jump": k = ss(t * 1.4); return mix(fan(spin=-1.5 * k, out=1 - .5 * k, pitch=.5 + .5 * k, tilt=-.75 - .35 * k), {"root": dict(m=(.008 * k * sin(26 * pi * t), .10 * k, -.28 * k))})          # 날을 모으며 거꾸로 감는다
        if n == "Punch": a, d = aim(t); return mix(fan(spin=-1.5 * a + 4.6 * ss(t * 1.25), out=1 - .5 * a + .35 * d, pitch=.5 + .5 * a - .3 * d, tilt=-.75 - .35 * a + .35 * d), {"root": dict(m=(0, .10 * a, -.28 * a + .55 * d))})      # 풀리며 날아든다
        k = ss(t); return mix(fan(spin=1.6 * k * (2 - k), out=1 + .12 * k, pitch=.5 * (1 - k), tilt=-.75 - .75 * k), {"root": dict(m=(0, -1.18 * bounce(t), 0), r=[("z", .10 * k)])})
    end(m, fn, (1.8, .8, .5), (.55, .5, .9), alt, (1.8, 1.0, .6), sway=.30)


# ═════════ 2. 떠도는 연등 → 등 사슬 ⇄ 도리깨 ═════════
def barrel(m, b, z, R, hw, k, y=1.0):
    """사슬에 새로 꿰인 등 한 칸(원래 등과 같은 모양)"""
    q = lin(-1, 1, 15); r = R * (1 - .52 * abs(q) ** 2.6); m.sweep(np.stack([0 * q, y + 0 * q, z + hw * q], 1), np.stack([r * 1.04, r], 1), "Main", b, 26, scale=(-9, 14), grad=.35); m.ball((0, y, z), R * .30, b, "core", 10)
    for s in (1, -1): c = z + s * hw; rr = R * .52; m.sweep([(0, y, c - s * .02), (0, y, c + s * .05)], [(rr, rr), (rr * .86, rr * .86)], "toon", b, 8, col="frame", flat=True, caps=True, line=.008); m.ring((0, y, c), rr * 1.05, .011, b, "hot" if s > 0 else "tube", ax="z", N=22, grad=1)
    for i in range(8): a = (i + .5) / 8 * TAU; w = q[2:-2:2]; rr = R * (1 - .52 * abs(w) ** 2.6) * 1.05; m.tube(np.stack([np.sin(a) * rr * 1.04, y + np.cos(a) * rr, z + hw * w], 1), .007, b, "toon", N=4, col="inner")
    sign_blade(m, (0, y + R * .94, z), (0, 1, -.42), (0, .42, 1), R * 1.05, R * .55, k, b, rows=2, start=k % 4, th=.035); o = A(0, y - R, z); m.ball(o - A(0, .07, 0), .035, b, "toon", 8, col="rust", line=.005)
    for j in range(4): a = j / 4 * TAU; m.tube([o + A(.02 * sin(a), -.09, .02 * cos(a)), o + A(.05 * sin(a), -.24, .05 * cos(a)), o + A(.03 * sin(a), -.40, .03 * cos(a) - .05)], (.010, .010, .004), b, n=3, N=4, grad=lin(.2, 1, 3))


def g_chain():
    """줄 끊긴 등 하나가 떠돌며 다른 등을 제 꼬리에 꿴다. 자랄수록 길어지고, 뒤에 달린 등일수록 굵다"""
    m = born(C.lantern, name="mob_g_chain", one=True, scale=[.80, .92, 1.05, 1.20, 1.38], wrap={"b1": B_(2), "b3": B_(3), "b4": B_(3), "frame": B_(3), "finl": B_(2), "finr": B_(2)}, move={b: "hub" for b in ("b0", "b1", "b2", "b3", "b4", "frame")}, hubs=[("hub", "root", (0, 1.0, .5))])
    y = 1.0; CZ = [("c0", 4, -1.50, .27, .20, 3), ("c1", 4, -2.10, .33, .24, 5), ("c2", 5, -2.82, .40, .29, 6), ("c3", 5, -3.62, .34, .26, 0)]; last = "b4"; pz = -.90
    for n, b, z, R, hw, k in CZ: m.part(n, "hub", (0, y, z + hw + .08), b, was=last); barrel(m, n, z, R, hw, k); m.tube([(0, y, z + hw), (.02, y - .03, (z + hw + pz) / 2), (0, y, pz)], .018, n, "toon", N=5, n=5, col="inner"); last = n; pz = z - hw
    for i, a in enumerate((.7, 2.3, 3.9, 5.5)): d = A(sin(a), cos(a), 0); m.spike((0, y, pz) + d * .10, d * .5 + A(0, 0, -1), .55, .06, "c3")
    o = A(0, y + .30, .5); w = m.part("eave", "root", o, 4, s=[0, 0, 0, .85, 1.1])                                                                 # 맨 앞 등이 쓴 부서진 처마
    for i in range(5): a = TAU * i / 5; d = A(sin(a), 0, cos(a)); s = A(cos(a), 0, -sin(a)); L = (.50, .38, .46, .34, .44)[i]; t = lin(0, 1, 5)[:, None]; m.grid(np.stack([o + d * (.05 + L * t) + A(0, .22, 0) * (1 - t) ** 1.8 + s * g * (.05 + .42 * L * t) for g in (-1, 0, 1)], 1), "Main", w, out=(0, y, .5)); m.tube(np.concatenate([o + d * (.05 + L * t) + A(0, .23, 0) * (1 - t) ** 1.8]), .013, w, "tube", N=5, grad=.4)
    for i in range(3): a = TAU * i / 3; sign_blade(m, o + A(sin(a) * .10, .16, cos(a) * .10), (sin(a) * .25, 1, cos(a) * .25), (cos(a), 0, -sin(a)), (.62, .5, .42)[i], .19, i * 2, w, th=.035, rows=3, start=i)
    m.core("hub", (0, y + .50, .5), .13, [(0, 0, 0), (0, .30, 0), (0, .30, 0), (0, .72, 0), (0, .80, 0)], .75)
    H = A(0, y, .5); TI = [("tie0", 3, 90, 1.15), ("tie1", 3, 270, 1.15), ("tie2", 4, 0, 1.2), ("tie3", 4, 180, 1.2), ("tie4", 5, 90, 2.55), ("tie5", 5, 270, 2.55)]                                       # 도리깨 줄: 평소에는 맨 앞 등 속에 접혀 있다
    for n, b, *_ in TI: m.part(n, "hub", H, b, fly=0); m.tube([H + A(0, .02 * sin(i * 2.1), v) for i, v in enumerate(lin(0, 1, 8))], .022, n, "toon", N=5, n=9, col="steel"); m.tube([H + A(0, .05, 0), H + A(0, .05, 1)], .010, n, "hot", N=4, n=2)
    CH = ["b0", "b1", "b2", "b3", "b4", "c0", "c1", "c2", "c3", "frame"]; act = m.acts; NEW = ["c0", "c1", "c2", "c3"]; fold = {n: dict(s=.02) for n, *_ in TI}

    def fn(n, t):
        d = act[n](t); k, f = dict(Idle=(.16, 1), Walking=(.24, 1), Running=(.22, 1), Punch=(.20, 1), Jump=(.12, 1), Death=(0, 1))[n]
        d = mix(d, fold, {b: dict(r=[("y", k * sin(TAU * (f * t - .75 - .14 * (i + 1)))), ("x", .4 * k * sin(TAU * (f * t - .75 - .14 * (i + 1)) + 1.5))]) for i, b in enumerate(NEW)})
        d["hub"] = dict(r=[("x", -.8 * sum(a for ax, a in d["root"].get("r", []) if ax == "x"))])                                              # 머리를 숙여도 긴 꼬리가 하늘로 들리지 않게
        if n == "Death": d = mix(d, {b: dict(r=[("y", -.30 * ss(t))]) for b in NEW})
        return m.flat(d, CH)
    # 변신 = 도리깨: 사슬이 끊어지며 등이 사방으로 뻗은 줄 끝에 매달려 돈다. 마주 보는 짝으로 놓는다
    ARM = dict(b1=(90, 1.30, -.18), b3=(270, 1.30, -.72), c0=(0, 1.32, -1.50), c1=(180, 1.32, -2.10), c2=(90, 2.62, -2.82), c3=(270, 2.62, -3.62)); ANG = {n: (a, L) for n, _, a, L in TI}

    def flail(k=lambda b: 1.0, spin=0.0, out=1.0, lift=0.0, sag=0.0):
        d = {"hub": dict(r=[("y", spin)])}
        for b, (a, r, z) in ARM.items(): a = np.radians(a); r *= out; q = yaw(a + (pi if b in ("b1", "b3") else 0)); d[b] = put(m, b, (0, y, z), q, H + A(sin(a) * r, lift * r - sag * r * r * .16, cos(a) * r), 1.12 if b == "b3" else 1, k(b))
        a = np.radians(270); d["b4"] = put(m, "b4", (0, y, -.98), yaw(a + pi), H + A(sin(a) * 1.62 * out, lift * 1.6 - sag * .42, 0), 1, k("b3")); u = k("b1"); d["b0"] = dict(m=(0, 0, .38 * u)); d["b2"] = dict(m=(0, 0, .96 * u)); d["frame"] = dict(m=(0, .30 * u, .53 * u), r=[("x", -.5 * pi * u)], s=1 + .1 * u)
        for n, (a, L) in ANG.items(): u = k("b1" if L < 1.18 else "c0" if L < 2 else "c2"); L = L * out - .15; g = lift - sag * .16 * L; d[n] = dict(s=A(1, 1, L) * u + .02 * (1 - u), r=[("x", -math.atan(g)), ("y", np.radians(a))])
        return d

    LT = dict(b1=0, b3=.06, c0=.14, c1=.20, c2=.28, c3=.33)

    def alt(n, t):
        if n == "Shift": return mix(flail(lambda b: ss((t - LT[b]) / .6), TAU * ss(t), lift=.35 * sin(pi * t)), {"root": dict(m=(0, .25 * sin(pi * t), 0))})
        if n == "Idle": return mix(flail(spin=TAU * t, sag=.30), {"root": dict(m=(0, .16 + .05 * wv(t), 0))})
        if n in ("Walking", "Running"): g = 1 if n == "Walking" else 2; return mix(flail(spin=TAU * t, sag=.28 - .10 * g, out=1 + .04 * g), {"root": dict(m=(0, .14, 0), r=[("x", .05 * g), ("z", .05 * wv(t))])})
        if n == "Jump": k = ss(t * 1.4); return mix(flail(spin=-1.2 * k, sag=.30 * (1 - k), out=1 - .30 * k, lift=.45 * k), {"root": dict(m=(.008 * k * sin(24 * pi * t), .12 + .15 * k, -.12 * k))})            # 줄을 감아 치켜들고
        if n == "Punch": a, d = aim(t); return mix(flail(spin=-1.2 * a + 4.4 * ss(t * 1.2), sag=.30 * (1 - a) * (1 - d), out=1 - .30 * a + .32 * d, lift=.45 * a - .12 * d), {"root": dict(m=(0, .12 + .15 * a - .1 * d, -.12 * a + .35 * d))})      # 크게 휘두른다
        k = ss(t); return mix(flail(spin=1.4 * k * (2 - k), sag=.30 * (1 - .6 * k)), {"root": dict(m=(0, .16 - .72 * bounce(t), 0), r=[("z", .08 * k)])})
    end(m, fn, (2.6, 1.3, .8), (.7, .6, 1.2), alt, (4.0, 2.4, 1.4), soft={"c": 3.0, "tie": 9.0}, sway=.30)


# ═════════ 3. 잔상 폭주차 → 광고 열차 ⇄ 나란히 달리는 잔상 ═════════
def g_rush():
    """껍데기만 남은 차체 하나. 바퀴 대신 분사통을 줍고, 간판 짐칸을 끌며 점점 긴 광고 열차가 된다"""
    bs = [f"b{i}" for i in range(4)]
    m = born(C.rush, name="mob_g_rush", scale=[.78, .92, 1.08, 1.25, 1.42], wrap={**{f"b{i}": B_((2, 3, 3, 3)[i]) for i in range(4)}, **{f"pod{n}{k}": B_(2) for n in "lr" for k in (0, 1)}, "trail": B_(1, [.4, .7, 1, 1, 1])}, move={b: "root" for b in bs}, up=[(0, -.22, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)])
    y = .74; m.sweep([(0, y + .15, -.02), (0, y + .20, -.02)], [(.17, .17), (.14, .14)], "toon", "root", 8, col="frame", flat=True, caps=True, line=.007); p = m.part("heart", "root", (0, y + .23, -.02), 1, s=[1, 1, 1, 1.1, 1.2], p=[(0, 0, 0)] + [(0, .11, 0)] * 4); heart(m, p, (0, y + .23, -.02), .115, "y")      # 심은 지붕 위(위에서 내려다보는 게임)
    m.part("t1", "root", (0, y, -1.62), 4, was="root"); m.part("t2", "root", (0, y, -3.02), 5, was="t1")
    for n, z, s, k in (("t1", -2.28, (.92, .74, 1.10), 2), ("t2", -3.74, (1.04, .90, 1.24), 5)):
        c = A(0, y + .10, z); crate(m, n, c, s, 0, 0, k, hurt=3); m.bar((0, y - .05, z + s[2] * .5), (0, y - .05, z + s[2] * .5 + .34), .09, .07, "steel", n, line=.007); cable(m, [(.2, y, z + s[2] * .5), (.26, y - .22, z + s[2] * .5 + .16), (.18, y - .05, z + s[2] * .5 + .34)], n, .013, False)
        for g in (1, -1):
            sign_blade(m, c + A(g * s[0] * .5, s[1] * .42, -s[2] * .25), (g * .22, 1, -.45), (0, .45, 1), .62, .26, k + g, n, rows=3, start=1, th=.04)
            for v in (.30, -.30): o = c + A(g * (s[0] * .5 + .10), -s[1] * .42, v * s[2]); m.sweep([o + A(0, 0, .16), o + A(0, 0, .10), o - A(0, 0, .10), o - A(0, 0, .16)], [(.05, .05), (.09, .09), (.10, .10), (.07, .07)], "toon", n, 10, col="jacket", caps=True, line=.008, flat=True); m.ring(o - A(0, 0, .165), .06, .013, n, "hot", "z", N=14); m.ring(o - A(0, .10, 0), .06, .010, n, N=14, grad=1)
    w = m.part("ram", "root", (0, y - .02, .95), 4)                                                                                               # 앞을 밀어붙이는 쐐기
    for g in (1, -1): m.plate([(0, 0), (g * .62, -.34), (g * .62, -.50), (0, -.20)][::g], .09, "toon", w, (0, y - .10, 1.42), (1, 0, 0), (0, 0, 1), col="frame", line=.009); m.tube([(0, y - .04, 1.40), (g * .60, y - .04, 1.06)], .016, w, "hot", N=5); m.bar((g * .24, y - .08, .95), (g * .24, y - .08, 1.2), .07, .06, "steel", w, line=.006); [m.spike((g * .62 * v, y - .08, 1.44 - .36 * v), (g * .3, .1, 1), .30, .05, w) for v in (.12, .45, .8)]
    w = m.part("mast", "root", (0, y + .25, -.42), 5); [sign_blade(m, (g * .20, y + .30, -.50), (g * .10, 1, -.62), (0, .62, 1), .86, .30, 1 + g, w, rows=4, start=2, th=.045) for g in (1, -1)]; m.bar((-.30, y + .92, -.90), (.30, y + .92, -.90), .06, .05, "steel", w, line=.007)
    CAR = bs + ["t1", "t2"]; act = m.acts; m.old.update(b0="root")

    def fn(n, t):
        d = act[n](t); k = dict(Idle=.05, Walking=.12, Running=.07, Punch=.16, Jump=.04, Death=0)[n]; d = mix(d, {"t1": dict(r=[("y", k * wv(t, .20))], m=(0, .03 * wv(t, .2), 0)), "t2": dict(r=[("y", k * 1.4 * wv(t, .36))], m=(0, .03 * wv(t, .35), 0))})
        if n == "Jump": q = ss(t * 1.4); d = mix(d, {"t1": dict(m=(0, 0, .26 * q)), "t2": dict(m=(0, 0, .22 * q))})                                       # 짐칸이 앞으로 다가붙는다
        if n == "Death": q = ss(t); d = mix(d, {"t1": dict(r=[("y", .55 * q), ("z", -.16 * q)]), "t2": dict(r=[("y", -.95 * q), ("z", .10 * q)])})              # 꺾여 멈춘다
        return m.flat(d, CAR)
    # 변신 = 나란히 달리는 잔상: 뒤에 끌리던 잔상이 옆으로 갈라져 한 줄로 선다. 비킬 곳이 줄어든다. 짐칸은 뒤에서 가로로 막는다
    ROW = dict(b0=(1.06, -.12, -.56), b1=(-1.06, -.12, -.84), b2=(2.06, -.36, -1.10), b3=(-2.06, -.36, -1.33)); PH = dict(b0=.1, b1=.6, b2=.35, b3=.85)

    def row(k=lambda b: 1.0, out=1.0, fwd=lambda b: 0.0):
        d = {}
        for b, (x, z, c) in ROW.items(): u = k(b); w = 1.0 if b in ("b0", "b1") else 1.18; d[b] = dict(m=tuple(A(x * out, .03 * (w > 1), z - m.at(b)[2] + (m.at(b)[2] - c) * 2.9 + fwd(b)) * u), s=(1 - u) + u * A(w, w, 2.9))
        for n, z, dy, T in (("t1", -2.28, 0, (0, y, -1.62)), ("t2", -3.74, .78, (0, y + .84, -1.72))): d[n] = put(m, n, (0, y, z), yaw(.5 * pi), T, 1, k(n))
        for n, g in (("l", 1), ("r", -1)):
            for i in (0, 1): d[f"pod{n}{i}"] = dict(r=[("z", -g * .35 * k("b0"))])
        return d

    LT = dict(b0=.05, b1=.12, b2=.20, b3=.27, t1=.10, t2=.25); shake = lambda t, k, f=1: {b: dict(m=(.05 * k * wv(t, PH[b], f), .04 * k * wv(t, PH[b] + .3, f), .08 * k * wv(t, PH[b] + .5, f)), r=[("z", .06 * k * wv(t, PH[b], f))]) for b in ROW}; tr = lambda s: {"trail": dict(s=s)}

    def alt(n, t):
        if n == "Shift": return mix(row(lambda b: ss((t - LT[b]) / .6)), tr(.6 + sin(pi * t)), {"t1": dict(m=(0, .5 * sin(pi * ss((t - .10) / .6)), 0)), "t2": dict(m=(0, .6 * sin(pi * ss((t - .25) / .6)), 0)), "root": dict(m=(0, .12 * sin(pi * t), -.15 * sin(pi * t)))})
        if n == "Idle": return mix(row(), shake(t, 1), tr(.5), {"root": dict(m=(0, .03 * wv(t), 0))})
        if n == "Walking": return mix(row(), shake(t, 1.4), tr(.8), {"root": dict(r=[("z", .05 * wv(t)), ("y", .05 * wv(t, .2))])})
        if n == "Running": return mix(row(out=.95), shake(t, .8), tr(1.4), {"root": dict(m=(0, -.08, 0))})
        if n == "Jump": k = ss(t * 1.3); return mix(row(out=1 + .16 * k, fwd=lambda b: -.35 * k), tr(.5 + .9 * k), {b: dict(m=(.012 * k * sin(26 * pi * t + 6 * PH[b]), 0, 0)) for b in ROW}, {"root": dict(r=[("x", -.10 * k)], m=(0, .03 * k, -.40 * k))})
        if n == "Punch": a, d = aim(t); return mix(row(out=1 + .16 * a - .10 * d, fwd=lambda b: -.35 * a + (1.1 - .5 * PH[b]) * d), tr(1.8), {"root": dict(r=[("x", -.10 * a + .04 * d)], m=(0, .03 * a - .08 * d, -.40 * a + 1.1 * d))})             # 다섯 대가 한꺼번에 들이받는다
        k = ss(t); return mix(row(out=1 + .08 * k), tr(.02 + .5 * (1 - ss(t * 2))), {b: dict(m=(0, -.12 * bounce(min(1, t * (1.1 - .15 * PH[b]))), -.2 * PH[b] * k), r=[("z", (PH[b] - .5) * .5 * k), ("y", (PH[b] - .5) * .9 * k)]) for b in ROW}, {"root": dict(m=(0, -.38 * bounce(t), 0), r=[("z", .05 * k)])})
    end(m, fn, (2.0, .9, .45), (.8, .5, 1.0), alt, (2.2, 1.1, .6), soft={"t": 3.2, "trail": 6.0})


# ═════════ 4. 전광 연꽃 → 전광 연못 ⇄ 흩어진 꽃잎 고리 ═════════
def g_pond():
    """투영기 위의 봉오리. 위로 솟는 연꽃(mob_g_lotus)과 달리 낮게 깔리며 옆으로 넓어진다. 끝내 작은 꽃을 거느린 연못이 된다"""
    y = .62; LY = {"i": (5, 1), "n": (8, 2), "o": (8, 3)}; wrap = {**{f"{k}{i}": B_(b, None if b > 1 else [1.25, 1.1, 1, 1, 1], fly=.35) for k, (c, b) in LY.items() for i in range(c)}, "orbit": B_(3)}
    m = born(C.lotus, name="mob_g_pond", scale=[.80, .95, 1.08, 1.25, 1.42], wrap=wrap, move={f"{k}{i}": "L" + k for k, (c, _) in LY.items() for i in range(c)}, hubs=[("L" + k, "bloom", (0, y + .10, 0)) for k in LY])
    NEW = (("w", 4, 10, .20, 1.02, .19, .10), ("z", 5, 12, .24, 1.62, .24, -.05)); c0 = A(0, y + .06, 0)
    for n, b, c, r, L, w, l in NEW:
        m.part("L" + n, "bloom", c0, b, fly=0)
        for i in range(c): a = TAU * (i + (.5 if n == "w" else .25)) / c; q = m.part(f"{n}{i}", "L" + n, (r * sin(a), c0[1] - (.05 if n == "z" else 0), r * cos(a)), b, fly=.5); petal(m, c0 - A(0, .05 * (n == "z"), 0), a, r, L, w, l, q, curl=.30, cup=.38, grad=(.75, 0), ribs=7, rows=11, cols=7); u = lin(.15, .92, 5); al = l - .30 * (u - .35); dr = r + L * u * cos(l); m.tube(np.stack([dr * sin(a), c0[1] - .05 * (n == "z") + L * u * sin(l) + .012 + .06 * L * u * (1 - u), dr * cos(a)], 1), (.013, .012, .010, .008, .004), q, N=4, grad=.5)
    m.part("orb2", "root", (0, y - .12, 0), 4, fly=0)
    for i in range(5):                                                   # 멀리 도는 전광판 연잎과 그 위의 작은 불
        a = TAU * i / 5; d = A(sin(a), 0, cos(a)); s = A(cos(a), 0, -sin(a)); o = d * 1.30 + A(0, y - .16, 0); tl = nrm(d * .25 + A(0, 1, 0)); Y = np.cross(s, tl); e = [(.24 * (.9 if j % 3 else .72) * sin(TAU * (j + .3) / 8), .24 * cos(TAU * (j + .3) / 8)) for j in range(8)]; m.plate(e, .035, "toon", "orb2", o, s, -Y, col="frame", line=.007); m.plate([(x * .8, v * .8) for x, v in e], .005, "sign", "orb2", o + tl * .021, s, -Y, uvbox=(.262, .1, .36, .35)); m.ball(o + tl * .09, .045, "orb2", "hot", 8); m.spike(o + d * .20, d + A(0, .2, 0), .22, .05, "orb2")
    m.part("orb3", "root", (0, y - .22, 0), 5, fly=0)
    for i in range(6):                                                   # 가장 바깥: 저마다 핀 작은 꽃
        a = TAU * (i + .5) / 6; o = A(sin(a) * 2.02, y - .26, cos(a) * 2.02); m.sweep([o - A(0, .10, 0), o, o + A(0, .06, 0)], [(.06, .06), (.13, .13), (.09, .09)], "toon", "orb3", 8, (1, 0, 0), col="frame", flat=True, caps=True, line=.007); m.ball(o + A(0, .16, 0), .06, "orb3", "core", 8); m.ring(o + A(0, .01, 0), .14, .011, "orb3", "hot", N=18, n=5)
        for j, (cn, L, l) in enumerate(((4, .28, 1.15), (6, .40, .48))): [petal(m, o + A(0, .05, 0), TAU * (v + .5 * j) / cn, .04, L, .09, l, "orb3", curl=.4, cup=.4, grad=(.8, .1), rows=7, cols=5) for v in range(cn)]
    PT = [(k, i, TAU * (i + dict(i=0, n=.5, o=0, w=.5, z=.25)[k]) / c) for k, c in (("i", 5), ("n", 8), ("o", 8), ("w", 10), ("z", 12)) for i in range(c)]; act = m.acts

    def fn(n, t):
        d = act[n](t); v = d["o0"]["r"][0][1]; v = dict(Idle=0, Walking=-.10, Running=-.30).get(n, v); rip = dict(Idle=.06, Walking=.08, Running=.08).get(n, 0)
        for k, i, a in PT:
            if k in "wz": d[f"{k}{i}"] = dict(r=[((cos(a), 0, -sin(a)), v * (.75 if v < 0 else .22) - rip * wv(t, a / TAU + .15))])
        if n in ("Idle", "Walking"): d["bloom"] = dict(r=[]); d.update({"L" + k: dict(r=[("y", g * .16 * wv(t, .1 * i))]) for i, (k, g) in enumerate(zip("inowz", (1, -1, 1, -1, 1)))})      # 층마다 꽃잎 수가 달라 한 방향으로 계속 돌리면 되풀이할 때 튄다 → 층끼리 엇갈려 흔들린다
        if n in ("Idle", "Walking", "Running"): d["orbit"] = dict(r=[("y", .55 * wv(t, .3))])
        fl = d.get("orbit", {}).get("m", (0, 0, 0)); loop = n in ("Idle", "Walking", "Running")
        d["orb2"] = dict(r=[("y", -TAU / 5 * t)] if loop else [], m=tuple(A(*fl) * .75)); d["orb3"] = dict(r=[("y", TAU / 6 * t)] if loop else [], m=tuple(A(*fl) * .45)); return d
    # 변신 = 흩어진 꽃잎 고리: 꽃잎이 떨어져 나가 심을 가운데 두고 겹겹의 칼날 고리로 돈다. 심이 드러나 약해진 대신 다가갈 틈이 없다
    RG = dict(i=(.42, .34, 1.02, .75), n=(.80, .22, .80, .50), o=(1.20, .06, .32, .30), w=(1.68, .00, .10, .22), z=(2.30, -.06, -.05, .16)); WAY = dict(i=1, n=-1, o=1, w=-1, z=1); LT = dict(i=.30, n=.22, o=.14, w=.08, z=0); LN = dict(i=.40, n=.50, o=.52, w=1.02, z=1.62)

    def ring(k=lambda b: 1.0, spin=0.0, out=1.0, tilt=0.0, lift=0.0):
        d = {}
        for b, i, a in PT: r, h, l, up = RG[b]; u = k(b); D = A(sin(a), 0, cos(a)); S = A(cos(a), 0, -sin(a)); d[f"{b}{i}"] = dict(r=[((cos(a), 0, -sin(a)), (l - up - tilt) * u), ("y", 1.25 * u)], m=tuple((D * (r * out - .1) + A(0, h + lift, 0) - S * LN[b] * .42) * u), s=1 + u * (.75 if b in "ino" else 0))
        for b, g in WAY.items(): d["L" + b] = dict(r=[("y", g * spin)])
        u = k("i"); d["core"] = dict(m=(0, (.20 + lift) * u, 0), s=1 + .55 * u); d["orbit"] = dict(r=[("y", -spin)], s=1 - .25 * u); return d

    def alt(n, t):
        if n == "Shift": return mix(ring(lambda b: ss((t - LT[b]) / .6), TAU * ss(t), out=1 + .20 * sin(pi * t), lift=.22 * sin(pi * t)), {"core": dict(s=1 + .4 * sin(pi * t))})
        if n == "Idle": return mix(ring(spin=TAU * t), {"root": dict(m=(0, .04 * wv(t), 0)), "core": dict(s=1 + .08 * wv(t, 0, 2))})
        if n in ("Walking", "Running"): g = 1 if n == "Walking" else 2; return mix(ring(spin=TAU * t, out=1 - .04 * g), {"root": dict(r=[("x", .06 * g), ("z", .04 * wv(t))], m=(0, .06 + .03 * wv(t), 0))})
        if n == "Jump": k = ss(t * 1.3); return mix(ring(spin=-1.1 * k, out=1 - .32 * k, tilt=.7 * k, lift=.20 * k), {"core": dict(s=1 + .5 * k), "root": dict(m=(.006 * k * sin(24 * pi * t), 0, 0))})                          # 고리를 조이고 날을 세운다
        if n == "Punch": a, d = aim(t); return mix(ring(spin=-1.1 * a + 3.6 * ss(t * 1.5), out=1 - .32 * a + .36 * d, tilt=.7 * a - .1 * d, lift=.20 * a), {"core": dict(s=1 + .5 * a - .25 * d)})                                       # 사방으로 터뜨린다
        k = ss(t); return mix(ring(spin=.9 * k * (2 - k), out=1 + .10 * k, lift=-.26 * bounce(t)), {"root": dict(r=[("z", .06 * k)], m=(0, -.06 * bounce(t), 0)), "core": dict(s=1 - .5 * k, m=(0, -.10 * k, 0))})
    end(m, fn, (3.0, 1.5, .95), (.85, .65, 1.1), alt, (4.2, 2.6, 1.6), soft={"w": 2.4, "z": 2.0})


# ═════════ 5. 투영 거인 → 간판 두른 거인 ⇄ 가시 성 ═════════
def g_giant():
    """투영기 위에 뜬 왕관 하나. 제 몸이 있던 자리를 거리의 조각으로 채워 몸통·팔·간판 어깨를 차례로 세운다"""
    P6 = [f"{p}{n}" for n in "lr" for p in ("arm", "fore", "hand")]
    m = born(C.giant, name="mob_g_giant", one=True, scale=[.80, .95, 1.10, 1.28, 1.48], wrap={"waist": B_(1, None, p=[(0, -1.42, 0), (0, -.52, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)]), **{"arm" + n: B_(3) for n in "lr"}, **{"fore" + n: B_(3) for n in "lr"}, **{"hand" + n: B_(3, [0, 0, 1, 1.12, 1.28]) for n in "lr"}, "ring2": B_(2, None, p=[(0, -.5, 0), (0, -.4, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)]), "ring3": B_(3), "shard": B_(3)}, move={p: "hub" for p in P6}, hubs=[("hub", "root", (0, 1.2, 0))])
    for g, n in ((1, "l"), (-1, "r")):                                   # 4단계: 어깨에 진 간판 탑
        o = A(g * .72, 2.36, -.10); w = m.part("tow" + n, "hub", o, 4, was="arm" + n); crate(m, w, o + A(g * .04, .16, 0), (.46, .40, .46), g * .3, g * -.12, 2 + g, hurt=2)
        for i, (x, h) in enumerate(((.10, 1.05), (-.12, .74))): sign_blade(m, o + A(g * x, .34, -.04 * i), (g * (.30 + .12 * i) * (1 if i == 0 else -.2), 1, -.12), (1, -g * .3, 0), h, .28, 1 + i * 2 + (g < 0), w, th=.05, rows=5, start=i)
        for v in (.4, -.5): m.spike(o + A(g * .24, .18, v * .5), (g, .35, v), .46, .10, w)
    o = A(0, 1.95, -.52); w = m.part("halo", "chest", o, 5)                  # 5단계: 등 뒤의 큰 광고 고리
    rim(m, w, o, 1.42, .075, "z", (.06, .94), 44); m.ring(o, 1.20, .016, w, ax="z", N=48, n=5, arc=(.1, .92), grad=.4); [m.bar(o + A(sin(a), cos(a), 0) * .32, o + A(sin(a), cos(a), 0) * 1.38, .06, .06, "frame", w, line=.008) for a in lin(.5, TAU - .5, 7)]
    for i in range(9): a = lin(.42, TAU - .42, 9)[i]; d = A(sin(a), cos(a), 0); s = A(cos(a), -sin(a), 0); (sign_blade(m, o + d * 1.44, d, s, .74 if i % 2 else .50, .30, i % 8, w, th=.055, rows=3, start=i % 4) if cos(a) > -.75 else m.spike(o + d * 1.44, d, .42, .09, w))
    w = m.part("step", "root", (0, .10, 0), 5, fly=.3); m.sweep([(0, .01, 0), (0, .09, 0), (0, .13, 0)], [(.98, .98), (.98, .98), (.86, .86)], "toon", w, 10, col="inner", flat=True, caps=True, line=.012); m.ring((0, .10, 0), 1.0, .022, w, "hot", N=44); [m.spike((sin(a) * .95, .08, cos(a) * .95), (sin(a), .30, cos(a)), .55, .11, w) for a in lin(0, TAU * 9 / 10, 10)]
    c = A(0, 2.50, .0); w = m.part("crown", "head", c, 4, s=[0, 0, 0, 1, 1.3]); [m.spike(c + A(sin(a) * .16, .06, cos(a) * .12), (sin(a) * .85, .95, cos(a) * .5 - .15), L, .075, w, tw=.8) for a, L in ((.9, .52), (-.9, .52), (1.7, .40), (-1.7, .40), (2.6, .36), (-2.6, .36))]
    m.core("head", (0, 3.05, .10), .14, [(0, 0, 0)] * 3 + [(0, .12, 0), (0, .30, .05)], .55)
    act = m.acts; FL = P6 + ["towl", "towr"]; fn = lambda n, t: m.flat(act[n](t), FL)
    # 변신 = 가시 성: 몸통이 투영기까지 내려앉고, 떨어져 나온 팔·손 조각이 둘레에 박혀 울타리가 되어 돈다
    CT = dict(arm=(.60, 2.05, 0), fore=(.79, 1.38, .14), hand=(.92, .78, .34), tow=(.78, 2.95, -.1)); RG = dict(handl=(30, 1.12, .80), armr=(90, 1.12, .62), forel=(150, 1.12, .72), handr=(210, 1.12, .80), arml=(270, 1.12, .62), forer=(330, 1.12, .72), towl=(60, 1.95, 1.02), towr=(240, 1.95, 1.02)); LT = dict(waist=0, arml=.05, armr=.09, forel=.14, forer=.18, handl=.23, handr=.27, towl=.10, towr=.16)

    def fort(k=lambda b: 1.0, spin=0.0, out=1.0, up=0.0, lean=0.0):
        d = {"hub": dict(r=[("y", spin)])}
        for b, (a, r, h) in RG.items():
            g = 1 if b[-1] == "l" else -1; c = A(*CT[b[:-1]]) * (g, 1, 1); a = np.radians(a); D = A(sin(a), 0, cos(a)); q = yaw(a - g * .5 * pi); q = qmul(quat((cos(a), 0, -sin(a)), lean + (pi if b[:4] == "hand" else 0)), q); d[b] = put(m, b, c, q, D * r * out + A(0, h + up, 0), 1.0 if b[:3] == "tow" else 1.4 if b[:4] != "hand" else 1.25, k(b))
        u = k("waist"); d["waist"] = dict(m=(0, -.98 * u, 0)); d["head"] = dict(s=1 + .30 * u); d["halo"] = dict(r=[("x", -1.15 * u)], m=(0, 1.05 * u, .28 * u), s=1 - .12 * u); d["ring1"] = dict(m=(0, -.30 * u, 0), s=1 + 1.2 * u, r=[("y", spin)]); d["ring2"] = dict(m=(0, -.62 * u, 0), s=1 + .35 * u, r=[("y", -spin)]); d["ring3"] = dict(m=(0, -.98 * u, 0), r=[("y", spin)]); return d

    def alt(n, t):
        if n == "Shift": return mix(fort(lambda b: ss((t - LT[b]) / .6), TAU * ss(t), out=1 + .22 * sin(pi * t), up=.35 * sin(pi * t)))
        if n == "Idle": return mix(fort(spin=TAU * t), {"waist": dict(m=(0, .035 * wv(t, 0, 2), 0)), "head": dict(r=[("y", .10 * wv(t, 0, 2))])})
        if n in ("Walking", "Running"): g = 1 if n == "Walking" else 2; return mix(fort(spin=TAU * t, lean=.10 * g), {"waist": dict(r=[("x", .06 * g)], m=(0, .03 * wv(t, 0, 2), 0)), "root": dict(m=(0, .03 * abs(sin(TAU * t)), 0))})
        if n == "Jump": k = ss(t * 1.3); return mix(fort(spin=-.8 * k, out=1 - .22 * k, up=.55 * k, lean=-.25 * k), {"waist": dict(m=(0, -.08 * k, 0)), "hub": dict(m=(.008 * k * sin(24 * pi * t), 0, 0)), "head": dict(s=1 + .2 * k)})                # 가시를 모두 뽑아 들었다가
        if n == "Punch": a, d = aim(t); return mix(fort(spin=-.8 * a + 1.3 * ss(t * 1.6), out=1 - .22 * a + .42 * d, up=.55 * a - .06 * d, lean=-.25 * a + .62 * d), {"waist": dict(m=(0, -.08 * a + .22 * d, 0)), "head": dict(s=1 + .2 * a)})      # 둘레에 내리꽂는다
        k = ss(t); return mix(fort(spin=.5 * k, lean=1.15 * bounce(t, .6, .06), up=-.36 * bounce(t, .6, .05), out=1 + .12 * k), {"waist": dict(m=(0, -.12 * k, 0), r=[("x", .30 * k)]), "head": dict(r=[("x", .4 * k)], s=1 - .3 * k)})
    end(m, fn, (4.0, 1.6, 1.0), (.95, .75, 1.3), alt, (7.0, 3.6, 2.4), soft={"hub": 6.0, "tow": 2.2})


# ═════════ 6. 간판 용 → 거리의 용 ⇄ 둘러싼 고리 ═════════
def g_dragon():
    """뿔도 간판도 없는 짧은 용. 거리의 세로 간판을 등에 꽂을 때마다 길어지고, 뿔·구슬·목걸이를 갖춘 거리의 주인이 된다"""
    up_, dn = [f"s{i}" for i in range(6, 13)], [f"s{i}" for i in range(4, 0, -1)]
    wrap = {**{b: B_(1, [.80, .90, 1, 1, 1], fly=0) for b in dn}, **{b: B_(1, [.93, .965, 1, 1, 1], fly=0) for b in up_}, "head": B_(1, [2.2, 1.38, 1.06, 1, 1.10], fly=0), **{"arm" + n: B_(2) for n in "lr"}, **{"wh" + n: B_(3) for n in "lr"}, "orb": B_(4, [0, 0, 0, 1, 1.35])}
    m = born(C.dragon, name="mob_g_dragon", one=True, scale=[.66, .78, .90, 1.02, 1.16], wrap=wrap, move={"s5": "hub", "s4": "hub"}, hubs=[("hub", "root", (0, .5, 0))])
    P, T, U, nb, ti = m.path; NR = len(P); at = lambda q: int(round(q * (NR - 1))); jt = lambda i: at(np.clip((i if i >= ti else i + 1) / nb, 0, 1))
    for j, (q, h, k) in enumerate(((.30, 1.75, 1), (.44, 2.05, 6), (.60, 2.15, 3), (.74, 1.85, 0))):                                            # 5단계: 등에 꽂은 큰 세로 간판
        i = at(q); b = f"s{min(nb - 1, int(q * nb))}"; d = nrm(U[i] - T[i] * .34); w = m.part(f"big{j}", b, P[i] + U[i] * .25, 5, still=True); sign_blade(m, P[i] + U[i] * .28, d, T[i] + d * .34, h, .50, k, w, th=.075, rows=6, start=j); [m.spike(P[i] + U[i] * .32 + T[i] * v, d + T[i] * v, .62, .10, w) for v in (.34, -.34)]
    hd = m.at("head"); w = m.part("diadem", "head", hd + A(0, .34, -.10), 5)                                                                       # 뿔 사이 간판 관
    for i, (x, h) in enumerate(((0, 1.05), (.24, .78), (-.24, .78), (.46, .52), (-.46, .52))): sign_blade(m, hd + A(x, .42 - .10 * abs(x), -.16), (x * .9, 1, -.30), (1, -x * .9, 0), h, .26, i, w, th=.05, rows=4, start=i % 3)
    m.core("head", hd + A(0, .75, -.05), .17, [(0, 0, 0)] * 4 + [(0, .30, .30)], .60)
    act = m.acts; SB = [f"s{i}" for i in range(nb)]

    # 변신 = 둘러싼 고리: 감았던 몸을 풀어 넓은 원으로 두르고, 머리만 가운데 뒤에서 솟아 내려다본다. 구슬은 원 한가운데에 놓인다
    def coil(end, r=2.5, sweep=1.88):
        """몸이 지나갈 길 → 뼈마다의 자세. 길이는 원래 몸과 같게 맞춘다"""
        full = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
        for _ in range(9):
            K = [(sin(a) * r, .42 + .25 * v ** 4, cos(a) * r) for v in lin(0, 1, 16) for a in (pi - sweep * pi * (1 - v),)] + [tuple(A(*e) * (r / 2.5, 1, r / 2.5)) for e in end]; X = curve(K, NR); L = np.linalg.norm(np.diff(X, axis=0), axis=1).sum(); r *= 1 + (full / L - 1) * 1.1
        s = lin(0, 1, NR); T2, _, _ = frames(X, (0, 0, 1)); ref = nrm(X * (1, 0, 1)) * .35 + A(0, 1, 0); ref = ref * (1 - np.clip((s - .70) / .12, 0, 1))[:, None] + A(0, .35, -1) * np.clip((s - .70) / .12, 0, 1)[:, None]; ref = np.stack([np.convolve(np.pad(ref[:, k], 9, "edge"), np.ones(19) / 19, "valid") for k in range(3)], 1); U2 = nrm(ref - T2 * (ref * T2).sum(1, keepdims=True))
        F = lambda t, u: np.stack([np.cross(u, t), u, t], 1); Q = {}; pos = {}
        for i, b in enumerate(SB): j = jt(i); M = F(T2[j], U2[j]) @ F(T[j], U[j]).T; Q[b] = quat_of(M); pos[b] = X[j]
        Q["head"] = quat("x", .30); pos["head"] = X[-1]; d = {}; W = {"hub": (A(0, 0, 0, 1), m.at("hub"))}
        for b in ["s5"] + SB[6:] + SB[4::-1] + ["head"]:
            p = m.bn[over(m, m.bn.index(b))]; Qp, Tp = W[p]; inv = A(-Qp[0], -Qp[1], -Qp[2], Qp[3]); W[b] = Q[b], pos[b]; d[b] = (rvec(qmul(inv, Q[b])), rotq(inv, pos[b] - Tp) - (m.at(b) - m.at(p)))
        p = m.bn[over(m, m.bn.index("arml"))]; chain = ["arml", "forel", "handl"]; Qw, Tw = W[p]; prev = p; hold = quat("x", -.45); inv = A(-Qw[0], -Qw[1], -Qw[2], Qw[3]); d["arml"] = d["armr"] = (rvec(qmul(inv, hold)), A(0, 0, 0))      # 앞발은 목이 어떻게 굽든 앞으로 들고 있다
        for b in chain: Tw = Tw + rotq(Qw, m.at(b) - m.at(prev)); prev = b; Qw = hold                                                                      # 구슬은 앞발에 매였으므로, 원 가운데로 가도록 거꾸로 셈한다
        inv = A(-Qw[0], -Qw[1], -Qw[2], Qw[3]); d["orb"] = (rvec(inv), rotq(inv, A(0, 1.15, .25) - Tw) - (m.at("orb") - m.at("handl"))); return d

    CO = dict(rest=coil([(-1.45, 1.05, -2.05), (-.95, 1.75, -1.35), (-.35, 2.55, -.75), (0, 3.05, 0), (0, 3.10, .62)]), rear=coil([(-1.45, 1.15, -2.25), (-1.0, 2.1, -1.75), (-.4, 3.2, -1.25), (0, 3.95, -.75), (0, 4.15, -.10)]), bite=coil([(-1.35, 1.10, -1.85), (-.7, 1.95, -.9), (-.15, 2.35, .35), (0, 2.35, 1.45), (0, 1.95, 2.2)]), dead=coil([(-1.6, .55, -1.9), (-1.35, .55, -1.0), (-.7, .50, -.2), (-.1, .72, .4), (.35, .80, 1.0)]))

    def ringed(w, k=lambda i: 1.0, spin=0.0):
        """w = {자세 이름: 섞는 비율}"""
        d = {"hub": dict(r=[("y", spin)])}
        for j, b in enumerate(["s5"] + SB[6:] + ["head"] + SB[4::-1] + ["orb", "arml", "armr"]): u = k(min(1.0, j / 16)); v = sum(CO[n][b][0] * q for n, q in w.items()) * u; x = sum(CO[n][b][1] * q for n, q in w.items()) * u; a = float(np.linalg.norm(v)); d[b] = dict(r=[(tuple(v / a), a)] if a > 1e-7 else [], m=tuple(x))
        d["orb"]["s"] = 1 + .9 * k(1); return d

    jaw = lambda a: {"jaw": dict(r=[("x", a)])}; whisk = lambda t: {"wh" + n: dict(r=[("z", g * .16 * wv(t)), ("y", g * .12 * wv(t, .25))]) for g, n in ((1, "l"), (-1, "r"))}; sway = lambda t, k: {f"s{j}": dict(r=[("y", .035 * k * wv(t, .11 * j))]) for j in range(6, 15)}; spinorb = lambda t: {"orbr": dict(r=[("y", TAU * t)])}

    def alt(n, t):
        if n == "Shift": return mix(ringed({"rest": 1 - .6 * sin(pi * t), "rear": .6 * sin(pi * t)}, lambda q: ss((t - .22 * q) / .74)), jaw(.55 * sin(pi * t)), {"hub": dict(m=(0, .35 * sin(pi * t), 0))})
        if n == "Idle": return mix(ringed({"rest": 1}), sway(t, 1), whisk(t), jaw(.16 + .08 * wv(t)), spinorb(t), {"hub": dict(r=[("y", .05 * wv(t))])})
        if n in ("Walking", "Running"): g = 1 if n == "Walking" else 1.7; return mix(ringed({"rest": 1 - .18 * g, "bite": .18 * g}), sway(t, 1.2 * g), whisk(t), jaw(.2 * g), spinorb(t), {"hub": dict(r=[("y", .10 * g * wv(t))], m=(0, .06 * wv(t, 0, 2), 0))})
        if n == "Jump": k = ss(t * 1.4); return mix(ringed({"rest": 1 - k, "rear": k}, spin=.35 * k), jaw(.16 + .55 * k), {"orb": dict(s=1 + .5 * k), "hub": dict(m=(.012 * k * sin(24 * pi * t), 0, 0))})                                                  # 목을 곧추세우고
        if n == "Punch": a, d = aim(t); r = max(0.0, 1 - a - d); return mix(ringed({"rest": r, "rear": a, "bite": d}, spin=.35 * a - .75 * d), jaw(.16 + .55 * a + .55 * d), {"orb": dict(s=1 + .5 * a)})                                      # 고리째 돌며 내리꽂는다
        k = bounce(t, .62, .05); return mix(ringed({"rest": 1 - k, "dead": k}, spin=-.15 * ss(t)), jaw(.16 + .3 * ss(t)), {"orb": dict(s=1 - .45 * ss(t))})
    end(m, lambda n, t: act[n](t), (4.0, 2.0, 1.2), (1.2, .9, 1.8), alt, (4.6, 2.4, 1.5), soft={"s": 5.0, "head": 5.0})


def quat_of(M):
    """돌림 행렬 → 사원수"""
    w = math.sqrt(max(0.0, 1 + M[0, 0] + M[1, 1] + M[2, 2])) / 2
    if w > 1e-3: return A((M[2, 1] - M[1, 2]) / (4 * w), (M[0, 2] - M[2, 0]) / (4 * w), (M[1, 0] - M[0, 1]) / (4 * w), w)
    i = int(np.argmax(np.diag(M))); j, k = (i + 1) % 3, (i + 2) % 3; r = math.sqrt(max(1e-12, 1 + M[i, i] - M[j, j] - M[k, k])); q = np.zeros(4); q[i] = r / 2; q[j] = (M[j, i] + M[i, j]) / (2 * r); q[k] = (M[k, i] + M[i, k]) / (2 * r); q[3] = (M[k, j] - M[j, k]) / (2 * r); return q


GROW = {"mob_g_glyph": g_glyph, "mob_g_chain": g_chain, "mob_g_rush": g_rush, "mob_g_pond": g_pond, "mob_g_giant": g_giant, "mob_g_dragon": g_dragon}
if __name__ == "__main__":
    for n in sys.argv[1:] or GROW: print(n); GROW[n]()
