"""러너 동작 모음을 만들어 runner_clips.npz 에 담는다. 모델에 넣기는 build_runner_sheet.py 가 끝에 하거나, 이 파일을 --glb 로 부른다.
존재 이유: 받은 원본(실제 사람 기록·무료 동작)에서 게임에 필요한 구간만 골라 길이와 속도를 게임에 맞춘다.
  원본은 저장소에 없으므로 결과(runner_clips.npz)를 함께 둔다 — 모델만 다시 만들 때는 원본이 필요 없다.
쓰기: .venv/bin/python scripts/dungeon_art/build_runner_motion.py [--glb preview/runner.glb]   (원본 받는 곳은 README 「동작 원본」)"""
import argparse
import json
import os
import struct
import numpy as np
from runner_mocap import *

HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, "out", "motion_src"); NPZ = os.path.join(HERE, "runner_clips.npz"); NPZ_M = os.path.join(HERE, "runner_m_clips.npz")
CREDIT = "Runner motion: idle adapted from 100STYLE (Ian Mason, Sebastian Starke, Taku Komura, 2022, CC BY 4.0, https://www.ianxmason.com/100style/); other clips adapted from Mesh2Motion (CC0)"
LOOPS = ("idle", "ready", "walk", "jog", "run")


def keys(t, ks):
    """[(초, 값)…] 사이를 처음과 끝이 느린 곡선으로 잇는다. 같은 값을 두 번 적으면 그동안 머문다"""
    T, V = np.array(ks, float).T; k = np.clip(np.searchsorted(T, t, "right") - 1, 0, len(T) - 2); u = np.clip((t - T[k]) / (T[k + 1] - T[k]), 0, 1); return V[k] + (V[k + 1] - V[k]) * u ** 3 * (10 - 15 * u + 6 * u * u)


# 살아 있는 듯 서 있기: 기록한 사람은 8초 내내 거의 꼼짝하지 않는다 → 무게를 다른 다리로 옮기고(+ 왼쪽) 둘러보는(+ 왼쪽, 라디안) 때를 여기서 정한다
ALIVE = dict(runner=([(0, .6), (2.6, .6), (3.5, -1), (6.6, -1), (7.6, .6), (9, .6)], [(0, 0), (1.0, 0), (1.45, .42), (2.7, .42), (3.4, -.10), (5.0, -.10), (5.5, -.46), (6.5, -.38), (7.2, 0), (9, 0)]),
             miro=([(0, -1), (1.9, -1), (2.9, .9), (5.8, .9), (6.8, -1), (8, -1)], [(0, .05), (.8, .05), (1.3, .34), (2.4, .30), (3.1, 0), (4.4, 0), (4.9, -.36), (6.0, -.30), (6.7, .05), (8, .05)]),
             harang=([(0, .5), (3.4, .5), (4.9, -.6), (6.4, -.6), (7.8, .5), (8, .5)], [(0, 0), (2.0, 0), (2.8, .22), (4.2, .22), (5.0, 0), (5.6, 0), (6.4, -.20), (7.0, -.18), (7.9, 0), (8, 0)]),
             vito=([(0, 1), (2.4, 1), (3.3, -.8), (5.0, -.8), (5.9, 1), (8, 1)], [(0, -.1), (.5, -.1), (.95, .50), (1.7, .50), (2.3, -.42), (3.6, -.42), (4.3, .08), (5.6, .08), (6.1, .30), (7.0, .30), (7.6, -.1), (8, -.1)]))


