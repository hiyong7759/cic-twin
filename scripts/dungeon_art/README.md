# 던전 게임 그림 시안 — NEON-V 도시 구역 + 러너 (2026-12-13)

사용자 요청: "디지털 이세계, 네온의 이세계 컨셉으로 도시 모양이랑 러너 캐릭터를 모델링 도구로 만들어 봐. 최대한 내가 보여줬던 미디어 아트랑 컨셉이 비슷해야 돼."
이어서: 네온은 면이 아니라 가는 선으로, **네온사인은 건물에만**(러너·차량·바닥·기타 요소에는 쓰지 않음).
기준 그림은 사용자가 준 NEON-V 미디어 아트(저장소에 넣지 않음). 비는 내리지 않는다(세계관 결정).

## 파일
| 파일 | 하는 일 |
|---|---|
| `zone_plan.py` | 지적도 '도(도로)' 필지에서 큰 길 줄기·덩어리만 뽑아 구역 계획 저장(CTY-01). 건물·상호는 가져오지 않음 |
| `build_city.py` | 도시 구역을 Blender(bpy)로 절차 생성 → `city_zone.glb` + 렌더 |
| `build_runner.py` | 러너를 Blender 에서 직접 모델링·리깅 → `runner.glb`(부품 따로, 동작 idle/walk/run) + 렌더 |
| `nv_textures.py` · `nv_common.py` | 창·간판·바닥 질감을 코드로 그림 / 공통 도구 |
| `preview/` | three.js 미리 보기(`index.html`) + glb + `views.json` |
| `renders/` | Blender 렌더(JPEG) |
| `run_city.sh` | 실행 순서 |

## 만들기
```
python3 -m venv .venv_art && .venv_art/bin/pip install bpy numpy pillow shapely scikit-image
./scripts/get_raw_data.sh                       # data/raw/parcels.geojson
.venv_art/bin/python scripts/dungeon_art/zone_plan.py
.venv_art/bin/python scripts/dungeon_art/build_city.py --views hero,street,aerial
.venv_art/bin/python scripts/dungeon_art/build_runner.py
```
서버에 EGL 이 없어 EEVEE 는 못 쓰고 Cycles(CPU)로 그린다. 렌더 1장 약 1~3분.

## 러너 부품 이름 (GER-01 칸)
`slot_<칸>_<변형>` — glb 노드 이름이자 extras(`nv_slot`, `nv_variant`).
| 칸 | 변형 |
|---|---|
| arm_L | stock · cyber |
| arm_R | stock · cyber · blade |
| skin_torso / skin_legs (피부·골격) | stock · frame |
| nerve (신경) | stock · lattice |
| chip | neonv (머리의 NEON-V 칩 + 바이저) |
속성 칩 구멍(GER-13) = 팔 부품의 `chip_gem` 재질(색만 바꾸면 됨).

## 한계
- MPFB 2 는 확장 저장소(extensions.blender.org)가 이 서버에서 막혀 설치하지 못해 러너는 직접 모델링했다.
- 지형은 평평하게 두었다(구역 크기에서 현실 고저차가 작음, 확인 안 함).
- 러너는 마디마다 뼈에 붙인(rigid) 방식이라 관절이 로봇처럼 움직인다. 스킨 가중치 부드럽게 하기는 안 했다.
