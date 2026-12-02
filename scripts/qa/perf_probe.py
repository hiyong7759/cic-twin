"""시점별 렌더 프레임 시간(ms) 측정 — 헤드리스 CPU 렌더링이라 상대 비교용.
renderer.info 로 그린 삼각형 수도 출력. 첫 화면까지 시간(페이지 열기 → __ready)과 받은 데이터 양도 함께 잰다."""
import time
from playwright.sync_api import sync_playwright
VIEWS = {"전체조망": ((0, 20, 0), (-900, 1100, 1700)), "도심근접": ((-150, 30, -150), (-260, 90, -40))}
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 1280, "height": 800})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    t0 = time.time()
    pg.goto("http://localhost:8000/", timeout=180000); pg.wait_for_function("window.__ready===true", timeout=180000)
    nbytes = pg.evaluate("performance.getEntriesByType('resource').filter(e=>e.name.includes('/data/')).reduce((s,e)=>s+(e.encodedBodySize||0),0)")
    print("첫 화면까지 %.1f초" % (time.time() - t0), "· 받은 data/ %.1f MB" % (nbytes / 1e6))
    print("JS 힙 %.0f MB" % (pg.evaluate("performance.memory?.usedJSHeapSize||0") / 1e6))
    for name, (t, c) in VIEWS.items():
        r = pg.evaluate("""async ([t, c]) => {
          const {camera, controls} = window.__v; controls.target.set(...t); camera.position.set(...c); controls.update();
          await new Promise(r => setTimeout(r, 1500));
          const t0 = performance.now(); let n = 0;
          await new Promise(res => { const f = () => { n++; if (performance.now() - t0 < 8000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
          return { ms: Math.round((performance.now() - t0) / n), tris: window.__v.renderer?.info.render.triangles, calls: window.__v.renderer?.info.render.calls };
        }""", [list(t), list(c)])
        print(name, r)
    print("fps 표시:", pg.inner_text("#fps"), "errors:", errs); b.close()
