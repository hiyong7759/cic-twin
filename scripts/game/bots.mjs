// 봇 — 사람 없이 수천 판을 돌려 밸런스를 재려고 만든 가짜 플레이어. 사람과 같은 길(미리보기 → 확정)로만 행동한다.
// 규칙: BAL-11(봇 목록) · ENG-04 · ENG-02(봇 난수는 줄기 「bot」 만).
import { preview } from "../../web/game/engine/index.js";
import { rng } from "../../web/game/engine/rng.js";
import { ctxOf } from "../../web/game/engine/ctx.js";
import { taskNum } from "../../web/game/engine/judge.js";
// 봇 설정(bot.boostBelow·bot.topK·bot.maxPerMonth)은 balance.json(BAL-11 「설정 값」)에서 읽는다

const SECTOR_ORDER = ["housing", "edu", "care", "green", "traffic", "shop", "industry", "tech", "culture"];
const TRIES = 4;         // 카드당 살펴보는 필지 수(근거 없음). 많을수록 느려진다

const mainOf = (card) => Object.entries(card.w).sort((a, b) => b[1] - a[1])[0][0];

// 빈 필지 후보: 건축 가능 블록의 비어 있는 필지. 판 번호·달로 시작 위치를 돌려 매번 같은 곳만 보지 않는다.
export function freeParcels(state, data, want, u, key) {
  const blocks = data.blocks;
  const start = Math.floor(u(key, "start") * blocks.length);
  const out = [];
  for (let i = 0; i < blocks.length && out.length < want; i++) {
    const b = blocks[(start + i) % blocks.length];
    if (b.kind === "none") continue;
    for (const p of b.parcels) {
      if (state.occ[p.id] || p.bld.some((x) => !state.removedExisting.includes(x))) continue;
      out.push({ blockId: b.id, parcelId: p.id, area: p.area, road: p.road });
      if (out.length >= want) break;
    }
  }
  return out;
}

// 카드마다 후보 필지 몇 곳을 미리보기해 확정 가능한 행동 목록을 만든다
export function candidates(state, data, u, key, filter = () => true) {
  const out = [];
  const parcels = freeParcels(state, data, 60, u, key);
  for (const id of state.deck) {
    const card = data.cardMap.get(id);
    if (card.kind !== "build" || !filter(card)) continue;
    let n = 0;
    for (const p of parcels) {
      if (p.area < data.parcelMin[card.tier]) continue;
      const a = { type: "build", cardId: id, blockId: p.blockId, parcelId: p.parcelId };
      const pv = preview(state, a);
      if (pv.ok) out.push({ a, pv, card });
      if (++n >= TRIES) break;
    }
  }
  return out;
}

// 놓을 수 있는 카드가 하나라도 있는가(BAL-01 「할 일 없는 달」을 재는 눈금)
export function hasMove(state, data, u, key) {
  const parcels = freeParcels(state, data, 30, u, key);
  for (const id of state.deck) {
    const card = data.cardMap.get(id);
    if (card.kind !== "build") continue;
    for (const p of parcels) {
      if (p.area < data.parcelMin[card.tier]) continue;
      if (preview(state, { type: "build", cardId: id, blockId: p.blockId, parcelId: p.parcelId }).ok) return true;
    }
  }
  return false;
}

function evenPlan(on, focus, pts) {
  const rest = on.filter((s) => s !== focus);
  const each = Math.floor((100 - pts) / rest.length);
  const plan = Object.fromEntries(rest.map((s) => [s, each]));
  plan[focus] = pts;
  plan[rest[0]] += 100 - pts - each * rest.length;
  return plan;
}

// 한 달 행동을 정한다. pick = 후보 중 고르는 규칙. 확정 가능한 건을 한 건씩 고르며, 그때마다 상태를 다시 본다(runner 가 commit).
function monthLoop(state, data, u, month, pickFn, filterFn) {
  return pickFn(candidates(state, data, u, [month, state.projects.length], filterFn));
}

