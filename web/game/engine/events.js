// 사건 — 판 시작에 판 길이만큼을 통째로 펴 둔다. 이후 어떤 행동도 표를 바꾸지 않는다(같은 판 번호 = 같은 세계).
// 규칙: EVT-01(사건표) · EVT-03(여건) · EVT-04(이번 달 소식) · EVT-05(공고) · EVT-06(돌발) · EVT-07(대응) · REC-01 · MGM-06(기회).
import { rng, pickWeighted } from "./rng.js";
import { modsOf, onOrder } from "./mods.js";
import { buildCandidates, taxYearly } from "./recruit.js";
import { withdrawBuilding, withdrawExisting, restoreSupply, restoreExisting, addConverted } from "./removal.js";
import { specCard } from "./spec.js";

const pickInt = (lo, hi, u) => lo + Math.floor(u * (hi - lo + 1));
const round3 = (x) => Math.round(x * 1000) / 1000;
const ECON = ["shop", "industry", "tech", "culture"];

// EVT-03 한 해의 여건 — 시대 네 축 + 외부. 역풍 쪽으로 windBias 만큼 기운다. 산업 축은 순풍/없음 둘뿐이다
function drawEra(seed, coef, year, on) {
  const b = coef.get("windBias");
  const axis = (k) => { const u = rng(seed, "era", k, year); return u < 1 / 3 - b ? 1 : u < 2 / 3 - b ? 0 : -1; };
  const econOn = ECON.filter((s) => on.includes(s));
  const ind = rng(seed, "era", "industry", year) < 0.5 - b && econOn.length > 0 ? 1 : 0;
  const era = { econ: axis("econ"), fund: axis("fund"), popTrend: axis("pop"), industry: ind };
  if (ind) era.sector = econOn[Math.floor(rng(seed, "era", "sector", year) * econOn.length)];
  const keys = Object.keys(coef.get("outside"));
  const outside = keys[Math.floor(rng(seed, "era", "outside", year) * keys.length)];
  return { era, outside };
}
export const OUT_WIND = { park: -1, mall: -1, rule: -1, none: 0, rail: 1, road: 1, exodus: 1 };
// 두 칸(시대·외부)의 바람과 난이도 ●●●○○ (역풍 개수로)
export function windOf(c) {
  const e = c.era, sum = e.econ + e.fund + e.popTrend + e.industry;
  const era = Math.sign(sum), outside = OUT_WIND[c.outside] ?? 0;
  const bad = [e.econ, e.fund, e.popTrend, outside].filter((x) => x < 0).length;
  return { era, outside, hard: 1 + bad };
}

