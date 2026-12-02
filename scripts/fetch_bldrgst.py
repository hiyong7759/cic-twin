"""건축물대장 표제부(동별 층수·높이·용도·사용승인일) 수집 — V-World 국가중점데이터 '건물용도정보'(getBuildingUse)
→ data/cache/bldrgst.json {pnu: [표제부...]}. VWORLD_KEY 만 사용 (data.go.kr 키 불필요).
gisIdntfcNo 는 GIS건물통합정보의 ufid 와 같은 식별자라 merge_buildings.py 에서 동 단위로 바로 매칭된다."""
import json, time, requests
from concurrent.futures import ThreadPoolExecutor
from common import *

key = load_env()["VWORLD_KEY"]
URL = "https://api.vworld.kr/ned/data/getBuildingUse"
FIELDS = {"gisIdntfcNo": "gis", "buldNm": "name", "buldDongNm": "dong", "groundFloorCo": "floors", "undgrndFloorCo": "under",
          "buldHg": "height", "buldBildngAr": "arch", "buldTotar": "total", "mainPrposCodeNm": "main", "detailPrposCodeNm": "detail",
          "strctCodeNm": "strct", "useConfmDe": "approved", "buldMainAtachSeCode": "atch"}

# 대상 필지: 건물 출처(통합정보·도로명주소) + 이전 통합 결과의 PNU
pnus = set()
for n in ("bldginfo", "buildings", "buildings_merged"):
    p = ROOT / f"data/raw/{n}.geojson"
    if p.exists(): pnus |= {f["properties"].get("pnu") or "" for f in json.load(open(p))["features"]}
pnus = sorted(p for p in pnus if len(p) == 19)
cache_p = ROOT / "data/cache/bldrgst.json"
cache_p.parent.mkdir(parents=True, exist_ok=True)
cache = json.load(open(cache_p)) if cache_p.exists() else {}
todo = [p for p in pnus if p not in cache]
print("필지", len(pnus), "캐시", len(cache), "수집", len(todo))

def fetch(pnu):
    items, page = [], 1
    while True:
        for attempt in range(4):
            try:
                r = requests.get(URL, params={"key": key, "domain": "localhost", "pnu": pnu, "format": "json", "numOfRows": 100, "pageNo": page}, timeout=60)
                js = r.json()
                if "buildingUses" in js: body = js["buildingUses"]; break
                if js["response"].get("totalCount") == "0": return pnu, items   # 대장 없는 필지
                raise ValueError
            except Exception:
                if attempt == 3:
                    try: msg = r.json().get("response", {}).get("resultMsg", "")
                    except Exception: msg = ""
                    raise RuntimeError(f"{pnu} 응답 오류 {msg}")
                time.sleep(1 + attempt)
        fs = body.get("field") or []
        items += [{v: it.get(k) or "" for k, v in FIELDS.items()} for it in fs]
        if page * 100 >= int(body.get("totalCount") or 0): return pnu, items
        page += 1

with ThreadPoolExecutor(4) as ex:
    for n, (pnu, items) in enumerate(ex.map(fetch, todo)):
        cache[pnu] = items
        if n % 100 == 0:
            save_json(cache_p, cache); print(n, "/", len(todo))
save_json(cache_p, cache)
print("완료", len(cache), "필지, 표제부", sum(len(v) for v in cache.values()))

# ---- 공동주택 동·층·호 (V-World '공동주택가격속성' getApartHousingPriceAttr, 가격은 저장하지 않음) ----
# → data/cache/aptunits.json {pnu: [[단지명, 동, 층, 호, 전용면적], ...]}
YEAR = str(time.localtime().tm_year)
units_p = ROOT / "data/cache/aptunits.json"
units = json.load(open(units_p)) if units_p.exists() else {}
todo = [p for p in pnus if p not in units]
print("공동주택 수집", len(todo))

def fetch_units(pnu):
    rows, page, yr = {}, 1, YEAR
    while True:
        js = requests.get("https://api.vworld.kr/ned/data/getApartHousingPriceAttr", params={
            "key": key, "domain": "localhost", "pnu": pnu, "stdrYear": yr, "format": "json", "numOfRows": 1000, "pageNo": page}, timeout=90).json()
        body = js.get("apartHousingPrices")
        if body is None:
            if js.get("response", {}).get("totalCount") != "0": raise RuntimeError(f"{pnu} 응답 오류 {js.get('response', {}).get('resultMsg', '')}")
            if page == 1 and yr == YEAR: yr = str(int(YEAR) - 1); continue      # 올해 공시 전이면 작년
            return pnu, list(rows.values())
        for it in body.get("field") or []:
            rows[(it["dongNm"], it["hoNm"])] = [it["aphusNm"], it["dongNm"], it["floorNm"], it["hoNm"], float(it.get("prvuseAr") or 0)]
        if page * 1000 >= int(body.get("totalCount") or 0): return pnu, list(rows.values())
        page += 1

with ThreadPoolExecutor(4) as ex:
    for n, (pnu, rows) in enumerate(ex.map(fetch_units, todo)):
        units[pnu] = rows
        if n % 200 == 0:
            save_json(units_p, units); print(n, "/", len(todo))
save_json(units_p, units)
print("공동주택", sum(1 for v in units.values() if v), "필지, 세대", sum(len(v) for v in units.values()))
