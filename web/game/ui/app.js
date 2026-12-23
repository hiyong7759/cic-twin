// /sim 게임 화면 — 부임 → 계획 → 덱 → 한 달(손패·놓기·확정·진행) → 연말·최종 결산. 지도(sim.js)에 얹는다.
// 왜: 화면은 보여주고 행동을 받기만 한다. 계산은 엔진(game/engine)이 하고 화면은 game/index.js 로만 부른다(SCN 「구현」).
// 규칙: SCN-02(판 시작 순서) · SCN-03(한 달 화면) · SCN-04(놓기·확정·예산선) · SCN-05(진행) · SCN-06(색칠) · SCN-07(새 건물·공사·철거)
//       SCN-08(결산 연출) · SCN-09(휴대폰) · RUN-12(자동 저장·이어하기) · BLK-08(업종 이름 대신 「업종 + 번호」 — 이 화면은 이름표를 안 쓴다).
// 화면 시안: docs/sim-screen-sian.html (승인 2026-12-10).
import { loadData, createRun, step, advanceMonths, replay, saveRun, loadRun, clearRun, record, E } from "../index.js";
import { createFx, pinball } from "./fx.js";

const SEC = { housing: ["주거", "🏠"], edu: ["교육", "🎓"], care: ["의료복지", "🏥"], green: ["녹지환경", "🌳"], traffic: ["교통", "🚌"],
  shop: ["상권", "🛍️"], industry: ["산업", "🏭"], tech: ["기술", "🔬"], culture: ["문화관광", "🎡"] };
const ORDER = Object.keys(SEC);
const EM = { house: "🏠", rowhouse: "🏘️", apt: "🏢", rental: "🏬", youth: "🛋️", mixedLM: "🏙️", redevLM: "🏗️", resLaw: "📜", daycare: "🧸", school: "🏫", library: "📚", academy: "✏️", campusLM: "🎓", eduZone: "📜", univBranch: "🎓",
  clinic: "🩺", healthCtr: "🏥", seniorCtr: "👵", careCtr: "🤲", hospital: "🏥", hospBranch: "🚑", careLaw: "📜", pocketPark: "🌷", streetTree: "🌳", park: "🌳", stream: "🏞️", cityParkLM: "🏞️", greenLaw: "📜",
  busStop: "🚏", parking: "🅿️", road: "🛣️", transit: "🚉", ic: "🛣️", stationLM: "🚄", transitLaw: "📜", store: "🏪", nshop: "🏬", market: "🧺", bigShopLM: "🛍️", franchise: "🍔", shopLaw: "📜", nightMarket: "🏮",
  factory: "🏭", warehouse: "📦", industryLM: "🏭", bigCorp: "🏢", midCorp: "💼", taxCut: "💸", smartFactory: "🤖", lab: "🔬", incubator: "🐣", knowledgeCtr: "💡", researchLM: "🧪", nationalLab: "🧬", agency: "🏛️", talent: "🧑‍💻",
  culture: "🎭", hall: "🎼", hotel: "🏨", infoCtr: "🗺️", sportsCtr: "🏸", sportsLM: "🏟️", festival: "🎉", sportsEvent: "🏅", expo: "🎪", tourZone: "🎡", smallBiz: "🤝", settleSupport: "🏡", fiscal: "💰", smartCity: "📡" };
