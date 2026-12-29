"""러너를 깎는 도구 모음(build_runner_sheet.py 가 쓴다).

왜: 사람 몸 모델에 옷을 입히는 방식(runner_body.py)은 시트의 윤곽과 계속 어긋났다. 그래서 시트의 앞·옆·뒤 그림에서 잰 치수로
    단면(고리)을 쌓아 형태를 바로 깎는다. 색은 작은 색표 그림 한 장(팔레트)에서 고르고, 면마다 밝기 세 단계 중 하나를 칠해
    만화처럼 평평하게 보이게 한다. 무늬(시안 선·주머니·판)는 앞/옆/뒤에서 비춘 자리에 얇은 조각을 붙인다.

좌표: 시트 그림의 픽셀을 그대로 쓴다. X = 앞모습 가로(오른쪽 = 캐릭터의 왼쪽), Y = 옆모습 가로(왼쪽 = 앞), y = 그림 세로(아래로 커짐).
    S 를 곱해 미터로 바꾼다. 러너는 -Y 를 본다.
"""
import math, os
import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

CX, CXB, CYS, GROUND = 194.5, 622.0, 412.0, 656.5     # 앞모습 중심, 뒷모습 중심, 옆모습 기준(목 뒤), 바닥 줄
S = 1.72 / 636.0                                       # 픽셀 → 미터(머리끝 20.5 ~ 바닥 656.5 = 1.72 m)


def P3(x, sy, y):
    """시트 픽셀(앞 x, 옆 x, 세로 y) → 미터 좌표"""
    return Vector(((x - CX) * S, (sy - CYS) * S, (GROUND - y) * S))


# ───────── 색표 ─────────
# 값은 시트에서 잰 색을 게임 조명 아래에서도 보이게 조금 밝힌 것. 천은 (그늘, 보통, 밝음) 세 단계
RAMP = {
    "skin": ((192, 150, 167), (220, 182, 195), (228, 192, 204)),
    "jacket": ((33, 31, 46), (46, 44, 63), (58, 56, 78)),
    "top": ((21, 20, 30), (31, 29, 42), (38, 36, 52)),
    "shorts": ((24, 23, 34), (35, 33, 48), (43, 41, 59)),
    "boot": ((24, 23, 34), (36, 34, 49), (47, 45, 64)),
    "glove": ((26, 25, 36), (42, 39, 57), (58, 56, 80)),
    "frame": ((29, 29, 44), (48, 49, 72), (63, 64, 93)),
    "grey": ((58, 58, 86), (84, 85, 120), (112, 113, 152)),
    "plate": ((112, 146, 196), (142, 182, 230), (176, 206, 243)),
    "white": ((150, 154, 196), (184, 188, 226), (206, 210, 240)),
    "inner": ((15, 14, 22), (19, 18, 27), (24, 23, 34)),
}
HAIR_TOP, HAIR_LIT, HAIR_LOW, HAIR_TIP = (45, 41, 61), (52, 48, 70), (38, 35, 53), (206, 40, 205)
KEYS = list(RAMP)
CUT = {"skin": (.01, .995), "jacket": (.04, .985), "top": (.04, .995), "shorts": (.04, .985), "boot": (.04, .985)}                             # (그늘/보통 경계, 보통/밝음 경계) — 피부는 거의 한 색. 나머지는 아래 기본값
CUT0 = (.34, .90)
PW, PH = 256, 128                                      # 왼쪽 128: 색마다 한 줄(가로 = 면 방향의 밝기 0~1, 계단 세 칸), 오른쪽: 머리카락 그라데이션 3줄


def make_palette(path, glow=None):
    """glow(색 이름) → 배율을 주면 '스스로 내는 빛' 색표(같은 자리, 어두운 색)를 만든다. 게임이 빛 재질의 세기를 1.8배로 키우므로 색 자체를 낮춰 둔다"""
    im = bpy.data.images.new("runner_glow" if glow else "runner_palette", PW, PH)
    px = [0.0] * (PW * PH * 4)

    def put(x, y, c, key="hair"):
        i = (y * PW + x) * 4
        if glow: c = [255 * (v / 255) * glow(key) ** (1 / 2.2) for v in c]
        px[i:i + 4] = [c[0] / 255, c[1] / 255, c[2] / 255, 1.0]
    for n, k in enumerate(KEYS):
        lo, hi = CUT.get(k, CUT0)
        for y in range(11):
            for x in range(128):
                put(x, n * 11 + y, RAMP[k][0 if x / 127 < lo else 2 if x / 127 > hi else 1], k)
    for row, base in ((0, HAIR_TOP), (1, HAIR_LIT), (2, HAIR_LOW)):
        for y in range(16):
            for x in range(128):
                t = x / 127
                g = 0 if t < .45 else ((t - .45) / .55) ** 1.25
                put(128 + x, row * 16 + y, tuple(a + (b - a) * g for a, b in zip(base, HAIR_TIP)))
    im.pixels = px
    im.filepath_raw = path; im.file_format = "PNG"; im.save()
    return path