def alive(rig, D, pel, t, who, k=1.0):
    """무게가 실린 쪽으로 골반이 가면서 반대쪽 골반이 내려가고, 허리·어깨는 거꾸로 기울어 균형을 잡는다. 둘러볼 때는 머리가 먼저, 가슴이 0.12초 뒤에 따라간다"""
    dur = ALIVE[who][0][-1][0]; w = keys(t % dur, ALIVE[who][0]) * k; late = keys((t - .12) % dur, ALIVE[who][0]) * k; look = keys(t % dur, ALIVE[who][1]); body = keys((t - .12) % dur, ALIVE[who][1]); br = np.sin(4 * np.pi * t / dur)      # 한 바퀴에 숨 두 번
    pel = pel + np.stack([.030 * w, -.007 * np.abs(w), -.004 * w], 1); q = lambda x, y, z: qmul(qaxis("Y", y), qmul(qaxis("X", x), qaxis("Z", z))); o = np.zeros_like(w); D = D.copy()
    A = {"pelvis": q(o, .045 * w, .050 * w), "spine_01": q(o, .02 * w + .06 * body, .005 * w), "spine_02": q(-.006 * br, -.01 * late + .14 * body, -.028 * late), "spine_03": q(-.012 * br, -.03 * late + .22 * body, -.045 * late), "neck_01": q(-.004 * br, .55 * look, -.02 * late), "Head": q(.05 * np.abs(look), look, .012 * late - .10 * look)}
    for i, n in enumerate(rig.names):                                    # 팔은 가슴을, 다리는 골반을 따라간다(발은 solve 가 제자리에 붙인다)
        a = A.get(n); j = i
        while a is None and j >= 0: j = rig.parent[j]; a = A.get(rig.names[j]) if j >= 0 else None
        if n.startswith(("thigh", "calf", "foot", "ball")) or a is None: continue
        if n.startswith(("upperarm", "lowerarm")): a = qslerp(np.broadcast_to([0, 0, 0, 1.0], a.shape), a, .7)      # 늘어뜨린 팔은 덜 따라 돈다
        D[:, i] = qmul(a, D[:, i])
    return D, pel


