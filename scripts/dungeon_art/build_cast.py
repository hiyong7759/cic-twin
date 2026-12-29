"""적 6종과 동네 사람 3명을 만든다 → preview/cast/*.glb

존재 이유: 임시 로봇 하나를 색·크기만 바꿔 쓰던 적과, 러너 옷 색만 바꾼 동네 사람을 NEON-V 세계만의 모습으로 바꾼다.
콘셉트: 글리치 = '간판에서 뜯겨 나온 홀로그램'(worldview.md 「어긋나게 입혀진 옷 조각, 간판의 잔상」). 작가 NEON-V 작품에 되풀이되는
    용·연꽃·투영 인물과 거리의 등·비행차·네온 글자가 부서진 간판 틀과 전선을 매단 채 떠돈다.
    적은 실제 동물을 닮게 만들지 않는다(CBT-02) — 쓰러뜨리는 대상이 동물로 보이면 불편한 사람이 있다. 눈·입·이빨·아가미를 쓰지 않는다. 작품 그림은 저장소에 넣지 않고 모양만 참고했다.
게임과의 약속: 동작 이름은 지금 게임이 쓰는 여섯(Idle Walking Running Punch Jump Death) 그대로. Jump = 공격 예고(움츠림), Death = 약화.

사용: .venv/bin/python scripts/dungeon_art/build_cast.py [이름 …]
"""
import os, sys
import numpy as np
from cast_kit import *

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "preview", "cast"); os.makedirs(OUT, exist_ok=True)
pi = math.pi; sin, cos = math.sin, math.cos
lin = np.linspace


# ═════════ 공통: 간판 틀·전선·세로 간판 ═════════
def cable(m, pts, w, r=.011, plug=True):
    """늘어진 전선. 끝은 뽑힌 플러그"""
    P = curve(pts, 12); m.tube(P, r, w, "toon", N=5, col="inner", line=.004)
    if plug:
        d = nrm(P[-1] - P[-2]); m.bar(P[-1], P[-1] + d * .06, .04, .03, "steel", w); s = nrm(np.cross(d, (0, .3, 1)))
        for g in (-1, 1): m.bar(P[-1] + d * .06 + s * g * .011, P[-1] + d * .09 + s * g * .011, .006, .006, "white", w, line=0)


def sign_blade(m, o, y, x, h, wd, col, w, th=.03, rows=8, start=0):
    """세로 간판 한 장: 어두운 테두리 + 양면 글자판. o=밑동, y=뻗는 방향, x=넓은 방향"""
    Y, X = nrm(A(*y)), nrm(A(*x)); Z = np.cross(X, Y); o = A(*o); c = wd * .22
    poly = [(-wd / 2, 0), (wd / 2, 0), (wd / 2, h - c), (wd / 2 - c, h), (-wd / 2, h)]
    m.plate(poly, th, "toon", w, o, X, Y, col="frame", line=.007, bevel=.04)
    e = wd * .13; q = [(-wd / 2 + e, e), (wd / 2 - e, e), (wd / 2 - e, h - c - e * .4), (wd / 2 - c, h - e), (-wd / 2 + e, h - e)]; u = col / 8 + .008; v0 = start / 8; box = (u, v0, u + .109, min(1, v0 + rows / 8))
    m.plate(q, .004, "sign", w, o + Z * (th / 2 + .002), X, Y, uvbox=box); m.plate(q, .004, "sign", w, o - Z * (th / 2 + .002), -X, Y, uvbox=box)


def swim(names, amp, waves, t, turns=1, axis="y", grow=1.6, ph=0.0):
    """물결치듯 휘는 뼈줄. 뒤로 갈수록 크게"""
    n = len(names); return {b: dict(r=[(axis, amp * ((i + 1) / n) ** grow * sin(2 * pi * (turns * t - waves * (i + 1) / n) + ph))]) for i, b in enumerate(names)}


def mix(*ds):
    out = {}
    for d in ds:
        for b, k in d.items():
            o = out.setdefault(b, {})
            for key, v in k.items():
                if key == "r": o["r"] = list(o.get("r", [])) + list(v)
                elif key == "m": o["m"] = tuple(np.add(o.get("m", (0, 0, 0)), v))
                else: o["s"] = o.get("s", 1) * v
    return out


def glyph_uv(c, r):
    """간판 글자판에서 한 글자(열 c 0~7, 줄 r 0~7) 자리"""
    return (c / 8 + .020, (12 + 61 * r) / 512, c / 8 + .106, (12 + 61 * (r + 1)) / 512)


# ═════════ 1. 무리 — 네온 글자 떼 ═════════
def glyph():
    """간판에서 떨어진 네온 글자 한 자. 왼쪽 획과 오른쪽 획이 경첩처럼 접혔다 펴지며 난다. 뒤로 빛 잔상을 끈다"""
    y = .58; m = Model("mob_glyph", [("root", None, (0, y, 0)), ("wl", "root", (.03, y, 0)), ("wr", "root", (-.03, y, 0)), ("tail", "root", (0, y - .16, -.06))])
    zf = lambda x: -.42 * abs(x) + .03; pt = lambda x, v: (x, y + v, zf(x))
    ST = {"wl": [[(.05, .27), (.20, .29), (.40, .25), (.42, .08)], [(.06, .10), (.30, .10)], [(.18, .10), (.19, -.06), (.10, -.24)], [(.27, -.05), (.44, -.12), (.40, -.27), (.22, -.27)]],
          "wr": [[(-.05, .29), (-.05, .05)], [(-.13, .22), (-.42, .27)], [(-.24, .24), (-.25, .02), (-.44, -.02)], [(-.06, -.04), (-.20, -.12), (-.42, -.16)], [(-.30, -.14), (-.27, -.29), (-.10, -.27)]]}
    for b, L in ST.items():
        for i, st in enumerate(L):
            P = np.array([pt(*q) for q in st]); g = lin(.1 + .2 * i, 1, 14); C = curve(P, 14); m.tube(C, .0165, b, n=None, grad=g)
            m.grid(np.stack([C + [0, 0, -.02], C * .97 + [0, y * .03, -.13], C * .92 + [0, y * .08, -.26]]), "holo_fin", b, uv=np.stack(np.meshgrid(lin(0, 5, 14), lin(1, 0, 3)), -1)[..., ::-1], grad=lin(.2, 1, 3))   # 빛 잔상
            for e, n_ in ((C[0], C[1]), (C[-1], C[-2])): d = nrm(n_ - e); m.bar(e - d * .032, e + d * .012, .042, .042, "frame", b, line=.005)      # 검은 전극
    for g, b in ((1, "wl"), (-1, "wr")):                                # 획을 붙들던 뒤판 조각
        m.bar((g * .04, y + .16, -.035), pt(g * .33, .17), .03, .016, "frame", b, line=.004); m.bar((g * .04, y - .15, -.035), pt(g * .30, -.20), .03, .016, "frame", b, line=.004)
    m.sweep([(0, y + .21, -.02), (0, y + .15, -.02), (0, y - .14, -.02), (0, y - .20, -.02)], [(.030, .030), (.042, .042), (.042, .042), (.030, .030)], "toon", "root", 6, (1, 0, 0), col="frame", flat=True, caps=True, line=.007)   # 경첩 기둥
    m.sweep([(0, y + .085, -.005), (0, y, -.005), (0, y - .085, -.005)], [(.030, .035), (.058, .062), (.030, .035)], "Main", "root", 14, caps=True, grad=.1, scale=(-5, 8)); m.ball((0, y, .030), (.026, .040, .026), "root", "core", 10); m.ring((0, y, -.005), .066, .009, "root", N=18, grad=1)
    cable(m, [(0, y - .20, -.03), (.03, y - .32, -.07), (-.02, y - .40, -.18), (.04, y - .45, -.28)], "tail", .010)
    fl = lambda t, k, f=1, o=0: {"wl": dict(r=[("y", o + k * sin(2 * pi * f * t)), ("z", .18 * k * cos(2 * pi * f * t))]), "wr": dict(r=[("y", -o - k * sin(2 * pi * f * t)), ("z", -.18 * k * cos(2 * pi * f * t))]), "tail": dict(r=[("x", .3 * k * sin(2 * pi * f * t - 1))])}
    m.phys = dict(hz=7.0, z=.50, soft={'tail': 3.6}, sway=.40, drift=.06)
    m.anim("Idle", 1.8, lambda t: mix(fl(t, .22), {"root": dict(m=(0, .04 * sin(2 * pi * t), 0), r=[("z", .06 * sin(2 * pi * t))])}))
    m.anim("Walking", .7, lambda t: mix(fl(t, .55), {"root": dict(m=(0, -.05 * cos(2 * pi * t), 0), r=[("x", .15), ("z", .10 * sin(2 * pi * t))])}))
    m.anim("Running", .4, lambda t: mix(fl(t, .70), {"root": dict(m=(0, -.05 * cos(2 * pi * t), 0), r=[("x", .35)])}))
    m.anim("Punch", .45, lambda t: mix(fl(t, .1, 1, -.95 * sin(pi * t) ** 2), {"root": dict(r=[("x", .5 * sin(pi * t) ** 2)], m=(0, 0, .30 * sin(pi * t) ** 2))}))
    m.anim("Jump", .5, lambda t: mix(fl(t, .05, 4, .75 * ss(t * 2)), {"root": dict(m=(.008 * sin(20 * pi * t), .06 * ss(t * 2), -.10 * ss(t * 2)))}))
    m.anim("Death", .7, lambda t: {"wl": dict(r=[("z", -.9 * ss(t)), ("y", .3 * ss(t))]), "wr": dict(r=[("z", .7 * ss(t)), ("y", -.4 * ss(t))]), "root": dict(r=[("x", -1.25 * ss(t * 1.2))], m=(0, -.33 * bounce(t), 0)), "tail": dict(r=[("x", 1.0 * ss(t))])})
    return m


