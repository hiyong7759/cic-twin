# 던전 게임 그림 시안 — NEON-V 도시 구역 + 러너 (2026-12-13)

사용자 요청: "디지털 이세계, 네온의 이세계 컨셉으로 도시 모양이랑 러너 캐릭터를 모델링 도구로 만들어 봐. 최대한 내가 보여줬던 미디어 아트랑 컨셉이 비슷해야 돼."
이어서: 네온은 면이 아니라 가는 선으로, **네온사인은 건물에만**(러너·차량·바닥·기타 요소에는 쓰지 않음).
기준 그림은 사용자가 준 NEON-V 미디어 아트(저장소에 넣지 않음). 비는 내리지 않는다(세계관 결정).

## 파일
| 파일 | 하는 일 |
|---|---|
| `zone_plan.py` | 지적도 '도(도로)' 필지에서 큰 길 줄기·덩어리만 뽑아 구역 계획 저장(CTY-01). 건물·상호는 가져오지 않음 |
| `build_city.py` | 도시 구역을 Blender(bpy)로 절차 생성 → `city_zone.glb` + 렌더 |
| `city_kit.py` | 도시 부품: 길 표시·연석·고가·건물 입체(층 턱·발코니·버팀벽·꼭대기)·가게 앞면·간판·노점·사람·자동차 하나를 만드는 법. 어디에 놓을지는 `build_city.py` |
| `nv_street.py` | 거리 질감을 코드로 그림: 아스팔트·인도·콘크리트·벽 네 양식(방 불빛)·가게 앞면·상호 간판·세로 네온 간판·LED 광고. 상호·상표는 모두 지어낸 이름 |
| `nv_props.py` | 되풀이해 놓는 물건의 원형: 자동차 5종×색, 오토바이, 쓰레기, 자판기, 비상계단, 옥상 설비 등. 색은 색판 그림(`kit`) 한 장 |
| `build_crowd.py` → `assets/crowd.json` | 행인 원형 10명. `preview/runner.glb`(공개 CC0 몸)를 걷는 자세로 굳혀 옷을 입힘. `--hi` = 렌더용 고해상도(`out/crowd_hi.npz`, 저장소에 안 올림. 없으면 렌더도 저해상도 행인을 쓴다) |
| `nv_film.py` | 렌더 찍는 법: 진짜 안개(부피 산란)·가로등 아래 빛·앞등·색 보정 |
| `preview/city_look.js` | 실시간 화면(미리 보기·`/dungeon`)의 밤빛: 구운 바닥 빛·빛줄기·젖은 길 반사·색 보정. `web/dungeon/city_look.js` 는 이 파일의 바로가기 |
| `preview/light.jpg`·`lights.json` | `build_city.py` 가 굽는 바닥 빛 그림(위에서 본 800 m, 2048 px)과 가로등 자리 |
| `pack_glb.py` | glb 줄이기(법선 제거·16비트 좌표)와 원형 복제(EXT_mesh_gpu_instancing, 133 m 칸마다 묶음). `build_city.py` 가 마지막에 부른다. 줄이기 전 파일은 `out/city_zone_full.glb` |
| `runner_body.py` (보류) | MPFB 2 로 여자 기본 몸을 만들어 매끈한 면으로 줄이고 눈코입 없는 머리로 바꾸고 game_engine 리그를 붙임 |
| `build_runner.py` (보류) | 그 몸에서 옷·기계 파츠를 떠서(shrinkwrap 식 오프셋) 조각으로 나눔 → `runner.glb`(동작 idle/walk/run) + 렌더 |
| `build_runner_sheet.py` | **지금 게임에 쓰는 러너.** 사용자 캐릭터 시트의 앞·옆·뒤 그림에서 잰 픽셀 치수로 몸·머리카락·옷·기계 팔다리를 처음부터 깎아 `runner.glb`(53뼈, 동작 12개)를 만든다. 추가 설치 없이 Blender 만 있으면 된다 |
| `runner_kit.py` · `runner_motion.py` | 위 스크립트가 쓰는 도구(단면 쌓기·판 붙이기·만화식 색표·외곽선) / 동작 12개 |
| `build_runner_stock.py` (보류) | 전에 쓰던 임시 러너. 공개(CC0) 모델 Quaternius 'Universal Base Characters' 여자 몸 + 머리 모양 하나를 받아 얼굴 조각을 빼고 피부를 시트 색으로 다시 칠해 `runner.glb`(65뼈, idle/walk/run) 를 만든다. 원본은 `out/ubc/` 에 풀어 두고 저장소에는 안 올린다(받는 곳은 파일 머리말). |
| `../../web/dungeon/runner_anim.js` | 러너 동작 재생기(게임·미리 보기 공용). 걷기·달리기를 아랫몸/윗몸으로 쪼개 따로 돌려, 걷는 중에도 쏘기·맞기 같은 윗몸 동작을 겹쳐 한 번 재생한다 |
| `compose_runner_compare.py` | 사용자 캐릭터 시트와 내 렌더를 나란히 붙인 비교 그림(out/ 에만, 시트는 저장소에 안 올림) |
| `nv_textures.py` · `nv_common.py` | 창·간판·바닥 질감을 코드로 그림 / 공통 도구 |
| `build_cast.py` · `cast_kit.py` | **적 6종과 동네 사람 3명.** Blender 없이 numpy 로 `preview/cast/*.glb` 를 만든다(아래 「적과 동네 사람」) |
| `../../web/dungeon/holo.js` | 홀로그램 재질(비늘·결·주사선·지직거림·흩어짐). 게임과 미리 보기 공용 |
| `preview/cast.html` | 적·동네 사람 미리 보기 |
| `preview/` | three.js 미리 보기(`index.html`) + glb + `views.json` |
| `renders/` | Blender 렌더(JPEG) |
| `run_city.sh` | 실행 순서 |

