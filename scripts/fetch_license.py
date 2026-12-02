"""행정안전부 업종별 인허가 조회서비스 수집 → data/raw/license.json {서비스: {label, rows}}
왜: 상가정보(소진공)에는 업장별 확인일·폐업 여부가 없다. 이 자료는 행마다 영업 상태·인허가일·폐업일·갱신일(DAT_UPDT_PNT)이 있어
화면 업장 상세에 '영업 중 / 폐업'과 확인일을 보여 주고, 상가정보에 없는 업장도 채운다 (docs/data-plan.md 2-7).
호출: apis.data.go.kr/1741000/<서비스>/info, 주소 앞부분 조건(cond[LOTNO_ADDR::LIKE])으로 읍면만 받는다. 키는 .env 의 DATA_GO_KR_KEY.
호출 수는 서비스×지역×쪽 수 정도(수백 건)라 하루 한도(10,000건)에 걸리지 않는다."""
import json, time, requests
from common import *
key = data_go_key()
BASE = "https://apis.data.go.kr/1741000/"
REGIONS = ["충청북도 진천군 덕산읍", "충청북도 음성군 맹동면"]       # 생활권 두 읍면 (시내 거름은 build_scene 이 건물에 붙이며 한다)
SERVICES = {  # 서비스 이름: 화면에 쓰는 업종 이름. 아직 서비스 이름을 못 찾은 업종은 docs/data-sources.md 에 적어 둔다
    "general_restaurants": "일반음식점", "rest_cafes": "휴게음식점", "bakeries": "제과점", "entertainment_bars": "유흥주점", "contract_catering": "위탁급식",
    "clinics": "의원", "hospitals": "병원", "pharmacies": "약국", "optical_shops": "안경업",
    "beauty_salons": "미용업", "barber_shops": "이용업", "laundries": "세탁업", "public_baths": "목욕장업",
    "fitness_centers": "체력단련장", "golf_practice_ranges": "골프연습장", "swimming_pools": "수영장", "billiard_halls": "당구장", "karaoke_rooms": "노래연습장", "movie_theaters": "영화상영관",
    "lodgings": "숙박업", "animal_hospitals": "동물병원", "animal_sales": "동물판매", "tobacco_retailers": "담배소매업", "building_sanitation": "건물위생관리",
    # 2026-11-26 서비스 이름을 찾은 업종(docs/interior-info-survey.md 3장). 동물미용(pet_grooming)·쓰레기종량제봉투판매는 주소가 가려졌거나 지번뿐이라 건물에 붙지 않아 뺀다
    "singing_bars": "단란주점", "pc_bangs": "PC방", "martial_arts_dojo": "체육도장", "over_the_counter_medicine_stores": "안전상비의약품",
    "instant_food_processors": "즉석판매제조가공", "other_food_retailers": "식품판매(기타)",
}
KEEP = ["BPLC_NM", "DTL_SALS_STTS_NM", "SALS_STTS_NM", "LCPMT_YMD", "CLSBIZ_YMD", "ROAD_NM_ADDR", "LOTNO_ADDR", "CRD_INFO_X", "CRD_INFO_Y", "TELNO", "DAT_UPDT_PNT", "MNG_NO"]

def page(svc, region, no):
    for attempt in range(5):
        try:
            r = requests.get(BASE + svc + "/info", params={"serviceKey": key, "pageNo": no, "numOfRows": 500, "returnType": "json", "type": "json",
                             "cond[LOTNO_ADDR::LIKE]": region}, timeout=90)
            return r.json()["response"]["body"]
        except Exception:
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"{svc} {region} {no}쪽 실패")

out, calls = {}, 0
for svc, label in SERVICES.items():
    rows, bad = [], None
    for region in REGIONS:
        no, got = 1, 0                                       # 서버가 한 쪽에 최대 200건만 줘서 numOfRows 로 판단하지 않고 받은 수로 센다
        try:
            while True:
                b = page(svc, region, no); calls += 1
                it = (b.get("items") or {}).get("item") if isinstance(b.get("items"), dict) else None
                it = it if isinstance(it, list) else ([it] if it else [])
                rows += [{k: r.get(k) for k in KEEP} for r in it]
                got += len(it)
                if got >= int(b.get("totalCount") or 0) or not it: break
                no += 1
        except Exception as e:
            bad = str(e)
    out[svc] = {"label": label, "rows": rows, "error": bad}
    print(f"{label:8s} {len(rows):4d}행", ("영업중 " + str(sum(1 for r in rows if r['DTL_SALS_STTS_NM'] in ('영업중', '영업', '정상영업', '영업/정상', '영업개시')))), ("실패: " + bad if bad else ""))
save_json(ROOT / "data/raw/license.json", out)
print("호출", calls)
