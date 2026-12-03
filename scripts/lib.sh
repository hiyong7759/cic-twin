# 모든 실행 스크립트가 같이 쓰는 토막. 맥(기본 bash 3.2)·리눅스(클라우드 세션·Codespaces·GitHub Actions)에서 똑같이 돌게 하려고 모았다.
# 쓰는 법: 스크립트 머리에서 ROOT 를 구하고 `. "$ROOT/scripts/lib.sh"` 로 불러온다(zsh 전용 문법은 쓰지 않는다).

# 파이썬 고르기: 가상환경이 있으면 그것, 없으면 시스템 python3 (클라우드에는 .venv 가 없을 수 있다)
pick_python() {
  if [ -x "$ROOT/.venv/bin/python" ]; then echo "$ROOT/.venv/bin/python"; else echo python3; fi
}

# 지금 연결된 VPN(10.x) 주소. 맥은 ifconfig 의 utun, 리눅스는 ip 명령을 본다. 못 찾으면 빈 문자열.
vpn_ip() {
  if command -v ifconfig >/dev/null 2>&1; then
    ifconfig 2>/dev/null | awk '/^[a-z0-9]+:/{u=($1 ~ /^utun/)} u&&/inet 10\./{print $2; exit}'
  elif command -v ip >/dev/null 2>&1; then
    ip -4 -o addr show 2>/dev/null | awk '$2 ~ /^(tun|utun|ppp)/ && $4 ~ /^10\./ {split($4,a,"/"); print a[1]; exit}'
  fi
}
