#!/usr/bin/env bash
# 회귀 검수 일괄 실행 (서버가 http://localhost:8000 에서 떠 있어야 함: ./serve.sh)
# 헤드리스 CPU 렌더링이라 수 분 걸림. 스크린샷은 OUT 디렉터리(기본 /tmp/cic-qa)에 저장
# 이름 없이 부르면 전부 돈다. GitHub 자동 검사(.github/workflows/qa.yml)는 PR 마다 base 만 돌리고, 손으로 실행하면 묶음마다 컴퓨터를 따로 써서 전부 돌린다:
#   ./scripts/qa/run_all.sh base   (묶음: base 문서·계산·서버 / pad 던전 컨트롤러 / comfort 던전 편의 / view 던전 모습·오가기 / map 지도 화면 / sim 「충북혁신도시 키우기」)
# 검사를 새로 넣을 때는 아래 묶음 가운데 하나에 넣는다. 묶음을 늘리면 GROUPS_ALL 과 qa.yml 의 목록을 같이 고친다(어긋나면 base 가 실패한다)
set -e
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd)
. "$ROOT/scripts/lib.sh"
cd "$ROOT"
OUT=${OUT:-/tmp/cic-qa}; mkdir -p $OUT
PY=$(pick_python)
GROUPS_ALL="base pad comfort view map sim"
PICK=${*:-$GROUPS_ALL}
for g in $PICK; do case " $GROUPS_ALL " in *" $g "*) ;; *) echo "모르는 묶음: $g (있는 것: $GROUPS_ALL)"; exit 1;; esac; done
on() { case " $PICK " in *" $1 "*) return 0;; *) return 1;; esac; }
curl -sf -o /dev/null http://localhost:8000/ || { echo "서버가 꺼져 있습니다: ./serve.sh"; exit 1; }
if on base; then
  echo "▶ 손으로 돌리는 GitHub 검사가 모든 묶음을 돌리는지"; grep -qF "[\"$(echo "$GROUPS_ALL" | sed 's/ /","/g')\"]" .github/workflows/qa.yml || { echo "qa.yml 의 묶음 목록이 GROUPS_ALL 과 다르다"; exit 1; }
  echo "▶ 시뮬 설계 문서 검사";   "$PY" scripts/docs/build_sim_docs.py --check
  echo "▶ 핵앤슬래시 설계 문서 검사";   "$PY" scripts/docs/build_dungeon_docs.py --check
  echo "▶ 던전 계수표·규칙부";   "$PY" scripts/dungeon/build_coef.py --check; "$PY" scripts/dungeon/build_city_data.py --check; "$PY" scripts/dungeon_art/pack_cast.py --check; node --no-warnings scripts/qa/dungeon_test.mjs; node --no-warnings scripts/dungeon/build_manual.mjs --check
  echo "▶ 작성 화면 본문·메일 주소 계산"; node --no-warnings scripts/qa/write_intake_test.mjs
  echo "▶ 관리자 화면 서버";   "$PY" scripts/qa/admin_test.py
  echo "▶ 현장 입력·제보의 검색 반영"; node --no-warnings scripts/qa/onsite_test.mjs
  echo "▶ 현장 층 확인 서버";   "$PY" scripts/qa/field_test.py
  echo "▶ 운영자 확인 층 반영";   "$PY" scripts/qa/floor_confirm_test.py
  echo "▶ 사장님 홈페이지 생성기";   "$PY" scripts/qa/owner_page_test.py
  echo "▶ 사장님 접수·인증·발행 흐름";   "$PY" scripts/qa/owner_flow_test.py
fi
if on pad; then
  echo "▶ 던전 컨트롤러 조작";   "$PY" scripts/qa/dungeon_pad_test.py
fi
if on comfort; then
  echo "▶ 던전 편의 기능";   "$PY" scripts/qa/dungeon_comfort_test.py
  echo "▶ 던전 소리";   "$PY" scripts/qa/dungeon_sound_test.py
fi
if on view; then
  echo "▶ 던전 입구 표시·건물 비침";   "$PY" scripts/qa/dungeon_view_test.py
  echo "▶ 던전 말풍선";   "$PY" scripts/qa/dungeon_talk_test.py
  echo "▶ 지도 ↔ 네온 도시 오가기";   "$PY" scripts/qa/mode_link_test.py
fi
if on map; then
  echo "▶ 클릭·검색·토글";   "$PY" scripts/qa/func_test.py
  echo "▶ 층별 안내·출처 범례";   "$PY" scripts/qa/floor_test.py $OUT/floor
  echo "▶ 통합검색·필터·링크"; "$PY" scripts/qa/search_test.py $OUT/search
  echo "▶ 겉모습(셰이더·간판 상호)"; "$PY" scripts/qa/look_test.py
  echo "▶ GLB 내보내기";      "$PY" scripts/qa/export_test.py $OUT/export.glb
  echo "▶ 이름표·충전소 핀 정합"; "$PY" scripts/qa/pin_fit.py
  echo "▶ 차량·보행자 위치";   "$PY" scripts/qa/traffic_check.py
  node -e "require('gltf-validator').validateBytes(new Uint8Array(require('fs').readFileSync('$OUT/export.glb'))).then(r=>{console.log('glTF 검증 오류', r.issues.numErrors); if (r.issues.numErrors) process.exit(1)})"
fi
if on sim; then
  echo "▶ /sim 지을 자리가 건물·도로·물과 안 겹치는지";   "$PY" scripts/qa/lots_test.py
  echo "▶ /sim 첫 과제 한 판·계획·연말·놀이·휴대폰(토막을 나란히)";   "$PY" scripts/qa/sim_test.py $OUT/sim
  echo "▶ /sim 혼자 끝까지 해 보기";   "$PY" scripts/qa/sim_play.py
fi
echo "통과"
