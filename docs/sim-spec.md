# 가상 시뮬레이터 — 구현 명세 (개발 에이전트용)

> 무엇을 만드나: **`docs/sim-plan.md`** (설계 기준) · 그림판: `docs/sim-plan-sian.html`
> 이 문서: **어떻게 만드나.** 이 문서만 보고 코드를 쓸 수 있어야 한다.

```
0  이 문서의 규칙          설계 기준을 지키는 법
1  설계 기준 대조표        sim-plan.md 규칙 하나하나가 이 문서 어디에 있나
2  파일
3  자료                    blocks · start · coef · cards · tasks · 합성 자료
4  상태
5  엔진 함수와 한 달의 순서
6  계산                    부문 · 충족률 · 인구 · 공실 · 돈 · 비용 · 점수 · 배수 · 공약이행률 · 집적 · 주력산업 · 패배 · 결산 · 연임
7  행동별 규칙             건물 · 단지 · 유치 · 제도 · 행사 · 철거 · 재정비 · 차입
8  사건                    여건 · 이번 달 소식 · 공고 · 돌발
9  보고서 자료
10 밸런스 실행기
11 화면
12 저장과 기록
13 과제 판
14 만드는 순서
15 사용자 Mac 에서 할 일
16 하지 않는 것
부록  이 문서가 새로 정한 것
```

---

# 0 이 문서의 규칙

1. **sim-plan.md 가 이긴다.** 이 문서와 sim-plan.md 가 다르면 이 문서가 틀린 것이다. 고치지 말고 멈추고 보고한다.
2. **설계 기준은 코드가 바꾸지 못한다.** `coef.json` 의 값은 둘로 나뉜다.
   - `lever: true` — sim-plan.md 5장이 「어긋나면 돌릴 레버」로 적은 것. 밸런스 실행기가 정해진 범위 안에서만 움직인다.
   - `lever: false` — 설계 기준이다(예약 절반, 반복 체감 0.15, 업그레이드 3·5번, 지속 6개월, F등급 유예 등). **실행기도 사람도 코드에서 바꾸지 않는다.** 바꾸려면 sim-plan.md 부터 고치고 사용자 승인을 받는다.
   - 지키는 장치: `web/game/data/coef.design.json` 에 `lever: false` 값만 따로 둔다. `coef.js` 가 읽을 때 둘을 비교해 다르면 에러를 낸다. 이 파일은 sim-plan.md 를 고친 커밋에서만 바뀐다.
3. **숫자는 `coef.json`·`cards.json` 에만.** 코드에 숫자 상수를 쓰지 않는다(0·1·배열 첨자 제외).
4. **밸런스는 node 실행기로 맞춘다.** AI 에이전트에게 종이 플레이스루나 수치 검토를 시키지 않는다(비용만 들고 결과가 안 맞는다 — 2026-12-09 확인).
5. 이 문서가 sim-plan.md 에 없던 것을 정한 곳은 **부록**에 모아 두었다. 그 목록 밖에서 새로 정하지 않는다. 필요하면 멈추고 보고한다.
6. 존재 이유 주석·커밋 형식·보고 형식은 `docs/dev-process.md` 를 따른다.

---

# 1 설계 기준 대조표

sim-plan.md 의 규칙 하나하나가 이 문서 어디서 구현되는지. **구현을 끝냈다고 하려면 이 표의 모든 줄에 시험(`tests/game/`)이 하나 이상 있어야 한다.** 시험 이름에 규칙 번호를 붙인다(`B17 예약은 남은 총액의 절반`).

| 번호 | sim-plan.md 규칙 | 이 문서 |
|---|---|---|
| B01 | 두 노선: /sim 은 100% 가상, 상호 없음(업종+번호), 화면에 "가상" 상시 | 11.1 · 11.6 |
| B02 | 날씨는 하늘 연출에만, 계산에 안 넣음 | 11.1 · 5.1 |
| B03 | 과제 판·자유 판, 엔진 하나, 과제 목표 3단·「과제 실패」, 자유 판은 종합계획이 곧 목표 | 13 · 6.12 |
| B04 | 자유 판 48개월, 과제 판 12의 배수, 연임(이어지는 것·초기화되는 것), 연임 시 판 번호 새로 | 6.14 · 13 |
| B05 | 첫 과제 판 = 축소판(12개월·주거·상권·교통), 끄는 것 목록, 축소판 실패 조건, 🥇 희귀 카드 해금. **끄는 목록 = 1차 구현 범위 바깥** | 13.2 · 14 |
| B06 | 실패: F등급(2개 이상 판정 0.4 아래 3개월 연속, 13개월차부터, 주력 부문 제외) · 재정위기(채무비율 40% 6개월) · 소멸위험(기준 인구 70% 6개월) · 즉시 종료 · 자유 판 F등급 없음 | 6.12 |
| B07 | 주력 부문 = 배분점 1위(동점은 부문 차례), 재정비하면 바뀜 | 6.12 |
| B08 | 성적 SA·A·B·C·D·F | 6.12 · 10.6 |
| B09 | 지고도 남는 것: 남은 개월 상시 표시, 같은 판 번호 재도전, 실패 한 줄 기록 | 9 · 12 |
| B10 | 점수 = 기본점수 × 배수 | 6.7 |
| B11 | 숨긴 수치 0, 확정 전 식이 통째로 보임 | 5.3 `preview` · 11.4 |
| B12 | 확정선: 확정 전 되돌림 가능, 확정 후 불가 | 5.3 · 11.4 |
| B13 | 무작위는 출발과 기회에만, 판정에 없음 · 판 시작에 48개월치 사건표 전개, 행동이 바꾸지 않음 · 확률 공개·굴림 미리 결정 | 5.2 · 8 |
| B14 | 배수는 전부 곱하기, `×1.5` 표기 | 6.8 · 11 |
| B15 | 버튼 둘(확정·진행), 진행 기간 고름(1·3개월·완공까지·다음 사건까지), 멈추는 것·안 멈추는 것, 배속은 연출만 | 5.4 · 11.5 |
| B16 | 허가 절차는 공사 기간에 녹임, 재정비만 심의 기간 | 7.7 |
| B17 | 자동 저장·이어하기, 슬롯 없음, IndexedDB, 판 번호+행동 목록 재생 | 12 |
| B18 | 판 48개월, 연간 결산 12개월마다 | 5.5 · 6.13 |
| B19 | 흔들림 세 층: 여건 2칸(판 시작·연말) · 이번 달 소식(매달) · 덱 업그레이드(지은 횟수) | 8 · 6.6 |
| B20 | 부문 아홉, 묶음 둘(배분·성향 설명용만) | 3.0 |
| B21 | 인구는 결과 지표, 블록에 붙임, 주간·야간, 시작 인구는 건물에서 | 6.3 · 3.2 |
| B22 | 월 수입·월 지출·유지비·차입(한도·이자)·금액 단위 억원 | 6.5 · 7.8 |
| B23 | 확정하면 남은 총액의 절반 예약, 실제 지출은 월 총액÷기간, 금고 < 이번 달 지출이면 차질 | 6.5 |
| B24 | 시작 상태 = 지도의 용도 매핑, 3단 폴백, 시작 충족률 0.6~1.1 정규화, 업종 무작위 | 3.2 · 15 |
| B25 | 충족률 체감(현재 인구)·판정(기준 인구) 둘, 속으로는 연면적, 화면만 호·학급 | 6.2 · 9 |
| B26 | 수급·공실·소진 지표는 주거·상권·산업에만 | 6.4 · 9 |
| B27 | 부문 숫자 셋(배분점→충족률→점수 기여), 입지·도시단계 | 6.7 |
| B28 | 충족률 눈금 하나(0.4·0.7·1.0·1.6·2.0, 보정 ×1.5·1.3·1.0·0.5·0.2), 하한선 0.7·F컷 0.4 | 6.2 |
| B29 | 인구 세 줄(일자리 여유×정주여건+정착 유입, 이탈, 가게), 정주여건 1.0 자름, 모든 건물이 일자리(25·15·4·2), 소진속도, 연쇄, 기반부족 | 6.3 · 6.4 |
| B30 | 4장 틀: 분석·설계·결정 × 시작·매달·연말·끝 | 5 · 11 |
| B31 | 월간 보고서 블록(이번 달 소식·요약·수급·속도·재정·인구·사업·유치·덱·집적·예상 배수·경고·권고) | 9 |
| B32 | 보고서 블록을 누르면 맵이 그 지표로 칠해짐(7가지) | 11.3 |
| B33 | 여건: 시대(4축 조합, 합으로 순풍·평범·역풍) + 외부(7종), 난이도 표시, 다시 뽑기, 연말마다 다시 | 8.1 · 11.2 |
| B34 | 설계 세 켜(계획·방향·배치), 계획 확정 전 덱 화면 안 열림, 되돌림 대가(재정비·덱 못 되돌림·철거) | 11.2 · 7 |
| B35 | 덱 = 70여 종 중 20종, 매달 다 보임, 무제한 반복, 손패·뽑기 없음 | 3.4 · 6.6 |
| B36 | 3단 업그레이드(3번→Lv2, 5번→Lv3), 연말 보상·집적으로 당김, Lv 만큼 충족률 기여 | 6.6 |
| B37 | 공사 기간 최대 24개월, 비용 총액 표기 | 6.6 |
| B38 | 카드 두 급(단지·건물), 단지 = 블록 통째·랜드마크 1~3동·도로·주차 포함, 건물 = 진입도로 없으면 비용 더함 | 7.1 · 7.2 |
| B39 | 단지 자동 배치 안 함, 일반 주거·상가는 건물 카드로 한 동씩 | 7.2 · 11.6 |
| B40 | 블록 추출 규칙 ①~⑤, 블록 상태별 쓸 수 있는 카드, 면적·접도·지목 판정 | 3.1 |
| B41 | 카드를 내면: 단지(블록→표준 배치안→비율) · 짓는다(자리→형태·동수) · 유치(협상→자리→이전) · 제도(즉시·계속) · 행사(규모·일회), 맵 선택 양방향 | 7 · 11.4 |
| B42 | 값 패널(규모·비용·기간·일자리·기여·공급과잉·주력산업), 예산선 = 예약되는 돈 ÷ 쓸 수 있는 돈 | 5.3 · 11.4 |
| B43 | 덱 빌딩 뷰(급·더하기형/곱하기형·정주/경제·평균·노리는 배수·못 가는 길·거르기) | 11.7 |
| B44 | 한 달 화면 배치와 ①~⑧ 흐름, 아래 띠 「이번 계획」 | 11.1 · 11.4 |
| B45 | 시작: 계획 100점(1~30), 계획 확정→덱 20종→판 시작, 배분이 비용·기간에 영향, 점수 배율 (배분점÷10)^0.6 | 6.6 · 6.7 · 11.2 |
| B46 | 균형 배수 3칸(0.7 ×1.3 · 0.9 ×2.5 · 1.1 ×5.0) | 6.8 |
| B47 | 매달: 방향(급한 것·밀린 부문·쓸 수 있는 돈), 반복 체감 ×(1+0.15(n−1)), 업그레이드하면 n 리셋 | 6.6 · 9 |
| B48 | 철거: 규모별 기간·비용(10·15·20%), 잔존가치 손실, 재개발단지는 철거 포함 | 7.6 |
| B49 | 유치 협상: 요구·제안·성사 가능성·연간 비용, 계약 만료 시 재협상·철수, 후보 무작위, 과잉투자·기반부족 | 7.3 |
| B50 | 연말: 올해 성과+내년 여건, 재정비(구간 가중 공약이행률·심의·용역비·돌발 직후 무상·2회부터 상한 깎임), 덱 보강 | 6.13 · 7.7 |
| B51 | 사업 규격표(소·중·대·단지), 비용당 점수 큰 쪽 유리(0.20→0.32), 미완공은 다음 임기로, 그 해 점수에는 완공해야 | 6.6 · 6.7 · 6.14 |
| B52 | 차질: 중단→위약금→해지→공사 중단 현장(매달 감점), 다음 판 여건에 올라올 수 있음 | 6.5 · 12 |
| B53 | 집적: 임계 넘으면 즉시 선언, 8종, 네 가지 보상(즉시·지속·싸짐·수입 ×1.1) | 6.10 |
| B54 | 주력산업: 집중(판정 1.5 + 1위)·기반(나머지 여덟 0.7 위·재정 흑자)·지속(6개월, 깨지면 0부터), 아홉 경로, 과잉 보정은 선포 후 ×1.0 | 6.11 |
| B55 | 선포하면 엔진이 바뀜: 외부 수요 해금·인구 폭증·관련 집적 연쇄·전용 전설 카드·그 계열 ×5.0·기본점수 +50% | 6.11 |
| B56 | 사건 셋(공고·누적 결과·돌발), 돌발은 경제적인 것만(자연재해 없음), 철수 건물은 공급에서 뺌·빈 건물 유지비 ×2·상권 −, 돌발 대응 A·B·C + 산업위기대응지역 | 8 |
| B57 | 연말 결산: 연차 배수 확정(집적효과·공급 조절·부족한 걸 채움), 연차 가중, 보상(금고·업그레이드·새 카드), 내년 여건 | 6.13 |
| B58 | 최종: 연간 점수 합 × 임기 배수(주력산업·공약이행률·무철거·균형·계획 안 바꿈), 등급, 최고 기록, 해금 | 6.13 · 12 |
| B59 | 도파민 세 층(매달 작게·연말 중간·마지막 크게), 화면 하나에 범위 스위치 | 11.8 |
| B60 | 밸런스 기준 8가지 + 레버, 초회 플레이 기준 | 10 |
| B61 | /sim 은 블록 단위, 나무·차량·보행자 끔, 로직 분리·헤드리스 실행기, 고정 파일 + 계수 JSON | 2 · 10 · 11.1 |
| B62 | 휴대폰은 보고서를 아래 시트로, 새 건물은 자리 모양에서 밀어 올린 덩어리 + 용도별 텍스처 | 11.6 · 11.9 |
| B63 | 만들기 전에 셀 것 네 가지(블록 분포·용도 분포·시작 인구·1.5 도달 비용) | 15 |

---

# 2 파일

