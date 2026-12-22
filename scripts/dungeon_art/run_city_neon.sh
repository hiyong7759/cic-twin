#!/bin/bash
# 네온시티 색 도시를 만든다 → preview/neon/ (사용자 2026-12-22 "아까 버전 놔두고 수정하는게 좋을것 같기도하고"). 기본 도시(preview/)는 건드리지 않는다.
# 건물 배치는 기본 도시와 같다(색과 장식만 다르다). 색은 city_theme.py 의 NV_THEME 로 고른다.
set -e
cd "$(dirname "$0")"
PY=${PY:-../../.venv_art/bin/python}
export NV_THEME=neon NV_OUT=${NV_OUT:-$PWD/out/neon}
mkdir -p "$NV_OUT" preview/neon
[ -f "$NV_OUT/zone_plan.json" ] || $PY zone_plan.py
$PY build_city.py --views "" "$@"
$PY pack_web.py "$NV_OUT/city_zone.glb" preview/neon/city_zone_web.glb.gz      # 내려받는 크기 줄이기(npm i meshoptimizer 필요)
cp "$NV_OUT"/{views.json,light.jpg,lights.json,traffic.json} preview/neon/
