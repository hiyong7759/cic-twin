// 던전 게임 모드 입구 — 불러오기, 고정 틱 돌리기, 손가락 스틱, 화면 위 글·메뉴, 저장.
// 존재 이유: 플레이어가 휴대폰 세로 화면에서 한 손으로 도시를 걷고 균열을 정리하게 한다.
//   규칙은 engine/(순수 함수)에만 있고, 여기는 입력을 행동으로 넘기고 결과를 보여 준다(DGE-01, DGE-07).
//   지도 모드(web/main.js 등)의 상태·함수는 부르지 않는다(DG-04).
import { makeCtx, newGame, step, advance, maxHp, armAttr, skillDamage, skillCd, emergeProgress, upgradeCost, xpNeed } from './engine/game.js';
import { FAMILIES, PART_NAME, ATTRS, HABIT, TRAIT_ATTR } from './engine/data.js';
import { View } from './view.js';
import { loadSave, writeSave, clearSave } from './store.js';

const $ = (q) => document.querySelector(q);
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'on') e.addEventListener('click', v); else if (k === 'class') e.className = v; else if (v !== undefined && v !== false) e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null) e.append(c); return e; };
const FAM_NOTE = { 날: '재사용 시간 짧음', 충격: '피해 큼·재사용 김', 사출: '사거리 김·피해 조금 작음', 장치: '지속 시간 김' };   // GER-03 표 풀이
const fmt = (n) => (Math.round(n * 10) / 10).toString();

let ctx, view, state, prevPos = new Map(), acc = 0, last = performance.now(), saveAt = 0;
const stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 }, keys = new Set();

boot().catch((e) => { $('#msg').textContent = '불러오지 못했습니다: ' + (e?.message || e); console.error(e); });

async function boot() {
  const [coef, city] = await Promise.all([fetch('./data/coef.json').then((r) => r.json()), fetch('./data/city.json').then((r) => r.json())]);
  ctx = makeCtx(coef, city);
  view = new View($('#view'));
  window.__dungeon = { get state() { return state; }, ctx, view, act, patch: (fn) => { state = fn(structuredClone(state)); renderHud(true); } };   // 화면 검사(playwright)용 엿보기·자리 옮기기(혼자 하는 게임이라 막을 것이 없음)
  await view.load('./', (u, a, b) => { $('#msg').textContent = `불러오는 중… ${u} ${b ? Math.round(a / b * 100) + '%' : ''}`; });
  $('#msg').hidden = true;
  const saved = await loadSave();
  if (saved?.state?.v === 1 && saved.state.mode !== 'start') { state = saved.state; enterPlay(); }
  else startScreen();
  bindInput();
  requestAnimationFrame(frame);
}

// 처음 시작(흐름 1~3): 팔 부품 하나를 고른다(SKL-14)
function startScreen() {
  state = null;
  $('#hud').hidden = true;
  sheet(el('div', { class: 'title' }, 'NEON-V 균열'),
    el('p', {}, '디지털 이세계의 혁신도시. 균열을 찾아 봉인한다. 손가락을 댄 자리에 스틱이 생기고, 공격은 저절로 나간다.'),
    el('h2', {}, '시작 팔 부품 고르기'),
    el('p', {}, '영향은 초반뿐이다. 나중에 갈아 끼울 수 있다.'),
    el('div', { class: 'row' }, FAMILIES.map((f) => el('button', { class: 'primary', on: () => { const seed = Array.from(crypto.getRandomValues(new Uint32Array(2))).join('-'); state = newGame(seed, ctx); act({ t: 'pickArm', family: f }); closeSheet(); enterPlay(); } }, `${f} · ${FAM_NOTE[f]}`))));
}
function enterPlay() { $('#hud').hidden = false; prevPos = new Map(); renderHud(true); if (state.run?.dead) deathSheet(); else if (state.run?.phase === 'done') clearSheet(state.run.reward); }

// 한 번 행동은 규칙부 step 으로(DGE-04)
function act(a) {
  if (!state) return;
  state = step(state, a, ctx);
  handleFx(state.fx);
  renderHud(true);
  writeSave(state);
}

