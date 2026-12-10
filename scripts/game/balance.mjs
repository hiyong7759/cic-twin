// 밸런스 실행기 — 숫자를 사람이 찍지 않고, 「만족해야 할 조건」을 재고 레버 전부를 움직여 가장 잘 맞는 값을 찾는다.
// 규칙: BAL-14(자동 조정: 살아 있는 레버 → 넓게 뿌리기 → 좁히기 → 확인) · BAL-16(축소판 기준) · BAL-13(레버)
//       · ENG-06(레버가 아닌 값은 못 건드린다) · BAL-09(초회 플레이 기준). 기준·탐색 설정은 balance.json(「설정 값」 표).
// 쓰기: node scripts/game/balance.mjs [--task t1] [--out docs/sim-balance.md] [--apply]
import { writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { withLevers } from "../../web/game/engine/coef.js";
import { rng } from "../../web/game/engine/rng.js";
import { loadData, makeBotSet, playGame } from "./runner.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };

const CRIT = [
  { id: "bronze", label: "🥉 달성률" },
  { id: "silver", label: "🥈 달성률" },
  { id: "gold", label: "🥇 달성률" },
  { id: "loss", label: "실패율(패배로 끝난 판)" },
  { id: "idle", label: "할 일 없는 달" },
];

// BAL-16 기준 범위 — balance.json 의 crit.<과제>.<기준>
export function criteria(data, taskId = "t1") {
  return CRIT.map((c) => {
    const r = data.balance[`crit.${taskId}.${c.id}`];
    if (!r) throw new Error(`BAL-16: balance.json 에 crit.${taskId}.${c.id} 가 없다`);
    return { ...c, lo: r[0], hi: r[1] };
  });
}

const pct = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };

// 측정: normal(켜진 세 부문 각각) × 시드 N 판. 판정은 엔진이 낸 ended 로만 읽는다.
export function measure(data, coef, seeds, taskId = "t1") {
  const bots = makeBotSet(data);
  const on = data.tasks.find((t) => t.id === taskId).sectorsOn;
  const games = [];
  for (const s of on) for (let seed = 1; seed <= seeds; seed++) games.push({ s, ...playGame(data, { seed, taskId, bot: bots.normal(s), coef }) });
  const n = games.length;
  const bronze = games.filter((g) => g.state.ended.medals.bronze === true).length / n;
  const silvers = games.filter((g) => g.state.ended.medals.silver === true);
  const silver = silvers.length / n;
  const loss = games.filter((g) => ["taskFail", "crisis", "extinct"].includes(g.state.ended.reason)).length / n;
  const idle = games.reduce((a, g) => a + g.stat.idleMonths, 0) / games.reduce((a, g) => a + g.stat.months, 0);
  // 🥇 문턱(BAL-16): 전체 판 중 crit 🥇 범위 가운데 비율이 🥇 이 되는 점수. 🥈 이 그보다 적으면 🥈 판 전부가 🥇
  const gr = data.balance[`crit.${taskId}.gold`];
  const goldShare = (gr[0] + gr[1]) / 2;
  const goldV = silvers.length ? pct(silvers.map((g) => g.state.ended.score), Math.max(0, 1 - goldShare / silver)) : null;
  const gold = goldV === null ? 0 : silvers.filter((g) => g.state.ended.score >= goldV).length / n;
  const detail = Object.fromEntries(on.map((s) => {
    const b = games.filter((g) => g.s === s);
    return [s, {
      bronze: b.filter((g) => g.state.ended.medals.bronze === true).length / b.length,
      loss: b.filter((g) => ["taskFail", "crisis", "extinct"].includes(g.state.ended.reason)).length / b.length,
      pop: b.reduce((a, g) => a + g.state.pop.night / g.state.pop0.night, 0) / b.length,
    }];
  }));
  return { n, bronze, silver, gold, loss, idle, goldV, detail };
}

// 어긋남 점수(BAL-14) = Σ 범위 밖 거리 ÷ 범위 폭. 같으면 범위 가운데에 가까운 쪽(작은 덧점수)
export function mismatch(m, crit) {
  let sum = 0, center = 0;
  const per = {};
  for (const c of crit) {
    const v = m[c.id], w = c.hi - c.lo || 1;
    const d = v < c.lo ? c.lo - v : v > c.hi ? v - c.hi : 0;
    per[c.id] = d / w;
    sum += per[c.id];
    center += Math.abs(v - (c.lo + c.hi) / 2) / w;
  }
  return { sum, per, score: sum + 0.01 * center };
}

