"""러너(게임용 임시 캐릭터): 공개 무료(CC0) 사람 모델 위에 움직임만 입혀 runner.glb 를 만든다.

왜: 직접 만든 러너(build_runner.py)가 시트와 계속 달라서, 사용자가 "그냥 레퍼런스 같은 모델 가지고 게임 만들자"고 했다(2026-12-16).
    사용자가 "네가 적당한 거 찾아서 가져와. 어차피 나중에 바꿀 거니까"라고 해서, 저작권이 풀린(CC0) 모델 중 가장 가까운 것을
    임시로 쓴다. 나중에 시트와 같은 모델로 바꿀 때 이 파일의 입구(`--src`)와 칸 이름만 맞추면 미리 보기가 그대로 돈다.
출처: Quaternius 'Universal Base Characters'(Standard, CC0 1.0) — 여자 Superhero 몸 + 머리 모양 하나. 원본은 저장소에 넣지 않는다(out/ubc, git 제외).
    받는 곳: https://quaternius.itch.io/universal-base-characters (무료, Standard zip). 풀어서 `out/ubc/` 에 둔다.
바꾼 것: 눈·눈썹 조각은 뺀다(시트는 얼굴 없는 얼굴, 사용자 2026-12-13 "어색한 눈코입 싹다 빼"). 피부는 시트의 연한 분홍 보라 색 한 가지로,
    머리는 어두운 색+끝 마젠타로 칠한다. 질감 그림(수 MB)은 쓰지 않아 glb 가 가볍다.
조각 이름: slot_base_body(몸), slot_hair_<이름>(머리, 머리 뼈에 붙음). 뼈대: 원본(언리얼 마네킹 식 이름, 65개). 동작 idle · walk · run(24 fps 반복).
"""
import sys, os, math, argparse, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nv_common import *
from mathutils import Vector, Matrix, Quaternion

ap = argparse.ArgumentParser()
ap.add_argument("--src", default=os.path.join(OUT, "ubc", "Universal Base Characters[Standard]"))
ap.add_argument("--hair", default="Hair_Long", help="머리 모양 이름(Hairstyles/Origin at 0/glTF (Godot)/<이름>.gltf)")
ap.add_argument("--views", default="front,side,back,head")
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--w", type=int, default=720)
ap.add_argument("--h", type=int, default=1000)
ap.add_argument("--no-glb", action="store_true")
ap.add_argument("--studio", action="store_true")
ap.add_argument("--quick", action="store_true")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])

sc = reset_scene()
M = {
    "skin": make_mat("skin", base=(0.50, 0.38, 0.46), rough=0.8),
    "hair": make_mat("hair", base=(0.02, 0.016, 0.035), rough=0.6, double=True),
    "under": make_mat("under", base=(0.012, 0.012, 0.018), rough=0.75, double=True),
}
for k, c in (("skin", (.6, .45, .55)), ("hair", (.03, .02, .04)), ("under", (.03, .03, .04))):
    M[k].diffuse_color = (*c, 1)


