"""통합 검색·업종 필터·주소 링크·닫기 검증."""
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
    pg.goto("http://localhost:8000/"); pg.wait_for_function("window.__ready===true", timeout=180000)
    pg.fill("#q", "투썸"); pg.wait_for_timeout(300)
    print("검색 '투썸':", [t.split("\n")[0] for t in pg.locator("#res div").all_inner_texts()][:4])
    need(pg.locator("#res div").count() > 0, "검색 '투썸' 결과 없음")
    pg.press("#q", "Enter"); pg.wait_for_timeout(300)
    print("Enter 후 결과 유지:", pg.locator("#res div").count() > 0, "| 입력값:", repr(pg.input_value("#q")), "| 건물 선택 안 됨:", not pg.is_visible("#info"))
    pg.locator("#res div").first.click(); pg.wait_for_timeout(1500)
    print("선택 건물:", pg.inner_text("#info h3"), "| 상세 패널:", pg.locator("#detail h3").all_inner_texts(), "| X-ray 버튼:", pg.locator("#fgX").count(), "| 주소:", pg.evaluate("location.hash"))
    need(pg.is_visible("#info") and "#b=" in pg.evaluate("location.hash"), "검색 결과를 골라도 건물 정보창·주소가 안 바뀜")
    pg.wait_for_function("window.__v.idle()", timeout=180000); pg.wait_for_timeout(500)
    pg.screenshot(path=f"{out}_biz.png", timeout=180000)
    h = pg.evaluate("location.hash")
    pg.click("#info .close"); pg.wait_for_timeout(300)
    print("닫기 후 정보창 표시:", pg.is_visible("#info"), "| 주소:", repr(pg.evaluate("location.hash")))
    need(not pg.is_visible("#info"), "닫기를 눌러도 정보창이 남음")
    pg.fill("#q", "")
    pg.locator(".cat", has_text="카페").click(); pg.wait_for_timeout(500)
    print("필터:", pg.inner_text("#catInfo"))
    pg.evaluate("()=>{const {camera,controls}=window.__v;controls.target.set(-150,30,-150);camera.position.set(-500,600,450);controls.update();}")
    pg.wait_for_timeout(1500); pg.wait_for_function("window.__v.idle()", timeout=180000); pg.wait_for_timeout(500); pg.screenshot(path=f"{out}_filter.png", timeout=180000)
    pg.locator(".cat", has_text="카페").click(); pg.wait_for_timeout(300)
    print("필터 해제:", repr(pg.inner_text("#catInfo")))
    pg.close()                                           # CPU 렌더링 부담을 줄이려고 첫 페이지를 닫고 새로 연다
    pg2 = b.new_page(viewport={"width": 1280, "height": 800}); pg2.on("pageerror", lambda e: errs.append(str(e)))
    pg2.goto("http://localhost:8000/" + h, timeout=180000); pg2.wait_for_function("window.__ready===true", timeout=180000)
    print("주소 링크로 열기:", pg2.is_visible("#info"), pg2.inner_text("#info h3"))
    need(pg2.is_visible("#info"), "주소 링크로 열어도 건물이 선택 안 됨")
    print("errors:", errs); b.close()
need(not errs, f"화면 오류 {errs}")
if FAILS: sys.exit("실패: " + " / ".join(FAILS))
