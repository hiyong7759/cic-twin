"""차량/보행자 근접 검수: 인스턴스 위치로 카메라를 옮겨 스크린샷 (0.5초 간격 2장으로 움직임 확인)."""
import sys
from playwright.sync_api import sync_playwright
out = sys.argv[1]
JS = """([kind, idx, dist, h]) => {
  const {camera, controls, cars, people} = window.__v;
  const m = (kind === 'car' ? cars.meshes.reduce((a, b) => (b.count > a.count ? b : a)) : people.group.children[0]).instanceMatrix.array;
  const x = m[idx*16+12], y = m[idx*16+13], z = m[idx*16+14];
  controls.target.set(x, y + 1, z); camera.position.set(x + dist, y + h, z + dist * 0.6); controls.update();
  return [x, y, z].map(v => +v.toFixed(1));
}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 1280, "height": 800})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8000/"); pg.wait_for_function("window.__ready===true", timeout=120000)
    pg.click("#ctlBtn"); pg.uncheck("#tLbl"); pg.click("#ctlBtn")     # 설정 상자를 열어 끄고 닫는다
    for kind, idx, dist, h in (("car", 5, 22, 9), ("person", 40, 7, 3)):
        print(kind, pg.evaluate(JS, [kind, idx, dist, h]))
        pg.wait_for_timeout(1200); pg.wait_for_function("window.__v.idle()", timeout=180000); pg.wait_for_timeout(500); pg.screenshot(path=f"{out}_{kind}.png", timeout=180000)
    print("errors:", errs); b.close()
