"""체형이 저마다 다른 동네 사람 여섯을 만든다 → preview/cast/npc_*.glb

존재 이유: 처음 만든 셋(미로·하랑·비토)은 옷은 달라도 키와 체격이 비슷해 멀리서 보면 같은 사람 같았다(사용자 2026-12-24 "동네 사람이랑 몸을 좀더 다양하게 만들어줘").
    그래서 여기서는 옷보다 몸을 먼저 정한다: 아이·몸집 큰 사람·허리 굽은 노인·거인·키다리·앉아서 다니는 사람. 까맣게 칠한 그림자만 봐도 누구인지 알 수 있어야 한다.
색·재질·서 있는 동작은 셋과 같은 것을 쓴다(동네 사람 = 주황, 노랑 없음, 눈코입 없는 얼굴). 도구는 cast_kit.py, 사람 몸 도구는 build_cast.py 에 있다.

사용: .venv/bin/python scripts/dungeon_art/build_folk.py [이름 …]
"""
from build_cast import *


# ═════════ 몸: 키·너비·굽은 정도를 숫자로 받는다 ═════════
def frame(hip, waist, chest, neck, chin, hw=.09, knee=None, z=(0, 0, 0, .01), arms=None, legs=True):
    """뼈대. z = 허리·가슴·목·머리가 앞으로 나온 만큼(굽은 등), arms = {l|r: (어깨, 팔꿈치, 손목)}"""
    k = knee or hip * .55; b = [("root", None, (0, hip, 0)), ("spine", "root", (0, waist, z[0])), ("chest", "spine", (0, chest, z[1])), ("neck", "chest", (0, neck, z[2])), ("head", "neck", (0, chin, z[3]))]
    if legs:
        for n, g in (("l", 1), ("r", -1)): b += [("leg" + n, "root", (g * hw, hip - .02, 0)), ("shin" + n, "leg" + n, (g * hw * 1.1, k, .01))]
    for n, (s, e, w) in (arms or {}).items(): b += [("arm" + n, "chest", s), ("fore" + n, "arm" + n, e), ("hand" + n, "fore" + n, w)]
    return b


def trunk(m, rows, col, w, N=26, pw=2.3, line=.007, n=18, **k):
    """몸통·옷 한 겹. rows = [(높이, 앞으로 나온 만큼, 반폭, 뒤 두께, 앞 두께)…]"""
    R = np.array(rows, float); s = np.append(0, np.cumsum(np.linalg.norm(np.diff(R[:, :2], axis=0), axis=1))); s /= s[-1]; q = lin(0, 1, n); T = lerp_tab(np.c_[s, R], q)
    m.sweep(np.stack([0 * q, T[:, 0], T[:, 1]], 1), T[:, 2:], "toon", (w, q) if isinstance(w, list) else w, N, pw=pw, col=col, line=line, caps=True, **k)


def wrap(rows, ys, half, gap=.014, pw=2.3, cols=17):
    """trunk 와 같은 표를 읽어 그 바로 바깥에 두르는 천의 점판(앞치마). half = 앞에서 옆으로 도는 각도(줄마다)"""
    R = np.array(rows, float); T = lerp_tab(R, np.clip(ys, R[0, 0], R[-1, 0])); f = lambda v: np.sign(v) * abs(v) ** (2 / pw)
    return np.array([[((t[1] + gap) * f(sin(a)), y, t[0] + ((t[3] if cos(a) > 0 else t[2]) + gap) * f(cos(a))) for a in lin(-h, h, cols)] for y, t, h in zip(ys, T, half)])


def face(m, y, z=.01, k=1.0, col="skin", neck=None):
    """눈코입 없는 매끈한 얼굴. y = 턱 높이. neck = 목이 시작하는 자리"""
    q = lin(0, 1, 20); v = lerp_tab([(0, .012, .02, .03), (.10, .040, .055, .062), (.25, .066, .088, .088), (.45, .080, .104, .096), (.68, .083, .108, .094), (.88, .062, .080, .066), (1, .012, .015, .012)], q) * k
    m.sweep(np.stack([0 * q, y + .255 * k * q, z + .012 * (1 - q)], 1), v, "toon", "head", 24, col=col, line=.006, caps=True); a = neck or (0, y - .09 * k, z - .025); m.sweep([a, (0, y + .05 * k, z - .012)], [(.050 * k, .050 * k), (.045 * k, .045 * k)], "toon", "neck", 14, col=col, line=.005)


def shoes(m, x, col, sole, k=1.0, top=.30, kw=1.0, cuff=True):
    for n, g in (("l", 1), ("r", -1)):
        X = g * x; b = "shin" + n; w = kw; f = lambda P: [(X + (px * g) * k, py * k, pz * k) for px, py, pz in P]; r = lambda R: [(a * k * w, b_ * k) for a, b_ in R]
        m.sweep(f([(0, top, -.012), (0, .16, -.012), (0, .07, -.005)]), r([(.066, .068), (.060, .066), (.060, .075)]), "toon", b, 14, col=col, line=.007, caps=True); m.sweep(f([(0, .075, -.085), (0, .085, 0), (.004, .070, .09), (.006, .055, .17)]), r([(.050, .045), (.058, .055), (.060, .045), (.045, .028)]), "toon", b, 14, pw=2.6, col=col, line=.007, caps=True)
        m.sweep(f([(0, .02, -.10), (0, .02, .05), (.006, .022, .172)]), r([(.056, .022), (.064, .022), (.046, .020)]), "toon", b, 14, pw=3, col=sole, line=.007, caps=True); m.ring((X, top * .95 * k, -.012 * k), .071 * k * w, .010 * k, b, "toon", N=18, col="grey") if cuff else None


def leg(m, hw, hip, knee, r, col, ank=.16, pw=2.3):
    """바짓가랑이. r = (허벅지, 무릎, 발목) 반폭"""
    for n, g in (("l", 1), ("r", -1)): limb(m, [(g * hw, hip + .02, 0), (g * hw * 1.1, knee, .012), (g * hw * 1.08, ank, -.01)], [(0, r[0], r[0] * 1.08), (.28, r[0] * .98, r[0] * 1.05), (.52, r[1], r[1] * 1.08), (1, r[2], r[2])], col, ["leg" + n, "leg" + n, "shin" + n, "shin" + n], pw=pw)


def sleeve(m, arms, r, up, low, low_n=None):
    """팔: 어깨~팔꿈치 up 색, 팔꿈치~손목 low 색. r = (어깨, 팔꿈치, 손목)"""
    for n, (s, e, w) in arms.items(): m.ball(s, (r[0] * .98, r[0], r[0] * 1.03), "arm" + n, "toon", 14, col=up, line=.006); limb(m, [s, e], [(0, r[0] * .93, r[0] * .98), (.35, r[0] * 1.04, r[0] * 1.08), (1, r[1] * 1.05, r[1] * 1.05)], up, "arm" + n); limb(m, [e, w], [(0, r[1], r[1]), (.35, r[1] * 1.04, r[1]), (1, r[2], r[2] * .95)], low, "fore" + n); m.ball(e, r[1] * 1.03, "fore" + n, "toon", 12, col=low, line=.005)


def skirt(m, rows, col, w, k=9, trim="cream", hem="hem", inner=True, zc=None):
    """주름진 치마·자락. rows = [(높이, 반폭, 앞뒤, 주름, 앞으로)…] 아래에서 위로"""
    ph = lin(0, 2 * pi, 57)[:-1]; G = np.array([[((r + f * cos(k * p)) * sin(p), y - .010 * cos(k * p) * (i == 0), zc_ + (z + f * cos(k * p)) * cos(p)) for p in ph] for i, (y, r, z, f, zc_) in enumerate(rows)]); C = G.mean(1, keepdims=True); m.grid(G, "toon", (w, lin(0, 1, len(rows))), True, col=col, line=.008)
    if trim: m.grid((G[:2] - C[:2]) * 1.014 + C[:2] - [0, .004, 0], "toon", hem, True, col=trim)
    if inner: m.grid((G[:2] - C[:2]) * .93 + C[:2], "toon", hem, True, col="inner", tone=0)
    m.tube(np.vstack([G[0], G[:1, 0]]) + [0, .012, 0], .0065, hem, N=5, caps=False, grad=1); return G


def cords(m, pts, w, r=.006, col="inner", n=8): m.tube(pts, r, w, "toon", N=5, n=n, col=col, line=.003)


def band(m, c, d, R, r, w, **k):
    """팔다리에 두른 빛 띠. d = 팔이 뻗은 방향"""
    d = nrm(A(*d)); u = nrm(np.cross(d, A(0, 0, 1))); v = np.cross(d, u); m.tube([A(*c) + R * (u * sin(t) + v * cos(t)) for t in lin(0, 2 * pi, 25)], r, w, N=5, caps=False, **k)


