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
from mathutils import Vector, Matrix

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


def make_action(name, fn, n=24):
    act = bpy.data.actions.new(name); act.use_fake_user = True
    RIG.animation_data.action = act
    for f in range(n + 1):
        clear_pose(); fn(2 * math.pi * (f % n) / n)
        keyall(f + 1)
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


ACTS = [make_action("idle", idle, 48), make_action("walk", lambda ph: gait(ph, .5, .45, .9, .0, .03), 24),
        make_action("run", lambda ph: gait(ph, .85, .8, 1.5, -.18, .05), 18)]
clear_pose()
RIG.animation_data.action = ACTS[1]

if not args.no_glb:
    export_glb(os.path.join(OUT, "runner.glb"), [RIG] + OBJS, anim=True, extras=True)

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
    RIG.animation_data.action = ACTS[int(os.environ.get("NV_ACT", 0))]; sc.frame_set(int(os.environ.get("NV_FRAME", 1)))
    for v in views:
        cam = camera("cam_" + v, CAM[v][0], CAM[v][1], CAM[v][2]); sc.camera = cam
        sc.render.filepath = os.path.join(OUT, f"render_runner_stock_{'s_' if STU else ''}{v}.png")
        bpy.ops.render.render(write_still=True)
        print("render", v, flush=True)
