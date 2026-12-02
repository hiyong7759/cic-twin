"""OSM 공식 API(map 호출)로 영역 데이터를 칸으로 나눠 받아 건물 way 를 GeoJSON 으로 저장 → data/raw/osm_buildings.geojson"""
import json, requests
from common import *
nodes, ways = {}, {}
for lo0, la0, lo1, la1 in cells(2.0):
    r = requests.get(f"https://api.openstreetmap.org/api/0.6/map.json?bbox={lo0},{la0},{lo1},{la1}",
                     headers={"User-Agent": "cic-twin/0.1"}, timeout=180)
    r.raise_for_status()
    for e in r.json()["elements"]:
        if e["type"] == "node": nodes[e["id"]] = (e["lon"], e["lat"])
        elif e["type"] == "way" and "building" in e.get("tags", {}): ways[e["id"]] = e
    print("칸", round(lo0, 4), round(la0, 4), "건물", len(ways))
feats = []
for w in ways.values():
    ring = [nodes[n] for n in w["nodes"] if n in nodes]
    if len(ring) >= 4 and ring[0] == ring[-1]:
        feats.append({"type": "Feature", "properties": {"osm_id": w["id"], **w["tags"]}, "geometry": {"type": "Polygon", "coordinates": [ring]}})
save_json(ROOT / "data/raw/osm_buildings.geojson", {"type": "FeatureCollection", "features": feats})
print("저장", len(feats))
