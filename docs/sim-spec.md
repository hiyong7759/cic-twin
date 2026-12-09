# 도시경영 게임 — 구현 명세 (개발 에이전트용)

이 문서는 `docs/sim-plan.md`(무엇을 만드나)를 **어떻게 만드나**로 풀어 쓴 것이다. 규칙이 충돌하면 sim-plan.md 가 이긴다.
**이 문서만 보고 코드를 쓸 수 있어야 한다.** 막히면 추측하지 말고 해당 절에 질문을 적어 남긴다.

## 0. 원칙 — 숫자는 기계가 맞춘다

문서 위에서 숫자를 맞추는 일(종이 플레이스루)은 하지 않는다. 사람도 에이전트도 못 맞춘다(3차 검토에서 확인).
대신 구조로 푼다.

1. **모든 숫자는 `coef.json` 한 파일에 둔다.** 코드에는 숫자 상수를 쓰지 않는다.
2. **게임 로직은 화면 없이 도는 순수 함수**다(`web/game/engine/`). 같은 입력이면 같은 출력.
3. **봇이 수천 판을 돌려 밸런스 기준 8개를 잰다**(`scripts/sim/balance.mjs`). 어긋나면 레버(계수)를 자동으로 돌린다.
4. **자료가 없는 클라우드에서도 개발·조정이 돼야 한다.** 그래서 합성 자료(fixture)를 만든다(§3.4).

완료 기준은 "밸런스 기준 8개 통과"이지 "숫자가 그럴듯함"이 아니다.

## 1. 폴더와 파일

```
web/game/
  engine/               ← 순수 함수. DOM·three·fetch·Date.now·Math.random 금지
    rng.js              시드 난수 (mulberry32)
    coef.js             coef.json 읽고 검증
    init.js             시작 상태 만들기
    tick.js             tickMonth(state, actions) → state
    settle.js           settleYear · settleTerm
    formulas.js         충족률·인구·수입·점수 (§5)
    cards.js            카드 사용 가능 판정·비용·사업 생성
    events.js           여건·이번 달 소식·돌발 (판 번호로 미리 전개)
    judge.js            F등급·재정위기·소멸위험·집적·주력산업·배수
    validate.js         상태 불변식 검사 (개발 중 매 틱 호출)
  data/
    coef.json           모든 계수 (§3.3)
    cards.json          카드 70종 정의 (§6)
    blocks.json         블록 목록 — 빌드가 만든다 (§3.1)
    start.json          시작 상태 — 빌드가 만든다 (§3.2)
    fixture/            합성 자료 (§3.4) — 클라우드 개발용
  ui/                   화면 (§9). engine 만 부른다
  index.js              ctx.game 으로 main.js 에 붙는 진입점
scripts/sim/
  balance.mjs           봇 N판 → 기준 8개 판정 → 레버 조정 (§8)
  bots.mjs              봇 전략들
  gen_fixture.mjs       합성 자료 생성
  check_invariants.mjs  불변식 검사
tests/game/             node --test 로 도는 단위 시험
```

모듈 규칙: engine 은 `import` 로 서로만 부른다. ui 가 engine 을 부르고 반대는 안 된다.
기존 뷰어 파일(`web/main.js` 등)은 `ctx.game` 연결 한 줄 외에는 고치지 않는다.

## 2. 상태 (State)

JSON 으로 직렬화 가능해야 한다(함수·Map·Date 금지). 키는 아래 그대로.

