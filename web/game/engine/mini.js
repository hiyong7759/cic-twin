// 미니게임 — 내가 지은 자리가 놀이판이 된다. 핀볼(분기·연말) · 주사위 · 퍼즐. 점수는 연점수에 더하는 한 줄이다.
// 규칙: MGM-01~08. 계산은 사칙연산과 제곱근만 쓰고 흔들림은 줄기 「mini」 에서만 뽑는다(기기마다 같은 결과, MGM-04).
import { rng } from "./rng.js";
import { buildingSector } from "./spec.js";

const GROUP = { housing: "chip", edu: "chip", care: "chip", green: "chip", traffic: "kick", shop: "mult", industry: "mult", tech: "mult", culture: "mult" };
const BALL_R = 0.02, PEG_R = 0.013, MIN_SPAN = 600, SCREEN = 1.5, MAX_STEPS = 6000;
export const miniOn = (state, k) => Array.isArray(state.features.mini) && state.features.mini.includes(k);

// ---------- 핀볼 판(MGM-05): x = 화면 짧은 쪽 0~1, y = 긴 쪽 0~L ----------
export function board(state, ctx) {
  const coef = ctx.coef;
  const list = Object.entries(state.buildings).filter(([, b]) => !b.vacant).map(([id, b]) => {
    const bl = ctx.blockMap.get(b.blockId);
    return { id, g: GROUP[buildingSector(ctx, b)], blockId: b.blockId, x: bl.centroid[0], y: bl.centroid[1], score: b.score, count: b.count };
  });
  const L = Math.max(2, Math.min(6, coef.get("mini.pinball.lenPerPin") * list.length)) * SCREEN;
  // 같은 묶음이 이웃 블록이면 한 핀으로
  const parent = list.map((_, i) => i);
  const root = (i) => { while (parent[i] !== i) i = parent[i]; return i; };
  for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) {
    if (list[i].g !== list[j].g) continue;
    if (list[i].blockId === list[j].blockId || ctx.blockMap.get(list[i].blockId).nbr.includes(list[j].blockId)) parent[root(i)] = root(j);
  }
  const by = new Map();
  list.forEach((b, i) => { const r = root(i); if (!by.has(r)) by.set(r, []); by.get(r).push(b); });
  const xs = list.map((b) => b.x), ys = list.map((b) => b.y);
  const cx = list.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, cy = list.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0;
  const sx = Math.max(MIN_SPAN, Math.max(...xs, 0) - Math.min(...xs, Infinity)), sy = Math.max(MIN_SPAN, Math.max(...ys, 0) - Math.min(...ys, Infinity));
  const pins = [...by.values()].map((v) => {
    const mx = v.reduce((a, b) => a + b.x, 0) / v.length, my = v.reduce((a, b) => a + b.y, 0) / v.length;
    return {
      kind: v[0].g, n: v.length, ids: v.map((b) => b.id),
      value: v.reduce((a, b) => a + b.score, 0) / v.length,
      x: 0.5 + ((my - cy) / sy) * 0.7, y: L * (0.5 + ((mx - cx) / sx) * 0.72),
      r: Math.min(0.1, 0.045 + 0.014 * Math.sqrt(v.length - 1)),
    };
  });
  // 겹친 핀은 서로 밀어 떼어 놓는다
  for (let k = 0; k < 30; k++) for (let i = 0; i < pins.length; i++) for (let j = 0; j < i; j++) {
    const a = pins[i], b = pins[j], need = a.r + b.r + BALL_R * 2.6;
    let dx = a.x - b.x, dy = a.y - b.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d >= need) continue;
    if (d < 1e-6) { dx = 0; dy = 1; d = 1; }
    const f = (need - d) / 2 / d;
    a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f;
  }
  for (const p of pins) { p.x = Math.max(p.r + 0.05, Math.min(0.95 - p.r, p.x)); p.y = Math.max(0.35, Math.min(L - 0.3, p.y)); }
  const pegs = [];
  for (let row = 0, y = 0.24; y < L - 0.16; row++, y += 0.15) for (let i = 0; i < 6; i++) {
    const x = (i + (row % 2 ? 0.95 : 0.45)) / 6.4;
    if (x > 0.96) continue;
    if (pins.some((p) => { const dx = p.x - x, dy = p.y - y; return Math.sqrt(dx * dx + dy * dy) < p.r + PEG_R + BALL_R * 2.6; })) continue;
    pegs.push({ x, y });
  }
  return { L, pins, pegs, slots: coef.get("mini.pinball.slots"), ballR: BALL_R, pegR: PEG_R };
}