# ═════════ 2. 추격 — 떠도는 연등 ═════════
def lantern():
    """야시장 처마에 줄줄이 달렸던 전광 연등. 줄이 끊긴 뒤 사슬째 물결치며 따라온다. 얼굴 자리에는 깨진 간판 글자"""
    y = 1.0; bz = (.12, -.18, -.46, -.72, -.98); m = Model("mob_lantern", [("root", None, (0, y, .5))] + [(f"b{i}", f"b{i-1}" if i else "root", (0, y, z)) for i, z in enumerate(bz)] + [("finl", "root", (.30, y, .42)), ("finr", "root", (-.30, y, .42)), ("frame", "b0", (0, y, -.03))] + [(f"tas{i}", b, (0, y - r, z)) for i, (b, r, z) in enumerate((("root", .40, .50), ("b1", .29, -.18), ("b3", .19, -.72)))])
    for i, b in enumerate(["root", "b0", "b1", "b2", "b3", "b4"]): m.tube([(0, y, .5 - .25 * i), (0, y, .25 - .25 * i)], .016, b, "tube", n=3, grad=1)          # 가운데 줄: 마디마다 따로 있어야 등이 떨어져 나갈 때 고무줄처럼 늘어나지 않는다
    LN = (("root", .50, .36, .27, 0), ("b1", -.18, .26, .19, 1), ("b3", -.72, .165, .125, 2))
    for b, z, R, hw, k in LN:                                           # 등 셋: 살이 비치는 통 + 위아래 테
        q = lin(-1, 1, 19); ribs = 1 + .035 * np.cos(q * pi * 7); r = R * (1 - .52 * abs(q) ** 2.6) * ribs; m.sweep(np.stack([0 * q, y + 0 * q, z + hw * q], 1), np.stack([r * 1.04, r], 1), "Main", b, 28, scale=(-9, 14), grad=np.clip(.30 * k + .28 * (1 - q) / 2 * 1.4, 0, 1))
        m.ball((0, y, z), R * .30, b, "core", 12)
        for s in (1, -1): c = z + s * hw; rr = R * .52; m.sweep([(0, y, c - s * .02), (0, y, c + s * .035)], [(rr, rr), (rr * .86, rr * .86)], "toon", b, 8, col="frame", flat=True, caps=True, line=.008); m.ring((0, y, c - s * .012), rr * 1.04, .010, b, "hot" if k == 0 else "tube", ax="z", N=24, grad=1)
        for i in range(8):                                              # 바깥 살
            a = (i + .5) / 8 * 2 * pi; w = q[2:-2:2]; rr = R * (1 - .52 * abs(w) ** 2.6) * 1.05; m.tube(np.stack([np.sin(a) * rr * 1.04, y + np.cos(a) * rr, z + hw * w], 1), .0065, b, "toon", N=4, col="inner")
    # 얼굴 자리: 둥근 간판 — 깨진 글자 하나와 끊긴 네온 고리(눈·입 없음)
    z = .80; m.sweep([(0, y, z - .02), (0, y, z + .035)], [(.225, .225), (.215, .215)], "toon", "root", 10, col="inner", caps=True, flat=True, line=.009); m.ring((0, y, z + .04), .20, .015, "root", ax="z", N=32, arc=(.06, .80), grad=1); m.ring((0, y, z + .04), .20, .015, "root", ax="z", N=8, arc=(.86, .98), grad=0)
    m.plate([(-.115, -.13), (.115, -.13), (.115, .10), (.05, .13), (-.115, .13)], .006, "sign", "root", (0, y, z + .040), (1, 0, 0), uvbox=glyph_uv(1, 2)); m.tube([(-.13, y + .135, z + .05), (-.03, y + .03, z + .052), (-.05, y - .02, z + .052), (.06, y - .14, z + .05)], .004, "root", "toon", N=4, col="inner")   # 금
    for i in range(4): a = (i + .5) * pi / 2; m.bar((.20 * sin(a), y + .20 * cos(a), z - .10), (.225 * sin(a), y + .225 * cos(a), z + .03), .045, .035, "steel", "root", line=.005)
    # 등 아래로 늘어진 천 깃발 세 폭씩(옆으로 뻗으면 지느러미로 보여 아래로 내린다)
    for g, b in ((1, "finl"), (-1, "finr")):
        for j, (a, L) in enumerate(((.30, .58), (-.12, .66), (-.55, .50))):
            d = A(g * .22, -1, -.20 - .10 * j); t = lin(0, 1, 7); base = np.stack([g * (.27 + 0 * t), y - .20 + 0 * t, .66 - .15 * j - .11 * t], 1); tip = base + nrm(d) * L * .72 + np.outer(t, (0, .02, -.02)); m.fan(base, tip, b, bow=(0, .06, 0), ribs=5, rows=9, grad=(.35, 1)); m.tube([base[0], base[0] + nrm(d) * L * .70], .008, b, "toon", N=5, col="steel", n=3)
    for b, q0, L in (("root", .50, .30), ("b1", -.18, .22), ("b3", -.72, .15)):                                                     # 등마다 위에 달린 세로 깃발 간판
        R = {"root": .36, "b1": .26, "b3": .165}[b]; m.tag("flag" if b == "root" else None, 2, (0, y + R * .9, q0)); sign_blade(m, (0, y + R * .96, q0), (0, 1, -.42), (0, .42, 1), L, L * .52, {"root": 0, "b1": 3, "b3": 1}[b], b, rows=2, start=2, th=.03)
    m.tag()
    # 노리개 술
    for i, (b, R, z) in enumerate((("root", .36, .50), ("b1", .26, -.18), ("b3", .165, -.72))):
        k = R / .36; o = A(0, y - R, z); w = f"tas{i}"; m.tube([o, o + A(0, -.09 * k, 0)], .007, w, "toon", N=5, n=3, col="amber"); m.ball(o + A(0, -.11 * k, 0), .035 * k + .008, w, "toon", 10, col="amber", line=.005); m.ring(o + A(0, -.16 * k, 0), .034 * k, .008, w, "hot", ax="z", N=14)
        for j in range(5): a = j / 5 * 2 * pi; m.tube([o + A(.012 * sin(a), -.20 * k, .012 * cos(a)), o + A(.04 * k * sin(a), -.36 * k, .04 * k * cos(a) - .03), o + A(.03 * k * sin(a), -.50 * k, .03 * k * cos(a) - .09)], (.008, .008, .006, .003), w, n=4, N=5, grad=lin(.2, 1, 4))
    # 꼬리 = 끊어진 끈 네 가닥
    for i, a in enumerate((.7, 2.3, 3.9, 5.5)): d = A(sin(a), cos(a), 0); t = lin(0, 1, 12); C = np.stack([d[0] * (.05 + .20 * t) + .04 * np.sin(5 * t + i), y + d[1] * (.05 + .16 * t) + .05 * np.sin(4 * t + i), -.86 - .62 * t], 1); s_ = np.cross(d, (0, 0, 1)) * (.055 - .02 * t)[:, None]; m.grid(np.stack([C - s_, C, C + s_], 1), "holo_fin", (["b3", "b4"], t), uv=np.stack(np.meshgrid(lin(0, 2, 3), t), -1)[..., ::-1], grad=lin(.6, 1, 12))
    # 끌고 다니는 처마 틀 조각
    f = lambda p: rot(rot(np.array(p, float), "z", .22), "y", .18) + A(0, y + .02, -.03); c = [f(p) for p in ((-.40, -.36, 0), (.40, -.36, 0), (.40, .38, 0), (-.40, .38, 0))]; n = f((0, 0, 1)) - f((0, 0, 0))
    for i in (0, 2, 3): a, b = c[i], c[(i + 1) % 4]; d = nrm(b - a) * .035; b = b if i != 2 else a + (b - a) * .62; m.bar(a - d, b + d, .11, .05, "frame", "frame", up=np.cross(n, nrm(b - a)), line=.009); m.tube([a + (b - a) * .1 + n * .062, a + (b - a) * .9 + n * .062], .011, "frame", "hot", n=4); m.bar(a - n * .068, a + n * .068, .07, .07, "steel", "frame", up=(1, 1, 0), line=.006)
    cable(m, [c[1], c[1] + A(.05, -.14, -.12), c[1] + A(-.02, -.30, -.34), c[1] + A(.04, -.44, -.60)], "frame", .014); e = c[2] + (c[3] - c[2]) * .62; cable(m, [e, e + A(.02, .10, -.06), e + A(-.03, .04, -.22), e + A(.02, -.12, -.30)], "frame", .012)
    sw = lambda t, k, f=1: mix(swim(["b0", "b1", "b2", "b3", "b4"], .34 * k, .75, t, f, grow=.9), swim(["b0", "b1", "b2", "b3", "b4"], .14 * k, .75, t, f, axis="x", grow=.9, ph=1.5), {"finl": dict(r=[("z", .26 * k * sin(2 * pi * f * t))]), "finr": dict(r=[("z", -.26 * k * sin(2 * pi * f * t))]), "frame": dict(r=[("z", .10 * k * sin(2 * pi * f * t + 2))])}, {f"tas{i}": dict(r=[("x", .30 * k * sin(2 * pi * f * t - i)), ("z", .18 * k * cos(2 * pi * f * t - i))]) for i in range(3)})
    m.phys = dict(hz=3.6, z=.42, soft={'tas': 2.0, 'fin': 3.0, 'frame': 2.4}, sway=.40, drift=.035)
    m.anim("Idle", 2.6, lambda t: mix(sw(t, .6), {"root": dict(m=(0, .05 * sin(2 * pi * t), 0), r=[("z", .06 * sin(2 * pi * t))])}))
    m.anim("Walking", 1.1, lambda t: mix(sw(t, .95), {"root": dict(r=[("y", .10 * sin(2 * pi * t)), ("z", .08 * cos(2 * pi * t))], m=(0, .04 * sin(4 * pi * t), 0))}))
    m.anim("Running", .65, lambda t: mix(sw(t, 1.3), {"root": dict(r=[("y", .14 * sin(2 * pi * t)), ("x", .10)])}))
    m.anim("Punch", .55, lambda t: mix(sw(t, .8), {"root": dict(r=[("x", -.40 * sin(pi * min(1, t * 2.2)) + .40 * sin(pi * t)), ("z", .7 * sin(2 * pi * t))], m=(0, .10 * sin(pi * t), .45 * sin(pi * t) ** 2))}))
    m.anim("Jump", .7, lambda t: mix(sw(t, .4, 3), {"root": dict(r=[("x", -.35 * sin(pi * t))], m=(0, .10 * sin(pi * t), -.22 * sin(pi * t)), s=1 + .10 * sin(pi * t))}))
    m.anim("Death", 1.1, lambda t: mix({f"b{i}": dict(r=[("y", .24 * ss(t)), ("x", .05 * ss(t))]) for i in range(5)}, {"root": dict(r=[("z", .9 * ss(t * 1.2)), ("x", .15 * ss(t))], m=(0, -.60 * bounce(t), 0)), "finl": dict(r=[("z", -.6 * ss(t))]), "finr": dict(r=[("z", .5 * ss(t))]), "tas0": dict(r=[("x", 1.2 * ss(t)), ("z", -.8 * ss(t))])}))
    return m


# ═════════ 3. 돌진 — 잔상 폭주차 ═════════
def rush():
    """광고 속에서 뛰쳐나온 비행차. 너무 빨라 제 모습이 따라오지 못하고, 차체 잔상이 뒤에 겹겹이 끌린다"""
    y = .74; zs = (-.42, -.74, -1.04, -1.32); m = Model("mob_rush", [("root", None, (0, y, .2))] + [(f"b{i}", f"b{i-1}" if i else "root", (0, y, z)) for i, z in enumerate(zs)] + [(f"pod{n}{k}", "root", (g * .47, y - .06, z)) for n, g in (("l", 1), ("r", -1)) for k, z in ((0, .52), (1, -.18))] + [("trail", "root", (0, y, -.35))])
    HT = [(-.38, .03, .33, .17, .13), (-.15, .045, .37, .215, .16), (.20, .05, .385, .215, .16), (.55, .02, .37, .165, .14), (.85, -.02, .335, .105, .105), (1.06, -.05, .27, .055, .07), (1.12, -.055, .22, .03, .04)]
    t = np.array(HT); q = lin(0, 1, 9); V = lerp_tab(np.c_[lin(0, 1, len(t)), t], q); m.sweep(np.stack([0 * q, y + V[:, 1], V[:, 0]], 1), V[:, 2:], "toon", "root", 10, pw=3.4, col="frame", caps=True, line=.010, flat=True)
    hx = lambda z: np.interp(z, t[:, 0], t[:, 2]); hy = lambda z: np.interp(z, t[:, 0], t[:, 1] + t[:, 3])
    # 앞: 끝에서 끝까지 이어진 빛 띠 하나(눈·입으로 읽히지 않게 창살·전조등은 두지 않는다)
    a = lin(-1, 1, 15); fr = lambda k, dy, dz=0: np.stack([k * (.36 * np.sin(a * 1.25) / np.sin(1.25)), y + dy + 0 * a, .80 + .345 * np.cos(a * 1.25) ** .8 + dz], 1)
    m.sweep(fr(1, -.035, -.012), [(.030, .038)], "toon", "root", 8, (0, 1, 0), col="inner", caps=True, line=.006); m.tube(fr(1.01, -.035, .012), .017, "root", "hot", N=6); m.sweep(fr(1.0, -.100, -.03), [(.022, .040)], "toon", "root", 6, (0, 1, 0), col="frame", caps=True, line=.006)
    m.plate([(-.17, 0), (.17, 0), (.10, .36), (-.10, .36)], .018, "toon", "root", (0, y + .172, .60), (1, 0, 0), (0, -.36, 1), col="rust", line=.006); m.plate([(-.030, 0), (.030, 0), (.018, .36), (-.018, .36)], .022, "toon", "root", (0, y + .174, .60), (1, 0, 0), (0, -.36, 1), col="amber")   # 보닛 줄무늬
    m.tag("cab", 2, (0, y + .15, .1)); m.sweep([(0, y + .19, -.26), (0, y + .235, -.05), (0, y + .235, .20), (0, y + .165, .50)], [(.17, .05), (.235, .105), (.225, .10), (.15, .02)], "toon", "root", 18, pw=2.8, col="inner", caps=True, line=.008, tone=0); m.tube([(-.20, y + .20, .36), (0, y + .262, .33), (.20, y + .20, .36)], .009, "root", n=8, grad=1); m.tube([(0, y + .345, .06), (0, y + .325, -.18)], .007, "root", n=3, grad=0)
    m.tag()
    for g, n in ((1, "l"), (-1, "r")):
        m.tube([(g * (hx(z) + .006), y + .035, z) for z in (-.34, 0, .40, .78)], .011, "root", n=8, grad=lin(1, 0, 8)); m.bar((g * .355, y - .10, -.30), (g * .365, y - .10, .72), .05, .07, "grey", "root", line=.008)
        for z in (-.10, .02, .14): m.bar((g * .375, y + .10, z + .03), (g * .355, y + .155, z - .03), .05, .02, "inner", "root")
        for k, z in ((0, .52), (1, -.18)):                             # 떠 있게 하는 분사통 넷
            b = f"pod{n}{k}"; c = A(g * .50, y - .09, z); m.bar((g * .34, y - .04, z), (g * .45, y - .07, z), .13, .06, "steel", b, line=.006); m.sweep([c + A(0, 0, .19), c + A(0, 0, .13), c + A(0, 0, -.10), c + A(0, 0, -.19)], [(.055, .055), (.095, .095), (.105, .105), (.08, .08)], "toon", b, 12, pw=2.6, col="jacket", caps=True, line=.009, flat=True); m.ring(c + A(0, 0, -.195), .064, .014, b, "hot", "z", N=16); m.ball(c + A(0, 0, -.18), (.052, .052, .02), b, "core", 8); m.ring(c + A(0, -.10, 0), .060, .010, b, N=16, grad=1); m.plate([(-.06, 0), (.06, 0), (.045, .16), (-.045, .16)], .014, "toon", b, c + A(0, .10, -.08), (1, 0, 0), (0, -.12, 1), col="amber" if k == 0 else "grey", line=.005)
        c = A(g * .50, y - .09, -.40); m.tube([c, c + A(0, 0, -.6), c + A(0, 0, -1.35)], (.020, .010, .002), "trail", "hot")
        m.tag("wing", 3, (0, y + .13, -.24)); sign_blade(m, (g * .27, y + .13, -.24), (g * .16, 1, -.55), (0, .55, 1), .46, .20, 2 if g > 0 else 3, "root", rows=3, start=2, th=.035); m.tag()                         # 뒷날개 = 세로 간판 두 장
    m.tag("wing", 3); m.bar((-.34, y + .455, -.46), (.34, y + .455, -.46), .13, .025, "frame", "root", up=(0, 1, .2), line=.008); m.tube([(-.33, y + .455, -.535), (.33, y + .455, -.535)], .010, "root", "hot", n=3); m.tag()
    # 잔상 넷: 차체 껍데기가 격자 홀로그램으로 어긋나 겹친다(뒤로 갈수록 얇고 흐트러짐)
    for i, z in enumerate((-.56, -.84, -1.10, -1.33)):
        k = .97 - .10 * i; ox, oy = ((.03, .01), (-.055, .03), (.075, -.02), (-.09, .04))[i]; L = .36 - .045 * i; g_ = .25 + .25 * i; p = lin(0, 1, 5); m.sweep(np.stack([ox + 0 * p, y + .04 + oy + 0 * p, z + L * (p - .5)], 1), np.array([(.35, .19, .15), (.365, .205, .155), (.37, .21, .16), (.365, .205, .155), (.35, .19, .15)]) * k, "Main", f"b{i}", 26, pw=3.4, scale=(-3, 26), grad=g_)
        c_ = A(ox, y + .04 + oy, z); m.sweep([c_ + A(0, .20 * k, -L * .4), c_ + A(0, .235 * k, 0), c_ + A(0, .20 * k, L * .4)], np.array([(.17, .05), (.215, .095), (.20, .06)]) * k, "Main", f"b{i}", 16, scale=(-2, 12), grad=min(1, g_ + .15), caps=True)
        for g in (1, -1): u = lin(0, 1, 5); base = np.stack([ox + g * .37 * k + 0 * u, y + .06 - .13 * u + oy, z + .06 - 0 * u], 1); m.fan(base, base + [g * .05, 0, -.30 + .03 * i], f"b{i}", ribs=3, rows=6, grad=(g_, 1)); e = c_ + A(g * .47 * k, -.12, 0); m.ring(e, .085 * k, .008, f"b{i}", ax="z", N=16, grad=1)
    cable(m, [(.1, y - .13, -.1), (.14, y - .30, -.22), (.10, y - .42, -.46), (.16, y - .52, -.65)], "root", .012)
    aft = lambda t, k, f=1, s=0: mix(swim(["b0", "b1", "b2", "b3"], .13 * k, .6, t, f, grow=1), {f"b{i}": dict(m=(.05 * k * sin(2 * pi * f * t * (i + 1) + i), .02 * k * cos(2 * pi * f * t + i), -.10 * s)) for i in range(4)})
    pods = lambda x: {f"pod{n}{k}": dict(r=[("x", x)]) for n in "lr" for k in (0, 1)}; tr = lambda s: {"trail": dict(s=s)}
    m.phys = dict(hz=5.0, z=.45, soft={'b': 3.4}, sway=.35, drift=.02)
    m.anim("Idle", 2.0, lambda t: mix(aft(t, .6), tr(.35), pods(.10 * sin(2 * pi * t)), {"root": dict(m=(0, .035 * sin(2 * pi * t), 0), r=[("z", .025 * sin(2 * pi * t))])}))
    m.anim("Walking", .9, lambda t: mix(aft(t, .9, 1, .3), tr(.6), pods(.15), {"root": dict(r=[("y", .07 * sin(2 * pi * t)), ("z", .08 * sin(2 * pi * t))])}))
    m.anim("Running", .36, lambda t: mix(aft(t, .8, 1, 1.5), tr(1.25 + .1 * sin(4 * pi * t)), pods(.35), {"root": dict(r=[("x", .05)], m=(0, -.10, 0))}))
    m.anim("Punch", .5, lambda t: mix(aft(t, 1, 1, sin(pi * t)), tr(.9), {"root": dict(r=[("x", -.16 * sin(2 * pi * t)), ("y", .5 * sin(2 * pi * t) * sin(pi * t))], m=(0, 0, .35 * sin(pi * t) ** 2))}))
    m.anim("Jump", .8, lambda t: mix(aft(t, .5, 3, -1.0 * sin(pi * t)), tr(.4 + .9 * t), pods(-.3 * sin(pi * t)), {"root": dict(r=[("x", -.13 * sin(pi * t))], m=(.012 * sin(24 * pi * t), .03, -.30 * sin(pi * t)))}))
    m.anim("Death", .9, lambda t: mix(aft(t, .4 * (1 - t), 1, -1.4 * ss(t)), tr(.02 + .5 * (1 - ss(t * 2))), {"podl0": dict(r=[("z", .5 * ss(t))]), "podr1": dict(r=[("z", -.7 * ss(t))]), "root": dict(r=[("z", .28 * ss(t)), ("x", .14 * ss(t))], m=(0, -.42 * bounce(t), 0))}))
    return m