## 만들기
```
python3 -m venv .venv_art && .venv_art/bin/pip install bpy numpy pillow shapely scikit-image   
./scripts/get_raw_data.sh                       # data/raw/parcels.geojson
.venv_art/bin/python scripts/dungeon_art/zone_plan.py
.venv_art/bin/python scripts/dungeon_art/build_city.py --views hero,street,aerial
blender -b --python scripts/dungeon_art/build_runner_sheet.py -- --flat        # out/runner.glb + 앞·옆·뒤 그림(약 15초). 확인 뒤 preview/runner.glb 로 복사
```
클라우드 서버는 EGL 이 없어 EEVEE 는 못 쓰고 Cycles(CPU)로 그린다. 안개까지 계산하는 1600×900 한 장에 CPU 4개로 약 5분.
Mac 에서는 Python 3.13 + bpy 5.3.1 로 돌아가고(2026-12-16 확인), `--gpu` 를 붙이면 Cycles 를 Metal(GPU)로 그린다 —
첫 장은 GPU 준비에 약 1분 반, 그다음 1600×900·64샘플 한 장 약 10~15초. 낮 렌더는 `--day` 를 붙인다.
```
.venv_art/bin/python scripts/dungeon_art/build_city.py --views hero,street,aerial --samples 64 --w 1600 --h 900 --gpu
.venv_art/bin/python scripts/dungeon_art/build_city.py --day --views hero,street,aerial --samples 64 --w 1600 --h 900 --gpu --no-glb
```
`--views hover` = 하늘을 나는 자동차를 가까이서 보는 확인용 시점.

