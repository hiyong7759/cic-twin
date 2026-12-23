// 시험 공통 — 생성된 계수·카드와 합성 자료(BLK-09)를 읽어 판을 연다.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { makeCoef } from "../../web/game/engine/coef.js";
import { newGame, setPlan, setDeck } from "../../web/game/engine/index.js";

const D = join(dirname(fileURLToPath(import.meta.url)), "../../web/game/data");
const J = (p) => JSON.parse(readFileSync(join(D, p), "utf8"));
export const data = {
  coefJson: J("coef.json"), design: J("coef.design.json"), cards: J("cards.json").cards,
  tasks: J("tasks.json").tasks, start: J("fixture/start.json"), blocks: J("fixture/blocks.json").blocks,
};
export const coef = makeCoef(data.coefJson, data.design);
export const task = (id) => structuredClone(data.tasks.find((t) => t.id === id));

// 정규 과제는 여건·돌발·미니게임이 판마다 다르게 끼어든다. 규칙 하나만 재는 시험은 그것을 끈 판(기본)에서, 전부 켠 판은 full 로 잰다
const calm = (t) => { if (t.id === "std") Object.assign(t.features, { era: false, shock: false, mini: [] }); return t; };
export function open({ seed = 1, taskId = "t1", coefOverride, mode = "task", unlocked = [], full = false, features = null } = {}) {
  const tk = full ? task(taskId) : calm(task(taskId));
  if (features) Object.assign(tk.features, features);
  return newGame({ seed, mode, task: tk, coef: coefOverride ?? coef, cards: data.cards, start: data.start, blocks: data.blocks, profile: { unlocked } });
}
// 계획·덱까지 확정한 축소판(t1)
export const PLAN3 = { housing: 40, shop: 30, traffic: 30 };
export function ready(opts = {}) {
  return setDeck(setPlan(open(opts), opts.plan ?? PLAN3), null);
}

// ---- 1-3 시험 도구
import { commit, advance, setPlan as sp, setDeck as sd } from "../../web/game/engine/index.js";
import { parcelState } from "../../web/game/engine/actions.js";
import { ctxOf } from "../../web/game/engine/ctx.js";
export const STD_PLAN = { housing: 12, edu: 12, care: 11, green: 11, traffic: 11, shop: 11, industry: 11, tech: 11, culture: 10 };
// 정규 과제 판 — 시험하려는 카드를 덱에 넣는다(덱 20종)
export function readyStd(extra = [], opts = {}) {
  const s0 = open({ taskId: "std", unlocked: extra, ...opts });
  const ids = [...new Set([...extra, ...s0.unlocked])].slice(0, 20);
  return sd(sp(s0, opts.plan ?? STD_PLAN), ids);
}
// 조건에 맞는 빈 필지 찾기. skip 은 이미 쓴 필지.
export function findParcel(state, { minArea = 0, road, blockKind, skip = new Set() } = {}) {
  const ctx = ctxOf(state);
  for (const b of ctx.blocks) {
    if (b.kind === "none" || (blockKind && b.kind !== blockKind)) continue;
    for (const p of b.parcels) {
      if (skip.has(p.id) || parcelState(state, ctx, p.id) !== "empty") continue;
      if (p.area < minArea || (road !== undefined && p.road !== road)) continue;
      return { blockId: b.id, parcelId: p.id, parcel: p, block: b };
    }
  }
  return null;
}
// 한 건 확정(되어야 한다)
export function build(state, cardId, where, extra = {}) {
  const r = commit(state, [{ type: "build", cardId, blockId: where.blockId, parcelId: where.parcelId, ...extra }]);
  if (!r.results[0].ok) throw new Error("확정 실패: " + r.results[0].reasons.join(", "));
  return r;
}
export const runMonths = (state, n) => {
  for (let i = 0; i < n; i++) state = advance(state, 1).state;
  return state;
};