// EVT-01 사건표. 칸 하나 = { month, news:[…], notice|null, shock|null, era|null, recruits:[], chance|null }
export function buildTable(seed, coef, sectorsOn, length, { features = {}, cards = [], blocks = [] } = {}) {
  const table = [];
  const [countA] = coef.get("news.count");
  const kinds = coef.get("news.kinds");
  const [matLo, matHi] = coef.get("news.material");
  const n = coef.get("news.notice");
  let era = null;
  for (let m = 1; m <= length; m++) {
    const year = Math.floor((m - 1) / 12) + 1, first = m % 12 === 1;
    if (features.era && first) era = drawEra(seed, coef, year, sectorsOn);
    // 국비 기조가 공고 빈도를 곱한다(EVT-03)
    const fundM = era ? coef.get("era").fund[era.era.fund > 0 ? 0 : era.era.fund < 0 ? 2 : 1] : 1;
    const kindsNow = fundM === 1 ? kinds : { ...kinds, notice: kinds.notice * fundM };
    const cnt = rng(seed, "news", "count", m) < countA ? 1 : 2;
    const news = [];
    let notice = null;
    for (let k = 0; k < cnt; k++) {
      const kind = pickWeighted(kindsNow, rng(seed, "news", "kind", m, k));
      if (kind === "material") news.push({ kind, mult: round3(matLo + rng(seed, "news", "mat", m, k) * (matHi - matLo)) });
      else if (kind === "offer") news.push({ kind, sector: sectorsOn[Math.floor(rng(seed, "news", "offer", m, k) * sectorsOn.length)], mult: coef.get("news.offer") });
      else if (kind === "labor") news.push({ kind });
      else if (kind === "rate") news.push({ kind, delta: (rng(seed, "news", "rate", m, k) < 0.5 ? 1 : -1) * coef.get("news.rate").delta, months: coef.get("news.rate").months });
      else if (kind === "notice" && !notice) {
        const dl = pickInt(n.deadline[0], n.deadline[1], rng(seed, "news", "dl", m, k));
        const sector = sectorsOn[Math.floor(rng(seed, "news", "ns", m, k) * sectorsOn.length)];
        const byRank = rng(seed, "news", "ct", m, k) < 0.5;
        notice = {
          id: `n${m}`, post: m, deadline: m + dl,
          amount: Math.round(n.amount[0] + rng(seed, "news", "amt", m, k) * (n.amount[1] - n.amount[0])),
          cond: byRank ? { t: "rank", s: sector, v: n.rank } : { t: "fill", s: sector, v: n.fill[Math.floor(rng(seed, "news", "fv", m, k) * n.fill.length)] },
        };
        news.push({ kind, id: notice.id });
      }
    }
    table.push({ month: m, news, notice, shock: null, era: features.era && first ? era : null, recruits: [] });
  }
  const years = Math.ceil(length / 12);
  for (let y = 1; y <= years; y++) {
    if (features.shock) { // EVT-06 해마다 0~2회
      const cnt = Number(pickWeighted(Object.fromEntries(coef.get("shock.perYear").map((v, i) => [`k${i}`, v])), rng(seed, "shock", "n", y)).slice(1));
      for (let k = 0; k < cnt; k++) {
        const row = table[(y - 1) * 12 + Math.floor(rng(seed, "shock", "m", y, k) * 12)];
        if (row && row.month > coef.get("assist.graceMonths")) row.shock ??= { kind: pickWeighted(coef.get("shock.kinds"), rng(seed, "shock", "kind", y, k)) };
      }
    }
    if (features.recruit) for (const c of buildCandidates(seed, coef, cards, y)) table[c.month - 1]?.recruits.push(c);
    // MGM-06 기회 — 판 가운데에서 가까운 블록 위에 뜬다
    const chanceKinds = ["dice", "puzzle"].filter((k) => (features.mini || []).includes?.(k));
    if (chanceKinds.length && blocks.length) {
      const near = [...blocks].filter((b) => b.kind !== "none").sort((a, b) => dist2(a) - dist2(b) || (a.id < b.id ? -1 : 1)).slice(0, coef.get("mini.chanceBlocks"));
      const per = coef.get("mini.chancePerYear");
      for (let k = 0; k < per; k++) { // 한 해를 고르게 나눈 칸 안에서 달을 뽑는다
        const span = 12 / per, mo = (y - 1) * 12 + 1 + Math.floor(k * span + rng(seed, "mini", "cm", y, k) * span);
        const row = table[mo - 1];
        if (!row) continue;
        row.chance = { id: `c${mo}`, kind: chanceKinds[k % chanceKinds.length], blockId: near[Math.floor(rng(seed, "mini", "cb", y, k) * near.length)].id };
      }
    }
  }
  return table;
}
const dist2 = (b) => b.centroid[0] * b.centroid[0] + b.centroid[1] * b.centroid[1];

// 공고 조건이 지금 맞는가(EVT-05). 순위 = 켜진 부문 중 판정 충족률 순위(1 이 가장 높다).
export function noticeMet(state, c) {
  const f = state.sector[c.s].fill;
  if (c.t === "fill") return f >= c.v;
  const rank = 1 + state.sectorsOn.filter((s) => state.sector[s].fill > f).length;
  return rank <= c.v;
}
// 공고 금액에는 국비 기조와 국비 삭감이 곱해진다
export const noticeAmount = (state, coef, nt) => Math.round(nt.amount * modsOf(state, coef).fund);

// 한 달 순서 2 — 이번 달 소식 적용 · 공고 게시·마감 · 돌발 · 대응 결과 · 기회
export function eventStep(state, ctx, stops) {
  state.events.pendingShock = null; // 답하지 않은 돌발은 방치(EVT-07 C)
  recoverStep(state, ctx, stops);
  const row = state.events.table[state.month - 1];
  if (!row) return;
  const mods = state.events.mods;
  for (const nw of row.news) {
    if (nw.kind === "material") mods.material = nw.mult;
    else if (nw.kind === "offer") mods.offer = { sector: nw.sector, mult: nw.mult };
    else if (nw.kind === "labor") mods.labor = true;
    else if (nw.kind === "rate") state.events.rate = { delta: nw.delta, until: state.month + nw.months - 1 };
  }
  if (row.notice) state.events.notices.push({ ...row.notice });
  const due = state.events.notices.filter((x) => x.deadline === state.month);
  for (const nt of due) {
    const met = noticeMet(state, nt.cond), amount = noticeAmount(state, ctx.coef, nt);
    if (met) state.cash += amount;
    state.events.log.push({ month: state.month, id: nt.id, met, amount });
    stops.push({ kind: "noticeClose", id: nt.id, met, amount });
  }
  state.events.notices = state.events.notices.filter((x) => x.deadline > state.month);
  if (row.shock) shockStep(state, ctx, row.shock, stops);
  state.chances = (state.chances ?? []).filter((c) => c.until >= state.month);
  if (row.chance) {
    state.chances.push({ ...row.chance, until: state.month + ctx.coef.get("mini.chanceMonths") - 1 });
    stops.push({ kind: "chance", id: row.chance.id, mini: row.chance.kind, blockId: row.chance.blockId });
  }
}

