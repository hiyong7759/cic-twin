# 규칙부(엔진) 공통 규칙 (DGE)

게임 규칙을 계산하는 부분(규칙부)이다. 화면을 그리는 엔진이 아니다. 화면은 지금 지도가 쓰는 three.js 를 쓴다(DGE-09). `/sim` 의 ENG 규칙과 같은 방식을 쓰되, 코드는 나누어 둔다(DG-04).

### DGE-01 같은 입력이면 같은 결과 〔제안〕
- 상태 바꾸기는 순수 함수: `next = step(state, action, coef)`.
- 무작위는 `rng(seed, stream, keys)` 하나만 쓴다. stream 이름: `spawn`(균열 위치·등급), `road`(길가 자원), `mob`(무리 구성·보스 패턴 조합), `drop`(장비 드랍), `survey`(조사 등급과 어느 조각인지). 운 보정 횟수(FLD-03, GER-05)는 상태에 둔다.
- 필드와 균열 모두 `cbt.tick_ms` 틱마다 `tick(world, stick)`. 입력은 틱마다 스틱 값 하나(방향·세기). seed + 입력 목록이면 전부 다시 재생된다.

### DGE-02 상태는 JSON 하나 〔제안〕
```
{
  seed,
  runner: { pos, hp },
  openTier,                          // 열린 가장 높은 등급(CTY-06)
  zones: { [구역]: { tier, purify, bossOpen, bossDone } },
  rifts: [ { id, zone, pos, type, tier, found, cleared } ],   // found: 찾은 입구(FLD-05)
  run: { rift, phase, atBoss, dead, groups: [ { id, home, chasing, cleared, mobs } ] } | null,   // 판 진행(RFT-05, 08)
  ground: [ { id, kind, attr, v, pos, where, road } ],   // 바닥 보상(RFT-09)·길가 자원(FLD-04)
  acts: { [행동 수치]: 값 },          // SKL-02
  skills: { [id]: { level, xp, xpBy: { [속성]: 경험 }, embodied, branch } },   // xpBy: SKL-03 속성별
  equipped: [ skillId, ... ],        // skl.slots + 러너 격이 주는 칸 까지
  jobs: { [직업]: 등급 }, jobVar: { [직업]: 넓게|세게|빠르게 }, jobUlt: { [스킬]: 쓴 횟수 }, rank: 0,   // 직업·러너 격(SKL-14)
  knowledge: [ id, ... ],
  pieces: { [속성]: 수 },            // KNW-03
  research: { [몹 종류]: 정리 수 },   // KNW-06
  traitSeen: [ 몹 종류, ... ],        // KNW-07 성질
  surveyed: [ 건물번호, ... ],
  pity: { survey, drop },            // FLD-03, GER-05
  insights: [ "skillA+skillB:속성", ... ],   // 짝·속성마다 한 번(SKL-10)
  gear: { arm, skin, nerve, bag: [ ... ] },   // 개조 부품 { base, family, grade, up, opts, chips: [] }(GER-01, 06, 13)
  chips: [ { attr, grade, up } ],             // 가진 속성 칩(GER-13)
  materials: { [속성]: 수 },
  credit, craft: { level, xp },
  settings: { assist },
  log: [ action, ... ]
}
```

### DGE-03 저장 〔제안〕
브라우저 안(IndexedDB)에만. 서버로 보내지 않는다. 행동 기록(`log`)과 seed 만 있으면 상태를 다시 만들 수 있다.

### DGE-10 저장 칸과 저장 파일 〔결정: 큰 게임 수준의 편의(사용자 2026-12-23 "일반 게임 수준으로 편의기능 계속 개선해") / 제안: 아래 방법〕
- 저장 칸은 셋이다. 새로 시작하면 빈 칸을 쓰고 하던 것은 그대로 남는다. 칸이 모두 차면 어느 칸을 쓸지 고른다. 지우기와 덮어쓰기는 한 번 묻는다.
- 지우거나 덮어쓰기 전의 진행은 칸마다 하나씩 남는다. 그 칸에서 되살리고, 지금 진행이 있으면 서로 자리를 바꾼다. 다시 지우거나 덮어쓰면 앞의 것이 밀려나므로 묻는 글에 무엇이 사라지는지 적는다.
- 칸 하나를 파일로 내보내고 다시 불러올 수 있다. 서버를 거치지 않는다. 파일에는 이름·연락처가 없다.
- 불러온 파일은 남이 만든 것일 수 있다. 크기·표시·값의 종류를 보고, 화면에 코드로 끼어들 수 있는 글자가 하나라도 있으면 받지 않는다. 새 판과 같은 모양인지 보고 몇 틱을 돌려 본 뒤에만 저장한다.
- 같은 칸을 두 창에서 열면 나중에 이어 한 창이 이어받는다. 앞의 창은 마지막으로 저장하고 멈춘 뒤 까닭을 알린다. 이어받는 창은 그 저장을 다시 읽고 시작한다.
- 이어하기를 누를 때마다 그때의 진행을 한 벌 더 둔다. 저장이 깨져 있으면 그것으로 잇고 알린다. 그것도 안 되면 「읽을 수 없음」으로 남기고 새로 시작이 덮어쓰지 않는다.
- 싸우다 끊은 판을 이어 하면 화면이 다 켜진 뒤에도 멈춰 있다가, 아무 단추나 누르면 흐른다. 첫 화면과 저장 칸에는 하던 판(등급과 남은 시간, 또는 상자 앞)을 적는다.
- 창을 가리거나 닫을 때 바로 저장한다. 닫히는 순간의 것은 그 자리에서 끝나는 방법으로 한 벌 더 적고, 다음에 열 때 더 나중 것이면 그것으로 잇는다(느린 컴퓨터에서 새로 고쳐도 마지막 순간까지 남는다). 저장하지 못하면 알린다.
- 컴퓨터 공간이 모자랄 때 진행을 지우지 말라고 브라우저에 부탁한다. 들어줄지는 브라우저가 정한다. 물음 창이 뜨는 브라우저에서는 부탁하지 않는다.

