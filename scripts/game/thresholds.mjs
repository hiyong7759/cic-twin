// 문턱 정하기 — 🥇 점수와 등급 문턱을 사람이 찍지 않고 봇이 낸 점수 분포에서 읽는다.
// 규칙: BAL-15(SA 5% · A 20% · B 50% · C 80%) · BAL-16(🥇 = 상위 20%) · BAL-09(초회).
// 쓰기: node scripts/game/thresholds.mjs [--real] [--tasks t1,t2,t3,std] [--seeds 10] [--out 파일.json]
//   --real 은 지도에서 만든 자료(web/data/game)로 잰다. 플레이어가 하는 판이 이 자료라 문턱은 이것으로 정한다.
import { writeFileSync } from "node:fs";
import { loadData, makeBotSet, playGame } from "./runner.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const data = loadData({ real: process.argv.includes("--real") });
const bots = makeBotSet(data), seeds = Number(arg("--seeds", 10)), out = {};
const top = (a, p) => a[Math.min(a.length - 1, Math.max(0, Math.floor((1 - p) * a.length)))];
const nice = (x) => { const u = Math.pow(10, Math.max(2, Math.floor(Math.log10(Math.max(1, x))) - 1)); return Math.round(x / u) * u; }; // 보이는 숫자는 두 자리만
for (const id of arg("--tasks", "t1,t2,t3,std").split(",")) {
  const task = data.tasks.find((t) => t.id === id), games = [];
  for (const s of task.sectorsOn) for (let seed = 1; seed <= seeds; seed++) for (const b of id === "std" && seed % 2 ? [bots.normal(s), bots.focus(s)] : [bots.normal(s)]) games.push(playGame(data, { seed, taskId: id, bot: b }).state);
  const alive = games.filter((g) => ["term", "taskDone", "taskFail"].includes(g.ended.reason) && g.month === g.length);
  const sc = alive.map((g) => g.ended.score).sort((a, b) => a - b), pct = (k) => ((100 * games.filter((g) => g.ended.medals[k] === true).length) / games.length).toFixed(0);
  if (id === "std") out.grades = { SA: nice(top(sc, 0.05)), A: nice(top(sc, 0.2)), B: nice(top(sc, 0.5)), C: nice(top(sc, 0.8)), D: 0 };
  else { // 🥈 조건까지 넘긴 판이 20% 가 안 되면(봇이 그 목표를 노리지 않는 과제) 전체 판의 점수로 정한다
    const silver = games.filter((g) => g.ended.medals.silver).length / games.length >= 0.2;
    out[`goal.${id}.goldScore`] = nice(top(games.map((g) => (!silver || g.ended.medals.silver ? g.ended.score : 0)).sort((a, b) => a - b), 0.2));
  }
  console.log(`${id}: ${games.length}판 · 끝까지 ${alive.length} · 🥉 ${pct("bronze")}% · 🥈 ${pct("silver")}% · 점수 가운데 ${Math.round(top(sc, 0.5))} · 집적 평균 ${(games.reduce((a, g) => a + Object.keys(g.aggs).length, 0) / games.length).toFixed(1)} · 선포 ${((100 * games.filter((g) => g.main.declared).length) / games.length).toFixed(0)}%`);
}
console.log(JSON.stringify(out));
if (arg("--out")) writeFileSync(arg("--out"), JSON.stringify(out));
