// 휴대폰 속도 재기: 네온시티의 다섯 자리를 저절로 돌며 초당 몇 장을 그리는지 재서 한 화면에 크게 보인다.
// 존재 이유: 이 도시를 만드는 서버에는 휴대폰이 없다. 사람이 자기 휴대폰으로 주소만 열면 숫자가 나오게 해, 실제 기기에서 쓸 만한지 확인한다.
// 바뀌는 정보: 잰 값은 화면에만 보이고 어디로도 보내지 않는다. 재다가 꺼졌는지 알려고 이 기기에만 「재는 중이던 자리」를 적어 둔다
const KEY = 'nv_measure', $ = (s) => document.querySelector(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const AUTO = location.hash === '#phone';      // 이 주소로 열면 누르지 않아도 잰다
const SPOTS = [['walk', '가게 앞'], ['market', '야시장'], ['street', '거리 눈높이'], ['hero', '옥상'], ['aerial', '위에서'], ['walk', '가게 앞 다시']];      // 마지막에 처음 자리를 또 재서, 뜨거워져 느려지는지 본다
const SETTLE = 12000, SKIP = 1500, SPAN = 5000;      // 화질 자동 조절이 자리 잡는 시간, 시점을 옮긴 뒤 버리는 시간, 재는 시간. 휴대폰 화면이 저절로 꺼지기 전에 끝나게 모두 51초(근거 없음, 임의 값)
const mark = { get() { try { return localStorage.getItem(KEY); } catch { return null; } }, set(v) { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* 저장을 막은 기기 */ } } };
const died = mark.get(); mark.set(''); let lost = false, busy = false, box = null;
addEventListener('pagehide', () => { if (!lost) mark.set(''); });      // 스스로 닫은 것은 꺼진 것이 아니다. 메모리가 모자라 꺼질 때는 이 신호가 오지 않는다
if (AUTO && !died) mark.set('불러오는 중');

const row = (tag, text, css = '') => { const e = document.createElement(tag); e.textContent = text; e.style.cssText = css; return e; };
function show(...kids) {
  if (!box) { box = document.createElement('div'); box.id = 'meas'; box.setAttribute('role', 'status'); box.style.cssText = 'position:fixed;z-index:9;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));max-width:460px;margin:auto;padding:14px 16px;box-sizing:border-box;background:rgba(6,9,10,.92);border:1px solid #2f3d3e;border-radius:8px;font-size:15px;max-height:80vh;overflow:auto'; document.body.append(box); }
  box.replaceChildren(...kids);
}
const button = (text, fn) => { const b = row('button', text, 'margin:12px 8px 0 0;min-height:44px;font-size:15px'); b.addEventListener('click', () => fn(b)); return b; };

// 한 자리: 장면 사이 시간을 모아 초당 장수와 가장 느린 5% 를 낸다. 도중에 화면을 가렸으면 그 자리를 처음부터 다시 잰다
async function spot() {
  for (;;) {
    while (document.hidden) await wait(300);
    let hid = false; const onHide = () => { hid = true; }; document.addEventListener('visibilitychange', onHide); await wait(SKIP);
    const d = []; let last = 0, run = true; const step = (t) => { if (last) d.push(t - last); last = t; if (run) requestAnimationFrame(step); }; requestAnimationFrame(step);
    await wait(SPAN); for (let i = 0; d.length < 3 && i < 100 && !hid; i++) await wait(200);      // 1초에 한 장도 못 그리는 기기도 세 장은 모은다
    run = false; document.removeEventListener('visibilitychange', onHide); if (hid) continue;
    const s = [...d].sort((a, b) => a - b), sum = d.reduce((a, b) => a + b, 0); return { fps: d.length * 1000 / sum, slow: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] };
  }
}
// 말로 옮기는 기준은 화질 자동 조절(city_look.js 의 AutoRes)과 같다: 38장 아래면 화질을 낮추기 시작하고, 24장 아래면 빛 번짐까지 끈다
const word = (f) => f >= 38 ? '부드러움' : f >= 24 ? '쓸 만함' : '느림';

