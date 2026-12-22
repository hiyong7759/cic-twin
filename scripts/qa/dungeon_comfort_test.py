"""던전(/dungeon) 편의 기능 검사 — 가방 정리(새 물건 표시·잠그기·줄 세우기·한 번에 끼우기·한 번에 합성) 등 큰 게임이면 당연한 것들이 되는지 본다.
존재 이유: 이런 것은 규칙이 아니라 화면 쪽 기능이라 규칙 검사(dungeon_test.mjs)로는 고장을 모른다(사용자 2026-12-23 "일반 게임 수준으로 편의기능 계속 개선해").
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/dungeon_comfort_test.py   (실패하면 0 아닌 값으로 끝남)
"""
import os, sys, time
from playwright.sync_api import sync_playwright

URL = "http://localhost:8000/dungeon/"
fails = []
def check(name, ok, saw=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or saw is None else f"\n   (본 것) {saw}"))
    if not ok: fails.append(name)

BAG = """window.__dungeon.patch(st => { const a = st.gear.arm, P = (id, slot, grade, up, family = null) => ({ id, slot, family, grade, up, chips: [] });
  st.credit = 9999; st.materials = { 전기: 99 };
  st.gear.bag = [P('n1','nerve',0,0), P('s1','skin',0,0), P('s2','skin',0,2), P('a1','arm',2,0,a.family), P('a2','arm',2,1, a.family === '날' ? '충격' : '날'), P('n2','nerve',0,0), P('n3','nerve',0,0), P('s3','skin',0,0), P('s4','skin',0,0), { ...P('s5','skin',0,0), lock: true }];
  st.chips.push({ id: 'cc', attr: '열', grade: 1, up: 0 }); return st; })"""

with sync_playwright() as p:
    soft = sys.platform != "darwin" or os.environ.get("QA_SOFT")
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if soft else ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1440, "height": 810}); page.set_default_timeout(180000)
    errs = []; page.on("pageerror", lambda e: errs.append(str(e)))
    page.add_init_script("if (!sessionStorage.qa) { sessionStorage.qa = 1; localStorage.clear(); } localStorage.setItem('dungeon.view', 'top');")
    page.goto(URL); page.wait_for_function("window.__dungeon && document.querySelector('#msg').hidden")
    js = page.evaluate
    def until(expr, limit=40):
        t = time.time()
        while time.time() - t < limit:
            if js(expr): return True
            time.sleep(0.1)
        return False
    def frames(): js("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))")
    def key(k): page.keyboard.press(k); frames()
    until("document.querySelector('#menu .mrow')"); js("document.querySelector('#menu .mrow').click()"); until("document.querySelector('.fam')"); js("document.querySelector('.fam').click()")
    until("window.__dungeon.state?.mode === 'field'"); frames()

    # ── 가방 ──
    js(BAG); frames()
    check("새로 얻은 물건 수가 가방 단추에 뜸", js("document.querySelector('.menus [data-panel=inv]').dataset.n") == "11")
    key("i"); ITEM = "[...document.querySelectorAll('#panelR .grid .item')].find(e => e.item.id === '%s')"
    check("새 물건에 점, 지금 낀 것보다 나은 것에 ▲", js("document.querySelectorAll('.grid .fresh').length") == 11 and js(f"!!({ITEM % 'a1'}).querySelector('.bt')") and js(f"!({ITEM % 's1'}).querySelector('.lk')"))
    if os.environ.get("SHOT"): time.sleep(1.5); page.screenshot(path=os.environ["SHOT"])
    js(f"({ITEM % 's2'}).dispatchEvent(new PointerEvent('pointerdown', {{ button: 2, bubbles: true }}))"); frames()
    check("오른쪽 클릭으로 잠그면 자물쇠가 붙음", js("window.__dungeon.state.gear.bag.find(p => p.id === 's2').lock") is True and js(f"!!({ITEM % 's2'}).querySelector('.lk')"))
    js(f"({ITEM % 's1'}).dispatchEvent(new PointerEvent('pointerdown', {{ button: 0, shiftKey: true, bubbles: true }}))"); frames()
    check("Shift+클릭으로 바로 강화", js("window.__dungeon.state.gear.bag.find(p => p.id === 's1').up") == 1, js("[window.__dungeon.state.gear.bag, window.__dungeon.state.materials, window.__dungeon.state.credit]"))
    first = lambda: js("document.querySelector('#panelR .grid .item').item.id")
    a = first(); js("document.querySelector('.bagbar button').click()"); frames(); c = first()
    check("줄 세우기: 들어온 차례 → 등급 높은 것부터, 고른 것을 기억함", a == 'n1' and c == 'a2' and js("JSON.parse(localStorage.getItem('dungeon.opt')).bagSort") == 'grade', (a, c))
    fam = js("window.__dungeon.state.gear.arm.family"); js("document.querySelector('.bagbar .wear').click()"); frames()
    check("더 좋은 부품을 한 번에 끼우고 팔 계열은 그대로", js("window.__dungeon.state.gear.arm.id") == 'a1' and js("window.__dungeon.state.gear.arm.family") == fam)
    js("document.querySelector('.merge .all').click()"); frames()
    check("한 번에 모두 합성하되 잠근 것은 남김", js("window.__dungeon.state.gear.bag.filter(p => ['n1','n2','n3'].includes(p.id)).length") == 0 and js("window.__dungeon.state.gear.bag.some(p => p.id === 's5')"))
    key("i"); check("가방을 닫으면 새 물건 표시가 사라짐", until("document.querySelector('.menus [data-panel=inv]').dataset.n === '0'", 10))

    check("콘솔 오류 없음", not errs, errs[:3])
    b.close()
sys.exit(1 if fails else 0)
