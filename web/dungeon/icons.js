// 그림 아이콘 한 벌 — 스킬·개조 부품·속성 칩·재료·상태·메뉴.
// 존재 이유: 글자 한 자("기"·"휩")로는 무엇인지 한눈에 알 수 없다. 액션 RPG(PoE2)처럼 칸마다 그림으로 알아보게 한다
//   (사용자 2026-12-22 "ui가 매우 엉성해 poe2 벤치마킹해서 개선해"). 그림은 모두 이 파일에서 직접 그린 것이고 다른 게임의 그림을 쓰지 않는다.
// 48×48 칸 기준. currentColor = 그 아이콘의 빛깔, 흰색 = 가장 밝은 곳. 글은 고정 이름뿐이라 그대로 HTML 로 넣어도 안전하다.
const L = 'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
const W = 'fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const F = 'fill="currentColor"', H = 'fill="currentColor" opacity=".35"';
const SHIELD = 'M24 5 40 11V23Q40 36 24 44 8 36 8 23V11Z';
const BOLT = 'M27 4 11 27H22L19 44 37 19H26Z';
const DROP = 'M24 5Q38 23 38 31A14 13 0 0 1 10 31Q10 23 24 5Z';

// 이름 → [빛깔, 그림]
const ART = {
  // 기본 공격은 팔 부품 계열마다 다르다
  '기본 공격:날': ['#7ff4ff', `<path ${H} d="M4 44Q8 12 44 4 30 22 4 44Z"/><path ${F} d="M7 41Q14 17 43 5 27 21 7 41Z"/><path ${W} d="M9 39Q18 19 40 7"/><path ${L} opacity=".6" d="M22 44Q34 34 42 20"/>`],
  '기본 공격:충격': ['#ffb35c', `<path ${H} d="M24 2 29 14 42 8 36 20 47 25 35 30 40 43 28 36 23 47 18 35 5 41 12 29 1 23 13 19 8 6 20 13Z"/><rect ${F} x="13" y="15" width="22" height="19" rx="5"/><path ${W} d="M18 16V25M24 16V25M30 16V25M15 28H33"/>`],
  '기본 공격:사출': ['#ff8fe0', `<path ${H} d="M3 45 26 16 34 24Z"/><path ${F} d="M24 14 41 4 44 7 34 24 28 26 22 20Z"/><path ${W} d="M28 18 39 8"/><path ${L} opacity=".7" d="M6 30 16 22M20 42 27 33"/>`],
  '기본 공격:장치': ['#a9ff7a', `<circle ${H} cx="24" cy="24" r="20"/><path ${F} d="M24 11 35 17.5V30.5L24 37 13 30.5V17.5Z"/><circle cx="24" cy="24" r="5" fill="#fff"/><path ${L} d="M24 11V4M35 30.5 41 34M13 30.5 7 34"/>`],
  휩쓸기: ['#5fb4ff', `<path ${H} d="M24 4A20 20 0 1 1 5 30L13 27A12 12 0 1 0 24 12Z"/><path ${F} d="M24 4A20 20 0 0 1 43 30L36 28A13 13 0 0 0 24 9Z"/><path ${W} d="M25 6A18 18 0 0 1 41 28"/><circle cx="24" cy="24" r="4" fill="#fff"/>`],
  파동: ['#a98bff', `<path ${H} d="M4 36 36 4 44 12 12 44Z"/><path ${L} d="M9 25Q19 27 23 39M17 17Q30 20 31 31M27 9Q38 12 39 22"/><path ${W} d="M8 40 40 8M40 8H31M40 8V17"/>`],
  잔상: ['#ff7ad6', `<g ${F}><g opacity=".25"><circle cx="13" cy="14" r="5"/><path d="M5 40 9 21H17L20 40Z"/></g><g opacity=".5"><circle cx="23" cy="13" r="5.5"/><path d="M15 41 19 20H28L31 41Z"/></g><circle cx="35" cy="11" r="6"/><path d="M26 43 30 19H40L44 43Z"/></g><path ${W} d="M32 22 30 38"/>`],
  반격막: ['#6dffcf', `<path ${H} d="${SHIELD}"/><path ${L} d="${SHIELD}"/><path ${F} d="M24 13 27 21 35 21 29 26 31 34 24 29 17 34 19 26 13 21 21 21Z"/><path ${W} d="M2 8 7 12M46 8 41 12M2 34 8 32M46 34 40 32"/>`],
  '디지털 비': ['#5fb4ff', `<path ${H} d="M2 2H46V46H2Z"/><g ${F}><rect x="8" y="5" width="4" height="15"/><rect x="18" y="13" width="4" height="19"/><rect x="28" y="4" width="4" height="13"/><rect x="38" y="14" width="4" height="17"/></g><g fill="#fff"><rect x="8" y="24" width="4" height="4"/><rect x="18" y="36" width="4" height="4"/><rect x="28" y="21" width="4" height="4"/><rect x="38" y="35" width="4" height="4"/></g><path ${L} opacity=".6" d="M4 44H44"/>`],
  데이터: ['#7dffb2', `<path ${H} d="M8 11V37A16 7 0 0 0 40 37V11Z"/><g ${L}><ellipse cx="24" cy="11" rx="16" ry="6"/><path d="M8 11V37A16 6 0 0 0 40 37V11M8 20A16 6 0 0 0 40 20M8 29A16 6 0 0 0 40 29"/></g><path ${W} d="M14 24V25M20 26V27M14 33V34"/>`],
  회로: ['#ffd95a', `<rect ${H} x="5" y="5" width="38" height="38" rx="3"/><path ${L} d="M5 14H17L24 21V32L31 39H43M43 12H32V21M5 33H15"/><g fill="#fff"><circle cx="24" cy="21" r="3.5"/><circle cx="32" cy="22" r="3"/><circle cx="16" cy="33" r="3"/></g>`],
  네트워크: ['#62f0ff', `<path ${H} d="M24 8 41 37H7Z"/><path ${L} d="M24 9 40 36H8ZM24 9V27M8 36 24 27 40 36"/><g fill="#fff"><circle cx="24" cy="9" r="5"/><circle cx="8" cy="36" r="5"/><circle cx="40" cy="36" r="5"/></g><circle ${F} cx="24" cy="27" r="5"/>`],
  신호: ['#ff8fe0', `<path ${L} d="M14 34A15 15 0 0 1 14 13M34 34A15 15 0 0 0 34 13"/><path ${L} opacity=".5" d="M7 41A25 25 0 0 1 7 6M41 41A25 25 0 0 0 41 6"/><path ${F} d="M22 25 16 45H32L26 25Z"/><circle cx="24" cy="23" r="5" fill="#fff"/>`],
  스캔: ['#7dffb2', `<path ${H} d="M3 24Q24 2 45 24 24 46 3 24Z"/><path ${L} d="M3 24Q24 4 45 24 24 44 3 24Z"/><circle ${F} cx="24" cy="24" r="9"/><circle cx="24" cy="24" r="4" fill="#fff"/><path ${W} d="M24 3V9M24 39V45"/>`],
  인터페이스: ['#69c8ff', `<rect ${H} x="4" y="15" width="28" height="27"/><rect ${L} x="4" y="15" width="28" height="27"/><rect fill="#13264d" x="15" y="6" width="29" height="26"/><rect ${L} x="15" y="6" width="29" height="26"/><path ${W} d="M15 13H44M20 20H31M20 26H37"/>`],
  씨앗비: ['#a9ff7a', `<g ${F}><path d="M10 4Q17 12 10 20 3 12 10 4Z"/><path d="M38 9Q45 17 38 25 31 17 38 9Z"/><path d="M24 2Q29 8 24 14 19 8 24 2Z" opacity=".5"/></g><path ${L} d="M24 44V26"/><path ${F} d="M24 31Q12 32 10 22 22 21 24 31ZM24 27Q36 28 39 30 34 39 24 33Z"/><path ${W} d="M10 8V15M38 13V20"/>`],
  쏟아짐: ['#8dff8d', `<path ${F} d="M8 5H36L31 16H15Z"/><path ${H} d="M16 16H30L34 36H12Z"/><path ${L} d="M19 17V33M26 17V29"/><ellipse ${F} cx="24" cy="39" rx="20" ry="6"/><ellipse cx="20" cy="38" rx="7" ry="2" fill="#fff"/>`],
  전력망: ['#ffe066', `<path ${L} opacity=".45" d="M4 14H44M4 34H44M14 4V44M34 4V44"/><path ${F} d="${BOLT}"/><path ${W} d="M25 10 15 25"/>`],
  '중계 사슬': ['#62f0ff', `<g transform="rotate(-42 24 24)"><rect ${L} x="-2" y="17" width="21" height="14" rx="7"/><rect ${L} x="29" y="17" width="21" height="14" rx="7"/><path ${W} d="M13 24H35"/></g><path ${W} d="M33 6 37 10M9 36 13 40"/>`],
  '추적 신호': ['#ff7a8f', `<circle ${H} cx="26" cy="22" r="18"/><circle ${L} cx="26" cy="22" r="16"/><circle ${L} cx="26" cy="22" r="8"/><path ${W} d="M26 1V9M47 22H39"/><path ${F} d="M3 45 9 29 19 39Z"/><path ${W} d="M13 35 26 22"/>`],
  감시막: ['#9fd0ff', `<path ${H} d="${SHIELD}"/><path ${L} d="${SHIELD}"/><path ${F} d="M12 23Q24 11 36 23 24 35 12 23Z"/><circle cx="24" cy="23" r="4" fill="#fff"/>`],
  태풍막: ['#8ee6ff', `<circle ${H} cx="24" cy="24" r="21"/><path ${L} d="M24 24Q30 18 33 25 34 36 23 36 10 34 12 21 16 7 30 9 44 13 43 29"/><path ${W} d="M24 24Q20 28 18 23"/><path ${L} opacity=".5" d="M5 36Q8 42 15 44"/>`],
  덮어쓰기: ['#ffe066', `<path ${H} d="M5 13H29V43H5Z"/><path ${L} d="M5 13H29V43H5Z"/><path fill="#3a2d08" d="M17 5H43V33H17Z"/><path ${L} d="M17 5H43V33H17Z"/><path ${F} d="M22 27 24 20 36 8 41 13 29 25Z"/><path ${W} d="M26 20 36 11"/>`],
  // 가두기에서 이어지는 스킬(SKL-17)
  가두기: ['#4fe3ff', `<circle ${H} cx="24" cy="24" r="17"/><path ${L} d="M31 8A17.5 17.5 0 1 0 41 20"/><path ${W} d="M41 20 45 13M41 20 34 16"/><g ${F}><circle cx="18" cy="22" r="3.5"/><circle cx="28" cy="20" r="3.5"/><circle cx="24" cy="30" r="3.5"/></g>`],
  모으기: ['#b79bff', `<circle ${H} cx="24" cy="24" r="8"/><circle cx="24" cy="24" r="5" fill="#fff"/><path ${L} d="M4 4 15 15M15 7V15H7M44 4 33 15M33 7V15H41M4 44 15 33M15 41V33H7M44 44 33 33M33 41V33H41"/>`],
  터뜨리기: ['#ff6ade', `<path ${H} d="M24 1 29 14 42 6 34 19 47 24 34 29 42 42 29 34 24 47 19 34 6 42 14 29 1 24 14 19 6 6 19 14Z"/><path ${F} d="M24 11 27 19 36 16 30 24 36 32 27 29 24 37 21 29 12 32 18 24 12 16 21 19Z"/><circle cx="24" cy="24" r="4" fill="#fff"/>`],
  '긴 줄': ['#5dffcf', `<path ${L} d="M4 38Q12 6 24 24T44 10"/><path ${W} d="M4 38Q12 6 24 24T44 10" opacity=".7"/><circle ${F} cx="4.5" cy="38" r="4"/><path ${F} d="M47 5 36 7 43 16Z"/>`],
  '한 몸': ['#b79bff', `<path ${L} d="M13 15 35 13M13 15 24 36M35 13 24 36"/><g ${F}><circle cx="13" cy="15" r="8"/><circle cx="35" cy="13" r="8"/><circle cx="24" cy="36" r="8"/></g><path ${W} d="M13 15 35 13 24 36Z"/>`],
  '연쇄 터짐': ['#ff6ade', `<polygon ${F} points="14,3 17,11 25,9 20,16 25,23 17,21 14,29 11,21 3,23 8,16 3,9 11,11"/><polygon ${F} opacity=".7" points="35,18 37,24 44,23 40,28 44,34 37,33 35,40 33,33 26,34 30,28 26,23 33,24"/><polygon ${F} opacity=".45" points="16,33 18,37 22,36 20,40 22,44 18,43 16,47 14,43 10,44 12,40 10,36 14,37"/><path ${W} d="M18 19 31 26M31 31 20 38"/>`],
  '불타는 울타리': ['#5dffcf', `<ellipse ${L} cx="24" cy="38" rx="20" ry="7"/><path ${F} opacity=".8" d="M4 36Q3 26 9 20 9 27 13 24 12 14 19 7 19 17 24 18 24 11 29 5 33 13 31 21 35 22 38 18 45 27 44 36Q24 48 4 36Z"/><path ${W} d="M14 36Q14 29 18 25M25 38Q23 30 28 23M34 36Q36 31 34 28"/>`],
  '통째 봉인': ['#ffffff', `<circle ${H} cx="24" cy="24" r="21"/><circle ${L} cx="24" cy="24" r="20"/><path ${F} d="M24 6 28 20 42 24 28 28 24 42 20 28 6 24 20 20Z"/><circle cx="24" cy="24" r="4" fill="#2b1060"/>`],
  // 개조 부품: 팔 넷·피부·신경
  '팔:날': ['#8fe9ff', `<path ${F} opacity=".55" d="M17 47 16 32 23 27 31 32 30 47Z"/><path ${F} d="M18 30Q16 15 33 1 34 20 28 30Z"/><path ${W} d="M22 27Q22 15 31 6M17 37H30"/><circle cx="23.5" cy="33" r="2.6" fill="#fff"/>`],
  '팔:충격': ['#ffb35c', `<path ${F} opacity=".55" d="M17 47V31H31V47Z"/><rect ${F} x="8" y="4" width="32" height="26" rx="5"/><path ${W} d="M16 5V16M24 5V16M32 5V16M12 22H36M18 38H30"/>`],
  '팔:사출': ['#ff9be4', `<path ${F} opacity=".55" d="M15 47 13 30H34L32 47Z"/><path ${F} d="M12 31V18H17V2H23V18H25V2H31V18H36V31Z"/><path ${W} d="M20 5V24M28 5V24M17 38H31"/>`],
  '팔:장치': ['#a9ff7a', `<path ${F} opacity=".55" d="M18 47V33H30V47Z"/><path ${F} d="M24 4 38 12V28L24 36 10 28V12Z"/><circle cx="24" cy="20" r="6" fill="#fff"/><path ${L} d="M10 12 3 8M38 12 45 8M24 4V0"/>`],
  피부: ['#b9b2ff', `<path ${F} opacity=".5" d="M10 7 24 12 38 7 45 17 37 23 35 44H13L11 23 3 17Z"/><path ${L} d="M10 7 24 12 38 7 45 17 37 23 35 44H13L11 23 3 17Z"/><path ${W} d="M24 13V43M15 23H33M16 32H32"/><circle cx="24" cy="23" r="3.4" fill="#fff"/>`],
  신경: ['#ff9be4', `<path ${F} opacity=".45" d="M24 5Q41 4 42 21 42 30 34 34V43H16V34Q6 30 6 20 8 5 24 5Z"/><path ${L} d="M24 5Q41 4 42 21 42 30 34 34V43H16V34Q6 30 6 20 8 5 24 5Z"/><path ${W} d="M24 12V34M24 18 15 14M24 24 33 18M24 30 16 26"/><g fill="#fff"><circle cx="15" cy="14" r="2.4"/><circle cx="33" cy="18" r="2.4"/><circle cx="16" cy="26" r="2.4"/></g>`],
  // 재화·재료
  크롬: ['#e8e6ff', `<path ${F} opacity=".4" d="M24 3 42 13.5V34.5L24 45 6 34.5V13.5Z"/><path ${L} d="M24 3 42 13.5V34.5L24 45 6 34.5V13.5Z"/><path ${W} d="M31 18A9 9 0 1 0 31 30"/>`],
  // 상태
  젖음: ['#5b93ff', `<path ${F} d="${DROP}"/><path ${W} d="M17 30Q17 37 23 38"/>`],
  감전: ['#7fe3ff', `<path ${F} d="${BOLT}"/>`],
  과열: ['#ff8a4a', `<path ${F} d="M25 3Q40 17 38 30 36 44 24 45 11 44 10 31 11 22 18 17 18 24 22 24 27 16 25 3Z"/><path fill="#fff" opacity=".85" d="M25 27Q32 33 29 39 24 43 20 39 18 33 25 27Z"/>`],
  꺼짐: ['#9a9ab0', `<path ${L} d="M15 12A17 17 0 1 0 33 12M24 4V24"/>`],
  감염: ['#7dff7d', `<circle ${F} cx="24" cy="24" r="11"/><path ${L} d="M24 3V12M24 36V45M3 24H12M36 24H45M9 9 16 16M32 32 39 39M39 9 32 16M16 32 9 39"/><g fill="#0b2410"><circle cx="21" cy="21" r="2.6"/><circle cx="28" cy="26" r="2.6"/></g>`],
  막: ['#66d9ff', `<path ${H} d="${SHIELD}"/><path ${L} d="${SHIELD}"/><path ${W} d="M24 12V36"/>`],
  // 메뉴·칸
  skills: ['#d9d0ff', `<path ${F} d="M24 3 29 18 45 19 32 28 37 44 24 34 11 44 16 28 3 19 19 18Z"/>`],
  inv: ['#d9d0ff', `<path ${L} d="M16 14V10A8 8 0 0 1 32 10V14"/><path ${F} d="M8 14H40L43 43H5Z"/><rect x="19" y="23" width="10" height="7" fill="#150c30"/>`],
  know: ['#d9d0ff', `<path ${F} d="M4 8Q15 5 23 11V43Q14 37 4 40ZM44 8Q33 5 25 11V43Q34 37 44 40Z"/>`],
  grow: ['#d9d0ff', `<path ${F} d="M5 28H14V43H5ZM19 17H29V43H19ZM34 5H43V43H34Z"/>`],
  job: ['#d9d0ff', `<path ${L} d="M24 11 10 35M24 11 38 35"/><g ${F}><circle cx="24" cy="10" r="8"/><circle cx="10" cy="36" r="8"/><circle cx="38" cy="36" r="8"/></g>`],
  help: ['#d9d0ff', `<path ${L} stroke-width="5" d="M14 16Q14 6 24 6 35 6 35 16 35 22 24 26V32"/><circle ${F} cx="24" cy="41" r="3.6"/>`],
  esc: ['#d9d0ff', `<path ${L} stroke-width="5" d="M7 12H41M7 24H41M7 36H41"/>`],
  잠김: ['#5f5590', `<path ${L} d="M15 22V15A9 9 0 0 1 33 15V22"/><rect ${F} x="10" y="21" width="28" height="22" rx="3"/>`],
  LMB: ['#fff', `<rect ${L} x="11" y="4" width="26" height="40" rx="13"/><path ${F} d="M23 5V20H11V17Q11 6 23 5Z"/>`],
  RMB: ['#fff', `<rect ${L} x="11" y="4" width="26" height="40" rx="13"/><path ${F} d="M25 5V20H37V17Q37 6 25 5Z"/>`],
};
export const ATTR_HEX = { 전기: '#5fd8ff', 물: '#5b93ff', 열: '#ff8a4a', 바이러스: '#6bff6b' };
const ATTR_ART = { 전기: '감전', 물: '젖음', 열: '과열', 바이러스: '감염' };
const wrap = (c, body) => `<svg viewBox="0 0 48 48" style="color:${c}" aria-hidden="true">${body}</svg>`;
// 이름으로 그림 하나. 모르는 이름이면 빈 문자열(부르는 쪽이 글자로 대신한다)
export const art = (name) => (ART[name] ? wrap(...ART[name]) : '');
// 키울 카드 그림(RSH-03): 같은 스킬이라도 크게·빠르게·세게마다 무엇이 달라지는지를 그린다.
// 존재 이유: 스킬 그림만 넣었더니 세 장이 다 같아 보였다(사용자 2026-12-23 "카드도 이미지가 다 똑같은 것도 많고"). 움직이는 부분은 style.css 의 .g-*
const at = (name, x, y, k, o = 1) => `<g transform="translate(${x - 24 * k} ${y - 24 * k}) scale(${k})" opacity="${o}">${ART[name]?.[1] || ''}</g>`;
const spike = (n, r0, r1, cx = 60, cy = 60) => Array.from({ length: n * 2 }, (_, i) => { const a = i * Math.PI / n - Math.PI / 2, r = i % 2 ? r0 : r1; return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`; }).join(' ');
const GROW_ART = {
  크게: {   // 모양이 어떻게 넓어지는지
    둘레: (n) => `<circle class="g-ring" cx="60" cy="60" r="54" ${L} stroke-dasharray="70 14"/><circle class="g-ring b" cx="60" cy="60" r="42" ${L} opacity=".55" stroke-dasharray="34 10"/><circle cx="60" cy="60" r="54" ${F} opacity=".12"/>${at(n, 60, 60, 1.25)}`,
    관통: (n) => [-34, 34, 0].map((d) => `<g transform="rotate(${d} 60 108)"><path class="g-run" ${F} opacity="${d ? 0.6 : 1}" d="M60 6 74 32H66V98H54V32H46Z"/><path ${W} opacity=".9" d="M60 14V92"/></g>`).join('') + at(n, 60, 96, 0.8),
    장판: (n) => [[24, 92, 17], [50, 72, 20], [82, 42, 26]].map(([x, y, r], i) => `<g class="g-pop" style="--i:${i}"><circle cx="${x}" cy="${y}" r="${r}" ${F} opacity=".22"/><circle cx="${x}" cy="${y}" r="${r}" ${L}/><circle cx="${x}" cy="${y}" r="${r * 0.55}" ${W} opacity=".7"/></g>`).join('') + at(n, 86, 38, 0.8),
    밀침: (n) => `<path class="g-ring" ${L} d="M18 84A50 50 0 0 1 102 84"/><path class="g-ring b" ${L} opacity=".6" d="M8 62A58 58 0 0 1 112 62"/><path ${W} d="M28 38 14 24M14 34V24H24M92 38 106 24M106 34V24H96M60 24V6M53 13 60 6 67 13"/>${at(n, 60, 78, 1.15)}`,
    '한 명': (n) => `<polygon class="g-ring" points="${spike(9, 30, 57)}" ${F} opacity=".3"/><polygon points="${spike(9, 22, 42)}" ${F} opacity=".75"/><circle cx="60" cy="60" r="13" fill="#fff"/>${at(n, 26, 94, 0.95)}`,
  },
  빠르게: (n) => `<g class="g-dash">${[[8, 30, 40], [2, 48, 30], [6, 66, 42], [0, 84, 34], [14, 100, 26]].map(([x, y, w]) => `<path ${L} opacity=".55" d="M${x} ${y}H${x + w}"/>`).join('')}</g>${at(n, 44, 62, 1.1, 0.22)}${at(n, 58, 60, 1.25, 0.45)}${at(n, 76, 58, 1.45)}<g transform="translate(94 94)"><circle r="19" fill="#0b0620" stroke="currentColor" stroke-width="3"/><path class="g-hand" ${W} stroke-width="3" d="M0 0V-12"/><path ${W} stroke-width="3" d="M0 0 7 4M0 -19V-24M-5 -25H5"/></g>`,
  세게: (n) => `<polygon class="g-ring" points="${spike(12, 40, 58)}" ${F} opacity=".25"/>${at(n, 60, 58, 1.75)}<path ${W} stroke-width="3" opacity=".9" d="M14 18 24 32 18 38 30 50M106 18 96 32 102 38 90 50"/>${[0, 1, 2].map((i) => `<path class="g-up" style="--i:${i}" fill="#fff" d="M46 ${112 - i * 12} 60 ${101 - i * 12} 74 ${112 - i * 12} 74 ${118 - i * 12} 60 ${107 - i * 12} 46 ${118 - i * 12}Z" opacity="${0.95 - i * 0.25}"/>`).join('')}`,
};
export const growColor = (name, how) => (how === '빠르게' ? '#7dffb4' : how === '세게' ? '#ff8ad0' : ART[name]?.[0] || '#8f86c8');   // 크게 = 스킬 색, 빠르게·세게 = 제 색. 스킬 하나로 세 장이 나와도 색부터 다르다
export function growArt(name, how, shape) { const g = how === '크게' ? GROW_ART.크게[shape] || GROW_ART.크게.둘레 : GROW_ART[how]; return `<svg viewBox="0 0 120 120" style="color:${growColor(name, how)}" aria-hidden="true">${g(name)}</svg>`; }
export const artColor = (name) => ART[name]?.[0] || '#8f86c8';
// 속성 그림(번개·물방울·불꽃·바이러스), 재료 = 속성 빛깔의 결정, 칩 = 네모 칩 안에 속성 그림
export const attrArt = (a) => art(ATTR_ART[a]);
export const matArt = (a) => wrap(ATTR_HEX[a] || '#c79bff', `<path ${F} opacity=".5" d="M24 3 39 17 33 42H15L9 17Z"/><path ${L} d="M24 3 39 17 33 42H15L9 17Z"/><path ${W} d="M9 17H39M24 3 18 17 24 42 30 17Z"/>`);
export const chipArt = (a) => wrap(ATTR_HEX[a] || '#c79bff', `<path ${L} d="M15 3V9M24 3V9M33 3V9M15 39V45M24 39V45M33 39V45M3 15H9M3 24H9M3 33H9M39 15H45M39 24H45M39 33H45"/><rect fill="#140b2c" stroke="currentColor" stroke-width="3" x="9" y="9" width="30" height="30" rx="3"/><g transform="translate(14 14) scale(.42)">${ART[ATTR_ART[a]]?.[1] || ''}</g>`);
export const partArt = (it) => art(it.slot === 'arm' ? '팔:' + it.family : it.slot === 'skin' ? '피부' : '신경');