export async function measure({ renderer, setView, wet }) {
  if (busy) return; busy = true; const out = [], say = (t) => show(row('b', t), row('div', '화면을 만지지 말고 그대로 두세요.', 'color:#93a09c;margin-top:4px'));
  let lock = null; try { lock = await navigator.wakeLock.request('screen'); } catch { /* 화면 켜 두기를 막은 기기: 그대로 잰다 */ }
  mark.set(SPOTS[0][1]); setView(SPOTS[0][0]); say('준비하는 중'); await wait(SETTLE);
  for (const [i, [cam, name]] of SPOTS.entries()) { mark.set(name); say(`재는 중 ${i + 1}/${SPOTS.length} · ${name}`); setView(cam); out.push({ name, ...await spot(), res: renderer.getPixelRatio(), wet: wet() }); }
  mark.set(''); lock?.release().catch(() => 0); busy = false;
  const avg = SPOTS.length * 1000 / out.reduce((a, o) => a + 1000 / o.fps, 0), min = out.reduce((a, o) => o.fps < a.fps ? o : a), gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)), dev = `${screen.width}×${screen.height} 화면 ${devicePixelRatio}배 · ${gpu}`;
  const n = (v) => String(Math.round(v)), table = document.createElement('table'); table.style.cssText = 'width:100%;margin-top:10px;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums';
  const line = (cells, tag = 'td') => { const tr = document.createElement('tr'); cells.forEach((c, i) => tr.append(row(tag, c, `padding:3px 0;font-weight:400;text-align:${i ? 'right' : 'left'};${tag === 'th' ? 'color:#93a09c' : ''}`))); table.append(tr); };
  line(['자리', '초당', '멈칫', '해상도', '반사'], 'th'); for (const o of out) line([o.name, n(o.fps) + '장', n(o.slow) + 'ms', o.res.toFixed(1) + '배', o.wet ? '켬' : '끔']);
  const text = [`초당 평균 ${n(avg)}장, 가장 느린 곳 ${n(min.fps)}장(${min.name}) — ${word(avg)}`, ...out.map((o) => `${o.name}: ${n(o.fps)}장, 멈칫 ${n(o.slow)}ms, 해상도 ${o.res.toFixed(1)}배, 반사 ${o.wet ? '켬' : '끔'}`), dev].join('\n');
  window.__nvMeasure = { avg, min: min.fps, out, text };      // 자동 검사용
  show(row('div', `초당 평균 ${n(avg)}장 · ${word(avg)}`, 'font-size:24px;font-weight:700;color:#f4d53c'), row('div', `가장 느린 곳 ${n(min.fps)}장 (${min.name})`, 'font-size:18px;margin-top:2px'), table, row('div', dev, 'margin-top:8px;color:#93a09c;font-size:12px;overflow-wrap:anywhere'),
    button('결과 복사', async (b) => { try { await navigator.clipboard.writeText(text); b.textContent = '복사함'; } catch { b.textContent = '복사가 막혔습니다'; } }), button('다시 재기', () => measure({ renderer, setView, wet })), button('닫기', () => { box.remove(); box = null; }));
}
// 다 불러온 뒤 한 번 부른다. 지난번에 재다가 꺼졌으면 또 꺼지지 않게 바로 재지 않고 먼저 알린다
export function begin(o) {
  o.renderer.domElement.addEventListener('webglcontextlost', () => { if (busy) { lost = true; show(row('b', '그래픽 메모리가 모자라 화면이 끊겼습니다')); } });
  if (died) show(row('b', `지난번에 재다가 꺼졌습니다 (${died})`, 'font-size:18px'), row('div', '이 문장을 그대로 알려 주면 됩니다.', 'color:#93a09c;margin-top:4px'), button('다시 재기', () => measure(o)), button('닫기', () => { box.remove(); box = null; }));
  else if (AUTO) measure(o);
}
