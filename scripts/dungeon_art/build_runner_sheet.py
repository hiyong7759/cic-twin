"""러너(여자) — 사용자 캐릭터 시트의 앞·옆·뒤 그림에서 잰 치수로 처음부터 깎아 만든다 → runner.glb(동작 16개) + 렌더.

왜: 사람 몸 위에 옷을 입힌 것(build_runner.py)은 시트와 계속 달랐고, 공개 모델(build_runner_stock.py)은 임시였다.
    사용자 2026-12-22 "다시 러너 기존 레퍼런스 이미지 참고해서 다시 만들어봐".
방식: 숫자는 모두 시트 그림의 픽셀 좌표다(앞모습 x / 옆모습 x / 세로 y). 단면을 쌓아 형태를 만들고, 판·선·주머니는 그 자리에 비춰 붙인다.
    얼굴에는 눈코입이 없다(시트와 같음). 시트 그림 자체는 저장소에 넣지 않는다.
조각: slot_<칸>_<변형> — README 표. 실행: blender -b --python build_runner_sheet.py -- [--views front,side,back] [--flat] [--no-glb]
"""
import sys, os, math, argparse
import numpy as np
import bmesh
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nv_common import *
from runner_kit import *
from runner_kit import _fix
import build_runner_motion
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument("--views", default="front,side,back")
ap.add_argument("--flat", action="store_true", help="색만 보이는 빠른 렌더(시트와 겹쳐 보기용)")
ap.add_argument("--no-glb", action="store_true")
ap.add_argument("--hide", default="", help="뗄 칸 이름(쉼표). all = 기본 몸만"); ap.add_argument("--px", type=float, default=2.0, help="시트 1픽셀을 렌더 몇 픽셀로")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
sc = reset_scene()


def fr(y, xl, xr, sf, sb, n=2.3, tx=0, ty=0):
    """앞모습 왼쪽·오른쪽 끝, 옆모습 앞·뒤 끝 → 고리"""
    return ((xl + xr) / 2, (sf + sb) / 2, y, (xr - xl) / 2, (sb - sf) / 2, n, tx, ty)


# ───────── 뼈대(관절 자리, 픽셀) ─────────
FINGERS = ("index", "middle", "ring", "pinky", "thumb")
J = {
    "root": ((194.5, 412, 656), (194.5, 440, 656), None),
    "pelvis": ((194.5, 412, 292), (194.5, 411, 262), "root"),
    "spine_01": ((194.5, 411, 262), (194.5, 408, 230), "pelvis"),
    "spine_02": ((194.5, 408, 230), (194.5, 410, 190), "spine_01"),
    "spine_03": ((194.5, 410, 190), (194.5, 414, 124), "spine_02"),
    "neck_01": ((194.5, 414, 124), (194.5, 410, 98), "spine_03"),
    "Head": ((194.5, 410, 98), (194.5, 410, 24), "neck_01"),
}
ARM = {"l": ((240, 428, 137), (258.5, 435, 222), (285.5, 431, 304)), "r": ((149, 428, 137), (124.5, 435, 222), (101, 431, 304))}
LEG = {"l": ((226, 411, 300), (252, 419, 442), (289, 439, 588), (296, 398, 640)), "r": ((163, 411, 300), (158.5, 419, 442), (154, 439, 588), (153, 398, 640))}
HANDK = {"l": (296, 429, 338), "r": (92, 429, 338)}
FING = {}                                               # (손, 손가락) → 관절 4점
for s_, g in (("l", 1), ("r", -1)):
    kx = HANDK[s_][0]
    J["clavicle_" + s_] = ((194.5 + g * 12, 418, 128), ARM[s_][0], "spine_03")
    J["upperarm_" + s_] = (ARM[s_][0], ARM[s_][1], "clavicle_" + s_)
    J["lowerarm_" + s_] = (ARM[s_][1], ARM[s_][2], "upperarm_" + s_)
    J["hand_" + s_] = (ARM[s_][2], HANDK[s_], "lowerarm_" + s_)
    for i, (f, sy, ln) in enumerate((("index", 418.5, 1.0), ("middle", 425, 1.06), ("ring", 431, 1.0), ("pinky", 436.5, .82))):
        a = (kx + g * .2, sy, 337 + (1.5 if f == "pinky" else 0) - 1)
        FING[s_, f] = [a, (a[0] + g * 1.2, sy, a[2] + 10.5 * ln), (a[0] - g * 1.8, sy, a[2] + 19 * ln), (a[0] - g * 6.5, sy, a[2] + 26 * ln)]
    wx = ARM[s_][2][0]
    FING[s_, "thumb"] = [(wx - g * 1.5, 421, 312), (wx - g * 3.5, 415.5, 322), (wx - g * 4, 413.5, 333), (wx - g * 2.8, 413.5, 345)]
    for f in FINGERS:
        for k in range(3):
            J[f"{f}_0{k + 1}_{s_}"] = (FING[s_, f][k], FING[s_, f][k + 1], f"{f}_0{k}_{s_}" if k else "hand_" + s_)
    h, k, a, t = LEG[s_]
    J["thigh_" + s_] = (h, k, "pelvis"); J["calf_" + s_] = (k, a, "thigh_" + s_); J["foot_" + s_] = (a, t, "calf_" + s_)
    J["ball_" + s_] = (t, (t[0], t[1] - 22, t[2] + 4), "foot_" + s_)

# 흔들리는 뼈: 머리카락 끝과 재킷 자락. 움직임은 web/dungeon/runner_anim.js 가 그때그때 계산한다(동작 파일에는 없다)
for n, x, sy in (("l", 24, 412), ("r", -24, 412), ("b", 0, 436)):
    J["hair_" + n] = ((194.5 + x * .8, sy, 60), (194.5 + x, sy + (3 if n == "b" else 0), 112), "Head")
for n, x, sy in (("l", 34, 396), ("r", -34, 396), ("b", 0, 444)):
    J["jkt_" + n] = ((194.5 + x * .9, sy, 160), (194.5 + x, sy, 219), "spine_03")

ad = bpy.data.armatures.new("RunnerRig"); RIG = bpy.data.objects.new("RunnerRig", ad); sc.collection.objects.link(RIG)
bpy.context.view_layer.objects.active = RIG; bpy.ops.object.mode_set(mode="EDIT")
for n, (a, b, p) in J.items():
    e = ad.edit_bones.new(n); e.head = P3(*a); e.tail = P3(*b)
    if p: e.parent = ad.edit_bones[p]
bpy.ops.object.mode_set(mode="OBJECT")

# 가중치
TORSO = chain([(n, J[n][0]) for n in ("pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head")] + [(None, J["Head"][1])], [10, 13, 16, 8, 5])
HEAD = rigid("Head")
WARM = {s: chain([("upperarm_" + s, ARM[s][0]), ("lowerarm_" + s, ARM[s][1]), ("hand_" + s, ARM[s][2]), (None, HANDK[s])], [9, 5]) for s in "lr"}
WLEG = {s: chain([("thigh_" + s, LEG[s][0]), ("calf_" + s, LEG[s][1]), (None, LEG[s][2])], 13) for s in "lr"}


def w_hip(s):
    """허벅지 위쪽·반바지 가랑이: 골반 → 허벅지로 부드럽게"""
    def w(p):
        y = GROUND - p.z / S; k = ss((y - 286) / 34)
        if k >= 1: return WLEG[s](p)
        return {"pelvis": 1 - k, "thigh_" + s: k}
    return w


def w_shoulder(s):
    """어깨: 가슴 → 윗팔"""
    def w(p):
        x = abs(p.x / S); k = ss((x - 30) / 15)
        a = WARM[s](p); out = {b: v * k for b, v in a.items()}; out["spine_03"] = out.get("spine_03", 0) + 1 - k
        return out
    return w


# ───────── 재질 ─────────
PAL = make_palette(os.path.join(OUT, "runner_palette.png"))
GLOW = make_palette(os.path.join(OUT, "runner_glow.png"), lambda k: {"skin": .05, "white": .08, "plate": .12}.get(k, .24))   # 어두운 옷만 밤거리에서 살짝 떠 보이게
TOON = make_mat("runner_toon", base_tex=PAL, emit_tex=GLOW, emit_strength=1.0, rough=.95)
TOON.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = .1; TOON.use_backface_culling = True
MATS = {"toon": TOON,
        "neon_c": make_mat("neon_c", base=(0.0, .55, .66), emit=(.02, .86, .97), emit_strength=.5, rough=.6),
        "neon_m": make_mat("neon_m", base=(.5, .08, .5), emit=(.80, .15, .80), emit_strength=.6, rough=.6),
        "chip_gem": make_mat("chip_gem", base=(0.0, .55, .66), emit=(.02, .86, .97), emit_strength=.55, rough=.5),
        "outline": make_mat("outline", base=(.035, .03, .055), rough=1.0)}
MATS["outline"].use_backface_culling = True; MATS["outline"].node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0
for k, c in (("neon_c", (.01, .72, .93, 1)), ("chip_gem", (.01, .72, .93, 1)), ("neon_m", (.6, .02, .6, 1)), ("outline", (.004, .003, .008, 1)), ("toon", (1, 1, 1, 1))):
    MATS[k].diffuse_color = c
PARTS = []


def part(slot, variant):
    p = Part(slot, variant); PARTS.append(p); return p


# ═════════ 기본 몸 ═════════
# 왜: 예전에는 옷 밖으로 보이는 살만 있어서 부품을 떼면 가슴·골반·팔·왼 종아리·발이 비었다. 이제 머리부터 발끝까지 이어진 몸이 항상 있고
#     옷과 기계 부품은 모두 그 위에 얹는다(사용자 2026-12-22 "기본 몸뚱아리는 그려놓고 파츠는 파츠대로 그 위에 올리는 식으로").
# 방식: 부위마다 통을 쌓아 겹쳐 놓고 하나로 녹여 붙인다(복셀 리메시) → 매끈하게 → 면 줄이기. 옷·부품보다 1~3픽셀 안쪽이라 입으면 보이지 않는다.
#     세부 묘사 없는 마네킹 몸이고, 가슴과 골반에는 민무늬 속옷이 칠해져 있다(떼는 부품이 아님).
body = part("base", "body")
flesh = Part("flesh", "x")


def flow(rings, sub=3):
    """단면 사이를 부드러운 곡선으로 잇는다(꺾인 윤곽이 나오지 않게)"""
    R = [tuple(r) for r in rings]; n = len(R); K = min(map(len, R)); at_ = [0.0]
    for a, b in zip(R, R[1:]): at_.append(at_[-1] + math.dist(a[:3], b[:3]) + .5)
    T = []
    for i in range(n):
        a, b = max(0, i - 1), min(n - 1, i + 1); T.append([(R[b][k] - R[a][k]) / (at_[b] - at_[a]) for k in range(K)])
    out = []
    for i in range(n - 1):
        h = at_[i + 1] - at_[i]
        for j in range(sub):
            t = j / sub; t2, t3 = t * t, t * t * t
            out.append(tuple((2 * t3 - 3 * t2 + 1) * R[i][k] + (t3 - 2 * t2 + t) * h * T[i][k] + (3 * t2 - 2 * t3) * R[i + 1][k] + (t3 - t2) * h * T[i + 1][k] for k in range(K)))
    return out + [R[-1][:K]]


