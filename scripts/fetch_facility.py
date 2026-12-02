"""시설 8종 수집 → data/raw/facility.json {종류: {label, source, rows}}  (docs/data-plan.md 8장)
왜: 건물 정보창 '시설' 줄(충전소·AED·학교·도서관)과, 건물에 안 붙는 시설(단속카메라·공원 등)의 지도 핀에 쓴다. 키는 .env 의 DATA_GO_KR_KEY.
범위: 시내 구역 상자 안만 남긴다(진천군·음성군 전체를 받은 뒤 좌표로 거름). 행은 응답 그대로(빈 칸만 뺌)라 화면에 쓸 칸은 build_scene 이 고른다."""
import json, requests, time
from concurrent.futures import ThreadPoolExecutor
from shapely.geometry import shape
from common import *
key = data_go_key()
x0, y0, x1, y1 = shape(json.load(open(ROOT / "data/raw/zones_city.geojson"))["features"][0]["geometry"]).bounds
inbox = lambda lo, la: lo is not None and la is not None and x0 - 0.002 <= lo <= x1 + 0.002 and y0 - 0.002 <= la <= y1 + 0.002
def fl(v):
    try: return float(v)
    except (TypeError, ValueError): return None
def clean(r): return {k: v for k, v in r.items() if v not in ("", None)}

def std(u, extra):                      # 표준데이터(api.data.go.kr/openapi/…): 쪽마다 100건
    rows, no = [], 1
    while True:
        for a in range(4):
            try:
                b = requests.get(f"http://api.data.go.kr/openapi/{u}", params={"serviceKey": key, "type": "json", "pageNo": no, "numOfRows": 100, **extra}, timeout=60).json()["body"]; break
            except Exception:
                if a == 3: raise
        it = b["items"] if isinstance(b["items"], list) else (b["items"] or {}).get("item") or []
        rows += it
        if not it or len(rows) >= int(b["totalCount"]): return rows
        no += 1

out = {}
out["school"] = {"label": "학교", "source": "표준데이터 전국초중등학교위치표준데이터", "rows": [clean(r) for r in std("tn_pubr_public_elesch_mskul_lc_api", {"cddcNm": "충청북도교육청"}) if inbox(fl(r.get("longitude")), fl(r.get("latitude")))]}
rows = []
for sg in ("진천군", "음성군"): rows += std("tn_pubr_public_lbrry_api", {"ctprvnNm": "충청북도", "signguNm": sg})
out["library"] = {"label": "도서관", "source": "표준데이터 전국도서관표준데이터", "rows": [clean(r) for r in rows if inbox(fl(r.get("longitude")), fl(r.get("latitude")))]}
rows = []
for sg in ("진천군", "음성군"): rows += std("tn_pubr_public_unmanned_traffic_camera_api", {"ctprvnNm": "충청북도", "signguNm": sg})
out["camera"] = {"label": "단속카메라", "source": "표준데이터 전국무인교통단속카메라표준데이터", "rows": [clean(r) for r in rows if inbox(fl(r.get("longitude")), fl(r.get("latitude")))]}
def park_page(n):                       # 공원은 쪽이 많아 초당 요청 제한(429)에 걸리기 쉽다 → 오류 응답이면 기다렸다 다시 받는다
    for a in range(6):
        j = requests.get("http://api.data.go.kr/openapi/tn_pubr_public_cty_park_info_api", params={"serviceKey": key, "type": "json", "pageNo": n, "numOfRows": 100}, timeout=60).json()
        if "body" in j: return j["body"]
        time.sleep(2 * (a + 1))
    raise SystemExit("공원 정보 오류(초당 요청 제한 등)가 계속됨")
b = park_page(1)
pages = (int(b["totalCount"]) + 99) // 100
def pk(n):
    r = park_page(n)["items"]
    return r if isinstance(r, list) else (r or {}).get("item") or []
with ThreadPoolExecutor(3) as ex: allp = [r for rs in ex.map(pk, range(1, pages + 1)) for r in rs]
out["park"] = {"label": "공원", "source": "표준데이터 전국도시공원정보표준데이터", "rows": [clean(r) for r in allp if inbox(fl(r.get("longitude")), fl(r.get("latitude")))]}

