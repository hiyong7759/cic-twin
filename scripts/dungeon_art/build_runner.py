"""러너(몸을 개조한 해결사): MPFB 2 기본 몸 위에 옷·기계 파츠를 올려 runner.glb 와 렌더를 만든다.

왜: 던전 게임의 플레이어 캐릭터 시안. 사용자가 준 캐릭터 시트(2026-12-13 "케릭터 이걸로 최대한 비슷하게 만들어")를 따른다.
    얼굴 없는 매끈한 얼굴 + 눈을 덮는 짧은 단발(끝은 마젠타), 검은 크롭 재킷(큰 부푼 소매)·목이 높은 민소매 크롭탑,
    검은 반바지·벨트·왼쪽 허벅지 끈, 두꺼운 굽 부츠(시안 밑창), 은회색 사이버 팔(시안 줄), 오른쪽 아랫다리 사이버 다리, 귀의 시안 장치.
    상자·통을 쌓은 이전 방식은 못 그렸다는 지적(사용자 2026-12-13)을 받아, 사람 몸(runner_body.py)에서 옷을 떠서 만든다.
    장비는 몸에 박는 개조 부품이라(GER-01) 파츠를 따로 갈아 끼울 수 있는 조각으로 나눈다(시트 아래쪽 '파츠 분해'와 같은 구성).
    눈 렌즈·가슴 갑옷은 요청으로 뺐다(사용자 "일단 빼고"). 남자 버전은 아직 없다(우선순위 낮음).
이름 규칙: 조각 이름 = slot_<칸>_<변형>. 같은 이름이 glb extras(nv_slot, nv_variant)에도 있다.
뼈대: MPFB game_engine 리그. 동작 idle · walk · run(24 fps 반복). 캐릭터는 Blender -Y 쪽을 본다(glb 에서 +Z). 왼쪽 = +X.
"""
import sys, os, math, argparse, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nv_common import *
from mathutils import Vector, Euler, Matrix, Quaternion
import runner_body

ap = argparse.ArgumentParser()
ap.add_argument("--views", default="ref_front,ref_side,ref_back")
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--w", type=int, default=720)
ap.add_argument("--h", type=int, default=1000)
ap.add_argument("--no-glb", action="store_true")
ap.add_argument("--studio", action="store_true", help="흰 배경 스튜디오 렌더(캐릭터 시트와 눈으로 비교하기 쉽게)")
ap.add_argument("--quick", action="store_true", help="빠른 확인용 Workbench 렌더(빛 번짐·반사 없음)")
ap.add_argument("--save", default="", help="작업 중인 장면을 .blend 로 저장(디버깅)")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])

sc = reset_scene()
M = {}
M["skin"] = make_mat("skin", base=(0.50, 0.38, 0.46), rough=0.8)                  # 시트의 연한 분홍 보라 피부
M["cloth"] = make_mat("cloth", base=(0.012, 0.012, 0.018), rough=0.75, double=True)   # 검은 옷
M["cloth2"] = make_mat("cloth2", base=(0.032, 0.032, 0.05), rough=0.7, double=True)    # 짙은 회보라 옷
M["gray"] = make_mat("gray", base=(0.50, 0.55, 0.64), rough=0.32, metal=0.7, double=True)    # 은회색 기계
M["dgray"] = make_mat("dgray", base=(0.14, 0.15, 0.19), rough=0.4, metal=0.6, double=True)   # 짙은 기계
M["hair"] = make_mat("hair", base=(0.02, 0.016, 0.035), rough=0.6, double=True)
M["cyan"] = make_mat("cyan", base=(0, 0, 0), emit=CYA, emit_strength=1.0)
M["mag"] = make_mat("mag", base=(0, 0, 0), emit=MAG, emit_strength=1.0)
M["maghair"] = make_mat("maghair", base=(0.10, 0.015, 0.13), rough=0.6, emit=MAG, emit_strength=0.12, double=True)    # 머리 끝: 은은히 빛나는 마젠타
M["chip_gem"] = make_mat("chip_gem", base=(0, 0, 0), emit=CYA, emit_strength=1.0)    # 속성 칩 구멍(색을 바꿔 쓴다, GER-13)
for k, c in (("skin", (.6, .45, .55)), ("cloth", (.03, .03, .04)), ("cloth2", (.07, .07, .1)), ("gray", (.55, .6, .7)), ("dgray", (.16, .17, .21)),
             ("hair", (.03, .02, .04)), ("maghair", (.5, .05, .5)), ("cyan", (0, 1, 1)), ("mag", (1, 0, 1)), ("chip_gem", (0, 1, 1))):
    M[k].diffuse_color = (*c, 1)          # Workbench 빠른 확인용

BODY, RIG = runner_body.make_body(M["skin"])
BONE = {b.name: b for b in RIG.data.bones}
GN = [g.name for g in BODY.vertex_groups]          # 정점 그룹 번호 → 뼈 이름


def bh(n): return Vector(BONE[n].head_local)
def bt(n): return Vector(BONE[n].tail_local)


# ───────── 몸을 부위로 나누는 도구 ─────────
def region_of(g):
    if g.startswith(("spine", "pelvis")): return "torso"
    if g == "neck_01": return "neck"
    if g == "head": return "head"
    s = g[-1]; b = g[:-2]
    if b == "clavicle": return "clav" + s
    if b == "upperarm": return "uarm" + s
    if b == "lowerarm": return "farm" + s
    if b in ("hand", "index_01", "index_02", "index_03", "middle_01", "middle_02", "middle_03", "ring_01", "ring_02", "ring_03",
             "pinky_01", "pinky_02", "pinky_03", "thumb_01", "thumb_02", "thumb_03"): return "hand" + s
    if b == "thigh": return "thigh" + s
    if b == "calf": return "calf" + s
    if b in ("foot", "ball"): return "foot" + s
    return g


