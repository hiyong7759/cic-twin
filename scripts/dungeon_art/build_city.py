"""NEON-V 의 도시 한 구역을 Blender 에서 만든다 → city_zone.glb + 렌더.

왜: 던전 게임(docs/games/dungeon) 1장의 무대. 위치·큰 도로 줄기는 현실 지적도에서, 건물은 새로 지은 미래 도시(CTY-01).
    NEON-V 미디어 아트의 느낌 — 짙은 남보라 밤, 마젠타·시안 네온, 빽빽한 고층, 홀로그램 간판, 고가·공중 다리, 공중 차량 — 을 낸다.
    비는 내리지 않는다(세계관 결정). 실제 지명·상호는 쓰지 않는다(CTY-02).
실행: scripts/dungeon_art/run_city.sh (또는 python build_city.py --views street,aerial)
"""
import sys, os, json, math, random, argparse, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nv_common import *
from city_theme import NEON, two
import nv_textures as NT
import nv_street as NS
import city_kit as K
import nv_props as NP
import shapely
from shapely.geometry import Polygon, MultiPolygon, Point, LineString, box as sbox
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely import affinity
from shapely.strtree import STRtree

ap = argparse.ArgumentParser()
ap.add_argument("--views", default="street,aerial", help="렌더할 시점(쉼표). 비우면 렌더 안 함")
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--w", type=int, default=1280)
ap.add_argument("--h", type=int, default=720)
ap.add_argument("--seed", type=int, default=7)
ap.add_argument("--no-glb", action="store_true")
ap.add_argument("--day", action="store_true", help="낮 렌더: 네온·창·가로등 빛을 모두 끄고 해와 하늘빛만으로 그린다(사용자 \"낮에는 어떻게 되는지 … 조명 없는 상태\")")
ap.add_argument("--tex", type=int, default=4096, help="바닥 그림 크기")
ap.add_argument("--real", default="", help="시안: 실제 건물 외곽선 파일(zone_real.py 가 만든 json). 건물 자리·모양은 현실 그대로, 높이와 겉모습만 바꾼다")
ap.add_argument("--blend", default="", help="장면을 .blend 로 저장(빛·합성만 바꿔 다시 찍을 때)")
ap.add_argument("--gpu", action="store_true", help="GPU(Mac 은 Metal)로 렌더. 없으면 CPU")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])

rng = random.Random(args.seed)
drng = random.Random(args.seed + 100)      # 세부(입체·간판·거리 물건) 전용. 세부를 고쳐도 필지·높이 배치가 바뀌지 않게 따로 둔다
plan = json.load(open(os.path.join(OUT, "zone_plan.json")))
HALF = int(plan["half"])
AVE = math.atan2(-0.6213, 1.0)          # 큰 대각 길의 방향(지적도 도로 그림에서 눈으로 맞춤 2026-12-13)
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
    b, e, m, nm_ = NS.facade_tile(th, seed=11 + i); nm_.save(f"{TEX}/fac_{th}_n.png")
    b.save(f"{TEX}/fac_{th}_b.png"); e.save(f"{TEX}/fac_{th}_e.png"); m.save(f"{TEX}/fac_{th}_m.png")
    mats["fac_" + th] = make_mat("fac_" + th, base_tex=f"{TEX}/fac_{th}_b.png", emit_tex=f"{TEX}/fac_{th}_e.png", mr_tex=f"{TEX}/fac_{th}_m.png", nm_tex=f"{TEX}/fac_{th}_n.png")
NS.cool(NS.shop_signs()).save(f"{TEX}/signs.png")
for _t in NT.THEMES:
    mats["fac_" + _t]["nv_rb"] = 0.6     # 렌더 때 창 빛은 네온보다 약하게(그림처럼 어두운 벽 + 도드라지는 네온)
NS.brand(NS.led_atlas(), NS.LED_CELLS).save(f"{TEX}/led.png")
mats["led"] = make_mat("led", base=(0.01, 0.01, 0.01), emit_tex=f"{TEX}/led.png", rough=0.3, metal=0.0)    # LED 화면(이미지가 점으로 보임)
mats["led"]["nv_rb"] = 0.6
mats["signs"] = make_mat("signs", base=(0.01, 0.01, 0.02), emit_tex=f"{TEX}/signs.png", rough=0.4, double=True)
def tex2(name, pair, **kw):
    """(바탕, 금속·거칠기) 그림 두 장으로 재질 하나."""
    pair[0].save(f"{TEX}/{name}_b.png"); pair[1].save(f"{TEX}/{name}_m.png"); pair[2].save(f"{TEX}/{name}_n.png")
    mats[name] = make_mat(name, base_tex=f"{TEX}/{name}_b.png", mr_tex=f"{TEX}/{name}_m.png", nm_tex=f"{TEX}/{name}_n.png", **kw)


