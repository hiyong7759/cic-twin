"""현장 층 확인 서버. 운영자가 건물 앞에서 휴대폰으로 가게의 층을 누르고 [적용]하는 곳.

왜 따로: 지도에는 있지만 층을 모르는 업장(약 1,380곳)은 공개 자료 어디에도 층이 없다. 직접 가서 보는 것이 가장 정확하고 빠르다
(사용자 결정 2026-11-26 "그냥 내가 직접 가서 보면서 확인하면서 층수 적고 적용버튼 누르는게 빠르겠다"). 시안: docs/admin-field-sian.html.
메일 제보용 관리자 서버(admin.py)와 섞지 않는다 — 이쪽은 휴대폰(VPN)으로도 열리므로 비밀번호가 있고, 하는 일도 층 입력 하나뿐이다.

무엇을 하나: 지도 조각 자료(web/data/tiles)에서 층 모르는 업장을 건물별로 뽑아 보여 주고, 사람이 누른 결과(층 또는 "없음")를
data/manual/floor_confirmed.json 에 적는다. 빌드(scripts/scene/biz_match.py fill_floors)가 이 파일을 읽어 지도에 "운영자 확인"으로 올린다.
이 서버는 web/data 를 바꾸지 않는다. 적용 = 사람이 누른 것이 곧 승인이다. 에이전트는 이 파일에 값을 적지 않는다.
파일에는 업장 이름·업종·건물 주소·건물 번호·층(또는 없음)·확인한 날(KST)만 둔다(전화번호·개인 정보 없음, 공개 업장 정보라 git 에 올린다).

지키는 것: 비밀번호(.env FIELD_PASSWORD) 없이는 목록도 저장도 못 한다. 비밀번호를 연달아 틀리면 잠시 막는다.
이 컴퓨터(127.0.0.1)에서만 열고, `vpn` 으로 켰을 때만 VPN 주소로도 연다. Host·Origin 을 확인하고 JSON 헤더를 요구한다.
화면은 글자(textContent)로만 그린다. 로그에 비밀번호·쿠키를 쓰지 않는다.

사용: ./field.sh            (이 컴퓨터에서만)
      ./field.sh vpn        (VPN 주소로도 열기 — 휴대폰용)
      ./field.sh --demo     (연습: 결과를 data/reports/floor_confirmed.demo.json 에만 적음. 실제 파일은 건드리지 않음)
"""
import datetime, functools, hmac, http.server, json, os, pathlib, secrets, sys, tempfile, threading, time

ROOT = pathlib.Path(__file__).resolve().parent.parent
FIELD = ROOT / "field"
TILES = ROOT / "web" / "data" / "tiles"
REAL = ROOT / "data" / "manual" / "floor_confirmed.json"
DEMO = ROOT / "data" / "reports" / "floor_confirmed.demo.json"
KST = datetime.timezone(datetime.timedelta(hours=9))
SESSION_SEC = 12 * 3600
FLOOR_MIN, FLOOR_MAX = -9, 60               # 빌드(biz_match.floor_num)가 받는 층 범위와 맞춘다. 0 은 없다
_lock = threading.Lock()
_sessions = {}                              # 토큰 → 만료 시각 (서버를 다시 켜면 비밀번호를 다시 묻는다)
_fails = {}                                 # 접속 주소(IP) → 비밀번호 틀린 시각들 (남이 운영자를 막지 못하게 주소별로 센다)
_cache = {"stamp": None, "shops": None}


def shop_key(addr, name, cat):
    """업장을 가리키는 열쇠. 빌드(biz_match.fill_floors)도 같은 식으로 만든다. 건물 번호(gis123)는 다시 만들 때 바뀔 수 있어 주소를 쓴다."""
    return f"{addr}|{name}|{cat}"


def load_password():
    if os.environ.get("FIELD_PASSWORD"): return os.environ["FIELD_PASSWORD"]      # 검사 스크립트가 쓴다. 평소에는 .env 에서 읽는다
    try:
        for line in (ROOT / ".env").read_text().splitlines():
            if line.startswith("FIELD_PASSWORD="): return line.split("=", 1)[1].strip()
    except FileNotFoundError:
        pass
    return ""


def read_confirmed(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"about": "현장에서 운영자가 확인한 층. scripts/field.py 가 적고 biz_match.fill_floors 가 읽는다.", "items": []}


