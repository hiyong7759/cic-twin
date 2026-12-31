// /sim 게임 화면의 흐름 — 첫 화면 → 과제 → 부임 → 계획 → 덱 → 한 달(집기·놓기·확정·진행) → 결산. 지도(sim.js)에 얹는다.
// 왜: 화면은 보여주고 행동을 받기만 한다. 계산은 엔진(game/engine)이 하고 화면은 game/index.js 로만 부른다(SCN 「구현」).
// 규칙: SCN-02(판 시작 순서) · SCN-03(한 달 화면) · SCN-04(놓기·확정·예산선) · SCN-05(진행) · SCN-08(결산) · SCN-12(처음 보는 것만 반짝임) · SCN-13
//       RUN-12(자동 저장·이어하기) · RPT-05·06(경고·권고) · REC-02~06(유치) · EVT-07(돌발 대응) · AGG-05 · MAI-03 · BLK-08(업체 이름 대신 「업종 + 번호」).
// 나눠 둔 것: coach.js(따라 하기·지금 할 일) · world.js(지도 위) · screens.js(판 밖 화면·결산) · cards.js·models.js(카드·모형) · pinball.js·minis.js(놀이) · audio.js·fx.js(소리·연출).
import { loadData, createRun, step, advanceMonths, restore, saveRun, loadRun, clearRun, record, loadProfile, saveProfile, meet, LADDER, E } from "../index.js";
import { h, ic, fmt, sgn, pct, fill, times, inSec, ro, ymOf, START, calm, wait, say, ring, spark, secIc, medal, SEC, COL, TAG, ORDER, mainOf, TIER, KIND, MULT_NAME, MULT_ICON, iga } from "./base.js";
import { cardEl, reuseCard, cardArt, cardName, builtName, cardDesc, shownCost } from "./cards.js";
import { createFx } from "./fx.js";
import { createAudio } from "./audio.js";
import { createWorld } from "./world.js";
import { createScreens, closeWin, win } from "./screens.js";
import { playPinball } from "./pinball.js";
import { playDice, playPuzzle } from "./minis.js";
import { createCoach } from "./coach.js";

const SPEEDS = [1, 2, 4]; // 배속은 애니메이션 속도만(SCN-05)
const PART = { base: "기본", plan: "계획 배분", band: "부족한 만큼", synergy: "입지", stage: "도시 단계", policy: "제도", env: "여건" };
const RPART = { base: "기본", tax: "감면", land: "부지", road: "진입도로", labor: "일손", traffic: "교통", env: "여건" };