# ═════════ 4. 원거리 — 전광 연꽃 ═════════
def petal(m, c, az, r0, L, wd, lift, w, curl=.5, cup=.25, grad=(.1, 1), ribs=6, rows=12, cols=9):
    """꽃잎 한 장: 밑동 c 에서 az 방향으로, lift(라디안) 만큼 들려 자란다. 끝은 뾰족하고 가장자리가 오므라든다"""
    t = lin(0, 1, rows); u = lin(-1, 1, cols); W = wd * (np.sin(pi * np.clip(t, 0, 1) ** .72) ** .8 * .92 + .10 * (1 - t)); a = lift + curl * (t - .35) * -1; dr = np.append(0, np.cumsum(np.cos(a[1:]) * L / (rows - 1))); dy = np.append(0, np.cumsum(np.sin(a[1:]) * L / (rows - 1)))
    G = np.zeros((rows, cols, 3)); nx, ny = -np.sin(a), np.cos(a); k = cup * (u[None] ** 2) * W[:, None]
    rr = r0 + dr[:, None] + nx[:, None] * k; G[..., 1] = c[1] + dy[:, None] + ny[:, None] * k; sx = u[None] * W[:, None]; ca, sa = cos(az), sin(az)
    G[..., 0] = c[0] + rr * sa + sx * ca; G[..., 2] = c[2] + rr * ca - sx * sa
    uv = np.stack(np.meshgrid((u + 1) / 2 * ribs, t), -1)[..., ::-1]; m.grid(G, "holo_fin", w, uv=uv, grad=lin(*grad, rows))


def lotus():
    """투영기 위에 핀 연꽃. 꽃잎을 오므렸다 펴며 쏜다. 떨어져 나온 전광판 조각이 연잎처럼 돈다"""
    y = .62; lay = ((8, .12, .52, .155, .32, "o"), (8, .09, .50, .135, .80, "n"), (5, .05, .40, .105, 1.18, "i")); bones = [("root", None, (0, y, 0)), ("bloom", "root", (0, y + .10, 0)), ("core", "bloom", (0, y + .32, 0)), ("orbit", "root", (0, y - .05, 0))]
    for n, r, *_, k in lay:
        for i in range(n): a = (i + (.5 if k == "n" else 0)) / n * 2 * pi; bones.append((f"{k}{i}", "bloom", (r * sin(a), y + .10, r * cos(a))))
    m = Model("mob_lotus", bones)
    # 투영기
    q = [(y - .22, .10), (y - .19, .17), (y - .10, .225), (y - .02, .235), (y + .03, .20)]; m.sweep([(0, a, 0) for a, _ in q], [(r, r) for _, r in q], "toon", "root", 8, col="frame", flat=True, caps=True, line=.009)
    m.sweep([(0, y + .03, 0), (0, y + .075, 0)], [(.165, .165), (.15, .15)], "toon", "root", 16, col="grey", caps=True, line=.006); m.ring((0, y + .08, 0), .135, .014, "root", N=24, grad=1); m.ring((0, y - .06, 0), .238, .013, "root", N=32, grad=.6)
    m.sweep([(0, y - .22, 0), (0, y - .27, 0)], [(.07, .07), (.05, .05)], "toon", "root", 10, col="steel", caps=True, line=.006); m.ball((0, y - .275, 0), (.04, .025, .04), "root")
    for i in range(4):
        a = (i + .5) * pi / 2; d = A(sin(a), 0, cos(a)); o = A(0, y - .12, 0); m.bar(o + d * .20, o + d * .36 + A(0, -.05, 0), .05, .05, "steel", "root"); m.bar(o + d * .36 + A(0, -.04, 0), o + d * .42 + A(0, -.32, 0), .055, .04, "frame", "root", taper=.3, line=.007); m.ball(o + d * .36 + A(0, -.045, 0), .038, "root", "toon", 10, col="grey", line=.005)
        m.tube([o + d * .235 + A(0, .05, 0), o + d * .245 + A(0, -.03, 0)], .012, "root", "hot", n=2)
    for n, r, L, wd, lift, k in lay:
        for i in range(n):
            a = (i + (.5 if k == "n" else 0)) / n * 2 * pi; petal(m, (0, y + .10, 0), a, r, L, wd, lift, f"{k}{i}", curl=.62 if k == "o" else .35, cup=.42, grad=(.75, 0) if k == "o" else (.9, .12) if k == "n" else (1, .3), ribs=7)
    m.ball((0, y + .32, 0), .085, "core", "core", 14); m.ring((0, y + .32, 0), .12, .010, "core", N=24, grad=1); m.ring((0, y + .32, 0), .12, .010, "core", ax="x", N=24, grad=1)
    for i in range(9): a = i / 9 * 2 * pi; r = .065; p = [(r * sin(a), y + .12, r * cos(a)), (r * 1.6 * sin(a), y + .28, r * 1.6 * cos(a)), (r * 1.9 * sin(a), y + .40, r * 1.9 * cos(a))]; m.tube(p, .005, "bloom", n=5, grad=1); m.ball(p[2], .014, "bloom", "hot", 6)
    for i in range(3):                                                  # 전광판 조각 연잎
        a = i / 3 * 2 * pi + .4; d = A(sin(a), 0, cos(a)); s = A(cos(a), 0, -sin(a)); o = d * .66 + A(0, y - .12 + .05 * i, 0); q = [(-.15, -.10), (.12, -.13), (.17, .08), (-.02, .14), (-.16, .06)]; tl = nrm(d + A(0, .25, 0)); m.plate(q, .03, "toon", "orbit", o, s, tl, col="frame", line=.007); m.plate([(x * .8, z * .8) for x, z in q], .005, "sign", "orbit", o + np.cross(s, tl) * .018, s, tl, uvbox=(i / 8 + .012, .1, i / 8 + .11, .32)); m.plate([(x * .8, z * .8) for x, z in q], .005, "sign", "orbit", o - np.cross(s, tl) * .018, -s, tl, uvbox=(i / 8 + .012, .1, i / 8 + .11, .32))
    cable(m, [(.05, y - .2, -.05), (.10, y - .36, -.14), (.02, y - .46, -.26), (.10, y - .55, -.38)], "root", .010)

    def op(o, n_, i_, rip=0.0, t=0.0):                                  # + = 오므림, − = 활짝
        d = {}
        for (n, *_, k), v in zip(lay, (o, n_, i_)):
            for i in range(n): a = (i + (.5 if k == "n" else 0)) / n * 2 * pi; d[f"{k}{i}"] = dict(r=[((cos(a), 0, -sin(a)), -v - rip * sin(2 * pi * (t + i / n)))])
        return d
    fl = lambda t, k=1: {"root": dict(m=(0, .045 * k * sin(2 * pi * t), 0)), "orbit": dict(r=[("y", 2 * pi / 3 * t)])}
    m.phys = dict(hz=3.6, z=.40, soft={'o': 2.6, 'n': 3.4, 'orbit': 3.0}, sway=.55, drift=.035)
    m.anim("Idle", 3.0, lambda t: mix(op(0, 0, 0, .06, t), fl(t), {"bloom": dict(r=[("y", 2 * pi / 8 * t)]), "core": dict(s=1 + .08 * sin(4 * pi * t))}))
    m.anim("Walking", 1.4, lambda t: mix(op(.10, .06, 0, .09, t), fl(t), {"root": dict(r=[("x", .16)]), "bloom": dict(r=[("y", 2 * pi / 8 * t)])}))
    m.anim("Running", .9, lambda t: mix(op(.35, .25, .1, .08, t), fl(t), {"root": dict(r=[("x", .32)])}))
    m.anim("Jump", .8, lambda t: mix(op(.95 * ss(t * 1.6), .55 * ss(t * 1.6), .25 * ss(t * 1.6)), fl(t, 0), {"root": dict(m=(.008 * sin(20 * pi * t), -.05 * ss(t), 0)), "core": dict(s=1 + .6 * ss(t))}))
    m.anim("Punch", .6, lambda t: (lambda k: mix(op(-.42 * k, -.50 * k, -.55 * k), fl(t, 0), {"bloom": dict(r=[("x", .45 * k)]), "core": dict(s=1 + .7 * k), "root": dict(m=(0, 0, -.14 * k))}))(sin(pi * min(1, t * 1.15)) ** .6 if t < .87 else 0))
    m.anim("Death", 1.0, lambda t: mix(op(-.75 * ss(t), -1.0 * ss(t), -1.2 * ss(t)), {"root": dict(r=[("z", .35 * ss(t))], m=(0, -.14 * bounce(t), 0)), "core": dict(s=1 - .8 * ss(t)), "orbit": dict(m=(0, -.32 * bounce(min(1, t * 1.1)), 0))}))
    return m


