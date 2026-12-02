#!/bin/zsh
# 관리자(승인) 화면 실행 (http://127.0.0.1:8001). 이 컴퓨터에서만 열린다. ./admin.sh --demo 는 예시 목록으로 연습.
cd "${0:A:h}" && exec python3 scripts/admin.py "$@"