// EVT-06 돌발. 대상은 난수 없이 정해진다
function shockStep(state, ctx, sh, stops) {
  const coef = ctx.coef;
  state.events.lastShock = state.month;
  if (sh.kind === "fundCut") {
    const f = coef.get("shock.fundCut");
    for (const nt of state.events.notices) nt.amount = Math.round(nt.amount * f.noticeMult);
    state.events.fundCut = { until: state.month + f.months - 1 };
    stops.push({ kind: "shock", shock: "fundCut", months: f.months });
  } else if (sh.kind === "rival") {
    const on = onOrder(state).filter((s) => ECON.includes(s));
    if (!on.length) return;
    const sector = on.reduce((a, b) => (state.sector[b].fill > state.sector[a].fill ? b : a));
    const months = coef.get("shock.rival").months;
    state.events.rival = { sector, until: state.month + months - 1 };
    stops.push({ kind: "shock", shock: "rival", sector, months });
  } else {
    const t = leaveTarget(state, ctx);
    if (!t) return;
    if (t.kind === "mine") {
      withdrawBuilding(state, ctx, t.id);
      const k = state.contracts.find((x) => x.building === t.id);
      if (k) k.st = "over";
    } else {
      (state.vacantM2 ??= {})[t.id] = t.m2;
      withdrawExisting(state, ctx, t.id);
    }
    state.events.pendingShock = { kind: "leave", ...t, targetKind: t.kind, month: state.month };
    stops.push({ kind: "shock", shock: "leave", target: t });
  }
}
function leaveTarget(state, ctx) {
  const dens = ctx.coef.get("pop.jobsPerArea");
  const mine = (id) => {
    const b = state.buildings[id], c = specCard(ctx, b);
    let jobs = 0;
    for (const [s, w] of Object.entries(c.w)) if (w > 0) jobs += (b.m2 * w * dens[s]) / 1000;
    return { kind: "mine", id, blockId: b.blockId, m2: b.m2, sector: "industry", cardId: b.cardId, jobs: Math.round(jobs) };
  };
  const live = state.contracts.filter((k) => k.st === "live").sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1));
  if (live.length) return mine(live[0].building);
  const own = Object.entries(state.buildings).filter(([, b]) => !b.vacant && !b.conv && (specCard(ctx, b).w.industry ?? 0) >= 0.5).sort((a, b) => b[1].m2 - a[1].m2 || (a[0] < b[0] ? -1 : 1));
  if (own.length) return mine(own[0][0]);
  let best = null;
  for (const e of ctx.existMap.values()) {
    if (e.sector !== "industry" || state.removedExisting.includes(e.bid) || state.vacantExisting.includes(e.bid)) continue;
    if (state.occ[e.parcel]) continue; // 철거 중인 곳은 뺀다
    if (!best || e.m2 > best.m2) best = e;
  }
  return best && { kind: "existing", id: best.bid, blockId: best.blockId, m2: best.m2, sector: "industry", jobs: Math.round((best.m2 * dens.industry) / 1000) };
}

// EVT-07 대응 셋의 값. 비용은 확정 전에 다 보인다
export function respondOptions(state, coef) {
  const s = state.events.pendingShock;
  if (!s) return null;
  const R = coef.get("shock.respond"), d = coef.get("cost.demolish");
  const tier = s.m2 <= d.small.maxM2 ? d.small : s.m2 <= d.mid.maxM2 ? d.mid : d.large;
  const crisis = s.jobs >= coef.get("shock.crisisJobs");
  const A = taxYearly(coef, s.m2) * R.A.costYears, B = s.m2 * coef.get("cost.buildUnit.industry") * tier.rate;
  const back = crisis ? coef.get("shock.crisisFund") : 0;
  return {
    crisis, fund: back,
    A: { cost: crisis ? A / 2 : A, months: R.A.months }, B: { cost: crisis ? B / 2 : B, months: R.B.months, share: R.B.share, sectors: onOrder(state).filter((x) => x !== "industry" && coef.has(`cost.buildUnit.${x}`)) }, C: { cost: 0 },
  };
}

// 대응한 결과가 찾아온다 — A 다시 입주 · B 다른 쓰임으로
function recoverStep(state, ctx, stops) {
  for (const r of state.recoveries ?? []) {
    if (r.done || r.at > state.month) continue;
    r.done = true;
    const b = r.targetKind === "mine" ? state.buildings[r.id] : null;
    if (r.targetKind === "mine" && !b) continue; // 그 사이 철거했다
    if (r.targetKind !== "mine" && !state.vacantExisting.includes(r.id)) continue;
    if (r.choice === "A") {
      if (b) restoreSupply(state, ctx, b); else restoreExisting(state, ctx, r.id);
    } else {
      const conv = { conv: r.sector, convM2: r.m2 * ctx.coef.get("shock.respond").B.share };
      addConverted(state, ctx, conv, 1);
      if (b) { Object.assign(b, conv); b.vacant = false; } else state.vacantExisting = state.vacantExisting.filter((x) => x !== r.id);
    }
    stops.push({ kind: "recover", choice: r.choice, id: r.id, blockId: r.blockId, sector: r.sector ?? "industry" });
  }
}
