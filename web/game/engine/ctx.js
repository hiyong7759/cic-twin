// 판의 고정 자료(계수·카드·블록·시작 상태) 보관소 — 상태 JSON 을 가볍게 하려고 상태에는 번호만 두고 자료는 여기서 찾는다.
// 규칙: ENG-05(상태는 JSON 하나) · ENG-01(자료는 읽기만 한다).
import { stateHash } from "./hash.js";

const registry = new Map();

export function registerCtx({ coef, cards, start, blocks, task }) {
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const blockMap = new Map(blocks.map((b) => [b.id, b]));
  const parcelMap = new Map();
  const existMap = new Map(); // 기존 건물 id → { ...건물, blockId }
  const parcelBlock = new Map();
  for (const b of blocks) {
    for (const p of b.parcels) {
      parcelMap.set(p.id, p);
      parcelBlock.set(p.id, b.id);
    }
    for (const e of b.existing) existMap.set(e.bid, { ...e, blockId: b.id });
  }
  // 같은 자료면 같은 번호가 되게 값 전체를 해시한다(블록은 개수·면적·필지·빈자리 수 합으로 갈음).
  const id = stateHash({ coef: Object.fromEntries(Object.entries(coef.entries).map(([k, e]) => [k, e.value])), cards, task, start,
    blocks: [blocks.length, blocks.reduce((s, b) => s + b.area_ha + b.existing.length + b.parcels.reduce((n, p) => n + 1 + (p.pads?.S?.length ?? 0) + (p.pads?.M?.length ?? 0) + (p.pads?.L?.length ?? 0) + (p.pads?.W?.length ?? 0) * 7 + (p.land === "공" ? 0.5 : 0), 0), 0)] });
  registry.set(id, { id, coef, cards, cardMap, start, blocks, blockMap, parcelMap, existMap, parcelBlock, task });
  return id;
}

export function ctxOf(state) {
  const c = registry.get(state.ctx);
  if (!c) throw new Error("ENG-05: 이 상태의 고정 자료가 등록되지 않았다(newGame 을 먼저)");
  return c;
}