def gltf_in(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


body_objs = gltf_in(os.path.join(args.src, "Base Characters", "Godot - UE", "Superhero_Female_FullBody.gltf"))
RIG = next(o for o in body_objs if o.type == "ARMATURE"); RIG.name = "RunnerRig"
meshes = [o for o in body_objs if o.type == "MESH"]
for o in [o for o in meshes if o.name.startswith(("Eyebrows", "Eyes"))]:
    bpy.data.objects.remove(o)                # 얼굴 조각(눈·눈썹) 제거
BODY = next(o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("Superhero"))
BODY.name = "slot_base_body"; BODY.data.name = "slot_base_body"
BODY["nv_slot"] = "base"; BODY["nv_variant"] = "body"
# 몸 질감: 원본 색 그림(어두운 피부 + 검은 속옷)의 밝기를 살려 시트의 연한 분홍 보라 피부색으로 다시 칠한다. 속옷은 어두운 채로 남는다. 1024 로 줄여 glb 를 가볍게.
import numpy as np
src_img = bpy.data.images.load(os.path.join(args.src, "Base Characters", "Godot - UE", "T_Superhero_Female_Dark_BaseColor.png"))
src_img.scale(1024, 1024)
px = np.empty(1024 * 1024 * 4, dtype=np.float32); src_img.pixels.foreach_get(px); px = px.reshape(-1, 4)
lum = px[:, :3] @ np.array([.3, .59, .11], dtype=np.float32)
k = 0.62 / max(float(np.median(lum[lum > .08])), .05)            # 피부 밝기가 약 0.62 가 되도록
tint = np.array([1.0, .80, .90], dtype=np.float32)                # 분홍 보라 쪽으로
out = np.clip(lum[:, None] * k * tint[None, :], 0, 1)
dark = lum < .16                                                  # 속옷(거의 검정)은 더 어둡게 눌러 남긴다
out[dark] = out[dark] * .2
px[:, :3] = out; px[:, 3] = 1
skin_img = bpy.data.images.new("skin_pale", 1024, 1024); skin_img.pixels.foreach_set(px.ravel()); skin_img.update()
skin_img.filepath_raw = os.path.join(OUT, "stock_skin.jpg"); skin_img.file_format = "JPEG"; skin_img.save()
mat = make_mat("skin_tex", base=(1, 1, 1), rough=0.8, base_tex=os.path.join(OUT, "stock_skin.jpg"))
mat.diffuse_color = (.6, .45, .55, 1)
BODY.data.materials.clear(); BODY.data.materials.append(mat)
for p in BODY.data.polygons:
    p.use_smooth = True

# 머리 모양: 뼈 없이 만들어진 판을 머리 뼈에 붙인다
hair = gltf_in(os.path.join(args.src, "Hairstyles", "Origin at 0", "glTF (Godot)", args.hair + ".gltf"))
HAIR = [o for o in hair if o.type == "MESH"]
for o in hair:
    if o.type != "MESH":
        bpy.data.objects.remove(o)
for i, o in enumerate(HAIR):
    nm = "slot_hair_" + args.hair.replace("Hair_", "").lower() + ("" if i == 0 else str(i))
    o.name = nm; o.data.name = nm
    o["nv_slot"] = "hair"; o["nv_variant"] = args.hair.replace("Hair_", "").lower()
    o.data.materials.clear(); o.data.materials.append(M["hair"])
    o.parent = RIG; o.parent_type = "BONE"; o.parent_bone = "Head"
    pb = RIG.pose.bones["Head"]
    o.matrix_parent_inverse = (RIG.matrix_world @ pb.matrix @ Matrix.Translation((0, pb.bone.length, 0))).inverted()      # 뼈에 붙인 물체의 기준은 뼈 끝
OBJS = [BODY] + HAIR
BONE = RIG.data.bones
for o in OBJS:
    for m in list(o.modifiers):
        if m.type == "ARMATURE":
            m.object = RIG

# ───────── 동작: 뼈 이름이 언리얼 마네킹 식이라 build_runner.py 의 걸음 식을 그대로 쓴다 ─────────
P = RIG.pose.bones
REST = {pb.name: pb.bone.matrix_local.to_3x3() for pb in P}
for pb in P:
    pb.rotation_mode = "QUATERNION"
RIG.animation_data_create()
SIDES = (("l", 1), ("r", -1))
ARM_DROP = float(os.environ.get("NV_DROP", 1.2))        # 원본은 T자 자세라 팔을 몸 쪽으로 내려야 한다


def clear_pose():
    for pb in P:
        pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)


def rot(name, axis, ang):
    R0 = REST[name]
    q = (R0.inverted() @ Matrix.Rotation(ang, 3, axis) @ R0).to_quaternion()
    P[name].rotation_quaternion = q @ P[name].rotation_quaternion


def move(name, v):
    P[name].location = REST[name].inverted() @ Vector(v)


