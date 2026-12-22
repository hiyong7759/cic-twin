#!/bin/bash
# 실제 건물 자리에 네온 겉모습만 입힌 도시를 만든다 → preview/real/ (사용자 2026-12-22 "일단 둘다 가지고 있자"). 기본 도시(preview/)는 건드리지 않는다.
# 준비: ./scripts/get_site_data.sh (실제 건물) · ./scripts/get_raw_data.sh (지적도 길) · .venv_art (README '만들기')
set -e
cd "$(dirname "$0")"
PY=${PY:-../../.venv_art/bin/python}
export NV_OUT=${NV_OUT:-$PWD/out/real}
mkdir -p "$NV_OUT" preview/real
$PY zone_plan.py
$PY zone_real.py
$PY build_city.py --real "$NV_OUT/zone_real.json" --views "" "$@"
cp "$NV_OUT"/{city_zone.glb,views.json,light.jpg,lights.json} preview/real/