// 공 하나. path = 화면이 그대로 따라 그리는 자리들, hits = 언제 무엇에 닿았나
export function runBall(coef, bd, seed, key, drop) {
  const P = coef.get("mini.pinball.phys");
  const base = coef.get("mini.pinball.baseChip"), share = coef.get("mini.pinball.chipShare"), step = coef.get("mini.pinball.multStep"), pegChip = coef.get("mini.pinball.pegChip");
  let x = Math.max(0.06, Math.min(0.94, drop)), y = 0, vx = 0, vy = 0.004, chips = 0, mult = 1, nh = 0, last = null;
  const path = [x, y], hits = [];
  const jit = () => (rng(seed, "mini", ...key, nh) - 0.5) * 2 * P.jitter;
  for (let t = 1; t <= MAX_STEPS && y < bd.L; t++) {
    vy += P.pull;
    const sp = Math.sqrt(vx * vx + vy * vy);
    if (sp > P.maxV) { vx *= P.maxV / sp; vy *= P.maxV / sp; }
    // 빠를수록 잘게 나눠 움직여 핀을 뚫고 지나가지 않게 한다
    for (let k = 0; k < 4; k++) {
      x += vx / 4; y += vy / 4;
      if (x < BALL_R) { x = BALL_R; vx = Math.abs(vx) * P.bounce; }
      if (x > 1 - BALL_R) { x = 1 - BALL_R; vx = -Math.abs(vx) * P.bounce; }
      if (y < 0) { y = 0; vy = Math.abs(vy) * P.bounce; }
      const touch = (ox, oy, r, power) => {
        const dx = x - ox, dy = y - oy, d = Math.sqrt(dx * dx + dy * dy);
        if (d >= r + BALL_R || d < 1e-9) return false;
        let nx = dx / d, ny = dy / d;
        nx += jit() ; const nl = Math.sqrt(nx * nx + ny * ny); nx /= nl; ny /= nl;
        const vn = vx * nx + vy * ny;
        if (vn < 0) { vx -= (1 + power) * vn * nx; vy -= (1 + power) * vn * ny; }
        const out = Math.sqrt(vx * vx + vy * vy), min = 0.008;
        if (out < min) { vx += nx * min; vy += ny * min; }
        x = ox + (dx / d) * (r + BALL_R + 1e-4); y = oy + (dy / d) * (r + BALL_R + 1e-4);
        nh++;
        return true;
      };
      for (let i = 0; i < bd.pins.length; i++) {
        const p = bd.pins[i];
        if (!touch(p.x, p.y, p.r, p.kind === "kick" ? P.kick : P.bounce)) continue;
        if (last === i && hits.length && t - hits[hits.length - 1].t < 6) continue; // 붙어서 구르는 동안은 한 번으로 센다
        last = i;
        if (p.kind === "chip") chips += (base + share * p.value) * p.n;
        else if (p.kind === "mult") mult *= 1 + (step - 1) * p.n;
        else chips += pegChip;
        hits.push({ t, pin: i, kind: p.kind, chips, mult });
      }
      for (let i = 0; i < bd.pegs.length; i++) if (touch(bd.pegs[i].x, bd.pegs[i].y, PEG_R, P.bounce)) { chips += pegChip; last = null; hits.push({ t, peg: i, kind: "peg", chips, mult }); }
    }
    path.push(x, y);
  }
  const slot = Math.min(bd.slots.length - 1, Math.floor(x * bd.slots.length));
  return { path, hits, chips, mult, slot, slotMult: bd.slots[slot], score: chips * mult * bd.slots[slot] };
}

export function pinball(state, ctx, pend, drops) {
  const bd = board(state, ctx);
  const balls = Array.from({ length: pend.balls }, (_, i) => runBall(ctx.coef, bd, state.seed, ["ball", pend.month, i], drops[i] ?? 0.5));
  return { board: bd, balls, score: balls.reduce((a, b) => a + b.score, 0) };
}

