"""관리자(승인) 화면 서버. 사용자가 제보 변경안을 보고 [승인]·[반려]를 누르는 곳.

왜 따로: 공개 뷰어(serve.py)에 승인 기능을 넣으면 외부 사람이 승인 요청을 보낼 수 있다. 그래서 이 서버는
이 컴퓨터(127.0.0.1)에서만 열리고, 뷰어의 web/ 이 아니라 admin/ 만 내보낸다. (설계: docs/feedback-mail.md, 시안: docs/admin-sian.html)

무엇을 하나: data/reports/queue.json 의 대기 목록을 보여 주고, 사용자가 누른 결정(승인·반려·되돌림)을
같은 파일에 적는다. 이 서버는 화면 자료(web/data)를 바꾸지 않는다. 승인된 것을 자료에 반영하는 일은 별도다.
queue.json 에는 제보자 정보가 섞일 수 있어 git 에 올리지 않는다(.gitignore: data/reports/).

지키는 것: 승인은 사람만 누른다. 에이전트는 대기 목록에 변경안을 쌓을 뿐 status 를 바꾸지 않는다.
다른 웹페이지가 이 주소로 몰래 결정을 보내지 못하게 Host·Origin 을 확인하고 JSON 헤더를 요구한다.
메일 내용은 화면에서 글자로만 그린다(HTML로 해석하지 않음).

사용: ./admin.sh            (실제 대기 목록)
      ./admin.sh --demo     (지어낸 예시 목록 data/reports/queue.demo.json 으로 연습)
"""
import datetime, functools, http.server, json, os, pathlib, shutil, sys, tempfile, threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
ADMIN = ROOT / "admin"
REPORTS = ROOT / "data" / "reports"
KST = datetime.timezone(datetime.timedelta(hours=9))
STATUS = ("pending", "approved", "rejected")
_lock = threading.Lock()


def read_queue(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"items": []}


def write_queue(path, q):
    """쓰다 끊겨도 파일이 깨지지 않게 임시 파일에 쓴 뒤 바꿔 넣는다."""
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(q, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def decide(path, item_id, status):
    """한 건의 결정을 적는다. 돌려주는 값: (본문, 상태코드)."""
    if status not in STATUS:
        return {"error": "status must be pending|approved|rejected"}, 400
    with _lock:
        q = read_queue(path)
        for it in q["items"]:
            if it.get("id") == item_id:
                it["status"] = status
                it["decidedAt"] = None if status == "pending" else datetime.datetime.now(KST).isoformat(timespec="seconds")
                write_queue(path, q)
                return {"ok": True, "id": item_id, "status": status}, 200
    return {"error": "no such id"}, 404


def make_handler(queue_path, port):
    allowed = {f"127.0.0.1:{port}", f"localhost:{port}"}

    class H(http.server.SimpleHTTPRequestHandler):
        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def _json(self, data, code=200):
            body = json.dumps(data, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _host_ok(self):
            return self.headers.get("Host", "") in allowed

        def do_GET(self):
            if not self._host_ok():
                return self._json({"error": "bad host"}, 403)
            if self.path.split("?")[0] == "/api/queue":
                with _lock:
                    return self._json(read_queue(queue_path))
            super().do_GET()

        def do_POST(self):
            origin = self.headers.get("Origin")
            ok = self._host_ok() and (origin is None or origin.removeprefix("http://") in allowed)
            if not ok or self.path != "/api/decide" or "application/json" not in self.headers.get("Content-Type", ""):
                return self._json({"error": "forbidden"}, 403)
            try:
                n = int(self.headers.get("Content-Length", "0"))
                if n < 0: raise ValueError("Content-Length")       # 음수면 rfile.read(-1) 이 연결이 닫힐 때까지 붙잡는다
                req = json.loads(self.rfile.read(min(n, 10_000)))
                data, code = decide(queue_path, str(req["id"]), req["status"])
            except (ValueError, KeyError, TypeError):
                data, code = {"error": "bad request"}, 400
            self._json(data, code)

        def log_message(self, fmt, *a):
            sys.stderr.write("%s %s\n" % (self.address_string(), (fmt % a).split("?")[0]))

    return H


def main():
    port = 8001
    REPORTS.mkdir(parents=True, exist_ok=True)
    if "--demo" in sys.argv:
        queue_path = REPORTS / "queue.demo.json"
        shutil.copy(ADMIN / "sample-queue.json", queue_path)   # 연습할 때마다 처음 상태로
        print("연습용 예시 목록입니다(지어낸 자료).")
    else:
        queue_path = REPORTS / "queue.json"
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(make_handler(queue_path, port), directory=str(ADMIN)))
    print(f"http://127.0.0.1:{port}  (이 컴퓨터에서만 열림, 목록: {queue_path.relative_to(ROOT)})")
    srv.serve_forever()


if __name__ == "__main__":
    main()
