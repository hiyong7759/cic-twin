#!/bin/bash
# 자료를 다시 만들 때 쓰는 중간 자료 11개(data/raw·data/cache 일부)를 GitHub 의 raw-data 가지에 올린다.
# 왜: 클라우드 세션(Claude Code 웹·Codespaces)에는 data/raw 가 없어 필지·건물 자료를 들여다보거나 건축물대장 수집(fetch_title)을 이어 돌릴 수 없다.
#     V-World 에 로그인해 받은 원본 zip(6GB, 100MB 넘는 파일 여럿)은 올리지 않고, 그 zip 을 풀어 만든 결과와 API 캐시만 올린다(사용자 2026-12-03 "권장만 올려").
# 개인정보: facility.json 의 AED 관리책임자 이름·휴대폰 칸(원본에서 가려진 값, 빌드에 안 씀)은 빼고 올린다. 나머지 전화는 기관·업장 대표번호다.
# 라이선스: V-World 다운로드 자료 CC BY, 공공데이터 공공누리·제한 없음, OSM ODbL(docs/data-sources.md). 공개 저장소에 둘 수 있다.
# 사용: ./scripts/publish_raw_data.sh  (강제 덮어쓰기 없이 새 커밋을 쌓는다)   받기: ./scripts/get_raw_data.sh
set -e
cd "$(dirname "$0")/.."
MAIN=$PWD
FILES="data/raw/parcels.geojson data/raw/bldginfo.geojson data/raw/ngii_buildings.geojson data/raw/osm_buildings.geojson
data/raw/sangga.json data/raw/buildings_merged.geojson data/raw/hub.json data/raw/facility.json
data/cache/bldrgst.json data/cache/aptunits.json data/cache/title_cache.json"
for f in $FILES; do [ -f "$f" ] || { echo "없는 파일: $f"; exit 1; }; done
PY=.venv/bin/python; [ -x "$PY" ] || PY=python3
WT=$(mktemp -d)
trap 'git worktree remove --force "$WT" 2>/dev/null; rm -rf "${WT:?}"' EXIT
if git ls-remote --exit-code --heads origin raw-data >/dev/null; then
  git fetch -q origin raw-data
  git worktree add -q "$WT" origin/raw-data --detach
else
  git worktree add -q --detach "$WT" && (cd "$WT" && git checkout -q --orphan raw-data-new && git rm -rq --cached . && git clean -fdxq)
fi
rm -rf "${WT:?}/data" && mkdir -p "$WT/data/raw" "$WT/data/cache"
for f in $FILES; do cp "$f" "$WT/$f"; done
"$PY" - "$WT/data/raw/facility.json" <<'PY'
import json, sys
p = sys.argv[1]; d = json.load(open(p)); n = 0
for v in d.values():
    for r in v.get("rows", []):
        for k in ("manager", "managerTel"):
            if k in r: del r[k]; n += 1
json.dump(d, open(p, "w"), ensure_ascii=False)
print("facility.json 관리책임자 칸 뺌:", n)
PY
cat > "$WT/README.md" <<'MD'
# raw-data — 자료 다시 만들기용 중간 자료 (자동 생성, 직접 고치지 않음)
main 가지의 `scripts/publish_raw_data.sh` 가 올리고, `scripts/get_raw_data.sh` 로 받는다. 폴더 구조는 main 의 `data/raw`·`data/cache` 와 같다.
V-World 로그인 다운로드 원본 zip 은 없다(용량·파일 크기 한도). 출처·라이선스는 main 의 `docs/data-sources.md` 를 따른다.
`facility.json` 은 AED 관리책임자 이름·휴대폰 칸을 뺀 것이다.
MD
cd "$WT"
git add -A
if git diff --cached --quiet; then echo "바뀐 자료 없음"; exit 0; fi
HK=$(mktemp -d); printf '#!/bin/bash\n"%s"/tools/hooks/pre-commit-secrets.sh || exit 1\n' "$MAIN" > "$HK/pre-commit"; chmod +x "$HK/pre-commit"
git -c core.hooksPath="$HK" commit -q -m "data: 중간 자료 갱신 $(date '+%Y-%m-%d %H:%M') KST"
git push -q origin HEAD:refs/heads/raw-data
echo "raw-data 에 올림: $(git rev-parse --short HEAD)"
