// 바닥(지형)·수면·공사 필지 면과 먼 산(원경). 왜: 항공사진 대신 지적도로 직접 칠한 바닥 그림을 조각마다 지형 메쉬에 입히고,
// 하천·유지는 반사되는 수면으로, 공사 중인 필지는 주황 빗금으로 바닥 위에 얹어 "어디가 땅·물·공사장인지" 한눈에 보이게 한다.
// 멀리(±15km)는 150m 격자의 거친 산·논밭색 지형을 안개 속에 깔아 도시 밖이 허공으로 끊기지 않게 한다.
// 바뀌는 정보: 조각 파일의 고도(h_*.bin)·바닥 그림(g_*.jpg)·수면·공사 필지, data/outer.json(원경). 쓰는 곳: tiles.js(조각 불러오기·내리기), main.js.
import * as THREE from "three";
import { rand } from "./util.js";

/** 바닥 그림 해상도 단계(0~3)별 지형 격자 간격. 먼 조각일수록 거칠게 */
export const STRIDE = [1, 2, 2, 4];
/** 거칠기가 다른 이웃 사이의 틈을 가리는 가장자리 치마 깊이(m) */
const SKIRT = 6;

/** 지형·수면·공사 필지 그룹을 장면에 올리고, 조각 하나분의 지형·수면·필지를 만드는 함수들을 돌려준다 */
export function createTerrain({ scene, renderer, index, Y, changed }) {
  const { width: W, depth: D, nx, ny } = index;
  // 미세 질감: 4m 반복 노이즈 → 가까이서 흐린 바닥 텍스처를 보완
  const detailTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const x = c.getContext("2d"), img = x.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) { const v = 118 + Math.random() * 20 + (Math.random() < 0.02 ? -25 : 0); img.data.set([v, v, v, 255], i * 4); }
    x.putImageData(img, 0, 0); x.filter = "blur(0.6px)"; x.drawImage(c, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const roadGlow = { value: 0 };   // 밤 정도(0 낮 ~ 1 밤). 모든 조각 바닥이 같이 쓴다: 밤에 아스팔트(도로)가 은은히 빛나게
  const terrainGroup = new THREE.Group();
  scene.add(terrainGroup);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texLoader = new THREE.TextureLoader();
  // 바닥 그림. 큰 그림(2053²)을 푸는 일이 그리는 순간에 몰리면 화면이 멈칫하므로, 브라우저가 뒤에서 풀게 한 뒤에 넘긴다.
  // 푼 그림은 한 장에 16MB 라 그래픽 메모리에 올린 뒤 버리고, 받은 파일(blob)만 들고 있다가 그래픽 메모리를 잃으면 그것으로 다시 푼다
  const drawnTex = new Set(), blank = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }), unpack = (blob) => createImageBitmap(blob, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const look = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t; };
  async function loadGroundTex(url) {
    if (typeof createImageBitmap !== "function") return look(await texLoader.loadAsync(url));
    const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); const blob = await r.blob(); let bmp;
    try { bmp = await unpack(blob); } catch { return look(await texLoader.loadAsync(url)); }             // 못 푸는 브라우저는 예전 방식으로
    const t = look(new THREE.Texture(bmp)); t.flipY = false; t.userData.blob = blob; t.needsUpdate = true; drawnTex.add(t);
    t.onUpdate = () => { if (t.image !== blank) { t.image.close(); t.image = blank; } }; t.addEventListener("dispose", () => { if (!t.userData.again) drawnTex.delete(t); });
    return t;
  }
  renderer.domElement.addEventListener("webglcontextrestored", () => { for (const t of drawnTex) unpack(t.userData.blob).then((bmp) => { if (!drawnTex.has(t)) return bmp.close(); t.userData.again = true; t.dispose(); t.userData.again = false; t.image = bmp; t.needsUpdate = true; changed?.(); }).catch(() => {}); });
  // 조각 한 장의 바닥 재질. 미세 질감은 조각 그림 좌표를 전체 그림 좌표로 되돌려 이웃 조각과 이어지게 한다
  function groundMaterial(m, tex) {
    const [X0, Y0, X1, Y1] = m.win, { iw, ih } = index;
    const rep = new THREE.Vector2((X1 - X0) / iw * W / 4, (Y1 - Y0) / ih * D / 4), off = new THREE.Vector2(X0 / iw * W / 4, (1 - Y1 / ih) * D / 4);
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.detailMap = { value: detailTex }; sh.uniforms.detailRep = { value: rep }; sh.uniforms.detailOff = { value: off }; sh.uniforms.roadGlow = roadGlow;
      sh.fragmentShader = "uniform sampler2D detailMap; uniform vec2 detailRep; uniform vec2 detailOff; uniform float roadGlow;\n" + sh.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\n // 아스팔트색(바닥 그림의 도로색 88,90,94 를 선형으로 바꾼 값)에 가까운 곳만 도로로 보고, 밤에 따뜻한 빛을 더한다\n float roadM = 1.0 - smoothstep(0.02, 0.07, length(diffuseColor.rgb - vec3(0.098, 0.102, 0.112)));\n diffuseColor.rgb *= 0.5 + texture2D(detailMap, vMapUv * detailRep + detailOff).r * 0.94;\n float roadG = roadM * roadGlow;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight += roadG * vec3(1.0, 0.55, 0.2) * 0.2;\n #include <opaque_fragment>");
    };
    return mat;
  }
  // 조각 지형 메쉬. 고도 파일은 경계 밖 1칸을 더 담고 있어, 그 칸까지 넣어 법선을 구한 뒤 안쪽만 남긴다 (이웃 조각과 같은 법선 → 이음새 없음)
  // stride: 격자를 몇 칸마다 쓸지 (1 = 전부, 2·4 = 먼 조각을 거칠게). 거칠기가 다른 이웃 사이의 틈은 가장자리 치마(아래로 SKIRT m)로 가린다.
  function terrainGeometry(m, hb, stride = 1) {
    const [jx0, jx1, ix0, ix1] = m.ext, [j0, j1] = m.j, [i0, i1] = m.i, w = jx1 - jx0 + 1, h = ix1 - ix0 + 1;
    const [X0, Y0, X1, Y1] = m.win, { iw, ih } = index;
    const P = (jj, ii) => [-W / 2 + (jj / (nx - 1)) * W, Y(hb[(ii - ix0) * w + (jj - jx0)]), -D / 2 + (ii / (ny - 1)) * D];
    const cw = j1 - j0 + 1, ch = i1 - i0 + 1;
    const picks = (n) => { const a = []; for (let k = 0; k < n - 1; k += stride) a.push(k); a.push(n - 1); return a; };   // 항상 끝 칸 포함
    const cj = picks(cw), ci = picks(ch), gw = cj.length, gh = ci.length;
    let pos = new Float32Array(gw * gh * 3), nor = new Float32Array(gw * gh * 3), uv = new Float32Array(gw * gh * 2);
    const idx = [];
    const fillGrid = () => {
      for (let a = 0; a < gh; a++) for (let b = 0; b < gw; b++) {
        const k = a * gw + b, jj = j0 + cj[b], ii = i0 + ci[a], px = jj / (nx - 1) * iw, py = ii / (ny - 1) * ih;
        pos.set(P(jj, ii), k * 3); uv.set([(px - X0) / (X1 - X0), 1 - (py - Y0) / (Y1 - Y0)], k * 2);
      }
      for (let a = 0; a < gh - 1; a++) for (let b = 0; b < gw - 1; b++) { const p = a * gw + b, q = p + 1, r = p + gw, t = r + 1; idx.push(p, r, q, q, r, t); }
    };
    fillGrid();
    if (stride === 1) {                          // 경계 밖 1칸까지 넣어 구한 법선을 안쪽 정점에 복사
      const fp = new Float32Array(w * h * 3), fi = [];
      for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) fp.set(P(jx0 + j, ix0 + i), (i * w + j) * 3);
      for (let i = 0; i < h - 1; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; fi.push(a, c, b, b, c, d); }
      const full = new THREE.BufferGeometry();
      full.setAttribute("position", new THREE.BufferAttribute(fp, 3)); full.setIndex(fi); full.computeVertexNormals();
      for (let a = 0; a < gh; a++) for (let b = 0; b < gw; b++) {
        const f = (i0 - ix0 + a) * w + (j0 - jx0 + b);
        nor.set(full.attributes.normal.array.subarray(f * 3, f * 3 + 3), (a * gw + b) * 3);
      }
      full.dispose();
    } else {
      const g0 = new THREE.BufferGeometry();
      g0.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g0.setIndex(idx); g0.computeVertexNormals();
      nor = g0.attributes.normal.array; g0.dispose();
    }
    // 가장자리 치마: 네 변의 정점을 복사해 SKIRT m 아래로 내리고 띠를 이음
    const edges = [Array.from({ length: gw }, (_, b) => b), Array.from({ length: gw }, (_, b) => (gh - 1) * gw + b),
      Array.from({ length: gh }, (_, a) => a * gw), Array.from({ length: gh }, (_, a) => a * gw + gw - 1)];
    const nv = gw * gh, extra = edges.reduce((s, e) => s + e.length, 0);
    const P2 = new Float32Array((nv + extra) * 3), N2 = new Float32Array((nv + extra) * 3), U2 = new Float32Array((nv + extra) * 2);
    P2.set(pos); N2.set(nor); U2.set(uv);
    let base = nv;
    for (const e of edges) {
      e.forEach((v, k) => { P2.set([pos[v * 3], pos[v * 3 + 1] - SKIRT, pos[v * 3 + 2]], (base + k) * 3); N2.set(nor.subarray(v * 3, v * 3 + 3), (base + k) * 3); U2.set(uv.subarray(v * 2, v * 2 + 2), (base + k) * 2); });
      for (let k = 0; k < e.length - 1; k++) { const a = e[k], b = e[k + 1], c = base + k, d = base + k + 1; idx.push(a, c, b, b, c, d, a, b, c, b, d, c); }   // 두 방향 모두(어느 쪽에서 봐도 보이게)
      base += e.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(P2, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N2, 3)); g.setAttribute("uv", new THREE.BufferAttribute(U2, 2)); g.setIndex(idx);
    return g;
  }
  // 수면: 반사광 + 스크롤되는 물결 노멀맵
  const waterNormal = (() => {
    const S = 128, c = document.createElement("canvas"); c.width = c.height = S;
    const x = c.getContext("2d"), img = x.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const a = (i / S) * Math.PI * 2, b = (j / S) * Math.PI * 2;
      const dx = Math.cos(a * 3 + b) * 0.35 + Math.cos(a * 7 - b * 2) * 0.15, dy = Math.cos(b * 4 + a) * 0.35 + Math.cos(b * 9 + a * 2) * 0.12;
      img.data.set([128 + dx * 127, 128 + dy * 127, 255, 255], (j * S + i) * 4);
    }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.05, 0.05); return t;
  })();
  const waterMat = new THREE.MeshPhongMaterial({ color: 0x3f6f8c, specular: 0xbfd8f0, shininess: 90, normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.88 });
  const waterGroup = new THREE.Group();
  function addWater(list) {                 // 조각 하나의 수면 (조각 경계로 이미 잘려 있음)
    const grp = new THREE.Group();
    for (const w of list) {
      const sh = new THREE.Shape(w.r[0].map(([x, n]) => new THREE.Vector2(x, n)));
      for (const hole of w.r.slice(1)) sh.holes.push(new THREE.Path(hole.map(([x, n]) => new THREE.Vector2(x, n))));
      const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2);
      const uvs = g.attributes.uv;                                        // 월드 좌표 기반 UV (물결 크기 일정)
      for (let k = 0; k < uvs.count; k++) uvs.setXY(k, g.attributes.position.getX(k), g.attributes.position.getZ(k));
      const mesh = new THREE.Mesh(g, waterMat); mesh.position.y = Y(w.h); mesh.receiveShadow = true;
      grp.add(mesh);
    }
    waterGroup.add(grp);
    return grp;
  }
  scene.add(waterGroup);

  // 공사 필지 (docs/data-plan.md W2): 공사 중 = 주황 빗금, 허가만 = 노랑 점선 테두리. 필지 바닥에 얹고(지반고+0.3m) 지형 위로 살짝 띄워 겹침을 피한다.
  const siteGroup = new THREE.Group();
  const siteTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    g.fillStyle = "rgba(255,140,0,0.16)"; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = "rgba(255,140,0,0.95)"; g.lineWidth = 9;
    for (const o of [-64, 0, 64]) { g.beginPath(); g.moveTo(o, 64); g.lineTo(o + 64, 0); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const siteFillMat = new THREE.MeshBasicMaterial({ map: siteTex, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const sitePlainMat = new THREE.MeshBasicMaterial({ color: 0xffd43b, side: THREE.DoubleSide, transparent: true, opacity: 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const siteLineCMat = new THREE.LineBasicMaterial({ color: 0xff8c00, depthWrite: false });   // 공사 중 필지 테두리 (모든 필지가 함께 씀)
  const siteLineMat = new THREE.LineDashedMaterial({ color: 0xffd43b, dashSize: 3, gapSize: 2, depthWrite: false });
  function addSites(list) {
    const grp = new THREE.Group();
    for (const z of list) {
      const pts = z.r.map(([x, n, h]) => new THREE.Vector3(x, Y(h) + 0.3, -n));
      const faces = THREE.ShapeUtils.triangulateShape(pts.map((q) => new THREE.Vector2(q.x, q.z)), []);
      const pos = new Float32Array(pts.length * 3), uv = new Float32Array(pts.length * 2);
      pts.forEach((q, k) => { pos.set([q.x, q.y, q.z], k * 3); uv.set([q.x / 6, q.z / 6], k * 2); });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(faces.flat());
      grp.add(new THREE.Mesh(g, z.s === "c" ? siteFillMat : sitePlainMat));
      const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), z.s === "c" ? siteLineCMat : siteLineMat);
      if (z.s === "p") line.computeLineDistances();
      grp.add(line);
    }
    siteGroup.add(grp);
    return grp;
  }
  scene.add(siteGroup);

  // 보도육교: 길을 가로지르는 직선 상판 + 양 끝 경사판(계단 자리) + 난간 + 기둥. 모양은 scripts/scene/bridges.py 가 만들어 조각 파일(bridges)에 둔다.
  // p = [[x, n, 높이] ×4] (계단 아래 · 상판 · 상판 · 계단 아래), c = 기둥 위치 [[x, n, 지반고]...], w = 상판 폭. 상판은 윗면이 p 의 높이.
  const bridgeGroup = new THREE.Group();
  const bridgeMat = new THREE.MeshLambertMaterial({ color: 0x5f8f6e }), railMat = new THREE.MeshLambertMaterial({ color: 0x3f6b52 }), pierMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 });
  const bEuler = new THREE.Euler();
  function addBridges(list) {
    const grp = new THREE.Group();
    const bar = (a, b, w, t, mat, side = 0, lift = 0) => {     // a→b 를 따라가는 폭 w·두께 t 의 막대. 윗면이 선 위(+lift), side = 옆으로 비킨 거리
      const d = new THREE.Vector3().subVectors(b, a), len = d.length(), hl = Math.hypot(d.x, d.z) || 1;
      const g = new THREE.BoxGeometry(len, t, w), m = new THREE.Mesh(g, mat);
      m.rotation.copy(bEuler.set(0, Math.atan2(-d.z, d.x), Math.asin(d.y / len), "YZX"));
      m.position.copy(a).add(b).multiplyScalar(0.5).add(new THREE.Vector3(-d.z / hl * side, lift - t / 2, d.x / hl * side));
      m.castShadow = m.receiveShadow = true; grp.add(m);
    };
    for (const br of list) {
      const P = br.p.map(([x, n, h]) => new THREE.Vector3(x, Y(h), -n));
      for (const [a, b] of [[P[0], P[1]], [P[1], P[2]], [P[2], P[3]]]) {
        bar(a, b, br.w, 0.3, bridgeMat);
        for (const side of [-1, 1]) bar(a, b, 0.08, 1.1, railMat, side * (br.w / 2 - 0.04), 1.1);   // 난간
      }
      for (const [x, n, h] of br.c) {                                                              // 기둥: 상판 밑에서 땅까지
        const top = P[1].y - 0.3, bot = Y(h), g = new THREE.BoxGeometry(0.7, top - bot, 0.7), m = new THREE.Mesh(g, pierMat);
        m.position.set(x, (top + bot) / 2, -n); m.castShadow = m.receiveShadow = true; grp.add(m);
      }
    }
    bridgeGroup.add(grp);
    return grp;
  }
  scene.add(bridgeGroup);
  return { roadGlow, terrainGroup, waterGroup, siteGroup, bridgeGroup, waterNormal, loadGroundTex, groundMaterial, terrainGeometry, addWater, addSites, addBridges };
}

