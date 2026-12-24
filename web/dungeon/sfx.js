// 소리를 튼다. 소리 자체는 scripts/dungeon/build_sound.py 가 미리 구운 파일(assets/sound)이고, 여기는 언제·어디서·얼마나 크게 들릴지만 정한다.
// 존재 이유: 그 자리에서 계산한 소리는 장난감 같았다(사용자 2026-12-23 "사운드도 너무 구리고", "이펙트에 맞게 조금 더 보강해 … 상용 게임 수준으로").
//   ① 소리 난 쪽에서 들린다(멀면 작게) ② 같은 소리도 여러 벌을 번갈아, 음을 조금씩 달리 ③ 여럿을 한꺼번에 맞히면 촤르륵 이어진다 ④ 속성과 상성이 귀로 들린다(CBT-12)
//   ⑤ 큰 소리가 날 때 음악이 비켜 준다 ⑥ 도시와 건물 안의 울림·배경이 다르다 ⑦ 체력이 낮으면 심장 소리가 나고 음악이 먹먹해진다
//   ⑩ 맞은 몹의 몸이 무엇으로 되어 있는지 들린다(쇠·회로·냉각·연결) ⑪ 도시에서 사람들·음식 노점·자판기 곁에 가면 그쪽에서 소리가 난다
//   ⑧ 몹 유형마다 덤비기 전 소리가 달라 보지 않고도 무엇인지 안다 ⑨ 30초마다·엘리트가 나올 때 음악에 악기가 더해진다
// 바뀌는 정보: 켬/끔과 크기만 이 브라우저 저장소(localStorage)에 둔다. 보안·개인정보: 해당 없음(같은 사이트의 소리 파일만 읽고, 나가는 것 없음).
let ac = null, main = null, master = null, wet = null, band = null, dip = null, tone = null, rooms = null, last = {};
const load = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const num = (k) => { const v = parseFloat(load(k, '1')); return v >= 0 && v <= 1 ? v : 1; };
let on = load('dungeon.sfx', '1') !== '0', music = load('dungeon.music', '1') !== '0', vol = num('dungeon.vol'), mvol = num('dungeon.mvol'), fvol = num('dungeon.fvol');   // 전체 · 음악 · 효과음 크기 0~1
const LOUD = 0.9, MUS = 0.55, TOWN = 0.62;
export const fxVol = () => fvol, musVol = () => mvol, sfxOn = () => on, sfxVol = () => vol, musicOn = () => music;
export function setFxVol(v) { fvol = Math.max(0, Math.min(1, v)); save('dungeon.fvol', String(fvol)); if (master) master.gain.value = fvol; }
export function setMusVol(v) { mvol = Math.max(0, Math.min(1, v)); save('dungeon.mvol', String(mvol)); if (tune) band.gain.setTargetAtTime(MUS * mvol + 0.0001, ac.currentTime, 0.05); if (stroll) stroll.g.gain.setTargetAtTime(TOWN * mvol, ac.currentTime, 0.05); }
export function setVol(v) { vol = Math.max(0, Math.min(1, v)); save('dungeon.vol', String(vol)); if (main) main.gain.value = heard ? LOUD * vol : 0; }
let heard = true, one = false; const mono = () => { if (main) { main.channelCountMode = one ? 'explicit' : 'max'; main.channelCount = one ? 1 : 2; } };
export function setMono(v) { one = !!v; mono(); }                        // 왼쪽·오른쪽을 합쳐 양쪽에 같은 소리
export function setAway(here) { heard = !!here; if (main) main.gain.setTargetAtTime(heard ? LOUD * vol : 0, ac.currentTime, 0.08); }   // 다른 창을 보는 동안 조용히
export function setSfx(v) { on = !!v; save('dungeon.sfx', v ? '1' : '0'); if (!v) { place(null); for (const k in amb) { amb[k].s.stop(); delete amb[k]; } } }
export function setMusic(v) { music = !!v; save('dungeon.music', v ? '1' : '0'); if (!v) { MUSIC.stop(); MUSIC.town(false); } }

