# 모듈 사이 값 (정본)

| 값 | 주는 곳 | 받는 곳 | 언제 | 규칙 |
|---|---|---|---|---|
| 건물 용도·높이·면적·블록 | 지도 자료 | SPN, FLD, PRG | 빌드 때 | DGE-08 |
| 구역 등급 | PRG | SPN, FLD, CBT, CHL | 시작 때 고정 | PRG-01 |
| 균열 위치·유형·층 수 | SPN | FLD, CHL | 하루 바뀔 때 | SPN-03, 05, 06 |
| 필드 몹 위치 | SPN 방식 | FLD | 하루 바뀔 때 | FLD-04 |
| 조사로 얻은 지식 | FLD | KNW | 조사할 때 | FLD-03 |
| 지식 보유 여부(태그별) | KNW | SKL(힌트·체득), CBT(보정), FLD(약점 보기), CRF | 늘 | KNW-03, 05, SKL-05, 06 |
| 원리 열림 | KNW | INS | 지식 얻을 때 | KNW-04 |
| 장착 스킬 | INS | CBT | 판 시작 | INS-01 |
| 숙련 배율 | SKL | CBT | 판 시작 | SKL-04 |
| 시너지 | INS | CBT | 판 시작 | INS-03, 04 |
| 장비 강도·계열 | GER | CBT | 판 시작 | GER-02, 03 |
| 도전 결과(해결/죽음, 발동 수) | CBT | CHL | 판 끝 | CHL-03, 04 |
| 숙련 경험 | CHL | SKL | 판 끝 | SKL-03 |
| 통찰 | CHL | INS | 판 끝 | INS-02 |
| 재화·재료·장비·지식·씨앗 | CHL | ECO, CRF, GER, KNW, SKL | 판 끝 | CHL-04 |
| 내구성 감소 | CHL | GER | 죽을 때 | GER-05 |
| 정화도 | CHL | PRG | 판 끝 | PRG-03 |
| 보스 균열 열림 | PRG | SPN | 정화도 바뀔 때 | PRG-04 |
| 재화 소비 | GER, CRF | ECO | 수리·강화 | GER-05, CRF-01 |