# ═════════ 5. 엘리트 — 투영 거인 ═════════
def giant():
    """탑에 서 있던 거대 광고 인물. 투영 고리에 갇혀 있고 허리 아래는 조각나 흩어진다"""
    X = lambda n, p, c, g: [(f"arm{n}", p, (g * .47, 2.13, 0)), (f"fore{n}", f"arm{n}", (g * .74, 1.62, .06)), (f"hand{n}", f"fore{n}", (g * .84, 1.10, .26))]
    m = Model("mob_giant", [("root", None, (0, .3, 0)), ("waist", "root", (0, 1.15, 0)), ("chest", "waist", (0, 1.55, 0)), ("head", "chest", (0, 2.36, .02))] + X("l", "chest", 0, 1) + X("r", "chest", 0, -1) + [("ring1", "root", (0, .75, 0)), ("ring2", "root", (0, 1.45, 0)), ("ring3", "root", (0, 2.2, 0)), ("shard", "chest", (0, 1.9, -.4))])
    g_ = lambda n: (-n, 16)
    # 몸통(가슴 넓은 역삼각) — 단면 u: 앞(-Z 쪽이 위 반폭)
    s = lin(0, 1, 20); ab = lerp_tab([(0, .15, .10, .11), (.22, .185, .12, .14), (.45, .29, .16, .20), (.68, .42, .20, .26), (.84, .45, .20, .24), (.94, .33, .15, .16), (1, .13, .09, .09)], s); P = np.stack([0 * s, 1.18 + 1.13 * s, 0 * s], 1); m.tag("torso", 2, (0, 1.9, 0))
    m.sweep(P, ab, "Main", (["waist", "chest", "chest"], s), 28, pw=2.5, scale=g_(17), caps=True, grad=np.clip(.9 - 1.5 * s, 0, 1))
    m.plate([(0, -.10), (.085, 0), (0, .12), (-.085, 0)], .05, "toon", "chest", (0, 1.95, .265), (1, 0, 0), col="frame", line=.008); m.plate([(0, -.065), (.055, 0), (0, .08), (-.055, 0)], .03, "core", "chest", (0, 1.95, .29), (1, 0, 0))
    # 조각난 허리: 간격이 벌어지는 원판
    m.tag("disc", 3, (0, .9, 0))
    for i in range(7): y = 1.10 - i * .105 - .004 * i * i; r = .155 - .012 * i; o = (.035 * sin(i * 2.4), 0, .025 * cos(i * 1.7)); m.sweep([(o[0], y, o[2]), (o[0], y - .055 + .004 * i, o[2])], [(r, r * .75)] * 2, "Main", (["root", "waist"], [1 - i / 6] * 2), 20, scale=g_(1), caps=True, grad=.75 + .04 * i, pw=2.4)
    m.tag()
    # 머리 자리: 사람 얼굴 대신 깨진 조각 다섯이 심을 둘러싼 왕관
    m.ball((0, 2.50, .03), (.075, .10, .075), "head", "core", 10)
    for x, y, z_, dx, dy, L, wd in ((0, 2.62, -.02, 0, 1, .62, .11), (.15, 2.54, 0, .45, 1, .46, .085), (-.15, 2.54, 0, -.45, 1, .46, .085), (.12, 2.42, .10, .8, .15, .24, .07), (-.12, 2.42, .10, -.8, .15, .24, .07)): m.spike((x, y, z_), (dx, dy, -.18), L, wd, "head", tw=.8)
    # 팔: 어깨 뽕·윗팔·아랫팔·손이 서로 떨어져 떠 있다
    for g, n in ((1, "l"), (-1, "r")):
        L = lambda p0, p1, tab, w, sc, gr, N=18, pw=2.4: (lambda t, v: m.sweep(np.outer(1 - t, A(*p0)) + np.outer(t, A(*p1)), v, "Main", w, N, pw=pw, scale=g_(sc), caps=True, grad=gr))(lin(0, 1, 12), lerp_tab(tab, lin(0, 1, 12)))
        L((g * .42, 2.27, 0), (g * .68, 1.97, .01), [(0, .12, .13), (.35, .225, .235), (.8, .22, .22), (1, .14, .14)], "arm" + n, 5, .05); m.ring((g * .575, 2.05, .005), .001, .0005, "arm" + n)
        L((g * .635, 1.93, .02), (g * .74, 1.66, .05), [(0, .09, .095), (.4, .105, .11), (1, .075, .08)], "arm" + n, 5, .35)
        L((g * .75, 1.58, .07), (g * .835, 1.17, .22), [(0, .08, .085), (.25, .14, .145), (.7, .15, .15), (1, .115, .11)], "fore" + n, 7, lin(.45, .85, 12), pw=3)
        for k in (.30, .78): c = A(g * .75, 1.58, .07) * (1 - k) + A(g * .835, 1.17, .22) * k; d = nrm(A(g * .085, -.41, .15)); T_, S_, U_ = frames([c, c + d * .05]); t = lin(0, 2 * pi, 25); R = .162 if k > .5 else .152; m.tube([c + S_[0] * R * sin(x) + U_[0] * R * cos(x) for x in t], .011, "fore" + n, N=5, caps=False, grad=1)
        for x, z_, dz, L in ((.85, .28, .10, .52), (.92, .36, .45, .40), (.80, .20, -.25, .40)): m.spike((g * x, 1.02, z_), (g * .12, -1, dz), L, .085, "hand" + n, tw=.8)      # 손가락 대신 칼날 조각 셋
        m.spike((g * .60, 2.30, -.02), (g * .75, .8, -.15), .42, .12, "arm" + n, tw=.8); m.spike((g * .46, 2.36, -.10), (g * .35, 1, -.3), .32, .09, "arm" + n, tw=.8)              # 어깨에 솟은 조각
    # 투영 고리 셋(끊긴 고리 + 눈금)
    for b, y, R in (("ring1", .75, .62), ("ring2", 1.45, 1.06), ("ring3", 2.2, .86)):
        m.ring((0, y, 0), R, .012, b, N=40, n=5, arc=(.03, .72), grad=.7); m.ring((0, y - .045, 0), R * 1.02, .005, b, N=40, n=4, arc=(.10, .95), grad=1)
        for i in range(0, 24): t = 2 * pi * (.04 + .68 * i / 24); d = A(sin(t), 0, cos(t)); m.bar(d * R + A(0, y - .035, 0), d * R + A(0, y - (.10 if i % 4 else .15), 0), .008, .008, None, b, mat="tube", line=0, grad=1)
        t = 2 * pi * .72; d = A(sin(t), 0, cos(t)); m.bar(d * R + A(0, y - .06, 0), d * R + A(0, y + .06, 0), .07, .06, "frame", b, line=.007)
    # 투영기 바닥(무거운 원통 + 발 셋)
    q = [(.02, .40), (.08, .47), (.18, .47), (.24, .39), (.27, .30)]; m.sweep([(0, y, 0) for y, _ in q], [(r, r) for _, r in q], "toon", "root", 12, col="frame", flat=True, caps=True, line=.011); m.ring((0, .275, 0), .24, .018, "root", N=32, grad=1); m.ring((0, .13, 0), .475, .014, "root", "hot", N=36); m.sweep([(0, .27, 0), (0, .29, 0)], [(.20, .20), (.17, .17)], "core", "root", 18, caps=True)
    m.sweep([(0, .30, 0), (0, .62, 0)], [(.18, .18), (.34, .34)], "holo_fin", "root", 24, grad=(1, .8), scale=(.75, 12))
    for i in range(3): t = 2 * pi * (i / 3 + 1 / 6); d = A(sin(t), 0, cos(t)); m.bar(d * .42 + A(0, .13, 0), d * .70 + A(0, .06, 0), .20, .11, "grey", "root", taper=.7, line=.009); m.bar(d * .66 + A(0, .10, 0), d * .80 + A(0, .02, 0), .22, .05, "frame", "root", line=.008); s_ = A(cos(t), 0, -sin(t)); m.tube([d * .46 + s_ * .05 + A(0, .20, 0), d * .68 + s_ * .035 + A(0, .125, 0)], .010, "root", "hot", n=2)
    # 등 뒤에 떠 있는 깨진 전광판(망토처럼)
    for i, (x, y, w_, h, r, c) in enumerate(((.42, 1.75, .30, .95, -.22, 1), (-.42, 1.70, .30, 1.05, .22, 0), (.80, 1.95, .22, .70, -.42, 3), (-.80, 1.92, .22, .62, .42, 2), (0, 1.55, .26, .60, 0, 0))): sign_blade(m, (x, y - h * .5, -.40 - .06 * abs(x)), (sin(-r), cos(r), -.10), (cos(r), 0, .35 * np.sign(x)), h, w_, c, "shard", th=.04, rows=max(3, round(h * 6.5)), start=i % 2)
    cable(m, [(.15, .15, -.44), (.30, .06, -.75), (.10, .03, -1.05), (.32, .03, -1.3)], "root", .018)
    rg = lambda t, k=1: {"ring1": dict(r=[("y", 2 * pi * t * k)]), "ring2": dict(r=[("x", .10 * sin(2 * pi * t)), ("y", -2 * pi * t * k)]), "ring3": dict(r=[("z", .08 * sin(2 * pi * t + 1)), ("y", 2 * pi * t * k)])}
    br = lambda t, k=1: {"waist": dict(m=(0, .035 * k * sin(2 * pi * t), 0)), "chest": dict(r=[("x", .03 * k * sin(2 * pi * t))]), "shard": dict(m=(0, .04 * sin(2 * pi * t + 1), 0)), "head": dict(r=[("y", .10 * k * sin(2 * pi * t))])}
    arm = lambda n, x=0, z=0, e=0, y=0, h=0: {f"arm{n}": dict(r=[("z", z * (1 if n == "l" else -1)), ("y", y * (1 if n == "l" else -1)), ("x", x)]), f"fore{n}": dict(r=[("x", e)]), f"hand{n}": dict(r=[("x", h)])}
    m.phys = dict(hz=2.4, z=.52, soft={'hand': 2.0, 'shard': 1.6, 'head': 3.0}, sway=.30, drift=.012, settle=.7)
    m.anim("Idle", 4.0, lambda t: mix(br(t), rg(t), arm("l", .05 * sin(2 * pi * t), .06, -.1), arm("r", -.05 * sin(2 * pi * t), .06, -.1)))
    m.anim("Walking", 1.5, lambda t: mix(br(t, 1.5), rg(t), {"waist": dict(r=[("x", .16), ("z", .05 * sin(2 * pi * t))]), "head": dict(r=[("x", -.12)])}, arm("l", -.35 * sin(2 * pi * t), .10, -.45), arm("r", .35 * sin(2 * pi * t), .10, -.45)))
    m.anim("Running", .9, lambda t: mix(br(t, 2), rg(t), {"waist": dict(r=[("x", .38), ("z", .08 * sin(2 * pi * t))]), "head": dict(r=[("x", -.30)])}, arm("l", -.7 * sin(2 * pi * t), .15, -.8), arm("r", .7 * sin(2 * pi * t), .15, -.8)))
    m.anim("Jump", .9, lambda t: (lambda k: mix(rg(t), {"waist": dict(r=[("x", -.22 * k)], m=(.006 * sin(22 * pi * t), .10 * k, 0)), "head": dict(r=[("x", .12 * k)]), "shard": dict(m=(0, .12 * k, -.10 * k))}, arm("l", -2.5 * k, .35 * k, -.5 * k), arm("r", -2.5 * k, .35 * k, -.5 * k)))(ss(t * 1.5)))
    m.anim("Punch", .7, lambda t: (lambda k, d: mix(rg(t), {"waist": dict(r=[("x", -.22 * k + .55 * d)], m=(0, .10 * k - .18 * d, .12 * d)), "head": dict(r=[("x", -.3 * d)])}, arm("l", -2.5 * k - .75 * d, .35 * k, -.5 * k - .1 * d), arm("r", -2.5 * k - .75 * d, .35 * k, -.5 * k - .1 * d)))((1 - ss(t * 3)), ss(t * 3) * (1 - ss(t * 2 - 1))))
    m.anim("Death", 1.2, lambda t: (lambda k: mix({"waist": dict(r=[("x", .55 * k), ("z", .12 * k)], m=(0, -.50 * bounce(t, .5, .06), 0)), "head": dict(r=[("x", .55 * k)]), "ring1": dict(m=(0, -.35 * k, 0)), "ring2": dict(r=[("x", .14 * k)], m=(0, -1.05 * bounce(min(1, t * 1.15), .5, .08), 0)), "ring3": dict(r=[("z", .3 * k)], m=(0, -.9 * bounce(t, .6, .08), 0)), "shard": dict(r=[("x", -.25 * k)], m=(0, -.3 * k, 0))}, arm("l", -.45 * k, .10 * k, .2 * k), arm("r", -.45 * k, .10 * k, .2 * k)))(ss(t)))
    return m


