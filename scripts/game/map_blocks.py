"""게임 블록·시작 상태를 지도 조각에서 만든다 — /sim 화면이 실제 3D 지도 위에서 돌게 하려고 있다.
규칙: BLK-04(클라우드 임시 블록: 도로로 ①②③, 지목 {"?":1}, 건물 있는 필지 = 대) · BLK-02 · BLK-03 · BLK-05~07.
지도에서 나온 자료라 main 에 올리지 않고 web/data/game/ 에 만든다(빌드 결과와 같은 자리 — site-data 가지·배포 묶음).
쓰기: .venv/bin/python scripts/game/map_blocks.py   (web/data/tiles 가 있어야 한다. ./scripts/get_site_data.sh)
화면 개발용이다. 밸런스는 web/game/data/fixture 로 맞춘다(BLK-04).
"""
import json, glob, math, datetime
from pathlib import Path
from shapely.geometry import LineString, Polygon, box, Point
from shapely.ops import unary_union
from shapely.strtree import STRtree
from shapely.affinity import rotate
from lots import Land

ROOT = Path(__file__).resolve().parents[2]
TILES = ROOT / "web/data/tiles"
OUT = ROOT / "web/data/game"
C = json.loads((ROOT / "web/game/data/coef.json").read_text())["coef"]
cv = lambda k: C[k]["value"]

# 도로 폭 — 조각의 도로에는 폭 대신 차로 수(l)만 있다. 폭 = 4 + 차로 × 6m(왕복·길어깨 어림, 보고 정함 — 근거 없음)
WIDTH = lambda l: 4 + 6 * max(1, l)
MIN_HA, MAX_HA = 0.3, 8          # BLK-01 ③ · ④
SPLIT_M = 200                    # ④ 지목 경계가 없어 8ha 넘는 블록은 이 격자로 자른다(임시, 근거 없음)
REDO_MIN = 5                     # 재개발은 헌 집이 이만큼은 모인 곳에서만(집 한 채를 헐고 「재개발」이라 하지 않게. 근거 없음)
PARCEL_M = 80                    # 필지 자료도 없어 블록 안을 이 격자로 자른다 — L 카드(4,000㎡)가 들어갈 만큼(임시, 근거 없음)
SECTOR = {"house": "housing", "apt": "housing", "shop": "shop", "factory": "industry", "school": "edu", "office": "tech"}

index = json.loads((TILES / "index.json").read_text())
W, D = index["width"], index["depth"]
area = box(-W / 2, -D / 2, W / 2, D / 2)       # 게임 판 = 혁신도시 조각 범위(x, 북쪽 n)

roads, lines, foots, footof, water, blds, works = [], [], [], {}, [], [], []
for f in sorted(glob.glob(str(TILES / "t_*.json"))):
    d = json.loads(Path(f).read_text())
    for r in d["roads"]:
        pts = [(p[0], -p[2]) for p in r["p"]]
        if len(pts) >= 2:
            ls = LineString(pts)
            if ls.intersects(area): roads.append(ls.buffer(WIDTH(r.get("l", 1)) / 2, cap_style="flat")); lines.append((ls, 2 + 3.2 * max(1, r.get("l", 1))))   # 차도만(보도·갓길은 바닥 그림이 안다)
    for w in d.get("water") or []: water.append(Polygon(w["r"][0]).buffer(0))
    for s in d.get("sites") or []:                            # 실제로 공사 중인 땅(지도에 주황 빗금)에는 게임 건물을 세우지 않는다
        if s["s"] == "c" and len(s["r"]) >= 3: works.append(Polygon([(q[0], q[1]) for q in s["r"]]).buffer(0))
    for b in d["buildings"]:
        g = unary_union([Polygon(q[0]).buffer(0) for q in b["polys"] if len(q[0]) >= 3])   # 조각 경계에 걸친 건물(lk)도 자리는 차지한다
        if g.intersects(area) and not g.is_empty: footof.setdefault(b["id"], []).append(len(foots) + 1); foots.append(g)
        if b.get("lk"): continue
        x, n = b["c"]
        if area.contains(Point(x, n)): blds.append(b)

road = unary_union(roads).buffer(0)
rest = area.difference(road)
polys = [g for g in getattr(rest, "geoms", [rest]) if g.area > 1]

