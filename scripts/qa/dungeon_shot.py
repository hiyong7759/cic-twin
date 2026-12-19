"""던전 게임(/dungeon) 화면 확인 — PC 가로 화면(1600×900)으로 열어 장면마다 스크린샷을 찍는다.
존재 이유: 게임 화면을 사람이 매번 손으로 열지 않고 같은 장면(시작·필드·몹·균열 입구·균열 안·보스·쓰러짐·창)을 찍어 직접 본다.
  키보드(WASD·Q·Space·1)와 마우스(조준·왼쪽 단추)로 실제로 조작해 본다.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/dungeon_shot.py [출력 폴더=/tmp/cic-qa/dungeon]
"""
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cic-qa/dungeon"); OUT.mkdir(parents=True, exist_ok=True)
URL = "http://localhost:8000/dungeon/"
W, H = 1600, 900
errors = []

def shot(page, name, wait=1.5):
    time.sleep(wait)
    page.screenshot(path=str(OUT / f"{name}.png"), timeout=180000)
    print("찍음", name)

def aim_at(page, expr):
    """게임 좌표(expr = JS 식, [x, y] 를 돌려줌)를 화면 자리로 바꿔 마우스를 옮긴다"""
    sx, sy = page.evaluate(f"() => {{ const [x, y] = {expr}; const p = window.__dungeon.view.toScreen(x, y, 0.8); return [p[0], p[1]]; }}")
    page.mouse.move(sx, sy)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    page = b.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL, timeout=180000)
    page.wait_for_function("window.__dungeon && document.querySelector('#msg').hidden", timeout=180000)
    shot(page, "1_start", 0.5)
    page.locator(".fam", has_text="날").click()
    page.wait_for_function("window.__dungeon.state && window.__dungeon.state.mode === 'field'", timeout=30000)
    page.mouse.move(W / 2 + 200, H / 2 - 120)
    page.keyboard.down("KeyW"); time.sleep(1.5); page.keyboard.up("KeyW")
    shot(page, "2_field")
    # 필드 몹 무리 근처: 마우스로 겨누고 왼쪽 단추를 누르고 있기
    page.evaluate("() => window.__dungeon.patch(st => { const g = st.fieldMobs[0]; st.runner.x = g.home[0] + 9; st.runner.y = g.home[1]; return st; })")
    time.sleep(1)
    aim_at(page, "(() => { const s = window.__dungeon.state, g = s.fieldMobs[0], m = g.mobs.find(m => !m.weak) || g.mobs[0]; return [m.x, m.y]; })()")
    page.mouse.down(); time.sleep(10)
    aim_at(page, "(() => { const s = window.__dungeon.state, g = s.fieldMobs[0], m = g.mobs.find(m => !m.weak) || g.mobs[0]; return [m.x, m.y]; })()")
    shot(page, "3_fight", 0.3)
    page.mouse.up()
    page.keyboard.press("Space"); page.keyboard.press("Digit1")
    shot(page, "4_roll_flask", 0.3)
    # 균열 입구 — 등급 고르기
    page.evaluate("() => window.__dungeon.patch(st => { st.fieldMobs.forEach(g => { g.chasing = false; g.returning = true; g.mobs.forEach(m => m.mode = 'return'); }); const r = st.rifts[0]; st.runner.x = r.x + 2; st.runner.y = r.y - 2; return st; })")
    time.sleep(1.5)
    aim_at(page, "(() => { const r = window.__dungeon.state.rifts[0]; return [r.x, r.y]; })()")
    time.sleep(0.5); page.mouse.down(); page.mouse.up()
    shot(page, "5_rift_gate", 1)
    page.get_by_role("button", name="1등급 들어가기").click()
    page.mouse.move(W / 2, H / 2 - 200)
    page.mouse.down(); shot(page, "6_rift_wave", 14); page.mouse.up()
    # 보스: 무리를 건너뛰고 보스로(장면 확인용)
    page.evaluate("() => window.__dungeon.patch(st => { st.cb.mobs = []; st.run.wave = 4; st.run.phase = 'gap'; st.run.timer = 1; return st; })")
    shot(page, "7_boss", 5)
    page.evaluate("() => window.__dungeon.patch(st => { const m = st.cb.mobs.find(m => m.boss); if (m) m.hp = m.max * 0.45; return st; })")
    shot(page, "8_boss_phase2", 4)
    # 죽음 → 나가기
    page.evaluate("() => window.__dungeon.patch(st => { st.runner.hp = -1; return st; })")
    shot(page, "9_dead", 2)
    page.get_by_role("button", name="나가기").click()
    time.sleep(1)
    page.evaluate("""() => window.__dungeon.patch(st => { st.fieldMobs.forEach(g => { g.chasing = false; }); st.skills['휩쓸기'] = {level: 2, xp: 40, xpBy: {}, embodied: false}; st.equipped = ['휩쓸기'];
      st.chips.push({id: 'c90', attr: '전기', grade: 0, up: 0}); st.gear.bag.push({id: 'p90', slot: 'arm', family: '충격', grade: 1, up: 0, chips: []}); st.gear.bag.push({id: 'p91', slot: 'skin', family: null, grade: 2, up: 1, chips: []}); st.credit = 120; st.materials = {물: 5}; return st; })""")
    page.keyboard.press("KeyI"); page.keyboard.press("KeyK")
    time.sleep(0.5)
    page.locator("#panelR .item").first.hover()
    shot(page, "10_panels", 0.5)
    page.keyboard.press("Escape")
    page.locator("#skillBar .slot").nth(2).click()
    shot(page, "11_picker", 0.5)
    page.keyboard.press("Escape"); page.keyboard.press("KeyL")
    shot(page, "12_know", 0.5)
    b.close()
print("콘솔 오류:", errors if errors else "없음")
json.dump(errors, open(OUT / "errors.json", "w"), ensure_ascii=False)
