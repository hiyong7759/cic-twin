"""던전(/dungeon) 컨트롤러 조작 검사 — 가짜 Xbox 패드를 꽂아 이동·구르기·가방 열기·창 안 커서(끌어 놓기)·도움말을 확인한다.
존재 이유: 패드 조작은 사람이 매번 패드를 잡아 보지 않으면 고장을 모른다. 표준 매핑을 흉내 낸 가짜 패드로 같은 동작을 자동 검사한다.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/dungeon_pad_test.py   (실패하면 0 아닌 값으로 끝남)
"""
import os, sys, time
from playwright.sync_api import sync_playwright
from dungeon_soft import ARGS, LITE, SOFT

URL = "http://localhost:8000/dungeon/"
fails = []

def check(name, ok):
    print(("✓ " if ok else "✗ ") + name)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    page = b.new_page(viewport={"width": 1600, "height": 900})
    errs = []; page.on("pageerror", lambda e: errs.append(str(e)))
    if SOFT: page.add_init_script(LITE)
    page.add_init_script("""
      window.__pad = { connected: true, axes: [0,0,0,0], buttons: Array.from({length:17}, () => ({pressed:false, value:0})) };
      window.__rumbles = []; window.__pad.vibrationActuator = { playEffect: (t, o) => { window.__rumbles.push(o); return Promise.resolve(); } };
      navigator.getGamepads = () => [window.__pad];
      localStorage.removeItem('dungeon.save'); localStorage.setItem('dungeon.view', 'top'); localStorage.setItem('dungeon.first', '1');
    """)
    if os.environ.get("PAD_SLOW"): page.context.new_cdp_session(page).send("Emulation.setCPUThrottlingRate", {"rate": int(os.environ["PAD_SLOW"])})   # 느린 컴퓨터 흉내(검사가 느려도 되는지)
    page.goto(URL, timeout=180000)
    page.wait_for_function("window.__dungeon && document.querySelector('#msg').hidden", timeout=180000)
    def until(expr, limit=40, step=0.25):
        t = time.time(); limit *= 4 if SOFT else 1   # 그래픽카드가 없는 컴퓨터는 더 기다린다
        while time.time() - t < limit:
            if page.evaluate(expr): return True
            time.sleep(step)
        return False
    def press(i, t=0.35, done=None):   # 단추를 누른 채 done(JS 식)이 참이 될 때까지(없으면 t초) 유지 — 헤드리스가 느려도 한 프레임은 보게
        page.evaluate(f"window.__pad.buttons[{i}].pressed=true")
        if done: until(done, 40)
        else: time.sleep(t)
        page.evaluate(f"window.__pad.buttons[{i}].pressed=false")
        # 느린 컴퓨터(CI)는 놓은 것을 게임이 못 본 채 다음 단추를 누르면 눌림이 이어져 한 번으로 셈한다 → 프레임이 몇 번 돈 것을 확인하고 넘어간다
        page.evaluate("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))"); time.sleep(0.2)
    def frames(n):   # 화면을 n 번 그릴 때까지 기다림 — 헤드리스는 입력이 없으면 화면을 안 그려 게임 시간도 안 흐르므로, 「멈춤」은 sleep 이 아니라 이걸로 본다
        page.evaluate(f"new Promise(r => {{ let k = 0; const f = () => (++k >= {n} ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }})")
    check("첫 화면이 뜨고 새로 시작에 골라져 있음", page.evaluate("document.querySelector('#menu').classList.contains('p-title') && document.querySelector('#menu .mrow.at .mname').textContent === '새로 시작'"))
    press(0, done="document.querySelector('#center').dataset.kind === 'start'"); press(0, done="!!window.__dungeon.state")
    check("A 로 시작 창의 첫 팔 부품 고르기", page.evaluate("!!window.__dungeon.state"))
    # 단추 표시: 패드를 쥐면 패드 그림, 키보드를 누르면 키보드 글자, 다른 회사 패드면 그 회사 그림(사용자 2026-12-23)
    slot = lambda: page.evaluate("document.querySelector('#skillBar .slot .kc[data-key=Q]').innerText + '|' + document.querySelector('#skillBar .slot .kc[data-key=RMB]').textContent")
    RMB = "document.querySelector('#skillBar .slot .kc[data-key=RMB]').textContent"
    press(2, done=f"{RMB} === 'RB'"); a = slot(); page.keyboard.press("Digit9"); b1 = slot(); page.evaluate("window.__pad.id = 'DualSense (Vendor: 054c Product: 0ce6)'"); press(2, done=f"{RMB} === 'R1'"); c = slot(); page.evaluate("window.__pad.id = ''"); press(2, done=f"{RMB} === 'RB'"); d = slot()
    check("화면의 단추 그림이 쥔 기기를 따라 바뀜(Xbox → 키보드 → PlayStation → Xbox)", "RB" in a and b1.startswith("Q") and "R1" in c and d == a)
    if d != a: print("   (본 것)", a, b1, c, d)
    # 바로 입장(Y) 상자: 방향키로 등급을 옮기고 B 로 닫기
    press(3, done="document.querySelector('#center').dataset.kind === 'quick'"); press(15, done="document.querySelectorAll('#center [data-tier]')[1].classList.contains('pf')")
    moved = page.evaluate("document.querySelectorAll('#center [data-tier]')[1].classList.contains('pf')"); press(1, done="document.querySelector('#center').hidden")
    check("상자 안에서 방향키로 단추를 옮기고 B 로 닫음", moved and page.evaluate("document.querySelector('#center').hidden"))
    pos = lambda: page.evaluate("(()=>{const r=window.__dungeon.state.runner;return [r.x,r.y]})()")
    x0 = pos()[0]; page.evaluate("window.__pad.axes=[1,0,0,0]")
    ok = until(f"window.__dungeon.state.runner.x - {x0} > 3"); page.evaluate("window.__pad.axes=[0,0,0,0]")
    check("왼쪽 스틱으로 이동", ok)
    page.keyboard.press("v"); until("window.__dungeon.view.chase.on"); yaw0 = page.evaluate("window.__dungeon.view.chase.yaw"); page.evaluate("window.__pad.axes=[0,0,1,0]")
    ok = until(f"window.__dungeon.view.chase.yaw < {yaw0} - 0.3"); page.evaluate("window.__pad.axes=[0,0,0,0]"); page.keyboard.press("v")
    check("뒤따라가는 시점에서 오른쪽 스틱으로 둘러보기", ok and until("!window.__dungeon.view.chase.on"))
    # 구르기: B 를 누르고 바로 위쪽으로 — 구르는 동안 이동량이 걷기보다 크다
    page.evaluate("window.__pad.axes=[0,-1,0,0]")
    page.evaluate("window.__pad.buttons[1].pressed=true")
    ok = until("window.__dungeon.state.runner.roll > 0", 40, 0.05)   # 구르는 상태가 한 번이라도 켜지면 통과
    page.evaluate("window.__pad.buttons[1].pressed=false"); page.evaluate("window.__pad.axes=[0,0,0,0]")
    check("B 로 구르기(구르는 상태가 켜짐)", ok)
    check("구르기 때 러너가 구르기 동작을 재생함", page.evaluate("!!window.__dungeon.view.animSeen?.has('roll')"))
    # 가방 + 커서로 부품 끼우기(끌어 놓기)
    UNDER = "(() => { const c = document.querySelector('#padcur'); return c && !c.hidden ? document.elementFromPoint(parseFloat(c.style.left), parseFloat(c.style.top)) : null; })()"
    press(12, done="!document.querySelector('#panelR').hidden"); first = until(f"!!{UNDER}?.closest('#panelR .eq .item') && !document.querySelector('#tip').hidden && document.querySelector('#legend').textContent.includes('강화')", 10); press(1, done="document.querySelector('#panelR').hidden")
    page.evaluate("() => window.__dungeon.patch(st => { st.gear.skin = null; st.gear.bag.push({id:'t1', slot:'skin', grade:1, up:0, chips:[], w:2, h:2}); return st; })")
    press(12, done="!document.querySelector('#panelR').hidden"); until("!!document.querySelector('#padcur') && !document.querySelector('#padcur').hidden", 20)
    check("방향키 ↑ 로 가방 열림 + 커서 표시", page.evaluate("!document.querySelector('#panelR').hidden && !document.querySelector('#padcur').hidden"))
    check("가방을 열면 커서가 끼운 부품 위에서 시작해 설명과 강화 단추가 바로 보임", first)
    check("더 좋은 부품이 있으면 커서가 「더 좋은 부품 끼우기」 위에서 시작함", until(f"!!{UNDER}?.closest('.wear.hot')", 10))
    t_bag = page.evaluate("window.__dungeon.state.t")
    check("가방을 열어도 게임은 흐름(멈추지 않음)", until(f"window.__dungeon.state.t > {t_bag}", 20))
    def goto(t):
        t0 = time.time()
        while time.time() - t0 < 60:   # 느린 컴퓨터에서는 한 걸음이 커서 지나치므로, 정말 멈춰 선 자리를 보고 끝낸다
            cx, cy = page.evaluate("[parseFloat(document.querySelector('#padcur').style.left), parseFloat(document.querySelector('#padcur').style.top)]")
            dx, dy = t[0]-cx, t[1]-cy
            if abs(dx) < 14 and abs(dy) < 14:   # 13.2 픽셀보다 가까우면 기울기가 스틱 무시 범위(main.js dead 0.22) 안이라 더는 안 움직인다
                page.evaluate("window.__pad.axes=[0,0,0,0]"); frames(2)
                cx, cy = page.evaluate("[parseFloat(document.querySelector('#padcur').style.left), parseFloat(document.querySelector('#padcur').style.top)]")
                if abs(t[0]-cx) < 16 and abs(t[1]-cy) < 16: return True
                continue
            page.evaluate(f"window.__pad.axes=[{max(-1,min(1,dx/60))},{max(-1,min(1,dy/60))},0,0]"); frames(1)
            page.evaluate("window.__pad.axes=[0,0,0,0]"); frames(1)
        return False
    until("document.querySelectorAll('#panelR .item').length > 0", 20)
    item = page.evaluate("(()=>{const es=[...document.querySelectorAll('#panelR .grid .item')].map(e=>e.getBoundingClientRect()); if(!es.length) return null; const b=es[0]; return [b.x+b.width/2,b.y+b.height/2];})()")
    check("가방에 부품이 보임", item is not None)
    if item:
        goto(item); check("커서를 올리면 설명이 뜸", until("!document.querySelector('#tip').hidden", 20))
        page.evaluate("window.__pad.buttons[0].pressed=true"); frames(3)
        goto(page.evaluate("(()=>{const b=document.querySelector('.eq[data-slot=skin]').getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2];})()"))
        check("끌면 맞는 칸이 하이라이트", until("!!document.querySelector('.eq.drop')", 20))
        page.evaluate("window.__pad.buttons[0].pressed=false")
        check("A 를 놓으면 부품이 끼워짐", until("!!window.__dungeon.state.gear.skin", 20))
    # 칩: A 로 집고 꽂을 부품에서 A. 꽂은 칩에서 A 를 누르면 빠진다
    page.evaluate("() => window.__dungeon.patch(st => { st.chips.push({ id: 'pc1', attr: '물', grade: 0, up: 0 }); return st; })"); press(1, done="document.querySelector('#panelR').hidden"); press(12, done="!document.querySelector('#panelR').hidden && !!document.querySelector('.grid [data-id=pc1]')")
    mid = lambda q: page.evaluate("q => { const b = document.querySelector(q).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }", q)
    goto(mid('.grid [data-id=pc1]')); press(0); until("!!document.querySelector('.eq.take')", 20); goto(mid('.eq[data-slot=arm]')); press(0, done="window.__dungeon.state.gear.arm.chips[0] === 'pc1'"); inn = page.evaluate("window.__dungeon.state.gear.arm.chips[0] === 'pc1'")
    if inn: page.wait_for_timeout(400); goto(mid('.eq[data-slot=arm] .sock')); press(0); until("!window.__dungeon.state.gear.arm.chips.length", 20)
    check("칩을 A 로 집어 부품에 꽂고, 꽂은 칩에서 A 를 누르면 빠짐", inn and page.evaluate("!window.__dungeon.state.gear.arm.chips.length"))
    page.evaluate("() => window.__dungeon.patch(st => { st.chips = st.chips.filter(c => c.id !== 'pc1'); return st; })")
    press(1, done="document.querySelector('#panelR').hidden && document.querySelector('#panelL').hidden")
    check("B 로 창 닫힘", page.evaluate("document.querySelector('#panelR').hidden && document.querySelector('#panelL').hidden"))
    L = "document.querySelector('#panelL')"
    def panel_has(txt): return page.evaluate(f"!{L}.hidden && {L}.textContent.includes({txt!r})")
    seen = []
    for n, want in enumerate(["장착", "행동 8가지", "직업은 고르지 않는다", "몹 도감"]):   # 스킬 → 행동 기록 → 직업 지도 → 지식
        press(5 if n else 13, done=f"!{L}.hidden && {L}.textContent.includes({want!r})")
        seen.append(panel_has(want))
    press(1, done=f"{L}.hidden")
    # 스킬을 끼우면 줄이 위로 옮겨 가는데, 커서도 그 스킬을 따라간다(다음 누름이 옆 스킬에 가지 않게)
    page.evaluate("(async () => { const m = await import('/dungeon/engine/game.js'), D = window.__dungeon; window.__sk = JSON.stringify([D.state.skills, D.state.equipped]); D.patch(s => { for (const id of Object.keys(m.emergeProgress(s, D.ctx)).slice(0, 4)) s.skills[id] = { level: 2, xp: 0, xpBy: {}, embodied: false, branch: null }; s.equipped = []; return s; }); })()"); frames(3)
    HOV = "document.elementFromPoint(...(() => { const b = document.querySelector('#padcur').style; return [parseFloat(b.left), parseFloat(b.top)]; })())?.closest('.skrow')?.dataset.skill"
    press(13, done=f"!{L}.hidden"); frames(4); [press(13) for _ in range(6) if page.evaluate(HOV) in (None, "기본 공격")]; on1 = page.evaluate(HOV); press(0, done="window.__dungeon.state.equipped.length === 1"); frames(4); on2 = page.evaluate(HOV)
    check("스킬을 끼우면 커서가 그 스킬을 따라감", bool(on1) and on1 == on2 and page.evaluate("window.__dungeon.state.equipped[0]") == on1, ) or print("   (본 것)", on1, on2)
    # X 를 누른 뒤 칸의 단추를 누르면 그 칸에 들어간다. B 는 그만두기(창은 그대로), 기본 공격 칸은 받지 않는다
    EQ = "window.__dungeon.state.equipped"; press(2); frames(3); say = page.evaluate("document.querySelector('#legend').textContent"); lit = page.evaluate("document.body.classList.contains('placing')"); press(1); frames(3); stay = page.evaluate(f"!{L}.hidden && !document.body.classList.contains('placing') && {EQ}[0]") == on1
    press(2); press(7); frames(2); still = page.evaluate("document.body.classList.contains('placing')"); press(3, done=f"{EQ}[2] === {on1!r}"); frames(3)
    check("컨트롤러로 X 를 누르고 칸의 단추를 누르면 그 칸에 들어감", lit and "넣을 칸" in say and stay and still and page.evaluate(f"{EQ}[2] === {on1!r} && !{EQ}[0]") and page.evaluate(HOV) == on1) or print("   (본 것)", say, lit, stay, still, page.evaluate(EQ))
    press(1, done=f"{L}.hidden"); page.evaluate("(() => { const [k, e] = JSON.parse(window.__sk); window.__dungeon.patch(s => { s.skills = k; s.equipped = e; return s; }); })()"); frames(3)
    check("방향키 ↓ 로 스킬 창, RB 로 행동 기록 → 직업 지도 → 지식, B 로 닫기", all(seen) and page.evaluate(f"{L}.hidden"))
    if not all(seen): print("   (본 것)", seen)
    # 직업 지도: 방향키로 직업 사이를 옮기면 요약이 뜨고, A 로 누르면 설명이 창 안으로 올라온다
    page.evaluate("document.querySelector('[data-panel=job]').click()"); time.sleep(0.4)
    for _ in range(6):
        press(13); time.sleep(0.15)
        if page.evaluate("!document.querySelector('#tip').hidden && document.querySelector('#tip').textContent.includes('다음:')"): break
    tip = page.evaluate("document.querySelector('#tip').textContent"); press(0); time.sleep(0.9); vis = page.evaluate("(() => { const c = document.querySelector('#jobCard').getBoundingClientRect(), p = document.querySelector('#panelL').getBoundingClientRect(); return [c.top - p.top, p.height]; })()")
    check("직업 지도를 방향키로 옮기고 A 로 설명을 봄", "다음:" in tip and 0 < vis[0] < vis[1] * 0.4); print("   (본 것)", tip[:50], vis); press(1, done=f"{L}.hidden")
    # 목표 고정: 스킬 창에서 아직 없는 스킬에 커서를 대고 A
    press(13, done=f"!{L}.hidden && !!{L}.querySelector('.skmini .can')"); frames(3)
    goto(page.evaluate("(()=>{const e=document.querySelector('#panelL .skmini .can'); e.scrollIntoView({block:'center'}); const b=e.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2];})()"))
    press(0, done="!!document.querySelector('.objective .pin')"); pinned = page.evaluate("document.querySelector('.objective .pin')?.innerText || ''")
    page.evaluate("(() => { window.__wake = []; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { const k = { released: false, release: async () => { k.released = true; } }; window.__wake.push(k); return k; } } }); })()")
    on = until("window.__wake.some(k => !k.released)", 20); page.evaluate("document.querySelector('.menus [data-panel=esc]').click()"); off = until("window.__wake.length > 0 && window.__wake.every(k => k.released)", 20); page.evaluate("document.querySelector('#menu .mrow').click()"); until("document.querySelector('#menu').hidden", 20)
    check("컨트롤러로 하는 동안만 컴퓨터 화면을 켜 둠(멈추면 놓음)", on and off)
    press(1, done=f"{L}.hidden"); check("컨트롤러 커서와 A 로 스킬 진행을 화면에 고정", "/" in pinned)
    press(10, done="window.__dungeon.view.zoomT > 1.2")
    check("왼쪽 스틱 누르기로 화면 멀게(카메라 거리 1.3배)", page.evaluate("window.__dungeon.view.zoomT") > 1.2)
    page.keyboard.press("KeyH")
    check("H 로 도움말 열림(설명서 표)", until("document.querySelector('#panelL').textContent.includes('구르기')", 20))
    # 찾은 문으로 바로 이동: 큰 지도(Select) → 방향키 → 로 고르고 A(FLD-05)
    page.evaluate("document.querySelectorAll('.panel .x').forEach(b => b.click())"); time.sleep(0.4)
    page.evaluate("window.__dungeon.patch(st => { st.places.forEach((p, i) => { p.found = i === 2; }); st.runner.hp = 1e6; return st; })")
    press(8, done="window.__dungeon.view.bigMap"); until("!!window.__dungeon.view.hoverRift", 10)
    first = page.evaluate("window.__dungeon.view.hoverRift")
    press(2, done="!!window.__dungeon.view.mark"); marked = page.evaluate("!!window.__dungeon.view.mark && /까지 \\d+ m/.test(document.querySelector('#toasts').textContent)"); press(2, done="!window.__dungeon.view.mark")
    check("큰 지도에서 X 로 고른 문까지 길을 찍고 지움", marked and page.evaluate("!window.__dungeon.view.mark"))
    press(10, done="window.__dungeon.view.mapZ >= 2"); check("큰 지도에서 왼쪽 스틱 누르기로 당겨 봄", page.evaluate("window.__dungeon.view.mapZ") >= 2)
    m0 = page.evaluate("[...window.__dungeon.view.mapC, window.__dungeon.view.chase.yaw]"); page.evaluate("window.__pad.axes[2] = -1"); time.sleep(0.5); page.evaluate("window.__pad.axes[2] = 0"); m1 = page.evaluate("[...window.__dungeon.view.mapC, window.__dungeon.view.chase.yaw]")
    check("큰 지도를 열면 가까운 문이 골라져 있고, 오른쪽 스틱은 시점 대신 지도를 옮김", bool(first) and m1[0] < m0[0] - 5 and abs(m1[2] - m0[2]) < 0.01)
    press(1, done="!window.__dungeon.view.bigMap"); check("큰 지도에서 B 는 구르지 않고 지도를 닫음", page.evaluate("!window.__dungeon.view.bigMap && document.querySelector('#menu').hidden && !(window.__dungeon.state.runner.dodge > 0)"))
    press(8, done="window.__dungeon.view.bigMap"); IS = "window.__dungeon.view.hoverRift === window.__dungeon.state.places[2].id"   # 옆에 다른 문이 있으면 그것도 찾은 문이 된다 — 그 문 쪽 방향키로 옮긴다
    if not until(IS, 1): press(page.evaluate("(() => { const s = window.__dungeon.state, a = [...s.places, ...(s.rifts || [])].find(r => r.id === window.__dungeon.view.hoverRift), b = s.places[2], x = b.x - a.x, y = b.y - a.y; return Math.abs(x) > Math.abs(y) ? (x > 0 ? 15 : 14) : y > 0 ? 12 : 13; })()"), done=IS)
    press(0, done="!window.__dungeon.view.bigMap")
    check("큰 지도에서 찾은 문을 골라 바로 이동", page.evaluate("(()=>{const s=window.__dungeon.state,r=s.places[2];return Math.hypot(r.x-s.runner.x,r.y-s.runner.y)<8})()"))
    press(0, done="window.__dungeon.state.mode === 'rift'")
    check("불 켜진 문 앞에서 A 로 90초 폭주에 들어감", page.evaluate("window.__dungeon.state.run?.kind") == 'rush')
    # 30초 카드: 방향키로 고르고 A(RSH-03). 29.9초까지 건너뛰고 본다
    page.evaluate("window.__dungeon.patch(st => { st.run.time = Math.round(30 / window.__dungeon.ctx.dt) - 3; return st; })")
    until("document.querySelector('#center').dataset.kind === 'grow'", 20)
    until("document.querySelectorAll('#center .fam').length >= 3", 20); press(15, done="document.querySelectorAll('#center .fam')[2]?.classList.contains('on')")
    check("카드를 옮기면 흰 테두리도 같이 옮겨 한 장만 고른 것으로 보임", page.evaluate("[...document.querySelectorAll('#center .fam')].map(e => +e.classList.contains('pf')).join('')") == '001')
    time.sleep(0.8)   # 카드가 들어오는 동안은 게임이 단추를 받지 않는다(싸우다 잘못 누르지 않게)
    want = page.evaluate("window.__dungeon.state.run.cards[2]"); press(0, done="window.__dungeon.state.run.phase === 'fight'")
    check("카드를 방향키로 고르고 A 로 키움", page.evaluate("([id, how]) => window.__dungeon.state.run.grown[id]?.[how] === 1", [want['id'], want['how']]))
    # 보상: 버틴 뒤 A 로 상자를 열고, 연출을 A 로 건너뛰면 단추가 나온다(RSH-05)
    page.evaluate("window.__dungeon.patch(st => { st.run.time = Math.round(90 / window.__dungeon.ctx.dt) - 2; st.runner.hp = 1e6; st.runner.x = 0; st.runner.y = 2; return st; })")
    if until("window.__dungeon.state.run.phase === 'pick'", 3): until("document.querySelector('#center').dataset.kind === 'grow'", 5); time.sleep(0.8); press(0, done="window.__dungeon.state.run.phase !== 'pick'")
    until("window.__dungeon.state.run.phase === 'loot'", 20); press(0, done="window.__dungeon.state.run.opened")
    until("document.querySelector('#center').dataset.kind === 'clear'", 20); time.sleep(0.6); press(0)
    check("상자를 A 로 열면 보상이 뜨고, 한 번 더 누르면 단추까지 다 나옴", until("document.querySelectorAll('#center .wait').length === 0 && !!document.querySelector('#center button.pf')", 5))
    press(1, done="document.querySelector('#center').hidden"); page.evaluate("window.__dungeon.patch(st => { st.ground = []; return st; })"); frames(4)
    said = page.evaluate("document.querySelector('#prompt').textContent"); press(3, done="document.querySelector('#center').dataset.kind === 'quick'"); check("끝난 판에서 Y 로 등급을 골라 이어서 함", "한 판 더" in said and page.evaluate("document.querySelector('#center').dataset.kind") == "quick"); press(0, done="window.__dungeon.state.run?.phase === 'fight'"); until("window.__dungeon.state.run?.phase === 'fight' && window.__dungeon.state.cb.mobs.length > 0", 30)
    page.evaluate("""window.__dungeon.patch(st => {
      st.runner.hp = 60; st.cb.mobs.forEach(m => { m.x = st.runner.x + 0.5; m.y = st.runner.y; m.cd = 0; }); return st; })""")
    check("맞으면 패드가 진동함", until("window.__rumbles.length > 0", 20))
    page.evaluate("window.__dungeon.patch(st => { st.runner.hp = 1e6; st.runner.iframe = 99999; st.run.time = 0; st.cb.mobs = []; return st; })")
    page.evaluate("document.querySelector('#center').hidden = true")
    page.evaluate("document.querySelectorAll('.panel .x').forEach(b => b.click())"); time.sleep(0.4)   # 열린 창부터 닫고
    page.evaluate("document.querySelector('[data-panel=esc]').click()"); time.sleep(0.6)   # 메뉴 단추(≡)
    t_menu = page.evaluate("window.__dungeon.state.t"); frames(20)
    menu_paused = page.evaluate("window.__dungeon.state.t") == t_menu and page.evaluate("document.querySelector('#menu').textContent.includes('일시 정지')")
    # 패드만으로 설정 → 조작 갈래 → 진동 세기를 0 까지(방향키 ← 로 한 칸씩)
    AT = "document.querySelector('#menu .mrow.at .mname')?.textContent"
    press(13, done=f"{AT} === '설정'"); press(0, done="document.querySelector('#menu').classList.contains('p-opt')")
    for name in ("키·단추", "조작"): press(4, done=f"document.querySelector('#menu .mtabs .on')?.textContent === '{name}'")   # 처음 갈래에서 뒤로 가면 끝 갈래로 돈다
    for _ in range(12):
        if page.evaluate(AT) == "진동 세기": break
        was = page.evaluate(AT); press(13, done=f"{AT} !== '{was}'")
    PCT = "document.querySelector('#menu .mrow.at .mpct').textContent"
    for _ in range(12):
        if page.evaluate(PCT) == "0%": break
        was = page.evaluate(PCT); press(14, done=f"{PCT} !== '{was}'")
    press(1, done="document.querySelector('#menu').classList.contains('p-pause')"); press(1, done="document.querySelector('#menu').hidden"); time.sleep(0.5)   # 닫힐 때까지 누른다 — 고정 시간이면 느린 CI 에서 눌림을 놓쳐 메뉴가 열린 채 남고 뒤 검사까지 실패했다
    page.evaluate("window.__rumbles.length = 0"); page.evaluate("window.__dungeon.patch(st => { st.runner.iframe = 0; st.runner.hp = 1e6; return st; })")
    check("패드만으로 설정에서 진동을 0% 로 낮춤", page.evaluate("JSON.parse(localStorage.getItem('dungeon.opt')).rumble") == 0)
    check("메뉴를 연 동안은 게임이 멈추고(일시 정지 표시), 닫으면 이어짐", menu_paused and until(f"window.__dungeon.state.t > {t_menu}", 20))
    # 바닥 장비: 오른쪽 스틱을 그쪽으로 기울이면 줍기 전에 설명이 뜬다(조준점 8 m 와 다른 4 m·15° 자리에 두어 방향으로 고르는지 본다)
    page.evaluate("""window.__dungeon.patch(st => { const R = st.runner, a = st.gear.arm;
      (st.ground ||= []).push({ id: 'gq', kind: 'item', item: { ...structuredClone(a), id: 'iq', grade: 1, up: 1, kind: 'part' }, x: R.x + 3.86, y: R.y + 1.04, where: st.mode }); return st; })""")
    page.evaluate("window.__pad.axes=[0,0,1,0]")
    tip_ok = until("!document.querySelector('#tip').hidden && document.querySelector('#tip').textContent.includes('줍는다')", 20)
    page.evaluate("window.__pad.axes=[0,0,-1,0]")
    gone_ok = until("document.querySelector('#tip').hidden", 20)
    page.evaluate("window.__pad.axes=[0,0,0,0]")
    check("오른쪽 스틱을 바닥 장비 쪽으로 기울이면 설명이 뜨고, 돌리면 닫힘", tip_ok and gone_ok)
    # 줍기는 자동이 아니다: 위에 서 있어도 가만두고, A 를 눌러야 받는다
    page.evaluate("""window.__dungeon.patch(st => { const R = st.runner; st.ground = []; st.ground.push({ id: 'gp', kind: 'credit', v: 7, x: R.x + 1, y: R.y, where: st.mode }); return st; })""")
    time.sleep(0.5); frames(20)
    still = page.evaluate("window.__dungeon.state.ground.some(d => d.id === 'gp')")
    press(0, done="!window.__dungeon.state.ground.some(d => d.id === 'gp')"); time.sleep(0.2)
    taken = page.evaluate("!window.__dungeon.state.ground.some(d => d.id === 'gp')")
    check("가까이 있어도 자동으로 먹지 않고, A 를 눌러야 줍는다", still and taken)
    # 처음 켠 화면을 컨트롤러로: 쥔 기기가 바뀌며 쪽을 다시 그려도 밝기 무늬가 남아 있어야 맞출 수 있다
    q = b.new_page(viewport={"width": 1280, "height": 720}); q.on("pageerror", lambda e: errs.append(str(e)))
    q.add_init_script("window.__pad = { connected: true, axes: [0,0,0,0], buttons: Array.from({length:17}, () => ({pressed:false, value:0})) }; navigator.getGamepads = () => [window.__pad]; localStorage.clear();")
    q.goto(URL, timeout=180000); q.wait_for_selector("#shades i", timeout=180000)
    q.evaluate("window.__pad.buttons[13].pressed = true"); q.wait_for_function("document.body.classList.contains('pad') && document.querySelectorAll('#menu .mrow')[1].classList.contains('at')", timeout=60000)
    check("처음 맞추기에서 컨트롤러를 쥐어도 밝기 무늬가 남아 있음", q.evaluate("[...document.querySelectorAll('#shades i')].every(e => !/^(transparent|rgba\\(0, 0, 0, 0\\)|rgb\\(0, 0, 0\\))$/.test(getComputedStyle(e).backgroundColor))")); q.close()
    check("콘솔 오류 없음", not errs)
    if errs: print(errs[:3])
    b.close()
sys.exit(1 if fails else 0)
