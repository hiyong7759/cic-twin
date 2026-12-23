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
| `build_runner_stock.py` | **지금 게임에 쓰는 임시 러너.** 공개(CC0) 모델 Quaternius 'Universal Base Characters' 여자 몸 + 머리 모양 하나를 받아 얼굴 조각을 빼고 피부를 시트 색으로 다시 칠해 `runner.glb`(65뼈, idle/walk/run) 를 만든다. 원본은 `out/ubc/` 에 풀어 두고 저장소에는 안 올린다(받는 곳은 파일 머리말). 나중에 시트와 같은 모델로 바꿀 때까지의 자리 |
| `compose_runner_compare.py` | 사용자 캐릭터 시트와 내 렌더를 나란히 붙인 비교 그림(out/ 에만, 시트는 저장소에 안 올림) |
| `nv_textures.py` · `nv_common.py` | 창·간판·바닥 질감을 코드로 그림 / 공통 도구 |
| `preview/` | three.js 미리 보기(`index.html`) + glb + `views.json` |
| `renders/` | Blender 렌더(JPEG) |
| `run_city.sh` | 실행 순서 |

## 만들기
```
python3 -m venv .venv_art && .venv_art/bin/pip install bpy numpy pillow shapely scikit-image   # 러너는 MPFB 2 가 깔린 Blender 에서: blender -b --python build_runner.py
./scripts/get_raw_data.sh                       # data/raw/parcels.geojson
.venv_art/bin/python scripts/dungeon_art/zone_plan.py
.venv_art/bin/python scripts/dungeon_art/build_city.py --views hero,street,aerial
.venv_art/bin/python scripts/dungeon_art/build_runner.py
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
| 파일 | `preview/`(게임이 씀) | `preview/neon/`(도시는 `city_zone_web.glb.gz`) |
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
| base | body (몸 + 머리 + 단발) — 항상 보임 |
| jacket | open (앞이 열린 크롭 재킷 + 부푼 소매) |
| top | crop (목 높은 민소매 크롭탑) |
| bottom | shorts (반바지 + 벨트 + 오른쪽 허벅지 끈) |
| boots | platform (굽 두꺼운 부츠, 시안 밑창) |
| arm_l / arm_r | stock · cyber (오른팔은 blade 도). 시트 기본은 양팔 사이버 |
| sleeve_l | puff (왼쪽 윗팔에 따로 걸린 부푼 소매. 오른쪽 소매는 jacket 에 붙어 있다) |
| skin_legs | stock · frame (왼쪽 아랫다리 사이버 — 시트 앞모습의 오른쪽 다리) |
| chip | neonv (귀 장치) |
속성 칩 구멍(GER-13) = 사이버 팔의 `chip_gem` 재질(색만 바꾸면 됨). 눈 렌즈·가슴 갑옷은 요청으로 뺐다. 남자 버전은 아직 없다.

## 한계
- MPFB 2 확장(2.0.18, extensions.blender.org)이 Blender 에 설치되어 있어야 러너를 다시 만들 수 있다(`blender --command extension install-file -r user_default --enable mpfb.zip`).
- 러너는 아직 시트와 많이 다르다(2026-12-13 비교 그림 기준): 다리가 짧고 굵음, 머리카락이 헬멧처럼 보임, 재킷·소매 디테일 부족.
- 지형은 평평하게 두었다(구역 크기에서 현실 고저차가 작음, 확인 안 함).
