"""공개 배포 묶음 만들기: web/ 에서 올려도 되는 파일만 골라 dist/site/ 에 담고, 보안 헤더 파일(_headers)을 만든다.
왜: web/ 폴더에는 공개 사이트에 올리면 안 되는 것(git 에서 뺀 출처 모를 견본 사진 web/write/samples/, 작성 화면 web/write 전체)이 같이 있어
    폴더를 통째로 올리면 그대로 공개된다(외부 배포 전 보안 진단 2026-12-03). 그래서 허용 목록에 있는 것만 담는다.
    사장님 작성 화면(web/write)은 첫 배포에서 뺀다(사용자 2026-12-03 "권장대로 해" — 접수 주소·견본 사진 미정).
담는 것: 지도 뷰어(index.html·*.js·style.css·fx-config.json), vendor/(three.js), data/(빌드 결과 json·조각 bin·바닥 그림 jpg), og.jpg(공유 미리보기 그림, 있으면).
보안 헤더: CSP(외부 스크립트·액자 금지, index.html 안의 스크립트는 해시로만 허용), X-Frame-Options DENY, nosniff, Referrer-Policy.
사용: .venv/bin/python scripts/package_web.py [--url https://배포주소]   (--url 을 주면 og:image·og:url 을 그 주소로 채운다)
"""
import argparse, base64, hashlib, json, re, shutil
from common import *

WEB = ROOT / "web"
OUT = ROOT / "dist/site"
TOP = re.compile(r"^[\w.-]+\.(html|js|css)$|^fx-config\.json$|^og\.jpg$")   # web/ 바로 아래에서 담는 것
DIRS = {"vendor": {".js"}, "data": {".json", ".bin", ".jpg"}, "field": {".html"},
        "game": {".js", ".json", ".css", ".png", ".jpg", ".webmanifest"},   # game/ = /sim 게임(SCN-01). 그림은 앱 아이콘·공유 그림(game/app)
        "dungeon": {".html", ".js", ".css", ".json", ".glb", ".jpg", ".webp", ".gz", ".bin", ".mp3"}}   # dungeon/ = 던전 게임 모드(/dungeon). assets/ 의 그림은 scripts/dungeon_art/preview 의 그림을 가리키는 바로가기(복사하면 실제 파일이 담긴다)
# 위: 하위 폴더와 담는 확장자. field/ = 현장 입력 들어가는 곳(Access 로 막힘)

ap = argparse.ArgumentParser(); ap.add_argument("--url", default=""); a = ap.parse_args()
if OUT.exists(): shutil.rmtree(OUT)
n = 0
for p in sorted(WEB.iterdir()):
    if p.is_file() and TOP.match(p.name):
        (OUT / p.name).parent.mkdir(parents=True, exist_ok=True); shutil.copy2(p, OUT / p.name); n += 1
for d, exts in DIRS.items():
    for p in sorted((WEB / d).rglob("*")):
        if p.is_file() and p.suffix in exts and not p.name.endswith(".tmp") and p.name != "package.json":
            q = OUT / p.relative_to(WEB); q.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(p, q); n += 1
if not (OUT / "data/index.json").exists() and not (OUT / "data/tiles/index.json").exists():
    raise SystemExit("web/data 에 빌드 결과가 없습니다: ./scripts/build_all.sh 를 먼저 실행하세요")

html = (OUT / "index.html").read_text()
if a.url:
    base = a.url.rstrip("/")
    html = html.replace('<meta property="og:type" content="website">',
                        f'<meta property="og:type" content="website">\n<meta property="og:url" content="{base}/">'
                        + (f'\n<meta property="og:image" content="{base}/og.jpg">' if (OUT / "og.jpg").exists() else ""))
    (OUT / "index.html").write_text(html)
    sim = OUT / "sim.html"                     # 게임은 자기 그림과 주소로(SCN-01)
    if sim.exists(): sim.write_text(sim.read_text().replace('<meta property="og:type" content="website">', f'<meta property="og:type" content="website"><meta property="og:url" content="{base}/sim"><meta property="og:image" content="{base}/game/app/og.jpg">'))
# 층을 모르는 업장이 많은 건물 목록: 현장 입력(web/field-mode.js)의 「층 모름」이 읽는다. 왜: 조각 파일 전부(23MB)를 휴대폰으로 받지 않고도 어느 건물부터 가야 할지 보이게
# 줄: [건물 번호, 이름, 주소(기록이 쓰는 값), 업장 수, [[상호, 업종], …층 모르는 업장]]
todo = []
for p in sorted((OUT / "data/tiles").glob("t_*.json")):
    for b in json.loads(p.read_text())["buildings"]:
        miss = [[z["n"], z.get("c") or ""] for z in b.get("biz") or [] if z.get("f") is None]
        if miss: todo.append([b["id"], b.get("name") or "", b.get("addr") or b["id"], len(b["biz"]), miss])
