"""현장 층 확인 서버 검사: 비밀번호 없이는 못 열림, 로그인·적용·되돌림, 층 범위, 남의 사이트·다른 Host 거절, 비밀번호 연속 오류 잠금, 실제 결과 파일 안 건드림.
사용: python3 scripts/qa/field_test.py   (연습 모드·시험용 비밀번호라 실제 파일·.env 는 건드리지 않는다)"""
import json, os, pathlib, subprocess, sys, time, urllib.request, urllib.error
ROOT = pathlib.Path(__file__).resolve().parents[2]
PORT = 8002
BASE = f"http://127.0.0.1:{PORT}"
PW = "qa-test-password"
REAL = ROOT / "data/manual/floor_confirmed.json"

def req(path, body=None, headers=None, cookie=None):
    h = dict(headers or {})
    data = None
    if body is not None:
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        h.setdefault("Content-Type", "application/json")
    if cookie: h["Cookie"] = cookie
    r = urllib.request.Request(BASE + path, data=data, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=10) as resp: return resp.status, json.loads(resp.read() or b"{}"), resp.headers
    except urllib.error.HTTPError as e:
        try: body = json.loads(e.read() or b"{}")
        except ValueError: body = {}
        return e.code, body, e.headers

try:
    urllib.request.urlopen(BASE + "/", timeout=1); sys.exit(f"포트 {PORT} 에 이미 서버가 떠 있음 — ./field.sh 를 끄고 다시 실행")
except urllib.error.HTTPError: sys.exit(f"포트 {PORT} 에 이미 서버가 떠 있음 — ./field.sh 를 끄고 다시 실행")
except OSError: pass
real_before = REAL.read_bytes() if REAL.exists() else None
srv = subprocess.Popen([sys.executable, str(ROOT / "scripts/field.py"), "--demo"], env=dict(os.environ, FIELD_PASSWORD=PW), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
fails = []
def check(name, ok):
    print(("통과 " if ok else "실패 ") + name)
    if not ok: fails.append(name)
def head_bad_host():
    r = urllib.request.Request(BASE + "/", method="HEAD", headers={"Host": "evil.example"})
    try: urllib.request.urlopen(r, timeout=5); return False
    except urllib.error.HTTPError as e: return e.code == 403

try:
    for _ in range(50):
        try: req("/api/state"); break
        except Exception: time.sleep(0.2)
    check("로그인 전에는 목록 거절(401)", req("/api/state")[0] == 401)
    check("로그인 전에는 저장 거절(401)", req("/api/apply", {"k": "x", "floor": 1})[0] == 401)
    code, _, h = req("/api/login", {"password": PW})
    ck = (h.get("Set-Cookie") or "").split(";")[0]
    check("맞는 비밀번호로 로그인", code == 200 and ck.startswith("fs=") and "HttpOnly" in h.get("Set-Cookie", "") and "SameSite=Strict" in h.get("Set-Cookie", ""))
    code, st, _ = req("/api/state", cookie=ck)
    shops = [(b, s) for b in st["buildings"] for s in b["shops"]] if code == 200 else []
    check("목록: 연습용 표시·건물·가게", code == 200 and st.get("demo") is True and len(shops) > 100 and st["total"] == len(shops))
    b0, s0 = next(((b, s) for b, s in shops if s["done"] is None), (None, None))
    check("적용: 층 저장", req("/api/apply", {"k": s0["k"], "floor": 2}, cookie=ck)[0] == 200
          and next(s for b in req("/api/state", cookie=ck)[1]["buildings"] for s in b["shops"] if s["k"] == s0["k"])["done"] == 2)
    check("다시 적용하면 바뀜", req("/api/apply", {"k": s0["k"], "floor": -1}, cookie=ck)[0] == 200
          and next(s for b in req("/api/state", cookie=ck)[1]["buildings"] for s in b["shops"] if s["k"] == s0["k"])["done"] == -1)
    check("적용: 없음 저장", req("/api/apply", {"k": s0["k"], "gone": True}, cookie=ck)[0] == 200
          and next(s for b in req("/api/state", cookie=ck)[1]["buildings"] for s in b["shops"] if s["k"] == s0["k"])["done"] == "none")
    check("되돌림", req("/api/undo", {"k": s0["k"]}, cookie=ck)[0] == 200
          and next(s for b in req("/api/state", cookie=ck)[1]["buildings"] for s in b["shops"] if s["k"] == s0["k"])["done"] is None)
    check("층 0·범위 밖·글자·불리언은 400", all(req("/api/apply", {"k": s0["k"], "floor": f}, cookie=ck)[0] == 400 for f in (0, 61, -10, "3", True, None, 1.5)))
    check("없는 업장은 404", req("/api/apply", {"k": "zzz|zzz|zzz", "floor": 1}, cookie=ck)[0] == 404)
    check("없는 기록 되돌림은 404", req("/api/undo", {"k": "zzz|zzz|zzz"}, cookie=ck)[0] == 404)
    check("다른 사이트(Origin)가 보낸 적용은 거절", req("/api/apply", {"k": s0["k"], "floor": 3}, {"Origin": "http://evil.example"}, ck)[0] == 403)
    check("JSON 아닌 형식은 거절", req("/api/apply", b'{"k":"x","floor":3}', {"Content-Type": "text/plain"}, ck)[0] == 403)
    check("다른 Host 로는 거절", req("/api/state", None, {"Host": "evil.example"}, ck)[0] == 403)
    check("음수 Content-Length 는 400", req("/api/apply", b"{}", {"Content-Length": "-1"}, ck)[0] == 400)
    check("거절된 요청은 아무것도 안 바꿈", next(s for b in req("/api/state", cookie=ck)[1]["buildings"] for s in b["shops"] if s["k"] == s0["k"])["done"] is None)
    check("Content-Type 이 'application/json' 이 아니라 글자만 섞여 있으면 거절", req("/api/apply", {"k": s0["k"], "floor": 3}, {"Content-Type": "text/plain; x=application/json"}, ck)[0] == 403)
    check("HEAD 는 열리고, 다른 Host 의 HEAD 는 거절", urllib.request.urlopen(urllib.request.Request(BASE + "/", method="HEAD"), timeout=5).status == 200 and head_bad_host())
    check("액자 금지·CSP 헤더", urllib.request.urlopen(BASE + "/", timeout=5).headers.get("X-Frame-Options") == "DENY" and "frame-ancestors 'none'" in urllib.request.urlopen(BASE + "/", timeout=5).headers.get("Content-Security-Policy", ""))
    check("가짜 쿠키는 거절", req("/api/state", cookie="fs=forged")[0] == 401)
    check("정적 화면은 열리고 자료는 없음", urllib.request.urlopen(BASE + "/", timeout=5).status == 200)
    check("결과 파일은 연습용으로만 적힘(실제 파일 그대로)", (REAL.read_bytes() if REAL.exists() else None) == real_before)
    codes = [req("/api/login", {"password": "wrong"})[0] for _ in range(5)]
    check("틀린 비밀번호는 401", codes == [401] * 5)
    check("5번 틀리면 잠금(429), 맞는 비밀번호도 막음", req("/api/login", {"password": PW})[0] == 429)
    check("이미 로그인한 쿠키는 잠금과 상관없이 계속 씀", req("/api/state", cookie=ck)[0] == 200)
finally:
    srv.terminate()
sys.exit(1 if fails else 0)