tex2("ground", NS.asphalt())                # 차도 아스팔트(16 m 마다 되풀이). 예전 4096 그림 한 장(보라 거울 바닥)을 대신한다
tex2("walk", NS.paving())                   # 인도·광장 포장
sb_, se_ = (NS.cool(q) for q in NS.shop_atlas()); sb_.save(f"{TEX}/shop_b.png"); se_.save(f"{TEX}/shop_e.png")
mats["shop"] = make_mat("shop", base_tex=f"{TEX}/shop_b.png", emit_tex=f"{TEX}/shop_e.png", rough=0.25); mats["shop"]["nv_rb"] = 0.6
NS.cool(NS.blade_atlas()).save(f"{TEX}/blade.png")
mats["blade"] = make_mat("blade", base=(0.02, 0.02, 0.025), emit_tex=f"{TEX}/blade.png", rough=0.4); mats["blade"]["nv_rb"] = 0.8
cb_, cn_ = NS.concrete(); cb_.save(f"{TEX}/conc_b.png"); cn_.save(f"{TEX}/conc_n.png")
NS.cool(NS.decal_atlas()).save(f"{TEX}/decal.png")
mats["decal"] = make_mat("decal", base_tex=f"{TEX}/decal.png", rough=0.6, cut=True)
kb_, km_, ke_ = NP.palette(TEX)
mats["kit"] = make_mat("kit", base_tex=kb_, mr_tex=km_, emit_tex=ke_); mats["kit"]["nv_rb"] = 3.0
mats["glass"] = make_mat("glass", base=(.05, .06, .065), rough=.04); mats["glass"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = .28      # 거의 투명한 차 유리
for nm, c, r, m in (("curb", (.36, .36, .35), .85, 0), ("mark_w", two((.80, .80, .76), (.62, .61, .70)), .6, 0), ("mark_y", two((.90, .60, .08), (.50, .30, .56)), .6, 0),
                    ("trim_c", two((.34, .33, .32), (.27, .26, .33)), .8, 0), ("trim_d", two((.075, .08, .09), (.07, .065, .105)), .5, .3), ("trim_w", two((.62, .60, .56), (.48, .46, .56)), .6, 0), ("trim_g", two((.42, .30, .15), (.34, .20, .38)), .35, .7),
                    ("awn_r", two((.48, .09, .07), (.36, .08, .27)), .8, 0), ("awn_t", two((.06, .33, .34), (.09, .15, .38)), .8, 0), ("awn_y", two((.66, .42, .08), (.26, .16, .44)), .8, 0),
                    ("cloth_a", (.07, .07, .09), .9, 0), ("cloth_b", (.22, .20, .18), .9, 0), ("cloth_c", (.40, .30, .16), .9, 0), ("skin", (.50, .34, .26), .7, 0),
                    ("car_k", (.05, .055, .065), .22, .5), ("car_g", (.30, .32, .34), .25, .6), ("car_y", (.72, .47, .05), .3, .2), ("car_r", (.42, .05, .05), .25, .3), ("car_w", (.62, .63, .62), .3, .2)):
    mats[nm] = make_mat(nm, base=c, rough=r, metal=m, double=nm.startswith("awn"))
mats["signs"]["nv_rb"] = 0.5
mats["void"] = make_mat("void", base=(0.03, 0.02, 0.07), rough=0.35)
rb, rm = NT.roof_tile()
rb.save(f"{TEX}/roof_b.png"); rm.save(f"{TEX}/roof_m.png")
mats["roof"] = make_mat("roof", base_tex=f"{TEX}/roof_b.png", mr_tex=f"{TEX}/roof_m.png")    # 옥상 바닥: 판 이음매·얼룩, 군데군데 매끈해 빛이 비친다
mats["metal"] = make_mat("metal", base=(0.30, 0.31, 0.36), rough=0.35, metal=0.8)              # 옥상 설비(실외기·물탱크·배관·난간)
mats["metal_d"] = make_mat("metal_d", base=(0.06, 0.06, 0.09), rough=0.5, metal=0.6)           # 팬 안쪽·기둥처럼 어두운 쇠
mats["hull"] = make_mat("hull", base=(0.40, 0.42, 0.52), rough=0.22, metal=0.6)                # 공중 차량 선체: 매끈해 도시 빛이 비친다
mats["conc"] = make_mat("conc", base_tex=f"{TEX}/conc_b.png", rough=0.8, nm_tex=f"{TEX}/conc_n.png")
for nm, c in (("mag", MAG), ("cya", CYA), ("ora", ORA), ("wht", WHT), ("blu", BLU), ("vio", VIO), ("red", RED), ("ylw", (1.0, 0.85, 0.3)), ("grn", (0.4, 1.0, 0.55))):
    mats["neon_" + nm] = make_mat("neon_" + nm, base=(0, 0, 0), emit=c, emit_strength=1.0, double=True)
if NEON:      # 도시가 쓰지 않는 색(빨강·노랑·주황·초록)을 이름은 그대로 두고 도시 색으로 바꾼다
    for nm, c in (("ora", (.70, .36, 1.0)), ("ylw", (.80, .82, 1.0)), ("red", (1.0, .12, .55)), ("grn", (.24, .55, 1.0)), ("cya", (.16, .72, 1.0)), ("mag", (1.0, .10, .78))):
        mats["neon_" + nm] = make_mat("neon_" + nm, base=(0, 0, 0), emit=c, emit_strength=1.0, double=True)
mats["rail"] = make_mat("rail", base=(0, 0, 0), emit=two(CYA, (.30, .42, 1.0)), emit_strength=1.0, double=True)   # 옥상 난간 네온선: 가까이 있어 다른 네온보다 약하게
mats["rail"]["nv_rb"] = 0.12
mats["lamp"] = make_mat("lamp", base=(0, 0, 0), emit=two((0.92, 0.98, 0.94), (0.86, 0.84, 1.0)), emit_strength=1.0, double=True)   # 가로등: 흰 빛(네온 색이 아님)
mats["lamp"]["nv_rb"] = 14.0
mats["lamp_w"] = make_mat("lamp_w", base=(0, 0, 0), emit=two((1.0, .72, .42), (1.0, .66, .86)), emit_strength=1.0, double=True); mats["lamp_w"]["nv_rb"] = 10.0   # 노점·승강장의 따뜻한 막대 등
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
def mean_of(path):
    """간판 그림에서 칸마다 평균색을 뽑는다(그 간판이 길에 던지는 빛의 색)."""
    im = np.asarray(Image.open(path).convert("RGB"), np.float32) / 255; H_, W_ = im.shape[:2]
    def f(uv):
        u0, v0, u1, v1 = uv; q = im[int((1 - v1) * H_):max(int((1 - v1) * H_) + 1, int((1 - v0) * H_)), int(u0 * W_):max(int(u0 * W_) + 1, int(u1 * W_))].mean((0, 1)) ** 1.6 * 1.6
        return tuple(float(v) for v in q)
    return f


for _k, _f in (("led", "led"), ("shop", "shop_e"), ("signs", "signs"), ("blade", "blade")):
    K.MEAN[_k] = mean_of(f"{TEX}/{_f}.png")
print("재질·질감", round(time.time() - t0, 1), "s")

FRONTS = ["neon_wht", "neon_wht", "neon_ylw", "neon_ora"]          # 앞등: 분홍·파랑에 묶지 않음(사용자 "조명색은 꼭 핑크나 블루가 아니어도")
REARS = ["neon_red", "neon_red", "neon_ora", "neon_red", "neon_grn", "neon_wht"]
MBN, MBF = MB(""), MB("far_")        # 구역 안 / 먼 배경
MBN.tile["conc"] = MBF.tile["conc"] = NS.CONC_M
CURB = 0.08                          # 연석 높이(m). 게임의 발 높이가 0 이라 낮게 둔다


# ───────── 건물 도구 ─────────
def ring_of(poly):
    poly = orient(poly, 1.0)
    pts = list(poly.exterior.coords)[:-1]
    return pts


def walls(mb, mat, ring, z0, z1, uoff=0.0, voff=0.0):
    """벽 띠. 변마다 창 칸 수를 정수로 맞춰 모서리에서 창이 잘리지 않게 하고, 층은 높이 0 부터 2.8 m 마다 맞춘다(층 턱·발코니와 어긋나지 않게)."""
    n = len(ring); info = []
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 0.05:
            continue
        u0 = uoff / NT.TILE_W + i * .25; u1 = u0 + max(1, round(L / NT.WIN_W)) * NT.WIN_W / NT.TILE_W
        v0, v1 = z0 / NT.TILE_H + voff, z1 / NT.TILE_H + voff
        mb.quad(mat, [(a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        info.append((a, b, L, ((b[1] - a[1]) / L, -(b[0] - a[0]) / L)))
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


PAIRS = two([("neon_blu", "neon_mag"), ("neon_vio", "neon_cya"), ("neon_cya", "neon_blu"), ("neon_mag", "neon_vio"), ("neon_blu", "neon_wht"), ("neon_ora", "neon_mag")],
          [("neon_blu", "neon_mag"), ("neon_mag", "neon_cya"), ("neon_cya", "neon_blu"), ("neon_mag", "neon_vio"), ("neon_blu", "neon_cya"), ("neon_vio", "neon_mag")])


def pick_theme(d, tall):
    """도심 탑은 유리 커튼월·핀(기업), 바깥은 콘크리트 격자·가로 띠(주거). 한 동네에 양식이 섞이게(2077 의 네 시대 양식이 섞인 거리)."""
    if d < 220 and tall:
        return rng.choices(["glass", "blu", "vio", "slate", "mix", "cya", "sand"], [3, 3, 1, 3, 2, 1, 2])[0]
    if d < 380:
        return rng.choices(["blu", "vio", "slate", "sand", "rust", "mint", "mag", "dark", "ora", "cya"], [2, 1, 3, 3, 3, 2, 1, 2, 2, 1])[0]
    return rng.choices(["dark", "sand", "rust", "slate", "ora", "mint"], [3, 2, 3, 2, 2, 1])[0]


def biggest(g):
    gs = [x for x in geoms(g) if x.geom_type == "Polygon" and not x.is_empty]
    return max(gs, key=lambda x: x.area) if gs else None


def rooftop(mb, ring, z, acc, tall, th):
    """지붕 위: 난간 턱 · 설비 · 탑이면 꼭대기 틀과 경고등."""
    p = Polygon(ring)
    if p.area < 40:
        return
    for a, b, L, n in edges(ring):
        if L > 1:
            K.slab(mb, "trim_c", a, b, n, z - .1, .9, .18, base=-.22, caps=False)
    K.clutter(mb, ring, z, drng, 1 + int(min(4, p.area / 220)))
    if tall and p.area > 90:
        K.crown(mb, ring, z, drng, th)
        q = p.representative_point(); h = drng.uniform(22, 42)
        mb.beam("metal_d", (q.x, q.y, z), (q.x, q.y, z + h), .4); mb.box("neon_red", (q.x, q.y, z + h + .2), (.5, .5, .5))


def edges(ring):
    out = []
    for i in range(len(ring)):
        a, b = ring[i], ring[(i + 1) % len(ring)]; L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L > .05:
            out.append((a, b, L, ((b[1] - a[1]) / L, -(b[0] - a[0]) / L)))
    return out


nrng = random.Random(2077)      # 네온시티 장식만 쓰는 난수. 따로 두어야 두 버전의 건물 배치가 같다(게임의 벽 자료를 같이 쓴다)


def glowline(mb, mat, a, b, w):
    """가는 빛줄: 네모난 막대(면 넷) 대신 십자로 겹친 판 둘. 스스로 빛나는 단색이라 똑같이 보이고 삼각형은 절반이다. 폭은 막대의 평균 굵기에 맞춘다."""
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized() * (w * .7); u = d.cross(s)
    for k in (s + u, s - u): k = k.normalized() * (w * .7); mb.quad(mat, [a - k, b - k, b + k, a + k])


def stitch(mb, mat, a, b, w=.10, on=.9, gap=.62, n=(0, 0), off=.10):
    """바느질 솔기: 작가가 건물에 옷감을 꿰맨 자리. 가는 점선 네온(면 아님). a, b = 3차원 두 점, n = 벽 바깥 방향."""
    A, B = Vector((a[0] + n[0] * off, a[1] + n[1] * off, a[2])), Vector((b[0] + n[0] * off, b[1] + n[1] * off, b[2])); d = B - A; L = d.length
    if L < 1: return
    d /= L; q = .3
    while q < L - on * .5:
        glowline(mb, mat, A + d * q, A + d * min(L, q + on), w); q += on + gap


def seams(mb, ring, z0, z1, acc, k=.6):
    """탑 모서리와 층 끝을 솔기로 꿰맨다."""
    m = len(ring); big = z1 - z0 > 40
    for i in range(m):
        p0, p1, p2 = ring[i - 1], ring[i], ring[(i + 1) % m]; l1, l2 = math.dist(p0, p1), math.dist(p1, p2)
        if l1 > 3 and l2 > 3 and nrng.random() < k:
            o = ((p1[0] - (p0[0] + p2[0]) / 2), (p1[1] - (p0[1] + p2[1]) / 2)); q = math.hypot(*o) or 1
            stitch(mb, acc[i % 2], (*p1, z0), (*p1, z1), .13 if big else .09, 1.5 if big else .9, 1.0 if big else .62, (o[0] / q, o[1] / q), .12)


def unravel(mb, ring, z, acc, amount):
    """올 풀림: 덜 입혀진 꼭대기. 네모 조각의 윤곽선이 위로 갈수록 성기게 흩어지고, 몇 장은 아직 벽 색 조각으로 떠 있다."""
    E = edges(ring); tot = sum(e[2] for e in E)
    for _ in range(int(min(90, tot * .8) * amount)):
        a, b, L, n = nrng.choices(E, [e[2] for e in E])[0]; q = nrng.uniform(0, L); h = nrng.expovariate(1 / 9.0)
        if h > 46: continue
        t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); o = nrng.uniform(-.3, .2 + h * .10); s_ = nrng.choice((.7, 1.1, 1.6, 2.2)) * (1 - h / 80); x, y, zz = a[0] + t[0] * q + n[0] * o, a[1] + t[1] * q + n[1] * o, z + .6 + round(h / 1.2) * 1.2
        P = lambda u, v: (x + t[0] * u * s_ / 2, y + t[1] * u * s_ / 2, zz + v * s_ / 2)
        if nrng.random() < .30: mb.quad("trim_d", [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)]); mb.quad("trim_d", [P(1, -1), P(-1, -1), P(-1, 1), P(1, 1)])
        m = acc[nrng.random() < .5]; w = .05
        for u0, v0, u1, v1 in ((-1, -1, 1, -1), (1, -1, 1, 1), (1, 1, -1, 1), (-1, 1, -1, -1)): glowline(mb, m, P(u0, v0), P(u1, v1), w * 1.6)


def street_level(mb, info, setback, top, d):
    """길 쪽 1층: 가게 앞면 줄 + 벽에서 튀어나온 세로 네온 간판."""
    hit = []
    for a, b, L, n in info:
        if L < 5 or not front_edge(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), setback):
            continue
        hit.append((a, b, L, n))
        if top > 5:
            K.shopfront(mb, a, b, L, n, drng)
        for _ in range(1 + (L > 18)):
            if top > 11 and drng.random() < .8:
                w = min(drng.choice((.9, 1.1, 1.4, 1.8)), (top - 6.5) / 4)
                if w > .5:
                    q = drng.uniform(.8, L - .8) / L; z = 6.2 + drng.uniform(0, max(0, top - 6.4 - 4 * w))
                    K.blade(mb, (a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q), n, z, w, drng)
    return hit


def building(mb, poly, H, d, kind, setback, mega=False, skeleton=False):
    """한 필지에 건물 한 동. kind = tower | mid | shop. 네온선은 몇 동에만 가늘게 두르고, 나머지 빛은 방·가게·간판·LED 가 낸다."""
    ring0 = ring_of(poly)
    acc = rng.choice(PAIRS)
    theme = pick_theme(d, kind == "tower")
    fm = "fac_" + theme
    uo, vo = rng.randrange(8) * NT.WIN_W, rng.randrange(8) / 8
    street = lambda m: front_edge(m, setback)
    near = d < 460
    if skeleton:
        return skeleton_building(mb, ring0, H)
    if kind == "shop":
        info = walls(mb, fm, ring0, 0, H, uo, vo)
        roof(mb, ring0, H)
        front = street_level(mb, info, setback, H, d)
        if near:
            K.relief(mb, theme, info, 4.6 if front else 1, H, drng, False, street)
        if front and drng.random() < .16:
            band(mb, acc[0], ring0, H - 0.9, 0.5)
        if front and H > 8 and drng.random() < .24:
            a, b, L, n = max(front, key=lambda e: e[2])
            if L > 7:
                K.roof_board(mb, a, b, L, n, H, drng)
        rooftop(mb, ring0, H, acc, False, theme)
        return
    # 높은 건물: 받침 + 몸통 + 단 줄이기 + 꼭대기
    pod_h = rng.uniform(9, 18) if kind == "tower" else rng.uniform(5, 10)
    pod_h = max(1, round(min(pod_h, H * .45) / K.FL)) * K.FL
    pt = rng.choice(["dark", "slate", "sand", "mix", "rust"])
    info = walls(mb, "fac_" + pt, ring0, 0, pod_h, uo, vo)
    roof(mb, ring0, pod_h)
    front = street_level(mb, info, setback, pod_h, d)
    for a, b, L, n in info:
        K.slab(mb, "trim_c", a, b, n, pod_h - .5, .9, .5, caps=False)
    for a, b, L, n in front:      # 받침 위쪽 LED
        if L > 12 and pod_h > 12 and drng.random() < .5:
            h = min(pod_h - 7.5, 7.0); w = 2 * h
            if w < L - 2:
                sign(mb, a, b, .5 - w / L / 2, .5 + w / L / 2, 6.8, h, n, drng.randrange(16), 0.35, led=True)
    cur = biggest(poly.buffer(-rng.uniform(3, 7) if kind == "tower" else -rng.uniform(1.5, 3), join_style=2))
    if cur is None or cur.area < 30:
        cur = biggest(poly.buffer(-1.5, join_style=2))
        if cur is None:
            return
    ntier = 4 if mega else rng.choice([1, 2, 2, 3]) if kind == "tower" else rng.choice([1, 1, 2])
    last = pod_h
    for t in range(ntier):
        top = H if t == ntier - 1 else round((pod_h + (H - pod_h) * ((t + 1) / ntier) ** (0.8 if ntier > 1 else 1)) / K.FL) * K.FL
        ring = ring_of(cur); tm = fm if t % 2 == 0 or not mega else "fac_glass"
        info = walls(mb, tm, ring, last, top, uo, vo)
        used = set()
        # 벽면 가득한 세로 LED(기준 사진 2). 너비 ≤ 벽의 75 %, 높이는 너비의 2배
        for k, (a, b, L, nrm) in enumerate(info):
            if L > 9 and top - last > 20 and d < 430 and drng.random() < (.55 if kind == "tower" else .78 if street(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) else .1):
                w = min(L * .72, 26.0); hgt = min(2 * w, top - last - 6, 74.0); w = hgt / 2
                t0 = drng.uniform(.08, max(.09, 1 - w / L - .08)); z = last + drng.uniform(2, max(2.1, top - last - hgt - 2)); used.add(k)
                P = lambda q: (a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q)
                tt = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
                K.panel(mb, "led", a, tt, nrm, t0 * L, t0 * L + w, z, z + hgt, .8, NT.led_uv(16 + drng.randrange(16)), back="trim_d")
        if near:
            K.relief(mb, theme, [e for k, e in enumerate(info) if k not in used], last, top, drng, kind == "tower", street)
        for k, (a, b, L, nrm) in enumerate(info):      # 튀어나온 방 덩어리 · 큰 세로 간판
            if k in used or L < 9 or not near:
                continue
            tt = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); r = drng.random()
            if r < .22 and top - last > 16:
                w = min(L * drng.uniform(.3, .6), 16); s = drng.uniform(w / 2 + .5, L - w / 2 - .5); h = K.FL * drng.randint(2, 6 if kind == "tower" else 3)
                z = math.floor(drng.uniform(last + 3, max(last + 3.1, top - h - 2)) / K.FL) * K.FL
                K.vol(mb, "fac_" + drng.choice(["dark", "rust", "slate", "mix"]), (a[0] + tt[0] * s, a[1] + tt[1] * s), tt, nrm, w, drng.uniform(1.8, 4.2), z, z + h)
            elif r < .5 and d < 380 and top - last > 14:
                w = min((top - last - 5) / 4, drng.uniform(1.8, 5.0 if kind == "tower" else 3.0)); q = drng.choice((.8, L - .8))
                K.blade(mb, (a[0] + tt[0] * q, a[1] + tt[1] * q), nrm, last + drng.uniform(1, max(1.1, top - last - 4 * w - 2)), w, drng)
        if NEON and d < 460: seams(mb, ring, last, top, acc, .75 if kind == "tower" else .28)      # 솔기: 탑은 대부분, 중간 건물은 몇 모서리만
        if kind == "tower" and d < 420 and drng.random() < .4:      # 네온은 몇 동만: 모서리 가는 선 또는 단 끝 두 줄
            band(mb, acc[t % 2], ring, top - .8, .5)
        last = top
        roof(mb, ring, top)
        if t < ntier - 1:
            nxt = biggest(cur.buffer(-rng.uniform(2.5, 6), join_style=2))
            if nxt is None or nxt.area < 60:
                H = top; break
            cur = nxt
    ring = ring_of(cur)
    if kind == "tower" and drng.random() < .5:
        band(mb, acc[0], ring, H - .5, .8, .2)
    if kind == "mid" and near and drng.random() < .3:
        a, b, L, n = max(edges(ring), key=lambda e: e[2]); K.roof_board(mb, a, b, L, n, H, drng)
    rooftop(mb, ring, H, acc, kind == "tower", theme)
    if NEON and kind == "tower": unravel(mb, ring, H, acc, 1.0)
    elif NEON and near and nrng.random() < .16: unravel(mb, ring, H, acc, .5)
    return cur, H


