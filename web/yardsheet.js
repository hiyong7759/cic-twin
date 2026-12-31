// 건물 앞마당의 포장 자리. 왜: 건물이 색칠한 빈 바닥 위에 그냥 놓여 있으면 모형처럼 보인다. 벽 둘레에 경계석을 두르고 판 줄눈을 건물 방향에 맞추면 땅에 붙어 보인다.
// 방법: 카메라 둘레 건물의 외곽선을 위에서 본 그림 '마당판' 두 장에 그려 둔다. 한 장은 벽까지의 거리, 한 장은 건물이 놓인 방향이고, 바닥 재질(ground.js)이 읽어 무늬를 입힌다.
// 포장 무늬는 꾸밈이다(실제 포장·주차칸 자료 없음). 바뀌는 정보: 불러온 조각의 건물. 쓰는 곳: main.js(tick), ground.js·terrain.js(YARD).
import * as THREE from "three";
import { LITE } from "./look.js";

export const YARD_NEAR = 10;                                 // 벽까지의 거리를 재는 범위(m): 8비트로 약 4cm 단위
const FAR = 26, WIDE = LITE ? 90 : 150, SIZE = LITE ? 768 : 1536, STEP = 14, LOW = 420;   // 판 방향이 미치는 거리, 덮는 반경, 한 변(px), 이만큼 움직이면 다시 그림, 이보다 높이 뜨면 끔(도로판과 같음)
const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
/** 바닥 재질이 읽는 값. uYd: r 벽에 닿으면 1 → 10m 에서 0, a 벽에 닿으면 1 → 26m 에서 0. uYa: r 건물 방향(직각 단위) */
export const YARD = { uYd: { value: none }, uYa: { value: none }, uYdR: { value: new THREE.Vector3(1e7, 1e7, 1) }, uYk: { value: 0 } };

