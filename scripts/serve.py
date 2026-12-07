"""웹뷰어 서버. web/ 만 공개하고, 모든 응답에 Cache-Control: no-cache 를 붙여
브라우저가 수정된 JS·데이터를 바로 받게 한다 (안 바뀌었으면 304).

왜 /api/env(날씨·대기질)·/api/live(충전소 상태, scripts/live.py): 날씨·대기질(환경 위젯)을 실시간으로 보여주되, 브라우저가 API 키를 쓰지 않게
이 서버가 .env 키로 기상청 초단기실황·에어코리아 덕산읍 측정소를 대신 불러 10분간 기억해 두고 돌려준다.
(docs/data-plan.md W6). 키는 응답에도 로그에도 나오지 않는다. 호출이 실패하면 직전 값을 그대로
쓰되 stale=true 로 알리고, 직전 값도 없으면 503 을 준다(위젯은 "실시간 정보 없음").
"""
import datetime, functools, http.server, json, os, pathlib, sys, threading, time
import urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import live            # 충전소 상태·버스 도착·위치 (/api/live, /api/bus/*)

KST = datetime.timezone(datetime.timedelta(hours=9))
TTL = 600          # 10분 (두 자료 모두 1시간마다 갱신)
NX, NY = 70, 113   # 기상청 격자: 영역 전체가 한 칸
STATION = "덕산읍"
SIDO = "충북"
KMA = "http://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst"
KMA_F = "http://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtFcst"   # 하늘상태(SKY)는 실황에 없어 초단기예보에서
AIR = "http://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty"
GRADE = {"1": "좋음", "2": "보통", "3": "나쁨", "4": "매우나쁨"}
SKY = {"1": "맑음", "3": "구름많음", "4": "흐림"}
PTY = {"0": "없음", "1": "비", "2": "비/눈", "3": "눈", "5": "빗방울", "6": "빗방울눈날림", "7": "눈날림"}

_lock = threading.Lock()
_cache = {"at": 0.0, "data": None}


def _key():
    import common
    return common.data_go_key()


def _get(url, params):
    params = dict(params, serviceKey=_key())
    with urllib.request.urlopen(url + "?" + urllib.parse.urlencode(params), timeout=15) as r:
        return json.loads(r.read().decode())


def _num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None   # 점검 중 등 "-" 값


def fetch_weather():
    now = datetime.datetime.now(KST)
    # 초단기실황은 매 정시 관측값이 약 40분 뒤에 올라온다
    t = now if now.minute >= 40 else now - datetime.timedelta(hours=1)
    j = _get(KMA, dict(pageNo=1, numOfRows=20, dataType="JSON",
                       base_date=t.strftime("%Y%m%d"), base_time=t.strftime("%H00"), nx=NX, ny=NY))
    items = j["response"]["body"]["items"]["item"]
    v = {i["category"]: i["obsrValue"] for i in items}
    return {"temp": _num(v.get("T1H")), "humidity": _num(v.get("REH")), "wind": _num(v.get("WSD")),
            "rain_mm": _num(v.get("RN1")), "precip": PTY.get(v.get("PTY"), "없음"),
            "observed": t.strftime("%Y-%m-%d %H:00"), "source": "기상청 초단기실황"}


def fetch_sky():
    """초단기예보 하늘상태(장면 날씨 연출용). 매시 30분 발표가 약 45분 뒤에 올라온다. 가장 가까운 예보 시각 값"""
    now = datetime.datetime.now(KST)
    t = now if now.minute >= 45 else now - datetime.timedelta(hours=1)
    j = _get(KMA_F, dict(pageNo=1, numOfRows=60, dataType="JSON",
                         base_date=t.strftime("%Y%m%d"), base_time=t.strftime("%H30"), nx=NX, ny=NY))
    s = sorted((i for i in j["response"]["body"]["items"]["item"] if i["category"] == "SKY"),
               key=lambda i: i["fcstDate"] + i["fcstTime"])
    return SKY.get(str(s[0]["fcstValue"])) if s else None


