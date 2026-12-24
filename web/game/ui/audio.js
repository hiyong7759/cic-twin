// 소리 — 배경 음악과 효과음을 그 자리에서 만들어 낸다(음원 파일 없음 → 저작권·용량 걱정이 없다).
// 왜: 누름·완공·배수마다 소리가 달라야 손맛이 나고, 콤보가 쌓일수록 음이 올라가야 「커진다」가 들린다(SCN-08).
// 크기는 이 기기에만 적어 둔다. 게임 계산과 무관하다.
const KEY = "cic-sim-sound";
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// 네 마디 화음(장조). 마디마다 [밑음, 화음…]
const SONG = [[48, 60, 64, 67, 71], [45, 57, 60, 64, 67], [41, 57, 60, 65, 69], [43, 59, 62, 65, 67], [48, 60, 64, 67, 74], [40, 55, 59, 64, 67], [41, 57, 60, 65, 72], [43, 59, 62, 67, 71]];
const TUNE = [76, 0, 79, 0, 84, 83, 79, 0, 76, 0, 72, 74, 76, 0, 0, 0, 77, 0, 81, 0, 84, 81, 77, 0, 74, 0, 79, 77, 74, 0, 0, 0, 79, 0, 76, 0, 72, 0, 74, 76, 71, 0, 76, 0, 79, 0, 76, 0, 77, 0, 76, 74, 72, 0, 69, 0, 74, 0, 71, 0, 67, 0, 0, 0];
export function createAudio() {
  let set = { music: 0.45, sfx: 0.7, mute: false };
  try { Object.assign(set, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { /* 저장을 막은 브라우저 */ }
  let ac = null, mBus, sBus, noise, timer = 0, step = 0, next = 0, mood = 0;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* 위와 같음 */ } };
  function start() {
    if (ac) { if (ac.state === "suspended") ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
    mBus = ac.createGain(); sBus = ac.createGain(); mBus.connect(comp); sBus.connect(comp);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    level(); next = ac.currentTime + 0.1; timer = setInterval(plan, 60);
  }
  function level() { if (ac) { mBus.gain.setTargetAtTime(set.mute ? 0 : set.music * 0.5, ac.currentTime, 0.08); sBus.gain.setTargetAtTime(set.mute ? 0 : set.sfx, ac.currentTime, 0.02); } }
  function note(bus, f, t, d, v, type = "triangle", cut = 0, slide = 0) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    let out = g; if (cut) { const fl = ac.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = cut; g.connect(fl); out = fl; }
    o.connect(g); out.connect(bus); o.start(t); o.stop(t + d + 0.03);
  }
  function hiss(bus, t, d, v, type, freq) {
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(); s.buffer = noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(f).connect(g).connect(bus); s.start(t, Math.random() * 0.4, d + 0.02);
  }
  // 한 박을 넷으로 나눈 칸마다 다음 소리를 미리 건다
  function plan() {
    if (document.hidden || set.mute || !set.music) { next = Math.max(next, ac.currentTime + 0.1); return; }
    const beat = mood === 2 ? 0.125 : 0.155;
    while (next < ac.currentTime + 0.3) {
      const bar = Math.floor(step / 16) % SONG.length, k = step % 16, c = SONG[bar], t = next + (k % 2 ? beat * 0.12 : 0);
      if (k === 0 || k === 8 || (k === 11 && bar % 2)) note(mBus, midi(c[0] - (k === 11 ? -7 : 0)), t, 0.42, 0.34, "triangle", 420);
      if (k % 4 === 2) for (const n of c.slice(1, 4)) note(mBus, midi(n), t, 0.3, 0.06, "sine", 1800);
      if (k % 2 === 0) note(mBus, midi(c[1 + ((k / 2 + bar) % 4)] + 12), t, 0.26, 0.05, "triangle", 2600);
      const m = TUNE[(step >> 1) % TUNE.length];
      if (mood !== 1 && k % 2 === 0 && m && Math.floor(step / 128) % 2 === 0) note(mBus, midi(m), t, 0.34, 0.07, "sine", 3200);
      if (k === 4 || k === 12) hiss(mBus, t, 0.09, 0.09, "bandpass", 1900);
      if (k % 2 === 0) hiss(mBus, t, 0.03, 0.035, "highpass", 7000);
      if (k === 0 || k === 7 || k === 8) note(mBus, 120, t, 0.13, 0.3, "sine", 0, 0.4);
      next += beat; step++;
    }
  }
  const S = {
    click: (t) => note(sBus, 660, t, 0.06, 0.12, "sine", 0, 1.3), hover: (t) => note(sBus, 900, t, 0.025, 0.03, "sine"),
    pick: (t) => { hiss(sBus, t, 0.07, 0.12, "highpass", 2500); note(sBus, 520, t, 0.08, 0.12, "triangle", 0, 1.5); },
    drop: (t) => { note(sBus, 190, t, 0.14, 0.34, "sine", 0, 0.55); hiss(sBus, t, 0.05, 0.12, "lowpass", 1400); note(sBus, 760, t + 0.05, 0.1, 0.09); },
    undo: (t) => note(sBus, 520, t, 0.12, 0.13, "triangle", 0, 0.6),
    commit: (t) => { [0, 4, 7].forEach((n, i) => note(sBus, midi(72 + n), t + i * 0.06, 0.2, 0.13)); note(sBus, 110, t, 0.2, 0.3, "sine", 0, 0.6); },
    coin: (t) => { note(sBus, midi(83), t, 0.07, 0.1, "square", 3800); note(sBus, midi(88), t + 0.06, 0.28, 0.1, "square", 3800); },
    tick: (t) => note(sBus, 1300, t, 0.02, 0.04, "square", 3000), month: (t) => { note(sBus, 420, t, 0.05, 0.08, "sine", 0, 1.4); hiss(sBus, t, 0.05, 0.05, "highpass", 3000); },
    build: (t) => { hiss(sBus, t, 0.32, 0.34, "lowpass", 700); note(sBus, 85, t, 0.28, 0.4, "sine", 0, 0.5); [0, 4, 7, 12].forEach((n, i) => note(sBus, midi(72 + n), t + 0.12 + i * 0.07, 0.26, 0.11)); },
    warn: (t) => { note(sBus, midi(64), t, 0.18, 0.14, "sawtooth", 1500); note(sBus, midi(60), t + 0.17, 0.32, 0.14, "sawtooth", 1300); },
    shock: (t) => { hiss(sBus, t, 0.7, 0.5, "lowpass", 380); note(sBus, 75, t, 0.7, 0.45, "sawtooth", 300, 0.5); [63, 57].forEach((n, i) => note(sBus, midi(n), t + 0.25 + i * 0.22, 0.4, 0.14, "sawtooth", 1300)); },
    good: (t) => [72, 76, 79, 84].forEach((n, i) => note(sBus, midi(n), t + i * 0.08, 0.3, 0.12)),
    bad: (t) => [67, 63, 58].forEach((n, i) => note(sBus, midi(n), t + i * 0.13, 0.32, 0.12, "triangle")),
    big: (t) => { hiss(sBus, t, 0.6, 0.4, "lowpass", 800); [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => note(sBus, midi(n), t + i * 0.055, 0.7, 0.12)); [84, 88, 91].forEach((n) => note(sBus, midi(n), t + 0.5, 1, 0.08)); },
    kick: (t) => note(sBus, 240, t, 0.12, 0.2, "square", 1600, 2.4), slot: (t) => { note(sBus, 150, t, 0.2, 0.34, "sine", 0, 0.5); hiss(sBus, t, 0.12, 0.2, "bandpass", 1300); },
    dice: (t) => { for (let i = 0; i < 7; i++) hiss(sBus, t + i * 0.055 + Math.random() * 0.02, 0.025, 0.24, "bandpass", 2200 + Math.random() * 1500); },
    boom: (t) => { hiss(sBus, t, 0.5, 0.3, "lowpass", 900); note(sBus, 70, t, 0.35, 0.28, "sine", 0, 0.5); },
  };
  const last = {};
  function play(k, n = 0) {
    if (!ac || set.mute || !set.sfx) return;
    const t = ac.currentTime, gap = k === "peg" ? 0.02 : 0.035;
    if (t - (last[k] ?? -1) < gap) return; // 한꺼번에 몰리면 하나만
    last[k] = t;
    if (k === "peg") return note(sBus, 1500 + (n % 5) * 90, t, 0.03, 0.035, "sine");
    if (k === "chip") return note(sBus, midi(67 + [0, 2, 4, 7, 9][n % 5] + 12 * Math.min(2, Math.floor(n / 5))), t, 0.16, 0.16, "triangle");
    if (k === "mult") { note(sBus, midi(60 + n * 2), t, 0.3, 0.16, "square", 2200); note(sBus, midi(67 + n * 2), t + 0.04, 0.34, 0.13, "triangle"); return; }
    S[k]?.(t);
  }
  document.addEventListener("visibilitychange", () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
  return { start, play, get set() { return set; }, change(p) { Object.assign(set, p); save(); start(); level(); }, mood(m) { mood = m; }, stop() { clearInterval(timer); } };
}
