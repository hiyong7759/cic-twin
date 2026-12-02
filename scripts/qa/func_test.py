import sys
from playwright.sync_api import sync_playwright

# 확인한 것이 하나라도 틀리면 실패로 끝낸다 (run_all.sh 가 거기서 멈춘다)
def need(ok, msg):
    if not ok: FAILS.append(msg)
FAILS = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 1280, "height": 800})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8000/"); pg.wait_for_function("window.__ready===true", timeout=120000)
    pg.evaluate("()=>{const {camera,controls}=window.__v;controls.target.set(-500,20,300);camera.position.set(-760,170,620);controls.update();}")
    pg.wait_for_timeout(1500); pg.mouse.click(590, 450); pg.wait_for_timeout(800)
    print("클릭:", pg.inner_text("#info").replace("\n", " ") if pg.is_visible("#info") else "(선택 없음)")
    pg.fill("#q", "대하로"); pg.wait_for_timeout(500)
    n = pg.locator("#res div").count(); print("검색 '대하로' 결과:", n); need(n > 0, "검색 '대하로' 결과 없음")
    if n: pg.locator("#res div").first.click(); pg.wait_for_timeout(1000); print("검색선택:", pg.inner_text("#info").split("\n")[0:3])
    pg.click("#ctlBtn")                                  # 설정 상자를 열어야 토글이 보인다
    pg.check("#tColor"); pg.wait_for_timeout(300); pg.uncheck("#tColor")
    pg.fill("#sun", "18"); pg.dispatch_event("#sun", "input"); pg.wait_for_timeout(300); print("태양:", pg.inner_text("#sunT"))
    print("errors:", errs); b.close()
need(not errs, f"화면 오류 {errs}")
if FAILS: sys.exit("실패: " + " / ".join(FAILS))