```
web/sim.html                 /sim 진입 화면 (index.html 과 별개 — 두 노선을 섞지 않는다, B01)
web/sim.js                   진입점. 지형·건물·조각·하늘 모듈만 재사용하고 실제 자료 모듈(live·pins·search·infopanel·realtrade·onsite)은 안 부른다
web/game/
  engine/                    ← 순수 함수. DOM·three·fetch·Date·Math.random 금지 (B61)
    rng.js                   판 번호 → 난수 줄기
    coef.js                  coef.json 읽기·검사(키 누락·범위·lever 표시)
    init.js                  새 판·연임
    tick.js                  tickMonth
    advance.js               진행(여러 달, 멈춤 조건)
    settle.js                연말 결산·최종 결산
    fill.js                  충족률·눈금
    pop.js                   인구·일자리·공실·소진
    money.js                 수입·지출·예약·차입·차질
    cards.js                 카드 비용·기간·점수·사용 가능 판정
    actions.js               행동 처리(7장)
    agg.js                   집적
    main.js                  주력산업 관문·선포
    judge.js                 패배·등급·배수·공약이행률
    events.js                사건표 전개·적용
    report.js                보고서 자료(9장)
    preview.js               확정 전 미리보기
    validate.js              불변식 검사
  data/
    coef.json                계수 (3.3)
    cards.json               카드 70종 (3.4)
    tasks.json               과제 판 (13)
  ui/                        화면 (11장). engine 만 부르고 반대는 안 된다
  index.js                   화면과 엔진을 잇는다
web/data/game/               ← 빌드 산출물. 직접 고치지 않는다 (CLAUDE.md)
    blocks.json              블록 (3.1)
    start.json               시작 상태 (3.2)
scripts/game/
  build_blocks.py            블록 뽑기 (사용자 Mac: 지적도+도로 / 클라우드: --from-tiles 임시판)
  build_start.py             용도 매핑·시작 인구·정규화 → start.json
  gen_fixture.mjs            합성 자료 (3.6)
  balance.mjs                밸런스 실행기 (10장)
  bots.mjs                   봇
  count.py                   만들기 전에 셀 것 (15장)
tests/game/*.test.mjs        node --test
```

고칠 기존 파일(이것만): `web/building-mesh.js`(건물 숨기기·색칠 함수 끼우기, 11.6), `web/tiles.js`(조각을 불러온 뒤 알림, 11.6), `scripts/package_web.py`(`game/` 폴더와 `sim.html` 담기·CSP 해시, 11.1), `scripts/qa/run_all.sh`(검사 추가).

---

# 3 자료

## 3.0 부문

순서가 곧 「부문 차례」다(주력 부문 동점 처리, B07).

| 키 | 이름 | 묶음 |
|---|---|---|
| `housing` | 주거 | 정주 |
| `edu` | 교육 | 정주 |
| `care` | 의료복지 | 정주 |
| `green` | 녹지환경 | 정주 |
| `traffic` | 교통 | 정주 |
| `shop` | 상권 | 경제 |
| `industry` | 산업 | 경제 |
| `tech` | 기술 | 경제 |
| `culture` | 문화관광 | 경제 |

묶음은 화면 글(배분·성향)에만 쓴다. 엔진 판정에는 안 쓴다(B20).

## 3.1 `blocks.json`

```json
{ "v":1, "source":"parcels+ngii_roads" | "tiles(지목 없음)",
  "blocks":[{
    "id":"b0123", "area_ha":3.2, "roadWidth":14, "centroid":[x,n], "poly":[[x,n],…],
    "landmix":{"대":0.4,"전":0.3,"답":0.2,"잡":0.1},
    "kind":"landmark" | "building" | "none",
    "parcels":[{"id":"p..","area":820,"land":"대","poly":[[x,n],…],"road":true,"bld":["B 건물 id",…]}],
    "existing":[{"bid":"건물 id","use":"apt","sector":"housing","m2":18000,"floors":15,"age":12,"parcel":"p.."}],
    "nbr":["b0122","b0140"] }] }
```

- 추출(B40): ① 도로중심선을 `road_bt`(전체 폭)÷2 만큼 버퍼 → 도로 면 ② 생활권 구역에서 도로 면을 빼고 남은 폐합 영역 = 블록 ③ 0.3ha 미만은 가장 긴 경계를 공유한 이웃에 합침 ④ 8ha 초과는 지목 경계로 쪼갬 ⑤ 필지 지목 비율 = `landmix`.
- `kind` 판정(B40, sim-plan 4-2 ④ 표):
  - `none` — 공원·도로·하천·구거·유지 지목이 면적의 50% 이상. 목록에 남기되 아무 카드도 못 놓는다.
  - `landmark` — 면적 ≥ `coef.block.landmarkMinHa`(2ha) **그리고** 접한 도로 폭 ≥ `coef.block.landmarkMinRoad`(12m) **그리고** 대·전·답·잡·임 비율 ≥ 0.7. 단지 카드는 블록 안 기존 건물이 0동일 때만(있으면 철거 뒤에, 또는 재개발단지).
  - `building` — 그 밖. 건물 카드만.
- `parcels[].road` — 필지 경계가 도로 면에 닿는가. 아니면 건물 카드에 진입도로 비용(6.6).
- `nbr` — 경계를 공유하거나 중심 거리 ≤ `coef.block.nbrM`(400m). 집적 구역(6.10)과 입지(6.7)가 쓴다.
- `--from-tiles` 임시판: `web/data/tiles/t_*.json` 의 `roads`(중심선·폭)로 ①②③만 하고 지목은 `{"?":1}`, 기존 건물 있는 필지는 `대`로 본다. **화면 개발용**이고 밸런스는 이걸로 맞추지 않는다.

## 3.2 `start.json`

```json
{ "v":1, "pop0":{"night":26000,"day":31000},
  "sector":{"housing":{"m2":2100000,"fill":1.0,"vacancy":0.05}, …},
  "unit":{"housing":…}, "mapStats":{"buildings":14809,"unknownUseRatio":0.07,"byUse":{…}} }
```

만드는 법(`build_start.py`, B24·B21):
1. 건물마다 부문: `use_nm` → 시설 점자료(학교·도서관·체육시설, `facility.json`) → 업종 인허가(`license.json`, 건물에 붙은 업종 다수결) → 그래도 미상이면 `coef.useGuess`(층수·면적으로 추정) 순.
2. 부문별 `m2` = 연면적 합. 녹지환경은 공원·녹지 지목 면적, 교통은 도로·주차장 지목 면적.
3. 시작 인구 = Σ 주거 연면적 ÷ `coef.pop.m2PerResident` (야간), 주간 = 야간 × `coef.pop.dayBase` + 비주거 연면적 × 일자리 밀도 ÷ 1000.
4. 원시 충족률 `raw_s = m2_s ÷ (pop0 × coef.ref.m2PerPerson_s)`, 그리고 **정규화**: `fill_s = 0.6 + (raw_s − min raw) ÷ (max raw − min raw) × 0.5`. 순서는 그대로, 범위만 0.6~1.1.
5. `unit_s = m2_s ÷ (pop0 × fill_s)` 를 저장한다(화면 환산용).
6. 업종은 화면에서 `rng(seed,"biz",건물id)` 로 그 용도에 맞는 업종 목록 중 무작위(B24). 상호 없음.

## 3.3 `coef.json`

키는 전부 필수다. 없거나 범위를 벗어나면 `coef.js` 가 에러를 낸다. 형식: `{ "값": …, "lever": bool, "min": …, "max": …, "why": "근거" }`.
`lever: false` 는 설계 기준이라 아무도 못 바꾼다(0장 2).

| 키 | 출발값 | lever | 근거 |
|---|---|---|---|
| `fill.bands` | `[0.4,0.7,1.0,1.6,2.0]` | ✗ | sim-plan 눈금 |
| `fill.mult` | `[1.5,1.3,1.0,0.5,0.2]` | ✗ | sim-plan 보정 |
| `fill.gainPerCost.<부문>` | 각 `0.000067` | ✓ 0.00004~0.00012 | 비용 1당 판정 충족률. 아홉 부문 같은 값에서 출발해 경로 격차를 이 한 칸으로 맞춘다(③④) |
| `judge.floor` | 0.7 | ✓ 0.6~0.8 | 하한선(⑥ 레버) |
| `judge.fCut` | 0.4 | ✗ | F등급 컷 |
| `judge.fMonths` · `judge.fFrom` | 3 · 13 | ✗ | F등급 유예 |
| `crisis.debtRatio` · `crisis.popRatio` · `crisis.months` | 0.40 · 0.70 · 6 | ✗ | 패배 조건 |
| `main.fill.<부문>` | 각 1.5 | ✓ 1.3~1.8 | 집중 기준(③④ 레버 「집중 충족률 기준」「센 쪽 기준」) |
| `main.sustain` | 6 | ✗ | 지속 관문 |
| `main.termMult.<부문>` | 각 5.0 | ✓ 4.0~8.0 | 임기 배수 주력산업(④ 「약한 쪽 배수」) |
| `main.scoreBonus` | 1.5 | ✗ | 기본점수 +50% |
| `main.extDemand` | 5 | ✓ 3~10 | 외부 수요 — 주력 부문 소진속도·체감 분모 배율(⑤) |
| `main.inflowBoost` | 2.0 | ✓ 1.5~4 | 선포 후 유입 배율(⑤) |
| `main.popClamp` | 0.08 | ✗ | 선포 후 월 인구 변화 상한(평소 0.03) |
| `main.aggThresholdMult` | 0.7 | ✗ | 관련 집적 임계 ×0.7 = 연쇄 |
| `pop.m2PerResident` | 40 | ✗ | 85㎡ 한 호에 약 2.1명 |
| `pop.laborRate` | 0.5 | ✗ | 야간 인구 중 일하는 사람 |
| `pop.dayBase` | 0.3 | ✗ | 주간에 남는 거주민 |
| `pop.jobsPerArea` | `{industry:25,tech:25,shop:15,culture:15,edu:15,care:15,traffic:4,green:4,housing:2}` | ✗ | sim-plan 일자리 밀도(명/1,000㎡) |
| `pop.inflowRate` | 0.10 | ✓ 0.03~0.3 | 일자리 여유 1명당 월 유입(①⑤) |
| `pop.settleRate` | 0.002 | ✓ 0~0.006 | 정착 유입: 기준 인구 × 비율 × 정주여건(①) |
| `pop.outflowRate` | 0.003 | ✓ 0.001~0.008 | 월 이탈률(⑥) |
| `pop.outflowLowQ` | 2.0 | ✗ | 정주여건 < 하한선이면 이탈 ×2 |
| `pop.clamp` | 0.03 | ✗ | 월 인구 변화 상한 |
| `pop.commuteRate` | 0.6 | ✗ | 못 채운 일자리 중 출퇴근으로 채워지는 몫(주간만 늚 = 기반부족) |
| `pop.era` | `{cliff:0.5,normal:1.0,boom:1.5}` | ✗ | sim-plan 시대 보정 |
| `absorb.housingPeople` | 32 | ✗ | 한 달 15호 × 2.1명 (sim-plan 「한 달에 15호」) |
| `absorb.shopStores` | 3 | ✓ 1~8 | 한 달에 차는 점포 수(⑧) |
| `absorb.industryM2` | 2000 | ✓ 800~6000 | 한 달에 차는 공장 연면적(③) |
| `shop.m2PerStore` | 60 | ✗ | 화면 환산 |
| `shop.backPerStore` | 120 | ✗ | 점포 하나에 필요한 배후 인구 |
| `shop.dayWeight` | 0.5 | ✗ | 배후 = 야간 + 주간 × 0.5 |
| `display.m2PerUnit` | `{housing:85,edu:70,care:40,shop:60,culture:3,traffic:25}` | ✗ | 호·학급·병상·점포·좌석·주차면 |
| `money.startCash` | 2000 | ✓ 1000~5000 | ①② |
| `money.perPop` | 0.012 | ✓ 0.005~0.04 | 야간 1명당 월 수입(①②⑧) |
| `money.perM2` | 0.00004 | ✓ 0.00001~0.0002 | 차 있는 연면적 1㎡당 월 수입 |
| `money.upkeepRate` | 0.004 | ✓ 0.001~0.01 | 내가 지은 것의 원가 × 월 비율(⑤⑥) |
| `money.vacantUpkeepMult` | 2.0 | ✗ | 빈 건물 유지비 ×2 |
| `money.reserveRatio` | 0.5 | ✗ | 남은 총액의 절반 예약 |
| `money.debtLimit` | 0.6 | ✗ | 차입 한도 = 최근 12개월 수입 × 0.6 |
| `money.interestYear` | 0.04 | ✗ | 연 이자 |
| `money.stallPenalty` | 0.02 | ✗ | 중단 한 달마다 위약금 = 총액 × 2% |
| `money.cancelAfter` | 2 | ✗ | 2개월 연속 중단이면 해지 |
| `cost.planA` · `cost.planB` | 1.3 · 0.02 | ✗ | 비용·기간 배율 = 1.3 − 0.02 × 배분점 (25점 0.8 · 2점 1.26) |
| `cost.repeatStep` | 0.15 | ✗ | 반복 체감 |
| `cost.lvCost` | `[1,1.5,2.0]` | ✗ | Lv 별 비용 배율 |
| `cost.lvAt` | `[3,5]` | ✗ | 3번 → Lv2, 5번 → Lv3 |
| `cost.maxMonths` | 24 | ✗ | 공사 기간 상한 |
| `cost.road` | `{cost:180,months:3}` | ✗ | 진입도로 신설(sim-plan 예) |
| `cost.cardMult.<부문>` | 각 1.0 | ✓ 0.6~1.5 | 그 부문 카드 비용 배율(②③⑧ 「카드 비용」) |
| `cost.monthsMult` | 1.0 | ✓ 0.7~1.2 | 공사 기간 배율(②③) |
| `cost.landmark` | `{perHa:300,monthsPerHa:3,scorePerHa:100,use:{mid:0.6,large:1.0,xl:1.0},density:{mid:1.0,large:1.0,xl:1.3}}` | ✗ | sim-plan 단지 기준 |
| `cost.demolish` | `{small:{maxM2:500,months:1,rate:0.10},mid:{maxM2:5000,months:3,rate:0.15},large:{months:6,rate:0.20}}` | ✗ | sim-plan 철거 표 |
| `cost.buildUnit.<부문>` | 주거 0.0018 등 | ✗ | 가상 신축비 = 연면적 × 단가(억/㎡). 기존 건물 철거비·잔존가치 계산용 |
| `cost.lifeYears` | 40 | ✗ | 잔존가치 = 신축비 × max(0, 1 − 나이÷40) |
| `score.tierRatio` | `{S:0.20,M:0.25,L:0.30,LM:0.32}` | ✗ | 비용당 점수, 큰 쪽 유리 |
| `score.planExp` | 0.6 | ✗ | (배분점 ÷ 10)^0.6 |
| `score.stockRate` | 0.10 | ✓ 0~0.25 | 기본점수에 더하는 재고 몫(⑤) |
| `score.yearWeight` | `[1,1.4,2.0,2.8]` | ✓ 각 1.0~4.0, 오름차순 유지 | 연차 가중(⑤) |
| `score.abandonPenalty` | 30 | ✓ 10~100 | 공사 중단 현장 1곳 월 감점 |
| `score.vacantPenalty` | 0.002 | ✓ 0.0005~0.01 | 빈 건물 연면적 1㎡당 월 감점(⑦) |
| `score.synergy` | `[{a:"edu",b:"green",m:1.4},{a:"shop",b:"shop",m:0.6},…]` | ✗ | 입지 궁합(sim-plan 예 두 줄 + 부록 A7) |
| `score.synergyRange` | `[0.5,2.0]` | ✗ | 입지 곱의 범위 |
| `score.stageFloor` | 0.3 | ✗ | 도시단계 최저 |
| `yearMult` | `{agg:2.0,supplyCtrl:1.5,fillGap:1.5,supplyCtrlMax:2.0}` | ✗ | sim-plan 결산 예 |
| `termMult.pledge` | `[{min:90,m:2.8},{min:80,m:2.2},{min:70,m:1.6},{min:60,m:1.2}]` | ✗ | 공약이행률 구간 |
| `termMult.pledgeCut` | 0.4 | ✗ | 재정비 2회째부터 회당 상한 −0.4 |
| `termMult.noDemolish` | 1.2 | ✗ | 무철거 |
| `termMult.noReplan` | `{m:1.3,minPledge:80}` | ✗ | 계획 안 바꿈 |
| `termMult.balance` | `[{min:0.7,m:1.3},{min:0.9,m:2.5},{min:1.1,m:5.0}]` | ✗ | sim-plan 균형 세 칸 |
| `grades` | `{SA:…,A:…,B:…,C:…,D:0}` | 실행기가 계산 | 10.6 |
| `agg.types` | 6.10 표 | 임계값만 ✓ | |
| `agg.cash` · `agg.incomeMult` · `agg.costMult` | 500 · 1.1 · 0.8 | ✗ | sim-plan 집적 보상 |
| `reward.cashPerCheck` | 600 | ✓ 200~1500 | 연차 배수 ✓ 하나당 금고(sim-plan 예 2개 → +1,200) |
| `replan` | `{reviewMonths:3,feeRate:0.05,freeWindow:3}` | ✗ | 7.7 |
| `era` · `outside` | 8.1 표 | 효과 크기만 ✓ | |
| `windBias` | 0 | ✓ −0.3~0.3 | 역풍 확률 치우침(⑥) |
| `shock.perYear` | `[0.3,0.5,0.2]` (0·1·2회 확률) | ✗ | 「해마다 0~2회」 |
| `shock.kinds` | `{leave:50,fundCut:25,rival:25}` (가중치) | ✗ | 8.4 |
| `shock.fundCut` | `{noticeMult:0.5,subsidyMult:0.5,months:6}` | ✓ 크기만 | ⑦ |
| `shock.rival` | `{absorbMult:0.7,scoreMult:0.8,months:12}` | ✓ 크기만 | ⑦ |
| `shock.respond` | `{A:{costYears:2,months:6},B:{months:12,share:0.5}}` | ✓ | ⑦ 대응 보상 |
| `shock.crisisJobs` · `shock.crisisFund` | 300 · 1000 | ✓ | 산업위기대응지역 문턱·국비 |
| `shock.vacantShopHit` | 0.05 | ✓ | 빈 건물이 주변 상권 occ 에 주는 피해 |
| `recruit.base` | `{common:0.6,rare:0.45,legend:0.3}` | ✓ 각 ±0.15 | 7.3 |
| `recruit.candidates` | `[0.6,0.4]` (1곳·2곳 확률) | ✗ | 해마다 유치 카드 하나당 |
| `recruit.taxPerM2Year` | 0.015 | ✗ | 감면 연액 = 연면적 × 이 값 (대기업 80,000㎡ → 연 1,200, sim-plan 예) |
| `recruit.landPerHa` | 150 | ✗ | 부지 무상 제공 비용 |
| `recruit.leaveBase` | 0.6 | ✗ | 계약 만료 뒤 철수 확률 = 이 값 × (1 − 정주여건) |
| `recruit.demands` | `{taxYears:[1,5],landRequired:0.5,roadNeeded:0.5,laborShare:0.6}` | ✗ | 요구 조건 뽑기 |
| `news.count` | `[0.7,0.3]` (1줄·2줄) | ✗ | 「한두 줄」 |
| `news.kinds` | `{material:35,offer:30,notice:15,labor:10,rate:10}` | ✗ | 8.2 |
| `news.material` · `news.offer` | `[0.85,1.15]` · 0.8 | ✓ 크기만 | |
| `news.notice` | `{deadline:[3,6],amount:[300,800]}` | ✓ 금액만 | 8.3 |
| `policy.monthlyRate` | 0.02 | ✗ | 제도 월 운영비 = 비용 × 이 값 |
| `block` | `{landmarkMinHa:2,landmarkMinRoad:12,nbrM:400}` | ✗ | 3.1 |
| `parcelMin` | `{S:150,M:1200,L:4000}` | ✗ | 건물 카드 급별 최소 필지 ㎡ |
| `useGuess` | 부록 A2 | ✗ | 미상 용도 추정 |
| `ref.m2PerPerson` | 부문별 | ✗ | 원시 충족률 계산용(3.2) |

