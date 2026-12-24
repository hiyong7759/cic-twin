// 지도 위의 게임 — 내가 지은 건물·공사 현장·놓기 전 미리보기·블록 칠·지도 위 표시를 그린다. 값은 엔진 상태만 읽는다.
// 왜 따로인가: 화면 흐름(app.js)과 3D 를 나눠 두면 어느 쪽을 고쳐도 다른 쪽이 안 깨진다.
// 규칙: SCN-06(블록 칠·게임 필름) · SCN-07(새 건물·공사·철거) · SCN-04(놓기 미리보기) · SCN-13(눈이 먼저 가는 자리) · MGM-06(기회 물건).
import { model, hasModel, mix } from "./models.js";
import { h, ic, COL, ORDER, mainOf, calm } from "./base.js";
import { E } from "../index.js";

// ---------- 모형 → 3D 도형(색은 꼭짓점에). 같은 카드의 건물은 도형 하나를 나눠 쓴다 ----------
function geoOf(THREE, prims, { gray = false, solid = null } = {}) {
  const P = [], N = [], C = [], col = new THREE.Color();
  const tint = (c) => col.set(solid ?? (gray ? mix(c, "#a4a9b5", 0.82) : c));
  const add = (g, c) => {
    const f = g.index ? g.toNonIndexed() : g, k = tint(c), p = f.attributes.position.array, n = f.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { P.push(p[i]); N.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) C.push(k.r, k.g, k.b);
    g.dispose();
  };
  const tri = (a, b, c, color) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); g.computeVertexNormals(); add(g, color); };
  for (const p of prims) {
    if (p.t === "box") {
      const under = p.y < 0 ? 0.8 : 0; // 바닥판은 비탈에서 뜨지 않게 땅 밑까지 내린다
      const g = new THREE.BoxGeometry(p.w, p.h + under, p.d); g.translate(p.x, p.y + (p.h - under) / 2, p.z); add(g, p.c);
      if (p.win && !solid) {
        const [rows, cols] = p.win, side = Math.max(1, Math.round((cols * p.d) / p.w)), e = 0.006;
        for (const [n, len, at, ry] of [[cols, p.w, p.d / 2, 0], [cols, p.w, p.d / 2, Math.PI], [side, p.d, p.w / 2, Math.PI / 2], [side, p.d, p.w / 2, -Math.PI / 2]])
          for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) {
            const q = new THREE.PlaneGeometry((len / n) * 0.6, (p.h / rows) * 0.5);
            q.translate(-len / 2 + (len * (k + 0.5)) / n, p.y + (p.h * (r + 0.53)) / rows, at + e); q.rotateY(ry); q.translate(p.x, 0, p.z); add(q, p.wc);
          }
      }
    } else if (p.t === "gable") {
      const z = p.ax === "z", L = (z ? p.d : p.w) / 2, D = (z ? p.w : p.d) / 2, m = p.saw ? -D : 0, u = p.y + p.h;
      const v = (a, y, d) => (z ? [p.x + d, y, p.z - a] : [p.x + a, y, p.z + d]);
      const A = v(-L, p.y, -D), B = v(L, p.y, -D), Cc = v(L, p.y, D), Dd = v(-L, p.y, D), R1 = v(-L, u, m), R2 = v(L, u, m), end = mix(p.c, "#ffffff", 0.35);
      tri(Dd, Cc, R2, p.c); tri(Dd, R2, R1, p.c); tri(B, A, R1, p.c); tri(B, R1, R2, p.c); tri(Cc, B, R2, end); tri(A, Dd, R1, end); tri(A, B, Cc, end); tri(A, Cc, Dd, end);
    } else if (p.t === "cyl") { const g = new THREE.CylinderGeometry(p.r, p.r, p.h, 14); g.translate(p.x, p.y + p.h / 2, p.z); add(g, p.c); }
    else if (p.t === "cone") { const g = new THREE.CylinderGeometry(p.h < 0 ? p.r : 0.001, p.h < 0 ? 0.001 : p.r, Math.abs(p.h), 14); g.translate(p.x, p.y + p.h / 2, p.z); add(g, p.c); }
    else { const g = new THREE.IcosahedronGeometry(p.r, 1); g.translate(p.x, p.y, p.z); add(g, p.c); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); out.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  out.computeBoundingBox();
  return out;
}
const Y1 = "#ffc21f", Y2 = "#e39a00";
const MAST = [{ t: "box", x: 0, z: 0, y: 0, w: 0.09, d: 0.09, h: 1, c: Y1 }];
const JIB = [{ t: "box", x: 0.42, z: 0, y: 0, w: 1.5, d: 0.07, h: 0.07, c: Y1 }, { t: "box", x: -0.32, z: 0, y: -0.12, w: 0.2, d: 0.16, h: 0.16, c: "#5b6478" }, { t: "box", x: 0, z: 0, y: 0.05, w: 0.14, d: 0.14, h: 0.2, c: Y2 }, { t: "box", x: 0.95, z: 0, y: -0.5, w: 0.02, d: 0.02, h: 0.5, c: "#5b6478" }, { t: "box", x: 0.95, z: 0, y: -0.62, w: 0.16, d: 0.16, h: 0.12, c: "#ff6b6b" }];
const MIN_HALF = { S: 19, M: 27, L: 38, LM: 62 }, MAX_HALF = { S: 28, M: 40, L: 60, LM: 120 }; // 모형 반 변(m) — 멀리서도 알아보게 필지보다 조금 크게(화면 상수)

