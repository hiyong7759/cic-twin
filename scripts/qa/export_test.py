"""GLB 내보내기 버튼 검증: 다운로드 파일 크기와 glTF 헤더 확인."""
import sys, struct, json
from playwright.sync_api import sync_playwright

# 확인한 것이 하나라도 틀리면 실패로 끝낸다 (run_all.sh 가 거기서 멈춘다)
def need(ok, msg):
    if not ok: FAILS.append(msg)
FAILS = []
out = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 1280, "height": 800}, accept_downloads=True)
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8000/"); pg.wait_for_function("window.__ready===true", timeout=120000)
    pg.click("#ctlBtn")                                  # 설정 상자를 열어야 나무·내보내기 단추가 보인다
    pg.uncheck("#tTree")
    with pg.expect_download(timeout=300000) as dl:
        pg.click("#exp")
    dl.value.save_as(out)
    data = open(out, "rb").read()
    magic, ver, length = struct.unpack("<4sII", data[:12])
    clen = struct.unpack("<I", data[12:16])[0]
    js = json.loads(data[20:20 + clen])
    print("magic", magic, "ver", ver, "size %.1f MB" % (len(data) / 1e6))
    print("meshes", len(js["meshes"]), "nodes", len(js["nodes"]), "images", len(js.get("images", [])), "extras", js["nodes"][js["scenes"][0]["nodes"][0]].get("extras"))
    print("버튼 복구:", pg.inner_text("#exp"), "errors:", errs)
    b.close()
need(magic == b"glTF" and len(js["meshes"]) > 0, "내보낸 파일이 glTF 가 아니거나 메쉬가 없음")
need(not errs, f"화면 오류 {errs}")
if FAILS: sys.exit("실패: " + " / ".join(FAILS))
