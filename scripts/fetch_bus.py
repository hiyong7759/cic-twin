"""버스 정류소·노선 수집 → data/raw/bus.json  (docs/data-sources.md A3 · 실시간·영업 정보 설계 2·4단계)
왜: 지도에 정류소를 항상 보여 주고(기준 정보), 정류소를 누르면 지나는 노선과 도착 예정(실시간)을, "버스" 칩을 켜면 달리는 버스 위치를 보여 주기 위한 바탕 자료다.
받는 것: 국토교통부 TAGO 정류소(좌표 근접)·정류소 경유 노선·노선 정보(첫차·막차·배차간격). 음성군(33370)·진천군(33350) 정류소가 섞여 있다.
키는 .env 의 DATA_GO_KR_KEY. 호출 수는 약 1,200회(격자 812 + 정류소별 경유 노선·노선 정보 약 370, 2026-11-19 계산. 하루 한도 10,000).
"""
import json, math, sys, time

import requests

import common

KEY = common.data_go_key()
BASE = "https://apis.data.go.kr/1613000/"
STEP_LA, STEP_LO = 0.0036, 0.0045     # 약 400m 간격 격자: 좌표 근접 조회가 중심 약 350~500m 안만 주므로(2026-11-18 측정) 겹치게 훑는다
CITIES = ("33370", "33350")           # 음성군, 진천군 (TAGO 도시코드, 2026-11-18 조회)


def get(svc, op, **p):
    """TAGO 한 번 호출. 일시 오류는 몇 번 다시 시도하고, 값이 없으면 빈 목록."""
    for a in range(4):
        try:
            r = requests.get(BASE + svc + "/" + op, params=dict(p, serviceKey=KEY, _type="json", numOfRows=p.get("numOfRows", 100), pageNo=1), timeout=40).json()
            body = r["response"]["body"]
            it = body.get("items") if isinstance(body, dict) else None
            it = it.get("item") if isinstance(it, dict) else None
            return it if isinstance(it, list) else ([it] if it else [])
        except Exception:
            if a == 3:
                raise
            time.sleep(1 + a)


lo0, la0, lo1, la1 = common.LIFE_BOX
stops = {}
la = la0
while la <= la1 + STEP_LA:
    lo = lo0
    while lo <= lo1 + STEP_LO:
        for s in get("BusSttnInfoInqireService", "getCrdntPrxmtSttnList", gpsLati=round(la, 5), gpsLong=round(lo, 5)):
            if lo0 <= float(s["gpslong"]) <= lo1 and la0 <= float(s["gpslati"]) <= la1:
                stops[s["nodeid"]] = {"id": s["nodeid"], "cc": str(s["citycode"]), "nm": s["nodenm"], "lng": float(s["gpslong"]), "lat": float(s["gpslati"])}
        lo += STEP_LO
    la += STEP_LA
print("정류소", len(stops))

routes = {}      # routeid → 노선 정보. 경유 노선 조회로 노선 id 를 얻고, 도시별 노선 목록에서 첫차·막차·간격을 붙인다
for s in stops.values():
    s["rt"] = []
    for r in get("BusSttnInfoInqireService", "getSttnThrghRouteList", cityCode=s["cc"], nodeid=s["id"]):
        s["rt"].append(r["routeid"])
        routes.setdefault(r["routeid"], {"id": r["routeid"], "cc": s["cc"], "no": r.get("routeno"), "tp": r.get("routetp")})
    s["rt"] = sorted(set(s["rt"]))
for cc in CITIES:
    for r in get("BusRouteInfoInqireService", "getRouteNoList", cityCode=cc, numOfRows=500):
        if r["routeid"] in routes:
            routes[r["routeid"]].update(cc=cc, start=r.get("startnodenm"), end=r.get("endnodenm"), first=str(r.get("startvehicletime") or "").zfill(4), last=str(r.get("endvehicletime") or "").zfill(4))
for rid, r in list(routes.items()):
    for i in get("BusRouteInfoInqireService", "getRouteInfoIem", cityCode=r["cc"], routeId=rid):
        r["iv"] = i.get("intervaltime")        # 배차간격(분)
        r.setdefault("first", str(i.get("startvehicletime") or "").zfill(4)); r.setdefault("last", str(i.get("endvehicletime") or "").zfill(4))
print("노선", len(routes))
common.save_json(common.ROOT / "data/raw/bus.json", {"about": "TAGO 정류소·경유 노선·노선 정보 (scripts/fetch_bus.py)", "stops": list(stops.values()), "routes": list(routes.values())})
