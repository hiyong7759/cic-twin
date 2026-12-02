"""실시간 정보 중계: 충전소 상태(/api/live)와 버스 도착·위치(/api/bus/arrival, /api/bus/pos). 서버 serve.py 가 쓴다.
왜: 건물 정보창·지도 핀에서 "충전기 몇 대 중 몇 대가 쓸 수 있나", 정류소에서 "다음 버스가 몇 분 뒤인가", 지도에서 "버스가 지금 어디 있나"를 지금 값으로 보여 주기 위해서다.
브라우저는 API 키를 쓰지 않으므로 이 서버가 한국환경공단·국토교통부(TAGO) 값을 대신 받아 내준다.
충전소: 처음과 한 시간마다 전체 상태(getChargerInfo)를 깔고, 3분마다 최근 변한 것(getChargerStatus)만 덮어쓴다.
버스: 정류소 도착은 그 정류소를 눌렀을 때만(30초 보관), 버스 위치는 "버스" 칩을 켠 동안만 달리는 시간대 노선만 2분 간격으로 받는다.
모두 화면을 여는 사람이 있을 때만 호출되고(요청이 올 때 시간이 지났으면 새로 받음), 종류별 하루 호출 상한을 둔다.
"""
import datetime, json, pathlib, sys, threading, time
from concurrent.futures import ThreadPoolExecutor

import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

KST = datetime.timezone(datetime.timedelta(hours=9))
INFO = "https://apis.data.go.kr/B552584/EvCharger/getChargerInfo"
STAT = "https://apis.data.go.kr/B552584/EvCharger/getChargerStatus"
ZSCODES = ("43750", "43770")        # 진천군·음성군 (scripts/fetch_facility.py 와 같은 범위)
POLL_S = 180                         # 3분: 하루 480회로 한도 안에 든다. 2026-11-18 측정: 1분 사이 충전기 580대 중 160대 상태 시각이 바뀜
PERIOD = 5                           # 최근 몇 분 안에 변한 것을 받을지. 3분 간격보다 길어야 사이에 변한 것을 놓치지 않는다(문서 기본 5, 범위 1~10)
REBASE_S = 3600                      # 한 시간마다 전체를 다시 받아 놓친 변화를 바로잡음 (근거 없음: 설계 판단)
RETRY_S = 30                         # 실패 뒤 다시 시도하기까지 쉬는 시간 (근거 없음: 설계 판단)
DAY_CAP = 900                        # 충전기 하루 호출 상한. 응답 헤더 X-RateLimit-Limit 1000(2026-11-18)의 90%
BUS_CAP = 6000                       # 버스 하루 호출 상한. TAGO 한도 10,000(2026-11-18 응답 헤더)에서 한참 여유를 둠 (근거 없음: 설계 판단)
CODE = {"2": "free", "3": "use", "4": "off", "5": "off", "1": "unk", "9": "unk"}   # 환경공단 코드: 2 대기 3 충전중 4 운영중지 5 점검중 1 통신이상 9 상태미확인

_lock = threading.Lock()
_S = {"at": 0.0, "base_at": 0.0, "ch": {}, "data": None}
_clk = threading.Lock()
_gap_lock, _next_at = threading.Lock(), [0.0]
_CALLS = {}                          # 종류별 하루 호출 수 {종류: [날짜, 수]}


def _tracked():
    """우리 시내 충전소의 (충전소ID, 충전기ID) 목록. 수집 때 만든 facility.json 에서 읽는다."""
    f = ROOT / "data/raw/facility.json"
    if not f.exists():
        return {}
    rows = json.load(open(f)).get("ev", {}).get("rows", [])
    return {(r["statId"], c["chgerId"]): r["statId"] for r in rows for c in r["chargers"]}


def _call(url, params, kind="ev", cap=DAY_CAP):
    """호출 수를 종류별로 세고(하루 상한), 인증키를 붙여 받는다. 충전기 API 는 items 가 바로 오고 TAGO 는 response.body 안에 온다. 키·주소는 로그에 남기지 않는다."""
    import common
    today = datetime.datetime.now(KST).strftime("%Y%m%d")
    with _clk:                                               # 동시 호출에서도 수가 어긋나지 않게
        c = _CALLS.setdefault(kind, [today, 0])
        if c[0] != today:
            c[:] = [today, 0]
        if c[1] >= cap:
            raise RuntimeError("하루 호출 상한")
        c[1] += 1
    if kind == "bus":                                        # 버스 위치 API 는 초당 10건을 넘으면 429 (2026-11-18 확인: X-RateLimit-Limit 10) — 호출 사이를 띄운다
        with _gap_lock:
            now = time.time(); wait = _next_at[0] - now; _next_at[0] = max(now, _next_at[0]) + BUS_GAP_S
        if wait > 0:
            time.sleep(wait)
    q = dict(params, serviceKey=common.data_go_key(), **({"dataType": "JSON"} if kind == "ev" else {"_type": "json"}))
    r = requests.get(url, params=q, timeout=30)
    if r.status_code == 429:                                 # 초당 한도에 걸렸으면 1초 쉬고 한 번만 다시
        time.sleep(1.1)
        r = requests.get(url, params=q, timeout=30)
    r.raise_for_status()
    j = r.json()
    j = j.get("response", {}).get("body", {}) if kind != "ev" else j
    it = j.get("items") if isinstance(j, dict) else None
    it = it.get("item") if isinstance(it, dict) else None
    return it if isinstance(it, list) else ([it] if it else [])


