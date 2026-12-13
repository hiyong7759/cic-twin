"""러너(몸을 개조한 해결사) 한 명을 Blender 에서 직접 모델링한다 → runner.glb + 렌더.

왜: 던전 게임의 플레이어 캐릭터 시안. 장비는 모두 '몸에 박는 개조 부품'이라(GER-01) 팔·피부·골격·신경 칸의 부품을
    따로 갈아 끼울 수 있는 조각으로 만든다. 머리의 NEON-V 칩(GER-13 속성 칩 구멍은 팔 부품마다 있음)도 별도 조각.
    MPFB 2(MakeHuman 확장)는 이 서버에서 확장 저장소(extensions.blender.org)에 접속이 막혀 설치하지 못해 직접 모델링했다.
이름 규칙: 조각 이름 = slot_<칸>_<변형> (예: slot_arm_R_cyber). 같은 이름이 glb 의 extras(nv_slot, nv_variant)에도 있다.
뼈대: 단순 인체 리그(root/hips/spine/chest/neck/head, 팔·다리), 동작 idle · walk · run (24 fps 반복).
뼈대 방향: 캐릭터는 Blender -Y 쪽을 본다(glb 로 나가면 +Z). 왼쪽 = +X.
"""
import sys, os, math, argparse, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nv_common import *
from mathutils import Vector, Euler

ap = argparse.ArgumentParser()
ap.add_argument("--views", default="stock_front,stock_side,stock_back,aug_front,aug_side,aug_back")
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--w", type=int, default=720)
ap.add_argument("--h", type=int, default=1000)
ap.add_argument("--no-glb", action="store_true")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])

sc = reset_scene()
M = {}
# 러너는 분홍·파랑을 쓰지 않고 빛나지도 않는다(사용자 2026-12-13 "핑크랑 블루 색깔 빼고 다른 은은한 색 … 기계장치처럼만").
M["suit"] = make_mat("suit", base=(0.045, 0.05, 0.045), rough=0.6, metal=0.1)          # 숯색 속옷
M["skin"] = make_mat("skin", base=(0.62, 0.50, 0.45), rough=0.5)
M["metal"] = make_mat("metal", base=(0.14, 0.15, 0.16), rough=0.32, metal=0.9)          # 건메탈
M["plate"] = make_mat("plate", base=(0.17, 0.16, 0.14), rough=0.42, metal=0.5)          # 어두운 따뜻한 회색 판
M["hair"] = make_mat("hair", base=(0.05, 0.04, 0.03), rough=0.5)
M["eye"] = make_mat("eye", base=(0.02, 0.02, 0.03), rough=0.2)
# 예전 neon_* 키는 그대로 쓰되 빛 없는 기계 색 재질로 바꾼다
for key, nm, c, ro, me in (("neon_mag", "brass", (0.55, 0.38, 0.16), 0.35, 0.8), ("neon_cya", "sage", (0.30, 0.42, 0.32), 0.45, 0.4),
                           ("neon_ora", "chip_gem", (0.62, 0.42, 0.14), 0.4, 0.2), ("neon_wht", "steel", (0.55, 0.57, 0.58), 0.3, 0.9)):
    M[key] = make_mat(nm, base=c, rough=ro, metal=me)
MATIDX = {}