// ── 소리 장치 ── 켜고 울림을 만드는 데 0.1초 남짓 걸려, 불러오는 동안 미리 해 둔다(main.js boot). 소리는 첫 누름 뒤에야 난다(브라우저 규칙)
function room(sec, dark, sparse) {   // 울림 하나: 길이, 어두움, 듬성함(바깥은 건물에 부딪혀 돌아오는 몇 번의 메아리)
  const sr = ac.sampleRate, ir = ac.createBuffer(2, sr * sec, sr);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const q = i / d.length, hit = sparse && Math.random() > 0.004 ? 0.12 : 1; lp += ((Math.random() * 2 - 1) * hit - lp) * (dark - dark * 0.8 * q); d[i] = lp * (1 - q) ** 3.2; } }
  const r = ac.createConvolver(), g = ac.createGain(); r.buffer = ir; g.gain.value = 0; r.connect(g); g.connect(master); return { r, g };
}
export function prime() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; ac = new A();
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 10; lim.attack.value = 0.002; lim.release.value = 0.14; const out = ac.createGain(); out.gain.value = 0.6; lim.connect(out); out.connect(ac.destination);   // 누름틀이 저절로 키우는 만큼 되돌린다.  여러 소리가 겹쳐도 찢어지지 않게
    main = ac.createGain(); main.gain.value = heard ? LOUD * vol : 0; mono(); main.connect(lim); master = ac.createGain(); master.gain.value = fvol; master.connect(main);
    wet = ac.createGain(); rooms = { in: room(1.4, 0.75, false), city: room(1.1, 0.35, true) }; for (const k in rooms) wet.connect(rooms[k].r); rooms.city.g.gain.value = 0.5;
    band = ac.createGain(); band.gain.value = 0.0001; dip = ac.createGain(); tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2000; tone.Q.value = 0.5; band.connect(tone); tone.connect(dip); dip.connect(main);
    for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { if (ac.state === 'suspended') ac.resume(); }, { capture: true });   // 첫 누름부터 소리가 나게 미리 깨운다
    unpack();
  }
  return true;
}
function ready() { if (!prime()) return false; if (ac.state === 'suspended') ac.resume(); return ac.state !== 'closed'; }
// ── 소리 파일 ── 효과음은 한 파일에 줄지어 있고 fx.json 이 자리를 안다. 못 받으면 소리만 없이 게임은 그대로 된다
let raw = null, book = null, fxBuf = null, fxAt = 0, musBuf = null, musAt = 0; const turn = {};
export async function loadSound(base = './assets/sound/') {
  const get = (f) => fetch(base + f).then((r) => { if (!r.ok) throw new Error(`${f} ${r.status}`); return r; });
  try { [book, raw] = await Promise.all([get('fx.json').then((r) => r.json()), get('fx.mp3').then((r) => r.arrayBuffer())]); if (ac) await unpack(); } catch (e) { console.warn('소리 파일을 못 받았다', e); return; }
  get('music.mp3').then((r) => r.arrayBuffer()).then((b) => { raw2 = b; if (ac) return unpack(); }).catch((e) => console.warn('음악 파일을 못 받았다', e));   // 음악은 폭주에서만 쓰므로 기다리지 않는다
}
let raw2 = null;
const head = (b) => { const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * 0.25); for (let i = 0; i < n; i++) if (d[i] > 0.35) return i / b.sampleRate - book.mark; return 0; };   // 파일 머리의 딸깍을 찾아 브라우저마다 다른 앞 빈칸을 맞춘다
async function unpack() {
  if (raw) { const b = raw; raw = null; fxBuf = await ac.decodeAudioData(b); fxAt = head(fxBuf); if (where) place(where, true); }
  if (raw2) { const b = raw2; raw2 = null; musBuf = await ac.decodeAudioData(b); musAt = head(musBuf);
    if (tune === 'wait') { tune = null; MUSIC.start(); } }
}

