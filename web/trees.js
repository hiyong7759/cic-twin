// 나무(InstancedMesh). 왜: 숲·공원·단지의 나무가 "덩어리 하나에 막대 하나"인 장난감처럼 보이지 않고, 수종마다 모양이 구별되며 부피감이 있게 한다.
// 수관은 울퉁불퉁한 덩어리 여러 개 + 갈라지는 가지이고, 법선을 수관 중심 쪽으로 기울여 한 덩어리로 읽히는 둥근 음영을 주며,
// 정점 색으로 안쪽·아래는 어둡고 푸르게, 바깥·위는 밝고 따뜻하게 한다. 계절은 인스턴스 색으로, 꽃(벚·이팝·철쭉·개나리)은 봄에 수관 정점 색만
// 꽃색으로 바꿔 표현하므로 모양·삼각형 수가 그대로여서 그리기 부담이 늘지 않는다.
// 바뀌는 정보: 조각 파일의 나무 목록(tbuf), 사용자가 고른 계절. 쓰는 곳: main.js(만듦·계절), tiles.js(조각 더하기·내리기).
import * as THREE from "three";
import { LITE } from "./look.js";
import { mergeGeometries, mergeVertices } from "./vendor/jsm/utils/BufferGeometryUtils.js";

/** 나무 번호 하나에서 항상 같은 0~1 값을 얻는다(조각으로 나눠 불러와도 같은 모양이 되게) */
const hash = (x) => { const s = Math.sin(x * 12.9898) * 43758.5453; return s - Math.floor(s); };
/** 정점 위치 하나에서 같은 0~1 값을 얻는다(꽃이 핀 자리를 정점마다 고르게 흩뿌리려고) */
const vhash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** 수관 표면을 울퉁불퉁하게 만드는 위치 기반 잡음 */
const noise3 = (x, y, z, s) =>
  Math.sin(x * 3.1 + s) * Math.sin(y * 2.7 + s * 1.7) * Math.sin(z * 3.3 + s * 0.6) +
  0.5 * Math.sin(x * 7.3 + s * 2.1) * Math.sin(y * 6.1 + s) * Math.sin(z * 6.7 + s * 1.3);

