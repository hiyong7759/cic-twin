"""/sim 계산 시간 재기 — 그래픽카드가 할 일(칠하기)을 빼고 CPU 를 느리게 해서, 중급 휴대폰에서 화면이 얼마나 멈추는지 본다.
왜: 개발·검사 기계에는 그래픽카드가 없어 초당 장수는 실제와 다르다. 그래도 「멈칫」은 대부분 계산 때문이라 그쪽은 여기서 잴 수 있다.
그래픽카드가 칠하는 시간은 들어 있지 않다 — 실제 기기의 초당 장수는 게임 설정 「속도 → 재 보기」로 잰다(SCN-11).
사용: ./serve.sh 를 띄우고 저장판을 만든 뒤(node scripts/qa/sim_saves.mjs /tmp/cic-qa/sim/saves)  .venv/bin/python scripts/qa/sim_cpu.py [느리게 할 배수, 기본 4]
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

RATE = int(sys.argv[1]) if len(sys.argv) > 1 else 4
SAVE = Path("/tmp/cic-qa/sim/saves/last.json").read_text()
STUB = """for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear']) WebGL2RenderingContext.prototype[k] = () => {};
  window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => __lt.push(Math.round(e.duration)))).observe({ type: 'longtask' });"""
MOVE = """(async () => { const m = __sim.map, p = m.camera.position.clone(), d = []; let l = performance.now(); const t0 = l;
  while (performance.now() - t0 < 3000) { await new Promise(requestAnimationFrame); const n = performance.now(); d.push(n - l); l = n; m.camera.position.x += 6; m.touch(100); }
  m.camera.position.copy(p); d.sort((a, b) => a - b); return { 초당: Math.round(1000 * d.length / d.reduce((a, b) => a + b)), 느린5퍼센트ms: Math.round(d[Math.floor(d.length * 0.95)]) }; })()"""
LONG = "(() => { const v = __lt.splice(0); return { 가장긴: Math.max(0, ...v), 모두: v.reduce((a, b) => a + b, 0) }; })()"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for name, w, h, k in (("PC", 1280, 760, {}), ("휴대폰", 390, 780, dict(has_touch=True, is_mobile=True))):
        pg = b.new_page(viewport={"width": w, "height": h}, **k); pg.on("pageerror", lambda e: print("오류", e)); pg.add_init_script(STUB)
        ready = lambda: pg.wait_for_function("window.__sim && __sim.ready", timeout=90000)
        pg.goto("http://localhost:8000/sim.html"); ready()
        pg.evaluate("""(v) => new Promise((r) => { const q = indexedDB.open('cic-sim', 1); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'), s = t.objectStore('kv');
          s.put(JSON.parse(v), 'run'); s.put({ help: false }, 'profile'); t.oncomplete = () => { q.result.close(); r(); }; }; })""", SAVE)
        pg.context.new_cdp_session(pg).send("Emulation.setCPUThrottlingRate", {"rate": RATE}); pg.reload(); ready()
        print(f"{name} · CPU {RATE}배 느리게 (ms)"); print("  여는 데", pg.evaluate("Math.round(performance.now())"), pg.evaluate(LONG))
        def do(label, js, wait):
            pg.evaluate(LONG); pg.evaluate(js); pg.wait_for_timeout(wait); print(" ", label, pg.evaluate(LONG))
        pg.wait_for_selector('[data-k="resume"]'); do("이어하기", "document.querySelector('[data-k=resume]').click()", 5000)
        print("  지도 움직이기", pg.evaluate(MOVE))
        do("카드 집기", "document.querySelector('.hand .card').click()", 1500); pg.keyboard.press("Escape"); pg.wait_for_timeout(1000)
        do("부문 렌즈", "document.querySelector('.lensb').click()", 1500); do("렌즈 끄기", "document.querySelector('.lensb').click()", 1500)
        pg.close()
    b.close()