def fetch_air():
    j = _get(AIR, dict(returnType="json", numOfRows=100, pageNo=1, sidoName=SIDO, ver="1.0"))
    for i in j["response"]["body"]["items"]:
        if i.get("stationName") == STATION:
            return {"pm25": _num(i.get("pm25Value")), "pm10": _num(i.get("pm10Value")),
                    "grade": GRADE.get(i.get("khaiGrade")), "pm25_grade": GRADE.get(i.get("pm25Grade")),
                    "observed": i.get("dataTime"), "station": STATION + " 측정소", "source": "에어코리아"}
    raise LookupError("측정소 없음")


def env_data():
    """캐시가 신선하면 그대로, 아니면 새로 받는다. 두 자료는 따로 실패할 수 있어 각각 담는다."""
    with _lock:
        if _cache["data"] and time.time() - _cache["at"] < TTL:
            return _cache["data"], 200
        old = _cache["data"] or {}
        out, ok = {}, False
        for name, fn in (("weather", fetch_weather), ("air", fetch_air)):
            try:
                out[name] = fn()
                ok = True
            except Exception as e:   # 키·주소가 로그에 안 남게 종류만 적는다
                print(f"[env] {name} 실패: {type(e).__name__}", file=sys.stderr)
                if old.get(name):
                    out[name] = dict(old[name], stale=True)
        if out.get("weather") and not out["weather"].get("stale"):
            try:
                out["weather"]["sky"] = fetch_sky()
            except Exception as e:
                print(f"[env] sky 실패: {type(e).__name__}", file=sys.stderr)
                out["weather"]["sky"] = (old.get("weather") or {}).get("sky")
        if not out:
            return {"error": "no data"}, 503
        out["fetched"] = datetime.datetime.now(KST).strftime("%Y-%m-%d %H:%M")
        # 하나라도 새로 받았으면 10분 기억, 전부 실패면 곧 다시 시도하도록 시각을 갱신하지 않는다
        if ok:
            _cache.update(at=time.time(), data=out)
        else:
            _cache["data"] = out
        return out, 200


# 회사 VPN 같은 다른 주소로 접속할 때만 ./serve.sh vpn 이 그 주소를 넘긴다(기본은 이 컴퓨터에서만 열림)
EXTRA_HOSTS = [h for h in os.environ.get("SERVE_EXTRA_HOSTS", "").split(",") if h]


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        route, _, qs = self.path.partition("?")
        if route in ("/api/env", "/api/live", "/api/bus/arrival", "/api/bus/pos"):
            # 이 컴퓨터에서 연 다른 사이트가 몰래 불러 외부 API 하루 호출 한도를 써 버리지 못하게, 남의 사이트에서 온 요청과 낯선 Host 는 거절한다
            host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
            if host not in ("localhost", "127.0.0.1", *EXTRA_HOSTS) or self.headers.get("Sec-Fetch-Site") == "cross-site":
                data, code = {"error": "forbidden"}, 403
            else:
                try:
                    if route == "/api/env": data, code = env_data()
                    elif route == "/api/live": data, code = live.ev_data()
                    elif route == "/api/bus/pos": data, code = live.bus_positions()
                    else: data, code = live.bus_arrival(urllib.parse.parse_qs(qs).get("node", [""])[0])
                except SystemExit:                          # .env 에 키가 없으면 data_go_key() 가 SystemExit 를 던진다 → 연결을 끊지 말고 '정보 없음'으로 답한다
                    print(f"[api] {route} 실패: 키 없음", file=sys.stderr)
                    data, code = {"error": "no key"}, 503
            body = json.dumps(data, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def log_message(self, fmt, *a):   # 요청 줄에 키가 섞일 일은 없지만 쿼리는 지운다
        sys.stderr.write("%s %s\n" % (self.address_string(), (fmt % a).split("?")[0]))


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    web = ROOT / "web"
    handler = functools.partial(Handler, directory=str(web))
    for h in EXTRA_HOSTS:     # 0.0.0.0 으로 열면 집 와이파이에서도 보이므로, 넘겨받은 주소에만 따로 연다
        extra = http.server.ThreadingHTTPServer((h, port), handler)
        threading.Thread(target=extra.serve_forever, daemon=True).start()
        print(f"http://{h}:{port}  (VPN)")
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"http://localhost:{port}  ({web})")
    srv.serve_forever()
