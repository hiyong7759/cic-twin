"""/sim 설계 점검 — 과제를 사람처럼 누르며, 설계(docs/sim/modules/scn.md) 항목이 화면에 실제로 있는지 하나씩 확인한다.
왜: 「판이 끝까지 돈다」만 보면 빠진 화면·기능이 통과로 보인다. 항목마다 규칙 번호를 달아 빠지면 실패로 나오게 한다(build.md 1-6).
토막을 따로 돌린다(브라우저가 느려 한 줄로 돌리면 몇 분). 스크린샷은 OUT(기본 /tmp/cic-qa/sim)에 남긴다.
  coach = 따라 하기와 「지금 할 일」만 눌러 첫 과제 끝까지 · tips = 새 기능을 처음 볼 때 한 번 · 설정. 나머지 토막은 도움말을 끄고(설정에 있는 그 스위치) 화면 자체를 본다
  first = 첫 화면 → 사다리 → 첫 과제 한 판 끝까지 · plan = 계획·덱·렌즈·놓기 · late = 저장판으로 연말·집적·돌발·미니게임·유치 · mobile = 휴대폰 · ending = 정규 과제 끝 화면 · renewed = 자유 판 연임 · tablet = 태블릿·작은 모니터에서 단추 겹침 · spot = 지을 자리와 추천 · deal = 유치 계약 만료·돌발 뒤 쓰임 바꾸기·재정비(휴대폰) · rough = 끊김·그래픽 초기화 같은 궂은 상황
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/sim_test.py [OUT] [토막]
"""
import json, math, os, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/cic-qa/sim"
PART = sys.argv[2] if len(sys.argv) > 2 else None
os.makedirs(OUT, exist_ok=True)
URL = "http://localhost:8000/sim.html"
t0 = time.time()
FAILS, OK, errs = [], [], []
def need(ok, msg):
    (OK if ok else FAILS).append(msg)
    print(f"{time.time() - t0:5.0f}초" + ("  ✓ " if ok else "  ✗ ") + msg, flush=True)

if PART is None:                      # 토막을 둘씩 나란히 돌리고 결과를 모은다
    subprocess.run(["node", "--no-warnings", str(ROOT / "scripts/qa/sim_saves.mjs"), f"{OUT}/saves"], check=True)
    bad, parts = [], [["first", "late2"], ["coach", "mobile"], ["plan", "late3"], ["late1", "tips"], ["flat", "done"], ["ending", "rough"], ["renewed", "tablet"], ["spot", "deal"], ["match"]]     # 자동 검사 기계는 코어가 적어 셋이면 화면을 못 찍고 멈춘다
    for pair in parts:
        run = [(p, subprocess.Popen([sys.executable, __file__, OUT, p], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)) for p in pair]
        for p, r in run:
            print(f"── {p}\n" + r.communicate()[0], end="")
            if r.returncode: bad.append(p)
    print(f"묶음 {sum(map(len, parts))}개 가운데 통과 {sum(map(len, parts)) - len(bad)}개"); sys.exit("실패한 토막: " + ", ".join(bad) if bad else 0)

FIND = """(id) => { const S = window.__sim, W = innerWidth, H = innerHeight, left = W < 700 ? 60 : 160, right = W < 700 ? 60 : 340;
  for (const b of S.placeable(id)) { const p = S.blockScreen(b); if (!p) continue;
    if (p[0] < left || p[0] > W - right || p[1] < 180 || p[1] > H - 260) continue;
    const g = S.map.blockAt(p[0], p[1]); if (g && g.id === b) return p; }
  return null; }"""
vis = lambda pg, sel: pg.locator(sel).first.is_visible() if pg.locator(sel).count() else False
js = lambda pg, sel: pg.eval_on_selector(sel, "e => e.click()")      # 움직이는 단추·겹친 손패는 좌표 대신 바로 누른다
S = lambda pg, x: pg.evaluate("window.__sim." + x)
idle = lambda pg: pg.wait_for_function("!window.__sim.busy", timeout=60000)

# 보여 줄 것을 다 보여 줬을 때까지(안내 말풍선·핀볼·창이 떠 있으면 그것을 볼 차례). 정해진 시간만 기다리면 느린 기계에서 늦게 뜬 안내를 놓친다
def rest(pg): pg.wait_for_function("window.__sim.settled || [...document.querySelectorAll('.coach, .pbskip, [data-win]')].some((e) => e.getBoundingClientRect().width)", timeout=60000); pg.wait_for_timeout(300)
def ready(pg):
    pg.wait_for_function("window.__sim && window.__sim.ready", timeout=240000)
# 도움말을 끈 프로필을 먼저 넣어 둔다(이미 있으면 그대로)
NOHELP = """(() => { const q = indexedDB.open('cic-sim', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv');
  q.onsuccess = () => { const s = q.result.transaction('kv', 'readwrite').objectStore('kv'), g = s.get('profile'); g.onsuccess = () => { if (!g.result) s.put({ help: false }, 'profile'); }; }; })()"""
# 떴던 알림을 모아 둔다 — 3초 뒤 사라지므로 느린 기계에서는 읽으러 갔을 때 이미 없다
TOASTS = """window.__toasts = []; new MutationObserver((L) => { for (const m of L) for (const n of m.addedNodes) if (n.classList?.contains('toast')) window.__toasts.push(n.textContent); }).observe(document, { childList: true, subtree: true })"""
def page(p, w=1280, h=760, hash="", help=False, **k):
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": w, "height": h}, **k); pg.set_default_timeout(60000); help or pg.add_init_script(NOHELP); pg.add_init_script(TOASTS)
    shot = pg.screenshot; pg.screenshot = lambda **a: shot(timeout=180000, **a)     # 헤드리스 CPU 그리기는 느리다(CLAUDE.md 「검증」 180초)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL + hash); ready(pg); return b, pg
def resume(p, name, *size, **k):      # 저장판을 넣고 이어하기로 들어간다
    b, pg = page(p, *size, **k)
    pg.evaluate("""v => new Promise(r => { const q = indexedDB.open('cic-sim', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv');
      q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').put(JSON.parse(v), 'run'); t.oncomplete = () => { q.result.close(); r(); }; }; })""", Path(f"{OUT}/saves/{name}.json").read_text())
    pg.reload(); ready(pg); pg.wait_for_selector('[data-k="resume"]'); js(pg, '[data-k="resume"]'); pg.wait_for_selector(".hud"); pg.wait_for_timeout(300)
    return b, pg

def place_one(pg, card, check=False):
    js(pg, f'.hand .card[data-id="{card}"]'); pg.wait_for_timeout(250)
    if check:
        need(vis(pg, ".hint"), "SCN-03 ⓒ 카드를 집으면 놓을 자리 안내가 뜬다")
        need(pg.locator(".hand .card.off").count() > 0, "SCN-03 ⓒ 집은 카드 말고 다른 카드는 흐려진다")
        need(not vis(pg, ".bubble"), "SCN-03 ⓒ 카드를 집으면 말풍선이 접힌다")
    pos = pg.evaluate(FIND, card)
    if not pos: pg.keyboard.press("Escape"); return False
    if check:
        for _ in range(5):                                                 # 다음 장을 그릴 때 뜬다. 검사 기계는 한 장에 2~3초 걸리고 그새 카메라가 마저 멈추며 자리가 어긋난다 → 자리를 다시 찾아 올려 본다
            pos = pg.evaluate(FIND, card) or pos; pg.mouse.move(pos[0], pos[1])
            try: pg.wait_for_function("__sim.ghost != null", timeout=6000); break
            except Exception: pass
        need(S(pg, "ghost") is not None, "SCN-04 지도 위에 올리면 건물 모형이 미리 떠 보인다")
    pg.mouse.click(pos[0], pos[1]); pg.wait_for_timeout(350)
    add = pg.locator('.vp [data-k="add"]')
    if not add.count() or not add.is_visible() or add.is_disabled(): pg.keyboard.press("Escape"); return False
    if check:
        pg.screenshot(path=f"{OUT}/5_value.png")
        need(vis(pg, ".vp .stat") and pg.locator(".vp .stat b").count() == 3, "SCN-04 값 카드에 비용·기간·점수 세 칸")
        need(vis(pg, ".vp .budget"), "SCN-04 값 카드에 예산선")
        need(vis(pg, ".vp .fd"), "SCN-04 값 카드에 충족률이 어디까지 오르는지")
        js(pg, '.vp [data-k="detail"]'); need(vis(pg, '.vp [data-k="tbl"]'), "SCN-04 「자세히」가 그 자리에서 펼쳐진다(별도 화면 없음)")
    js(pg, '.vp [data-k="add"]'); pg.wait_for_timeout(200)
    return True

def pinball(pg, name=None):           # 열려 있으면 확인하고 넘긴다
    pg.wait_for_selector(".pbwrap", timeout=20000)
    if name: need(vis(pg, ".pbbox.chips") and vis(pg, ".pbbox.mult") and vis(pg, ".pbskip"), "SCN-08 · MGM-08 핀볼 결산(칩 × 배수, 건너뛰기)"); pg.wait_for_timeout(1500); pg.screenshot(path=f"{OUT}/{name}.png")
    js(pg, ".pbskip")
    pg.wait_for_selector(".pbwrap", state="detached", timeout=15000)

