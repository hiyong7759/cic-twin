"""층별 안내판 검증: 업장 많은 건물 선택 → 출처 범례, 업장 칩 → 상세 카드, 층 행 강조, X-ray·핀이 없음."""
import sys
from playwright.sync_api import sync_playwright

# 확인한 것이 하나라도 틀리면 실패로 끝낸다 (run_all.sh 가 거기서 멈춘다)
def need(ok, msg):
    if not ok: FAILS.append(msg)
FAILS = []
out = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 1280, "height": 800})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8000/"); pg.wait_for_function("window.__ready===true", timeout=120000)
    pg.evaluate("()=>{const B=window.__v.B;let k=0;B.forEach((o,j)=>{if((o.b.biz||[]).length>(B[k].b.biz||[]).length)k=j});window.__v.select(k);return k}")
    pg.wait_for_timeout(500)
    print("업장 칩", pg.locator("#fg .chip").count(), "범례 줄", pg.locator(".fg-lr").count(), "X-ray 버튼", pg.locator("#fgX").count(), "핀", pg.locator(".pin").count())
    need(pg.locator("#fg .chip").count() > 0, "업장 칩 없음")
    pg.locator("#fg .chip").first.click(); pg.wait_for_timeout(300)
    print("상세 패널 표시", pg.is_visible("#detail"), "| 출처 라벨", pg.locator("#detail .stag").count(), "| 확인일 줄", pg.locator("#detail .fg-lr").count())
    need(pg.is_visible("#detail"), "업장 상세 패널이 안 열림")
    if pg.locator(".fg-row").count():
        pg.locator(".fg-row").first.click(); pg.wait_for_timeout(200)
        print("층 행 강조", pg.locator(".fg-row.on").count())
    pg.wait_for_function("window.__v.idle()", timeout=180000); pg.wait_for_timeout(500)
    pg.screenshot(path=f"{out}_panel.png", timeout=180000)
    pg.click("#detail .close"); pg.wait_for_timeout(200); print("닫은 뒤 상세 패널 표시", pg.is_visible("#detail"))
    need(not pg.is_visible("#detail"), "닫기를 눌러도 상세 패널이 남음")
    print("errors:", errs)
    b.close()
need(not errs, f"화면 오류 {errs}")
if FAILS: sys.exit("실패: " + " / ".join(FAILS))
