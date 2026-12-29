// 길 안내 — 가장 가까운 문이나 지도에 찍은 자리까지 걸어갈 길(FLD-11). 규칙은 바꾸지 않고 화면에만 쓴다.
// 존재 이유: 곧은 화살표는 건물에 막혀 돌아가야 할 때 도움이 안 된다. 도시 격자(800×800칸)를 한 번 훑는 일이라
//   화면을 그리는 쪽에서 하면 걸음마다 끊긴다. 그래서 같은 파일이 뒤에서 도는 일꾼(Worker)으로도 떠서 계산만 맡는다.
// 바뀌는 정보: path(꺾이는 점들), len(걸어갈 거리 m), key(어디로 가는 길인지)
import { distMap, makeLand } from './engine/core.js';

export const wayKey = (p) => `${p.id}@${p.x},${p.y}`;   // 어느 문까지의 길인지. 번호만으로는 모자라다: 저장 칸을 바꾸면 같은 번호의 문이 다른 자리에 있다
const EVERY = 500;                      // 다시 묻는 간격(ms)
export class Way {
  constructor(city) {
    this.path = null; this.len = 0; this.key = ''; this.at = 0; this.busy = false;
    try {
      this.w = new Worker(new URL('./way.js', import.meta.url), { type: 'module', name: 'way' });
      this.w.onmessage = ({ data }) => { this.busy = false; if (data.key !== this.want) return; this.key = data.key; this.path = data.path; this.len = data.len; };
      this.w.onerror = () => { this.w = null; this.path = null; };       // 일꾼을 못 쓰는 브라우저에서는 예전처럼 곧은 화살표
      const n = city.n, block = new Uint8Array(n * n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) block[y * n + x] = city.prop(x + 0.5 - city.half, y + 0.5 - city.half) ? 1 : 0;
      this.w.postMessage({ n, half: city.half, g: city.g, block });
    } catch { this.w = null; }
  }
  // 갈 곳을 알려 준다. 답은 조금 뒤에 path 로 온다
  go(key, x, y, rx, ry) {
    if (key !== this.want) { this.want = key; this.path = null; this.at = 0; }
    const now = performance.now(); if (!this.w || this.busy || now - this.at < EVERY) return;
    this.at = now; this.busy = true; this.w.postMessage({ key, x, y, rx, ry });
  }
  stop() { this.want = ''; this.path = null; }
  // 지금 자리에서 발밑 화살표가 가리킬 점: 길 위에서 조금 앞
  ahead(rx, ry) {
    const L = this.path; if (!L || L.length < 2) return null;
    let bi = 0, bt = 0, bd = 1e9;
    for (let i = 0; i + 1 < L.length; i++) { const [ax, ay] = L[i], [bx, by] = L[i + 1], ux = bx - ax, uy = by - ay, q = ux * ux + uy * uy || 1, t = Math.max(0, Math.min(1, ((rx - ax) * ux + (ry - ay) * uy) / q)), d = Math.hypot(ax + ux * t - rx, ay + uy * t - ry); if (d < bd) { bd = d; bi = i; bt = t; } }
    let left = 5, i = bi, t = bt;
    for (; i + 1 < L.length; i++, t = 0) { const [ax, ay] = L[i], [bx, by] = L[i + 1], l = Math.hypot(bx - ax, by - ay); if (l * (1 - t) >= left) { const q = t + left / l; return [ax + (bx - ax) * q, ay + (by - ay) * q]; } left -= l * (1 - t); }
    return L[L.length - 1];
  }
}

// ───────── 일꾼 쪽 ─────────
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let out, all, map = null, mapKey = '';
  // 막힌 칸이면 가장 가까운 걸을 수 있는 칸으로
  const near = (land, x, y, ok = () => true, R = 12) => { let best = null, bd = 1e9; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const d = dx * dx + dy * dy, X = Math.floor(x) + dx + 0.5, Y = Math.floor(y) + dy + 0.5; if (d < bd && !land.solid(X, Y) && ok(X, Y)) { bd = d; best = [X, Y]; } } return best; };
  self.onmessage = ({ data: m }) => {
    if (m.g) {   // 도시 땅: 길 안내는 건물 속을 지나지 않는다. 건물 안에 서 있을 때만 안쪽까지 연다
      const a = new Int32Array(m.g.length), b = new Int32Array(m.g.length);
      for (let i = 0; i < a.length; i++) { a[i] = m.g[i] !== 0 || m.block[i] ? 1 : 0; b[i] = m.g[i] === 1 || m.block[i] ? 1 : 0; }
      out = makeLand(a, m.n, -m.half, -m.half); all = makeLand(b, m.n, -m.half, -m.half); return;
    }
    const inside = !all.solid(m.rx, m.ry) && out.solid(m.rx, m.ry), land = inside ? all : out, k = m.key + inside;
    if (k !== mapKey) { const t = near(land, m.x, m.y); map = t && distMap(land, t[0], t[1], 2); mapKey = k; }
    const s = map && near(land, m.rx, m.ry, (x, y) => map.at(x, y) >= 0, 5);
    if (!s) return self.postMessage({ key: m.key, path: null, len: 0 });
    const pts = [s]; let [x, y] = s;
    for (let i = 0; i < 4000; i++) { const d = map.dir(x, y); if (!d) break; x = Math.floor(x + d[0] * 1.2) + 0.5; y = Math.floor(y + d[1] * 1.2) + 0.5; pts.push([x, y]); }
    const path = [[m.rx, m.ry]]; let i = 0;                          // 곧장 갈 수 있는 만큼 이어서 꺾이는 점만 남긴다
    while (i < pts.length - 1) { let j = i + 1; while (j + 1 < pts.length && j - i < 60 && land.clear(pts[i][0], pts[i][1], pts[j + 1][0], pts[j + 1][1], 0.7)) j++; path.push(pts[j]); i = j; }
    let len = 0; for (let q = 1; q < path.length; q++) len += Math.hypot(path[q][0] - path[q - 1][0], path[q][1] - path[q - 1][1]);
    self.postMessage({ key: m.key, path, len });
  };
}
