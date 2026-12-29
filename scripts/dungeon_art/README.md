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
| `match_signs.py` | 가게 앞면과 그 위 간판의 업종을 맞춘다. 도시 glb 의 간판이 가리키는 그림 칸만 바꾼다. 도시를 새로 만든 뒤에 돌린다(`run_city.sh` 가 부른다) |
| `build_crowd.py` → `assets/crowd.json` | 행인 원형 10명. `preview/runner.glb`(공개 CC0 몸)를 걷는 자세로 굳혀 옷을 입힘. `--hi` = 렌더용 고해상도(`out/crowd_hi.npz`, 저장소에 안 올림. 없으면 렌더도 저해상도 행인을 쓴다) |
| `build_near.py` → `preview/crowd_near.bin`·`cars_near.bin`·`props_near.bin` | 가까이 왔을 때만 바꿔 그릴 정교한 모형. 행인 `nv_folk.py`(옷을 한 겹씩), 차 `nv_cars.py`, 노점·오토바이·자판기·벤치·소화전·봉투 더미 등 열여섯 가지 `nv_props_near.py`. `NV_THEME=neon` 으로 돌리고, 하나만 만들려면 `--folk`·`--cars`·`--props`. 끝에 `pack_near.mjs` 가 잃는 것 없이 절반으로 다시 싸고, 중간·먼 거리용 간추린 판을 함께 담는다(npm 의 meshoptimizer 필요) |
| `build_rooms.py` → `preview/rooms.webp`·`rooms_z.webp` | 네온시티 가게 유리 안쪽 9종의 색과 깊이·물건 두께. 방 크기·보는 자리를 바꾸면 `city_look.js` 의 `ROOM` 값도 같이 바꾼다. `--only 0,3` 으로 몇 개만, `--pack` 으로 밝기만, `--depth` 로 깊이·두께만, `--big` 으로 PC 용 두 배 그림(`rooms_2x`·`rooms_z_2x`), `--back` 으로 가운데 물건을 치운 뒷그림(`rooms_b.webp`, 위 절반 색·아래 절반 깊이. 없으면 멀리서 물건이 두 겹으로 보인다. 밝기를 앞그림에 맞추므로 앞그림을 먼저 구워 둔다) |
| `build_walls.py` → `preview/walls.jpg` | 네온시티 벽·셔터를 가까이서 볼 때 겹치는 잔무늬(높낮이·물때·긁힘) |
| `nv_film.py` | 렌더 찍는 법: 진짜 안개(부피 산란)·가로등 아래 빛·앞등·색 보정 |
| `city_theme.py` | 도시 색 고르기(기본·네온시티). 아래 「도시 색 두 벌」 |
| `preview/city_look.js` | 실시간 화면(미리 보기·`/dungeon`)의 밤빛: 구운 바닥 빛·빛줄기·젖은 길 반사·색 보정. `web/dungeon/city_look.js` 는 이 파일의 바로가기 |
| `preview/light.jpg`·`lights.json` | `build_city.py` 가 굽는 바닥 빛 그림(위에서 본 800 m, 2048 px)과 가로등 자리. 네온시티는 `preview/neon/light.webp` |
| `pack_glb.py` | glb 줄이기(법선 제거·16비트 좌표)와 원형 복제(EXT_mesh_gpu_instancing, 133 m 칸마다 묶음). `build_city.py` 가 마지막에 부른다. 줄이기 전 파일은 `out/city_zone_full.glb` |
| `runner_body.py` (보류) | MPFB 2 로 여자 기본 몸을 만들어 매끈한 면으로 줄이고 눈코입 없는 머리로 바꾸고 game_engine 리그를 붙임 |
| `build_runner.py` (보류) | 그 몸에서 옷·기계 파츠를 떠서(shrinkwrap 식 오프셋) 조각으로 나눔 → `runner.glb`(동작 idle/walk/run) + 렌더 |
| `build_runner_sheet.py` | **지금 게임에 쓰는 러너.** 사용자 캐릭터 시트의 앞·옆·뒤 그림에서 잰 픽셀 치수로 몸·머리카락·옷·기계 팔다리를 처음부터 깎아 `runner.glb`(53뼈, 동작 12개)를 만든다. 추가 설치 없이 Blender 만 있으면 된다 |
| `build_runner_male.py` | **남자 러너.** 같은 시트의 남자 그림에서 같은 방식으로 깎아 `runner_m.glb` 를 만든다. 뼈 이름·동작 이름이 여자와 같아 같은 재생기로 움직인다 |
| `runner_kit.py` | 두 러너가 같이 쓰는 도구(단면 쌓기·판 붙이기·한 겹 살로 녹이기·만화식 색표·외곽선·시트 크기로 찍기) |
| `build_runner_motion.py` · `runner_mocap.py` · `motion_src.py` · `unpack_meshopt.mjs` | 사람을 기록한 동작을 러너 뼈대에 옮겨 `runner_clips.npz`(러너 15개)·`runner_m_clips.npz`(남자)와 `cast_idle.npz`(동네 사람 셋의 서 있기)를 만든다 |
| `build_runner_stock.py` (보류) | 전에 쓰던 임시 러너. 공개(CC0) 모델 Quaternius 'Universal Base Characters' 여자 몸 + 머리 모양 하나를 받아 얼굴 조각을 빼고 피부를 시트 색으로 다시 칠해 `runner.glb`(65뼈, idle/walk/run) 를 만든다. 원본은 `out/ubc/` 에 풀어 두고 저장소에는 안 올린다(받는 곳은 파일 머리말). |
| `../../web/dungeon/runner_anim.js` | 러너 동작 재생기(게임·미리 보기 공용). 걷기·달리기를 아랫몸/윗몸으로 쪼개 따로 돌려, 걷는 중에도 쏘기·맞기 같은 윗몸 동작을 겹쳐 한 번 재생한다 |
| `compose_runner_compare.py` | 사용자 캐릭터 시트와 내 렌더를 나란히 붙인 비교 그림(out/ 에만, 시트는 저장소에 안 올림) |
| `nv_textures.py` · `nv_common.py` | 창·간판·바닥 질감을 코드로 그림 / 공통 도구 |
| `build_cast.py` · `cast_kit.py` | **적 6종과 동네 사람 3명.** Blender 없이 numpy 로 `preview/cast/*.glb` 를 만든다(아래 「적과 동네 사람」) |
| `build_grow.py` | **자라는 적 여섯 계통.** `preview/cast/mob_g_*.glb`(아래 「자라는 적」) |
| `build_grow_cast.py` | **처음 만든 적 여섯의 자라는 모습.** `build_cast.py` 의 모양을 그대로 가져와 단계와 변신을 입힌다 → `preview/cast/mob_g_{glyph,chain,rush,pond,giant,dragon}.glb` |
| `build_boss.py` | **균열 유형마다 하나씩 두는 보스.** 지금은 공장 보스 `preview/cast/mob_g_furnace.glb` 하나 |
| `../../web/dungeon/grow.js` | 자라는 적을 키우는 코드. 게임과 미리 보기 공용 |
| `../../web/dungeon/wound.js` | 상처: 맞을수록 적의 부품이 떨어지고, 러너는 잠깐 끊긴다. 게임과 미리 보기 공용. 부르는 법: `fx = sparks(scene)`, `w = wounder(root, { grow, holo, fx })`, 맞을 때 `w.set(다친 정도 0~1, 밀리는 쪽)`, 변신할 때 `w.heal(0, .5)`, 프레임마다 `w.tick(dt)` 와 `fx.tick(dt)`. 러너는 `runnerWound(root)` 의 `set`·`hit`·`tick` |
| `../../web/dungeon/holo.js` | 홀로그램 재질(비늘·결·주사선·지직거림·흩어짐). 게임과 미리 보기 공용 |
| `preview/cast.html` | 적·동네 사람 미리 보기 |
| `preview/` | three.js 미리 보기(`index.html`) + glb + `views.json` |
| `preview/measure.js` | 휴대폰 속도 재기. 미리 보기를 `#phone` 으로 열면 네온시티 다섯 자리를 저절로 돌며 초당 장수를 재서 크게 보인다(약 1분). 재다가 꺼졌으면 다음에 열 때 어디서 꺼졌는지 알린다 |
| `renders/` | Blender 렌더(JPEG) |
| `run_city.sh` | 실행 순서 |

