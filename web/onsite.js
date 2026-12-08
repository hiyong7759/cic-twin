// 현장 입력 반영. 왜: 운영자가 걸어 다니며 휴대폰으로 입력한 영업 상태·층·호·새 업장(사용자 2026-12-08, 시안 docs/field-entry-sian.html)을
// 빌드를 기다리지 않고 공개 지도에 바로 보이게 한다. 조각(t_*.json)의 업장 목록을 그리기 전에 고친다.
// 바뀌는 정보: /api/onsite(워커가 내주는 반영 목록, 입력한 사람 정보 없음). 없으면(로컬 serve.py 등) 아무것도 바꾸지 않는다.
// 규칙: 폐업 → 업장을 뺀다. 층·호 → 그 값과 "운영자 현장 확인 + 확인일"(fs "u"). 이름 바뀜 → 새 상호. 휴업·공사 → 상호 뒤에 표시.
//      새 업장(지도에 없던 것) → 그 건물 업장 목록에 더한다. 건물 없이 지도 좌표만 찍은 새 업장은 공개 지도에 아직 넣지 않는다.
// 쓰는 곳: main.js(시작 때 load), tiles.js(조각 건물마다 patch), field-mode.js(저장 직후 갱신).
export const shopKey = (addr, n, c) => `${addr}|${n}|${c || ""}`;
const PAUSE = " (휴업·공사)";

export function createOnsite() {
  let byKey = new Map(), adds = new Map();
  function set(items) {
    byKey = new Map(); adds = new Map();
    for (const r of items || []) {
      if (!r || typeof r.a !== "string") continue;
      if (r.n) byKey.set(shopKey(r.a, r.n, r.c), r);
      else if (r.nn) (adds.get(r.a) || adds.set(r.a, []).get(r.a)).push(r);
    }
  }
  const fix = (z, r) => {
    if (r.st === "renamed" && r.nn) z.n = r.nn;
    if (r.f != null) z.f = r.f;
    if (r.ho) z.ho = [r.ho];
    if (r.g) z.g = r.g;
    if (r.f != null || r.ho) { z.fs = "u"; z.fd = r.d; }
    if (r.st === "paused" && !z.n.endsWith(PAUSE)) z.n += PAUSE;
    z.os = r;                                                   // 현장 입력 화면이 "확인함" 표시에 쓴다
    return z;
  };
  /** 조각 건물 하나의 업장 목록을 현장 입력대로 고친다(그 자리에서) */
  function patch(b) {
    if (!byKey.size && !adds.size) return;
    const addr = b.addr || b.id;
    (b.biz || []).forEach((z, k) => { z._k ??= k; });            // 검색 목록(search.json)은 원래 순번으로 업장을 가리킨다 → 빼거나 더해도 찾게 원래 순번을 남긴다
    if (b.biz?.length) b.biz = b.biz.flatMap((z) => { const r = byKey.get(shopKey(addr, z.n, z.c)); return !r ? [z] : r.st === "closed" ? [] : [fix(z, r)]; });
    const more = adds.get(addr);
    if (more) b.biz = [...(b.biz || []).filter((z) => !z.os?.nn || z.os.n), ...more.filter((r) => r.st !== "closed").map((r) => fix({ n: r.nn, g: r.g || "기타", c: "", s: "u" }, r))];
  }
  async function load() {
    try { const r = await fetch("/api/onsite", { cache: "no-store" }); if (r.ok) set((await r.json()).items); } catch { /* 없으면 그대로 */ }
  }
  return { load, patch, set, get size() { return byKey.size + adds.size; } };
}
