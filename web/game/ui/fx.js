// 연출 — 폭죽·불꽃·먼지·종이꽃·떠오르는 숫자·흔들기·소리, 그리고 핀볼 결산.
// 왜: 결산과 완공이 「한 방에 빡」이 아니라 쌓이고 터지게 보이려고(SCN-08, 사용자 결정 2026-12-10 연출 방향·핀볼).
// 연출은 보여주기만 한다 — 숫자는 엔진이 낸 값 그대로이고 공이 어디 맞든 결과는 같다(핀볼 규칙은 아직 정하는 중, decisions.md).
// 연출 길이는 화면 쪽 상수이고 게임 시간과 무관하다(SCN-08).

export function createFx(canvas, ui) {
  const fc = canvas.getContext("2d");
  let W = 0, H = 0;
  const DPR = Math.min(2, devicePixelRatio || 1);
  const resize = () => { W = innerWidth; H = innerHeight; canvas.width = W * DPR; canvas.height = H * DPR; fc.setTransform(DPR, 0, 0, DPR, 0, 0); };
  addEventListener("resize", resize); resize();

  // ---------- 소리(처음엔 꺼짐) ----------
  let AC = null, soundOn = false;
  function setSound(on) { soundOn = on; if (on && !AC) AC = new AudioContext(); }
  function tone(f, d = 0.12, type = "triangle", v = 0.15, slide = 0) {
    if (!soundOn || !AC) return;
    const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d);
  }
  function boom(v = 0.35) {
    if (!soundOn || !AC) return;
    const t = AC.currentTime, n = AC.sampleRate * 0.5, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 900; s.buffer = b; g.gain.value = v; s.connect(f).connect(g).connect(AC.destination); s.start(t);
  }
  function shake(big) { const el = document.body; el.classList.remove("shake", "shake-big"); void el.offsetWidth; el.classList.add(big ? "shake-big" : "shake"); }

  // ---------- 입자 ----------
  const P = [];
  const PAL = [["#ffcf4a", "#fff1b0", "#ff9f1c"], ["#4ad6ff", "#b8f1ff", "#3a7bff"], ["#ff6b9d", "#ffd1e0", "#ff3d6e"], ["#6ee7a0", "#d4ffe6", "#21c06b"], ["#c08bff", "#eadcff", "#8a4dff"]];
  function burst(x, y, pal, power = 1) {
    const n = Math.round(80 * power), ring = Math.random() < 0.4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.1, sp = (ring ? 4.2 : 1.5 + Math.random() * 4) * (0.8 + power * 0.35);
      P.push({ k: "spark", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: pal[i % pal.length], life: 60 + Math.random() * 40, max: 100, s: 2 + Math.random() * 1.5, tw: Math.random() < 0.3 });
    }
    P.push({ k: "flash", x, y, life: 12, max: 12, r: 120 * power, c: pal[1] });
    boom(0.25 + 0.1 * power); shake(power > 1.4);
  }
  const rocket = (x, y, pal, power = 1) => { P.push({ k: "rocket", x, y: H + 10, tx: x, ty: y, vx: (Math.random() - 0.5) * 0.6, vy: -(9 + power * 2.5), pal, power }); tone(300, 0.35, "sine", 0.05, 3); };
  const show = (n = 6, power = 1) => { for (let i = 0; i < n; i++) setTimeout(() => rocket(W * (0.15 + Math.random() * 0.7), H * (0.12 + Math.random() * 0.3), PAL[(Math.random() * 5) | 0], power), i * 220 + Math.random() * 150); };
  const confetti = (n = 160) => { for (let i = 0; i < n; i++) P.push({ k: "paper", x: Math.random() * W, y: -20 - Math.random() * H * 0.4, vx: (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 2.5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: PAL[i % 5][i % 3], life: 400, max: 400, w: 6 + Math.random() * 6 }); };
  const dust = (x, y, n = 30) => { for (let i = 0; i < n; i++) { const a = Math.PI + Math.random() * Math.PI; P.push({ k: "dust", x: x + (Math.random() - 0.5) * 50, y, vx: Math.cos(a) * (1 + Math.random() * 3), vy: Math.sin(a) * Math.random() * 1.5, life: 50 + Math.random() * 30, max: 80, s: 5 + Math.random() * 8 }); } };
  const sparkle = (x, y, c = "#ffcf4a", n = 24) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3; P.push({ k: "spark", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, c, life: 30 + Math.random() * 20, max: 50, s: 2, tw: true }); } };
  const coins = (x = W / 2, y = H * 0.45, n = 100) => { for (let i = 0; i < n; i++) P.push({ k: "spark", x: x + (Math.random() - 0.5) * 120, y, vx: (Math.random() - 0.5) * 14, vy: -6 - Math.random() * 9, c: ["#ffcf4a", "#ffe58a", "#ff9f1c"][i % 3], life: 90 + Math.random() * 40, max: 130, s: 4 + Math.random() * 3 }); };

  (function tick() {
    fc.clearRect(0, 0, W, H);
    fc.globalCompositeOperation = "lighter";
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      if (p.k === "rocket") {
        p.x += p.vx; p.y += p.vy; p.vy *= 0.985;
        fc.fillStyle = p.pal[1]; fc.beginPath(); fc.arc(p.x, p.y, 2.5, 0, 7); fc.fill();
        if (Math.random() < 0.8) P.push({ k: "spark", x: p.x, y: p.y + 4, vx: (Math.random() - 0.5) * 0.6, vy: 1 + Math.random(), c: p.pal[2], life: 18, max: 18, s: 1.6 });
        if (p.y <= p.ty || p.vy > -2) { burst(p.x, p.y, p.pal, p.power); P.splice(i, 1); }
        continue;
      }
      if (p.k === "paper" || p.k === "dust") continue;
      if (--p.life <= 0) { P.splice(i, 1); continue; }
      const t = p.life / p.max;
      if (p.k === "spark") {
        p.vx *= 0.975; p.vy = p.vy * 0.975 + 0.06; p.x += p.vx; p.y += p.vy;
        if (p.tw && Math.random() < 0.3) continue;
        fc.globalAlpha = Math.min(1, t * 1.5); fc.fillStyle = p.c; fc.beginPath(); fc.arc(p.x, p.y, p.s * (0.5 + t * 0.6), 0, 7); fc.fill();
      } else if (p.k === "flash") {
        const g = fc.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); g.addColorStop(0, p.c); g.addColorStop(1, "transparent");
        fc.globalAlpha = t * 0.6; fc.fillStyle = g; fc.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
    }
    fc.globalCompositeOperation = "source-over";
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      if (p.k !== "paper" && p.k !== "dust") continue;
      if (--p.life <= 0) { P.splice(i, 1); continue; }
      if (p.k === "paper") {
        p.x += p.vx + Math.sin(p.life / 20) * 0.6; p.y += p.vy; p.r += p.vr;
        fc.globalAlpha = Math.min(1, p.life / 60); fc.save(); fc.translate(p.x, p.y); fc.rotate(p.r); fc.scale(1, Math.abs(Math.cos(p.life / 9)));
        fc.fillStyle = p.c; fc.fillRect(-p.w / 2, -3, p.w, 6); fc.restore(); if (p.y > H + 20) p.life = 0;
      } else {
        p.x += p.vx; p.y += p.vy; p.vx *= 0.95; p.vy *= 0.95; const t = p.life / p.max;
        fc.globalAlpha = t * 0.35; fc.fillStyle = "#c9b79a"; fc.beginPath(); fc.arc(p.x, p.y, p.s * (2 - t), 0, 7); fc.fill();
      }
    }
    fc.globalAlpha = 1;
    requestAnimationFrame(tick);
  })();

  // ---------- 글자 ----------
  function floaty(text, x, y, color = "#ffcf4a", size = 22) {
    const d = document.createElement("div"); d.className = "floaty"; d.textContent = text;
    Object.assign(d.style, { left: x + "px", top: y + "px", color, fontSize: size + "px" });
    document.body.appendChild(d); setTimeout(() => d.remove(), 1500);
  }
  const countUp = (el, a, b, ms, f, onTick) => new Promise((res) => {
    const t0 = performance.now();
    (function g() { const t = Math.min(1, (performance.now() - t0) / ms), e = 1 - Math.pow(1 - t, 3), v = a + (b - a) * e; el.textContent = f(v); onTick?.(v); if (t < 1) requestAnimationFrame(g); else res(); })();
  });

  return { P, PAL, burst, rocket, show, confetti, dust, sparkle, coins, floaty, countUp, tone, boom, shake, setSound, get sound() { return soundOn; }, size: () => [W, H] };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * 핀볼 결산 — 공이 내 도시 위로 떨어지며 내가 지은 건물(핀)에 부딪힐 때마다 그 건물 점수가 쌓인다(사용자 2026-12-10 「핀볼」).
 * 숫자는 엔진의 연점수 그대로다: 건물마다 점수는 맞든 안 맞든 결국 다 더해지고(못 맞힌 건물은 끝에 한꺼번에), 배수는 엔진이 확정한 것만 켜진다.
 * pegs: [{x, y, icon, v, label}] 화면 좌표, parts: {chips:기본점수, mults:[[이름,값]], total}
 */