```js
state = {
  v: 1,                       // 저장 형식 버전
  seed: 123456,               // 판 번호
  mode: "free" | "task",
  month: 0,                   // 0..48 (0 = 시작 전, 48 = 끝)
  cash: 2000,                 // 금고
  debt: 0,                    // 부채
  plan: { housing: 12, edu: 12, care: 12, green: 12, traffic: 12, shop: 10, industry: 10, tech: 10, culture: 10 }, // 합 100, 각 1..30
  mainSector: "industry",     // 배분점 1위 (동점은 SECTORS 순서)
  baseline: { pop: 26000, ... },  // 판 시작 인구 — 판정 분모. 불변
  blocks: [ Block ],
  projects: [ Project ],      // 진행 중 사업
  built: { "<cardId>": { count: 3, lv: 1 } },   // 카드별 지은 횟수·레벨
  deck: ["school", ...],      // 20종 카드 id
  conditions: { era: {...}, outside: "none", windCount: 0 },
  eventTable: [ ... ],        // 48개월치 사건, 판 시작에 전개, 이후 불변
  history: [ MonthRecord ],   // 월별 요약 (보고서 추세용)
  yearScores: [],             // 결산된 연점수
  multipliers: { year: [], term: {} },
  flags: { mainDeclared: false, mainSector: null, sustain: 0, fGrade: 0, debtBad: 0, popBad: 0 },
  ended: null | { reason, month }
}
Block = { id, area_ha, roadAccess, landClass, buildable: ["small","landmark"],
          supply: { housing, edu, care, green, traffic, shop, industry, tech, culture },  // 연면적 ㎡
          vacant: { ... }, pop: { night, day }, jobs, existing: [ {use, floorArea} ] }
Project = { id, cardId, blockId, total, months, done, startedMonth, paused }
```

## 3. 자료 계약

### 3.1 `blocks.json` (사용자 Mac 에서 빌드, 클라우드에서는 fixture 사용)
```
[{ "id":"b001", "area_ha":3.2, "roadAccess":14, "landClass":"대", "centroid":[x,z], "polygon":[[x,z],…],
   "existing":[{"use":"apt","floorArea":18000}, …] }]
```
- 블록 추출: 도로중심선(`road_bt` 폭) 버퍼 → 폐합 영역 → 0.3ha 미만 병합 → 8ha 초과는 지목 경계로 분할(`sim-plan.md` 4-2 ④).
- `buildable` 은 파생: 면적 ≥ 2ha + 접도폭 ≥ 12m + 지목 대/전/답/잡 → `landmark` 포함. 아니면 `small` 만.
- 공원·도로·하천 지목 블록은 목록에서 뺀다.

### 3.2 `start.json`
`blocks[].supply` 를 `existing` 에서 용도→부문 매핑(§5.1)으로 만든 뒤, **시작 충족률을 0.6~1.1 로 정규화**한 원단위(`unit`)를 함께 굽는다.
```
{ "pop0": 26000, "unit": {"housing":…}, "startFill": {"housing":1.0,…}, "mapStats": {"unknownRatio":0.07} }
```
정규화 식: 순서를 지키며 `fill' = 0.6 + (fill − minFill) / (maxFill − minFill) × 0.5`. `unit = supply ÷ (pop0 × fill')`.

### 3.3 `coef.json`
모든 계수. 키 이름 예시(전부 필수, 없으면 `coef.js` 가 에러):
```
income: { perPop, perArea, subsidy }
upkeep: { perBuilt, vacantMult }
pop: { jobsPerArea:{industry:25,tech:25,shop:15,culture:15,edu:15,care:15,traffic:4,green:4,housing:2},
       inflow, settle, outflowRate, eraMult:{cliff:0.5,boom:1.5}, employment }
fill: { bands:[0.4,0.7,1.0,1.6,2.0], mult:[1.5,1.3,1.0,0.5,0.2] }
absorb: { perMonth:{housing:15,…} }        // 소진속도
score: { stockRate:0.10, yearWeight:[1,1.4,2.0,2.8], planExp:0.6, tierMult:{small:0.20,mid:0.25,large:0.30,landmark:0.32} }
reserve: { ratio:0.5 }
repeat: { step:0.15 }
fgrade: { cut:0.4, floor:0.7, months:3, from:13 }
crisis: { debtRatio:0.40, popRatio:0.70, months:6 }
sustain: { months:6 }
main: { fill:1.5 }
agg: { incomeMult:1.1, thresholds:{…} }
balanceBonus: [ {min:0.7,mult:1.3}, {min:0.9,mult:2.5}, {min:1.1,mult:5.0} ]
```
**이 값들이 전부 출발값이다.** 봇이 조정한다. 근거를 적을 수 있는 건 `_why` 키로 적는다.