def uv_of(key, s):
    """s: 0(그늘)~1(밝음). 부드러운 면은 꼭짓점마다 s 가 달라 색 경계가 매끈한 선으로 그려진다"""
    return ((3 + 121 * max(0.0, min(1.0, s))) / PW, (KEYS.index(key) * 11 + 5.5) / PH)


def tone_s(key, tone):
    lo, hi = CUT.get(key, CUT0); return (lo / 2, (lo + hi) / 2, (1 + hi) / 2)[tone]


def uv_hair(t, tone):
    return ((128 + 2 + 123 * max(0.0, min(1.0, t))) / PW, ({1: 0, 2: 1, 0: 2}[tone] * 16 + 8) / PH)


# ───────── 모양 ─────────
LIGHT = Vector((-.35, -.75, .62)).normalized()         # 면 밝기를 고르는 빛 방향(왼쪽 위 앞 — 시트와 같게)


def sgnpow(v, p):
    return math.copysign(abs(v) ** p, v)


def ss(t):
    t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)


class Part:
    """조각 하나(= glb 노드 하나). 꼭짓점·면·면 색·뼈 가중치를 모은다."""
    def __init__(self, slot, variant):
        self.name = f"slot_{slot}_{variant}"; self.slot, self.variant = slot, variant
        self.base = None                                      # 조각을 얹을 바탕(없으면 지금까지 만든 전부)
        self.v, self.w, self.f, self.fc = [], [], [], []       # 위치, 가중치 dict, 면(번호들), 면 정보(재질, 색, 부드럽게, 외곽선, [uv])

    def freeze(self):
        """지금까지의 모양을 바탕으로 굳힌다 — 이후 patch 의 h 는 모두 이 바탕에서 잰 높이라, 겹친 판끼리 층이 지거나 찢어지지 않는다"""
        b = Part("base", "x"); b.v, b.w, b.f = list(self.v), list(self.w), list(self.f); self.base = b; return b

    def add(self, verts, faces, col, w, mat="toon", smooth=False, outline=True, uvs=None, tone=None):
        """verts: Vector 목록(미터), w: 위치 → {뼈: 값} 함수. col: 색 이름, tone: 밝기 고정(없으면 면 방향으로)"""
        o = len(self.v)
        self.v += [Vector(p) for p in verts]; self.w += [w(p) for p in verts]
        for i, f in enumerate(faces):
            c = col(i) if callable(col) else col
            self.f.append(tuple(o + k for k in f))
            self.fc.append((mat, c, smooth, outline, [uvs[k] for k in f] if uvs else None, tone))
        return range(o, len(self.v))

    # 고리(단면)를 쌓아 만든 통 ---------------------------------------------------------------
    def loft(self, rings, col, w, N=16, caps=(True, True), smooth=False, off=0.0, grow=0.0, mat="toon", outline=True, jitter=0.0, tone=None):
        """rings: (x, sy, y, a, b[, n, tx, ty]) 픽셀. a=가로 반폭, b=앞뒤 반폭, n=네모난 정도(2=타원), tx/ty=고리 기울기(가장자리에서 y 가 얼마나 내려가는지)"""
        vs, fs = [], []
        for r_i, r in enumerate(rings):
            x, sy, y, a, b = r[:5]; n = r[5] if len(r) > 5 else 2.2; tx = r[6] if len(r) > 6 else 0; ty = r[7] if len(r) > 7 else 0
            a += grow; b += grow
            for i in range(N):
                ph = 2 * math.pi * (i + off) / N
                dx, dy = sgnpow(math.sin(ph), 2 / n), -sgnpow(math.cos(ph), 2 / n)
                j = 1 + jitter * math.sin(i * 12.9898 + r_i * 78.233) if jitter else 1
                vs.append(P3(x + a * dx * j, sy + b * dy * j, y + tx * dx + ty * dy))
        R = len(rings)
        for r in range(R - 1):
            for i in range(N):
                k = (i + 1) % N
                fs.append((r * N + i, r * N + k, (r + 1) * N + k, (r + 1) * N + i))
        if caps[0]: fs.append(tuple(range(N))[::-1])
        if caps[1]: fs.append(tuple((R - 1) * N + i for i in range(N)))
        fs = self._outward(vs, fs, rings, N)
        self.add(vs, fs, col, w, mat, smooth, outline, tone=tone)
        return self

    @staticmethod
    def _outward(vs, fs, rings, N):
        tot = 0
        for r in range(len(rings) - 1):
            c = sum((vs[r * N + i] + vs[(r + 1) * N + i] for i in range(N)), Vector()) / (2 * N)
            for f in fs[r * N:(r + 1) * N]:
                a, b, d = vs[f[0]], vs[f[1]], vs[f[2]]; tot += (b - a).cross(d - a).dot(Vector(((a + d) / 2 - c).xy.to_3d()))
        return fs if tot > 0 else [t[::-1] for t in fs]

    # 앞이 열린 두께 있는 껍데기(재킷·깃) -------------------------------------------------------
    def shell(self, rings, col, w, N=18, thick=2.0, inner="inner", smooth=False, outline=True):
        """rings: (x, sy, y함수 또는 값, a, b, n, ph0, ph1) — ph 는 도(0=앞, +는 캐릭터 왼쪽, 180=뒤). ph0→ph1 로 감싼다"""
        out, inn = [], []
        for r in rings:
            x, sy, y, a, b, n, p0, p1 = r
            for i in range(N + 1):
                d = p0 + (p1 - p0) * i / N; ph = math.radians(d)
                dx, dy = sgnpow(math.sin(ph), 2 / n), -sgnpow(math.cos(ph), 2 / n)
                yy = y(d) if callable(y) else y
                out.append(P3(x + a * dx, sy + b * dy, yy)); inn.append(P3(x + (a - thick) * dx, sy + (b - thick) * dy, yy))
        M, R = N + 1, len(rings); K = len(out); vs = out + inn; fo, fi, rim = [], [], []
        for r in range(R - 1):
            for i in range(N):
                q = (r * M + i, r * M + i + 1, (r + 1) * M + i + 1, (r + 1) * M + i)
                fo.append(q); fi.append(tuple(K + k for k in q[::-1]))
        for i in range(N):
            rim.append((i + 1, i, K + i, K + i + 1)); e = (R - 1) * M; rim.append((e + i, e + i + 1, K + e + i + 1, K + e + i))
        for r in range(R - 1):
            rim.append((r * M, (r + 1) * M, K + (r + 1) * M, K + r * M)); a_, b_ = r * M + N, (r + 1) * M + N; rim.append((b_, a_, K + a_, K + b_))
        f = fo[len(fo) // 2]; a, b, c = (vs[k] for k in f[:3]); ctr = P3(rings[0][0], rings[0][1], 0); m = (a + b + c) / 3
        nn = (b - a).cross(c - a); d = m - ctr; d.z = 0
        if nn.dot(d) < 0:
            fo, fi, rim = [[t[::-1] for t in l] for l in (fo, fi, rim)]
        n1, n2 = len(fo), len(fi)
        self.add(vs, fo + fi + rim, lambda i: (col if i < n1 else inner if i < n1 + n2 else col), w, "toon", smooth, outline)
        return self

    # 상자 막대 / 납작한 판 -------------------------------------------------------------------
    def bar(self, p0, p1, wd, dp, col, w, mat="toon", side=(1, 0, 0), taper=1.0, outline=True, tone=None):
        """p0→p1(픽셀 3개짜리) 을 잇는 네모 막대. wd=side 방향 폭, dp=그와 직각 두께"""
        a, b = P3(*p0), P3(*p1); d = (b - a).normalized(); sx = Vector(side); sx = (sx - d * sx.dot(d)).normalized(); up = d.cross(sx)
        vs = []
        for c, k in ((a, 1.0), (b, taper)):
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                vs.append(c + sx * i * wd * S * k / 2 + up * j * dp * S * k / 2)
        fs = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        fs = _fix(vs, fs)
        self.add(vs, fs, col, w, mat, False, outline, tone=tone)
        return self

    def slab(self, ctr, normal, up, poly, h, col, w, mat="toon", bevel=0.0, outline=True, tone=None):
        """ctr(픽셀 3개) 에 normal 을 바라보는 다각형 판. poly 는 (가로, 세로) 픽셀, h 두께"""
        c = P3(*ctr); n = Vector(normal).normalized(); u = Vector(up); u = (u - n * u.dot(n)).normalized(); r = u.cross(n)
        k = len(poly); vs = [c + (r * x + u * z) * S for x, z in poly] + [c + n * h * S + (r * x * (1 - bevel) + u * z * (1 - bevel)) * S for x, z in poly]
        fs = [tuple(range(k))[::-1], tuple(k + i for i in range(k))] + [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)]
        self.add(vs, _fix(vs, fs), col, w, mat, False, outline, tone=tone)
        return self

    # 비춘 자리에 붙이는 얇은 조각 -------------------------------------------------------------
    def patch(self, quads, view, col, mat="toon", h=1.0, nu=None, nv=None, base=None, axis=None, tone=None, outline=False):
        """quads: 네 점짜리 목록(위왼쪽, 위오른쪽, 아래오른쪽, 아래왼쪽). view: front(앞 px) back(뒷모습 px) left/right(옆모습 px) ring(각도, y).
        base 조각(없으면 자기 자신)에 빛을 쏘아 닿은 면 위 h 픽셀에 얹는다. 가중치는 닿은 면에서 물려받는다."""
        T = base or self.base or self
        tree = BVHTree.FromPolygons(T.v, T.f)
        if isinstance(quads[0][0], (int, float)): quads = [quads]
        for q in quads:
            L = lambda a, b: math.hypot((a[0] - b[0]) * (.6 if view == 'ring' else 1), a[1] - b[1])
            nu, nv = max(1, math.ceil(max(L(q[0], q[1]), L(q[3], q[2])) / 3.4)), max(1, math.ceil(max(L(q[0], q[3]), L(q[1], q[2])) / 5.5))
            vs, ws, ok = [], [], []
            for lift in (h, -0.6):
                for j in range(nv + 1):
                    for i in range(nu + 1):
                      for pull in range(11):
                        u, v = .5 + (i / nu - .5) * (1 - pull * .06), .5 + (j / nv - .5) * (1 - pull * .02)
                        A = [(1 - u) * a + u * b for a, b in zip(q[0], q[1])]; B = [(1 - u) * a + u * b for a, b in zip(q[3], q[2])]
                        p = [(1 - v) * a + v * b for a, b in zip(A, B)]
                        if view == "front": o, d = P3(p[0], CYS, p[1]) + Vector((0, -2, 0)), Vector((0, 1, 0))
                        elif view == "back": o, d = P3(CX - (p[0] - CXB), CYS, p[1]) + Vector((0, 3, 0)), Vector((0, -1, 0))
                        elif view == "left": o, d = P3(CX, p[0], p[1]) + Vector((3, 0, 0)), Vector((-1, 0, 0))
                        elif view == "right": o, d = P3(CX, p[0], p[1]) + Vector((-3, 0, 0)), Vector((1, 0, 0))
                        else:
                            ax = axis(p[1]) if callable(axis) else axis; ph = math.radians(p[0]); d = Vector((-math.sin(ph), math.cos(ph), 0)); o = P3(ax[0], ax[1], p[1]) - d * .35
                        hit, nrm, fi, dist = tree.ray_cast(o, d)
                        if hit is not None or pull == 10: break
                      if hit is None: vs.append(o); ws.append({}); ok.append(False)
                      else: vs.append(hit - d * lift * S); ok.append(True); ws.append(_blend(T, fi, hit))
            M = nu + 1; K = M * (nv + 1); fs = []
            for j in range(nv):
                for i in range(nu):
                    f = (j * M + i, j * M + i + 1, (j + 1) * M + i + 1, (j + 1) * M + i)
                    if all(ok[k] for k in f): fs.append(f)
            if not fs: print("patch 빗나감", view, q); continue
            edge = {}
            for f in fs:
                for a, b in zip(f, f[1:] + f[:1]): edge[(a, b)] = 1
            sk = [(b, a, K + a, K + b) for (a, b) in edge if (b, a) not in edge]
            nn = sum(((vs[f[1]] - vs[f[0]]).cross(vs[f[2]] - vs[f[0]]) + (vs[f[2]] - vs[f[0]]).cross(vs[f[3]] - vs[f[0]]) for f in fs), Vector())
            allf = fs + sk
            if nn.dot(-d) < 0: allf = [t[::-1] for t in allf]
            used = sorted({k for f in allf for k in f}); mp = {k: i for i, k in enumerate(used)}
            wl = iter([ws[k] for k in used])
            self.add([vs[k] for k in used], [tuple(mp[k] for k in f) for f in allf], col, lambda p: next(wl), mat, True, outline, tone=tone)
        return self

    # 블렌더 물체로 ---------------------------------------------------------------------------
    def build(self, mats, rig, line=0.5):
        """mats: 이름 → 재질. line: 외곽선 두께(픽셀)"""
        order = ["toon", "neon_c", "neon_m", "chip_gem", "outline"]
        vs, faces, info = [tuple(p) for p in self.v], list(self.f), list(self.fc)
        # 외곽선: 겉으로 조금 부풀리고 뒤집은 겉껍질(뒷면 숨김과 함께 쓰면 테두리만 보인다)
        nrm = [Vector() for _ in self.v]
        for f, c in zip(self.f, self.fc):
            if not c[3]: continue
            p = [self.v[k] for k in f]; n = sum(((p[i] - p[0]).cross(p[i + 1] - p[0]) for i in range(1, len(p) - 1)), Vector())
            if n.length > 0:
                n.normalize()
                for k in f: nrm[k] += n
        o = len(vs); need = {}
        for f, c in zip(self.f, self.fc):
            if not c[3]: continue
            for k in f:
                if k not in need:
                    need[k] = o + len(need)
        src = list(need)
        vs += [tuple(self.v[k] + (nrm[k].normalized() if nrm[k].length > 1e-6 else Vector()) * line * S) for k in src]
        for f, c in zip(self.f, self.fc):
            if c[3]: faces.append(tuple(need[k] for k in f[::-1])); info.append(("outline", None, True, False, None, None))
        me = bpy.data.meshes.new(self.name); me.from_pydata(vs, [], faces); me.update()
        used = [m for m in order if any(i[0] == m for i in info)]
        for m in used: me.materials.append(mats[m])
        uv = me.uv_layers.new(name="UVMap").data
        FN = [p.normal.copy() for p in me.polygons]; near = {}
        for i, f in enumerate(self.f):
            for k in f: near.setdefault(k, []).append(i)
        for pi, (p, (m, c, sm, _, fuv, tone)) in enumerate(zip(me.polygons, info)):
            p.material_index = used.index(m); p.use_smooth = sm
            if m != "toon": continue
            for n_, li in enumerate(p.loop_indices):
                if fuv: uv[li].uv = fuv[n_]; continue
                if tone is not None: uv[li].uv = uv_of(c, tone_s(c, tone)); continue
                n = FN[pi]
                if sm: n = sum((FN[q] * me.polygons[q].area for q in near[p.vertices[n_]] if FN[q].dot(n) > .6), Vector()).normalized()
                uv[li].uv = uv_of(c, .5 + .5 * n.dot(LIGHT))
        ob = bpy.data.objects.new(self.name, me); bpy.context.scene.collection.objects.link(ob)
        W = self.w + [self.w[k] for k in src]; groups = {}
        for i, wd in enumerate(W):
            tot = sum(wd.values()) or 1
            for b, x in wd.items():
                if x / tot > .004: groups.setdefault(b, {}).setdefault(round(x / tot, 3), []).append(i)
        for b, d in groups.items():
            g = ob.vertex_groups.new(name=b)
            for x, ids in d.items(): g.add(ids, x, "REPLACE")
        ob.parent = rig; md = ob.modifiers.new("arm", "ARMATURE"); md.object = rig
        ob["nv_slot"], ob["nv_variant"] = self.slot, self.variant
        return ob