export function makeBots(data) {
  const rngOf = (state) => (...k) => rng(state.seed, "bot", ...k);

  // focus(s)·normal(s): 계획은 s 에 30(켜진 수에 맞춘 나머지 균등), 매달 s 판정 증가 ÷ 비용 최대
  function focusLike(name, s, topK) {
    return {
      name,
      plan: (state) => evenPlan(state.sectorsOn, s, 30),
      deck: () => null,
      // 확정할 행동 하나(없으면 null). runner 가 확정하고 다시 부른다.
      next(state, ix) {
        const u = rngOf(state);
        const key = [state.month, ix];
        // 판의 🥉 목표가 정한 충족 선(예: 주거 0.9)은 0.75 보다 우선한다 — 봇은 할 일을 안다
        const goalFill = Object.fromEntries((data.tasks.find((t) => t.id === state.taskId)?.goals?.bronze ?? []).filter((g) => g.t === "fill").map((g) => [g.s, taskNum(ctxOf(state).coef, g.v)]));
        const low = state.sectorsOn.filter((x) => x !== s && state.sector[x].fill < Math.max(data.balance["bot.boostBelow"], goalFill[x] ?? 0));
        let list;
        if (low.length) {
          // 나머지가 0.75 아래면 그 부문 가장 싼 카드로 보강
          list = candidates(state, data, u, key, (c) => low.includes(mainOf(c))).sort((a, b) => a.pv.cost - b.pv.cost);
          if (list.length) return list[0].a;
        }
        list = candidates(state, data, u, key, (c) => c.w[s] > 0)
          .map((c) => ({ ...c, v: (c.pv.fillDelta[s] ?? 0) / c.pv.cost }))
          .sort((a, b) => b.v - a.v);
        if (!list.length) return null;
        const k = Math.min(topK, list.length);
        return list[Math.floor(u(key, "pick") * k)].a;
      },
    };
  }

  return {
    focus: (s) => focusLike(`focus(${s})`, s, 1),
    normal: (s) => focusLike(`normal(${s})`, s, data.balance["bot.topK"]),
    greedy: {
      name: "greedy",
      plan: (state) => evenPlan(state.sectorsOn, state.sectorsOn[0], Math.round(100 / state.sectorsOn.length)),
      deck: () => null,
      next(state, ix) {
        const u = rngOf(state);
        const list = candidates(state, data, u, [state.month, ix])
          .map((c) => ({ ...c, v: c.pv.score / c.pv.cost }))
          .sort((a, b) => b.v - a.v);
        return list.length ? list[0].a : null;
      },
    },
    idle: { name: "idle", plan: (state) => evenPlan(state.sectorsOn, state.sectorsOn[0], Math.round(100 / state.sectorsOn.length)), deck: () => null, next: () => null },
    random: {
      name: "random",
      plan(state) {
        const u = rngOf(state);
        const on = state.sectorsOn;
        const cuts = on.map((_, i) => u("plan", i));
        const tot = cuts.reduce((x, y) => x + y, 0);
        const plan = Object.fromEntries(on.map((s, i) => [s, Math.max(1, Math.round((cuts[i] / tot) * 100))]));
        // 합 100 · 1~상한 에 맞춘다(상한은 켜진 수에 따른 PLN-02 값: 3부문이면 49)
        const cap = Math.max(30, Math.ceil(100 / on.length) + 15);
        for (let guard = 0; guard < 200; guard++) {
          const sum = Object.values(plan).reduce((x, y) => x + y, 0);
          if (sum === 100 && Object.values(plan).every((v) => v >= 1 && v <= cap)) break;
          const s = sum > 100 ? on.reduce((x, y) => (plan[y] > plan[x] ? y : x)) : on.reduce((x, y) => (plan[y] < plan[x] ? y : x));
          plan[s] += sum > 100 ? -1 : 1;
          const over = on.find((x) => plan[x] > cap);
          if (over) { plan[over] -= 1; plan[on.reduce((x, y) => (plan[y] < plan[x] ? y : x))] += 1; }
        }
        return plan;
      },
      deck: () => null,
      // 가능한 행동 중 무작위 하나. 한 달에 한 건까지 확정할지도 무작위
      next(state, ix) {
        const u = rngOf(state);
        if (u(state.month, ix, "go") < 0.5) return null;
        const list = candidates(state, data, u, [state.month, ix]);
        return list.length ? list[Math.floor(u(state.month, ix, "pick") * list.length)].a : null;
      },
    },
  };
}

export { SECTOR_ORDER };
