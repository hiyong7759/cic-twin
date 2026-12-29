// 핀볼 — 내가 지은 건물이 핀이 되는 결산 놀이. 떨어뜨릴 자리만 플레이어가 고르고, 공이 가는 길과 점수는 엔진이 낸 것을 그대로 따라 그린다.
// 왜: 눈에 보이는 충돌과 점수가 하나라도 어긋나면 「가짜 연출」이 된다. 그래서 여기서는 물리를 계산하지 않는다(MGM-04·05).
// 규칙: MGM-02(분기 작게·연말 크게) · MGM-05(핀 셋·배수 칸) · MGM-08(건너뛰기) · SCN-08(연출).
import { h, ic, fmt, wait, calm, COL } from "./base.js";
import { art } from "./models.js";
import { E } from "../index.js";

const KIND_COL = { chip: "#4facfe", mult: "#ff5d8f", kick: "#ffb01f" };
/** 한 판. 돌려주는 것 = 고른 자리들(drops). 확정은 부르는 쪽이 엔진 행동으로 한다 */
export function playPinball({ state, data, fx, audio, title }) {
  const ctx = E.ctxOf(state), pend = state.pinball, year = pend.size === "year", bd = E.board(state, ctx);
  const el = h(`<div class="pbwrap" data-win><div class="pbpanel ${year ? "year" : ""}">
    <div class="pbtop"><b>${title}</b><span class="pballs"></span></div>
    <div class="pbrow"><div class="pbbox chips"><small>칩</small><b class="num">0</b></div><i>×</i><div class="pbbox mult"><small>배수</small><b class="num">1.00</b></div><i>=</i><div class="pbbox sum"><small>점수</small><b class="num">0</b></div></div>
    <div class="pbview"><canvas id="pb"></canvas><div class="pbhint">${ic("down")} 떨어뜨릴 자리를 고르세요</div></div>
    <div class="pbfoot"><span class="pblegend"><i style="--c:${KIND_COL.chip}"></i>칩 <i style="--c:${KIND_COL.mult}"></i>배수 <i style="--c:${KIND_COL.kick}"></i>튕김</span><button class="gbtn white sm pbskip" data-k="skip">건너뛰기</button></div></div></div>`);
  document.getElementById("ui").append(el); document.querySelectorAll(".toast, .floaty").forEach((e) => e.remove());   // 「한 달 지남」·「완공」 글자가 배수 칸을 가리지 않게
  const cv = el.querySelector("canvas"), g = cv.getContext("2d"), view = el.querySelector(".pbview"), hint = el.querySelector(".pbhint");
  const chipsEl = el.querySelector(".chips b"), multEl = el.querySelector(".mult b"), sumEl = el.querySelector(".sum b"), ballsEl = el.querySelector(".pballs");
  const DPR = Math.min(2, devicePixelRatio || 1);
  let W = 1, H = 1; const size = () => { W = view.clientWidth; H = view.clientHeight; cv.width = W * DPR; cv.height = H * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0); };
  size(); addEventListener("resize", size);
  // 핀 그림 = 그 건물의 카드 그림
  const made = new Map(), pics = bd.pins.map((p) => { // 그림을 한 번만 풀어 판에 옮겨 둔다 — svg 를 장마다 그리면 그때마다 새로 푼다
    const id = state.buildings[p.ids[0]].cardId; if (made.has(id)) return made.get(id);
    const im = new Image(), c = document.createElement("canvas"); c.width = 184; c.height = 176; made.set(id, c); im.onload = () => c.getContext("2d").drawImage(im, 0, 0, 184, 176); im.src = "data:image/svg+xml;utf8," + encodeURIComponent(art(id, COL.common).replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg" width="184" height="176"')); return c; });
  const glow = bd.pins.map(() => 0), pegGlow = bd.pegs.map(() => 0), pops = [];
  let cam = Math.max(-0.12, bd.L - H / W + 0.06), ball = null, trail = [], aim = 0.5, aiming = false, dead = false, slotGlow = -1, lastSlot = 0;
  const pop = (b, big) => { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); if (big) fx.shake(big > 1); };
  // 작은 전체 판: 판이 화면보다 길면 내 건물 핀이 아래에 숨어 감으로 떨어뜨리게 된다. 고르는 동안만 오른쪽에 통째로 보여 준다(MGM-05)
  const mini = () => { const m = Math.min(W * 0.17, (H * 0.92) / bd.L); return bd.L * W > H * 1.1 ? { m, x: W - m - 10, y: (H - m * bd.L) / 2, h: m * bd.L } : null; };
  let miniA = 0, wasF = performance.now(), K = 1;                              // K = 이번 장이 1/60초의 몇 배인가. 불빛·숫자·카메라가 화면 주사율과 상관없이 같은 빠르기
  const ease = (v) => 1 - Math.pow(1 - v, K);
  function drawMini(o) {
    const { m, x, y, h: mh } = o, r0 = (a, b, w, hh, r) => { g.beginPath(); g.roundRect(a, b, w, hh, r); };
    g.globalAlpha = miniA; g.fillStyle = "rgba(14,16,48,.88)"; g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1.5; r0(x - 5, y - 5, m + 10, mh + 10, 10); g.fill(); g.stroke();
    const n = bd.slots.length; bd.slots.forEach((v, i) => { g.fillStyle = v >= 2 ? "#ffc83d" : v >= 1.5 ? "#ff8a5c" : v >= 1 ? "#4facfe" : "#6b74a8"; g.fillRect(x + (i / n) * m + 0.5, y + mh - 5, m / n - 1, 5); });
    const ax = x + aim * m; g.strokeStyle = "rgba(255,200,90,.9)"; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(ax, y); g.lineTo(ax, y + mh - 6); g.stroke(); g.setLineDash([]);
    for (const p of bd.pins) { g.fillStyle = KIND_COL[p.kind]; g.strokeStyle = "#fff"; g.lineWidth = 1.2; g.beginPath(); g.arc(x + p.x * m, y + p.y * m, Math.max(3.5, p.r * m * 1.15), 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = "#ffb648"; g.beginPath(); g.arc(ax, y + 2, 4, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  function frame() {
    if (dead) return;
    { const now = performance.now(); K = Math.min(6, Math.max(0.1, (now - wasF) / 16.7)); wasF = now; }
    const s = W, top = cam * s, vis = H / s;
    const bg = g.createLinearGradient(0, -top, 0, bd.L * s - top); bg.addColorStop(0, "#1c2350"); bg.addColorStop(0.6, "#3b2f7a"); bg.addColorStop(1, "#6b2f73"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(255,255,255,.07)"; for (let i = 0; i < 40; i++) { const x = ((i * 73) % 100) / 100, y = ((i * 0.417) % 1) * bd.L; const sy = y * s - top * 0.8; if (sy > -30 && sy < H + 30) { g.beginPath(); g.arc(x * s, sy, 2 + (i % 5) * 3, 0, 7); g.fill(); } }
    const Yp = (y) => y * s - top, seen = (y, m = 0.12) => y > cam - m && y < cam + vis + m;
    bd.pegs.forEach((p, i) => { if (!seen(p.y)) return; pegGlow[i] *= 0.88 ** K; g.fillStyle = pegGlow[i] > 0.05 ? "#fff" : "#9fb0ea"; g.beginPath(); g.arc(p.x * s, Yp(p.y), (bd.pegR + pegGlow[i] * 0.008) * s, 0, 7); g.fill(); });
    bd.pins.forEach((p, i) => {
      if (!seen(p.y, 0.25)) return;
      glow[i] *= 0.9 ** K; const x = p.x * s, y = Yp(p.y), r = p.r * s, c = KIND_COL[p.kind], k = 1 + glow[i] * 0.16;
      if (glow[i] > 0.03) { const q = g.createRadialGradient(x, y, r * 0.6, x, y, r * 2.3); q.addColorStop(0, c); q.addColorStop(1, "transparent"); g.globalAlpha = glow[i]; g.fillStyle = q; g.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8); g.globalAlpha = 1; }
      g.fillStyle = "rgba(10,12,40,.45)"; g.beginPath(); g.arc(x, y + r * 0.16, r * k, 0, 7); g.fill();
      g.fillStyle = c; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, r * k * 0.82, 0, 7); g.fill();
      const im = pics[i], q = r * k * 1.5; g.drawImage(im, x - q / 2, y - q * 0.53, q, q * 0.96);
      if (p.n > 1) { g.fillStyle = c; g.beginPath(); g.arc(x + r * 0.75, y - r * 0.7, r * 0.36, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = `900 ${r * 0.42}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("×" + p.n, x + r * 0.75, y - r * 0.68); }
    });
    // 바닥 배수 칸
    const n = bd.slots.length; bd.slots.forEach((m, i) => { const x = (i / n) * s, w = s / n, y = Yp(bd.L) - 0.085 * s; if (y > H) return; const hot = slotGlow === i; g.fillStyle = hot ? "#fff" : m >= 2 ? "#ffc83d" : m >= 1.5 ? "#ff8a5c" : m >= 1 ? "#4facfe" : "#5d6596"; g.beginPath(); g.roundRect(x + 2, y, w - 4, 0.2 * s, 8); g.fill(); g.fillStyle = hot || m >= 2 ? "#6b3d00" : "#fff"; g.font = `900 ${w * 0.32}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("×" + m, x + w / 2, y + 0.045 * s); });
    const bdraw = (x, y) => { const r = bd.ballR * s, q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r); q.addColorStop(0, "#fff"); q.addColorStop(1, "#ffb648"); g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 1.15, 0, 7); g.fill(); };
    if (aiming) { const x = aim * s, y = Yp(0); g.setLineDash([5, 7]); g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 0.24 * s); g.stroke(); g.setLineDash([]); bdraw(x, y); }
    // 꼬리: 뒤로 갈수록 가늘고 흐린 빛줄기 한 가닥
    const tn = performance.now(); g.lineCap = "butt"; for (let i = 1; i < trail.length; i++) { const [x0, y0] = trail[i - 1], [x, y, at] = trail[i], age = Math.max(0, 1 - (tn - at) / 240); g.globalAlpha = age * 0.7; g.strokeStyle = "#ffd98a"; g.lineWidth = bd.ballR * s * (0.3 + age * 1.5); g.beginPath(); g.moveTo(x0 * s, Yp(y0)); g.lineTo(x * s, Yp(y)); g.stroke(); } g.globalAlpha = 1;
    if (ball) bdraw(ball[0] * s, Yp(ball[1]));
    const mm = mini(); miniA += ((aiming ? 1 : 0) - miniA) * ease(0.18); if (mm && miniA > 0.02) drawMini(mm);
    for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += 0.022 * K; if (p.t >= 1) { pops.splice(i, 1); continue; } g.globalAlpha = 1 - p.t * p.t; g.fillStyle = p.c; g.strokeStyle = "rgba(20,16,50,.75)"; g.lineWidth = 4; g.font = `900 ${p.s}px sans-serif`; g.textAlign = "center"; const y = Yp(p.y) - p.t * 44; g.strokeText(p.text, p.x * s, y); g.fillText(p.text, p.x * s, y); g.globalAlpha = 1; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return new Promise((done) => {
    const drops = []; let total = 0, i = 0, skipped = false, flying = null, release = null, speedUp = 1;
    const dots = () => { ballsEl.innerHTML = Array.from({ length: pend.balls }, (_, k) => `<i class="${k < i ? "used" : k === i ? "now" : ""}"></i>`).join(""); };
    const finish = async () => {
      if (dead) return; aiming = false; hint.classList.add("hidden"); const all = flying == null ? [...drops] : [...drops, flying]; // 떨어지는 중에 건너뛰어도 그 공은 고른 자리대로 센다
      sumEl.textContent = fmt(E.pinball(state, ctx, pend, all).score); pop(sumEl.parentNode, year ? 2 : 1);
      if (!skipped) { audio.play(year ? "big" : "good"); if (year) { fx.show(5, 1.1); fx.confetti(120); } await wait(year ? 1500 : 850); }
      dead = true; removeEventListener("resize", size); removeEventListener("keydown", key); el.remove(); done(all);
    };
    const run = (drop) => new Promise((res) => {
      const b = E.pinball(state, ctx, { ...pend, balls: i + 1 }, [...drops, drop]).balls[i];
      const N = b.path.length / 2, per = Math.max(1, N / (60 * (calm() ? 1.5 : Math.min(7, 2.4 + bd.L * 0.45)))); // 공 하나가 길어도 7초 안쪽
      let t = 0, was = performance.now(), hi = 0, chips = 0, mult = 1, combo = 0; trail = [];
      release = () => { speedUp = 40; };
      (function go() {
        const now = performance.now(); t = Math.min(N - 1, t + per * speedUp * Math.min(6, (now - was) / 16.7)); was = now; // 화면 주사율이 달라도 같은 빠르기
        while (hi < b.hits.length && b.hits[hi].t <= t) {
          const x = b.hits[hi++];
          if (x.kind === "peg") { pegGlow[x.peg] = 1; if (speedUp === 1) audio.play("peg", hi); }
          else {
            const p = bd.pins[x.pin]; glow[x.pin] = 1; combo++;
            if (speedUp === 1) {
              audio.play(x.kind === "chip" ? "chip" : x.kind === "mult" ? "mult" : "kick", combo);
              if (x.kind === "chip") pops.push({ x: p.x, y: p.y - p.r, t: 0, text: "+" + fmt(x.chips - chips), c: "#bfe3ff", s: Math.min(34, 17 + combo) });
              if (x.kind === "mult") pops.push({ x: p.x, y: p.y - p.r, t: 0, text: "×" + (x.mult / mult).toFixed(2), c: "#ffb3ca", s: Math.min(38, 20 + combo) });
            }
            pop(x.kind === "mult" ? multEl.parentNode : chipsEl.parentNode, x.kind === "mult" ? 1 : 0);
          }
          chips = x.chips; mult = x.mult; chipsEl.textContent = fmt(chips); multEl.textContent = mult.toFixed(2);
        }
        const k = Math.min(N - 2, Math.floor(t)), f = t - k, at2 = (o) => b.path[k * 2 + o] + (b.path[k * 2 + 2 + o] - b.path[k * 2 + o]) * f; ball = [at2(0), at2(1)];   // 두 점 사이를 이어 그려 느린 구간도 매끄럽게
        trail.push([...ball, now]); while (trail.length > 2 && now - trail[0][2] > 240) trail.shift();   // 꼬리는 지난 0.24초 — 장 수로 세면 빠른 화면에서 짧아진다. 아주 느린 기기에서도 바로 앞 자리까지는 잇는다
        const vis = H / W; cam += (Math.max(-0.12, Math.min(bd.L - vis + 0.06, ball[1] - vis * 0.42)) - cam) * ease(0.16);
        if (dead || skipped) return;
        if (t < N - 1) return requestAnimationFrame(go);
        slotGlow = b.slot; ball = null; trail = []; total += b.score; drops.push(drop); flying = null; release = null;
        if (!skipped) { audio.play("slot"); pops.push({ x: (b.slot + 0.5) / bd.slots.length, y: bd.L - 0.14, t: 0, text: "+" + fmt(b.score), c: "#ffd95a", s: 30 }); pop(sumEl.parentNode, b.slotMult >= 2 ? 2 : 1); }
        sumEl.textContent = fmt(total); setTimeout(res, skipped ? 0 : 650);
      })();
    });
    const rise = (ms) => { const t0 = performance.now(), c0 = cam; return new Promise((r) => (function up() { const t = Math.min(1, (performance.now() - t0) / ms); cam = c0 + (-0.12 - c0) * (1 - Math.pow(1 - t, 3)); t < 1 && !dead ? requestAnimationFrame(up) : r(); })()); };
    const drop = async () => {
      if (!aiming) { release?.(); return; }
      aiming = false; hint.classList.add("hidden"); audio.play("drop"); chipsEl.textContent = "0"; multEl.textContent = "1.00"; slotGlow = -1; speedUp = 1;
      flying = aim; await run(aim); if (skipped) return; flying = null; i++; dots();
      if (i >= pend.balls) return finish();
      await rise(420); aiming = true;
    };
    const at = (e) => { const r = cv.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H, o = mini(), on = aiming && o && px > o.x - 5 && py > o.y - 5 && py < o.y + o.h + 5; aim = Math.max(0.06, Math.min(0.94, on ? (px - o.x) / o.m : px / W)); }; // 작은 판 위를 가리키면 그 판의 자리로
    cv.onpointermove = at; cv.onpointerdown = at; cv.onclick = (e) => { at(e); drop(); };
    const key = (e) => { if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); e.stopPropagation(); drop(); } if (e.code === "ArrowLeft") aim = Math.max(0.06, aim - 0.05); if (e.code === "ArrowRight") aim = Math.min(0.94, aim + 0.05); };
    addEventListener("keydown", key);
    el.querySelector('[data-k="skip"]').onclick = () => { if (skipped) return; skipped = true; finish(); };
    // 먼저 판을 바닥에서 위로 훑는다 — 내 건물이 어디 있는지 보고 떨어뜨릴 자리를 고르게
    dots(); hint.classList.add("hidden"); wait(500).then(() => rise(Math.min(1800, 600 + bd.L * 350))).then(() => { if (dead || skipped) return; aiming = true; hint.style.marginLeft = mini() ? -(mini().m + 16) / 2 + "px" : ""; hint.classList.remove("hidden"); });
  });
}
