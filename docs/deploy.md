# 공개 배포 (Cloudflare) — 사용자 결정 2026-12-03 "권장대로 해"

## 구성
- 지도 화면: `scripts/package_web.py` 가 `web/` 에서 **허용 목록에 있는 파일만** `dist/site/` 에 담는다. `web/write`(사장님 작성 화면·개인 메일 설정·견본 사진)는 담지 않는다.
  보안 헤더(`dist/site/_headers`): CSP(외부 스크립트·액자 금지, index.html 안 스크립트는 해시로만), X-Frame-Options DENY, nosniff, Referrer-Policy.
- 실시간 자료 `/api/*`: `worker/index.js`(Durable Object 하나). 로컬 `scripts/serve.py`·`live.py` 와 응답 모양이 같다. 다른 점:
  - 외부 API 는 방문자 요청마다가 아니라 서버가 정해진 주기로 한 번만 부른다(날씨·대기 10분, 충전기 3분, 버스 위치 2분). 10분 동안 아무도 안 보면 멈춘다.
  - 접속한 곳(IP)마다 1분에 120번(버스 도착은 20번)까지. 넘으면 429.
  - 하루 호출 상한을 종류별로 따로: 날씨·대기 400, 충전기 900, 버스 위치 9,000, 버스 도착 9,000.
  - 버스 도착은 혁신도시 정류소(67곳)만, 버스 위치는 혁신도시를 지나는 노선(52개)만. 다른 정류소를 누르면 "실시간 도착은 혁신도시 정류소만"이라고 보인다.
  - 버스 위치 2분 주기로 하루 약 5,800번(TAGO 한도 10,000 안).

## 공개 주소
https://cic-twin.hiyong7759.workers.dev (2026-12-03 첫 배포, 사용자 "배포해")
- 배포 뒤 확인: 날씨·대기·버스 위치·충전소 응답, CSP·X-Frame-Options 헤더, `/write/config.json`·`/.env`·`/worker/index.js`·폴더 목록 모두 404.
- 배포 뒤 고친 것: 서버(Durable Object)가 쉬었다 켜지면 기억한 값이 사라지고, 충북 전체 충전기 자료가 20초를 넘겨 끊겨 충전소가 비던 것 → 마지막 값을 저장소에 두고 충전기 호출 제한 시간을 55초로. 이후 5번 연속 118곳.
- GitHub 에서 고쳐 자동 배포하는 방법은 README '로컬 없이 작업하기'.

## PR 미리 보기 (2026-12-03 사용자 "만들어")
- PR 을 열거나 새로 올리면 Actions 가 `npx wrangler@4.170.0 preview --name pr-<번호>` 로 **Worker Previews** 를 만들고 주소를 PR 댓글에 붙인다. PR 을 닫거나 합치면 `preview delete` 로 지운다.
- 미리 보기마다 Durable Object 저장 공간이 따로 생긴다 → 실시간 자료 캐시·하루 호출 상한·IP 제한이 공개 사이트와 섞이지 않는다. 다만 공공데이터포털 하루 한도는 같은 키를 나눠 쓴다(미리 보기도 10분 동안 아무도 안 보면 멈춤).
- 예전 방식 '버전 주소(versions upload --preview-alias)'는 쓰지 않는다: Durable Object 가 있는 Worker 에는 주소가 생기지 않고, 공개 사이트의 저장 공간을 같이 쓴다(Cloudflare 문서 "Do not use Version URLs for branch or pull request testing").
- 미리 보기는 공개 설정을 물려받지 않는다. 그래서 `wrangler.toml` 의 `[[previews.durable_objects.bindings]]` 에 LIVE 를 다시 적었고, 키는 `npx wrangler@4.170.0 preview base-config secret put DATA_GO_KR_KEY` 로 따로 넣었다(새 미리 보기부터 적용).
- wrangler 4.135 이상·Node 22 가 필요해서 Actions 에서만 4.170.0 을 따로 쓴다(사용자 Mac 은 Node 20 이라 package.json 은 4.86.0 그대로).
- 지워진 미리 보기 주소는 Cloudflare 기본 영어 화면 "Page not found"(404)가 뜬다 — 이것이 '지워짐' 표시다. 확인은 PR 화면의 Actions 'preview-delete' 성공 또는 그 주소의 404.
  지운 자리에 '끝났습니다 → 공개 사이트로' 안내 페이지를 다시 올리는 안은 쓰지 않는다(사용자 2026-12-03 "미리보기 는 삭제하는걸로하자").
- 2026-12-03 PR #1 로 확인: 미리 보기 생성·PR 댓글·지도/실시간 응답 → main 에 합친 뒤 preview-delete 성공, 주소 404, 공개 사이트 배포 성공.
- 2026-12-03 시험 미리 보기 `pr-test`: 지도 200, CSP·X-Frame-Options 헤더, `X-Robots-Tag: noindex`, `/write/config.json` 404, 날씨·대기·충전소·버스 위치 실제 응답. 확인 뒤 지움.

## 처음 한 번 (사람이 할 일)
1. Cloudflare 계정에 로그인: `npx wrangler login` (브라우저가 열린다)
2. 키 넣기: `npx wrangler secret put DATA_GO_KR_KEY` (공공데이터포털 키, 화면에 안 보이게 입력)

## 배포할 때마다
```sh
./scripts/build_all.sh            # 자료 새로 만들기(필요할 때)
SITE_URL=https://배포주소 npm run deploy   # 묶음 만들기 + 올리기. SITE_URL 은 공유 미리보기 그림(og:image) 주소에 쓴다
```
로컬 시험: `.dev.vars` 에 `DATA_GO_KR_KEY=...`(git 제외) 를 두고 `npm run dev:worker` → http://127.0.0.1:8787

## 확인한 것 (2026-12-03, wrangler dev)
- 네 경로 모두 실제 공공 API 로 응답(날씨·대기, 충전소 118곳, 버스 도착, 버스 위치). 혁신도시 밖 정류소·이상한 값은 404, 버스 도착 21번째 요청부터 429.
- 지도 화면이 CSP 위반 없이 뜨고 건물 정보창·출처 상자가 동작. `/write/config.json`·폴더 목록은 404.
- Node 20 이라 wrangler 는 4.86.0(Node 20 을 지원하는 마지막 판)으로 고정.
