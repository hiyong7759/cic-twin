// 가까이 온 행인·차·물건의 정교한 모형(preview/*_near.bin)을 내려받기 좋게 다시 싼다. 잃는 것은 없다.
// 왜: 점 순서가 들쭉날쭉해 gzip 이 잘 안 먹었다. 점을 쓰는 순서대로 다시 줄 세우고, 앞 점과의 차이만 위·아래 바이트로 나눠 적는다. 화면(city_look.js 의 nearHead)이 도로 편다.
// build_near.py 가 끝에 부른다. 따로: node pack_near.mjs preview/crowd_near.bin …   (meshoptimizer 필요, MESHOPT 는 pack_web.mjs 와 같다)
import fs from 'node:fs'; import zlib from 'node:zlib'; import { pathToFileURL } from 'node:url';
const { MeshoptEncoder: E, MeshoptSimplifier: Z } = await import(process.env.MESHOPT ? pathToFileURL(process.env.MESHOPT + '/index.module.js').href : 'meshoptimizer'); await E.ready; await Z.ready; Z.useExperimentalFeatures = true;
const MID = { man: [2600, 300], stall: [4600, 900], stall_wear: [6000, 1100], moto: [2400, 420], vending: [1500, 420], dumpster: [2200, 320], kiosk: [684, 260], bags1: [1100, 160], bags2: [1100, 160], bags3: [1100, 160], barrier: [700, 160], cone: [300, 80], hydrant: [520, 120], bench: [600, 120], powerbox: [700, 140], bollard: [340, 80], post: [620, 70] };      // 종류마다 중간 판·먼 판의 삼각형 수
const gz = (b) => zlib.gzipSync(b, { level: 9 });
for (const f of process.argv.slice(2)) {
  const src = fs.readFileSync(f), raw = Buffer.from(zlib.gunzipSync(src)), n = raw.readUInt32LE(0), h = JSON.parse(raw.subarray(4, 4 + n)), D0 = Buffer.from(raw.subarray(4 + n)); let D = D0; if (h.z) { console.log(f, '이미 싼 것'); continue; } const z = [];
  const code = (o, cnt, by, strides) => {      // 여러 간격(앞 점·앞 장)으로 차이를 내 보고 가장 잘 줄어드는 것을 쓴다
    let best = null; for (const st of strides) {
      const q = Buffer.alloc(cnt * by), W = by === 2 ? 65536 : 256, at = (i) => by === 2 ? D.readUInt16LE(o + i * 2) : D[o + i]; for (let i = 0; i < cnt; i++) { let d = (at(i) - (i >= st ? at(i - st) : 0) + W) % W; d = d < W / 2 ? d * 2 : (W - d) * 2 - 1; if (by === 2) { q[i] = d & 255; q[cnt + i] = d >> 8; } else q[i] = d; }
      const s = gz(q).length; if (!best || s < best.s) best = { s, q, st };
    } best.q.copy(D, o); z.push([o, cnt, by, best.st]);
  };
  for (const k of Object.values(h.kinds)) for (const e of k.kit ? [k.kit, k.glass].filter(Boolean) : [k]) {
    const P = (v) => Array.isArray(v) ? v[0] : v, m = e.n, t = e.t ?? e.ix[1], I = new Uint32Array(t), io = P(e.ix); for (let i = 0; i < t; i++) I[i] = D.readUInt16LE(io + i * 2);
    const [map, used] = E.reorderMesh(I, true, true); let x = used; for (let i = 0; i < m; i++) if (map[i] === 0xffffffff || map[i] === undefined) map[i] = x++; for (let i = 0; i < t; i++) D.writeUInt16LE(I[i], io + i * 2);
    const move = (o, el) => { const s = Buffer.from(D.subarray(o, o + m * el)); for (let i = 0; i < m; i++) s.copy(D, o + map[i] * el, i * el, i * el + el); };
    move(P(e.q), 6); move(P(e.nr), 3); if (e.c) move(P(e.c), 1); if (e.uv) move(P(e.uv), 4); if (e.ao !== undefined) move(P(e.ao), 1); if (e.o) for (let a = 0; a < h.frames; a++) move(P(e.o) + a * m * 3, 3);
    if (e.uv || e.cols) {      // 거리 물건과 행인: 점은 함께 쓰고 삼각형 목록만 짧은 중간 판(14~70 m)과 먼 판을 더 담는다. 단순한 모형으로 갑자기 바뀌어 보이지 않게
      const V = new Float32Array(m * 3), A = new Float32Array(m * 6), nm = Object.keys(h.kinds).find((q) => h.kinds[q] === k), man = !e.uv, [w1, w2] = man ? MID.man : MID[nm] || MID.stall;
      for (let i = 0; i < m; i++) { for (let c = 0; c < 3; c++) { V[i * 3 + c] = D.readUInt16LE(P(e.q) + (i * 3 + c) * 2) / 65535; A[i * 6 + c] = D.readInt8(P(e.nr) + i * 3 + c) / 127; } if (man) { const q = D[P(e.c) + i]; for (let c = 0; c < 3; c++) A[i * 6 + 3 + c] = (q * [0.618, 0.414, 0.732][c]) % 1; } else { A[i * 6 + 3] = D.readUInt16LE(P(e.uv) + i * 4) / 65535; A[i * 6 + 4] = D.readUInt16LE(P(e.uv) + i * 4 + 2) / 65535; A[i * 6 + 5] = D[P(e.ao) + i] / 255; } }
      const wt = man ? [0.05, 0.05, 0.05, 0.3, 0.3, 0.3] : [0.15, 0.15, 0.15, 3, 3, 0.1]; let idx = I;
      for (const [key, want] of [['mid', w1], ['far', w2]]) {
        let [q, err] = Z.simplifyWithAttributes(idx, V, 3, A, 6, wt, null, want * 3, 0.06, ['Prune']); if (q.length > want * 3.9) [q, err] = Z.simplifyWithAttributes(idx, V, 3, A, 6, wt.map((v) => v / 5), null, want * 3, 0.2, ['Prune']);
        idx = q; const o = D.length, u = Buffer.alloc((q.length * 2 + 3) & ~3); q.forEach((v, i) => u.writeUInt16LE(v, i * 2)); D = Buffer.concat([D, u]); e[key] = [o, q.length]; code(o, q.length, 2, [1, 3]); console.log(' ', nm, key, t / 3, '→', q.length / 3, '어긋남', err.toFixed(3));
      }
    }
    code(P(e.q), m * 3, 2, [3]); code(P(e.nr), m * 3, 1, [3]); if (e.uv) code(P(e.uv), m * 2, 2, [2]); if (e.ao !== undefined) code(P(e.ao), m, 1, [1]); if (e.o) code(P(e.o), h.frames * m * 3, 1, [3, m * 3]); code(io, t, 2, [1, 3]);
  }
  h.z = z; let js = Buffer.from(JSON.stringify(h)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]); const L = Buffer.alloc(4); L.writeUInt32LE(js.length); const out = gz(Buffer.concat([L, js, D])); out[9] = 255; fs.writeFileSync(f, out); console.log(f, src.length / 1024 | 0, '→', out.length / 1024 | 0, 'KB');
}