## 만들기
```
python3 -m venv .venv_art && .venv_art/bin/pip install bpy numpy pillow shapely scikit-image   
./scripts/get_raw_data.sh                       # data/raw/parcels.geojson
.venv_art/bin/python scripts/dungeon_art/zone_plan.py
.venv_art/bin/python scripts/dungeon_art/build_city.py --views hero,street,aerial
blender -b --python scripts/dungeon_art/build_runner_sheet.py -- --flat        # out/runner.glb + 앞·옆·뒤 그림(약 15초). 확인 뒤 preview/runner.glb 로 복사
blender -b --python scripts/dungeon_art/build_runner_male.py -- --flat         # 남자: out/runner_m.glb → preview/runner_m.glb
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

## 도시 색 두 벌 (사용자 2026-12-22 "아까 버전 놔두고 수정", "퀄리티는 사이버 펑크 2077이지만 아이덴티티는 네온시티")
| | 기본(4차, 청록 밤거리) | 네온시티 색 |
|---|---|---|
| 만들기 | `build_city.py` | `run_city_neon.sh`(= `NV_THEME=neon build_city.py`) |
| 파일 | `preview/`(게임이 씀) | `preview/neon/`(도시는 `city_zone_web.glb.gz`) | 줄인 파일을 고칠 일(간판과 가게 맞추기)이 있으면 `repack_web.mjs unpack` 으로 풀고 `match_signs.py` 를 돌린 뒤 `repack_web.mjs pack` 으로 다시 싼다.
| 보기 | `preview/index.html` | `preview/index.html#neon` 또는 조작판의 「네온시티 색」 |
코드는 한 벌이고 색이 다른 자리만 `city_theme.two(기본, 네온시티)` 로 적는다. 건물 배치는 두 쪽이 같다(장식 난수를 따로 둠).
네온시티만의 표시: 모서리를 꿰맨 점선 네온(솔기), 꼭대기에서 풀리는 네모 올, 중심탑에서 탑들로 건 빛의 실, 중심탑 속 외투 입은 홀로그램(`build_holo.py` → `assets/holo.json`).