# ═════════ 6. 보스 — 간판 용 ═════════
def dragon():
    """거리의 세로 간판이 통째로 등지느러미가 된 용. 끊긴 목걸이 전선, 앞발에 홀로그램 구슬"""
    KP = [(2.05, 1.15, -1.75), (1.45, .55, -2.25), (.2, .42, -2.15), (-1.15, .42, -1.55), (-1.75, .46, -.25), (-1.05, .55, 1.0), (.35, .72, 1.25), (1.55, 1.02, .35), (1.50, 1.60, -.80), (.45, 2.05, -1.40), (-.75, 2.55, -1.10), (-1.05, 3.20, -.35), (-.55, 3.82, .05), (0, 4.20, .62)]
    NR = 132; P = curve(KP, NR); s = lin(0, 1, NR); nb = 16; T, Sd, U = frames(P, (0, 0, 1))
    # 등이 늘 바깥·위를 보게: 이어온 축 대신 위쪽을 기준으로 다시 잡고, 목에서는 뒤쪽(-Z)이 등
    ref = np.where(s[:, None] < .60, A(0, 1, 0)[None], A(0, .35, -1)[None]); ref = np.stack([np.convolve(np.pad(ref[:, k], 12, "edge"), np.ones(25) / 25, "valid") for k in range(3)], 1); U = nrm(ref - T * (ref * T).sum(1, keepdims=True)); Sd = np.cross(U, T)
    ti = 5; J = lambda i: P[int(round(np.clip((i if i >= ti else i + 1) / nb, 0, 1) * (NR - 1)))]
    bones = [("root", None, tuple(J(ti)))] + [(f"s{i}", "root" if i == ti else f"s{i-1}", tuple(J(i))) for i in range(ti, nb)] + [(f"s{i}", "root" if i == ti - 1 else f"s{i+1}", tuple(J(i))) for i in range(ti - 1, -1, -1)]
    H = P[-1]; hd = A(0, 4.27, .70); at = lambda q: int(round(q * (NR - 1)))
    bones += [("head", f"s{nb-1}", tuple(H)), ("jaw", "head", tuple(hd + A(0, -.12, .10)))] + [(f"{w}{n}", p, tuple(hd + A(g * .22, dy, dz))) for n, g in (("l", 1), ("r", -1)) for w, p, dy, dz in (("wh", "head", .0, .85),)] + [(f"wt{n}", f"wh{n}", tuple(hd + A(g * .62, .10, .95))) for n, g in (("l", 1), ("r", -1))]
    sb = lambda q: f"s{min(nb - 1, int(q * nb))}"
    ap = {n: P[at(.83)] + Sd[at(.83)] * g * .27 - U[at(.83)] * .10 for n, g in (("l", 1), ("r", -1))}
    el = {"l": ap["l"] + A(.68, -.40, .28), "r": ap["r"] + A(-.42, -.50, .22)}; ha = {"l": el["l"] + A(.30, .20, .66), "r": el["r"] + A(.02, -.30, .68)}
    if (ap["l"] - ap["r"])[0] < 0: ap["l"], ap["r"] = ap["r"], ap["l"]; el = {"l": ap["l"] + A(.68, -.40, .28), "r": ap["r"] + A(-.42, -.50, .22)}; ha = {"l": el["l"] + A(.30, .20, .66), "r": el["r"] + A(.02, -.30, .68)}
    for n in "lr": bones += [(f"arm{n}", sb(.83), tuple(ap[n])), (f"fore{n}", f"arm{n}", tuple(el[n])), (f"hand{n}", f"fore{n}", tuple(ha[n]))]
    orb = ha["l"] + A(.02, .42, .04); bones += [("orb", "handl", tuple(orb)), ("orbr", "orb", tuple(orb))]
    m = Model("mob_dragon", bones); SB = [f"s{i}" for i in range(nb)]
    # 몸통: 등은 비늘(분홍), 배는 판(하늘)
    rad = lerp_tab([(0, .035), (.06, .09), (.18, .19), (.36, .315), (.55, .375), (.72, .36), (.86, .325), (.95, .295), (1, .30)], s)[:, 0]; N = 32; ph = np.arange(N) / N * 2 * pi
    G = P[:, None] + rad[:, None, None] * (Sd[:, None] * np.sin(ph)[None, :, None] * .92 + U[:, None] * np.cos(ph)[None, :, None]); belly = np.clip((-np.cos(ph) - .55) * 5, 0, 1); gr = np.maximum(np.clip(1 - s * 3.2, 0, 1)[:, None], belly[None] * .95)
    uv = np.stack(np.meshgrid(lin(0, 1, N + 1) * 18, s * 86), -1)[..., ::-1]; m.grid(G, "Main", (SB, s), True, uv=uv, grad=gr, caps=True)
    for i in range(6, NR - 4, 3):                                       # 배 마디 선
        a = lin(-.95, .95, 9) + pi; m.tube(P[i] + rad[i] * 1.012 * (np.outer(np.sin(a), Sd[i]) * .92 + np.outer(np.cos(a), U[i])), .013 * (rad[i] / .36) ** .5, (SB, np.full(9, s[i])), N=4, caps=False, grad=1)
    # 등지느러미 = 세로 간판. 사이사이 갈기
    k = 0
    for q in np.append(lin(.09, .47, 8), lin(.53, .87, 7)):
        i = at(q); h = 1.0 * (.32 + .68 * sin(pi * min(1, q * 1.12)) ** .8) * (.92 if k % 2 else .66); h *= 1.32; d = nrm(U[i] - T[i] * .30); m.tag(f"fin{k}", (5, 3, 4, 2)[k % 4] if k not in (4, 9) else 2, P[i] + U[i] * rad[i] * .8); sign_blade(m, P[i] + U[i] * rad[i] * .82, d, T[i] + d * .30, h, .18 + .15 * h, (1, 2, 0, 1, 3)[k % 5] + 4 * (k % 2), (SB, None) if 0 else sb(q), th=.045, rows=max(2, round(h * 7)), start=k % 3); k += 1
    m.tag("mane", 3)
    for q in lin(.10, .93, 26):
        i = at(q); th = lin(-1, 1, 5); d = nrm(U[i] - T[i] * .9); b = P[i] + U[i] * rad[i] * .93 + np.outer(th * .10, T[i]); m.fan(b, b * .25 + (P[i] + U[i] * rad[i] * .93) * .75 + d * (.20 + .16 * rad[i] / .36), sb(q), ribs=3, rows=5, grad=(.6, 1))
    m.tag(); i = at(.03); th = lin(-1, 1, 11)                                     # 꼬리 끝 불꽃 술
    for ax in (U[i], Sd[i], -U[i] * .8, -Sd[i]): b = P[1] + np.outer(lin(0, 1, 7), P[14] - P[1]); m.fan(b, b + ax * .16 + np.outer(lin(1, .25, 7), -T[2] * .75 + ax * .30), "s0", ribs=5, bow=tuple(ax * .06), grad=(.7, 1))
    # ── 머리(앞 +Z) ──
    h = lambda x, y, z: hd + A(x, y, z)
    z = lin(0, 1, 26); hb = lerp_tab([(0, .23, .20, .22), (.16, .30, .27, .20), (.34, .31, .27, .13), (.50, .235, .175, .085), (.68, .19, .125, .065), (.84, .205, .145, .07), (.94, .175, .125, .065), (1, .08, .06, .04)], z); cy = lerp_tab([(0, 0), (.3, .03), (.5, .0), (.7, -.03), (1, -.045)], z)[:, 0]
    m.sweep(np.stack([0 * z, hd[1] + cy, hd[2] - .22 + 1.32 * z], 1), hb, "Main", "head", 28, pw=2.5, scale=(15, 18), caps=True, grad=np.clip((z - .72) * 1.6, 0, .45))
    z = lin(0, 1, 16); jb = lerp_tab([(0, .20, .05, .12), (.3, .215, .045, .10), (.7, .15, .04, .085), (1, .06, .03, .04)], z); m.sweep(np.stack([0 * z, hd[1] - .20 - .02 * z + .03 * z ** 3, hd[2] + .02 + .92 * z], 1), jb, "Main", "jaw", 22, pw=2.6, scale=(11, 14), caps=True, grad=lin(.2, .9, 16))
    m.sweep([h(0, -.12, .08), h(0, -.13, .45), h(0, -.13, .78)], [(.17, .05), (.14, .045), (.08, .03)], "hot", "head", 12, caps=True); m.sweep([h(0, -.165, .15), h(0, -.15, .55), h(0, -.12, .86), h(0, -.08, 1.0)], [(.08, .02), (.075, .02), (.05, .015), (.01, .005)], "core", "jaw", 10, caps=True)   # 입 안 불빛·혀
    for g, n in ((1, "l"), (-1, "r")):
        for i, zz in enumerate((.98, .86, .74, .62, .50, .38)): L = (.17, .26, .13, .15, .11, .09)[i]; x = g * (.105, .165, .165, .155, .175, .20)[i]; m.bar(h(x, -.095, zz), h(x * .98, -.095 - L, zz + .025), .055, .05, "cream", "head", taper=.08, line=.007)
        for i, zz in enumerate((.90, .78, .66, .54)): L = (.20, .12, .11, .09)[i]; x = g * (.065, .105, .125, .15)[i]; m.bar(h(x, -.19, zz), h(x, -.19 + L, zz + .02), .045, .045, "cream", "jaw", taper=.08, line=.006)
        m.sweep([h(g * .285, .105, .14), h(g * .285, .095, .24), h(g * .235, .065, .36)], [(.030, .030), (.045, .042), (.012, .010)], "core", "head", 10, caps=True); m.tube([h(g * .30, .075, .10), h(g * .325, .045, .23), h(g * .255, .03, .38)], .012, "head", n=7, grad=1); m.sweep([h(g * .33, .25, -.06), h(g * .285, .215, .14), h(g * .235, .150, .36), h(g * .14, .085, .50)], [(.03, .03), (.065, .040), (.050, .032), (.012, .012)], "toon", "head", 10, col="frame", caps=True, line=.009)   # 눈·눈썹
        m.ball(h(g * .115, .055, .985), (.075, .06, .08), "head", "Main", 12, grad=.5); m.ball(h(g * .135, .07, 1.05), (.028, .022, .02), "head", "toon", 8, col="inner", tone=0)          # 콧방울
        # 뿔 = 휘어진 네온 안테나
        m.tag("horn", 2, h(0, .22, -.02))
        hn = [h(g * .17, .22, -.02), h(g * .27, .50, -.22), h(g * .34, .82, -.62), h(g * .42, 1.20, -.86), h(g * .40, 1.55, -.92)]; rr = lin(.062, .010, 18); m.tube(hn, rr, "head", "Main", N=10, n=18, grad=lin(.2, 1, 18)); c = curve(hn, 18)
        for j, d in ((6, (g * .30, .22, .06)), (10, (g * .34, .26, .02)), (8, (-g * .06, .34, .10))): m.tube([c[j], c[j] + A(*d) * .55, c[j] + A(*d) + A(0, .10, 0)], lin(.034, .005, 8), "head", "Main", N=8, n=8, grad=lin(.55, 1, 8))
        for j in (3, 7, 11): d = nrm(c[j + 1] - c[j - 1]); m.sweep([c[j] - d * .02, c[j] + d * .02], [(rr[j] * 1.3,) * 2] * 2, "toon", "head", 10, col="steel", caps=True, line=.005)
        # 귀·볼 갈기: 뒤로 뻗은 불꽃 판
        m.tag("ear", 3, h(0, 0, 0))
        for j, (a, L, y0, z0) in enumerate(((.25, .62, .17, -.10), (.62, .74, .10, -.10), (1.02, .78, .0, -.06), (1.42, .68, -.10, -.02), (1.85, .52, -.17, .06))):
            d = nrm(A(g * sin(a) * .95, cos(a) * .85, -.95)); t2 = nrm(np.cross(d, A(g * cos(a), -sin(a), 0))); b = h(g * .25 * min(1, .5 + sin(a) * .5), y0, z0) + np.outer(lin(-.12, .12, 7), nrm(A(g * cos(a) * .6, -sin(a), .3))); tp = b.mean(0) + d * L; m.fan(b, b * .06 + tp * .94, "head", bow=tuple(A(g * sin(a), cos(a), 0) * .07), ribs=4, rows=8, grad=(.45, 1))
        m.tag()
        # 수염 = 길게 흐르는 전선 네온
        w0 = h(g * .16, -.02, 1.0); wp = curve([w0, h(g * .42, .06, 1.10), h(g * .74, .12, .92), h(g * 1.02, -.02, .55), h(g * 1.25, -.26, .30), h(g * 1.52, -.30, .22)], 22); t = lin(0, 1, 22); m.tube(wp, lin(.024, .006, 22), ([f"wh{n}", f"wt{n}"], np.repeat(t, 1)), N=6, grad=1)
        m.tube([h(g * .10, -.24, .85), h(g * .13, -.42, .86), h(g * .09, -.60, .74)], lin(.016, .004, 8), "jaw", n=8, grad=1)
    for j in range(5): a = (j - 2) * .30; b = h(sin(a) * .13, -.27, .55 - .07 * abs(j - 2)) + np.outer(lin(-.05, .05, 5), A(cos(a), 0, 0)); m.fan(b, b * .1 + (h(sin(a) * .30, -.66 + .07 * abs(j - 2), .38)) * .9, "jaw", ribs=3, rows=6, grad=(.5, 1))                       # 턱수염
    # 목걸이: 뜯긴 간판 고정 고리
    i = at(.90); m.path = P, T, U, nb, ti; m.tag("collar", 4, P[i]); m_ring(m, P[i], T[i], Sd[i], U[i], rad[i] * 1.14, .055, sb(.90)); o = P[i] - U[i] * rad[i] * 1.2; cable(m, [o, o + A(.05, -.30, .10), o + A(-.05, -.75, .05), o + A(.10, -1.05, .20)], sb(.90), .028); o = P[i] + Sd[i] * rad[i] * 1.2; cable(m, [o, o + A(.12, -.22, 0), o + A(.16, -.55, .10)], sb(.90), .022); m.tag()
    # 앞발
    for g, n in ((1, "l"), (-1, "r")):
        a, e, w_ = ap[n], el[n], ha[n]; t = lin(0, 1, 9); f = lambda p, q, r: m.sweep(np.outer(1 - t, p) + np.outer(t, q), np.stack([lerp_tab(r, t)[:, 0]] * 2, 1), "Main", r_[0], 14, scale=(7, 10), caps=True, grad=r_[1])
        r_ = ("arm" + n, .15); f(a, e, [(0, .16), (.4, .19), (1, .115)]); r_ = ("fore" + n, .45); f(e, w_, [(0, .115), (.35, .15), (1, .09)]); d = nrm(w_ - e)
        for j in range(3): b = e - d * .02 + d * .09 * j; m.fan(np.array([b, b + d * .05, b + d * .10]), np.array([b, b, b]) - d * .20 + nrm(e - a) * .17, "fore" + n, ribs=2, rows=4, grad=(.6, 1))
        m.ball(w_, .12, "hand" + n, "Main", 12, grad=.6); up = A(0, 1, 0) if n == "l" else nrm(A(0, -.5, 1)); sd = nrm(np.cross(up, d)); fw = d
        for j in range(4):
            q = (j - 1.5) * .55 if j < 3 else pi; q = (-.7, 0, .7, pi)[j]; v = nrm(fw * cos(q) + sd * sin(q)); k1 = w_ + v * .25 + up * .02; k2 = w_ + v * .36 + up * .22; k3 = w_ + v * .29 + up * .42; m.tube([w_ + v * .05, k1, k2], (.06, .06, .056, .048, .04), "hand" + n, "Main", N=8, n=5, grad=.8); m.tube([k2 - up * .02, k2 + up * .06 + v * .01, k3], (.044, .037, .025, .013, .003), "hand" + n, "toon", N=6, n=5, col="cream", line=.006)
    # 여의주 = 도시 위에 떠 있던 홀로그램 지구
    m.ball(orb, .13, "orb", "core", 14); m.ball(orb, .26, "orb", "holo_fin", 20, uv=np.stack(np.meshgrid(lin(0, 12, 21), lin(0, .8, 12)), -1)[..., ::-1], grad=.9); m.ring(orb, .33, .010, "orbr", N=32, grad=1); m.ring(orb, .33, .010, "orbr", ax="x", N=32, grad=.2); m.ring(orb, .37, .007, "orbr", ax="z", N=32, grad=1)
    m.grow(["head", "jaw", "whl", "whr", "wtl", "wtr"], H + A(0, -.03, -.05), 1.5)
    # ── 동작 ──
    UP = [f"s{i}" for i in range(ti, nb)]; DN = [f"s{i}" for i in range(ti - 1, -1, -1)]
    def wave(t, k=1, f=1):
        d = {}
        for j, b in enumerate(UP): p_ = 2 * pi * (f * t - j * .11); d[b] = dict(r=[("y", .050 * k * sin(p_)), ("x", .022 * k * sin(p_ + 1.2)), ("z", .022 * k * cos(p_))])
        for j, b in enumerate(DN): p_ = 2 * pi * (f * t - j * .16); d[b] = dict(r=[("y", .085 * k * sin(p_)), ("x", -.03 * k * sin(p_))])
        d["head"] = dict(r=[("y", -.12 * k * sin(2 * pi * (f * t - 1.1))), ("x", .05 * k * sin(2 * pi * f * t))])
        for g, n in ((1, "l"), (-1, "r")): d["wh" + n] = dict(r=[("z", g * .16 * sin(2 * pi * f * t)), ("y", g * .12 * cos(2 * pi * f * t))]); d["wt" + n] = dict(r=[("z", g * .30 * sin(2 * pi * f * t - 1)), ("y", g * .2 * cos(2 * pi * f * t - 1))]); d["arm" + n] = dict(r=[("x", .07 * k * sin(2 * pi * f * t + g))])
        d["orb"] = dict(m=(0, .03 * sin(2 * pi * t), 0)); d["orbr"] = dict(r=[("y", 2 * pi * t)]); return d
    jaw = lambda a: {"jaw": dict(r=[("x", a)])}; bend = lambda v, n0=5: {b: dict(r=[("x", v / (len(UP) - n0))]) for b in UP[n0:]}
    m.phys = dict(hz=2.6, z=.50, soft={'wt': 1.4, 'wh': 1.6, 'jaw': 4.0, 'arm': 2.2, 'hand': 1.8, 'orb': 1.8}, sway=.22, drift=.008, settle=.8)
    m.anim("Idle", 4.0, lambda t: mix(wave(t), jaw(.16 + .08 * sin(2 * pi * t))))
    m.anim("Walking", 2.0, lambda t: mix(wave(t, 1.5), jaw(.2), {"root": dict(r=[("y", .10 * sin(2 * pi * t))], m=(0, .05 * sin(4 * pi * t), 0))}))
    m.anim("Running", 1.2, lambda t: mix(wave(t, 2.0), bend(.35), jaw(.35), {"head": dict(r=[("x", -.30)]), "root": dict(r=[("y", .14 * sin(2 * pi * t))])}))
    m.anim("Jump", 1.2, lambda t: (lambda k: mix(wave(t, .5), bend(-.62 * k), jaw(.62 * k), {"head": dict(r=[("x", .42 * k)], m=(.012 * sin(26 * pi * t) * k, 0, 0)), "arml": dict(r=[("x", -.75 * k)]), "armr": dict(r=[("x", -.45 * k), ("z", -.3 * k)]), "orb": dict(s=1 + .8 * k)}))(ss(t * 1.5)))
    m.anim("Punch", .9, lambda t: (lambda a, d: mix(wave(t, .4), bend(-.62 * a + 1.05 * d), jaw(.62 * a + .72 * d), {"head": dict(r=[("x", .42 * a - .55 * d)]), "arml": dict(r=[("x", -.75 * a + .25 * d)]), "armr": dict(r=[("x", -.45 * a + .5 * d)]), "orb": dict(s=1 + .8 * a)}))(1 - ss(t * 3.2), ss(t * 3.2) * (1 - ss(t * 2.2 - 1.2))))
    m.anim("Death", 1.8, lambda t: (lambda k: mix(wave(t, .5 * (1 - k)), {b: dict(r=[("x", .30 * k), ("z", -.05 * k)]) for b in UP[4:]}, jaw(.45 * k), {"head": dict(r=[("x", -1.2 * k), ("z", .35 * k)]), "root": dict(m=(0, -.10 * k, 0)), "orb": dict(m=(.2 * k, -.4 * bounce(t, .6, .12), .3 * k), s=1 - .6 * k)}))(ss(t)))
    return m


def m_ring(m, c, T, S, U, R, r, w):
    """몸을 채운 고리: 쇠 띠 + 볼트 + 주황 불빛"""
    a = lin(0, 2 * pi, 33); f = lambda k: c + k * (np.outer(np.sin(a), S) + np.outer(np.cos(a), U)); ph = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; G = np.stack([f(R + u * r * .5) + T * v * r * 1.6 for u, v in ph], 1); m.grid(G, "toon", w, True, col="steel", flat=True, line=.012)
    for i in range(8): q = i / 8 * 2 * pi + .2; d = S * sin(q) + U * cos(q); m.bar(c + d * (R + r * .4), c + d * (R + r * 1.5), .10, .10, "frame", w, up=T, line=.008)
    m.tube(f(R + r * .62), .014, w, "hot", N=5, caps=False)