def first(p):
    b, pg = page(p); pg.wait_for_selector(".title"); pg.wait_for_timeout(1500); pg.screenshot(path=f"{OUT}/1_start.png")
    print("SCN-01 · 06 지도와 필름")
    need("가상 도시" in pg.inner_text(".virt"), "SCN-01 「게임 · 가상 도시 — 실제 자료가 아닙니다」 상시 표시")
    need(pg.locator("#credit").count() == 1, "SCN-01 출처(credits.js) 표시")
    need(S(pg, "map.camera.fov") == 30, "SCN-06 시야각 30°")
    need(pg.evaluate("!!window.__sim.map.bld.paint.fn"), "SCN-06 건물 색 바깥 함수(paint.fn)")
    need(pg.evaluate("window.__sim.map.tiles.all.some(t => t.data === 2)"), "SCN-01 실제 지도 조각이 불러와져 있다")
    print("SCN-02 · 13 첫 화면과 사다리")
    need(vis(pg, ".title") and vis(pg, '[data-k="codex"]') and vis(pg, '[data-k="set"]'), "SCN-02 첫 화면(시작·도감·설정)")
    js(pg, '[data-k="start"]'); pg.wait_for_timeout(300)
    need(pg.locator(".rung").count() == 5 and pg.locator(".rung.locked").count() == 4, "RUN-15 사다리 다섯 칸, 처음엔 한 칸만 열림")
    need(pg.locator(".rung.locked b").count() == 0, "SCN-13 잠긴 칸은 이름 없이 실루엣")
    js(pg, '[data-t="t1"]'); pg.wait_for_timeout(300)
    need(vis(pg, ".win") and "부임" in pg.inner_text(".win .ribbon"), "SCN-02 ① 부임 화면")
    need(pg.locator(".goals .medal").count() == 3, "RUN-15 과제 목표 동·은·금")
    js(pg, '[data-win] [data-k="go"]'); pg.wait_for_selector(".hud"); pg.wait_for_timeout(400)
    st = S(pg, "state")
    need(st["phase"] == "run", "RUN-15 첫 과제는 계획·덱 없이 바로 한 달 화면")
    need([e.get_attribute("data-l") for e in pg.locator(".lensb").all()] == ["money"], "SCN-12 첫 과제에는 꺼진 기능(부문 렌즈·집적·유치)이 화면에 없다")
    js(pg, '.lensb[data-l="money"]'); pg.wait_for_timeout(200)
    need(vis(pg, ".lenspanel") and not vis(pg, '.lenspanel [data-k="bor"]'), "SCN-12 첫 과제에는 차입 단추가 없다"); js(pg, '.lensb[data-l="money"]')
    need(pg.locator(".hand .card.fresh").count() == len(st["deck"]), "SCN-12 처음 보는 카드는 반짝인다")
    placed = 0
    for m in range(14):
        if S(pg, "state.phase") != "run": break
        for card in ["rowhouse", "rental", "house"][: 3 if m < 3 else 1]: placed += place_one(pg, card, check=placed == 0)
        if m == 0: need(pg.locator('.hand .card[data-id="rowhouse"].fresh').count() == 0, "SCN-12 한 번 집은 카드는 반짝임이 꺼진다")
        if S(pg, "staged.length"):
            if m == 0: need(vis(pg, ".stagebox") and vis(pg, '[data-k="undo"]'), "SCN-03 ⓔ 「이번 계획」 상자와 빼기·확정이 이때 나타난다"); pg.screenshot(path=f"{OUT}/5_staged.png")
            js(pg, '[data-k="commit"]'); pg.wait_for_timeout(300)
            if m == 0: need(S(pg, "sites") > 0 and S(pg, "marks") > 0, "SCN-07 공사 중 모형과 남은 달 표시"); pg.screenshot(path=f"{OUT}/6_committed.png")
        elif m == 0: need(False, "SCN-04 확정 단추가 안 보임(놓은 것이 없음)")
        if m == 2:
            mo = S(pg, "state.month"); pg.reload(); ready(pg); pg.wait_for_selector('[data-k="resume"]', timeout=20000)
            js(pg, '[data-k="resume"]'); pg.wait_for_selector(".hud"); pg.wait_for_timeout(300)
            need(S(pg, "state.month") == mo, "RUN-12 이어하기 — 같은 달"); pg.screenshot(path=f"{OUT}/7_resumed.png")
        if m == 0:
            js(pg, '.advmore'); need(vis(pg, ".menu") and pg.locator(".menu button").count() == 4, "SCN-05 진행 고르기 네 가지(1·3개월·완공까지·다음 사건까지)")
            need(vis(pg, '[data-k="speed"]'), "SCN-05 배속 버튼(애니메이션 속도만)"); js(pg, '.menu [data-m="1"]')
        elif m == 1: pg.keyboard.press("Space")
        else: js(pg, '.menu [data-m="3"]')
        pg.wait_for_timeout(150); idle(pg); pg.wait_for_timeout(250)
        if m == 0: need("지남" in pg.evaluate("window.__toasts.join(' | ')"), "SCN-05 멈추면 한 줄 요약"); need(S(pg, "state.month") == 1, "SCN-05 진행 = 한 달")
        if m == 1: need(S(pg, "state.month") == 2, "SCN-05 Space 로도 한 달 진행")
        if S(pg, "state.month") in (6, 8): pg.screenshot(path=f"{OUT}/8_month6.png")
    st = S(pg, "state")
    print("놓은 카드", placed, "· 끝", st["phase"], st.get("ended") and {k: st["ended"][k] for k in ("reason", "score", "medals")})
    need(placed > 0, "카드를 놓을 수 있다"); need(st["phase"] == "ended", "판이 끝까지 간다"); need(S(pg, "mine") > 0, "SCN-07 완공 건물이 지도에 그려진다")
    pinball(pg, "9_pinball")
    pg.wait_for_selector(".endwin .win", timeout=20000); pg.wait_for_timeout(6500); pg.screenshot(path=f"{OUT}/10_end.png")
    need(pg.locator(".medals .medal").count() == 3, "SCN-08 최종 — 메달 자리")
    need(bool(st["ended"]["medals"]["bronze"]) == vis(pg, '.endwin [data-k="next"]'), "RUN-15 동메달을 따면 다음 과제로 가는 단추")
    need(vis(pg, '.endwin [data-k="retry"]') and vis(pg, '.endwin [data-k="new"]'), "RUN-03 같은 판 다시 · 새 판")
    need(pg.evaluate("window.__sim.profile.records.length") == 1, "RUN-13 기록이 남는다")
    js(pg, '.endwin [data-k="home"]'); pg.wait_for_timeout(600); pg.wait_for_selector(".title", timeout=60000); need(not vis(pg, '[data-k="resume"]'), "끝난 판은 이어하기에 남지 않는다")
    b.close()

def plan(p):
    b, pg = page(p, hash="#task=t3&seed=5"); print("SCN-02 계획·덱")
    js(pg, '[data-win] [data-k="go"]'); pg.wait_for_timeout(400)
    need(S(pg, "state.phase") == "plan" and "종합계획" in pg.inner_text(".win .ribbon"), "SCN-02 ② 계획 화면")
    need(pg.locator('.plan input[type=range]').count() == len(S(pg, "state.sectorsOn")) == 7, "PLN-02 켜진 부문(7)만 슬라이더")
    pg.screenshot(path=f"{OUT}/2_plan.png")
    setv = lambda s, v: pg.eval_on_selector(f'.plan input[data-s="{s}"]', "(e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }", v)
    setv("housing", 30); need(pg.is_disabled('[data-win] [data-k="go"]'), "RUN-14 합이 100 이 아니면 계획 확정이 막힌다")
    need(pg.locator('.plan em.on').count() == 1 and pg.locator('.plan em.on').get_attribute("data-crown") == "housing", "PLN-05 주력 왕관은 가장 큰 부문 하나")
    js(pg, '[data-p="life"]'); pg.wait_for_timeout(100); need(not pg.is_disabled('[data-win] [data-k="go"]'), "PLN-02 미리 짠 배분은 합이 100")
    js(pg, '[data-win] [data-k="go"]'); pg.wait_for_timeout(400)
    need("덱" in pg.inner_text(".win .ribbon"), "SCN-02 ③ 덱 화면(계획 확정 뒤에만)"); need(pg.is_disabled('[data-win] [data-k="go"]'), "SCN-10 20종이 아니면 덱 확정이 막힌다")
    n = pg.locator(".collection .card:not(.lockcard)").count(); js(pg, '.filters [data-s="edu"]'); pg.wait_for_timeout(150)
    need(0 < pg.locator(".collection .card:not(.lockcard)").count() < n, "SCN-10 부문으로 거르기"); js(pg, '.filters [data-f="all"]')
    js(pg, '[data-k="auto"]'); pg.wait_for_timeout(200); need("20/20" in pg.inner_text('[data-k="cnt"]'), "SCN-10 추천 덱 20종"); pg.screenshot(path=f"{OUT}/3_deck.png")
    js(pg, '[data-win] [data-k="go"]'); pg.wait_for_selector(".hud"); pg.wait_for_timeout(500); st = S(pg, "state")
    need(st["phase"] == "run" and len(st["deck"]) == 20, "SCN-02 ④ 한 달 화면"); print("SCN-03 한 달 화면")
    need(pg.locator(".hud .res").count() >= 3, "SCN-03 자원(달·남은 개월·돈·인구)"); need(vis(pg, ".hud .goal .gl"), "SCN-13 목표까지 얼마나 왔는지")
    need(pg.locator(".lensb").count() == 7 + 3, "SCN-03 렌즈(켜진 부문 + 인구 + 돈 + 집적)"); need(pg.locator(".hand .card").count() == 20, "SCN-03 손패 = 덱")
    need(vis(pg, ".bubble"), "RPT-06 부족한 부문을 말풍선으로 권한다")
    js(pg, '.lensb[data-l="housing"]'); pg.wait_for_timeout(400); need(vis(pg, ".lenspanel") and "76%" in pg.inner_text(".lenspanel"), "SCN-03 ⓑ 렌즈를 켜면 숫자 판"); need(0 < pg.locator(".hand .card").count() < 20, "SCN-03 부문 렌즈를 켜면 손패가 그 부문 카드만 펼쳐진다"); pg.screenshot(path=f"{OUT}/4_lens.png")
    js(pg, '.lensb[data-l="money"]'); pg.wait_for_timeout(200); need(vis(pg, '.lenspanel [data-k="bor"]'), "SCN-04 돈 렌즈에서 차입·상환")
    c0 = S(pg, "state.cash"); js(pg, '[data-k="bor"]'); pg.wait_for_timeout(200); need(S(pg, "state.cash") - c0 == 500 and S(pg, "state.debt") == 500, "FIN-03 차입은 바로 금고로"); js(pg, '.lenspanel [data-k="rep"]'); pg.wait_for_timeout(150); need(S(pg, "state.debt") == 0, "FIN-03 상환")
    js(pg, '.lensb[data-l="money"]'); pg.wait_for_timeout(200); need(not vis(pg, ".lenspanel"), "SCN-03 렌즈를 다시 누르면 접힌다")
    build = [c for c in st["deck"] if c in ("daycare", "rowhouse", "pocketPark", "store", "busStop", "house")]
    need(place_one(pg, build[0]) and place_one(pg, build[1]), "SCN-04 두 장을 이번 계획에 쌓는다"); need(S(pg, "staged.length") == 2, "SCN-04 확정 전에는 쌓이기만 한다"); need(S(pg, "planned") == 2, "SCN-15 확정 전 계획이 지도에 옅은 모형으로 남는다"); need(S(pg, "state.projects.length") == 0, "SCN-04 확정 전에는 돈·공사가 움직이지 않는다")
    js(pg, '[data-k="adv"]'); pg.wait_for_timeout(200); need(S(pg, "state.month") == 0, "SCN-05 확정하지 않은 계획이 있으면 진행하지 않는다")
    pg.keyboard.press("z"); pg.wait_for_timeout(150); need(S(pg, "staged.length") == 1, "SCN-04 빼기"); pg.keyboard.press("Enter"); pg.wait_for_timeout(300); need(S(pg, "state.projects.length") == 1, "SCN-04 Enter 로 확정"); need(S(pg, "planned") == 0 and S(pg, "sites") == 1, "SCN-15 확정하면 옅은 모형이 공사 현장으로 바뀐다"); pg.wait_for_timeout(900); need(pg.locator(".flyer").count() == 0, "SCN-15 날아간 카드가 화면에 남지 않는다")
    pol = next(c for c in st["deck"] if S(pg, f"E.ctxOf(__sim.state).cardMap.get('{c}').kind") == "policy"); js(pg, f'.hand .card[data-id="{pol}"]'); pg.wait_for_timeout(250); need(vis(pg, '.vp [data-k="add"]'), "PRJ-04 제도는 자리를 고르지 않고 바로 값 카드"); pg.keyboard.press("Escape")
    js(pg, '.corner [data-k="set"]'); pg.wait_for_timeout(200); need(pg.locator('.setwin input[type=range]').count() == 2, "소리 설정(음악·효과음)"); js(pg, '.setwin [data-k="back"]')
    b.close()

