// 박공지붕: 직사각형에 가까운 작은 주택은 평지붕 대신 용마루가 있는 지붕을 얹어, 마을이 단조로운 상자로 보이지 않게 한다.
// 순수 계산(입력 = 건물 외곽선 점들, 출력 = 지붕 모양)만 하고 장면·화면 상태를 건드리지 않는다. 쓰는 곳: building-mesh.js.
import * as THREE from "three";

/** 외곽선 점들의 최소 면적 외접 직사각형 */
function minRect(pts) {                       // 볼록 껍질의 각 변 방향으로 최소 면적 외접 직사각형
  const P = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...P].reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  const H = lo.slice(0, -1).concat(up.slice(0, -1));
  let best = null;
  for (let i = 0; i < H.length; i++) {
    const [x0, y0] = H[i], [x1, y1] = H[(i + 1) % H.length], L = Math.hypot(x1 - x0, y1 - y0) || 1;
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of H) { const a = x * ux + y * uy, b = -x * uy + y * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) best = { area, ux, uy, a0, a1, b0, b1 };
  }
  return best;
}
/** 다각형 면적 */
const polyArea = (pts) => Math.abs(pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + x * y2 - x2 * y; }, 0)) / 2;
/** 박공지붕 모양을 만든다. 직사각형에 충분히 가깝지 않으면 null (평지붕으로 둠) */
export function gableRoof(pts, top) {                 // 긴 변 방향 용마루, 처마 0.4m. 반환: 비인덱스 BufferGeometry 또는 null
  const r = minRect(pts);
  if (!r || polyArea(pts) / r.area < 0.8 || r.area > 400) return null;
  let { ux, uy, a0, a1, b0, b1 } = r;
  if (a1 - a0 < b1 - b0) { [ux, uy] = [-uy, ux]; [a0, a1, b0, b1] = [b0, b1, -a1, -a0]; }   // u = 긴 축
  a0 -= 0.4; a1 += 0.4; b0 -= 0.4; b1 += 0.4;
  const hr = Math.min((b1 - b0) * 0.32, 3.2), bm = (b0 + b1) / 2;
  const P3 = (a, b, y) => new THREE.Vector3(a * ux - b * uy, y, -(a * uy + b * ux));    // (긴축, 짧은축) → 월드 (z = -북)
  const e00 = P3(a0, b0, top), e10 = P3(a1, b0, top), e01 = P3(a0, b1, top), e11 = P3(a1, b1, top);
  const r0 = P3(a0, bm, top + hr), r1 = P3(a1, bm, top + hr);
  const c = P3((a0 + a1) / 2, bm, top);
  const tris = [];
  const tri = (a, b, d) => {                   // 바깥(위·밖) 방향이 앞면이 되도록 감기 방향 보정
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
    const out = new THREE.Vector3().addVectors(a, b).add(d).divideScalar(3).sub(c); out.y = Math.max(out.y, 0.01);
    tris.push(...(n.dot(out) >= 0 ? [a, b, d] : [a, d, b]));
  };
  tri(e00, e10, r1); tri(e00, r1, r0); tri(e01, r0, r1); tri(e01, r1, e11);   // 경사면 2
  tri(e00, r0, e01); tri(e10, e11, r1);                                       // 박공 삼각형 2
  const g = new THREE.BufferGeometry().setFromPoints(tris);
  g.computeVertexNormals();
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(tris.length * 2), 2));
  return g;
}
