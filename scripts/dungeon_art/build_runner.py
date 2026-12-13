"""러너(몸을 개조한 해결사)를 Blender 에서 직접 모델링한다 → runner.glb(여)·runner_m.glb(남) + 렌더.

왜: 던전 게임의 플레이어 캐릭터 시안. 사용자가 준 캐릭터 시트(2026-12-13 "케릭터 이걸로 최대한 비슷하게 만들어")를 따른다:
    얼굴 없는 매끈한 얼굴 + 눈을 덮는 짧은 단발(끝은 마젠타), 검은 크롭 재킷·높은 깃, 드러난 허리, 검은 반바지·벨트·허벅지 끈,
    긴 맨다리 + 두꺼운 굽 부츠(시안 밑창), 한쪽 팔은 은회색 사이버 팔(시안 줄), 한쪽 다리 아랫부분은 사이버 다리, 귀의 시안 장치.
    남자 버전은 같은 시트의 오른쪽 인물(짧은 소매 재킷·넉넉한 카고바지).
    장비는 모두 몸에 박는 개조 부품이라(GER-01) 팔·피부·골격·신경 칸의 부품을 따로 갈아 끼울 수 있는 조각으로 만든다.
    MPFB 2 는 이 서버에서 확장 저장소 접속이 막혀 설치하지 못해 직접 모델링했다. 각진 저폴리(면이 보이는 모양)로 시트의 그림체를 따른다.
이름 규칙: 조각 이름 = slot_<칸>_<변형>. 같은 이름이 glb extras(nv_slot, nv_variant)에도 있다.
뼈대: 단순 인체 리그(root/hips/spine/chest/neck/head, 팔·다리), 동작 idle · walk · run. 캐릭터는 Blender -Y 쪽을 본다(glb 에서 +Z). 왼쪽 = +X.
"""
import sys, os, math, argparse, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nv_common import *
from mathutils import Vector, Euler

ap = argparse.ArgumentParser()
ap.add_argument("--gender", default="f", choices=["f", "m"])
ap.add_argument("--views", default="ref_front,ref_side,ref_back,aug_front,aug_side,aug_back")
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--w", type=int, default=720)
ap.add_argument("--h", type=int, default=1000)
ap.add_argument("--no-glb", action="store_true")
ap.add_argument("--studio", action="store_true", help="흰 배경 스튜디오 렌더(캐릭터 시트와 눈으로 비교하기 쉽게)")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
FEM = args.gender == "f"
WD = 1.0 if FEM else 1.18          # 몸 너비 배수(남자는 어깨·골반이 넓다)

sc = reset_scene()
M = {}
M["skin"] = make_mat("skin", base=(0.56, 0.42, 0.5), rough=0.75)               # 시트의 연한 분홍 보라 피부
M["cloth"] = make_mat("cloth", base=(0.022, 0.022, 0.032), rough=0.75)          # 검은 옷
M["cloth2"] = make_mat("cloth2", base=(0.06, 0.06, 0.085), rough=0.7, double=True)           # 짙은 회보라 옷
M["gray"] = make_mat("gray", base=(0.50, 0.55, 0.64), rough=0.32, metal=0.7)    # 은회색 기계
M["dgray"] = make_mat("dgray", base=(0.14, 0.15, 0.19), rough=0.4, metal=0.6)   # 짙은 기계
M["hair"] = make_mat("hair", base=(0.02, 0.016, 0.035), rough=0.6)
M["cyan"] = make_mat("cyan", base=(0, 0, 0), emit=CYA, emit_strength=1.0)       # 사이버 부품의 시안 줄
M["mag"] = make_mat("mag", base=(0, 0, 0), emit=MAG, emit_strength=1.0)         # 머리끝 마젠타
M["chip_gem"] = make_mat("chip_gem", base=(0, 0, 0), emit=CYA, emit_strength=1.0)   # 속성 칩 구멍(색을 바꿔 쓴다, GER-13)

# ───────── 뼈대(키 약 1.72 m, 여자 기준) ─────────
BONES = [
    ("root", None, (0, 0, 0), (0, 0, .15)),
    ("hips", "root", (0, 0, .93), (0, 0, 1.01)),
    ("spine", "hips", (0, 0, 1.01), (0, 0, 1.19)),
    ("chest", "spine", (0, 0, 1.19), (0, 0, 1.38)),
    ("neck", "chest", (0, 0, 1.38), (0, 0, 1.48)),
    ("head", "neck", (0, 0, 1.48), (0, 0, 1.72)),
]
SH = .152 * WD
for sfx, s in (("L", 1), ("R", -1)):
    BONES += [
        ("clavicle_" + sfx, "chest", (s * .05, 0, 1.33), (s * SH, 0, 1.34)),
        ("upper_arm_" + sfx, "clavicle_" + sfx, (s * SH, 0, 1.34), (s * (SH + .04), 0, 1.08)),
        ("forearm_" + sfx, "upper_arm_" + sfx, (s * (SH + .04), 0, 1.08), (s * (SH + .07), -.02, .83)),
        ("hand_" + sfx, "forearm_" + sfx, (s * (SH + .07), -.02, .83), (s * (SH + .08), -.03, .70)),
        ("thigh_" + sfx, "hips", (s * .09 * WD, 0, .93), (s * .092 * WD, 0, .50)),
        ("shin_" + sfx, "thigh_" + sfx, (s * .092 * WD, 0, .50), (s * .088 * WD, .01, .10)),
        ("foot_" + sfx, "shin_" + sfx, (s * .088 * WD, .01, .10), (s * .088 * WD, -.14, .04)),
    ]


