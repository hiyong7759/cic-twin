"""자라는 적의 빛나는 심이 얼마나 보이나를 잰다.
존재 이유: 심은 '어디를 때릴지'와 '아까 그놈'을 알려 주는 곳이라 가려지면 안 된다(사용자 2026-12-29 "그 핵심이 되는 빛나는 … 저게 숨어버리면은 안 될 것 같은데").
재는 법: 여덟 방향에서 심만 그린 넓이와, 다른 부품까지 그렸을 때 남는 심의 넓이를 견준다. 카메라는 90초 폭주(약 51도)와 낮은 시점(27도).
사용: .venv/bin/python scripts/qa/core_visible.py [이름 …]   (서버는 스스로 띄운다. 끝에 40% 아래인 것을 모아 적는다)
"""
import functools, http.server, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
CAST = ROOT / "scripts/dungeon_art/preview/cast"
TWIN = {"mob_g_glyph", "mob_g_letter", "mob_g_lantern", "mob_g_box"}   # 심이 앞뒤로 하나씩이라 한쪽에서는 늘 하나만 보인다 → 하나 넓이를 100%로 친다
LOW = 40   # 이보다 적게 보이면 고칠 것으로 적는다. 근거 없음(눈으로 정한 선)
names = sys.argv[1:] or sorted(p.stem for p in CAST.glob("mob_g_*.glb"))
PAGE = """<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { grower } from '/web/dungeon/grow.js';
const N = 220, r = new THREE.WebGLRenderer({ antialias: false }); r.setSize(N, N, false); const rt = new THREE.WebGLRenderTarget(N, N), px = new Uint8Array(N * N * 4), S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 200); S.background = new THREE.Color(0);
const red = new THREE.MeshBasicMaterial({ color: 0xff0000, side: 2 }), black = new THREE.MeshBasicMaterial({ color: 0, side: 2 }), ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
const count = () => { r.setRenderTarget(rt); r.render(S, cam); r.readRenderTargetPixels(rt, 0, 0, N, N, px); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 100) n++; return n; };
window.measure = async (id) => {
  const g = await new GLTFLoader().loadAsync('/scripts/dungeon_art/preview/cast/' + id + '.glb'), root = g.scene, gr = grower(root), mx = new THREE.AnimationMixer(root), M = []; S.add(root); const out = {};
  root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; M.push([o, o.material.name === 'core']); } });
  for (let f = 0; f <= gr.shifts; f++) for (let lv = f ? gr.shiftAt : 1; lv <= 5; lv++) {
    gr.shift(false); gr.set(lv); for (let i = 0; i < f; i++) gr.shift(); mx.stopAllAction(); const a = mx.clipAction(g.animations.find((c) => c.name === gr.anim('Idle'))); a.reset().play();
    const res = []; for (const e of [51, 27]) { let all = 0, see = 0, worst = 1; for (let k = 0; k < 8; k++) { mx.setTime(a.getClip().duration * k / 8); root.updateMatrixWorld(true);
      const h = gr.height(), d = Math.max(h, gr.radius() * 2) * 2.6, y = h / 2, A = k * Math.PI / 4, E = e * Math.PI / 180; cam.position.set(Math.sin(A) * Math.cos(E) * d, y + Math.sin(E) * d, Math.cos(A) * Math.cos(E) * d); cam.lookAt(0, y, 0);
      for (const [o, c] of M) o.material = c ? red : ghost; const n = count(); for (const [o, c] of M) o.material = c ? red : black; const v = count(); all += n; see += v; if (n) worst = Math.min(worst, v / n); } res.push([all ? Math.round(see / all * 100) : -1, Math.round(worst * 100)]); }
    out[f + '-' + lv] = res;
  }
  S.remove(root); return out;
};
window.ready = true;
</script>"""


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path != "/core.html": return super().do_GET()
        b = PAGE.encode(); self.send_response(200); self.send_header("content-type", "text/html"); self.end_headers(); self.wfile.write(b)


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(ROOT)))   # 이 컴퓨터에서만 보인다
threading.Thread(target=srv.serve_forever, daemon=True).start(); low = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); page = b.new_page(); page.on("pageerror", lambda e: print("오류", e))
    page.goto(f"http://127.0.0.1:{srv.server_port}/core.html"); page.wait_for_function("window.ready", timeout=60000)
    print("모습-단계: 위에서%/낮게%  (괄호 = 가장 안 보이는 방향)")
    for n in names:
        r = page.evaluate("(n) => window.measure(n)", n); r = {k: [[min(100, x * (2 if n in TWIN else 1)) for x in q] for q in v] for k, v in r.items()}; print(n, "  ".join(f"{k}: {a}/{c}({min(aw, cw)})" for k, ((a, aw), (c, cw)) in r.items()), flush=True)
        low += [f"{n} {k} {a}/{c}" for k, ((a, _), (c, _)) in r.items() if min(a, c) < LOW]
    b.close()
print(f"{LOW}% 아래:", low or "없음")
