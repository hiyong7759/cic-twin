"""/sim 이 얼마나 가벼운지 잰다 — 고치기 전후를 같은 조건에서 비교하려고(SCN-11). 값은 docs/perf-baseline.md 에 적는다.
헤드리스 CPU 렌더링이라 ms 는 실제 기기와 다르다. 삼각형·그리기 횟수·「가만히 있을 때 그린 장수」·누를 때 멈추는 시간(긴 작업)이 볼 값이다.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/sim_perf.py [pc|mobile] [std|t1]
"""
import json, sys, time
from playwright.sync_api import sync_playwright
KIND, TASK = (sys.argv[1:] + ["pc"])[0], (sys.argv[2:] + ["std"])[0]
OPT = dict(viewport={"width": 390, "height": 760}, has_touch=True, is_mobile=True) if KIND == "mobile" else dict(viewport={"width": 1280, "height": 800})
FULL = "Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});" if KIND == "pc" else ""    # PC 는 흐림·그림자를 켠 상태로 잰다
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(**OPT); pg.add_init_script(FULL + """window.__long=[]; try { new PerformanceObserver(l=>l.getEntries().forEach(e=>__long.push(Math.round(e.duration)))).observe({type:'longtask',buffered:true}); } catch {}""")
    t0 = time.time(); pg.goto(f"http://localhost:8000/sim.html#task={TASK}&seed=5"); pg.wait_for_function("window.__sim && window.__sim.ready", timeout=240000); boot = time.time() - t0
    js = lambda s: pg.eval_on_selector(s, "e=>e.click()")
    pg.wait_for_selector('[data-win] [data-k="go"]')
    if TASK != "t1":
        js('[data-win] [data-k="go"]'); pg.wait_for_timeout(200); js('[data-win] [data-k="go"]'); pg.wait_for_timeout(200)
        if pg.locator('[data-k="auto"]').count(): js('[data-k="auto"]')
    js('[data-win] [data-k="go"]'); pg.wait_for_selector(".hud"); pg.wait_for_timeout(2000)
    pg.wait_for_function("(() => { const T = __sim.map.tiles.all, k = T.filter((x) => x.data === 2).length + '/' + T.filter((x) => x.gMesh).length + T.some((x) => x.gLoading || x.data === 1); const s = (window.__k ??= { k, n: 0 }); s.n = s.k === k ? s.n + 1 : 0; s.k = k; return s.n > 12; })()", polling=150, timeout=60000)      # 먼 배경까지 다 받은 뒤에 잰다
    info = pg.evaluate("""async () => { const R = __sim.map.renderer, g = R.getContext(); let n = 0, calls = 0, tri = 0, ms = 0; const o = R.render; R.info.autoReset = false;
      R.render = function (...a) { const t = performance.now(); o.apply(this, a); ms += performance.now() - t; n++; };
      const cycle = async (move, dur) => { n = calls = tri = ms = 0; R.info.reset(); let raf = 0, go = true; const t0 = performance.now(); (function f() { raf++; if (move) __sim.map.camera.position.x += 0.5; go && requestAnimationFrame(f); })(); await new Promise((r) => setTimeout(r, dur)); go = false;
        const s = (performance.now() - t0) / 1000; return { 초당_그린장수: +(n / s).toFixed(1), 장당_그리기횟수: n ? Math.round(R.info.render.calls / n) : 0, 장당_삼각형_만: n ? Math.round(R.info.render.triangles / n / 1e4) : 0, JS_ms: n ? +(ms / n).toFixed(1) : 0, 화면갱신_초당: +(raf / s).toFixed(1) }; };
      const idle = await cycle(false, 4000), move = await cycle(true, 4000); R.render = o; R.info.autoReset = true;
      return { 가만히: idle, 움직임: move, 화소비: R.getPixelRatio(), 그림자: R.shadowMap.enabled, 텍스처: R.info.memory.textures, 도형: R.info.memory.geometries }; }""")
    act = {}
    def timed(name, f, wait=700):
        pg.evaluate("__long.length = 0"); act[name] = pg.evaluate(f"(async () => {{ const t = performance.now(); {f}; const s = performance.now() - t; await new Promise((r) => setTimeout(r, {wait})); return {{ 누른순간_ms: Math.round(s), 긴작업_ms: __long.slice() }}; }})()")
    cid = pg.evaluate("__sim.state.deck.find((c) => c === 'rowhouse') ?? __sim.state.deck[0]")
    timed("카드 집기", f"document.querySelector('.hand .card[data-id=\"{cid}\"]').click()")
    timed("지도 위로 움직이기", "for (let i = 0; i < 20; i++) document.querySelector('#c').dispatchEvent(new PointerEvent('pointermove', { clientX: 300 + i * 25, clientY: 380, bubbles: true }))")
    pg.keyboard.press("Escape")
    if pg.locator('.lensb[data-l="housing"]').count(): timed("렌즈 켜기", "document.querySelector('.lensb[data-l=\"housing\"]').click()"); js('.lensb[data-l="housing"]')
    timed("한 달 진행", "document.querySelector('[data-m=\"1\"]').click()", 2500)
    print(json.dumps({"종류": KIND, "과제": TASK, "여는데_초": round(boot, 1), "장면": info, "누르기": act}, ensure_ascii=False, indent=1)); b.close()
