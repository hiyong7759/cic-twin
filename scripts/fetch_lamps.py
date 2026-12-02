"""보안등 수집 → data/raw/lamps.json (docs/data-plan.md W5, 우선순위 7)
왜: 밤 화면의 가로등 불빛을 '실제 보안등 위치'에 켠다(지금까지는 보도를 따라 일정 간격으로 가상 배치). 키는 .env 의 DATA_GO_KR_KEY.
무엇: 표준데이터 전국보안등정보(tn_pubr_public_scrty_lmp_api). 전국 186만 건이라 관리기관(institutionNm)으로 진천군·음성군만 받고, 시내 구역 상자 안만 남긴다."""
import json, requests
from shapely.geometry import shape
from common import *
key = data_go_key()
x0, y0, x1, y1 = shape(json.load(open(ROOT / "data/raw/zones_city.geojson"))["features"][0]["geometry"]).bounds
def fl(v):
    try: return float(v)
    except (TypeError, ValueError): return None
rows, total, ref = [], 0, ""
for inst in ("충청북도 진천군", "충청북도 음성군청"):   # 음성군은 관리기관 이름이 "…음성군청"
    no = 1
    while True:
        for a in range(4):
            try:
                b = requests.get("http://api.data.go.kr/openapi/tn_pubr_public_scrty_lmp_api", params={"serviceKey": key, "type": "json", "pageNo": no, "numOfRows": 1000, "institutionNm": inst}, timeout=90).json()["body"]; break
            except Exception:
                if a == 3: raise
        it = (b.get("items") or {}).get("item") or []
        total += len(it)
        for r in it:
            lo, la = fl(r.get("longitude")), fl(r.get("latitude"))
            ref = max(ref, r.get("referenceDate") or "")
            if lo is not None and la is not None and x0 - 0.002 <= lo <= x1 + 0.002 and y0 - 0.002 <= la <= y1 + 0.002:
                rows.append({"lo": lo, "la": la, "yr": r.get("installationYear") or None, "n": int(r.get("installationCo") or 1)})
        if no * 1000 >= int(b["totalCount"]): break
        no += 1
save_json(ROOT / "data/raw/lamps.json", {"source": "표준데이터 전국보안등정보", "ref": ref, "total": total, "rows": rows})
print("보안등 받음", total, "→ 시내 상자 안", len(rows), "기준일", ref)