def skeleton_building(mb, ring, H):
    """균열 근처 — 옷이 덜 입혀져 뼈대만 드러난 건물(세계관 초안 7)."""
    p = Polygon(ring); z = 0.0
    n = len(ring); cen = p.centroid
    def rib(a, b, w):      # 네온시티: 어두운 쇠 뼈대에 가는 빛줄 하나(네온은 면이 아니라 선)
        if not NEON: return mb.beam("skel", a, b, w)
        mb.beam("trim_c", a, b, w); o = [(q[0] - cen.x, q[1] - cen.y) for q in (a, b)]; o = [(x / max(1e-6, math.hypot(x, y)), y / max(1e-6, math.hypot(x, y))) for x, y in o]; k = w * .72
        mb.beam("skel", (a[0] + o[0][0] * k, a[1] + o[0][1] * k, a[2] + (w * .3 if a[2] == b[2] else 0)), (b[0] + o[1][0] * k, b[1] + o[1][1] * k, b[2] + (w * .3 if a[2] == b[2] else 0)), .05)
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        rib((a[0], a[1], 0), (a[0], a[1], H), 0.45)
        rib((a[0], a[1], H), (b[0], b[1], H), 0.45)
    zz = 4.0
    while zz < H:
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            rib((a[0], a[1], zz), (b[0], b[1], zz), 0.25)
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

if args.real:            # 시안: 필지를 나누지 않고 실제 건물 자리를 쓴다
    lots = []; REALH = {}
    for q in json.load(open(args.real)):
        p = biggest(Polygon(q["ring"]).buffer(0))
        if p is None or p.area < 30: continue
        p = biggest(p.simplify(.6).buffer(1.6, join_style=2)); REALH[len(lots)] = q["h"]; lots.append((p, "auto", 14, False))
    # 빈 땅: 실제 건물·길을 뺀 자리. 중심탑·메가빌딩은 여기에만 세워 실제 건물과 길을 가리지 않는다
    VAC = unary_union([b.buffer(0) for b in BLOCKS]).difference(unary_union([l[0].buffer(4) for l in lots])).difference(ROADS.buffer(5)).difference(unary_union([q.buffer(0) for q in PARKS]) if PARKS else Polygon())
    def roomy(poly, near, far, avoid=None):
        """빈 땅에서 가장 넓은 원 (x, y, 반지름). near 에서 far m 안."""
        g = poly.intersection(Point(near).buffer(far)); best = None
        for q in geoms(g if avoid is None else g.difference(avoid)):
            if q.geom_type == "Polygon" and q.area > 900:
                m = shapely.maximum_inscribed_circle(q); c0, c1 = m.coords[0], m.coords[1]; R_ = math.dist(c0, c1)
                if best is None or R_ > best[2]: best = (*c0, R_)
        return best
    VC = roomy(VAC, CORE, 330)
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

if args.real:            # 중심탑 자리를 빈 땅으로 갈아 끼운다(실제 건물은 하나도 빼지 않는다)
    lots.append((Point(VC[:2]).buffer(VC[2]), "auto", 14, False)); mega = {len(lots) - 1: 400}; REALH[len(lots) - 1] = 0; print("중심탑 빈 땅", [round(v) for v in VC])