/** 원경 지형(±15km, 150m 격자)을 장면에 올린다: 경사지·고지대는 숲색, 평지는 논밭색, 안개로 흐려진다 */
export async function addOuterTerrain({ scene, Y, minH }) {
  const O = await (await fetch("./data/outer.json")).json(), n = O.n, step = (2 * O.R) / (n - 1);
  const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), c = new THREE.Color();
  const FOREST = new THREE.Color(0x3f5a34), FIELD = new THREE.Color(0x9aa86a), TOWN = new THREE.Color(0xa9a493);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const k = i * n + j, h = O.h[k], sl = O.slope[k];
    pos.set([-O.R + j * step, Y(h), O.R - i * step], k * 3);           // 행 i: n = -R + i·step → z = -n
    const f = Math.min(1, Math.max(0, (sl - 4) / 8) + Math.max(0, (h - minH - 90) / 120));
    c.lerpColors(FIELD, FOREST, f).lerp(TOWN, rand(k * 0.37) < 0.06 && f < 0.3 ? 0.6 : 0).offsetHSL(0, 0, (rand(k) - 0.5) * 0.05);
    col.set([c.r, c.g, c.b], k * 3);
  }
  const idx = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; if (O.hole && O.hole[a] && O.hole[a + 1] && O.hole[a + n] && O.hole[a + n + 1]) continue; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const og = new THREE.BufferGeometry();
  og.setAttribute("position", new THREE.BufferAttribute(pos, 3)); og.setAttribute("color", new THREE.BufferAttribute(col, 3));
  og.setIndex(idx); og.computeVertexNormals();
  const outer = new THREE.Mesh(og, new THREE.MeshLambertMaterial({ vertexColors: true }));
  outer.receiveShadow = true;
  scene.add(outer);
  return outer;
}
