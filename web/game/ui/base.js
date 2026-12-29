// 화면 공통 — 부문 이름·색·아이콘, 숫자 쓰기, 작은 요소 만들기. 여러 화면 파일이 같은 말·같은 그림을 쓰게 한곳에 둔다(SCN-12 「모양이 뜻을 말한다」).
export const SEC = { housing: "주거", edu: "교육", care: "의료복지", green: "녹지환경", traffic: "교통", shop: "상권", industry: "산업", tech: "기술", culture: "문화관광" };
export const ORDER = Object.keys(SEC);
export const COL = { housing: "#ff8f5a", edu: "#f5b51f", care: "#ff5f82", green: "#35b85a", traffic: "#6478d6", shop: "#f45fb8", industry: "#2f7ff2", tech: "#8d59f5", culture: "#0fb4d4", common: "#8a93a8", food: "#ff7043" };
export const TAG = { ...SEC, food: "먹자골목" };
export const MULT_NAME = { agg: "집적효과", supplyCtrl: "공급 조절", fillGap: "부족한 걸 채움", pledge: "공약 이행", noDemolish: "무철거", balance: "균형", noReplan: "계획 유지", main: "주력산업" };
export const MULT_ICON = { agg: "magnet", supplyCtrl: "box", fillGap: "check", pledge: "scroll", noDemolish: "shield", balance: "scale", noReplan: "map", main: "crown" };
export const TIER = { S: "소형", M: "중형", L: "대형", LM: "단지" };
export const KIND = { build: "건물", landmark: "단지", policy: "제도", event: "행사", recruit: "유치" };
export const START = { y: 2031, m: 3 }; // 부임 연월(시안 「부임 · 2031년 3월」, 화면 표시용)

