// 밤 거리 바닥 빛. 왜: 가로등·가게 불빛이 수천 개라 하나하나 비추면 느리다. 대신 위에서 내려다본 빛 그림 한 장을 구워 두고 바닥·벽·차·나무가 자기 자리의 빛을 읽는다.
// 가로등 자리는 자료가 정확하지 않아(보안등 위치가 도로 한가운데로 찍힌 것이 많음, docs/data-sources.md) 기둥은 세우지 않고, 도로를 따라 일정 간격으로 빛만 둔다.
// 바뀌는 정보: 불러온 조각의 도로 경로, 1층 가게 앞면이 있는 건물. 주시점이 멀리 옮겨져 차량을 다시 만들 때 같이 굽는다. 쓰는 곳: main.js.
import * as THREE from "three";
import { U, LITE } from "./look.js";

const HALF = 1600, SIZE = LITE ? 1024 : 2048;     // 그림이 덮는 반경(m)·한 변(px): 1.6m/px(휴대폰 3.1m/px)
const STEP = 32;                                  // 가로등 간격(m). 도시부 도로 조명 간격을 어림한 값(근거 없음)
export function createStreetLight(renderer) {
  let rt = null;
  const dot = (() => { const n = 64, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x - 31.5, y - 31.5) / 31.5, v = Math.max(0, 1 - r); d.set([255, 255, 255, 255 * v * v * (3 - 2 * v)], (y * n + x) * 4); } const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
  /** roads: [{p:[[x,y,z]…], l 차로수}], shops: [{x, z, w}] (월드 좌표), c: 가운데 */
  function bake(roads, shops, c) {
    const L = [];
    const LED = [1, .84, .62], SOD = [1, .66, .34], SH = [1, .9, .74];
    for (const r of roads) {
      const off = r.l <= 1 ? 3 : r.l * 3 + 1.5; let left = STEP * .4, side = 1;
      for (let i = 1; i < r.p.length; i++) {
        const [ax, , az] = r.p[i - 1], [bx, , bz] = r.p[i], l = Math.hypot(bx - ax, bz - az); if (!l) continue;
        const dx = (bx - ax) / l, dz = (bz - az) / l;
        while (left < l) { const x = ax + dx * left - dz * off * side, z = az + dz * left + dx * off * side; if (Math.abs(x - c.x) < HALF && Math.abs(z - c.z) < HALF) L.push(x, z, r.l >= 2 ? 36 : 25, r.l >= 2 ? .21 : .15, r.l >= 3 ? LED : SOD); side = -side; left += r.l >= 2 ? STEP : STEP * 1.2; }
        left -= l;
      }
    }
    for (const s of shops) if (Math.abs(s.x - c.x) < HALF && Math.abs(s.z - c.z) < HALF) L.push(s.x, s.z, 9, .22, SH);
    const n = L.length / 5; if (!n) return;
    const g = new THREE.PlaneGeometry(2, 2), m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: dot, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false }), n);
    const M = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < n; i++) { const [x, z, r, k, cc] = L.slice(i * 5, i * 5 + 5); M.makeScale(r / HALF, r / HALF, 1).setPosition((x - c.x) / HALF, (z - c.z) / HALF, 0); m.setMatrixAt(i, M); m.setColorAt(i, col.setRGB(cc[0] * k, cc[1] * k, cc[2] * k)); }
    m.frustumCulled = false;
    const s = new THREE.Scene(); s.add(m); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
    rt ??= new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const was = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(was); renderer.setClearColor(cc, ca);
    U.uLm.value = rt.texture; U.uLmR.value.set(c.x, c.z, HALF);
    g.dispose(); m.material.dispose(); m.dispose();
  }
  return { bake };
}