// 핀볼 차례가 왔다 — 가운데로 떨어뜨린 점수를 먼저 적어 두고(건너뛰기와 같다, MGM-08) 플레이어가 고르면 바꾼다
export function openPinball(state, ctx, size, checks = 0) {
  if (!miniOn(state, size === "year" ? "pinballYear" : "pinballQuarter")) return;
  const balls = size === "year" ? ctx.coef.get("mini.pinball.ballsYear") + checks : ctx.coef.get("mini.pinball.ballsQuarter");
  const pend = { kind: "pinball", size, balls, month: state.month };
  pend.score = pinball(state, ctx, pend, []).score;
  state.pinball = pend;
  state.year.mini.push({ kind: "pinball", month: state.month, size, score: pend.score });
}

// 그 해 미니게임 몫(MGM-03) — 연점수의 mini.cap 배까지
export const miniShare = (coef, list, yearScore) => Math.min(list.reduce((a, m) => a + m.score, 0), Math.max(0, yearScore) * coef.get("mini.cap"));

// ---------- 둘레(MGM-06): 기회 블록 + 이웃 블록의 내 건물 ----------
export function around(state, ctx, blockId) {
  const near = new Set([blockId, ...(ctx.blockMap.get(blockId)?.nbr ?? [])]);
  const mine = Object.values(state.buildings).filter((b) => !b.vacant && near.has(b.blockId));
  const ss = mine.map((b) => buildingSector(ctx, b));
  return { sectors: [...new Set(ss)], edu: ss.filter((s) => s === "edu").length };
}

// ---------- 주사위(MGM-07) ----------
export function dice(state, ctx, ch, reroll = []) {
  const n = Math.max(1, Math.min(5, around(state, ctx, ch.blockId).sectors.length));
  const eye = (k, r) => 1 + Math.floor(rng(state.seed, "mini", "dice", ch.id, k, r) * 6);
  const first = Array.from({ length: n }, (_, k) => eye(k, 0));
  const final = first.map((v, k) => (reroll.includes(k) ? eye(k, 1) : v));
  const cnt = {};
  for (const v of final) cnt[v] = (cnt[v] ?? 0) + 1;
  const mult = Math.max(...Object.values(cnt));
  const chips = final.reduce((a, b) => a + b, 0) * ctx.coef.get("mini.dice.chipPerPip");
  return { n, first, final, chips, mult, score: chips * mult };
}

