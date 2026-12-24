// 단추 표시 — 화면에 나오는 모든 키 이름을 지금 손에 쥔 기기에 맞춰 그린다.
// 존재 이유: 패드로 바꿔 잡아도 화면에는 키보드 키가 남아 헷갈렸다(사용자 2026-12-23 "엑스박스 패드면은 엑스박스 패드에 맞는 키 입력이 나와야 될 것 같은데 그냥 키보드 키로 나와서 헷갈리고").
//   글에는 {pick} 처럼 동작 이름만 적고, 그림은 여기서 고른다. 기기가 바뀌면 이미 떠 있는 표시까지 그 자리에서 바뀐다(refreshKeys).
// 바뀌는 정보: 지금 쓰는 기기(dev), 패드에서 바꾼 단추(padBind, 이 브라우저에만 저장). 보안·개인정보: 해당 없음(바깥으로 나가는 것 없음).
import { art } from './icons.js';

export const dev = { pad: false, brand: 'xbox' };
export const BRAND_NAME = { xbox: 'Xbox', ps: 'PlayStation', nin: 'Nintendo' };
export const brandOf = (id = '') => (/054c|sony|dualsense|dualshock|playstation/i.test(id) ? 'ps' : /057e|nintendo|switch|joy-?con/i.test(id) ? 'nin' : 'xbox');
// 동작 → 패드 단추 번호(표준 매핑). 앞의 일곱은 메뉴에서 바꿀 수 있다
const BIND0 = { LMB: 7, RMB: 5, Q: 2, E: 3, R: 4, T: 6, dodge: 1 };
export const padBind = (() => { try { return { ...BIND0, ...JSON.parse(localStorage.getItem('dungeon.pad') || '{}') }; } catch { return { ...BIND0 }; } })();
export function setPadBind(a, i) { if (a) { const o = Object.keys(padBind).find((k) => padBind[k] === i); if (o) padBind[o] = padBind[a]; padBind[a] = i; } else Object.assign(padBind, BIND0); try { localStorage.setItem('dungeon.pad', JSON.stringify(padBind)); } catch {} }
const FIXED = { pick: 0, ok: 0, back: 1, flask0: 14, flask1: 15, inv: 12, skills: 13, map: 8, esc: 9, lock: 2, boost: 3, quick: 3, names: 11, zoom: 10, tabL: 4, tabR: 5, undo: 2, ls: 'LS', rs: 'RS', dpad: 'DP', lr: 'LR', ud: 'UD' };
export const padOf = (a) => padBind[a] ?? FIXED[a];

