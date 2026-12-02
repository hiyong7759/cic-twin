"""V-World 장소 검색으로 영역 내 주요 시설(POI) 수집 → data/raw/pois.json"""
import json, requests
from common import *

key = load_env()["VWORLD_KEY"]
TERMS = ["공사", "진흥원", "연구원", "연수원", "정보원", "평가원", "개발원", "소비자원", "표준원", "인재개발원",
         "학교", "유치원", "공원", "도서관", "병원", "우체국", "파출소", "소방", "행정복지센터", "출장소",
         "체육", "센터", "아파트", "광장", "호수", "마트", "교회", "주민센터", "보건"]
pois = {}
for t in TERMS:
  for (LO0, LA0, LO1, LA1) in cells(3.0):                 # 한 번에 3쪽(300건)까지만 받을 수 있어 칸으로 나눠 받는다
    for page in range(1, 4):
        r = requests.get("https://api.vworld.kr/req/search", params={
            "key": key, "domain": "localhost", "service": "search", "request": "search", "version": "2.0",
            "crs": "EPSG:4326", "type": "place", "query": t, "size": 100, "page": page,
            "bbox": f"{LO0},{LA0},{LO1},{LA1}"}, timeout=60).json()["response"]
        if r.get("status") == "ERROR": raise SystemExit(f"장소검색 오류(한도·키 등): {r.get('error')}")   # 오류를 '결과 없음'으로 넘기면 빈 파일이 정상처럼 저장된다
        items = (r.get("result") or {}).get("items", [])
        for it in items:
            x, y = float(it["point"]["x"]), float(it["point"]["y"])
            if LO0 <= x <= LO1 and LA0 <= y <= LA1:
                pois[it["id"]] = {"name": it["title"], "cat": it.get("category", ""), "lon": x, "lat": y}
        if len(items) < 100: break
    else: print(f"경고: '{t}' 한 칸에서 300건 한도를 채움 — 더 있을 수 있어 칸을 줄여야 함 {LO0:.3f},{LA0:.3f}")
save_json(ROOT / "data/raw/pois.json", list(pois.values()))
import collections
print("POI", len(pois)); print(collections.Counter(p["cat"] for p in pois.values()).most_common(25))
print([p["name"] for p in pois.values() if any(k in p["name"] for k in ["공사", "원", "청"])][:60])
