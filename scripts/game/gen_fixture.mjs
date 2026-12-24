// 합성 블록·시작 상태 — 클라우드에는 지도 원본이 없어서 같은 모양의 자료를 판 번호처럼 시드로 만든다.
// 규칙: BLK-09 (400블록, 면적 로그정규, 기존 건물 0~12동, 시작 인구 약 26,000). 실제 자료가 오면 이 두 파일만 바뀐다.
// 쓰기: node scripts/game/gen_fixture.mjs --seed 1   → web/game/data/fixture/blocks.json · start.json
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { fnv1a } from "../../web/game/engine/rng.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const seedArg = process.argv.indexOf("--seed");
const SEED = seedArg > 0 ? Number(process.argv[seedArg + 1]) : 1;
const outArg = process.argv.indexOf("--out");   // 시험이 다른 곳에 만들어 견줄 때 쓴다
const OUT = outArg > 0 ? process.argv[outArg + 1] : join(ROOT, "web/game/data/fixture");
const C = JSON.parse(readFileSync(join(ROOT, "web/game/data/coef.json"), "utf8")).coef;
const cv = (k) => C[k].value;

// 시드 난수(엔진 줄기와 무관 — 이 스크립트 전용). 같은 시드면 같은 파일.
let st = fnv1a(`fixture:${SEED}`);
function rnd() {
  st = (st + 0x6d2b79f5) >>> 0;
  let t = st;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const wpick = (pairs) => {
  const tot = pairs.reduce((s, p) => s + p[1], 0);
  let x = rnd() * tot;
  for (const [k, w] of pairs) if ((x -= w) < 0) return k;
  return pairs[pairs.length - 1][0];
};

// BLK-09 의 업종 비율(주거 40 · 상권 18 · 산업 14 · 교육 6 · 의료복지 5 · 기술 4 · 문화관광 4)
const USE = [
  ["housing", 40], ["shop", 18], ["industry", 14], ["edu", 6], ["care", 5], ["tech", 4], ["culture", 4],
];
// 부문별 건물 연면적 중앙값(㎡) — 합성이라 근거 없음. 주거는 나중에 인구 26,000 에 맞춰 비례로 늘린다.
const M2 = { housing: 900, shop: 400, industry: 1000, edu: 1800, care: 600, tech: 1200, culture: 700 };
const USE_NAME = { housing: ["apt", "house"], shop: ["shop"], industry: ["factory", "warehouse"], edu: ["school"], care: ["clinic"], tech: ["lab"], culture: ["hall"] };
const LANDS = ["대", "전", "답", "잡", "임", "공원", "도로", "하천", "주차장"];
const NONE_LAND = new Set(["공원", "도로", "하천", "구거", "유지"]);
const BUILD_LAND = new Set(["대", "전", "답", "잡", "임"]);

const N = 400, COLS = 20, SPACING = 250;
const blocks = [];
let bseq = 0;
for (let i = 0; i < N; i++) {
  const area = Math.min(9, Math.max(0.3, Math.exp(Math.log(1.2) + 0.8 * gauss())));
  const roadWidth = 6 + Math.floor(rnd() * 25);
  const cx = (i % COLS) * SPACING, cy = Math.floor(i / COLS) * SPACING;
  // 지목 비율: 90% 는 건축 가능 지목 위주, 10% 는 공원·하천·도로 위주(= none 블록)
  const greenish = rnd() < 0.1;
  const raw = LANDS.map((l) => {
    const base = rnd() ** 2;
    if (greenish) return NONE_LAND.has(l) ? base * 3 + 0.5 : base * 0.4;
    return BUILD_LAND.has(l) ? base * 2 + (l === "대" ? 1 : 0) : base * 0.3;
  });
  const sum = raw.reduce((a, b) => a + b, 0);
  const landmix = {};
  LANDS.forEach((l, j) => (landmix[l] = Math.round((raw[j] / sum) * 1000) / 1000));
  // 필지: 면적 1,500㎡ 안팎으로 나눠 지목 비율대로 배정
  const nPar = Math.max(1, Math.min(8, Math.round((area * 10000) / 1500 + gauss() * 0.7)));
  const cuts = Array.from({ length: nPar }, () => 0.5 + rnd());
  const cs = cuts.reduce((a, b) => a + b, 0);
  const lands = [];
  for (const l of LANDS) for (let k = 0; k < Math.round(landmix[l] * nPar); k++) lands.push(l);
  while (lands.length < nPar) lands.push("대");
  lands.length = nPar;
  lands.sort(() => rnd() - 0.5);
  const side = Math.sqrt(area * 10000);
  const parcels = cuts.map((c, k) => ({
    id: `p${i}_${k}`,
    area: Math.round((area * 10000 * c) / cs),
    land: lands[k],
    poly: [[cx - side / 2, cy - side / 2 + (side * k) / nPar], [cx + side / 2, cy - side / 2 + (side * k) / nPar], [cx + side / 2, cy - side / 2 + (side * (k + 1)) / nPar], [cx - side / 2, cy - side / 2 + (side * (k + 1)) / nPar]],
    road: rnd() < 0.7,
    bld: [],
  }));
  // BLK-02 블록 종류
  const noneShare = Object.entries(landmix).reduce((s, [l, v]) => s + (NONE_LAND.has(l) ? v : 0), 0);
  const buildShare = Object.entries(landmix).reduce((s, [l, v]) => s + (["대", "전", "답", "잡", "임"].includes(l) ? v : 0), 0);
  const kind = noneShare >= 0.5 ? "none" : area >= cv("block").landmarkMinHa && roadWidth >= cv("block").landmarkMinRoad && buildShare >= 0.7 ? "landmark" : "building";
  // 기존 건물 0~12동, 건물 있는 필지는 대지(BLK-04)
  const existing = [];
  const buildable = parcels.filter((p) => BUILD_LAND.has(p.land) && kind !== "none");
  const nb = buildable.length ? Math.floor(rnd() * 13) : 0;
  for (let k = 0; k < nb; k++) {
    const sector = wpick(USE);
    const par = pick(buildable);
    par.land = "대";
    const b = {
      bid: `e${String(++bseq).padStart(5, "0")}`, use: pick(USE_NAME[sector]), sector,
      m2: Math.max(60, Math.round(M2[sector] * Math.exp(0.6 * gauss()))),
      floors: 1 + Math.floor(rnd() * 15), age: Math.floor(rnd() * 36), parcel: par.id,
    };
    par.bld.push(b.bid);
    existing.push(b);
  }
  blocks.push({ id: `b${String(i).padStart(4, "0")}`, area_ha: Math.round(area * 100) / 100, roadWidth, centroid: [cx, cy],
    poly: [[cx - side / 2, cy - side / 2], [cx + side / 2, cy - side / 2], [cx + side / 2, cy + side / 2], [cx - side / 2, cy + side / 2]],
    landmix, kind, parcels, existing, nbr: [] });
}
// BLK-03 이웃: 중심 거리 ≤ nbrM
const nbrM = cv("block").nbrM;
for (const a of blocks) for (const b of blocks) {
  if (a !== b && Math.hypot(a.centroid[0] - b.centroid[0], a.centroid[1] - b.centroid[1]) <= nbrM) a.nbr.push(b.id);
}
// BLK-09 시작 인구가 약 26,000 이 되게 주거 연면적을 맞춘다
const mPer = cv("pop.m2PerResident");
const housing = blocks.flatMap((b) => b.existing).filter((e) => e.sector === "housing");
const hsum = housing.reduce((s, e) => s + e.m2, 0);
const k = (26000 * mPer) / hsum;
for (const e of housing) e.m2 = Math.max(40, Math.round(e.m2 * k));

// start.json — BLK-05 부문 연면적 · BLK-06 기준 인구 · BLK-07 정규화
const SEC = ["housing", "edu", "care", "green", "traffic", "shop", "industry", "tech", "culture"];
const m2 = Object.fromEntries(SEC.map((s) => [s, 0]));
for (const b of blocks) {
  for (const e of b.existing) m2[e.sector] += e.m2;
  for (const p of b.parcels) {
    if (p.land === "공원") m2.green += p.area; // 지목 면적(BLK-05)
    if (p.land === "도로" || p.land === "주차장") m2.traffic += p.area;
  }
}
const night = Math.round(m2.housing / mPer);
const jobs = cv("pop.jobsPerArea");
let nonHousing = 0;
for (const s of SEC) if (s !== "housing") nonHousing += (m2[s] * jobs[s]) / 1000;
const day = Math.round(night * cv("pop.dayBase") + nonHousing);
const ref = cv("ref.m2PerPerson");
const rawFill = Object.fromEntries(SEC.map((s) => [s, m2[s] / (night * ref[s])]));
const rv = Object.values(rawFill), mn = Math.min(...rv), mx = Math.max(...rv);
const sector = {}, unit = {};
for (const s of SEC) {
  const fill = Math.round((0.6 + ((rawFill[s] - mn) / (mx - mn)) * 0.5) * 1e4) / 1e4;
  sector[s] = { m2: m2[s], fill, vacancy: s === "shop" || s === "industry" ? 0.05 : 0 };
  unit[s] = m2[s] / (night * fill);
}
const byUse = {};
for (const b of blocks) for (const e of b.existing) byUse[e.use] = (byUse[e.use] || 0) + 1;
const start = { v: 1, pop0: { night, day }, sector, unit,
  mapStats: { buildings: blocks.reduce((s, b) => s + b.existing.length, 0), unknownUseRatio: 0, byUse, synthetic: true, seed: SEED } };
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "blocks.json"), JSON.stringify({ v: 1, source: "fixture", seed: SEED, blocks }) + "\n");
writeFileSync(join(OUT, "start.json"), JSON.stringify(start, null, 1) + "\n");
console.log(`블록 ${blocks.length} · 종류 ${["landmark", "building", "none"].map((k) => k + " " + blocks.filter((b) => b.kind === k).length).join(" · ")} · 기존 ${start.mapStats.buildings}동 · 야간 ${night} 주간 ${day}`);
