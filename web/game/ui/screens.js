// 판 밖의 화면 — 첫 화면 · 과제 사다리 · 부임 · 계획 · 덱 · 연말/최종 결산 · 도감 · 설정. 판 안(한 달)은 app.js.
// 규칙: SCN-02(시작 순서) · SCN-08(결산) · SCN-10(덱 빌딩) · SCN-13(잠긴 칸은 실루엣) · RUN-15(사다리) · RUN-16(도감) · EVT-03(여건) · PLN-02~05 · SCR-08·09.
import { h, ic, fmt, sgn, pct, inSec, ym, ymOf, calm, medal, secIc, SEC, COL, ORDER, MULT_NAME, MULT_ICON, KIND, mainOf } from "./base.js";
import { cardEl, cardArt, cardName, cardDesc, shownCost, shownMonths, suggestDeck } from "./cards.js";
import { art } from "./models.js";
import { E, LADDER, rungOpen } from "../index.js";

const ui = () => document.getElementById("ui");
export const closeWin = () => ui().querySelectorAll("[data-win]").forEach((e) => e.remove());
/** 가운데 창 */
export function win({ ribbon, color = "rb-orange", body, foot = "", width = 560, cls = "", steps = null, clear = true }) {
  if (clear) closeWin();
  document.querySelector(".toast")?.remove();                               // 「한 달 지남」 알림이 창의 제목·단추를 덮지 않게
  const el = h(`<div data-win class="${cls}"><div class="dimmer"></div>${steps ? `<div class="steps">${steps.list.map((t, i) => `<span class="${i < steps.at ? "done" : i === steps.at ? "on" : ""}">${i < steps.at ? ic("check") : i + 1}<b>${t}</b></span>`).join("")}</div>` : ""}<div class="win" role="dialog" style="width:${width}px">${ribbon ? `<div class="ribbon ${color}">${ribbon}</div>` : ""}<div class="wbody" data-body></div>${foot ? `<div class="foot">${foot}</div>` : ""}</div></div>`);
  el.querySelector("[data-body]").append(...(typeof body === "string" ? [...h(`<div>${body}</div>`).childNodes] : [body]));
  ui().append(el); return el;
}
const RUNG = { t1: ["apt", "house"], t2: ["school", "park"], t3: ["factory", "hospital"], std: ["cityParkLM", "bigCorp"], free: ["campusLM", "stationLM"] };
/** 하는 법 네 걸음 — 첫 과제와 도움말이 같이 쓴다 */
const HOW = `<div class="how">${[["card", "카드 고르기"], ["map", "땅 고르기"], ["check", "확정"], ["play", "진행"]].map(([i, t], k) => `<span><i>${ic(i)}</i><b>${k + 1}. ${t}</b></span>`).join(`<u></u>`)}</div>`;
const wind = (v) => `<span class="wind w${v}">${v > 0 ? ic("up") + "순풍" : v < 0 ? ic("down") + "역풍" : "평범"}</span>`;
const OUT = { park: "인근 시 산업단지 조성", mall: "인근 시 대형 상업시설 개장", rule: "상위 기관 규제 강화", none: "특이사항 없음", rail: "광역철도 계획 발표", road: "광역 도로 신설", exodus: "인근 시 인구 유출" };
const OUTFX = { park: "유치 성사 −15%p · 산업이 천천히 찬다", mall: "상권이 덜 필요하다", rule: "단지가 비싸고 늦다", none: "", rail: "교통 점수 ×1.3 · 유입 ↑", road: "유치 성사 +10%p · 산업이 빨리 찬다", exodus: "유입 ×1.2" };
export function eraLines(c) {
  const e = c.era, L = [];
  if (e.econ) L.push([e.econ, e.econ > 0 ? "호황" : "불황", e.econ > 0 ? "수입 ×1.1 · 비용 ×1.05" : "수입 ×0.9 · 비용 ×0.95"]);
  if (e.fund) L.push([e.fund, e.fund > 0 ? "균형발전 드라이브" : "긴축 재정", e.fund > 0 ? "국비 공고 ×1.5" : "국비 공고 ×0.5"]);
  if (e.industry) L.push([1, `${SEC[e.sector]} 호황`, `${SEC[e.sector]} 점수 ×1.3`]);
  if (e.popTrend) L.push([e.popTrend, e.popTrend > 0 ? "인구 유입기" : "인구절벽", e.popTrend > 0 ? "유입 ×1.5" : "유입 ×0.5"]);
  return L.length ? L : [[0, "평범한 시대", ""]];
}
export function condTiles(c) {
  if (!c?.outside && !c?.era) return "";
  const w = E.windOf(c);
  return `<div class="cond"><div class="tile"><h5>시대 ${wind(w.era)}</h5>${eraLines(c).map(([v, t, s]) => `<p class="w${v}"><b>${t}</b><small>${s}</small></p>`).join("")}</div>
    <div class="tile"><h5>외부 ${wind(w.outside)}</h5><p class="w${w.outside}"><b>${OUT[c.outside] ?? OUT.none}</b><small>${OUTFX[c.outside] ?? ""}</small></p><div class="hard" title="난이도">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= w.hard ? "on" : ""}"></i>`).join("")}</div></div></div>`;
}

export function createScreens({ data, fx, audio, map, toast, getProfile }) {
  const coef = data.coef, num = (v) => E.taskNum(coef, v), taskOf = (id) => data.tasks.find((t) => t.id === id);
  const click = (el, k, fn) => { const b = el.querySelector(`[data-k="${k}"]`); if (b) b.onclick = (e) => { audio.start(); audio.play("click"); fn(e); }; return b; };
  /** 목표 한 줄 */
  const goalText = (g) => ({ fill: () => `${SEC[g.s]} 충족률 ${Math.round(num(g.v) * 100)}%`, pop: () => `인구 +${fmt(Math.ceil(data.start.pop0.night * (num(g.v) - 1)))}`, all: () => `모든 부문 ${Math.round(num(g.v) * 100)}%`, agg: () => `집적 ${num(g.v)}개`, score: () => `점수 ${fmt(num(g.v))}`, grade: () => `등급 ${g.v} 이상`, declared: () => "주력산업 선포", noStall: () => "공사 중단 없음" }[g.t]?.() ?? g.t);
  const goalIcon = (g) => (g.s ? ic(g.s) : ic({ pop: "people", all: "scale", agg: "magnet", score: "star", grade: "star" }[g.t] ?? "check"));

  // ---------- 첫 화면 ----------
  function title({ saved, onStart, onResume, onCodex, onSet }) {
    closeWin(); map.orbit(true);
    const live = saved?.state && saved.state.phase !== "ended", t = live && taskOf(saved.taskId);
    const el = h(`<div data-win class="title"><div class="logo"><div class="l1">충북혁신도시</div><div class="l2">키우기</div></div>
      <div class="tmenu">${live ? `<button class="gbtn xl" data-k="resume">${ic("play")}<span>이어하기<small>${t.title} · ${saved.state.month}/${saved.state.length}개월</small></span></button>` : ""}
      <button class="gbtn ${live ? "white" : "xl"}" data-k="start">${live ? ic("map") : ic("play")}<span>${live ? "과제 고르기" : "시작"}</span></button>
      <div class="tsub"><button class="gbtn white" data-k="codex">${ic("book")}<span>도감</span></button><button class="gbtn white" data-k="set">${ic("gear")}<span>설정</span></button></div></div>
      <div class="tart">${["apt", "park", "school"].map((x) => art(x)).join("")}</div></div>`);
    ui().append(el);
    click(el, "start", onStart); click(el, "resume", onResume); click(el, "codex", onCodex); click(el, "set", onSet);
  }

  // ---------- 과제 사다리(RUN-15) ----------
  function ladder({ onPick, onSkip, onBack, focus = null }) {
    const p = getProfile(); map.orbit(true);
    const now = focus ?? [...LADDER].reverse().find((id) => rungOpen(p, id));
    const el = win({ ribbon: `${ic("map")} 과제<small>${LADDER.filter((id) => p.ladder[id]).length}/${LADDER.length}</small>`, color: "rb-blue", width: 1040, cls: "ladderwin",
      body: `<div class="ladder">${LADDER.map((id, i) => {
        const t = taskOf(id), on = rungOpen(p, id), m = p.ladder[id], rank = { bronze: 1, silver: 2, gold: 3 }[m] ?? 0;
        return `${i ? `<i class="path ${on ? "on" : ""}"></i>` : ""}<button class="rung ${on ? "" : "locked"} ${id === now ? "now" : ""}" data-t="${id}" ${on ? "" : "disabled"} aria-label="${on ? t.title : "잠긴 과제"}"><div class="rart">${RUNG[id].map((x) => art(x)).join("")}</div>
          ${on ? `<b>${t.title}</b><small>${t.sub}</small><div class="rsec">${t.sectorsOn.map((s) => `<i style="color:${COL[s]}">${ic(s)}</i>`).join("")}</div><div class="rfoot"><span>${ic("time")}${t.length}개월</span>${t.goals.bronze.length ? `<span class="rm">${["bronze", "silver", "gold"].map((k, j) => medal(k, j < rank)).join("")}</span>` : ""}</div>${p.best[id] ? `<div class="best num">${ic("star")}${fmt(p.best[id])}</div>` : ""}` : `<div class="lk">${ic("lock")}</div>`}</button>`; }).join("")}</div>`,
      foot: `<button class="gbtn white" data-k="back">뒤로</button>${rungOpen(p, "std") ? "" : `<button class="link" data-k="skip">정규 과제까지 열기</button>`}` });
    el.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { audio.play("click"); onPick(b.dataset.t); }));
    el.querySelector(".rung.now")?.scrollIntoView({ inline: "center", block: "nearest" });
    click(el, "back", onBack); click(el, "skip", onSkip);
  }
  const stepsOf = (t) => ["부임", ...(t.features.plan ? ["계획"] : []), ...(t.features.deckPick ? ["덱"] : [])];

  // ---------- ① 부임 ----------
  function brief({ taskId, seed, run, onGo, onReroll, onBack }) {
    const t = taskOf(taskId), G = t.goals, st = stepsOf(t);
    const el = win({ ribbon: `${ic("scroll")} 부임 · ${ym(0)}<small class="num">판 #${seed}</small>`, width: 620, steps: st.length > 1 ? { list: st, at: 0 } : null,
      body: `<div class="brief"><div class="bart">${RUNG[taskId].map((x) => art(x)).join("")}</div><div><h3>${t.title}</h3><p>${t.sub}</p><div class="bmeta"><span>${ic("time")}${t.length}개월</span><span class="rsec">${t.sectorsOn.map((s) => `<i style="color:${COL[s]}" title="${SEC[s]}">${ic(s)}</i>`).join("")}</span></div></div></div>
        ${taskId === "t1" ? HOW : ""}${G.bronze.length ? `<div class="goals">${["bronze", "silver", "gold"].map((k) => G[k].map((g) => `<div>${medal(k)}<span>${goalIcon(g)}${goalText(g)}</span></div>`).join("")).join("")}</div>` : ""}
        ${t.features.era ? condTiles(run.state.conditions) : ""}`,
      foot: `<button class="gbtn white" data-k="back">뒤로</button><span class="grow"></span>${t.features.era ? `<button class="gbtn white" data-k="reroll">${ic("dice")}다시 뽑기</button>` : ""}<button class="gbtn" data-k="go">${ic("play")}시작</button>` });
    click(el, "back", onBack); click(el, "reroll", onReroll); click(el, "go", onGo);
  }

  // ---------- ② 계획. 판 시작과 재정비가 같이 쓴다 ----------
  function plan({ st, start = null, ribbon, note = "", foot = "계획 확정", onGo, onBack = null, steps = null, clear = true }) {
    const on = ORDER.filter((s) => st.sectorsOn.includes(s)), lo = coef.get("plan.min"), hi = st.small ? coef.get("plan.maxSmall") : coef.get("plan.max");
    let P = { ...(start ?? E.evenPlan(on)) }, active = on[0];
    const costX = (s) => coef.get("cost.planA") - coef.get("cost.planB") * P[s], scoreX = (s) => Math.pow(P[s] / 10, coef.get("score.planExp"));
    const LIFE = ["housing", "edu", "care", "green"], fit = (w) => { // 원하는 비중을 범위 안 정수·합 100 으로
      const out = {}; let sum = 0; const tot = on.reduce((a, s) => a + w(s), 0);
      for (const s of on) { out[s] = Math.max(lo, Math.min(hi, Math.round((w(s) / tot) * 100))); sum += out[s]; }
      for (let g = 0; sum !== 100 && g < 400; g++) { const s = on[g % on.length], d = Math.sign(100 - sum); if (out[s] + d >= lo && out[s] + d <= hi) { out[s] += d; sum += d; } }
      return out; };
    const el = win({ ribbon: ribbon ?? `${ic("map")} 종합계획<small>100점을 나눈다 · 부문마다 ${lo}~${hi}</small>`, color: "rb-blue", width: 660, steps, clear,
      body: `<div class="presets"><button data-p="even">고르게</button><button data-p="life">정주 중심</button><button data-p="econ">경제 중심</button><button data-p="one">한 부문 집중</button></div>
        <div class="plan">${on.map((s) => `<div class="prow" data-r="${s}" style="--c:${COL[s]}">${secIc(s)}<b>${SEC[s]}<em data-crown="${s}">${ic("crown")}</em></b><button class="stp" data-d="-1">−</button><input type="range" min="${lo}" max="${hi}" data-s="${s}" aria-label="${SEC[s]}"><button class="stp" data-d="1">+</button><span class="v num" data-v="${s}"></span><span class="fx num" data-x="${s}"></span></div>`).join("")}</div>${note}`,
      foot: `${onBack ? `<button class="gbtn white" data-k="back">뒤로</button>` : ""}<span class="total"><span data-k="left"></span></span><span class="grow"></span><button class="gbtn" data-k="go">${foot}</button>` });
    const upd = () => {
      const sum = on.reduce((a, s) => a + P[s], 0), top = on.reduce((a, s) => (P[s] > P[a] ? s : a), on[0]);
      for (const s of on) {
        el.querySelector(`[data-v="${s}"]`).textContent = P[s]; el.querySelector(`[data-crown="${s}"]`).classList.toggle("on", s === top);
        const i = el.querySelector(`input[data-s="${s}"]`); i.value = P[s]; i.style.setProperty("--f", `${((P[s] - lo) / (hi - lo)) * 100}%`);
        el.querySelector(`[data-x="${s}"]`).innerHTML = `<i class="${costX(s) <= 1 ? "good" : "bad"}">${ic("coin")}×${costX(s).toFixed(2)}</i><i class="${scoreX(s) >= 1 ? "good" : "bad"}">${ic("star")}×${scoreX(s).toFixed(2)}</i>`;
        el.querySelector(`[data-r="${s}"]`).classList.toggle("on", s === active);
      }
      const L = el.querySelector('[data-k="left"]'); L.innerHTML = sum === 100 ? `${ic("check")} 합 100` : sum < 100 ? `<b class="num">${100 - sum}</b>점 남음` : `<b class="num">${sum - 100}</b>점 넘침`; L.className = sum === 100 ? "ok" : "bad";
      el.querySelector('[data-k="go"]').disabled = sum !== 100;
    };
    el.querySelectorAll("input[type=range]").forEach((i) => { i.oninput = () => { P[i.dataset.s] = +i.value; active = i.dataset.s; audio.play("tick"); upd(); }; });
    el.querySelectorAll(".stp").forEach((b) => (b.onclick = () => { const s = b.parentNode.dataset.r; active = s; P[s] = Math.max(lo, Math.min(hi, P[s] + +b.dataset.d)); audio.play("tick"); upd(); }));
    el.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { audio.play("click"); const k = b.dataset.p; P = fit(k === "even" ? () => 1 : k === "one" ? (s) => (s === active ? 6 : 1) : (s) => (LIFE.includes(s) === (k === "life") ? 2 : 1)); upd(); }));
    click(el, "go", () => onGo({ ...P })); click(el, "back", onBack);
    upd(); return el;
  }

  // ---------- ③ 덱(SCN-10) ----------
  function deck({ st, steps, onGo }) {
    const task = taskOf(st.taskId), usable = data.cards.filter((c) => st.unlocked.includes(c.id) && E.cardUsable(task, c)), pick = new Set();
    const locked = data.cards.filter((c) => !st.unlocked.includes(c.id) && E.cardUsable(task, c));
    let sec = null, kind = null, mine = false;
    const el = win({ ribbon: `${ic("card")} 덱 만들기<small>20종류</small>`, color: "rb-purple", width: 1000, steps, cls: "deckwin",
      body: `<div class="filters"><button data-f="all">전체</button>${st.sectorsOn.map((s) => `<button data-s="${s}" style="color:${COL[s]}" title="${SEC[s]}">${ic(s)}</button>`).join("")}<i></i>${["build", "landmark", "recruit", "policy", "event"].filter((k) => usable.some((c) => c.kind === k)).map((k) => `<button data-q="${k}">${KIND[k]}</button>`).join("")}<i></i><button data-m="1">내 덱만</button></div>
        <div class="collection" data-k="coll"></div><div class="dstat" data-k="stat"></div>`,
      foot: `<button class="gbtn white" data-k="auto">${ic("bulb")}추천 덱</button><button class="gbtn white" data-k="none">비우기</button><span class="grow"></span><b class="cnt num" data-k="cnt"></b><button class="gbtn" data-k="go">덱 확정</button>` });
    const stat = () => {
      const D = [...pick].map((id) => data.cardMap.get(id)), n = (s) => D.filter((c) => inSec(c, s)).length;
      const mo = D.filter((c) => c.months), cs = D.filter((c) => c.cost), avg = (l, f) => (l.length ? l.reduce((a, c) => a + f(c), 0) / l.length : 0), none = st.sectorsOn.filter((s) => !D.some((c) => ["build", "landmark", "recruit"].includes(c.kind) && c.w[s] > 0)); // 행사·제도는 건물이 아니다
      el.querySelector('[data-k="stat"]').innerHTML = `<div class="dbars">${st.sectorsOn.map((s) => `<span title="${SEC[s]}" style="--c:${COL[s]}"><u style="height:${Math.min(100, n(s) * 16)}%"></u><i>${ic(s)}</i></span>`).join("")}</div><div class="dsum"><span>${ic("time")}평균 ${avg(mo, (c) => shownMonths(c, st, coef)).toFixed(1)}개월</span><span>${ic("coin")}평균 ${fmt(avg(cs, (c) => shownCost(c, st)))}</span>${none.length && pick.size ? `<span class="bad">${ic("warn")}${none.map((s) => SEC[s]).join("·")} 건물이 없음</span>` : ""}</div>`;
      el.querySelector('[data-k="cnt"]').textContent = `${pick.size}/20`; el.querySelector('[data-k="go"]').disabled = pick.size !== 20;
    };
    const draw = () => {
      const coll = el.querySelector('[data-k="coll"]'); coll.innerHTML = "";
      const ok = (c) => (!sec || inSec(c, sec)) && (!kind || c.kind === kind) && (!mine || pick.has(c.id));
      for (const c of usable.filter(ok)) { const e = cardEl(c, { cls: pick.has(c.id) ? "in" : "", st, coef }); e.title = cardDesc(c); e.onclick = () => { if (pick.has(c.id)) pick.delete(c.id); else if (pick.size < 20) pick.add(c.id); else { audio.play("undo"); return toast("스무 장이 다 찼다", "card"); } audio.play("pick"); e.classList.toggle("in", pick.has(c.id)); stat(); }; coll.append(e); }
      if (!mine) for (const c of locked.filter(ok)) coll.append(h(`<div class="card lockcard"><div class="art">${cardArt(c)}</div><div class="lk">${ic("lock")}</div></div>`));
      el.querySelectorAll(".filters button").forEach((b) => b.classList.toggle("on", b.dataset.s ? b.dataset.s === sec : b.dataset.q ? b.dataset.q === kind : b.dataset.m ? mine : !sec && !kind && !mine));
      stat();
    };
    el.querySelectorAll(".filters button").forEach((b) => (b.onclick = () => { audio.play("click"); if (b.dataset.s) sec = sec === b.dataset.s ? null : b.dataset.s; else if (b.dataset.q) kind = kind === b.dataset.q ? null : b.dataset.q; else if (b.dataset.m) mine = !mine; else { sec = kind = null; mine = false; } draw(); }));
    click(el, "auto", () => { pick.clear(); suggestDeck(data, st, usable).forEach((id) => pick.add(id)); draw(); }); click(el, "none", () => { pick.clear(); draw(); });
    click(el, "go", () => onGo([...pick])); draw();
  }

  // ---------- 결산 공통: 배수가 하나씩 켜진다 ----------
  /** 결산 연출의 걸음. 빈 곳을 누르면 남은 기다림을 건너뛰고, 창을 떠났으면 그 자리에서 멈춘다(다음 화면 위에서 소리·폭죽이 이어지지 않게) */
  function pacer(el) {
    let fast = false, go = null; el.addEventListener("pointerdown", (e) => { if (e.target.closest("button, .card")) return; fast = true; go?.(); });
    const live = () => new Promise((r) => el.isConnected && r());
    return { fast: () => fast || !el.isConnected, live, hold: (ms) => new Promise((r) => { const t = setTimeout(end, fast ? 0 : ms); function end() { clearTimeout(t); go = null; r(); } go = end; }).then(live) };
  }
  async function light(box, list, hold, onEach) { let m = 1, k = 0; for (const [name, v] of list) { await hold(260); m *= v; box.append(h(`<div class="mbig"><span>${ic(MULT_ICON[name] ?? "star")}${MULT_NAME[name] ?? name}</span><b class="num">×${+v.toFixed(2)}</b></div>`)); audio.play("mult", ++k * 2); fx.shake(k > 2); onEach?.(m); } return m; }

  // ---------- 연말 결산(SCR-08): 배수 → 연점수 → 보상 → 내년 여건 ----------
  async function year({ st, onNext }) {
    const ys = st.yearScores.at(-1), rw = st.settle.reward, ups = new Set(), max = coef.get("cost.lvAt").length + 1; let newCard = null, replace = null, replan = null;
    const all = Object.entries(ys.mults); if (ys.weight !== 1) all.push([`${ys.n}년차`, ys.weight]);
    const miss = ["agg", "supplyCtrl", "fillGap"].filter((k) => !ys.mults[k] && (k !== "agg" || st.features.agg));
    const el = win({ ribbon: `${ic("star")} ${ys.n}년차 결산<small>${ymOf(st)}</small>`, color: "rb-gold", width: 700, cls: "yearwin",
      body: `<div class="formula"><div class="fcell"><small>기본 점수</small><b class="num">${fmt(ys.base)}</b></div><div class="mults"></div></div>${miss.length ? `<div class="missed">${miss.map((k) => `<span>${ic(MULT_ICON[k])}${MULT_NAME[k]}</span>`).join("")}</div>` : ""}
        ${ys.miniShare ? `<div class="minirow">${ic("ball")}놀이 점수<b class="num">+${fmt(ys.miniShare)}</b></div>` : ""}<div class="bigscore num" data-k="score">0</div>
        <div class="rewards hidden" data-k="rw"><div class="rwline">${ic("coin")}금고 보상<b class="num">+${fmt(rw.cash)}</b></div>
        ${rw.upgrades ? `<h5>${ic("up")}카드 올리기 <em class="num" data-k="un">0/${rw.upgrades}</em></h5><div class="row cards" data-k="ups"></div>` : ""}
        ${rw.newCardOffer.length ? `<h5>${ic("gift")}새 카드 하나<small>덱의 한 장과 바꾼다</small></h5><div class="row cards" data-k="offer"></div><div class="row cards sm hidden" data-k="rep"></div>` : ""}
        ${st.settle.next ? `<h5>${ic("horn")}내년 여건</h5>${condTiles(st.settle.next)}` : ""}</div>`,
      foot: `${st.features.replan ? `<button class="gbtn white hidden" data-k="replan">${ic("map")}재정비</button>` : ""}<span class="grow"></span><button class="gbtn hidden" data-k="go">다음 해${ic("play")}</button>` });
    const sc = el.querySelector('[data-k="score"]');
    const pc = pacer(el); await light(el.querySelector(".mults"), all, pc.hold); await fx.countUp(sc, 0, ys.score, 900, fmt, () => audio.play("tick"), pc.fast); await pc.live(); sc.classList.add("pop"); audio.play("coin"); fx.coins(innerWidth / 2, innerHeight * 0.4, 50);
    el.querySelectorAll('[data-k="rw"],[data-k="go"],[data-k="replan"]').forEach((e) => e.classList.remove("hidden"));
    const U = el.querySelector('[data-k="ups"]');
    if (U) for (const id of st.deck) { const c = data.cardMap.get(id); if ((st.built[id]?.lv ?? 1) >= max || c.kind === "policy" || c.kind === "event") continue; const e = cardEl(c, { st, coef, cls: "mini-card" }); e.onclick = () => { if (ups.has(id)) ups.delete(id); else if (ups.size < rw.upgrades) ups.add(id); else { audio.play("undo"); return toast(`${rw.upgrades}장까지 올릴 수 있다`, "up"); } audio.play("pick"); e.classList.toggle("in", ups.has(id)); el.querySelector('[data-k="un"]').textContent = `${ups.size}/${rw.upgrades}`; }; U.append(e); }
    const O = el.querySelector('[data-k="offer"]'), R = el.querySelector('[data-k="rep"]');
    if (O) for (const id of rw.newCardOffer) { const c = data.cardMap.get(id), e = cardEl(c, { st, coef }); e.title = cardDesc(c); e.onclick = () => { newCard = newCard === id ? null : id; replace = null; audio.play("pick"); [...O.children].forEach((x) => x.classList.toggle("in", x.dataset.id === newCard)); R.classList.toggle("hidden", !newCard); R.innerHTML = ""; if (newCard) { R.append(h(`<p>바꿀 카드</p>`)); for (const d of st.deck) { const y = cardEl(data.cardMap.get(d), { st, coef, cls: "mini-card" }); y.onclick = () => { replace = d; audio.play("pick"); R.querySelectorAll(".card").forEach((x) => x.classList.toggle("out", x.dataset.id === d)); }; R.append(y); } } }; O.append(e); }
    click(el, "replan", () => {
      const ctx = E.ctxOf(st), fee = E.evalReplan(st, ctx, st.plan), after = { ...st, cash: st.cash + rw.cash };
      const w = plan({ st, start: replan ?? st.plan, clear: false, ribbon: `${ic("map")} 재정비<small>수수료 ${fmt(fee.cost)} · 심의 ${fee.months}개월 동안 착공 못 함</small>`, foot: "이 계획으로", onBack: () => { replan = null; el.querySelector('[data-k="replan"]').classList.remove("green"); w.remove(); }, onGo: (P) => { const r = E.evalReplan(after, ctx, P); if (!r.ok) { audio.play("undo"); return toast(r.reasons.join(" · "), "warn"); } replan = P; w.remove(); el.querySelector('[data-k="replan"]').classList.add("green"); } });
    });
    click(el, "go", () => {
      if (newCard && !replace) { R.scrollIntoView({ block: "center" }); return toast("새 카드와 바꿀 카드를 고른다", "gift"); } // 고른 새 카드가 말없이 사라지지 않게
      onNext({ upgrade: [...ups], newCard: newCard && replace ? { id: newCard, replace } : null, ...(replan ? { replan } : {}) }); });
  }

  // 맨 아래까지 부드럽게. 브라우저의 부드러운 스크롤은 기계가 바쁘면 도중에 멈출 때가 있어, 장마다 남은 거리를 다시 재며 끝까지 간다. 손을 대면 그만둔다
  function toBottom(w) {
    cancelAnimationFrame(w._go); if (calm()) return void (w.scrollTop = w.scrollHeight); let last = performance.now(), at = w.scrollTop; const stop = () => cancelAnimationFrame(w._go);
    w.addEventListener("pointerdown", stop, { once: true }); w.addEventListener("wheel", stop, { once: true, passive: true });
    const go = (t) => { const end = w.scrollHeight - w.clientHeight, dt = Math.max(0, t - last); last = t; at = end - (end - at) * Math.exp(-dt / 110); w.scrollTop = end - at < 0.6 ? end : at; if (end - at >= 0.6 || w.getAnimations({ subtree: true }).some((a) => a.playState === "running" && a.effect.getTiming().iterations === 1)) w._go = requestAnimationFrame(go); };
    w._go = requestAnimationFrame(go);
  }

  // ---------- 최종 결산(SCR-09) ----------
  async function end({ st, seed, rec, onRetry, onNew, onHome, onRenew, onNext }) {
    const e = st.ended, line = e.line.replace(/\b[a-z]+(?= 충족률)/, (s) => SEC[s] ?? s), full = st.length >= 48, t = taskOf(st.taskId), G = t.goals, won = !!rec.medal || (st.mode === "free" && e.reason === "term");
    const why = { crisis: "재정위기", extinct: "소멸위험", fgrade: "F등급", taskFail: "목표 미달" }[e.reason];
    const el = win({ ribbon: `${ic("scroll")} ${why ?? "임기 종료"}<small class="num">${st.term > 1 ? `${st.term}임기 · ` : ""}${st.month}/${st.length}개월 · 판 #${seed}</small>`, color: won ? "rb-purple" : "rb-red", width: 640, cls: "endwin",
      body: `<div class="years">${st.yearScores.map((y) => `<div><small>${y.n}년차</small><b class="num">${fmt(y.score)}</b></div>`).join("")}</div><div class="mults wrap"></div><div class="bigscore num" data-k="score">0</div>${rec.isBest && rec.prev !== undefined ? `<div class="newbest hidden">${ic("crown")}최고 기록</div>` : ""}
        ${G.bronze.length || full ? `<div class="medals">${G.bronze.length ? ["bronze", "silver", "gold"].map((k) => `<div>${medal(k, false)}<span>${G[k].map(goalText).join(" · ")}</span></div>`).join("") : ""}${full ? `<b class="stamp wait g${e.grade}">${e.grade ?? "—"}</b>` : ""}</div>` : ""}
        <div class="endline">${full ? line : why && e.reason !== "taskFail" ? line.split(" · ").slice(0, -1).join(" · ") : ""}</div><div class="unlocks" data-k="ul"></div>`,
      foot: `<button class="gbtn white" data-k="home">${ic("housing")}</button><button class="gbtn white" data-k="retry">같은 판 다시</button><span class="grow"></span><button class="gbtn white" data-k="new">새 판</button>${st.mode === "free" && e.reason === "term" ? `<button class="gbtn" data-k="renew">연임${ic("play")}</button>` : rec.opened || (rec.medal && onNext) ? `<button class="gbtn" data-k="next">다음 과제${ic("play")}</button>` : ""}` });
    const { hold, fast, live } = pacer(el); for (const [k, f] of [["home", onHome], ["retry", onRetry], ["new", onNew], ["renew", onRenew], ["next", onNext]]) click(el, k, () => { fx.clear(); f(); });
    await light(el.querySelector(".mults"), Object.entries(e.termMults), hold); const sc = el.querySelector('[data-k="score"]');
    await fx.countUp(sc, 0, e.score, 1300, fmt, () => audio.play("tick"), fast); await live(); sc.classList.add("pop"); let n = 0;
    for (const k of ["bronze", "silver", "gold"]) if (e.medals[k] === true) { await hold(300); const m = el.querySelector(`.medals [data-m="${k}"]`); if (m) m.outerHTML = medal(k, true); n++; audio.play("mult", n * 4); fx.show(2 + n * 2, 0.9 + n * 0.3); }
    if (full) { await hold(400); el.querySelector(".stamp").classList.remove("wait"); fx.shake(true); audio.play("slot"); }
    el.querySelector(".newbest")?.classList.remove("hidden");
    if (won) { audio.play("big"); fx.confetti(140 + n * 70); if (rec.isBest && rec.prev !== undefined) fx.show(8, 1.5); } else audio.play("bad");
    const ul = el.querySelector('[data-k="ul"]');
    const show = (x) => { ul.append(x); toBottom(el.querySelector(".wbody")); audio.play("good"); };   // 작은 화면에서는 아래로 숨으므로 받은 것이 보이게 따라 내려간다
    if (rec.cards.length) ul.append(h(`<p>${ic("gift")}새 카드</p>`));
    for (const id of rec.cards) { await hold(350); show(cardEl(data.cardMap.get(id), { coef, cls: "flip" })); }
    if (rec.opened) { await hold(300); show(h(`<div class="opened">${RUNG[rec.opened].map((x) => art(x)).join("")}<span>새 과제<b>${taskOf(rec.opened).title}</b></span></div>`)); }
  }

  // ---------- 도감(RUN-16) ----------
  const OTHER = [["mini:pinball", "핀볼", "ball"], ["mini:dice", "주사위", "dice"], ["mini:puzzle", "퍼즐", "puzzle"], ["ev:notice", "국비 공고", "horn"], ["ev:offer", "업체 제안", "hand"], ["ev:leave", "기업 철수", "crash"], ["ev:fundCut", "국비 삭감", "coin"], ["ev:rival", "인근 시 경쟁", "warn"], ["fn:lens", "렌즈", "people"], ["fn:borrow", "차입", "coin"], ["fn:agg", "집적", "magnet"], ["fn:recruit", "유치 협상", "hand"], ["fn:main", "주력산업", "crown"], ["fn:replan", "재정비", "map"]];
  function codex({ onBack }) {
    const p = getProfile(), had = new Set(p.codex), step = coef.get("unlock.codexStep"), un = new Set([...coef.get("unlock.start"), ...p.unlocked]), n = p.codex.length, left = data.cards.some((c) => c.rarity === "rare" && !un.has(c.id)), all = new Set([...data.cards.map((c) => "card:" + c.id), ...OTHER.map((o) => o[0])]);
    const el = win({ ribbon: `${ic("book")} 도감<small class="num">${p.codex.filter((k) => all.has(k)).length}/${all.size}</small>`, color: "rb-purple", width: 1000, cls: "deckwin",
      body: `<div class="cxbar">${left ? `<span>${ic("gift")}다음 카드까지 <b class="num">${step - (n % step)}</b></span><div class="bar"><u style="width:${((n % step) / step) * 100}%"></u></div>` : `<span>${ic("gift")}도감으로 열 카드는 다 열었다</span>`}</div><div class="collection" data-k="coll"></div><div class="cxother">${OTHER.map(([k, t, i]) => `<span class="${had.has(k) ? "on" : ""}">${ic(had.has(k) ? i : "lock")}${had.has(k) ? t : "?"}</span>`).join("")}</div>
        ${p.records.length ? `<h5>${ic("time")}기록</h5><div class="recs">${p.records.slice(-8).reverse().map((r) => `<div><small class="num">${r.date} · #${r.seed}</small><b>${taskOf(r.taskId)?.title ?? ""}</b><span class="num">${fmt(r.score)}</span></div>`).join("")}</div>` : ""}`,
      foot: `<span class="grow"></span><button class="gbtn" data-k="back">닫기</button>` });
    const coll = el.querySelector('[data-k="coll"]');
    for (const c of data.cards) { const met = had.has("card:" + c.id); if (met || un.has(c.id)) { const e = cardEl(c, { coef, cls: met ? "" : "unmet" }); e.title = cardDesc(c); coll.append(e); } else coll.append(h(`<div class="card lockcard"><div class="art">${cardArt(c)}</div><div class="lk">${ic("lock")}</div></div>`)); }
    click(el, "back", onBack);
  }

  // ---------- 설정 ----------
  function settings({ onBack, onHome = null, onQuit = null, run = null, quality = null, onQuality, onSpeed = null, help, onHelp, onReplay }) {
    const s = audio.set, el = win({ ribbon: `${ic("gear")} 설정`, color: "rb-blue", width: 440, clear: !run, cls: "setwin",
      body: `<div class="setrow">${ic("note")}<span>음악</span><input type="range" min="0" max="100" value="${s.music * 100}" data-v="music" aria-label="음악"></div><div class="setrow">${ic("sound")}<span>효과음</span><input type="range" min="0" max="100" value="${s.sfx * 100}" data-v="sfx" aria-label="효과음"></div>
        <div class="setrow">${ic("mute")}<span>모두 끄기</span><button class="tog ${s.mute ? "on" : ""}" data-k="mute" aria-label="모두 끄기"></button></div>
        ${quality ? `<div class="setrow">${ic("star")}<span>화질</span><div class="seg" data-k="ql">${[["auto", "자동"], [0, "낮음"], [1, "보통"], [2, "높음"]].map(([v, t]) => `<button data-ql="${v}" class="${quality.mode === v ? "on" : ""}">${t}</button>`).join("")}</div></div>` : ""}
        ${onSpeed ? `<div class="setrow">${ic("time")}<span>속도</span><b class="num" data-k="fps"></b><button class="link" data-k="bench">재 보기</button></div>` : ""}
        ${help ? `<div class="setrow">${ic("bulb")}<span>도움말</span><button class="link" data-k="replay">따라 하기 다시</button><button class="tog ${help() ? "on" : ""}" data-k="help" aria-label="도움말"></button></div>` : ""}
        <div class="keys"><span><kbd>Space</kbd>한 달 진행</span><span><kbd>Enter</kbd>넣기 · 확정</span><span><kbd>Esc</kbd>취소</span><span><kbd>Z</kbd>빼기</span></div>${run ? `<div class="setrow num">판 #${run.state.seed}</div>` : ""}`,
      foot: `${onHome ? `<button class="gbtn white" data-k="home">${ic("housing")}첫 화면</button>` : ""}${onQuit ? `<button class="gbtn white" data-k="quit">판 그만두기</button>` : ""}<span class="grow"></span><button class="gbtn" data-k="back">닫기</button>` });
    el.querySelectorAll("[data-v]").forEach((i) => { i.style.setProperty("--f", i.value + "%"); i.oninput = () => { i.style.setProperty("--f", i.value + "%"); audio.change({ [i.dataset.v]: i.value / 100, mute: false }); el.querySelector('[data-k="mute"]').classList.remove("on"); }; i.onchange = () => audio.play("coin"); });
    click(el, "mute", (e) => { audio.change({ mute: !audio.set.mute }); e.currentTarget.classList.toggle("on", audio.set.mute); });
    el.querySelectorAll("[data-ql]").forEach((b) => (b.onclick = () => { audio.play("click"); const v = b.dataset.ql; onQuality(v === "auto" ? v : +v); el.querySelectorAll("[data-ql]").forEach((x) => x.classList.toggle("on", x === b)); }));
    click(el, "bench", async () => {                                              // 창을 비켜 두고 잰다 — 가린 채로 재면 실제 놀 때와 다르다
      el.style.visibility = "hidden"; const r = await onSpeed(); if (!el.isConnected) return; el.style.visibility = "";
      el.querySelector('[data-k="fps"]').textContent = r ? `초당 ${r.fps}장 · ${r.fps >= 50 ? "아주 부드러움" : r.fps >= 28 ? "부드러움" : "느림"}` : "";
    });
    click(el, "help", (e) => { onHelp(!help()); e.currentTarget.classList.toggle("on", help()); }); click(el, "replay", () => { onReplay(); el.querySelector('[data-k="help"]').classList.add("on"); });
    click(el, "home", () => { el.remove(); onHome(); }); click(el, "back", () => { el.remove(); onBack?.(); });
    const q = click(el, "quit", () => { if (!q.dataset.sure) { q.dataset.sure = 1; q.textContent = "정말 그만두기"; q.classList.add("red"); return; } el.remove(); onQuit(); });
  }
  // ---------- 하는 법 ----------
  function help({ features = {}, onBack }) {
    const T = [["scale", "충족률", `그 부문이 필요한 만큼 있나. ${pct(coef.get("judge.floor"))} 아래면 모자란 부문이다. 모자랄수록 그 부문 점수가 크고, ${pct(coef.get("fill.bands")[3])}를 넘으면 줄어든다.`], ["star", "점수", "완공하면 받는다. 모자란 부문일수록, 자리가 좋을수록 크다."], ["map", "땅의 색", "초록은 점수를 더 받고 빨강은 덜 받는다. 둘레에 무엇이 있느냐로 정해진다."], ["coin", "예산선", "쓸 수 있는 돈에서 이번 계획이 차지하는 몫. 넘으면 확정할 수 없다."],
      ...(features.agg ? [["magnet", "집적", "같은 부문을 이웃한 땅에 모으면 선언되고 보상을 받는다."]] : []), ...(features.recruit ? [["hand", "유치", "기업과 협상한다. 감면을 많이 줄수록 잘 오지만 해마다 돈이 나간다."]] : []), ["ball", "핀볼", "결산 때 지은 건물이 핀이 된다. 건물이 많을수록 점수가 커진다."]];
    const el = win({ ribbon: `${ic("bulb")} 하는 법`, color: "rb-blue", width: 600, clear: false, cls: "helpwin", body: `${HOW}<div class="gloss">${T.map(([i, t, d]) => `<div><i>${ic(i)}</i><span><b>${t}</b><small>${d}</small></span></div>`).join("")}</div>`, foot: `<span class="grow"></span><button class="gbtn" data-k="back">닫기</button>` });
    click(el, "back", () => { el.remove(); onBack?.(); });
  }
  return { help, title, ladder, brief, plan, deck, year, end, codex, settings, stepsOf, goalText, goalIcon, taskOf };
}
