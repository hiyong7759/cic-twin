"""OSM 공식 API(map 호출)로 영역 데이터를 칸으로 나눠 받아 GeoJSON 으로 저장(OSM 은 ODbL — 출처 표시하면 저장·가공·공개 가능)
 → data/raw/osm_buildings.geojson (건물 way)
 → data/raw/osm_pois.json (이름 있는 시설 점·면: 학교·우체국·경찰·관공서·도서관·보건·공원 등 — 지도 이름표 후보, labels.py)
 → data/raw/osm_trees.json (나무 점·가로수 줄 — make_trees.py)
 → data/raw/osm_areas.geojson (공원·놀이터·운동장·잔디·광장·보행 광장 면: 바닥 그림의 녹지/포장 구분에 쓴다.
    예전에는 V-World 도시계획 공원녹지 WFS 를 썼는데 오픈API 데이터는 저장할 수 없어 바꿨다 — docs/vworld-free.md)"""
import json, requests
from common import *
AREA = {"leisure": {"park", "playground", "pitch", "garden", "sports_centre", "track", "common", "recreation_ground"},
        "landuse": {"grass", "recreation_ground", "village_green"}, "place": {"square"}, "highway": {"pedestrian"}, "amenity": {"marketplace"}}
POI = {"amenity", "office", "leisure", "tourism", "healthcare", "government", "building"}
WALK = {"footway", "pedestrian", "path", "steps", "cycleway"}
nodes, ways, areas, named, fbr, trees, rows = {}, {}, {}, {}, {}, [], {}
for lo0, la0, lo1, la1 in cells(2.0):
    r = requests.get(f"https://api.openstreetmap.org/api/0.6/map.json?bbox={lo0},{la0},{lo1},{la1}",
                     headers={"User-Agent": "cic-twin/0.1"}, timeout=180)
    r.raise_for_status()
    for e in r.json()["elements"]:
        t = e.get("tags", {})
        if t.get("name") and POI & set(t) and e["type"] in ("node", "way"): named[(e["type"], e["id"])] = e
        if e["type"] == "node":
            nodes[e["id"]] = (e["lon"], e["lat"])
            if t.get("natural") == "tree": trees.append([e["lon"], e["lat"]])
        elif e["type"] == "way" and t.get("natural") == "tree_row": rows[e["id"]] = e
        elif e["type"] == "way" and "building" in e.get("tags", {}): ways[e["id"]] = e
        elif e["type"] == "way" and any(e.get("tags", {}).get(k) in v for k, v in AREA.items()): areas[e["id"]] = e
        elif e["type"] == "way" and t.get("bridge") not in (None, "no") and t.get("highway") in WALK: fbr[e["id"]] = e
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
pois = []
for (typ, i), e in named.items():
    if typ == "node": lon, lat = e["lon"], e["lat"]
    else:
        pts = [nodes[n] for n in e["nodes"] if n in nodes]
        if not pts: continue
        lon, lat = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    t = e["tags"]; cat = next((f"{k}={t[k]}" for k in ("amenity", "office", "leisure", "tourism", "healthcare", "government", "building") if k in t), "")
    pois.append({"name": t["name"], "cat": cat, "lon": lon, "lat": lat})
save_json(ROOT / "data/raw/osm_pois.json", pois)
# 보행 다리(보도육교 후보): 다리 표시(bridge=*)가 붙은 보행로 선의 가운데 점. 예전 V-World 장소검색 '육교'를 대신한다(fetch_bridges.py 삭제)
br = []
for w in fbr.values():
    pts = [nodes[n] for n in w["nodes"] if n in nodes]
    if len(pts) < 2: continue
    lon, lat = (pts[0][0] + pts[-1][0]) / 2, (pts[0][1] + pts[-1][1]) / 2
    br.append({"name": w["tags"].get("name") or w["tags"].get("bridge:name") or "보도육교", "lon": lon, "lat": lat, "osm_id": w["id"], "line": pts})
save_json(ROOT / "data/raw/osm_footbridges.json", br)
# 나무: 한 그루(natural=tree) 점 + 가로수 줄(natural=tree_row) 선. make_trees.py 가 줄은 8m 간격 나무로 바꾼다
save_json(ROOT / "data/raw/osm_trees.json", {"trees": [list(x) for x in {tuple(p) for p in trees}],
                                              "rows": [[nodes[n] for n in w["nodes"] if n in nodes] for w in rows.values()]})
print("나무 점", len(set(map(tuple, trees))), "가로수 줄", len(rows))
print("보행 다리", len(br))
print("이름 있는 시설", len(pois))