def face_region(f, lay):
    acc = {}
    for v in f.verts:
        for gi, w in v[lay].items():
            r = region_of(GN[gi]); acc[r] = acc.get(r, 0) + w
    return max(acc, key=acc.get) if acc else "none"


def PL(sx, p0, p1):
    """x-z 면에서 (p0 → p1) 선을 지나는 세로 평면. 바깥(sx 쪽)을 향한 법선과 거리 (shell 의 planes 용). 비스듬한 선이라 어깨·겨드랑이 경계가 계단 없이 잘린다."""
    t = Vector((p1[0] - p0[0], 0, p1[1] - p0[1]))
    n = Vector((t.z, 0, -t.x)).normalized()
    if n.x * sx < 0: n = -n
    return ((n.x, 0, n.z), n.dot(Vector((p0[0], 0, p0[1]))))


def side_in(pl, c):
    """점 c 가 평면 pl 의 안쪽(몸 가운데 쪽)인가."""
    n, d = pl; return Vector(n).dot(c) < d


def Z(z): return ((0, 0, 1), z)
def X(x): return ((1, 0, 0), x)


def shell(pred, off=0.008, planes=()):
    """몸에서 pred(region, 중심, 법선) 가 참인 면만 떠서 법선 방향으로 off 만큼 띄운다(옷·장비의 바탕). 가중치(뼈)는 그대로 따라온다.
    planes: 먼저 이 평면들로 몸을 잘라 깔끔한 단(hem)을 만든다. ((법선), 위치)."""
    b = bmesh.new(); b.from_mesh(BODY.data)
    for (n, d) in planes:
        bmesh.ops.bisect_plane(b, geom=list(b.verts) + list(b.edges) + list(b.faces), plane_co=Vector(n) * d, plane_no=Vector(n))
    lay = b.verts.layers.deform.active
    b.normal_update()
    drop = [f for f in b.faces if not pred(face_region(f, lay), f.calc_center_median(), f.normal)]
    bmesh.ops.delete(b, geom=drop, context="FACES")
    for v in [v for v in b.verts if not v.link_faces]:
        b.verts.remove(v)
    b.normal_update()
    nrm = {v.index: v.normal.copy() for v in b.verts}
    for _ in range(3):                       # 얇은 삼각형 때문에 튀는 법선을 이웃 평균으로 눌러 준다
        nn = {}
        for v in b.verts:
            acc = nrm[v.index].copy()
            for e in v.link_edges:
                acc += nrm[e.other_vert(v).index]
            nn[v.index] = acc.normalized() if acc.length > 1e-6 else nrm[v.index]
        nrm = nn
    for v in b.verts:
        o = off(v) if callable(off) else off
        v.co += nrm[v.index] * o
    return b


_VW = None