## 3.4 `cards.json` — 70종

```json
{ "id":"school", "name":"학교", "tier":"M", "kind":"build",
  "w":{"edu":1.0}, "cost":600, "months":10, "m2":9000, "rarity":"common",
  "tags":["edu"], "scalePop":0, "lv":["학교","큰 학교","명문고"],
  "forms":[{"id":"e","label":"초등"},{"id":"m","label":"중등"},{"id":"h","label":"고등"},{"id":"v","label":"특성화고"}] }
```

| 필드 | 뜻 |
|---|---|
| `tier` | `S` 소형 · `M` 중형 · `L` 대형 · `LM` 단지. 급은 S·M·L = 🟨 건물, LM = 🟦 단지 |
| `kind` | `build` 짓는다 · `landmark` 단지 · `recruit` 유치 · `policy` 제도 · `event` 행사 |
| `w` | 부문별 기여 비율. 합 1.0. 음수 가능(산업단지 녹지환경 −0.05 = sim-plan 「녹지환경−15」) — 음수는 합에서 뺀다 |
| `cost` · `months` | 기준 비용·기간(배분·반복·Lv 전). 단지는 없음 — 블록 면적으로 계산 |
| `m2` | 연면적. 일자리·수입·유지비·건물 높이에 쓴다. 단지는 `m2PerHa` |
| `scalePop` | 적정 인구. 지금 인구가 이보다 작으면 도시단계 감점(6.7) |
| `lv` | Lv1·2·3 이름 |
| `effect` | 제도·행사만. 7.4·7.5 |
| `needs` | 행사의 장소 조건 태그(7.5). 없으면 맵 선택 없음 |
| `mass` | 단지 랜드마크 덩어리 틀 `[{share, h, kind}]` 1~3개(11.6) |
| `form` | 형태 선택지. 근린상가의 「음식」형은 `food` 태그를 더한다(6.10) |

**형(型)**: `build`·`landmark`·`recruit` = **더하기형**(기본점수를 더함), `policy` = **곱하기형**(점수·속도에 배율), `event` = 일회형. 덱 빌딩 뷰가 이걸로 센다(B43).

**목록** — 비용·기간은 sim-plan 규격표(소 50~200·1~3개월 / 중 300~900·6~12 / 대 1,200~2,500·18~24 / 단지 1ha당 300·3개월) 안에서 잡은 출발값.

| id | 이름 | 급 | 종류 | 기여 | 비용 | 기간 | 연면적 | 희귀 |
|---|---|---|---|---|---|---|---|---|
| house | 단독주택 | S | build | 주거 | 120 | 2 | 400 | 흔함 |
| rowhouse | 연립주택 | M | build | 주거 | 400 | 8 | 3,000 | 흔함 |
| apt | 아파트 | L | build | 주거 | 1,800 | 20 | 60,000 | 흔함 |
| rental | 공공임대주택 | M | build | 주거 | 500 | 9 | 5,000 | 흔함 |
| youth | 청년주택 | M | build | 주거 .8 · 기술 .2 | 450 | 8 | 3,500 | 희귀 |
| mixedLM | 복합단지 | LM | landmark | 주거 .6 · 상권 .4 (비율 조정) | — | — | 20,000/ha | 희귀 |
| redevLM | 재개발단지 | LM | landmark | 주거 .7 · 상권 .3 (철거 포함) | — | — | 18,000/ha | 희귀 |
| resLaw | 주거환경 조례 | — | policy | 주거 점수 ×1.3 | 100 | 0 | — | 희귀 |
| daycare | 어린이집 | S | build | 교육 .6 · 의료복지 .4 | 150 | 3 | 500 | 흔함 |
| school | 학교 | M | build | 교육 | 600 | 10 | 9,000 | 흔함 |
| library | 도서관 | M | build | 교육 .7 · 문화관광 .3 | 400 | 8 | 3,000 | 흔함 |
| academy | 학원가 | M | build | 교육 .6 · 상권 .4 | 350 | 6 | 2,500 | 흔함 |
| campusLM | 대학 캠퍼스 | LM | landmark | 교육 .6 · 기술 .4 | — | — | 9,000/ha | 전설 |
| eduZone | 교육특구 지정 | — | policy | 교육 점수 ×1.5 | 150 | 0 | — | 희귀 |
| univBranch | 대학 분교 유치 | L | recruit | 교육 .7 · 기술 .3 | 협상 | 18 | 20,000 | 희귀 |
| clinic | 의원 | S | build | 의료복지 | 180 | 3 | 600 | 흔함 |
| healthCtr | 보건소 | M | build | 의료복지 | 500 | 9 | 2,500 | 흔함 |
| seniorCtr | 노인복지관 | M | build | 의료복지 | 450 | 8 | 2,500 | 흔함 |
| careCtr | 돌봄센터 | S | build | 의료복지 .7 · 교육 .3 | 150 | 2 | 400 | 흔함 |
| hospital | 종합병원 | L | build | 의료복지 | 2,200 | 24 | 40,000 | 희귀 |
| hospBranch | 대학병원 분원 유치 | L | recruit | 의료복지 | 협상 | 20 | 45,000 | 전설 |
| careLaw | 공공의료 확충 | — | policy | 의료복지 점수 ×1.4 | 120 | 0 | — | 희귀 |
| pocketPark | 쌈지공원 | S | build | 녹지환경 | 80 | 1 | 0 | 흔함 |
| streetTree | 가로수길 | S | build | 녹지환경 .8 · 교통 .2 | 100 | 2 | 0 | 흔함 |
| park | 근린공원 | M | build | 녹지환경 | 300 | 8 | 0 | 흔함 |
| stream | 생태하천 정비 | L | build | 녹지환경 .8 · 문화관광 .2 | 1,400 | 18 | 0 | 희귀 |
| cityParkLM | 도시공원 | LM | landmark | 녹지환경 | — | — | 500/ha | 희귀 |
| greenLaw | 녹지 조례 | — | policy | 녹지환경 점수 ×1.5 | 80 | 0 | — | 희귀 |
| busStop | 정류장 | S | build | 교통 | 60 | 1 | 0 | 흔함 |
| parking | 주차장 | M | build | 교통 | 350 | 6 | 6,000 | 흔함 |
| road | 도로 신설 | M | build | 교통 | 500 | 8 | 0 | 흔함 |
| transit | 환승센터 | L | build | 교통 .7 · 상권 .3 | 1,600 | 20 | 15,000 | 희귀 |
| ic | IC | L | build | 교통 .6 · 산업 .4 | 2,400 | 24 | 0 | 희귀 |
| stationLM | 역세권 개발 | LM | landmark | 교통 .5 · 상권 .5 (비율 조정) | — | — | 16,000/ha | 전설 |
| transitLaw | 대중교통 조례 | — | policy | 교통 점수 ×1.4 | 100 | 0 | — | 희귀 |
| store | 편의점 | S | build | 상권 | 70 | 1 | 100 | 흔함 |
| nshop | 근린상가 | M | build | 상권 (형태: 일반·음식) | 450 | 7 | 4,000 | 흔함 |
| market | 전통시장 정비 | M | build | 상권 .8 · 문화관광 .2 | 600 | 9 | 5,000 | 흔함 |
| bigShopLM | 대형 상업 | LM | landmark | 상권 | — | — | 12,000/ha | 희귀 |
| franchise | 프랜차이즈 유치 | S | recruit | 상권 | 협상 | 3 | 800 | 흔함 |
| shopLaw | 상권 활성화 조례 | — | policy | 상권 점수 ×1.3 | 100 | 0 | — | 흔함 |
| nightMarket | 야시장 | — | event | 상권 .5 · 문화관광 .5 | 60 | 0 | — | 흔함 |
| factory | 소공장 | M | build | 산업 | 700 | 10 | 8,000 | 흔함 |
| warehouse | 물류창고 | M | build | 산업 .8 · 교통 .2 | 600 | 8 | 10,000 | 흔함 |
| industryLM | 산업단지 | LM | landmark | 산업 1.0 · 교통 .1 · 녹지환경 −.05 (정규화) | — | — | 15,000/ha | 희귀 |
| bigCorp | 대기업 사업장 | L | recruit | 산업 | 협상 | 24 | 80,000 | 전설 |
| midCorp | 중견기업 유치 | L | recruit | 산업 | 협상 | 18 | 30,000 | 희귀 |
| taxCut | 기업 감면 | — | policy | 유치 성사 +15%p | 100 | 0 | — | 흔함 |
| smartFactory | 스마트공장 지원 | — | policy | 산업 점수 ×1.3 | 120 | 0 | — | 희귀 |
| lab | 연구소 | L | build | 기술 | 1,200 | 18 | 12,000 | 희귀 |
| incubator | 창업보육센터 | M | build | 기술 .8 · 상권 .2 | 400 | 7 | 3,000 | 흔함 |
| knowledgeCtr | 지식산업센터 | L | build | 기술 .7 · 산업 .3 | 1,500 | 20 | 25,000 | 흔함 |
| researchLM | 연구단지 | LM | landmark | 기술 | — | — | 10,000/ha | 희귀 |
| nationalLab | 국립연구원 이전 | L | recruit | 기술 .8 · 교육 .2 | 협상 | 20 | 30,000 | 전설 |
| agency | 공공기관 이전 | L | recruit | 기술 .6 · 상권 .4 | 협상 | 18 | 25,000 | 희귀 |
| talent | 기술 인재 지원 | — | policy | 기술 점수 ×1.4 | 120 | 0 | — | 희귀 |
| culture | 문화시설 | M | build | 문화관광 | 500 | 9 | 4,000 | 흔함 |
| hall | 공연장 | L | build | 문화관광 | 1,300 | 18 | 12,000 | 희귀 |
| hotel | 숙박시설 | M | build | 문화관광 .7 · 상권 .3 | 650 | 10 | 8,000 | 흔함 |
| infoCtr | 관광안내센터 | S | build | 문화관광 | 90 | 2 | 200 | 흔함 |
| sportsCtr | 체육센터 | M | build | 문화관광 .6 · 의료복지 .4 | 450 | 8 | 3,500 | 흔함 |
| sportsLM | 문화체육단지 | LM | landmark | 문화관광 .8 · 녹지환경 .2 | — | — | 6,000/ha | 희귀 |
| festival | 지역 축제 | — | event | 문화관광 | 80 | 0 | — | 흔함 |
| sportsEvent | 스포츠 대회 | — | event | 문화관광 .7 · 상권 .3 | 150 | 0 | — | 희귀 |
| expo | 박람회 | — | event | 문화관광 .5 · 기술 .5 | 200 | 0 | — | 희귀 |
| tourZone | 관광특구 지정 | — | policy | 문화관광 점수 ×1.5 | 150 | 0 | — | 희귀 |
| smallBiz | 소상공인 지원 | — | policy | 상권 소진속도 ×1.3 | 80 | 0 | — | 흔함 |
| settleSupport | 정착 지원 | — | policy | 정착 유입 ×1.3 | 100 | 0 | — | 희귀 |
| fiscal | 재정 건전화 | — | policy | 유지비 ×0.9 | 50 | 0 | — | 희귀 |
| smartCity | 스마트시티 시범 | — | policy | 교통·기술 점수 ×1.2 | 300 | 0 | — | 전설 |