def keyall(f):
    for pb in P:
        pb.keyframe_insert("location", frame=f); pb.keyframe_insert("rotation_quaternion", frame=f)


UPPER = tuple(f"{b}" for b in ("spine_01", "spine_02", "spine_03", "neck_01", "Head")) + tuple(
    f"{b}_{x}" for x in "lr" for b in ("clavicle", "upperarm", "lowerarm", "hand") + tuple(f"{fg}_0{k}" for fg in ("index", "middle", "ring", "pinky", "thumb") for k in (1, 2, 3)))


def make_action(name, fn, n=24, only=None, loop=True):
    """동작 하나. only 가 있으면 그 뼈만 키를 넣는다 — 걷기·달리기 위에 겹쳐 쓰는 '윗몸 동작'(발은 걷기가 맡는다).
    loop=False 는 한 번만 재생하는 동작(마지막 프레임이 끝 자세). fn 은 0~1 진행도를 받는다(loop 면 한 바퀴 각도)."""
    act = bpy.data.actions.new(name); act.use_fake_user = True
    RIG.animation_data.action = act
    for f in range(n + 1):
        clear_pose(); fn(2 * math.pi * (f % n) / n if loop else f / n)
        for pb in P:
            if only is None or pb.name in only:
                pb.keyframe_insert("location", frame=f + 1); pb.keyframe_insert("rotation_quaternion", frame=f + 1)
    return act


def arms_down():
    for sfx, s in SIDES:
        rot("upperarm_" + sfx, "Y", s * ARM_DROP)


def relax_hands():
    for sfx in "lr":
        for fb in ("index", "middle", "ring", "pinky"):
            for k in (1, 2, 3):
                rot(f"{fb}_0{k}_{sfx}", "X", .5 * (.6 + .2 * k))


def gait(ph, leg=.5, arm=.45, knee=1.0, lean=0.0, bob=.03):
    arms_down()
    for sfx, o in (("l", 0.0), ("r", math.pi)):
        s_ = ph + o
        rot("thigh_" + sfx, "X", -leg * math.sin(s_))
        rot("calf_" + sfx, "X", knee * max(0.0, math.sin(s_ + 1.0)) + .05)
        rot("foot_" + sfx, "X", leg * math.sin(s_) * .3 - .05 * knee * max(0.0, math.sin(s_ + 1.0)))
        rot("upperarm_" + sfx, "X", arm * math.sin(s_))
        rot("lowerarm_" + sfx, "X", .32 - (.05 + .35 * max(0, -math.sin(s_)) + lean * .8))
    relax_hands()
    move("pelvis", (0, 0, -bob * abs(math.cos(ph)) + bob * .4))
    rot("pelvis", "Z", .08 * math.sin(ph))
    rot("spine_02", "Z", -.12 * math.sin(ph))
    rot("pelvis", "X", lean)
    rot("Head", "Z", .04 * math.sin(ph))


def idle(ph):
    arms_down()
    rot("spine_03", "X", .02 * math.sin(ph))
    rot("Head", "X", -.02 * math.sin(ph))
    rot("Head", "Z", .05 * math.sin(ph))
    for sfx in "lr":
        rot("upperarm_" + sfx, "X", .03 * math.sin(ph + .5))
        rot("lowerarm_" + sfx, "X", .32)
    relax_hands()
    move("pelvis", (0, 0, .004 * math.sin(2 * ph)))


# ───────── 싸움 동작(게임이 사건마다 골라 쓴다 — 이름은 아래 표) ─────────
# 윗몸 동작(발은 걷기·달리기·서 있기가 맡아 걸으면서 쏜다): shot, wave, trap, guard, hurt, drink
# 온몸 동작: sweep(한 바퀴 휩쓸기), roll(구르기), down(쓰러짐, 마지막 자세 유지)
ss = lambda t: t * t * (3 - 2 * t)                                       # 부드러운 0→1
pk = lambda t, a, b: ss(min(1, max(0, (t - a) / (b - a)))) if t < b else 1 - ss(min(1, max(0, (t - b) / (1 - b))))   # a 에서 올라 b 에서 정점, 1 에서 내려옴
FWD = -1.0                                                               # 팔·몸을 '앞'으로 보내는 방향(러너는 -Y 를 본다 → X 축 음의 회전)


