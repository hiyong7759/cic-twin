"""러너의 기본 몸: MPFB 2(MakeHuman, 몸 메시는 CC0)로 여자 몸을 만들어 각진 저폴리로 줄이고 game_engine 리그를 붙인다.

왜: 상자·통을 코드로 쌓은 러너는 사람 몸 같지 않다는 지적을 받았다(사용자 2026-12-13 "너무 못 그렸다 / 이 방식은 안 될 것 같다").
    그래서 사람 몸 비율이 이미 맞는 기본 몸 위에 옷·기계 파츠를 올린다(build_runner.py).
    몸은 면이 보이는 각진 저폴리로 줄인다(캐릭터 시트 그림체). 뼈대는 MPFB 의 game_engine 리그를 그대로 쓴다.
사용: make_body() → (몸 오브젝트, 리그 오브젝트). MPFB 2 확장(extensions.blender.org, 2.0.18)이 Blender 에 설치되어 있어야 한다.
"""
import bpy, bmesh, math
from mathutils import Matrix, Vector

HEIGHT = 1.72          # 키(m). 시트의 인물은 8등신쯤으로 긴 다리 — 키는 사용자 지시(2026-12-13 "키 약 1.72 m")
TRIS_RATIO = 0.45      # 줄이는 비율(glb 무게용). 매끄럽게 보이게 하라는 지시(사용자 2026-12-13 "몸부터 전부 매끄럽게")라 각지게 줄이지 않고 부드러운 면으로 둔다
MACRO = {"gender": 0.0, "age": 0.42, "muscle": 0.15, "weight": 0.32, "proportions": 1.0, "height": 0.5,
         "cupsize": 0.3, "firmness": 0.5, "race": {"asian": 0.33, "caucasian": 0.33, "african": 0.33}}
# 시트의 인물은 가늘고 다리가 길다: 몸무게·근육을 낮게, 비율은 이상형(1.0)으로 둔다. 숫자는 눈으로 맞춘 값(근거 없음).


def _enable_mpfb():
    bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")


def _delete_group_verts(ob, names):
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    for n in names:
        ob.vertex_groups.active_index = ob.vertex_groups[n].index
        bpy.ops.object.vertex_group_select()
    bpy.ops.mesh.delete(type="VERT")
    bpy.ops.object.mode_set(mode="OBJECT")


def _create(scale):
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    # feet_on_ground 를 켜면 몸만 올라가고 뼈대는 제자리라 어긋난다 — 끄고 아래에서 몸·뼈를 같이 올린다
    bm = HumanService.create_human(mask_helpers=False, detailed_helpers=False, extra_vertex_groups=False,
                                   feet_on_ground=False, scale=scale, macro_detail_dict=MACRO)
    rig = HumanService.add_builtin_rig(bm, "game_engine", import_weights=True)
    _delete_group_verts(bm, ("HelperGeometry", "JointCubes"))
    bpy.context.view_layer.objects.active = bm
    bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    return bm, rig


def _lift_to_ground(bm, rig):
    z0 = min(v.co.z for v in bm.data.vertices)
    bm.data.transform(Matrix.Translation((0, 0, -z0)))
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for eb in rig.data.edit_bones:
        eb.head.z -= z0; eb.tail.z -= z0
    bpy.ops.object.mode_set(mode="OBJECT")


LEG_K = 1.32           # 다리 늘림 배수(시트: 다리가 키의 55% 안팎으로 아주 길다. 눈으로 맞춘 값)
ARM_K = 1.12           # 팔 늘림 배수(시트의 팔은 손끝이 허벅지 가운데까지 내려온다)
LEG_SLIM = .86         # 다리 굵기 배수(시트의 다리는 가늘다)
ARM_BONES = ("upperarm", "lowerarm", "hand", "index", "middle", "ring", "pinky", "thumb")


def _is_arm(name):
    return name[:-2] in ARM_BONES or name.split("_")[0] in ARM_BONES