# ═════════ 동네 사람 — 러너와 같은 만화식 색, 눈코입 없는 매끈한 얼굴 ═════════
def body_bones(H=1.0, sh=.19):
    y = lambda v: v * H
    b = [("root", None, (0, y(.92), 0)), ("spine", "root", (0, y(1.02), 0)), ("chest", "spine", (0, y(1.22), 0)), ("neck", "chest", (0, y(1.44), 0)), ("head", "neck", (0, y(1.50), .01))]
    for n, g in (("l", 1), ("r", -1)): b += [("leg" + n, "root", (g * .09, y(.90), 0)), ("shin" + n, "leg" + n, (g * .10, y(.50), .01))]
    return b


def limb(m, pts, r, col, w, N=14, line=.007, n=14, pw=2.1, caps=True):
    """팔다리 한 줄기. r = [(0~1, 가로, 앞뒤)…]"""
    P = curve(pts, n); s = lin(0, 1, n); side = (1, 0, 0) if abs(nrm(P[-1] - P[0])[0]) < .85 else (0, 0, 1); m.sweep(P, lerp_tab(r, s), "toon", (w, s) if isinstance(w, (list, tuple)) else w, N, side, pw=pw, col=col, line=line, caps=caps); return P


def head(m, H, col="skin", k=1.0):
    q = lin(0, 1, 20); v = lerp_tab([(0, .012, .02, .03), (.10, .040, .055, .062), (.25, .066, .088, .088), (.45, .080, .104, .096), (.68, .083, .108, .094), (.88, .062, .080, .066), (1, .012, .015, .012)], q) * k
    m.sweep(np.stack([0 * q, H * 1.485 + .255 * k * q, .012 + .012 * (1 - q)], 1), v, "toon", "head", 24, col=col, line=.006, caps=True); m.sweep([(0, H * 1.40, -.012), (0, H * 1.53, 0)], [(.046, .046), (.043, .043)], "toon", "neck", 14, col=col, line=.005)


def boots(m, H, col, sole="steel", w=1.0):
    for n, g in (("l", 1), ("r", -1)):
        x = g * .105; b = "shin" + n; m.sweep([(x, .30, -.012), (x, .16, -.012), (x, .07, -.005)], [(.066 * w, .068), (.060 * w, .066), (.060 * w, .075)], "toon", b, 14, col=col, line=.007, caps=True)
        m.sweep([(x, .075, -.085), (x, .085, 0), (x * 1.04, .070, .09), (x * 1.06, .055, .17)], [(.050 * w, .045), (.058 * w, .055), (.060 * w, .045), (.045 * w, .028)], "toon", b, 14, pw=2.6, col=col, line=.007, caps=True); m.sweep([(x, .02, -.10), (x, .02, .05), (x * 1.06, .022, .172)], [(.056 * w, .022), (.064 * w, .022), (.046 * w, .020)], "toon", b, 14, pw=3, col=sole, line=.007, caps=True)
        m.ring((x, .285, -.012), .071 * w, .009, b, "toon", N=18, col="grey"); m.bar((x - .05 * w, .135, .055), (x + .05 * w, .135, .055), .03, .03, "grey", b, line=.005)


def hand(m, c, d, up, w, col, k=1.0, curl=.5):
    """주먹 쥔 듯 굽은 손: c 손목, d 손끝 방향, up 손등 방향"""
    c, d, u = A(*c), nrm(A(*d)), nrm(A(*up)); s = nrm(np.cross(u, d)); m.sweep([c - d * .01, c + d * .045 * k, c + d * .085 * k], np.array([(.026, .020), (.040, .024), (.040, .021)]) * k, "toon", w, 12, tuple(s), pw=2.8, col=col, line=.005, caps=True)
    for j in range(4): o = c + d * .082 * k + s * (j - 1.5) * .019 * k; L = (.046, .054, .052, .040)[j] * k; e = o + d * L * cos(curl) - u * L * sin(curl); f = e + d * L * .7 * cos(curl * 2.4) - u * L * .7 * sin(curl * 2.4); m.tube([o, e, f], (.0105 * k, .0100 * k, .007 * k), w, "toon", N=6, col=col, line=.004)
    o = c + d * .03 * k + s * .036 * k; m.tube([o, o + d * .03 * k + s * .022 * k - u * .010, o + d * .058 * k + s * .018 * k - u * .022], (.013 * k, .012 * k, .008 * k), w, "toon", N=6, col=col, line=.004)


PEOPLE = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "cast_idle.npz"))      # 사람을 기록한 서 있는 동작(build_runner_motion.py 가 만든다)
def inv(q): return A(-q[0], -q[1], -q[2], q[3])
def ax_ang(q): s = float(np.linalg.norm(q[:3])); return [(tuple(q[:3] / s), 2 * math.atan2(s, float(q[3])))] if s > 1e-7 else []


def people(m, who, extra=lambda t: {}, arms=.8, gain=1.0, phase=0, flip=False, sit=False):
    """사람이 가만히 서 있을 때의 무게 옮기기·숨·고갯짓을 이 사람의 자세 위에 얹는다. 발은 바닥에 붙박고 골반이 움직인 만큼 무릎을 굽힌다. fn(t 0~1) = 8초
    phase = 기록의 어디서부터(0~1), flip = 왼쪽·오른쪽을 바꿔서(같은 기록을 나눠 써도 같아 보이지 않게), sit = 앉은 사람(허리 위만 움직인다)"""
    par = dict(root=None, spine="root", chest="spine", neck="chest", head="neck", arml="chest", forel="arml", armr="chest", forer="armr"); par = {b: p for b, p in par.items() if b in m.bn}; at = lambda b: m.bp[m.bn.index(b)]
    def scaled(q, k): r = ax_ang(q); return quat(r[0][0], r[0][1] * k) if r else A(0, 0, 0, 1)
    def legs(mv, Q):                                                    # 엉덩이가 옮겨 간 자리에서 제자리 발목까지 두 마디로 잇는다
        out = {}; hips = {n: at("root") + mv + rotq(Q, at("leg" + n) - at("root")) for n in "lr"}; foot = {n: at("shin" + n) * (1, 0, 1) + A(0, .09, -.005) for n in "lr"}
        L = {n: (np.linalg.norm(at("shin" + n) - at("leg" + n)), np.linalg.norm(foot[n] - at("shin" + n))) for n in "lr"}; dn = max(0, max(np.linalg.norm(hips[n] - foot[n]) - sum(L[n]) * .9985 for n in "lr")) * 1.02
        for n in "lr":
            h = hips[n] - A(0, dn, 0); a, b = L[n]; v = foot[n] - h; d = min(np.linalg.norm(v), (a + b) * .9995); v = nrm(v); f = nrm(A(0, 0, 1) - v * v[2]); c = (a * a + d * d - b * b) / (2 * a * d); k = h + a * (v * c + f * math.sqrt(max(0, 1 - c * c)))
            q1 = between(at("shin" + n) - at("leg" + n), k - h); q2 = between(foot[n] - at("shin" + n), foot[n] - k); out["leg" + n] = dict(r=ax_ang(qmul(inv(Q), q1))); out["shin" + n] = dict(r=ax_ang(qmul(inv(q1), q2)))
        return dn, out
    def take(key, i):
        if not flip: return PEOPLE[f"{who}.{key}"][i]
        key = key[:-1] + {"l": "r", "r": "l"}[key[-1]] if key[:3] in ("arm", "for") else key; v = PEOPLE[f"{who}.{key}"][i]; return v * ((-1, 1, 1) if key == "move" else (1, -1, -1, 1))
    def body(t, k=1.0):
        x = ((t + phase) % 1 if phase else t) * 120; i = min(119, int(x)); f = x - i; g = lambda key: take(key, i) * (1 - f) + take(key, i + 1) * f
        W = {b: scaled(g(b), gain * k * (.6 if b == "root" else 1)) for b in par}; mv = A(*g("move")) * gain; dn, out = (0, {}) if sit else legs(mv, W["root"])
        if sit: W["root"] = A(0, 0, 0, 1); mv = mv * 0
        for b, p in par.items(): q = qmul(inv(W[p]), W[b]) if p else W[b]; out[b] = dict(r=ax_ang(scaled(q, arms) if b[:3] in ("arm", "for") else q))
        out["root"]["m"] = tuple(mv - A(0, dn, 0)); out["chest"]["s"] = 1 + .006 * sin(4 * pi * t); return out
    m.anim("Idle", 8.0, lambda t: mix(body(t), extra(t * 2 % 1 if t < 1 else 1))); return body


def rotq(q, v): u, w = q[:3], q[3]; return v + 2 * np.cross(u, np.cross(u, v) + w * v)
def between(a, b): a, b = nrm(a), nrm(b); q = np.append(np.cross(a, b), 1 + a @ b); return q / np.linalg.norm(q)
def beat(t, a, up, hold, dn):                                           # 손짓 한 번(초): a 에 시작해 up 동안 올리고 hold 만큼 머물다 dn 동안 내린다. 올리기 전에 살짝 반대로 뺀다
    s = t * 8 - a; return ss(s / up) * (1 - ss((s - up - hold) / dn)) - .10 * sin(pi * min(1, max(0, (s + .22) / .22))) * (s < 0)


