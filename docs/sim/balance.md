# 밸런스 — 숫자는 기계가 맞춘다

숫자를 찍는 게 아니라 **「만족해야 할 조건」을 정한다.** 실행기(`scripts/game/balance.mjs`)가 수천 판을 돌려 여덟 기준을 재고, 어긋나면 레버만 돌린다.
지금 문서들의 수치는 전부 이 기준을 만족하도록 맞출 **출발값**이다.

## 기준

| | 기준 | 재는 법 | 대상 봇 |
|---|---|---|---|
| **BAL-01** 할 일이 끊기지 않는다 | 아무것도 못 하는 달이 전체의 **20% 이하** | 「쓸 수 있는 돈으로 놓을 수 있는 카드가 0개」인 달 ÷ 진행한 달 | `normal` |
| **BAL-02** 덱을 다 쓴다 | 덱 20종 중 **15종 이상을 한 번은** 쓴다 · 임기 말 미집행 금고가 **총수입의 10% 이하** | 쓴 종류 수의 중앙값 · 끝 금고 ÷ 48개월 수입 합 | `normal` 점수 상위 25% |
| **BAL-03** 모든 경로가 닿는다 | **아홉 부문 어느 쪽으로 밀어도** 주력산업이 **30~36개월차** | 부문별 선포 달 중앙값, 아홉 전부 범위 안 | `focus(s)` |
| **BAL-04** 경로 간 격차가 작다 | 주력산업 달성 플레이끼리 최종 점수 차 **3배 이내** | 선포한 판만, 부문별 중앙값 최대 ÷ 최소 | `focus(s)` |
| **BAL-05** 성장이 체감된다 | 달성 판 4년차 점수가 1년차의 **10~30배** · 미달 판 3~8배 | 연점수 비의 중앙값 | `focus(s)` · `balanced` |
| **BAL-06** 질 수 있되 자주 지지 않는다 | 보통 플레이 실패율 **10~25%** | 패배로 끝난 판 ÷ 전체 | `normal` |
| **BAL-07** 돌발이 운으로 끝나지 않는다 | 한 번으로 점수가 **30% 넘게 안 날아간다** · 대응 잘하면 **20% 이상 이득** | 같은 시드를 그 돌발만 지운 표로 다시 돌려 비교 · `normal` 대 `naive` | `normal` · `naive` |
| **BAL-08** 선택이 살아 있다 | 매달 쓸 만한 선택지 **3개 이상** · 마지막 12개월 미달 월 ≤ 2 | 놓을 수 있는 카드 중 (점수 ÷ 비용) ≥ 최고의 50% 인 종류 수 | `normal` |

「게임이 안 끝나면 예산을 더 준다」가 BAL-01·02·03 이고, 「너무 쉬우면 조인다」가 BAL-06 이다.

### BAL-09 측정은 초회 플레이 기준

같은 판 번호 재도전은 세지 않는다 — 외워서 최적화한 결과를 밸런스로 보면 안 된다.

### BAL-10 돌리는 판

- 표준 과제(RUN-05): 48개월 · 아홉 부문 · 모든 기능 · F등급 켬 · 시작 해금만.
- 시드 N개(조정 중 50, 확정 전 200) × 봇 전부. 같은 시드 묶음을 반복마다 다시 쓴다.
- 성능 목표: 48개월 한 판 ≤ 20ms(node, 합성 자료 400블록). 넘으면 엔진을 고친다 — 판 수를 줄이지 않는다.

### BAL-11 봇

봇 = `(state, rng) → 행동 목록`. 봇도 미리보기로 고르고 확정한다(플레이어와 같은 길, ENG-04). 봇 결정 난수는 `rng(seed,"bot",…)` 만 쓴다.

| 봇 | 개수 | 하는 일 |
|---|---|---|
| `focus(s)` | 9 | 계획: s 에 30, 나머지 균등. 덱: s 기여 카드 우선 + 하한선 보강용. 매달: 쓸 수 있는 돈 안에서 s 판정 증가 ÷ 비용 최대. 나머지가 `bot.boostBelow` 아래면 그 부문 가장 싼 카드로 보강. 돌발엔 [A]·[B] 중 금고 되는 것 |
| `balanced` | 1 | 전 부문 11~12점. 판정이 가장 낮은 부문부터 |
| `normal` | 9 | `focus(s)` 와 같되 상위 `bot.topK` 개 선택지 중 무작위 하나 — **보통 플레이**. 과제 🥉 의 충족 목표를 안다: 보강 문턱 = max(`bot.boostBelow`, 그 부문 🥉 충족선) |
| `greedy` | 1 | 점수 ÷ 비용 최대 카드만 반복 |
| `idle` | 1 | 아무것도 안 함 |
| `random` | 1 | 가능한 행동 중 무작위 |
| `naive` | 9 | `normal` 과 같되 돌발은 늘 [C] 방치 |