def lamp(m, c, r, w, h=1.15):
    """종이등: 빛나는 배 + 위아래 테"""
    c = A(*c); q = lin(-1, 1, 9); m.sweep(np.stack([0 * q, q * r * h, 0 * q], 1) + c, np.stack([r * np.sqrt(np.clip(1 - (q * .86) ** 2, 0, 1))] * 2, 1), "hot", w, 14, caps=True)
    for s in (-1, 1): m.ring(c + A(0, s * r * h, 0), r * .52, r * .13, w, "toon", N=16, col="frame", line=.004)
    for i in range(6): a = i / 6 * 2 * pi; m.tube([c + A(sin(a) * r * 1.02 * math.sqrt(max(0, 1 - (u * .86) ** 2)), u * r * h, cos(a) * r * 1.02 * math.sqrt(max(0, 1 - (u * .86) ** 2))) for u in lin(-1, 1, 7)], .0035, w, "toon", N=4, col="frame")


def talk(m, body, ex, fn): m.anim("Talk", 8.0, lambda t: mix(body(t), ex(t * 2 % 1 if t < 1 else 1), fn(t)))


# ── 꼬마 배달부 토리: 키 1.15 m. 제 몸보다 큰 상자 탑을 지고 다닌다 ──
def tori():
    arms = {"l": ((.125, .775, -.01), (.225, .625, .02), (.105, .690, .135)), "r": ((-.125, .775, -.01), (-.225, .625, .02), (-.105, .690, .135))}
    b = frame(.46, .54, .68, .81, .82, hw=.075, knee=.26, arms=arms) + [("box", "chest", (0, .62, -.16)), ("box1", "box", (0, .97, -.27)), ("box2", "box1", (0, 1.29, -.27)), ("flag", "box", (.21, .95, -.36)), ("flag2", "flag", (.24, 1.62, -.38))]
    m = Model("npc_tori", b); face(m, .825, .012, .96, neck=(0, .75, -.01)); shoes(m, .083, "rust", "white", .82, top=.25, kw=1.12); leg(m, .078, .44, .27, (.082, .076, .078), "frame", ank=.25)
    for n, g in (("l", 1), ("r", -1)): limb(m, [(g * .084, .30, .006), (g * .083, .18, -.008)], [(0, .046, .048), (1, .044, .046)], "cream", "shin" + n)
    trunk(m, [(.41, 0, .135, .115, .118), (.45, 0, .172, .142, .150), (.56, 0, .180, .145, .158), (.70, 0, .172, .132, .145), (.79, 0, .135, .105, .110), (.84, 0, .085, .080, .080)], "amber", ["root", "spine", "chest", "chest"]); m.ring((0, .445, .003), .158, .017, "root", "toon", N=28, col="rust", line=.005); m.sweep([(0, .80, 0), (0, .865, .004)], [(.105, .092, .092), (.112, .100, .102)], "toon", "neck", 20, col="cream", caps=True, line=.006)
    m.tube([(0, .47, .158), (0, .62, .162), (0, .78, .118)], .005, ["root", "chest"][1], n=8, grad=1); sleeve(m, arms, (.066, .058, .046), "amber", "amber")
    for n, (s, e, w) in arms.items(): hand(m, w, A(*w) - A(*e), (0, .5, 1), "hand" + n, "skin", .82, 1.0)
    # 커다란 둥근 헬멧 + 앞창
    m.ball((0, .985, -.008), (.158, .150, .165), "head", "toon", 22, col="cream", line=.007); m.ring((0, .945, -.004), .160, .014, "head", "toon", N=30, col="rust", line=.005); a = lin(-1.12, 1.12, 13); V = np.array([[(r * sin(t), y, -.006 + (r + .010) * cos(t)) for t in a] for y, r in ((.945, .166), (.985, .172), (1.030, .162), (1.052, .150))]); m.grid(V, "toon", "head", col="inner", line=.005, out=(0, .98, -.05)); m.tube(V[0] + [0, .004, .004], .006, "head", N=5, grad=0); m.tube(V[1][3:10] + [0, .012, .004], .005, "head", "core", N=5)
    for g in (1, -1): m.ball((g * .160, .955, -.01), (.022, .040, .040), "head", "toon", 12, col="amber", line=.005)
    m.bar((0, 1.05, -.10), (0, 1.145, -.02), .030, .012, "rust", "head", up=(0, 1, 1))
    # 등짐: 크기가 다른 상자 셋과 둥근 통을 끈으로 묶었다
    B = ((0, .40, .95, .50, .34, "rust", "box", 0), (.025, .965, 1.27, .40, .30, "cream", "box1", .10), (-.03, 1.285, 1.50, .31, .25, "amber", "box2", -.16))
    for x, y0, y1, w, d, c, bn, tw in B:
        up = (sin(tw), 0, cos(tw)); s = A(cos(tw), 0, -sin(tw)); f = A(*up); o = A(x, 0, -.31); m.bar(o + A(0, y0, 0), o + A(0, y1, 0), w, d, c, bn, up=up, line=.009); m.bar(o + A(0, y0 - .003, 0), o + A(0, y1 + .003, 0), .035, d + .012, "plum", bn, up=up, line=0); m.bar(o + A(0, (y0 + y1) / 2 - .017, 0), o + A(0, (y0 + y1) / 2 + .017, 0), w + .012, d + .010, "plum", bn, up=up, line=0)
        for g in (1, -1): m.plate([(-w * .17, 0), (w * .17, 0), (w * .17, (y1 - y0) * .30), (-w * .17, (y1 - y0) * .30)], .006, "sign", bn, o + s * (g * w * .26) - f * (d / 2 + .010) + A(0, y0 + (y1 - y0) * .10, 0), -s, uvbox=glyph_uv(1 + g, 2 if g > 0 else 5))
    m.plate([(-.085, -.085), (.085, -.085), (.085, .085), (-.085, .085)], .008, "sign", "box", (.257, .78, -.31), (0, 0, -1), uvbox=glyph_uv(3, 4)); m.plate([(-.085, -.085), (.085, -.085), (.085, .085), (-.085, .085)], .008, "sign", "box", (-.257, .78, -.31), (0, 0, 1), uvbox=glyph_uv(0, 1)); m.sweep([(-.03, 1.505, -.31), (-.03, 1.65, -.31)], [(.095, .095), (.095, .095)], "toon", "box2", 18, col="steel", caps=True, line=.007); m.sweep([(-.03, 1.65, -.31), (-.03, 1.68, -.31)], [(.102, .102), (.090, .090)], "toon", "box2", 18, col="rust", caps=True, line=.006); m.ring((-.03, 1.575, -.31), .097, .006, "box2", N=24, grad=0)
    for g in (1, -1): m.sweep(curve([(g * .10, .52, -.16), (g * .135, .63, .05), (g * .105, .72, .145), (g * .10, .82, .06), (g * .10, .82, -.14)], 14), [(.022, .010)], "toon", "chest", 8, pw=3, col="plum", line=.004)
    m.tube([(.21, .90, -.42), (.22, 1.40, -.43), (.25, 1.95, -.46)], lin(.009, .004, 8), "flag", "toon", N=6, n=8, col="steel", line=.004); t = lin(0, 1, 7)[:, None]; P, Q, T = A(.249, 1.93, -.46), A(.238, 1.72, -.45), A(.245, 1.80, -.78); m.fan(P + (Q - P) * t, P + (T - P) * .98 + (Q - P) * t * .08 + A(0, -.02, 0), "flag2", rows=6, ribs=4, grad=(0, 1)); m.tube([P, T, Q], .005, "flag2", N=5, grad=1)
    ex = lambda t: {"box": dict(r=[("z", .020 * sin(2 * pi * t))]), "box1": dict(r=[("z", .030 * sin(2 * pi * t - .7)), ("x", .012 * sin(4 * pi * t))]), "box2": dict(r=[("z", .045 * sin(2 * pi * t - 1.4)), ("x", .018 * sin(4 * pi * t - .6))]), "flag": dict(r=[("z", .05 * sin(4 * pi * t))]), "flag2": dict(r=[("y", .35 * sin(4 * pi * t - .8))])}
    br = people(m, "vito", ex, arms=.4, gain=1.25, phase=.35)            # 말할 때: 까치발로 콩콩 뛰며 한 팔을 번쩍 들어 흔든다
    def say(t):
        a = beat(t, .5, .75, 1.7, .85); h = max(0, sin(2 * pi * (t * 8 - .9) * 1.15)) * a; b = beat(t, 4.9, .5, .9, .7); return {"root": dict(m=(0, -.030 * a + .045 * h, 0)), "armr": dict(r=[("z", -1.30 * a), ("x", .15 * a)]), "forer": dict(r=[("z", (2.15 + .30 * sin(t * 8 * 2 * pi * 1.25)) * a)]), "head": dict(r=[("x", -.16 * a - .10 * b), ("z", .10 * a - .12 * b)]), "chest": dict(r=[("z", .06 * a), ("y", .12 * b)]), "arml": dict(r=[("x", -.45 * b)]), "forel": dict(r=[("x", -.35 * b)])}
    talk(m, br, ex, say); return m


