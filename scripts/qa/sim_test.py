"""/sim 설계 점검 — 축소판 한 판을 사람처럼 누르며, 설계(docs/sim/modules/scn.md · 화면 시안) 항목이 화면에 실제로 있는지 하나씩 확인한다.
왜: 「판이 끝까지 돈다」만 보면 빠진 화면·기능이 통과로 보인다. 항목마다 규칙 번호를 달아 빠지면 실패로 나오게 한다(build.md 1-6).
스크린샷은 OUT(기본 /tmp/cic-qa/sim)에 남긴다.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/sim_test.py [OUT]
"""
import sys, os
from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/cic-qa/sim"
os.makedirs(OUT, exist_ok=True)
FAILS, OK = [], []
def need(ok, msg):
    (OK if ok else FAILS).append(msg)
    print(("  ✓ " if ok else "  ✗ ") + msg)

FIND = """(id) => { const S = window.__sim, W = innerWidth, H = innerHeight;
  for (const b of S.placeable(id)) { const p = S.blockScreen(b); if (!p) continue;
    if (p[0] < 120 || p[0] > W - 340 || p[1] < 130 || p[1] > H - 200) continue;
    const g = S.map.blockAt(p[0], p[1]); if (g && g.id === b) return p; }
  return null; }"""
vis = lambda pg, sel: pg.locator(sel).first.is_visible() if pg.locator(sel).count() else False
L = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]

def place_one(pg, card, check=False):
    tap = lambda: pg.eval_on_selector(f'.hand .card[data-id="{card}"]', "e => e.click()")   # 겹친 손패는 좌표로 누르면 옆 카드가 눌린다
    tap(); pg.wait_for_timeout(250)
    if check:
        need(vis(pg, ".hint"), "SCN-03 ⓒ 카드를 집으면 놓을 자리 안내가 뜬다")
        need(pg.locator(".hand .card.off").count() > 0, "SCN-03 ⓒ 집은 카드 말고 다른 카드는 흐려진다")
        need(not vis(pg, ".bubble"), "SCN-03 ⓒ 카드를 집으면 말풍선이 접힌다")
    pos = pg.evaluate(FIND, card)
    if not pos:
        tap(); return False
    pg.mouse.click(pos[0], pos[1]); pg.wait_for_timeout(350)
    add = pg.locator('.vp [data-k="add"]')
    if not add.is_visible() or add.is_disabled():
        if vis(pg, '.vp [data-k="x"]'): pg.click('.vp [data-k="x"]')
        return False
    if check:
        need(vis(pg, ".vp .stat") and pg.locator(".vp .stat b").count() == 3, "SCN-04 값 카드에 비용·기간·점수 세 칸")
        need(vis(pg, ".vp .budget"), "SCN-04 값 카드에 예산선")
        pg.click('.vp [data-k="more"]'); need(vis(pg, '.vp [data-k="tbl"]'), "SCN-04 「자세히」가 그 자리에서 펼쳐진다(별도 화면 없음)")
    add.click(); pg.wait_for_timeout(200)
    return True