F = lambda rings, N=28, **k: flesh.loft(flow(rings), "skin", HEAD, N=N, smooth=True, **k)
# 얼굴·머리통: 턱이 뾰족한 V자. 눈코입 없음. 앞머리에 가리는 70 위쪽은 머리카락을 떼도 어색하지 않게 넓힌다
F([(192.3, 392, 100.6, 1.0, 2.5), fr(98.4, 187.5, 197.2, 387.5, 404, 2.0), fr(94.5, 180.5, 204, 384, 412, 2.1), fr(90, 174.3, 209.8, 381, 420, 2.3), fr(85.5, 172.4, 211.4, 379.3, 428, 2.4),
   fr(77, 171.2, 212.6, 378.2, 436, 2.3), fr(66, 169.4, 215, 378, 441, 2.2), fr(54, 168.6, 217, 379, 443, 2.1), fr(44, 170, 216, 381.5, 441.5, 2.1), fr(35, 174.6, 212, 387, 436, 2), fr(28.5, 182, 205, 396, 426, 2), fr(26, 189, 198, 405, 417, 2)])
for g in (1, -1): F([(193.4 + g * 22.4, 414, 61, 1.2, 1.5, 2), (193.4 + g * 23.8, 413.5, 64, 2.2, 5, 2), (193.4 + g * 23.8, 412.5, 70, 2.2, 5.4, 2), (193.4 + g * 22, 411.5, 76, 1.8, 3.2, 2), (193.4 + g * 20.6, 411.5, 79, 1.2, 1.6, 2)], N=12)      # 귀
# 목 → 가슴 → 배 → 골반
WAIST = [fr(188, 163, 225, 386, 430, 2.4), fr(196, 162, 225.5, 384, 429, 2.3), fr(204, 161, 225.5, 382.3, 429, 2.3), fr(212, 161.5, 224.5, 382.5, 428, 2.3), fr(222, 161, 225, 383, 427, 2.3), fr(232, 157.5, 229, 381.5, 428, 2.3), fr(243, 152.5, 235, 379, 431, 2.3), fr(255, 147.5, 241, 376, 435, 2.4)]
F([fr(84, 183.5, 205.5, 398, 424, 2.1), fr(100, 183.2, 206, 396.5, 424.5, 2.1), fr(112, 182.6, 206.8, 395.6, 427, 2.1), fr(119, 180.6, 209, 395.4, 431, 2.2), fr(125.5, 174.5, 215.5, 395.4, 435, 2.2), fr(133, 166.5, 222.5, 394, 438, 2.3), fr(145, 162, 226.5, 388.6, 438.4, 2.35),
   fr(157, 160, 228, 381.8, 438, 2.35), fr(167, 159.4, 228.6, 378.8, 437, 2.35), fr(176, 159.8, 228, 380.6, 435.6, 2.35), fr(184, 160.6, 227, 383.6, 433.6, 2.3), fr(194, 161.4, 225.8, 384, 431, 2.3)] + WAIST[2:]
  + [fr(264, 147.4, 241.6, 375.8, 435.8, 2.3), fr(274, 145.4, 243.6, 375, 437.4, 2.3), fr(285, 141.8, 246.8, 374.4, 437.6, 2.3), fr(295, 143, 246, 377, 437, 2.3), fr(303, 152, 240, 384, 436, 2.2), fr(308, 172, 220, 396, 424, 2)])
# 어깨와 팔(기계 팔보다 가늘게)
for s, xs, ar in (("l", ((230.5, 5.5), (234, 10.5), (236.8, 13.2), (238.2, 13), (239.8, 12), (241.7, 11)), ((244.8, 434, 171, 9.6, 12.8), (248.4, 434.6, 186, 9.1, 11.8), (251.4, 435, 200, 8.6, 10.8), (254.7, 435.5, 212, 8.3, 9.9), (258, 435.5, 222, 9, 10.4), (260.6, 435.5, 231, 9.6, 10.8),
                   (263.4, 435, 243, 9.8, 10.4), (267, 434.5, 256, 8.5, 9.6), (271, 433.5, 270, 6.9, 8.4), (276.6, 432.5, 285, 5.4, 7.4), (281.8, 431.5, 299, 4.8, 6.7))),
                  ("r", ((158, 5.5), (155, 10), (152.2, 12.4), (150.6, 12), (148.8, 11.4), (146.4, 10.9)), ((142.2, 433, 172, 9.5, 12.4), (136.6, 434, 188, 9, 11.6), (131.4, 435, 205, 8.5, 10.7), (125.8, 435.5, 222, 9, 10.4), (124, 435.5, 236, 9.4, 10.4), (121, 435, 250, 8.5, 9.8), (116, 434, 266, 7.2, 8.8), (110, 432.5, 282, 5.8, 7.5), (104.6, 431.5, 299, 4.9, 6.7)))):
    g = 1 if s == "l" else -1; x0 = ARM[s][2][0]; kx = HANDK[s][0]
    F([(x, 429 + .3 * i, y, a, b_, 2.2) for i, ((x, a), y, b_) in enumerate(zip(xs, (125.3, 128, 133.5, 141, 149, 158), (7, 12, 15.5, 17, 16.5, 15.3)))] + [r + (2.2,) for r in ar]
      + [(x0 + g * 1, 429, 306, 4.7, 6.3, 2.3), (x0 + g * 2.8, 428.5, 315, 5.3, 8, 2.5), (x0 + g * 6, 428, 326, 5.2, 9.8, 2.6), (kx + g * .2, 428, 334, 4.6, 10.4, 2.6), (kx + g * .2, 428, 338.5, 3.6, 9.4, 2.6)], N=22)
    # 목 밑동 → 어깨를 잇는 살(옆으로 누운 통). 재킷 어깨 안쪽에 들어간다
    vs, fs, N = [], [], 18; sec = flow([(6, 416, 130, 10, 14), (16, 416.5, 132, 10, 13.4), (26, 419.5, 137, 11.6, 12.6), (35, 425.5, 141, 14, 13), (42, 429, 142, 14.6, 13.4)])
    for ax, sy, y, h_, d_ in sec:
        for i in range(N): a = 2 * math.pi * i / N; vs.append(P3(194.5 + g * ax, sy + d_ * math.sin(a), y - h_ * math.cos(a)))
    for r in range(len(sec) - 1):
        for i in range(N): k = (i + 1) % N; fs.append((r * N + i, r * N + k, (r + 1) * N + k, (r + 1) * N + i))
    fs += [tuple(range(N)), tuple((len(sec) - 1) * N + i for i in range(N))]; flesh.add(vs, _fix(vs, fs), "skin", HEAD)
# 다리: 허벅지 → 종아리 → 발목
RL = [(276, 149, 186), (290, 139.6, 190), (301, 136, 189.6), (312, 134.6, 189), (330, 135.4, 186), (350, 137.4, 183.3), (370, 140, 180.8), (390, 143, 178), (410, 145.8, 176), (424, 147.4, 174.8), (433, 147.6, 173), (441, 145, 171), (449, 142, 170), (457, 139, 169.6), (467, 137, 169.2), (478, 136.2, 168.6), (492, 137.6, 167), (510, 141, 164.6), (530, 144.4, 162.4), (550, 146.2, 161.3), (572, 147, 161)]
SD = {276: (382, 432), 290: (377.4, 437.4), 301: (377, 440), 312: (377, 443), 330: (383, 440), 350: (387, 437), 370: (391.5, 434), 390: (396, 432), 408: (399.8, 430.5), 410: (400, 430.5), 424: (402.5, 431), 433: (403, 432.5), 441: (403.5, 434.5), 449: (404.5, 438), 457: (406, 441.5), 467: (407.5, 444.5), 478: (409.5, 446), 492: (412, 446.5), 510: (415.5, 446), 530: (419.5, 445), 550: (423.5, 445), 572: (427.5, 447)}
LL = [(276, 207, 240), (290, 204, 248.6), (301, 203.4, 252), (312, 203.5, 253.7), (330, 207, 256.6), (350, 213, 258.4), (370, 219.6, 259.8), (390, 226.2, 260.8), (408, 233.2, 260.6)]
# 기계 다리의 단면(왼쪽). 왼 종아리는 이 안에 들어간다
SH = [fr(410, 231.4, 262.4, 398.5, 432, 2.4), fr(417, 233.6, 263, 398, 434, 2.6), fr(426, 235.6, 265.6, 398.5, 436.5, 2.8), fr(437, 237.6, 269, 399.5, 438, 2.8), fr(449, 240.6, 273.6, 402, 442.5, 2.8), fr(462, 243, 278.6, 405.4, 449, 2.8), fr(476, 245.4, 282, 409.5, 453, 2.8),
      fr(489, 249.6, 283.6, 413, 453, 2.8), fr(503, 255, 285.4, 416.6, 452, 2.8), fr(525, 263, 288.6, 421, 451, 2.8), fr(547, 272, 292, 425, 449.5, 2.8), fr(572, 281, 296.6, 429, 448.5, 2.8)]
FEET = {"r": (154.4, 153.2), "l": (290.2, 294.5)}          # (발목 x, 발 x)
for s, up in (("r", [fr(y, a, b_, *SD[y], 2.1) for y, a, b_ in RL]), ("l", [fr(y, a, b_, *SD[y], 2.1) for y, a, b_ in LL] + [(r[0], r[1], r[2], r[3] * .82, r[4] * .82, 2.2) for r in SH[1:]])):
    ax, fx = FEET[s]; g = 1 if s == "l" else -1
    F(up + [(ax, 437.2, 586, 7.3, 10.2, 2.2), ((ax + fx) / 2, 437, 600, 8.4, 12.4, 2.2), (fx, 437.4, 615, 9.4, 14.6, 2.3), (fx, 438, 628, 10, 15.8, 2.4), (fx, 438.4, 637, 9.8, 15.4, 2.4), (fx, 440.6, 641.6, 9.2, 12, 2.4), (fx, 442.6, 644.8, 7.4, 8.8, 2.4)], N=26)
    # 발등·발바닥: 앞뒤로 누운 통(발가락 다섯은 앞끝에 따로)
    vs, fs, N = [], [], 16; sec = [(381.5, 9.6, 637.5, 644.4), (386, 11.6, 635.6, 645), (394, 12.4, 631, 645), (404, 11.8, 624, 644.4), (414, 10.8, 615, 643), (424, 9.8, 605, 641.6), (434, 8.6, 600, 640)]
    for sy, hw, zt, zb in sec:
        for i in range(N): a = 2 * math.pi * i / N; vs.append(P3(fx + hw * sgnpow(math.sin(a), .85), sy, (zt + zb) / 2 - (zb - zt) / 2 * sgnpow(math.cos(a), .85)))
    for r in range(len(sec) - 1):
        for i in range(N): k = (i + 1) % N; fs.append((r * N + i, r * N + k, (r + 1) * N + k, (r + 1) * N + i))
    fs += [tuple(range(N)), tuple((len(sec) - 1) * N + i for i in range(N))]; flesh.add(vs, _fix(vs, fs), "skin", HEAD)
    for x, r_, tip in ((-8, 2.9, 377.6), (-2.9, 2.2, 377.8), (1.6, 2.1, 379), (5.6, 2, 380.6), (9.1, 1.9, 382.6)):      # 엄지 → 새끼(엄지가 안쪽)
        vs, fs = [], []; ring = ((tip, .35), (tip + .9, .8), (tip + 2.6, 1), (tip + 6, .92), (tip + 13, .9))
        for sy, q in ring:
            for i in range(10): a = 2 * math.pi * i / 10; vs.append(P3(fx + g * x + r_ * q * math.sin(a), sy, 641.6 - r_ * q * math.cos(a)))
        for r in range(len(ring) - 1):
            for i in range(10): k = (i + 1) % 10; fs.append((r * 10 + i, r * 10 + k, (r + 1) * 10 + k, (r + 1) * 10 + i))
        fs += [tuple(range(10)), tuple((len(ring) - 1) * 10 + i for i in range(10))]; flesh.add(vs, _fix(vs, fs), "skin", HEAD)