// ---------- 퍼즐(MGM-07): 답이 하나뿐인 판 ----------
const SHAPE = [[4, 2, 2], [6, 2, 3], [9, 3, 3]]; // [한 변, 상자 높이, 상자 너비]
export function puzzle(state, ctx, ch, level) {
  const [N, bh, bw] = SHAPE[level - 1];
  const u = (...k) => rng(state.seed, "mini", "puz", ch.id, level, ...k);
  const shuffle = (a, tag) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(u(tag, i) * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const rows = shuffle(range(N / bh), "rb").flatMap((b) => shuffle(range(bh), "r" + b).map((r) => b * bh + r));
  const cols = shuffle(range(N / bw), "cb").flatMap((b) => shuffle(range(bw), "c" + b).map((c) => b * bw + c));
  const nums = shuffle(range(N), "n");
  const sol = rows.flatMap((r) => cols.map((c) => 1 + nums[(bw * (r % bh) + Math.floor(r / bh) + c) % N]));
  const want = Math.min(N * N - 1, ctx.coef.get("mini.puzzle.hints")[level - 1] + around(state, ctx, ch.blockId).edu * ctx.coef.get("mini.puzzle.hintPerEdu"));
  const grid = [...sol];
  let left = N * N;
  for (const i of shuffle(range(N * N), "dig")) {
    if (left <= want) break;
    const keep = grid[i];
    grid[i] = 0;
    if (countSolutions(grid, N, bh, bw, 2) !== 1) grid[i] = keep; else left--;
  }
  return { N, bh, bw, grid, sol, hints: left };
}
export function countSolutions(g0, N, bh, bw, max) {
  const g = [...g0], R = Array(N).fill(0), C = Array(N).fill(0), B = Array(N).fill(0), full = (1 << N) - 1;
  const box = (i) => Math.floor(Math.floor(i / N) / bh) * (N / bw) + Math.floor((i % N) / bw);
  for (let i = 0; i < N * N; i++) if (g[i]) {
    const b = 1 << (g[i] - 1), r = Math.floor(i / N), c = i % N, x = box(i);
    if ((R[r] | C[c] | B[x]) & b) return 0;
    R[r] |= b; C[c] |= b; B[x] |= b;
  }
  let found = 0;
  const go = () => {
    let bi = -1, bm = 0, bc = 99;
    for (let i = 0; i < N * N; i++) if (!g[i]) {
      const m = full & ~(R[Math.floor(i / N)] | C[i % N] | B[box(i)]);
      let c = 0;
      for (let y = m; y; y &= y - 1) c++;
      if (c < bc) { bc = c; bi = i; bm = m; if (c === 0) return; }
    }
    if (bi < 0) { found++; return; }
    const r = Math.floor(bi / N), c = bi % N, x = box(bi);
    for (let m = bm; m && found < max; m &= m - 1) {
      const b = m & -m;
      g[bi] = 1; R[r] |= b; C[c] |= b; B[x] |= b;
      go();
      g[bi] = 0; R[r] ^= b; C[c] ^= b; B[x] ^= b;
    }
  };
  go();
  return found;
}
export function puzzleScore(coef, level, sec) {
  const [fast, mid] = coef.get("mini.puzzle.timeSec")[level - 1];
  const mult = sec <= fast ? 3 : sec <= mid ? 2 : 1, chips = coef.get("mini.puzzle.chip")[level - 1];
  return { mult, chips, score: chips * mult };
}

// ---------- 행동 {type:"mini", kind, …} 의 평가(MGM-04). 미리보기와 확정이 같이 쓴다 ----------
export function evalMini(state, ctx, a) {
  const no = (r) => ({ ok: false, reasons: [r], warnings: [], cost: 0, months: 0 });
  if (a.kind === "pinball") {
    if (!state.pinball) return no("지금은 핀볼 차례가 아니다");
    if (!Array.isArray(a.drops) || a.drops.length > state.pinball.balls || a.drops.some((x) => !(x >= 0 && x <= 1))) return no("떨어뜨릴 자리가 잘못됐다");
    return { ok: true, reasons: [], warnings: [], cost: 0, months: 0, score: pinball(state, ctx, state.pinball, a.drops).score };
  }
  const ch = (state.chances ?? []).find((c) => c.id === a.id && c.kind === a.kind);
  if (!ch || state.phase !== "run") return no("사라진 기회다");
  if (a.kind === "dice") {
    const d = dice(state, ctx, ch, a.reroll ?? []);
    return { ok: true, reasons: [], warnings: [], cost: 0, months: 0, score: d.score, dice: d };
  }
  if (!(a.level >= 1 && a.level <= 3) || !(a.sec >= 0)) return no("퍼즐 단계나 시간이 잘못됐다");
  if (a.giveUp) return { ok: true, reasons: [], warnings: [], cost: 0, months: 0, score: 0 };
  const pz = puzzle(state, ctx, ch, a.level);
  if (!Array.isArray(a.grid) || a.grid.length !== pz.sol.length || a.grid.some((v, i) => v !== pz.sol[i])) return no("아직 다 못 풀었다");
  return { ok: true, reasons: [], warnings: [], cost: 0, months: 0, ...puzzleScore(ctx.coef, a.level, a.sec) };
}

export function applyMini(state, ctx, a, p, resettle) {
  if (a.kind === "pinball") {
    const list = state.phase === "run" ? state.year.mini : state.yearScores[state.yearScores.length - 1].mini;
    const row = list.find((m) => m.kind === "pinball" && m.month === state.pinball.month);
    row.score = p.score;
    state.pinball = null;
    if (state.phase !== "run") resettle(state, ctx); // 연말·끝에서는 이미 닫은 해의 점수를 다시 낸다
    return;
  }
  state.chances = state.chances.filter((c) => c.id !== a.id);
  state.year.mini.push({ kind: a.kind, month: state.month, score: p.score });
}