- 업그레이드 이름: 학교 → 큰 학교 → 명문고 · 소공장 → 중공장 → 대공장 · 근린상가 → 복합상가 → 대형 쇼핑몰(sim-plan 예). 나머지는 `이름 Lv2`.
- **해금**(B05·B35): 처음부터 쓸 수 있는 것 = 흔함 전부 + 부문마다 희귀 1종(`startUnlock`: youth·eduZone·careLaw·greenLaw·transitLaw·bigShopLM·industryLM·lab·hall). 나머지 희귀는 과제 🥇·최종 결산 해금으로, 전설은 프로필 해금 또는 주력산업 선포(그 판 한정, 6.11)로.
- 덱 20종은 해금된 카드에서 고른다. 처음에 해금된 것이 20종보다 많아야 고르는 맛이 있다(흔함 35종 + 부문별 희귀 9종 = 44종).

## 3.5 `tasks.json` — 13장

## 3.6 합성 자료 (`gen_fixture.mjs`)

클라우드에는 지도 원본(지적도·국가기본도)이 없다. 엔진과 실행기는 합성 자료로 만들고 맞춘다.
- `gen_fixture.mjs --seed 1` → `web/game/data/fixture/blocks.json`·`start.json` (같은 형식). 시드가 같으면 같은 파일.
- 블록 400개, 면적 로그정규(중앙 1.2ha, 0.3~9ha), 도로 폭 6~30m, 지목 비율 무작위, `kind` 는 3.1 규칙으로 계산.
- 기존 건물: 블록마다 0~12동, 용도 분포 주거 40 · 상권 18 · 산업 14 · 교육 6 · 의료복지 5 · 기술 4 · 문화관광 4%, 녹지·교통은 지목 면적.
- 시작 인구는 3.2 식으로 계산(약 26,000이 나오게 주거 연면적을 맞춤).
- **실제 자료가 오면 `start.json`·`blocks.json` 만 바꾸고 실행기를 다시 돌린다.** 계수가 틀어지면 레버가 다시 맞춘다.

---

# 4 상태

JSON 하나로 직렬화된다(함수·Map·Date·undefined 금지). 저장·재생·해시 비교의 단위다.

```js
state = {
  v: 1, seed: 123456, mode: "free" | "task", taskId: null,
  term: 1,                       // 연임 횟수 (1부터)
  month: 0,                      // 0 = 판 시작 전, 1..length
  length: 48,
  phase: "plan" | "deck" | "run" | "yearEnd" | "ended",
  sectorsOn: ["housing",…],      // 축소판은 셋
  features: { main:true, agg:true, recruit:true, replan:true, landmark:true, fgrade:true },

  plan: { housing: 12, … },      // 합 100
  planHistory: [ { from: 1, plan: {…} } ],   // 재정비 구간 (6.9)
  replanCount: 0, reviewUntil: 0,            // 심의 끝나는 달
  deck: ["school", …],           // 20종
  unlocked: ["…"],               // 이번 판에 쓸 수 있는 카드(프로필 해금 + 판 안 지급)
  built: { school: { total: 3, sinceLv: 0, lv: 2 } },

  pop0: { night: 26000, day: 31000 },   // 기준 인구 — 판 안에서 불변 (B25)
  pop: { night: 26000, day: 31000 },
  sector: { housing: { fill: 1.0, m2: 2100000, occ: 0.95 }, … },  // fill = 판정 충족률(기준 인구 기준)
  blocks: { b0123: { parcels: {p1: {state:"empty"|"existing"|"building"|"site"|"stalled"|"demolishing", ref}}, landmark: null|projId, pop:{night,day} } },
  buildings: { g001: { cardId, lv, blockId, parcelId, w, m2, score, cost, builtMonth, vacant:false, recruitId:null } },
  removedExisting: ["건물 id", …],      // 철거한 기존 건물 (화면이 숨김)
  projects: [ { id, cardId, kind, blockId, parcelId, form, ratio, lv, total, paid, months, done, stalled: 0, score, w, m2, startMonth } ],

  cash: 2000, debt: 0,
  income12: [],                  // 최근 12개월 수입 (채무비율·차입 한도)
  policies: { greenLaw: { since: 5 } },
  contracts: [ { id, cardId, buildingId, taxPerYear, endMonth } ],
  negotiations: [ { id, cardId, candidate, offer, p, roll, state } ],

  conditions: { era: { econ, fund, industry, popTrend }, outside, wind: { era: -1|0|1, outside: -1|0|1 } },
  events: { table: [ … 8장 ], pendingShock: null, notices: [ {kind, dueMonth, cond, amount} ] },

  agg: { declared: [ { type, blockIds, month } ] },
  main: { sustain: 0, declared: null | { sector, month } },
  fail: { f: 0, debt: 0, pop: 0 },
  year: { completedScore: 0, startFill: {…}, aggDeclared: 0, oversupplyMonths: 0, checks: {} },
  yearScores: [],                // [{ base, yearMult, weight, score }]
  history: [ … 월별 요약, 9장이 씀 ],
  log: [ … 한 줄 기록 ],
  ended: null | { reason: "term" | "F" | "crisis" | "extinct" | "taskFail" | "taskDone", month, line }
}
```

---

# 5 엔진 함수와 한 달의 순서

## 5.1 순수 함수 규칙
- 입력 `state` 를 고치지 않는다. 새 객체를 돌려준다(`structuredClone` 후 고쳐도 된다).
- `Date`·`Math.random`·`fetch`·DOM·three 를 쓰지 않는다. 날씨·실시간 자료를 읽지 않는다(B02).
- 같은 `(seed, actionsLog)` → 같은 `state`. 시험은 상태 JSON 의 해시로 비교한다.

## 5.2 난수 (`rng.js`)
- `rng(seed, stream, ...keys)` → `[0,1)` 하나. FNV-1a 32비트로 `seed:stream:keys` 를 해시해 mulberry32 시드로 쓴다.
- 줄기 이름: `table`(사건표) · `era` · `news` · `shock` · `recruit` · `roll`(협상 굴림) · `biz`(화면 업종) · `bot`(봇 전용).
- **판정에는 난수를 쓰지 않는다**(B13). 난수가 들어가는 곳은 8장의 사건표 전개, 협상 굴림, 화면 업종뿐이다.

## 5.3 함수
```js
newGame({ seed, mode, taskId, coef, cards, start, blocks, profile }) → state      // phase "plan"
setPlan(state, plan) → state            // phase "plan" → "deck". 1..30, 합 100, 켜진 부문만
setDeck(state, ids) → state             // phase "deck" → "run". 20종, 해금된 것만 (B34 순서 강제)
preview(state, action) → Preview        // 상태 안 바꿈. 확정하면 나올 값 전부 (B11·B42)
commit(state, actions[]) → { state, results[] }   // 확정. 하나씩 검사해 되는 것만 (B12)
advance(state, how) → { state, stops[] }          // how = 1 | 3 | "complete" | "event" (B15)
yearEnd(state, choices) → state         // 결산 화면에서 고른 것(업그레이드·새 카드·재정비) 반영
renew(state, newSeed) → state           // 연임 (6.14)
report(state) → Report                  // 9장
```
`Preview` = `{ ok, reasons[], cost, months, reserve, availableAfter, budgetBar, score, scoreParts:{base,plan,band,synergy,stage,policy}, fillDelta:{s:Δ}, jobs, oversupply:{s:[before,after]}, mainGate:{fillBefore, fillAfter, rank}, warnings[] }`.
`budgetBar = reserve ÷ available` (B42 예산선). 1 을 넘으면 `ok:false`.
**`preview` 와 `commit` 은 같은 함수를 부른다.** 미리보기와 실제가 다르면 숨긴 수치가 생긴다(B11).

## 5.4 진행과 멈춤 (B15)
`advance` 는 한 달씩 `tickMonth` 를 부르고, 아래가 생기면 그 달 끝에서 멈춘다.

| 멈춘다 | 안 멈춘다 |
|---|---|
| 돌발 · 공고 마감 · 완공 · 차질 · 집적 선언 · 협상 결과 · 계약 만료 · 선포 · 연말(12의 배수) · 판 끝 · 패배 | 자재비 같은 단순 시세 소식(요약으로 쌓임) |

`"complete"` = 진행 중 사업이 하나 완공될 때까지, `"event"` = 위 멈춤 중 하나가 나올 때까지(최대 12개월).

## 5.5 `tickMonth` 순서 — 바꾸지 않는다
```
 1  month++
 2  이번 달 사건 적용: 소식(이번 달 비용 배율·제안), 공고 게시·마감 판정, 돌발 발생 (8장)
 3  사업 지출: 각 사업 월지출 = total ÷ months. 금고가 모자라면 차질 처리 (6.5)
 4  사업 진행: 중단 아닌 사업 done++. done == months 면 완공 (6.6 · 7)
 5  협상·이전 진행, 계약 만료 처리 (7.3)
 6  인구 (6.3) → 공실·소진 (6.4)
 7  충족률 재계산 (6.2)
 8  수입 − 유지비 − 이자 → 금고. 제도 운영비 포함 (6.5)
 9  집적 판정 → 선언·보상 (6.10)
10  주력산업 관문 → 지속 카운트 → 선포 (6.11)
11  패배 판정 (6.12)
12  연간 집계(이번 해 완공 점수·공급과잉 달 수 등) · history 한 줄 · validate()
13  month % 12 == 0 이면 phase = "yearEnd" (6.13)
```

---

# 6 계산

## 6.1 공급의 단위
- 엔진 안의 부문 공급은 **판정 충족률 그 자체**(`sector[s].fill`)로 들고 다닌다. 시작값은 `start.json` 의 정규화된 `fill`.
- 카드가 더하는 몫: `Δfill_s = 기준 비용 × lv × fill.gainPerCost_s × w_s × 동수` (단지는 기준 비용 대신 사용 ha × perHa × density).
  - 기준 비용(배분·반복·자재비 배율을 곱하기 전)을 쓰는 이유: 싸게 지었다고 덜 채워지면 안 된다.
  - **Lv 만큼 기여**(B36): Lv2 는 ×2, Lv3 는 ×3. 비용 쪽 Lv 배율(`lvCost`)과는 다른 값이다.
- 기존 건물 하나의 몫 = `start fill_s × (그 건물 m2 ÷ 그 부문 시작 m2)`. 철거·철수 때 이만큼 뺀다.
- 연면적(`m2`)은 따로 들고 다닌다 — 일자리·수입·유지비·화면 환산용(B25 「속으로는 연면적」).

## 6.2 충족률 (B25·B28)
```
판정_s = sector[s].fill
체감_s = 판정_s × pop0.night ÷ pop.night            (선포한 주력 부문은 ÷ main.extDemand 를 한 번 더)
band(x) = x < 0.4 → 1.5 · x < 0.7 → 1.3 · x < 1.6 → 1.0 · x < 2.0 → 0.5 · 그 이상 → 0.2
```
- 구간 사이를 보간하지 않는다. 화면은 같은 눈금 그림에 점 하나로 보인다.
- 「적정」은 0.7~1.6 이다(눈금 그림의 1.0 은 가운데 표시).
- 선포한 주력 부문은 `band = max(band, 1.0)` 으로 고정(B54).

## 6.3 인구 (B21·B29)
```
일자리_s   = sector[s].m2 × jobsPerArea_s ÷ 1000 × (주거·상권·산업이면 occ_s, 아니면 1)
일자리     = Σ 일자리_s
일하는 거주민 = min(pop.night × laborRate, 일자리)
일자리 여유 = 일자리 − 일하는 거주민
정주여건 Q  = 평균( min(체감_housing,1), min(체감_edu,1), min(체감_care,1) ) × 집적 보정
주거 여유   = 주거 수용 − pop.night        주거 수용 = sector.housing.m2 ÷ m2PerResident
유입 = min( 주거 여유,  absorb.housingPeople × (주력 부문이 주거면 extDemand),
            (일자리 여유 × inflowRate × Q  +  pop0.night × settleRate × Q) × 시대 보정 × 외부 보정 × 선포 보정 × 집적 보정 )
이탈 = pop.night × outflowRate × (Q < judge.floor 이면 outflowLowQ, 아니면 1)
pop.night += 유입 − 이탈       (한 달 변화는 ±pop.clamp, 선포 후 ±main.popClamp 로 자름)
pop.day    = pop.night × dayBase + 일하는 거주민 + (일자리 − 일하는 거주민) × commuteRate + 방문(문화관광 m2 × 집적 보정)
```
- 「모든 건물이 일자리를 만든다」 = `jobsPerArea` 가 아홉 부문 전부에 있다.
- 기반부족이 저절로 보인다: 일자리는 느는데 주거 여유가 없으면 `유입` 이 막히고 `pop.day` 만 커진다.
- 블록 인구(맵 색칠용): 야간은 블록의 주거 연면적 비율로, 주간은 블록의 일자리 비율로 나눈다(B21 「블록에 붙인다」).

## 6.4 공실·소진·공급과잉 (B26·B29)
주거·상권·산업만 `occ`(차 있는 비율)를 가진다.
```
주거   occ = pop.night ÷ 주거 수용
상권   점포 = shop.m2 ÷ m2PerStore,  필요 점포 = (pop.night + pop.day × dayWeight) ÷ backPerStore
       찬 점포 += min(absorb.shopStores × 제도·선포 보정, 필요 점포 − 찬 점포)   (필요가 줄면 같은 속도로 빠짐)
       occ = 찬 점포 ÷ 점포
산업   찬 연면적 += min(absorb.industryM2 × 시대·선포 보정, 빈 연면적)        occ = 찬 ÷ 전체
공실률 = 1 − occ
소진속도  = 위 absorb (화면 단위로 환산: 호·점포·㎡)
소진기간  = 빈 양 ÷ 소진속도 (개월)
공급과잉  = 최근 3개월 평균 「완공으로 늘어난 양」 ÷ 소진속도     (1 이면 딱 맞음)
```