def _apply(items, track):
    for c in items:
        k = (c.get("statId"), c.get("chgerId"))
        if k in track:
            _S["ch"][k] = {"s": c.get("stat"), "u": c.get("statUpdDt"), "n": c.get("nowTsdt") or None}


def _baseline(track):
    """충전기 전체의 현재 상태를 받아 바탕으로 깐다."""
    got = {}
    for zs in ZSCODES:
        no = 1
        while True:
            it = _call(INFO, {"pageNo": no, "numOfRows": 1000, "zcode": "43", "zscode": zs})
            for c in it:
                if (c.get("statId"), c.get("chgerId")) in track:
                    got[(c["statId"], c["chgerId"])] = {"s": c.get("stat"), "u": c.get("statUpdDt"), "n": c.get("nowTsdt") or None}
            if len(it) < 1000:
                break
            no += 1
    _S["ch"] = got
    _S["base_at"] = time.time()


def _build(now, stale):
    st = {}
    for (sid, cid), v in _S["ch"].items():
        s = CODE.get(v["s"], "unk")
        e = st.setdefault(sid, {"chargers": [], "free": 0, "use": 0, "off": 0, "unk": 0})
        e["chargers"].append({"id": cid, "s": s, "since": v["n"] if s == "use" else None})
        e[s] += 1
    for e in st.values():
        e["total"] = len(e["chargers"])
        e["chargers"].sort(key=lambda c: c["id"])
    return {"ev": st, "age_s": 0, "stale": stale, "fetched": datetime.datetime.fromtimestamp(now, KST).strftime("%Y-%m-%d %H:%M")}


def ev_data():
    """화면이 부를 때마다 호출. 3분이 안 지났으면 기억해 둔 값을 그대로, 지났으면 새로 받는다. 실패하면 직전 값에 stale 표시."""
    with _lock:
        now = time.time()
        if _S["data"] and now - _S["at"] < POLL_S:
            return dict(_S["data"], age_s=int(now - _S["at"])), 200
        if now - _S.get("fail_at", 0) < RETRY_S:         # 방금 실패했으면 잠시 쉰다(요청이 몰려도 호출이 쌓이지 않게)
            return (dict(_S["data"], stale=True, age_s=int(now - _S["at"])), 200) if _S["data"] else ({"error": "no data"}, 503)
        try:
            track = _tracked()
            if not track:
                raise RuntimeError("충전소 목록 없음")
            if not _S["ch"] or now - _S["base_at"] > REBASE_S:
                _baseline(track)
            else:
                _apply(_call(STAT, {"pageNo": 1, "numOfRows": 9999, "zcode": "43", "period": PERIOD}), track)
            _S["at"] = now
            _S["data"] = _build(now, False)
            return dict(_S["data"], age_s=0), 200
        except Exception as e:                          # 종류만 적는다
            _S["fail_at"] = now
            print(f"[live] 충전기 실패: {type(e).__name__} {e if isinstance(e, RuntimeError) else ''}", file=sys.stderr)
            if _S["data"]:
                return dict(_S["data"], stale=True, age_s=int(now - _S["at"])), 200
            return {"error": "no data"}, 503


# ---------------- 버스 ----------------
TAGO = "https://apis.data.go.kr/1613000/"
ARR_S = 30                           # 정류소 도착 보관 시간: 같은 정류소를 여러 사람이 눌러도 호출이 쌓이지 않게 (설계 결정)
POS_S = 120                          # 버스 위치 갱신 주기: 설계 결정 2분
BUS_GAP_S = 0.15                     # 버스 호출 사이 간격(초): 초당 약 6~7건으로 초당 한도 10건 아래 (설계 판단, 근거: 위 429 확인)
POS_WORKERS = 4                      # 버스 위치를 동시에 부르는 수 (호출 사이 간격은 BUS_GAP_S 가 지킴)
RUN_BEFORE, RUN_AFTER = 20, 120      # 노선이 달리는 시간대 = 첫차 20분 전 ~ 막차 120분 뒤. 노선 한 번 운행이 길어야 약 2시간(근거 없음: 노선표에 운행 시간이 없음)
_BUS = {"meta": None, "arr": {}, "pos": None, "pos_at": 0.0}
_blk = threading.Lock()


