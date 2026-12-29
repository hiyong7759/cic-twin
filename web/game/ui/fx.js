// 연출 — 폭죽·불꽃·먼지·종이꽃·떠오르는 숫자·흔들기.
// 왜: 결산과 완공이 「한 방에 빡」이 아니라 쌓이고 터지게 보이려고(SCN-08, 사용자 결정 2026-12-10 연출 방향). 소리는 audio.js.
// 연출은 보여주기만 한다 — 숫자는 엔진이 낸 값 그대로다. 「동작 줄이기」를 켠 기기에서는 입자를 줄이고 흔들지 않는다.
import { calm } from "./base.js";

export function createFx(canvas, audio) {
  const fc = canvas.getContext("2d");
  let W = 0, H = 0;
  const DPR = Math.min(1.5, devicePixelRatio || 1);
  const resize = () => { W = innerWidth; H = innerHeight; canvas.width = W * DPR; canvas.height = H * DPR; fc.setTransform(DPR, 0, 0, DPR, 0, 0); };
  addEventListener("resize", resize); resize();

  function shake(big) { if (calm()) return; const el = document.body; el.classList.remove("shake", "shake-big"); void el.offsetWidth; el.classList.add(big ? "shake-big" : "shake"); }

  // ---------- 입자 ----------
  const P = [];
  const PAL = [["#ffcf4a", "#fff1b0", "#ff9f1c"], ["#4ad6ff", "#b8f1ff", "#3a7bff"], ["#ff6b9d", "#ffd1e0", "#ff3d6e"], ["#6ee7a0", "#d4ffe6", "#21c06b"], ["#c08bff", "#eadcff", "#8a4dff"]];
  function burst(x, y, pal, power = 1) {
    const n = Math.round((calm() ? 20 : 80) * power), ring = Math.random() < 0.4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.1, sp = (ring ? 4.2 : 1.5 + Math.random() * 4) * (0.8 + power * 0.35);
      P.push({ k: "spark", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: pal[i % pal.length], life: 60 + Math.random() * 40, max: 100, s: 2 + Math.random() * 1.5, tw: Math.random() < 0.3 });
    }
    P.push({ k: "flash", x, y, life: 12, max: 12, r: 120 * power, c: pal[1] });
    audio.play("boom"); shake(power > 1.4);
  }
  const rocket = (x, y, pal, power = 1) => { P.push({ k: "rocket", x, y: H + 10, tx: x, ty: y, vx: (Math.random() - 0.5) * 0.6, vy: -(9 + power * 2.5), pal, power }); };
  let era = 0;                                                               // clear() 뒤에는 미리 걸어 둔 폭죽도 쏘지 않는다
  const show = (n = 6, power = 1) => { const mine = era; for (let i = 0; i < n; i++) setTimeout(() => mine === era && rocket(W * (0.15 + Math.random() * 0.7), H * (0.12 + Math.random() * 0.3), PAL[(Math.random() * 5) | 0], power), i * 220 + Math.random() * 150); };
  const confetti = (n = 160) => { for (let i = 0; i < n; i++) P.push({ k: "paper", x: Math.random() * W, y: -20 - Math.random() * H * 0.4, vx: (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 2.5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: PAL[i % 5][i % 3], life: 400, max: 400, w: 6 + Math.random() * 6 }); };
  // w = 건물 반폭(px). 먼지는 발치에서 양옆으로 퍼진다 — 위로 피우면 새 건물 색을 덮는다
  const dust = (x, y, n = 30, w = 25) => { for (let i = 0; i < n; i++) { const e = (Math.random() - 0.5) * 2, d = Math.sign(e) || 1; P.push({ k: "dust", x: x + e * w, y: y + Math.random() * 4, vx: d * (0.8 + Math.random() * 2.6) * Math.max(1, w / 32), vy: -Math.random() * 0.7, life: 50 + Math.random() * 30, max: 80, s: 5 + Math.random() * 8 }); } };
  const sparkle = (x, y, c = "#ffcf4a", n = 24, w = 25) => { const z = Math.max(1, Math.min(2, w / 25)); for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, sp = (1 + Math.random() * 3) * z; P.push({ k: "spark", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, c, life: (30 + Math.random() * 20) * z, max: 50 * z, s: 2 * z, tw: true }); } };
  const coins = (x = W / 2, y = H * 0.45, n = 100) => { for (let i = 0; i < n; i++) P.push({ k: "spark", x: x + (Math.random() - 0.5) * 120, y, vx: (Math.random() - 0.5) * 14, vy: -6 - Math.random() * 9, c: ["#ffcf4a", "#ffe58a", "#ff9f1c"][i % 3], life: 90 + Math.random() * 40, max: 130, s: 4 + Math.random() * 3 }); };

  // 움직임은 1/60초 걸음으로 센다 — 화면 한 장마다 움직이면 120Hz 휴대폰에서 두 배 빨리 지나가고 느린 기기에서는 늘어진다
  const STEP = 1000 / 60;
  function move(p) {
    if (p.k === "rocket") {
      p.x += p.vx; p.y += p.vy; p.vy *= 0.985;
      if (Math.random() < 0.8) P.push({ k: "spark", x: p.x, y: p.y + 4, vx: (Math.random() - 0.5) * 0.6, vy: 1 + Math.random(), c: p.pal[2], life: 18, max: 18, s: 1.6 });
      if (p.y <= p.ty || p.vy > -2) { burst(p.x, p.y, p.pal, p.power); return false; }
      return true;
    }
    if (--p.life <= 0) return false;
    if (p.k === "spark") { p.vx *= 0.975; p.vy = p.vy * 0.975 + 0.06; p.x += p.vx; p.y += p.vy; }
    else if (p.k === "paper") { p.x += p.vx + Math.sin(p.life / 20) * 0.6; p.y += p.vy; p.r += p.vr; if (p.y > H + 20) return false; }
    else if (p.k === "dust") { p.x += p.vx; p.y += p.vy; p.vx *= 0.95; p.vy *= 0.95; }
    return Number.isFinite(p.x + p.y);                                       // 하나가 깨져도 나머지 연출은 이어진다
  }
  function paint(p) {
    const t = p.life / p.max;
    if (p.k === "rocket") { fc.globalAlpha = 1; fc.fillStyle = p.pal[1]; fc.beginPath(); fc.arc(p.x, p.y, 2.5, 0, 7); fc.fill(); }
    else if (p.k === "spark") {
      if (p.tw && Math.random() < 0.3) return;
      fc.globalAlpha = Math.min(1, t * 1.5); fc.fillStyle = p.c; fc.beginPath(); fc.arc(p.x, p.y, p.s * (0.5 + t * 0.6), 0, 7); fc.fill();
    } else if (p.k === "flash") {
      const g = fc.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); g.addColorStop(0, p.c); g.addColorStop(1, "transparent");
      fc.globalAlpha = t * 0.6; fc.fillStyle = g; fc.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    } else if (p.k === "paper") {
      fc.globalAlpha = Math.min(1, p.life / 60); fc.save(); fc.translate(p.x, p.y); fc.rotate(p.r); fc.scale(1, Math.abs(Math.cos(p.life / 9)));
      fc.fillStyle = p.c; fc.fillRect(-p.w / 2, -3, p.w, 6); fc.restore();
    } else { fc.globalAlpha = t * 0.35; fc.fillStyle = "#c9b79a"; fc.beginPath(); fc.arc(p.x, p.y, p.s * (2 - t), 0, 7); fc.fill(); }
  }
  let dirty = false, was = performance.now(), acc = 0; canvas.style.display = "none"; // 연출이 없을 때는 빈 판을 화면에 얹지 않는다(SCN-11)
  (function tick(now = was) {
    const dt = Math.max(0, Math.min(250, now - was)); was = now; requestAnimationFrame(tick);
    if (!P.length) { if (dirty) { fc.clearRect(0, 0, W, H); dirty = false; canvas.style.display = "none"; } acc = 0; return; }
    if (!dirty) { dirty = true; canvas.style.display = ""; }
    if (document.querySelector("[data-win]")) for (let i = P.length - 1; i >= 0; i--) if (P[i].k === "dust") P.splice(i, 1); // 공사 먼지는 지도 것 — 창 글자 위로 올라오지 않게
    for (acc += dt; acc >= STEP; acc -= STEP) for (let i = P.length - 1; i >= 0; i--) if (!move(P[i])) P.splice(i, 1);
    fc.clearRect(0, 0, W, H);
    fc.globalCompositeOperation = "lighter"; for (const p of P) if (p.k !== "paper" && p.k !== "dust") paint(p);
    fc.globalCompositeOperation = "source-over"; for (const p of P) if (p.k === "paper" || p.k === "dust") paint(p);
    fc.globalAlpha = 1;
  })();

  // ---------- 글자 ----------
  function floaty(text, x, y, color = "#ffcf4a", size = 22) {
    const d = document.createElement("div"); d.className = "floaty"; d.textContent = text;
    Object.assign(d.style, { left: x + "px", top: y + "px", color, fontSize: size + "px" });
    document.body.appendChild(d); setTimeout(() => d.remove(), 1500);
  }
  const countUp = (el, a, b, ms, f, onTick, hurry) => new Promise((res) => {
    const t0 = performance.now();
    (function g() { const t = hurry?.() ? 1 : Math.min(1, (performance.now() - t0) / ms), e = 1 - Math.pow(1 - t, 3), v = a + (b - a) * e; el.textContent = f(v); onTick?.(v); if (t < 1) requestAnimationFrame(g); else res(); })();
  });

  return { P, PAL, clear: () => { P.length = 0; era++; }, burst, rocket, show, confetti, dust, sparkle, coins, floaty, countUp, shake, size: () => [W, H] };
}
