#!/bin/bash
# 자료를 다시 만들 때 쓰는 중간 자료(data/raw 바로 아래 파일 전부 + data/cache 의 API 캐시)를 GitHub 의 raw-data 가지에 올린다.
# 왜: 클라우드 세션(Claude Code 웹·Codespaces)에는 data/raw 가 없어 필지·건물 자료를 들여다보거나, API 수집을 이어 돌리거나,
#     지도를 다시 만들(build_all.sh --local) 수 없다(사용자 2026-12-03 "권장만 올려" · "나머지 작은파일도 올려").
#     V-World 에 로그인해 받은 원본 zip(vworld_dl, 6GB, 100MB 넘는 파일 여럿)과 토지이음 원본(upis_dl)은 올리지 않고, 그것을 풀어 만든 결과만 올린다.
# 국가기본도·수치지형도에서 나온 파일(NGII 아래 목록)은 올리지 않는다: 공간정보관리법 제16조(기본측량성과 중 지도등의 국외 반출은 국토부 허가 필요)에
#     GitHub(해외 서버)에 두는 것이 걸리는지 국토지리정보원 답을 받기 전까지(사용자 2026-12-03 "일단 권장대로해"). 그래서 클라우드에서 지도 다시 만들기는 아직 안 된다.
# 개인정보: facility.json 의 AED 관리책임자 이름·휴대폰 칸(원본에서 가려진 값, 빌드에 안 씀)은 빼고 올린다. 나머지 전화는 기관·업장 대표번호다.
# 라이선스: V-World 다운로드 자료 CC BY, 공공데이터 공공누리·제한 없음, OSM ODbL, ESA WorldCover CC BY 4.0(docs/data-sources.md). 공개 저장소에 둘 수 있다.
# 사용: ./scripts/publish_raw_data.sh  (강제 덮어쓰기 없이 새 커밋을 쌓는다)   받기: ./scripts/get_raw_data.sh
set -e
cd "$(dirname "$0")/.."
MAIN=$PWD
# data/raw 바로 아래 파일 전부(폴더 vworld_dl·upis_dl 과 NGII 목록은 뺌) + 수집 스크립트가 이어 받는 데 쓰는 캐시(trees_px.json 은 쓰는 곳 없음)
NGII='/(ngii_buildings\.geojson|ngii_roads\.geojson|zones\.geojson|bridges\.json|buildings_merged\.geojson)$'   # buildings_merged 는 국가기본도 건물 외곽선을 품는다
FILES="$(find data/raw -maxdepth 1 -type f ! -name '.*' | sort | grep -vE "$NGII")
data/cache/bldrgst.json data/cache/aptunits.json data/cache/aptunits_hub.json data/cache/title_cache.json data/cache/hub_cache.json"
for f in $FILES; do [ -f "$f" ] || { echo "없는 파일: $f"; exit 1; }; done
PY=.venv/bin/python; [ -x "$PY" ] || PY=python3
WT=$(mktemp -d)
trap 'git -C "$MAIN" worktree remove --force "$WT" 2>/dev/null; rm -rf "${WT:?}"; git -C "$MAIN" branch -D raw-data-new >/dev/null 2>&1 || true' EXIT   # 처음 만들 때 쓴 임시 가지도 지운다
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
V-World 로그인 다운로드 원본 zip·토지이음 원본은 없다(용량·파일 크기 한도). 국가기본도·수치지형도에서 나온 파일(ngii_buildings·ngii_roads·zones·bridges·buildings_merged)은 국외 반출 규정 확인 전까지 두지 않는다. 출처·라이선스는 main 의 `docs/data-sources.md` 를 따른다.
`facility.json` 은 AED 관리책임자 이름·휴대폰 칸을 뺀 것이다.
MD
cd "$WT"
git add -A
if git diff --cached --quiet; then echo "바뀐 자료 없음"; exit 0; fi
HK=$(mktemp -d); printf '#!/bin/bash\n"%s"/tools/hooks/pre-commit-secrets.sh || exit 1\n' "$MAIN" > "$HK/pre-commit"; chmod +x "$HK/pre-commit"
git -c core.hooksPath="$HK" commit -q -m "data: 중간 자료 갱신 $(date '+%Y-%m-%d %H:%M') KST"
git push -q origin HEAD:refs/heads/raw-data
echo "raw-data 에 올림: $(git rev-parse --short HEAD)"
