"""소스 정리(docs/refactor-plan.md) 전후 비교: 같은 시점을 고정 조건으로 찍어 두 세트의 차이를 잰다.
사용:
  refactor_compare.py shoot 출력폴더       시점 8장(조감 1 + 근경 3 × 주간 HOUR=14·야간 HOUR=21)을 찍는다. 서버: ./serve.sh
                                           충전소 실시간 응답은 출력폴더/live.json 에 저장. 다른 때 찍은 것과 비교하려면 LIVE=그 파일 로 같은 응답을 쓴다
  refactor_compare.py diff 폴더A 폴더B [허용비율]   같은 이름끼리 다른 픽셀 비율을 보이고, 허용치를 넘으면 실패(종료 코드 1)
  refactor_compare.py hash 출력파일        web/data 전체의 파일별 sha1 목록을 쓴다 (build_scene 분리 전후 비교용)
  refactor_compare.py hashdiff 파일A 파일B   두 해시 목록의 차이를 보인다

흔들리는 것을 검수 도구 쪽에서만 막는다(화면 코드는 안 고친다): Math.random 고정 시드, /api/live 고정 응답,
?fx=off(불꽃놀이·전광판 끔), 차량·보행자 끔. 계절은 현재 월이라 같은 날 비교해야 같다."""
import hashlib, json, os, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = "http://localhost:8000"
# 이름:target:camera (이름 끝 ~ = 지면 기준 높이는 views.py 와 같은 규칙)
VIEWS = [
    "overview:0,0,0:0,2600,2400",
    "close-a~:-500,20,300:-760,170,620",          # func_test 가 건물을 클릭하는 시점 (단지·상가가 섞인 곳)
    "close-park~:-300,20,190:-300,150,520",       # 영무3차 옆 숲 공원 (전광판·불꽃놀이 자리)
    "close-center~:0,20,0:-260,150,300",          # 시내 중심
]
HOURS = [("day", 14), ("night", 21)]

SEED_JS = """(() => { let s = 123456789;
  Math.random = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();"""


def shoot(out):
    from playwright.sync_api import sync_playwright
    Path(out).mkdir(parents=True, exist_ok=True)
    if os.environ.get("LIVE"):                                             # 이전에 찍을 때 저장한 응답(live.json)을 그대로 쓰면 충전기 숫자까지 같다
        live = Path(os.environ["LIVE"]).read_bytes()
    else:
        d = json.loads(urllib.request.urlopen(BASE + "/api/live").read())     # 한 번 받아 그대로 돌려준다 (매번 다른 실시간 값 차단)
        d["stale"] = False; d["age_s"] = 0                                     # 찍는 데 오래 걸려도 핀이 '갱신 지연' 회색으로 바뀌지 않게
        live = json.dumps(d).encode()
    Path(out).mkdir(parents=True, exist_ok=True); (Path(out) / "live.json").write_bytes(live)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        ctx = b.new_context(viewport={"width": 1280, "height": 800})
        ctx.add_init_script(SEED_JS)
        pg = ctx.new_page()
        pg.route("**/api/live", lambda r: r.fulfill(status=200, content_type="application/json", body=live))
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE + "/?fx=off"); pg.wait_for_function("window.__ready===true", timeout=180000)
        pg.click("#ctlBtn"); pg.uncheck("#tCar"); pg.uncheck("#tPpl"); pg.click("#ctlBtn")
        for tag, hour in HOURS:
            pg.evaluate(f"()=>{{document.getElementById('sun').value={hour};window.__v.setSun({hour});}}")
            for spec in VIEWS:
                name, t, c = spec.split(":")
                rel = name.endswith("~"); name = name.rstrip("~")
                if rel:                                       # 멀면 조각이 아직 없어 지면 높이를 못 재므로 먼저 위로 가서 불러온다
                    pg.evaluate(f"()=>{{const {{camera,controls}}=window.__v;const t=[{t}],c=[{c}];controls.target.set(t[0],150,t[2]);camera.position.set(c[0],400,c[2]);controls.update();}}")
                    pg.wait_for_timeout(500); pg.wait_for_function("!window.__v.idle || window.__v.idle()", timeout=180000)
                pg.evaluate(f"""()=>{{const {{camera,controls,groundAt}}=window.__v;const t=[{t}],c=[{c}];
                  if({'true' if rel else 'false'}){{t[1]+=groundAt(t[0],t[2]);c[1]+=groundAt(c[0],c[2]);}}
                  controls.target.set(...t);camera.position.set(...c);controls.update();}}""")
                pg.wait_for_timeout(2500); pg.wait_for_function("!window.__v.idle || window.__v.idle()", timeout=180000); pg.wait_for_timeout(500)
                pg.screenshot(path=f"{out}/{name}_{tag}.png", timeout=180000)
                print("찍음", f"{name}_{tag}", flush=True)
        print("errors:", errs); b.close()
    if errs: sys.exit(1)


def diff(a, b, tol=0.0):
    import numpy as np
    from PIL import Image
    bad = 0
    for pa in sorted(Path(a).glob("*.png")):
        pb = Path(b) / pa.name
        if not pb.exists(): print("없음", pa.name); bad += 1; continue
        x = np.asarray(Image.open(pa).convert("RGB"), dtype=int); y = np.asarray(Image.open(pb).convert("RGB"), dtype=int)
        if x.shape != y.shape: print("크기 다름", pa.name); bad += 1; continue
        r = float((np.abs(x - y).max(axis=2) > 8).mean())           # 어느 한 색이 8 넘게 다른 픽셀의 비율
        ok = r <= tol; bad += (not ok)
        print(f"{'통과' if ok else '실패'} {pa.name} 다른 픽셀 {r*100:.4f}%")
    sys.exit(1 if bad else 0)


def hashes(out):
    h = {}
    for f in sorted((ROOT / "web/data").rglob("*")):
        if f.is_file(): h[str(f.relative_to(ROOT / "web/data"))] = hashlib.sha1(f.read_bytes()).hexdigest()
    Path(out).write_text(json.dumps(h, indent=0, sort_keys=True)); print(len(h), "개 파일")


def hashdiff(a, b):
    x = json.loads(Path(a).read_text()); y = json.loads(Path(b).read_text())
    ch = [k for k in x if k in y and x[k] != y[k]]; only = [k for k in set(x) ^ set(y)]
    print("다른 파일", len(ch), "/ 한쪽에만", len(only))
    for k in (ch + only)[:30]: print(" ", k)
    sys.exit(1 if ch or only else 0)


if __name__ == "__main__":
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == "shoot": shoot(args[0])
    elif cmd == "diff": diff(args[0], args[1], float(args[2]) if len(args) > 2 else 0.0)
    elif cmd == "hash": hashes(args[0])
    elif cmd == "hashdiff": hashdiff(args[0], args[1])
    else: sys.exit(__doc__)