성능(실시간 화면): 거리 물건 4천여 개는 `city_look.js` 의 `CityProps` 가 종류별 한 묶음으로 합쳐 보이는 것만 그리고, 먼 차는 불빛 점으로 남긴다. 느린 기기는 `AutoRes` 가 해상도를 낮춘다. 그리는 양은 `node scripts/qa/neon_perf.cjs` 로 잰다.
차가 달리는 줄은 `traffic.json`(build_city.py 가 네온시티일 때 냄)이고, 「색 구분 보기」에서는 차를 세워 둔다. 내려받는 파일은 `pack_web.py`(그림 WebP + 모양 meshopt 압축)로 줄이고 gzip 까지 한 `city_zone_web.glb.gz` 다. 걷는 행인은 `build_walk.py` → `preview/walk.json.gz`(`crowd.json` 을 바꾸면 다시 만든다). 가까이 온 행인용 정교한 모형은 `build_crowd.py --hi` → `build_near.py` → `preview/crowd_near.bin`, 가까운 차 세 대용은 `nv_cars.py` → `build_near.py --cars` → `preview/cars_near.bin`. 길의 금과 얼룩은 `build_wear.py` → `preview/wear.jpg`(네온시티만).

색의 뜻(피아식별): 도시는 남보라 바탕에 분홍·파랑만 쓰고 바닥 쪽은 회색에 가깝게 어둡게, 행인은 무채색 어두운 옷. **빨강(적)·주황(동네 사람)·노랑(위험 예고)은 도시가 쓰지 않는다.**
러너·동네 사람·적은 이 문서의 범위가 아니다. 게임에 쓰는 모델을 그대로 불러와(`preview/cast_colors.js` 「색 구분 보기」) 도시 위에서 확인만 한다. 그 파일들이 없는 가지에서는 단추가 숨는다.

## 러너 부품 이름 (GER-01 칸)
`slot_<칸>_<변형>` — glb 노드 이름이자 extras(`nv_slot`, `nv_variant`).
| 칸 | 변형 |
|---|---|
| base | body (**머리부터 발끝까지 이어진 기본 몸**, 눈코입 없음, 가슴·골반에 민무늬 속옷이 칠해져 있음) — 항상 보임. 나머지 칸은 모두 이 위에 얹는다 |
| hair | bob (끝이 마젠타인 단발) |
| jacket | open (앞이 열린 크롭 재킷 + 부푼 소매) |
| top | crop (목 높은 민소매 크롭탑 + 허리 양옆으로 내려가는 검은 끈) |
| bottom | shorts (반바지 + 벨트 + 오른쪽 허벅지 끈) |
| boots | platform (굽 두꺼운 부츠, 시안 밑창) |
| arm_l / arm_r | cyber (시트 기본 = 양팔 사이버. stock·blade 는 지금 모델에 없음) |
| sleeve_l | puff (왼쪽 윗팔에 따로 걸린 부푼 소매. 오른쪽 소매는 jacket 에 붙어 있다) |
| skin_legs | frame (왼쪽 아랫다리를 감싸는 사이버 — 시트 앞모습의 오른쪽 다리) |
| chip | neonv (귀 장치) |
부품을 떼려면 그 칸 노드의 `visible` 을 끄면 된다(기본 몸이 드러남). **부츠를 떼면 러너를 0.031 m 내린다**(굽 높이만큼 뜨지 않게). 새 부품을 만들 때는 기본 몸보다 1픽셀(2.7 mm) 넘게 바깥에 두고, 같은 자리의 뼈 가중치 식(`TORSO`·`WARM`·`w_hip`·`WLEG`)을 써야 움직일 때 살이 비치지 않는다. 몸만 찍어 보기: `--hide all`, 일부만 떼기: `--hide jacket,top`.
게임의 `applyGear` 는 아직 `arm_R`·`arm_L`(대문자)과 `stock` 변형을 찾으므로 지금 모델에서는 아무 부품도 떼지 않는다 — 장비에 따라 떼려면 칸 이름을 소문자로 맞추고 `visible=false` 로 꺼야 한다.

