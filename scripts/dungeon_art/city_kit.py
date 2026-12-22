"""도시 부품 상자 — 길 표시·연석·고가 도로·건물 입체·가게 앞면·간판·노점·사람·자동차.

왜: 사이버펑크 2077 벤치마킹(사용자 2026-12-22)에서 가장 크게 모자랐던 것이 '눈높이의 거리'였다. 건물은 상자, 길은 거울, 사람은 말뚝이었다.
    build_city.py 가 어디에 놓을지를 정하고, 이 파일은 하나를 어떻게 만드는지만 안다.
크기 값은 실물 어림(차로 3.4 m, 점자 없는 인도 연석 14 cm 등)이고, 따로 적지 않은 것은 렌더를 보고 맞춘 값(근거 없음).
재질 이름 규칙: 'fac_*'·'conc'·'skel' 로 땅에 닿는 세로 면은 게임에서 벽이 된다(scripts/dungeon/build_city_data.py).
    그래서 지나다닐 수 있어야 하는 작은 물건(가로등·노점·사람·차)은 다른 이름의 재질로만 만든다.
"""
import math
import shapely
import shapely.ops
from shapely.geometry import Polygon, Point, LineString
from shapely.geometry.polygon import orient
from mathutils import Vector
import nv_street as NS
import nv_textures as NT

FL = NT.WIN_H            # 한 층 높이(m)


# ───────── 기본 ─────────
def region(mb, mat, g, z, scale):
    """구멍 있는 땅 조각(길·인도)을 삼각형으로 깐다."""
    b = mb._b(mat); uvl = b.loops.layers.uv.active
    for p in (g.geoms if hasattr(g, "geoms") else [g]):
        if p.geom_type != "Polygon" or p.area < .05:
            continue
        for t in shapely.constrained_delaunay_triangles(p).geoms:
            c = list(orient(t, 1.0).exterior.coords)[:3]
            f = b.faces.new([b.verts.new((x, y, z)) for x, y in c])
            for l in f.loops:
                l[uvl].uv = (l.vert.co.x / scale, l.vert.co.y / scale)


def slab(mb, mat, a, b, n, z, th, out, base=0.0, caps=True):
    """벽 변 a→b 에서 n 쪽으로 out m 튀어나온 가로 턱(앞·위·아래)."""
    A, B = (a[0] + n[0] * base, a[1] + n[1] * base), (b[0] + n[0] * base, b[1] + n[1] * base)
    C, D = (a[0] + n[0] * out, a[1] + n[1] * out), (b[0] + n[0] * out, b[1] + n[1] * out)
    mb.quad(mat, [(*C, z), (*D, z), (*D, z + th), (*C, z + th)])
    mb.quad(mat, [(*C, z + th), (*D, z + th), (*B, z + th), (*A, z + th)])
    mb.quad(mat, [(*A, z), (*B, z), (*D, z), (*C, z)])
    if caps:
        mb.quad(mat, [(*A, z), (*C, z), (*C, z + th), (*A, z + th)])
        mb.quad(mat, [(*D, z), (*B, z), (*B, z + th), (*D, z + th)])


def fin(mb, mat, p, t, n, w, out, z0, z1):
    """벽에 세로로 선 지느러미(두 옆 + 앞). p = 벽 위 점, t = 벽 방향, n = 바깥."""
    h = w / 2
    a, b = (p[0] - t[0] * h, p[1] - t[1] * h), (p[0] + t[0] * h, p[1] + t[1] * h)
    c, d = (a[0] + n[0] * out, a[1] + n[1] * out), (b[0] + n[0] * out, b[1] + n[1] * out)
    mb.quad(mat, [(*c, z0), (*d, z0), (*d, z1), (*c, z1)])
    mb.quad(mat, [(*a, z0), (*c, z0), (*c, z1), (*a, z1)])
    mb.quad(mat, [(*d, z0), (*b, z0), (*b, z1), (*d, z1)])


def vol(mb, mat, p, t, n, w, dep, z0, z1, roofmat="roof", under="trim_d"):
    """벽에서 튀어나온 방 덩어리(창 있는 벽 셋 + 지붕 + 밑면). 쌓아 올린 거대 건물 느낌을 낸다."""
    h = w / 2
    a, b = (p[0] - t[0] * h, p[1] - t[1] * h), (p[0] + t[0] * h, p[1] + t[1] * h)
    c, d = (a[0] + n[0] * dep, a[1] + n[1] * dep), (b[0] + n[0] * dep, b[1] + n[1] * dep)
    u = 0.0
    for (q0, q1) in ((a, c), (c, d), (d, b)):
        L = math.hypot(q1[0] - q0[0], q1[1] - q0[1]); u1 = u + L / NT.TILE_W
        mb.quad(mat, [(*q0, z0), (*q1, z0), (*q1, z1), (*q0, z1)], [(u, z0 / NT.TILE_H), (u1, z0 / NT.TILE_H), (u1, z1 / NT.TILE_H), (u, z1 / NT.TILE_H)]); u = u1
    mb.poly(roofmat, [(*a, z1), (*c, z1), (*d, z1), (*b, z1)], up=True, uv_scale=NT.ROOF_M if roofmat == "roof" else None)
    mb.quad(under, [(*a, z0), (*b, z0), (*d, z0), (*c, z0)])
    return c, d