합 31. 한 달에 확정하는 행동은 `bot.maxPerMonth` 개까지.

### BAL-12 돌발 비교용 표 지우기

`events.suppress` — 실행기 전용. 사건표에서 돌발 하나만 지운 같은 판을 다시 돌린다(BAL-07).

### BAL-13 레버

기준마다 「어긋나면 돌릴 레버」. 계수 키는 모듈 파일 「구현」 표에 정의되어 있고 레버(✓)여야 한다. 레버가 아닌 값(✗)은 설계 기준이라 실행기도 사람도 코드에서 바꾸지 않는다(ENG-06).

| 기준 | 레버 (방향) |
|---|---|
| BAL-01 | `money.perPop` ↑ · `money.perM2` ↑ · `cost.cardMult.<부문>` ↓ |
| BAL-02 | `money.perPop` ↓ · `cost.cardMult.<부문>` ↓ · `cost.monthsMult` ↓ |
| BAL-03 | 늦은 부문 `main.fill.<부문>` ↓ · `fill.gainPerCost.<부문>` ↑ · `money.perPop` ↑ · `cost.monthsMult` ↓ |
| BAL-04 | 센 부문 `main.fill.<부문>` ↑ · 약한 부문 `main.termMult.<부문>` ↑ |
| BAL-05 | `score.stockRate` · `score.yearWeight` · `main.extDemand` · `main.inflowBoost` · `money.upkeepRate` |
| BAL-06 | `judge.floor` · `money.upkeepRate` · `windBias` · `pop.outflowRate` |
| BAL-07 | `shock.fundCut` · `shock.rival` · `shock.respond` · `shock.crisisFund` |
| BAL-08 | `cost.cardMult.<부문>` · `money.perPop` · `absorb.shopStores` |

### BAL-14 자동 조정과 결과

어긋남 점수 = Σ 기준별 (범위 밖 거리 ÷ 범위 폭). 이것을 가장 작게 하는 값을 찾는다. 기준·탐색 설정은 아래 「설정 값」 표(`balance.json`)에 있다. 2026-12-10 사용자 "모든 값을 변수로 관리해서 최적의 밸런스를 찾을 수 있도록"

```
1. 살아 있는 레버 고르기 — 범위가 있는 레버(✓) 전부를 하나씩 최소·최대로 바꿔 재 본다.
   재는 값이 하나도 안 변하면 「이 판에서 안 쓰이는 레버」로 빼고 결과에 적는다.
2. 넓게 뿌리기 — 살아 있는 레버 전부를 범위 안에서 무작위로 tune.samples 번 뽑아 잰다(rng "bot").
   가장 어긋남이 작은 것에서 출발.
3. 좁히기 — 레버마다 ± 걸음(범위 폭 × tune.step)을 재 보고 줄면 받아들인다.
   한 바퀴에 나아진 게 없으면 걸음을 반으로. 걸음 < tune.minStep 이거나 tune.rounds 바퀴면 끝.
4. 확인 — tune.finalSeeds 시드로 다시 잰다.
```
- 판이 시작되지 못하는 조합(예: 배분 상한으로 합 100 이 안 됨)은 「불가」로 버린다.
- 묶음 값(객체·배열)은 배율 하나(×0.5~×2)로 움직이고 원소마다 그 레버 범위로 자른다.
- 보이는 숫자는 반올림한다 — `tune.round` 에 적힌 키는 그 단위로, `tune.int` 의 키·`tune.intFields` 의 칸은 정수로(RUN-03).