# ── 국숫집 주인 만복: 배가 나온 큰 몸집. 멜대 한쪽에 솥, 한쪽에 찬장 ──
def manbok():
    arms = {"l": ((.265, 1.345, 0), (.475, 1.130, .075), (.350, 1.080, .345)), "r": ((-.265, 1.345, 0), (-.520, 1.185, .030), (-.500, 1.475, -.030))}
    b = frame(.80, .92, 1.18, 1.44, 1.455, hw=.145, knee=.43, arms=arms) + [("pole", "chest", (0, 1.50, -.10)), ("loadl", "pole", (.93, 1.48, -.10)), ("loadr", "pole", (-.93, 1.48, -.10)), ("steam", "loadl", (.93, 1.12, -.10))]
    m = Model("npc_manbok", b); face(m, 1.445, .015, 1.06, neck=(0, 1.36, 0)); shoes(m, .158, "jacket", "steel", 1.12, top=.24, kw=1.12, cuff=False); leg(m, .145, .80, .43, (.158, .128, .108), "frame", ank=.20)
    trunk(m, [(.66, 0, .16, .15, .15), (.74, 0, .275, .215, .240), (.86, .01, .330, .250, .320), (.92, .01, .30, .22, .28)], "frame", "root", N=32); T_ = [(.80, .01, .320, .245, .310), (.93, .02, .372, .270, .385), (1.06, .02, .378, .265, .390), (1.20, .01, .345, .240, .320), (1.33, 0, .285, .195, .215), (1.42, 0, .180, .130, .135), (1.47, 0, .100, .090, .090)]; trunk(m, T_, "cream", ["root", "spine", "chest", "chest"], N=32, n=24)
    m.ball((0, 1.448, .055), (.085, .040, .075), "neck", "toon", 14, col="skin", line=.004)      # 두툼한 턱
    # 앞치마(배 둘레를 감싼다) + 허리끈 + 목 수건
    G = wrap(T_, (1.27, 1.17, 1.06, .95, .86, .70, .52), (.42, .70, .92, 1.02, 1.05, 1.05, 1.02), .020); G[:3, :, 2] += np.array((.030, .034, .014))[:, None]; G[-2:, :, :] = G[4][None] * [1.0, 0, 1.0] + G[-2:] * [0, 1, 0]; G[-1, :, 1] -= .025 * np.cos(lin(-pi / 2, pi / 2, 17)); m.grid(G, "toon", (["root", "spine", "chest", "chest"], (np.clip((1.27, 1.17, 1.06, .95, .86, .70, .52), .80, 1.47) - .80) / .67), col="plum", line=.008, out=(0, 1, 0)); m.tube(G[-1] + [0, .02, .004], .006, "root", N=5, grad=1); m.tube(G[0] + [0, 0, .003], .010, "chest", "toon", N=6, col="rust", line=.003)
    for g in (1, -1): cords(m, [G[0, 0 if g < 0 else -1], (g * .125, 1.385, .170), (g * .115, 1.455, .060)], "chest", .010, "rust")
    m.plate([(-.10, 0), (.10, 0), (.10, .15), (-.10, .15)], .006, "sign", (["root", "spine", "chest", "chest"], [.23]), (0, .955, .440), (1, 0, 0), (0, 1, .02), uvbox=glyph_uv(0, 3)); m.tube(np.vstack([(q := wrap(T_, (.875,), (pi,), .026, cols=41)[0])]), .017, "root", "toon", N=6, col="rust", line=.005, caps=False)
    m.ring((0, 1.432, .012), .118, .034, "neck", "toon", N=26, col="white", line=.006); m.sweep(curve([(.06, 1.42, .125), (.080, 1.33, .245), (.078, 1.24, .335)], 8), [(.040, .012)], "toon", "chest", 8, pw=3, col="white", line=.005, caps=True)
    sleeve(m, arms, (.118, .092, .062), "cream", "skin")
    for n, (s, e, w) in arms.items(): e_, w_ = A(*e), A(*w); d = nrm(w_ - e_); m.sweep([e_ + d * .02, e_ + d * .075], [(.108, .108), (.104, .104)], "toon", "fore" + n, 16, col="white", line=.006, caps=True); hand(m, w_, (0, .45, -1) if n == "r" else d, (0, 1, .3) if n == "l" else (-.2, 1, .4), "hand" + n, "skin", 1.30, 1.1)
    # 두건 + 짧은 머리
    m.sweep([(0, 1.575, .000), (0, 1.630, -.004), (0, 1.690, -.010), (0, 1.735, -.012)], [(.094, .118, .110), (.096, .122, .108), (.078, .098, .080), (.02, .03, .02)], "toon", "head", 22, col="rust", line=.006, caps=True); m.ring((0, 1.600, .001), .105, .015, "head", "toon", N=26, col="white", line=.004); m.sweep([(0, 1.50, -.040), (0, 1.55, -.044), (0, 1.60, -.040)], [(.070, .078, .02), (.088, .094, .02), (.092, .10, .02)], "toon", "head", 20, col="jacket", line=.006, caps=True)
    for g in (1, -1): m.sweep(curve([(0, 1.605, -.120), (g * .045, 1.600, -.165), (g * .085, 1.540, -.195)], 7), [(.020, .008), (.026, .008), (.030, .008), (.030, .008), (.028, .008), (.022, .008), (.006, .004)], "toon", "head", 8, pw=3, col="rust", line=.004, caps=True)
    # 멜대: 양끝이 살짝 휘었다
    m.tube([(-1.0, 1.455, -.10), (-.55, 1.505, -.10), (0, 1.520, -.10), (.55, 1.505, -.10), (1.0, 1.455, -.10)], .021, "pole", "toon", N=9, n=18, col="rust", line=.006); m.sweep([(-.16, 1.512, -.10), (.16, 1.512, -.10)], [(.042, .042)] * 2, "toon", "pole", 12, (0, 0, 1), col="plum", caps=True, line=.006)
    # 왼쪽 끝: 김 나는 국수 솥과 화덕
    c = A(.93, 0, -.10)
    for i in range(3): t = i * 2.094 + .4; cords(m, [c + A(0, 1.47, 0), c + A(.225 * sin(t), .985, .225 * cos(t))], "loadl", .007, n=3)
    m.sweep([c + A(0, y, 0) for y in (.70, .74, .82, .92, .985, .995)], [(.10, .10), (.175, .175), (.225, .225), (.235, .235), (.222, .222), (.240, .240)], "toon", "loadl", 24, col="grey", line=.008, caps=False); m.sweep([c + A(0, .945, 0), c + A(0, .960, 0)], [(.224, .224)] * 2, "hot", "loadl", 24, caps=True); m.ring(c + A(0, .99, 0), .236, .014, "loadl", "toon", N=28, col="steel", line=.005); m.sweep([c + A(0, .46, 0), c + A(0, .50, 0), c + A(0, .70, 0), c + A(0, .73, 0)], [(.150, .150), (.165, .165), (.185, .185), (.180, .180)], "toon", "loadl", 20, col="rust", line=.007, caps=True); m.ring(c + A(0, .60, 0), .178, .010, "loadl", "hot", N=24)
    for i in range(5): t = i * 1.2566; m.tube([c + A(.10 * sin(t), .97, .10 * cos(t)), c + A(.10 * sin(t) + .03, 1.09, .10 * cos(t)), c + A(.10 * sin(t) - .025, 1.20, .09 * cos(t)), c + A(.07 * sin(t) + .02, 1.31 + .03 * (i % 3), .06 * cos(t))], lin(.009, .002, 12), "steam", N=5, n=12, grad=1)
    # 오른쪽 끝: 서랍 찬장 + 등 + 천 가림막
    c = A(-.93, 0, -.10)
    for x in (-1, 1): cords(m, [c + A(0, 1.47, 0), c + A(x * .165, 1.06, 0)], "loadr", .007, n=3)
    m.bar(c + A(0, .48, 0), c + A(0, 1.02, 0), .36, .32, "rust", "loadr", up=(0, 0, 1), line=.009); m.bar(c + A(0, 1.02, 0), c + A(0, 1.065, 0), .43, .39, "plum", "loadr", up=(0, 0, 1), line=.007)
    for i in range(3): y = .53 + i * .125; m.bar(c + A(0, y, .163), c + A(0, y + .095, .163), .30, .014, "amber", "loadr", up=(0, 0, 1), line=.004); m.ball(c + A(0, y + .048, .178), .014, "loadr", "toon", 8, col="steel")
    for i in range(3): m.plate([(-.050, 0), (.050, 0), (.050, .125), (-.050, .125)], .004, "sign", "loadr", c + A(-.112 + i * .112, .895, .186), (1, 0, 0), uvbox=glyph_uv(i, 1 + i))
    for k in range(3): m.sweep([c + A(0, 1.07 + k * .035, 0), c + A(0, 1.10 + k * .035, 0)], [(.050, .050), (.088, .088)], "toon", "loadr", 16, col=("cream", "white", "cream")[k], caps=True, line=.004)
    lamp(m, c + A(-.255, .86, .05), .075, "loadr"); cords(m, [c + A(-.19, 1.045, .02), c + A(-.255, 1.03, .05), c + A(-.255, .95, .05)], "loadr", .005, n=5)
    # 국자
    w_ = A(.350, 1.080, .345); d = nrm(A(-.25, .55, .75)); o = w_ + A(-.01, .01, .07); m.tube([o - d * .16, o + d * .26], .010, "handl", "toon", N=7, n=3, col="steel", line=.004); m.ball(o + d * .30, (.052, .034, .052), "handl", "toon", 14, col="steel", line=.005); m.ball(o + d * .30 + A(0, .016, 0), (.043, .022, .043), "handl", "hot", 12)
    ex = lambda t: {"pole": dict(r=[("z", .012 * sin(2 * pi * t))]), "loadl": dict(r=[("z", .035 * sin(2 * pi * t - .8)), ("x", .025 * cos(2 * pi * t))]), "loadr": dict(r=[("z", .035 * sin(2 * pi * t - 1.1)), ("x", -.025 * cos(2 * pi * t))]), "steam": dict(m=(0, .02 * sin(4 * pi * t), 0), r=[("y", 2 * pi * t)])}
    br = people(m, "miro", ex, arms=.3, gain=.9, phase=.5, flip=True)    # 말할 때: 배를 흔들며 껄껄 웃고 국자를 높이 들어 한 그릇 권한다
    def say(t):
        a = beat(t, .7, .6, 1.2, .8); b = beat(t, 3.9, .5, 1.7, .8); j = sin(t * 8 * 2 * pi * 2.2) * b; return {"spine": dict(r=[("x", -.07 * b + .012 * j)]), "chest": dict(r=[("x", -.05 * b + .022 * j), ("y", -.06 * a)]), "head": dict(r=[("x", -.20 * b + .05 * a + .03 * j), ("z", .08 * a)]), "arml": dict(r=[("x", -.50 * a - .10 * b), ("y", .12 * a)]), "forel": dict(r=[("x", -.45 * a), ("y", -.2 * a)]), "loadl": dict(r=[("z", .03 * j)]), "loadr": dict(r=[("z", .03 * j)])}
    talk(m, br, ex, say); return m


