# cic-twin — 충북혁신도시 디지털트윈

> Chungbuk Innovation City (CIC) 3D digital twin built from Korean public open data. Code: MIT. Live site: https://cic-twin.hiyong7759.workers.dev · Built map data is on the `site-data` branch.

충북혁신도시(진천 덕산읍·음성 맹동면 일대 10.7㎢)를 공공 공간데이터로 재구성한 three.js 3D 웹뷰어.
항공사진은 쓰지 않고, 지적도·건물·도로 벡터 데이터로 바닥과 건물을 직접 그린다.

공개 주소: **https://cic-twin.hiyong7759.workers.dev** (Cloudflare, 배포 구성은 [docs/deploy.md](docs/deploy.md))

## 실행

```sh
./scripts/get_site_data.sh   # 빌드된 지도 자료를 site-data 가지에서 받기(직접 만들려면 아래 '데이터 다시 만들기')
./serve.sh                   # http://localhost:8000  (web/ 폴더만 공개, 이 Mac 에서만 접속)
```

지도 데이터(`web/data/`)는 용량이 커서 main 가지에 없고, 빌드 결과를 `site-data` 가지에 따로 둔다. 참여 방법은 [CONTRIBUTING.md](CONTRIBUTING.md).

## 로컬 없이 작업하기 (GitHub 에서 고치고 바로 반영)

코드는 GitHub 어디서 고치든 `main` 에 올라오면 GitHub Actions(`.github/workflows/deploy.yml`)가 **검사 → site-data 자료 받기 → 배포 묶음 → Cloudflare 배포**를 한다(3분 안팎). 끌어오기 요청(PR)은 공개 사이트에 배포하지 않고, **PR 마다 미리 보기 주소**(`https://pr-<번호>-cic-twin.hiyong7759.workers.dev`)를 만들어 PR 댓글로 붙인다. 실시간 자료도 공개 사이트와 따로 돌고, PR 을 닫거나 합치면 지워진다.

| 어디서 | 어떻게 |
|---|---|
| GitHub 웹 편집 | 파일에서 연필(✏️) 또는 저장소 화면에서 `.` 키(github.dev) → main 에 커밋하면 배포 |
| GitHub Codespaces | Code → Codespaces → 만들기. 자동으로 자료를 받고 묶음을 만든다(`.devcontainer/`). `npm run dev:worker` → 8787 포트에서 미리 보기, `git push` 하면 배포 |
| Claude Code 웹·다른 컴퓨터 | 가지에서 작업해 PR 을 연다 → PR 댓글의 미리 보기 주소로 확인 → PR 을 main 에 합치면 배포. 컴퓨터 안 미리 보기는 `./scripts/get_site_data.sh && npm ci && npm run dev:worker` |

실행 스크립트(`.sh`)는 맥·리눅스 어디서나 bash 로 돈다. 뷰어를 띄우거나 검수(`./scripts/qa/run_all.sh`)까지 하려면 처음 한 번 `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/python -m playwright install chromium` 와 `npm ci` 를 한다.

처음 한 번 저장소에 넣을 설정(Settings → Secrets and variables → Actions):
| 종류 | 이름 | 값 |
|---|---|---|
| Secret | `CLOUDFLARE_API_TOKEN` | Cloudflare 대시보드 → My Profile → API Tokens → Create Token → 템플릿 "Edit Cloudflare Workers" |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 대시보드 Workers & Pages 오른쪽의 Account ID (또는 `npx wrangler whoami`) |
| Variable | `SITE_URL` | `https://cic-twin.hiyong7759.workers.dev` (공유 미리보기 그림 주소에 씀) |

- 공공데이터포털 키는 Cloudflare 쪽에 이미 들어 있다(`npx wrangler secret put DATA_GO_KR_KEY`, 인코딩·디코딩 어느 쪽이든 됨). GitHub 에는 넣지 않는다.
- PR 미리 보기용 키는 따로 한 번 넣어 두었다(`npx wrangler@4.170.0 preview base-config secret put DATA_GO_KR_KEY`, Node 22 필요). 키를 바꾸면 이것도 다시 넣는다 — 이미 있는 미리 보기에는 반영되지 않고 새 PR 부터 쓴다.
- 남의 저장소에서 온 PR(fork)에는 비밀값이 없어 미리 보기를 만들지 않는다. 미리 보기 주소는 누구나 열 수 있다(검색에는 안 잡힘).
- Codespaces 에서 실시간 자료까지 보려면 개인 설정 github.com/settings/codespaces 에 비밀 `DATA_GO_KR_KEY` 를 이 저장소용으로 등록한다(없으면 지도만 보인다).
- **로컬이 꼭 필요한 일은 자료 다시 만들기뿐이다**(V-World 로그인 다운로드 파일·하루 호출 한도·캐시가 이 컴퓨터에 있음). 만든 뒤 `./scripts/publish_site_data.sh` 로 site-data 에 올리면 Actions 가 다시 배포한다.
- 중간 자료(`data/raw` 바로 아래 파일 전부와 건축물대장 등 API 캐시)는 `raw-data` 가지에 있다. 클라우드에서 `./scripts/get_raw_data.sh` 로 받으면 들여다보기·API 수집 이어 돌리기가 된다(Mac 에서 `./scripts/publish_raw_data.sh` 로 올림). V-World 로그인 다운로드 원본 zip·토지이음 원본과, 국가기본도·수치지형도에서 나온 파일(건물·도로·읍면 경계·육교·합친 건물)은 올리지 않는다 — 공간정보관리법 제16조(지도의 국외 반출 허가)에 해외 서버(GitHub)에 두는 것이 걸리는지 국토지리정보원 답을 기다리는 중이라, 지도 다시 만들기는 아직 Mac 에서만 된다.
- 수동 배포(급할 때): `SITE_URL=https://cic-twin.hiyong7759.workers.dev npm run deploy` (wrangler 로그인 필요).

