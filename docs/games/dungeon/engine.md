# 엔진 공통 규칙 (DGE)

`/sim` 의 ENG 규칙과 같은 방식을 쓰되, 코드는 나누어 둔다(DG-04).

### DGE-01 같은 입력이면 같은 결과 〔제안〕
- 상태 바꾸기는 순수 함수: `next = step(state, action, coef)`.
- 무작위는 `rng(seed, stream, keys)` 하나만 쓴다. stream 이름: `spawn`(균열·필드 몹 위치·균열 등급), `mob`(무리 구성·보스 패턴 조합), `drop`(장비 드랍), `survey`(조사 등급과 어느 조각인지). 운 보정 횟수(FLD-03, GER-05)는 상태에 둔다.
- 필드와 균열 모두 `cbt.tick_ms` 틱마다 `tick(world, stick)`. 입력은 틱마다 스틱 값 하나(방향·세기). seed + 입력 목록이면 전부 다시 재생된다.

### DGE-02 상태는 JSON 하나 〔제안〕
```
{
  seed,
  agent: { pos, hp },
  openTier,                          // 열린 가장 높은 등급(PRG-06)
  zones: { [구역]: { tier, purify, bossOpen, bossDone } },
  rifts: [ { id, zone, pos, type, tier, shape, cleared } ],
  run: { rift, wave, atBoss } | null,   // 판 진행(CHL-01, 보스 앞 다시 CHL-03)
  fieldMobs: [ { id, zone, home, pos, tier, hp, chasing } ],
  acts: { [행동 수치]: 값 },          // SKL-02
  skills: { [id]: { level, xp, embodied, branch } },
  equipped: [ skillId, ... ],        // ins.slots 까지
  knowledge: [ id, ... ],
  pieces: { [태그]: 수 },            // KNW-03
  research: { [몹 종류]: 정리 수 },   // KNW-06
  weakSeen: [ 몹 종류, ... ],         // KNW-07
  surveyed: [ 건물번호, ... ],
  pity: { survey, drop },            // FLD-03, GER-05
  insights: [ "skillA+skillB", ... ],
  gear: { weapon, armor, trinket, bag: [ ... ] },   // { base, family, grade, up }
  materials: { [태그]: 수 },
  credit, craft: { level, xp },
  settings: { assist },
  log: [ action, ... ]
}
```

### DGE-03 저장 〔제안〕
브라우저 안(IndexedDB)에만. 서버로 보내지 않는다. 행동 기록(`log`)과 seed 만 있으면 상태를 다시 만들 수 있다.

### DGE-04 행동 목록 〔제안〕
| 행동 | 규칙 |
|---|---|
| `stick(dir, power)` | 틱마다 이동(FLD-02). 필드 몹 어그로·도망·전투도 이 안에서(FLD-04) |
| `survey(building)` | 머문 시간이 차면 끝(FLD-03) |
| `enter(rift, tier)` / `leave()` / `retryBoss()` | 균열 들어가기·나가기(CHL-01), 보스 앞에서 다시(CHL-03) |
| `branch(skill, pick)` | 스킬 트리 갈림(SKL-07) |
| `equip(slots)` | INS-01 |
| `wear(item)` | GER-01 |
| `upgrade(item)` / `merge(a, b)` | CRF-01 / CRF-02 |
| `spawnTime(t)` | 새 균열이 생기는 때를 정하면 쓴다(SPN-02, 검토 중) |

### DGE-05 싸움 함수 〔제안〕
| 함수 | 하는 일 |
|---|---|
| `startRun(state, rift)` | 공간 하나에 졸개 무리·엘리트·보스(패턴 조합) 만들기(CHL-01, CBT-02, 04) |
| `tick(world, stick)` | 이동·어그로·자동 발동·피해·죽음 판정, 행동 수치 쌓기(CBT-01, 03, FLD-04, SKL-02) |
| `clearGroup(state, group)` | 보상·숙련·연구·통찰·새 스킬 확인(CHL-04, SKL-02, 03, KNW-06, INS-02) |

### DGE-06 헤드리스 실행기 〔제안〕
화면 없이 판을 돌리는 실행기를 둔다. 정해진 이동 방식(가만히, 원 그리기, 몹에서 멀어지기)으로 등급별 판 길이·죽는 비율을 재서 계수를 조절한다.

### DGE-07 모드 규약 〔제안〕
`mount(el, shared)` / `unmount()`. `shared` 로 받는 것은 지도 자료(읽기만)와 공유 재화 한 칸뿐.

### DGE-08 도시 자료 〔제안〕
판 안에서 지도를 읽지 않는다. 미래 도시(WLD-01, 06)는 빌드 때 지도 자료에서 지형·도로 골격·건물 용도만 받아 새로 만든 한 파일로 쓴다(지도 자료와 같은 방식, CLAUDE.md). 무엇을 받아 쓸지는 WLD-06 이 정해지면 정한다.