export function createYardSheet({ renderer, tiles, B, camera, groundY }) {
  const shape = new WeakMap();                                // 건물 → 도형 [자리, 거리, 방향] (다시 만들지 않는다)
  /** 외곽선의 변마다 바깥으로 FAR 만큼 띠를, 모서리마다 부채꼴을 붙인다. 겹친 곳은 큰 값(가까운 벽)이 남는다 */
  function shapeOf(b) {
    let s = shape.get(b); if (s) return s; const P = [], V = [], A = []; let best = 0, ang = 0;
    for (const rings of b.polys) {
      let r = rings[0].map(([x, n]) => [x, -n]); let ar = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length]; ar += p[0] * q[1] - q[0] * p[1]; }); if (ar < 0) r = r.reverse();
      const m = r.length, nr = r.map((p, i) => { const q = r[(i + 1) % m], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; if (l > best) { best = l; ang = Math.atan2(q[1] - p[1], q[0] - p[0]); } return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
      for (let i = 0; i < m; i++) {
        const p = r[i], q = r[(i + 1) % m], [nx, nz] = nr[i], a = [p[0] + nx * FAR, p[1] + nz * FAR], c = [q[0] + nx * FAR, q[1] + nz * FAR];
        P.push(...p, ...q, ...c, ...p, ...c, ...a); V.push(1, 1, 0, 1, 0, 0);
        const n0 = nr[(i + m - 1) % m]; let t0 = Math.atan2(n0[1], n0[0]), dt = Math.atan2(n0[0] * nz - n0[1] * nx, n0[0] * nx + n0[1] * nz); if (dt < .02) continue;      // 바깥으로 꺾인 모서리만
        const k = Math.max(1, Math.ceil(dt / .5)); for (let j = 0; j < k; j++) { const u = t0 + dt * j / k, v = t0 + dt * (j + 1) / k; P.push(...p, p[0] + Math.cos(u) * FAR, p[1] + Math.sin(u) * FAR, p[0] + Math.cos(v) * FAR, p[1] + Math.sin(v) * FAR); V.push(1, 0, 0); }
      }
    }
    const t = ang / (Math.PI / 2), g = t - Math.floor(t); for (let i = 0; i < V.length; i++) A.push(g);
    s = [new Float32Array(P), new Float32Array(V), new Float32Array(A)]; shape.set(b, s); return s;
  }
  // 겹친 띠 가운데 가장 가까운 벽의 값만 남게 깊이로 고른다(거리와 방향이 같은 건물 것이 되도록)
  const mat = (frag) => new THREE.ShaderMaterial({ vertexShader: "attribute float v, a; varying float q, g; void main(){ q = v; g = a; vec4 p = projectionMatrix * viewMatrix * vec4( position.x, position.y, 0., 1. ); p.z = 1. - 1.9 * v; gl_Position = p; }",
    fragmentShader: `varying float q, g; void main(){ ${frag} }`, side: THREE.DoubleSide, blending: THREE.NoBlending });
  const mD = mat(`gl_FragColor = vec4( clamp( 1. - ( 1. - q ) * ${(FAR / YARD_NEAR).toFixed(3)}, 0., 1. ), 0., 0., q );`), mA = mat("gl_FragColor = vec4( g, 0., 0., 1. );");
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mD); mesh.frustumCulled = false; const scn = new THREE.Scene(); scn.add(mesh);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10), fwd = new THREE.Vector3(); let td = null, ta = null, at = null, stamp = -1;
  const target = (size, near) => new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, generateMipmaps: false, minFilter: near ? THREE.NearestFilter : THREE.LinearFilter, magFilter: near ? THREE.NearestFilter : THREE.LinearFilter });
  function build(c) {
    const list = [], R = WIDE + FAR; for (const T of tiles.all) if (T.data === 2) for (const bg of [T.bg, T.bgL]) for (const i of bg.idxs) { const b = B[i]?.b; if (b && Math.abs(b.c[0] - c.x) < R + 40 && Math.abs(-b.c[1] - c.z) < R + 40) list.push(shapeOf(b)); }
    let n = 0; for (const s of list) n += s[1].length; const P = new Float32Array(n * 2), V = new Float32Array(n), A = new Float32Array(n); let o = 0;
    for (const s of list) { P.set(s[0], o * 2); V.set(s[1], o); A.set(s[2], o); o += s[1].length; }
    mesh.geometry.dispose(); const g = mesh.geometry = new THREE.BufferGeometry(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.setAttribute("position", new THREE.BufferAttribute(P, 2)); g.setAttribute("v", new THREE.BufferAttribute(V, 1)); g.setAttribute("a", new THREE.BufferAttribute(A, 1)); return n;
  }
  function bake(c) {
    td ??= target(SIZE, false); ta ??= target(SIZE / 2, true); const px = WIDE * 4 / SIZE, x = Math.round(c.x / px) * px, z = Math.round(c.z / px) * px;
    Object.assign(cam, { left: x - WIDE, right: x + WIDE, bottom: z - WIDE, top: z + WIDE }); cam.updateProjectionMatrix();
    const was = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), au = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; renderer.setClearColor(0, 0);
    for (const [t, m] of [[td, mD], [ta, mA]]) { mesh.material = m; renderer.setRenderTarget(t); renderer.clear(); renderer.render(scn, cam); }
    renderer.setRenderTarget(was); renderer.setClearColor(cc, ca); renderer.shadowMap.needsUpdate = au;
    YARD.uYd.value = td.texture; YARD.uYa.value = ta.texture; YARD.uYdR.value.set(x, z, WIDE);
  }
  return {
    count: 0,
    /** 카메라가 움직였거나 새 조각이 왔을 때만 다시 그린다 (0.2초마다 불림). on = 건물이 켜져 있는가 */
    tick(aim, on = true) {
      const p = camera.position, h = p.y - groundY(p.x, p.z); if (h > LOW || !on) { YARD.uYk.value = 0; return; }
      camera.getWorldDirection(fwd); const f = Math.hypot(fwd.x, fwd.z) || 1, d = Math.min(WIDE * .72, Math.hypot(aim.x - p.x, aim.z - p.z)), c = { x: p.x + fwd.x / f * d, z: p.z + fwd.z / f * d }, st = tiles.loaded.data;
      if (!at || st !== stamp || Math.hypot(at.x - c.x, at.z - c.z) > STEP) { this.count = build(c); if (this.count) bake(c); at = c; stamp = st; }
      YARD.uYk.value = this.count ? Math.min(1, (LOW - h) / 120) : 0;
    },
  };
}
