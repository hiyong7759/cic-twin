// 현장 입력 반영. 왜: 운영자가 걸어 다니며 휴대폰으로 입력한 영업 상태·층·호·새 업장(사용자 2026-12-08, 시안 docs/field-entry-sian.html)을
// 빌드를 기다리지 않고 공개 지도에 바로 보이게 하고, 누가(관리자 번호)·언제 확인했는지 이력을 누구나 보게 한다(사용자 2026-12-08 "출처는 관리자 번호같은거를 같이 이력 남겨서").
// 바뀌는 정보: /api/onsite(워커가 내주는 반영 목록: 업장마다 마지막 입력 + 이력, 메일·좌표 없음). 없으면(로컬 serve.py 등) 아무것도 바꾸지 않는다.
// 규칙: 폐업 → 업장을 뺀다. 층·호 → 그 값과 "운영자 현장 확인 + 확인일·관리자"(fs "u"). 이름 바뀜 → 새 상호. 휴업·공사 → 상호 뒤에 표시.
//      새 업장(지도에 없던 것) → 그 건물 업장 목록에 더한다. 건물 없이 지도 좌표만 찍은 새 업장은 공개 지도에 아직 넣지 않는다.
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
    const h = rs.slice(-10).reverse().map((r) => ({ d: r.d, by: r.by ?? null, st: r.st, ...(r.f != null ? { f: r.f } : {}), ...(r.ho ? { ho: r.ho } : {}), ...(r.nn ? { nn: r.nn } : {}) }));
    return { ...last, k, h };
  });
}
const PAUSE = " (휴업·공사)";

export function createOnsite() {
  let byKey = new Map(), adds = new Map(), lastD = null;
  function set(items) {
    byKey = new Map(); adds = new Map(); lastD = null;
    for (const r of items || []) {
      if (!r || typeof r.a !== "string" || !r.a) continue;
      if (r.d && (!lastD || r.d > lastD)) lastD = r.d;
      if (r.n) byKey.set(shopKey(r.a, r.n, r.c), r);
      else if (r.nn) (adds.get(r.a) || adds.set(r.a, []).get(r.a)).push(r);
    }
  }
  const fix = (z, r) => {
    if (z.n.endsWith(PAUSE)) z.n = z.n.slice(0, -PAUSE.length);
    if (r.nn && (r.st === "renamed" || !r.n)) z.n = r.nn;
    if (r.f != null) z.f = r.f;
    if (r.ho) z.ho = [r.ho];
    if (r.g) z.g = r.g;
    if (r.f != null || r.ho) { z.fs = "u"; z.fd = r.d; z.fb = r.by ?? null; }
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
    for (const r of adds.get(addr) || []) if (r.st !== "closed") b.biz.push(fix({ n: r.nn, g: r.g || "기타", c: "", s: "u" }, r));
  }
  async function load() {
    try { const r = await fetch("/api/onsite", { cache: "no-store" }); if (r.ok) set((await r.json()).items); } catch { /* 없으면 그대로 */ }
  }
  return { load, patch, set, get size() { return byKey.size + adds.size; }, get lastD() { return lastD; } };
}