todo.sort(key=lambda r: (-len(r[4]), r[0]))
(OUT / "data/floor_todo.json").write_text(json.dumps(todo, ensure_ascii=False, separators=(",", ":")))
print("층 모르는 업장", sum(len(r[4]) for r in todo), "곳 · 건물", len(todo), "동")
# 던전 게임의 판 번호: 게임 파일들의 내용으로 만든 짧은 값. 게임을 켜 둔 사이 새 판이 올라오면 화면이 ver.json 을 보고 알린다(CBT-10)
dg = OUT / "dungeon"; h = hashlib.sha256()
for p in sorted(q for q in dg.rglob("*") if q.is_file() and q.suffix in {".html", ".js", ".css", ".json"}): h.update(p.relative_to(dg).as_posix().encode() + p.read_bytes())
ver = h.hexdigest()[:12]; page = (dg / "index.html").read_text()
if '<meta name="ver" content="">' not in page: raise SystemExit("web/dungeon/index.html 에 판 번호 자리가 없습니다")
(dg / "index.html").write_text(page.replace('<meta name="ver" content="">', f'<meta name="ver" content="{ver}">')); (dg / "ver.json").write_text(f'{{"v":"{ver}"}}')
# 화면 html 안의 <script>(importmap·로딩 오류 표시)는 내용 해시로만 허용 — 바뀌면 이 스크립트를 다시 돌려야 한다
# 지도(index.html)·/sim 게임(sim.html)·던전 게임(dungeon/index.html)의 importmap 을 모두 담는다(보안 헤더는 사이트 전체에 하나)
pages = [html] + [q.read_text() for q in sorted(OUT.rglob("*.html")) if q != OUT / "index.html"]
hashes = sorted({base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() for pg in pages for s in re.findall(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", pg, re.S)})
csp = "; ".join([
    "default-src 'self'",
    "script-src 'self' " + " ".join(f"'sha256-{h}'" for h in hashes),
    "style-src 'self' 'unsafe-inline'",          # 화면이 색(--c 등)을 style 속성으로 넣는다. 스크립트는 막혀 있어 위험이 낮다
    # connect-src 의 blob: — 던전 지도 모델의 그림을 three.js 가 blob 주소로 읽는다. 막으면 건물·바닥이 하얗게 나온다(사용자 2026-12-19). blob 은 이 페이지가 만든 것뿐
    "img-src 'self' data: blob:", "connect-src 'self' blob:", "worker-src 'self' blob:",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
])
(OUT / "_headers").write_text(f"""/*
  Content-Security-Policy: {csp}
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(self)
/data/*
  Cache-Control: public, max-age=3600
""")
# 실시간 중계 서버(worker/index.js)가 쓰는 목록: 우리 시내 충전기, 혁신도시 정류소(도착 조회 허용), 혁신도시를 지나는 노선(위치 조회). 사용자 2026-12-03 "권장대로 해"
# 원본 자료(data/raw)가 없는 곳(GitHub Actions·Codespaces)에서는 자료 가지(site-data)에서 받은 worker/gen/meta.json 을 그대로 쓴다(scripts/get_site_data.sh)
if (ROOT / "data/raw/bus.json").exists():
    import geo
    from shapely.geometry import Point
    from shapely.ops import unary_union
    from zones import local_geoms
    geo.set_size()
    core = unary_union([g for _, g in local_geoms({"core"})])
    fac = json.load(open(ROOT / "data/raw/facility.json")).get("ev", {}).get("rows", [])
    bus = json.load(open(ROOT / "data/raw/bus.json"))
    stops = {s["id"]: s["cc"] for s in bus["stops"] if core.contains(Point(*geo.to_xy(s["lng"], s["lat"])))}
    rids = {r for s in bus["stops"] if s["id"] in stops for r in s["rt"]}
    hm = lambda v: int(v[:2]) * 60 + int(v[2:]) if isinstance(v, str) and len(v) == 4 and v.isdigit() else None
    routes = [{"id": r["id"], "cc": r["cc"], "f": hm(r.get("first")), "l": hm(r.get("last"))} for r in bus["routes"] if r["id"] in rids]
    for r in routes:
        if r["f"] is None or r["l"] is None: r["f"] = r["l"] = None
    (ROOT / "worker/gen").mkdir(parents=True, exist_ok=True)
    (ROOT / "worker/gen/meta.json").write_text(json.dumps({"ev": {f"{x['statId']}|{c['chgerId']}": 1 for x in fac for c in x["chargers"]}, "stops": stops, "routes": routes}, ensure_ascii=False))
    print("실시간 목록: 충전기", sum(len(x["chargers"]) for x in fac), "정류소", len(stops), "노선", len(routes))
elif not (ROOT / "worker/gen/meta.json").exists():
    raise SystemExit("worker/gen/meta.json 이 없습니다: scripts/get_site_data.sh 로 받거나 빌드 후 다시 실행하세요")
else:
    print("실시간 목록: 받아 둔 worker/gen/meta.json 사용")

bad = [p for p in OUT.rglob("*") if p.is_file() and (p.name == "config.json" or "write" in p.relative_to(OUT).parts or p.name.startswith("."))]
if bad: raise SystemExit(f"담으면 안 되는 파일이 들어갔습니다: {bad[:5]}")
print("배포 묶음", OUT.relative_to(ROOT), "파일", n, "인라인 스크립트 해시", len(hashes), "크기", sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file()) // 2**20, "MB")
