# 모듈 연계 — 정본

모듈 사이에 오가는 값은 **이 표에만** 적는다. 각 모듈 파일의 「받는 것」「주는 것」, 입구의 관계도, `sian.html` 은 이 표에서 생성된다.

- **값** — 오가는 것의 이름. 같은 이름은 같은 것이다.
- **주는** · **받는** — 모듈 코드.
- **언제** — 판 시작 · 매달 · 확정 · 완공 · 연말 · 끝 · 그때그때.
- **규칙** — 주는 쪽에서 그 값을 만드는 규칙. 반드시 주는 모듈의 규칙이어야 한다.

줄을 더하거나 고치면 `python3 scripts/docs/build_sim_docs.py` 로 다시 만든다.

| 값 | 주는 | 받는 | 언제 | 규칙 |
|---|---|---|---|---|
| 블록 목록(종류·필지·접도) | BLK | PRJ | 판 시작 | BLK-02 |
| 블록 다각형 | BLK | SCN | 판 시작 | BLK-01 |
| 이웃 블록 | BLK | AGG | 판 시작 | BLK-03 |
| 이웃 블록 | BLK | SCR | 판 시작 | BLK-03 |
| 기존 건물 목록 | BLK | PRJ | 판 시작 | BLK-05 |
| 부문 시작 연면적 | BLK | SEC | 판 시작 | BLK-05 |
| 시작 충족률 | BLK | SEC | 판 시작 | BLK-07 |
| 기준 인구 | BLK | POP | 판 시작 | BLK-06 |
| 판 번호 | RUN | EVT | 판 시작 | RUN-08 |
| 켜진 부문 | RUN | PLN | 판 시작 | RUN-04 |
| 판 종류·과제 조건 | RUN | FAL | 판 시작 | RUN-03 |
| 해금 목록 | RUN | DCK | 판 시작 | RUN-13 |
| 행동: 계획·재정비 | RUN | PLN | 그때그때 | RUN-06 |
| 행동: 덱 고르기·보상 고르기 | RUN | DCK | 그때그때 | RUN-06 |
| 행동: 카드 내기·철거 | RUN | PRJ | 확정 | RUN-06 |
| 행동: 협상 제안 | RUN | REC | 확정 | RUN-06 |
| 행동: 차입·상환 | RUN | FIN | 그때그때 | RUN-06 |
| 행동: 돌발 대응 | RUN | EVT | 그때그때 | RUN-06 |
| 연말·끝 신호 | RUN | SCR | 연말 · 끝 | RUN-09 |
| 배분 배율 | PLN | DCK | 계획 확정 · 재정비 | PLN-03 |
| 점수 배율 | PLN | SCR | 계획 확정 · 재정비 | PLN-04 |
| 주력 부문 | PLN | FAL | 계획 확정 · 재정비 | PLN-05 |
| 심의 중 | PLN | PRJ | 재정비 | PLN-07 |
| 용역비 | PLN | FIN | 재정비 | PLN-07 |
| 공약이행률 | PLN | SCR | 끝 | PLN-06 |
| 재정비 횟수 | PLN | SCR | 끝 | PLN-07 |
| 배분 대비 투자 | PLN | RPT | 매달 | PLN-06 |
| 카드 값(비용·기간·기여·기본값) | DCK | PRJ | 확정 | DCK-04 |
| 카드 값(비용·기간·기여·기본값) | DCK | REC | 확정 | DCK-04 |
| 덱의 유치 카드 | DCK | EVT | 판 시작 | DCK-01 |
| 덱 구성·Lv | DCK | RPT | 매달 | DCK-07 |
| 덱 구성·Lv | DCK | SCN | 그때그때 | DCK-07 |
| 미리보기 | PRJ | SCN | 그때그때 | PRJ-06 |
| 충족률 증감 | PRJ | SEC | 완공 · 철거 · 철수 | PRJ-07 |
| 부문 연면적 증감 | PRJ | SEC | 완공 · 철거 · 철수 | PRJ-07 |
| 완공 공급량 | PRJ | POP | 완공 | PRJ-07 |
| 완공 횟수 | PRJ | DCK | 완공 | PRJ-07 |
| 진행 중 사업(남은 총액·월 사업비) | PRJ | FIN | 확정 · 매달 | PRJ-06 |
| 지은 건물 원가·빈 건물 | PRJ | FIN | 매달 | PRJ-10 |
| 완공 점수 | PRJ | SCR | 완공 | PRJ-07 |
| 철거 횟수 | PRJ | SCR | 끝 | PRJ-09 |
| 확정 사업 비중 | PRJ | PLN | 확정 | PRJ-06 |
| 완공 건물(태그·블록) | PRJ | AGG | 완공 | PRJ-07 |
| 빈 건물 | PRJ | POP | 철수 | PRJ-10 |
| 공사 현황 | PRJ | RPT | 매달 | PRJ-07 |
| 지은 건물·공사 중·숨긴 건물 | PRJ | SCN | 매달 | PRJ-07 |
| 멈춤 사유(완공·차질) | PRJ | RUN | 매달 | PRJ-07 |
| 잃은 일자리 | PRJ | EVT | 철수 | PRJ-10 |
| 협상 결과·입주 | REC | PRJ | 그때그때 | REC-05 |
| 철수 | REC | PRJ | 계약 만료 | REC-06 |
| 감면 월액 | REC | FIN | 매달 | REC-04 |
| 유치 비중(감면 총액) | REC | PLN | 확정 | REC-04 |
| 협상 현황 | REC | RPT | 매달 | REC-01 |
| 협상 화면 값 | REC | SCN | 그때그때 | REC-03 |
| 멈춤 사유(협상 결과·계약 만료) | REC | RUN | 매달 | REC-06 |
| 쓸 수 있는 돈 | FIN | PRJ | 그때그때 | FIN-04 |
| 차질(중단·해지) | FIN | PRJ | 매달 | FIN-06 |
| 채무비율 | FIN | FAL | 매달 | FIN-07 |
| 경상 수지 | FIN | MAI | 매달 | FIN-08 |
| 중단 현장 | FIN | SCR | 매달 | FIN-06 |
| 중단 현장 | FIN | RUN | 해지 | FIN-06 |
| 최근 12개월 수입 | FIN | PLN | 재정비 | FIN-01 |
| 재정 현황 | FIN | RPT | 매달 | FIN-01 |
| 차입 한도 | FIN | SCN | 그때그때 | FIN-03 |
| 판정 충족률 | SEC | FAL | 매달 | SEC-03 |
| 판정 충족률 | SEC | MAI | 매달 | SEC-03 |
| 판정 충족률 | SEC | SCR | 매달 · 연말 · 끝 | SEC-03 |
| 판정 충족률 | SEC | EVT | 매달 | SEC-03 |
| 판정 충족률 | SEC | REC | 그때그때 | SEC-03 |
| 체감 충족률 | SEC | POP | 매달 | SEC-04 |
| 충족률 보정 | SEC | SCR | 확정 · 완공 | SEC-05 |
| 부문 연면적 | SEC | POP | 매달 | SEC-02 |
| 부문 연면적 | SEC | FIN | 매달 | SEC-02 |
| 충족률 현황 | SEC | RPT | 매달 | SEC-03 |
| 현재 인구 | POP | SEC | 매달 | POP-04 |
| 현재 인구 | POP | FIN | 매달 | POP-04 |
| 현재 인구 | POP | SCR | 확정 | POP-04 |
| 현재 인구 | POP | FAL | 매달 | POP-04 |
| 차 있는 비율 | POP | FIN | 매달 | POP-07 |
| 정주여건 | POP | REC | 계약 만료 | POP-03 |
| 일자리 여유 | POP | REC | 그때그때 | POP-02 |
| 공급과잉 | POP | SCR | 매달 | POP-08 |
| 인구·공실 현황 | POP | RPT | 매달 | POP-07 |
| 블록 인구 | POP | RPT | 매달 | POP-06 |
| 집적 보상(금고·수입 배율) | AGG | FIN | 선언 | AGG-04 |
| 카드 비용 배율 | AGG | DCK | 선언 | AGG-04 |
| 한 단계 당김 | AGG | DCK | 선언 | AGG-05 |
| 지속 효과(유입·이탈·정주여건·주간·방문) | AGG | POP | 매달 | AGG-03 |
| 지속 효과(녹지환경 판정) | AGG | SEC | 매달 | AGG-03 |
| 지속 효과(점수) | AGG | SCR | 확정 | AGG-03 |
| 지속 효과(유치 성사) | AGG | REC | 그때그때 | AGG-03 |
| 집적 선언 | AGG | SCR | 선언 | AGG-01 |
| 집적 현황 | AGG | RPT | 매달 | AGG-01 |
| 멈춤 사유(집적 선언) | AGG | RUN | 선언 | AGG-01 |
| 선포(외부 수요·보정 고정) | MAI | SEC | 선포 | MAI-03 |
| 선포(유입·변화 상한) | MAI | POP | 선포 | MAI-03 |
| 선포(점수 가산·임기 배수) | MAI | SCR | 선포 | MAI-03 |
| 연쇄 임계 | MAI | AGG | 선포 | MAI-03 |
| 전용 전설 카드 | MAI | DCK | 선포 | MAI-03 |
| 관문 현황 | MAI | RPT | 매달 | MAI-01 |
| 멈춤 사유(선포) | MAI | RUN | 선포 | MAI-03 |
| 국비·경기·금리 | EVT | FIN | 매달 | EVT-04 |
| 비용 보정(여건·소식) | EVT | DCK | 매달 | EVT-04 |
| 인구 보정(여건·소식) | EVT | POP | 매달 | EVT-03 |
| 점수 보정(여건·돌발) | EVT | SCR | 확정 | EVT-03 |
| 유치 후보·굴림·성사 보정 | EVT | REC | 판 시작 | EVT-03 |
| 철수 대상 | EVT | PRJ | 돌발 | EVT-06 |
| 돌발 직후 창 | EVT | PLN | 돌발 | EVT-06 |
| 공고 국비 | EVT | FIN | 공고 마감 | EVT-05 |
| 멈춤 사유(돌발·공고 마감) | EVT | RUN | 매달 | EVT-01 |
| 소식·여건 | EVT | RPT | 매달 | EVT-03 |
| 보상 금고 | SCR | FIN | 연말 | SCR-08 |
| 보상 업그레이드·새 카드 | SCR | DCK | 연말 | SCR-08 |
| 예상 배수 | SCR | RPT | 매달 | SCR-07 |
| 결산 결과(연점수·최종·등급) | SCR | RUN | 연말 · 끝 | SCR-09 |
| 결산 결과(연점수·최종·등급) | SCR | SCN | 연말 · 끝 | SCR-09 |
| 종료 사유 | FAL | RUN | 매달 | FAL-04 |
| 종료 사유 | FAL | SCR | 매달 | FAL-04 |
| 실패 카운트 | FAL | RPT | 매달 | FAL-01 |
| 보고서 | RPT | SCN | 매달 | RPT-02 |
| 맵 레이어 | RPT | SCN | 매달 | RPT-07 |
| 행동 | SCN | RUN | 그때그때 | SCN-04 |
| 진행 요청 | SCN | RUN | 그때그때 | SCN-05 |
| 블록 다각형 | BLK | MGM | 판 시작 | BLK-01 |
| 이웃 블록 | BLK | MGM | 판 시작 | BLK-03 |
| 지은 건물·공사 중·숨긴 건물 | PRJ | MGM | 매달 | PRJ-07 |
| 분기·연말 신호 | RUN | MGM | 분기 · 연말 | RUN-09 |
| 열린 기능·미니게임 | RUN | MGM | 판 시작 | RUN-15 |
| 열린 기능·도감 | RUN | SCN | 판 시작 · 그때그때 | RUN-16 |
| 미니게임 굴림·기회 | EVT | MGM | 판 시작 | EVT-01 |
| 미니게임 점수 | MGM | SCR | 분기 · 연말 · 그때그때 | MGM-03 |
| 핀볼 판·기회 물건 | MGM | SCN | 분기 · 연말 · 그때그때 | MGM-05 |
| 멈춤 사유(기회 나타남) | MGM | RUN | 매달 | MGM-06 |
| 미니게임 선택(자리·다시 굴림·퍼즐 결과) | SCN | MGM | 그때그때 | SCN-04 |
