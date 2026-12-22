// glb 를 내려받기 좋게 줄인다: 모양 자료는 EXT_meshopt_compression, 그림은 WebP(pack_web.py 가 미리 바꿔 둔 것).
// 왜: 네온시티 도시가 19 MB 라 휴대폰에서 첫 화면이 늦다. 풀기는 three.js 의 meshopt_decoder 가 한다(아주 빠름).
// 게임 땅 격자(scripts/dungeon/build_city_data.py)는 기본 도시 glb 를 그대로 읽으므로, 기본 도시에는 쓰지 않는다.
// 실행: node pack_web.mjs 들어갈.glb 나올.glb   (npm i meshoptimizer 가 필요. MESHOPT=패키지 폴더로 자리를 알려 줄 수 있다)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const at = process.env.MESHOPT ? pathToFileURL(process.env.MESHOPT + '/index.module.js').href : 'meshoptimizer', { MeshoptEncoder: E, MeshoptSimplifier: Z } = await import(at); await E.ready; await Z.ready; Z.useExperimentalFeatures = true;
const [src, dst] = process.argv.slice(2), b = fs.readFileSync(src), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)); let B = b.subarray(28 + n);
const out = []; let len = 0; const put = (u) => { const p = (4 - (len % 4)) % 4; if (p) { out.push(Buffer.alloc(p)); len += p; } const o = len; out.push(Buffer.from(u.buffer, u.byteOffset, u.byteLength)); len += u.byteLength; return o; };
const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
// 멀리서 쓸 판: 여러 번 복제하는 물건(차·사람·노점 …)은 점은 그대로 두고 삼각형 목록만 줄인 것을 lod_ 이름으로 더 넣는다. 화면(city_look.js 의 CityProps)이 먼 것에 쓴다.
// 왜: 화면에서 30화소쯤인 차에 삼각형 3천7백 개를 쓰니 물건이 한 장면의 절반 가까운 시간을 먹었다.
{
  const add = [], read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], el = comps[a.type], T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], st = v.byteStride || el * size[a.componentType], o = new Float32Array(a.count * el), D = B.subarray((v.byteOffset || 0) + (a.byteOffset || 0)), dv = new DataView(D.buffer, D.byteOffset), g = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType]; if (el === 1) { const q = new Uint32Array(a.count); for (let k = 0; k < a.count; k++) q[k] = dv[g](k * st, true); return q; } for (let k = 0; k < a.count; k++) for (let c = 0; c < el; c++) o[k * el + c] = dv[g](k * st + c * size[a.componentType], true); return o; };
  // 조각조각 떨어진 물건은 위 방법으로 덜 줄어든다. 그때는 같은 칸·같은 색의 점을 하나로 모은다(멀리서만 보므로 충분하다)
  const blocky = (I, P, U, want) => {
    const n = P.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); } const ext = Math.max(...hi.map((v, k) => v - lo[k])); let best = I;
    for (let c = 64; c >= 5; c *= 0.88) {
      const at = new Map(), to = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((q) => Math.floor((P[i * 3 + q] - lo[q]) / ext * c + 0.5)).join() + (U ? '|' + U[i * 2].toFixed(3) + ',' + U[i * 2 + 1].toFixed(3) : ''); (at.get(k) || at.set(k, []).get(k)).push(i); }
      for (const L of at.values()) { const m = [0, 1, 2].map((q) => L.reduce((a, i) => a + P[i * 3 + q], 0) / L.length); let b = L[0], d0 = 1e9; for (const i of L) { const d = [0, 1, 2].reduce((a, q) => a + (P[i * 3 + q] - m[q]) ** 2, 0); if (d < d0) d0 = d, b = i; } for (const i of L) to[i] = b; }
      const q = [], seen = new Set(); for (let t = 0; t < I.length; t += 3) { const a = to[I[t]], b = to[I[t + 1]], d = to[I[t + 2]]; if (a === b || b === d || a === d) continue; const k = [a, b, d].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); q.push(a, b, d); }
      best = q; if (q.length <= want * 1.25) break;
    }
    return Uint32Array.from(best);
  };
  const done = new Map(); let end = B.length, t0 = 0, t1 = 0;
  for (const nd of [...j.nodes]) {
    if (!nd.extensions?.EXT_mesh_gpu_instancing || nd.mesh === undefined || done.has(nd.mesh)) continue; const ps = j.meshes[nd.mesh].primitives.map((p) => {
      const I = read(p.indices), P = read(p.attributes.POSITION), want = Math.max(90, Math.round(I.length / 3 * 0.13)) * 3; if (I.length < 600) return p; let [q, e] = Z.simplify(I, P, 3, want, 0.08, []); if (q.length > want * 1.4) { const w = blocky(I, P, p.attributes.TEXCOORD_0 === undefined ? null : read(p.attributes.TEXCOORD_0), want); if (w.length < q.length) q = w; } if (!q.length || q.length > I.length * 0.7) return p; t0 += I.length / 3; t1 += q.length / 3;
      const a = Math.max(...q) < 65536 ? new Uint16Array(q) : new Uint32Array(q), pad = (4 - (end % 4)) % 4, bytes = Buffer.from(a.buffer, a.byteOffset, a.byteLength); add.push(Buffer.alloc(pad), bytes); end += pad; j.bufferViews.push({ buffer: 0, byteOffset: end, byteLength: bytes.length, target: 34963 }); end += bytes.length; j.accessors.push({ bufferView: j.bufferViews.length - 1, componentType: a instanceof Uint16Array ? 5123 : 5125, count: a.length, type: 'SCALAR' }); return { ...p, indices: j.accessors.length - 1 };
    });
    done.set(nd.mesh, 1); if (ps.every((p, k) => p === j.meshes[nd.mesh].primitives[k])) continue; j.meshes.push({ name: 'lod_' + (nd.name || ''), primitives: ps }); j.nodes.push({ name: 'lod_' + (nd.name || ''), mesh: j.meshes.length - 1 }); j.scenes[j.scene || 0].nodes.push(j.nodes.length - 1);
  }
  B = Buffer.concat([B.subarray(0, B.length), ...add]); console.log('먼 것용', done.size, '종, 삼각형', t0, '→', t1);
}
// 점과 삼각형의 순서를 다시 매긴다. 모양은 그대로인데 잘 접히고(파일이 작아지고), 그래픽 장치가 방금 계산한 점을 다시 쓰게 된다.
// 가게(shop)는 네모마다 순서가 뜻이 있어 두고, 0~1 안의 그림 좌표는 2바이트로 줄인다(5 백분의 1 화소 차이).
{
  const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, add = []; let end = B.length, tris = 0, sh0 = 0, sh1 = 0;
  const view = (bytes, stride, target) => { const pad = (4 - (end % 4)) % 4; add.push(Buffer.alloc(pad), bytes); end += pad; j.bufferViews.push({ buffer: 0, byteOffset: end, byteLength: bytes.length, ...(stride ? { byteStride: stride } : {}), target }); end += bytes.length; return j.bufferViews.length - 1; };
  const raw_ = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], el = comps[a.type] * size[a.componentType], st = v.byteStride || el, D = B.subarray((v.byteOffset || 0) + (a.byteOffset || 0)); return { a, st: Math.max(el, st), at: (k) => D.subarray(k * st, k * st + el), el }; };
  const miss = (I) => { const q = []; let n = 0; for (const i of I) { if (!q.includes(i)) { n++; q.push(i); if (q.length > 16) q.shift(); } } return n; };      // 점 16개를 기억하는 장치에서 새로 계산하는 점 수
  const groups = new Map(); for (const m of j.meshes) for (const p of m.primitives) { if (p.indices === undefined || (p.mode ?? 4) !== 4) continue; const k = JSON.stringify(p.attributes); (groups.get(k) || groups.set(k, { name: m.name, ps: [] }).get(k)).ps.push(p); }
  const seen = new Map(); for (const g of groups.values()) for (const i of new Set(Object.values(g.ps[0].attributes))) seen.set(i, (seen.get(i) || 0) + 1);
  for (const g of groups.values()) {
    const at = g.ps[0].attributes; if (g.name === 'shop' || Object.values(at).some((i) => seen.get(i) > 1)) continue; const ids = [...new Set(g.ps.map((p) => p.indices))];
    const lists = ids.map((i) => { const r = raw_(i), o = new Uint32Array(r.a.count); for (let k = 0; k < o.length; k++) { const q = r.at(k); o[k] = r.el === 4 ? q.readUInt32LE(0) : r.el === 2 ? q.readUInt16LE(0) : q[0]; } return o; });
    const n0 = j.accessors[at.POSITION].count, all = Uint32Array.from(lists.flatMap((l) => [...l])), big = lists.reduce((a, b) => b.length > a.length ? b : a); if (new Set(all).size !== new Set(big).size) continue;      // 먼 것용 목록은 원래 목록의 점만 쓴다
    sh0 += miss(big); tris += big.length / 3; const [map, n] = E.reorderMesh(big, true, true); sh1 += miss(big); for (const l of lists) if (l !== big) for (let k = 0; k < l.length; k++) l[k] = map[l[k]];
    ids.forEach((i, k) => { const u = n < 65536 ? Uint16Array.from(lists[k]) : lists[k]; j.accessors[i] = { ...j.accessors[i], bufferView: view(Buffer.from(u.buffer, u.byteOffset, u.byteLength), 0, 34963), componentType: n < 65536 ? 5123 : 5125 }; delete j.accessors[i].byteOffset; });
    for (const [nm, i] of Object.entries(at)) {
      const r = raw_(i), unit = nm.startsWith('TEXCOORD') && r.a.componentType === 5126; let ok = unit; if (unit) for (let k = 0; k < n0 && ok; k++) { const q = r.at(k); if (map[k] !== 0xffffffff) for (let c = 0; c < 2; c++) { const f = q.readFloatLE(c * 4); if (!(f >= 0 && f <= 1)) ok = false; } }
      const st = ok ? 4 : (r.st + 3) & ~3, o = Buffer.alloc(n * st); for (let k = 0; k < n0; k++) { if (map[k] === 0xffffffff) continue; const q = r.at(k); if (ok) { o.writeUInt16LE(Math.round(q.readFloatLE(0) * 65535), map[k] * st); o.writeUInt16LE(Math.round(q.readFloatLE(4) * 65535), map[k] * st + 2); } else q.copy(o, map[k] * st); }
      const v = view(o, st, 34962), a = { ...r.a, bufferView: v, count: n }; delete a.byteOffset; if (ok) { a.componentType = 5123; a.normalized = true; delete a.min; delete a.max; } j.accessors[i] = a;
    }
  }
  B = Buffer.concat([B, ...add]); const live = new Set([...j.accessors.map((a) => a.bufferView), ...(j.images || []).map((i) => i.bufferView)]), to = []; let k = 0; j.bufferViews = j.bufferViews.filter((v, i) => live.has(i) ? (to[i] = k++, true) : false); for (const o of [...j.accessors, ...(j.images || [])]) if (o.bufferView !== undefined) o.bufferView = to[o.bufferView];
  console.log('순서 정리: 삼각형', tris, '· 새로 계산하는 점', sh0, '→', sh1);
}
const use = new Map(); j.accessors.forEach((a, i) => { if (a.bufferView !== undefined) (use.get(a.bufferView) || use.set(a.bufferView, []).get(a.bufferView)).push(i); });
const index = new Set(); for (const m of j.meshes) for (const p of m.primitives) if (p.indices !== undefined && (p.mode ?? 4) === 4) index.add(p.indices);
let raw = 0, fall = 0, packed = 0, kept = 0;
j.bufferViews.forEach((v, i) => {
  const data = new Uint8Array(B.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)), u = use.get(i); raw += data.length;
  if (u && u.length === 1 && !(j.accessors[u[0]].byteOffset)) {
    const a = j.accessors[u[0]], el = size[a.componentType] * comps[a.type], st = v.byteStride || el, idx = index.has(u[0]);
    if (idx && el >= 2 && a.count % 3 === 0 || !idx && st % 4 === 0 && st <= 256) {
      const src_ = data.slice(0, a.count * st), enc = idx ? E.encodeGltfBuffer(src_, a.count, el, 'TRIANGLES') : E.encodeGltfBuffer(src_, a.count, st, 'ATTRIBUTES');
      if (enc.length < src_.length * 0.95) {
        const o = put(enc); fall += (4 - (fall % 4)) % 4; j.bufferViews[i] = { ...v, buffer: 1, byteOffset: fall, byteLength: src_.length, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: o, byteLength: enc.length, byteStride: idx ? el : st, count: a.count, mode: idx ? 'TRIANGLES' : 'ATTRIBUTES' } } };
        fall += src_.length; packed++; return;
      }
    }
  }
  v.byteOffset = put(data); v.buffer = 0; kept++;
});
j.buffers = [{ byteLength: len }, { byteLength: fall, extensions: { EXT_meshopt_compression: { fallback: true } } }];
for (const k of ['extensionsUsed', 'extensionsRequired']) j[k] = [...new Set([...(j[k] || []), 'EXT_meshopt_compression'])];
let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]); let bin = Buffer.concat(out); bin = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
const h = Buffer.alloc(20); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + bin.length, 8); h.writeUInt32LE(js.length, 12); h.write('JSON', 16); const h2 = Buffer.alloc(8); h2.writeUInt32LE(bin.length, 0); h2.write('BIN\0', 4);
fs.writeFileSync(dst, Buffer.concat([h, js, h2, bin])); console.log('meshopt', (b.length / 1e6).toFixed(1), '→', ((28 + js.length + bin.length) / 1e6).toFixed(1), 'MB · 줄인 묶음', packed, '그대로', kept);