def _proportion(bm, rig):
    """시트 비율에 맞춰 다리를 늘리고 가늘게, 팔을 길게 한 뒤 키를 1.72 m 로 되돌린다. 몸과 뼈대를 같은 식으로 옮긴다.
    왜: 기본 몸은 다리가 키의 46% 라 시트(55%)보다 짧고 굵었다(사용자 2026-12-13 "다리 비율이랑 머리카락 다 맞추고, 그냥 시안 이미지랑 똑같이")."""
    zc = rig.data.bones["thigh_l"].head_local.z - .07      # 사타구니 높이
    S = {sf: Vector(rig.data.bones["upperarm_" + sf].head_local) for sf in "lr"}
    cx = {sf: rig.data.bones["thigh_" + sf].head_local.x for sf in "lr"}
    cyl = rig.data.bones["thigh_l"].head_local.y

    def warp_z(z):
        return z * LEG_K if z < zc else z + (LEG_K - 1) * zc

    def pt(p, arm_w=0.0, is_bone_arm=False, sf="l"):
        p = Vector(p)
        k = 1 + (ARM_K - 1) * (1.0 if is_bone_arm else arm_w)
        if arm_w > 0 or is_bone_arm:
            p = S[sf] + (p - S[sf]) * k if (p - S[sf]).length > 1e-9 else p
        z = warp_z(p.z)
        if p.z < zc + .08 and not (arm_w > 0 or is_bone_arm):         # 다리 가늘게(사타구니 위로는 서서히 원래 굵기)
            t = 1.0 if p.z < zc else 1 - (p.z - zc) / .08
            f = 1 - (1 - LEG_SLIM) * t
            c = cx["l"] if p.x > 0 else cx["r"]
            p = Vector((c + (p.x - c) * f, cyl + (p.y - cyl) * f, p.z))
        return Vector((p.x, p.y, z))

    gn = {g.index: g.name for g in bm.vertex_groups}
    for v in bm.data.vertices:
        w = sum(g.weight for g in v.groups if _is_arm(gn[g.group]))
        sf = "l" if v.co.x > 0 else "r"
        v.co = pt(v.co, min(1.0, w), False, sf)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for eb in rig.data.edit_bones:
        ia = _is_arm(eb.name); sf = eb.name[-1] if eb.name[-2:] in ("_l", "_r") else "l"
        h, t = pt(eb.head, 0, ia, sf), pt(eb.tail, 0, ia, sf)
        eb.head, eb.tail = h, t
    bpy.ops.object.mode_set(mode="OBJECT")
    zmax = max(v.co.z for v in bm.data.vertices)
    k = HEIGHT / zmax
    bm.data.transform(Matrix.Scale(k, 4))
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for eb in rig.data.edit_bones:
        eb.head *= k; eb.tail *= k
    bpy.ops.object.mode_set(mode="OBJECT")


def make_body(skin_mat):
    _enable_mpfb()
    bm, rig = _create(0.1)
    k = HEIGHT / bm.dimensions.z          # 키를 맞추려고 한 번 더 만든다(몸 크기를 나중에 키우면 리그 계산이 어긋난다)
    for o in (bm, rig):
        bpy.data.objects.remove(o)
    bm, rig = _create(0.1 * k)
    bm.name = "slot_base_body"; rig.name = "RunnerRig"
    _lift_to_ground(bm, rig)
    _proportion(bm, rig)
    _replace_head(bm, rig)
    bpy.context.view_layer.objects.active = bm      # 뼈 편집 뒤에는 활성 오브젝트가 뼈대라 모디파이어 이동이 끝나지 않는다
    m = bm.modifiers.new("dec", "DECIMATE"); m.ratio = TRIS_RATIO
    for _ in range(4):
        if bm.modifiers[0] == m:
            break
        bpy.ops.object.modifier_move_up(modifier="dec")
    bpy.ops.object.modifier_apply(modifier="dec")
    bm.data.materials.clear(); bm.data.materials.append(skin_mat)
    for p in bm.data.polygons:
        p.use_smooth = True
    for g in [g for g in bm.vertex_groups if g.name not in rig.data.bones]:
        bm.vertex_groups.remove(g)
    return bm, rig


HEAD = {}


def head_ring(z, grow=0.0):
    """매끈한 머리의 높이 z 에서의 단면: (가운데 x=0 기준 반너비, 가운데 y, 앞뒤 반길이). 머리카락이 머리를 따라 감싸게 build_runner 가 쓴다."""
    h = HEAD
    t = max(0.0, min(1.0, (z - h["zc"]) / (h["H"] + grow)))
    f = (.46 + .54 * (t / .55) ** .75) if t < .55 else math.sqrt(max(0.0, 1 - ((t - .55) / .45) ** 2))
    g = (.8 + .2 * f) if t < .55 else f ** .9          # 윗머리는 앞뒤도 같이 좁아져야 둥근 정수리가 된다
    return (h["W"] + grow) * f, h["cy"] + (1 - g) * h["Dh"] * .35, (h["Dh"] + grow) * g


