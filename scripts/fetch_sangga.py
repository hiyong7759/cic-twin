"""상가(상권)정보 수집 → data/raw/sangga.json
왜: 층별 안내판의 업장 층·호가 대부분 '층 미확인'이다. 소상공인시장진흥공단 상가(상권)정보(공공데이터포털)에
층(flrNo)·호(hoNo)·건물관리번호·좌표가 있어, 업장을 건물의 몇 층에 놓을지 이 데이터로 정한다.
기준월(stdrYm)은 데이터 전체의 기준일이라 같이 저장해 화면에 '확인일'로 보여 준다."""
import json, requests
from common import *
URL = "https://apis.data.go.kr/B553077/api/open/sdsc2/storeListInRectangle"
KEEP = ["bizesId", "bizesNm", "brchNm", "indsLclsNm", "indsMclsNm", "indsSclsNm", "rdnmAdr", "lnoAdr", "bldMngNo", "bldNm", "flrNo", "hoNo", "lnoCd", "lon", "lat"]
key = data_go_key()
items, std, seen = [], None, set()
for lo0, la0, lo1, la1 in cells(3.0):                  # 칸마다 받고 상가 id 로 합친다 (칸 경계에 걸친 중복 제거)
    page = 1
    while True:
        r = requests.get(URL, params={"serviceKey": key, "minx": lo0, "miny": la0, "maxx": lo1, "maxy": la1,
                                       "numOfRows": 1000, "pageNo": page, "type": "json"}, timeout=60)
        r.raise_for_status()
        j = r.json(); std = std or j["header"].get("stdrYm")
        if j["header"].get("resultCode") == "03": break                  # NODATA: 이 칸에는 상가가 없음
        if j["header"].get("resultCode") != "00": raise SystemExit(f"상가정보 오류: {j['header']}")
        got = j["body"]["items"]
        items += [{k: it.get(k) for k in KEEP} for it in got if it.get("bizesId") not in seen]; seen |= {it.get("bizesId") for it in got}
        if page * 1000 >= j["body"]["totalCount"] or not got: break
        page += 1
save_json(ROOT / "data/raw/sangga.json", {"stdrYm": std, "items": items})
print("상가정보", len(items), "기준월", std, "층 있음", sum(1 for i in items if (i["flrNo"] or "").strip()))