C0PRE_ = lots[next(iter(mega))][0].centroid.coords[0]
# 두 번째 고가(높이 27 m)는 북북동 길을 따라 첫 고가 위를 넘어간다. 지적도 도로 그림에서 눈으로 따라 찍은 점
AK = -0.6213                         # 큰길 가운데 줄 기울기. 지적도 도로 양쪽 경계까지 거리를 20 m 마다 재서 가운데를 맞춤(폭 36 m, 2026-12-22)


def avenue_y(x):
    return -143.7 + AK * x


VW, VZ = 15.0, 15.0
HW1 = K.smooth([(x, avenue_y(x), VZ) for x in range(-HALF, HALF + 1, 100)])
HW2 = K.smooth([(155, 385, 27.0), (120, 325, 27.0), (10, 165, 27.0), (-50, 55, 27.0), (-125, -70, 27.0), (-210, -190, 27.0), (-275, -300, 27.0), (-320, -400, 27.0)])
HW1 = [q for q in HW1 if max(abs(q[0]), abs(q[1])) <= HALF + 1]
HW2 = [q for q in HW2 if max(abs(q[0]), abs(q[1])) <= HALF + 1]
HB1, HB2 = LineString([q[:2] for q in HW1]).buffer(VW / 2 + 1.5), LineString([q[:2] for q in HW2]).buffer(6.5 + 1.5)

# 메가빌딩(도시 속 도시): 가장 큰 덩어리 안쪽에 가운데가 빈 네모 고리 모양으로 한 동
big = sorted([b for b in BLOCKS if b.area > 24000 and b is not rift_blk], key=lambda b: -b.area)
MEGA = None
if args.real:
    for _k in (1.0, .85, .7, .55):
        for g in sorted(geoms(VAC.difference(Point(C0PRE_).buffer(150)).buffer(-30 * _k)), key=lambda g: -g.area):
            if MEGA is None and g.geom_type == "Polygon" and not g.is_empty:
                c = g.representative_point(); m_ = shapely.maximum_inscribed_circle(g).coords[0]
                for cx_, cy_ in (m_, (c.x, c.y)):
                    r = affinity.rotate(sbox(cx_ - 48 * _k, cy_ - 36 * _k, cx_ + 48 * _k, cy_ + 36 * _k), math.degrees(AVE), origin=(cx_, cy_))
                    if MEGA is None and VAC.buffer(3).contains(r.buffer(5)): MEGA = (r, _k)
    big = []
for b in big:
    core = biggest(b.buffer(-24, join_style=2))
    if core is None:
        continue
    c = core.representative_point()
    if math.hypot(c.x - C0PRE_[0], c.y - C0PRE_[1]) < 200:
        continue
    for k in (1.0, .85, .7):
        r = affinity.rotate(sbox(c.x - 48 * k, c.y - 36 * k, c.x + 48 * k, c.y + 36 * k), math.degrees(AVE), origin=(c.x, c.y))
        if core.buffer(6).contains(r) and not r.intersects(HB2) and not r.intersects(HB1):
            MEGA = (r, k); break
    if MEGA:
        break
print("메가빌딩", MEGA and [round(v) for v in MEGA[0].centroid.coords[0]])

CORE_I = next(iter(mega))      # 가장 큰 대형탑 자리 = 원통 중심탑(홀로그램 원통이 있는 탑)
CORE_FOOT = None
C0PRE = lots[CORE_I][0].centroid
BUILT = []
FOOTS = []       # 건물 발자국(고가 기둥·전선·거리 물건 자리 찾기용)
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
    if args.real and i not in mega:       # 높이: 실제 높이에 비례해 키운다(낮은 건물 2.6배, 높은 건물 4배쯤). 실제로 높은 건물이 여기서도 높다
        rh = REALH[i]; H = max(7.0, rh * (2.6 if rh < 9 else 4.0) * rng.uniform(.9, 1.15)); kind = "tower" if H > 95 and foot.area > 300 else "mid" if H > 24 else "shop"
    if MEGA and foot.intersects(MEGA[0].buffer(7)):
        foot = biggest(foot.difference(MEGA[0].buffer(7)))
        if foot is None or foot.area < 60:
            continue
        H = min(H, 26)
    if i not in mega:
        if foot.intersects(HB1):                 # 고가가 지나가는 자리는 비우거나 낮춘다
            foot = biggest(foot.difference(HB1))
            if foot is None or foot.area < 40:
                continue
        if foot.intersects(HB2):
            foot = biggest(foot.difference(HB2))
            if foot is None or foot.area < 40:
                continue
        dcore = math.hypot(c.x - C0PRE.x, c.y - C0PRE.y)
        if dcore < 220:      # 중심탑 둘레는 낮게 비워 탑이 우뚝 보이게(기준 그림 구도)
            H = min(H, 20 + dcore * 0.38)
    if kind == "tower" and (H < 60 or foot.area < 200):
        kind = "mid" if H > 24 else "shop"
    elif kind == "mid" and H < 18:
        kind = "shop"
    BUILT.append((c.x, c.y, H)); FOOTS.append(foot)
    if skel:
        H = rng.uniform(26, 60); stats["skel"] += 1
        building(MBN, foot, H, d, "mid", sb, skeleton=True)
        continue
    if i in mega and i == CORE_I:
        CORE_FOOT = foot
        continue
    if i in mega:
        res = building(MBN, foot, mega[i], d, "tower", sb, mega=True)
        towers.append((res[0].centroid, two(mega[i], res[1]), res[0])); stats["tower"] += 1
        continue
    res = building(MBN, foot, H, d, kind, sb)
    stats[kind] += 1
    if kind == "tower" and res:
        towers.append((res[0].centroid, two(H, res[1]), res[0]))
print("건물", stats, round(time.time() - t0, 1), "s")


def megabuilding(mb, poly, k):
    """메가빌딩: 콘크리트 격자 벽으로 된 네모 고리(가운데 뚫린 안마당) + 모서리 기둥탑 + 층층이 파인 하늘 거리 + 큰 LED."""
    H = 73 * K.FL; hole = poly.buffer(-17 * k, join_style=2); base = poly.buffer(5, join_style=2); zb = 7 * K.FL
    FOOTS.append(base)
    info = walls(mb, "fac_dark", ring_of(base), 0, zb); street_level(mb, info, 400, zb, 0)
    for a, b, L, n in info:
        K.slab(mb, "trim_c", a, b, n, zb - .6, 1.2, .8)
    K.region(mb, "roof", base.difference(hole), zb, NT.ROOF_M)
    gaps = [int(73 * q) * K.FL for q in (.3, .53, .77)]; z0 = zb
    for z1 in gaps + [H]:
        info = walls(mb, "fac_rust", ring_of(poly), z0, z1)
        walls(mb, "fac_ora", ring_of(hole)[::-1], 0 if z0 == zb else z0, z1)
        for a, b, L, n in info:
            t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); m = int(L / 11)
            for i in range(1, m):                                        # 굵은 세로 버팀벽
                K.fin(mb, "trim_c", (a[0] + t[0] * L * i / m, a[1] + t[1] * L * i / m), t, n, 1.6, 1.5, z0, z1)
        K.relief(mb, "rust", info, z0, z1, drng, True, lambda m: True)
        if z1 != H:                                                        # 하늘 거리: 한 층 들어간 띠 + 따뜻한 막대 등
            inn = poly.buffer(-3, join_style=2)
            walls(mb, "fac_mix", ring_of(inn), z1, z1 + 2 * K.FL); K.region(mb, "trim_c", poly.difference(inn), z1, 6); K.region(mb, "trim_c", poly.difference(hole), z1 + 2 * K.FL, 6)
            walls(mb, "fac_ora", ring_of(hole)[::-1], z1, z1 + 2 * K.FL)
            for a, b, L, n in edges(ring_of(poly)):
                K.slab(mb, "trim_c", a, b, n, z1 - .3, 1.3, .7); K.slab(mb, "lamp_w", a, b, n, z1 + 2 * K.FL - .35, .14, -.3, base=-.5)
            z1 += 2 * K.FL
        z0 = z1
    K.region(mb, "roof", poly.difference(hole), H, NT.ROOF_M)
    ro = ring_of(poly); yaw = math.atan2(ro[1][1] - ro[0][1], ro[1][0] - ro[0][0])
    for q in ro:
        pil = affinity.rotate(sbox(q[0] - 7, q[1] - 7, q[0] + 7, q[1] + 7), math.degrees(yaw), origin=q); top = H + drng.uniform(9, 26)
        walls(mb, "fac_slate", ring_of(pil), 0, top); roof(mb, ring_of(pil), top); rooftop(mb, ring_of(pil), top, None, False, "slate")
        K.relief(mb, "slate", edges(ring_of(pil)), zb, top, drng, True)
        mb.beam("metal_d", (*q, top), (*q, top + 18), .5); mb.box("neon_red", (*q, top + 18.2), (.7, .7, .7))
    for a, b, L, n in edges(ro):
        t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); w = min(26 * k, L * .36)
        for i, zz in enumerate((zb + 8, gaps[0] + 14)):
            c = L * (.33 if i == 0 else .64); K.panel(mb, "led", a, t, n, c - w / 2, c + w / 2, zz, zz + 2 * w, 2.4, NT.led_uv(16 + drng.randrange(16)), back="trim_d")
    for a, b, L, n in edges(ring_of(poly.difference(hole).buffer(0).exterior and poly)):
        for q in (.2, .5, .8):
            K.clutter(mb, [(a[0] + (b[0] - a[0]) * q + dx - n[0] * 8, a[1] + (b[1] - a[1]) * q + dy - n[1] * 8) for dx, dy in ((-6, -6), (6, -6), (6, 6), (-6, 6))], H, drng, 2)
    BUILT.append((poly.centroid.x, poly.centroid.y, H))


if MEGA:
    megabuilding(MBN, *MEGA)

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
        if 50 < dd < 150 and len(done) < 5 and rng.random() < .2:
            done.add((i, j))
            z = min(hi, hj) * rng.uniform(.35, .75)
            yaw = math.atan2(cj.y - ci.y, cj.x - ci.x)
            mx, my = (ci.x + cj.x) / 2, (ci.y + cj.y) / 2
            MBN.box("fac_glass", (mx, my, z), (dd, 4.8, 4.2), yaw)
            MBN.box("conc", (mx, my, z - 2.4), (dd, 5.2, .35), yaw)
