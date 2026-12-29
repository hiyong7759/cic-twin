// 상태 해시 — 「같은 판 번호 + 같은 행동 → 같은 상태」를 시험이 한 줄로 비교하게 한다.
// 규칙: ENG-01 · RUN-08.
import { fnv1a } from "./rng.js";

export function stable(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}";
}

export function stateHash(state) {
  const s = stable(state);
  return fnv1a(s).toString(16).padStart(8, "0") + fnv1a(s, 0x9747b28c).toString(16).padStart(8, "0");
}
