// 효과음(소리). 파일을 쓰지 않고 브라우저 WebAudio 로 그 자리에서 만든다 — 저작권 걱정 없고 용량 0.
// 존재 이유: 소리가 없으면 때리고 맞는 손맛이 반으로 줄어든다(PoE2 와 가장 큰 차이 중 하나). 화면 효과(fx)와 같은 때에 울린다.
// 바뀌는 정보: 켬/끔과 소리 크기만 이 브라우저 저장소(localStorage)에 둔다. 보안·개인정보: 해당 없음(바깥으로 나가는 것 없음).
let ac = null, master = null, last = {};
let on = (() => { try { return localStorage.getItem('dungeon.sfx') !== '0'; } catch { return true; } })();
export const sfxOn = () => on;
let vol = (() => { try { const v = parseFloat(localStorage.getItem('dungeon.vol')); return v >= 0 && v <= 1 ? v : 1; } catch { return 1; } })();   // 소리 크기 0~1(PoE2 옵션의 음량 막대)
export const sfxVol = () => vol;
export function setVol(v) { vol = Math.max(0, Math.min(1, v)); try { localStorage.setItem('dungeon.vol', String(vol)); } catch {} if (master) master.gain.value = 0.35 * vol; }
export function setSfx(v) { on = !!v; try { localStorage.setItem('dungeon.sfx', v ? '1' : '0'); } catch {} }
function ready() {
  if (!on) return false;
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; ac = new A(); master = ac.createGain(); master.gain.value = 0.35 * vol; master.connect(ac.destination); }
  if (ac.state === 'suspended') ac.resume();   // 브라우저는 첫 누름 뒤에야 소리를 허락한다
  return ac.state !== 'closed';
}
// 한 소리: 높낮이가 변하는 파형(+ 선택적 잡음). 같은 소리는 gap 초 안에 겹쳐 울리지 않게 한다(무리 전투에서 시끄럽지 않게)
function tone(name, gap, { f0, f1 = f0, d = 0.1, type = 'sine', v = 0.5, noise = 0, delay = 0 }) {
  if (!ready()) return;
  const t = ac.currentTime + delay;
  if (t - (last[name] || -9) < gap) return; last[name] = t;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d); g.connect(master);
  if (f0) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(g); o.start(t); o.stop(t + d + 0.02); }
  if (noise) {
    const n = Math.floor(ac.sampleRate * d), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0); for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ac.createBufferSource(); s.buffer = buf; const ng = ac.createGain(); ng.gain.value = noise; s.connect(ng); ng.connect(g); s.start(t);
  }
}
export const SFX = {
  shot: () => tone('shot', 0.07, { f0: 900, f1: 380, d: 0.09, type: 'square', v: 0.16 }),
  skill: () => tone('skill', 0.1, { f0: 300, f1: 90, d: 0.22, type: 'sawtooth', v: 0.22, noise: 0.25 }),
  hit: () => tone('hit', 0.05, { f0: 220, f1: 110, d: 0.07, type: 'triangle', v: 0.3, noise: 0.35 }),
  hurt: () => tone('hurt', 0.25, { f0: 120, f1: 45, d: 0.28, type: 'sine', v: 0.7, noise: 0.3 }),
  roll: () => tone('roll', 0.2, { f0: 0, d: 0.22, v: 0.4, noise: 0.5 }),
  flask: () => { tone('flask', 0.3, { f0: 330, f1: 520, d: 0.12, type: 'sine', v: 0.3 }); tone('flask2', 0.3, { f0: 440, f1: 700, d: 0.14, type: 'sine', v: 0.25, delay: 0.1 }); },
  weak: () => tone('weak', 0.2, { f0: 500, f1: 160, d: 0.3, type: 'sawtooth', v: 0.3 }),
  seal: () => { tone('seal', 0.12, { f0: 520, f1: 1040, d: 0.14, type: 'sine', v: 0.32 }); tone('seal2', 0.12, { f0: 780, f1: 1560, d: 0.2, type: 'sine', v: 0.22, delay: 0.08 }); },
  boom: () => tone('boom', 0.2, { f0: 90, f1: 35, d: 0.45, type: 'sine', v: 0.7, noise: 0.45 }),
  loot: () => { tone('loot', 0.3, { f0: 660, f1: 660, d: 0.1, type: 'triangle', v: 0.25 }); tone('loot2', 0.3, { f0: 990, f1: 990, d: 0.18, type: 'triangle', v: 0.25, delay: 0.1 }); },
  boss: () => { tone('boss', 1, { f0: 110, f1: 55, d: 0.9, type: 'sawtooth', v: 0.45 }); tone('boss2', 1, { f0: 165, f1: 82, d: 0.9, type: 'square', v: 0.2 }); },
  bell: () => { for (const [i, f] of [1320, 990, 1320].entries()) tone('bell' + i, 1, { f0: f, f1: f * 0.98, d: 0.9, type: 'sine', v: 0.4, delay: i * 0.16 }); },   // 90초 폭주를 버틴 종소리
  dead: () => tone('dead', 1, { f0: 220, f1: 40, d: 1.0, type: 'sawtooth', v: 0.5 }),
  ult: () => { tone('ult1', 0.3, { f0: 140, f1: 60, d: 0.5, type: 'sawtooth', v: 0.45, noise: 0.35 }); tone('ult2', 0.3, { f0: 700, f1: 1400, d: 0.25, type: 'sine', v: 0.25, delay: 0.05 }); },   // 직업 스킬 궁극(SKL-14 Ⅳ)
  // 장비 떨어짐 — 등급마다 다른 소리(PoE2 처럼 귀로 먼저 좋은 물건을 안다): 일반은 작은 똑, 희귀는 높게 세 번 울림
  dropLow: () => tone('dropLow', 0.15, { f0: 520, f1: 480, d: 0.06, type: 'triangle', v: 0.14 }),
  rare: () => { tone('rare1', 0.4, { f0: 880, f1: 880, d: 0.12, type: 'triangle', v: 0.3 }); tone('rare2', 0.4, { f0: 1175, f1: 1175, d: 0.14, type: 'triangle', v: 0.28, delay: 0.09 }); tone('rare3', 0.4, { f0: 1568, f1: 1568, d: 0.28, type: 'sine', v: 0.3, delay: 0.18 }); },
  ui: () => tone('ui', 0.05, { f0: 700, f1: 700, d: 0.04, type: 'square', v: 0.1 }),
};