print("공중 다리", len(done))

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
if args.real: CR = min(26.0, VC[2] / 1.55)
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
    z += two(2.0, 9.0)
for s in range(0, 28, two(1, 4)):
    a = 2 * math.pi * s / 28
    MBN.box("neon_blu", (C0[0] + CR * .98 * math.cos(a), C0[1] + CR * .98 * math.sin(a), (HZ0 + HZ1) / 2), (.07, .07, HZ1 - HZ0), a)
MBN.ring("neon_vio", C0, HZ0, CR * .98, .12, 28)
def merged(segs, tol):
    """짧은 토막으로 이어진 등고선에서 거의 곧은 곳을 tol 오차 안에서 한 토막으로 합친다."""
    from shapely.geometry import LineString, MultiLineString
    from shapely.ops import linemerge
    R = lambda v: round(v, 5); L = [LineString([(R(a), R(b)), (R(c), R(d))]) for a, b, c, d in segs if (R(a), R(b)) != (R(c), R(d))]
    if not L: return
    m = linemerge(MultiLineString(L))
    for g in getattr(m, "geoms", [m]):
        q = list(g.simplify(tol).coords); yield from ((*a, *b) for a, b in zip(q, q[1:]))


if NEON:
    # 홀로그램 인물 NEON-V: 외투를 입은 사람을 가로로 썬 등고선(assets/holo.json, build_holo.py). 얼굴과 손은 파랑, 외투는 분홍
    FIG_H = min(104.0, HZ1 - HZ0 - 14); FZ = HZ0 + 5; FA = math.atan2(-70 - C0[1], -120 - C0[0]) + math.pi / 2      # 큰길 쪽을 바라본다
    _c, _s = math.cos(FA), math.sin(FA); FK = min(FIG_H, CR * .90 / .275)
    for zk, segs in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "holo.json"))):
        zz = FZ + zk * FK * (FIG_H / FK); m = "neon_cya" if zk > .84 or zk < .03 else "neon_mag" if int(zk * 150) % 5 else "neon_vio"
        for x0, y0, x1, y1 in merged(segs, .04 / FK):
            if zk <= .84 and abs(x0) > .15 and zk > .74: m_ = "neon_cya"
            else: m_ = m
            p, q = [(C0[0] + (x * _c - y * _s) * FK, C0[1] + (x * _s + y * _c) * FK) for x, y in ((x0, y0), (x1, y1))]
            MBN.quad(m_, [(*p, zz), (*q, zz), (*q, zz + .13), (*p, zz + .13)])
else:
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
TA = .9
if args.real:           # 빈 땅 안에 들어가는 쪽으로 돌려 붙인다
    TA = max((k * math.pi / 12 for k in range(24)), key=lambda q: VAC.intersection(Point(C0[0] + CR * 1.9 * math.cos(q), C0[1] + CR * 1.9 * math.sin(q)).buffer(CR * .62)).area)
T2 = (C0[0] + CR * 1.9 * math.cos(TA), C0[1] + CR * 1.9 * math.sin(TA)); R2 = CR * .62
cyl(MBN, "fac_vio", T2, R2, 0, 300, 24, 9)
MBN.ring("neon_cya", T2, 180, R2 + .2, .14, 24); MBN.ring("neon_mag", T2, 296, R2 + .2, .14, 24)
disc(MBN, "roof", T2, R2, 300, 24)
for s in range(0, 24, 3):
    a = 2 * math.pi * s / 24
    MBN.box("neon_blu", (T2[0] + R2 * math.cos(a), T2[1] + R2 * math.sin(a), 150), (.14, .14, 300), a)

if NEON:
    # ───────── 빛의 실: 중심탑이 베틀이 되어 온 도시의 탑으로 실을 건다(네온시티의 상징) ─────────
    def thread(p, q, sag, mat, w=.2, k=16):
        pr = None
        for i in range(k + 1):
            t = i / k; c = (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t - sag * 4 * t * (1 - t))
            if pr: MBN.beam(mat, pr, c, w)
            pr = c


    for zz, rr in ((HT + 6, CR * .9), (HT + 14, CR * 1.15), (HT + 22, CR * .9)): MBN.ring("neon_wht" if rr > CR else "neon_mag", C0, zz, rr, .22, 40)
    for i in range(20): a_ = 2 * math.pi * i / 20; MBN.beam("neon_vio", (C0[0] + CR * .9 * math.cos(a_), C0[1] + CR * .9 * math.sin(a_), HT + 6), (C0[0] + CR * .9 * math.cos(a_ + .5), C0[1] + CR * .9 * math.sin(a_ + .5), HT + 22), .16)
    nth = 0
    for q_, (c, h, p) in enumerate(sorted(towers, key=lambda q: -q[1])[:26]):      # 탑마다 한 가닥, 가장 높은 여섯 탑만 두 가닥
        a_ = math.atan2(c.y - C0[1], c.x - C0[0]); dd = math.hypot(c.x - C0[0], c.y - C0[1])
        if dd < 40: continue
        for k in range(2 if q_ < 6 else 1):
            o = k * .12; r_ = math.sqrt(p.area) * .22; e = (c.x - r_ * math.cos(a_ + k * 1.2), c.y - r_ * math.sin(a_ + k * 1.2), h + 1)
            thread((C0[0] + CR * 1.12 * math.cos(a_ + o), C0[1] + CR * 1.12 * math.sin(a_ + o), HT + 14 - k * 4), e, dd * (.10 + .025 * k), ("neon_mag", "neon_cya", "neon_vio")[(q_ + k) % 3], .15); nth += 1
    print("빛의 실", nth)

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

# ───────── 바닥: 차도 · 인도 · 연석 · 차선 ─────────
SQ = sbox(-HALF, -HALF, HALF, HALF)
RD = ROADS.intersection(SQ).buffer(0)
K.region(MBN, "ground", RD, 0.0, NS.ASPH_M)
K.region(MBN, "walk", SQ.difference(RD), CURB, NS.PAVE_M)
K.curb(MBN, RD, HALF, CURB + .015)
def plinth(poly, h, mat):
    """낮은 턱(중앙분리대): 윗면 + 옆면."""
    K.region(MBN, mat, poly, h, NS.PAVE_M)
    for a, b, L, n in edges(ring_of(poly)):
        MBN.quad("curb", [(*a, 0), (*b, 0), (*b, h), (*a, h)])


AXIS = LineString([(x, avenue_y(x)) for x in (-HALF, HALF)]).intersection(SQ)      # 큰길 가운데 줄
LINES = [(cs, w) for cs, w in K.road_lines(RD, HALF) if LineString(cs).interpolate(.5, normalized=True).distance(AXIS) > 19]
# 큰길(폭 36 m): 옆길이 9 m 넘게 열린 곳만 교차로로 보고 그 사이를 한 줄로 잇는다
t_ = (math.cos(AVE), math.sin(AVE)); n_ = (-t_[1], t_[0]); B = RD.boundary; run, opened = [], 0
def open_at(p):
    return any(not LineString([(p.x + n_[0] * 6 * g, p.y + n_[1] * 6 * g), (p.x + n_[0] * 25 * g, p.y + n_[1] * 25 * g)]).intersects(B) for g in (-1, 1))
ss = [i * 1.5 for i in range(int(AXIS.length / 1.5))]; fl_ = [open_at(AXIS.interpolate(q)) for q in ss]
i = 0
while i < len(ss):                       # 짧게 열린 곳(골목)은 막힌 것으로
    j = i
    while j < len(ss) and fl_[j] == fl_[i]: j += 1
    if fl_[i] and (j - i) * 1.5 < 9: fl_[i:j] = [False] * (j - i)
    i = j
i = 0
while i < len(ss):
    j = i
    while j < len(ss) and fl_[j] == fl_[i]: j += 1
    if not fl_[i] and (j - i) * 1.5 > 26:
        a, b = AXIS.interpolate(ss[i] + 6), AXIS.interpolate(ss[j - 1] - 6); LINES.append(([(a.x, a.y), (b.x, b.y)], 34.0))
    i = j
print("길 가운데 줄", len(LINES), "큰길 토막", sum(w == 34 for _, w in LINES))
LANES = []       # 차가 다니는 줄: (LineString, 길 폭, 가운데 띠 반폭, 한쪽 차로 수)
def off(ls, o):
    c = ls.offset_curve(o); return list(c.coords) if c.geom_type == "LineString" and c.length > 5 else None
def paint(mat, ls, o, wd, **kw):
    c = off(ls, o)
    if c: K.ribbon(MBN, mat, c, wd, .016, rng=drng, **kw)
