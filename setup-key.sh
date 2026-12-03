#!/usr/bin/env bash
# API 키를 화면에 표시하지 않고 입력받아 .env 에 저장합니다.
# Enter 만 누르면 기존 값을 그대로 둡니다. (연관배열 같은 최신 셸 문법은 쓰지 않는다 — 맥 기본 bash 3.2 에서도 돌아야 해서)
ROOT=$(cd -- "$(dirname -- "$0")" && pwd) || exit 1
cd "$ROOT" || exit 1

old=""
[ -f .env ] && old=$(grep '^DATA_GO_KR_KEY=' .env | tail -1 | cut -d= -f2-)
state="없음"; [ -n "$old" ] && state="저장됨, Enter=유지"
read -rsp "공공데이터포털 인증키(Decoding) ($state): " val; echo
[ -n "$val" ] || val="$old"

# V-World 오픈API 는 더 쓰지 않는다(2026-12-03, docs/vworld-free.md) — V-World 자료는 로그인해 받은 다운로드 파일만 쓰므로 키를 묻지 않는다
[ -n "$val" ] || { echo "공공데이터포털 키가 없어 저장하지 않았습니다."; exit 1; }
umask 077
# 여기서 묻지 않는 값(메일 앱 비밀번호 등)도 지우지 않고 그대로 다시 쓴다
{
  printf 'DATA_GO_KR_KEY=%s\n' "$val"
  [ -f .env ] && grep -v '^[[:space:]]*#' .env | grep '=' | grep -v '^DATA_GO_KR_KEY=' | awk -F= '$2 != "" && !seen[$1]++'
} > .env.new
mv .env.new .env
chmod 600 .env
echo "저장 완료: $(pwd)/.env (권한 600)"
