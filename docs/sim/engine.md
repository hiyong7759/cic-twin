# 엔진 공통 — 코드 규칙 · 파일 · 상태 · 함수

모듈 규칙을 코드로 옮길 때 모든 모듈에 걸리는 것. 모듈별 엔진 파일은 각 모듈 「구현」에 있다.

### ENG-01 엔진은 순수 함수다

- 입력 상태를 고치지 않는다. 새 객체를 돌려준다(`structuredClone` 후 고쳐도 된다).
- `Date`·`Math.random`·`fetch`·DOM·three 를 쓰지 않는다. 날씨·실시간 자료를 읽지 않는다(GEN-02).
- 같은 `(seed, actions)` → 같은 상태(RUN-08). 시험은 상태 JSON 의 해시로 비교한다.
- 게임 로직을 뷰어에서 분리하고 **헤드리스 실행기를 처음부터 같이 만든다.** 화면 없이 수천 판을 돌려야 밸런스를 잰다(BAL-10). 나중에 못 바꾸는 구조 결정이다.

### ENG-02 난수

`rng(seed, stream, ...keys)` → `[0,1)` 하나. FNV-1a 32비트로 `seed:stream:keys` 를 해시해 mulberry32 시드로 쓴다.
줄기: `table`(사건표) · `era` · `news` · `shock` · `recruit` · `roll`(협상 굴림) · `biz`(화면 업종) · `bot`(봇 전용) · `mini`(핀볼 흔들림 · 주사위 눈 · 퍼즐 판 · 기회가 뜨는 달과 블록).
**판정에는 난수를 쓰지 않는다**(GEN-06). 난수가 들어가는 곳은 사건표 전개(EVT-01), 협상 굴림(REC-03), 화면 업종(BLK-08)뿐이다.

### ENG-03 함수

```js
newGame({ seed, mode, taskId, coef, cards, start, blocks, profile }) → state   // 단계 plan
setPlan(state, plan) → state            // plan → deck  (PLN-02)
setDeck(state, ids) → state             // deck → run   (DCK-01, RUN-14)
preview(state, action) → Preview        // 상태 안 바꿈 (PRJ-06)
commit(state, actions[]) → { state, results[] }   // 확정 (RUN-06)
advance(state, how) → { state, stops[] }          // how = 1 | 3 | "complete" | "event" (RUN-07)
yearEnd(state, choices) → state         // 결산에서 고른 것 반영 (SCR-08)
renew(state, newSeed) → state           // 연임 (RUN-10)
report(state) → Report                  // RPT-02
replay(seed, actions) → state           // RUN-12
```
`Preview = { ok, reasons, cost, months, reserve, availableAfter, budgetBar, score, scoreParts:{base,plan,band,synergy,stage,policy}, fillDelta, jobs, oversupply:{s:[전,후]}, mainGate:{fillBefore,fillAfter,rank}, warnings }`. `budgetBar > 1` 이면 `ok:false`.

### ENG-04 미리보기와 확정은 같은 함수를 부른다

다르면 숨긴 수치가 생긴다(GEN-04). 봇도 이 길로만 행동한다(BAL-11).

### ENG-05 상태는 JSON 하나다

함수·Map·Date·undefined 금지. 저장·재생·해시 비교의 단위.
```js
state = {
  v, seed, mode:"free"|"task", taskId, term, month, length,
  phase:"plan"|"deck"|"run"|"yearEnd"|"ended",
  sectorsOn:[…], features:{ main, agg, recruit, replan, landmark, fgrade },
  plan:{ housing:12, … }, planHistory:[{from, plan}], replanCount, reviewUntil,      // PLN
  deck:[…], unlocked:[…], built:{ school:{ total, sinceLv, lv } },                    // DCK
  pop0:{night,day}, pop:{night,day},                                                  // BLK · POP
  sector:{ housing:{ fill, m2, occ }, … },                                            // SEC · POP
  blocks:{ b0123:{ parcels:{ p1:{ state:"empty"|"existing"|"building"|"site"|"stalled"|"demolishing", ref } }, landmark, pop } },
  buildings:{ g001:{ cardId, lv, blockId, parcelId, w, m2, score, cost, builtMonth, vacant, recruitId } },
  removedExisting:[…],
  projects:[{ id, cardId, kind, blockId, parcelId, form, ratio, lv, total, paid, months, done, stalled, score, w, m2, startMonth }],  // PRJ
  cash, debt, income12:[…],                                                           // FIN
  policies:{ greenLaw:{ since } }, contracts:[…], negotiations:[…],                    // PRJ · REC
  conditions:{ era:{ econ, fund, industry, popTrend }, outside, wind },               // EVT
  events:{ table:[…], pendingShock, notices:[…] },
  agg:{ declared:[{ type, blockIds, month }] }, main:{ sustain, declared },           // AGG · MAI
  fail:{ f, debt, pop },                                                              // FAL
  year:{ completedScore, startFill, aggDeclared, oversupplyMonths, checks }, yearScores:[…],  // SCR
  history:[…], log:[…],
  ended: null | { reason:"term"|"F"|"crisis"|"extinct"|"taskFail"|"taskDone", month, line }
}
```