def qrot(name, axis, ang):
    R0 = REST[name]
    return (R0.inverted() @ Matrix.Rotation(ang, 3, axis) @ R0).to_quaternion()


def set_arm(sfx, k, yaw=0.0, elev=0.0, bend=0.0):
    """팔 하나를 서 있는 자세(arms_down)에서 목표 자세로 k(0~1)만큼 옮긴다.
    목표: yaw=앞으로 돌린 각(π/2 = 정면), elev=그 위에서 올린 각(음수=위로, 양수=아래로), bend=팔꿈치를 앞으로 굽힌 각.
    (모델은 T자 기본 자세라 회전 축이 직관과 다르다 — 서 있는 자세와 목표를 사원수로 섞는다)"""
    sg = 1 if sfx == "l" else -1
    qb = qrot("upperarm_" + sfx, "Y", sg * ARM_DROP)
    qt = qrot("upperarm_" + sfx, "X", elev) @ qrot("upperarm_" + sfx, "Z", -sg * yaw)
    P["upperarm_" + sfx].rotation_quaternion = qb.slerp(qt, max(0.0, min(1.0, k)))
    P["lowerarm_" + sfx].rotation_quaternion = Quaternion((1, 0, 0, 0)).slerp(qrot("lowerarm_" + sfx, "Z", -sg * bend), max(0.0, min(1.0, k)))


H = math.pi / 2


def a_shot(t):                    # 기본 공격: 오른팔을 앞으로 뻗어 쏘고 반동
    arms_down(); relax_hands()
    k = pk(t, .0, .25) * (1 - ss(max(0, (t - .55) / .45)))
    set_arm("r", k, H, -.12 - .22 * pk(t, .25, .4), .1)
    rot("spine_03", "Z", -.18 * k); rot("spine_02", "Z", -.1 * k); rot("Head", "Z", .15 * k)
    rot("spine_03", "X", -.06 * pk(t, .2, .3))


def a_wave(t):                    # 파동: 두 팔을 모아 앞으로 밀어냄
    arms_down(); relax_hands()
    pull = pk(t, .0, .3); push = pk(t, .3, .5)
    for sfx in "lr":
        set_arm(sfx, max(pull, push), H * .85, -.15, 1.5 * pull * (1 - push) + .1)
    rot("spine_02", "X", -.12 * pull + .3 * push); rot("spine_03", "X", .08 * push); rot("Head", "X", .05 * pull)


def a_trap(t):                    # 잔상: 한 손을 번쩍 들었다 바닥을 짚음
    arms_down(); relax_hands()
    up = pk(t, .0, .35); dn = pk(t, .35, .6)
    set_arm("r", max(up, dn), H * .8, -2.5 * up * (1 - dn) + .1 * dn, .3)
    rot("spine_01", "X", .55 * dn); rot("spine_02", "X", .35 * dn); rot("Head", "X", .25 * dn)


def a_guard(t):                   # 반격막: 두 팔을 가슴 앞에 엇갈려 막음
    arms_down(); relax_hands()
    k = ss(min(1, t / .2)) * (1 - ss(max(0, (t - .72) / .28)))
    for sfx in "lr":
        set_arm(sfx, k, H * .62, -.55, 2.1)
    rot("spine_02", "X", .12 * k); rot("Head", "X", .1 * k)


def a_hurt(t):                    # 맞기: 윗몸이 뒤로 꺾였다 돌아옴
    arms_down(); relax_hands()
    k = pk(t, .0, .25)
    rot("spine_01", "X", -.2 * k); rot("spine_02", "X", -.16 * k); rot("spine_03", "X", -.14 * k); rot("Head", "X", -.22 * k)
    for sfx, sg in SIDES:
        rot("upperarm_" + sfx, "Y", -sg * .25 * k)


