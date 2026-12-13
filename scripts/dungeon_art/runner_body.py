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


def make_body(skin_mat):
    _enable_mpfb()
    bm, rig = _create(0.1)
    k = HEIGHT / bm.dimensions.z          # 키를 맞추려고 한 번 더 만든다(몸 크기를 나중에 키우면 리그 계산이 어긋난다)
    for o in (bm, rig):
        bpy.data.objects.remove(o)
    bm, rig = _create(0.1 * k)
    bm.name = "slot_base_body"; rig.name = "RunnerRig"
    _lift_to_ground(bm, rig)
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
    n_lv = 16
    levels = []
    for k in range(1, n_lv):
        t = k / n_lv                                              # 0=턱 아래, 1=정수리
        f = (.46 + .54 * (t / .55) ** .75) if t < .55 else math.sqrt(max(0.0, 1 - ((t - .55) / .45) ** 2))   # 턱은 좁게, 윗머리는 둥글게
        g = .8 + .2 * f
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