# ── 꽃 할머니 분이: 허리가 굽어 1.3 m. 등에 진 화분에서 네온 꽃이 머리 위로 자랐다 ──
def buni():
    arms = {"l": ((.150, .960, .200), (.235, .770, .190), (.130, .790, .420)), "r": ((-.150, .960, .200), (-.265, .775, .235), (-.225, .790, .465))}
    b = frame(.62, .70, .88, 1.00, .985, hw=.075, knee=.34, z=(.015, .10, .24, .32), arms=arms) + [("hem", "root", (0, .5, 0)), ("pack", "chest", (0, .90, -.02)), ("cane", "handr", (-.225, .79, .50))] + [(f"fl{i}", "pack", (x, 1.10, z)) for i, (x, z) in enumerate(((-.17, -.24), (.02, -.30), (.18, -.22)))]
    m = Model("npc_buni", b); face(m, .975, .335, .92, neck=(0, .945, .235)); shoes(m, .085, "plum", "white", .80, top=.22)
    for n, g in (("l", 1), ("r", -1)): limb(m, [(g * .08, .40, .01), (g * .085, .12, -.008)], [(0, .045, .048), (1, .038, .040)], "white", "shin" + n)
    skirt(m, [(.13, .250, .235, .026, .015), (.28, .235, .220, .022, .015), (.46, .212, .195, .014, .012), (.62, .185, .165, .006, .010), (.73, .158, .135, 0, .025)], "teal", ["hem", "hem", "root", "root", "spine"], k=8)
    trunk(m, [(.68, .015, .150, .125, .125), (.76, .035, .165, .145, .130), (.86, .085, .172, .155, .125), (.94, .150, .165, .140, .110), (.985, .205, .125, .100, .085), (1.00, .245, .065, .055, .050)], "cream", ["spine", "chest", "chest"]); m.ring((0, .715, .018), .152, .016, "spine", "toon", N=26, col="plum", line=.005)
    # 어깨에 두른 숄: 앞에서 여며 매듭지었다
    a = lin(0, 2 * pi, 37)[:-1]; S_ = np.array([[(r * sin(t), y + dy * cos(t) - dr * abs(sin(t)) ** 3, z + rz * cos(t)) for t in a] for y, z, r, rz, dy, dr in ((.775, .100, .262, .232, .005, .01), (.85, .115, .250, .215, .01, .01), (.945, .150, .212, .182, .005, .02), (1.005, .195, .150, .125, 0, .01), (1.030, .235, .080, .070, -.01, 0))]); m.grid(S_, "toon", "chest", True, col="plum", line=.008); m.tube(np.vstack([S_[0], S_[0][:1]]), .007, "chest", N=5, caps=False, grad=0); m.ball((0, .885, .338), (.034, .030, .026), "chest", "toon", 12, col="amber", line=.005)
    for g in (1, -1): m.sweep(curve([(0, .88, .335), (g * .035, .81, .345), (g * .055, .72, .335)], 7), [(.018, .008), (.026, .008), (.030, .008), (.032, .008), (.034, .008), (.034, .008), (.030, .006)], "toon", "chest", 8, pw=3, col="plum", line=.004, caps=True)
    sleeve(m, arms, (.066, .062, .040), "cream", "cream")
    for n, (s, e, w) in arms.items(): e_, w_ = A(*e), A(*w); d = nrm(w_ - e_); m.sweep([w_ - d * .05, w_ - d * .008], [(.056, .056), (.060, .060)], "toon", "fore" + n, 14, col="teal", line=.005, caps=True); hand(m, w_, d if n == "l" else (0, -.2, 1), (0, 1, 0) if n == "r" else (0, -1, .2), "hand" + n, "skin", .86, 1.05 if n == "r" else .30)
    # 하얀 머리: 크게 틀어 올린 쪽 + 비녀, 동그란 돋보기
    m.sweep([(0, 1.045, .300), (0, 1.100, .296), (0, 1.170, .300), (0, 1.225, .308)], [(.080, .098, .03), (.088, .110, .062), (.074, .092, .074), (.012, .02, .012)], "toon", "head", 22, col="steel", line=.006, caps=True); m.ball((0, 1.225, .205), (.088, .078, .080), "head", "toon", 16, col="steel", line=.007); m.ring((0, 1.195, .235), .058, .012, "head", "toon", N=18, col="plum"); m.tube([(-.135, 1.205, .195), (.140, 1.265, .200)], .0065, "head", n=3, grad=0); m.ball((.145, 1.267, .200), .018, "head", "core", 8)
    for g in (1, -1): m.ring((g * .038, 1.083, .424), .030, .0045, "head", "toon", ax="z", N=18, col="steel", line=.002)
    m.tube([(-.010, 1.085, .428), (.010, 1.085, .428)], .004, "head", "toon", N=5, col="steel")
    # 지팡이: 끝에 등을 달았다
    m.tube([(-.225, .012, .545), (-.225, .45, .520), (-.225, .86, .498), (-.225, .930, .470), (-.225, .925, .420)], .0125, "cane", "toon", N=8, n=16, col="rust", line=.005); m.ball((-.225, .015, .545), (.020, .015, .020), "cane", "toon", 8, col="steel"); lamp(m, (-.225, .855, .580), .030, "cane"); cords(m, [(-.225, .925, .480), (-.225, .930, .560), (-.225, .895, .580)], "cane", .004, n=5)
    # 왼손의 작은 싹 화분
    c = A(.125, .835, .485); m.sweep([c, c + A(0, .06, 0)], [(.034, .034), (.050, .050)], "toon", "handl", 14, col="rust", caps=True, line=.005); m.tube([c + A(0, .06, 0), c + A(.01, .12, .005), c + A(0, .165, .01)], .005, "handl", n=6, grad=0)
    for g in (1, -1): petal(m, c + A(0, .15, .01), g * 1.4, .004, .085, .026, .95, "handl", curl=.25, cup=.1, rows=6, cols=5, ribs=2)
    # 등짐: 지게 + 나무 화분 + 네온 꽃 덤불
    for g in (1, -1): m.tube([(g * .13, .50, -.165), (g * .115, .92, -.075), (g * .085, 1.12, -.04)], .015, "pack", "toon", N=7, n=6, col="rust", line=.005); m.tube([(g * .125, .70, -.12), (g * .125, .73, -.40)], .013, "pack", "toon", N=7, n=3, col="rust", line=.005); m.sweep(curve([(g * .10, .75, -.09), (g * .165, .84, .10), (g * .135, .985, .19), (g * .09, 1.00, .02)], 12), [(.020, .009)], "toon", "chest", 8, pw=3, col="rust", line=.004)
    m.bar((0, .74, -.255), (0, .96, -.255), .50, .27, "amber", "pack", up=(0, 0, 1), taper=1.10, line=.009); m.bar((0, .945, -.255), (0, .985, -.255), .58, .33, "rust", "pack", up=(0, 0, 1), line=.007); m.plate([(-.11, 0), (.11, 0), (.11, .13), (-.11, .13)], .006, "sign", "pack", (0, .785, -.408), (-1, 0, 0), (0, 1, -.06), uvbox=glyph_uv(1, 4))
    rng = np.random.default_rng(5)
    for i, (x, z) in enumerate(((-.17, -.24), (.02, -.30), (.18, -.22))):
        bn = f"fl{i}"; base = A(x, .97, z)
        for k in range(7): az = rng.uniform(0, 2 * pi); petal(m, base + A(rng.uniform(-.05, .05), 0, rng.uniform(-.04, .04)), az, .01, rng.uniform(.20, .32), .040, rng.uniform(.7, 1.25), bn, curl=1.1, rows=7, cols=5, ribs=3, grad=(.9, .4))
        for k, (h, lean) in enumerate((((.72, -.16), (.46, .02)), ((.98, .03), (.60, -.12)), ((.66, .18), (.44, .02)))[i]):
            top = base + A(lean, h, .05 - .08 * k); m.tube([base, base + A(lean * .25, h * .5, 0), top], .0085, bn, "toon", N=6, n=9, col="rust", line=.004); m.ball(top + A(0, .008, 0), .026, bn, "core", 8)
            for j in range(6): petal(m, top, j * pi / 3 + k, .008, .150 - .02 * k, .052, .50, bn, curl=.8, cup=.2, rows=8, cols=5, ribs=3, grad=(0, 1))
            for j in range(5): petal(m, top + A(0, .008, 0), j * 1.257 + .4, .004, .085, .034, 1.05, bn, curl=.5, cup=.3, rows=6, cols=5, ribs=2, grad=(1, .2))
    ex = lambda t: {**{f"fl{i}": dict(r=[("z", .045 * sin(2 * pi * t + i * 1.5)), ("x", .035 * cos(2 * pi * t + i * 1.1))]) for i in range(3)}, "hem": dict(r=[("z", .014 * sin(2 * pi * t))]), "head": dict(r=[("y", .02 * sin(6 * pi * t))])}
    br = people(m, "harang", ex, arms=.15, gain=.55, phase=.25)          # 말할 때: 천천히 고개를 들어 올려다보고, 싹 화분을 내밀며 끄덕인다
    talk(m, br, ex, lambda t: (lambda a, n: {"neck": dict(r=[("x", -.14 * a)]), "head": dict(r=[("x", -.24 * a + .13 * n), ("z", .10 * a)]), "chest": dict(r=[("x", -.06 * a), ("y", -.10 * a)]), "arml": dict(r=[("x", -.26 * a)]), "forel": dict(r=[("x", -.08 * a)])})(beat(t, .7, 1.1, 3.4, 1.4), beat(t, 2.6, .3, .05, .4) + .8 * beat(t, 3.5, .3, .05, .45))); return m