## 도시 구역에서 정해 둔 것
- 공기: 렌더는 `nv_film.py` 의 공기 상자(부피 산란), 실시간 화면은 안개 + 가로등 원뿔 빛줄기. 밤은 청록 그림자에 따뜻한 밝은 곳, 낮은 따뜻한 먼지빛(이전 보라 한 색에서 바꿈 2026-12-22).
- 바닥: 그림 한 장이 아니라 도로 면(`ground`)·인도 면(`walk`)·연석·차선을 따로 만든다. 차선·횡단보도·정지선은 도로 면의 가운데 줄을 뽑아 폭에 맞춰 자동으로 놓는다. 큰길(폭 36 m)은 중앙분리대가 있고 그 위에 고가 기둥이 선다.
- 고가 두 줄: 큰길 위 15 m, 북북동 길 위 27 m. 고가가 지나가는 자리의 건물은 깎거나 비운다.
- 메가빌딩: 가장 큰 덩어리 안에 가운데가 빈 네모 고리 모양으로 한 동(204 m).
- 네온은 몇 동에만. 나머지 밤빛은 방·가게·간판·LED·가로등이 낸다. 가로등은 긴 막대 등.
- 재질 이름 `fac_*`·`conc`·`skel` 로 땅에 닿는 세로 면은 게임에서 벽이 된다. 거리 물건은 다른 이름을 쓴다.
- 도시를 바꾸면 `out/` 의 `city_zone.glb`·`views.json`·`light.jpg`·`lights.json` 을 `preview/` 로 복사하고 `python3 scripts/dungeon/build_city_data.py` 로 게임 땅 격자를 다시 만든다.
- 옥상 바닥: 코드로 그린 판 이음매·얼룩·녹물 질감(`nv_textures.roof_tile`)을 모든 지붕에 깐다. 바닥에는 네온 없음.
- 히어로 옥상: 실외기(팬)·배관·물탱크·계단실·안테나, 난간 턱에 가는 네온선 한 줄. 러너는 두지 않고 자리만 남긴다 — glb 의 빈 노드 `spot_runner`, `views.json` 의 `runner_spot`.
- 하늘을 나는 자동차: 지붕 없는(위가 열린) 차체, 바퀴 자리에 부양 장치 넷. 빛은 앞등·꼬리등·부양 장치 아래 추진 빛만.
- 먼 배경: 구역 밖 1900 m 까지 건물 + 1900~3600 m 낮은 건물. 안개에 묻혀 지평선까지 도시가 이어진다.

## 도시 두 벌 (사용자 2026-12-22 "일단 둘다 가지고 있자 … 둘다 필요에 따라 쓸수 있을거 같아")
| | 기본: 새로 지은 도시 | 실제 건물 자리 |
|---|---|---|
| 건물 | 필지를 나눠 새로 배치 | 실제 건물의 자리·모양 그대로, 높이만 약 2.6~4배, 겉모습은 네온 |
| 만들기 | `build_city.py` | `run_city_real.sh`(`zone_real.py` → `build_city.py --real`) |
| 파일 | `preview/`(저장소에 있음, 게임이 씀) | `preview/real/`(git 제외 — 실제 건물 외곽선이 들어 있어 만드는 방법만 올림) |
| 보기 | `preview/index.html` | `preview/index.html#real` 또는 조작판의 「실제 건물 자리」 |
길·고가·차·간판·밤빛 부품은 같이 쓴다. 실제 자리 쪽은 중심탑·메가빌딩을 빈 땅에만 세우고 남은 공터를 화물 상자 집·노점으로 채운다. 상호·주소는 가져오지 않는다(CTY-02).

## 러너 부품 이름 (GER-01 칸)
`slot_<칸>_<변형>` — glb 노드 이름이자 extras(`nv_slot`, `nv_variant`).
| 칸 | 변형 |
|---|---|
| base | body (몸 + 눈코입 없는 얼굴 + 허벅지) — 항상 보임 |
| hair | bob (끝이 마젠타인 단발) |
| jacket | open (앞이 열린 크롭 재킷 + 부푼 소매) |
| top | crop (목 높은 민소매 크롭탑) |
| bottom | shorts (반바지 + 벨트 + 오른쪽 허벅지 끈) |
| boots | platform (굽 두꺼운 부츠, 시안 밑창) |
| arm_l / arm_r | cyber (시트 기본 = 양팔 사이버. stock·blade 는 지금 모델에 없음) |
| sleeve_l | puff (왼쪽 윗팔에 따로 걸린 부푼 소매. 오른쪽 소매는 jacket 에 붙어 있다) |
| skin_legs | frame (왼쪽 아랫다리 사이버 — 시트 앞모습의 오른쪽 다리) |
| chip | neonv (귀 장치) |
속성 칩 구멍(GER-13) = 사이버 팔의 `chip_gem` 재질(색만 바꾸면 됨). 눈 렌즈·가슴 갑옷은 요청으로 뺐다. 남자 버전은 아직 없다.