with sync_playwright() as p:
    b = p.chromium.launch(args=L)
    pg = b.new_page(viewport={"width": 1280, "height": 760})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8000/sim.html"); pg.wait_for_function("window.__sim && window.__sim.ready", timeout=240000)
    pg.evaluate("indexedDB.deleteDatabase('cic-sim')")
    pg.reload(); pg.wait_for_function("window.__sim && window.__sim.ready", timeout=240000)
    pg.screenshot(path=f"{OUT}/1_start.png")
    print("SCN-01 · 06 지도와 필름")
    need("가상 도시" in pg.inner_text(".virt"), "SCN-01 「게임 · 가상 도시 — 실제 자료가 아닙니다」 상시 표시")
    need(pg.locator("#credit").count() == 1, "SCN-01 출처(credits.js) 표시")
    need(pg.evaluate("window.__sim.map.camera.fov") == 30, "SCN-06 시야각 30°")
    need(pg.evaluate("!!window.__sim.map.bld.paint.fn"), "SCN-06 건물 색 바깥 함수(paint.fn)")
    need(pg.evaluate("window.__sim.map.tiles.all.some(t => t.data === 2)"), "SCN-01 실제 지도 조각이 불러와져 있다")
    print("SCN-02 시작 순서")
    need(vis(pg, ".win") and "부임" in pg.inner_text(".win .ribbon"), "SCN-02 ① 부임(여건) 화면")
    pg.click('[data-k="go"]'); pg.wait_for_timeout(300)
    need(pg.evaluate("window.__sim.state.phase") == "plan" and "종합계획" in pg.inner_text(".win .ribbon"), "SCN-02 ② 계획 화면")
    need(pg.locator('.plan input[type=range]').count() == 3, "PLN-02 켜진 부문(3)만 슬라이더")
    pg.screenshot(path=f"{OUT}/2_plan.png")
    pg.fill('.plan input[data-s="housing"]', "49"); pg.dispatch_event('.plan input[data-s="housing"]', "input")
    need(pg.is_disabled('[data-k="go"]'), "RUN-14 합이 100 이 아니면 계획 확정이 막힌다")
    pg.fill('.plan input[data-s="housing"]', "34"); pg.dispatch_event('.plan input[data-s="housing"]', "input")
    need("👑" in pg.inner_text(".plan"), "PLN-05 주력 왕관")
    pg.click('[data-k="go"]'); pg.wait_for_timeout(300)
    need("카드" in pg.inner_text(".win .ribbon"), "SCN-02 ③ 덱 화면(계획 확정 뒤에만)")
    pg.screenshot(path=f"{OUT}/3_deck.png")
    pg.click('[data-k="go"]'); pg.wait_for_timeout(500)
    st = pg.evaluate("window.__sim.state")
    need(st["phase"] == "run" and len(st["deck"]) > 0, "SCN-02 ④ 한 달 화면")
    print("SCN-03 한 달 화면")
    need(vis(pg, ".hud .res") and pg.locator(".hud .res").count() >= 3, "SCN-03 자원(달·남은 개월·돈)")
    need(pg.locator(".lensb").count() >= 4, "SCN-03 렌즈(켜진 부문 + 인구 + 돈)")
    need(pg.locator(".hand .card").count() == len(st["deck"]), "SCN-03 손패 = 덱")
    pg.click('.lensb[data-l="housing"]'); pg.wait_for_timeout(400)
    need(vis(pg, ".lenspanel"), "SCN-03 ⓑ 렌즈를 켜면 숫자 판")
    pg.screenshot(path=f"{OUT}/4_lens.png")
    pg.click('.lensb[data-l="money"]'); pg.wait_for_timeout(200)
    need(vis(pg, '.lenspanel [data-k="bor"]'), "SCN-04 돈 렌즈에서 차입·상환")
    pg.click('.lensb[data-l="money"]'); pg.wait_for_timeout(200)
    need(not vis(pg, ".lenspanel"), "SCN-03 렌즈를 다시 누르면 접힌다")
    deck = st["deck"]
    housing = [c for c in deck if c in ("house", "rowhouse", "apt", "rental", "youth")] or deck
    placed = 0
    first = True
    for m in range(40):
        st = pg.evaluate("window.__sim.state")
        if st["phase"] == "ended": break
        for card in housing[:2] + [c for c in deck if c not in housing][:1]:
            if place_one(pg, card, check=first): placed += 1; first = False
        if pg.locator('[data-k="commit"]').is_visible():
            if m == 0:
                need(vis(pg, ".stagebox") and vis(pg, '[data-k="undo"]'), "SCN-03 ⓔ 「이번 계획」 상자와 빼기·확정이 이때 나타난다")
                pg.screenshot(path=f"{OUT}/5_staged.png")
            pg.click('[data-k="commit"]'); pg.wait_for_timeout(400)
            if m == 0:
                need(pg.evaluate("window.__sim.sites") > 0 and pg.evaluate("window.__sim.marks") > 0, "SCN-07 공사 중 덩어리와 🚧 표시")
                pg.screenshot(path=f"{OUT}/6_committed.png")
        elif m == 0:
            need(False, "SCN-04 확정 단추가 안 보임(놓은 것이 없음)")
        if m == 3:
            mo = pg.evaluate("window.__sim.state.month")
            pg.reload(); pg.wait_for_function("window.__sim && window.__sim.ready", timeout=240000)
            pg.wait_for_selector('[data-k="resume"]', timeout=20000)   # 저장된 판을 읽은 뒤에 뜬다
            need(vis(pg, '[data-k="resume"]'), "RUN-12 이어하기 단추")
            pg.click('[data-k="resume"]'); pg.wait_for_timeout(800)
            need(pg.evaluate("window.__sim.state.month") == mo, "RUN-12 이어하기 — 같은 달")
            pg.screenshot(path=f"{OUT}/7_resumed.png")
        pg.click('[data-k="adv"]')
        if m == 0:
            need(pg.locator(".menu button").count() == 4, "SCN-05 진행 메뉴 네 가지(1·3개월·완공까지·다음 사건까지)")
            need(vis(pg, '[data-k="speed"]'), "SCN-05 배속 버튼(애니메이션 속도만)")
        pg.click('.menu [data-m="1"]' if m < 6 else '.menu [data-m="3"]')
        pg.wait_for_function("!window.__sim.busy", timeout=90000); pg.wait_for_timeout(300)
        if m == 0:
            need("지남" in pg.inner_text(".toast"), "SCN-05 멈추면 한 줄 요약")
        ph = pg.evaluate("window.__sim.state.phase")
        if m == 5: pg.screenshot(path=f"{OUT}/8_month6.png")
        if ph == "yearEnd" or ph == "ended":
            pg.wait_for_selector('.pbhud', timeout=30000)
            need(vis(pg, ".pbhud .chips") and vis(pg, ".pbhud .mult"), "SCN-08 결산 연출(점수 × 배수)")
        if ph == "yearEnd":
            pg.wait_for_selector('.pbskip', timeout=30000); pg.click('.pbskip')
            pg.wait_for_selector('.win [data-k="go"]', timeout=60000); pg.click('.win [data-k="go"]'); pg.wait_for_timeout(400)
        if ph == "ended":
            pg.wait_for_timeout(2500); pg.screenshot(path=f"{OUT}/9_pinball.png"); pg.click('.pbskip')
            pg.wait_for_selector('.win [data-k="new"]', timeout=60000); pg.wait_for_timeout(4500)
            need("🥉" in pg.inner_text(".medals"), "SCN-08 최종 — 메달·등급 자리")
            pg.screenshot(path=f"{OUT}/10_end.png")
            break
    st = pg.evaluate("window.__sim.state")
    print("놓은 카드", placed, "· 끝", st["phase"], st.get("ended") and {k: st["ended"][k] for k in ("reason", "score", "medals", "line")})
    need(placed > 0, "카드를 놓을 수 있다")
    need(st["phase"] == "ended", "판이 끝까지 간다")
    need(pg.evaluate("window.__sim.mine") > 0, "SCN-07 완공 건물이 지도에 그려진다")
    b.close()
    print("SCN-09 휴대폰")
    b = p.chromium.launch(args=L)
    pm = b.new_page(viewport={"width": 390, "height": 760}, has_touch=True, is_mobile=True)
    pm.on("pageerror", lambda e: errs.append(str(e)))
    pm.goto("http://localhost:8000/sim.html"); pm.wait_for_function("window.__sim && window.__sim.ready", timeout=240000)
    pm.evaluate("indexedDB.deleteDatabase('cic-sim')"); pm.reload(); pm.wait_for_function("window.__sim && window.__sim.ready", timeout=240000)
    pm.click('[data-k="go"]'); pm.click('[data-k="go"]'); pm.click('[data-k="go"]'); pm.wait_for_timeout(600)
    pm.screenshot(path=f"{OUT}/11_mobile.png")
    over = pm.evaluate("""() => [...document.querySelectorAll('.hud, .hand, .act, .lens')].filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 2 || r.left < -2; }).map(e => e.className)""")
    need(not over, f"SCN-09 휴대폰에서 화면 밖으로 나가는 것 없음 {over}")
    need(vis(pm, ".hand .card") and vis(pm, '[data-k="adv"]'), "SCN-09 손패와 진행 단추가 보인다")
    b.close()
need(not errs, f"화면 오류 없음 {errs}")
print(f"\n통과 {len(OK)} · 실패 {len(FAILS)}")
if FAILS: sys.exit("실패: " + " / ".join(FAILS))