## 6.5 돈 (B22·B23·B52)
```
월 수입   = pop.night × perPop  +  Σ(민간 부문 m2 × occ) × perM2  +  국비  +  행사 수입
            × 시대 경기 보정 × agg.incomeMult^(선언한 집적 수)  −  감면 계약 월액
            민간 부문 = 주거·상권·산업·기술·문화관광
월 유지비 = Σ 내가 지은 건물 원가 × upkeepRate × (빈 건물이면 vacantUpkeepMult) × 제도 보정  +  제도 월 운영비
월 이자   = debt × interestYear ÷ 12
금고     += 월 수입 − 월 유지비 − 월 이자            (사업 지출은 5.5 의 3단계에서 이미 뺐다)

예약된 돈     = Σ 진행 중 사업의 (total − paid) × reserveRatio
쓸 수 있는 돈 = cash − 예약된 돈
확정 가능     = 새 사업 total × reserveRatio ≤ 쓸 수 있는 돈
채무비율      = debt ÷ Σ income12      (12개월이 안 찼으면 평균 × 12)
```
- 기존 도시의 유지비는 수입 계수에 이미 빠져 있다고 본다. 유지비는 **이 판에서 지은 것만**(부록 A4).

**차질**(5.5 의 3단계):
1. 이번 달 갚을 사업비 합 > cash 이면, 월지출이 큰 사업부터 `stalled++` 하고 그 달 진행을 멈춘다. 남은 사업비 ≤ cash 가 될 때까지.
2. 중단된 사업마다 위약금 `total × stallPenalty` 를 금고에서 뺀다(모자라면 금고 0 아래로 내려간다 — 그게 재정위기로 이어진다).
3. `stalled` 가 `cancelAfter`(2) 에 이르면 **해지**: 낸 돈은 날아가고, 필지(또는 블록)는 `stalled` 상태 「공사 중단 현장」으로 남는다. 그 해 기본점수에서 매달 `abandonPenalty`. 프로필의 「중단 현장」 목록에 더한다(12장).
4. 다시 낼 수 있게 되면 `stalled = 0` 으로 돌아가 이어서 짓는다.

## 6.6 카드 비용·기간·반복·업그레이드 (B35·B36·B37·B45·B47)
```
배분 배율   = planA − planB × Σ_s(w_s × 배분점_s)        (기여 비율로 가중)
반복 배율   = 1 + repeatStep × (built[id].sinceLv)        (n번째 = 앞서 sinceLv 번 지음)
Lv 배율    = lvCost[lv − 1]
비용 = 기준 비용 × 배분 배율 × 반복 배율 × Lv 배율 × cost.cardMult(주 부문) × 이번 달 소식 배율 × 업체 제안 × 집적 costMult × 시대·외부 보정  + 진입도로
기간 = round(기준 기간 × 배분 배율 × cost.monthsMult) + 진입도로 기간,   1 ≤ 기간 ≤ 24
```
- 「주 부문」 = `w` 가 가장 큰 부문.
- 진입도로: 건물 카드 필지가 `road:false` 면 `cost.road` 를 더한다(sim-plan 「+180 · +3개월」). 단지는 포함.
- **업그레이드**: 완공할 때 `built[id].total++`, `sinceLv++`. `total` 이 `lvAt[0]`(3) 이 되면 Lv2, `lvAt[1]`(5) 이 되면 Lv3. 오를 때 `sinceLv = 0`(반복 배율이 처음으로, B47). 이미 지은 건물은 그대로고 다음부터 큰 것을 짓는다.
- 연말 보상·집적의 「한 단계 당김」 = `total` 을 다음 문턱으로 올리고 `lv++`, `sinceLv = 0`.
- 덱의 20종은 매달 전부 보이고, 같은 카드를 몇 번이고 고를 수 있다. 손패·뽑기·교체 없음(B35).

## 6.7 점수 (B10·B27·B45·B51)
**확정할 때 계산해 사업에 적어 두고, 완공할 때 적립한다.** 그래야 미리보기와 결과가 같다.
```
기본값   = 기준 비용 × tierRatio[tier] × lv                (단지: 사용 ha × scorePerHa × density)
카드 점수 = Σ_s  w_s × 기본값 × (배분점_s ÷ 10)^planExp × band(체감_s) × 제도 배율_s × 시대 산업 보정_s
            × 입지 × 도시단계
입지     = Π 이웃 블록(nbr)과 같은 블록의 완공 건물과의 궁합 m  을 synergyRange 로 자름
도시단계 = scalePop == 0 이면 1, 아니면 max(stageFloor, min(1, pop.night ÷ scalePop))
```
- 음수 기여(`w<0`)는 점수에서 빼지 않고 충족률에서만 뺀다.
- 완공 시 보정 두 가지: ① 선포한 주력 부문 몫은 `band` 를 `max(band,1.0)` 로 다시 계산 ② 선포 뒤 완공된 주력 부문 몫 × `main.scoreBonus`(1.5).
- 행사 점수 = 비용 × `tierRatio.S` × 규모 배율 — 쓴 달에 바로 그 해 완공 점수에 더한다.
```
그 해 기본점수 = 그 해 완공 점수 합 + 도시 재고 점수 × stockRate − 감점(중단 현장·빈 건물)
도시 재고 점수 = 지금 서 있는 내가 지은 건물들의 점수 합 (철거하면 뺀다)
연점수 = 그 해 기본점수 × 연차 배수 × yearWeight[해 − 1]
최종   = Σ 연점수 × 임기 배수
```

## 6.8 배수 (B14·B46·B57·B58)
모두 곱한다. 조건이 안 되면 ×1.0(표시는 「—」).

**연차 배수** — 연말(12의 배수)에 판정해 확정. 확정된 값은 안 바뀐다.
| 이름 | 조건 | 값 |
|---|---|---|
| 집적효과 | 그 해에 집적을 하나 이상 선언 | `yearMult.agg` 2.0 |
| 공급 조절 | 그 해 12개월 동안 주거·상권·산업 어느 것도 공급과잉 > `supplyCtrlMax`(2.0) 인 달이 없음 | `yearMult.supplyCtrl` 1.5 |
| 부족한 걸 채움 | 연초에 판정 < 하한선이던 부문이 1개 이상 있었고, 연말에 그 부문이 전부 하한선 이상 | `yearMult.fillGap` 1.5 |

**임기 배수** — 최종 결산(또는 패배 시점)에 한 번.
| 이름 | 조건 | 값 |
|---|---|---|
| 주력산업 | 선포함 | `main.termMult[부문]` 5.0 |
| 공약이행률 | 6.9 의 값 → `termMult.pledge` 구간. 재정비 2회째부터 상한이 회당 `pledgeCut` 씩 깎임 | ×1.2~×2.8 |
| 무철거 | 판 동안 철거 0회 | `termMult.noDemolish` 1.2 |
| 균형 | 판 끝에 켜진 부문 **전부**의 판정 충족률이 0.7·0.9·1.1 이상 | ×1.3 · ×2.5 · ×5.0 (가장 높은 칸 하나) |
| 계획 안 바꿈 | 재정비 0회 + 공약이행률 ≥ 80 | `termMult.noReplan.m` 1.3 |

예: 주력산업 5.0 × 공약이행률 2.8 × 균형 1.3 = 18.2 (sim-plan 최종 결산 예).
**예상 배수**(보고서): 연차 = 지금까지 성립한 조건으로 셈 · 임기 = 지금 끝나면 붙을 것 · 「올해 결산하면 ×A · 지금 끝나면 ×B」.

## 6.9 공약이행률 (B50)
「계획한 대로 돈을 썼는가」.
```
실제 비중_s = (확정한 사업 기준 비용 × w_s 의 합) ÷ (확정한 사업 기준 비용 합)     (제도·행사 포함, 유치는 감면 총액)
이행률 = 100 × (1 − ½ × Σ_s | 실제 비중_s − 배분점_s ÷ 100 |)                (0~100)
```
- 재정비가 있으면 구간마다 그 구간의 계획과 그 구간에 확정한 사업으로 따로 계산하고, 구간 길이(개월)로 가중 평균(sim-plan 「1~18개월 94% · 19~48개월 88% → 91%」).
- 보고서 권고는 같은 값으로 만든다: `배분 비중 − 실제 비중 ≥ 5%p` 인 부문 → 「교육 배분 18인데 투자 9」.

## 6.10 집적 (B53)
「내가 지은 것이 쌓여서」. 기존 건물은 세지 않는다.

| 집적 | 세는 것(태그) | 임계 | 지속 효과 |
|---|---|---|---|
| 🎓 학군 형성 | edu | 5 | 주거 유입 ×1.2 · 교육 카드 비용 ×0.8 |
| 🍺 먹자골목 | food(근린상가 음식형·전통시장·야시장 행사 장소) | 5 | 야간 수입 ×1.05 · 인접 블록 정주여건 −0.05 |
| 🏭 공업 집적 | industry | 4 | 주간 인구 ×1.1 · 녹지환경 판정 −0.03 |
| 🔬 연구 클러스터 | tech | 4 | 기술 점수 ×1.2 · 유입 ×1.1 |
| 🌳 전원도시 | green | 6 + 녹지환경 판정 ≥ 1.3 | 정주여건 +0.1 · 유입 ×0.9 |
| 🚌 교통 결절 | traffic | 5 | 유치 성사 +0.1 · 상권 소진 ×1.2 |
| 🏥 의료 거점 | care | 4 | 유입 ×1.1 · 이탈 ×0.9 |
| 🎭 관광지 | culture | 5 | 방문 인구 ×1.3 · 문화관광 수입 ×1.2 |

- **구역**: 태그가 붙은 내 건물이 있는 블록들을 `nbr` 로 이은 연결 덩어리 하나. 그 덩어리 안 태그 개수 ≥ 임계면 선언(판정에 난수 없음, B13). 같은 종류는 판에 한 번만.
- 선언하면 그 자리에서 네 가지(B53): ① 금고 +`agg.cash` ② 위 지속 효과 ③ 그 태그 카드 비용 × `agg.costMult` ④ 월 수입 × `agg.incomeMult`. 그리고 그 해 연차 배수 「집적효과」 조건이 선다.
- 집적이 생기면 덱에서 그 태그 카드 하나를 한 단계 당길 수 있다(선언 화면에서 고름, B36).
- 임계값은 `agg.types[].at` — lever(⑤). 효과 크기는 lever 아님.

## 6.11 주력산업 (B54·B55)
매달(5.5 의 10단계) 켜진 부문 전부에 대해:
```
집중   판정_s ≥ main.fill[s]  그리고  판정_s 가 켜진 부문 중 최대(같으면 부문 차례)
기반   s 를 뺀 켜진 부문 전부가 판정 ≥ judge.floor  그리고  이번 달 경상 수지(수입 − 유지비 − 이자) ≥ 0
       — 「재정 흑자」는 경상 수지로 본다. 사업 지출까지 넣으면 짓는 동안은 늘 적자라 관문이 안 열린다
       — 부족 쪽만 본다. 과잉은 안 센다. 「인구 증가 중」은 조건이 아니다
지속   집중·기반을 같은 s 로 연속 만족한 달 수 → main.sustain(6) 이면 선포. 한 달이라도 깨지거나 s 가 바뀌면 0
```
**선포하면**(한 판에 한 번):
1. 그 부문 `band` 고정 ×1.0 이상 — 과잉 보정이 풀린다
2. 외부 수요: 그 부문 체감 분모 × `extDemand`, 그 부문 소진속도 × `extDemand`
3. 유입 × `inflowBoost`, 월 인구 변화 상한 `popClamp`
4. 그 부문과 관련된 집적 임계 × `aggThresholdMult` → 연쇄 선언
5. 전용 전설 카드 1종 지급(덱의 한 종과 바꿀지 그 자리에서 고름). 부문별: 주거 redevLM·교육 campusLM·의료복지 hospBranch·녹지환경 cityParkLM·교통 stationLM·상권 bigShopLM·산업 bigCorp·기술 nationalLab·문화관광 sportsLM 의 Lv3 판(부록 A8)
6. 이후 완공되는 그 부문 몫 점수 × `scoreBonus`(1.5)
7. 임기 배수 「주력산업」 성립

「○○도시」 이름: 산업 반도체 특별시·물류 거점 등 sim-plan 예를 부문별 2개씩 `cards.json` 옆 `titles` 에 두고 주 태그로 고른다.

## 6.12 패배·등급 (B03·B06·B07·B08)
매달(5.5 의 11단계):
```
주력 부문 = plan 에서 배분점이 가장 큰 부문 (같으면 부문 차례). 재정비하면 다시 계산
F등급    features.fgrade 이고 month ≥ fFrom(13):
           주력 부문을 뺀 켜진 부문 중 판정 < fCut(0.4) 인 것이 2개 이상 → fail.f++ , 아니면 0
           fail.f == fMonths(3) → ended "F"
재정위기  채무비율 > debtRatio(0.40) → fail.debt++, 아니면 0. == months(6) → ended "crisis"
소멸위험  pop.night < pop0.night × popRatio(0.70) → fail.pop++, 아니면 0. == 6 → ended "extinct"
```
- 자유 판은 `features.fgrade = false`(B06). 재정위기·소멸위험은 자유 판에도 건다 — sim-plan 1장 「실패하는 법」의 「자유 판에는 F등급이 없다. 재정위기·소멸위험만 걸린다」를 따른 것이다. **같은 장의 판 비교표는 자유 판 「지는 법: 없다」라고 적고 있어 서로 다르다. 사용자 결정 대기**(결정되면 이 줄과 sim-plan 을 같이 고친다).
- 끝나면 그 자리에서 멈춘다. 그 달까지로 연점수(진행 중인 해는 그 시점까지의 조건으로)와 임기 배수를 계산한다.
- **등급**: 최종 점수를 `coef.grades` 문턱과 비교 → SA·A·B·C·D. F등급 패배는 F. 재정위기·소멸위험 패배는 점수로 매기되 최고 D.
- 실패 한 줄(B09): `"{month}개월차 · {원인 문장} · {등급}"`. 원인 문장은 마지막 3개월 history 에서 가장 크게 나빠진 지표로 만든다(예: 「산업단지 사업비로 금고 고갈」 = 차질 해지가 원인이면 그 사업 이름).

## 6.13 결산 (B18·B50·B57·B58)
**연말**(month % 12 == 0, phase "yearEnd"):
1. 연차 배수 판정·확정 → 연점수 = 기본점수 × 연차 배수 × yearWeight
2. 보상: 금고 + `reward.cashPerCheck` × (성립한 연차 배수 개수) · 카드 업그레이드 = 성립 개수만큼(플레이어가 덱에서 고름) · 새 카드 1종(해금 안 된 희귀 3종을 보여 주고 1종 → 덱의 한 종과 교체할지 고름, 그 판 한정)
3. 내년 여건 공개(사건표에 이미 있음, 8.1)
4. 재정비할지(7.7) · 덱 보강(2의 새 카드)
5. 다음 해 집계 초기화(`year.*`, `startFill` = 지금 판정)

**최종**(month == length): 마지막 해 결산 → 임기 배수 → 최종 점수 → 등급 → 기록·해금(12장) → 자유 판이면 「연임」 버튼.