def build(rig, male=False):
    """male: 남자 러너. 같은 동작을 남자 뼈대에 옮기되 걷기·달리기는 남자가 걷고 뛴 기록을 섞고, 소매가 부풀어 팔을 조금 더 벌린다"""
    out = {}; meta = {}
    glb = lambda f: read_glb(os.path.join(SRC, "m2m", f + ".glb"), 0, 60)
    to = lambda m, nm=None: Clip(*retarget(rig, m, nm), m.fps)
    m2m = lambda f, flip=False: to(mirror(glb(f)) if flip else glb(f))
    relaxed = m2m("idle-subtle")

    def bvh(kind, a, b):                                                # 곧게 간 구간을 잘라 앞(+Z)을 보게 돌리고 제자리 동작으로
        m = read_bvh(os.path.join(SRC, "100style", f"Neutral_{kind}.bvh")); h = m.p[:, 0]; d = (h[b] - h[a]) * (1, 0, 1); T = np.linalg.norm(d); still = T < .2
        fw = qrot(m.q[a:b, 0], np.array([0, 0, 1.0])).mean(0); y = np.arctan2(fw[0], fw[2]) if still else np.arctan2(d[0], d[2]); r = qaxis("Y", -y)
        o = (m.p[a:b, [m.i["LeftToe"], m.i["RightToe"]]].mean((0, 1)) * (1, 0, 1))[None] if still else h[a] * (1, 0, 1) + d * np.linspace(0, 1, b - a + 1)[:, None]
        c = to(Motion(m.names, m.parent, m.rest_q, m.rest_p, qmul(r, m.q[a:b + 1]), qrot(r, m.p[a:b + 1] - o[:, None]), 60), BVH)
        if still: z = np.mean([c.ank[x][:, 2].mean() for x in "lr"]) - rig.p[rig.i["foot_r"], 2]; c.pel[:, 2] -= z; c.ank = {x: v - (0, 0, z) for x, v in c.ank.items()}
        return fingers(look(c, .2))

    def look(c, a):                                                     # 기록한 사람이 바닥을 보고 걸어서 고개를 a 라디안 든다
        for b, w in (("neck_01", .4), ("Head", 1)): c.D[:, rig.i[b]] = qmul(qaxis("X", -a * w), c.D[:, rig.i[b]])
        return c

    def fingers(c):                                                     # 사람 기록에는 손가락이 없다 → 힘을 뺀 손 모양
        for s, _ in SIDES:
            h = rig.i["hand_" + s]
            for f in FING: k = rig.i[f + s]; c.D[:, k] = qmul(c.D[:, h], qmul(qinv(relaxed.D[0, h]), relaxed.D[0, k]))
        return c

    def cycle(f):                                                       # 제자리 반복 동작을 왼발이 닿는 순간부터 시작하게 돌린다
        c = m2m(f); t = solve(rig, m2m(f)); lo = rig.soles(t.D, rig.fk(t.D, t.pel), "l")[..., 1].min(1); on = lo < .03; k = next((i for i in range(1, len(on)) if on[i] and not on[i - 1]), 0)
        r = lambda a: np.concatenate([a[k:-1], a[:k + 1]]); c = Clip(r(c.D), r(c.pel), {x: r(v) for x, v in c.ank.items()}, 60); n = c.at(np.linspace(0, len(c.D) - 1, 61) / 60); n.fps = 60; return n

    def hang(c, out_, bend, drop, still=0):                                            # 늘어뜨린 팔을 가슴 기준으로 out_ 도 벌리고 팔꿈치를 bend 도 더 굽히고, 아래팔은 drop 도 안으로 되돌려 아래로 늘어지게 한다(러너는 옷과 기계 팔이 두꺼워 기록대로 두면 몸에 파묻힌다). still = 걸을 때 팔이 벌어졌다 오므라드는 폭을 줄이는 정도(0~1)
        ch = c.D[:, rig.i["spine_03"]].copy(); q = lambda x, a: qmul(ch, qmul(qaxis(x, np.radians(a)), qinv(ch)))
        for s, k in (("l", 1), ("r", -1)):
            u = qrot(qmul(qinv(ch), c.D[:, rig.i["upperarm_" + s]]), rig.p[rig.i["lowerarm_" + s]] - rig.p[rig.i["upperarm_" + s]]); w = np.degrees(np.arctan2(k * u[:, 0], np.hypot(u[:, 1], u[:, 2])))
            for top, a in (("upperarm_" + s, q("Z", k * (out_ + (w.mean() - w) * still))), ("lowerarm_" + s, qmul(q("Z", -k * drop), q("X", -bend)))):
                for i in range(len(rig.names)):
                    j = i
                    while j >= 0 and rig.names[j] != top: j = rig.parent[j]
                    if j >= 0: c.D[:, i] = qmul(a, c.D[:, i])
        return c

    def even(c):                                                        # 왼쪽 걸음과 오른쪽 걸음을 좌우로 뒤집어 평균 낸다 → 한쪽 팔만 뻣뻣하거나 몸이 한쪽으로 기운 것이 없어진다
        n = len(c.D) - 1; h = (np.arange(n + 1) + n // 2) % n; o = [rig.i[x[:-2] + {"_l": "_r", "_r": "_l"}[x[-2:]]] if x[-2:] in ("_l", "_r") and x[:-2] + {"_l": "_r", "_r": "_l"}[x[-2:]] in rig.i else i for i, x in enumerate(rig.names)]
        D = c.D[h][:, o] * np.array([1, -1, -1, 1.0]); X = np.array([-1, 1, 1.0]); a = {"l": c.ank["r"][h] * X, "r": c.ank["l"][h] * X}
        return Clip(qslerp(c.D, D, .5), (c.pel + c.pel[h] * X) / 2, {x: (c.ank[x] + a[x]) / 2 for x in "lr"}, c.fps)

    def calm(c, yaw, roll, side):                                       # 골반이 돌고 기울고 옆으로 가는 폭을 줄인다. 윗몸은 그대로 두고 발은 solve 가 제자리에 붙인다
        i = rig.i["pelvis"]; q = c.D[:, i]; f = qrot(q, np.array([0, 0, 1.0])); y = np.arctan2(f[:, 0], f[:, 2]); u = qrot(qmul(qaxis("Y", -y), q), np.array([0, 1.0, 0])); z = np.arctan2(-u[:, 0], u[:, 1])
        c.D[:, i] = qmul(qaxis("Y", y * yaw), qmul(qaxis("Z", z * roll), qmul(qaxis("Z", -z), qmul(qaxis("Y", -y), q)))); m = c.pel[:, 0].mean(); c.pel[:, 0] = m + (c.pel[:, 0] - m) * side; return c

    def upright(c, pel, chest, head):                                   # 윗몸을 도 단위로 편다: 골반 pel → 가슴 chest 까지 고르게 늘리고, 고개는 head 만큼 들어 앞을 보게 한다. 팔은 가슴을 따라간다
        A = {"pelvis": pel, "spine_01": pel + (chest - pel) / 3, "spine_02": pel + (chest - pel) * 2 / 3, "spine_03": chest, "neck_01": (chest + head) / 2, "Head": head}
        for i, n in enumerate(rig.names):
            j = i
            while j >= 0 and rig.names[j] not in A: j = rig.parent[j]
            if j >= 0 and not n.startswith(("thigh", "calf", "foot", "ball")): c.D[:, i] = qmul(qaxis("X", -np.radians(A[rig.names[j]])), c.D[:, i])
        return c

    def clear(n, s, a, b, deg, edge=.16):                               # 한 번 하는 동작에서 a~b 초 동안만 s 쪽 팔을 deg 도 벌린다(손이 허벅지를 뚫고 지나가는 순간)
        c = out[n]; t = np.arange(len(c.D)) / 30; w = np.clip(np.minimum((t - a) / edge + 1, (b - t) / edge + 1), 0, 1); w = w * w * (3 - 2 * w); ch = c.D[:, rig.i["spine_03"]].copy(); q = qmul(ch, qmul(qaxis("Z", np.radians(deg) * w * (1 if s == "l" else -1)), qinv(ch)))
        for i in range(len(rig.names)):
            j = i
            while j >= 0 and rig.names[j] != "upperarm_" + s: j = rig.parent[j]
            if j >= 0: c.D[:, i] = qmul(q, c.D[:, i])

    def brace(c, hit=.2):                                               # 막기: 원본은 자세를 잡고 멈춰 있다 → hit 초에 충격을 받아 무릎과 윗몸이 눌렸다가 되돌아오게 한다
        c = upright(c, 0, 4, 13); c.ank["l"] = c.ank["l"] - (0, .038, 0)      # 고개를 들어 앞을 보고, 떠 있던 뒷발 끝을 바닥에 댄다
        t = np.maximum(np.arange(len(c.D)) / 30 - hit, 0); k = np.exp(-6.5 * t) * np.sin(13 * t) * 1.55 + .22 * np.sin(5 * t); c.pel = c.pel + np.stack([0 * k, -.040 * k, -.045 * k], 1); up = {"spine_01": 2, "spine_02": 5, "spine_03": 8, "neck_01": 4, "Head": -2}
        for i, n in enumerate(rig.names):
            j = i
            while j >= 0 and rig.names[j] not in up: j = rig.parent[j]
            if j >= 0: c.D[:, i] = qmul(qaxis("X", np.radians(up[rig.names[j]]) * k), c.D[:, i])
        return solve(rig, c)

    def add_gait(n, c, dur, stride=1.0, **k): c, v = gait(rig, c, dur, 32, stride, **k); out[n] = c; meta[n] = {"loop": True, "dur": dur, "speed": round(v, 3)}

    def add_loop(n, c, fps):                                            # 서 있는 반복 동작: 끝 0.5초를 처음과 겹쳐 잇는다
        m = int(.5 * c.fps); N = len(c.D) - m; w = np.linspace(0, 1, m); w = w * w * (3 - 2 * w); a = Clip(c.D[:N], c.pel[:N], {x: v[:N] for x, v in c.ank.items()}, c.fps); head = Clip(c.D[:m], c.pel[:m], {x: v[:m] for x, v in c.ank.items()}, c.fps); tail = Clip(c.D[N:], c.pel[N:], {x: v[N:] for x, v in c.ank.items()}, c.fps).mix(head, w)
        a.D[:m], a.pel[:m] = tail.D, tail.pel
        for x in "lr": a.ank[x][:m] = tail.ank[x]
        dur = N / c.fps; k = a.at(np.arange(int(round(dur * fps))) / fps); k.fps = fps
        if n == "idle": k.D, k.pel = alive(rig, k.D, k.pel, np.arange(len(k.D)) / fps * ALIVE["runner"][0][-1][0] / (len(k.D) / fps), "runner")
        out[n] = solve(rig, k); meta[n] = {"loop": True, "dur": round(len(k.D) / fps, 4), "speed": 0}

    def add(n, *parts, blend=.08, floor=True):
        c = solve(rig, join(rig, parts, 30, blend), floor); out[n] = c; meta[n] = {"loop": False, "dur": round((len(c.D) - 1) / 30, 4), "speed": 0}

    # ── 서 있기·이동(숫자는 원본의 프레임) ──
    add_loop("idle", hang(look(bvh("ID", 420, 960), .13), 14 if male else 11, 10, 9), 15)
    add_loop("ready", (lambda c: Clip(np.concatenate([c.D, c.D[1:31]]), np.concatenate([c.pel, c.pel[1:31]]), {x: np.concatenate([v, v[1:31]]) for x, v in c.ank.items()}, 60))(m2m("fighting-idle")), 20)
    if male:
        add_gait("walk", hang(calm(even(cycle("walk-female").mix(cycle("walk-relaxed"), .5)), .5, .5, .45), 8, 5, 6, .7), 1.06, 1.15)
        add_gait("jog", upright(even(cycle("run-female").mix(cycle("jog"), .35)), 0, 10, 16), .74); add_gait("run", upright(cycle("jog").mix(cycle("sprint"), .82), 6, 22, 27), .66, 1.03)
    else:
        add_gait("walk", hang(calm(even(cycle("walk-female")), .5, .55, .45), 6, 5, 6, .7), 1.02, 1.2)
        add_gait("jog", upright(even(cycle("run-female")), 0, 11, 17), .76); add_gait("run", upright(cycle("run-female").mix(cycle("sprint"), .82), 6, 23, 27), .68, 1.03)
    # ── 한 번 하는 동작: (원본, 시작 초, 끝 초, 나올 길이) ──
    late = lambda u: u ** 1.5; early = lambda u: 1 - (1 - u) ** 2
    for n, flip in (("shot", True), ("shot_l", False)):
        add(n, (m2m("spell-simple-enter", flip), .28, .52, .11, late), (m2m("spell-simple-shoot", flip), 0, .42, .22), (m2m("spell-simple-exit", flip), .08, .5, .24), blend=.05)
    add("wave", (m2m("power-burst"), 1.92, 2.26, .20, early), (m2m("two-hand-blast"), 0, .42, .36), blend=.07)
    add("trap", (m2m("attack-ground-pound"), .10, .36, .20), (m2m("attack-ground-pound"), .36, .74, .19, late), (m2m("attack-ground-pound"), .74, 1.02, .26), blend=0)
    add("guard", (m2m("defend"), 0, .9, .72)); out["guard"] = brace(out["guard"]); add("hurt", (m2m("hit-chest"), 0, .38, .38)); add("drink", (m2m("consume"), .06, 1.29, 1.2))
    add("sweep", (m2m("kick-spin"), .04, 1.24, .76)); add("roll", (m2m("roll"), .06, 1.30, .84)); add("down", (m2m("death-d"), .22, 2.16, 1.4))
    clear("sweep", "r", .48, .55, 24); clear("roll", "r", .42, .68, 20)
    for n, c in out.items():                                            # 골반이 앞뒤로 흘러가는 만큼은 게임이 옮긴다 → 제자리로
        if n in ("roll", "sweep"): c.pel[:, [0, 2]] -= np.linspace(0, 1, len(c.D))[:, None] * (c.pel[-1] - c.pel[0])[[0, 2]]
    return out, meta


PEOPLE = os.path.join(HERE, "cast_idle.npz"); PB = dict(root="pelvis", spine="spine_01", chest="spine_03", neck="neck_01", head="Head", arml="upperarm_l", forel="lowerarm_l", armr="upperarm_r", forer="lowerarm_r")


def people(rig):
    """동네 사람 셋의 서 있는 동작: 같은 기록에서 서로 다른 8초를 골라 '평균 자세에서 얼마나 움직였나'만 남긴다(자세는 저마다 다르다) → cast_idle.npz"""
    m = read_bvh(os.path.join(SRC, "100style", "Neutral_ID.bvh")); out = {}; fps = 15; n = 8 * fps
    for who, a in (("miro", 420), ("harang", 720), ("vito", 1050)):
        k = slice(a, a + 511); f = qrot(m.q[k, 0], np.array([0, 0, 1.0])).mean(0); y = qaxis("Y", -np.arctan2(f[0], f[2])); D, pel, _ = retarget(rig, Motion(m.names, m.parent, m.rest_q, m.rest_p, qmul(y, m.q[k]), qrot(y, m.p[k]), 60), BVH)
        t = np.arange(n + 1) * 4; w = np.clip(t / 30, 0, 1); w = w * w * (3 - 2 * w); j = np.minimum(t + 480, 510); D = np.stack([qslerp(D[j, b], D[t, b], w) for b in range(D.shape[1])], 1); pel = pel[j] * (1 - w[:, None]) + pel[t] * w[:, None]
        D, pel = alive(rig, D, pel, np.arange(n + 1) / fps, who); D[-1], pel[-1] = D[0], pel[0]
        for b, src in PB.items(): q = unwrap(D[:, rig.i[src]]); out[f"{who}.{b}"] = unwrap(qmul(q, qinv(qnorm(q.mean(0))))).astype("<f4")
        out[who + ".move"] = (pel - pel.mean(0)).astype("<f4")
    np.savez_compressed(PEOPLE, credit=np.array(CREDIT), **out)


def save(clips, meta, npz=NPZ):
    d = {"meta": np.array(json.dumps({"credit": CREDIT, "clips": meta}))}
    for n, c in clips.items(): d[n + ".D"] = np.round(c.D * 32767).astype("<i2"); d[n + ".pel"] = c.pel.astype("<f4")
    np.savez_compressed(npz, **d)


def inject(path, npz=NPZ):
    """runner_clips.npz 의 동작을 glb 에 넣는다(들어 있던 동작은 버린다). 변하지 않는 뼈는 값을 하나만 적어 작게 만든다"""
    rig = Rig(path); z = np.load(npz); info = json.loads(str(z["meta"])); js, bin_ = glb_json(path); node = {n.get("name"): k for k, n in enumerate(js["nodes"])}
    old = {k for a in js.pop("animations", []) for s in a["samplers"] for k in (s["input"], s["output"])}; keep = [k for k in range(len(js["accessors"])) if k not in old]
    remap = {k: i for i, k in enumerate(keep)}; views = []; blob = bytearray(); vm = {}
    def put(b, extra=None):
        while len(blob) % 4: blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(b), **(extra or {})}); blob.extend(b); return len(views) - 1
    def view(k):
        if k not in vm: v = js["bufferViews"][k]; o = v.get("byteOffset", 0); vm[k] = put(bin_[o:o + v["byteLength"]], {x: v[x] for x in ("byteStride", "target") if x in v})
        return vm[k]
    accs = [{**js["accessors"][k], "bufferView": view(js["accessors"][k]["bufferView"])} for k in keep]
    for im in js.get("images", []):
        if "bufferView" in im: im["bufferView"] = view(im["bufferView"])
    for m in js["meshes"]:
        for p in m["primitives"]:
            p["attributes"] = {a: remap[k] for a, k in p["attributes"].items()}
            if "indices" in p: p["indices"] = remap[p["indices"]]
            for t in p.get("targets", []): t.update({a: remap[k] for a, k in t.items()})
    for s in js.get("skins", []): s["inverseBindMatrices"] = remap[s["inverseBindMatrices"]]
    def accessor(x, kind):
        x = np.asarray(x, "<f4"); a = {"bufferView": put(x.tobytes()), "componentType": 5126, "count": len(x), "type": kind}
        if kind == "SCALAR": a["min"] = [float(x.min())]; a["max"] = [float(x.max())]
        accs.append(a); return len(accs) - 1
    def rots(x):                                                         # 회전은 16비트 정수로 충분하다(오차 0.004도)
        accs.append({"bufferView": put(np.round(x * 32767).astype("<i2").tobytes()), "componentType": 5122, "normalized": True, "count": len(x), "type": "VEC4"}); return len(accs) - 1
    js["animations"] = []
    for n, m in info["clips"].items():
        D = qnorm(z[n + ".D"].astype(float)); pel = z[n + ".pel"].astype(float)
        if m["loop"]: D = np.concatenate([D, D[:1]]); pel = np.concatenate([pel, pel[:1]])
        q = rig.local(D); ts = accessor(np.linspace(0, m["dur"], len(D)), "SCALAR"); t0 = accessor([0], "SCALAR"); sm, ch = [], []
        def add(b, path_, inp, outp): sm.append({"input": inp, "output": outp, "interpolation": "LINEAR"}); ch.append({"sampler": len(sm) - 1, "target": {"node": node[b], "path": path_}})
        for k, b in enumerate(rig.names):
            still = np.abs(q[:, k] - q[:1, k]).max() < 2e-3; add(b, "rotation", t0 if still else ts, rots(q[:1, k] if still else q[:, k]))
        add("pelvis", "translation", ts, accessor(qrot(qinv(rig.root_q), pel - rig.root_p), "VEC3")); js["animations"].append({"name": n, "samplers": sm, "channels": ch, "extras": m})
    js["accessors"] = accs; js["bufferViews"] = views; js["buffers"] = [{"byteLength": len(blob) + (-len(blob) % 4)}]; js["asset"]["copyright"] = info["credit"]
    while len(blob) % 4: blob.append(0)
    j = json.dumps(js, separators=(",", ":"), ensure_ascii=False).encode(); j += b" " * (-len(j) % 4)
    open(path, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(blob)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))