def spot(p):                          # 지을 자리(BLK-11): 추천은 지어지는 곳에만, 누르면 그 자리, 동수만큼 따로 선다
    b, pg = resume(p, "y1"); print("SCN-04 · BLK-11 지을 자리"); pg.evaluate("__sim.map.orbit(false); __sim.state.cash = 9000")
    three = pg.evaluate("""() => { const S = __sim, c = S.state.deck.find((k) => { const x = S.data.cardMap.get(k); return x.tier === "S" && x.max === 3 && S.placeable(k).length; });
      for (const b of S.map.blocks) for (const p of b.parcels) if ((p.pads?.S?.length ?? 0) === 3 && S.E.parcelState(S.state, S.E.ctxOf(S.state), p.id) === "empty") { const a = { type: "build", cardId: c, blockId: b.id, parcelId: p.id, count: 3 }; if (S.E.preview(S.state, a).ok) return [c, a, S.seats(a)]; } return null; }""")
    need(three and len({(round(q["cx"]), round(q["cn"])) for q in three[2]}) == 3 and all(math.hypot(q["cx"] - r["cx"], q["cn"] - r["cn"]) >= q["half"] + r["half"] for i, q in enumerate(three[2]) for r in three[2][:i]), "PRJ-02 세 동은 저마다 다른 자리에 겹치지 않게 선다")
    js(pg, f'.hand .card[data-id="{three[0]}"]'); pg.wait_for_selector(".mk.tag.top"); pg.wait_for_timeout(500)
    q = three[2][0]; pg.evaluate("([x, n]) => __sim.map.flyTo(x, n, 500, 0)", [q["cx"], q["cn"]]); pg.wait_for_timeout(2500)
    pg.mouse.click(*pg.evaluate("([x, n]) => __sim.map.screenOf(x, n)", [q["cx"], q["cn"]])); pg.wait_for_selector('.vp [data-k="add"]'); g = S(pg, "ghost")
    need(g["parcelId"] == three[1]["parcelId"], "SCN-04 누른 데서 가장 가까운 빈자리가 골라진다"); need(pg.locator('.vp [data-o="count"]').count() == 3, "PRJ-02 몇 채 지을지는 들어가는 만큼만 고를 수 있다")
    js(pg, '.vp [data-o="count"][data-v="3"]'); pg.wait_for_timeout(400); need(S(pg, "ghost.count") == 3 and S(pg, "ghost.parcelId") == three[1]["parcelId"] and not pg.locator('.vp [data-k="add"]').is_disabled(), "PRJ-02 세 동을 고르면 그대로 지을 수 있다"); pg.screenshot(path=f"{OUT}/spot.png")
    pg.keyboard.press("Escape"); pg.keyboard.press("Escape"); pg.wait_for_timeout(300); bad, n = [], 0
    # 카드 70장을 모두 들여다본다: 말이 안 되는 선택지·자리가 하나라도 있으면 실패(DCK-11)
    odd = pg.evaluate("""() => { const S = __sim, st = S.state, out = []; for (const c of S.data.cards) { if (c.kind !== "build") continue; let n = 0;
      for (const b of S.map.blocks) for (const p of b.parcels) { const L = S.E.seatsOf(p, c); if (!L.length) continue; n++;
        if (p.land === "공" && !c.park) out.push(c.id + " 공원 땅"); if (c.site === "road" && L.some((q) => q[4] > 8)) out.push(c.id + " 길에서 멀다");
        if (!c.max && S.E.preview({ ...st, deck: [c.id], occ: {} }, { type: "build", cardId: c.id, blockId: b.id, parcelId: p.id, count: 2 }).ok) out.push(c.id + " 둘씩 지어진다"); if (out.length > 9) return out; }
      if (!n) out.push(c.id + " 지을 곳이 없다"); } return out; }"""); need(not odd, f"DCK-11 카드마다 말이 되는 곳에 말이 되는 만큼만 {odd}")
    # 추천 표시는 어디를 보고 있든 화면 안에 있어야 한다: 땅이 뒤쪽에 있거나 옆 끝에 걸려도(그 두 자리에서 사라지던 적이 있다). 매번 새로 집어 표시가 처음 뜨는 순간을 본다
    lost = pg.evaluate("""async (c) => { const S = __sim, m = S.map, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], card = document.querySelector(`.hand .card[data-id="${c}"]`), esc = () => dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      card.click(); await wait(300); const [x, n] = S.bestBlock().centroid; esc(); let behind = 0, side = 0;
      const see = async (name) => { await wait(400); card.click(); await wait(600); const e = document.querySelector(".mk.tag.top"), r = e?.getBoundingClientRect(); if (!r?.width || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) out.push(name); esc(); };
      for (const [dx, dn] of [[0, 300], [0, 1000], [0, 1500], [600, 900], [-600, 900]]) { m.flyTo(x + dx, n + dn, 500, 0); await wait(100); if (!m.screenOf(x, n, 24)) behind++; await see(`뒤 ${dx},${dn}`); }
      m.flyTo(x, n, 1600, 0); await wait(100); const w = innerWidth, t = m.controls.target, p = m.camera.position;       // 옆 끝 15px 에 걸리게 카메라를 옆으로 민다
      const R = [Math.cos(Math.atan2(p.x - t.x, p.z - t.z)), -Math.sin(Math.atan2(p.x - t.x, p.z - t.z))];
      for (const want of [15, w - 15]) { for (let i = 0; i < 12; i++) { const q = m.screenOf(x, n, 24), d = (q[0] - want) * p.distanceTo(t) / 1400; t.x += R[0] * d; p.x += R[0] * d; t.z += R[1] * d; p.z += R[1] * d; await wait(60); } const q = m.screenOf(x, n, 24); if (Math.abs(q[0] - want) < 14) side++; await see(`옆 끝 ${want}`); }
      return { out, behind, side }; }""", three[0])
    need(not lost["out"] and lost["behind"] > 0 and lost["side"] == 2, f"SCN-13 추천 표시는 땅이 뒤쪽·옆 끝에 있어도 사라지지 않는다 {lost}")
    for c in S(pg, "state.deck"):
        if S(pg, f"E.ctxOf(__sim.state).cardMap.get('{c}').kind") not in ("build", "landmark") or n >= 6: continue
        js(pg, f'.hand .card[data-id="{c}"]'); pg.wait_for_timeout(700)
        if pg.locator(".mk.tag.top").count():
            n += 1; pg.eval_on_selector(".mk.tag.top", "e => e.click()"); pg.wait_for_timeout(1500)
            if not pg.locator('.vp:not(.hidden) [data-k="add"]').count(): pg.eval_on_selector(".mk.tag.top", "e => e.click()"); pg.wait_for_timeout(600)      # 화면 밖이면 첫 번째는 그리로 날아간다
            if not pg.locator('.vp:not(.hidden) [data-k="add"]').count() or pg.locator('.vp:not(.hidden) [data-k="add"]').is_disabled(): bad.append(c)
        many = S(pg, f"data.cardMap.get('{c}').max"); chip = pg.locator('.vp:not(.hidden) [data-o="count"]').count(); need(chip == 0 if not many else chip in (0, 2, 3), f"DCK-11 {c}: 몇 채 고르기 {chip}칸")
        pg.keyboard.press("Escape"); pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
    need(n >= 3 and not bad, f"SCN-13 「추천」을 누르면 그대로 지을 수 있다({n}장, 안 되는 것 {bad})")
    b.close()

def late1(p):
    print("SCN-08 연말 결산"); b, pg = resume(p, "y1"); js(pg, '[data-m="1"]')
    pg.wait_for_selector(".pbwrap", timeout=20000); pg.wait_for_function("getComputedStyle(document.querySelector('.pbhint')).display !== 'none' && !document.querySelector('.pbhint').classList.contains('hidden')"); [pg.keyboard.press("ArrowLeft") for _ in range(6)]; pg.wait_for_timeout(700); pg.screenshot(path=f"{OUT}/23_pinball.png"); pg.evaluate("(() => { const P = CanvasRenderingContext2D.prototype, f = P.stroke; window.__tail = 0; P.stroke = function (...a) { if (this.strokeStyle === '#ffd98a') __tail++; return f.apply(this, a); }; })()"); pg.keyboard.press("Space")
    try: pg.wait_for_function("window.__tail > 3", timeout=15000)
    except Exception: pass
    need(pg.evaluate("__tail") > 3, f"SCN-08 떨어지는 공에 꼬리가 붙는다 ({pg.evaluate('__tail')})")
    want, none = pg.evaluate("""(async () => { const E = await import('/game/engine/index.js'), s = structuredClone(__sim.state), c = E.ctxOf(s), f = (d) => E.pinball(s, c, s.pinball, d).score; document.querySelector('.pbskip').click(); let a = 0.5; for (let i = 0; i < 6; i++) a -= 0.05; return [f([a]), f([])]; })()"""); pg.wait_for_selector(".pbwrap", state="detached")
    kept = pg.evaluate("(() => { const m = __sim.state.yearScores.at(-1).mini.at(-1); return m?.score ?? m; })()"); need(abs(want - kept) <= 1 and want != none, f"MGM-08 떨어지는 중에 건너뛰어도 그 공은 고른 자리대로 센다({want} = {kept}, 안 고른 셈 {none})")
    pg.wait_for_selector('.yearwin [data-k="go"]:not(.hidden)', timeout=30000); pg.wait_for_timeout(200); pg.screenshot(path=f"{OUT}/12_year.png"); cut = pg.evaluate("[...document.querySelectorAll('.yearwin .card .nm, .yearwin .card .meta')].filter((e) => { const r = document.createRange(), c = e.closest('.card').getBoundingClientRect(); r.selectNodeContents(e); const t = r.getBoundingClientRect(); return t.width && (t.left < c.left - 1 || t.right > c.right + 1 || e.scrollWidth > e.clientWidth + 1); }).map((e) => e.textContent)"); need(not cut, f"SCN-08 결산의 카드 글자가 카드 밖으로 넘치지 않는다 {cut}")
    ys = S(pg, "state.yearScores.at(-1)"); need(f"{round(ys['score']):,}" == pg.inner_text(".yearwin .bigscore"), "SCR-08 화면의 연점수 = 엔진 연점수")
    need(pg.locator(".yearwin .mbig").count() == len(ys["mults"]) + (ys["weight"] != 1), "SCR-04 연차 배수가 하나씩 켜진다"); need(pg.locator(".yearwin .cond .tile").count() == 2, "EVT-03 내년 여건 예고")
    js(pg, '.yearwin [data-k="ups"] .card'); js(pg, '.yearwin [data-k="replan"]'); pg.wait_for_timeout(300); need(pg.locator('.plan input[type=range]').count() == 9, "PLN-07 재정비 화면"); js(pg, '[data-win]:last-of-type [data-k="back"]')
    if pg.locator('.yearwin [data-k="offer"] .card').count():
        js(pg, '.yearwin [data-k="offer"] .card'); js(pg, '.yearwin [data-k="go"]'); pg.wait_for_timeout(400); need(vis(pg, ".yearwin .win") and "바꿀 카드" in pg.inner_text(".toast"), "SCR-08 바꿀 카드를 안 고르면 새 카드가 말없이 사라지지 않고 알려 준다"); js(pg, '.yearwin [data-k="offer"] .card')
    js(pg, '.yearwin [data-k="go"]'); pg.wait_for_selector(".hud"); need(S(pg, "state.phase") == "run" and S(pg, "state.month") == 12, "SCR-08 다음 해로 이어진다"); b.close()
    print("AGG 집적"); b, pg = resume(p, "agg"); js(pg, '[data-m="1"]'); pg.wait_for_selector(".banner", timeout=20000); pg.screenshot(path=f"{OUT}/13_agg.png"); need(True, "AGG-02 집적 선언 연출")
    pg.wait_for_function("document.querySelector('[data-win], .pbwrap') || !document.querySelector('.banner')", timeout=20000); need(len(S(pg, "state.aggs")) > 0, "AGG-01 집적이 상태에 남는다"); b.close()
    old = Path(f"{OUT}/saves/y1.json"); d = json.loads(old.read_text()); d["state"]["ctx"] = "옛 규칙"; d["state"]["cash"] += 1; Path(f"{OUT}/saves/old.json").write_text(json.dumps(d))   # 규칙이 바뀌기 전에 저장한 판 흉내
    b, pg = resume(p, "old"); need(S(pg, "state.month") == d["state"]["month"] and S(pg, "state.cash") == d["state"]["cash"], "RUN-12 규칙이 바뀌어도 하던 판을 그대로 잇는다"); b.close()

