// 현장 입력 반영. 왜: 운영자가 걸어 다니며 휴대폰으로 입력한 영업 상태·층·호·새 업장(사용자 2026-12-08, 시안 docs/field-entry-sian.html)을
// 빌드를 기다리지 않고 공개 지도에 바로 보이게 하고, 누가(관리자 번호)·언제 확인했는지 이력을 누구나 보게 한다(사용자 2026-12-08 "출처는 관리자 번호같은거를 같이 이력 남겨서").
// 바뀌는 정보: /api/onsite(워커가 내주는 반영 목록: 업장마다 마지막 입력 + 이력, 메일·좌표 없음). 없으면(로컬 serve.py 등) 아무것도 바꾸지 않는다.
// 규칙: 폐업 → 업장을 뺀다. 층·호 → 그 값과 "운영자 현장 확인 + 확인일·관리자"(fs "u"). 이름 바뀜 → 새 상호. 휴업·공사 → 상호 뒤에 표시.
//      제보를 승인한 기록(rp)은 운영자가 직접 본 것이 아니므로 출처를 "이용자 제보"(fs "r")로 따로 적는다.
//      새 업장(지도에 없던 것) → 그 건물 업장 목록에 더한다. 같은 주소에 건물이 여럿이면 입력한 건물(bid)에만 더한다. 건물 없이 지도 좌표만 찍은 새 업장은 공개 지도에 아직 넣지 않는다.
// 쓰는 곳: main.js(시작 때 load), tiles.js(조각 건물마다 patch), field-mode.js(저장 직후 갱신), worker/index.js(toPublic 을 같이 씀).
export const shopKey = (addr, n, c) => `${addr}|${n}|${c || ""}`;
/** 기록 하나가 가리키는 업장: 지도에 있던 업장은 주소|상호|업종, 현장에서 더한 업장은 처음 기록의 번호(ak) */
export const recKey = (r) => (r.n ? shopKey(r.a, r.n, r.c) : r.ak || `add:${r.id}`);
/** 입력 기록 전체 → 업장마다 마지막 입력 + 이력(최근 순 10개). 워커(공개 목록)와 현장 화면이 같은 규칙을 쓴다 */
export function toPublic(recs) {
  const by = new Map();
  for (const r of [...recs].sort((p, q) => p.at - q.at)) (by.get(recKey(r)) || by.set(recKey(r), []).get(recKey(r))).push(r);
  return [...by.entries()].map(([k, rs]) => {
    const last = rs[rs.length - 1];
    const h = rs.slice(-10).reverse().map((r) => ({ d: r.d, by: r.by ?? null, st: r.st, ...(r.f != null ? { f: r.f } : {}), ...(r.ho ? { ho: r.ho } : {}), ...(r.nn ? { nn: r.nn } : {}), ...(r.rp ? { rp: 1 } : {}) }));
    return { ...last, k, h };
  });
}
const PAUSE = " (휴업·공사)";
const norm = (s) => (s || "").replace(/\s/g, "").toLowerCase();          // 검색 열쇠(scripts/tiles.py search_list)와 같은 규칙
/** 검색 목록에도 현장 입력을 반영한다. 왜: 검색과 업종 칩의 개수는 빌드 때 만든 목록(search.json)을 읽어, 현장에서 더한 업장은 안 나오고 폐업한 업장은 계속 나왔다.
 *  폐업은 빼고, 이름·업종이 바뀐 것은 고치고, 새 업장은 더한다. 원래 목록(items)은 건드리지 않는다. 새 업장의 건물은 기록의 건물 번호(bid), 없으면 주소로 찾는다 */
