// 규칙부 바탕 도구 — seed 난수, 브라우저마다 같은 값을 내는 삼각함수, 걸을 수 있는 땅 격자.
// 존재 이유: 같은 seed·같은 입력이면 어느 기기에서든 같은 판이 나와야 한다(DGE-01, DGE-09).
// 그래서 규칙부는 Math.random·Date.now·Math.sin/cos 를 쓰지 않고 여기 것만 쓴다(덧셈·곱셈·sqrt 는 어디서나 같은 값).

// rng(seed, stream, ...keys) → 0 이상 1 미만. 같은 인자면 늘 같은 값(DGE-01 의 stream: spawn·mob·drop·survey)
export function hash(...parts) {
  let h = 0x811c9dc5 | 0;
  const s = parts.join('\u0001');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  // 섞기(murmur3 마무리)
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
export const rng = (seed, stream, ...keys) => hash(seed, stream, ...keys) / 4294967296;
export const pick = (arr, r) => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];
// 가중치 사전({이름: 비율})에서 r 로 하나 고르기
export function pickW(weights, r) {
  const ks = Object.keys(weights).sort(); let tot = 0;
  for (const k of ks) tot += weights[k];
  let a = r * tot;
  for (const k of ks) { a -= weights[k]; if (a < 0) return k; }
  return ks[ks.length - 1];
}

// 삼각함수: 범위를 줄인 뒤 다항식(덧셈·곱셈만) — 기기마다 결과가 같다
export const PI = 3.141592653589793;
export function dsin(x) {
  const TAU = 2 * PI;
  x = x - TAU * Math.floor(x / TAU);           // 0..2π
  let sign = 1;
  if (x > PI) { x -= PI; sign = -1; }           // 0..π
  if (x > PI / 2) x = PI - x;                   // 0..π/2
  const x2 = x * x;
  let t = x, s = x;
  for (let n = 1; n < 9; n++) { t *= -x2 / ((2 * n) * (2 * n + 1)); s += t; }
  return sign * s;
}
export const dcos = (x) => dsin(x + PI / 2);
export const len = (x, y) => Math.sqrt(x * x + y * y);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 걸을 수 있는 땅: city.json(scripts/dungeon/build_city_data.py 가 그림에서 만든 1 m 격자)을 푼다
// 칸 값 0 = 바깥 바닥, 1 = 벽·가구, 2+i = i 번 건물 안
export function loadCity(json) {
  const n = json.n, half = json.half, g = new Int32Array(n * n);
  let p = 0;
  for (let i = 0; i < json.rle.length; i += 2) { g.fill(json.rle[i], p, p + json.rle[i + 1]); p += json.rle[i + 1]; }
  const city = { n, half, g, buildings: json.buildings };
  city.at = (x, y) => {
    const gx = Math.floor(x + half), gy = Math.floor(y + half);
    return gx < 0 || gy < 0 || gx >= n || gy >= n ? 1 : g[gy * n + gx];
  };
  city.solid = (x, y) => city.at(x, y) === 1;
  // 두 점 사이를 벽·가구가 막는가(원거리 탄·조준, FLD-06)
  city.blocked = (x0, y0, x1, y1) => {
    const d = len(x1 - x0, y1 - y0), k = Math.ceil(d / 0.5);
    for (let i = 1; i < k; i++) { const t = i / k; if (city.solid(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return true; }
    return false;
  };
  return city;
}