속성 칩 구멍(GER-13) = 사이버 팔의 `chip_gem` 재질(색만 바꾸면 됨). 눈 렌즈·가슴 갑옷은 요청으로 뺐다(남자도 같다).

**남자 러너(`runner_m.glb`)** 는 칸 이름이 같고 변형만 다르다: hair `spiky`(짧고 삐죽한 머리), jacket `open`(오른 소매만 붙음), top `tank`(목 높은 민소매 + 가슴의 X 자 끈), bottom `cargo`(건빵바지 + 벨트와 늘어진 끈), boots `high`(발목 높은 부츠, 떼면 0.034 m 내린다). `skin_legs` 칸은 없다. 앞·옆·뒤 그림이 서로 다른 곳은 앞모습을 따랐다.
몸집이 여자와 달라서 몸통·팔 두께와 밑창 치수를 모델이 `nv_body` 로 들고 있고, 동작을 옮길 때(`runner_mocap.py`)와 재생할 때(`runner_anim.js`) 그 값을 읽는다(없으면 여자 값).
게임에서 쓰려면 `runner.glb` 대신 `runner_m.glb` 를 읽으면 된다. 고르는 화면은 아직 없다.

## 한계
- 보류한 `build_runner.py` 를 돌리려면 MPFB 2 확장(2.0.18)이 Blender 에 있어야 한다.
- 러너: 시트 그림 세 장이 서로 조금씩 달라(귀 장치 자리, 왼다리 벌어진 정도) 앞모습을 기준으로 맞췄다. 소매·재킷의 잔주름은 시트보다 단순하다. 칼날 팔·맨 팔다리 변형은 아직 없다.
- 지형은 평평하게 두었다(구역 크기에서 현실 고저차가 작음, 확인 안 함).

## 러너 동작 (runner.glb 의 동작 이름 ↔ 게임 사건)

동작은 손으로 그린 것이 아니라 **사람을 기록한 자료를 러너 몸에 맞춰 옮긴 것**이다. 동작 사이는 `web/dungeon/runner_anim.js` 의 `RunnerAnim` 이 그때그때 계산해서 잇는다. 게임은 전과 똑같이 `locomote('run')`(매 프레임)·`fire('shot')`(사건이 났을 때)·`update(dt)` 만 부르면 된다.

| 동작 | 종류 | 길이 | 규칙부 사건(`note`) |
|---|---|---|---|
| `idle` · `ready` | 반복 | 8.53 · 1.65초 | 서 있기(무게 옮기기·둘러보기) · 싸운 직후 자세 |
| `walk` `jog` `run` | 반복 | 0.68~1.02초 | 실제로 움직인 빠르기에 맞춰 재생기가 섞는다(초속 2 m 쯤까지 걷고 3 m 부터 달린다) |
| `shot` · `shot_l` | 윗몸 | 0.57초 | `skill` 중 id = 기본 공격(재생기가 오른팔·왼팔을 번갈아 쓴다) |
| `wave` | 윗몸 | 0.57초 | `skill` 중 id = 파동 |
| `trap` | 윗몸 | 0.67초 | `skill` 중 id = 잔상 |
| `guard` | 윗몸 | 0.73초 | `skill` 중 id = 반격막 |
| `hurt` | 윗몸 | 0.37초 | `hurt`(재생기가 왼어깨·배·오른어깨·머리 네 가지로 번갈아 다르게 휘청이게 한다. `HITS` 표) |
| `drink` | 윗몸 | 1.20초 | 물약 마시기 |
| `sweep` | 온몸 | 0.77초 | `skill` 중 id = 휩쓸기(돌려차기) |
| `roll` | 온몸 | 0.83초 | 구르기(`cbt.roll_s` 에 맞춰 `speed` 로 늘이고 줄임) |
| `down` | 온몸 | 1.40초 | `dead`(마지막 자세 유지, 다시 시작할 때 `reset()`) |