# ── 짐꾼 태산: 2.3 m 거인. 넓은 어깨에 짐 상자를 얹고 다닌다 ──
def taesan():
    arms = {"l": ((.405, 1.820, 0), (.735, 1.640, .070), (.690, 1.975, .030)), "r": ((-.405, 1.820, 0), (-.610, 1.430, -.010), (-.585, 1.045, .110))}
    b = frame(1.08, 1.24, 1.56, 1.96, 1.965, hw=.140, knee=.58, z=(0, 0, .01, .03), arms=arms) + [("crate", "chest", (.54, 2.06, -.25)), ("tag", "crate", (.54, 2.10, -.64)), ("beard", "head", (0, 1.98, .10))]
    m = Model("npc_taesan", b); face(m, 1.960, .040, 1.06, neck=(0, 1.86, 0)); m.sweep([(0, 1.86, -.012), (0, 2.03, .016)], [(.105, .100), (.080, .080)], "toon", "neck", 16, col="skin", line=.005); shoes(m, .160, "jacket", "steel", 1.48, top=.25, kw=1.08, cuff=False); leg(m, .140, 1.06, .58, (.158, .132, .120), "frame", ank=.30)
    for n, g in (("l", 1), ("r", -1)): m.sweep([(g * .154, .68, .125), (g * .154, .58, .150), (g * .153, .48, .125)], [(.085, .040), (.098, .048), (.080, .036)], "toon", "shin" + n, 12, pw=3, col="rust", line=.007, caps=True); m.bar((g * .285, .98, .01), (g * .292, .78, .01), .14, .05, "frame", "leg" + n, up=(1, 0, 0))
    trunk(m, [(.90, 0, .12, .13, .12), (.98, 0, .215, .168, .175), (1.12, 0, .228, .176, .194), (1.16, 0, .20, .15, .17)], "frame", "root", N=28, pw=2.5); trunk(m, [(1.10, 0, .222, .170, .188), (1.30, 0, .238, .172, .200), (1.50, 0, .305, .205, .240), (1.70, 0, .372, .232, .268), (1.83, -.01, .372, .215, .225), (1.92, -.01, .250, .165, .155), (1.97, 0, .110, .105, .100)], "cream", ["root", "spine", "chest", "chest"], N=30, n=24, pw=2.5)
    # 앞을 연 조끼 + 허리띠 + 가슴 멜빵
    a = lin(.42, 2 * pi - .42, 33); V = np.array([[(r * np.sign(sin(t)) * abs(sin(t)) ** .82, y, z0 + (rf if cos(t) > 0 else rb) * np.sign(cos(t)) * abs(cos(t)) ** .82) for t in a] for y, r, rb, rf, z0 in ((1.16, .246, .190, .212, 0), (1.32, .256, .190, .220, 0), (1.50, .322, .222, .258, 0), (1.70, .388, .248, .286, 0), (1.835, .386, .232, .240, -.01), (1.925, .262, .180, .168, -.01))]); m.grid(V, "toon", (["root", "spine", "chest", "chest"], lin(0, 1, 6)), col="rust", line=.009, out=(0, 1.5, 0))
    for e in (0, -1): m.tube(V[:, e] + [0, 0, .004], .008, (["root", "spine", "chest", "chest"], lin(0, 1, 6)), N=5, grad=1)
    m.ring((0, 1.115, .005), .225, .032, "root", "toon", N=32, n=4, col="inner", flat_=1.2, line=.007); m.bar((-.055, 1.115, .222), (.055, 1.115, .222), .075, .035, "amber", "root", line=.006)
    sleeve(m, arms, (.146, .112, .084), "skin", "skin")
    for n, g in (("l", 1), ("r", -1)):
        s, e, w = (A(*v) for v in arms[n]); d = nrm(w - e); m.sweep([e + d * .13, e + d * .20, w - d * .02], [(.130, .126), (.124, .120), (.100, .096)], "toon", "fore" + n, 18, col="plum", line=.007, caps=True)
        for k in (.46, .74): band(m, e + (w - e) * k, d, .139 - .034 * k, .007, "fore" + n, grad=0)
        hand(m, w, d if n == "r" else (-.15, .75, .1), (-1, .1, .1) if n == "r" else (.6, .2, 1), "hand" + n, "skin", 1.95, .85 if n == "r" else .55); u = nrm(e - s)
        for k in (.50, .60): band(m, s + (e - s) * k, u, .146 - .012 * k, .007, "arm" + n, grad=1)
    # 민머리 + 땋은 수염(입 자리를 덮는다) + 이마 띠
    q = lin(0, 1, 12); m.sweep(np.stack([0 * q, 2.055 - .315 * q, .072 + .062 * np.sin(q * 2.2)], 1), lerp_tab([(0, .074, .04, .052), (.2, .094, .06, .068), (.5, .082, .05, .064), (.8, .045, .034, .040), (1, .018, .016, .018)], q), "toon", (["head", "beard", "beard"], q), 18, col="rust", line=.007, caps=True); m.ring((0, 1.775, .125), .034, .012, "beard", "toon", N=14, col="amber", line=.004)
    for g in (1, -1): m.sweep(curve([(g * .012, 2.052, .148), (g * .060, 2.040, .135), (g * .092, 1.985, .092)], 8), lerp_tab([(0, .024, .018), (.5, .026, .018), (1, .006, .005)], lin(0, 1, 8)), "toon", "head", 8, (0, 0, 1), col="rust", line=.004, caps=True); m.ball((g * .088, 2.085, .020), (.016, .032, .024), "head", "toon", 10, col="skin", line=.004)
    m.ring((0, 2.150, .026), .096, .016, "head", "toon", N=26, col="jacket", line=.005, flat_=1.4); m.tube([(.06 * sin(t) * 1.75, 2.150, .030 + .110 * cos(t)) for t in lin(-.7, .7, 9)], .008, "head", N=6, grad=1)
    # 어깨 위 짐 상자(판자 틀 + 간판 글자) + 어깨 깔개
    # 상자는 어깨 뒤쪽에 얹어 옆에서 봐도 얼굴이 가리지 않게 한다
    m.sweep([(.28, 1.985, -.09), (.46, 2.03, -.09), (.63, 1.95, -.09)], [(.05, .19), (.055, .20), (.045, .18)], "toon", "chest", 14, (0, 0, 1), pw=3, col="plum", line=.007, caps=True); c = A(.54, 2.31, -.25); w_, h_, d_ = .52, .46, .74; m.bar(c - A(0, h_ / 2, 0), c + A(0, h_ / 2, 0), w_, d_, "amber", "crate", up=(0, 0, 1), line=.010)
    for sx in (-1, 1):
        for sz in (-1, 1): m.bar(c + A(sx * w_ / 2, -h_ / 2 - .012, sz * d_ / 2), c + A(sx * w_ / 2, h_ / 2 + .012, sz * d_ / 2), .07, .07, "frame", "crate", up=(0, 0, 1), line=.007)
        for sy in (-1, 1): m.bar(c + A(sx * w_ / 2, sy * h_ / 2, -d_ / 2), c + A(sx * w_ / 2, sy * h_ / 2, d_ / 2), .055, .055, "frame", "crate", line=.006)
    for sz in (-1, 1):
        for sy in (-1, 1): m.bar(c + A(-w_ / 2, sy * h_ / 2, sz * d_ / 2), c + A(w_ / 2, sy * h_ / 2, sz * d_ / 2), .055, .055, "frame", "crate", line=.006)
        for k in (-1, 1): m.plate([(-.085, -.12), (.085, -.12), (.085, .12), (-.085, .12)], .006, "sign", "crate", c + A(k * .11, 0, sz * (d_ / 2 + .006)), (sz, 0, 0), uvbox=glyph_uv(1 + k, 3 + sz))
    for k in (-1, 0, 1): m.plate([(-.10, -.13), (.10, -.13), (.10, .13), (-.10, .13)], .006, "sign", "crate", c + A(w_ / 2 + .006, 0, k * .22), (0, 0, -1), uvbox=glyph_uv(k + 1, 5 + k))
    m.bar((.54, 2.10, -.63), (.54, 1.86, -.64), .10, .010, "cream", "tag", up=(0, 0, 1)); m.sweep([(.32, 2.56, -.13), (.76, 2.56, -.13)], [(.075, .075)] * 2, "toon", "crate", 14, (0, 0, 1), col="rust", caps=True, line=.007); m.sweep([(.37, 2.55, -.37), (.73, 2.55, -.37)], [(.058, .058)] * 2, "toon", "crate", 14, (0, 0, 1), col="cream", caps=True, line=.006)
    ex = lambda t: {"tag": dict(r=[("x", .10 * sin(4 * pi * t)), ("z", .06 * sin(2 * pi * t))]), "beard": dict(r=[("x", .03 * sin(4 * pi * t)), ("z", .03 * sin(2 * pi * t))])}
    br = people(m, "miro", ex, arms=.25, gain=.85, phase=.62)            # 말할 때: 고개를 숙여 내려다보고, 빈손으로 수염을 쓸어내린 뒤 손바닥을 펴 권한다
    def say(t):
        a = beat(t, .7, .7, 1.1, .7); b = beat(t, 4.3, .7, 1.2, .9); k = max(0, sin(t * 8 * 2 * pi * 1.7)) * a; return {"head": dict(r=[("x", .20 * a + .08 * b), ("y", -.10 * a - .28 * b)]), "chest": dict(r=[("y", .07 * a - .08 * b)]), "armr": dict(r=[("x", -.35 * a - .95 * b), ("y", .55 * a), ("z", -.25 * b)]), "forer": dict(r=[("x", -1.45 * a + .16 * k), ("y", .75 * a), ("z", .55 * a)])}
    talk(m, br, ex, say); return m