# ③ 0.3ha 미만은 가장 긴 경계를 공유한 이웃에 합친다(이웃이 없으면 버린다 — 도로 사이 자투리)
def merge_small(ps):
    ps = sorted(ps, key=lambda g: -g.area)
    big = [g for g in ps if g.area >= MIN_HA * 1e4]
    for s in [g for g in ps if g.area < MIN_HA * 1e4]:
        best, L = None, 0
        grow = s.buffer(WIDTH(4))                # 도로 면을 건너 닿는 이웃까지 본다
        for i, g in enumerate(big):
            if not grow.intersects(g): continue
            l = grow.intersection(g.boundary).length
            if l > L: best, L = i, l
        if best is not None: big[best] = unary_union([big[best], s])
    return big

# ④ 8ha 초과는 격자로 자른다
def split_big(ps):
    out = []
    for g in ps:
        if g.area <= MAX_HA * 1e4: out.append(g); continue
        x0, y0, x1, y1 = g.bounds
        for gx in range(int(math.floor(x0 / SPLIT_M)), int(math.ceil(x1 / SPLIT_M))):
            for gy in range(int(math.floor(y0 / SPLIT_M)), int(math.ceil(y1 / SPLIT_M))):
                c = g.intersection(box(gx * SPLIT_M, gy * SPLIT_M, (gx + 1) * SPLIT_M, (gy + 1) * SPLIT_M))
                for p in getattr(c, "geoms", [c]):
                    if p.geom_type == "Polygon" and p.area > 1: out.append(p)
    return merge_small(out)

blocks_geo = split_big(merge_small(polys))
blocks_geo = [g if g.geom_type == "Polygon" else max(g.geoms, key=lambda x: x.area) for g in blocks_geo]
blocks_geo.sort(key=lambda g: (-round(g.centroid.y / 100), g.centroid.x))   # 북→남, 서→동 차례로 번호

def mid(g):                       # 굽은 블록은 무게중심이 남의 땅에 떨어진다 → 그때는 안쪽 점으로(누르면 그 블록이 골라져야 한다)
    c = g.centroid if g.contains(g.centroid) else g.representative_point(); return [round(c.x, 1), round(c.y, 1)]
ring = lambda g: [[round(x, 1), round(y, 1)] for x, y in list(g.exterior.coords)[:-1]]
tree = STRtree(blocks_geo)
bpts = [Point(*b["c"]) for b in blds]
land = Land(TILES, index, foots, lines, water, works)
feet = lambda ok: [foots[k - 1] for b in blds if ok(b) for k in footof.get(b["id"], [])]
tall = lambda b: b["kind"] == "apt" and int(b.get("floors") or 1) >= 6                     # 6층부터 아파트 단지로 본다(그 아래는 빌라·원룸)
land.yards(blocks_geo, feet(tall), feet(lambda b: b["kind"] == "factory"), [f for f in foots if f.area >= 600])

year = datetime.date.today().year
def age_of(b):
    a = ((b.get("reg") or {}).get("approved") or "")[:4]
    return max(0, year - int(a)) if a.isdigit() else 20

def m2_of(b):
    t = (b.get("reg") or {}).get("total")
    try:
        if t and float(t) > 0: return round(float(t))
    except ValueError: pass
    foot = sum(Polygon(r[0]).area for r in b["polys"] if len(r[0]) >= 3)
    return max(30, round(foot * max(1, int(b.get("floors") or 1))))

owner = {}
for i, p in enumerate(bpts):
    for j in tree.query(p):
        if blocks_geo[j].contains(p): owner.setdefault(int(j), []).append(i); break