## 6.14 연임·미완공 (B04·B51)
- 진행 중 사업은 **그대로 다음 임기로 넘어간다.** 그 해 점수에는 완공해야 들어간다.
- `renew(state, newSeed)`: 이어지는 것 = 도시(블록·건물·인구·충족률)·금고·부채·진행 중 사업·덱·`built`. 초기화되는 것 = `plan`·`planHistory`·`replanCount`·연차 배수·공약이행률·여건·사건표(새 seed 로 다시 전개)·`main.declared`(새 임기에서 다시)·`agg.declared`.
- 새 임기의 기준 인구 = 지금 인구. 판정 충족률은 분모가 바뀌므로 `fill_s ×= 옛 pop0 ÷ 새 pop0` 로 다시 맞춘다(체감 값이 이어지게).
- 연임하지 않고 새 판을 열면, 프로필의 「중단 현장」 중 가장 최근 것 하나를 그 블록에 `stalled` 로 둔 채 시작한다(B52 「다음 판 여건에 올라온다」). 이건 판 번호 밖의 입력이므로 행동 목록 맨 앞에 `{type:"inherit", siteId}` 로 적어 재생이 가능하게 한다.

---

# 7 행동별 규칙

모든 행동은 `preview` → `commit` 으로 같은 검사를 거친다. 공통 검사: phase 가 "run" · 덱에 있는 카드 · 확정 가능(6.5) · 심의 기간이면 착공 불가(7.7).

## 7.1 짓는다 — 🟨 건물 카드 (`build`)
- 고르는 것: 블록 → 필지(자리) → 형태 → 동수(1~3, 같은 필지에 들어갈 만큼).
- 필지 조건: 상태 `empty` · 면적 ≥ `parcelMin[tier] × 동수` · 블록 `kind` 가 `none` 이 아님.
- 동수만큼 비용·점수·기여·연면적이 곱해진다(반복 체감은 동수만큼 n 이 늘어난 것으로 계산).
- 완공하면 필지 상태 `building`, `buildings` 에 한 줄.

## 7.2 단지 — 🟦 단지 카드 (`landmark`)
- 고르는 것: 블록(`kind:"landmark"`, 기존 건물 0동 — 재개발단지만 예외) → 규모(중형·대형·특대) → 비율(여러 부문 카드만, 각 부문 0.2~0.8).
- 사용 ha = 블록 면적 × `use[규모]`. 비용 = 사용 ha × `perHa` × `density[규모]` × 6.6 배율들. 기간 = round(사용 ha × `monthsPerHa`) (최대 24). 기본값 = 사용 ha × `scorePerHa` × `density`.
- 도로·주차는 포함(진입도로 비용 없음, B38).
- **자동 배치 안 함**(B39): 화면에 서는 것은 카드마다 정해진 랜드마크 틀 1~3 덩어리(11.6).
- 재개발단지: 블록 안 기존 건물 철거가 포함된다. 비용에 그 건물들 철거비(7.6)를 더하고 기간에 가장 긴 철거 기간을 더한다. 무철거 배수가 깨진다.

## 7.3 유치 — 협상 (`recruit`, B49)
**후보**: 사건표가 해마다 덱의 유치 카드 하나당 후보 1~2곳(`recruit.candidates`)을 만든다(이름은 「업종 + 번호」, 예 「반도체 제조 07」, B01). 후보마다 요구 조건이 정해져 있다.
```
요구 조건            값의 범위                        제안
법인세 감면          1~5년                            0~5년
부지 무상 제공       필수 / 선택                      수락 / 거절
진입도로 신설        필요 / 불필요                    수락 / 거절
인력 공급            n명 (= 그 기업 일자리 × 0.6)     지금 일자리 여유 거주민 수가 보임
```
**성사 가능성**(전부 화면에 식으로, B11):
```
p = recruit.base[희귀]                         흔함 0.6 · 희귀 0.45 · 전설 0.3
  + 감면: (제안 ÷ 요구) × 0.25  −  (요구 − 제안 > 0 이면 0.05 × 부족 연수)
  + 부지: 수락 +0.10 / 필수인데 거절 −0.30
  + 도로: 수락 +0.05 / 필요한데 거절 −0.15
  + 인력: min(0, (가용 인력 − 요구) ÷ 요구) × 0.3
  + 교통 판정 ≥ 1.0 이면 +0.05 · 교통 결절 집적 +0.1 · 기업 감면 제도 +0.15
  + 외부 여건(8.1) 보정
  → 0.05 ~ 0.95 로 자름
```
- 굴림은 사건표 전개 때 `rng(seed,"roll",후보id)` 로 이미 정해져 있다. `굴림 < p` 면 성사(B13). 같은 판 번호로 다시 해도 같은 결과.
- 한 후보와는 한 번만 협상한다. 결과는 그 달 끝에 나온다(멈춤).
- **연간 비용**(화면): 감면액 = 그 기업 연면적 × `recruit.taxPerM2Year`(월 수입에서 ÷12 씩 뺀다). 부지 무상 = 사용 면적(ha) × `recruit.landPerHa`(한 번). 도로 = `cost.road`.
- 성사하면: 자리 고르기(그 급에 맞는 필지 또는 단지 블록) → 이전 기간(카드 `months`) → 입주 = 완공과 같음(점수·기여·일자리). 계약 `endMonth` = 입주 + 감면 연수 × 12. 감면 동안 월 수입에서 감면액을 뺀다.
- **계약 만료**(멈춤): 재협상(감면 연장 n년, 같은 식의 p 와 미리 정해진 굴림) 또는 놓아줌. 놓아주면 철수 여부 = `rng` 로 미리 정한 값 < `recruit.leaveBase × (1 − 정주여건)` 이면 철수 → 8.4 의 철수 처리와 같다.
- 과잉투자·기반부족은 따로 규칙을 두지 않는다. 인구·공실 식(6.3·6.4)에서 저절로 나온다(B49).

## 7.4 제도 — 곱하기형 (`policy`)
- 맵 선택 없음. 확정하면 **즉시 발효**, 판 끝까지 계속(B41). 같은 제도는 판에 한 번.
- 비용 = 카드 비용(한 번) + 월 운영비 = 비용 × `policy.monthlyRate`(0.02).
- 효과 종류: `scoreMult{부문}`(발효 뒤 확정하는 그 부문 카드 점수 배율) · `recruitBonus` · `absorbMult{부문}` · `settleMult` · `upkeepMult`. 겹치면 곱한다.

## 7.5 행사 — 일회형 (`event`)
- 규모: 소·중·대 = 비용 ×1·×2·×4, 점수·수입 같은 배율.
- 장소가 필요하면(`needs` 태그: 축제는 녹지환경 또는 문화관광 건물이 있는 블록) 블록을 고른다. 없으면 맵 선택 없음.
- 쓰는 달: 점수(6.7) + 그 달 수입 + `방문 인구` 한 달 증가. 반복 체감은 적용한다.

## 7.6 철거 (덱 밖 기본 행동, B48)
- 대상: 기존 건물 또는 내가 지은 건물. 규모 = 연면적으로 `cost.demolish` 의 소·중·대.
- 비용 = 가상 신축비 × rate. 가상 신축비 = 연면적 × `cost.buildUnit[부문]`(내가 지은 건 실제 원가).
- 기간 동안 필지 `demolishing`(못 씀). 끝나면 `empty`, 그 건물 몫 충족률·연면적·재고 점수를 뺀다.
- 잔존가치 = 신축비 × max(0, 1 − 나이 ÷ `lifeYears`). 돈으로 돌려주지 않고 보고서에 「잔존가치 손실」로 보인다.
- 철거 1회라도 하면 무철거 배수가 깨진다.

## 7.7 재정비 (B16·B50)
- 할 수 있는 때: 연말 결산 화면 · 돌발 뒤 `replan.freeWindow`(3) 개월 안.
- 비용: 용역비 = 최근 12개월 수입 × `feeRate`. 돌발 직후 창 안이면 0.
- 심의: `reviewMonths`(3) 동안 새 착공(`build`·`landmark`·`recruit` 의 자리 확정) 불가. 제도·행사·철거·협상은 된다.
- 기록: `planHistory` 에 새 구간. 공약이행률은 구간별(6.9). `replanCount++` → 2회째부터 공약이행률 상한이 깎인다.
- 덱은 재정비로 바꿀 수 없다(B34 「덱 확정은 못 되돌린다」).

## 7.8 차입·상환
- `borrow(amount)`: `debt + amount ≤ Σ income12 × debtLimit`. 금고에 바로 들어온다.
- `repay(amount)`: 금고에서 빠진다.
- 둘 다 확정 없이 즉시(돈 행동이라 확정선 밖). 보고서 재정 블록에서 한다.

---

# 8 사건

`newGame`·`renew` 가 **판 시작에 48개월치를 통째로 전개**한다(`events.table[1..length]`). 이후 어떤 행동도 표를 바꾸지 않는다(B13).
표의 한 칸 = `{ month, news:[…], notice:{…}|null, shock:{…}|null, era:{…}|null, recruits:[…] }`.

## 8.1 여건 (B33)
**시대**: 네 축을 각각 뽑는다. 축마다 순풍 +1 · 평범 0 · 역풍 −1.
| 축 | 값(순풍/평범/역풍) | 효과 (`coef.era`) |
|---|---|---|
| 경기 | 호황 / 보통 / 불황 | 수입 ×1.1 / 1 / ×0.9 · 카드 비용 ×1.05 / 1 / ×0.95 |
| 국비 기조 | 균형발전 드라이브 / 보통 / 긴축 | 공고 빈도·금액 ×1.5 / 1 / ×0.5 |
| 산업 | 부문 하나 호황(상권·산업·기술·문화관광 중) / 없음 | 그 부문 카드 점수 ×1.3 · 소진 ×1.3 (호황은 순풍, 없음은 평범) |
| 인구 | 유입기 / 보통 / 인구절벽 | 시대 보정 ×1.5 / 1 / ×0.5 (sim-plan) |

시대 칸의 판정 = 네 축의 합 > 0 순풍 · = 0 평범 · < 0 역풍.

**외부**: 일곱 중 하나.
| 값 | 바람 | 효과 |
|---|---|---|
| 인근 시 산업단지 조성 | 역풍 | 산업 유치 성사 −0.15 · 산업 소진 ×0.8 |
| 인근 시 대형 상업시설 개장 | 역풍 | 상권 필요 점수 ×0.85 |
| 상위 기관 규제 강화 | 역풍 | 단지 비용 ×1.2 · 기간 +2 |
| 특이사항 없음 | 평범 | — |
| 광역철도 계획 발표 | 순풍 | 교통 카드 점수 ×1.3 · 유입 ×1.1 |
| 광역 도로 신설 | 순풍 | 유치 성사 +0.1 · 산업 소진 ×1.2 |
| 인근 시 인구 유출 | 순풍 | 유입 ×1.2 |

- 뽑는 확률: 축마다 세 값이 1/3 씩, 외부는 일곱이 1/7 씩. `windBias` 만큼 역풍 값들의 확률을 더하고 순풍 값들에서 뺀다(⑥ 레버).
- 「산업」 축의 호황 부문은 네 경제 부문 중 균등.
- 판 시작에 1년차, 그리고 2·3·4년차 여건을 미리 다 뽑아 둔다. 연말 결산에 다음 해 것을 공개(B33 「연말마다 다시 뽑힌다」).
- 난이도 표시 = 두 칸의 역풍 개수(●○○ 0개 ~ ●●● 2개) + 시대 네 축 중 역풍 개수를 점으로.
- **다시 뽑기**: 판 시작 화면에서 [다시 뽑기] = 새 판 번호. (같은 판 번호의 여건은 늘 같다.)

## 8.2 이번 달 소식 (B19)
매달 1~2줄. `coef.news` 의 종류와 확률·크기.
| 종류 | 효과 | 기간 |
|---|---|---|
| 자재비 변동 | 이번 달 확정하는 사업 비용 × (0.85~1.15) | 그 달 |
| 업체 제안 | 지정 부문 카드 한 건 × 0.8 | 그 달 |
| 국비 공모 공고 | 8.3 | 마감까지 |
| 인력 시장 | 일자리 여유가 있으면 유입 × 1.1 | 그 달 |
| 금리 변동 | 이자율 ±1%p | 3개월 |

자재비·인력·금리는 멈춤 없이 요약으로 쌓인다.

## 8.3 공고 (B56 📋)
- 게시: 「N개월 뒤 마감 · 조건 · 금액」. 조건 예: 녹지환경 판정 ≥ 1.0 · 교통 판정이 아홉 부문 중 상위 3 · 의료복지 판정 ≥ 0.9.
- 마감 달에 조건을 보면 성립 → 금고 + 금액(국비). 멈춤.
- 금액·빈도는 국비 기조 여건이 곱한다.

## 8.4 돌발 (B56 ⚡)
경제적인 것만. 자연재해 없음. 해마다 0~2회(`shock.perYear`), 종류는 `shock.kinds` 가중치, 달은 그 해 안에서 균등 — 전부 사건표에 미리 정해짐.

| 종류 | 대상 고르기(난수 없음) | 피해 |
|---|---|---|
| 기업 철수 | 유치 계약 중 가장 오래된 것 → 없으면 내가 지은 산업 건물 중 가장 큰 것 → 없으면 기존 산업 건물 중 가장 큰 것 | 그 건물을 **공급·일자리에서 뺀다**, `vacant:true`(유지비 ×2, 그 블록과 이웃 블록 상권 occ −0.05), 빈 건물 감점 |
| 국비 삭감 | — | 진행 중 공고 금액 ×0.5 · 6개월 동안 국비 수입 ×0.5 |
| 인근 시 갑작스러운 개발 | 지금 판정이 가장 높은 경제 부문 | 그 부문 소진 ×0.7 · 점수 ×0.8, 12개월 |

**대응**(기업 철수만 선택지가 있다, 멈춤 화면에서 고름):
| | 비용 | 결과 |
|---|---|---|
| [A] 즉시 대체 유치 | 원래 기업 감면 1년치 × 2 | 6개월 뒤 같은 크기 기업이 입주 — 공급·일자리 복구, 빈 건물 해제 |
| [B] 단계적 전환 | 철거비 수준(7.6 의 rate × 신축비) | 12개월 뒤 그 건물이 다른 부문(고름) 연면적 50% 로 전환 |
| [C] 방치 | 0 | 빈 건물 그대로 |
| [+] 산업위기대응지역 신청 | 0 | 잃은 일자리 ≥ `shock.crisisJobs` 이고 그 달 A 나 B 를 골랐을 때만 → 국비 `shock.crisisFund` + A·B 비용 절반 환급 |

- 돌발이 난 뒤 3개월은 재정비 용역비가 없다(7.7).
- 피해·대응 크기는 `coef.shock` (⑦ 레버).

## 8.5 누적 결과 (B56 📉)
난수가 아니다. 보고서 경고로 나온다(9장): 「주거 만족(정주여건) 3개월 연속 하락 — 이대로면 유출이 시작됩니다」 등. 결과는 6.3 식이 그대로 만든다.

---

# 9 보고서 자료 (`report(state)`, B31)