# ── 정비공 미로: 용접면, 등에 진 기계 팔 둘 ──
def miro():
    H = 1.03; m_arm = {"l": [(.17, 1.52, -.24), (.52, 2.02, -.20), (.80, 1.62, .22), (.62, 1.22, .50)], "r": [(-.17, 1.52, -.24), (-.60, 1.92, -.26), (-.92, 1.50, .08), (-.78, 1.06, .34)]}
    b = body_bones(H); sh = {n: (g * .235, 1.43, -.01) for n, g in (("l", 1), ("r", -1))}; el = {"l": (.33, 1.16, .02), "r": (-.36, 1.17, -.02)}; wr = {"l": (.22, 1.02, .24), "r": (-.27, .98, .16)}
    for n in "lr": b += [("arm" + n, "chest", sh[n]), ("fore" + n, "arm" + n, el[n]), ("hand" + n, "fore" + n, wr[n])] + [(f"rig{n}{i}", f"rig{n}{i-1}" if i else "chest", m_arm[n][i]) for i in range(4)]
    m = Model("npc_miro", b); head(m, H, k=1.02)
    for n, g in (("l", 1), ("r", -1)):
        limb(m, [(g * .095, .96, 0), (g * .115, .52, .012), (g * .108, .16, -.01)], [(0, .105, .115), (.25, .105, .115), (.5, .082, .09), (.75, .088, .092), (1, .078, .08)], "rust", ["leg" + n, "leg" + n, "shin" + n, "shin" + n], pw=2.3); m.sweep([(g * .115, .60, .075), (g * .115, .52, .085), (g * .113, .44, .075)], [(.06, .035), (.068, .04), (.055, .03)], "toon", "shin" + n, 10, pw=3, col="frame", line=.006, caps=True)
        limb(m, [sh[n], el[n]], [(0, .075, .08), (.3, .082, .086), (1, .062, .064)], "cream", "arm" + n); limb(m, [el[n], wr[n]], [(0, .058, .058), (.4, .060, .058), (1, .042, .040)], "skin", "fore" + n); e, w_ = A(*el[n]), A(*wr[n]); limb(m, [e * .45 + w_ * .55, w_ + (w_ - e) * .05], [(0, .070, .068), (.2, .062, .060), (1, .052, .050)], "amber", "fore" + n); hand(m, w_, w_ - e, (0, 1, .2) if n == "l" else (-g * .2, 1, .3), "hand" + n, "amber", 1.35, .75)
        m.ring(tuple(e * .87 + A(*sh[n]) * .13), .068, .010, "arm" + n, "toon", N=16, col="white")
    boots(m, H, "jacket", "amber", 1.15)
    q = lin(0, 1, 16); m.sweep(np.stack([0 * q, .90 + .60 * q, 0 * q], 1), lerp_tab([(0, .165, .125, .125), (.18, .172, .125, .135), (.45, .180, .125, .140), (.72, .222, .135, .150), (.90, .215, .115, .120), (1, .095, .065, .065)], q), "toon", (["root", "spine", "chest", "chest"], q), 26, pw=2.4, col="cream", line=.007, caps=True)
    q = lin(0, 1, 8); m.sweep(np.stack([0 * q, .86 + .24 * q, 0 * q], 1), lerp_tab([(0, .172, .135, .135), (.5, .180, .135, .143), (1, .180, .132, .146)], q), "toon", (["root", "spine"], q), 26, pw=2.4, col="rust", line=.007, caps=True)
    # 가죽 앞치마 + 어깨 끈 + 공구 띠
    a = lin(-1.05, 1.05, 11); rows = [(1.36, .125, .150, .45), (1.22, .195, .158, .75), (1.05, .198, .162, .95), (.92, .200, .165, 1), (.78, .205, .185, 1.0), (.62, .215, .205, 1.0)]; G = np.array([[(r * sin(t * k), y, z * cos(t * k * .8)) for t in a] for y, r, z, k in rows]); m.grid(G, "toon", (["shinl", "root", "root", "spine", "chest", "chest"][1:], 1 - lin(0, 1, 6)), col="plum", line=.008, out=(0, 1, 0), uv=None)
    for g in (1, -1): m.sweep(curve([(g * .080, 1.34, .158), (g * .105, 1.43, .140), (g * .125, 1.515, .045), (g * .12, 1.50, -.08), (g * .05, 1.25, -.15)], 14), [(.022, .010)], "toon", "chest", 8, pw=3, col="plum", line=.005)
    m.ring((0, .985, .004), .176, .026, "root", "toon", N=30, n=4, col="inner", flat_=1.2, line=.006); m.bar((-.035, .985, .185), (.035, .985, .185), .05, .03, "amber", "root")
    for x, z, h_, c in ((.16, .10, .13, "grey"), (.195, .02, .11, "jacket"), (-.17, .09, .14, "jacket"), (-.20, 0, .12, "grey")): m.bar((x, .97, z), (x * 1.05, .97 - h_, z * 1.05), .07, .05, c, "root")
    m.bar((.165, 1.05, .125), (.16, .90, .13), .016, .016, "steel", "root"); m.bar((.165, 1.05, .125), (.165, 1.10, .125), .035, .02, "amber", "root")
    m.plate([(-.055, 0), (.055, 0), (.055, .075), (-.055, .075)], .01, "toon", "chest", (0, 1.20, .163), (1, 0, 0), col="inner", line=.004); m.plate([(-.042, .012), (.042, .012), (.042, .062), (-.042, .062)], .004, "sign", "chest", (0, 1.20, .171), (1, 0, 0), uvbox=(1 / 8 + .02, .12, 1 / 8 + .105, .2))
    # 용접면: 각진 판 + 넓은 눈 창, 두건 + 짧게 묶은 머리
    m.sweep([(0, H * 1.60, -.012), (0, H * 1.66, -.018), (0, H * 1.71, -.022), (0, H * 1.745, -.02)], [(.092, .110, .117), (.095, .114, .116), (.078, .094, .092), (.02, .03, .02)], "toon", "head", 22, col="amber", line=.006, caps=True); m.ball((0, H * 1.70, -.135), (.045, .05, .055), "head", "toon", 12, col="jacket", line=.006); m.tube([(0, H * 1.70, -.17), (0, H * 1.65, -.23), (.02, H * 1.57, -.24)], lin(.026, .006, 7), "head", "toon", n=7, col="jacket", line=.005)
    m.sweep([(0, H * 1.50, -.030), (0, H * 1.55, -.032), (0, H * 1.62, -.030)], [(.066, .072, .02), (.088, .092, .02), (.092, .100, .02)], "toon", "head", 20, col="jacket", line=.006, caps=True)
    a = lin(-1.15, 1.15, 13); f = lambda y, r, z, k=1: [(r * np.sign(sin(t * k)) * abs(sin(t * k)) ** .85, y, .01 + z * cos(t * k) ** .7 if cos(t * k) > 0 else .01) for t in a]
    m.grid(np.array([f(H * 1.475, .040, .125), f(H * 1.50, .075, .130), f(H * 1.555, .096, .128), f(H * 1.62, .103, .124), f(H * 1.665, .100, .114), f(H * 1.69, .088, .092)]), "toon", "head", col="frame", line=.008, out=(0, H * 1.58, -.02), flat=True)
    a = lin(-.78, .78, 13); m.grid(np.array([[(.1035 * sin(t) * 1.02, H * y + .004 * cos(t), .017 + (.131 if y < 1.6 else .128) * cos(t) ** .75) for t in a] for y in (1.588, 1.612, 1.636)]), "sign", "head", uv=np.stack(np.meshgrid(lin(.14, .235, 13), lin(.30, .27, 3)), -1).reshape(-1, 2), out=(0, H * 1.6, 0)); m.tube([(.108 * sin(t), H * 1.612, .020 + .132 * max(0, cos(t)) ** .75) for t in a], .012, "head", N=6, grad=1)
    for g in (1, -1): m.ball((g * .103, H * 1.60, -.002), (.018, .032, .032), "head", "toon", 10, col="steel", line=.005); m.sweep([(g * .035, H * 1.515, .128), (g * .040, H * 1.50, .165)], [(.026, .026), (.024, .024)], "toon", "head", 10, col="grey", line=.005, caps=True)
    # 등짐 + 기계 팔 둘(집게·용접기)
    m.bar((0, 1.12, -.215), (0, 1.52, -.215), .34, .17, "frame", "chest", up=(0, 0, 1), line=.009); m.bar((0, 1.17, -.31), (0, 1.40, -.31), .22, .04, "grey", "chest", up=(0, 0, 1)); m.sweep([(-.13, 1.10, -.22), (.13, 1.10, -.22)], [(.05, .05)], "toon", "chest", 12, (0, 0, 1), col="amber", caps=True, line=.006)
    for i in range(3): m.bar((-.075, 1.23 + i * .055, -.332), (.075 - .04 * i, 1.23 + i * .055, -.332), .016, .006, None, "chest", mat="hot", line=0)
    for n, g in (("l", 1), ("r", -1)):
        Q = [A(*p) for p in m_arm[n]]
        for i in range(4): m.ball(Q[i], (.062, .056, .050, .045)[i], f"rig{n}{i}", "toon", 12, col="steel", line=.007); m.ring(Q[i], (.05, .046, .042, .036)[i] * 1.25, .008, f"rig{n}{i}", "hot" if i in (1, 2) else "toon", ax="z", N=14, **({} if i in (1, 2) else dict(col="inner")))
        for i in range(3):
            d = nrm(Q[i + 1] - Q[i]); u_ = nrm(np.cross(d, A(0, .3, 1))); a_, b_ = Q[i] + d * .05, Q[i + 1] - d * .045; m.bar(a_, b_, .075 - .012 * i, .06 - .008 * i, "amber" if i == 1 else "frame", f"rig{n}{i}", up=u_, taper=.8, line=.008); m.tube([a_ + u_ * .055, (a_ + b_) / 2 + u_ * .075, b_ + u_ * .045], .010, f"rig{n}{i}", "toon", N=5, n=6, col="inner", line=.003)
        c, d = Q[3], nrm(A(-g * .35, -.55, .55)); u_ = nrm(np.cross(d, A(1, 0, 0))); s_ = np.cross(u_, d); w_ = f"rig{n}3"
        if n == "l":                                                    # 집게로 빛나는 부품을 들고 있다
            for k in range(3): v = u_ * cos(2.094 * k) + s_ * sin(2.094 * k); m.bar(c + v * .03, c + d * .09 + v * .09, .032, .026, "steel", w_, up=v); m.bar(c + d * .085 + v * .09, c + d * .19 + v * .045, .028, .022, "grey", w_, up=v, taper=.5)
            o = c + d * .20; m.plate([(.055 * cos(k * 1.047), .055 * sin(k * 1.047)) for k in range(6)], .035, "tube", w_, o, (1, 0, 0), (0, .8, -.5), grad=1); m.ball(o, .028, w_, "core", 8)
        else: m.sweep([c, c + d * .10, c + d * .17, c + d * .22], [(.032, .032), (.030, .030), (.018, .018), (.012, .012)], "toon", w_, 10, col="amber", line=.006, caps=True); m.ball(c + d * .235, .020, w_, "hot", 8); m.tube([c + d * .24, c + d * .30], (.009, .001), w_, "core", N=6)
    rig = lambda t, k=1: {**{f"rigl{i}": dict(r=[("x", .06 * k * sin(2 * pi * t + i)), ("z", .05 * k * sin(4 * pi * t + i))]) for i in range(4)}, **{f"rigr{i}": dict(r=[("x", .07 * k * sin(4 * pi * t + i * 1.3)), ("z", .05 * k * cos(2 * pi * t + i))]) for i in range(4)}, "forel": dict(r=[("x", .05 * sin(4 * pi * t))])}
    br = people(m, "miro", rig)                                         # 말할 때: 고개를 먼저 들고, 손으로 두 번 짚어 가며 설명한다
    m.anim("Talk", 8.0, lambda t: (lambda a, b, h: mix(br(t), rig(t * 3 % 1 if t < 1 else 1, 1.3), {"head": dict(r=[("x", -.10 * h + .12 * b), ("z", .07 * a), ("y", -.12 * b)]), "chest": dict(r=[("y", .08 * a - .06 * b), ("x", .03 * b)]), "armr": dict(r=[("x", -.42 * a), ("z", -.12 * a)]), "forer": dict(r=[("x", -.62 * a - .10 * sin(8 * pi * t) * a), ("y", .35 * a)]), "arml": dict(r=[("x", -.22 * b)]), "forel": dict(r=[("x", -.40 * b)])}))(max(beat(t, .7, .45, .9, .7), .8 * beat(t, 5.1, .40, .5, .8)), beat(t, 3.0, .45, .8, .7), max(beat(t, .45, .4, 1.1, .8), beat(t, 4.9, .4, .6, .8)))); return m


# ── 쉼터지기 하랑: 연꽃 우산, 김 나는 찻잔, 여민 긴 옷 ──
def harang():
    H = .98; b = body_bones(H); hr, hl = (-.235, 1.20, .20), (.20, 1.13, .27); el = {"l": (.27, 1.08, .06), "r": (-.30, 1.03, .06)}; sh = {"l": (.17, 1.36, 0), "r": (-.17, 1.36, 0)}; wr = dict(l=hl, r=hr)
    top = A(-.10, 2.10, .10); b += [x for n in "lr" for x in (("arm" + n, "chest", sh[n]), ("fore" + n, "arm" + n, el[n]), ("hand" + n, "fore" + n, wr[n]))] + [("umb", "handr", hr), ("canopy", "umb", tuple(top)), ("hem", "root", (0, .75, 0)), ("steam", "handl", (.21, 1.24, .34))]
    m = Model("npc_harang", b); head(m, H, k=.97); boots(m, H, "plum", "white", .9)
    # 긴 겉옷: 주름진 치마폭 + 여민 깃
    ph = lin(0, 2 * pi, 57)[:-1]; ys = [(.16, .270, .245, .030), (.34, .245, .222, .024), (.56, .212, .190, .016), (.76, .178, .152, .008), (.93, .148, .120, .002), (1.03, .138, .108, 0)]
    G = np.array([[((r + f * cos(9 * p)) * sin(p), y - .012 * cos(9 * p) * (y < .2), (z + f * cos(9 * p)) * cos(p)) for p in ph] for y, r, z, f in ys]); m.grid(G, "toon", (["hem", "hem", "root", "spine"], lin(0, 1, 6)), True, col="teal", line=.008); m.grid(G[:2] * [1.012, 1, 1.012] + [0, -.004, 0], "toon", (["hem"] * 2, [0, .3]), True, col="cream"); m.grid(np.stack([G[0] * [.93, 1, .93], G[1] * [.93, 1, .93]]), "toon", "hem", True, col="inner", tone=0)
    m.tube(np.vstack([G[0], G[:1, 0]]) * [1.02, 1, 1.02] + [0, .012, 0], .0065, "hem", N=5, caps=False, grad=1)
    q = lin(0, 1, 14); m.sweep(np.stack([0 * q, 1.00 + .44 * q, 0 * q], 1), lerp_tab([(0, .142, .108, .110), (.3, .150, .110, .122), (.62, .168, .112, .130), (.85, .160, .095, .100), (1, .065, .055, .055)], q), "toon", (["spine", "chest", "chest"], q), 26, pw=2.3, col="cream", line=.007, caps=True)
    for g in (-1, 1):                                                   # 겹쳐 여민 깃
        p = curve([(g * .052, 1.45, .012), (g * .058, 1.39, .085), (g * .012, 1.28, .140), (-g * .075, 1.12, .130), (-g * .10, 1.03, .105)], 16); m.sweep(p + [0, 0, .006 * (g + 1) / 2], [(.026, .010)], "toon", (["spine", "chest", "chest"], 1 - lin(0, 1, 16)), 8, pw=3, col="plum" if g > 0 else "teal", line=.005, caps=True)
    m.sweep([(0, .985, .002), (0, 1.075, .002)], [(.152, .120, .124), (.150, .118, .126)], "toon", "spine", 26, pw=2.2, col="plum", line=.007, caps=True); m.ring((0, 1.03, .004), .150, .009, "spine", N=30, grad=0); p = A(-.03, 1.03, .13)
    for k, L in ((-.10, .34), (.06, .27)): m.sweep(curve([p, p + A(k * .3, -.10, .02), p + A(k, -L, .06)], 8), [(.020, .006), (.026, .006)] * 4, "toon", "root", 6, pw=3, col="plum", line=.005, caps=True)
    m.ball(p + A(0, 0, .008), (.032, .026, .020), "spine", "toon", 12, col="amber", line=.005)
    for n, g in (("l", 1), ("r", -1)):                                  # 넓은 소매
        P = limb(m, [sh[n], el[n], tuple(A(*el[n]) * .25 + A(*wr[n]) * .75)], [(0, .062, .066), (.35, .066, .072), (.6, .072, .086), (1, .098, .135)], "cream", ["arm" + n, "arm" + n, "fore" + n], N=18); d = nrm(P[-1] - P[-2]); m.sweep([P[-1] - d * .035, P[-1] + d * .006], [(.102, .139), (.104, .142)], "toon", "fore" + n, 18, col="teal", line=.006, caps=False); m.sweep([P[-1] - d * .02, P[-1] + d * .004], [(.09, .128)] * 2, "inner" if 0 else "toon", "fore" + n, 18, col="inner", caps=True, tone=0)
        w_ = A(*wr[n]); e = A(*el[n]); limb(m, [w_ - nrm(w_ - e) * .10, w_], [(0, .032, .032), (1, .026, .026)], "skin", "fore" + n, line=.005); hand(m, w_, (w_ - e) if n == "l" else (0, .25, 1), (-.9 * g, .3, 0) if n == "r" else (0, -1, .3), "hand" + n, "skin", .95, 1.0 if n == "r" else .25)
    # 찻잔과 김
    c = A(.215, 1.185, .345); m.sweep([c, c + A(0, .012, 0), c + A(0, .055, 0), c + A(0, .075, 0)], [(.022, .022), (.034, .034), (.046, .046), (.048, .048)], "toon", "handl", 16, col="teal", caps=True, line=.005); m.sweep([c + A(0, .066, 0), c + A(0, .077, 0)], [(.042, .042)] * 2, "hot", "handl", 16, caps=True); m.sweep([c + A(0, -.012, 0), c], [(.07, .07), (.066, .066)], "toon", "handl", 18, col="plum", caps=True, line=.005)
    for i in range(3): a = i * 2.1; m.tube([c + A(.02 * sin(a), .09, .02 * cos(a)), c + A(.02 * sin(a) + .02, .16, .02 * cos(a)), c + A(.02 * sin(a) - .015, .23, .02 * cos(a)), c + A(.02 * sin(a) + .012, .31 + .03 * i, .02 * cos(a))], lin(.006, .0015, 12), "steam", N=5, n=12, grad=1)
    # 머리: 가운데 가르마 + 쪽 + 네온 비녀
    q = lin(0, 1, 10); m.sweep(np.stack([0 * q, H * 1.585 + .175 * q, -.012 - .014 * q], 1), lerp_tab([(0, .088, .108, .055), (.25, .094, .118, .082), (.55, .093, .118, .092), (.85, .064, .086, .066), (1, .012, .02, .012)], q), "toon", "head", 24, col="jacket", line=.007, caps=True)
    for g in (1, -1): m.sweep(curve([(g * .012, H * 1.755, .055), (g * .060, H * 1.715, .078), (g * .089, H * 1.63, .055), (g * .088, H * 1.54, .040), (g * .074, H * 1.47, .052)], 14), lerp_tab([(0, .020, .014), (.3, .034, .016), (.7, .024, .014), (1, .003, .003)], lin(0, 1, 14)), "toon", "head", 8, (0, 0, 1), col="jacket", line=.005, caps=True)
    m.ball((0, H * 1.655, -.150), (.062, .055, .052), "head", "toon", 14, col="jacket", line=.006); m.tube([(-.115, H * 1.625, -.155), (.12, H * 1.69, -.150)], .0065, "head", grad=0, n=3); m.ball((.125, H * 1.692, -.15), .018, "head", "core", 8); m.tube([(.125, H * 1.685, -.15), (.135, H * 1.61, -.15)], .003, "head", grad=1, n=3)
    m.tube([(.034 * sin(t) + .0, H * 1.543 + .004 * cos(t), .103 + .004 * cos(t)) for t in lin(-1, 1, 6)], .0035, "head", N=5, grad=0) if 0 else None
    # 우산: 연꽃잎이 겹친 살
    pole = [A(*hr) + A(.012, -.30, .075), A(*hr) + A(.012, .02, .075), top]; m.tube(pole, .011, "umb", "toon", N=8, n=12, col="steel", line=.005); m.tube([pole[0], pole[0] + A(0, -.05, 0), pole[0] + A(0, -.07, .035), pole[0] + A(0, -.03, .055)], .012, "umb", "toon", N=6, n=8, col="amber", line=.004); ax = nrm(top - pole[1])
    m.tube([top - ax * .02, top + ax * .13], (.014, .004), "canopy", "toon", N=8, col="steel", line=.004); m.ball(top + ax * .15, .022, "canopy", "core", 10)
    for k, (n, L, wd, lift, off) in enumerate(((9, .62, .235, .05, 0), (9, .44, .17, .42, .5), (6, .24, .10, .85, 0))):
        for i in range(n): petal(m, top + A(0, .035 + .02 * k, 0), (i + off) / n * 2 * pi, .015, L, wd, lift, "canopy", curl=.95 if k == 0 else .5, cup=-.12 if k == 0 else .1, grad=((.95, .05), (.7, 0), (.3, 0))[k], ribs=7, rows=11, cols=7)
    for i in range(9): a = (i + .5) / 9 * 2 * pi; d = A(sin(a), 0, cos(a)); m.tube([top + A(0, .01, 0), top + d * .30 + A(0, .02, 0), top + d * .52 + A(0, -.09, 0)], .005, "canopy", "toon", N=5, n=7, col="steel"); e = top + d * .535 + A(0, -.10, 0); m.tube([e, e + A(0, -.07, 0)], .004, "canopy", n=2, grad=1); m.ball(e + A(0, -.085, 0), .013, "canopy", "hot", 6)
    ex = lambda t: {"canopy": dict(r=[("y", 2 * pi / 9 * t)]), "umb": dict(r=[("z", .025 * sin(2 * pi * t))]), "hem": dict(r=[("z", .02 * sin(2 * pi * t)), ("x", .015 * cos(2 * pi * t))]), "steam": dict(m=(0, .018 * sin(4 * pi * t), 0), r=[("y", 2 * pi * t)])}
    br = people(m, "harang", ex, arms=.35)                    # 말할 때: 찻잔을 권하며 고개를 숙이고, 천천히 두 번 끄덕인다
    m.anim("Talk", 8.0, lambda t: (lambda a, n: mix(br(t), ex(t * 2 % 1 if t < 1 else 1), {"spine": dict(r=[("x", .10 * a)]), "chest": dict(r=[("x", .06 * a), ("y", -.07 * a)]), "neck": dict(r=[("x", .05 * a)]), "head": dict(r=[("x", .10 * a + .13 * n), ("z", -.08 * a)]), "arml": dict(r=[("x", -.26 * a)]), "forel": dict(r=[("x", -.14 * a)])}))(beat(t, .8, .8, 1.2, 1.0), beat(t, 4.6, .28, .04, .35) + .7 * beat(t, 5.4, .28, .04, .40))); return m


