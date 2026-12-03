#!/usr/bin/env bash
# 웹뷰어 실행 (http://localhost:8000). web/ 폴더만 공개하므로 .env 는 노출되지 않습니다.
# 캐시 없음(no-cache) 헤더로 수정된 JS·데이터를 브라우저가 바로 받습니다.
# ./serve.sh vpn : 지금 연결된 OpenVPN 주소(10.x)로도 열어, 회사 맥 등 VPN 안의 다른 기기가 http://<그 주소>:8000 으로 접속하게 합니다.
ROOT=$(cd -- "$(dirname -- "$0")" && pwd) || exit 1
. "$ROOT/scripts/lib.sh"
cd "$ROOT" || exit 1
if [ "$1" = "vpn" ]; then
  ip=$(vpn_ip)
  [ -z "$ip" ] && { echo "VPN 주소를 못 찾았습니다. OpenVPN 연결을 확인하세요."; exit 1; }
  export SERVE_EXTRA_HOSTS="$ip"
fi
exec "$(pick_python)" scripts/serve.py 8000