def _fix(vs, fs):
    c = sum(vs, Vector()) / len(vs); out = []
    for f in fs:
        a, b, d = (vs[k] for k in f[:3]); m = sum((vs[k] for k in f), Vector()) / len(f)
        out.append(f if (b - a).cross(d - a).dot(m - c) > 0 else f[::-1])
    return out


def _blend(T, fi, p):
    ks = T.f[fi]; tot, out = 0, {}
    for k in ks:
        x = 1 / ((T.v[k] - p).length + 1e-4) ** 2; tot += x
        for b, v in T.w[k].items(): out[b] = out.get(b, 0) + x * v
    return {b: v / tot for b, v in out.items()}


# ───────── 뼈 가중치 ─────────
def rigid(bone):
    return lambda p: {bone: 1.0}


def chain(joints, blend):
    """joints: [(뼈, 시작점 픽셀3)…, (None, 끝점)] — 점을 뼈줄에 내려 앞뒤 뼈를 blend 픽셀 폭으로 부드럽게 섞는다. blend 는 값 또는 관절별 목록"""
    pts = [P3(*j[1]) for j in joints]; names = [j[0] for j in joints[:-1]]
    acc = [0.0]
    for a, b in zip(pts, pts[1:]): acc.append(acc[-1] + (b - a).length)

    def w(p):
        best, s = 1e9, 0
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            d = b - a; t = max(0 if i else -9, min(1 if i < len(pts) - 2 else 9, (p - a).dot(d) / d.length_squared)); q = (a + d * t - p).length
            if q < best - 1e-9: best, s = q, acc[i] + t * d.length
        out = {names[0]: 1.0}
        for i in range(1, len(names)):
            r = (blend[i - 1] if isinstance(blend, (list, tuple)) else blend) * S; k = ss((s - acc[i] + r) / (2 * r))
            if k <= 0: break
            for b in out: out[b] *= 1 - k
            out[names[i]] = out.get(names[i], 0) + k
        return {b: v for b, v in out.items() if v > 1e-3}
    return w