WFOOT = {s: chain([("calf_" + s, LEG[s][1]), ("foot_" + s, LEG[s][2]), (None, (LEG[s][2][0], 439, 640))], 10) for s in "lr"}


def w_body(p):
    """기본 몸의 뼈 가중치: 자리마다 몸통·팔·다리·발 중 어디인지 골라, 그 위에 얹는 옷과 같은 식으로 섞는다"""
    x, sy, y = p.x / S + CX, p.y / S + CYS, GROUND - p.z / S
    s = "l" if x > 194.5 else "r"; ax = abs(x - 194.5)
    if y > 290 and ax < 70 or y > 345:                      # 다리
        m = ss((x - 191.5) / 11) if y < 330 else float(x > 197); out = {}
        for q, k in (("l", m), ("r", 1 - m)):
            if k <= 0: continue
            w = w_hip(q)(p) if y < 500 else WFOOT[q](p)
            if y > 596:
                t = ss((402 - sy) / 14); w = {b_: v * (1 - t) for b_, v in w.items()}; w["ball_" + q] = t
            for b_, v in w.items(): out[b_] = out.get(b_, 0) + v * k
        return out
    if y < 122: return TORSO(p)
    c, h = (37.5, 7.5) if y < 150 else (37.5 + (y - 150) * .06, max(1.5, 7.5 - (y - 150) * .7)); k = ss((ax - c + h) / (2 * h))      # 겨드랑이 아래로는 팔과 옆구리가 갈라진다
    if y > 172: k = float(ax > float(np.interp(y, (172, 200, 222, 243, 262, 290), (37.6, 40, 42.5, 50, 57, 66))))      # 팔과 옆구리 사이 빈틈의 한가운데
    out = {b_: v * k for b_, v in WARM[s](p).items()} if k else {}
    if k < 1:
        for b_, v in ({"spine_03": 1.0} if y < 150 and k else TORSO(p)).items(): out[b_] = out.get(b_, 0) + v * (1 - k)
    return out


def melt(src, voxel=.0024, smooth=7, tris=11000):
    """겹쳐 놓은 통들을 한 겹의 매끈한 살로. 어깨·골반처럼 통이 만나는 곳은 더 많이 문질러 이음새를 없앤다"""
    def run(me, *mods):
        ob = bpy.data.objects.new("flesh", me); sc.collection.objects.link(ob)
        for t, kw in mods:
            m = ob.modifiers.new(t, t)
            for k, v in kw.items(): setattr(m, k, v)
        bm = bmesh.new(); bm.from_mesh(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data); bpy.data.objects.remove(ob); return bm
    me = bpy.data.meshes.new("flesh"); me.from_pydata([tuple(v) for v in src.v], [], src.f)
    bm = run(me, ("REMESH", dict(mode="VOXEL", voxel_size=voxel)), ("SMOOTH", dict(factor=.5, iterations=smooth)), ("TRIANGULATE", {}))
    px = lambda v: (abs(v.co.x / S), GROUND - v.co.z / S)
    seam = [v for v in bm.verts if (24 < px(v)[0] < 42 and 119 < px(v)[1] < 166) or (px(v)[0] < 62 and 268 < px(v)[1] < 326)]
    for _ in range(45): bmesh.ops.smooth_vert(bm, verts=seam, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    n = len(bm.faces); me = bpy.data.meshes.new("flesh2"); bm.to_mesh(me); bm.free()
    bm = run(me, ("DECIMATE", dict(ratio=min(1, tris / n))))
    # 줄이면서 생긴 바늘 같은 면·뒤집힌 면을 없앤다(외곽선이 점처럼 새어 나온다)
    for _ in range(3):
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=.0012); bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=.25, use_axis_x=True, use_axis_y=True, use_axis_z=True); bm.normal_update()
        bad = {min(f.edges, key=lambda e: e.calc_length()) for f in bm.faces if min(f.normal.dot(v.normal) for v in f.verts) < .35}
        print("찌그러진 면", len(bad))
        if bad: bmesh.ops.collapse(bm, edges=list(bad)); bm.normal_update()
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); return bm


bm = melt(flesh)
# 속옷 경계를 매끈한 선으로 자른다(가슴 띠 위·아래, 허리, 다리 둘레 양쪽)
CUTS = [((194.5, 400, 153), (0, 0, 1)), ((194.5, 400, 189), (0, 0, 1)), ((194.5, 400, 262), (0, 0, 1)), ((197, 400, 310.5), (-.62, 0, .78)), ((197, 400, 310.5), (.62, 0, .78)), ((194.5 + 34.8, 400, 170), (1, 0, 0)), ((194.5 - 34.8, 400, 170), (1, 0, 0))]
for i, (o_, n_) in enumerate(CUTS):                    # 팔다리까지 잘리지 않게 그 자리 면만 자른다
    lo, hi, wd = (145, 197, 37.5) if i in (0, 1, 5, 6) else (254, 318, 58)
    fs = [f for f in bm.faces if (lambda c: lo < GROUND - c.z / S < hi and abs(c.x / S) < wd)(f.calc_center_median())]
    bmesh.ops.bisect_plane(bm, geom=list({*fs, *(e for f in fs for e in f.edges), *(v for f in fs for v in f.verts)}), dist=2e-4, plane_co=P3(*o_), plane_no=Vector(n_).normalized())
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.verts.ensure_lookup_table(); bm.verts.index_update()


def cloth(f):
    c = f.calc_center_median(); x, y = c.x / S + CX, GROUND - c.z / S
    if 153 < y < 189: return abs(x - 194.5) < 34.8
    return y > 262 and all((c - P3(*o_)).dot(Vector(n_)) > 0 for o_, n_ in CUTS[3:5]) and abs(x - 194.5) < 58
COL = ["top" if cloth(f) else "skin" for f in bm.faces]
body.add([v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], lambda i: COL[i], w_body, smooth=True); bm.free()
body.base = None
WB = Part("waist", "x"); WB.loft(WAIST, "skin", TORSO, N=28)      # 허리 끈을 붙일 바탕(팔이 걸리지 않게 허리만)
# 손가락: 기계 손가락보다 가는 둥근 통. 마디마다 그 뼈를 따른다
for s in "lr":
    for f in FINGERS:
        J_ = [Vector(q) for q in FING[s, f]]; r0 = 2.05 if f != "pinky" else 1.75
        if f == "thumb": r0 = 2.1
        pts = [(J_[0] - (J_[1] - J_[0]) * .35, 1.05, 0), (J_[0], 1.0, 0), (J_[0].lerp(J_[1], .5), .95, 0), (J_[1], .98, .5), (J_[1].lerp(J_[2], .5), .88, 1), (J_[2], .9, 1.5), (J_[2].lerp(J_[3], .45), .78, 2), (J_[2].lerp(J_[3], .7), .6, 2), (J_[2].lerp(J_[3], .8), .3, 2)]
        vs, ws, fs, N = [], [], [], 8
        for i, (c, q, bn) in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)][0] - pts[max(i - 1, 0)][0]).normalized(); u = Vector((0, 1, 0)); u = (u - d * u.dot(d)).normalized(); v = d.cross(u)
            for k in range(N):
                a = 2 * math.pi * k / N; vs.append(P3(*(c + (u * math.cos(a) + v * math.sin(a)) * r0 * q)))
                ws.append({f"{f}_0{int(bn) + 1}_{s}": 1.0} if bn == int(bn) else {f"{f}_0{int(bn) + 1}_{s}": .5, f"{f}_0{int(bn) + 2}_{s}": .5})
        for r in range(len(pts) - 1):
            for k in range(N): m = (k + 1) % N; fs.append((r * N + k, r * N + m, (r + 1) * N + m, (r + 1) * N + k))
        fs += [tuple(range(N)), tuple((len(pts) - 1) * N + k for k in range(N))]
        a, b_, c = (vs[k] for k in fs[N * 2][:3]); mid = sum(vs[2 * N:3 * N], Vector()) / N
        if (b_ - a).cross(c - a).dot(a - mid) < 0: fs = [t[::-1] for t in fs]
        it = iter(ws); body.add(vs, fs, "skin", lambda p: next(it), smooth=True)
print("기본 몸 면", len(body.f))
legs = part("skin_legs", "frame")                       # 왼 아랫다리를 감싸는 기계

# ═════════ 머리카락 ═════════
hair = part("hair", "bob")
PROF = [(19.6, 0.5), (20.4, 8), (22.2, 15.5), (25.5, 22), (30, 27.8), (36, 33), (43, 37.4), (51, 40.8), (60, 43.6), (70, 45.8), (80, 47.4), (90, 48), (100, 47), (112, 45)]


def prof(y):
    if y <= PROF[0][0]: return PROF[0][1]
    for (y0, r0), (y1, r1) in zip(PROF, PROF[1:]):
        if y <= y1: t = (y - y0) / (y1 - y0); return r0 + (r1 - r0) * t
    return PROF[-1][1]


HCX, HCY = 194.5, 411.0


def hp(ph, y, r):                                       # 머리 둘레 한 점(위로 갈수록 가운데, 옆이 조금 넓은 타원)
    k = max(0, math.cos(math.radians(ph)));  # 앞쪽은 이마를 따라 조금 눌림
    return P3(HCX + r * 1.03 * math.sin(math.radians(ph)), HCY - r * (1 - .05 * k) * math.cos(math.radians(ph)), y)


def t_hair(y): return (y - 50) / 50                      # 50 위는 검정, 100 근처에서 마젠타


