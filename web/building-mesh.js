// 건물 3D 만들기와 색칠. 왜: 조각(타일)마다 건물 수백 동을 용도별 벽 레이어 + 지붕 + 1층 전면 + 옥상 디테일로 묶어 한 번에 그리고(그리기 호출을 줄임),
// 선택·업종 필터·층수 색 보기가 건물 색만 바꿔 칠하게 한다. 건물 번호(B 번호)는 불러온 순서이며 조각이 내려가면 그 칸이 null 이 된다.
// 바뀌는 정보: 조각 파일의 건물 목록(t_*.json). 쓰는 곳: tiles.js(불러오기·내리기), infopanel.js, search.js, filters.js.
import * as THREE from "three";
import { GROUP_COLOR } from "./floorguide.js";
import { rand } from "./util.js";
import { gableRoof } from "./roof.js";
import { KIND, FLOOR_COL, FRONT_H, DETAIL } from "./building-tex.js";
import { wallMaterial, roofMaterial, runsOf, addWalls, accentOf, setAccent } from "./facade.js";
import { dongLayer } from "./dong.js";
import { FXK } from "./fxkinds.js";

/** 건물 레이어 묶음을 만든다. 장면(scene)에 건물 그룹을 올리고, 건물 목록·색칠 도구를 돌려준다.
 *  widen: 건물마다 제 중심 기준으로 옆으로만 늘리는 배율(/sim 게임 필름 SCN-06, 지도 뷰어는 1)
 *  mats: 벽·지붕 재질을 만드는 함수 묶음. 안 주면 지도의 사진 같은 재질, /sim 은 밝은 미니어처 재질(game/ui/film.js) */
