"""모바일 화면(390×844) 레이아웃 확인: 기본 화면 + 건물 선택 상태."""
import sys
from playwright.sync_api import sync_playwright
out = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8000/", timeout=180000); pg.wait_for_function("window.__ready===true", timeout=180000)
    pg.wait_for_function("window.__v.idle()", timeout=180000); pg.wait_for_timeout(500)   # 조각이 다 바뀐 뒤에 찍는다
    pg.screenshot(path=f"{out}_home.png", timeout=180000)
    pg.fill("#q", "투썸"); pg.press("#q", "Enter"); pg.wait_for_timeout(1500)
    pg.wait_for_function("window.__v.idle()", timeout=180000); pg.wait_for_timeout(500)
    pg.screenshot(path=f"{out}_sel.png", timeout=180000)
    print("errors:", errs); b.close()
