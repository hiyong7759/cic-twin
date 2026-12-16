"""NEON-V 의 도시 한 구역을 Blender 에서 만든다 → city_zone.glb + 렌더.

왜: 던전 게임(docs/games/dungeon) 1장의 무대. 위치·큰 도로 줄기는 현실 지적도에서, 건물은 새로 지은 미래 도시(CTY-01).
    NEON-V 미디어 아트의 느낌 — 짙은 남보라 밤, 마젠타·시안 네온, 빽빽한 고층, 홀로그램 간판, 고가·공중 다리, 공중 차량 — 을 낸다.
    비는 내리지 않는다(세계관 결정). 실제 지명·상호는 쓰지 않는다(CTY-02).
실행: scripts/dungeon_art/run_city.sh (또는 python build_city.py --views street,aerial)
"""
import sys, os, json, math, random, argparse, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nv_common import *
import nv_textures as NT
from shapely.geometry import Polygon, MultiPolygon, Point, LineString, box as sbox
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely import affinity

ap = argparse.ArgumentParser()
ap.add_argument("--views", default="street,aerial", help="렌더할 시점(쉼표). 비우면 렌더 안 함")
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--w", type=int, default=1280)
ap.add_argument("--h", type=int, default=720)
ap.add_argument("--seed", type=int, default=7)
ap.add_argument("--no-glb", action="store_true")
ap.add_argument("--day", action="store_true", help="낮 렌더: 네온·창·가로등 빛을 모두 끄고 해와 하늘빛만으로 그린다(사용자 \"낮에는 어떻게 되는지 … 조명 없는 상태\")")
ap.add_argument("--tex", type=int, default=4096, help="바닥 그림 크기")
ap.add_argument("--gpu", action="store_true", help="GPU(Mac 은 Metal)로 렌더. 없으면 CPU")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])

rng = random.Random(args.seed)
plan = json.load(open(os.path.join(OUT, "zone_plan.json")))
HALF = int(plan["half"])
AVE = math.atan2(-0.58, 1.0)          # 큰 대각 길의 방향(지적도 도로 그림에서 눈으로 맞춤 2026-12-13)
CORE = (-40.0, 10.0)                  # 가장 높은 탑이 모이는 곳(두 큰 길이 만나는 곳 근처)


def geoms(g):
    return list(g.geoms) if hasattr(g, "geoms") else [g]


def to_poly(r):
    return Polygon(r["ext"], r["holes"])


ROADS = unary_union([to_poly(r) for r in plan["roads"]])
MAIN = unary_union([to_poly(r) for r in plan["main"]]) if plan["main"] else Polygon()
PARKS = [to_poly(p) for p in plan["parks"]]
BLOCKS = [to_poly(b) for b in plan["blocks"]]
ROAD_B = ROADS.boundary

# ───────── 질감 · 재질 ─────────
t0 = time.time()
sc = reset_scene()
mats = {}
for i, th in enumerate(NT.THEMES):
    b, e, m = NT.facade_tile(th, seed=11 + i)
    b.save(f"{TEX}/fac_{th}_b.png"); e.save(f"{TEX}/fac_{th}_e.png"); m.save(f"{TEX}/fac_{th}_m.png")
    mats["fac_" + th] = make_mat("fac_" + th, base_tex=f"{TEX}/fac_{th}_b.png", emit_tex=f"{TEX}/fac_{th}_e.png", mr_tex=f"{TEX}/fac_{th}_m.png")
NT.sign_atlas().save(f"{TEX}/signs.png")
for _t in NT.THEMES:
    mats["fac_" + _t]["nv_rb"] = 0.65     # 렌더 때 창 빛은 네온보다 약하게(그림처럼 어두운 벽 + 도드라지는 네온)
NT.led_atlas().save(f"{TEX}/led.png")
mats["led"] = make_mat("led", base=(0.01, 0.01, 0.01), emit_tex=f"{TEX}/led.png", rough=0.3, metal=0.0)    # LED 화면(이미지가 점으로 보임)
mats["led"]["nv_rb"] = 0.6
mats["signs"] = make_mat("signs", base=(0.01, 0.01, 0.02), emit_tex=f"{TEX}/signs.png", rough=0.4, double=True)
gb, ge = NT.ground_textures(plan, px=args.tex)
gb.save(f"{TEX}/ground_b.png"); ge.save(f"{TEX}/ground_e.png")
mats["ground"] = make_mat("ground", base_tex=f"{TEX}/ground_b.png", emit_tex=f"{TEX}/ground_e.png", rough=0.18, metal=0.0)
mats["ground"]["nv_rb"] = 0.5
mats["signs"]["nv_rb"] = 0.5
mats["void"] = make_mat("void", base=(0.03, 0.02, 0.07), rough=0.35)
rb, rm = NT.roof_tile()
rb.save(f"{TEX}/roof_b.png"); rm.save(f"{TEX}/roof_m.png")
mats["roof"] = make_mat("roof", base_tex=f"{TEX}/roof_b.png", mr_tex=f"{TEX}/roof_m.png")    # 옥상 바닥: 판 이음매·얼룩, 군데군데 매끈해 빛이 비친다
mats["metal"] = make_mat("metal", base=(0.30, 0.31, 0.36), rough=0.35, metal=0.8)              # 옥상 설비(실외기·물탱크·배관·난간)
mats["metal_d"] = make_mat("metal_d", base=(0.06, 0.06, 0.09), rough=0.5, metal=0.6)           # 팬 안쪽·기둥처럼 어두운 쇠
mats["hull"] = make_mat("hull", base=(0.40, 0.42, 0.52), rough=0.22, metal=0.6)                # 공중 차량 선체: 매끈해 도시 빛이 비친다
mats["conc"] = make_mat("conc", base=(0.07, 0.06, 0.12), rough=0.8)
mats["deck"] = make_mat("deck", base=(0.05, 0.04, 0.12), rough=0.3)
mats["car"] = make_mat("car", base=(0.07, 0.07, 0.15), rough=0.3, metal=0.7)
for nm, c in (("mag", MAG), ("cya", CYA), ("ora", ORA), ("wht", WHT), ("blu", BLU), ("vio", VIO), ("red", RED), ("ylw", (1.0, 0.85, 0.3)), ("grn", (0.4, 1.0, 0.55))):
    mats["neon_" + nm] = make_mat("neon_" + nm, base=(0, 0, 0), emit=c, emit_strength=1.0, double=True)
mats["rail"] = make_mat("rail", base=(0, 0, 0), emit=CYA, emit_strength=1.0, double=True)   # 옥상 난간 네온선: 가까이 있어 다른 네온보다 약하게
mats["rail"]["nv_rb"] = 0.25
mats["lamp"] = make_mat("lamp", base=(0, 0, 0), emit=(0.82, 0.95, 1.0), emit_strength=1.0, double=True)   # 가로등: 차갑고 흰 빛(네온 색이 아님)
mats["lamp"]["nv_rb"] = 3.0
mats["skel"] = make_mat("skel", base=(0.02, 0.03, 0.05), emit=(0.35, 0.6, 0.75), emit_strength=0.6)
mats["skel"]["nv_rb"] = 0.3
mats["tear"] = make_mat("tear", base=(0, 0, 0), emit=(1, 0.15, 0.9), emit_strength=1.0, double=True)
# 공중 차량 꼬리 빛: 앞은 밝고 끝은 사라지는 띠
from PIL import Image
import numpy as np
for nm, c in (("mag", MAG), ("cya", CYA), ("ora", ORA)):
    g = np.linspace(1, 0, 256)[None, :, None] ** 1.6
    arr = np.repeat(g, 4, axis=0) * np.array(c)[None, None, :] * 255
    Image.fromarray(arr.astype(np.uint8)).save(f"{TEX}/trail_{nm}.png")
    mats["trail_" + nm] = make_mat("trail_" + nm, base=(0, 0, 0), emit_tex=f"{TEX}/trail_{nm}.png", double=True)
print("재질·질감", round(time.time() - t0, 1), "s")

FRONTS = ["neon_wht", "neon_wht", "neon_ylw", "neon_ora"]          # 앞등: 분홍·파랑에 묶지 않음(사용자 "조명색은 꼭 핑크나 블루가 아니어도")
REARS = ["neon_red", "neon_red", "neon_ora", "neon_red", "neon_grn", "neon_wht"]
MBN, MBF = MB(""), MB("far_")        # 구역 안 / 먼 배경


# ───────── 건물 도구 ─────────
def ring_of(poly):
    poly = orient(poly, 1.0)
    pts = list(poly.exterior.coords)[:-1]
    return pts