화면은 이 자료만 그린다. 계산하지 않는다.
```js
Report = {
  head: { yearMonth: "2033년 6월", month: 28, length: 48, left: 20, cash, available },
  news: [ { icon, text } ],                        // 이번 달 소식·공고·돌발
  summary: "주거 공급이 3개월째 공급과잉입니다. …",  // 규칙 문장 (아래)
  supply: [ { s, fillJudge, fillFelt, bar5, vacancy?, burnMonths?, trend:[6], state: "심각"|"부족"|"적정"|"과잉" , note } ],
  speed:  { oversupply:{ s:[6 값] }, absorb, buildRate, cause },
  money:  { cash:[6], income, upkeep, projectSpend, interest, net, debt, debtRatio, reserved, available },
  pop:    { night, day, deltaNight, ratioDay, note },
  projects: [ { name, done, months, total, monthly, risk } ],
  recruit: { contracts, negotiating, expiringSoon:[…], incoming:[…] },
  deck:   { count:20, addShare, levels:[{id,lv}] },
  agg:    { declared:[…], main:{ sector, gate:{ focus:[now,need,rank], base:{ok, blockers:[…]}, sustain:[n,6] } } },
  expected: { year:[{name, ok, note}], term:[{name, ok, value}], ifYearEnd, ifEndNow },
  warnings: [ … ], advice: [ … ],
  layers: { supply, speed, money, pop, projects, recruit, agg }   // 블록 번호 → 값 (11.3)
}
```
- 공실·소진은 주거·상권·산업에만 채운다(B26). 나머지는 `null`, 화면은 「—」.
- 남은 개월(`left`)은 언제나 있다(B09).
- **요약 문장**: 경고 중 가장 무거운 것 하나 + 그 원인 하나. 원인은 history 에서 찾는다(예: 지난 분기 착공 4건이 겹침 = 3개월 안 같은 부문 착공 수).
- **경고**(⚠): 공급과잉 > 2 · 금고 3개월 이상 연속 감소 · 다음 달 사업비 > 금고(차질 위험) · 감면 만료 ≤ 8개월 · 하한선 아래 부문 · 패배 카운트가 1 이상(「F등급까지 2개월」) · 정주여건 3개월 연속 하락.
- **권고**(▸): 계획 대비 투자 미달(6.9) · 하한선 바로 위(0.7~0.75) 부문 · 집적 임계까지 1 남은 것 · 주력산업 기반의 걸림돌.
- 아이콘·문장은 `report.js` 의 표 하나에서 만든다(문장 틀 + 값).

---

# 10 밸런스 실행기 (`scripts/game/balance.mjs`, B60·B61)

**숫자는 이게 맞춘다.** sim-plan 5장의 기준 여덟 가지를 재고, 어긋나면 lever 계수만 돌린다.

## 10.1 돌리는 판
- 측정용 규칙 = **표준 과제**(`tasks.json` 의 `standard`): 48개월 · 아홉 부문 · 모든 기능 · F등급 켬 · 시작 해금(3.4)만.
- 시드 N개(조정 중 50, 확정 전 200) × 봇 전부. 같은 시드 묶음을 반복마다 다시 쓴다(비교가 공정하게).
- 성능 목표: 48개월 한 판 ≤ 20ms(node, 합성 자료 400블록). 넘으면 엔진을 고친다 — 판 수를 줄이지 않는다.

## 10.2 봇 (`bots.mjs`)
봇 = `(state, rng) → 행동 목록`. 봇도 `preview` 로 고르고 `commit` 한다(플레이어와 같은 길).

| 봇 | 개수 | 하는 일 |
|---|---|---|
| `focus(s)` | 9 | 계획: s 에 30, 나머지 균등. 덱: s 기여 카드 우선 + 하한선 보강용. 매달: 쓸 수 있는 돈 안에서 s 판정 증가 ÷ 비용이 가장 큰 것. 나머지 부문이 0.75 아래로 가면 그 부문 가장 싼 카드로 보강. 돌발엔 [A]·[B] 중 금고 되는 것 |
| `balanced` | 1 | 전 부문 11~12점. 매달 판정이 가장 낮은 부문부터 |
| `normal` | 9 | `focus(s)` 와 같되 매달 상위 3개 선택지 중 `rng(bot)` 로 하나 — **보통 플레이** |
| `greedy` | 1 | 점수 ÷ 비용 최대 카드만 반복(소형 반복 감지) |
| `idle` | 1 | 아무것도 안 함 |
| `random` | 1 | 가능한 행동 중 무작위 |
| `naive` | 9 | `normal` 과 같되 돌발은 늘 [C] 방치 (⑦ 비교용) |

합 31. 봇 결정에 쓰는 난수는 `rng(seed,"bot",…)` 만 — 게임 사건표와 섞지 않는다.

## 10.3 기준 재는 법 (sim-plan 5장 그대로)
| | 기준 | 재는 법 | 대상 |
|---|---|---|---|
| ① | 아무것도 못 하는 달 ≤ 20% | 「쓸 수 있는 돈으로 놓을 수 있는 카드가 0개」인 달 ÷ 진행한 달 | `normal` |
| ② | 덱 20종 중 15종 이상 한 번은 씀 · 임기 말 미집행 금고 ≤ 총수입 10% | 판마다 쓴 종류 수의 중앙값 · 끝 금고 ÷ 48개월 수입 합 | `normal` 점수 상위 25% |
| ③ | 아홉 부문 어느 쪽으로 밀어도 30~36개월차에 주력산업 | 부문별 선포 달의 중앙값, 아홉 개 전부 범위 안 | `focus(s)` |
| ④ | 주력산업 달성 플레이끼리 최종 점수 차 3배 이내 | 선포한 판만, 부문별 최종 점수 중앙값의 최대 ÷ 최소 | `focus(s)` |
| ⑤ | 달성 판 4년차 ÷ 1년차 = 10~30배 · 미달 판 3~8배 | 연점수 비의 중앙값 | `focus(s)` 와 `balanced` |
| ⑥ | 보통 플레이 실패율 10~25% | 패배로 끝난 판 ÷ 전체 | `normal` |
| ⑦ | 돌발 한 번에 점수 30% 넘게 안 날아감 · 대응 잘하면 20% 이상 이득 | 같은 시드를 그 돌발만 지운 표로 다시 돌려 비교(`events.suppress` — 실행기 전용) · `normal` 과 `naive` 비교 | `normal`·`naive` |
| ⑧ | 매달 쓸 만한 선택지 3개 이상 · 마지막 12개월 미달 월 ≤ 2 | 그 달 놓을 수 있는 카드 중 (점수 ÷ 비용) ≥ 최고의 50% 인 종류 수 | `normal` |

## 10.4 레버 (`coef.levers.json`)
sim-plan 5장의 「어긋나면 돌릴 레버」를 계수 경로로 적은 것.
| 기준 | 레버 (방향) |
|---|---|
| ① | `money.perPop` ↑ · `money.perM2` ↑ · `cost.cardMult.*` ↓(소형 카드 비용 ↓) |
| ② | `money.perPop` ↓ · `cost.cardMult.*` ↓ · `cost.monthsMult` ↓ |
| ③ | 늦은 부문의 `main.fill[s]` ↓ · `fill.gainPerCost[s]` ↑ · `money.perPop` ↑ · `cost.monthsMult` ↓ |
| ④ | 센 부문 `main.fill[s]` ↑ · 약한 부문 `main.termMult[s]` ↑ |
| ⑤ | `score.stockRate` · `score.yearWeight` · `main.extDemand` · `main.inflowBoost` · `money.upkeepRate` |
| ⑥ | `judge.floor` · `money.upkeepRate` · `windBias` · `pop.outflowRate` |
| ⑦ | `shock.*` 피해 ↓ · 대응 효과 ↑ |
| ⑧ | `cost.cardMult.*` · `money.perPop` · `absorb.shopStores` |

## 10.5 자동 조정
```
측정 → 어긋남 점수 = Σ 기준별 (범위 밖 거리 ÷ 범위 폭)
반복 (최대 60회):
  어긋난 기준마다 그 레버 중 아직 안 써 본 것 하나를 한 걸음(±5%, min·max 안에서)
  다시 측정. 어긋남 점수가 줄면 받아들이고, 아니면 되돌리고 그 레버에 「안 됨」 표시
  모두 통과 → 끝
  모든 레버가 「안 됨」 → 끝
```
**끝나면 둘 중 하나를 낸다.**
1. **통과**: `coef.json` 을 새 값으로 바꾸고 `docs/sim-balance.md` 에 기준 표·시드 수·바뀐 레버를 적는다.
2. **구조 문제**: 어느 기준이 어느 레버로도 안 움직였는지, 측정값과 가장 가까이 간 값을 적어 **사용자에게 보고하고 멈춘다.** 이건 숫자가 아니라 규칙의 문제다. lever 가 아닌 값을 바꿔서 통과시키지 않는다(0장 2).

## 10.6 등급 문턱
통과한 계수로 `normal`·`focus`·`balanced` 의 생존 판 최종 점수 분포를 보고 정한다: SA = 상위 5% · A = 20% · B = 50% · C = 80% · 그 아래 D. `coef.grades` 에 적는다. 실행기가 매번 다시 쓴다.

## 10.7 축소판 기준 (14장 1단계용)
| 기준 | 범위 | 대상 |
|---|---|---|
| 🥉 달성률 | 60~85% | `normal`(3부문판) |
| 🥇 달성률 | 10~30% | `normal` |
| 실패율 | 10~25% | `normal` |
| 할 일 없는 달 | ≤ 20% | `normal` |

---

# 11 화면

## 11.1 /sim 진입 (B01·B02·B61)
- `web/sim.html` + `web/sim.js`. 지도 뷰어(`index.html`)와 따로 연다 — 두 노선을 섞지 않는다.
- `sim.js` 가 쓰는 기존 모듈: `terrain` · `building-mesh` · `tiles` · `sky`(하늘만, 날씨는 연출로만 — 실시간 값을 게임 계산에 넘기지 않는다) · `util`. 안 쓰는 것: `live` · `pins` · `search` · `infopanel` · `realtrade` · `onsite` · `floorguide` · `traffic` · `trees` · `bus` · `weather`(장면 연출을 쓰더라도 게임 상태와 연결 금지).
- 나무·차량·보행자 끔(B61). 건물 이름표 끔. 업종은 「업종 + 번호」(3.2 의 6).
- 화면 위에 「가상 시뮬레이터 — 실제 자료가 아닙니다」 띠 상시(B01). 출처·라이선스는 `credits.js` 를 그대로.
- 배포: `scripts/package_web.py` 의 `DIRS` 에 `"game": {".js", ".json"}` 를 더하고, `sim.html` 안의 인라인 스크립트도 CSP 해시에 넣는다. Worker 는 정적 파일이라 `/sim.html` 이 그대로 열린다.

## 11.2 판 시작 순서 (B33·B34·B45)
```
① 여건 화면     시대 4축 · 외부 · 난이도 점 · [다시 뽑기] [이대로 시작]
② 계획 화면     아홉 슬라이더(1~30, 합 100이 아니면 확정 안 됨) · 정주/경제 합 · 부문별 「비용 ×0.80 · 점수 ×1.7」 바로 보임
                [계획 확정]  ← 누르기 전엔 ③이 안 열림
③ 덱 화면       해금 카드 목록 · 덱 빌딩 뷰(11.7) · 20종이 아니면 확정 안 됨 · [덱 확정]
④ 한 달 화면
```

## 11.3 한 달 화면 (B31·B32·B44)
sim-plan 4-2 ⑧ 그림 그대로.
```
┌ 머리 : 연월 · 남은 개월 · 금고(쓸 수 있는 돈) ───────────────┐
│ 맵(본체)                                  │ 월간 보고서(블록 목록) │
├ 덱 띠 : 20종 카드 · Lv 표시 ─────────────────────────────────┤
│ 이번 계획 : n건 · 예약 −x · 예상 배수 ×y      [확정] [진행 ▸] │
└────────────────────────────────────────────────────────────┘
```
**보고서 블록을 누르면 맵이 그 지표로 칠해진다**(B32). 블록 → 색:
| 블록 | 칠하는 값 | 색 |
|---|---|---|
| 수급 | 고른 부문의 블록 체감 충족률 | 눈금 다섯 칸 색 |
| 속도 | 공사 중 필지·착공 시기 | 착공 순서 진하기 |
| 재정 | 사업 월지출이 있는 블록 | 금액 진하기 |
| 인구 | 블록 야간/주간 밀도(토글) | 밀도 진하기 |
| 사업 | 공정률 | 건물 위 막대 |
| 유치 | 계약 건물·만료 임박 | 만료까지 남은 달 |
| 집적 | 집적 구역 경계·주력산업 후보 구역 | 경계선 |
색칠은 11.6 방식. 상세 창을 따로 띄우지 않는다.

## 11.4 놓기와 확정 (B11·B12·B41·B42)
- **양방향**: 덱에서 카드를 집으면 놓을 수 있는 블록·필지가 밝아진다. 맵에서 빈 블록·필지를 누르면 거기 놓을 수 있는 카드가 덱 띠에서 밝아진다.
- 놓으면 값 패널이 `preview()` 결과를 그대로 보인다: 규모·형태·동수·비율 고르기 · 비용(예약) · 기간 · 일자리 · 기여 · 공급과잉 전→후 · 주력산업 집중 전→후 · **예산선 막대**(넘으면 빨강, 확정 안 됨).
- 식의 한 줄을 누르면 그 자리에서 배수표가 펼쳐진다(`scoreParts`). 별도 화면 없음.
- 놓은 것들은 「이번 계획」에 쌓인다. 빼고 바꾸기 자유. [확정]을 누르면 `commit`. 확정한 것은 되돌릴 수 없다(철거로만).

## 11.5 진행 (B15)
- [진행 ▸] 을 누르면 `1개월 / 3개월 / 완공까지 / 다음 사건까지`.
- 멈추면 한 줄로: 「2개월 지남 · 근린공원 완공 · 🏭 반도체 제조 07 철수 통보」.
- 지나가는 달은 애니메이션(공사가 올라감). 배속 버튼은 애니메이션 속도만 바꾼다(B15).

## 11.6 맵에 그리기 (B39·B62)
- **색칠**: `building-mesh.js` 의 `paintBuilding` 에 「바깥 색 함수」를 끼울 수 있게 한다(`paint.fn = (o) => color | null`). 게임은 `fn = o => 블록색[o.b.blk]` 을 넣고 `repaintAll()`. 진행해서 달이 바뀔 때 한 번만 다시 칠한다. 블록 바닥은 블록 다각형을 반투명 판으로 따로 그린다.
- 건물 → 블록 번호(`blk`): 조각을 불러올 때 건물 중심점이 든 블록을 격자 색인으로 찾아 붙인다(브라우저에서, 조각마다 한 번).
- **새 건물**: 필지 다각형을 1.5m 안으로 줄인 모양을 높이 = 층수 × 3.3m 로 밀어 올린다. `addBuildings([{id:"g…", kind, polys:[[ring]], h, base, low, seq}])` 를 그대로 쓴다(용도별 텍스처는 `KIND`: 주거 apt/house, 상권 shop, 산업 factory, 교육 school, 그 외 office).
- **단지 랜드마크**: 블록 다각형을 안쪽으로 줄인 뒤 긴 축으로 1~3 조각으로 나눠 각 조각을 덩어리 하나로 세운다. 카드마다 덩어리 수·높이 틀(`cards.json` 의 `mass:[{share,h,kind}]`). 작은 건물을 알고리즘으로 깔지 않는다(B39).
- **공사 중**: 높이를 공정률만큼(낮은 반투명). **철거·철수**: `building-mesh.js` 에 `hideBuilding(id)` 를 더한다(그 건물 꼭짓점 범위의 높이를 바닥으로 접음). 조각이 다시 불려 오면 `tiles.js` 의 「불러옴」 알림에서 숨김 목록을 다시 적용한다. 빈 건물(철수)은 회색.
- 새 건물은 조각과 무관하게 게임 그룹에 따로 둔다(조각이 내려가도 남음).

