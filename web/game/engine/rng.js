// 난수 — 같은 (판 번호, 줄기, 열쇠)면 늘 같은 값. 재생·재도전이 같은 결과가 되게 하는 바탕이다.
// 규칙: ENG-02 (FNV-1a 32비트 → mulberry32 첫 값). 판정에는 쓰지 않는다(GEN-06).

export const STREAMS = ["table", "era", "news", "shock", "recruit", "roll", "biz", "bot", "mini"];

const enc = new TextEncoder();

// FNV-1a 32비트. 곱셈은 Math.imul 로 32비트에 가둔다(표준 정의).
export function fnv1a(str, seed = 0x811c9dc5) {
  let h = seed >>> 0;
  for (const b of enc.encode(str)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function rng(seed, stream, ...keys) {
  if (!STREAMS.includes(stream)) throw new Error(`ENG-02: 없는 난수 줄기 ${stream}`);
  let a = fnv1a([seed, stream, ...keys].join(":"));
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// 가중치 표에서 하나 고른다(값 u ∈ [0,1)). 키 순서는 표의 순서.
export function pickWeighted(weights, u) {
  const keys = Object.keys(weights);
  const total = keys.reduce((s, k) => s + weights[k], 0);
  let x = u * total;
  for (const k of keys) {
    x -= weights[k];
    if (x < 0) return k;
  }
  return keys[keys.length - 1];
}