/** 수관 한 덩어리: 중심 c, 반경 r(xyz m), 잡음 변위 amp, 아랫면은 약간 평평하게. detail 0 은 가벼운 판(산림용) */
function lump([cx, cy, cz], [rx, ry, rz], amp, seed, detail = 1) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute("normal"); g.deleteAttribute("uv"); g = mergeVertices(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + amp * noise3(x, y, z, seed) - (y < -0.3 ? 0.25 * (-0.3 - y) : 0);
    p.setXYZ(i, cx + x * rx * k, cy + y * ry * k, cz + z * rz * k);
  }
  return g;
}
/** 침엽수의 층 한 단: 밑 y, 반지름 r, 높이 h 의 원뿔을 가장자리만 살짝 일그러뜨린 것 */
function layerCone(y, r, h, seg = 9) {
  let g = new THREE.ConeGeometry(r, h, seg, 2, false); g.translate(0, y + h / 2, 0);
  g.deleteAttribute("normal"); g.deleteAttribute("uv"); g = mergeVertices(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.12 * Math.sin(a * 5 + y); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  return g;
}
/** 덩어리들을 하나로 합치고 볼륨을 입힌다: 법선을 중심 쪽으로 round 만큼 기울이고(둥근 음영), 정점 색으로 안쪽·아래는 어둡고 푸르게, 바깥·위는 밝고 따뜻하게 */
function crown(parts, round = 0.7) {
  const g = mergeGeometries(parts); g.computeVertexNormals(); g.computeBoundingBox();
  const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3), v = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set((p.getX(i) - c.x) / s.x, (p.getY(i) - c.y) / s.y, (p.getZ(i) - c.z) / s.z);
    const outer = Math.min(1, v.length());                       // 0 안쪽 ~ 1 바깥
    const up = (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y);   // 0 아래 ~ 1 위
    m.set(n.getX(i), n.getY(i), n.getZ(i)).lerp(v.normalize(), round).normalize(); n.setXYZ(i, m.x, m.y, m.z);
    const ao = 0.45 + 0.4 * outer * outer + 0.3 * up;            // 안쪽·아래일수록 어둡게
    const warm = up * outer;                                     // 볕 받는 쪽은 노랗게, 그늘 쪽은 푸르게
    col[i * 3] = ao * (0.86 + 0.22 * warm); col[i * 3 + 1] = ao * (0.95 + 0.08 * warm); col[i * 3 + 2] = ao * (1.08 - 0.3 * warm);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
/** 줄기와 가지: segs = [[x0,y0,z0, x1,y1,z1, 밑반지름, 끝반지름]] (m). 줄기 색은 수종마다 한 가지라 정점 색은 두지 않는다 */
function wood(segs) {
  const parts = segs.map(([x0, y0, z0, x1, y1, z1, r0, r1]) => {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(r1, r0, d.length(), 6, 1); g.translate(0, d.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z);
    g.deleteAttribute("uv"); return g;
  });
  return mergeGeometries(parts);
}
/** 줄기 둘레에 덩어리 n 개를 둥글게 늘어놓는다(넓게 퍼진 수관) */
const ring = (n, R, y, r, amp, seed, off = 0) => Array.from({ length: n }, (_, i) => {
  const a = off + (i / n) * Math.PI * 2; return lump([Math.cos(a) * R, y + Math.sin(i * 2.3) * 0.4, Math.sin(a) * R], r, amp, seed + i);
});

/** 낙엽수의 겨울 색: 잎이 진 가지의 회갈색 */
const WINTER_BARE = 0x746a5c;
/** 겨울에 잎이 지고 가지만 남는 수종과 굵은 가지 수. 왜: 12월에 잎이 가득하면 계절이 틀려 보인다(사용자 2026-12-31 "네가 제시한 거 다 처리해").
 *  회양목·철쭉·소나무·침엽수는 겨울에도 잎이 남아 빠진다 */
const BARE = { zelkova: 7, cherry: 6, ipap: 6, ginkgo: 9, oak: 6, forsythia: 9, oakF: 5 };
/** 가지만 남은 겨울 모양. 수관(box)과 같은 크기를 가지로 채운다: 줄기에서 굵은 가지 → 잔가지 → 끝가지. 가지는 세모 기둥·납작한 조각이라 잎 모양과 면 수가 비슷하다.
 *  fine 이 거짓이면(산림) 끝가지를 줄이고, 휴대폰은 다시 절반으로 줄인다 */
function bareGeo(box, limbs, seed, fine) {
  const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(0.5), P = [], C = [], UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0);
  let k = seed; const rnd = () => hash(++k * 1.37);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  /** p → q 로 가는 가지. n = 면 수(2 면 납작한 조각), t = 끝으로 갈수록 밝아지는 정도 */
  const stick = (p, q, r0, r1, n, t0, t1) => {
    d.subVectors(q, p).normalize(); a.crossVectors(d, Math.abs(d.y) > 0.95 ? SIDE : UP).normalize(); b.crossVectors(d, a);
    const at = (o, r, i) => { const w = (i / n) * Math.PI * 2; return [o.x + (a.x * Math.cos(w) + b.x * Math.sin(w)) * r, o.y + (a.y * Math.cos(w) + b.y * Math.sin(w)) * r, o.z + (a.z * Math.cos(w) + b.z * Math.sin(w)) * r]; };
    for (let i = 0; i < n; i++) {
      P.push(...at(p, r0, i), ...at(p, r0, i + 1), ...at(q, r1, i + 1)); C.push(t0, t0, t0, t0, t0, t0, t1, t1, t1);
      if (n > 2) { P.push(...at(p, r0, i), ...at(q, r1, i + 1), ...at(q, r1, i)); C.push(t0, t0, t0, t1, t1, t1, t1, t1, t1); }      // 끝가지는 뾰족한 세모 한 장
    }
  };
  const low = box.min.y, bush = low < 0.6, foot = bush ? 0 : low - h.y * 0.35;
  for (let i = 0; i < limbs; i++) {
    const w = (i + rnd() * 0.6) / limbs * Math.PI * 2, top = i === 0, ph = top ? 1.35 : 0.15 + rnd() * 0.75;                     // ph = 위로 들린 각
    const s = new THREE.Vector3(0, bush ? 0 : foot + (h.x < h.y ? (i / limbs) * h.y * 1.5 : rnd() * h.y * 0.5), 0);
    const e = new THREE.Vector3(c.x + Math.cos(w) * Math.cos(ph) * h.x * 0.62, c.y + Math.sin(ph) * h.y * 0.6, c.z + Math.sin(w) * Math.cos(ph) * h.z * 0.62);
    if (e.y < s.y + 0.3) e.y = s.y + 0.3 + rnd() * h.y * 0.4;
    const th = bush ? 0.035 : 0.05 + h.x * 0.022; stick(s, e, th * 1.7, th, 3, 0.55, 0.75);
    for (let j = 0; j < (fine ? 5 : 3); j++) {
      const p1 = s.clone().lerp(e, 0.45 + 0.55 * (j + 1) / (fine ? 5 : 3)), v = w + (rnd() - 0.5) * 2.6, u = 0.1 + rnd() * 1.1, l = 0.4 + rnd() * 0.24;
      const q1 = new THREE.Vector3(p1.x + Math.cos(v) * Math.cos(u) * h.x * l, p1.y + Math.sin(u) * h.y * l, p1.z + Math.sin(v) * Math.cos(u) * h.z * l);
      stick(p1, q1, th * 0.7, th * 0.3, 3, 0.75, 0.95);
      for (let m = 0; m < (fine ? (LITE ? 4 : 8) : LITE ? 2 : 4); m++) {
        const p2 = p1.clone().lerp(q1, 0.35 + 0.65 * rnd()), v2 = v + (rnd() - 0.5) * 2.4, u2 = 0.2 + rnd(), l2 = 0.24 + rnd() * 0.24;
        stick(p2, new THREE.Vector3(p2.x + Math.cos(v2) * Math.cos(u2) * h.x * l2, p2.y + Math.sin(u2) * h.y * l2, p2.z + Math.sin(v2) * Math.cos(u2) * h.z * l2), th * 0.36, th * 0.06, 2, 0.95, 1.15);
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals();
  return g;
}
/** 겨울의 먼 나무 재질: 잎 덩어리를 점점이 비워 가지 사이로 뒤가 비치는 것처럼 보인다. 멀어서 가지 하나가 화면 점보다 가늘 때만 쓴다 */
function hazeMat() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n if ( fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( .06711056, .00583715 ) ) ) ) > .5 ) discard;"); };
  m.customProgramCacheKey = () => "haze"; return m;
}

