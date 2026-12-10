// 밸런스 실행기 — 숫자를 사람이 찍지 않고, 「만족해야 할 조건」을 재고 어긋나면 레버만 돌린다.
// 규칙: BAL-14(자동 조정) · BAL-16(축소판 기준 넷) · BAL-13(레버) · ENG-06(레버가 아닌 값은 못 건드린다) · BAL-09(초회 플레이 기준).
// 쓰기: node scripts/game/balance.mjs [--seeds 50] [--max 60] [--out docs/sim-balance.md]
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { withLevers } from "../../web/game/engine/coef.js";
import { loadData, makeBotSet, playGame } from "./runner.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SEEDS = Number(arg("--seeds", 50));
const MAX_ITER = Number(arg("--max", 60)); // BAL-14 「최대 60회」
const OUT = arg("--out", null);
const SECTORS = ["housing", "edu", "care", "green", "traffic", "shop", "industry", "tech", "culture"];

// BAL-16 기준 넷 — [이름, 최소, 최대]. 폭 = 어긋남 점수의 눈금(BAL-14)
export const CRITERIA = [
  { id: "bronze", label: "🥉 달성률", lo: 0.60, hi: 0.85 },
  { id: "gold", label: "🥇 달성률", lo: 0.10, hi: 0.30 },
  { id: "loss", label: "실패율(패배로 끝난 판)", lo: 0.10, hi: 0.25 },
  { id: "idle", label: "할 일 없는 달", lo: 0, hi: 0.20 },
];

// 레버 — BAL-13 의 키를 쓴다. sign = 값을 올리면 게임이 쉬워지면 +1. 「각 부문」 키는 아홉을 같이 움직인다(문서 표가 「각 x」 한 값).
const LEVERS = {
  bronze: [["money.perPop", 1], ["money.perM2", 1], ["cost.cardMult", -1], ["cost.monthsMult", -1], ["fill.gainPerCost", 1]],
  loss: [["judge.floor", -1], ["money.upkeepRate", -1], ["pop.outflowRate", -1], ["windBias", -1]],
  idle: [["money.perPop", 1], ["money.perM2", 1], ["cost.cardMult", -1]],
  gold: [["absorb.housingPeople", 1], ["pop.outflowRate", -1], ["pop.inflowRate", 1]],
};
const keysOf = (k) => (k === "cost.cardMult" || k === "fill.gainPerCost" ? SECTORS.map((s) => `${k}.${s}`) : [k]);

const pct = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };

// 측정: normal(세 부문) × 시드 N 판. 판정은 엔진이 낸 ended 로만 읽는다.
export function measure(data, coef, seeds = SEEDS) {
  const bots = makeBotSet(data);
  const games = [];
  for (const s of ["housing", "shop", "traffic"]) {
    for (let seed = 1; seed <= seeds; seed++) games.push({ s, ...playGame(data, { seed, bot: bots.normal(s), coef }) });
  }
  const n = games.length;
  const bronze = games.filter((g) => g.state.ended.medals.bronze === true).length / n;
  const loss = games.filter((g) => ["taskFail", "crisis", "extinct"].includes(g.state.ended.reason)).length / n;
  const idle = games.reduce((a, g) => a + g.stat.idleMonths, 0) / games.reduce((a, g) => a + g.stat.months, 0);
  // 🥇: 🥈 까지 닿은 판의 점수 분포에서 상위 20% 문턱(BAL-16: 이 비율이 나오는 점수를 v 로 적는다). 🥈 에 닿는 판이 없으면 정할 수 없다.
  const silvers = games.filter((g) => g.state.ended.medals.silver === true);
  const silverRate = silvers.length / n;
  // 전체 판의 약 20%(🥇 목표 범위 가운데)가 🥇 이 되는 점수. 🥈 이 20% 보다 적으면 🥈 판 전부가 🥇
  const goldV = silvers.length ? pct(silvers.map((g) => g.state.ended.score), Math.max(0, 1 - 0.2 / silverRate)) : null;
  const gold = goldV === null ? 0 : silvers.filter((g) => g.state.ended.score >= goldV).length / n;
  const by = (s) => games.filter((g) => g.s === s);
  const detail = Object.fromEntries(["housing", "shop", "traffic"].map((s) => [s, {
    bronze: by(s).filter((g) => g.state.ended.medals.bronze === true).length / by(s).length,
    loss: by(s).filter((g) => g.state.ended.month < g.state.length).length / by(s).length,
    popRatio: by(s).reduce((a, g) => a + g.state.pop.night / g.state.pop0.night, 0) / by(s).length,
    score: by(s).reduce((a, g) => a + g.state.ended.score, 0) / by(s).length,
  }]));
  const maxPop = Math.max(...games.map((g) => g.state.pop.night / g.state.pop0.night));
  return { n, bronze, gold, loss, idle, silverRate, goldV, maxPop, detail };
}