// ---- 레버를 변수 하나씩으로: 숫자 하나는 그 값, 묶음 값(객체·배열)은 배율 하나(×0.5~×2)
const SCALE = [0.5, 2];
export function params(data) {
  const out = [];
  for (const [k, e] of Object.entries(data.coef.entries)) {
    if (!e.lever || e.min === null || e.max === null || e.value === null) continue;
    if (typeof e.value === "number") { if (e.max > e.min) out.push({ k, lo: e.min, hi: e.max, x0: e.value, nested: false }); }
    else out.push({ k, lo: SCALE[0], hi: SCALE[1], x0: 1, nested: true });
  }
  return out;
}

function roundKey(data, k, v) {
  const r = data.balance["tune.round"]?.[k];
  if (r) return Number((Math.round(v / r) * r).toPrecision(10));
  if (data.balance["tune.int"].includes(k)) return Math.round(v);
  return Number(v.toPrecision(4));
}

function scaleNested(data, v, s, lo, hi, field) {
  if (typeof v === "number") {
    let x = Math.min(hi, Math.max(lo, v * s));
    x = data.balance["tune.intFields"].includes(field) ? Math.round(x) : Number(x.toPrecision(4));
    return Math.min(hi, Math.max(lo, x));
  }
  if (v === null || typeof v !== "object") return v; // 글자·참거짓은 그대로
  if (Array.isArray(v)) return v.map((y, i) => scaleNested(data, y, s, lo[i], hi[i], field));
  return Object.fromEntries(Object.entries(v).map(([f, y]) => [f, scaleNested(data, y, s, lo[f], hi[f], f)]));
}

// 변수 값 → withLevers 에 넣을 실제 계수 값(반올림·범위 자르기 포함)
export function concrete(data, P, x) {
  const ch = {};
  P.forEach((p, i) => {
    const e = data.coef.entries[p.k];
    const v = p.nested ? scaleNested(data, e.value, x[i], e.min, e.max, p.k.split(".").pop())
      : Math.min(e.max, Math.max(e.min, roundKey(data, p.k, x[i])));
    if (JSON.stringify(v) !== JSON.stringify(e.value)) ch[p.k] = v;
  });
  return ch;
}

export function tune(data, { taskId = "t1", log = () => {} } = {}) {
  const B = data.balance;
  const crit = criteria(data, taskId);
  const all = params(data);
  const seeds = B["tune.seeds"];
  const cache = new Map();
  const evalX = (P, x) => {
    const ch = concrete(data, P, x);
    const key = JSON.stringify(ch);
    if (!cache.has(key)) {
      let r;
      try { const m = measure(data, withLevers(data.coef, ch), seeds, taskId); r = { m, mm: mismatch(m, crit), ch }; }
      catch (e) { r = { m: null, mm: { sum: Infinity, score: Infinity, per: {} }, ch, error: e.message }; } // 판이 시작되지 못하는 조합 = 불가
      cache.set(key, r);
    }
    return cache.get(key);
  };
  const same = (a, b) => (a.m && b.m ? crit.every((c) => Math.abs(a.m[c.id] - b.m[c.id]) < 1e-9) : false);

  // 1. 살아 있는 레버 — 최소·최대로 바꿔도 기준 값이 안 변하면 뺀다
  const base = evalX(all, all.map((p) => p.x0));
  const alive = [], dead = [];
  for (const [i, p] of all.entries()) {
    const at = (v) => { const x = all.map((q) => q.x0); x[i] = v; return evalX(all, x); };
    (same(at(p.lo), base) && same(at(p.hi), base) ? dead : alive).push(p);
  }
  log(`살아 있는 레버 ${alive.length} / ${all.length}`);
  const P = alive;
  let x = P.map((p) => p.x0), best = evalX(P, x);
  const start = best;

  // 2. 넓게 뿌리기
  let draw = 0;
  const u = () => rng(1, "bot", "tune", draw++);
  for (let s = 0; s < B["tune.samples"] && best.mm.sum > 0; s++) {
    const y = P.map((p) => p.lo + (p.hi - p.lo) * u());
    const r = evalX(P, y);
    if (r.mm.score < best.mm.score) { x = y; best = r; log(`뿌리기 ${s + 1}: 어긋남 ${r.mm.sum.toFixed(3)}`); }
  }

  // 3. 좁히기 — 레버마다 ± 한 걸음, 나아진 게 없으면 걸음 반
  let step = B["tune.step"];
  for (let round = 1; round <= B["tune.rounds"] && step >= B["tune.minStep"]; round++) {
    let improved = false;
    for (const [i, p] of P.entries()) {
      for (const dir of [1, -1]) {
        const y = [...x];
        y[i] = Math.min(p.hi, Math.max(p.lo, y[i] + dir * step * (p.hi - p.lo)));
        if (y[i] === x[i]) continue;
        const r = evalX(P, y);
        if (r.mm.score < best.mm.score - 1e-12) { x = y; best = r; improved = true; break; }
      }
    }
    log(`좁히기 ${round}바퀴 (걸음 ${step}): 어긋남 ${best.mm.sum.toFixed(3)}`);
    if (!improved) step /= 2;
  }

  // 4. 확인 — 더 많은 시드로
  const final = measure(data, withLevers(data.coef, best.ch), B["tune.finalSeeds"], taskId);
  const fmm = mismatch(final, crit);
  return { crit, start: start.m, m: final, mm: fmm, changes: best.ch, alive: alive.map((p) => p.k), dead: dead.map((p) => p.k), tried: cache.size, pass: fmm.sum === 0 };
}