export function patchSearch(items, loc, recs) {
  if (!recs?.length) return items;
  const byPlace = new Map(), byAddr = new Map();                        // 건물 이름(또는 주소) → 주소들 / 주소 → 건물 줄. 업장 줄에는 주소가 없어 건물 줄로 잇는다
  for (const x of items) if (x.t === "bld") {
    const a = x.key === norm(x.name) ? x.name : x.sub.split(" · ")[0];
    (byPlace.get(x.name) || byPlace.set(x.name, new Set()).get(x.name)).add(a);
    if (!byAddr.has(a)) byAddr.set(a, x);
  }
  const fixes = new Map();
  for (const r of recs) if (r?.n && r.a) { const k = `${r.n}|${norm(r.n + (r.c || ""))}`; (fixes.get(k) || fixes.set(k, []).get(k)).push(r); }
  const placeOf = (x) => x.sub.slice(x.g.length + 3);
  const out = [];
  for (const x of items) {
    const r = x.t === "biz" ? fixes.get(`${x.name}|${x.key}`)?.find((q) => q.a === x.id || q.a === placeOf(x) || byPlace.get(placeOf(x))?.has(q.a)) : null;
    if (!r) { out.push(x); continue; }
    if (r.st === "closed") continue;
    const name = r.st === "renamed" && r.nn ? r.nn : x.name, g = r.g || x.g;
    out.push({ ...x, name, g, key: name === x.name ? x.key : norm(name + (r.c || "")), sub: `${g} · ${placeOf(x)}` });
  }
  for (const r of recs) if (r && !r.n && r.nn && r.a && r.st !== "closed") {
    const row = byAddr.get(r.a), id = Object.hasOwn(loc, r.bid ?? "") ? r.bid : row?.id ?? (Object.hasOwn(loc, r.a) ? r.a : null);
    if (id != null) out.push({ t: "biz", key: norm(r.nn), name: r.nn, g: r.g || "기타", sub: `${r.g || "기타"} · ${row?.name || (loc[r.a] ? "주소 없는 건물" : r.a)}`, id, add: r.nn });
  }
  return out;
}

/** search: 검색 목록(search.json). 주면 현장 입력을 읽거나 저장할 때마다 search.items 를 새로 고친다 */
export function createOnsite(search = null) {
  const items0 = search?.items;
  let byKey = new Map(), adds = new Map(), lastD = null, lastR = null;      // 마지막으로 직접 확인한 날 / 제보를 승인한 날
  function set(items) {
    byKey = new Map(); adds = new Map(); lastD = lastR = null;
    for (const r of items || []) {
      if (!r || typeof r.a !== "string" || !r.a) continue;
      if (r.d) { if (r.rp) { if (!lastR || r.d > lastR) lastR = r.d; } else if (!lastD || r.d > lastD) lastD = r.d; }
      if (r.n) byKey.set(shopKey(r.a, r.n, r.c), r);
      else if (r.nn) (adds.get(r.a) || adds.set(r.a, []).get(r.a)).push(r);
    }
    if (search) search.items = patchSearch(items0, search.loc, items || []);
  }
  const fix = (z, r) => {
    if (z.n.endsWith(PAUSE)) z.n = z.n.slice(0, -PAUSE.length);
    if (r.nn && (r.st === "renamed" || !r.n)) z.n = r.nn;
    if (r.f != null) z.f = r.f;
    if (r.ho) z.ho = [r.ho];
    if (r.g) z.g = r.g;
    if (r.f != null || r.ho) { z.fs = r.fr ? "r" : "u"; z.fd = r.fd || r.d; z.fb = r.fb ?? r.by ?? null; }
    if (r.st === "paused" && !z.n.endsWith(PAUSE)) z.n += PAUSE;
    z.oh = r.h || [];                                           // 현장 확인 이력(누구나 봄): 날짜·관리자 번호·상태·층·호
    z.os = r;                                                   // 현장 입력 화면이 고칠 때 쓴다
    return z;
  };
  /** 조각 건물 하나의 업장 목록을 현장 입력대로 고친다(그 자리에서) */
  function patch(b) {
    if (!byKey.size && !adds.size && !(b.biz || []).some((z) => z.os)) return;
    const addr = b.addr || b.id;
    (b.biz || []).forEach((z, k) => { z._k ??= k; });            // 검색 목록(search.json)은 원래 순번으로 업장을 가리킨다 → 빼거나 더해도 찾게 원래 순번을 남긴다
    const base = (b.biz || []).filter((z) => !(z.os && !z.os.n));  // 전에 더한 새 업장은 빼고 다시 더한다
    b.biz = base.flatMap((z) => { const r = byKey.get(shopKey(addr, z.os?.n || z.n, z.os?.c ?? z.c)); return !r ? [z] : r.st === "closed" ? [] : [fix(z, r)]; });
    for (const r of adds.get(addr) || []) if (r.st !== "closed" && (!search || !Object.hasOwn(search.loc, r.bid ?? "") || r.bid === b.id)) b.biz.push(fix({ n: r.nn, g: r.g || "기타", c: "", s: r.rp ? "r" : "u" }, r));
  }
  async function load() {
    try { const r = await fetch("/api/onsite", { cache: "no-store" }); if (r.ok) set((await r.json()).items); } catch { /* 없으면 그대로 */ }
  }
  return { load, patch, set, get size() { return byKey.size + adds.size; }, get lastD() { return lastD; }, get lastR() { return lastR; } };
}