for cs, w in LINES:
    ls = LineString(cs); med = 2.6 if w == 34 else 2.1 if w > 17 and HB2.contains(ls.interpolate(.5, normalized=True)) else 0
    nl = max(1, int((w / 2 - med - .7) / 3.3)); lw = min(3.7, (w / 2 - med - .7) / nl)
    if w > 6.5:
        LANES.append((ls, w, med, nl, lw))
    if med:
        plinth(biggest(ls.buffer(med - .5, cap_style="flat")), .16, "walk")
        for sg in (-1, 1): paint("mark_y", ls, sg * (med - .2), .14)
    elif w > 12:
        for sg in (-1, 1): paint("mark_y", ls, sg * .16, .13, wear=.04)
    elif w > 6.5:
        paint("mark_y", ls, 0, .14, dash=(3, 3) if w < 9 else None, wear=.08)
    if w > 6.5:
        for sg in (-1, 1):
            for i in range(1, nl): paint("mark_w", ls, sg * (med + i * lw), .15, dash=(3, 5), wear=.06)
            paint("mark_w", ls, sg * (w / 2 - .5), .12, wear=.12)
            for i in range(nl if w > 12 else 0):                     # 정지선 앞 직진 화살표
                for st in (9, ls.length - 9):
                    if (st < 20) == (sg > 0) and ls.length > 40:
                        p, q = ls.interpolate(st), ls.interpolate(st + .5); m = math.dist(p.coords[0], q.coords[0]); t = ((q.x - p.x) / m, (q.y - p.y) / m); d_ = -sg; o = sg * (med + (i + .5) * lw)
                        A = lambda f, l: (p.x - t[1] * (o + l) + t[0] * f * d_, p.y + t[0] * (o + l) + t[1] * f * d_, .017)
                        for qd in ([A(-1.6, -.08), A(.6, -.08), A(.6, .08), A(-1.6, .08)], [A(.5, -.38), A(1.7, -.02), A(1.7, .02), A(.5, .38)]):
                            MBN.quad("mark_w", qd if d_ > 0 else qd[::-1])
        for a, b in ((cs[0], cs[1]), (cs[-1], cs[-2])):        # 교차로 쪽 끝: 횡단보도 + 정지선 + 신호등
            L = math.dist(a, b); t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); m_ = (-t[1], t[0])
            K.crosswalk(MBN, (a[0] - t[0] * 2.4, a[1] - t[1] * 2.4), t, w, drng)
            q = (a[0] + t[0] * 1.2, a[1] + t[1] * 1.2); h = w / 2 - .6
            K.ribbon(MBN, "mark_w", [(q[0] + m_[0] * (med + .3), q[1] + m_[1] * (med + .3)), (q[0] + m_[0] * h, q[1] + m_[1] * h)], .4, .017)
            if w > 9:
                K.signal(MBN, (q[0] + m_[0] * (w / 2 + .7), q[1] + m_[1] * (w / 2 + .7)), (-m_[0], -m_[1]), drng)

# ───────── 고가 도로 두 줄 ─────────
FT = STRtree(FOOTS)
free = lambda p, r=2.0: all(not FOOTS[i].intersects(Point(p[:2]).buffer(r)) for i in FT.query(Point(p[:2]).buffer(r)))
K.highway(MBN, HW1, VW, lambda p: free(p), drng, ads=2)
K.highway(MBN, HW2, 13.0, lambda p: free(p) and not HB1.contains(Point(p[:2])), drng, ads=3)

# 공원 자리: 나무 없는 포장 광장(이 도시에는 나무 자료가 없다). 낮은 화단 턱·벤치·막대 등·노점만 둔다
def bench(p, yaw):
    K.put("bench", p[0], p[1], CURB, yaw)


for p in PARKS:
    q = p.buffer(-5)
    if q.is_empty:
        continue
    minx, miny, maxx, maxy = q.bounds; x = minx
    while x < maxx:
        y = miny
        while y < maxy:
            pt = Point(x + drng.uniform(-3, 3), y + drng.uniform(-3, 3)); r = drng.random()
            if q.contains(pt) and free((pt.x, pt.y)):
                if r < .35:
                    MBN.box("trim_c", (pt.x, pt.y, .35), (5.5, 1.8, .7), AVE); MBN.box("lamp_w", (pt.x, pt.y, .72), (5.0, .12, .06), AVE)
                elif r < .7:
                    bench((pt.x, pt.y), AVE + drng.choice((0, math.pi / 2)))
                elif r < .85:
                    K.stall(MBN, pt.x, pt.y, drng.uniform(0, 6.28), drng)
            y += 13
        x += 13


# 차량: 차로에 맞춰 달리는 차 · 길가에 세운 차 · 고가 위 차
taken = []
CAMS = [(x_ + .528 * o_, avenue_y(x_) + .849 * o_) for x_, o_ in ((-208, 12.6), (-202, 11.5), (-268, -8.3), (176, 10.5), (170, 10.5), (-257, 17.3))]      # 큰길 시점 자리(아래 VIEWS)
CARN = [f"car_{k}_{p[6:]}" for k, p in NP.FLEET]; OFFN = [f"off_{k}_{p[6:]}" for k, p in NP.FLEET[::3]]
MEN = ["man_" + c for c in "abcdefghij"]


def put_car(x, y, z, yaw, r=6.4, lights=True):
    if z < 2 and any(math.dist((x, y), c) < 8.5 for c in CAMS):        # 시점 바로 앞을 막는 차는 두지 않는다
        return False
    if any(abs(q[2] - z) < 2 and math.dist(q[:2], (x, y)) < r for q in taken):
        return False
    taken.append((x, y, z)); K.put(drng.choice(CARN if lights else OFFN), x, y, z, yaw); return True


def along(ls, s):
    p, q = ls.interpolate(s), ls.interpolate(min(ls.length, s + 1)); r = ls.interpolate(max(0, s - 1)); m = math.hypot(q.x - r.x, q.y - r.y) or 1
    return p, ((q.x - r.x) / m, (q.y - r.y) / m)


def stage(kind, x, o, dyaw=0.0, z=0):
    """시점 앞을 잡아 주는 차(기준 사진처럼 앞차의 뒷모습과 마주 오는 차)."""
    p = (x + .528 * o, avenue_y(x) + .849 * o); taken.append((*p, z)); K.put(kind, *p, z, AVE + dyaw)


stage("car_coupe_blk", -259.6, -8.7, .02); stage("car_sedan_gold", -196, 9.6, math.pi - .03); stage("car_sedan_blk", 160, 7.4, math.pi + .02)
ncar = 0
LANES.sort(key=lambda q: -q[1])      # 큰길부터 채운다
for ls, w, med, nl, lw in LANES:
    big = w > 12
    for sg in (-1, 1):                                                           # 오른쪽 통행: 진행 방향의 오른편
        for i in range(nl):
            s = drng.uniform(3, 20 if w < 34 else 34)
            while s < ls.length - 3:
                p, t = along(ls, s); o = (med + (i + .5) * lw) * sg; park = i == nl - 1 and w > 9 and drng.random() < .45      # 바깥 차로는 절반쯤 세워 둔 차(등 끔)
                if park: o = (w / 2 - 1.3) * sg
                if ncar < 250:
                    ncar += put_car(p.x - t[1] * o, p.y + t[0] * o, 0, math.atan2(t[1], t[0]) + (math.pi if sg > 0 else 0), lights=not park)
                s += drng.uniform(8, 38) if w == 34 else drng.uniform(16, 70) if big else drng.uniform(30, 90)
for hw, z, wd in ((HW1, VZ, 3.6), (HW2, 27.0, 3.1)):
    ls = LineString([q[:2] for q in hw]); s = 10
    while s < ls.length - 5:
        p, t = along(ls, s); sg = drng.choice((-1, 1)); o = wd * sg + drng.uniform(-.4, .4)
        put_car(p.x - t[1] * o, p.y + t[0] * o, z, math.atan2(t[1], t[0]) + (math.pi if sg > 0 else 0)); s += drng.uniform(18, 46)
print("땅 차량", ncar)
for _ in range(46):      # 공중 차량 + 꼬리 빛
    ang = rng.choice([AVE, AVE + math.pi / 2]) + rng.choice([0, math.pi]) + rng.uniform(-.05, .05)
    x, y, z = rng.uniform(-HALF, HALF), rng.uniform(-HALF, HALF), rng.uniform(25, 170)
    glow = rng.choice(["cya", "mag", "ora"])
    fly_car(MBN, x, y, z, ang)


# 길 가장자리: 가로등(긴 막대 등, 28 m 간격) · 노점 · 자판기 · 벤치 · 볼라드 · 쓰레기통 · 배전함 · 사람
def side_objects(ring_coords):
    ls = LineString(ring_coords); s = drng.uniform(0, 14); k = 0
    while s < ls.length:
        p, t = along(ls, s); n = (-t[1], t[0])
        if not RD.contains(Point(p.x + n[0] * 2.5, p.y + n[1] * 2.5)):
            n = (-n[0], -n[1])
        if RD.contains(Point(p.x + n[0] * 2.5, p.y + n[1] * 2.5)) and max(abs(p.x), abs(p.y)) < HALF - 2:
            if math.dist((p.x, p.y), START) < 7:
                s += 7; k += 1; continue
            P = lambda o, l=0: (p.x - n[0] * o + t[0] * l, p.y - n[1] * o + t[1] * l); yaw = math.atan2(n[1], n[0]); r = drng.random()
            if k % 4 == 0 and free(P(.7), .4):
                K.lamp(MBN, P(.7), n, drng)
            elif r < .13 and free(P(2.0), 1.6):
                K.stall(MBN, *P(2.0), yaw + math.pi, drng); FOLK.append((*P(3.3 + drng.random()), yaw))
            elif r < .20 and free(P(1.0), .6):
                K.put(drng.choice(("vending", "kiosk")), *P(1.1), CURB, yaw + math.pi)
            elif r < .27:
                bench(P(.9), yaw)
            elif r < .36:
                for l in (-3, -1.5, 0, 1.5, 3): K.put("bollard", *P(.45, l), CURB)
            elif r < .44:
                K.put("powerbox", *P(.9), CURB, yaw + math.pi)
            elif r < .52:
                K.put("moto", *P(.8), CURB, yaw + drng.uniform(-.5, .5)); K.put("moto", *P(.8, 1.1), CURB, yaw + drng.uniform(-.5, .5))
            elif r < .60 and free(P(1.6), 1.2):
                K.put("dumpster", *P(1.5), CURB, yaw + math.pi); K.put("bags%d" % drng.choice((1, 2, 3)), *P(1.3, 2.0), CURB, yaw)
            elif r < .72:
                K.put("bags%d" % drng.choice((1, 2, 3)), *P(drng.uniform(.8, 1.4)), CURB, yaw + 1.57)
            elif r < .78:
                K.put("hydrant", *P(.6), CURB)
            elif r < .82:                                                       # 공사 구간: 차도 쪽으로 울타리와 고깔
                K.put("barrier", *P(-1.0), 0, math.atan2(t[1], t[0])); [K.put("cone", *P(-1.4, l), 0) for l in (-2.2, 2.2, 3.4)]
            if drng.random() < .22: q = P(-drng.uniform(1.2, 4.5), drng.uniform(-3, 3)); K.decal_g(MBN, *q, yaw, 1.0, 1.0, 15)
            if drng.random() < .25: q = P(-.35, drng.uniform(-3, 3)); K.decal_g(MBN, *q, yaw + 1.57, 1.0, .75, 16)
            if drng.random() < .5: q = P(drng.uniform(-6, 3), drng.uniform(-3, 3)); w_ = drng.uniform(1.6, 3.6); K.decal_g(MBN, *q, drng.uniform(0, 6), w_, w_, drng.choice((17, 18, 24)), .02 if RD.contains(Point(q)) else CURB + .012)
            if drng.random() < .45: q = P(drng.uniform(-1.5, 3), drng.uniform(-3, 3)); K.decal_g(MBN, *q, drng.uniform(0, 6), 2.2, 2.2, drng.choice((19, 20)), .024 if RD.contains(Point(q)) else CURB + .016)
            if drng.random() < .5:
                l = drng.uniform(-3, 3); q = P(drng.uniform(1.4, 3.2), l)
                if free(q, .4):
                    FOLK.append((*q, drng.choice((math.atan2(t[1], t[0]), math.atan2(-t[1], -t[0]), yaw + drng.uniform(-1, 1)))))
        s += 7; k += 1


