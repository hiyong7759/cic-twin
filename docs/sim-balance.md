# 밸런스 실행 결과 — 과제 t1(BAL-14·16)

생성: `node scripts/game/balance.mjs` — 이 파일은 실행기가 쓴다. 합성 자료(BLK-09). 탐색 15시드, 확인 50시드 × normal(켜진 부문마다) = 150판. 잰 조합 528개.

> 2026-12-23: 이 표는 2026-12-10 값이다. 그 뒤 입지(SCR-02)·유입·t1 🥉 문턱이 바뀌었고 자동 조정(BAL-14)은 다시 돌리지 않았다. 지금 문턱은 `node scripts/game/thresholds.mjs --real` 로 잰 값이다(t1 30판: 🥉 100% · 🥈 33%).

| 기준 | 범위 | 처음 | 찾은 값 | |
|---|---|---|---|---|
| 🥉 달성률 | 85.0%~100.0% | 100.0% | 100.0% | 통과 |
| 🥈 달성률 | 30.0%~60.0% | 37.8% | 36.0% | 통과 |
| 🥇 달성률 | 10.0%~30.0% | 20.0% | 20.0% | 통과 |
| 실패율(패배로 끝난 판) | 0.0%~10.0% | 0.0% | 0.0% | 통과 |
| 할 일 없는 달 | 0.0%~20.0% | 10.9% | 9.2% | 통과 |

- 결과: **통과** · 🥇 문턱 점수 5969
- 부문별: housing 🥉 100.0% · 패배 0.0% · 인구 100.6% / shop 🥉 100.0% · 패배 0.0% · 인구 100.4% / traffic 🥉 100.0% · 패배 0.0% · 인구 100.4%
- 살아 있는 레버 35개 · 이 과제에서 기준을 안 움직이는 레버 107개

## 바뀐 값

| 키 | 처음 | 찾은 값 |
|---|---|---|
| `cost.repeatStep` | 0.15 | 0.09375 |
| `cost.road` | `{"cost":180,"months":3}` | `{"cost":112.5,"months":2}` |

## 살아 있는 레버

`cost.repeatStep` · `cost.lvCost` · `cost.lvAt` · `cost.maxMonths` · `cost.road` · `cost.cardMult.housing` · `cost.cardMult.traffic` · `cost.cardMult.shop` · `cost.monthsMult` · `news.count` · `news.material` · `news.offer` · `news.notice` · `crisis.popRatio` · `money.startCash` · `money.perPop` · `money.perM2` · `money.upkeepRate` · `money.reserveRatio` · `money.stallPenalty` · `money.cancelAfter` · `cost.planA` · `cost.planB` · `plan.maxSmall` · `pop.outflowRate` · `absorb.housingPeople` · `absorb.shopStores` · `absorb.industryM2` · `shop.m2PerStore` · `parcelMin` · `goal.t1.bronzeFill` · `goal.t1.silverPop` · `fill.gainPerCost.housing` · `fill.gainPerCost.traffic` · `fill.gainPerCost.shop`