def late2(p):
    print("EVT-07 돌발"); b, pg = resume(p, "shock_leave"); m0 = S(pg, "state.month")
    if S(pg, "state.pinball"):         # 저장판이 분기 핀볼 앞이면 — 핀볼이 뜨기 전 틈에 진행을 눌러도 넘어가지 않아야 한다
        js(pg, '[data-m="1"]'); need(S(pg, "state.month") == m0, "SCN-05 보여 줄 것이 남아 있으면 진행하지 않는다(창이 겹치지 않게)"); pinball(pg)
    js(pg, '[data-m="1"]')
    pg.wait_for_selector(".choices", timeout=30000); pg.wait_for_timeout(400); pg.screenshot(path=f"{OUT}/14_shock.png"); need(not vis(pg, ".pbwrap"), "SCN-08 돌발 창과 핀볼이 겹치지 않는다"); need(pg.locator(".choices .opt").count() == 3, "EVT-07 기업 철수에 대응 셋")
    js(pg, '.choices [data-c="C"]'); pg.wait_for_timeout(500); need(S(pg, "state.events.pendingShock") is None, "EVT-07 대응하면 풀린다"); b.close()
    print("REC 유치"); b, pg = resume(p, "recruit_open"); js(pg, '.lensb[data-l="recruit"]'); pg.wait_for_timeout(300); need(vis(pg, ".cand.open"), "REC-01 유치 후보 목록")
    js(pg, ".cand.open"); pg.wait_for_timeout(300); p0 = pg.inner_text(".pbar b"); c0 = pg.inner_text('[data-k="taxcost"]'); js(pg, '[data-win] [data-y="0"]'); pg.wait_for_timeout(150); p1 = pg.inner_text(".pbar b")
    need(int(p1[:-1]) <= int(p0[:-1]), f"REC-03 감면을 줄이면 성사 가능성이 내려간다 {p0}→{p1}"); pg.screenshot(path=f"{OUT}/15_nego.png"); c1 = pg.inner_text('[data-k="taxcost"]'); need("−" in c0 and "−" not in c1, f"REC-04 감면으로 나가는 돈은 고른 햇수대로 {c0} → {c1}")
    js(pg, '[data-win] [data-k="ok"]'); pg.wait_for_timeout(300); need(any(c["st"] == "talk" for c in S(pg, "state.recruits")), "REC-02 제안하면 다음 달에 답이 온다"); b.close()

def deal(p):                          # 몇십 달 뒤에나 나오는 창 셋: 계약 만료 · 쓰임 바꾸기 · 재정비
    PH = dict(has_touch=True, is_mobile=True); print("REC-06 계약 만료"); b, pg = resume(p, "contract_due", 390, 780, **PH); js(pg, '[data-k="adv"]')
    due = "[...document.querySelectorAll('[data-win] .ribbon')].some((e) => e.textContent.includes('계약 만료'))"
    for _ in range(60):
        if pg.evaluate(due): break
        pg.evaluate("(document.querySelector('.pbskip') || document.querySelector('[data-win] [data-k=ok], [data-win] [data-c=C], [data-win] [data-k=no]'))?.click()"); pg.wait_for_timeout(400)
    need(pg.evaluate(due), "REC-06 계약이 끝나는 달에 연장할지 묻는다"); k = pg.evaluate("__sim.state.contracts.find((x) => x.st === 'due').id"); pg.screenshot(path=f"{OUT}/26_renew.png")
    ps = []
    for y in range(1, 6): js(pg, f'[data-win] [data-y="{y}"]'); ps.append(int(pg.inner_text("[data-win] .pbar b")[:-1]))
    need(ps == sorted(ps) and ps[0] < ps[-1], f"REC-06 오래 지원할수록 이을 가능성이 오른다 {ps}"); js(pg, '[data-win] [data-k="ok"]'); pg.wait_for_timeout(500)
    c = pg.evaluate("(id) => { const s = __sim.state, k = s.contracts.find((x) => x.id === id); return [k.st, k.until - s.month, k.renewals]; }", k); need(c[2] == 1 and (c[0] == "over" or c[:2] == ["live", 60]), f"REC-06 답한 대로 다섯 해 잇거나 끝난다 {c}"); b.close()
    print("EVT-07 쓰임 바꾸기 · PLN-07 재정비"); b, pg = resume(p, "shock_leave", 390, 780, **PH)
    if S(pg, "state.pinball"): pinball(pg)
    js(pg, '[data-k="adv"]'); pg.wait_for_selector(".choices", timeout=30000); js(pg, '.choices [data-c="B"]'); pg.wait_for_timeout(500); pg.screenshot(path=f"{OUT}/27_convert.png")
    cut = pg.evaluate("[...document.querySelectorAll('.secpick button')].filter((e) => { const r = e.getBoundingClientRect(); return !e.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 4)); }).map((e) => e.textContent)"); need(not cut, f"EVT-07 바꿀 부문이 다 보인다(휴대폰) {cut}")
    js(pg, ".secpick [data-s]"); pg.wait_for_timeout(400); need(S(pg, "state.events.pendingShock") is None, "EVT-07 부문을 고르면 대응이 끝난다"); js(pg, '[data-win] [data-k="ok"]'); pg.wait_for_selector(".plan input[type=range]"); js(pg, '[data-win] [data-k="go"]'); pg.wait_for_timeout(500)
    need(not vis(pg, "[data-win]") and S(pg, "state.phase") == "run", "PLN-07 돌발 뒤 계획을 고치고 판으로 돌아온다"); b.close()

def match(p):                         # 화면에 적힌 것과 실제가 같은가 — 표시·값·단추(2026-12-29 사용자 "앞뒤가 안 맞는 것들 싹 다 바꿔")
    print("SCN-07 철거 표시"); b, pg = resume(p, "y1"); pg.wait_for_timeout(600)
    bid = pg.evaluate("Object.keys(__sim.state.buildings)[0]"); m0 = pg.locator(".mk .wk").count()
    pg.evaluate("(id) => { const S = __sim, x = S.state.buildings[id]; S.openBlock(x.blockId); }", bid); pg.wait_for_selector(".vp [data-d]"); js(pg, f'.vp [data-d="{bid}"]'); pg.wait_for_timeout(300)
    need("철거" in pg.inner_text(".slist") and len(pg.inner_text(".slist").strip()) > 3, f"SCN-03 이번 계획에 무엇을 철거하는지 적힌다 「{pg.inner_text('.slist').strip()}」")
    js(pg, '[data-k="commit"]'); pg.wait_for_timeout(700); d = "__sim.state.projects.find((x) => x.kind === 'demolish')"
    need(pg.locator(".mk .wk").count() == m0 + 1, "SCN-07 철거하는 건물 위에 남은 달이 뜬다"); left = lambda: pg.evaluate(f"(() => {{ const d = {d}; return d.months - d.elapsed; }})()")
    need(left() in [int(x) for x in pg.evaluate("[...document.querySelectorAll('.mk .wk b')].map((e) => e.textContent)")], f"SCN-07 그 숫자가 실제 남은 달과 같다({left()})"); pg.screenshot(path=f"{OUT}/28_demolish.png")
    pg.evaluate("[...document.querySelectorAll('.mk.info')].at(0).click()"); pg.wait_for_timeout(400); need(vis(pg, ".vp") and "개월 남음" in pg.inner_text(".vp"), "SCN-07 표시를 누르면 그 자리의 공사·철거가 얼마나 남았는지 열린다"); js(pg, '.vp [data-k="x"]')
    print("DCK-04 카드 값"); bad = pg.evaluate("""() => { const S = __sim, st = S.state, E = S.E, ctx = E.ctxOf(st), out = []; let n = 0;
      for (const e of document.querySelectorAll('.hand .card')) { const c = S.data.cardMap.get(e.dataset.id); if (c.kind !== 'build') continue; const shown = e.querySelector('.cost b').textContent;
        for (const id of S.placeable(c.id)) { const b = ctx.blockMap.get(id), p = b.parcels.find((q) => q.road && E.parcelState(st, ctx, q.id) === 'empty' && E.roomFor(S.data.coef, q, c) > 0); if (!p) continue;
          const v = E.preview(st, { type: 'build', cardId: c.id, blockId: id, parcelId: p.id, count: 1, ...(c.forms ? { form: c.forms[0].id } : {}) }); if (v.cost == null || v.entry) continue; n++; if (Math.round(v.cost).toLocaleString('ko-KR') !== shown) out.push([c.name, shown, v.cost]); break; } }
      return [n, out]; }"""); need(bad[0] > 3 and not bad[1], f"DCK-04 손패에 적힌 값 = 놓았을 때 값({bad[0]}장) {bad[1]}")
    print("SCN-03 알림"); again = "document.querySelector('.lensb[data-l=\"money\"]').click(), document.querySelector('.lensb[data-l=\"money\"]').click()"
    pg.evaluate("() => { const e = __sim.state.events, m = __sim.state.month; e.rate = { delta: 0.01, until: m + 2 }; e.fundCut = { until: m + 3 }; e.rival = { sector: 'shop', until: m + 4 }; e.mods.material = 1.1; }"); js(pg, '.morefeed') if vis(pg, ".morefeed") else None; pg.evaluate("() => { " + again + " }"); pg.wait_for_timeout(300)
    if vis(pg, ".morefeed") and "+" in pg.inner_text(".morefeed"): js(pg, ".morefeed")
    t = pg.inner_text(".feed"); need("경쟁 중" in t and "국비 삭감" in t and "자재비" in t, "RPT-05 바깥 사정은 끝날 때까지 알림에 남는다")
    need(pg.evaluate("[...document.querySelectorAll('.bubble.flat')].every((e) => e.tagName === 'DIV') && [...document.querySelectorAll('button.bubble')].every((e) => e.onclick)"), "SCN-03 눌러도 아무 일 없는 알림은 단추로 만들지 않는다")
    n = pg.locator("button.bubble").count(); dead = []
    for i in range(n):
        if i >= pg.locator("button.bubble").count(): break
        name = pg.locator("button.bubble").nth(i).inner_text(); was = pg.evaluate("[__sim.lens, document.querySelectorAll('.hand .glow').length, document.querySelectorAll('[data-win]').length, !!document.querySelector('.vp:not(.hidden)')].join()"); pg.evaluate("(i) => document.querySelectorAll('button.bubble')[i].click()", i); pg.wait_for_timeout(300)
        if pg.evaluate("[__sim.lens, document.querySelectorAll('.hand .glow').length, document.querySelectorAll('[data-win]').length, !!document.querySelector('.vp:not(.hidden)')].join()") == was: dead.append(name)
        if S(pg, "lens"): js(pg, f'.lensb[data-l="{S(pg, "lens")}"]')
        if vis(pg, "[data-win]"): break
        pg.wait_for_timeout(100)
    need(not dead, f"SCN-03 알림 단추를 누르면 무언가 바뀐다({n}개) {dead}")
    js(pg, ".ymult"); pg.wait_for_selector(".ymwin .win"); need(pg.inner_text(".ymult b") in pg.inner_text(".ymwin .ribbon"), "SCR-07 올해 배수가 단추와 창에서 같은 숫자다"); b.close()

