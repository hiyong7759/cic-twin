# 참여 안내

충북혁신도시(Chungbuk Innovation City, CIC) 3D 디지털트윈에 참여해 주셔서 고맙습니다.
버그 제보·제안은 Issue 로, 코드 수정은 Pull Request 로 보내 주세요.

## 처음 실행하기

지도 데이터는 저장소에 없습니다. V-World 이용약관이 받은 데이터를 승낙 없이 저장·제공하지 못하게 해서,
각자 자기 인증키로 받아 만듭니다.

1. 인증키 두 개를 발급받습니다(무료).
   - V-World 오픈API: https://www.vworld.kr (개발키, 사용할 도메인에 `localhost` 등록)
   - 공공데이터포털: https://www.data.go.kr (일반 인증키. 쓰는 API 목록은 `docs/data-sources.md` 의 A3 — 각각 활용 신청 필요)
2. V-World 에 로그인해 '공간정보 다운로드'에서 충청북도 파일을 받아 `data/raw/vworld_dl/` 에 그대로 넣습니다(CC BY, 받을 목록은 `docs/vworld-free.md`·`scripts/fetch_dl.py` 머리말).
   토지이음(https://www.eum.go.kr) 정보마당 > 데이터개방 > 「(도시계획)시설정보」 SHP 최신 전국판을 받아, 안의 `KLIP_003_*_43000.zip`(충북)을
   `data/raw/upis_dl/x/43/` 에 풉니다(로그인 없이 활용 목적만 고르면 받아짐, 공공데이터포털 '이용허락범위 제한 없음').
   V-World 오픈API 는 받은 데이터를 저장할 수 없어 단계적으로 그만 쓰는 중입니다.
3. 설치와 데이터 만들기
   ```sh
   python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/python -m playwright install chromium
   npm install
   ./setup-key.sh            # 키 입력 → .env (git 제외)
   ./scripts/build_all.sh    # 수집 → 가공 → web/data 생성 (처음에는 오래 걸림)
   ./serve.sh                # http://localhost:8000
   ```

## 지켜 주세요

- **키·개인정보를 올리지 않습니다.** `.env`, 메일 주소, 개인 전화번호는 커밋하지 않습니다. 브라우저가 키를 쓰는 요청을 보내지 않게 합니다(실시간 자료는 `scripts/serve.py` 가 대신 받음).
- **받은 데이터와 항공사진은 올리지 않습니다.** `web/data/`, `data/raw/`, 항공사진이 들어간 캡처, 다른 사이트 화면 캡처는 `.gitignore` 에 있습니다.
- **항공사진을 바닥·건물 그림으로 쓰지 않습니다.** 바닥은 지적·도로·녹지 벡터로, 건물은 용도별 텍스처로 그립니다. 나무는 사진에서 실제로 있는 자리에만 둡니다.
- **글은 쉬운 한국어로**, 커밋 메시지는 무엇이 왜 달라지는지를 먼저 씁니다. 소스에는 그 화면·모듈이 왜 있는지 주석을 남깁니다.
- 뷰어를 고쳤으면 `./serve.sh` 를 띄운 상태에서 `./scripts/qa/run_all.sh` 를 통과시킵니다.

## 자료를 더하려면

새 API·자료를 쓰려면 `scripts/fetch_*.py` 를 더하고 `docs/data-sources.md` 에 이용조건과 함께 적어 주세요.
화면에 보이는 정보는 출처와 확인일을 같이 보여 줍니다.