### 3.4 합성 자료 (`gen_fixture.mjs`)
실제 자료 없이 개발·조정하려면 필요하다. 시드로 결정적으로 만든다.
- 블록 400개, 면적 로그정규(중앙 1.2ha, 최대 9ha), 접도폭 6~30m 균등, 지목 6종 분포.
- 기존 건물은 용도 분포 `housing 40% shop 18% industry 14% edu 6% care 5% tech 4% culture 4% green 5% traffic 4%` 근방에서 블록마다 무작위.
- 시작 인구 약 26,000.
- **이 분포는 실제와 다를 수 있다.** 실제 자료가 나오면 `start.json` 만 교체하고 `balance.mjs` 를 다시 돌린다 — 계수가 틀어지면 자동 재조정되는 것이 이 구조의 목적이다.

## 4. 엔진 API

```js
init(seed, mode, planInput, deckIds, coef, start, blocks) → state
tickMonth(state, actions, coef) → { state, log }          // 한 달
advance(state, n, actions, coef, stopOn) → { state, logs }// n달, 멈춤 조건에서 중단
settleYear(state, coef) → state
settleTerm(state, coef) → { state, result }
preview(state, action, coef) → { cost, months, effects, reserveAfter, warnings }  // 설계 중 미리보기, state 불변
```
`actions` = `[{type:"build", cardId, blockId, form}, {type:"demolish", blockId, ...}, {type:"policy", cardId}, {type:"event", cardId, size}, {type:"negotiate", ...}, {type:"replan", plan}]`

### 4.1 tickMonth 순서 (고정)
```
1  이번 달 소식 적용 (eventTable[month])
2  actions 검증 → 확정 가능한 것만 사업 생성 (돈·자리·카드 조건)
3  사업 진행: 월 지출 = total ÷ months. 금고 < 월 지출이면 차질 (§5.9)
4  완공 처리: 공급 반영, built.count++ → 업그레이드 판정, 점수 적립
5  인구 갱신 (§5.4)
6  블록별 충족률 재계산 (체감·판정 둘 다)
7  수입·지출·부채 이자 → cash
8  집적 판정 → 임계 넘으면 선언·보상
9  주력산업 관문 판정 (§5.8)
10 패배 조건 판정 (F등급·재정위기·소멸위험)
11 history 기록 · validate()
12 month++ ; 12의 배수면 연말 플래그
```
순서를 바꾸지 않는다. 바꾸면 결정론 시험이 깨진다.

## 5. 수식

### 5.1 부문 매핑
`use → sector`: apt/house→housing, school→edu, 의원·병원·노유자→care, 근린생활·판매→shop, factory·창고→industry, office·연구→tech, 문화집회·숙박·관광휴게→culture. `unknown` 은 `use` 추정표(`coef.json.useGuess`)로 채운다.
**공급량은 부문별로 연면적(㎡)** 하나로 센다. 화면 표기만 호·학급으로 바꾼다(`coef.json.display.m2PerUnit`).

### 5.2 충족률 두 가지
```
체감[s] = Σ블록 supply[s] ÷ (현재 pop × unit[s])      보고서·점수 보정·공급과잉
판정[s] = Σ블록 supply[s] ÷ (baseline.pop × unit[s])  F등급·기반·집중·균형
```
업그레이드 카드는 supply 에 `연면적 × Lv` 로 들어간다.

### 5.3 점수 보정
`bandMult(체감[s])` = coef.fill 의 구간표(선형 보간 없이 구간 값). 선포한 부문은 **×1.0 고정**.

### 5.4 인구
```
jobsCap   = Σ supply[s] × jobsPerArea[s] ÷ 1000
jobsFree  = max(0, jobsCap × employment − pop.employed)
settle    = coef.pop.settle × min(주거·교육·의료 판정 평균, 1.0)
inflow    = (jobsFree × coef.pop.inflow × min(정주여건,1.0) + settle × pop0) × era
outflow   = pop × outflowRate
pop      += inflow − outflow  (월 최대 변화 ±3% 로 클램프)
```
정주여건 = 주거·교육·의료복지 **체감** 충족률의 평균. 주력산업 선포 후 `inflow` 상한(`popCap`)을 푼다.
인구는 블록에 나눠 붙인다: `block.pop = pop × (block.주거 가중 ÷ Σ)`, 주간은 `jobs` 가중.