FOLK = []
START = (6.5, 6.5)                 # 게임 시작 자리(web/dungeon/engine/game.js startPoint). 둘레 7 m 는 물건을 두지 않는다
for g in geoms(RD):
    side_objects(g.exterior.coords)
    for h in g.interiors:
        side_objects(h.coords)
for ls, w, *_ in LANES:                                                           # 횡단보도를 건너는 사람
    if w > 9:
        for s in (0, ls.length):
            p, t = along(ls, s)
            for _ in range(drng.randint(0, 5)):
                o = drng.uniform(-w / 2 + 1, w / 2 - 1); e = drng.uniform(-3.6, -1.4) * (1 if s == 0 else -1); FOLK.append((p.x - t[1] * o + t[0] * e, p.y + t[0] * o + t[1] * e, math.atan2(t[0], -t[1]) + drng.choice((0, math.pi))))
# 야시장: 큰길 시점 둘레 인도에 노점을 잇달아 세우고 손님을 붙인다
for x0_, x1_, o_ in ((-252, -216, 21.4), (-200, -150, 20.6), (118, 166, 20.8), (-246, -190, -21.2), (120, 170, -21.0)):
    x_ = x0_
    while x_ < x1_:
        sg_ = 1 if o_ > 0 else -1; P_ = lambda o, dx=0: (x_ + dx * .849 + .528 * o, avenue_y(x_ + dx * .849) + .849 * o); yw = AVE + math.pi / 2 + (math.pi if sg_ > 0 else 0)
        if free(P_(o_), 1.7) and not RD.contains(Point(P_(o_)).buffer(1.9)) and math.dist(P_(o_), START) > 8:
            K.stall(MBN, *P_(o_), yw, drng)
            for _ in range(drng.randint(1, 3)):
                q_ = P_(o_ - sg_ * drng.uniform(1.75, 2.3), drng.uniform(-1.5, 1.5))
                if not RD.contains(Point(q_)): FOLK.append((*q_, yw + math.pi + drng.uniform(-.5, .5)))
            if drng.random() < .7: K.put(drng.choice(("bags1", "bags2", "moto", "vending", "kiosk")), *P_(o_ + sg_ * .2, 2.7), CURB, yw)
        x_ += drng.uniform(4.6, 7.0) * .849
FOLK = [f for f in FOLK if not any(q[2] == 0 and math.dist(q[:2], f[:2]) < 3 for q in taken)]
_c = (-268 - 2.6, avenue_y(-268))      # 큰길 눈높이 시점 바로 앞은 비운다(사람이 화면을 가리지 않게)
FOLK = [f for f in FOLK if not RD.contains(Point(f[:2])) or math.dist(f[:2], _c) > 16]
for x_, o_, n_p in ((-246, 20.5, 7), (-188, 19.6, 8), (150, 20.5, 6), (-232, -20.5, 6)):        # 큰길 시점에 보이는 인도에 행인을 모은다
    for _ in range(n_p):
        x2, o2 = x_ + drng.uniform(-14, 16), o_ + drng.uniform(-.9, 1.6); p_ = (x2 + .528 * o2, avenue_y(x2) + .849 * o2)
        if free(p_, .5) and not RD.contains(Point(p_)): FOLK.append((*p_, AVE + drng.choice((0, math.pi)) + drng.uniform(-.3, .3)))
FOLK.sort(key=lambda f: min(math.dist(f[:2], C0), 1.4 * min(math.dist(f[:2], c) for c in CAMS)) + drng.uniform(0, 200))
for f in FOLK[:260]:
    K.put(drng.choice(MEN), f[0], f[1], CURB if not RD.contains(Point(f[:2])) else 0, f[2], drng.uniform(.95, 1.05))
print("사람", min(260, len(FOLK)), "/", len(FOLK))
# 큰길 위: 육교와 차로 안내판 틀
for ls, w, *_ in [q for q in LANES if q[1] == 34]:
    if ls.length > 70:
        p, t = along(ls, ls.length * .5); n = (-t[1], t[0]); K.footbridge(MBN, (p.x - n[0] * 20.2, p.y - n[1] * 20.2), (p.x + n[0] * 20.2, p.y + n[1] * 20.2), 6.4, drng)
    for s, sg in ((ls.length - 16, -1), (16, 1)):
        if ls.length > 50:
            p, t = along(ls, s); n = (-t[1] * sg, t[0] * sg); K.gantry(MBN, (p.x + n[0] * 3.0, p.y + n[1] * 3.0), n, 15.6, (t[0] * -sg, t[1] * -sg), drng)

# 실제 자리 시안의 빈 땅: 쌓은 화물 상자 집·노점·세워 둔 차로 채운다(2077 의 공터처럼)
if args.real:
    left = VAC.difference(Point(C0).buffer(CR * 1.6)).difference(MEGA[0].buffer(9) if MEGA else Polygon()).buffer(-7); nbox = 0
    for g in geoms(left):
        if g.geom_type != "Polygon" or g.area < 120: continue
        x0, y0, x1, y1 = g.bounds; x = x0
        while x < x1:
            y = y0
            while y < y1:
                q = Point(x + drng.uniform(-3, 3), y + drng.uniform(-3, 3)); k = drng.random()
                if g.contains(q) and math.dist(q.coords[0], START) > 9:
                    yw = AVE + drng.choice((0, math.pi / 2)); cx_, cy_ = q.x, q.y
                    if k < .42:
                        for lv in range(drng.choice((1, 2, 2, 3))):
                            m = drng.choice(("awn_r", "awn_t", "awn_y", "trim_c", "trim_d", "metal")); z = CURB + 1.3 + lv * 2.65; ox = drng.uniform(-.5, .5); MBN.box(m, (cx_ + ox, cy_, z), (6.1, 2.45, 2.6), yw)
                            for e in range(9): f = -2.7 + e * .675; MBN.box("trim_d", (cx_ + ox + math.cos(yw) * f, cy_ + math.sin(yw) * f, z), (.08, 2.52, 2.4), yw)
                            if drng.random() < .55: MBN.box("lamp_w", (cx_ + ox - math.sin(yw) * 1.26, cy_ + math.cos(yw) * 1.26, z + .9), (2.2, .06, .10), yw)
                        K.glow(cx_, cy_, 2, (1.0, .70, .42), .7, 4.5); nbox += 1
                    elif k < .58: K.stall(MBN, cx_, cy_, yw, drng)
                    elif k < .80: put_car(cx_, cy_, CURB, yw, lights=False)
                    elif k < .9: K.put("dumpster", cx_, cy_, CURB, yw); K.put("bags2", cx_ + 1.8, cy_, CURB, yw)
                    else: K.put("kiosk", cx_, cy_, CURB, yw)
                y += 13
            x += 13
    print("빈 땅 상자 집", nbox)

# 골목 전선: 좁은 길 양쪽 벽을 잇는다(벽이 14 m 안에 있을 때만)
ncab = 0
for cs, w in LINES:
    ls = LineString(cs)
    if w > 13:
        continue
    s = drng.uniform(2, 14)
    while s < ls.length:
        p, t = along(ls, s); n = (-t[1], t[0]); hit = []
        for sg in (-1, 1):
            ray = LineString([(p.x, p.y), (p.x + n[0] * 15 * sg, p.y + n[1] * 15 * sg)])
            c = [Point(p.x, p.y).distance(FOOTS[i].intersection(ray)) for i in FT.query(ray) if FOOTS[i].intersects(ray)]
            hit.append(min(c) if c else None)
        if all(hit):
            for _ in range(drng.randint(1, 3)):
                o = drng.uniform(-1.5, 1.5); z = drng.uniform(5.6, 7.4)
                K.cable(MBN, (p.x - n[0] * hit[0] + t[0] * o, p.y - n[1] * hit[0] + t[1] * o, z), (p.x + n[0] * hit[1] - t[0] * o, p.y + n[1] * hit[1] - t[1] * o, z + drng.uniform(-.8, .8)), drng.uniform(.5, 1.2), bulbs=drng.random() < .4); ncab += 1
        s += drng.uniform(10, 26)
print("전선", ncab)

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

# 구역 밖 땅
MBF.quad("void", [(-60000, -60000, -.08), (60000, -60000, -.08), (60000, 60000, -.08), (-60000, 60000, -.08)])

nq = sum(len(b.faces) for b in MBN.bm.values()); nf = sum(len(b.faces) for b in MBF.bm.values())
print("면(zone)", nq, "면(far)", nf)
objs = MBN.build(mats) + MBF.build(mats)
for o in objs:      # 공중 차량 선체만 부드럽게(둥근 어깨에 빛이 길게 비치게), 나머지는 각지게
    o.data.polygons.foreach_set("use_smooth", [o.name == "hull"] * len(o.data.polygons))
tri = sum(len(o.data.polygons) * (1 if len(o.data.polygons) and len(o.data.polygons[0].vertices) == 3 else 2) for o in objs)
print("오브젝트", len(objs), "대략 삼각형", tri)