export function mismatch(m) {
  let sum = 0;
  const per = {};
  for (const c of CRITERIA) {
    const v = m[c.id];
    const d = v < c.lo ? c.lo - v : v > c.hi ? v - c.hi : 0;
    per[c.id] = d / (c.hi - c.lo);
    sum += per[c.id];
  }
  return { sum, per };
}

// 레버 한 걸음(±5%, 범위 안). 범위가 없거나 이미 끝이면 null
function stepCoef(coef, keys, sign, dir) {
  const ch = {};
  for (const k of keys) {
    const e = coef.entries[k];
    if (!e || !e.lever || e.min === null || e.value === null) return null;
    const cur = e.value;
    const nxt = Math.min(e.max, Math.max(e.min, cur * (1 + 0.05 * sign * dir) ));
    if (Math.abs(nxt - cur) < 1e-12) return null; // 이미 끝
    ch[k] = Number(nxt.toPrecision(6));
  }
  return ch;
}

export function tune(data, log = () => {}) {
  let coef = data.coef;
  let m = measure(data, coef);
  let best = mismatch(m);
  const start = { m, best };
  const dead = new Set();
  const changes = {}; // 최종 값
  const trail = [];
  for (let it = 1; it <= MAX_ITER; it++) {
    const off = CRITERIA.filter((c) => best.per[c.id] > 0 && LEVERS[c.id].length);
    if (!best.sum) break;
    let tried = false;
    for (const c of off) {
      const dir = m[c.id] < c.lo ? 1 : -1; // 부족하면 값을 올리는 쪽
      // 어긋난 방향 = 쉽게 해야 하는 쪽인가: bronze/idle/loss 는 어느 쪽이든 value 를 올리면 쉬움(bronze↑ 가 쉬움, loss↑ 는 어려움)
      const easier = c.id === "bronze" ? m.bronze < c.lo : c.id === "loss" ? m.loss > c.hi : c.id === "idle" ? m.idle > c.hi : false;
      const wantEasier = c.id === "bronze" ? easier : c.id === "loss" ? easier : easier;
      const lever = LEVERS[c.id].find(([k]) => !dead.has(`${c.id}:${k}:${wantEasier}`));
      if (!lever) continue;
      const [k, sign] = lever;
      const keys = keysOf(k);
      const ch = stepCoef(coef, keys, sign, wantEasier ? 1 : -1);
      tried = true;
      if (!ch) { dead.add(`${c.id}:${k}:${wantEasier}`); trail.push({ it, lever: k, result: "범위 끝" }); continue; }
      const trial = withLevers(coef, ch);
      const tm = measure(data, trial);
      const tb = mismatch(tm);
      if (tb.sum < best.sum - 1e-9) {
        coef = trial; m = tm; best = tb; Object.assign(changes, ch);
        trail.push({ it, lever: k, result: "받아들임", sum: tb.sum });
      } else {
        dead.add(`${c.id}:${k}:${wantEasier}`);
        trail.push({ it, lever: k, result: "안 됨", sum: tb.sum });
      }
      log(it, k, trail[trail.length - 1].result, tb.sum.toFixed(3));
      break; // 한 번에 하나
    }
    if (!tried) break;
  }
  return { coef, m, best, start, changes, trail, pass: best.sum === 0 };
}

