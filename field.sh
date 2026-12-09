#!/usr/bin/env bash
# 현장 층 확인 화면 실행 (http://127.0.0.1:8002). 휴대폰은 ./field.sh vpn 으로 켜고 http://<VPN 주소>:8002 로 연다.
#   ./field.sh --demo : 연습(결과가 지도에 반영되지 않음).  비밀번호는 .env 의 FIELD_PASSWORD (없으면 여기서 입력받아 저장)
ROOT=$(cd -- "$(dirname -- "$0")" && pwd) || exit 1
. "$ROOT/scripts/lib.sh"
cd "$ROOT" || exit 1
if ! grep -q '^FIELD_PASSWORD=.' .env 2>/dev/null; then
  read -rsp "현장 화면 비밀번호를 정하세요(화면에 안 보임, 8자 이상, 공백 없이): " pw; echo
  case "$pw" in *[[:space:]]*) pw="" ;; esac
  [ "${#pw}" -ge 8 ] || { echo "8자 이상이고 공백이 없어야 합니다. 저장하지 않았습니다."; exit 1; }
  umask 077; printf '\nFIELD_PASSWORD=%s\n' "$pw" >> .env; chmod 600 .env; echo "저장 완료: .env (권한 600)"
fi
args=()
for a in "$@"; do
  if [ "$a" = "vpn" ]; then
    ip=$(vpn_ip)
    [ -z "$ip" ] && { echo "VPN 주소를 못 찾았습니다. OpenVPN 연결을 확인하세요."; exit 1; }
    export FIELD_VPN_IP="$ip"; echo "휴대폰 주소: http://$ip:8002"
  else args[${#args[@]}]="$a"; fi
done
exec "$(pick_python)" scripts/field.py ${args[@]+"${args[@]}"}
