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
    체력이 절반이 되면 터져 흩어진 부품이 둘레 땅에 꽂혀 러너를 가둔 공장이 되고, 마지막에는 공장이 심으로 빨려 들어가 작고 빠른 놈이 된다. 껍데기 틈이 늘 벌겋게 달아 있어 '냉각 약함'이 보인다"""
    y = 2.0; q = Seed("mob_g_furnace", y, [.70, .82, .96, 1.12, 1.32]); up = [(0, v, 0) for v in (-.02, .0, .0, 0, 0)]
    dr = lambda a: A(sin(a), 0, cos(a)); sd = lambda a: A(cos(a), 0, -sin(a))
    q.part("mid", "root", (0, y, 0), 1, None, up); q.part("top", "mid", (0, 3.05, 0), 1); q.part("drum", "mid", (0, 1.9, 0), 1); q.part("ped", "mid", (0, 3.05, 0), 1, [.80, .88, .95, 1, 1.06]); q.part("heart", "mid", (0, 4.08, 0), 1, [.80, .88, .95, 1, 1.06]); q.part("gear", "mid", (0, .85, 0), 2, [0, .72, .9, 1, 1.12], fly=0); q.part("belt", "mid", (0, 1.55, 0), 4, fly=0); q.part("rail", "mid", (0, 3.20, 0), 5, fly=0)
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
    m.sweep(np.stack([0 * Y, Y, 0 * Y], 1), np.stack([R, R], 1), "Main", "drum", 28, (1, 0, 0), grad=.3)
    for i in range(8):
        a = TAU * (i + .5) / 8; d = dr(a); yy = (.90, 1.35, 1.95, 2.50, 2.98); rr = (.80, 1.24, 1.31, 1.20, .92)
        for k in range(4): m.bar(d * rr[k] + A(0, yy[k], 0), d * rr[k + 1] + A(0, yy[k + 1], 0), .17, .15, "frame", "drum", up=d, line=.012)
        a = TAU * i / 8; d = dr(a)
        for g in (-.13, 0, .13): m.tube([d * 1.27 + sd(a) * g + A(0, 1.62 + abs(g), 0), d * 1.29 + sd(a) * g + A(0, 2.22 - abs(g), 0)], .032, "drum", "hot", N=5)                  # 달아오른 환기 틈
    for yy, rr, w in ((.90, .86, .085), (1.36, 1.26, .07), (2.50, 1.20, .07), (3.04, .98, .10)): rim(m, "drum", (0, yy, 0), rr, w, "y", (0, 1), 32)
    for i in range(12): a = TAU * i / 12; m.ball(dr(a) * 1.03 + A(0, 3.12, 0), .055, "drum", "toon", 6, col="steel")
    m.sweep([(0, .92, 0), (0, .55, 0)], [(.62, .62), (.30, .30)], "toon", "drum", 10, (1, 0, 0), col="inner", flat=True, caps=True, line=.010); m.ring((0, .62, 0), .44, .035, "drum", "hot", N=24, n=6); shards(m, "drum", (0, .60, 0), 6, .20, .34, .08, (-1.3, -.7))
    # 심: 뚜껑 자리에서 위로 드러나 내려다봐도 보인다
    m.sweep([(0, 2.95, 0), (0, 3.25, 0), (0, 3.62, 0)], [(.62, .62), (.40, .40), (.34, .34)], "Main", "ped", 14, (1, 0, 0)); [m.bar(dr(TAU * i / 6) * .66 + A(0, 3.0, 0), dr(TAU * i / 6) * .42 + A(0, 3.70, 0), .10, .12, "frame", "ped", up=dr(TAU * i / 6), line=.008) for i in range(6)]
    m.ball((0, 4.08, 0), .42, "heart", "core", 18)                       # 다른 적처럼 집게·조각이 심 앞을 지나면 솟았을 때 눈·입처럼 보인다 → 앞을 비우고 아래에서만 받친다
    m.sweep([(0, 3.66, 0), (0, 3.78, 0)], [(.36, .36), (.54, .54)], "toon", "ped", 12, (1, 0, 0), col="frame", flat=True, caps=True, line=.008); m.ring((0, 3.79, 0), .55, .032, "ped", "hot", N=32, n=6)
    for i in range(12): a = TAU * i / 12; m.spike(dr(a) * .57 + A(0, 3.74, 0), dr(a) + A(0, .10, 0), .34 + .12 * (i % 2), .065, "ped")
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
        m.sweep([e + u * 1.30, e - u * 1.15], [(.15, .15), (.15, .15)], "toon", h, 10, (1, 0, 0), col="steel", flat=True, caps=True, line=.008); k = e - u * 1.42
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
        return mix(lay(lambda i: f(i, (1.15, .7, 1.75, 1.3, .9, 1.45)[i])), sign(.9 * k), press(lambda i: -.30 * k), {f"b{i}": dict(r=[out(PA[i], f(i, (.10, .16, .06, .13)[i]))]) for i in range(4)}, {"gear": dict(r=[("y", .8 * k), ("x", .10 * k)]), "rail": dict(m=(0, -1.2 * bounce(t, .62, .05), 0), r=[("x", .10 * k), ("z", -.08 * k)]), "mid": dict(m=(0, -.45 * bounce(t), 0), r=[("z", .10 * k)]), "ped": dict(m=(0, -.55 * bounce(t), 0), r=[("z", -.25 * k)]), "heart": dict(s=1 - .30 * k, m=(.22 * k, -.62 * bounce(t), 0))})

    # 변신 1(체력 절반) = 갇힌 공장: 용광로가 터지고, 튕겨 나간 부품이 러너 둘레의 땅에 차례로 꽂혀 공장 한 채가 선다.
    #   왜: 졸개의 변신은 '모양이 바뀐 적'이다. 보스는 앞에 서 있던 적이 '나를 가둔 장소'가 되어 싸움의 꼴이 바뀐다(사용자 "얘는 좀 뻔하지 않는 그런 게 있었으면"). 심은 한가운데 허공에 떠 어디서나 보인다.
    #   둘레 반지름 약 7 m = 보스 자리에 늘 트여 있는 넓이(rft.boss_open)
    RA = 5.2; LAND = (.30, .42, .34, .46, .38, .50); up_ = lambda t, a, w: ss((t - a) / w)

    def yard(k=lambda b: 1.0, hop=lambda b: 0.0, spin=0.0, lean=0.0, ram=lambda i: 0.0, core=0.0, swell=0.0):
        d = {}
        for i in range(6): u = k(f"s{i}"); d[f"s{i}"] = dict(r=[out(SA[i], (-.08 + lean) * u)], m=tuple(dr(SA[i]) * (RA - SR) * u + A(0, -2.12 * u + hop(f"s{i}"), 0)), s=1 + (2.9 / ST[i][1] - 1) * .62 * u)
        for i in range(6): u = k(f"w{i}"); a = TAU * i / 6; d[f"w{i}"] = dict(r=[out(a, -.80 * u)], m=tuple(dr(a) * 4.0 * u + A(0, .72 * u + hop(f"w{i}"), 0)), s=1 + .75 * u)
        for i in range(4): u = k(f"b{i}"); d[f"b{i}"] = dict(r=[("y", pi * u)], m=tuple(dr(PA[i]) * 3.75 * u + A(0, .42 * u + hop(f"b{i}"), 0))); d[f"h{i}"] = dict(m=(0, ram(i) * u, 0))
        u = k("rail"); d["rail"] = dict(m=(0, -.10 * u + hop("rail"), 0), s=A(1 + .98 * u, 1 + .3 * u, 1 + .98 * u)); u = k("gear"); d["gear"] = dict(r=[("y", spin)], m=(0, -.76 * u, 0), s=A(1 + .95 * u, 1 - .45 * u, 1 + .95 * u)); d["belt"] = dict(r=[("y", -spin)], m=(0, -1.42 * u, 0), s=A(1 + 1.45 * u, 1 - .2 * u, 1 + 1.45 * u))
        u = k("drum"); d["drum"] = dict(m=(0, -1.80 * u, 0), s=1 + .12 * u); d["ped"] = dict(m=(0, -1.95 * u, 0)); u = k("heart"); d["heart"] = dict(m=(0, (-.70 + core) * u + hop("heart"), 0), s=1 + (.10 + swell) * u); return d

    def alt(n, t):
        if n == "Shift":
            lt = {"drum": (.20, .30), "heart": (.55, .35), "rail": (.34, .30), "gear": (.26, .34), **{f"s{i}": (.18 + .5 * (LAND[i] - .30), .30) for i in range(6)}, **{f"b{i}": (.24 + .05 * i, .34) for i in range(4)}, **{f"w{i}": (.36 + .03 * i, .32) for i in range(6)}}
            hop = lambda b: dict(s=1.5, b=1.3, w=1.4, r=.6, h=1.0).get(b[0], 0) * sin(pi * min(1, max(0, (t - (lt[b][0] if b != "heart" else .18)) / (lt[b][1] if b != "heart" else .6)))); q = up_(t, 0, .14) * (1 - up_(t, .16, .06))
            return mix(yard(lambda b: up_(t, *lt[b]), hop, TAU * ss(t)), {f"s{i}": dict(r=[out(SA[i], -.16 * q)]) for i in range(6)}, {"mid": dict(m=(.05 * q * sin(30 * pi * t), -.22 * q, 0)), "heart": dict(s=1 + .55 * q)})          # 움츠리며 달아오르다 → 터지며 사방으로 튕겨 나가고 → 하나씩 땅에 꽂힌다
        bob = lambda a, f=1: (lambda i: a * wv(t, .25 * i, f))
        if n == "Idle": return yard(spin=TAU * t, ram=bob(.10), core=.12 * wv(t), swell=.07 * wv(t, 0, 2))
        if n in ("Walking", "Running"): g = 1 if n == "Walking" else 1.5; return mix(yard(spin=TAU * t, ram=bob(.22 * g), core=.16 * wv(t, 0, 2), swell=.07 * wv(t, 0, 2)), {"heart": dict(m=(.55 * g * wv(t), 0, .55 * g * wv(t, .25)))})                       # 공장은 서 있고 심만 안에서 떠돈다
        if n == "Jump": k = ss(t * 1.3); return yard(spin=-.5 * k, lean=.16 * k, ram=lambda i: .55 * k + .03 * k * sin(26 * pi * t + i), core=.45 * k, swell=.32 * k)                       # 프레스 넷이 올라가고 굴뚝이 뒤로 젖는다
        if n == "Punch": f = lambda i: ss((t - .10 - .17 * i) / .06) * (1 - ss((t - .30 - .17 * i) / .22)); g = lambda i: 1 - ss((t - .04 - .17 * i) / .06); a = 1 - ss(t * 4); w = ss(t * 5) * (1 - ss((t - .62) / .3)); return yard(spin=-.5 * a + 1.4 * ss(t), lean=.16 * a - .30 * w, ram=lambda i: .55 * g(i) - 1.52 * f(i), core=.45 * a - .15 * w, swell=.32 * a + .1 * w)      # 시계처럼 차례로 내리찍는 동안 굴뚝이 안쪽을 겨눈다
        k = ss(t); f = lambda i: bounce(min(1, t * (1 + .06 * i)), .55, .06)
        return mix(yard(spin=.6 * k, ram=lambda i: -1.40 * f(i), core=-1.7 * bounce(t, .6, .1), swell=-.45 * k), {f"s{i}": dict(r=[out(SA[i], (1.45, 1.3, 1.5, 1.38, 1.42, 1.5)[i] * f(i))]) for i in range(6)}, {f"w{i}": dict(m=(0, -3.2 * f(i), 0), r=[out(TAU * i / 6, 1.2 * f(i))]) for i in range(6)}, {"rail": dict(m=(0, -3.15 * bounce(t, .62, .04), 0))}, {f"b{i}": dict(m=(0, -1.25 * f(i), 0)) for i in range(4)})

    # 변신 2(마지막) = 벌거벗은 심: 공장이 통째로 심에 빨려 들어가 작고 빠른 놈이 된다. 커지기만 하는 졸개와 거꾸로다. 톱니·컨베이어·레일이 세 겹으로 엇갈려 돈다
    PC = 1.75

    def bare(k=lambda b: 1.0, spin=0.0, wide=1.0, thorn=1.0, flat=0.0):
        """k: 0 = 갇힌 공장, 1 = 벌거벗은 심"""
        base = yard(spin=0.0); d = {}
        def go(b, r=(), m=(0, 0, 0), s=1.0): u = k(b); o = base[b]; d[b] = dict(r=[(a, g * (1 - u)) for a, g in o.get("r", [])] + [(a, g * u) for a, g in r], m=tuple(A(*o.get("m", (0, 0, 0))) * (1 - u) + A(*m) * u), s=A(1, 1, 1) * o.get("s", 1) * (1 - u) + A(1, 1, 1) * s * u)
        for i in range(6): a = SA[i]; go(f"s{i}", [out(a, 1.57)], dr(a) * (.62 * wide - SR) + A(0, PC - 2.20, 0), .40 * thorn); a = TAU * i / 6; go(f"w{i}", [out(a, .55)], dr(a) * (1.10 * wide - .98) + A(0, PC - 3.05, 0), .50 * thorn)
        for i in range(4): a = PA[i] + spin; go(f"b{i}", [("y", spin)], dr(a) * 1.35 * wide - dr(PA[i]) * 1.12 + A(0, PC - 2.45 + .35 * sin(2 * a), 0), .26); d[f"h{i}"] = dict(m=(0, 0, 0))
        tilt = 1 - flat; go("rail", [("y", spin), ("z", .55 * tilt)], (0, PC - 3.30, 0), .50 * wide); go("gear", [("y", -spin), ("x", 1.25 * tilt)], (0, PC - .85, 0), .74 * wide); go("belt", [("y", spin), ("z", -1.05 * tilt)], (0, PC - 1.55, 0), .84 * wide)
        go("drum", (), (0, PC - 1.9, 0), .02); go("ped", (), (0, PC - 3.05, 0), .02); go("heart", (), (0, PC - 4.08, 0), 1.55); return d

    def last(n, t):
        if n == "Shift":
            lt = {"heart": .30, "drum": .10, "ped": .10, "rail": .34, "gear": .20, "belt": .27, **{f"s{i}": .08 + .05 * i for i in range(6)}, **{f"b{i}": .16 + .05 * i for i in range(4)}, **{f"w{i}": .24 + .04 * i for i in range(6)}}; q = sin(pi * min(1, t / .30)) if t < .30 else 0
            return mix(bare(lambda b: ss((t - lt[b]) / .42) ** 1.6), {"root": dict(r=[("y", TAU * ss(t))]), "heart": dict(m=(0, .5 * q, 0), s=1 + .5 * sin(pi * ss(t)))})                                       # 부품이 땅에서 뽑혀 소용돌이치며 빨려 든다
        if n == "Idle": return mix(bare(spin=TAU * t, wide=1 + .04 * wv(t, 0, 2)), {"root": dict(m=(.10 * wv(t), .10 * wv(t, .2, 2), 0))})
        if n in ("Walking", "Running"): g = 1 if n == "Walking" else 1.7; return mix(bare(spin=TAU * t), {"root": dict(r=[("x", .16 * g), ("z", .20 * wv(t))], m=(.35 * g * wv(t), .10 * wv(t, .2, 2), 0))})                      # 좌우로 꺾으며 달려든다
        if n == "Jump": k = ss(t * 1.4); return mix(bare(spin=-2.0 * k, wide=1 - .30 * k, thorn=1 - .35 * k, flat=k), {"root": dict(m=(.04 * k * sin(28 * pi * t), .25 * k, -.9 * k)), "heart": dict(s=1 + .40 * k)})          # 세 고리가 한 장으로 포개지며 바짝 움츠렸다가
        if n == "Punch": a, d = aim(t); return mix(bare(spin=-2.0 * a + 3.4 * ss(t * 1.3), wide=1 - .30 * a + .65 * d, thorn=1 - .35 * a + .9 * d, flat=a + .5 * d), {"root": dict(m=(0, .25 * a - .1 * d, -.9 * a + 3.4 * d)), "heart": dict(s=1 + .40 * a)})      # 총알처럼 들이받으며 가시를 편다
        k = ss(t); e = lambda i: ss((t - .22 - .012 * i) / .34); fall = lambda i: bounce(min(1, max(0, (t - .24 - .012 * i) / .62)), .6, .07); D = bare(spin=1.2 * k)
        def fly(b, i, a, R, y0, y1, s, tip): u, f = e(i), fall(i); o = D[b]; D[b] = dict(r=o["r"] + [out(a, tip * u)], m=tuple(A(*o["m"]) + dr(a) * R * u + A(0, 1.5 * sin(pi * min(1, u)) * (1 - f) + (y1 - y0) * f, 0)), s=A(1, 1, 1) * o["s"] * (1 + (s - 1) * u))
        for i in range(6): fly(f"s{i}", i, SA[i], 2.6 + .5 * (i % 3), PC, .22, 2.0, .10); fly(f"w{i}", i + 6, TAU * i / 6, 2.0 + .7 * (i % 2), PC, .10, 1.5, .95)
        for i in range(4): fly(f"b{i}", i + 3, PA[i], 2.4, PC, .35, 2.4, .5)
        for b, i, y1, s in (("rail", 4, .12, 3.1), ("gear", 7, .10, 1.7), ("belt", 2, .14, 2.2)): u, f = e(i), fall(i); o = D[b]; D[b] = dict(r=[(a, g * (1 - f) if a != "y" else g) for a, g in o["r"]], m=tuple(A(*o["m"]) + A(0, (y1 - PC) * f, 0)), s=A(1, 1, 1) * o["s"] * (1 + (s - 1) * u))
        q = ss(t / .22); D["heart"] = dict(m=(0, PC - 4.08 - .0 * k, 0), s=1.55 * (1 + .55 * q) * (1 - .97 * ss((t - .24) / .16))); return D                                                                                    # 부풀다 터지고, 부품이 제 크기로 튕겨 나가 쏟아진다
    six(m, fn, (3.4, 1.8, 1.1), (1.0, .8, 1.6), alt=alt, cycB=(5.0, 3.2, 2.2), hitB=(1.1, 1.7, 1.8), shift=2.4, last=last, cycC=(1.5, 1.1, .7), hitC=(.65, .7, 2.2), shiftC=1.9)


BOSS = {"mob_g_furnace": furnace}
if __name__ == "__main__":
    for n in sys.argv[1:] or BOSS: BOSS[n]()