// ── 한 소리 틀기 ── x·y 를 주면 그쪽에서 들린다. g 크기, rate 빠르기(음높이), i 몇 번째 벌, send 울림, late 늦추기(초), deep 낮추면 안 되는 소리(목소리 수가 차도 난다)
let ear = null, voices = 0; export const setEar = (f) => { ear = f; };   // ear(x, y) → [왼쪽 -1 ~ 오른쪽 1, 거리 m]
const rand = (a) => (Math.random() * 2 - 1) * a;
function play(name, { x, y, g = 1, rate = 1, vary = 0.04, i, send = 0.18, late = 0, deep = false } = {}) {
  if (!on || !ready() || !fxBuf || ac.state !== 'running') return; const L = book.fx[name]; if (!L || (voices > 30 && !deep) || voices > 44) return;
  if (i === undefined) { i = Math.floor(Math.random() * L.length); if (i === turn[name]) i = (i + 1) % L.length; turn[name] = i; }   // 방금 난 것과 다른 벌
  let pan = 0; if (x !== undefined && ear) { const [p, d] = ear(x, y); pan = Math.max(-0.85, Math.min(0.85, p)); g /= 1 + (d / 13) ** 1.6; if (g < 0.04) return; }
  const [at, len] = L[Math.min(i, L.length - 1)], s = ac.createBufferSource(), v = ac.createGain(), t = ac.currentTime + late; s.buffer = fxBuf; s.playbackRate.value = rate * (1 + rand(vary)); v.gain.value = g; s.connect(v);
  let o = v; if (pan && ac.createStereoPanner) { o = ac.createStereoPanner(); o.pan.value = pan; v.connect(o); } o.connect(master); if (send) { const w = ac.createGain(); w.gain.value = send; o.connect(w); w.connect(wet); }
  voices++; s.onended = () => { voices--; v.disconnect(); if (o !== v) o.disconnect(); }; s.start(t, Math.max(0, at + fxAt), len);
}
// 같은 소리가 gap 초 안에 겹쳐 울리지 않게(무리 전투에서 시끄럽지 않게)
const free = (name, gap) => { if (!on || !ac) return on; const t = ac.currentTime; if (t - (last[name] ?? -9) < gap) return false; last[name] = t; return true; };
const duck = (to, hold) => { if (!ac) return; const t = ac.currentTime; dip.gain.cancelScheduledValues(t); dip.gain.setTargetAtTime(to, t, 0.015); dip.gain.setTargetAtTime(1, t + hold, 0.25); };   // 음악이 잠깐 비켜 준다
const at = (f) => (f && f.x !== undefined ? { x: f.x, y: f.y } : {});
const el = (attr, o) => { if (attr && book?.fx['el' + attr]) play('el' + attr, o); };
const body = (f, o) => { if (f.trait && book?.fx['bd' + f.trait]) play('bd' + f.trait, { ...at(f), ...o }); };   // 몹의 몸(CBT-12): 잘 듣는 속성이면 크게 갈라지고, 덜 듣는 속성이면 겉만 살짝 울린다
let chain = 0, chainAt = -9, burst = 0, burstAt = -9;
export const SFX = {
  // 힘 단계(SKL-16) st 1~5: 소리를 키우지 않고 겹을 더한다. 기본 공격은 3단계부터 밑에 낮은 몸통이 깔리고, 스킬은 1단계 · 2~3단계 · 4~5단계가 저마다 다른 소리다
  shot: (family, attr, st = 1) => { if (!free('shot', 0.06)) return; play('shot' + (family || '사출'), { send: 0.1, vary: 0.06, rate: 1.04 - 0.03 * st }); if (st >= 3) play('shotUp', { send: 0.08, vary: 0.08, g: 0.6 + 0.2 * (st - 3) }); if (free('elShot', 0.6)) el(attr, { g: 0.35, vary: 0.1 }); },   // 속성 결은 맞을 때 나므로 쏠 때는 가끔만(기본 공격마다 겹치면 귀가 지친다)
  fin: (f, attr) => { if (!free('fin', 0.12)) return; play('fin' + f.fam + (f.stage >= 4 ? '2' : ''), { x: f.x, y: f.y, send: 0.22, vary: 0.05 }); if (f.stage >= 3 && free('elFin', 0.5)) el(attr, { g: 0.55, vary: 0.1, late: 0.02 }); },   // 기본 공격 마무리 한 방
  skill: (shape, attr, st = 3) => { if (!free('skill', 0.06)) return; const n = 'cast' + (book?.fx['cast' + shape] ? shape : '둘레'), k = n + (st >= 4 ? '3' : st < 2 ? '1' : ''); play(book?.fx[k] ? k : n, { deep: true, send: 0.18 + 0.05 * st }); el(attr, { g: 0.7 + 0.13 * st, send: 0.3 }); if (st >= 4) duck(0.6, 0.25); },
  echo: (f) => { if (!free('echo', 0.07)) return; if (f.shape === '관통' || f.shape === '장판') play('echo', { ...at(f), send: 0.3 }); else play('cast' + f.shape + '1', { send: 0.3, rate: 0.94 - 0.06 * f.n, g: 0.95 }); },   // 저절로 한 번 더: 처음보다 가볍고 조금 낮게
  // 가두기(SKL-17): 줄이 이어지며 조여들고, 0.6초 뒤 안이 터진다. 많이 가둘수록 음이 높아지고 터지는 겹이 두껍다. 터짐을 익히기 전에는 조이는 소리만
  pen: (f) => { play('penClose', { ...at(f), deep: true, send: 0.35, i: f.n >= 5 ? 2 : f.n >= 3 ? 1 : 0, vary: 0.02 }); duck(0.55, 0.45); },
  penBurst: (f) => { play('penBurst', { ...at(f), deep: true, send: 0.45, i: f.n >= 5 ? 2 : f.n >= 3 ? 1 : 0, vary: 0.03 }); duck(0.35, 0.6); }, penChain: (f) => { if (free('penChain', 0.05)) play('echo', { ...at(f), g: 0.55, late: 0.14, vary: 0.12, send: 0.3 }); },
  warm: (st) => { if (free('warm', 0.4)) play('warm', { i: Math.max(0, Math.min(3, st - 2)), vary: 0, send: 0.35, deep: true }); },
  ult: (_, attr) => { if (free('ult', 0.3)) { play('ult', { deep: true, send: 0.45 }); el(attr, { g: 1.6, late: 0.26, send: 0.4 }); duck(0.35, 0.7); } },   // 직업 스킬 궁극(SKL-14 Ⅳ)
  // 맞힘: 같은 순간에 여럿이면 넷까지 촤르륵 이어진다. 잘 듣는 속성·빈틈은 묵직하게, 덜 듣는 속성은 둔하게(CBT-12)
  // big = 스킬로 맞힘: 쓸 때마다 한 번 묵직하게 꽂히고 음악이 비켜 준다. 나머지 몹은 작은 소리로 뒤따른다
  hit: (f = {}, big = false) => {
    if (!on || !ac) return; const t = ac.currentTime; if (big && free('smash', 0.25)) { play('smash', { ...at(f), deep: true, send: 0.3, g: 0.9 + Math.random() * 0.2 }); duck(0.6, 0.16); } if (t - burstAt > 0.05) { burst = 0; burstAt = t; } const n = burst++; if (n > 3) return; const k = f.open ? 'open' : f.eff > 0 ? 'hitUp' : f.eff < 0 ? 'hitDown' : 'hit';
    play(k, { ...at(f), g: (n ? 0.5 : big ? 0.7 : 1) * (0.82 + Math.random() * 0.3), late: n * 0.017, vary: 0.08, send: k === 'hit' ? 0.1 : 0.2 }); if (!n && free('elHit', f.eff < 0 ? 0.7 : 0.42)) el(f.attr, { ...at(f), g: f.eff < 0 ? 0.2 : f.eff > 0 ? 0.6 : 0.4, late: 0.008, vary: 0.12 }); if (!n && free('body', f.eff > 0 || f.open ? 0.16 : 0.34)) body(f, { g: f.eff < 0 ? 0.3 : f.eff > 0 || f.open ? 1 : 0.6, late: 0.012, vary: 0.09, send: 0.16 });
  },
  chain: (f) => { if (free('chain', 0.05)) play('chain', { x: f.x1, y: f.y1, g: 0.8, vary: 0.12 }); },   // 옮겨 붙음
  boom: (f) => { if (f?.kind === 'line' && !f.hit) return; if (f?.kind === 'cone') { if (free('claw', 0.1)) play('claw', { ...at(f), send: 0.15 }); return; } if (f?.kind === 'ring') { if (free('quake', 0.2)) play('quake', { ...at(f), send: 0.35, deep: true }); return; } if (free('boom', 0.09)) play('boom', { ...at(f), g: f ? Math.min(1, 0.45 + (f.r || 2) * 0.14) : 1, send: 0.35 }); },   // 예고한 바닥이 터짐
  hurt: () => { if (free('hurt', 0.16)) { play('hurt', { deep: true, send: 0.12 }); duck(0.6, 0.12); } },
  roll: () => { if (free('roll', 0.2)) play('roll', { send: 0.08 }); }, dodge: () => { if (free('dodge', 0.25)) play('dodge', { send: 0.3 }); },
  flask: (k = 0) => { if (free('flask', 0.3)) play('flask', { i: k, deep: true }); },
  weak: (f) => { if (free('weak', 0.1)) play('weak', { ...at(f), send: 0.25 }); },
  // 봉인: 마지막 일격 뒤 0.14초(몸이 튕겨 나가 조각나는 때)에 부서진다. 셋째부터는 가락이 옅게 얹힌다 — 1.3초 안에 이어서 하면 음이 한 계단씩 올라간다 — 한꺼번에 쓸어버리면 저절로 가락이 된다(음악과 같은 조)
  seal: (f = {}) => { if (!on || !ac) return; if (f.elite || f.boss) { play('sealBig', { ...at(f), deep: true, send: 0.5 }); duck(0.5, 0.5); return; } const t = ac.currentTime; if (t - chainAt > 1.3) chain = 0; chainAt = t; const n = Math.min(14, chain++); if (free('break', 0.045)) play('break', { ...at(f), late: 0.14, g: 0.85 + Math.random() * 0.25, vary: 0.1, send: 0.3, deep: n < 3 }); if (free('bodyEnd', 0.09)) body(f, { late: 0.15, rate: 0.8, g: 1.05, vary: 0.08, send: 0.3 }); if (n > 1 && free('seal', 0.05)) play('seal', { ...at(f), late: 0.16, i: n > 9 ? n - 5 : n, rate: n > 9 ? 2 : 1, vary: 0, send: 0.35 }); },
  warn: (f) => { if (free('warn', 0.14)) play('warn', { ...at(f), send: 0.1 }); }, dash: (f) => { if (free('dash', 0.1)) play('dash', at(f)); }, mshot: (f) => { if (free('mshot', 0.08)) play('mshot', at(f)); },   // 몹: 예고 → 내지름·쏨
  aim: (f) => { if (free('aim', 0.12)) play('aim', { ...at(f), send: 0.12 }); }, rev: (f) => { if (free('rev', 0.2)) play('rev', { ...at(f), send: 0.15, deep: true }); }, ram: (f) => { if (free('ram', 0.12)) play('ram', { ...at(f), send: 0.2 }); }, slamUp: (f) => { if (free('slamUp', 0.4)) play('slamUp', { ...at(f), send: 0.35, deep: true }); }, dive: (f) => { if (free('dive', 0.22)) play('dive', { ...at(f), send: 0.1 }); }, skit: (f) => { if (free('skit', 0.7)) play('skit', { ...at(f), send: 0.08 }); },   // 몹 유형마다(RSH-07): 겨눔 · 엔진 · 들이받음 · 내려치기 · 덮침 · 떼가 달려듦
  pack: (f) => { if (free('pack', 0.4)) play('pack', { ...at(f), g: 1.6, send: 0.4 }); }, elite: () => { if (free('elite', 1)) { play('elite', { deep: true, send: 0.5 }); duck(0.5, 0.6); } },
  surge: () => { if (free('surge', 2)) { play('surge', { deep: true, send: 0.5, vary: 0 }); duck(0.4, 1.4); } },   // 사방 몰이 예고: 2초 동안 차올라 몹이 들어오는 순간에 꽂힌다(RSH-09)
  boss: () => { if (free('boss', 1)) { play('boss', { deep: true, send: 0.5 }); duck(0.35, 1.2); } }, heart: () => play('heart', { deep: true, send: 0, vary: 0.01 }),
  step: (inside) => play(inside ? 'stepIn' : 'stepWet', { vary: 0.1, g: 0.8 + Math.random() * 0.4, send: inside ? 0.25 : 0.12 }),
  bell: () => { if (free('bell', 1)) { play('bell', { deep: true, send: 0.6 }); duck(0.2, 1.5); } }, dead: () => { if (free('dead', 1)) play('dead', { deep: true, send: 0.5 }); },   // 버틴 종소리 · 쓰러짐
  // 장비 떨어짐 — 등급마다 다른 소리(귀로 먼저 좋은 물건을 안다)
  dropLow: (f) => { if (free('dropLow', 0.1)) play('dropLow', at(f)); }, loot: (f) => { if (free('loot', 0.2)) play('loot', { ...at(f), send: 0.4 }); }, rare: (f) => { if (free('rare', 0.4)) { play('rare', { ...at(f), deep: true, send: 0.6 }); duck(0.55, 0.5); } },
  coin: () => { if (free('coin', 0.05)) play('coin', { send: 0.15 }); }, pickup: () => { if (free('pickup', 0.06)) play('pickup'); }, equip: () => { if (free('equip', 0.08)) play('equip'); }, plug: () => { if (free('plug', 0.08)) play('plug'); }, merge: () => { if (free('merge', 0.2)) play('merge', { deep: true, send: 0.35 }); },
  ui: () => { if (free('ui', 0.04)) play('ui', { send: 0 }); }, menuOk: () => { if (free('ui', 0.04)) play('ok', { send: 0.1 }); }, panel: (open) => { if (free('panel', 0.08)) play(open ? 'open창' : 'close창', { send: 0.05 }); }, no: () => { if (free('no', 0.25)) play('no', { send: 0, vary: 0 }); },
  cardMove: () => { if (free('cardMove', 0.05)) play('cardMove', { send: 0.1 }); }, deal: (i) => { if (free('deal' + i, 0.2)) play('deal', { i, late: i * 0.09, vary: 0, send: 0.3 }); }, pick: () => { if (free('pick', 0.3)) play('pick', { deep: true, send: 0.4, vary: 0 }); },   // 고른 순간 → 420 ms 뒤 grow 가 이어받는다
  grow: () => { if (free('grow', 0.3)) { play('grow', { deep: true, send: 0.4, vary: 0 }); duck(0.4, 0.6); } }, level: () => { if (free('level', 0.3)) play('levelUp', { send: 0.4, vary: 0 }); }, fanfare: () => { if (free('fanfare', 0.6)) { play('fanfare', { deep: true, send: 0.5, vary: 0 }); duck(0.35, 1.4); } },
  // 보상: 내려앉기 → 모으기(0.8초) → 터짐(등급이 높을수록 화음이 두껍다) → 제목·수·물건
  land: () => { if (free('land', 0.3)) play('land', { deep: true, send: 0.4 }); }, charge: () => { if (free('charge', 0.5)) play('charge', { deep: true, vary: 0, send: 0.25 }); }, burst: (g) => { if (free('burst', 0.5)) play('burst', { i: Math.max(0, Math.min(2, g)), deep: true, vary: 0, send: 0.55 }); }, slam: () => { if (free('slam', 0.3)) play('slam', { deep: true, vary: 0, send: 0.4 }); },
  count: (k) => { if (free('count', 0.035)) play('count', { rate: 0.8 + k * 0.9, vary: 0, send: 0 }); }, token: (i) => { if (free('token', 0.1)) play('token', { i: i % 4, vary: 0, send: 0.35 }); }, stamp: () => { if (free('stamp', 0.15)) play('stamp', { deep: true, send: 0.3 }); }, prize: (g) => { if (free('prize', 0.4)) play('prize', { i: Math.max(0, Math.min(2, g)), deep: true, vary: 0, send: 0.55 }); },
  tick: (n) => { if (free('tick', 0.5)) play('tick', { i: n <= 3 ? 1 : 0, vary: 0, deep: true, g: n <= 3 ? 1.3 : 1 }); },   // 끝 10초 초읽기
};