### 5.5 수입·지출
```
수입   = pop.night × perPop + Σ연면적 × perArea + 국비
지출   = Σ사업 월지출 + Σ(built 연면적 × perBuilt) × (빈 건물이면 vacantMult)
이자   = debt × rate
집적   수입 ×= aggMult^(집적 개수)
```
국비는 이번 달 소식의 `subsidy` 로만 들어온다.

### 5.6 예약
```
예약된 돈 = Σ(진행 중 사업의 남은 총액) × reserve.ratio
쓸 수 있는 돈 = cash − 예약된 돈
```
확정 가능 조건: `비용 × reserve.ratio ≤ 쓸 수 있는 돈`.

### 5.7 점수
```
카드 기본 = cards[id].baseScore × (planPoints[sector] ÷ 10) ^ planExp × tierMult 보정 × 입지 × 도시단계
기본점수(해) = 그 해 완공분 합 + 도시 재고 점수 × stockRate
연점수 = 기본점수 × 연차 배수 × yearWeight[해]
최종 = Σ연점수 × 임기 배수
```
입지: 인접 블록 카드 궁합표(`coef.json.synergy`), 인접 = 블록 중심 간 거리 ≤ `adjacentM`.
도시단계: 인구 구간별 시설 규모 적합도(`coef.json.stage`).

### 5.8 주력산업 관문
```
집중  판정[s] ≥ 1.5  AND  판정[s] 가 아홉 부문 중 최대
기반  나머지 여덟의 판정 ≥ floor(0.7)  AND  이번 달 cash 흐름 ≥ 0
지속  위 둘이 sustain.months(6) 연속 → flags.mainDeclared = true, mainSector = s
```
하나라도 깨지면 `flags.sustain = 0`.

### 5.9 차질
금고 < 이번 달 사업 월지출 합 → 지출이 큰 사업부터 `paused`(공정 중단: months+1, 위약금 `cost × 0.02`). 2개월 연속 중단이면 해지(투입금 소멸, 「공사 중단 현장」이 블록에 남음).

### 5.10 패배
- F등급: 13개월차부터, 주력 부문(`plan` 1위)을 뺀 판정 < 0.4 인 부문이 2개 이상인 달이 3개월 연속
- 재정위기: debt ÷ (연수입) > 0.40 이 6개월 연속
- 소멸위험: pop < baseline.pop × 0.70 이 6개월 연속
자유 판은 F등급을 끈다. 과제 판 축소판은 §과제 판 규칙.

## 6. 카드 데이터 (`cards.json`)

```json
{ "id":"school", "name":"학교", "tier":"mid", "kind":"build", "sector":"edu",
  "cost":600, "months":10, "baseScore":150, "supply":{"edu":900},
  "jobs":{}, "needs":{"roadAccess":8}, "rarity":"common",
  "lv":[ {"at":3,"mult":1.6,"name":"큰 학교"}, {"at":5,"mult":2.4,"name":"명문고"} ],
  "forms":[ {"id":"mid","label":"중등","costMult":1.0} ] }
```
`kind`: build / landmark / recruit / policy / event / demolish.
`landmark` 는 `area_ha` 로 비용·기간·점수를 계산: 1ha당 기간 3개월·비용 300·기본점수 100, 최대 24개월.

**시작 카드 20종**(덱은 이 중 고른 것): 쌈지공원·정류장·편의점·근린상가·소공장·주택(저층)·아파트·학교·의원·근린공원·주차장·문화시설·연구소·종합병원·환승센터·도서관·녹지 조례(policy)·지역 축제(event)·감면(policy)·대기업 유치(recruit).
나머지 50종은 같은 형식으로 `cards.json` 에 추가하되 **1차 구현에서는 위 20종만** 켠다.

## 7. 사건