# ── 소식꾼 비토: 옥상의 두건 인물 + 소식이 흐르는 얼굴 화면 + 소식 종이비행기 ──
def vito():
    b = body_bones(1.0) + [("hem", "root", (0, .8, 0)), ("tail", "hem", (0, .5, -.15)), ("orbit", "chest", (0, 1.50, 0)), ("plane", "orbit", (.52, 1.40, .10)), ("trail", "plane", (.52, 1.40, -.06)), ("trail2", "trail", (.52, 1.40, -.24)), ("mast", "chest", (-.10, 1.42, -.17)), ("arml", "chest", (.19, 1.36, 0)), ("handl", "arml", (.27, 1.18, .27))]
    m = Model("npc_vito", b); boots(m, 1, "jacket", "grey", 1.0); N = 72; ph = np.arange(N) / N * 2 * pi
    for n, g in (("l", 1), ("r", -1)): limb(m, [(g * .09, .92, 0), (g * .105, .5, .01), (g * .105, .2, -.01)], [(0, .085, .09), (.5, .066, .07), (1, .06, .062)], "jacket", ["leg" + n, "leg" + n, "shin" + n, "shin" + n])
    # 긴 외투: 앞이 살짝 열리고 뒤로 자락이 끌린다
    ys = [(.20, .290, .270, .030, .10), (.40, .268, .245, .026, .06), (.65, .238, .205, .019, .03), (.90, .212, .170, .012, .01), (1.12, .212, .155, .008, 0), (1.28, .220, .145, .004, 0), (1.38, .190, .125, .001, 0), (1.45, .100, .090, 0, 0)]
    fd = lambda p: cos(7 * p + .6 * sin(2 * p)) + .35 * cos(13 * p); R = lambda y, r, z, f, bk: [((r + f * fd(p)) * sin(p) * (1 - .0 * bk), y - bk * .55 * max(0, -cos(p)) ** 2 + .02 * sin(5 * p) * (y < .3), (z + f * fd(p)) * cos(p) - bk * max(0, -cos(p)) ** 1.5) for p in ph]
    G = np.array([R(*v) for v in ys]); W = (["tail", "hem", "root", "spine", "chest", "chest"], lin(0, 1, 8)); m.grid(G, "toon", W, True, col="cloak", line=.009); m.grid(np.stack([G[0], G[1], G[2]]) * [.94, 1, .94], "toon", (["tail", "hem"], [0, .4, .8]), True, col="inner", tone=0)
    m.tube(np.vstack([G[0], G[0][:1]]) + [0, .015, 0], .0075, "tail", N=5, caps=False, grad=lin(0, 1, N + 1)); i0 = 0
    fr = lambda dx, o=.012: np.array([(G[k][0] + G[k][1] * 0) * [1, 1, 1] + [dx * (1 + .10 * (7 - k)), 0, o] for k in range(8)]); m.tube(fr(.030), .0055, W[:1] + (lin(0, 1, 8),), N=5, grad=1); m.tube(fr(-.030), .0055, W[:1] + (lin(0, 1, 8),), N=5, grad=0)   # 앞섶 두 줄
    for y in (1.22, 1.06, .90): k = np.interp(y, [v[0] for v in ys], lin(0, 1, 8)); z = np.interp(y, [v[0] for v in ys], [v[2] + v[3] * 1.35 for v in ys]); m.bar((-.055, y, z + .012), (.055, y, z + .012), .030, .018, "steel", "chest" if y > 1.1 else "spine", line=.005)
    # 어깨 덮개(각진 판) + 두건
    Q = [(1.27, .262, .185), (1.36, .235, .165), (1.44, .150, .125), (1.475, .105, .105)]; m.grid(np.array([[((r + (.012 if y < 1.3 else 0) * cos(8 * p)) * sin(p), y - .05 * max(0, cos(p)) ** 6 * (y < 1.3), z * cos(p)) for p in ph[::2]] for y, r, z in Q]), "toon", "chest", True, col="plum", line=.008)
    q = lin(0, 1, 15); hood = []
    for s in q:                                                         # 두건: 앞이 트인 두꺼운 껍데기, 정수리가 뒤로 뾰족
        a = lin(-2.30, 2.30, 25); y0 = 1.44 + .40 * s; r = .150 * sin(pi * min(.985, .30 + .66 * s)) ** .62 + .012; zc = -.028 - .055 * s ** 3; hood.append([(r * .94 * sin(t), y0 + .045 * s ** 3 * (-cos(t) * .5 + .5) - .03 * (1 - s) * max(0, cos(t)), zc - r * cos(t) * (1.10 if cos(t) > 0 else 1.75)) for t in a])
    HG = np.array(hood); m.grid(HG, "toon", "head", col="cloak", line=.009, out=(0, 1.6, -.02)); m.grid(HG * [.93, 1, .97] + [0, -.004, .002], "toon", "head", col="inner", tone=0)
    for e, gr in ((0, 0), (-1, 1)): m.tube(HG[:, e] + [0, 0, .004], .0065, "head", N=5, grad=gr)
    m.sweep([(0, 1.838, -.085), (0, 1.862, -.15), (0, 1.845, -.215)], [(.050, .035), (.034, .026), (.004, .004)], "toon", "head", 12, col="cloak", line=.008, caps=True)
    # 얼굴 = 화면(소식이 흐르는 글자)
    a = lin(-.95, .95, 11); FG = np.array([[(r * sin(t), y, .004 + z * cos(t)) for t in a] for y, r, z in ((1.515, .058, .085), (1.56, .084, .100), (1.62, .092, .104), (1.68, .088, .098), (1.715, .070, .080))]); m.grid(FG, "toon", "head", col="inner", tone=0, out=(0, 1.6, -.05)); F2 = FG[1:4] * [.94, 1, 1] + [0, 0, .006]; m.grid(F2, "sign", "head", uv=np.stack(np.meshgrid(lin(.138, .24, 11), lin(.50, .36, 3)), -1).reshape(-1, 2), out=(0, 1.6, -.05)); m.tube(FG[2] * [.96, 1, 1] + [0, .012, .012], .0045, "head", "core", N=5)
    # 등 안테나: 작은 세로 간판 셋이 달린 기둥
    m.bar((0, 1.14, -.20), (0, 1.42, -.19), .22, .09, "frame", "chest", up=(0, 0, 1), line=.008); m.tube([(-.07, 1.38, -.21), (-.09, 1.95, -.26), (-.10, 2.28, -.28)], (.016, .013, .010, .008, .006), "mast", "toon", N=7, n=5, col="steel", line=.005); m.ball((-.10, 2.30, -.28), .017, "mast", "hot", 8)
    for y, h_, w_, c, g in ((1.60, .34, .13, 0, -1), (1.84, .27, .11, 1, 1), (2.03, .20, .09, 3, -1)): sign_blade(m, (-.085 + g * (w_ / 2 + .02), y, -.245), (0, 1, -.07), (1, 0, 0), h_, w_, c, "mast", th=.022, rows=3, start=c)
    for y, L in ((2.12, .16), (2.19, .11)): m.tube([(-.098 - L, y, -.275), (-.098 + L, y, -.275)], .004, "mast", "toon", N=5, col="steel")
    # 내민 손 + 곁을 도는 소식 종이비행기(접은 소식지가 전광 글자 꼬리를 끈다. 동물로 보이지 않게 날개는 퍼덕이지 않는다)
    limb(m, [(.18, 1.36, 0), (.30, 1.15, .06), (.275, 1.17, .22)], [(0, .062, .066), (.5, .066, .070), (1, .070, .078)], "cloak", "arml", N=14); hand(m, (.272, 1.178, .235), (-.05, .12, 1), (0, -1, .1), "handl", "jacket", 1.0, .15)
    o = A(.52, 1.40, .10); t = lin(0, 1, 7)[:, None]; NS, TC, KL = o + A(0, 0, .20), o + A(0, .012, -.15), o + A(0, -.070, -.13)      # 코·접은 선 끝·아래 접힌 날
    m.fan(TC + (NS - TC) * t, KL + (NS - KL) * t, "plane", ribs=3, rows=4, grad=(.7, 1)); m.tube([TC, NS, KL, TC], .0055, "plane", N=5, grad=0)
    for g in (1, -1): W_ = o + A(g * .155, .040, -.17); I_ = o + A(g * .035, .018, -.13); m.fan(TC + (NS - TC) * t, W_ + (NS - W_) * t, "plane", ribs=4, rows=6, grad=(0, 1)); m.tube([NS, W_], .0065, "plane", n=6, N=5, grad=lin(0, 1, 6)); m.tube([W_, I_, TC], .0055, "plane", N=5, grad=1); m.tube([NS, I_], .0035, "plane", n=4, N=4, grad=0)
    m.ball(o + A(0, -.028, -.150), .013, "plane", "hot", 8); m.tube([o + A(0, -.01, -.15), o + A(0, -.01, -.34), o + A(0, -.01, -.60)], .0035, (["trail", "trail", "trail2"], lin(0, 1, 10)), "tube", n=10, N=5, grad=lin(0, 1, 10))
    for k, (z, b) in enumerate(((-.245, "trail"), (-.375, "trail2"), (-.505, "trail2"))):                                         # 꼬리: 글자판 셋(양쪽에서 읽힌다)
        h = .040 - .004 * k; c = o + A(0, -.01, z); m.bar(c - [0, 0, .052], c + [0, 0, .052], .010, h * 2, "frame", b, line=.004)
        for g in (1, -1): m.plate([(-.044, -h * .8), (.044, -h * .8), (.044, h * .8), (-.044, h * .8)], .002, "sign", b, c + A(g * .007, 0, 0), (0, 0, -g), uvbox=glyph_uv((0, 1, 3)[k], 2 + k))
    m.plate([(-.075, 0), (.075, 0), (.075, .045), (-.075, .045)], .008, "toon", "orbit", (-.42, 1.60, .25), (.86, 0, .5), col="frame", line=.004); m.plate([(-.068, .006), (.068, .006), (.068, .039), (-.068, .039)], .003, "sign", "orbit", (-.42, 1.60, .25) + A(-.003, 0, .006), (.86, 0, .5), uvbox=(2 / 8 + .02, .02, 2 / 8 + .10, .13))
    ex = lambda t: {"orbit": dict(r=[("y", -2 * pi * t)], m=(0, .04 * sin(4 * pi * t), 0)), "plane": dict(r=[("z", .30 + .12 * sin(4 * pi * t)), ("x", -.14 * cos(4 * pi * t))]), "trail": dict(r=[("y", .28 + .16 * sin(6 * pi * t - .8)), ("x", .10 * sin(4 * pi * t))]), "trail2": dict(r=[("y", .28 + .24 * sin(6 * pi * t - 1.8))]), "hem": dict(r=[("x", .03 * sin(2 * pi * t)), ("z", .025 * cos(2 * pi * t))]), "tail": dict(r=[("x", .06 * sin(2 * pi * t - .8))]), "mast": dict(r=[("z", .012 * sin(4 * pi * t))])}
    br = people(m, "vito", ex, arms=.7)                                 # 말할 때: 소식을 건네듯 손을 내밀고, 비밀 얘기처럼 몸을 기울인다
    m.anim("Talk", 8.0, lambda t: (lambda a, b: mix(br(t), ex(t * 2 % 1 if t < 1 else 1), {"spine": dict(r=[("x", .11 * b)]), "chest": dict(r=[("y", -.14 * a + .10 * b), ("x", .05 * b)]), "head": dict(r=[("z", .10 * a - .09 * b), ("y", .12 * a), ("x", .06 * b)]), "arml": dict(r=[("x", -.38 * a - .20 * b), ("z", .10 * a)]), "handl": dict(r=[("x", -.25 * a)])}))(max(beat(t, .6, .5, .9, .8), .7 * beat(t, 5.6, .45, .4, .8)), beat(t, 3.0, .7, 1.0, .8))); return m


CAST = {"mob_glyph": glyph, "mob_lantern": lantern, "mob_rush": rush, "mob_lotus": lotus, "mob_giant": giant, "mob_dragon": dragon, "npc_miro": miro, "npc_harang": harang, "npc_vito": vito}
if __name__ == "__main__":
    for n in sys.argv[1:] or CAST: CAST[n]().save(os.path.join(OUT, n + ".glb"))
