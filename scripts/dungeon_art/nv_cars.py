"""가까이 온 차만 바꿔 그릴 정교한 차. 비율(nv_props.CARS)은 가벼운 차와 같아서 바뀌는 순간이 눈에 띄지 않는다.

왜: 가벼운 차(삼각형 3700개)는 거리에서는 충분하지만 코앞에서 각진 판과 막대 등이 보인다. 차체를 촘촘한 곡면으로 뽑고 문틈·창 고무·등 속 LED·브레이크·와이퍼를 붙인다.
모양은 지어낸 것이다(실제·게임 차종을 베끼지 않음). 색 이름 "PAINT" 는 화면에서 차마다 다른 도장 색으로 바뀐다.
"""
import math
import numpy as np
from nv_props import CARS, Shape

DOORS = {"sedan": (.82, -.42, -1.15), "hatch": (.8, -.42), "coupe": (.68, -.66), "van": (1.45, .5, -1.0), "pickup": (.85, -.55)}
HANDLES = {"sedan": (-.25, -.98), "hatch": (-.22,), "coupe": (-.42,), "van": (.68, -.8), "pickup": (-.38,)}


def spline(P, m):
    """점들을 지나는 매끈한 곡선(구간마다 m 등분). 끝점은 그대로."""
    P = np.array(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        for k in range(m): t = k / m; out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-1]]