def renewed(p):
    print("RUN-10 연임"); b, pg = resume(p, "free_last"); d0 = pg.inner_text(".res.date"); FWD = """() => { const v = (e) => e.getBoundingClientRect().width > 1 && !e.disabled, q = (s) => [...document.querySelectorAll(s)].filter(v).at(-1);
      (q('.pbskip') || q('[data-win] [data-k=ok]') || q('[data-win] [data-k=go]') || q('[data-win] .card, [data-win] .opt') || q('[data-k=adv]'))?.click(); }"""
    for _ in range(120):
        if pg.query_selector(".endwin"): break
        pg.evaluate(FWD); pg.wait_for_timeout(400)
    pg.wait_for_selector('.endwin [data-k="renew"]'); js(pg, '.endwin [data-k="renew"]')
    for _ in range(60):
        if S(pg, "state.phase") == "run" and vis(pg, ".hud .res.date"): break
        js(pg, '[data-k="auto"]') if vis(pg, '.deckwin [data-k="auto"]') else pg.evaluate(FWD); pg.wait_for_timeout(500)
    t = pg.inner_text(".res.date"); need("2035년" in t and "2임기" in t, f"RUN-10 연임하면 날짜가 이어지고 몇 임기인지 보인다 ({d0.split()[1:3]} → {t.split()})"); n = S(pg, "mine"); need(n > 0, "RUN-10 지은 도시가 그대로 남는다")
    pg.reload(); ready(pg); pg.wait_for_selector('[data-k="resume"]'); js(pg, '[data-k="resume"]'); pg.wait_for_selector(".hud"); pg.wait_for_timeout(500); need("2임기" in pg.inner_text(".res.date") and S(pg, "mine") == n, "RUN-12 연임한 판도 껐다 켜서 이어한다"); b.close()

def tablet(p):
    print("SCN-09 태블릿 · 작은 모니터")
    for w, hh in ((1024, 768), (1180, 820), (820, 1180), (1280, 720)):
        b, pt = resume(p, "agg", w, hh, help=True); pt.wait_for_timeout(700)
        for _ in range(4): js(pt, '.coach [data-c="next"]') if vis(pt, ".coach") else None; pt.wait_for_timeout(400)      # 한 번 안내를 닫고 「지금 할 일」이 보일 때 잰다
        pt.wait_for_selector(".guide .gbtn", timeout=20000); pt.wait_for_timeout(500); hid = pt.evaluate("[...document.querySelectorAll('.lensb, .rbtn, .adv, .guide .gbtn, .bubble')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && [[.5, .5], [.5, .15], [.5, .85]].some(([x, y]) => !e.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y))); }).map((e) => e.title || e.textContent)")
        pt.screenshot(path=f"{OUT}/25_{w}.png"); need(not hid, f"SCN-09 {w}×{hh} 에서 단추가 서로 덮지 않는다 {hid}"); b.close()

def rough(p):
    print("SCN-11 그래픽 장치를 돌려받음"); b, pg = page(p, 390, 780, "#task=t1&seed=5"); pg.evaluate("__sim.map.setQuality(0)"); pg.wait_for_function("!__sim.map.tiles.all.some((T) => T.gLoading || T.data === 1)"); pg.wait_for_timeout(3000)
    land = """(() => { const m = __sim.map, r = m.renderer; r.render(m.scene, m.camera); const g = r.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, a = new Uint8Array(w * h * 4); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, a); const s = [0, 0, 0]; for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) s[k] += a[i + k]; return s.map((v) => Math.round(v / w / h)); })()"""; pg.evaluate("void (__sim.map.controls.autoRotate = false)"); pg.wait_for_timeout(600); c0 = pg.evaluate(land)      # 시작 창 뒤에서 도는 카메라를 세우고 잰다
    n = pg.evaluate("""(async () => { const r = __sim.map.renderer, x = r.getContext().getExtension('WEBGL_lose_context'), wait = (ms) => new Promise((f) => setTimeout(f, ms)); x.loseContext(); await wait(800);
      const f = r.render; let n = 0; r.render = function (...a) { n++; return f.apply(this, a); }; x.restoreContext(); await wait(2500); r.render = f; return n; })()"""); need(n > 0, f"SCN-11 다른 앱에 갔다 와도 지도가 빈 채로 남지 않는다 (다시 그림 {n})"); c1 = pg.evaluate(land); need(max(abs(x - y) for x, y in zip(c0, c1)) <= 3 and max(c0) > 60, f"SCN-11 돌려받은 뒤에도 바닥 그림이 그대로다 {c0} → {c1}"); b.close()
    b, pg = page(p, 390, 780, "#speed"); pg.wait_for_selector(".speedwin .bigscore", timeout=60000); pg.wait_for_timeout(500); pg.screenshot(path=f"{OUT}/22_speed.png"); need(int(pg.inner_text(".speedwin .bigscore")) > 0 and "화질" in pg.inner_text(".speedwin"), f"SCN-11 #speed 로 열면 저절로 재서 보여 준다 ({pg.inner_text('.speedwin .bigscore')}장)")
    js(pg, '.speedwin [data-k="go"]'); pg.wait_for_selector('[data-k="start"], .title'); need(not vis(pg, ".speedwin .win"), "SCN-11 재고 나면 바로 게임으로"); b.close()
    b, pg = page(p, 390, 780); bad = pg.evaluate("""async () => { const u = document.querySelector('link[rel=manifest]').href, m = await (await fetch(u)).json(), bad = []; const see = async (src, want) => { const i = new Image(); i.src = src; try { await i.decode(); } catch { bad.push(src); return; } if (want && `${i.naturalWidth}x${i.naturalHeight}` !== want) bad.push(src + ' ' + i.naturalWidth); };
      for (const x of m.icons) await see(new URL(x.src, u), x.sizes); for (const e of document.querySelectorAll('link[rel=icon],link[rel=apple-touch-icon]')) await see(e.href); await see('/game/app/og.jpg', '1200x630'); if (!m.icons.some((x) => x.purpose === 'maskable') || m.start_url !== '/sim') bad.push('앱 정보'); return bad; }"""); need(not bad, f"SCN-01 홈 화면 아이콘과 공유 그림이 제 크기로 있다 {bad}"); b.close()
    print("SCN-11 못 여는 까닭을 알려 준다")
    def broken(args, route=None):
        b = p.chromium.launch(args=args); pg = b.new_page(viewport={"width": 390, "height": 780}); pg.set_default_timeout(60000)
        if route: pg.route(*route)
        pg.goto(URL); return b, pg
    gl = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]; stop = lambda r: r.abort()
    for what, args, route, word in (("3D 를 못 그리는 브라우저", ["--disable-gpu", "--disable-software-rasterizer", "--disable-3d-apis"], None, "3D"), ("자료를 못 받음", gl, ("**/blocks.json", stop), "끊겼"), ("코드를 못 받음", gl, ("**/game/ui/app.js", stop), "끊겼")):
        b, pg = broken(args, route); pg.wait_for_selector("#boot.bad"); need(word in pg.inner_text("#boot") and vis(pg, "#boot button"), f"SCN-11 {what} → 까닭과 「다시 시도」"); b.close()
    n = [0]
    def twice(r): n[0] += 1; r.abort() if n[0] <= 2 else r.continue_()
    b, pg = broken(gl, ("**/blocks.json", twice)); ready(pg); need(not pg.query_selector("#boot"), "SCN-11 잠깐 끊긴 것은 스스로 다시 받는다"); b.close()
    b, pg = broken(gl, ("**/outer.json", stop)); ready(pg); need(not pg.query_selector("#boot"), "SCN-11 먼 배경을 못 받아도 판은 열린다"); b.close()

def to_end(pg):                       # 마지막 달 저장판에서 최종 결산이 뜰 때까지 누른다
    for _ in range(120):
        if pg.query_selector(".endwin"): break
        pg.evaluate("""() => { const v = (e) => e.getBoundingClientRect().width > 1 && !e.disabled, q = (s) => [...document.querySelectorAll(s)].filter(v).at(-1);
          (q('.pbskip') || q('[data-win] [data-k=ok]') || q('[data-win] [data-k=go]') || q('[data-win] .card, [data-win] .opt') || q('[data-k=adv]'))?.click(); }"""); pg.wait_for_timeout(500)