# ── 등지기 솔: 가는 몸에 긴 쇠다리. 2.6 m 높이에서 꺼진 간판과 등을 켠다 ──
def sol():
    arms = {"l": ((.150, 1.990, 0), (.235, 1.740, -.030), (.245, 1.510, .080)), "r": ((-.150, 1.990, 0), (-.290, 1.780, .060), (-.215, 1.700, .285))}
    b = frame(1.54, 1.65, 1.84, 2.05, 2.065, hw=.085, knee=.88, arms=arms) + [("pole", "handr", (-.215, 1.70, .33)), ("lamp", "pole", (-.215, 2.70, .86)), ("sc1", "chest", (.06, 2.00, -.10)), ("sc2", "sc1", (.10, 1.72, -.26)), ("sc3", "sc2", (.12, 1.44, -.38)), ("tail", "root", (0, 1.50, -.06))]
    m = Model("npc_sol", b); face(m, 2.065, .010, .94, neck=(0, 1.98, -.012))
    for n, g in (("l", 1), ("r", -1)):                                  # 허벅지는 사람, 무릎 아래는 쇠다리
        x = g * .0935; limb(m, [(g * .085, 1.54, 0), (g * .090, 1.20, .010), (x, .90, .010)], [(0, .080, .088), (.5, .066, .072), (1, .054, .058)], "frame", "leg" + n); m.ball((x, .88, .010), (.062, .062, .062), "shin" + n, "toon", 14, col="amber", line=.007); m.ring((x, .88, .010), .040, .008, "shin" + n, "hot", ax="x", N=16)
        for z in (-.030, .035): m.tube([(x, .86, .01 + z), (x, .46, z * .8 - .005), (x, .11, z * .4 - .005)], .0155, "shin" + n, "toon", N=8, n=5, col="steel", line=.005)
        for y in (.70, .50, .30): m.bar((x, y, -.040), (x, y, .045), .026, .018, "grey", "shin" + n, line=.004)
        m.tube([(x + g * .030, .80, .0), (x + g * .034, .45, 0), (x + g * .026, .16, 0)], .0065, "shin" + n, n=6, N=5, grad=1); m.sweep([(x, .10, -.005), (x, .055, 0), (x, .012, 0)], [(.030, .032), (.046, .075), (.056, .100)], "toon", "shin" + n, 14, pw=2.6, col="jacket", line=.006, caps=True); m.sweep([(x, 1.00, .01), (x, .93, .01)], [(.066, .070), (.070, .074)], "toon", "leg" + n, 14, col="plum", line=.005, caps=True)
    trunk(m, [(1.47, 0, .118, .098, .098), (1.56, 0, .128, .102, .104), (1.68, 0, .116, .090, .096), (1.86, 0, .146, .100, .114), (1.98, 0, .140, .085, .090), (2.06, 0, .058, .052, .052)], "cloak", ["root", "spine", "chest", "chest"])
    t = lin(.55, 2 * pi - .55, 29); K = np.array([[(r * sin(a), y, z * cos(a)) for a in t] for y, r, z in ((1.10, .232, .215), (1.28, .212, .185), (1.46, .186, .146), (1.60, .142, .118))]); m.grid(K, "toon", (["tail", "tail", "root", "spine"], lin(0, 1, 4)), col="cloak", line=.008, out=(0, 1.4, 0)); m.grid(K * [.93, 1, .93], "toon", (["tail", "tail", "root", "spine"], lin(0, 1, 4)), col="inner", tone=0); m.tube(K[0], .0065, "tail", N=5, grad=0)      # 뒤가 긴 겉옷 자락
    m.ring((0, 1.610, .002), .120, .017, "spine", "toon", N=26, n=4, col="plum", line=.005); m.bar((-.022, 1.61, .118), (.022, 1.61, .118), .040, .02, "amber", "spine")
    for y in (1.70, 1.79, 1.88): m.ball((0, y, .108 + (y - 1.70) * .05), .011, "chest", "hot", 8)
    sleeve(m, arms, (.054, .046, .034), "cloak", "cloak")
    for n, (s, e, w) in arms.items(): d = nrm(A(*w) - A(*e)); m.sweep([A(*w) - d * .075, A(*w) - d * .01], [(.045, .044), (.050, .048)], "toon", "fore" + n, 14, col="amber", line=.005, caps=True); hand(m, w, d if n == "l" else (.1, .15, 1), (1, .1, .2) if n == "l" else (-.9, .2, 0), "hand" + n, "jacket", 1.0, .45 if n == "l" else 1.05)
    # 챙 넓은 고깔 모자: 테가 빛난다
    m.sweep([(0, 2.215, 0), (0, 2.222, 0), (0, 2.300, -.004), (0, 2.400, -.010), (0, 2.520, -.030), (0, 2.600, -.062)], [(.335, .335), (.340, .340), (.190, .190), (.100, .100), (.050, .050), (.008, .008)], "toon", "head", 32, pw=2, col="rust", line=.009, caps=True); m.ring((0, 2.219, 0), .340, .0085, "head", N=48, grad=0); m.ring((0, 2.305, -.004), .182, .014, "head", "toon", N=32, col="plum", line=.004)
    for g in (1, -1): cords(m, [(g * .10, 2.225, .01), (g * .088, 2.13, .03), (g * .03, 2.050, .075)], "head", .0045, "plum")
    m.sweep([(0, 2.10, -.020), (0, 2.16, -.024), (0, 2.23, -.020)], [(.066, .080, .02), (.082, .104, .03), (.084, .104, .04)], "toon", "head", 18, col="jacket", line=.005, caps=True)
    # 길게 끌리는 목도리
    m.ring((0, 2.035, .004), .078, .030, "neck", "toon", N=24, col="amber", line=.006); P = curve([(.05, 2.03, -.07), (.09, 1.88, -.18), (.10, 1.70, -.27), (.12, 1.48, -.37), (.10, 1.26, -.42)], 18); m.sweep(P, lerp_tab([(0, .040, .012), (.5, .052, .009), (1, .066, .007)], lin(0, 1, 18)), "toon", (["sc1", "sc2", "sc3"], lin(0, 1, 18)), 10, pw=3, col="amber", line=.006, caps=True); m.tube(P[-1] + np.stack([lin(-.062, .062, 5), 0 * lin(0, 1, 5), 0 * lin(0, 1, 5)], 1), .007, "sc3", N=5, grad=1)
    # 등에 진 전등 묶음 + 긴 점등 막대
    for i, (x, h) in enumerate(((-.075, .62), (-.035, .74), (.010, .66), (.050, .56))): a_ = A(x, 1.62, -.150); d = nrm(A(x * 1.4, 1, -.10)); m.tube([a_ + d * .10, a_ + d * h], .0125, "chest", "hot" if i % 2 else "tube", N=8, n=2, grad=i % 2); [m.sweep([a_ + d * u, a_ + d * (u + .035)], [(.018, .018)] * 2, "toon", "chest", 8, col="steel", caps=True, line=.004) for u in (.075, h - .015)]
    m.sweep([(-.012, 1.56, -.140), (-.012, 1.86, -.160)], [(.080, .044), (.092, .050)], "toon", "chest", 16, pw=2.8, col="rust", line=.007, caps=True); m.sweep(curve([(.09, 1.60, -.10), (.135, 1.72, .06), (0, 1.90, .122), (-.115, 2.02, .03), (-.07, 1.93, -.11)], 14), [(.016, .008)], "toon", "chest", 8, pw=3, col="rust", line=.004)
    Q = curve([(-.215, .95, .365), (-.215, 1.70, .345), (-.215, 2.40, .345), (-.215, 2.74, .420), (-.215, 2.88, .620), (-.215, 2.80, .840)], 26); m.tube(Q, .0135, "pole", "toon", N=8, col="steel", line=.005); m.ball(Q[0], .020, "pole", "toon", 8, col="amber"); m.tube(Q[9:22] + [.018, 0, 0], .0050, "pole", N=5, grad=lin(0, 1, 13))
    e = Q[-1]; m.tube([e, e - A(0, .09, 0)], .005, "lamp", "toon", N=5, n=2, col="frame"); lamp(m, e - A(0, .215, 0), .098, "lamp", 1.2); m.ball(e - A(0, .215, 0), .055, "lamp", "core", 10); m.tube([e - A(0, .335, 0), e - A(0, .47, 0)], .007, "lamp", n=2, grad=1)
    ex = lambda t: {"lamp": dict(r=[("x", .13 * sin(2 * pi * t)), ("z", .09 * sin(2 * pi * t + 1.1))]), "sc1": dict(r=[("x", .06 * sin(2 * pi * t))]), "sc2": dict(r=[("x", .10 * sin(2 * pi * t - .8)), ("z", .06 * sin(4 * pi * t))]), "sc3": dict(r=[("x", .16 * sin(2 * pi * t - 1.6)), ("z", .09 * sin(4 * pi * t - .7))]), "tail": dict(r=[("x", .02 * sin(2 * pi * t))])}
    br = people(m, "vito", ex, arms=.3, gain=.75, phase=.70, flip=True)  # 말할 때: 허리를 깊이 숙여 눈높이를 맞추고, 빈손을 모자챙에 댄다
    talk(m, br, ex, lambda t: (lambda a, n: {"root": dict(m=(0, 0, -.05 * a)), "spine": dict(r=[("x", .34 * a)]), "chest": dict(r=[("x", .20 * a), ("y", .06 * a)]), "neck": dict(r=[("x", -.10 * a)]), "head": dict(r=[("x", -.44 * a + .13 * n), ("z", .12 * a)]), "armr": dict(r=[("x", -.10 * a)]), "handr": dict(r=[("x", -.42 * a)]), "arml": dict(r=[("x", -.30 * a - .50 * n), ("z", .10 * a)]), "forel": dict(r=[("x", -.45 * a - .5 * n)])})(beat(t, .6, 1.2, 3.6, 1.5), beat(t, 2.4, .4, .3, .5) + .8 * beat(t, 4.0, .4, .3, .5))); return m


