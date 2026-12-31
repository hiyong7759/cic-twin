// 아파트 동 번호: 건물 이름에 "104동" 처럼 번호가 있는 동만 옆벽 위쪽에 큰 숫자로 적는다. 왜: 단지마다 같은 건물이 늘어서 있어 어느 동인지 지도에서 바로 알 수 없었다.
// 번호는 자료(건축물대장·OSM 이름) 그대로이고, 이름에 번호가 없는 동은 비워 둔다. 숫자가 붙는 벽과 글자 모양은 꾸밈이다. 쓰는 곳: building-mesh.js.
import * as THREE from "three";

const H = 4.4, CW = 96, CH = 128;                            // 숫자 높이(m, 보고 정함), 글자판 한 칸(px)
let mat = null;
/** 0~9 를 한 줄로 적은 글자판 하나를 모든 동이 같이 쓴다 */
function digits() {
  if (mat) return mat; const c = document.createElement("canvas"); c.width = CW * 10; c.height = CH; const x = c.getContext("2d");
  x.fillStyle = "#fbfaf6"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `800 ${CH * .98}px "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif`;
  for (let i = 0; i < 10; i++) x.fillText(String(i), (i + .5) * CW, CH * .54, CW * .86);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (mat = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}
export const dongNo = (b) => (/(\d{3,4})동$/.exec(b.name || "") || [])[1] || null;
export function dongLayer() {
  const P = [], N = [], V = [];
  return {
    /** runs = 벽면들, Lm = 가장 긴 벽 길이, top = 지붕 높이, fh = 한 층 높이. 창 없는 옆벽(없으면 가장 짧은 벽) 가운데, 꼭대기 두 층 아래에 적는다 */
    add(b, runs, Lm, top, fh) {
      const no = dongNo(b); if (!no || b.h < 15) return;
      const ok = runs.filter((r) => r.L > 5 && r.L < 20 && r.L < Lm * .6).sort((p, q) => q.L - p.L), use = []; for (const r of ok) if (use.length < 4 && !use.some((u) => u.nx * r.nx + u.nn * r.nn > .5)) use.push(r);      // 서로 다른 쪽을 보는 벽마다 하나
      if (!use.length) { const r = runs.filter((q) => q.L > 6).sort((p, q) => p.L - q.L)[0]; if (r) use.push(r); }
      for (const r of use) {
        let t = r.L / 2, i = 0; for (; i < r.pts.length - 2; i++) { const l = Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]); if (t <= l) break; t -= l; }
        const [ax, an] = r.pts[i], [bx, bn] = r.pts[i + 1], l = Math.hypot(bx - ax, bn - an) || 1, dx = (bx - ax) / l, dn = (bn - an) / l;
        const w = Math.min(H * CW / CH, (Math.min(l, r.L) - 1) / no.length), h = w * CH / CW, y1 = top - fh * 2 - .8, y0 = y1 - h; if (w < 1) continue;
        t = Math.min(Math.max(t, w * no.length / 2), l - w * no.length / 2);
        [...no].forEach((ch, j) => {
          const u0 = +ch / 10, u1 = u0 + .1, s0 = t + (j - no.length / 2) * w, s1 = s0 + w, at = (s, y) => [ax + dx * s + dn * .1, y, -(an + dn * s - dx * .1)];
          P.push(...at(s0, y0), ...at(s1, y0), ...at(s1, y1), ...at(s0, y0), ...at(s1, y1), ...at(s0, y1)); V.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1); for (let q = 0; q < 6; q++) N.push(dn, 0, dx);
        });
      }
    },
    mesh() { if (!P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(V, 2)); const m = new THREE.Mesh(g, digits()); m.userData.dong = V.length / 12; return m; },
  };
}
