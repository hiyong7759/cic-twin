# 엔진 공통 규칙 (DGE)

`/sim` 의 ENG 규칙과 같은 방식을 쓰되, 코드는 나누어 둔다(DG-04).

### DGE-01 같은 입력이면 같은 결과 〔제안〕
- 상태 바꾸기는 순수 함수: `next = step(state, action, coef)`.
- 무작위는 `rng(seed, stream, keys)` 하나만 쓴다. stream 이름: `spawn`(균열·필드 몹 위치), `mob`(무리 구성), `drop`(장비·지식 드랍), `survey`(건물→지식 고르기).
- 전투는 `cbt.tick_ms` 틱마다 `tick(battle, input)`. 입력은 틱마다 이동 방향 하나. 판 번호 + 입력 목록이면 판 전체가 다시 재생된다.

### DGE-02 상태는 JSON 하나 〔제안〕
```
{
  seed, day,                         // day = 균열 재배치 번호(SPN-03)
  agent: { pos, hp },
  zones: { [구역]: { tier, purify, bossOpen, bossDone } },
  rifts: [ { id, zone, pos, type, floors, cleared } ],
  fieldMobs: [ { id, zone, pos, tier, cleared } ],
  skills: { [id]: { level, xp, embodied } },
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

### DGE-04 판 밖 행동 목록 〔제안〕
| 행동 | 규칙 |
|---|---|
| `move(pos)` | FLD-02 |
| `survey(building)` | FLD-03 |
| `enter(target)` | 균열 층 또는 필드 몹 → 판 시작(CHL-01) |
| `equip(slots)` | INS-01 |
| `wear(item)` | GER-01 |
| `repair(item)` | GER-05 |
| `upgrade(item)` / `merge(a, b)` | CRF-01 / CRF-02 |
| `newDay()` | SPN-03 |

### DGE-05 판 안 함수 〔제안〕
| 함수 | 하는 일 |
|---|---|
| `startBattle(state, target)` | 무리·보스 만들기(CBT-02, CHL-06) |
| `tick(battle, dir)` | 이동·자동 발동·피해·죽음 판정(CBT-01, 03) |
| `endBattle(state, battle)` | 보상·숙련·통찰·내구성(CHL-03, 04, SKL-03, INS-02, GER-05) |

### DGE-06 헤드리스 실행기 〔제안〕
화면 없이 판을 돌리는 실행기를 둔다. 정해진 이동 방식(가만히, 원 그리기, 몹에서 멀어지기)으로 등급별 판 길이·죽는 비율을 재서 계수를 조절한다.

### DGE-07 모드 규약 〔제안〕
`mount(el, shared)` / `unmount()`. `shared` 로 받는 것은 지도 자료(읽기만)와 공유 재화 한 칸뿐.

### DGE-08 지도 자료 〔제안〕
판 안에서 지도를 읽지 않는다. 필요한 건물값(번호·위치·높이·면적·용도·블록)은 빌드 때 `web/data` 에서 한 파일로 뽑아 쓴다(지도 자료와 같은 방식, CLAUDE.md).
