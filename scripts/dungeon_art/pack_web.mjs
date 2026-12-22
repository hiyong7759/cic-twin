// glb 를 내려받기 좋게 줄인다: 모양 자료는 EXT_meshopt_compression, 그림은 WebP(pack_web.py 가 미리 바꿔 둔 것).
// 왜: 네온시티 도시가 19 MB 라 휴대폰에서 첫 화면이 늦다. 풀기는 three.js 의 meshopt_decoder 가 한다(아주 빠름).
// 게임 땅 격자(scripts/dungeon/build_city_data.py)는 기본 도시 glb 를 그대로 읽으므로, 기본 도시에는 쓰지 않는다.
// 실행: node pack_web.mjs 들어갈.glb 나올.glb   (npm i meshoptimizer 가 필요. MESHOPT=패키지 폴더로 자리를 알려 줄 수 있다)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const at = process.env.MESHOPT ? pathToFileURL(process.env.MESHOPT + '/index.module.js').href : 'meshoptimizer', { MeshoptEncoder: E } = await import(at); await E.ready;
const [src, dst] = process.argv.slice(2), b = fs.readFileSync(src), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), B = b.subarray(28 + n);
const out = []; let len = 0; const put = (u) => { const p = (4 - (len % 4)) % 4; if (p) { out.push(Buffer.alloc(p)); len += p; } const o = len; out.push(Buffer.from(u.buffer, u.byteOffset, u.byteLength)); len += u.byteLength; return o; };
const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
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