## 한계
- 보류한 `build_runner.py` 를 돌리려면 MPFB 2 확장(2.0.18)이 Blender 에 있어야 한다.
- 러너: 시트 그림 세 장이 서로 조금씩 달라(귀 장치 자리, 왼다리 벌어진 정도) 앞모습을 기준으로 맞췄다. 소매·재킷의 잔주름은 시트보다 단순하다. 칼날 팔·맨 팔다리 변형은 아직 없다.
- 지형은 평평하게 두었다(구역 크기에서 현실 고저차가 작음, 확인 안 함).

## 러너 동작 (runner.glb 의 동작 이름 ↔ 게임 사건)

러너는 서 있기·걷기·달리기 말고 싸움 동작 9개를 갖는다. 게임 화면은 `web/dungeon/runner_anim.js` 의 `RunnerAnim` 으로 `locomote('run')`(매 프레임) 과 `fire('shot')`(사건이 났을 때) 만 부르면 된다. 윗몸 동작은 발을 건드리지 않아 걸으면서 쏠 수 있다.

| 동작 | 종류 | 길이 | 규칙부 사건(`note`) |
|---|---|---|---|
| `shot` | 윗몸 | 0.54초 | `skill` 중 id = 기본 공격 |
| `wave` | 윗몸 | 0.79초 | `skill` 중 id = 파동 |
| `trap` | 윗몸 | 0.79초 | `skill` 중 id = 잔상 |
| `guard` | 윗몸 | 0.79초 | `skill` 중 id = 반격막 |
| `hurt` | 윗몸 | 0.42초 | `hurt` |
| `drink` | 윗몸 | 1.29초 | `flask`(물약 마시기) |
| `sweep` | 온몸 | 0.71초 | `skill` 중 id = 휩쓸기(제자리 한 바퀴) |
| `roll` | 온몸 | 0.62초 | `roll`(구르는 시간 `cbt.roll_s` 에 맞춰 `speed` 로 늘이고 줄임) |
| `down` | 온몸 | 1.04초 | `dead`(균열에서 쓰러졌을 때만. 마지막 자세 유지, 다시 시작할 때 `reset()`) |

게임 연결은 `web/dungeon/view.js` 의 `ANIM_OF_SKILL`·`ANIM_OF_SHAPE`(2026-12-17). 직업 스킬(SKL-14)은 모양으로 짝을 짓는다: 관통 → wave, 장판 → trap, 밀침 → guard, 둘레 → sweep, 한 명 → shot.

- 동작을 고치려면 `build_runner_stock.py` 의 `a_<이름>` 함수를 고치고 `blender -b --python build_runner_stock.py -- --views ""` 로 다시 내보낸다. 한 동작씩 보려면 `NV_ACT=shot NV_FRAME=1,3,5 blender -b --python build_runner_stock.py -- --quick --no-glb --views side,front`.
- 미리 보기(`preview/index.html`)는 `../../../web/dungeon/runner_anim.js` 를 불러오므로 **저장소 맨 위 폴더에서** 서버를 띄워 `/scripts/dungeon_art/preview/index.html` 로 연다(`python3 -m http.server`).
- 한계: 임시 모델이라 손에 든 물건·총구 빛은 없다. 쏘기는 오른팔 뻗기, 물약은 손을 입으로 가져가는 정도.

