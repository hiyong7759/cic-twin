// 규칙부가 쓰는 이름 짝 — 속성·몹 성질·균열 유형·부품 계열. 숫자는 없다(숫자는 data/coef.json, DG-08).
// 존재 이유: 설계 문서 표(KNW-02, KNW-07, RFT-06, GER-01, GER-03, GER-13)의 이름 짝을 한 곳에 둔다.

export const ATTRS = ['전기', '물', '열', '바이러스'];                 // KNW-02
// 건물 용도 → 속성(KNW-02 표)
export const USE_ATTR = { 상가: '전기', 주거: '물', 공장: '열', 업무: '바이러스', 공공: '바이러스', 교육: '바이러스' };
// 몹 성질과 잘 듣는 속성(KNW-07)
export const TRAITS = ['쇠 몸', '드러난 회로', '냉각 약함', '연결됨'];
// 성질마다 잘 안 듣는 속성도 하나(CBT-12). 까닭은 상식이다: 쇳덩이에는 감염될 프로그램이 없고, 드러난 회로는 전기를 먹고 돌고, 뜨거운 몸은 물에 식고, 이어진 몸은 열을 나눠 식힌다
export const TRAIT_RESIST = { '쇠 몸': '바이러스', '드러난 회로': '전기', '냉각 약함': '물', '연결됨': '열' };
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
// 균열 안 배치(RFT-05). 입구 → 보스 길에서 무리·엘리트가 서는 자리를 길 길이에 대한 비율과 m 로 적는다.
// 레벨 배치라서 계수 표가 아니라 여기 둔다. 무리 수는 rft.groups, 한 변은 rft.zone_m
//   first~last: 첫 무리와 마지막 무리 자리(길 길이 비율), band: 그 비율에서 벗어나도 되는 폭, detour: 길에서 돌아가도 되는 길이,
//   elite: 엘리트가 보스에서 떨어진 길이, front: 「보스 앞에서 다시」 자리가 보스에서 떨어진 길이
export const RIFT_LAYOUT = { first: 0.2, last: 0.78, band: 0.06, detour: 24, elite: 15, front: 10 };
// 싸움터 건물 이름(CTY-08)과 90초 폭주에서 30초마다 섞이는 몹(RSH-02). 처음은 가까이 오는 몹만, 뒤로 갈수록 쏘고 달려드는 몹이 섞인다
export const PLACE_NAME = { rush: '90초 폭주' };
// 그 장소를 보는 시점(FLD-10): 'top' = 위에서(사방에서 많은 적이 몰려오는 곳), 'chase' = 뒤따라가기(그 밖). 건물에 들어갔다고 바뀌는 것이 아니라 장소의 컨셉으로 정한다
// (사용자 2026-12-23 "컨셉에 따라서 바뀌는 게 어떨까 … 많이 잡아야 되는 그런 장소에서는 탑뷰로 바뀌고, 아닌 곳에서는 굳이 바뀔 필요 없지 않나?"). 새 장소를 만들면 여기에 적는다
export const PLACE_VIEW = { rush: 'top' };
export const viewOf = (s) => (s?.mode === 'field' ? 'chase' : PLACE_VIEW[s?.run?.kind] || 'top');
export const RUSH_MIX = [{ 무리: 0.6, 추격: 0.4 }, { 무리: 0.42, 추격: 0.3, 원거리: 0.28 }, { 무리: 0.36, 추격: 0.24, 원거리: 0.2, 돌진: 0.2 }];   // 한 떼가 어떤 몹인지의 몫(한 떼는 모두 같은 몹)
// 몹 연구 2단계 「습성 한 줄」(KNW-06)
export const HABIT = { 추격: '갈 곳을 앞질러 옆에서 덮치고 지나간다', 돌진: '바닥에 줄을 그은 뒤 곧게 달려든다', 원거리: '거리를 두고 돌다가 멈춰 겨누고 쏜다', 무리: '떼로 뛰다 멈추다 하며 둘러싸고 한꺼번에 덤빈다', 엘리트: '체력이 줄면 빨라진다' };
// 동네 사람들(세계관 worldview.md 「동네 사람들 — 상점·쉼터·소식」). 시작 자리 둘레에 임시로 세운다. 규칙 문서 밖이라 승인 대기
export const NPCS = [
  { id: 'npc_shop', name: '정비공 미로', role: '공방', line: '부품 갈아 끼우고 강화하는 건 여기서. 강화는 실패 안 해.' },
  { id: 'npc_rest', name: '쉼터지기 하랑', role: '쉼터', line: '앉았다 가. 체력이랑 물약 채워 줄게.' },
  { id: 'npc_news', name: '소식꾼 비토', role: '소식', line: '어느 건물에 불이 켜졌는지 궁금해?' },
];