export async function createApp(map, data) {
  const ui = document.getElementById("ui"), coef = data.coef, card = (id) => data.cardMap.get(id);
  const audio = createAudio(), fx = createFx(document.getElementById("fx"), audio);
  let profile = await loadProfile();
  const world = createWorld(map, data, { fx, onChance: (c) => chance(c), onMark: (id) => openBlock(id), onTag: (b, off, at) => { if (!usable() || !heat?.has(b.id)) return; if (off) map.flyTo(...at, 1100); else choose(b); } });
  const scr = createScreens({ data, fx, audio, map, toast: (t, i) => toast(t, i), getProfile: () => profile });
  let run = null, staged = [], stagedState = null; // 지금 판 · 「이번 계획」(확정 전) · 그것을 적용해 본 상태(SCN-04)
  let pick = null;      // 놓는 중: { id 카드, cand 유치 번호 | null }
  let sel = null, opt = {}, heat = null; // 고른 블록 · 놓기 선택(필지·동수·형태·규모·비율) · 놓을 수 있는 블록 → 입지 배율
  let lens = null, lastStops = [], busy = false, telling = false, speed = 0, hud = null, seen = new Set();
  const Q = (k) => hud?.querySelector(`[data-k="${k}"]`), S = () => run.state, F = (k) => S()?.features?.[k];
  const say1 = (list) => list.map(say).map((t) => t.replace(/^(\S+) (\d\.\d)$/, "$1 $2")).join(" · ");
  const fresh = (k) => !profile.codex.includes(k);
  // 도감에 적는다(RUN-16). 새 카드가 열리면 알린다
  function met(...keys) { const ks = keys.filter(fresh); if (!ks.length) return; const open = meet(data, profile, ks); saveProfile(profile); for (const id of open) { toast(`새 카드 · ${card(id).name}`, "gift"); audio.play("good"); } }

  const coach = createCoach({ ui, map, world, audio, coef, card, S, F, goalView: (g, st) => goalView(g, st), goals: () => scr.taskOf(S().taskId).goals, profile: () => profile, save: () => saveProfile(profile),
    staged: () => staged, stagedState: () => stagedState, pick: () => pick, sel: () => sel, busy: () => busy || telling, usable: () => usable(), bubbles: () => bubbles(), bestBlock: (n) => bestBlock(n), whyNot: () => whyNot,
    pickCard: (id) => pickCard(id), choose: (b, n) => choose(b, n), cancel: () => cancelPick(), commit: () => commit(), advance: (how) => advance(how), setLens: (k) => setLens(k) });
  // 설정 창의 화질·도움말(SCN-11·12)
  const SET = { quality: map.quality, onQuality: (m) => map.setQuality(m), onSpeed: () => map.speedTest(), help: () => profile.help !== false, onHelp: (v) => { profile.help = v; saveProfile(profile); }, onReplay: () => { coach.reset(); toast("첫 과제를 시작하면 따라 하기가 나온다", "bulb"); } };

  // ================= 판 시작(SCN-02) =================
  async function home() {
    showHud(false); world.marksOn = false; coach.stop(); audio.mood(1); profile = await loadProfile();
    const saved = await loadRun();
    scr.title({ saved, onStart: () => ladder(), onResume: () => resume(saved), onCodex: () => scr.codex({ onBack: home }), onSet: () => scr.settings({ ...SET, onBack: home }) });
  }
  const ladder = (focus) => { if (dirty()) return reopen("ladder"); showHud(false); scr.ladder({ focus, onBack: home, onPick: (id) => brief(id), onSkip: async () => { profile.skip = true; await saveProfile(profile); ladder("std"); } }); };
  const newSeed = () => 1 + Math.floor(Math.random() * 99999);
  // 숨긴 기존 건물은 되살릴 수 없어, 철거가 있던 판 뒤에는 페이지를 다시 읽어 지도를 깨끗이 한다
  const dirty = () => world.hiddenN > 0;
  function reopen(hash) { location.hash = hash; location.reload(); }
  function brief(taskId, seed = newSeed()) {
    coach.stop();
    if (dirty()) return reopen(`task=${taskId}&seed=${seed}`);
    world.clearAll(); map.orbit(true); audio.mood(1);
    run = createRun(data, { seed, taskId, unlocked: profile.unlocked }); staged = []; stagedState = run.state; lastStops = [];
    if (scr.taskOf(taskId).features.era) setTimeout(() => coach.hint("era"), 300);
    scr.brief({ taskId, seed, run, onBack: () => { run = null; ladder(taskId); }, onReroll: () => brief(taskId), onGo: () => { fx.sparkle(innerWidth / 2, innerHeight * 0.7, "#ffcf4a", 26); planning(); } });
  }
  function planning() {
    const t = scr.taskOf(run.taskId), st = scr.stepsOf(t);
    const go = (P) => { step(run, { t: "plan", plan: P }); saveRun(run); decking(); };
    if (!t.features.plan) return go(E.evenPlan(ORDER.filter((s) => S().sectorsOn.includes(s))));
    scr.plan({ st: S(), steps: { list: st, at: 1 }, onGo: go }); coach.hint("plan");
  }
  function decking() {
    if (S().phase === "run") return enter(true); // 연임은 덱이 이어진다
    const t = scr.taskOf(run.taskId), go = (ids) => { step(run, { t: "deck", ids }); saveRun(run); enter(true); };
    if (!t.features.deckPick) return go(null);
    scr.deck({ st: S(), steps: { list: scr.stepsOf(t), at: 2 }, onGo: go }); coach.hint("deck");
  }
  function resume(saved) {
    let moved = false; try { ({ run, moved } = restore(data, saved)); if (moved) saveRun(run); }
    catch (e) { console.warn(e); run = null; clearRun(); toast("규칙이 바뀌어 이어할 수 없는 판이라 새로 시작한다", "warn"); return ladder(); }
    const ph = S().phase; staged = []; stagedState = S();
    if (ph === "plan") return planning();
    if (ph === "deck") return decking();
    world.sync(S()); enter(false); if (moved) toast("새로 바뀐 규칙으로 이어서 해요", "check");
    after([]);
  }
  function enter(intro) {
    closeWin(); map.orbit(false); audio.mood(0); world.marksOn = true; staged = []; stagedState = S(); pick = sel = null; lens = null;
    world.sync(S()); map.passMonth(START.m + S().month, 0); shownRes = {}; drawn = null; buildHud(); if (intro) { Q("hand").classList.add("deal"); setTimeout(() => Q("hand")?.classList.remove("deal"), 1200); map.flyTo(...map.home, map.homeDist, 900); audio.play("commit"); }
    for (const [k, on] of [["fn:lens", F("lens")], ["fn:borrow", F("borrow")], ["fn:agg", F("agg")], ["fn:recruit", F("recruit")], ["fn:main", F("main")], ["fn:replan", F("replan")]]) if (on) seen.add(k);
    render(); setTimeout(() => S()?.phase === "run" && coach.entered(), intro ? 950 : 300);
  }

  // ================= 한 달 화면(SCN-03) =================
  function showHud(on) { hud?.remove(); hud = null; if (!on) { world.setLens(null); world.showGhost(null); world.clearTags(); map.paintBlocks(() => null); } }
  function buildHud() {
    showHud(true);
    hud = h(`<div data-hud><div class="hud" data-k="res"></div><div class="lens" data-k="lens"></div><div class="lenspanel hidden" data-k="lp"></div>
      <div class="feed" data-k="feed"></div><div class="hint hidden" data-k="hint"></div><div class="vp hidden" data-k="vp"></div><div class="hand" data-k="hand"></div><div class="guide hidden" data-k="guide"></div>
      <div class="act"><div class="stagebox hidden" data-k="stage"></div><div class="actrow"><button class="gbtn white hidden" data-k="undo" title="빼기 (Z)">${ic("undo")}</button><button class="gbtn green hidden" data-k="commit">${ic("check")}확정</button></div>
        <div class="actrow"><div class="advbox"><button class="gbtn blue adv" data-k="adv" title="Space">${ic("play")}<span>진행<small>1개월</small></span></button><button class="gbtn blue advmore" data-k="more" aria-label="진행 고르기">${ic("up")}</button>
        <div class="menu hidden" data-k="menu"><button data-m="1">1개월</button><button data-m="3">3개월</button><button data-m="complete">완공까지</button><button data-m="event">다음 사건까지</button></div></div></div></div>
      <div class="corner"><button class="rbtn" data-k="speed" title="애니메이션 속도">×1</button><button class="rbtn" data-k="snd" title="소리"></button><button class="rbtn" data-k="help" title="하는 법">?</button><button class="rbtn" data-k="codex" title="도감">${ic("book")}</button><button class="rbtn" data-k="set" title="설정">${ic("gear")}</button></div></div>`);
    ui.append(hud);
    const snd = () => (Q("snd").innerHTML = ic(audio.set.mute ? "mute" : "sound")); snd();
    Q("adv").onclick = () => advance(1); Q("more").onclick = (e) => { e.stopPropagation(); Q("menu").classList.toggle("hidden"); };
    Q("menu").querySelectorAll("button").forEach((b) => (b.onclick = () => { Q("menu").classList.add("hidden"); const m = b.dataset.m; advance(/^\d+$/.test(m) ? +m : m); }));
    Q("commit").onclick = commit; Q("undo").onclick = undo;
    Q("speed").onclick = () => { speed = (speed + 1) % SPEEDS.length; Q("speed").textContent = `×${SPEEDS[speed]}`; }; Q("speed").textContent = `×${SPEEDS[speed]}`;
    Q("snd").onclick = () => { audio.change({ mute: !audio.set.mute }); snd(); };
    Q("help").onclick = () => { audio.play("click"); scr.help({ features: S().features, onBack: closeWin }); };
    Q("codex").onclick = () => scr.codex({ onBack: closeWin });
    Q("set").onclick = () => scr.settings({ ...SET, run, onBack: () => { snd(); render(); coach.entered(); }, onHome: () => { pick = sel = null; home(); }, onQuit: async () => { await clearRun(); run = null; dirty() ? reopen("home") : (world.clearAll(), home()); } });
  }
  function restage() { // 이번 계획을 다시 적용해 본다. 안 되는 것부터 뒤는 뺀다
    const r = staged.length ? E.commit(S(), staged) : { state: S(), results: [] }, bad = r.results.findIndex((x) => !x.ok);
    if (bad >= 0) { staged = staged.slice(0, bad); return restage(); }
    stagedState = r.state;
  }
  // 달이 지난 직후에는 고칠 것이 한꺼번에 몰린다. 한 장에 하나씩 나눠 그려 화면이 멈칫하지 않게 한다(SCN-11). 화면이 안 보이면 그리는 때가 오지 않으므로 50ms 까지만 기다린다
  const nextFrame = () => Promise.race([new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))), wait(50)]);
  let drawn = null;                                                          // 마지막으로 그린 판 — 그 뒤로 바뀐 것이 없으면 다시 그리지 않는다
  async function renderSoft() {
    drawn = S();
    for (const f of [() => { renderRes(); renderLens(); }, renderFeed, () => { renderHand(); renderStage(); }, () => { paint(); world.showPlan(staged.map(planOf).filter((a) => a.cardId)); }, () => { world.buildMarks(S(), { fresh }); coach.refresh(); coach.noticeNew(); }]) { if (!hud) return; f(); await nextFrame(); }
  }
  function render() { if (!hud) return; drawn = S(); renderRes(); renderLens(); renderFeed(); renderHand(); renderStage(); paint(); world.showPlan(staged.map(planOf).filter((a) => a.cardId)); world.buildMarks(S(), { fresh }); coach.refresh(); coach.noticeNew(); }

  function goalView(g, st = S()) {
    const v = E.taskNum(coef, g.v);
    if (g.t === "fill") return [st.sector[g.s].fill / v, `${fill(st.sector[g.s].fill)}/${pct(v)}`];
    if (g.t === "pop") return [Math.max(0, (st.pop.night / st.pop0.night - 1) / (v - 1)), `${sgn(Math.floor(st.pop.night - st.pop0.night))}/${sgn(Math.ceil(st.pop0.night * (v - 1)))}`];
    if (g.t === "all") { const n = st.sectorsOn.filter((s) => st.sector[s].fill >= v).length; return [n / st.sectorsOn.length, `${n}/${st.sectorsOn.length}`]; }
    if (g.t === "agg") return [Object.keys(st.aggs).length / v, `${Object.keys(st.aggs).length}/${v}`];
    const now = E.report(st).expected.ifEndNow;
    if (g.t === "score") return [now / v, `${fmt(Math.floor(now))}/${fmt(v)}`];
    if (g.t === "grade") { const gr = coef.entries.grades.value; return [now / gr[g.v], `${fmt(Math.floor(now))}/${fmt(gr[g.v])}`]; }
    return [0, ""];
  }
  // 숫자는 바뀐 만큼 굴러가고 막대는 자란다(SCN-15). 지난번에 보인 값을 적어 두고 거기서부터 움직인다
  let shownRes = {};
  function rollRes(box) {
    box.querySelectorAll("[data-n]").forEach((e) => {
      const k = e.dataset.n, v = +e.dataset.to, was = shownRes[k]; shownRes[k] = v; if (was === undefined || was === v || calm()) return;
      fx.countUp(e, was, v, 420, fmt); e.classList.add(v > was ? "up" : "down");
    });
    box.querySelectorAll("[data-w]").forEach((e) => { const k = e.dataset.w, v = e.style.width, was = shownRes[k]; shownRes[k] = v; if (was === undefined || was === v || calm()) return; e.style.width = was; void e.offsetWidth; e.style.width = v; });
    box.querySelectorAll("[data-met]").forEach((e) => { const k = e.dataset.met, v = e.classList.contains("met"); if (shownRes[k] === false && v) { const r = e.getBoundingClientRect(); e.classList.add("won"); fx.sparkle(r.left + 14, r.top + 16, "#ffcf4a", 34); audio.play("good"); } shownRes[k] = v; });
  }
  function renderRes(st = S()) {
    const plan = staged.length && st === S() ? stagedState : st, av = E.available(plan, coef), net = E.report(plan).money.net, R = E.report(st), d = R.pop.delta, // 쓸 수 있는 돈과 다달이 수지는 같은 판(이번 계획까지 넣은)으로
       G = scr.taskOf(st.taskId).goals;
    // 세 메달이 같은 잣대(점수·등급)면 아직 못 딴 것 하나만 보여 준다
    const all = ["bronze", "silver", "gold"], same = G.bronze.length && all.every((k) => G[k][0].t === G.bronze[0].t), shown = same ? [all.find((k) => goalView(G[k][0], st)[0] < 1) ?? "gold"] : all;
    Q("res").innerHTML = `<div class="res date"><span class="rg">${ring(st.month / st.length, "#22b573", { size: 34, max: 1, mark: 0, w: 5 })}<b class="num">${st.length - st.month}</b></span><span><b>${ymOf(st)}</b><small class="num">${st.term > 1 ? `${st.term}임기 · ` : ""}${st.month}/${st.length}개월 · 남은 ${st.length - st.month}</small></span></div>
      <div class="res cash" title="쓸 수 있는 돈">${`<i class="rico coin">${ic("coin")}</i>`}<span><b class="num ${av < 0 ? "bad" : ""}" data-v="cash" data-n="cash" data-to="${av}">${fmt(av)}</b><small class="num ${net < 0 ? "bad" : "ok"}">${sgn(net)}/월</small></span></div>
      <div class="res pop" title="사는 사람"><i class="rico" style="--c:#6478d6">${ic("people")}</i><span><b class="num" data-n="pop" data-to="${st.pop.night}">${fmt(st.pop.night)}</b><small class="num ${Math.round(d) < 0 ? "bad" : Math.round(d) > 0 ? "ok" : ""}">${sgn(d)}/월</small></span></div>
      ${G.bronze.length ? `<div class="res goal">${shown.map((k) => { const [t, x] = goalView(G[k][0], st); return `<span class="gl ${t >= 1 ? "met" : ""}" data-met="m:${k}" title="${scr.goalText(G[k][0])}">${medal(k, t >= 1)}<span><small>${scr.goalIcon(G[k][0])}</small><b class="num">${x}</b><u><i data-w="w:${k}" style="width:${Math.min(100, Math.max(0, t * 100))}%"></i></u></span></span>`; }).join("")}</div>` : ""}`;
    rollRes(Q("res"));
  }

  // ---------- 렌즈 = 보고서 칸 ----------
  const lensList = () => [...(F("lens") ? S().sectorsOn.map((s) => [s, SEC[s]]) : []), ...(F("lens") ? [["pop", "인구"]] : []), ["money", "돈"], ...(F("agg") ? [["agg", "집적"]] : []), ...(F("recruit") ? [["recruit", "유치"]] : [])];
  function renderLens() {
    const st = S(), L = Q("lens"), open = st.recruits.filter((c) => c.st === "open" || c.st === "won").length + st.contracts.filter((k) => k.st === "due").length;
    L.innerHTML = lensList().map(([k, n]) => {
      const s = SEC[k] ? st.sector[k] : null, f = s ? s.fill : 0, low = s && f < coef.get("judge.floor");
      const nw = k === "money" ? F("borrow") && fresh("fn:borrow") : k === "agg" ? fresh("fn:agg") : k === "recruit" ? fresh("fn:recruit") : fresh("fn:lens");
      return `<button class="lensb ${lens === k ? "on" : ""} ${low ? "low" : ""} ${nw ? "fresh" : ""}" data-l="${k}" title="${n}" style="--c:${COL[k] ?? { money: "#f5b51f", pop: "#6478d6", agg: "#ef476f", recruit: "#22b573" }[k]}">${s ? ring(f, COL[k], { size: 50, w: 5, mark: coef.get("judge.floor") }) : ""}${ic({ pop: "people", money: "coin", agg: "magnet", recruit: "hand" }[k] ?? k)}<span>${n}</span>${k === "recruit" && open ? `<em class="num">${open}</em>` : ""}</button>`;
    }).join("");
    L.classList.toggle("two", lensList().length > 7); L.style.setProperty("--n", lensList().length); // 휴대폰은 한 줄이라 개수에 맞춰 단추 높이를 줄인다
    L.querySelectorAll("button").forEach((b) => (b.onclick = () => setLens(lens === b.dataset.l ? null : b.dataset.l)));
    const lp = Q("lp"); lp.classList.toggle("hidden", !lens); if (lens) lensPanel(lp);
  }
  function setLens(k) {
    lens = k; if (k) { cancelPick(false); audio.play("click"); if (k !== "money" || F("borrow")) met(SEC[k] || k === "pop" ? "fn:lens" : k === "money" ? "fn:borrow" : "fn:" + k); if (k === "agg" && F("main")) met("fn:main"); }
    world.setLens(k === "recruit" ? null : k, S()); render();
  }
  const row = (a, b, cls = "") => `<div class="row ${cls}"><span>${a}</span><b class="num">${b}</b></div>`;
  function lensPanel(lp) {
    const st = lens === "money" && staged.length ? stagedState : S(), R = E.report(st); // 돈은 위 줄과 같이 이번 계획까지 넣은 값
    if (SEC[lens]) {
      const x = R.supply.find((y) => y.s === lens), H = st.history.slice(-12).map((y) => y.fills[lens]);
      lp.innerHTML = `<h4 style="--c:${COL[lens]}">${secIc(lens)}${SEC[lens]}</h4><div class="lpbig">${ring(x.judge, COL[lens], { size: 92, w: 9, mark: coef.get("judge.floor") })}<b class="num">${fill(x.judge)}</b></div>${H.length > 1 ? `<div class="row"><span>흐름</span>${spark(H, COL[lens], 120, 30)}</div>` : ""}
        ${row("느끼는 충족률", fill(x.felt))}${row("하한선", pct(coef.get("judge.floor")), x.low ? "bad" : "")}${x.vacancy != null ? row("빈 곳", pct(Math.max(0, x.vacancy))) : ""}${x.over != null ? row("공급과잉", x.over > 20 ? "수요 없음" : x.over.toFixed(2), x.over > coef.get("yearMult").supplyCtrlMax ? "bad" : "") : ""}${row("계획 배분", st.plan[lens] + "점")}${row("실제 투자", Math.round(R.share.find((y) => y.s === lens).spent) + "%")}`;
    } else if (lens === "pop") {
      const H = st.history.slice(-12).map((y) => y.night);
      lp.innerHTML = `<h4 style="--c:#6478d6"><span class="sic" style="--c:#6478d6">${ic("people")}</span>인구</h4>${row("사는 사람", fmt(st.pop.night))}${row("살 수 있는 자리", fmt(R.pop.homes))}${st.pop.turned >= 1 ? row("지난달 집이 없어 못 온 사람", fmt(st.pop.turned), "bad") : ""}${row("낮에 있는 사람", fmt(st.pop.day))}${row("처음보다", sgn(st.pop.night - st.pop0.night), st.pop.night < st.pop0.night ? "bad" : "ok")}${H.length > 1 ? `<div class="row"><span>흐름</span>${spark(H, "#6478d6", 120, 30)}</div>` : ""}`;
    } else if (lens === "money") {
      const m = R.money, lim = Math.max(0, E.borrowLimit(st, coef)), pay = Math.min(500, st.debt, st.cash), H = st.history.slice(-12).map((y) => y.cash);
      lp.innerHTML = `<h4 style="--c:#f5b51f"><span class="sic" style="--c:#f5b51f">${ic("coin")}</span>돈</h4>${row("금고", fmt(m.cash))}${row("공사에 묶인 돈", "−" + fmt(m.reserved))}${row("쓸 수 있는 돈", fmt(m.available), m.available < 0 ? "bad" : "")}<hr>${row("다달이 수입", "+" + fmt(m.income), "ok")}${row("유지비", "−" + fmt(m.upkeep))}${m.interest ? row("이자", "−" + fmt(m.interest)) : ""}${row("공사비", "−" + fmt(m.spend))}${H.length > 1 ? `<div class="row"><span>흐름</span>${spark(H, "#e29a00", 120, 30)}</div>` : ""}
        ${F("borrow") ? `<hr>${row("부채", fmt(st.debt), st.debt ? "bad" : "")}${row("더 빌릴 수 있는 돈", fmt(lim))}<div class="btns"><button class="gbtn sm blue" data-k="bor" ${lim < 100 ? "disabled" : ""}>빌리기 ${fmt(Math.min(500, lim))}</button><button class="gbtn sm white" data-k="rep" ${pay < 1 ? "disabled" : ""}>갚기 ${fmt(Math.max(0, pay))}</button></div>` : ""}`;
      const b = lp.querySelector('[data-k="bor"]'), r = lp.querySelector('[data-k="rep"]');
      if (b) b.onclick = () => instant({ type: "borrow", amount: Math.min(500, lim) }, "coin"); // 차입·상환은 여기서 바로(SCN-04 · FIN-03)
      if (r) r.onclick = () => instant({ type: "repay", amount: pay }, "coin");
    } else if (lens === "agg") {
      const g = R.main, done = (x) => x.done;
      lp.innerHTML = `<h4 style="--c:#ef476f"><span class="sic" style="--c:#ef476f">${ic("magnet")}</span>집적</h4>${R.agg.length ? R.agg.sort((a, b) => b.size / b.need - a.size / a.need).map((a) => `<div class="agg ${done(a) ? "done" : ""}" style="--c:${COL[a.tag]}">${secIc(a.tag)}<span>${TAG[a.tag]}</span><span class="dots">${Array.from({ length: a.need }, (_, i) => `<i class="${i < a.size ? "on" : ""}"></i>`).join("")}</span></div>${!a.done && a.fill && a.fill.now < a.fill.need ? row(`${SEC[a.tag]} 충족률도`, `${fill(a.fill.now)}/${pct(a.fill.need)}`, "bad") : ""}`).join("") : `<p class="empty">같은 부문을 이웃한 블록에 모으면 터진다</p>`}
        ${g ? `<hr><h4 style="--c:#e29a00"><span class="sic" style="--c:#e29a00">${ic("crown")}</span>주력산업</h4>${g.declared ? `<div class="agg done" style="--c:${COL[st.main.sector]}">${secIc(st.main.sector)}<span>${SEC[st.main.sector]} 선포</span></div>` : `<div class="gate">${gate(g.fill >= g.need, `${SEC[g.sector]} ${fill(g.fill)}/${pct(g.need)}`)}${gate(!g.low.length, g.low.length ? `${g.low.map((s) => SEC[s]).join("·")} 하한선 아래` : "나머지 하한선 이상")}${gate(g.net >= 0, `살림 ${sgn(g.net)}/월`)}${gate(g.hold >= g.sustain, `지킨 달 ${g.hold}/${g.sustain}`)}</div>`}` : ""}`;
    } else recruitPanel(lp);
  }
  const gate = (ok, t) => `<div class="${ok ? "ok" : ""}">${ic(ok ? "check" : "lock")}<span class="num">${t}</span></div>`;
  function instant(a, snd) {
    const r = step(run, { t: "commit", actions: [a] }).results[0];
    if (!r.ok) { run.actions.pop(); toast(say1(r.reasons), "warn"); audio.play("warn"); return null; }
    if (snd) audio.play(snd); if (snd === "coin") fx.coins(innerWidth / 2, innerHeight * 0.3, 36);
    saveRun(run); restage(); render(); return r;
  }

  // ---------- 소식·경고·권고 말풍선(RPT-05·06). 누르면 그 자리로 ----------
  function bubbles() {
    const st = S(), R = E.report(st), out = [], add = (p, icon, col, t, s = "", on = null, key = null) => out.push({ p, icon, col, t, s, on, key });
    for (const c of st.recruits.filter((x) => x.st === "won")) add(0, "hand", "#22b573", `${cardShort(c)} 자리 고르기`, "놓을 블록을 누른다", () => startPlace(c));
    for (const k of st.contracts.filter((x) => x.st === "due")) add(0, "time", "#ef476f", "계약 만료", "이번 달 안에 답한다", () => renewAsk(k));
    if (st.events.pendingShock) add(0, "crash", "#ef476f", st.events.pendingShock.cardId ? "유치한 곳이 떠난다" : "공장이 떠난다", "이번 달 안에 대응 고르기", () => respondAsk(), "ev:leave");
    for (const t of st.aggPicks) add(0, "magnet", "#ef476f", `${TAG[t]} 집적 보상`, "카드 하나 올리기", () => aggPickAsk(t));
    if (st.main.offer) add(0, "crown", "#e29a00", "주력산업 전설 카드", card(st.main.offer).name, () => mainCardAsk());
    const lowOf = (cut, but = null) => st.sectorsOn.filter((s) => s !== but && st.sector[s].fill < cut).sort((a, b) => st.sector[a].fill - st.sector[b].fill); // 엔진 판정(FAL-01·06)과 같은 부문
    for (const w of R.warnings) {
      if (w.k === "crisis") add(1, "warn", "#ef476f", `재정위기까지 ${w.of - w.n}개월`, "빚을 줄인다", () => setLens("money"));
      if (w.k === "extinct") add(1, "warn", "#ef476f", `소멸위험까지 ${w.of - w.n}개월`, "사람이 떠나고 있다", F("lens") ? () => setLens("pop") : () => focusSector("housing"));
      if (w.k === "fgrade") add(1, "warn", "#ef476f", `F등급까지 ${w.of - w.n}개월`, lowOf(coef.get("judge.fCut"), st.mainSector).map((s) => SEC[s]).join(" · ") + ` ${pct(coef.get("judge.fCut"))} 아래`, () => focusSector(lowOf(coef.get("judge.fCut"), st.mainSector)[0]));
      if (w.k === "floor") add(1, "warn", "#ff9f1c", `하한선 아래 ${w.n}개월째`, lowOf(coef.get("judge.floor")).map((s) => SEC[s]).join(" · "), () => focusSector(lowOf(coef.get("judge.floor"))[0]));
      if (w.k === "stall") add(1, "build", "#ef476f", "공사가 멈출 수 있다", `다음 달 공사비 ${fmt(w.need)}`, () => setLens("money"));
      if (w.k === "expire") add(3, "time", "#ff9f1c", `계약 끝나기 ${w.left}개월 전`, "", () => setLens("recruit"));
      if (w.k === "over") add(2, "box", "#ff9f1c", `${SEC[w.s]} 공급과잉`, w.v > 20 ? "들어올 사람이 없다" : "너무 많이 지어 한동안 빈다", F("lens") ? () => setLens(w.s) : null);
      if (w.k === "noHome") add(3, "people", "#6478d6", "살 집이 모자란다", `지난달 ${fmt(w.n)}명이 못 왔다`, () => focusSector("housing"));
      if (w.k === "cashDown") add(3, "coin", "#ff9f1c", "금고가 석 달째 준다", `남은 돈 ${fmt(st.cash)}`, () => setLens("money"));
      if (w.k === "livability") add(3, "heart", "#ff9f1c", "살기 좋은 정도가 내려간다", "주거 · 교육 · 의료복지", () => focusSector(["housing", "edu", "care"].filter((s) => st.sectorsOn.includes(s)).sort((a, b) => st.sector[a].fill - st.sector[b].fill)[0]));
    }
    for (const n of st.events.notices ?? []) add(2, "horn", "#3d8bfd", `국비 +${fmt(E.noticeAmount(st, coef, n))}`, `${SEC[n.cond.s]} ${n.cond.t === "fill" ? pct(n.cond.v) + " 이상" : n.cond.v + "위 안"} · ${n.deadline - st.month}개월`, () => focusSector(n.cond.s), "ev:notice");
    for (const c of st.chances ?? []) add(2, c.kind, "#9a6bff", c.kind === "dice" ? "주사위 기회" : "퍼즐 기회", `${c.until - st.month + 1}개월 안`, () => { const b = world.blockMap.get(c.blockId); map.flyTo(...b.centroid, 1100); chance(c); }, "mini:" + c.kind);
    const m = st.events.mods ?? {};
    if (m.offer && !m.offerUsed) add(3, "hand", "#22b573", `${SEC[m.offer.sector]} 한 건 비용 ×${m.offer.mult}`, "이번 달만", () => focusSector(m.offer.sector), "ev:offer");
    if (m.material && Math.abs(m.material - 1) >= 0.05) add(4, "box", m.material < 1 ? "#22b573" : "#ff9f1c", `자재비 ${m.material < 1 ? "−" : "+"}${Math.round(Math.abs(m.material - 1) * 100)}%`, "이번 달 짓는 비용");
    if (m.labor && st.pop.jobs > st.pop.night * coef.get("pop.laborRate")) add(4, "people", "#22b573", "일손을 찾는 곳이 많다", `이달 이사 온 사람 ×${coef.get("news.labor")}`, F("lens") ? () => setLens("pop") : null); // 유입이 느는 소식이다(EVT-04)
    const rt = st.events.rate, cut = st.events.fundCut; // 소식의 뒤끝은 끝날 때까지 보인다 — 이자·국비가 까닭 없이 바뀐 것처럼 보이지 않게
    if (rt && rt.until > st.month && F("borrow")) add(4, "coin", rt.delta < 0 ? "#22b573" : "#ff9f1c", `이자율 ${rt.delta < 0 ? "−" : "+"}${Math.round(Math.abs(rt.delta) * 100)}%p`, `${rt.until - st.month}개월 더`, () => setLens("money"));
    if (cut && cut.until > st.month) add(3, "coin", "#ff9f1c", "국비 삭감", `공고 금액 ×${coef.get("shock.fundCut").subsidyMult} · ${cut.until - st.month}개월 더`);
    if (st.events.rival && st.events.rival.until >= st.month) add(3, "warn", "#ff9f1c", "인근 시와 경쟁 중", `${SEC[st.events.rival.sector]} 점수 ×${coef.get("shock.rival").scoreMult} · ${st.events.rival.until - st.month + 1}개월`, () => focusSector(st.events.rival.sector), "ev:rival");
    if (st.month < st.reviewUntil) add(2, "map", "#3d8bfd", "재정비 심의 중", `${st.reviewUntil - st.month}개월 뒤 착공`);
    for (const c of st.recruits.filter((x) => x.st === "open").slice(0, 1)) add(3, "hand", "#22b573", `${cardShort(c)} 협상 가능`, `일자리 ${fmt(c.jobs)}`, () => setLens("recruit"));
    if (st.month && !st.projects.some((p) => !p.done) && R.money.available > 1500) add(3, "build", "#22b573", "짓고 있는 것이 없다", `쓸 수 있는 돈 ${fmt(R.money.available)}`, () => glowCards((c) => c.kind === "build" && !cantBuy(c)));
    if (F("lens")) for (const a of R.advice) {
      if (a.k === "low") add(4, a.s, COL[a.s], `${SEC[a.s]} 부족`, `${fill(a.v)} → ${pct(a.to)}`, () => focusSector(a.s));
      if (a.k === "aggNear") add(3, "magnet", COL[a.tag], `${TAG[a.tag]} 집적까지 하나`, "", () => { setLens("agg"); });
      if (a.k === "mainNear") add(4, "crown", "#e29a00", `${SEC[a.s]} 주력산업이 가깝다`, "", () => setLens("agg"));
      if (a.k === "behind") add(5, "scroll", COL[a.s], `${SEC[a.s]} 투자 부족`, `공약 ${a.plan} · 실제 ${Math.round(a.spent)}`, () => focusSector(a.s));
      if (a.k === "edge") add(6, a.s, COL[a.s], `${SEC[a.s]} 아슬아슬`, fill(a.v), () => focusSector(a.s));
    }
    return out.sort((a, b) => a.p - b.p);
  }
  let feedAll = false;
  // 올해 배수(SCR-07): 연말 점수에 곱해질 값을 한 해 내내 보여 준다. 새로 켜지면 살짝 반짝인다(SCN-08)
  let chipWas = null;
  function yearChip() {
    const st = S(), x = E.report(st).expected, key = `${run.seed}:${st.year?.n}`, on = x.checks.filter((c) => c.st === "ok").map((c) => c.k), won = chipWas?.key === key ? on.filter((k) => !chipWas.on.includes(k)) : []; chipWas = { key, on };
    const e = h(`<button class="ymult" title="올해 배수"><small>올해 배수</small><b class="num">${times(x.yearMult)}</b>${x.checks.map((c) => `<i class="${c.st} ${won.includes(c.k) ? "won" : ""}">${ic(MULT_ICON[c.k])}</i>`).join("")}</button>`);
    e.onclick = () => { audio.play("click"); yearWin(); };
    if (won.length && !calm()) setTimeout(() => { const r = e.getBoundingClientRect(); if (r.width) { fx.sparkle(r.left + r.width / 2, r.top + r.height / 2, "#ff7d94", 26); audio.play("good"); } }, 60);
    return e;
  }
  function yearWin() {
    const st = S(), R = E.report(st), left = 12 - (st.month % 12), floor = coef.get("judge.floor"), near = R.agg.filter((x) => !x.done).sort((x, y) => (x.need - x.size) - (y.need - y.size))[0];
    const say = { ok: "성립", wait: "아직", lost: "놓침", none: "해당 없음" }, how = {
      agg: (c) => (c.st === "ok" ? "올해 집적을 선언했어요" : near && near.size >= near.need && near.fill && near.fill.now < near.fill.need ? `${TAG[near.tag]} ${near.size}/${near.need} · 충족률 ${fill(near.fill.now)} → ${pct(near.fill.need)}` : near && near.size >= near.need ? `${TAG[near.tag]} ${near.size}/${near.need} · 다음 달에 선언돼요` : near ? `같은 부문을 이웃한 땅에 · 가장 가까운 것 ${TAG[near.tag]} ${near.size}/${near.need}` : "같은 부문을 이웃한 땅에 모으세요"),
      supplyCtrl: (c) => (c.st === "ok" ? "연말까지 넘치게 짓지 않으면 지켜요" : "올해 넘치게 지은 달이 있어요. 내년에 다시"),
      fillGap: (c) => (c.st === "none" ? "연초에 모자란 부문이 없었어요" : c.st === "ok" ? "연말까지 이대로면 받아요" : c.low.map((s) => `${SEC[s]} ${fill(st.sector[s].fill)} → ${pct(floor)}`).join(" · ")) };
    const el = win({ ribbon: `${ic("star")} 올해 배수 ${times(R.expected.yearMult)}<small>결산까지 ${left}개월</small>`, width: 460, cls: "ymwin",
      body: `<p>연말 점수에 곱해지는 값이에요.</p><div class="ymrows">${R.expected.checks.map((c) => `<div class="${c.st}"><i>${ic(MULT_ICON[c.k])}</i><span><b>${MULT_NAME[c.k]}</b><small>${how[c.k](c)}</small></span><b class="num">×${c.m}</b><em>${say[c.st]}</em></div>`).join("")}</div>`,
      foot: `<span class="grow"></span>${R.expected.checks.some((c) => c.k === "agg" && c.st === "wait") ? `<button class="gbtn white" data-k="agg">집적 보기</button>` : ""}<button class="gbtn" data-k="ok">알았다</button>` });
    el.querySelector('[data-k="ok"]').onclick = () => { audio.play("click"); closeWin(); }; const g = el.querySelector('[data-k="agg"]'); if (g) g.onclick = () => { closeWin(); setLens("agg"); };
  }
  function renderFeed() {
    const el = Q("feed"); el.innerHTML = ""; if (lens || pick || sel || !Q("vp").classList.contains("hidden")) return;
    if (F("lens")) el.append(yearChip()); el.classList.toggle("ym", F("lens"));
    const list = bubbles(), n = feedAll ? list.length : 4;
    for (const b of list.slice(0, n)) { const tag = b.on ? "button" : "div", e = h(`<${tag} class="bubble p${b.p} ${b.on ? "" : "flat"} ${b.key && fresh(b.key) ? "fresh" : ""}" data-key="${b.key ?? ""}"><span class="bic" style="--c:${b.col}">${ic(b.icon)}</span><span><b>${b.t}</b>${b.s ? `<small>${b.s}</small>` : ""}</span></${tag}>`); if (b.on) e.onclick = () => { if (b.key) met(b.key); audio.play("click"); b.on(); }; el.append(e); } // 알려 주기만 하는 소식은 단추가 아니다
    if (list.length > 4) { const e = h(`<button class="morefeed">${feedAll ? "접기" : `+${list.length - 4}`}</button>`); e.onclick = () => { feedAll = !feedAll; renderFeed(); }; el.append(e); }
  }
  // 그 부문에 맞는 손패 카드를 띄워 준다(고르지는 않는다)
  function focusSector(s) { if (F("lens")) setLens(s); glowCards((c) => inSec(c, s)); }
  function glowCards(f) { hud.querySelectorAll(".hand .card").forEach((e) => e.classList.toggle("glow", f(card(e.dataset.id)))); }
  /** 지금 이 카드를 못 사나 — 확정이 보는 것과 같은 셈(FIN-04: 총액의 절반이 묶인다, 제도·행사는 바로 낸다). 카드 값이 정해지지 않은 단지·유치는 뺀다 */
  function cantBuy(c) { const v = shownCost(c, stagedState); return v != null && (v * coef.get("money.reserveRatio") > E.available(stagedState, coef) || (["policy", "event"].includes(c.kind) && v > stagedState.cash)); }

  // ---------- 손패 ----------
  const st0 = () => S().deck;
  function renderHand() {
    const only = SEC[lens] && !pick ? st0().filter((id) => inSec(card(id), lens)) : [], show = only.length ? only : st0(); // 부문 렌즈를 켜면 그 부문 카드만 펼친다(SCN-03)
    const H = Q("hand"), st = stagedState, n = show.length, rank = (id) => { const c = card(id); return (c.kind === "build" ? 0 : c.kind === "landmark" ? 100 : c.kind === "recruit" ? 200 : 300) + ORDER.indexOf(mainOf(c)) * 5 + "SMLU".indexOf((c.tier ?? "S")[0]); }, ids = [...show].sort((a, b) => rank(a) - rank(b)), had = new Map([...H.children].map((e) => [e.dataset.id, e]));
    const flat = innerHeight <= 500, small = flat || innerWidth <= 700, cw = small ? 72 : 98, room = innerWidth - (flat ? 212 : small ? 16 : 288), gap = Math.min(cw * 1.04, (room - cw) / Math.max(1, n - 1)), mid = flat ? (innerWidth - 196) / 2 : small ? innerWidth / 2 : Math.min(innerWidth / 2, innerWidth - 252 - ((n - 1) * gap + cw) / 2);
    H.style.setProperty("--cw", cw + "px"); const roll = small ? n > 5 : gap < cw * 0.42, at = H.scrollLeft; H.classList.toggle("scroll", roll); H.classList.toggle("tight", !small && gap < cw * 0.8); // 휴대폰·좁은 태블릿에서는 부채꼴 대신 옆으로 민다(이름이 안 보일 만큼 겹치면)
    H.onwheel = roll ? (e) => { H.scrollLeft += e.deltaY || e.deltaX; e.preventDefault(); } : null;
    ids.forEach((id, i) => {
      const c = card(id), t = n > 1 ? i / (n - 1) - 0.5 : 0, ok = sel && !pick ? c.tier && world.empties(stagedState, sel, c).length && (c.kind === "build" || c.kind === "landmark") : false;
      const done = c.kind === "policy" && stagedState.policies[id];
      const e = reuseCard(had.get(id), c, { st, coef, fresh: fresh("card:" + id), poor: cantBuy(c), cls: `${pick?.id === id ? "pick" : pick ? "off" : ""} ${ok ? "glow" : ""} ${done ? "used" : ""}` });
      e.style.setProperty("--r", `${t * Math.min(16, n)}deg`); e.style.setProperty("--dy", `${t * t * 46 * Math.min(1, n / 8)}px`); e.style.left = `calc(${mid}px + ${(i - (n - 1) / 2) * gap}px)`; e.style.zIndex = i; e.style.setProperty("--i", i);
      e.title = cardDesc(c); e.onclick = (ev) => { ev.stopPropagation(); pickCard(id); }; e.onpointerenter = () => audio.play("hover"); if (H.children[i] !== e) H.insertBefore(e, H.children[i] ?? null);
    });
    while (H.children.length > n) H.lastElementChild.remove();
    if (roll) H.scrollLeft = at;
  }
  function pickCard(id) {
    if (busy || telling) return; const c = card(id); if (pick?.id === id) { if (pick.again) { pick.again = false; return; } return cancelPick(); } // 이어 짓기로 들려 있는 카드를 습관대로 또 눌러도 내려놓지 않는다
    audio.play("pick"); met("card:" + id);
    if (c.kind === "recruit") { cancelPick(false); const has = S().recruits.some((x) => x.cardId === id && ["open", "won", "talk"].includes(x.st)); if (!has) toast("아직 오겠다는 곳이 없다. 해마다 몇 곳씩 찾아온다", "hand"); setLens("recruit"); return; }
    if (lens) { lens = null; world.setLens(null); }
    const was = sel; cancelPick(false); pick = { id, cand: null }; opt = {};
    if (c.kind === "policy" || c.kind === "event") { showValue({ type: c.kind, cardId: id, ...(c.kind === "event" ? { scale: 0 } : {}) }); render(); return; } // 지도 고르기 없음(PRJ-04·05)
    makeHeat(); if (was && heat.has(was.id)) choose(was); else render();
  }
  function startPlace(c) { cancelPick(false); lens = null; world.setLens(null); pick = { id: c.cardId, cand: c.id }; opt = {}; makeHeat(); render(); }
  function cancelPick(draw = true) { pick = sel = heat = null; opt = {}; world.showGhost(null); world.clearTags(); Q("vp")?.classList.add("hidden"); Q("hint")?.classList.add("hidden"); if (draw) { audio.play("undo"); render(); } }

  /** 이 블록에서 고를 수 있는 필지: 바라는 동수가 다 들어가는 곳. 한 곳도 없으면 들어가는 데까지 */
  function lotsOf(b, c) { const n = opt.count ?? 1, ps = world.empties(stagedState, b, c, n), ok = ps.filter((p) => E.roomFor(coef, p, c) >= n); return ok.length ? ok : ps; }
  // 놓을 수 있는 블록과 입지 배율. 지도는 배율 색으로, 좋은 자리 몇 곳엔 배율을 적는다
  function actionAt(b) {
    const c = card(pick.id), ps = lotsOf(b, c); if (!ps.length) return null;
    if (c.kind === "landmark") return { type: "landmark", cardId: c.id, blockId: b.id, scale: opt.scale ?? "large", ...(opt.ratio != null ? { ratio: opt.ratio } : {}) };
    const p = ps[(opt.ix ?? 0) % ps.length];
    if (pick.cand) return { type: "place", id: pick.cand, blockId: b.id, parcelId: p.id };
    return { type: "build", cardId: c.id, blockId: b.id, parcelId: p.id, count: Math.min(opt.count ?? 1, c.max ?? 1, E.roomFor(coef, p, c)), ...(c.forms ? { form: opt.form ?? c.forms[0].id } : {}) };   // 고른 동수가 이 필지에 다 안 들어가면 들어가는 만큼만
  }
  /** 누른 점에서 가장 가까운 빈자리의 차례 — 누른 데 그대로 서게 */
  function nearestIx(b, at) {
    const c = card(pick.id); if (!at || c.kind === "landmark") return 0; let ix = 0, d = Infinity;
    lotsOf(b, c).forEach((p, i) => { for (const q of E.seatsOf(p, c) ?? []) { const l = Math.hypot(q[0] - at[0], q[1] - at[1]); if (l < d) { d = l; ix = i; } } });
    return ix;
  }
  const planOf = (a) => (a.type === "place" ? { ...a, cardId: S().recruits.find((c) => c.id === a.id)?.cardId } : a.type === "demolish" ? {} : a);
  const ghostOf = (a) => ({ ...a, cardId: pick.id });
  let whyNot = null;                                                        // 어디에도 못 놓는 까닭 — 도우미도 같은 말을 한다
  function makeHeat() {
    heat = new Map(); inland.clear(); const c = card(pick.id), ctx = E.ctxOf(stagedState), list = [];
    for (const b of data.blocks) { const a = actionAt(b); if (!a) continue; const p = E.preview(stagedState, a), m = p.scoreParts?.synergy ?? 1; heat.set(b.id, m); if (p.entry) inland.add(b.id); list.push([m, p.score ?? 0, b, p.ok, p.reasons?.[0]]); }
    const best = list.filter((x) => x[0] > 1.02 && x[3]).sort((a, b) => b[0] - a[0] || b[1] - a[1]).slice(0, 5);
    const top = bestBlock(); if (top && !best.some((x) => x[2] === top)) best.push([heat.get(top.id), 0, top]);
    world.buildTags(best.map(([m, , b]) => ({ blockId: b.id, at: siteOf(b), html: `${ic("star")}${b === top ? "추천 " : ""}${m > 1.02 ? `×${m.toFixed(1)}` : ""}`, cls: b === top ? "good top" : "good" })));
    const why = list.length && !list.some((x) => x[3]) ? list[0][4] : null; // 어디에도 못 지으면 추천이 뜨지 않으니 까닭을 바로 말한다
    whyNot = why ? say1([why]) : heat.size ? null : `${c.site === "water" ? "물가에 " : c.site === "road" ? "길가에 " : ""}놓을 자리가 없어요`;
    const hint = Q("hint"); hint.innerHTML = why ? `<b>${cardName(c)}</b> ${say1([why])}` : heat.size ? `<b>${cardName(c)}</b> 놓을 블록을 고른다<i class="h1"></i>좋음<i class="h3"></i>나쁨` : `<b>${cardName(c)}</b> ${c.site === "water" ? "물가에" : c.site === "road" ? "길가에" : ""} 놓을 자리가 없다`; hint.classList.toggle("hidden", profile.help !== false && heat.size > 0); // 도우미가 같은 말을 하면 겹치지 않게 뺀다
  }
  /** 이 블록을 고르면 실제로 서는 자리 */
  const siteOf = (b) => { const a = actionAt(b); if (!a) return b.centroid; const s = world.place(ghostOf(a)); return [s.cx, s.cn]; };
  /** 고른 카드를 놓기 가장 좋은 블록: 입지 배율이 높은 곳, 같으면 한가운데에 가깝고 트인 곳(높은 건물 틈에 지으면 지은 게 안 보인다). count 동이 실제로 들어가는 곳만 */
  const inland = new Set(); // 길에 안 닿아 진입도로 값이 더 드는 블록 — 추천은 뒤로
  const crowd = new Map(); // 블록 → 연면적 ÷ 땅 넓이
  function bestBlock(count = 1) {
    if (!heat?.size) return null; const far = (b) => (crowd.has(b.id) || crowd.set(b.id, b.existing.reduce((a, e) => a + e.m2, 0) / Math.max(1, b.area_ha * 1e4)), Math.hypot(b.centroid[0] - map.home[0], b.centroid[1] - map.home[1]) + 1500 * Math.min(1, crowd.get(b.id)) + (inland.has(b.id) ? 1500 : 0));
    return [...heat].map(([id, m]) => [m, world.blockMap.get(id)]).sort((a, b) => b[0] - a[0] || far(a[1]) - far(b[1])).slice(0, 80).find(([, b]) => { const a = actionAt(b); if (!a) return false; if (a.type !== "build") return E.preview(stagedState, a).ok; const p = world.empties(stagedState, b, card(pick.id), count)[0]; return E.preview(stagedState, { ...a, parcelId: p.id, count }).ok; })?.[1] ?? null;
  }
  function paint() {
    let zones = null, hint = null;
    if (lens === "agg") { zones = new Map(); for (const a of E.report(S()).agg) for (const id of a.blocks) zones.set(id, COL[a.tag]); }
    if (!pick && !lens && !sel) hint = goodSpots();
    world.paint({ state: stagedState ?? S(), heat: pick ? heat : null, sel: sel?.id ?? null, zones, hint });
  }
  // 지금 손패로 지으면 입지가 좋은 블록 세 곳(SCN-13)
  // 손패 × 둘레 블록을 다 따져 무겁다 → 판이 바뀌었을 때만, 화면이 멈추지 않게 조금씩 나눠 셈하고 다 되면 다시 칠한다. 그동안은 앞의 자리를 보여 준다
  let spots = { st: null, set: null }, spotJob = null;
  function goodSpots() {
    const st = stagedState; if (spots.st === st || spotJob === st) return spots.set;
    spotJob = st; const it = spotsOf(st);
    (function go() {
      if (spotJob !== st) return;                                            // 그새 판이 바뀌었다
      const t0 = performance.now(); let r; do r = it.next(); while (!r.done && performance.now() - t0 < 5);
      if (!r.done) return setTimeout(go, 0);
      spots = { st, set: r.value }; spotJob = null; if (hud && S() && !busy) paint();
    })();
    return spots.set;
  }
  function* spotsOf(st) {
    const near = new Set(); for (const b of Object.values(st.buildings)) { near.add(b.blockId); for (const n of world.blockMap.get(b.blockId).nbr) near.add(n); }
    const cs = st.deck.map(card).filter((c) => c.kind === "build" && c.tier !== "L"), out = [];
    for (const id of near) { const b = world.blockMap.get(id); let m = 1; for (const c of cs) { if (!world.empties(st, b, c).length) continue; m = Math.max(m, E.preview(st, { type: "build", cardId: c.id, blockId: id, parcelId: world.empties(st, b, c)[0].id }).scoreParts?.synergy ?? 1); } if (m > 1.02) out.push([m, id]); yield; }
    return new Set(out.sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]));
  }

  // ---------- 지도 누르기·올리기 ----------
  let down = null, hover = null;
  const usable = () => hud && !busy && !telling && run?.state.phase === "run" && !ui.querySelector("[data-win]");
  map.canvas.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  let moveE = null;                                                       // 마우스가 1초에 수백 번 움직여도 화면 한 장에 한 번만 계산한다
  map.canvas.addEventListener("pointermove", (e) => { if (!moveE) requestAnimationFrame(() => { const x = moveE; moveE = null; hoverAt(x); }); moveE = e; });
  function hoverAt(e) {
    if (e.pointerType === "touch" || down || !usable() || !pick || !heat || sel) return;
    const b = map.blockAt(e.clientX, e.clientY), ix = b && heat.has(b.id) ? nearestIx(b, map.groundAt(e.clientX, e.clientY)) : -1, id = ix < 0 ? null : `${b.id}|${ix}`; if (id === hover) return; hover = id;
    if (!id) { world.showGhost(null); return; } opt.ix = ix; const a = actionAt(b); world.showGhost(ghostOf(a)); audio.play("hover");
  }
  addEventListener("pointerup", (e) => {
    const d = down; down = null; if (!d || e.target !== map.canvas || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 7 || !usable()) return;
    Q("menu").classList.add("hidden"); let b = map.blockAt(e.clientX, e.clientY);
    if (pick && heat) {
      if (!b || !heat.has(b.id)) b = coach.aim(e.clientX, e.clientY) ?? nearSpot(e.clientX, e.clientY, b ? [16] : [16, 30]) ?? b;
      else b = coach.aim(e.clientX, e.clientY) ?? b;
      if (b && heat.has(b.id)) choose(b, null, map.blockAt(e.clientX, e.clientY) === b ? map.groundAt(e.clientX, e.clientY) : null); else if (b) { toast({ road: "길가에만 놓을 수 있다", water: "물가에만 놓을 수 있다" }[card(pick.id).site] ?? (card(pick.id).id === "redevLM" ? "헌 집이 모인 동네에만 놓을 수 있다" : card(pick.id).kind === "landmark" ? "넓은 빈 땅이 있어야 한다" : "여기엔 놓을 자리가 없다"), "warn"); audio.play("undo"); } return; }
    if (pick) return cancelPick();
    if (lens) return setLens(null);
    if (!b || sel?.id === b.id) { sel = null; Q("vp").classList.add("hidden"); render(); return; }
    sel = b; audio.play("click"); blockPanel(b); render();
  });
  // 손가락은 굵다: 도로나 옆 땅에 살짝 걸리면 바로 곁의 지을 수 있는 땅으로 친다(SCN-09). 못 짓는 땅 한가운데를 누른 것은 그대로 둔다
  function nearSpot(x, y, reach) {
    for (const r of reach) for (let k = 0; k < 8; k++) { const b = map.blockAt(x + r * Math.cos((k * Math.PI) / 4), y + r * Math.sin((k * Math.PI) / 4)); if (b && heat.has(b.id)) return b; }
    return null;
  }
  function choose(b, count = null, at = null) { sel = b; opt = { ...opt, ...(count ? { count } : {}) }; opt.ix = nearestIx(b, at); const a = actionAt(b); if (!a) return; audio.play("drop"); showValue(a); render(); if (innerHeight <= 500) { const q = map.screenOf(b.centroid[0], b.centroid[1], 0); if (!q || q[0] > innerWidth - 330) map.flyTo(...b.centroid, 1100); } else if (innerWidth <= 700) map.flyTo(b.centroid[0], b.centroid[1] - 120, 1100); }

  // ---------- 블록 살펴보기: 지금 있는 것 · 빈 자리 · 내 건물 철거(PRJ-09) ----------
  /** 지도 위 표시(공사·철거·빈 건물)를 누르면 그 땅이 열린다 — 표시는 건물 꼭대기에 떠 있어, 지나쳐 뒤의 땅이 눌리면 엉뚱한 곳이 열린다 */
  function openBlock(id) { const b = world.blockMap.get(id); if (!usable() || !b) return; if (pick) cancelPick(false); if (lens) { lens = null; world.setLens(null); } sel = b; audio.play("click"); blockPanel(b); render(); }
  function blockPanel(b) {
    const st = stagedState, vp = Q("vp"), ex = b.existing.filter((e) => !st.removedExisting.includes(e.bid)), by = {}; for (const e of ex) by[e.sector] = (by[e.sector] ?? 0) + 1;
    const own = Object.entries(st.buildings).filter(([, x]) => x.blockId === b.id), ctx = E.ctxOf(st), bad = ex.filter((e) => (st.vacantExisting ?? []).includes(e.bid)), planned = new Set(staged.filter((a) => a.type === "demolish").map((a) => a.bid ?? a.buildingId));
    // 지을 수 있는 자리 = 건물 크기를 가리지 않고 실제로 설 수 있는 자리(지도에서 잰 빈자리). 공원 땅에는 공원만 선다
    const free = b.parcels.filter((p) => E.parcelState(st, ctx, p.id) === "empty").map((p) => [p, p.pads ? Math.max(0, ...["S", "M", "L", "W"].map((t) => p.pads[t]?.length ?? 0)) : 1]).filter(([, n]) => n), empty = free.reduce((n, [, k]) => n + k, 0), parkOnly = empty && free.every(([p]) => p.land === "공");
    // 단지는 이 과제에서 지을 수 있고 아직 아무것도 안 들어선 땅에만 권한다
    const lm = F("landmark") && b.kind === "landmark" && !b.parcels.some((p) => st.occ[p.id]) ? (b.redo && !b.pad ? (ex.length ? "재개발할 수 있다" : "") : b.pad ? (b.park ? "도시공원이 들어간다" : "단지가 들어간다") : "") : "";
    const thing = (icon, name, note, btn = "") => `<div class="own"><span class="oart">${icon}</span><span>${name}<small class="num">${note}</small></span>${btn}</div>`;
    const line = (id, name, icon, a) => { const p = E.preview(st, a), on = st.projects.find((x) => x.kind === "demolish" && !x.done && x.target.bid === (a.bid ?? a.buildingId)); return on ? thing(icon, name, planned.has(on.target.bid) ? `이번 계획에서 철거 · ${on.months}개월` : `${on.stall ? "철거가 멈췄다" : "철거 중"} · ${on.months - on.elapsed}개월 남음`) : thing(icon, name, p.ok ? `철거 ${fmt(p.cost)} · ${p.months}개월` : say1(p.reasons ?? []), `<button class="gbtn white sm" data-d="${id}" ${p.ok ? "" : "disabled"}>철거</button>`); };
    const many = (x) => (x.count > 1 ? ` ${x.count}${card(x.cardId).unit ?? "곳"}` : ""), works = S().projects.filter((p) => !p.done && p.kind !== "demolish" && p.blockId === b.id), dead = st.abandoned.filter((x) => x.blockId === b.id);
    vp.style.setProperty("--c", "#4a5578");
    vp.innerHTML = `<div class="head plain">${ic(b.kind === "landmark" ? "map" : "housing")}<div><b>${b.kind === "landmark" ? (b.redo && !b.pad ? "헌 동네" : b.park ? "공원 땅" : "넓은 땅") : ex.length || own.length || works.length ? "동네" : "빈 땅"}</b><small class="num">${Math.round(b.area_ha * 1e4).toLocaleString()}㎡${lm ? ` · ${lm}` : ""}</small></div><button class="xbtn" data-k="x">${ic("close")}</button></div><div class="body">
      <div class="bsum">${ORDER.filter((s) => by[s]).map((s) => `<span title="${SEC[s]}">${secIc(s)}<b class="num">${by[s]}</b></span>`).join("") || "<small>기존 건물 없음</small>"}</div>${row("지을 수 있는 자리", `${empty}${parkOnly ? " · 공원만" : ""}`)}
      ${works.map((p) => thing(cardArt(card(p.cardId)), `${builtName(card(p.cardId), p.lv)}${many(p)}`, `${p.stall ? "돈이 모자라 멈췄다" : "공사 중"} · ${p.months - p.elapsed}개월 남음`)).join("")}${own.map(([id, x]) => line(id, `${builtName(card(x.cardId), x.lv)}${many(x)}${x.vacant ? " · 비었음" : x.conv ? ` · ${ro(SEC[x.conv])} 바꿈` : ""}`, cardArt(card(x.cardId)), { type: "demolish", buildingId: id })).join("")}${bad.map((e) => line("e:" + e.bid, "빈 건물", ic("crash"), { type: "demolish", bid: e.bid })).join("")}${dead.map((x) => thing(ic("warn"), `${builtName(card(x.cardId))} 공사장`, "해지됐다 · 자리를 못 쓰고 달마다 감점")).join("")}</div>`;
    vp.classList.remove("hidden"); vp.querySelector('[data-k="x"]').onclick = () => { sel = null; vp.classList.add("hidden"); render(); };
    vp.querySelectorAll("[data-d]").forEach((e) => (e.onclick = () => { const id = e.dataset.d; staged.push(id.startsWith("e:") ? { type: "demolish", bid: id.slice(2) } : { type: "demolish", buildingId: id }); restage(); audio.play("drop"); sel = null; vp.classList.add("hidden"); render(); }));
  }

  // ---------- 값 카드(SCN-04): 비용·기간·점수 + 예산선 + 충족률이 어디까지 + 둘레 궁합 ----------
  function showValue(a) {
    const c = card(pick.id), s = mainOf(c), pv = E.preview(stagedState, a), vp = Q("vp"), av0 = E.available(S(), coef), used = av0 - (pv.availableAfter ?? av0), bar = av0 > 0 ? used / av0 : 9;
    if (a.blockId) world.showGhost(ghostOf(a));
    const why = {}; for (const w of pv.why ?? []) { const y = (why[w.sector] ??= { m: 1, n: 0, town: false }); y.m *= w.m; if (w.town) y.town = true; else y.n++; } // 여러 곳이면 곱한 값이 실제 배율이다(SCR-02)
    const [synLo, synHi] = coef.get("score.synergyRange");
    const ctx = E.ctxOf(stagedState), n = a.blockId && c.kind !== "landmark" ? lotsOf(sel, c).length : 0, room = a.type === "build" && c.max ? Math.min(c.max, Math.max(...world.empties(stagedState, sel, c).map((p) => E.roomFor(coef, p, c)))) : 0, chips = (name, list, cur, k) => `<div class="opts"><span>${name}</span>${list.map(([v, t]) => `<button class="mini ${cur === v ? "on" : ""}" data-o="${k}" data-v="${v}">${t}</button>`).join("")}</div>`;
    const over = Object.entries(pv.oversupply ?? {}).filter(([, [x, y]]) => y > 2 && y > x), gt = pv.mainGate, ag = pv.agg;
    vp.style.setProperty("--c", COL[s]);
    vp.innerHTML = `<div class="head"><span class="hart">${cardArt(c)}</span><div><b>${cardName(c, pv.lv ?? S().built?.[c.id]?.lv ?? 1)}</b><small>${cardDesc(c)}</small></div><button class="xbtn" data-k="x">${ic("close")}</button></div>
      <div class="body">${pv.cost == null ? "" : `<div class="stat"><div>${ic("coin")}<b class="num">${fmt(pv.cost)}</b><small>비용</small></div>${pv.months ? `<div>${ic("time")}<b class="num">${pv.months}</b><small>개월</small></div>` : `<div>${ic("time")}<b>바로</b><small>${a.type === "policy" ? "임기 내내" : "한 번"}</small></div>`}${a.type === "policy" ? `<div>${ic("coin")}<b class="num">−${pv.monthly?.toFixed(1) ?? 0}</b><small>다달이</small></div>` : `<div>${ic("star")}<b class="num">${fmt(pv.score ?? 0)}</b><small>점수</small></div>`}</div>
      <div class="budget ${bar > 1 ? "over" : ""}"><u style="width:${Math.min(100, Math.max(0, bar * 100))}%"></u></div><div class="bnote"><span>예산선 <b class="num">${Math.round(Math.min(999, bar * 100))}%</b></span><span>남는 돈 <b class="num">${fmt(pv.availableAfter ?? 0)}</b></span></div>`}
      ${Object.entries(pv.fillDelta ?? {}).filter(([k, v]) => v > 0.0005 && stagedState.sectorsOn.includes(k)).map(([k, v]) => { const f = stagedState.sector[k].fill; return `<div class="fd" style="--c:${COL[k]}">${secIc(k)}<span class="fb"><i style="width:${Math.min(100, (f / 1.5) * 100)}%"></i><u style="left:${Math.min(100, (f / 1.5) * 100)}%;width:${Math.min(100 - Math.min(100, (f / 1.5) * 100), (v / 1.5) * 100)}%"></u><em style="left:${(coef.get("judge.floor") / 1.5) * 100}%"></em></span><b class="num">${v < 0.01 ? `${fill(f)} +${(v * 100).toFixed(1)}` : `${fill(f)} → ${fill(f + v)}`}</b></div>`; }).join("")}
      ${Object.entries(why).map(([k, w]) => `<div class="syn ${w.m > 1 ? "good" : "badc"}">${secIc(k)}<span>${[w.town && `${SEC[k]} 동네`, w.n && `${SEC[k]} 곁${w.n > 1 ? ` ${w.n}곳` : ""}`].filter(Boolean).join(" · ")}</span><b class="num">×${+Math.max(synLo, Math.min(synHi, w.m)).toFixed(2)}</b></div>`).join("")}
      ${pv.homes > 5 ? `<div class="syn"><span class="sic" style="--c:#6478d6">${ic("people")}</span><span>살 수 있는 사람</span><b class="num">+${fmt(pv.homes)}</b></div>` : ""}
      ${pv.jobs > 5 ? `<div class="syn"><span class="sic" style="--c:#6478d6">${ic("people")}</span><span>일자리</span><b class="num">+${fmt(pv.jobs)}</b></div>` : ""}
      ${(pv.warnings ?? []).filter((w) => !/^공급과잉/.test(w)).map((x) => `<div class="wtag">${ic("warn")}${x}</div>`).join("")}${pv.months > S().length - S().month && (a.type === "build" || a.type === "landmark" || a.type === "place") ? `<div class="wtag">${ic("time")}임기 안에 완공되지 않는다 (남은 ${S().length - S().month}개월)</div>` : ""}${over.map(([k, [, y]]) => `<div class="wtag">${ic("warn")}${SEC[k]} 너무 많이 짓는다 · 한동안 빈다</div>`).join("")}${pv.ok ? "" : `<div class="wtag no">${ic("lock")}${say1(pv.reasons ?? [])}</div>`}
      ${c.forms ? chips("형태", c.forms.map((f) => [f.id, f.label]), a.form, "form") : ""}${room > 1 ? chips("한 번에", [1, 2, 3].slice(0, room).map((k) => [k, k + c.unit]), a.count, "count") : ""}${a.type === "event" ? chips("규모", [[0, "소"], [1, "중"], [2, "대"]], a.scale, "scale") : ""}
      ${a.type === "landmark" ? chips("규모", [["mid", "중형"], ["large", "대형"], ["xl", "특대"]], a.scale, "scale") : ""}${a.type === "landmark" && Object.keys(c.w).length === 2 && Object.values(c.w).every((v) => v > 0) ? `<div class="opts"><span>비율</span><i style="color:${COL[Object.keys(c.w)[0]]}">${ic(Object.keys(c.w)[0])}</i><input type="range" min="20" max="80" step="10" value="${Math.round((a.ratio ?? Object.values(c.w)[0]) * 100)}" data-k="ratio" aria-label="비율"><i style="color:${COL[Object.keys(c.w)[1]]}">${ic(Object.keys(c.w)[1])}</i></div>` : ""}
      <div class="more">${pv.scoreParts ? `<button class="link" data-k="detail">자세히</button>`: ""}${n > 1 ? `<button class="link" data-k="next">다른 자리 ${((opt.ix ?? 0) % n) + 1}/${n}</button>` : ""}<div class="hidden" data-k="tbl"><table>${Object.entries(pv.scoreParts ?? {}).map(([k, v]) => `<tr><td>${PART[k] ?? k}</td><td class="num">${k === "base" ? fmt(v) : "×" + v.toFixed(2)}</td></tr>`).join("")}${gt ? `<tr><td>주력산업 ${SEC[gt.sector]}</td><td class="num">${fill(gt.to)}/${pct(gt.need)}</td></tr>` : ""}${pv.monthly ? `<tr><td>다달이</td><td class="num">−${pv.monthly.toFixed(1)}</td></tr>` : ""}</table></div></div>
      <div class="vfoot"><button class="gbtn" data-k="add" title="Enter" ${pv.ok ? "" : "disabled"}>${ic("check")}이번 계획에 넣기</button></div></div>`;
    vp.classList.remove("hidden"); Q("hint").classList.add("hidden");
    const re = () => showValue(a.type === "event" ? { ...a, scale: opt.scale ?? a.scale } : actionAt(sel)), on = (k, f) => { const e = vp.querySelector(`[data-k="${k}"]`); if (e) e.onclick = f; };
    on("detail", () => vp.querySelector('[data-k="tbl"]').classList.toggle("hidden")); on("x", () => cancelPick()); on("next", () => { opt.ix = (opt.ix ?? 0) + 1; audio.play("click"); re(); });
    vp.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => { const v = b.dataset.v, at = sel && siteOf(sel); opt[b.dataset.o] = /^\d+$/.test(v) ? +v : v; if (b.dataset.o === "count") opt.ix = nearestIx(sel, at); /* 보던 자리를 지키고, 거기 다 안 들어가면 가장 가까운 자리로 */ audio.play("click"); re(); }));
    const rt = vp.querySelector('[data-k="ratio"]'); if (rt) rt.onchange = () => { opt.ratio = +rt.value / 100; re(); };
    on("add", () => {
      staged.push(a); restage(); if (!staged.includes(a)) { toast("넣을 수 없다", "warn"); return; }
      const p = a.blockId && map.screenOf(world.place(ghostOf(a)).cx, world.place(ghostOf(a)).cn, 6); audio.play("drop");
      if (p) { fly(vp.querySelector(".hart"), p, () => { fx.dust(p[0], p[1], 14); fx.sparkle(p[0], p[1], "#ffcf4a", 16); }); }
      const again = a.type === "build" ? pick.id : null, keep = { ...(opt.count ? { count: opt.count } : {}), ...(opt.form ? { form: opt.form } : {}) }; cancelPick(false);
      if (again && !coach.active) { pick = { id: again, cand: null, again: true }; opt = keep; makeHeat(); if (!bestBlock(keep.count ?? 1)) cancelPick(false); } // 같은 건물은 땅만 이어서 누른다(SCN-14). 돈이나 자리가 없으면 내려놓는다
      render(); const back = again && hud.querySelector(`.hand .card[data-id="${again}"]`); if (back) { back.classList.remove("just"); void back.offsetWidth; back.classList.add("just"); }
    });
  }

  /** 카드 그림이 화면의 그 자리에서 땅으로 날아가 꽂힌다 — 카드와 건물이 같은 것임을 눈으로 잇는다(SCN-15) */
  function fly(from, to, done) {
    const r = from?.getBoundingClientRect(); if (!r?.width || calm() || !from.animate) return done();
    const e = from.cloneNode(true); e.classList.add("flyer"); Object.assign(e.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }); ui.append(e);
    const dx = to[0] - r.left - r.width / 2, dy = to[1] - r.top - r.height / 2;
    const an = e.animate([{ transform: "none" }, { transform: `translate(${dx * 0.45}px,${dy * 0.45 - 90}px) scale(1.25) rotate(-8deg)`, offset: 0.45 }, { transform: `translate(${dx}px,${dy}px) scale(.3)`, opacity: 0.6 }], { duration: 360 / Math.sqrt(SPEEDS[speed]), easing: "cubic-bezier(.4,.1,.7,1)" });
    Promise.race([an.finished.catch(() => {}), wait(700)]).then(() => { e.remove(); done(); }); // 느린 기기에서도 카드가 화면에 남지 않게
  }

  // ---------- 「이번 계획」(SCN-03 ⓔ) ----------
  const downName = (a) => { const b = a.buildingId && S().buildings[a.buildingId]; return b ? builtName(card(b.cardId), b.lv) : "빈 건물"; };
  const actName = (a) => (a.type === "demolish" ? `${downName(a)} 철거` : a.type === "place" ? card(S().recruits.find((c) => c.id === a.id).cardId).name : card(a.cardId).name);
  function renderStage() {
    const box = Q("stage"), on = staged.length > 0; for (const k of ["undo", "commit"]) Q(k).classList.toggle("hidden", !on); box.classList.toggle("hidden", !on); Q("adv").classList.toggle("dimmed", on); if (!on) return;
    const r = E.commit(S(), staged), sum = (k) => r.results.reduce((a, x) => a + (x.preview[k] ?? 0), 0), av0 = E.available(S(), coef), after = E.available(r.state, coef), bar = av0 > 0 ? (av0 - after) / av0 : 9;
    box.innerHTML = `<b>이번 계획 <em class="num">${staged.length}</em></b><div class="slist">${staged.map((a, i) => `<button data-i="${i}" title="빼기">${a.type === "demolish" ? ic("crash") : cardArt(card(a.type === "place" ? S().recruits.find((c) => c.id === a.id).cardId : a.cardId))}<span>${actName(a)}${a.count > 1 ? ` ${a.count}${card(a.cardId).unit}` : ""}</span>${ic("close")}</button>`).join("")}</div>
      <div class="ssum"><span>${ic("coin")}<b class="num">${fmt(sum("cost"))}</b></span><span>${ic("star")}<b class="num">${fmt(sum("score"))}</b></span></div><div class="budget ${bar > 1 ? "over" : ""}"><u style="width:${Math.min(100, bar * 100)}%"></u></div>`;
    box.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { staged.splice(+b.dataset.i, 1); restage(); audio.play("undo"); render(); })); Q("commit").disabled = bar > 1;
  }
  function undo() { if (!staged.length) return; staged.pop(); restage(); audio.play("undo"); render(); }
  // [확정]: 돈이 나가고 공사가 시작된다 — 작은 연출
  function commit() {
    if (!staged.length || busy || telling) return; const acts = staged, names = acts.map(actName); staged = []; cancelPick(false);
    const r = step(run, { t: "commit", actions: acts }); saveRun(run); restage(); world.showPlan([]); world.sync(S(), true); audio.play("commit"); let k = 0; const said = []; // 가까이 붙은 착공은 글자를 한 번만(여러 개면 몇 건인지)
    const spot = (a, x) => { if (a.blockId) return world.near(a.blockId); const t = a.type === "demolish" && world.topOf(S(), x.preview.target); return t && map.screenOf(t.x, t.n, t.up); }; // 철거도 그 건물 위에서 알린다
    r.results.forEach((x, i) => { const a = acts[i], p = x.ok && a.blockId && spot(a, x); if (!p) return; const g = said.find((o) => Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < 110); if (g) g.n++; else said.push({ i, p, n: 1 }); });
    r.results.forEach((x, i) => { if (!x.ok) return; const a = acts[i], p = spot(a, x), g = said.find((o) => o.i === i); setTimeout(() => { if (p) { fx.dust(p[0], p[1], 18); fx.sparkle(p[0], p[1], "#6ee7a0", 26); if (a.type === "demolish") fx.floaty(`${names[i]} 시작`, p[0], p[1] - 20, "#ff9f1c", 22); else if (g) fx.floaty(g.n > 1 ? `착공 ${g.n}` : "착공", p[0], p[1] - 20, "#3ddc91", 22); } else { fx.sparkle(innerWidth / 2, innerHeight / 2, "#ffcf4a", 40); fx.floaty(`${names[i]} ${a.type === "event" ? "+" + fmt(x.preview.score) : "시행"}`, innerWidth / 2, innerHeight * 0.45, "#ffcf4a", 26); audio.play("good"); } }, k++ * 170); });
    render();
  }

  // ================= 진행(SCN-05) =================
  /** 완공되는 건물이 화면 밖이거나 손톱만 하면 먼저 다가간다 — 안 보이는 데서 터지면 보람이 없다(SCN-08). 잘 보이면 카메라를 건드리지 않는다.
   *  view = 보던 자리. 한 번 적어 두고 진행이 끝나면 돌아간다. 손으로 지도를 잡으면 그만둔다 */
  let view = null; map.canvas.addEventListener("pointerdown", () => { view = null; });
  async function lookAt(list) {
    const L = list.map((b) => world.place(b)), n = L.length, x = L.reduce((a, s) => a + s.cx, 0) / n, y = L.reduce((a, s) => a + s.cn, 0) / n, small = innerWidth <= 700, flat = innerHeight <= 500, m = small || flat ? 40 : 120;
    const seen = L.every((s) => { const p = map.screenOf(s.cx, s.cn, 10); return p && p[0] > m && p[0] < innerWidth - (flat ? 200 : m) && p[1] > (flat ? 60 : 110) && p[1] < innerHeight - (flat ? 145 : 190); });
    const dist = map.camera.position.distanceTo(map.controls.target), perM = innerHeight / (2 * dist * Math.tan((map.camera.fov * Math.PI) / 360));          // 화면에서 1m 가 몇 px 인가
    const half = Math.min(...L.map((s) => s.half)), wide = Math.max(...L.map((s) => Math.hypot(s.cx - x, s.cn - y) + s.half)), k = calm() ? 1 : Math.min(38 / (half * perM), (Math.min(innerWidth, innerHeight) * 0.24) / (wide * perM));   // 건물 반폭 38px 쯤이면 모양이 읽힌다(보고 정함)
    if (seen && k < 1.25) return;
    view ??= [map.controls.target.x, -map.controls.target.z, dist]; const ms = calm() ? 0 : 420 / SPEEDS[speed];
    map.flyTo(x, y, Math.max(560, Math.min(1900, dist) / Math.max(1, k)), ms); await wait(ms + 20);
  }
  /** 다 보여 줬으면 보던 자리로 */
  async function lookBack() { if (!view || calm()) return void (view = null); await wait(520 / SPEEDS[speed]); if (view) map.flyTo(...view, 700 / SPEEDS[speed]); view = null; }
  async function advance(how) {
    if (busy || telling || S().phase !== "run") return;
    if (staged.length) { toast("이번 계획을 확정하거나 뺀다", "warn"); Q("stage").classList.add("nudge"); setTimeout(() => Q("stage")?.classList.remove("nudge"), 500); audio.play("warn"); return; }
    // 이번 달에 답하지 않으면 사라지는 것은 한 번 알리고 넘긴다. 다시 누르면 그대로 진행
    const wait1 = S().events.pendingShock ? ["떠난 자리에 대응하지 않으면 빈 건물로 남는다", "crash"] : S().contracts.some((k) => k.st === "due") ? ["답하지 않으면 계약이 그대로 끝난다", "time"] : S().recruits.some((c) => c.st === "won") ? ["유치한 곳이 자리를 기다린다", "hand"] : null;
    if (wait1 && !advance.asked) { advance.asked = true; toast(...wait1); return; }
    advance.asked = false; busy = true; coach.refresh(); lens = null; world.setLens(null); cancelPick(false); hud.classList.add("busy"); world.showPlan([]); paint();
    await nextFrame(); if (!hud) return void (busy = false);                          // 누른 것이 먼저 보이고 나서 셈한다(분기 끝 달은 핀볼까지 셈해 무겁다)
    const m0 = S().month, months = advanceMonths(run, how), v = SPEEDS[speed]; saveRun(run); restage();
    const all = months.flatMap((r) => r.stops); lastStops = all; let done = 0;
    for (const r of months) { // 지나가는 달: 달마다 공사가 올라가고 완공이 터진다
      const next = Object.keys(r.state.buildings).filter((id) => !world.has(id)); if (next.length) await lookAt(next.map((id) => r.state.buildings[id]));
      const risen = world.sync(r.state, true); done += risen.length; world.buildMarks(r.state); audio.play("month"); map.passMonth(START.m + r.state.month, calm() ? 0 : (months.length > 1 ? 420 : 520) / v); renderRes(r.state);
      let i = 0;
      for (const [bid, s] of risen) { const b = r.state.buildings[bid]; setTimeout(() => { const p = map.screenOf(s.cx, s.cn, s.h + 6); audio.play("build"); if (!p) return; const q = map.screenOf(s.cx, s.cn, 0) ?? p, w = Math.max(14, Math.min(90, (s.half * innerHeight) / (2 * map.camera.position.distanceTo(map.controls.target) * Math.tan((map.camera.fov * Math.PI) / 360)))); fx.dust(q[0], q[1] + w * 0.45, 26, w); fx.sparkle(p[0], p[1], "#ffcf4a", 34, w); fx.floaty(`완공 +${fmt(b.score)}`, p[0], p[1] - 10, "#ffcf4a", 24); if (s.card.tier === "L" || s.card.tier === "LM") { fx.show(4, 1.1); fx.shake(true); } }, (120 + i++ * 330) / v); }
      await wait(((months.length > 1 ? 300 : 160) + Math.min(3, risen.length) * 240) / v);
    }
    await lookBack(); busy = false; hud.classList.remove("busy"); const n = S().month - m0, note = all.filter((x) => x.kind === "noticeClose"), cancel = all.filter((x) => x.kind === "cancel").length, stall = all.filter((x) => x.kind === "stall").length;
    toast([`${n}개월 지남`, done && `완공 ${done}`, stall && `공사 중단 ${stall}`, cancel && `해지 ${cancel}`, ...note.map((x) => (x.met ? `국비 +${fmt(x.amount)}` : "국비 놓침"))].filter(Boolean).join(" · "), stall || cancel ? "warn" : "time");
    if (note.some((x) => x.met)) { fx.coins(innerWidth / 2, innerHeight * 0.35, 80); audio.play("coin"); }
    telling = true; await renderSoft(); if (!hud) return; await after(all);                                     // 연출을 다 본 뒤에 도움말 — 집적이 터지는 화면 위로 설명 창이 겹치지 않게
    if (hud && S().phase === "run") { coach.refresh(); coach.noticeNew(); }
  }
  // 멈춘 까닭을 하나씩 보여 주고 고르게 한다(RUN-07)
  async function after(stops) {
    if (S().phase !== "run") stops = stops.filter((s) => !["shock", "expire"].includes(s.kind)); // 해가 넘어가는 달이면 결산부터. 고를 것은 새해 첫 달 말풍선에 남는다
    telling = true; coach.refresh(); // 보여 주는 사이(창과 창 사이 짧은 틈)에 진행을 누르면 창이 겹친다
    try { for (const s of stops) {
      if (s.kind === "shock") await shock(s);
      else if (s.kind === "recruit") await recruitResult(s);
      else if (s.kind === "agg") await aggBurst(s);
      else if (s.kind === "main") await mainBurst(s);
      else if (s.kind === "recover") toast(s.choice === "A" ? "떠난 자리에 다시 들어왔다" : `빈 건물이 ${ro(SEC[s.sector])} 바뀌었다`, "check");
      else if (s.kind === "contractOver") toast(s.left ? "계약이 끝나 떠났다" : "지원 없이 남기로 했다", s.left ? "warn" : "check");
      else if (s.kind === "expire") { const k = S().contracts.find((x) => x.id === s.id); if (k?.st === "due") await renewAsk(k); }
      else if (s.kind === "chance") { audio.play("good"); const b = world.blockMap.get(s.blockId); if (fresh("mini:" + s.mini)) map.flyTo(...b.centroid, 1500); }
    }
    if (S().phase === "run" && S().pinball) await pinball("분기 결산");
    } finally { telling = false; }
    if (S().phase === "yearEnd") return yearEnd();
    if (S().phase === "ended") return ended();
    if (stops.length || drawn !== S()) render(); else { coach.refresh(); coach.noticeNew(); }
  }
  const aid = (c) => (["industry", "shop"].includes(mainOf(card(c.cardId))) ? "세금 감면" : "임대료 지원");   // 연구원·공공기관·대학·병원은 세금을 깎아 줄 일이 없다
  const cardShort = (c) => `${builtName(card(c.cardId))} ${String(c.no).padStart(2, "0")}`; // 실제 상호를 쓰지 않는다(BLK-08)
  async function pinball(title) {
    if (!E.board(S(), E.ctxOf(S())).pins.length) { step(run, { t: "commit", actions: [{ type: "mini", kind: "pinball", drops: [] }] }); saveRun(run); restage(); return; } // 핀이 될 건물이 아직 없으면 판을 열지 않는다
    await wait(300); fx.clear(); ui.querySelector(".toast")?.remove(); // 완공 연출을 보고 나서
    met("mini:pinball"); await coach.hint("pinball"); audio.mood(2); hud?.classList.add("away");
    const cover = setTimeout(() => (map.app.covered = true), 500), drops = await playPinball({ state: S(), data, fx, audio, title }).finally(() => { clearTimeout(cover); map.app.covered = false; map.touch(200); }); audio.mood(0); hud?.classList.remove("away");
    step(run, { t: "commit", actions: [{ type: "mini", kind: "pinball", drops }] }); saveRun(run); restage();
  }
  async function chance(c) {
    if (busy || telling || ui.querySelector("[data-win]") || S().phase !== "run") return; cancelPick(false); met("mini:" + c.kind); audio.play("click");
    if (c.kind === "dice") { const r = await playDice({ state: S(), ch: c, audio, fx }); if (r) { const x = instant({ type: "mini", kind: "dice", id: c.id, reroll: r }); if (x) toast(`놀이 점수 +${fmt(x.preview.score)}`, "dice"); } else render(); return; }
    const r = await playPuzzle({ state: S(), ch: c, audio, fx, openLevel: profile.puzzle ?? 1 }); if (!r) return render();
    const x = instant({ type: "mini", kind: "puzzle", id: c.id, ...r }); if (!x || r.giveUp) return;
    toast(`놀이 점수 +${fmt(x.preview.score)}`, "puzzle"); if (x.preview.mult === 3 && r.level === (profile.puzzle ?? 1) && r.level < 3) { profile.puzzle = r.level + 1; saveProfile(profile); toast(`${["", "6×6", "9×9"][r.level]} 퍼즐이 열렸다`, "puzzle"); } // RUN-15
  }

  // ---------- 고르는 창 ----------
  const ask = (o) => new Promise((done) => { const el = win({ ...o, clear: false }); o.wire(el, (v) => { el.remove(); done(v); }); });
  const btn = (el, k, f) => { const b = el.querySelector(`[data-k="${k}"]`); if (b) b.onclick = () => { audio.play("click"); f(b); }; };
  async function shock(s) {
    audio.play("shock"); fx.shake(true);
    if (s.shock === "leave") { const b = world.blockMap.get(s.target.blockId); map.flyTo(...b.centroid, 1300); await wait(700); return respondAsk(); }
    const T = s.shock === "fundCut" ? ["국비 삭감", "coin", `${s.months}개월 동안 국비 공고 금액이 줄어든다`] : ["인근 시가 나섰다", "warn", `${s.months}개월 동안 ${SEC[s.sector]} 경쟁이 붙는다`]; met("ev:" + s.shock);
    await ask({ ribbon: `${ic("bolt")} 돌발`, color: "rb-red", width: 440, cls: "shockwin", body: `<div class="shk">${ic(T[1])}<b>${T[0]}</b><p>${T[2]}</p></div>`, foot: `<span class="grow"></span><button class="gbtn" data-k="ok">알았다</button>`, wire: (el, d) => btn(el, "ok", d) });
  }
  async function respondAsk() {
    const st = S(), o = E.respondOptions(st, coef), t = st.events.pendingShock; if (!o) return; met("ev:leave");
    const r = await ask({ ribbon: `${ic("bolt")} 돌발 · ${t.cardId ? "유치한 곳이 떠난다" : "공장이 떠난다"}`, color: "rb-red", width: 640, cls: "shockwin", body: `<div class="shk">${ic("crash")}<b>${iga(t.cardId ? builtName(card(t.cardId)) : "공장")} 문을 닫는다</b><p class="num">일자리 −${fmt(t.jobs)}${o.crisis ? ` · 대응하면 위기 지원 +${fmt(o.fund)}, 비용은 절반으로 적었다` : ""}</p></div>
      <div class="choices"><button class="opt" data-c="A" ${o.A.cost > st.cash + o.fund ? "disabled" : ""}>${ic("hand")}<b>다시 채운다</b><span class="num">${fmt(o.A.cost)} · ${o.A.months}개월</span>${o.A.cost > st.cash + o.fund ? "<span>금고가 모자란다</span>" : ""}</button>
        <button class="opt" data-c="B" ${o.B.cost > st.cash + o.fund ? "disabled" : ""}>${ic("build")}<b>쓰임을 바꾼다</b><span class="num">${fmt(o.B.cost)} · ${o.B.months}개월</span>${o.B.cost > st.cash + o.fund ? "<span>금고가 모자란다</span>" : ""}</button><button class="opt" data-c="C">${ic("time")}<b>그냥 둔다</b><span>빈 건물로 남는다</span></button></div><div class="secpick hidden">${o.B.sectors.map((s) => `<button data-s="${s}" title="${SEC[s]}">${secIc(s)}<small>${SEC[s]}</small></button>`).join("")}</div>`,
      foot: "", wire: (el, d) => { el.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { audio.play("click"); if (b.dataset.c === "B") { const pk = el.querySelector(".secpick"); pk.classList.remove("hidden"); b.classList.add("on"); pk.scrollIntoView({ block: "end" }); /* 휴대폰에서는 고를 부문이 창 아래로 잘려 끝 둘이 안 보인다 */ } else d({ choice: b.dataset.c }); })); el.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => d({ choice: "B", sector: b.dataset.s }))); } });
    instant({ type: "respond", ...r }, "commit"); if (F("replan")) await replanAsk();
  }
  // 돌발 직후에는 수수료 없이 재정비할 수 있다(PLN-07)
  async function replanAsk() {
    const st = S(), p = E.evalReplan(st, E.ctxOf(st), st.plan); if (!p.ok || !p.free) return;
    const yes = await ask({ ribbon: `${ic("map")} 재정비`, color: "rb-blue", width: 420, body: `<div class="shk calm">${ic("map")}<b>지금은 수수료가 없다</b><p>심의 ${p.months}개월 동안 새로 착공하지 못한다</p></div>`, foot: `<button class="gbtn white" data-k="no">그대로</button><span class="grow"></span><button class="gbtn" data-k="ok">계획 고치기</button>`, wire: (el, d) => { btn(el, "no", () => d(false)); btn(el, "ok", () => d(true)); } });
    if (!yes) return; met("fn:replan");
    await new Promise((done) => { const el = scr.plan({ st, start: st.plan, clear: false, ribbon: `${ic("map")} 재정비<small>심의 ${p.months}개월</small>`, foot: "이 계획으로", onBack: () => { el.remove(); done(); }, onGo: (P) => { el.remove(); instant({ type: "replan", plan: P }, "commit"); done(); } }); });
  }
  async function recruitResult(s) {
    const c = S().recruits.find((x) => x.id === s.id); audio.play(s.ok ? "good" : "bad"); if (s.ok) fx.confetti(90);
    const go = await ask({ ribbon: `${ic("hand")} 협상 결과`, color: s.ok ? "rb-gold" : "rb-red", width: 440, body: `<div class="shk ${s.ok ? "calm" : ""}"><span class="bigart">${cardArt(card(c.cardId))}</span><b>${cardShort(c)}</b><p class="num">${s.ok ? "온다" : "거절"} · 성사 가능성 ${pct(s.p)}</p></div>`, foot: `<span class="grow"></span><button class="gbtn" data-k="ok">${s.ok ? "자리 고르기" : "닫기"}</button>`, wire: (el, d) => btn(el, "ok", d) });
    if (s.ok) startPlace(c);
  }
  async function renewAsk(k) {
    const st = S(), c = st.recruits.find((x) => x.id === k.id), P = [1, 2, 3, 4, 5].map((y) => E.preview(st, { type: "renew", id: k.id, years: y })); let y = 3;
    const r = await ask({ ribbon: `${ic("time")} 계약 만료`, color: "rb-orange", width: 480, body: `<div class="shk calm"><span class="bigart">${cardArt(card(c.cardId))}</span><b>${cardShort(c)}</b></div><div class="opts big"><span>${aid(c)} 연장</span>${P.map((p, i) => `<button class="mini" data-y="${i + 1}">${i + 1}년</button>`).join("")}</div><div class="prob" data-k="pr"></div>`,
      foot: `<button class="gbtn white" data-k="no">연장하지 않는다</button><span class="grow"></span><button class="gbtn" data-k="ok">제안</button>`, wire: (el, d) => { const up = () => { el.querySelectorAll("[data-y]").forEach((b) => b.classList.toggle("on", +b.dataset.y === y)); el.querySelector('[data-k="pr"]').innerHTML = probBar(P[y - 1].p) + `<small class="num">해마다 −${fmt(P[y - 1].yearly)}</small>`; }; el.querySelectorAll("[data-y]").forEach((b) => (b.onclick = () => { y = +b.dataset.y; audio.play("click"); up(); })); btn(el, "no", () => d(null)); btn(el, "ok", () => d(y)); up(); } });
    const x = instant(r ? { type: "renew", id: k.id, years: r } : { type: "release", id: k.id }); world.sync(S()); if (!x) return;
    const left = x.outcome?.left; toast(x.outcome?.ok ? "계약을 이었다" : left ? "계약이 끝나 떠났다" : "지원 없이 남기로 했다", left ? "warn" : "check"); audio.play(left ? "bad" : "good");
  }
  const probBar = (p) => `<div class="pbar"><u style="width:${p * 100}%;background:${p > 0.66 ? "var(--ok)" : p > 0.33 ? "var(--gold)" : "var(--bad)"}"></u><b class="num">${pct(p)}</b></div>`;
  async function aggBurst(s) {
    const bs = s.blocks.map((id) => world.blockMap.get(id)), cx = bs.reduce((a, b) => a + b.centroid[0], 0) / bs.length, cn = bs.reduce((a, b) => a + b.centroid[1], 0) / bs.length; map.flyTo(cx, cn, 1300); audio.play("shock"); await wait(650);
    world.paint({ state: S(), zones: new Map(s.blocks.map((id) => [id, COL[s.tag]])) });
    for (const b of bs) { const p = world.near(b.id); if (p) { fx.burst(p[0], p[1], fx.PAL[0], 1.2); await wait(150); } }
    audio.play("big"); fx.show(5, 1.3); const el = h(`<div class="banner" style="--c:${COL[s.tag]}">${ic(s.tag === "food" ? "food" : s.tag)}<span><small>집적 선언</small><b>${TAG[s.tag]}</b></span><em class="num">+${fmt(s.cash)}</em></div>`); ui.append(el); fx.coins(innerWidth / 2, innerHeight * 0.4, 70); await wait(1500); el.remove();
    if (S().phase === "run" && S().aggPicks.includes(s.tag)) await aggPickAsk(s.tag);
  }
  const chooseCards = (ribbon, color, ids, cls, extra = "") => ask({ ribbon, color, width: 720, body: `<div class="row cards wrap ${cls}" data-k="cs"></div>`, foot: extra || `<span class="grow"></span><button class="link" data-k="no">나중에</button>`, wire: (el, d) => { for (const id of ids) { const e = cardEl(card(id), { st: S(), coef }); e.onclick = () => { audio.play("pick"); d(id); }; el.querySelector('[data-k="cs"]').append(e); } btn(el, "no", () => d(null)); } });
  async function aggPickAsk(tag) { const id = await chooseCards(`${ic("up")} 카드 하나를 한 단계 올린다`, "rb-gold", E.aggPickable(S(), E.ctxOf(S()), tag), ""); if (id) instant({ type: "aggPick", tag, cardId: id }, "good"); }
  async function mainBurst(s) {
    audio.play("big"); fx.show(12, 1.7); fx.confetti(260); fx.shake(true); map.orbit(true);
    await ask({ ribbon: "", width: 520, cls: "mainwin", body: `<div class="crowned" style="--c:${COL[s.sector]}">${ic("crown")}<small>주력산업 선포</small><b>${SEC[s.sector]} 도시</b><div class="bigart">${cardArt(card(s.card))}</div><p>전설 카드 · ${card(s.card).name}</p></div>`, foot: `<span class="grow"></span><button class="gbtn" data-k="ok">받는다</button>`, wire: (el, d) => btn(el, "ok", d) }); map.orbit(false); if (S().phase === "run") await mainCardAsk();
  }
  async function mainCardAsk() {
    const id = S().main.offer; if (!id) return; if (S().deck.includes(id)) return void instant({ type: "mainCard", replace: null }, "good");
    const r = await chooseCards(`${ic("crown")} ${card(id).name}와 바꿀 카드<small>고르지 않으면 받지 않는다</small>`, "rb-gold", S().deck, "small", `<button class="link" data-k="no">받지 않는다</button>`); instant({ type: "mainCard", replace: r }, r ? "good" : null);
  }

  // ---------- 유치(REC) ----------
  function recruitPanel(lp) {
    const st = S(), L = st.recruits.filter((c) => ["open", "talk", "won"].includes(c.st)), K = st.contracts.filter((k) => k.st !== "over");
    lp.innerHTML = `<h4 style="--c:#22b573"><span class="sic" style="--c:#22b573">${ic("hand")}</span>유치</h4>${row("가용 일손", fmt(E.freeLabor(st, coef)))}<div class="clist">${L.map((c) => `<button class="cand ${c.st}" data-id="${c.id}"><span class="oart">${cardArt(card(c.cardId))}</span><span><b>${cardShort(c)}</b><small class="num">일자리 ${fmt(c.jobs)} · ${{ open: `${aid(c)} ${c.tax}년 원함`, talk: `협상 중 ${pct(c.p)}`, won: "자리 고르기" }[c.st]}</small></span></button>`).join("") || `<p class="empty">${st.deck.some((id) => card(id).kind === "recruit") ? "아직 오겠다는 곳이 없다. 해마다 몇 곳씩 찾아온다" : "덱에 유치 카드가 없어 찾아오는 곳이 없다"}</p>`}</div>
      ${K.length ? `<hr><small>계약</small>${K.map((k) => { const c = st.recruits.find((x) => x.id === k.id); return row(c ? cardShort(c) : "기업", k.st === "due" ? "만료" : `${k.until - st.month}개월 남음`, k.until - st.month <= 8 ? "bad" : ""); }).join("")}` : ""}`;
    lp.querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => { const c = st.recruits.find((x) => x.id === b.dataset.id); audio.play("click"); if (c.st === "won") startPlace(c); else if (c.st === "open") negotiate(c); else toast("다음 달에 답이 온다", "hand"); }));
  }
  async function negotiate(c) {
    const o = { tax: c.tax, land: c.land, road: c.road }, cd = card(c.cardId); met("card:" + c.cardId);
    const r = await ask({ ribbon: `${ic("hand")} 유치 협상`, color: "rb-blue", width: 600, body: `<div class="nego"><span class="bigart">${cardArt(cd)}</span><div><b>${cardShort(c)}</b><p>${cardDesc(cd).replace(/^협상해서 데려온다\. /, "")}</p><p class="num">일자리 ${fmt(c.jobs)} · 필요한 일손 ${fmt(c.labor)}</p></div></div>
        <div class="opts big"><span>${aid(c)}<small>원함 ${c.tax}년</small></span>${[0, 1, 2, 3, 4, 5].map((y) => `<button class="mini" data-y="${y}">${y}년</button>`).join("")}</div><div class="opts big"><span>부지${c.land ? "<small>원함</small>" : ""}</span><button class="mini" data-b="land">시가 마련</button></div><div class="opts big"><span>진입도로${c.road ? "<small>원함</small>" : ""}</span><button class="mini" data-b="road">시가 낸다</button></div><div class="prob" data-k="pr"></div>`,
      foot: `<button class="gbtn white" data-k="no">닫기</button><span class="grow"></span><button class="gbtn" data-k="ok">제안하기</button>`, wire: (el, d) => {
        const up = () => { const p = E.preview(S(), { type: "negotiate", id: c.id, offer: o }); el.querySelectorAll("[data-y]").forEach((b) => b.classList.toggle("on", +b.dataset.y === o.tax)); el.querySelectorAll("[data-b]").forEach((b) => b.classList.toggle("on", o[b.dataset.b])); if (!p.parts) return; el.querySelector('[data-k="pr"]').innerHTML = `<small>성사 가능성</small>${probBar(p.p)}<div class="parts">${Object.entries(p.parts).filter(([, v]) => Math.abs(v) > 0.004).map(([k, v]) => `<span class="${v < 0 ? "bad" : "ok"} num">${RPART[k] ?? k} ${v > 0 ? "+" : "−"}${Math.round(Math.abs(v) * 100)}</span>`).join("")}</div><small class="num" data-k="taxcost">${o.tax ? `${aid(c)} ${o.tax}년 · 해마다 −${fmt(p.yearly)} · 모두 −${fmt(p.total)}` : `${aid(c)} 없음 · 해마다 나가는 돈 0`}${o.land || o.road ? ` · 자리를 고를 때 ${[o.land && "부지 값", o.road && `도로 값 ${fmt(coef.get("cost.road").cost)}`].filter(Boolean).join(", ")}` : ""}</small>`; el.querySelector('[data-k="ok"]').disabled = !p.ok; };
        el.querySelectorAll("[data-y]").forEach((b) => (b.onclick = () => { o.tax = +b.dataset.y; audio.play("click"); up(); })); el.querySelectorAll("[data-b]").forEach((b) => (b.onclick = () => { o[b.dataset.b] = !o[b.dataset.b]; audio.play("click"); up(); })); btn(el, "no", () => d(null)); btn(el, "ok", () => d(o)); up(); } });
    if (r && instant({ type: "negotiate", id: c.id, offer: r }, "commit")) toast("다음 달에 답이 온다", "hand");
  }

  // ================= 결산(SCN-08) =================
  async function yearEnd() {
    const ys = S().yearScores.at(-1); cancelPick(false);
    if (S().pinball) await pinball(`${ys.n}년차 결산`);
    showHud(false); world.marksOn = false; coach.hint("year");
    scr.year({ st: S(), onNext: (choices) => { step(run, { t: "yearEnd", choices }); saveRun(run); lastStops = []; enter(true); } });
  }
  async function ended() {
    const n = S().yearScores.at(-1)?.n; cancelPick(false); if (S().pinball) await pinball(`${n}년차 결산`);
    showHud(false); world.marksOn = false;
    for (const id of S().deck) seen.add("card:" + id);
    const rec = await record(run); profile = rec.profile; clearRun(); const more = [...seen].filter((k) => k.startsWith("card:")), i = LADDER.indexOf(run.taskId), nx = LADDER[i + 1];
    const cards = meet(data, profile, more); await saveProfile(profile); rec.cards.push(...cards); const r0 = run;
    await scr.end({ st: S(), seed: S().seed, rec, onHome: () => leave("home", home), onRetry: () => brief(r0.taskId, r0.seed), onNew: () => brief(r0.taskId), onNext: nx ? () => (dirty() ? reopen("ladder") : (world.clearAll(), ladder(nx))) : null, onRenew: () => { step(run, { t: "renew", seed: newSeed() }); saveRun(run); staged = []; stagedState = S(); planning(); } });
  }
  const leave = (hash, f) => { if (dirty()) return reopen(hash); world.clearAll(); run = null; f(); };

  // ---------- 자판 ----------
  addEventListener("keydown", (e) => {
    if (e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName) && e.key !== "Escape") return; const w = ui.querySelector("[data-win]:last-of-type");
    if (e.key === "Escape") { if (w?.querySelector('[data-k="back"]') && hud) return w.querySelector('[data-k="back"]').click(); if (!w && hud) { if (pick) cancelPick(); else if (sel) { sel = null; Q("vp").classList.add("hidden"); render(); } else if (lens) setLens(null); } return; }
    if (w || !hud || busy || telling) return;
    if (e.code === "Space") { e.preventDefault(); document.activeElement?.blur?.(); advance(1); } else if (e.key === "Enter") { const a = hud.querySelector('.vp:not(.hidden) [data-k="add"]:not(:disabled)'); e.preventDefault(); if (a) a.click(); else commit(); } else if (e.key === "z" || e.key === "ㅋ") undo();
  });
  addEventListener("resize", () => hud && renderHand());
  document.addEventListener("pointerdown", () => audio.start(), { once: true });
  let toastT = 0;
  function toast(text, icon = "check") { document.querySelector(".toast")?.remove(); const t = h(`<div class="toast" role="status">${ic(icon)}<span></span></div>`); t.lastElementChild.textContent = text; document.body.append(t); /* 연출 판(#fx)보다 위에 — 동전이 글자를 가리지 않게 */ clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 3200); }

  // 검수 약속(scripts/qa/sim_test.py)
  window.__sim = { openBlock, seats: (a) => world.place(a).seats, showGhost: (a) => world.showGhost(a), data, get state() { return run?.state; }, get staged() { return staged; }, get busy() { return busy; }, get settled() { return !busy && !telling && !coach.pending; }, get sites() { return world.sites; }, get planned() { return world.planned; }, get mine() { return world.mine; }, get marks() { return world.marks; }, get hiddenN() { return world.hiddenN; }, get lens() { return lens; }, get ghost() { return world.ghost; }, get profile() { return profile; }, get coach() { return coach.active; }, bestBlock, blockScreen: (id) => world.near(id), placeable: (id) => { const c = card(id); return data.blocks.filter((b) => world.empties(stagedState, b, c).length).map((b) => b.id); }, map, E, ready: true };
  const q = new URLSearchParams(location.hash.slice(1)); if (location.hash) history.replaceState(null, "", location.pathname);
  // 주소 끝에 #speed 를 붙여 열면 저절로 재고 크게 보여 준다(SCN-11) — 실제 기기 값은 그 기기에서만 나오므로, 링크 한 번으로 끝나게. 값은 어디에도 보내지 않는다
  async function speedPage() {
    map.orbit(false); map.flyTo(map.home[0], map.home[1], map.homeDist, 0); toast("이 기기의 속도를 재고 있어요", "time");
    for (let i = 0; i < 40 && map.tiles.all.some((T) => T.gLoading || T.data === 1); i++) await new Promise((f) => setTimeout(f, 250));
    const r = await map.speedTest(9000, 3000); if (!r) return home();
    const el = win({ ribbon: `${ic("time")} 이 기기의 속도`, width: 420, cls: "speedwin", body: `<div class="bigscore num">${r.fps}</div><p>1초에 그리는 장수 · <b>${r.fps >= 50 ? "아주 부드러워요" : r.fps >= 28 ? "부드러워요" : "느려요"}</b></p><small class="num">가장 느릴 때 ${r.low}장 · 화질 ${["낮음", "보통", "높음"][r.level]} · 화면 ${innerWidth}×${innerHeight} (${devicePixelRatio}배)<br><span data-k="gpu"></span></small>`,
      foot: `<button class="gbtn white" data-k="again">다시 재기</button><span class="grow"></span><button class="gbtn" data-k="go">게임하기${ic("play")}</button>` });
    el.querySelector('[data-k="gpu"]').textContent = map.gpuName(); el.querySelector('[data-k="again"]').onclick = () => reopen("speed"); el.querySelector('[data-k="go"]').onclick = () => { closeWin(); home(); };
  }
  if (q.has("speed")) speedPage(); else if (LADDER.includes(q.get("task"))) brief(q.get("task"), +q.get("seed") || newSeed()); else if (+q.get("seed")) brief("t1", +q.get("seed")); else if (q.has("ladder")) ladder(); else home();
}
createApp.loadData = loadData;
