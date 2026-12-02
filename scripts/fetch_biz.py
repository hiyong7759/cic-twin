"""업장 POI 수집 (V-World 장소검색, 업종 키워드) → data/raw/biz.json
층 정보는 상가정보 API 연동 전까지 상호 속 '2층/B1' 표기만 사용."""
import json, requests
from common import *
key = load_env()["VWORLD_KEY"]
TERMS = ["카페", "커피", "음식점", "식당", "치킨", "피자", "편의점", "약국", "의원", "병원", "치과", "한의원", "학원", "미용실", "헤어",
         "네일", "부동산", "공인중개사", "은행", "마트", "베이커리", "제과", "안경", "세탁", "헬스", "필라테스", "PC방", "노래", "꽃", "정육",
         "분식", "국밥", "고기", "횟집", "주점", "호프", "스터디카페", "키즈", "태권도", "피아노", "수학", "영어", "동물병원", "휴대폰",
         "사진관", "세무", "법무", "보험", "떡", "김밥", "중국집", "초밥", "족발", "빵", "아이스크림", "독서실", "요가", "골프"]
SKIP = ("도로시설", "진출입", "정류장", "아파트단지", "공원", "시설구역", "주거용", "교육부", "민방위")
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
            x, y = float(it["point"]["x"]), float(it["point"]["y"]); cat = it.get("category", "")
            if LO0 <= x <= LO1 and LA0 <= y <= LA1 and not any(s in cat for s in SKIP):
                pois[it["id"]] = {"name": it["title"], "cat": cat, "lon": x, "lat": y, "addr": it["address"].get("road") or ""}
        if len(items) < 100: break
    else: print(f"경고: '{t}' 한 칸에서 300건 한도를 채움 — 더 있을 수 있어 칸을 줄여야 함 {LO0:.3f},{LA0:.3f}")
save_json(ROOT / "data/raw/biz.json", list(pois.values()))
import collections
print("업장", len(pois)); print(collections.Counter(p["cat"].split(" > ")[0] for p in pois.values()).most_common(15))