st = {}                                 # 충전소: 충전기 한 대가 한 행이라 충전소(statId)로 묶는다
for zs in ("43750", "43770"):
    no = 1
    while True:
        r = requests.get("http://apis.data.go.kr/B552584/EvCharger/getChargerInfo", params={"serviceKey": key, "pageNo": no, "numOfRows": 1000, "zcode": "43", "zscode": zs, "dataType": "JSON"}, timeout=90).json()
        if "items" not in r: raise SystemExit(f"충전소 정보 오류(한도·키 등): {r.get('resultCode')} {r.get('resultMsg')}")   # 오류 응답을 빈 목록으로 넘기지 않는다
        it = (r.get("items") or {}).get("item") or []
        for c in it:
            if inbox(fl(c.get("lng")), fl(c.get("lat"))): st.setdefault(c["statId"], []).append(clean(c))
        if len(it) < 1000: break
        no += 1
out["ev"] = {"label": "충전소", "source": "한국환경공단 전기차 충전소 정보", "rows": [{"statId": k, "chargers": v} for k, v in st.items()]}

aed = []
for sg in ("진천군", "음성군"):
    no = 1
    while True:
        r = requests.get("http://apis.data.go.kr/B552657/AEDInfoInqireService/getEgytAedManageInfoInqire", params={"serviceKey": key, "pageNo": no, "numOfRows": 100, "Q0": "충청북도", "Q1": sg, "_type": "json"}, timeout=60).json()["response"]["body"]
        it = (b := r.get("items") or {}).get("item") if isinstance(r.get("items"), dict) else None
        it = it if isinstance(it, list) else ([it] if it else [])
        aed += [clean(a) for a in it if inbox(fl(a.get("wgs84Lon")), fl(a.get("wgs84Lat")))]
        if len(it) < 100: break
        no += 1
out["aed"] = {"label": "AED", "source": "국립중앙의료원 자동심장충격기 정보", "rows": aed}

# 민방위 대피시설: 행안부 지방행정 인허가 계열(apis.data.go.kr/1741000/civil_defense_shelter_info/info). 주소 앞부분 조건으로 두 읍면만 받고, 사용 중인 것만 남긴다(2026-11-26 영역 19곳 중 사용중 18).
shelters = []
for region in ("충청북도 진천군 덕산읍", "충청북도 음성군 맹동면"):
    no = 1
    while True:
        b = requests.get("https://apis.data.go.kr/1741000/civil_defense_shelter_info/info", params={"serviceKey": key, "pageNo": no, "numOfRows": 500, "returnType": "json", "type": "json", "cond[LCTN_WHOL_ADDR::LIKE]": region}, timeout=90).json()["response"]["body"]
        it = (b.get("items") or {}).get("item") if isinstance(b.get("items"), dict) else None
        it = it if isinstance(it, list) else ([it] if it else [])
        shelters += [clean(r) for r in it if r.get("OPER_STTS") == "사용중" and inbox(fl(r.get("LOT_EPST4326")), fl(r.get("LAT_EPSG4326")))]
        if not it or len(it) < 500: break
        no += 1

# 공공 체육시설: 국민체육진흥공단 전국체육시설 정보(apis.data.go.kr/B551014/SRVC_API_SFMS_FACI/TODZ_API_SFMS_FACI, resultType=json). 충북 전체(약 6,300건)를 받아 좌표로 거르고
# 공공이면서 정상 운영인 것만 남긴다. 신고 체육시설업(골프·당구장·체력단련장·태권도 등)은 행안부 업종별 인허가 업장과 겹쳐서 뺀다(2026-11-26 영역 81곳 중 공공 12곳).
sports, no = [], 1
while True:
    b = requests.get("https://apis.data.go.kr/B551014/SRVC_API_SFMS_FACI/TODZ_API_SFMS_FACI", params={"serviceKey": key, "pageNo": no, "numOfRows": 1000, "resultType": "json", "cp_nm": "충청북도"}, timeout=90).json()["response"]["body"]
    it = (b.get("items") or {}).get("item") if isinstance(b.get("items"), dict) else None
    it = it if isinstance(it, list) else ([it] if it else [])
    sports += [clean(r) for r in it if r.get("faci_gb_nm") == "공공" and r.get("faci_stat_nm") == "정상운영" and inbox(fl(r.get("faci_lot")), fl(r.get("faci_lat")))]
    if not it or no * 1000 >= int(b["totalCount"]): break
    no += 1
out["sports"] = {"label": "체육시설", "source": "국민체육진흥공단 전국체육시설 정보(공공 체육시설)", "rows": sports}
out["shelter"] = {"label": "민방위 대피소", "source": "행정안전부 민방위대피시설 조회서비스", "rows": shelters}
save_json(ROOT / "data/raw/facility.json", out)
for k, v in out.items(): print(v["label"], len(v["rows"]), "행(상자 안)")