def ending(p):
    print("SCR-07 올해 배수"); b, pg = resume(p, "agg", 390, 780, has_touch=True, is_mobile=True); x = "__sim.E.report(__sim.state).expected"
    need(float(pg.inner_text(".ymult b")[1:]) == pg.evaluate(x + '.yearMult') and pg.locator(".ymult i.ok").count() == pg.evaluate(f"Object.keys({x}.year).length"), f"SCR-07 올해 배수가 엔진 값과 같다 {pg.inner_text('.ymult b')}"); n = pg.locator(".ymult i.ok").count()
    pg.tap(".ymult"); pg.wait_for_selector(".ymwin .win"); need(pg.locator(".ymrows > div").count() == 3 and "아직" in pg.inner_text(".ymrows"), "SCN-03 누르면 조건 셋의 상태와 채우는 법"); js(pg, '.ymwin [data-k="ok"]')
    js(pg, '[data-k="adv"]'); pg.wait_for_function("() => __sim.state.year.aggDeclared"); pg.wait_for_function("(n) => document.querySelectorAll('.ymult i.ok').length === n + 1", arg=n); need(True, "SCR-07 집적을 선언하면 바로 켜진다"); b.close()
    print("SCN-08 끝 화면"); b, pg = resume(p, "last", 390, 780, has_touch=True, is_mobile=True)
    pg.evaluate("""() => { window.__covered = []; new MutationObserver((L) => { for (const m of L) for (const n of m.addedNodes) if (n.matches?.('[data-win], .pbwrap')) window.__covered.push(!!document.querySelector('.toast')); }).observe(document.getElementById('ui'), { childList: true }); }""")
    to_end(pg)
    c = pg.evaluate("__covered"); need(len(c) > 0 and not any(c), f"SCN-08 창이 열릴 때 지난 달 알림이 덮고 있지 않다 {c}")
    pg.wait_for_selector(".endwin .opened", timeout=60000); pg.wait_for_timeout(1500); pg.screenshot(path=f"{OUT}/21_end_phone.png")
    hit = pg.evaluate("""() => { const r = (e) => e.getBoundingClientRect(), s = r(document.querySelector('.endwin .stamp')); return [...document.querySelectorAll('.endwin .years div, .endwin .mbig, .endwin .bigscore, .endwin .medals div')].filter((e) => { const x = r(e); return x.left < s.right && x.right > s.left && x.top < s.bottom && x.bottom > s.top; }).map((e) => e.textContent); }""")
    need(not hit, f"SCN-08 등급 도장이 점수·메달을 가리지 않는다 {hit}"); need(pg.evaluate("(() => { const t = (s) => new Set([...document.querySelectorAll(s)].map((e) => Math.round(e.getBoundingClientRect().top))).size; return t('.endwin .years > div') === 1 && t('.endwin .mbig') === 1; })()"), "SCN-09 연차 점수와 배수가 한 줄에 든다")
    pg.evaluate("async () => { const w = document.querySelector('.endwin .wbody'); let a = -1, n = 0; for (let i = 0; i < 60 && n < 5; i++) { n = w.scrollTop === a ? n + 1 : 0; a = w.scrollTop; await new Promise((r) => setTimeout(r, 120)); } }")   # 부드럽게 내려가는 중에 재지 않는다
    need(pg.evaluate("(() => { const o = document.querySelector('.endwin .opened').getBoundingClientRect(), f = document.querySelector('.endwin .foot').getBoundingClientRect(); return o.bottom <= f.top + 2; })()"), "SCN-08 새 카드·새 과제가 단추 뒤로 숨지 않는다"); b.close()
    LAST = "(() => { const e = window.__end = document.querySelector('.endwin'); e.querySelector('%s').%s; return performance.now(); })()"        # 연출이 도는 중에 누른다
    b, pg = resume(p, "last", 390, 780, has_touch=True, is_mobile=True); to_end(pg); early = vis(pg, ".endwin .opened"); t0 = pg.evaluate(LAST % (".bigscore", "dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))")); pg.wait_for_selector(".endwin .opened", state="attached"); ms = pg.evaluate("performance.now()") - t0
    need(not early and ms < 3000, f"SCN-08 결산 연출 중에 빈 곳을 누르면 바로 결과가 나온다 ({ms / 1000:.1f}초)"); b.close()
    b, pg = resume(p, "last", 390, 780, has_touch=True, is_mobile=True); to_end(pg); early = vis(pg, ".endwin .opened"); pg.evaluate(LAST % ("[data-k=retry]", "click()")); pg.wait_for_timeout(6000)
    need(not early and not pg.evaluate("__end.isConnected || !!__end.querySelector('.opened')") and pg.evaluate("getComputedStyle(document.getElementById('fx')).display") == "none", "SCN-08 떠나면 남은 결산 연출이 다음 화면에서 이어지지 않는다"); b.close()

def late3(p):
    print("MGM 주사위·퍼즐"); b, pg = resume(p, "has_dice"); n = len(S(pg, "state.year.mini")); pg.evaluate("document.querySelector('.chance.dice').parentNode.click()"); pg.wait_for_selector('[data-k="roll"]')
    js(pg, '[data-k="roll"]'); pg.wait_for_timeout(2500); pg.screenshot(path=f"{OUT}/16_dice.png")
    for _ in range(4):
        if not vis(pg, ".win.mini"): break
        js(pg, '.win.mini .foot button:last-child'); pg.wait_for_timeout(1500)
    need(len(S(pg, "state.year.mini")) == n + 1, "MGM-06 주사위 점수가 그 해 놀이 점수에 들어간다"); b.close()
    b, pg = resume(p, "has_puzzle"); n = len(S(pg, "state.year.mini")); sol = pg.evaluate("(() => { const s = window.__sim, st = s.state, c = st.chances.find((x) => x.kind === 'puzzle'); return s.E.puzzle(st, s.E.ctxOf(st), c, 1); })()")
    pg.evaluate("document.querySelector('.chance.puzzle').parentNode.click()"); pg.wait_for_selector(".levels"); need(pg.locator(".levels .opt:not(:disabled)").count() == 1, "RUN-15 퍼즐은 4×4 부터"); js(pg, '.levels [data-l="1"]'); pg.wait_for_selector(".pz")
    for i, v in enumerate(sol["grid"]):
        if i == 8: pg.screenshot(path=f"{OUT}/17_puzzle.png")
        if not v: js(pg, f'.pz [data-i="{i}"]'); pg.evaluate("v => [...document.querySelectorAll('.pad button')].find((b) => b.textContent === String(v)).click()", sol["sol"][i])
    pg.wait_for_selector(".pz", state="detached", timeout=15000); m = S(pg, "state.year.mini"); need(len(m) == n + 1 and m[-1]["score"] > 0, "MGM-07 다 채우면 점수로 끝난다"); b.close()

def coach(p):
    print("SCN-12 · 14 따라 하기와 지금 할 일"); b, pg = page(p, hash="#task=t1&seed=5", help=True)
    need(pg.locator(".how span").count() == 4, "SCN-12 첫 과제 부임 창에 하는 법 네 걸음")
    js(pg, '[data-win] [data-k="go"]'); pg.wait_for_selector(".coach"); pg.wait_for_timeout(700)
    head = lambda: pg.inner_text(".coach .ctext b >> nth=0") if vis(pg, ".coach") else ""
    def upto(t): pg.wait_for_function("t => document.querySelector('.coach .ctext b')?.textContent.startsWith(t)", arg=t, timeout=30000); pg.wait_for_timeout(900)
    def tap(): r = pg.locator(".cfocus").bounding_box(); pg.mouse.click(r["x"] + r["width"] / 2, r["y"] + r["height"] / 2)  # 강조한 자리를 사람처럼 좌표로 누른다
    need("시장님" in head() and vis(pg, '.coach [data-c="skip"]'), "SCN-12 처음 하는 사람에게 따라 하기가 뜨고 건너뛸 수 있다"); js(pg, '.coach [data-c="next"]')
    for n, t in enumerate(["①", "②", "③", "④", "⑤"]):
        upto(t); n in (1, 2) and pg.screenshot(path=f"{OUT}/18_coach{n + 1}.png"); tap()
    upto("이제"); need(S(pg, "state.month") == 1 and len(S(pg, "state.projects")) == 1, "SCN-12 강조한 곳만 차례로 누르면 첫 건물을 짓고 한 달이 지난다")
    need(vis(pg, ".guide"), "SCN-14 「지금 할 일」 줄이 보인다"); js(pg, '.coach [data-c="next"]'); pg.wait_for_timeout(300)
    same, last = 0, None
    for i in range(160):               # 그 뒤로는 「지금 할 일」 단추만 누른다 — 맴돌지 않고 판이 끝나야 한다
        idle(pg)
        if S(pg, "state.phase") != "run": break
        if vis(pg, '.coach [data-c="next"]'): js(pg, '.coach [data-c="next"]')
        elif vis(pg, ".guide"):
            k = [S(pg, x) for x in ("state.month", "staged.length", "state.projects.length")]; same = same + 1 if k == last else 0; last = k
            if same > 12: print('   맴돈다', pg.inner_text('.guide')); break
            js(pg, '.guide [data-g="do"]')
        pg.wait_for_timeout(120)
        if i == 12: pg.screenshot(path=f"{OUT}/19_guide.png")
    st = S(pg, "state"); print("   끝", st["month"], st["phase"], (st.get("ended") or {}).get("medals"), last)
    need(st["phase"] == "ended", "SCN-14 권하는 대로만 눌러도 판이 끝까지 간다"); need(bool((st.get("ended") or {}).get("medals", {}).get("bronze")), "SCN-14 권하는 대로만 눌러도 첫 과제 동메달"); b.close()