blocks = []
for bi, g in enumerate(blocks_geo):
    bid = f"m{bi:04d}"
    # 필지: 블록을 앞길 방향으로 돌린 격자로 자른 조각. 150㎡(S 최소) 미만 조각은 버린다
    c0 = g.representative_point(); deg = math.degrees(land.front(c0.x, c0.y)[0]); r = rotate(g, -deg, origin=(0, 0)); x0, y0, x1, y1 = r.bounds
    nx, ny = max(1, round((x1 - x0) / PARCEL_M)), max(1, round((y1 - y0) / PARCEL_M)); sx, sy = (x1 - x0) / nx, (y1 - y0) / ny; cells = []
    for gx in range(nx):
        for gy in range(ny):
            c = rotate(r.intersection(box(x0 + gx * sx, y0 + gy * sy, x0 + (gx + 1) * sx, y0 + (gy + 1) * sy)), deg, origin=(0, 0))
            for p in getattr(c, "geoms", [c]):
                if p.geom_type == "Polygon" and p.area >= cv("parcelMin")["S"]: cells.append(p)
    own = {}                                     # 칸 → 그 안에 중심이 있는 기존 건물
    for i in owner.get(bi, []):
        k = next((k for k, p in enumerate(cells) if p.buffer(0.5).contains(bpts[i])), None)
        if k is not None: own.setdefault(k, []).append(i)
    parcels, existing = [], []
    def lot(p, area_, pads, bld=(), park=False):
        parcels.append({"id": f"{bid}_{len(parcels)}", "area": round(area_), "land": "대" if bld else "공" if park else "?", "poly": ring(p), "road": bool(p.buffer(6).intersects(road)), "bld": list(bld), "pads": pads})
        return parcels[-1]["id"]
    for k, p in enumerate(cells):
        mine = [blds[i] for i in own.get(k, [])]
        spare = land.pads(p, "SMLW"); free, park = land.free, land.park                                    # 지금 비어 있는 곳(BLK-11)
        if not mine: lot(p, free, spare, park=park); continue
        if spare: lot(p, free, spare, park=park)                                                      # 건물 옆 빈 땅은 따로 한 필지
        gone = [n for b in mine for n in footof.get(b["id"], [])]
        after = land.pads(p, "SML", ignore=gone, taken=[q for v in spare.values() for q in v]); pid = lot(p, p.area, after, [b["id"] for b in mine])   # 헐면 생기는 자리
        for b in mine: existing.append({"bid": b["id"], "use": b["kind"], "sector": SECTOR.get(b["kind"], "housing"), "m2": m2_of(b), "floors": int(b.get("floors") or 1), "age": age_of(b), "parcel": pid})
    # 단지 자리: pad = 지금 비어 있는 큰 땅, redo = 헌 동네를 헐면 나오는 땅(재개발). 학교·관공서·새 아파트·큰 공장이 있는 곳은 헐지 않는다
    big = g.area >= cv("block")["landmarkMinHa"] * 1e4; pad = land.pads(g, ["LM"]).get("LM") if big else None; park = land.park
    mine = [blds[i] for i in owner.get(bi, [])]; old = len(mine) >= REDO_MIN and all(b["kind"] in ("house", "shop") or (b["kind"] == "apt" and not tall(b)) or (b["kind"] == "factory" and m2_of(b) < 1000) for b in mine) and sum(b["kind"] == "house" for b in mine) * 2 >= len(mine)
    redo = land.pads(g, ["LM"], ignore=[n for b in mine for n in footof.get(b["id"], [])]).get("LM") if big and old else None
    ha = g.area / 1e4
    touch = [WIDTH(1)]                           # 접한 도로 폭: 블록 둘레에 닿는 가장 넓은 도로
    blocks.append({"id": bid, "area_ha": round(ha, 2), "roadWidth": 0, "centroid": mid(g),
                   "poly": ring(g), "landmix": {"?": 1}, "kind": "building", "parcels": parcels, "existing": existing, "nbr": [], **({"pad": pad[0], "park": park} if pad else {}), **({"redo": redo[0]} if redo else {})})

# 접한 도로 폭 — 블록 둘레 3m 안에 드는 도로 중 가장 넓은 것
rtree_src = []
for f in sorted(glob.glob(str(TILES / "t_*.json"))):
    for r in json.loads(Path(f).read_text())["roads"]:
        pts = [(p[0], -p[2]) for p in r["p"]]
        if len(pts) >= 2: rtree_src.append((LineString(pts), WIDTH(r.get("l", 1))))
rt = STRtree([s[0] for s in rtree_src])
for b, g in zip(blocks, blocks_geo):
    near = rt.query(g.buffer(WIDTH(4) / 2 + 3))
    b["roadWidth"] = max([rtree_src[j][1] for j in near if rtree_src[j][0].distance(g) <= WIDTH(4) / 2 + 3] or [0])
    # BLK-02 — 지목을 모르므로(「?」) 건축 가능으로 본다(BLK-04 임시)
    blk = cv("block")
    b["kind"] = "landmark" if b["area_ha"] >= blk["landmarkMinHa"] and b["roadWidth"] > 0 and ("pad" in b or "redo" in b) else "building"