# ───────── 길 ─────────
def ribbon(mb, mat, coords, width, z, dash=None, gap=0.0, rng=None, wear=0.0):
    """길 위 페인트 줄. dash=(칠한 길이, 빈 길이). wear = 군데군데 벗겨진 비율."""
    ls = LineString(coords); L = ls.length
    s = 0.0; step = dash[0] if dash else 6.0; hop = step + (dash[1] if dash else 0.0)
    while s < L - .3:
        e = min(L, s + step)
        if not (rng and rng.random() < wear):
            p, q = ls.interpolate(s), ls.interpolate(e); dx, dy = q.x - p.x, q.y - p.y; m = math.hypot(dx, dy) or 1; nx, ny = -dy / m * width / 2, dx / m * width / 2
            mb.quad(mat, [(p.x - nx, p.y - ny, z), (q.x - nx, q.y - ny, z), (q.x + nx, q.y + ny, z), (p.x + nx, p.y + ny, z)])
        s += hop


def crosswalk(mb, p, t, w, rng, length=3.6):
    """횡단보도: 진행 방향 t 로 긴 흰 막대를 길 폭 w 만큼 늘어놓는다."""
    n = (-t[1], t[0]); k = int((w - 1.0) / 1.05)
    for i in range(k):
        o = (i - (k - 1) / 2) * 1.05
        if rng.random() < .06:
            continue
        c = (p[0] + n[0] * o, p[1] + n[1] * o); hw, hl = .27, length / 2 * rng.uniform(.93, 1)
        q = [(c[0] + t[0] * a * hl + n[0] * b * hw, c[1] + t[1] * a * hl + n[1] * b * hw, .018) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        mb.quad("mark_w", q)


def curb(mb, roads, half, h):
    """연석: 길 가장자리 → 인도 쪽 0.28 m, 높이 h."""
    for p in (roads.geoms if hasattr(roads, "geoms") else [roads]):
        for ring in [p.exterior] + list(p.interiors):
            cs = list(ring.simplify(.25).coords)
            for a, b in zip(cs[:-1], cs[1:]):
                L = math.hypot(b[0] - a[0], b[1] - a[1])
                if L < .4 or (max(abs(a[0]), abs(a[1])) > half - .5 and max(abs(b[0]), abs(b[1])) > half - .5):
                    continue
                n = ((b[1] - a[1]) / L, -(b[0] - a[0]) / L); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                if roads.contains(Point(m[0] + n[0] * .4, m[1] + n[1] * .4)):
                    n = (-n[0], -n[1])
                c, d = (a[0] + n[0] * .28, a[1] + n[1] * .28), (b[0] + n[0] * .28, b[1] + n[1] * .28)
                mb.poly("curb", [(*a, h), (*b, h), (*d, h), (*c, h)], up=True)
                side = [(*a, 0), (*b, 0), (*b, h), (*a, h)]
                nn = ((b[1] - a[1]), -(b[0] - a[0]))
                mb.quad("curb", side if nn[0] * -n[0] + nn[1] * -n[1] > 0 else side[::-1])


def road_lines(roads, half):
    """길 면 → 가운데 줄들 [(점들, 폭)]. 길 그림을 뼈대로 줄여 교차로 사이마다 한 줄씩 뽑는다."""
    import numpy as np
    from PIL import Image, ImageDraw
    from skimage.morphology import medial_axis
    N = int(half * 2); im = Image.new("L", (N, N)); d = ImageDraw.Draw(im); T = lambda cs: [(x + half, half - y) for x, y in cs]
    for p in (roads.geoms if hasattr(roads, "geoms") else [roads]):
        d.polygon(T(p.exterior.coords), fill=255)
        for h in p.interiors:
            d.polygon(T(h.coords), fill=0)
    sk, dist = medial_axis(np.asarray(im) > 0, return_distance=True, rng=0)      # rng 를 고정해야 실행마다 차·사람 자리가 같다
    pts = set(zip(*np.nonzero(sk))); nb = lambda p: [(p[0] + a, p[1] + b) for a in (-1, 0, 1) for b in (-1, 0, 1) if (a or b) and (p[0] + a, p[1] + b) in pts]
    deg = {p: len(nb(p)) for p in pts}; nodes = {p for p in pts if deg[p] != 2}
    used, out = set(), []
    for s in sorted(nodes):
        for q in nb(s):
            if (s, q) in used:
                continue
            path = [s, q]; used.add((s, q))
            while path[-1] not in nodes:
                nx = [r for r in nb(path[-1]) if r != path[-2]]
                if not nx:
                    break
                path.append(nx[0])
            used.add((path[-1], path[-2]))
            if len(path) < 24:
                continue
            ws = sorted(2 * float(dist[p]) for p in path); w = ws[len(ws) // 3]
            r0, r1 = float(dist[path[0]]) + 3, float(dist[path[-1]]) + 3
            ls = LineString([(p[1] + .5 - half, half - p[0] - .5) for p in path]).simplify(1.6)
            if ls.length < r0 + r1 + 12:
                continue
            c = shapely.ops.substring(ls, r0, ls.length - r1)
            if c.length > 10:
                out.append((list(c.coords), w))
    return out


# ───────── 고가 도로 ─────────
def smooth(pts, step=10.0):
    """꺾은 점들을 지나는 부드러운 길(캣멀롬) → 고른 간격의 점."""
    P = [pts[0]] + list(pts) + [pts[-1]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]; n = max(2, int(math.dist(b, c) / step))
        for k in range(n):
            t = k / n
            out.append(tuple(.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3) for q in range(3)))
    out.append(tuple(pts[-1])); return out


def highway(mb, path, w, pier_ok, rng, pier_gap=32.0, lamp_gap=20.0, ads=0):
    """콘크리트 고가: 배가 볼록한 상자보 + 두꺼운 난간 + 머리가 벌어진 기둥 + 밑면 막대 등. (2077 거리 사진의 겹쳐 지나가는 고가)"""
    hw = w / 2
    sec = [(-hw, 0), (-hw, -.8), (-hw * .72, -1.25), (-hw * .36, -2.5), (hw * .36, -2.5), (hw * .72, -1.25), (hw, -.8), (hw, 0)]
    fr = []
    for i, p in enumerate(path):
        q0, q1 = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]; dx, dy = q1[0] - q0[0], q1[1] - q0[1]; m = math.hypot(dx, dy) or 1
        fr.append((p, (dx / m, dy / m), (-dy / m, dx / m)))
    at = lambda f, l, h: (f[0][0] + f[2][0] * l, f[0][1] + f[2][1] * l, f[0][2] + h)
    s = 0.0; npier = nl = 0.0; k_ = 0
    for f, g in zip(fr[:-1], fr[1:]):
        L = math.dist(f[0], g[0])
        for (l0, h0), (l1, h1) in zip(sec[:-1], sec[1:]):
            mb.quad("conc", [at(g, l0, h0), at(f, l0, h0), at(f, l1, h1), at(g, l1, h1)])
        k = NS.ASPH_M
        mb.quad("ground", [at(f, -hw, 0), at(f, hw, 0), at(g, hw, 0), at(g, -hw, 0)][::-1], [(q[0] / k, q[1] / k) for q in ([at(f, -hw, 0), at(f, hw, 0), at(g, hw, 0), at(g, -hw, 0)][::-1])])
        for sd in (-1, 1):                                      # 난간
            o, i_ = sd * hw, sd * (hw - .4)
            fa = [[at(f, o, 0), at(g, o, 0), at(g, o, 1.0), at(f, o, 1.0)], [at(f, o, 1.0), at(g, o, 1.0), at(g, i_, 1.0), at(f, i_, 1.0)], [at(g, i_, 0), at(f, i_, 0), at(f, i_, 1.0), at(g, i_, 1.0)]]
            for q in fa:
                mb.quad("conc", q if sd < 0 else q[::-1])
            ribbon(mb, "mark_w", [at(f, sd * (hw - .9), 0)[:2], at(g, sd * (hw - .9), 0)[:2]], .14, (f[0][2] + g[0][2]) / 2 + .02)
        if int(s / 10) % 2 == 0:
            for o in (-hw * .33, hw * .33):
                ribbon(mb, "mark_w", [at(f, o, 0)[:2], at(g, o, 0)[:2]], .14, (f[0][2] + g[0][2]) / 2 + .02, dash=(4, 99))
        yaw = math.atan2(f[1][1], f[1][0])
        if s >= nl:                                              # 밑면 막대 등
            nl += lamp_gap; c = at(f, 0, -2.56); mb.box("lamp", (c[0], c[1], c[2]), (.3, 3.4, .1), yaw, bottom=True)
        if s >= npier:
            if pier_ok(f[0]):
                npier = s + pier_gap; pier(mb, f, w); k_ += 1
                if ads and k_ % ads == 0:                        # 기둥에 매단 세로 광고판(양면, 차가 오는 쪽을 본다)
                    for sd in (-1, 1):
                        pier_ad(mb, f, sd, rng)
            else:
                npier = s + 4
        s += L


