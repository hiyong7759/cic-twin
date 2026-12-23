#!/usr/bin/env bash
# 데이터 파이프라인 전체 실행: 원본 수집(V-World 다운로드 파일(로그인해 받아 둠)·data.go.kr 키 필요, docs/vworld-free.md) → 통합 → 웹 데이터(조각별 바닥 칠하기·건물·도로·나무) 생성
# 사용: ./scripts/build_all.sh          전체
#       ./scripts/build_all.sh --local  수집 생략 (data/raw 가 있을 때 가공만)
set -e
ROOT=$(cd -- "$(dirname -- "$0")/.." && pwd)
. "$ROOT/scripts/lib.sh"
cd "$ROOT"
PY=$(pick_python)
run() { for s in "$@"; do echo "▶ $s"; "$PY" -W ignore scripts/$s.py || { echo "실패: $s"; exit 1; }; done; }
# 순서: 건물 통합(merge_buildings)이 쓰는 원본을 먼저 받고 → 시내 구역(make_city_zone)을 만든 뒤 → 그 구역으로 거르는 시설·보안등을 받는다
if [ "$1" != "--local" ]; then run fetch_dl fetch_osm fetch_worldcover fetch_terrain_imagery fetch_title; fi
run merge_buildings make_city_zone make_pois
if [ "$1" != "--local" ]; then run fetch_outer fetch_sangga fetch_opendata fetch_license fetch_places fetch_permit fetch_facility fetch_hub fetch_trade fetch_lamps fetch_bus fetch_hours; fi
# 나무 위치는 공개 자료(ESA WorldCover·OSM)에서 먼저 정하고(make_trees), 바닥 그림·나무는 build_scene 이 조각마다 칠한다 (paint_ground.py 는 모듈)
run make_trees build_scene
# /sim 게임 블록(BLK-04 — 조각의 도로로 나눈 임시 블록, web/data/game)
"$PY" -W ignore scripts/game/map_blocks.py || { echo "실패: game/map_blocks"; exit 1; }
echo "완료: web/data 갱신됨"