def ball(s, c, x, y, z, rx, ry, rz, n=12):
    s.grid([[(x + rx * math.cos(a) * math.sin(b), y + ry * math.sin(a) * math.sin(b), z + rz * math.cos(b)) for b in [math.pi * k / (n // 2) for k in range(n // 2 + 1)]] for a in [2 * math.pi * k / n for k in range(n + 1)]], c)


def pipe(s, c, pts, r, n=8):
    for a, b in zip(pts[:-1], pts[1:]): s.tube(c, a, b, r, n)


def wheel(s, x, y, R, sg, n=30):
    A = [2 * math.pi * k / n for k in range(n + 1)]; ring = lambda prof, c, fl=False: s.grid([[(x + R * r * math.cos(a), y + sg * d, R + R * r * math.sin(a)) for d, r in prof] for a in A], c, flip=(sg < 0) != fl)
    ring([(-.11, .70), (-.125, .84), (-.12, .94), (-.09, .99), (-.045, 1.0), (-.042, .975), (-.034, .975), (-.031, 1.0), (.031, 1.0), (.034, .975), (.042, .975), (.045, 1.0), (.09, .99), (.12, .94), (.127, .86), (.118, .82), (.122, .76), (.11, .70), (.06, .675)], "rubber")
    ring([(.112, .715), (.118, .70), (.112, .675), (.06, .655), (-.09, .65)], "rim"); ring([(-.02, .0), (-.02, .52)], "steel"); ring([(-.02, .52), (-.045, .52)], "steel"); ring([(-.09, .0), (-.09, .66)], "black")
    for k in range(12): a = 2 * math.pi * k / 12; s.tube("black", (x + R * .42 * math.cos(a), y + sg * -.016, R + R * .42 * math.sin(a)), (x + R * .42 * math.cos(a), y + sg * -.012, R + R * .42 * math.sin(a)), .008, 6)      # 브레이크 디스크 구멍
    s.box("paint_red", (x - R * .40, y + sg * .005, R + R * .10), (R * .16, .07, R * .36), taper=.9)
    for k in range(10):
        a = 2 * math.pi * k / 10 + (.13 if k % 2 else -.13); c, d = math.cos(a), math.sin(a); f = lambda r, w, o: (x + R * (r * c - w * d), y + sg * o, R + R * (r * d + w * c))
        s.add([f(.12, -.045, .075), f(.12, .045, .075), f(.67, .038, .10), f(.67, -.038, .10), f(.12, -.06, .035), f(.12, .06, .035), f(.67, .055, .06), f(.67, -.055, .06)], [(0, 1, 2, 3), (0, 3, 7, 4), (1, 5, 6, 2)], "rim")
    ring([(.04, .20), (.085, .185), (.098, .15), (.10, .09), (.106, .085), (.108, .0)], "chrome")
    for k in range(5): a = 2 * math.pi * k / 5; p = (x + R * .15 * math.cos(a), R + R * .15 * math.sin(a)); s.tube("dkmetal", (p[0], y + sg * .09, p[1]), (p[0], y + sg * .108, p[1]), .010, 6)


def car(kind):
    q = CARS[kind]; s = Shape(); L, W, R = q["L"] / 2, q["W"], q["R"]; zb = .24 + q.get("lift", 0); wb = q["wb"]; RA = R + .07; van, bed_ = q.get("van"), q.get("bed"); lerp = lambda a, b, t: a + (b - a) * max(0, min(1, t))
    G = .0045; doors = DOORS[kind]; d0, d1 = max(doors), min(doors); hood_gap = q["cowl"] + .05
    xs = {-L, L, -L + .01, L - .01, -L + .03, L - .03, -L + .06, L - .06, -L + .11, L - .11, -L + .17, L - .17, -L + .25, L - .25, q["cowl"], q["cowl"] + .02, q["tail"], q["tail"] - .02}
    xs |= {-L + .3 + (2 * L - .6) * k / 36 for k in range(37)}
    for w in wb: xs |= {w + RA * math.cos(math.pi * k / 16) for k in range(17)} | {w + RA + .012, w - RA - .012}
    gaps = list(doors) + [hood_gap] + ([q["tail"] - .16] if kind in ("sedan", "coupe") else [])
    xs = {x for x in xs if all(abs(x - g) > .02 for g in gaps)} | {g + e for g in gaps for e in (-G, G)}
    xs = sorted(xs); keep = [xs[0]]
    for x in xs[1:]:
        if x - keep[-1] > .0075 or any(abs(x - g) < G * 1.5 for g in gaps): keep.append(x)
    xs = keep; cab = lambda x: q["tail"] - .001 < x < q["cowl"] + .001; rows = []
    for x in xs:
        e = min(L - x, x + L); w = W * (1 - .13 * max(0, 1 - e / .60) ** 2) * (1 - .10 * max(0, 1 - e / .14) ** 2.4); zt = q["belt"]
        if x > q["cowl"]: zt = lerp(q["hood"], q["nose"], ((x - q["cowl"]) / (L - q["cowl"])) ** 1.7)
        elif x < q["tail"]: zt = lerp(q["deck"], q["deck"] - .07, ((q["tail"] - x) / max(.01, L + q["tail"])) ** 2)
        zt -= .085 * max(0, 1 - e / .16) ** 2; b = zb + .13 * max(0, 1 - e / .35) ** 1.5; arch = 0; near = 0
        for c in wb:
            if abs(x - c) < RA: arch = max(arch, R + math.sqrt(max(0, RA * RA - (x - c) ** 2)))
            near = max(near, math.exp(-((x - c) / (R * 1.35)) ** 2))
        lo = max(b, arch); sh = max(zt - .10, lo + .035); inn = cab(x); bed = bed_ and x < q["tail"] - .02 and e > .1; fl = .030 * near
        side = spline([(.955 * w + (.030 if arch else 0), lo), (w + fl, lerp(lo, sh, .40)), (w + fl * .5 - .006, lerp(lo, sh, .80)), (.982 * w, sh + .012), (.945 * w, sh + .058), (.90 * w, zt)], 4)
        zl = q["belt"] - .20      # 옆구리를 따라 흐르는 접힌 선
        side = [(y - .013 * math.exp(-((z - zl + .02) / .022) ** 2) + .006 * math.exp(-((z - zl - .012) / .014) ** 2), z) for y, z in side]
        if inn: top = [(.885 * w, zt - .004), (.87 * w, zt - .03)] + [(.86 * w, lerp(zt - .03, .40, k / 6)) for k in range(1, 7)] + [(.45 * w, .40), (0, .40)]
        elif bed: top = [(.885 * w, zt + .004), (.88 * w, zt - .02)] + [(.875 * w, lerp(zt - .02, .62, k / 6)) for k in range(1, 7)] + [(.45 * w, .62), (0, .62)]
        else:      # 덮개: 가운데가 살짝 부풀고 양옆에 틈과 접힌 선
            zc = lambda y: zt + .030 * (1 - (y / (.90 * w)) ** 2) * min(1, e / .2) + .010 * math.exp(-((y - .46 * w) / .05) ** 2) * min(1, e / .3); g = .82 * w
            top = [(y, zc(y)) for y in (.87 * w, g + G, g - G, .70 * w, .56 * w, .48 * w, .44 * w, .36 * w, .18 * w)] + [(0, zc(0))]
        half = [(0, b), (.45 * w, b), (.70 * w, b), (.70 * w, max(b, lo - .02))] + side + top; rows.append([(x, y, z) for y, z in half] + [(x, -y, z) for y, z in half[-2:0:-1]])
    n = len(rows[0]); h = n // 2; ns = 4 + 21      # side 는 21점
    def body(i, k):
        k = min(k, n - 1 - k); xm = (xs[i] + xs[i + 1]) / 2; thin = xs[i + 1] - xs[i] < G * 2.5; inn = cab(xm)
        if k <= 3: return "black"
        z = (rows[i][k][2] + rows[i][k + 1][2]) / 2
        if thin and k < ns - 1 and any(abs(xm - d) < G for d in doors) and z > zb + .15: return "black"
        if thin and k >= ns - 3 and any(abs(xm - g) < G for g in gaps if g not in doors): return "black"
        if k >= ns:
            if inn or (bed_ and xs[i + 1] < q["tail"]): return "plastic" if k > ns + 1 else "PAINT"
            if k == ns + 1 and (hood_gap < xm < L - .22 or (kind in ("sedan", "coupe") and -L + .1 < xm < q["tail"] - .16)): return "black"
        if k == 4 and not any(abs(xm - c) < RA for c in wb): return "plastic"      # 문턱
        return "PAINT"
    s.grid(rows, body, closed=True); s.add(rows[0], [tuple(range(n))], "PAINT"); s.add(rows[-1], [tuple(reversed(range(n)))], "PAINT")
    # 유리방: 휘어진 앞뒤 유리, 고무 테, 기둥
    zr, bw, rw = q["roof"], .90 * W, .74 * W if not van else .84 * W; zc = q["belt"]; up = zr - .07
    for sg in (-1, 1):
        F0, F1, R0, R1 = (q["cowl"], sg * bw * .97, zc), (q["rf"], sg * rw, up), (q["tail"], sg * bw * .97, zc), (q["rr"], sg * rw, up); s.tube("PAINT", F0, F1, .036, 12); s.tube("PAINT", R0, R1, .052 if not van else .04, 12)
        ms = [.0] if not van else [.55, -.9]; ms = {"sedan": [-.42], "hatch": [-.42], "pickup": [], "coupe": [-.62]}.get(kind, ms)
        cut = [F0] + [(m, sg * bw * .98, zc) for m in ms] + [R0]; tp = [F1] + [(m, sg * rw, up) for m in ms] + [R1]
        for i in range(len(ms)): s.tube("black", cut[i + 1], tp[i + 1], .038, 10)
        for i in range(len(cut) - 1):
            solid = van and i > 0; a, b, c, d = cut[i], cut[i + 1], tp[i + 1], tp[i]; V = lambda u, v: tuple((a[j] * (1 - u) + b[j] * u) * (1 - v) + (d[j] * (1 - u) + c[j] * u) * v + (sg * .022 * 4 * v * (1 - v) if j == 1 else 0) for j in range(3))
            s.grid([[V(u / 6, v / 6) for v in range(7)] for u in range(7)], "PAINT" if solid else "glass", flip=sg > 0)
            if solid: s.grid([[(p[0], p[1] - sg * .03, p[2]) for p in [V(u / 3, v / 3) for v in range(4)]] for u in range(4)], "plastic", flip=sg < 0)
            else: pipe(s, "black", [V(u / 5, 0) for u in range(6)], .011, 6); pipe(s, "black", [V(u / 5, 1) for u in range(6)], .011, 6)
        s.tube("PAINT", F1, R1, .038, 12); pipe(s, "black" if not q["grille"] else "chrome", [F0, R0], .013, 8)
    def pane(x0, z0, w0, x1, z1, w1, bul, c, fl):
        g = [[(x0 + (x1 - x0) * v / 8 + bul * (1 - (u / 6) ** 2) * (1 - .5 * v / 8), (w0 + (w1 - w0) * v / 8) * u / 6, z0 + (z1 - z0) * v / 8) for v in range(9)] for u in range(-6, 7)]; s.grid(g, c, flip=fl)
        for e in (0, 8): pipe(s, "black", [r[e] for r in g], .012, 6)
        return g
    ws = pane(q["cowl"], zc, bw * .95, q["rf"], up, rw, .085, "glass", False); pane(q["tail"], zc, bw * .95, q["rr"], up, rw, -.06, "PAINT" if van else "glass", True)
    for y0, y1 in ((.62, .02), (-.02, -.62)):      # 와이퍼
        a, b = ws[6 + round(y0 * 6)][0], ws[6 + round(y1 * 6)][2]; pipe(s, "black", [(a[0] + .02, a[1], a[2] + .015), (b[0] + .025, b[1], b[2] + .02)], .007, 5); s.box("dkmetal", (a[0] + .03, a[1], a[2] + .01), (.05, .04, .03))
    Y = [k / 8 for k in range(-8, 9)]; X = [k / 12 for k in range(13)]
    for dz, fl in ((0, 0), (-.045, 1)): s.grid([[(lerp(q["rf"] + .05, q["rr"] - .05, t), rw * y * 1.03, up + .015 + dz + (zr - up - .015) * (1 - abs(y) ** 4) * (1 - abs(2 * t - 1) ** 6)) for y in Y] for t in X], "PAINT" if not fl else "plastic", flip=bool(fl))
    ball(s, "black", q["rr"] + .22, 0, zr + .008, .07, .016, .036, 10)      # 지붕 안테나
    # 실내
    for x in ((.05, -.95) if kind in ("sedan", "hatch") else (.75,) if van else (-.15,)):
        for y in (-.40, .40):
            s.box("seat", (x, y, .55), (.5, .48, .16), taper=.92); s.box("seat", (x - .27, y, .84), (.13, .46, .56), taper=.85); s.box("seat", (x - .30, y, 1.17), (.09, .24, .16), taper=.8); [s.tube("chrome", (x - .30, y + e, 1.06), (x - .30, y + e, 1.12), .008, 6) for e in (-.06, .06)]
            [s.box("plastic", (x - .20, y + e, .84), (.03, .06, .48), taper=.8) for e in (-.19, .19)]
    cx = q["cowl"] - .18; s.box("plastic", (cx, 0, zc - .10), (.34, 1.6 * W, .18), taper=.94); s.box("dash", (cx - .175, .38, zc - .07), (.01, .34, .08)); s.box("dash", (cx - .175, 0, zc - .09), (.01, .22, .12)); s.box("plastic", (cx - .45, 0, .62), (.7, .20, .22), taper=.9)
    s.grid([[(cx - .34 + dx, .40 + r * math.cos(a), zc - .08 + r * math.sin(a)) for dx, r in ((0, .17), (.014, .178), (.014, .192), (0, .20), (-.014, .192), (-.014, .178), (0, .17))] for a in [2 * math.pi * k / 24 for k in range(25)]], "black"); s.box("black", (cx - .335, .40, zc - .08), (.02, .30, .035)); s.tube("black", (cx - .33, .40, zc - .08), (cx - .10, .40, zc - .13), .03, 8)
    # 앞
    hz = q["nose"] - .16; plan = lambda y: L + .035 - .10 * (abs(y) / W) ** 3
    def bar(c, z, hgt, dep, y0, y1, out=0.0, m=14):      # 앞면 곡선을 따라 휘는 띠
        ys = [y0 + (y1 - y0) * k / m for k in range(m + 1)]; s.grid([[(plan(y) + out - dep, y, z - hgt / 2), (plan(y) + out - dep * .25, y, z - hgt / 2), (plan(y) + out, y, z - hgt * .28), (plan(y) + out, y, z + hgt * .28), (plan(y) + out - dep * .25, y, z + hgt / 2), (plan(y) + out - dep, y, z + hgt / 2)] for y in ys], c)
    bar("PAINT", zb + .20, .16, .12, -.93 * W, .93 * W, .012); bar("black", zb + .075, .09, .10, -.86 * W, .86 * W, -.01); bar("plastic", zb + .022, .02, .16, -.88 * W, .88 * W, .035)
    for k in range(4): bar("dkmetal", zb + .045 + k * .02, .006, .02, -.60 * W, .60 * W, .0, 8)
    for sg in (-1, 1): s.tube("black", (L - .05, sg * .72 * W, zb + .08), (L + .005, sg * .72 * W, zb + .08), .045, 16); s.tube("head", (L - .02, sg * .72 * W, zb + .08), (L + .008, sg * .72 * W, zb + .08), .026, 12)
    if q["grille"]:
        bar("black", hz - .02, .25, .05, -.47 * W, .47 * W, -.012, 8); [bar("chrome", hz + .085 - k * .030, .007, .02, -.45 * W, .45 * W, .006, 8) for k in range(8)]; bar("chrome", hz + .112, .022, .04, -.49 * W, .49 * W, .012, 8); bar("chrome", hz - .15, .022, .04, -.49 * W, .49 * W, .012, 8); [s.tube("chrome", (plan(e) + .004, e, hz - .15), (plan(e) + .004, e, hz + .11), .011, 8) for e in (-.48 * W, .48 * W)]; s.box("chrome", (L + .045, 0, hz - .02), (.02, .10, .10), taper=.7)
    if q["lamp"] == "bar":
        bar("black", hz + .02, .13, .08, -.86 * W, .86 * W, -.006); bar("head", hz + .062, .012, .02, -.80 * W, .80 * W, .006)
        for sg in (-1, 1): [s.box("head", (plan(sg * (.36 + .085 * k) * W) + .002, sg * (.36 + .085 * k) * W, hz + .005), (.02, .055 * W, .045)) for k in range(6)]; bar("glass", hz + .02, .12, .03, sg * .30 * W, sg * .85 * W, .012, 6)
    else:
        for sg in (-1, 1):
            c = sg * .68 * W; bar("black", hz, .18, .10, c - .21, c + .21, -.004, 8)
            for k in range(4): y = c + sg * (-.135 + k * .09); s.tube("chrome", (plan(y) - .05, y, hz + .025), (plan(y) + .004, y, hz + .025), .036, 14, .041); s.tube("head", (plan(y) - .03, y, hz + .025), (plan(y) + .0055, y, hz + .025), .026, 12)
            bar("head", hz - .050, .012, .02, c - .185, c + .185, .004, 8); bar("glass", hz, .17, .03, c - .20, c + .20, .014, 8); s.box("amber", (L - .10, sg * .90 * W, hz + .01), (.13, .025, .05))
    # 뒤
    dz = q["deck"] - .20; back = lambda y: -(plan(y)); mark = len(s.v)
    def rbar(c, z, hgt, dep, y0, y1, out=0.0, m=14): o = len(s.v); bar(c, z, hgt, dep, y0, y1, out, m); s.v[o:] = [(-x, y, z_) for x, y, z_ in s.v[o:]]
    rbar("black", dz, .18, .07, -.86 * W, .86 * W, -.012); rbar("tail", dz + .066, .012, .02, -.80 * W, .80 * W, .004)
    for sg in (-1, 1):
        for r in range(3): [s.box("tail", (back(sg * (.42 + k * .062) * W) + .012, sg * (.42 + k * .062) * W, dz + .030 - r * .036), (.02, .046 * W, .022)) for k in range(7)]
        rbar("glass", dz, .17, .03, sg * .38 * W, sg * .86 * W, .012, 6); s.tube("chrome", (-L + .1, sg * .6 * W, zb + .05), (-L - .05, sg * .6 * W, zb + .05), .042, 18); s.tube("black", (-L - .03, sg * .6 * W, zb + .05), (-L - .0515, sg * .6 * W, zb + .05), .034, 18)
    rbar("PAINT", zb + .20, .18, .12, -.93 * W, .93 * W, .012); rbar("black", zb + .07, .10, .10, -.86 * W, .86 * W, -.01); [s.box("plastic", (-L - .01, (k - 2.5) * .12 * W, zb + .05), (.10, .012, .09)) for k in range(6)]
    s.box("black", (-L - .040, 0, zb + .235), (.02, .47, .15)); s.box("plate", (-L - .052, 0, zb + .235), (.006, .42, .11)); [s.box("black", (-L - .056, (k - 2.5) * .055, zb + .235), (.004, .028, .055)) for k in range(6)]; rbar("chrome", dz - .118, .012, .03, -.64 * W, .64 * W, .004)
    # 옆
    for sg in (-1, 1):
        s.box("plastic", (0, sg * (W - .02), zb + .05), (wb[0] - wb[1] - 2 * RA - .04, .07, .08), taper=.96)
        for x in HANDLES[kind]:
            z = q["belt"] - .155; s.box("black", (x, sg * (W - .012), z), (.19, .03, .045)); pipe(s, "chrome" if q["grille"] else "dkmetal", [(x - .085, sg * (W + .004), z), (x - .07, sg * (W + .026), z + .004), (x + .07, sg * (W + .026), z + .004), (x + .085, sg * (W + .004), z)], .0105, 8)
        mx, my, mz = q["cowl"] - .24, sg * (W + .115), q["belt"] + .085; ball(s, "PAINT", mx + .01, my, mz, .085, .125, .078, 16); s.box("chrome", (mx - .052, my, mz), (.012, .19, .105), taper=.92); s.box("black", (mx - .046, my, mz), (.012, .215, .125), taper=.92); pipe(s, "black", [(mx + .03, sg * (W - .06), q["belt"] + .01), (mx + .015, sg * (W + .06), mz - .03)], .016, 8); s.box("amber", (mx + .070, my + sg * .05, mz + .005), (.02, .09, .012))
        for x in wb: wheel(s, x, sg * (W - .10), R, sg)
        for x in wb: s.box("black", (x, sg * W * .45, R), (2 * RA, .02, .3))
        for w in wb: pipe(s, "plastic", [(w + (RA + .004) * math.cos(a), sg * (.958 * W + .030), R + (RA + .004) * math.sin(a)) for a in [math.pi * k / 18 for k in range(19)] if R + (RA + .004) * math.sin(a) > zb], .013, 6)
    if q.get("spoiler"):
        s.grid([[(-L + .22 + a, y * W, q["deck"] + .20 + b + .03 * (1 - (y / .86) ** 2)) for a, b in ((.13, -.004), (.06, .016), (-.06, .024), (-.14, .012), (-.13, -.004), (0, -.010), (.13, -.004))] for y in [k / 10 * .86 for k in range(-10, 11)]], "black"); [s.box("black", (-L + .24, sg * .6 * W, q["deck"] + .09), (.12, .03, .2)) for sg in (-1, 1)]; s.box("black", (1.55, 0, q["hood"] + .012), (.6, .5, .065), taper=.8); [s.box("dkmetal", (1.72 - k * .05, 0, q["hood"] + .048), (.012, .34, .01)) for k in range(6)]
        for k in range(5): s.box("black", (-1.22 - k * .11, 0, q["deck"] + .115 - k * .012), (.045, 1.2, .018))
    if van:
        for sg in (-1, 1): s.tube("dkmetal", (-1.5, sg * .7, zr + .06), (1.5, sg * .7, zr + .06), .020, 10)
        for x in (-1.2, 0, 1.0): s.tube("dkmetal", (x, -.75, zr + .06), (x, .75, zr + .06), .016, 8)
        s.box("steel", (-1.4, 0, zr + .18), (.9, .8, .22), taper=.95); [s.box("black", (-1.4 + (k - 3) * .11, 0, zr + .293), (.05, .6, .008)) for k in range(7)]; s.tube("dkmetal", (.6, .6, zr), (.5, .6, zr + .9), .010, 6)
        s.box("black", (-L - .006, 0, 1.25), (.012, .010, 1.5)); [s.tube("dkmetal", (-L - .03, sg * .12, 1.10), (-L - .03, sg * .12, 1.40), .012, 8) for sg in (-1, 1)]
    if kind == "pickup":
        for sg in (-1, 1): s.tube("dkmetal", (-.80, sg * .8, 1.05), (-.80, sg * .74, 1.78), .034, 14); s.tube("dkmetal", (-.80, sg * .74, 1.70), (-1.5, sg * .82, 1.12), .026, 12)
        s.tube("dkmetal", (-.80, -.74, 1.78), (-.80, .74, 1.78), .034, 14); s.box("rust", (-1.6, .2, .82), (.8, .7, .4), taper=.98); [s.box("dkmetal", (-1.6 + e, .2, .83), (.03, .72, .42)) for e in (-.25, .25)]; s.box("card", (-2.2, -.3, .78), (.5, .5, .34))
        for y in (-.45, -.15, .15, .45): s.tube("black", (-.80, y, 1.86), (-.725, y, 1.86), .075, 16); s.tube("head", (-.74, y, 1.86), (-.722, y, 1.86), .060, 16)
    return s
