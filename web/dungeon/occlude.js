// 가리는 건물 비치기(FLD-09): 카메라와 러너 사이에 선 건물 한 채를 통째로 서서히 유리처럼 만든다.
// 왜: 러너를 따라다니는 점무늬 구멍은 걸을 때마다 벽이 어른거려 부자연스러웠다(사용자 2026-12-22 "보이고 안 보이고 하는 게 … 부자연스러운데").
// 방법: 도시 그림은 재질마다 한 덩어리라 건물만 따로 비치게 할 수 없다. 불러올 때 세모꼴을 건물별로 줄 세워 두고,
//       비칠 건물의 세모꼴만 원래 그림에서 빼서 투명한 복사본으로 그린다. 그래서 비치지 않는 동안은 드는 계산이 없다.
import * as THREE from 'three';

const FLOOR = /^(far_|ground|walk|curb|mark_|decal|void)/;       // 바닥과 먼 배경은 건물이 아니다
const ON_WALL = /^i_(acunit|dish|escape|roofac|rooftank)_/;      // 건물에 붙은 물건: 건물과 함께 비친다
const LOOSE = /^(metal|rail|lamp|hull|skel|conc|blade)/;          // 길가 기둥·난간에도 쓰는 재질: 낮은 것은 건물에 붙은 것이 아닐 수 있다
const DECK = /^(trim_c|trim_d|conc)$/, UNDER = 2.6, OVER = 20, TILE = 32;   // 고가도로·육교: 머리 위(UNDER~OVER m)에 뜬 판. 도시를 가로질러 이어지므로 TILE m 토막씩 비친다
const REACH = 3, LOW = 3;                                        // 외벽에서 REACH 칸까지는 그 건물의 간판·차양. LOW m 아래의 길가 물건은 그대로 둔다
const GLASS = 0.32, FADE_S = 0.35, KEEP = 24;                    // 다 비쳤을 때 남는 진하기, 바뀌는 시간(초), 복사본을 남겨 두는 건물 수