def build_armature():
    arm = bpy.data.armatures.new("RunnerRig")
    ob = bpy.data.objects.new("RunnerRig", arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.edit_bones
    for name, parent, h, t in BONES:
        b = eb.new(name); b.head = h; b.tail = t
        if parent:
            b.parent = eb[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


RIG = build_armature()


class Part:
    """한 조각(= glb 메시 노드 하나). 도형을 뼈에 묶어(rigid) 쌓는다. 각진 저폴리라 면을 매끈하게 하지 않는다."""

    def __init__(self, slot, variant):
        self.slot, self.variant = slot, variant
        self.name = f"slot_{slot}_{variant}"
        self.bm = bmesh.new()
        self.groups = {}
        self.mats = []

    def _mi(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def _absorb(self, tmp, bone, mat):
        me = bpy.data.meshes.new("tmp"); tmp.to_mesh(me); tmp.free()
        n0, f0 = len(self.bm.verts), len(self.bm.faces)
        self.bm.from_mesh(me); bpy.data.meshes.remove(me)
        self.bm.verts.ensure_lookup_table(); self.bm.faces.ensure_lookup_table()
        mi = self._mi(mat)
        for f in self.bm.faces[f0:]:
            f.material_index = mi; f.smooth = False
        self.groups.setdefault(bone, []).extend(range(n0, len(self.bm.verts)))

    def box(self, bone, mat, c, size, rot=(0, 0, 0), bevel=0.004):
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1.0)
        for v in t.verts:
            v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
        if bevel:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=min(bevel, min(size) * .35), offset_type="OFFSET", segments=1, affect="EDGES")
        bmesh.ops.transform(t, matrix=Euler(rot, "XYZ").to_matrix().to_4x4(), verts=t.verts)
        bmesh.ops.translate(t, vec=c, verts=t.verts)
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self._absorb(t, bone, mat)

    def sphere(self, bone, mat, c, r, segs=8):
        t = bmesh.new()
        bmesh.ops.create_uvsphere(t, u_segments=segs, v_segments=max(4, segs // 2 + 1), radius=1.0)
        for v in t.verts:
            v.co.x *= r[0]; v.co.y *= r[1]; v.co.z *= r[2]
        bmesh.ops.translate(t, vec=c, verts=t.verts)
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self._absorb(t, bone, mat)

    def tube(self, bone, mat, rings, sides=8, caps=(True, True), arc=None):
        """rings = [(x, y, z, rx, ry), ...] 위에서 아래로. 단면은 세계 XY 의 타원. arc=(시작각, 끝각) 이면 앞이 열린 반쪽 통(재킷)."""
        t = bmesh.new()
        if arc:
            ang = [arc[0] + (arc[1] - arc[0]) * k / sides for k in range(sides + 1)]
            rv = [[t.verts.new((x + rx * math.cos(a), y + ry * math.sin(a), z)) for a in ang] for (x, y, z, rx, ry) in rings]
            for i in range(len(rv) - 1):
                for k in range(sides):
                    t.faces.new([rv[i][k], rv[i][k + 1], rv[i + 1][k + 1], rv[i + 1][k]])
        else:
            rv = [[t.verts.new((x + rx * math.cos(2 * math.pi * k / sides), y + ry * math.sin(2 * math.pi * k / sides), z)) for k in range(sides)]
                  for (x, y, z, rx, ry) in rings]
            for i in range(len(rv) - 1):
                for k in range(sides):
                    k2 = (k + 1) % sides
                    t.faces.new([rv[i][k], rv[i][k2], rv[i + 1][k2], rv[i + 1][k]])
            if caps[0]:
                t.faces.new(list(reversed(rv[0])))
            if caps[1]:
                t.faces.new(rv[-1])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self._absorb(t, bone, mat)

    def build(self):
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me); self.bm.free()
        for m in self.mats:
            me.materials.append(M[m])
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        for bone, idx in self.groups.items():
            ob.vertex_groups.new(name=bone).add(idx, 1.0, "REPLACE")
        ob.parent = RIG
        md = ob.modifiers.new("Armature", "ARMATURE"); md.object = RIG
        ob["nv_slot"] = self.slot; ob["nv_variant"] = self.variant
        return ob


PARTS = []
SIDES = (("L", 1), ("R", -1))


def add(p):
    PARTS.append(p)
    return p


# ───────── 육각 판(무릎·갑 판용): 앞(-Y)을 보는 육각 기둥 ─────────
def hexplate(p, bone, mat, c, r, thick, rot=(0, 0, 0), squash=1.0):
    t = bmesh.new()
    top = [t.verts.new((r * math.cos(math.pi / 6 + k * math.pi / 3), -thick / 2, r * squash * math.sin(math.pi / 6 + k * math.pi / 3))) for k in range(6)]
    bot = [t.verts.new((r * math.cos(math.pi / 6 + k * math.pi / 3), thick / 2, r * squash * math.sin(math.pi / 6 + k * math.pi / 3))) for k in range(6)]
    t.faces.new(top); t.faces.new(list(reversed(bot)))
    for k in range(6):
        k2 = (k + 1) % 6
        t.faces.new([top[k], bot[k], bot[k2], top[k2]])
    bmesh.ops.transform(t, matrix=Euler(rot, "XYZ").to_matrix().to_4x4(), verts=t.verts)
    bmesh.ops.translate(t, vec=c, verts=t.verts)
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    p._absorb(t, bone, mat)


Part.hexplate = hexplate
Wr = WD ** .5
OPEN = (-math.pi / 2 + .6, 3 * math.pi / 2 - .6)           # 앞이 열린 재킷의 단면 각도

# ───────── 몸 바탕(항상 보임): 머리 · 머리카락 · 목 · 맨몸 ─────────
# 시트(2026-12-13 두 번째 "파츠별로 나눈 것")처럼 옷·부츠는 아래에서 조각으로 따로 만든다. 눈 렌즈·가슴 갑옷은 요청으로 뺐다.
base = Part("base", "body")
base.sphere("head", "skin", (0, -.004, 1.62), (.074 * Wr, .082, .092), 12)
base.tube("head", "skin", [(0, -.014, 1.60, .068 * Wr, .066), (0, -.03, 1.57, .058 * Wr, .058), (0, -.042, 1.54, .038 * Wr, .042), (0, -.048, 1.518, .016, .022)], 10)
base.tube("neck", "skin", [(0, 0, 1.38, .04 * WD, .04 * WD), (0, .004, 1.44, .034 * WD, .034 * WD), (0, 0, 1.50, .033 * WD, .033 * WD)], 8)
for s in (1, -1):
    base.box("head", "skin", (s * .077, .004, 1.6), (.012, .028, .04), bevel=.004)                          # 귀
if FEM:
    base.sphere("head", "hair", (0, .012, 1.645), (.086, .097, .097), 12)
    base.tube("head", "hair", [(0, .03, 1.68, .08, .088), (0, .04, 1.6, .092, .098), (0, .046, 1.53, .088, .09)], 10, caps=(True, False))
    base.tube("head", "mag", [(0, .046, 1.53, .088, .09), (0, .046, 1.505, .08, .08)], 10, caps=(False, True))          # 머리끝 마젠타(아랫단)
    for s in (1, -1):
        base.tube("head", "hair", [(s * .082, -.012, 1.64, .024, .085), (s * .088, -.012, 1.58, .03, .095), (s * .085, -.016, 1.535, .026, .085)], 6, caps=(True, False))
        base.tube("head", "mag", [(s * .085, -.016, 1.535, .026, .085), (s * .08, -.02, 1.515, .02, .075)], 6, caps=(False, True))
    # 앞머리: 시트처럼 가지런히 눈 아래(코 높이)까지 덮는다(양쪽 눈 모두)
    base.box("head", "hair", (0, -.089, 1.625), (.17, .034, .115), (.1, 0, 0), bevel=.01)
    base.box("head", "hair", (.045, -.09, 1.57), (.075, .03, .03), (.1, 0, -.08), bevel=.008)
    base.box("head", "hair", (-.05, -.09, 1.575), (.06, .03, .024), (.1, 0, .1), bevel=.008)
else:
    base.sphere("head", "hair", (0, .012, 1.645), (.088, .098, .09), 10)
    base.box("head", "hair", (0, -.09, 1.655), (.17, .034, .09), (.15, 0, 0), bevel=.01)
    base.box("head", "hair", (.035, -.092, 1.6), (.1, .03, .07), (.2, 0, -.15), bevel=.01)
    for (x, y, z, rz) in ((-.07, -.06, 1.72, .3), (-.02, -.07, 1.745, .1), (.04, -.065, 1.735, -.15), (.085, -.03, 1.71, -.4), (-.09, 0, 1.70, .5), (0, .06, 1.74, 0), (.03, .03, 1.755, .2)):
        base.box("head", "hair", (x, y, z - .01), (.04, .04, .06), (-.3, 0, rz), bevel=.005)
    base.box("head", "hair", (0, .08, 1.59), (.18, .05, .12), bevel=.008)
# 맨몸: 윗몸·골반·허벅지
base.tube("chest", "skin", [(0, 0, 1.38, .1 * WD, .072 * WD), (0, 0, 1.3, .104 * WD, .076 * WD), (0, 0, 1.2, .09 * WD, .068 * WD)], 8, caps=(False, False))
base.tube("spine", "skin", [(0, 0, 1.2, .09 * WD, .068 * WD), (0, 0, 1.14, .08 * WD, .062 * WD), (0, 0, 1.09, .074 * WD, .058 * WD), (0, 0, 1.04, .086 * WD, .064 * WD), (0, 0, 1.0, .092 * WD, .068 * WD)], 8, caps=(False, False))
base.tube("hips", "skin", [(0, 0, 1.0, .092 * WD, .068 * WD), (0, 0, .95, .118 * WD, .082 * WD), (0, 0, .88, .12 * WD, .086 * WD)], 8, caps=(False, False))
base.box("spine", "skin", (0, -.062, 1.095), (.012, .008, .02), bevel=.002)                               # 배꼽
for sfx, s in SIDES:
    base.tube("thigh_" + sfx, "skin", [(s * .09 * WD, 0, .9, .056 * WD, .056 * WD), (s * .089 * WD, 0, .8, .05 * WD, .05 * WD), (s * .09 * WD, 0, .70, .047 * WD, .048 * WD), (s * .09 * WD, 0, .60, .042 * WD, .043 * WD), (s * .092 * WD, 0, .51, .037 * WD, .038 * WD)], 8)
    base.sphere("shin_" + sfx, "skin", (s * .092 * WD, 0, .50), (.038 * WD, .039 * WD, .039 * WD), 8)
add(base)


# ───────── 상의(조각): 여 = 목이 높은 민소매 크롭탑, 남 = 터틀넥 셔츠 ─────────
def part_top():
    p = Part("top", "crop" if FEM else "shirt")
    if FEM:
        p.tube("chest", "cloth", [(0, 0, 1.40, .106, .077), (0, -.004, 1.33, .112, .082), (0, -.006, 1.26, .104, .08), (0, 0, 1.2, .094, .072)], 8, caps=(False, False))
        for s in (1, -1):
            p.sphere("chest", "cloth", (s * .045, -.062, 1.30), (.042, .034, .042), 6)
            p.sphere("clavicle_" + ("L" if s > 0 else "R"), "cloth", (s * .075, 0, 1.385), (.03, .036, .024), 6)          # 어깨끈 자리
    else:
        p.tube("chest", "cloth", [(0, 0, 1.40, .152, .098), (0, 0, 1.27, .152, .104), (0, 0, 1.19, .142, .098)], 8, caps=(False, False))
        p.tube("spine", "cloth", [(0, 0, 1.19, .142, .098), (0, 0, 1.10, .13, .092), (0, 0, 1.01, .14, .096)], 8, caps=(False, False))
    p.tube("chest", "cloth", [(0, 0, 1.38, .066 * WD, .058 * WD), (0, 0, 1.42, .058 * WD, .052 * WD), (0, 0, 1.455, .058 * WD, .052 * WD)], 8, caps=(False, False))   # 목 깃
    return p


add(part_top())


# ───────── 하의(조각): 반바지 + 벨트 + 허벅지 끈(여) / 카고바지 + 벨트(남) ─────────
def part_bottom():
    p = Part("bottom", "shorts" if FEM else "pants")
    p.tube("hips", "dgray", [(0, 0, 1.052, .108 * WD, .08), (0, 0, 1.022, .108 * WD, .08)], 8, caps=(False, False))        # 벨트
    p.box("hips", "gray", (0, -.083 * WD, 1.037), (.058, .014, .04), bevel=.004); p.box("hips", "dgray", (0, -.09 * WD, 1.037), (.03, .01, .022), bevel=.002)
    if FEM:
        p.tube("hips", "cloth", [(0, 0, 1.02, .104, .078), (0, 0, .96, .12, .086), (0, 0, .89, .124, .09)], 8, caps=(False, False))
        for sfx, s in SIDES:
            x = s * .09
            p.tube("thigh_" + sfx, "cloth", [(x, 0, .94, .06, .06), (x, 0, .88, .059, .059), (x, 0, .84, .056, .056)], 8, caps=(False, True))
        p.box("hips", "gray", (-.13, -.04, .96), (.012, .09, .07), (0, 0, -.2), bevel=.003)                              # 오른쪽 엉덩이 옆 회색 끈
        p.box("hips", "cyan", (-.138, -.04, .96), (.006, .06, .012), (0, 0, -.2), bevel=0)
        for s in (1, -1):
            p.box("hips", "cloth2", (s * .05, .09, .93), (.06, .014, .06), bevel=.004)                                   # 뒷주머니
            p.box("hips", "cloth2", (s * .15, -.01, .985), (.03, .07, .075), bevel=.006)                                 # 옆 주머니
        p.tube("thigh_L", "cloth", [(.094, 0, .745, .054, .054), (.094, 0, .715, .054, .054)], 8, caps=(False, False))     # 왼쪽 허벅지 끈
        p.box("thigh_L", "gray", (.094, -.054, .73), (.032, .012, .032), bevel=.003)
    else:
        for sfx, s in SIDES:
            x = s * .09 * WD
            p.tube("thigh_" + sfx, "cloth", [(x, 0, .99, .112, .108), (x, 0, .85, .106, .104), (s * .092 * WD, 0, .66, .1, .1), (s * .092 * WD, 0, .52, .096, .096)], 8, caps=(False, False))
            p.tube("shin_" + sfx, "cloth", [(s * .092 * WD, 0, .52, .096, .096), (s * .09 * WD, .006, .38, .094, .094), (s * .09 * WD, .006, .26, .09, .09), (s * .088 * WD, .01, .15, .076, .078)], 8, caps=(False, False))
            p.box("thigh_" + sfx, "dgray", (s * .2 * WD, 0, .74), (.022, .1, .17), bevel=.004)
            p.box("shin_" + sfx, "dgray", (s * .09 * WD, -.1, .34), (.07, .02, .12), bevel=.004)
            p.box("shin_" + sfx, "cyan", (s * .09 * WD, -.092, .19), (.11, .006, .012), bevel=0)
            p.box("thigh_" + sfx, "dgray", (s * .12 * WD, -.108, .88), (.01, .02, .3), (0, 0, s * .08), bevel=.002)
    return p


add(part_bottom())


# ───────── 겉옷(조각): 앞이 열린 크롭 재킷 + 큰 부푼 소매 ─────────
def part_jacket():
    p = Part("jacket", "open")
    if FEM:
        p.tube("chest", "cloth2", [(0, 0, 1.40, .118, .088), (0, 0, 1.33, .124, .092), (0, 0, 1.26, .126, .094), (0, 0, 1.2, .118, .088)], 8, caps=(False, False), arc=OPEN)
        p.tube("chest", "dgray", [(0, 0, 1.205, .12, .09), (0, 0, 1.195, .12, .09)], 8, caps=(False, False), arc=OPEN)
        p.box("chest", "cyan", (.07, -.1, 1.31), (.03, .006, .008), bevel=0)                                           # 가슴 왼쪽의 작은 시안 표식
        p.box("chest", "cyan", (.07, -.1, 1.29), (.018, .006, .008), bevel=0)
    else:
        p.tube("chest", "cloth2", [(0, 0, 1.41, .172, .114), (0, 0, 1.3, .176, .118), (0, 0, 1.2, .17, .114), (0, 0, 1.1, .166, .11)], 8, caps=(False, False), arc=OPEN)
        p.tube("spine", "cloth2", [(0, 0, 1.1, .166, .11), (0, 0, 1.03, .162, .108)], 8, caps=(False, False), arc=OPEN)
        for s in (1, -1):
            p.box("chest", "gray", (s * .1, -.112, 1.2), (.07, .012, .3), (0, 0, s * .1), bevel=.004)                  # 앞 회색 판
        p.box("chest", "cyan", (-.08, -.12, 1.33), (.008, .006, .05), bevel=0)
    p.tube("chest", "cloth2", [(0, 0, 1.40, .082 * WD, .07 * WD), (0, 0, 1.44, .074 * WD, .066 * WD), (0, 0, 1.48, .082 * WD, .074 * WD)], 8, caps=(False, False))   # 서는 깃
    for sfx, s in SIDES:       # 부푼 소매(어깨는 드러난 오프숄더: 어깨 아래에서 시작)
        ua = "upper_arm_" + sfx
        x0, x1, x2 = s * SH, s * (SH + .02), s * (SH + .04)
        top = 1.285 if FEM else 1.37
        p.tube(ua, "cloth", [(x0 + s * .004, 0, top, .052 if FEM else .066, .052 if FEM else .064), (x1 + s * .004, 0, top - .06, .072 if FEM else .07, .072 if FEM else .068), (x1 + s * .012, 0, 1.15, .064 if FEM else .062, .064 if FEM else .06), (x2, 0, 1.105, .048, .048)], 8, caps=(False, False))
        p.tube(ua, "dgray", [(x2, 0, 1.108, .05, .05), (x2, 0, 1.085, .05, .05)], 8, caps=(False, False))                 # 소매 끝 단
    return p


add(part_jacket())


# ───────── 부츠(조각) ─────────
def part_boots():
    p = Part("boots", "platform")
    for sfx, s in SIDES:
        bx = s * .088 * WD
        p.tube("shin_" + sfx, "cloth", [(bx, .008, .30, .057, .061), (bx, .01, .24, .061, .067), (bx, .01, .16, .063, .07), (bx, .01, .105, .065, .072)], 8)
        p.tube("shin_" + sfx, "dgray", [(bx, .008, .305, .06, .064), (bx, .008, .285, .06, .064)], 8, caps=(False, False))
        for zz in (.25, .19):
            p.box("shin_" + sfx, "dgray", (bx, -.063, zz), (.07, .014, .028), bevel=.003)
            p.box("shin_" + sfx, "gray", (bx + s * .02, -.07, zz), (.018, .01, .022), bevel=.002)
        p.box("foot_" + sfx, "cloth", (bx, -.05, .075), (.106, .27, .09), bevel=.016)
        p.box("foot_" + sfx, "cloth2", (bx, -.075, .125), (.092, .14, .03), (.1, 0, 0), bevel=.008)
        p.box("foot_" + sfx, "cloth", (bx, .068, .052), (.098, .1, .075), bevel=.01)
        p.box("foot_" + sfx, "cloth2", (bx, -.05, .036), (.112, .29, .03), bevel=.006)
        p.box("foot_" + sfx, "cyan", (bx, -.05, .02), (.116, .294, .01), bevel=0)
        p.box("foot_" + sfx, "cyan", (bx, .105, .045), (.09, .008, .03), bevel=0)
    return p


add(part_boots())


# ───────── 팔 칸(소매는 겉옷이 맡는다) ─────────
def hand(p, hd, s, cyber):
    m = "dgray" if cyber else "cloth"
    x = s * (SH + .08)
    p.box(hd, m, (x, -.03, .795), (.064, .034, .075), bevel=.008)
    for k in range(4):
        xf = x + s * (-.024 + k * .016)
        L = (.034, .04, .038, .03)[k]
        p.box(hd, m, (xf, -.034, .742 - L / 2 + .02), (.013, .02, L), (.05 * (k - 1.5), 0, 0), bevel=.003)
        p.box(hd, m, (xf, -.04, .71 - L * .5 + .02), (.012, .018, L * .8), (.25, 0, 0), bevel=.003)
    p.box(hd, m, (x - s * .04, -.055, .8), (.016, .028, .04), (.5, 0, s * .2), bevel=.003)
    p.box(hd, m, (x - s * .05, -.075, .775), (.014, .022, .032), (.9, 0, s * .2), bevel=.003)


def arm_stock(sfx, s):
    p = Part("arm_" + sfx, "stock")
    ua, fa, hd = "upper_arm_" + sfx, "forearm_" + sfx, "hand_" + sfx
    x0, x1, x2 = s * SH, s * (SH + .02), s * (SH + .04)
    p.sphere(ua, "skin", (x0, 0, 1.345), (.04, .04, .04), 8)
    p.tube(ua, "skin", [(x0, 0, 1.34, .037, .037), (x0 + s * .01, 0, 1.27, .035, .035), (x1, 0, 1.19, .033, .033), (x2, 0, 1.08, .03, .03)], 8)
    p.sphere(fa, "skin", (x2, 0, 1.08), (.032, .032, .032), 6)
    p.tube(fa, "skin", [(x2, 0, 1.08, .03, .03), (s * (SH + .055), -.012, .98, .029, .029), (s * (SH + .068), -.02, .9, .026, .026)], 8)
    p.tube(fa, "cloth", [(s * (SH + .064), -.018, .94, .034, .034), (s * (SH + .072), -.022, .83, .037, .035)], 8)
    p.tube(fa, "dgray", [(s * (SH + .066), -.02, .915, .04, .038), (s * (SH + .068), -.02, .89, .04, .038)], 8, caps=(False, False))
    p.box(fa, "gray", (s * (SH + .068), -.058, .903), (.022, .012, .02), bevel=.002)
    hand(p, hd, s, False)
    return p


def arm_cyber(sfx, s, blade=False):
    p = Part("arm_" + sfx, "blade" if blade else "cyber")
    ua, fa, hd = "upper_arm_" + sfx, "forearm_" + sfx, "hand_" + sfx
    x0, x1, x2 = s * SH, s * (SH + .02), s * (SH + .04)
    p.sphere(ua, "dgray", (x0, 0, 1.345), (.044, .044, .044), 8)
    p.tube(ua, "gray", [(x0, 0, 1.33, .04, .04), (x0 + s * .01, 0, 1.25, .038, .038), (x1, 0, 1.17, .036, .036), (x2, 0, 1.08, .032, .032)], 8)
    for zz in (1.27, 1.2, 1.14):
        p.tube(ua, "dgray", [(x1 - s * .005, 0, zz, .043, .043), (x1 - s * .005, 0, zz - .012, .043, .043)], 8, caps=(False, False))
    p.box(ua, "dgray", (x1 + s * .033, -.012, 1.17), (.02, .05, .12), (0, 0, s * .1), bevel=.004)
    p.box(ua, "cyan", (x1 + s * .043, -.012, 1.17), (.005, .012, .1), (0, 0, s * .1), bevel=0)
    p.sphere(fa, "dgray", (x2, 0, 1.08), (.042, .042, .042), 8)
    p.tube(fa, "dgray", [(x2 + s * .03, 0, 1.08, .008, .046), (x2 - s * .03, 0, 1.08, .008, .046)], 6)
    p.tube(fa, "gray", [(x2, 0, 1.065, .04, .04), (s * (SH + .058), -.012, .97, .047, .052), (s * (SH + .068), -.02, .88, .033, .035)], 8)
    p.box(fa, "dgray", (s * (SH + .1), -.018, .975), (.022, .075, .18), (0, 0, s * .05), bevel=.005)
    p.box(fa, "dgray", (s * (SH + .075), -.062, .985), (.05, .02, .13), (0, 0, s * .05), bevel=.004)
    p.box(fa, "cyan", (s * (SH + .113), -.018, .975), (.005, .014, .16), (0, 0, s * .05), bevel=0)
    p.box(fa, "cyan", (s * (SH + .075), -.074, 1.0), (.008, .006, .1), (0, 0, s * .05), bevel=0)
    p.box(fa, "cyan", (s * (SH + .066), -.02, .87), (.072, .072, .007), bevel=0)
    p.sphere(fa, "chip_gem", (s * (SH + .066), -.07, 1.065), (.012, .008, .012), 5)
    hand(p, hd, s, True)
    if blade:
        p.box(fa, "dgray", (s * (SH + .07), -.05, .93), (.04, .02, .11), bevel=.004)
        p.box(fa, "cyan", (s * (SH + .07), -.1, .6), (.01, .03, .55), (-.04, 0, 0), bevel=0)
    return p


for sfx, s in SIDES:
    add(arm_stock(sfx, s))
    add(arm_cyber(sfx, s))
add(arm_cyber("R", -1, blade=True))


# ───────── 다리 칸: 여 = 오른쪽 아랫다리만 사이버, 남 = 바지 위 갑 판 ─────────
def skin_legs(variant):
    t = Part("skin_legs", variant)
    for sfx, s in SIDES:
        cyber = (variant == "frame" and s == -1)
        if FEM and not cyber:
            t.tube("shin_" + sfx, "skin", [(s * .092, 0, .50, .037, .039), (s * .09, .004, .42, .034, .038), (s * .09, .006, .33, .03, .034), (s * .088, .008, .22, .024, .025), (s * .088, .01, .16, .022, .023)], 8)
        elif FEM and cyber:
            x = s * .09
            t.tube("shin_" + sfx, "cloth2", [(s * .092, 0, .50, .052, .054), (x, .004, .40, .058, .062), (x, .006, .30, .05, .056), (s * .088, .01, .17, .036, .04)], 6)
            t.box("shin_" + sfx, "gray", (x, -.054, .35), (.064, .026, .27), (-.06, 0, 0), bevel=.005)
            t.box("shin_" + sfx, "gray", (x, -.058, .21), (.05, .022, .1), (-.02, 0, 0), bevel=.005)
            t.box("shin_" + sfx, "cyan", (x, -.069, .36), (.012, .006, .24), (-.06, 0, 0), bevel=0)
            t.box("shin_" + sfx, "cyan", (x, -.062, .205), (.03, .006, .008), bevel=0)
            t.hexplate("shin_" + sfx, "dgray", (x, -.048, .5), .052, .05)
            for sx in (-1, 1):
                t.tube("shin_" + sfx, "dgray", [(x + sx * .052, .02, .45, .01, .01), (x + sx * .052, .028, .30, .01, .01)], 6)
            t.box("shin_" + sfx, "dgray", (x, .058, .32), (.034, .03, .3), bevel=.005)
            t.tube("shin_" + sfx, "cyan", [(s * .088, .01, .13, .04, .043), (s * .088, .01, .122, .04, .043)], 8, caps=(False, False))
        elif not FEM and variant == "frame":
            t.box("thigh_" + sfx, "gray", (s * .09 * WD, -.11, .72), (.07, .02, .3), bevel=.005)
            t.box("thigh_" + sfx, "cyan", (s * .09 * WD, -.122, .72), (.012, .006, .26), bevel=0)
            t.hexplate("shin_" + sfx, "dgray", (s * .09 * WD, -.1, .5), .06, .03)
    return t


for v in ("stock", "frame"):
    add(skin_legs(v))


# ───────── 신경 칸 ─────────
def nerve(variant):
    p = Part("nerve", variant)
    if variant == "lattice":
        for k in (-1, 0, 1):
            p.box("chest", "cyan", (k * .02, .104, 1.29), (.006, .006, .26), bevel=0)
            p.box("spine", "cyan", (k * .02, .1, 1.1), (.006, .006, .12), bevel=0)
        for sfx, s in SIDES:
            p.box("upper_arm_" + sfx, "cyan", (s * (SH + .02), .042, 1.22), (.006, .006, .2), bevel=0)
    else:
        p.box("neck", "cyan", (0, .04, 1.46), (.006, .006, .08), bevel=0)
    return p


add(nerve("stock")); add(nerve("lattice"))


# ───────── 귀 장치(시트의 시안 육각 장치). 눈 렌즈는 요청으로 뺌 ─────────
def chip_neonv():
    p = Part("chip", "neonv")
    ear = 1 if FEM else -1
    p.box("head", "dgray", (ear * .088, -.004, 1.6), (.014, .05, .05), bevel=.006)
    p.box("head", "cyan", (ear * .096, -.004, 1.6), (.006, .03, .03), bevel=0)
    p.box("head", "gray", (ear * .09, .03, 1.64), (.01, .01, .05), (.3, 0, 0), bevel=.002)
    return p


add(chip_neonv())

OBJS = [p.build() for p in PARTS]

# ───────── 동작 ─────────
bpy.context.view_layer.objects.active = RIG
bpy.ops.object.mode_set(mode="POSE")
for pb in RIG.pose.bones:
    pb.rotation_mode = "XYZ"
bpy.ops.object.mode_set(mode="OBJECT")
RIG.animation_data_create()


def clear_pose():
    for pb in RIG.pose.bones:
        pb.rotation_euler = (0, 0, 0); pb.location = (0, 0, 0)


def key(pb, f, loc=False):
    pb.keyframe_insert("location" if loc else "rotation_euler", frame=f)


def make_action(name, fn, n=24):
    act = bpy.data.actions.new(name); act.use_fake_user = True
    RIG.animation_data.action = act
    for f in range(n + 1):
        clear_pose(); fn(2 * math.pi * f / n)
        for pb in RIG.pose.bones:
            key(pb, f + 1); key(pb, f + 1, True)
    return act


P = RIG.pose.bones


def gait(ph, leg=0.5, arm=0.45, knee=1.0, lean=0.0, bob=0.03):
    for sfx, o in (("L", 0.0), ("R", math.pi)):
        s = ph + o
        P["thigh_" + sfx].rotation_euler.x = -leg * math.sin(s)
        P["shin_" + sfx].rotation_euler.x = knee * max(0.0, math.sin(s + 1.0)) + .05
        P["foot_" + sfx].rotation_euler.x = leg * math.sin(s) * .3
        P["upper_arm_" + sfx].rotation_euler.x = arm * math.sin(s)
        P["forearm_" + sfx].rotation_euler.x = -(.25 + .35 * max(0, -math.sin(s)) + lean * .8)
    P["hips"].location.z = -bob * abs(math.cos(ph)) + bob * .4
    P["hips"].rotation_euler.z = .08 * math.sin(ph)
    P["spine"].rotation_euler.z = -.12 * math.sin(ph)
    P["hips"].rotation_euler.x = lean
    P["head"].rotation_euler.z = .04 * math.sin(ph)


def idle(ph):
    P["chest"].rotation_euler.x = .02 * math.sin(ph)
    P["head"].rotation_euler.x = -.02 * math.sin(ph)
    P["head"].rotation_euler.z = .05 * math.sin(ph)
    for sfx in "LR":
        P["upper_arm_" + sfx].rotation_euler.x = .03 * math.sin(ph + .5)
        P["forearm_" + sfx].rotation_euler.x = -.12
    P["hips"].location.z = .004 * math.sin(2 * ph)


ACTS = [make_action("idle", idle, 48), make_action("walk", lambda ph: gait(ph, .5, .45, .9, .0, .03), 24),
        make_action("run", lambda ph: gait(ph, .85, .8, 1.5, -.18, .05), 18)]
clear_pose()
RIG.animation_data.action = ACTS[1]

# ───────── 내보내기 ─────────
GLB = "runner.glb" if FEM else "runner_m.glb"
if not args.no_glb:
    export_glb(os.path.join(OUT, GLB), [RIG] + OBJS, anim=True)


def show(slots):
    """slots: {칸: 변형}. 없는 칸은 숨긴다. 칸 = 조각(시트 아래쪽 '파츠 분해'처럼 따로)."""
    for ob in OBJS:
        sl, var = ob["nv_slot"], ob["nv_variant"]
        key = {"skin_legs": "legs"}.get(sl, sl)
        on = True if sl == "base" else slots.get(key) == var
        ob.hide_render = not on; ob.hide_viewport = not on


FJ = "shorts" if FEM else "pants"; FT = "crop" if FEM else "shirt"
CONF = {   # ref = 시트 그림 그대로(오른팔·오른다리 사이버, 왼팔 기본), aug = 더 개조한 모습, naked = 옷을 벗긴 몸(조각 확인용)
    "ref": {"arm_L": "stock", "arm_R": "cyber", "top": FT, "bottom": FJ, "jacket": "open", "boots": "platform", "legs": "frame", "nerve": "stock", "chip": "neonv"},
    "aug": {"arm_L": "cyber", "arm_R": "blade", "top": FT, "bottom": FJ, "jacket": "open", "boots": "platform", "legs": "frame", "nerve": "lattice", "chip": "neonv"},
    "body": {"arm_L": "stock", "arm_R": "stock", "legs": "stock", "chip": "neonv"},
    "p_jacket": {"jacket": "open"}, "p_top": {"top": FT}, "p_bottom": {"bottom": FJ}, "p_boots": {"boots": "platform"},
    "p_armR": {"arm_R": "cyber"}, "p_armL": {"arm_L": "stock"}, "p_legs": {"legs": "frame"},
}
views = [v for v in args.views.split(",") if v]
if views:
    STU = args.studio
    if STU:
        sky_world(sc, zenith=(0.96, 0.96, 0.98), horizon=(0.96, 0.96, 0.98), strength=1.0)
    else:
        sky_world(sc, zenith=(0.01, 0.012, 0.05), horizon=(0.10, 0.10, 0.28), strength=1.0)
    setup_cycles(sc, args.w, args.h, args.samples)
    boost_emission(1.6 if STU else 3.0)
    def area(name, loc, col, e, size=1.2):
        ld = bpy.data.lights.new(name, "AREA"); ld.energy = e; ld.color = col; ld.size = size
        lo = bpy.data.objects.new(name, ld); lo.location = loc; sc.collection.objects.link(lo)
        lo.rotation_euler = (Vector((0, 0, .9)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if STU:
        area("key", (1.5, -3.5, 2.6), (1, 1, 1), 500, 3.0); area("fill", (-2.5, -2.0, 1.5), (1, .95, 1), 220, 3.0); area("back", (0, 3.0, 2.5), (1, 1, 1), 200, 3.0)
        compositor_glow(sc, fog_color=(1, 1, 1), fog_mist=0.01, bloom=0.08, threshold=1.0, size=0.3)
    else:
        bpy.ops.mesh.primitive_circle_add(vertices=64, radius=2.6, fill_type="NGON", location=(0, 0, 0))
        bpy.context.object.data.materials.append(make_mat("floor", base=(0.02, 0.025, 0.06), rough=0.4))
        for (x, z, w, h, mat) in ((-2.2, 2.2, .25, 2.6, "cyan"), (2.4, 1.6, .2, 2.0, "mag"), (-3.0, 1.4, .5, .2, "mag"), (3.2, 2.6, .2, 3.0, "cyan")):
            bpy.ops.mesh.primitive_plane_add(size=1, location=(x, 5.5, z), rotation=(math.pi / 2, 0, 0))
            o = bpy.context.object; o.scale = (w, h, 1); o.data.materials.append(M[mat])
        area("rim_c", (2.6, 2.0, 2.2), (0.1, 0.9, 1.0), 260)
        area("rim_m", (-2.6, 1.8, 2.0), (1.0, 0.2, 0.9), 260)
        area("key", (0.6, -3.0, 2.0), (0.8, 0.8, 1.0), 160, 2.0)
        area("under", (0, -1.0, 0.1), (0.4, 0.3, 0.8), 40, 2.0)
        compositor_glow(sc, fog_color=(0.1, 0.1, 0.25), fog_mist=0.01, bloom=0.45, threshold=0.8, size=0.45)
    CAM = {"front": ((0, -4.5, 0.95), (0, 0, 0.86), 85), "side": ((4.5, 0, 0.95), (0, 0, 0.86), 85), "back": ((0, 4.5, 0.95), (0, 0, 0.86), 85),
           "head": ((0.35, -1.5, 1.66), (0, 0, 1.58), 85), "arm": ((-1.2, -1.7, 1.0), (-.24, -.03, 1.0), 85), "leg": ((1.2, -1.7, .45), (-.09, 0, .38), 85)}
    for v in views:
        conf, ang = v.rsplit("_", 1)
        show(CONF[conf])
        RIG.animation_data.action = ACTS[0]; sc.frame_set(1)
        cam = camera("cam_" + v, CAM[ang][0], CAM[ang][1], CAM[ang][2])
        sc.camera = cam
        sc.render.filepath = os.path.join(OUT, f"render_runner_{args.gender}{'s' if STU else ''}_{v}.png")
        t = time.time(); bpy.ops.render.render(write_still=True)
        print("render", v, round(time.time() - t), "s")
