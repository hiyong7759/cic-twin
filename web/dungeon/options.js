// 설정 값 — 화면·소리·조작을 사람마다 맞추는 값 한 벌. 규칙(피해·보상)은 여기 없다.
// 존재 이유: 큰 게임이라면 있어야 할 설정(시점 감도, 상하 반전, 밝기, 글자 크기, 번쩍임 줄이기 등)이 없었다
//   (사용자 2026-12-23 "이런 자잘한 것들 일반적인 게임들하고 비슷한 수준으로 맞춰줘", "일반 게임이란 AAA게임을 뜻한다").
// 바뀌는 정보: 아래 값(이 브라우저 localStorage 에만). 보안·개인정보: 해당 없음(바깥으로 나가는 것 없음).
export const DEF = {
  coach: true,                                                   // 처음 겪는 일마다 한 번씩 뜨는 안내
  ui: 0,                                                         // 화면 표시 크기 %(0 = 화면 크기에 맞춰 저절로)
  edge: 0,                                                       // 화면 끝에 붙는 표시를 안쪽으로 모으는 정도 %(0 = 화면 끝, 100 = 좁은 화면만큼 가운데로)
  text: 100, nums: true, calm: false, shake: false,              // 글자 크기 %, 피해 숫자, 번쩍임 줄이기, 화면 흔들림(처음은 끔: 사용자 2026-12-22 "왜 이렇게 흔들려 화면이")
  quality: 'auto', bright: 100, glow: 100, fps: false, cap: 0,           // 그림 품질, 밝기 %, 빛 번짐 %, 초당 장면 수 보기
  foe: 'red', walkT: false, namesT: false, swap: false,           // 적·위험 표시 색(red·yellow·white·sky), 걷기·이름 보기를 누를 때마다 바꾸기, 좌우 스틱 바꾸기
  fov: 58, camC: 100, camT: 100,                                 // 뒤따라가는 시점의 시야각(위아래로 보이는 각 °), 카메라 거리 %: 뒤따라가는 시점·위에서 보는 시점(휠로 바꾼 것도 여기 남는다)
  hMap: true, hGoal: true, hMenu: true, hWay: 'on',               // 화면에 보일 것: 작은 지도, 목표 글, 아래 창 단추, 발밑 길 화살표(on·mark 찍은 곳만·off)
  caps: false,                                                   // 소리 자막: 화면에 글이 없는 소리를 글과 방향으로
  mono: false, away: true,                                       // 양쪽 귀에 같은 소리, 다른 창으로 가면 소리 끄기
  loot: 'all', mapN: false, mapW: 110,                           // 떨어진 장비 이름표 거르기(all·magic·rare·up), 작은 지도 북쪽 고정, 작은 지도에 보이는 너비(m)
  bagSort: 'new',                                                // 가방 줄 세우기: new 들어온 차례, late 새로 얻은 것부터, grade 등급 높은 것부터, power 성능 높은 것부터, kind 종류끼리
  bagWide: false,                                                // 가방에서 장비 칸을 접고 물건을 넓게 보기
  cur: 'mid',                                                    // 마우스 표시 크기: mid·big·huge, sys = 컴퓨터 기본 모양
  sensM: 100, sensP: 100, invY: false, dead: 22, rumble: 100,    // 마우스·패드 시점 감도 %, 상하 반전, 스틱이 반응하기 시작하는 기울기 %, 진동 세기 %
};
const KEY = 'dungeon.opt';
export const opt = { ...DEF };
try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEF) if (typeof s[k] === typeof DEF[k]) opt[k] = s[k]; if (localStorage.getItem('dungeon.rumble') === '0' && s.rumble === undefined) opt.rumble = 0; } catch { /* 저장소를 못 쓰면 처음 값으로 */ }
let hook = () => {};
export const onOpt = (fn) => { hook = fn; for (const k in DEF) fn(k, opt[k]); };   // 값을 화면·카메라에 실제로 먹이는 곳(main.js applyOpt)
export function setOpt(k, v) { opt[k] = v; try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch { /* 이번에만 적용 */ } hook(k, v); }
