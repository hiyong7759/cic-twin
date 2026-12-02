"""약국·병의원 영업시간 수집 → data/raw/hours.json  (docs/data-sources.md A3 · 실시간·영업 정보 설계 3단계)
왜: 건물 정보창에서 약국·병의원이 "지금 영업 중인지"를 영업시간표로 계산해 보여 주기 위한 바탕 자료다(실시간 확인이 아니라 시간표 계산).
받는 것: 국립중앙의료원 전국 약국 정보(ErmctInsttInfoInqireService/getParmacyListInfoInqire)·전국 병·의원 찾기(HsptlAsembySearchService/getHsptlMdcncListInfoInqire).
맹동면은 음성군, 덕산읍은 진천군 소속이라 두 군을 따로 받아 읍면 주소로 거른다. 키는 .env 의 DATA_GO_KR_KEY. 호출은 4번(하루 한도 1,000).
"""
import json, re, time

import requests

import common

KEY = common.data_go_key()
BASE = "https://apis.data.go.kr/B552657/"
SERVICES = (("pharm", "ErmctInsttInfoInqireService/getParmacyListInfoInqire"), ("clinic", "HsptlAsembySearchService/getHsptlMdcncListInfoInqire"))
AREAS = (("음성군", "맹동면"), ("진천군", "덕산읍"))        # (군, 우리 구역 읍면)


def items(path, sgg):
    """한 군의 목록(XML)을 항목 사전 목록으로. 일시적 오류는 다시 시도한다."""
    for a in range(4):
        r = requests.get(BASE + path, params={"serviceKey": KEY, "Q0": "충청북도", "Q1": sgg, "numOfRows": 500, "pageNo": 1}, timeout=60)
        if "<item>" in r.text or "<totalCount>0<" in r.text:
            return [dict(re.findall(r"<(\w+)>([^<]*)</\1>", m)) for m in re.findall(r"<item>(.*?)</item>", r.text, re.S)]
        time.sleep(2 + a)
    raise RuntimeError(f"{path} {sgg} 실패")


rows = []
for kind, path in SERVICES:
    for sgg, eup in AREAS:
        for i in items(path, sgg):
            if eup not in (i.get("dutyAddr") or ""):
                continue
            # 요일 번호: 1 월 … 7 일, 8 공휴일. 시작·종료가 모두 있어야 그날 시간으로 친다(없으면 빈 문자열 = 정보 없음)
            hr = [f"{i[f'dutyTime{d}s']}-{i[f'dutyTime{d}c']}" if i.get(f"dutyTime{d}s") and i.get(f"dutyTime{d}c") else "" for d in range(1, 9)]
            rows.append({"k": kind, "nm": i["dutyName"], "addr": i["dutyAddr"], "tel": i.get("dutyTel1"), "lng": float(i["wgs84Lon"]), "lat": float(i["wgs84Lat"]),
                         "hr": hr, "div": i.get("dutyDivNam")})
print({k: sum(1 for r in rows if r["k"] == k) for k, _ in SERVICES})
common.save_json(common.ROOT / "data/raw/hours.json", {"about": "약국·병의원 영업시간표(국립중앙의료원). hr 은 월~일·공휴일 8칸, 빈 칸은 정보 없음. 갱신일은 응답에 없다", "rows": rows})