def walls(mb, mat, ring, z0, z1, uoff=0.0, voff=0.0):
    n = len(ring); cum = 0.0; info = []
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 0.05:
            continue
        u0, u1 = (cum + uoff) / NT.TILE_W, (cum + L + uoff) / NT.TILE_W
        v0, v1 = z0 / NT.TILE_H + voff, z1 / NT.TILE_H + voff
        mb.quad(mat, [(a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        nx, ny = (b[1] - a[1]) / L, -(b[0] - a[0]) / L
        info.append((a, b, L, (nx, ny)))
        cum += L
    return info


def roof(mb, ring, z):
    """지붕: 옥상 바닥 그림(판 이음매·얼룩)을 ROOF_M m 마다 되풀이해 깐다."""
    mb.poly("roof", [(x, y, z) for x, y in ring], up=True, uv_scale=NT.ROOF_M)


def band(mb, mat, ring, z, hgt=0.7, off=0.12):
    """벽 둘레에 두르는 네온 선. 면이 아니라 가는 줄(0.1 m) 두 가닥으로 그린다."""
    n = len(ring)
    for k, zz in enumerate((z, z + 0.45)):
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 0.5:
                continue
            nx, ny = (b[1] - a[1]) / L * off, -(b[0] - a[0]) / L * off
            mb.quad(mat, [(a[0] + nx, a[1] + ny, zz), (b[0] + nx, b[1] + ny, zz), (b[0] + nx, b[1] + ny, zz + .1), (a[0] + nx, a[1] + ny, zz + .1)])


def sign(mb, a, b, t0, t1, z, h, normal, cell, off=0.3, vertical=False, led=False):
    """벽 위 간판 한 장(홀로그램 판). a→b 선분 위 t0~t1(0~1) 구간, 바닥 z, 높이 h. vertical=True 면 그림을 눕혀 세로 간판."""
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    if L < 1:
        return
    ax, ay = a[0] + (b[0] - a[0]) * t0 + normal[0] * off, a[1] + (b[1] - a[1]) * t0 + normal[1] * off
    bx, by = a[0] + (b[0] - a[0]) * t1 + normal[0] * off, a[1] + (b[1] - a[1]) * t1 + normal[1] * off
    u0, v0, u1, v1 = NT.led_uv(cell % 32) if led else NT.sign_uv(cell)
    if vertical:
        uv = [(u0, v1), (u0, v0), (u1, v0), (u1, v1)]
    else:
        uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    mb.quad("led" if led else "signs", [(ax, ay, z), (bx, by, z), (bx, by, z + h), (ax, ay, z + h)], uv)


def front_edge(mid, setback):
    return ROAD_B.distance(Point(mid)) < setback + 3.5


PAIRS = [("neon_blu", "neon_mag"), ("neon_vio", "neon_cya"), ("neon_cya", "neon_blu"), ("neon_mag", "neon_vio"), ("neon_blu", "neon_wht"), ("neon_ora", "neon_mag")]


def pick_theme(d, tall):
    if d < 220 and tall:
        return rng.choices(["glass", "blu", "vio", "slate", "mix", "cya", "mint"], [3, 3, 2, 2, 2, 1, 1])[0]
    if d < 380:
        return rng.choices(["blu", "vio", "slate", "sand", "rust", "mint", "mag", "dark", "ora", "cya"], [3, 2, 3, 3, 2, 2, 1, 2, 1, 1])[0]
    return rng.choices(["dark", "sand", "rust", "slate", "blu", "vio"], [3, 2, 1, 2, 2, 1])[0]


def biggest(g):
    gs = [x for x in geoms(g) if x.geom_type == "Polygon" and not x.is_empty]
    return max(gs, key=lambda x: x.area) if gs else None


def rooftop(mb, ring, z, acc, rng, tall):
    """지붕 위 설비 · 안테나 · 경고등."""
    p = Polygon(ring)
    if p.area < 60:
        return
    c = p.centroid
    for _ in range(rng.randint(1, 3)):
        q = p.buffer(-3).representative_point() if not p.buffer(-3).is_empty else c
        s = rng.uniform(2, 5)
        mb.box("conc", (q.x, q.y, z + s * .4), (s, s * rng.uniform(.7, 1.4), s * .8), rng.uniform(0, 3))
    if tall:
        h = rng.uniform(14, 48)
        mb.box("conc", (c.x, c.y, z + h / 2), (.7, .7, h))
        mb.box(acc[0] if rng.random() < .6 else "neon_mag", (c.x, c.y, z + h + .3), (.4, .4, .4))


def building(mb, poly, H, d, kind, setback, mega=False, skeleton=False):
    """한 필지에 건물 한 동. kind = tower | mid | shop."""
    ring0 = ring_of(poly)
    acc = rng.choice(PAIRS)
    theme = pick_theme(d, kind == "tower")
    fm = "fac_" + theme
    uo, vo = rng.uniform(0, NT.TILE_W), rng.uniform(0, 1)
    if skeleton:
        return skeleton_building(mb, ring0, H)
    if kind == "shop":
        info = walls(mb, fm, ring0, 0, H, uo, vo)
        roof(mb, ring0, H)
        band(mb, acc[0], ring0, H - 0.9, 0.5)
        # 가게 차양 + 간판(길 쪽 변)
        for a, b, L, n in info:
            mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if L > 6 and front_edge(mid, setback):
                band(mb, acc[1], ring0[:0] + [a, b, a], 3.2, 0.35, 0.5)
                w = min(L * .8, 9.0)
                t0 = .5 - w / L / 2
                sign(mb, a, b, t0, t0 + w / L, H * .55 + 1.0 if H > 9 else 3.6, w / 2, n, rng.randrange(16) if rng.random() < .3 else rng.randrange(32), 0.25, led=False)
                if rng.random() < .3:
                    sign(mb, a, b, t0, t0 + w / L, 0.5, w / 2.6, n, rng.randrange(16), 0.25, led=True)
                if rng.random() < .4:    # 세로 돌출 간판
                    sign(mb, a, b, .08, .08 + 1.8 / L, 3.5, 5.0, n, rng.randrange(32), 0.3, vertical=True)
                break
        rooftop(mb, ring0, H, acc, rng, False)
        return
    # 높은 건물: 받침 + 몸통 + 단 줄이기 + 꼭대기
    pod_h = rng.uniform(9, 18) if kind == "tower" else rng.uniform(5, 10)
    pod_h = min(pod_h, H * .45)
    pm = "fac_" + rng.choice(["dark", "ora", "vio", "mix", "blu"])
    info = walls(mb, pm, ring0, 0, pod_h, uo, vo)
    band(mb, acc[0], ring0, pod_h - .9, .6)
    for a, b, L, n in info:      # 받침 간판: 길 쪽 변마다
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if L > 8 and front_edge(mid, setback) and rng.random() < .8:
            w = min(L * .7, 11.0); t0 = rng.uniform(.1, max(.11, 1 - w / L - .1))
            if rng.random() < .4:      # LED 화면(이미지)
                sign(mb, a, b, t0, t0 + w / L, 3.8, w / 2, n, rng.randrange(16), 0.3, led=True)
            else:
                sign(mb, a, b, t0, t0 + w / L, 3.8, w / 2, n, rng.randrange(32), 0.3)
    if kind == "mid" and H > 28:
        for a, b, L, n in info:
            mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if L > 9 and front_edge(mid, setback) and rng.random() < .4:
                w = min(L * .6, 14.0); hgt = min(2 * w, H - pod_h - 4)
                if hgt > 8:
                    t0 = rng.uniform(.1, max(.11, 1 - w / L - .1))
                    sign(mb, a, b, t0, t0 + w / L, pod_h + 1, hgt, n, 16 + rng.randrange(16), 0.3, led=True)
                break
    cur = poly.buffer(-rng.uniform(3, 7) if kind == "tower" else -rng.uniform(1.5, 3), join_style=2)
    cur = biggest(cur)
    if cur is None or cur.area < 30:
        cur = poly.buffer(-1.5, join_style=2); cur = biggest(cur)
        if cur is None:
            roof(mb, ring0, pod_h); return
    z = pod_h
    ntier = rng.choice([1, 2, 2, 3]) if kind == "tower" else rng.choice([1, 1, 2])
    if mega:
        ntier = 4
    last = z
    for t in range(ntier):
        top = z + (H - pod_h) * ((t + 1) / ntier) ** (0.8 if ntier > 1 else 1)
        if t == ntier - 1:
            top = H
        ring = ring_of(cur)
        info = walls(mb, fm, ring, last, top, uo + t * 7.3, vo + last / NT.TILE_H)
        band(mb, acc[1] if t % 2 else acc[0], ring, top - .8, .5)
        # 모서리 세로 네온
        if kind == "tower" and d < 420:
            n = len(ring)
            for i in range(n):
                p0, p1, p2 = ring[i - 1], ring[i], ring[(i + 1) % n]
                v1 = (p1[0] - p0[0], p1[1] - p0[1]); v2 = (p2[0] - p1[0], p2[1] - p1[1])
                cr = v1[0] * v2[1] - v1[1] * v2[0]
                dot = v1[0] * v2[0] + v1[1] * v2[1]
                l1, l2 = math.hypot(*v1), math.hypot(*v2)
                if l1 > 3 and l2 > 3 and cr > 0 and dot / (l1 * l2) < .6 and rng.random() < .55:
                    mb.box(acc[(i + t) % 2], (p1[0], p1[1], (last + top) / 2), (.14, .14, top - last))
        # 탑 몸통을 덮는 큰 LED 포스터(기준 사진 2: 벽면 가득 컬러 이미지). 너비 ≤ 벽의 75 %, 높이는 너비의 2배
        if kind == "tower" and d < 400:
            for a, b, L, nrm in info:
                if L > 12 and rng.random() < .5 and top - last > 24:
                    w = min(L * .75, 26.0); hgt = min(2 * w, top - last - 6, 74.0); w = min(w, hgt / 2)
                    t0 = rng.uniform(.06, max(.07, 1 - w / L - .06))
                    sign(mb, a, b, t0, t0 + w / L, last + rng.uniform(2, max(2.1, top - last - hgt - 2)), hgt, nrm, 16 + rng.randrange(16), 0.45, led=True)
        # 큰 세로 간판(탑 몸통)
        if kind == "tower" and d < 330:
            for a, b, L, nrm in info:
                if L > 14 and rng.random() < .35:
                    h = min(top - last - 4, rng.uniform(22, 55)) if not mega else min(top - last - 4, 80)
                    if h > 8:
                        w = min(L * .5, h * .38)
                        t0 = rng.uniform(.1, max(.11, 1 - w / L - .1))
                        sign(mb, a, b, t0, t0 + w / L, last + rng.uniform(2, max(2.1, top - last - h - 2)), h, nrm, rng.randrange(32), 0.5, vertical=True)
        last = top
        if t < ntier - 1:
            nxt = biggest(cur.buffer(-rng.uniform(2.5, 6), join_style=2))
            if nxt is None or nxt.area < 60:
                break
            roof(mb, ring_of(cur), top)
            cur = nxt
    roof(mb, ring_of(cur), H)
    # 꼭대기 장식
    ring = ring_of(cur)
    band(mb, acc[0], ring, H - .1, .8, .2)
    if kind == "tower":
        band(mb, acc[1], ring, H - 6, .5, .15)
    rooftop(mb, ring, H, acc, rng, kind == "tower")
    return cur, H


def skeleton_building(mb, ring, H):
    """균열 근처 — 옷이 덜 입혀져 뼈대만 드러난 건물(세계관 초안 7)."""
    p = Polygon(ring); z = 0.0
    n = len(ring)
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        mb.beam("skel", (a[0], a[1], 0), (a[0], a[1], H), 0.45)
        mb.beam("skel", (a[0], a[1], H), (b[0], b[1], H), 0.45)
    zz = 4.0
    while zz < H:
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            mb.beam("skel", (a[0], a[1], zz), (b[0], b[1], zz), 0.25)
        zz += 4.0
    # 군데군데 입혀진 판 한두 장만 남기기
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        if rng.random() < .4:
            z0 = rng.uniform(0, H * .5); z1 = z0 + rng.uniform(6, 16)
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            mb.quad("fac_dark", [(a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1)],
                    [(0, 0), (L / NT.TILE_W, 0), (L / NT.TILE_W, (z1 - z0) / NT.TILE_H), (0, (z1 - z0) / NT.TILE_H)])


# ───────── 필지 나누기 ─────────
def split_poly(poly, maxw, depth=0):
    if poly.area < maxw * maxw * .55 or depth > 7:
        return [poly]
    xs = list(poly.minimum_rotated_rectangle.exterior.coords)[:4]
    e0 = (xs[1][0] - xs[0][0], xs[1][1] - xs[0][1]); e1 = (xs[2][0] - xs[1][0], xs[2][1] - xs[1][1])
    L0, L1 = math.hypot(*e0), math.hypot(*e1)
    if max(L0, L1) <= maxw * 1.35:
        return [poly]
    e = e0 if L0 >= L1 else e1
    ang = math.degrees(math.atan2(e[1], e[0]))
    c = poly.centroid
    r = affinity.rotate(poly, -ang, origin=c)
    x0, y0, x1, y1 = r.bounds
    cut = (x0 + x1) / 2 + rng.uniform(-.14, .14) * (x1 - x0)
    out = []
    for part in (r.intersection(sbox(x0 - 1, y0 - 1, cut, y1 + 1)), r.intersection(sbox(cut, y0 - 1, x1 + 1, y1 + 1))):
        for g in geoms(part):
            if g.geom_type == "Polygon" and g.area > 25:
                out += split_poly(affinity.rotate(g, ang, origin=c), maxw, depth + 1)
    return out


# ───────── 구역 짓기 ─────────
t0 = time.time()
lots = []         # (poly, d, kind, setback)
RIFT = (170.0, -300.0)
rift_blk = min([b for b in BLOCKS if b.area > 1500], key=lambda b: b.centroid.distance(Point(RIFT)))
for blk in BLOCKS:
    area = blk.area
    sb = 4.5 if area > 3000 else 2.5
    inner = biggest(blk.buffer(-sb, join_style=2))
    if inner is None or inner.area < 60:
        continue
    skel = blk is rift_blk
    if area > 24000:     # 큰 덩어리: 길 따라 작은 가게 띠 + 안쪽 큰 건물
        core = biggest(inner.buffer(-26, join_style=2))
        ring = inner.difference(core) if core is not None else inner
        for g in geoms(ring):
            if g.geom_type == "Polygon":
                for lot in split_poly(g, 15):
                    lots.append((lot, "shop", sb, skel))
        if core is not None:
            for lot in split_poly(core, 52):
                lots.append((lot, "auto", sb, skel))
    elif area > 4000:
        for lot in split_poly(inner, 38):
            lots.append((lot, "auto", sb, skel))
    else:
        for lot in split_poly(inner, 17):
            lots.append((lot, "auto", sb, skel))

# 대형 탑 세 동: 중심 가까운 큰 필지에서, 서로 150 m 이상 떨어지게
cand = sorted([(l[0].area, i) for i, l in enumerate(lots) if l[1] == "auto" and not l[3] and
               math.hypot(l[0].centroid.x - CORE[0], l[0].centroid.y - CORE[1]) < 230 and l[0].area > 900], reverse=True)
mega = {}
for _, i in cand:
    c = lots[i][0].centroid
    if all(math.hypot(c.x - lots[j][0].centroid.x, c.y - lots[j][0].centroid.y) > 150 for j in mega):
        mega[i] = [400, 350, 310][len(mega)]
    if len(mega) == 3:
        break

CORE_I = next(iter(mega))      # 가장 큰 대형탑 자리 = 원통 중심탑(홀로그램 원통이 있는 탑)
CORE_FOOT = None
C0PRE = lots[CORE_I][0].centroid
BUILT = []
towers = []       # 공중 다리용 (중심, 높이)
stats = {"tower": 0, "mid": 0, "shop": 0, "skel": 0}
for i, (lot, kind, sb, skel) in enumerate(lots):
    foot = biggest(lot.buffer(-1.6, join_style=2))
    if foot is None or foot.area < 28:
        continue
    foot = foot.simplify(0.4)
    c = foot.centroid
    d = math.hypot(c.x - CORE[0], c.y - CORE[1])
    if kind == "auto":
        h = 20 + 330 * math.exp(-(d / 230) ** 2) * rng.uniform(.4, 1.0)
        if foot.area < 250:
            h = min(h, 36)
        kind = "tower" if (foot.area > 500 and h > 95) else ("mid" if h > 34 else "shop")
        H = h if kind != "shop" else rng.uniform(8, 20)
    else:
        H = rng.uniform(7, 22) if d > 100 else rng.uniform(9, 26)
    if i not in mega:
        dcore = math.hypot(c.x - C0PRE.x, c.y - C0PRE.y)
        if dcore < 220:      # 중심탑 둘레는 낮게 비워 탑이 우뚝 보이게(기준 그림 구도)
            H = min(H, 20 + dcore * 0.38)
    BUILT.append((c.x, c.y, H))
    if skel:
        H = rng.uniform(26, 60); stats["skel"] += 1
        building(MBN, foot, H, d, "mid", sb, skeleton=True)
        continue
    if i in mega and i == CORE_I:
        CORE_FOOT = foot
        continue
    if i in mega:
        res = building(MBN, foot, mega[i], d, "tower", sb, mega=True)
        towers.append((res[0].centroid, mega[i], res[0])); stats["tower"] += 1
        continue
    res = building(MBN, foot, H, d, kind, sb)
    stats[kind] += 1
    if kind == "tower" and res:
        towers.append((res[0].centroid, H, res[0]))
print("건물", stats, round(time.time() - t0, 1), "s")

# 균열: 뼈대 건물 옆 세로 찢김(마젠타 빛 틈) + 어긋난 조각
rc = rift_blk.centroid
for _ in range(28):       # 어긋난 판 조각(빛 없이 뼈대색으로)
    x, y, z = rc.x + rng.uniform(-30, 30), rc.y + rng.uniform(-30, 30), rng.uniform(4, 70)
    s = rng.uniform(1.5, 5)
    MBN.box("skel", (x, y, z), (s, .2, s * rng.uniform(.4, 1.2)), rng.uniform(0, 3))

# 공중 다리: 높은 탑 둘 사이
towers.sort(key=lambda t: -t[1])
done = set()
for i, (ci, hi, pi) in enumerate(towers[:14]):
    for j, (cj, hj, pj) in enumerate(towers[:14]):
        if j <= i or (i, j) in done:
            continue
        dd = math.hypot(ci.x - cj.x, ci.y - cj.y)
        if 50 < dd < 170 and rng.random() < .2:
            done.add((i, j))
            z = min(hi, hj) * rng.uniform(.35, .75)
            yaw = math.atan2(cj.y - ci.y, cj.x - ci.x)
            mx, my = (ci.x + cj.x) / 2, (ci.y + cj.y) / 2
            MBN.box("fac_glass", (mx, my, z), (dd, 4.8, 4.2), yaw)
            MBN.box("conc", (mx, my, z - 2.4), (dd, 5.2, .35), yaw)
print("공중 다리", len(done))

# 홀로그램 고리: 가장 높은 탑 꼭대기
for (c, h, p) in towers[:3]:
    for k, (r, mat, tilt) in enumerate(((22, "neon_cya", 0.0), (30, "neon_mag", 0.0), (16, "neon_wht", 0.0))):
        z = h + 18 + k * 9
        N = 28
        for s in range(N):
            a0, a1 = 2 * math.pi * s / N, 2 * math.pi * (s + 1) / N
            MBN.quad(mat, [(c.x + r * math.cos(a0), c.y + r * math.sin(a0), z), (c.x + r * math.cos(a1), c.y + r * math.sin(a1), z),
                           (c.x + r * math.cos(a1), c.y + r * math.sin(a1), z + .16), (c.x + r * math.cos(a0), c.y + r * math.sin(a0), z + .16)])


# ───────── 중심탑(원통) + 홀로그램 사람 + 군중 + 공중선 + 빛 공 ─────────
def cyl(mb, mat, c, r, z0, z1, n=28, uoff=0.0):
    """원통 벽(창 질감이 되풀이되게 UV)."""
    for s in range(n):
        a0, a1 = 2 * math.pi * s / n, 2 * math.pi * (s + 1) / n
        L = r * (a1 - a0)
        u0, u1 = (uoff + s * L) / NT.TILE_W, (uoff + (s + 1) * L) / NT.TILE_W
        mb.quad(mat, [(c[0] + r * math.cos(a0), c[1] + r * math.sin(a0), z0), (c[0] + r * math.cos(a1), c[1] + r * math.sin(a1), z0),
                      (c[0] + r * math.cos(a1), c[1] + r * math.sin(a1), z1), (c[0] + r * math.cos(a0), c[1] + r * math.sin(a0), z1)],
                [(u0, z0 / NT.TILE_H), (u1, z0 / NT.TILE_H), (u1, z1 / NT.TILE_H), (u0, z1 / NT.TILE_H)])


def disc(mb, mat, c, r, z, n=28):
    mb.poly(mat, [(c[0] + r * math.cos(2 * math.pi * s / n), c[1] + r * math.sin(2 * math.pi * s / n), z) for s in range(n)], up=True,
            uv_scale=NT.ROOF_M if mat == "roof" else None)


cc = CORE_FOOT.centroid if CORE_FOOT is not None else Point(CORE)
CR = min(30.0, math.sqrt(CORE_FOOT.area / math.pi) * 0.85) if CORE_FOOT is not None else 26.0
C0 = (cc.x, cc.y)
HT = 380.0
# 받침: 넓은 원판 + 마젠타 큰 고리(그림 속 탑 밑동의 분홍 고리)
cyl(MBN, "fac_vio", C0, CR * 1.45, 0, 20, 36, 3)
disc(MBN, "roof", C0, CR * 1.45, 20, 36)
for k in range(7):                                   # 밑동의 분홍 고리: 면 대신 가는 선 일곱 줄
    MBN.ring("neon_mag", C0, 14.0 + k * .6, CR * 1.45 + .25, .1, 36)
MBN.ring("neon_cya", C0, 20.0, CR * 1.45 + .25, .12, 36)
MBN.ring("neon_blu", C0, .3, CR * 1.5, .12, 36)
# 홀로그램 홀(24~150 m): 가운데가 비어 있고 고리·세로 살이 원통을 이룬다. 안에 홀로그램 사람
HZ0, HZ1 = 24.0, 150.0
for k in range(4):
    a = math.pi / 2 * k + .4
    MBN.box("conc", (C0[0] + CR * .93 * math.cos(a), C0[1] + CR * .93 * math.sin(a), (HZ0 + HZ1) / 2), (2.6, 2.6, HZ1 - HZ0), a)
    MBN.box("neon_cya", (C0[0] + CR * 1.0 * math.cos(a), C0[1] + CR * 1.0 * math.sin(a), (HZ0 + HZ1) / 2), (.12, .12, HZ1 - HZ0), a)
z = HZ0
while z < HZ1:
    MBN.ring("neon_vio" if int(z / 3) % 2 else "neon_mag", C0, z, CR * .98, .09, 28)
    z += 2.0
for s in range(28):
    a = 2 * math.pi * s / 28
    MBN.box("neon_blu", (C0[0] + CR * .98 * math.cos(a), C0[1] + CR * .98 * math.sin(a), (HZ0 + HZ1) / 2), (.07, .07, HZ1 - HZ0), a)
MBN.ring("neon_vio", C0, HZ0, CR * .98, .12, 28)
# 홀로그램 사람(선 모양 고리를 쌓아 만든 사람 윤곽). 키 62 m
FIG_H = 62.0
PROF = [(0, .02), (.03, .05), (.12, .045), (.3, .052), (.45, .075), (.50, .085), (.56, .07), (.62, .062), (.70, .085), (.78, .105), (.82, .09), (.84, .035),
        (.86, .03), (.875, .052), (.90, .062), (.935, .06), (.96, .045), (.985, .02), (1.0, 0.0)]
def prof_r(t):
    for (t0, r0), (t1, r1) in zip(PROF[:-1], PROF[1:]):
        if t0 <= t <= t1:
            return (r0 + (r1 - r0) * (t - t0) / max(1e-6, t1 - t0)) * FIG_H
    return 0.0
FZ = HZ0 + 6
for k in range(int(FIG_H)):
    t = k / FIG_H; r = prof_r(t)
    if r > .4:
        MBN.ring("neon_mag", (C0[0], C0[1]), FZ + k, r, .1, 22)
for s in range(10):
    a = 2 * math.pi * s / 10
    for k in range(0, int(FIG_H) - 1):
        r0, r1 = prof_r(k / FIG_H), prof_r((k + 1) / FIG_H)
        if r0 > .4 and r1 > .4:
            MBN.quad("neon_vio", [(C0[0] + r0 * math.cos(a) - .12, C0[1] + r0 * math.sin(a), FZ + k), (C0[0] + r0 * math.cos(a) + .12, C0[1] + r0 * math.sin(a), FZ + k),
                                  (C0[0] + r1 * math.cos(a) + .12, C0[1] + r1 * math.sin(a), FZ + k + 1), (C0[0] + r1 * math.cos(a) - .12, C0[1] + r1 * math.sin(a), FZ + k + 1)])
# 탑 몸통: 단을 줄이며 올라가는 원통
CUM = 0
for (za, zb, rr, th) in ((HZ1, 240, 1.0, "fac_blu"), (240, 315, .84, "fac_glass"), (315, HT, .66, "fac_vio")):
    cyl(MBN, th, C0, CR * rr, za, zb, 28, CUM); CUM += 5
    MBN.ring("neon_cya" if th != "fac_vio" else "neon_mag", C0, zb - 1.2, CR * rr + .2, .12, 28)
    MBN.ring("neon_cya" if th != "fac_vio" else "neon_mag", C0, zb - 0.6, CR * rr + .2, .12, 28)
    disc(MBN, "roof", C0, CR * rr, zb, 28)
    for s in range(0, 28, 4):
        a = 2 * math.pi * s / 28
        MBN.box("neon_blu" if s % 8 else "neon_mag", (C0[0] + CR * rr * math.cos(a), C0[1] + CR * rr * math.sin(a), (za + zb) / 2), (.16, .16, zb - za), a)
MBN.box("conc", (C0[0], C0[1], HT + 25), (1.2, 1.2, 50))
MBN.box("neon_red", (C0[0], C0[1], HT + 51), (.7, .7, .7))
for k, (zr, rr, mat) in enumerate(((HT + 30, 20, "neon_cya"), (HT + 38, 26, "neon_mag"))):
    MBN.ring(mat, C0, zr, rr, .18, 32)
# 탑 몸통 큰 세로 간판(파랑·보라 판)
for k, th in enumerate((0.6, 2.2, 3.8, 5.3)):
    rr = CR * (1.0 if k % 2 == 0 else .98)
    a0, a1 = th - .28, th + .28
    A = (C0[0] + rr * math.cos(a0), C0[1] + rr * math.sin(a0)); B = (C0[0] + rr * math.cos(a1), C0[1] + rr * math.sin(a1))
    sign(MBN, A, B, 0, 1, 160 + 12 * k, 62, (math.cos(th), math.sin(th)), [16, 17, 24, 21][k] if True else 0, 0.6, vertical=False, led=True)
# 쌍둥이 작은 원통탑(그림에서 큰 탑 옆에 붙은 짙은 원통)
T2 = (C0[0] + CR * 1.9 * math.cos(.9), C0[1] + CR * 1.9 * math.sin(.9)); R2 = CR * .62
cyl(MBN, "fac_vio", T2, R2, 0, 300, 24, 9)
MBN.ring("neon_cya", T2, 180, R2 + .2, .14, 24); MBN.ring("neon_mag", T2, 296, R2 + .2, .14, 24)
disc(MBN, "roof", T2, R2, 300, 24)
for s in range(0, 24, 3):
    a = 2 * math.pi * s / 24
    MBN.box("neon_blu", (T2[0] + R2 * math.cos(a), T2[1] + R2 * math.sin(a), 150), (.14, .14, 300), a)

# 군중: 중심탑 둘레 길·광장 위에 작은 사람들
crowd_area = ROADS.intersection(Point(C0).buffer(170))
crowd_n = 0
for g in geoms(crowd_area):
    if g.geom_type != "Polygon" or g.area < 50:
        continue
    minx, miny, maxx, maxy = g.bounds
    for _ in range(int(min(400, g.area / 30))):
        p = Point(rng.uniform(minx, maxx), rng.uniform(miny, maxy))
        if g.contains(p):
            yaw = rng.uniform(0, 6.28)
            MBN.box("car", (p.x, p.y, .85), (.5, .35, 1.7), yaw)
            MBN.box("conc", (p.x, p.y, 1.82), (.2, .2, .2), yaw)
            crowd_n += 1
print("군중", crowd_n)


# 하늘을 나는 자동차 차체 단면표: (앞뒤 위치 f, 반폭, 윗면 높이, 밑면 높이) m, 길이 약 5.2 m(보통 승용차).
# 가운데(f -0.85~0.75)는 윗면을 낮춰 지붕 없이 위가 열린 자리(좌석)가 된다. 앞은 보닛, 뒤는 트렁크. 눈으로 맞춘 값(근거 없음)
BODY = [(-2.6, .82, .72, .32), (-2.45, .98, .86, .24), (-1.0, 1.0, .92, .2), (-.85, .98, .5, .2), (.75, .98, .5, .2),
        (.9, .98, .84, .2), (1.9, .95, .76, .22), (2.45, .86, .62, .28), (2.62, .7, .46, .34)]


def _sec(w, top, bot):
    """차체 단면 하나(모서리를 깎은 십각형). 윗어깨가 둥글어 위·옆 빛을 받아 비친다."""
    return [(.62 * w, top), (.95 * w, bot + .78 * (top - bot)), (w, .5 * (top + bot)), (.92 * w, bot + .06), (.55 * w, bot),
            (-.55 * w, bot), (-.92 * w, bot + .06), (-w, .5 * (top + bot)), (-.95 * w, bot + .78 * (top - bot)), (-.62 * w, top)]


def fly_car(mb, x, y, z, yaw, s=1.0):
    """하늘을 나는 자동차. 바퀴 대신 네 귀퉁이에 부양 장치가 있고, 지붕이 없어 위가 열려 있다(실내는 좌석만, 사용자 2026-12-16
    "하늘 나는건 비행기가 아니라 자동차 … 뚜껑도 지워 … 좀더 자동차처럼"). 빛은 앞등·꼬리등·부양 장치 아래 추진 빛만 단다(네온 띠 없음)."""
    cs, sn = math.cos(yaw), math.sin(yaw)
    def at(f, l, h):
        return (x + (f * cs - l * sn) * s, y + (f * sn + l * cs) * s, z + h * s)
    mb.loft("hull", [[at(f, l, h) for (l, h) in _sec(w, top, bot)] for (f, w, top, bot) in BODY])
    for sgn in (-1, 1):
        mb.box("hull", at(-.05, sgn * .9, .66), (1.6 * s, .08 * s, .34 * s), yaw)              # 좌석 옆 문 안쪽 벽
        mb.beam("metal_d", at(.9, sgn * .88, .84), at(.5, sgn * .8, 1.28), .06 * s)             # 앞유리 틀(유리·지붕 없음)
        for f in (.2, -.55):                                                                    # 좌석 넷(앞뒤 두 줄)
            mb.box("metal_d", at(f, sgn * .45, .58), (.5 * s, .48 * s, .14 * s), yaw)
            mb.box("metal_d", at(f - .27, sgn * .45, .82), (.1 * s, .46 * s, .5 * s), yaw)
    mb.beam("metal_d", at(.5, -.8, 1.28), at(.5, .8, 1.28), .06 * s)
    th = rng.choice(["neon_wht", "neon_ora", "neon_ylw"])
    for f in (-1.65, 1.6):                                                                      # 바퀴 자리의 부양 장치 넷
        for sgn in (-1, 1):
            c = at(f, sgn * 1.02, 0)
            mb.ring("metal_d", (c[0], c[1]), z + .12 * s, .42 * s, .32 * s, 12)
            disc(mb, "metal_d", (c[0], c[1]), .42 * s, z + .44 * s, 12)
            disc(mb, "metal", (c[0], c[1]), .3 * s, z + .45 * s, 12)
            mb.poly(th, [(c[0] + .3 * s * math.cos(2 * math.pi * q / 12), c[1] + .3 * s * math.sin(2 * math.pi * q / 12), z + .11 * s) for q in range(12)], up=False)   # 아래로 내뿜는 추진 빛
    fr, rr = rng.choice(FRONTS), rng.choice(REARS)
    for l in (-.55, .55):
        mb.box(fr, at(2.56, l, .46), (.08 * s, .38 * s, .1 * s), yaw)                         # 앞등 둘
    mb.box(rr, at(-2.58, 0, .62), (.06 * s, 1.3 * s, .08 * s), yaw)                           # 꼬리등 한 줄


def hover(mb, x, y, z, yaw, k=1.0, glow=None, tail=None):
    """히어로 시점 앞의 하늘을 나는 자동차(k = 크기 배율)."""
    fly_car(mb, x, y, z, yaw, k)


def orb(mb, c, r, mat):
    """빛 공: 속이 찬 공이 아니라 가는 위선·경선으로 그린 홀로그램 공."""
    for j in range(1, 8):
        th = math.pi * j / 8
        mb.ring(mat, (c[0], c[1]), c[2] + r * math.cos(th), r * math.sin(th), .1, 28)
    for i in range(10):
        a = math.pi * i / 10
        pts = [(c[0] + r * math.sin(t) * math.cos(a) * s_, c[1] + r * math.sin(t) * math.sin(a) * s_, c[2] + r * math.cos(t)) for s_ in (1,) for t in [math.pi * q / 16 for q in range(17)]]
        pts2 = [(c[0] - r * math.sin(t) * math.cos(a), c[1] - r * math.sin(t) * math.sin(a), c[2] + r * math.cos(t)) for t in [math.pi * q / 16 for q in range(17)]]
        for pp in (pts, pts2):
            for p0, p1 in zip(pp[:-1], pp[1:]):
                mb.beam(mat, p0, p1, .08)
    mb.ring("neon_wht", c, c[2] - .05, r * 1.18, .08, 28)

# 기준 시점 '히어로': 높은 옥상 가장자리에서 중심탑을 바라본다(사용자가 준 기준 그림 구도).
# 옥상 자리: 중심탑에서 약 250 m 떨어진 둘레 중 주변 건물이 가장 낮은 곳에 옥상 건물 한 동을 따로 세운다.
best = None
for k in range(36):
    a = 2 * math.pi * k / 36
    px, py = C0[0] + 190 * math.cos(a), C0[1] + 190 * math.sin(a)
    if abs(px) > HALF - 40 or abs(py) > HALF - 40:
        continue
    sc_ = sum(h for (x, y, h) in BUILT if math.hypot(x - px, y - py) < 70)
    if best is None or sc_ < best[0]:
        best = (sc_, px, py)
_, hx, hy = best
fx, fy = C0[0] - hx, C0[1] - hy; fl = math.hypot(fx, fy); fx, fy = fx / fl, fy / fl
lx, ly = -fy, fx
hh = 175.0
yawh = math.atan2(fy, fx)
PW = 30.0           # 옥상 한 변(m)
CAMF = 2.0          # 카메라는 옥상 가운데서 앞으로 2 m: 앞 난간까지 13 m 라 옥상 바닥·설비가 화면 아래에 보인다


def R(f, l, h=0.0):
    """옥상 가운데 기준 (앞 f, 옆 l, 높이 h) → 세계 좌표. 앞 = 중심탑 쪽."""
    return (hx + fx * f + lx * l, hy + fy * f + ly * l, hh + h)


ringh = [(R(f, l)[0], R(f, l)[1]) for f, l in ((-PW / 2, -PW / 2), (PW / 2, -PW / 2), (PW / 2, PW / 2), (-PW / 2, PW / 2))]
walls(MBN, "fac_vio", ring_of(Polygon(ringh)), 0, hh, 3.0, 0.0)
roof(MBN, ring_of(Polygon(ringh)), hh)
band(MBN, "neon_mag", ring_of(Polygon(ringh)), hh - 1.2, .5)
# 난간: 낮은 턱(콘크리트) + 쇠 기둥·손잡이. 턱 안쪽 윗모서리에 가는 네온선 한 줄(건물이라 허용, 사용자 지시 "난간에는 가는 네온선")
P2 = PW / 2
for (f0, l0, f1, l1) in ((P2, -P2, P2, P2), (-P2, -P2, -P2, P2), (-P2, -P2, P2, -P2), (-P2, P2, P2, P2)):
    L = math.hypot(f1 - f0, l1 - l0)
    inw = (-1 if f0 == f1 and f0 > 0 else 1 if f0 == f1 else 0, -1 if l0 == l1 and l0 > 0 else 1 if l0 == l1 else 0)   # 안쪽 방향(f, l)
    mf, ml = (f0 + f1) / 2 + inw[0] * .25, (l0 + l1) / 2 + inw[1] * .25
    along_f = f0 != f1
    MBN.box("conc", R(mf, ml, .3), (L if along_f else .5, .5 if along_f else L, .6), yawh)
    nf, nl = mf + inw[0] * .27, ml + inw[1] * .27
    MBN.box("rail", R(nf, nl, .57), (L if along_f else .05, .05 if along_f else L, .05), yawh)
    MBN.box("metal", R(mf, ml, 1.15), (L if along_f else .08, .08 if along_f else L, .08), yawh)          # 손잡이
    MBN.box("metal", R(mf, ml, .9), (L if along_f else .04, .04 if along_f else L, .04), yawh)           # 가운데 살
    for t in range(int(L / 2.0) + 1):
        q = -L / 2 + t * L / int(L / 2.0)
        MBN.box("metal", R(mf + (q if along_f else 0), ml + (0 if along_f else q), .88), (.07, .07, .56), yawh)


def ac_unit(f, l, w=2.4, d=1.3, h=1.1):
    """실외기: 쇠 상자 + 위에 팬 두 개(테·날개·가운데 축) + 옆 통풍 살."""
    MBN.box("metal", R(f, l, h / 2 + .12), (d, w, h), yawh)
    for t in (-1, 1):
        MBN.box("metal_d", R(f, l + t * w * .38, .06), (d * .9, .12, .12), yawh)  # 받침
    for s_ in (-.25, .25):
        cx, cy, _ = R(f, l + s_ * w, 0)
        MBN.box("metal_d", (cx, cy, hh + h + .13), (d * .82, d * .82, .02), yawh)  # 팬 구멍 안쪽(어둡게)
        MBN.ring("metal", (cx, cy), hh + h + .12, d * .4, .1, 16)                  # 팬 테
        for bl in range(4):                                                        # 날개 넷
            MBN.box("metal", (cx, cy, hh + h + .17), (d * .74, .12, .02), yawh + bl * math.pi / 4 + .3)
        MBN.box("metal_d", (cx, cy, hh + h + .2), (.16, .16, .08), yawh)
    for q in range(6):                                                             # 옆 통풍 살
        MBN.box("metal_d", R(f - d / 2 - .01, l - w * .4 + q * w * .16, h * .55 + .12), (.02, w * .12, h * .6), yawh)


def pipe(a, b, r=.16, hgt=.45, mat="metal"):
    """옥상 바닥을 따라가는 배관 + 받침(2 m 마다)."""
    A, B = R(a[0], a[1], hgt), R(b[0], b[1], hgt)
    MBN.beam(mat, A, B, r * 2)
    L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, int(L / 2.0))
    for t in range(n + 1):
        f, l = a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n
        MBN.box("metal_d", R(f, l, hgt / 2), (.1, .1, hgt), yawh)


# 옥상 설비: 화면 안(카메라 앞 5~13 m, 좌우 ±9 m)에 놓는다. 오른쪽 앞(f 11.5, l 2.5)은 러너 자리라 비운다
for (f, l) in ((9.2, -6.0), (11.4, -6.0), (9.2, -8.8)):
    ac_unit(f, l)
ac_unit(-4, 8, 3.0, 1.6, 1.4)
# 물탱크: 다리 넷 위 원통
tk = R(12.6, 9.6); TR = 1.3
for q in range(4):
    a_ = math.pi / 4 + q * math.pi / 2
    MBN.box("metal_d", (tk[0] + TR * .7 * math.cos(a_), tk[1] + TR * .7 * math.sin(a_), hh + .6), (.16, .16, 1.2))
MBN.ring("metal", (tk[0], tk[1]), hh + 1.2, TR, 2.6, 20)
disc(MBN, "metal", (tk[0], tk[1]), TR, hh + 3.8, 20)
for zz in (1.8, 2.9):
    MBN.ring("metal_d", (tk[0], tk[1]), hh + zz, TR + .03, .08, 20)                 # 테 두 줄
MBN.beam("metal", R(12.6 - TR - .1, 9.6, .1), R(12.6 - TR - .1, 9.6, 3.8), .08)      # 사다리 옆대
# 계단실: 왼쪽 옆, 문은 앞(탑 쪽)으로. 문 위 작은 흰 등(가로등과 같은 흰빛)
MBN.box("conc", R(6.0, -11.2, 1.7), (4.2, 3.6, 3.4), yawh)
MBN.poly("roof", [R(f, l, 3.41) for f, l in ((3.9, -13.0), (8.1, -13.0), (8.1, -9.4), (3.9, -9.4))], up=True, uv_scale=NT.ROOF_M)
MBN.box("metal_d", R(8.11, -11.2, 1.05), (.05, 1.1, 2.1), yawh)                      # 문
MBN.box("lamp", R(8.15, -11.2, 2.45), (.08, .5, .08), yawh)
# 배관: 실외기 → 앞 난간 따라 → 물탱크
pipe((8.4, -6.0), (-12.0, -6.0))
pipe((10.0, -5.2), (10.0, 8.3), .12, .3)          # 실외기에서 물탱크 쪽으로 바닥을 가로지르는 관
pipe((10.0, 8.3), (11.2, 8.3), .12, .3)
# 러너 자리: 상자 러너는 뺐다(러너는 다른 세션 담당). 게임이 이 자리에 러너를 세울 수 있게 빈 점만 남긴다
RUNNER = R(11.5, 2.5)
HERO = {"loc": R(CAMF, -1.0, 5.5), "tgt": (C0[0] + lx * 12, C0[1] + ly * 12, 118.0), "f": (fx, fy), "l": (lx, ly), "z": hh}
print("히어로 시점", [round(v) for v in HERO["loc"]])
rx, ry, rz = RUNNER
for k in range(3):        # 안테나 + 빨간 경고등
    ax, ay, _ = R(9.5 - k * 1.2, 9.5 + k * 2.0)
    ah = 12 + k * 5
    MBN.box("metal", (ax, ay, rz + ah / 2), (.35, .35, ah))
    MBN.box("neon_red", (ax, ay, rz + ah + .2), (.3, .3, .3))
# 호버크래프트(앞쪽에 크게 · 멀리 작게)와 빛 공
def rel(dist, lat, dz):
    return (HERO["loc"][0] + fx * dist + lx * lat, HERO["loc"][1] + fy * dist + ly * lat, HERO["loc"][2] + dz)
HOVERS = []
# 높이(dz)는 옥상 난간 턱 위로 보이게(카메라에서 내려다보는 각 15° 안쪽) 맞춘 값
for (dist, lat, dz, dyaw, k, g, t) in ((34, 10, -7, .15, 1.3, "neon_blu", "neon_mag"), (55, -20, -12, 2.95, 1.3, "neon_vio", "neon_mag"), (130, 70, -30, -.1, 1.8, "neon_blu", "neon_mag"),
                                       (110, -90, -26, .2, 1.3, "neon_blu", "neon_mag"), (170, 15, -40, 3.0, 1.4, "neon_cya", "neon_mag"), (150, 110, -36, -.25, 1.5, "neon_blu", "neon_mag"),
                                       (200, -60, -48, .1, 1.2, "neon_blu", "neon_mag"), (240, 30, -55, 2.9, 1.2, "neon_vio", "neon_mag")):
    px, py, pz = rel(dist, lat, dz)
    HOVERS.append((px, py, pz))
    hover(MBN, px, py, pz, math.atan2(lx, -ly) * 0 + math.atan2(ly, lx) + dyaw if abs(dyaw) > 2 else math.atan2(ly, lx) + dyaw, k, g, t)

# 고가 도로: 큰 길을 따라
def avenue_y(x):
    return -70 - 0.58 * (x + 120)

VW, VZ = 15.0, 15.0
xs = list(range(-HALF, HALF + 1, 20))
for a, b in zip(xs[:-1], xs[1:]):
    ya, yb = avenue_y(a), avenue_y(b)
    dx, dy = b - a, yb - ya; L = math.hypot(dx, dy); nx, ny = -dy / L, dx / L
    w = VW / 2
    P = lambda x, y, s, z: (x + nx * s * w, y + ny * s * w, z)
    MBN.quad("deck", [P(a, ya, -1, VZ), P(b, yb, -1, VZ), P(b, yb, 1, VZ), P(a, ya, 1, VZ)])
    MBN.quad("deck", [P(a, ya, 1, VZ - 1.6), P(b, yb, 1, VZ - 1.6), P(b, yb, -1, VZ - 1.6), P(a, ya, -1, VZ - 1.6)])
    MBN.quad("deck", [P(a, ya, -1, VZ - 1.6), P(b, yb, -1, VZ - 1.6), P(b, yb, -1, VZ), P(a, ya, -1, VZ)])
    MBN.quad("deck", [P(b, yb, 1, VZ - 1.6), P(a, ya, 1, VZ - 1.6), P(a, ya, 1, VZ), P(b, yb, 1, VZ)])
    for s in (-1, 1):
        MBN.quad("conc", [P(a, ya, s, VZ), P(b, yb, s, VZ), P(b, yb, s, VZ + 1.1), P(a, ya, s, VZ + 1.1)])
    if (a // 20) % 2 == 0:  # 기둥
        mx, my = (a + b) / 2, (ya + yb) / 2
        MBN.box("conc", (mx, my, VZ / 2 - .8), (2.6, 2.6, VZ - 1.6), math.atan2(dy, dx))

# 공원: 데이터 기둥(이세계 뼈대에서 솟은 빛기둥)
for p in PARKS:
    minx, miny, maxx, maxy = p.bounds
    x = minx
    while x < maxx:
        y = miny
        while y < maxy:
            if p.buffer(-3).contains(Point(x, y)) and rng.random() < .5:
                h = rng.uniform(4, 9)
                MBN.box("conc", (x, y, h / 2), (.5, .5, h))
            y += 24
        x += 24


# 차량: 길 위 땅 차량 · 공중 차량
def car(mb, x, y, z, yaw, glow=None):
    """땅·공중 차량. 실내는 비워 두어(지붕 + 기둥 네 개) 바깥 빛이 안으로 비친다. 앞등·꼬리등만 단다(사용자 2026-12-13)."""
    cs, sn = math.cos(yaw), math.sin(yaw)
    def at(f, l, h):
        return (x + f * cs - l * sn, y + f * sn + l * cs, z + h)
    mb.box("car", at(0, 0, .42), (4.4, 1.9, .5), yaw)                         # 차대
    mb.box("car", at(-.2, 0, 1.38), (2.4, 1.7, .08), yaw)                      # 지붕
    for f in (-1.2, 1.0):
        for l in (-.8, .8):
            mb.box("car", at(f, l, .88), (.08, .08, .98), yaw)                  # 기둥(실내는 빔)
    fr, rr = rng.choice(FRONTS), rng.choice(REARS)
    for l in (-.65, .65):
        mb.box(fr, at(2.2, l, .5), (.1, .5, .16), yaw)                         # 앞등 둘
    mb.box(rr, at(-2.2, 0, .55), (.1, 1.5, .14), yaw)                          # 꼬리등 한 줄


R_DRIVE = ROADS.buffer(-3)
for _ in range(60):
    for _try in range(20):
        p = Point(rng.uniform(-HALF, HALF), rng.uniform(-HALF, HALF))
        if R_DRIVE.contains(p):
            break
    else:
        continue
    bd = ROADS.boundary
    s = bd.project(p); a, b = bd.interpolate(max(0, s - 2)), bd.interpolate(s + 2)
    yaw = math.atan2(b.y - a.y, b.x - a.x) + (math.pi if rng.random() < .5 else 0)
    car(MBN, p.x, p.y, 0.05, yaw, rng.choice(["neon_cya", "neon_mag"]))
for _ in range(10):      # 고가 위 차량
    x = rng.uniform(-HALF + 20, HALF - 20); s = rng.choice((-1, 1)) * 3.2
    dy = -0.58; L = math.hypot(1, dy); nx, ny = -dy / L, 1 / L
    car(MBN, x + nx * s, avenue_y(x) + ny * s, VZ + .05, math.atan2(dy, 1) + (0 if s > 0 else math.pi), rng.choice(["neon_cya", "neon_mag"]))
for _ in range(46):      # 공중 차량 + 꼬리 빛
    ang = rng.choice([AVE, AVE + math.pi / 2]) + rng.choice([0, math.pi]) + rng.uniform(-.05, .05)
    x, y, z = rng.uniform(-HALF, HALF), rng.uniform(-HALF, HALF), rng.uniform(25, 170)
    glow = rng.choice(["cya", "mag", "ora"])
    fly_car(MBN, x, y, z, ang)


# 가로등: 길 가장자리마다 기둥 + 길 쪽으로 뻗은 팔 + 선처럼 긴 막대 등(둥근 등이 아님, 기준 그림의 거리 사진처럼).
# 간격 30 m · 막대 길이 3.4 m · 굵기 0.45 m 는 눈으로 맞춘 값(근거 없음).
def lamps_along(ring_coords):
    ls = LineString(ring_coords)
    s = rng.uniform(0, 20)
    while s < ls.length:
        p = ls.interpolate(s); a, c = ls.interpolate(max(0, s - 1.5)), ls.interpolate(min(ls.length, s + 1.5))
        tx, ty = c.x - a.x, c.y - a.y; tl = math.hypot(tx, ty) or 1
        nx, ny = -ty / tl, tx / tl
        if not ROADS.contains(Point(p.x + nx * 2.5, p.y + ny * 2.5)):
            nx, ny = -nx, -ny
            if not ROADS.contains(Point(p.x + nx * 2.5, p.y + ny * 2.5)):
                s += 30; continue
        px, py = p.x + nx * 0.7, p.y + ny * 0.7
        H = rng.choice([8.5, 9.0, 9.5]); yaw = math.atan2(ny, nx)
        MBN.box("conc", (px, py, H / 2), (.28, .28, H))
        MBN.box("conc", (px + nx * 1.7, py + ny * 1.7, H), (3.4, .2, .2), yaw)
        MBN.box("lamp", (px + nx * 2.3, py + ny * 2.3, H - .26), (3.4, .45, .18), yaw)
        s += 30 * rng.uniform(.85, 1.15)


for r in plan["roads"]:
    lamps_along(r["ext"])
    for h in r["holes"]:
        lamps_along(h)

# 먼 배경: 구역 바깥 빽빽한 탑들(안개 속 실루엣)
# 두 겹: 1900 m 안은 예전 그대로, 그 밖(1900~3600 m)은 낮고 성긴 건물을 더 깔아 지평선까지 도시가 이어지게 한다.
# 먼 겹은 안개에 거의 다 묻혀 윤곽만 남는다(항공 시점에서 도시 끝이 딱 끊기지 않게). 개수·거리는 렌더를 보고 맞춘 값(근거 없음)
FAR = [(HALF * 1.0, 1900, 1.0)] * 330 + [(1900, 3600, .55)] * 420
for (r0, r1, hk) in FAR:
    a = rng.uniform(0, 2 * math.pi); r = rng.uniform(r0, r1)
    x, y = r * math.cos(a), r * math.sin(a)
    if max(abs(x), abs(y)) < HALF + 8:
        continue
    w, dpt = rng.uniform(22, 70), rng.uniform(22, 70)
    yaw = rng.choice([AVE, AVE + math.pi / 2])
    fp = affinity.rotate(sbox(x - w / 2, y - dpt / 2, x + w / 2, y + dpt / 2), math.degrees(yaw), origin=(x, y))
    if fp.intersects(sbox(-HALF, -HALF, HALF, HALF)):
        continue
    H = (rng.uniform(30, 90) + (90 * rng.random() ** 3) * (1 if r < 1200 else .6)) * hk
    th = rng.choice(["dark", "sand", "slate", "blu", "rust", "vio"])
    ring = ring_of(fp)
    walls(MBF, "fac_" + th, ring, 0, H, rng.uniform(0, 20), 0)
    roof(MBF, ring, H)
    pass

# 바닥
MBN.quad("ground", [(-HALF, -HALF, 0), (HALF, -HALF, 0), (HALF, HALF, 0), (-HALF, HALF, 0)], [(0, 0), (1, 0), (1, 1), (0, 1)])
MBF.quad("void", [(-9000, -9000, -.08), (9000, -9000, -.08), (9000, 9000, -.08), (-9000, 9000, -.08)])

nq = sum(len(b.faces) for b in MBN.bm.values()); nf = sum(len(b.faces) for b in MBF.bm.values())
print("면(zone)", nq, "면(far)", nf)
objs = MBN.build(mats) + MBF.build(mats)
for o in objs:      # 공중 차량 선체만 부드럽게(둥근 어깨에 빛이 길게 비치게), 나머지는 각지게
    o.data.polygons.foreach_set("use_smooth", [o.name == "hull"] * len(o.data.polygons))
tri = sum(len(o.data.polygons) * (1 if len(o.data.polygons) and len(o.data.polygons[0].vertices) == 3 else 2) for o in objs)
print("오브젝트", len(objs), "대략 삼각형", tri)

zone_objs = [o for o in objs if not o.name.startswith("far_")]
far_objs = [o for o in objs if o.name.startswith("far_") and o.name != "far_void"]
if not args.no_glb:
    # 러너 자리 표시(빈 점): 게임이 히어로 옥상에 러너를 세울 곳. 앞(+X 로컬)이 중심탑 쪽
    spot = bpy.data.objects.new("spot_runner", None); sc.collection.objects.link(spot)
    spot.location = RUNNER; spot.rotation_euler = (0, 0, yawh)
    export_glb(os.path.join(OUT, "city_zone.glb"), zone_objs + far_objs + [spot])

# ───────── 렌더 ─────────
# 거리 안개: 가까운 곳부터 고르게(LINEAR) 짙어져 멀수록 보랏빛으로 흐려진다(기준 그림의 깊이감). (시작 m, 깊이 m, 최대 세기)
# 안개색 = 하늘의 지평선 색이라 먼 건물이 하늘에 이음 없이 녹는다. preview/index.html 의 three.js 안개도 이 값에 맞춘다.
# 값은 렌더를 보고 맞춤(2026-12-16, 근거 없음)
NIGHT_FOG, NIGHT_MIST = (0.17, 0.08, 0.38), (30, 2000, 1.0)
DAY_FOG, DAY_MIST = (0.74, 0.81, 0.92), (60, 3000, 1.0)
views = [v for v in args.views.split(",") if v]
if views:
    if args.day:
        sky_world(sc, zenith=(0.22, 0.42, 0.85), horizon=DAY_FOG, strength=1.0)
        setup_cycles(sc, args.w, args.h, args.samples, gpu=args.gpu)
        set_mist(sc, *DAY_MIST[:2], falloff="LINEAR")
        boost_emission(0.0)                      # 빛나는 재질 전부 끔(LED 화면만 낮에도 보이게 남김: 기준 사진처럼)
        mats["led"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 2.0
        sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 4.0; sun.angle = 0.03; sun.color = (1.0, 0.95, 0.85)
        so = bpy.data.objects.new("sun", sun); so.rotation_euler = (math.radians(55), math.radians(10), math.radians(-40)); sc.collection.objects.link(so)
        gl = compositor_glow(sc, fog_color=DAY_FOG, fog_mist=DAY_MIST[2], bloom=0.0, threshold=2.0, keep_sky=True)
    else:
        sky_world(sc, zenith=(0.006, 0.012, 0.07), horizon=NIGHT_FOG, strength=1.0)
        setup_cycles(sc, args.w, args.h, args.samples, gpu=args.gpu)
        set_mist(sc, *NIGHT_MIST[:2], falloff="LINEAR")
        boost_emission(4.0)
        # 보조 빛(번짐 대신): 거리 높이에서 분홍·시안 은은한 면광 두 개
        for loc, col, e in (((-300, -300, 220), (0.5, 0.2, 1.0), 6e5), ((350, 250, 260), (0.15, 0.5, 1.0), 6e5)):
            ld = bpy.data.lights.new("fill", "POINT"); ld.energy = e; ld.color = col; ld.shadow_soft_size = 60
            lo = bpy.data.objects.new("fill", ld); lo.location = loc; sc.collection.objects.link(lo)
        # 앞 옥상의 러너와 바닥이 까맣게 묻히지 않도록 약한 차가운 보조 빛(빛줄이 아니라 조명)
        ld = bpy.data.lights.new("roof", "POINT"); ld.energy = 1800; ld.color = (0.5, 0.55, 1.0); ld.shadow_soft_size = 10   # 세게 하면 옥상 바닥에 회색 얼룩이 진다
        # 도시 빛 번짐(하늘에 비친 네온): 히어로 앞 공중 차량 길 위의 넓고 약한 면광. 선체 윗면이 이 빛을 받아 윤곽이 산다(렌더 전용)
        ad = bpy.data.lights.new("cityglow", "AREA"); ad.shape = "DISK"; ad.size = 260; ad.energy = 60000; ad.color = (0.6, 0.45, 1.0)
        ao = bpy.data.objects.new("cityglow", ad); sc.collection.objects.link(ao)
        ao.location = (HERO["loc"][0] + fx * 140, HERO["loc"][1] + fy * 140, hh + 60)
        if "hull" in bpy.data.objects:        # 빛 연결: 선체만 이 빛을 받는다(옥상 바닥·도시 지붕이 회색으로 뜨지 않게)
            lc = bpy.data.collections.new("cityglow_recv"); lc.objects.link(bpy.data.objects["hull"])
            ao.light_linking.receiver_collection = lc
        lo = bpy.data.objects.new("roof", ld); lo.location = (rx - fx * 4.0 - lx * 2.0, ry - fy * 4.0 - ly * 2.0, rz + 6.0); sc.collection.objects.link(lo)
        gl = compositor_glow(sc, fog_color=NIGHT_FOG, fog_mist=NIGHT_MIST[2], bloom=0.5, keep_sky=True)
    def on_ave(x, off=0.0, z=2.5):
        """큰 대각 길 위의 한 점(길을 따라 x, 길 옆으로 off m)."""
        dy = -0.58; L = math.hypot(1, dy); nx, ny = -dy / L, 1 / L
        return (x + nx * off, avenue_y(x) + ny * off, z)
    VIEWS = {
        "hero": (HERO["loc"], HERO["tgt"], 24),
        "street": (on_ave(-330, 12.5, 2.4), on_ave(-20, 3, 30), 20),         # 큰 길 옆 차선, 눈높이에서 중심 쪽으로
        "street2": (on_ave(150, -12, 2.2), on_ave(-200, 6, 60), 18),         # 반대 방향
        "aerial": ((-470, -560, 230), (30, 20, 110), 27),
        "top": ((0, -1, 1150), (0, 0, 0), 40),
        "tower": ((-120, 230, 6), (-20, 30, 150), 22),
        "hover": ((HOVERS[0][0] - fx * 9 + lx * 3, HOVERS[0][1] - fy * 9 + ly * 3, HOVERS[0][2] + 4), HOVERS[0], 35),   # 공중 차량 가까이(선체 확인용)
    }
    vj = {k: {"loc": v[0], "tgt": v[1], "lens": v[2]} for k, v in VIEWS.items()}
    vj["runner_spot"] = {"loc": RUNNER, "yaw": yawh}
    json.dump(vj, open(os.path.join(OUT, "views.json"), "w"))
    for v in views:
        loc, tgt, lens = VIEWS[v]
        cam = camera(v, loc, tgt, lens)
        sc.camera = cam
        sc.render.filepath = os.path.join(OUT, f"render_city_{'day_' if args.day else ''}{v}.png")
        t = time.time(); bpy.ops.render.render(write_still=True)
        print("render", v, round(time.time() - t), "s")