export async function pinball(fx, { pegs, parts, title, skipRef }) {
  const fmt = (v) => Math.round(v).toLocaleString("ko-KR");
  const [W, H] = fx.size();
  const cv = document.createElement("canvas"); cv.id = "pb";
  const DPR = Math.min(2, devicePixelRatio || 1); cv.width = W * DPR; cv.height = H * DPR;
  const g = cv.getContext("2d"); g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const hud = document.createElement("div"); hud.className = "pbhud";
  hud.innerHTML = `<div class="pbinfo">${title}</div><div class="pbrow"><div class="pbbox chips num">0</div><div class="pbx">×</div><div class="pbbox mult num">×1.00</div></div><div class="pbinfo" data-k="inf"></div><div class="pbtotal num" data-k="tt"></div>`;
  const skip = document.createElement("button"); skip.className = "gbtn white sm pbskip"; skip.textContent = "건너뛰기 ⏭";
  document.body.append(cv, hud, skip);
  const cp = hud.querySelector(".chips"), mb = hud.querySelector(".mult"), inf = hud.querySelector('[data-k="inf"]'), tt = hud.querySelector('[data-k="tt"]');
  let skipped = false; skip.onclick = () => { skipped = true; };
  if (skipRef) skipRef.skip = () => { skipped = true; };
  const pop = (el) => { el.style.transform = "scale(1.18)"; setTimeout(() => (el.style.transform = ""), 90); };

  let chips = 0, mult = 1, hits = 0, combo = 0, lastHit = 0;
  const pins = pegs.map((p) => ({ ...p, r: p.big ? 22 : 12, glow: 0, got: false }));
  const balls = [];
  let toDrop = Math.min(8, 3 + Math.ceil(pins.length / 4)), extra = 0;
  inf.textContent = `공 ${toDrop}개 · 내가 지은 건물 ${pins.length}곳`;
  // 공은 핀(내 건물) 위 어딘가에서 떨어진다 — 건물이 화면 한쪽에 몰려 있어도 맞을 수 있게
  const dropX = () => { const p = pins[Math.floor(Math.random() * pins.length)]; return Math.max(20, Math.min(W - 20, p.x + (Math.random() - 0.5) * 120)); };
  const drop = () => { balls.push({ x: dropX(), y: 120, vx: (Math.random() - 0.5) * 2, vy: 0, r: 8, cool: new Map(), trail: [] }); toDrop--; fx.tone(880, 0.08, "sine", 0.06); };
  function onHit(p) {
    hits++; const now = performance.now(); combo = now - lastHit < 700 ? combo + 1 : 1; lastHit = now; p.glow = 1;
    const pitch = 330 * Math.pow(2, Math.min(24, combo) / 12);
    if (!p.got) {
      p.got = true; chips += p.v; cp.textContent = fmt(chips); pop(cp);
      fx.floaty(`+${fmt(p.v)}`, p.x, p.y - 14, p.big ? "#ffcf4a" : "#bfe0ff", p.big ? 30 : 18); fx.tone(pitch, 0.08, "triangle", 0.07);
      if (p.big) { fx.boom(0.35); fx.shake(true); fx.sparkle(p.x, p.y, "#ffcf4a", 40);
        if (extra < 3) { extra++; for (let k = 0; k < 2; k++) balls.push({ x: p.x, y: p.y - p.r - 10, vx: (k ? 1 : -1) * (2 + Math.random() * 2), vy: -6, r: 8, cool: new Map(), trail: [] }); setTimeout(() => fx.floaty("멀티볼!!", p.x, p.y - 60, "#ff6b9d", 30), 150); } }
    } else { fx.tone(pitch, 0.05, "sine", 0.04); }
    if (combo >= 5 && combo % 5 === 0) fx.floaty(`${combo} 콤보!`, W / 2, 230, "#ff6b3d", 28);
    fx.sparkle(p.x, p.y, p.big ? "#ffcf4a" : "#4ad6ff", 8);
  }
  const floorY = H - 30;
  let nextDrop = performance.now() + 400;
  if (pins.length) await new Promise((res) => {
    (function stepF() {
      if (skipped) return res();
      const now = performance.now();
      if (toDrop > 0 && now > nextDrop) { drop(); nextDrop = now + 900; inf.textContent = `남은 공 ${toDrop} · 맞힌 건물 ${pins.filter((p) => p.got).length}/${pins.length}`; }
      g.clearRect(0, 0, W, H);
      for (const p of pins) {
        g.globalAlpha = p.got ? 0.95 : 0.75; g.fillStyle = p.got ? "#fff7d6" : "#ffffff"; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
        g.globalAlpha = 1; g.font = `${p.big ? 26 : 15}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(p.icon, p.x, p.y + 1);
        if (p.glow > 0) { g.globalAlpha = p.glow * 0.7; g.fillStyle = p.big ? "#ffcf4a" : "#4ad6ff"; g.beginPath(); g.arc(p.x, p.y, p.r + 12 * p.glow, 0, 7); g.fill(); p.glow -= 0.05; g.globalAlpha = 1; }
      }
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        for (let s = 0; s < 2; s++) {   // 반 걸음씩 두 번 — 핀을 뚫고 지나가지 않게
          b.vy += 0.14; b.x += b.vx / 2; b.y += b.vy / 2;
          if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.8; } if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.8; }
          for (const p of pins) {
            if (b.cool.get(p) === Infinity) continue;
            const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy), m = b.r + p.r;
            if (d < m && d > 0) {
              const nx = dx / d, ny = dy / d; b.x = p.x + nx * m; b.y = p.y + ny * m; const vn = b.vx * nx + b.vy * ny;
              if (vn < 0) { const e = p.big ? 1.2 : 0.62; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; b.vx += (Math.random() - 0.5) * 1.2; }
              const c = b.cool.get(p) ?? 0; if (now - c > 260) { b.cool.set(p, now); onHit(p); }
            }
          }
        }
        // 걸림 방지: 거의 안 움직이면 옆으로 툭, 오래 머물면 바로 아래로
        b.age = (b.age ?? 0) + 1; b.still = Math.hypot(b.vx, b.vy) < 0.8 ? (b.still ?? 0) + 1 : 0;
        if (b.still > 40) { b.vx = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2); b.vy = -2; b.still = 0; }
        if (b.age > 60 * 10) { b.cool = new Map(pins.map((p) => [p, Infinity])); b.vy = Math.max(b.vy, 6); }
        b.trail.push([b.x, b.y]); if (b.trail.length > 10) b.trail.shift();
        b.trail.forEach(([x, y], k) => { g.globalAlpha = k / 20; g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, (b.r * k) / 10, 0, 7); g.fill(); });
        g.globalAlpha = 1; const gr = g.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, b.r); gr.addColorStop(0, "#fff"); gr.addColorStop(1, "#9fb4d0");
        g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();
        if (b.y > floorY) { balls.splice(i, 1); fx.tone(500, 0.08); }
      }
      if (toDrop === 0 && balls.length === 0) return res();
      requestAnimationFrame(stepF);
    })();
  });
  g.clearRect(0, 0, W, H);
  // 못 맞힌 건물도 점수는 그대로 — 끝에 한꺼번에 더한다
  const left = pins.filter((p) => !p.got);
  if (left.length && !skipped) {
    inf.textContent = `못 맞힌 건물 ${left.length}곳도 정산`;
    for (const p of left) { p.got = true; chips += p.v; fx.sparkle(p.x, p.y, "#bfe0ff", 6); }
    cp.textContent = fmt(chips); pop(cp); fx.tone(700, 0.1); await wait(400);
  }
  // 도시 재고·감점 등 건물 밖 몫(엔진 연점수 식의 나머지)
  if (Math.abs(parts.chips - chips) > 0.5) {
    const d = parts.chips - chips;
    if (!skipped) { inf.textContent = d > 0 ? `도시 재고 +${fmt(d)}` : `감점 ${fmt(d)}`; await wait(500); }
    chips = parts.chips; cp.textContent = fmt(chips); pop(cp);
  }
  // 배수 — 엔진이 확정한 것만 하나씩 켠다
  for (const [name, v] of parts.mults) {
    if (!skipped) { await wait(550); fx.boom(0.2); fx.shake(); }
    mult *= v; mb.textContent = "×" + mult.toFixed(2); pop(mb);
    if (!skipped) fx.floaty(`${name} ×${v}`, W / 2 + 90, 150, "#ff8a5c", 24);
  }
  if (!skipped) await wait(500);
  inf.textContent = `맞힌 횟수 ${hits} · 멀티볼 ${extra}번`;
  await fx.countUp(tt, 0, parts.total, skipped ? 1 : 1400, fmt, () => { if (Math.random() < 0.3) fx.tone(500 + Math.random() * 700, 0.03, "square", 0.03); });
  tt.classList.add("pop");
  fx.show(Math.min(12, 3 + parts.mults.length * 2), 1 + parts.mults.length * 0.15); fx.confetti(140);
  await wait(skipped ? 300 : 1600);
  cv.remove(); hud.remove(); skip.remove();
}