# ── 거리 악사 라온: 떠다니는 의자에 앉아 다닌다. 등 뒤 나팔 둘, 무릎 위 네온 줄 악기 ──
def raon():
    arms = {"l": ((.165, 1.075, 0), (.300, .870, .070), (.225, .860, .315)), "r": ((-.165, 1.075, 0), (-.300, .870, .070), (-.200, .860, .330))}
    b = frame(.62, .72, .92, 1.13, 1.140, legs=False, arms=arms) + [("seat", "root", (0, .45, 0)), ("spin", "seat", (0, .24, 0)), ("hornl", "seat", (.40, .80, -.29)), ("hornr", "seat", (-.40, .80, -.29)), ("harp", "root", (0, .74, .32)), ("note", "seat", (0, 1.30, .10))]
    m = Model("npc_raon", b); face(m, 1.145, .012, .98, neck=(0, 1.06, -.012))
    # 떠 있는 둥근 의자
    m.sweep([(0, y, 0) for y in (.27, .30, .38, .47, .50)], [(.16, .16), (.29, .29), (.40, .40), (.42, .42), (.385, .385)], "toon", "seat", 34, col="frame", line=.009, caps=True); m.ring((0, .455, 0), .425, .018, "seat", "toon", N=44, col="amber", line=.006); m.ring((0, .385, 0), .408, .010, "seat", N=44, grad=0); m.sweep([(0, .50, 0), (0, .54, 0), (0, .565, 0)], [(.36, .36), (.37, .37), (.32, .32)], "toon", "seat", 30, col="plum", line=.007, caps=True); m.ring((0, .235, 0), .215, .016, "spin", "hot", N=32)
    for i in range(6): a = i * pi / 3; m.bar((.20 * sin(a), .235, .20 * cos(a)), (.29 * sin(a), .235, .29 * cos(a)), .05, .016, "steel", "spin", line=.004)
    m.ring((0, .150, 0), .130, .007, "spin", N=26, grad=1)
    # 책상다리로 앉은 넓은 바지 + 짧은 웃옷 + 긴 조끼 자락
    for g in (1, -1):
        limb(m, [(g * .08, .63, .02), (g * .28, .635, .16), (g * .345, .615, .22)], [(0, .108, .100), (.5, .104, .096), (1, .090, .086)], "rust", "root"); limb(m, [(g * .345, .615, .22), (g * .20, .600, .335), (g * .02, .590, .350)], [(0, .090, .086), (.5, .078, .070), (1, .058, .052)], "rust", "root"); m.ball((g * .345, .615, .225), (.092, .086, .090), "root", "toon", 14, col="rust", line=.006)
        m.sweep([(g * .02, .588, .352), (-g * .07, .585, .345), (-g * .14, .590, .315)], [(.048, .042), (.052, .042), (.034, .028)], "toon", "root", 12, (0, 0, 1), col="white", line=.006, caps=True)
    trunk(m, [(.58, 0, .150, .130, .125), (.68, 0, .152, .122, .122), (.84, 0, .160, .112, .126), (1.00, 0, .172, .108, .122), (1.10, 0, .130, .085, .085), (1.15, 0, .056, .052, .052)], "cream", ["root", "spine", "chest", "chest"]); a = lin(.50, 2 * pi - .50, 29); V = np.array([[(r * sin(t), y, z * cos(t)) for t in a] for y, r, z in ((.60, .200, .180), (.74, .176, .152), (.90, .180, .146), (1.03, .190, .136), (1.12, .135, .100))]); m.grid(V, "toon", (["root", "spine", "chest", "chest"], lin(0, 1, 5)), col="amber", line=.008, out=(0, .9, 0))
    for e in (0, -1): m.tube(V[:, e] + [0, 0, .003], .0055, (["root", "spine", "chest", "chest"], lin(0, 1, 5)), N=5, grad=0)
    sleeve(m, arms, (.062, .056, .038), "cream", "cream")
    for n, (s, e, w) in arms.items(): d = nrm(A(*w) - A(*e)); m.ring(A(*w) - d * .03, .046, .012, "fore" + n, "toon", N=16, col="amber", ax="z", line=.004); hand(m, w, (-.15 if n == "l" else .15, -.35, .9), (0, 1, .3), "hand" + n, "skin", .95, .55)
    # 부푼 곱슬머리(둥근 덩이를 이어 붙임) + 머리 위로 두른 헤드폰
    rng = np.random.default_rng(11); C = A(0, 1.350, -.092); m.ball(C, (.182, .165, .150), "head", "toon", 18, col="jacket", line=.008)
    for i in range(34):
        v = nrm(rng.normal(size=3) * (1, 1, 1)); v = v if not (v[2] > .15 and v[1] < .62) and v[1] > -.75 else nrm(A(v[0], abs(v[1]) + .3, -abs(v[2]))); m.ball(C + v * A(.172, .158, .150), rng.uniform(.058, .082), "head", "toon", 9, col="jacket", line=.006)
    m.tube([(.215 * sin(t), 1.300 + .285 * cos(t), -.010) for t in lin(-1.45, 1.45, 15)], .015, "head", "toon", N=7, col="steel", line=.005)
    for g in (1, -1): m.sweep([(g * .150, 1.275, .005), (g * .235, 1.275, .000)], [(.070, .070), (.062, .062)], "toon", "head", 18, (0, 0, 1), col="rust", line=.007, caps=True); m.ring((g * .238, 1.275, 0), .042, .009, "head", "hot", ax="x", N=20)
    # 등 뒤 나팔 스피커 둘
    for n, g in (("l", 1), ("r", -1)):
        w = "horn" + n; o = A(g * .40, .80, -.29); d = nrm(A(g * .32, .42, .85)); m.tube([(g * .22, .48, -.27), (g * .34, .64, -.36), o], .028, "seat", "toon", N=9, n=7, col="steel", line=.006); u = lin(0, 1, 9); R = .045 + .235 * u ** 2.1; side = tuple(nrm(np.cross(A(0, 1, 0), d))); P = o + d * (u[:, None] * .40); m.sweep(P, np.stack([R, R], 1), "toon", w, 26, side, col="amber", line=.009); m.sweep(P + d * .004, np.stack([R, R], 1) * .94, "toon", w, 26, side, col="inner", tone=0)
        T, S_, U_ = A(*d), A(*side), np.cross(d, side)
        for r, mt, k in ((.282, "tube", .40), (.165, "hot", .315), (.085, "tube", .245)): m.tube([o + d * k + S_ * r * sin(t) + U_ * r * cos(t) for t in lin(0, 2 * pi, 31)], .010 if r > .2 else .007, w, mt, N=5, caps=False, **(dict(grad=0) if mt == "tube" else {}))
        m.ball(o + d * .16, .040, w, "core", 10); m.ball(o, .062, w, "toon", 12, col="frame", line=.007)
    # 무릎 위 줄 악기: 긴 울림통 + 네온 줄 여섯
    ax = nrm(A(1, -.05, 0)); o = A(0, .745, .365); m.sweep([o - ax * .62, o - ax * .56, o, o + ax * .56, o + ax * .62], [(.10, .020), (.118, .034), (.128, .042), (.118, .034), (.10, .020)], "toon", "harp", 14, (0, 0, 1), pw=3.2, col="rust", line=.008, caps=True)
    for i in range(6):
        z = -.080 + i * .032; h = .062; x = -.30 + i * .10; q = o + ax * x + A(0, .0, z); m.bar(q + A(0, .030, 0), q + A(0, h + .006, 0), .018, .014, "white", "harp", line=.003); m.tube([o - ax * .53 + A(0, .045, z), q + A(0, h + .012, 0), o + ax * .53 + A(0, .045, z)], .0042, "harp", N=5, grad=i / 5)
    for g in (1, -1): m.bar(o + ax * g * .54 + A(0, .030, 0), o + ax * g * .54 + A(0, .058, 0), .026, .22, "steel", "harp", up=(0, 0, 1), line=.004)
    for i in range(3): p = A((-.40, .46, .02)[i], (1.42, 1.50, 1.74)[i], .12); m.ball(p, (.030, .024, .020), "note", "hot", 10); m.tube([p + A(.026, .005, 0), p + A(.026, .115, 0), p + A(.070, .090, 0)], .0055, "note", N=5, grad=i / 2)      # 떠오르는 가락
    ex = lambda t: {"root": dict(m=(0, .022 * sin(2 * pi * t), 0), r=[("z", .012 * sin(2 * pi * t + .8))]), "spin": dict(r=[("y", 2 * pi * t)]), "hornl": dict(s=1 + .025 * abs(sin(4 * pi * t))), "hornr": dict(s=1 + .025 * abs(sin(4 * pi * t))), "note": dict(m=(0, .035 * sin(4 * pi * t), 0), r=[("y", .20 * sin(2 * pi * t))])}
    def pluck(t, k=1): p = lambda f, o: max(0, sin(2 * pi * (f * t + o))) ** 2; return {"armr": dict(r=[("y", .16 * sin(2 * pi * t) * k)]), "forer": dict(r=[("x", -.14 * p(4, 0) * k)]), "handr": dict(r=[("x", .30 * p(4, .5) * k)]), "arml": dict(r=[("y", .13 * sin(2 * pi * t + 2) * k)]), "forel": dict(r=[("x", -.10 * p(3, .3) * k)]), "handl": dict(r=[("x", .24 * p(3, .8) * k)])}
    both = lambda t: mix(ex(t), pluck(t)); br = people(m, "harang", both, arms=.15, gain=1.1, phase=.55, sit=True)      # 말할 때: 왼손은 계속 줄을 고르고 오른손을 활짝 펼치며 박자를 탄다
    def say(t):
        a = beat(t, .6, .5, 1.5, .7); b = beat(t, 4.4, .5, 1.2, .8); j = sin(t * 8 * 2 * pi * 1.0); return {"armr": dict(r=[("x", -.45 * a - .30 * b), ("y", -.75 * a), ("z", -.35 * a - .10 * b)]), "forer": dict(r=[("x", -.45 * a - .5 * b)]), "chest": dict(r=[("y", -.14 * a + .10 * b), ("z", .03 * j * (a + b))]), "head": dict(r=[("z", .10 * j * (a + b) * .7), ("x", -.09 * a), ("y", -.12 * a + .10 * b)])}
    talk(m, br, ex, lambda t: mix({k: v for k, v in pluck(t * 2 % 1 if t < 1 else 1, 1 - .85 * beat(t, .6, .5, 1.5, .7)).items()}, say(t))); return m


FOLK = {"npc_tori": tori, "npc_manbok": manbok, "npc_buni": buni, "npc_taesan": taesan, "npc_sol": sol, "npc_raon": raon}
if __name__ == "__main__":
    for n in sys.argv[1:] or FOLK: FOLK[n]().save(os.path.join(OUT, n + ".glb"))