// ───────── 고정 틱(CBT-07): 화면 프레임과 따로 tick_ms 마다 ─────────
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (state && state.mode !== 'start' && $('#menu').hidden) {
    acc += dt;
    const T = ctx.dt; let n = 0;
    const sticks = [];
    while (acc >= T && n < 5) { acc -= T; n++; sticks.push(curStick()); }
    if (n) {
      prevPos = snapshot(state);
      const before = state;
      state = advance(state, sticks, ctx);
      handleFx(state.fx, before);
      renderHud(false);
      if (now > saveAt) { saveAt = now + 5000; writeSave(state); }
    }
  }
  view.render(state, prevPos, ctx, Math.min(1, acc / ctx.dt), dt);
  requestAnimationFrame(frame);
}
function snapshot(s) {
  const m = new Map(); if (!s?.runner) return m;
  const rift = s.mode === 'rift';
  m.set('runner', { x: s.runner.x, y: s.runner.y, rift });
  for (const o of rift ? s.cb.mobs : s.fieldMobs.flatMap((g) => g.mobs)) m.set(o.id, { x: o.x, y: o.y, rift });
  return m;
}
function curStick() {
  if (stick.id !== null) return { x: stick.x, y: stick.y };
  let x = 0, y = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
  const l = Math.hypot(x, y); return l ? { x: x / l, y: y / l } : { x: 0, y: 0 };
}

// ───────── 손가락 스틱(FLD-02): 댄 자리에 생기고, 기울인 만큼 빠르게 ─────────
function bindInput() {
  const cv = $('#view'), st = $('#stick'), knob = st.querySelector('i'), R = 50;
  cv.addEventListener('pointerdown', (e) => {
    if (stick.id !== null) return;
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
    st.hidden = false; st.style.left = e.clientX + 'px'; st.style.top = e.clientY + 'px'; knob.style.transform = '';
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const p = Math.min(1, l / R);
    stick.x = l ? (dx / Math.min(l, R)) * p : 0; stick.y = l ? (-dy / Math.min(l, R)) * p : 0;   // 화면 위 = 북쪽
  });
  const up = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; st.hidden = true; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  addEventListener('keydown', (e) => keys.add(e.code));
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  $('#menuBtn').addEventListener('click', () => openMenu('skill'));
}

// ───────── 틱 결과(fx) → 화면 위 글·알림 ─────────
function handleFx(fx) {
  if (!fx?.length) return;
  view.pushFx(fx);
  for (const f of fx) {
    switch (f.k) {
      case 'hit': if (f.react) num(f.x, f.y, f.react, 'react'); else if (Math.random() < 0.5) num(f.x, f.y, f.v, '', f.attr); break;
      case 'hurt': num(state.runner.x, state.runner.y, '-' + Math.max(1, Math.round(f.v)), 'hurt'); break;
      case 'reveal': toast(`성질 알아냄: ${f.kind} — ${f.trait}(${TRAIT_ATTR[f.trait]}이 잘 듣는다)`); break;
      case 'newSkill': toast(`새 스킬: ${f.id} — 장착 칸이 비면 저절로 장착`, 'mag'); break;
      case 'level': toast(`${f.id} 숙련 ${f.level}단계`); break;
      case 'knowledge': toast(`${f.attr} 지식 ${f.n}개`); break;
      case 'principle': toast(`${f.attr} — 시너지 준비됨`, 'mag'); break;
      case 'survey': toast(`조사 ${f.grade}: ${f.attr} ${f.know ? '지식 하나' : '조각 ' + f.pieces}${f.mat ? ' · 재료 ' + f.mat : ''}`); break;
      case 'aggro': toast('몹 무리가 알아챘다 — 싸우거나 도망치기'); break;
      case 'leash': toast('따돌렸다 — 무리가 자리로 돌아간다'); break;
      case 'fieldClear': toast(`무리 정리 · 크롬 +${fmt(f.credit)}`); break;
      case 'research': toast(f.stage === 2 ? `연구 2단계: ${f.kind} — ${f.habit}` : `연구 ${f.stage}단계: ${f.kind}`); break;
      case 'wave': toast(`졸개 무리 ${f.n}/${f.of}`); break;
      case 'elite': toast(`엘리트 — ${f.type}`, 'mag'); break;
      case 'boss': toast(`보스 — ${f.pats.join('·')}`, 'mag'); break;
      case 'phase2': toast(`보스 2단계${f.pat ? ' — ' + f.pat + ' 더함' : ''}`, 'mag'); break;
      case 'dodge': num(state.runner.x, state.runner.y, '피함', 'react'); break;
      case 'deny': toast(f.why); break;
      case 'dead': if (f.mode === 'rift') deathSheet(); else toast('쓰러졌다 — 가진 것은 그대로, 가까운 안전한 곳에서 다시', 'mag'); break;
      case 'clear': clearSheet(f); break;
      case 'upgrade': toast('강화 +' + f.up); break;
    }
  }
}
function num(x, y, text, cls = '', attr) {
  const box = $('#nums'); if (box.childElementCount > 40) return;
  const [sx, sy, ok] = view.toScreen(x, y, 1.8); if (!ok) return;
  const e = el('span', { class: cls + (attr ? ' a-' + attr : '') }, String(text));
  e.style.left = sx + (Math.random() * 20 - 10) + 'px'; e.style.top = sy + 'px';
  box.append(e); setTimeout(() => e.remove(), 700);
}
function toast(text, cls = '') { const b = $('#toasts'); while (b.childElementCount > 3) b.firstChild.remove(); const e = el('div', { class: cls }, text); b.append(e); setTimeout(() => e.remove(), 2600); }

