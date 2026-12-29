"""균열 유형마다 하나씩 두는 보스 → preview/cast/mob_g_*.glb

존재 이유: 졸개는 열두 계통이라 넉넉한데 보스는 간판 용 하나뿐이었다. 설계는 '보스 다양성 중심'(CBT-05)이고 구역마다 보스가 있다(CTY-05).
    그래서 균열 유형(RFT-06)의 분위기와 몹 성질(KNW-07)이 몸에서 읽히는 보스를 유형마다 만든다(사용자 2026-12-29 「보스 만들기」).
콘셉트: 한 장소의 간판과 기계가 통째로 뜯겨 나와 붉은 심 둘레에 뭉친 것. 눈·입·머리·다리가 없고 동물을 닮지 않는다(CBT-02). 노랑은 위험 예고에만 쓰므로 넣지 않는다.
방식: 다른 적과 같은 규칙(build_grow.py)을 그대로 쓴다 — 다섯 단계로 자라고, 체력이 절반이면 변신해 공격이 바뀐다(CBT-05 '체력 절반에서 패턴 하나를 더한다').

사용: .venv/bin/python scripts/dungeon_art/build_boss.py [이름 …]
"""
import sys
from build_grow import *
from build_grow import crate, rim, heart, six, shards


# ═════════ 1. 공장(기계 구역 · 열 · 냉각 약함) — 과열 용광로 ═════════
def furnace():
    """꺼지지 않는 용광로. 굴뚝을 꽂고 프레스 기계를 둘러 세우며 자란다. 평소에는 프레스 넷을 내리찍고(장판),
    변신하면 뚜껑이 열려 심이 솟고 굴뚝이 사방으로 누워 포문이 된다(탄막). 껍데기 틈이 늘 벌겋게 달아 있어 '냉각 약함'이 보인다"""
    y = 2.0; q = Seed("mob_g_furnace", y, [.70, .82, .96, 1.12, 1.32]); up = [(0, v, 0) for v in (-.02, .0, .0, 0, 0)]
    dr = lambda a: A(sin(a), 0, cos(a)); sd = lambda a: A(cos(a), 0, -sin(a))
    q.part("mid", "root", (0, y, 0), 1, None, up); q.part("top", "mid", (0, 3.05, 0), 1); q.part("heart", "mid", (0, 3.05, 0), 1, [.80, .88, .95, 1, 1.06]); q.part("gear", "mid", (0, .85, 0), 2, [0, .72, .9, 1, 1.12], fly=0); q.part("belt", "mid", (0, 1.55, 0), 4, fly=0); q.part("rail", "mid", (0, 3.20, 0), 5, fly=0)
    ST = [(1, 1.95, .28), (4, 1.45, .24), (3, 1.10, .27), (4, 1.30, .24), (2, 1.60, .28), (4, 2.15, .30)]; SA = [TAU * (150 + 60 * i) / 360 for i in range(6)]; SA = [SA[0], TAU * 90 / 360, TAU * 30 / 360, TAU * 330 / 360, TAU * 270 / 360, TAU * 210 / 360]      # 붙는 단계·높이·굵기. 1·2·3단계 굴뚝이 120도씩 벌어져 있어 셋만으로도 변신이 고르다
    SR = 1.52                                                            # 굴뚝은 몸 옆에 낮게 선다 → 가운데가 비어 심이 어느 쪽에서도 보인다(사용자 "중심부 저게 숨어버리면은 안 될 것 같은데")
    for i, (b, L, r) in enumerate(ST): q.part(f"s{i}", "top", A(0, 2.20, 0) + dr(SA[i]) * SR, b, [0 if k + 1 < b else (.8, .9, 1, 1, 1.1)[k] for k in range(N)])
    for i in range(6): q.part(f"w{i}", "top", A(0, 3.05, 0) + dr(TAU * i / 6) * .98, 5)
    PB = (2, 3, 2, 3); PA = [TAU * (i + .5) / 4 for i in range(4)]; RH = 2.55
    for i in range(4): q.part(f"b{i}", "mid", A(0, 2.35, 0) + dr(PA[i]) * 1.12, PB[i], [0 if k + 1 < PB[i] else (0, .74, .84, .95, 1.05)[k] for k in range(N)]); q.part(f"h{i}", f"b{i}", A(0, 2.95, 0) + dr(PA[i]) * RH, PB[i])
    m = q.model(hz=5.0, z=.42, soft={"s": 3.0, "w": 2.4, "top": 4.0, "rail": 3.0}, sway=.35)

    def band(w, c, r, h, N=12): c = A(*c); m.sweep([c - A(0, h / 2, 0), c + A(0, h / 2, 0)], [(r, r), (r, r)], "toon", w, N, (1, 0, 0), col="frame", flat=True, caps=True, line=.010); m.ring(c + A(0, h * .5, 0), r, .016, w, "hot", N=N * 2, n=4)

    # 용광로 몸: 붉은 껍데기, 검은 갈비, 갈비 사이로 새는 불빛
    prof = [(.82, .62), (.95, .96), (1.35, 1.16), (1.95, 1.22), (2.50, 1.12), (2.90, .92), (3.05, .86)]; t = lin(0, 1, 15); Y = np.interp(t, lin(0, 1, len(prof)), [p[0] for p in prof]); R = np.interp(t, lin(0, 1, len(prof)), [p[1] for p in prof])
    m.sweep(np.stack([0 * Y, Y, 0 * Y], 1), np.stack([R, R], 1), "Main", "mid", 28, (1, 0, 0), grad=.3)
    for i in range(8):
        a = TAU * (i + .5) / 8; d = dr(a); yy = (.90, 1.35, 1.95, 2.50, 2.98); rr = (.80, 1.24, 1.31, 1.20, .92)
        for k in range(4): m.bar(d * rr[k] + A(0, yy[k], 0), d * rr[k + 1] + A(0, yy[k + 1], 0), .17, .15, "frame", "mid", up=d, line=.012)
        a = TAU * i / 8; d = dr(a)
        for g in (-.13, 0, .13): m.tube([d * 1.27 + sd(a) * g + A(0, 1.62 + abs(g), 0), d * 1.29 + sd(a) * g + A(0, 2.22 - abs(g), 0)], .032, "mid", "hot", N=5)                  # 달아오른 환기 틈
    for yy, rr, w in ((.90, .86, .085), (1.36, 1.26, .07), (2.50, 1.20, .07), (3.04, .98, .10)): rim(m, "mid", (0, yy, 0), rr, w, "y", (0, 1), 32)
    for i in range(12): a = TAU * i / 12; m.ball(dr(a) * 1.03 + A(0, 3.12, 0), .055, "mid", "toon", 6, col="steel")
    m.sweep([(0, .92, 0), (0, .55, 0)], [(.62, .62), (.30, .30)], "toon", "mid", 10, (1, 0, 0), col="inner", flat=True, caps=True, line=.010); m.ring((0, .62, 0), .44, .035, "mid", "hot", N=24, n=6); shards(m, "mid", (0, .60, 0), 6, .20, .34, .08, (-1.3, -.7))
    # 심: 뚜껑 자리에서 위로 드러나 내려다봐도 보인다
    m.sweep([(0, 2.95, 0), (0, 3.25, 0), (0, 3.62, 0)], [(.62, .62), (.40, .40), (.34, .34)], "Main", "heart", 14, (1, 0, 0)); [m.bar(dr(TAU * i / 6) * .66 + A(0, 3.0, 0), dr(TAU * i / 6) * .42 + A(0, 3.70, 0), .10, .12, "frame", "heart", up=dr(TAU * i / 6), line=.008) for i in range(6)]
    m.ball((0, 4.08, 0), .42, "heart", "core", 18)                       # 다른 적처럼 집게·조각이 심 앞을 지나면 솟았을 때 눈·입처럼 보인다 → 앞을 비우고 아래에서만 받친다
    m.sweep([(0, 3.66, 0), (0, 3.78, 0)], [(.36, .36), (.54, .54)], "toon", "heart", 12, (1, 0, 0), col="frame", flat=True, caps=True, line=.008); m.ring((0, 3.79, 0), .55, .032, "heart", "hot", N=32, n=6)
    for i in range(12): a = TAU * i / 12; m.spike(dr(a) * .57 + A(0, 3.74, 0), dr(a) + A(0, .10, 0), .34 + .12 * (i % 2), .065, "heart")
    # 톱니바퀴
    o = A(0, .85, 0); rim(m, "gear", o, 1.42, .13, "y", (0, 1), 40); m.ring(o + A(0, .14, 0), 1.42, .024, "gear", "hot", N=44, n=5, arc=(.03, .80))
    for i in range(12): a = TAU * i / 12; d = dr(a); m.bar(o + d * 1.44, o + d * 1.80, .34, .22, "grey" if i % 3 else "frame", "gear", line=.012, taper=.66)
    for i in range(6): a = TAU * (i + .5) / 6; m.bar(o + dr(a) * .70, o + dr(a) * 1.38, .12, .10, "steel", "gear", line=.008); m.spike(o + dr(a) * 1.5 - A(0, .10, 0), dr(a) * .8 - A(0, .7, 0), .36, .09, "gear")
    # 굴뚝: 붉은 통 + 검은 띠, 끝은 벌겋게 단 포문
    for i, (b, L, r) in enumerate(ST):
        w = f"s{i}"; c = A(0, 2.20, 0) + dr(SA[i]) * SR; e = A(0, 1, 0); t = lin(0, 1, 9)
        m.bar(c - e * .12, c + e * .20, r * 2.7, r * 2.7, "frame", w, up=dr(SA[i]), line=.012); m.bar(c - dr(SA[i]) * .45 + e * .02, c + e * .02, .30, .20, "steel", w, line=.010); m.sweep(np.stack([c[0] + 0 * t, c[1] + .15 + (L - .15) * t, c[2] + 0 * t], 1), np.stack([r * (1.05 - .25 * t)] * 2, 1), "Main", w, 16, (1, 0, 0), grad=.3)
        for f in (.34, .68): band(w, c + e * L * f, r * (1.16 - .25 * f), .13)
        for g in (0, 1, 2): a = SA[i] + TAU * (g + .5) / 3; k = dr(a) * r * 1.06; m.tube([c + k + e * .25, c + k * .92 + e * L * .92], .020, w, "hot" if g else "tube", N=5, grad=.4)
        n_ = c + e * L; m.sweep([n_ - e * .10, n_ + e * .16], [(r * .98, r * .98), (r * 1.18, r * 1.18)], "toon", w, 12, (1, 0, 0), col="frame", flat=True, caps=True, line=.012); m.sweep([n_ + e * .165, n_ + e * .19], [(r * .86, r * .86), (r * .80, r * .80)], "hot", w, 10, (1, 0, 0), caps=True)
        for g in range(4): a = TAU * (g + .3 * i) / 4; m.spike(n_ + dr(a) * r * .55 + e * .2, dr(a) * .35 + e, .30 + .12 * (g % 2), .06, w)                                  # 뿜다 굳은 불 조각
    # 굴뚝 사이의 공장 간판
    for i in range(6): a = TAU * i / 6; d = dr(a); sign_blade(m, A(0, 3.05, 0) + d * .98, A(0, 1, 0) + d * .75, sd(a), (.62, .78, .92, 1.0, .92, .78)[i], .42, i, f"w{i}", th=.07, rows=4, start=i % 4); m.bar(A(0, 2.95, 0) + d * .9, A(0, 3.2, 0) + d * 1.02, .30, .14, "frame", f"w{i}", up=d, line=.008)
    # 컨베이어: 허리를 도는 띠와 실려 가는 상자
    o = A(0, 1.55, 0); [m.ring(o + A(0, g, 0), 1.72, .034, "belt", "toon", N=44, n=5, col="steel", line=.006) for g in (-.10, .10)]
    for i in range(24): a = TAU * i / 24; m.bar(o + dr(a) * 1.52, o + dr(a) * 1.90, .30, .07, "inner" if i % 2 else "frame", "belt", line=.006)
    for i in range(5): a = TAU * i / 5; crate(m, "belt", o + dr(a) * 1.72 + A(0, .24, 0), (.36, .36, .32), a, 0, i, hurt=0, face=4)
    # 프레스: 밖으로 뻗은 들보 끝에 피스톤과 무거운 머리
    for i in range(4):
        a = PA[i]; d, s = dr(a), sd(a); w, h = f"b{i}", f"h{i}"; p = A(0, 2.35, 0) + d * 1.12; e = A(0, 2.95, 0) + d * RH; u = A(0, 1, 0)
        m.ball(p, .24, w, "toon", 10, col="steel", line=.010)
        for g in (-1, 1): m.bar(p + s * g * .20, e + s * g * .20 + u * .30, .13, .17, "frame", w, line=.012); m.bar(p + s * g * .16 - u * .35, e + s * g * .16 - d * .55 + u * .05, .09, .09, "steel", w, line=.008)
        for f in (.25, .5, .75): c = p + (e - p) * f; m.bar(c - s * .26 + u * .22 * f, c + s * .26 + u * .22 * f, .08, .08, "grey", w, line=.006)
        m.tube([p + u * .30, e - d * .35 + u * .52], .028, w, "hot", N=5); m.sweep([e - u * .12, e + u * .82], [(.31, .31), (.31, .31)], "Main", w, 14, (1, 0, 0), grad=.3); band(w, e + u * .82, .37, .14); band(w, e - u * .10, .38, .14); m.spike(e + u * .86, u + d * .3, .42, .10, w)
        m.sweep([e + u * .96, e - u * 1.15], [(.15, .15), (.15, .15)], "toon", h, 10, (1, 0, 0), col="steel", flat=True, caps=True, line=.008); k = e - u * 1.42
        m.bar(k + u * .34, k - u * .06, 1.02, 1.02, "frame", h, up=d, line=.016); m.bar(k - u * .06, k - u * .34, 1.02, 1.02, "grey", h, up=d, line=.016, taper=.84); m.bar(k - u * .345, k - u * .365, .74, .74, "frame", h, up=d, mat="hot", line=0)                 # 바닥은 벌겋게 단 쇳면
        for v in (d, -d, s, -s): x = np.cross(u, v); m.tube([k + v * .52 + x * .40 + u * .14, k + v * .52 - x * .40 + u * .14], .030, h, "hot", N=5)
        for g in (-1, 1): m.spike(k + d * .50 + s * g * .46, d + s * g * .8 - u * .2, .34, .09, h); m.spike(k - d * .42 + s * g * .46 + u * .30, s * g - u * -.6, .28, .08, h)
        cable(m, [p + u * .1 + s * .3, p + d * .5 + s * .42 - u * .35, e + s * .36 - u * .35 - d * .3, e + s * .33], w, .026)
    # 프레스 넷을 잇는 천장 레일
    o = A(0, 3.52, 0); rim(m, "rail", o, RH, .12, "y", (0, 1), 56); m.ring(o + A(0, .13, 0), RH, .022, "rail", "hot", N=60, n=5, arc=(.02, .86))
    for i in range(8): a = TAU * i / 8; m.spike(o + dr(a) * (RH + .08), dr(a) + A(0, .30, 0), .50, .10, "rail"); m.bar(o + dr(a) * (RH - .16), o + dr(a) * (RH + .16), .16, .24, "steel", "rail", line=.008)
    for i in range(4): a = TAU * i / 4; sign_blade(m, o + dr(a) * (RH + .06) - A(0, .62, 0), A(0, 1, 0), sd(a), 1.15, .52, i * 2 + 1, "rail", th=.08, rows=3, start=i)

    out = lambda a, k: ((cos(a), 0, -sin(a)), k)                                     # 바깥으로 k 만큼 눕힌다
    lay = lambda f: {f"s{i}": dict(r=[out(SA[i], f(i))]) for i in range(6)}; sign = lambda k: {f"w{i}": dict(r=[out(TAU * i / 6, k)]) for i in range(6)}
    press = lambda f: {f"h{i}": dict(m=(0, f(i), 0)) for i in range(4)}; gy = lambda t, k=1: {"gear": dict(r=[("y", TAU * t * k)]), "belt": dict(r=[("y", -TAU * t * k)])}

    def fn(n, t):
        if n == "Idle": return mix(gy(t), press(lambda i: .16 * wv(t, .25 * i)), lay(lambda i: .03 * wv(t, .16 * i)), {"mid": dict(m=(0, .05 * wv(t), 0), r=[("z", .02 * wv(t, .2))]), "heart": dict(s=1 + .08 * wv(t, 0, 2))})
        if n == "Walking": return mix(gy(t), press(lambda i: .42 * wv(t, .5 * (i % 2)) + .10), lay(lambda i: .06 * wv(t, .1 + .16 * i)), {"mid": dict(m=(0, .10 * abs(sin(TAU * t)), 0), r=[("x", .05), ("z", .05 * wv(t))])})                       # 마주 보는 프레스끼리 번갈아 찧으며 다가온다
        if n == "Running": return mix(gy(t), press(lambda i: .50 * wv(t, .25 * i) + .10), {f"s{i}": dict(r=[("x", -.16 + .05 * wv(t, .16 * i))]) for i in range(6)}, {"mid": dict(m=(0, .08 * abs(sin(TAU * t)), 0), r=[("x", .15), ("z", .04 * wv(t))])})
        if n == "Jump": k = ss(t * 1.3); s = .03 * k * sin(26 * pi * t); return mix(press(lambda i: 1.05 * k + s), {f"b{i}": dict(r=[out(PA[i], -.16 * k)]) for i in range(4)}, lay(lambda i: -.10 * k), {"gear": dict(r=[("y", -.6 * k)]), "mid": dict(m=(0, .22 * k, 0)), "heart": dict(s=1 + .30 * k)})      # 프레스 넷을 끝까지 끌어올린다
        if n == "Punch": a, d = aim(t); return mix(press(lambda i: 1.05 * a - .98 * d), {f"b{i}": dict(r=[out(PA[i], -.16 * a + .06 * d)]) for i in range(4)}, lay(lambda i: -.10 * a + .22 * d), sign(.20 * d), {"gear": dict(r=[("y", -.6 * a)]), "mid": dict(m=(0, .22 * a - .10 * d, 0)), "heart": dict(s=1 + .30 * a - .1 * d)})      # 한꺼번에 내리찍고 굴뚝이 덜컹 벌어진다
        k = ss(t); f = lambda i, v: v * bounce(min(1, t * (1.0 + .07 * i)), .55, .06)
        return mix(lay(lambda i: f(i, (1.15, .7, 1.75, 1.3, .9, 1.45)[i])), sign(.9 * k), press(lambda i: -.30 * k), {f"b{i}": dict(r=[out(PA[i], f(i, (.10, .16, .06, .13)[i]))]) for i in range(4)}, {"gear": dict(r=[("y", .8 * k), ("x", .10 * k)]), "rail": dict(m=(0, -1.2 * bounce(t, .62, .05), 0), r=[("x", .10 * k), ("z", -.08 * k)]), "mid": dict(m=(0, -.45 * bounce(t), 0), r=[("z", .10 * k)]), "heart": dict(s=1 - .30 * k, m=(0, -.75 * bounce(t), 0), r=[("z", -.25 * k)])})

    # 변신 = 열린 용광로: 프레스 넷을 땅에 박아 몸을 버티고, 굴뚝과 간판이 사방으로 누워 돌며 심이 솟는다
    LS = (0, .10, .05, .14, .08, .03)

    def open_(k=lambda b: 1.0, spin=0.0, lie=0.0, push=0.0, core=0.0):
        d = {"top": dict(r=[("y", spin)]), "gear": dict(r=[("y", -spin)]), "belt": dict(r=[("y", spin)])}
        for i in range(6): u = k(f"s{i}"); d[f"s{i}"] = dict(r=[out(SA[i], (1.50 + lie) * u)], m=tuple(dr(SA[i]) * (-.28 + push) * u + A(0, .92 * u, 0)), s=1 + (1.95 / ST[i][1] * (1.25 if i % 2 else 1.45) - 1) * .55 * u); u = k("w"); d[f"w{i}"] = dict(r=[out(TAU * i / 6, .72 * u + .4 * lie)])
        for i in range(4): d[f"b{i}"] = dict(r=[out(PA[i], .10 * k("b"))], m=tuple(dr(PA[i]) * .10 * k("b"))); d[f"h{i}"] = dict(m=(0, -.84 * k("b"), 0))
        u = k("heart"); d["heart"] = dict(m=(0, (.10 + .5 * core) * u, 0), s=1 + (.18 + .5 * core) * u); d["mid"] = dict(m=(0, -.08 * k("b"), 0)); u = k("rail"); d["rail"] = dict(m=(0, -2.28 * u, 0), s=1 + .20 * u); return d

    def alt(n, t):
        if n == "Shift": lt = {"b": 0, "rail": .12, "w": .16, "heart": .34, **{f"s{i}": .20 + LS[i] for i in range(6)}}; return mix(open_(lambda b: ss((t - lt[b]) / .42), TAU * ss(t)), {"root": dict(r=[("y", .03 * sin(18 * pi * t) * (1 - t))])})      # 프레스를 땅에 박고 → 굴뚝이 차례로 넘어가고 → 심이 솟는다
        if n == "Idle": return mix(open_(spin=TAU * t, core=.06 * wv(t, 0, 2)), {"root": dict(m=(0, .03 * wv(t), 0))})
        if n in ("Walking", "Running"): g = 1 if n == "Walking" else 1.4; return mix(open_(spin=TAU * t), press(lambda i: .34 * g * max(0, wv(t, .5 * (i % 2)))), {"root": dict(r=[("x", .03 * g), ("z", .03 * g * wv(t))], m=(0, .04 * abs(sin(TAU * t)), 0))})
        if n == "Jump": k = ss(t * 1.3); return open_(spin=-.9 * k + .03 * k * sin(24 * pi * t), lie=-.62 * k, push=-.18 * k, core=.35 * k)                       # 굴뚝을 반쯤 접어 불을 모으고
        if n == "Punch": a, d = aim(t); return mix(open_(spin=-.9 * a + 1.9 * ss(t * 1.4), lie=-.62 * a + .07 * d, push=-.18 * a + .42 * d, core=.35 * a - .10 * d), {"root": dict(m=(0, -.04 * d, 0))})                          # 확 펼치며 사방으로 쏜다
        k = ss(t); return mix(open_(spin=1.0 * k * (2 - k), core=-1.0 * k), {f"s{i}": dict(r=[out(SA[i], (.22, .30, .18, .34, .25, .20)[i] * bounce(t, .5 + .03 * i, .08))]) for i in range(6)}, {"mid": dict(m=(0, -.02 * bounce(t), 0), r=[("z", .04 * k)])}, press(lambda i: .06 * k))
    six(m, fn, (3.4, 1.8, 1.1), (1.0, .8, 1.6), alt=alt, cycB=(4.2, 2.6, 1.6))


BOSS = {"mob_g_furnace": furnace}
if __name__ == "__main__":
    for n in sys.argv[1:] or BOSS: BOSS[n]()