const MULT_NAME = { agg: "🧲 집적효과", supplyCtrl: "📦 공급 조절", fillGap: "🧩 부족한 걸 채움", pledge: "📜 공약 이행", noDemolish: "🏚️ 무철거", balance: "⚖️ 균형", noReplan: "🗺️ 계획 유지", main: "👑 주력 산업" };
const START = { y: 2031, m: 3 };          // 부임 연월(시안 「부임 · 2031년 3월」, 화면 표시용)
const fmt = (n) => Math.round(n).toLocaleString("ko-KR");
const css = (k) => getComputedStyle(document.documentElement).getPropertyValue("--" + k).trim() || "#9aa3b5";
const mainOf = (card) => Object.entries(card.w ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "common";
const ym = (month) => { const t = START.m - 1 + month; return `${START.y + Math.floor(t / 12)}년 ${(t % 12) + 1}월`; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export async function createApp(map, data) {
  const { THREE } = map;
  const ui = document.getElementById("ui");
  const fx = createFx(document.getElementById("fx"));
  const coef = data.coef;
  const parcelMap = new Map(), parcelBlock = new Map(), exist = new Map();
  for (const b of data.blocks) {
    for (const p of b.parcels) { parcelMap.set(p.id, p); parcelBlock.set(p.id, b); }
    for (const e of b.existing) exist.set(e.bid, { ...e, blockId: b.id });
  }
  let run = null;             // 지금 판(RUN-12)
  let staged = [];            // 「이번 계획」 — 확정 전 행동(SCN-04)
  let stagedState = null;     // 이번 계획을 적용해 본 상태(놓을 수 있는 자리·예산선 계산용)
  let picked = null;          // 손에 집은 카드 id
  let selBlock = null;        // 고른 블록
  let lens = null;            // 켠 렌즈: 부문 키 · "pop" · "money"
  let lastStops = [];         // 지난 진행에서 멈춘 사유(소식 말풍선)
  let busy = false;

  // ---------- 건물 색: 게임 필름(용도별 밝은 벽·지붕) + 렌즈 칠(SCN-06) ----------
  const FILM = { house: ["#ffe9d6", "#ff9f68"], apt: ["#fff1e6", "#ff8a5c"], shop: ["#ffe3f3", "#ff77c8"], factory: ["#e3efff", "#5b9dff"],
    school: ["#fff6d6", "#ffc93c"], office: ["#efe6ff", "#9d6bff"] };
  const C = (x) => new THREE.Color(x);
  const filmC = Object.fromEntries(Object.entries(FILM).map(([k, [w, r]]) => [k, [C(w), C(r)]]));
  const DIM = C("#d9dde6"), GRAY = C("#b9bec9");
  const KIND_SECTOR = { house: "housing", apt: "housing", shop: "shop", factory: "industry", school: "edu", office: "tech" };
  const secC = Object.fromEntries(ORDER.map((s) => [s, C(css(s))]));
  const sectorOfB = (o) => exist.get(o.b.id)?.sector ?? o.b.sector ?? KIND_SECTOR[o.kind] ?? "housing";
  function filmColor(o, role) {
    if (role === "detail") return null;
    if (o.b.vacant) return GRAY;
    if (lens && SEC[lens]) {   // 건물은 제 블록의 렌즈 값만큼 그 부문 색으로(건물 → 블록은 격자 색인, SCN-06)
      o.blk ??= map.blockOfPoint(o.b.c[0], o.b.c[1])?.id ?? "";
      const v = lensShare?.get(o.blk) ?? 0;
      return DIM.clone().lerp(role === "roof" ? secC[lens] : secC[lens].clone().lerp(C("#ffffff"), 0.4), Math.min(1, 0.25 + v));
    }
    const f = filmC[o.kind] ?? filmC.house;
    return role === "roof" ? f[1] : f[0];
  }
  map.bld.paint.fn = filmColor;
  map.mine.paint.fn = filmColor;
  const repaint = () => { map.bld.repaintAll(); map.mine.repaintAll(); };
  repaint();

  // ---------- 지은 건물·공사·숨김(SCN-07) ----------
  const drawn = new Map();                 // 내 건물 id → { group, idxs }
  const siteG = new THREE.Group(); map.scene.add(siteG);
  const hidden = new Set();
  const polyC = (ring) => [ring.reduce((a, p) => a + p[0], 0) / ring.length, ring.reduce((a, p) => a + p[1], 0) / ring.length];
  const shrink = (ring, d) => { const [cx, cn] = polyC(ring); return ring.map(([x, n]) => { const L = Math.hypot(x - cx, n - cn) || 1, k = Math.max(0.2, 1 - d / L); return [cx + (x - cx) * k, cn + (n - cn) * k]; }); };
  const FLOORS = { S: 2, M: 5, L: 9, LM: 14 };   // 카드 크기 → 층수(화면 표시용 어림, 근거 없음)
  const kindOf = (card) => { const s = mainOf(card); return s === "housing" ? (card.tier === "S" ? "house" : "apt") : s === "shop" ? "shop" : s === "industry" ? "factory" : s === "edu" ? "school" : "office"; };
  function shapeOf(cardId, parcelId) {
    const card = data.cardMap.get(cardId), parcel = parcelMap.get(parcelId);
    const ring = shrink(parcel.poly, 1.5);
    const [cx, cn] = polyC(ring), base = map.heightAt(cx, cn);
    return { card, ring, cx, cn, base, h: (FLOORS[card.tier] ?? 3) * 3.3 };
  }
  let seqN = 900000;
  function addMine(bid, b, rise) {
    const s = shapeOf(b.cardId, b.parcelId);
    const fake = { id: bid, kind: kindOf(s.card), sector: mainOf(s.card), h: s.h, base: s.base, low: s.base - 0.5, polys: [[s.ring]], c: [s.cx, s.cn], seq: seqN++, biz: [], eq: [], par: null };
    const r = map.mine.addBuildings([fake]);
    drawn.set(bid, r);
    if (rise) {   // 아래에서 솟아오른다
      const g = r.group, y0 = map.Y(s.base), t0 = performance.now();
      (function up() { const t = Math.min(1, (performance.now() - t0) / 900), e = 1 - Math.pow(1 - t, 3) * Math.cos(t * 6) * (1 - t); g.scale.y = Math.max(0.01, e); g.position.y = y0 * (1 - g.scale.y); if (t < 1) requestAnimationFrame(up); })();
    }
    return s;
  }
  function syncMap(state, anim = false) {
    const risen = [];
    for (const [bid, b] of Object.entries(state.buildings)) {
      if (!drawn.has(bid)) risen.push([bid, addMine(bid, b, anim)]);
      const r = drawn.get(bid), o = map.mine.B[r.idxs[0]];
      if (o && o.b.vacant !== b.vacant) { o.b.vacant = b.vacant; map.mine.paintBuilding(r.idxs[0]); }
    }
    // 공사 중: 높이를 공정률만큼, 낮은 반투명(SCN-07)
    for (const m of siteG.children) m.geometry.dispose();
    siteG.clear();
    for (const p of state.projects) {
      if (p.done || p.kind !== "build") continue;
      const s = shapeOf(p.cardId, p.parcelId);
      const shp = new THREE.Shape(s.ring.map(([x, n]) => new THREE.Vector2(x, n)));
      const hh = Math.max(1.2, s.h * (p.elapsed / p.months));
      const g = new THREE.ExtrudeGeometry(shp, { depth: hh, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, map.Y(s.base), 0);
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: p.stall ? "#ef476f" : css(mainOf(s.card)), transparent: true, opacity: 0.5 }));
      siteG.add(m);
    }
    // 철거된 기존 건물은 숨긴다
    for (const bid of state.removedExisting) { hidden.add(bid); const i = map.bld.idToB.get(bid); if (i != null) map.bld.hideBuilding(i); }
    return risen;
  }
  map.app.onTile = (T) => { for (const i of [...T.bg.idxs, ...T.bgL.idxs]) { const o = map.bld.B[i]; if (o && hidden.has(o.b.id)) map.bld.hideBuilding(i); } };
  // ---------- 지도 위 표시(🚧 공사 자리 · ❗ 경고 블록) — 매 프레임 화면 좌표만 옮긴다 ----------
  const marksEl = h(`<div class="marks"></div>`); ui.prepend(marksEl);
  let marks = [];   // {el, x, n, up}
  function buildMarks() {
    marksEl.innerHTML = ""; marks = [];
    const st = run?.state; if (!st || !hudEl) return;
    const add = (e, x, n, up, cls) => { const el = h(`<div class="mk ${cls}">${e}</div>`); marksEl.append(el); marks.push({ el, x, n, up }); };
    for (const p of st.projects) if (!p.done && p.kind === "build") { const s = shapeOf(p.cardId, p.parcelId); add(p.stall ? "⛔" : "🚧", s.cx, s.cn, s.h + 8, ""); }
    const bad = new Set(st.abandoned.map((a) => a.blockId));
    for (const [, b] of Object.entries(st.buildings)) if (b.vacant) bad.add(b.blockId);
    for (const id of bad) { const b = data.blocks[map.blockIx.get(id)]; if (b) add("❗", b.centroid[0], b.centroid[1], 30, "warn"); }
  }
  map.app.frame = () => {
    for (const m of marks) { const p = lens || picked ? null : map.screenOf(m.x, m.n, m.up); m.el.style.display = p ? "" : "none"; if (p) { m.el.style.left = p[0] + "px"; m.el.style.top = p[1] + "px"; } }
  };

  // ---------- 블록 바닥 칠(SCN-06): 그때 필요한 것만 ----------
  const rgb = (hex) => { const c = C(hex); return [c.r, c.g, c.b]; };
  let lensShare = null;   // 렌즈 부문의 블록별 값(달이 바뀔 때·렌즈를 켤 때만 다시 센다)
  function paintBlocks() {
    const st = run?.state;
    const can = picked ? placeableIds(data.cardMap.get(picked)) : null;
    const works = new Set((st?.projects ?? []).filter((p) => !p.done && p.blockId).map((p) => p.blockId));
    lensShare = lens && SEC[lens] ? blockShare(lens) : null;
    map.paintBlocks((b) => {
      if (selBlock && b.id === selBlock.id) return [...rgb("#ff7a1a"), 0.3, ...rgb("#ff7a1a"), 1];
      if (can) return can.has(b.id) ? [...rgb("#ffc83d"), 0.22, ...rgb("#ffc83d"), 1] : [0.1, 0.12, 0.2, 0.12, 0, 0, 0, 0];
      if (lensShare) { const v = lensShare.get(b.id) ?? 0; return v > 0 ? [...rgb(css(lens)), 0.12 + 0.45 * v, ...rgb(css(lens)), 0.5] : null; }
      if (works.has(b.id)) return [...rgb("#ff9f1c"), 0.3, ...rgb("#ff9f1c"), 1];
      return null;
    });
  }
  // 렌즈: 블록마다 그 부문 연면적이 얼마나 되나(기존 + 내가 지은 것)
  function blockShare(s) {
    const m = new Map();
    for (const b of data.blocks) { let v = 0; for (const e of b.existing) if (e.sector === s && !run.state.removedExisting.includes(e.bid)) v += e.m2; if (v) m.set(b.id, v); }
    for (const x of Object.values(run.state.buildings)) { const c = data.cardMap.get(x.cardId); if (c.w[s]) m.set(x.blockId, (m.get(x.blockId) ?? 0) + c.m2 * x.count * c.w[s]); }
    const mx = Math.max(1, ...m.values());
    for (const [k, v] of m) m.set(k, Math.sqrt(v / mx));
    return m;
  }
  // 놓을 수 있는 블록(SCN-04): 비어 있고 카드 크기에 맞는 필지가 있는 블록
  function emptyParcels(b, card, st = stagedState) {
    const min = coef.get("parcelMin")[card.tier] ?? 0, ctx = E.ctxOf(st);
    return b.parcels.filter((p) => p.area >= min && E.parcelState(st, ctx, p.id) === "empty");
  }
  function placeableIds(card) {
    if (!card || card.kind !== "build") return new Set();
    const ok = new Set();
    for (const b of data.blocks) {
      if (b.kind === "none" || (card.tier === "LM" && b.kind !== "landmark")) continue;
      if (emptyParcels(b, card).length) ok.add(b.id);
    }
    return ok;
  }

  // ---------- 가운데 창 ----------
  function win({ ribbon, color = "rb-orange", body, foot = "", width = 520, steps = null }) {
    closeWin();
    const wrap = h(`<div data-win><div class="dimmer"></div>${steps ? `<div class="steps">${[1, 2, 3].map((i) => `<span class="${i < steps ? "done" : i === steps ? "on" : ""}">${i < steps ? "✓" : i}</span>`).join("")}</div>` : ""}
      <div class="win" style="width:${width}px"><div class="ribbon ${color}">${ribbon}</div><div data-body></div><div class="foot">${foot}</div></div></div>`);
    wrap.querySelector("[data-body]").append(...(typeof body === "string" ? [h(`<div>${body}</div>`)] : [body]));
    ui.append(wrap);
    return wrap;
  }
  const closeWin = () => ui.querySelectorAll("[data-win]").forEach((e) => e.remove());

  // 카드에 적는 비용 = 기준값 × 계획 배율(PLN-03, 시안). 제도·행사도 같은 식(정확한 값은 값 카드의 미리보기)
  const shownCost = (card, st) => (st?.plan && card.w && Object.keys(card.w).length ? card.cost * E.planMult(st, coef, card.w) : card.cost);
  // 카드 한 장(덱·손패 공용)
  function cardEl(card, { cls = "", st = run?.state } = {}) {
    const s = mainOf(card), lv = st?.built?.[card.id]?.lv ?? 1;
    const mon = card.months ? `⏳${card.months}` : "⚡즉시";
    return h(`<div class="card r-${card.rarity} ${cls}" data-id="${card.id}" style="--c:${css(SEC[s] ? s : "common")}">
      <span class="cost">🪙${fmt(shownCost(card, st))}</span>${lv > 1 ? `<span class="lvt">Lv${lv}</span>` : ""}
      <div class="art">${EM[card.id] ?? SEC[s]?.[1] ?? "⭐"}</div><div class="nm">${card.lv?.[lv - 1] ?? card.name}</div>
      <div class="meta"><span>${SEC[s]?.[1] ?? ""}</span><span>${card.tier}</span><span>${mon}</span></div></div>`);
  }

  // ---------- ① 부임(SCN-02) ----------
  async function screenStart(seed = 1 + Math.floor(Math.random() * 99999)) {
    hud(false);
    const saved = await loadRun();
    const task = data.tasks.find((t) => t.id === "t1");
    const goalTxt = (g) => g.t === "fill" ? `${SEC[g.s][1]} ${SEC[g.s][0]} 충족률 ${E.taskNum(coef, g.v).toFixed(2)} 이상` : g.t === "pop" ? `👥 인구가 처음의 ×${E.taskNum(coef, g.v)} 이상` : g.t === "score" ? "⭐ 높은 점수" : g.t;
    const body = h(`<div><div class="cond">
        <div class="tile"><div class="k">과제</div><div class="em">🏗️</div><div class="t">${task.title}</div><div class="k">${task.length}개월 · ${task.sectorsOn.map((s) => SEC[s][1] + SEC[s][0]).join(" · ")}</div></div>
        <div class="tile"><div class="k">시대</div><div class="em">🌤️</div><div class="t">평범한 시대</div><div class="k">판 #<span class="num">${seed}</span></div></div></div>
      <div class="goals">${task.goals.bronze.map((g) => `<div>🥉 ${goalTxt(g)}</div>`).join("")}${task.goals.silver.map((g) => `<div>🥈 ${goalTxt(g)}</div>`).join("")}<div>🥇 점수로 더 높이</div></div>
      ${saved && saved.state && saved.state.phase !== "ended" ? `<div class="saved"><span>💾 이어하기 — 판 #${saved.seed} · ${saved.state.month}개월차</span><button class="gbtn blue sm" data-k="resume">이어하기 ▶</button></div>` : ""}</div>`);
    const w = win({ ribbon: `📜 부임 · ${ym(0)}<small>판 #${seed}</small>`, color: "rb-orange", body, width: 520, steps: 1,
      foot: `<span></span><span><button class="gbtn white" data-k="reroll">🎲 다시 뽑기</button> <button class="gbtn" data-k="go">시작! ▶</button></span>` });
    w.querySelector('[data-k="reroll"]').onclick = () => screenStart();
    w.querySelector('[data-k="go"]').onclick = () => { fx.tone(660, 0.1); run = createRun(data, { seed, taskId: "t1" }); screenPlan(); };
    const rs = w.querySelector('[data-k="resume"]');
    if (rs) rs.onclick = () => { try { run = replay(data, saved); } catch (e) { console.error(e); toast("새 판을 시작합니다"); return screenStart(); } resumeRun(); };
  }
  function resumeRun() {
    const ph = run.state.phase;
    if (ph === "plan") return screenPlan();
    if (ph === "deck") return screenDeck();
    staged = []; stagedState = run.state; syncMap(run.state); enterMonth();
    if (ph === "yearEnd") settleYear();
    if (ph === "ended") settleEnd();
  }

  // ---------- ② 계획(SCN-02 · PLN-02~05) ----------
  function screenPlan() {
    const st = run.state, on = st.sectorsOn;
    const lo = coef.get("plan.min"), hi = st.small ? coef.get("plan.maxSmall") : coef.get("plan.max");
    const plan = Object.fromEntries(on.map((s) => [s, Math.floor(100 / on.length)]));
    plan[on[0]] += 100 - Object.values(plan).reduce((a, b) => a + b, 0);
    let active = on[0];
    const costX = (s) => coef.get("cost.planA") - coef.get("cost.planB") * plan[s];
    const scoreX = (s) => Math.pow(plan[s] / 10, coef.get("score.planExp"));
    const body = h(`<div><div class="plan">${on.map((s) => `<span class="sic" style="background:${css(s)}">${SEC[s][1]}</span><b>${SEC[s][0]} <span data-crown="${s}"></span></b>
      <input type="range" min="${lo}" max="${hi}" value="${plan[s]}" data-s="${s}" style="--c:${css(s)}"><span class="v num" data-v="${s}"></span>`).join("")}</div>
      <div class="effect" data-k="eff"></div></div>`);
    const w = win({ ribbon: `🗺️ 종합계획<small>100점을 나눠 주세요 · 부문당 ${lo}~${hi}</small>`, color: "rb-blue", body, width: 540, steps: 2,
      foot: `<span class="total">합 <span class="num" data-k="sum"></span> / 100</span><button class="gbtn" data-k="go">계획 확정 ▶</button>` });
    const upd = () => {
      const sum = on.reduce((a, s) => a + plan[s], 0), top = on.reduce((a, s) => (plan[s] > plan[a] ? s : a), on[0]);
      for (const s of on) {
        w.querySelector(`[data-v="${s}"]`).textContent = plan[s]; w.querySelector(`[data-crown="${s}"]`).textContent = s === top ? "👑" : "";
        const i = w.querySelector(`input[data-s="${s}"]`); i.value = plan[s];
        i.style.background = `linear-gradient(90deg,${css(s)} ${((plan[s] - lo) / (hi - lo)) * 100}%,#eef1f8 0)`;
      }
      const s = active;
      w.querySelector('[data-k="eff"]').innerHTML = `<span class="sic" style="background:${css(s)}">${SEC[s][1]}</span><span><b>${SEC[s][0]} ${plan[s]}점</b>이면</span><span class="pill">🪙 비용 ×${costX(s).toFixed(2)}</span><span class="pill">⭐ 점수 ×${scoreX(s).toFixed(2)}</span>${s === top ? "<span>👑 주력</span>" : ""}`;
      const el = w.querySelector('[data-k="sum"]'); el.textContent = sum; el.style.color = sum === 100 ? "var(--ok)" : "var(--bad)";
      w.querySelector('[data-k="go"]').disabled = sum !== 100;
    };
    w.querySelectorAll("input[type=range]").forEach((i) => { i.oninput = () => { plan[i.dataset.s] = +i.value; active = i.dataset.s; upd(); }; i.onfocus = i.onpointerenter = () => { active = i.dataset.s; upd(); }; });
    w.querySelector('[data-k="go"]').onclick = () => { step(run, { t: "plan", plan: { ...plan } }); saveRun(run); fx.tone(700, 0.1); screenDeck(); };
    upd();
  }

  // ---------- ③ 덱(SCN-02 · DCK-01 · RUN-04 축소판은 정해진 카드) ----------
  function screenDeck() {
    const st = run.state;
    const pick = new Set();
    const body = h(`<div><div class="collection" data-k="coll"></div><div data-k="tip"></div></div>`);
    const w = win({ ribbon: st.small ? "🃏 이번 판 카드<small>축소판은 켜진 부문 건물 카드가 정해져 있어요</small>" : "🃏 덱 만들기<small>20종류</small>", color: "rb-purple", body, width: 760, steps: 3,
      foot: `<b class="num" data-k="cnt"></b><button class="gbtn" data-k="go">덱 확정 ▶</button>` });
    const draw = () => {
      const list = st.small ? E.setDeck(st, null).deck.map((id) => data.cardMap.get(id)) : data.cards.filter((c) => st.unlocked.includes(c.id));
      const coll = w.querySelector('[data-k="coll"]'); coll.innerHTML = "";
      for (const c of list) {
        const el = cardEl(c, { cls: st.small || pick.has(c.id) ? "in" : "", st });
        if (!st.small) el.onclick = () => { pick.has(c.id) ? pick.delete(c.id) : pick.add(c.id); draw(); };
        coll.append(el);
      }
      const n = st.small ? list.length : pick.size;
      w.querySelector('[data-k="cnt"]').textContent = st.small ? `${n}장` : `${n}/20`;
      w.querySelector('[data-k="go"]').disabled = !st.small && n !== 20;
    };
    w.querySelector('[data-k="go"]').onclick = () => { step(run, { t: "deck", ids: st.small ? null : [...pick] }); saveRun(run); fx.tone(880, 0.12); fx.sparkle(innerWidth / 2, innerHeight / 2, "#ffcf4a", 40); closeWin(); staged = []; stagedState = run.state; enterMonth(); };
    draw();
  }

  // ---------- ④ 한 달 화면(SCN-03) ----------
  let hudEl = null;
  function hud(on) { hudEl?.remove(); hudEl = null; if (!on) return; hudEl = h(`<div data-hud></div>`); ui.append(hudEl); }
  function enterMonth() {
    closeWin(); hud(true);
    hudEl.innerHTML = `<div class="hud" data-k="res"></div><div class="lens" data-k="lens"></div><div class="lenspanel hidden" data-k="lp"></div>
      <div class="feed" data-k="feed"></div><div class="hint hidden" data-k="hint"></div><div class="vp hidden" data-k="vp"></div><div class="hand" data-k="hand"></div>
      <div class="act"><div class="stagebox hidden" data-k="stage"></div><div style="display:flex;gap:8px;position:relative">
        <button class="gbtn white sm speed" data-k="speed" title="애니메이션 속도(게임 시간은 그대로)">⏩ ×1</button><button class="gbtn white hidden" data-k="undo">↩ 빼기</button><button class="gbtn green hidden" data-k="commit">✔ 확정</button><button class="gbtn blue" data-k="adv">진행 ▶</button>
        <div class="menu hidden" data-k="menu"><button data-m="1">⏩ 1개월</button><button data-m="3">⏩ 3개월</button><button data-m="complete">🏗️ 완공까지</button><button data-m="event">⚡ 다음 사건까지</button></div></div></div>
      <button class="gbtn white sm snd" data-k="snd">${fx.sound ? "🔊" : "🔇"} 소리</button>`;
    const q = (k) => hudEl.querySelector(`[data-k="${k}"]`);
    q("adv").onclick = (e) => { e.stopPropagation(); q("menu").classList.toggle("hidden"); };
    q("menu").querySelectorAll("button").forEach((b) => (b.onclick = () => { q("menu").classList.add("hidden"); const m = b.dataset.m; doAdvance(/^\d+$/.test(m) ? +m : m); }));
    q("commit").onclick = doCommit;
    q("speed").onclick = () => { speed = (speed + 1) % SPEEDS.length; q("speed").textContent = `⏩ ×${SPEEDS[speed]}`; };
    q("undo").onclick = () => { staged.pop(); restage(); render(); };
    q("snd").onclick = () => { fx.setSound(!fx.sound); q("snd").textContent = `${fx.sound ? "🔊" : "🔇"} 소리`; };
    render();
  }
  const Q = (k) => hudEl?.querySelector(`[data-k="${k}"]`);
  function restage() {
    const r = staged.length ? E.commit(run.state, staged) : { state: run.state, results: [] };
    stagedState = r.state;
    const bad = r.results.findIndex((x) => !x.ok);
    if (bad >= 0) { staged = staged.slice(0, bad); stagedState = staged.length ? E.commit(run.state, staged).state : run.state; }
  }
  function goalChip(st) {
    const task = data.tasks.find((t) => t.id === st.taskId), g = task?.goals?.bronze?.[0];
    if (!g || g.t !== "fill") return "";
    const v = E.taskNum(coef, g.v), f = st.sector[g.s].fill;
    return `<div class="res" title="🥉 목표"><i style="background:#fff0dc">🥉</i>${SEC[g.s][0]} <span class="num" style="color:${f >= v ? "var(--ok)" : "var(--ink)"}">${Math.round(f * 100)}%</span><small>/ ${Math.round(v * 100)}%</small></div>`;
  }
  function render() {
    if (!hudEl) return;
    const st = run.state;
    const av = E.available(st, coef);
    Q("res").innerHTML = `<div class="res"><i style="background:#e7f0ff">📅</i><span class="num">${ym(st.month)}</span></div>
      <div class="res"><i style="background:#e6f9ef">⏳</i><span class="termbar"><u style="width:${(st.month / st.length) * 100}%"></u></span><small>남은 ${st.length - st.month}개월</small></div>
      <div class="res"><i style="background:#fff4d6">🪙</i><span class="num" style="color:${av < 0 ? "var(--bad)" : "inherit"}">${fmt(av)}</span><small>쓸 수 있는 돈</small></div>${goalChip(st)}`;
    // 렌즈 = 보고서 칸(SCN-03). 켜진 부문 + 인구 + 돈
    const L = Q("lens");
    L.innerHTML = [...st.sectorsOn.map((s) => [s, SEC[s][1], SEC[s][0]]), ["pop", "👥", "인구"], ["money", "🪙", "돈"]]
      .map(([k, e, n]) => `<button class="lensb ${lens === k ? "on" : ""}" data-l="${k}">${e}<span>${n}</span></button>`).join("");
    L.querySelectorAll("button").forEach((b) => (b.onclick = () => { lens = lens === b.dataset.l ? null : b.dataset.l; render(); repaint(); }));
    renderLens();
    renderFeed();
    renderHand();
    renderStage();
    paintBlocks(); buildMarks();
  }
  function renderLens() {
    const lp = Q("lp"), st = run.state;
    if (!lens) { lp.classList.add("hidden"); return; }
    lp.classList.remove("hidden");
    const floor = coef.get("judge.floor");
    if (SEC[lens]) {
      const s = st.sector[lens], col = css(lens);
      lp.innerHTML = `<h4>${SEC[lens][1]} ${SEC[lens][0]}</h4>
        <div class="row"><span>충족률</span><span><span class="gauge"><u style="width:${Math.min(100, s.fill / 1.5 * 100)}%;background:${col}"></u><i style="left:${floor / 1.5 * 100}%"></i></span> <b class="num">${s.fill.toFixed(2)}</b></span></div>
        <div class="row"><span>연면적</span><b class="num">${fmt(s.m2)}㎡</b></div>
        <div class="row"><span>하한선</span><b class="num">${floor}</b></div>
        ${st.over[lens] !== undefined ? `<div class="row"><span>공급과잉</span><b class="num">${st.over[lens].toFixed(2)}</b></div>` : ""}
        <div style="font-size:11.5px;color:var(--sub);margin-top:6px">지도: 이 부문 건물이 많은 블록일수록 진하게</div>`;
    } else if (lens === "pop") {
      const d = st.pop.night - st.pop0.night;
      lp.innerHTML = `<h4>👥 인구</h4><div class="row"><span>야간(사는 사람)</span><b class="num">${fmt(st.pop.night)}</b></div>
        <div class="row"><span>주간(일하는 사람 포함)</span><b class="num">${fmt(st.pop.day)}</b></div>
        <div class="row"><span>처음보다</span><b class="num" style="color:${d >= 0 ? "var(--ok)" : "var(--bad)"}">${d >= 0 ? "+" : ""}${fmt(d)}</b></div>`;
    } else {
      const lim = E.borrowLimit(st, coef);
      lp.innerHTML = `<h4>🪙 돈</h4><div class="row"><span>금고</span><b class="num">${fmt(st.cash)}</b></div>
        <div class="row"><span>쓸 수 있는 돈</span><b class="num">${fmt(E.available(st, coef))}</b></div>
        <div class="row"><span>지난달 수입</span><b class="num">+${fmt(st.money.income)}</b></div>
        <div class="row"><span>유지비·이자</span><b class="num">−${fmt(st.money.upkeep + st.money.interest)}</b></div>
        <div class="row"><span>부채</span><b class="num">${fmt(st.debt)}</b></div>
        <div class="row"><span>더 빌릴 수 있는 돈</span><b class="num">${fmt(Math.max(0, lim))}</b></div>
        <div style="display:flex;gap:6px;margin-top:8px"><button class="gbtn sm blue" data-k="bor" ${lim < 100 ? "disabled" : ""}>빌리기 +${fmt(Math.min(500, Math.max(0, lim)))}</button><button class="gbtn sm white" data-k="rep" ${st.debt <= 0 ? "disabled" : ""}>갚기 ${fmt(Math.min(500, st.debt))}</button></div>`;
      // 차입·상환은 「돈」 렌즈에서 즉시(SCN-04 · FIN-03)
      lp.querySelector('[data-k="bor"]').onclick = () => instant({ type: "borrow", amount: Math.min(500, lim) });
      lp.querySelector('[data-k="rep"]').onclick = () => instant({ type: "repay", amount: Math.min(500, st.debt, st.cash) });
    }
  }
  function instant(a) {
    const r = step(run, { t: "commit", actions: [a] });
    if (!r.results[0].ok) toast(r.results[0].reasons.join(" · "));
    else { fx.coins(innerWidth / 2, innerHeight * 0.3, 40); fx.tone(900, 0.1); }
    saveRun(run); restage(); render();
  }
  // 이번 달 소식 · 급한 것(말풍선) — 렌즈를 켜거나 카드를 집으면 접는다(SCN-03)
  function renderFeed() {
    const F = Q("feed"), st = run.state;
    if (lens || picked) { F.innerHTML = ""; return; }
    const items = [];
    if (st.stalledNow?.length) items.push(["urgent", "🚧", `공사 ${st.stalledNow.length}건이 돈이 모자라 멈춤`, "금고를 채우거나 빌려야 다시 간다", "#ffe1e8"]);
    if (st.fail?.floor > 0) items.push(["urgent", "⚠️", `하한선 아래 ${st.fail.floor}개월째`, "충족률이 낮은 부문을 채우세요", "#fff0dc"]);
    for (const n of st.events.notices ?? []) items.push(["", "📢", `공고 · ${n.cond?.s ? SEC[n.cond.s][0] : ""} ${n.cond?.t === "fill" ? `충족률 ${n.cond.v} 이상` : `${n.cond?.v}위 안`}이면 +${fmt(n.amount)}`, `${ym(n.deadline)} 마감`, "#e7f0ff"]);
    const m = st.events.mods ?? {};
    if (m.material && m.material !== 1) items.push(["", "🧱", `자재비 ×${m.material}`, "이번 달 짓는 비용", "#f1f3f9"]);
    if (m.offer && !m.offerUsed) items.push(["", "🤝", `업체 제안 · ${SEC[m.offer.sector]?.[0]} ×${m.offer.mult}`, "이번 달 한 건", "#e6f9ef"]);
    for (const s of lastStops) if (s.kind === "noticeClose") items.push(["", s.met ? "🎉" : "😢", s.met ? `공고 달성 +${fmt(s.amount)}` : "공고 놓침", "", s.met ? "#e6f9ef" : "#f1f3f9"]);
    F.innerHTML = items.slice(0, 3).map(([c, ic, tt, ss, bg]) => `<div class="bubble ${c}"><div class="ic" style="background:${bg}">${ic}</div><div><div class="tt">${tt}</div>${ss ? `<div class="ss">${ss}</div>` : ""}</div></div>`).join("");
  }
  function renderHand() {
    const H = Q("hand"), st = run.state;
    H.innerHTML = "";
    const glow = selBlock && !picked ? new Set(st.deck.filter((id) => { const c = data.cardMap.get(id); return c.kind === "build" && emptyParcels(selBlock, c).length && !(c.tier === "LM" && selBlock.kind !== "landmark"); })) : null;
    const n = st.deck.length;
    st.deck.forEach((id, i) => {
      const c = data.cardMap.get(id);
      const el = cardEl(c, { cls: `${picked === id ? "pick" : picked ? "off" : ""} ${glow?.has(id) ? "glow" : ""}` });
      const t = n > 1 ? i / (n - 1) - 0.5 : 0;
      el.style.transform = `rotate(${t * 18}deg) translateY(${Math.abs(t) * 30}px)`; el.style.zIndex = i;
      el.onclick = (e) => { e.stopPropagation(); pickCard(picked === id ? null : id); };
      H.append(el);
    });
    H.style.pointerEvents = "none";
  }
  function pickCard(id) {
    picked = id; Q("vp").classList.add("hidden");
    const card = id && data.cardMap.get(id);
    if (card && card.kind !== "build") { selBlock = null; showValue({ type: card.kind, cardId: id, scale: 0 }); }   // 제도·행사: 지도 고르기 없음(PRJ-04·05)
    else if (card && selBlock && emptyParcels(selBlock, card).length) chooseBlock(selBlock);
    else selBlock = null;
    const hint = Q("hint");
    if (card && card.kind === "build") { const n = placeableIds(card).size; hint.textContent = n ? `반짝이는 블록 ${n}곳에 놓을 수 있어요` : "놓을 자리가 없어요"; hint.classList.remove("hidden"); }
    else hint.classList.add("hidden");
    fx.tone(520, 0.05, "sine", 0.05);
    render();
  }
  // 지도 누르기(SCN-04 양방향)
  let down = null;
  map.canvas.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  map.canvas.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || !hudEl || busy || run?.state.phase !== "run") return;
    Q("menu")?.classList.add("hidden");
    const b = map.blockAt(e.clientX, e.clientY);
    if (!b) { selBlock = null; if (!picked) Q("vp").classList.add("hidden"); render(); return; }
    if (picked) {
      const card = data.cardMap.get(picked);
      if (card.kind === "build" && placeableIds(card).has(b.id)) chooseBlock(b);
      else { toast(b.kind === "none" ? "고를 수 없는 블록" : "이 블록에는 이 카드를 놓을 자리가 없어요"); return; }
    } else {
      selBlock = b; Q("vp").classList.add("hidden");
      const hint = Q("hint"); hint.textContent = `블록 ${b.id} · ${b.area_ha}ha · ${b.kind === "landmark" ? "🟦 단지 가능" : "🟨 건물"} — 반짝이는 카드를 집어 보세요`; hint.classList.remove("hidden");
    }
    render();
  });
  let parcelIx = 0, count = 1, form = null;
  function chooseBlock(b) {
    selBlock = b; parcelIx = 0; count = 1; form = null;
    showValue(buildAction());
  }
  function buildAction() {
    const card = data.cardMap.get(picked);
    const ps = emptyParcels(selBlock, card).sort((a, b) => (b.road - a.road) || (b.area - a.area));
    const p = ps[parcelIx % ps.length];
    const forms = data.cardMap.get(picked).forms;
    return { type: "build", cardId: picked, blockId: selBlock.id, parcelId: p.id, count, ...(forms ? { form: form ?? forms[0].id } : {}), _n: ps.length };
  }
  // 값 카드(SCN-04): 비용·기간·점수 세 칸 + 예산선, 경고는 있을 때만, 식은 「자세히」
  function showValue(a) {
    const card = data.cardMap.get(a.cardId), s = mainOf(card);
    const { _n, ...act } = a;
    const pv = E.preview(stagedState, act);
    const av0 = E.available(run.state, coef);
    const used = av0 - (pv.availableAfter ?? av0);
    const bar = av0 > 0 ? used / av0 : 9;
    const vp = Q("vp");
    vp.style.setProperty("--c", css(SEC[s] ? s : "common"));
    const parts = pv.scoreParts ? Object.entries(pv.scoreParts).map(([k, v]) => `<tr><td>${k}</td><td class="num">${typeof v === "number" ? (Math.abs(v) < 10 ? v.toFixed(2) : fmt(v)) : v}</td></tr>`).join("") : "";
    const fills = pv.fillDelta ? Object.entries(pv.fillDelta).filter(([, v]) => v).map(([k, v]) => `<tr><td>${SEC[k]?.[1] ?? ""} ${SEC[k]?.[0] ?? k} 충족률</td><td class="num">+${v.toFixed(3)}</td></tr>`).join("") : "";
    vp.innerHTML = `<div class="head"><span class="em">${EM[card.id] ?? SEC[s]?.[1] ?? "⭐"}</span><div><b>${card.lv?.[(pv.lv ?? 1) - 1] ?? card.name}</b><div style="font-size:12px;opacity:.9">${card.tier} · ${a.blockId ? `블록 ${a.blockId}` : card.kind === "policy" ? "제도 · 즉시" : "행사 · 즉시"}</div></div></div>
      <div class="body"><div class="stat"><div><i>🪙</i><b class="num">${pv.cost != null ? fmt(pv.cost) : "—"}</b><small>비용</small></div><div><i>⏳</i><b class="num">${pv.months ?? "—"}</b><small>개월</small></div><div><i>⭐</i><b class="num">${pv.score != null ? fmt(pv.score) : "—"}</b><small>점수</small></div></div>
      <div class="budget ${bar > 1 ? "over" : ""}"><u style="width:${Math.min(100, Math.max(0, bar * 100))}%"></u></div>
      <div class="bnote"><span>예산선 ${Math.round(bar * 100)}%</span><span>남는 돈 🪙${fmt(pv.availableAfter ?? 0)}</span></div>
      ${(pv.warnings ?? []).map((x) => `<div class="wtag">⚠️ ${x}</div>`).join("")}
      ${pv.ok ? "" : `<div class="wtag" style="color:var(--bad);background:#ffe8ee">⛔ ${(pv.reasons ?? []).join(" · ")}</div>`}
      ${a.form ? `<div style="display:flex;gap:6px;margin-top:8px;align-items:center;font-size:12px;font-weight:800">형태 ${card.forms.map((f) => `<button class="mini ${a.form === f.id ? "on" : ""}" data-f="${f.id}">${f.label}</button>`).join("")}</div>` : ""}
      ${a.type === "build" ? `<div style="display:flex;gap:6px;margin-top:8px;align-items:center;font-size:12px;font-weight:800">동수 ${[1, 2, 3].map((k) => `<button class="mini ${count === k ? "on" : ""}" data-c="${k}">${k}</button>`).join("")}${_n > 1 ? `<button class="link" data-k="next" style="margin-left:auto">다른 자리 (${(parcelIx % _n) + 1}/${_n})</button>` : ""}</div>` : ""}
      ${a.type === "event" ? `<div style="display:flex;gap:6px;margin-top:8px;font-size:12px;font-weight:800">규모 ${["소", "중", "대"].map((k, i) => `<button class="mini ${a.scale === i ? "on" : ""}" data-sc="${i}">${k}</button>`).join("")}</div>` : ""}
      <div class="more"><button class="link" data-k="more">자세히 ▾</button><div class="hidden" data-k="tbl"><table>${parts}${fills}${pv.jobs ? `<tr><td>일자리</td><td class="num">+${fmt(pv.jobs)}</td></tr>` : ""}</table></div></div>
      <div class="vfoot"><button class="gbtn white sm" data-k="x">닫기</button><button class="gbtn sm" data-k="add" ${pv.ok ? "" : "disabled"}>📝 이번 계획에 넣기</button></div></div>`;
    vp.classList.remove("hidden");
    vp.querySelector('[data-k="more"]').onclick = () => vp.querySelector('[data-k="tbl"]').classList.toggle("hidden");
    vp.querySelector('[data-k="x"]').onclick = () => { vp.classList.add("hidden"); selBlock = null; render(); };
    vp.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { count = +b.dataset.c; showValue(buildAction()); }));
    vp.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { form = b.dataset.f; showValue(buildAction()); }));
    vp.querySelectorAll("[data-sc]").forEach((b) => (b.onclick = () => showValue({ ...a, scale: +b.dataset.sc })));
    const nx = vp.querySelector('[data-k="next"]'); if (nx) nx.onclick = () => { parcelIx++; showValue(buildAction()); };
    vp.querySelector('[data-k="add"]').onclick = () => {
      staged.push(act); restage();
      if (!staged.includes(act)) { toast("넣을 수 없어요"); return; }
      fx.tone(760, 0.08); const p = act.blockId && centerOf(act.blockId); if (p) fx.sparkle(p[0], p[1], "#ffcf4a", 16);
      vp.classList.add("hidden"); picked = null; selBlock = null; Q("hint").classList.add("hidden"); render();
    };
  }
  const centerOf = (blockId) => { const b = data.blocks[map.blockIx.get(blockId)]; return b && map.screenOf(b.centroid[0], b.centroid[1], 10); };
  // 「이번 계획」 상자 — 넣었을 때만 보인다(SCN-03 ⓔ)
  function renderStage() {
    const box = Q("stage"), on = staged.length > 0;
    Q("undo").classList.toggle("hidden", !on); Q("commit").classList.toggle("hidden", !on); box.classList.toggle("hidden", !on);
    if (!on) return;
    const r = E.commit(run.state, staged);
    const total = r.results.reduce((a, x) => a + (x.preview.cost ?? 0), 0);
    const score = r.results.reduce((a, x) => a + (x.preview.score ?? 0), 0);
    const av0 = E.available(run.state, coef), after = E.available(r.state, coef);
    const bar = av0 > 0 ? (av0 - after) / av0 : 9;
    box.innerHTML = `<b>📝 이번 계획 ${staged.length}건</b><div>${staged.map((a) => `${EM[a.cardId] ?? "⭐"}`).join(" ")}</div>
      <div>🪙 <b class="num">${fmt(total)}</b> · ⭐ <b class="num">${fmt(score)}</b></div>
      <div class="budget ${bar > 1 ? "over" : ""}" style="margin:4px 0 0;height:10px"><u style="width:${Math.min(100, bar * 100)}%"></u></div><div class="bnote"><span>예산선</span><span>${Math.round(bar * 100)}%</span></div>`;
    Q("commit").disabled = bar > 1;
  }
  // [확정](SCN-04): 돈이 나가고 공사가 시작된다 — 작은 연출(SCN-08)
  function doCommit() {
    if (!staged.length) return;
    const acts = staged; staged = [];
    const r = step(run, { t: "commit", actions: acts });
    saveRun(run); restage(); syncMap(run.state);
    let k = 0;
    r.results.forEach((x, i) => {
      if (!x.ok) return;
      const p = acts[i].blockId && centerOf(acts[i].blockId);
      setTimeout(() => { if (p) { fx.sparkle(p[0], p[1], "#6ee7a0", 26); fx.dust(p[0], p[1], 14); fx.floaty("✓ 착공", p[0], p[1] - 20, "#22b573", 20); } fx.tone(600 + k * 120, 0.09); }, k++ * 160);
    });
    render();
  }

  // ---------- 진행(SCN-05) ----------
  const SPEEDS = [1, 2, 4]; let speed = 0;   // 배속은 애니메이션 속도만 바꾼다 — 게임 시간·결과와 무관(SCN-05)
  async function doAdvance(how) {
    if (busy || staged.length) { if (staged.length) toast("이번 계획을 먼저 확정하거나 빼 주세요"); return; }
    busy = true; picked = null; selBlock = null; lens = null; Q("vp").classList.add("hidden"); Q("hint").classList.add("hidden");
    const m0 = run.state.month, before = run.state;
    const months = advanceMonths(run, how);
    saveRun(run); stagedState = run.state;
    const all = months.flatMap((r) => r.stops);
    lastStops = all;
    let done = 0;
    for (const r of months) {                 // 지나가는 달: 달마다 공사가 올라가고 완공이 터진다
      const risen = syncMap(r.state, true);
      done += risen.length;
      hudEl && (Q("res").querySelector(".num").textContent = ym(r.state.month));
      let i = 0;
      for (const [bid, s] of risen) {
        const b = r.state.buildings[bid];
        setTimeout(() => {
          const p = map.screenOf(s.cx, s.cn, s.h + 6);
          if (!p) return;
          fx.dust(p[0], p[1] + 20, 24); fx.sparkle(p[0], p[1], "#ffcf4a", 30); fx.floaty(`🏗️ 완공 +${fmt(b.score)}`, p[0], p[1] - 10, "#ffcf4a", 22); fx.tone(700 + i * 80, 0.12); fx.boom(0.15);
          if (s.card.tier === "L" || s.card.tier === "LM") fx.show(4, 1.1);   // 큰 건물·랜드마크는 폭죽
        }, 200 + i++ * 300 / SPEEDS[speed]);
      }
      await wait((months.length > 1 ? 450 : 250) / SPEEDS[speed] + risen.length * 300 / SPEEDS[speed]);
    }
    repaint();
    const n = run.state.month - m0;
    const cancel = all.filter((x) => x.kind === "cancel").length, notice = all.filter((x) => x.kind === "noticeClose");
    toast([`${n}개월 지남`, done && `완공 ${done}`, cancel && `🚧 해지 ${cancel}`, ...notice.map((x) => (x.met ? `📢 공고 달성 +${fmt(x.amount)}` : "📢 공고 놓침"))].filter(Boolean).join(" · "));
    for (const x of notice) if (x.met) setTimeout(() => fx.coins(innerWidth / 2, innerHeight * 0.35, 80), 300);
    render();
    busy = false;
    if (run.state.phase === "yearEnd") settleYear();
    else if (run.state.phase === "ended") settleEnd();
  }

  // ---------- 결산(SCN-08): 핀볼 → 배수 → 보상·등급 ----------
  async function playPinball(ys) {
    const st = run.state;
    const y0 = (ys.n - 1) * 12;
    const mine = Object.entries(st.buildings);
    if (mine.length) {   // 내 건물들이 화면에 들어오게
      const cs = mine.map(([, b]) => parcelMap.get(b.parcelId).poly[0]);
      const cx = cs.reduce((a, p) => a + p[0], 0) / cs.length, cn = cs.reduce((a, p) => a + p[1], 0) / cs.length;
      const span = Math.max(600, ...cs.map((p) => Math.hypot(p[0] - cx, p[1] - cn) * 2.6));
      map.flyTo(cx, cn, Math.min(5500, span * 1.8));
      await wait(900);
    }
    const pegs = [];
    for (const [bid, b] of mine) {
      const s = shapeOf(b.cardId, b.parcelId);
      const p = map.screenOf(s.cx, s.cn, s.h + 4);
      if (!p || p[1] < 170 || p[1] > innerHeight - 60) continue;
      const thisYear = b.builtMonth > y0;
      pegs.push({ x: p[0], y: p[1], icon: EM[b.cardId] ?? "🏢", v: thisYear ? b.score : 0, big: s.card.tier === "L" || s.card.tier === "LM" });
    }
    // 겹친 핀은 하나로(점수는 합친다)
    const merged = [];
    for (const p of pegs) { const q = merged.find((m) => Math.hypot(m.x - p.x, m.y - p.y) < 26); if (q) { q.v += p.v; q.big ||= p.big; } else merged.push({ ...p }); }
    const mults = Object.entries(ys.mults).map(([k, v]) => [MULT_NAME[k] ?? k, v]);
    if (ys.weight !== 1) mults.push([`${ys.n}년차 가중`, ys.weight]);
    await pinball(fx, { pegs: merged.slice(0, 60), parts: { chips: ys.base, mults, total: ys.score }, title: `🏆 ${ys.n}년차 결산 — 공이 내 건물에 부딪히면 그 건물 점수가 쌓여요` });
  }
  async function settleYear() {
    const st = run.state, ys = st.yearScores[st.yearScores.length - 1], rw = st.settle.reward;
    hud(false);
    await playPinball(ys);
    const ups = new Set(); let newCard = null, replace = null;
    const all = ["agg", "supplyCtrl", "fillGap"];
    const body = h(`<div><div class="stepbox">${all.map((k) => `<div class="mrow"><span>${MULT_NAME[k]}</span><span class="mbadge ${ys.mults[k] ? "" : "no"}">${ys.mults[k] ? "×" + ys.mults[k] : "—"}</span></div>`).join("")}
      <div class="bigscore num">${fmt(ys.score)}</div>
      <div class="mrow"><span>🪙 금고 보상</span><b class="num">+${fmt(rw.cash)}</b></div>
      ${rw.upgrades ? `<div style="font-weight:800;margin:8px 0 4px">⬆️ 카드 업그레이드 ${rw.upgrades}장 고르기</div><div class="minis" data-k="ups">${st.deck.map((id) => `<span class="mini" data-id="${id}">${EM[id] ?? "⭐"} ${data.cardMap.get(id).name}</span>`).join("")}</div>` : ""}
      ${rw.newCardOffer.length ? `<div style="font-weight:800;margin:10px 0 4px">🎁 새 카드 1종(덱의 한 장과 바꿈, 안 골라도 됨)</div><div class="choose" data-k="offer">${rw.newCardOffer.map((id) => { const c = data.cardMap.get(id); return `<div class="opt" data-id="${id}"><span class="em">${EM[id] ?? "⭐"}</span><b>${c.name}</b>🪙${fmt(c.cost)}</div>`; }).join("")}</div><div class="minis hidden" data-k="rep" style="margin-top:6px"></div>` : ""}</div></div>`);
    const w = win({ ribbon: `🏆 ${ys.n}년차 결산<small>${ym(st.month)}</small>`, color: "rb-gold", body, width: 600, foot: `<span></span><button class="gbtn" data-k="go">다음 해 ▶</button>` });
    w.querySelectorAll('[data-k="ups"] .mini').forEach((m) => (m.onclick = () => { const id = m.dataset.id; if (ups.has(id)) ups.delete(id); else if (ups.size < rw.upgrades) ups.add(id); m.classList.toggle("on", ups.has(id)); }));
    w.querySelectorAll('[data-k="offer"] .opt').forEach((o) => (o.onclick = () => {
      newCard = newCard === o.dataset.id ? null : o.dataset.id; replace = null;
      w.querySelectorAll('[data-k="offer"] .opt').forEach((x) => x.classList.toggle("on", x.dataset.id === newCard));
      const rp = w.querySelector('[data-k="rep"]'); rp.classList.toggle("hidden", !newCard);
      rp.innerHTML = "바꿀 카드: " + st.deck.map((id) => `<span class="mini" data-id="${id}">${EM[id] ?? "⭐"} ${data.cardMap.get(id).name}</span>`).join("");
      rp.querySelectorAll(".mini").forEach((m) => (m.onclick = () => { replace = m.dataset.id; rp.querySelectorAll(".mini").forEach((x) => x.classList.toggle("on", x.dataset.id === replace)); }));
    }));
    fx.coins(innerWidth / 2, innerHeight * 0.4, 60);
    w.querySelector('[data-k="go"]').onclick = () => {
      const choices = { upgrade: [...ups], newCard: newCard && replace ? { id: newCard, replace } : null };
      step(run, { t: "yearEnd", choices }); saveRun(run); stagedState = run.state; lastStops = []; closeWin(); enterMonth();
    };
  }
  async function settleEnd() {
    const st = run.state, e = st.ended;
    hud(false);
    const ys = st.yearScores[st.yearScores.length - 1];
    if (ys) await playPinball(ys);
    const rec = await record(run);
    const tm = Object.entries(e.termMults);
    const body = h(`<div><div class="stepbox">
      ${st.yearScores.map((y) => `<div class="mrow"><span>${y.n}년차</span><b class="num">${fmt(y.score)}</b></div>`).join("")}
      <div data-k="tm"></div><div class="bigscore num" data-k="score">0</div>
      <div class="medals"><span data-m="bronze">🥉</span><span data-m="silver">🥈</span><span data-m="gold">🥇</span></div>
      <div style="text-align:center;font-weight:800" data-k="line"></div></div></div>`);
    const w = win({ ribbon: `🎖️ 임기 종료 · 최종 보고<small>${st.month}/${st.length}개월 · 판 #${run.seed}</small>`, color: "rb-purple", body, width: 600,
      foot: `<button class="gbtn white" data-k="again">🔁 같은 판 번호로 다시</button><button class="gbtn" data-k="new">새 판 ▶</button>` });
    const T = w.querySelector('[data-k="tm"]');
    let mult = 1;
    for (const [k, v] of tm) { await wait(450); mult *= v; T.append(h(`<div class="mrow"><span>${MULT_NAME[k] ?? k}</span><span class="mbadge">×${v}</span></div>`)); fx.boom(0.2); fx.tone(500 + mult * 200, 0.1); }
    await wait(300);
    const sc = w.querySelector('[data-k="score"]');
    await fx.countUp(sc, 0, e.score, 1400, fmt);
    sc.classList.add("pop");
    let n = 0;
    for (const m of ["bronze", "silver", "gold"]) if (e.medals[m]) { await wait(450); w.querySelector(`[data-m="${m}"]`).classList.add("on"); fx.show(3 + n * 2, 1 + n * 0.3); n++; }
    if (n) fx.confetti(120 + n * 80);
    w.querySelector('[data-k="line"]').textContent = `${e.line}${rec.isBest && rec.prev !== undefined ? " · 🏅 최고 기록!" : ""}`;
    if (rec.isBest && rec.prev !== undefined) { fx.show(8, 1.5); fx.confetti(300); }
    w.querySelector('[data-k="again"]').onclick = () => restart(run.seed);
    w.querySelector('[data-k="new"]').onclick = () => restart(null);
  }
  // 새 판은 페이지를 다시 읽는다 — 숨긴 건물·지은 건물 묶음을 깨끗이 되돌리는 가장 단순한 길
  async function restart(seed) {
    await clearRun();
    location.hash = seed ? `seed=${seed}` : "";
    location.reload();
  }

  let toastT = 0;
  function toast(text) {
    ui.querySelector(".toast")?.remove();
    const t = h(`<div class="toast"></div>`); t.textContent = text; ui.append(t);
    clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 3500);
  }

  // 검수 약속(scripts/qa/sim_test.py)
  window.__sim = { get state() { return run?.state; }, get staged() { return staged; }, get busy() { return busy; }, get sites() { return siteG.children.length; }, get mine() { return drawn.size; }, get marks() { return marks.length; }, get hiddenN() { return hidden.size; }, get lens() { return lens; }, blockScreen: (id) => centerOf(id), placeable: (id) => [...placeableIds(data.cardMap.get(id))], map, ready: true };
  const want = +(location.hash.match(/seed=(\d+)/) || [])[1];
  if (want) { history.replaceState(null, "", location.pathname); run = createRun(data, { seed: want, taskId: "t1" }); screenPlan(); }
  else screenStart();
}
createApp.loadData = loadData;