1. **통과** — `scripts/docs/apply_coef.py` 로 모듈 파일 「구현」 표의 출발값을 새 값으로 바꾸고 `coef.json` 을 다시 생성하고(ENG-06) `docs/sim-balance.md` 에 기준 표·시드 수·바뀐 레버를 적는다.
2. **구조 문제** — 어느 기준이 어느 레버로도 안 움직였는지, 가장 가까이 간 값을 적어 **사용자에게 보고하고 멈춘다.** 숫자가 아니라 규칙의 문제다. 레버가 아닌 값을 바꿔서 통과시키지 않는다.

실제 블록 자료가 오면(BLK-09) 그 파일만 바꾸고 다시 돌린다.

### BAL-15 등급 문턱

통과한 계수로 `normal`·`focus`·`balanced` 의 생존 판 최종 점수 분포를 보고 정한다: SA = 상위 5% · A = 20% · B = 50% · C = 80% · 그 아래 D. `grades` 에 적는다(SCR-10).

재는 도구는 `scripts/game/thresholds.mjs --real`(지도에서 만든 블록 자료로 봇이 굴린 판들의 점수 분포를 읽어 등급과 🥇 점수를 낸다). 플레이어가 하는 판이 그 자료라 문턱은 합성 자료가 아니라 이것으로 정한다.

### BAL-16 축소판 기준 — 연습판

축소판은 연습판이다: 거의 이기게 하고, 🥈·🥇 로 도전을 남긴다. 보이는 목표는 깔끔한 숫자, 난이도는 숨은 값(비용·기간·유입·FAL-08·POP-10)으로 맞춘다(2026-12-10 사용자 "유드리있게").

| 기준 | 범위 키 | 재는 법 | 대상 |
|---|---|---|---|
| 🥉 달성률 | `crit.t1.bronze` | 🥉 판 ÷ 전체 | `normal`(3부문) |
| 🥈 달성률 | `crit.t1.silver` | 🥈 판 ÷ 전체 | `normal` |
| 🥇 달성률 | `crit.t1.gold` | 범위 가운데 비율이 나오는 점수를 과제의 `"v":"balance"` 로 적는다(RUN-03) | `normal` |
| 실패율 | `crit.t1.loss` | 패배(`taskFail`·`crisis`·`extinct`)로 끝난 판 ÷ 전체 | `normal` |
| 할 일 없는 달 | `crit.t1.idle` | BAL-01 과 같다 | `normal` |

## 설정 값

실행기 전용 — 게임 규칙이 아니다. `build_sim_docs.py` 가 `web/game/data/balance.json` 으로 만든다.

| 키 | 값 | 근거 |
|---|---|---|
| `crit.t1.bronze` | `[0.85,1.0]` | 연습판 — 거의 이김 |
| `crit.t1.silver` | `[0.3,0.6]` | 절반 안팎 |
| `crit.t1.gold` | `[0.1,0.3]` | 잘하는 판 |
| `crit.t1.loss` | `[0,0.1]` | 연습판 — 거의 안 짐 |
| `crit.t1.idle` | `[0,0.2]` | BAL-01 |
| `bot.boostBelow` | 0.75 | BAL-11 보강 문턱 |
| `bot.topK` | 3 | BAL-11 `normal` 무작위 폭 |
| `bot.maxPerMonth` | 6 | 한 달 확정 행동 수 |
| `tune.seeds` | 15 | 탐색 중 시드 수 |
| `tune.finalSeeds` | 50 | 확인 시드 수(BAL-10) |
| `tune.samples` | 60 | 넓게 뿌리기 횟수 |
| `tune.step` | 0.25 | 처음 걸음(범위 폭 대비) |
| `tune.minStep` | 0.03 | 마지막 걸음 |
| `tune.rounds` | 6 | 좁히기 최대 바퀴 |
| `tune.round` | `{goal.t1.bronzeFill:0.05,goal.t1.silverPop:0.005}` | 보이는 숫자 단위 |
| `tune.int` | `[plan.min,plan.max,plan.maxSmall,goal.t1.failCount,goal.t1.failMonths,assist.graceMonths,money.startCash,judge.fMonths,judge.fFrom,crisis.months]` | 정수 키 |
| `tune.intFields` | `[months,deadline,rank,costYears]` | 묶음 값 안 정수 칸 |

### BAL-17 AI 에이전트로 밸런스를 검토하지 않는다

종이 플레이스루·수치 검토를 AI 에이전트에게 시키지 않는다. 비용만 들고 결과가 안 맞는다(2026-12-09 확인). 숫자는 이 실행기로만 맞춘다.
