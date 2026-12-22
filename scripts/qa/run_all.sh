#!/usr/bin/env bash
# 회귀 검수 일괄 실행 (서버가 http://localhost:8000 에서 떠 있어야 함: ./serve.sh)
# 헤드리스 CPU 렌더링이라 수 분 걸림. 스크린샷은 OUT 디렉터리(기본 /tmp/cic-qa)에 저장
set -e
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd)
. "$ROOT/scripts/lib.sh"
cd "$ROOT"
OUT=${OUT:-/tmp/cic-qa}; mkdir -p $OUT
PY=$(pick_python)
curl -sf -o /dev/null http://localhost:8000/ || { echo "서버가 꺼져 있습니다: ./serve.sh"; exit 1; }
echo "▶ 시뮬 설계 문서 검사";   "$PY" scripts/docs/build_sim_docs.py --check
echo "▶ 핵앤슬래시 설계 문서 검사";   "$PY" scripts/docs/build_dungeon_docs.py --check
echo "▶ 던전 계수표·규칙부";   "$PY" scripts/dungeon/build_coef.py --check; "$PY" scripts/dungeon/build_city_data.py --check; node --no-warnings scripts/qa/dungeon_test.mjs; node --no-warnings scripts/dungeon/build_manual.mjs --check
echo "▶ 던전 컨트롤러 조작";   "$PY" scripts/qa/dungeon_pad_test.py
echo "▶ 던전 편의 기능";   "$PY" scripts/qa/dungeon_comfort_test.py
echo "▶ 던전 입구 표시·건물 비침";   "$PY" scripts/qa/dungeon_view_test.py
echo "▶ 지도 ↔ 네온 도시 오가기";   "$PY" scripts/qa/mode_link_test.py
echo "▶ 클릭·검색·토글";   "$PY" scripts/qa/func_test.py
echo "▶ 층별 안내·출처 범례";   "$PY" scripts/qa/floor_test.py $OUT/floor
echo "▶ 통합검색·필터·링크"; "$PY" scripts/qa/search_test.py $OUT/search
echo "▶ GLB 내보내기";      "$PY" scripts/qa/export_test.py $OUT/export.glb
echo "▶ 작성 화면 본문·메일 주소 계산"; node --no-warnings scripts/qa/write_intake_test.mjs
echo "▶ 관리자 화면 서버";   "$PY" scripts/qa/admin_test.py
echo "▶ 현장 층 확인 서버";   "$PY" scripts/qa/field_test.py
echo "▶ 운영자 확인 층 반영";   "$PY" scripts/qa/floor_confirm_test.py
echo "▶ 사장님 홈페이지 생성기";   "$PY" scripts/qa/owner_page_test.py
echo "▶ 사장님 접수·인증·발행 흐름";   "$PY" scripts/qa/owner_flow_test.py
echo "▶ 이름표·충전소 핀 정합"; "$PY" scripts/qa/pin_fit.py
echo "▶ 차량·보행자 위치";   "$PY" scripts/qa/traffic_check.py
node -e "require('gltf-validator').validateBytes(new Uint8Array(require('fs').readFileSync('$OUT/export.glb'))).then(r=>{console.log('glTF 검증 오류', r.issues.numErrors); if (r.issues.numErrors) process.exit(1)})"
echo "통과"
