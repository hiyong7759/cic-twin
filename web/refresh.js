// 자료 수집 확인일 표시: 실거래·건축인허가·업장 영업상태 세 자료를 마지막으로 성공적으로 받아 온 날(가장 오래된 것 기준).
// 자료 자체의 날짜(예: 인허가 자료 생성일)와 다르므로 "수집 확인"이라 쓰고 설정 상자 맨 아래에 둔다. 8일 넘게 안 받아졌으면 붉게 '오래됨'으로 헤더 제목 밑에도 알린다 (docs/data-plan.md 9장).
// 바뀌는 정보: web/data/refresh.json (scripts/refresh.py 가 만든다). 없으면 아무것도 보이지 않는다.
export async function initRefresh() {
  try {
    const r = await fetch("./data/refresh.json", { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json(), el = document.createElement("div");
    const ok = Object.values(j.sources || {}).map((s) => s.last_ok).filter(Boolean).sort();
    if (!ok.length) return;
    const oldest = ok[0], days = Math.floor((Date.now() - new Date(oldest.replace(" ", "T") + ":00+09:00").getTime()) / 864e5);
    el.id = "refreshInfo"; el.className = "meta"; if (days > 8) el.style.color = "#ff8080";
    el.textContent = days > 8 ? `자료가 오래됨 · 마지막 갱신 ${oldest.slice(0, 10)}` : `자료 수집 확인 ${oldest.slice(0, 10)} (실거래·인허가·업장 중 가장 오래된 것)`;
    el.title = Object.values(j.sources).map((s) => `${s.name}: ${s.data_date || "-"} (${s.date_label}) · 갱신 ${s.last_ok || "-"}`).join("\n");
    document.getElementById("ctl")?.appendChild(el);
    if (days > 8) { const t = el.cloneNode(true); t.id = ""; t.style.fontSize = "11px"; document.getElementById("title")?.appendChild(t); }
  } catch { /* 표시만 못 한다 */ }
}