게임 연결은 `web/dungeon/view.js` 의 `ANIM_OF_SKILL`·`ANIM_OF_SHAPE`(2026-12-17). 직업 스킬(SKL-14)은 모양으로 짝을 짓는다: 관통 → wave, 장판 → trap, 밀침 → guard, 둘레 → sweep, 한 명 → shot.

재생기가 하는 일: 디딘 발을 바닥에 붙이기, 출발·방향 바꾸기·멈춤에서 몸 기울이기, 조준하는 쪽으로 윗몸 틀기, 등 뒤를 쏠 때 뒷걸음, 달리다 뒤로 돌 때 한 발 짚고 밀기, 동작이 바뀔 때 움직이던 힘 이어받기, 머리카락(`hair_*`)과 재킷 자락(`jkt_*`) 흔들기.
- 몸은 게임이 준 위치를 가속하며 따라간다. 출발·멈춤·방향 전환 때 보이는 몸이 규칙의 위치와 0.2~0.3 m 잠깐 어긋나고, 고르게 달릴 때는 같다. 맞았는지 판정은 규칙의 위치로 하므로 달라지지 않는다. 따라가는 빠르기는 `runner_anim.js` 의 `BODY`·`JOINT`·`FOOT` 한 곳.
- **있으면 더 좋은 한 줄**: 게임이 `this.ra.update(dt)` 앞에서 `this.ra.face = face;`(바라볼 방향, 라디안)를 넣어 주면 재생기가 방향을 짐작하지 않아도 된다. 없어도 돌아간다.
- 제자리에서 보여 줄 때는 `new RunnerAnim(mixer, clips, { inPlace: true })`.
- 미리 보기(`preview/index.html`)는 저장소 맨 위에서 서버를 띄워 연다. `.env` 가 있는 폴더이므로 이 컴퓨터에서만 보이게 `python3 -m http.server --bind 127.0.0.1` 로 띄운다.
- 한계: 땅이 평평하다고 보고 발을 붙인다(계단·비탈 없음). 손에 든 물건·총구 빛은 없다. 사람이 아닌 적 여섯은 아래 「적의 동작」처럼 따로 만든다.

### 동작 원본과 출처
옮긴 결과(`*.npz`, `*.glb`)만 저장소에 있다. 다시 옮길 때만 원본을 받아 `out/motion_src/`(git 제외)에 둔다.

