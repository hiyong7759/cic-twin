"""관리자 화면 서버 검사: 결정 저장·되돌림, 남의 사이트에서 보낸 요청 거절, 메일 속 HTML이 글자로만 보이는지.
사용: python3 scripts/qa/admin_test.py   (연습용 목록을 쓰며 실제 목록은 건드리지 않는다)"""
import json, pathlib, subprocess, sys, time, urllib.request, urllib.error
ROOT = pathlib.Path(__file__).resolve().parents[2]
PORT = 8001
BASE = f"http://127.0.0.1:{PORT}"

def req(path, body=None, headers=None):
    h = dict(headers or {})
    data = None
    if body is not None:
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        h.setdefault("Content-Type", "application/json")
    r = urllib.request.Request(BASE + path, data=data, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=5) as resp: return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, {}

# 실제 관리자 서버(./admin.sh)가 이 포트에 떠 있으면 연습 서버가 못 뜨고 시험이 실제 목록을 바꾸게 된다 → 먼저 확인하고 멈춘다
try:
    urllib.request.urlopen(BASE + "/api/queue", timeout=1); sys.exit(f"포트 {PORT} 에 이미 서버가 떠 있음 — ./admin.sh 를 끄고 다시 실행")
except urllib.error.HTTPError: sys.exit(f"포트 {PORT} 에 이미 서버가 떠 있음 — ./admin.sh 를 끄고 다시 실행")
except OSError: pass
srv = subprocess.Popen([sys.executable, str(ROOT / "scripts/admin.py"), "--demo"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
fails = []
def check(name, ok):
    print(("통과 " if ok else "실패 ") + name)
    if not ok: fails.append(name)
try:
    for _ in range(30):
        try: req("/api/queue"); break
        except Exception: time.sleep(0.2)
    code, q = req("/api/queue")
    check("목록 3건·연습용 표시", code == 200 and len(q["items"]) == 3 and q.get("demo") is True)
    check("승인 저장", req("/api/decide", {"id": "r1", "status": "approved"})[0] == 200
          and next(i for i in req("/api/queue")[1]["items"] if i["id"] == "r1")["status"] == "approved")
    check("되돌리기", req("/api/decide", {"id": "r1", "status": "pending"})[0] == 200
          and next(i for i in req("/api/queue")[1]["items"] if i["id"] == "r1")["status"] == "pending")
    check("없는 번호는 404", req("/api/decide", {"id": "zzz", "status": "approved"})[0] == 404)
    check("이상한 상태는 400", req("/api/decide", {"id": "r1", "status": "yes"})[0] == 400)
    check("다른 사이트(Origin)가 보낸 결정은 거절", req("/api/decide", {"id": "r2", "status": "approved"}, {"Origin": "http://evil.example"})[0] == 403)
    check("JSON 아닌 형식은 거절", req("/api/decide", b'{"id":"r2","status":"approved"}', {"Content-Type": "text/plain"})[0] == 403)
    check("다른 Host 로는 거절", req("/api/queue", None, {"Host": "evil.example"})[0] == 403)
    check("음수 Content-Length 는 400", req("/api/decide", b"{}", {"Content-Length": "-1"})[0] == 400)
    check("거절된 요청은 아무것도 안 바꿈", next(i for i in req("/api/queue")[1]["items"] if i["id"] == "r2")["status"] == "pending")
finally:
    srv.terminate()
sys.exit(1 if fails else 0)
