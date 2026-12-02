"""건축HUB 건축인허가 기본개요 수집 → data/raw/permit.json {"시군구+법정동+대지구분+본번+부번": [허가...]}
왜: 건물 정보창 '건물 이력' 칸에 허가일·착공일·사용승인일을 보여 주기 위해 (docs/data-plan.md 3장 우선순위 2).
호출: apis.data.go.kr/1613000/ArchPmsHubService/getApBasisOulnInfo, 법정동(시군구+법정동코드) 단위로 전부 받는다.
대상 법정동은 지적도(parcels.geojson)에서 덕산읍·맹동면에 속한 PNU 앞 10자리. 호출 수는 법정동 수×쪽 수(수십~수백 건)라 하루 한도에 안 걸린다.
응답의 crtnDay 는 자료 생성일이라 확인일로 쓰지 않고 '생성일'로만 표시한다."""
import json, time, requests
from common import *
key = data_go_key()
URL = "https://apis.data.go.kr/1613000/ArchPmsHubService/getApBasisOulnInfo"
KEEP = ["platPlc", "bldNm", "archGbCdNm", "mainPurpsCdNm", "totArea", "archPmsDay", "stcnsSchedDay", "realStcnsDay", "useAprDay", "crtnDay", "mgmPmsrgstPk"]
codes = sorted({(f["properties"]["pnu"][:5], f["properties"]["pnu"][5:10]) for f in json.load(open(ROOT / "data/raw/parcels.geojson"))["features"]
                if (f["properties"].get("emd_nm") or "") in ("덕산읍", "맹동면") and len(f["properties"].get("pnu") or "") == 19})
print("법정동", len(codes))
out, calls = {}, 0
for sg, bd in codes:
    no, got = 1, 0
    while True:
        for attempt in range(5):
            try:
                b = requests.get(URL, params={"serviceKey": key, "sigunguCd": sg, "bjdongCd": bd, "numOfRows": 100, "pageNo": no, "_type": "json"}, timeout=90).json()["response"]["body"]; break
            except Exception:
                if attempt == 4: raise
                time.sleep(3 * (attempt + 1))
        calls += 1
        it = (b.get("items") or {}).get("item") if isinstance(b.get("items"), dict) else None
        it = it if isinstance(it, list) else ([it] if it else [])
        for r in it:
            if not r.get("bun"): continue                    # 지번이 없는 행(응답이 비어 있는 허가)은 건물에 못 붙이므로 뺀다
            k = f'{r["sigunguCd"]}{r["bjdongCd"]}{"2" if r.get("platGbCd") == "1" else "1"}{r.get("bun")}{r.get("ji")}'      # PNU 형식(대지구분: 일반 1, 산 2)
            out.setdefault(k, []).append({c: (r.get(c) if not isinstance(r.get(c), str) else r.get(c).strip()) or None for c in KEEP})
        got += len(it)
        if got >= int(b.get("totalCount") or 0) or not it: break
        no += 1
    print(sg, bd, "누적", sum(len(v) for v in out.values()))
save_json(ROOT / "data/raw/permit.json", out)
print("필지", len(out), "허가", sum(len(v) for v in out.values()), "호출", calls)
