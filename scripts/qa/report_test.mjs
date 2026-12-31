// 제보 보내기 → 현장 입력 화면에서 반영 → 지도·검색에 나오는지, 층 모르는 업장 이어서 입력이 되는지 휴대폰 크기로 확인한다.
// 서버는 npm run dev:worker (.dev.vars 에 FIELD_DEV=1, 저장소는 이 컴퓨터 안). 사용: node scripts/qa/report_test.mjs [주소] [캡처 폴더]
// run_all.sh 의 서버(serve.sh)에는 저장 기능이 없어 그 묶음에는 넣지 않았다
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const U = process.argv[2] || "http://127.0.0.1:8787", OUT = process.argv[3], ID = "gis18164";      // 무지개타워
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errs = [], shot = (p, n) => OUT && p.screenshot({ path: `${OUT}/${n}.png`, timeout: 180000 });
async function openMap(q) {
  const p = await b.newPage({ viewport: { width: 390, height: 780 } }); p.setDefaultTimeout(60000); p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(`${U}/${q}#b=${ID}`, { timeout: 180000 }); await p.waitForFunction(() => window.__ready === true, null, { timeout: 180000 });
  await p.evaluate(() => { window.__v.forest.group.visible = false; });      // 나무를 꺼 느린 컴퓨터에서 빨리 돌게
  return p;
}
const tap = (p, s) => p.evaluate((q) => { const e = document.querySelector(q); if (!e) throw new Error("없음 " + q); e.click(); }, s);
const name = "제보시험가게" + Date.now() % 1e5;
const u = await openMap("");
await tap(u, "#info > [data-rp]"); await tap(u, '#rsheet [data-v="add"]');
await tap(u, "#rsheet .save"); assert.match(await u.textContent(".rmsg"), /상호/);
await u.fill('#rsheet [data-i="nn"]', name); await tap(u, '#rsheet [data-g="f"] [data-v="2"]'); await tap(u, '#rsheet [data-g="g"] [data-v="카페"]'); await u.fill('#rsheet [data-i="m"]', "<b>메모</b>");
await shot(u, "report"); await tap(u, "#rsheet .save"); await u.waitForFunction(() => document.querySelector("#rsheet")?.textContent.includes("고맙습니다"));
assert(!(await (await fetch(U + "/api/onsite")).text()).includes(name), "승인 전 제보가 공개됨"); await u.close();

const f = await openMap("?field=1"); await f.waitForSelector("#fReps");
assert.equal(await f.locator("#info > [data-rp]:visible").count(), 0);
await shot(f, "bar"); await tap(f, "#fReps"); await f.waitForSelector(".rep"); assert((await f.textContent("#fsheet")).includes("메모")); assert.equal(await f.locator("#fsheet .rep b").count(), 0);
await f.waitForFunction((n) => [...document.querySelectorAll(".rep")].find((e) => e.textContent.includes(n)).querySelector("[data-ok]:not(:disabled)"), name); await shot(f, "reports");
await f.evaluate((n) => [...document.querySelectorAll(".rep")].find((e) => e.textContent.includes(n)).querySelector("[data-ok]").click(), name); await f.waitForFunction(() => document.querySelector("#ftoast").textContent.includes("반영"));
await f.fill("#q", name); await f.waitForFunction((n) => document.querySelector("#res").textContent.includes(n), name); await tap(f, "#res div");
await f.waitForFunction((n) => document.querySelector("#detail h3")?.textContent === n, name);
assert.match(await f.textContent("#detail"), /이용자 제보/); await shot(f, "applied");
await tap(f, "#fTodo"); await f.waitForSelector("[data-b]"); await shot(f, "todo");
const n0 = await f.evaluate(() => +document.querySelector("#fsheet h3 small").textContent.replace(/곳.*/, "").replace(/,/g, ""));
await tap(f, `[data-b]`); await f.waitForFunction((id) => document.querySelector("[data-fseq]") && !location.hash.includes(id), ID, { timeout: 120000 });
await tap(f, "[data-fseq]"); const first = await f.textContent("#fsheet h3"); await shot(f, "seq");
await tap(f, '#fsheet [data-g="f"] [data-v="3"]'); await tap(f, "#fSave"); await f.waitForFunction((t) => document.querySelector("#fsheet h3")?.textContent !== t, first);
await tap(f, "#fSkip"); await tap(f, "#fsheet .fx"); await tap(f, "#fTodo");
assert.equal(await f.evaluate(() => +document.querySelector("#fsheet h3 small").textContent.replace(/곳.*/, "").replace(/,/g, "")), n0 - 1);
const g = await openMap(""); await g.fill("#q", name); await g.waitForFunction((n) => document.querySelector("#res").textContent.includes(n), name);      // 새로 연 공개 화면
for (const r of (await (await fetch(U + "/api/field/records")).json()).items) await fetch(U + "/api/field/undo", { method: "POST", headers: { "content-type": "application/json", origin: U }, body: JSON.stringify({ id: r.id }) });
await b.close(); assert.deepEqual(errs, []); console.log("제보·층 이어서 입력·검색 반영: 통과");
