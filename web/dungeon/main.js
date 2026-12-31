// 던전 게임 모드 입구 — 불러오기, 고정 틱 돌리기, 키보드·마우스, 화면 위 띠·창, 저장.
// 존재 이유: PC 에서 키보드로 걷고 마우스로 겨눠 스킬을 쏘며 도시를 돌고 균열을 정리하게 한다. 싸움은 불 켜진 문의 건물 안에서만 한다(CTY-08).
//   조작·화면 배치는 액션 RPG(PoE2) 방식(사용자 2026-12-16 "UI랑 플레이하는 느낌을 베끼라"), 글씨·색은 우리 것.
//   규칙은 engine/(순수 함수)에만 있고, 여기는 입력을 틱 입력·행동으로 넘기고 결과를 보여 준다(DGE-01, DGE-07).
//   지도 모드(web/main.js 등)의 상태·함수는 부르지 않는다(DG-04).
import { bagCount, bagFull, sealTotal, worn, boxesOf, makeCtx, newGame, step, advance, mobsOf, planRift, atGate, upgradeSave, inSets, maxHp, maxMp, armAttr, synergyOn, wantAttr, skillDamage, skillCd, castSize, emergeProgress, upgradeCost, gearDelta, chipPow, xpNeed, npcSpots, GROW, growTier, growBalanced, growBonus, GRADE as JGRADE, jobGrade, jobMax, jobTitles, jobScore, jobConds, jobWay, jobStars, skillSlots, ultLeft } from './engine/game.js';
import { isRush, atDoor, fitOf, chipFit, knownTrait, nearBox, rushLeft, rushEdge, grown, growStep as stepOf, RUSH_ROOM } from './engine/rush.js';
import { isBoss, inRoom, roomOf, bossOf, bossEdge, nextBoss, BOSS_ROOM } from './engine/boss.js';
import { Talk } from './talk.js';
import { PLACE_NAME, BOSSES, BOSS_IDS, PEN_TREE, PEN_ROOT, USE_ATTR, viewOf, FAMILIES, PART_NAME, ATTRS, HABIT, TRAIT_ATTR, TRAIT_RESIST, SKILL_DOES, STAGE_DOES, FIN_DOES } from './engine/data.js';
import { pathSvg } from './path.js';
import { stageOf, finEvery, STAGES } from './engine/stage.js';
import { View, itemName, gatesOf, gateName, nearGate } from './view.js';
import { penHas, penPoints, penNext } from './engine/pen.js';
import { MANUAL, GROUPS, COACH, WORDS } from './manual.js';
import { wayKey } from './way.js';
import { art, artColor, growArt, growColor, attrArt, matArt, chipArt, partArt } from './icons.js';
import { prime, loadSound, hear, setEar, setSpots, SFX, MUSIC, sfxOn, setSfx, sfxVol, setVol, musicOn, setMusic, musVol, setMusVol, fxVol, setFxVol, setMono, setAway } from './sfx.js';
import { opt, setOpt, onOpt, DEF } from './options.js';
import { menu } from './menu.js';
import { dev, BRAND_NAME, brandOf, padBind, setPadBind, padOf, setKeyboardNames, keyEl, rich, refreshKeys, padWord } from './keys.js';
import { catchUp, lastSave, loadSave, writeSave, putSave, loadOld, dropOld, keepCopy, loadCopy, claim, onTaken, saveFailed, useSlot, slotNow, SLOTS, toFile, checkFile } from './store.js';

const $ = (q) => document.querySelector(q);
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'on') e.addEventListener('click', v); else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (v !== undefined && v !== false && v !== null) e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null) e.append(c); return e; };
// 왼쪽 위 상태 아이콘에 마우스를 올리면 뜨는 풀이(PoE2 의 버프·디버프 설명)
const BUFF_NOTE = { 젖음: '물에 젖었다. 시간이 지나면 마른다.', 감전: '전기에 맞아 잠깐 움직이지 못한다.', 과열: '열이 쌓인다. 100%가 되면 잠시 꺼진다.', 꺼짐: '과열로 꺼졌다. 움직이지도 공격하지도 못한다.', 감염: '바이러스에 감염돼 계속 체력이 준다.', 막: '실드 계열 직업 스킬의 막 — 받는 피해가 줄어든다.', 덮어쓰기: '오버라이터의 덮어쓰기 — 모든 스킬의 재사용 시간이 없다.', 데이터: '아카이버의 데이터 조각 — 몹을 봉인할수록 쌓이고, 데이터 스킬을 쓰면 한꺼번에 터진다.' };
const FAM_NOTE = { 날: '빠르게 자주 벤다', 충격: '느리지만 세게 친다', 사출: '멀리서 쏜다', 장치: '깔아 둔 것이 오래 간다' };   // GER-03 표 풀이
// 계열이 바꾸는 값을 표에서 그대로 읽어 적는다(숨은 수치 없음). 재사용 시간은 줄어드는 쪽이 좋다
const famStats = (f) => Object.entries(ctx.C['ger.family_mod'][f] || {}).map(([k, v]) => [{ 재사용: '재사용 시간', 지속: '지속 시간' }[k] || k, `${v > 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}%`, (v > 1) !== (k === '재사용')]);
const GRADE = ['일반', '마법', '희귀'];                       // 장비 등급 0·1·2 → 장르 관례 이름·색(r-0·r-1·r-2)
const SLOT_KEYS = ['LMB', 'RMB', 'Q', 'E', 'R', 'T'];         // 스킬 칸: 0 = 기본 공격(팔 부품), 1~ = 장착 스킬
const KEY_NAME = { LMB: '왼', RMB: '오', Q: 'Q', E: 'E', R: 'R', T: 'T' };
// 키 바꾸기: 싸움·이동·창 여는 키까지 모두 바꿀 수 있다. Esc·Enter·화살표만 고정(메뉴에서 길을 잃지 않게). 이 브라우저에만 저장
const BIND_DEF = { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', walk: 'ShiftLeft', run: 'KeyX', dodge: 'Space', pick: 'KeyF', Q: 'KeyQ', E: 'KeyE', R: 'KeyR', T: 'KeyT', flask0: 'Digit1', flask1: 'Digit2', names: 'AltLeft',
  map: 'Tab', photo: 'KeyP', view: 'KeyV', quick: 'KeyG', inv: 'KeyI', skills: 'KeyK', know: 'KeyL', grow: 'KeyC', job: 'KeyJ', help: 'KeyH', mute: 'KeyM' };
const BIND_NAME = { up: '앞으로', left: '왼쪽으로', down: '뒤로', right: '오른쪽으로', walk: '걷기', run: '계속 달리기', dodge: '구르기', pick: '줍기·말 걸기', Q: '스킬 칸 2', E: '스킬 칸 3', R: '스킬 칸 4', T: '스킬 칸 5', flask0: '체력 물약', flask1: '마나 물약', names: '몹 이름 모두 보기', map: '큰 지도', photo: '사진 찍기', view: '보는 시점 바꾸기', quick: '바로 입장', inv: '가방', skills: '스킬', know: '지식·도감', grow: '행동 기록', job: '직업 지도', help: '도움말', mute: '소리 끄고 켜기' };
const BIND_HEAD = { up: '움직이기', Q: '싸우기', map: '길·창' };
const FIXED_KEYS = /^(Escape|Enter|NumpadEnter|Arrow|F\d|Meta|ContextMenu|CapsLock)/;
const norm = (c) => c.replace(/^(Shift|Alt|Control)Right$/, '$1Left');   // 왼쪽·오른쪽 Shift 는 같은 키로 친다
const bind = (() => { try { return { ...BIND_DEF, ...JSON.parse(localStorage.getItem('dungeon.keys') || '{}') }; } catch { return { ...BIND_DEF }; } })();
const codeLabel = (c) => ({ ShiftLeft: 'Shift', AltLeft: 'Alt', ControlLeft: 'Ctrl', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', Backspace: '지우기', Mouse2: '휠', Mouse4: '옆1', Mouse5: '옆2' }[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, '숫자판 '));
const bindOf = (c) => Object.keys(bind).find((a) => bind[a] === norm(c));
// 설명서(manual.js)는 처음 키로 적혀 있다 — 보여 줄 때 바꾼 키로 갈아 끼운다
const boundLabel = (k) => { const w = /^[^( ]+/.exec(k)?.[0], a = Object.keys(BIND_DEF).find((q) => codeLabel(BIND_DEF[q]) === w); return a && (w === k || k[w.length] === '(') ? codeLabel(bind[a]) + k.slice(w.length) : k; };
// 설명서 글 속의 키는 {pick:F} 처럼 동작과 처음 키를 같이 적는다. 여기서는 바꾼 키로, manual.md 에서는 처음 키로 나온다
const boundText = (t) => t.replace(/\{(\w+):[^}]+\}/g, (_, a) => codeLabel(bind[a]));
function syncKeyNames() { for (const k of ['Q', 'E', 'R', 'T']) KEY_NAME[k] = codeLabel(bind[k]); }
syncKeyNames();
const KB_FIXED = { esc: 'Esc', tabL: 'Q', tabR: 'E', lock: '오른쪽 클릭', boost: 'Shift+클릭', ok: 'Enter', back: 'Esc', undo: 'R', lr: '← →', ud: '↑ ↓', dpad: '화살표', card0: '1', card1: '2', card2: '3' };
setKeyboardNames((a) => KEY_NAME[a] ?? (bind[a] ? codeLabel(bind[a]) : KB_FIXED[a]));   // 화면의 단추 표시(keys.js)에 지금 키보드 이름을 준다
let rebindPad = null;   // 바꾸는 중인 패드 동작
let rebinding = null;   // 바꾸는 중인 동작(다음 키 누름을 받음)
const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString('ko-KR');   // 오래 하면 여섯 자리가 된다: 세 자리마다 쉼표를 찍어 한눈에 읽게
const fmt2 = (n) => String(Math.round(n * 100) / 100);
const whole = (n) => fmt(Math.floor(n));
// 그림 칸(icons.js): 스킬 그림은 이름으로, 기본 공격은 지금 낀 팔 부품 계열로 고른다. 그림이 없는 이름이면 첫 글자
const pic = (html, cls = 'ic') => { const s = el('span', { class: cls }); s.innerHTML = html; return s; };   // 넣는 글은 icons.js 의 고정 그림뿐
const skillArtName = (id) => (id === '기본 공격' ? '기본 공격:' + (state?.gear?.arm?.family || '날') : id);
const skillIc = (id) => { const h = art(skillArtName(id)); return h ? pic(h) : el('span', { class: 'ic' }, id[0]); };
const skillTint = (id) => '--c:' + artColor(skillArtName(id));

const tipOn = (e, fn) => { e.addEventListener('mouseenter', () => { const t = fn(); if (t) showTip(t, e); }); e.addEventListener('mouseleave', hideTip); return e; };

let ctx, view, state, prevPos = new Map(), acc = 0, last = performance.now(), saveAt = 0;
const keys = new Set(), held = [];                          // held: 누르고 있는 스킬 칸 키(나갈 수 있는 것 가운데 마지막에 누른 것이 우선)
const mouse = { x: innerWidth / 2, y: innerHeight / 2, gx: 0, gy: 0, overUi: false };
let groundTip = null;   // 지금 설명을 띄운 바닥 장비 id
const stage = { saves: [], bad: [], pick: null, show: null, get saved() { return this.saves[slotNow()] || null; } };   // 첫 화면 뒤에 보일 도시와, 이어할 저장
let pendDodge = false, pendFlask = null, armedUpgrade = false, drag = null;
let heldChip = null, chipAt = -999;   // 집은 속성 칩: 누르면 집고, 꽂을 부품을 누르면 꽂힌다. 끌어 놓기만 되던 때는 눌러도 반응이 없어 칩을 모으고도 못 꽂았다(GER-13)

boot().catch((e) => { window.bootFail?.(e); console.error(e); });   // 안내는 wait.js 가 보인다
// 불러오는 화면: 막대와 도움말 한 줄. 도움말은 이 게임에서 실제로 그런 것만 적는다
const TIPS = ['불 켜진 문에 들어가면 그 건물만의 싸움이 시작된다. 길에서는 싸우지 않는다.', '기본 공격은 가까운 적에게 저절로 나간다. 구르기와 스킬에 집중해도 된다.', '노란 바닥은 곧 공격이 떨어질 자리다. 구르는 동안은 맞지 않는다.', '레벨은 없다. 걷기·때리기·피하기처럼 한 만큼 그 행동이 자란다.', '봉인을 이어서 하면 소리의 음이 올라간다.', '쓰러져도 가진 것과 숙련은 그대로다. 보상 상자만 없다.', '같은 등급 장비 셋을 모으면 한 등급 위 하나로 합칠 수 있다.', '눈이 피로하면 설정에서 번쩍임 줄이기를 켠다.'];
const loading = { seen: new Map(), pct: 0, set(p, t) { if ($('#msg').classList.contains('bad')) return; /* 못 받은 뒤에도 다른 파일은 계속 온다: 그 진행률이 「다시 시도」 안내를 덮어 지웠다 */ this.pct = Math.max(this.pct, p); $('#msg .lb i').style.width = this.pct + '%'; $('#msg .lt').textContent = t || `불러오는 중 ${Math.round(this.pct)}%`; },
  file(u, a, b) { this.seen.set(u, b ? Math.min(1, a / b) : 0.5); let q = 0; for (const v of this.seen.values()) q += v; this.set((q / Math.max(8, this.seen.size)) * 86); }, tips() { let i = Math.floor(Math.random() * TIPS.length); const n = () => { $('#msg .tipline').textContent = TIPS[i++ % TIPS.length]; }; n(); this.timer = setInterval(n, 4500); } };

async function boot() {
  const [coef, city] = await Promise.all([fetch('./data/coef.json').then((r) => r.json()), fetch('./data/city.json').then((r) => r.json())]);
  ctx = makeCtx(coef, city);
  view = new View($('#view'), $('#over'), $('#minimap'));
  window.__dungeon = { ver, get state() { return state; }, ctx, view, act, mouse, keys, patch: (fn) => { state = fn(structuredClone(state)); renderHud(true); } };   // 화면 검사(playwright)용 엿보기·자리 옮기기(혼자 하는 게임이라 막을 것이 없음)
  if (sfxOn()) prime(); const snd = loadSound(); loading.tips(); await view.load('./', (u, a, b) => loading.file(u, a, b));
  loading.set(90, '도시에 불을 켜는 중'); await new Promise((r) => setTimeout(r, 30)); await view.warm(ctx); await Promise.race([snd, new Promise((r) => setTimeout(r, 4000))]); loading.set(100);   // 소리가 늦으면 기다리지 않고 시작한다
  { const near = (re) => (view.city?.props?.sets || []).filter((s) => re.test(s.mesh.name)).flatMap((s) => Array.from({ length: s.n }, (_, i) => [s.pos[i * 3], -s.pos[i * 3 + 2]])); setSpots({ crowd: near(/^p_man_/), grill: near(/^p_stall_food/), hum: near(/^p_(vending|kiosk)/) }); }   // 사람·음식 노점·자판기 자리(곁에 가면 소리가 난다)
  setEar((x, y) => { const R = state?.runner; if (!R) return [0, 0]; const [a] = view.chase.toView(x - R.x, y - R.y); return [a / 10, Math.hypot(x - R.x, y - R.y)]; });
  view.onZoom = (k, v) => setOpt(k, Math.round(v * 100)); onOpt(applyOpt); menu.setup(PAGES, (k) => (k === 'ok' ? SFX.menuOk() : k === 'back' ? SFX.panel(false) : SFX.ui()), () => { if (menu.page === 'first') paintShades(opt.bright); document.body.classList.toggle('ontitle', menu.has('title')); document.body.classList.toggle('bare', menu.on && menu.page !== 'opt' && menu.page !== 'first'); if (menu.on !== document.body.classList.contains('onmenu')) { document.body.classList.toggle('onmenu', menu.on); $('#toasts').replaceChildren(); } hideTip(); if (!menu.on) rebinding = rebindPad = null; });
  const back = await readSaves();
  if (!stage.saved) { const i = back.map((q, k) => [stage.saves[k] ? q.at || 1 : 0, k]).sort((a, b) => b[0] - a[0])[0]; if (i[0]) useSlot(i[1]); }   // 예전 저장(도시에 몹이 있던 때)은 새 모양으로 바꿔 잇는다
  onTaken(() => state && state.mode !== 'start' && state, () => { showTitle(); menu.push('taken'); readSaves().then(() => menu.paint()); });   // 칸을 다시 읽는다: 내가 새로 시작해 채운 칸을 비었다고 알고 있으면 「새로 시작」이 다른 창의 진행을 덮어쓴다
  let told = -1e9; saveFailed(() => { if (performance.now() - told > 60000) { told = performance.now(); toast('저장하지 못했다 — 브라우저 저장 공간을 확인한다', 'warn'); } });
  showTitle();
  bindInput(); dressHud();
  clearInterval(loading.timer); $('#msg').hidden = true;   // 저장까지 읽은 뒤에 끈다 — 먼저 끄면 느린 컴퓨터에서 빈 화면이 잠깐 보인다
  requestAnimationFrame(frame);
}

// 저장 칸을 모두 읽는다. 읽을 수 없으면 이어하기를 누를 때 둔 한 벌로 잇고, 그것도 안 되면 「읽을 수 없음」으로 남겨 새로 시작이 덮어쓰지 않게 한다(DGE-10)
async function readSaves() {
  await catchUp();
  const ids = Array.from({ length: SLOTS }, (_, i) => i), back = await Promise.all(ids.map((i) => loadSave(i))), copy = await Promise.all(ids.map((i) => loadCopy(i))), old = await Promise.all(ids.map((i) => loadOld(i)));
  const ok = (q) => { try { if (![1, 2, 3].includes(q?.state?.v) || q.state.mode === 'start') return null; const s = upgradeSave(q.state, ctx); advance({ ...structuredClone(s), fx: [] }, [{ x: 0, y: 0 }], ctx); playedLine(s); return s; } catch { return null; } };
  stage.bad = []; stage.saves = back.map((q, i) => { const s = ok(q); if (s || !q || q.state?.mode === 'start') return s; stage.bad[i] = ok(copy[i]) ? 'copy' : 'lost'; return ok(copy[i]); }); stage.old = old.map(ok);
  return back;
}

// 아래 띠에 그림과 설명 달기(한 번만): 메뉴 단추 그림, 물약·정화도·메뉴에 마우스를 올리면 뜨는 설명
function dressHud() {
  for (const b of document.querySelectorAll('.menus button')) { b.innerHTML = art(b.dataset.panel); b.append(keyEl(b.dataset.panel, 'mk')); tipOn(b, () => ({ head: [b.getAttribute('aria-label')], rows: [] })); }
  for (const k of [0, 1]) { $('#flask' + k).querySelector('b').replaceWith(keyEl('flask' + k, 'key')); tipOn($('#flask' + k), () => ({ head: [`${k ? '마나' : '체력'} 물약`], rows: [['v', `남은 모금 ${fmt(state.runner.flasks?.[k] ?? ctx.C['cbt.flask_max'])} / ${ctx.C['cbt.flask_max']}`], ['d', '몹을 봉인하면 채워진다']] })); }
  tipOn($('#xpBar'), () => ({ head: ['구역 정화도', `${Math.round(state.zones.z0.purify)}%`], rows: [['v', `거리 밝기 ${litStep()} / ${ctx.C['cty.light_steps']}단계`], ['d', `한 칸이 5%다. ${100 / ctx.C['cty.light_steps']}%마다 거리가 한 단계 밝아진다`]] }));
}

// 처음 시작(흐름 1~3): 팔 부품 하나를 고른다(SKL-14)
// 현실 지도(/)로 나가기 — 메뉴(Esc)와 첫 화면의 단추. 하던 판을 저장한 뒤 링크로만 넘어간다. 지도의 상태·함수는 부르지 않는다(DG-04)
// 나가기 전에 저장한다. 저장이 안 되면 말없이 나가지 않는다 — 나가는 순간 마지막 저장 뒤에 한 것이 사라지므로, 다시 해 보거나 파일로 받아 둘 길을 먼저 준다
async function leaveSafe(go) { if (!state || await writeSave(state)) return go(true); SFX.no(); menu.push('unsaved', go); }
const goMap = () => leaveSafe(() => { leaving = true; location.href = '../'; });
// 처음 켰는지: 이 브라우저에 진행도 설정도 없을 때 한 번만 「처음 맞추기」 쪽을 띄운다(CBT-10)
function firstTime() { try { if (localStorage.getItem('dungeon.first') || localStorage.getItem('dungeon.opt') || stage.saves?.some(Boolean) || stage.bad?.some(Boolean)) return false; localStorage.setItem('dungeon.first', '1'); if (matchMedia('(prefers-reduced-motion: reduce)').matches) setOpt('calm', true); return true; } catch { return false; } }
// 첫 화면: 살아 있는 도시를 천천히 도는 카메라 앞에 메뉴를 띄운다. 첫 누름 뒤에야 소리가 나는 브라우저 규칙도 여기서 풀린다
function showTitle() {
  stage.show = stage.saved?.mode === 'field' ? stage.saved : step(newGame('title', ctx), { t: 'pickArm', family: '날' }, ctx);   // 싸움터에서 저장했으면 배경은 처음 자리의 도시로(저장하지 않는다)
  state = null; $('#hud').hidden = true; closeCenter(); closePanels(); view.chase.yaw = Math.atan2(stage.show.runner.fy, stage.show.runner.fx) + 2.4; view.chase.pitch = 0.12; menu.show('title'); if (firstTime()) menu.push('first');
}
const toTitle = () => leaveSafe((ok) => { if (ok) stage.saves[slotNow()] = { ...structuredClone(state), fx: [] }; showTitle(); if (!ok) readSaves().then(() => menu.paint()); });
function startScreen() {
  state = null; menu.close();
  $('#hud').hidden = true; closePanels();
  center('start', el('div', { class: 'title' }, 'NEON-V 균열'),
    el('p', {}, '디지털 이세계의 혁신도시. 길에서는 싸우지 않는다 — 불 켜진 문을 찾아 건물에 들어가면 그 건물만의 싸움이 시작된다.'),
    el('h2', {}, '시작 팔 부품을 고르세요'), el('p', { class: 'dim' }, '싸움터에서 다른 팔 부품을 주우면 도시에서 언제든 바꿔 끼울 수 있다.'),
    el('div', { class: 'fams' }, FAMILIES.map((f, i) => el('div', { class: 'fam', style: '--c:' + artColor('팔:' + f), on: () => startWith(f) }, pic(art('팔:' + f)), el('b', {}, f), el('span', {}, FAM_NOTE[f]), el('div', { class: 'fst' }, famStats(f).map(([k, v, good]) => el('i', { class: good ? 'up' : 'dn' }, `${k} ${v}`))), el('kbd', { class: 'k1' }, `${i + 1}`)))),
    keyHelp(), el('button', { style: 'margin-top:12px', on: showTitle }, '뒤로'));
}
const kb = (k) => el('kbd', {}, k);
function keyHelp() {   // 짧은 안내(시작 화면·메뉴). 내용은 manual.js 한 곳에서 온다
  const row = (names) => names.map((n) => { const m = MANUAL.find((x) => x.name === n); return [m.name, m.kb, m.pad[0], m.name === '기본 공격' ? '(폭주에서는 저절로)' : '']; });
  // 지금 쥔 기기의 단추만 보인다(body.pad 가 바뀌면 그 자리에서 바뀐다)
  const two = (a, b) => [el('span', { class: 'k1' }, a), el('span', { class: 'p1' }, b)];
  return el('div', { class: 'keys' }, '키보드·마우스와 컨트롤러(Xbox·PlayStation·Switch) 모두 됩니다 — ',
    ...row(['이동', '구르기(회피)', '기본 공격']).flatMap(([n, k, p, x]) => [n + ' ', ...two(k.map((q) => kb(boundLabel(q))), padWord(p) || kb(p)), x && ' ' + x, ' · ']),
    ...two(kb(codeLabel(bind.help)), padWord('Start')), ' 전체 조작표');
}
const COACH_G = '처음 안내', help = { tab: '전체', q: '' };
function helpPanel() { return [head('도움말', () => { openL = null; renderPanels(); }), ...helpBody(help.tab, true)]; }
// 갈래를 고르거나 낱말을 쳐서 찾는다. 쉰 줄 가까운 표를 처음부터 훑지 않게(CBT-10)
function helpBody(tab, chips) {
  const list = el('div', { class: 'helplist' }), q = el('input', { type: 'search', class: 'hq', placeholder: '찾기 — 구르기, 합성, 지도…', 'aria-label': '도움말에서 찾기' }), draw = () => list.replaceChildren(...helpCards(chips ? help.tab : tab, help.q)); q.value = help.q; q.addEventListener('input', () => { help.q = q.value; draw(); top(); });
  const top = () => { if (chips) $('#panelL').scrollTop = 0; };   // 고르면 맨 위부터
  const bar = chips && el('div', { class: 'hbar' }, ...['전체', ...GROUPS, COACH_G].map((g) => el('button', { class: g === help.tab ? 'on' : '', on: (e) => { help.tab = g; e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.textContent === g)); draw(); top(); } }, g))); draw();
  return [el('p', { class: 'dim' }, `키보드·마우스와 컨트롤러를 둘 다 쓸 수 있고, 마지막에 만진 쪽에 맞춰 화면의 단추 그림이 바뀐다. 지금은 ${dev.pad ? BRAND_NAME[dev.brand] + ' 컨트롤러' : '키보드·마우스'}.`), ...(chips ? [el('div', { class: 'hstick' }, bar, q)] : [q]), list];
}
function helpCards(tab, q) {
  const kbs = (a, raw) => (a.length ? a.flatMap((k, i) => [i ? ' ' : '', kb(raw ? k : boundLabel(k))]) : '—');   // 바꾼 키가 있으면 바뀐 키로 보임
  const pads = (a) => (a.length ? a.flatMap((k, i) => [i ? ' ' : '', padWord(k) || kb(k)]) : '—'), words = q.toLowerCase().split(/\s+/).filter(Boolean), hit = (...t) => { const x = t.join(' ').toLowerCase(), y = x.replace(/\s/g, ''); return words.every((w) => x.includes(w) || y.includes(w)); };
  const L = GROUPS.filter((g) => tab === '전체' || tab === g).map((g) => [g, MANUAL.filter((m) => m.g === g && hit(m.name, boundText(m.text), m.g, ...m.kb.map(boundLabel), ...m.pad)).map((m) => el('div', { class: 'mrow' },
    el('b', {}, m.name), el('div', { class: 'mk' }, ...((p) => (dev.pad ? p.reverse() : p))([el('span', {}, '키보드 ', ...[].concat(kbs(m.kb, /카드 클릭|화살표|→/.test(m.kb.join(''))))), el('span', {}, '컨트롤러 ', ...[].concat(pads(m.pad)))])), el('p', {}, boundText(m.text))))]);
  if (tab === '전체' || tab === COACH_G) L.push([COACH_G, Object.values(COACH).map(([t, x, p]) => [t, (dev.pad && p) || x]).filter(([t, x]) => hit(t, x)).map(([t, x]) => el('div', { class: 'mrow' }, el('b', {}, t), el('div', { class: 'mk' }), el('p', {}, ...rich(x))))]);
  const out = L.filter(([, r]) => r.length).map(([g, r]) => el('div', { class: 'card manual' }, el('div', { class: 't' }, g), ...r)); return out.length ? out : [el('p', { class: 'dim' }, `「${q}」 이(가) 든 설명이 없다. 다른 말로 찾거나 「전체」를 고른다.`)];
}
function firstHint() {   // 처음 안내를 꺼 둔 사람에게만: 켜져 있으면 안내가 하나씩 알려 준다.
  if (opt.coach) return;   // 처음 한 번만: 조작을 모르는 사람이 막히지 않게 도움말 위치를 알려 준다(manual.js 에서 문구를 만든다)
  try { if (localStorage.getItem('dungeon.hint')) return; localStorage.setItem('dungeon.hint', '1'); } catch { return; }
  const k = (n) => MANUAL.find((m) => m.name === n);
  toast(dev.pad ? '{ls} 이동 · 싸움터에서 기본 공격은 저절로 · {dodge} 구르기 · {esc} 메뉴' : `${k('이동').kb.map(boundLabel).join('')} 이동 · 싸움터에서 기본 공격은 저절로 · {dodge} 구르기 · {help} 도움말 (컨트롤러도 됩니다)`, 'mag');
}
// 저장 공간이 모자랄 때 브라우저가 진행을 지우지 않게 부탁한다. 파이어폭스는 물음 창이 떠서 놀이를 막으므로 빼 둔다(DGE-10)
function askKeep() { if (!/Firefox/.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {}); }
function enterPlay() { litWas = wayWas = waySel = null; waitBn.length = 0; slotSeen = 0; askKeep(); loadMark(); loadSeen(); loadPin(); LOG.length = 0; seenItem.clear(); for (const x of allItems()) seenItem.add(x.id); firstHint(); $('#hud').hidden = false; prevPos = new Map(); still = fighting() && !state.run.dead && state.run.phase === 'fight' ? { n: 0, t: performance.now() } : null; renderHud(true); if (state.run?.dead) deathBox(); else if (state.run?.phase === 'done') clearBox(state.run.reward); else if (state.run?.phase === 'pick') pickBox(); }

// 한 번 행동은 규칙부 step 으로(DGE-04)
function act(a) {
  if (!state) return;
  const was = a.t === 'fit' && { ...state.gear }; state = step(state, a, ctx); if (was) { const o = Object.values(was).find((p) => p?.slot && state.gear[p.slot]?.id === a.item); if (o && bagSeq) bagSeq = bagSeq.map((id) => (id === a.item ? o.id : id)); } else if (a.t === 'merge' || a.t === 'setUse') bagSeq = null; if (was) fitSay(a.item, was); if (a.t === 'plug') plugSay(a);
  handleFx(state.fx);
  renderHud(true);
  const q = writeSave(state); if (SAVE_AT.includes(a.t)) q.then((ok) => ok && savedMark());   // 저장이 안 됐으면 「저장됨」을 띄우지 않는다
}

// ───────── 고정 틱(CBT-07): 화면 프레임과 따로 tick_ms 마다. 가방·스킬 같은 창을 열어도 멈추지 않는다 ─────────
// 메뉴(Esc)를 보는 동안만 멈춘다 — PoE2 를 혼자 할 때 메뉴를 열면 멈추는 것처럼. 설정을 바꾸는 사이에 맞지 않게
// (도움말 H 는 창처럼 흐른다: 표를 띄워 둔 채 해 보며 익히는 사람이 있다)
const pausedNow = () => menu.on || !!still;
// 싸우다 끊은 판을 이어 하면, 화면이 다 켜질 때까지 멈춰 있다가 아무 단추나 누르면 흐른다(DGE-10) — 화면이 아직 검은데 맞거나, 손을 올리기 전에 싸움이 시작되지 않게
let still = null;
const stillFor = () => performance.now() - still.t, stillReady = () => still.n >= 20 || (still.n >= 3 && stillFor() > 1500);   // 시점이 자리 잡을 스무 장. 화면이 느린 컴퓨터는 1.5초면 넘어간다
function wake() { if (!still || menu.on || stillFor() < 700) return; if (!stillReady()) { still.want = true; return; } still = null; renderHud(true); }   // 0.7초 안의 것은 「이어하기」를 누른 손이다. 그 뒤에 누른 것은 아직 자리가 안 잡혔어도 기억했다가 시작한다 — 버리면 눌러도 반응이 없는 것으로 보인다
function stillStep() { if (!still) return; still.n++; if (menu.on || !fighting()) still = null; else if (still.want || keys.size || (dev.pad && (pad.mx || pad.my || pad.btn.some(Boolean)))) wake(); }
// 폭주 박자(sfx.js MUSIC): 싸우는 동안만 깔리고, 30초마다 두꺼워지고, 카드를 고르는 동안 작아진다. 끝 10초는 초읽기
let tickAt = 0;
function beat() {
  const run = state && inRoom(state) ? state.run : null, go = !!run && !run.dead && (run.phase === 'fight' || run.phase === 'pick') && !pausedNow() && !document.hidden && sfxOn() && musicOn();
  MUSIC.town(!run && state?.mode === 'field' && !document.hidden && sfxOn() && musicOn());   // 도시에서는 느린 곡이 깔린다
  if (!go) return MUSIC.stop(); MUSIC.start(); MUSIC.tense(state.cb.mobs.some((m) => m.elite && !m.sealed)); MUSIC.level(run.kind === 'boss' ? Math.min(2, bossOf(state)?.phase || 0) : Math.min(2, Math.floor(run.time * ctx.dt / ctx.C['rsh.pick_s']))); MUSIC.duck(run.phase === 'pick'); if (run.kind === 'boss') return;   // 보스전은 시간이 아니라 보스의 단계를 따라 두꺼워지고, 초읽기가 없다
  const n = Math.ceil(rushLeft(state, ctx)); if (n <= 10 && n > 0 && n !== tickAt) { tickAt = n; SFX.tick(n); }
}
// 창을 가리거나 닫을 때 바로 저장하고, 첫 화면으로 돌아와 보면 다른 창에서 한 만큼 새로 읽는다
const saveNow = () => { if (state && state.mode !== 'start') writeSave(state); }; addEventListener('pagehide', () => { saveNow(); if (state && state.mode !== 'start') lastSave(state); });
document.addEventListener('visibilitychange', () => { checkVer(); if (document.hidden) { MUSIC.stop(); MUSIC.town(false); saveNow(); } else if (!state && menu.has('title') && stage.saves) readSaves().then(() => menu.paint()); });
// 싸우다 실수로 탭을 닫거나 새로 고치면(Ctrl+W·R 은 이동·스킬 키 바로 옆이다) 브라우저가 한 번 묻는다. 안전한 곳에서는 묻지 않는다
let leaving = false, gfxLost = false;
addEventListener('beforeunload', (e) => { if (leaving || gfxLost || !fighting()) return; saveNow(); e.preventDefault(); e.returnValue = ''; });
// 컨트롤러만 쓰면 컴퓨터는 아무도 없는 줄 알고 화면을 끈다. 컨트롤러로 노는 동안만 켜 두고, 멈추거나 창을 가리면 놓는다
const awake = { lock: null, busy: false };
async function keepAwake() {
  const want = !!state && dev.pad && !menu.on && !document.hidden; if (awake.busy || want === !!(awake.lock && !awake.lock.released) || !navigator.wakeLock) return;
  awake.busy = true; try { if (want) awake.lock = await navigator.wakeLock.request('screen'); else { await awake.lock.release(); awake.lock = null; } } catch { /* 배터리 아끼기 등으로 거절되면 그대로 둔다 */ }
  awake.busy = false;
}
setInterval(keepAwake, 2000);
// 켜 둔 사이 새 판이 올라오면 알린다. 싸우는 중에는 말하지 않고, 다시 여는 것은 언제나 플레이어가 고른다
// 올라오는 몇 초 동안은 옛 파일과 새 파일이 섞여 오므로, 1분 사이를 두고 같은 새 번호를 두 번 봐야 새 판으로 친다
const ver = { fresh: false, told: false, at: -1e9, seen: '', gap: 6e4 };
async function checkVer() {
  const mine = $('meta[name="ver"]')?.content, now = performance.now(); if (!mine || ver.fresh || document.hidden || now - ver.at < ver.gap) return; ver.at = now;
  try { const r = await fetch('./ver.json', { cache: 'no-store' }), j = r.ok && await r.json(); if (typeof j?.v !== 'string') return; if (j.v !== mine && j.v === ver.seen) { ver.fresh = true; if (menu.on) menu.paint(); } ver.seen = j.v === mine ? '' : j.v; } catch { /* 인터넷이 끊겼으면 다음에 */ }
}
setInterval(() => { if (performance.now() - ver.at > (ver.seen ? ver.gap : 3e5)) checkVer(); if (ver.fresh && !ver.told && state?.mode === 'field' && !menu.on) { ver.told = true; toast('새 판이 나왔다 — 메뉴 {esc} 에서 다시 열면 이어진다'); } }, 2000);
const verRow = () => ver.fresh && { name: '새 판으로 다시 열기', cls: 'big', note: '게임이 새로 고쳐졌다. 저장하고 다시 열면 하던 데서 이어진다.', run: () => leaveSafe(() => { leaving = true; location.reload(); }) };
// 그래픽이 끊기면(드라이버 갱신·메모리 부족·잠자기) 화면이 검게 멎는다. 바로 저장하고 까닭과 다시 여는 단추를 보인다
$('#view').addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); if (gfxLost) return; gfxLost = true; MUSIC.stop(); saveNow(); if (document.pointerLockElement) document.exitPointerLock();
  const m = $('#msg'), playing = state && state.mode !== 'start'; m.hidden = false; m.classList.add('bad');
  m.querySelector('.lt').replaceChildren('컴퓨터의 그래픽이 잠깐 끊겼습니다.' + (playing ? ' 진행은 방금 저장했습니다.' : ''), el('small', {}, '다시 열면 이어서 할 수 있습니다. 자주 그러면 설정 → 화면에서 그림 품질을 낮춰 보세요.'), el('button', { on: () => location.reload() }, '다시 열기'));
  m.querySelector('button').focus();
});
// 한 장을 그리다 잘못돼도 다음 장은 그린다 — 소품 하나 때문에 게임이 통째로 멎은 적이 있다(2026-12-23). 잘못은 숨기지 않고 한 번씩 알린다
const wrong = new Set();
let drawn = 0;   // 장면 수 제한(설정): 노트북이 뜨겁거나 팬 소리가 클 때 1초에 그리는 장 수를 줄인다
function frame(now) { requestAnimationFrame(frame); if (gfxLost) { if ([...(navigator.getGamepads?.() || [])].some((g) => g?.buttons[0]?.pressed)) location.reload(); return; } if (opt.cap && now - drawn < 1000 / opt.cap - 2) return; drawn = now; try { draw(now); } catch (e) { const k = String(e?.message || e); if (!wrong.has(k)) { wrong.add(k); reportError(e); } } }
function draw(now) {
  if (state && opt.cap !== 30) view.pace(now - last);   // 장면이 밀리면 선명도를 낮춘다
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  lookStep();
  pollPad(); legend(); stillStep();
  const paused = !!state && pausedNow(); beat(); $('#toasts').classList.toggle('side', !!state && inRoom(state));   // 싸움터 건물에서는 알림을 왼쪽 옆으로 — 싸움과 카드를 가리지 않게
  if (paused) { pendDodge = false; pendFlask = null; tap.k = null; }   // 멈춘 동안 누른 구르기·물약은 버린다(닫자마자 저절로 나가지 않게)
  if (state && state.mode !== 'start' && !paused) {
    if (now > pickT && (keys.has(bind.pick) || (dev.pad && pad.btn[0])) && !openL && !openR && $('#center').hidden) { const g = lootList()[0]; if (g) { pickT = now + 160; tryPick(g); } }   // 줍기 단추를 누르고 있으면 닿는 것을 이어서 줍는다
    const g = view.screenToGround(mouse.x, mouse.y); if (g) { mouse.gx = g[0]; mouse.gy = g[1]; }
    if (pad.aiming) { const a = padAimPoint(); mouse.gx = a[0]; mouse.gy = a[1]; }   // 패드를 쓰는 동안은 마우스 대신 오른쪽 스틱·자동 조준
    if (looking()) { const R = state.runner; mouse.gx = R.x + R.fx * 8; mouse.gy = R.y + R.fy * 8; }   // 둘러보는 동안 러너는 가던 쪽을 본다
    acc += dt;
    const T = ctx.dt; let n = 0;
    const inputs = [];
    while (acc >= T && n < 5) { acc -= T; n++; inputs.push(curInput(n === 1)); }
    if (n) {
      prevPos = snapshot(state); if (!slowOn()) worldPrev = prevPos;
      state = advance(state, inputs, ctx);
      if (slowOn()) { if ((state.run.beat - 1) % ctx.C['edg.slow_rate'] < n) worldPrev = prevPos; const q = new Map(worldPrev); q.set('runner', prevPos.get('runner')); prevPos = q; }
      handleFx(state.fx); { const R = state.runner, f = state.mode === 'rift'; hear(state, { inside: f, run: R.moving > ctx.C['fld.walk_speed'] * 0.65, low: f && !state.run.dead && state.run.phase === 'fight' && R.hp < maxHp(state, ctx) * 0.3, quiet: !!state.run?.dead }); }
      renderHud(false);
      if (now > saveAt) { saveAt = now + 5000; writeSave(state); }
    }
  }
  curtain(); if (opt.fps) fpsStep(now);
  if (!state && stage.show) { view.chase.on = true; if (!document.body.classList.contains('calm')) view.chase.yaw += dt * 0.045; view.render(stage.show, null, ctx, 1, dt); return; }
  { const on = slowOn(), k = on && ctx.C['edg.slow_rate']; view.worldA = on ? ((state.run.beat - 1) % k + Math.min(1, acc / ctx.dt)) / k : null; document.body.classList.toggle('slowmo', on); }
  view.render(state, prevPos, ctx, Math.min(1, acc / ctx.dt), paused && !still ? 0 : dt, hoverMob()); talkStep(dt);   // 멈춘 동안은 효과·흔들림도 그 자리에. 이어 할 때(still)는 시점이 제자리를 잡게 둔다
}
// 사진 찍기(CBT-10): 화면의 글과 표시를 모두 감추고 돌아다니며, 원하면 그림 파일로 내려받는다. 게임은 멈추지 않는다
let photoOn = false;
function photo(on) { if (on === photoOn || (on && (!state || menu.on || boxOpen()))) return; photoOn = on; if (on) closePanels(); view.photo = on; document.body.classList.toggle('photo', on); view.bigMap = false; if (on) toast(dev.pad ? '{ok} 사진 저장 · {back} 끝내기' : 'Enter 사진 저장 · {photo} 끝내기'); }
function shoot() {
  // 느린 컴퓨터에서 선명도를 낮춰 놓았어도 사진 한 장만은 온전한 크기로 그린다
  const low = view.budget; view.budget = 8.4e6; view.resize(); view.render(state, prevPos, ctx, 1, 0);
  $('#view').toBlob((q) => { if (!q) return toast('사진을 만들지 못했다', 'warn'); const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19).replace(/[T:]/g, '-'), a = el('a', { href: URL.createObjectURL(q), download: `네온균열_${d}.png` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); toast('사진을 내려받았다'); });
  view.budget = low; view.resize();
}
// 장소가 바뀌는 순간은 검게 덮었다가 연다 — 화면이 툭 바뀌지 않게
let placeKey = '';
function curtain() { const k = !state ? 'title' : state.mode + (state.run?.place ?? state.run?.rift ?? ''); if (k === placeKey) return; const first = !placeKey; placeKey = k; if (first) return; const f = $('#fade'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
const fps = { n: 0, t: 0 }; function fpsStep(now) { fps.n++; if (now - fps.t < 500) return; $('#fps').textContent = `초당 ${Math.round((fps.n * 1000) / (now - fps.t))}장`; fps.n = 0; fps.t = now; }
let savedT = 0; const SAVE_AT = ['pickArm', 'box', 'leave', 'quick', 'travel']; function savedMark() { const e = $('#saved'); e.classList.add('on'); clearTimeout(savedT); savedT = setTimeout(() => e.classList.remove('on'), 1400); }
let worldPrev = new Map(); const slowOn = () => !!state && inRoom(state) && state.run.slow > 0 && state.run.phase === 'fight';   // 간발의 회피로 세상이 느려진 동안: 몹은 여러 틱에 걸쳐 한 걸음을 고르게 옮긴다
function snapshot(s) {
  const m = new Map(); if (!s?.runner) return m;
  const rift = s.mode === 'rift';
  m.set('runner', { x: s.runner.x, y: s.runner.y, rift });
  for (const o of mobsOf(s)) m.set(o.id, { x: o.x, y: o.y, rift });
  return m;
}
let autoRun = false, pickT = 0; let walkOn = false;   // 걷기를 「누를 때마다 바꾸기」로 두었을 때 지금 걷는 중인지
const WALK = 0.28;   // 걷기 = 달리기의 몇 배(6 m/s → 1.7 m/s, 걷는 동작의 발이 미끄러지지 않는 빠르기). 패드는 스틱을 살짝 기울이면 걷는다
const typing = () => !$('#center').hidden && $('#center').dataset.kind === 'start';
// 조금 일찍 누른 것도 받아 준다: 구르는 중에 누른 구르기, 톡 누르고 뗀 스킬은 0.25초 안에 할 수 있게 되면 나간다(누름이 씹힌 느낌이 없게)
const EARLY = 5; const tap = { k: null, t: -99 };   // 0.25초(틱 다섯). 게임 시간으로 재야 화면이 느린 컴퓨터에서도 누른 것을 놓치지 않는다
let pendBurst = false; const cannot = (R) => R.roll > 0 || inRoom(state) && R.rest > 0 || R.st.shock > 0 || R.st.stun > 0 || R.st.off > 0;
// 여러 칸을 함께 누르고 있으면 지금 나갈 수 있는 것부터(그 가운데 마지막에 누른 것). 왜: 마지막에 누른 칸만 보던 때는 그 스킬이 재사용을 기다리는 동안 같이 누른 준비된 스킬까지 멈췄다
const canCast = (k) => { const id = slotSkill(SLOT_KEYS.indexOf(k)), R = state.runner; return id && id !== '기본 공격' && !(R.cds[id] > 0) && (R.mp ?? 99) >= (ctx.skills[id]['마나'] || 0); };
function curInput(first) {
  let x = 0, y = 0;
  if (keys.has(bind.left) || keys.has('ArrowLeft')) x -= 1; if (keys.has(bind.right) || keys.has('ArrowRight')) x += 1;
  if (keys.has(bind.up) || keys.has('ArrowUp')) y += 1; if (keys.has(bind.down) || keys.has('ArrowDown')) y -= 1;
  const l = Math.hypot(x, y), pace = (opt.walkT ? walkOn : keys.has(bind.walk)) ? WALK : 1; if (l) { x *= pace / l; y *= pace / l; }   // Shift 를 누르는 동안 걷기(FLD-02). 기본은 달리기
  if (!l && pad.mx * pad.mx + pad.my * pad.my > 0) { x = pad.mx; y = pad.my; }   // 왼쪽 스틱(기울인 만큼)
  if (x || y) autoRun = false; else if (autoRun) { if (looking()) y = 1; else { x = state.runner.fx; y = state.runner.fy; } if (opt.walkT && walkOn) { x *= WALK; y *= WALK; } }   // 계속 달리기: 다른 쪽을 누르면 멈춘다
  if (looking()) [x, y] = view.chase.move(x, y);   // 보고 있는 쪽이 앞(FLD-10)
  const now = state.t, k = held.findLast(canCast) || held[held.length - 1] || (now - tap.t < EARLY ? tap.k : null);
  const inp = { x, y, ax: mouse.gx, ay: mouse.gy, cast: k ? slotSkill(SLOT_KEYS.indexOf(k)) : null, auto: inRoom(state), stick: pad.aiming && pad.stick };   // 폭주에서는 기본 공격이 저절로 나가고 스킬은 몰린 쪽을 스스로 겨눈다(CBT-01). 오른쪽 스틱을 기울이면 그쪽
  if (first) { if (pendDodge !== false && !cannot(state.runner)) { inp.dodge = true; pendDodge = false; SFX.roll(); } else if (pendDodge !== false && now - pendDodge > EARLY) pendDodge = false;  if (pendFlask !== null) inp.flask = pendFlask; pendFlask = null; }
  if (first && pendBurst) { inp.burst = true; pendBurst = false; }
  return inp;
}
// 칸 번호 → 스킬. 0 = 기본 공격, 1.. = 장착 순서(SKL-09). 장착 칸 수(skl.slots)를 넘는 칸은 잠김
const slotCount = () => 1 + skillSlots(state, ctx);
let slotSeen = 0;   // 스킬 창에서 이미 본 빈 칸 수
const slotDue = () => Math.max(0, Math.min(skillSlots(state, ctx) - worn(state).length, Object.keys(state.skills).filter((id) => id !== '기본 공격' && ctx.skills[id] && !state.equipped.includes(id)).length));   // 지금 채울 수 있는 빈 칸 수
// 빈 칸·잠긴 칸을 가리키면 무엇을 하면 되는지 말한다
function slotTip(i, locked) {
  if (!locked) return { head: ['빈 칸', '스킬 칸'], rows: [['d', slotDue() ? (state.mode === 'field' ? '누르면 넣을 스킬을 고른다' : '도시로 나가면 스킬을 넣을 수 있다') : '새 스킬이 생기면 저절로 들어간다']] };
  const r = ctx.C.tables.ranks.find((q) => ctx.C['skl.slots'] + (q['스킬 칸 더'] || 0) >= i);
  return { head: ['잠긴 칸', '스킬 칸'], rows: [['d', r ? `러너 격 ${r['러너 격']} 「${r['칭호']}」에서 열린다` : '아직 열 수 없다'], r ? ['d', `직업 점수 ${jobScore(state)} / ${r['직업 점수']}`] : null].filter(Boolean) };
}
function slotSkill(i) { if (i < 0) return null; if (i === 0) return '기본 공격'; return state?.equipped[i - 1] || null; }
function riftUnderCursor() {
  if (state?.mode !== 'field' || mouse.overUi) return null;
  return state.rifts.find((r) => Math.hypot(r.x - mouse.gx, r.y - mouse.gy) < ctx.C['rft.enter_r']) || null;
}
const gateHere = () => (state?.mode === 'field' ? state.rifts.find((r) => Math.hypot(r.x - state.runner.x, r.y - state.runner.y) <= ctx.C['rft.enter_r'] * 2) || null : null);
// 불 켜진 문(CTY-08): 문 앞에 서면 들어갈 수 있다
const doorHere = () => (state?.mode === 'field' ? state.places.find((p) => atDoor(state, ctx, p)) || null : null);
const doorUnderCursor = () => (state?.mode === 'field' && !mouse.overUi ? state.places.find((p) => Math.hypot(p.x + p.nx - mouse.gx, p.y + p.ny - mouse.gy) < 3) || null : null);
const goIn = (p) => { closePanels(); prevPos = new Map(); act({ t: 'door', place: p.id }); };
const boxHere = () => nearBox(state, ctx);
const boxWait = () => inRoom(state) && state.run.phase === 'loot' && !state.run.opened;   // 버텨 냈고 상자를 아직 안 열었다: 할 일이 이것뿐이라 어디 있든 알려 준다
const secSay = (t) => (t >= 60 ? `${Math.floor(t / 60)}분 ${Math.floor(t % 60)}초` : `${Math.floor(t)}초`);
const onHot = () => { const e = isBoss(state) ? bossEdge(state, ctx) : 0; return e > 0 && (Math.abs(state.runner.x) > BOSS_ROOM.w / 2 - e || Math.abs(state.runner.y) > BOSS_ROOM.h / 2 - e); };
const boxUnderCursor = () => !mouse.overUi && boxWait() && Math.hypot(roomOf(state).box[0] - mouse.gx, roomOf(state).box[1] - mouse.gy) < 1.6;
const leftOver = () => (inRoom(state) && state.run.phase === 'loot' ? (state.ground || []).filter((d) => d.where === 'rift' && view.lootShown(state, ctx, d)) : []);   // 버티기가 끝난 뒤 아직 줍지 않은 것(이름표를 거른 것은 뺀다)
const rushOut = () => inRoom(state) && state.run.phase === 'loot' && state.run.opened && !opening;   // 상자를 연 뒤에는 언제든 나간다(RSH-05)
const exitHere = () => state?.mode === 'rift' && !inRoom(state) && !state.run.dead && state.run.phase !== 'done' && atGate(state, ctx);   // 균열 입구에 서 있다 = 나갈 수 있다(RFT-05)
const exitUnderCursor = () => !mouse.overUi && exitHere() && Math.hypot(state.run.x - mouse.gx, state.run.y - mouse.gy) < ctx.C['rft.enter_r'];
function npcUnderCursor() {
  if (state?.mode !== 'field' || mouse.overUi) return null;
  return npcSpots(ctx).find((n) => Math.hypot(n.x - mouse.gx, n.y - mouse.gy) < 1.4) || null;
}
// 겨눈 바닥 장비: 마우스는 커서에서 1.3 m 안의 가장 가까운 것, 패드는 오른쪽 스틱이 가리키는 쪽(±25°, 12 m 안)에서 가장 곧은 것
// — 패드는 조준점이 러너 앞 8 m 한 점이라, 그 점에 맞춰야만 보이면 가까운 장비를 겨눌 수 없다
function groundItemAt(all = false) {
  if (drag || !state?.runner) return null;
  const list = (state.ground || []).filter((d) => (all || d.kind === 'item') && (d.where || 'field') === state.mode && view.lootShown(state, ctx, d));
  if (pad.aiming) {
    if (!pad.stick) return null;
    const R = state.runner; let best = null, bs = 1e9;
    for (const d of list) {
      const dx = d.x - R.x, dy = d.y - R.y, L = Math.hypot(dx, dy); if (L > 12 || L < 0.01) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * pad.ax + dy * pad.ay) / L))); if (ang > 0.44) continue;
      const sc = ang * 8 + L * 0.1; if (sc < bs) { bs = sc; best = d; }
    }
    return best;
  }
  if (mouse.overUi) return null;
  const hit = (view.labelRects || []).find((q) => mouse.x >= q.x0 * UI && mouse.x <= q.x1 * UI && mouse.y >= q.y0 * UI && mouse.y <= q.y1 * UI && list.some((d) => d.id === q.id));   // 이름표 글자 위에 있으면 그것(장르 관례)
  if (hit) return list.find((d) => d.id === hit.id);
  let best = null, bd = 1.3;
  for (const d of list) { const g = Math.hypot(d.x - mouse.gx, d.y - mouse.gy); if (g < bd) { bd = g; best = d; } }
  return best;
}
// 줍기: 자동이 아니라 누른다. 닿는 거리(fld.pick_r)면 받고, 멀면 가까이 가라고 알린다
function tryPick(d) {
  if (!d || !state?.runner) return false;
  if (Math.hypot(d.x - state.runner.x, d.y - state.runner.y) > ctx.C['fld.pick_r']) { toast('가까이 가서 줍기'); return true; }
  act({ t: 'pick', id: d.id }); return true;
}
// F·패드 A: 겨눈 것이 닿으면 그것, 아니면 닿는 것 중 가장 가까운 것. 주울 것이 없으면 앞의 사람·입구에 말 걸기·들어가기·나가기
function pickKey() {
  if (!state?.runner || state.run?.dead || state.run?.phase === 'pick') return;
  if (boxOpen() && $('#center').dataset.kind === 'clear') { if (early() || show.skip()) return; if (leftOver().length && !bagFull(state, ctx)) return clearBox.take(); if (!rushOut() || leftOver().length) return closeCenter(); }   // 상자를 열던 F 연타가 보상을 보기 전에 도시로 나가 버리지 않게(early). 다 본 뒤에는 한 번에 나가고, 남은 것이 있으면 창만 닫는다
  if (inRoom(state) && state.run.phase === 'fight' && state.run.rage >= 100) { pendBurst = true; return; }   // 가득 찬 과부하가 줍기보다 먼저다(EDG-02)
  const R = state.runner, aimed = groundItemAt(true);
  if (aimed && Math.hypot(aimed.x - R.x, aimed.y - R.y) <= ctx.C['fld.pick_r']) return tryPick(aimed);
  const near = lootList()[0]; pickT = performance.now() + 350;
  if (near) return tryPick(near);
  if (boxHere()) return act({ t: 'box' });
  if (boxWait()) { SFX.no(); return replay($('#prompt'), 'nudge'); }   // 멀리서 누르면 아래 안내가 반짝인다(구석 알림은 눈에 안 띈다)
  if (rushOut()) return leaveAsk();
  if (exitHere()) return exitBox();
  if (talkPress()) return;   // 말풍선에 단추가 떠 있으면 그것(FLD-13)
  const door = doorHere(); if (door) return goIn(door);
  const gate = gateHere(); if (gate) return riftBox(gate);
  if (state.mode === 'field' && state.runner.inB < 0 && talkBeside()) return;
  if (state.mode === 'field' && state.runner.inB >= 0) { const n = boxesOf(ctx, state.seed, state.runner.inB).length, all = (1 << n) - 1; return toast(((state.surveyed[state.runner.inB] || 0) & all) === all ? '다 조사했다 — 초록 문으로 나간다' : '상자는 가까이 가면 저절로 열린다'); }
  toast(state.mode === 'field' ? '가까이에 말 걸 사람·불 켜진 문·주울 것이 없다' : '닿는 거리에 주울 것이 없다');
}
function hoverMob() {
  if (!state?.runner || (mouse.overUi && !pad.aiming)) return null;   // 패드로 겨눌 때는 마우스가 어디 있든 상관없음
  const mobs = mobsOf(state);
  let best = null, bd = 1e9;
  for (const m of mobs) { if (m.sealed) continue; const d = Math.hypot(m.x - mouse.gx, m.y - mouse.gy) - m.r; if (d < 0.9 && d < bd) { bd = d; best = m; } }
  return best;
}

// ───────── Xbox 컨트롤러(표준 매핑) ─────────
// 왼쪽 스틱 이동 · 오른쪽 스틱 조준(놓으면 가까운 몹 자동 조준) · RT 기본 공격 · RB 오른 스킬 · X/Y/LB/LT = Q/E/R/T · B 구르기
// D-pad 좌·우 물약 · 위 가방 · 아래 스킬 · A 말 걸기·균열 입구·창의 기본 버튼 · Select 큰 지도 · Start 메뉴 · R3 몹 이름 모두
const pad = { mx: 0, my: 0, ax: 0, ay: 0, btn: [], on: false, nav: 0, rep: 0 };
const dead = (v, d = opt.dead / 100) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
// 패드 진동: 맞거나 봉인할 때 손에 느껴지게(PoE2 패드 판의 진동). 패드가 없거나 진동 장치가 없으면 아무 일도 안 한다
function rumble(strong, weak, ms) {
  const k = opt.rumble / 100; if (!k) return; strong *= k; weak *= k;
  try { const gp = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected); gp?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); } catch {}
}
// 마지막에 만진 기기에 맞춰 화면의 단추 그림·커서·안내를 바꾼다. pad.aiming 은 「지금 패드를 쥐고 있다」와 같은 말이다
function setDev(on) {
  if (dev.pad === !!on) return; dev.pad = !!on; document.body.classList.toggle('pad', dev.pad); refreshKeys(); hideTip();
  if (menu.on) menu.paint(); if (state && openL === 'help') renderPanels();
}
Object.defineProperty(pad, 'aiming', { get: () => dev.pad, set: setDev });
const panelOpen = () => !!state && !!(openL || openR), boxOpen = () => !$('#center').hidden && !panelOpen();
const fighting = () => state?.mode === 'rift' && !state.run?.dead && state.run?.phase !== 'loot' && state.run?.phase !== 'done';
function pollPad() {
  const L = [...(navigator.getGamepads?.() || [])].filter((g) => g && g.connected), gp = L.find((g) => g.mapping === 'standard') || L[0];
  if (!gp) {
    if (!pad.on) return; pad.on = false; pad.mx = pad.my = 0; pad.btn = []; pad.stick = false; for (const k of Object.keys(padBind)) dropHeld(k);
    if (dev.pad) { setDev(false); toast('컨트롤러 연결이 끊겼다'); if (fighting() && !menu.on) togglePanel('esc'); }   // 싸우는 중에 끊기면 멈춘다
    return;
  }
  if (!pad.on || pad.id !== gp.id) { pad.on = true; pad.id = gp.id; dev.brand = brandOf(gp.id); refreshKeys(); if (state) toast(`${BRAND_NAME[dev.brand]} 컨트롤러 연결됨`); }
  const ax = opt.swap ? [2, 3, 0, 1] : [0, 1, 2, 3];
  const now = performance.now(), lx = dead(gp.axes[ax[0]]), ly = dead(gp.axes[ax[1]]), l = Math.hypot(lx, ly), sc = l > 1 ? 1 / l : 1;
  let rx = dead(gp.axes[ax[2]]), ry = dead(gp.axes[ax[3]]);
  if (lx || ly || rx || ry) setDev(true);
  pad.mx = lx * sc; pad.my = -ly * sc;
  const cur = padCursorStep(ry), box = menu.on || boxOpen(); if (menu.on && ry) menu.scroll(ry * 18);   // 창이 열려 있으면 스틱은 커서(걷지 않는다)
  if (box) boxStick(lx, ly, now);
  if (cur || box) { pad.mx = pad.my = 0; rx = ry = 0; }
  const fr = Math.min(6, (now - (pad.t || now)) / (1000 / 60)); pad.t = now;   // 1초에 그리는 장 수가 달라도(60·144 Hz, 장 수 제한) 스틱으로 도는 빠르기는 같게
  if (view.bigMap && state?.mode === 'field' && !cur && !box) { if (rx || ry) view.mapPan(-rx * 13 * fr, -ry * 13 * fr); rx = ry = 0; }   // 큰 지도에서 오른쪽 스틱은 지도 옮기기
  else if (looking()) { view.chase.turn(rx * 18 * fr * opt.sensP / 100, ry * 11 * fr * opt.sensP / 100 * (opt.invY ? -1 : 1)); rx = ry = 0; }   // 도시에서 뒤따라갈 때 오른쪽 스틱은 둘러보기
  if (rx || ry) { const n = Math.hypot(rx, ry); pad.ax = rx / n; pad.ay = -ry / n; pad.stick = true; } else pad.stick = false;
  for (let i = 0; i < 17; i++) {
    const down = !!gp.buttons[i]?.pressed, was = !!pad.btn[i]; pad.btn[i] = down;
    if (down === was) continue;
    const a = Object.keys(padBind).find((k) => padBind[k] === i);
    if (!down) { if (a) dropHeld(a); if (i === 11 && !opt.namesT) view.altShow = false; if (i === 0 && pcur.down) padClick(false); continue; }
    setDev(true);
    if (rebindPad) { if (i > 0 && i < 8) { setPadBind(rebindPad, i); SFX.ui(); } rebindPad = null; refreshKeys(); menu.paint(); continue; }
    if (menu.on) { padMenu(i); continue; }
    if (panelOpen()) { padPanel(i); continue; }
    if (boxOpen()) { padBox(i); continue; }
    if (!state || state.mode === 'start') continue;
    if (photoOn) { if (i === 0) shoot(); else if (i === 1 || i === 9) photo(false); continue; }
    if (i === padOf('quick') && (state.mode === 'field' || rushOut())) { quickBox(); continue; }   // 도시와 끝난 판에서는 스킬을 못 쓰므로 그 단추로 바로 입장(테스트 기간)
    if (view.bigMap && i === 1) { toggleMap(); continue; }   // B 는 어디서나 닫기
    if (view.bigMap && state.mode === 'field' && i >= 12 && i <= 15) { mapPick(i === 14 ? -1 : i === 15 ? 1 : 0, i === 12 ? 1 : i === 13 ? -1 : 0); continue; }
    if (view.bigMap && state.mode === 'field' && (i === 2 || i === 10)) {   // 지도에서 X = 고른 문까지 길 표시, 왼쪽 스틱 누르기 = 당겨 보기
      if (i === 10) { const R = state.runner; view.mapC = [R.x, R.y]; view.mapZoom(view.mapZ > 3 ? 1 : view.mapZ * 2, -1, -1); }
      else { const had = view.mark, g = gatesOf(state).find((r) => r.id === view.hoverRift); setMark(g && !(view.mark && view.mark.x === g.x && view.mark.y === g.y) ? { x: g.x, y: g.y } : null); if (g || had) markSay(); }
      continue;
    }
    if (a === 'dodge') pendDodge = state.t;
    else if (a) { pushHeld(a); if (a !== 'LMB') noFight(); }
    else if (i === 11) view.altShow = opt.namesT ? !view.altShow : true;
    else if (i === 14) pendFlask = 0; else if (i === 15) pendFlask = 1;
    else if (i === 12) togglePanel('inv');
    else if (i === 13) togglePanel('skills');
    else if (i === 10) view.zoomT = view.zoomT > 1.1 ? 0.75 : view.zoomT < 0.9 ? 1 : 1.3;   // 왼쪽 스틱 누르기: 보통 → 멀게 → 가깝게 → 보통
    else if (i === 8) toggleMap();
    else if (i === 9) togglePanel('esc');
    else if (i === 0) padInteract();
  }
}
// 창 안: A 누르기, B·메뉴 닫기, LB·RB 옆 창, 방향키 다음 칸으로 커서 옮기기, 오른쪽 스틱 굴리기
const TABS = ['inv', 'skills', 'grow', 'job', 'know'];
// 칸 정해 넣기(컨트롤러, SKL-09): 스킬을 가리키고 X 를 누른 뒤 칸의 단추를 누른다. 키보드는 가리킨 채 칸의 키 하나로 되지만, 컨트롤러는 LB·RB·A·B 가 창에서 다른 일을 해서 한 번 더 묻는다
let placing = null;   // 넣을 칸을 기다리는 스킬
function placeStart(id) { const bn = busyNote(); if (bn) { SFX.no(); return toast(bn); } placing = id; hideTip(); SFX.ui(); }
function placePut(i) {   // 다 썼으면 true
  const id = placing, a = Object.keys(padBind).find((k) => padBind[k] === i), si = SLOT_KEYS.indexOf(a);
  if (si === 0) { SFX.no(); toast('기본 공격 칸은 팔 부품을 따른다'); return true; }
  placing = null; if (si > 0) { skillPut(si, id); return true; }
  SFX.ui(); return i === 1;
}
function padPanel(i) {
  if (placing && placePut(i)) return;
  if (i === 0) { padCursorStep(0); padClick(true); }
  else if (i === 1 || i === 9) { if (!$('#picker').hidden) hidePicker(); else if (!letGo()) closePanels(); }
  else if (i === 2 || i === 3) { padCursorStep(0); const at = document.elementFromPoint(pcur.x, pcur.y), e = at?.closest('.item'), sk = i === 2 && at?.closest('.skrow.can')?.dataset.skill; if (sk) placeStart(sk); else if (e?.item) itemKey(e.item, i === 2 ? 'lock' : 'upgrade'); }
  else if (i === 4 || i === 5) { const at = TABS.indexOf(openL || 'inv'); if (at < 0) return; const t = TABS[(at + (i === 4 ? -1 : 1) + TABS.length) % TABS.length]; openL = t === 'inv' ? null : t; openR = t === 'inv' ? 'inv' : null; pcur.fresh = false; hideTip(); renderPanels(); SFX.ui(); }
  else if (i >= 12 && i <= 15) padSnap(i === 14 ? -1 : i === 15 ? 1 : 0, i === 12 ? -1 : i === 13 ? 1 : 0);
}
function padMenu(i) { if (i === 0) menu.ok(); else if (i === 2) menu.undo(); else if (i === 1 || (i === 9 && menu.page !== 'title')) i === 9 ? (menu.has('title') ? menu.back() : menu.close()) : menu.back(); else if (i === 4 || i === 5) menu.tab(i === 4 ? -1 : 1); else if (i >= 12 && i <= 15) menu.nav(i === 14 ? -1 : i === 15 ? 1 : 0, i === 12 ? -1 : i === 13 ? 1 : 0); }
const mid = (e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
// 그 방향에서 가장 곧고 가까운 칸
function nextTo(list, x, y, dx, dy) { let best = null, bs = 1e9; for (const e of list) { const [a, b] = mid(e), f = (a - x) * dx + (b - y) * dy, q = Math.abs((a - x) * dy) + Math.abs((b - y) * dx); if (f < 6) continue; const v = f + q * 2.2; if (v < bs) { bs = v; best = e; } } return best; }
function padSnap(dx, dy) {
  const at = document.elementFromPoint(pcur.x, pcur.y);
  if (dx && at?.type === 'range') { at.value = +at.value + dx * at.step; at.dispatchEvent(new Event('input')); at.dispatchEvent(new Event('change')); return; }
  const q = 'button, input, .item, .eq, .cur, .skrow, .slot, .can, g.n', roots = !$('#picker').hidden ? '#picker' : null, L = [...document.querySelectorAll(roots ? '#picker .slot, #picker button' : ['#panelL', '#panelR'].map((p) => q.split(', ').map((k) => p + ' ' + k).join(', ')).join(', ') + ', #skillBar .slot')].filter((e) => (e.offsetParent || e.ownerSVGElement) && !e.parentElement.closest('.skrow, .skmini > div') && !(e.classList.contains('eq') && e.querySelector('.item')));
  const e = nextTo(L, pcur.x, pcur.y, dx, dy); if (!e) { const p = openL ? $('#panelL') : $('#panelR'); p.scrollTop += dy * 160; return; }
  e.scrollIntoView({ block: 'nearest' }); const p = e.closest('.panel'), top = p ? p.getBoundingClientRect().top + 56 : 0; if (p && mid(e)[1] < top) p.scrollTop -= top - mid(e)[1] + 20; [pcur.x, pcur.y] = mid(e); SFX.ui();
}
// 가운데 상자(등급 고르기·보상·쓰러짐 등): 스틱·방향키로 단추를 옮겨 다니고 A 로 누르고 B 로 닫는다
const BACK = { start: showTitle, exit: closeCenter, rift: closeCenter, quick: () => quickShut(), clear: () => { if (!early() && !show.skip()) closeCenter(); } };
const focusList = () => [...$('#center').querySelectorAll('button:not(:disabled), .fam')].filter((e) => !e.closest('.wait'));
function focusOn(e) { for (const o of $('#center').querySelectorAll('.pf')) o.classList.remove('pf'); e?.classList.add('pf'); }
function boxNav(dx, dy) {
  if (menu.on) return menu.nav(dx, dy);
  if ($('#center').dataset.kind === 'grow') { if (dx) cardMove(dx); return; }
  const L = focusList(), at = L.find((e) => e.classList.contains('pf')) || L[0]; if (!at) return; const e = nextTo(L, ...mid(at), dx, dy); if (e) { focusOn(e); e.scrollIntoView({ block: 'nearest' }); SFX.ui(); }
}
function boxStick(lx, ly, now) {   // 상자가 뜬 순간 기울이고 있던 스틱은 놓을 때까지 듣지 않는다(걷다가 잘못 고르지 않게)
  const m = Math.max(Math.abs(lx), Math.abs(ly)); if (m < 0.35) { pad.nav = 0; pad.rep = 0; return; } if (now < pad.nav) return;
  pad.nav = now + (pad.rep++ ? 150 : 340); if (Math.abs(lx) > Math.abs(ly)) boxNav(Math.sign(lx), 0); else boxNav(0, Math.sign(ly));
}
function padBox(i) {
  const k = $('#center').dataset.kind;
  if (i === 0) boxOk(); else if (i === 1) BACK[k]?.(); else if (i === 9 && state) togglePanel('esc');
  else if (i >= 12 && i <= 15) boxNav(i === 14 ? -1 : i === 15 ? 1 : 0, i === 12 ? -1 : i === 13 ? 1 : 0);
}
function boxOk() { if (early()) return; if ($('#center').dataset.kind === 'grow') return takeCard(cardI); if (show.skip()) return; (focusList().find((e) => e.classList.contains('pf')) || focusList()[0])?.click(); }
// 아래 가운데 단추 안내(패드를 쥐고 창·상자·큰 지도를 볼 때)
function legend() {
  if (placing && !(padCursorOn() && openL === 'skills')) placing = null;
  if (placing || document.body.classList.contains('placing')) { document.body.classList.toggle('placing', !!placing); for (const e of document.querySelectorAll('#panelL .skrow')) e.classList.toggle('pl', !!placing && e.dataset.skill === placing); }
  const k = menu.on ? menu.legend : !dev.pad ? '' : placing ? `「${placing}」 넣을 칸의 단추를 누른다 · {back} 그만두기` : panelOpen() ? (TABS.includes(openL || 'inv') ? `{ok} 고르기${state.mode === 'field' && pcur.hover?.closest?.('.item') ? ' · {boost} 강화 · {lock} 잠그기' : ''}${pcur.hover?.closest?.('.skrow.can') && !busyNote() ? ' · {lock} 칸 정해 넣기' : ''} · {back} 닫기 · {tabL}{tabR} 다른 창 · {rs} 굴리기` : '{ok} 고르기 · {back} 닫기 · {rs} 굴리기') : boxOpen() ? ($('#center').dataset.kind === 'grow' ? '{lr} 고르기 · {ok} 정하기' : `{dpad} 고르기 · {ok} 누르기${BACK[$('#center').dataset.kind] ? ' · {back} 닫기' : ''}`) : view.bigMap && state?.mode === 'field' ? `{dpad} 문 고르기 · {ok} 바로 이동 · {lock} 길 표시 · {zoom} 당겨 보기${view.mapZ > 1 ? ' · {rs} 옮기기' : ''} · {back} 닫기` : '';
  const e = $('#legend'); if (e.dataset.t === k) return; e.dataset.t = k; e.hidden = !k; e.replaceChildren(...rich(k)); document.body.classList.toggle('lg', !!k);
}
// 조준 자리: 오른쪽 스틱이 있으면 그 방향 8 m, 아니면 가까운 몹(14 m 안), 없으면 가는 쪽
function padAimPoint() {
  const R = state.runner;
  if (pad.stick) return [R.x + pad.ax * 8, R.y + pad.ay * 8];
  const mobs = mobsOf(state);
  let best = null, bd = 14;
  for (const m of mobs) { if (m.sealed) continue; const d = Math.hypot(m.x - R.x, m.y - R.y); if (d < bd) { bd = d; best = m; } }
  if (best) return [best.x, best.y];
  if (pad.mx || pad.my) return [R.x + pad.mx * 8, R.y + pad.my * 8];
  return [R.x + (R.fx || 0) * 8, R.y + (R.fy || 1) * 8];
}
function padInteract() {
  if (!state) return;
  if (mapTravelOn()) return travel(view.hoverRift);
  pickKey();
}
// 큰 지도에서 찾은 입구로 바로 이동(FLD-05): 마우스는 표시를 누르고, 패드는 방향키 ←→ 로 골라 A
// 가고 싶은 곳 찍기(FLD-11): 빈 곳 클릭이나 오른쪽 클릭, 패드는 고른 문에 X. 이 브라우저에만 남는다
const markSay = () => { const m = view.mark, R = state.runner, g = m && gatesOf(state).find((q) => q.x === m.x && q.y === m.y); toast(m ? `${g ? gateName(g) + '까지' : '찍은 곳까지'} ${Math.round(Math.hypot(m.x - R.x, m.y - R.y))} m — 흰 화살표를 따라간다` : '찍은 곳을 지웠다'); };   // 지도에 찍거나 지웠을 때 한마디
function setMark(m) { view.mark = m; try { if (m) localStorage.setItem('dungeon.mark' + slotNow(), JSON.stringify(m)); else localStorage.removeItem('dungeon.mark' + slotNow()); } catch { /* 이번에만 */ } SFX.ui(); }
// 지도에서 가 본 곳: 저장 칸마다 브라우저에 남긴다. 새로 시작한 판(씨앗이 다른 판)에는 쓰지 않는다. 담는 것은 가 본 칸뿐이고 이름·위치 정보는 없다
function loadSeen() {
  let b = null; const key = 'dungeon.seen' + slotNow(), seed = state.seed;
  try { const q = JSON.parse(localStorage.getItem(key) || 'null'); if (q && q.s === seed && typeof q.b === 'string' && q.b.length < 1200) { const t = atob(q.b); if (t.length === 800) b = Uint8Array.from(t, (c) => c.charCodeAt(0)); } } catch { /* 처음부터 */ }
  view.setSeen(b); view.onSeen = (a) => { try { localStorage.setItem(key, JSON.stringify({ s: seed, b: btoa(String.fromCharCode(...a)) })); } catch { /* 이번에만 */ } };
}
function loadMark() { try { const m = JSON.parse(localStorage.getItem('dungeon.mark' + slotNow()) || 'null'); view.mark = m && Number.isFinite(m.x) && Number.isFinite(m.y) && Math.abs(m.x) <= ctx.city.half && Math.abs(m.y) <= ctx.city.half ? { x: m.x, y: m.y } : null; } catch { view.mark = null; } }
// 목표 고정: 스킬(K)이나 직업 지도(J)에서 고른 하나의 조건과 진행을 목표 글 아래에 늘 보인다. 창을 열어 보지 않아도 얼마나 남았는지 안다.
// 고르지 않았으면 지금 가장 앞선 길을 보여 준다(SKL-18). 할 일을 시키는 것이 아니라 하던 것이 어디로 가는지다(DG-03). 고른 것은 이루면 저절로 풀린다. 저장 칸마다 따로 이 브라우저에 둔다
let pin = null;   // { kind: 'skill' | 'job', id }
function setPin(kind, id) { pin = pin?.id === id && pin.kind === kind ? null : { kind, id }; keepPin(); SFX.ui(); toast(pin ? `화면에 고정: ${id}` : `고정을 풀었다: ${id}`); renderPanels(); }
function keepPin() { try { if (pin) localStorage.setItem('dungeon.pin' + slotNow(), JSON.stringify(pin)); else localStorage.removeItem('dungeon.pin' + slotNow()); } catch { /* 이번에만 */ } }
function loadPin() { pin = null; try { const p = JSON.parse(localStorage.getItem('dungeon.pin' + slotNow()) || 'null'); if (p && typeof p.id === 'string' && Object.hasOwn(p.kind === 'job' ? ctx.jobs : emergeProgress(state, ctx), p.id)) pin = { kind: p.kind === 'job' ? 'job' : 'skill', id: p.id }; } catch { /* 없음 */ } }
// 가는 길(SKL-18): 화면에 고정한 기본 직업이 있으면 그것, 없으면 다음 등급에 가장 가까운 것
let waySel = null;
function leadWay(sel) { const L = jobWay(state, ctx).list, want = sel || (pin?.kind === 'job' ? pin.id : null); return L.find((w) => w.id === want) || L[0]; }
const wayName = (w) => `${w.id} ${JGRADE[w.grade + 1]}등급까지 ${Math.floor(w.v * 100)}%`;
function wayCard() {
  const { list, over } = jobWay(state, ctx), w = leadWay(waySel), fig = el('div', { class: 'way' }); fig.innerHTML = pathSvg(w, over, JGRADE);   // 글은 표의 고정 이름과 숫자뿐
  const go = (id) => { jobSel = id; hideTip(); SFX.ui(); openL = 'job'; renderPanels(); jobGo('#jobCard'); };
  for (const n of fig.querySelectorAll('g.n')) { tipOn(n, () => jobTip(n.dataset.id)); n.addEventListener('click', () => go(n.dataset.id)); n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(n.dataset.id); } }); }
  const left = w.conds.filter((c) => c.have < c.need).map((c) => `${c.label} ${c.need - c.have} 더`).join(' · ');
  return el('div', { class: 'waybox' }, el('h3', {}, '지금 가는 길', el('small', {}, '행동이 쌓이면 직업이 열리고, 이웃 직업과 만나 상위 직업이 된다')), fig,
    w.next ? el('p', {}, el('b', {}, `다음 ${JGRADE[w.grade + 1]}등급: `), left || '조건을 다 채웠다', el('br'), `얻는 것 — ${jobGainText(w.id, w.grade + 1)}`) : null,
    el('div', { class: 'ways' }, list.slice(0, 4).map((q) => el('button', { class: q.id === w.id ? 'on' : '', on: () => { waySel = q.id; SFX.ui(); renderPanels(); } }, q.id, el('em', {}, q.next ? `${Math.floor(q.v * 100)}%` : '끝')))));
}
// 한 판에서 얼마나 나아갔는지(SKL-18): 들어갈 때를 적어 두고 상자를 연 뒤 견준다
let wayWas = null;
const wayMark = () => { wayWas = Object.fromEntries(jobWay(state, ctx).list.map((w) => [w.id, [w.grade, w.v]])); };
function wayGain() {
  if (!wayWas) return null;
  const L = jobWay(state, ctx).list.map((w) => ({ w, was: wayWas[w.id] || [0, 0] })).filter(({ w, was }) => w.next && w.grade + w.v > was[0] + was[1] + 0.005).sort((a, b) => b.w.grade + b.w.v - a.w.grade - a.w.v).slice(0, 2);
  if (!L.length) return null;
  return el('div', { class: 'waygain' }, ...L.map(({ w, was }) => { const v0 = w.grade > was[0] ? 0 : was[1], b = el('div', { class: 'bar' }, el('i', { class: 'now', style: `width:${w.v * 100}%` }), el('i', { style: `width:${v0 * 100}%` })); return el('div', {}, skillIc(w.skill), el('span', {}, wayName(w)), b, el('em', {}, w.grade > was[0] ? `${JGRADE[w.grade]}등급 달성` : `+${Math.max(1, Math.round((w.v - v0) * 100))}%`)); }));
}
// 정화 단계(CTY-04): 오르면 도시로 나오는 순간 거리가 밝아지며 알린다
let litWas = null;
const litStep = () => { const n = ctx.C['cty.light_steps']; return Math.floor(state.zones.z0.purify / (100 / n) + 1e-6); };
function litSay() { const n = ctx.C['cty.light_steps'], k = litStep(); if (litWas !== null && k > litWas) { setTimeout(() => { if (state?.mode === 'field') { SFX.fanfare(); banner(k >= n ? '구역 정화 끝' : '거리가 밝아졌다', `NEON-V 구역 정화도 ${Math.round(state.zones.z0.purify)}% · 밝기 ${k} / ${n}단계`, true); } }, 700); } litWas = null; }
function pinRows() {
  if (!pin) { const w = leadWay(); if (!w?.next) return []; return [el('div', { class: 'pin way' }, el('b', {}, wayName(w)), bar(w.v), ...w.conds.filter((c) => c.have < c.need).slice(0, 2).map((c) => el('div', {}, `${c.label} ${c.have} / ${c.need}`)))]; }
  let L, name = pin.id;
  if (pin.kind === 'skill') { const p = emergeProgress(state, ctx)[pin.id]; L = p && !state.skills[pin.id] ? [{ label: p.from, have: Math.floor(p.value), need: p.need }] : null; }
  else { const g = jobGrade(state, pin.id); L = g < jobMax(ctx.jobs[pin.id]) ? jobConds(state, ctx, pin.id, g + 1).filter((c) => c.have < c.need) : null; name += ` ${JGRADE[g + 1]}등급`; }
  if (!L) { pin = null; keepPin(); return []; }
  return [el('div', { class: 'pin' }, el('b', {}, name), ...L.slice(0, 3).map((c) => el('div', {}, `${c.label} ${c.have} / ${c.need}`)))];
}
const pinTag = (kind, id) => (pin?.kind === kind && pin.id === id ? ' pinned' : '');
function markAt(px, py) {
  const at = view.mapAt(px, py); if (!at) return false;
  const old = view.mark, k = view.mapBox.span / view.mapBox.W, gate = view.riftOnMap(px, py), g = gate && gatesOf(state).find((r) => r.id === gate.id);
  if (old && Math.hypot(at[0] - old.x, at[1] - old.y) < 14 * k) setMark(null); else setMark(g ? { x: g.x, y: g.y } : { x: Math.round(at[0] * 10) / 10, y: Math.round(at[1] * 10) / 10 });
  markSay(); return true;
}
const mapTravelOn = () => view.bigMap && state?.mode === 'field' && !!view.hoverRift;
function travel(id) { if (!id) return; view.bigMap = false; view.hoverRift = null; prevPos = new Map(); act({ t: 'travel', place: id, rift: id }); }
function toggleMap() { view.bigMap = !view.bigMap; view.hoverRift = null; mapDrag = null; if (view.bigMap && dev.pad && state?.mode === 'field') mapPick(0, 0); }   // 쓰는 법은 지도 위 글과 아래 단추 안내에 있다
// 방향키로 문 고르기: 고른 문에서 누른 쪽으로 가장 곧고 가까운 문. 고른 것이 없으면 나에게 가장 가까운 문
function mapPick(dx, dy) {
  const L = gatesOf(state).filter((r) => r.found), R = state.runner, on = L.find((r) => r.id === view.hoverRift); let best = null, bs = 1e9;
  for (const r of L) { if (r === on) continue; const p = on || R, a = r.x - p.x, b = r.y - p.y, f = a * dx + b * dy, v = on ? f + Math.abs(a * dy - b * dx) * 2.2 : Math.hypot(a, b); if ((!on || f > 1) && v < bs) { bs = v; best = r; } }
  if (best) { view.hoverRift = best.id; view.mapShow(best.x, best.y); if (on) SFX.ui(); }
}
let mapDrag = null;   // 큰 지도에서 누른 채 끄는 중 — 움직였으면 옮겨 보기, 그대로 떼면 누른 것

// 창(가방·스킬 등)이 열려 있으면 왼쪽 스틱이 화면 커서가 되고 A 가 마우스 왼쪽 단추, B 가 창 닫기다.
// 새 창을 만들어도 마우스 이벤트만 쓰면 패드로 저절로 된다(커서가 같은 이벤트를 보낸다).
const pcur = { x: 0, y: 0, el: null, down: null, hover: null, t: performance.now() };
function padCursorOn() { return pad.on && dev.pad && panelOpen() && !menu.on; }   // 진짜 마우스를 쓰는 중이면 커서를 숨김
function padCursorStep(ry = 0) {
  const now = performance.now(), dt = Math.min(0.1, (now - pcur.t) / 1000); pcur.t = now;
  if (!pcur.el) { pcur.el = el('div', { id: 'padcur' }); document.body.append(pcur.el); }
  const on = padCursorOn(); pcur.el.hidden = !on;
  if (!on) { if (pcur.hover) { padFire(pcur.hover, 'mouseleave'); pcur.hover = null; } pcur.fresh = false; pcur.seen = {}; return false; }
  // 커서는 빈 곳이 아니라 처음 고를 만한 것 위에서 시작한다(가방 = 끼운 부품, 더 좋은 것이 있으면 「더 좋은 부품 끼우기」) — 설명이 바로 뜨고 강화·잠그기 단추가 바로 듣는다. LB·RB 로 돌아온 창에서는 있던 자리로
  if (!pcur.fresh) {
    pcur.fresh = true; const P = openR ? $('#panelR') : $('#panelL'), p = P.getBoundingClientRect(), was = (pcur.seen ||= {})[openR || openL]; [pcur.x, pcur.y] = [p.left + p.width / 2, p.top + 120];
    const e = !was && [...P.querySelectorAll('.wear.hot:not(:disabled)'), ...P.querySelectorAll('.eq .item'), ...P.querySelectorAll('.item, .skrow, .can, g.n, .card button, button:not(.x)')].find((q) => { const b = q.getBoundingClientRect(); return b.width > 4 && b.top >= p.top && b.bottom <= p.bottom; }); if (was) { P.scrollTop = was[2]; [pcur.x, pcur.y] = was; } else if (e) [pcur.x, pcur.y] = mid(e);
  }
  pcur.x = Math.max(0, Math.min(innerWidth - 2, pcur.x + pad.mx * 700 * dt)); pcur.y = Math.max(0, Math.min(innerHeight - 2, pcur.y - pad.my * 700 * dt));
  if (ry) { const p = document.elementFromPoint(pcur.x, pcur.y)?.closest('.panel') || (openL ? $('#panelL') : $('#panelR')); p.scrollTop += ry * 1100 * dt; }
  pcur.seen[openR || openL] = [pcur.x, pcur.y, (openR ? $('#panelR') : $('#panelL')).scrollTop]; pcur.el.style.left = pcur.x + 'px'; pcur.el.style.top = pcur.y + 'px';
  const t = document.elementFromPoint(pcur.x, pcur.y);
  if (t !== pcur.hover) {
    const chain = (n) => { const a = []; for (; n; n = n.parentElement) a.push(n); return a; };
    const oldC = chain(pcur.hover), newC = chain(t);
    for (const n of oldC) if (!newC.includes(n)) n.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
    for (const n of newC.reverse()) if (!oldC.includes(n)) n.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
    pcur.hover = t;
  }
  (t || document.body).dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: pcur.x, clientY: pcur.y, pointerType: 'mouse' }));
  return true;
}
function padFire(n, type) { n.dispatchEvent(new MouseEvent(type, { bubbles: false })); }
function padClick(down) {
  const t = document.elementFromPoint(pcur.x, pcur.y) || document.body, o = { bubbles: true, cancelable: true, clientX: pcur.x, clientY: pcur.y, button: 0, pointerType: 'mouse' };
  if (down) { pcur.down = { t, x: pcur.x, y: pcur.y }; t.dispatchEvent(new PointerEvent('pointerdown', o)); return; }
  const d = pcur.down; pcur.down = null; if (!d) return;
  window.dispatchEvent(new PointerEvent('pointerup', { ...o, bubbles: false }));
  if (Math.hypot(pcur.x - d.x, pcur.y - d.y) < 6 && d.t.isConnected) d.t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));   // 끌지 않았으면 클릭(칸·단추)
}

// ───────── 키보드·마우스 ─────────
function bindInput() {
  const cv = $('#view');
  bindLook(cv);
  const BTN = { 0: 'LMB', 2: 'RMB' };
  addEventListener('pointermove', (e) => { if (e.isTrusted && (dev.pad ? (pad.jit = (pad.jit || 0) * 0.8 + Math.abs(e.movementX) + Math.abs(e.movementY)) > 12 : true)) { setDev(false); pad.jit = 0; } mouse.x = e.clientX; mouse.y = e.clientY; mouse.overUi = e.target !== cv || lookLocked(); if (view.bigMap && e.isTrusted) view.hoverRift = view.riftOnMap(e.clientX, e.clientY)?.id || null; if (drag) moveDrag(e); });
  addEventListener('pointerdown', (e) => { if (e.target === cv) wake(); if (e.isTrusted) setDev(false); if (show.on && !early()) show.skip(e); }, true);
  cv.addEventListener('pointerdown', press);
  function press(e) {
    const k = BTN[e.button]; if (!k || !state || state.mode === 'start') return;
    if (armedUpgrade || heldChip) { armedUpgrade = false; heldChip = null; renderPanels(); }
    hidePicker();
    if (looking() && !view.bigMap) { lookLock(); if (k === 'LMB' && lookLocked() && (talk.go || doorHere() || lootNear())) pickKey(); return; }   // 도시에서 뒤따라갈 때 클릭은 앞의 사람·문·물건
    if (view.bigMap && state.mode === 'field' && view.mapAt(e.clientX, e.clientY)) { mapDrag = { k, x: e.clientX, y: e.clientY, on: false }; cv.setPointerCapture(e.pointerId); return; }
    if (k === 'LMB' && exitUnderCursor()) { exitBox(); return; }
    if (k === 'RMB') noFight();
    const gate = k === 'LMB' && riftUnderCursor();                 // 균열 입구를 누르면 등급 고르기(RFT-03)
    if (k === 'LMB' && boxUnderCursor()) { if (boxHere()) act({ t: 'box' }); else { SFX.no(); replay($('#prompt'), 'nudge'); } return; }
    const gi = k === 'LMB' && groundItemAt(true);                    // 바닥 보상 이름표를 누르면 줍기(공격으로 새지 않게)
    if (gi) { tryPick(gi); return; }
    const npc = k === 'LMB' && npcUnderCursor();                    // 동네 사람을 누르면 말 걸기(장르 관례)
    if (npc) { if (Math.hypot(npc.x - state.runner.x, npc.y - state.runner.y) <= ctx.C['fld.npc_r']) { if (talk.who !== npc.id || !talkPress()) talk.open(npc.id); } else toast(`${npc.name}에게 걸어가서 누르기`); return; }
    const door = k === 'LMB' && !gi && doorUnderCursor(); if (door) { if (atDoor(state, ctx, door)) goIn(door); else toast('불 켜진 문 앞으로 걸어가서 누르기'); return; }
    if (gate) { if (Math.hypot(gate.x - state.runner.x, gate.y - state.runner.y) <= ctx.C['rft.enter_r'] * 2) riftBox(gate); else toast('균열 입구로 걸어가서 누르기'); return; }
    pushHeld(k); if (e.pointerId !== undefined) cv.setPointerCapture(e.pointerId);
  }
  // 한 단추를 누른 채 다른 단추를 누르거나 떼면 브라우저는 pointerdown·pointerup 을 보내지 않고 mousedown·mouseup 만 보낸다.
  // 왜: 왼쪽을 누른 채 오른쪽 스킬을 쓰면 스킬이 안 나가고, 왼쪽을 떼도 공격이 눌린 채 남았다
  // 휠 단추·옆 단추는 키처럼 다룬다(키 바꾸기에서 고를 수 있다). 옆 단추를 눌러도 브라우저가 앞 쪽으로 돌아가지 않게 막는다
  const SIDE = { 1: 'Mouse2', 3: 'Mouse4', 4: 'Mouse5' }, BIT = { 0: 1, 2: 2 }, asKey = (t, e) => { e.preventDefault(); dispatchEvent(new KeyboardEvent(t, { code: SIDE[e.button], cancelable: true })); };
  addEventListener('mousedown', (e) => { if (SIDE[e.button]) return asKey('keydown', e); if (BTN[e.button]) downM.add(BTN[e.button]); if (e.isTrusted && BTN[e.button] && e.buttons !== BIT[e.button] && e.target === cv && !mapDrag) press(e); });
  addEventListener('mouseup', (e) => { if (SIDE[e.button]) return asKey('keyup', e); if (BTN[e.button]) { downM.delete(BTN[e.button]); dropHeld(BTN[e.button]); } });
  addEventListener('auxclick', (e) => { if (SIDE[e.button]) e.preventDefault(); });
  addEventListener('pointermove', (e) => {   // 큰 지도 끌어서 옮겨 보기
    const d = mapDrag; if (!d) return; if (!view.bigMap || !e.buttons) { mapDrag = null; return; }
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) { d.on = true; d.px = d.x; d.py = d.y; } if (d.on) { view.mapPan(e.clientX - d.px, e.clientY - d.py); d.px = e.clientX; d.py = e.clientY; }
  });
  addEventListener('pointercancel', () => { mapDrag = null; });
  addEventListener('pointerup', (e) => {
    const d = mapDrag; mapDrag = null; if (!d || d.on || !view.bigMap || state?.mode !== 'field' || BTN[e.button] !== d.k) return;
    const r = d.k === 'LMB' && view.riftOnMap(d.x, d.y); if (r) travel(r.id); else markAt(d.x, d.y);
  });
  addEventListener('pointerup', (e) => { brush = null; const k = BTN[e.button]; if (k) dropHeld(k); if (drag) endDrag(e); });
  addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (view.bigMap && state?.mode === 'field') return view.mapZoom(view.mapZ * (e.deltaY > 0 ? 1 / 1.25 : 1.25), e.clientX, e.clientY); view.zoomT = Math.max(0.6, Math.min(1.5, view.zoomT * (e.deltaY > 0 ? 1.1 : 1 / 1.1))); }, { passive: false });   // 휠: 카메라 가깝게·멀게
  addEventListener('keydown', (e) => {
    if (e.target.type === 'search') { if (e.code === 'Escape' || (e.code === 'Enter' && !e.isComposing)) { e.preventDefault(); if (e.code === 'Escape' && e.target.value) { e.target.value = ''; e.target.dispatchEvent(new Event('input')); } else e.target.blur(); } return; }   // 찾는 글자를 쓰는 동안은 게임 키로 듣지 않는다
    if (e.repeat && !menu.on) { if (['Tab', 'Space', bind.names, bind.map].includes(norm(e.code))) e.preventDefault(); if (['up', 'down', 'left', 'right'].includes(bindOf(e.code))) keys.add(e.code); return; }   // 누르고 있는 키는 이동만 이어 받고, 메뉴에서는 값이 계속 바뀐다
    if (e.repeat && !/^Arrow|^Key[WASD]$/.test(e.code)) return e.preventDefault();
    if (!/^(Escape|Alt|Control|Meta|F\d)/.test(e.code)) wake();
    setDev(false);
    if (e.code === 'Enter' && e.altKey) { e.preventDefault(); return fullscreen(); }
    if (menu.on) {   // 메뉴: 화살표·WASD 로 줄과 값, Enter·Space 확인, Esc 뒤로, Q·E 갈래
      e.preventDefault(); if (rebinding) return finishRebind(e.code);
      const d = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[e.code];
      if (d) menu.nav(...d); else if (e.code === 'Enter' || e.code === 'Space') menu.ok(); else if (e.code === 'Escape' || e.code === 'Backspace') menu.back(); else if (e.code === 'KeyQ' || e.code === 'KeyE') menu.tab(e.code === 'KeyQ' ? -1 : 1); else if (e.code === 'KeyR') menu.undo(); return;
    }
    if (boxOpen() && $('#center').dataset.kind !== 'grow' && !rebinding) {   // 상자: 화살표로 옮기고 Enter 로 누르고 Esc 로 닫는다(패드와 같은 길)
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code], k = $('#center').dataset.kind;
      if (k === 'start' && /^Digit[1-4]$/.test(e.code)) return $('#center').querySelectorAll('.fam')[e.code[5] - 1].click();
      if (d) { e.preventDefault(); $('#center').classList.add('kbnav'); return boxNav(...d); }
      if (e.code === 'Enter' || (e.code === 'Space' && show.on)) { e.preventDefault(); return boxOk(); }
      if (e.code === 'Escape' && BACK[k]) return BACK[k]();
    }
    keys.add(norm(e.code)); if (['up', 'down', 'left', 'right'].includes(bindOf(e.code)) || e.code.startsWith('Arrow')) autoRun = false;   // 톡 눌러도 멈춘다
    if (!state || typing()) return;
    if (photoOn && (e.code === 'Escape' || e.code === 'Enter')) { e.preventDefault(); return e.code === 'Enter' ? shoot() : photo(false); }
    const c = e.code;
    if (rebinding) { e.preventDefault(); keys.delete(norm(c)); finishRebind(c); return; }
    if (state.run?.phase === 'pick' && !openL) {   // 카드 고르기(RSH-03): 1·2·3, 또는 ←→ 와 Enter
      const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(c); if (i >= 0) return void (early() || takeCard(i));
      if (c === 'ArrowLeft' || c === 'ArrowRight') return cardMove(c === 'ArrowLeft' ? -1 : 1); if (c === 'Enter' || c === 'Space') { e.preventDefault(); return void (early() || takeCard(cardI)); }
    }
    if ($('#center').dataset.kind === 'quick' && !openL && /^Digit[1-9]$/.test(c)) { const t = $('#center').querySelector(`[data-tier="${c[5]}"]`); if (t) t.click(); return; }   // 바로 입장: 숫자로 등급 고르기
    const b = bindOf(c);
    const sk = openL === 'skills' && document.querySelector('.skrow.can:hover')?.dataset.skill, si = SLOT_KEYS.indexOf(b);   // 스킬 창에서 가리킨 스킬을 누른 키의 칸에
    if (sk && si > 0) { hideTip(); skillPut(si, sk); }
    else if (b && 'QERT'.includes(b) && b.length === 1) { pushHeld(b); noFight(); }
    else if (b === 'dodge') { pendDodge = state.t; e.preventDefault(); }
    else if (b === 'flask0') pendFlask = 0;
    else if (b === 'flask1') pendFlask = 1;
    else if (b === 'pick') pickKey();
    else if (b === 'quick') quickBox();
    else if (b === 'photo') photo(!photoOn);
    else if (b === 'view') setChase(!view.chase.want);
    else if (['inv', 'skills', 'know', 'grow', 'job', 'help'].includes(b)) { e.preventDefault(); togglePanel(b); }
    else if (b === 'walk') walkOn = !walkOn;
    else if (b === 'run') { autoRun = !autoRun; if (autoRun) toast('계속 달린다 — 이동 키를 누르면 멈춘다'); }
    else if (b === 'mute') { setSfx(!sfxOn()); toast(sfxOn() ? '소리 켬' : '소리 끔'); if (sfxOn()) SFX.ui(); renderPanels(); }
    else if (!b && c === 'Slash' && e.shiftKey) togglePanel('help');
    else if (b === 'names') { e.preventDefault(); view.altShow = opt.namesT ? !view.altShow : true; }   // 누르는 동안 모든 몹 이름·체력 보기
    else if (b === 'map') { e.preventDefault(); toggleMap(); }   // 큰 지도 겹쳐 보기
    else if (c === 'Escape') { if (!$('#picker').hidden) hidePicker(); else if (letGo()) return; else if (openL || openR) closePanels(); else if (view.bigMap) toggleMap(); else togglePanel('esc'); }
  });
  addEventListener('keyup', (e) => { keys.delete(norm(e.code)); const b = bindOf(e.code); if (b === 'names' && !opt.namesT) view.altShow = false; if (b && b.length === 1) dropHeld(b); });
  addEventListener('focus', () => setAway(true));
  addEventListener('blur', () => { if (opt.away) setAway(false); keys.clear(); downM.clear(); held.length = 0; view.altShow = false; if (fighting() && !menu.on && state.run.phase !== 'pick') togglePanel('esc'); });   // 다른 창으로 가면 싸움을 멈춘다
  for (const b of document.querySelectorAll('.menus button')) b.addEventListener('click', () => togglePanel(b.dataset.panel));
  $('#flask0').addEventListener('click', () => (pendFlask = 0));
  $('#flask1').addEventListener('click', () => (pendFlask = 1));
}
// ───────── 뒤따라가는 시점(FLD-10): V 로 위에서 보는 시점과 오간다. 어느 장소에서 켜지는지는 engine/data.js viewOf ─────────
// 마우스를 화면에 잡아 두고(커서가 사라진다) 움직인 만큼 둘러본다. 창·큰 지도를 열면 놓고, 닫으면 다시 잡는다
const look = { free: true, mode: '', ours: false, deg: null, skip: false, held: false, asking: false };   // skip: 막 잡은 순간의 첫 움직임은 커서가 옮겨진 만큼 튀므로 버린다
const looking = () => !!state && view.chase.on, lookLocked = () => document.pointerLockElement === $('#view');
const lookWant = () => looking() && !menu.on && !openL && !openR && !view.bigMap && $('#center').hidden && !rebinding && !pad.aiming;
const far2 = (d) => Math.hypot(d.x - state.runner.x, d.y - state.runner.y), lootList = () => (state.ground || []).filter((d) => (d.where || 'field') === state.mode && far2(d) <= ctx.C['fld.pick_r'] && view.lootShown(state, ctx, d)).sort((p, q) => far2(p) - far2(q)), lootNear = () => lootList().length > 0;   // 닿는 물건, 가까운 것부터
function lookLock() { if (lookLocked() || look.asking || !lookWant()) return; look.asking = true; const end = () => { look.asking = false; }; try { const q = $('#view').requestPointerLock(); if (q?.then) q.then(end, end); else end(); } catch { end(); } }   // 브라우저가 거절하면(클릭 전) 안내 글이 남아 클릭을 기다린다
function setChase(on, quiet) { view.chase.want = on; try { localStorage.setItem('dungeon.view', on ? 'chase' : 'top'); } catch {} lookStep(); lookLock(); if (!quiet) toast(on ? (dev.pad ? '뒤따라가는 시점 — {rs} 둘러보기' : '뒤따라가는 시점 — 마우스로 둘러보기 {view}') : '위에서 보는 시점 {view}'); renderPanels(); }
function lookStep() {
  const c = view.chase; if (c.want === undefined) { try { c.want = localStorage.getItem('dungeon.view') !== 'top'; } catch { c.want = true; } }
  const mode = state?.mode || 'start'; c.on = c.want && viewOf(state) === 'chase';
  if (mode !== look.mode) { if (mode === 'field' && look.mode) { c.yaw = Math.atan2(state.runner.fy, state.runner.fx); } look.mode = mode; }   // 건물에서 나오면 나온 쪽을 본다
  const want = lookWant(); if (want && look.free) lookLock(); look.free = !want;
  if (!want && lookLocked()) { look.ours = true; document.exitPointerLock(); }
  const deg = c.on && !opt.mapN ? Math.round((c.yaw * 180) / Math.PI - 90) : 0; if (deg !== look.deg) { look.deg = deg; document.querySelector('.mapring').style.setProperty('--north', deg + 'deg'); }
  const hint = !(want && !lookLocked()); if ($('#lookHint').hidden !== hint) $('#lookHint').hidden = hint;
}
function bindLook(cv) {
  document.body.append(el('div', { id: 'lookHint', hidden: true }, ...rich('화면을 클릭하면 마우스로 둘러볼 수 있다 · {view} 위에서 보기')));
  let px = 0, py = 0;
  addEventListener('pointermove', (e) => { if (!looking() || !e.isTrusted) return; if (lookLocked()) { if (look.skip) look.skip = false; else view.chase.turn(e.movementX * opt.sensM / 100, e.movementY * opt.sensM / 100 * (opt.invY ? -1 : 1)); } else if (e.buttons && e.target === cv && !view.bigMap) view.chase.turn(e.clientX - px, e.clientY - py); px = e.clientX; py = e.clientY; });   // 잡지 못하는 브라우저에서는 끌어서
  document.addEventListener('pointerlockchange', () => { if (lookLocked()) { look.skip = look.held = true; return; } if (look.held && !look.ours && lookWant()) togglePanel('esc'); look.ours = look.held = false; });   // Esc 는 브라우저가 먼저 가져가 마우스만 놓는다. 그때 메뉴를 연다
}
// 전체 화면(메뉴 단추, Alt+Enter). Esc 를 게임 메뉴로 쓰게 잡아 둔다 — 막는 브라우저에서는 Esc 가 전체 화면을 끈다
async function fullscreen() {
  try { if (document.fullscreenElement) return await document.exitFullscreen(); await document.documentElement.requestFullscreen(); await navigator.keyboard?.lock?.(['Escape']); }
  catch { toast('전체 화면은 마우스나 키보드로 켤 수 있다'); }
}
document.addEventListener('fullscreenchange', () => { if (menu.on) menu.paint(); });
function noFight() { if (state?.mode === 'field') toast('도시는 안전지대 — 싸움은 불 켜진 문 안에서만'); }   // 스킬 키가 고장 난 줄 알지 않게(FLD-01)
function pushHeld(k) { const i = held.indexOf(k); if (i >= 0) held.splice(i, 1); held.push(k); tap.k = k; tap.t = state ? state.t : -99; refuse(k); }
// 아직 못 쓰는 스킬을 눌렀을 때: 칸이 움찔하고, 마나가 모자라면 마나 구슬이 번쩍인다 — 왜 안 나가는지 눈으로 알게
function refuse(k) {
  const i = SLOT_KEYS.indexOf(k), id = slotSkill(i); if (!id || id === '기본 공격' || state.mode !== 'rift') return;
  const R = state.runner, poor = (R.mp ?? 99) < (ctx.skills[id]['마나'] || 0); if (!(R.cds[id] > 0.25 / ctx.dt) && !poor) return;
  replay($(`#skillBar .slot[data-i="${i}"]`), 'no'); if (poor) replay($('#manaOrb'), 'no');
}
const replay = (e, c) => { if (!e) return; e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
// 카드를 고르는 동안에도 계속 누르고 있던 스킬 단추는 싸움이 이어지면 다시 누른 것으로 친다. 왜: 카드가 뜰 때 누름을 비우므로, 손을 떼지 않은 사람은 스킬이 멈춘 채였다
const downM = new Set();   // 지금 눌려 있는 마우스 단추
function reHold() { for (const k of [...downM, ...[...keys].map(bindOf)]) if (k !== 'LMB' && SLOT_KEYS.includes(k) && !held.includes(k)) held.push(k); }
function dropHeld(k) { const i = held.indexOf(k); if (i >= 0) held.splice(i, 1); }

// ───────── 틱 결과(fx) → 알림·상호작용 글 ─────────
function handleFx(fx) {
  if (!fx?.length) return;
  view.pushFx(fx, ctx, state);
  for (const f of fx) {
    switch (f.k) {
      case 'skill': if (f.id === slotSkill(SLOT_KEYS.indexOf(tap.k))) tap.k = null; if (f.id === '기본 공격') SFX.shot(state.gear.arm?.family, armAttr(state), f.stage); else (f.ult ? SFX.ult : SFX.skill)(f.shape, armAttr(state), f.stage); if (f.ult) rumble(0.6, 0.6, 220); break;   // 궁극은 낮게 깔리는 큰 소리
      case 'fin': SFX.fin(f, armAttr(state)); finSay(f); if (f.stage >= 4) rumble(0, 0.3, 60); break;   // 기본 공격 마무리 한 방(SKL-16)
      case 'echo': SFX.echo(f); break;
      case 'infect': lost('감염되어 닳음', f.v); if (f.v >= 0.5) num(state.runner.x, state.runner.y, '-' + fmt(f.v), '#6bff6b', false); break;   // 감염: 맞지 않아도 닳는 까닭을 1초마다 보인다(RSH-10)
      case 'flask': SFX.flask(f.k); break;
      case 'hit': { const big = view.byHand(); late(f, () => { if (f.react) num(f.x, f.y, f.react, '', false, 'rx'); SFX.hit(f, big); if (f.v > 0) hurtNum(f); if (f.eff < 0) dull(f.attr); }); break; }   // 때린 피해 숫자(속성 색). 보여 주기만 하므로 Math.random 은 화면 흔들림용
      case 'reveal': toast(`성질 알아냄: ${f.kind} — ${goodFor(f.trait)}`); break;
      case 'newSkill': SFX.grow(); rumble(0.4, 0.7, 260); banner(`새 스킬 — ${f.id}`, (SKILL_DOES[f.id] ? SKILL_DOES[f.id][1] + ' · ' : '') + (state.equipped.includes(f.id) ? '빈 칸에 저절로 들어갔다 {skills}' : state.mode === 'field' ? '칸이 모두 찼다 — 스킬 창에서 바꿔 넣는다 {skills}' : '칸이 모두 찼다 — 도시로 나가면 바꿔 넣을 수 있다'), true, 'skill', skillArtName(f.id)); break;
      case 'level': SFX.level(); toast(`${f.id} 숙련 ${f.level}단계`); break;
      case 'box': { const n = boxesOf(ctx, state.seed, f.bid).length, got = state.surveyed[f.bid] || 0; let k = 0; for (let i = 0; i < n; i++) if (got & (1 << i)) k++; SFX.coin(); rumble(0.15, 0.4, 120); num(f.x, f.y, `${k} / ${n}`, '#ffd24a'); break; }   // 몇 번째 상자인지
      case 'knowledge': if (!fx.some((q) => q.k === 'survey')) toast(`${f.attr} 지식 ${f.n}개`); break;
      case 'principle': if (!fx.some((q) => q.k === 'survey')) toast(`${f.attr} — 시너지 준비됨 · ${f.attr} 칩을 팔에 꽂고 스킬 둘을 함께 쓴다`, 'mag'); break;
      case 'insight': SFX.grow(); rumble(0.4, 0.7, 260); if (f.first) banner(`시너지 발견 — ${f.attr}`, `${f.pair.join(' + ')}${f.n > 1 ? ` 밖에 ${f.n - 1}짝` : ''} · ${SYN_DOES[f.attr]}`, true, 'skill', skillArtName(f.pair[0])); else toast(`시너지 발견 — ${f.attr} · ${f.pair.join(' + ')}`, 'mag'); break;
      case 'embody': toast(`깊이 이해 — ${f.id} · ${f.attr} 지식의 힘을 더 크게 받는다`, 'mag'); break;
      case 'hint': toast(`${f.id} — ${f.attr} 지식을 하나 얻으면 더 세진다 · ${usesOf(f.attr)} 건물에서 나온다`, 'mag'); break;   // SKL-05
      case 'survey': surveyDone(f, fx); break;
      case 'chain': SFX.chain(f); break;
      case 'boom': case 'burst': SFX.boom(f); break;
      case 'weak': SFX.weak(f); num(f.x, f.y, '약화', '#ffd21f'); break;   // 체력이 다 닳아 약해진 순간(곁에 서면 봉인)
      case 'seal': late(f, () => SFX.seal(f)); rumble(0.2, f.boss ? 0.9 : 0.5, f.boss ? 400 : 160); if (!isRush(state) || f.elite) num(f.x, f.y, f.boss ? '봉인 완료' : '봉인', '#ff7bea'); break;   // 봉인되는 순간 글자(고리는 view 가 그림)
      case 'aggro': toast('몹 무리가 알아챘다'); break;
      case 'rest': toast('푹 쉬었다 — 체력·물약 가득'); break;
      case 'leash': toast('따돌렸다 — 무리가 자리로 돌아간다'); break;
      case 'groupClear': SFX.ui(); toast(f.elite ? '엘리트 봉인 — 보스가 깨어날 수 있다' : `무리 정리 — 남은 무리 ${f.left}`, f.elite ? 'mag' : ''); break;
      case 'found': SFX.level(); toast(`${f.tier ? `불 켜진 문을 찾았다: ${f.type} ${f.tier}등급` : `입구를 찾았다: ${f.type}`} — 큰 지도{map}에서 바로 올 수 있다`, 'mag'); break;
      case 'travel': SFX.ui(); break;
      case 'growUp': SFX.level(); toast(`행동 단계: ${f.act} ${f.tier}단계 — ${growReward(f.act, growBonus(state, ctx, f.act))}`, 'r-1'); break;   // 행동이 한 단계 자람(SKL-15)
      case 'jobUp': SFX.fanfare(); rumble(0.4, 0.6, 260); if (f.grade === 1) banner(`직업 열림 — ${f.job}`, `「${f.title}」 · 직업 스킬이 생겼다 {job}`, true); else toast(`${f.job} ${JGRADE[f.grade]}등급 「${f.title}」 — ${jobGainText(f.job, f.grade)}${f.grade === 3 && jobDue().includes(f.job) ? ' {job}' : ''}`, 'r-1'); break;   // 직업(SKL-14)
      case 'rankUp': SFX.fanfare(); rumble(0.4, 0.6, 260); banner(`러너 격 ${f.rank} — ${f.title}`, ctx.C.tables.ranks[f.rank]['스킬 칸 더'] > (ctx.C.tables.ranks[f.rank - 1]?.['스킬 칸 더'] || 0) ? (slotDue() ? `스킬 칸이 하나 늘었다 — ${state.mode === 'field' ? '넣을 스킬을 고른다' : '도시로 나가면 채울 수 있다'} {skills}` : '스킬 칸이 하나 늘었다') : '가진 직업이 쌓여 칭호가 올랐다', true); break;
      case 'balanced': banner('고른 러너', `여러 행동을 고르게 — 모든 행동 보상 ×${ctx.C['skl.grow_balance_mult']}`, true); break;
      case 'pickup': (f.kind === 'item' && f.item.grade >= 2 ? SFX.rare : f.kind === 'item' ? SFX.pickup : SFX.coin)(); rumble(0, 0.35, 70); gained(f); break;
      case 'itemDrop': (f.grade >= 2 ? SFX.rare : f.grade >= 1 ? SFX.loot : SFX.dropLow)(f); if (f.grade >= 1) caption(f.grade >= 2 ? '귀한 장비 떨어지는 소리' : '좋은 장비 떨어지는 소리', f); if (f.grade >= 2) rumble(0, 0.4, 120); break;   // 장비가 떨어지는 소리(장르 관례: 소리로 먼저 안다)
      case 'research': if (f.stage === 1 && fx.some((q) => q.k === 'reveal' && q.kind === f.kind)) break; toast(f.stage === 2 ? `연구 2단계: ${f.kind} — ${f.habit}` : `연구 ${f.stage}단계: ${f.kind}`); break;
      case 'enter': banner('변형된 거리', `${state.run.type} · ${f.tier}등급`, true); break;
      case 'elite': SFX.elite(); banner(`엘리트 — ${f.type}`, '', true); break;
      case 'boss': SFX.boss(); banner(isBoss(state) ? BOSSES[state.run.boss].name : `${state.run?.type || '균열'}의 주인`, f.pats.join(' · ')); break;
      case 'rushStart': wayMark(); litWas ??= litStep(); prevPos = new Map(); if (openL || openR) closePanels(); view.bigMap = false; SFX.boss(); banner(PLACE_NAME.rush, `${f.tier}등급 · ${fitOf(state, ctx, f.tier, state.run)} · ${attrSay(state.run)}`, true); break;
      case 'bossStart': wayMark(); litWas ??= litStep(); prevPos = new Map(); if (openL || openR) closePanels(); view.bigMap = false; banner(PLACE_NAME.boss, `${BOSSES[f.boss].name} · ${f.tier}등급 · ${fitOf(state, ctx, f.tier, state.run)}`, true); break;
      case 'bossDoor': SFX.level(); toast(`정화도 ${ctx.C['cty.boss_at']}% — 보스전 문이 켜졌다: ${BOSSES[f.boss].name} ${f.tier}등급. 큰 지도{map}의 주황 문`, 'mag'); break;
      case 'bossWin': SFX.bell(); rumble(1, 1, 700); banner('보스 봉인', BOSSES[f.boss].name, false, 'win'); setTimeout(() => { if (boxWait()) { SFX.land(); rumble(0.9, 0.3, 200); } }, 950); break;
      case 'bossBox': openBox(f); break;
      case 'rushPick': pickBox(); break;
      case 'pen': { SFX.pen(f); rumble(0.2, 0.5, 200); const left = penNext(state, ctx); num(f.x, f.y, `${f.n}마리 가둠`, '#8df0ff', false, 'pen'); if (left && state.pen.n < left) num(state.runner.x, state.runner.y, `다음 스킬까지 ${left - state.pen.n}`, '#8df0ff', false, 'sm'); break; }   // 가두기(SKL-17)
      case 'penBurst': SFX.penBurst(f); rumble(Math.min(1, 0.4 + f.n * 0.12), 0.7, 260); if (f.sealed > 1) num(f.x, f.y, f.all && f.sealed >= f.n ? `${f.sealed}마리 통째 봉인!` : `${f.sealed}마리 한꺼번에!`, '#ffc8f2', false, 'pen big'); break;
      case 'penChain': SFX.penChain(f); break;
      case 'penLearn': SFX.grow(); rumble(0.4, 0.7, 260); banner('새 스킬 — 가두기', '달린 자리에 빛줄이 남는다 · 몹 둘레를 한 바퀴 돌아 줄을 이으면 갇힌다', true, 'grew', '가두기'); break;
      case 'penUp': SFX.grow(); rumble(0.4, 0.7, 260); hudKey = ''; banner(f.id, PEN_OF[f.id].say[1], true, 'grew', f.id); log(`가두기 나무: ${f.id}`, 'mag'); break;
      case 'surgeWarn': banner('사방에서 몰려온다', '스킬을 아껴 두었다가 모였을 때 쓸어버린다', true); view.rushRoom?.alarm(); SFX.surge(); break;
      case 'surge': SFX.pack({}); break;
      case 'pack': SFX.pack(f); caption('몹 무리가 들어오는 소리', f); break;
      case 'leave': litSay(); break;
      case 'rushGrow': SFX.grow(); if (f.hand > f.was) setTimeout(() => SFX.warm(f.hand), 420); hudKey = ''; grewAt = performance.now(); grewId = f.id; finN = 0; banner(`${f.id} ${f.stage}단계`, `${growSaid(f.how)} · ${stageSay(f.id, f.stage)}${f.id !== '기본 공격' && f.hand > f.was ? ` · 기본 공격 ${f.hand}단계: ${stageSay('기본 공격', f.hand)}` : ''}`, true, 'grew'); log(`${f.id} ${f.stage}단계 — ${f.how}`, 'mag'); break;   // 큰 글과 남은 시간 아래 줄이 이미 말한다 — 같은 말을 왼쪽에 또 띄우지 않고 지난 알림에만 남긴다
      case 'rushEnd': SFX.bell(); rumble(0.8, 0.8, 500); banner('버티기 성공', f.n ? `남은 몹 ${f.n}마리를 한꺼번에 봉인` : '', false, 'win'); setTimeout(() => { if (isRush(state) && state.run.phase === 'loot') { SFX.land(); rumble(0.9, 0.3, 200); } }, 950); break;
      case 'rushBox': openBox(f); break;
      case 'edge': SFX.dodge(); SFX.penBurst({ x: f.x, y: f.y, n: Math.min(5, 2 + f.n) }); rumble(0.7, 0.9, 260); num(f.x, f.y, f.n ? '간발! 반격' : '간발!', '#ffffff', false, 'edge'); break;   // 간발의 회피(EDG-01)
      case 'rageFull': SFX.grow(); rumble(0.2, 0.6, 200); break;
      case 'overload': SFX.ult(null, armAttr(state)); SFX.burst(2); rumble(1, 1, 500); banner('과부하', '', true, 'over'); break;
      case 'overEnd': SFX.ui(); break;
      case 'bossOpen': SFX.weak(f); num(f.x, f.y, '빈틈! 몰아쳐라', '#ffe14a', false, 'edge'); break;   // 몰아친 뒤 지침(BOS-06)
      case 'shift': { const b = BOSSES[f.boss], T = b.turn[f.phase - 2]; SFX.boss(); SFX.charge(); rumble(0.8, 0.6, 900); banner(T[0], `${b.name} ${f.phase}단계 — ${T[1]}`, false, 'shift'); log(`${b.name} ${f.phase}단계`, 'mag'); break; }   // 변신(BOS-07)
      case 'shiftEnd': SFX.burst(2); SFX.land(); rumble(1, 1, 400); break;
      case 'phase3': SFX.elite(); toast('보스 3단계 — 작고 빨라졌다', 'mag'); break;
      case 'phase2': SFX.elite(); toast(isBoss(state) && state.run.boss === 'furnace' ? '보스 2단계 — 공장이 되어 제자리에 선다. 바깥쪽 바닥이 달아오른다' : `보스 2단계${f.pat ? ' — ' + f.pat + ' 더함' : ''}`, 'mag'); break;
      case 'dodge': SFX.dodge(); num(state.runner.x, state.runner.y, '피함'); break;
      case 'hurt': { SFX.hurt(); rumble(Math.min(1, 0.25 + f.v / (maxHp(state, ctx) * 0.25)), 0.3, 140); if (Math.round(f.v) >= 1 && state?.runner) num(state.runner.x, state.runner.y, '-' + Math.round(f.v), '#ff5a6e', false, 'me');   // 내가 맞은 피해 숫자(붉은색, 크게)
 if (inRoom(state)) lost(HIT_SAID[f.act] || HIT_SAID[f.src] || f.src, f.v);   // 무엇에 얼마나 맞았는지(RSH-10)
 const v = $('#vig'); v.classList.remove('hit'); void v.offsetWidth; v.classList.add('hit'); if (f.x !== undefined) hitFrom(f); break; }   // 맞으면 화면 가장자리가 붉게 번쩍
      case 'noMana': SFX.no(); replay($('#manaOrb'), 'no'); toast('마나가 모자라다'); break;
      case 'flaskEmpty': { const n = f.k === 0 ? '체력' : '마나', on = state.runner.heal?.some((h) => h.k === f.k); if (!on) SFX.no(); replay($('#flask' + f.k), 'no'); toast(on ? `${n} 물약이 아직 듣는 중이다` : `${n} 물약이 비었다 — 몹을 봉인하면 찬다`); break; }
      case 'deny': SFX.no(); toast(f.why); break;
case 'dead': SFX.dead(); rumble(1, 0.6, 600); deathBox(f.by); break;
      case 'clear': SFX.boom(); clearBox(f); break;
      case 'untoss': SFX.pickup(); toast(`${f.n}개를 되찾았다 · 가방 ${bagCount(state)} / ${ctx.C['ger.bag_max']}`); break;
      case 'toss': SFX.ui(); toast(`${f.n}개를 버렸다 · 가방 ${bagCount(state)} / ${ctx.C['ger.bag_max']}`); break;
      case 'upgrade': { const it = [...Object.values(state.gear), ...allItems()].find((q) => q?.id === f.item); SFX.stamp(); rumble(0.2, 0.4, 120); lit(f.item); toast(`강화 +${f.up}${it?.slot ? change({ ...it, up: it.up - 1 }, it) : ''}`); break; }
      case 'merge': if (mergeRun) { mergeRun.push(f.item); log(`합성: ${itemName({ ...f.item, kind: f.chip ? 'chip' : 'part' })} (${GRADE[f.item.grade]})`, 'r-' + f.item.grade); break; } SFX.merge(); lit(f.item.id); toast(`합성: ${itemName({ ...f.item, kind: f.chip ? 'chip' : 'part' })} (${GRADE[f.item.grade]})`, 'r-' + f.item.grade); break;
    }
  }
}
const DMG_COLOR = { 전기: '#8fe6ff', 물: '#7fa8ff', 열: '#ff9a5a', 바이러스: '#8dff8d' };
// 덜 듣는 속성으로 때리고 있으면 한 판에 한 번 말해 준다: 숫자가 작은 까닭과 할 일(CBT-12)
let dullAt = null;
function dull(attr) { const k = state.run?.startT; if (k === undefined || dullAt === k) return; dullAt = k; toast(`${attr} 칩은 이 몹에 덜 듣는다 — 도시에서 다른 칩으로 바꿔 본다`); }
// 때린 그림이 닿는 순간에 맞춰 부른다(view.lateOf). 전에는 탄이 날아가는 동안 숫자와 소리가 먼저 났다
const late = (f, go) => { const w = view.lateOf(f); w < 0.02 ? go() : setTimeout(go, w * 1000); };
// 때린 피해 숫자. 같은 몹을 이어서 때리면 새로 띄우지 않고 하나를 더해 가며 키운다(본뜬 것: 하데스의 쌓이는 숫자) — 작은 숫자가 흩어져 있으면 얼마나 깎았는지 읽히지 않는다
const sums = new Map();
function hurtNum(f) {
  const now = performance.now(), o = sums.get(f.id), cls = f.eff > 0 || f.open ? 'wk' : f.eff < 0 ? 'rs' : '', color = f.eff < 0 ? '#c9c3e4' : DMG_COLOR[f.attr] || '#ffffff';
  if (o?.e.isConnected && now - o.t < 420 && opt.nums) { o.v += f.v; o.n++; o.t = now; o.e.textContent = fmt(o.v); o.e.className = 'sm sum ' + (cls || o.cls); o.e.style.setProperty('--k', Math.min(1.7, 1 + o.n * 0.1)); if (color !== '#ffffff') o.e.style.color = color; replay(o.e, 'hop'); clearTimeout(o.off); o.off = setTimeout(() => o.e.remove(), 800); return; }
  const e = num(f.x + (Math.random() - 0.5) * 0.5, f.y, f.v, color, true, 'sum ' + cls); if (sums.size > 60) for (const [k, q] of sums) if (!q.e.isConnected) sums.delete(k); if (e) { sums.set(f.id, { e, v: f.v, n: 0, t: now, cls, off: e.off }); replay(e, 'hop'); }
}
function num(x, y, text, color, small, cls = '') {
  const box = $('#nums'); if (box.childElementCount > 30 || (small && !opt.nums)) return;
  const [sx, sy, ok] = view.toScreen(x, y, 2); if (!ok) return;
  const e = el('span', {}, String(text).replace(/\d{4,}/, (d) => fmt(+d))); e.style.left = sx + 'px'; e.style.top = sy + 'px'; if (color) e.style.color = color; e.className = (small ? 'sm ' : '') + cls;
  box.append(e); e.off = setTimeout(() => e.remove(), 800); return e;
}
// 건물 하나를 다 조사했다(FLD-03): 얻은 것과 다음 지식까지 얼마나 남았는지를 한 번에 크게 보인다
// 왜: 상자 셋을 찾은 보상이 두 초짜리 작은 글 한 줄이라, 무엇을 얻었고 어디에 쓰는지 알 수 없었다
function surveyDone(f, fx) {
  const C = ctx.C, new1 = fx.find((q) => q.k === 'knowledge'), have = state.pieces[f.attr] || 0, need = C['knw.pieces'], mat = f.mat ? ` · ${f.attr} 재료 +${f.mat}` : '';
  const title = new1 ? `${f.attr} 지식 ${new1.n} / ${C['knw.per_attr']}` : `${f.attr} 조각 +${f.pieces}`;
  const sub = new1 ? `${fx.some((q) => q.k === 'principle') ? '시너지 준비됨' : `${f.attr} 스킬이 세진다`}${mat} {know}` : `지금 ${have} / ${need} — 다 모이면 ${f.attr} 지식이 된다${mat} {know}`;
  (new1 ? SFX.grow : SFX.loot)(); rumble(0.3, 0.6, 260); banner(title, sub, true, 'got', ''); log(`건물 조사: ${title}${mat}`);
}
// 같은 알림이 이미 떠 있으면 새로 쌓지 않고 몇 번인지만 센다. 지나간 알림은 멈춤 메뉴의 「지난 알림」에서 다시 본다
const LOG = [];
function log(text, cls = '') { const last = LOG[LOG.length - 1]; if (last?.text === text) last.n++; else { LOG.push({ text, cls, n: 1, t: state?.t || 0 }); if (LOG.length > 80) LOG.shift(); } }
function toast(text, cls = '') {
  const b = $('#toasts'), same = [...b.children].find((e) => e.txt === text && e.at + 2200 > performance.now()); log(text, cls);
  if (same) { same.n++; let q = same.querySelector('.n'); if (!q) { q = el('span', { class: 'n' }); same.append(q); } q.textContent = ' ×' + same.n; return; }
  while (b.childElementCount > 3) b.firstChild.remove(); const e = el('div', { class: cls }, ...rich(text)); e.txt = text; e.n = 1; e.at = performance.now(); b.append(e); setTimeout(() => e.remove(), 2600);
}
// 맞은 쪽: 화면 가운데 둘레에 붉은 활이 때린 쪽을 가리킨다. 보는 방향을 돌려도 맞게 화면에 비친 자리로 잰다
// 소리 자막(설정 → 소리): 소리로만 알 수 있는 것을 글과 방향으로 보인다. 소리를 꺼 두었거나 못 들어도 놓치지 않게
// 배너·알림이 이미 뜨는 소리는 넣지 않는다(같은 말을 두 번 하지 않게). 같은 소리가 이어지면 방향만 고친다
function caption(text, f) {
  if (!opt.caps || !state?.runner) return;
  const R = state.runner, d = Math.hypot(f.x - R.x, f.y - R.y), box = $('#caps'), a = view.toScreen(R.x, R.y, 0.5), k = Math.min(1, 1.5 / (d || 1)), b = view.toScreen(R.x + (f.x - R.x) * k, R.y + (f.y - R.y) * k, 0.5);
  let e = [...box.children].find((q) => q.dataset.t === text); if (!e) { while (box.childElementCount > 2) box.firstChild.remove(); e = el('div', {}); e.dataset.t = text; box.append(e); }
  e.replaceChildren(d < 2 ? el('b', {}, '●') : el('b', { style: `transform:rotate(${Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) * 57.2958)}deg)` }, '➤'), text);
  clearTimeout(e.off); e.off = setTimeout(() => e.remove(), 2600);
}
function hitFrom(f) {
  const R = state.runner, a = view.toScreen(R.x, R.y, 0.5), d = Math.hypot(f.x - R.x, f.y - R.y) || 1, b = view.toScreen(R.x + (f.x - R.x) / d * 1.5, R.y + (f.y - R.y) / d * 1.5, 0.5); if (d < 0.3) return;
  const e = el('i', { style: `--a:${Math.atan2(b[1] - a[1], b[0] - a[0]) * 57.2958}deg;left:${a[0]}px;top:${a[1]}px` }), box = $('#hits'); while (box.childElementCount > 3) box.firstChild.remove(); box.append(e); setTimeout(() => e.remove(), 700);
}
// 화면 밖 엘리트·보스: 가장자리에 그쪽을 가리키는 화살표(셋까지)
const wayM = (to, R) => Math.round(view.way?.path && view.way.key === (view.mark ? `표시 ${to.x},${to.y}` : wayKey(to)) ? view.way.len : Math.hypot(to.x - R.x, to.y - R.y));   // 걸어갈 거리(길을 아직 모르면 곧은 거리)
// 처음 안내: 처음 겪는 그때 한 번만, 하던 일을 막지 않고 왼쪽에 뜬다. 한 번에 하나씩, 글은 manual.js 의 COACH
const coach = { seen: new Set((() => { try { return JSON.parse(localStorage.getItem('dungeon.coach') || '[]'); } catch { return []; } })()), until: 0, next: 0, t: 0, from: 0, did: null };
// 해 보면 끝나는 안내: 정한 시간에 사라지지 않고, 실제로 할 때까지 남는다(왜: 이동 방법이 2.6초 만에 사라져, 놓치면 무엇을 눌러야 할지 몰랐다)
const COACH_DO = { move: () => { const { x, y } = state.runner; return () => Math.hypot(state.runner.x - x, state.runner.y - y) > 3; }, look: () => { const y = view.chase.yaw; return () => Math.abs(view.chase.yaw - y) > 0.7; } };
if (coach.seen.has('city')) for (const k of ['move', 'look']) coach.seen.add(k);   // 이미 하던 사람에게 걷는 법부터 다시 알려 주지 않는다
function coachSave() { try { localStorage.setItem('dungeon.coach', JSON.stringify([...coach.seen])); } catch { /* 이번에만 */ } }
function coachReset() { coach.seen.clear(); coach.until = coach.next = 0; coachSave(); toast('처음 안내를 다시 보여 준다'); }
function coachTick() {
  const now = performance.now(), box = $('#coach'), busy = menu.on || !$('#center').hidden || openL || openR || view.bigMap;
  const gone = now - (coach.at || now); coach.at = now; if (!box.hidden && busy) coach.until += gone;   // 창이나 카드에 가려 못 읽는 동안은 시간이 가지 않는다
  if (!box.hidden && (now > coach.until || !opt.coach || coach.mode !== state.mode)) {
    box.hidden = true; if (coach.mode !== state.mode) { coach.next = now + 1500; if (now - coach.from < 3500) { coach.seen.delete(coach.id); coachSave(); } }   // 읽을 새 없이 장소가 바뀌었으면 다음에 다시 보인다
  }
  if (!box.hidden && !busy && coach.did && now - coach.from > 900 && coach.did()) { coach.did = null; coach.until = now + 1100; coach.next = now + 1800; box.classList.add('did'); SFX.menuOk(); }   // 도시 안내를 싸움터까지 들고 가지 않는다
  box.classList.toggle('wait', !$('#center').hidden || !!view.bigMap);   // 빈 값을 넘기면 켜졌다 꺼졌다 한다(큰 지도를 열기 전까지 카드가 깜빡였다)
  if (!opt.coach || busy || !box.hidden || now < coach.next || now - coach.t < 300) return; coach.t = now;
  const s = state, R = s.runner, fight = s.mode === 'rift', want = {
    edge: fight && inRoom(s) && s.run.time * ctx.dt > 12 && s.cb.tele.length > 0, over: fight && s.run.rage >= 100,
    move: !fight, look: !fight && looking(), low: fight && !s.run.dead && R.hp < maxHp(s, ctx) * 0.5 && R.flasks?.[0] > 0, tele: fight && s.cb.tele.length > 0, mana: fight && R.mp < maxMp(s, ctx) * 0.25 && R.flasks?.[1] > 0,
    fight, pen: fight && penHas(s, PEN_ROOT) && s.run.phase === 'fight' && (s.run.line?.length || 0) > 8, state: fight && (R.st.wet > 0 || R.st.heat > 0 || R.st.inf > 0 || R.st.shock > 0), drop: (s.ground || []).some((d) => d.kind === 'item' && (d.where || 'field') === s.mode && Math.hypot(d.x - R.x, d.y - R.y) < 9), door: !fight && !!doorHere(), city: !fight, better: !fight && betterSet().length > 0, merge: !fight && mergeSets().length > 0,
    chip: !fight && state.chips.length > 0 && !['arm', 'skin', 'nerve'].some((k) => state.gear[k]?.chips?.length) };
  const id = Object.keys(want).find((k) => want[k] && !coach.seen.has(k)); if (!id) return;
  const [t, x, xp] = COACH[id]; coach.id = id; coach.seen.add(id); coachSave(); coach.mode = s.mode; coach.from = now; coach.did = COACH_DO[id]?.() || null; coach.until = now + (coach.did ? 60000 : 9000); coach.next = coach.until + 5000; box.classList.remove('did'); box.classList.toggle('high', inRoom(s));
  box.replaceChildren(el('b', {}, t), el('p', {}, ...rich((dev.pad && xp) || x))); box.hidden = false; SFX.ui();
}
// 작은 지도와 목표 글이 놓인 자리. 이름표와 화면 끝 화살표가 이 자리를 비킨다. 자리는 드물게 바뀌므로 반 초에 한 번만 잰다
let keepAt = 0;
function keepOut(now) {
  if (now < keepAt) return; keepAt = now + 500;
  view.keep = ['.mapring', '#objective'].map((q) => $(q).getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => [r.left - 10, r.top - 8, innerWidth, r.bottom + 10]);
  view.hud = [...document.querySelectorAll('.plate, .orb, .menus')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => [r.left, r.top, r.right, r.bottom]);
}
const inKeep = (x, y) => (view.keep || []).find((q) => x > q[0] && x < q[2] && y > q[1] && y < q[3]);
const underHud = (x, y) => (view.hud || []).some((q) => x > q[0] && x < q[2] && y > q[1] && y < q[3]);   // 아래 체력·스킬·창 단추에 가린 이름표는 보이는 것이 아니다
function edgeMarks() {
  const box = $('#edges'), L = state.mode === 'rift' && !view.bigMap ? [...mobsOf(state).filter((m) => (m.elite || m.boss) && !m.sealed && !m.weak), ...(boxWait() ? [{ id: 'box', gold: 1, x: roomOf(state).box[0], y: roomOf(state).box[1] }] : []), ...leftOver().sort((p, q) => far2(p) - far2(q))] : [], x0 = 70, x1 = innerWidth - 70, y0 = 110 * UI, y1 = innerHeight - 226 * UI, cx = innerWidth / 2, cy = (y0 + y1) / 2, out = [];
  for (const m of L) { const R = state.runner; if (Math.hypot(m.x - R.x, m.y - R.y) > 45) continue; let [x, y, ok] = view.toScreen(m.x, m.y, 1); if (ok && x > x0 && x < x1 && y > y0 && y < y1 && !inKeep(x, y)) continue; if (view.labelRects?.some((q) => q.id === m.id && q.x0 >= 0 && q.x1 <= view.oW && q.y0 >= 0 && q.y1 * UI <= innerHeight && !inKeep((q.x0 + q.x1) / 2 * UI, (q.y0 + q.y1) / 2 * UI) && ![q.x0 + 8, (q.x0 + q.x1) / 2, q.x1 - 8].some((x) => underHud(x * UI, (q.y0 + q.y1) / 2 * UI)))) continue;   // 이름표가 다 보이면 화살표는 군더더기
    if (!ok) { x = 2 * cx - x; y = innerHeight * 2; } const dx = x - cx, dy = y - cy; let k = Math.min((dx > 0 ? x1 - cx : cx - x0) / Math.max(1, Math.abs(dx)), (dy > 0 ? y1 - cy : cy - y0) / Math.max(1, Math.abs(dy))); for (let n = 0; n < 2; n++) { const q = inKeep(cx + dx * k, cy + dy * k); if (q && dx > 0) k = Math.min(k, (q[0] - 22 * UI - cx) / dx); } out.push([cx + dx * k, cy + dy * k, Math.atan2(dy, dx), m]); if (out.length > 2) break; }
  while (box.childElementCount > out.length) box.lastChild.remove(); while (box.childElementCount < out.length) box.append(el('i'));
  out.forEach(([x, y, a, m], i) => { const e = box.children[i]; e.style.cssText = `left:${x}px;top:${y}px;--a:${a * 57.2958}deg`; e.className = m.gold ? 'gold' : m.boss ? 'boss' : m.kind === 'item' || m.where ? 'drop' : ''; });
}

// ───────── 화면 위 띠 ─────────
let hudKey = '';
const fill = (e, ...kids) => e.replaceChildren(...kids.filter(Boolean));   // 빈 칸은 빼고 채운다(그냥 넣으면 "null" 글자가 된다)
function renderHud(force) {
  if (!state?.runner) return;
  const R = state.runner, mh = maxHp(state, ctx), mm = maxMp(state, ctx), C = ctx.C;
  $('#lifeFill').style.height = Math.max(0, R.hp / mh * 100) + '%'; $('#lifeGone').style.height = Math.max(0, R.hp / mh * 100) + '%'; $('#lifeOrb').classList.toggle('inf', R.st.inf > 0);   // 방금 잃은 만큼이 하얗게 남았다가 뒤따라 줄어든다
  $('#vig').classList.toggle('low', state.mode === 'rift' && R.hp > 0 && R.hp / mh < 0.3);   // 안전한 도시에서는 다그치지 않는다
  $('#lifeNum').textContent = `${Math.min(Math.round(mh), Math.max(0, Math.ceil(R.hp)))} / ${Math.round(mh)}`;   // 소수점 때문에 「136/135」가 되지 않게
  $('#manaFill').style.height = Math.max(0, (R.mp ?? mm) / mm * 100) + '%';
  $('#manaNum').textContent = `${Math.floor(R.mp ?? mm)} / ${Math.round(mm)}`;
  for (const k of [0, 1]) {
    const f = $('#flask' + k), v = (R.flasks?.[k] ?? C['cbt.flask_max']) / C['cbt.flask_max'];
    f.querySelector('i').style.height = v * 50 + 'px';
    const drinking = !!R.heal?.some((h) => h.k === k); f.classList.toggle('on', drinking);
    f.classList.toggle('need', state.mode === 'rift' && !drinking && (R.flasks?.[k] ?? 0) >= 1 && (k === 0 ? R.hp > 0 && R.hp / mh < 0.35 : (R.mp ?? mm) / mm < 0.15));   // 지금 마시면 좋을 때 칸이 부른다
    const n = R.flasks?.[k] ?? C['cbt.flask_max']; f.classList.toggle('empty', n < 1);
    f.querySelector('em').textContent = fmt(n);   // 남은 모금 수(몹을 봉인하면 찬다)
  }
  const nf = freshCount(), nb = $('.menus [data-panel=inv]'); if (nb && nb.dataset.n !== String(nf)) { nb.dataset.n = nf; nb.classList.toggle('new', nf > 0); }   // 가방 단추에 새 물건 수
  const jd = jobDue().length, jb = $('.menus [data-panel=job]'); if (jb && jb.dataset.n !== String(jd)) { jb.dataset.n = jd; jb.classList.toggle('new', jd > 0); }   // 직업 단추에 고를 변형 수
  // 빈 스킬 칸에 넣을 스킬이 있으면 스킬 단추에 수를 달고 도시에서 그 칸을 빛낸다. 왜: 러너 격이 올라 칸이 늘어도 빈 채로 남는데, 잠깐 뜨는 글을 놓치면 한 칸을 비운 채 계속 싸웠다. 스킬 창을 한 번 열어 보면 일부러 비운 것으로 보고 거둔다
  const free = slotDue(); slotSeen = openL === 'skills' ? free : Math.min(slotSeen, free); const sd = state.mode === 'field' && free > slotSeen ? free : 0, sb = $('.menus [data-panel=skills]'); if (sb && sb.dataset.n !== String(sd)) { sb.dataset.n = sd; sb.classList.toggle('new', sd > 0); document.body.classList.toggle('slotdue', sd > 0); }
  const z = state.zones.z0; $('#xpBar').querySelector('i').style.width = z.purify + '%';
  const lowEl = $('#lowlife'), lowAt = 0.3, ratio = R.hp / mh;   // 체력 30% 아래부터, 적을수록 진하게
  lowEl.classList.toggle('on', ratio > 0 && ratio < lowAt); if (ratio < lowAt) lowEl.style.setProperty('--low', (0.25 + 0.65 * (1 - ratio / lowAt)).toFixed(2));
  // 상태 아이콘
  const st = []; const T = (n) => fmt(n * ctx.dt);
  if (R.st.wet > 0) st.push(['젖음', T(R.st.wet), '#3c7bff']); if (R.st.shock > 0) st.push(['감전', T(R.st.shock), '#5fd8ff']);
  if (R.st.heat > 0) st.push(['과열', Math.round(R.st.heat / C['cbt.heat_max'] * 100) + '%', '#ff6a2a']); if (R.st.off > 0) st.push(['꺼짐', T(R.st.off), '#888']); if (R.st.inf > 0) st.push(['감염', T(R.st.inf), '#6bff6b']);
  if (R.guard > 0) st.push(['막', T(R.guard), '#66d9ff']); if (R.ow > 0) st.push(['덮어쓰기', T(R.ow), '#ffe66b']);   // 직업 스킬이 주는 이로운 상태(SKL-14)
  if ((state.jobData || 0) > 0) st.push(['데이터', state.jobData, '#7dffb2']);
  // 같은 아이콘 줄이면 숫자만 바꾼다 — 매 장면 새로 만들면 마우스를 올려도 설명이 안 붙는다
  const bf = $('#buffs'), bkey = st.map((x) => x[0]).join('|');
  if (bf.dataset.k !== bkey) {
    bf.dataset.k = bkey;
    bf.replaceChildren(...st.map(([n, v, c]) => { const d = el('div', { style: `border-color:${c};color:${c}` }, art(n) ? pic(art(n), '') : null, el('em', {}, n), el('small', {}, String(v))); d.addEventListener('mouseenter', () => showTip({ head: [n, '지금 걸린 상태'], rows: [['d', BUFF_NOTE[n] || '']] }, d)); d.addEventListener('mouseleave', hideTip); return d; }));
  } else st.forEach(([, v], i) => { const s = bf.children[i]?.querySelector('small'); if (s && s.textContent !== String(v)) s.textContent = String(v); });
  // 스킬 칸
  const key = SLOT_KEYS.map((_, i) => (slotSkill(i) ? stageOf(state, ctx, slotSkill(i)) : 0)).join('') + state.equipped.join('|') + Object.values(state.skills).map((s) => s.level).join(',') + '|' + (state.rank || 0) + '|' + state.gear.arm?.family;
  if (force || key !== hudKey) {
    hudKey = key;
    $('#skillBar').replaceChildren(...SLOT_KEYS.map((k, i) => {
      const id = slotSkill(i), locked = i >= slotCount();
      const s = el('div', { class: 'slot' + (id ? '' : ' empty') + (locked ? ' locked' : ''), 'data-i': i, style: id ? skillTint(id) : '' }, id ? skillIc(id) : locked ? pic(art('잠김')) : el('span', { class: 'ic' }, '+'), keyEl(k, 'key'), id && ctx.skills[id]['마나'] ? el('span', { class: 'mp' }, String(ctx.skills[id]['마나'])) : null, el('i', { class: 'cd' }), id && ctx.skills[id]['모양'] !== '덮어쓰기' ? stagePips(stageOf(state, ctx, id)) : null);
      if (!locked && i > 0) s.addEventListener('click', (e) => { e.stopPropagation(); openPicker(i, s); });
      s.addEventListener('mouseenter', () => showTip(id ? skillTip(id) : slotTip(i, locked), s));
      s.addEventListener('mouseleave', hideTip);
      return s;
    }));
  }
  const cur = held[held.length - 1];
  for (const e of $('#skillBar').children) {
    const i = +e.dataset.i, id = slotSkill(i); if (!id) continue;
    const cd = R.cds[id] || 0, full = skillCd(state, ctx, id) / ctx.dt;
    const cdEl = e.querySelector('.cd'); cdEl.style.setProperty('--p', Math.max(0, Math.min(1, cd / full)) * 100 + '%');
    const left = cd * ctx.dt, txt = full * ctx.dt >= 1 && left >= 0.1 ? (left >= 10 ? String(Math.ceil(left)) : left.toFixed(1)) : '';   // 남은 재사용 시간(초). 1초가 안 되는 기본 공격은 숫자가 깜빡이기만 해서 그늘로만 보인다
    if (cdEl.textContent !== txt) cdEl.textContent = txt;
    if (e._cd > 0 && cd <= 0 && full > 0.5 / ctx.dt) { e.classList.remove('ready'); void e.offsetWidth; e.classList.add('ready'); }   // 다시 쓸 수 있게 되는 순간 반짝
    e._cd = cd;
    e.classList.toggle('nomana', (R.mp ?? 99) < (ctx.skills[id]['마나'] || 0));
    e.classList.toggle('active', SLOT_KEYS[i] === cur);
    e.classList.toggle('grew', performance.now() - grewAt < 3200 && (id === grewId || id === '기본 공격'));   // 방금 단계가 오른 칸이 빛난다(SKL-16)
    // 직업 스킬 궁극: 남은 횟수 딱지, 다음 한 번이 궁극이면 칸이 금빛(SKL-14 Ⅳ등급)
    const ul = ultLeft(state, ctx, id); let ub = e.querySelector('.ult');
    if (ul == null) { if (ub) ub.remove(); e.classList.remove('ultnext'); } else { if (!ub) { ub = el('span', { class: 'ult' }); e.append(ub); } const tx = ul === 1 ? '궁' : String(ul); if (ub.textContent !== tx) ub.textContent = tx; e.classList.toggle('ultnext', ul === 1); }
  }
  // 바닥에 떨어진 장비에 마우스를 올리면 그 장비 설명(지금 낀 것과 견주기 포함) — PoE2 처럼 줍기 전에 본다
  view.hoverG = groundItemAt(true)?.id;     // 겨눈 이름표를 밝게
  const gd = boxOpen() ? null : groundItemAt();   // 창이 떠 있으면 뒤의 물건 설명이 창을 덮지 않게
  if (gd) {
    let an = $('#gtipAt'); if (!an) { an = el('div', { id: 'gtipAt', style: 'position:fixed;width:1px;height:1px;pointer-events:none' }); document.body.append(an); }
    const [gx, gy, gok] = view.toScreen(gd.x, gd.y, 0.2), lb = (view.labelRects || []).find((q) => q.id === gd.id);   // 이름표 옆에 — 위로 쌓인 다른 이름표를 덮지 않게. 패드 조준으로 가리켜도 같은 자리
    an.style.left = (lb ? lb.x1 * UI : gok ? gx : mouse.x) + 'px'; an.style.top = (lb ? (lb.t0 + lb.t1) / 2 * UI : gok ? gy - 24 : mouse.y - 24) + 'px';
    if (groundTip !== gd.id) { groundTip = gd.id; const tip = itemTip(gd.item, gd.item.kind === 'chip' ? 'chip' : 'part', false); tip.rows = tip.rows.filter((r) => !(Array.isArray(r) && /끼우기$|강화 비용|\{lock\}|끌어서/.test(r[1]))).concat([['d', dev.pad ? '{pick} 로 줍는다' : '이름표를 누르거나 {pick} 로 줍는다']]); showTip(tip, an); }
  } else if (groundTip) { groundTip = null; hideTip(); }
  // 위 가운데: 보스 > 겨눈 몹
  const boss = mobsOf(state).find((m) => m.boss && !m.sealed);
  const tm = boss || hoverMob();
  const tg = $('#target'), rush = isRush(state);
  tg.classList.toggle('rush', rush); tg.classList.toggle('picking', rush && state.run.phase === 'pick');
  if (rush) {   // 90초 폭주: 위 가운데는 남은 시간(RSH-01)
    const left = rushLeft(state, ctx), run = state.run, gr = grownText();
    tg.hidden = false; tg.classList.add('boss'); tg.querySelector('.tname').className = 'tname'; tg.querySelector('.tname').textContent = run.phase === 'loot' ? '버티기 성공' : `남은 시간 ${Math.ceil(left)}초`;
    tg.querySelector('.tbar i').style.width = left / C['rsh.time_s'] * 100 + '%'; tg.querySelector('.tbar b')?.remove();
    const st = tg.querySelector('.tst'); if (st?.childElementCount) { st.replaceChildren(); st.dataset.k = ''; }
    tg.querySelector('.tsub').textContent = run.phase === 'loot' ? '남은 몹을 모두 봉인했다' : rushEdge(state, ctx) && Math.max(Math.abs(R.x) - RUSH_ROOM.w / 2, Math.abs(R.y) - RUSH_ROOM.h / 2) > -rushEdge(state, ctx) ? '위험한 바닥 — 안쪽으로' : gr ? '커진 스킬: ' + gr : '문 네 곳에서 들어온다';
  } else if (tm) {
    tg.hidden = false; tg.classList.toggle('boss', !!tm.boss);
    const rc = tm.boss ? 'r-boss' : tm.elite ? 'r-2' : 'r-0';
    const seen = state.traitSeen.includes(tm.kind);
    tg.querySelector('.tname').className = 'tname ' + rc;
    tg.querySelector('.tname').textContent = tm.boss && isBoss(state) ? BOSSES[state.run.boss].name : seen ? tm.kind : `? ${tm.boss ? '보스' : tm.elite ? '엘리트' : tm.type}`;
    tg.querySelector('.tbar i').style.width = Math.max(0, tm.hp / tm.max * 100) + '%';
    let ph = tg.querySelector('.tbar b'); if (tm.boss) { if (!ph) { ph = el('b'); tg.querySelector('.tbar').append(ph); } ph.style.left = C[tm.twice && tm.phase > 1 ? 'cbt.boss_last_at' : 'cbt.boss_phase_at'] * 100 + '%'; } else if (ph) ph.remove();
    tg.querySelector('.tsub').textContent = tm.weak ? '약화됨 — 가까이 서서 봉인' : tm.boss && onHot() ? '달아오른 바닥 — 안쪽으로' : seen ? `성질: ${tm.trait} · ${goodFor(tm.trait)}` : '성질: ?';
    // 겨눈 몹에 걸린 상태(PoE2 처럼 체력 막대 아래 작은 딱지로): 남은 초
    const ms = tm.weak ? [] : [[tm.st.wet, '젖음', '#3c7bff'], [tm.st.shock, '감전', '#5fd8ff'], [tm.st.stun, '멈춤', '#c8c8ff'], [tm.st.off, '꺼짐', '#888'], [tm.st.inf, '감염', '#6bff6b'], [tm.mark, '표시', '#e0b800'], [tm.seed?.t, '씨앗', '#9dff5f']].filter(([v]) => v > 0);
    const heat = !tm.weak && tm.st.heat > 0 ? [`과열 ${Math.round(tm.st.heat)}`, '#ff6a2a'] : null;
    const tags = ms.map(([v, n, c]) => [`${n} ${fmt(v * ctx.dt)}`, c]); if (heat) tags.push(heat);
    let ts = tg.querySelector('.tst'); if (!ts) { ts = el('div', { class: 'tst' }); tg.append(ts); }
    const key = tags.map((t) => t[0]).join('|'); if (ts.dataset.k !== key) { ts.dataset.k = key; ts.replaceChildren(...tags.map(([t, c]) => el('span', { style: `border-color:${c};color:${c}` }, t))); }
  } else tg.hidden = true;
  tg.classList.toggle('won', !!rush && state.run.phase === 'loot');
  // 위 오른쪽: 할 일
  const ob = $('#objective');
  if (rush) {
    const r = state.run, left = rushLeft(state, ctx), what = r.phase === 'loot' ? (r.opened ? '도시로 나갈 수 있다' : '버티기 성공 — 상자를 열어라') : r.phase === 'pick' ? '키울 스킬을 골라라' : left <= C['rsh.pick_s'] ? '한꺼번에 쓸어버려라' : '몰려오는 몹을 버텨라';
    fill(ob, el('div', { class: 'h' }, `${PLACE_NAME.rush} · ${r.tier}등급`), el('div', {}, what), el('div', { class: 's' }, `봉인 ${r.seals} · ${fitOf(state, ctx, r.tier, r)}`), leftOver().length ? el('div', { class: 's left' }, `줍지 않은 것 ${leftOver().length}개`) : null, ...pinRows());
  } else if (isBoss(state)) {   // 보스전(BOS): 할 일은 늘 하나다
    const r = state.run, m = bossOf(state), what = r.phase === 'loot' ? (r.opened ? '도시로 나갈 수 있다' : '보스 봉인 — 상자를 열어라') : r.phase === 'go' ? '보스에게 다가가라' : m?.weak ? '곁에 서서 봉인하라' : bossEdge(state, ctx) ? '달아오른 바닥 안쪽에서 버텨라' : '보스를 쓰러뜨려라';
    fill(ob, el('div', { class: 'h' }, `${PLACE_NAME.boss} · ${r.tier}등급`), el('div', {}, what), el('div', { class: 's' }, `${secSay(r.time * ctx.dt)} · ${fitOf(state, ctx, r.tier, r)}`), leftOver().length ? el('div', { class: 's left' }, `줍지 않은 것 ${leftOver().length}개`) : null, ...pinRows());
  } else if (state.mode === 'rift') {
    const r = state.run, gs = r.groups.filter((g) => !g.elite), done = gs.filter((g) => g.cleared).length, el0 = r.groups.find((g) => g.elite), way = Math.max(0, Math.round(planRift(ctx, r.x, r.y).back.at(R.x, R.y)));
    const what = r.phase === 'done' ? '봉인 완료' : r.phase === 'boss' ? '보스를 봉인하라' : !el0.cleared ? '보스 앞 엘리트를 봉인하라' : '보스 자리로 가라';
    fill(ob, el('div', { class: 'h' }, `변형된 거리 · ${r.tier}등급`), el('div', {}, what), r.phase === 'go' ? el('div', {}, `보스까지 ${way} m`) : null, el('div', { class: 's' }, `정리한 무리 ${done} / ${gs.length}`),
      r.groups.some((g) => g.chasing && !g.cleared) ? el('div', { class: 's', style: 'color:#ff8aa2' }, '쫓기는 중') : null, ...pinRows());
  } else if (R.inB >= 0) {   // 도시 건물 안: 상자가 몇 개 남았는지와 무엇이 나오는지(FLD-03). 자리는 직접 찾게 두고 수만 알려 준다
    const use = ctx.city.buildings[R.inB].use, n = boxesOf(ctx, state.seed, R.inB).length, bits = state.surveyed[R.inB] || 0, got = [...Array(n).keys()].filter((i) => bits & (1 << i)).length;
    fill(ob, el('div', { class: 'h' }, `${use} 건물 조사`), el('div', {}, got < n ? `연 상자 ${got} / ${n}` : '다 조사했다'), got < n ? el('div', { class: 's' }, `다 열면 ${USE_ATTR[use]} 조각을 얻는다`) : null, ...pinRows());
  } else {
    const rr = nearGate(state, R.x, R.y), L = gatesOf(state);
    fill(ob, el('div', { class: 'h' }, 'NEON-V 구역 · 안전지대'), view.mark ? el('div', {}, `찍은 곳 ${wayM(view.mark, R)} m`) : rr ? el('div', {}, `${gateName(rr)} ${wayM(rr, R)} m`) : null, el('div', { class: 's' }, `불 켜진 문 ${L.length} · 찾은 문 ${L.filter((r) => r.found).length}`), canQuick() ? el('div', { class: 's quick' }, '바로 입장 ', keyEl('quick')) : null, ...pinRows());
  }
  rageHud(); $('#skillBar').classList.toggle('safe', state.mode === 'field');   // 도시에서는 스킬 칸을 흐리게(쓸 수 없음, FLD-01)
  // 균열 입구에 서면 등급 고르기(RFT-03), 균열 안 입구에서는 나가기(RFT-05)
  const near = gateHere(), out = exitHere(), door = doorHere(), pk = '{pick}', tap = dev.pad ? '' : '누르거나 ';
  if ((!near && $('#center').dataset.kind === 'rift') || (!out && $('#center').dataset.kind === 'exit')) closeCenter();
  const pr = $('#prompt'); const ptx = still ? '하던 판에서 이어진다 · 아무 단추나 누르면 시작' : door ? `${PLACE_NAME[door.kind]} · ${door.tier}등급 · ${fitOf(state, ctx, door.tier, door)} · ${attrSay(door)} — 걸어 들어가거나 ${pk}` : boxHere() ? `보상 상자 · ${tap}${pk} 로 열기` : boxWait() ? `보상 상자에 가까이 가서 ${pk} 로 열기` : rushOut() ? (leftOver().length ? `줍지 않은 것 ${leftOver().length}개 · 두고 나가려면 ${pk} 두 번` : `${pk} 도시로 나가기${canQuick() ? ' · {quick} 한 판 더' : ''}`) : '';
  pr.hidden = !(near || out || ptx) || (!!talk.go && !lootNear()) || (dev.pad && panelOpen()) ||   // 창이 열려 있으면 같은 단추(A)가 창에서 쓰인다
    !$('#center').hidden;
  const say = ptx || (near ? `균열 — ${near.type} · ${tap}${pk} 로 들어가기` : out ? `입구 · ${tap}${pk} 로 나가기` : '');
  if (say && pr.dataset.t !== say) { pr.dataset.t = say; pr.replaceChildren(...rich(say)); }
  $('#view').style.cursor = mapDrag?.on ? 'grabbing' : riftUnderCursor() || doorUnderCursor() || boxUnderCursor() || npcUnderCursor() || exitUnderCursor() || (view.bigMap && view.hoverRift) ? 'var(--cur-hit, pointer)' : 'var(--cur-aim, crosshair)';
  keepOut(performance.now()); edgeMarks(); coachTick(); heldBanner();
  if (view.mark && state.mode === 'field' && Math.hypot(view.mark.x - R.x, view.mark.y - R.y) < 5) { setMark(null); toast('찍은 곳에 도착'); }
  if (openL || openR) renderPanelsLive();
}

// ───────── 가운데 상자(입구·쓰러짐·보상·메뉴·시작) ─────────
// 보스·엘리트 등장 글자(장르 관례: 화면 위쪽에 크게 이름이 떴다 사라짐)
// 키울 스킬 카드를 고르는 동안에는 큰 글자가 카드를 덮지 않게 미뤄 두었다가 고른 뒤에 띄운다
const waitBn = [], picking = () => !$('#center').hidden && ['grow', 'dead', 'clear'].includes($('#center').dataset.kind);   // 이 창들이 떠 있는 동안 큰 글은 기다린다 — 쓰러진 순간 생긴 새 스킬이 창의 제목을 덮었다
const keepBn = (t) => /^(새 스킬|시너지 발견|직업 열림|러너 격|고른 러너)/.test(t) || $('#center').dataset.kind === 'grow';   // 판이 끝난 뒤에도 알릴 것만 남기고, 지나간 것(엘리트 등)은 버린다
function holdBanner() { const b = $('#banner'); if (b.hidden || !banner.last) return; clearTimeout(banner.t); clearTimeout(banner.t2); b.classList.remove('on'); b.hidden = true; if (keepBn(banner.last[0])) waitBn.push(banner.last); }
function heldBanner() { if (waitBn.length && $('#banner').hidden && !picking() && !menu.on) banner(...waitBn.shift()); }
function banner(title, sub, small, kind = '', icon = '') {
  if (picking()) { if (keepBn(title)) waitBn.push([title, sub, small, kind, icon]); return; } banner.last = [title, sub, small, kind, icon]; clearTimeout(banner.t2);
  const b = $('#banner'); b.replaceChildren(icon && art(icon) ? pic(art(icon), 'bi') : '', el('div', { class: 'bt' }, title), sub ? el('div', { class: 'bs' }, ...rich(sub)) : '');
  b.className = (small ? 'small ' : '') + kind; b.hidden = false; void b.offsetWidth; b.classList.add('on'); document.documentElement.style.setProperty('--bnb', Math.ceil(b.offsetTop + b.offsetHeight + 8) + 'px');   // 알림이 큰 글 아래에서 시작하게
 
  clearTimeout(banner.t); banner.t = setTimeout(() => { b.classList.remove('on'); banner.t2 = setTimeout(() => (b.hidden = true), 600); }, small && kind !== 'got' && kind !== 'grew' ? 1600 : 2800);
}
// 글자·표시 크기를 크게 했거나 화면이 낮으면 상자를 줄여 한 화면에 다 담는다(고를 것과 단추가 화면 밖에 있지 않게)
function fitBox(c) {
  c.style.removeProperty('--tx'); c.style.maxHeight = 'none'; const room = innerHeight / UI * (c.dataset.kind === 'grow' ? 0.94 : 0.84), tx = opt.text / 100;
  const tall = () => c.offsetHeight;   // 카드가 날아 들어오는 움직임은 빼고 잰다(scrollHeight 로 재면 필요보다 훨씬 작아진다)
  for (let k = tx, i = 0; i < 12 && tall() > room && k > 0.6; i++) { k = Math.max(0.6, k * Math.min(0.98, (1 + room / tall()) / 2)); c.style.setProperty('--tx', k); }
  c.style.maxHeight = '';
}
// 싸우는 중에 저절로 뜨는 창(카드 고르기·쓰러짐·보상)은 잠깐 누름을 받지 않는다. 싸우던 손이 왼쪽 단추나 1·2(물약)를 연타하고 있어, 전에는 쓰러진 까닭을 보기도 전에 「바로 다시」가 눌렸다.
// 연타가 이어지면 손이 멎을 때까지(0.3초) 기다리되 1.6초는 넘기지 않는다
const GUARD = { grow: 480, dead: 700, clear: 350 }, hold = { at: 0, last: 0 };
function early() {
  const h = GUARD[$('#center').dataset.kind], n = performance.now(); if (!h || $('#center').hidden) return false;
  if (n - hold.at < h || (n - hold.last < 300 && n - hold.at < 1600)) { hold.last = n; return true; } return false;
}
$('#center').addEventListener('click', (e) => { if (e.isTrusted && early()) { e.stopPropagation(); e.preventDefault(); } }, true);
function center(kind, ...kids) { const c = $('#center'); hold.at = performance.now(); hold.last = 0; c.classList.remove('held'); c.replaceChildren(...kids.filter((k) => k != null)); c.className = 'centerbox ' + kind; c.dataset.kind = kind; c.hidden = false; document.body.classList.add('boxed'); if (picking()) holdBanner(); if (GUARD[kind]) { c.style.setProperty('--hold', GUARD[kind] + 'ms'); c.classList.add('held'); } fitBox(c); pad.nav = 9e9; focusOn(focusList().find((e) => e.matches('.primary')) || focusList().find((e) => e.matches('.on')) || focusList()[0]); return c; }   // 기본 단추가 먼저다: 바로 입장에 갈래 단추가 생긴 뒤로 거기서 시작해, 열고 바로 A 를 눌러도 들어가지 않았다
function closeCenter() { const c = $('#center'); c.hidden = true; c.dataset.kind = ''; document.body.classList.remove('boxed'); show.stop(); view.focusBox = false; }
// 90초 폭주: 30초마다 시간이 멈추고 이 안에서만 키울 스킬을 고른다(RSH-03). 1·2·3 키, 누르기, 패드 ←→ 와 A
// 그 단계에서 새로 붙는 것(SKL-16). 이미 끝 단계면 빈 글
const stageSay = (id, st) => {
  if (id !== '기본 공격') return STAGE_DOES[ctx.skills[id]['모양']]?.[st - 2] || '';
  const n = finEvery(ctx, st), F = FIN_DOES[state.gear.arm?.family] || FIN_DOES.사출; return n ? `${n}번째마다 ${F[st > 2 ? 1 : 0]}` : '';
};
const growSaid = (h) => ({ 크게: '더 크게', 세게: '더 세게', 빠르게: '더 빠르게' })[h];
const growNote = (id, how) => {
  const sh = ctx.skills[id]['모양'], more = grown(state, id, how) > 0;
  if (how === '빠르게') return `재사용 시간 ${Math.round((1 - stepOf(ctx, id).cd) * 100)}% 짧게`;
  if (how === '세게') return `피해 ${Math.round(stepOf(ctx, id).dmg * 100)}% 더`;
  if (sh === '관통') return more ? '두 갈래 더' : '세 갈래로 나간다'; if (sh === '장판') return more ? '남는 자리가 넓어진다' : '밟은 자리마다 남는다'; if (sh === '한 명') return more ? '더 크게 터진다' : '맞은 자리에서 터진다';
  const next = { ...state, run: { ...state.run, grown: { ...state.run.grown, [id]: { ...state.run.grown[id], 크게: grown(state, id, '크게') + 1 } } } }; return `도는 범위 ${fmt(castSize(next, ctx, id).r / castSize(state, ctx, id).r)}배`;   // 단계가 올라 넓어지는 몫까지 실제로 셈한다
};
// 고르기 전에 지금 값과 고른 뒤 값을 나란히
const growStep = (id, how) => { if (how === '크게') return null; const n = grown(state, id, how), d = how === '세게', { dmg: u, cd } = stepOf(ctx, id), v = d ? skillDamage(state, ctx, id) : skillCd(state, ctx, id); return el('span', { class: 'step' }, `${d ? '피해' : '재사용'} ${fmt(v)} → `, el('b', {}, fmt(d ? v * (1 + u * (n + 1)) / (1 + u * n) : v * cd) + (d ? '' : '초'))); };
const grownText = () => Object.entries(state.run.grown).map(([id, g]) => `${id} ${Object.entries(g).map(([h, n]) => h + (n > 1 ? ' ×' + n : '')).join('·')}`).join(', ');
// 힘 단계 칸 다섯. next = 고르면 켜질 칸이 깜빡인다
const stagePips = (st, next) => el('span', { class: 'pips' }, Array.from({ length: STAGES }, (_, k) => el('i', { class: k < st ? 'has' : next && k === st ? 'new' : '' })));
// 맞은 까닭(RSH-10): 체력 구슬 위에 「누구에게 얼마」를 두 줄까지. 사용자 2026-12-24 "피가 왜 다는지 잘 모르겠고 안 보여. 내가 맞는 건지도"
// 과부하 게이지(EDG-02): 싸우는 동안 아래 가운데에. 차면 누를 단추가 커지고, 쓰는 동안은 남은 시간이 줄어든다
function rageHud() {
  const box = $('#rage'), run = state.run, on = inRoom(state) && !run.dead && (run.phase === 'fight' || run.phase === 'pick'); if (box.hidden === on) box.hidden = !on; if (!on) return;
  const hot = run.over > 0, full = !hot && run.rage >= 100, v = hot ? run.over * ctx.dt / ctx.C['edg.over_s'] * 100 : run.rage || 0, key = `${Math.round(v)}${hot}${full}${dev.pad}`; if (box.dataset.k === key) return; box.dataset.k = key;
  box.className = hot ? 'hot' : full ? 'full' : ''; box.querySelector('i').style.width = v + '%'; box.querySelector('b').replaceChildren(...(full ? [keyEl('pick'), ' 과부하'] : ['과부하']));
}
const HIT_SAID = { 무리: '무리에게 물림', 추격: '추격이 덮침', '날아온 탄': '날아온 탄에 맞음', 돌진: '돌진에 받힘', '위험한 바닥': '위험한 바닥을 밟음',
  '떼로 달리기': '무리가 떼로 달려듦', 조여들기: '무리가 조여듦', '되돌아 덮치기': '추격이 되돌아 덮침', 할퀴기: '추격이 할큄', '따라 떨구기': '떨어진 것에 맞음', '튕겨 달리기': '튕겨 온 돌진에 받힘', '발 구르기': '돌진의 발 구르기', 내려치기: '엘리트가 내려침', '안팎 치기': '엘리트의 안팎 치기', '십자 치기': '엘리트의 십자 치기' };   // 공격 이름(RSH-11)이 있으면 그것부터
function lost(text, v) {
  const box = $('#lost'), last = box.lastElementChild; if (last?.dataset.t === text && performance.now() - last.at < 2200) { last.v += v; last.at = performance.now(); last.lastChild.textContent = '-' + Math.max(1, Math.round(last.v)); clearTimeout(last.off); last.off = setTimeout(() => last.remove(), 2600); replay(last, 'hop'); }
  else { while (box.childElementCount > 1) box.firstChild.remove(); const e = el('div', {}, el('span', {}, text), el('b', {}, '-' + Math.max(1, Math.round(v)))); e.dataset.t = text; e.v = v; e.at = performance.now(); e.off = setTimeout(() => e.remove(), 2600); box.append(e); }
  replay($('#lifeOrb'), 'hit');
}
// 마무리 한 방의 이름: 단계가 오른 뒤 세 번만 러너 위에 띄운다 — 무엇이 새로 나가는지 이름으로 알게
const FIN_NAME = { 날: '칼바람', 충격: '내려찍기', 사출: '갈래 탄', 장치: '번개 잇기' }; let finN = 0, grewAt = -1e9, grewId = '';
function finSay(f) { if (finN++ < 3) num(f.x, f.y, FIN_NAME[f.fam] || '마무리', '#9ff0ff', false, 'fin'); }
let cardI = 1, taken = false;
// ───────── 가두기에서 이어지는 스킬 나무(SKL-17) ─────────
// 왼쪽 뿌리에서 오른쪽으로 갈래 셋이 뻗고 끝에서 만난다. 스킬 창과 고르는 화면이 같은 그림을 쓴다
const PEN_OF = Object.fromEntries(PEN_TREE.map((q) => [q.id, q]));
function penTree(pick = []) {
  const at = (q) => [q.at[1] * 100 + 50, q.at[0] * 100 + 50], line = PEN_TREE.flatMap((q) => q.from.map((f) => { const [x0, y0] = at(PEN_OF[f]), [x1, y1] = at(q); return `<path class="${penHas(state, q.id) ? 'on' : penHas(state, f) ? 'can' : ''}" d="M${x0} ${y0}C${x0 + 55} ${y0} ${x1 - 55} ${y1} ${x1} ${y1}" vector-effect="non-scaling-stroke"/>`; })).join('');
  const svg = el('div', { class: 'ln' }); svg.innerHTML = `<svg viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true">${line}</svg>`;
  return el('div', { class: 'pentree' }, svg, ...PEN_TREE.map((q) => { const on = penHas(state, q.id), can = !on && (q.from.length ? q.from.every((f) => penHas(state, f)) : true);
    return tipOn(el('div', { class: 'pn' + (on ? ' on' : can ? ' can' : '') + (pick.includes(q.id) ? ' pick' : ''), style: `--c:${artColor(q.id)};grid-row:${q.at[0] + 1};grid-column:${q.at[1] + 1}` }, pic(art(q.id)), el('b', {}, q.id)),
      () => ({ head: [q.id, on ? '익혔다' : can ? '다음에 고를 수 있다' : '아직 멀다'], rows: [['d', q.say[1]], !on && q.from.length ? ['d', `먼저 익힐 것: ${q.from.join(' · ')}`] : null].filter(Boolean) })); }));
}
const penSay = () => { const n = state.pen?.n || 0, need = penNext(state, ctx); return !penHas(state, PEN_ROOT) ? '90초 폭주에서 걸으면 가두기를 익힌다' : need === null ? `모두 익혔다 · 지금까지 ${n}마리 가둠` : n >= need ? '고를 스킬이 있다 — 90초 폭주에서 고른다' : `${need - n}마리 더 가두면 하나 고른다 · 지금까지 ${n}마리`; };
function pickPen(cards) {
  cardI = Math.max(0, cards.findIndex((c) => c.node === '터뜨리기')); taken = false; held.length = 0; closePanels();
  center('grow', el('h2', {}, '가두기에서 이어지는 스킬'),
    el('div', { class: 'fams pen' }, cards.map((c, i) => { const q = PEN_OF[c.node], then = PEN_TREE.filter((w) => w.from.includes(q.id)).map((w) => w.id); return el('button', { class: 'fam' + (i === cardI ? ' on' : ''), style: `--c:${artColor(q.id)};--i:${i}`, on: () => takeCard(i) },
      el('em', { class: 'how' }, q.say[0]), pic(art(q.id)), el('b', {}, q.id), el('span', { class: 'why' }, q.say[1]), then.length ? el('span', { class: 'stg' }, el('i', {}, '다음에 열림'), then.join(' · ')) : null, dev.pad ? '' : keyEl('card' + i)); })),
    penTree(cards.map((c) => c.node)), el('p', { class: 'dim' }, '시간이 멈춰 있다 · 하나를 고른다 · 나가도 남는다'));
  document.querySelectorAll('#center .fam').forEach((e, i) => { SFX.deal(i); e.addEventListener('pointermove', (ev) => { if ((ev.movementX || ev.movementY) && i !== cardI) cardMove(i - cardI); }); });
}
function pickBox() {
  if (state.run.cards[0].node) return pickPen(state.run.cards);
  const cards = state.run.cards, n = Math.round(rushLeft(state, ctx)); cardI = 1; taken = false; held.length = 0; closePanels(); const h0 = stageOf(state, ctx, '기본 공격'), handUp = h0 < STAGES && cards.some((c) => c.id !== '기본 공격') ? h0 + 1 : 0;   // 기본 공격은 카드를 고르는 이때만 오른다(SKL-16)
  center('grow', el('h2', {}, '이 안에서만 키울 스킬'),
    el('div', { class: 'fams' }, cards.map((c, i) => { const st = stageOf(state, ctx, c.id); return el('button', { class: 'fam' + (i === cardI ? ' on' : ''), 'data-how': c.how, style: `--c:${growColor(skillArtName(c.id), c.how)};--i:${i}`, on: () => takeCard(i) },
      el('em', { class: 'how' }, c.how), pic(growArt(skillArtName(c.id), c.how, ctx.skills[c.id]['모양'])), el('b', {}, c.id), c.id === '기본 공격' ? '' : el('span', { class: 'does' }, SKILL_DOES[c.id]?.[1] || ''), el('span', { class: 'why' }, growNote(c.id, c.how)), growStep(c.id, c.how), st < STAGES ? el('span', { class: 'stg' }, el('i', {}, `${st + 1}단계`), stageSay(c.id, st + 1)) : null, st + 1 < STAGES ? el('span', { class: 'stg then' }, el('i', {}, `그다음 ${st + 2}단계`), stageSay(c.id, st + 2)) : null,
      stagePips(st, true), dev.pad ? '' : keyEl('card' + i)); })),
    handUp ? el('p', { class: 'hand' }, el('b', {}, `기본 공격도 ${handUp}단계로`), stageSay('기본 공격', handUp)) : null,
    el('p', { class: 'dim' }, ...rich(`시간이 멈춰 있다 · 남은 ${n}초 · 나가면 원래대로`)));
  document.querySelectorAll('#center .fam').forEach((e, i) => { SFX.deal(i); e.addEventListener('pointermove', (ev) => { if ((ev.movementX || ev.movementY) && i !== cardI) cardMove(i - cardI); }); });
}
function cardMove(d) { const L = [...document.querySelectorAll('#center .fam')]; if (!L.length || taken) return; cardI = (cardI + d + L.length) % L.length; L.forEach((e, i) => e.classList.toggle('on', i === cardI)); focusOn(L[cardI]); SFX.cardMove(); }   // 테두리도 같이 옮긴다(앞 카드에 남아 둘 다 고른 것처럼 보였다)
// 고르면 그 카드가 빛나며 앞으로 나오고 나머지는 떨어진다. 연출이 끝나면 싸움이 이어진다(시간은 멈춰 있다)
function takeCard(i) {
  if (state?.run?.phase !== 'pick' || !state.run.cards[i] || taken) return; taken = true;
  const box = $('#center'), L = [...box.querySelectorAll('.fam')]; L.forEach((e, k) => e.classList.add(k === i ? 'take' : 'drop')); L[i].classList.add('on'); box.classList.add('done'); SFX.pick(); rumble(0.3, 0.8, 160);
  setTimeout(() => { if (state?.run?.phase === 'pick') { closeCenter(); act({ t: 'grow', i }); reHold(); } }, 430);
}
// 줍지 않은 장비가 있으면 F(패드 A)를 이어서 두 번 눌러야 나간다. 줍던 손이 한 번 더 눌러 나머지를 잃지 않게(RSH-05)
let leaveT = 0;
function leaveAsk() {
  const n = leftOver().length; if (!n || performance.now() - leaveT < 2500) { leaveT = 0; return leaveRun(); }
  leaveT = performance.now(); toast(`줍지 않은 것이 ${n}개 있다 — 두고 나가려면 한 번 더`);
}
function leaveRun() { closeCenter(); closePanels(); prevPos = new Map(); act({ t: 'leave' }); }
// 같은 문에서 여러 번 쓰러졌을 때 한 줄(RSH-05). 저절로 쉬워지지는 않는다
function rushHint(by) {
  const p = state.places.find((q) => q.id === state.run.place); if (!p || p.fails < ctx.C['rsh.hint_n']) return null;
  if (chipFit(state, p) < 0) return `${armAttr(state)} 칩은 이 건물의 몹에 덜 듣는다. ${TRAIT_ATTR[p.trait]} 칩을 팔에 꽂거나, 칩을 빼고 온다.`;
  if (fitOf(state, ctx, p.tier, p) === '벅참') return '지금은 벅찬 등급이다. 더 가까운 낮은 등급 문에서 장비와 스킬을 키우고 오면 훨씬 쉽다.';
  const w = by?.src || '';
  if (isBoss(state)) return /내려치기/.test(w) ? '보스 앞에 붉은 원이 차오르면 옆이나 뒤로 돈다.' : /바닥/.test(w) ? '공장이 되면 바깥쪽 바닥이 아프다. 안쪽에서 돌고, 지나갈 때는 구른다.' : /탄/.test(w) ? '둥글게 퍼지는 탄은 기둥 뒤에 서면 막힌다. 멀어질수록 탄 사이가 넓다.' : '붉은 줄이 보이면 줄 옆으로 비킨다. 돌진이 끝난 뒤가 때릴 때다.';
  return /엘리트/.test(w) ? '엘리트가 들어오면 무리보다 먼저 봉인한다.' : /바닥/.test(w) ? '붉은 바닥은 서 있을 때만 아프다. 안쪽에서 돌고, 지나갈 때는 구른다.' : /탄/.test(w) ? '쏘는 몹이 섞이면 기둥 뒤로 돌아 가까이 붙는다.' : '한자리에 서지 말고 방을 크게 돌면 몹이 한 덩어리로 모인다. 모였을 때 범위 스킬을 쓴다.';
}
function riftBox(r) {
  const tiers = []; for (let t = r.tiers[0]; t <= r.tiers[1]; t++) tiers.push(t);
  const traitKnown = r.trait && state.traitSeen.some((k) => k.startsWith(r.trait));
  center('rift', el('h2', {}, `균열 — ${r.type}`),
    el('div', { class: 'facts' }, el('div', { class: r.attr ? 'a-' + r.attr : '' }, r.attr ? pic(attrArt(r.attr), '') : null, el('span', {}, el('small', {}, '속성'), r.attr || '섞임')),
      el('div', {}, el('span', {}, el('small', {}, '몹 성질'), r.trait ? (traitKnown ? r.trait : '?') : '섞임')),
      el('div', {}, el('span', {}, el('small', {}, '크기'), `한 변 ${ctx.C['rft.zone_m']} m`)), el('div', {}, el('span', {}, el('small', {}, '나오는 것'), '장비·크롬·재료'))),
    el('div', { class: 'steps' }, el('span', {}, `졸개 무리 ${ctx.C['rft.groups']}`), el('i'), el('span', {}, '엘리트'), el('i'), el('span', {}, '보스')),
    el('p', {}, '이 거리가 변형된 공간으로 들어간다. 나올 때까지 장비·스킬 칸을 바꿀 수 없고, 입구로 돌아오면 언제든 나갈 수 있다.'),
    el('div', { class: 'row' }, tiers.map((t) => { const lock = t > state.openTier; return el('button', { class: 'tier primary', disabled: lock, 'aria-label': `${t}등급 ${lock ? '잠김' : '들어가기'}`, on: () => { closeCenter(); act({ t: 'enter', rift: r.id, tier: t }); } }, lock ? pic(art('잠김'), '') : el('b', {}, String(t)), el('small', {}, lock ? `${t}등급 잠김` : '등급 들어가기')); })));
}
// 동네 사람이 지금 나에게 할 말(FLD-13). 할 말이 없으면 null 이고, 그때는 바라봐도 혼잣말만 한다.
// 왜: 공방은 강화할 수 있을 때, 쉼터는 닳았을 때, 소식꾼은 알맞은 문이 있을 때만 「…」이 떠야 헛걸음이 없다
const SIDE8 = ['동', '북동', '북', '북서', '서', '남서', '남', '남동'];
const whereTo = (g) => { const R = state.runner, dx = g.x - R.x, dy = g.y - R.y; return `${SIDE8[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]}쪽으로 ${Math.round(Math.hypot(dx, dy))} m`; };
function npcWant(n) {
  const R = state.runner;
  if (n.role === '쉼터') {
    const F = ctx.C['cbt.flask_max'], hurt = Math.floor(R.hp) < Math.round(maxHp(state, ctx)); if (!hurt && (R.flasks || [0, 0]).every((v) => Math.floor(v) >= F)) return null;
    return { key: 'rest', say: hurt ? '많이 닳았네. 앉았다 가.' : '물약이 줄었네. 채우고 가.', label: '쉬기', done: '다 채웠어. 조심히 가.', run: () => act({ t: 'talk', npc: n.id }) };
  }
  if (n.role === '공방') {
    const on = ['arm', 'skin', 'nerve'].filter((k) => state.gear[k] && canUp(state.gear[k])), bag = allItems().filter(canUp); if (!on.length && !bag.length) return null;
    return { key: [...on.map((k) => state.gear[k]), ...bag].map((it) => it.id + ':' + it.up).join(), say: on.length ? `그 ${PART_NAME[on[0]]}, 지금 재료면 한 단계 올릴 수 있어.` : '가방에 지금 재료로 올릴 수 있는 부품이 있어.', label: '강화할 것 고르기',
      run: () => { if (openR !== 'inv') togglePanel('inv'); if (!dev.pad && !armedUpgrade) armUp(); } };
  }
  if (view.mark) return null;
  const g = gatesOf(state).filter((q) => q.kind && fitOf(state, ctx, q.tier, q) === '알맞음').sort((p, q) => far2(p) - far2(q))[0]; if (!g) return null;
  return { key: g.id, say: `네 힘에 맞는 문이 열렸어. ${whereTo(g)}야.`, label: '길 표시', done: '흰 화살표만 따라가.', run: () => setMark({ x: g.x, y: g.y }) };
}
const talk = new Talk($('#talk')), wants = { at: 0, m: {} };
const SEE_M = 40, BESIDE = 3;   // 「…」이 보이는 거리(전에 이름표가 보이던 거리), 바라보지 않고 F 만 눌러도 말하는 거리(m)
const sightTo = (x, y) => { const R = state.runner, d = Math.hypot(x - R.x, y - R.y); for (let q = 0.5; q < d; q += 0.5) if (ctx.city.at(R.x + (x - R.x) * q / d, R.y + (y - R.y) * q / d) >= 2) return false; return true; };   // 건물 너머의 사람과는 말하지 않는다
function talkStep(dt) {
  if (state?.mode !== 'field' || !state.runner || state.runner.inB >= 0 || pausedNow() || panelOpen() || !$('#center').hidden || view.bigMap || photoOn) { view.talking = null; return talk.hide(); }
  const R = state.runner, now = performance.now(), all = npcSpots(ctx).filter((n) => far2(n) <= SEE_M);
  if (now > wants.at) { wants.at = now + 250; wants.m = Object.fromEntries(all.map((n) => [n.id, npcWant(n)])); }   // 부품·문을 다 훑는 셈이라 1초에 네 번만
  const L = all.map((n) => ({ ...n, want: wants.m[n.id] || null, near: far2(n) <= ctx.C['fld.npc_r'] && sightTo(n.x, n.y), dx: n.x - R.x, dy: n.y - R.y, head: view.at(n.x, n.y, 2.3), foot: view.at(n.x, n.y, 0) }));
  const look = view.chase.on ? { mid: view.oW / 2 } : dev.pad ? { dir: pad.stick ? [pad.ax, pad.ay] : [R.fx, R.fy] } : { mouse: mouse.overUi ? [-1e6, -1e6] : [mouse.x / UI, mouse.y / UI] };
  talk.step(dt, L, look, view.oW, (x, y0, y1, w) => view.dodge(x, y0, y1, w, 400)); view.talking = talk.who;
}
const talkPress = () => { const did = talk.press(); if (did) { wants.at = 0; SFX.ui(); } return did; };
const talkBeside = () => { const n = npcSpots(ctx).filter((q) => far2(q) <= BESIDE).sort((p, q) => far2(p) - far2(q))[0]; if (n) talk.open(n.id); return !!n; };
// 바로 입장(CTY-09, 테스트 기간): 걸어가지 않고 등급만 골라 들어간다. 끝난 판·쓰러진 판에서도 열려 도시로 나가지 않고 이어서 한다
const canQuick = () => !!ctx.C['rsh.test_open'] && !!state && !opening && (state.mode === 'field' || (inRoom(state) && (state.run.dead || state.run.opened)));
function goQuick(tier, place, boss) { closeCenter(); closePanels(); view.bigMap = false; act(boss ? { t: 'quick', tier, boss } : { t: 'quick', tier, place }); }
let quickTab = null;   // 바로 입장에서 보고 있는 쪽(rush·boss). 비어 있으면 지금 하던 판을 따른다
// 그 건물 몹의 속성과, 성질을 알면 내 팔 칩이 잘 듣는지(CBT-12). 들어가기 전에 칩을 바꿀지 고르게
const CHIP_MARK = { 1: ['▲', '내 칩이 잘 듣는다', 'up'], '-1': ['▼', '내 칩이 덜 듣는다', 'w'] };
const attrSay = (p) => `${p.attr ? p.attr + ' 몹' : '여러 몹'}${CHIP_MARK[chipFit(state, p)] ? ' · ' + CHIP_MARK[chipFit(state, p)][1] : ''}`;
function quickBox() {
  if ($('#center').dataset.kind === 'quick') return quickShut();
  if (!canQuick()) return toast(ctx.C['rsh.test_open'] ? '한 판이 끝난 뒤에 고를 수 있다' : '불 켜진 문으로 걸어가서 들어간다');
  closePanels(); const now = state.run?.tier || state.quick || 1, tiers = [...new Set(state.places.filter((p) => p.kind === 'rush').map((p) => p.tier))].sort(), tab = quickTab || (isBoss(state) ? 'boss' : 'rush');
  const tabs = el('div', { class: 'qtabs' }, ...['rush', 'boss'].map((k) => el('button', { class: k === tab ? 'on' : '', 'data-tab': k, 'aria-pressed': String(k === tab), on: () => { quickTab = k; closeCenter(); quickBox(); } }, PLACE_NAME[k])));
  if (tab === 'boss') return center('quick', el('h2', {}, '바로 입장'), tabs, el('p', {}, `${dev.pad ? '' : '보스를 누르거나 숫자 키. '}시간 제한은 없고, 나오면 있던 자리다.`), leftOver().length ? el('p', { class: 'left' }, `줍지 않은 것 ${leftOver().length}개는 두고 간다.`) : null,
    el('div', { class: 'quick' }, ...tiers.map((t) => el('div', {}, el('button', { class: t === now ? 'primary' : '', 'data-tier': t, on: () => goQuick(t, null, nextBoss(state)) }, `${t}등급`, el('small', {}, fitOf(state, ctx, t))),
      ...BOSS_IDS.map((b) => { const best = state.bossWins?.[b]?.best?.[t]; return el('button', { class: 'dr boss a-' + BOSSES[b].attr, 'data-boss': b, 'aria-label': `${t}등급 ${BOSSES[b].name}`, on: () => goQuick(t, null, b) }, pic(attrArt(BOSSES[b].attr), ''), el('span', {}, BOSSES[b].name, best ? el('small', {}, ` ${secSay(best)}`) : null)); })))),
    el('p', { class: 'dim' }, `등급을 누르면 이번 차례 보스가 나온다(지금은 ${BOSSES[nextBoss(state)].name}). 이름 옆 시간은 가장 빨리 이긴 기록`), el('div', { class: 'row' }, el('button', { on: quickShut }, '닫기')));
  center('quick', el('h2', {}, '바로 입장'), tabs, el('p', {}, `${dev.pad ? '' : '등급을 누르거나 숫자 키. '}${ctx.C['rsh.time_s']}초 한 판이고, 나오면 있던 자리다.`), leftOver().length ? el('p', { class: 'left' }, `줍지 않은 것 ${leftOver().length}개는 두고 간다.`) : null,
    el('div', { class: 'quick' }, ...tiers.map((t) => el('div', {}, el('button', { class: t === now ? 'primary' : '', 'data-tier': t, on: () => goQuick(t) }, `${t}등급`, el('small', {}, fitOf(state, ctx, t)), state.bests?.[t] ? el('small', {}, `최고 ${state.bests[t]}`) : null),
      ...state.places.filter((p) => p.kind === 'rush' && p.tier === t).map((p) => { const k = CHIP_MARK[chipFit(state, p)]; return el('button', { class: 'dr' + (p.attr ? ' a-' + p.attr : ''), 'data-door': p.id, 'aria-label': `${t}등급 ${attrSay(p)}`, on: () => goQuick(t, p.id) }, p.attr ? pic(attrArt(p.attr), '') : null, el('span', {}, p.attr || '섞임'), k ? el('b', { class: k[2] }, k[0]) : null); })))),
    el('p', { class: 'dim' }, state.places.some((p) => chipFit(state, p)) ? '아래 셋은 그 등급의 건물과 몹의 속성. ▲ 내 팔 칩이 잘 듣는다 · ▼ 덜 듣는다' : '아래 셋은 그 등급의 건물과 몹의 속성. 몹의 성질을 알아내면 내 칩이 잘 듣는지도 나온다'),
    el('div', { class: 'row' }, el('button', { on: quickShut }, '닫기')));
}
function quickShut() { quickTab = null; closeCenter(); if (state.run?.dead) { deathBox(); hold.at = 0; $('#center').classList.remove('held'); } }
function exitBox() {
  center('exit', el('h2', {}, '도시로 나가기'), el('p', {}, '주운 것은 그대로 가져간다. 보스 상자와 정화도는 받지 못하고, 다시 들어오면 처음부터다.'),
    el('div', { class: 'row' }, el('button', { class: 'primary', on: () => { closeCenter(); act({ t: 'leave' }); } }, '나가기'), el('button', { on: () => closeCenter() }, '계속 싸우기')));
}
// 물약을 남긴 채 쓰러졌으면 알려 준다: 처음에는 있는 줄도 모르고 지는 일이 많다
const flaskLeft = () => { const n = Math.floor(state.runner.flasks?.[0] || 0); return n > 0 ? el('p', { class: 'fleft' }, ...rich(`체력 물약이 ${n}모금 남아 있었다. 체력이 낮아지면 {flask0} 로 마신다.`)) : null; };
// 끝난 판에서 장비 챙기러 나가기: 싸우며 주운 더 좋은 부품은 건물 밖에서만 낄 수 있는데, 「바로 다시」만 되풀이하면 가방에 있는 줄도 모르고 약한 채로 또 진다
function gearBtn() { const n = betterSet().length; return n ? el('button', { class: 'gear', on: () => { leaveRun(); if (openR !== 'inv') togglePanel('inv'); toast(canQuick() ? '끼운 뒤 {quick} 로 바로 다시 들어간다' : '끼운 뒤 문으로 다시 들어간다'); } }, `나가서 더 좋은 부품 끼우기 (${n})`) : null; }
// 쓰러진 까닭: 마지막 한 방이 하찮으면(감염으로 줄던 끝에 스친 것) 그것 말고 가장 크게 당한 것을 말한다. 감염이 컸으면 막는 법도 — 「무리 · 피해 1 미만」만 보고는 무엇을 고칠지 몰랐다
function fellBy(by, r) {
  const T = Object.entries(r.took || {}).sort((a, b) => b[1] - a[1]), sum = T.reduce((q, [, v]) => q + v, 0), [id, v] = T[0] || [], light = !by || by.src === '감염' || by.v < maxHp(state, ctx) * 0.08;
  const say = light && id ? `가장 크게 당한 것: ${id} — 맞은 피해 ${fmt(Math.round(sum))} 가운데 ${fmt(Math.round(v))}` : by ? `마지막에 맞은 것: ${by.src}${by.attr ? ' · ' + by.attr + ' 속성' : ''} — 피해 ${by.v || '1 미만'}` : '';
  const has = state.chips.some((c) => c.attr === '바이러스'), tip = id === '감염' && v / sum >= 0.35 ? `${has ? '가방의 바이러스 칩을' : '바이러스 칩을 얻으면'} 피부·골격 부품에 꽂는다. 그러면 감염되지 않는다.` : '';
  return [say ? el('p', { class: 'deathby' }, say) : null, tip ? el('p', { class: 'a-바이러스' }, tip) : null];
}
function deathBox(by = state.lastHit) {   // 「다른 등급」을 열었다 닫거나 새로 열어도 쓰러진 까닭이 남게
  const r = state.run;
  if (inRoom(state)) {
    const hint = rushHint(by), m = bossOf(state);
    center('dead', el('h2', {}, '쓰러졌다'), ...fellBy(by, r), el('p', {}, isBoss(state) ? `${BOSSES[r.boss].name}의 체력이 ${Math.ceil((m ? m.hp / m.max : 0) * 100)}% 남았다. 보상 상자만 없고, 가진 것과 숙련은 그대로다. 다시 하면 보스도 체력을 모두 되찾는다.` : `${Math.floor(ctx.C['rsh.time_s'] - rushLeft(state, ctx))}초를 버티고 ${r.seals}마리를 봉인했다. 보상 상자만 없고, 가진 것과 숙련은 그대로다.`), recap(r), flaskLeft(), hint ? el('p', { class: 'a-전기' }, hint) : null,
      el('div', { class: 'row' }, el('button', { class: 'primary', on: () => { closeCenter(); prevPos = new Map(); act({ t: 'restart' }); } }, '바로 다시'), gearBtn(), canQuick() ? el('button', { on: quickBox }, '다른 등급 ', keyEl('quick', 'kbonly')) : null, el('button', { on: leaveRun }, '도시로 나가기')));
    return;
  }
  center('dead', el('h2', {}, '쓰러졌다'), ...fellBy(by, r), el('p', {}, '가진 것(장비·재료·지식·숙련·재화·행동 수치)은 그대로다. 정리한 무리는 다시 나오지 않는다. 나가면 바닥에 남은 것은 사라진다.'),
    el('div', { class: 'row' },
      r.atBoss ? el('button', { class: 'primary', on: () => { closeCenter(); act({ t: 'retryBoss' }); } }, '보스 앞에서 다시') : null,
      el('button', { class: r.atBoss ? '' : 'primary', on: () => { closeCenter(); act({ t: 'restart' }); } }, '입구에서 다시'), gearBtn(),
      el('button', { on: () => { closeCenter(); act({ t: 'leave' }); } }, '나가기')));
}
// 이번 판 요약(CBT-11): 무엇이 잘 들었고 무엇에 많이 맞았는지 — 다음에 무엇을 키우고 피할지 스스로 알게
function recap(r) {
  const top = (o, n) => { const L = Object.entries(o || {}).sort((a, b) => b[1] - a[1]), sum = L.reduce((q, [, v]) => q + v, 0); return { L: L.slice(0, n), sum }; }, g = top(r.gave, 4), t = top(r.took, 2);
  if (!g.sum) return null;
  return el('div', { class: 'recap' }, el('div', {}, el('small', {}, '깎은 피해'), ...g.L.map(([id, v]) => el('span', { style: ctx.skills[id] ? skillTint(id) : '' }, ctx.skills[id] ? skillIc(id) : null, id, el('b', {}, `${Math.round(v / g.sum * 100)}%`)))),
    el('div', {}, el('small', {}, '맞은 피해'), t.sum ? [el('span', {}, el('b', {}, fmt(Math.round(t.sum)))), ...t.L.map(([id, v]) => el('span', {}, id, el('b', {}, `${Math.round(v / t.sum * 100)}%`)))] : el('span', {}, '하나도 맞지 않았다')));
}
// 보상(RSH-05): 상자가 떨며 빛을 모으고 → 터지고 → 봉인한 수·크롬·재료·장비가 하나씩 크게 나온다.
// 존재 이유: 전에는 창 하나가 툭 뜨고 끝이라 90초를 버틴 보람이 없었다(사용자 2026-12-23 "보상을 받을 때 너무 임팩트가 작은 것 같아"). 아무 단추나 누르면 한 번에 다 나온다
const GRADE_HEX = ['#d8d8e8', '#8f9bff', '#ffe66b'], prizeHex = (rw) => (rw.item?.grade ? GRADE_HEX[rw.item.grade] : '#ffc04a');
let opening = false;
function openBox(rw) {
  opening = view.boxBusy = true; view.openBox(prizeHex(rw)); SFX.charge(); rumble(0.1, 0.5, 750); const run = state.run.rift;
  setTimeout(() => { view.boxBusy = false; SFX.burst(rw.item ? rw.item.grade || 0 : -1); rumble(1, 1, 420); }, 800);
  setTimeout(() => { opening = false; if (inRoom(state) && state.run.opened && state.run.rift === run) clearBox(rw); }, 1500);
}
// 차례로 보이기. at(ms, 할 일)로 줄을 세우고, skip() 은 남은 것을 한꺼번에 끝낸다
const show = {
  on: false, list: [], ids: [],
  start(list) { this.stop(); this.on = true; this.t0 = performance.now(); this.list = list; this.ids = list.map(([ms, fn], i) => setTimeout(() => { this.list[i] = null; fn(false); if (this.list.every((q) => !q)) this.on = false; }, ms)); },
  stop() { this.ids.forEach(clearTimeout); this.ids = []; this.list = []; this.on = false; },
  skip(e) { if (!this.on || performance.now() - this.t0 < 350) return this.on && !e; const L = this.list.filter(Boolean); this.stop(); SFX.token(3); L.forEach(([, fn]) => fn(true)); e?.stopPropagation(); return true; },
};
function countUp(e, to, ms, fast) { const t0 = performance.now(), f = () => { const k = fast ? 1 : Math.min(1, (performance.now() - t0) / ms), v = Math.round(to * (1 - (1 - k) ** 3)); if (e.textContent !== String(v)) { e.textContent = v; if (!fast) SFX.count(k); } if (k < 1 && e.isConnected) requestAnimationFrame(f); }; f(); }
function clearBox(rw) {
  if (!rw) return;
  const rush = inRoom(state), boss = rw.boss, hex = prizeHex(rw), it = rw.item, left = Math.max(1, ctx.C['ger.pity'] - (state.pity?.drop || 0)), wait = (e) => { e.classList.add('wait'); return e; }, L = [];
  const n = el('b', { class: 'big' }, '0'), score = wait(el('div', { class: 'score' }, n, el('span', {}, boss ? '초 만에 봉인' : rush ? '마리 봉인' : '분 만에 봉인'))), best = rush && rw.best ? wait(el('div', { class: 'stamp' }, '신기록')) : null;
  const token = (h, v, name, c) => { const b = el('b', {}, '+0'), e = wait(el('div', { class: 'tok', style: `--c:${c}` }, pic(h, ''), b, el('span', {}, name))); e.go = (fast) => { const q = { set textContent(x) { b.textContent = '+' + x; }, get textContent() { return b.textContent.slice(1); }, get isConnected() { return b.isConnected; } }; countUp(q, v, 380, fast); }; return e; };
  const toks = [token(art('크롬'), rw.credit, '크롬', '#cfc4ff'), token(matArt(rw.attr), rw.mat, `${rw.attr} 재료`, attrHex(rw.attr))];
  const prize = wait(it ? el('div', { class: 'prize', style: `--c:${hex}` }, el('div', { class: 'pzart' }, pic(it.kind === 'chip' ? chipArt(it.attr) : partArt(it), '')), el('div', { class: 'pztxt' }, el('em', {}, `${GRADE[it.grade || 0]} 장비`), itemTipEl(it, true, true)))
    : el('p', { class: 'dim' }, rush ? `이번에는 장비가 없다 — 늦어도 ${left}판 안에 반드시 나온다` : '장비는 나오지 않았다'));
  const news = [boss && rw.first ? `첫 봉인 — ${BOSSES[boss].name} · ${rw.chip.attr} 칩을 얻었다` : null, !rush && rw.opened ? `${rw.opened}등급 균열이 열렸다` : null].filter(Boolean).map((t) => wait(el('div', { class: 'unlock' }, t)));
  const again = rush && canQuick(), prizeAt = () => (it && inRoom(state) ? state.ground.find((d) => d.box && d.item.id === it.id) : null);   // 바닥에 남은 것이 있으면 줍기를 먼저 권한다: Enter 한 번에 잃지 않게
  // 상자에서 나온 장비는 저절로 들어오지 않는다: 받거나 두고 간다(RSH-05). 가방이 차 있으면 정리하러 간다(GER-14)
  // 바닥에 남은 것도 여기서 바로 고른다: 하나씩 누르거나, 모두·나은 것만 넣는다. 걸어가 줍지 않아도 된다
  const shelf = wait(el('div', { class: 'shelf' })), lies = () => leftOver().filter((d) => d !== prizeAt()), good = (d) => d.kind !== 'item' || (gearDelta(state, ctx, d.item) ?? 0) > 0.05;
  const take = (L) => { for (const d of L) { if (d.kind === 'item' && bagFull(state, ctx)) { SFX.no(); toast(`가방이 가득 찼다 ${bagCount(state)} / ${ctx.C['ger.bag_max']}`); break; } act({ t: 'pick', id: d.id }); } hideTip(); redo(); };
  const drawShelf = () => { const L = lies(); shelf.replaceChildren(...(L.length ? [el('small', {}, '바닥에 남은 것 — 누르면 가방에 넣는다'), el('div', {}, ...L.map((d) => { const q = d.item, dl = q ? gearDelta(state, ctx, q) : null; const b = el('button', { class: 'g' + (q?.grade || 0), 'aria-label': q ? `${GRADE[q.grade || 0]} ${itemName(q)}` : '크롬·재료', on: () => take([d]) }, pic(q ? (q.kind === 'chip' ? chipArt(q.attr) : partArt(q)) : d.kind === 'credit' ? art('크롬') : matArt(d.attr), ''), dl > 0.05 ? el('i', { class: 'up' }, '▲') : dl < -0.05 ? el('i', { class: 'dn' }, '▼') : null); return q ? tipOn(b, () => { const t = itemTip(q, q.kind === 'chip' ? 'chip' : 'part', false); t.rows = t.rows.filter((r) => !(Array.isArray(r) && /끼우기$|강화 비용|\{lock\}|끌어서/.test(r[1]))); return t; }) : b; }))] : [])); };
  const rowKids = () => { const all = leftOver(), n = all.length, up = all.filter(good), full = bagFull(state, ctx), go = again ? el('button', { class: n ? '' : 'primary', on: () => goQuick(state.run.tier, null, boss && rw.next) }, n ? '두고 한 판 더' : boss ? `바로 다음 보스: ${BOSSES[rw.next].name}` : '바로 한 판 더') : null;
    if (n) return [full ? el('button', { class: 'primary', on: () => { closeCenter(); if (!openR) togglePanel('inv'); } }, `가방이 가득 찼다 ${bagCount(state)} / ${ctx.C['ger.bag_max']} — 정리하기`) : el('button', { class: 'primary take', on: () => take(leftOver()) }, n > 1 ? `모두 넣기 (${n}) ` : '가방에 넣기 ', keyEl('pick', 'kbonly')),
      !full && up.length && up.length < n ? el('button', { class: 'takeup', on: () => take(leftOver().filter(good)) }, `▲ 나은 것만 넣기 (${up.length})`) : null, go, el('button', { on: leaveRun }, '두고 도시로 나가기')];
    return [go, gearBtn(), again ? el('button', { on: quickBox }, '다른 등급 ', keyEl('quick', 'kbonly')) : null, el('button', { class: again ? '' : 'primary', on: leaveRun }, rush ? '도시로 나가기 ' : '나가기', rush ? keyEl('pick', 'kbonly') : null)]; };
  const row = wait(el('div', { class: 'row' }, ...rowKids().filter(Boolean))); drawShelf();
  if (it && prizeAt()) { prize.classList.add('can'); prize.addEventListener('click', () => { const d = prizeAt(); if (d) take([d]); }); }
  function redo() { drawShelf(); row.replaceChildren(...rowKids().filter(Boolean)); if (it) prize.classList.toggle('got', !prizeAt()); focusOn(focusList().find((e) => e.matches('.primary'))); hold.at = performance.now(); }
  clearBox.take = () => take(leftOver());
  const tail = wait(el('p', { class: 'dim' }, boss ? `보스전 문은 다른 건물로 옮겨 갔다. 다음 보스: ${BOSSES[rw.next].name}` : rw.relit ? '이 건물의 문은 다시 켜졌다. 이 등급은 들어갈 건물이 적다.' : '이 문은 꺼지고 같은 등급의 다른 건물에 불이 켜졌다.'));
  const sum = recap(state.run); if (sum) wait(sum); const grew = rush ? wayGain() : null; if (grew) news.push(wait(grew));
  center('clear', el('i', { class: 'rays', style: `--c:${hex}` }), el('h2', {}, boss ? `${BOSSES[boss].name} 봉인` : rush ? '버티기 성공' : '봉인 완료'), el('div', { class: 'scores' }, score, best), el('div', { class: 'toks' }, ...toks), prize, shelf, ...news, rush ? tail : null, rush ? sum : null, row);
  view.focusBox = true;
  const pop = (e) => { e.classList.remove('wait'); e.classList.add('in'); }; let t = 260;
  L.push([t, (f) => { pop(score); countUp(n, boss ? Math.round(rw.sec) : rush ? rw.seals : Math.round(rw.minutes * 10) / 10, 620, f); }]); t += 700;
  if (best) { L.push([t, (f) => { pop(best); if (!f) { SFX.stamp(); rumble(0.7, 0.2, 120); } }]); t += 380; }
  toks.forEach((e, i) => { L.push([t, (f) => { pop(e); e.go(f); if (!f) { SFX.token(i); rumble(0, 0.4, 70); } }]); t += 330; });
  t += 150; L.push([t, (f) => { pop(prize); if (it) { if (!f) { SFX.prize(it.grade || 0); rumble(0.5 + 0.25 * (it.grade || 0), 0.8, 300); } } }]); t += it ? 800 : 250;
  for (const e of news) { L.push([t, (f) => { pop(e); if (!f) SFX.stamp(); }]); t += 380; }
  L.push([t, () => { pop(tail); if (sum) pop(sum); pop(shelf); pop(row); focusOn(focusList().find((e) => e.matches('.primary'))); hold.at = performance.now(); }]);
  SFX.slam(); show.start(L);
}
// 주운 것: 오른쪽에 한 줄씩 밀려 들어온다. 같은 것을 이어서 주우면 수만 커진다
function gained(f) {
  const box = $('#gains'), key = f.kind === 'item' ? 'i' + f.id : f.kind + (f.attr || ''), old = [...box.children].find((e) => e.dataset.k === key), v = Math.round((f.v || 0) * 10) / 10;
  if (old) { old.sum = Math.round((old.sum + v) * 10) / 10; old.querySelector('b').textContent = '+' + old.sum; old.classList.remove('bump'); void old.offsetWidth; old.classList.add('bump'); clearTimeout(old.tm); old.tm = setTimeout(() => old.remove(), 2800); return; }
  const it = f.kind === 'item' && f.item, e = el('div', { 'data-k': key, style: `--c:${it ? GRADE_HEX[it.grade || 0] : f.kind === 'credit' ? '#cfc4ff' : attrHex(f.attr)}`, class: it ? 'it' : '' }, pic(it ? (it.kind === 'chip' ? chipArt(it.attr) : partArt(it)) : f.kind === 'credit' ? art('크롬') : matArt(f.attr), ''), it ? el('span', {}, el('small', {}, GRADE[it.grade || 0]), itemName(it)) : el('span', {}, f.kind === 'credit' ? '크롬' : `${f.attr} 재료`), it ? null : el('b', {}, '+' + v));
  e.sum = v; while (box.childElementCount > 5) box.firstChild.remove(); box.append(e); e.tm = setTimeout(() => e.remove(), it ? 4200 : 2800);
}

// ───────── 창: 왼쪽(스킬·지식·메뉴), 오른쪽(가방·장비) ─────────
let openL = null, openR = null;
function togglePanel(name) {
  if (!state) return;
  if (name === 'esc') { photo(false); SFX.panel(!menu.on); if (menu.on) return menu.close(); closePanels(); writeSave(state).then((ok) => ok && savedMark()); return menu.show('pause'); }
  if (name === 'inv') { sawBag(); openR = openR ? null : 'inv'; }
  else openL = openL === name ? null : name;
  photo(false); SFX.panel(!!(openL || openR)); renderPanels();
}
let tossing = null;   // 버릴 것을 고르는 중이면 고른 id 모음(GER-14). 고른 뒤 한 번 더 눌러야 버려진다
const canToss = (it) => !it.lock && !inSets(state, it.id);
// 가방에서 골라 보기(GER-14): 종류 하나, 등급·계열·속성·표시는 여럿을 겹친다. 닫으면 모두로 돌아간다 — 물건이 사라진 줄 알지 않게
const bagF0 = () => ({ kind: 'all', grade: new Set(), sub: new Set(), mark: new Set() });
let bagF = bagF0(), brush = null;   // brush: 누른 채 훑어 여러 개를 고르는 중(더하기·빼기)
const sawBag = () => { bagF = bagF0(); tossing = null; brush = null; if (openR && state) for (const x of allItems()) seenItem.add(x.id); };   // 가방을 닫으면 새 물건 표시를 거둔다
// 손에 든 것(끌던 물건, 집은 크롬)부터 내려놓는다. 들고 있던 것이 있었으면 true — 창은 닫지 않는다
function letGo() {
  if (tossing) { tossing = null; SFX.ui(); renderPanels(); return true; }
  if (!drag && !armedUpgrade && !heldChip) return false;
  if (drag) { drag.el.remove(); drag = null; for (const b of document.querySelectorAll('.eq.drop')) b.classList.remove('drop'); } armedUpgrade = false; heldChip = null; SFX.ui(); renderPanels(); return true;
}
const canUp = (it) => { const c = upgradeCost(state, ctx, it); return it.up < ctx.C['ger.max_upgrade'] && state.credit >= c.credit && Object.values(state.materials).reduce((n, v) => n + Math.floor(v), 0) >= c.mat; };
function armUp() {   // 크롬 집기: 강화할 수 있는 것이 하나도 없으면 집지 않고 까닭을 말한다
  if (armedUpgrade) return letGo();
  tossing = null; if (state.mode !== 'field') return toast('강화는 도시에서만 할 수 있다', 'warn');
  if (![...['arm', 'skin', 'nerve'].map((k) => state.gear[k]).filter(Boolean), ...allItems()].some(canUp)) return toast('지금 가진 크롬과 재료로 강화할 수 있는 것이 없다', 'warn');
  armedUpgrade = true; heldChip = null; SFX.ui(); renderPanels();
}
function closePanels() { sawBag(); if (openL || openR) SFX.panel(false); openL = openR = null; rebindPad = null; armedUpgrade = false; heldChip = null; renderPanels(); hideTip(); }
function renderPanels() {
  const L = $('#panelL'), R = $('#panelR');
  L.hidden = !openL; R.hidden = !openR; document.body.classList.toggle('haveL', !!openL); document.body.classList.toggle('haveR', !!openR);   // 안내 카드·주운 물건 알림이 창을 비켜 선다
  if (openL) L.replaceChildren(...{ skills: skillPanel, know: knowPanel, grow: growPanel, job: jobPanel, help: helpPanel }[openL]().filter((e) => e));
  if (openR) {
    mergeTight = false; R.replaceChildren(...invPanel());
    const B = R.querySelectorAll('.merge:not(.many) button'); if (B.length && B[B.length - 1].offsetTop > B[0].offsetTop) { mergeTight = true; R.replaceChildren(...invPanel()); }   // 글꼴은 컴퓨터마다 폭이 다르다: 글로 써서 한 줄에 안 들어가면 그림 단추로 바꾼다
  } else bagSeq = null;
  for (const [e, k] of [[L, openL], [R, openR]]) if (e.dataset.k !== (k || '')) { e.dataset.k = k || ''; e.scrollTop = 0; }   // 새로 연 창은 늘 맨 위부터(앞에 열었던 창에서 굴린 자리가 남지 않게)
  for (const b of document.querySelectorAll('.menus button')) b.classList.toggle('on', b.dataset.panel === openL || (b.dataset.panel === 'inv' && !!openR));
  panelKey = liveKey();
}
let panelKey = '', mergeTight = false;
const liveKey = () => JSON.stringify([state?.jobs, state?.rank, state?.jobVar, state?.grow && GROW.map((k) => Math.floor((state.grow[k] || 0) / ctx.C['skl.grow_unit'][k] * 20)), state?.equipped, state?.gear, state?.chips, Math.floor(state?.credit || 0), state?.materials && Object.values(state.materials).map(Math.floor), state?.skills && Object.values(state.skills).map((s) => [s.level, Math.floor(s.xp)]), state && Object.keys(state.acts).length, state?.knowledge?.length, state && Object.keys(state.research || {}).length, state?.mode]);
function renderPanelsLive() { const k = liveKey(); if (k !== panelKey && !drag) renderPanels(); }
const HEAD_ART = { 스킬: 'skills', 가방: 'inv', '지식 · 도감': 'know', '행동 기록': 'grow', '직업 지도': 'job', 도움말: 'help', 메뉴: 'esc' };
const head = (title, close) => el('div', { class: 'ph' }, el('h2', {}, pic(art(HEAD_ART[title]), ''), title), el('button', { class: 'x', on: () => { sawBag(); close(); } }, '×'));
const bar = (v) => el('div', { class: 'bar' }, (() => { const i = el('i'); i.style.width = Math.max(0, Math.min(1, v)) * 100 + '%'; return i; })());
const busyNote = () => (state.mode === 'rift' ? '건물 안 — 장비·스킬 칸을 바꿀 수 없다' : null);

// 스킬(K): 모든 스킬의 생기는 조건·숙련(SKL-02~04), 칸 배치는 아래 스킬 칸을 눌러 고른다(SKL-09)
function skillPanel() {
  const prog = emergeProgress(state, ctx), out = [head('스킬', () => { openL = null; renderPanels(); })];
  out.push(el('p', {}, ...rich(`장착 ${worn(state).length}/${skillSlots(state, ctx)} — 스킬을 누르면 빈 칸에 들어가고, 다시 누르면 빠진다. ${dev.pad ? '{lock} 를 누르면 넣을 칸을 고른다. ' : '가리킨 채 칸의 키를 누르면 그 칸에 들어간다. '}행동이 쌓이면 스킬이 생긴다.`)));
  { const a = armAttr(state); if (synergyOn(state, a)) out.push(el('p', { class: 'syn' }, el('b', {}, `${a} 시너지 켜짐`), ` — ${SYN_DOES[a]}`)); }
  const bn = busyNote(); if (bn) out.push(el('p', { class: 'warn' }, bn));
  out.splice(1, 0, wayCard());   // 어디로 가고 있는지부터(SKL-18)
  // 가진 스킬은 큰 줄(장착한 것부터), 아직 없는 것은 두 칸짜리 작은 줄 — 잠긴 줄이 화면을 다 차지하지 않게
  const icon = (id) => el('div', { class: 'slot', style: skillTint(id) }, skillIc(id));
  const own = (id, title, sub, v, tag, sm) => tipOn(el('div', { class: 'skrow' + (id === '기본 공격' ? '' : ' can') + (sm ? ' sm' : ''), style: skillTint(id), 'data-skill': id, on: (e) => id !== '기본 공격' && !(e.detail > 1) && skillToggle(id) }, icon(id), el('div', {}, el('div', { class: 't' }, title), el('p', {}, sub), v == null ? null : bar(v)), tag && el('span', { class: 'tag' }, tag)), () => skillTip(id));
  const jobOf = Object.fromEntries(ctx.C.tables.jobs.map((j) => [j['스킬'], j['임시 직업']]));
  out.push(own('기본 공격', '기본 공격', `팔 부품 · ${state.gear.arm.family} · 늘 있음`, null, keyEl('LMB')));
  // 넣은 것은 큰 줄, 나머지는 두 칸짜리 작은 줄(왜: 스킬이 열아홉까지 늘면 큰 줄로는 세 화면이 넘어 바꿔 끼우기 번거로웠다). 숙련이 높은 것부터
  const mx = ctx.C['skl.max_level'], xpOf = (sk) => (sk.level >= mx ? 1 : sk.xp / xpNeed(ctx, sk.level)), left = (sk) => (sk.level >= mx ? '끝까지 익혔다' : `다음 단계까지 ${Math.ceil(xpNeed(ctx, sk.level) - sk.xp)}`);
  for (const id of worn(state)) { const sk = state.skills[id]; if (sk) out.push(own(id, id + (jobOf[id] ? ` · ${jobOf[id]}` : ''), `${SKILL_DOES[id]?.[1] || ''} · 숙련 ${sk.level}단계 · ${left(sk)}`, xpOf(sk), keyEl(SLOT_KEYS[state.equipped.indexOf(id) + 1]))); }
  const rest = [...Object.keys(prog), ...Object.keys(jobOf)].filter((id) => state.skills[id] && !state.equipped.includes(id)).sort((a, b) => state.skills[b].level - state.skills[a].level);
  if (rest.length) out.push(el('h3', {}, '칸에 없는 스킬', el('small', {}, '숙련이 높은 것부터')), el('div', { class: 'skgrid' + (rest.length > 8 ? ' many' : '') }, rest.map((id) => own(id, id, [jobOf[id], `숙련 ${state.skills[id].level}단계`].filter(Boolean).join(' · '), xpOf(state.skills[id]), null, true))));
  out.push(el('h3', {}, '가두기에서 이어지는 스킬', el('small', {}, penSay())), penTree());   // SKL-17: 칸을 차지하지 않고 늘 듣는다
  const mini = (id, sub, v, kind, key) => el('div', { class: 'can' + pinTag(kind, key), style: skillTint(id), on: () => setPin(kind, key) }, icon(id), el('div', {}, el('div', { class: 't' }, id), el('p', {}, sub), v == null ? null : bar(v)));
  const wait = Object.entries(prog).filter(([id]) => !state.skills[id]), jobs = Object.keys(jobOf).filter((id) => !state.skills[id]);
  if (wait.length) out.push(el('h3', {}, '행동하면 생기는 스킬', el('small', {}, '누르면 진행을 화면에 고정')), el('div', { class: 'skmini' }, wait.map(([id, p]) => mini(id, `${p.from} ${Math.floor(p.value)} / ${p.need}`, p.value / p.need, 'skill', id))));
  if (jobs.length) out.push(el('h3', {}, '직업이 열리면 생기는 스킬', el('small', {}, '누르면 그 직업의 조건을 고정')), el('div', { class: 'skmini' }, jobs.map((id) => mini(id, jobOf[id], null, 'job', jobOf[id]))));   // SKL-14
  return out;
}
// 스킬 창에서 바로 넣고 빼기(SKL-09): 누르면 빈 칸에, 가리킨 채 칸 키를 누르면 그 칸에
function skillToggle(id) {
  const on = state.equipped.includes(id); if (!on && worn(state).length >= skillSlots(state, ctx)) { if (padCursorOn()) { placeStart(id); return placing && toast('스킬 칸이 모두 찼다 — 바꿀 칸의 단추를 누른다'); } SFX.no(); return toast('스킬 칸이 모두 찼다 — 넣을 칸의 키를 누르거나, 아래 칸을 눌러 바꾼다'); }
  const L = state.equipped.map((x) => (x === id ? null : x)), hole = state.equipped.indexOf(null); if (!on) { if (hole >= 0) L[hole] = id; else L.push(id); }   // 뺀 칸은 비워 두고, 넣을 때는 앞의 빈 칸부터
  act({ t: 'equip', slots: L }); SFX.ui(); renderPanels(); follow(id);
}
function follow(id) {
  const row = padCursorOn() && [...document.querySelectorAll('#panelL .skrow')].find((e) => e.dataset.skill === id); if (row) { row.scrollIntoView({ block: 'nearest' }); [pcur.x, pcur.y] = mid(row); }   // 줄이 옮겨 가면 커서도 따라간다: 그대로 두면 다음 누름이 옆 스킬에 간다
}
function skillPut(i, id) {   // i = 칸 번호(1부터). 이미 다른 칸에 있으면 자리를 맞바꾼다
  const to = i - 1, list = [...state.equipped], from = list.indexOf(id); if (from === to) return; if (to >= skillSlots(state, ctx)) { SFX.no(); return toast('아직 잠긴 칸이다 — 러너 격이 오르면 열린다'); }
  while (list.length <= to) list.push(null);
  if (from >= 0) list[from] = list[to]; list[to] = id;
  act({ t: 'equip', slots: list }); SFX.ui(); renderPanels(); follow(id);
}
// 지금 힘 단계와 다음 단계에 붙는 것
const stageRows = (id) => { const st = stageOf(state, ctx, id); if (ctx.skills[id]['모양'] === '덮어쓰기') return []; return [['v', `힘 ${st}단계${st > 1 ? ' — ' + stageSay(id, st) : ''}`], st < STAGES ? ['d', `${st + 1}단계: ${stageSay(id, st + 1)}`] : null]; };
function skillTip(id) {
  const sk = ctx.skills[id], lv = state.skills[id]?.level ?? 0;
  const shape = { 한명: '조준 쪽으로 쏨 · 처음 닿은 하나', 관통: '조준 쪽으로 뚫고 나감', 둘레: '둘레를 휩씀', 밀침: '둘레를 밀어냄', 장판: '지금 자리에 장판', 덮어쓰기: '잠깐 모든 재사용 시간이 0' }[sk['모양'].replace(' ', '')];
  return { head: [id, id === '기본 공격' ? '팔 부품 공격' : `숙련 ${lv}단계`], cls: 'r-1', rows: [
    id === '기본 공격' ? null : ['v', SKILL_DOES[id]?.[1] || ''], ...stageRows(id), ['v', `피해 ${fmt(skillDamage(state, ctx, id))}${armAttr(state) ? ' · ' + armAttr(state) : ''}`], ['v', `재사용 ${fmt(skillCd(state, ctx, id))}초 · 마나 ${sk['마나'] || 0}`],
    lv && lv < ctx.C['skl.max_level'] && id !== '기본 공격' ? ['d', `다음 단계 피해 ${fmt(skillDamage({ ...state, skills: { ...state.skills, [id]: { ...state.skills[id], level: lv + 1 } } }, ctx, id))}`] : null,
    wantAttr(state, ctx, id) ? ['up', `${wantAttr(state, ctx, id)} 지식을 하나 얻으면 더 세진다 — ${usesOf(wantAttr(state, ctx, id))} 건물`] : state.skills[id]?.embodied ? ['up', '깊이 이해했다 — 지식의 힘을 더 크게 받는다'] : null,   // SKL-05·06
    sk['사거리 m'] ? ['v', `사거리 ${fmt(castSize(state, ctx, id).l)} m`] : null, sk['반경 m'] ? ['v', `반경 ${fmt(castSize(state, ctx, id).r)} m`] : null, sk['부가'] === '표시' ? ['v', `몹 성질을 알아내고 ${ctx.C['skl.job_mark']['시간']}초 동안 그 몹이 피해 +${Math.round(ctx.C['skl.job_mark']['피해'] * 100)}%`] : sk['부가'] === '단비' ? ['v', `맞은 몹 젖음, 몹 하나마다 체력 +${Math.round(ctx.C['skl.job_rain'] * 100)}%`] : sk['부가'] === '곪음' ? ['v', `맞은 몹 감염, 이미 감염된 몹은 피해 +${Math.round(ctx.C['skl.job_fester'] * 100)}%`] : sk['부가'] === '씨앗' ? ['v', `맞은 몹이 ${ctx.C['skl.job_seed']['뒤']}초 뒤 한 번 더 터짐(피해 ×${ctx.C['skl.job_seed']['피해']})`] : sk['부가'] === '따라붙음' ? ['v', '장판이 러너를 따라다님'] : sk['부가'] === '먼 곳' ? ['v', `멀리 있는 몹일수록 더 아픔(줄 끝에서 +${Math.round(ctx.C['skl.job_far'] * 100)}%)`] : sk['부가'] === '막' ? ['v', `쓰면 ${ctx.C['skl.job_guard']['시간']}초 동안 받는 피해 ×${ctx.C['skl.job_guard']['받는 피해']}`] : sk['부가'] === '이음' ? ['v', `한 줄에 이어 맞은 몹마다 피해 +${Math.round(ctx.C['skl.job_link'] * 100)}%`] : sk['부가'] && sk['부가'] !== '-' ? ['v', `맞은 몹: ${sk['부가']}`] : null, id === '데이터' ? ['v', `쌓인 조각 ${state.jobData || 0}/${ctx.C['skl.job_data']['최대']} — 쓰면 피해 ×${Math.round((1 + (state.jobData || 0) * ctx.C['skl.job_data']['쌓임당']) * 100) / 100}`] : null, 'sep', ['d', shape]] };
}
function openPicker(i, anchor) {
  if (!state) return;
  if (busyNote()) { SFX.no(); return toast(busyNote()); }
  const pk = $('#picker'), cur = slotSkill(i), owned = [...worn(state), ...Object.keys(state.skills).filter((id) => !state.equipped.includes(id))];   // 넣어 둔 것부터 칸 차례대로
  // 다른 칸에 있는 스킬을 고르면 자리를 맞바꾼다(스킬 창에서 키로 넣을 때와 같게). 전에는 원래 있던 스킬이 빠졌다
  const pickOne = (id) => { hidePicker(); hideTip(); if (id) return skillPut(i, id); act({ t: 'equip', slots: state.equipped.map((x) => (x === cur ? null : x)) }); SFX.ui(); renderPanels(); };
  pk.replaceChildren(...[el('div', { class: 'pkh' }, keyEl(SLOT_KEYS[i]), ' 칸에 넣을 스킬'), ...owned.map((id) => { const at = state.equipped.indexOf(id), s = el('div', { class: 'slot' + (id === cur ? ' now' : ''), style: skillTint(id), on: () => pickOne(id) }, skillIc(id), at >= 0 ? keyEl(SLOT_KEYS[at + 1], 'key') : null); s.addEventListener('mouseenter', () => showTip(skillTip(id), s)); s.addEventListener('mouseleave', hideTip); return s; }),
    owned.length ? (cur ? el('button', { class: 'none', on: () => pickOne(null) }, '비우기') : null) : el('div', { class: 'none', style: 'grid-column:1/-1;width:220px;color:var(--dim)' }, '아직 생긴 스킬이 없다. 싸우고 걷고 피하다 보면 생긴다.')].filter(Boolean));
  const r = anchor.getBoundingClientRect();
  pk.hidden = false; pk.style.left = Math.max(8, r.left / UI - 80) + 'px'; pk.style.top = (r.top - pk.getBoundingClientRect().height - 8) / UI + 'px';
}
function hidePicker() { $('#picker').hidden = true; }

// 가방·장비(I): 개조 부위 셋 + 칸 나뉜 가방 + 재화. 부품은 누르거나 끌어서 끼우고, 칩은 눌러 집어 부품에 꽂고 꽂은 것을 누르면 뺀다(GER-01, GER-13), 크롬을 오른쪽 단추로 집고 물건을 누르면 강화(GER-08)
// 칸 크기는 창에 맞춘다: 몸 그림(7칸 높이)·가방 12×5·재화가 옆 창 안에 한 번에 들어오게(28~42 px)
let CELL = 38;
// 표시 크기: 자동이면 높이 1000 px 를 1배로 보고 큰 화면일수록 키운다. 고른 값도 화면 밖으로 넘치지 않을 만큼만 쓴다
let UI = 1;
const room = () => Math.max(0, innerWidth / UI - Math.max(1240, innerHeight / UI * 0.8 + 620));   // 안쪽으로 모을 때 옮길 수 있는 폭. 창 둘이 나란히 서고, 큰 지도 옆에 작은 지도와 목표 글이 들어갈 너비는 늘 남긴다
function fitUi() {
  const auto = Math.max(1, Math.min(2, innerHeight / 1000, innerWidth / 1700)), k = opt.ui ? Math.min(opt.ui / 100, Math.max(1, Math.min(innerWidth / 1000, innerHeight / 620))) : auto, root = document.documentElement;
  UI = Math.round(k * 100) / 100; root.style.setProperty('--ui', UI); root.classList.toggle('compact', innerWidth / UI <= 1240); root.classList.toggle('short', innerHeight / UI < 900); root.classList.toggle('low', innerHeight / UI < 760); root.classList.toggle('narrow', innerWidth / UI <= 1040);
  const edge = Math.round(room() / 2 * opt.edge / 100); root.style.setProperty('--edge', edge + 'px'); root.classList.toggle('inset', edge > 0);   // 양옆에 남길 폭
  if (view && view.ui !== UI) { view.ui = UI; view.resize(); }
  paintCursor(); hideTip(); if (state) { hidePicker(); renderPanels(); }
}
addEventListener('resize', fitUi);
const fitCell = () => { const dock = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dockh')) || 208, mg = mergeSets().length ? 40 : 0; CELL = Math.max(26, Math.min(42, Math.floor((Math.min(570, innerWidth / UI * 0.42) - 48) / 12), Math.floor((innerHeight / UI - dock - 236 - mg) / 12)));
  const need = state.gear.bag.reduce((n, p) => n + SIZE[p.slot][0] * SIZE[p.slot][1], state.chips.length); if (need > 60) CELL = Math.max(26, Math.min(CELL, need > 110 ? 28 : 32)); };   // 다섯 줄을 넘으면 칸을 조금 줄여 굴리지 않고 더 많이 본다
const SIZE = { arm: [2, 3], skin: [2, 3], nerve: [2, 2], chip: [1, 1] };
const PAPER = { arm: [1, 2.2, 2, 3], nerve: [9, 0.6, 2, 2], skin: [9, 3.5, 2, 3] };   // 장비 칸 자리·크기(칸)
// 러너 몸 그림: 부위마다 선이 그 칸으로 이어진다(어느 칸이 몸의 어디인지). 12×7 칸을 100 배 한 자리
const BODY = `<svg viewBox="0 0 1200 700" aria-hidden="true"><g fill="#1b1244" stroke="#7a66cc" stroke-width="5" stroke-linejoin="round" transform="translate(48 4) scale(.92)"><path d="M600 24Q662 24 662 96 658 160 600 172 542 160 538 96 538 24 600 24Z"/><path d="M566 176H634L640 206 742 236 764 300 726 330 712 300 704 420 716 470H484L496 420 488 300 474 330 436 300 458 236 560 206Z"/><path d="M434 312 474 342 452 440 432 520 396 512 408 430ZM766 312 726 342 748 440 768 520 804 512 792 430Z"/><path d="M486 482H594L588 690H516ZM714 482H606L612 690H684Z"/></g><g fill="none" stroke="#19f0ff" stroke-width="4" opacity=".8"><path d="M325 385H410L442 400"/><path d="M880 165H760L638 90"/><path d="M880 500H830L684 326"/></g><g fill="#19f0ff"><circle cx="442" cy="400" r="11"/><circle cx="638" cy="90" r="11"/><circle cx="684" cy="326" r="11"/></g></svg>`;
const coins = (v) => (v >= 1e5 ? Math.floor(v / 1e4) + '만' : whole(v));   // 재화 칸에 들어가는 길이로
// 한 번에 모두 합성: 열여덟 번이면 알림도 열여덟 줄이라 마지막 넷만 남았다. 무엇이 몇 개 나왔는지 한 줄로 말하고, 나온 것을 모두 빛낸다(하나하나는 지난 알림에 남긴다)
let mergeRun = null;
function mergeAll(merges, N) {
  mergeRun = []; for (const g of merges) { const L = [...g].sort((a, b) => b.up - a.up); for (let i = 0; i + N <= L.length; i += N) act({ t: 'merge', ids: L.slice(i, i + N).map((x) => x.id) }); }
  const M = mergeRun; mergeRun = null; if (!M.length) return renderPanels();
  const n = {}; for (const x of M) n[x.grade] = (n[x.grade] || 0) + 1; const top = Math.max(...Object.keys(n).map(Number));
  SFX.merge(); lit(...M.map((x) => x.id)); toast(`합성 ${M.length}번 — ${Object.entries(n).sort((a, b) => b[0] - a[0]).map(([g, c]) => `${GRADE[g]} ${c}개`).join(' · ')}`, 'r-' + top); renderPanels();
}
function invPanel() {
  fitCell();
  const out = [head('가방', () => { openR = null; armedUpgrade = false; heldChip = null; renderPanels(); })];
  out[0].querySelector('h2').append(el('span', { class: 'count' + (bagFull(state, ctx) ? ' full' : '') }, `${bagCount(state)} / ${ctx.C['ger.bag_max']}`));
  const hc = heldChip && state.mode === 'field' && !['arm', 'skin', 'nerve'].some((k) => state.gear[k]?.chips.includes(heldChip)) ? state.chips.find((c) => c.id === heldChip) : null; if (!hc) heldChip = null;
  const bn = busyNote(); if (bn) out.push(el('p', { class: 'warn', style: 'text-align:center' }, bn));
  // 장비 칸
  const paper = el('div', { class: 'paper', style: `width:${12 * CELL}px;height:${7 * CELL}px` }); paper.innerHTML = BODY;
  for (const [slot, [x, y, w, h]] of Object.entries(PAPER)) {
    const p = state.gear[slot], box = el('div', { class: 'eq' + (hc && p ? ' take' : ''), 'data-slot': slot, style: `left:${x * CELL}px;top:${y * CELL}px;width:${w * CELL + 6}px;height:${h * CELL + 6}px` }, el('span', { class: 'lbl' }, hc && p ? `${PART_NAME[slot]} — ${CHIP_DOES[slot]}` : PART_NAME[slot]));
    if (p) box.append(itemEl(p, 'part', true, { left: 3, top: 3, w: w * CELL, h: h * CELL }), ...(p.chips || []).map((id) => state.chips.find((c) => c.id === id)).filter(Boolean).map((c, i) => { const q = Math.max(24, Math.round(CELL * 0.8)), e = itemEl(c, 'chip', true, { left: w * CELL - q + 12, top: h * CELL - q + 12 - i * q, w: q, h: q }); e.classList.add('sock'); return e; }));   // 꽂은 칩은 그림으로 보이고, 누르면 빠진다
    else box.append(...pic(partArt({ slot, family: '날' })).childNodes);   // 빈 칸: 무엇이 들어가는지 흐린 그림
    paper.append(box);
  }
  const wide = opt.bagWide && !hc; if (!wide) out.push(paper);
  // 차림 세트(GER-15): 부품·칩·스킬 칸을 한 벌로 담아 두고 한 번에 갈아입는다. 빈 세트를 누르면 지금 차림이 담긴다
  const at = setNow(), sets = el('div', { class: 'sets' }, el('b', {}, '세트'));
  for (const i of [0, 1, 2]) {
    const q = state.sets?.[i], b = el('button', { class: (q ? '' : 'none') + (i === at ? ' on' : ''), on: () => { hideTip(); if (!q || armedSet) { armedSet = false; act({ t: 'setSave', i }); toast(`지금 차림을 세트 ${i + 1} 에 담았다`); } else if (i !== at) { act({ t: 'setUse', i }); if (state.mode !== 'rift') { SFX.panel(true); toast(`세트 ${i + 1} 로 갈아입었다`); } } renderPanels(); } }, String(i + 1));
    sets.append(tipOn(b, () => setTip(q, i)));
  }
  sets.append(el('button', { class: 'put' + (armedSet ? ' on' : ''), on: () => { armedSet = !armedSet; renderPanels(); } }, armedSet ? '담을 번호를 누른다' : '지금 차림 담기')); if (!wide) out.push(sets);
  // 가방 칸: 가로는 창 너비에 들어가는 만큼(적어도 12칸), 처음 5줄. 화면이 낮아 칸이 작아지면 옆으로 더 놓아 한눈에 많이 보인다. 물건이 많으면 줄이 늘어난다 — 칸 밖에 숨는 물건이 없게
  const COLS = Math.max(12, Math.floor((Math.min(570, innerWidth / UI * 0.42) - 56) / CELL)), ROWS = 400, grid = el('div', { class: 'grid' }); let rows = 5;
  const used = new Set(), place = (w, h) => { for (let y = 0; y + h <= ROWS; y++) for (let x = 0; x + w <= COLS; x++) { let ok = true; for (let i = 0; i < w && ok; i++) for (let j = 0; j < h && ok; j++) if (used.has((y + j) * COLS + x + i)) ok = false; if (ok) { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) used.add((y + j) * COLS + x + i); rows = Math.max(rows, y + h); return [x, y]; } } return null; };
  const plugged = new Set(['arm', 'skin', 'nerve'].flatMap((k) => state.gear[k]?.chips || []));
  // 줄 세우기: 들어온 차례 · 등급 높은 것부터 · 종류끼리. 고른 것은 이 브라우저가 기억한다
  const idNo = (x) => +String(x.id).replace(/\D/g, '') || 0; const KIND = { arm: 0, skin: 1, nerve: 2 }, by = { late: (a, b) => idNo(b) - idNo(a), power: (a, b) => (KIND[a.slot] ?? 9) - (KIND[b.slot] ?? 9) || (partValue(b)?.[1] || 0) - (partValue(a)?.[1] || 0) || (b.grade || 0) - (a.grade || 0) || (b.up || 0) - (a.up || 0), grade: (a, b) => (b.grade || 0) - (a.grade || 0) || (b.up || 0) - (a.up || 0), kind: (a, b) => (KIND[a.slot] ?? ATTRS.indexOf(a.attr)) - (KIND[b.slot] ?? ATTRS.indexOf(b.attr)) || (b.grade || 0) - (a.grade || 0) || (b.up || 0) - (a.up || 0) }[opt.bagSort];
  const better = betterSet(), kindOf = (x) => x.slot || 'chip', subOf = (x) => x.family || x.attr || null, isUp = (x) => (gearDelta(state, ctx, x) ?? 0) > 0.05;
  const MARK = { fresh: ['새것', (x) => !seenItem.has(x.id)], up: ['▲ 나은 것', isUp], lock: ['잠근 것', (x) => !!x.lock] };
  const all = [...state.gear.bag, ...state.chips.filter((c) => !plugged.has(c.id))], pass = (x, skip) => (bagF.kind === 'all' || kindOf(x) === bagF.kind) && (skip === 'grade' || !bagF.grade.size || bagF.grade.has(x.grade || 0)) && (skip === 'sub' || !bagF.sub.size || bagF.sub.has(subOf(x))) && (skip === 'mark' || [...bagF.mark].every((m) => MARK[m][1](x)));
  const bagL = (by ? keepSeq([...state.gear.bag].sort(by)) : state.gear.bag).filter((p) => pass(p)), chipL = (by ? [...state.chips].sort(by) : state.chips).filter((c) => !plugged.has(c.id) && pass(c));
  const SORT = [['new', '들어온 차례'], ['grade', '등급 높은 것부터'], ['power', '성능 높은 것부터'], ['kind', '종류끼리'], ['late', '새로 얻은 것부터']], si = SORT.findIndex((q) => q[0] === opt.bagSort), seen = [...bagL, ...chipL];
  out.push(el('div', { class: 'bagbar' }, el('button', { on: () => { bagSeq = null; setOpt('bagSort', SORT[(si + 1) % SORT.length][0]); SFX.ui(); renderPanels(); } }, '줄 세우기: ' + (SORT[si] || SORT[0])[1]),
    el('button', { class: 'wide' + (opt.bagWide ? ' on' : ''), on: () => { setOpt('bagWide', !opt.bagWide); SFX.ui(); renderPanels(); } }, '넓게 보기'),
    el('button', { class: 'wear' + (better.length ? ' hot' : ''), disabled: !better.length || !!bn, on: () => { for (const p of better) act({ t: 'fit', item: p.id }); renderPanels(); } }, better.length ? `더 좋은 부품 끼우기 (${better.length})` : '가장 좋은 것을 끼고 있다'),
    el('button', { class: 'toss' + (tossing ? ' on' : ''), on: () => { armedUpgrade = false; heldChip = null; tossing = tossing ? null : new Set(); SFX.ui(); renderPanels(); } }, '여러 개 고르기'),
    state.tossed ? el('button', { class: 'back', on: () => { act({ t: 'untoss' }); renderPanels(); } }, `버린 것 되찾기 (${state.tossed.bag.length + state.tossed.chips.length})`) : null));
  // 거르기: 숫자는 다른 거르기까지 지난 뒤 몇 개가 보일지다. 없는 것은 흐리게 둔다(자리가 움직이지 않게)
  const chip = (cls, on, name, n, run) => el('button', { class: cls + (on ? ' on' : ''), disabled: !n && !on, 'aria-pressed': String(on), on: () => { run(); SFX.ui(); hideTip(); renderPanels(); } }, name, el('em', {}, String(n)));
  const flip = (set, v) => () => { if (!set.delete(v)) set.add(v); }, count = (skip, f) => all.filter((x) => pass(x, skip) && f(x)).length;
  const fil = el('div', { class: 'bagfil' }, el('div', {}, ...[['all', '모두'], ['arm', '팔'], ['skin', '피부·골격'], ['nerve', '신경'], ['chip', '칩']].map(([k, n]) => chip('only', bagF.kind === k, n, all.filter((x) => (k === 'all' || kindOf(x) === k) && (!bagF.grade.size || bagF.grade.has(x.grade || 0)) && [...bagF.mark].every((m) => MARK[m][1](x))).length, () => { bagF.kind = k; bagF.sub.clear(); }))),
    el('div', {}, ...GRADE.map((n, g) => chip('gr r-' + g, bagF.grade.has(g), n, count('grade', (x) => (x.grade || 0) === g), flip(bagF.grade, g))), el('s'), ...Object.entries(MARK).map(([m, [n, f]]) => chip('mk', bagF.mark.has(m), n, count('mark', f), flip(bagF.mark, m)))));
  const subs = bagF.kind === 'arm' ? FAMILIES : bagF.kind === 'chip' ? ATTRS : null; if (subs) fil.append(el('div', {}, ...subs.map((v) => chip('sb', bagF.sub.has(v), v, count('sub', (x) => subOf(x) === v), flip(bagF.sub, v)))));
  out.push(fil);
  for (const p of bagL) { const [w, h] = SIZE[p.slot], at = place(w, h); if (at) grid.append(itemEl(p, 'part', false, { left: at[0] * CELL, top: at[1] * CELL, w: w * CELL, h: h * CELL })); }
  for (const c of chipL) { if (plugged.has(c.id)) continue; const at = place(1, 1); if (at) grid.append(itemEl(c, 'chip', false, { left: at[0] * CELL, top: at[1] * CELL, w: CELL, h: CELL })); }
  if (all.length && !seen.length) grid.append(el('button', { class: 'none', on: () => { bagF = bagF0(); SFX.ui(); renderPanels(); } }, '맞는 것이 없다 — 모두 보기'));
  grid.style.cssText = `width:${COLS * CELL}px;height:${rows * CELL}px;background-size:${CELL}px ${CELL}px`; out.push(grid);
  // 합성(GER-09): 같은 칸·같은 등급 ger.merge_n 개가 모이면 단추가 생긴다. 강화가 높은 것부터 골라 강화를 이어받게
  const N = ctx.C['ger.merge_n'], merges = mergeSets();
  const foot = el('div', { class: 'foot' });   // 합성 단추와 재화는 한 덩어리로 창 아래에 붙는다(물건이 많아 굴려도 늘 보임)
  if (tossing) {
    for (const id of tossing) if (!all.some((x) => x.id === id)) tossing.delete(id);
    const pickd = all.filter((x) => tossing.has(x.id)), gone = pickd.filter(canToss), worse = seen.filter((p) => canToss(p) && gearDelta(state, ctx, p) < -0.05), every = seen.length && seen.every((x) => tossing.has(x.id));
    const B = (cls, name, n, run) => el('button', { class: cls, disabled: !n, on: () => { run(); renderPanels(); } }, name), add = (L) => () => { for (const x of L) tossing.add(x.id); SFX.ui(); }, lockTo = (on) => () => { act({ t: 'lockAll', ids: [...tossing], on }); SFX.ui(); toast(`${pickd.length}개를 ${on ? '잠갔다' : '풀었다'}`); tossing.clear(); };
    foot.append(el('div', { class: 'armhint tossing' }, el('p', {}, pickd.length ? `${pickd.length}개를 골랐다${gone.length < pickd.length ? ` · 잠갔거나 세트에 담은 ${pickd.length - gone.length}개는 버려지지 않는다` : ''}` : '누르거나, 누른 채 훑어서 고른다. 위의 거르기와 함께 쓰면 보이는 것만 고른다.'),
      el('div', { class: 'row' }, B('every', every ? '모두 빼기' : `보이는 것 모두 (${seen.length})`, seen.length, every ? () => { for (const x of seen) tossing.delete(x.id); SFX.ui(); } : add(seen)), worse.length ? B('worse', `▼ 못한 것 모두 (${worse.length})`, 1, add(worse)) : null),
      el('div', { class: 'row' }, B('do', `${gone.length}개 버리기`, gone.length, () => { const ids = gone.map((x) => x.id); tossing = null; act({ t: 'toss', ids }); }), B('lk1', '잠그기', pickd.length, lockTo(true)), B('lk0', '풀기', pickd.length, lockTo(false)), el('button', { on: letGo }, '그만두기'))));
  } else if (armedUpgrade) foot.append(el('p', { class: 'armhint' }, ...rich('강화할 부품·칩을 누른다. 흐린 것은 지금 강화할 수 없다 · {back} 내려놓기')));
  else if (hc) foot.append(el('p', { class: 'armhint' }, ...rich(`「${hc.attr} 칩」을 꽂을 부품을 누른다 · {back} 내려놓기`)));
  else if (merges.length) {
    const many = mergeTight || merges.length > 4, box = el('div', { class: 'merge' + (many ? ' many' : '') }, el('b', {}, '합성')), sets = merges.reduce((n, g) => n + Math.floor(g.length / N), 0);
    if (sets > 1) box.append(el('button', { class: 'all', disabled: !!bn, on: () => { hideTip(); mergeAll(merges, N); } }, `한 번에 모두 (${sets}번)`));
    for (const g of merges) {
      const f = g[0], name = f.slot ? `${PART_NAME[f.slot]} 부품` : `${f.attr} 칩`, pick = [...g].sort((a, b) => b.up - a.up).slice(0, N);
      const b = many ? el('button', { class: 'r-' + (f.grade + 1), 'aria-label': `${name} → ${GRADE[f.grade + 1]}` }, pic(f.slot ? partArt(pick[0]) : chipArt(f.attr), 'mi'), String(g.length))   // 묶음이 많으면 그림으로 줄인다: 글로 쓰면 셋째 줄부터 잘려 안 보였다
        : el('button', { class: 'r-' + (f.grade + 1) }, `${f.slot ? PART_NAME[f.slot] : f.attr + ' 칩'} → ${GRADE[f.grade + 1]} (${g.length})`);
      const best = pick[0], made = { ...best, id: '', grade: f.grade + 1, chips: [], lock: false };
      tipOn(b, () => { const t = itemTip(made, f.slot ? 'part' : 'chip', false); t.head[1] += ' · 합성하면'; t.rows = [...t.rows.filter((r) => r && !(Array.isArray(r) && /강화 비용|강화하면|\{lock\}|끼우기$|끌어서|칩 칸/.test(r[1]))), 'sep', ['d', `${name} ${GRADE[f.grade]} ${N}개를 합친다 · ${g.length}개 있음`], ['d', `쓰는 것: ${pick.map((x) => (x.family ? x.family + ' ' : '') + '+' + x.up).join(', ')}`]]; return t; });
      b.addEventListener('click', () => { hideTip(); act({ t: 'merge', ids: pick.map((x) => x.id) }); renderPanels(); });
      box.append(b);
    }
    foot.append(box);
  }
  // 재화(크롬·속성 재료)
  const cur = el('div', { class: 'currency' });
  const chrome = el('div', { class: 'cur' + (armedUpgrade ? ' armed' : '') }, pic(art('크롬'), ''), el('b', {}, coins(state.credit)), el('small', {}, armedUpgrade ? '집음' : '크롬'));
  chrome.addEventListener('contextmenu', (e) => { e.preventDefault(); armUp(); }); chrome.addEventListener('click', armUp);
  chrome.addEventListener('mouseenter', () => showTip({ head: ['크롬', '강화 재화'], cls: 'r-0', rows: [['d', dev.pad ? '{ok} 로 집은 뒤 강화할 부품·칩을 누른다.' : '눌러서 집은 뒤 강화할 부품·칩을 누른다.'], ['d', '강화는 실패하지 않는다. 속성 재료도 함께 든다.']] }, chrome));
  chrome.addEventListener('mouseleave', hideTip);
  cur.append(chrome, ...ATTRS.map((a) => el('div', { class: 'cur' }, pic(matArt(a), ''), el('b', {}, coins(state.materials[a] || 0)), el('small', {}, a + ' 재료'))));
  foot.append(cur); out.push(foot);
  out.push(el('p', { style: 'margin-top:14px' }, '부품은 누르거나 끌어서 끼운다. 칩은 눌러 집은 다음 부품을 누르면 꽂힌다 — 팔은 공격 속성, 피부·골격은 막기, 신경은 키우기. 잠근 것은 합성에 쓰이지 않는다.'));
  return out;
}
let armedSet = false;
const setNow = () => (state.sets || []).findIndex((q) => q && ['arm', 'skin', 'nerve'].every((k) => (q.parts[k]?.id || null) === (state.gear[k]?.id || null) && String(q.parts[k]?.chips || '') === String(state.gear[k]?.chips || '')) && String(q.skills) === String(state.equipped));   // 지금 차림과 똑같은 세트
function setTip(q, i) {
  if (!q) return { head: [`세트 ${i + 1}`, '비어 있음'], rows: [['d', '누르면 지금 낀 부품·칩과 스킬 칸이 담긴다']] };
  const find = (id) => ['arm', 'skin', 'nerve'].map((k) => state.gear[k]).concat(state.gear.bag).find((p) => p?.id === id), chip = (id) => state.chips.find((c) => c.id === id);
  return { head: [`세트 ${i + 1}`, i === setNow() ? '지금 차림' : armedSet ? '누르면 지금 차림으로 바뀐다' : '누르면 갈아입는다'], cls: 'r-1', rows: [...['arm', 'skin', 'nerve'].map((k) => { const w = q.parts[k], p = w && find(w.id); return ['v', `${PART_NAME[k]} — ${p ? `${GRADE[p.grade || 0]}${p.family ? ' ' + p.family : ''} +${p.up}` : '없음'}${w?.chips.map(chip).filter(Boolean).map((c) => ` · ${c.attr} 칩`).join('') || ''}`]; }), 'sep', ['d', q.skills.length ? q.skills.join(' · ') : '스킬 칸 비어 있음'], ['d', '세트에 담은 물건은 합성에 쓰이지 않는다']] };
}
// 새로 얻은 것 표시: 한 번 가리키거나 가방을 닫으면 본 것으로 친다. 저장하지 않는다(다시 켜면 모두 본 것)
const seenItem = new Set();
const allItems = () => [...state.gear.bag, ...state.chips];
const freshCount = () => allItems().reduce((n, x) => n + !seenItem.has(x.id), 0);
// 지금 낀 것보다 나은 부품(칸마다 하나). 팔은 손에 익은 계열이 바뀌지 않게 같은 계열 안에서만 고른다
function mergeSets() {   // 셋이 모여 합칠 수 있는 묶음들(끼운 칩은 뺀다)
  const used = new Set(['arm', 'skin', 'nerve'].flatMap((k) => state.gear[k]?.chips || []));
  const N = ctx.C['ger.merge_n'], top = ctx.C['ger.grades'].length - 1, groups = new Map();
  for (const p of state.gear.bag) if (p.grade < top && !p.lock && !inSets(state, p.id)) { const k = 'p|' + p.slot + '|' + p.grade; (groups.get(k) || groups.set(k, []).get(k)).push(p); }
  for (const c of state.chips) if (!used.has(c.id) && c.grade < top && !c.lock && !inSets(state, c.id)) { const k = 'c|' + c.attr + '|' + c.grade; (groups.get(k) || groups.set(k, []).get(k)).push(c); }
  return [...groups.values()].filter((g) => g.length >= N);
}
const betterSet = () => ['arm', 'skin', 'nerve'].map((k) => state.gear.bag.filter((p) => p.slot === k && (k !== 'arm' || p.family === state.gear.arm?.family) && (gearDelta(state, ctx, p) ?? (state.gear[k] ? 0 : 1)) > 0.05).sort((a, b) => (gearDelta(state, ctx, b) || 0) - (gearDelta(state, ctx, a) || 0))[0]).filter(Boolean);
// 끼우기·강화·합성·칩 꽂기의 되먹임: 그 물건이 잠깐 빛나고, 무엇이 얼마나 달라졌는지 말한다
// 왜: 눌러도 조용히 자리만 바뀌어, 끼워졌는지와 나아졌는지를 설명 창을 다시 열어 봐야 알았다
const glow = { ids: [], t: -1e9 }, lit = (...ids) => { glow.ids = ids; glow.t = performance.now(); };
const change = (p, q) => { const a = p && partValue(p), b = partValue(q); return !b ? '' : !a ? ` — ${b[0]} ${Math.round(b[1])}` : Math.round(a[1]) === Math.round(b[1]) ? '' : ` — ${b[0]} ${Math.round(a[1])} → ${Math.round(b[1])}`; };
function fitSay(id, was) {
  const now = Object.values(state.gear).find((q) => q?.id === id); if (!now || was[now.slot]?.id === id) return;   // 못 끼웠으면 까닭은 엔진이 말한다
  const old = was[now.slot]; SFX.equip(); rumble(0.1, 0.4, 90); lit(id);
  toast(`${PART_NAME[now.slot]} 부품을 끼웠다${change(old, now)}${old?.family && now.family && old.family !== now.family ? ` · 계열 ${old.family} → ${now.family}` : ''}`);
}
const CHIP_DOES = { arm: '공격', skin: '막기', nerve: '키우기' };   // 같은 칩이 부위마다 하는 일(GER-13)
function plugSay(a) { if (a.off) { const c = state.chips.find((q) => q.id === a.chip); if (c && state.mode === 'field') { SFX.plug(); toast(`${c.attr} 칩을 빼서 가방에 넣었다`); } return; } const p = state.gear[a.part], c = state.chips.find((q) => q.id === a.chip); if (!c || !p?.chips?.includes(c.id)) return; SFX.plug(); lit(p.id); toast(`${PART_NAME[a.part]}에 ${c.attr} 칩을 꽂았다 — ${CHIP_DOES[a.part]}`); }
// 가리킨 물건에 바로 하기: 잠그기(오른쪽 클릭·패드 X), 강화(Shift+클릭·패드 Y)
function itemKey(it, what) { act({ t: what, item: it.id }); if (what === 'lock') { SFX.ui(); } renderPanels(); }
function itemEl(it, kind, fitted, box) {
  const g = it.grade || 0;
  const e = el('div', { class: `item g${g}${kind === 'chip' ? ' chip' : ''}`, 'data-id': it.id, style: `left:${box.left}px;top:${box.top}px;width:${box.w}px;height:${box.h}px` });
  e.innerHTML = kind === 'chip' ? chipArt(it.attr) : partArt(it);
  if (it.up) e.append(el('span', { class: 'up r-' + g }, `+${it.up}`)); if (it.id === heldChip) e.classList.add('held');
  if (armedUpgrade && !canUp(it)) e.classList.add('nope'); if (tossing && !fitted) { if (tossing.has(it.id)) e.classList.add('tossed'); e.addEventListener('pointerenter', (ev) => { if (!brush || !tossing || !(ev.buttons & 1) || tossing.has(it.id) === (brush === 'add')) return; if (brush === 'add') tossing.add(it.id); else tossing.delete(it.id); renderPanels(); }); }
  if (kind === 'part' && !fitted && box.w >= 50) { const v = partValue(it); if (v) e.append(el('span', { class: 'pv' }, String(Math.round(v[1])))); }   // 성능 수: 가리키지 않아도 견준다
  { const k = performance.now() - glow.t; if (k < 900 && glow.ids.includes(it.id)) { e.classList.add('lit'); e.style.animationDelay = -k + 'ms'; } }
  e.item = it; if (it.lock) e.append(pic(art('잠김'), 'lk')); if (!fitted && !seenItem.has(it.id)) e.classList.add('fresh');
  if (!fitted && kind === 'part') { const d = gearDelta(state, ctx, it); if (d > 0.05) e.append(el('span', { class: 'bt' }, '▲')); }
  e.addEventListener('mouseenter', () => { if (!fitted && !seenItem.has(it.id)) { seenItem.add(it.id); e.classList.remove('fresh'); } });
  if (kind === 'part') { const so = el('span', { class: 'sockets' }); for (let i = 0; i < ctx.C['ger.chip_slots']; i++) { const cid = it.chips?.[i], c = cid && state.chips.find((x) => x.id === cid); so.append(el('s', { style: c ? `background:${attrHex(c.attr)}` : '' })); } e.append(so); }
  e.addEventListener('mouseenter', () => showTip(itemTip(it, kind, fitted), e));
  e.addEventListener('mouseleave', hideTip);
  e.addEventListener('pointerdown', (ev) => {
    if (ev.button === 2) { ev.stopPropagation(); return itemKey(it, 'lock'); }
    if (ev.button !== 0) return;
    ev.stopPropagation();
    if (tossing) { if (fitted) return; brush = tossing.has(it.id) ? 'del' : 'add'; if (brush === 'add') tossing.add(it.id); else tossing.delete(it.id); SFX.ui(); hideTip(); return renderPanels(); }
    if (ev.shiftKey) return itemKey(it, 'upgrade');
    if (armedUpgrade) { armedUpgrade = false; act({ t: 'upgrade', item: it.id }); renderPanels(); return; }
    if (fitted && heldChip) { const c = heldChip; heldChip = null; act({ t: 'plug', chip: c, part: e.closest('.eq').dataset.slot }); return renderPanels(); }
    if (fitted && kind === 'part') return;
    drag = { it, kind, sock: fitted && e.closest('.eq').dataset.slot, el: e.cloneNode(true), sx: ev.clientX, sy: ev.clientY, moved: false };
    drag.el.style.cssText += ';position:fixed;pointer-events:none;z-index:30;opacity:.85;zoom:' + UI;
    hideTip();
  });
  return e;
}
const attrHex = (a) => ({ 전기: '#5fd8ff', 물: '#3c7bff', 열: '#ff6a2a', 바이러스: '#6bff6b' }[a] || '#fff');
function moveDrag(e) {
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) { drag.moved = true; document.body.append(drag.el); }
  if (drag.moved) { drag.el.style.left = e.clientX / UI - 18 + 'px'; drag.el.style.top = e.clientY / UI - 18 + 'px'; }
  for (const b of document.querySelectorAll('.eq')) b.classList.toggle('drop', !!drag.moved && inside(b, e) && (drag.kind === 'chip' ? !!state.gear[b.dataset.slot] : b.dataset.slot === drag.it.slot));
}
const inside = (node, e) => { const r = node.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
// 줄을 세워 둔 가방도 열어 둔 동안은 순서를 붙들어 둔다. 왜: 끼우거나 강화할 때마다 순서를 다시 매기면 가리키던 물건이 바뀐다. 닫았다 열거나 줄 세우기를 누르면 새로 매긴다
let bagSeq = null;
function keepSeq(L) { if (bagSeq) { const at = new Map(bagSeq.map((id, i) => [id, i])); L.sort((a, b) => (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9)); } bagSeq = L.map((p) => p.id); return L; }
let fitAt = -999;
function endDrag(e) {
  const d = drag; drag = null; d.el.remove();
  const target = [...document.querySelectorAll('.eq')].find((b) => inside(b, e));
  // 누르기만 해도 끼움. 벗은 것이 같은 칸에 놓이므로, 두 번 누르는 버릇이 있으면 도로 벗지 않게 잇단 누름은 한 번으로 친다
  const now = performance.now(), off = () => act({ t: 'plug', chip: d.it.id, part: d.sock, off: true });
  if (!d.moved) {
    if (d.kind === 'part') { if (now - fitAt > 350) { act({ t: 'fit', item: d.it.id }); fitAt = now; } }
    else if (now - chipAt > 350) { chipAt = now; if (d.sock) off(); else if (state.mode !== 'field') act({ t: 'plug', chip: d.it.id, part: 'arm' }); else { heldChip = heldChip === d.it.id ? null : d.it.id; SFX.ui(); } }   // 건물 안이면 엔진이 까닭을 말한다
    renderPanels(); return;
  }
  if (target && d.kind === 'part' && target.dataset.slot === d.it.slot) act({ t: 'fit', item: d.it.id });
  else if (target && d.kind === 'chip') { heldChip = null; if (target.dataset.slot !== d.sock) act({ t: 'plug', chip: d.it.id, part: target.dataset.slot }); }
  else if (d.sock) off();   // 꽂은 칩을 밖으로 끌어내면 빠진다
  renderPanels();
}
// 부품 하나가 주는 수: 팔은 강도, 피부·골격은 최대 체력, 신경은 최대 마나, 칩은 세기(GER-13)
function partValue(p) {
  const C = ctx.C, k = { arm: '팔', skin: '피부·골격', nerve: '신경' }[p.slot]; if (!k) return ['칩 세기 %', chipPow(ctx, p) * 100];
  const v = C['ger.base_power'][k] * C['ger.grades'][p.grade || 0] * (1 + C['ger.upgrade_step'] * p.up); return p.slot === 'arm' ? ['강도', v] : p.slot === 'nerve' ? ['최대 마나', v * C['ger.nerve_mana']] : ['최대 체력', v * C['ger.armor_hp']];
}
// 강화 줄: 얼마가 들고 가진 것으로 되는지, 어떻게 하는지. 잠그기도 같은 줄에 알린다
function upRows(it) {
  if (it.up >= ctx.C['ger.max_upgrade']) return [['d', '강화 끝까지 함'], ['d', it.lock ? '잠김 · {lock} 풀기' : '{lock} 잠그기']];
  const c = upgradeCost(state, ctx, it), mat = Object.values(state.materials).reduce((a, b) => a + Math.floor(b), 0), can = state.credit >= c.credit && mat >= c.mat;
  const nx = partValue({ ...it, up: it.up + 1 }), gain = nx ? ['v', `강화하면 ${nx[0]} ${fmt(partValue(it)[1])} → ${fmt(nx[1])}`] : null;
  return [gain, [can ? 'd' : 'w', `강화 비용: 크롬 ${fmt(c.credit)} · 재료 ${fmt(c.mat)}${can ? '' : ` (가진 것 ${whole(state.credit)} · ${mat})`}`], ['d', `{boost} 강화 · {lock} ${it.lock ? '잠금 풀기' : '잠그기'}`]];
}
// 이 속성이 어떤 몹에 잘 듣고 덜 듣는지: 성질을 알아낸 몹만 말한다(KNW-07)
const chipVs = (a) => [[TRAIT_ATTR, 'up', '▲', '잘 듣는다', 'cbt.weak_mult'], [TRAIT_RESIST, 'w', '▼', '덜 듣는다', 'cbt.resist_mult']].map(([T, c, k, t, q]) => { const n = Object.keys(T).find((x) => T[x] === a); return knownTrait(state, n) ? [c, `${k} 「${n}」 몹에 ${t}(피해 ×${ctx.C[q]})`] : null; });
function itemTip(it, kind, fitted) {
  const C = ctx.C, g = it.grade || 0;
  if (kind === 'chip') {
    const where = ['arm', 'skin', 'nerve'].find((k) => state.gear[k]?.chips.includes(it.id));
    return { head: [`${it.attr} 칩`, `속성 칩 · ${GRADE[g] || '등급 ' + (g + 1)}`], cls: 'r-' + g, rows: [['v', `강화 +${it.up} · 세기 ${Math.round(chipPow(ctx, it) * 100)}%`], 'sep', ['d', `팔: 스킬이 이 속성으로 나감${chipPow(ctx, it) > 1 ? `, 피해 ×${fmt2(chipPow(ctx, it))}` : ''}`], ...chipVs(it.attr), ['d', `피부·골격: 이 속성에 덜 아프다(받는 피해 ${Math.round(C['ger.chip_block'] / chipPow(ctx, it) * 100)}%)`], ['d', `신경: 이 속성 효과를 키움(×${fmt2(C['ger.chip_boost'] * chipPow(ctx, it))})`], where ? ['v', `${PART_NAME[where]}에 꽂힘`] : null, 'sep', ...upRows(it), ['d', fitted ? `${dev.pad ? '{ok}' : '누르면'} 빼서 가방에 넣기` : dev.pad ? '{ok} 집기 → 꽂을 부품에서 {ok}' : '눌러 집거나 끌어서 부품에 꽂기']].filter((r) => r && r[1] !== '') };
  }
  const power = (q) => q ? C['ger.base_power'][{ arm: '팔', skin: '피부·골격', nerve: '신경' }[q.slot]] * C['ger.grades'][q.grade || 0] * (1 + C['ger.upgrade_step'] * q.up) : 0;
  const pw = power(it);
  const rows = [['v', `강화 +${it.up}`]];
  if (it.slot === 'arm') rows.push(['v', `강도 ${fmt(pw)}`], ['d', FAM_NOTE[it.family]], ['d', famStats(it.family).map(([k, v]) => `${k} ${v}`).join(' · ')]);
  else if (it.slot === 'skin') rows.push(['v', `최대 체력 +${fmt(pw * C['ger.armor_hp'])}`]);
  else rows.push(['v', `최대 마나 +${fmt(pw * C['ger.nerve_mana'])}`], ['v', `초마다 마나 +${fmt(pw * C['ger.nerve_regen'])}`], ['d', '칩을 꽂으면 그 속성을 키운다']);
  rows.push('sep', ['d', `칩 칸 ${it.chips?.length || 0} / ${C['ger.chip_slots']}`]);
  // 지금 낀 부품과 견주기(장르 관례: 가방 물건 설명에 오르내림 표시)
  const cur = state.gear[it.slot];
  if (!fitted && cur) {
    const d = (pw - power(cur)) * ({ skin: C['ger.armor_hp'], nerve: C['ger.nerve_mana'] }[it.slot] || 1), what = { skin: '체력', nerve: '마나' }[it.slot] || '강도';
    rows.push('sep', [d > 0.05 ? 'up' : d < -0.05 ? 'w' : 'd', d > 0.05 ? `▲ 지금 낀 것보다 ${what} +${fmt(d)}` : d < -0.05 ? `▼ 지금 낀 것보다 ${what} ${fmt(d)}` : '지금 낀 것과 같음']);
    if (it.slot === 'arm' && cur.family !== it.family) rows.push(['d', `계열이 바뀜: ${cur.family} → ${it.family}`]);
  }
  rows.push('sep', ...upRows(it)); if (!fitted) rows.push(['d', dev.pad ? '{ok} 끼우기' : '누르거나 끌어서 끼우기']);
  return { cmp: !fitted && cur ? { ...itemTip(cur, 'part', true), mark: '지금 낀 것' } : null, head: [`${it.family ? it.family + ' ' : ''}${PART_NAME[it.slot]} 부품`, `${GRADE[g] || '등급 ' + (g + 1)} · 개조 부품`], cls: 'r-' + g, rows };
}
function itemTipEl(item, isDrop, brief) { const tip = item.kind === 'chip' ? itemTip(item, 'chip', false) : itemTip(item, 'part', false); if (brief) tip.rows = tip.rows.filter((r) => !(Array.isArray(r) && /끼우기$|끌어서|강화 비용|\{lock\}|칩을 꽂으면|강화 \+0/.test(r[1]))); const e = tipEl(tip); e.style.cssText = 'position:static;display:inline-block;margin:8px auto'; return e; }

// 지식·도감(L): 속성별 지식·조각(KNW-03, 05, 08), 몹 연구(KNW-06, 07)
// 행동 기록(SKL-15): 행동 8가지의 단계·다음 단계까지·지금 붙은 보상, 팔각형 그래프, 「고른 러너」
// 존재 이유: 레벨 막대 하나 대신 행동마다 자라는 것을 한눈에 보이게 한다. 바뀌는 정보: state.grow(행동별 쌓인 양)
const GROW_UNIT = { 걷기: 'm', 때리기: '피해', 버티기: '피해', 피하기: '번', 봉인: '마리', 조사: '곳', 따돌리기: '번', 휴식: '번' };
function growReward(k, b) {
  const pc = (x) => Math.round(x * 1000) / 10;
  return { 걷기: `이동 속도 +${pc(b)}%`, 때리기: `기본 공격 피해 +${pc(b)}%`, 버티기: `최대 체력 +${pc(b)}%`, 피하기: `구르기 뒤 +${Math.round(b * 100) / 100}초 안 맞음`,
    봉인: `봉인할 때 물약 +${pc(b)}%`, 조사: `조각 하나 더 ${pc(Math.min(1, b))}%`, 따돌리기: `헛친 몹이 지친 시간 +${pc(b)}%`, 휴식: `체력 물약 +${pc(b)}%` }[k];
}
function growPanel() {
  const C = ctx.C, tiers = GROW.map((k) => growTier(state, ctx, k)), mx = Math.max(1, ...tiers), bal = growBalanced(state, ctx);
  const out = [head('행동 기록', () => { openL = null; renderPanels(); }), el('p', {}, '레벨 대신 행동 8가지가 각자 자란다. 한 만큼 그대로 쌓이고, 단계마다 그 행동에 맞는 보상이 영구로 붙는다.')];
  const W = 300, H = 250, cx = W / 2, cy = H / 2 + 4, R = 88, N = GROW.length, top = Math.max(4, mx);
  const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  let svg = '';
  for (let q = 1; q <= 4; q++) svg += `<polygon points="${GROW.map((_, i) => pt(i, R * q / 4).join(',')).join(' ')}" fill="none" stroke="#2e2150"/>`;
  GROW.forEach((_, i) => { const [x, y] = pt(i, R); svg += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#2e2150"/>`; });
  svg += `<polygon points="${GROW.map((k, i) => pt(i, R * Math.max(0.04, ((state.grow?.[k] || 0) / C['skl.grow_unit'][k]) / top)).join(',')).join(' ')}" fill="rgba(25,240,255,.18)" stroke="#19f0ff" stroke-width="2"/>`;
  GROW.forEach((k, i) => { const [x, y] = pt(i, R + 20); svg += `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="12" fill="#ece8ff">${k} ${fmt(tiers[i])}</text>`; });
  const fig = el('div', { class: 'radar small' }); fig.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="행동 8가지 단계 그래프">${svg}</svg>`;   // 글은 고정 이름과 숫자뿐
  const mn = Math.min(...tiers), hi = Math.max(...tiers);
  out.push(el('div', { class: 'growtop' }, fig, el('div', { class: 'card' + (bal ? ' on' : '') }, el('div', { class: 't' }, bal ? '고른 러너 — 켜짐' : '고른 러너 — 꺼짐'),
    el('p', {}, `가장 낮은 단계 ${fmt(mn)} ÷ 가장 높은 단계 ${fmt(hi)}${hi ? ` = ${Math.round(mn / hi * 100) / 100}` : ''} · ${C['skl.grow_balance']} 이상이면 모든 보상 ×${C['skl.grow_balance_mult']}`))));
  const gc = el('div', { class: 'cols' }); out.push(gc);
  for (const k of GROW) {
    const v = state.grow?.[k] || 0, u = C['skl.grow_unit'][k], tier = Math.floor(v / u), b = growBonus(state, ctx, k);
    gc.append(el('div', { class: 'card grow' }, el('div', { class: 't' }, `${k} · ${fmt(tier)}단계`, el('span', { class: 'gr' }, tier ? growReward(k, b) : '')),
      el('p', {}, `${whole(v)} ${GROW_UNIT[k]} · 다음 단계까지 ${fmt(Math.ceil((tier + 1) * u - v))} ${GROW_UNIT[k]}`), bar((v - tier * u) / u)));
  }
  return out;
}
// 직업 지도(SKL-14): 직업 15개의 조건·진행·등급별로 생기는 것을 처음부터 다 보이게, 러너 격(칭호) 표
// 존재 이유: 어떤 길로 가면 어떤 직업이 되는지를 플레이어가 먼저 알고 향하게 한다. 바뀌는 정보: state.jobs·jobVar·rank
const ABIL = { 피해: '스킬 피해', 조각: '조사에서 지식 조각이 하나 더 나올 확률', 이동: '이동 속도', 알아챔: '헛친 몹이 지쳐 있는 시간', 사거리: '스킬 사거리', 체력: '최대 체력' };
const pcs = (x) => Math.round(x * 1000) / 10;
let jobSel = '레인메이커';
// 변형을 고를 수 있는데 아직 안 고른 기본 직업(왜: Ⅲ등급이 될 때 알림 한 번뿐이라, 놓치면 고를 수 있다는 것을 모른 채 지냈다)
const jobDue = () => (state ? ctx.C.tables.jobs.filter((j) => j['종류'] === '기본' && jobGrade(state, j['임시 직업']) >= 3 && !(state.jobVar || {})[j['임시 직업']]).map((j) => j['임시 직업']) : []);
function jobGainText(id, g) {
  const C = ctx.C, j = ctx.jobs[id], sk = ctx.skills[j['스킬']], U = C['skl.job_ult_mult'], fx = (sk['부가'] !== '-' && sk['부가'] !== '막' && sk['부가'] !== '이음' && sk['부가'] !== '먼 곳' && sk['부가'] !== '따라붙음' && sk['부가'] !== '씨앗' && sk['부가'] !== '곪음' && sk['부가'] !== '단비' && sk['부가'] !== '표시' ? ` · 맞은 몹 ${sk['부가']}` : '') + (sk['부가'] === '막' ? ` · 쓰면 ${C['skl.job_guard']['시간']}초 동안 받는 피해 ×${C['skl.job_guard']['받는 피해']}` : '') + (sk['부가'] === '표시' ? ` · 몹 성질을 알아내고 ${C['skl.job_mark']['시간']}초 동안 그 몹이 피해 +${pcs(C['skl.job_mark']['피해'])}%` : '') + (sk['부가'] === '단비' ? ` · 맞은 몹 젖음, 몹 하나마다 체력 +${pcs(C['skl.job_rain'])}%` : '') + (sk['부가'] === '곪음' ? ` · 맞은 몹 감염, 이미 감염된 몹은 피해 +${pcs(C['skl.job_fester'])}%` : '') + (sk['부가'] === '씨앗' ? ` · 맞은 몹이 ${C['skl.job_seed']['뒤']}초 뒤 한 번 더 터짐(피해 ×${C['skl.job_seed']['피해']})` : '') + (sk['부가'] === '따라붙음' ? ' · 장판이 러너를 따라다님' : '') + (sk['부가'] === '먼 곳' ? ` · 멀리 있는 몹일수록 더 아픔(끝에서 +${pcs(C['skl.job_far'])}%)` : '') + (sk['부가'] === '이음' ? ` · 한 줄에 이어 맞은 몹 하나마다 피해 +${pcs(C['skl.job_link'])}%` : '') + (j['스킬'] === '데이터' ? ` · 봉인마다 조각이 쌓여 쓰면 한꺼번에(조각당 피해 +${pcs(C['skl.job_data']['쌓임당'])}%, 최대 ${C['skl.job_data']['최대']})` : '');
  if (j['종류'] === '기본') return [`직업 스킬 「${j['스킬']}」(${sk['모양']}${fx})`, `지속 능력: ${ABIL[j['능력']]} +${pcs(j['값'])}%`, '스킬 변형 하나 고르기(넓게·세게·빠르게)', `궁극기: ${C['skl.job_ult_every']}번에 한 번 범위 ×${U['범위']}·피해 ×${U['피해']}`][g - 1];
  if (j['종류'] === '상위') return [`합성 스킬 「${j['스킬']}」(${sk['모양']}${fx})`, `두 부모 직업의 지속 능력 +${pcs(C['skl.job_combo_mult'])}%`, `궁극기: ${C['skl.job_ult_every']}번에 한 번 범위 ×${U['범위']}·피해 ×${U['피해']}`][g - 1];
  return [`「${j['스킬']}」 — ${C['skl.job_over_s']}초 동안 모든 스킬 재사용 시간 0`, `모든 지속 능력 +${pcs(C['skl.job_over_mult'])}%`, '별이 두 배로 쌓임'][g - 1];
}
// 직업을 가리켰을 때의 요약: 지금 등급, 다음 등급에 생기는 것과 모자란 조건
function jobTip(id) {
  const j = ctx.jobs[id], g = jobGrade(state, id), mx = jobMax(j), tl = jobTitles(j);
  return { head: [id, g ? `${JGRADE[g]}등급 「${tl[g - 1]}」` : `${j['종류'] === '최상' ? '최상위' : j['종류']} 직업 · 아직 안 열림`], cls: 'r-1', rows: g >= mx ? [['d', '끝 등급까지 올랐다']] : [['v', `다음: ${JGRADE[g + 1]} ${tl[g]}`], ['d', jobGainText(id, g + 1)], 'sep',
    ...jobConds(state, ctx, id, g + 1).map((c) => [c.have >= c.need ? 'v' : 'd', `${c.have >= c.need ? '✓ ' : ''}${c.label} ${Math.min(c.have, c.need)}/${c.need}`])] };
}
function jobGo(sel) { const L = $('#panelL'), e = sel && L.querySelector(sel), top = e ? e.getBoundingClientRect().top - L.getBoundingClientRect().top + L.scrollTop - 58 * UI : 0; L.scrollTo({ top, behavior: opt.calm ? 'auto' : 'smooth' }); }
function jobPanel() {
  const C = ctx.C, R = C.tables.ranks, rk = state.rank || 0, pts = jobScore(state), nx = R[rk + 1];
  const out = [head('직업 지도', () => { openL = null; renderPanels(); })];
  out.push(el('p', {}, '직업은 고르지 않는다. 행동 단계와 직업 스킬 숙련이 조건을 채우면 저절로 열린다.'));
  out.push(el('div', { class: 'card' + (rk >= 4 ? ' on' : '') }, el('div', { class: 't' }, `러너 격 ${rk} — ${R[rk]['칭호']}`),
    el('p', {}, `직업 점수 ${pts}(가진 직업의 등급 합)${nx ? ` · 다음 「${nx['칭호']}」까지 ${nx['직업 점수'] - pts}점` : ' · 가장 높은 격'}`),
    nx ? bar((pts - R[rk]['직업 점수']) / (nx['직업 점수'] - R[rk]['직업 점수'])) : null,
    el('p', {}, `지금 붙은 것: 모든 지속 능력 +${pcs(R[rk]['지속 능력 늘림'])}% · 스킬 칸 ${skillSlots(state, ctx)}개${nx && (nx['지속 능력 늘림'] > R[rk]['지속 능력 늘림'] || nx['스킬 칸 더'] > R[rk]['스킬 칸 더']) ? ` · 다음 격: ${[nx['지속 능력 늘림'] > R[rk]['지속 능력 늘림'] ? '+' + pcs(nx['지속 능력 늘림']) + '%' : '', nx['스킬 칸 더'] > R[rk]['스킬 칸 더'] ? '스킬 칸 +1' : ''].filter(Boolean).join(' · ')}` : ''}`)));
  const due = jobDue(); if (due.length) out.push(el('div', { class: 'duebox' }, el('p', {}, state.mode === 'field' ? '스킬 변형을 고를 수 있다. 나중에 도시에서 언제든 바꿔도 된다.' : '스킬 변형을 고를 수 있다. 도시로 나가면 고른다.'), el('div', { class: 'duerow' }, due.map((id) => el('button', { 'data-due': id, on: () => { jobSel = id; SFX.ui(); renderPanels(); jobGo('#jobVar'); } }, id)))));
  // 지도: 안쪽 기본 직업 7개, 바깥 상위 직업 7개(이웃 둘 사이), 가운데 최상위
  const jobs = C.tables.jobs, basics = jobs.filter((j) => j['종류'] === '기본'), ups = jobs.filter((j) => j['종류'] === '상위'), top = jobs.find((j) => j['종류'] === '최상');
  const W = 520, c = W / 2, r1 = 118, r2 = 205, ang = (i) => -Math.PI / 2 + i * 2 * Math.PI / 7, P = (r, a) => [c + Math.cos(a) * r, c + Math.sin(a) * r];
  const COL = { 기본: '#19f0ff', 상위: '#ff2bd6', 최상: '#ffe66b' };
  const wayL = jobWay(state, ctx), wayV = Object.fromEntries([...wayL.list, ...wayL.list.flatMap((q) => q.ups), wayL.over].map((q) => [q.id, q.v])), lead = leadWay(), onWay = new Set([lead.id, ...lead.ups.map((u) => u.id)]);   // 다음 등급까지 찬 만큼 고리가 차고, 지금 가는 길은 밝은 선(SKL-18)
  let svg = '';
  basics.forEach((_, i) => { const [x, y] = P(r1, ang(i)), [x2, y2] = P(r1, ang(i + 1)); svg += `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="#5a48a8" stroke-width="2"/><line x1="${c}" y1="${c}" x2="${x}" y2="${y}" stroke="#3a2c74"/>`; });
  const at = {}; basics.forEach((j, i) => { at[j['임시 직업']] = P(r1, ang(i)); });
  ups.forEach((j, i) => { const a = ang(i) + Math.PI / 7; at[j['임시 직업']] = P(r2, a); for (const par of j['부모'].split('·')) { const [bx, by] = at[par] || P(r1, ang(basics.findIndex((b) => b['임시 직업'] === par))); svg += `<line x1="${P(r2, a)[0]}" y1="${P(r2, a)[1]}" x2="${bx}" y2="${by}" ${par === lead.id ? 'stroke="#19f0ff" stroke-width="3"' : 'stroke="#6a56b8" stroke-dasharray="4 4"'}/>`; } });
  at[top['임시 직업']] = [c, c];
  const node = (j, rad) => {
    const id = j['임시 직업'], [x, y] = at[id], g = jobGrade(state, id), mx = jobMax(j), sel = id === jobSel;
    let s = `<g class="n" data-id="${id}" tabindex="0" role="button" aria-label="${id} 자세히" style="cursor:var(--cur-hit, pointer)"><circle cx="${x}" cy="${y}" r="${rad}" fill="${g ? 'rgba(25,240,255,.08)' : '#140c2e'}" stroke="${sel ? '#ffe66b' : g ? COL[j['종류']] : '#6a56b8'}" stroke-width="${sel ? 3 : 2}"/>`;
    if (g < mx) s += `<circle cx="${x}" cy="${y}" r="${rad + 5}" fill="none" stroke="${onWay.has(id) ? '#19f0ff' : '#8d7be0'}" stroke-width="4" stroke-dasharray="${2 * Math.PI * (rad + 5) * wayV[id]} 999" transform="rotate(-90 ${x} ${y})"/>`;
    s += `<g transform="translate(${x - 12} ${y - 28}) scale(.5)"${g ? '' : ' opacity=".55"'}>${art(j['스킬'])}</g>`.replace('<svg ', '<svg width="48" height="48" ');   // 그 직업의 스킬 그림
    s += `<text x="${x}" y="${y + 10}" text-anchor="middle" font-size="${id.length > 5 ? 10.5 : 12}" font-weight="700" fill="${g ? '#fff' : '#cbc4ee'}">${id}</text>`;
    for (let k = 0; k < mx; k++) s += `<circle cx="${x + (k - (mx - 1) / 2) * 9}" cy="${y + 20}" r="3" fill="${k < g ? '#7dffb0' : '#4a3a8a'}"/>`;
    if (due.includes(id)) s += `<circle cx="${x + rad * 0.72}" cy="${y - rad * 0.72}" r="9" fill="#ffe66b"/><text x="${x + rad * 0.72}" y="${y - rad * 0.72 + 5}" text-anchor="middle" font-size="14" font-weight="800" fill="#1a1030">!</text>`;   // 고를 것이 있는 직업
    return s + '</g>';
  };
  for (const j of basics) svg += node(j, 38); for (const j of ups) svg += node(j, 36); svg += node(top, 42);
  const fig = el('div', { class: 'radar' }); fig.innerHTML = `<svg viewBox="0 34 ${W} ${W - 48}" width="100%" role="img" aria-label="직업 지도: 가운데 최상위, 안쪽 기본 직업, 바깥 상위 직업">${svg}</svg>`;   // 글은 표의 고정 이름과 숫자
  // 가리키면 다음 등급 조건이 옆에 뜨고, 누르면 아래 설명으로 옮겨 간다 — 설명이 화면 밖이라 눌러도 반응이 없는 것처럼 보였다
  for (const n of fig.querySelectorAll('g.n')) tipOn(n, () => jobTip(n.dataset.id));
  const open = (n) => { jobSel = n.dataset.id; hideTip(); SFX.ui(); renderPanels(); jobGo('#jobCard'); };
  fig.addEventListener('click', (e) => { const n = e.target.closest('g.n'); if (n) open(n); });
  fig.addEventListener('keydown', (e) => { const n = e.target.closest('g.n'); if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(n); } });
  out.push(fig, el('p', {}, '가리키면 다음 등급 조건이, 누르면 등급마다 생기는 것이 보인다. 점 = 오른 등급. 바깥 고리 = 다음 등급까지 찬 만큼. 밝은 선 = 지금 가는 길.'));
  // 고른 직업의 등급별 조건·진행
  const j = ctx.jobs[jobSel], g = jobGrade(state, jobSel), titles = jobTitles(j), mx = jobMax(j);
  const sub = j['종류'] === '기본' ? `기본 직업 · 주 행동 ${j['주 행동']}` : j['종류'] === '상위' ? `상위 직업 · ${j['부모']}` : '최상위 직업 · 가운데';
  const box = el('div', { id: 'jobCard', class: 'card' + (g ? ' on' : '') }, el('button', { class: 'totop', on: () => jobGo(null) }, '지도로 ↑'), el('div', { class: 't' }, `${jobSel} — ${g ? `${JGRADE[g]}등급 「${titles[g - 1]}」` : '아직 안 열림'}`), el('p', {}, sub + (jobStars(state, ctx, jobSel) ? ` · 별 ${jobStars(state, ctx, jobSel)}개(직업 스킬 피해 +${pcs(jobStars(state, ctx, jobSel) * C['skl.job_star_bonus'])}%)` : '')));
  if (g < mx) box.append(el('div', { class: 'row' }, el('button', { class: 'pinbtn' + (pinTag('job', jobSel) ? ' primary' : ''), on: () => setPin('job', jobSel) }, pinTag('job', jobSel) ? '화면 고정 풀기' : '다음 등급 조건을 화면에 고정')));
  for (let k = 1; k <= mx; k++) {
    const conds = jobConds(state, ctx, jobSel, k), done = k <= g, next = k === g + 1;
    const row = el('div', { class: 'jg' + (done ? ' done' : next ? ' next' : '') }, el('div', { class: 't' }, `${JGRADE[k]} ${titles[k - 1]}`, el('span', { class: 'gr' }, done ? '오름' : next ? '다음' : '')), el('p', {}, `생기는 것: ${jobGainText(jobSel, k)}`));
    for (const cd of conds) row.append(el('div', { class: 'cond' + (cd.have >= cd.need ? ' ok' : '') }, el('span', {}, cd.label), bar(cd.have / cd.need), el('em', {}, `${Math.min(cd.have, cd.need)}/${cd.need}`)));
    box.append(row);
  }
  if (j['종류'] === '기본') {
    const V = C['skl.job_variant'], names = { 넓게: '범위 ×' + V['넓게'], 세게: '피해 ×' + V['세게'], 빠르게: '재사용 ×' + V['빠르게'] };
    const picked = (state.jobVar || {})[jobSel], vr = el('div', { class: 'vrow' + (due.includes(jobSel) ? ' due' : ''), id: 'jobVar' }, el('span', {}, g < 3 ? '스킬 변형 — Ⅲ등급부터 고른다' : picked ? `스킬 변형 — 지금 「${picked}」` : '스킬 변형 — 하나를 고른다'));
    for (const k of Object.keys(names)) vr.append(el('button', { class: (state.jobVar || {})[jobSel] === k ? 'primary' : '', disabled: g < 3, on: () => { act({ t: 'variant', job: jobSel, pick: k }); renderPanels(); } }, `${k} (${names[k]})`));
    box.append(vr);
  }
  out.push(box);
  // 러너 격 표: 처음부터 다 보인다
  out.push(el('h3', {}, '러너 격 — 가진 직업의 등급 합이 오르면 칭호가 오른다'));
  out.push(el('div', { class: 'ranks' }, ...R.map((q, k) => el('div', { class: k === rk ? 'on' : k < rk ? 'past' : '' }, el('b', {}, `${k} · ${q['칭호']}`), el('span', {}, k === 0 ? '직업 없음' : `모든 지속 능력 +${pcs(q['지속 능력 늘림'])}% · 스킬 칸 ${C['skl.slots'] + q['스킬 칸 더']}개`), el('em', {}, `${q['직업 점수']}점`)))));
  return out;
}
// 받침이 있으면 「이」, 없으면 「가」(왜: 「바이러스이 잘 듣는다」로 나왔다)
const iga = (w) => w + ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '이' : '가');
const goodFor = (t) => (TRAIT_ATTR[t] ? `${iga(TRAIT_ATTR[t])} 잘 듣고, ${iga(TRAIT_RESIST[t])} 덜 듣는다` : '잘 듣는 속성이 없다');
// 몹 도감: 성질마다 묶고, 묶음 머리에 무엇이 잘 듣는지 적는다(왜: 알림이 지나가면 싸우러 가기 전에 무엇을 챙길지 다시 볼 곳이 없었다)
function bestiary() {
  const st = ctx.C['knw.research'], kinds = Object.keys(state.research), typeOf = (k) => k.split(' ').pop(), ORD = [...Object.keys(HABIT), '보스'], by = (a, b) => ORD.indexOf(typeOf(a)) - ORD.indexOf(typeOf(b));
  const card = (k, seen) => {
    const n = state.research[k], stage = st.filter((x) => n >= x).length, type = typeOf(k), t = k.slice(0, -type.length - 1), next = ['성질을 안다', '습성을 안다', TRAIT_ATTR[t] && state.knowledge.filter((q) => q.startsWith(TRAIT_ATTR[t] + '#')).length < ctx.C['knw.per_attr'] ? `${TRAIT_ATTR[t]} 지식을 하나 얻는다` : '다 알아낸다'][stage];
    return el('div', { class: 'card beast' + (stage >= st.length ? ' full' : '') }, el('div', { class: 't' }, (seen ? '' : '? ') + type, el('span', { class: 'pips', 'aria-label': `연구 ${stage}단계` }, st.map((_, i) => el('i', { class: i < stage ? 'on' : '' })))),
      stage >= 2 && HABIT[type] ? el('p', {}, HABIT[type]) : null, stage < st.length ? el('p', { class: 'src' }, `${fmt(n)} / ${st[stage]} — 채우면 ${seen && stage === 0 ? '연구가 오른다' : next}`) : null, stage < st.length ? bar(n / st[stage]) : null);
  };
  const out = [], known = kinds.filter((k) => state.traitSeen.includes(k)), traits = [...Object.keys(TRAIT_ATTR), ...new Set(known.map((k) => k.slice(0, -typeOf(k).length - 1)).filter((t) => !TRAIT_ATTR[t]))];
  for (const t of traits) {
    const L = known.filter((k) => k.startsWith(t + ' ')).sort(by); if (!L.length) continue; const a = TRAIT_ATTR[t];
    out.push(el('h4', { class: 'trait' + (a ? ' a-' + a : '') }, a ? pic(attrArt(a), '') : null, t, el('small', {}, goodFor(t))), el('div', { class: 'cols' }, L.map((k) => card(k, true))));
  }
  const un = kinds.filter((k) => !known.includes(k)).sort(by);
  if (un.length) out.push(el('h4', { class: 'trait' }, '아직 성질을 모르는 몹', el('small', {}, `연구 ${st[0]}를 채우거나, 잘 듣는 속성으로 맞히면 안다`)), el('div', { class: 'cols' }, un.map((k) => card(k, false))));   // 어느 성질인지는 말하지 않는다
  return out;
}
// 시너지가 하는 일(SKL-12) 한 줄
const usesOf = (a) => Object.keys(USE_ATTR).filter((u) => USE_ATTR[u] === a).join('·');   // 원하는 속성을 골라 모으게(KNW-01)
const SYN_DOES = { 전기: '감전이 더 멀리 번지고 더 많이 이어진다', 물: '합선으로 멈추는 시간이 길어진다', 열: '더 빨리 과열되어 꺼진다', 바이러스: '옮은 몹에서 한 번 더 퍼진다' };
const synSay = (a) => { const on = synergyOn(state, a), L = (state.insights || []).filter((q) => q.endsWith(':' + a)); return on ? `시너지 켜짐 — ${SYN_DOES[a]}` : L.length ? `시너지 ${L.length}짝 찾음 — ${a} 칩을 팔에 꽂고 ${L[0].split(':')[0].split('+').join(' · ')}처럼 함께 쓴 스킬을 끼우면 켜진다` : `시너지 준비됨 — ${a} 칩을 팔에 꽂고 스킬 둘을 함께 쓴 채 싸우면 열린다`; };
function knowPanel() {
  const C = ctx.C, out = [head('지식 · 도감', () => { openL = null; renderPanels(); }), el('p', {}, '하늘색 문이 있는 건물에 들어가 상자를 모두 열면 그 건물 쓰임에 맞는 조각을 얻는다. 조각이 다 모이면 지식이 되고, 같은 속성 스킬이 세진다.'), el('h3', {}, '지식')];
  const ac = el('div', { class: 'cols' });
  for (const a of ATTRS) {
    const n = state.knowledge.filter((k) => k.startsWith(a + '#')).length;
    const all = n >= C['knw.per_attr'];   // 다 모은 뒤에는 남은 조각 수를 적지 않는다(「조각 2/3」과 「다 모았다」가 같이 보이면 덜 모은 것으로 읽힌다)
    ac.append(el('div', { class: 'card know' }, el('div', { class: 't ico a-' + a }, pic(attrArt(a), ''), `${a} — 지식 ${n}/${C['knw.per_attr']}`),
      el('p', {}, [!all && `조각 ${state.pieces[a] || 0}/${C['knw.pieces']}`, n && `${a} 스킬 위력 ×${C['knw.bonus']}`].filter(Boolean).join(' · ')), bar(all ? 1 : (state.pieces[a] || 0) / C['knw.pieces']), el('p', { class: 'src' }, all ? '다 모았다' : `${usesOf(a)} 건물에서 나온다`), n >= C['knw.principle_n'] ? el('p', { class: 'syn' + (synergyOn(state, a) ? ' on' : '') }, synSay(a)) : null));
  }
  out.push(ac, el('h3', {}, '몹 도감')); if (Object.keys(state.research).length) out.push(el('p', { class: 'dim' }, `봉인할수록 연구가 쌓인다. 90초 폭주의 졸개는 ${Math.round(1 / C['rsh.count'])}마리를 하나로 센다.`));
  if (!Object.keys(state.research).length) out.push(el('p', {}, '아직 봉인한 몹이 없다. 싸움터에서 같은 몹을 여러 번 봉인하면 성질과 습성이 차례로 적힌다.'));
  out.push(...bestiary());
  return out;
}
// 키 바꾸기 카드: 동작을 누르고 새 키를 누른다. 다른 동작이 쓰던 키면 서로 맞바꾼다. 고정 키(WASD·창 키)는 못 고른다
function finishRebind(c) {
  const a = rebinding; rebinding = null;
  if (c === 'Escape') { menu.paint(); return; }
  c = norm(c); if (FIXED_KEYS.test(c)) { toast(`${codeLabel(c)} 는 바꿀 수 없는 키다`); menu.paint(); return; }
  const other = bindOf(c); if (other && other !== a) { bind[other] = bind[a]; toast(`서로 바뀌었다 — ${BIND_NAME[other]}: ${codeLabel(bind[other])}`); }   // 맞바꿈: 다른 줄이 말없이 바뀌지 않게 알린다
  bind[a] = c; try { localStorage.setItem('dungeon.keys', JSON.stringify(bind)); } catch {}
  syncKeyNames(); refreshKeys(); if (state) renderHud(true); menu.paint(); SFX.ui();
}
const PAD_NAME = { LMB: '기본 공격', RMB: '스킬 칸 1', Q: '스킬 칸 2', E: '스킬 칸 3', R: '스킬 칸 4', T: '스킬 칸 5', dodge: '구르기' };
// ───────── 메뉴 쪽(menu.js 가 그린다): 첫 화면 · 멈춤 · 설정 · 조작표 · 물음 ─────────
// 끊은 자리: 첫 화면에서 이어하기를 누르기 전에 무엇이 기다리는지 안다
const runLine = (q) => { if (q.mode !== 'rift' || !q.run) return ''; const r = q.run; return `하던 판: ${r.type || '균열'} ${r.tier}등급 · ${r.dead ? '쓰러진 자리' : !inRoom(q) || (isBoss(q) && r.phase !== 'loot') ? '싸우는 중' : r.phase === 'loot' ? (r.opened ? '상자를 연 뒤' : '보상 상자 앞') : `${Math.ceil(rushLeft(q, ctx))}초 남음`}\n`; };
const playedLine = (q) => { const sec = Math.floor((q.t || 0) * ctx.dt), h = Math.floor(sec / 3600), mi = Math.floor((sec % 3600) / 60), n = sealTotal(q), jobs = Object.values(q.jobs || {}).filter((g) => g > 0).length; return `논 시간 ${h ? h + '시간 ' : ''}${mi}분 · 봉인한 몹 ${fmt(n)} · 쓰러진 수 ${q.deaths || 0} · 연 직업 ${jobs}/${Object.keys(ctx.jobs || {}).length} · 「${ctx.C.tables.ranks[q.rank || 0]?.['칭호'] || '러너'}」`; };
const HOLD = [[false, '누르는 동안'], [true, '누를 때마다']];
const ONOFF = [[false, '끔'], [true, '켬']];
const pickRow = (name, note, get, set, opts = ONOFF) => ({ name, note, get, set, opts });
const numRow = (name, note, get, set, min, max, step = 5) => ({ name, note, get, set, min, max, step });
const optPick = (k, name, note, opts) => ({ ...pickRow(name, note, () => opt[k], (v) => setOpt(k, v), opts), def: DEF[k] }), optNum = (k, name, note, ...r) => ({ ...numRow(name, note, () => opt[k], (v) => setOpt(k, v), ...r), def: DEF[k] });
const pctRow = (name, note, get, set) => numRow(name, note, () => Math.round(get() * 100), (v) => set(v / 100), 0, 100);
// 갈래마다 되도록 한 화면에 다 보이게 나눈다. 키 스물여섯 줄이 조작 아래에 붙어 있을 때는 한참 내려야 나왔다
const OPT_TABS = ['게임', '화면', '표시', '소리', '조작', '키·단추'];
const OPT_KEYS = { 게임: ['calm', 'shake', 'coach'], 화면: ['quality', 'cap', 'fps', 'bright', 'fov', 'camC', 'camT', 'glow', 'foe'], 표시: ['ui', 'edge', 'text', 'nums', 'loot', 'hMap', 'mapN', 'mapW', 'hGoal', 'hWay', 'hMenu'], 소리: ['caps', 'mono', 'away'], 조작: ['cur', 'sensM', 'sensP', 'invY', 'walkT', 'namesT', 'swap', 'dead', 'rumble'], '키·단추': [] };
function optRows(tab) {
  const back = { name: '이 갈래를 처음 값으로', cls: 'quiet', note: `${tab} 설정만 처음 값으로 되돌린다. 진행은 그대로다.`, run: () => { for (const k of OPT_KEYS[tab]) setOpt(k, DEF[k]); if (tab === '소리') { setSfx(true); setMusic(true); setVol(1); setMusVol(1); setFxVol(1); } if (tab === '키·단추') { setPadBind(); Object.assign(bind, BIND_DEF); try { localStorage.removeItem('dungeon.keys'); } catch {} syncKeyNames(); refreshKeys(); if (state) renderHud(true); } menu.paint(); } };
  if (tab === '게임') return [
    state && pickRow('보조 모드', '받는 피해가 줄고, 쓰러질 때마다 조금씩 더 준다. 보상과 숙련은 똑같다.', () => !!state.settings.assist, (v) => act({ t: 'assist', on: v })),
    pickRow('도시에서 보는 시점', '뒤따라가기는 러너 등 뒤에서 둘러본다. 적이 몰려오는 곳은 언제나 위에서 본다.', () => view.chase.want !== false, (v) => setChase(v, true), [[true, '뒤따라가기'], [false, '위에서 보기']]),
    optPick('calm', '번쩍임 줄이기', '맞았을 때·스킬·보상의 번쩍임을 약하게 한다. 눈이 피로하거나 빛에 민감하면 켠다.'),
    optPick('shake', '화면 흔들림', '크게 터질 때 화면이 흔들린다.'),
    optPick('coach', '처음 안내', '처음 겪는 일마다 왼쪽에 짧은 안내가 한 번씩 뜬다.'), { name: '처음 안내 다시 보기', cls: 'quiet', note: '이미 본 안내도 처음처럼 다시 뜬다.', run: coachReset }, back];
  if (tab === '화면') return [
    pickRow('전체 화면', '화면을 가득 채운다. 브라우저 규칙 때문에 켤 때는 마우스나 키보드가 필요하다. (Alt + Enter)', () => !!document.fullscreenElement, () => fullscreen()),
    optPick('quality', '그림 품질', '자동은 화면이 밀리면 스스로 낮춘다. 버벅이면 가볍게로 바꾼다.', [['auto', '자동'], ['low', '가볍게'], ['mid', '보통'], ['high', '선명하게']]),
    optPick('cap', '1초에 그리는 장 수', '기기가 뜨겁거나 팬 소리가 크면 줄인다. 싸움의 빠르기는 똑같다.', [[0, '화면 그대로'], [60, '60장'], [30, '30장']]),
    optPick('fps', '초당 장면 수 보기', '왼쪽 위에 1초에 몇 장을 그리는지 보인다.'),
    optNum('bright', '밝기', '어두운 골목이 겨우 보일 만큼이 알맞다. 바꾸면 뒤 화면이 바로 바뀐다.', 60, 160),
    { ...optNum('fov', '시야각', '뒤따라가는 시점에서 한눈에 보이는 넓이. 어지러우면 넓히고, 러너를 크게 보려면 좁힌다. 싸움터는 그대로다.', 45, 80, 1), unit: '°' },
    optNum('camC', '카메라 거리 — 뒤따라가기', `러너 등 뒤로 떨어지는 거리. 그 시점에서 ${dev.pad ? '왼쪽 스틱을 눌러' : '마우스 휠로'} 바꿔도 여기 남는다.`, 60, 150), optNum('camT', '카메라 거리 — 위에서 보기', `싸움터와 도시를 위에서 볼 때의 높이. 그 시점에서 ${dev.pad ? '왼쪽 스틱을 눌러' : '마우스 휠로'} 바꿔도 여기 남는다.`, 60, 150),
    optNum('glow', '빛 번짐', '네온과 스킬의 번지는 빛.', 0, 150, 10),
    optPick('foe', '적·위험 표시 색', '적의 윤곽, 날아오는 탄, 위험한 바닥의 색. 빨강이 바닥과 잘 안 갈리면 바꾼다.', [['red', '빨강'], ['yellow', '노랑'], ['white', '하양'], ['sky', '하늘']]),
    back];
  if (tab === '표시') return [
    optPick('ui', '화면 표시 크기', '구슬·지도·창·메뉴의 크기. 자동은 큰 화면에서 저절로 키운다. 화면 밖으로 넘칠 만큼은 커지지 않는다.', [[0, '자동'], [85, '85%'], [100, '100%'], [115, '115%'], [130, '130%'], [150, '150%'], [175, '175%'], [200, '200%']]),
    optNum('edge', '안쪽으로 모으기', room() > 20 ? '구슬·지도·창을 화면 양 끝에서 가운데 쪽으로 옮긴다. 옆으로 긴 화면이나 텔레비전에서 눈을 덜 돌리게 한다.' : '지금 창은 폭이 좁아 옮길 자리가 없다. 창을 넓히면 구슬·지도·창이 가운데 쪽으로 모인다.', 0, 100, 10),
    optNum('text', '글자 크기', '창·알림·안내의 글자를 키운다.', 90, 130),
    optPick('nums', '피해 숫자', '때릴 때마다 뜨는 숫자. 맞은 피해와 봉인 글자는 꺼도 보인다.'),
    optPick('loot', '떨어진 장비 이름표', '거른 장비는 작은 점으로만 보이고 줍기 단추로도 줍지 않는다. 크롬·재료는 늘 보인다. {names} 를 누르는 동안은 모두 보인다.', [['all', '모두'], ['magic', '마법 이상'], ['rare', '희귀만'], ['up', '지금보다 나은 것']]),
    optPick('hMap', '작은 지도', '오른쪽 위 둥근 지도. 꺼도 큰 지도{map}는 열린다.'),
    optPick('mapN', '작은 지도 방향', '뒤따라가는 시점에서 지도의 위쪽을 무엇으로 할지.', [[false, '보는 쪽이 위'], [true, '북쪽이 위']]),
    optPick('mapW', '작은 지도 범위', '도시에서 작은 지도에 얼마나 넓게 보일지.', [[70, '가깝게'], [110, '보통'], [170, '넓게']]),
    optPick('hGoal', '목표 글', '작은 지도 아래에 뜨는 지금 할 일과 거리.'),
    optPick('hWay', '발밑 길 화살표', '러너 발밑에서 가까운 문 쪽을 가리킨다. 「찍은 곳만」은 큰 지도에서 직접 고른 곳만 가리킨다.', [['on', '켬'], ['mark', '찍은 곳만'], ['off', '끔']]),
    optPick('hMenu', '아래 창 단추', '화면 아래 가운데의 가방·스킬 같은 단추. 꺼도 키로 열린다. 새 물건 표시도 함께 사라진다.'),
    back];
  if (tab === '소리') return [
    pickRow('소리', '모든 소리를 한 번에 끄고 켠다. (키보드 ' + codeLabel(bind.mute) + ')', sfxOn, (v) => setSfx(v)),
    pctRow('전체 크기', '모든 소리의 크기.', sfxVol, setVol), pctRow('효과음', '때리고 맞는 소리, 단추 소리, 보상 소리.', fxVol, setFxVol),
    pctRow('음악', '싸움터의 박자와 도시의 느린 곡.', musVol, setMusVol), pickRow('음악 켜기', '싸울 때와 도시를 다닐 때 곡을 깐다.', musicOn, (v) => setMusic(v)),
    optPick('caps', '소리 자막', '몹 무리가 들어오는 소리처럼 글 없이 소리만 나는 것을 글과 화살표로 보인다. 화살표는 소리가 난 쪽이다.'), optPick('away', '다른 창에서는 끄기', '다른 프로그램이나 탭을 보는 동안 소리를 끈다.'), optPick('mono', '양쪽에 같은 소리', '한쪽 귀로 들어도 놓치지 않게 왼쪽·오른쪽 소리를 합친다.'), back];
  if (tab === '조작') return [
    optNum('sensM', '마우스 시점 감도', '뒤따라가는 시점에서 마우스로 둘러보는 빠르기.', 20, 300, 10), optNum('sensP', '컨트롤러 시점 감도', '오른쪽 스틱으로 둘러보는 빠르기.', 20, 300, 10),
    optPick('cur', '마우스 표시', '화면에서 마우스 자리를 놓치면 크게 한다. 「기본」은 컴퓨터가 쓰는 모양 그대로다.', [['mid', '보통'], ['big', '크게'], ['huge', '아주 크게'], ['sys', '기본']]),
    optPick('invY', '위아래 뒤집기', '켜면 위로 밀 때 아래를 본다.'), optNum('dead', '스틱 무시 구간', '스틱을 놓았는데 저절로 움직이면 올린다. 살짝 밀어도 움직이게 하려면 내린다.', 5, 40, 1),
    optPick('walkT', '걷기 단추', '누르고 있기 힘들면 「누를 때마다」로 바꾼다. 스틱은 살짝 기울이면 걷는다.', HOLD), optPick('namesT', '몹 이름 보기 단추', '누르고 있기 힘들면 「누를 때마다」로 바꾼다.', HOLD),
    optPick('swap', '좌우 스틱 바꾸기', '컨트롤러의 이동 스틱과 조준 스틱을 서로 바꾼다.'),
    optNum('rumble', '진동 세기', '맞을 때·봉인할 때·보상을 받을 때 떤다. 0% 면 떨지 않는다.', 0, 100, 10), back];
  const wait = (on, e) => (on ? '새 단추를 누르세요' : e);
  const binds = dev.pad ? Object.keys(PAD_NAME).map((a, i) => ({ head: i ? '' : '단추 바꾸기', name: PAD_NAME[a], cls: 'bind', note: '누르고 새 단추를 누른다. 다른 동작이 쓰던 단추면 서로 바뀐다.', value: wait(rebindPad === a, keyEl(a)), run: () => { rebindPad = rebindPad === a ? null : a; menu.paint(); } }))
    : Object.keys(BIND_DEF).map((a) => ({ name: BIND_NAME[a], cls: 'bind', note: '누르고 새 키를 누른다(Esc 취소). 마우스 휠 단추와 옆 단추도 된다. 다른 동작이 쓰던 키면 서로 바뀐다. Esc·Enter·화살표는 고정이다.', head: BIND_HEAD[a], value: wait(rebinding === a, codeLabel(bind[a])), run: () => { rebinding = rebinding === a ? null : a; menu.paint(); } }));
  return [...binds, back];
}
// 저장 칸(DGE-10)
const freeSlot = () => Array.from({ length: SLOTS }, (_, i) => i).find((i) => !stage.saves[i] && !stage.bad[i]) ?? -1;
const playedMin = (q) => { const m = Math.floor((q.t || 0) * ctx.dt / 60); return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`; };
const playedShort = (q) => `${playedMin(q)} · 「${ctx.C.tables.ranks[q.rank || 0]?.['칭호'] || '러너'}」`;
async function playSlot(i) {
  if (stage.going) return; stage.going = true;
  try { await claim(i); await readSaves(); if (!stage.saves[i]) { menu.paint(); return; } useSlot(i); state = stage.saves[i]; if (!stage.bad[i]) keepCopy(state, i); menu.close(); enterPlay(); if (stage.bad[i]) toast('마지막 저장이 깨져 있어 그 전에 이어한 때부터 잇는다', 'warn'); } finally { stage.going = false; }
}
// 새로 시작: 화면이 아는 것이 낡았을 수 있으므로(다른 창이 그 사이 채운 칸) 쓰기 바로 전에 저장을 다시 읽어, 찬 칸이면 덮어쓰지 않는다
async function stillFree(i) { await readSaves(); if (!stage.saves[i] && !stage.bad[i]) return true; SFX.no(); showTitle(); menu.push('slots'); toast(`칸 ${i + 1} 에 다른 창에서 하던 진행이 있다 — 덮어쓰지 않았다`, 'warn'); return false; }
async function newIn(i) { if (stage.going) return; stage.going = true; try { if (await stillFree(i)) { stage.pick = i; startScreen(); } } finally { stage.going = false; } }
async function startWith(f) {
  if (stage.going) return; stage.going = true;
  try {
    const i = stage.pick ?? slotNow(); if (!await stillFree(i)) return; useSlot(i); claim(i);
    try { for (const k of ['mark', 'pin']) localStorage.removeItem('dungeon.' + k + i); } catch { /* 없음 */ }
    const seed = Array.from(crypto.getRandomValues(new Uint32Array(2))).join('-'); state = newGame(seed, ctx); setMark(null); act({ t: 'pickArm', family: f }); closeCenter(); enterPlay();
  } finally { stage.going = false; }
}
// 칸을 통째로 바꾸기 전에(불러오기·되살리기·지우기) 그 칸을 하던 다른 창을 저장하고 멈추게 한 뒤 다시 읽는다 — 그 창의 다음 저장이 바꾼 것을 되덮지 않게
const holdSlot = async (i) => { await claim(i); await readSaves(); };
function saveOut(i, s = stage.saves[i]) {
  const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), a = el('a', { href: URL.createObjectURL(toFile(s)), download: `네온균열_칸${i + 1}_${d}.json` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); toast('저장 파일을 내려받았다');
}
const lose = (i) => (stage.old[i] ? ` 앞서 지운 진행(${playedShort(stage.old[i])})은 이제 되살릴 수 없다.` : '');   // 되살릴 자리는 칸마다 하나라, 밀려나는 것을 미리 말한다
// 지우거나 덮어쓰기 전 진행으로 되돌리기. 지금 것이 있으면 서로 자리를 바꾸므로 다시 누르면 돌아온다
async function saveBack(i) {
  await holdSlot(i); const s = stage.old[i], was = stage.saves[i]; if (!s || !await putSave(s, was, i)) return; if (!was) await dropOld(i);
  stage.saves[i] = s; stage.old[i] = was || null; stage.bad[i] = null; SFX.ui(); menu.back(); toast(`칸 ${i + 1} 에 되살렸다 — ${playedShort(s)}`);
}
function saveIn(i) {
  const f = el('input', { type: 'file', accept: '.json,application/json' });
  f.onchange = async () => { try { const s = readBack(await checkFile(f.files[0])), put = async () => { await holdSlot(i); const was = stage.saves[i]; if (!await putSave(s, was, i)) return; if (was) stage.old[i] = was; stage.saves[i] = s; stage.bad[i] = null; menu.show('title'); menu.push('slots'); toast(`칸 ${i + 1} 에 불러왔다`); };
    if (stage.saves[i]) menu.push('ask', { title: `칸 ${i + 1} 에 덮어쓸까요?`, text: `지금 있는 진행(${playedShort(stage.saves[i])})을 파일의 진행(${playedShort(s)})으로 바꾼다. 지금 것은 이 칸에서 되살릴 수 있다.${lose(i)}`, yes: '덮어쓰기', run: put }); else await put(); } catch (e) { SFX.no(); toast(`불러오지 못했다 — ${e.message}`); } };
  f.click();
}
// 불러온 진행이 이 게임에서 정말 돌아가는지: 새 판과 같은 모양인지 보고 몇 틱을 돌려 본다. 하나라도 어긋나면 받지 않는다
function readBack(raw) {
  try {
    if (![1, 2, 3].includes(raw.v) || raw.mode === 'start') throw 0;
    const s = { ...upgradeSave(raw, ctx), fx: [] }, base = step(newGame('확인', ctx), { t: 'pickArm', family: '날' }, ctx), kind = (v) => (Array.isArray(v) ? 'array' : typeof v);
    for (const k of Object.keys(base)) if (base[k] !== null && kind(base[k]) !== kind(s[k])) throw 0;
    for (const k of Object.keys(base.runner)) if (base.runner[k] !== null && kind(base.runner[k]) === 'number' && typeof s.runner[k] !== 'number') throw 0;
    advance(s, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }], ctx); playedLine(s);
    if (s.sets && !(Array.isArray(s.sets) && s.sets.every((q) => q === null || (q?.parts && Array.isArray(q.skills) && Object.values(q.parts).every((w) => Array.isArray(w?.chips)))))) delete s.sets;   // 세트가 이상하면 세트만 버린다
    if (s.pen && !(Number.isFinite(s.pen.n) && Number.isFinite(s.pen.walk) && Array.isArray(s.pen.on) && s.pen.on.every((id, i) => PEN_OF[id] && s.pen.on.indexOf(id) === i))) delete s.pen;   // 가두기 나무가 이상하면 그것만 버린다
    return s;
  } catch { throw new Error('이 게임에서 쓸 수 없는 저장이다'); }
}
function recordList(q) {
  const T = [...new Set(q.places.filter((p) => p.kind === 'rush').map((p) => p.tier))].sort(), n = sealTotal(q), row = (a, b) => el('div', {}, el('span', {}, a), el('b', {}, b));
  return el('div', { class: 'records' }, el('h3', {}, `${PLACE_NAME.rush} — 등급마다 가장 많이 봉인한 수`), ...T.map((t) => row(`${t}등급`, q.bests?.[t] ? `${fmt(q.bests[t])}마리` : '아직 없음')),
    el('h3', {}, `${PLACE_NAME.boss} — 등급마다 가장 빨리 이긴 시간`), ...BOSS_IDS.map((b) => { const w = q.bossWins?.[b]; return row(BOSSES[b].name, w ? Object.entries(w.best).map(([t, v]) => `${t}등급 ${secSay(v)}`).join(' · ') : '아직 없음'); }),
    el('h3', {}, '지금까지'), row('논 시간', playedMin(q)), row('봉인한 몹', fmt(n)), row('쓰러진 수', `${q.deaths || 0}`), row('연 직업', `${Object.values(q.jobs || {}).filter((g) => g > 0).length} / ${Object.keys(ctx.jobs || {}).length}`), row('알아낸 몹 성질', `${q.traitSeen.length}`), row('칭호', ctx.C.tables.ranks[q.rank || 0]?.['칭호'] || '러너'));
}
const PAGES = {
  title: { stay: true, make: () => ({
    head: el('div', { class: 'logo' }, el('small', {}, '충북혁신도시 디지털 이세계'), el('div', { class: 'title' }, 'NEON-V 균열')),
    rows: [stage.saved && { name: '이어하기', cls: 'big', note: runLine(stage.saved) + playedLine(stage.saved), run: () => playSlot(slotNow()) }, verRow(),
      { name: '새로 시작', cls: 'big', note: freeSlot() < 0 ? '저장 칸이 모두 찼다. 어느 칸에 새로 할지 고른다.' : '시작 팔 부품을 고르고 들어간다. 하던 것은 그대로 남는다.', run: () => (freeSlot() < 0 ? menu.push('slots') : newIn(freeSlot())) },
      { name: '저장 칸', cls: 'big', note: '진행을 셋까지 따로 둔다. 파일로 내보내거나 불러올 수도 있다.', run: () => menu.push('slots') },
      { name: '설정', cls: 'big', note: '글자 크기, 밝기, 소리, 시점 감도, 단추 바꾸기.', run: () => menu.push('opt') }, { name: '조작표', cls: 'big', note: '키보드·마우스와 컨트롤러 단추를 모두 본다.', run: () => menu.push('keys') },
      { name: '현실 지도로 돌아가기', cls: 'big quiet', note: '지금 혁신도시를 보는 지도로 간다.', run: goMap }] }) },
  pause: { make: () => ({ title: '일시 정지', after: el('p', { class: 'played' }, playedLine(state)),
    rows: [{ name: '이어하기', cls: 'big', note: '멈춘 자리에서 이어진다.', run: () => menu.close() }, verRow(), { name: '설정', cls: 'big', note: '글자 크기, 밝기, 소리, 시점 감도, 단추 바꾸기.', run: () => menu.push('opt') },
      { name: '조작표', cls: 'big', note: '키보드·마우스와 컨트롤러 단추를 모두 본다.', run: () => menu.push('keys') },
      { name: '기록', cls: 'big', note: '등급마다 가장 많이 봉인한 수와 지금까지 한 일.', run: () => menu.push('record') },
      { name: '사진 찍기', cls: 'big', note: '화면의 글과 표시를 감춘다. 그림 파일로 내려받을 수 있다.', run: () => { menu.close(); photo(true); } },
      { name: '지난 알림', cls: 'big', note: '놓친 알림을 다시 본다. 새것이 위에 있다.', run: () => menu.push('log') },
      canQuick() && { name: '바로 입장', cls: 'big', note: '걸어가지 않고 등급을 골라 90초 폭주나 보스전으로 들어간다(테스트 기간). 도시에서는 {quick}', run: () => { menu.close(); quickBox(); } },
      inRoom(state) && { name: '도시로 나가기', cls: 'big', note: '주운 것과 숙련은 가지고 나간다. 보상 상자는 받지 못한다.', run: () => { const go = () => { menu.close(); leaveRun(); }; if (state.run.phase === 'fight' || state.run.phase === 'pick') menu.push('ask', { title: '그만두고 나갈까요?', text: '보상 상자를 받지 못한다. 주운 것과 숙련은 그대로다.', yes: '도시로 나가기', run: go }); else go(); } },
      { name: '첫 화면으로', cls: 'big quiet', note: '저장하고 첫 화면으로 간다.', run: toTitle }, { name: '현실 지도로 가기', cls: 'big quiet', note: '저장하고 지금 혁신도시를 보는 지도로 간다. 돌아오면 이어진다.', run: goMap }] }) },
  slots: { make: () => ({ title: '저장 칸', rows: Array.from({ length: SLOTS }, (_, i) => { const q = stage.saves[i]; return { name: `칸 ${i + 1}${q && i === slotNow() ? ' · 하던 것' : ''}`, cls: 'big', value: q ? playedShort(q) : stage.bad[i] ? '읽을 수 없음' : stage.old[i] ? '비어 있음 · 되살릴 수 있음' : '비어 있음', note: q ? runLine(q) + playedLine(q) : stage.bad[i] ? '저장이 깨졌다. 저장 파일이 있으면 불러오고, 없으면 지우고 새로 한다.' : '새로 시작하거나 저장 파일을 불러온다.', run: () => menu.push('slot', i) }; }) }) },
  slot: { make: (i) => { const q = stage.saves[i]; return { title: `저장 칸 ${i + 1}`, lead: el('p', { class: 'asktext' }, q ? playedLine(q) : stage.bad[i] ? '저장이 깨져 읽을 수 없다.' : '비어 있다.'), rows: [
    q && { name: '이어하기', cls: 'big', note: '이 칸에서 이어서 한다.', run: () => playSlot(i) },
    !q && !stage.bad[i] && { name: '새로 시작', cls: 'big', note: '시작 팔 부품을 고르고 들어간다.', run: () => newIn(i) },
    stage.old[i] && { name: q ? '앞 진행과 바꾸기' : '지운 진행 되살리기', cls: 'big', note: `${playedLine(stage.old[i])}${q ? ' 지금 진행과 자리를 바꾼다. 다시 누르면 돌아온다.' : ''}`, run: () => saveBack(i) },
    q && { name: '파일로 내보내기', cls: 'big', note: '이 컴퓨터에 저장 파일을 내려받는다. 브라우저 자료를 지우거나 컴퓨터를 바꿔도 다시 불러올 수 있다.', run: () => saveOut(i) },
    { name: '파일에서 불러오기', cls: 'big', note: '내보낸 저장 파일을 이 칸에 넣는다. 파일을 고르는 창은 마우스나 키보드로만 열린다.', run: () => saveIn(i) },
    (q || stage.bad[i]) && { name: '지우기', cls: 'big warn', note: '이 칸을 비운다.', run: () => menu.push('ask', { title: `칸 ${i + 1} 을 지울까요?`, text: q ? `이 칸을 비운다. 지운 뒤에도 이 칸에서 되살릴 수 있다.${lose(i)}` : '읽을 수 없는 저장을 지운다. 되돌릴 수 없다.', yes: '지우기', run: async () => { await holdSlot(i); const q = stage.saves[i]; if (!await putSave(null, q, i)) return; if (q) stage.old[i] = q; stage.saves[i] = null; stage.bad[i] = null; menu.back(); menu.back(); toast(`칸 ${i + 1} 을 비웠다`); } }) }] }; } },
  taken: { make: () => ({ title: '다른 창에서 이어 하고 있다', lead: el('p', { class: 'asktext' }, '같은 저장 칸을 두 창에서 하면 서로 덮어쓴다. 여기 것은 저장하고 멈췄다.'), rows: [{ name: '여기서 이어 하기', cls: 'big', note: '다른 창은 저장하고 멈춘다. 그 창에서 한 만큼 이어진다.', run: () => playSlot(slotNow()) }, { name: '첫 화면', cls: 'big quiet', note: '첫 화면으로 간다.', run: () => menu.back() }] }) },
  unsaved: { make: (go) => ({ title: '저장하지 못했다', lead: el('p', { class: 'asktext' }, '브라우저 저장 공간이 찼거나 막혀 있다. 이대로 나가면 마지막으로 저장된 뒤에 한 것이 사라진다.'), rows: [
    { name: '다시 저장하고 나가기', cls: 'big', note: '공간을 비웠으면 다시 해 본다.', run: () => { menu.back(); leaveSafe(go); } },
    { name: '파일로 내보내기', cls: 'big', note: '지금까지 한 것을 파일로 내려받는다. 저장 칸의 「파일에서 불러오기」로 되돌린다.', run: () => saveOut(slotNow(), { ...structuredClone(state), fx: [] }) },
    { name: '계속하기', cls: 'big', note: '나가지 않고 이어서 한다.', run: () => menu.close() },
    { name: '저장하지 않고 나가기', cls: 'big warn', note: '마지막으로 저장된 뒤에 한 것이 사라진다.', run: () => go(false) }] }) },
  record: { make: () => ({ title: '기록', rows: [], lead: recordList(state) }) },
  opt: { tabs: OPT_TABS, make: (_, tab) => ({ title: '설정', rows: optRows(tab) }) },
  log: { make: () => ({ title: '지난 알림', rows: [], lead: el('div', { class: 'loglist' }, LOG.length ? [...LOG].reverse().map((q) => el('div', { class: q.cls }, el('small', {}, `${Math.max(0, Math.round((state.t - q.t) * ctx.dt / 60))}분 전`), el('span', {}, ...rich(q.text), q.n > 1 ? ` ×${q.n}` : ''))) : el('p', { class: 'dim' }, '아직 지나간 알림이 없다.')) }) },
  keys: { tabs: ['전체', ...GROUPS, COACH_G], make: (_, tab) => ({ title: '조작표', rows: [], lead: el('div', { class: 'keysheet' }, ...helpBody(tab, false)) }) },
  first: { done: '이대로 하기', make: () => ({ title: '처음 맞추기', lead: el('div', { class: 'first' }, el('p', { class: 'asktext' }, '눈과 귀에 맞게 맞추고 시작한다. 나중에 설정에서 언제든 바꿀 수 있다.'), shades()), rows: firstRows() }) },
  ask: { make: (q) => ({ title: q.title, lead: el('p', { class: 'asktext' }, q.text), rows: [{ name: '아니요', cls: 'big', note: '돌아간다.', run: () => menu.back() }, { name: q.yes, cls: 'big warn', note: q.text, run: q.run }] }) },
};
// 설정 값을 화면·카메라·글자에 먹인다
// 처음 맞추기: 게임을 못 볼 만큼 어둡거나 글자가 작은 채로 시작하지 않게, 많이 바꾸는 것만 모은다. 설정의 같은 줄을 그대로 쓴다
function firstRows() {
  const pick = (tab, ...names) => names.map((n) => optRows(tab).find((r) => r && r.name === n));
  return [...pick('화면', '밝기'), ...pick('표시', '화면 표시 크기', '글자 크기'), ...pick('게임', '번쩍임 줄이기'), ...pick('화면', '적·위험 표시 색'), ...pick('소리', '전체 크기').map((r) => ({ ...r, name: '소리 크기' })), { name: '이대로 하기', cls: 'big', note: '첫 화면으로 간다. 컨트롤러를 쓰려면 이어 놓고 아무 단추나 누르면 된다.', run: () => menu.back() }];
}
// 밝기를 맞추는 무늬 셋: 화면에 먹이는 밝기와 같은 셈(감마)으로 칠해, 밀대를 움직이면 바로 달라진다
function shades() { return el('div', { class: 'shades', id: 'shades' }, ...['보일락 말락', '흐리게', '또렷하게'].map((t, i) => el('span', {}, el('i', { style: 'background:' + shadeOf(i, opt.bright) }), t))); }   // 만들 때부터 칠한다: 컨트롤러로 바꿔 쥐면 쪽을 다시 그려 무늬가 까맣게 사라졌다
const shadeOf = (i, v) => { const c = Math.round(255 * [0.05, 0.14, 0.42][i] ** (100 / v)); return `rgb(${c},${c},${Math.min(255, Math.round(c * 1.25))})`; };
function paintShades(v) { document.querySelectorAll('#shades i').forEach((e, i) => { e.style.background = shadeOf(i, v); }); }
// 마우스 표시: 컴퓨터 기본 십자는 가늘어 네온 바닥과 몹 무리 속에서 놓친다. 흰 그림에 어두운 테를 둘러 어떤 바닥에서도 보이게 한다.
// 겨눔(싸움)·가리킴(창)·누를 수 있음(하늘색) 셋. 화면 표시 크기를 따라 커진다
const CURSOR = {
  aim: ['crosshair', 16, 16, '<circle cx="16" cy="16" r="9"/><path d="M16 1v8M16 23v8M1 16h8M23 16h8"/><circle cx="16" cy="16" r="1" />', '#fff'],
  arrow: ['default', 3, 3, '<path d="M3 3l8 24 4.500-10 10-4.500z" fill="#1c1246"/>', '#fff'],
  hit: ['pointer', 3, 3, '<path d="M3 3l8 24 4.500-10 10-4.500z" fill="#19f0ff"/>', '#fff'],
};
function paintCursor() {
  const k = { mid: 1, big: 1.5, huge: 2.2 }[opt.cur], px = Math.min(128, Math.round(32 * (k || 1) * UI));
  for (const [name, [base, x, y, d, c]] of Object.entries(CURSOR)) {
    const g = (w, col) => `<g fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round">${d}</g>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">${g(5, '#0a0520')}${g(2.2, c)}</svg>`;
    document.documentElement.style.setProperty('--cur-' + name, k ? `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${Math.round(x * px / 32)} ${Math.round(y * px / 32)}, ${base}` : base);
  }
}
function applyOpt(k, v) {
  const root = document.documentElement;
  if (k === 'ui' || k === 'edge') fitUi(); else if (k === 'text') root.style.setProperty('--tx', v / 100); else if (k === 'quality') view.setQuality(v); else if (k === 'bright') { view.post.bright(v / 100); paintShades(v); } else if (k === 'glow') view.post.glow(v / 100);
  else if (k === 'foe') { view.setFoe(v); root.style.setProperty('--foe', { red: '#ff3355', yellow: '#ffe600', white: '#ffffff', sky: '#5ff0ff' }[v] || '#ff3355'); } else if (k === 'mono') setMono(v); else if (k === 'away') setAway(!v || document.hasFocus()); else if (k === 'walkT') walkOn = false; else if (k === 'namesT') view.altShow = false;
  else if (k === 'fov') view.fov = v; else if (k === 'camC' || k === 'camT') view.zooms[k] = v / 100; else if (k === 'hWay') view.wayShow = v; else if (k === 'hMap' || k === 'hGoal' || k === 'hMenu') document.body.classList.toggle('no-' + k, !v); else if (k === 'cur') paintCursor(); else if (k === 'loot') view.loot0 = v; else if (k === 'mapN') view.mapN = v; else if (k === 'mapW') view.mapW = v;
  else if (k === 'calm') { view.setCalm(v); document.body.classList.toggle('calm', v); } else if (k === 'shake') view.shakeOn = v; else if (k === 'fps') { $('#fps').hidden = !v; document.body.classList.toggle('fpson', v); }
}

// ───────── 마우스를 올리면 뜨는 설명 ─────────
function tipEl(t) {
  const e = el('div', { class: 'tip' }, el('div', { class: 'hd ' + (t.cls || '') }, t.head[0], t.head[1] ? el('small', {}, t.head[1]) : null));
  const bd = el('div', { class: 'bd' });
  for (const r of t.rows) { if (!r) continue; if (r === 'sep') bd.append(el('div', { class: 'sep' })); else bd.append(el('div', { class: r[0] }, ...(typeof r[1] === 'string' ? rich(r[1]) : [r[1]]))); }
  if (bd.lastChild?.className === 'sep') bd.lastChild.remove();
  e.append(bd); return e;
}
// 설명에 나온 낱말의 뜻을 아래에 붙인다(셋까지) — 처음 보는 말 때문에 도움말을 따로 찾지 않게(CBT-10)
function wordsIn(tip, title) {
  if (!ctx) return; const text = tip.querySelector('.bd').textContent, L = Object.entries(WORDS(ctx.C)).map(([w, x]) => [w, x, text.indexOf(w)]).filter((q) => q[2] >= 0 && !title.includes(q[0])).sort((a, b) => a[2] - b[2]).slice(0, 3);
  if (L.length) tip.append(el('dl', { class: 'words' }, ...L.flatMap(([w, x]) => [el('dt', {}, w), el('dd', {}, x)])));
}
function showTip(t, anchor) {
  const tip = $('#tip'); tip.replaceChildren(...tipEl(t).childNodes); wordsIn(tip, t.head[0]); tip.hidden = false;
  const r = anchor.getBoundingClientRect(), { width: w, height: h } = tip.getBoundingClientRect();   // 배율이 든 화면 자리로 셈하고, 넣을 때 배율로 나눈다
  let x = r.left + r.width / 2 - w / 2, y = r.top - h - 8;
  if (y < 8) y = r.bottom + 8;
  // 옆 창(가방·기술) 안의 칸이면 설명은 창 바깥 화면 쪽에 칸 높이로 띄운다 — 다른 장비 칸을 덮지 않게(PoE2 와 같은 자리)
  const pk = anchor.closest('.picker'); if (pk) { const pr = pk.getBoundingClientRect(); x = pr.left - w - 10; if (x < 8) x = pr.right + 10; y = r.top + r.height / 2 - h / 2; }   // 고르는 창 옆으로: 다른 스킬을 가리지 않게
  const pn = anchor.closest('.panel'); if (anchor.id === 'gtipAt') { x = r.left + 14; if (x + w > innerWidth - 8) x = r.left - w - 170; y = r.top - h / 2; }
  if (pn) { const pr = pn.getBoundingClientRect(); x = pn.classList.contains('right') ? pr.left - w - 10 : pr.right + 10; y = r.top + r.height / 2 - h / 2; }
  x = Math.max(8, Math.min(innerWidth - w - 8, x)); y = Math.max(8, Math.min(innerHeight - h - 8, y)); tip.style.left = x / UI + 'px'; tip.style.top = y / UI + 'px';
  // 지금 낀 것을 바로 옆에 나란히 — 하나씩 번갈아 보며 외우지 않게. 자리가 없으면 띄우지 않는다
  const c = $('#tip2'); c.hidden = !t.cmp; if (!t.cmp) return;
  c.replaceChildren(el('em', {}, t.cmp.mark), ...tipEl({ ...t.cmp, rows: t.cmp.rows.filter((r) => !(Array.isArray(r) && /강화 비용|\{lock\}/.test(r[1]))) }).childNodes);
  const { width: cw, height: ch } = c.getBoundingClientRect(), left = pn?.classList.contains('right') || x + w + cw + 12 > innerWidth, cx = left ? x - cw - 8 : x + w + 8;
  if (cx < 8) { c.hidden = true; return; } c.style.left = cx / UI + 'px'; c.style.top = Math.max(8, Math.min(innerHeight - ch - 8, y)) / UI + 'px';
}
function hideTip() { $('#tip').hidden = $('#tip2').hidden = true; }