def _replace_head(bm_ob, rig):
    """MPFB 머리(눈·코·입·귀 달림)를 버리고 눈코입 없는 매끈한 머리로 바꾼다(사용자 2026-12-13 "어색한 눈코입 싹다 빼" / 시트: 얼굴 없는 매끈한 얼굴).
    턱 바로 아래에서 몸을 자르고, 원래 머리의 너비·깊이를 높이마다 재서(귀·코는 빼고) 매끈한 타원 고리를 쌓아 목 단면에 잇는다."""
    b = bmesh.new(); b.from_mesh(bm_ob.data)
    lay = b.verts.layers.deform.verify()
    gi = {g.name: g.index for g in bm_ob.vertex_groups}
    neck = rig.data.bones["neck_01"].head_local.z
    zt = max(v.co.z for v in b.verts)
    zc = zt - .215                                   # 턱 바로 아래(눈으로 맞춘 값)
    hv = [v.co.copy() for v in b.verts if v.co.z > zc - .03]

    q = [c for c in hv if abs(c.z - (zt - .105)) < .02]          # 눈높이 단면으로 머리 중심·너비·깊이를 잰다
    xs_ = sorted(abs(c.x) for c in q); ys_ = sorted(c.y for c in q)
    W = xs_[int(len(xs_) * .8)] * 0.97                           # 귀를 빼고 잰 머리 반너비
    yb = ys_[int(len(ys_) * .97)]; yf = ys_[int(len(ys_) * .1)]   # 코끝이 아닌 얼굴 면
    cy = (yb + yf) / 2; Dh = (yb - yf) / 2
    W = max(W * 1.22, .074); Dh = W * 1.2        # 머리 반너비 7.4 cm 이상, 깊이는 너비의 1.2배(일반 머리 비율, 눈으로 맞춘 값)
    H = zt - zc
    HEAD.update(zc=zc, H=H, W=W, Dh=Dh, cy=cy, zt=zt)
    n_lv = 16
    levels = []
    for k in range(1, n_lv):
        t = k / n_lv                                              # 0=턱 아래, 1=정수리
        f = (.46 + .54 * (t / .55) ** .75) if t < .55 else math.sqrt(max(0.0, 1 - ((t - .55) / .45) ** 2))   # 턱은 좁게, 윗머리는 둥글게
        g = (.8 + .2 * f) if t < .55 else f ** .9
        levels.append((zc + H * t, W * f, cy + (1 - g) * Dh * .35, Dh * g))
    # 자르기
    bmesh.ops.bisect_plane(b, geom=list(b.verts) + list(b.edges) + list(b.faces), plane_co=Vector((0, 0, zc)), plane_no=Vector((0, 0, 1)))
    up = [v for v in b.verts if v.co.z > zc + 1e-5]
    bmesh.ops.delete(b, geom=up, context="VERTS")
    loop = [v for v in b.verts if abs(v.co.z - zc) < 1e-5 and any(len(e.link_faces) == 1 for e in v.link_edges)]
    cn = sum((v.co for v in loop), Vector()) / len(loop)
    loop.sort(key=lambda v: math.atan2(v.co.y - cn.y, v.co.x - cn.x))
    N = len(loop)
    ang = [math.atan2(v.co.y - cn.y, v.co.x - cn.x) for v in loop]
    prev = loop
    wh, wn = gi["head"], gi["neck_01"]
    for k, (z, wx, cyk, ry) in enumerate(levels):
        ring = []
        for a_ in ang:
            v = b.verts.new(Vector((wx * math.cos(a_), cyk + ry * math.sin(a_), z)))
            wn_ = max(0.0, 1 - k / 2.0)
            v[lay][wh] = 1.0 - wn_
            if wn_ > 0: v[lay][wn] = wn_
            ring.append(v)
        for i in range(N):
            j = (i + 1) % N
            b.faces.new([prev[i], prev[j], ring[j], ring[i]])
        prev = ring
    pole = b.verts.new(Vector((0, cy, zt))); pole[lay][wh] = 1.0
    for i in range(N):
        b.faces.new([prev[i], prev[(i + 1) % N], pole])
    b.normal_update()
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(bm_ob.data); b.free()
