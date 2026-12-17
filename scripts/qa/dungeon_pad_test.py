"""던전(/dungeon) 컨트롤러 조작 검사 — 가짜 Xbox 패드를 꽂아 이동·구르기·가방 열기·창 안 커서(끌어 놓기)·도움말을 확인한다.
존재 이유: 패드 조작은 사람이 매번 패드를 잡아 보지 않으면 고장을 모른다. 표준 매핑을 흉내 낸 가짜 패드로 같은 동작을 자동 검사한다.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/dungeon_pad_test.py   (실패하면 0 아닌 값으로 끝남)
"""
import sys, time
from playwright.sync_api import sync_playwright

URL = "http://localhost:8000/dungeon/"
fails = []

def check(name, ok):
    print(("✓ " if ok else "✗ ") + name)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    page = b.new_page(viewport={"width": 1600, "height": 900})
    errs = []; page.on("pageerror", lambda e: errs.append(str(e)))
    page.add_init_script("""
      window.__pad = { connected: true, axes: [0,0,0,0], buttons: Array.from({length:17}, () => ({pressed:false, value:0})) };
      navigator.getGamepads = () => [window.__pad];
      localStorage.removeItem('dungeon.save');
    """)
    page.goto(URL, timeout=180000)
    page.wait_for_function("window.__dungeon && document.querySelector('#msg').hidden", timeout=180000)
    press = lambda i, t=0.35: (page.evaluate(f"window.__pad.buttons[{i}].pressed=true"), time.sleep(t), page.evaluate(f"window.__pad.buttons[{i}].pressed=false"), time.sleep(0.3))
    if page.evaluate("!window.__dungeon.state"): press(0, 0.5); time.sleep(1)
    check("A 로 시작 창의 첫 팔 부품 고르기", page.evaluate("!!window.__dungeon.state"))
    pos = lambda: page.evaluate("(()=>{const r=window.__dungeon.state.runner;return [r.x,r.y]})()")
    p0 = pos(); page.evaluate("window.__pad.axes=[1,0,0,0]"); time.sleep(1.5); page.evaluate("window.__pad.axes=[0,0,0,0]"); p1 = pos()
    check("왼쪽 스틱으로 이동", p1[0] - p0[0] > 3)
    # 구르기: B 를 누르고 바로 위쪽으로 — 구르는 동안 이동량이 걷기보다 크다
    p0 = pos(); page.evaluate("window.__pad.axes=[0,-1,0,0]"); press(1, 0.15); time.sleep(0.5); page.evaluate("window.__pad.axes=[0,0,0,0]"); p1 = pos()
    check("B 로 구르기(걷기보다 멀리 감)", ((p1[0]-p0[0])**2 + (p1[1]-p0[1])**2) ** 0.5 > 3.2)
    # 가방 + 커서로 부품 끼우기(끌어 놓기)
    page.evaluate("() => window.__dungeon.patch(st => { st.gear.skin = null; st.gear.bag.push({id:'t1', slot:'skin', grade:1, up:0, chips:[], w:2, h:2}); return st; })")
    press(12, 0.4); time.sleep(0.6)
    check("방향키 ↑ 로 가방 열림 + 커서 표시", page.evaluate("!document.querySelector('#panelR').hidden && !document.querySelector('#padcur').hidden"))
    def goto(t):
        for _ in range(70):
            cx, cy = page.evaluate("[parseFloat(document.querySelector('#padcur').style.left), parseFloat(document.querySelector('#padcur').style.top)]")
            dx, dy = t[0]-cx, t[1]-cy
            if abs(dx) < 8 and abs(dy) < 8: break
            page.evaluate(f"window.__pad.axes=[{max(-1,min(1,dx/60))},{max(-1,min(1,dy/60))},0,0]"); time.sleep(0.1)
        page.evaluate("window.__pad.axes=[0,0,0,0]"); time.sleep(0.2)
    item = page.evaluate("(()=>{const es=[...document.querySelectorAll('#panelR .item')].map(e=>e.getBoundingClientRect()).filter(b=>b.y>360); if(!es.length) return null; const b=es[0]; return [b.x+b.width/2,b.y+b.height/2];})()")
    check("가방에 부품이 보임", item is not None)
    if item:
        goto(item); check("커서를 올리면 설명이 뜸", page.evaluate("!document.querySelector('#tip').hidden"))
        page.evaluate("window.__pad.buttons[0].pressed=true"); time.sleep(0.3)
        goto(page.evaluate("(()=>{const b=document.querySelector('.eq[data-slot=skin]').getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2];})()"))
        check("끌면 맞는 칸이 하이라이트", page.evaluate("!!document.querySelector('.eq.drop')"))
        page.evaluate("window.__pad.buttons[0].pressed=false"); time.sleep(0.8)
        check("A 를 놓으면 부품이 끼워짐", page.evaluate("!!window.__dungeon.state.gear.skin"))
    press(1, 0.3); time.sleep(0.5)
    check("B 로 창 닫힘", page.evaluate("document.querySelector('#panelR').hidden && document.querySelector('#panelL').hidden"))
    page.keyboard.press("KeyH"); time.sleep(0.8)
    check("H 로 도움말 열림(설명서 표)", page.evaluate("document.querySelector('#panelL').textContent.includes('구르기')"))
    check("콘솔 오류 없음", not errs)
    if errs: print(errs[:3])
    b.close()
sys.exit(1 if fails else 0)
