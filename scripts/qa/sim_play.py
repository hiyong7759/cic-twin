"""/sim 혼자 끝까지 해 보기 — 「지금 할 일」 단추와 창의 기본 단추만 눌러 과제 하나를 임기 끝까지 간다.
왜: 항목 점검(sim_test.py)은 정해 둔 곳만 본다. 여러 달을 이어서 해야 나오는 오류(카메라가 깨져 지도가 사라짐, 단추가 막힘)는 한 판을 다 돌려야 잡힌다.
그리기는 빼고 흐름만 빠르게 돌린다. 막힘(12초 동안 아무것도 안 바뀜)·화면 오류·깨진 카메라·동메달 못 땀이면 실패.
사용: ./serve.sh 를 띄운 뒤  .venv/bin/python scripts/qa/sim_play.py [과제:판번호[:폰] …]     (끝에 :폰 을 붙이면 휴대폰 크기. 기본 t2:5 t3:5:폰, 정규 과제는 std:5 — 3분쯤)
"""
import subprocess, sys, time
from playwright.sync_api import sync_playwright

RUNS = [x for x in sys.argv[1:] if x != "-v"] or ["t2:5", "t3:5:폰"]
if len(RUNS) > 1:
    ps = [(r, subprocess.Popen([sys.executable, __file__, r], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)) for r in RUNS]
    bad = []
    for r, p in ps:
        print(p.communicate()[0], end="")
        if p.returncode: bad.append(r)
    sys.exit("실패한 판: " + ", ".join(bad) if bad else 0)

BOT = """() => {
  const S = __sim, L = window.__log = [], render = () => S.map.camera.updateMatrixWorld(); S.map.renderer.render = render;
  const vis = (e) => e && e.getBoundingClientRect().width > 1 && !e.disabled, q = (s, w = document) => [...w.querySelectorAll(s)].filter(vis).at(-1), one = (s, w) => [...w.querySelectorAll(s)].find(vis);
  let last = "", since = performance.now(); window.__stuck = null; window.__cam = true;
  setInterval(() => {
    const st = S.state, w = q("[data-win]"), c = q(".coach [data-c=next]") ?? q(".coach [data-c=skip]"); let e = null, what = "";
    if (!S.map.camera.position.toArray().every(Number.isFinite)) window.__cam = false;
    if (st?.phase === "ended" && q(".endwin")) return;
    if (c) { e = c; what = "도움말 " + (q(".coach b")?.textContent ?? ""); }
    else if (q(".pbskip")) { e = q(".pbskip"); what = "핀볼 건너뛰기"; }
    else if (w) {
      const auto = w.dataset.a ? null : one("[data-k=auto]", w), up = w.dataset.u ? null : one("[data-k=ups] .card:not(.pick)", w);
      if (auto) { w.dataset.a = 1; e = auto; } else if (up) { w.dataset.u = 1; e = up; }
      else if (/재정비/.test(q(".ribbon", w)?.innerText ?? "") && one("[data-k=no]", w)) e = one("[data-k=no]", w); // 심의 석 달은 착공을 못 한다
      else for (const x of [".choices .opt", "[data-k=go]", "[data-k=ok]", ".foot .gbtn:not(.white)", ".card", ".gbtn"]) if ((e = one(x, w))) break;
      what = "창 " + (q(".ribbon", w)?.innerText ?? "").replace(/\\s+/g, " ").slice(0, 24);
    } else if (!S.busy) { e = q(".guide:not(.hidden) [data-g=do]"); what = (q(".guide:not(.hidden) .gt")?.innerText ?? "").replace(/\\n/g, " / "); 
      if (!e && (e = q(".vp:not(.hidden) [data-k=add]") ?? q("[data-k=commit]:not(.hidden)"))) what = e.innerText.trim(); }   // 휴대폰은 자리가 좁아 안내 줄 대신 넣기·확정 단추만 남는다
    if (st && window.__m !== st.month) { window.__m = st.month; (window.__money ??= []).push([st.month, Math.round(st.cash), st.projects.filter((x) => !x.done && !x.cancelled).length]); }
    const k = [st?.month, st?.projects.length, S.staged.length, S.busy, what].join("|"), now = performance.now();
    if (k !== last) { last = k; since = now; if (what) L.push((st?.month ?? "-") + "개월 " + what); } else if (now - since > 12000) window.__stuck = k;
    e?.click();
  }, 60);
}"""
task, seed, *more = (RUNS[0] if ":" in RUNS[0] else RUNS[0] + ":5").split(":"); PHONE = "폰" in more; t0 = time.time(); errs = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); pg = b.new_page(reduced_motion="reduce", **(dict(viewport={"width": 390, "height": 780}, has_touch=True, is_mobile=True) if PHONE else dict(viewport={"width": 1280, "height": 760})))
    pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.on("console", lambda m: m.type == "error" and errs.append(m.text[:200]))
    pg.goto(f"http://localhost:8000/sim.html#task={task}&seed={seed}"); pg.wait_for_function("window.__sim && window.__sim.ready", timeout=90000); pg.evaluate(BOT)
    while time.time() - t0 < 300:
        pg.wait_for_timeout(500)
        if pg.evaluate("window.__stuck") or pg.query_selector(".endwin"): break
    r = pg.evaluate("({ stuck: window.__stuck, cam: window.__cam, log: window.__log, money: window.__money, ys: __sim.state?.yearScores, why: window.__log.filter((x) => !/핀볼|도움말|카드 고르기|지을/.test(x)).slice(0, 400), end: __sim.state?.ended && { score: Math.round(__sim.state.ended.score), grade: __sim.state.ended.grade, medals: __sim.state.ended.medals, stalls: __sim.state.stalls ?? 0 }, month: __sim.state?.month })"); b.close()
why = ([f"막힘 {r['stuck']}"] if r["stuck"] else []) + ([] if r["cam"] else ["카메라 좌표가 깨짐"]) + errs + ([] if r["end"] else [f"끝까지 못 감({r['month']}개월)"]) + ([] if not r["end"] or r["end"]["medals"]["bronze"] is not False else ["시키는 대로 해도 동메달을 못 딴다"])
print(f"{'✗' if why else '✓'} {task} 판 {seed}{" 휴대폰" if PHONE else ""} · {r['end']} · {time.time() - t0:.0f}초")
if '-v' in sys.argv: print('   달·금고·공사 수', r['money'], '\n   해마다', r['ys'], '\n   ' + '\n   '.join(r['log']))
if why: print("   " + "\n   ".join(why) + "\n   마지막 다섯 걸음: " + " → ".join(r["log"][-5:])); sys.exit(1)
