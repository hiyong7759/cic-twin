// 압축된(EXT_meshopt_compression) glb 를 풀어 그냥 glb 로 다시 쓴다. 받은 동작 원본(Mesh2Motion)을 motion_src.py 가 읽게 하려고 쓴다.
// 쓰기: node scripts/dungeon_art/unpack_meshopt.mjs <폴더>   (폴더 안의 *.glb 를 제자리에서 바꾼다. 이미 풀린 것은 건너뛴다)
import fs from 'node:fs'; import path from 'node:path'; import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
await MeshoptDecoder.ready; const dir = process.argv[2], X = 'EXT_meshopt_compression'; let done = 0;
for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.glb'))) {
  const p = path.join(dir, f), raw = fs.readFileSync(p), n = raw.readUInt32LE(12), js = JSON.parse(raw.subarray(20, 20 + n)), bin = raw.subarray(20 + n + 8), out = []; let at = 0;
  if (!js.bufferViews.some((v) => v.extensions?.[X])) continue;
  js.bufferViews = js.bufferViews.map((v) => {
    const e = v.extensions?.[X]; let b;
    if (e) { b = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(b, e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength), e.mode, e.filter); }
    else b = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    const r = { ...v, buffer: 0, byteOffset: at, byteLength: b.length }; delete r.extensions; out.push(Buffer.from(b), Buffer.alloc((4 - (b.length % 4)) % 4)); at += b.length + ((4 - (b.length % 4)) % 4); return r;
  });
  js.buffers = [{ byteLength: at }]; for (const k of ['extensionsUsed', 'extensionsRequired']) if (js[k]) { js[k] = js[k].filter((x) => x !== X); if (!js[k].length) delete js[k]; }
  let j = Buffer.from(JSON.stringify(js)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]); const u = (...a) => { const b = Buffer.alloc(4 * a.length); a.forEach((x, i) => b.writeUInt32LE(x, 4 * i)); return b; };
  fs.writeFileSync(p, Buffer.concat([u(0x46546c67, 2, 28 + j.length + at, j.length, 0x4e4f534a), j, u(at, 0x004e4942), ...out])); done++;
}
console.log('풀어 쓴 파일', done);