def write_confirmed(path, d):
    """쓰다 끊겨도 파일이 깨지지 않게 임시 파일에 쓴 뒤 바꿔 넣는다."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def load_shops():
    """지도 조각 자료에서 층을 모르거나(f 없음) 운영자가 확인한(fs=u) 업장을 건물별로 뽑는다. 조각이 다시 만들어지면 새로 읽는다."""
    files = sorted(TILES.glob("t_*.json"))
    stamp = tuple(f.stat().st_mtime_ns for f in files)
    if _cache["stamp"] == stamp: return _cache["shops"]
    out = {}
    for f in files:
        for b in json.loads(f.read_text(encoding="utf-8")).get("buildings", []):
            biz = b.get("biz") or []
            rows = [z for z in biz if z.get("f") is None or z.get("fs") == "u"]
            if not rows: continue
            addr = b.get("addr") or b["id"]
            bd = out.setdefault(b["id"], {"id": b["id"], "addr": b.get("addr") or "", "key": addr, "name": (b.get("name") or "").split(" ")[0],
                                         "floors": b.get("floors") or 0, "under": b.get("under") or 0, "known": 0, "shops": []})
            bd["known"] = sum(1 for z in biz if z.get("f") is not None and z.get("fs") != "u")
            for z in rows:
                bd["shops"].append({"k": shop_key(addr, z["n"], z.get("c") or ""), "n": z["n"], "g": z["g"], "c": z.get("c") or "", "sf": z.get("f")})
    _cache.update(stamp=stamp, shops=out)
    return out


def state(path):
    """화면에 줄 전체 상태: 건물별 업장과 확인 결과. 이미 빌드에 반영돼 지도에서 빠진 '없음' 업장도 기록에서 되살려 보여 준다(되돌릴 수 있게)."""
    shops = load_shops()
    conf = {i["k"]: i for i in read_confirmed(path)["items"] if isinstance(i, dict) and isinstance(i.get("k"), str)}
    seen, blds = set(), []
    for b in shops.values():
        row = dict(b, shops=[])
        for s in b["shops"]:
            c = conf.get(s["k"]); seen.add(s["k"])
            row["shops"].append({**s, "done": None if not c else ("none" if c.get("gone") else c.get("f")), "at": c and c.get("at")})
        blds.append(row)
    for c in conf.values():                # 빌드가 지도에서 뺀 '없음' 업장 (조각에는 더 이상 없음)
        if c["k"] in seen or not all(c.get(x) for x in ("bid", "a", "n", "at")): continue
        bd = next((r for r in blds if r["id"] == c["bid"]), None)
        if bd is None:
            bd = {"id": c["bid"], "addr": c["a"], "key": c["a"], "name": "", "floors": c.get("bf", 0), "under": c.get("bu", 0), "known": 0, "shops": []}
            blds.append(bd)
        bd["shops"].append({"k": c["k"], "n": c["n"], "g": c.get("g", ""), "c": c.get("c", ""), "sf": None, "done": "none" if c.get("gone") else c["f"], "at": c["at"]})
    total = sum(len(b["shops"]) for b in blds); done = sum(1 for b in blds for s in b["shops"] if s["done"] is not None)
    return {"total": total, "done": done, "buildings": blds}


def apply(path, k, floor, gone):
    """한 업장의 결과를 적는다(이미 있으면 바꿈). 돌려주는 값: (본문, 상태코드)."""
    if gone is not True and not (isinstance(floor, int) and not isinstance(floor, bool) and FLOOR_MIN <= floor <= FLOOR_MAX and floor != 0):
        return {"error": "bad floor"}, 400
    with _lock:
        shops = load_shops()
        found = None
        for b in shops.values():
            for s in b["shops"]:
                if s["k"] == k: found = (b, s)
        d = read_confirmed(path)
        if found is None:                  # 지도 조각에 없으면(이미 빌드로 빠진 '없음') 기록에 있는 것만 바꿀 수 있다
            old = next((i for i in d["items"] if i["k"] == k), None)
            if old is None: return {"error": "no such shop"}, 404
            rec = dict(old)
        else:
            b, s = found
            rec = {"k": k, "n": s["n"], "g": s["g"], "c": s["c"], "a": b["key"], "bid": b["id"], "bf": b["floors"], "bu": b["under"]}
        rec.update(f=None if gone is True else floor, gone=gone is True, at=datetime.datetime.now(KST).isoformat(timespec="seconds"))
        d["items"] = [i for i in d["items"] if i["k"] != k] + [rec]
        write_confirmed(path, d)
    return {"ok": True}, 200


def undo(path, k):
    with _lock:
        d = read_confirmed(path); n = len(d["items"])
        d["items"] = [i for i in d["items"] if i["k"] != k]
        if len(d["items"]) == n: return {"error": "no such record"}, 404
        write_confirmed(path, d)
    return {"ok": True}, 200


def try_login(ip, given, password):
    """로그인 시도 한 번을 확인·대조·기록까지 한 번에 처리한다. 같은 주소에서 5번 틀리면 5분 동안 막는다(맞아도 열어 주지 않는다).
    돌려주는 값: ("ok", 토큰) / ("wrong", None) / ("locked", 남은 초)."""
    with _lock:
        now = time.time()
        for k in [k for k, v in _fails.items() if not [t for t in v if now - t < 300]]: _fails.pop(k)      # 오래된 기록 정리
        mine = [t for t in _fails.get(ip, []) if now - t < 300]
        if len(mine) >= 5: return "locked", int(300 - (now - mine[0]))
        if hmac.compare_digest(given.encode(), password.encode()):
            tok = secrets.token_urlsafe(32); _sessions[tok] = now + SESSION_SEC
            return "ok", tok
        _fails[ip] = mine + [now]
        return "wrong", None


def make_handler(path, port, hosts, password):
    allowed = {f"{h}:{port}" for h in hosts}

    class H(http.server.SimpleHTTPRequestHandler):
        timeout = 10                       # 본문을 다 보내지 않고 붙들고 있는 연결을 끊는다(로그인 없이도 스레드를 잡아먹는 것 방지)

        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")      # 다른 페이지가 이 화면을 액자로 넣어 누르게 하는 것 방지
            self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
            super().end_headers()

        def _json(self, data, code=200, cookie=None):
            body = json.dumps(data, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            if cookie: self.send_header("Set-Cookie", cookie)
            self.end_headers()
            self.wfile.write(body)

        def _host_ok(self):
            return self.headers.get("Host", "") in allowed

        def _authed(self):
            tok = ""
            for part in self.headers.get("Cookie", "").split(";"):
                k, _, v = part.strip().partition("=")
                if k == "fs": tok = v
            with _lock:
                exp = _sessions.get(tok)
                if exp and exp < time.time(): _sessions.pop(tok, None); exp = None
            return bool(exp)

        def do_HEAD(self):
            if not self._host_ok():
                return self._json({"error": "bad host"}, 403)
            super().do_HEAD()

        def do_GET(self):
            if not self._host_ok():
                return self._json({"error": "bad host"}, 403)
            p = self.path.split("?")[0]
            if p == "/api/state":
                if not self._authed(): return self._json({"error": "login"}, 401)
                return self._json(dict(state(path), demo=path == DEMO))
            if p.startswith("/api/"):
                return self._json({"error": "not found"}, 404)
            super().do_GET()

        def do_POST(self):
            origin = self.headers.get("Origin")
            ok = self._host_ok() and (origin is None or origin.removeprefix("http://") in allowed)
            if not ok or self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
                return self._json({"error": "forbidden"}, 403)
            try:
                n = int(self.headers.get("Content-Length", "0"))
                if n < 0: raise ValueError("Content-Length")
                req = json.loads(self.rfile.read(min(n, 10_000)))
                if self.path == "/api/login":
                    res, val = try_login(self.client_address[0], str(req["password"]), password)
                    if res == "locked": return self._json({"error": "locked", "wait": val}, 429)
                    if res == "ok": return self._json({"ok": True}, 200, f"fs={val}; Path=/; Max-Age={SESSION_SEC}; HttpOnly; SameSite=Strict")
                    return self._json({"error": "wrong"}, 401)
                if not self._authed(): return self._json({"error": "login"}, 401)
                if self.path == "/api/apply":
                    data, code = apply(path, str(req["k"]), req.get("floor"), req.get("gone"))
                elif self.path == "/api/undo":
                    data, code = undo(path, str(req["k"]))
                else:
                    data, code = {"error": "forbidden"}, 403
            except (ValueError, KeyError, TypeError):
                data, code = {"error": "bad request"}, 400
            self._json(data, code)

        def log_message(self, fmt, *a):
            sys.stderr.write("%s %s\n" % (self.address_string(), (fmt % a).split("?")[0]))   # 주소 줄만. 본문·쿠키는 남기지 않는다

    return H


def main():
    port = 8002
    password = load_password()
    if not password:
        sys.exit("FIELD_PASSWORD 가 .env 에 없습니다. ./field.sh 로 켜면 입력받아 저장합니다.")
    hosts, bind = ["127.0.0.1", "localhost"], ["127.0.0.1"]
    vpn = os.environ.get("FIELD_VPN_IP")
    if vpn: hosts.append(vpn); bind.append(vpn)
    path = DEMO if "--demo" in sys.argv else REAL
    if path == DEMO:
        DEMO.parent.mkdir(parents=True, exist_ok=True)
        if DEMO.exists(): DEMO.unlink()                   # 연습할 때마다 처음 상태로
        print("연습 모드입니다. 결과는 data/reports/floor_confirmed.demo.json 에만 적히고 지도에는 반영되지 않습니다.")
    handler = functools.partial(make_handler(path, port, hosts, password), directory=str(FIELD))
    srvs = [http.server.ThreadingHTTPServer((b, port), handler) for b in bind]
    for s in srvs[1:]: threading.Thread(target=s.serve_forever, daemon=True).start()
    print(" · ".join(f"http://{h}:{port}" for h in bind), f"(결과: {path.relative_to(ROOT)})")
    srvs[0].serve_forever()


if __name__ == "__main__":
    main()
