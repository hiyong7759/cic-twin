# 던전 게임 그림 자료

| 파일 | 무엇 | 출처·허락 |
|---|---|---|
| `neon/city_zone_web.glb.gz` | NEON-V 도시(최종 맵 「네온시티」). 내려받기 좋게 줄여 싼 것 | 이 저장소 `scripts/dungeon_art/preview/neon/` 바로가기(직접 만듦). 간판은 `match_signs.py` 로 아래 가게와 맞췄다 |
| `neon/light.webp` · `lights.json` · `traffic.json` | 구운 바닥 빛, 가로등 자리, 고가도로 차가 달리는 줄 | 위와 같음 |
| `neon/rooms*.webp` · `walls.jpg` · `../wear.jpg` | 가게 유리 안 방, 벽 결, 바닥 갈라짐·때 | 이 저장소 `scripts/dungeon_art/preview/` 바로가기(직접 만듦) |
| `neon/*_near.bin` | 가까이서만 보이는 정교한 차·노점·행인 | 위와 같음(`build_near.py`) |
| `runner.glb` | 러너 | 이 저장소 `scripts/dungeon_art/preview/runner.glb` 바로가기(직접 만듦, `build_runner_sheet.py`) |
| `cast/mob_g_*.glb.gz` | 자라는 적 일곱(무리·추격·원거리·돌진·엘리트, 보스 둘). 내려받기 좋게 싼 것 | 이 저장소 `scripts/dungeon_art/preview/cast/`(직접 만듦, `build_grow_cast.py`·`build_boss.py`). 다시 만들면 `pack_cast.py` 로 다시 싼다. 자라기 `../grow.js`, 부서짐 `../wound.js`, 빛 `../holo.js` |
| `cast/npc_*.glb` | 동네 사람 3명 | 위 폴더 바로가기(직접 만듦, `build_cast.py`) |

임시로 쓰던 공개 로봇(`robot.glb`)은 2026-12-22 에 뺐다(사용자 "npc들도 대거 수정했으니까 적용해").