def slim(path):
    """모델을 모양 그대로 가볍게 한다: 윤곽선 껍질은 면마다 따로 있던 같은 자리의 꼭짓점을 하나로 합치고(색이 하나라 무늬 좌표도 필요 없다), 뼈에 붙는 비율은 1바이트로 적는다. 휴대폰에서 읽고 그리는 양을 줄이려는 것이다"""
    js, bin_ = glb_json(path); T = {5126: "<f4", 5123: "<u2", 5121: "u1", 5122: "<i2", 5125: "<u4"}; C = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}; blob = bytearray(); views = []; accs = []; done = {}
    def read(i):
        a = js["accessors"][i]; v = js["bufferViews"][a["bufferView"]]; t = np.dtype(T[a["componentType"]]); c = C[a["type"]]
        return np.array(np.ndarray((a["count"], c), t, bytes(bin_), v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride") or t.itemsize * c, t.itemsize)))
    def view(b, target=None):
        while len(blob) % 4: blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(b), **({"target": target} if target else {})}); blob.extend(b); return len(views) - 1
    def put(x, kind, target=None, norm=False):
        ct = {"<f4": 5126, "<u2": 5123, "|u1": 5121, "<i2": 5122, "<u4": 5125}[x.dtype.str]; a = {"bufferView": view(x.tobytes(), target), "componentType": ct, "count": len(x), "type": kind, **({"normalized": True} if norm else {})}
        if kind in ("VEC3", "SCALAR") and ct == 5126: a["min"], a["max"] = x.min(0).tolist(), x.max(0).tolist()
        accs.append(a); return len(accs) - 1
    def same(i):                                                         # 손대지 않는 자료는 그대로 옮긴다
        if i not in done: a = js["accessors"][i]; done[i] = put(read(i), a["type"], None, a.get("normalized", False))
        return done[i]
    for m in js["meshes"]:
        for p in m["primitives"]:
            assert not p.get("targets"); at = p["attributes"]; X = {k: read(i) for k, i in at.items()}; ix = read(p["indices"])[:, 0]; w = X.get("WEIGHTS_0")
            if w is not None and w.dtype.kind == "f":
                q = np.floor(w / np.maximum(w.sum(1, keepdims=True), 1e-9) * 255 + .5).astype(int); q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1); X["WEIGHTS_0"] = q.astype("u1"); X["JOINTS_0"] = np.where(q > 0, X["JOINTS_0"], 0).astype(X["JOINTS_0"].dtype)
            if js["materials"][p["material"]].get("name") == "outline":
                for k in [k for k in X if k.startswith("TEXCOORD")]: del X[k]
                key = np.concatenate([np.round(X["POSITION"], 6)] + [X[k].astype(float) for k in ("JOINTS_0", "WEIGHTS_0") if k in X], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
                N = np.zeros((len(first), 3)); np.add.at(N, inv, X["NORMAL"]); X = {k: v[first] for k, v in X.items()}; X["NORMAL"] = (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)).astype("<f4"); f = inv[ix].reshape(-1, 3)
                ix = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])].ravel(); order = {}; ix = np.array([order.setdefault(i, len(order)) for i in ix.tolist()]); o = np.fromiter(order, int); X = {k: v[o] for k, v in X.items()}      # 쓰는 차례대로 다시 놓는다
            kind = {"POSITION": "VEC3", "NORMAL": "VEC3", "TEXCOORD_0": "VEC2"}; p["attributes"] = {k: put(np.ascontiguousarray(v), kind.get(k, "VEC4"), 34962, k == "WEIGHTS_0" and v.dtype.kind == "u") for k, v in X.items()}
            p["indices"] = put(ix.astype("<u2" if len(X["POSITION"]) < 65536 else "<u4")[:, None], "SCALAR", 34963)
    for s in js.get("skins", []): s["inverseBindMatrices"] = same(s["inverseBindMatrices"])
    for a in js.get("animations", []):
        for s in a["samplers"]: s["input"], s["output"] = same(s["input"]), same(s["output"])
    for im in js.get("images", []):
        if "bufferView" in im: v = js["bufferViews"][im["bufferView"]]; o = v.get("byteOffset", 0); im["bufferView"] = view(bin_[o:o + v["byteLength"]])
    while len(blob) % 4: blob.append(0)
    js["accessors"], js["bufferViews"], js["buffers"] = accs, views, [{"byteLength": len(blob)}]; j = json.dumps(js, separators=(",", ":"), ensure_ascii=False).encode(); j += b" " * (-len(j) % 4)
    open(path, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(blob)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--glb", default=os.path.join(HERE, "preview", "runner.glb")); ap.add_argument("--no-build", action="store_true"); ap.add_argument("--male", action="store_true", help="남자 러너(preview/runner_m.glb)"); a = ap.parse_args(); npz = NPZ_M if a.male else NPZ
    if a.male and a.glb == ap.get_default("glb"): a.glb = os.path.join(HERE, "preview", "runner_m.glb")
    if not a.no_build:
        rig = Rig(a.glb); clips, meta = build(rig, a.male); save(clips, meta, npz)
        if not a.male: people(rig)
        for n, m in meta.items(): print(f"{n:8} {m['dur']:.2f}초  속도 {m['speed']}")
    inject(a.glb, npz); slim(a.glb); print("동작 자료", os.path.getsize(npz) // 1024, "KB, 모델", round(os.path.getsize(a.glb) / 1e6, 2), "MB")