def a_drink(t):                   # 물약: 병을 든 오른손을 입으로, 고개를 살짝 젖힘
    arms_down(); relax_hands()
    k = ss(min(1, t / .3)) * (1 - ss(max(0, (t - .72) / .28)))
    set_arm("r", k, H * .45, -.7, 2.45)
    rot("Head", "X", -.28 * k)


def a_sweep(t):                   # 휩쓸기: 팔을 벌리고 한 바퀴 돎
    arms_down(); relax_hands()
    k = ss(min(1, t / .15)) * (1 - ss(max(0, (t - .88) / .12)))
    for sfx, sg in SIDES:
        rot("upperarm_" + sfx, "Y", -sg * ARM_DROP * k * 1.0); rot("lowerarm_" + sfx, "X", -.15 * k)
    rot("pelvis", "Z", 2 * math.pi * ss(min(1, max(0, (t - .08) / .8))))
    rot("spine_02", "X", -.2 * k)
    move("pelvis", (0, 0, -.1 * pk(t, .0, .3)))
    for sfx in "lr":
        rot("thigh_" + sfx, "X", -.5 * pk(t, .0, .3)); rot("calf_" + sfx, "X", .8 * pk(t, .0, .3))


def a_roll(t):                    # 구르기: 몸을 둥글게 말아 앞으로 한 바퀴
    arms_down()
    tuck = ss(min(1, t / .25)) * (1 - ss(max(0, (t - .8) / .2)))
    rot("pelvis", "X", FWD * 2 * math.pi * ss(min(1, max(0, (t - .05) / .85))))
    for sfx, sg in SIDES:
        rot("thigh_" + sfx, "X", FWD * 1.6 * tuck); rot("calf_" + sfx, "X", 2.0 * tuck)
        rot("upperarm_" + sfx, "X", FWD * .9 * tuck); rot("lowerarm_" + sfx, "X", -1.6 * tuck)
    rot("spine_02", "X", FWD * .5 * tuck)
    move("pelvis", (0, 0, -.35 * tuck))


def a_down(t):                    # 쓰러짐: 뒤로 무너져 눕는다(마지막 자세 유지)
    arms_down()
    k = ss(min(1, t / .8))
    rot("pelvis", "X", -1.5 * k)                                         # 뒤로 눕힘(위쪽을 +X 로 돌리면 앞으로 숙여지므로 음수)
    move("pelvis", (0, .0, -.78 * k))
    for sfx, sg in SIDES:
        rot("thigh_" + sfx, "X", -.15 * k + sg * .0); rot("calf_" + sfx, "X", .5 * k)
        rot("upperarm_" + sfx, "Y", -sg * .5 * k); rot("lowerarm_" + sfx, "X", .2 * k)
    rot("Head", "X", .2 * k)


ACTS = [make_action("idle", idle, 48), make_action("walk", lambda ph: gait(ph, .5, .45, .9, .0, .03), 24),
        make_action("run", lambda ph: gait(ph, .85, .8, 1.5, -.18, .05), 18),
        make_action("shot", a_shot, 12, UPPER, False), make_action("wave", a_wave, 18, UPPER, False), make_action("trap", a_trap, 18, UPPER, False),
        make_action("guard", a_guard, 18, UPPER, False), make_action("hurt", a_hurt, 9, UPPER, False), make_action("drink", a_drink, 30, UPPER, False),
        make_action("sweep", a_sweep, 16, None, False), make_action("roll", a_roll, 14, None, False), make_action("down", a_down, 24, None, False)]
ACT_ID = {a.name: i for i, a in enumerate(ACTS)}
clear_pose()
RIG.animation_data.action = ACTS[1]