// ───────── 위 띠(체력·스킬·판 진행·균열 입구) ─────────
let hudKey = '';
function renderHud(force) {
  if (!state?.runner) return;
  const R = state.runner, mh = maxHp(state, ctx);
  $('#hpFill').style.width = Math.max(0, R.hp / mh * 100) + '%';
  $('#hpText').textContent = `${Math.max(0, Math.ceil(R.hp))}/${Math.round(mh)}`;
  const st = []; if (R.st.wet > 0) st.push('젖음'); if (R.st.shock > 0) st.push('감전'); if (R.st.heat > 0) st.push('과열 ' + Math.round(R.st.heat)); if (R.st.off > 0) st.push('꺼짐'); if (R.st.inf > 0) st.push('감염');
  $('#status').textContent = st.join(' · ');
  const busy = state.mode === 'rift' || state.fieldMobs.some((g) => g.chasing);
  $('#menuBtn').disabled = busy;                       // 쫓기는 동안·판 안에서는 장착 변경 못 함(FLD-04, RFT-07)
  // 스킬 칸: 기본 공격 + 장착(재사용 시간 차오름)
  const ids = ['기본 공격', ...state.equipped];
  const key = ids.join('|') + Object.values(state.skills).map((s) => s.level).join(',');
  if (force || key !== hudKey) {
    hudKey = key;
    $('#skillRow').replaceChildren(...ids.map((id) => el('div', { class: 'sk', 'data-id': id }, el('i'), el('b', {}, id === '기본 공격' ? '' : String(state.skills[id]?.level ?? 0)), id === '기본 공격' ? '기본' : id)));
  }
  for (const e of $('#skillRow').children) {
    const id = e.dataset.id, cd = R.cds[id] || 0, full = skillCd(state, ctx, id) / ctx.dt;
    e.querySelector('i').style.height = Math.max(0, Math.min(1, cd / full)) * 100 + '%';
  }
  // 판 진행
  const rb = $('#runBar');
  if (state.mode === 'rift') {
    rb.hidden = false; const r = state.run;
    $('#runText').textContent = `${r.type} · ${r.tier}등급 · ` + (r.phase === 'boss' ? '보스' : r.phase === 'elite' ? '엘리트' : r.wave < ctx.C['rft.waves'] ? `졸개 무리 ${Math.min(r.wave + 1, ctx.C['rft.waves'])}/${ctx.C['rft.waves']}` : '엘리트 준비') + ` · 남은 몹 ${state.cb.mobs.filter((m) => !m.weak).length}`;
    const boss = state.cb.mobs.find((m) => m.boss);
    $('#bossBar').hidden = !boss;
    if (boss) { $('#bossFill').style.width = boss.hp / boss.max * 100 + '%'; $('#bossBar .phase').style.left = ctx.C['cbt.boss_phase_at'] * 100 + '%'; }
  } else rb.hidden = true;
  // 균열 입구에 닿으면 등급 고르기(RFT-03)
  const near = state.mode === 'field' ? state.rifts.find((r) => Math.hypot(r.x - R.x, r.y - R.y) <= ctx.C['rft.enter_r'] * 2) : null;
  if (near && $('#sheet').hidden) riftSheet(near);
  if (!near && $('#sheet').dataset.kind === 'rift') closeSheet();
  const hint = $('#riftNear');
  const rr = state.mode === 'field' && state.rifts.length ? state.rifts.reduce((a, r) => (Math.hypot(r.x - R.x, r.y - R.y) < Math.hypot(a.x - R.x, a.y - R.y) ? r : a)) : null;
  hint.hidden = !rr; if (rr) hint.textContent = `탐지: 가장 가까운 균열 ${Math.round(Math.hypot(rr.x - R.x, rr.y - R.y))} m`;
}