def _bus_meta():
    """수집해 둔 정류소·노선(data/raw/bus.json). 이 목록에 없는 정류소는 받지 않는다(주소를 마음대로 넣어 호출을 쓰지 못하게)."""
    if _BUS["meta"] is None:
        f = ROOT / "data/raw/bus.json"
        j = json.load(open(f)) if f.exists() else {"stops": [], "routes": []}
        _BUS["meta"] = {"stops": {s["id"]: s for s in j["stops"]}, "routes": {r["id"]: r for r in j["routes"]}}
    return _BUS["meta"]


def bus_arrival(node):
    """정류소 하나의 도착 예정. 값은 도착까지 남은 초와 남은 정류장 수(버스가 5~10정류장 안으로 올 때만 있음)."""
    m = _bus_meta()
    s = m["stops"].get(node)
    if not s:
        return {"error": "unknown stop"}, 404
    with _blk:
        now = time.time()
        hit = _BUS["arr"].get(node)
        if hit and now - hit["at"] < ARR_S:
            return dict(hit["d"], age_s=int(now - hit["at"])), 200
        try:
            it = _call(TAGO + "ArvlInfoInqireService/getSttnAcctoArvlPrearngeInfoList", {"cityCode": s["cc"], "nodeId": node, "numOfRows": 30, "pageNo": 1}, "bus", BUS_CAP)
            d = {"node": node, "items": sorted(({"rid": i.get("routeid"), "no": i.get("routeno"), "sec": i.get("arrtime"), "cnt": i.get("arrprevstationcnt"), "tp": i.get("vehicletp")} for i in it), key=lambda x: x["sec"] or 1e9), "stale": False}
            _BUS["arr"][node] = {"at": now, "d": d}
            return dict(d, age_s=0), 200
        except Exception as e:
            print(f"[live] 버스 도착 실패: {type(e).__name__}", file=sys.stderr)
            return (dict(hit["d"], stale=True, age_s=int(now - hit["at"])), 200) if hit else ({"error": "no data"}, 503)


def _running(r, now):
    """노선이 지금 달릴 수 있는 시간대인가. 첫차·막차를 모르면 달린다고 본다."""
    try:
        f, l = int(r["first"][:2]) * 60 + int(r["first"][2:]), int(r["last"][:2]) * 60 + int(r["last"][2:])
    except (KeyError, ValueError, TypeError):
        return True
    n = now.hour * 60 + now.minute
    lo, hi = min(f, l) - RUN_BEFORE, max(f, l) + RUN_AFTER
    return lo <= n <= hi


def bus_positions():
    """지금 달리는 시간대 노선의 버스 위치(위도·경도·직전 정류소). 노선마다 한 번씩 부르므로 2분 보관한다."""
    m = _bus_meta()
    with _blk:
        now = time.time()
        if _BUS["pos"] is not None and now - _BUS["pos_at"] < POS_S:
            return dict(_BUS["pos"], age_s=int(now - _BUS["pos_at"])), 200
        kst = datetime.datetime.now(KST)
        buses, ok = [], 0
        try:
            run = [r for r in m["routes"].values() if _running(r, kst)]
            fetch = lambda r: (r, _call(TAGO + "BusLcInfoInqireService/getRouteAcctoBusLcList", {"cityCode": r["cc"], "routeId": r["id"], "numOfRows": 50, "pageNo": 1}, "bus", BUS_CAP))
            with ThreadPoolExecutor(POS_WORKERS) as ex:      # 노선마다 한 번씩 부르므로 동시에 불러 기다리는 시간을 줄인다(화면의 "불러오는 중"이 길어지지 않게)
                for r, got in ex.map(fetch, run):
                    for b in got:
                        buses.append({"rid": r["id"], "no": b.get("routenm"), "lat": b.get("gpslati"), "lng": b.get("gpslong"), "near": b.get("nodenm"), "node": b.get("nodeid"), "veh": b.get("vehicleno")})
                    ok += 1
            d = {"buses": buses, "routes": ok, "stale": False}
            _BUS.update(pos=d, pos_at=now)
            return dict(d, age_s=0), 200
        except Exception as e:                           # 도중에 한도·오류로 끊기면 직전 값에 stale 표시
            print(f"[live] 버스 위치 실패: {type(e).__name__}", file=sys.stderr)
            return (dict(_BUS["pos"], stale=True, age_s=int(now - _BUS["pos_at"])), 200) if _BUS["pos"] else ({"error": "no data"}, 503)