판 시작에 `events.js` 가 48개월치 `eventTable` 을 시드로 전개한다. 이후 행동은 표를 바꾸지 않는다.
- 이번 달 소식: 자재비 ±%, 업체 제안, 국비 공모(마감 N개월 뒤) — 효과는 `{costMult, sectorDiscount, subsidy}` 숫자로.
- 여건: 시대 4축(경기·국비 기조·산업·인구) + 외부 7종 → 순풍/평범/역풍. `coef.json.era` 가 각 값이 바꾸는 계수(수입·유입·비용)를 정한다.
- 돌발: 기업 철수(일자리 −N, **그 건물 공급량에서 제외**, 유지비 ×2, 상권 −), 국비 삭감, 인근 시 개발. 자연재해 없음.
- 유치 협상: 성사 확률은 식으로 공개 `p = clamp(base + Σ(조건 충족 보너스))`, 굴림은 `rng(seed, "recruit", id)` 로 미리 정해진 값과 비교.

## 8. 헤드리스 실행기 — 이게 이 설계의 중심

### 8.1 봇 (`bots.mjs`)
각 봇은 `(state, coef) → actions` 함수. 아래를 모두 만든다.
| 봇 | 하는 일 |
|---|---|
| `focus(sector)` | 아홉 부문 각각을 주력으로 미는 봇 9개. 배분 1위=그 부문, 그 부문 카드를 돈 되는 대로 짓고, 나머지는 하한선(0.7)이 깨지려 할 때만 보강 |
| `balanced` | 전 부문 고르게 |
| `greedy` | 비용당 점수 가장 높은 카드를 반복(소형 스팸 감지용) |
| `idle` | 아무것도 안 함(기준 ① 검증) |
| `random` | 가능한 카드 중 무작위(기준 ⑧ 검증) |

### 8.2 기준 판정 (`balance.mjs`)
시드 200개 × 봇 전체를 돌려 `sim-plan.md` 5장의 기준 8개를 잰다. 출력은 표 하나.
```
기준   측정값            통과 범위       판정   돌릴 레버
①      빈 달 31%         ≤20%            실패   income.perPop ↑
③      산업 46개월       30~36개월       실패   main.fill ↓, income ↑
```
### 8.3 자동 조정
```
repeat 최대 40회:
   기준 8개 측정
   모두 통과 → 종료, coef.json 을 coef.tuned.json 으로 저장
   실패한 기준마다 레버 하나를 한 걸음(±5%) 돌린다  (레버 표 = coef.levers.json)
   직전 반복보다 실패 기준이 늘면 그 걸음을 되돌리고 다른 레버를 쓴다
```
`coef.levers.json` 은 `{ criterion, coefPath, direction, step, min, max }` 의 목록이고, **레버 범위를 벗어나면 조정을 멈추고 사람에게 알린다** — 그건 규칙이 틀렸다는 뜻이라 숫자로 못 푼다.
**종료 조건 둘 중 하나가 되어야 완료**: ① 8개 통과, ② 레버 소진 시 "구조 문제" 보고서(어느 기준이 어느 레버로도 안 움직였는지).

### 8.4 불변식 (`validate.js`, 매 틱)
- 모든 충족률 ≥ 0, 유한수
- cash 변화 = 수입 − 지출 − 이자 (오차 1e-6)
- 사업 done ≤ months
- plan 합 = 100, 각 1..30
- 같은 seed·같은 actions → 같은 state (해시 비교). **`Math.random`·`Date.now` 사용 시 시험 실패**
- 철수한 건물이 공급량에 남아 있으면 실패
불변식 위반이 1건이라도 있으면 balance 결과를 믿지 않는다.

## 9. 화면

기존 뷰어 위에 올린다. `web/index.html` 에 `<div id="game">` 하나만 더하고 나머지는 JS 로 만든다.

| 파일 | 하는 일 |
|---|---|
| `ui/report.js` | 월간 보고서 (우측 패널, 모바일은 아래 시트). 수급·속도·재정·인구·사업·유치·덱·집적 블록 |
| `ui/layer.js` | 보고서 블록을 누르면 맵이 그 지표로 칠해짐 (블록 번호 → 색 참조표) |
| `ui/deck.js` | 하단 덱 띠, 카드 집기 → 맵의 놓을 수 있는 블록 켜기 |
| `ui/place.js` | 블록 선택 → 값 패널(`preview()` 결과) → [확정] |
| `ui/plan.js` | 시작·연말 종합계획 배분 화면 (슬라이더 9개, 합 100, 1..30) |
| `ui/advance.js` | [진행 ▸] 1개월 / 3개월 / 완공까지 / 다음 사건까지, 멈춤 조건 |
| `ui/settle.js` | 연말·최종 결산 화면 (같은 블록에 범위 스위치) |
| `ui/store.js` | IndexedDB 저장·이어하기 (키 `cic-game/v1`) |

