// 메뉴 — 첫 화면, 멈춤 메뉴, 설정, 물음 창을 한 가지 모양과 한 가지 조작으로 보여 준다.
// 존재 이유: 설정이 한 줄로 길게 늘어선 창이라 패드로 다루기 어려웠고, 새로 시작을 물을 때는 브라우저 창이 떠서 패드로 답할 수 없었다
//   (사용자 2026-12-23 "일반 게임이란 AAA게임을 뜻한다"). 어디서나 위아래로 줄을 고르고, 좌우로 값을 바꾸고, 확인·뒤로 두 단추로 끝난다.
// 쪽(page)이 무엇을 담는지는 main.js 가 준다. 여기는 그리기와 줄 오가기만 한다.
// 바뀌는 정보: 지금 열린 쪽의 쌓임(stack)과 고른 줄. 저장하지 않는다.
import { rich } from './keys.js';

const mk = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };
let pages = {}, stack = [], box = null, rows = [], sound = () => {}, changed = () => {};
const top = () => stack[stack.length - 1];

export const menu = {
  setup(p, onSound, onChange) { pages = p; sound = onSound; changed = onChange; box = mk('div'); box.id = 'menu'; box.hidden = true; document.body.append(box); },
  get on() { return stack.length > 0; },
  get page() { return top()?.id; },
  has(id) { return stack.some((s) => s.id === id); },
  show(id, arg) { stack = [{ id, arg, at: 0, tab: 0 }]; this.paint(); changed(); },
  push(id, arg) { stack.push({ id, arg, at: 0, tab: 0 }); sound('ok'); this.paint(); changed(); },
  back() { const s = top(); if (!s) return; if (pages[s.id].stay) return; sound('back'); stack.pop(); this.paint(); changed(); },
  close() { if (!stack.length) return; stack = []; this.paint(); changed(); },
  // 위아래는 줄, 좌우는 값(값이 없는 줄에서는 아무 일도 없다)
  nav(dx, dy) {
    const s = top(); if (!s) return;
    if (dy) { const n = rows.length; if (!n) return void (box.querySelector('.mbody').scrollTop += dy * 160); s.at = (s.at + dy + n) % n; focus(); sound('move'); } else if (dx) step(rows[s.at], dx);
  },
  ok() { const r = rows[top()?.at]; if (!r) return; if (r.run) { sound('ok'); r.run(); } else if (pages[top().id].done) this.back(); else if (r.opts) step(r, 1, true); },
  undo() { const r = rows[top()?.at]; if (off(r)) { r.set(r.def); if (r.el.isConnected) show(r); sound('back'); } },   // 고른 줄만 처음 값으로
  tab(d) { const s = top(), n = pages[s?.id]?.tabs?.length; if (!n) return; s.tab = (s.tab + d + n) % n; s.at = 0; sound('move'); this.paint(); },
  scroll(px) { const b = box?.querySelector('.mbody'); if (b) b.scrollTop += px; },
  get legend() { const s = top(), p = s && pages[s.id]; if (!p) return ''; const r = rows[s.at], b = box.querySelector('.mbody'); return [r ? (r.run ? '{ok} 고르기' : '{lr} 값 바꾸기' + (p.done ? ' · {ok} ' + p.done : '')) : b && b.scrollHeight > b.clientHeight + 2 && '{ud} 굴리기', !p.stay && !p.done && '{back} 뒤로', p.tabs && '{tabL}{tabR} 갈래'].filter(Boolean).join(' · '); },   // 지금 고른 줄에서 되는 것만
  paint() {
    const s = top(); box.hidden = !s; box.className = s ? 'mpage p-' + s.id : ''; if (!s) { rows = []; box.replaceChildren(); return; }
    const p = pages[s.id], v = p.make(s.arg, p.tabs?.[s.tab]), keep = box.querySelector('.mbody')?.scrollTop || 0, same = box.dataset.k === s.id + s.tab; box.dataset.k = s.id + s.tab;
    rows = v.rows.filter(Boolean); s.at = Math.max(0, Math.min(rows.length - 1, s.at));
    const tabs = p.tabs && mk('div', 'mtabs', ...p.tabs.map((t, i) => { const b = mk('button', i === s.tab ? 'on' : '', t); b.onclick = () => { s.tab = i; s.at = 0; sound('move'); this.paint(); }; return b; }));
    const body = mk('div', 'mbody', v.lead || null, mk('div', 'mrows', ...rows.flatMap((r, i) => [r.head ? mk('div', 'mhead', r.head) : null, draw(r, i)])), v.after || null);
    box.replaceChildren(mk('div', 'mwin', v.head || mk('h2', '', v.title), tabs || null, body, mk('p', 'mnote')));
    body.scrollTop = same ? keep : 0; focus(!same); body.onscroll = () => more(body); new ResizeObserver(() => more(body)).observe(body); more(body);
  },
};