def tips(p):
    print("SCN-12 처음 볼 때 한 번"); b, pg = page(p, hash="#task=t3&seed=5", help=True); js(pg, '[data-win] [data-k="go"]')
    def tip(t): pg.wait_for_function("t => document.querySelector('.coach .ctext b')?.textContent.includes(t)", arg=t, timeout=30000); pg.wait_for_timeout(200); js(pg, '.coach [data-c="next"]'); pg.wait_for_function("t => !document.querySelector('.coach .ctext b')?.textContent.includes(t)", arg=t)
    tip("예산 100점"); need(True, "SCN-12 계획을 처음 볼 때 한 번 알려 준다"); js(pg, '[data-win] [data-k="go"]'); tip("쓸 카드 20장"); js(pg, '[data-k="auto"]'); js(pg, '[data-win] [data-k="go"]'); pg.wait_for_selector(".hud")
    tip("부문 살펴보기"); pg.wait_for_timeout(1200); need(not vis(pg, ".coach") and S(pg, "state.month") == 0, "SCN-12 들어가자마자는 하나만 알려 준다"); seen = []; place_one(pg, "daycare") or place_one(pg, "careCtr"); js(pg, '[data-k="commit"]'); pg.wait_for_timeout(900)
    for _ in range(6):                                                               # 달을 넘기며 뜨는 안내를 모은다
        js(pg, '[data-k="adv"]'); pg.wait_for_timeout(200); idle(pg); rest(pg); pg.wait_for_timeout(600); n = 0
        while vis(pg, ".coach") and n < 5: seen.append(pg.inner_text(".coach .ctext b >> nth=0")); n += 1; js(pg, '.coach [data-c="next"]'); rest(pg); pg.wait_for_timeout(600)
        if vis(pg, ".pbskip"): js(pg, ".pbskip"); pg.wait_for_selector(".pbwrap", state="detached"); rest(pg); pg.wait_for_timeout(1200); n = 0; seen = [x for x in seen if "핀볼" not in x]
        need(n <= 1, f"SCN-12 한 달에 안내는 많아야 하나 ({S(pg, 'state.month')}월째 {n})")
    need("모으면 터져요" in seen and "돈이 모자라면" not in seen, f"SCN-12 쓸 일이 생긴 것만 짚는다 {seen}"); need(vis(pg, ".guide"), "SCN-14 다른 과제에서도 「지금 할 일」")
    js(pg, '.corner [data-k="help"]'); pg.wait_for_timeout(200); need(pg.locator(".helpwin .gloss div").count() >= 6, "SCN-12 「?」를 누르면 하는 법"); js(pg, '.helpwin [data-k="back"]')
    js(pg, '.corner [data-k="set"]'); js(pg, '.setwin [data-ql="0"]'); need(S(pg, "map.quality.mode") == 0, "SCN-11 설정에서 화질을 고른다"); js(pg, '.setwin [data-k="help"]'); js(pg, '.setwin [data-k="back"]'); pg.wait_for_timeout(500)
    need(not vis(pg, ".guide") and not vis(pg, ".coach"), "SCN-14 도움말을 끄면 사라진다")
    js(pg, '.corner [data-k="set"]'); js(pg, '.setwin [data-k="replay"]'); js(pg, '.setwin [data-k="back"]'); pg.wait_for_selector(".coach", timeout=20000); need("부문" in pg.inner_text(".coach"), "SCN-12 「따라 하기 다시」를 누르면 처음부터 다시 알려 준다")
    n = pg.evaluate("(async () => { const r = __sim.map.renderer, f = r.render; let n = 0; r.render = function (...a) { n++; return f.apply(this, a); }; await new Promise((x) => setTimeout(x, 1500)); r.render = f; return n; })()"); print("   가만히 1.5초 동안 그린 장수", n)
    ms = pg.evaluate("""(async () => { const { createFx } = await import('/game/ui/fx.js'), raf = window.requestAnimationFrame, out = [];
      for (const hz of [120, 25]) {                                                   // 빠른 화면·느린 기기 흉내. 가짜 시계로 한 장씩 넘겨 이 컴퓨터 속도와 상관없이 센다
        let next = null, t = performance.now(); const t0 = t; window.requestAnimationFrame = (f) => { next = f; };
        const x = createFx(document.createElement('canvas'), { play() {} });
        x.P.push({ k: 'spark', x: 9, y: 9, vx: 0, vy: 0, c: '#fff', life: 60, max: 60, s: 2 });
        for (let i = 0; x.P.length && i < 1000; i++) next(t += 1000 / hz); out.push(Math.round(t - t0));
      } window.requestAnimationFrame = raf; return out; })()""")
    need(all(950 < v < 1100 for v in ms), f"SCN-11 연출은 화면 주사율이 달라도 같은 빠르기다(1초짜리가 {ms}ms)")
    pg.emulate_media(reduced_motion="reduce"); pg.evaluate("(() => { const m = __sim.map, t = m.controls.target; for (let i = 0; i < 20; i++) m.flyTo(t.x + 200, -t.z, 1500, 0); })()"); pg.wait_for_timeout(300)
    need(pg.evaluate("__sim.map.camera.position.toArray().every(Number.isFinite)"), "SCN-15 움직임을 줄인 기기에서도 카메라가 깨지지 않는다")
    b.close()

def mobile(p):
    print("SCN-09 휴대폰"); b, pm = page(p, 390, 760, "#task=t3&seed=5", has_touch=True, is_mobile=True)
    got = pm.evaluate("performance.getEntriesByType('resource').map((e) => e.name.split('/').pop())")
    need(not [x for x in got if x.startswith(("r_", "rl_"))], "SCN-11 끈 나무 자료는 받지 않는다")
    pm.wait_for_function("(() => { const T = __sim.map.tiles.all.filter((t) => t.data === 2); return T.length > 8 && T.every((t) => t.bg.group.scale.y === 1); })()"); need(True, "SCN-11 늦게 온 건물이 끝까지 솟는다")
    over = lambda sel: pm.evaluate("""(sel) => [...document.querySelectorAll(sel)].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 2 || r.left < -2 || r.bottom > innerHeight + 2); }).map(e => e.className)""", sel)
    need(not over(".win"), "SCN-09 부임 창이 화면 안"); js(pm, '[data-win] [data-k="go"]'); pm.wait_for_timeout(300); need(not over(".win, .prow"), "SCN-09 계획 창이 화면 안"); js(pm, '[data-win] [data-k="go"]'); pm.wait_for_timeout(300)
    js(pm, '[data-k="auto"]'); need(not over(".win"), "SCN-09 덱 창이 화면 안"); js(pm, '[data-win] [data-k="go"]'); pm.wait_for_selector(".hud"); pm.wait_for_timeout(1800); pm.screenshot(path=f"{OUT}/11_mobile.png")
    bad = over(".hud, .hand, .act, .lens, .feed"); need(not bad, f"SCN-09 휴대폰에서 화면 밖으로 나가는 것 없음 {bad}"); need(vis(pm, ".hand .card") and vis(pm, '[data-k="adv"]'), "SCN-09 손패와 진행 단추가 보인다")
    need(pm.evaluate("(() => { const h = document.querySelector('.hand'); return h.scrollWidth > h.clientWidth; })()"), "SCN-09 손패는 옆으로 밀어 본다"); need(place_one(pm, "rowhouse"), "SCN-09 휴대폰에서도 놓는다"); need(not over(".stagebox, .act"), "SCN-09 이번 계획 상자가 화면 안"); b.close()
    for w, hh in ((390, 780), (360, 640)):                                           # 정규 과제는 렌즈가 열셋 — 손패 뒤로 숨으면 「유치」를 못 누른다
        b, pm = resume(p, "recruit_open", w, hh, has_touch=True, is_mobile=True); pm.wait_for_timeout(600)
        hid = pm.evaluate("[...document.querySelectorAll('.lensb, .morefeed')].filter((e) => { const r = e.getBoundingClientRect(); return !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).map((e) => e.title || e.textContent)")
        need(not hid, f"SCN-09 {w}×{hh} 에서 렌즈를 다 누를 수 있다 {hid}"); pm.screenshot(path=f"{OUT}/20_phone{hh}.png"); b.close()
    for hh in (780, 640):
        b, pm = page(p, 390, hh, has_touch=True, is_mobile=True); pm.wait_for_selector(".tart .iso"); low, top = pm.evaluate("[Math.max(...[...document.querySelectorAll('.tmenu .gbtn')].map((e) => e.getBoundingClientRect().bottom)), Math.min(...[...document.querySelectorAll('.tart .iso')].map((e) => e.getBoundingClientRect().top))].map(Math.round)")
        need(0 < low <= top, f"SCN-02 휴대폰 첫 화면({hh})의 건물 그림이 단추와 겹치지 않는다 {low} ≤ {top}"); js(pm, '[data-k="set"]'); pm.wait_for_timeout(300); need(not vis(pm, ".setwin .keys") and vis(pm, ".setwin [data-ql]"), "SCN-09 손가락으로 쓰는 기기의 설정에 자판 안내가 없다"); b.close()
    b, pm = resume(p, "agg", 390, 780, has_touch=True, is_mobile=True); pm.wait_for_timeout(600); js(pm, '.lensb[data-l="money"]'); pm.wait_for_timeout(400)
    seen = pm.evaluate("[...document.querySelectorAll('.lenspanel .row b, .lenspanel button')].filter((e) => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !t || !(e.contains(t) || t.contains(e)); }).map((e) => e.textContent)"); need(not seen, f"SCN-04 휴대폰에서 돈 창의 숫자와 단추가 가려지지 않는다 {seen}"); js(pm, '.lensb[data-l="money"]')
    pm.evaluate("(() => { for (const e of document.querySelectorAll('.hand .card.k-build:not(.poor)')) { e.click(); if (__sim.bestBlock()) return; e.click(); } })()"); pm.evaluate("(() => { const m = __sim.map, b = __sim.bestBlock().centroid; m.flyTo(b[0] - 900, b[1], 900, 0); })()"); pm.wait_for_timeout(900)
    r = pm.evaluate("(() => { const e = document.querySelector('.tag.top.cut'), r = e?.getBoundingClientRect(); return r && [r.left, r.top, r.right, r.bottom].map(Math.round); })()"); need(r and r[0] >= 0 and r[2] <= 390, f"SCN-13 추천 땅이 화면 밖이면 가장자리에서 가리킨다 {r}")
    js(pm, ".tag.top"); pm.wait_for_function("!document.querySelector('.tag.top.cut')", timeout=20000); pm.wait_for_timeout(500); need(not vis(pm, ".vp"), "SCN-13 누르면 그리로 가기만 한다"); js(pm, ".tag.top"); pm.wait_for_timeout(400); need(vis(pm, ".vp"), "SCN-13 보이는 추천 표시를 누르면 그 땅이 골라진다"); b.close()
    b, pt = resume(p, "last", 820, 1180, has_touch=True, is_mobile=True); pt.wait_for_timeout(600)   # 세로 태블릿 — 카드 스무 장이 뭉쳐 이름을 못 읽던 곳
    cut = pt.evaluate("""(() => { const H = document.querySelector('.hand'), h = H.getBoundingClientRect(), act = document.querySelector('.act').getBoundingClientRect(), c = [...H.querySelectorAll('.card')].map((e) => e.getBoundingClientRect());
      return { n: c.length, wide: H.scrollWidth > H.clientWidth, lap: c.slice(1).filter((r, i) => r.left < c[i].right - 40).length, act: h.right > act.left }; })()""")
    need(cut["wide"] and not cut["lap"] and not cut["act"], f"SCN-09 태블릿 손패는 겹치지 않고 옆으로 민다 {cut}"); pt.screenshot(path=f"{OUT}/21_tablet.png")
    pt.evaluate("[...document.querySelectorAll('.rbtn')].at(-1).click()"); pt.wait_for_selector('[data-k="bench"]'); cam = "__sim.map.camera.position.toArray()"; was, same = None, 0
    while same < 3:                                                                  # 첫 화면에서 돌던 카메라가 스르르 멈춘 뒤에 적는다. 느린 기계는 0.7초에 한 장도 못 그릴 때가 있어 세 번 이어서 같아야 멈춘 것
        now = pt.evaluate(cam); same = same + 1 if now == was else 0; was = now; pt.wait_for_timeout(700)
    js(pt, '[data-k="bench"]'); pt.wait_for_function("/초당 [0-9]+장/.test(document.querySelector('[data-k=fps]').textContent)"); pt.wait_for_timeout(300)
    fps = pt.evaluate("document.querySelector('[data-k=fps]').textContent"); far = sum((x - y) ** 2 for x, y in zip(pt.evaluate(cam), was)) ** 0.5; need(far < 5, f"SCN-11 설정에서 속도를 재고 보던 자리로 돌아온다 ({fps} · {far:.1f}m)"); pt.screenshot(path=f"{OUT}/22_speed.png"); b.close()

