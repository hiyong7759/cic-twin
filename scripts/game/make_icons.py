"""/sim 앱 아이콘과 공유 그림 만들기 → web/game/app/ (icon-192 · icon-512 · icon-mask · icon-apple · og.jpg)
왜: 홈 화면에 추가하거나 링크를 보낼 때 게임의 그림이 나와야 한다(SCN-01). 게임 안의 건물 그림(models.js)과 첫 화면을 그대로 써서 두벌로 그리지 않는다.
사용: ./serve.sh 를 띄우고  .venv/bin/python scripts/game/make_icons.py   (건물 그림이나 첫 화면을 바꿨을 때만 다시)
"""
import io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parents[2] / "web/game/app"; OUT.mkdir(exist_ok=True)
# 가운데 80% 안에 그린다 — 안드로이드는 원이나 물방울 모양으로 가장자리를 잘라 낸다
ICON = """async (k) => { const { art } = await import('/game/ui/models.js'); document.body.innerHTML = `<div id="ico" style="position:fixed;inset:0;overflow:hidden;background:radial-gradient(circle at 50% 30%,#bdeaff,#48a8f5 62%,#1f6fd6)">
  <div style="position:absolute;left:50%;top:50%;width:${k}px;height:${k}px;transform:translate(-50%,-50%)">
   <div style="position:absolute;left:0;right:0;bottom:2%;height:44%;border-radius:50%;background:#7ed957;box-shadow:0 ${k * .045}px 0 #3f9e35"></div>
   <div data-a="school" style="position:absolute;left:-1%;bottom:15%;width:52%"></div><div data-a="park" style="position:absolute;right:0;bottom:13%;width:50%"></div><div data-a="apt" style="position:absolute;left:19%;bottom:14%;width:64%"></div></div></div>`;
  for (const e of document.querySelectorAll('[data-a]')) { e.innerHTML = art(e.dataset.a); e.firstElementChild.style.cssText = 'width:100%;height:auto;display:block;filter:drop-shadow(0 6px 6px rgba(20,40,90,.3))'; } }"""

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 1200, "height": 630}); pg.goto("http://localhost:8000/sim.html"); pg.wait_for_function("window.__sim && __sim.ready", timeout=90000)
    pg.add_style_tag(content=".tmenu,.rbtn{display:none!important}.title{gap:0}.logo{animation:none!important;transform:rotate(-3deg) scale(1.5)!important}"); pg.wait_for_timeout(9000)   # 단추는 빼고 제목과 도시만(자료 출처와 「가상 도시」 표시는 남긴다). 먼 곳까지 그려질 때를 기다린다
    Image.open(io.BytesIO(pg.screenshot(timeout=180000))).convert("RGB").save(OUT / "og.jpg", quality=84, optimize=True)
    pg.set_viewport_size({"width": 512, "height": 512})
    for name, size, k in (("icon-512", 512, 440), ("icon-192", 192, 440), ("icon-apple", 180, 440), ("icon-mask", 512, 360)):
        pg.evaluate(ICON, k); pg.wait_for_timeout(200); im = Image.open(io.BytesIO(pg.screenshot())).convert("RGB")
        im.resize((size, size), Image.LANCZOS).quantize(200).save(OUT / f"{name}.png", optimize=True)
    b.close()
print({f.name: f"{f.stat().st_size // 1024}KB" for f in sorted(OUT.iterdir())})
