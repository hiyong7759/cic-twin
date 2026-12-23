// 소리. 파일을 쓰지 않고 브라우저 WebAudio 로 그 자리에서 만든다 — 저작권 걱정 없고 용량 0.
// 존재 이유: 소리가 없으면 때리고 맞는 손맛이 반으로 줄어든다. 전에는 소리 하나가 파형 하나라 전자시계 같았다(사용자 2026-12-23 "사운드도 너무 구리고").
//   그래서 소리마다 세 겹을 쌓는다 — 딱 하는 첫머리(잡음), 몸통(낮게 떨어지는 음), 꼬리(방 울림). 스킬은 모양마다 다른 소리, 봉인은 이어서 할수록 음이 올라간다.
//   90초 폭주에서는 낮은 박자가 깔리고 30초마다 한 겹씩 두꺼워진다(MUSIC).
// 바뀌는 정보: 효과음·음악의 켬/끔과 소리 크기만 이 브라우저 저장소(localStorage)에 둔다. 보안·개인정보: 해당 없음(바깥으로 나가는 것 없음).
let ac = null, main = null, master = null, wet = null, band = null, noiseBuf = null, last = {};
const load = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
let on = load('dungeon.sfx', '1') !== '0', music = load('dungeon.music', '1') !== '0', vol = (() => { const v = parseFloat(load('dungeon.vol', '1')); return v >= 0 && v <= 1 ? v : 1; })();   // vol = 소리 크기 0~1
const LOUD = 0.55;
let mvol = (() => { const v = parseFloat(load('dungeon.mvol', '1')); return v >= 0 && v <= 1 ? v : 1; })();   // 음악만의 크기
let fvol = (() => { const v = parseFloat(load('dungeon.fvol', '1')); return v >= 0 && v <= 1 ? v : 1; })();   // 효과음만의 크기
export const fxVol = () => fvol;
export function setFxVol(v) { fvol = Math.max(0, Math.min(1, v)); save('dungeon.fvol', String(fvol)); if (master) master.gain.value = fvol; }
export const musVol = () => mvol;
export function setMusVol(v) { mvol = Math.max(0, Math.min(1, v)); save('dungeon.mvol', String(mvol)); if (timer) band.gain.setTargetAtTime(0.42 * mvol + 0.0001, ac.currentTime, 0.05); }
export const sfxOn = () => on, sfxVol = () => vol, musicOn = () => music;
export function setVol(v) { vol = Math.max(0, Math.min(1, v)); save('dungeon.vol', String(vol)); if (main) main.gain.value = heard ? LOUD * vol : 0; }
let heard = true, one = false; const mono = () => { if (main) { main.channelCountMode = one ? 'explicit' : 'max'; main.channelCount = one ? 1 : 2; } };
export function setMono(v) { one = !!v; mono(); }                        // 왼쪽·오른쪽을 합쳐 양쪽에 같은 소리
export function setAway(here) { heard = !!here; if (main) main.gain.setTargetAtTime(heard ? LOUD * vol : 0, ac.currentTime, 0.08); }   // 다른 창을 보는 동안 조용히
export function setSfx(v) { on = !!v; save('dungeon.sfx', v ? '1' : '0'); }
export function setMusic(v) { music = !!v; save('dungeon.music', v ? '1' : '0'); if (!v) MUSIC.stop(); }
// 소리 장치를 켜고 울림을 만드는 데 0.1초 남짓 걸린다. 첫 단추를 누르는 순간 하면 화면이 멈칫하므로 불러오는 동안 미리 해 둔다(main.js boot). 소리는 첫 누름 뒤에야 난다
export function prime() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; ac = new A(); const sr = ac.sampleRate;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.knee.value = 10; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.16; lim.connect(ac.destination);   // 여러 소리가 겹쳐도 찢어지지 않게
    main = ac.createGain(); main.gain.value = heard ? LOUD * vol : 0; mono(); main.connect(lim); master = ac.createGain(); master.gain.value = fvol; master.connect(main);
    noiseBuf = ac.createBuffer(1, sr * 2, sr); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const ir = ac.createBuffer(2, sr * 1.3, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const q = i / d.length; lp += ((Math.random() * 2 - 1) - lp) * (0.75 - 0.6 * q); d[i] = lp * (1 - q) ** 3.2; } }
    const rev = ac.createConvolver(); rev.buffer = ir; wet = ac.createGain(); wet.gain.value = 0.5; wet.connect(rev); rev.connect(master);   // 빈 창고의 울림
    band = ac.createGain(); band.gain.value = 0.0001; band.connect(main);
  }
  return true;
}
function ready() {
  if (!prime()) return false;
  if (ac.state === 'suspended') ac.resume();   // 브라우저는 첫 누름 뒤에야 소리를 허락한다
  return ac.state !== 'closed';
}
// 같은 소리가 gap 초 안에 겹쳐 울리지 않게(무리 전투에서 시끄럽지 않게)
const free = (name, gap) => { if (!on || !ready()) return false; const t = ac.currentTime; if (t - (last[name] ?? -9) < gap) return false; last[name] = t; return true; };
const vary = (k = 0.05) => 1 + (Math.random() * 2 - 1) * k;   // 되풀이가 기계 같지 않게 조금씩 다르게
// 봉투: 빠르게 올라 d 초 동안 사라진다. out = 나가는 곳, send = 울림으로 보내는 양
function env(t, v, d, a, out, send, pan) { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(d, a + 0.01)); let o = g; if (pan && ac.createStereoPanner) { o = ac.createStereoPanner(); o.pan.value = pan; g.connect(o); } o.connect(out); if (send) { const s = ac.createGain(); s.gain.value = send; o.connect(s); s.connect(wet); } return g; }
function osc(w, { f0, f1 = f0, d = 0.1, type = 'sine', v = 0.3, a = 0.003, cut = 0, cut1 = cut, q = 0.8, send = 0, pan = 0, det = 0, out = master }) {
  const t = ac.currentTime + w, g = env(t, v, d, a, out, send, pan); let to = g; if (cut) { to = ac.createBiquadFilter(); to.type = 'lowpass'; to.Q.value = q; to.frequency.setValueAtTime(cut, t); to.frequency.exponentialRampToValueAtTime(Math.max(40, cut1), t + d); to.connect(g); }
  for (const c of det ? [-det, det] : [0]) { const o = ac.createOscillator(); o.type = type; o.detune.value = c; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(to); o.start(t); o.stop(t + d + 0.03); }
}
function air(w, { d = 0.1, v = 0.3, a = 0.002, type = 'bandpass', f0 = 1500, f1 = f0, mid = 0, q = 1, send = 0, pan = 0, out = master }) {
  const t = ac.currentTime + w, s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (mid) { f.frequency.exponentialRampToValueAtTime(mid, t + d * 0.4); f.frequency.exponentialRampToValueAtTime(f1, t + d); } else if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + d); s.connect(f); f.connect(env(t, v, d, a, out, send, pan)); s.start(t, Math.random() * 1.5); s.stop(t + d + 0.03);
}
// 유리 종: 배음이 어긋난 두 음
function chime(w, f, { d = 0.5, v = 0.16, send = 0.5, pan = 0 } = {}) { osc(w, { f0: f, d, v, send, pan }); osc(w, { f0: f * 2.76, d: d * 0.45, v: v * 0.35, send, pan }); osc(w, { f0: f * 5.4, d: d * 0.18, v: v * 0.18, pan }); }
const PENTA = [0, 3, 5, 7, 10], note = (n) => 220 * 2 ** ((Math.floor(n / 5) * 12 + PENTA[((n % 5) + 5) % 5]) / 12);   // 라 단조 다섯 음 — 어떤 순서로 겹쳐도 어울린다
let chain = 0, chainAt = -9;
export const SFX = {
  shot: () => { if (!free('shot', 0.06)) return; const k = vary(0.07); air(0, { d: 0.025, v: 0.16, type: 'highpass', f0: 4500 }); osc(0, { f0: 1150 * k, f1: 240 * k, d: 0.1, type: 'sawtooth', v: 0.1, cut: 5200, cut1: 700, det: 9, send: 0.12 }); osc(0, { f0: 210 * k, f1: 85, d: 0.07, v: 0.2 }); },
  skill: (shape) => { if (free('skill', 0.08)) (CAST[shape] || CAST.둘레)(); },
  hit: () => { if (!free('hit', 0.045)) return; const k = vary(0.12); air(0, { d: 0.05, v: 0.3, f0: 2300 * k, f1: 900, q: 0.8 }); osc(0, { f0: 175 * k, f1: 62, d: 0.09, v: 0.3 }); },
  hurt: () => { if (!free('hurt', 0.25)) return; osc(0, { f0: 130, f1: 38, d: 0.3, v: 0.75 }); osc(0, { f0: 92, f1: 60, d: 0.22, type: 'square', v: 0.16, cut: 900, cut1: 200 }); air(0, { d: 0.16, v: 0.4, type: 'lowpass', f0: 2200, f1: 300, send: 0.2 }); },
  roll: () => { if (free('roll', 0.2)) { air(0, { d: 0.3, v: 0.34, f0: 500, mid: 1900, f1: 350, a: 0.05, q: 1.4, send: 0.1 }); osc(0.2, { f0: 95, f1: 55, d: 0.08, v: 0.25 }); } },
  flask: () => { if (free('flask', 0.3)) for (const [i, f] of [330, 415, 520, 660].entries()) osc(i * 0.055, { f0: f, f1: f * 1.25, d: 0.09, v: 0.16, send: 0.25 }); },
  weak: () => { if (free('weak', 0.15)) { air(0, { d: 0.07, v: 0.3, type: 'highpass', f0: 3000 }); osc(0, { f0: 620, f1: 140, d: 0.24, type: 'sawtooth', v: 0.14, cut: 3000, cut1: 300, det: 14, send: 0.25 }); } },
  // 봉인: 1.3초 안에 이어서 하면 음이 한 계단씩 올라간다 — 한꺼번에 쓸어버리면 저절로 가락이 된다
  seal: () => { if (!on || !ready()) return; const t = ac.currentTime; if (t - chainAt > 1.3) chain = 0; chainAt = t; if (!free('seal', 0.055)) return; const n = Math.min(14, chain++); chime(0, note(n + 5), { d: 0.42, v: 0.15, pan: (n % 3 - 1) * 0.35 }); air(0, { d: 0.09, v: 0.16, f0: 1200, f1: 5200, q: 2 }); osc(0, { f0: 150, f1: 50, d: 0.12, v: 0.26 }); },
  boom: () => { if (free('boom', 0.2)) { osc(0, { f0: 110, f1: 28, d: 0.55, v: 0.8 }); air(0, { d: 0.4, v: 0.5, type: 'lowpass', f0: 3200, f1: 160, send: 0.4 }); air(0, { d: 0.03, v: 0.4, type: 'highpass', f0: 2500 }); } },
  loot: () => { if (free('loot', 0.25)) { chime(0, 659, { d: 0.3, v: 0.13 }); chime(0.08, 988, { d: 0.45, v: 0.13 }); } },
  boss: () => { if (free('boss', 1)) { for (const f of [55, 55.6, 82.4]) osc(0, { f0: f, f1: f * 0.97, d: 1.5, type: 'sawtooth', v: 0.2, a: 0.12, cut: 1400, cut1: 120, send: 0.4 }); air(0, { d: 1.1, v: 0.22, f0: 200, mid: 2600, f1: 200, a: 0.3, send: 0.3 }); osc(0.42, { f0: 85, f1: 27, d: 0.8, v: 0.75 }); } },
  bell: () => { if (free('bell', 1)) { osc(0, { f0: 90, f1: 30, d: 0.8, v: 0.7 }); for (const [i, n] of [5, 8, 10, 13, 15].entries()) chime(i * 0.1, note(n), { d: 1.6, v: 0.16, send: 0.8, pan: (i - 2) * 0.3 }); } },   // 90초 폭주를 버틴 종소리
  dead: () => { if (free('dead', 1)) { osc(0, { f0: 240, f1: 32, d: 1.4, type: 'sawtooth', v: 0.3, cut: 2400, cut1: 90, det: 18, send: 0.5 }); osc(0, { f0: 80, f1: 26, d: 1, v: 0.6 }); } },
  ult: () => { if (free('ult', 0.3)) { air(0, { d: 0.35, v: 0.3, f0: 300, f1: 6000, a: 0.25, q: 1.6 }); osc(0.12, { f0: 120, f1: 26, d: 0.8, v: 0.85 }); for (const f of [220, 330, 440]) osc(0.12, { f0: f, f1: f * 0.5, d: 0.6, type: 'sawtooth', v: 0.1, cut: 4500, cut1: 300, det: 12, send: 0.5 }); air(0.12, { d: 0.5, v: 0.4, type: 'lowpass', f0: 5000, f1: 200, send: 0.5 }); } },   // 직업 스킬 궁극(SKL-14 Ⅳ)
  // 장비 떨어짐 — 등급마다 다른 소리(귀로 먼저 좋은 물건을 안다): 일반은 작은 똑, 희귀는 높게 세 번 울림
  dropLow: () => { if (free('dropLow', 0.15)) { osc(0, { f0: 340, f1: 210, d: 0.06, v: 0.14 }); air(0, { d: 0.02, v: 0.1, type: 'highpass', f0: 3500 }); } },
  rare: () => { if (free('rare', 0.4)) for (const [i, f] of [880, 1175, 1568, 2093].entries()) chime(i * 0.08, f, { d: 0.9, v: 0.13, send: 0.8 }); },
  ui: () => { if (free('ui', 0.04)) { osc(0, { f0: 1250, f1: 1000, d: 0.035, v: 0.07 }); air(0, { d: 0.012, v: 0.07, type: 'highpass', f0: 5000 }); } },
  no: () => { if (free('no', 0.25)) { osc(0, { f0: 190, f1: 150, d: 0.07, type: 'square', v: 0.09, cut: 900, cut1: 400 }); osc(0.09, { f0: 160, f1: 120, d: 0.09, type: 'square', v: 0.09, cut: 800, cut1: 300 }); } },   // 안 된다: 짧고 낮게 두 번
  deal: (i) => { if (free('deal' + i, 0.2)) { air(i * 0.09, { d: 0.16, v: 0.22, f0: 900, mid: 4200, f1: 1200, a: 0.02, q: 1.2, pan: (i - 1) * 0.5 }); chime(i * 0.09 + 0.13, note(5 + i * 2), { d: 0.5, v: 0.1, pan: (i - 1) * 0.5 }); } },   // 카드가 뒤집히며 들어온다
  pick: () => { if (free('pick', 0.3)) { air(0, { d: 0.42, v: 0.26, f0: 400, f1: 7000, a: 0.34, q: 1.4, send: 0.3 }); for (const [i, n] of [5, 7, 10, 12].entries()) chime(i * 0.05, note(n), { d: 0.7, v: 0.12, send: 0.6 }); } },   // 고른 순간 → 420 ms 뒤 grow 가 이어받는다
  grow: () => { if (free('grow', 0.3)) { osc(0, { f0: 130, f1: 30, d: 0.7, v: 0.8 }); air(0, { d: 0.45, v: 0.35, type: 'lowpass', f0: 6000, f1: 200, send: 0.5 }); for (const f of [220, 277, 330]) osc(0, { f0: f, d: 0.7, type: 'sawtooth', v: 0.07, cut: 5000, cut1: 400, det: 10, send: 0.5 }); } },
  pack: () => { if (free('pack', 0.5)) { osc(0, { f0: 70, f1: 45, d: 0.35, type: 'square', v: 0.1, cut: 500, cut1: 120, send: 0.3 }); air(0, { d: 0.2, v: 0.1, f0: 500, f1: 180, send: 0.2 }); } },   // 문이 열리고 한 떼가 들어온다
  // 보상: 내려앉기 → 모으기(0.8초) → 터짐(등급이 높을수록 화음이 두껍다) → 제목·수·물건
  land: () => { if (free('land', 0.3)) { osc(0, { f0: 95, f1: 27, d: 0.6, v: 0.9 }); air(0, { d: 0.25, v: 0.45, type: 'lowpass', f0: 2600, f1: 150, send: 0.4 }); for (const f of [523, 787, 1190]) osc(0, { f0: f, d: 0.35, type: 'triangle', v: 0.06, send: 0.5 }); } },
  charge: () => { if (free('charge', 0.5)) { osc(0, { f0: 70, f1: 420, d: 0.82, type: 'sawtooth', v: 0.2, a: 0.7, cut: 400, cut1: 5200, det: 12, send: 0.3 }); air(0, { d: 0.82, v: 0.34, f0: 300, f1: 7000, a: 0.72, q: 1.6, send: 0.3 }); for (let i = 0; i < 9; i++) osc(0.8 * (1 - (1 - i / 9) ** 1.8), { f0: 180 + i * 22, f1: 90, d: 0.06, type: 'square', v: 0.07, cut: 1400 }); } },
  burst: (g) => { if (free('burst', 0.5)) { osc(0, { f0: 130, f1: 24, d: 1, v: 0.95 }); air(0, { d: 0.7, v: 0.55, type: 'lowpass', f0: 7000, f1: 200, send: 0.6 }); air(0, { d: 0.04, v: 0.5, type: 'highpass', f0: 2500 }); [220, 277.2, 329.6, 440, ...(g > 0 ? [554.4, 659.3] : []), ...(g > 1 ? [880, 1108.7] : [])].forEach((f, i) => osc(0.02, { f0: f, d: 1.5, type: 'sawtooth', v: 0.075, a: 0.01, cut: 6500, cut1: 500, det: 9, send: 0.6, pan: (i % 3 - 1) * 0.4 })); for (let i = 0; i < 12; i++) chime(0.12 + i * 0.055, 880 * 2 ** ([0, 4, 7, 12][i % 4] / 12) * (1 + (i >> 2) * 0.5), { d: 0.5, v: 0.05, send: 0.7, pan: Math.sin(i * 2) * 0.6 }); } },
  slam: () => { if (free('slam', 0.3)) { osc(0, { f0: 120, f1: 30, d: 0.5, v: 0.8 }); air(0, { d: 0.2, v: 0.4, type: 'lowpass', f0: 5000, f1: 300, send: 0.4 }); for (const f of [220, 330, 440, 554.4]) osc(0, { f0: f, d: 0.7, type: 'sawtooth', v: 0.07, cut: 4500, cut1: 700, det: 8, send: 0.5 }); } },
  count: (k) => { if (free('count', 0.035)) osc(0, { f0: 620 + k * 700, d: 0.03, type: 'triangle', v: 0.1 }); },
  coin: () => { if (free('coin', 0.05)) { const k = vary(0.03); chime(0, 1319 * k, { d: 0.12, v: 0.09, send: 0.2 }); chime(0.055, 1760 * k, { d: 0.3, v: 0.1, send: 0.3 }); } },
  token: (i) => { if (free('token', 0.1)) { osc(0, { f0: 160, f1: 60, d: 0.12, v: 0.4 }); for (const [j, q] of [0, 4, 7].entries()) chime(j * 0.045, 660 * 2 ** ((q + i * 2) / 12), { d: 0.4, v: 0.1, send: 0.4 }); } },
  stamp: () => { if (free('stamp', 0.2)) { osc(0, { f0: 210, f1: 45, d: 0.16, v: 0.75 }); air(0, { d: 0.07, v: 0.45, f0: 1800, f1: 700, send: 0.2 }); chime(0.05, 1760, { d: 0.6, v: 0.1, send: 0.6 }); } },
  prize: (g) => { if (free('prize', 0.4)) { osc(0, { f0: 110, f1: 28, d: 0.8, v: 0.85 }); air(0, { d: 0.4, v: 0.3, f0: 800, f1: 7000, a: 0.05, q: 1.2, send: 0.5 }); [[440, 554.4, 659.3], [440, 554.4, 659.3, 880], [554.4, 659.3, 880, 1108.7, 1318.5]][g].forEach((f, i) => { osc(i * 0.07, { f0: f, d: 0.9, type: 'sawtooth', v: 0.09, cut: 5000, cut1: 900, det: 7, send: 0.6 }); chime(i * 0.07, f * 2, { d: 1.2, v: 0.09, send: 0.8 }); }); } },
  menuOk: () => { if (free('ui', 0.04)) { osc(0, { f0: 620, f1: 930, d: 0.09, v: 0.12, type: 'triangle', send: 0.25 }); osc(0.045, { f0: 1240, d: 0.12, v: 0.07, send: 0.4 }); air(0, { d: 0.015, v: 0.09, type: 'highpass', f0: 4000 }); } },
  panel: (open) => { if (free('panel', 0.08)) air(0, { d: 0.12, v: 0.14, f0: open ? 700 : 2600, f1: open ? 3000 : 600, a: 0.02, q: 1.3 }); },
  tick: (n) => { if (free('tick', 0.5)) osc(0, { f0: n <= 3 ? 1320 : 990, d: 0.09, type: 'triangle', v: 0.16, send: 0.3 }); },   // 끝 10초 초읽기
};
const CAST = {
  둘레: () => { air(0, { d: 0.34, v: 0.42, f0: 500, mid: 3600, f1: 600, a: 0.03, q: 1.5, send: 0.2, pan: -0.3 }); air(0.05, { d: 0.3, v: 0.3, f0: 700, mid: 5000, f1: 900, a: 0.03, q: 2.2, pan: 0.3 }); osc(0, { f0: 190, f1: 55, d: 0.24, v: 0.45 }); osc(0, { f0: 1500, f1: 480, d: 0.26, type: 'triangle', v: 0.07, send: 0.5 }); },   // 칼바람
  관통: () => { osc(0, { f0: 1700, f1: 130, d: 0.38, type: 'sawtooth', v: 0.17, cut: 7000, cut1: 400, det: 16, send: 0.4 }); air(0, { d: 0.4, v: 0.3, f0: 3000, f1: 350, q: 0.9, send: 0.25 }); osc(0, { f0: 160, f1: 42, d: 0.3, v: 0.55 }); },   // 물결이 뻗는다
  장판: () => { osc(0, { f0: 110, f1: 165, d: 0.45, type: 'sawtooth', v: 0.12, cut: 500, cut1: 2600, det: 10, send: 0.4 }); chime(0.02, 523, { d: 0.6, v: 0.11 }); chime(0.1, 784, { d: 0.6, v: 0.1 }); osc(0, { f0: 120, f1: 48, d: 0.2, v: 0.4 }); },   // 무늬가 켜진다
  밀침: () => { osc(0, { f0: 145, f1: 28, d: 0.6, v: 0.85 }); air(0, { d: 0.32, v: 0.5, type: 'lowpass', f0: 4500, f1: 180, send: 0.4 }); osc(0, { f0: 420, f1: 105, d: 0.22, type: 'square', v: 0.09, cut: 2500, cut1: 300, send: 0.4 }); },   // 빛 벽이 밀어낸다
};
CAST.덮어쓰기 = () => SFX.ult();
// 폭주 박자: 128 박, 라 단조. level 0 = 북과 낮은 음, 1 = 잔박자, 2 = 가락까지. 0.1초 앞까지 미리 적어 두는 방식이라 화면이 바빠도 박자가 흔들리지 않는다
let beatT = 0, step = 0, timer = 0, level = 0; const STEP = 60 / 128 / 4, BASS = [0, 0, 0, 0, -4, -4, -2, -2];
function schedule() {
  if (!ac || ac.state !== 'running') return; const now = ac.currentTime; if (beatT < now - 0.2) beatT = now + 0.05;
  for (; beatT < now + 0.12; beatT += STEP, step++) {
    const w = Math.max(0, beatT - now), q = step % 16, root = 55 * 2 ** (BASS[Math.floor(step / 16) % 8] / 12);
    if (q % 4 === 0) { osc(w, { f0: 150, f1: 42, d: 0.2, v: 0.62, out: band }); air(w, { d: 0.012, v: 0.12, type: 'highpass', f0: 3000, out: band }); }
    if (q % 4 === 2 || (level > 1 && q % 2)) osc(w, { f0: root * (q % 8 === 6 ? 2 : 1), d: 0.13, type: 'sawtooth', v: 0.26, cut: 380 + level * 260, cut1: 120, q: 4, det: 6, out: band }); else if (q % 4 !== 0) osc(w, { f0: root, d: 0.1, type: 'sawtooth', v: 0.15, cut: 300, cut1: 110, q: 3, out: band });
    if (level > 0 && q % 2 === 0) air(w, { d: q % 4 === 2 ? 0.07 : 0.025, v: q % 4 === 2 ? 0.1 : 0.05, type: 'highpass', f0: 7500, out: band }); if (level > 0 && (q === 4 || q === 12)) air(w, { d: 0.14, v: 0.2, f0: 1900, q: 0.7, out: band, send: 0.12 });
    if (level > 1 && [0, 3, 6, 10, 13].includes(q)) osc(w, { f0: root * 8 * 2 ** (PENTA[(step * 3 + Math.floor(step / 16)) % 5] / 12), d: 0.16, type: 'triangle', v: 0.09, send: 0.3, out: band });
  }
}
export const MUSIC = {
  playing: () => !!timer,
  start() { if (!music || timer || !ready()) return; step = 0; beatT = ac.currentTime + 0.05; band.gain.cancelScheduledValues(0); band.gain.setTargetAtTime(0.42 * mvol + 0.0001, ac.currentTime, 0.4); timer = setInterval(schedule, 30); },
  stop() { if (!timer) return; clearInterval(timer); timer = 0; band.gain.setTargetAtTime(0.0001, ac.currentTime, 0.15); },
  level(n) { level = n; },
  duck(v) { if (timer) band.gain.setTargetAtTime((v ? 0.13 : 0.42) * mvol + 0.0001, ac.currentTime, 0.12); },   // 카드를 고르는 동안은 작게
};
