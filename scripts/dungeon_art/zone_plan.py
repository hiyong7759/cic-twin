"""도시 한 구역의 '길·덩어리' 계획을 만든다 — 던전 게임 미래 도시 시안(CTY-01).

왜: 미래 도시는 큰 도로 줄기·땅 모양만 현실에서 가져오고 건물은 새로 짓는다(CTY-01).
    이 스크립트는 지적도의 '도(도로)' 필지에서 큰 길 줄기만 뽑아 구역 계획(zone_plan.json)으로 저장한다.
    건물·상호·필지 번호는 가져오지 않는다. 실행은 Blender 밖(shapely 필요).

입력: data/raw/parcels.geojson (./scripts/get_raw_data.sh 로 받음)
출력: scripts/dungeon_art/out/zone_plan.json, zone_plan.png(확인용 그림)

좌표: 구역 중심을 (0,0)으로 한 미터(x 동, y 북).
"""
import json, math, sys
import os
from pathlib import Path
from shapely.geometry import shape, Polygon, box, MultiPolygon
from shapely.ops import unary_union
from shapely import affinity

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(os.environ.get("NV_OUT") or Path(__file__).parent / "out")

# 기준점(경위도)과 구역 창. 창 위치는 혁신도시 중심 길 교차부를 눈으로 골랐다(2026-12-13, 지적도 도로 그림 확인).
LON0, LAT0 = 127.540, 36.910
CX, CY = 330.0, -90.0      # 기준점에서 구역 중심까지(m, 동·북)
if os.environ.get("NV_CENTER"):      # 시안용: 다른 곳을 구역으로 (경도,위도)
    LON0, LAT0 = map(float, os.environ["NV_CENTER"].split(",")); CX = CY = 0.0
HALF = 400.0               # 구역 한 변의 절반 = 800 m 사각형

kx = 111320 * math.cos(math.radians(LAT0)); ky = 110574
def xy(c): return ((c[0] - LON0) * kx - CX, (c[1] - LAT0) * ky - CY)

def main():
    d = json.load(open(ROOT / "data/raw/parcels.geojson"))
    win = box(-HALF, -HALF, HALF, HALF)
    roads, parks, water = [], [], []
    for f in d["features"]:
        jm = f["properties"]["jibun"].split()[-1]
        if jm not in ("도", "공", "원", "천"):
            continue
        g = f["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        for p in polys:
            pg = Polygon([xy(c) for c in p[0]], [[xy(c) for c in h] for h in p[1:]])
            if not pg.is_valid:
                pg = pg.buffer(0)
            if not pg.intersects(win):
                continue
            {"도": roads, "공": parks, "원": parks, "천": water}[jm].append(pg.intersection(win))
    R = unary_union(roads).buffer(0.6).buffer(-0.6)          # 필지 사이 틈을 메워 길을 하나로
    P = unary_union(parks); W = unary_union(water)
    # 길 폭 등급: 큰 길(≥20 m)·중간(≥10 m)·골목
    main_r = R.buffer(-8).buffer(8)
    mid_r = R.buffer(-3.5).buffer(3.5).difference(main_r)
    alley = R.difference(main_r).difference(mid_r)
    blocks = win.difference(R).difference(P)
    blocks_l = [b for b in (blocks.geoms if hasattr(blocks, "geoms") else [blocks]) if b.area > 120]
    parks_l = [b for b in (P.geoms if hasattr(P, "geoms") else [P]) if b.area > 300]
    def rings(g):
        gs = g.geoms if hasattr(g, "geoms") else [g]
        return [{"ext": [[round(x, 1), round(y, 1)] for x, y in p.exterior.coords],
                 "holes": [[[round(x, 1), round(y, 1)] for x, y in h.coords] for h in p.interiors]}
                for p in gs if not p.is_empty and p.area > 20]
    plan = {"half": HALF, "roads": rings(R), "main": rings(main_r), "mid": rings(mid_r),
            "blocks": [rings(b.simplify(0.5))[0] for b in blocks_l],
            "parks": [rings(b.simplify(0.5))[0] for b in parks_l]}
    json.dump(plan, open(OUT / "zone_plan.json", "w"))
    print("roads", len(plan["roads"]), "blocks", len(plan["blocks"]), "parks", len(plan["parks"]))
    # 확인용 그림
    from PIL import Image, ImageDraw
    s = 1.0; N = int(2 * HALF * s)
    im = Image.new("RGB", (N, N), (14, 12, 28)); dr = ImageDraw.Draw(im)
    T = lambda pts: [((x + HALF) * s, (HALF - y) * s) for x, y in pts]
    for k, col in (("roads", (70, 60, 110)), ("main", (160, 80, 200)), ("parks", (40, 130, 90))):
        for r in plan[k]:
            dr.polygon(T(r["ext"]), fill=col)
            for h in r["holes"]: dr.polygon(T(h), fill=(14, 12, 28))
    for b in plan["blocks"]:
        dr.polygon(T(b["ext"]), outline=(0, 255, 255))
    im.save(OUT / "zone_plan.png")

if __name__ == "__main__":
    main()
