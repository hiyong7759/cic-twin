#!/bin/bash
# GitHub 의 raw-data 가지에서 중간 자료 11개를 받아 data/raw·data/cache 에 푼다.
# 왜: 클라우드 세션에서도 필지·건물 자료를 보고 API 수집(fetch_title 등)을 이어 돌리려고. 올리는 쪽은 scripts/publish_raw_data.sh
# 이미 있는 파일은 건드리지 않는다(사용자 Mac 의 더 새 자료를 덮지 않게). 덮어쓰려면 --force
set -e
cd "$(dirname "$0")/.."
git fetch -q --depth 1 origin raw-data
if [ "$1" = "--force" ]; then git archive FETCH_HEAD data | tar -x; else git archive FETCH_HEAD data | tar -xk 2>/dev/null || true; fi
echo "중간 자료 받음: $(git log -1 --format='%h %s' FETCH_HEAD)"
