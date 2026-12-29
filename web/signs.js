// 가게 간판: 업장 자료(공공데이터)에 있는 상호만, 그 가게가 있는 층 벽에 단다. 왜: 실제 상가 거리는 간판이 층마다 붙어 있어야 그 동네로 보인다.
// 상호·층은 자료 그대로이고, 벽의 어느 쪽·간판 색과 글꼴은 자료에 없어 길에 가장 가까운 벽에 고른 간격으로 단다(실제 간판 모양이 아니다). 닫은 가게·층을 모르는 가게는 달지 않는다.
// 주시점 가까운 건물 것만 그림 한 장(글자판)과 그리기 호출 한 번으로 만든다. 쓰는 곳: main.js.
import * as THREE from "three";
import { U, GLSL, LITE } from "./look.js";

const COLS = LITE ? 4 : 8, ROWS = 48, CW = 256, CH = 42, MAX = COLS * ROWS, R = LITE ? 220 : 420, MOVE = 60;   // 간판 수(휴대폰 192·컴퓨터 384), 다는 반경(m), 주시점이 이만큼 움직이면 다시 단다
const STYLE = [["#f4f3ef", "#1d1f22"], ["#26282b", "#f3f1ea"], ["#f4f3ef", "#8a1f1f"], ["#20344f", "#f2f2ee"], ["#efe9dc", "#3b2c20"], ["#3b2a22", "#f0e3c8"], ["#f4f3ef", "#1f5a3a"], ["#6d1f22", "#f6efe4"]];
export function createSigns({ scene, B, tiles, Y }) {
  const cv = document.createElement("canvas"); cv.width = COLS * CW; cv.height = ROWS * CH; const x = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshLambertMaterial({ map: tex }), on = { value: 1 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uOn: on });
    sh.fragmentShader = "uniform float uOn;\n" + GLSL + sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uNight * uOn * 1.15;");
  };
  let mesh = null, at = null, stamp = -1, shown = [];      // shown: 지금 단 간판 [건물 id, 상호, 층] (검사용)
  const roadDist = (px, pz, T) => { let d = 1e9; for (const r of T.roads) for (const q of r.p) { const e = (q[0] - px) ** 2 + (q[2] - pz) ** 2; if (e < d) d = e; } return Math.sqrt(d); };
  /** 가게가 붙을 벽 순서: 길에 가까운 긴 벽부터 */
  function walls(o, T) { return o.sg.order ??= o.sg.runs.filter((r) => r.L > 4).map((r) => { const a = r.pts[0], b = r.pts[r.pts.length - 1]; return { r, d: roadDist((a[0] + b[0]) / 2 + r.nx * 4, -((a[1] + b[1]) / 2 + r.nn * 4), T) - Math.min(r.L, 25) * .25 }; }).sort((a, b) => a.d - b.d).map((q) => q.r); }
  function build(c) {
    const near = [];
    for (const T of tiles.all) if (T.data === 2) for (const bg of [T.bg, T.bgL]) for (const i of bg.idxs) { const o = B[i]; if (!o?.sg || !o.b.biz?.length) continue; const d = Math.hypot(o.b.c[0] - c.x, -o.b.c[1] - c.z); if (d < R) near.push([d, o, T]); }
    near.sort((a, b) => a[0] - b[0]);
    const P = [], N = [], UV = [], I = []; let n = 0; shown = []; x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height);
    x.textAlign = "center"; x.textBaseline = "middle";
    for (const [, o, T] of near) {
      const byF = new Map(); for (const z of o.b.biz) if (z.n && z.f >= 1 && z.l?.open !== false) (byF.get(z.f) ?? byF.set(z.f, []).get(z.f)).push(z.n);
      for (const [f, names] of byF) {
        const y = f === 1 ? o.sg.ground + 3.66 : o.sg.split + (f - 2) * o.sg.fh + .32; if (f > 1 && y > o.sg.top - 1.2) continue;
        let k = 0;
        for (const r of walls(o, T)) {
          const slots = Math.min(names.length - k, Math.max(1, Math.floor(r.L / 3.4))); if (slots <= 0) break;
          for (let s = 0; s < slots; s++, k++) {
            if (n >= MAX) break;
            let t = (s + .5) / slots * r.L, q = 0, a, b, l;
            for (; q < r.pts.length - 1; q++) { a = r.pts[q]; b = r.pts[q + 1]; l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (t <= l || q === r.pts.length - 2) break; t -= l; }
            const dx = (b[0] - a[0]) / l, dn = (b[1] - a[1]) / l, nm = names[k], w = Math.min(r.L / slots - .35, l, Math.max(2.2, Math.min(6, .62 * nm.length + 1))), h = f === 1 ? .82 : .7;
            t = Math.min(Math.max(t, w / 2), l - w / 2); const cx = a[0] + dx * t, cn = a[1] + dn * t, ox = dn, on_ = -dx;
            let hs = 7; for (const ch of nm) hs = (hs * 31 + ch.charCodeAt(0)) % 9973;
            const [bgc, fg] = STYLE[hs % STYLE.length], col = n % COLS, row = (n / COLS) | 0, u0 = col * CW, v0 = row * CH;
            x.fillStyle = bgc; x.fillRect(u0, v0, CW, CH); x.fillStyle = fg; const asp = w / h, fs = 27;
            x.save(); x.translate(u0 + CW / 2, v0 + CH / 2 + 1); x.font = `${hs % 3 ? 700 : 800} ${fs}px "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif`; const kx = CW / CH / asp; x.scale(kx, 1); x.fillText(nm, 0, 0, CW / kx * .92); x.restore();
            const pt = (s1, yy, out) => P.push(cx + dx * w / 2 * s1 + ox * out, yy, -(cn + dn * w / 2 * s1 + on_ * out)), D = .16, o0 = P.length / 3;
            const uL = (u0 + 2) / cv.width, uR = (u0 + CW - 2) / cv.width, vT = 1 - (v0 + 2) / cv.height, vB = 1 - (v0 + CH - 2) / cv.height;
            const face = (pts, nr, uv) => { const b0 = P.length / 3; for (const p of pts) pt(...p); for (let e = 0; e < 4; e++) N.push(...nr); UV.push(...uv); I.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); }, e = [uL, vT, uL, vT, uL, vT, uL, vT];
            face([[-1, y, D], [1, y, D], [1, y + h, D], [-1, y + h, D]], [ox, 0, -on_], [uL, vB, uR, vB, uR, vT, uL, vT]);
            face([[-1, y + h, D], [1, y + h, D], [1, y + h, 0], [-1, y + h, 0]], [0, 1, 0], e); face([[-1, y, 0], [1, y, 0], [1, y, D], [-1, y, D]], [0, -1, 0], e);
            face([[1, y, D], [1, y, 0], [1, y + h, 0], [1, y + h, D]], [dx, 0, -dn], e); face([[-1, y, 0], [-1, y, D], [-1, y + h, D], [-1, y + h, 0]], [-dx, 0, dn], e);
            n++; shown.push([o.b.id, nm, f]);
          }
        }
      }
      if (n >= MAX) break;
    }
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh = null; }
    if (n) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); mesh = new THREE.Mesh(g, mat); mesh.castShadow = false; mesh.receiveShadow = true; scene.add(mesh); }
    tex.needsUpdate = true; return n;
  }
  return {
    /** 주시점이 옮겨졌거나 새 조각이 왔을 때만 다시 단다 */
    tick(c, visible) { if (!visible) { if (mesh) mesh.visible = false; return; } const st = tiles.loaded.data; if (!at || at.distanceTo(c) > MOVE || st !== stamp) { at = c.clone(); stamp = st; this.count = build(c); } if (mesh) mesh.visible = visible; },
    get shown() { return shown; },
    setHour(h) { on.value = h < 6 ? .25 : h > 23 ? .6 : 1; }, count: 0,
  };
}
