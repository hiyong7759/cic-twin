"""던전 말풍선 검사(FLD-13) — 할 말이 있는 사람에게만 「…」이 뜨고, 바라보면 말하고, 눈을 돌리면 사라지는지 세 가지 보기(뒤따라가기·위에서 마우스·위에서 컨트롤러)로 본다.
존재 이유: 누구를 바라보는지는 화면 자리로 정해져 규칙 검사(dungeon_test.mjs)로는 고장을 모른다.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/dungeon_talk_test.py [캡처 폴더]   (실패하면 0 아닌 값으로 끝남. 캡처 폴더를 주면 3D 까지 그려 찍는다)
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from dungeon_soft import ARGS, LITE, SOFT

SHOT = Path(sys.argv[1]) if len(sys.argv) > 1 else None
fails = []
def check(name, ok, saw=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or saw is None else f"\n   (본 것) {saw}"))
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); page = b.new_page(viewport={"width": 1280, "height": 720}); page.set_default_timeout(60000)
    errs = []; page.on("pageerror", lambda e: errs.append(str(e)))
    if SOFT and not SHOT: page.add_init_script(LITE)
    page.add_init_script("""window.__pad = { connected: true, id: 'Xbox', axes: [0,0,0,0], buttons: Array.from({length:17}, () => ({pressed:false, value:0})) }; window.__usePad = false; navigator.getGamepads = () => window.__usePad ? [window.__pad] : [];
      localStorage.setItem('dungeon.first', '1');""")
    js = page.evaluate
    page.goto("http://localhost:8000/dungeon/"); page.wait_for_function("window.__dungeon && document.querySelector('#msg').hidden")
    page.wait_for_function("document.querySelector('#menu .mrow')"); js("document.querySelector('#menu .mrow').click()"); page.wait_for_function("document.querySelector('.fam')")
    js("[...document.querySelectorAll('.fam')].find(e => e.textContent.includes('날')).click()"); page.wait_for_function("window.__dungeon.state?.mode === 'field'")
    js("(async () => { const m = await import('/dungeon/engine/game.js'); window.__n = Object.fromEntries(m.npcSpots(window.__dungeon.ctx).map(n => [n.role, n])); })()")
    def wait(sec): js("s => new Promise(r => { let t = 0, q = performance.now(); const f = () => { const n = performance.now(); t += Math.min(0.1, (n - q) / 1000); q = n; t < s ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); })", sec)
    def put(dx, dy, extra="", role="쉼터"): js("([dx, dy, role]) => window.__dungeon.patch(s => { const n = window.__n[role]; s.runner.x = n.x + dx; s.runner.y = n.y + dy; " + extra + " return s; })", [dx, dy, role])
    def look(role, off=0.0): js("([role, off]) => { const D = window.__dungeon, R = D.state.runner, n = window.__n[role]; D.view.chase.yaw = Math.atan2(n.y - R.y, n.x - R.x) + off; D.view.chase.pitch = 0.12; }", [role, off])
    def seen(): return js("(() => { const q = s => document.querySelector('#talk ' + s), r = q('.say').getBoundingClientRect(); return { on: !document.querySelector('#talk').hidden && !q('.say').hidden, text: q('.say').innerText, btn: !q('button').hidden, dots: document.querySelectorAll('#talk .dots:not([hidden])').length, box: [r.left, r.top, r.right, r.bottom].map(Math.round) }; })()")
    def shot(name):
        if SHOT: SHOT.mkdir(parents=True, exist_ok=True); page.screenshot(path=str(SHOT / f"{name}.png"))
    LOW = "s.runner.hp = 40; s.runner.flasks = [1, 2];"

    # 뒤따라가는 시점
    put(3, -3.5, LOW); look("쉼터", 1.2); wait(1.2); a = seen(); look("쉼터", 0.12); wait(1.6); c = seen(); shot("chase")
    check("할 말이 있으면 「…」이 뜨고, 바라보지 않으면 말하지 않음", not a["on"], a)
    check("바라보면 그 사람이 말하고 쉬기 단추가 붙음", c["on"] and "하랑" in c["text"] and c["btn"], c)
    look("쉼터", 1.2); wait(0.5); d = seen(); wait(1.8); e = seen(); look("쉼터", 0.5); wait(0.3); f = seen()
    check("눈을 돌려도 잠깐 남았다가 사라지고, 들은 말의 「…」은 다시 뜨지 않음", d["on"] and not e["on"], (d, e, f))
    look("쉼터", 0.12); wait(1); page.keyboard.press("f"); wait(0.4); g = seen(); hp = js("window.__dungeon.state.runner.hp")
    check("F 로 쉬면 체력이 차고 대답함", hp > 40 and "채웠어" in g["text"] and not g["btn"], (hp, g))
    look("쉼터", 1.2); wait(2.2); look("쉼터", 0.12); wait(1); h = seen(); check("다 차 있으면 혼잣말만 함", h["on"] and not h["btn"] and "채웠어" not in h["text"], h)
    put(7, -9, LOW); look("쉼터", 0.05); wait(1.2); i = seen(); check("8 m 밖에서는 말하지 않음", not i["on"], i)
    put(3, -3.5, LOW); look("쉼터", 0.12); wait(1); page.keyboard.press("i"); wait(0.3); j = seen(); page.keyboard.press("i"); check("창을 열면 말풍선이 비켜남", not j["on"], j)

    # 위에서 보는 시점: 마우스, 컨트롤러
    page.keyboard.press("v"); put(4, 0, LOW); page.mouse.move(640, 60); wait(3.5); k = seen()
    x, y = js("(() => { const n = window.__n['쉼터'], p = window.__dungeon.view.toScreen(n.x, n.y, 1); return [p[0], p[1]]; })()"); page.mouse.move(x, y); wait(1.2); m = seen(); shot("top")
    check("위에서 보는 시점: 마우스를 올린 사람이 말함", not k["on"] and m["on"] and "하랑" in m["text"] and m["btn"], (k, m))
    check("말풍선이 화면 안에 있음", all(q["box"][0] >= 0 and q["box"][1] >= 0 and q["box"][2] <= 1280 and q["box"][3] <= 720 for q in (c, m)), (c["box"], m["box"]))
    page.mouse.move(640, 60); wait(2); js("window.__usePad = true; window.__pad.buttons[8].pressed = false; window.__pad.axes[2] = 1"); wait(0.6); n0 = seen(); js("window.__pad.axes[2] = -1"); wait(1.2); n1 = seen()
    js("window.__pad.buttons[0] = { pressed: true, value: 1 }"); wait(0.3); js("window.__pad.buttons[0] = { pressed: false, value: 0 }"); wait(0.4); hp = js("window.__dungeon.state.runner.hp")
    check("컨트롤러: 가리킨 쪽의 사람이 말하고 A 로 쉼", n1["on"] and "하랑" in n1["text"] and hp > 40, (n0, n1, hp))
    check("화면 오류 없음", not errs, errs); b.close()
sys.exit(1 if fails else 0)
