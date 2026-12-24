// 조각(타일) 관리. 왜: 도시 전체(수천 동)를 한꺼번에 올리면 느리므로, 카메라 가까운 조각만 바닥·건물·도로·나무를 불러오고 멀어지면 내린다.
// 바닥 그림은 거리에 따라 해상도를 바꾸고(경계에서 깜빡이지 않게 ±10% 여유), 1층 전면·옥상 디테일은 아주 가까운 조각만 그린다.
// 선택한 건물이 든 조각은 멀어져도 내리지 않는다. 바뀌는 정보: data/tiles/ 의 조각 파일(g_·h_·t_·r_·rl_). 쓰는 곳: main.js, search.js(먼 건물 불러오기).
import * as THREE from "three";
import { STRIDE } from "./terrain.js";

// 바닥(고도 + 그림): GROUND_R 안 조각. 그림 해상도는 거리로 고름 (LOD_T[k] 보다 멀면 k+1 단계, 경계에서 깜빡이지 않게 ±10% 여유).
// 건물·도로·나무·수면: DATA_R 안 조각. UNLOAD_R 밖으로 나가면 내림. 1층 전면·옥상 디테일은 FRONT_R 안 조각만 그림.
// ② 생활권·③ 연결부는 구역(조각) 목록만 늘어나고 이 코드는 그대로다.
const GROUND_R = 7500, DATA_R = 3200, UNLOAD_R = 3900, LOD_T = [700, 1500, 3000], FRONT_R = 1300, MAX_PENDING = 6;
const FIRST_G = 4500, FIRST_D = 2600;   // 첫 화면은 이 안의 조각만 기다린다 (나머지는 그린 뒤 이어서 불러옴)
// 시야 판정에 쓰는 조각 상자의 높이 범위(m, 최저고도 기준). 산·고층 건물이 잘려 '안 보임'으로 빠지지 않게 넉넉히 잡았다(근거 없음, 넉넉할수록 안전 쪽)
const VIEW_Y0 = -50, VIEW_Y1 = 600;

