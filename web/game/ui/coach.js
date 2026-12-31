// 도우미 — 처음 하는 사람에게 누를 곳을 하나씩 짚어 주고(따라 하기), 그 뒤로는 「지금 할 일」을 늘 한 줄로 알려 준다.
// 왜: 카드·지도·확정·진행이 어떻게 이어지는지 화면만 보고는 알 수 없었다(2026-12-23 사용자 "뭔가 플레이어가 뭘 해야 될지 모르겠어. 튜토리얼이라도 조금 만들어주고").
// 규칙: SCN-12(처음 한 번만 · 언제든 건너뛰기 · 막지 않음) · SCN-14(지금 할 일). 게임 계산은 하지 않는다 — 추천은 엔진의 미리보기·진행을 불러 본 결과다.
import { h, ic, fmt, pct, fill, SEC, mainOf, iga, eul } from "./base.js";
import { cardName } from "./cards.js";
import { E } from "../index.js";

const FACE = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="31" fill="#dff1ff"/><path d="M12 62c1-13 9-19 20-19s19 6 20 19z" fill="#2f7ff2"/><path d="M27 41h10v8l-5 4-5-4z" fill="#ffd9b8"/><circle cx="32" cy="31" r="13.500" fill="#ffe3c8"/><path d="M15 27c0-11 7-18 17-18s17 7 17 18z" fill="#ffc21f"/><rect x="12" y="25" width="40" height="5" rx="2.500" fill="#f0a800"/><rect x="29" y="8" width="6" height="17" rx="3" fill="#ffd95a"/><circle cx="27" cy="34" r="1.900" fill="#232742"/><circle cx="37" cy="34" r="1.900" fill="#232742"/><path d="M28 39q4 3.500 8 0" stroke="#232742" stroke-width="1.800" fill="none" stroke-linecap="round"/></svg>`;

const PACE = 3; // 한 달에 이만큼 시작했으면 더 짓기보다 시간을 보내라고 권한다(끝없이 짓기만 권하면 처진다). 더 짓는 것은 자유

/** a = app.js 가 넘기는 것: 상태 읽기(S·staged·stagedState·pick·sel)와 사람이 하는 행동(pickCard·choose·add·commit·advance) */
export function createCoach(a) {
  const { ui, map, world, audio, coef } = a;
  const tut = () => (a.profile().tut ??= {}), on = () => a.profile().help !== false;
  const mark = (k) => { tut()[k] = 1; a.save(); };

  // ================= 짚어 주는 상자 =================
  let box = null, focus = null, timer = 0, gone = 0, steps = null, at = 0, done = null;
  const shown = (e) => { if (!e || !e.isConnected) return null; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 ? r : null; };
  const rectOf = (s) => { const t = s.target?.(); if (!t) return null; return t.getBoundingClientRect ? shown(t) : t; };
  function open() {
    box = h(`<div class="coach" role="dialog" aria-live="polite"><span class="cface">${FACE}</span><div class="ctext"><b></b><p></p></div><div class="cfoot"><button class="link" data-c="skip"></button><span class="cdots"></span><button class="gbtn sm" data-c="next"></button></div></div>`);
    focus = h(`<div class="cfocus"></div>`); ui.append(focus, box);
    box.querySelector('[data-c="skip"]').onclick = () => { audio.play("click"); finish(true); };
    box.querySelector('[data-c="next"]').onclick = () => { audio.play("click"); go(at + 1); };
    timer = setInterval(loop, 120);
  }
  function finish(skipped) { clearInterval(timer); box?.remove(); focus?.remove(); box = focus = steps = null; const f = done; done = null; f?.(skipped); }
  function go(i) {
    if (i >= steps.length) return finish(false);
    at = i; gone = 0; const s = steps[i], q = (c) => box.querySelector(c); s.enter?.();
    q(".ctext b").textContent = typeof s.title === "function" ? s.title() : s.title; q(".ctext p").innerHTML = typeof s.text === "function" ? s.text() : s.text;
    const n = q('[data-c="next"]'); n.classList.toggle("hidden", !s.next); n.textContent = s.next ?? "";
    q('[data-c="skip"]').textContent = steps.length > 1 ? "건너뛰기" : ""; q(".cdots").innerHTML = steps.length > 1 ? steps.map((_, k) => `<i class="${k <= i ? "on" : ""}"></i>`).join("") : "";
    box.classList.remove("in"); void box.offsetWidth; box.classList.add("in"); focus.classList.toggle("light", !!s.light); refresh(); place();
  }
  function loop() {
    if (!steps) return; const s = steps[at];
    if (s.until?.()) return go(at + 1);
    const b = s.back?.(); if (b != null) return go(b);
    gone = s.target && !rectOf(s) ? gone + 1 : 0; if (gone > 6 && steps.length === 1) return finish(true); // 가리키던 것이 사라졌으면 닫는다 — 숨은 채로 남으면 「지금 할 일」까지 막힌다
    place();
  }
  function place() {
    const s = steps[at], r = rectOf(s), by = s.beside && shown(s.beside()), W = innerWidth, H = innerHeight, p = s.pad ?? 8; let bw = Math.min(330, W - 20); box.style.width = bw + "px"; let bh = box.offsetHeight;
    box.style.visibility = s.target && !r ? "hidden" : ""; focus.style.display = r ? "" : "none";
    if (!r) { box.style.left = (W - bw) / 2 + "px"; box.style.top = (H - bh) / 2 + "px"; return; }
    Object.assign(focus.style, { left: r.left - p + "px", top: r.top - p + "px", width: r.width + p * 2 + "px", height: r.height + p * 2 + "px" }); focus.classList.toggle("round", !!s.round);
    if (by) {                                                                      // 읽어야 할 창은 가리지 않는다: 창 왼쪽, 자리가 없으면 창 위
      const side = by.left - bw - 16; box.style.left = Math.max(8, side) + "px"; box.style.top = (side >= 8 ? Math.min(H - bh - 8, by.top + 90) : Math.max(8, by.top - bh - 10)) + "px"; return;
    }
    let x = r.left + r.width / 2 - bw / 2, y = r.top - p - bh - 16;                 // 위 → 아래 → 왼쪽 차례로 들어가는 곳에
    if (y < 8) y = r.bottom + p + 16;
    if (y + bh > H - 8) {                                                          // 눕힌 휴대폰: 옆에 놓되, 눌러야 할 것을 덮지 않게 남은 폭에 맞춰 좁힌다
      const L = r.left - p - 24, R = W - r.right - p - 24, left = L >= bw || L >= R, room = Math.max(180, Math.min(bw, left ? L : R)); if (room < bw) { bw = room; box.style.width = bw + "px"; bh = box.offsetHeight; }
      y = Math.max(8, Math.min(H - bh - 8, r.top + r.height / 2 - bh / 2)); x = left ? r.left - p - bw - 16 : r.right + p + 16;
    }
    box.style.left = Math.max(8, Math.min(W - bw - 8, x)) + "px"; box.style.top = y + "px";
  }
  const run = (list) => new Promise((res) => { if (steps) return res(false); steps = list; done = res; open(); go(0); });

  // ================= 한 번만 알려 주는 것 =================
  const waiting = [];
  /** key 를 처음 볼 때 한 번. target 이 보일 때까지 기다렸다가 띄운다(20초) */
  async function tip(key, s) {
    if (!on() || tut()[key] || waiting.includes(key)) return; waiting.push(key);
    for (let i = 0; i < 130 && (steps || (s.target && !rectOf(s))); i++) await new Promise((r) => setTimeout(r, 150));
    waiting.splice(waiting.indexOf(key), 1); if (steps || (s.target && !rectOf(s))) return;
    mark(key); await run([{ next: "알겠어요", ...s }]); refresh();
  }

  // ================= 첫 과제 따라 하기 =================
  const Q = (k) => ui.querySelector(`[data-hud] [data-k="${k}"]`), stagedN = () => a.staged().length, vpOpen = () => !!Q("vp") && !Q("vp").classList.contains("hidden");
  const blockRect = (id) => { const p = id && world.near(id); return p ? { left: p[0] - 46, top: p[1] - 40, right: p[0] + 46, bottom: p[1] + 40, width: 92, height: 80 } : null; };
  let mark2 = null;                                                          // 따라 하기 ②에서 짚은 땅
  /** 「표시된 땅」 동그라미 안을 눌렀으면 그 땅 — 지도가 움직이는 중에 눌러도 옆 땅이 잡히지 않게(SCN-12) */
  const aim = (x, y) => { const r = mark2 && steps && focus?.style.display !== "none" && focus.getBoundingClientRect(); return r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? mark2 : null; };
  async function tutorial() {
    let block = null, m0 = a.S().month; const cardId = recommend("housing", 6)?.id ?? a.S().deck[0], cardAt = () => ui.querySelector(`.hand .card[data-id="${cardId}"]`), name = cardName(a.card(cardId));
    const lost = () => (!a.pick() && !stagedN() ? 1 : null);
    const skipped = await run([
      { title: "안녕하세요, 시장님!", text: () => `1년 동안 <b>주거를 ${pct(E.taskNum(coef, a.goals().bronze[0].v))}</b>까지 채우면 합격이에요. 지금은 ${fill(a.S().sector.housing.fill)}, 집이 모자란 상태예요.`, target: () => Q("res")?.querySelector(".gl"), next: "시작해요" },
      { title: "① 카드 고르기", text: `<b>${name}</b> 카드를 누르세요. 카드 왼쪽 위 숫자가 짓는 비용이에요.`, enter: () => cardAt()?.scrollIntoView({ inline: "center", block: "nearest" }), target: cardAt, until: () => !!a.pick(), pad: 10 },
      { title: "② 땅 고르기", text: `<b>표시된 땅</b>을 누르세요.<br>어두운 땅은 못 지어요. <b class="ok">초록</b>은 점수를 더 받고 <b class="bad">빨강</b>은 덜 받아요.`, enter: () => { block = mark2 = a.bestBlock(); if (block) map.flyTo(...block.centroid, 1250, 600); }, target: () => blockRect(block?.id), round: true, light: true, until: () => vpOpen() && !!a.sel(), back: lost },
      { title: "③ 계획에 넣기", text: "비용과 걸리는 달수, 충족률이 얼마나 오르는지 보고 넣으세요.", enter: () => (mark2 = null), light: true, beside: () => Q("vp"), target: () => Q("vp")?.querySelector('[data-k="add"]'), until: () => stagedN() > 0, back: () => (!vpOpen() ? (a.pick() ? 2 : lost()) : null) },
      { title: "④ 확정", text: "확정하면 돈이 나가고 <b>공사가 시작</b>돼요. 여러 채를 넣고 한 번에 확정해도 돼요.", target: () => Q("commit"), until: () => a.S().projects.length > 0, back: lost },
      { title: "⑤ 진행", text: "<b>한 달</b>이 지나가요. 공사가 끝나야 충족률이 올라요. 기다리는 동안 또 지어도 돼요.", target: () => Q("adv"), until: () => a.S().month > m0 && !a.busy() },
      { title: "이제 혼자 할 수 있어요", text: "막히면 <b>「지금 할 일」</b>을 보세요. 오른쪽 단추를 누르면 추천대로 해 드려요.", enter: () => mark("basic"), guide: true, target: () => Q("guide"), next: "좋아요" },
    ]);
    mark2 = null; if (skipped) mark("basic"); refresh();
  }
  /** 한 달 화면에 들어올 때 */
  async function entered() {
    if (!on()) return; const st = a.S();
    if (st.taskId === "t1" && st.month === 0 && !st.projects.length && !tut().basic) return tutorial();
    if (a.F("lens") && !tut().lens) { tipMonth = st.month; await tip("lens", { title: "부문 살펴보기", text: "여기를 누르면 그 부문이 <b>어디에 몰려 있는지</b> 지도에 색으로 보여요. 고리가 짧을수록 모자란 부문이에요.", target: () => ui.querySelector(".lens") }); }
  }
  const lensAt = (k) => () => ui.querySelector(`.lensb[data-l="${k}"]`);
  const TIPS = {
    agg: { title: "모으면 터져요", text: "같은 부문 건물을 <b>이웃한 땅</b>에 모으면 「집적」이 선언되고 보상을 받아요. 얼마나 모였는지 여기서 봐요.", target: lensAt("agg") },
    borrow: { title: "돈이 모자라면", text: "여기서 <b>빌리고 갚을</b> 수 있어요. 다달이 이자가 나가요.", target: lensAt("money") },
    recruit: { title: "기업 데려오기", text: "후보가 오면 여기서 <b>협상</b>해요. 지원을 많이 할수록 잘 오지만 해마다 돈이 나가요.", target: lensAt("recruit") },
    plan: { title: "예산 100점 나누기", text: "점수를 많이 준 부문은 <b>싸게 짓고 점수도 커져요</b>. 잘 모르겠으면 이 단추 중 하나를 고르고 확정하세요.", target: () => ui.querySelector("[data-win] .presets") },
    deck: { title: "쓸 카드 20장 고르기", text: "<b>「추천 덱」</b>을 누르면 계획에 맞춰 골라 드려요.", target: () => ui.querySelector('.deckwin [data-k="auto"]') },
    era: { title: "이번 판의 바깥 사정", text: "순풍은 도움이 되고 역풍은 어려워져요. 마음에 안 들면 <b>「다시 뽑기」</b>를 누르세요.", target: () => ui.querySelector("[data-win] .cond") },
    pinball: { title: "결산 핀볼", text: "내가 <b>지은 건물이 핀</b>이 돼요. 공이 많이 맞을수록 점수가 커져요. 떨어뜨릴 자리를 눌러 고르세요.", next: "해 볼게요" },
    year: { title: "카드 올리기", text: "자주 쓸 카드를 고르면 <b>한 단계</b> 좋아져요. 고른 뒤 「다음 해」를 누르세요.", target: () => { const e = ui.querySelector('.yearwin [data-k="ups"]'); return e?.closest(".hidden") ? null : e; } },
    notice: { title: "국비 공고", text: "적힌 조건을 기한 안에 맞추면 <b>나라에서 돈</b>을 줘요. 못 맞춰도 손해는 없어요.", target: () => ui.querySelector('.bubble[data-key="ev:notice"]') },
    chance: { title: "기회가 나타났어요", text: "지도에서 누르면 <b>짧은 놀이</b>로 점수를 더 받아요. 안 해도 괜찮아요.", target: () => ui.querySelector(".chance")?.parentNode },
  };
  const hint = (k) => tip(k, TIPS[k]);

  // ================= 지금 할 일(SCN-14) =================
  /** 이 부문(없으면 점수)을 가장 많이 올리는, 지금 살 수 있고 임기 안에 끝나는 카드 */
  function recommend(s, maxMonths = 99) {
    const st = a.stagedState(), av = E.available(st, coef), left = st.length - st.month; 
    const list = [], home = map.home, near = map.blocks.filter((b) => b.kind !== "none").map((b) => [Math.hypot(b.centroid[0] - home[0], b.centroid[1] - home[1]), b]).sort((x, y) => x[0] - y[0]).slice(0, 60).map((x) => x[1]);
    for (const id of st.deck) {
      const c = a.card(id); if (c.kind !== "build" || (s && !(c.w[s] > 0))) continue;
      let tries = 0; for (const b of near) {
        if (!world.empties(st, b, c).length) continue;
        for (let count = 1; count <= (c.max ?? 1); count++) {                                             // 작은 집을 한 채씩 수십 번 누르지 않게 여러 동도 견준다
          const p = world.empties(st, b, c, count)[0], act = { type: "build", cardId: id, blockId: b.id, parcelId: p.id, count, ...(c.forms ? { form: c.forms[0].id } : {}) }, v = E.preview(st, act);
          if (v.ok && v.months <= Math.min(left, maxMonths) && v.cost <= av) { const gain = s ? v.fillDelta?.[s] ?? 0 : (v.score ?? 0) / 1e4, k = gain * (v.entry ? 0.6 : 1) * (v.cost > av * 0.7 ? 0.5 : 1) * (v.months > left * 0.7 ? 0.3 : 1) * (!s && v.warnings?.some((w) => /^공급과잉/.test(w)) ? 0.35 : 1);  // 돈을 다 쓰거나 임기 끝에 걸리거나, 점수만 보고 넘치게 짓는 카드는 뒤로 — 값 카드에 「공급과잉」이 뜨는 것을 권하면 앞뒤가 안 맞는다 
            if (k > 0) list.push({ id, k, count, cost: v.cost, months: v.months, act }); }
        }
        if (++tries >= 2) break;
      }
    }
    return list.sort((x, y) => y.k - x.k).slice(0, 6).find((x) => safe(st, x)) ?? null;
  }
  /** 이걸 더 지어도 공사비가 바닥나 공사가 멈추지 않나 — 엔진을 완공까지 돌려 본다 */
  function safe(st, x) {
    const r = E.commit(st, [x.act]); if (!r.results[0]?.ok) return false;
    let s = r.state; const n0 = s.stalls ?? 0;
    for (let i = 0; i <= Math.min(12, x.months) && s.phase === "run"; i++) { s = E.advance(s, 1).state; if ((s.stalls ?? 0) > n0) return false; }
    return true;
  }
  // 이대로 두면 어떻게 되나: 공사가 다 끝날 때까지 엔진을 앞으로 돌려 본다(판에는 손대지 않는다)
  let memo = [null, null];
  function forecast() {
    const st = a.S(); if (memo[0] === st) return memo[1];
    let s = st, n = Math.max(0, ...st.projects.filter((p) => !p.done && !p.cancelled).map((p) => p.months - p.elapsed)); n = Math.min(n + 1, 12);
    if (n > 1) for (let i = 0; i < n && s.phase === "run"; i++) s = E.advance(s, 1).state;
    memo = [st, s]; return s;
  }
  // 「보기」로 이미 보여 준 것은 그 달에는 다시 권하지 않는다 — 같은 말만 되풀이하면 다음에 할 일이 안 보인다
  let told = new Set(), toldAt = -1, want = null;                             // want = 권한 카드와 동수(「추천 땅」이 그대로 채워 준다)
  const once = (k, f) => () => { told.add(k); f(); refresh(); };
  const WAIT = { t: "공사가 끝나길 기다려요", b: "완공까지 진행", do: () => a.advance("complete") };
  function next() {
    const st = a.S(), pick = a.pick();
    if (pick) {
      const nm = cardName(a.card(pick.id));
      if (vpOpen()) { const add = Q("vp").querySelector('[data-k="add"]'); return add && !add.disabled ? { t: `${eul(nm)} ${a.sel() ? "여기에 지을까요?" : "쓸까요?"}`, s: "값을 보고 계획에 넣으세요", b: "넣기", do: () => add.click() } : { t: "지금은 넣을 수 없어요", s: "빨간 글씨가 까닭이에요", b: "취소", do: a.cancel }; }
      if (pick.again && stagedN()) return { t: "확정하거나 땅을 더 누르세요", s: `계획 ${stagedN()}건 · ${eul(nm)} 이어서 지을 수 있어요`, b: "확정", do: a.commit };
      let n = want?.id === pick.id ? want.count : 1, b = a.bestBlock(n); if (!b && n > 1) b = a.bestBlock(n = 1); return b ? { t: `${eul(nm)} 지을 땅을 누르세요`, s: `<i class="h1"></i>점수 더 받음 <i class="h3"></i>덜 받음`, b: "추천 땅", do: () => { map.flyTo(...b.centroid, 1300, 500); a.choose(b, n); } } : { t: "지금 지을 수 있는 땅이 없어요", s: a.whyNot() ?? "돈이나 빈 땅이 모자라요", b: "취소", do: a.cancel };
    }
    if (stagedN()) return { t: "확정하면 공사가 시작돼요", s: `계획 ${stagedN()}건 · 더 넣어도 돼요`, b: "확정", do: a.commit };
    if (toldAt !== st.month) { toldAt = st.month; told = new Set(); }
    const list = a.bubbles(), urgent = list.find((x) => x.p === 0 && x.on); if (urgent) return { t: urgent.t, s: urgent.s, b: "하러 가기", do: urgent.on };
    const danger = list.find((x) => x.p === 1 && x.on && !told.has(x.t)); if (danger) return { t: danger.t, s: danger.s, b: "보기", do: once(danger.t, danger.on) };
    if (st.month < st.reviewUntil) return { t: "재정비 심의 중이에요", s: `${st.reviewUntil - st.month}개월 뒤에 착공할 수 있어요`, b: "한 달 진행", do: () => a.advance(1) }; // 착공이 막힌 동안 짓기를 권하지 않는다(PLN-07)
    const G = a.goals(), f = forecast(), busy = st.projects.some((p) => !p.done && !p.cancelled), left = st.length - st.month;
    const k = ["bronze", "silver", "gold"].find((x) => G[x].length && a.goalView(G[x][0], f)[0] < 1), g = k && G[k][0], M = { bronze: "동메달", silver: "은메달", gold: "금메달" }[k];
    if (!g && G.bronze.length) return { t: "이대로면 메달을 다 따요!", s: `남은 ${left}개월을 넘기면 결산이에요`, b: "진행", do: () => a.advance("event") };
    let tag = null;
    if (g?.t === "agg") { const R = E.report(st).agg.filter((x) => !x.done).sort((x, y) => y.size / y.need - x.size / x.need)[0]; tag = SEC[R?.tag] ? R.tag : null; if (R && !told.has("agg")) return { t: `${M}: 같은 부문을 이웃한 땅에 모으세요`, s: R.fill && R.size >= R.need && R.fill.now < R.fill.need ? `${SEC[R.tag]} 충족률 ${fill(R.fill.now)} → ${pct(R.fill.need)}` : `가장 가까운 것 ${R.size}/${R.need}`, b: "보기", do: once("agg", () => a.setLens("agg")) }; }
    if (a.F("main") && !st.main.declared && (!g || g.t === "grade" || g.t === "score")) { const n = toMain(st, f, busy); if (n) return n; }
    const v = g && E.taskNum(coef, g.v), low = [...st.sectorsOn].sort((x, y) => f.sector[x].fill - f.sector[y].fill)[0], s = !g ? low : g.t === "fill" ? g.s : g.t === "pop" ? "housing" : g.t === "agg" ? tag ?? low : g.t === "all" ? low : f.sector[low].fill < coef.get("judge.floor") ? low : null;
    const r = started(st) < PACE ? recommend(s) : null, why = !g ? `${iga(SEC[s])} 가장 모자라요` : g.t === "agg" ? `${M}까지 ${eul(SEC[s])} 이웃한 땅에 모으세요` : g.t === "fill" || g.t === "all" ? `${M}까지 ${SEC[s]} ${fill(f.sector[s].fill)} → ${pct(v)}` : g.t === "pop" ? `${M}까지 집을 지어 사람을 늘리세요` : s ? `${iga(SEC[s])} 모자라요 · ${fill(f.sector[s].fill)}` : `${M}까지 점수를 더 모으세요`;
    if (r) return { t: why, ...buy(r, `${r.months}개월`) };
    if (busy) return { ...WAIT, t: started(st) >= PACE ? "이번 달은 충분해요. 시간을 보내세요" : WAIT.t, s: why };
    if (!st.deck.some((id) => { const c = a.card(id); return c.kind === "build" && c.months && c.months * coef.get("cost.monthsMult") <= left; })) return { t: "이제 지어도 임기 안에 안 끝나요", s: "남은 달을 넘기면 결산이에요", b: "진행", do: () => a.advance("event") };
    const net = E.report(st).money.net; return { t: net > 0 ? "돈을 모을 때예요" : "나가는 돈이 더 많아요", s: net > 0 ? `다달이 ${fmt(net)} 들어와요` : `다달이 ${fmt(-net)} 줄어요`, b: "한 달 진행", do: () => a.advance(1) };
  }
  /** 주력산업(MAI-01)으로 가는 길 — 정규 과제의 점수는 여기서 갈린다. 계획에서 가장 많이 준 부문을 밀되, 나머지가 하한선 아래로 처지면 그것부터 */
  function toMain(st, f, busy) {
    const F = [...st.sectorsOn].sort((x, y) => (st.plan?.[y] ?? 0) - (st.plan?.[x] ?? 0) || f.sector[y].fill - f.sector[x].fill)[0], need = coef.get(`main.fill.${F}`), floor = coef.get("judge.floor"), left = st.length - st.month;
    if (left < coef.get("main.sustain")) return null;                          // 지금부터 채워도 지킬 달이 모자란다
    const low = st.sectorsOn.filter((x) => x !== F && f.sector[x].fill < floor + 0.05).sort((x, y) => f.sector[x].fill - f.sector[y].fill)[0], full = f.sector[F].fill >= need;
    const goal = `<b>${SEC[F]} 도시</b>가 되면 점수 ×${coef.get(`main.termMult.${F}`)}`, t = low ? `먼저 ${eul(SEC[low])} 채우세요 · ${fill(f.sector[low].fill)}` : full ? `${SEC[F]} 도시가 눈앞이에요` : `${eul(SEC[F])} 크게 키우세요 · ${fill(f.sector[F].fill)} → ${pct(need)}`;
    if (full && !low) { const R = E.report(st).main, r = started(st) < PACE ? recommend(null) : null, hold = `지킨 달 ${Math.min(R.hold, R.sustain)}/${R.sustain}`; // 지키는 여섯 달 동안 돈을 놀리지 않는다
      if (R.net < 0) return null; return r ? { t: `${t} · ${hold}`, ...buy(r, "점수도 더 모으세요") } : { t, s: `${hold} · ${goal}`, b: "한 달 진행", do: () => a.advance(1) }; }
    const law = !low && st.month >= 2 && !told.has("law") && st.deck.find((id) => { const c = a.card(id); return c.kind === "policy" && !st.policies[id] && c.effect.sectors?.includes(F) && E.preview(st, { type: "policy", cardId: id }).ok; });
    if (law) return { t: `${eul(SEC[F])} 돕는 제도를 쓰세요`, s: `추천 · <b>${cardName(a.card(law))}</b> · ${goal}`, b: "카드 고르기", do: once("law", () => a.pickCard(law)) };
    const r = started(st) < PACE ? recommend(low ?? F) : null;
    if (r) return { t, ...buy(r, goal) };
    return busy ? { ...WAIT, t: "공사가 끝나길 기다려요", s: goal, b: "한 달 진행", do: () => a.advance(1) } : null;
  }
  const buy = (r, more) => ({ s: `추천 · <b>${cardName(a.card(r.id))}${r.count > 1 ? ` ${r.count}${a.card(r.id).unit}` : ""}</b> ${fmt(r.cost)} · ${more}`, b: "카드 고르기", do: () => { want = r; a.pickCard(r.id); } });
  const started = (st) => st.projects.filter((p) => !p.done && !p.cancelled && !p.elapsed).length;
  /** 「지금 할 일」 줄을 다시 쓴다. 화면이 다시 그려질 때마다 부른다 */
  function refresh() {
    const el = Q("guide"); if (!el) return;
    const hide = !on() || a.S()?.phase !== "run" || a.busy() || (steps && !steps[at].guide); el.classList.toggle("hidden", !!hide); if (hide) return;
    const n = next(); el.classList.toggle("vpon", vpOpen()); el.classList.toggle("up", !!a.pick()); el.classList.toggle("stg", stagedN() > 0);
    el.innerHTML = `<span class="gface">${FACE}</span><span class="gt"><small>지금 할 일</small><b>${n.t}</b>${n.s ? `<em>${n.s}</em>` : ""}</span><button class="gbtn sm" data-g="do">${n.b}</button>`;
    el.querySelector('[data-g="do"]').onclick = () => { if (a.usable()) n.do(); };
  }
  /** 다시 그릴 때, 지금 쓸 일이 생긴 것 하나만 짚어 준다(SCN-12). 한 달에 하나 — 한꺼번에 띄우면 읽지 않고 닫는다 */
  let tipMonth = -1;
  function noticeNew() {
    const st = a.S(); if (!on() || steps || waiting.length || !st || st.phase !== "run" || a.busy() || tipMonth === st.month || (!tut().basic && st.taskId === "t1") || (a.F("lens") && !tut().lens)) return;
    const t = tut(), k = [
      ["borrow", () => a.F("borrow") && st.month > 0 && E.available(st, coef) < 300],
      ["recruit", () => a.F("recruit") && (st.recruits ?? []).some((c) => c.st === "open")],
      ["notice", () => !!ui.querySelector('.bubble[data-key="ev:notice"]')],
      ["chance", () => !!ui.querySelector(".chance")],
      ["agg", () => a.F("agg") && st.month > 1 && E.report(st).agg.some((x) => !x.done && x.size > 0)],
    ].find(([k, f]) => !t[k] && f())?.[0];
    if (k) { tipMonth = st.month; hint(k); }
  }
  return { entered, hint, refresh, noticeNew, aim, stop: () => steps && finish(true), get active() { return !!steps; }, get pending() { return !steps && waiting.length > 0; }, reset: () => { a.profile().tut = {}; a.profile().help = true; a.save(); } };
}
