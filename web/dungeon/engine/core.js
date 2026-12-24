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
// 점이 닫힌 줄 안에 있는지(가두기, SKL-17)
export const inPoly = (x, y, P) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[i], [bx, by] = P[j]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) on = !on; } return on; };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 걸을 수 있는 땅: city.json(scripts/dungeon/build_city_data.py 가 그림에서 만든 1 m 격자)을 푼다
// 칸 값 0 = 바깥 바닥, 1 = 벽·가구, 2+i = i 번 건물 안
export function loadCity(json) {
  const n = json.n, half = json.half, g = new Int32Array(n * n);
  let p = 0;
  for (let i = 0; i < json.rle.length; i += 2) { g.fill(json.rle[i], p, p + json.rle[i + 1]); p += json.rle[i + 1]; }
  const land = Object.assign(makeLand(g, n, -half, -half), { half, buildings: json.buildings, spots: json.spots || [] });
  // 거리 물건(차·노점·볼라드·행인, FLD-08): 0.25 m 칸. 그림에서 러너 몸 반지름만큼 부풀려 두었으므로 몸 가운데 한 점만 보면 된다
  // 솟은 바닥(보도)의 높이도 같은 칸에 있다. 규칙은 쓰지 않고 화면이 러너와 발밑 표시를 올리는 데 쓴다
  const k = json.props?.k || 1, m = n * k, un = (r) => { const f = new Uint8Array(r ? m * m : 0); let q = 0; for (let i = 0; i < (r?.length || 0); i += 2) { if (r[i]) f.fill(r[i], q, q + r[i + 1]); q += r[i + 1]; } return f; };
  const f = un(json.props?.runs), up = un(json.props?.floor), step = json.props?.step || 0;
  land.prop = (x, y) => { const gx = Math.floor((x + half) * k), gy = Math.floor((y + half) * k); return gx >= 0 && gy >= 0 && gx < m && gy < m && f[gy * m + gx] === 1; };
  land.height = (x, y) => { const gx = Math.floor((x + half) * k), gy = Math.floor((y + half) * k); return gx >= 0 && gy >= 0 && gx < m && gy < m && up[gy * m + gx] ? up[gy * m + gx] * step : 0; };
  const open = land.openWall = land.open;   // openWall: 벽만 본다(균열 입구처럼 넓은 자리)
  land.open = (x, y, r) => { if (!open(x, y, r)) return false; for (let dy = -r; dy <= r; dy += 0.5) for (let dx = -r; dx <= r; dx += 0.5) if (dx * dx + dy * dy <= r * r && land.prop(x + dx, y + dy)) return false; return true; };
  return land;
}
// 1 m 격자 하나를 땅으로 쓴다. (x0, y0) = 격자 왼쪽 아래 모서리의 게임 좌표. 도시와 균열(도시를 잘라 변형한 땅)이 같은 함수를 쓴다
export function makeLand(g, n, x0, y0) {
  const land = { n, g, x0, y0 };
  land.at = (x, y) => {
    const gx = Math.floor(x - x0), gy = Math.floor(y - y0);
    return gx < 0 || gy < 0 || gx >= n || gy >= n ? 1 : g[gy * n + gx];
  };
  land.solid = (x, y) => land.at(x, y) === 1;
  // 두 점 사이를 벽·가구가 막는가(원거리 탄·조준, FLD-06)
  land.blocked = (ax, ay, bx, by) => {
    const d = len(bx - ax, by - ay), k = Math.ceil(d / 0.5);
    for (let i = 1; i < k; i++) { const t = i / k; if (land.solid(ax + (bx - ax) * t, ay + (by - ay) * t)) return true; }
    return false;
  };
  // 반지름 r 인 몸이 곧장 지나갈 수 있는가(양옆 모서리에 걸리지 않게)
  land.clear = (ax, ay, bx, by, r) => {
    const d = len(bx - ax, by - ay) || 1, ox = -(by - ay) / d * r, oy = (bx - ax) / d * r;
    return !land.blocked(ax, ay, bx, by) && !land.blocked(ax + ox, ay + oy, bx + ox, by + oy) && !land.blocked(ax - ox, ay - oy, bx - ox, by - oy);
  };
  // 반경 r 안이 모두 바깥 바닥인가(RFT-01)
  land.open = (x, y, r) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r && land.at(x + dx, y + dy) !== 0) return false;
    return true;
  };
  return land;
}
// 거리 지도: (x, y) 에서 걸어갈 수 있는 모든 칸까지의 길이(m). 곧게 5, 비스듬히 7 로 세어 5 로 나눈다(정수만 써서 어디서나 같은 값)
//   몹이 러너를 쫓을 때, 균열에서 보스·무리 자리를 정할 때(RFT-05), 길 안내에 같이 쓴다. pad 를 주면 벽에 붙은 칸을 그만큼(m) 멀게 쳐서 모서리를 돌아간다
export function distMap(land, x, y, pad = 0) {
  const { n, g, x0, y0 } = land, d = new Int32Array(n * n).fill(-1), Q = Array.from({ length: 64 }, () => []);
  const s = Math.floor(y - y0) * n + Math.floor(x - x0);
  d[s] = 0; Q[0].push(s);
  for (let c = 0, left = 1; left > 0; c++) {
    const q = Q[c & 63]; Q[c & 63] = [];
    left -= q.length;
    for (const i of q) {
      if (d[i] !== c) continue;
      const gx = i % n, gy = (i - gx) / n;
      const ok = (X, Y) => X >= 0 && Y >= 0 && X < n && Y < n && g[Y * n + X] !== 1;
      const put = (X, Y, w) => { const j = Y * n + X, v = c + w + (pad && !(ok(X + 1, Y) && ok(X - 1, Y) && ok(X, Y + 1) && ok(X, Y - 1) && ok(X + 1, Y + 1) && ok(X + 1, Y - 1) && ok(X - 1, Y + 1) && ok(X - 1, Y - 1)) ? pad * 5 : 0); if (d[j] < 0 || v < d[j]) { d[j] = v; Q[v & 63].push(j); left++; } };
      const E = ok(gx + 1, gy), W = ok(gx - 1, gy), N = ok(gx, gy + 1), S = ok(gx, gy - 1);
      if (E) put(gx + 1, gy, 5); if (W) put(gx - 1, gy, 5); if (N) put(gx, gy + 1, 5); if (S) put(gx, gy - 1, 5);
      if (E && N && ok(gx + 1, gy + 1)) put(gx + 1, gy + 1, 7); if (E && S && ok(gx + 1, gy - 1)) put(gx + 1, gy - 1, 7);
      if (W && N && ok(gx - 1, gy + 1)) put(gx - 1, gy + 1, 7); if (W && S && ok(gx - 1, gy - 1)) put(gx - 1, gy - 1, 7);
    }
  }
  const raw = (X, Y) => (X < 0 || Y < 0 || X >= n || Y >= n ? -1 : d[Y * n + X]);
  return {
    at: (px, py) => { const v = raw(Math.floor(px - x0), Math.floor(py - y0)); return v < 0 ? -1 : v / 5; },   // 닿지 않으면 -1
    // 그 자리에서 (x, y) 쪽으로 한 칸 가까워지는 방향
    dir: (px, py) => {
      const gx = Math.floor(px - x0), gy = Math.floor(py - y0), d0 = raw(gx, gy); if (d0 <= 0) return null;
      let best = null, bd = d0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const v = raw(gx + dx, gy + dy);
        if (v >= 0 && v < bd && (dx === 0 || dy === 0 || (raw(gx + dx, gy) >= 0 && raw(gx, gy + dy) >= 0))) { bd = v; best = [dx, dy]; }
      }
      if (!best) return null;
      const tx = gx + best[0] + 0.5 + x0 - px, ty = gy + best[1] + 0.5 + y0 - py, l = len(tx, ty) || 1;
      return [tx / l, ty / l];
    },
  };
}
