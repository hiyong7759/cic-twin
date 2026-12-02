"""OSM 공식 API(map 호출)로 영역 데이터를 칸으로 나눠 받아 GeoJSON 으로 저장(OSM 은 ODbL — 출처 표시하면 저장·가공·공개 가능)
 → data/raw/osm_buildings.geojson (건물 way)
 → data/raw/osm_areas.geojson (공원·놀이터·운동장·잔디·광장·보행 광장 면: 바닥 그림의 녹지/포장 구분에 쓴다.
    예전에는 V-World 도시계획 공원녹지 WFS 를 썼는데 오픈API 데이터는 저장할 수 없어 바꿨다 — docs/vworld-free.md)"""
import json, requests
from common import *
AREA = {"leisure": {"park", "playground", "pitch", "garden", "sports_centre", "track", "common", "recreation_ground"},
        "landuse": {"grass", "recreation_ground", "village_green"}, "place": {"square"}, "highway": {"pedestrian"}, "amenity": {"marketplace"}}
nodes, ways, areas = {}, {}, {}
for lo0, la0, lo1, la1 in cells(2.0):
    r = requests.get(f"https://api.openstreetmap.org/api/0.6/map.json?bbox={lo0},{la0},{lo1},{la1}",
                     headers={"User-Agent": "cic-twin/0.1"}, timeout=180)
    r.raise_for_status()
    for e in r.json()["elements"]:
        if e["type"] == "node": nodes[e["id"]] = (e["lon"], e["lat"])
        elif e["type"] == "way" and "building" in e.get("tags", {}): ways[e["id"]] = e
        elif e["type"] == "way" and any(e.get("tags", {}).get(k) in v for k, v in AREA.items()): areas[e["id"]] = e
    print("칸", round(lo0, 4), round(la0, 4), "건물", len(ways))
feats = []
for w in ways.values():
    ring = [nodes[n] for n in w["nodes"] if n in nodes]
    if len(ring) >= 4 and ring[0] == ring[-1]:
        feats.append({"type": "Feature", "properties": {"osm_id": w["id"], **w["tags"]}, "geometry": {"type": "Polygon", "coordinates": [ring]}})
save_json(ROOT / "data/raw/osm_buildings.geojson", {"type": "FeatureCollection", "features": feats})
print("저장", len(feats))
af = []
for w in areas.values():
    ring = [nodes[n] for n in w["nodes"] if n in nodes]
    if len(ring) >= 4 and ring[0] == ring[-1]:       # 닫힌 면만 (선으로 그린 보행자 도로는 면이 아니다)
        af.append({"type": "Feature", "properties": {"osm_id": w["id"], **w["tags"]}, "geometry": {"type": "Polygon", "coordinates": [ring]}})
save_json(ROOT / "data/raw/osm_areas.geojson", {"type": "FeatureCollection", "features": af})
print("공원·광장 면", len(af))