export class Occluder {
  constructor(view, city) {
    this.view = view; this.city = city; this.on = new Map(); this.made = new Map(); this.parts = []; this.insts = [];
    this.tiles = Math.ceil(city.n / TILE); this.first = city.buildings.length + 1; this.top = new Float32Array(this.first + this.tiles * this.tiles); this.deck = new Map(); this.owners(); this.sort();
  }
  // 칸마다 어느 건물 것인지: 건물 안 칸에서 벽, 벽 앞 몇 칸까지 번져 나간다
  owners() {
    const { g, n } = this.city, id = this.id = new Int16Array(n * n), dist = this.dist = new Uint8Array(n * n), q = [];
    for (let i = 0; i < g.length; i++) if (g[i] >= 2) { id[i] = g[i] - 1; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % n; if (dist[i] >= REACH) continue;
      for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < n - 1], [i - n, i >= n], [i + n, i < n * n - n]]) if (ok && !id[j]) { id[j] = id[i]; dist[j] = g[j] === 1 ? dist[i] : dist[i] + 1; q.push(j); }
    }
  }
  cell(x, y) { return Math.floor(y + this.city.half) * this.city.n + Math.floor(x + this.city.half); }
  owner(x, y, h) {   // 게임 좌표와 높이 → 건물 번호 + 1 (없으면 0)
    const { half, n } = this.city, gx = Math.floor(x + half), gy = Math.floor(y + half); if (gx < 0 || gy < 0 || gx >= n || gy >= n) return 0;
    const i = gy * n + gx; return this.dist[i] <= 1 || h > LOW ? this.id[i] : 0;
  }
  // 머리 위 판이 덮는 칸마다 [토막 번호, 아래 높이, 위 높이]를 적는다
  cover(ax, ay, bx, by, cx, cy, lo, hi) {
    const { half, n } = this.city, id = this.tile((ax + bx + cx) / 3, (ay + by + cy) / 3), D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (!id || Math.abs(D) < 1e-6) return;
    for (let gy = Math.floor(Math.min(ay, by, cy) + half); gy <= Math.max(ay, by, cy) + half; gy++) for (let gx = Math.floor(Math.min(ax, bx, cx) + half); gx <= Math.max(ax, bx, cx) + half; gx++) {
      if (gx < 0 || gy < 0 || gx >= n || gy >= n) continue;
      const x = gx + 0.5 - half, y = gy + 0.5 - half, u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / D, v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / D; if (u < 0 || v < 0 || u + v > 1) continue;
      const k = gy * n + gx, l = this.deck.get(k) || this.deck.set(k, []).get(k), e = l.find((q) => q[0] === id); if (e) { e[1] = Math.min(e[1], lo); e[2] = Math.max(e[2], hi); } else l.push([id, lo, hi]);
    }
  }
  tile(x, y) { const { half, n } = this.city, gx = Math.floor(x + half), gy = Math.floor(y + half); return gx < 0 || gy < 0 || gx >= n || gy >= n ? 0 : this.first + Math.floor(gy / TILE) * this.tiles + Math.floor(gx / TILE); }
  sort() {
    const B = this.top.length, v = new THREE.Vector3(), M = new THREE.Matrix4();
    this.view.cityG.updateMatrixWorld(true);
    this.view.cityG.traverse((o) => {
      if (o.isInstancedMesh) {
        if (!ON_WALL.test(o.name)) return;
        const by = new Map(); for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, M); v.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); const b = this.owner(v.x, -v.z, LOW + 1); if (b) (by.get(b) || by.set(b, []).get(b)).push(k); }
        if (by.size) this.insts.push({ o, by }); return;
      }
      if (!o.isMesh || !o.geometry.index || FLOOR.test(o.name) || FLOOR.test(o.material.name || '')) return;
      const p = o.geometry.attributes.position, ix = o.geometry.index.array, T = ix.length / 3, up = LOOSE.test(o.material.name || o.name) ? 0 : LOW + 1, w = new Float32Array(p.count * 3), of = new Int16Array(T), at = new Uint32Array(B + 1);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); w[i * 3] = v.x; w[i * 3 + 1] = v.y; w[i * 3 + 2] = v.z; }
      const mat = o.material.name || o.name, deck = DECK.test(mat), q = { o, at, w, of, ix, T, mat };
      for (let t = 0; t < T; t++) {
        const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3, y = (w[a + 1] + w[b + 1] + w[c + 1]) / 3, d = this.owner((w[a] + w[b] + w[c]) / 3, -(w[a + 2] + w[b + 2] + w[c + 2]) / 3, y + up);
        of[t] = d; if (d) { this.top[d] = Math.max(this.top[d], w[a + 1], w[b + 1], w[c + 1]); continue; }
        const lo = Math.min(w[a + 1], w[b + 1], w[c + 1]), hi = Math.max(w[a + 1], w[b + 1], w[c + 1]); if (deck && lo > UNDER && hi < OVER) this.cover(w[a], -w[a + 2], w[b], -w[b + 2], w[c], -w[c + 2], lo, hi);
      }
      this.parts.push(q);
    });
    // 주인 없는 것 가운데 머리 위 판에 얹힌 것(판·난간·표지)은 그 토막과 함께 비친다
    for (const { o, at, w, of, ix, T, mat } of this.parts) {
      for (let t = 0; t < T; t++) {
        if (!of[t]) { const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3, lo = Math.min(w[a + 1], w[b + 1], w[c + 1]), hi = Math.max(w[a + 1], w[b + 1], w[c + 1]);
          if (lo > UNDER && hi < OVER) { const x = (w[a] + w[b] + w[c]) / 3, y = -(w[a + 2] + w[b + 2] + w[c + 2]) / 3; if (DECK.test(mat) || this.deck.has(this.cell(x, y))) of[t] = this.tile(x, y); } }
        at[of[t] + 1]++;
      }
      for (let i = 0; i < B; i++) at[i + 1] += at[i];
      const to = at.slice(), out = new ix.constructor(ix.length); for (let t = 0; t < T; t++) { const k = to[of[t]]++ * 3; out[k] = ix[t * 3]; out[k + 1] = ix[t * 3 + 1]; out[k + 2] = ix[t * 3 + 2]; }
      o.geometry.dispose(); o.geometry.setIndex(new THREE.BufferAttribute(out, 1));   // 새 버퍼로 통째로 올린다. 같은 버퍼에 두면 첫 장면에서 바로 비치는 건물이 있을 때 그 부분만 올라가 그림이 어긋난다
    }
    this.parts = this.parts.map(({ o, at, w }) => ({ o, at, w, all: o.geometry.index.array.slice() }));   // all: 비치는 동안 원래 그림에서는 세모꼴이 빠지므로, 벽을 재는 곳은 이 온전한 목록을 본다
  }
  // 문 앞에 튀어나온 벽면·기둥·차양보다 앞에 문을 달려면 얼마나 내야 하는가(m): 문 자리의 여러 점에서 벽을 향해 보아 가장 앞에 있는 면
  proud(b, d) {
    let best = 0;
    for (const { all: ix, at, w } of this.parts) {
      const P = [[], [], []];
      for (let t = at[b + 1]; t < at[b + 2]; t++) {
        for (let i = 0; i < 3; i++) { const v = ix[t * 3 + i] * 3, x = w[v] - d[0], y = -w[v + 2] - d[1]; P[i] = [y * d[2] - x * d[3], w[v + 1], x * d[2] + y * d[3]]; }   // 옆으로, 높이, 벽 밖으로
        const [A, B, C] = P, D = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(D) < 1e-6 || Math.min(A[0], B[0], C[0]) > 1.4 || Math.max(A[0], B[0], C[0]) < -1.4 || Math.min(A[1], B[1], C[1]) > 2.7) continue;
        for (const u of [-1.35, -0.9, -0.45, 0, 0.45, 0.9, 1.35]) for (const h of [0.3, 1.1, 1.9, 2.7]) {
          const m = ((u - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (h - A[1])) / D, n = ((B[0] - A[0]) * (h - A[1]) - (u - A[0]) * (B[1] - A[1])) / D; if (m < 0 || n < 0 || m + n > 1) continue;
          const q = A[2] + (B[2] - A[2]) * m + (C[2] - A[2]) * n; if (q > best && q < 1.5) best = q;
        }
      }
    }
    return best + 0.05;
  }
  // (x, y, 높이 h)에서 (dx, dy) 쪽으로 rise 기울기로 뻗은 눈길이 건물 벽면에 닿기까지의 거리(m). 뒤따라가는 카메라가 벽 앞에 멈추는 데 쓴다(chase.js)
  // 1 m 칸이 아니라 실제 벽면을 재므로 비스듬한 벽을 따라 걸어도 거리가 계단처럼 튀지 않는다
  free(x, y, h, dx, dy, rise, max) {
    const ids = new Set(); for (let q = 0; q <= max + 0.5; q += 0.5) { const b = this.owner(x + dx * q, y + dy * q, LOW + 1); if (b) ids.add(b); }
    let best = max; const U = [-0.8, -0.4, 0, 0.4, 0.8];   // 옆까지 넓게 보아 기둥·모서리에 닿기 전에 미리 물러난다
    for (const b of ids) for (const { all: ix, at, w } of this.parts) {
      for (let t = at[b] * 3; t < at[b + 1] * 3; t += 3) {
        const i = ix[t] * 3, j = ix[t + 1] * 3, k = ix[t + 2] * 3;
        const ax = w[i] - x, ay = -w[i + 2] - y, bx = w[j] - x, by = -w[j + 2] - y, cx = w[k] - x, cy = -w[k + 2] - y;
        const au = ax * dy - ay * dx, bu = bx * dy - by * dx, cu = cx * dy - cy * dx; if ((au > 0.8 && bu > 0.8 && cu > 0.8) || (au < -0.8 && bu < -0.8 && cu < -0.8)) continue;
        const aq = ax * dx + ay * dy, bq = bx * dx + by * dy, cq = cx * dx + cy * dy; if ((aq < 0 && bq < 0 && cq < 0) || (aq > best && bq > best && cq > best)) continue;
        const ah = w[i + 1] - h - rise * aq, bh = w[j + 1] - h - rise * bq, ch = w[k + 1] - h - rise * cq, D = (bu - au) * (ch - ah) - (cu - au) * (bh - ah); if (Math.abs(D) < 1e-7) continue;
        for (const u of U) { const m = ((u - au) * (ch - ah) + (cu - au) * ah) / D, n = (-(bu - au) * ah - (u - au) * (bh - ah)) / D; if (m < 0 || n < 0 || m + n > 1) continue; const q = aq + (bq - aq) * m + (cq - aq) * n; if (q > 0 && q < best) best = q; }
      }
    }
    return best;
  }
  glass(m, solid) {
    const c = m.clone(); this.view.dress(c); c.transparent = true; c.depthWrite = solid; c.colorWrite = !solid; c.side = THREE.FrontSide; return c;
  }
  // 투명 복사본: 먼저 깊이만 그려 맨 앞 한 겹만 보이게 한다(안쪽 벽이 겹쳐 지저분해지지 않게)
  make(b) {
    const G = new THREE.Group(), mats = [], cut = [], add = (o, mk) => { for (const s of [true, false]) { const m = this.glass(o.material, s), x = mk(m); x.renderOrder = s ? 8 : 9; x.frustumCulled = false; x.matrixAutoUpdate = false; x.matrix.copy(o.matrixWorld); G.add(x); mats.push(m); } };
    for (const { o, at } of this.parts) {
      const s = at[b] * 3, n = at[b + 1] * 3 - s; if (!n) continue;
      const own = o.geometry.index.array.slice(s, s + n), g = new THREE.BufferGeometry(); for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]); g.setIndex(new THREE.BufferAttribute(own, 1));
      add(o, (m) => new THREE.Mesh(g, m)); cut.push({ o, s, own });
    }
    for (const { o, by } of this.insts) {
      const l = by.get(b); if (!l) continue; const ms = l.map((k) => { const M = new THREE.Matrix4(); o.getMatrixAt(k, M); return M; });
      add(o, (m) => { const im = new THREE.InstancedMesh(o.geometry, m, l.length); ms.forEach((M, i) => im.setMatrixAt(i, M)); return im; }); cut.push({ o, l, ms });
    }
    G.visible = false; this.view.scene.add(G); return { G, mats, cut };
  }
  // 원래 그림에서 빼거나 되돌린다
  swap(e, gone) {
    const Z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const c of e.cut) {
      if (c.l) { c.l.forEach((k, i) => c.o.setMatrixAt(k, gone ? Z : c.ms[i])); c.o.instanceMatrix.needsUpdate = true; continue; }
      const ix = c.o.geometry.index; if (gone) ix.array.fill(0, c.s, c.s + c.own.length); else ix.array.set(c.own, c.s); ix.addUpdateRange(c.s, c.own.length); ix.needsUpdate = true;
    }
    e.G.visible = gone;
  }
  // 카메라에서 러너까지 부채꼴 눈길에 걸리는 건물. wide 를 키우면 한번 비친 건물이 경계에서 깜빡이지 않는다
  blockers(rx, ry, cam, wide, cap) {
    const hit = new Set(), cx = cam.x, cy = -cam.z, dx = cx - rx, dy = cy - ry, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    for (const w of [-1, -0.5, 0, 0.5, 1]) for (let s = 0.5; s <= l; s += 0.5) { const t = s / l, o = w * (1.3 + 3.2 * t) * wide, h = 0.3 + (cam.y - 0.3) * t, b = this.owner(rx + dx * t + nx * o, ry + dy * t + ny * o, 0); if (b && Math.min(this.top[b], cap) > h) hit.add(b); if (h > UNDER) for (const [id, lo, hi] of this.deck.get(this.cell(rx + dx * t + nx * o, ry + dy * t + ny * o)) || []) if (h > lo - 0.4 && h < hi + 0.4 && lo < cap) hit.add(id); }
    return hit;
  }
  // skip = 러너가 들어가 있는 건물(안을 보여 주는 방식이 따로 있다)
  update(rx, ry, cam, dt, { off = false, skip = 0, cap = Infinity } = {}) {
    const now = off ? new Set() : this.blockers(rx, ry, cam, 1, cap), stay = off ? now : this.blockers(rx, ry, cam, 1.35, cap);
    if (skip) { now.delete(skip); stay.delete(skip); }
    for (const b of now) if (!this.on.has(b)) {
      let e = this.made.get(b); if (e) this.made.delete(b); else e = this.make(b); this.made.set(b, e);
      this.swap(e, true); this.on.set(b, 0);
    }
    for (const [b, k] of this.on) {
      const e = this.made.get(b), q = off || b === skip ? 0 : Math.max(0, Math.min(1, k + (stay.has(b) ? dt : -dt) / FADE_S));
      if (q <= 0 && !now.has(b)) { this.swap(e, false); this.on.delete(b); continue; }
      this.on.set(b, q); const op = 1 - (1 - GLASS) * q * q * (3 - 2 * q); for (const m of e.mats) m.opacity = op;
    }
    for (const [b, e] of this.made) { if (this.made.size <= KEEP) break; if (this.on.has(b)) continue; this.view.scene.remove(e.G); e.G.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) o.geometry.setIndex(null), o.geometry.dispose(); }); e.mats.forEach((m) => m.dispose()); this.made.delete(b); }
  }
}

