"""지정한 시점들로 스크린샷. 사용: views.py 출력접두사 'name:tx,ty,tz:cx,cy,cz' ...
이름이 ~ 로 끝나면 ty, cy 는 지면 기준 상대 높이. 환경변수 HOUR 로 시각 지정(예: HOUR=21)."""
import os
import sys
from playwright.sync_api import sync_playwright
out = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 1280, "height": 800})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8000/"); pg.wait_for_function("window.__ready===true", timeout=120000)
    if os.environ.get("HIDE_TRAFFIC"):                       # 차량·보행자는 매번 위치가 달라 전·후 비교에서는 끈다
        pg.click("#ctlBtn"); pg.uncheck("#tCar"); pg.uncheck("#tPpl"); pg.click("#ctlBtn")   # 설정 상자를 열어 끄고 닫는다
    if os.environ.get("HOUR"):
        pg.evaluate(f"()=>{{document.getElementById('sun').value={os.environ['HOUR']};window.__v.setSun({os.environ['HOUR']});}}")
    for spec in sys.argv[2:]:
        name, t, c = spec.split(":")
        rel = "true" if name.endswith("~") else "false"; name = name.rstrip("~")
        if rel == "true":                                  # 멀리 떨어진 곳이면 그 조각이 아직 없어 지면 높이를 못 잰다 → 먼저 그 위로 가서 조각을 불러온 뒤 잰다
            pg.evaluate(f"""()=>{{const {{camera,controls}}=window.__v;const t=[{t}],c=[{c}];controls.target.set(t[0],150,t[2]);camera.position.set(c[0],400,c[2]);controls.update();}}""")
            pg.wait_for_timeout(500); pg.wait_for_function("!window.__v.idle || window.__v.idle()", timeout=180000)
        pg.evaluate(f"""()=>{{const {{camera,controls,groundAt}}=window.__v;const t=[{t}],c=[{c}];
          if({rel}){{t[1]+=groundAt(t[0],t[2]);c[1]+=groundAt(c[0],c[2]);}}
          controls.target.set(...t);camera.position.set(...c);controls.update();}}""")
        pg.wait_for_timeout(2500); pg.wait_for_function("!window.__v.idle || window.__v.idle()", timeout=180000); pg.wait_for_timeout(500)
        pg.screenshot(path=f"{out}_{name}.png", timeout=180000)
    print("errors:", errs); b.close()
