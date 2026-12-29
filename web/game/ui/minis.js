// 지도 위 기회 두 가지 — 주사위(운) · 퍼즐(실력). 판과 점수는 엔진이 정하고 여기서는 누르기와 시간만 받는다.
// 규칙: MGM-06(둘레의 내 건물이 판을 정한다) · MGM-07(셈) · MGM-08(그만 = 0) · RUN-15(퍼즐 단계는 앞 단계를 빨리 풀면 열린다).
import { h, ic, fmt, wait, SEC, secIc } from "./base.js";
import { E } from "../index.js";

const PIP = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const face = (v) => `<span class="die" data-v="${v}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIP[v].includes(i + 1) ? "on" : ""}"></i>`).join("")}</span>`;
const open = (html) => { const el = h(`<div data-win><div class="dimmer dark"></div><div class="win mini">${html}</div></div>`); document.getElementById("ui").append(el); return el; };

/** 주사위. 돌려주는 것 = 다시 굴린 주사위 번호들, 닫으면 null(기회는 남는다) */
export function playDice({ state, ch, audio, fx }) {
  const ctx = E.ctxOf(state), near = E.around(state, ctx, ch.blockId), d0 = E.dice(state, ctx, ch, []);
  const el = open(`<div class="ribbon rb-gold">${ic("dice")} 주사위<small>둘레 내 건물의 부문만큼 굴린다</small></div>
    <div class="nearby">${near.sectors.length ? near.sectors.map((s) => secIc(s)).join("") : "<span>둘레에 내 건물이 없어 1개</span>"}</div>
    <div class="dices">${Array(d0.n).fill(0).map(() => face(6)).join("")}</div>
    <div class="calc num"></div><div class="foot"><button class="gbtn white" data-k="x">다음에</button><button class="gbtn" data-k="roll">굴리기</button></div>`);
  const box = el.querySelector(".dices"), calc = el.querySelector(".calc"), go = el.querySelector('[data-k="roll"]'), x = el.querySelector('[data-k="x"]');
  const show = (d) => { calc.innerHTML = `<b>${fmt(d.chips)}</b> × <b>${d.mult}</b> = <strong>${fmt(d.score)}</strong>`; const top = {}; d.final.forEach((v) => (top[v] = (top[v] ?? 0) + 1)); [...box.children].forEach((e, i) => e.classList.toggle("same", d.mult > 1 && top[d.final[i]] === d.mult)); };
  const roll = async (vals, which) => { audio.play("dice"); for (let k = 0; k < 9; k++) { which.forEach((i) => { box.children[i].outerHTML = face(1 + Math.floor(Math.random() * 6)); box.children[i].classList.add("spin"); }); await wait(55 + k * 9); } which.forEach((i) => (box.children[i].outerHTML = face(vals[i]))); audio.play("drop"); };
  return new Promise((done) => {
    const pick = new Set(); let stage = 0;
    x.onclick = () => { if (stage === 0) { el.remove(); done(null); } };
    go.onclick = async () => {
      if (stage === 9) return;
      if (stage === 0) {
        stage = 9; x.style.visibility = "hidden"; await roll(d0.first, d0.first.map((_, i) => i)); show(d0); stage = 1; go.textContent = "이대로 받기";
        [...box.children].forEach((e, i) => { e.classList.add("tap"); e.onclick = () => { if (stage !== 1) return; pick.has(i) ? pick.delete(i) : pick.add(i); e.classList.toggle("pick", pick.has(i)); audio.play("click"); go.textContent = pick.size ? `${pick.size}개 다시 굴리기` : "이대로 받기"; }; });
        return;
      }
      stage = 9; const re = [...pick].sort((a, b) => a - b), d = E.dice(state, ctx, ch, re);
      if (re.length) { await roll(d.final, re); show(d); }
      audio.play(d.mult > 1 ? "good" : "coin"); fx.coins(innerWidth / 2, innerHeight * 0.45, 20 * d.mult); await wait(900); el.remove(); done(re);
    };
  });
}

/** 퍼즐. 돌려주는 것 = {level, sec, grid} · {level, sec, giveUp} · null(시작 전에 닫음) */
export function playPuzzle({ state, ch, audio, fx, openLevel = 1 }) {
  const ctx = E.ctxOf(state), near = E.around(state, ctx, ch.blockId), chip = ctx.coef.get("mini.puzzle.chip"), times = ctx.coef.get("mini.puzzle.timeSec");
  const el = open(`<div class="ribbon rb-blue">${ic("puzzle")} 퍼즐<small>가로·세로·칸마다 숫자가 한 번씩</small></div>
    <div class="levels">${[1, 2, 3].map((l) => `<button class="opt" data-l="${l}" ${l > openLevel ? "disabled" : ""}>${l > openLevel ? ic("lock") : `<span class="gridic g${l}"></span>`}<b>${["4×4", "6×6", "9×9"][l - 1]}</b><span class="num">${fmt(chip[l - 1])} ~ ${fmt(chip[l - 1] * 3)}</span></button>`).join("")}</div>
    ${near.edu ? `<div class="nearby">${secIc("edu")}<span>둘레 ${SEC.edu} 건물 ${near.edu}곳 → 힌트 추가</span></div>` : ""}<div class="foot"><button class="gbtn white" data-k="x">다음에</button></div>`);
  return new Promise((done) => {
    el.querySelector('[data-k="x"]').onclick = () => { el.remove(); done(null); };
    el.querySelectorAll("[data-l]").forEach((b) => (b.onclick = () => play(+b.dataset.l)));
    function play(level) {
      const pz = E.puzzle(state, ctx, ch, level), N = pz.N, grid = [...pz.grid], t0 = performance.now(); let sel = grid.indexOf(0), over = false;
      const w = el.querySelector(".win");
      w.innerHTML = `<div class="ribbon rb-blue">${ic("puzzle")} ${N}×${N}<small class="num" data-k="t"></small></div><div class="pzt"><u></u></div><div class="pz n${N}" style="--n:${N}"></div><div class="pad">${Array.from({ length: N }, (_, i) => `<button>${i + 1}</button>`).join("")}<button data-e>${ic("undo")}</button></div><div class="foot"><button class="gbtn white" data-k="x">그만</button></div>`;
      const G = w.querySelector(".pz"), T = w.querySelector('[data-k="t"]'), bar = w.querySelector(".pzt u"), [fast, mid] = times[level - 1];
      const box = (i) => Math.floor(Math.floor(i / N) / pz.bh) * (N / pz.bw) + Math.floor((i % N) / pz.bw);
      const clash = (i) => grid[i] && grid.some((v, j) => j !== i && v === grid[i] && (Math.floor(j / N) === Math.floor(i / N) || j % N === i % N || box(j) === box(i)));
      const draw = () => { G.innerHTML = grid.map((v, i) => `<button data-i="${i}" class="${pz.grid[i] ? "fix" : ""} ${i === sel ? "sel" : ""} ${clash(i) ? "bad" : ""} ${v && sel >= 0 && v === grid[sel] ? "same" : ""} ${(i % N) % pz.bw === 0 && i % N ? "bl" : ""} ${Math.floor(i / N) % pz.bh === 0 && i >= N ? "bt" : ""}">${v || ""}</button>`).join(""); G.querySelectorAll("button").forEach((b) => (b.onclick = () => { sel = +b.dataset.i; draw(); })); };
      const sec = () => (performance.now() - t0) / 1000;
      const end = async (r) => { over = true; clearInterval(tm); removeEventListener("keydown", key); if (!r.giveUp) { const s = E.puzzleScore(ctx.coef, level, r.sec); audio.play("good"); fx.confetti(80); T.textContent = `×${s.mult} = ${fmt(s.score)}`; G.classList.add("won"); await wait(1300); } el.remove(); done(r); };
      const put = (v) => { if (over || sel < 0 || pz.grid[sel]) return; grid[sel] = v; audio.play(v ? (clash(sel) ? "undo" : "click") : "undo"); draw(); if (grid.every((x, i) => x === pz.sol[i])) end({ level, sec: Math.round(sec()), grid }); };
      const key = (e) => { if (/^[1-9]$/.test(e.key) && +e.key <= N) put(+e.key); else if (e.key === "Backspace" || e.key === "0") put(0); else if (e.key.startsWith("Arrow")) { const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -N, ArrowDown: N }[e.key]; sel = (sel + d + N * N) % (N * N); draw(); } else return; e.preventDefault(); e.stopPropagation(); };
      addEventListener("keydown", key);
      const tm = setInterval(() => { const s = sec(), m = s <= fast ? 3 : s <= mid ? 2 : 1; T.textContent = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")} · ×${m}`; bar.style.width = `${Math.max(0, 100 - (s <= fast ? s / fast : s <= mid ? (s - fast) / (mid - fast) : 1) * 100)}%`; bar.style.background = m === 3 ? "var(--ok)" : m === 2 ? "var(--gold)" : "var(--bad)"; }, 200);
      w.querySelectorAll(".pad button").forEach((b) => (b.onclick = () => put(b.dataset.e !== undefined ? 0 : +b.textContent)));
      w.querySelector('[data-k="x"]').onclick = () => end({ level, sec: Math.round(sec()), giveUp: true });
      draw();
    }
  });
}