/**
 * 수종 정의. geo: 수관 형상(m, 지면 y 0), wood: 줄기·가지 형상,
 * col: 계절별 잎 색(hex), bloom: 계절별 [꽃색, 수관 정점 중 꽃이 된 비율], autumnSpread: 가을 개체별 색조 편차(붉은 잎은 편차가 크면 자홍색으로 번져 작게), conifer: 먼 거리 단순 모양을 원뿔로,
 * shadow: 그림자를 드리울지(가까운 공원·단지 나무만 켠다. 산림은 수가 많아 끈다)
 */
export const SPECIES = {
  zelkova: { label: "느티나무", shadow: true, trunkCol: 0x5b4a3c,
    geo: () => crown([lump([0, 7.6, 0], [4.2, 2.3, 4.2], 0.18, 1), ...ring(5, 3.1, 6.6, [2.5, 1.9, 2.5], 0.22, 10), lump([0.4, 9.0, 0.2], [2.6, 1.5, 2.6], 0.2, 3)]),
    wood: () => wood([[0, 0, 0, 0, 3.8, 0, 0.42, 0.32], [0, 3.6, 0, 2.2, 6.4, 0.6, 0.24, 0.12], [0, 3.6, 0, -1.8, 6.6, -0.8, 0.24, 0.12], [0, 3.6, 0, 0.2, 7, 2, 0.22, 0.1]]),
    col: { spring: 0x86b04e, summer: 0x4c7d36, autumn: 0xb0612a, winter: WINTER_BARE } },
  cherry: { label: "벚나무", shadow: true, trunkCol: 0x463230, autumnSpread: 0.02,
    geo: () => crown([lump([0, 5.0, 0], [3.4, 1.8, 3.4], 0.2, 4), ...ring(4, 2.3, 4.5, [2.1, 1.5, 2.1], 0.25, 20, 0.5)]),
    wood: () => wood([[0, 0, 0, 0.2, 2.2, 0, 0.3, 0.24], [0.2, 2.1, 0, 2, 4.6, 0.4, 0.17, 0.08], [0.2, 2.1, 0, -1.6, 4.4, -0.6, 0.17, 0.08], [0.2, 2.1, 0, 0, 4.8, 1.6, 0.15, 0.07]]),
    col: { spring: 0x7da04a, summer: 0x55803d, autumn: 0xb3462f, winter: WINTER_BARE }, bloom: { spring: [0xf7d3df, 0.82] } },
  ipap: { label: "이팝나무", shadow: true, trunkCol: 0x5a4a3e,
    geo: () => crown([lump([0, 5.4, 0], [2.9, 2.5, 2.9], 0.2, 9), ...ring(3, 1.7, 6.2, [1.7, 1.5, 1.7], 0.22, 30)]),
    wood: () => wood([[0, 0, 0, 0, 3.4, 0, 0.26, 0.2], [0, 3.2, 0, 1.2, 5, 0, 0.14, 0.08], [0, 3.2, 0, -1, 5.2, 0.6, 0.14, 0.08]]),
    col: { spring: 0x6f9a4e, summer: 0x5c8a46, autumn: 0x9a8f3e, winter: WINTER_BARE }, bloom: { spring: [0xf6f6ef, 0.72] } },
  ginkgo: { label: "은행나무", shadow: true, trunkCol: 0x6a5545,
    geo: () => crown([lump([0, 4.8, 0], [2.4, 2.2, 2.4], 0.2, 5), lump([0.1, 7.2, 0], [2.1, 2.2, 2.1], 0.2, 6), lump([0, 9.4, 0.1], [1.5, 1.7, 1.5], 0.2, 7), lump([0, 11.0, 0], [0.9, 1.0, 0.9], 0.2, 8, 0)], 0.6),
    wood: () => wood([[0, 0, 0, 0, 10.5, 0, 0.3, 0.1]]),
    col: { spring: 0x9cc25a, summer: 0x6b9a3c, autumn: 0xe3b62a, winter: WINTER_BARE } },
  oak: { label: "참나무류(공원·단지)", shadow: false, trunkCol: 0x56463a, autumnSpread: 0.09,
    geo: () => crown([lump([0, 8.4, 0], [3.2, 2.7, 3.2], 0.24, 70), lump([1.5, 7.6, 0.6], [2.1, 1.9, 2.1], 0.26, 71), lump([-1.3, 7.8, -0.8], [2.1, 1.9, 2.1], 0.26, 72)]),
    wood: () => wood([[0, 0, 0, 0, 6.8, 0, 0.3, 0.2]]),
    col: { spring: 0x86b04e, summer: 0x4c7a36, autumn: 0xa8642c, winter: WINTER_BARE } },
  hedge: { label: "관목(회양목)", shadow: false,
    geo: () => crown([lump([-1.2, 0.55, 0], [1.1, 0.6, 0.6], 0.15, 40), lump([0, 0.6, 0], [1.1, 0.62, 0.62], 0.15, 41), lump([1.2, 0.55, 0], [1.1, 0.6, 0.6], 0.15, 42), lump([0, 0.5, 1.6], [0.8, 0.55, 0.8], 0.25, 43)], 0.4),
    wood: null, col: { spring: 0x5f8f42, summer: 0x4f7f3a, autumn: 0x6a6a34, winter: 0x55583c } },
  azalea: { label: "철쭉", shadow: false, autumnSpread: 0.02,
    geo: () => crown([lump([0, 0.6, 0], [1.0, 0.65, 1.0], 0.25, 50), lump([1.3, 0.5, 0.3], [0.8, 0.55, 0.8], 0.25, 51), lump([-1.2, 0.5, -0.2], [0.85, 0.55, 0.85], 0.25, 52)], 0.5),
    wood: null, col: { spring: 0x4a7436, summer: 0x4a7436, autumn: 0x8a3a2a, winter: 0x5a4638 }, bloom: { spring: [0xd8327a, 0.75] } },
  forsythia: { label: "개나리", shadow: false,
    geo: () => crown([lump([0, 0.9, 0], [1.4, 0.9, 1.2], 0.3, 60), lump([1.4, 0.6, 0.2], [1.0, 0.6, 0.9], 0.3, 61), lump([-1.3, 0.65, -0.1], [1.0, 0.65, 0.9], 0.3, 62)], 0.5),
    wood: null, col: { spring: 0x5a8a40, summer: 0x5a8a40, autumn: 0x7a7a34, winter: WINTER_BARE }, bloom: { spring: [0xf3c71c, 0.85] } },
  // 산림: 수가 6만 그루 넘어 덩어리 3개 이하의 가벼운 판(detail 0)
  oakF: { label: "산림 활엽수", shadow: false, trunkCol: 0x56463a, autumnSpread: 0.1,
    geo: () => crown([lump([0, 8.2, 0], [3.0, 2.6, 3.0], 0.22, 70, 0), lump([1.4, 7.4, 0.6], [2.0, 1.8, 2.0], 0.25, 71, 0), lump([-1.2, 7.6, -0.8], [2.0, 1.8, 2.0], 0.25, 72, 0)]),
    wood: () => wood([[0, 0, 0, 0, 6.5, 0, 0.3, 0.2]]),
    col: { spring: 0x86b04e, summer: 0x4c7a36, autumn: 0xa8642c, winter: WINTER_BARE } },
  pineF: { label: "산림 소나무", shadow: false, trunkCol: 0x7a4b33,
    geo: () => crown([lump([0.5, 8.4, 0], [2.4, 1.1, 2.2], 0.3, 73, 0), lump([-0.6, 9.6, 0.4], [1.8, 0.9, 1.6], 0.3, 74, 0), lump([0.2, 10.6, -0.3], [1.1, 0.7, 1.0], 0.3, 75, 0)], 0.45),
    wood: () => wood([[0, 0, 0, 0.3, 9.5, 0, 0.26, 0.14]]),
    col: { spring: 0x4a6b3a, summer: 0x3f5f33, autumn: 0x3f5f33, winter: 0x36502d } },
  coniferF: { label: "산림 침엽수", shadow: false, trunkCol: 0x5a4030, conifer: true,
    geo: () => crown([layerCone(1.5, 2.2, 5, 6), layerCone(5.0, 1.6, 4.5, 6), layerCone(8.3, 1.0, 4.5, 6)], 0.3),
    wood: () => wood([[0, 0, 0, 0, 2.5, 0, 0.28, 0.24]]),
    col: { spring: 0x6f9a4a, summer: 0x4b6a38, autumn: 0x4b6a38, winter: 0x3f5a30 } },
};