## 데이터 다시 만들기

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/python -m playwright install chromium
npm install
./setup-key.sh                 # 공공데이터포털 인증키 입력 → .env (권한 600, git 제외)
./scripts/build_all.sh         # 수집 → 통합 → 바닥 페인팅 → web/data 생성
./scripts/build_all.sh --local # data/raw 가 있으면 가공만
./scripts/publish_site_data.sh # 만든 자료를 site-data 가지에 올림 → 공개 사이트 자동 재배포
./scripts/publish_raw_data.sh  # 중간 자료를 raw-data 가지에 올림(클라우드 세션용, 배포 안 함)
```

| 단계 | 스크립트 | 출처 |
|---|---|---|
| 건물 외곽선·높이 | `fetch_dl` · `fetch_osm` → `merge_buildings` | V-World 다운로드 GIS건물통합정보·국토지리정보원 국가기본도 건물(CC BY), OpenStreetMap |
| 건축물대장·도로명주소·공동주택 호실 | `fetch_title` | 공공데이터포털 국토교통부 건축HUB 표제부·전유부 |
| 지적·도로·녹지 | `fetch_dl` | V-World 다운로드 연속지적도·국토지리정보원 국가기본도 차도중심선(CC BY), 토지이음 도시계획시설(제한 없음) |
| 지도 이름표 | `fetch_osm` → `make_pois` | OpenStreetMap 시설 이름 + 건물 이름(건축물대장·건물통합정보·국가기본도) |
| 업장 층·영업정보·개방시설 | `fetch_sangga` · `fetch_opendata` | 공공데이터포털(data.go.kr 키): 소상공인시장진흥공단 상가(상권)정보, 충청북도 음성군 일반음식점·미용실, 공공기관 공공자원 개방현황 |
| 층별 용도·호수 | `fetch_hub` | 공공데이터포털(data.go.kr 키): 국토교통부 건축HUB 건축물대장정보 서비스(표제부·층별개요·전유부) |
| 지형 | `fetch_terrain_imagery` · `fetch_outer` | AWS Terrarium DEM |
| 나무 위치 | `fetch_worldcover` → `make_trees` | ESA WorldCover 10m 나무(CC BY 4.0), OpenStreetMap 나무 |
| 바닥·나무 배치 | `paint_ground` | 지목별 색, 도로·차선·횡단보도·주차칸 |
| 웹 데이터 | `build_scene` | → `web/data/tiles/`(조각별 바닥·건물·도로·나무), `live.json`, `bus.json` |

쓰는 API·자료 목록과 분석: [docs/data-sources.md](docs/data-sources.md)

## 구조

```
web/            뷰어 (index.html·style.css, main.js 연결·루프, terrain·building-*·tiles·sky 장면, infopanel·search·filters·pins 화면 표시, traffic.js 차량 배치, drive.js 차 움직임(간격·교차로), walkers.js 보행자 움직임, cars.js 차 모양, people.js 행인 모양(몸 자료 people-body.js 는 scripts/build_people_body.py 가 만듦), trees.js, floorguide.js 층별 안내)
scripts/scene/  build_scene.py 의 단계별 모듈 (지형·건물·업장·대장·인허가·실거래·시설·버스·공사 필지·보안등)
web/vendor/     three.js r170 (CDN 없이 동작)
scripts/        데이터 파이프라인 (common.py 영역 설정, geo.py 좌표계)
scripts/qa/     헤드리스 검수 (run_all.sh 일괄 실행(뒤에 base·pad·comfort·view·map 을 붙이면 그 묶음만), views.py 시점별 스크린샷)
data/raw|cache  수집 원본·중간 결과 (git 제외)
```

좌표계: 1 = 1m, +X 동, -Z 북, Y = 고도 − 영역 최저고도. 원점 경위도는 `tiles/index.json` 의 `origin`.

## 검수

```sh
./serve.sh &  ./scripts/qa/run_all.sh
```

클릭·검색, 층별 안내·출처 범례, 통합검색·주소 링크, GLB 내보내기(glTF 검증), 차량·보행자 위치를 확인한다.
진행 기록과 알려진 한계는 `PROGRESS.md`.

## 라이선스

코드와 문서는 [MIT](LICENSE). `web/vendor` 의 three.js 는 자체 MIT 라이선스를 따른다. 행인의 몸은 Quaternius 'Universal Base Characters'(CC0)를 고쳐 만들었다. 공공 자료는 각 기관의 이용조건을 따른다([docs/data-sources.md](docs/data-sources.md) D2). 지도에는 국토교통부 V-World, 공공데이터포털, © OpenStreetMap contributors 자료가 쓰인다.
