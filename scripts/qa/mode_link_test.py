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
    pg.close()   # 앞의 게임 창을 닫는다. 열어 두면 뒤에서 도시를 계속 그려, 느린 컴퓨터에서는 휴대폰 화면이 제시간에 뜨지 못한다(2026-12-29, GitHub 자동 검사에서 30초·120초를 넘김)
    # 휴대폰으로 열면 게임을 받기 전에 PC 게임이라고 알린다(DGE-12). 화면이 좁아도 글과 단추가 잘리지 않아야 한다
    for w, h in ((390, 844), (320, 568), (844, 390)):
        c = b.new_context(viewport={"width": w, "height": h}, screen={"width": w, "height": h}, is_mobile=True, has_touch=True); ph = c.new_page(); got = []
        ph.on("pageerror", lambda e: errs.append(str(e))); ph.on("request", lambda r: got.append(r.url)); ph.goto("http://localhost:8000/dungeon/"); ph.wait_for_selector("#msg .ask")
        out = ph.evaluate("[...document.querySelectorAll('#msg .ask > *')].filter(e => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; }).map(e => e.textContent)")
        check(f"휴대폰 {w}×{h}: 안내가 다 보이고 게임은 아직 받지 않는다", not out and not any("main.js" in u or ".glb" in u for u in got))
        if out: print(out)
        if w == 390:
            ph.get_by_role("button", name="그래도 열기").tap(); ph.wait_for_function("!!window.__dungeon", timeout=120000); check("그래도 열기를 누르면 게임을 받는다", True)
            ph.goto("http://localhost:8000/dungeon/"); ph.get_by_role("link", name="현실 지도로 돌아가기").tap(); ph.wait_for_url("http://localhost:8000/"); check("안내에서 현실 지도로 돌아간다", True)
        c.close()
    check("화면 오류 없음", not errs)
    if errs: print(errs[:3])
    b.close()
sys.exit(1 if fails else 0)