# ───────── 두 러너(여자·남자)가 같이 쓰는 것 ─────────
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


def melt(src, seam, voxel=.0024, smooth=7, tris=11000):
    """겹쳐 놓은 통들을 한 겹의 매끈한 살로. 어깨·골반처럼 통이 만나는 곳(seam(가운데서 옆으로, 세로 y) = 참)은 더 많이 문질러 이음새를 없앤다"""
    def run(me, *mods):
        ob = bpy.data.objects.new("flesh", me); bpy.context.scene.collection.objects.link(ob)
        for t, kw in mods:
            m = ob.modifiers.new(t, t)
            for k, v in kw.items(): setattr(m, k, v)
        bm = bmesh.new(); bm.from_mesh(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data); bpy.data.objects.remove(ob); return bm
    me = bpy.data.meshes.new("flesh"); me.from_pydata([tuple(v) for v in src.v], [], src.f)
    bm = run(me, ("REMESH", dict(mode="VOXEL", voxel_size=voxel)), ("SMOOTH", dict(factor=.5, iterations=smooth)), ("TRIANGULATE", {}))
    px = lambda v: (abs(v.co.x / S), GROUND - v.co.z / S)
    join = [v for v in bm.verts if seam(*px(v))]
    for _ in range(45): bmesh.ops.smooth_vert(bm, verts=join, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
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


def sway(OBJS, name, parents, bones, part):
    """자락 쪽 점을 흔들리는 뼈로 나눠 묶는다. part(x, sy, y) → (흔들릴 정도 0~1, 왼, 오른, 뒤 몫)"""
    o = next(o for o in OBJS if o.name.startswith(name)); g = {b: o.vertex_groups.get(b) or o.vertex_groups.new(name=b) for b in bones}; idx = {o.vertex_groups[p].index: o.vertex_groups[p] for p in parents if p in o.vertex_groups}
    for v in o.data.vertices:
        x, sy, y = v.co.x / S, CYS + v.co.y / S, GROUND - v.co.z / S; k, *w = part(x, sy, y)
        if k <= .02: continue
        have = [(e.group, e.weight) for e in v.groups if e.group in idx]; t = sum(a for _, a in have) * k
        for gi, a in have: idx[gi].add([v.index], a * (1 - k), "REPLACE")
        w = [a if a > .12 else 0 for a in w]; n = sum(w) or 1
        for b, a in zip(bones, w):
            if a: g[b].add([v.index], t * a / n, "REPLACE")


def sheet_views(sc, views, px, flat, name, tail=""):
    """시트와 같은 크기의 평행 투영으로 찍는다(겹쳐 비교하려고)"""
    from nv_common import OUT, sky_world, setup_cycles, camera
    if not views: return
    k = px; W_, H_ = 260, 660
    sc.render.resolution_x, sc.render.resolution_y = int(W_ * k), int(H_ * k); sc.view_settings.view_transform = "Standard"
    sc.world = bpy.data.worlds.new("w")
    if flat:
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
        sc.render.filepath = os.path.join(OUT, f"{name}{v}{tail}.png"); bpy.ops.render.render(write_still=True)