def surface_r(bone, t0, t1, d):
    """bone 이 맡은 몸 부분에서 d 방향 겉면까지, 뼈 중심선에서의 거리(t0~t1 구간, d 쪽을 향한 점들의 중간값)."""
    global _VW
    if _VW is None:
        _VW = []
        for v in BODY.data.vertices:
            if v.groups:
                g = max(v.groups, key=lambda x: x.weight)
                _VW.append((v.co.copy(), GN[g.group]))
    h, tl = bh(bone), bt(bone); a = tl - h; L = a.length; a.normalize()
    vals = []
    for co, gname in _VW:
        if gname != bone:
            continue
        q = co - h; t = q.dot(a) / L
        if t0 <= t <= t1:
            perp = q - a * q.dot(a)
            if perp.length > 1e-5 and perp.normalized().dot(d) > .75:
                vals.append(perp.dot(d))
    if not vals:
        return .04
    vals.sort()
    return vals[len(vals) // 2]


class Part:
    """한 조각(= glb 메시 노드 하나). 몸에서 뜬 면(가중치 그대로)과 뼈에 붙인 단단한 도형을 한 메시로 모은다."""

    def __init__(self, slot, variant):
        self.slot, self.variant = slot, variant
        self.name = f"slot_{slot}_{variant}"
        self.bm = bmesh.new()
        self.wts = {}
        self.mats = []

    def _mi(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def take(self, b, mat, paint=()):
        """shell() 로 뜬 bmesh 를 합친다. mat = 바탕 재질 이름. paint = 겉면에 직접 칠하는 줄·마디 목록:
        ("stripe", 뼈, 바깥방향, 가운데(옆으로 m), 폭, t0, t1, 재질) · ("band", 뼈, t0, t1, 재질). t = 뼈 길이 0~1.
        뼈에 붙은 면을 칠하므로 장식이 몸에서 뜨지 않는다."""
        specs = []
        lay0 = b.verts.layers.deform.active
        for sp in paint:
            if sp[0] == "stripe":
                _, bone, d, um, w, t0, t1, m = sp
                h, tl = bh(bone), bt(bone); ax = tl - h; L = ax.length; ax.normalize()
                d = Vector(d); d = (d - ax * d.dot(ax)).normalized(); l = ax.cross(d).normalized()
                for u in (um - w / 2, um + w / 2):
                    bmesh.ops.bisect_plane(b, geom=list(b.verts) + list(b.edges) + list(b.faces), plane_co=h + l * u, plane_no=l)
                for t in (t0, t1):
                    bmesh.ops.bisect_plane(b, geom=list(b.verts) + list(b.edges) + list(b.faces), plane_co=h + ax * L * t, plane_no=ax)
                specs.append((bone, h, ax, L, d, l, um, w, t0, t1, m))
            else:
                _, bone, t0, t1, m = sp
                h, tl = bh(bone), bt(bone); ax = tl - h; L = ax.length; ax.normalize()
                for t in (t0, t1):
                    bmesh.ops.bisect_plane(b, geom=list(b.verts) + list(b.edges) + list(b.faces), plane_co=h + ax * L * t, plane_no=ax)
                specs.append((bone, h, ax, L, None, None, 0, 0, t0, t1, m))
        lay = b.verts.layers.deform.active
        b.normal_update()
        fm = []
        for f in b.faces:
            c = f.calc_center_median(); name = mat; reg = face_region(f, lay) if specs else ""
            for (bone, h, ax, L, d, l, um, w, t0, t1, m) in specs:
                if region_of(bone) != reg and not (reg.startswith(region_of(bone)[:-1]) and bone[-1] == reg[-1]):
                    continue
                t = (c - h).dot(ax) / L
                if not (t0 - 1e-4 <= t <= t1 + 1e-4):
                    continue
                if d is None:
                    name = m
                elif abs((c - h).dot(l) - um) <= w / 2 + 1e-4 and (c - h).dot(d) > 0:
                    name = m
            fm.append(name)
        me = bpy.data.meshes.new("tmp"); b.to_mesh(me); b.free()
        n0, f0 = len(self.bm.verts), len(self.bm.faces)
        for i, v in enumerate(me.vertices):
            self.wts[n0 + i] = {GN[g.group]: g.weight for g in v.groups}
        self.bm.from_mesh(me); bpy.data.meshes.remove(me)
        self.bm.verts.ensure_lookup_table(); self.bm.faces.ensure_lookup_table()
        for f, m in zip(self.bm.faces[f0:], fm):
            f.material_index = self._mi(m); f.smooth = True

    def _rigid(self, tmp, bone, mat, smooth=False):
        me = bpy.data.meshes.new("tmp"); tmp.to_mesh(me); tmp.free()
        n0, f0 = len(self.bm.verts), len(self.bm.faces)
        self.bm.from_mesh(me); bpy.data.meshes.remove(me)
        self.bm.verts.ensure_lookup_table(); self.bm.faces.ensure_lookup_table()
        mi = self._mi(mat)
        for f in self.bm.faces[f0:]:
            f.material_index = mi; f.smooth = smooth
        for i in range(n0, len(self.bm.verts)):
            self.wts[i] = {bone: 1.0}

    def box(self, bone, mat, c, size, rot=(0, 0, 0), bevel=0.003, basis=None):
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1.0)
        for v in t.verts:
            v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
        if bevel:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=min(bevel, min(size) * .35), offset_type="OFFSET", segments=1, affect="EDGES")
        M3 = basis if basis is not None else Euler(rot, "XYZ").to_matrix()
        bmesh.ops.transform(t, matrix=M3.to_4x4(), verts=t.verts)
        bmesh.ops.translate(t, vec=c, verts=t.verts)
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self._rigid(t, bone, mat)

    def along(self, bone, mat, t0, t1, d, extra, w, th, bevel=0.002, axis_bone=None):
        """뼈 방향을 따라 t0~t1(0~1) 구간에 d(바깥 방향) 쪽 몸 겉면 바로 위에 붙은 가는 판. extra = 겉면에서 띄우는 거리(옷 두께 포함), w = 폭, th = 두께."""
        ab = axis_bone or bone
        h, tl = bh(ab), bt(ab); a = (tl - h); L = a.length; a.normalize()
        d = Vector(d); d = (d - a * d.dot(a)).normalized()
        r = surface_r(ab, t0, t1, d) + extra + th / 2
        ac = a.cross(d).normalized()
        mid = h + a * L * (t0 + t1) / 2 + d * r
        self.box(bone, mat, mid, (w, L * (t1 - t0), th), bevel=bevel, basis=Matrix((ac, a, d)).transposed())

    def hexplate(self, bone, mat, c, r, thick, rot=(0, 0, 0), squash=1.0):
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
        self._rigid(t, bone, mat)

    def sphere(self, bone, mat, c, r, segs=8):
        t = bmesh.new()
        bmesh.ops.create_uvsphere(t, u_segments=segs, v_segments=max(4, segs // 2 + 1), radius=1.0)
        for v in t.verts:
            v.co.x *= r[0]; v.co.y *= r[1]; v.co.z *= r[2]
        bmesh.ops.translate(t, vec=c, verts=t.verts)
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self._rigid(t, bone, mat)

    def tube(self, bone, mat, rings, sides=8, caps=(True, True), smooth=False):
        """rings = [(x, y, z, rx, ry), ...] 위에서 아래로. 단면은 세계 XY 의 타원."""
        t = bmesh.new()
        rv = [[t.verts.new((x + rx * math.cos(2 * math.pi * k / sides), y + ry * math.sin(2 * math.pi * k / sides), z)) for k in range(sides)]
              for (x, y, z, rx, ry) in rings]
        for i in range(len(rv) - 1):
            for k in range(sides):
                k2 = (k + 1) % sides
                t.faces.new([rv[i][k], rv[i][k2], rv[i + 1][k2], rv[i + 1][k]])
        if caps[0]: t.faces.new(list(reversed(rv[0])))
        if caps[1]: t.faces.new(rv[-1])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        self._rigid(t, bone, mat, smooth)

    def rings(self, bone, mat, rings, top=None, closed=True, smooth=True, mat_of=None):
        """링(점 목록)을 위에서 아래로 이어 면을 만든다. top = 맨 위 꼭짓점(있으면 부채꼴로 닫는다). closed=False 면 둘레가 열린 판.
        mat_of(면 중심) 이 재질 이름을 주면 그것을 쓴다(머리카락 끝 마젠타 등)."""
        t = bmesh.new()
        rv = [[t.verts.new(p) for p in r] for r in rings]
        tv = t.verts.new(top) if top is not None else None
        fm = []
        n = len(rv[0])
        for i in range(len(rv) - 1):
            for k in range(n if closed else n - 1):
                k2 = (k + 1) % n
                f = t.faces.new([rv[i][k], rv[i][k2], rv[i + 1][k2], rv[i + 1][k]])
                fm.append(f)
        if tv is not None:
            for k in range(n if closed else n - 1):
                fm.append(t.faces.new([tv, rv[0][(k + 1) % n], rv[0][k]]))
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        cen = [f.calc_center_median().copy() for f in t.faces]
        me = bpy.data.meshes.new("tmp"); t.to_mesh(me); t.free()
        n0, f0 = len(self.bm.verts), len(self.bm.faces)
        self.bm.from_mesh(me); bpy.data.meshes.remove(me)
        self.bm.verts.ensure_lookup_table(); self.bm.faces.ensure_lookup_table()
        for f, c in zip(self.bm.faces[f0:], cen):
            f.material_index = self._mi(mat_of(c) if mat_of else mat); f.smooth = smooth
        for i in range(n0, len(self.bm.verts)):
            self.wts[i] = {bone: 1.0}

    def build(self, thick=0.0):
        me = bpy.data.meshes.new(self.name)
        for lay in list(self.bm.verts.layers.deform):      # 몸에서 딸려 온 옛 가중치 번호가 새 정점 그룹과 섞이지 않게 지운다
            self.bm.verts.layers.deform.remove(lay)
        self.bm.to_mesh(me); self.bm.free()
        for m in self.mats:
            me.materials.append(M[m])
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        by = {}
        for i, d in self.wts.items():
            for bone, w in d.items():
                if bone in BONE and w > 0.001:
                    by.setdefault(bone, []).append((i, w))
        for bone, lst in by.items():
            vg = ob.vertex_groups.new(name=bone)
            for i, w in lst:
                vg.add([i], w, "REPLACE")
        ob.parent = RIG
        md = ob.modifiers.new("Armature", "ARMATURE"); md.object = RIG
        ob["nv_slot"] = self.slot; ob["nv_variant"] = self.variant
        return ob


PARTS = []


def add(p):
    PARTS.append(p)
    return p


SIDES = (("l", 1), ("r", -1))      # MPFB: _l = 캐릭터의 왼쪽 = +X
HEAD_C = (bh("head") + bt("head")) / 2
_HV = [v.co for v in BODY.data.vertices if v.co.z > bh("neck_01").z + .05]
HEAD_ZT = max(v.z for v in _HV)             # 머리 맨 위
HEAD_XW = max(abs(v.x) for v in _HV if v.z > HEAD_ZT - .2)
ZCHIN = HEAD_ZT - .205                      # 턱 아래(옷깃은 이 위로 올라가지 않는다)
ZEYE = HEAD_ZT - .105                       # 눈높이(머리 위에서 약 10 cm 아래, 눈으로 맞춘 값)
ZNECK = bh("neck_01").z
ZKNEE = bh("calf_l").z
ZANK = bh("foot_l").z
ZPEL = bh("pelvis").z
ZSH = bh("upperarm_l").z


# ───────── 몸 바탕(항상 보임): 몸 + 머리카락 ─────────
def hair_hem(phi, sx):
    """머리카락 밑단 높이. phi = 앞(0)에서 잰 각도(0~π), sx = +1 이면 캐릭터 왼쪽.
    앞: 눈 아래까지 일자로 덮는 앞머리 / 옆: 턱선까지 내려옴 / 뒤: 목덜미 위. 귀 장치는 머리카락 겉에 단다."""
    def sm(a, b, x):
        t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
    zt = runner_body.HEAD["zt"]; zc = runner_body.HEAD["zc"]
    zf, zs, zbk = zt - .150, zc + .012, zc + .045
    z = zf + (zs - zf) * sm(.42, .9, phi)
    z += (zbk - zs) * sm(1.4, 2.6, phi)
    return z


def sm_(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)


def hair_parts(p):
    """얼굴 없는 얼굴 + 눈을 덮는 둥근 단발. 머리 단면(runner_body.head_ring)을 따라 감싸는 판을 직접 만든다.
    왜: 머리 몸 면을 떠서 띄우면 투구처럼 각지고 밑단이 납작했다(사용자 2026-12-13 "머리카락 맞추고, 시안 이미지랑 똑같이" / 시트: 둥글게 부푼 단발, 일자 앞머리, 끝은 안쪽으로 말려 마젠타)."""
    H = runner_body.HEAD
    GR = .016                                          # 머리카락이 머리 위로 뜨는 두께
    ztop = H["zt"] + GR
    NA, NR = 44, 11
    us = [((k + 1) / NR) ** 1.5 for k in range(NR)]        # 정수리 쪽은 촘촘히(둥글게)
    rings = []
    for k, u in enumerate(us):
        ring = []
        for j in range(NA):
            a = 2 * math.pi * j / NA                       # 0=앞, 시계 방향으로 돌아 뒤(π)를 지나 다시 앞
            phi = a if a <= math.pi else 2 * math.pi - a
            sx = 1 if 0 < a < math.pi else -1              # a 가 (0,π) 이면 +X(왼쪽)
            hem = hair_hem(phi, sx)
            if phi > .5:                                   # 옆·뒤 머리 끝은 가닥마다 길이가 조금씩 다르다(시트: 들쭉날쭉한 끝)
                hem -= (.016, .004, .011, 0.0)[j % 4]
            z = ztop - (ztop - hem) * u
            wx, cyk, ry = runner_body.head_ring(z, GR)         # 머리보다 한 겹 큰 같은 모양
            rf = min(1.0, max(0.0, (u - .4) / .3)); wx = max(wx, (H["W"] + GR) * .94 * rf); ry = max(ry, (H["Dh"] + GR) * .9 * rf)     # 턱선 쪽에서 좁아지지 않게(단발은 아래가 둥글게 넓다)
            o = (.014 + .05 * min(1.0, phi / .9)) * u ** 1.6 + .014 * (1 - sm_(.35, .6, phi))       # 앞머리는 한 겹 더 두껍게 얹혀 옆머리와 층이 진다                     # 밑단으로 갈수록 부풀어 둥근 단발 모양
            if k == NR - 1:
                o -= .014                                  # 끝은 안쪽으로 살짝 말린다
            wx, ry = wx + o, ry + o
            ring.append(Vector((wx * math.sin(a), cyk - ry * math.cos(a), z)))
        rings.append(ring)

    def mat_of(c):
        phi = abs(math.atan2(c.x, -(c.y - H["cy"])))
        return "maghair" if (c.z < hair_hem(phi, 1 if c.x > 0 else -1) + .026 and phi > .6) else "hair"
    p.rings("head", "hair", rings, top=Vector((0, H["cy"], ztop)), mat_of=mat_of, smooth=True)         # 시트는 각진 저폴리 결이라 면을 꺾어 보이게 둔다


base = Part("base", "body")
bb = bmesh.new(); bb.from_mesh(BODY.data)
base.take(bb, "skin")
hair_parts(base)
add(base)
BODY_OBJ = BODY          # 몸 메시는 base 조각이 대신하므로 아래에서 숨겨 지운다


# ───────── 상의: 목이 높은 민소매 크롭탑 ─────────
NOT_TORSO = ("head", "handl", "handr", "farl", "farr", "thighl", "thighr", "calfl", "calfr", "footl", "footr")


def part_top():
    p = Part("top", "crop")
    zlo = ZPEL + .21

    pl, pr = PL(1, (.10, ZSH + .03), (.14, ZSH - .14)), PL(-1, (-.10, ZSH + .03), (-.14, ZSH - .14))

    def pred(r, c, n):
        if r in NOT_TORSO: return False
        return zlo < c.z < ZCHIN and side_in(pl, c) and side_in(pr, c)     # 부위(뼈 가중치)가 아니라 위치로 골라야 어깨 경계가 들쭉날쭉하지 않다
    p.take(shell(pred, .010, (Z(zlo), Z(ZCHIN), pl, pr)), "cloth")
    return p


add(part_top())


# ───────── 하의: 반바지 + 벨트 + 왼쪽 허벅지 끈 ─────────
def part_bottom():
    p = Part("bottom", "shorts")
    z0, z1 = ZPEL + .025, ZPEL - .17

    def pred(r, c, n):
        return r in ("torso", "thighl", "thighr") and z1 < c.z < z0 and abs(c.x) < .3
    p.take(shell(pred, .012, (Z(z0), Z(z1))), "cloth")
    zb = ZPEL + .03
    p.take(shell(lambda r, c, n: r == "torso" and zb - .04 < c.z < zb + .02 and abs(c.x) < .3, .019, (Z(zb - .04), Z(zb + .02))), "dgray")        # 벨트
    p.box("pelvis", "gray", (0, -.115, zb - .01), (.06, .014, .045), bevel=.004)
    p.box("pelvis", "dgray", (0, -.122, zb - .01), (.03, .01, .022), bevel=.002)
    # 왼쪽 엉덩이 옆 회색 끈(시트 앞모습 오른쪽: 벨트에서 허벅지로 내려오는 끈)
    p.along("thigh_l", "gray", 0.0, .5, (1, -.55, 0), .012, .018, .012)
    p.along("thigh_l", "cyan", .05, .42, (1, -.55, 0), .02, .007, .006)
    # 오른쪽 허벅지 끈(시트 앞모습 왼쪽 다리)
    zs = ZPEL - .27
    p.take(shell(lambda r, c, n: r == "thighr" and zs - .018 < c.z < zs + .018, .017, (Z(zs - .018), Z(zs + .018))), "cloth")
    return p


add(part_bottom())


# ───────── 겉옷: 앞이 열린 크롭 재킷 + 오른쪽만 붙은 큰 부푼 소매 ─────────
def zarm(sfx, t):
    """윗팔 뼈를 따라 t(0=어깨, 1=팔꿈치)만큼 간 곳의 높이."""
    return bh("upperarm_" + sfx).z + (bt("upperarm_" + sfx).z - bh("upperarm_" + sfx).z) * t


def part_jacket():
    p = Part("jacket", "open")
    z0 = ZPEL + .27
    pl = PL(1, (.125, ZSH + .035), (.15, ZSH - .14))        # 왼쪽은 어깨 끝까지, 오른쪽은 소매가 이어받는다(시트: 왼쪽 어깨는 드러난다)
    pr = PL(-1, (-.115, ZSH + .04), (-.16, ZSH - .14))

    def pred(r, c, n):
        if r in NOT_TORSO: return False
        return z0 < c.z < ZSH + .035 and side_in(pl, c) and side_in(pr, c) and (n.y > 0 or abs(c.x) > .055)
    sp = bh("spine_03"); sL = (bt("spine_03") - sp).length
    dash = [("stripe", "spine_03", (0, -1, 0), sx * .08, .022, (ZSH - .112 - sp.z) / sL, (ZSH - .104 - sp.z) / sL, "cyan") for sx in (1, -1)]
    p.take(shell(pred, .026, (Z(z0), Z(ZSH + .035), pl, pr, X(.055), X(-.055))), "cloth2", dash)
    # 오른쪽 어깨 위 회색 덧판(시트: 어깨에 청회색 판)
    p.take(shell(lambda r, c, n: r not in NOT_TORSO and c.x < -.1 and c.x > -.215 and ZSH + .0 < c.z < ZSH + .06 and n.z > .2, lambda v: .06 + .01, (Z(ZSH), Z(ZSH + .06), X(-.1), X(-.215))), "dgray")
    # 선 깃: 목을 둘러 위로 벌어지는 높은 깃(앞은 열림)
    cy_ = bh("neck_01").y + .008; zb, zt = ZSH - .005, ZCHIN - .004      # neck_01 뼈는 목 가운데라 깃 바닥은 어깨선에서 잡는다
    rr = []
    for z, r in ((zb, .082), ((zb + zt) / 2, .084), (zt, .092)):
        rr.append([Vector((r * math.sin(a), cy_ - r * .95 * math.cos(a), z)) for a in [.55 + (2 * math.pi - 1.1) * j / 13 for j in range(14)]])
    p.rings("neck_01", "cloth", rr, closed=False)
    # 오른쪽 부푼 소매(재킷에 붙음): 어깨 덮개에서 팔꿈치 위까지
    ze = bh("lowerarm_r").z
    zs_top = ZSH + .04

    def off_r(v):                           # 어깨에서 팔꿈치 쪽 단까지 가운데가 크게 부푸는 풍선 소매
        t = min(1.0, max(0.0, (zs_top - v.co.z) / (zs_top - ze)))
        return .016 + .036 * math.sin(math.pi * min(1.0, t * 1.15)) ** .8
    p.take(shell(lambda r, c, n: r not in NOT_TORSO and not side_in(pr, c) and ze + .012 < c.z < zs_top,
                 off_r, (Z(ze + .012), Z(zs_top), pr)), "cloth")
    p.take(shell(lambda r, c, n: r == "farr" and ze - .05 < c.z < ze + .012, .026, (Z(ze - .05), Z(ze + .012))), "dgray")        # 소매 끝 단
    # 재킷 앞단에서 벨트로 내려오는 검은 끈 두 줄(시트)
    zb_ = ZPEL + .05
    for sx in (1, -1):
        p.take(shell(lambda r, c, n, sx=sx: r == "torso" and n.y < -.15 and zb_ < c.z < z0 + .012 and .082 < c.x * sx < .104, .007,
                     (Z(zb_), Z(z0 + .012), X(sx * .082), X(sx * .104))), "cloth")
    return p


add(part_jacket())


def part_sleeve():
    """왼쪽 윗팔에 따로 걸린 부푼 소매 토시(시트: 왼쪽은 어깨가 드러나고 소매만 팔 가운데에 떠 있다)."""
    p = Part("sleeve_l", "puff")
    zt_, zb_ = zarm("l", .3), zarm("l", .8)
    pa = PL(1, (.115, ZSH + .04), (.165, ZSH - .2))
    p.take(shell(lambda r, c, n: r not in NOT_TORSO and not side_in(pa, c) and zb_ < c.z < zt_, lambda v: .016 + .034 * math.sin(math.pi * min(1.0, max(0.0, (zt_ - v.co.z) / (zt_ - zb_)))) ** .8, (Z(zt_), Z(zb_), pa)), "cloth")
    p.take(shell(lambda r, c, n: r not in NOT_TORSO and not side_in(pa, c) and zb_ < c.z < zb_ + .03, .04, (Z(zb_ + .03), Z(zb_), pa)), "dgray")
    return p


add(part_sleeve())


# ───────── 부츠 ─────────
BOOT_Z = .245          # 부츠 윗단 높이(시트: 키의 14% 안팎의 발목 부츠, 눈으로 맞춘 값)


def part_boots():
    p = Part("boots", "platform")
    for sfx, s in SIDES:
        zt = BOOT_Z
        p.take(shell(lambda r, c, n, sfx=sfx: r in ("calf" + sfx, "foot" + sfx) and c.z < zt, .03, (Z(zt),)), "cloth")
        # 굽 높은 밑창(시안 밑줄)
        f = bh("foot_" + sfx); bl = bt("foot_" + sfx)
        p.box("foot_" + sfx, "cloth2", (f.x, (f.y + bl.y) / 2 - .02, .03), (.098, .27, .06), bevel=.012)
        p.box("foot_" + sfx, "cyan", (f.x, (f.y + bl.y) / 2 - .02, .006), (.104, .276, .012), bevel=0)
        p.box("foot_" + sfx, "cloth2", (f.x, f.y + .095, .035), (.1, .1, .07), bevel=.01)
    return p


add(part_boots())


# ───────── 팔 칸 ─────────
def glove(p, sfx, mat):
    p.take(shell(lambda r, c, n: r == "hand" + sfx, .007), mat)


def arm_stock(sfx, s):
    p = Part("arm_" + sfx, "stock")
    glove(p, sfx, "cloth")
    wz = bt("lowerarm_" + sfx)
    p.take(shell(lambda r, c, n: r == "farm" + sfx and (c - bt("lowerarm_" + sfx)).length < .07, .012), "dgray")        # 손목띠
    return p


def arm_cyber(sfx, s, blade=False):
    p = Part("arm_" + sfx, "blade" if blade else "cyber")
    ua, fa = "upperarm_" + sfx, "lowerarm_" + sfx
    out = (s, 0, 0)
    back = (0, 1, 0)
    paint = [("band", ua, .8, 1.0, "dgray"), ("band", fa, .0, .14, "dgray"), ("band", fa, .86, 1.0, "dgray"),
             ("stripe", ua, out, 0, .02, .45, .8, "cyan"),
             ("stripe", fa, out, 0, .026, .16, .84, "cyan"), ("stripe", fa, (0, -1, .1), 0, .014, .2, .8, "cyan"),
             ("stripe", fa, back, 0, .03, .2, .8, "gray"), ("stripe", fa, (0, -1, .1), 0, .035, .22, .8, "gray")]
    zc_ = zarm(sfx, .4)                    # 윗팔 위쪽은 소매·맨어깨라 사이버 팔은 그 아래부터
    p.take(shell(lambda r, c, n: (r == "uarm" + sfx and c.z < zc_) or r == "farm" + sfx, .017, (Z(zc_),)), "dgray", paint)
    glove(p, sfx, "dgray")
    p.sphere(fa, "dgray", tuple(bh(fa)), (.032, .032, .032), 8)
    if blade:
        h = bt(fa); d = (bt(fa) - bh(fa)).normalized(); up = Vector((0, 0, 1))
        bs = Matrix((d.cross(up).normalized(), d, up)).transposed()
        p.box(fa, "dgray", tuple(h + d * .03), (.045, .1, .03), basis=bs)
        p.box(fa, "cyan", tuple(h + d * .38), (.012, .6, .022), basis=bs, bevel=0)
    return p


for sfx, s in SIDES:
    add(arm_stock(sfx, s))
    add(arm_cyber(sfx, s))
add(arm_cyber("r", -1, blade=True))


# ───────── 다리 칸: 오른쪽 아랫다리만 사이버 ─────────
def skin_legs(variant):
    p = Part("skin_legs", variant)
    for sfx, s in SIDES:
        if variant == "stock":
            p.take(shell(lambda r, c, n, sfx=sfx: r == "calf" + sfx and c.z < BOOT_Z, .008, (Z(BOOT_Z),)), "cloth")             # 발목 양말
            continue
        if s == -1:
            continue                         # 시트: 앞모습 오른쪽 = 캐릭터 왼쪽 다리가 사이버
        ca = "calf_" + sfx
        front = (0, -1, 0)
        paint = [("stripe", ca, front, 0, .07, .12, .86, "gray"), ("stripe", ca, front, 0, .01, .14, .84, "cyan"),
                 ("stripe", ca, (1, 0, 0), 0, .011, .16, .9, "cyan"), ("stripe", ca, (0, 1, 0), 0, .06, .2, .86, "gray"),
                 ("band", ca, .0, .1, "gray"), ("band", ca, .9, 1.0, "dgray")]
        p.take(shell(lambda r, c, n: r == "calfl" and BOOT_Z - .012 < c.z < bh(ca).z - .035, .02, (Z(BOOT_Z - .012), Z(bh(ca).z - .035))), "dgray", paint)
        kz = bh(ca) + Vector((0, -(surface_r(ca, .0, .3, Vector((0, -1, 0))) + .022), -.045))
        p.hexplate(ca, "dgray", tuple(kz), .036, .03, squash=1.05)
    return p


for v in ("stock", "frame"):
    add(skin_legs(v))


# ───────── 귀 장치(시안 육각) ─────────
def chip_neonv():
    p = Part("chip", "neonv")
    ez = ZEYE - .012
    hx = runner_body.head_ring(ez, .016)[0] + .014 + .064 * .55 - .004; hy = runner_body.HEAD["cy"] + .012
    p.hexplate("head", "dgray", (hx, hy, ez), .034, .014, rot=(0, 0, math.pi / 2))
    p.hexplate("head", "cyan", (hx + .008, hy, ez), .02, .006, rot=(0, 0, math.pi / 2))
    return p


add(chip_neonv())

OBJS = [p.build() for p in PARTS]
bpy.data.objects.remove(BODY_OBJ)          # 원본 몸은 base 조각으로 대체됨
if args.save:
    bpy.ops.wm.save_as_mainfile(filepath=args.save)

# ───────── 동작 ─────────
P = RIG.pose.bones
REST = {pb.name: pb.bone.matrix_local.to_3x3() for pb in P}
for pb in P:
    pb.rotation_mode = "QUATERNION"
RIG.animation_data_create()
ARM_DROP = float(os.environ.get('NV_DROP', .4)); FORE = float(os.environ.get('NV_FORE', .32)); FING = float(os.environ.get('NV_FING', .5))           # 시트처럼 팔을 몸 쪽으로 내린다(몸은 A자 자세로 만들어져 있다)


def clear_pose():
    for pb in P:
        pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)


def rot(name, axis, ang):
    """세계 축(x=좌우 · y=앞뒤 · z=위아래, 기준 자세) 둘레로 뼈를 ang 만큼 돌린다. 이미 돌린 것에 이어서 쌓인다."""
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
        rot("clavicle_" + sfx, "Y", s * ARM_DROP * .25)


def gait(ph, leg=.5, arm=.45, knee=1.0, lean=0.0, bob=.03):
    arms_down()
    for sfx, o in (("l", 0.0), ("r", math.pi)):
        s_ = ph + o
        rot("thigh_" + sfx, "X", -leg * math.sin(s_))
        rot("calf_" + sfx, "X", knee * max(0.0, math.sin(s_ + 1.0)) + .05)
        rot("foot_" + sfx, "X", leg * math.sin(s_) * .3 - .05 * knee * max(0.0, math.sin(s_ + 1.0)))
        rot("upperarm_" + sfx, "X", arm * math.sin(s_))
        rot("lowerarm_" + sfx, "X", FORE - (.05 + .35 * max(0, -math.sin(s_)) + lean * .8))
    relax_hands()
    move("pelvis", (0, 0, -bob * abs(math.cos(ph)) + bob * .4))
    rot("pelvis", "Z", .08 * math.sin(ph))
    rot("spine_02", "Z", -.12 * math.sin(ph))
    rot("pelvis", "X", lean)
    rot("head", "Z", .04 * math.sin(ph))


def relax_hands():
    """손가락을 살짝 말아 쥔 편한 손(시트: 힘 뺀 손)."""
    for sfx in "lr":
        for fb in ("index", "middle", "ring", "pinky"):
            for k in (1, 2, 3):
                rot(f"{fb}_0{k}_{sfx}", "X", FING * (.6 + .2 * k))


def idle(ph):
    arms_down()
    rot("spine_03", "X", .02 * math.sin(ph))
    rot("head", "X", -.02 * math.sin(ph))
    rot("head", "Z", .05 * math.sin(ph))
    for sfx in "lr":
        rot("upperarm_" + sfx, "X", .03 * math.sin(ph + .5))
        rot("lowerarm_" + sfx, "X", FORE)
    relax_hands()
    move("pelvis", (0, 0, .004 * math.sin(2 * ph)))


ACTS = [make_action("idle", idle, 48), make_action("walk", lambda ph: gait(ph, .5, .45, .9, .0, .03), 24),
        make_action("run", lambda ph: gait(ph, .85, .8, 1.5, -.18, .05), 18)]
clear_pose()
RIG.animation_data.action = ACTS[1]
if os.environ.get("RUNNER_DEBUG"):
    RIG.animation_data.action = ACTS[0]; sc.frame_set(1); bpy.context.view_layer.update()
    print("slot", RIG.animation_data.action_slot, flush=True)
    dg = bpy.context.evaluated_depsgraph_get(); ob0 = OBJS[0]; ev = ob0.evaluated_get(dg).to_mesh()
    worst = sorted(((ev.vertices[i].co - ob0.data.vertices[i].co).length, i) for i in range(len(ev.vertices)))[-5:]
    for d, i in worst:
        print("DBG worst", round(d, 3), i, [(ob0.vertex_groups[g.group].name, round(g.weight, 2)) for g in ob0.data.vertices[i].groups], flush=True)
    for n in ("pelvis", "thigh_l", "thigh_r", "calf_l", "upperarm_l", "lowerarm_l", "hand_l", "spine_03", "head"):
        pb = P[n]; print("DBG", n, [round(x, 3) for x in pb.rotation_quaternion], [round(x, 3) for x in pb.location], flush=True)

# ───────── 내보내기 ─────────
if not args.no_glb:
    export_glb(os.path.join(OUT, "runner.glb"), [RIG] + OBJS, anim=True, extras=True)


def show(slots):
    """slots: {칸: 변형}. 없는 칸은 숨긴다. 칸 = 조각(시트 아래쪽 '파츠 분해'처럼 따로)."""
    for ob in OBJS:
        sl, var = ob["nv_slot"], ob["nv_variant"]
        key = {"skin_legs": "legs"}.get(sl, sl)
        on = sl == "base" and slots.get("base", True) or (sl != "base" and slots.get(key) == var)
        ob.hide_render = not on; ob.hide_viewport = not on


CONF = {   # ref = 시트 그림 그대로(양팔 사이버, 왼쪽 윗팔 소매, 왼쪽 아랫다리 사이버), aug = 더 개조한 모습
    "ref": {"arm_l": "cyber", "arm_r": "cyber", "sleeve_l": "puff", "top": "crop", "bottom": "shorts", "jacket": "open", "boots": "platform", "legs": "frame", "chip": "neonv"},
    "aug": {"arm_l": "cyber", "arm_r": "blade", "sleeve_l": "puff", "top": "crop", "bottom": "shorts", "jacket": "open", "boots": "platform", "legs": "frame", "chip": "neonv"},
    "body": {"arm_l": "stock", "arm_r": "stock", "legs": "stock", "chip": "neonv"},
    "p_jacket": {"base": False, "jacket": "open"}, "p_sleeve": {"base": False, "sleeve_l": "puff"}, "p_top": {"base": False, "top": "crop"}, "p_bottom": {"base": False, "bottom": "shorts"},
    "p_boots": {"base": False, "boots": "platform"}, "p_armL": {"base": False, "arm_l": "stock"}, "p_armR": {"base": False, "arm_r": "cyber"},
    "p_blade": {"base": False, "arm_r": "blade"}, "p_legs": {"base": False, "legs": "frame"}, "p_chip": {"base": False, "chip": "neonv"},
    "p_base": {},
}
# 파츠 분해 렌더에서 각 조각을 비추는 위치: (보는 점, 거리)
views = [v for v in args.views.split(",") if v]
if views:
    STU = args.studio
    if args.quick:
        sc.render.engine = "BLENDER_WORKBENCH"
        sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "MATERIAL"; sc.display.shading.show_cavity = False
        sc.render.resolution_x, sc.render.resolution_y = args.w, args.h
        sc.view_settings.view_transform = "Standard"
        sc.world = bpy.data.worlds.new("w"); sc.world.color = (.96, .96, .98) if STU else (.05, .05, .1)
    else:
        if STU:
            sky_world(sc, zenith=(0.96, 0.96, 0.98), horizon=(0.96, 0.96, 0.98), strength=0.55)
        else:
            sky_world(sc, zenith=(0.01, 0.012, 0.05), horizon=(0.10, 0.10, 0.28), strength=1.0)
        setup_cycles(sc, args.w, args.h, args.samples)
        boost_emission(1.6 if STU else 3.0)

        def area(name, loc, col, e, size=1.2):
            ld = bpy.data.lights.new(name, "AREA"); ld.energy = e; ld.color = col; ld.size = size
            lo = bpy.data.objects.new(name, ld); lo.location = loc; sc.collection.objects.link(lo)
            lo.rotation_euler = (Vector((0, 0, .9)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        if STU:
            area("key", (1.5, -3.5, 2.6), (1, 1, 1), 380, 3.0); area("fill", (-2.5, -2.0, 1.5), (1, .95, 1), 150, 3.0); area("back", (0, 3.0, 2.5), (1, 1, 1), 150, 3.0)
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
           "head": ((0.35, -1.5, 1.66), (0, 0, 1.58), 85), "arm": ((-1.2, -1.7, 1.2), (-.3, -.1, 1.2), 85), "leg": ((1.2, -1.7, .45), (-.15, 0, .38), 85)}
    for v in views:
        conf, ang = v.rsplit("_", 1)
        show(CONF[conf])
        RIG.animation_data.action = ACTS[0]; sc.frame_set(1)
        if ang == "close":          # 파츠 분해: 보이는 조각을 꽉 차게
            pts = [ob.matrix_world @ Vector(c) for ob in OBJS if not ob.hide_render for c in ob.bound_box]
            lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))); hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
            ctr = (lo + hi) / 2; ext = max((hi.x - lo.x) * args.h / args.w, hi.z - lo.z, .25) * 1.12
            dist = ext * 85 / 36          # 센서 36 mm 는 더 긴 변에 걸린다(세로 그림 기준)
            cam = camera("cam_" + v, (ctr.x, ctr.y - dist, ctr.z), tuple(ctr), 85)
        else:
            cam = camera("cam_" + v, CAM[ang][0], CAM[ang][1], CAM[ang][2])
        sc.camera = cam
        sc.render.filepath = os.path.join(OUT, f"render_runner_{'s_' if STU else ''}{v}.png")
        t = time.time(); bpy.ops.render.render(write_still=True)
        print("render", v, round(time.time() - t), "s", flush=True)
