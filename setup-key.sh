#!/bin/zsh
# API 키를 화면에 표시하지 않고 입력받아 .env 에 저장합니다.
# 각 항목에서 Enter 만 누르면 기존 값을 그대로 둡니다.
cd "${0:A:h}" || exit 1

typeset -A cur done_
if [[ -f .env ]]; then
  while IFS='=' read -r k v; do [[ -n "$k" && "$k" != \#* ]] && cur[$k]="$v"; done < .env
fi

ask() {  # ask 변수명 설명
  local state="없음"; [[ -n "${cur[$1]}" ]] && state="저장됨, Enter=유지"
  local val; read -s "val?$2 ($state): "; echo
  [[ -n "$val" ]] && cur[$1]="$val"
}
ask DATA_GO_KR_KEY "공공데이터포털 인증키(Decoding)"

# V-World 오픈API 는 더 쓰지 않는다(2026-12-03, docs/vworld-free.md) — V-World 자료는 로그인해 받은 다운로드 파일만 쓰므로 키를 묻지 않는다
[[ -n "${cur[DATA_GO_KR_KEY]}" ]] || { echo "공공데이터포털 키가 없어 저장하지 않았습니다."; exit 1; }
umask 077
# 여기서 묻지 않는 값(메일 앱 비밀번호 등)도 지우지 않고 그대로 다시 쓴다
{ for k in DATA_GO_KR_KEY ${(ko)cur}; do [[ -n "${cur[$k]}" && -z "${done_[$k]}" ]] && { printf '%s=%s\n' "$k" "${cur[$k]}"; done_[$k]=1; }; done } > .env.new
mv .env.new .env
chmod 600 .env
echo "저장 완료: $(pwd)/.env (권한 600)"
