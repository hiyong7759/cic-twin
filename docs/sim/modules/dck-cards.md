# DCK 카드 목록 (70종)

> DCK 모듈의 자료. 규칙은 `dck.md` 에 있다. 이 파일은 `web/game/data/cards.json` 의 사람용 정본이다.

## 형식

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
| `w` | 부문별 기여 비율. 합 1.0. 음수 가능(산업단지 녹지환경 −0.05) — 음수는 합에서 뺀다 |
| `cost` · `months` | 기준 비용·기간(배분·반복·Lv 전). 단지는 없음 — 블록 면적으로 계산 |
| `m2` | 연면적. 일자리·수입·유지비·건물 높이에 쓴다. 단지는 `m2PerHa` |
| `tags` | 집적이 세는 태그(AGG-03) |
| `scalePop` | 적정 인구. 지금 인구가 이보다 작으면 도시단계 감점(SCR-02) |
| `lv` | Lv1·2·3 이름 |
| `effect` | 제도·행사만. PRJ-04·05 |
| `needs` | 행사의 장소 조건 태그(PRJ-05). 없으면 맵 선택 없음 |
| `mass` | 단지 랜드마크 덩어리 틀 `[{share, h, kind}]` 1~3개(SCN-07) |
| `forms` | 형태 선택지. 근린상가의 「음식」형은 `food` 태그를 더한다(AGG-03) |

형(型): `build`·`landmark`·`recruit` = 더하기형(기본점수를 더함), `policy` = 곱하기형(점수·속도에 배율), `event` = 일회형(DCK-02). 덱 빌딩 뷰가 이걸로 센다.

## 목록

비용·기간은 DCK-03 규격(소 50~200·1~3개월 / 중 300~900·6~12 / 대 1,200~2,500·18~24 / 단지 1ha당 300·3개월) 안에서 잡은 출발값. 산업단지의 「녹지환경 −.05」는 기여 합에서 빼는 음수 몫이다(SEC-02).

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

- 업그레이드 이름은 DCK-07. 처음 해금 세트는 DCK-08.
- 「○○도시」 이름은 `cards.json` 옆 `titles` 에 부문별 둘씩 둔다(MAI-05).