// ── 음악 ── 폭주: 120 박 98초 한 바퀴. 30초마다 막이 걷히고(level) 악기가 하나씩 더해진다(심벌 → 북과 아르페지오). 엘리트가 있는 동안은 낮은 맥이 깔린다(tense).
// 카드를 고르는 동안과 체력이 낮을 때는 벽 너머처럼 먹먹하다. 도시: 느린 전자 피아노(town). 자리는 fx.json 의 score, 겹은 마디(2초)에 맞춰 함께 돌아 늘 박자가 맞는다
let tune = null, layers = {}, stroll = null, lev = 0, tense = false, card = false, faint = false; const CUT = [3200, 7500, 19000];
const shade = () => { if (ac) tone.frequency.setTargetAtTime(card ? 420 : faint ? Math.min(900, CUT[lev]) : CUT[lev], ac.currentTime, card || faint ? 0.12 : 0.7); };
const ring = (name, t, to) => { const [a, d] = book.score[name], s = ac.createBufferSource(), g = ac.createGain(); s.buffer = musBuf; s.loop = true; s.loopStart = musAt + a; s.loopEnd = musAt + a + d; g.gain.value = 0; s.connect(g); g.connect(to); s.start(t, musAt + a); return { s, g }; };
const want = () => ({ run: [1, 0.85, 0.7][lev], hats: lev > 0 ? 0.55 : 0, drums: lev > 1 ? 0.65 : 0, dread: tense ? 0.65 : 0 });
// 악기가 더해지면 바탕은 조금 물러난다 — 곡이 두꺼워져도 때리는 소리가 묻히지 않게
const blend = (soft) => { const w = want(); for (const k in layers) layers[k].g.gain.setTargetAtTime(w[k], ac.currentTime, w[k] ? soft : 0.8); };
export const MUSIC = {
  playing: () => !!tune, now: () => ({ ...want(), town: !!stroll }),
  start() {
    if (!music || tune || !ready()) return; if (!musBuf) { tune = 'wait'; return; } const t = ac.currentTime + 0.03, r = ring('run', t, band); tune = r.s; r.g.gain.value = 1; layers.run = r; for (const k of ['hats', 'drums', 'dread']) layers[k] = ring(k, t, band);
    lev = 0; tense = false; card = false; shade(); band.gain.cancelScheduledValues(t); band.gain.setTargetAtTime(MUS * mvol + 0.0001, t, 0.3);
  },
  stop() { if (!tune) return; const s = tune, L = layers; tune = null; layers = {}; if (s === 'wait') return; const t = ac.currentTime; band.gain.cancelScheduledValues(t); band.gain.setTargetAtTime(0.0001, t, 0.18); s.stop(t + 1); for (const k in L) L[k].s.stop(t + 1); },
  level(n) { if (n !== lev) { lev = Math.max(0, Math.min(2, n)); shade(); blend(0.35); } }, tense(v) { if (!!v !== tense) { tense = !!v; blend(0.25); } }, duck(v) { if (!!v !== card) { card = !!v; shade(); } },
  town(v) {
    if (!v) { if (stroll) { const q = stroll, t = ac.currentTime; stroll = null; q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(0, t, 0.35); q.s.stop(t + 2.5); } return; }
    if (stroll || !music || !musBuf || !book?.score || !ready() || ac.state !== 'running') return; const t = ac.currentTime; stroll = ring('town', t, dip); stroll.g.gain.setTargetAtTime(TOWN * mvol, t + 0.4, 1.6);   // 나와서 한숨 돌린 뒤 천천히 들린다
  },
};
// ── 배경 ── 도시: 먼 찻길·젖은 바람·네온 웅웅 / 건물 안: 환풍기의 낮은 울림
let where = null, bed = null;
function place(w, again) {
  if (w === where && !again) return; where = w; if (!ac) return; const t = ac.currentTime; if (bed) { bed.g.gain.setTargetAtTime(0, t, 0.4); bed.s.stop(t + 2); bed = null; }
  if (w) { rooms.in.g.gain.setTargetAtTime(w === 'room' ? 0.55 : 0, t, 0.2); rooms.city.g.gain.setTargetAtTime(w === 'city' ? 0.5 : 0, t, 0.2); }
  if (!w || !fxBuf || !on) return; const [a, d] = book.loop[w], s = ac.createBufferSource(), g = ac.createGain(); s.buffer = fxBuf; s.loop = true; s.loopStart = a + fxAt; s.loopEnd = a + fxAt + d; g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.8); s.connect(g); g.connect(master); s.start(t, s.loopStart); bed = { s, g };
}
// ── 곁의 소리 ── 도시에서 사람들·음식 노점·자판기 가까이 가면 그쪽에서 들린다. 하나하나 틀지 않고 종류마다 도는 소리 하나를 「가까운 것들의 무게」로 키우고 가운데 쪽으로 옮긴다
// spots = { crowd: [[x, y] …], grill, hum }: 그림에 놓인 자리 그대로(main.js 가 한 번 준다)
const SPOT = { crowd: [17, 7], grill: [11, 1.6], hum: [7, 0.9] }, amb = {}; let spots = {}, spotAt = 0; export const setSpots = (v) => { spots = v; };
export const nearBy = () => Object.fromEntries(Object.keys(amb).map((k) => [k, amb[k].v]));
function around(R, city) {
  if (ac.currentTime - spotAt < 0.24) return; spotAt = ac.currentTime; const t = ac.currentTime;
  for (const k in SPOT) {
    const [far, full] = SPOT[k]; let w = 0, x = 0, y = 0; if (city) for (const p of spots[k] || []) { const d = Math.hypot(p[0] - R.x, p[1] - R.y); if (d < far) { const q = (1 - d / far) ** 1.4; w += q; x += p[0] * q; y += p[1] * q; } }
    const v = Math.min(1, w / full); let a = amb[k]; if (!a) { if (v < 0.02 || !fxBuf || !book.loop[k] || ac.state !== 'running') continue; const [b, d] = book.loop[k], s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; s.buffer = fxBuf; s.loop = true; s.loopStart = b + fxAt; s.loopEnd = b + fxAt + d; g.gain.value = 0; s.connect(g); if (p) { g.connect(p); p.connect(master); } else g.connect(master); s.start(t, s.loopStart + Math.random() * d); a = amb[k] = { s, g, p, v: 0 }; }
    a.v = v; a.g.gain.setTargetAtTime(v, t, 0.3); if (w && a.p && ear) a.p.pan.setTargetAtTime(Math.max(-0.7, Math.min(0.7, ear(x / w, y / w)[0])), t, 0.25); if (v < 0.02) { a.s.stop(t + 1.5); delete amb[k]; }
  }
}
// ── 듣는 귀 ── 규칙 엔진이 따로 알리지 않는 것(걸음, 몹의 예고, 낮은 체력)을 상태를 보고 튼다. 틱마다 한 번
// 몹이 하려는 일이 바뀐 순간의 소리. 겨눔·예고·내지름은 규칙의 상태에서 안다. 가까이 온 것만으로는 소리를 내지 않는다 — 소리가 나면 곧 때린다는 뜻이어야 피할 수 있다(RSH-10)
// 공격마다 다른 예고 소리(RSH-11): 떼가 부르는 소리, 떨어지는 휘파람, 힘을 모으는 울림
const cue = (name, gap, o) => (m) => { if (free(name, gap)) play(name, { ...at(m), ...o }); }, VOICE = { '떼로 달리기': cue('call', 0.5, { send: 0.2 }), 조여들기: cue('call', 0.5, { send: 0.2 }), '따라 떨구기': cue('drop', 0.3, { send: 0.25 }), '발 구르기': cue('stomp', 0.3, { send: 0.25, deep: true }) };
function voice(m, k, was) {
  if (k === 'windup' && VOICE[m.act]) VOICE[m.act](m); else if (k === 'windup') (m.elite ? SFX.slamUp : m.type === '돌진' ? SFX.rev : SFX.warn)(m); else if (k === 'aim') SFX.aim(m); else if (k === 'dash') (m.type === '돌진' ? SFX.ram : m.type === '추격' ? SFX.dive : SFX.dash)(m);
  else if (was === 'aim') SFX.mshot(m); else if (was === 'windup' && !m.elite) (m.type === '원거리' ? SFX.mshot : m.type === '무리' ? SFX.skit : SFX.dash)(m);
}
let px = 0, py = 0, walked = 0, modes = new Map(), beatAt = 0;
export function hear(s, { inside, run, low, quiet }) {
  if (!s || !ac || !on) return; place(quiet ? where : inside ? 'room' : 'city'); around(s.runner, !inside && !quiet); if (quiet) return; const R = s.runner, d = Math.hypot(R.x - px, R.y - py); px = R.x; py = R.y;
  if (d > 0.01 && d < 1.5 && !(R.roll > 0)) { walked += d; if (walked > (run ? 1.55 : 0.95)) { walked = 0; SFX.step(inside); } } else if (d < 0.01) walked = Math.max(walked, 0.6);
  const now = new Map(); for (const m of s.cb?.mobs || []) { if (m.sealed || m.weak) continue; const was = modes.get(m.id), k = m.mode; now.set(m.id, k); if (was !== k && was !== undefined) voice(m, k, was); } modes = now;
  if (low !== faint) { faint = low; shade(); } if (low && ac.currentTime - beatAt > 0.92) { beatAt = ac.currentTime; SFX.heart(); }
}
