// 네온 도시 미리 보기의 그리는 양을 시점별로 잰다: 그리기 호출 수·삼각형 수(반사 포함)와 한 장 걸린 시간(gl.finish 까지, 이 컴퓨터 기준이라 앞뒤 비교용).
// 존재 이유: 도시를 고칠 때마다 무거워졌는지 숫자로 본다. 쓰는 법: 미리 보기 폴더에서 서버를 띄우고 node scripts/qa/neon_perf.cjs [주소] [neon|new] [three 폴더] [스크린샷 폴더]
const { chromium } = require('playwright');
(async () => {
  const [url = 'http://localhost:8124/index.html', city = 'neon', three, shots] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 960, height: 540 } }), er = [];
  p.on('pageerror', (e) => er.push('' + e)); p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && er.push(m.text()));
  if (three) await p.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({ path: three + '/' + r.request().url().split('three@0.170.0/')[1], contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await p.goto(url + '#' + city); await p.waitForFunction("document.querySelector('#msg').hidden && window.__nv", null, { timeout: 120000 }); await p.waitForFunction(() => !__nv.props || __nv.props.nearMat, null, { timeout: 60000 }).catch(() => 0);
  await p.evaluate(() => { document.querySelector('#bPanel').click(); });
  for (const c of ['walk', 'market', 'street', 'hero', 'aerial']) {
    const r = await p.evaluate(async (c) => {
      document.querySelector(`[data-cam="${c}"]`).click(); const n = window.__nv, R = n.renderer, gl = R.getContext(); R.setAnimationLoop(null); R.info.autoReset = false;
      const px = new Uint8Array(4), one = () => { R.info.reset(); const t = performance.now(); n.frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
      one(); one(); let ms = 0, calls = 0, tri = 0; for (let i = 0; i < 6; i++) { ms += one() / 6; calls += R.info.render.calls / 6; tri += R.info.render.triangles / 6; } const o = { calls: Math.round(calls), tri, ms: Math.round(ms), tex: R.info.memory.textures };      // 반사는 두 장면에 한 번이라 여섯 장의 평균으로 본다
      return o;
    }, c);
    console.log(c.padEnd(7), 'calls', String(r.calls).padStart(5), ' tri', (r.tri / 1e6).toFixed(2) + 'M', ' ms', r.ms);
    if (shots) { await p.evaluate(() => { window.__nv.frame(); }); await p.screenshot({ path: `${shots}/perf_${city}_${c}.png`, timeout: 180000 }); }
  }
  console.log('오류', er.slice(0, 4)); await b.close();
})();
