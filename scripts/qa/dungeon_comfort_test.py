"""던전(/dungeon) 편의 기능 검사 — 가방 정리(새 물건 표시·잠그기·줄 세우기·한 번에 끼우기·한 번에 합성) 등 큰 게임이면 당연한 것들이 되는지 본다.
존재 이유: 이런 것은 규칙이 아니라 화면 쪽 기능이라 규칙 검사(dungeon_test.mjs)로는 고장을 모른다(사용자 2026-12-23 "일반 게임 수준으로 편의기능 계속 개선해").
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/dungeon_comfort_test.py   (실패하면 0 아닌 값으로 끝남)
"""
import json, os, sys, time
from playwright.sync_api import sync_playwright
from dungeon_soft import ARGS, LITE, SOFT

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
    soft = SOFT
    b = p.chromium.launch(args=ARGS)
    page = b.new_page(viewport={"width": 1440, "height": 810}); page.set_default_timeout(180000)
    errs = []; page.on("pageerror", lambda e: errs.append(str(e)))
    if soft: page.add_init_script(LITE)
    page.add_init_script("navigator.getGamepads = () => [];")   # 이 컴퓨터에 진짜 컨트롤러가 이어져 있으면 그 신호에 화면이 컨트롤러용으로 바뀌어 검사가 어긋난다
    page.add_init_script("if (!sessionStorage.qa) { sessionStorage.qa = 1; localStorage.clear(); } localStorage.setItem('dungeon.view', 'top');")
    # 켜고 끄기에 빈 값을 넘기면 매 장면 켜졌다 꺼진다(처음 안내 카드가 그렇게 깜빡였다) — 검사 내내 그런 호출을 모은다
    page.add_init_script("window.__bad = []; { const T = DOMTokenList.prototype.toggle; DOMTokenList.prototype.toggle = function (c, ...a) { if (a.length && typeof a[0] !== 'boolean' && window.__bad.length < 5) window.__bad.push(c + ' ' + a[0]); return T.call(this, c, ...a); }; }")
    page.goto(URL); page.wait_for_function("window.__dungeon && (document.querySelector('#msg').hidden || document.querySelector('#msg.bad'))")
    if page.query_selector("#msg.bad"): print("✗ 게임을 불러오지 못함:", page.inner_text("#msg .lt")); sys.exit(1)
    js = page.evaluate
    def until(expr, limit=40):
        t = time.time(); limit *= 8 if soft else 1   # 그래픽 장치가 없으면 한 장에 몇 초씩 걸린다
        while time.time() - t < limit:
            if js(expr): return True
            time.sleep(0.1)
        return False
    def frames(): js("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))")
    def key(k): page.keyboard.press(k); frames()
    def resize_to(to):   # 화면 크기를 바꾸고, 게임이 새 크기로 배치를 마칠 때까지 기다린다. 느린 컴퓨터에서는 0.4초 뒤에도 옛 배치라, 잘리지 않는 화면을 잘렸다고 쟀다(2026-12-29 재현: 바꾼 직후 -31, 배치 뒤 +46)
        if to == page.viewport_size: return
        js("window.__sized = false; addEventListener('resize', () => { window.__sized = true; }, { once: true })"); page.set_viewport_size(to); until("window.__sized"); frames()
    def game_wait(sec):   # 게임 속 시간이 sec 초 흐를 때까지. 게임은 한 장에 0.1초까지만 나아가므로, 느린 곳에서 실제 초로 기다리면 카메라가 아직 옮겨 가는 중이다(dungeon_view_test.py 의 run 과 같다)
        page.evaluate("s => new Promise(r => { let t = 0, q = performance.now(); const f = () => { const n = performance.now(); t += Math.min(0.1, (n - q) / 1000); q = n; t < s ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); })", sec)
    until("document.querySelector('#menu .mrow')"); shade = lambda: js("getComputedStyle(document.querySelector('#shades i')).backgroundColor")
    dim = shade(); page.keyboard.press("ArrowRight"); page.keyboard.press("ArrowRight"); check("처음 켜면 「처음 맞추기」가 뜨고 밝기 무늬가 바로 달라짐", js("document.querySelector('#menu h2').textContent") == "처음 맞추기" and shade() != dim, (dim, shade()))
    if os.environ.get("SHOT15"): time.sleep(1); page.screenshot(path=os.environ["SHOT15"])
    page.keyboard.press("ArrowLeft"); page.keyboard.press("ArrowLeft"); page.keyboard.press("Enter"); check("어느 줄에서든 Enter 로 바로 첫 화면", until("document.querySelector('#menu .logo')", 5) and js("JSON.parse(localStorage.getItem('dungeon.opt')).bright") == 100)
    js("document.querySelector('#menu .mrow').click()"); until("document.querySelector('.fam')"); js("document.querySelector('.fam').click()")
    # 처음 안내: 해 볼 때까지 깜빡임 없이 남고, 하면 체크하고 넘어간다
    card = lambda: js("(() => { const c = document.querySelector('#coach'); return [!c.hidden && getComputedStyle(c).visibility === 'visible', c.textContent, c.classList.contains('did')]; })()")
    until("window.__dungeon.state?.mode === 'field' && !document.querySelector('#coach').hidden", 20); time.sleep(0.5); stay = []
    for _ in range(25): stay.append(card()[0]); time.sleep(0.12)
    c0 = card(); at0 = js("[window.__dungeon.state.runner.x, window.__dungeon.state.runner.y]"); page.keyboard.down("w"); page.keyboard.down("d"); did = until("document.querySelector('#coach').classList.contains('did')", 12); page.keyboard.up("w"); page.keyboard.up("d")
    check("처음 안내가 걸어 볼 때까지 깜빡임 없이 남고, 걸으면 체크함", all(stay) and "움직이기" in c0[1] and not c0[2] and did, [stay.count(False), c0, did]); page.evaluate("([x, y]) => window.__dungeon.patch(s => { s.runner.x = x; s.runner.y = y; return s; })", at0)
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

    # ── 싸움 중 알림 ──
    seen = js("(() => { for (const t of ['keydown', 'keyup', 'keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code: 'KeyQ', key: 'q' })); return [...document.querySelectorAll('#toasts div')].map(e => e.textContent).filter(t => t.includes('안전지대')); })()")   # 안내는 2.6초 뒤 사라지므로 그 자리에서 읽는다
    check("같은 알림은 쌓지 않고 몇 번인지 셈", len(seen) == 1 and "×2" in seen[0], seen)
    key("Escape"); js("[...document.querySelectorAll('#menu .mrow')].find(e => e.textContent.includes('지난 알림')).click()"); frames()
    check("멈춤 메뉴에서 지난 알림을 다시 봄", "안전지대" in js("document.querySelector('.loglist').textContent")); key("Escape"); key("Escape"); frames()
    js("window.__dungeon.act({ t: 'quick', tier: 1 })"); until("window.__dungeon.state.mode === 'rift'"); time.sleep(0.5)
    # 폭주 30초마다 카드 창이 뜬다. 빠른 컴퓨터에서는 이 구간이 끝나기 전에 떠서 뒤의 누르기를 막으므로, 나갈 때까지 판의 시계를 앞쪽에 묶어 둔다
    js("window.__pin = setInterval(() => { const D = window.__dungeon, r = D.state?.run; if (!r) return clearInterval(window.__pin); if (r.phase === 'fight' && r.time > 300) D.patch(s => { s.run.time = 100; return s; }); }, 500)")
    HOLD = "window.__dungeon.patch(st => { const R = st.runner; R.hp = 1e6; R.x = 0; R.y = 0; st.cb.shots = []; %s; return st; })"
    until("window.__dungeon.state.cb.mobs.length > 0")
    js(HOLD % "R.roll = 4; R.rdx = R.rdy = 0"); page.keyboard.press("Space")
    check("구르는 중에 조금 일찍 누른 구르기도 나감", until("window.__dungeon.state.runner.roll > 4", 5))
    until("window.__dungeon.state.runner.roll === 0", 10)
    js(HOLD % "const id = Object.keys(window.__dungeon.ctx.skills).find(k => k !== '기본 공격' && window.__dungeon.ctx.skills[k]['마나'] > 0 && window.__dungeon.ctx.skills[k]['모양'] === '둘레'); st.skills[id] = { level: 1, xp: 0 }; st.equipped = [id, ...st.equipped.filter(x => x !== id)]; window.__sk = id; R.mp = 60; R.cds[id] = 3"); frames()
    js("window.__no = 0; new MutationObserver(() => { if (document.querySelector('#skillBar .slot.no')) window.__no = 1; }).observe(document.querySelector('#skillBar'), { subtree: true, attributes: true })")
    page.mouse.move(700, 300); page.mouse.click(700, 300, button="right")
    check("조금 일찍 톡 누른 스킬도 나감", until("window.__dungeon.state.runner.cds[window.__sk] > 3", 3))
    page.mouse.click(700, 300, button="right"); check("아직 못 쓰는 스킬을 누르면 칸이 움찔함", until("window.__no === 1", 3))
    until("window.__dungeon.state.cb.mobs.some(m => !m.sealed && !m.weak)", 20); js(HOLD % "const m = st.cb.mobs.find(q => !q.sealed && !q.weak) || st.cb.mobs[0]; m.x = 0.8; m.y = 0; m.cd = 0; R.iframe = 0; const e = st.cb.mobs.find(q => q !== m); if (e) { e.elite = true; e.x = 15; e.y = 0; }")
    check("맞으면 때린 쪽을 가리킴", until("document.querySelector('#hits i')", 15))
    until("window.__dungeon.state.cb.mobs.some(m => !m.sealed && !m.weak)", 20); js(HOLD % "const e = structuredClone(st.cb.mobs.find(q => !q.sealed && !q.weak) || st.cb.mobs[0]); e.id = 'qe'; e.elite = true; e.hp = e.max = 1e6; e.sealed = e.weak = false; e.x = 0; e.y = -13; st.cb.mobs.push(e)")
    check("화면 밖 엘리트를 가장자리 화살표가 가리킴", until("document.querySelector('#edges i')", 5), js("[...document.querySelectorAll('#edges i')].length"))
    js(HOLD % "R.hp = 5; R.heal = []; R.flasks = [3, 3]"); check("체력이 낮고 물약이 있으면 물약 칸이 부름", until("document.querySelector('#flask0').classList.contains('need')", 3))
    if os.environ.get("SHOT2"): js(HOLD % "R.hp = 30; const m = st.cb.mobs.find(q => !q.sealed && !q.weak) || st.cb.mobs[0]; m.x = 0.8; m.y = 0.5; m.cd = 0"); until("document.querySelector('#hits i')", 10); page.screenshot(path=os.environ["SHOT2"])

    # ── 조작·접근성 설정 ──
    ROW = "[...document.querySelectorAll('#menu .mrow')].find(e => e.querySelector('.mname').textContent === '%s')"
    def tab(name):
        key("Escape"); js("[...document.querySelectorAll('#menu .mrow')].find(e => e.textContent.startsWith('설정')).click()"); js(f"[...document.querySelectorAll('#menu .mtabs button')].find(e => e.textContent === '{name}').click()"); frames()
    def leave(): key("Escape"); key("Escape"); frames()
    js("window.__dungeon.patch(st => { st.runner.hp = 1e6; return st; })"); js("window.__dungeon.act({ t: 'leave' })"); until("window.__dungeon.state.mode === 'field'"); time.sleep(0.5)
    tab("키·단추"); most = js("(() => { const T = [...document.querySelectorAll('#menu .mtabs button')].map(b => b.textContent), out = {}; for (const n of T) { [...document.querySelectorAll('#menu .mtabs button')].find(b => b.textContent === n).click(); out[n] = document.querySelectorAll('#menu .mrow').length; } return out; })()")
    check("설정은 갈래마다 열두 줄을 넘지 않고, 키 바꾸기는 따로 있음", len(most) == 6 and all(v <= 12 for k, v in most.items() if k != "키·단추") and js("document.querySelector('#menu .mrow .mname').textContent") == "앞으로", most)
    js(f"({ROW % '앞으로'}).click()"); key("z")
    check("이동 키도 바꿀 수 있음", js(f"({ROW % '앞으로'}).textContent").endswith("Z"), js(f"({ROW % '앞으로'}).textContent"))
    js(f"({ROW % '가방'}).click()"); key("b"); js(f"({ROW % '큰 지도'}).click()"); key("Tab"); js("[...document.querySelectorAll('#menu .mtabs button')].find(e => e.textContent === '조작').click()"); frames(); js(f"({ROW % '걷기 단추'}).querySelectorAll('button')[1].click()")
    if os.environ.get("SHOT3"): page.screenshot(path=os.environ["SHOT3"])
    leave(); y = js("window.__dungeon.state.runner.y"); page.keyboard.down("z"); moved = until(f"window.__dungeon.state.runner.y > {y} + 0.5", 8); page.keyboard.up("z")
    check("바꾼 키로 걷고, 바꾼 키로 가방이 열림", moved and (key("b") or js("!document.querySelector('#panelR').hidden")), moved)
    check("화면의 키 표시도 바뀐 키로 나옴", js("document.querySelector('.menus [data-panel=inv] .kc').textContent") == "B"); key("b")
    key("Shift"); MV = "window.__dungeon.state.runner.moving"; page.keyboard.down("z"); until(f"{MV} > 0", 5); time.sleep(0.4); slow = js(MV); page.keyboard.up("z"); until(f"!{MV}", 5); key("Shift"); page.keyboard.down("z"); until(f"{MV} > 3", 5); fast = js(MV); page.keyboard.up("z")
    check("걷기를 누를 때마다 바꾸게 둘 수 있음", 0 < slow < 3 < fast, (slow, fast))
    tab("화면"); js(f"({ROW % '적·위험 표시 색'}).querySelectorAll('button')[1].click()"); check("적·위험 표시 색을 바꾸면 화면에도 먹음", js("getComputedStyle(document.documentElement).getPropertyValue('--foe')") == '#ffe600' and js("window.__dungeon.view.instances.tele.material.uniforms.core.value.getHex()") == 0xffc400)
    if os.environ.get("SHOT4"):
        leave(); js("window.__dungeon.act({ t: 'quick', tier: 5 })"); until("window.__dungeon.state.cb.mobs.length > 12", 60); time.sleep(3); page.screenshot(path=os.environ["SHOT4"]); js("window.__dungeon.act({ t: 'leave' })"); time.sleep(1); tab("화면")
    leave()
    tab("키·단추"); js("[...document.querySelectorAll('#menu .mrow')].find(e => e.textContent.includes('처음 값으로')).click()"); check("처음 값으로 되돌리면 키도 돌아옴", js(f"({ROW % '앞으로'}).textContent").endswith("W")); leave()

    # ── 길 찾기와 처음 안내 ──
    V = "window.__dungeon.view"
    js("window.__dungeon.act({ t: 'leave' })"); frames(); leave() if js("!document.querySelector('#menu').hidden") else None
    check("가까운 문까지 걸어갈 길이 나옴", until(f"{V}.way.path && {V}.way.len > 1", 20))
    bad = js("(() => { const { view, ctx } = window.__dungeon, L = view.way.path.slice(1); let n = 0; for (let i = 0; i + 1 < L.length; i++) for (let t = 0; t < 1; t += 0.05) if (ctx.city.solid(L[i][0] + (L[i + 1][0] - L[i][0]) * t, L[i][1] + (L[i + 1][1] - L[i][1]) * t)) n++; return n; })()")
    check("길이 벽을 지나지 않음", bad == 0, bad)
    key("Tab"); frames(); frames(); box = js(f"{V}.mapBox"); far = js("(() => { const { state, view, ctx } = window.__dungeon, R = state.runner; for (let r = 60; r < 200; r += 7) for (let a = 0; a < 6.28; a += 0.4) { const x = R.x + Math.cos(a) * r, y = R.y + Math.sin(a) * r; if (Math.abs(x) < 380 && Math.abs(y) < 380 && ctx.city.open(x, y, 2) && !view.mapRifts.some((g) => { const b = view.mapBox, k = b.W / b.span; return Math.hypot(b.ox + b.W / 2 + (x - b.mid[0]) * k - g.x, b.oy + b.W / 2 - (y - b.mid[1]) * k - g.y) < 24; })) return [x, y]; } })()")
    k = box["W"] / box["span"]; px, py = box["ox"] + box["W"] / 2 + far[0] * k, box["oy"] + box["W"] / 2 - far[1] * k
    page.mouse.click(px, py); m = js(f"{V}.mark")
    check("큰 지도에서 누른 곳이 찍힘", bool(m) and abs(m["x"] - far[0]) < 2 and abs(m["y"] - far[1]) < 2, (m, far))
    check("찍은 곳까지 길이 나옴", until(f"{V}.way.path && {V}.way.key.startsWith('표시')", 20))
    page.mouse.move(px, py); page.mouse.wheel(0, -300); frames(); frames(); at = js(f"{V}.mapAt({px}, {py})")
    check("휠로 당겨도 가리킨 곳이 그 자리에 있음", js(f"{V}.mapZ") > 1 and abs(at[0] - far[0]) < 2 and abs(at[1] - far[1]) < 2, at)
    if os.environ.get("SHOT5"): page.screenshot(path=os.environ["SHOT5"])
    c0 = js(f"[{V}.mapC, {V}.mark, {V}.mapZ, {V}.mapBox]"); page.mouse.move(px, py); page.mouse.down(); page.mouse.move(px - 20, py + 12); page.mouse.move(px - 40, py + 25); c1 = js(f"[{V}.mapC, {V}.mark]"); page.mouse.up(); q = c0[3]["span"] / c0[3]["W"]
    check("당겨 본 지도를 끌면 그만큼 옮겨지고, 표시는 찍히지 않음", abs(c1[0][0] - c0[0][0] - 40 * q) < 1 and abs(c1[0][1] - c0[0][1] - 25 * q) < 1 and js(f"{V}.mark") == c0[1], (c0[:3], c1))
    key("Escape"); shut = js(f"[{V}.bigMap, document.querySelector('#menu').hidden]"); key("Tab"); frames(); frames(); over = js(f"{V}.mapNames.filter((a, i, L) => L.some((b, j) => j > i && Math.abs(a[0] - b[0]) < a[2] + b[2] - 8 && Math.abs(a[1] - b[1]) < 12)).length")
    check("Esc 는 메뉴보다 먼저 큰 지도를 닫고, 문 이름은 서로 겹치지 않음", shut == [False, True] and over == 0, (shut, over))
    key("Tab"); frames(); frames()
    if os.environ.get("SHOT6"): page.screenshot(path=os.environ["SHOT6"])
    js(f"window.__dungeon.patch(st => {{ st.runner.x = {far[0]}; st.runner.y = {far[1]}; return st; }})")
    check("도착하면 표시가 지워짐", until(f"!{V}.mark", 10))
    check("처음 안내가 한 번 떴음", "city" in js("localStorage.getItem('dungeon.coach') || ''"), js("localStorage.getItem('dungeon.coach')"))

    # ── 줍기·작은 지도·계속 달리기 ──
    DROP = """window.__dungeon.patch(st => { const R = st.runner, a = st.gear.arm; st.ground = [[0, 0.6], [1, 0.9], [2, 1.2], [0, 0.3]].map(([g, d], i) => ({ id: 'h' + i, kind: 'item', item: { ...structuredClone(a), id: 'hi' + i, grade: g, up: 0, kind: 'part', chips: [] }, x: R.x + d, y: R.y, where: st.mode })); return st; })"""
    js(DROP); frames(); R = js(f"{V}.labelRects.filter(r => r.id.startsWith('h')).map(r => [r.x0, r.x1, r.t0, r.t1])")
    lap = sum(1 for i in range(len(R)) for j in range(i) if R[i][0] < R[j][1] - 7 and R[i][1] > R[j][0] + 7 and R[i][2] < R[j][3] - 4 and R[i][3] > R[j][2] + 4)
    check("겹친 자리에 떨어진 장비 넷의 이름표가 서로 겹치지 않음", len(R) == 4 and lap == 0, R)
    if os.environ.get("SHOT9"): page.screenshot(path=os.environ["SHOT9"])
    tab("표시"); js(f"({ROW % '떨어진 장비 이름표'}).querySelectorAll('button')[1].click()"); js(f"({ROW % '작은 지도 방향'}).querySelectorAll('button')[1].click()"); leave()
    check("마법 이상만 보이게 거름", js(f"{V}.labelRects.filter(r => r.id.startsWith('h')).length") == 2 and js(f"{V}.mapN") is True)
    page.keyboard.down("f"); left = until("window.__dungeon.state.ground.length === 2", 10); time.sleep(0.8); page.keyboard.up("f")
    check("줍기 단추를 누르고 있으면 보이는 것만 이어서 주움", left and js("window.__dungeon.state.ground.every(d => d.item.grade === 0)"), js("window.__dungeon.state.ground.length"))
    key("x"); go = until(f"{MV} > 3", 5); key("d"); stop = until(f"!{MV}", 5); check("계속 달리기: 손을 떼도 달리고 이동 키를 누르면 멈춤", go and stop, (go, stop))

    # ── 차림 세트·나란히 견주기·스킬 창에서 넣기 ──
    js("""window.__dungeon.patch(st => { st.ground = []; st.sets = null; st.mode = 'field'; for (const k of Object.keys(window.__dungeon.ctx.skills).filter(k => k !== '기본 공격').slice(0, 3)) st.skills[k] = st.skills[k] || { level: 1, xp: 0 }; st.equipped = []; st.gear.bag.push({ id: 'zz', slot: 'arm', family: '날', grade: 1, up: 0, chips: [] }); return st; })"""); key("i")
    A = js("window.__dungeon.state.gear.arm.id"); SET = "document.querySelectorAll('.sets button')[%d].click()"
    js(SET % 0); js(f"({ITEM % 'zz'}).dispatchEvent(new MouseEvent('mouseenter'))"); frames()
    tip = js("(() => { const a = document.querySelector('#tip'), b = document.querySelector('#tip2'), r = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return [a.hidden, b.hidden, b.textContent.startsWith('지금 낀 것'), q.right <= r.left || r.right <= q.left]; })()")
    check("가방 부품을 가리키면 지금 낀 것이 옆에 나란히 뜸", tip == [False, False, True, True], tip)
    check("설명 속 낱말의 뜻이 아래에 붙음", js("[...document.querySelectorAll('#tip .words dt')].some(e => e.textContent === '강도') && !document.querySelector('#tip2 .words')"), js("document.querySelector('#tip').textContent"))
    check("강화하면 될 값을 미리 보임", "강화하면 강도" in js("document.querySelector('#tip').textContent") and "→" in js("document.querySelector('#tip').textContent"), js("document.querySelector('#tip').textContent"))
    check("강화 안내의 키가 이동 키로 잘못 보이지 않음", js("[...document.querySelectorAll('#tip .bd div')].some(e => e.textContent.startsWith('Shift+클릭 강화'))"), js("document.querySelector('#tip').textContent"))
    over = js("(() => { const a = document.querySelector('#gains').getBoundingClientRect(), b = document.querySelector('#panelR').getBoundingClientRect(); return a.width > 0 && a.right > b.left; })()"); check("주운 물건 알림이 가방을 가리지 않음", not over)
    if os.environ.get("SHOT11"): page.screenshot(path=os.environ["SHOT11"])
    low = js("(() => { const p = document.querySelector('#panelR'), b = document.querySelector('#panelR .currency').getBoundingClientRect(), g = document.querySelector('#panelR .grid').getBoundingClientRect(); return [b.bottom - p.getBoundingClientRect().bottom, document.querySelector('#panelR .merge')?.offsetHeight || 0, g.height]; })()"); check("가방 재화 줄이 창 안에 다 보임", low[0] <= 0, low)
    js("window.__dungeon.act({ t: 'fit', item: 'zz' })"); js(SET % 1); js(SET % 0); a = js("window.__dungeon.state.gear.arm.id"); js(SET % 1); b2 = js("window.__dungeon.state.gear.arm.id")
    check("세트에 담고 한 번에 갈아입음", a == A and b2 == 'zz' and js("document.querySelectorAll('.sets button')[1].classList.contains('on')"), (A, a, b2))
    key("i"); key("k"); SK = "[...document.querySelectorAll('.skrow.can')]"
    ids = js(f"{SK}.map(e => e.dataset.skill)"); js(f"{SK}[0].click()"); on = js("window.__dungeon.state.equipped.slice()"); js(f"document.querySelector('.skrow[data-skill=\"{ids[0]}\"]').click()"); off = js("window.__dungeon.state.equipped.length")
    check("스킬 창에서 누르면 칸에 들어가고 다시 누르면 빠짐", on == [ids[0]] and off == 0, (ids, on, off))
    page.hover(f'.skrow[data-skill="{ids[1]}"]'); key("q"); check("스킬을 가리키고 Q 를 누르면 들어감", js("window.__dungeon.state.equipped").count(ids[1]) == 1); page.mouse.move(700, 300)
    if os.environ.get("SHOT12"): page.screenshot(path=os.environ["SHOT12"])
    key("k")

    # ── 합성 미리 보기·도움말 찾기 ──
    js("window.__dungeon.patch(st => { st.gear.bag.push(...[0, 3, 1].map((up, i) => ({ id: 'mm' + i, slot: 'nerve', family: null, grade: 0, up, chips: [] }))); return st; })"); key("i")
    js("[...document.querySelectorAll('.merge button')].find(b => b.textContent.startsWith('신경')).dispatchEvent(new MouseEvent('mouseenter'))"); tip = js("document.querySelector('#tip').textContent")
    check("합성 단추를 가리키면 나올 물건이 보임", "합성하면" in tip and "강화 +3" in tip and "쓰는 것" in tip, tip); low = js("document.querySelector('#panelR .currency').getBoundingClientRect().bottom - document.querySelector('#panelR').getBoundingClientRect().bottom"); js("document.querySelector('#panelR').scrollTop = 9999"); lap = js("document.querySelector('.merge').getBoundingClientRect().bottom - document.querySelector('#panelR .cur').getBoundingClientRect().top"); check("합성 줄이 있어도 재화 줄이 다 보이고 서로 덮지 않음", low <= 14 and lap <= 0, (low, lap)); key("i")
    key("h"); at0 = js("[window.__dungeon.state.runner.x, window.__dungeon.state.runner.y]"); page.click(".hq"); page.keyboard.type("wasd"); frames(); hit = js("[...document.querySelectorAll('.helplist .mrow b')].map(e => e.textContent)"); page.fill(".hq", "차림세트"); frames(); hit2 = js("[...document.querySelectorAll('.helplist .mrow b')].map(e => e.textContent)")
    check("도움말에서 낱말로 찾고, 쓰는 동안 러너가 움직이지 않음", len(hit) < 10 and hit2 == ["차림 세트"] and at0 == js("[window.__dungeon.state.runner.x, window.__dungeon.state.runner.y]"), (hit, hit2))
    key("Escape"); wiped = js("[document.querySelector('.hq').value, document.activeElement.className]"); key("Escape"); js("[...document.querySelectorAll('.hbar button')].find(b => b.textContent === '싸우기').click()"); g1 = js("[...document.querySelectorAll('.helplist .t')].map(e => e.textContent)"); js("document.querySelector('.hbar button').click()")
    check("Esc 는 글자를 먼저 지우고, 갈래를 고르면 그것만 보임", wiped == ["", "hq"] and g1 == ["싸우기"], (wiped, g1)); key("Escape")

    # ── 칩: 눌러 집고 부품을 눌러 꽂기, 꽂은 칩을 눌러 빼기 ──
    js("window.__dungeon.patch(st => { window.__ch = st.chips; st.chips = [...st.chips, { id: 'cp1', attr: '물', grade: 0, up: 0 }]; return st; })"); key("i"); ARM = "window.__dungeon.state.gear.arm.chips"; was_c = js(f"structuredClone({ARM})")
    page.click(".grid [data-id=cp1]"); frames(); hold1 = js("[!!document.querySelector('.held'), document.querySelector('.eq[data-slot=arm] .lbl').textContent, document.querySelector('.armhint')?.textContent || '']"); key("Escape"); hold2 = js("[!!document.querySelector('.held'), document.querySelector('#panelR').hidden]"); page.wait_for_timeout(400)
    page.click(".grid [data-id=cp1]"); frames(); page.click(".eq[data-slot=arm] .item"); frames(); on1 = js(f"[{ARM}.join(), !!document.querySelector('.eq[data-slot=arm] .sock[data-id=cp1]'), !!document.querySelector('.grid [data-id=cp1]')]"); page.wait_for_timeout(400)
    page.click(".eq[data-slot=arm] .sock"); frames(); off1 = js(f"[{ARM}.length, !!document.querySelector('.grid [data-id=cp1]')]")
    check("칩을 눌러 집고 부품을 누르면 꽂히고, 꽂은 칩을 누르면 빠짐", hold1[0] and "공격" in hold1[1] and "물 칩" in hold1[2] and hold2 == [False, False] and on1 == ["cp1", True, False] and off1 == [0, True], (hold1, hold2, on1, off1))
    js("a => window.__dungeon.patch(st => { st.chips = window.__ch; st.gear.arm.chips = a; return st; })", was_c); key("i")
    hp = js("window.__dungeon.state.runner.hp"); js("window.__dungeon.patch(st => { st.gear.skin = { id: 'hpx', slot: 'skin', family: null, grade: 0, up: 1, chips: [] }; st.grow = { ...st.grow, 버티기: 0 }; st.runner.hp = 9999; return st; })"); frames(); ln = js("document.querySelector('#lifeNum').textContent").split(" / "); check("체력 수가 최대보다 크게 보이지 않음", ln[0] == ln[1], ln); js("h => window.__dungeon.patch(st => { st.runner.hp = h; return st; })", hp)
    # ── 채울 수 있는 빈 스킬 칸을 알린다. 스킬 창을 열어 보면 거두고, 잠긴 칸은 언제 열리는지 말한다 ──
    SB = "[document.querySelector('.menus [data-panel=skills]').classList.contains('new'), document.body.classList.contains('slotdue')]"
    js("(() => { const D = window.__dungeon, s = D.state; window.__sk0 = JSON.stringify([s.skills, s.equipped, s.jobs, s.jobVar, s.rank]); const ids = Object.keys(D.ctx.skills).filter(k => k !== '기본 공격').slice(0, 5); D.patch(st => { st.skills = Object.fromEntries(ids.map(k => [k, { level: 1, xp: 0, xpBy: {} }])); st.equipped = ids.slice(0, 3); st.jobs = {}; st.rank = 0; return st; }); })()"); frames(); full = js(SB)
    js("window.__dungeon.patch(st => { st.equipped = st.equipped.slice(0, 2); return st; })"); frames(); due = js(SB); js("document.querySelector('#skillBar .slot[data-i=\"4\"]').dispatchEvent(new MouseEvent('mouseenter'))"); lt = js("document.querySelector('#tip').textContent"); js("document.querySelector('#skillBar .slot[data-i=\"4\"]').dispatchEvent(new MouseEvent('mouseleave'))"); key("k"); key("k"); saw = js(SB)
    check("넣을 스킬이 있는데 칸이 비면 알리고, 스킬 창을 보면 거두고, 잠긴 칸은 여는 법을 말함", full == [False, False] and due == [True, True] and saw == [False, False] and "러너 격" in lt and "직업 점수" in lt, (full, due, saw, lt))
    js("(() => { const [a, b, c, d, e] = JSON.parse(window.__sk0); window.__dungeon.patch(st => { st.skills = a; st.equipped = b; st.jobs = c; st.jobVar = d; st.rank = e; return st; }); })()")
    # ── 합성거리가 많을 때: 단추가 잘리지 않고, 한 번에 모두 하면 한 줄로 말하고 나온 것이 모두 빛난다 ──
    js("window.__mg0 = JSON.stringify([window.__dungeon.state.gear.bag, window.__dungeon.state.chips])"); js("window.__dungeon.patch(st => { st.gear.bag = Array.from({ length: 18 }, (_, i) => ({ id: 'my' + i, slot: ['arm', 'skin', 'nerve'][i % 3], family: i % 3 ? null : '날', grade: i % 2, up: 0, chips: [] })); st.chips = Array.from({ length: 24 }, (_, i) => ({ id: 'mz' + i, attr: ['전기', '물', '열', '바이러스'][i % 4], grade: (i >> 2) % 2, up: 0 })); return st; })"); key("i")
    cut = js("(() => { const q = document.querySelector('.merge'), b = q.getBoundingClientRect().bottom; return [q.querySelectorAll('button').length, [...q.querySelectorAll('button')].filter(e => e.getBoundingClientRect().bottom > b + 1).length]; })()"); page.click(".merge .all"); lit = js("document.querySelectorAll('.grid .item.lit').length"); said = js("[...document.querySelectorAll('#toasts div')].map(e => e.textContent).filter(t => t.startsWith('합성'))")
    check("합성거리가 많아도 단추가 다 보이고, 한 번에 모두 하면 한 줄로 말하고 나온 것이 모두 빛남", cut == [15, 0] and lit == 14 and said == ["합성 14번 — 희귀 7개 · 마법 7개"], (cut, lit, said))
    js("(() => { const [a, b] = JSON.parse(window.__mg0); window.__dungeon.patch(st => { st.gear.bag = a; st.chips = b; return st; }); })()"); key("i")
    # ── 물건이 많을 때 ──
    js("window.__dungeon.patch(st => { window.__few = st.gear.bag; st.gear.bag = [...st.gear.bag, ...Array.from({ length: 30 }, (_, i) => ({ id: 'q' + i, slot: 'skin', family: null, grade: i % 3, up: i % 4, chips: [], lock: true }))]; return st; })"); key("i"); far = js("(() => { const p = document.querySelector('#panelR'), c = document.querySelector('#panelR .currency'), g = () => c.getBoundingClientRect().bottom - p.getBoundingClientRect().bottom, a = g(); p.scrollTop = 9999; return [p.scrollHeight > p.clientHeight, a, g()]; })()")
    if os.environ.get("SHOT16"): page.screenshot(path=os.environ["SHOT16"])
    check("물건이 많아 굴려도 재화 줄이 늘 보임", far[0] and far[1] <= 0 and far[2] <= 0, far)
    n0 = js("document.querySelectorAll('#panelR .grid .item').length"); js("document.querySelectorAll('.bagfil .only')[1].click()"); arms = js("[...document.querySelectorAll('#panelR .grid .item')].map(e => e.item.slot)"); key("i"); key("i")
    check("가방에서 한 종류만 골라 보고, 닫으면 모두로 돌아감", 0 < len(arms) < n0 and set(arms) == {"arm"} and js("document.querySelectorAll('#panelR .grid .item').length") == n0, (n0, arms)); key("i"); js("window.__dungeon.patch(st => { st.gear.bag = window.__few; return st; })")

    # 거르기를 겹치고(종류+등급+계열), 보이는 것만 한 번에 골라 버리고 되찾는다(GER-14)
    js("window.__dungeon.patch(st => { window.__few = [st.gear.bag, st.chips]; st.gear.bag = Array.from({ length: 24 }, (_, i) => ({ id: 'fl' + i, slot: ['arm', 'skin'][i % 2], family: i % 2 ? null : ['날', '충격'][(i >> 1) % 2], grade: i % 3, up: 0, chips: [], lock: i === 0 })); return st; })"); key("i")
    TAP = "n => { const b = [...document.querySelectorAll('.bagfil button, .bagbar button, .tossing button')].find(b => b.textContent.startsWith(n)); if (!b || b.disabled) return false; b.click(); return true; }"; SEE = "[...document.querySelectorAll('#panelR .grid .item')].map(e => [e.item.slot, e.item.grade, e.item.family])"
    hit = [js(TAP, n) for n in ("팔", "일반", "날")]; see = js(SEE); hit += [js(TAP, n) for n in ("여러 개", "보이는 것 모두")]; frames(); go = js("document.querySelector('.tossing .do').textContent"); js("document.querySelector('.tossing .do').click()"); frames(); n1 = js("window.__dungeon.state.gear.bag.length"); hit.append(js(TAP, "버린 것 되찾기")); frames(); n2 = js("window.__dungeon.state.gear.bag.length")
    check("종류·등급·계열을 겹쳐 거르고, 보이는 것만 골라 버리고 되찾음", all(hit) and len(see) == 2 and all(x == ["arm", 0, "날"] for x in see) and go == "1개 버리기" and [n1, n2] == [23, 24], [hit, see, go, n1, n2])
    key("i"); js("window.__dungeon.patch(st => { [st.gear.bag, st.chips] = window.__few; st.tossed = null; return st; })")

    # ── 바꾼 줄 표시와 한 줄만 되돌리기 ──
    tab("화면"); r0 = js(f"({ROW % '빛 번짐'}).classList.contains('off')"); js(f"(() => {{ const r = ({ROW % '빛 번짐'}), q = r.querySelector('input'); r.dispatchEvent(new PointerEvent('pointerdown')); q.value = 40; q.dispatchEvent(new Event('input')); }})()")
    r1 = js(f"[({ROW % '빛 번짐'}).classList.contains('off'), document.querySelector('.mnote').textContent]"); key("r"); r2 = js(f"[({ROW % '빛 번짐'}).classList.contains('off'), document.querySelector('.mnote').textContent, JSON.parse(localStorage.getItem('dungeon.opt')).glow]"); leave()
    check("설정에서 바꾼 줄에 점이 붙고, 그 줄만 처음 값으로 되돌림", r0 is False and r1[0] and "처음 값: 100%" in r1[1] and not r2[0] and "처음 값" not in r2[1] and r2[2] == 100, (r0, r1, r2))

    # ── 화면에 보일 것 고르기 ──
    SEE = "(() => { const v = (q) => { const e = document.querySelector(q), r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).visibility !== 'hidden'; }; return [v('.mapring'), v('#objective'), v('.menus button'), window.__dungeon.view.arrow.visible]; })()"
    SET = "(async () => { const o = await import('/dungeon/options.js'); for (const [k, v] of Object.entries(%s)) o.setOpt(k, v); })()"
    s0 = js(SEE); js(SET % "{ hMap: false, hGoal: false, hMenu: false, hWay: 'mark' }"); frames(); page.wait_for_timeout(200); s1 = js(SEE); js(SET % "{ hMap: true, hGoal: true, hMenu: true, hWay: 'on' }"); frames(); page.wait_for_timeout(200)
    check("작은 지도·목표 글·창 단추·길 화살표를 따로 끄고 켤 수 있음", all(s0) and not any(s1) and js(SEE) == s0, (s0, s1))

    # ── 큰 지도에서 내 힘에 맞는 문 알아보기 ──
    key("Tab"); frames(); frames()
    seen = js("(() => new Promise(done => { const g = window.__dungeon.view.og, f = g.fillText, L = []; g.fillText = function (t, ...a) { L.push(t); return f.call(this, t, ...a); }; window.__dungeon.view.hoverRift = null; requestAnimationFrame(() => requestAnimationFrame(() => { g.fillText = f; done(L); })); }))()")
    doors = [t for t in seen if "등급 · " in t]; check("큰 지도의 문에 등급과 여유·알맞음·벅참이 보임", any("벅참" in t for t in doors) and any("여유" in t or "알맞음" in t for t in doors) and "지금은 벅찬 문" in seen, doors[:6]); key("Tab"); frames()

    # ── 소식꾼이 길을 찍어 줌 (FLD-13) ──
    TALK = "(() => { const q = (s) => document.querySelector('#talk ' + s), b = q('button'); return [!document.querySelector('#talk').hidden && !q('.say').hidden, q('.say').innerText, !b.hidden, document.querySelectorAll('#talk .dots:not([hidden])').length]; })()"
    js("(async () => { const g = await import('/dungeon/engine/game.js'), n = g.npcSpots(window.__dungeon.ctx).find(q => q.role === '소식'); window.__was = [window.__dungeon.state.runner.x, window.__dungeon.state.runner.y]; window.__dungeon.patch(s => { s.runner.x = n.x; s.runner.y = n.y - 2; return s; }); })()"); frames(); game_wait(0.4); key("f"); frames(); say = js(TALK)
    key("f"); frames(); mk = js("window.__dungeon.view.mark"); door = js("window.__dungeon.state.places.some(p => window.__dungeon.view.mark && Math.hypot(p.x - window.__dungeon.view.mark.x, p.y - window.__dungeon.view.mark.y) < 3)")
    want = js("(async () => { const r = await import('/dungeon/engine/rush.js'), D = window.__dungeon; return D.state.places.some(p => r.fitOf(D.state, D.ctx, p.tier, p) === '알맞음'); })()")
    check("소식꾼이 알맞은 문의 방향과 거리를 말하고 그 문까지 길을 찍어 줌(없으면 혼잣말만)", say[0] and (("쪽으로" in say[1] and say[2] and mk is not None and door) if want else (not say[2] and mk is None)), (say, mk, door, want))
    js("(() => { window.__dungeon.view.mark = null; localStorage.removeItem('dungeon.mark0'); window.__dungeon.patch(s => { [s.runner.x, s.runner.y] = window.__was; return s; }); })()"); frames()

    # ── 목표 고정 ──
    key("j"); js("document.querySelector('.pinbtn').click()"); frames(); p1 = js("document.querySelector('.pin')?.innerText || ''"); key("Escape"); frames(); p2 = js("document.querySelector('.pin')?.innerText || ''"); kept = js("localStorage.getItem('dungeon.pin0')")
    key("k"); js("document.querySelector('.skmini .can').click()"); frames(); p3 = js("[document.querySelectorAll('.pin').length, document.querySelector('.pin b').textContent, document.querySelector('.skmini .pinned .t').textContent]")
    clear = js("(() => { const t = document.querySelector('#toasts div'), p = document.querySelector('#panelL').getBoundingClientRect(); return t && t.getBoundingClientRect().left >= p.right - 1; })()"); js("document.querySelector('.skmini .can').click()"); frames(); p4 = js("document.querySelectorAll('.pin:not(.way)').length"); key("Escape")
    check("고른 직업·스킬의 진행이 화면에 고정되고, 다시 누르면 풀림", "단계" in p1 and p1 == p2 and "job" in (kept or "") and p3[0] == 1 and p3[1] == p3[2] and p4 == 0, (p1, p2, kept, p3, p4)); check("알림이 열린 창을 덮지 않음", clear, clear)

    # ── 마우스 표시 ──
    CUR = "(() => { const c = getComputedStyle(document.querySelector('#view')).cursor, m = c.match(/width%3D%22(\\d+)%22/); return [c.split(',').pop().trim(), m ? +m[1] : 0]; })()"; c0 = js(CUR)
    js("window.__o = import('/dungeon/options.js')"); js("(async () => (await window.__o).setOpt('cur', 'huge'))()"); c1 = js(CUR); js("(async () => (await window.__o).setOpt('cur', 'sys'))()"); c2 = js(CUR); js("(async () => (await window.__o).setOpt('cur', 'mid'))()")
    check("마우스 표시가 우리 그림이고, 크게 하거나 기본 모양으로 바꿀 수 있음", c0[1] >= 32 and c1[1] > c0[1] * 2 and c2[1] == 0 and js(CUR) == c0, (c0, c1, c2))

    # ── 다른 창을 열면 맨 위부터 ──
    key("h"); js("document.querySelector('#panelL').scrollTop = 400"); key("c"); check("다른 창을 열면 맨 위부터 보임", js("document.querySelector('#panelL').scrollTop") == 0); key("Escape")

    # ── 큰 화면에서 함께 커지고 누르는 자리도 맞는지 ──
    resize_to({"width": 2560, "height": 1440}); frames(); frames(); ui = js(f"{V}.ui"); orb = js("document.querySelector('#lifeOrb').getBoundingClientRect().width / innerHeight")
    check("큰 화면에서 구슬·지도가 저절로 커짐", 1.3 < ui <= 2 and 0.13 < orb < 0.18, (ui, orb))
    js(DROP.replace("[[0, 0.6], [1, 0.9], [2, 1.2], [0, 0.3]]", "[[2, 2.5]]")); frames(); q = js(f"(() => {{ const r = {V}.labelRects.find(r => r.id === 'h0'), u = {V}.ui; return [(r.x0 + r.x1) / 2 * u, (r.t0 + r.t1) / 2 * u, r.x1 * u]; }})()"); page.mouse.move(q[0], q[1]); frames(); time.sleep(0.3)
    near = js("(() => { const e = document.querySelector('#tip'), r = e.getBoundingClientRect(); return [e.hidden, r.left, r.right, r.top, r.bottom]; })()"); check("커진 이름표를 가리키면 바로 옆에 설명이 뜸", not near[0] and abs(near[1] - q[2]) < 60 and near[3] >= 0 and near[4] <= 1440, (q, near))
    js("window.__dungeon.patch(st => { st.ground = []; return st; })"); page.mouse.move(1200, 700); key("Tab"); frames(); frames()
    gate = js(f"(() => {{ const v = {V}, r = v.mapRifts[0]; return [r.id, v.riftOnMap(r.x * v.ui, r.y * v.ui)?.id]; }})()"); check("커진 큰 지도에서도 문을 누르는 자리가 맞음", gate[0] == gate[1], gate)
    key("Tab"); key("i"); box = js(f"(() => {{ const e = {ITEM % 'zz'} || document.querySelector('#panelR .grid .item'), r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()")
    page.mouse.move(*box); page.mouse.down(); page.mouse.move(box[0] - 90, box[1] + 60, steps=4); frames()
    drag = js("(() => { const e = [...document.body.children].filter(e => e.style.pointerEvents === 'none' && e.style.position === 'fixed' && e.classList.contains('item')).pop(); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()")
    page.mouse.move(*box); page.mouse.up(); check("끄는 물건이 마우스를 따라옴", bool(drag) and drag[0] <= box[0] - 90 <= drag[2] and drag[1] <= box[1] + 60 <= drag[3], (box, drag))
    fit = js("(() => { const p = document.querySelector('#panelR').getBoundingClientRect(), o = document.querySelector('#manaNum').getBoundingClientRect(); return [p.bottom, o.top]; })()"); check("커져도 창이 구슬을 덮지 않음", fit[0] <= fit[1] + 2, fit)
    key("i"); resize_to({"width": 1440, "height": 810}); frames(); frames(); check("작아지면 원래 크기로 돌아옴", js(f"{V}.ui") == 1)

    # ── 사진 찍기·장 수 제한 ──
    key("p"); hid = js("[getComputedStyle(document.querySelector('#hud')).visibility, getComputedStyle(document.querySelector('#over')).visibility]")
    js("(() => { const v = window.__dungeon.view; window.__bud = v.budget; v.budget = 5e5; v.resize(); })()")   # 느린 컴퓨터처럼 선명도를 낮춰 두고 찍는다
    with page.expect_download() as d: page.keyboard.press("Enter")
    png = open(d.value.path(), "rb").read(); size = js("(() => { const v = window.__dungeon.view, k = Math.min(devicePixelRatio, 2), low = v.canvas.width < innerWidth; v.budget = window.__bud; v.resize(); return low ? [innerWidth * k, innerHeight * k] : 'low 로 안 돌아옴'; })()")
    check("사진 찍기: 글을 감추고 그림 파일로 내려받음", hid == ['hidden', 'hidden'] and png[:4] == b"\x89PNG" and [int.from_bytes(png[16:20], "big"), int.from_bytes(png[20:24], "big")] == size and len(png) > 20000, (hid, len(png), size))
    if os.environ.get("SHOT13"): open(os.environ["SHOT13"], "wb").write(png)
    key("Escape"); check("Esc 로 사진 찍기를 끝냄(메뉴는 열리지 않음)", js("!document.body.classList.contains('photo') && getComputedStyle(document.querySelector('#hud')).visibility === 'visible' && document.querySelector('#menu').hidden"))
    tab("화면"); js(f"({ROW % '1초에 그리는 장 수'}).querySelectorAll('button')[1].click()"); js(f"({ROW % '1초에 그리는 장 수'}).querySelectorAll('button')[1].click()"); leave()
    n = js("new Promise(r => { const v = window.__dungeon.view, f = v.render; let n = 0; v.render = function (...a) { n++; return f.apply(this, a); }; setTimeout(() => { v.render = f; r(n); }, 2000); })"); check("1초에 30장으로 줄임", n <= 64 and (soft or n >= 50), n)
    tab("화면"); js(f"({ROW % '1초에 그리는 장 수'}).querySelectorAll('button')[1].click()"); leave()

    # ── 낮은 화면에서 글자를 가장 크게 ──
    resize_to({"width": 1024, "height": 600}); tab("표시"); js(f"(() => {{ const q = ({ROW % '글자 크기'}).querySelector('input'); q.value = 130; q.dispatchEvent(new Event('input')); }})()"); leave(); key("g"); frames()
    box = js("(() => { const c = document.querySelector('#center'), r = c.getBoundingClientRect(); return [c.scrollHeight - c.clientHeight, r.top, r.bottom]; })()"); check("낮은 화면에 큰 글자여도 상자가 한 화면에 다 들어옴", box[0] <= 2 and box[1] >= 0 and box[2] <= 600 and box[2] - box[1] > 300, box); key("Escape")
    tab("표시"); js(f"(() => {{ const q = ({ROW % '글자 크기'}).querySelector('input'); q.value = 100; q.dispatchEvent(new Event('input')); }})()"); leave(); resize_to({"width": 1440, "height": 810}); frames()

    # ── 카드 상자: 큰 글자에서 넘치지도, 필요보다 작아지지도 않게 ──
    resize_to({"width": 1280, "height": 720}); js("(async () => { const o = await import('/dungeon/options.js'); o.setOpt('text', 130); o.setOpt('ui', 150); o.setOpt('caps', true); })()"); frames()
    js("(() => { window.__caps = []; new MutationObserver(() => { const e = document.querySelector('#caps'); if (e.textContent) window.__caps.push([e.textContent, e.querySelector('b').style.transform]); }).observe(document.querySelector('#caps'), { childList: true, subtree: true }); })()")
    js("window.__dungeon.act({ t: 'quick', tier: 1 })"); n = 0
    while js("document.querySelector('#center').dataset.kind") != "grow" and n < 240: js("window.__dungeon.state.mode === 'rift' && window.__dungeon.patch(s => { s.runner.hp = 1e4; return s; })"); page.wait_for_timeout(500); n += 1
    page.wait_for_timeout(1500); cb = js("(() => { const R = [...document.querySelectorAll('#center .fam, #center h2, #center p')].map(e => e.getBoundingClientRect()); return [Math.min(...R.map(r => r.top)), Math.max(...R.map(r => r.bottom)), innerHeight]; })()")
    check("큰 글자에서 카드가 화면 안에 다 들어오고 화면을 넉넉히 씀", cb[0] >= 0 and cb[1] <= cb[2] and cb[1] - cb[0] > cb[2] * 0.75, cb)
    js("(async () => { const o = await import('/dungeon/options.js'); o.setOpt('text', 100); o.setOpt('ui', 0); o.setOpt('caps', false); })()"); resize_to({"width": 1440, "height": 810}); key("1"); cs = js("window.__caps"); check("소리 자막: 무리가 들어오면 글과 방향이 뜸", any("몹 무리가 들어오는 소리" in c[0] and "rotate" in c[1] for c in cs), cs[:3])
    page.wait_for_timeout(800); js("window.__dungeon.act({ t: 'leave' })"); frames()

    # ── 이번 판 요약 ──
    js("window.__dungeon.act({ t: 'quick', tier: 1 })"); until("window.__dungeon.state.run?.gave", 60)
    js("window.__dungeon.patch(st => { st.run.gave = { '기본 공격': 300, 감염: 100 }; st.run.took = { 추격: 40 }; st.lastHit = { src: '추격', attr: null, v: 9 }; st.runner.hp = 0.01; st.runner.roll = 0; for (const m of st.cb.mobs) { m.x = st.runner.x + 0.5; m.y = st.runner.y; } return st; })")
    js("(() => { const c = document.querySelector('#center'); new MutationObserver(() => { if (c.dataset.kind === 'dead') window.__deadAt ??= performance.now(); }).observe(c, { attributes: true }); addEventListener('pointerdown', () => { window.__hitAt = performance.now(); }, true); })()")
    for _ in range(60):                                     # 몹이 먼저 봉인되면 못 맞으므로 쓰러질 때까지 되풀이한다
        if until("document.querySelector('#center').dataset.kind === 'dead'", 0.5): break
        js("window.__dungeon.state.mode === 'rift' && window.__dungeon.patch(st => { st.runner.hp = 0.01; st.runner.roll = 0; for (const m of st.cb.mobs) { m.x = st.runner.x + 0.5; m.y = st.runner.y; } return st; })")
    page.mouse.click(*js("(() => { const r = document.querySelector('#center .primary').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()")); late = js("window.__hitAt - window.__deadAt")
    check("쓰러진 창은 뜨자마자 누른 것을 받지 않음" + (" (느려서 0.7초를 넘김 — 이번에는 못 봄)" if late >= 690 else ""), late >= 690 or js("document.querySelector('#center').dataset.kind") == "dead", late)
    if late >= 690 and js("document.querySelector('#center').dataset.kind") != "dead": js("window.__dungeon.patch(st => { st.run.gave = { '기본 공격': 300, 감염: 100 }; st.run.took = { 추격: 40 }; st.runner.hp = 0.01; for (const m of st.cb.mobs) { m.x = st.runner.x + 0.5; m.y = st.runner.y; } return st; })"); until("document.querySelector('#center').dataset.kind === 'dead'", 20)
    check("물약을 남기고 쓰러지면 알려 줌", js("(window.__dungeon.state.runner.flasks[0] < 1) || document.querySelector('#center').textContent.includes('모금 남아 있었다')"))
    t = js("document.querySelector('.recap')?.textContent || ''"); check("쓰러지면 무엇으로 깎고 무엇에 맞았는지 보임", "기본 공격" in t and "감염" in t and "추격" in t and "%" in t, t)
    if os.environ.get("SHOT14"): time.sleep(0.5); page.screenshot(path=os.environ["SHOT14"])
    # 쓰러진 까닭: 스친 한 방이면 가장 크게 당한 것을 말하고 감염은 막는 법도, 큰 한 방이면 그 한 방을 말한다. 창이 떠 있는 동안 새 스킬 큰 글은 기다린다
    WHY = "[...document.querySelectorAll('#center .deathby, #center .a-바이러스')].map(e => e.textContent).join(' / ')"
    js("(() => { const D = window.__dungeon; window.__lh = JSON.stringify([D.state.lastHit, D.state.run.took]); D.patch(s => { s.lastHit = { src: '무리', attr: '바이러스', v: 0 }; s.run.took = { 감염: 153, 추격: 147 }; return s; }); })()"); key("g"); js("[...document.querySelectorAll('#center[data-kind=quick] button')].find(e => e.textContent === '닫기')?.click()"); frames(); why1 = js(WHY)
    js("window.__dungeon.patch(s => { s.lastHit = { src: '범위 공격', attr: null, v: 80 }; s.run.took = { 추격: 150, '범위 공격': 80 }; return s; })"); js("(() => { const b = document.querySelector('#banner'); b.hidden = false; b.classList.add('on'); })()"); key("g"); js("[...document.querySelectorAll('#center[data-kind=quick] button')].find(e => e.textContent === '닫기')?.click()"); frames(); why2 = js(WHY); check("쓰러진 창이 뜨면 떠 있던 큰 글이 비켜남", js("document.querySelector('#banner').hidden"))
    check("쓰러진 까닭이 스친 한 방이 아니라 정말 크게 당한 것을 말함", "가장 크게 당한 것: 감염" in why1 and "300 가운데 153" in why1 and "바이러스 칩" in why1 and why2 == "마지막에 맞은 것: 범위 공격 — 피해 80", [why1, why2])
    js("(() => { const [a, b] = JSON.parse(window.__lh); window.__dungeon.patch(s => { s.lastHit = a; s.run.took = b; return s; }); })()"); key("g"); js("[...document.querySelectorAll('#center[data-kind=quick] button')].find(e => e.textContent === '닫기')?.click()"); frames()
    # 「다른 등급」을 열었다 닫아도 쓰러진 까닭이 남고, 가방에 더 좋은 부품이 있으면 나가서 끼우는 단추가 나온다
    def regrade():   # 등급 창을 열었다 닫아 쓰러진 창을 다시 그린다
        key("g"); js("[...document.querySelectorAll('#center[data-kind=quick] button')].find(e => e.textContent === '닫기')?.click()"); frames()
    by0 = js("document.querySelector('.deathby')?.textContent"); js("window.__bag0 = JSON.stringify(window.__dungeon.state.gear.bag); window.__dungeon.patch(st => { st.gear.bag = []; return st; })"); regrade(); no0 = js("document.querySelector('#center').dataset.kind === 'dead' && !document.querySelector('#center .gear')")
    js("window.__dungeon.patch(st => { st.gear.bag = [{ id: 'gb1', slot: 'arm', family: st.gear.arm.family, grade: 2, up: 5, chips: [] }]; return st; })"); regrade()
    frames(); by1 = js("document.querySelector('.deathby')?.textContent"); check("다른 등급을 열었다 닫아도 쓰러진 까닭이 남음", bool(by0) and by0 == by1, [by0, by1]); g1 = js("document.querySelector('#center .gear')?.textContent")
    js("document.querySelector('#center .gear')?.click()"); until("window.__dungeon.state.mode === 'field'"); frames(); check("쓰러진 창에서 나가 더 좋은 부품을 바로 끼움", no0 and bool(g1) and js("!document.querySelector('#panelR').hidden && !document.querySelector('.bagbar .wear').disabled"), [no0, g1])
    js("window.__dungeon.patch(st => { st.quick = 3; return st; })"); key("i"); key("g"); check("도시에서 다시 들어갈 때 마지막에 한 등급이 골라져 있음", js("document.querySelector('#center .primary')?.dataset.tier") == "3"); js("[...document.querySelectorAll('#center button')].find(e => e.textContent === '닫기').click()"); frames(); key("i")
    js("window.__dungeon.patch(st => { st.gear.bag = JSON.parse(window.__bag0); return st; })"); key("i"); frames()

    # ── 저장 칸과 저장 파일 ──
    PICK = "[...document.querySelectorAll('#menu .mrow')].find(e => e.querySelector('.mname').textContent.startsWith('%s')).click()"
    TITLE = "document.querySelector('#menu').classList.contains('p-title')"
    js("window.__dungeon.patch(st => { st.credit = 4321; st.bests = { 2: 77 }; return st; })")
    key("Escape"); js(PICK % "기록"); frames(); check("기록에 등급별 최고가 보임", "2등급77마리" in js("document.querySelector('.records').textContent"), js("document.querySelector('.records').textContent"))
    if os.environ.get("SHOT7"): page.screenshot(path=os.environ["SHOT7"])
    key("Escape"); js(PICK % "첫 화면으로"); until(TITLE); js(PICK % "새로 시작"); until("document.querySelector('.fam')"); fst = js("[...document.querySelectorAll('.fam')].map(e => e.textContent)"); vs = page.viewport_size; resize_to({"width": 1366, "height": 640}); time.sleep(0.4); cut = js("(() => { const c = document.querySelector('#center'), r = [...c.children].map(e => e.getBoundingClientRect()); return [Math.min(...r.map(q => q.top)), innerHeight - Math.max(...r.map(q => q.bottom))]; })()"); check("낮은 화면에서도 시작 화면이 잘리지 않음", min(cut) >= 0, cut); resize_to(vs); time.sleep(0.3)
    page.keyboard.press("3"); until("window.__dungeon.state?.mode === 'field'"); until("!!window.__dungeon.view.keep?.[1]", 10); time.sleep(0.8)
    dg = js("(() => { const v = window.__dungeon.view, q = v.keep?.[1]; if (!q) return null; const u = v.ui, y = (q[1] + q[3]) / 2 / u, x = q[0] / u; return [v.dodge(x, y - 10, y + 10, 100) - x, v.dodge(x + 300, y - 10, y + 10, 100) - x - 300, v.dodge(x - 200, y - 10, y + 10, 100) - x + 200]; })()"); check("이름표가 목표 글을 비켜 서고, 멀리 옮겨야 하면 그대로 둠", dg is not None and dg[0] == -58 and dg[1] == 0 and dg[2] == 0, dg)
    check("시작 팔에 바뀌는 값이 보이고 숫자 키로 고름", f"재사용 시간 −{js("Math.round((1 - window.__dungeon.ctx.C['ger.family_mod']['날']['재사용']) * 100)")}%" in fst[0] and f"사거리 +{js("Math.round((window.__dungeon.ctx.C['ger.family_mod']['사출']['사거리'] - 1) * 100)")}%" in fst[2] and js("window.__dungeon.state.gear.arm.family") == "사출", fst)
    # 새 판의 문은 모두 그 자리에 서 있고, 길도 그 문까지 난다(첫 화면 뒤의 도시·앞 저장 칸과 문 번호가 같아도)
    gates = js("(() => { const D = window.__dungeon, G = D.view.doors.G.children; return D.state.places.map(p => { const g = G.find(q => q.userData.p.id === p.id); return !!g && Math.hypot(g.position.x - p.x, -g.position.z - p.y) < 2; }); })()")
    go = until("(() => { const D = window.__dungeon, w = D.view.way, p = D.state.places.find(q => w.key.startsWith(q.id + '@')), e = w.path?.[w.path.length - 1]; return !!p && !!e && Math.hypot(e[0] - p.x, e[1] - p.y) < 14; })()", 10); check("새로 시작하면 불 켜진 문이 모두 제자리에 보이고 길이 그 문으로 남", len(gates) > 5 and all(gates) and go, [gates, go, js("[window.__dungeon.view.way.key, window.__dungeon.view.way.path?.length]")])
    check("새로 시작하면 빈 칸을 씀", js("localStorage.getItem('dungeon.slot')") == "1" and js("window.__dungeon.state.credit") != 4321)
    key("Escape"); js(PICK % "첫 화면으로"); until(TITLE); js(PICK % "저장 칸"); frames(); slots = js("[...document.querySelectorAll('#menu .mrow')].map(e => e.textContent)")
    check("하던 것은 첫 칸에 그대로 남음", len(slots) == 3 and "비어" not in slots[0] and "하던 것" in slots[1] and "비어" in slots[2], slots)
    if os.environ.get("SHOT8"): page.screenshot(path=os.environ["SHOT8"])
    js(PICK % "칸 1")
    with page.expect_download() as d: js(PICK % "파일로")
    path = d.value.path(); data = json.loads(open(path, encoding="utf-8").read()); check("저장 파일로 내보냄", data["kind"] == "cic-dungeon-save" and data["state"]["credit"] == 4321)
    def load(body):   # 셋째 칸에 불러온다
        while not js(TITLE): key("Escape")
        js(PICK % "저장 칸"); js(PICK % "칸 3")
        with page.expect_file_chooser() as c: page.evaluate_handle(PICK % "파일에서")
        c.value.set_files({"name": "s.json", "mimeType": "application/json", "buffer": body.encode()}); time.sleep(1.2); frames()
        return js("[...document.querySelectorAll('#menu .mrow')].map(e => e.textContent).join('|')")
    evil = json.loads(json.dumps(data)); evil["state"]["gear"]["arm"]["family"] = "<img src=x onerror=window.__evil=1>"
    broken = json.loads(json.dumps(data)); broken["state"]["runner"]["x"] = "여기"
    for name, body in (("코드가 섞인 파일", json.dumps(evil)), ("망가진 파일", json.dumps(broken)), ("다른 파일", "{}")):
        load(body); check(f"{name}은 받지 않음", js("window.__evil === undefined") and js("new Promise(r => { const q = indexedDB.open('cic-dungeon'); q.onsuccess = () => { const g = q.result.transaction('save').objectStore('save').get('slot2'); g.onsuccess = () => { q.result.close(); r(!g.result); }; }; })"))
    got = load(json.dumps(data)); check("내보낸 파일을 다른 칸에 불러옴", "비어" not in got and got.count("칸") == 3, got)
    js(PICK % "칸 3"); js(PICK % "이어하기"); until("window.__dungeon.state?.mode === 'field'"); check("불러온 진행으로 이어짐", js("window.__dungeon.state.credit") == 4321)
    key("Escape"); js(PICK % "첫 화면으로"); until(TITLE); js(PICK % "저장 칸"); js(PICK % "칸 2"); js(PICK % "지우기"); js(PICK % "지우기"); time.sleep(0.5); frames()
    check("칸을 지우면 그 칸만 빔", (lambda t: "비어" not in t[0] and "비어" in t[1] and "비어" not in t[2])(js("[...document.querySelectorAll('#menu .mrow')].map(e => e.textContent)")))

    # 지운 진행은 그 칸에서 되살리고, 덮어쓰기 전 진행과는 자리를 바꾼다(다시 읽어도 남아 있다)
    ROWS = "[...document.querySelectorAll('#menu .mrow')].map(e => e.textContent)"; lab = js(ROWS)[1]; js("document.dispatchEvent(new Event('visibilitychange'))"); time.sleep(0.5); js(PICK % "칸 2"); js(PICK % "지운 진행 되살리기"); time.sleep(0.6); frames(); back = js(ROWS); hit = js("(() => { const t = document.querySelector('#toasts > *')?.getBoundingClientRect(); return !!t && [...document.querySelectorAll('#menu .mrow')].some(e => { const r = e.getBoundingClientRect(); return t.bottom > r.top && t.top < r.bottom && t.right > r.left && t.left < r.right; }); })()"); check("메뉴에서 알림이 고를 줄을 가리지 않음", not hit)
    check("지운 칸을 되살림", "되살릴 수 있음" in lab and "비어" not in back[1], [lab, back])
    OLD = "new Promise(r => { const q = indexedDB.open('cic-dungeon'); q.onsuccess = () => { const o = q.result.transaction('save').objectStore('save'), a = o.get('slot2'), b = o.get('slot2x'); b.onsuccess = () => { q.result.close(); r([a.result?.state.credit ?? null, b.result?.state.credit ?? null]); }; }; })"
    two = json.loads(json.dumps(data)); two["state"]["credit"] = 777
    while not js(TITLE): key("Escape")
    js(PICK % "저장 칸"); js(PICK % "칸 3")
    with page.expect_file_chooser() as c: page.evaluate_handle(PICK % "파일에서")
    c.value.set_files({"name": "s.json", "mimeType": "application/json", "buffer": json.dumps(two).encode()}); time.sleep(1); js(PICK % "덮어쓰기"); time.sleep(0.8); w1 = js(OLD); js(PICK % "칸 3"); js(PICK % "앞 진행과 바꾸기"); time.sleep(0.6); w2 = js(OLD)
    check("덮어쓴 칸은 앞 진행과 바꿀 수 있음", w1 == [777, 4321] and w2 == [4321, 777], [w1, w2])
    while not js(TITLE): key("Escape")
    js(PICK % "저장 칸"); js(PICK % "칸 2"); js(PICK % "지우기"); js(PICK % "지우기"); time.sleep(0.5); frames()

    # ── 진행 지키기: 두 창, 깨진 저장, 창 가리기 ──
    PUT = "new Promise(r => { const q = indexedDB.open('cic-dungeon'); q.onsuccess = () => { const t = q.result.transaction('save', 'readwrite'); t.objectStore('save').put(%s, '%s'); t.oncomplete = () => { q.result.close(); r(true); }; }; })"
    HAVE = "new Promise(r => { const q = indexedDB.open('cic-dungeon'); q.onsuccess = () => { const g = q.result.transaction('save').objectStore('save').get('%s'); g.onsuccess = () => { q.result.close(); r(g.result?.state?.credit ?? null); }; }; })"
    SEE = "document.dispatchEvent(new Event('visibilitychange'))"
    js(PUT % ("{ v: 1, at: 1, state: { v: 3, mode: 'field', runner: 5 } }", "slot1")); js(PUT % ("{ v: 1, at: 1, state: { v: 3, mode: 'field' } }", "slot2")); js(SEE)
    names = "[...document.querySelectorAll('#menu .mrow')].map(e => e.textContent)"
    check("깨진 저장은 「읽을 수 없음」, 이어하기 때 둔 한 벌이 있으면 그것으로 살림", until(f"{names}[1]?.includes('읽을 수 없음') && !{names}[2].includes('없음')", 15), js(names))
    js(PICK % "칸 3"); js(PICK % "이어하기"); until("window.__dungeon.state?.mode === 'field'"); check("살린 진행으로 이어짐", js("window.__dungeon.state.credit") == 4321)
    # 큰 숫자는 세 자리마다 쉼표, 다 모은 지식에는 남은 조각 수를 적지 않는다
    keepG = js("(() => { const s = window.__dungeon.state; return [s.grow, s.knowledge, s.pieces]; })()"); js("window.__dungeon.patch(s => { s.grow = { ...s.grow, 때리기: 424649 }; s.knowledge = [1, 2, 3, 4, 5].map(i => '바이러스#' + i); s.pieces = { ...s.pieces, 바이러스: 2 }; return s; })"); frames()
    key("c"); big = until("document.querySelector('#panelL').textContent.includes('424,649')", 5); key("l"); until("document.querySelector('.card.know')", 5); kn = js("[...document.querySelectorAll('.card.know')].map(e => e.innerText.replace(/\\s+/g, ' '))"); key("Escape")
    check("큰 숫자에 쉼표가 있고, 다 모은 지식에는 남은 조각 수가 없음", big and any("5/5" in k and "다 모았다" in k and "조각" not in k for k in kn) and any("조각 0/" in k or "조각 1/" in k for k in kn) and not any("false" in k or "null" in k for k in kn), kn)
    page.evaluate("([a, b, c]) => { window.__dungeon.patch(s => { s.grow = a; s.knowledge = b; s.pieces = c; return s; }); }", keepG)
    js("window.__dungeon.patch(st => { st.credit = 555; return st; })"); js("Object.defineProperty(document, 'hidden', { get: () => true, configurable: true })"); js(SEE); js("delete document.hidden")
    ok = False
    for _ in range(40):
        ok = js(HAVE % "slot2") == 555
        if ok: break
        time.sleep(0.1)
    check("창을 가리면 바로 저장", ok)
    js("window.__dungeon.patch(st => { st.credit = 777; return st; })"); js("new BroadcastChannel('cic-dungeon').postMessage({ me: '다른 창', play: 2 })")
    check("다른 창에서 이어 하면 여기는 저장하고 멈춤", until("document.querySelector('#menu').textContent.includes('다른 창에서 이어 하고 있다')", 15) and js("window.__dungeon.state") is None and js(HAVE % "slot2") == 777)
    if os.environ.get("SHOT10"): page.screenshot(path=os.environ["SHOT10"])
    js(PICK % "여기서"); check("여기서 다시 이어 할 수 있음", until("window.__dungeon.state?.credit === 777", 15))
    # 다른 창이 채운 칸을 비었다고 알고 있어도 「새로 시작」이 덮어쓰지 않는다. 저장이 확정 때 실패해도 알리고 첫 화면으로 나간다
    COPY = "new Promise(r => { const q = indexedDB.open('cic-dungeon'); q.onsuccess = () => { const t = q.result.transaction('save', 'readwrite'), s = t.objectStore('save'), g = s.get('slot2'); g.onsuccess = () => { const v = g.result; v.state.credit = 4040; s.put(v, 'slot1'); }; t.oncomplete = () => { q.result.close(); r(true); }; }; })"
    WIPE = "new Promise(r => { const q = indexedDB.open('cic-dungeon'); q.onsuccess = () => { const t = q.result.transaction('save', 'readwrite'); for (const k of ['slot1', 'slot1b', 'slot1x']) t.objectStore('save').delete(k); t.oncomplete = () => { q.result.close(); r(true); }; }; })"
    js("window.__dungeon.act({ t: 'lock', item: '없음' })"); time.sleep(0.3); js(COPY); js("new BroadcastChannel('cic-dungeon').postMessage({ me: '다른 창', play: 2 })"); until("document.querySelector('#menu').textContent.includes('다른 창에서 이어 하고 있다')", 15)
    js(PICK % "첫 화면"); js(PICK % "저장 칸"); check("다른 창에 넘겨주면 저장 칸을 다시 읽음", until(f"{names}[1]?.startsWith('칸 2') && !{names}[1].includes('읽을 수 없음') && !{names}[1].includes('비어')", 15), js(names))
    js(WIPE); js(SEE); until(f"{names}[1]?.includes('비어 있음')", 15); js(COPY); js(PICK % "칸 2"); js(PICK % "새로 시작")
    kept = until("document.querySelector('#toasts').textContent.includes('덮어쓰지 않았다')", 15); check("다른 창이 채운 칸은 「새로 시작」이 덮어쓰지 않음", kept and js(HAVE % "slot1") == 4040 and js("window.__dungeon.state") is None and js("document.querySelector('#center').hidden"), js(HAVE % "slot1"))
    js(PICK % "칸 3"); js(PICK % "이어하기"); until("window.__dungeon.state?.credit === 777", 15)
    js("(() => { window.__put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { const q = window.__put.apply(this, a), t = this.transaction; q.addEventListener('success', () => t.abort()); return q; }; })()")
    js("(() => { window.__told = false; new MutationObserver(() => { if (document.querySelector('#toasts').textContent.includes('저장하지 못했다')) window.__told = true; }).observe(document.querySelector('#toasts'), { childList: true, subtree: true }); })()")   # 알림은 2.6초만 떠 있다
    key("Escape"); told = until("window.__told", 10); mark = js("document.querySelector('#saved').classList.contains('on')"); js(PICK % "첫 화면으로"); ask = until("document.querySelector('#menu h2')?.textContent === '저장하지 못했다'", 10)
    check("저장이 안 되면 「저장됨」을 띄우지 않고, 나가기 전에 멈춰 묻는다", told and not mark and ask and js("window.__dungeon.state?.credit") == 777, (told, mark, ask, js("document.querySelector('#menu').textContent.slice(0, 60)")))
    js(PICK % "저장하지 않고"); out = until("document.querySelector('#menu .logo')", 10); js(PICK % "이어하기"); until("window.__dungeon.state?.mode === 'field'", 15); js("window.__dungeon.patch(st => { st.credit = 778; return st; })"); key("Escape"); js(PICK % "첫 화면으로"); until("document.querySelector('#menu h2')?.textContent === '저장하지 못했다'", 10)
    js("(() => { IDBObjectStore.prototype.put = window.__put; })()"); js(PICK % "다시 저장"); check("저장하지 않고 나갈 수 있고, 다시 저장이 되면 저장하고 나감", out and until("document.querySelector('#menu .logo')", 10) and js(HAVE % "slot2") == 778, (out, js(HAVE % "slot2"))); js(PICK % "이어하기"); until("window.__dungeon.state?.mode === 'field'", 15)

    # ── 새 판 알림 ──
    page.route("**/ver.json", lambda r: r.fulfill(json={"v": "new"})); js(PICK % "여기서") if js("!document.querySelector('#menu').hidden") else None
    key("Escape"); quiet = "새 판" not in js("document.querySelector('#menu').textContent"); key("Escape")
    js("window.__dungeon.ver.gap = 0; document.querySelector('meta[name=ver]').content = 'old'"); js(SEE); time.sleep(0.5); once = js("window.__dungeon.ver.fresh"); told = until("[...document.querySelectorAll('#toasts div')].some(e => e.textContent.includes('새 판'))", 20); key("Escape")
    check("새 판이 올라오면 한 번 알리고 메뉴에 다시 열기가 생김", quiet and not once and told and "새 판으로 다시 열기" in js("document.querySelector('#menu').textContent"), (quiet, once, told)); key("Escape")

    # ── 메뉴의 자리와 안내 ──
    GO = "(t) => [...document.querySelectorAll('#menu .mrow')].find(e => e.textContent.includes(t)).click()"; HT = "[Math.round(document.querySelector('#menu h2').getBoundingClientRect().top), document.querySelector('#legend').textContent, document.querySelector('.mbody').classList.contains('dn'), getComputedStyle(document.querySelector('#hud')).visibility]"
    key("Escape"); frames(); frames(); h1 = js(HT); page.evaluate(GO, "설정"); key("e"); frames(); frames(); h2 = js(HT); js("(() => { const e = document.querySelector('.mbody'); e.scrollTop = 1e5; })()"); frames(); end = js("document.querySelector('.mbody').classList.contains('dn')"); key("Escape"); page.evaluate(GO, "기록"); frames(); frames(); h3 = js(HT); key("Escape"); key("Escape")
    check("메뉴 제목 자리가 같고, 고른 줄에 맞는 안내와 아래로 더 있다는 표시가 나옴", h1[0] == h2[0] == h3[0] and "고르기" in h1[1] and "값 바꾸기" in h2[1] and "고르기" not in h2[1] and "고르기" not in h3[1] and h2[2] and not end and [h1[3], h2[3], h3[3]] == ["hidden", "visible", "hidden"], (h1, h2, h3, end))

    # ── 손에 든 것부터 내려놓기 · 도시에서는 붉은 가장자리 없음 ──
    js("(() => { const d = window.__dungeon, s = d.state; window.__keep = JSON.stringify([s.gear.bag, s.credit, s.materials, s.runner.hp]); d.patch(st => { st.credit = 0; st.runner.hp = 5; st.gear.bag = [{ id: 'u1', slot: 'skin', family: null, grade: 0, up: 0, chips: [] }, { id: 'u2', slot: 'skin', family: null, grade: 1, up: d.ctx.C['ger.max_upgrade'], chips: [] }]; return st; }); })()"); frames(); red = js("document.querySelector('#vig').classList.contains('low')")
    CH = "document.querySelector('#panelR .currency .cur')"; key("i"); js(f"{CH}.click()"); poor = js(f"{CH}.classList.contains('armed')"); js("window.__dungeon.patch(st => { st.credit = 500; for (const k in st.materials) st.materials[k] = 9; return st; })"); js(f"{CH}.click()"); held = js(f"[{CH}.classList.contains('armed'), ['u1', 'u2'].map(id => [...document.querySelectorAll('#panelR .grid .item')].find(e => e.item.id === id).classList.contains('nope'))]")
    key("Escape"); down = js(f"[{CH}?.classList.contains('armed'), document.querySelector('#panelR').hidden]"); r = js("(() => { const q = document.querySelector('#panelR .grid .item').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()"); page.mouse.move(*r); page.mouse.down(); page.mouse.move(r[0] - 60, r[1] - 30); page.mouse.move(r[0] - 200, r[1] - 60); key("Escape"); page.mouse.up(); drop = js("[document.querySelectorAll('body > .item').length, document.querySelector('#panelR').hidden, window.__dungeon.state.gear.bag.length]"); key("Escape"); last = js("document.querySelector('#panelR').hidden")
    check("모자라면 크롬을 집지 않고, 집으면 못 하는 것이 흐려지고, Esc 는 든 것부터 내려놓음", not poor and held == [True, [False, True]] and down == [False, False] and drop == [0, False, 2] and last, (poor, held, down, drop, last)); check("도시에서는 체력이 낮아도 화면 가장자리가 붉지 않음", red is False, red)
    js("(() => { const q = JSON.parse(window.__keep); window.__dungeon.patch(st => { [st.gear.bag, st.credit, st.materials, st.runner.hp] = q; return st; }); })()")

    # ── 가만있는 마우스 ──
    key("Escape"); at = js("(() => { const r = [...document.querySelectorAll('#menu .mrow')][3].getBoundingClientRect(); return [r.x + 60, r.y + r.height / 2]; })()"); key("Escape"); page.mouse.move(*at); frames(); key("Escape"); time.sleep(0.4)
    AT0 = "[...document.querySelectorAll('#menu .mrow')].findIndex(e => e.classList.contains('at'))"; still = js(AT0); page.mouse.move(at[0] + 9, at[1] + 2); frames(); moved = js(AT0); key("Escape")
    check("가만있는 마우스 밑에 메뉴가 떠도 첫 줄이 골라져 있고, 움직이면 가리킨 줄", still == 0 and moved == 3, (still, moved))

    # ── 물건이 많은 가방 ──
    js("(() => { window.__bag = structuredClone(window.__dungeon.state.gear.bag); window.__dungeon.patch(s => { const a = s.gear.arm || s.gear.bag[0]; for (let i = 0; i < 40; i++) s.gear.bag.push({ ...structuredClone(a), id: 'many' + i, slot: ['arm', 'skin', 'nerve'][i % 3], chips: [], lock: false }); s.credit = 128480; return s; }); })()"); frames(); key("i"); time.sleep(0.3)
    many = js("(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(), G = q('#panelR .grid'), I = document.querySelector('#panelR .grid .item').getBoundingClientRect(), P = document.querySelector('#panelR'), C = document.querySelector('.currency .cur'), c = [...C.children].map(e => e.getBoundingClientRect()); return [Math.round(G.width / I.width * 2) > 12, P.scrollWidth <= P.clientWidth, c[0].right <= c[1].left + 1, q('#saved').right <= P.getBoundingClientRect().left]; })()")
    if os.environ.get("SHOT12"): page.screenshot(path=os.environ["SHOT12"])
    key("Escape"); js("window.__dungeon.patch(s => { s.gear.bag = window.__bag; return s; })"); check("물건이 많으면 옆으로 더 놓고, 숫자·저장 표시가 겹치지 않음", all(many), many)

    # ── 실수로 닫기·그래픽 끊김 ──
    ASK = "(() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; })()"
    safe = js(ASK); js("window.__dungeon.act({ t: 'quick', tier: 1 })"); until("window.__dungeon.state.run?.phase === 'fight'"); fight = js(ASK)
    # 싸우는 동안 러너를 덮는 이름표는 비치고, 비켜난 것은 그대로다
    until("window.__dungeon.state.cb.mobs.some(m => !m.sealed)", 20); js("""window.__dungeon.patch(s => { const R = s.runner, a = s.gear.arm; R.hp = 120; window.__gr = s.ground; s.ground = [[-0.3, 0.1], [-9, 6], [-7, 2]].map(([x, y], i) => ({ id: 'th' + i, kind: 'item', item: { ...structuredClone(a), id: 'thi' + i, grade: i === 2 ? 0 : 2, up: 0, chips: [] }, x: R.x + x, y: R.y + y, where: s.mode })); return s; })""")
    thin = until("window.__dungeon.view.thin?.get('th0') < 0.5 && window.__dungeon.view.thin.get('th1') > 0.9", 8); check("싸우는 동안 러너를 덮는 물건 이름표가 비쳐 보임", thin, js("[...window.__dungeon.view.thin || []]"))
    far = js("window.__dungeon.view.labelRects.map(r => r.id)"); check("싸우는 동안 희귀는 이름이 뜨고 흔한 것은 점만 보임", 'th1' in far and 'th2' not in far, far); js("window.__dungeon.patch(s => { s.ground = window.__gr; return s; })")
    check("싸우는 중에만 탭을 닫을 때 묻는다", not safe and fight, (safe, fight))
    # 카드를 고르는 동안에는 큰 글자를 미룬다
    js("window.__dungeon.patch(s => { s.run.time = Math.round(30 / 0.05) - 1; s.cb.mobs = []; s.acts.move = (s.acts.move || 0) + 1e5; return s; })"); got = until("document.querySelector('#center').dataset.kind === 'grow' && !document.querySelector('#center').hidden", 20); time.sleep(0.6)
    over = js("!document.querySelector('#banner').hidden"); page.keyboard.press("1"); until("document.querySelector('#center').hidden", 20)
    check("카드를 고르는 동안에는 큰 글자가 카드를 덮지 않고, 고른 뒤에 뜸", got and not over and until("!document.querySelector('#banner').hidden", 10), (got, over))
    # 버틴 뒤: 줍지 않은 것의 수와 방향, 막대 치움
    js("window.__dungeon.patch(s => { s.run.phase = 'loot'; s.run.opened = false; s.cb.mobs = []; for (const [i, x] of [1, 16].entries()) s.ground.push({ id: 'left' + i, kind: 'credit', v: 5, x: s.runner.x + x, y: s.runner.y, where: 'rift' }); return s; })"); frames(); time.sleep(0.4)
    end = js("[document.querySelector('.objective .left')?.textContent, document.querySelectorAll('#edges .drop').length, document.querySelector('.target .tname').textContent, getComputedStyle(document.querySelector('.target .tbar')).display]")
    check("버틴 뒤 줍지 않은 것의 수와 화면 밖 방향이 보이고 0초 막대는 사라짐", end == ["줍지 않은 것 2개", 1, "버티기 성공", "none"], end)
    # 남은 것이 있으면 F 한 번에 나가지 않는다. 다 주우면 이어서 한 판 더 할 수 있다고 알려 준다
    js("window.__dungeon.patch(s => { s.run.opened = true; s.ground.find(d => d.id === 'left0').x = s.runner.x + 14; return s; })"); time.sleep(0.5); say = js("document.querySelector('#prompt').textContent"); key("f"); time.sleep(0.3); stay = js("window.__dungeon.state.mode")
    js("window.__dungeon.patch(s => { window.__g = s.ground; s.ground = []; return s; })"); time.sleep(0.4); done = js("document.querySelector('#prompt').textContent"); check("줍지 않은 것이 있으면 한 번에 나가지 않음", "줍지 않은 것 2개" in say and "두 번" in say and stay == "rift" and "한 판 더" in done, [say, stay, done])
    js("window.__dungeon.patch(s => { s.ground = window.__g; return s; })"); time.sleep(3); key("f"); time.sleep(0.3); js("document.body.dataset.x = window.__dungeon.state.mode"); key("f"); time.sleep(0.5); check("이어서 두 번 누르면 두고 나감", js("[document.body.dataset.x, window.__dungeon.state.mode]") == ["rift", "field"])
    # 상자 장비는 골라 받는다(RSH-05): 열어도 가방이 그대로이고, 「가방에 넣기」를 눌러야 들어온다. 가방이 차면 정리하러 간다(GER-14)
    BN = "(window.__dungeon.state.gear.bag.length + window.__dungeon.state.chips.length)"; js("window.__bagP = JSON.stringify([window.__dungeon.state.gear, window.__dungeon.state.chips])")
    def prize():
        js("(() => { const c = document.querySelector('#center'); c.hidden = true; c.dataset.kind = ''; c.replaceChildren(); })()")   # 앞 판의 결과 창을 새 창으로 잘못 보지 않게
        js("window.__dungeon.act({ t: 'quick', tier: 1 })"); until("window.__dungeon.state.run?.phase === 'fight'"); js("window.__dungeon.patch(s => { s.runner.hp = 100; s.run.time = 1e6; s.pity.drop = 99; return s; })"); until("window.__dungeon.state.run?.phase === 'loot'", 10)
        js("window.__dungeon.patch(s => { s.runner.x = 0; s.runner.y = 1.2; s.ground = []; return s; })"); js("window.__dungeon.act({ t: 'box' })"); until("document.querySelector('#center').dataset.kind === 'clear' && !document.querySelector('#center .row').classList.contains('wait')", 20); frames()
    js("window.__dungeon.patch(s => { s.gear.bag = []; return s; })"); n0 = js(BN); prize(); n1 = js(BN); js("document.querySelector('#center .take')?.click()"); frames(); n2 = js(BN); check("상자 장비는 저절로 들어오지 않고, 가방에 넣기를 눌러야 들어옴", n1 == n0 and n2 == n0 + 1 and not js("!!document.querySelector('#center .take')"), [n0, n1, n2])
    js("window.__dungeon.patch(s => { s.gear.bag = []; for (let i = 0; i < 150; i++) s.gear.bag.push({ id: 'fu' + i, slot: 'skin', grade: 0, up: 0, chips: [], lock: i === 0 }); return s; })"); prize(); full = js("[document.querySelector('#center .row').textContent, !!document.querySelector('#center .take')]"); js("document.querySelector('#center .row .primary').click()"); frames()
    js("document.querySelector('.bagbar .toss').click()"); frames(); [js(f"(() => {{ const e = [...document.querySelectorAll('#panelR .grid .item')].find(e => e.dataset.id === '{i}'); e.dispatchEvent(new PointerEvent('pointerdown', {{ bubbles: true, button: 0 }})); }})()") for i in ("fu0", "fu1", "fu2")]; frames()
    mark = js("document.querySelector('.tossing .do').textContent"); js("document.querySelector('.tossing .do').click()"); frames(); left = js("['fu0','fu1','fu2'].map(i => window.__dungeon.state.gear.bag.some(p => p.id === i))"); check("가방이 차면 정리하러 가고, 고른 것만 버려지며 잠근 것은 남음", "가득" in full[0] and not full[1] and mark == "2개 버리기" and left == [True, False, False], [full, mark, left])
    js("window.__dungeon.act({ t: 'leave' })"); js("(() => { for (const x of document.querySelectorAll('#panelL .x, #panelR .x')) x.click(); const [g, c] = JSON.parse(window.__bagP); window.__dungeon.patch(s => { s.gear = g; s.chips = c; return s; }); })()"); frames()
    # 상자를 열던 F 연타로 보상 창이 넘어가지 않고, 다 본 뒤에는 F 한 번에 나간다
    js("window.__dungeon.act({ t: 'quick', tier: 1 })"); until("window.__dungeon.state.run?.phase === 'fight'"); js("window.__dungeon.patch(s => { s.runner.hp = 100; s.run.time = 1e6; return s; })"); until("window.__dungeon.state.run?.phase === 'loot'", 10)
    # 아래 표시줄에 가리거나 화면 아래로 벗어난 물건은 화살표가 가리키고, 이름표가 다 보이는 물건에는 화살표가 없다
    LOOT = "st => { st.runner.x = 0.5; st.runner.y = 2.3; st.ground = [{ id: 'lo', kind: 'item', where: 'rift', x: %s, y: %s, item: { id: 'loi', slot: 'skin', grade: 3, up: 0, chips: [], w: 2, h: 2 } }]; return st; }"; DROP = "document.querySelectorAll('#edges i.drop').length"; seenA = []
    for at in ((7, -4.9), (1, -10.6), (4, 2)): js("window.__dungeon.patch(" + LOOT % at + ")"); page.wait_for_timeout(1500); seenA.append(js(DROP))
    check("아래 표시줄에 가리거나 화면 밖인 물건은 화살표가 가리키고, 보이는 물건에는 없음", seenA == [1, 1, 0], seenA)
    # 상자에서 멀어도 할 일이 보인다: 아래 안내, 화면 밖이면 금빛 화살표, 멀리서 F 를 누르면 안내가 반짝인다
    js("window.__dungeon.patch(s => { s.runner.x = 0; s.runner.y = 9.8; s.ground = []; return s; })"); page.wait_for_timeout(1200); inb = js("(() => { const [x, y, ok] = window.__dungeon.view.toScreen(0, 3.6, 1); return ok && x > 0 && x < innerWidth && y > 0 && y < innerHeight && !document.querySelector('#edges i.gold'); })()")   # 화면 안에 보이면 화살표는 없다
    js("window.__zm = window.__dungeon.view.zoomT; window.__dungeon.view.zoomT = 0.5; window.__dungeon.patch(s => { s.runner.x = 14.5; s.runner.y = -9.5; return s; })"); far = until("!!document.querySelector('#edges i.gold')", 10); key("f"); say = js("[document.querySelector('#prompt').hidden, document.querySelector('#prompt').textContent, document.querySelector('#prompt').classList.contains('nudge'), window.__dungeon.state.run.opened]")
    js("window.__dungeon.view.zoomT = window.__zm"); check("상자가 멀거나 화면 밖이어도 어디로 가서 무엇을 누를지 보임", far and inb and not say[0] and "가까이 가서" in say[1] and say[2] and not say[3], [far, inb, say])
    js("window.__dungeon.patch(s => { s.runner.x = 0; s.runner.y = 1.2; s.ground = []; return s; })"); frames()
    # 연타는 화면 안에서 이어 누른다: 밖에서 하나씩 보내면 느린 컴퓨터에서는 창이 뜨고 한참 뒤에야 도착해 연타가 아니게 된다
    js("(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), hit = () => { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code: 'KeyF', key: 'f', bubbles: true, cancelable: true })); }; hit(); for (let i = 0; i < 4000 && document.querySelector('#center').dataset.kind !== 'clear'; i++) await wait(10); for (let i = 0; i < 8; i++) { hit(); await wait(40); } })()")
    kept = js("[document.querySelector('#center').dataset.kind, window.__dungeon.state.mode]"); until("!document.querySelector('#center .wait')", 10); time.sleep(0.6); lab = js("document.querySelector('#center .row').textContent")
    if "넣기" in lab: key("f"); time.sleep(0.6); lab = js("document.querySelector('#center .row').textContent")   # 이번 판에 장비가 나왔으면 첫 F 는 넣기다
    twice = [js("getComputedStyle(document.querySelector('#target')).visibility")]; key("f"); until("window.__dungeon.state.mode === 'field'", 3)
    check("보상 창이 떠 있는 동안 위쪽의 같은 제목은 숨음", twice == ["hidden"], twice)
    check("상자를 열던 F 연타로 보상 창이 넘어가지 않고, 다 본 뒤 F 한 번에 나감", kept == ["clear", "rift"] and "나가기 F" in lab and js("window.__dungeon.state.mode") == "field", [kept, lab, js("window.__dungeon.state.mode")])
    js("window.__dungeon.act({ t: 'leave' })"); until("window.__dungeon.state.mode === 'field'")
    # 시야각은 뒤따라가는 시점에서만 바뀌고, 카메라 거리는 시점마다 따로 기억해 설정에 남는다
    js("import('/dungeon/options.js').then(m => m.setOpt('fov', 75))"); was = js("[window.__dungeon.view.chase.want, window.__dungeon.view.chase.on, window.__dungeon.view.chase.k, window.__dungeon.state.mode]"); js("window.__dungeon.view.chase.want = true"); wide = until("window.__dungeon.view.chase.on && Math.abs(window.__dungeon.view.cam.fov - 75) < 0.1", 8); js("window.__dungeon.view.zoomT = 1.3")
    js("window.__dungeon.act({ t: 'quick', tier: 1 })"); until("window.__dungeon.state.mode === 'rift'"); same = until("Math.abs(window.__dungeon.view.cam.fov - 58) < 0.1", 8); js("window.__dungeon.view.zoomT = 0.8")
    cams = js("(() => { const o = JSON.parse(localStorage.getItem('dungeon.opt')); return [o.fov, o.camC, o.camT]; })()"); check("시야각은 싸움터에 번지지 않고, 카메라 거리는 시점마다 따로 기억", wide and same and cams == [75, 130, 80], [was, wide, same, cams]); js(f"window.__dungeon.view.chase.want = {'true' if was[0] else 'false'}")
    js("import('/dungeon/options.js').then(m => { m.setOpt('fov', 58); m.setOpt('camC', 100); m.setOpt('camT', 100); })")
    js("window.__dungeon.act({ t: 'leave' })"); until("window.__dungeon.state.mode === 'field'"); js("window.__dungeon.patch(st => { st.credit = 888; return st; })"); frames()
    js("window.__dungeon.view.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()")
    lost = until("document.querySelector('#msg').classList.contains('bad') && !document.querySelector('#msg').hidden && document.querySelector('#msg').textContent.includes('저장')", 15); time.sleep(1)
    if os.environ.get("SHOT11"): page.screenshot(path=os.environ["SHOT11"])
    
    with page.expect_navigation(timeout=180000): js("document.querySelector('#msg button').click()")
    page.wait_for_selector("#menu .mrow", timeout=180000); until(TITLE); js(PICK % "이어하기")
    check("그래픽이 끊기면 저장하고 알리며, 다시 열면 이어짐", lost and until("window.__dungeon.state?.credit === 888", 20), (lost, js("window.__dungeon.state?.credit")))

    # 싸우다 끊은 판: 첫 화면에 하던 판이 적히고, 이어 하면 아무 단추나 누를 때까지 멈춰 있다
    js("window.__dungeon.act({ t: 'quick', tier: 1 })"); js("window.__dungeon.patch(s => { s.run.time = 300; return s; })"); page.wait_for_timeout(700); page.reload(timeout=180000); page.wait_for_selector("#menu .mrow", timeout=180000); until(TITLE)
    line = js("document.querySelector('#menu').innerText"); js(PICK % "이어하기"); until("window.__dungeon.state?.mode === 'rift'"); t0 = js("window.__dungeon.state.t"); page.wait_for_timeout(2500); t1 = js("window.__dungeon.state.t"); say = js("document.querySelector('#prompt').textContent"); key("q"); go = until(f"window.__dungeon.state.t > {t1} + 5", 10)
    check("싸우다 끊은 판은 첫 화면에 적히고, 이어 하면 단추를 누를 때까지 멈춰 있음", "하던 판: 90초 폭주 1등급" in line and t0 == t1 and "아무 단추나" in say and go and js("document.querySelector('#prompt').hidden || !document.querySelector('#prompt').textContent.includes('아무 단추나')"), [t0, t1, say, go, line[-160:]])
    js("window.__dungeon.act({ t: 'leave' })"); until("window.__dungeon.state.mode === 'field'")

    # 보통 저장이 끝나기 전에 창이 닫혀도(느린 컴퓨터) 마지막 순간까지 남고, 지운 칸은 되살아나지 않는다
    js("IDBObjectStore.prototype.put = () => { throw new Error('느림'); }; window.__dungeon.patch(s => { s.credit = 777; return s; }); const was = localStorage.getItem('dungeon.slot') || '0', none = [0, 1, 2].find(i => String(i) !== was); window.name = String(none)")
    js("new Promise(r => { const q = indexedDB.open('cic-dungeon'); q.onsuccess = () => { const t = q.result.transaction('save', 'readwrite'), o = t.objectStore('save'), g = o.get('slot' + window.name); g.onsuccess = () => { window.__gone = g.result; o.delete('slot' + window.name); o.delete('slot' + window.name + 'b'); localStorage.setItem('dungeon.last' + window.name, JSON.stringify({ v: 1, at: Date.now() + 1e6, state: g.result?.state || {} })); }; t.oncomplete = r; }; })")
    page.reload(timeout=180000); page.wait_for_selector("#menu .mrow", timeout=180000); until(TITLE); js(PICK % "이어하기"); until("window.__dungeon.state?.mode === 'field'"); got = js("window.__dungeon.state.credit")
    left = js("new Promise(r => { const q = indexedDB.open('cic-dungeon'); q.onsuccess = () => { const g = q.result.transaction('save').objectStore('save').get('slot' + window.name); g.onsuccess = () => r([!!g.result, localStorage.getItem('dungeon.last' + window.name)]); }; })")
    check("저장이 끝나기 전에 닫혀도 마지막 순간까지 남고, 지운 칸은 되살아나지 않음", got == 777 and left == [False, None], [got, left])
    js("window.__dungeon.patch(s => { s.credit = 888; return s; })")

    # 스킬 칸 고르기: 다른 칸의 스킬을 고르면 서로 자리를 바꾸고, 설명이 고르는 창을 가리지 않는다. 도움말은 내려도 갈래가 남는다
    js("window.__dungeon.patch(s => { window.__eq = [s.equipped, { ...s.skills }]; for (const id of ['디지털 비', '데이터', '회로']) s.skills[id] ||= { level: 0, xp: 0 }; s.equipped = ['디지털 비', '데이터', '회로']; return s; })"); time.sleep(0.3)
    js("document.querySelectorAll('#skillBar .slot')[1].click()"); pk = "[...document.querySelectorAll('#picker .slot')]"; n = js(f"[{pk}.filter(e => e.querySelector('.key')).length, document.querySelectorAll('#picker .now').length]"); js(f"{pk}[2].dispatchEvent(new MouseEvent('mouseenter'))"); gap = js("(() => { const a = document.querySelector('#tip').getBoundingClientRect(), b = document.querySelector('#picker').getBoundingClientRect(); return a.right <= b.left || a.left >= b.right; })()")
    js(f"{pk}[2].click()"); time.sleep(0.3); eq = js("window.__dungeon.state.equipped"); check("스킬 칸 고르기에서 다른 칸의 스킬을 고르면 자리를 맞바꿈", n == [3, 1] and gap and eq[:3] == ["회로", "데이터", "디지털 비"], [n, gap, eq])
    js("document.querySelectorAll('#skillBar .slot')[2].click()"); js("document.querySelector('#picker .none').click()"); time.sleep(0.3); eq = js("window.__dungeon.state.equipped"); check("스킬 칸 하나를 비워도 나머지 키는 그대로", eq == ["회로", None, "디지털 비"], eq)
    js("window.__dungeon.patch(s => { [s.equipped, s.skills] = window.__eq; return s; })"); key("h"); js("document.querySelector('#panelL').scrollTop = 900"); time.sleep(0.2); st = js("(() => { const p = document.querySelector('#panelL').getBoundingClientRect(), q = document.querySelector('.hstick').getBoundingClientRect(); return q.top - p.top; })()"); js("[...document.querySelectorAll('.hbar button')].find(b => b.textContent === '마을').click()"); time.sleep(0.2)
    check("도움말을 내려도 갈래가 남고, 고르면 맨 위부터", 30 < st < 60 and js("document.querySelector('#panelL').scrollTop") == 0, st); js("[...document.querySelectorAll('.hbar button')][0].click()"); key("h")
    # 직업 지도: 누르면 설명이 창 안으로 올라오고, 「지도로」로 돌아간다
    key("j"); time.sleep(0.3); js("document.querySelector('#panelL g.n[data-id=\"아카이버\"]').dispatchEvent(new MouseEvent('mouseenter'))"); jt = js("document.querySelector('#tip').textContent"); js("document.querySelector('#panelL g.n[data-id=\"아카이버\"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))"); until("(() => { const y = document.querySelector('#jobCard').getBoundingClientRect().top - document.querySelector('#panelL').getBoundingClientRect().top; return y > 0 && y < 120; })()", 3); time.sleep(0.3)
    jc = js("[document.querySelector('#jobCard .t').textContent, document.querySelector('#jobCard').getBoundingClientRect().top - document.querySelector('#panelL').getBoundingClientRect().top]"); js("document.querySelector('#jobCard .totop').click()"); until("document.querySelector('#panelL').scrollTop === 0", 3); up = js("document.querySelector('#panelL').scrollTop")
    check("직업을 가리키면 조건, 누르면 설명으로 옮겨 감", "다음:" in jt and "조사 단계" in jt and jc[0].startswith("아카이버") and 0 < jc[1] < 120 and up == 0, [jt[:60], jc, up]); key("j")
    # 싸움 화면: 1초가 안 되는 기본 공격은 숫자 없이 그늘만, 효과 그림은 초당 장면 수 글자와 겹치지 않는다
    js("window.__dungeon.view && import('/dungeon/options.js').then(m => m.setOpt('fps', true))"); js("window.__dungeon.patch(s => { s.runner.cds['기본 공격'] = 6; s.jobData = 5; const id = s.equipped.find(Boolean); if (id) s.runner.cds[id] = 60; return s; })"); page.wait_for_timeout(60)
    cd = js("[document.querySelectorAll('#skillBar .cd')[0].textContent, window.__dungeon.state.equipped.some(Boolean) ? document.querySelectorAll('#skillBar .cd')[1 + window.__dungeon.state.equipped.findIndex(Boolean)].textContent : '1', document.querySelector('#buffs').getBoundingClientRect().top - document.querySelector('#fps').getBoundingClientRect().bottom]"); check("기본 공격 칸은 숫자가 깜빡이지 않고, 효과 그림이 장면 수 글자 아래에 놓임", cd[0] == "" and cd[1] != "" and cd[2] >= 0, cd)
    js("import('/dungeon/options.js').then(m => m.setOpt('fps', false))"); js("window.__dungeon.patch(s => { s.jobData = 0; return s; })")
    # 동네 사람(FLD-13): 할 말이 있을 때만 단추가 붙고, 쉬면 채워지고, 강화할 것이 있으면 바로 고르게 한다
    if js("window.__dungeon.state.mode") != "field": js("window.__dungeon.act({t:'leave'})")
    js("(async () => { const m = await import('/dungeon/engine/game.js'); window.__n = Object.fromEntries(m.npcSpots(window.__dungeon.ctx).map(n => [n.role, n])); })()"); until("!!window.__n")
    keepS = js("(() => { const s = window.__dungeon.state; return JSON.stringify([s.credit, s.materials, s.runner.hp, s.runner.flasks]); })()")
    stand = lambda role, extra: (js("window.__dungeon.patch(s => { const n = window.__n['" + role + "']; s.ground = s.ground.filter(d => (d.where || 'field') !== 'field'); s.runner.x = n.x + 0.9; s.runner.y = n.y + 0.9; " + extra + " return s; })"), page.wait_for_timeout(500))
    stand("쉼터", "s.runner.hp = 30; s.runner.flasks = [1, 2];"); game_wait(0.4); key("f"); hurt = js(TALK); key("f"); frames(); hp = js("window.__dungeon.state.runner.hp"); page.wait_for_timeout(300); done = js(TALK)
    page.mouse.move(5, 400); js("window.__dungeon.patch(s => { s.runner.x += 30; return s; })"); game_wait(2); gone = js(TALK)
    stand("쉼터", ""); game_wait(0.4); key("f"); whole = js(TALK)
    check("쉼터지기가 닳았을 때만 쉬기를 권하고, 쉬면 차고, 멀어지면 사라지고, 다 차면 혼잣말만", hurt[0] and "닳았네" in hurt[1] and hurt[2] and hp > 30 and "채웠어" in done[1] and not gone[0] and whole[0] and not whole[2], [hurt, hp, done, gone, whole])
    stand("공방", "s.credit = 0; s.materials = {};"); game_wait(0.4); key("f"); poor = js(TALK)
    stand("공방", "s.credit = 9999; s.materials = { 바이러스: 999 };"); game_wait(0.4); key("f"); rich = js(TALK)
    if not js("!document.querySelector('#panelR').hidden"): key("f"); frames()
    arm = js("[document.querySelector('#panelR').hidden, document.querySelector('#panelR').innerHTML.includes('armed') || !!document.querySelector('.armed')]"); key("Escape"); key("Escape")
    check("정비공은 강화할 수 있을 때만 권하고 바로 고르게 함", poor[0] and not poor[2] and (rich[2] or arm[0] is False) and arm[0] is False and arm[1], [poor, rich, arm])
    js("(k => { const [c, m, h, f] = JSON.parse(k); window.__dungeon.patch(s => { s.credit = c; s.materials = m; s.runner.hp = h; s.runner.flasks = f; return s; }); })(" + repr(keepS) + ")"); js("if (!document.querySelector('#panelR').hidden) document.querySelector('#panelR .x')?.click()")
    # 끼우기·강화: 무엇이 얼마나 달라졌는지 말하고 그 부품이 빛나며, 알림이 설명 창에 가리지 않는다
    js("window.__was = JSON.stringify([window.__dungeon.state.gear, window.__dungeon.state.credit, window.__dungeon.state.materials])")
    js("window.__dungeon.patch(s => { s.credit = 9999; s.materials = { 바이러스: 999 }; s.gear.skin = { id: 'fs0', slot: 'skin', grade: 0, up: 0, chips: [] }; s.gear.bag.push({ id: 'fs1', slot: 'skin', grade: 1, up: 0, chips: [] }); return s; })")
    if js("document.querySelector('#panelR').hidden"): key("i")
    js("window.__dungeon.act({ t: 'fit', item: 'fs1' })"); page.wait_for_timeout(150); worn1 = js("document.querySelector('#toasts').innerText")
    at = js("(() => { const b = document.querySelector('#panelR .eq[data-slot=skin] .item').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()"); page.mouse.move(*at); page.wait_for_timeout(200); page.keyboard.down("Shift"); page.mouse.click(*at); page.keyboard.up("Shift"); page.wait_for_timeout(250)
    up1 = js("(() => { const t = [...document.querySelectorAll('#toasts div')].find(e => e.textContent.includes('강화 +')), b = t?.getBoundingClientRect(), P = document.querySelector('#panelR').getBoundingClientRect(); return [t?.textContent || '', !!document.querySelector('#panelR .eq .item.lit'), !!b && b.right <= P.left, +getComputedStyle(document.querySelector('#toasts')).zIndex > (+getComputedStyle(document.querySelector('#tip')).zIndex || 0)]; })()")
    check("끼우고 강화하면 달라진 값과 빛이 보이고 알림이 가리지 않음", "최대 체력 20 → 30" in worn1 and "최대 체력 30 → 33" in up1[0] and all(up1[1:]), [worn1, up1])
    # 부품을 누르면 끼운 것과 벗은 것이 같은 칸에서 맞바뀌고 나머지는 움직이지 않는다(줄을 세워 두어도, 강화해도). 잇달아 두 번 눌러도 도로 벗지 않는다
    js("window.__was5 = JSON.stringify([window.__dungeon.state.gear, window.__dungeon.state.credit, window.__dungeon.state.materials]); window.__dungeon.patch(s => { s.credit = 9999; s.materials = { 바이러스: 999 }; for (let i = 0; i < 6; i++) s.gear.bag.push({ id: 'sw' + i, slot: ['skin', 'nerve'][i % 2], grade: 1, up: i, chips: [] }); return s; })")
    if js("document.querySelector('#panelR').hidden"): key("i")
    for _ in range(3):
        if "등급" in js("document.querySelector('.bagbar button').textContent"): break
        js("document.querySelector('.bagbar button').click()")
    order = "[...document.querySelectorAll('#panelR .grid .item')].map(e => e.dataset.id)"; cell = lambda i: js("i => { const e = [...document.querySelectorAll('#panelR .grid .item')].find(e => e.dataset.id === i); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }", i)
    o0 = js(order); on0 = js("window.__dungeon.state.gear.skin?.id"); page.mouse.click(*cell("sw2"), click_count=2, delay=20); page.wait_for_timeout(200); o1 = js(order); c3 = cell("sw3"); page.mouse.move(*c3); page.keyboard.down("Shift"); page.mouse.click(*c3); page.mouse.click(*c3); page.keyboard.up("Shift"); page.wait_for_timeout(150); o2 = js(order)
    up3 = js("window.__dungeon.state.gear.bag.find(p => p.id === 'sw3').up"); check("끼우거나 강화해도 나머지 물건이 움직이지 않고, 두 번 눌러도 한 번만 끼움", js("window.__dungeon.state.gear.skin.id") == "sw2" and o1 == [on0 if x == "sw2" else x for x in o0] and o2 == o1 and up3 == 5, [o0, o1, o2, up3])
    js("(() => { const [g, c, m] = JSON.parse(window.__was5); window.__dungeon.patch(s => { s.gear = g; s.credit = c; s.materials = m; return s; }); })()")
    # 합성할 것이 여러 갈래여도 단추가 한 줄이라 물건 칸이 줄지 않고, 이름은 어디서나 같다
    js("window.__dungeon.patch(s => { for (let i = 0; i < 9; i++) s.gear.bag.push({ id: 'mg' + i, slot: ['arm', 'skin', 'nerve'][i % 3], family: i % 3 ? undefined : '날', grade: 0, up: 0, chips: [] }); return s; })"); key("i"); key("i")
    mg = js("[document.querySelector('.merge').offsetHeight, [...document.querySelectorAll('.merge button')].map(b => b.textContent)]"); page.hover(".merge button:last-of-type"); mt = js("document.querySelector('#tip').textContent")
    wide = js("(() => { const s = document.createElement('style'); s.textContent = '* { letter-spacing: .12em !important; }'; document.head.append(s); const D = window.__dungeon, g = D.state.gear.bag; D.patch(q => { q.gear.bag = g.slice(); return q; }); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyI' })); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyI' })); const m = document.querySelector('.merge'), r = [m.offsetHeight, m.className]; s.remove(); return r; })()")
    check("글자가 넓은 컴퓨터에서도 합성 단추가 한 줄(그림 단추로 바뀜)", wide[0] < 48 and "many" in wide[1], wide)
    js("window.__dungeon.act({ t: 'merge', ids: ['mg1', 'mg4', 'mg7'] })"); until("document.querySelector('#toasts').innerText.includes('합성:')", 2); page.wait_for_timeout(100); mn = js("document.querySelector('#toasts').innerText")
    check("합성 단추가 한 줄이고 자세한 것은 설명에 있음", mg[0] < 48 and len(mg[1]) >= 4 and "3개를 합친다" in mt and "피부·골격 부품" in mn, [mg, mt, mn])
    key("i"); page.mouse.move(700, 500); js("(() => { const [g, c, m] = JSON.parse(window.__was); window.__dungeon.patch(s => { s.gear = g; s.credit = c; s.materials = m; return s; }); })()")
    # 오래 키운 사람: 스킬이 열아홉이어도 두 화면 안에서 바꿔 끼우고, 끝까지 익힌 스킬에 다음 단계를 말하지 않으며, 고를 변형을 알려 준다
    js("(() => { for (const x of document.querySelectorAll('#panelL .x, #panelR .x')) x.click(); })()"); js("window.__was2 = JSON.stringify([window.__dungeon.state.skills, window.__dungeon.state.equipped, window.__dungeon.state.jobs, window.__dungeon.state.jobVar, window.__dungeon.state.rank])")
    js("""(async () => { const m = await import('/dungeon/engine/game.js'), D = window.__dungeon, C = D.ctx.C, J = C.tables.jobs, ids = [...Object.keys(m.emergeProgress(D.state, D.ctx)), ...J.map(j => j['스킬'])];
      D.patch(s => { ids.forEach((id, i) => s.skills[id] = { level: i % 2 ? 3 : C['skl.max_level'], xp: 3, xpBy: {}, embodied: false, branch: null }); s.equipped = ids.slice(0, 2); s.jobs = { 레인메이커: 3 }; s.jobVar = {}; return s; }); })()"""); frames()
    if js("window.__dungeon.state.mode") != "field": js("window.__dungeon.act({t:'leave'})")
    key("k"); sk = js("(() => { const L = document.querySelector('#panelL'); return [L.scrollHeight / L.clientHeight, document.querySelectorAll('.skrow.can').length, /10단계 · 다음 단계까지/.test(L.textContent), L.textContent.includes('끝까지 익혔다')]; })()"); key("k")
    check("스킬이 열아홉이어도 스킬 창이 두 화면 안이고, 끝까지 익힌 것을 바르게 말함", sk[0] <= 2 and sk[1] == 19 and not sk[2] and sk[3], sk)
    due = "document.querySelector('.menus [data-panel=job]').classList.contains('new')"; seen = until(due, 5); key("j"); btn = js("[...document.querySelectorAll('[data-due]')].map(e => e.dataset.due)"); js("document.querySelector('[data-due]').click()"); frames(); js("document.querySelector('#jobVar button').click()"); gone = until("!" + due, 5); key("j")
    check("고를 수 있는 직업 변형을 단추에 알리고, 고르면 표시가 사라짐", seen and btn == ['레인메이커'] and gone and js("!!window.__dungeon.state.jobVar['레인메이커']"), [seen, btn, gone])
    js("(() => { const [k, e, j, v, r] = JSON.parse(window.__was2); window.__dungeon.patch(s => { s.skills = k; s.equipped = e; s.jobs = j; s.jobVar = v; s.rank = r; return s; }); })()"); frames()
    # 몹 도감: 성질마다 묶여 무엇이 잘 듣는지 보이고, 모르는 몹은 성질을 말하지 않는다
    js("window.__was3 = JSON.stringify([window.__dungeon.state.research, window.__dungeon.state.traitSeen]); window.__dungeon.patch(s => { s.research = { '연결됨 돌진': 33, '연결됨 추격': 7, '쇠 몸 무리': 60, '드러난 회로 엘리트': 1 }; s.traitSeen = ['연결됨 돌진', '연결됨 추격', '쇠 몸 무리']; return s; })"); frames(); key("l")
    bt = js("[...document.querySelectorAll('#panelL .trait')].map(e => e.textContent)"); pt = js("document.querySelector('#panelL').textContent"); key("l")
    check("몹 도감이 성질마다 묶여 잘 듣는 속성을 알려 주고, 모르는 몹의 성질은 말하지 않음", len(bt) == 3 and "쇠 몸전기가 잘 듣고, 바이러스가 덜 듣는다" in bt[0] and "연결됨바이러스가 잘 듣고, 열이 덜 듣는다" in bt[1] and "모르는" in bt[2] and "드러난 회로" not in pt and "채우면 습성을 안다" in pt, bt)
    js("(() => { const [r, t] = JSON.parse(window.__was3); window.__dungeon.patch(s => { s.research = r; s.traitSeen = t; return s; }); })()"); frames()
    # 건물 조사: 연 상자 수가 보이고, 지식 창이 모으는 방법을 알려 준다
    if js("window.__dungeon.state.mode") != "field": js("window.__dungeon.act({t:'leave'})")
    js("(() => { for (const x of document.querySelectorAll('#panelL .x, #panelR .x')) x.click(); const D = window.__dungeon, b = D.ctx.city.buildings.find(b => b.doors.length && D.ctx.city.at(b.doors[0][0] - b.doors[0][2] * 2, b.doors[0][1] - b.doors[0][3] * 2) === b.id + 2 && !D.state.surveyed[b.id]), d = b.doors[0]; window.__b = b; D.patch(s => { s.runner.x = d[0] - d[2] * 2; s.runner.y = d[1] - d[3] * 2; return s; }); })()"); page.wait_for_timeout(600)
    drawn = "window.__dungeon.view.boxes.set.filter(q => q.G.visible && q.shut.visible).length"; js("window.__dungeon.view.boxes.id = -1"); frames(); shown = js(drawn)
    want = js("(async () => { const m = await import('/dungeon/engine/game.js'), D = window.__dungeon, L = m.boxesOf(D.ctx, D.state.seed, window.__b.id), g = D.state.surveyed[window.__b.id] || 0; window.__L = L; return L.filter((_, i) => !(g & (1 << i))).length; })()")
    check("건물 안의 상자가 화면에 보임", shown == want and shown > 0, [shown, want])
    ob = "document.querySelector('#objective').textContent"; js("window.__dungeon.patch(s => { s.surveyed[window.__b.id] = 0; const d = window.__b.doors[0]; s.runner.x = d[0] - d[2] * 0.8; s.runner.y = d[1] - d[3] * 0.8; return s; })"); page.wait_for_timeout(300); first = js(ob); js("window.__dungeon.patch(s => { s.surveyed[window.__b.id] = 1; return s; })"); page.wait_for_timeout(400); one = js(ob); js("window.__dungeon.patch(s => { s.surveyed[window.__b.id] = 1023; return s; })"); page.wait_for_timeout(400); full = js(ob)
    js("window.__dungeon.patch(s => { s.surveyed[window.__b.id] = 3; const q = window.__L[2]; s.runner.x = q[0]; s.runner.y = q[1]; return s; })"); got = until("/(조각 \\+|지식 \\d)/.test(document.querySelector('#banner .bt')?.textContent || '')", 8); check("다 조사하면 얻은 것이 크게 보임", got, js("document.querySelector('#banner').textContent"))
    until("document.querySelector('#banner').classList.contains('on')", 3); js("(() => { const b = document.querySelector('#banner'), f = () => { b.classList.add('on'); b.hidden = false; window.__hb = requestAnimationFrame(f); }; f(); })()"); key("f")   # 큰 글을 잡아 둔 채 알림을 띄운다
    ov = js("(() => { cancelAnimationFrame(window.__hb); const t = [...document.querySelectorAll('#toasts div')].at(-1), a = t?.getBoundingClientRect(), b = document.querySelector('#banner').getBoundingClientRect(); return [t?.textContent, a?.top, b.bottom]; })()"); check("건물 안에서 줍기를 누르면 할 일을 말하고, 알림이 큰 글과 겹치지 않음", bool(ov[0]) and "다 조사했다" in ov[0] and ov[1] >= ov[2], ov)
    check("건물 안에서 연 상자 수가 보임", "건물 조사" in first and "연 상자 0" in first and "연 상자 1" in one and "다 조사했다" in full, [first, one, full])
    key("l"); how = js("document.querySelector('#panelL').textContent"); check("지식 창에 모으는 방법과 나오는 건물이 보임", "상자를 모두 열면" in how and "상가 건물에서 나온다" in how and "업무·공공·교육 건물에서 나온다" in how, how[:200]); key("l")
    # 큰 지도: 안 가 본 곳도 길이 흐리게 보이고, 가 본 곳은 다시 켜도 남는다
    BITS = "[...window.__dungeon.view.seenBits].reduce((n, v) => n + v.toString(2).split('1').length - 1, 0)"
    if js("window.__dungeon.state.mode") != "field": js("window.__dungeon.act({t:'leave'})"); frames()
    n0 = js(BITS); far = js("(() => { const v = window.__dungeon.view, g = v.seen.getContext('2d').getImageData(0, 0, v.seen.width, v.seen.height).data, S = new Set(); for (let i = 0; i < g.length; i += 4 * 97) S.add(g[i] + ',' + g[i + 1]); return S.size; })()")
    key("Escape"); time.sleep(1); page.reload(); page.wait_for_function("window.__dungeon && document.querySelector('#msg').hidden"); until("document.querySelector('#menu .mrow')"); time.sleep(0.5); page.keyboard.press("Enter"); until("window.__dungeon.state?.mode === 'field'", 15); frames(); n1 = js(BITS)
    check("안 가 본 곳도 지도에 길이 흐리게 보이고, 가 본 곳은 다시 켜도 남음", n0 >= 2 and n1 >= n0 and far >= 4, [n0, n1, far])
    # 마우스 단추를 겹쳐 눌러도 스킬이 나가고, 뗀 단추가 눌린 채 남지 않는다. 휠·옆 단추에 동작을 걸 수 있고 화면의 키 이름이 따라 바뀐다
    js("(async () => { const m = await import('/dungeon/engine/game.js'), D = window.__dungeon, id = Object.keys(m.emergeProgress(D.state, D.ctx))[0]; window.__was4 = JSON.stringify([D.state.skills, D.state.equipped]); D.patch(s => { s.skills[id] = { level: 1, xp: 0, xpBy: {}, embodied: false, branch: null }; s.equipped = [id]; return s; }); })()"); frames()
    js("window.__dungeon.act({t:'quick',tier:1})"); until("window.__dungeon.state.mode === 'rift' || window.__dungeon.state.run?.phase === 'fight'", 8); page.wait_for_timeout(600)
    act = "[...document.querySelectorAll('#skillBar .active')].map(e => +e.dataset.i)"; page.mouse.move(820, 330); now = lambda want: (until(f"JSON.stringify({act}) === '{want}'", 2), js(act))[1]; page.mouse.down(); m1 = now([0]); page.mouse.down(button="right"); m2 = now([1])
    page.mouse.up(); page.wait_for_timeout(120); m3 = now([1]); page.mouse.up(button="right"); m4 = now([])
    check("왼쪽을 누른 채 오른쪽을 눌러도 스킬이 나가고, 떼면 눌린 채 남지 않음", [m1, m2, m3, m4] == [[0], [1], [1], []], [m1, m2, m3, m4])
    js("window.__dungeon.act({t:'leave'})"); frames(); js("(() => { const [k, e] = JSON.parse(window.__was4); window.__dungeon.patch(s => { s.skills = k; s.equipped = e; return s; }); })()"); js("for (const x of document.querySelectorAll('#panelL .x, #panelR .x')) x.click()"); frames()
    cdp = page.context.new_cdp_session(page); side = lambda n, bit: ([cdp.send("Input.dispatchMouseEvent", {"type": t, "x": 720, "y": 300, "button": n, "buttons": q, "clickCount": 1}) for t, q in (("mousePressed", bit), ("mouseReleased", 0))], page.wait_for_timeout(200))
    rowc = lambda t: (page.evaluate("t => [...document.querySelectorAll('#menu .mrow, #menu button')].find(e => e.textContent.trim().startsWith(t)).click()", t), page.wait_for_timeout(200))
    key("Escape"); rowc("설정"); rowc("키·단추"); rowc("가방"); side("back", 8); rowc("보는 시점"); key("b"); rowc("줍기"); key("g"); swap = js("document.querySelector('#toasts').innerText"); keyj = js("localStorage.getItem('dungeon.keys')")
    for _ in range(4):
        if js("document.body.classList.contains('onmenu')"): key("Escape")
    lh = js("document.querySelector('#lookHint').textContent"); side("back", 8); bag = js("!document.querySelector('#panelR').hidden"); side("back", 8); url = js("location.pathname"); lab = js("document.querySelector('.menus [data-panel=inv]').textContent")
    check("마우스 옆 단추에 가방을 걸 수 있고, 화면의 키 이름이 바꾼 키를 따름", '"inv":"Mouse4"' in keyj and bag and "B 위에서" in lh and "옆1" in lab and "바로 입장: F" in swap and url == "/dungeon/", [keyj, bag, lh, lab, swap, url])
    # 싸움터에서 나와 새 문이 켜질 때 멈칫하지 않게: 문 자리를 재는 데 도시 전체를 훑지 않는다(전에는 0.5초)
    door = js("(() => { const D = window.__dungeon, L = D.ctx.city.spots.map(([x, y, nx, ny, b]) => ({ x, y, nx, ny, b })), t = performance.now(), o = L.map(p => D.view.doors.proud(p)); return [Math.round(performance.now() - t), L.length, o.every(v => v >= 0 && v <= 1.6)]; })()")
    check("새 문을 세우는 계산이 화면을 멈추지 않음", door[0] < 400 and door[1] > 50 and door[2], door)
    # 안쪽으로 모으기: 옆으로 긴 화면에서 끝까지 모아도 표시끼리, 큰 지도와 작은 지도가 겹치지 않는다. 좁은 창에서는 그대로다
    box = "(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.right]; })"; js("(async () => { const o = await import('/dungeon/options.js'); o.setOpt('edge', 100); })()"); near = js(box + "('#lifeOrb')")[0]
    resize_to({"width": 2560, "height": 1080}); frames(); o1, o2, mm = js(box + "('#lifeOrb')"), js(box + "('#manaOrb')"), js(box + "('.mapbox')"); js("window.__dungeon.view.bigMap = true"); frames(); mb = js("(() => { const b = window.__dungeon.view.mapBox, u = window.__dungeon.view.ui; return b && [b.ox * u, (b.ox + b.W) * u]; })()"); js("window.__dungeon.view.bigMap = false")
    dk = js("[document.querySelector('.dock.left').getBoundingClientRect().right, document.querySelector('.menus').getBoundingClientRect().left]"); resize_to({"width": 1240, "height": 700}); frames(); far = js(box + "('#lifeOrb')")[0]
    js("(async () => { const o = await import('/dungeon/options.js'); o.setOpt('edge', 0); })()"); resize_to({"width": 1440, "height": 810}); frames(); check("표시를 안쪽으로 끝까지 모아도 겹치지 않고, 좁은 창에서는 그대로", o1[0] > 300 and abs(o1[0] - (2560 - o2[1])) < 3 and bool(mb) and mm[0] >= mb[1] and dk[0] < dk[1] and far < 20, [near, o1, o2, mm, mb, dk, far])
    # 폭주 방의 벽·구석에 서도 방이 화면을 채우고(그쪽 벽이 화면 끝 가까이), 러너는 구슬·스킬 칸에 가리지 않는다
    js("window.__dungeon.act({t:'quick',tier:1})"); until("window.__dungeon.state.run?.phase === 'fight'", 8); edge = []
    for x, y in ((18.5, 2), (-18.5, -12), (18.5, -12), (0, 12.5)):
        for _ in range(3): js(f"window.__dungeon.patch(s => {{ s.runner.x = {x}; s.runner.y = {y}; s.runner.hp = 110; return s; }})"); game_wait(0.5)
        edge.append(js("(() => { const D = window.__dungeon, r = D.state.runner, p = D.view.toScreen(r.x, r.y, 0.2), wall = D.view.toScreen(Math.sign(r.x) * 20, r.y, 0)[0], hid = ['#lifeOrb', '#manaOrb', '.dock.left', '.dock.right', '.mapring'].some(q => { const b = document.querySelector(q)?.getBoundingClientRect(); return b && p[0] + 16 > b.left && p[0] - 16 < b.right && p[1] > b.top && p[1] - 60 < b.bottom; }); return [hid, r.x > 9 ? (innerWidth - wall) / innerWidth : r.x < -9 ? wall / innerWidth : 0]; })()"))
    # 기둥 바로 뒤에 선 몹의 윗몸이 기둥에 가리지 않는다(카메라에서 몹까지 곧은 줄에 방의 물건이 없다)
    hid = js("(() => { const D = window.__dungeon, v = D.view, R = D.state.runner; let n = 0, seen = 0; for (const [x, y] of [[-10, -6], [10, -6], [-10, 6], [10, 6]]) { const p = v.cam.position.clone().set(x, 1.1, -(y + 1.6)), d = p.clone().sub(v.cam.position), far = d.length(); v.ray.set(v.cam.position, d.normalize()); const h = v.ray.intersectObject(v.rushRoom.G, true).filter(q => q.object.visible && q.distance < far - 0.2); n++; if (!h.length) seen++; } return [n, seen]; })()")
    check("기둥 뒤에 선 몹이 보임", hid[0] == hid[1] == 4, hid)
    js("window.__dungeon.act({t:'leave'})"); frames(); check("벽이나 구석에 서도 화면이 방으로 차고, 러너가 표시에 가리지 않음", not any(h for h, _ in edge) and max(v for _, v in edge) < 0.3, edge)
    # 못 움직이는 까닭이 러너 위에 뜨고, 상태 그림에 이름이 있다
    js("window.__dungeon.act({t:'quick',tier:1})"); until("window.__dungeon.state.run?.phase === 'fight'", 8); js("window.__dungeon.patch(s => { s.runner.hp = 100; s.runner.st.off = 40; s.runner.st.inf = 80; s.runner.st.heat = 50; return s; })"); until("window.__dungeon.view.stopped === '꺼짐' && document.querySelector('#buffs').textContent.includes('꺼짐')", 2); page.wait_for_timeout(300)
    gapt = js("[false, true].map(f => { const c = document.body.classList, w = c.contains('fpson'); c.toggle('fpson', f); const t = document.querySelector('#toasts').getBoundingClientRect().top - Math.max(...[...document.querySelectorAll('#buffs small')].map(e => e.getBoundingClientRect().bottom)); c.toggle('fpson', w); return t; })"); check("폭주의 알림이 상태 그림 아래에 뜸", min(gapt) >= 0, gapt)
    s1 = js("[window.__dungeon.view.stopped, document.querySelector('#buffs').textContent]"); js("window.__dungeon.patch(s => { Object.assign(s.runner.st, { off: 0, shock: 0, stun: 0 }); return s; })"); until("window.__dungeon.view.stopped !== '꺼짐'", 5); s2 = js("window.__dungeon.view.stopped"); js("window.__dungeon.act({t:'leave'})"); frames()
    check("움직이지 못하는 까닭이 러너 위에 뜨고, 상태 그림에 이름이 붙음", s1[0] == "꺼짐" and s2 != "꺼짐" and all(k in s1[1] for k in ("꺼짐", "감염", "과열", "%")), [s1, s2])
    # 가두기에서 이어지는 스킬 나무(SKL-17): 스킬 창에 늘 모두 보이고, 폭주에서 가둔 수가 차면 카드로 고른다
    pen0 = js("JSON.stringify(window.__dungeon.state.pen || null)"); js("window.__dungeon.patch(s => { s.pen = { n: 0, on: ['가두기'], walk: 99 }; return s; })"); key("k"); tree = js("(() => { const T = document.querySelector('#panelL .pentree'), P = document.querySelector('#panelL').getBoundingClientRect(); return T ? [T.querySelectorAll('.pn').length, T.querySelectorAll('.pn.on').length, T.querySelectorAll('.pn.can').length, [...T.querySelectorAll('.pn b')].every(e => { const r = e.getBoundingClientRect(); return r.left >= P.left && r.right <= P.right && e.scrollWidth <= e.clientWidth + 1; })] : null; })()"); key("k")
    js("window.__dungeon.act({t:'quick',tier:1})"); until("window.__dungeon.state.run?.phase === 'fight'", 8); js("window.__dungeon.patch(s => { s.pen.n = 4; s.runner.hp = 120; return s; })"); until("document.querySelectorAll('#center .fams.pen .fam').length === 3", 8); page.wait_for_timeout(900)
    fits = js("(() => { const c = document.querySelector('#center').getBoundingClientRect(), t = document.querySelector('#center .pentree').getBoundingClientRect(); return c.top >= 0 && c.bottom <= innerHeight && t.bottom <= c.bottom + 1; })()"); page.keyboard.press("1"); until("window.__dungeon.state.run?.phase === 'fight'", 5); got = js("window.__dungeon.state.pen.on.join()"); js("window.__dungeon.act({t:'leave'})"); frames(); keep = js("window.__dungeon.state.pen.on.length"); js("window.__dungeon.patch(s => { s.pen = %s || { n: 0, on: [], walk: 0 }; return s; })" % pen0)
    check("가두기 나무가 스킬 창에 모두 보이고, 가둔 수가 차면 카드로 고르며 나가도 남음", tree == [8, 1, 3, True] and fits and got == "가두기,모으기" and keep == 2, [tree, fits, got, keep])
    # 게임 코드를 못 받아도 말없이 멈추지 않고 까닭과 「다시 시도」가 뜬다(DGE-11)
    g = b.new_context(viewport={"width": 1280, "height": 720}).new_page(); g.route("**/dungeon/view.js*", lambda r: r.abort()); g.goto("http://localhost:8000/dungeon/", wait_until="commit")
    for _ in range(40):
        if g.evaluate("!!document.querySelector('#msg.bad button')"): break
        g.wait_for_timeout(250)
    lt = g.evaluate("document.querySelector('#msg')?.innerText || ''"); g.close(); check("게임 코드를 못 받으면 까닭과 다시 시도가 뜸", "불러오지 못했습니다" in lt and "다시 시도" in lt, lt[:120])
    check("켜고 끄기에 빈 값을 넘기지 않음", not js("window.__bad"), js("window.__bad"))
    check("콘솔 오류 없음", not errs, errs[:3])
    b.close()
sys.exit(1 if fails else 0)
