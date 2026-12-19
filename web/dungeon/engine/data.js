// 규칙부가 쓰는 이름 짝 — 속성·몹 성질·균열 유형·부품 계열. 숫자는 없다(숫자는 data/coef.json, DG-08).
// 존재 이유: 설계 문서 표(KNW-02, KNW-07, RFT-06, GER-01, GER-03, GER-13)의 이름 짝을 한 곳에 둔다.

export const ATTRS = ['전기', '물', '열', '바이러스'];                 // KNW-02
// 건물 용도 → 속성(KNW-02 표)
export const USE_ATTR = { 상가: '전기', 주거: '물', 공장: '열', 업무: '바이러스', 공공: '바이러스', 교육: '바이러스' };
// 몹 성질과 잘 듣는 속성(KNW-07)
export const TRAITS = ['쇠 몸', '드러난 회로', '냉각 약함', '연결됨'];
export const TRAIT_ATTR = { '쇠 몸': '전기', '드러난 회로': '물', '냉각 약함': '열', '연결됨': '바이러스' };
// 상호작용 이름(KNW-07 「그 순간 … 상호작용 이름」, CBT-08)
export const REACT_NAME = { '쇠 몸': '전도!', '드러난 회로': '합선!', '냉각 약함': '과열!', '연결됨': '전파!' };
// 균열 유형: 가까운 건물 용도 → 유형·속성·몹 성질(RFT-06 표). 야생 오류는 섞임(null)
export const RIFT_TYPES = {
  상가: { name: '네온 시장', attr: '전기', trait: '쇠 몸' },
  공장: { name: '기계 구역', attr: '열', trait: '냉각 약함' },
  업무: { name: '데이터 회랑', attr: '바이러스', trait: '연결됨' },
  공공: { name: '데이터 회랑', attr: '바이러스', trait: '연결됨' },
  교육: { name: '아카이브', attr: '바이러스', trait: '연결됨' },
  주거: { name: '생활망', attr: '물', trait: '드러난 회로' },
  _: { name: '야생 오류', attr: null, trait: null },
};
// 개조 부품 칸(GER-01)과 계열(GER-03)
export const PARTS = ['arm', 'skin', 'nerve'];
export const PART_NAME = { arm: '팔', skin: '피부·골격', nerve: '신경' };
export const PART_BASE_KEY = { arm: '팔', skin: '피부·골격', nerve: '신경' };   // ger.base_power 의 이름
export const FAMILIES = ['날', '충격', '사출', '장치'];
// 몹 유형(CBT-02). 졸개 무리에 섞는 것과 엘리트·보스
export const MINION_TYPES = ['추격', '돌진', '원거리', '무리'];
// 보스 패턴(CBT-05) 가운데 이번 판에 넣은 것(벽은 아직 없음)
export const BOSS_PATTERNS = ['돌진', '탄막', '장판', '소환', '따라붙기'];
// 임시 스킬이 생기는 행동(SKL-02 행동 수치 이름, coef tables.skills 의 「생기는 행동」)
export const ACT_OF_SKILL = { '계열별 처치': (acts) => Math.max(0, ...FAMILIES.map((f) => acts['처치:' + f] || 0)), '걷기': (a) => a['걷기'] || 0, '피한 예고': (a) => a['피한 예고'] || 0, '버틴 피해': (a) => a['버틴 피해'] || 0 };
// 행동 수치 이름 → skl.act_unit 의 이름
export const ACT_UNIT_KEY = { '계열별 처치': '처치', '걷기': '걷기', '피한 예고': '피한 예고', '버틴 피해': '버틴 피해' };
// 싸움 공간 모양(RFT-05 「지형 모양 rft.arena_shapes 가지」): 기둥 [x, y, 반지름] 을 공간 반지름에 대한 비율로 적는다.
// 레벨 배치라서 계수 표가 아니라 여기 둔다. 가짓수는 rft.arena_shapes 까지만 쓴다
export const ARENA_SHAPES = [
  [],
  [[0.4, 0.4, 0.08], [-0.4, 0.4, 0.08], [0.4, -0.4, 0.08], [-0.4, -0.4, 0.08]],
  [[0, 0, 0.16]],
  [[0.55, 0, 0.06], [0.275, 0.476, 0.06], [-0.275, 0.476, 0.06], [-0.55, 0, 0.06], [-0.275, -0.476, 0.06], [0.275, -0.476, 0.06]],
];
// 몹 연구 2단계 「습성 한 줄」(KNW-06)
export const HABIT = { 추격: '곧장 다가온다', 돌진: '바닥에 줄을 그은 뒤 곧게 달려든다', 원거리: '멀리서 쏜다', 무리: '작고 많아 둘러싼다', 엘리트: '체력이 줄면 빨라진다' };
// 동네 사람들(세계관 worldview.md 「동네 사람들 — 상점·쉼터·소식」). 시작 자리 둘레에 임시로 세운다. 규칙 문서 밖이라 승인 대기
export const NPCS = [
  { id: 'npc_shop', name: '정비공 미로', role: '공방', line: '부품 갈아 끼우고 강화하는 건 여기서. 강화는 실패 안 해.' },
  { id: 'npc_rest', name: '쉼터지기 하랑', role: '쉼터', line: '앉았다 가. 체력이랑 물약 채워 줄게.' },
  { id: 'npc_news', name: '소식꾼 비토', role: '소식', line: '균열 소식? 들은 게 좀 있지.' },
];