// 싸움터에서 적에게 둘러싸이거나 기둥에 가렸을 때: 가려진 자리만 러너 모습이 맨 위에 비친다. 적의 몸은 반투명이라 아래 seeThrough 로는 덮인다.
// 다 그린 뒤 (1) 러너가 실제로 보이는 화소에 표시를 남기고 (2) 표시가 없는 화소에만 한 겹 칠한다 — 자기 팔이 몸 위에 비치지 않는다
export function overCrowd(root, color = 0x5fd8ff) {
  const base = { depthWrite: false, fog: false, transparent: true, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }, list = [], out = [];
  const seen = new THREE.MeshBasicMaterial({ ...base, colorWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), hid = new THREE.MeshBasicMaterial({ ...base, color, opacity: 0.8, depthFunc: THREE.GreaterDepth, stencilFunc: THREE.NotEqualStencilFunc });
  root.traverse((o) => { if (o.isMesh && o.material.name !== 'see_through') list.push(o); });
  for (const o of list) for (const [m, k] of [[seen, 30], [hid, 31]]) {
    const c = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, m) : new THREE.Mesh(o.geometry, m); if (o.isSkinnedMesh) c.bind(o.skeleton, o.bindMatrix);
    c.morphTargetInfluences = o.morphTargetInfluences; c.frustumCulled = false; c.renderOrder = k; c.visible = false; o.add(c); out.push(c);
  }
  return out;
}

// 러너 비침: 건물이 아닌 것(노점·차·육교)에 가리면 물건은 그대로 두고 러너의 하늘색 모습만 비친다
export function seeThrough(root, color = 0x5fd8ff) {
  const m = new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false }), list = []; m.name = 'see_through';
  root.traverse((o) => { if (o.isMesh) list.push(o); });
  for (const o of list) {
    const c = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, m) : new THREE.Mesh(o.geometry, m); if (o.isSkinnedMesh) c.bind(o.skeleton, o.bindMatrix);
    c.morphTargetInfluences = o.morphTargetInfluences; c.frustumCulled = false; c.renderOrder = 1; o.renderOrder = 2; o.add(c);   // 도시 → 비침 → 러너 순서로 그려 자기 몸에는 비치지 않는다
  }
}
