# 엔진 공통 규칙 (DGE)

`/sim` 의 ENG 규칙과 같은 방식을 쓰되, 코드는 나누어 둔다(DG-04).

### DGE-01 같은 입력이면 같은 결과 〔제안〕
- 상태 바꾸기는 순수 함수: `next = step(state, action, coef)`.
- 무작위는 `rng(seed, stream, keys)` 하나만 쓴다. stream 이름: `spawn`(균열·필드 몹 위치·균열 등급), `mob`(무리 구성), `drop`(장비·지식 드랍), `survey`(건물마다 지식 수와 어느 지식인지).
- 필드와 균열 모두 `cbt.tick_ms` 틱마다 `tick(world, stick)`. 입력은 틱마다 스틱 값 하나(방향·세기). seed + 입력 목록이면 전부 다시 재생된다.

### DGE-02 상태는 JSON 하나 〔제안〕
```
{
  seed,
  agent: { pos, hp, best },          // best = 정리한 균열 중 가장 높은 등급(SPN-03 혼자 안)
  zones: { [구역]: { tier, purify, bossOpen, bossDone } },
  rifts: [ { id, zone, n, pos, type, tier, rooms, cleared } ],   // n = 그 구역 몇 번째 균열(SPN-02)
  fieldMobs: [ { id, zone, home, pos, tier, hp, chasing } ],
  acts: { [행동 수치]: 값 },          // SKL-02
  skills: { [id]: { level, xp, embodied, branch } },
  equipped: [ skillId, ... ],        // ins.slots 까지
  knowledge: [ id, ... ],
  surveyed: [ 건물번호, ... ],
  insights: [ "skillA+skillB", ... ],
  gear: { weapon, armor, trinket, bag: [ ... ] },   // { base, family, grade, up, dur }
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
| `enter(rift)` / `leave()` | 균열 들어가기·나가기(CHL-01) |
| `branch(skill, pick)` | 스킬 트리 갈림(SKL-07) |
| `equip(slots)` | INS-01 |
| `wear(item)` | GER-01 |
| `repair(item)` | GER-05 |
| `upgrade(item)` / `merge(a, b)` | CRF-01 / CRF-02 |
| `spawnTime(t)` | 새 균열이 생기는 때를 정하면 쓴다(SPN-02, 검토 중) |

### DGE-05 싸움 함수 〔제안〕
| 함수 | 하는 일 |
|---|---|
| `startRoom(state, rift, room)` | 방의 무리·보스 만들기(CBT-02, CHL-06) |
| `tick(world, stick)` | 이동·어그로·자동 발동·피해·죽음 판정, 행동 수치 쌓기(CBT-01, 03, FLD-04, SKL-02) |
| `clearGroup(state, group)` | 보상·숙련·통찰·내구성·새 스킬 확인(CHL-03, 04, SKL-02, 03, INS-02, GER-05) |

### DGE-06 헤드리스 실행기 〔제안〕
화면 없이 판을 돌리는 실행기를 둔다. 정해진 이동 방식(가만히, 원 그리기, 몹에서 멀어지기)으로 등급별 판 길이·죽는 비율을 재서 계수를 조절한다.

### DGE-07 모드 규약 〔제안〕
`mount(el, shared)` / `unmount()`. `shared` 로 받는 것은 지도 자료(읽기만)와 공유 재화 한 칸뿐.

### DGE-08 지도 자료 〔제안〕
판 안에서 지도를 읽지 않는다. 필요한 건물값(번호·위치·높이·면적·용도·블록)은 빌드 때 `web/data` 에서 한 파일로 뽑아 쓴다(지도 자료와 같은 방식, CLAUDE.md).