def lock(ph, hw, tip, lift=0.0, shift=0.0, cut=0.0, flare=0.0, tone=None, start=19.6, tin=0.0, mat="toon", ol=True, ridge=1.7, sharp=.5, t0=0.0, grad=1.0, slope=0.0, thk=9.0):
    """머리 가닥 하나. ph=각도(0 앞, + 캐릭터 왼쪽), hw=각도 반폭, tip=끝 y, shift=끝에서 각도 이동, cut>0 이면 뭉툭한 끝(끝 폭 비율), flare=끝이 밖으로"""
    n = 13; vs, uv, fs = [], [], []
    for i in range(n + 1):
        t = i / n; y = start + (tip - start) * (t ** 1.18)
        q = max(0.0, (t - sharp) / (1 - sharp)); wd = hw * (1 - (1 - cut) * q ** 1.1)
        if tin and t < tin: wd *= .08 + .92 * ss(t / tin)
        elif t < .12: wd *= 1 + .25 * (1 - t / .12)
        c = ph + shift * ss((t - .35) / .65); r = prof(y) + lift + flare * q ** 1.5 - (1 - ss(t / .1)) * lift
        for j, (u, dr) in enumerate(((-1, -1.6), (-.45, ridge * .55), (.1, ridge), (.6, ridge * .5), (1, -1.6), (0, -thk))):
            vs.append(hp(c + u * wd, y + slope * u * ss((t - .5) * 2), max(.3, r + (dr * (.35 + .65 * ss(t * 1.5)) * (1 - .95 * q * (1 - cut)) if j == 5 else dr * min(1, t * 6) * (1 - .5 * q * (1 - cut)))))); uv.append(uv_hair(t0 + grad * t_hair(y) * (.72 if j == 5 else 1), 0 if j == 5 else 1 if tone is None else tone))
    M = 6
    for i in range(n):
        for j in range(M):
            k = (j + 1) % M; fs.append((i * M + j, i * M + k, (i + 1) * M + k, (i + 1) * M + j))
    fs.append(tuple(n * M + j for j in range(M))); fs.append(tuple(range(M))[::-1])
    a, b, c = (vs[k] for k in fs[(n // 2) * M + 1][:3]); m = (a + b + c) / 3; nn = (b - a).cross(c - a); d = m - P3(HCX, HCY, 60)
    if nn.dot(Vector((d.x, d.y, 0))) < 0: fs = [f[::-1] for f in fs]
    hair.add(vs, fs, "jacket", HEAD, mat, True, ol, uvs=uv if mat == "toon" else None, tone=1 if tone is None else tone)


# 속머리: 가닥 틈으로 머리통이 비치지 않게 받치는 어두운 덮개. 앞은 앞머리 위까지만, 뒤·옆은 목덜미까지
vs, fs, uv = [], [], []
NU, NV = 36, 10
for i in range(NU):
    ph = -180 + 360 * i / NU; a = abs(ph); end = 60 if a < 26 else 60 + 26 * ss((a - 26) / 34)
    for j in range(NV + 1):
        y = 21 + (end - 21) * j / NV; vs.append(hp(ph, y, max(.5, prof(y) - 3.6))); uv.append(uv_hair(.0, 0))
for i in range(NU):
    for j in range(NV):
        k = (i + 1) % NU; fs.append((i * (NV + 1) + j, i * (NV + 1) + j + 1, k * (NV + 1) + j + 1, k * (NV + 1) + j))
fs = fs if (vs[fs[5][1]] - vs[fs[5][0]]).cross(vs[fs[5][2]] - vs[fs[5][0]]).dot(vs[fs[5][0]] - P3(HCX, HCY, 60)) > 0 else [f[::-1] for f in fs]
hair.add(vs, fs + [f[::-1] for f in fs], "jacket", HEAD, "toon", True, False, uvs=uv, tone=0)
# 앞머리: 비스듬히 자른 일자(왼쪽 낮고 오른쪽 높음), 13~19도 사이는 이마가 보이는 틈
for ph, hw, tip, sl in ((-26, 8.6, 78.2, -1.6), (-12, 9.4, 75.0, -1.9)):
    lock(ph, hw, tip, lift=.8, cut=.96, ridge=1.0, sharp=.8, grad=.25, slope=sl)
lock(4.5, 10.4, 72.2, lift=.8, cut=.62, ridge=1.0, sharp=.70, grad=.25, slope=-2.4, shift=-2.0)      # 끝이 좁아져 이마 틈이 쐐기 모양으로 보인다
lock(-19, 5, 68, lift=1.8, cut=.0, ridge=.6, sharp=.3, tone=2, ol=False, grad=.2)
lock(25.5, 9.5, 108.5, lift=1.8, shift=-5, ridge=2.0, sharp=.5, thk=7)                   # 얼굴 왼쪽으로 내려오는 긴 가닥
lock(-37, 10, 110, lift=1.8, shift=9, ridge=2.0, sharp=.5, thk=7)                         # 얼굴 오른쪽 긴 가닥
# 안쪽 받침(틈으로 어둡게만 보임) → 바깥 큰 가닥. 가닥을 적고 굵게, 끝은 안으로 두툼하게 모아 옆에서도 뾰족한 삼각형으로 보인다
for ph in (-70, -96, -122, -148, 148, 122, 96, 74):
    lock(ph, 17, 91, lift=-4, flare=-4, tone=0, ol=False, cut=.5, sharp=.7, ridge=.8, grad=.6)
for ph, hw, tip, sh, fl, lf, th in ((-61, 17, 101, 7, -1, .9, 15), (-88, 18, 98, 6, 1.6, 1.5, 17), (-114, 17, 95, -6, 3.4, .6, 15), (-139, 17, 105, -7, .4, 1.3, 13),
                                    (139, 17, 104, 7, .4, 1.3, 13), (114, 17, 97, 7, 3.4, .6, 15), (89, 17, 93, -7, 1.8, 1.4, 17), (63, 14, 100, -4, -1, .8, 13)):
    lock(ph, hw, tip, lift=lf, shift=sh, flare=fl, thk=th, sharp=.46, ridge=2.2)
for ph, tip, sh in ((-164, 103.5, 3), (-180, 101.5, 0), (164, 103, -3)):
    lock(ph, 11, tip, lift=.7, cut=.82, ridge=1.2, sharp=.75, shift=sh, thk=6)
# 겉에 얹힌 가는 가닥(결)과 사이로 삐친 잔가닥
for ph, hw, tip, sh, lf, tn in ((-74, 5, 86, 7, 2.6, 2), (-124, 5, 88, -5, 2.4, 2), (170, 5, 92, 3, 1.9, 2), (76, 5, 84, -6, 2.6, 2)):
    lock(ph, hw, tip, lift=lf, shift=sh, tone=tn, ol=False, sharp=.3, ridge=.8)
for ph, hw, tip, sh, fl in ((-101, 6, 101, 4, 1.5), (-150, 6, 108, -3, 0), (127, 6, 106, 3, .5), (150, 6, 107, 3, 0)):
    lock(ph, hw, tip, lift=-.4, shift=sh, flare=fl, thk=6, sharp=.35)
lock(105, 5.6, 92, lift=3.0, shift=-7, flare=2.6, sharp=.38, ridge=1.3, start=27, tin=.38, thk=4, mat="neon_m")        # 왼쪽 뒤로 흐르는 마젠타 빛줄기
lock(122, 4.2, 93, lift=2.6, shift=-3, flare=3.0, sharp=.5, ridge=1.0, start=70, tin=.4, thk=3, mat="neon_c")         # 그 아래 시안 한 가닥

# ═════════ 귀 장치 ═════════
chip = part("chip", "neonv")
ph = math.radians(62); nr = Vector((math.sin(ph), -math.cos(ph), .04)); ec = (HCX + 46.5 * 1.05 * math.sin(ph), HCY - 46.5 * math.cos(ph), 67.5)
hexa = [(-5.5, 6), (1.5, 10), (6, 6.5), (6.5, -3), (0, -10), (-5.5, -7)]
chip.bar((HCX + 21.5, 412.5, 69), tuple(ec), 5, 3.4, "frame", HEAD, side=(0, 0, 1), tone=1)      # 귀에서 뻗은 받침(머리카락 속). 머리카락을 떼도 장치가 떠 보이지 않게
chip.slab(ec, nr, (0, 0, 1), hexa, 4.2, "grey", HEAD, bevel=.12, tone=2)
chip.slab(tuple(a + b * 3.4 for a, b in zip(ec[:2], nr[:2])) + (ec[2],), nr, (0, 0, 1), [(x * .82, y * .82) for x, y in hexa], 1.6, "frame", HEAD, bevel=.1, tone=0, outline=False)
chip.slab(tuple(a + b * 4.2 for a, b in zip(ec[:2], nr[:2])) + (ec[2],), nr, (0, 0, 1), [(-2.6, 4), (3.2, 4.6), (3.4, -2.6), (-1.5, -5)], 1.8, None, HEAD, mat="neon_c", outline=False)
chip.slab(tuple(a + b * 3.6 for a, b in zip(ec[:2], nr[:2])) + (ec[2],), nr, (0, 0, 1), [(-5.6, 6.4), (1.5, 10.6), (6.2, 7), (4.6, 5.2), (1.2, 7.4), (-4.2, 4.4)], 1.6, None, HEAD, mat="neon_c", outline=False)

# ═════════ 상의: 목 높은 크롭탑 ═════════
top = part("top", "crop")
top.loft([fr(94, 180.5, 208.5, 393, 425, 2.2), fr(103, 181, 208.5, 392.5, 427, 2.2), fr(112, 180.5, 209, 392, 430, 2.2), fr(119, 179, 211, 392, 434, 2.2), fr(125, 172, 218, 392, 438, 2.3), fr(133, 163, 226, 391, 441, 2.4),
          fr(145, 159, 229.5, 386, 441.5, 2.5), fr(157, 157, 231, 378.5, 441, 2.5), fr(167, 156.5, 231.5, 375.5, 440, 2.5), fr(176, 157, 231, 377.5, 438.5, 2.5), fr(184, 158, 230, 381, 436.5, 2.4), fr(191, 159, 229, 381.5, 435, 2.4),
          fr(199, 158.8, 228, 380.6, 433.5, 2.4, 0, 3), fr(211.5, 159, 227.4, 380.6, 431.5, 2.3, 0, 14.5)], "top", TORSO, N=28, smooth=True, caps=(True, False))
top.freeze()
top.patch([[(172, 182), (194, 178.5), (194, 199), (172, 199)], [(194, 178.5), (216, 182), (216, 199), (194, 199)]], "front", "top", h=.5, tone=0)     # 가슴 아래 그늘
top.patch([[(174, 120), (188, 118), (188, 119.2), (174, 122)], [(200, 118), (214, 120), (214, 122), (200, 119.2)]], "front", "top", h=.5, tone=0)      # 목깃 접힘
# 허리 양옆을 지나 벨트로 내려가는 검은 끈(상의에 달린 것 — 상의를 떼면 함께 없어진다)
for g in (1, -1):
    for q in ([(60, 202), (126, 202), (124, 222), (66, 222)], [(66, 222), (124, 222), (122, 232), (70, 230)], [(70, 230), (79, 230.4), (73, 239), (66.5, 237)], [(66.5, 237), (73, 239), (69.5, 247), (64.5, 246)],
              [(64.5, 246), (69.5, 247), (69, 256), (64.5, 256)], [(76, 229), (122, 229), (120, 240), (89, 236)], [(88, 235), (120, 238), (116, 256), (96, 256)]):
        top.patch([(d * g, y) for d, y in q], "ring", "top", h=1.0, axis=(194.5, 407), tone=1, base=WB)

# ═════════ 재킷 ═════════
jacket = part("jacket", "open")


def hem(d): return 205 + 2.5 * (1 - math.cos(math.radians(d))) / 2


JR = [(194, 413, hem, 39.5, 34, 2.6, 27, 333), (194, 413, 197, 39.8, 34.5, 2.6, 27, 333), (194, 411, 184, 40.2, 36.5, 2.6, 26, 334), (194, 409.5, 170, 40.4, 38.5, 2.6, 26, 334), (193.5, 410.5, 157, 39.3, 36.5, 2.6, 25.5, 334.5),
      (193.5, 414, 145, 37.2, 32.5, 2.6, 25, 335), (193.8, 416, 134, 34.5, 28.8, 2.5, 25, 335), (194, 416.5, 127, 32, 26.5, 2.4, 26, 334), (194.3, 416, 122, 25, 24, 2.3, 28, 332), (194.3, 415.5, 119.5, 21.5, 22.5, 2.2, 30, 330)]
jacket.shell(JR, "jacket", TORSO, N=26, thick=2.4, smooth=True)
# 세운 깃: 뒤가 높고 앞이 벌어짐
def coll(d): b = (1 - math.cos(math.radians(d))) / 2; return 105.5 - 1.5 * b + 5.5 * math.sin(math.radians(d)) ** 2 * b
jacket.shell([(194.3, 415.5, 124, 24, 23.5, 2.3, 30, 330), (194.3, 415, 119, 23.5, 24, 2.3, 30, 330), (194.3, 414, 111, 27.5, 27.5, 2.3, 31, 329), (194.3, 413.5, coll, 31.5, 31.5, 2.3, 33, 327)], "jacket", TORSO, N=22, thick=2.0, smooth=True)
JB = jacket.freeze()
# 깃: 앞 가장자리 접힌 면, 깃 아래 솔기
jacket.patch([[(24, 122), (31, 122), (37, 108.5), (29, 107.5)], [(-31, 122), (-24, 122), (-29, 107.5), (-37, 108.5)]], "ring", "jacket", h=.8, axis=(194.3, 414), tone=0)
jacket.patch([[(d, 121), (d + 40, 121), (d + 40, 123), (d, 123)] for d in (60, 100, 140, 180, 220, 260)], "ring", "jacket", h=.5, axis=(194.3, 415.5), tone=0)
jacket.patch([[(164.5, 124), (176.5, 122.5), (177.5, 133), (170.5, 129.5)], [(212, 122.5), (222.5, 124), (218, 129.5), (211, 133)]], "front", "jacket", h=.8, tone=2)      # 접힌 라펠
# 앞판: 가장자리 밝은 접힘선, 가슴 시안 선, 단추, 옆 그늘
jacket.patch([(176.5, 128), (179.2, 128), (177.4, 204), (175.4, 204)], "front", "jacket", h=.7, tone=0)
jacket.patch([(209.6, 128), (212.3, 128), (213.8, 204), (211.8, 204)], "front", "jacket", h=.7, tone=0)
jacket.patch([(161.5, 153), (171.5, 153), (171.5, 155.2), (161.5, 155.2)], "front", None, "neon_c", h=1.2)
jacket.patch([[(215.5, 153.4), (221, 153.4), (221, 155.4), (215.5, 154.6)], [(221, 152.4), (225, 151.8), (225, 156.4), (221, 155.4)]], "front", None, "neon_c", h=1.2)
for q in ([(171, 194), (174, 194), (174, 197), (171, 197)], [(214.5, 194), (217.5, 194), (217.5, 197), (214.5, 197)]): jacket.patch(q, "front", "inner", h=1.1)
# 앞판 솔기·가슴 접힘, 밑단 박음선
jacket.patch([[(161, 168), (162, 168), (165.4, 203), (164.4, 203)], [(226.6, 168), (227.6, 168), (224.2, 203), (223.2, 203)], [(157, 163), (170, 168), (170, 169), (157, 165.6)], [(231, 163), (218.5, 168), (218.5, 169), (231, 165.6)]], "front", "jacket", h=.5, tone=0)
jacket.patch([[(d, 199.6), (d + 30, 199.6), (d + 30, 200.8), (d, 200.8)] for d in range(30, 330, 30)], "ring", "jacket", h=.5, axis=(194, 412), tone=0)
# 등판: 가운데 솔기, 밝은 오른쪽 판, 허리 이음선, 어깨 요크
jacket.patch([[(622, 130), (652, 134), (655, 186), (622, 186)]], "back", "jacket", h=.35, tone=2)
jacket.patch([[(621, 128), (622.2, 128), (622.2, 204), (621, 204)], [(586, 185.6), (658, 185.6), (658, 186.8), (586, 186.8)], [(592, 137), (606, 131), (606, 132.2), (592, 138.6)], [(652, 140), (646, 160), (647.2, 160), (653.4, 140)]], "back", "jacket", h=.6, tone=0)
jacket.patch([(588, 160), (593.5, 160), (593.5, 164.5), (588, 164.5)], "back", "grey", h=1, tone=0)
# 빛 선: 깃 왼쪽(마젠타)·뒤쪽(시안), 왼어깨 솔기(마젠타)
jacket.patch([(56, 107), (66, 108), (64, 119), (57, 119)], "ring", None, "neon_m", h=1.1, axis=(194.3, 414))
jacket.patch([[(118, 110), (128, 108.5), (128, 120), (120, 121)], [(105, 117), (120, 114), (120, 121), (112, 121)]], "ring", None, "neon_c", h=1.1, axis=(194.3, 414))
jacket.bar((216, 421, 120), (228, 424, 125), 2.2, 3.5, None, TORSO, mat="neon_m", outline=False)
# 오른 소매: 어깨 → 부푼 팔 → 뒤집은 소맷단. 뒤쪽은 어깨 살이 보이게 낮게 시작
SL = [(153.5, 428, 131.8, 12.2, 18.2, 2.3, -2.5, 10), (150.5, 428.6, 140, 14.4, 19.4, 2.4, -2, 8), (147, 429.4, 150, 14.6, 19.4, 2.4, -2, 3), (143.5, 430, 163, 14.4, 18.5, 2.4), (140.5, 431, 176, 15.6, 19.5, 2.4), (137, 432.5, 189, 18.6, 21.5, 2.5),
      (133, 434, 203, 22.6, 23.5, 2.6, 0, 1), (131.5, 435, 215, 23.6, 24, 2.6, 2), (131, 435.5, 224, 21.5, 22.5, 2.5, 4), (130.5, 435.5, 229.5, 18.4, 19.5, 2.4, 5)]
jacket.loft(SL, "jacket", w_shoulder("r"), N=22, off=.5, smooth=True)
jacket.loft([(130.5, 435.5, 227.5, 20, 20.5, 2.6, 5.5), (127.2, 435.5, 241, 19.2, 19.8, 2.6, 5.5), (127.2, 435.5, 241.2, 15, 16, 2.6, 5.5)], "jacket", WARM["r"], N=14, off=.5, smooth=True)
# 소맷단 위 그늘 골과 접힌 주름
jacket.loft([(130.7, 435.5, 225.6, 20.8, 21.8, 2.5, 4.6), (130.6, 435.5, 228.6, 19.9, 20.8, 2.5, 5)], "jacket", w_shoulder("r"), N=14, off=.5, caps=(False, False), smooth=True, tone=0, outline=False, grow=.5)
JB = jacket.freeze()
for q in ([(-70, 186), (-20, 194), (-20, 195.2), (-66, 190)], [(-30, 212), (28, 203), (30, 204.2), (-20, 216)], [(-62, 158), (-14, 163), (-14, 164), (-58, 162)], [(-160, 196), (-112, 205), (-112, 206.2), (-154, 201)], [(-172, 214), (-130, 220), (-130, 221), (-168, 218)]):
    jacket.patch(q, "ring", "jacket", h=.6, axis=lambda y: (152 - (y - 131) * .24, 431), tone=0)
JB = jacket.freeze()
# 어깨 덧판(연회색)과 시안 어깨선, 소매 옆 회색 판
jacket.patch([(144.5, 130), (157, 127), (161.5, 134.5), (147.5, 138.5)], "front", "white", h=1.3, tone=1)
jacket.patch([(161.5, 133), (167.5, 135.5), (167, 138), (161, 135)], "front", "grey", h=1.2, tone=1)
jacket.patch([(144.5, 127.5), (163, 122.5), (164.5, 125.5), (146.5, 131)], "front", None, "neon_c", h=2.0)
jacket.patch([(-93, 168), (-80, 168), (-80, 187), (-97, 187)], "ring", "grey", h=1.0, axis=(140, 431), tone=1)

JB = jacket.freeze()
def slx(y, inset):
    """뒷모습에서 본 오른 소매 바깥 윤곽(시트 뒷모습 px) 안쪽 inset 자리"""
    r = [r for r in SL if r[2] <= y][-1]; r2 = SL[min(SL.index(r) + 1, len(SL) - 1)]; u = 0 if r2 is r else (y - r[2]) / (r2[2] - r[2])
    return CXB - (r[0] + (r2[0] - r[0]) * u - r[3] - (r2[3] - r[3]) * u - CX) - inset
def strip(ys, i0, i1): return [[(slx(a, i0), a), (slx(a, i1), a), (slx(b, i1), b), (slx(b, i0), b)] for a, b in zip(ys, ys[1:])]
jacket.patch(strip((152, 160, 170, 180, 189, 197), 5.6, 2.6), "back", None, "neon_m", h=1.1)
jacket.patch([[(669, 148.6), (681, 150.6), (681, 153.6), (669, 151)]], "back", None, "neon_m", h=1.1)
jacket.patch([[(641, 126), (656, 130), (655, 132.6), (641, 128.6)]], "back", None, "neon_m", h=1.1)
jacket.patch(strip((200, 208, 216, 224, 236), 6.4, 2.4), "back", None, "neon_c", h=1.3)

# ═════════ 왼 소매(따로 걸린 것) ═════════
slv = part("sleeve_l", "puff")
slv.loft([(245, 431, 155.5, 13.4, 20.5, 2.6, -2.5), (246.6, 432, 168.5, 13, 20, 2.6, -2.5)], "jacket", WARM["l"], N=14, off=.5, smooth=True)
slv.loft([(246.4, 432, 167.5, 12, 18.5, 2.5, -2), (248.2, 433, 174, 15, 21, 2.5, -1), (249.6, 434, 184, 16.4, 22.6, 2.5), (250.6, 435, 192, 16.6, 23.4, 2.5, -1), (251, 435, 198, 12.5, 17.5, 2.4, -2)], "jacket", WARM["l"], N=14, off=.5, smooth=True)
slv.loft([(251, 435, 197, 11.4, 15.5, 2.5, -2), (253, 435.5, 207, 10.8, 14.5, 2.5, -2)], "jacket", WARM["l"], N=14, off=.5, tone=0, smooth=True)
slv.freeze()
slv.patch([(82, 155), (92, 155), (92, 167.5), (82, 167.5)], "ring", None, "neon_m", h=1.0, axis=(246, 432))
slv.patch([(80, 172), (84, 172), (88, 191), (84, 191)], "ring", None, "neon_m", h=.8, axis=(249, 434))

for q in ([(-10, 179), (50, 184), (50, 185.2), (-6, 182.4)], [(60, 189), (110, 184), (110, 185), (64, 192)], [(-120, 180), (-60, 186), (-60, 187), (-114, 184)]):
    slv.patch(q, "ring", "jacket", h=.6, axis=(249.5, 434.5), tone=0)

# ═════════ 하의: 반바지·벨트·허벅지 끈 ═════════
bot = part("bottom", "shorts")
HIP = [fr(262, 146, 243, 373.5, 438, 2.5), fr(272, 143.5, 245.5, 372, 440.5, 2.5), fr(283, 139, 249, 370.5, 444, 2.5), fr(294, 135, 252.5, 370.3, 446.5, 2.5), fr(303, 133.4, 254.6, 371.5, 447.2, 2.5), fr(309, 140, 249, 382, 442, 2.4)]
bot.loft(HIP, "shorts", TORSO, N=26, caps=(False, True), smooth=True)
bot.loft([fr(288, 140, 190, 376, 440, 2.4), fr(302, 133.4, 192.5, 372, 447.5, 2.4), fr(313.5, 132.8, 190.2, 374.6, 447, 2.4, 5.5, 5), ], "shorts", w_hip("r"), N=20, caps=(False, False), smooth=True)
bot.loft([fr(288, 200, 248, 376, 440, 2.4), fr(302, 199.5, 255.8, 371.5, 448, 2.5), fr(312.5, 201.4, 258, 374, 448, 2.5, -5.8, 5)], "shorts", w_hip("l"), N=20, caps=(False, False), smooth=True)
# 밑단 안쪽을 막는 어두운 고리
bot.loft([fr(312, 134, 189, 376, 446, 2.4, 5.5, 5), fr(306, 138, 186, 380, 442, 2.4, 5.5, 5)], "inner", w_hip("r"), N=20, caps=(False, False), outline=False, smooth=True)
bot.loft([fr(311, 202.4, 255.6, 376, 446, 2.4, -5.8, 5), fr(305, 206, 252, 380, 442, 2.4, -5.8, 5)], "inner", w_hip("l"), N=20, caps=(False, False), outline=False, smooth=True)
bot.freeze()
bot.patch([[(181, 300), (194, 305), (194, 311), (189, 312)], [(194, 305), (207, 300), (200, 312), (194, 311)]], "front", "shorts", h=.5, tone=0)      # 가랑이 접힘
bot.patch([(193.6, 271), (194.6, 271), (194.6, 303), (193.6, 303)], "front", "inner", h=.5)
bot.patch([(190, 271), (226, 283), (226, 284.2), (190, 272.2)], "front", "inner", h=.5)
bot.patch([(166, 272), (146, 283), (146, 284), (166, 273)], "front", "inner", h=.5)
bot.patch([(621.4, 271), (622.8, 271), (622.8, 312), (621.4, 312)], "back", "inner", h=.6)
for x0 in (578.5, 640.5):                              # 뒷주머니: 아래가 뾰족한 오각형 + 뾰족한 덮개
    m, e = x0 + 14.5, x0 + 29
    bot.patch([[(x0 + 1, 280), (m, 280), (m, 311), (x0 + 1, 303)], [(m, 280), (e - 1, 280), (e - 1, 303), (m, 311)]], "back", "frame", h=1.7, tone=1)
    bot.patch([[(x0, 278.5), (m, 278.5), (m, 291), (x0, 283.5)], [(m, 278.5), (e, 278.5), (e, 283.5), (m, 291)]], "back", "frame", h=2.9, tone=2)
# 벨트와 고리·버클
BELT = [fr(253.6, 144, 245, 371.5, 439, 2.6), fr(255, 143, 246, 370.4, 440, 2.6), fr(267.5, 140.8, 248.4, 368.8, 442.4, 2.6), fr(269, 141.6, 247.6, 369.8, 441.4, 2.6)]
bot.loft(BELT, "shorts", TORSO, N=28, caps=(False, False)); belt_only = Part("x", "x"); belt_only.loft(BELT, "shorts", TORSO, N=28, smooth=True)
for x in (163, 224.5): bot.patch([(x - 3.4, 254.6), (x + 3.4, 254.6), (x + 3.4, 267.6), (x - 3.4, 267.6)], "front", "jacket", h=1.8, base=belt_only, tone=2, outline=True)
for x in (592.5, 652): bot.patch([(x - 3.4, 254.6), (x + 3.4, 254.6), (x + 3.4, 267.6), (x - 3.4, 267.6)], "back", "jacket", h=1.8, base=belt_only, tone=2, outline=True)
for sd in ("left", "right"): bot.patch([(410, 254.6), (416, 254.6), (416, 267.6), (410, 267.6)], sd, "jacket", h=1.8, base=belt_only, tone=2, outline=True)
for sy, nn, cx_ in ((369.6, (0, -1, 0), 195), (441.2, (0, 1, 0), 192.5)):
    g = nn[1]
    bot.slab((cx_, sy, 262), nn, (0, 0, 1), [(-11, 8), (11, 8), (11, -8), (-11, -8)], 3.2, "grey", TORSO, bevel=.06, tone=1)
    bot.slab((cx_, sy + g * 3, 262), nn, (0, 0, 1), [(-6.6, 4.4), (6.6, 4.4), (6.6, -4.4), (-6.6, -4.4)], .8, "inner", TORSO, tone=2, outline=False)
# 왼쪽 앞에 걸린 회색 끈과 시안 띠
bot.patch([[(223.5, 269.5), (228.5, 269.5), (230.5, 276), (225.5, 276)]], "front", "white", h=1.6)
bot.patch([[(225.5, 276), (230.8, 276), (234.5, 290), (229, 290)]], "front", "grey", h=1.8, tone=2)
bot.patch([[(229.8, 291), (235.6, 291), (239.6, 307), (233.4, 307.8)]], "front", "white", h=1.6)
bot.patch([(50, 275), (87, 282.5), (87, 293), (50, 285)], "ring", None, "neon_c", h=1.5, axis=(196, 408))
bot.patch([[(90, 272), (92.6, 272), (92.6, 288), (90, 288)], [(90, 288), (92.6, 288), (92.6, 304), (90, 304)]], "ring", None, "neon_m", h=1.0, axis=(196, 408))
bot.patch([[(410, 270), (415, 270), (416, 286), (411, 286)], [(409, 286), (415.5, 286), (414, 310), (408.5, 310)]], "left", "grey", h=2.2, tone=0, outline=True)
# 허벅지 끈(오른다리)
bot.loft([fr(333, 134.4, 186.8, 382.2, 441.2, 2.1, 3, 1), fr(343.8, 135.5, 185.2, 384.3, 439.4, 2.1, 2.6, 1)], "shorts", WLEG["r"], N=22, grow=.7, caps=(False, False), tone=1, smooth=True)

# ═════════ 기계 팔 ═════════
def fingers(P_, s):
    g = 1 if s == "l" else -1
    x0, sy0, y0 = ARM[s][2]; kx = HANDK[s][0]
    # 손바닥: 손목 → 손가락 뿌리(앞에서 보면 얇고 옆에서 보면 넓다)
    P_.loft([(x0 + g * 1, 429, 306, 6, 7.6, 2.8), (x0 + g * 2.8, 428.5, 315, 6.8, 9.4, 2.8), (x0 + g * 6, 428, 326, 6.8, 11.2, 3), (kx + g * .2, 428, 334, 6.2, 11.8, 3), (kx + g * .2, 428, 339.5, 5.2, 11, 3)], "glove", rigid("hand_" + s), N=10, off=.5)
    P_.patch([(x0 + g * 6.4 - 1.8, 317), (x0 + g * 6.4 + 1.8, 317), (kx + g * 1.4 + 1.8, 330), (kx + g * 1.4 - 1.8, 330)], "front", "plate", h=1.0, tone=1)
    P_.patch([(435, 319), (438.5, 319), (438.8, 334), (436, 334)], "left" if s == "l" else "right", None, "neon_c", h=.9)
    for f in FINGERS:
        J_ = FING[s, f]; wd = 5.4 if f != "pinky" else 4.6
        for k in range(3):
            a, b = Vector(J_[k]), Vector(J_[k + 1]); a = a - (b - a) * .06; bone = rigid(f"{f}_0{k + 1}_{s}"); w0 = wd * (1 - .07 * k); d0 = wd * (1.02 - .1 * k)
            c = ("skin" if k == 0 else "glove") if f == "thumb" else "glove"
            if k < 2: P_.bar(tuple(a), tuple(b), w0, d0, c, bone, side=(0, 1, 0), taper=.86)
            else:
                m = a + (b - a) * .55
                P_.bar(tuple(a), tuple(m), w0 * .94, d0 * .94, "skin", bone, side=(0, 1, 0), taper=.84, tone=1)
                P_.bar(tuple(m - (b - a) * .04), tuple(b), w0 * .86, d0 * .86, "grey", bone, side=(0, 1, 0), taper=.42, tone=0)
        if f != "thumb": P_.bar(tuple(Vector(J_[0]) - Vector((g * 1.6, 0, 2.5))), tuple(Vector(J_[0]) + Vector((g * 1.4, 0, 3.4))), wd * .9, wd * 1.5, "frame", rigid("hand_" + s), side=(0, 1, 0), tone=1)      # 손마디 보호대


def cuff(P_, s):
    x0, sy0, y0 = ARM[s][2]; g = 1 if s == "l" else -1
    P_.loft([(x0 - g * .6, 431, 295.5, 9.4, 10.6, 4, -g * 2.2), (x0 + g * .6, 431, 298, 9.9, 11, 4, -g * 2.2), (x0 + g * 1.4, 430.5, 308.5, 9.4, 10.4, 4, -g * 2.2), (x0 + g * 1.8, 430.3, 311, 8.4, 9.4, 4, -g * 2.2)], "glove", WARM[s], N=8, off=.5)


aL = part("arm_l", "cyber")
aL.loft([(245.6, 434, 170, 11, 14.4, 2.6), (251, 435, 200, 10, 12.4, 2.6), (254.5, 435.5, 212, 9.8, 11.4, 2.6), (258, 435.5, 222, 10.8, 12, 2.6), (260.6, 435.5, 231, 11.6, 12.4, 2.6), (263.4, 435, 243, 11.8, 12, 2.6),
         (267, 434.5, 256, 10.2, 11.2, 2.6), (271, 433.5, 270, 8.2, 10, 2.6), (276.6, 432.5, 285, 6.6, 8.8, 2.6), (281.8, 431.5, 299, 5.8, 8, 2.6)], "frame", WARM["l"], N=10, off=.5)
aL.freeze()
aL.patch([(252, 201), (258, 199), (262, 211), (256, 214)], "front", "frame", h=1.4, tone=2, outline=True)
aL.patch([[(252, 218), (258.5, 212), (264.5, 226), (253, 229)]], "front", None, "chip_gem", h=2.0)
aL.patch([(253.5, 229), (263.5, 225), (265.5, 234), (258.5, 239)], "front", "plate", h=3.0, tone=0, outline=True)
aL.patch([[(248.6, 228), (252, 226), (257.5, 243), (253, 245)], [(256.5, 240), (266.6, 236), (266, 243.5), (260, 246.5)], [(264.4, 230), (267, 229), (267, 241), (265, 241)]], "front", None, "neon_c", h=1.8)
aL.patch([[(253, 245), (260, 246.5), (265, 257), (260, 257.5)], [(260, 246.5), (270.5, 243), (270.5, 253), (264.5, 257)]], "front", "plate", h=2.0, tone=1, outline=True)
aL.patch([(267.5, 222), (271, 224), (276, 244), (271, 249)], "front", "white", h=2.4, tone=0, outline=True)
aL.patch([(260.5, 258), (272, 252), (276.5, 263), (265.5, 268)], "front", "frame", h=2.6, tone=2, outline=True)
aL.patch([(268, 269), (272.4, 267), (283, 297), (279.8, 298.5)], "front", None, "neon_c", h=1.8)
aL.patch([(274.6, 265), (279, 262), (287, 296), (284.2, 297.5)], "front", "plate", h=1.0, tone=1, outline=True)
# 뒤에서 본 판
aL.patch([[(559, 201), (563.5, 200), (561.5, 224), (557.5, 222)], [(553.4, 246), (566, 246), (562.5, 259), (554, 256.5)], [(566.4, 231), (571, 232), (566, 246), (561, 246)]], "back", None, "neon_c", h=1.8)
aL.patch([(558.8, 226), (568.5, 224), (566.5, 239), (558.5, 236.5)], "back", "plate", h=3.0, tone=0, outline=True)
aL.patch([(549, 232), (553.4, 230), (553.4, 256), (546.5, 260)], "back", "white", h=2.2, tone=0, outline=True)
aL.patch([(549, 261), (562, 259.5), (558, 272), (551, 275)], "back", "frame", h=2.4, tone=2, outline=True)
aL.patch([(545.4, 262), (548.6, 263), (541.6, 300), (538.8, 301)], "back", None, "neon_c", h=1.6)
aL.patch([(441, 266), (443, 266), (437.8, 296), (435.8, 296)], "left", None, "neon_c", h=1.4)
aL.patch([(428, 262), (437, 262), (433, 296), (428, 296)], "left", "frame", h=1.6, tone=2, outline=True)
aL.base = None; cuff(aL, "l"); fingers(aL, "l")

aR = part("arm_r", "cyber")
aR.loft([(141.8, 433, 172, 10.9, 14, 2.6), (131, 435, 205, 9.9, 12.2, 2.6), (125.6, 435.5, 222, 10.8, 12, 2.6), (124, 435.5, 236, 11, 12, 2.6), (121, 435, 250, 9.9, 11.4, 2.6), (116, 434, 266, 8.6, 10.4, 2.6), (110, 432.5, 282, 7.3, 9, 2.6), (104.6, 431.5, 299, 6, 8, 2.6)], "frame", WARM["r"], N=10, off=.5, tone=None)
aR.freeze()
aR.patch([[(123.8, 243), (133.4, 243), (127, 264), (117.6, 266)]], "front", "plate", h=2.0, tone=2, outline=True)
aR.patch([[(117, 267.4), (125.4, 266), (110.6, 297), (104, 297)]], "front", "plate", h=1.4, tone=1, outline=True)
aR.patch([[(127.6, 243), (134.6, 243), (131.6, 252), (125.6, 247.5)], [(101.4, 289), (105, 290), (104.6, 298), (100.4, 298)]], "front", None, "neon_c", h=2.6)
aR.patch([[(693.4, 272), (700.6, 264), (713, 299), (706.6, 301)]], "back", "plate", h=1.8, tone=2, outline=True)
aR.patch([[(695.4, 243), (699.4, 245), (703.6, 260), (701, 263)]], "back", None, "neon_c", h=2.0)
aR.patch([(682, 246), (694, 245), (697, 262), (691, 270)], "back", "frame", h=2.0, tone=2, outline=True)
aR.patch([(441, 262), (443, 262), (437.8, 296), (435.8, 296)], "right", None, "neon_c", h=1.4)
aR.base = None; cuff(aR, "r"); fingers(aR, "r")

# ═════════ 기계 다리(왼 아랫다리) ═════════
WL = WLEG["l"]
def at(y, k=1.0, sf=None, sb=None, gx=0.0):
    """다리 단면 하나(y 높이). k=굵기 배율, sf/sb=앞/뒤 끝을 바꿈"""
    r = ([r for r in SH if r[2] <= y] or SH[:1])[-1]; r2 = SH[min(SH.index(r) + 1, len(SH) - 1)]; u = 0 if r2 is r else (y - r[2]) / (r2[2] - r[2])
    x, sy, _, a, b, n = (p + (q - p) * u for p, q in zip(r[:6], r2[:6])); f, e = sy - b * k, sy + b * k
    f, e = f if sf is None else f + sf, e if sb is None else e + sb; return (x, (f + e) / 2, y, a * k + gx, (e - f) / 2, n)
# 심: 검은 관절(무릎 뒤·마디 틈으로 보임)
legs.loft([at(y, .91) for y in (411, 424, 440, 456, 470, 486, 505, 530, 572)], "frame", WL, N=12, off=.5, caps=(True, False), tone=0)
legs.loft([at(411, 1.0), at(413, 1.03), at(420, 1.02), at(422, .95)], "frame", WL, N=12, off=.5, tone=0)               # 허벅지를 무는 고리
legs.loft([at(422, .95, 0, -17), at(425, 1.02, 0, -15), at(440, 1.03, 0, -17), at(456, 1.02, 0, -23), at(465, .93, 1, -26)], "frame", WL, N=10, off=.5)      # 무릎 덮개
legs.loft([at(442, .88, 14, 0), at(447, 1.03, 10, 0), at(462, 1.04, 5, 0), at(478, 1.04, 1, 0), at(486, .98, 1, 0), at(488.5, .84, 2, -2)], "frame", WL, N=12, off=.5)   # 종아리 덮개
legs.loft([at(486, .80, 2, -2), at(491, .97), at(503, 1.0), at(525, 1.0), at(547, 1.0), at(572, 1.0)], "frame", WL, N=10, off=.5, caps=(True, False))       # 정강이
legs.freeze()
# 무릎 판 두 겹(앞)
legs.patch([(238.6, 414), (254.6, 411.4), (263, 440), (246, 443)], "front", "frame", h=2.6, tone=2, outline=True)
legs.patch([(246, 443), (263, 440), (266.4, 461), (253.6, 465)], "front", "frame", h=2.2, tone=1, outline=True)
legs.patch([(242.6, 419), (253, 417.4), (254, 423.8), (243.6, 425.8)], "front", "inner", h=3.7, tone=0)
legs.patch([(254, 451.6), (260, 450.6), (260.6, 454.6), (255, 455.6)], "front", "frame", h=3.3, tone=0)
legs.patch([(253.4, 466.4), (266.6, 462.4), (270.6, 488), (259.6, 491)], "front", "frame", h=2.6, tone=1, outline=True)
legs.patch([(262, 493), (270.6, 490.4), (288.4, 564), (282, 565)], "front", "frame", h=1.8, tone=1, outline=True)
legs.patch([(272.4, 491), (276, 491), (291.4, 562), (289.6, 562)], "front", "frame", h=.7, tone=0)
legs.patch([[(236.4, 430), (240.6, 431), (252.4, 464.6), (249, 462)], [(267, 460), (272, 459.4), (277.2, 479.6), (270.6, 481)], [(246.4, 476), (249.6, 479), (250.8, 487), (247.8, 485)]], "front", None, "neon_c", h=2.6)
legs.patch([[(252.6, 493.6), (260.6, 500.6), (268, 524), (264, 524)], [(264, 524), (268, 524), (282, 565), (278, 565)]], "front", None, "neon_c", h=2.2)
# 바깥(옆): 각진 무릎 옆판, 육각 종아리판, 두 갈래 정강이와 그 사이 검은 홈
legs.patch([[(400.5, 418), (409, 416.5), (411, 431), (401.5, 432)], [(401.5, 432), (411, 431), (409.5, 447), (405, 445)]], "left", "frame", h=2.4, tone=2)
legs.patch([[(409, 416.5), (414, 424), (415.5, 434), (411, 431)], [(411, 431), (415.5, 434), (413, 445), (409.5, 447)]], "left", "frame", h=2.4, tone=1)
legs.patch([[(417, 419), (430, 419), (427, 429), (419, 431)], [(419, 433), (428, 431), (432, 440), (421, 442)]], "left", "frame", h=1.4, tone=1, outline=True)
legs.patch([[(427, 446), (440, 444.5), (449, 458), (424.5, 461)], [(424.5, 461), (449, 458), (446.5, 475), (430, 480)]], "left", "frame", h=2.8, tone=2)
legs.patch([[(433, 449), (439, 448), (444, 458), (433, 460)], [(433, 460), (444, 458), (442.5, 471), (434, 474)]], "left", "frame", h=3.3, tone=1)
legs.patch([[(419, 484), (431, 482), (428, 491), (421, 496)], [(436, 482), (449, 478), (451, 494), (446, 490)]], "left", "frame", h=2.0, tone=1, outline=True)
legs.patch([(421, 497), (427, 492), (434.6, 562), (431, 562)], "left", "frame", h=1.5, tone=2, outline=True)
legs.patch([(428, 491), (436, 489), (438.6, 562), (435, 562)], "left", "inner", h=.8, tone=0)
legs.patch([(437, 489), (447, 491), (445.4, 562), (439.6, 562)], "left", "frame", h=1.7, tone=1, outline=True)
legs.patch([[(415.6, 457), (423, 460), (427.6, 479), (419.6, 482)]], "left", None, "neon_c", h=3.4)
legs.patch([(418, 446), (436, 446), (440, 478), (424, 480)], "right", "frame", h=2.0, tone=1, outline=True)
legs.patch([(430, 489), (445, 489), (444, 560), (436, 560)], "right", "frame", h=1.6, tone=1, outline=True)
# 바깥 뒤 마젠타 테두리 선
def edge(y, o=.6):
    r = [r for r in SH if r[2] <= y][-1]; r2 = SH[min(SH.index(r) + 1, len(SH) - 1)]; u = 0 if r2 is r else (y - r[2]) / (r2[2] - r[2])
    x, sy, _, a, b = (p + (q - p) * u for p, q in zip(r[:5], r2[:5])); return (x + .95 * a + o, sy + .56 * b + o, y)
for y0, y1, wd in ((426, 437, 3), (437, 449, 3), (449, 462, 2.8), (462, 471, 2.8), (478, 489, 3.4), (489, 503, 2.8), (503, 525, 2.8), (525, 547, 2.8), (547, 566, 2.8)):
    legs.bar(edge(y0), edge(y1), wd, wd, None, WL, mat="neon_m", outline=False)
# 뒤: 가운데 마디들, 시안 테두리, 연푸른 종아리 판
def lb(q):
    """뒷모습 그림은 왼다리가 앞모습보다 덜 벌어져 있다 → 같은 높이의 다리 가운데끼리 맞춰 옮긴다"""
    if not isinstance(q[0][0], (int, float)): return [lb(x) for x in q]
    out = []
    for x, y in q:
        t = (y - 425) / 140; cb = 584 - 7.5 * t; r = min(SH, key=lambda r: abs(r[2] - y)); i = SH.index(r); r2 = SH[min(i + 1, len(SH) - 1)] if y > r[2] else SH[max(i - 1, 0)]
        u = 0 if r2[2] == r[2] else (y - r[2]) / (r2[2] - r[2]); cf = r[0] + (r2[0] - r[0]) * u; lim = (r[3] + (r2[3] - r[3]) * u) * .92; out.append((CXB - (cf - max(-lim, min(lim, x - cb)) - CX), y))
    return out


for y0, y1, xa, xb, tn in ((428, 441, 577, 593, 2), (441, 458, 578, 592, 1), (458, 468, 578, 591, 0), (469, 484, 574, 591, 2), (485, 499, 573, 591, 1), (500, 531, 573, 590, 0)):
    legs.patch(lb([(xa, y0), (xb, y0), (xb - .4, y1), (xa + .4, y1)]), "back", "frame", h=2.6, tone=tn, outline=True)
legs.patch(lb([(571.6, 535), (585.4, 535), (581.6, 567), (571, 567)]), "back", "plate", h=2.0, tone=2, outline=True)
legs.patch(lb([[(566.6, 505), (570, 505), (572, 535), (569, 535)], [(592.6, 505), (596, 505), (588.6, 535), (585.4, 535)], [(569.8, 474), (573.4, 474), (572, 487), (568.4, 484)]]), "back", None, "neon_c", h=2.0)

# ═════════ 부츠 ═════════
boots = part("boots", "platform")
for s, cx, g in (("r", 153.2, -1), ("l", 294.5, 1)):
    wf = rigid("foot_" + s); sm = {"r": "right", "l": "left"}[s]

    def wb(p, s=s):
        y = p.y / S + CYS; k = ss((402 - y) / 14); return {"ball_" + s: k, "foot_" + s: 1 - k} if k > 0 else {"foot_" + s: 1.0}
    acx = 154 if s == "r" else 289.5
    wa = chain([("calf_" + s, LEG[s][1]), ("foot_" + s, LEG[s][2]), (None, (LEG[s][2][0], 439, 640))], 10)
    # 목 덮개(각진 통) + 발목
    boots.loft([(acx, 435.5, 565.5, 12.6, 18.2, 4.2), (acx, 435.5, 564.6, 15.2, 20.8, 4.2), (acx + .2, 435, 577, 14.6, 20.4, 4.2), (acx + .4, 434.8, 589.5, 13.8, 19.4, 4.2), (acx + .5, 434.8, 590, 12, 17, 4)], "boot", wa, N=12, off=.5, caps=(True, True), smooth=True)
    boots.loft([(acx + .5, 435.5, 586, 12.8, 17, 3.2), (acx + 1, 436, 598, 13.6, 19, 3.2), (cx, 437, 612, 14.6, 20.6, 3.2), (cx, 438, 628, 15.2, 21.4, 3.4), (cx, 438.5, 643, 15, 21, 3.6)], "boot", wa, N=12, off=.5, smooth=True)
    # 발등·앞코: 발 방향으로 자른 단면
    sec = [(374.6, 11.5, 636.6, 646), (376.5, 14.6, 633, 647), (384, 16.6, 629.6, 647.4), (396, 17.2, 624.6, 647.4), (407, 16.4, 616, 646.6), (418, 15.4, 606, 644.6), (430, 14.4, 598, 642)]
    vs, fs, N = [], [], 12
    for sy, hw, zt, zb in sec:
        for i in range(N):
            a = 2 * math.pi * (i + .5) / N; vs.append(P3(cx + hw * sgnpow(math.sin(a), .62), sy, (zt + zb) / 2 - (zb - zt) / 2 * sgnpow(math.cos(a), .62)))
    for r in range(len(sec) - 1):
        for i in range(N): k = (i + 1) % N; fs.append((r * N + i, r * N + k, (r + 1) * N + k, (r + 1) * N + i))
    fs += [tuple(range(N)), tuple((len(sec) - 1) * N + i for i in range(N))]
    boots.add(vs, _fix(vs, fs), "boot", wb)
    BB = boots.freeze()
    # 발등 끈 세 줄(두툼한 덩이) + 바깥쪽 끝 버클, 끈 사이 어두운 홈
    for (y, sy, hw) in ((599, 419.6, 13.2), (609.4, 411.4, 14.4), (620, 401.6, 15.4)):
        o = (.8 if y < 605 else 0) * -g
        boots.slab((cx + o, sy, y), (0, -.72, .70), (0, .70, .72), [(-hw + 2, 5.2), (hw - 2, 5.2), (hw, 3.4), (hw + .6, -4.0), (hw - 3, -5.4), (-hw + 3, -5.4), (-hw - .6, -4.0), (-hw, 3.4)], 4.4, "boot", wb, bevel=.05, tone=2)
        boots.slab((cx + o, sy + .3, y + 6.2), (0, -.72, .70), (0, .70, .72), [(-hw + 1, 1.2), (hw - 1, 1.2), (hw - 1, -1.4), (-hw + 1, -1.4)], 1.6, "inner", wb, outline=False)
        for e in (1, -1):
            boots.slab((cx + o + e * (hw - .4), sy + 4.2, y + 1.2), (e, -.12, 0), (0, .70, .72), [(-3.6, 4.4), (3.6, 4.4), (3.6, -4.4), (-3.6, -4.4)], 2.4, "grey", wb, bevel=.1, tone=0)
    # 목 덮개 옆 이음선, 뒤꿈치 이음선
    for sd in ("left", "right"):
        boots.patch([(427.6, 567), (428.8, 567), (429.4, 588), (428.2, 588)], sd, "inner", h=.6, base=BB)
        boots.patch([[(441, 602), (442.2, 602), (446, 618), (444.8, 618)], [(444.8, 618), (446, 618), (442, 638), (440.8, 638)]], sd, "inner", h=.6, base=BB)
    # 밑창: 앞(시안) · 가운데(회색) · 굽
    def box(sy0, sy1, hw0, hw1, y0, y1, col, w, mat="toon", ol=True, tone=None):
        vs = [P3(cx + sx * h, sy, y) for sy, h in ((sy0, hw0), (sy1, hw1)) for sx, y in ((-1, y0), (1, y0), (1, y1), (-1, y1))]
        boots.add(vs, _fix(vs, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]), col, w, mat, False, ol, tone=tone)
    box(374, 397, 15.6, 18, 646, 651.4, "grey", wb, tone=1); box(373.4, 397, 15.8, 18.2, 651.2, 656.5, None, wb, "neon_c", False)
    box(397, 420, 17.8, 15.6, 645.5, 656.5, "grey", wb, tone=0)
    box(434, 461, 14.4, 16, 640, 648.4, "boot", wf); box(433.6, 461.4, 14.6, 16.2, 648, 656.5, None, wf, "neon_c", False)
    # 옆 회색 판(안팎)
    for sd in ("left", "right"):
        boots.patch([[(402, 631), (416, 617), (424, 632), (408, 640)], [(416, 617), (427, 605), (439, 615), (424, 632)], [(424, 632), (439, 615), (437.4, 629), (426, 637)], [(408, 640), (424, 632), (426, 637), (414, 644)]], sd, "grey", h=1.0, tone=0, base=BB)
        boots.patch([[(425, 607), (428, 604), (440, 614), (437, 615)]], sd, "grey", h=1.5, tone=1, base=BB)
    boots.bar((cx - 11, 373.6, 648), (cx + 11, 373.6, 648), 3.0, 2.2, None, wb, mat="neon_c", side=(0, 0, 1), outline=False)
    # 바깥쪽 빛 선: 앞 옆모서리 시안, 뒤 마젠타
    X = cx + g * 15.6
    boots.bar((cx + g * 11.6, 452.6, 600), (cx + g * 13, 456.4, 620), 2.4, 2.4, None, wf, mat="neon_m", outline=False)
    boots.bar((cx + g * 13, 456.4, 620), (cx + g * 15.6, 460, 656), 2.4, 2.4, None, wf, mat="neon_m", outline=False)
    boots.bar((acx + g * 13.7, 453, 566), (acx + g * 12.9, 451.6, 588), 2.6, 2.6, None, wa, mat="neon_m", outline=False)
    boots.bar((cx + g * 16.4, 404, 623), (cx + g * 17.6, 389, 634), 2.0, 2.0, None, wb, mat="neon_c", outline=False)
    boots.bar((cx - g * 15.6, 414, 611), (cx - g * 16.8, 398, 627), 1.8, 1.8, None, wb, mat="neon_c", outline=False)

# ───────── 물체로 만들고 동작 붙이기 ─────────
OBJS = [p.build(MATS, RIG) for p in PARTS]
print("조각", len(OBJS), "삼각형", sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in OBJS))
SOLE = {s: [P3(cx + a, sy, 656.5) for a in (-14, 14) for sy in (374, 460)] for s, cx in (("l", 294.5), ("r", 153.2))}


def sway(name, parents, bones, part):
    """자락 쪽 점을 흔들리는 뼈로 나눠 묶는다. part(x, sy, y) → (흔들릴 정도 0~1, 왼, 오른, 뒤 몫)"""
    o = next(o for o in OBJS if o.name.startswith(name)); g = {b: o.vertex_groups.get(b) or o.vertex_groups.new(name=b) for b in bones}; idx = {o.vertex_groups[p].index: o.vertex_groups[p] for p in parents if p in o.vertex_groups}
    for v in o.data.vertices:
        x, sy, y = v.co.x / S, 412 + v.co.y / S, GROUND - v.co.z / S; k, *w = part(x, sy, y)
        if k <= .02: continue
        have = [(e.group, e.weight) for e in v.groups if e.group in idx]; t = sum(a for _, a in have) * k
        for gi, a in have: idx[gi].add([v.index], a * (1 - k), "REPLACE")
        w = [a if a > .12 else 0 for a in w]; n = sum(w) or 1
        for b, a in zip(bones, w):
            if a: g[b].add([v.index], t * a / n, "REPLACE")


def three(x, back, half):                                                # 옆으로 간 정도와 뒤로 간 정도 → 왼·오른·뒤 몫
    b = ss(back); l = ss(.5 + x / half); return (l * (1 - b), (1 - l) * (1 - b), b)


sway("slot_hair", ("Head",), ("hair_l", "hair_r", "hair_b"), lambda x, sy, y: (ss((y - 56) / 52) * (.45 + .55 * ss((sy - 388) / 16)), *three(x, (sy - 414) / 18, 26)))
sway("slot_jacket", ("spine_01", "spine_02", "spine_03"), ("jkt_l", "jkt_r", "jkt_b"), lambda x, sy, y: (.85 * ss((y - 150) / 66) * (1 - ss((abs(x) - 44) / 8)), *three(x, (sy - 420) / 16, 20)))
if not args.no_glb:
    gp = os.path.join(OUT, "runner.glb")
    export_glb(gp, [RIG] + OBJS, anim=False, extras=True)
    build_runner_motion.inject(gp); build_runner_motion.slim(gp)                                      # 동작 넣기(runner_clips.npz)

# ───────── 렌더: 시트와 같은 크기의 평행 투영 ─────────
if args.hide:
    for o in OBJS: o.hide_render = o["nv_slot"] != "base" and (args.hide == "all" or o["nv_slot"] in args.hide.split(","))
views = [v for v in args.views.split(",") if v]
if views:
    k = args.px; W_, H_ = 260, 660
    sc.render.resolution_x, sc.render.resolution_y = int(W_ * k), int(H_ * k); sc.view_settings.view_transform = "Standard"
    sc.world = bpy.data.worlds.new("w")
    if args.flat:
        sc.render.engine = "BLENDER_WORKBENCH"; sh = sc.display.shading; sh.light = "FLAT"; sh.color_type = "TEXTURE"; sh.show_backface_culling = True; sc.display.render_aa = "16"
        sc.world.color = (.055, .05, .075)
    else:
        sky_world(sc, zenith=(.10, .09, .15), horizon=(.17, .14, .22), strength=1.0); setup_cycles(sc, int(W_ * k), int(H_ * k), 32)
        for loc, col, e in (((-1.6, -3.2, 2.6), (1, .95, 1), 120), ((2.4, 1.8, 2.0), (1, .25, .95), 110), ((-2.4, 1.8, 1.6), (.2, .85, 1), 90)):
            ld = bpy.data.lights.new("a", "AREA"); ld.energy = e; ld.color = col; ld.size = 1.6; lo = bpy.data.objects.new("a", ld); lo.location = loc; sc.collection.objects.link(lo)
            lo.rotation_euler = (Vector((0, 0, .9)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    mid = (GROUND - 330) * S
    D = {"front": (0, -6, 0), "side": (6, 0, 0), "back": (0, 6, 0), "right": (-6, 0, 0), "q": (3.4, -4.9, .6), "qr": (-3.4, -4.9, .6), "qb": (3.6, 4.8, .6), "head": (2.2, -5.5, .3), "headr": (-3.8, -4.6, .3), "game": (0, -4.4, 5.2)}
    for v in views:
        hd = v.startswith("head"); tgt = Vector((0, -.01 if v in ("side", "right") else 0, 1.52 if hd else mid)); cam = camera("c_" + v, tuple(tgt + Vector(D[v])), tuple(tgt), 85)
        cam.data.type = "ORTHO"; cam.data.ortho_scale = (150 if hd else H_) * S; sc.camera = cam
        sc.render.filepath = os.path.join(OUT, f"sheet_{v}{'_bare' if args.hide else ''}.png"); bpy.ops.render.render(write_still=True)