if not args.no_glb:
    export_glb(os.path.join(OUT, "runner.glb"), [RIG] + OBJS, anim=True, extras=True)
    # 내보내기는 모든 동작에 모든 뼈를 싣는다 → 윗몸 동작에서는 아랫몸 뼈 채널을 뺀다(안 빼면 걷는 다리를 덮어 버린다)
    import json, struct
    gp = os.path.join(OUT, "runner.glb"); raw = open(gp, "rb").read()
    jl = struct.unpack("<I", raw[12:16])[0]; js = json.loads(raw[20:20 + jl]); rest = raw[20 + jl:]
    keep = set(UPPER); upper_only = {a.name for a in ACTS if a.name in ("shot", "wave", "trap", "guard", "hurt", "drink")}
    for an in js["animations"]:
        if an["name"] in upper_only:
            an["channels"] = [c for c in an["channels"] if js["nodes"][c["target"]["node"]]["name"] in keep]
    jb = json.dumps(js, separators=(",", ":")).encode(); jb += b" " * (-len(jb) % 4)
    open(gp, "wb").write(raw[:8] + struct.pack("<I", 12 + 8 + len(jb) + len(rest)) + struct.pack("<I", len(jb)) + b"JSON" + jb + rest)

views = [v for v in args.views.split(",") if v]
if views:
    STU = args.studio
    if args.quick:
        sc.render.engine = "BLENDER_WORKBENCH"
        sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "MATERIAL"
        sc.render.resolution_x, sc.render.resolution_y = args.w, args.h
        sc.view_settings.view_transform = "Standard"
        sc.world = bpy.data.worlds.new("w"); sc.world.color = (.96, .96, .98) if STU else (.05, .05, .1)
    else:
        if STU:
            sky_world(sc, zenith=(0.96, 0.96, 0.98), horizon=(0.96, 0.96, 0.98), strength=0.55)
        else:
            sky_world(sc, zenith=(0.01, 0.012, 0.05), horizon=(0.10, 0.10, 0.28), strength=1.0)
        setup_cycles(sc, args.w, args.h, args.samples)

        def area(name, loc, col, e, size=1.2):
            ld = bpy.data.lights.new(name, "AREA"); ld.energy = e; ld.color = col; ld.size = size
            lo = bpy.data.objects.new(name, ld); lo.location = loc; sc.collection.objects.link(lo)
            lo.rotation_euler = (Vector((0, 0, .9)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        if STU:
            area("key", (1.5, -3.5, 2.6), (1, 1, 1), 380, 3.0); area("fill", (-2.5, -2.0, 1.5), (1, .95, 1), 150, 3.0); area("back", (0, 3.0, 2.5), (1, 1, 1), 150, 3.0)
        else:
            area("rim_c", (2.6, 2.0, 2.2), (0.1, 0.9, 1.0), 260); area("rim_m", (-2.6, 1.8, 2.0), (1.0, 0.2, 0.9), 260)
            area("key", (0.6, -3.0, 2.0), (0.8, 0.8, 1.0), 160, 2.0)
    CAM = {"front": ((0, -4.5, 0.95), (0, 0, 0.86), 85), "side": ((4.5, 0, 0.95), (0, 0, 0.86), 85), "back": ((0, 4.5, 0.95), (0, 0, 0.86), 85),
           "head": ((0.35, -1.5, 1.66), (0, 0, 1.58), 85)}
    RIG.animation_data.action = ACTS[ACT_ID.get(os.environ.get("NV_ACT", "idle"), 0)]
    FR = [int(x) for x in os.environ.get("NV_FRAME", "1").split(",")]        # 쉼표로 여러 프레임을 한 번에
    for fr in FR:
        sc.frame_set(fr)
        for v in views:
            cam = camera("cam_" + v, CAM[v][0], CAM[v][1], CAM[v][2]); sc.camera = cam
            tag = f"_{os.environ['NV_ACT']}_{fr}" if "NV_ACT" in os.environ else ""
            sc.render.filepath = os.path.join(OUT, f"render_runner_stock_{'s_' if STU else ''}{v}{tag}.png")
            bpy.ops.render.render(write_still=True)
            print("render", v, fr, flush=True)
