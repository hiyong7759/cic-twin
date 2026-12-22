#!/bin/bash
# 던전 게임 미래 도시 구역(NEON-V)을 Blender(bpy)로 만든다. 클라우드 세션에서 확인(2026-12-13).
# 준비: python3 -m venv .venv_art && .venv_art/bin/pip install bpy numpy pillow shapely scikit-image
#       ./scripts/get_raw_data.sh   (지적도 도로 필지: data/raw/parcels.geojson)
# 결과: scripts/dungeon_art/out/ (git 에 올리지 않음. 올릴 것은 art/ 로 복사한 glb·렌더)
set -e
cd "$(dirname "$0")"
PY=${PY:-../../.venv_art/bin/python}
$PY zone_plan.py
$PY build_city.py "$@"
$PY match_signs.py out/city_zone.glb   # 가게 종류에 맞는 상호로 바꾼다