def flat(p):
    print("SCN-09 눕힌 휴대폰"); W, H = 667, 375; b, pg = page(p, W, H, "#task=t1&seed=5", help=True, has_touch=True, is_mobile=True)
    out = lambda sel: pg.evaluate("""(sel) => [...document.querySelectorAll(sel)].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 2 || r.left < -2 || r.bottom > innerHeight + 2 || r.top < -2); }).map(e => e.className)""", sel)
    need(not out(".win"), "SCN-09 눕혀도 부임 창이 화면 안"); js(pg, '[data-win] [data-k="go"]'); pg.wait_for_selector(".coach"); pg.wait_for_timeout(700); js(pg, '.coach [data-c="next"]')
    for t in ["①", "②", "③", "④", "⑤"]:                                              # 상자가 눌러야 할 땅을 덮어 더 나아가지 못하던 곳
        try: pg.wait_for_function("t => document.querySelector('.coach .ctext b')?.textContent.startsWith(t)", arg=t, timeout=30000)
        except Exception: print("    멈춘 때", r, pg.evaluate("[document.querySelector('.coach')?.innerText, document.querySelector('.cfocus')?.style.cssText, document.querySelector('.toast')?.textContent, !!document.querySelector('.hand .pick'), __sim.busy, __sim.ghost, document.querySelector('[data-win]')?.className, __sim.map.camera.position.toArray().map(Math.round)]")); raise
        pg.wait_for_timeout(900)
        lap = pg.evaluate("(() => { const a = document.querySelector('.cfocus').getBoundingClientRect(), b = document.querySelector('.coach').getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; })()")
        need(not lap and not out(".coach"), f"SCN-12 {t} 따라 하기 상자가 누를 곳을 덮지 않는다"); t == "③" and pg.screenshot(path=f"{OUT}/23_flat.png"); r = pg.locator(".cfocus").bounding_box(); pg.mouse.click(r["x"] + r["width"] / 2, r["y"] + r["height"] / 2)
    pg.wait_for_function("document.querySelector('.coach .ctext b')?.textContent.startsWith('이제')", timeout=30000); need(S(pg, "state.month") == 1, "SCN-12 눕혀도 따라 하기로 한 달이 지난다"); js(pg, '.coach [data-c="next"]')
    pg.set_viewport_size({"width": 390, "height": 760}); pg.wait_for_timeout(500); need(not out(".hud, .act, .lens, .feed, .guide"), "SCN-09 하던 중에 세워도 화면 안"); b.close()
    b, pg = resume(p, "y1", W, H, has_touch=True, is_mobile=True); pg.wait_for_timeout(500)
    hid = pg.evaluate("[...document.querySelectorAll('.lensb, .rbtn, .adv')].filter((e) => { const r = e.getBoundingClientRect(); return !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).map((e) => e.title || e.textContent)"); need(not hid, f"SCN-09 눕혀도 단추를 다 누를 수 있다 {hid}")
    js(pg, '.lensb[data-l="money"]'); pg.wait_for_timeout(300); need(pg.locator(".lenspanel").bounding_box()["height"] > 250 and not out(".lenspanel"), "SCN-04 눕혀도 렌즈 설명이 보인다"); js(pg, '.lensb[data-l="money"]')
    js(pg, '.hand .card.k-build'); pg.wait_for_timeout(500); need(S(pg, "bestBlock()") is None and pg.locator(".mk.tag.top").count() == 0 and "돈이 모자란다" in pg.inner_text(".hint"), "SCN-13 돈이 모자라면 추천 대신 까닭을 알린다"); pg.keyboard.press("Escape"); pg.evaluate("__sim.state.cash = 9000"); pg.wait_for_timeout(200)
    js(pg, '.hand .card.k-build'); pg.evaluate("__sim.map.flyTo(...__sim.bestBlock().centroid, 900, 0)"); pg.wait_for_timeout(2000); at = pg.evaluate("__sim.blockScreen(__sim.bestBlock().id)")   # 추천 땅은 판마다 다르고 화면 밖일 수 있다
    road = pg.evaluate("""([x0, y0]) => { const m = __sim.map, id = __sim.bestBlock().id, free = (x, y) => document.elementFromPoint(x, y) === m.canvas;      // 추천 땅에서 손가락 한 마디(12px) 안쪽의 도로
      for (let r = 0; r < 160; r += 3) for (let k = 0; k < 24; k++) { const x = x0 + r * Math.cos(k * Math.PI / 12), y = y0 + r * Math.sin(k * Math.PI / 12); if (!free(x, y) || m.blockAt(x, y)) continue; for (let q = 0; q < 8; q++) if (m.blockAt(x + 12 * Math.cos(q * Math.PI / 4), y + 12 * Math.sin(q * Math.PI / 4))?.id === id) return [x, y]; } return null; }""", at)
    pg.mouse.click(*road); pg.wait_for_timeout(500); need(vis(pg, ".vp"), f"SCN-09 도로에 살짝 걸려도 곁의 땅이 골라진다 {[round(v) for v in road]}"); js(pg, '.hand .card.pick'); pg.wait_for_timeout(300)
    js(pg, '[data-k="adv"]'); pg.wait_for_selector(".pbwrap", timeout=60000); box = lambda: pg.evaluate("(() => { const r = document.querySelector('.pbpanel').getBoundingClientRect(); return [r.top, r.bottom, document.querySelector('.pbview').getBoundingClientRect().height].map(Math.round); })()"); first = box()
    pg.wait_for_function("document.querySelector('.pbpanel').getAnimations().every((a) => a.playState === 'finished')", timeout=30000); now = box()   # 창이 튀어 오르는 동안 재면 아래로 처져 있다
    need(now[2] > 280 and now[0] >= 0 and now[1] <= H, f"MGM-05 눕혀도 핀볼 판이 크다 (뜨는 중 {first} → 다 뜬 뒤 {now})"); pg.screenshot(path=f"{OUT}/24_flatball.png"); js(pg, ".pbskip")
    pg.wait_for_selector('.yearwin [data-k="go"]:not(.hidden)', timeout=30000)
    pg.wait_for_function("(() => { const e = document.querySelector('.yearwin .bigscore'); return e.classList.contains('pop') && e.getAnimations().every((a) => a.playState === 'finished'); })()", timeout=30000)   # 총점은 크게 찍혔다가 제자리로 줄어든다. 줄어드는 중에 재면 단추까지 내려와 있다
    a, f = pg.locator(".bigscore").bounding_box(), pg.locator(".yearwin .foot").bounding_box(); need(a["y"] + a["height"] <= f["y"] and not out(".win"), "SCN-07 눕혀도 연말 총점이 가려지지 않는다"); b.close()

def done(p):
    print("SCN-08 완공을 보여 준다"); b, pg = page(p, hash="#task=t1&seed=5"); js(pg, '[data-win] [data-k="go"]'); pg.wait_for_selector(".hud"); pg.wait_for_timeout(600)
    # 카메라에 「어디로 가라」고 시킨 것을 적어 둔다(느린 기계에서도 순서는 같다). __grab = 날아가는 사이 지도를 손으로 잡는다
    pg.evaluate("""(() => { const m = __sim.map, f = m.flyTo, c = m.canvas; window.__fly = []; c.setPointerCapture = c.releasePointerCapture = () => {};
      m.flyTo = (...a) => { window.__fly.push(a); f(...a); if (window.__grab) { window.__grab = 0; setTimeout(() => { for (const t of ["pointerdown", "pointerup"]) c.dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: "mouse", clientX: 5, clientY: 300, bubbles: true })); }, 60); } }; })()""")
    dist = "__sim.map.camera.position.distanceTo(__sim.map.controls.target)"
    def build(grab):
        for c in ("house", "rowhouse", "rental"):                                     # 가장 작은 집부터 — 크게 보이는 건물에는 다가가지 않는다
            if place_one(pg, c): break
        js(pg, '[data-k="commit"]'); pg.wait_for_timeout(1500); d0, n0 = pg.evaluate(dist), S(pg, "mine"); pg.evaluate("g => { window.__fly = []; window.__grab = g; }", grab); 
        for _ in range(14):                                                          # 중간에 사건이 나면 거기서 멈춘다 → 완공이 날 때까지 다시 누른다
            js(pg, '.menu [data-m="complete"]'); pg.wait_for_timeout(200); idle(pg); pg.wait_for_timeout(1500)
            if S(pg, "mine") > n0 or S(pg, "state.phase") != "run": break
            pg.evaluate("window.__fly = []")
        return d0, pg.evaluate("window.__fly"), S(pg, "mine") - n0
    d0, fly, n = build(0); need(n > 0 and len(fly) >= 2 and fly[0][2] < d0 * 0.85, f"SCN-08 작게 보이던 완공 건물에 카메라가 다가간다 ({d0:.0f} → {fly[0][2] if fly else 0:.0f}m)")
    need(bool(fly) and abs(fly[-1][2] - d0) < 5 and abs(pg.evaluate(dist) - d0) < 30, "SCN-08 다 보여 주면 보던 거리로 돌아온다"); need(pg.locator(".marks .wk").count() == S(pg, "state.projects.filter((x) => !x.done && !x.cancelled).length"), "SCN-07 다 지은 곳의 공사 표시는 사라진다")
    d0, fly, n = build(1); need(n > 0 and len(fly) == 1, f"SCN-08 그 사이 지도를 잡으면 돌아가지 않는다 ({len(fly)}번 날아감)"); b.close()

with sync_playwright() as p: globals()[PART](p)
need(not errs, f"화면 오류 없음 {errs}")
print(f"통과 {len(OK)} · 실패 {len(FAILS)} · {time.time() - t0:.0f}초")
if FAILS: sys.exit("실패: " + " / ".join(FAILS))
