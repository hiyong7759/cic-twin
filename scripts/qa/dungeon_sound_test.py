"""던전 소리 검사(CBT-14): 부르는 소리가 모두 파일에 있는지, 상황마다 맞는 소리가 나는지, 실제로 나가는 크기가 찢어지지 않는지.
존재 이유: 소리는 화면 검사에 걸리지 않아, 이름이 어긋나면 조용히 빠져도 아무도 모른다."""
import json, math, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]; D = ROOT / "web/dungeon"; fails = 0
def check(name, ok, saw=None):
    global fails; print(("✓ " if ok else "✗ ") + name, flush=True)
    if not ok: fails += 1; print("   (본 것)", saw)
book = json.loads((D / "assets/sound/fx.json").read_text()); fx = book["fx"]; code = (D / "sfx.js").read_text(); main = (D / "main.js").read_text()
names = set(re.findall(r"play\('([^']+)'", code)) - {"shot", "el", "cast", "fin", "cast둘레", "bd"}; built = {*(f"cast{k}{n}" for k in ("둘레", "관통", "장판", "밀침") for n in ("1", "", "3")), *(f"fin{f}{n}" for f in ("날", "충격", "사출", "장치") for n in ("", "2")), "open창", "close창", "open", "hit", "hitUp", "hitDown", "stepIn", "stepWet", "cast둘레", *(f"shot{f}" for f in ("날", "충격", "사출", "장치")), *(f"el{a}" for a in ("전기", "물", "열", "바이러스")), *(f"bd{t}" for t in ("쇠 몸", "드러난 회로", "냉각 약함", "연결됨"))}
check("부르는 소리가 모두 파일에 있음", all(n in fx for n in names | built), [n for n in names | built if n not in fx])
check("화면이 부르는 소리가 모두 만들어져 있음", all(re.search(rf"\b{n}: ", code) for n in set(re.findall(r"SFX\.(\w+)", main))), [n for n in set(re.findall(r"SFX\.(\w+)", main)) if not re.search(rf"\b{n}: ", code)])
check("자주 나는 소리는 여러 벌", all(len(fx[k]) >= n for k, n in (("hit", 5), ("hitUp", 3), ("hitDown", 3), ("shot날", 3), ("hurt", 3), ("stepWet", 5), ("coin", 4))))
size = sum((D / "assets/sound" / f).stat().st_size for f in ("fx.mp3", "music.mp3")) / 1e6; check(f"소리 파일이 6MB 아래({size:.1f}MB)", size < 6)
HOOK = """navigator.getGamepads=()=>[];localStorage.setItem('dungeon.first','1');
(()=>{const C=AudioNode.prototype.connect; window.__pk=0; window.__sq=0; window.__sn=0; AudioNode.prototype.connect=function(d,...a){ if(d===this.context.destination&&!window.__sp){ const sp=window.__sp=this.context.createScriptProcessor(4096,2,2); sp.onaudioprocess=e=>{ if(window.__rec) for(const c of [0,1]) for(const v of e.inputBuffer.getChannelData(c)){ __pk=Math.max(__pk,Math.abs(v)); __sq+=v*v; __sn++; } }; C.call(this,sp); C.call(sp,d); } return C.call(this,d,...a); };
window.__log=[]; const st=AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start=function(...a){ __log.push([a[1],a[2],this.loop,this.playbackRate.value]); return st.apply(this,a); };})();"""
with sync_playwright() as p:
    b = p.chromium.launch(channel="chromium", args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"]); pg = b.new_context(viewport={"width": 960, "height": 540}).new_page(); errs = []
    pg.add_init_script(HOOK); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.on("console", lambda m: errs.append(m.text[:200]) if "소리 파일" in m.text or "음악 파일" in m.text else None); js = pg.evaluate
    def until(e, n=60):
        for _ in range(n * 5):
            if js(e): return True
            pg.wait_for_timeout(200)
        return False
    pg.goto("http://localhost:8000/dungeon/", wait_until="commit"); until("!!window.__dungeon && document.querySelector('#msg').hidden")
    js("[...document.querySelectorAll('#menu .mrow')].find(e => /새로/.test(e.innerText)).click()"); until("!!document.querySelector('.fam') || !!window.__dungeon.state"); js("document.querySelector('.fam')?.click()"); until("window.__dungeon.state?.mode === 'field'")
    js("import('/dungeon/sfx.js').then(m => { window.__s = m; })"); until("!!window.__s"); until("window.__sp.context.state === 'running'", 10); pg.wait_for_timeout(1500)
    def heard(call, wait=260):   # 이 호출로 난 소리들의 이름과 빠르기
        js("window.__log = []"); js(call); pg.wait_for_timeout(wait); L = js("window.__log"); off = js("window.__off || 0"); out = []
        for at, ln, loop, rate in L:
            if loop: out.append("도는 소리"); continue
            k = next((k for k, v in fx.items() for a, d in v if ln is not None and abs(d - ln) < 1e-6 and abs(a - at) < .15), "?"); out.append(k)
        return out
    quiet = lambda: pg.wait_for_timeout(350)
    js("window.__dungeon.view.render = () => {}")   # 소리만 보므로 그리지 않아 빨리 끝난다
    R = "window.__dungeon.state.runner"; hit = lambda extra: f"__s.SFX.hit({{ x: {R}.x + 2, y: {R}.y, attr: '전기', {extra} }})"
    a = heard(hit("eff: 1")); quiet(); c = heard(hit("eff: -1")); quiet(); d = heard(hit("eff: 0")); quiet(); e = heard(hit("eff: 0, open: true")); quiet()
    check("잘 듣는 속성·덜 듣는 속성·보통·빈틈이 다른 소리", "hitUp" in a and "hitDown" in c and "hit" in d and "open" in e and "el전기" in a, [a, c, d, e])
    bd = [[k for k in heard(hit(f"eff: 0, trait: '{t}'")) if k.startswith("bd")] for t in ("쇠 몸", "드러난 회로", "냉각 약함", "연결됨") if not quiet()]; check("맞은 몹의 몸 네 가지가 저마다 다른 소리", bd == [["bd쇠 몸"], ["bd드러난 회로"], ["bd냉각 약함"], ["bd연결됨"]], bd); quiet()
    many = heard(f"for (let i = 0; i < 12; i++) __s.SFX.hit({{ x: {R}.x + 2, y: {R}.y, eff: 0 }})"); check("한꺼번에 열둘을 맞혀도 넷까지만 이어짐", many.count("hit") == 4, many); quiet()
    far = heard(f"__s.SFX.boom({{ x: {R}.x + 300, y: {R}.y, r: 3 }})"); check("아주 먼 소리는 나지 않음", "boom" not in far, far); quiet()
    ch = heard(f"(async () => {{ for (let i = 0; i < 5; i++) {{ __s.SFX.seal({{ x: {R}.x, y: {R}.y }}); await new Promise((r) => setTimeout(r, 90)); }} }})()", 100); at = [q[0] for k, q in zip(ch, js("window.__log")) if k == "seal"]; check("봉인마다 부서지는 소리가 나고, 셋째부터 음이 한 계단씩 올라감", ch.count("break") == 5 and len(at) == 3 and at == sorted(at), [ch, at]); quiet()
    up = [heard(f"__s.SFX.shot('{f}', null)")[:1] for f in ("날", "충격", "사출", "장치") if not quiet()]; check("팔 부품 계열마다 기본 공격 소리가 다름", [q and q[0] for q in up] == ["shot날", "shot충격", "shot사출", "shot장치"], up)
    # 몹 유형마다 덤비기 전 소리가 다르다: 지금 상태로 한 번, 바뀐 상태로 한 번 들려준다
    def mob(typ, a, b2, elite="false", x=9, x2=9): return heard(f"for (const [m, x] of [['{a}', {x}], ['{b2}', {x2}]]) __s.hear({{ runner: {{ x: 0, y: 0, roll: 0 }}, cb: {{ mobs: [{{ id: 'q', type: '{typ}', mode: m, elite: {elite}, x: {R}.x * 0 + x, y: 0 }}] }} }}, {{ inside: true }})")
    js("window.__s.setEar(() => [0, 1])"); V = {}
    for key, arg in {"겨눔": ("원거리", "chase", "aim"), "쏨": ("원거리", "aim", "chase"), "엔진": ("돌진", "chase", "windup"), "들이받음": ("돌진", "windup", "dash"), "내려치기": ("추격", "chase", "windup", "true"), "덮침": ("추격", "windup", "dash", "false", 4, 3), "달려듦": ("무리", "windup", "chase", "false", 2, 2)}.items(): quiet(); V[key] = [k for k in mob(*arg) if k in ("aim", "mshot", "rev", "ram", "slamUp", "dive", "skit", "warn", "dash")]
    check("몹 유형마다 덤비기 전 소리가 다름", V == {"겨눔": ["aim"], "쏨": ["mshot"], "엔진": ["rev"], "들이받음": ["ram"], "내려치기": ["slamUp"], "덮침": ["dive"], "달려듦": ["skit"]}, V)
    check("도시에서는 느린 곡이 깔림", until("__s.MUSIC.now().town", 10) and not js("__s.MUSIC.playing()"), js("__s.MUSIC.now()"))
    # 걸으면 발소리, 도시에는 배경 소리
    js("window.__log = []"); pg.keyboard.down("w"); pg.wait_for_timeout(2500); pg.keyboard.up("w"); L = js("window.__log"); st = [q for q in L if any(abs(d - (q[1] or 0)) < 1e-6 for _, d in fx["stepWet"])]; check(f"도시를 걸으면 젖은 발소리({len(st)}번)", 3 <= len(st) <= 16, len(st))
    # 곁의 소리: 사람들·음식 노점·자판기 곁에서만, 가까울수록 크게
    amb = js("""async () => { const D = __dungeon, S = D.view.city.props.sets, P = (re) => S.filter((s) => re.test(s.mesh.name)).flatMap((s) => Array.from({ length: s.n }, (_, i) => [s.pos[i * 3], -s.pos[i * 3 + 2]])), out = {}, near = (L, q, r) => L.filter((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < r).length;
      const M = P(/^p_man_/), F = P(/^p_stall_food/), top = (L, r) => L.reduce((a, q) => (near(L, q, r) > near(L, a, r) ? q : a)), R = { ...D.state.runner }, go = async (x, y) => { D.patch((s) => { s.runner.x = x; s.runner.y = y; return s; }); await new Promise((ok) => setTimeout(ok, 900)); return __s.nearBy(); };
      const m = top(M, 9), f = top(F, 6); out.crowd = await go(m[0], m[1]); out.food = await go(f[0], f[1]); let far = null; for (let x = -400; x < 400 && !far; x += 20) for (let y = -400; y < 400; y += 20) if (![...M, ...F, ...P(/^p_(vending|kiosk)/)].some((q) => Math.hypot(q[0] - x, q[1] - y) < 40)) { far = [x, y]; break; } out.far = await go(...far); await go(R.x, R.y); return out; }""")
    check("사람들 곁에서는 웅성거리고, 음식 노점 곁에서는 지글거리고, 멀어지면 조용함", amb["crowd"].get("crowd", 0) > .3 and amb["food"].get("grill", 0) > .3 and not amb["far"], amb)
    # 폭주: 음악이 돌고, 예고 소리가 나고, 나가는 소리가 찢어지지 않는다
    js("window.__log = []; window.__pk = 0; window.__sq = 0; window.__sn = 0; window.__rec = true"); js("window.__dungeon.act({ t: 'quick', tier: 1 })"); until("window.__dungeon.state.cb.mobs.length > 4", 20); js("window.__dungeon.patch(s => { s.runner.hp = s.runner.max = 1e5; return s; })"); pg.wait_for_timeout(9000); js("window.__rec = false")
    L = js("window.__log"); kinds = {k for q in L for k, v in fx.items() for a, d in v if q[1] is not None and abs(d - q[1]) < 1e-6}; pk, sq, sn = js("[__pk, __sq, __sn]"); db = 10 * math.log10(max(sq / max(1, sn), 1e-12))
    check("건물 안에서는 거리의 소리가 나지 않고 맞은 몸의 소리가 남", not js("__s.nearBy()").keys() and any(k.startswith("bd") for k in kinds), [js("__s.nearBy()"), sorted(kinds)]); check("폭주에서 음악이 돌고, 때리고 다가오는 소리가 남", js("__s.MUSIC.playing()") and {"boss", "pack"} <= kinds and any(k.startswith("shot") for k in kinds), sorted(kinds))
    check(f"나가는 소리가 찢어지지 않고 알맞은 크기(꼭대기 {pk:.2f}, 평균 {db:.0f} dB)", 0.05 < pk < 0.98 and -34 < db < -14, [pk, db])
    now = js("__s.MUSIC.now()"); js("window.__dungeon.patch(s => { s.run.time = 1250; return s; })"); pg.wait_for_timeout(400); late = js("__s.MUSIC.now()"); until("window.__dungeon.state.cb.mobs.length > 0", 20); js("window.__dungeon.patch(s => { Object.assign(s.cb.mobs[0], { elite: true, hp: 1e6, max: 1e6 }); return s; })"); pg.wait_for_timeout(200); el = js("__s.MUSIC.now()")
    check("시간이 갈수록, 엘리트가 나오면 음악에 악기가 더해짐", [now["hats"], now["drums"], now["dread"], now["town"]] == [0, 0, 0, False] and late["hats"] > 0 and late["drums"] > 0 and late["dread"] == 0 and el["dread"] > 0 and late["run"] < now["run"], [now, late, el])
    low = heard("window.__dungeon.patch(s => { s.runner.hp = 12; for (const m of s.cb.mobs) m.dmg = 0; return s; })", 1300); check("체력이 낮으면 심장 소리", "heart" in low, low)
    js("__s.setSfx(false)"); off = heard("__s.SFX.boom(); __s.SFX.ui(); __s.SFX.hurt()"); check("끄면 아무 소리도 나지 않음", not off, off)
    # 소리 파일을 못 받아도 게임은 된다
    g = b.new_context(viewport={"width": 640, "height": 360}).new_page(); bad = []; g.on("pageerror", lambda e: bad.append(str(e)[:200])); g.route("**/assets/sound/*", lambda r: r.abort()); g.add_init_script("localStorage.setItem('dungeon.first','1')"); g.goto("http://localhost:8000/dungeon/", wait_until="commit"); ok = False
    for _ in range(200):
        if g.evaluate("!!window.__dungeon && document.querySelector('#msg').hidden"): ok = True; break
        g.wait_for_timeout(200)
    g.evaluate("[...document.querySelectorAll('#menu .mrow')].find(e => /새로/.test(e.innerText))?.click()"); g.wait_for_timeout(600); check("소리 파일을 못 받아도 게임이 켜지고 오류가 없음", ok and not bad, bad)
    check("오류 없음", not errs, errs[:3]); b.close()
sys.exit(1 if fails else 0)