### DGE-04 행동 목록 〔제안〕
| 행동 | 규칙 |
|---|---|
| `stick(dir, power)` | 틱마다 이동(FLD-02). 균열 무리 어그로·도망·전투도 이 안에서(RFT-05) |
| `open(box)` | 건물 안 상자 열기(FLD-03, FLD-06) |
| `enter(rift, tier)` / `leave()` / `retryBoss()` | 균열 들어가기·나가기(RFT-05), 보스 앞에서 다시(RFT-08) |
| `travel(rift)` | 찾은 입구로 바로 이동(FLD-05) |
| `pickArm(part)` | 시작 팔 부품 고르기(SKL-14) |
| `branch(skill, pick)` | 스킬 트리 갈림·다시 고르기(SKL-07) |
| `variant(job, pick)` | 직업 스킬 변형 고르기(SKL-14 Ⅲ등급) |
| `equip(slots)` | SKL-09 |
| `fit(part)` | 개조 부품 끼우기(GER-01) |
| `plug(chip, part)` | 속성 칩 꽂기·빼기(GER-13) |
| `upgrade(item)` / `merge(a, b)` | GER-08 / GER-09 |
| `reroll(item, line, pick)` | 옵션 바꾸기(GER-06) |
| `assist(on)` | 보조 모드(CBT-06) |
| `spawnTime(t)` | 새 균열이 생기는 때를 정하면 쓴다(RFT-02, 검토 중) |

### DGE-05 싸움 함수 〔제안〕
| 함수 | 하는 일 |
|---|---|
| `startRun(state, rift)` | 입구 둘레 도시를 잘라 변형하고 무리·엘리트를 길을 따라 놓기(RFT-05, CBT-02, 05) |
| `tick(world, stick)` | 이동·어그로·자동 발동·피해·속성 상호작용·죽음 판정, 행동 수치 쌓기(CBT-01, 04, 08, RFT-05, SKL-02) |
| `clearGroup(state, group)` | 보상·숙련·연구·통찰·새 스킬 확인(RFT-09, SKL-02, 03, KNW-06, SKL-10) |

### DGE-06 헤드리스 실행기 〔제안〕
화면 없이 판을 돌리는 실행기를 둔다. 정해진 이동 방식(가만히, 원 그리기, 몹에서 멀어지기)으로 등급별 판 길이·죽는 비율을 재서 계수를 조절한다.

### DGE-07 모드 규약 〔제안〕
`mount(el, shared)` / `unmount()`. `shared` 로 받는 것은 지도 자료(읽기만)와 공유 재화 한 칸뿐.

### DGE-08 도시 자료 〔제안〕
판 안에서 지도를 읽지 않는다. 미래 도시(CTY-01)는 빌드 때 지도 자료에서 지형·큰 도로 줄기만 받아, 건물을 새로 지은 한 파일로 쓴다(지도 자료와 같은 방식, CLAUDE.md).

### DGE-09 화면은 three.js, 규칙부는 직접 〔제안〕
- 규칙부(같은 입력 → 같은 결과, 고정 틱, seed 난수)는 어떤 엔진을 써도 보통 직접 짠다. 그래서 직접 만든다.
- 화면은 지금 지도가 쓰는 three.js 를 그대로 쓴다. 몹·탄은 종류별로 한 번에 그린다(인스턴싱).
- 규칙부 안에서는 `Math.random`·`Math.sin/cos`·`Date.now` 를 쓰지 않는다(브라우저마다 결과가 조금 다를 수 있음).
근거: R13(Factorio·LoL 리플레이 — 입력 녹화, 엔진 물리는 결정론적이지 않다는 경고, Godot·Unity 웹 용량·iOS 메모리 문제, 뱀파이어 서바이버즈 Phaser → Unity 이전).
