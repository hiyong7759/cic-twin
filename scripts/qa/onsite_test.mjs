// 현장 입력·제보가 검색 목록과 업장 목록에 반영되는지 화면 없이 확인한다.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createOnsite, toPublic } from "../../web/onsite.js";
const items = [
  { t: "biz", key: "가게한식", name: "가게", g: "음식", sub: "음식 · 어느빌딩", id: "b1", k: 0 },
  { t: "biz", key: "가게한식", name: "가게", g: "음식", sub: "음식 · 다른길 2", id: "b2", k: 0 },
  { t: "bld", key: "어느빌딩어느길1", name: "어느빌딩", sub: "어느길 1 · 20m", id: "b1" },
  { t: "bld", key: "다른길2", name: "다른길 2", sub: "9m", id: "b2" }];
const loc = { b1: [0, 0, 0], b2: [1, 1, 0], b3: [2, 2, 0] };
const run = (...recs) => { const s = { items, loc }, o = createOnsite(s); o.set(recs); return { s, o, biz: s.items.filter((x) => x.t === "biz") }; };
assert.deepEqual(run({ st: "closed", a: "어느길 1", n: "가게", c: "한식" }).biz.map((x) => x.id), ["b2"]);          // 이름이 같은 다른 건물 가게는 남는다
const ren = run({ st: "renamed", a: "다른길 2", n: "가게", c: "한식", nn: "새 이름", g: "카페" }).biz.find((x) => x.id === "b2");
assert.deepEqual([ren.name, ren.key, ren.g, ren.sub, ren.k], ["새 이름", "새이름한식", "카페", "카페 · 다른길 2", 0]);
const add = run({ st: "open", a: "어느길 1", nn: "새 가게", g: "생활", f: 2, bid: "b3" });
assert.deepEqual([add.biz.at(-1).id, add.biz.at(-1).g], ["b3", "생활"]);                                              // 같은 주소에 건물이 여럿이면 입력한 건물로
const b1 = { id: "b1", addr: "어느길 1", biz: [] }, b3 = { id: "b3", addr: "어느길 1", biz: [] };
add.o.patch(b1); add.o.patch(b3); add.o.patch(b3); assert.deepEqual([b1.biz.length, b3.biz.length, b3.biz[0].fs], [0, 1, "u"]);
const old = run({ st: "open", a: "어느길 1", nn: "옛 기록" }); assert.equal(old.biz.at(-1).id, "b1");                    // 건물 번호가 없던 때의 기록은 주소로
assert.equal(run({ st: "closed", a: "어느길 1", nn: "새 가게" }).biz.length, 2);
const rp = toPublic([{ id: "x", at: 1, d: "2026-12-31", st: "open", a: "어느길 1", n: "가게", c: "한식", f: 3, rp: 1, fr: 1, by: 1 }]);
const z = { id: "b1", addr: "어느길 1", biz: [{ n: "가게", c: "한식", f: null }] }; run(...rp).o.patch(z);
assert.deepEqual([z.biz[0].f, z.biz[0].fs, z.biz[0].oh[0].rp], [3, "r", 1]);                                          // 제보로 바뀐 층은 '운영자 확인'이 아니라 '제보'
// 제보 승인: 앞서 확인한 값을 지우지 않는다. 워커 파일은 JSON 을 불러와 node 에서 바로 못 읽으므로 그 두 함수만 떼어 읽는다
const src = fs.readFileSync(new URL("../../worker/index.js", import.meta.url), "utf8"), cut = (n) => src.match(new RegExp(`export function ${n}\\([\\s\\S]*?\\n}`))[0];
const { applyReport, ipKey } = await import("data:text/javascript," + encodeURIComponent(cut("applyReport") + "\n" + cut("ipKey")));
const shop = { a: "어느길 1", n: "가게", c: "한식" }, base = [{ ...shop, k: "k", st: "renamed", nn: "새 이름", f: 2, ho: "201", d: "2026-12-01", by: 1 }];
const R = (kind, more, pub = base) => applyReport({ kind, rec: { ...shop, st: "open", bid: "b9", ...more } }, pub);
assert.deepEqual(R("floor", { f: 4 }), { ...shop, st: "renamed", nn: "새 이름", f: 4, fr: 1 });
const rn = R("renamed", { nn: "또 바뀜" }); assert.deepEqual([rn.nn, rn.f, rn.ho, rn.fd, rn.fr, rn.bid], ["또 바뀜", 2, "201", "2026-12-01", undefined, undefined]);
assert.equal(R("floor", { f: 4 }, [{ ...shop, st: "closed" }]), null);
const ad = R("floor", { n: "더한 가게", c: "", f: 3 }, [{ a: shop.a, nn: "더한 가게", k: "add:1", st: "open", g: "카페", bid: "b3" }]);
assert.deepEqual([ad.ak, ad.nn, ad.g, ad.bid, ad.n], ["add:1", "더한 가게", "카페", "b3", undefined]);
assert.equal(ipKey("2001:db8:0:1:aa::1"), ipKey("2001:0db8::1:ffff:0:0:2")); assert.notEqual(ipKey("2001:db8:0:1::1"), ipKey("2001:db8:0:2::1")); assert.equal(ipKey("1.2.3.4"), "1.2.3.4");
assert.equal(items.length, 4);
console.log("현장 입력·제보 → 검색·업장 목록: 통과");
