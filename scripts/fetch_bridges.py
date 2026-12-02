"""V-World 장소검색에서 '육교'를 받아 data/raw/bridges.json 에 저장. 왜: 보도육교(철골 구조물)가 건물로 그려지거나 아예 빠지던 것을 위치 자료로 바로 그리려고.
받는 것: 이름에 '육교'가 든 인공지명(기간시설 > 교통). 버스정류장 이름(예: 대하육교(버스정류장))은 뺀다. 같은 육교가 이름·위치가 조금 다르게 여러 번 나오면 20m 안은 하나로 합친다.
차량이 지나는 육교(고속도로 위를 건너는 도로)와 보도육교는 위치만으로는 안 갈린다 → scene/bridges.py 가 도로망으로 가른다."""
import json, math, requests
from common import *

key = load_env()["VWORLD_KEY"]
items = {}
for (a, b, c, d) in cells(3.0):
    for page in range(1, 4):
        r = requests.get("https://api.vworld.kr/req/search", params={
            "key": key, "domain": "localhost", "service": "search", "request": "search", "version": "2.0", "crs": "EPSG:4326",
            "type": "place", "query": "육교", "size": 100, "page": page, "bbox": f"{a},{b},{c},{d}"}, timeout=60).json()["response"]
        if r.get("status") == "ERROR": raise SystemExit(f"장소검색 오류(한도·키 등): {r.get('error')}")
        got = (r.get("result") or {}).get("items", [])
        for it in got:
            x, y = float(it["point"]["x"]), float(it["point"]["y"])
            if a <= x <= c and b <= y <= d and "육교" in it["title"] and "기간시설" in it.get("category", "") and "버스" not in it["title"]:
                items[it["id"]] = {"name": it["title"], "lon": x, "lat": y}
        if len(got) < 100: break
out = []
for v in items.values():                                   # 20m 안 중복 합치기
    if not any(math.hypot((v["lon"] - o["lon"]) * 88900, (v["lat"] - o["lat"]) * 111300) < 20 for o in out): out.append(v)
save_json(ROOT / "data/raw/bridges.json", out)
print("육교", len(out), [o["name"] for o in out])