def pier(mb, f, w):
    """고가 기둥: 팔각 기둥이 위에서 양옆으로 벌어져 상자보를 받친다."""
    (x, y, z), t, n = f; top = z - 1.6
    def sec(hw, hd, h):
        c = .35
        return [(x + n[0] * a * hw + t[0] * b * hd, y + n[1] * a * hw + t[1] * b * hd, h) for a, b in ((-1, -c), (-1 + c * .6, -1), (1 - c * .6, -1), (1, -c), (1, c), (1 - c * .6, 1), (-1 + c * .6, 1), (-1, c))]
    mb.loft("conc", [sec(1.7, 1.1, 0), sec(1.6, 1.0, top - 5.5)], cap=False)
    mb.loft("conc", [sec(1.6, 1.0, top - 5.5), sec(2.6, 1.05, top - 3.0), sec(w * .36, 1.15, top - .9), sec(w * .36, 1.15, top)], cap=False)


def pier_ad(mb, f, sd, rng, w=3.0):
    """고가 기둥 옆으로 내민 세로 광고판. 2077 밤거리처럼 길 위에 떠 있는 밝은 판."""
    (x, y, z), t, n = f; h = 2 * w; z0 = 3.7; o0 = 2.75      # 벌어진 기둥 머리에 가리지 않게
    P = lambda l, d: (x + n[0] * sd * l + t[0] * d, y + n[1] * sd * l + t[1] * d)
    for d, k in ((-.16, 1), (.16, -1)):
        a, b = P(o0, d), P(o0 + w, d); u0, v0, u1, v1 = NT.led_uv(16 + rng.randrange(16)); fw = (k * sd) < 0
        if not fw: a, b = b, a
        mb.quad("led", [(*a, z0), (*b, z0), (*b, z0 + h), (*a, z0 + h)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    c = P(o0 + w / 2, 0); yaw = math.atan2(n[1], n[0])
    for zz in (z0 - .08, z0 + h + .08):
        mb.box("trim_d", (*c, zz), (w + .2, .4, .16), yaw, bottom=True)
    for l in (o0 - .05, o0 + w + .05):
        mb.box("trim_d", (*P(l, 0), z0 + h / 2), (.1, .4, h), yaw)
    for zz in (z0 + .8, z0 + h - .8):
        mb.beam("metal_d", (*P(1.2, 0), zz), (*P(o0, 0), zz), .2)


# ───────── 건물 입체 ─────────
def relief(mb, th, info, z0, z1, rng, tall, street=None):
    """양식에 맞는 튀어나온 것들. street(mid) → 길 쪽 변인지."""
    pat = NS.STYLE[th]["pat"]; H = z1 - z0
    if H < 5:
        return
    for a, b, L, n in info:
        if L < 3:
            continue
        t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); at = lambda s: (a[0] + t[0] * s, a[1] + t[1] * s)
        fr = street(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) if street else tall
        if pat == "grid":
            z = math.ceil(z0 / FL + 3) * FL
            while z < z1 - 2:
                slab(mb, "trim_c", a, b, n, z - .16, .32, .32, caps=False); z += FL * (6 if tall else 4 if fr else 8)
            if L > 7 and (fr or rng.random() < .3):
                for _ in range(1 + (L > 16)):                    # 발코니 줄
                    s = (int(rng.uniform(1, (L - 3) / NT.WIN_W)) + .5) * NT.WIN_W; f = math.ceil(z0 / FL) + 1
                    while f * FL < z1 - 3:
                        if rng.random() < (.6 if fr else .3):
                            balcony(mb, at(s), t, n, f * FL, rng)
                        f += 1
                s = rng.uniform(.6, 1.4); mb.beam("metal_d", (*[at(s)[q] + n[q] * .16 for q in (0, 1)], z0), (*[at(s)[q] + n[q] * .16 for q in (0, 1)], z1), .2)
                for _ in range(min(4, int(L * H / 160)) if fr else 0):      # 실외기
                    p = at(rng.uniform(1.5, L - 1.5)); z = math.floor(rng.uniform(z0 + 2, z1 - 2) / FL) * FL + .5
                    mb.box("metal", (p[0] + n[0] * .3, p[1] + n[1] * .3, z), (1.0, .55, .75), math.atan2(t[1], t[0]), bottom=True)
        elif pat == "ribbon":
            z = math.ceil(z0 / FL + 1) * FL
            while z < z1 - 1:
                slab(mb, "trim_c", a, b, n, z - .14, .28, .55, caps=False); z += FL * (5 if tall else 3 if fr else 6)
            if L > 9 and rng.random() < .5:                       # 색 기둥 하나
                p = at(L * rng.choice((.12, .88))); fin(mb, rng.choice(("awn_r", "awn_t", "awn_y")), p, t, n, 1.3, .75, z0, z1 + 1.6)
        elif pat == "curtain":
            k = max(1, int(L / 7.6))
            for i in range(k + 1):
                fin(mb, "trim_d", at(L * i / k), t, n, .24, .55, z0, z1 + (.8 if i % 2 else 2.2))
            slab(mb, "trim_d", a, b, n, z1 - 1.0, 1.0, .4, caps=False)
            if H > 60:
                z = math.floor((z0 + H * rng.uniform(.35, .6)) / FL) * FL
                slab(mb, "trim_d", a, b, n, z, FL, .35, caps=False)
        else:
            k = max(1, int(L / 5.7))
            m = "trim_w" if th == "sand" else "trim_c"
            for i in range(k + 1):
                fin(mb, m, at(L * i / k), t, n, .7, .6, z0, z1)
            slab(mb, "trim_g", a, b, n, z1 - .3, .7, .95, caps=False)
            z = z0 + 6 * FL
            while z < z1 - 8:
                slab(mb, "trim_g", a, b, n, math.floor(z / FL) * FL - .1, .22, .7, caps=False); z += 8 * FL


def balcony(mb, p, t, n, z, rng):
    yaw = math.atan2(t[1], t[0]); w, dp = rng.choice((1.8, 2.6)), 1.1
    c = (p[0] + n[0] * dp / 2, p[1] + n[1] * dp / 2)
    mb.box("trim_c", (*c, z - .08), (w, dp, .16), yaw, bottom=True)
    a, b = (p[0] - t[0] * w / 2, p[1] - t[1] * w / 2), (p[0] + t[0] * w / 2, p[1] + t[1] * w / 2)
    slab(mb, "metal_d", a, b, n, z + .15, .85, dp, base=dp - .05)
    if rng.random() < .3:                                          # 빨래·천
        h = rng.uniform(.5, .9); q = (p[0] + n[0] * (dp + .03), p[1] + n[1] * (dp + .03)); k = rng.uniform(.3, .6)
        mb.quad(rng.choice(("awn_r", "awn_t", "awn_y", "trim_w")), [(q[0] - t[0] * k, q[1] - t[1] * k, z + 1.0 - h), (q[0] + t[0] * k, q[1] + t[1] * k, z + 1.0 - h), (q[0] + t[0] * k, q[1] + t[1] * k, z + 1.02), (q[0] - t[0] * k, q[1] - t[1] * k, z + 1.02)])


def crown(mb, ring, z, rng, th):
    """탑 꼭대기 모양: 빈 틀 · 비스듬한 날개벽 · 기계실 더미. 멀리서 건물마다 윤곽이 다르게."""
    p = Polygon(ring); c = p.centroid; k = rng.choice(("frame", "blade", "stack", "frame"))
    n = len(ring)
    if k == "frame":
        h = rng.uniform(9, 20); q = [(c.x + (x - c.x) * .86, c.y + (y - c.y) * .86) for x, y in ring]
        for i in range(n):
            a, b = q[i], q[(i + 1) % n]
            if math.dist(a, b) < 3: continue
            mb.beam("trim_d", (*a, z), (*a, z + h), 1.0)
            for zz in (h * .5, h): mb.beam("trim_d", (*a, z + zz), (*b, z + zz), .9)
    elif k == "blade":
        i = max(range(n), key=lambda i: math.dist(ring[i], ring[(i + 1) % n])); a, b = ring[i], ring[(i + 1) % n]; h = rng.uniform(14, 28)
        L = math.dist(a, b); nn = ((b[1] - a[1]) / L, -(b[0] - a[0]) / L); d = 1.2
        A, B = (a[0] - nn[0] * d, a[1] - nn[1] * d), (b[0] - nn[0] * d, b[1] - nn[1] * d); h2 = h * rng.uniform(.3, .7)
        mb.quad("trim_d", [(*a, z), (*b, z), (*b, z + h2), (*a, z + h)]); mb.quad("trim_d", [(*B, z), (*A, z), (*A, z + h), (*B, z + h2)])
        mb.quad("trim_d", [(*a, z + h), (*b, z + h2), (*B, z + h2), (*A, z + h)]); mb.quad("trim_d", [(*A, z), (*a, z), (*a, z + h), (*A, z + h)]); mb.quad("trim_d", [(*b, z), (*B, z), (*B, z + h2), (*b, z + h2)])
    else:
        yaw = math.atan2(ring[1][1] - ring[0][1], ring[1][0] - ring[0][0]); s = math.sqrt(p.area); zz = z
        for f in (.6, .42, .24):
            h = rng.uniform(3, 7); mb.box(rng.choice(("trim_d", "trim_c")), (c.x, c.y, zz + h / 2), (s * f, s * f * .8, h), yaw); zz += h
        mb.beam("metal_d", (c.x, c.y, zz), (c.x, c.y, zz + rng.uniform(12, 34)), .5)


def clutter(mb, ring, z, rng, n=3):
    """지붕 위: 실외기 줄·물탱크·계단실·덕트."""
    p = Polygon(ring).buffer(-1.6)
    if p.is_empty or p.area < 20:
        return
    p = max(p.geoms, key=lambda g: g.area) if hasattr(p, "geoms") else p
    x0, y0, x1, y1 = p.bounds; yaw = math.atan2(ring[1][1] - ring[0][1], ring[1][0] - ring[0][0])
    for _ in range(n):
        for _t in range(8):
            q = Point(rng.uniform(x0, x1), rng.uniform(y0, y1))
            if p.contains(q): break
        else:
            continue
        k = rng.random()
        if k < .45:
            for i in range(rng.randint(1, 3)):
                mb.box("metal", (q.x + math.cos(yaw) * 1.7 * i, q.y + math.sin(yaw) * 1.7 * i, z + .6), (1.4, 1.0, 1.1), yaw)
        elif k < .62:
            r = rng.uniform(.9, 1.5); h = rng.uniform(1.8, 3); mb.ring("metal", (q.x, q.y), z + .7, r, h, 10); mb.poly("metal", [(q.x + r * math.cos(a * math.pi / 5), q.y + r * math.sin(a * math.pi / 5), z + .7 + h) for a in range(10)])
            for a in (0, 1.57, 3.14, 4.71): mb.beam("metal_d", (q.x + r * .7 * math.cos(a), q.y + r * .7 * math.sin(a), z), (q.x + r * .7 * math.cos(a), q.y + r * .7 * math.sin(a), z + .8), .14)
        elif k < .8:
            mb.box("trim_c", (q.x, q.y, z + 1.3), (3.2, 2.6, 2.6), yaw); mb.box("metal_d", (q.x + 1.62 * math.cos(yaw), q.y + 1.62 * math.sin(yaw), z + 1.0), (.06, 1.0, 2.0), yaw)
        else:
            L = min(8, math.sqrt(p.area) * .6); mb.box("metal", (q.x, q.y, z + .75), (L, .7, .6), yaw)


# ───────── 1층 · 간판 ─────────
def panel(mb, mat, a, t, n, s0, s1, z0, z1, off, uv, back=None):
    """벽 앞에 띄운 그림 판 + 벽까지 닫는 옆면(상자 간판처럼 두께가 보인다)."""
    P = lambda s, o: (a[0] + t[0] * s + n[0] * o, a[1] + t[1] * s + n[1] * o)
    p, q = P(s0, off), P(s1, off); u0, v0, u1, v1 = uv
    mb.quad(mat, [(*p, z0), (*q, z0), (*q, z1), (*p, z1)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    if back:
        r, s = P(s0, 0), P(s1, 0)
        mb.quad(back, [(*r, z0), (*p, z0), (*p, z1), (*r, z1)]); mb.quad(back, [(*q, z0), (*s, z0), (*s, z1), (*q, z1)])
        mb.quad(back, [(*p, z1), (*q, z1), (*s, z1), (*r, z1)]); mb.quad(back, [(*r, z0), (*s, z0), (*q, z0), (*p, z0)])


def shopfront(mb, a, b, L, n, rng):
    """길 쪽 1층: 가게 칸(6 m)을 이어 붙이고 위에 띠·차양·간판을 단다."""
    t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); k = max(1, int((L - .5) / 6.0)); w = min(6.0, (L - .5) / k); s = (L - k * w) / 2
    for i in range(k):
        u0, v0, u1, v1 = NS.shop_uv(rng.randrange(NS.SHOP_N)); f = min(1.0, w / 6.0); du = (u1 - u0) * f
        panel(mb, "shop", a, t, n, s + i * w + .12, s + (i + 1) * w - .12, .05, 3.95, .1, (u0, v0, u0 + du, v1))
        fin(mb, "trim_d", (a[0] + t[0] * (s + i * w), a[1] + t[1] * (s + i * w)), t, n, .3, .28, 0.02, 4.0)
        r = rng.random(); c = s + (i + .5) * w
        if r < .42:                                                # 차양
            m = rng.choice(("awn_r", "awn_t", "awn_y", "trim_d")); A = lambda q, o: (a[0] + t[0] * q + n[0] * o, a[1] + t[1] * q + n[1] * o)
            p0, p1, q0, q1 = A(c - w * .42, .1), A(c + w * .42, .1), A(c - w * .42, 1.7), A(c + w * .42, 1.7)
            mb.quad(m, [(*q0, 3.0), (*q1, 3.0), (*p1, 3.75), (*p0, 3.75)]); mb.quad(m, [(*q0, 2.72), (*q1, 2.72), (*q1, 3.0), (*q0, 3.0)])
        if r > .3:                                                 # 가로 간판
            ww = min(w * .82, 4.6); led = rng.random() < .35
            uv = NT.led_uv(rng.randrange(16)) if led else NT.sign_uv(rng.randrange(32)); h = ww / 2 if led else ww / 4
            panel(mb, "led" if led else "signs", a, t, n, c - ww / 2, c + ww / 2, 4.5, 4.5 + h, .4, uv, back="trim_d")
    slab(mb, "trim_d", a, b, n, 4.0, .45, .34)


def blade(mb, p, n, z, w, rng, i=None):
    """벽에서 길 쪽으로 튀어나온 세로 네온 간판(양면)."""
    u0, v0, u1, v1 = NS.blade_uv(rng.randrange(32) if i is None else i); h = w * 4; t = (-n[1], n[0]); o0, o1 = .35, .35 + w
    P = lambda o, s: (p[0] + n[0] * o + t[0] * s, p[1] + n[1] * o + t[1] * s)
    a, b = P(o0, -.11), P(o1, -.11); c, d = P(o0, .11), P(o1, .11)
    mb.quad("blade", [(*a, z), (*b, z), (*b, z + h), (*a, z + h)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    mb.quad("blade", [(*d, z), (*c, z), (*c, z + h), (*d, z + h)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    for q in ([b, d, z, z + h], [c, a, z, z + h]):
        mb.quad("trim_d", [(*q[0], q[2]), (*q[1], q[2]), (*q[1], q[3]), (*q[0], q[3])])
    mb.quad("trim_d", [(*a, z + h), (*b, z + h), (*d, z + h), (*c, z + h)])
    for zz in (z + h * .15, z + h * .85):
        mb.beam("metal_d", (*P(0, 0), zz), (*P(o0, 0), zz), .12)


def roof_board(mb, a, b, L, n, z, rng):
    """옥상 가장자리의 큰 광고판: 쇠 다리 + LED 화면."""
    w = min(L * .85, 12.0); h = w / 2; t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); s = (L - w) / 2; o = (a[0] - n[0] * 1.2, a[1] - n[1] * 1.2)
    panel(mb, "led", o, t, n, s, s + w, z + 1.8, z + 1.8 + h, .5, NT.led_uv(rng.randrange(16)), back="trim_d")
    P = lambda q, d: (o[0] + t[0] * q + n[0] * d, o[1] + t[1] * q + n[1] * d)
    mb.quad("trim_d", [(*P(s + w, 0), z + 1.8), (*P(s, 0), z + 1.8), (*P(s, 0), z + 1.8 + h), (*P(s + w, 0), z + 1.8 + h)])
    for q in (s + w * .15, s + w * .5, s + w * .85):
        mb.beam("metal_d", (*P(q, .2), z), (*P(q, .2), z + 1.9), .2); mb.beam("metal_d", (*P(q, -2.2), z), (*P(q, 0), z + 1.8 + h * .7), .14)


# ───────── 거리 물건 ─────────
def _at(x, y, z, yaw, s=1.0):
    cs, sn = math.cos(yaw), math.sin(yaw)
    return lambda f, l, h: (x + (f * cs - l * sn) * s, y + (f * sn + l * cs) * s, z + h * s)


def person(mb, x, y, yaw, rng):
    """서 있거나 걷는 사람: 다리·몸통·팔·머리. 얼굴은 없다."""
    s = rng.uniform(.92, 1.06); A = _at(x, y, 0, yaw, s); walk = rng.choice((0, .16, .24)); c1, c2 = rng.choice(("cloth_a", "cloth_b", "cloth_c", "awn_t")), rng.choice(("cloth_a", "cloth_b"))
    def bar(m, p, q, w0, w1, d0, d1):
        S = lambda c, w, d: [A(c[0] + a * d, c[1] + b * w, c[2]) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        mb.loft(m, [S(p, w0, d0), S(q, w1, d1)])
    for sd in (-1, 1):
        bar(c2, (walk * sd, sd * .1, .0), (0, sd * .09, .86), .06, .09, .1, .09)
        bar(c1, (-walk * sd * 1.1, sd * .27, .78), (0, sd * .23, 1.42), .045, .06, .05, .06)
    bar(c1, (0, 0, .8), (0, 0, 1.22), .17, .19, .11, .12); bar(c1, (0, 0, 1.22), (0, 0, 1.5), .19, .13, .12, .08)
    bar("skin", (0, 0, 1.48), (.01, 0, 1.6), .05, .06, .05, .06); c = A(.02, 0, 1.68); mb.sphere(rng.choice(("skin", "cloth_a", "cloth_a")), c, .125 * s, 8, 5)


SEDAN = [(-2.25, .72, .78, .34), (-2.1, .9, .88, .26), (-1.2, .94, .9, .22), (1.0, .94, .84, .22), (1.95, .9, .72, .24), (2.2, .74, .6, .34)]      # (앞뒤, 반폭, 윗면, 밑면)
CARC = ("car_k", "car_k", "car_g", "car_y", "car_r", "car_w")


def sedan(mb, x, y, z, yaw, rng, fronts, rears, lights=True):
    """땅 위 자동차: 각진 차체 + 바퀴 + 지붕과 기둥만 있는 빈 실내(밖 빛이 비쳐 들어온다). 빛은 앞등·꼬리등만."""
    A = _at(x, y, z, yaw); m = rng.choice(CARC); van = rng.random() < .22; k = 1.35 if van else 1.0
    mb.loft(m, [[A(f, l, h) for l, h in ((-w, bt + .16), (-w * .9, bt), (w * .9, bt), (w, bt + .16), (w, tp - .12), (w * .86, tp), (-w * .86, tp), (-w, tp - .12))] for f, w, tp, bt in SEDAN])
    r0, r1, top = (-1.9, 1.05, 1.95) if van else (-1.25, .45, 1.42)
    mb.loft(m, [[A(f, l * .9, h) for f, l, h in ((r0, -.8, top - .07), (r1, -.8, top - .07), (r1, .8, top - .07), (r0, .8, top - .07))], [A(f, l * .9, h) for f, l, h in ((r0, -.8, top), (r1, -.8, top), (r1, .8, top), (r0, .8, top))]])
    for sd in (-1, 1):
        mb.beam("trim_d", A(1.0, sd * .8, .84), A(r1, sd * .72, top - .05), .07); mb.beam("trim_d", A(-.45, sd * .82, .86), A(-.45, sd * .72, top - .05), .07); mb.beam("trim_d", A(-1.75 if not van else -1.95, sd * .8, .88), A(r0, sd * .72, top - .05), .09)
        for f in (-1.35, 1.38):                                    # 바퀴
            c = A(f, sd * .84, .33); q = [(math.cos(i * math.pi / 5), math.sin(i * math.pi / 5)) for i in range(10)]
            I, O = [A(f + .33 * u, sd * .68, .33 + .33 * v) for u, v in q], [A(f + .33 * u, sd * .95, .33 + .33 * v) for u, v in q]
            mb.loft("trim_d", [I, O]); mb.loft("metal", [[A(f + .18 * u, sd * .955, .33 + .18 * v) for u, v in q], [A(f + .16 * u, sd * .97, .33 + .16 * v) for u, v in q]])
    if lights:
        fr, rr = rng.choice(fronts), rng.choice(rears)
        for sd in (-1, 1):
            mb.box(fr, A(2.16, sd * .52, .56), (.1, .4, .1), yaw)
        mb.box(rr, A(-2.22, 0, .68), (.08, 1.36, .07), yaw)


def lamp(mb, p, n, rng):
    """가로등: 인도 기둥 → 길 쪽으로 뻗은 팔 밑에 긴 막대 등(둥근 등 아님, 사용자 2026-12-13)."""
    H = rng.choice((8.5, 9.0, 9.5)); yaw = math.atan2(n[1], n[0]); P = lambda o, z: (p[0] + n[0] * o, p[1] + n[1] * o, z)
    mb.box("metal_d", P(0, H / 2), (.24, .24, H), yaw); 
    mb.beam("metal_d", P(0, H - 1.4), P(1.3, H), .14); mb.box("metal_d", P(2.1, H), (4.4, .3, .16), yaw)
    mb.box("lamp", P(2.5, H - .14), (3.4, .4, .12), yaw, bottom=True)


def signal(mb, p, n, rng):
    """신호등: 인도에서 길 위로 뻗은 팔 + 세로 등 상자."""
    P = lambda o, z: (p[0] + n[0] * o, p[1] + n[1] * o, z); yaw = math.atan2(n[1], n[0])
    mb.box("metal_d", P(0, 3.1), (.2, .2, 6.2), yaw); mb.box("metal_d", P(2.2, 6.1), (4.6, .14, .14), yaw); mb.box("trim_d", P(4.2, 5.6), (.34, .34, 1.0), yaw)
    c = rng.choice(("neon_red", "neon_red", "neon_grn"))
    mb.box(c, P(4.2, 5.9 if c == "neon_red" else 5.3), (.2, .38, .2), yaw); mb.box(c, P(4.2, 5.9 if c == "neon_red" else 5.3), (.38, .2, .2), yaw)


def stall(mb, x, y, yaw, rng):
    """노점: 기둥 넷 + 비스듬한 천막 + 판매대 + 매달린 막대 등 + 의자."""
    A = _at(x, y, 0, yaw); m = rng.choice(("awn_r", "awn_t", "awn_y"))
    for f in (-1, 1):
        for l in (-1.7, 1.7): mb.beam("metal_d", A(f, l, 0), A(f, l, 2.5 if f > 0 else 2.9), .09)
    mb.quad(m, [A(1.5, -2.0, 2.35), A(1.5, 2.0, 2.35), A(-1.2, 2.0, 3.0), A(-1.2, -2.0, 3.0)]); mb.quad(m, [A(1.5, -2.0, 2.1), A(1.5, 2.0, 2.1), A(1.5, 2.0, 2.35), A(1.5, -2.0, 2.35)])
    c = A(.4, 0, .5); mb.box("trim_c", c, (.7, 3.2, 1.0), yaw); c = A(.4, 0, 1.04); mb.box("trim_d", c, (.85, 3.4, .08), yaw)
    for l in (-1.1, -.4, .4, 1.1):
        c = A(.35, l, 1.22); mb.box(rng.choice(("awn_r", "awn_y", "awn_t", "metal")), c, (.4, .5, .28), yaw)
    c = A(.3, 0, 2.3); mb.box("lamp_w", c, (.12, 2.6, .08), yaw, bottom=True)
    for l in (-1, 0, 1):
        c = A(1.35, l, .45); mb.box("metal_d", c, (.32, .32, .06), yaw); mb.beam("metal_d", A(1.35, l, 0), A(1.35, l, .45), .08)


def cable(mb, a, b, sag, w=.05):
    """늘어진 전선."""
    p = None
    for i in range(7):
        t = i / 6; q = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t))
        if p: mb.beam("trim_d", p, q, w)
        p = q