// 위아래로 더 있으면 그쪽 끝을 흐리게 하고, 아래로 더 있을 때는 화살표를 둔다 — 줄이 화면에서 끊긴 자리와 끝을 구별하게
function more(b) { b.classList.toggle('up', b.scrollTop > 4); b.classList.toggle('dn', b.scrollTop + b.clientHeight < b.scrollHeight - 4); }
function focus(quiet) {
  const s = top(); if (!s) return;
  rows.forEach((r, i) => r.el.classList.toggle('at', i === s.at)); const r = rows[s.at]; say(r);
  if (r && !quiet) r.el.scrollIntoView({ block: 'nearest' });
}
// 처음 값(def)이 있는 줄은 값을 바꾸면 점이 붙고, 아래 설명에 처음 값과 되돌리는 키가 나온다 — 무엇을 건드렸는지 찾아 헤매지 않게
const off = (r) => r?.def !== undefined && r.get() !== r.def, word = (r, v) => (r.opts ? (r.opts.find((o) => o[0] === v) || r.opts[0])[1] : v + (r.unit || '%'));
function say(r) { box.querySelector('.mnote').replaceChildren(...rich((r?.note || '') + (off(r) ? ` (처음 값: ${word(r, r.def)} · {undo} 되돌리기)` : ''))); }
function draw(r, i) {
  const e = r.el = mk(r.run ? 'button' : 'div', 'mrow' + (r.cls ? ' ' + r.cls : ''), mk('span', 'mname', r.name)); r.i = i;
  // 마우스가 정말 움직였을 때만 고른다 — 가만있는 마우스 밑에 메뉴가 뜨면 엉뚱한 줄이 골라져 Enter 로 이어 할 수 없었다
  const here = () => { if (document.body.classList.contains('pad')) return; const s = top(); if (s.at !== i) { s.at = i; focus(true); sound('move'); } };
  e.addEventListener('pointermove', (ev) => { if (ev.movementX || ev.movementY) here(); }); e.addEventListener('pointerdown', here);
  if (r.run) { if (r.value !== undefined) e.append(mk('span', 'mval', r.value)); e.onclick = () => { top().at = i; sound('ok'); r.run(); }; return e; }
  if (r.opts) {
    const b = (t, d) => { const q = mk('button', 'marr', t); q.tabIndex = -1; q.setAttribute('aria-label', r.name + (d < 0 ? ' 이전' : ' 다음')); q.onclick = () => step(r, d, true); return q; };
    r.out = mk('span', 'mpick'); e.append(mk('span', 'mctl', b('‹', -1), r.out, b('›', 1)));
  } else {
    const q = r.range = mk('input'); q.type = 'range'; q.min = r.min; q.max = r.max; q.step = r.step; q.tabIndex = -1; q.setAttribute('aria-label', r.name); r.out = mk('span', 'mpct');
    q.oninput = () => { r.set(+q.value); show(r); }; q.onchange = () => sound('move'); e.append(mk('span', 'mctl', q, r.out));
  }
  show(r); return e;
}
function show(r) {
  const v = r.get(); r.el.classList.toggle('off', off(r)); if (rows[top()?.at] === r && box.querySelector('.mnote')) say(r); if (r.opts) { r.out.textContent = word(r, v); return; }
  r.range.value = v; r.range.style.setProperty('--v', ((v - r.min) / (r.max - r.min)) * 100 + '%'); r.out.textContent = v + (r.unit || '%');
}
function step(r, d, wrap) {
  if (!r || r.run) return; const v = r.get();
  if (r.opts) { const n = r.opts.length, i = r.opts.findIndex((o) => o[0] === v), j = n === 2 || wrap ? (i + d + n) % n : Math.max(0, Math.min(n - 1, i + d)); if (j === i) return; r.set(r.opts[j][0]); } else { const w = Math.max(r.min, Math.min(r.max, v + d * r.step)); if (w === v) return; r.set(w); }
  show(r); sound('move');
}