/**
 * 나무 종류와 번호 → 수종. 종류는 0 숲 속 나무, 1 숲 밖의 큰 나무(공원·단지·가로수·마당), 2 숲 밖의 작은 나무·관목.
 * 종류와 위치는 사진에서 찾은 실제 나무로 정한다(scripts/detect_trees.py, paint_ground.py). 숲 밖 소나무는 두지 않는다(산림에만).
 */
function speciesOf(kind, r) {
  if (kind === 0) return r < 0.45 ? "oakF" : r < 0.75 ? "pineF" : "coniferF";
  if (kind === 2) return r < 0.5 ? "hedge" : r < 0.82 ? "azalea" : "forsythia";
  return r < 0.28 ? "zelkova" : r < 0.52 ? "cherry" : r < 0.68 ? "ipap" : r < 0.8 ? "ginkgo" : "oak";
}

/** 가까운 곳 형상의 크기를 재서 만든 먼 곳용 단순 모양(덩어리 하나, 정점 색은 아래 어둡게 위 밝게). 뒤쪽 숫자는 먼 정도에 따라 면을 줄인 것 */
function lodGeo(hi, conifer, far) {
  hi.computeBoundingBox();
  const b = hi.boundingBox, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  let g;
  if (conifer) g = new THREE.ConeGeometry(s.x / 2, s.y, far ? 4 : 6, 1, false);
  else { g = far ? new THREE.OctahedronGeometry(1) : new THREE.IcosahedronGeometry(1, 0); g.scale(s.x / 2, s.y / 2, s.z / 2); }
  g.translate(c.x, c.y, c.z);
  g.deleteAttribute("normal"); g.deleteAttribute("uv"); g = mergeVertices(g); g.computeVertexNormals();
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const t = (p.getY(i) - b.min.y) / (s.y || 1), v = 0.55 + 0.55 * t; col.set([v, v, v], i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
/** 꽃 피는 철의 수관: 형상은 그대로 두고, 정점 일부(볕 드는 바깥쪽에 더 많이)를 꽃색으로, 나머지를 잎색으로 칠한 복사본 */
function bloomGeo(g, leafHex, [flowerHex, ratio]) {
  const b = g.clone(), p = b.attributes.position, col = b.attributes.color.array.slice(), L = new THREE.Color(leafHex), F = new THREE.Color(flowerHex);
  for (let i = 0; i < p.count; i++) {
    const ao = col[i * 3 + 1];                                   // 수관 만들 때 넣은 명암
    const on = vhash(p.getX(i), p.getY(i), p.getZ(i)) < ratio * (0.55 + 0.6 * Math.min(1, ao));
    const C = on ? F : L, k = on ? 0.75 + 0.35 * ao : ao;
    col[i * 3] = C.r * k; col[i * 3 + 1] = C.g * k; col[i * 3 + 2] = C.b * k;
  }
  b.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return b;
}

/**
 * 조각(타일)마다 addTile 로 더하고 removeTile 로 내린다. 모양(수종·크기·회전)은 나무 전체번호 t 로 정해서 조각으로 나눠도 같다.
 * tbuf 한 그루 = [x, 고도, z, 종류 + 수관 반지름(m)/10, 전체번호] (scripts/tiles.py, paint_ground.py)
 */
export function makeForest(scene, Y) {
  // 구역(CH m) 단위 LOD: 가까운 구역은 정교한 모델 + 줄기 + 그림자, 중간은 덩어리 하나(20면), 먼 구역은 8면 덩어리
  const CH = 600, NEAR = 700, MID = 1800;      // 구역 한 변·가까움·중간 거리(m): 근거 없음(성능 보며 정한 값)
  const group = new THREE.Group();
  scene.add(group);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p3 = new THREE.Vector3();
  const kits = {};                                    // 수종별 공유 형상·재질 (조각마다 새로 만들지 않음)
  const kitOf = (k) => kits[k] || (kits[k] = (() => {
    const S = SPECIES[k], hiGeo = S.geo();
    hiGeo.computeBoundingBox(); const sz = hiGeo.boundingBox.getSize(new THREE.Vector3());
    return { hiGeo, rad: (sz.x + sz.z) / 4, woodGeo: S.wood && S.wood(), loGeo: lodGeo(hiGeo, S.conifer, false), farGeo: lodGeo(hiGeo, S.conifer, true), bloom: {}, bare: null,
      mat: new THREE.MeshLambertMaterial({ vertexColors: true }), tmat: new THREE.MeshLambertMaterial({ color: S.trunkCol || 0x5e4a3a }) };
  })());
  const haze = hazeMat();
  const KMIN = 0.55, KMAX = 1.7;                      // 사진의 수관 반지름에 맞춰 늘이고 줄이는 가로 배율 범위. 근거 없음: 모양이 깨지지 않는 선에서 정함 (2026-11-25)
  const tiles = new Map();                            // 조각 id → { meshes: [{ mesh, ids, k, lod }], keys: [구역 키], n }
  const chunks = new Map();                           // 구역 키 → { c: Vector3, hi: [], lo: [], far: [] }
  let season = null, total = 0;

  function addTile(id, tbuf) {
    if (tiles.has(id)) return;
    const NT = tbuf.length / 5, rec = { meshes: [], keys: [], n: NT };
    tiles.set(id, rec); total += NT;
    const list = Object.fromEntries(Object.keys(SPECIES).map((k) => [k, []]));
    for (let r = 0; r < NT; r++) list[speciesOf(Math.floor(tbuf[r * 5 + 3]), hash(tbuf[r * 5 + 4] + 0.37))].push(r);
    for (const [k, S] of Object.entries(SPECIES)) {
      const rows = list[k];
      if (!rows.length) continue;
      const { hiGeo, woodGeo, loGeo, farGeo, mat, tmat, rad } = kitOf(k);
      const byChunk = new Map();
      for (const r of rows) {
        const key = `${id}|${Math.floor(tbuf[r * 5] / CH)},${Math.floor(tbuf[r * 5 + 2] / CH)}`;
        (byChunk.get(key) || byChunk.set(key, []).get(key)).push(r);
      }
      for (const [key, crows] of byChunk) {
        const hi = new THREE.InstancedMesh(hiGeo, mat, crows.length), lo = new THREE.InstancedMesh(loGeo, mat, crows.length);
        const far = new THREE.InstancedMesh(farGeo, mat, crows.length);
        const trunk = woodGeo ? new THREE.InstancedMesh(woodGeo, tmat, crows.length) : null;
        crows.forEach((r, j) => {
          const t = tbuf[r * 5 + 4], x = tbuf[r * 5], y = Y(tbuf[r * 5 + 1]), z = tbuf[r * 5 + 2];
          const r1 = hash(t + 1.3), r2 = hash(t + 2.7), r3 = hash(t + 4.1);
          const kv = tbuf[r * 5 + 3], crown = (kv - Math.floor(kv)) * 10;     // 종류 값의 소수 부분 = 사진에서 잰 수관 반지름(m)/10
          const sh = Math.min(KMAX, Math.max(KMIN, (crown || rad) / rad)), sv = Math.min(1.25, Math.max(0.75, sh ** 0.5)) * (0.92 + 0.16 * r1);   // 가로는 수관에 맞추고 키는 덜 따라간다
          q.setFromEuler(e.set((r3 - 0.5) * 0.08, r2 * Math.PI * 2, (r1 - 0.5) * 0.08));     // 회전 + 약간의 기울기
          mtx.compose(p3.set(x, y - 0.2, z), q, sc.set(sh * (0.9 + 0.2 * r3), sv, sh * (1.1 - 0.2 * r3)));
          hi.setMatrixAt(j, mtx); lo.setMatrixAt(j, mtx); far.setMatrixAt(j, mtx); trunk?.setMatrixAt(j, mtx);
        });
        for (const m of [hi, lo, far, trunk]) if (m) { m.computeBoundingSphere(); m.receiveShadow = true; group.add(m); }   // 구역 단위 화면 밖 제외
        hi.castShadow = S.shadow; if (trunk) trunk.castShadow = S.shadow;
        const ids = crows.map((r) => tbuf[r * 5 + 4]);
        rec.meshes.push({ mesh: hi, ids, k, lod: "hi" }, { mesh: lo, ids, k, lod: "lo" }, { mesh: far, ids, k, lod: "far" });
        if (!chunks.has(key)) {
          const [cx, cz] = key.split("|")[1].split(",").map(Number);
          chunks.set(key, { c: new THREE.Vector3((cx + 0.5) * CH, Y(tbuf[crows[0] * 5 + 1]), (cz + 0.5) * CH), hi: [], lo: [], far: [] });
          rec.keys.push(key);
        }
        const C = chunks.get(key);
        C.hi.push(hi, ...(trunk ? [trunk] : [])); C.lo.push(lo); C.far.push(far);
      }
    }
    if (season) applySeason(rec.meshes, season);
  }
  function removeTile(id) {
    const rec = tiles.get(id);
    if (!rec) return;
    for (const key of rec.keys) {
      const C = chunks.get(key);
      for (const m of [...C.hi, ...C.lo, ...C.far]) { group.remove(m); m.dispose(); }   // 형상·재질은 공유라 InstancedMesh 버퍼만 해제
      chunks.delete(key);
    }
    total -= rec.n; tiles.delete(id);
  }

  // 카메라 위치에 따라 구역별 LOD 전환 (구역 수십 개라 매 프레임 계산해도 가벼움)
  let nearCount = 0;
  function update(camPos) {
    nearCount = 0;
    for (const C of chunks.values()) {
      const d = camPos.distanceTo(C.c) - CH * 0.71, near = d < NEAR, mid = !near && d < MID;
      for (const m of C.hi) m.visible = near;
      for (const m of C.lo) m.visible = mid;
      for (const m of C.far) m.visible = !near && !mid;
      if (near) nearCount += C.hi[0].count;
    }
  }

  const col = new THREE.Color(), base = new THREE.Color(), hsl = {};
  function applySeason(meshes, sn) {
    for (const { mesh, ids, k, lod } of meshes) {
      const S = SPECIES[k], bl = S.bloom?.[sn], kit = kitOf(k), bare = sn === "winter" && BARE[k];
      // 꽃 핀 철의 가까운 수관은 정점 색이 이미 잎+꽃색이라 인스턴스 색은 밝기만 흔든다
      const bloomHi = lod === "hi" && bl;
      if (lod === "hi") mesh.geometry = bl ? (kit.bloom[sn] || (kit.bloom[sn] = bloomGeo(kit.hiGeo, S.col[sn], bl))) : bare ? (kit.bare ??= bareGeo(kit.hiGeo.boundingBox, bare, k.length * 97 + k.charCodeAt(0), k !== "oakF")) : kit.hiGeo;
      else mesh.material = bare ? haze : kit.mat;
      base.set(S.col[sn]);
      if (bl && !bloomHi) base.lerp(col.set(bl[0]), bl[1] * 0.8);            // 먼 모양은 잎·꽃을 섞은 한 가지 색
      base.getHSL(hsl);
      // 가을엔 개체마다 물든 정도가 달라 색 편차를 더 크게
      const spread = sn === "autumn" ? S.autumnSpread ?? (S.conifer ? 0.02 : 0.05) : 0.02;
      ids.forEach((t, j) => {
        const a = hash(t + 7.7), b = hash(t + 9.1);
        if (bloomHi) mesh.setColorAt(j, col.setRGB(0.82 + 0.18 * a, 0.82 + 0.18 * a, 0.82 + 0.18 * a));
        else mesh.setColorAt(j, col.setHSL((hsl.h + (a - 0.5) * spread + 1) % 1, Math.min(1, hsl.s * (0.85 + 0.3 * b)), hsl.l * (0.85 + 0.3 * a)));
      });
      mesh.instanceColor.needsUpdate = true;
    }
  }
  function setSeason(sn) { season = sn; for (const rec of tiles.values()) applySeason(rec.meshes, sn); }
  return { group, haze, addTile, removeTile, setSeason, update, get count() { return total; }, get nearCount() { return nearCount; } };
}

/** 월(1~12)을 계절로: 처음 열 때 지금 달에 맞는 계절을 고르려고 */
export const seasonOfMonth = (m) => (m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter");