export function createWorld(map, data, { fx, onChance, onTag }) {
  const { THREE } = map, blocks = data.blocks, C = (x) => new THREE.Color(x);
  const parcelMap = new Map(), blockMap = new Map(blocks.map((b) => [b.id, b])), exist = new Map();
  for (const b of blocks) { for (const p of b.parcels) parcelMap.set(p.id, p); for (const e of b.existing) exist.set(e.bid, { ...e, blockId: b.id }); }
  const root = new THREE.Group(), siteG = new THREE.Group(), ghostG = new THREE.Group(); map.scene.add(root, siteG, ghostG);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const ghostMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.86, emissive: 0x334466, emissiveIntensity: 0.4 });
  const cache = new Map();
  const geo = (id, gray, lv) => {
    const k = `${id}|${gray ? 1 : 0}|${lv}`;
    if (!cache.has(k)) {
      const prims = [...model(hasModel(id) ? id : "agency")];
      for (let i = 1; i < lv; i++) prims.push({ t: "cyl", x: 0.92 - i * 0.02, z: -0.92 + (i - 1) * 0.35, y: 0, r: 0.025, h: 1.1, c: "#aab6c9" }, { t: "box", x: 0.72, z: -0.92 + (i - 1) * 0.35, y: 0.86, w: 0.36, d: 0.03, h: 0.22, c: "#ffc83d" }); // 단계만큼 금빛 깃발
      cache.set(k, geoOf(THREE, prims, { gray }));
    }
    return cache.get(k);
  };
  const mastGeo = geoOf(THREE, MAST), jibGeo = geoOf(THREE, JIB);
  const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0));

  // ---------- 자리: 필지·블록 → 모형을 앉힐 곳(가운데·방향·크기) ----------
  const areaOf = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a / 2); };
  function spot(ring, tier) {
    let bi = 0, bl = -1; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > bl) { bl = l; bi = i; } });
    const p = ring[bi], q = ring[(bi + 1) % ring.length];
    let cx = 0, cn = 0, A = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const k = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]; A += k; cx += (ring[j][0] + ring[i][0]) * k; cn += (ring[j][1] + ring[i][1]) * k; }
    if (Math.abs(A) > 1) { cx /= 3 * A; cn /= 3 * A; } else { cx = p[0]; cn = p[1]; }
    const t = tier ?? "M", half = Math.max(MIN_HALF[t], Math.min(MAX_HALF[t], (Math.sqrt(areaOf(ring)) / 2) * 0.92));
    const g = [[0, 0], [half, 0], [-half, 0], [0, half], [0, -half]].map(([a, b]) => map.heightAt(cx + a * 0.7, cn + b * 0.7));
    return { cx, cn, half, rot: Math.atan2(q[1] - p[1], q[0] - p[0]), base: Math.max(...g) };
  }
  const spots = new Map();
  const place = (x) => { // x = {cardId, blockId, parcelId, parcelIds?}
    const card = data.cardMap.get(x.cardId), lm = card.tier === "LM", k = `${lm ? x.blockId : x.parcelId}|${card.tier}`;
    if (!spots.has(k)) spots.set(k, spot(lm ? blockMap.get(x.blockId).poly : parcelMap.get(x.parcelId).poly, card.tier));
    return { ...spots.get(k), card };
  };
  place.key = (x) => x.parcelId ?? x.blockId;
  const OFF = { 1: [[0, 0, 1]], 2: [[-0.55, 0, 0.62], [0.6, 0.1, 0.62]], 3: [[-0.55, -0.5, 0.55], [0.58, -0.45, 0.55], [0, 0.6, 0.55]] };
  function put(s, id, { gray = false, lv = 1, count = 1, material = mat } = {}) {
    const g = new THREE.Group(), gg = geo(id, gray, lv);
    for (const [ox, oz, k] of OFF[count] ?? OFF[1]) { const m = new THREE.Mesh(gg, material); m.position.set(ox, 0, oz); m.scale.setScalar(k); m.castShadow = material === mat; m.receiveShadow = true; g.add(m); }
    g.position.set(s.cx, map.Y(s.base) + 1.2, -s.cn); g.rotation.y = s.rot; g.scale.setScalar(s.half);
    g.userData.top = gg.boundingBox.max.y * s.half * (count > 1 ? 0.62 : 1);
    return g;
  }

  // ---------- 지도와 상태 맞추기 ----------
  const drawn = new Map(), hidden = new Set(), grown = new Map(); let sites = [], vacant = new Set(); // grown = 공사마다 지난번에 그린 높이(0~1)
  const bounce = (t) => 1 + Math.sin(t * Math.PI * 2.6) * (1 - t) * 0.3;
  const tween = (ms, f, done) => { map.touch(ms + 60); const t0 = performance.now(); (function g() { const t = Math.min(1, (performance.now() - t0) / ms); f(t); if (t < 1) requestAnimationFrame(g); else { done?.(); map.touch(0, true); } })(); };
  /** 철거·철수: 기울며 주저앉는다 */
  function fall(o) { const g = o.g, y = g.position.y; const p = map.screenOf(o.s.cx, o.s.cn, 4); if (p) fx.dust(p[0], p[1], 34); tween(650, (t) => { g.position.y = y - o.top * t * t; g.rotation.z = 0.12 * Math.sin(t * 9) * (1 - t); }, () => root.remove(g)); }
  /** 확정 전 계획: 넣은 자리에 옅은 모형이 남아 있어 무엇을 어디에 짓기로 했는지 지도에서 보인다(SCN-04) */
  const planMat = ghostMat.clone(); planMat.opacity = 0.62; const planG = new THREE.Group(); map.scene.add(planG); let planN = 0;
  function showPlan(list) {
    if (!list.length && !planG.children.length) return; planG.clear();
    for (const a of list) if (a.blockId) planG.add(put(place(a), a.cardId, { count: a.count ?? 1, material: planMat }));
    const g = planG.children.at(-1), add = list.length > planN; planN = list.length; map.touch();
    if (g && add && !calm()) { const y = g.position.y, s = g.scale.x; tween(520, (t) => { const d = Math.max(0, 1 - t * 2.4); g.position.y = y + d * d * s * 4; const b = t < 0.42 ? 1 : bounce((t - 0.42) / 0.58); g.scale.set(s * (2 - b), s * b, s * (2 - b)); }, () => { g.position.y = y; g.scale.setScalar(s); }); }
  }
  function sync(state, anim = false) {
    const risen = [];
    for (const [bid, o] of drawn) if (!state.buildings[bid]) { drawn.delete(bid); if (anim && !calm()) fall(o); else root.remove(o.g); }
    for (const [bid, b] of Object.entries(state.buildings)) {
      let o = drawn.get(bid);
      if (o && o.vac === !!b.vacant) continue;
      if (o) root.remove(o.g);
      const s = place(b), g = put(s, b.cardId, { gray: b.vacant, lv: b.lv ?? 1, count: b.count ?? 1 });
      root.add(g); const fresh = !o; o = { g, vac: !!b.vacant, s, top: g.userData.top }; drawn.set(bid, o);
      if (fresh) { risen.push([bid, { ...s, h: o.top }]); if (anim && !calm()) { const k0 = Math.min(0.9, grown.get(place.key(b)) ?? 0.05); tween(720, (t) => { const e = bounce(t); g.scale.set(s.half * (2 - e), s.half * (k0 + (1 - k0) * Math.min(1, t * 3.5)) * e, s.half * (2 - e)); }, () => g.scale.setScalar(s.half)); } }
    }
    for (const m of [...siteG.children]) { siteG.remove(m); if (m.isLineSegments) m.material.dispose(); }
    map.touch(anim ? 900 : 0, true);
    sites = []; const live = new Set();
    for (const p of state.projects) {
      if (p.done || p.cancelled || p.kind === "demolish") continue;
      const s = place(p), g = put(s, p.cardId, { count: p.count ?? 1 }), k = Math.max(0.06, p.elapsed / p.months), top = g.userData.top;
      const id = place.key(p), was = grown.get(id), isNew = was === undefined, k0 = was ?? 0; grown.set(id, k); live.add(id);
      g.scale.y = s.half * k; siteG.add(g); g.userData.site = s;
      const frame = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: p.stall ? "#ef476f" : "#ffb01f", transparent: true, opacity: 0.9 }));
      frame.position.copy(g.position); frame.rotation.y = s.rot; frame.scale.set(s.half * 0.96, top, s.half * 0.96); siteG.add(frame);
      const mast = new THREE.Mesh(mastGeo, mat), jib = new THREE.Mesh(jibGeo, mat), hh = Math.max(top * 1.35, s.half * 1.1);
      const dx = Math.cos(s.rot) * s.half * 0.95, dz = -Math.sin(s.rot) * s.half * 0.95;
      mast.position.set(g.position.x + dx, g.position.y, g.position.z + dz); mast.scale.set(s.half, hh, s.half);
      jib.position.set(mast.position.x, g.position.y + hh, mast.position.z); jib.scale.setScalar(s.half); jib.userData.spin = p.stall ? 0 : 1; jib.rotation.y = s.cx;
      mast.castShadow = true; siteG.add(mast, jib);
      sites.push({ p, s, top: Math.max(top, hh) });
      if (anim && !calm() && k !== k0) tween(isNew ? 620 : 420, (t) => { // 한 달치가 자라고, 새 현장은 비계가 펴지며 크레인이 내려앉는다
        const e = 1 - Math.pow(1 - t, 3); g.scale.y = s.half * (k0 + (k - k0) * e);
        if (isNew) { const b = bounce(t), d = (1 - Math.min(1, t * 1.8)) ** 2 * s.half * 5; frame.scale.y = top * Math.max(0.02, Math.min(1, t * 2)) * b; mast.position.y = g.position.y + d; mast.scale.y = hh * b; jib.position.y = g.position.y + hh * b + d; }
      });
    }
    for (const id of [...grown.keys()]) if (!live.has(id)) grown.delete(id);
    vacant = new Set(state.vacantExisting ?? []);
    for (const bid of state.removedExisting) { hidden.add(bid); const i = map.bld.idToB.get(bid); if (i != null) map.bld.hideBuilding(i); }
    return risen;
  }
  map.app.onTile = (T) => { for (const i of [...T.bg.idxs, ...T.bgL.idxs]) { const o = map.bld.B[i]; if (o && hidden.has(o.b.id)) map.bld.hideBuilding(i); } };

  // ---------- 놓기 전 미리보기: 반투명 모형이 그 자리에 떠 있다(SCN-04) ----------
  let ghost = null;
  const pulse = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.32, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffb01f", transparent: true, opacity: 0.8, depthTest: false }));
  function showGhost(a) {
    map.touch();
    if (ghost) { ghostG.remove(ghost.g); ghost = null; } ghostG.remove(pulse);
    if (!a) return null;
    const s = place(a), g = put(s, a.cardId, { count: a.count ?? 1, material: ghostMat });
    ghostG.add(g, pulse); pulse.position.set(g.position.x, g.position.y + 1.5, g.position.z);
    ghost = { g, s, top: g.userData.top, y: g.position.y, k: a };
    return ghost;
  }

  // ---------- 건물 색: 게임 필름 + 렌즈 ----------
  const FILM = { house: ["#fff1e2", "#ffa06b"], apt: ["#fff8ef", "#ff9d72"], shop: ["#fff0f8", "#ff93cf"], factory: ["#eef5ff", "#74abfa"], school: ["#fff8e2", "#ffd15c"], office: ["#f5f0ff", "#ab84f7"] };
  const film = Object.fromEntries(Object.entries(FILM).map(([k, [w, r]]) => [k, [C(w), C(r)]])), DIM = C("#e3e7ef"), GRAY = C("#9da3b0"), WHITE = C("#ffffff");
  const secC = Object.fromEntries(ORDER.map((s) => [s, C(COL[s])]));
  let lens = null, share = null; const tints = new Map();
  map.bld.paint.fn = (o, role) => {
    if (role === "detail") return null;
    if (vacant.has(o.b.id)) return GRAY;
    if (lens) {
      if (!share) return role === "roof" ? DIM : WHITE;
      o.blk ??= map.blockOfPoint(o.b.c[0], o.b.c[1])?.id ?? "";
      let two = tints.get(o.blk); // 같은 블록은 색이 같다 — 건물마다 다시 섞지 않는다
      if (!two) { const v = share.get(o.blk) ?? 0, col = secC[lens] ?? C("#3d8bfd"), k = v ? Math.min(1, 0.25 + v) : 0; tints.set(o.blk, (two = [DIM.clone().lerp(col, k), DIM.clone().lerp(col.clone().lerp(WHITE, 0.45), k)])); }
      return two[role === "roof" ? 0 : 1];
    }
    const f = film[o.kind] ?? film.house; return role === "roof" ? f[1] : f[0];
  };
  map.bld.repaintAll(); // 색 함수를 걸기 전에 불러온 조각도 게임 색으로
  /** 렌즈: 블록마다 그 부문이 얼마나 있나(기존 + 내가 지은 것), 0~1 */
  function blockShare(state, s) {
    const m = new Map(), key = s === "pop" ? "housing" : s;
    for (const b of blocks) { let v = 0; for (const e of b.existing) if (e.sector === key && !state.removedExisting.includes(e.bid)) v += e.m2; if (v) m.set(b.id, v); }
    for (const x of Object.values(state.buildings)) { const c = data.cardMap.get(x.cardId), w = (x.spec?.w ?? c.w)[key]; if (w > 0) m.set(x.blockId, (m.get(x.blockId) ?? 0) + Math.max(x.m2 ?? 0, 1500) * w); }
    const mx = Math.max(1, ...m.values()); for (const [k, v] of m) m.set(k, Math.sqrt(v / mx));
    return m;
  }
  /** 건물 색을 보는 곳에서 바깥으로 번지듯 바꾼다. 만 오천 동을 한 번에 칠하면 휴대폰에서 0.4초 멈춘다(SCN-11) → 한 장에 6ms 씩 */
  let sweepN = 0;
  function sweep() {
    const me = ++sweepN, { B, paintBuilding } = map.bld, t = map.controls.target, L = [];
    B.forEach((o, i) => { if (o) L.push([Math.hypot(o.b.c[0] - t.x, o.b.c[1] + t.z), i]); }); L.sort((a, b) => a[0] - b[0]);
    let k = 0; (function go() {
      if (me !== sweepN) return;
      const t0 = performance.now(); while (k < L.length && performance.now() - t0 < 6) for (let n = 0; n < 40 && k < L.length; n++) paintBuilding(L[k++][1]);
      map.touch(60); if (k < L.length) requestAnimationFrame(go);
    })();
  }
  function setLens(k, state) { const was = lens; lens = k && k !== "money" && k !== "agg" ? k : null; share = lens ? blockShare(state, lens) : null; tints.clear(); if (was !== lens || lens) sweep(); }

  // ---------- 블록 바닥 칠: 그때 필요한 것만(SCN-06) ----------
  const rgb = (x) => { const c = C(x); return [c.r, c.g, c.b]; };
  const HEAT = (m) => (m > 1.25 ? "#19c37d" : m > 1.02 ? "#8fdc3f" : m < 0.98 ? "#ff6b6b" : "#ffffff");
  function paint({ state, heat = null, sel = null, zones = null, hint = null }) {
    const works = new Set((state?.projects ?? []).filter((p) => !p.done && p.blockId).map((p) => p.blockId));
    map.paintBlocks((b) => {
      if (sel === b.id) return [...rgb("#ffffff"), 0.35, ...rgb("#ff7a1a"), 1];
      if (heat) { if (!heat.has(b.id)) return [0.08, 0.1, 0.2, 0.46, 0, 0, 0, 0]; const m = heat.get(b.id), c = rgb(HEAT(m)); return m > 1.02 || m < 0.98 ? [...c, 0.62, ...c, 1] : [...c, 0.38, ...rgb("#ffffff"), 1]; } // 못 짓는 땅은 어둡게, 지을 수 있는 땅은 밝게 — 어디를 누를지 색으로 바로 보인다
      if (zones?.has(b.id)) { const c = rgb(zones.get(b.id)); return [...c, 0.45, ...c, 1]; }
      if (share) { const v = share.get(b.id) ?? 0, c = rgb(COL[lens] ?? "#3d8bfd"); return v > 0 ? [...c, 0.12 + 0.45 * v, ...c, 0.5] : null; }
      if (works.has(b.id)) return [...rgb("#ffb01f"), 0.22, ...rgb("#ffb01f"), 0.6];
      if (hint?.has(b.id)) return [...rgb("#ffe27a"), 0.25, ...rgb("#ffe27a"), 0.8]; // 눈이 먼저 가는 자리(SCN-13). 글은 없다
      return null;
    });
  }

  // ---------- 지도 위 표시: 자리(지도 좌표)만 적어 두고 매 프레임 화면 자리로 옮긴다 ----------
  const layer = h(`<div class="marks"></div>`); document.getElementById("ui").prepend(layer);
  let marks = [], tags = [];
  const mark = (list, html, x, n, up, cls = "", on = null) => { const el = h(`<div class="mk ${cls}">${html}</div>`); if (on) { el.classList.add("tap"); el.onclick = (e) => { e.stopPropagation(); on(); }; } layer.append(el); list.push({ el, x, n, up }); return el; };
  const clear = (list) => { map.touch(); for (const m of list) m.el.remove(); list.length = 0; };
  function buildMarks(state, { fresh = () => false } = {}) {
    clear(marks); if (!state) return;
    for (const { p, s, top } of sites) mark(marks, `<span class="wk ${p.stall ? "stall" : ""}" style="--p:${Math.round((p.elapsed / p.months) * 100)}%">${ic(p.stall ? "warn" : "build")}<b class="num">${p.months - p.elapsed}</b></span>`, s.cx, s.cn, top + 4);
    for (const b of Object.values(state.buildings)) if (b.vacant) { const s = place(b); mark(marks, ic("crash"), s.cx, s.cn, 30, "warn"); }
    for (const id of vacant) { const e = exist.get(id), b = e && blockMap.get(e.blockId); if (b) mark(marks, ic("crash"), b.centroid[0], b.centroid[1], 30, "warn"); }
    for (const c of state.chances ?? []) { const b = blockMap.get(c.blockId); mark(marks, `<span class="chance ${c.kind} ${fresh("mini:" + c.kind) ? "fresh" : ""}" title="${c.kind === "dice" ? "주사위" : "퍼즐"}">${ic(c.kind)}</span>`, b.centroid[0], b.centroid[1], 60, "", () => onChance(c)); }
  }
  /** 카드를 집었을 때 좋은 자리 몇 곳의 입지 배율 */
  function buildTags(list) { clear(tags); for (const t of list) { const b = blockMap.get(t.blockId); const m = { cut: false }; mark(tags, t.html + `<i class="toedge">${ic("play")}</i>`, b.centroid[0], b.centroid[1], t.up ?? 24, "tag " + (t.cls ?? ""), () => onTag?.(b, m.cut)); tags.at(-1).edge = t.cls?.includes("top") ? m : null; } }
  // 추천 땅이 화면 밖이면 표시를 가장자리에 붙이고 그쪽을 가리킨다. 누르면 그리로 간다(SCN-13)
  function toEdge(m, p, [l, t, r, b]) {
    const x = Math.max(l, Math.min(r, p[0])), y = Math.max(t, Math.min(b, p[1])), cut = p[0] < 0 || p[0] > innerWidth || p[1] < t - 40 || p[1] > innerHeight - 40;
    if (cut !== m.edge.cut) { m.edge.cut = cut; m.el.classList.toggle("cut", cut); }
    if (cut) { m.el.style.setProperty("--to", `${Math.atan2(p[1] - y, p[0] - x)}rad`); p[0] = x; p[1] = y; }
  }
  let showMarks = true;
  map.app.live = () => !!ghost;                                             // 놓기 전 모형이 떠 있는 동안은 계속 그린다
  map.app.frame = (t) => {
    const small = innerWidth <= 700, flat = innerHeight <= 500, box = [small ? 100 : 210, small ? 150 : 110, innerWidth - (small ? 114 : flat ? 250 : 90), innerHeight - (flat ? 150 : small ? 250 : 250)];
    for (const m of [...marks, ...tags]) { const p = showMarks ? map.screenOf(m.x, m.n, m.up) : null; if (m.edge && p) toEdge(m, p, box); const gap = m.edge === undefined ? -40 : 30, on = p && p[0] > gap && p[0] < innerWidth - gap && p[1] > 0 && p[1] < innerHeight + 40; m.el.style.display = on ? "" : "none"; if (on) m.el.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`; }
    for (const m of siteG.children) if (m.userData.spin) m.rotation.y = m.position.x + Math.sin(t / 1900 + m.position.z) * 1.3;
    if (ghost) { ghost.g.position.y = ghost.y + 1.5 + Math.sin(t / 260) * 1.5; const k = (t % 1100) / 1100; pulse.scale.setScalar(ghost.s.half * (0.95 + k * 0.5)); pulse.material.opacity = 0.9 * (1 - k); }
  };
  const near = (id) => { const b = blockMap.get(id); return b && map.screenOf(b.centroid[0], b.centroid[1], 10); };
  const buildingScreen = (bid) => { const o = drawn.get(bid); return o && map.screenOf(o.s.cx, o.s.cn, o.top + 6); };

  // ---------- 놓을 수 있는 자리 ----------
  function empties(st, b, card) {
    if (!b || b.kind === "none") return [];
    const ctx = E.ctxOf(st);
    if (card.tier === "LM") { // 단지: 블록 통째로. 재개발만 기존 건물이 있는 블록(PRJ-03)
      const olds = b.existing.some((e) => !st.removedExisting.includes(e.bid));
      return b.kind === "landmark" && !b.parcels.some((p) => st.occ[p.id]) && olds === (card.id === "redevLM") ? [{ id: b.id }] : [];
    }
    const min = data.coef.get("parcelMin")[card.tier] ?? 0;
    return b.parcels.filter((p) => p.area >= min && E.parcelState(st, ctx, p.id) === "empty").sort((x, y) => y.road - x.road || y.area - x.area);
  }
  map.app.ambient = () => sites.length > 0 && showMarks; // 공사 중인 것이 있으면 크레인이 계속 돈다
  return { sync, has: (id) => drawn.has(id), showPlan, showGhost, setLens, blockShare, paint, buildMarks, buildTags, clearTags: () => clear(tags), empties, near, place, buildingScreen, blockMap, exist, parcelMap,
    set marksOn(v) { showMarks = v; map.touch(); }, get sites() { return sites.length; }, get planned() { return planG.children.length; }, get mine() { return drawn.size; }, get marks() { return marks.length; }, get hiddenN() { return hidden.size; }, get ghost() { return ghost?.k ?? null; }, clearAll() { for (const [, o] of drawn) root.remove(o.g); drawn.clear(); grown.clear(); siteG.clear(); sites = []; showPlan([]); showGhost(null); clear(marks); clear(tags); } };
}
