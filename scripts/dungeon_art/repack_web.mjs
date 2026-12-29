// 내려받기 좋게 줄여 둔 도시(neon/city_zone_web.glb.gz)를 풀어 고치고 다시 싸는 도구. 모양·그림은 그대로다.
// 왜: 간판과 가게 종류 맞추기(match_signs.py)는 점 자료를 직접 고치는데, 줄여 둔 파일은 그대로 읽을 수 없다. pack_web.py 를 다시 돌리면 먼 것용 판을 두 번 만들게 된다.
// 실행: node repack_web.mjs unpack 들어갈.glb.gz 나올.glb  /  node repack_web.mjs pack 들어갈.glb 나올.glb.gz   (npm i meshoptimizer 필요. MESHOPT=패키지 폴더로 자리를 알려 줄 수 있다)
import fs from 'node:fs'; import zlib from 'node:zlib'; import { pathToFileURL } from 'node:url';
const at = process.env.MESHOPT ? pathToFileURL(process.env.MESHOPT + '/index.js').href : 'meshoptimizer', { MeshoptEncoder: E, MeshoptDecoder: D } = await import(at); await E.ready; await D.ready;
const [mode, src, dst] = process.argv.slice(2), EXT = 'EXT_meshopt_compression', raw = fs.readFileSync(src), b = raw[0] === 31 ? zlib.gunzipSync(raw) : raw, n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), B = b.subarray(28 + n);
const out = []; let len = 0, fall = 0; const put = (u) => { const p = (4 - (len % 4)) % 4; if (p) { out.push(Buffer.alloc(p)); len += p; } const o = len; out.push(Buffer.from(u.buffer, u.byteOffset, u.byteLength)); len += u.byteLength; return o; };
const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
if (mode === 'unpack') {
  j.bufferViews = j.bufferViews.map((v) => { const x = v.extensions?.[EXT]; if (!x) return { ...v, buffer: 0, byteOffset: put(new Uint8Array(B.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength))) };
    const t = new Uint8Array(x.count * x.byteStride); D.decodeGltfBuffer(t, x.count, x.byteStride, new Uint8Array(B.subarray(x.byteOffset || 0, (x.byteOffset || 0) + x.byteLength)), x.mode, x.filter); const { extensions, ...q } = v; return { ...q, buffer: 0, byteOffset: put(t), byteLength: t.length }; });
  j.buffers = [{ byteLength: len }]; for (const k of ['extensionsUsed', 'extensionsRequired']) j[k] = (j[k] || []).filter((x) => x !== EXT);
} else {
  const use = new Map(), index = new Set(); j.accessors.forEach((a, i) => { if (a.bufferView !== undefined) (use.get(a.bufferView) || use.set(a.bufferView, []).get(a.bufferView)).push(i); });
  for (const m of j.meshes) for (const p of m.primitives) if (p.indices !== undefined && (p.mode ?? 4) === 4) index.add(p.indices);
  j.bufferViews = j.bufferViews.map((v, i) => {
    const d = new Uint8Array(B.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)), u = use.get(i);
    if (u?.length === 1 && !j.accessors[u[0]].byteOffset) { const a = j.accessors[u[0]], el = size[a.componentType] * comps[a.type], st = v.byteStride || el, ix = index.has(u[0]);
      if (ix && el >= 2 && a.count % 3 === 0 || !ix && st % 4 === 0 && st <= 256) { const s = d.slice(0, a.count * st), m = ix ? 'TRIANGLES' : 'ATTRIBUTES', enc = E.encodeGltfBuffer(s, a.count, ix ? el : st, m);
        if (enc.length < s.length * 0.95) { fall += (4 - (fall % 4)) % 4; const q = { ...v, buffer: 1, byteOffset: fall, byteLength: s.length, extensions: { [EXT]: { buffer: 0, byteOffset: put(enc), byteLength: enc.length, byteStride: ix ? el : st, count: a.count, mode: m } } }; fall += s.length; return q; } } }
    return { ...v, buffer: 0, byteOffset: put(d) }; });
  j.buffers = [{ byteLength: len }, { byteLength: fall, extensions: { [EXT]: { fallback: true } } }]; for (const k of ['extensionsUsed', 'extensionsRequired']) j[k] = [...new Set([...(j[k] || []), EXT])];
}
const pad = (x, c) => Buffer.concat([x, Buffer.alloc((4 - (x.length % 4)) % 4, c)]), js = pad(Buffer.from(JSON.stringify(j)), 32), bin = pad(Buffer.concat(out), 0), h = Buffer.alloc(20), h2 = Buffer.alloc(8);
h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + bin.length, 8); h.writeUInt32LE(js.length, 12); h.write('JSON', 16); h2.writeUInt32LE(bin.length, 0); h2.write('BIN\0', 4);
const g = Buffer.concat([h, js, h2, bin]); fs.writeFileSync(dst, dst.endsWith('.gz') ? zlib.gzipSync(g, { level: 9 }) : g); console.log(mode, (raw.length / 1e6).toFixed(1), '→', (fs.statSync(dst).size / 1e6).toFixed(1), 'MB');