def bake_light(path, px=2048):
    """길바닥에 떨어지는 빛(가로등 웅덩이·가게·광고판)을 위에서 본 그림 한 장으로 굽는다. 실시간 화면이 등 수백 개를 계산하지 않고 이 그림만 읽는다."""
    m = px / (2 * HALF); a = np.zeros((px, px, 3), np.float32)
    for (x, y, z, cr, cg, cb, k, w) in K.LIGHTS:
        cx, cy, R_ = (x + HALF) * m, (HALF - y) * m, w * 3 * m; x0, x1, y0, y1 = int(max(0, cx - R_)), int(min(px, cx + R_ + 1)), int(max(0, cy - R_)), int(min(px, cy + R_ + 1))
        if x0 >= x1 or y0 >= y1: continue
        yy, xx = np.mgrid[y0:y1, x0:x1]; d2 = ((xx + .5 - cx) ** 2 + (yy + .5 - cy) ** 2) / (w * m) ** 2; f = k / (1 + d2) ** 1.8 * np.clip(1.15 - d2 / 9, 0, 1)
        a[y0:y1, x0:x1] += f[..., None] * np.array([cr, cg, cb], np.float32)
    Image.fromarray((np.clip(a / 3.0, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(path, quality=88)      # 화면에서 (값^2.2)×3 으로 되돌린다


bake_light(os.path.join(OUT, "light.jpg"))
lm_ = bpy.data.objects["lamp"].data; seen_ = {}
for p in lm_.polygons:
    if p.normal.z < -.9 and p.area > .5: seen_[tuple(round(c) for c in p.center)] = [round(c, 1) for c in p.center]
json.dump({"half": HALF, "lamps": list(seen_.values()), **({"theme": "neon"} if NEON else {})}, open(os.path.join(OUT, "lights.json"), "w"), separators=(",", ":"))
print("빛", len(K.LIGHTS), "가로등", len(seen_), os.path.getsize(os.path.join(OUT, "light.jpg")) // 1024, "KB")
PROTO = {}
for nm, sh in NP.props().items():
    if any(q[0] == nm for q in K.INST):
        PROTO[nm] = sh.mesh("p_" + nm, mats, 50 if nm.startswith("man") else 32)
print("복제 물건", len(K.INST), "종류", len(PROTO), "삼각형", sum(len(PROTO[q[0]].polygons) for q in K.INST))
if NEON:      # 실시간 화면에서 차가 달릴 줄(preview/city_look.js 의 CityProps): 큰길 안쪽 차로와 고가 두 줄. lat = 가운데에서 차까지 옆 거리(m)의 최대, v = 빠르기(m/s, 근거 없음)
    _w, _med, _nl, _lw = next((w, med, nl, lw) for ls, w, med, nl, lw in LANES if w == 34); _r = lambda ps: [[round(p[0], 1), round(p[1], 1)] for p in ps]
    # 걷는 사람: 바라보는 쪽 앞뒤로 건물·차도·물건에 닿지 않고 갈 수 있는 거리(m). 둘을 합쳐 4 m 가 안 되면 그대로 서 있다
    # 물건은 원형의 사람 키 높이(0.2~1.9 m) 둘레를 놓인 방향대로 돌려 쓴다. 전에는 둥근 반지름으로 어림해 64명 가운데 11명이 노점·오토바이를 뚫고 지나갔다
    def foot_(n):
        v = np.array([p.co[:] for p in PROTO[n].vertices]); v = v[(v[:, 2] > .2) & (v[:, 2] < 1.9)]
        return sbox(*v[:, :2].min(0), *v[:, :2].max(0)) if len(v) else None
    _ft = {n: foot_(n) for n in PROTO if n[:4] not in ("man_", "off_") or n[4:5] in "efgj"}; _wk = []
    _ob = [affinity.translate(affinity.rotate(affinity.scale(_ft[q[0]], q[5], q[5], origin=(0, 0)), q[4], (0, 0), use_radians=True), q[1], q[2]).buffer(.35) for q in K.INST if q[2] is not None and q[3] < 2 and _ft.get(q[0]) is not None]; _tr = STRtree(_ob)
    def reach(x, y, c, d):
        ln = LineString([(x, y), (x + c * 22, y + d * 22)]); top = min([22.0] + [Point(x, y).distance(ln.intersection(_ob[k])) for k in _tr.query(ln, "intersects")]); r = 0.0
        while r < 22:
            p = (x + c * (r + .6), y + d * (r + .6))
            if r + .5 > top or not free(p, .55) or RD.contains(Point(p)) or max(map(abs, p)) > HALF: break
            r += .5
        return r
    for q in K.INST:
        if q[0][:4] == "man_" and q[0][4] in "abcdhi" and not RD.contains(Point(q[1], q[2])):
            c_, d_ = math.cos(q[4]), math.sin(q[4]); f_, b_ = reach(q[1], q[2], c_, d_), reach(q[1], q[2], -c_, -d_)
            if f_ + b_ >= 4: _wk.append([round(q[1], 2), round(q[2], 2), round(q[4], 3), b_, f_])
    print("걷는 사람", len(_wk))
    json.dump({"walk": _wk, "paths": [{"pts": _r([(x, avenue_y(x)) for x in (-HALF, HALF) if abs(avenue_y(x)) <= HALF * 1.2]), "z": 0, "lat": round(_med + (_nl - 1) * _lw, 2), "v": 11}] + [{"pts": _r(hw), "z": z, "lat": wd + 1.2, "v": 18} for hw, z, wd in ((HW1, VZ, 3.6), (HW2, 27.0, 3.1))]}, open(os.path.join(OUT, "traffic.json"), "w"), separators=(",", ":"))
zone_objs = [o for o in objs if not o.name.startswith("far_")]
far_objs = [o for o in objs if o.name.startswith("far_") and o.name != "far_void"]
if not args.no_glb:
    # 러너 자리 표시(빈 점): 게임이 히어로 옥상에 러너를 세울 곳. 앞(+X 로컬)이 중심탑 쪽
    spot = bpy.data.objects.new("spot_runner", None); sc.collection.objects.link(spot)
    spot.location = RUNNER; spot.rotation_euler = (0, 0, yawh)
    protos = []
    for nm, me in PROTO.items():
        o = bpy.data.objects.new("p_" + nm, me); sc.collection.objects.link(o); protos.append(o)
    export_glb(os.path.join(OUT, "city_zone_full.glb"), zone_objs + far_objs + [spot] + protos)
    for o in protos: bpy.data.objects.remove(o)
    from pack_glb import pack
    pack(os.path.join(OUT, "city_zone_full.glb"), os.path.join(OUT, "city_zone.glb"), K.INST, f"{TEX}/decal.png", cell=two(133.0, 1e6))      # 네온시티는 화면(CityProps)이 보이는 것만 고르므로 칸으로 나누지 않는다

HIP = os.path.join(HERE, "out", "crowd_hi.npz")
if os.path.exists(HIP) and (args.blend or args.views):      # 렌더용 고해상도 행인(build_crowd.py --hi)
    for nm, sh in NP.people(HIP).items():
        if nm in PROTO: PROTO[nm] = sh.mesh("h_" + nm, mats, 60)
for (nm, x, y, z, yaw, k) in K.INST:          # 렌더용: 원형 메시를 함께 쓰는 복제
    o = bpy.data.objects.new("i_" + nm, PROTO[nm]); o.location = (x, y, z); o.rotation_euler = (0, 0, yaw); o.scale = (k, k, k); sc.collection.objects.link(o)
if args.blend:
    bpy.ops.wm.save_as_mainfile(filepath=args.blend)

# ───────── 렌더 ─────────
views = [v for v in args.views.split(",") if v]
if True:
    def on_ave(x, off=0.0, z=2.5):
        """큰 대각 길 위의 한 점(길을 따라 x, 길 옆으로 off m)."""
        dy = AK; L = math.hypot(1, dy); nx, ny = -dy / L, 1 / L
        return (x + nx * off, avenue_y(x) + ny * off, z)
    VIEWS = {
        "walk": (on_ave(-208, 12.6, 1.9), on_ave(-60, 9, 10), 24),         # 고가 옆 인도, 사람 눈높이(2077 밤거리 사진과 같은 구도)
        "market": (on_ave(-257, 17.3, 1.7), on_ave(-214, 20.9, 1.75), 28),      # 야시장 인도, 사람 눈높이
        "hero": two((HERO["loc"], HERO["tgt"], 24), ((-233, 274, 184), (-40, -10, 70), 20)),      # 네온시티: 난간 밖으로 나가 도시가 화면을 채우게
        "street": (on_ave(-268, -8.3, 2.1), on_ave(-60, -4, 24), 20),         # 큰 길 옆 차선, 눈높이에서 중심 쪽으로
        "street2": (on_ave(176, 10.5, 3.4), on_ave(-60, 5, 22), 20),         # 반대 방향
        "aerial": ((-470, -560, 230), (30, 20, 110), 27) if not args.real else ((-420, -640, 250), (30, 20, 90), 27),
        "top": ((0, -1, 1150), (0, 0, 0), 40),
        "tower": ((-120, 230, 6), (-20, 30, 150), 22),
        "hover": ((HOVERS[0][0] - fx * 9 + lx * 3, HOVERS[0][1] - fy * 9 + ly * 3, HOVERS[0][2] + 4), HOVERS[0], 35),   # 공중 차량 가까이(선체 확인용)
    }
    vj = {k: {"loc": v[0], "tgt": v[1], "lens": v[2]} for k, v in VIEWS.items()}
    vj["runner_spot"] = {"loc": RUNNER, "yaw": yawh}
    json.dump(vj, open(os.path.join(OUT, "views.json"), "w"))
    for v in views:
        from nv_film import film
        for o in [o for o in sc.collection.objects if o.name.startswith(("haze", "lampspot", "headspot", "film", "sun"))]: bpy.data.objects.remove(o)
        t = time.time(); film(sc, vj[v], args.w, args.h, args.samples, args.day, os.path.join(OUT, f"render_city_{'day_' if args.day else ''}{v}.png"), args.gpu)
        print("render", v, round(time.time() - t), "s")
