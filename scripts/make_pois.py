"""지도 이름표 후보(시설 이름·종류·위치) → data/raw/pois.json (labels.py 가 읽는다).
왜: 예전에는 V-World 장소검색(fetch_pois.py)으로 받았는데, V-World 오픈API 데이터는 약관상 저장할 수 없어(docs/vworld-free.md)
저장·공개가 허락된 자료의 이름으로 만든다:
  ① OSM 이름 있는 시설(fetch_osm.py → osm_pois.json, ODbL): 학교·우체국·파출소·행정복지센터·도서관·공원 등
  ② 건물 이름(merge_buildings.py → buildings_merged.geojson): 건축물대장(건축HUB)·건물통합정보·국가기본도(CC BY)의 건물명 — 공공기관·아파트 단지
바뀌는 정보: 종류(cat)는 labels.py 가 기관·아파트를 가르는 글자('공공기관'·'행정'·'아파트단지')로 맞춘다. 위치는 건물이면 외곽선 대표점.
"""
import json, re
from shapely.geometry import shape
from common import *

OSM_CAT = {"office=government": "공공기관", "amenity=townhall": "행정기관", "amenity=police": "행정기관", "amenity=post_office": "행정기관",
           "amenity=fire_station": "행정기관", "amenity=library": "도서관", "amenity=school": "학교", "leisure=park": "공원"}
PUBLIC = re.compile(r"^(한국|국가|국립|정보통신|법무|중앙|국토|대한|충북|충청북도|진천|음성)")   # 이름이 이렇게 시작하는 업무·교육연구 건물 = 공공기관으로 본다

out = []
for p in json.load(open(ROOT / "data/raw/osm_pois.json")):
    out.append({"name": p["name"], "cat": OSM_CAT.get(p["cat"], p["cat"]), "lon": p["lon"], "lat": p["lat"], "src": "osm"})
seen = set()
for f in json.load(open(ROOT / "data/raw/buildings_merged.geojson"))["features"]:
    q = f["properties"]; nm = (q.get("name") or "").strip()
    if len(nm) < 3 or re.fullmatch(r"[가-힣A-Za-z]?동|[\d\-]+|주\d*|부속.*", nm) or re.search(r"\d+동$|\s[가-하]동$|관리실|노인정|경비", nm): continue
    main = (q.get("reg") or {}).get("main", "")
    apt = q.get("use") == "apt" or main == "공동주택"
    if apt and not ((q.get("floors") or 0) >= 5 or q.get("apt") and q["apt"]["u"] >= 50): continue   # 빌라·다세대(4층 이하 소규모)는 이름표를 달지 않는다 — 예전 장소검색 '아파트단지'도 단지만 있었다
    cat = "아파트단지" if apt else \
          "공공기관" if (main in ("업무시설", "교육연구시설", "교정및군사시설") or q.get("use") in ("office", "school")) and PUBLIC.search(nm) else main
    c = shape(f["geometry"]).representative_point()
    k = (nm, round(c.x, 3), round(c.y, 3))
    if k in seen: continue
    seen.add(k)
    out.append({"name": nm, "cat": cat, "lon": c.x, "lat": c.y, "src": "bld"})
save_json(ROOT / "data/raw/pois.json", out)
print("이름표 후보", len(out), "OSM", sum(p["src"] == "osm" for p in out), "건물", sum(p["src"] == "bld" for p in out))
