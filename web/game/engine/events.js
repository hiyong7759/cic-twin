// 사건 — 판 시작에 48개월(과제 길이)치를 통째로 펴 둔다. 이후 어떤 행동도 표를 바꾸지 않는다(같은 판 번호 = 같은 세계).
// 규칙: EVT-01(사건표) · EVT-04(이번 달 소식) · EVT-05(공고). 시대·외부(EVT-03)와 돌발(EVT-06·07)은 2차.
import { rng, pickWeighted } from "./rng.js";

const pickInt = (lo, hi, u) => lo + Math.floor(u * (hi - lo + 1));
const round3 = (x) => Math.round(x * 1000) / 1000;

// EVT-01 사건표. 칸 하나 = { month, news:[…], notice|null, shock:null, era:null, recruits:[] }
export function buildTable(seed, coef, sectorsOn, length) {
  const table = [];
  const [countA] = coef.get("news.count");
  const kinds = coef.get("news.kinds");
  const [matLo, matHi] = coef.get("news.material");
  const n = coef.get("news.notice");
  for (let m = 1; m <= length; m++) {
    const cnt = rng(seed, "news", "count", m) < countA ? 1 : 2;
    const news = [];
    let notice = null;
    for (let k = 0; k < cnt; k++) {
      const kind = pickWeighted(kinds, rng(seed, "news", "kind", m, k));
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
    table.push({ month: m, news, notice, shock: null, era: null, recruits: [] });
  }
  return table;
}

// 공고 조건이 지금 맞는가(EVT-05). 순위 = 켜진 부문 중 판정 충족률 순위(1 이 가장 높다).
export function noticeMet(state, c) {
  const f = state.sector[c.s].fill;
  if (c.t === "fill") return f >= c.v;
  const rank = 1 + state.sectorsOn.filter((s) => state.sector[s].fill > f).length;
  return rank <= c.v;
}

// 한 달 순서 2 — 이번 달 소식 적용 · 공고 게시·마감(마감은 멈춤)
export function eventStep(state, ctx, stops) {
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
    const met = noticeMet(state, nt.cond);
    if (met) state.cash += nt.amount; // 국비 기조 배율은 EVT-03(2차)
    state.events.log.push({ month: state.month, id: nt.id, met, amount: nt.amount });
    stops.push({ kind: "noticeClose", id: nt.id, met, amount: nt.amount });
  }
  state.events.notices = state.events.notices.filter((x) => x.deadline > state.month);
}
