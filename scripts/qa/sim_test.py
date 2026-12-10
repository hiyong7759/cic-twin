"""/sim 축소판 한 판을 사람처럼 끝까지 누른다 — 확정·진행·결산·이어하기(SCN 「구현」 검사, build.md 1-6).
왜: 화면이 엔진을 바르게 부르고 판이 끝까지 가는지를 사람 대신 매번 확인하려고. 스크린샷은 OUT(기본 /tmp/cic-qa/sim)에 남긴다.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/sim_test.py [OUT]
"""
import sys, os
from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/cic-qa/sim"
os.makedirs(OUT, exist_ok=True)
FAILS = []
def need(ok, msg):
    if not ok: FAILS.append(msg)

# 놓을 수 있는 블록 중 화면 안에 보이고 그 점을 누르면 그 블록이 잡히는 곳
FIND = """(id) => { const S = window.__sim, W = innerWidth, H = innerHeight;
  for (const b of S.placeable(id)) { const p = S.blockScreen(b); if (!p) continue;
    if (p[0] < 120 || p[0] > W - 340 || p[1] < 130 || p[1] > H - 200) continue;
    const g = S.map.blockAt(p[0], p[1]); if (g && g.id === b) return p; }
  return null; }"""

def place_one(pg, card):
    tap = lambda: pg.eval_on_selector(f'.hand .card[data-id="{card}"]', "e => e.click()")   # 겹친 손패는 좌표로 누르면 옆 카드가 눌린다
    tap(); pg.wait_for_timeout(300)
    pos = pg.evaluate(FIND, card)
    if not pos:
        tap(); return False
    pg.mouse.click(pos[0], pos[1]); pg.wait_for_timeout(400)
    add = pg.locator('.vp [data-k="add"]')
    if not add.is_visible() or add.is_disabled():
        if pg.locator('.vp [data-k="x"]').is_visible(): pg.click('.vp [data-k="x"]')
        return False
    add.click(); pg.wait_for_timeout(200)
    return True

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 1280, "height": 760})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8000/sim.html"); pg.wait_for_function("window.__sim && window.__sim.ready", timeout=240000)
    pg.evaluate("indexedDB.deleteDatabase('cic-sim')")
    pg.reload(); pg.wait_for_function("window.__sim && window.__sim.ready", timeout=240000)
    pg.screenshot(path=f"{OUT}/1_start.png")
    pg.click('[data-k="go"]'); pg.wait_for_timeout(300)          # ① 시작
    need(pg.evaluate("window.__sim.state.phase") == "plan", "계획 화면이 아님")
    pg.screenshot(path=f"{OUT}/2_plan.png")
    pg.click('[data-k="go"]'); pg.wait_for_timeout(300)          # ② 계획 확정
    pg.screenshot(path=f"{OUT}/3_deck.png")
    pg.click('[data-k="go"]'); pg.wait_for_timeout(500)          # ③ 덱 확정
    st = pg.evaluate("window.__sim.state")
    need(st["phase"] == "run" and len(st["deck"]) > 0, "한 달 화면으로 못 들어감")
    deck = st["deck"]
    housing = [c for c in deck if c in ("house", "rowhouse", "apt", "rental", "youth")] or deck
    placed = 0
    for m in range(40):
        st = pg.evaluate("window.__sim.state")
        if st["phase"] == "ended": break
        # 매달 주거 카드 두어 장, 다른 카드 하나를 놓아 본다(돈이 되는 만큼)
        for card in housing[:2] + [c for c in deck if c not in housing][:1]:
            if place_one(pg, card): placed += 1
        if pg.locator('[data-k="commit"]').is_visible():
            if m == 0: pg.screenshot(path=f"{OUT}/4_month_plan.png")
            pg.click('[data-k="commit"]'); pg.wait_for_timeout(400)
        if m == 0: pg.screenshot(path=f"{OUT}/5_committed.png")
        if m == 3:                                                 # 이어하기: 다시 열어도 같은 달
            mo = pg.evaluate("window.__sim.state.month")
            pg.reload(); pg.wait_for_function("window.__sim && window.__sim.ready", timeout=240000)
            pg.click('[data-k="resume"]'); pg.wait_for_timeout(800)
            need(pg.evaluate("window.__sim.state.month") == mo, "이어하기 달이 다름")
            pg.screenshot(path=f"{OUT}/6_resumed.png")
        pg.click('[data-k="adv"]'); pg.click('[data-m="1"]')
        pg.wait_for_function("!window.__sim.busy", timeout=60000); pg.wait_for_timeout(300)
        if m == 5: pg.screenshot(path=f"{OUT}/7_month6.png")
        ph = pg.evaluate("window.__sim.state.phase")
        if ph == "yearEnd":
            pg.wait_for_selector('.pbskip', timeout=30000); pg.click('.pbskip')
            pg.wait_for_selector('.win [data-k="go"]', timeout=60000); pg.click('.win [data-k="go"]'); pg.wait_for_timeout(400)
        if ph == "ended":
            pg.wait_for_selector('.pbskip', timeout=30000); pg.wait_for_timeout(2500)
            pg.screenshot(path=f"{OUT}/8_pinball.png"); pg.click('.pbskip')
            pg.wait_for_selector('.win [data-k="new"]', timeout=60000); pg.wait_for_timeout(4500)
            pg.screenshot(path=f"{OUT}/9_end.png")
            break
    st = pg.evaluate("window.__sim.state")
    print("놓은 카드", placed, "· 끝", st["phase"], st.get("ended") and {k: st["ended"][k] for k in ("reason", "score", "medals", "line")})
    need(placed > 0, "카드를 하나도 못 놓음")
    need(st["phase"] == "ended", "판이 끝나지 않음")
    need(len(st["buildings"]) > 0, "완공된 건물이 없음")
    print("errors:", errs); b.close()
need(not errs, f"화면 오류 {errs}")
if FAILS: sys.exit("실패: " + " / ".join(FAILS))
print("통과")