/** 조각 목록(index.tiles)을 읽어 관리자를 만든다. getSelected: 지금 선택한 건물 번호(없으면 null) */
// onData: 조각 하나의 건물을 불러온 뒤 부르는 알림(/sim 이 숨긴 건물·색을 다시 건다, SCN-07). 없어도 된다
// soft: 참을 돌려주면 건물을 조금씩 나눠 만든다(놀이 중에 멈칫하지 않게, SCN-11). 없으면 한 번에 — 지도 뷰어와 첫 화면은 빨리 다 뜨는 쪽이 낫다. hold: 참인 동안 나눠 만들기를 쉰다
export function createTiles({ index, camera, forest, terrain, bld, getSelected, patch, onData, soft, hold }) {
  const { terrainGroup, waterGroup, siteGroup, bridgeGroup, loadGroundTex, groundMaterial, terrainGeometry, addWater, addSites, addBridges } = terrain;
  const { B, idToB, pickables, bgroup, addBuildings, addBuildingsSoft } = bld;
  let line = Promise.resolve();                // 나눠 만들 때는 조각을 한 줄로 세운다(여럿이 한꺼번에 하면 나눈 보람이 없다)
  const make = (list) => (soft?.() ? (line = line.catch(() => {}).then(() => addBuildingsSoft(list, hold))) : addBuildings(list));

  const all = index.tiles.map((m) => ({ m, key: `${m.tx}_${m.ty}`, x0: m.rect[0], x1: m.rect[1], z0: -m.rect[3], z1: -m.rect[2],
    hb: null, gl: -1, gLoading: false, gFail: -1e9, gMesh: null, data: 0, dFail: -1e9, dataP: null, bg: null, bgL: null, water: null, roads: [], walks: [], roadsL: [], walksL: [] }));
  let pending = 0;
  const near = (T, c, ky = 1) => Math.hypot(Math.max(T.x0 - c.x, 0, c.x - T.x1), Math.max(T.z0 - c.z, 0, c.z - T.z1), c.y * ky);
  const wantLod = (d, cur) => { let L = 0; LOD_T.forEach((t, k) => { if (d > t * (cur > k ? 0.9 : 1.1)) L = k + 1; }); return Math.min(L, index.lods - 1); };

  // 바이너리 조각: 404 등이면 오류 페이지를 숫자로 읽지 않고 실패로 넘겨 재시도하게 한다
  const bin = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${r.status} ${u}`); return r.arrayBuffer(); });
  // 바닥은 한 장면에 한 조각씩만 바꾼다 — 여러 조각이 한꺼번에 오면 그림 올리기가 몰려 멈칫한다. 화면이 안 보이면 그리는 때가 오지 않으므로 60ms 까지만 기다린다
  let turns = Promise.resolve();
  const turn = () => (turns = turns.then(() => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r(); }); })));
  async function loadGround(T, lod) {
    T.gLoading = true; pending++;
    try {
      const [tex, hb] = await Promise.all([loadGroundTex(`./data/tiles/g_${T.key}_${lod}.jpg`),
        T.hb || bin(`./data/tiles/h_${T.key}.bin`).then((b) => new Float32Array(b))]);
      await turn(); T.hb = hb;
      if (!T.gMesh) {
        const mesh = new THREE.Mesh(terrainGeometry(T.m, hb, STRIDE[lod]), groundMaterial(T.m, tex));
        mesh.receiveShadow = true; T.gMesh = mesh; terrainGroup.add(mesh);
      } else {
        T.gMesh.material.map.dispose(); T.gMesh.material.map = tex;
        if (STRIDE[lod] !== STRIDE[T.gl]) { T.gMesh.geometry.dispose(); T.gMesh.geometry = terrainGeometry(T.m, hb, STRIDE[lod]); }   // 거리가 바뀌면 지형 격자도 바꿈
      }
      T.gl = lod;
    } catch (e) { console.error("바닥 조각", T.key, e); T.gFail = performance.now(); }
    finally { T.gLoading = false; pending--; }
  }
  function unloadGround(T) {
    terrainGroup.remove(T.gMesh); T.gMesh.geometry.dispose(); T.gMesh.material.map.dispose(); T.gMesh.material.dispose();
    T.gMesh = null; T.gl = -1; T.hb = null;
  }
  function loadData(T) {
    if (T.dataP) return T.dataP;
    T.data = 1; pending++;
    T.dataP = Promise.all([fetch(`./data/tiles/t_${T.key}.json`).then((r) => r.json()), forest.off ? null : bin(`./data/tiles/r_${T.key}.bin`),   // 나무를 끈 화면(/sim)은 나무 자료를 받지 않는다
        T.m.ntl && !forest.off ? bin(`./data/tiles/rl_${T.key}.bin`) : null])
      .then(async ([d, tb, tl]) => {
        if (patch) for (const b of d.buildings) patch(b);                // 현장 입력 반영(onsite.js): 그리기 전에 업장 목록을 고친다
        const a = make(d.buildings.filter((b) => !b.lk)), z = make(d.buildings.filter((b) => b.lk)); T.bg = await a; T.bgL = await z;   // 연결부(나들목 주변) 전용 건물은 따로 묶어 둔다 — 범위를 줄이면 이 묶음을 빼면 된다
        T.site = addSites(d.sites || []); T.bridge = addBridges(d.bridges || []); T.water = addWater(d.water); T.roads = d.roads; T.walks = d.walks; T.roadsL = d.roadsL; T.walksL = d.walksL;
        if (tb) forest.addTile(T.key, new Float32Array(tb));
        if (tl) forest.addTile(T.key + "L", new Float32Array(tl));
        T.data = 2;
        onData?.(T);
      })
      .catch((e) => { console.error("건물 조각", T.key, e); T.data = 0; T.dataP = null; T.dFail = performance.now(); })
      .finally(() => { pending--; });
    return T.dataP;
  }
  function unloadData(T) {
    for (const bg of [T.bg, T.bgL]) {
      for (const m of bg.group.children) { m.geometry.dispose(); const k = pickables.indexOf(m); if (k >= 0) pickables.splice(k, 1); }
      bgroup.remove(bg.group);
      for (const i of bg.idxs) { idToB.delete(B[i].b.id); B[i] = null; }
    }
    for (const m of T.water.children) m.geometry.dispose();
    for (const m of T.site.children) m.geometry.dispose();
    for (const m of T.bridge.children) m.geometry.dispose();
    bridgeGroup.remove(T.bridge); T.bridge = null;
    siteGroup.remove(T.site); T.site = null;
    waterGroup.remove(T.water); forest.removeTile(T.key); forest.removeTile(T.key + "L");
    T.bg = T.bgL = T.water = null; T.roads = []; T.walks = []; T.roadsL = []; T.walksL = []; T.data = 0; T.dataP = null;
  }
  const holdsSelected = (T) => getSelected() != null && (T.bg?.idxs.includes(getSelected()) || T.bgL?.idxs.includes(getSelected()));
  // 화면(시야) 안에 드는 조각인가. 왜: 첫 화면이 기다리던 조각의 60~75%가 카메라 뒤·옆이라 화면에 안 보였다
  // (PC 바닥 57개 중 23개·건물 24개 중 9개, 휴대폰 13개·6개 — 2026-12-07 측정). 보이는 것부터 받게 한다.
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3();
  function viewTest() {
    camera.updateMatrixWorld(); pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pv);
    return (T) => fr.intersectsBox(box.set(box.min.set(T.x0, VIEW_Y0, T.z0), box.max.set(T.x1, VIEW_Y1, T.z1)));
  }
  // 필요한 조각을 시작한다 — 화면 안 조각을 먼저, 그다음 가까운 순. 시작한 일의 수를 돌려줌.
  // onlyView: 화면 안 조각만 시작(첫 화면 기다릴 때). 내리는 기준은 거리 그대로다.
  // skip(T) 가 'all' 이면 그 조각은 건너뛰고 'data' 면 건물만 건너뛴다(/sim 의 첫 화면이 꼭 필요한 조각만 받으려고). 없으면 거리로만 고른다
  function tick(rg = GROUND_R, rd = DATA_R, onlyView = false, skip = null) {
    const c = camera.position, now = performance.now(), inView = viewTest();
    let started = 0;
    const order = all.map((T) => ({ T, d: near(T, c), v: inView(T) })).sort((a, b) => (b.v - a.v) || (a.d - b.d));
    for (const { T, d, v } of order) {
      if (onlyView && !v) continue;
      const sk = skip?.(T); if (sk === "all") continue;
      if (d < rg) {
        const want = wantLod(d, T.gl);
        if (!T.gLoading && T.gl !== want && pending < MAX_PENDING && now - T.gFail > 3000) { loadGround(T, want); started++; }
      } else if (T.gMesh && !T.gLoading && d > GROUND_R * 1.15) unloadGround(T);
      if (d < rd && sk !== "data") { if (T.data === 0 && pending < MAX_PENDING && now - T.dFail > 3000) { loadData(T); started++; } }
      else if (T.data === 2 && d > UNLOAD_R && !holdsSelected(T)) unloadData(T);
    }
    return started;
  }
  // 매 프레임: 가까운 조각만 1층 전면·옥상 디테일을 그림
  function frame() {
    const c = camera.position;
    for (const T of all) if (T.data === 2) { const vis = near(T, c, 0.7) < FRONT_R; for (const m of [...T.bg.lod, ...T.bgL.lod]) m.visible = vis; }
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function settle() { for (;;) { const n = tick(FIRST_G, FIRST_D, true); if (!n && !pending) return; await sleep(20); } }
  const tileAt = (x, n) => all.reduce((a, T) => (near(T, { x, z: -n, y: 0 }) < near(a, { x, z: -n, y: 0 }) ? T : a));
  // 건물 id 의 조각을 (멀어서 안 불러와 있어도) 불러와 B 번호를 돌려준다. 검색·주소 링크로 먼 건물에 갈 때 쓴다
  async function whenBuilding(id, x, n) { await loadData(tileAt(x, n)); return idToB.get(id) ?? null; }
  return { all, tick, frame, settle, whenBuilding, idle: () => { tick(); return pending === 0; },
    get loaded() { return { ground: all.filter((T) => T.gMesh).length, data: all.filter((T) => T.data === 2).length, lods: all.map((T) => T.gl) }; } };
}