const fmt = (x) => (x === null || x === undefined ? "—" : (x * 100).toFixed(1) + "%");
const show = (v) => (typeof v === "object" ? "`" + JSON.stringify(v) + "`" : String(v));
export function report(res, data, taskId) {
  const rows = res.crit.map((c) => `| ${c.label} | ${fmt(c.lo)}~${fmt(c.hi)} | ${fmt(res.start[c.id])} | ${fmt(res.m[c.id])} | ${res.mm.per[c.id] === 0 ? "통과" : "어긋남"} |`);
  const ch = Object.entries(res.changes).map(([k, v]) => `| \`${k}\` | ${show(data.coef.entries[k].value)} | ${show(v)} |`);
  return `# 밸런스 실행 결과 — 과제 ${taskId}(BAL-14·16)

생성: \`node scripts/game/balance.mjs\` — 이 파일은 실행기가 쓴다. 합성 자료(BLK-09). 탐색 ${data.balance["tune.seeds"]}시드, 확인 ${data.balance["tune.finalSeeds"]}시드 × normal(켜진 부문마다) = ${res.m.n}판. 잰 조합 ${res.tried}개.

| 기준 | 범위 | 처음 | 찾은 값 | |
|---|---|---|---|---|
${rows.join("\n")}

- 결과: **${res.pass ? "통과" : "어긋남 남음 — 가장 가까이 간 값"}** · 🥇 문턱 점수 ${res.m.goldV === null ? "—" : Math.round(res.m.goldV)}
- 부문별: ${Object.entries(res.m.detail).map(([k, v]) => `${k} 🥉 ${fmt(v.bronze)} · 패배 ${fmt(v.loss)} · 인구 ${(v.pop * 100).toFixed(1)}%`).join(" / ")}
- 살아 있는 레버 ${res.alive.length}개 · 이 과제에서 기준을 안 움직이는 레버 ${res.dead.length}개

## 바뀐 값

| 키 | 처음 | 찾은 값 |
|---|---|---|
${ch.join("\n") || "| — | | |"}

## 살아 있는 레버

${res.alive.map((k) => `\`${k}\``).join(" · ")}
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = loadData();
  const taskId = arg("--task", "t1");
  const t0 = Date.now();
  const res = tune(data, { taskId, log: (s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${s}`) });
  console.log(JSON.stringify({ start: res.start, found: res.m, pass: res.pass, changes: res.changes }, null, 1));
  const out = arg("--out", null);
  if (out) writeFileSync(join(ROOT, out), report(res, data, taskId));
  if (process.argv.includes("--apply") && Object.keys(res.changes).length) {
    const f = join(mkdtempSync(join(tmpdir(), "coef-")), "changes.json");
    writeFileSync(f, JSON.stringify(res.changes));
    execFileSync("python3", [join(ROOT, "scripts/docs/apply_coef.py"), f], { stdio: "inherit" });
  }
}
