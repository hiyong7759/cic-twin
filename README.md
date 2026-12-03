# raw-data — 자료 다시 만들기용 중간 자료 (자동 생성, 직접 고치지 않음)
main 가지의 `scripts/publish_raw_data.sh` 가 올리고, `scripts/get_raw_data.sh` 로 받는다. 폴더 구조는 main 의 `data/raw`·`data/cache` 와 같다.
V-World 로그인 다운로드 원본 zip·토지이음 원본은 없다(용량·파일 크기 한도). 국가기본도·수치지형도에서 나온 파일(ngii_buildings·ngii_roads·zones·bridges·buildings_merged)은 국외 반출 규정 확인 전까지 두지 않는다. 출처·라이선스는 main 의 `docs/data-sources.md` 를 따른다.
`facility.json` 은 AED 관리책임자 이름·휴대폰 칸을 뺀 것이다.
