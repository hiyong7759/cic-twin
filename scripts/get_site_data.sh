#!/bin/bash
# GitHub 의 site-data 가지에서 빌드된 지도 자료를 받아 web/data 와 worker/gen/meta.json 에 푼다.
# 왜: 원본 수집 없이(이 컴퓨터가 아닌 GitHub Actions·Codespaces 등에서) 화면을 띄우고 배포하려고. 올리는 쪽은 scripts/publish_site_data.sh
set -e
cd "$(dirname "$0")/.."
git fetch -q --depth 1 origin site-data
rm -rf web/data && mkdir -p web/data worker/gen
git archive FETCH_HEAD web-data | tar -x --strip-components=1 -C web/data
git show FETCH_HEAD:worker-meta.json > worker/gen/meta.json
echo "지도 자료 받음: $(git log -1 --format='%h %s' FETCH_HEAD)"