// ───────── 아래 판(입구·죽음·정리) ─────────
function sheet(...kids) { const s = $('#sheet'); s.replaceChildren(...kids); s.hidden = false; s.dataset.kind = ''; return s; }
function closeSheet() { const s = $('#sheet'); s.hidden = true; s.dataset.kind = ''; }
function riftSheet(r) {
  const tiers = []; for (let t = r.tiers[0]; t <= r.tiers[1]; t++) tiers.push(t);
  const s = sheet(el('h2', {}, `균열 — ${r.type}`),
    el('p', {}, `속성 ${r.attr || '섞임'} · 몹 성질 ${r.trait ? (state.traitSeen.some((k) => k.startsWith(r.trait)) ? r.trait : '?') : '섞임'}. 들어가면 나올 때까지 장착·부품을 바꿀 수 없다.`),
    el('div', { class: 'row' }, tiers.map((t) => el('button', { class: 'primary', disabled: t > state.openTier, on: () => { closeSheet(); act({ t: 'enter', rift: r.id, tier: t }); } }, t > state.openTier ? `🔒 ${t}등급` : `${t}등급 들어가기`))));
  s.dataset.kind = 'rift';
}
function deathSheet() {
  const r = state.run;
  sheet(el('h2', {}, '쓰러졌다'), el('p', {}, '가진 것(장비·재료·지식·숙련·재화·행동 수치)은 그대로다. 이 판의 보상만 없다.'),
    el('div', { class: 'row' },
      r.atBoss ? el('button', { class: 'primary', on: () => { closeSheet(); act({ t: 'retryBoss' }); } }, '보스 앞에서 다시') : null,
      el('button', { on: () => { closeSheet(); act({ t: 'restart' }); } }, '처음부터'),
      el('button', { on: () => { closeSheet(); act({ t: 'leave' }); } }, '나가기')));
}
function clearSheet(rw) {
  if (!rw) return;
  const item = rw.item ? (rw.item.kind === 'chip' ? `속성 칩 — ${rw.item.attr} (등급 ${rw.item.grade + 1})` : `개조 부품 — ${PART_NAME[rw.item.slot]}${rw.item.family ? ' ' + rw.item.family : ''} (등급 ${rw.item.grade + 1})`) : '장비 없음';
  sheet(el('h2', {}, '봉인 완료 — 보스 상자'), el('p', {}, `걸린 시간 ${fmt(rw.minutes)}분`),
    el('div', { class: 'card' }, el('div', {}, `크롬 +${rw.credit}`), el('div', {}, `${rw.attr} 재료 +${rw.mat}`), el('div', {}, item), rw.opened ? el('div', { class: 'a-전기' }, `${rw.opened}등급 균열이 열렸다`) : null),
    el('div', { class: 'row' }, el('button', { class: 'primary', on: () => { closeSheet(); act({ t: 'leave' }); } }, '나가기')));
}

