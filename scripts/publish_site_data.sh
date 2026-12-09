#!/usr/bin/env bash
# 빌드한 지도 자료(web/data)와 실시간 서버 목록(worker/gen/meta.json)을 GitHub 의 site-data 가지에 올린다.
# 왜: 원본 수집(V-World 다운로드 파일·API 키·하루 한도)은 이 컴퓨터에서만 되지만, 화면 코드는 GitHub(웹 편집·Codespaces·Claude Code 웹)에서
#     고쳐도 바로 배포되게 하려고 — GitHub Actions 가 이 가지의 자료와 main 의 코드를 합쳐 배포한다(.github/workflows/deploy.yml).
# 자료는 모두 허용 라이선스(CC BY·공공누리·제한 없음·ODbL)라 공개 저장소에 둘 수 있다(V-World 오픈API 자료는 2026-12-03 부터 없음).
# 사용: ./scripts/build_all.sh 뒤에 ./scripts/publish_site_data.sh  (강제 덮어쓰기 없이 새 커밋을 쌓는다)
set -e
ROOT=$(cd -- "$(dirname -- "$0")/.." && pwd)
. "$ROOT/scripts/lib.sh"
cd "$ROOT"
MAIN=$PWD
PY=$(pick_python)
[ -f web/data/tiles/index.json ] || [ -f web/data/index.json ] || { echo "web/data 가 없습니다: ./scripts/build_all.sh 먼저"; exit 1; }
"$PY" -W ignore scripts/package_web.py >/dev/null      # worker/gen/meta.json 을 최신으로
WT=$(mktemp -d)
trap 'git worktree remove --force "$WT" 2>/dev/null; rm -rf "$WT"' EXIT
if git ls-remote --exit-code --heads origin site-data >/dev/null; then
  git fetch -q origin site-data
  git worktree add -q "$WT" origin/site-data --detach
else
  git worktree add -q --detach "$WT" && (cd "$WT" && git checkout -q --orphan site-data-new && git rm -rq --cached . && git clean -fdxq)
fi
rsync -a --delete --exclude '*.tmp' --exclude 'tiles.new' --exclude 'tiles.old' web/data/ "$WT/web-data/"
cp worker/gen/meta.json "$WT/worker-meta.json"
# GitHub 는 push 된 가지에 있는 워크플로 파일로 실행하므로, 자료가 올라왔을 때도 배포되게 main 의 배포 워크플로를 같이 둔다(실행은 main 코드로)
mkdir -p "$WT/.github/workflows" && cp .github/workflows/deploy.yml "$WT/.github/workflows/deploy.yml"
cat > "$WT/README.md" <<'MD'
# site-data — 빌드된 지도 자료 (자동 생성, 직접 고치지 않음)
main 가지의 `scripts/publish_site_data.sh` 가 올린다. `web-data/` = `web/data/`, `worker-meta.json` = `worker/gen/meta.json`.
출처·라이선스는 main 의 `docs/data-sources.md` 와 지도 안 '자료 출처와 안내'를 따른다.
MD
cd "$WT"
git add -A
if git diff --cached --quiet; then echo "바뀐 자료 없음"; exit 0; fi
# 비밀값 검사 훅(tools/hooks/pre-commit-secrets.sh)은 자료 가지에 없으므로 main 쪽 스크립트를 절대 경로로 그대로 돌린다(건너뛰지 않음)
HK=$(mktemp -d); printf '#!/bin/bash\n"%s"/tools/hooks/pre-commit-secrets.sh || exit 1\n' "$MAIN" > "$HK/pre-commit"; chmod +x "$HK/pre-commit"
git -c core.hooksPath="$HK" commit -q -m "data: 지도 자료 갱신 $(date '+%Y-%m-%d %H:%M') KST"
git push -q origin HEAD:refs/heads/site-data
echo "site-data 에 올림: $(git rev-parse --short HEAD)"