## 11.7 덱 빌딩 뷰 (B43)
sim-plan 4-2 ⑦ 그림 그대로. 표시: 단지 n종 · 건물 n종 · 더하기형 n종 · 곱하기형 n종(+일회형) · 정주 n종 · 경제 n종(주 부문 기준) · 평균 기간 · 평균 비용 · 노리는 배수(덱의 태그로 6.8·6.10 조건 중 노릴 수 있는 것) · **못 가는 길**(어떤 부문 기여 카드가 0종이면 「기술 0종 — 연구 클러스터는 못 간다」). 거르기: 전체·🟦단지·🟨건물 · 부문 · 희귀도 · 내 덱만.

## 11.8 결산 화면 (B57·B58·B59)
- 보고서와 **같은 화면에 범위 스위치**(이번 달 · 올해 · 전체). 화면을 셋 만들지 않는다.
- 연말: 연차 배수가 하나씩 켜짐 → 연점수 식 → 보상 고르기(업그레이드할 카드 · 새 카드) → 내년 여건 → [재정비] [다음 해].
- 최종: 연간 점수 줄 → 임기 배수가 하나씩 켜짐 → 최종 점수 → 등급 → 「최고 기록 경신」 → 해금 → [연임] [새 판] [같은 판 번호로 다시].
- 도파민 세 층(B59): ✓가 켜질 때 짧은 번쩍임(매달) · 연차 배수 켜짐과 보상 낙하(연말) · 등급·기록(끝)에만 큰 연출. 연출 길이는 화면 쪽 상수이고 게임 시간과 무관.

## 11.9 휴대폰 (B62)
보고서는 아래 시트로 접는다(지금 지도 뷰어의 `#side` 방식). 덱 띠는 가로 스크롤. 값 패널은 시트 위로.

---

# 12 저장과 기록 (B09·B17·B52)

- IndexedDB `cic-sim`:
  - `run` 저장소 — 지금 판 하나: `{ v, seed, mode, taskId, actions:[…], state }`. 확정·진행할 때마다 자동 저장. 슬롯 없음.
  - `profile` 저장소 — `{ unlocked:[카드], best:{ "seed:mode": 점수 }, records:[{ date, seed, mode, score, grade, line }], stalledSites:[{blockId, cardId, month}] }`.
- 이어하기: 열면 `run` 이 있으면 그 판으로. `state` 가 없거나 버전이 다르면 `actions` 를 `newGame` 부터 다시 재생한다. 재생에 실패하면 「새 판을 시작합니다」.
- 같은 판 번호로 다시: `newGame` 에 같은 seed. 기록은 따로 쌓인다.
- 재생 검증(나중 겨루기용, B17): `replay(seed, actions)` 가 같은 최종 점수를 내야 한다. 시험으로 묶는다.
- 서버에 보내지 않는다. 로그인 없음.

---

# 13 과제 판 (B03·B04·B05)

## 13.1 형식 (`tasks.json`)
```json
{ "id":"t1", "title":"첫 임기 — 혁신도시 기반 다지기",
  "length":12, "sectorsOn":["housing","shop","traffic"],
  "features":{"main":false,"agg":false,"recruit":false,"replan":false,"landmark":false,"fgrade":false},
  "deck":"fixed",
  "goals":{
    "bronze":[{"t":"fill","s":"housing","op":">=","v":0.9,"at":"end"}, {"t":"fill","s":"traffic","op":">=","v":0.8,"at":"end"}],
    "silver":[{"t":"pop","op":">=","v":1.05,"at":"end"}],
    "gold":[{"t":"score","op":">=","v":"balance"}] },
  "fail":[{"t":"belowFloor","count":2,"months":3}],
  "unlock":{"gold":["eduZone"]} }
```
- `"v":"balance"` = 실행기가 정한다: `normal` 봇의 🥇 달성률이 10~30% 가 되는 점수(10.7). 실행기가 `tasks.json` 에 숫자로 적는다.
- 조건 종류: `fill`(판정 충족률) · `pop`(기준 인구 대비) · `score` · `belowFloor`(켜진 부문 중 하한선 아래가 count 개 이상인 달이 months 연속) · `noStall` · `declared`(주력산업).
- 🥉 못 채우면 「과제 실패」(F등급과 다른 말, B03). 🥈 = 🥉 + 조건, 🥇 = 🥈 + 점수.
- 길이는 12의 배수(B04). 시작 상태는 표준 `start.json` + 과제의 `startPatch`(있으면).

## 13.2 첫 과제 판 = 축소판 (B05)
- 12개월 · 주거·상권·교통 · 끄는 것 = 주력산업·집적·유치 협상·재정비·단지 카드·F등급.
- **실패**: 주거·상권·교통 중 둘 이상이 하한선 아래인 달이 3개월 연속(부록 A11).
- 계획: 켜진 세 부문에 100점, 부문당 1~49점(부록 A10). 덱: 켜진 부문의 해금된 건물 카드 전부 — 고르기 없음(부록 A12).
- 🥇 = 희귀 카드 1종 해금.

## 13.3 표준 과제 (`standard`)
밸런스 측정용(10.1). 48개월 · 아홉 부문 · 전 기능 · F등급 켬 · 목표 = 등급 C 이상. 화면에도 「정규 과제」로 둔다.

---

# 14 만드는 순서 (B05 「끄는 목록 = 1차 구현 범위 바깥」)

각 단계는 완료 기준을 통과해야 다음으로 간다. 시험은 `node --test tests/game`. 단계마다 커밋.

## 1차 — 축소판이 끝까지 돈다
| 단계 | 만들 것 | 완료 기준 |
|---|---|---|
| **1-1** | `rng` · `coef`(검사 포함) · `gen_fixture` · `validate` · 상태 틀 · `newGame`·`setPlan`·`setDeck` | 같은 seed → 같은 해시. coef 키 누락·범위 밖이면 에러. lever:false 값을 바꾼 coef 로 실행기를 돌리면 거부 |
| **1-2** | 충족률(6.2) · 인구(6.3) · 공실(6.4) · 돈(6.5) · `tickMonth`·`advance` | `idle` 12개월·48개월 불변식 위반 0 |
| **1-3** | 건물 카드(7.1) · 비용·반복·업그레이드(6.6) · 점수(6.7) · 차질 · 철거(7.6) · 제도·행사(7.4·7.5) · 차입 | `preview` == `commit` 결과(무작위 1,000건). 예약 절반·반복 체감·Lv 시험 |
| **1-4** | 연차 배수(6.8) · 공약이행률(6.9) · 연말 결산(6.13) · 축소판 과제(13.2) · 이번 달 소식·공고(8.2·8.3) | 축소판 한 판이 끝나고 등급·🥉🥈🥇·과제 실패가 나옴 |
| **1-5** | `balance.mjs`(10.7 축소판 기준) + 봇 `normal`·`greedy`·`idle`·`random` | 축소판 기준 4개 통과 또는 구조 문제 보고 |
| **1-6** | `build_blocks.py --from-tiles` · /sim 화면(11.1~11.5, 11.6 색칠·새 건물·숨기기, 11.9) · 저장(12) | `./serve.sh` 에서 축소판 한 판을 손으로 끝까지. `scripts/qa/sim_test.py`(확정·진행·결산·이어하기) 통과. 캡처 |
| | → **사용자 테스트 승인** | PR 미리 보기 주소 |

## 2차 — 전체 판
| 단계 | 만들 것 | 완료 기준 |
|---|---|---|
| **2-1** | 단지 카드(7.2) · 블록 `kind` · 랜드마크 그리기 | 단지 시험 · 캡처 |
| **2-2** | 집적(6.10) · 주력산업(6.11) · 임기 배수 · 균형 · F등급·패배(6.12) | `focus(s)` 9개가 관문을 향해 감(선포 여부와 무관하게 지속 카운트가 움직임) |
| **2-3** | 여건(8.1) · 돌발·대응(8.4) · 유치 협상(7.3) · 재정비(7.7) · 연임·중단 현장 상속(6.14) | 철수 시험: 철수 직후 나머지 부문 판정이 올라가지 않음(B56). 결정론 시험 |
| **2-4** | 봇 31종 · 기준 8개 측정 · 자동 조정(10.3~10.6) | **기준 8개 통과** 또는 구조 문제 보고서 → 사용자 |
| **2-5** | 화면 나머지: 여건·계획·덱 빌딩 뷰·결산·덱 보강·협상·돌발 대응·재정비·연임 | qa 통과 · 이전/지금 캡처 · 사용자 테스트 승인 |
| **2-6** | 실제 블록(15장) 받으면 `start.json` 교체 → 실행기 다시 | 기준 8개 통과 |

**밸런스 실행기가 돌기 전에는 그 단계의 화면을 만들지 않는다.** 규칙이 바뀔 때마다 화면이 바뀌는 것을 막는다(축소판은 1-5 다음에 1-6).

---

# 15 사용자 Mac 에서 할 일 (B24·B63)

클라우드에는 지적도·국가기본도 원본이 없다(CLAUDE.md). 아래 둘은 Mac 에서 한 번씩.
1. `python scripts/game/count.py` — 만들기 전에 셀 것 네 가지를 `docs/sim-count.md` 로:
   - 블록의 면적대별·지목별 개수, `kind` 별 개수(단지 가능 블록 수)
   - `use_nm` 값별 건물 수와 미상 비율, 3단 폴백 뒤 미상 비율
   - 시작 인구 합계(야간·주간)
   - 아홉 부문 각각의 판정 1.5 도달 비용(카드 비용·gainPerCost 로 계산)
2. `python scripts/game/build_blocks.py && python scripts/game/build_start.py && ./scripts/publish_site_data.sh` — `web/data/game/blocks.json`·`start.json` 을 `site-data` 가지로.

그 전까지 클라우드는 합성 자료(3.6)와 `--from-tiles` 임시 블록으로 진행한다.

---

# 16 하지 않는 것

- 건물 한 동마다 인구·충족률 계산(블록·도시 단위만)
- 실제 상호·실제 업종 구성 표시, 현실 분석·예측
- 실시간 날씨·실시간 자료를 계산에 쓰기
- 자연재해
- 서버 저장·로그인·랭킹(재생 검증 함수만 준비)
- 단지 안 작은 건물 자동 배치
- AI 에이전트로 밸런스 검토(10장 실행기로만)

---

# 부록 — 이 문서가 새로 정한 것

sim-plan.md 에 없거나 값만 있던 것을 여기서 정했다. **설계 기준을 바꾸지 않는 범위**에서 정했고, 하나라도 기준과 부딪히면 그 줄이 틀린 것이다.

| | 정한 것 | 왜 |
|---|---|---|
| A1 | 판정 충족률을 엔진의 공급 단위로 쓰고, 카드 기여 = 기준 비용 × `gainPerCost` × w | 자료마다 단위(호·㎡·면적)가 달라도 카드 하나가 몇 칸 채우는지가 같아진다. 경로 격차를 부문별 한 칸으로 맞출 수 있다 |
| A2 | 미상 용도 추정표(`useGuess`): 1~2층 소면적 → 근린생활(상권), 3층 이상 + 세대 표시 → 주거, 대형 단층 → 산업 | 3단 폴백 뒤 남는 미상 처리 |
| A3 | 기존 건물 몫 = 시작 fill × (그 건물 ㎡ ÷ 부문 시작 ㎡) | 철거·철수 때 뺄 양 |
| A4 | 유지비는 이 판에서 지은 것만 | 기존 도시 유지비는 수입 계수에 들어 있다고 본다 |
| A5 | 점수는 확정 때 계산해 고정, 완공 때 적립 | 미리보기 = 결과 (숨긴 수치 0) |
| A6 | 연차 배수 세 가지의 조건(6.8), 임기 배수 「무철거」 1.2 · 「계획 안 바꿈」 1.3 | sim-plan 에 이름과 예시 값만 있었다 |
| A7 | 입지 궁합표: 교육·녹지 1.4 · 상권·상권 0.6(sim-plan 예) + 주거·녹지 1.2 · 주거·산업 0.8 · 기술·교육 1.2 · 문화관광·상권 1.2 · 의료복지·주거 1.1 | 예시 두 줄만 있었다 |
| A8 | 선포 때 주는 전용 전설 카드 = 부문별 지정 카드(6.11) | 「전용 전설 카드가 열린다」 |
| A9 | 공약이행률 = 100 × (1 − ½ Σ \|실제 비중 − 배분 비중\|), 구간표 90·80·70·60 | 식이 없었다. sim-plan 예(91% → ×2.8)와 맞춤 |
| A10 | 축소판 배분 상한 49 (= 켜진 부문 수에 맞춘 상한 `max(30, ⌈100÷n⌉ + 15)`) | 세 부문에 상한 30 이면 합 100 이 안 된다 |
| A11 | 축소판 실패 = 둘 이상 하한선 아래가 3개월 연속 | 「12개월 안에」의 판정 시점이 없었다. F등급 유예와 같은 틀 |
| A12 | 축소판 덱 = 켜진 부문 건물 카드 전부(고르기 없음) | 켜는 목록에 덱 구성이 없다 |
| A13 | 단지 규모 = 블록 사용 비율(중형 60% · 대형 100% · 특대 100% × 밀도 1.3) | 한 블록에서 규모를 고르는 sim-plan 화면과 맞추려고 |
| A14 | 재정비 돌발 직후 무상 = 용역비만 면제, 심의 기간은 그대로 | 「무상」의 범위 |
| A15 | 기업 철수 대상 고르는 순서(8.4) | 판정에 난수를 쓰지 않으려고 |
| A16 | 등급 문턱 = 실행기 분포의 백분위 | 절대 점수는 계수가 바뀌면 의미가 바뀐다 |
| A17 | 카드 70종의 이름·급·비용·기간·연면적·희귀도(3.4), 처음 해금 세트 | 목록이 없었다 |
| A18 | 철거는 덱 밖 기본 행동 | sim-plan 매달 「카드 내기 · 철거 · 협상 · 사건 대응」 |
| A19 | 시대·외부·소식·돌발의 효과 크기(8장) | 이름만 있었다 |
| A20 | 협상 성사 가능성 식(7.3) | 「38%」 예시만 있었다 |