export const fmt = (n) => Math.round(n).toLocaleString("ko-KR");
export const sgn = (n) => (Math.round(n) > 0 ? "+" : Math.round(n) < 0 ? "−" : "±") + fmt(Math.abs(n));
export const pct = (v) => Math.round(v * 100) + "%";
/** 충족률은 내려 적는다: 69.6% 를 70% 로 적으면 하한선을 넘긴 것처럼, 84.7% 를 85% 로 적으면 목표를 채운 것처럼 보인다. 충족률을 적는 곳은 모두 이것을 쓴다 */
export const fill = (v) => Math.floor(v * 100 + 1e-6) + "%";
/** 올해 배수. 단추와 창이 같은 자릿수로(×2.25 가 한쪽에서 ×2.3 이 되지 않게) */
export const times = (v) => "×" + (v % 1 ? v.toFixed(2).replace(/(\.\d)0$/, "$1") : v.toFixed(1));
/** 그 부문 카드인가 — 거르기·덱 셈·손패·빛나는 카드가 같은 기준을 쓴다(제도는 효과 부문으로) */
export const inSec = (card, s) => (card.w?.[s] ?? 0) > 0 || !!card.effect?.sectors?.includes(s) || card.effect?.sector === s;
export const big = (n) => (Math.abs(n) >= 1e8 ? (n / 1e8).toFixed(1) + "억" : Math.abs(n) >= 1e5 ? fmt(n / 1e4) + "만" : fmt(n));
export const ym = (month) => { const t = START.m - 1 + month; return `${START.y + Math.floor(t / 12)}년 ${(t % 12) + 1}월`; };
// 판의 지금 연월. 연임하면 앞 임기가 지난 만큼 이어진다(RUN-10) — 2031년으로 되돌아가면 이어서 하는 느낌이 없다
export const ymOf = (st) => ym(st.month + ((st.term ?? 1) - 1) * st.length);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const say = (r) => String(r).replace(/\s*\([A-Z]{3}-\d+\)/g, "").replace(/^[A-Z]{3}-\d+:\s*/, ""); // 엔진 사유에서 규칙 번호를 뗀다
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- 아이콘: 24×24 한 벌. 이모지는 기기마다 그림이 달라 쓰지 않는다 ----------
const I = {
  housing: '<path d="M12 3 2.5 11h2.6v9h5.2v-5.6h3.4V20h5.2v-9h2.6z"/>',
  edu: '<path d="M12 4 1.5 9 12 14l8-3.8V16h1.8V9z"/><path d="M5.5 12.6v4.2C7.2 18.4 9.4 19.3 12 19.3s4.8-.9 6.5-2.5v-4.2L12 15.8z"/>',
  care: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  green: '<path d="M12 2 5.5 10h2.8L4 16h6.7v5.5h2.6V16H20l-4.3-6h2.8z"/>',
  traffic: '<path d="M5.5 3h13A2.5 2.5 0 0 1 21 5.5V17a2 2 0 0 1-1.5 1.9V21h-2.6v-2H7.1v2H4.5v-2.1A2 2 0 0 1 3 17V5.5A2.5 2.5 0 0 1 5.5 3zM5.4 6v5.6h13.2V6zM7 14a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm10 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z" fill-rule="evenodd"/>',
  shop: '<path d="M7 7.5V7a5 5 0 0 1 10 0v.5h3.2L21.5 21h-19L3.8 7.5zm2.2 0h5.6V7a2.8 2.8 0 0 0-5.6 0z" fill-rule="evenodd"/>',
  industry: '<path d="M3 21V9.5l5.5 3.4V9.5l5.5 3.4V3h4.5l2.5 18zM6 15.5v2.6h2.6v-2.6zm5 0v2.6h2.6v-2.6zm5 0v2.6h2.6v-2.6z" fill-rule="evenodd"/>',
  tech: '<path d="M9 2.5h6v2.2h-1v4.6l5.8 9A2.2 2.2 0 0 1 18 21.7H6a2.2 2.2 0 0 1-1.8-3.4l5.8-9V4.7H9zM9 14l-2.6 4.4h11.2L15 14z" fill-rule="evenodd"/>',
  culture: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.4 1.9 4.6 5 .4-3.8 3.2 1.2 4.9-4.3-2.7-4.3 2.7 1.2-4.9L5.100 9.400l5-.4z" fill-rule="evenodd"/>',
  coin: '<circle cx="12" cy="12" r="10"/><path d="M7 8.500l1.700 7 2.300-6h2l2.300 6 1.700-7" fill="none" stroke="var(--coinw,#fff)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>',
  people: '<circle cx="8.500" cy="7.500" r="3.800"/><path d="M1.500 20c0-4.500 3-7 7-7s7 2.500 7 7z"/><circle cx="17" cy="8.500" r="3"/><path d="M17.200 20h5.300c0-3.800-2.200-6-5.500-6-.8 0-1.500.1-2.100.4 1.500 1.300 2.300 3.200 2.300 5.600z"/>',
  time: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1.300 4.500v5l3.600 2.600-1.500 2-4.600-3.300V6.500z" fill-rule="evenodd"/>',
  star: '<path d="m12 2 3 6.500 7 .8-5.200 4.800 1.400 7L12 17.600 5.800 21.100l1.400-7L2 9.300l7-.8z"/>',
  crown: '<path d="M3 18.500 1.800 7.500l5.400 3.600L12 4l4.800 7.100 5.400-3.600L21 18.500zm0 1.400h18V22H3z"/>',
  magnet: '<path d="M3 3h6v9a3 3 0 0 0 6 0V3h6v9a9 9 0 0 1-18 0zm0 3.500h6m6 0h6" stroke="#fff" stroke-width="1.400"/>',
  box: '<path d="m12 2 9 4.500v11L12 22l-9-4.500v-11zm0 9.500L20 7.500M12 11.500 4 7.500m8 4V21" stroke="#fff" stroke-width="1.300"/>',
  check: '<path d="M9.500 19.500 2.800 12.800l2.700-2.700 4 4 9-9 2.700 2.700z"/>',
  scroll: '<path d="M5 2h11a3 3 0 0 1 3 3v11h3v2.500A3.500 3.500 0 0 1 18.500 22H8a3 3 0 0 1-3-3zm3.500 5v2h7V7zm0 4.500v2h7v-2z" fill-rule="evenodd"/>',
  shield: '<path d="m12 2 8.500 3v6.500c0 5-3.500 8.700-8.500 10.500-5-1.800-8.500-5.500-8.500-10.500V5z"/>',
  scale: '<path d="M11 2h2v2.500l7 1.500-.3 1.200L23 14a4 4 0 0 1-8 0l2.800-6.300-4.800-1V19h4v2.500H7V19h4V6.700l-4.800 1L9 14a4 4 0 0 1-8 0l3.300-6.800L4 6l7-1.500z"/>',
  map: '<path d="M2 5.500 8.500 3l7 2.500L22 3v15.500L15.500 21l-7-2.500L2 21zM8.500 3v15.500m7-13V21" stroke="#fff" stroke-width="1.300"/>',
  gear: '<path d="m10 2-.6 2.700-2 1.100-2.600-.9-2 3.400L4.900 10a8 8 0 0 0 0 2.200l-2 1.800 2 3.400 2.600-.8 2 1.100L10 20.500h4l.6-2.700 2-1.100 2.600.8 2-3.400-2.100-1.800a8 8 0 0 0 0-2.200l2.100-1.800-2-3.400-2.600.9-2-1.100L14 2zm2 6a3.300 3.300 0 1 1 0 6.500A3.300 3.300 0 0 1 12 8z" fill-rule="evenodd"/>',
  book: '<path d="M4 3h7v17H5.500A2.500 2.500 0 0 1 3 17.500V4a1 1 0 0 1 1-1zm9 0h7a1 1 0 0 1 1 1v13.500a2.500 2.500 0 0 1-2.500 2.500H13z"/>',
  play: '<path d="M6 3.500v17l15-8.500z"/>',
  lock: '<path d="M7 10V7a5 5 0 0 1 10 0v3h2v11.500H5V10zm2.400 0h5.200V7a2.600 2.600 0 0 0-5.200 0z" fill-rule="evenodd"/>',
  warn: '<path d="M12 2 1 21.500h22zM10.900 9h2.200v6.500h-2.200zm0 8h2.200v2.200h-2.200z" fill-rule="evenodd"/>',
  hand: '<path d="m2 7 4-2 6 2.500L18 5l4 2v9l-3 1-6.500 5L5 16.500l-3-.5zm7 3.500 3 2.500 3-2.500" stroke="#fff" stroke-width="1.300"/>',
  dice: '<path d="M4 2h16a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm3.500 3.800a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600zm9 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600zM12 10.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600zm-4.500 4.400a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600zm9 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600z" fill-rule="evenodd"/>',
  puzzle: '<path d="M3 3h5.500v2.200a2 2 0 1 0 4 0V3H18v5.500h1.500a2.300 2.300 0 1 1 0 4.600H18V21H3v-5.500h1.200a2.300 2.300 0 1 0 0-4.600H3z"/>',
  ball: '<circle cx="12" cy="12" r="9.500"/><circle cx="8.800" cy="8.500" r="2.600" fill="#fff" opacity=".85"/>',
  horn: '<path d="M20 3v16l-9-4H8.500l1.500 6H6.500L5 15a5 5 0 0 1 0-9.500h6z"/>',
  bolt: '<path d="M13.500 1.500 3.500 14h6.200l-1.200 8.500L19.500 9.500h-6.500z"/>',
  build: '<path d="M2 20h20v2H2zM5 18V6h2.500V3h2V6H22v2.500h-2V12h-2V8.500H9.500V18z"/>',
  sound: '<path d="M3 9v6h4l6 5V4L7 9zm12.500-1.500a6 6 0 0 1 0 9m2.300-11.800a9.500 9.500 0 0 1 0 14.600" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  mute: '<path d="M3 9v6h4l6 5V4L7 9z"/><path d="m16 9 6 6m0-6-6 6" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  note: '<path d="M8 4.500 20 2v14.500a3.500 3 0 1 1-2.500-2.900V7L10.500 8.500v10a3.500 3 0 1 1-2.500-2.900z"/>',
  up: '<path d="m12 3 8.500 9H16v9H8v-9H3.500z"/>',
  down: '<path d="m12 21 8.500-9H16V3H8v9H3.500z"/>',
  undo: '<path d="M9 4v4h5.500a6.500 6.500 0 0 1 0 13H6v-2.800h8.500a3.700 3.700 0 0 0 0-7.400H9v4L2.500 9.400z"/>',
  gift: '<path d="M2.500 7.500h19V12h-19zM4 13.500h7V22H4zm9 0h7V22h-7zM12 7C8 7 6 5.500 6 4s3.500-3 6 3c2.500-6 6-4.500 6-3s-2 3-6 3z"/>',
  bulb: '<path d="M12 2a7.500 7.500 0 0 1 4 13.800V18H8v-2.200A7.500 7.500 0 0 1 12 2zM8.500 19.500h7V22h-7z"/>',
  card: '<path d="M5 2h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm13.500 4 1.800.5a2 2 0 0 1 1.400 2.400L18.500 21a2 2 0 0 1-1 1.200z"/>',
  home: '<path d="M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z"/>',
  heart: '<path d="M12 21S2.500 15 2.500 8.500A5 5 0 0 1 12 6.300a5 5 0 0 1 9.500 2.200C21.500 15 12 21 12 21z"/>',
  food: '<path d="M6 2h1.500v7H9V2h1.500v7.500A3 3 0 0 1 8.500 12v10H6V12A3 3 0 0 1 4 9.500V2h1.500zm11.500 0v20H15v-8h-2V7c0-3 2-5 4.500-5z"/>',
  close: '<path d="m5 3 7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z"/>',
  crash: '<path d="M3 3h5v5l3 2-2 3 4 2-1 6H3zm10 0h8v18h-6l1-7-4-2 2-3-1-2z"/>',
};
export const ic = (k, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${I[k] ?? I.star}</svg>`;
export const secIc = (s) => `<span class="sic" style="--c:${COL[s]}">${ic(s)}</span>`;
export const mainOf = (card) => Object.entries(card.w ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0] ?? card.effect?.sectors?.[0] ?? card.effect?.sector ?? "common";
const MEDAL = { bronze: ["#e9a46a", "#b8703a"], silver: ["#dfe6f2", "#9aa7be"], gold: ["#ffd95a", "#e29a00"] };
/** 메달 그림(🥉🥈🥇 대신 한 벌로) */
export const medal = (k, on = true) => { const [a, b] = on ? MEDAL[k] : ["#e7ebf4", "#c6cddd"]; return `<svg class="medal ${on ? "on" : ""}" data-m="${k}" viewBox="0 0 40 48"><path d="M10 0h8l4 16-8 4z" fill="${on ? "#ef5a6f" : "#d5dbe8"}"/><path d="M30 0h-8l-4 16 8 4z" fill="${on ? "#3d8bfd" : "#e0e5ef"}"/><circle cx="20" cy="31" r="15" fill="${b}"/><circle cx="20" cy="30" r="13" fill="${a}"/><path d="m20 21 2.800 5.800 6.200.8-4.500 4.300 1.100 6.200-5.600-3-5.600 3 1.100-6.200-4.500-4.300 6.200-.8z" fill="${b}"/></svg>`; };
/** 동그란 게이지: v 0~1.5. mark = 하한선 눈금 자리(값은 부르는 쪽이 계수에서 읽어 준다) */
export function ring(v, color, { size = 48, max = 1.5, mark = 0, w = 5 } = {}) {
  const r = (size - w) / 2, C = 2 * Math.PI * r, t = Math.max(0, Math.min(1, v / max)), a = (mark / max) * 2 * Math.PI - Math.PI / 2;
  return `<svg class="ring" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#e4e9f5" stroke-width="${w}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${C * t} ${C}" transform="rotate(-90 ${size / 2} ${size / 2})"/>${mark ? `<circle cx="${size / 2 + r * Math.cos(a)}" cy="${size / 2 + r * Math.sin(a)}" r="2.200" fill="#2b2d42"/>` : ""}</svg>`;
}
export function spark(list, color, w = 90, ht = 26) {
  if (list.length < 2) return "";
  const lo = Math.min(...list), hi = Math.max(...list), k = hi - lo || 1;
  const p = list.map((v, i) => `${((i / (list.length - 1)) * (w - 6) + 3).toFixed(1)},${(ht - 4 - ((v - lo) / k) * (ht - 8)).toFixed(1)}`);
  return `<svg class="spark" width="${w}" height="${ht}" viewBox="0 0 ${w} ${ht}"><polyline points="${p.join(" ")}" fill="none" stroke="${color}" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${p.at(-1).split(",")[0]}" cy="${p.at(-1).split(",")[1]}" r="3" fill="${color}"/></svg>`;
}
// 받침에 맞는 토씨
const has = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && (c - 0xac00) % 28 > 0; };
/** 으로/로 — ㄹ 받침은 「로」 */
export const ro = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00, k = c >= 0 && c < 11172 ? c % 28 : 0; return w + (k && k !== 8 ? "으로" : "로"); };
export const iga = (w) => w + (has(w) ? "이" : "가"), eul = (w) => w + (has(w) ? "을" : "를");