const fmt = (x) => (x === null ? "—" : (x * 100).toFixed(1) + "%");
function report(res, seeds) {
  const m = res.m, s = res.start.m;
  const rows = CRITERIA.map((c) => `| ${c.label} | ${fmt(c.lo)}~${fmt(c.hi)} | ${fmt(s[c.id])} | ${fmt(m[c.id])} | ${res.best.per[c.id] === 0 ? "통과" : "어긋남"} |`);
  return `# 밸런스 실행 결과 — 축소판(BAL-16)

생성: \`node scripts/game/balance.mjs\` (실행기, ${seeds}시드 × normal 세 부문 = ${m.n}판, 합성 자료 BLK-09). 이 파일은 실행기가 쓴다.

| 기준 | 범위 | 처음 | 조정 뒤 | |
|---|---|---|---|---|
${rows.join("\n")}

- 결과: **${res.pass ? "통과 — 바뀐 레버를 모듈 표에 적었다" : "구조 문제 — 사용자에게 보고하고 멈춘다. 모듈 표는 바꾸지 않았다"}**
- 🥈 달성률 ${fmt(m.silverRate)} (🥇 은 🥈 에 닿은 판 안의 점수라서 🥈 이 0 이면 정할 수 없다) · 인구 최대 ${(m.maxPop * 100).toFixed(1)}% (🥈 조건 105%)
- 부문별(처음 값 기준 아님, 조정 뒤): ${Object.entries(m.detail).map(([k, v]) => `${k} 🥉 ${fmt(v.bronze)} · 일찍 끝남 ${fmt(v.loss)} · 인구 ${(v.popRatio * 100).toFixed(1)}%`).join(" / ")}
- 바뀐 레버(가장 가까이 간 값): ${Object.keys(res.changes).length ? Object.entries(res.changes).filter(([k]) => !/\\.(edu|care|green|industry|tech|culture)$/.test(k)).map(([k, v]) => `\`${k}\`=${v}`).join(" · ") : "없음"}

## 시도 기록
${res.trail.map((t) => `- ${t.it}회 \`${t.lever}\` ${t.result}${t.sum !== undefined ? ` (어긋남 ${t.sum.toFixed(3)})` : ""}`).join("\n") || "- 없음"}
`;
}

// 레버 하나를 범위 전체로 훑어 기준 값이 어디까지 움직이는지 본다(구조 문제 판단용, 조정은 하지 않는다)
export function sweep(data, keys, seeds = SEEDS) {
  const out = [];
  for (const base of keys) {
    const ks = keysOf(base);
    const e = data.coef.entries[ks[0]];
    if (!e || !e.lever || e.min === null || e.value === null) { out.push({ lever: base, skipped: "범위 없음/레버 아님" }); continue; }
    const points = [e.min, (e.min + e.value) / 2, e.value, (e.value + e.max) / 2, e.max];
    const rows = [];
    for (const v of points) {
      const c = withLevers(data.coef, Object.fromEntries(ks.map((k) => [k, Number(v.toPrecision(6))])));
      const m = measure(data, c, seeds);
      rows.push({ v: Number(v.toPrecision(4)), bronze: m.bronze, loss: m.loss, idle: m.idle, maxPop: m.maxPop, silver: m.silverRate });
    }
    out.push({ lever: base, rows });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes("--sweep")) {
  const data = loadData();
  const keys = ["money.perPop", "money.perM2", "money.upkeepRate", "cost.cardMult", "cost.monthsMult", "fill.gainPerCost", "judge.floor", "pop.outflowRate", "pop.inflowRate", "pop.settleRate", "pop.clamp", "pop.laborRate", "absorb.shopStores", "money.startCash", "absorb.housingPeople", "pop.m2PerResident"];
  for (const r of sweep(data, keys, Number(arg("--seeds", 20)))) {
    console.log(r.lever, r.skipped ?? "");
    for (const x of r.rows ?? []) console.log("  ", x.v, "🥉", x.bronze.toFixed(2), "loss", x.loss.toFixed(2), "idle", x.idle.toFixed(2), "maxPop", x.maxPop.toFixed(3), "🥈", x.silver.toFixed(2));
  }
  process.exit(0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = loadData();
  const res = tune(data, (it, k, r, s) => console.log(`${it} ${k} ${r} ${s}`));
  console.log(JSON.stringify({ start: res.start.m, now: res.m, pass: res.pass }, null, 1));
  if (OUT) writeFileSync(join(ROOT, OUT), report(res, SEEDS));
}
