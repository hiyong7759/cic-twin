# cic-twin — 충북혁신도시 디지털트윈

> Chungbuk Innovation City (CIC) 3D digital twin built from Korean public open data. Code: MIT. Map data is not included — build it with your own API keys (see CONTRIBUTING.md).

충북혁신도시(진천 덕산읍·음성 맹동면 일대 10.7㎢)를 공공 공간데이터로 재구성한 three.js 3D 웹뷰어.
항공사진은 쓰지 않고, 지적도·건물·도로 벡터 데이터로 바닥과 건물을 직접 그린다.

## 실행

```sh
./serve.sh            # http://localhost:8000  (web/ 폴더만 공개, 이 Mac 에서만 접속)
```

지도 데이터(`web/data/`)는 저장소에 없다(V-World 약관상 받은 데이터를 승낙 없이 저장·제공할 수 없음). 아래 "데이터 다시 만들기"로 각자 만든다. 참여 방법은 [CONTRIBUTING.md](CONTRIBUTING.md).

## 데이터 다시 만들기

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/python -m playwright install chromium
npm install
./setup-key.sh                 # V-World·공공데이터포털 인증키 입력 → .env (권한 600, git 제외)
./scripts/build_all.sh         # 수집 → 통합 → 바닥 페인팅 → web/data 생성
./scripts/build_all.sh --local # data/raw 가 있으면 가공만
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
web/            뷰어 (index.html·style.css, main.js 연결·루프, terrain·building-*·tiles·sky 장면, infopanel·search·filters·pins 화면 표시, traffic.js 차량·보행자·가로등, trees.js, floorguide.js 층별 안내)
scripts/scene/  build_scene.py 의 단계별 모듈 (지형·건물·업장·대장·인허가·실거래·시설·버스·공사 필지·보안등)
web/vendor/     three.js r170 (CDN 없이 동작)
scripts/        데이터 파이프라인 (common.py 영역 설정, geo.py 좌표계)
scripts/qa/     헤드리스 검수 (run_all.sh 일괄 실행, views.py 시점별 스크린샷)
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

코드와 문서는 [MIT](LICENSE). `web/vendor` 의 three.js 는 자체 MIT 라이선스를 따른다. 공공 자료는 각 기관의 이용조건을 따른다([docs/data-sources.md](docs/data-sources.md) D2). 지도에는 국토교통부 V-World, 공공데이터포털, © OpenStreetMap contributors 자료가 쓰인다.