# BLK-03 이웃: 경계를 공유(도로 건너 포함)하거나 중심 거리 ≤ nbrM
nbrM = cv("block")["nbrM"]
grown = [g.buffer(WIDTH(4)) for g in blocks_geo]
for i, a in enumerate(blocks):
    for j in tree.query(grown[i]):
        j = int(j)
        if j != i and grown[i].intersects(blocks_geo[j]): a["nbr"].append(blocks[j]["id"])
    for j, b in enumerate(blocks):
        if j != i and b["id"] not in a["nbr"] and math.dist(a["centroid"], b["centroid"]) <= nbrM: a["nbr"].append(b["id"])

# start.json — BLK-05 부문 연면적 · BLK-06 기준 인구 · BLK-07 정규화(gen_fixture.mjs 와 같은 식)
SEC = ["housing", "edu", "care", "green", "traffic", "shop", "industry", "tech", "culture"]
m2 = {s: 0 for s in SEC}
for b in blocks:
    for e in b["existing"]: m2[e["sector"]] += e["m2"]
m2["traffic"] = round(road.intersection(area).area)            # 도로 면적(지목 대신)
green = 0
for f in sorted(glob.glob(str(TILES / "t_*.json"))):           # 녹지: 수면 면적으로 대신한다(공원 지목이 없다)
    for w in json.loads(Path(f).read_text()).get("water") or []:
        r = w["r"]
        green += Polygon(r[0], r[1:]).buffer(0).intersection(area).area
m2["green"] = round(green)
mPer = cv("pop.m2PerResident")
night = round(m2["housing"] / mPer)
jobs = cv("pop.jobsPerArea")
day = round(night * cv("pop.dayBase") + sum(m2[s] * jobs[s] / 1000 for s in SEC if s != "housing"))
ref = cv("ref.m2PerPerson")
raw = {s: m2[s] / (night * ref[s]) for s in SEC}
mn, mx = min(raw.values()), max(raw.values())
sector, unit = {}, {}
for s in SEC:
    fill = round((0.6 + (raw[s] - mn) / (mx - mn) * 0.5) * 1e4) / 1e4
    sector[s] = {"m2": m2[s], "fill": fill, "vacancy": 0.05 if s in ("shop", "industry") else 0}
    unit[s] = m2[s] / (night * fill)
byUse = {}
for b in blocks:
    for e in b["existing"]: byUse[e["use"]] = byUse.get(e["use"], 0) + 1
start = {"v": 1, "pop0": {"night": night, "day": day}, "sector": sector, "unit": unit,
         "mapStats": {"buildings": sum(len(b["existing"]) for b in blocks), "unknownUseRatio": 0, "byUse": byUse, "synthetic": False, "source": "tiles"}}
OUT.mkdir(parents=True, exist_ok=True)
(OUT / "blocks.json").write_text(json.dumps({"v": 1, "source": "tiles", "blocks": blocks}, ensure_ascii=False, separators=(",", ":")) + "\n")
(OUT / "start.json").write_text(json.dumps(start, ensure_ascii=False, indent=1) + "\n")
kinds = {k: sum(b["kind"] == k for b in blocks) for k in ("landmark", "building", "none")}
slots = {t: sum(len(p["pads"].get(t, [])) for b in blocks for p in b["parcels"] if not p["bld"]) for t in "SML"}
print(f"블록 {len(blocks)} · {kinds} · 필지 {sum(len(b['parcels']) for b in blocks)} · 기존 {start['mapStats']['buildings']}동 · 빈자리 {slots} · 물가 {sum(len(p["pads"].get("W", [])) for b in blocks for p in b["parcels"] if not p["bld"])} · 길가(8m) {sum(q[4] <= 8 for b in blocks for p in b["parcels"] if not p["bld"] for q in p["pads"].get("S", []))} · 공원 필지 {sum(p["land"] == "공" and bool(p["pads"]) for b in blocks for p in b["parcels"])} · 단지: 빈 땅 {sum("pad" in b and not b["park"] and b["kind"] == "landmark" for b in blocks)} 공원 {sum("pad" in b and b["park"] and b["kind"] == "landmark" for b in blocks)} 재개발 {sum("redo" in b and b["kind"] == "landmark" for b in blocks)} · 야간 {night} 주간 {day}")