| 자료 | 쓴 곳 | 사용 조건 |
|---|---|---|
| [100STYLE](https://www.ianxmason.com/100style/) — Ian Mason, Sebastian Starke, Taku Komura. `Neutral_ID.bvh` → `out/motion_src/100style/` | 서 있기, 동네 사람 | CC BY 4.0(출처 표시. 러너 몸에 맞게 고쳐 썼다) |
| [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app/tree/main/static/assets/human/animations) → `out/motion_src/m2m/` | 달리기와 싸움 동작 | CC0 |

1. Mesh2Motion 파일은 압축돼 있어 한 번 푼다: `node scripts/dungeon_art/unpack_meshopt.mjs scripts/dungeon_art/out/motion_src/m2m`
2. `.venv/bin/python scripts/dungeon_art/build_runner_motion.py` → 두 npz 를 만들고 `preview/runner.glb` 의 동작을 갈아 끼운다. 남자는 `--male`(`runner_m_clips.npz`, `preview/runner_m.glb`). 구간·길이는 `build()`, 무게 옮기기와 둘러보는 때는 `ALIVE` 표에서 고친다.
3. 동네 사람은 이어서 `build_cast.py npc_miro npc_harang npc_vito` 와 `build_folk.py`. 러너 모델을 새로 만들면(`build_runner_sheet.py`·`build_runner_male.py`) 저장된 동작이 저절로 들어간다. 두 경우 모두 마지막에 `slim()` 이 모양은 그대로 두고 겹치는 윤곽선 꼭짓점을 합쳐 파일을 줄인다.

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
| `npc_tori` | 꼬마 배달부 토리: 제 몸보다 큰 상자 탑을 진 아이 | 미정 | 1.15(깃발까지 1.95) |
| `npc_manbok` | 국숫집 주인 만복: 배가 나온 큰 몸집, 멜대에 솥과 찬장 | 미정 | 1.75(너비 2.45) |
| `npc_buni` | 꽃 할머니 분이: 허리가 굽은 노인, 등에 네온 꽃 화분 | 미정 | 1.3(꽃까지 2.0) |
| `npc_taesan` | 짐꾼 태산: 어깨가 넓은 거인, 어깨 위 짐 상자 | 미정 | 2.25(상자까지 2.65) |
| `npc_sol` | 등지기 솔: 가는 몸에 긴 쇠다리, 긴 점등 막대 | 미정 | 2.6(등까지 2.9) |
| `npc_raon` | 거리 악사 라온: 떠다니는 의자에 앉은 사람, 나팔 둘과 줄 악기 | 미정 | 1.55(너비 1.6) |

**동네 사람은 옷보다 몸을 먼저 정한다**(사용자 2026-12-24 "동네 사람이랑 몸을 좀더 다양하게 만들어줘", 정도는 "멀리서도 구분되게"). 까맣게 칠한 그림자만 봐도 누구인지 알 수 있어야 한다. 미로·하랑·비토는 `build_cast.py`, 나머지 여섯은 `build_folk.py` 가 만든다(`.venv/bin/python scripts/dungeon_art/build_folk.py [이름 …]`). 몸은 `frame`(뼈 높이·굽은 정도)과 `trunk`(높이마다 너비·앞뒤 두께) 숫자로 정한다. 동작은 아홉 명 모두 `Idle`·`Talk` 두 개다.

### 자라는 적 (2026-12-29)
사용자 "몹도 다양하게 만들고 특히 그냥 다양성만 하지말고 성장가능한 형태로 만들어 하나가 계속 성장하는 형태로 만들어". 모두 **심 하나를 품은 작은 간판 조각**으로 태어나, 거리의 간판을 끌어다 붙이며 다섯 단계로 자란다. 심은 끝까지 보이는 자리에 남아 같은 놈인 줄 안다. 게임은 아직 이 여섯을 쓰지 않는다(쓰는 것은 아래 「처음 만든 적 여섯」).

만들기: `.venv/bin/python scripts/dungeon_art/build_grow.py [이름 …]`

| 파일 | 이름 | 다 자란 윤곽 | 키 1 → 5단계(m) |
|---|---|---|---|
| `mob_g_letter` | 글자 회오리 | 위로 벌어지는 회오리 | 0.9 → 5.7 |
| `mob_g_lantern` | 등 무리 | 아래로 퍼지는 등 무리 | 1.5 → 6.5 |
| `mob_g_lotus` | 솟는 연꽃 | 줄기 위의 꽃 | 1.1 → 3.9 |
| `mob_g_arrow` | 화살표 떼 | 납작하고 긴 화살표 | 0.7 → 1.8(길이 1.3 → 7.7) |
| `mob_g_box` | 간판 상자 탑 | 모난 탑 | 0.9 → 5.9 |
| `mob_g_wheel` | 네온 고리 바퀴 | 둥근 바퀴 | 1.0 → 5.4 |

단계마다 모델을 바꿔 끼우지 않는다(다른 놈으로 보인다). 모델 하나에 다 자란 모습까지 들어 있고, 아직 안 붙은 조각은 그리지 않는다. 게임에 붙일 때:
```js
const holo = holoize(root), grow = grower(root);   // holoize 가 먼저(윤곽선도 함께 자란다). 자라는 모델이 아니면 null
grow.set(2);  grow.to(3, 0.9);                     // 바로 2단계 · 0.9초에 걸쳐 3단계로. 2.4 같은 사이 값도 된다
grow.tick(dt);  mixer.timeScale = grow.pace();     // 프레임마다. 클수록 묵직하게 움직인다
clip = grow.anim('Death');                         // 쓰러짐만 단계마다 따로 있다(Death1~4, 5단계는 Death)
grow.height(); grow.radius();                      // 체력 막대 높이, 맞는 크기
```

**변신 (2026-12-29)** 성장과 따로다. 성장은 등급이 정하고, 변신은 싸움 중 **체력이 절반이 될 때** 일어난다(사용자 "그냥 등급에 따라 하는 거고, 싸움 중에 바뀌는 거는 조금 다른 형태로 그 변환", "체력이 절반일 때"). 크기는 그대로 두고 제 조각을 다시 짜 맞춰 다른 모양이 되고 싸우는 법도 바뀐다. 3단계부터 한다.

| 파일 | 평소 → 변신 | 5단계 크기 | 변신한 뒤 공격 |
|---|---|---|---|
| `mob_g_letter` | 회오리 → 긴 창 | 키 5.7 → 길이 8.6 | 뒤로 당겼다 길게 찌른다 |
| `mob_g_lantern` | 매달린 등 탑 → 넓은 고리 | 키 6.5 → 폭 8.6 | 벌렸다가 확 조여 가둔다 |
| `mob_g_lotus` | 활짝 핀 꽃 → 닫힌 봉오리 | 키 3.9 → 4.9 | 꽉 다물어 심을 숨겼다가 앞을 터뜨려 쏜다 |
| `mob_g_arrow` | 큰 화살표 → 흩어진 작은 화살표들 | 길이 7.7 → 폭 8.5 | 벌려 한 점을 겨눈 뒤 하나씩 꽂힌다 |
| `mob_g_box` | 탑 → 벽 | 키 5.9 → 폭 7.1 | 몸을 젖혔다 통째로 밀어붙인다 |
| `mob_g_wheel` | 구르는 바퀴 → 누운 톱날 | 키 5.4 → 폭 5.3(키 2.5) | 거꾸로 감았다가 커지며 둘레를 쓸어 낸다 |

```js
if (hp <= max / 2 && grow.canShift) { grow.shift(); play(grow.anim('Shift')); }   // 1.3초, 한 번. 앞 동작에서 0.18초쯤 겹쳐 넘긴다
play(grow.anim('Idle'));                            // 끝나면 이어 간다. 변신한 뒤에는 anim() 이 알아서 변신용 동작(IdleB …)을 준다
grow.shift(false);                                  // 처음 모양으로(판을 다시 시작할 때). grow.shiftAt = 몇 단계부터 변신하나(0 = 변신 없음)
```

**처음 만든 적 여섯도 자란다 (2026-12-29)** 사용자 "기존 것도 하고 성장도 싹 다 만들어". 쓰는 법은 위와 똑같다. 원래 모습이 3단계다. 게임이 쓰는 적이다(2026-12-29). 만든 뒤 `python3 scripts/dungeon_art/pack_cast.py` 로 게임용을 다시 싸고, `.venv/bin/python scripts/qa/core_visible.py` 로 심이 보이는지 잰다.

만들기: `.venv/bin/python scripts/dungeon_art/build_grow_cast.py [이름 …]`

| 파일 | 원래 → 다 자란 모습 | 키 1 → 5단계(m) | 변신 | 변신한 뒤 공격 |
|---|---|---|---|---|
| `mob_g_glyph` | 네온 글자 떼 → 글자 병풍(접었다 폄) | 0.8 → 2.3 | 바람개비 | 날을 모아 거꾸로 감았다가 날아든다 |
| `mob_g_chain` | 떠도는 연등 → 등 일곱을 꿴 사슬 | 1.1 → 3.0 | 도리깨 | 줄을 감아 치켜들었다가 크게 휘두른다 |
| `mob_g_rush` | 잔상 폭주차 → 짐칸 둘을 끄는 광고 열차 | 0.8 → 2.6 | 나란히 달리는 잔상 | 다섯 대가 한 줄로 들이받는다 |
| `mob_g_pond` | 전광 연꽃 → 작은 꽃을 거느린 연못 | 0.9 → 1.5 | 흩어진 꽃잎 고리 | 고리를 조였다가 사방으로 터뜨린다 |
| `mob_g_giant` | 투영 거인 → 간판 어깨와 등 고리를 두른 거인 | 1.4 → 5.6 | 가시 성 | 둘러선 조각을 모두 뽑아 들었다가 내리꽂는다 |
| `mob_g_dragon` | 간판 용 → 간판 관을 쓴 거리의 용 | 2.5 → 8.0 | 둘러싼 고리 | 목을 세웠다가 고리째 돌며 내리꽂는다 |

모양을 고치려면 `build_cast.py` 한 곳만 고친다(원래 적과 자란 적이 함께 바뀐다). 조각이 붙는 단계는 거기 적힌 `m.tag(이름, 단계, 자리)` 이고, 4·5단계에 새로 붙는 조각과 변신은 `build_grow_cast.py` 에 있다.

**균열 유형 보스 (2026-12-29)** 사용자 "보스 만들기". 졸개와 같은 규칙으로 자라고 변신하며 쓰는 법도 같다. 몸에서 균열 유형(RFT-06)과 몹 성질(KNW-07)이 읽히게 하고, 평소 공격과 변신 뒤 공격을 설계의 보스 패턴(CBT-05)에 하나씩 맞춘다.

만들기: `.venv/bin/python scripts/dungeon_art/build_boss.py [이름 …]`

| 파일 | 균열 유형 | 키 1 → 5단계(m) | 평소 공격(예고 Jump → Punch) | 체력 절반 변신 → 공격 |
|---|---|---|---|---|
| `mob_g_furnace` 과열 용광로 | 공장(기계 구역, 냉각 약함) | 3.0 → 6.9 | 장판: 프레스 넷을 끌어올렸다 한꺼번에 내리찍는다 | **두 번 변신한다.** ① 체력 절반: 터져 흩어진 부품이 둘레 땅에 꽂혀 러너를 가둔 공장이 된다(폭 16) → 프레스 넷이 시계처럼 차례로 내리찍는다 ② 체력 1/4: 공장이 심으로 빨려 들어가 작고 빠른 놈(높이 4.2)이 된다 → 들이받으며 가시를 편다 |

상가는 간판 용이 맡는다. 업무·교육·주거·공원 보스는 아직 없다. 날아가는 탄과 바닥 예고 표시는 모델에 없고 게임이 그린다.

### 피아식별 색 (사용자 2026-12-22 「피아식별 해결 방법」)
| 누구 | 몸 | 윤곽선 | 색이 안 보여도 구분되는 것 |
|---|---|---|---|
| 러너 | 시트 그대로 검은 옷(밝은 옷·하늘 윤곽은 해 보고 되돌림) | 없음 | 발밑 고리, 화면 한가운데 |
| 동네 사람 | 주황·호박색 빛, 갈색 옷 | 주황 | 사람 모양, 머리 위 이름·역할 |
| 적 | 어두운 붉은 조각 | 빨강(지직거림) | 각진 조각 모양 |

- 노랑은 위험 예고에만 쓴다. 러너·적·동네 사람 모델에는 노랑을 넣지 않는다.
- 적의 성질 색(`h.tint`)은 몸이 아니라 한가운데 심에만 칠한다. 어두운 색을 주면(약화) 몸 빛과 윤곽도 함께 어두워진다.
- 윤곽선은 `web/dungeon/rim.js`. 적과 동네 사람은 `holoize` 가 스스로 두르므로 게임 쪽에서 따로 부를 것은 없다.

### 적의 동작
`build_cast.py` 의 `m.anim(이름, 초, 식)` 은 목표 자세만 정하고, `cast_kit.simulate` 가 조각마다 스프링으로 따라가게 해서 1초에 30장으로 적는다. 무거운 조각은 늦게 따라오고, 지나쳤다가 돌아오고, 떨어지면 부딪혀 튄다. 때리는 순간은 밀리지 않게 늦는 만큼 앞당겨 읽는다.
- 무게는 적마다 `m.phys` 한 줄로 고친다: `hz`(작을수록 무겁고 느리다), `z`(작을수록 오래 출렁인다), `soft`(더 늘어지는 조각), `sway`(몸이 움직일 때 끌리는 정도), `drift`(제자리에서 흘러 다니는 정도).
- 반복 동작은 두세 바퀴를 크기를 조금씩 달리해 하나로 묶었다. 그래서 `Idle` 은 5~12초다. 공격 예고·공격의 길이는 전과 같고, 쓰러짐만 부딪혀 멎는 시간(0.45~0.8초)이 늘었다.

게임에 붙일 때:
- 크기는 이미 게임 미터 단위다. `MOB_H` 로 키를 맞추지 말고 배율 1 로 쓴다. 앞은 +Z 라 지금 로봇의 회전 식을 그대로 쓴다.
- 동작 이름은 지금 쓰는 여섯 그대로(`Idle Walking Running Punch Jump Death`). `Jump` = 공격 예고, `Death` = 약화(끝 자세 유지). 동네 사람은 `Idle`·`Talk`.
- 복제(`SkeletonUtils.clone`)한 뒤 몹마다 `const h = holoize(root)` 를 한 번 부른다. 성질 색 `h.tint(색, 끝색)`, 상태 빛 `h.glow(색)`, 맞음 `h.flash(0~1)`, 봉인 `h.fade(0~1)`, 비침 `h.opacity(0~1)`. 프레임마다 `holoTime.value += dt` 는 전체에서 한 번만.
- 지금 view.js 의 `o.all` 재질 칠하기(emissive 를 0 으로 되돌리는 줄)는 간판·눈 빛을 꺼 버리므로 새 모델에는 쓰지 않는다.
- 60마리(글자 30·연등 14·연꽃 8·폭주차 6·거인·용)를 함께 움직여 한 장면 7~9ms(윤곽선을 두른 뒤 7.7ms, Apple M4, 1500×760). 휴대폰은 재지 않았다.