# ───────── 뼈대 ─────────
BONES = [  # (이름, 부모, 머리(head), 꼬리(tail))
    ("root", None, (0, 0, 0), (0, 0, .15)),
    ("hips", "root", (0, 0, .98), (0, 0, 1.06)),
    ("spine", "hips", (0, 0, 1.06), (0, 0, 1.27)),
    ("chest", "spine", (0, 0, 1.27), (0, 0, 1.48)),
    ("neck", "chest", (0, 0, 1.48), (0, 0, 1.58)),
    ("head", "neck", (0, 0, 1.58), (0, 0, 1.80)),
]
for sfx, s in (("L", 1), ("R", -1)):
    BONES += [
        ("clavicle_" + sfx, "chest", (s * .06, 0, 1.43), (s * .20, 0, 1.44)),
        ("upper_arm_" + sfx, "clavicle_" + sfx, (s * .20, 0, 1.44), (s * .27, 0, 1.17)),
        ("forearm_" + sfx, "upper_arm_" + sfx, (s * .27, 0, 1.17), (s * .30, -.02, .91)),
        ("hand_" + sfx, "forearm_" + sfx, (s * .30, -.02, .91), (s * .31, -.03, .78)),
        ("thigh_" + sfx, "hips", (s * .10, 0, .95), (s * .105, 0, .52)),
        ("shin_" + sfx, "thigh_" + sfx, (s * .105, 0, .52), (s * .10, .01, .10)),
        ("foot_" + sfx, "shin_" + sfx, (s * .10, .01, .10), (s * .10, -.14, .04)),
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


# ───────── 조각 만들기 ─────────
class Part:
    """한 조각(= glb 메시 노드 하나). 도형을 뼈에 묶어(rigid) 쌓는다."""

    def __init__(self, slot, variant, smooth=False):
        self.slot, self.variant, self.smooth = slot, variant, smooth
        self.name = f"slot_{slot}_{variant}"
        self.bm = bmesh.new()
        self.groups = {}       # 뼈 이름 → 꼭짓점 번호들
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
            f.material_index = mi; f.smooth = self.smooth
        self.groups.setdefault(bone, []).extend(range(n0, len(self.bm.verts)))

    def box(self, bone, mat, c, size, rot=(0, 0, 0), bevel=0.008):
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1.0)
        for v in t.verts:
            v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
        if bevel:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=min(bevel, min(size) * .35), offset_type="OFFSET", segments=1, affect="EDGES")
        m = Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(t, matrix=m, verts=t.verts)
        bmesh.ops.translate(t, vec=c, verts=t.verts)
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self._absorb(t, bone, mat)

    def sphere(self, bone, mat, c, r, segs=10):
        t = bmesh.new()
        bmesh.ops.create_uvsphere(t, u_segments=segs, v_segments=max(4, segs // 2 + 1), radius=1.0)
        for v in t.verts:
            v.co.x *= r[0]; v.co.y *= r[1]; v.co.z *= r[2]
        bmesh.ops.translate(t, vec=c, verts=t.verts)
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self._absorb(t, bone, mat)

    def tube(self, bone, mat, rings, sides=10, caps=(True, True)):
        """rings = [(x, y, z, rx, ry), ...] 위에서 아래로 이어지는 타원 단면. 단면은 축에 맞추지 않고 세계 XY 에 둔다(팔다리가 거의 수직이라서)."""
        t = bmesh.new()
        rv = []
        for (x, y, z, rx, ry) in rings:
            rv.append([t.verts.new((x + rx * math.cos(2 * math.pi * k / sides), y + ry * math.sin(2 * math.pi * k / sides), z)) for k in range(sides)])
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

    def build(self, extras=None):
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me); self.bm.free()
        for m in self.mats:
            me.materials.append(M[m])
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        for bone, idx in self.groups.items():
            vg = ob.vertex_groups.new(name=bone)
            vg.add(idx, 1.0, "REPLACE")
        ob.parent = RIG
        md = ob.modifiers.new("Armature", "ARMATURE"); md.object = RIG
        ob["nv_slot"] = self.slot; ob["nv_variant"] = self.variant
        return ob


def sides():
    return (("L", 1), ("R", -1))


PARTS = []


def add(p):
    PARTS.append(p)
    return p


# ───────── 몸 바탕(항상 보임): 머리 · 목 · 속옷(몸에 붙는 옷) · 손발 ─────────
base = Part("base", "body", smooth=True)
# 머리: 머리통 + 턱 + 코 + 눈 + 귀
base.sphere("head", "skin", (0, 0, 1.675), (.092, .10, .108), 14)
base.box("head", "skin", (0, -.045, 1.60), (.115, .10, .075), bevel=.02)
base.box("head", "skin", (0, -.108, 1.665), (.022, .03, .04), (.3, 0, 0), bevel=.006)
for s in (1, -1):
    base.box("head", "eye", (s * .036, -.098, 1.69), (.032, .012, .012), bevel=.003)
    base.box("head", "skin", (s * .097, .005, 1.675), (.012, .03, .05), bevel=.004)
base.tube("neck", "skin", [(0, 0, 1.46, .052, .052), (0, 0, 1.585, .046, .046)], 10)
# 머리카락: 짧은 머리 + 마젠타 가닥
hair = base
hair.sphere("head", "hair", (0, .012, 1.70), (.099, .108, .098), 14)
hair.box("head", "neon_mag", (-.03, -.056, 1.775), (.012, .16, .014), (-.25, 0, .12), bevel=.003)
# 속옷(몸에 붙는 어두운 옷)
base.tube("hips", "suit", [(0, 0, 1.045, .150, .098), (0, 0, .98, .158, .105), (0, 0, .90, .150, .100)], 12)
base.tube("spine", "suit", [(0, 0, 1.28, .160, .100), (0, 0, 1.14, .145, .092), (0, 0, 1.04, .150, .096)], 12)
base.tube("chest", "suit", [(0, 0, 1.47, .205, .105), (0, 0, 1.40, .205, .108), (0, 0, 1.28, .162, .102)], 12)
for sfx, s in sides():
    base.tube("thigh_" + sfx, "suit", [(s * .10, 0, .96, .076, .076), (s * .104, 0, .74, .063, .066), (s * .105, 0, .53, .052, .052)], 10)
    base.sphere("thigh_" + sfx, "suit", (s * .105, 0, .52), (.054, .054, .054), 8)
    base.tube("shin_" + sfx, "suit", [(s * .105, 0, .52, .050, .052), (s * .102, .006, .26, .043, .050), (s * .10, .01, .12, .036, .040)], 10)
    base.sphere("shin_" + sfx, "suit", (s * .10, .01, .10), (.04, .04, .04), 8)
    # 발: 신발 바닥
    base.box("foot_" + sfx, "suit", (s * .10, -.05, .045), (.085, .24, .075), bevel=.02)
    base.box("foot_" + sfx, "neon_cya", (s * .10, -.05, .006), (.075, .23, .012), bevel=0)
    # 속옷 이음선 네온(옆 줄)
    base.box("thigh_" + sfx, "neon_mag", (s * .163, 0, .75), (.005, .018, .44), bevel=0)
    base.box("shin_" + sfx, "neon_mag", (s * .146, 0, .32), (.005, .018, .36), bevel=0)
base.box("spine", "neon_cya", (0, -.1, 1.14), (.012, .006, .28), bevel=0)      # 가슴 가운데 이음선
base.box("chest", "neon_cya", (0, -.104, 1.38), (.012, .006, .2), bevel=0)
add(base)


# ───────── 팔 칸 ─────────
def arm_stock(sfx, s):
    p = Part("arm_" + sfx, "stock", smooth=True)
    p.tube("upper_arm_" + sfx, "suit", [(s * .20, 0, 1.45, .056, .056), (s * .235, 0, 1.31, .048, .048), (s * .27, 0, 1.19, .042, .042)], 10)
    p.sphere("upper_arm_" + sfx, "suit", (s * .20, 0, 1.43), (.058, .058, .058), 8)
    p.tube("forearm_" + sfx, "suit", [(s * .27, 0, 1.18, .040, .040), (s * .285, -.01, 1.04, .036, .038), (s * .30, -.02, .93, .030, .030)], 10)
    p.sphere("forearm_" + sfx, "suit", (s * .27, 0, 1.17), (.042, .042, .042), 8)
    p.tube("hand_" + sfx, "plate", [(s * .30, -.02, .93, .033, .033), (s * .305, -.025, .90, .036, .038)], 10, caps=(False, False))   # 장갑 소매 끝
    p.box("hand_" + sfx, "plate", (s * .31, -.03, .84), (.072, .045, .105), bevel=.014)
    p.box("hand_" + sfx, "plate", (s * .28, -.055, .86), (.025, .03, .06), (.4, 0, 0), bevel=.008)   # 엄지
    p.box("hand_" + sfx, "neon_cya", (s * .30, -.02, .925), (.085, .006, .01), bevel=0)             # 소매 끝 줄
    return p


def arm_cyber(sfx, s, blade=False):
    p = Part("arm_" + sfx, "blade" if blade else "cyber", smooth=False)
    ua, fa, hd = "upper_arm_" + sfx, "forearm_" + sfx, "hand_" + sfx
    p.sphere(ua, "metal", (s * .20, 0, 1.43), (.07, .07, .07), 10)                                    # 어깨 관절
    p.tube(ua, "metal", [(s * .21, 0, 1.43, .052, .052), (s * .235, 0, 1.31, .046, .046), (s * .268, 0, 1.2, .044, .044)], 8)
    p.box(ua, "plate", (s * .255, -.02, 1.31), (.085, .09, .16), (0, 0, s * .12), bevel=.012)         # 윗팔 판
    p.box(ua, "neon_mag", (s * .30, -.02, 1.31), (.006, .02, .15), (0, 0, s * .12), bevel=0)
    p.sphere(fa, "metal", (s * .27, 0, 1.17), (.056, .056, .056), 10)                                  # 팔꿈치
    p.tube(fa, "metal", [(s * .275, 0, 1.15, .05, .05), (s * .29, -.012, 1.03, .062, .066), (s * .30, -.02, .93, .048, .05)], 8)
    p.box(fa, "plate", (s * .29, -.03, 1.04), (.10, .11, .20), (0, 0, s * .06), bevel=.014)           # 아래팔 장갑
    p.box(fa, "neon_cya", (s * .34, -.02, 1.04), (.006, .018, .19), (0, 0, s * .06), bevel=0)         # 옆 빛줄
    p.box(fa, "neon_mag", (s * .29, -.09, 1.04), (.012, .006, .17), (0, 0, s * .06), bevel=0)         # 앞 빛줄
    p.box(fa, "neon_cya", (s * .30, -.02, .945), (.11, .02, .012), bevel=0)                            # 손목 고리
    # 속성 칩 구멍 — 보석 모양, 색은 칩에 따라 바뀐다(GER-13). 이름 chip_arm_*
    p.sphere(fa, "neon_ora", (s * .29, -.095, 1.12), (.018, .012, .018), 6)
    # 손: 손바닥 + 손가락 넷 + 엄지
    p.box(hd, "metal", (s * .31, -.03, .86), (.072, .04, .07), bevel=.01)
    for k in range(4):
        p.box(hd, "metal", (s * (.285 + k * .017), -.034, .795), (.013, .024, .075), bevel=.003)
    p.box(hd, "metal", (s * .275, -.06, .86), (.016, .03, .06), (.5, 0, 0), bevel=.004)
    if blade:
        p.box(fa, "metal", (s * .30, -.06, 1.0), (.04, .02, .12), bevel=.006)
        p.box(fa, "plate", (s * .30, -.10, .72), (.012, .03, .62), (-.04, 0, 0), bevel=.004)          # 칼날(팔 안에서 나온 날)
        p.box(fa, "neon_cya", (s * .30, -.118, .72), (.006, .006, .60), (-.04, 0, 0), bevel=0)
    return p


for sfx, s in sides():
    add(arm_stock(sfx, s))
    add(arm_cyber(sfx, s))
add(arm_cyber("R", -1, blade=True))


# ───────── 피부·골격 칸: 윗몸 + 다리 ─────────
def skin_stock():
    t = Part("skin_torso", "stock", smooth=True)      # 짧은 재킷
    t.tube("chest", "plate", [(0, 0, 1.49, .225, .122), (0, 0, 1.41, .222, .124), (0, 0, 1.28, .178, .114)], 12, caps=(False, False))
    t.tube("spine", "plate", [(0, 0, 1.28, .178, .114), (0, 0, 1.14, .164, .108), (0, 0, 1.05, .168, .112)], 12, caps=(False, False))
    t.tube("neck", "plate", [(0, 0, 1.47, .074, .072), (0, 0, 1.57, .064, .064)], 10, caps=(False, False))      # 세운 깃
    t.box("chest", "neon_mag", (0, -.123, 1.27), (.012, .006, .42), bevel=0)                                 # 앞 여밈 빛줄
    t.box("spine", "neon_cya", (0, 0, 1.05), (.34, .226, .012), bevel=0)                                      # 밑단 빛줄
    for sfx, s in sides():
        t.sphere("clavicle_" + sfx, "plate", (s * .21, 0, 1.44), (.07, .075, .06), 8)
    t.box("chest", "neon_cya", (.07, -.124, 1.43), (.07, .006, .01), bevel=0)
    t2 = Part("skin_legs", "stock", smooth=True)      # 바지 + 부츠
    for sfx, s in sides():
        t2.tube("thigh_" + sfx, "plate", [(s * .10, 0, .96, .086, .086), (s * .104, 0, .74, .072, .075), (s * .105, 0, .54, .062, .062)], 10, caps=(False, False))
        t2.box("shin_" + sfx, "plate", (s * .105, -.045, .53), (.085, .03, .07), bevel=.01)                 # 무릎 판
        t2.tube("shin_" + sfx, "plate", [(s * .105, 0, .52, .058, .060), (s * .102, .006, .26, .050, .058), (s * .10, .01, .10, .060, .068)], 10, caps=(False, False))
        t2.tube("shin_" + sfx, "neon_cya", [(s * .102, .006, .272, .0515, .0595), (s * .102, .006, .262, .0515, .0595)], 10, caps=(False, False))
    return t, t2


def skin_frame():
    t = Part("skin_torso", "frame", smooth=False)     # 드러난 골격: 갈비 판 + 중심 코어 + 어깨 갑옷
    for k in range(4):
        z = 1.40 - k * .075
        t.box("chest" if k < 2 else "spine", "plate", (0, -.066, z), (.30, .06, .032), bevel=.01)
        t.box("chest" if k < 2 else "spine", "neon_mag", (0, -.098, z), (.26, .004, .006), bevel=0)
    t.sphere("chest", "neon_cya", (0, -.115, 1.33), (.034, .02, .034), 8)                                      # 중심 코어
    t.box("chest", "metal", (0, -.12, 1.33), (.075, .012, .075), (0, 0, .785), bevel=.003)
    t.box("chest", "metal", (0, .095, 1.28), (.05, .05, .5), bevel=.01)                                       # 등뼈 틀
    t.box("chest", "plate", (0, .10, 1.4), (.34, .06, .06), bevel=.012)
    for sfx, s in sides():
        t.box("clavicle_" + sfx, "plate", (s * .22, 0, 1.49), (.15, .14, .075), (0, 0, s * .15), bevel=.016)   # 어깨 갑옷
        t.box("clavicle_" + sfx, "neon_cya", (s * .22, -.072, 1.49), (.13, .006, .012), (0, 0, s * .15), bevel=0)
        t.box("clavicle_" + sfx, "metal", (s * .09, -.045, 1.465), (.14, .022, .022), bevel=.004)             # 쇄골 막대
    t.box("hips", "plate", (0, -.075, 1.0), (.3, .06, .1), bevel=.012)                                          # 허리 판
    t.box("hips", "neon_mag", (0, -.108, 1.0), (.26, .005, .012), bevel=0)
    t2 = Part("skin_legs", "frame", smooth=False)
    for sfx, s in sides():
        t2.box("thigh_" + sfx, "plate", (s * .118, -.05, .78), (.085, .05, .3), (0, 0, 0), bevel=.012)       # 허벅지 앞판
        t2.box("thigh_" + sfx, "neon_cya", (s * .118, -.079, .78), (.012, .006, .26), bevel=0)
        t2.tube("thigh_" + sfx, "metal", [(s * .09, .075, .9, .014, .014), (s * .09, .075, .56, .014, .014)], 6)  # 뒤 유압 막대
        t2.sphere("shin_" + sfx, "metal", (s * .105, -.015, .52), (.066, .06, .066), 8)                           # 무릎 관절
        t2.box("shin_" + sfx, "plate", (s * .105, -.045, .3), (.085, .05, .33), (-.06, 0, 0), bevel=.012)        # 정강이 갑
        t2.box("shin_" + sfx, "neon_mag", (s * .105, -.073, .3), (.012, .006, .30), (-.06, 0, 0), bevel=0)
        t2.box("foot_" + sfx, "plate", (s * .10, -.06, .09), (.10, .22, .06), bevel=.015)                        # 군화 윗면
    return t, t2


for fn in (skin_stock, skin_frame):
    a, b = fn(); add(a); add(b)


# ───────── 신경 칸 ─────────
def nerve_stock():
    p = Part("nerve", "stock")
    p.box("head", "neon_cya", (0, .075, 1.645), (.03, .014, .03), bevel=.004)                                  # 목덜미 단자
    p.box("neck", "neon_mag", (0, .052, 1.53), (.008, .006, .14), bevel=0)
    p.box("chest", "neon_mag", (0, .105, 1.31), (.008, .006, .34), bevel=0)
    p.box("spine", "neon_mag", (0, .102, 1.1), (.008, .006, .12), bevel=0)
    return p


def nerve_lattice():
    p = Part("nerve", "lattice")
    p.box("head", "plate", (0, .08, 1.65), (.06, .03, .06), bevel=.008)
    p.box("head", "neon_cya", (0, .098, 1.65), (.04, .006, .04), bevel=0)
    for k in (-1, 0, 1):
        p.box("neck", "neon_mag", (k * .014, .056, 1.53), (.006, .006, .14), bevel=0)
        p.box("chest", "neon_cya" if k == 0 else "neon_mag", (k * .02, .108, 1.30), (.007, .006, .36), bevel=0)
        p.box("spine", "neon_mag", (k * .02, .105, 1.1), (.007, .006, .12), bevel=0)
    for sfx, s in sides():       # 어깨 위로 솟은 신호 지느러미
        p.box("chest", "plate", (s * .085, .095, 1.52), (.01, .05, .15), (0.2, 0, s * .15), bevel=.003)
        p.box("chest", "neon_cya", (s * .085, .095, 1.6), (.012, .052, .012), (0.2, 0, s * .15), bevel=0)
        p.box("upper_arm_" + sfx, "neon_cya", (s * .2, .045, 1.31), (.006, .006, .22), bevel=0)               # 팔 안쪽 신경줄
    return p


add(nerve_stock()); add(nerve_lattice())


# ───────── NEON-V 칩 ─────────
def chip_neonv():
    p = Part("chip", "neonv")
    p.box("head", "plate", (-.099, -.012, 1.70), (.018, .06, .07), bevel=.005)                                # 오른쪽 관자놀이 칩
    p.box("head", "neon_mag", (-.109, -.012, 1.70), (.006, .04, .05), bevel=0)
    p.box("head", "neon_cya", (-.109, -.012, 1.742), (.006, .05, .008), bevel=0)
    p.box("head", "plate", (-.095, .045, 1.76), (.012, .012, .1), (0.35, 0, 0), bevel=.003)                    # 뒤로 뻗은 안테나
    p.box("head", "neon_mag", (-.095, .06, 1.82), (.014, .014, .014), bevel=0)
    # 눈에 겹쳐 보이는 화면: 눈높이 얇은 빛띠(바이저)
    p.box("head", "neon_cya", (0, -.103, 1.69), (.205, .010, .022), (0.0, 0, 0), bevel=0)
    p.box("head", "plate", (0, -.098, 1.705), (.215, .014, .012), bevel=.002)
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
    if loc:
        pb.keyframe_insert("location", frame=f)
    else:
        pb.keyframe_insert("rotation_euler", frame=f)


def make_action(name, fn, n=24):
    act = bpy.data.actions.new(name); act.use_fake_user = True
    RIG.animation_data.action = act
    for f in range(n + 1):
        clear_pose()
        fn(2 * math.pi * f / n)
        for pb in RIG.pose.bones:
            key(pb, f + 1); key(pb, f + 1, True)
    return act


P = RIG.pose.bones


def gait(ph, leg=0.5, arm=0.45, knee=1.0, lean=0.0, bob=0.03):
    for sfx, o in (("L", 0.0), ("R", math.pi)):
        s = ph + o
        P["thigh_" + sfx].rotation_euler.x = -leg * math.sin(s)
        P["shin_" + sfx].rotation_euler.x = knee * max(0.0, math.sin(s + 1.0)) * 1.0 + .05
        P["foot_" + sfx].rotation_euler.x = -(-leg * math.sin(s)) * .3 - P["shin_" + sfx].rotation_euler.x * .0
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


ACTS = [make_action("idle", idle, 48),
        make_action("walk", lambda ph: gait(ph, .5, .45, .9, .0, .03), 24),
        make_action("run", lambda ph: gait(ph, .85, .8, 1.5, -.18, .05), 18)]
clear_pose()
RIG.animation_data.action = ACTS[1]
for a in ACTS:
    # 슬롯 이름이 다르게 붙는 일을 막기 위해 같은 리그에 연결된 동작만 쓴다
    pass

# ───────── 내보내기 ─────────
if not args.no_glb:
    export_glb(os.path.join(OUT, "runner.glb"), [RIG] + OBJS, anim=True)

# ───────── 렌더 ─────────
def show(slots):
    """slots: {칸: 변형}. 목록에 없는 칸은 숨긴다."""
    for ob in OBJS:
        sl, var = ob["nv_slot"], ob["nv_variant"]
        if sl == "base":
            on = True
        elif sl in ("skin_torso", "skin_legs"):
            on = slots.get("skin") == var
        else:
            on = slots.get(sl) == var
        ob.hide_render = not on; ob.hide_viewport = not on


CONF = {
    "stock": {"arm_L": "stock", "arm_R": "stock", "skin": "stock", "nerve": "stock", "chip": "neonv"},
    "aug": {"arm_L": "cyber", "arm_R": "blade", "skin": "frame", "nerve": "lattice", "chip": "neonv"},
}
views = [v for v in args.views.split(",") if v]
if views:
    sky_world(sc, zenith=(0.02, 0.022, 0.03), horizon=(0.12, 0.13, 0.16), strength=1.0)
    setup_cycles(sc, args.w, args.h, args.samples)
    # 바닥
    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=2.4, fill_type="NGON", location=(0, 0, 0))
    fl = bpy.context.object; fl.data.materials.append(make_mat("floor", base=(0.03, 0.03, 0.035), rough=0.2))
    # 조명: 시안·마젠타 뒤옆 빛 + 은은한 앞 채움
    def area(name, loc, col, e, size=1.2):
        ld = bpy.data.lights.new(name, "AREA"); ld.energy = e; ld.color = col; ld.size = size
        lo = bpy.data.objects.new(name, ld); lo.location = loc; sc.collection.objects.link(lo)
        lo.rotation_euler = (Vector((0, 0, .95)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    area("rim_c", (2.4, 1.6, 1.9), (0.85, 0.92, 1.0), 900)
    area("rim_m", (-2.4, 1.2, 1.8), (1.0, 0.82, 0.62), 900)
    area("key", (0.6, -3.0, 2.0), (1.0, 0.95, 0.88), 260, 2.0)
    area("under", (0, -1.0, 0.1), (0.7, 0.7, 0.7), 40, 2.0)
    if os.environ.get("NOCOMP") != "1": compositor_glow(sc, fog_color=(0.1, 0.1, 0.12), fog_mist=0.01, bloom=0.0, threshold=2.0, size=0.45)
    CAM = {"front": ((0, -4.6, 1.1), 1), "side": ((4.6, 0, 1.1), 1), "back": ((0, 4.6, 1.1), 1)}
    for v in views:
        conf, ang = v.split("_")
        show(CONF[conf])
        # 가만히 서 있는 자세(idle 0 프레임)
        RIG.animation_data.action = ACTS[0]; sc.frame_set(1)
        cam = camera("cam_" + v, CAM[ang][0], (0, 0, 0.92), 60)
        sc.camera = cam
        sc.render.filepath = os.path.join(OUT, f"render_runner_{v}.png")
        t = time.time(); bpy.ops.render.render(write_still=True)
        print("render", v, round(time.time() - t), "s")