### ENG-06 숫자는 계수 파일에만, 설계 기준은 잠근다

- 숫자는 `coef.json`·`cards.json` 에만. 코드에 숫자 상수를 쓰지 않는다(0·1·배열 첨자 제외).
- 계수 키는 모듈 파일 「구현」 표에 한 번씩 정의되어 있다. **`coef.json`·`coef.design.json` 은 그 표에서 `build_sim_docs.py` 가 생성한다** — 손으로 쓰지 않는다(같은 값을 두 번 쓰지 않으려고, 사용자 결정). 형식 `{ "값", "lever": bool, "min", "max", "why" }`. 키가 없거나 범위를 벗어나면 `coef.js` 가 에러를 낸다.
- `lever: true` — BAL-13 의 레버. 실행기가 범위 안에서만 움직인다.
- `lever: false` — **이유가 확실한 값만**: 계산·자료에서 나온 환산값(면적→사람 `pop.m2PerResident`, 표시 환산, 카드에서 유도한 신축비, 자료 기준)과 숫자가 아닌 자료(해금 목록·미정 표). 에이전트가 정한 숫자는 전부 레버다(사용자 결정 2026-12-10 "이유가 확실한 고정은 유지하고 아닌건 다 풀어"). 범위가 없으면 ×0.5~×2. 고정을 풀려면 모듈 파일부터 고치고 사용자 승인을 받는다.
- 사용자가 말로 정한 설계 기준(배수는 곱하기, 확정선, 덱 20종류 등)은 숫자가 아니라 규칙이라 계수가 아니라 규칙 번호와 시험이 지킨다. 에이전트가 정한 숫자는 전부 레버다(사용자 결정).
- 지키는 장치: `web/game/data/coef.design.json` 에 `lever: false` 값만 따로 둔다. `coef.js` 가 둘을 비교해 다르면 에러. 이 파일은 모듈 파일을 고친 커밋에서만 바뀐다.

### ENG-07 파일

```
web/sim.html · web/sim.js                    SCN
web/game/engine/                             순수 함수 (ENG-01)
  rng coef init tick advance settle fill pop money cards actions agg main judge events report preview validate
web/game/data/  coef.json · coef.design.json · cards.json · tasks.json · fixture/
web/game/ui/ · web/game/index.js             화면 — 엔진만 부르고 반대는 안 된다
web/data/game/  blocks.json · start.json     빌드 산출물, 직접 고치지 않는다
scripts/game/   build_blocks.py · build_start.py · gen_fixture.mjs · balance.mjs · bots.mjs · count.py
tests/game/*.test.mjs                        node --test
```

### ENG-08 불변식 검사

`validate(state)` 를 매달 끝에 부른다. 예: 금고·부채·인구가 수, 배분 합 100, 덱 20종(축소판 제외), 진행 중 사업의 `paid ≤ total`, 판정 충족률 ≥ 0, 단계가 순서대로. 위반은 에러다.

### ENG-09 시험은 규칙 번호마다

`tests/game/` 의 시험 이름에 규칙 번호를 붙인다(`FIN-04 예약은 남은 총액의 절반`). **구현을 끝냈다고 하려면 이 폴더의 모든 규칙 번호(GEN·모듈·BAL)에 시험이 하나 이상** 있어야 한다. 어느 번호에 시험이 없는지는 `build_sim_docs.py --tests` 가 센다.