export function createBuildings({ scene, Y, widen = 1, mats = { wall: wallMaterial, roof: () => roofMaterial(), detail: () => roofMaterial(true) } }) {
  const real = mats.wall === wallMaterial;      // 지도의 사진 같은 모습일 때만 아파트 단지 색·동 번호를 넣는다(/sim 의 벽 재질은 그 값을 모른다)
  const layer = (role) => ({ P: [], N: [], U: [], F: role === "wall" || role === "front" ? [] : null, n: 0, ranges: [], role });
  const push = (L, g, grp) => {
    L.P.push(g.attributes.position.array.subarray(grp.start * 3, (grp.start + grp.count) * 3));
    L.N.push(g.attributes.normal.array.subarray(grp.start * 3, (grp.start + grp.count) * 3));
    L.U.push(g.attributes.uv.array.subarray(grp.start * 2, (grp.start + grp.count) * 2));   // 옆면 UV 는 미터 단위
    L.n += grp.count;
  };
  const B = [];                                // 불러온 건물 (조각이 내려가면 null). 번호 i = 불러온 순서
  const idToB = new Map();                     // 건물 id → B 번호
  const pickables = [];                        // 클릭으로 고를 수 있는 건물 메쉬 (조각마다 더하고 뺌)
  const bgroup = new THREE.Group();
  scene.add(bgroup);
  const cat = (arrs, total, c) => { const o = new Float32Array(total * c); let off = 0; for (const a of arrs) { o.set(a, off); off += a.length; } return o; };
  function buildMesh(L, material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(cat(L.P, L.n, 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(cat(L.N, L.n, 3), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(cat(L.U, L.n, 2), 2));
    if (L.F) g.setAttribute("aF", new THREE.BufferAttribute(Uint8Array.from(L.F), 4, true));   // 벽 종류·건물 난수 (facade.js)
    L.P = L.N = L.U = L.F = null;
    // 건물 색은 0~255 한 바이트씩 둔다(부동소수 4바이트 대신). 왜: 건물마다 단색이라 8비트로 충분하고, 첫 화면 색 배열이 12MB → 3MB 로 준다(2026-12-07 측정).
    L.colors = new Uint8Array(L.n * 3);
    g.setAttribute("color", new THREE.BufferAttribute(L.colors, 3, true));
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true; m.castShadow = L.role !== "detail";      // 난간·설비 상자는 작아 그림자를 만들지 않는다
    L.mesh = m; L.geo = g; m.userData.L = L; m.userData.wall = material.userData.kind;
    return m;
  }
  const wallMat = Object.fromEntries(Object.keys(KIND).map((k) => [k, mats.wall(k)]));   // 재질은 모든 조각이 공유
  const roofMat = mats.roof(), frontMat = mats.wall("front"), detailMat = mats.detail();

  // 옆으로만 늘린 사본(외곽선·난간·옥상 설비 위치를 건물 중심 기준으로)
  function widened(b) {
    const [cx, cn] = b.c, f = ([x, n, ...r]) => [cx + (x - cx) * widen, cn + (n - cn) * widen, ...r];
    return { ...b, polys: b.polys.map((rs) => rs.map((r) => r.map(f))), par: b.par && b.par.map(f), eq: b.eq && b.eq.map(f) };
  }
  // 조각 하나의 건물을 만들어 bgroup 에 더한다. 반환: { group, idxs(B 번호들), lod(가까울 때만 그리는 메쉬들) }
  // 모양 만들기가 무거워(휴대폰에서 조각 하나에 0.1초 안팎) 건물마다 쉬어 갈 수 있게 나눠 두었다. 번호 붙이기·장면에 넣기는 맨 끝에 한 번에 한다 — 도중에 다른 곳이 덜 된 건물을 보지 않게
  function addBuildings(list) { const it = buildSteps(list); let r; while (!(r = it.next()).done); return r.value; }
  /** 한 번에 ms 만큼만 만들고 화면에 차례를 넘긴다(놀이 중에 새 동네가 들어올 때, SCN-11). hold 가 참인 동안은 쉰다 */
  async function addBuildingsSoft(list, hold, ms = 5) {
    const it = buildSteps(list);
    for (;;) { while (hold?.()) await new Promise((f) => setTimeout(f, 150)); const t0 = performance.now(); let r; while (!(r = it.next()).done && performance.now() - t0 < ms); if (r.done) return r.value; await new Promise((f) => setTimeout(f, 8)); }
  }
  function* buildSteps(list) {
    const wallL = Object.fromEntries(Object.keys(KIND).map((k) => [k, layer("wall")]));
    const roofL = layer("roof"), frontL = layer("front"), detailL = layer("detail");
    const idxs = [], made = [], dong = real ? dongLayer() : null;
    for (const b0 of list) {
      const b = widen === 1 ? b0 : widened(b0);
      const seq = b.seq;                // seq: 전체 순번 (색 난수 씨앗 — 조각으로 나눠도 색이 같다)
      const k = KIND[b.kind] ? b.kind : "house";
      const ground = Y(b.base), bottom = Y(b.low) - 1.5;   // 지붕은 외곽선 안 최고 지반 + 높이, 벽은 최저 지반 아래까지
      const K = KIND[k];
      const WL = wallL[k], w0 = WL.n, r0 = roofL.n, f0 = frontL.n, d0 = detailL.n;
      const hasFront = b.h > 6 && (k === "shop" || k === "office" || ((b.biz || []).length && k !== "apt" && k !== "house"));
      const split = hasFront ? ground + FRONT_H : bottom;     // 위층 벽 시작 높이
      // 층 줄 수: 대장 층수가 높이와 맞으면(층고 2.5~7.5m) 그대로, 아니면 용도별 보통 층고로 나눈다
      const upH = ground + b.h - split || 1, want = b.floors ? b.floors - (hasFront ? 1 : 0) : 0;
      const nF = want > 0 && upH / want > 2.5 && upH / want < 7.5 ? want : Math.max(1, Math.round(upH / K.fh)), y0 = hasFront ? split : ground;
      const seed = Math.floor(rand(seq + 5) * 256), style = rand(seq + 21) < 0.5 ? 0 : 1, shopStyle = [0, 1, 3][Math.floor(rand(seq + 33) * 3)]; let sgRuns = null; const pal = real && k === "apt" ? accentOf(b) : 0;
      for (const rings of b.polys) {
        const shape = new THREE.Shape(rings[0].map(([x, n]) => new THREE.Vector2(x, n)));
        for (const hole of rings.slice(1)) shape.holes.push(new THREE.Path(hole.map(([x, n]) => new THREE.Vector2(x, n))));
        const runs = rings.flatMap((q, j) => runsOf(q, j > 0)), Lm = Math.max(...runs.map((q) => q.L)); sgRuns ??= runs;
        // 아파트: 짧은 옆벽은 창 없이, 남쪽은 거실 창, 북쪽은 작은 창. 나머지 용도는 건물마다 양식 하나
        const rowOf = k === "apt" ? (q) => (q.L < Lm * 0.45 && q.L < 18 ? 2 : q.nn < 0.25 ? 0 : 1) : () => style;
        if (hasFront) addWalls(frontL, runs, bottom, split, (y) => (y - ground) / FRONT_H, () => shopStyle, "front", seed, true);
        addWalls(WL, runs, split, ground + b.h, (y) => (y - y0) / upH * nF, rowOf, k, seed, !hasFront, real && k === "apt" ? Math.min(nF, 255) : 255, pal);
        if (dong && k === "apt" && rings === b.polys[0]) dong.add(b, runs, Lm, ground + b.h, upH / nF);
        const g = new THREE.ShapeGeometry(shape).toNonIndexed();      // 지붕 면
        g.rotateX(-Math.PI / 2); g.translate(0, ground + b.h, 0);
        push(roofL, g, { start: 0, count: g.attributes.position.count }); g.dispose();
        if (b.par && rings === b.polys[0]) {              // 난간: 외곽선 - 안쪽 외곽선, 높이 1m
          const ps = new THREE.Shape(rings[0].map(([x, n]) => new THREE.Vector2(x, n)));
          ps.holes.push(new THREE.Path(b.par.map(([x, n]) => new THREE.Vector2(x, n))));
          const pg = new THREE.ExtrudeGeometry(ps, { depth: 1.0, bevelEnabled: false });
          pg.rotateX(-Math.PI / 2); pg.translate(0, ground + b.h, 0);
          push(detailL, pg, pg.groups[0]); push(detailL, pg, pg.groups[1]); pg.dispose();
        }
        if (k === "house" && rings.length === 1) {
          const gr = gableRoof(rings[0], ground + b.h);
          if (gr) { push(roofL, gr, { start: 0, count: gr.attributes.position.count }); gr.dispose(); }
        }
        if (k === "apt" || k === "office") {         // 옥탑: 외곽선을 중심 기준 35% 로 줄인 3m 박스
          const pts = rings[0], cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cn = pts.reduce((s, p) => s + p[1], 0) / pts.length;
          const sh = new THREE.Shape(pts.map(([x, n]) => new THREE.Vector2(cx + (x - cx) * 0.35, cn + (n - cn) * 0.35)));
          const t = new THREE.ExtrudeGeometry(sh, { depth: 3.2, bevelEnabled: false });
          t.rotateX(-Math.PI / 2); t.translate(0, ground + b.h, 0);
          push(roofL, t, t.groups[0]); push(roofL, t, t.groups[1]);
          t.dispose();
        }
      }
      for (const [x, n, w, d, h, rot] of b.eq || []) {  // 옥상 설비 박스
        const eg = new THREE.BoxGeometry(w, h, d); eg.rotateY(rot); eg.translate(x, ground + b.h + h / 2, -n);
        const ng = eg.toNonIndexed(); eg.dispose(); ng.attributes.uv.array.forEach((v, q, A) => { A[q] = v + 1000; });   // +1000 = 설비 상자 표시 (facade.js roofMaterial)
        push(detailL, ng, { start: 0, count: ng.attributes.position.count }); ng.dispose();
      }
      const r = rand(seq + 1);
      const parts = [[WL, WL.ranges.push({ i: -1, start: w0, count: WL.n - w0 }) - 1], [roofL, roofL.ranges.push({ i: -1, start: r0, count: roofL.n - r0 }) - 1]];
      if (hasFront) parts.push([frontL, frontL.ranges.push({ i: -1, start: f0, count: frontL.n - f0 }) - 1]);
      if (detailL.n > d0) parts.push([detailL, detailL.ranges.push({ i: -1, start: d0, count: detailL.n - d0 }) - 1]);
      const entry = { b, kind: k, parts, groups: new Set((b.biz || []).map((z) => z.g)), fxk: new Set([...(b.fx || []).map((z) => z.k), ...(b.rt ? ["rt"] : [])]),
        sg: hasFront ? { runs: sgRuns, ground, split, top: ground + b.h, fh: upH / nF } : null,
        wall: new THREE.Color(K.wall[Math.floor(r * K.wall.length)]).offsetHSL(0, 0, (rand(seq + 7) - 0.5) * 0.08),
        roof: new THREE.Color(K.roof[Math.floor(rand(seq + 3) * K.roof.length)]).offsetHSL(0, 0, (rand(seq + 9) - 0.5) * 0.06) };
      made.push(entry); yield;
    }
    const group = new THREE.Group(), lod = [];
    for (const [k, L] of Object.entries(wallL)) if (L.n) group.add(buildMesh(L, wallMat[k]));
    if (roofL.n) group.add(buildMesh(roofL, roofMat));
    for (const [L, mat] of [[frontL, frontMat], [detailL, detailMat]]) if (L.n) { const m = buildMesh(L, mat); group.add(m); lod.push(m); }   // 1층 전면·옥상 디테일은 가까운 조각만 그림
    for (const e of made) { const i = B.push(e) - 1; idToB.set(e.b.id, i); idxs.push(i); for (const [L, k] of e.parts) L.ranges[k].i = i; }
    pickables.push(...group.children);
    const dm = dong?.mesh(); if (dm) { group.add(dm); lod.push(dm); }      // 동 번호: 누르기·색칠과 상관없어 고를 수 있는 목록에는 넣지 않는다
    bgroup.add(group);
    for (const i of idxs) paintBuilding(i);
    return { group, idxs, lod };
  }

  /** 색칠 방식: 층수 색 보기, 업종 필터, 시설 종류 필터(셋 중 필터가 우선). 바꾼 뒤 repaintAll()
   *  fn: 바깥 색 함수 (o, role) => THREE.Color | null — /sim 이 블록·렌즈 색을 넣는다(SCN-06). null 이면 아래 규칙대로 */
  const paint = { colorMode: false, filterGroup: null, filterFx: null, fn: null };
  const DIM = new THREE.Color(0xa7adb4);
  function paintBuilding(i) {
    const o = B[i];
    if (!o) return;
    for (const [L, ri] of o.parts) {
      const r = L.ranges[ri];
      const base = L.role === "roof" ? o.roof : L.role === "front" ? o.wall : L.role === "detail" ? DETAIL : o.wall;
      const c = paint.fn?.(o, L.role) ?? (paint.filterGroup ? (o.groups.has(paint.filterGroup) ? new THREE.Color(GROUP_COLOR[paint.filterGroup]) : DIM)
        : paint.filterFx ? (o.fxk.has(paint.filterFx) ? new THREE.Color(FXK[paint.filterFx][1]) : DIM)
        : paint.colorMode ? FLOOR_COL(o.b.h) : base);
      const rgb = [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
      for (let v = r.start; v < r.start + r.count; v++) L.colors.set(rgb, v * 3);
      L.geo.attributes.color.needsUpdate = true;
    }
  }
  const repaintAll = () => (real && setAccent(!(paint.filterGroup || paint.filterFx || paint.colorMode)), B.forEach((o, i) => o && paintBuilding(i)));
  // 건물을 숨긴다 — 그 건물 꼭짓점 높이를 바닥으로 접는다(/sim 철거·철수 SCN-07). 조각이 다시 불려 오면 부르는 쪽이 다시 건다
  function hideBuilding(i) {
    const o = B[i];
    if (!o || o.hidden) return;
    o.hidden = true;
    const y0 = Y(o.b.low) - 1.5; o.ys = [];
    for (const [L, ri] of o.parts) {
      const r = L.ranges[ri], pos = L.geo.attributes.position;
      for (let v = r.start; v < r.start + r.count; v++) { o.ys.push(pos.getY(v)); pos.setY(v, y0); }
      pos.needsUpdate = true;
    }
  }
  /** 숨긴 건물을 다시 세운다(취소된 재개발) */
  function showBuilding(i) {
    const o = B[i]; if (!o?.hidden) return; o.hidden = false; let k = 0;
    for (const [L, ri] of o.parts) { const r = L.ranges[ri], pos = L.geo.attributes.position; for (let v = r.start; v < r.start + r.count; v++) pos.setY(v, o.ys[k++]); pos.needsUpdate = true; }
    o.ys = null;
  }
  return { B, idToB, pickables, bgroup, addBuildings, addBuildingsSoft, paintBuilding, repaintAll, paint, hideBuilding, showBuilding };
}