## 적과 동네 사람 (2026-12-22)
글리치 = **간판에서 뜯겨 나온 홀로그램.** NEON-V 작품에 되풀이되는 용·연꽃과 거리의 등·비행차·네온 글자가 부서진 간판 틀과 전선을 매단 채 떠돈다. **적은 실제 동물을 닮게 만들지 않는다**(CBT-02. 쓰러뜨리는 적이 동물로 보이면 동물 애호가가 불편해할 수 있다 — 사용자 2026-12-22). 눈·입·이빨·지느러미를 붙이지 않는다. 작품 그림은 저장소에 넣지 않고 모양만 참고했다. 간판 글자는 획을 조합한 가짜 글자다(실제 상호 없음).

만들기: `.venv/bin/python scripts/dungeon_art/build_cast.py [이름 …]`

| 파일 | 이름 | 쓰는 곳 | 키(m) |
|---|---|---|---|
| `mob_glyph` | 네온 글자 떼 | 무리 | 0.8 |
| `mob_lantern` | 떠도는 연등 | 추격 | 1.5 |
| `mob_lotus` | 전광 연꽃 | 원거리 | 1.1 |
| `mob_rush` | 잔상 폭주차 | 돌진 | 1.1 |
| `mob_giant` | 투영 거인 | 엘리트 | 3.1 |
| `mob_dragon` | 간판 용 | 보스 | 6.5(뿔 끝), 머리 4.8 |
| `npc_miro` `npc_harang` `npc_vito` | 정비공 미로·쉼터지기 하랑·소식꾼 비토 | 공방·쉼터·소식 | 1.8 안팎 |

### 피아식별 색 (사용자 2026-12-22 「피아식별 해결 방법」)
| 누구 | 몸 | 윤곽선 | 색이 안 보여도 구분되는 것 |
|---|---|---|---|
| 러너 | 시트 그대로 검은 옷(밝은 옷·하늘 윤곽은 해 보고 되돌림) | 없음 | 발밑 고리, 화면 한가운데 |
| 동네 사람 | 주황·호박색 빛, 갈색 옷 | 주황 | 사람 모양, 머리 위 이름·역할 |
| 적 | 어두운 붉은 조각 | 빨강(지직거림) | 각진 조각 모양 |

- 노랑은 위험 예고에만 쓴다. 러너·적·동네 사람 모델에는 노랑을 넣지 않는다.
- 적의 성질 색(`h.tint`)은 몸이 아니라 한가운데 심에만 칠한다. 어두운 색을 주면(약화) 몸 빛과 윤곽도 함께 어두워진다.
- 윤곽선은 `web/dungeon/rim.js`. 적과 동네 사람은 `holoize` 가 스스로 두르므로 게임 쪽에서 따로 부를 것은 없다.

게임에 붙일 때:
- 크기는 이미 게임 미터 단위다. `MOB_H` 로 키를 맞추지 말고 배율 1 로 쓴다. 앞은 +Z 라 지금 로봇의 회전 식을 그대로 쓴다.
- 동작 이름은 지금 쓰는 여섯 그대로(`Idle Walking Running Punch Jump Death`). `Jump` = 공격 예고, `Death` = 약화(끝 자세 유지). 동네 사람은 `Idle`·`Talk`.
- 복제(`SkeletonUtils.clone`)한 뒤 몹마다 `const h = holoize(root)` 를 한 번 부른다. 성질 색 `h.tint(색, 끝색)`, 상태 빛 `h.glow(색)`, 맞음 `h.flash(0~1)`, 봉인 `h.fade(0~1)`, 비침 `h.opacity(0~1)`. 프레임마다 `holoTime.value += dt` 는 전체에서 한 번만.
- 지금 view.js 의 `o.all` 재질 칠하기(emissive 를 0 으로 되돌리는 줄)는 간판·눈 빛을 꺼 버리므로 새 모델에는 쓰지 않는다.
- 60마리(글자 30·연등 14·연꽃 8·폭주차 6·거인·용)를 함께 움직여 한 장면 7~9ms(윤곽선을 두른 뒤 7.7ms, Apple M4, 1500×760). 휴대폰은 재지 않았다.