**색칠은 건물 버퍼를 건드리지 않는다.** 블록 번호 → 색 배열(길이 = 블록 수)을 셰이더 uniform 이나 작은 텍스처로 넘긴다. 매달 갱신은 이 배열만.
**맵 선택은 양방향**: 덱에서 집으면 `buildable` 이 맞는 블록이 켜지고, 블록을 누르면 놓을 수 있는 카드가 켜진다.
**숨긴 수치 0**: `preview()` 가 반환하는 항목은 모두 화면에 식으로 펼쳐 보인다.
**화면에 "가상" 상시 표시.** 실제 상호는 쓰지 않는다 — 업종 + 번호.

## 10. 저장

IndexedDB `cic-game` / store `runs`. 키 = `seed`. 값 = `{state, actionsLog}`.
`actionsLog` 만 있으면 `init` 부터 다시 재생해 state 를 복원할 수 있어야 한다(결정론의 부산물, 겨루기 검증용).
버전 `v` 가 다르면 `actionsLog` 로 재생하고, 재생이 실패하면 새 판을 권한다.

## 11. 구현 순서 — 단계마다 통과해야 다음으로

| 단계 | 만들 것 | 완료 기준 |
|---|---|---|
| **S0** | `rng.js` · `coef.js` · `gen_fixture.mjs` · `validate.js` | 같은 seed 두 번 → 해시 같음. fixture 400블록 생성 |
| **S1** | `init` · `formulas`(충족률·인구·수입) · `tickMonth` 1~7단계 | `idle` 봇 48개월이 불변식 위반 0건으로 끝남 |
| **S2** | 카드 20종 · `build` 액션 · 사업·예약·차질 | `greedy` 봇이 돌고, 예약·차질 시험 통과 |
| **S3** | `settle` · 점수 · 배수 · 패배 조건 | 연점수·등급이 계산됨. F등급 유예 시험 |
| **S4** | 집적 · 주력산업 관문 · 선포 후 엔진 변화 | `focus(s)` 봇 9개가 각자 관문을 향해 간다 |
| **S5** | `events.js` · 여건 · 협상 · 돌발 | 철수 부호 시험(철수가 이득이 아님) |
| **S6** | **`balance.mjs` + 자동 조정** | 기준 8개 결과표가 나오고 레버가 돈다 |
| **S7** | 계수 조정 반복 | 8개 통과 또는 "구조 문제" 보고서 |
| **S8** | UI: `report` · `deck` · `place` · `advance` | `./scripts/qa/run_all.sh` 통과 + 캡처 |
| **S9** | UI: `plan` · `settle` · `store` · 모바일 시트 | 이전|지금 캡처, 사용자 테스트 승인 |

**S6 전에는 화면을 만들지 않는다.** 밸런스가 안 맞는 규칙 위에 화면을 올리면 화면이 매번 바뀐다.
S7 에서 "구조 문제" 보고서가 나오면 **그때 사용자에게 보고**한다 — 숫자로 안 풀리는 것만 사람이 본다.

## 12. 이번 설계에서 **아직 숫자가 없는 것**

숫자를 지어내지 않고 `coef.json` 에 `"_todo": true` 로 두면 `coef.js` 가 경고한다.
`income.*` · `pop.inflow` · `pop.settle` · `pop.outflowRate` · `upkeep.*` · `agg.thresholds` · `synergy` · `stage` · `era.*` · 돌발 피해 크기.
**S6 의 자동 조정이 이것들을 채운다**(초기값은 fixture 에서 월 수입 ≈ 월 지출 + 사업비 여유가 되도록 `gen_fixture` 가 역산해 넣는다).

## 13. 하지 않는 것

- 건물 하나하나의 인구·충족률 계산 (블록 단위만)
- 실시간 날씨·실제 상호·실제 업종 구성을 계산에 쓰는 것
- 자연재해
- 서버 저장·로그인 (1차는 브라우저 안만)
- 단지 안 건물 자동 배치 알고리즘
