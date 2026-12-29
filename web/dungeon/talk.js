// 동네 사람 말풍선(FLD-13): 할 말이 있는 사람 머리 위에만 「…」이 뜨고, 그 사람을 잠깐 바라보면 말풍선으로 말한다.
// 존재 이유: 말을 걸기 전에 누가 나에게 쓸모 있는 말을 할지 알게 하고, 창을 여닫느라 멈추지 않게 한다(사용자 2026-12-29 말풍선 시안을 보고 "시안대로 만들기"를 고름).
// 바뀌는 정보: 없음. 내 게임 상태로 정한 말(main.js npcWant)을 받아 보여 주기만 한다.
import { rich } from './keys.js';

const DWELL = 0.5, LINGER = 1.5;   // 말하기까지 바라보는 시간, 눈을 돌린 뒤 남아 있는 시간(초). 승인받은 시안의 값, 근거 없음
const TURN = Math.cos(25 * Math.PI / 180);   // 위에서 보는 시점의 컨트롤러: 러너가 보는 쪽에서 이 각 안(바닥 장비를 겨누는 각과 같다)
const mk = (cls, ...kids) => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; };

// 지금 바라보는 사람. L = [{ id, dx, dy, foot, head }] (화면 자리는 [x, y, 앞에 있나])
// look = { mid } 뒤따라가는 시점: 화면 가운데 줄 / { mouse: [x, y] } 위에서 보는 시점 / { dir: [x, y] } 위에서 볼 때 컨트롤러
export function gazeAt(L, look) {
  let best = null, bd = Infinity;
  for (const n of L) {
    const tall = Math.abs(n.foot[1] - n.head[1]); let d;
    if (look.dir) { const l = Math.hypot(n.dx, n.dy) || 1, c = (n.dx * look.dir[0] + n.dy * look.dir[1]) / l / (Math.hypot(...look.dir) || 1); if (c < TURN) continue; d = 1 - c; }
    else if (!n.head[2]) continue;
    else if (look.mouse) { const [x, y] = look.mouse, k = Math.max(0, Math.min(1, (y - n.head[1]) / (tall || 1))); d = Math.hypot(x - n.head[0] - (n.foot[0] - n.head[0]) * k, y - n.head[1] - (n.foot[1] - n.head[1]) * k); if (d > Math.max(28, tall * 0.4)) continue; }
    else { d = Math.abs(n.head[0] - look.mid); if (d > Math.max(36, tall * 0.35)) continue; }
    if (d < bd) { bd = d; best = n.id; }
  }
  return best;
}

export class Talk {
  constructor(box) {
    this.box = box; this.dots = new Map(); this.heard = new Map(); this.who = null; this.cur = null; this.hold = this.left = 0; this.note = ''; this.sig = ''; this.go = null;
    this.text = document.createElement('p'); this.name = document.createElement('small'); this.btn = document.createElement('button'); this.btn.addEventListener('click', () => this.press());
    this.say = mk('say', this.name, this.text, this.btn); this.dot = mk('gaze'); box.append(this.say, this.dot); this.hide();
  }
  hide() { this.box.hidden = true; this.close(); }
  close() { this.who = this.cur = null; this.hold = 0; this.note = ''; this.go = null; this.sig = ''; this.say.hidden = true; }
  open(id) { this.who = id; this.cur = id; this.left = LINGER; this.note = ''; this.sig = ''; }
  // 말풍선의 단추(F)를 누름. 누를 것이 없으면 false
  press() { const g = this.go; if (!g) return false; this.go = null; this.left = LINGER; this.note = g.done || ''; this.sig = ''; g.run(); return true; }
  // L = 보이는 거리의 사람들 [{ id, name, idle, want: { key, say, label, run, done } | null, near, head, foot, … }], place(x, y0, y1, w) = 작은 지도를 비켜 세운 가로 자리
  step(dt, L, look, W, place) {
    this.box.hidden = false;
    const seen = !this.say.hidden && this.say.matches(':hover') ? this.who : gazeAt(L.filter((n) => n.near), look);
    if (this.who) {
      if (seen === this.who) this.left = LINGER; else this.left -= dt;
      if (this.left <= 0 || (seen && seen !== this.who) || !L.some((n) => n.id === this.who)) this.close();
    }
    if (!this.who) { if (seen !== this.cur) { this.cur = seen; this.hold = 0; } else if (seen && (this.hold += dt) >= DWELL) this.open(seen); }
    for (const n of L) {
      if (this.who === n.id && n.want) this.heard.set(n.id, n.want.key); else if (!n.want) this.heard.delete(n.id);   // 들은 말은 형편이 바뀔 때까지 「…」을 다시 띄우지 않는다
      let e = this.dots.get(n.id); if (!e) { e = mk('dots', mk(''), mk(''), mk(''), mk('bar')); this.dots.set(n.id, e); this.box.append(e); }
      const on = !!n.want && this.heard.get(n.id) !== n.want.key && this.who !== n.id && n.head[2]; e.hidden = !on; if (!on) continue;
      e.style.transform = `translate(${n.head[0]}px, ${n.head[1]}px) translate(-50%, -100%)`; e.lastChild.style.width = this.cur === n.id && !this.who ? `${Math.min(100, this.hold / DWELL * 100)}%` : '0';
    }
    for (const [id, e] of this.dots) if (!L.some((n) => n.id === id)) e.hidden = true;
    const n = L.find((q) => q.id === this.who); this.dot.hidden = look.mid === undefined || !L.some((q) => q.near); this.go = null;
    if (!n || !n.head[2]) { this.say.hidden = true; return; }
    const w = this.note ? null : n.want, t = this.note || w?.say || n.idle, b = w && n.near ? w : null, sig = [n.id, t, !!b].join('|'); this.go = b; this.say.hidden = false;
    if (sig !== this.sig) { this.sig = sig; this.name.textContent = n.name; this.text.textContent = t; this.btn.hidden = !b; if (b) this.btn.replaceChildren(...rich(`{pick} ${b.label}`)); this.say.classList.toggle('mut', !w && !this.note); }
    // 화면 끝에서는 안쪽으로 밀고, 꼬리는 그 사람을 가리킨다
    const bw = this.say.offsetWidth, bh = this.say.offsetHeight, half = bw / 2, y = Math.max(bh + 12, n.head[1] - 6), x = place(Math.max(half + 12, Math.min(W - half - 12, n.head[0])), y - bh, y, bw);
    this.say.style.transform = `translate(${x - half}px, ${y - bh}px)`; this.say.style.setProperty('--t', `${Math.max(18, Math.min(bw - 18, n.head[0] - x + half))}px`);
  }
}
