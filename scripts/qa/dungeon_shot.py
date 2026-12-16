"""던전 게임(/dungeon) 화면 확인 — 휴대폰 세로 화면으로 열어 장면마다 스크린샷을 찍는다.
존재 이유: 게임 화면을 사람이 매번 손으로 열지 않고 같은 장면(시작·필드·건물 안·균열 입구·균열 안·보스·메뉴)을 찍어 직접 본다.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/dungeon_shot.py [출력 폴더=/tmp/cic-qa/dungeon]
"""
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cic-qa/dungeon"); OUT.mkdir(parents=True, exist_ok=True)
URL = "http://localhost:8000/dungeon/"
errors = []

def shot(page, name, wait=1.5):
    time.sleep(wait)
    page.screenshot(path=str(OUT / f"{name}.png"), timeout=180000)
    print("찍음", name)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    page = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL, timeout=180000)
    page.wait_for_function("window.__dungeon && document.querySelector('#msg').hidden", timeout=180000)
    shot(page, "1_start", 0.5)
    page.get_by_role("button", name="날 ·").click()
    page.wait_for_function("window.__dungeon.state && window.__dungeon.state.mode === 'field'", timeout=30000)
    page.keyboard.down("KeyW"); time.sleep(1.5); page.keyboard.up("KeyW")
    shot(page, "2_field")
    # 건물 안: 문이 있는 가장 가까운 건물 상자 자리로
    page.evaluate("""() => { const D = window.__dungeon, s = D.state, c = D.ctx.city;
      const b = c.buildings.filter(b => b.doors.length && b.area > 300).sort((a, z) => Math.hypot(a.c[0]-s.runner.x, a.c[1]-s.runner.y) - Math.hypot(z.c[0]-s.runner.x, z.c[1]-s.runner.y))[0];
      const d = b.doors[0]; D.patch(st => { st.runner.x = d[0] - d[2] * 3; st.runner.y = d[1] - d[3] * 3; return st; }); }""")
    shot(page, "3_inside")
    # 필드 몹 무리 근처(알아채고 쫓아옴)
    page.evaluate("() => window.__dungeon.patch(st => { const g = st.fieldMobs[0]; st.runner.x = g.home[0] + 9; st.runner.y = g.home[1]; return st; })")
    shot(page, "4_fieldmobs", 3)
    # 균열 입구 — 등급 고르기
    page.evaluate("() => window.__dungeon.patch(st => { st.fieldMobs.forEach(g => { g.chasing = false; g.returning = true; g.mobs.forEach(m => m.mode = 'return'); }); const r = st.rifts[0]; st.runner.x = r.x + 2; st.runner.y = r.y - 2; return st; })")
    shot(page, "5_rift_gate", 2)
    page.get_by_role("button", name="1등급 들어가기").click()
    shot(page, "6_rift_wave", 6)
    # 보스: 무리를 건너뛰고 보스로(장면 확인용)
    page.evaluate("() => window.__dungeon.patch(st => { st.cb.mobs = []; st.run.wave = 4; st.run.phase = 'gap'; st.run.timer = 1; return st; })")
    shot(page, "7_boss", 5)
    page.evaluate("() => window.__dungeon.patch(st => { const m = st.cb.mobs.find(m => m.boss); if (m) m.hp = m.max * 0.45; return st; })")
    shot(page, "8_boss_phase2", 4)
    # 죽음 → 보스 앞에서 다시
    page.evaluate("() => window.__dungeon.patch(st => { st.runner.hp = -1; return st; })")
    shot(page, "9_dead", 2)
    page.get_by_role("button", name="나가기").click()
    time.sleep(1)
    page.evaluate("""() => window.__dungeon.patch(st => { st.fieldMobs.forEach(g => { g.chasing = false; }); st.skills['휩쓸기'] = {level: 2, xp: 40, xpBy: {}, embodied: false}; st.equipped = ['휩쓸기'];
      st.chips.push({id: 'c90', attr: '전기', grade: 0, up: 0}); st.gear.bag.push({id: 'p90', slot: 'arm', family: '충격', grade: 1, up: 0, chips: []}); st.credit = 120; st.materials = {물: 5}; return st; })""")
    page.click("#menuBtn")
    shot(page, "10_menu_skill", 1)
    page.get_by_role("button", name="장비").click(); shot(page, "11_menu_gear", 0.5)
    page.get_by_role("button", name="속성 칩").click(); shot(page, "12_menu_chip", 0.5)
    page.get_by_role("button", name="지식·도감").click(); shot(page, "13_menu_know", 0.5)
    b.close()
print("콘솔 오류:", errors if errors else "없음")
json.dump(errors, open(OUT / "errors.json", "w"), ensure_ascii=False)