// ───────── 단추 그림 ─────────
const svg = (w, body) => `<svg viewBox="0 0 ${w} 24" style="width:${w / 24}em" aria-hidden="true">${body}</svg>`;
const txt = (x, y, s, t, c = '#fff') => `<text x="${x}" y="${y}" font-size="${s}" font-weight="800" text-anchor="middle" fill="${c}" font-family="system-ui,sans-serif">${t}</text>`;
const round = (inner, c) => svg(24, `<circle cx="12" cy="12" r="10.6" fill="#14101f" stroke="${c}" stroke-width="1.8"/>${inner}`);
const FACE = {
  xbox: [['A', '#7be04e'], ['B', '#ff6257'], ['X', '#58aaff'], ['Y', '#ffd23f']].map(([t, c]) => round(txt(12, 17, 14, t, c), c)),
  nin: ['B', 'A', 'Y', 'X'].map((t) => round(txt(12, 17, 14, t), '#d8d2f2')),
  ps: [['M7.5 7.5L16.5 16.5M16.5 7.5L7.5 16.5', '#8fb4ff'], ['M12 6.8a5.2 5.2 0 1 0 .01 0Z', '#ff7d7d'], ['M7.4 7.4H16.6V16.6H7.4Z', '#f29ad6'], ['M12 6.4L17.2 15.6H6.8Z', '#5fe0b4']].map(([d, c]) => round(`<path d="${d}" fill="none" stroke="${c}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"/>`, '#8a84a8')),
};
const SHOULDER = { xbox: ['LB', 'RB', 'LT', 'RT'], ps: ['L1', 'R1', 'L2', 'R2'], nin: ['L', 'R', 'ZL', 'ZR'] };
const shoulder = (t, i) => { const right = i % 2, trig = i > 1, d = trig ? (right ? 'M3 21V9Q3 2.5 10 2.5H20Q29 2.5 29 12V21Z' : 'M29 21V9Q29 2.5 22 2.5H12Q3 2.5 3 12V21Z') : right ? 'M3 19V7Q3 5 5 5H22Q29 5 29 13V19Z' : 'M29 19V7Q29 5 27 5H10Q3 5 3 13V19Z'; return svg(32, `<path d="${d}" fill="#e9e5fb" stroke="#0b0622" stroke-width="1"/>${txt(16, trig ? 17.5 : 16.8, 12, t, '#14101f')}`); };
const CROSS = 'M9 2.5H15V9H21.5V15H15V21.5H9V15H2.5V9H9Z', ARM = { 12: 'M9 2.5H15V9L12 12L9 9Z', 13: 'M9 21.5H15V15L12 12L9 15Z', 14: 'M2.5 9V15H9L12 12L9 9Z', 15: 'M21.5 9V15H15L12 12L15 9Z' };
const cross = (...on) => svg(24, `<path d="${CROSS}" fill="#2b2542" stroke="#d8d2f2" stroke-width="1.5" stroke-linejoin="round"/>${on.map((i) => `<path d="${ARM[i]}" fill="#fff"/>`).join('')}`);
const stick = (t, press) => svg(24, `<circle cx="12" cy="12" r="10.6" fill="#14101f" stroke="#d8d2f2" stroke-width="1.6"/><circle cx="12" cy="12" r="7" fill="${press ? '#fff' : '#3a3358'}"/>${txt(12, 16, 11, t, press ? '#14101f' : '#fff')}`);
const MID = { xbox: ['<rect x="6.5" y="7" width="7.5" height="6.5" rx="1"/><path d="M10 13.5V17H17.5V10.5H14"/>', '<path d="M7 8.5H17M7 12H17M7 15.5H17"/>'], ps: ['<path d="M12 6V10M8.6 7.2L10.2 10.6M15.4 7.2L13.8 10.6M7.5 15.5H16.5"/>', '<path d="M7 8.5H17M7 12H17M7 15.5H17"/>'], nin: ['<path d="M7 12H17"/>', '<path d="M7 12H17M12 7V17"/>'] };
export function glyph(i, brand = dev.brand) {
  if (i === 'LS') return stick('L'); if (i === 'RS') return stick('R'); if (i === 'DP') return cross(12, 13, 14, 15); if (i === 'LR') return cross(14, 15); if (i === 'UD') return cross(12, 13); if (i === 10) return stick('L', 1); if (i === 11) return stick('R', 1);
  if (i < 4) return FACE[brand][i]; if (i < 8) return shoulder(SHOULDER[brand][i - 4], i - 4); if (i < 10) return round(`<g fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${MID[brand][i - 8]}</g>`, '#d8d2f2'); return ARM[i] ? cross(i) : '';
}

// ───────── 글 속의 표시 ─────────
let kbName = (a) => a; export const setKeyboardNames = (fn) => { kbName = fn; };   // 키보드 이름은 바꾼 키를 아는 main.js 가 준다
function paint(e) {
  const a = e.dataset.key, i = dev.pad ? padOf(a) : undefined, k = dev.pad ? '' : kbName(a); e.classList.toggle('g', i !== undefined); e.hidden = i === undefined && !k;
  if (i !== undefined) e.innerHTML = glyph(i); else if (a === 'LMB' || a === 'RMB') e.innerHTML = art(a); else e.textContent = k || '';   // 그림은 이 파일과 icons.js 의 고정 그림뿐
}
export function keyEl(a, cls = '') { const e = document.createElement('kbd'); e.className = 'kc ' + cls; e.dataset.key = a; paint(e); return e; }
// 「{pick} 로 열기」 → 글과 단추 그림의 줄
export const rich = (s) => String(s).split(/(\{\w+\})/).filter(Boolean).map((q) => { const m = /^\{(\w+)\}$/.exec(q); return m ? keyEl(m[1]) : document.createTextNode(q); });
export function refreshKeys() { for (const e of document.querySelectorAll('.kc')) paint(e); }
// 설명서(manual.js)의 패드 칸은 Xbox 이름으로 적혀 있다 — 쥔 패드의 그림으로 바꾼다. 문장이면 null(글 그대로)
const NAMED = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, 'Select(뒤로)': 8, Start: 9, '왼쪽 스틱': 'LS', '오른쪽 스틱': 'RS', '왼쪽 스틱 누르기': 10, '오른쪽 스틱 누르기': 11, 방향키: 'DP', '방향키 ↑': 12, '방향키 ↓': 13, '방향키 ←': 14, '방향키 →': 15, '방향키 ←→': 'LR' };
export function padWord(t) { const i = NAMED[t]; if (i === undefined) return null; const e = document.createElement('kbd'); e.className = 'kc g'; e.innerHTML = glyph(i); e.title = t; return e; }
