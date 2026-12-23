"""현실 지도(/)와 네온 도시(/dungeon/)를 단추로 오가는지 한 바퀴 돌아 확인한다.
존재 이유: 두 화면은 코드를 나눠 두어(DG-04) 한쪽만 고치다 링크가 끊겨도 모른다. 하던 판이 저장되어 이어지는지도 같이 본다.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/mode_link_test.py
"""
import os, sys
from playwright.sync_api import sync_playwright

fails = []
def check(name, ok):
    print(("✓ " if ok else "✗ ") + name)
    if not ok: fails.append(name)

MAP = "window.__ready===true"
GAME = "window.__dungeon && document.querySelector('#msg').hidden"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] if sys.platform == "darwin" and not os.environ.get("QA_SOFT") else ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 1280, "height": 800}); pg.set_default_timeout(180000)
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8000/"); pg.wait_for_function(MAP)
    pg.click("#ctlBtn"); pg.click("#toNeon"); pg.wait_for_url("**/dungeon/"); pg.wait_for_function(GAME)
    check("지도 설정 창에서 네온 도시로 간다", True)
    pg.get_by_role("button", name="이대로 하기").click()      # 처음 켜면 한 번 뜨는 「처음 맞추기」
    pg.get_by_role("button", name="현실 지도로 돌아가기").wait_for()
    check("첫 화면에 돌아가는 단추가 있다", True)
    pg.get_by_role("button", name="새로 시작").click(); pg.click(".fam"); pg.wait_for_function("!!window.__dungeon.state")
    pg.evaluate("window.__dungeon.patch(s => { s.deaths = 3; return s; })")
    pg.keyboard.press("Escape"); pg.get_by_role("button", name="현실 지도로 가기").click()
    pg.wait_for_url("http://localhost:8000/"); pg.wait_for_function(MAP)
    check("게임 메뉴에서 현실 지도로 간다", True)
    pg.click("#ctlBtn"); pg.click("#toNeon"); pg.wait_for_url("**/dungeon/"); pg.wait_for_function(GAME)
    pg.get_by_role("button", name="이어하기").click(); pg.wait_for_function("!!window.__dungeon.state")
    check("돌아오면 하던 판이 이어진다", pg.evaluate("window.__dungeon.state?.deaths === 3"))
    check("화면 오류 없음", not errs)
    if errs: print(errs[:3])
    b.close()
sys.exit(1 if fails else 0)
