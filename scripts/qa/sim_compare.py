"""시안(docs/sim-screen-sian.html)의 화면과 지금 /sim 캡처를 나란히 붙인다 — build.md 1-6 「시안과 나란히 이전/지금 캡처」.
먼저 sim_test.py 를 돌려 캡처(OUT)를 만든 뒤 쓴다.  사용: .venv/bin/python scripts/qa/sim_compare.py [sim_test OUT] [내보낼 폴더]
시안 쪽 지도는 시안 안의 그림(docs/captures/sim-film-pc.jpg)이다. 키·개인 정보·다른 사이트 화면은 들어가지 않는다.
"""
import sys, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/cic-qa/sim")
DST = Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / "docs/captures")
DST.mkdir(parents=True, exist_ok=True)
# (이름, 시안 구역 id, 시안에서 먼저 누를 것, 지금 캡처 파일)
PAIRS = [("start", "s1", None, "1_start.png"), ("plan", "s2", None, "2_plan.png"), ("deck", "s3", None, "3_deck.png"),
         ("month", "s4", "#scen [data-s=a]", "8_month6.png"), ("lens", "s4", "#scen [data-s=b]", "4_lens.png"),
         ("staged", "s4", "#scen [data-s=e]", "5_staged.png"), ("mobile", "s8", None, "11_mobile.png")]
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1300, "height": 900})
    pg.goto((ROOT / "docs/sim-screen-sian.html").as_uri()); pg.wait_for_timeout(800)
    for name, sec, click, now in PAIRS:
        if not (SRC / now).exists(): print("없음", now); continue
        if click: pg.click(click); pg.wait_for_timeout(300)
        fr = pg.locator(f"#{sec} .frame").first
        fr.screenshot(path=str(DST / f"_sian_{name}.png"))
        a, c = Image.open(DST / f"_sian_{name}.png").convert("RGB"), Image.open(SRC / now).convert("RGB")
        hgt = 600
        a = a.resize((int(a.width * hgt / a.height), hgt)); c = c.resize((int(c.width * hgt / c.height), hgt))
        out = Image.new("RGB", (a.width + c.width + 30, hgt + 40), "white")
        out.paste(a, (0, 40)); out.paste(c, (a.width + 30, 40))
        d = ImageDraw.Draw(out)
        try: f = ImageFont.truetype("/usr/share/fonts/opentype/unifont/unifont.otf", 16)   # 한글이 되는 글꼴이 없으면 영문으로
        except OSError: f = None
        ko = f is not None
        d.text((10, 12), "시안(이전)" if ko else "sian (before)", fill="black", font=f); d.text((a.width + 40, 12), "지금(/sim)" if ko else "now (/sim)", fill="black", font=f)
        out.save(DST / f"sim-compare-{name}.jpg", quality=82)
        (DST / f"_sian_{name}.png").unlink()
        print("만듦", f"sim-compare-{name}.jpg")
    b.close()
