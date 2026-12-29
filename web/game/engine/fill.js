// 충족률 — 부문마다 도시가 얼마나 채워졌는지 하나의 눈금으로 읽는다.
// 규칙: SEC-02(공급 단위) · SEC-03(판정, 기준 인구 고정) · SEC-04(체감, 현재 인구) · SEC-05(눈금·보정).

// SEC-05 눈금: 구간 사이를 보간하지 않는다.
// fill.bands 의 1.0 은 눈금 가운데 표시일 뿐 경계가 아니다(「적정은 0.7~1.6」). 보정이 1.0 인 칸의 표시를 경계에서 뺀다.
export function bucket(coef, x) {
  const mult = coef.get("fill.mult");
  const center = mult.indexOf(1);
  const breaks = coef.get("fill.bands").filter((_, i) => i !== center);
  for (let i = 0; i < breaks.length; i++) if (x < breaks[i]) return mult[i];
  return mult[breaks.length];
}

// SEC-04 체감 = 판정 × 기준 인구(야간) ÷ 현재 인구(야간)
// 주력산업이 선포된 부문은 전국이 수요라 분모가 커진다(MAI-03 ②). raw = 그 확대를 뺀 값(정주여건용)
export function felt(state, s, raw = false) {
  const f = (state.sector[s].fill * state.pop0.night) / state.pop.night;
  return !raw && state.main?.declared && state.main.sector === s ? f / state.main.ext : f;
}
// 충족률 보정 — 선포한 부문은 과잉 보정이 풀린다(×1.0 이상 고정, MAI-03 ①)
export function bandMult(state, coef, s) {
  const m = bucket(coef, felt(state, s));
  return state.main?.declared && state.main.sector === s ? Math.max(1, m) : m;
}

// SEC-02 카드의 몫(판정 단위). 기준 비용 × Lv × gainPerCost_s × w_s × 동수. 음수 기여는 충족률에서만 뺀다.
export function cardGain(coef, card, lv, count, baseCost = card.cost) {
  const g = {};
  for (const [s, w] of Object.entries(card.w)) g[s] = baseCost * lv * coef.get(`fill.gainPerCost.${s}`) * w * count;
  return g;
}

// SEC-02 기존 건물 몫 = 시작_s × (그 건물 연면적 ÷ 그 부문 시작 연면적). 철거·철수 때 이만큼 뺀다.
export function existingShare(ctx, e) {
  const s0 = ctx.start.sector[e.sector];
  return (s0.fill * e.m2) / s0.m2;
}

// SEC-02 부문 연면적은 따로 들고 다닌다. 기여 비율(w)대로 나눠 더한다(주 부문만이 아니라 w 몫).
export function addM2(state, card, m2, count) {
  for (const [s, w] of Object.entries(card.w)) {
    if (w <= 0 || !state.sector[s]) continue;
    state.sector[s].m2 += m2 * count * w;
    if (s === "shop") state.sector.shop.filled ??= 0;
  }
}

// 켜진 부문의 판정 충족률 한눈에
export const judgeMap = (state) => Object.fromEntries(state.sectorsOn.map((s) => [s, state.sector[s].fill]));