// ───────── 판 밖 메뉴: 스킬·장비·칩·지식·설정 ─────────
function openMenu(tab) {
  if (state.mode !== 'field' || state.fieldMobs.some((g) => g.chasing)) return;
  const m = $('#menu'); m.hidden = false;
  const tabs = { skill: '스킬', gear: '장비', chip: '속성 칩', know: '지식·도감', set: '설정' };
  const body = { skill: skillTab, gear: gearTab, chip: chipTab, know: knowTab, set: setTab }[tab]();
  m.replaceChildren(el('div', { class: 'row' }, el('h2', { style: 'flex:1' }, '메뉴'), el('button', { on: () => { m.hidden = true; renderHud(true); } }, '닫기')),
    el('div', { class: 'tabs' }, Object.entries(tabs).map(([k, v]) => el('button', { 'aria-pressed': String(k === tab), on: () => openMenu(k) }, v))), ...body);
}
const bar = (v) => el('div', { class: 'bar' }, (() => { const i = el('i'); i.style.width = Math.max(0, Math.min(1, v)) * 100 + '%'; return i; })());
// 스킬: 장착(SKL-09)과 모든 스킬의 생기는 조건·진행 막대(SKL-02, DG-06)
function skillTab() {
  const prog = emergeProgress(state, ctx), out = [el('p', {}, `장착 ${state.equipped.length}/${ctx.C['skl.slots']} — 장착한 스킬만 저절로 나간다. 기본 공격(팔 부품)은 늘 나간다.`)];
  for (const [id, p] of Object.entries(prog)) {
    const sk = state.skills[id], eq = state.equipped.includes(id);
    out.push(el('div', { class: 'card' },
      el('div', { class: 'row' }, el('span', { class: 't', style: 'flex:1' }, id), sk ? el('span', { class: 'tag' }, `숙련 ${sk.level}단계`) : el('span', { class: 'tag' }, '아직 없음'),
        sk ? el('button', { class: eq ? 'primary' : '', on: () => { const list = eq ? state.equipped.filter((x) => x !== id) : [...state.equipped, id]; act({ t: 'equip', slots: list }); openMenu('skill'); }, disabled: !eq && state.equipped.length >= ctx.C['skl.slots'] }, eq ? '장착됨' : '장착') : null),
      sk ? el('div', {}, el('p', {}, `피해 ${fmt(skillDamage(state, ctx, id))} · 재사용 ${fmt(skillCd(state, ctx, id))}초 · 다음 단계까지 ${Math.round(xpNeed(ctx, sk.level) - sk.xp)}`), bar(sk.xp / xpNeed(ctx, sk.level)))
        : el('div', {}, el('p', {}, `생기는 조건: ${p.from} ${Math.floor(p.value)}/${p.need}`), bar(p.value / p.need))));
  }
  return out;
}
// 장비: 부위 셋 + 가방, 끼우기(GER-01), 강화(GER-08)
function gearTab() {
  const out = [el('p', {}, `크롬 ${Math.floor(state.credit)} · 재료 ${ATTRS.map((a) => `${a} ${Math.floor(state.materials[a] || 0)}`).join(' · ')}`)];
  const card = (p, fitted) => {
    const cost = upgradeCost(state, ctx, p);
    return el('div', { class: 'card' },
      el('div', { class: 't' }, `${PART_NAME[p.slot]}${p.family ? ' · ' + p.family : ''} · 등급 ${p.grade + 1} · 강화 +${p.up}`),
      el('p', {}, p.slot === 'arm' ? `강도 ${fmt(ctx.C['ger.base_power']['팔'] * ctx.C['ger.grades'][p.grade] * (1 + ctx.C['ger.upgrade_step'] * p.up))} · ${FAM_NOTE[p.family]}` : p.slot === 'skin' ? `최대 체력 +${fmt(ctx.C['ger.base_power']['피부·골격'] * ctx.C['ger.grades'][p.grade] * (1 + ctx.C['ger.upgrade_step'] * p.up) * ctx.C['ger.armor_hp'])}` : '칩을 꽂으면 그 속성을 키운다'),
      el('div', { class: 'row' },
        fitted ? el('span', { class: 'tag' }, '끼움') : el('button', { class: 'primary', on: () => { act({ t: 'fit', item: p.id }); openMenu('gear'); } }, '끼우기'),
        el('button', { disabled: p.up >= ctx.C['ger.max_upgrade'], on: () => { act({ t: 'upgrade', item: p.id }); openMenu('gear'); } }, p.up >= ctx.C['ger.max_upgrade'] ? '최대 강화' : `강화 (크롬 ${cost.credit} · 재료 ${cost.mat})`)));
  };
  for (const k of ['arm', 'skin', 'nerve']) if (state.gear[k]) out.push(card(state.gear[k], true));
  if (state.gear.bag.length) { out.push(el('h2', {}, '가방')); for (const p of state.gear.bag) out.push(card(p, false)); }
  out.push(el('p', {}, '강화는 실패하지 않는다. 장비는 균열 보스 상자에서 나온다.'));
  return out;
}
// 속성 칩: 팔(공격)·피부·골격(막기)·신경(키우기)에 꽂기(GER-13)
function chipTab() {
  const where = (c) => ['arm', 'skin', 'nerve'].find((k) => state.gear[k]?.chips.includes(c.id));
  const out = [el('p', {}, '팔에 꽂으면 스킬이 그 속성으로 나간다. 피부·골격은 막기(절연·방수·냉각·방화벽), 신경은 그 속성 효과를 키운다. 판 밖에서 비용 없이 바꾼다.')];
  if (!state.chips.length) out.push(el('p', {}, '아직 칩이 없다. 균열 보스 상자에서 나온다.'));
  for (const c of state.chips) {
    const w = where(c);
    out.push(el('div', { class: 'card' }, el('div', { class: 't a-' + c.attr }, `${c.attr} 칩 · 등급 ${c.grade + 1}${w ? ' · ' + PART_NAME[w] + '에 꽂힘' : ''}`),
      el('div', { class: 'row' }, ['arm', 'skin', 'nerve'].map((k) => el('button', { class: w === k ? 'primary' : '', on: () => { act({ t: 'plug', chip: w === k ? null : c.id, part: k }); openMenu('chip'); } }, w === k ? `${PART_NAME[k]}에서 빼기` : `${PART_NAME[k]}에 꽂기`)))));
  }
  return out;
}
// 지식·도감: 속성별 지식·조각·「시너지 준비됨」(KNW-03, 05, 08), 몹 도감(KNW-06, 07)
function knowTab() {
  const C = ctx.C, out = [el('h2', {}, '지식')];
  for (const a of ATTRS) {
    const n = state.knowledge.filter((k) => k.startsWith(a + '#')).length;
    out.push(el('div', { class: 'card' }, el('div', { class: 't a-' + a }, `${a} — 지식 ${n}/${C['knw.per_attr']}${n >= C['knw.principle_n'] ? ' · 시너지 준비됨' : ''}`),
      el('p', {}, `조각 ${state.pieces[a] || 0}/${C['knw.pieces']}${n ? ` · ${a} 스킬 위력 ×${C['knw.bonus']}` : ''}`), bar((state.pieces[a] || 0) / C['knw.pieces'])));
  }
  out.push(el('h2', {}, '몹 도감'));
  const kinds = Object.keys(state.research).sort();
  if (!kinds.length) out.push(el('p', {}, '아직 정리한 몹이 없다.'));
  for (const k of kinds) {
    const n = state.research[k], st = C['knw.research'], stage = st.filter((x) => n >= x).length, seen = state.traitSeen.includes(k);
    const type = k.split(' ').pop();
    out.push(el('div', { class: 'card' }, el('div', { class: 't' }, seen ? k : '? ' + type), el('p', {}, `연구 ${stage}단계 · 정리 ${n}${stage < 3 ? ` · 다음 단계까지 ${st[stage] - n}` : ''}${stage >= 2 ? ' · ' + (HABIT[type] || '') : ''}`), bar(stage < 3 ? n / st[stage] : 1)));
  }
  return out;
}
function setTab() {
  return [el('div', { class: 'card' }, el('div', { class: 't' }, '보조 모드'), el('p', {}, '받는 피해가 줄고, 쓰러질 때마다 조금씩 더 준다. 보상·숙련은 똑같다.'),
    el('button', { class: state.settings.assist ? 'primary' : '', on: () => { act({ t: 'assist', on: !state.settings.assist }); openMenu('set'); } }, state.settings.assist ? '켜짐' : '꺼짐')),
  el('div', { class: 'card' }, el('div', { class: 't' }, '새로 시작'), el('p', {}, '이 브라우저에 저장된 진행을 지우고 처음부터 한다.'),
    el('button', { on: async () => { if (!confirm('저장된 진행을 지우고 처음부터 할까요?')) return; await clearSave(); $('#menu').hidden = true; startScreen(); } }, '지우고 처음부터')),
  el('p', {}, '저장은 이 브라우저 안에만 한다. 서버로 보내지 않는다.')];
}
