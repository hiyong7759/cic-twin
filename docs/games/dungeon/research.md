# 핵앤슬래시 설계 — 다른 게임 선례 조사

> 2026-12-13. 처음 9갈래(R1~R9)를 조사하고 뒤에 R10~R16 을 더했다. 모두 웹 검색으로 조사했다. 이 환경은 게임 사이트 본문을 직접 열 수 없어(네트워크 제한) **검색 결과에 보인 요약·발췌**를 근거로 했다. 팬 위키·포럼 수치가 많으니 숫자는 다시 확인이 필요하다. 확인 못 한 것은 표에서 뺐다.

| 번호 | 갈래 | 우리 모듈 |
|---|---|---|
| R1 | 조사·탐색 보상 | FLD 조사, KNW |
| R2 | 해 보며 배우기 | KNW, SKL |
| R3 | 스킬이 생기는 방식·스킬 트리·시너지 | SKL |
| R4 | 몹 약점을 알게 하는 방식 | KNW, CBT |
| R5 | 조작·필드 몹·던전 길이·난도 맞추기·혼자/온라인 | FLD, RFT |
| R6 | 세계관·구역 정화·전체 고리·현실 지도 게임의 함정 | CTY, 전체 |
| R7 | 전투·몹·보스·죽음·보상·난도 | CBT, RFT |
| R8 | 장비·내구성·강화·재화·과금 | GER, DG-11 |
| R9 | 제보 보상과 외지 사람 | DG-12 |
| R10 | 장비 옵션·속성과 방어구 | GER |
| R11 | 직업 체계 | SKL |
| R12 | 시즌 | DG, CTY |
| R13 | 웹 게임 엔진 · 건물 안 처리 | DGE, FLD |
| R14 | 상성(속성 유불리)과 옵션 과다 비판 | GER, KNW |
| R15 | 상성을 납득시키는 방식 — 스타크래프트·롤·롤토체스·에이지·토탈 워·파이어 엠블렘 | GER, KNW, CBT |
| R16 | 상식으로 원소 상호작용 — 야숨·디비니티 | GER, KNW, CBT |
| R17 | 동료·서브 캐릭터 육성 — 경험치 나누기·장비 넘기기·동료 시너지 | `party-draft.md` |


## R1 조사·탐색 보상 — 최소는 보장, 질은 다르게

| 게임 | 구조 | 플레이어가 보는 것 | 효과·비판 | 출처 |
|---|---|---|---|---|
| 원신 상자 | 등급 4~5단계(평범·정교·진귀·화려). 원석 평범 0~2, 정교 2~5, 진귀 5~10, 화려 10. 진귀·화려는 퍼즐·여러 단계 과제를 끝냈을 때 | 상자 겉모습으로 등급이 먼저 보임 | 무엇을 열든 뭔가 나오고, 어려운 일일수록 좋은 상자 | gamepressure.com/genshin-impact/chests-are-they-renewing/zadb13 · hoyolab.com/article/199177 |
| 포켓몬 GO 포켓스톱 | 돌릴 때마다 아이템(표본 500회: 3개 78.4%, 6개 0.2%). 7일 연속이면 확정 보상 | 아이템이 튀어나옴, 연속 일수 | 하한 + 드문 대박 + 꾸준히 오면 확정 | mic.com/articles/166105 · serebii.net/pokemongo/pokestops.shtml |
| 젤다 BotW 코로그 | 900개, 쓸모는 441개까지. 다 모으면 농담 보상 | 숨은 곳마다 씨앗 1개 | 어디를 봐도 뭔가 있는 밀도가 탐험을 이끔. 상한 넘긴 보상은 무의미하다는 비판 | screenrant.com/zelda-breath-wild-korok-seeds-reward-collect-all/ |
| 젤다 TotK 상자 | 상자는 많은데 내용물이 평범 | 오래 찾은 상자에서 흔한 물건 | "많을수록 평범해진다"는 비판 | thegamer.com/the-legend-of-zelda-tears-of-the-kingdom-most-disappointing-chest-rewards/ |
| 디아블로 4 명성·릴리트 제단 | 작은 확정 보상(제단)을 쌓아 지역 단계 보상 | 지역 진행 막대 | 작은 확실한 보상의 누적 | icy-veins.com/d4/guides/renown |
| 운 보정(pity) 일반론 | 1% 를 100번 해도 한 번 나올 확률 약 63% → 실패할수록 확률↑ 또는 N회 확정 | 실패 횟수 | 체감 공정. "몰래 돕는다"고 느끼면 운이 운 같지 않다는 비판 | tentonhammer.com/articles/what-a-1-drop-rate-really-means-for-mmo-farmers.amp |


## R2 해 보며 배우기 — 반복이 깨달음이 되는 구조

| 게임 | 세는 것 → 열리는 것 | 보여주는 방식 | 평가 | 출처 |
|---|---|---|---|---|
| 몬스터 헌터 월드 | 몬스터별 연구 레벨(흔적·토벌·포획) → 약점 부위·속성 약점·내성이 차례로 열림 | 헌터 노트가 채워짐 | 싸울수록 "이 녀석은 불에 약하다"를 알게 됨 | primagames.com/tips/monster-hunter-world-how-find-monster-weaknesses |
| 포켓몬 레전드 아르세우스 | 종마다 과제(N마리 잡기, 기술 N번 보기) → 연구 레벨 10 | 도감에 과제·숫자 | 신선하다는 평과 "바쁜 일(노가다)" 비판이 같이 | serebii.net/legendsarceus/pokedexrank.shtml · trustedreviews.com/reviews/pokemon-legends-arceus |
| 하데스 / 하데스 II | 만나고 쓰러뜨릴수록 코덱스 문단이 열림 | 처치 수와 열리는 문단 | 반복 런에 이야기 조각이라는 보상 | trueachievements.com/game/Hades/walkthrough/3 |
| 스카이림 | 쓴 스킬의 경험치↑, 다음 레벨 필요량이 늘어남 | 스킬 막대 | 쓴 만큼 는다는 직관 | en.uesp.net/wiki/Skyrim:Leveling |
| 로맨싱 사가 번뜩임 | 기술을 쓰다가 확률로 새 기술을 깨달음. 강한 적일수록 어려운 기술. 리메이크는 깨달을 수 있는 기술에 전구 표시 | 전투 중 머리 위 전구 | 시리즈 상징. 리메이크 OpenCritic 82, 전투→성장 루프가 중독적이라는 평 | siliconera.com/how-to-unlock-glimmer-skills-in-romancing-saga-2-revenge-of-the-seven/ · opencritic.com/game/17509 |
| Kenshi | 맞으면 맷집↑ | 능력치 숫자 | 일부러 맞는 착취형 훈련이 생김 | kenshi.fandom.com/wiki/Toughness |


## R3 스킬이 생기는 방식·스킬 트리·두 가지를 합친 시너지

**행동이 쌓여 기술이 생기는 사례**
| 게임 | 방식 | 보임/숨김 | 평가 | 출처 |
|---|---|---|---|---|
| SaGa Frontier | 기술을 쓰다 확률로 새 기술이 번뜩임, 강한 적일수록 높음 | 확률 숨김 → 무작위로 느껴짐 | "운만은 아니지만 무작위가 분명" | screenrant.com/learn-new-arts-saga-frontier-remastered/ |
| 로맨싱 사가 2 리메이크 | 적 레벨이 기술 레벨과 같을 때 가장 높고(약 20%), 6단계 아래 적이면 0% | 번뜩일 수 있는 기술 옆 전구, 클수록 확률 높음 | 리메이크에서 보이게 바꿈. 약한 적만 잡아선 못 배움 | siliconera.com/how-to-unlock-glimmer-skills-in-romancing-saga-2-revenge-of-the-seven/ |
| 파이널 판타지 II | 쓸수록 오름, 맞으면 HP↑ | 범위가 안 보임 | "악용 가능하고 균형이 무너진" (GameSpot). 아군끼리 때리기 꼼수 | gamespot.com/reviews/final-fantasy-ii-anniversary-edition-review/1900-6176175/ |
| 스카이림 / 오블리비언 | 쓸 때마다 경험치 | 막대 | 반복 시전·제자리 점프 꼼수. 적이 캐릭터 레벨을 따라와 비전투 기술만 올린 사람이 더 고생 | gamerant.com/skyrim-best-easy-skills-level-fast/ · gamesradar.com/…oblivion-remastered-player-pours-15-000-points… |
| Kenshi | 맞을수록 맷집↑ | 보임 | 일부러 맞는 훈련이 퍼짐 | kenshi.fandom.com/wiki/Toughness |
| 뱀파이어 서바이버즈 / 발라트로 | 누적 조건을 채우면 캐릭터·무기·조커 해금 | 조건 문구와 진행도가 보임, 전설은 "?????" | 여러 판에 걸친 목표가 다시 하는 동기 | videogamer.com/guides/vampire-survivors-characters-and-unlock-requirements |

**성장 경로를 보여 주는 방식**
| 게임 | 보이는 것 | 평가 | 출처 |
|---|---|---|---|
| Path of Exile 1·2 | 노드 1,325개가 처음부터 다 보임 | "압도적", "선택 마비" | pathofexile.com/forum/view-thread/3596912 |
| 디아블로 4 | 처음엔 작은 트리 | 신규가 "무서운 화면"을 피하게 했지만 "너무 얕다" → 2026 확장에서 다시 만듦 | nme.com/news/diablo-4-skill-tree-rework-… · icy-veins.com/d4/news/diablo-4s-reworked-skill-trees-… |
| 하데스 2 | 해금 뒤 듀오 축복 조건을 볼 수 있음 | 초기엔 조건이 빡빡해 불만, 조건을 보게 된 뒤 좋아졌다는 반론 | primagames.com/tips/hades-what-are-duo-boons-how-get-duo-boons |
| 뱀파이어 서바이버즈 | 도감(Grimoire)에 발견한 진화식, 가진 재료 표시 | 결국 외부 가이드가 진화표를 퍼뜨림 | screenrant.com/vampire-survivors-where-to-unlock-grim-grimoire-guide/ |
| Brotato | 같은 종류 무기 세트 효과 | 게임이 개수를 세어 주지 않음 | brotato.wiki.spellsandguns.com/Weapon_class |

**두 가지를 합친 시너지**
| 게임 | 방식 | 발견·표시 | 출처 |
|---|---|---|---|
| 뱀파이어 서바이버즈 진화 | 최대 레벨 무기 + 정해진 보조 아이템 | 해 보며 발견 → 도감에 기록 | pcgamer.com/au/vampire-survivors-evolve-weapons-evolutions-guide |
| 하데스 듀오 축복 | 두 신 축복을 각각 가져야 후보, 조건을 채워도 확정은 아님 | 조건 보기는 해금 후 | primagames.com/gaming/hades-guide-legendary-heroic-duo-boons |
| PoE 보조 젬 | 태그가 맞는 스킬만 강화 | PoE1 은 안 맞아도 칸을 버림, PoE2 는 안 맞는 연결 자체를 막음 | poewiki.net/wiki/Support_Gem |


## R4 몹 약점을 알게 하는 방식

| 게임 | 실시간? | 아는 방법 | 화면 | 평가 | 출처 |
|---|---|---|---|---|---|
| 포켓몬(썬문·소드실드) | 턴제 | 만난 종이면 기술 고를 때 효과 표시 | "효과가 굉장함" | — | supercheats.com/pokemon-ultra-sun/walkthrough/in-battle-effectiveness |
| 옥토패스 트래블러 | 턴제 | 처음엔 "?", 그 속성으로 때리면 열림, 「분석」 | 약점 칸, 순서 고정이라 추리 가능 | 알아내는 재미 호평, 후반엔 노동이라는 비판 | kotaku.com/octopath-traveler-the-kotaku-review-1827537100 |
| 페르소나 5 스크램블 | 실시간 | 공격하며 자동 기록, 버튼 하나로 조회 | 스킬에 "WEAK" | — | thenerdstash.com/persona-5-strikers-guide-how-to-find-and-exploit-weaknesses/ |
| 몬스터 헌터 월드·라이즈 | 실시간 | 연구 레벨·첫 사냥 뒤 노트에 기록 | 약점 부위 주황 숫자, 내성 보라 | 정보는 메뉴, 순간 확인은 숫자 색 | shacknews.com/article/103045/monster-hunter-world-monster-weaknesses |
| FF XIII | 혼합 | 여러 번 싸워야 채워짐 | 정보 창 | 한 번에 여는 팬 모드 = 느린 공개 불만 | nexusmods.com/lightningreturnsfinalfantasy13/mods/38 |
| 원신 | 실시간 | 적 속성이 이름 옆에 늘 보임 | 아이콘 + 반응 효과 | — | library.keqingmains.com/combat-mechanics/enemy-mechanics/enemy-attributes |
| 젠레스 존 제로 | 실시간 | 출격 전 추천 속성 + 싸운 적은 기록 | 약점 숫자 흰 발광, 내성 회색 | 미리 보기 + 기록 + 숫자 색 | gamewith.net/zenless-zone-zero/46260 |
| 디아블로 4 | 실시간 | 「취약」 상태 | 체력 바 보라, 숫자 색 | 즉시 전달 | beebom.com/diablo-4-damage-colors-explained |
| PoE2 | 실시간 | 체력 바 아래 내성 아이콘 | 설명 없음 | "아이콘이 무슨 뜻이냐" → 외부 DB = 실패 사례 | pathofexile.com/forum/view-thread/3591299 |
- 숨기는 방식(물음표 칸·분석)은 턴제에 몰려 있고, 실시간 게임은 그 순간 숫자 색·아이콘으로 알리고 정보는 기록·메뉴로 준다. "턴제는 숨겨도 재밌고 실시간은 답답하다"를 직접 비교한 자료는 못 찾음.
- 반응이 없는 숨은 약점은 답답하고, 시행착오는 무슨 일이 일어나는지 보일 때만 재미있다는 개발자 의견(gamedesignskills.com/game-design/bad/).


## R5 조작·필드 몹·던전 길이·난이도·혼자/온라인

**조작**
| 게임 | 방식 | 평가 | 출처 |
|---|---|---|---|
| 브롤스타즈 | 이동 스틱 + 공격 스틱(끌면 조준, 탭하면 자동 조준) | 고정 스틱이 근육 기억에 유리하다는 권장(제3자) | newsweek.com/brawl-stars-update-landscape-controls-… |
| Archero | 움직이는 동안 공격 안 함, 멈추면 자동 공격 | "피하기 ↔ 멈춰 쏘기" 긴장이 재미 | gamedeveloper.com/design/finding-the-fun-archero-part-1---gameplay |
| 뱀파이어 서바이버즈 모바일 | 가상 스틱 이동만, 공격 자동 | "적 쪽으로 움직여야 조준된다"는 불만 | pocketgamer.com/vampire-survivors/review |
| 디아블로 이모탈 | 왼쪽 플로팅 이동 패드, 기본 공격은 가장 가까운 적 자동 조준 | 기본 공격 위주면 터치로 괜찮다는 평 | techradar.com/news/ive-played-diablo-immortal-… |
| 일반 | 플로팅 스틱은 닿은 자리에 생기고 화면을 덜 가림, 고정 스틱은 익숙해지는 장점 | 통제 연구는 못 찾음 | construct.net/en/tutorials/touch-stick-controllers-241 |

**필드 몹 — 알아채기·쫓기·포기**
| 게임 | 방식 | 출처 |
|---|---|---|
| WoW | 알아채는 반경 약 20야드(레벨 차이로 5~45), 끌려 나온 거리가 넘으면 자기 자리로 돌아가며 완전 회복 | warcraft.wiki.gg/wiki/Aggro_radius · warcraft.wiki.gg/wiki/leash |
| 젤다 BotW | 시각·소리로 알아챔, 많은 무리는 피하는 게 낫다고 안내 | ludo.guide/…/stealth-enemy-detection |
| 설계 일반 | 쫓는 거리를 "몹 자리 기준"으로 재야 같은 속도 도망을 영원히 쫓지 않음. 포기 신호를 줄 것 | gamedeveloper.com/design/run-away-escape-mechanics-in-rpg-s- |

**던전 길이와 죽음**
| 게임 | 방식 | 평가 | 출처 |
|---|---|---|---|
| BotW 사당 | 대개 10분 안 | 감독: 사당에 오래 있지 말고 필드에서 찾게 하려고 약 10분 | nichegamer.com/zelda-breath-of-the-wild-director-explains-… |
| PoE2 | 캠페인: 체크포인트 부활·손실 없음. 엔드게임 맵: 죽으면 쫓겨나고 경험치 10% 손실 | 개발사 "너무 가혹" 인정, 유지 | pcgamer.com/…path-of-exile-2-devs-acknowledge-the-endgame-is-too-severe… |
| 하데스 | 방 단위 런 | "모든 런이 의미 있어야" | gamesradar.com/…hades-2-director-challenges-roguelike-convention… |
| 디아블로 4 | 던전 안 죽음 → 입구에서 부활, 진행 유지 | 부활 지점이 멀다는 불만 | windowscentral.com/gaming/diablo-4-nightmare-dungeons |
| 모바일 세션 | 안드로이드 평균 약 17분, RPG 상위 13~22분(2019) | 자료가 오래됨 | statista.com/chart/31342/… · pocketgamer.biz/…/71692/… |

**던전 위치·난이도**
| 게임 | 방식 | 평가 | 출처 |
|---|---|---|---|
| 포켓몬 GO 레이드 | 고정 체육관에서만, 시간 제한 | 시간 제한으로 모이게 함 | pokemongo.fandom.com/wiki/Raid_Battle |
| 몬스터 헌터 나우 | 주변에 출현, 별 등급은 스토리 진행으로 열림, 사냥 75초 | "한 입 크기" 호평 + 깊이 부족 비판 | avclub.com/monster-hunter-now-review-1850904030 |
| 디아블로 4 | 적이 플레이어 레벨을 따라옴 | "강해지는 느낌이 없다" 비판 → 난이도 선택 방식으로 바꿈 | gamepressure.com/newsroom/diablo-4-level-scaling-changes-… · mein-mmo.de/en/… |
| 오블리비언 | 세계 전체가 플레이어 레벨을 따라 강해짐 | 원 개발자가 "실수" 인정 | videogamer.com/news/elder-scrolls-iv-oblivion-levelling-system-mistake-… |
| BotW | 숨은 점수로 적이 서서히 상위 종류로 바뀜 | 레벨 숫자 없이 강해짐 | zeldadungeon.net/wiki/World_Level |

**혼자/온라인**: 위치 기반 게임 제작사가 "멀티는 플레이어 수가 충분해야 돌아간다"며 싱글로 만든 사례(medium.com/@mads.haahr/…). 포켓몬 GO 는 출시 때 교환·대전 없이 시작해 나중에 붙임(gamedeveloper.com/design/how-did-i-pokemon-go-…).

## R6 세계관·구역 정화·전체 고리·현실 지도 게임의 함정

**폭력 없이 밝게 싸우는 표현**
| 게임 | 방식 | 왜 통하나 / 비판 | 출처 |
|---|---|---|---|
| 스플래툰 | 쓰러뜨린 수가 아니라 칠한 넓이로 승패 | 진행이 색으로 보임 | iwataasks.nintendo.com/interviews/wiiu/splatoon/0/2 |
| 포켓몬 | 죽지 않고 "기절" | 아이들이 죽음을 가볍게 여기지 않게(위키 인용, 원문 인터뷰 확인 못 함) | bulbapedia.bulbagarden.net/wiki/Faint |
| 록맨 에그제 | 전투는 네트 안에서만, 바이러스는 "삭제" | 현실과 전투 공간이 분리 | giantbomb.com/wiki/Games/Mega_Man_Battle_Network |
| 루이지 맨션 | 빛으로 기절시킨 뒤 청소기로 빨아들이는 2단계 | 줄다리기 같은 손맛 | en.wikipedia.org/wiki/Luigi%27s_Mansion |
| 파워워시 시뮬레이터 | 결과가 즉시 보이고, 남은 때를 강조, % 진행 | 스트레스 없는 즉각 보상, 오래 하면 지루하다는 평 | gamespot.com/reviews/powerwash-simulator-review-filthy-rich/1900-6417923/ |
| 커비 | 쉬운 겉모습, 도전 수준은 플레이어가 고름 | 귀여움 아래 깊이 | nbcnews.com/tech/tech-news/kirby-nintendo-invites-everyone-game-flna989003 |

**지도를 해방해 가는 진행**
| 게임 | 방식 | 평가 | 출처 |
|---|---|---|---|
| 유비소프트 탑·아이콘 | 탑에 오르면 할 일 아이콘이 쏟아짐 | "의미 없는 반복 수집", 체크리스트 피로 | gamingbolt.com/15-dumbest-video-game-mechanics/13 |
| BotW 탑 | 같은 기능인데 지도만 보여 주고 할 일 마커를 깔지 않음 | 반감이 적었다는 분석 | videogamer.com/features/why-dont-you-hate-the-towers-in-zelda-breath-of-the-wild |
| TotK 지하 빛뿌리 | 켜면 주변이 밝아지고 빠른 이동 지점 | 성과가 "어둠이 밝아짐"으로 보임 | zeldawiki.wiki/wiki/Lightroot |
| 고스트 오브 쓰시마 | 해방하면 그 지역 안개가 걷힘 | 연출로 보이는 진행 | segmentnext.com/2020/07/20/ghost-of-tsushima-mongol-territories |
| 디아블로 4 거점 | 정리하면 안전 지대가 되고 사람이 돌아옴 | 세계가 바뀌어 호평, 시즌마다 다시 모으는 데 피로 | ginx.tv/en/diablo-4/strongholds-rewards-explained · videogamer.com/news/diablo-4-renown-grinds |
| 원신 탐험 % | 상자·퍼즐로 지역 % | 너무 쉽게 차 의미가 없다는 비판 | gamerant.com/genshin-impact-fans-quality-of-life-improvement/ |

**고리와 한 판 길이**
| 게임 | 방식 | 근거 | 출처 |
|---|---|---|---|
| Archero | 이동은 사람, 사격은 자동. "멈춰야 쏜다" | 적당한 통제감, 멈춤 규칙은 호불호 | deconstructoroffun.com/blog/2019/8/9/why-archero-banked-25m-… |
| 뱀파이어 서바이버즈 | 한 판 15~30분, 판 사이 메타 성장 | 성장 보상 약 23초마다, "진행 0 인 판"이 없음 | jboger.substack.com/p/the-secret-sauce-of-vampire-survivors |
| Brotato | 웨이브 20초에서 60초까지, 보스 90초 | 아주 짧은 단위가 쌓임 | brotato.wiki.spellsandguns.com/Waves |
| 하데스 | 죽으면 집에서 이야기 진행 | "모든 판이 의미 있다" | gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-… |
| 디아블로 이모탈 | 던전 10~15분, 짧은 활동 1~5분 | 일일 숙제 강요·과금 반발 | pcgamer.com/diablo-immortal-microtransactions-have-sparked-a-brutal-backlash |

**현실 지도 + 게임의 함정**
| 게임 | 무슨 일 | 출처 |
|---|---|---|
| 포켓몬 GO | 2016-07 최고점에서 약 80% 감소, 추적 기능 제거가 계기로 지목 | theconversation.com/what-went-wrong-with-pokemon-go-… |
| 마인크래프트 어스 | 2021-06 종료, 돌아다니고 함께 하는 플레이가 팬데믹으로 어려워졌다는 공식 이유 | engadget.com/minecraft-earth-shutdown-june-30-181516498.html |
| 해리 포터 위저드 유나이트 | 2022-01 종료, 반복할 이유가 약했다는 추정 | gamespot.com/articles/harry-potter-wizards-unite-is-shutting-down/1100-6497637/ |
| 인그레스 | 포털이 도시에 몰려 시골은 할 게 부족(Niantic 인정) | engadget.com/2013/03/08/mmobility-googles-ingress-… |

## R7 전투·몹·보스·죽음·보상·난이도

**자동 공격·이동만 하는 전투의 깊이**
| 게임 | 방식 | 수치 | 반응 | 출처 |
|---|---|---|---|---|
| 뱀파이어 서바이버즈 | 방향만 입력, 깊이는 무기·패시브 조합과 진화 | 판당 15/20/30분 | 개발자: 운동하면서도 할 만큼 부담 없게 | en.wikipedia.org/wiki/Vampire_Survivors |
| Brotato | 20웨이브, 11~12·14~15웨이브 엘리트, 마지막 보스 | 돌진형 엘리트 2초마다 돌진(변이 후 1.3초), 체력이 줄면 행동이 바뀜 | — | brotato.wiki.spellsandguns.com/Rhino |
| Archero | 멈추면 공격, 일반 방 → 보상 방 → 보스 순환 | — | 초반이 쉬워 재미, 적이 늘수록 안전 공간이 줄어 난도↑ | easegame.com/blog/from-easy-dodging-to-no-escape-archero-difficulty-guide |
| 20 Minutes Till Dawn | 자동 조준 선택 | — | "무기 선택이 중요하게 느껴지지 않는다" 비판 | softpedia.com/reviews/games/pc/20-minutes-till-dawn-review-537336.shtml |
| Halls of Torment | 능력 자동 발동, 엘리트가 능력 두루마리를 떨굼 | 판당 25~30분, OpenCritic 84 | "디아블로와 서바이버즈의 결합" | pcgamer.com/games/action/halls-of-torment-review |

**보스**
| 게임·자료 | 방식 | 수치 | 출처 |
|---|---|---|---|
| 하데스 | 체력 절반에서 2단계, 새 패턴 추가 | — | gamerant.com/hades-theseus-asterius-guide/ |
| 디아블로 4 | 체력 바에 단계 표시 | 바닥색과 같은 예고에 불만 | icy-veins.com/d4/news/why-diablo-4s-tormented-lair-bosses-feel-off |
| 설계 글 | 예고 길이는 위험도에 비례, 비슷한 공격은 같은 시간 | 약한 공격 0.4~0.6초 | salt-and-steel.pages.dev/docs/15/boss-design |

**죽었을 때**
| 게임 | 방식 | 반응 | 출처 |
|---|---|---|---|
| 하데스 신 모드 | 피해 저항 20%, 죽을 때마다 +2%, 상한 80% | 쉬움 모드 대신 몇 대 더 맞으며 패턴을 배우게 함 | gamesradar.com/au/hades-god-mode-achievements/ · inverse.com/gaming/hades-god-mode-interview |
| 셀레스트 보조 모드 | 속도 감소·무적·건너뛰기 | 처음 이름 "치트 모드"와 표시 아이콘을 판단하는 느낌이라 없앰, 반응 압도적 긍정 | vice.com/en/article/celeste-assist-mode-change-and-accessibility |
| 디아블로 4 | 체크포인트 부활 + 장비 내구성 10% | 가벼운 벌칙 | primagames.com/gaming/what-happens-when-you-die-in-diablo-4-explained |
| PoE2 엔드게임 | 경험치 10% 손실 | "벌칙이 장기 재미를 해친다"는 공식 포럼 글 | pathofexile.com/forum/view-thread/3774790 |
| 다크 소울 | 소울을 떨궈 되돌아가야 함 | 반복 되돌아가기 비판과 긴장 옹호 | gamedeveloper.com/design/cutting-through-the-fog-of-dark-souls-part-one- |

**전투마다 주는 보상**
| 게임 | 방식 | 출처 |
|---|---|---|
| 디아블로 3 Loot 2.0 | 내 직업에 맞는 쪽을 우선(약 85%) — 적게, 쓸모 있게 | di.diablowiki.net/Smart_loot |
| 디아블로 3 운 보정 | 전설이 안 나온 시간이 길수록 확률↑(약 90분 목표) | diablowiki.net/Pity_timer |
| 디아블로 4 시즌 4 | 떨어지는 수를 크게 줄이고 하나하나의 영향을 키움, 강화 실패 없앰 | news.blizzard.com/en-us/article/24077223 |
| 뱀파이어 서바이버즈 | 엘리트·보스 상자에서 1/3/5개, 여는 긴장감 | pcgamer.com/uk/vampire-survivors-evolve-weapons-evolutions-guide |

**난도**
| 게임 | 방식 | 출처 |
|---|---|---|
| 하데스 Heat | 원하는 사람만 고르는 가혹 조건, 보상 있음 | kotaku.com/everything-you-need-to-know-about-hades-endgame-1845239105 |
| 디아블로 4 | 난도 단계를 고르고, 어려운 단계는 실력으로 열림 | wowhead.com/news=346346/new-difficulty-system-unveiled-diablo-4-patch-2-0-ptr |
| L4D AI Director | 숫자보다 긴장의 흐름을 배치 | gamedeveloper.com/design/the-discomfort-zone-… |


## R8 장비·내구성·강화·재화·과금

| 주제 | 게임 | 방식 | 반응 | 출처 |
|---|---|---|---|---|
| 무기와 스킬 | PoE2 | 스킬 젬이 무기 종류에 묶임 | 무기가 곧 빌드, 바꾸는 비용 큼 | poe2wiki.net/wiki/List_of_skill_gems_usable_with_swords |
| 무기와 스킬 | 디아블로 4 | 일부 스킬이 무기 종류를 요구 | "대부분 무관"은 근거 없음 | segmentnext.com/diablo-4/classes/rogue/skill-tree |
| 무기와 스킬 | 몬스터 헌터 | 무기 14종 = 동작 세트, 언제든 바꿈 | 무기 선택이 곧 직업 | mobalytics.gg/mhw/guides/choose-weapon |
| 무기와 스킬 | 하데스 | 무기마다 변형(Aspect) 4개 | 같은 무기를 다르게 씀 | gamerant.com/hades-interview-early-access-release-dlc-covid/ |
| 내구성 | 디아블로 3 | 죽으면 10%, 싸울 때도 닳음 | 수리비 반발 → 닳는 속도 절반, 수리비 인하 | di.diablowiki.net/Durability · pcgamer.com/diablo-3-patch-1-0-4-… |
| 내구성 | 디아블로 4 | 죽을 때 10, 0이면 능력치 꺼짐 | 죽을 때만인지 출처 엇갈림 | segmentnext.com/diablo-4-item-durability |
| 내구성 | BotW | 무기가 부서짐 | 실험 유도(개발자) vs "상자 보상에 관심이 없어진다" | gameinformer.com/b/features/archive/2017/05/16/opinion-why-breaking-weapons-… |
| 합성 | Archero | 같은 아이템 3개 → 한 등급 위, 확정 | 이해하기 쉬움 | allclash.com/archero-fusing-guide-… |
| 강화 | 디아블로 4 마스터워크 | 무작위 옵션 강화 | 반복·초기화·비용 불만 → 비용 인하 | dexerto.com/diablo/diablo-4-1-4-1-patch-notes-masterworking-improvements-2745106/ |
| 강화 | 로스트아크 재련 | 확률, 실패하면 기운이 쌓여 100% 면 확정 | "운에 전부", P2W 비판, 운영사 실수 인정 | nme.com/news/amazon-games-says-it-made-a-mistake-… |
| 강화 | 원신 성유물 | 겹겹이 무작위 | 오래된 불만 → 5.5 에서 일부 보장 | icy-veins.com/genshin-impact/news/massive-artifact-changes-in-genshin-5-5-… |
| 재화 | 원신 | 화폐 9종 안팎 | "추적할 화폐가 너무 많다" | pcgamer.com/genshin-impact-microtransactions |
| 재화 | 디아블로 4 시즌 4 | 아이템은 줄였지만 화폐는 과잉 | 기사 제목이 "화폐가 무성한데도 돌아왔다" | pcgamer.com/games/rpg/diablo-4-season-4-dragged-me-back-… |
| 재화 | 일반론 | 수리비는 화폐를 없애는 소모처, 고정 금액은 후반에 효과 없음, 비싸면 벌처럼 느껴짐 | — | en.wikipedia.org/wiki/Gold_sink |
| 과금 | PoE | 꾸미기·보관함 탭 | 대체로 P2W 아님, 보관함은 회색 지대 | sportskeeda.com/mmo/is-path-exile-pay-to-win-2023 |
| 과금 | Archero | 에너지(입장 제한)를 젬·광고로 충전 | "에너지 제도는 정신 건강에 나쁘다" 리뷰 | apps.apple.com/au/app/archero/id1453651052 |
| 과금 | 연구 | 77% 는 인앱 결제가 즐거움을 늘린다, 68% 는 P2W 싫음. 기본 편의를 팔거나 진행을 일부러 늦추면 문제 | — | gamedeveloper.com/business/survey-77-of-players-… · link.springer.com/article/10.1007/s10551-021-04970-6 |

## R9 제보 보상과 외지 사람

| 서비스·게임 | 기여 보상 | 문제·반응 | 출처 |
|---|---|---|---|
| Google 지역 가이드 | 점수·레벨·배지. 2015년 레벨4에 Drive 1TB | 2016년 100GB로 줄이고 이후 없어졌다는 글. 약관은 "재량, 예고 없이 변경". 점수용 행동·조작 비판 | support.google.com/maps/answer/6225851 · 9to5google.com/2016/07/07/… · searchengineland.com/good-guides-gone-bad-… |
| Niantic Wayfarer | 포켓몬 GO 레벨 35 이상 추천. 심사가 다수와 맞으면 "업그레이드"(내 추천 우선 처리). 게임 안 보상은 메달(외형) | 가짜 스톱·다중 계정 의심(포럼). 경고→유예→정지 제재 | community.wayfarer.nianticlabs.com/t/wayfarer-eligibility-level-change-for-pokemon-go/103848 · niantic.helpshift.com/hc/faq/4275-… |
| Waze 지도 편집자 | 돈 없음. 점수·등급, 등급이 오르면 편집 권한 | 자원봉사 공동체로 굴러감 | waze.com/discuss/t/your-rank-and-points/377943 |
| Foursquare Placemaker | 권한 단계, 정확할수록 투표 무게↑ | 시험 통과로 승급 | docs.foursquare.com/data-products/docs/become-a-placemaker |
| OpenStreetMap | 보상 없음 | 포켓몬 GO 플레이어가 출현을 늘리려 가짜 공원·해변을 넣음("지도 반달리즘" 논문) | community.openstreetmap.org/t/beware-of-fake-beaches-pokemon-go/112413 |

- 위치가 불평등이 된 사례: 가장 도시적인 카운티는 가장 시골 카운티보다 포켓스톱 밀도가 약 97배(CHI 2017, brenthecht.com/publications/chi17_geographyofpokemongo.pdf).
- 원격 참여를 줄였을 때 반발: 2023년 원격 레이드 패스 100→195코인, 하루 5회 제한 → 보이콧 제안, 시골·장애인 플레이어가 가장 크게 다침(pokemongo.com/news/remote-raid-passes-update-2023, gamesradar.com).
- 멀리서도 기여하는 길: Wayfarer 는 사는 곳이 아닌 "보너스 위치"를 심사할 수 있음(포럼).
- 한계: "게임 재화를 줘서 사기가 늘었다"를 직접 잰 연구는 못 찾음.

> 아래 R10~R13 은 2차 조사(2026-12-13). 각 갈래 안의 번호(1-3, A1 등)는 그 갈래 안에서만 쓴다.

## R10 장비 옵션·속성과 방어구

조사일 2026-12-13. 방법: WebSearch 결과 요약만 썼다. WebFetch 로 원문을 직접 열려 했으나 이 세션 네트워크에서 news.blizzard.com, wowhead.com, poewiki.net, brotato.wiki.spellsandguns.com 이 막혀 원문 확인은 못 했다. 그러므로 **아래 내용은 모두 검색 요약을 근거로 한 것**이다. 표시 규칙:
- (공식) 개발사 글·패치 노트가 출처로 잡힌 것, (위키) 커뮤니티 위키·공략, (의견) 포럼·리뷰 개인 의견.
- 출처끼리 수치가 엇갈리거나 확인이 안 된 수치는 뺐다. 시즌제 게임(D4·PoE2 등)은 이후 패치로 바뀌었을 수 있다.

---

### 1. 장비 옵션(affix)·속성은 어떻게 두나

| # | 게임 | 구조 | 플레이어가 보는 것 | 효과·비판 | 출처 |
|---|---|---|---|---|---|
| 1-1 | Path of Exile 1 | 등급별 옵션 수: 마법 = 접두 1 + 접미 1, 희귀 = 접두 최대 3 + 접미 최대 3(최대 6개). 옵션마다 단계(tier). 바닥 장비(base)마다 고정 옵션(implicit)이 따로 있음. 재굴림 수단이 많음: Chaos Orb(희귀 전체 재굴림), Alteration(마법 재굴림), Essence(옵션 하나 확정 + 나머지 재굴림), 제작대(정해진 옵션을 정해진 값으로 추가) | 아이템 한 개에 많게는 6줄 이상의 무작위 옵션, 옵션 단계는 보조 키로 확인 | 깊이는 최고 수준으로 평가되지만 신규 이용자가 배우는 데 오래 걸린다는 평이 일반적. 감독은 "복잡함보다 게임이 오래돼 쌓인 것이 진입 장벽"이라고 말함 (위키·인터뷰) | https://www.poewiki.net/wiki/Affix , https://www.sportskeeda.com/mmo/poe-crafting-guide , https://pcgamer.com/games/rpg/path-of-exiles-overwhelming-complexity-isnt-the-real-reason-new-players-pass-on-it-director-believes-i-think-that-poe-1s-being-such-an-old-game-is-in-itself-the-accessibility-problem |
| 1-2 | Path of Exile 2 | 마법 1+1, 희귀 3+3 유지. Alteration·Scouring 이 없어지고 Chaos Orb 이 옵션 **하나만** 바꾸게 바뀜. 제작대 없음. Essence 는 옵션 하나 확정 | 위와 비슷. 쓸모없는 장비가 너무 많이 떨어져 아이템 필터(숨김)가 사실상 필수 | "쓰지도 않을 장비가 너무 많이 떨어진다, 필터가 필요하다는 것이 증거", "제작대가 없어져 운·거래 의존이 커졌다" 비판. 반대로 "PoE1보다 단순해 신규에게 낫다"는 의견도 있음 (의견) | https://www.poe2wiki.net/wiki/Rare , https://maxroll.gg/poe2/resources/path-of-exile-2-crafting-overview , https://web.poecdn.com/forum/view-thread/3861458 , https://www.pathofexile.com/forum/view-thread/3784720 |
| 1-3 | Diablo 3 (Loot 2.0, 2014) | 옵션을 1차(주 능력치) / 2차(보조)로 나눔. 희귀·전설은 1차 최대 4 + 2차 최대 2. "적게, 더 좋게(less is more)": 드롭 수를 줄이고 질을 올림. 직업에 맞는 옵션이 더 잘 붙는 Smart Loot(예: 마법사 모자에 힘 옵션이 안 붙게). Reaper of Souls 의 **마법부여(Enchanting)**: 옵션 **한 줄만** 골라 재굴림, 새 후보 2개 + 기존 값 중 하나를 고름. 1차는 1차로만, 2차는 2차로만 바뀜 | 줄 수가 적고, 쓸 옵션이 대체로 붙어 있음. 한 줄은 내가 고칠 수 있음 | 경매장 의존을 끊고 "주운 것을 쓰게" 만든 개편으로 평가 (공식 발언 인용 기사·위키) | https://di.diablowiki.net/Loot_2.0 , https://di.diablowiki.net/Smart_roll , https://forums.escapistmagazine.com/threads/263663 , https://www.gamedeveloper.com/design/blizzcon-2013-diablo-3-reaper-of-souls-ros-roundup-hots-preview |
| 1-4 | Diablo 4 출시판(2023) | 전설·고유 = 일반 옵션 4 + 전설/고유 효과 1. 조건부 옵션이 많음(예: "최근 ○○ 상태가 아니었던 적에게 치명타 피해 +x%") | 비슷비슷한 옵션 줄이 많아 장비 비교가 어려움 | "임의로 복잡하다(arbitrarily complex)", "옵션이 많아 헷갈리고 지루하다", "조건부 소수점 옵션은 체감되는 강화가 아니다" 비판 (의견·기사) | https://mein-mmo.de/en/why-does-the-game-insist-on-being-so-boring-items-frustrate-players-in-diablo-4,1087697/ , https://us.forums.blizzard.com/en/d4/t/items-need-a-complete-overhaul/85018 , https://www.wowhead.com/diablo-4/de/news/the-problems-with-itemization-in-diablo-4-336951 |
| 1-5 | Diablo 4 시즌 4 "Loot Reborn"(2024-05) | 옵션 수를 **전설 3, 희귀 2** 로 줄임. 몬스터 드롭량도 줄임. 담금질(Tempering): 설명서를 모아 대장장이에서 빌드 쪽 옵션을 추가(일반 장비 최대 2개, 횟수 제한 있음). 명품화(Masterworking): 기존 옵션을 단계적으로 강화. 상급 옵션(Greater Affix): 고대 전설·고유에만, 일반 옵션의 1.5배 | 줄이 적고 굵어짐. "내가 원하는 옵션을 붙이는" 경로가 생김 | "옵션 수를 줄여 더 단순하고 이해하기 쉬워졌다", "적지만 더 좋은 아이템", 리뷰들이 "지금까지 최고의 시즌"이라 평가 (공식·리뷰). 반대로 개편 전 PTR 단계에서 "프랑켄슈타인 같다"는 포럼 비판도 있었음 (의견). 이후 시즌 13 무렵 고유 아이템에 무작위 옵션이 붙자 "고유가 고유 같지 않다" 불만 (기사) | https://news.blizzard.com/en-us/article/24077223 , https://malaysia.news.yahoo.com/diablo-4-season-4-loot-reborn-review-super-fun-and-full-of-redemption-044510478.html , https://www.Gamespot.Com/articles/how-diablo-4-loot-reborn-update-will-make-its-items-and-players-more-powerful-than-ever/1100-6523061/ , https://mobalytics.gg/diablo-4/guides/season-4-returning-player-guide , https://us.forums.blizzard.com/en/d4/t/feedback-new-affix-system-ptrs4-frankensteins-monster-created/158909 , https://www.icy-veins.com/d4/news/frustration-grows-with-diablo-4s-random-affixes-on-unique-items/ |
| 1-6 | Last Epoch | 일반 장비 = 접두 2(주로 공격) + 접미 2(주로 방어·편의) = 4칸. 옵션 단계 T1~T7(높은 단계는 제작으로 못 만들고 드롭·특수 룬으로). 제작은 **결정적**: 원하는 옵션 조각(shard)을 골라 붙이거나 단계를 올림. 대신 장비마다 "단조 잠재력(Forging Potential)"이 있어 제작할 때마다 깎이고 0이 되면 더 못 고침 | 4줄 + 각 줄의 단계 숫자. 어떤 옵션을 올릴지 내가 고름 | "놀랄 만큼 결정적이고 이해하기 쉽다, 수십 종 희귀 화폐가 필요 없다", PoE 보다 학습 곡선이 완만하다는 평이 많음. 반대 의견("새롭지 않다", "결국 운") 도 일부 (리뷰·의견) | https://maxroll.gg/last-epoch/resources/beginner-crafting-guide , https://maxroll.gg/last-epoch/resources/gear-walkthrough , https://www.pcgamesn.com/last-epoch/review , https://gamegeeker.com/games/last-epoch/review?market=US |
| 1-7 | Grim Dawn | 바탕 장비에 접두 1 + 접미 1(마법/희귀 옵션 혼합 가능). 특정 몬스터만 떨어뜨리는 고정 능력 장비(Monster Infrequent)는 고정 바탕 능력 + 무작위 옵션. 장비와 별도로 '부품(component)·증강(augment)'을 슬롯에 끼워 저항 등 보충. 제작은 설계도 기반 | 옵션 2줄 + 끼우는 부품 1 + 증강 1. 색으로 종류 구분 | 저항 메우기를 부품으로 해결하게 한 구조. 커뮤니티는 GrimTools 같은 외부 DB 를 봐야 옵션 풀을 안다 (공식·포럼) | https://www.grimdawn.com/guide/items/the-hunt-for-loot , https://forums.crateentertainment.com/t/items-color-and-rarity-full-explanation/35245 |
| 1-8 | Torchlight Infinite (모바일+PC) | 일반 장비 최대 6옵션. 시즌 3에서 제작을 "원형 제작(옵션 4개 결정) + 표적 가공(나머지 2개)"으로 바꾸고, 종류가 여럿이던 재료(Ember)를 품질 단계 하나로 통합 | 옵션 고정(잠금)에 재료가 더 듦 | 개발 블로그가 "학습 곡선을 낮추고 제작을 단순화"하려고 재료 종류를 합쳤다고 밝힘 = 모바일·캐주얼층에서 제작 복잡도를 문제로 본 사례 (공식). 개편 후 평가는 검색으로 확인 못 함 | https://www.taptap.io/kr/post/5382819 , https://maxroll.gg/torchlight-infinite/resources/crafting-in-torchlight-infinite |
| 1-9 | 아처로(Archero 1) | 무기·갑옷·반지·펫 등. 등급 일반→우수→희귀→영웅→완벽 영웅→전설. 같은 장비 3개 합성으로 등급 상승. **등급이 오를 때 고정 능력이 열림**(영웅 등급에 추가 능력), 그 위 등급은 기본 수치만 오른다는 공략도 있음. 무작위 옵션 없음 | 장비마다 정해진 능력 몇 줄, 등급으로 열림 | 무작위 옵션이 없어 단순. 출처끼리 어느 등급까지 능력이 열리는지 엇갈림(검색 요약만으로 판단) | https://androidauthority.com/archero-equipment-weapon-armor-ring-pet-1087817 , https://www.allclash.com/archero-fusing-guide-how-to-get-legendary-equipment-fast/ |
| 1-10 | 아처로 2 | 같은 이름 장비 = 같은 공격 성향(연타·근접·폭발 등)을 미는 "세트". 장비 고유 패시브가 등급(희귀→영웅→전설→신화)마다 커지고, 핵심 패시브는 특정 등급에서 열림. 레벨업은 무기·반지류 = 공격력, 방어구류 = 최대 체력. 고급 합성으로 옵션 추가 | 무작위 옵션 대신 "이 장비는 연타형" 같은 고정 성격 | 무기에 맞는 패시브 장비를 고르라는 공략이 주류 → 장비가 빌드 방향을 정함. 핵심 패시브가 열리는 등급은 출처끼리 엇갈림 (위키·공략) | https://theriagames.com/archero-2/guides/gear , https://roonby.com/2024/12/13/archero-2-gear-weapon-set-explained/amp/ , https://www.pocketgamer.com/archero-2/advanced-fuse/ |
| 1-11 | Brotato | 장비 대신 무기(최대 6개) + 아이템(무제한). 무기는 **계열**(날붙이·둔기·총·원소 등)을 가지며 한 무기가 여러 계열일 수 있음. **같은 계열 무기 수(2~6)** 에 따라 계열 보너스(예: 원소 3개 +2 원소 피해 … 6개 +5). 아이템은 고정 수치(+방어, −체력 같은 장단점 동시), 무작위 옵션 없음. 능력치가 숨은 '태그'로도 쓰여 캐릭터에 맞는 아이템이 상점에 더 잘 뜸 | 상점에서 고정 효과 카드를 보고 삼. 계열 보너스는 무기 수로 계산 | 판마다 짧고 결정이 빨라 모바일에서도 잘 통함. 무작위 옵션 없이도 "계열 모으기"로 빌드가 갈림 (위키) | https://brotato.wiki.spellsandguns.com/Weapon_class , https://brotato.wiki.spellsandguns.com/Elemental , https://brotato.wiki.spellsandguns.com/Stats |
| 1-12 | Vampire Survivors | 장비 없음. 무기 6 + 패시브 6칸. 패시브(방어·최대 체력·회복 등)는 고정 효과이고, 대부분 **특정 무기를 진화시키는 재료** 역할 | 고정 효과 아이콘, 진화 조합표 | 옵션이 아니라 "조합(진화)"으로 깊이를 냄. 패시브 34종 대부분이 진화용이라는 공략 (위키) | https://rogueranker.com/vampire-survivors-passive-items/ , https://www.gamespot.com/articles/vampire-survivors-how-to-evolve-weapons/1100-6508815/ |
| 1-13 | Death Must Die (서바이버류 + ARPG 장비) | 서바이버 게임에 디아블로식 드롭을 넣음. 등급 5단계, 등급이 높을수록 효과 수가 많고 강함. 고유 장비는 보스 드롭, 중복 불가 | 판 중 떨어진 장비를 칸에 끼움 | 서바이버류인데 메타 성장의 대부분이 장비 드롭으로 묶인 점이 특이하다는 평. 등급별 옵션 개수는 확인 못 함 (공략) | https://gamesfuze.com/guides/death-must-die-complete-loot-guide/ |
| 1-14 | 원신 성유물 | 주옵 1(부위에 따라 고정 또는 무작위) + 부옵 3~4. 4레벨마다 부옵 하나가 무작위로 오르고 오르는 양도 무작위. 세트 효과 | 세트 → 주옵 → 부옵 → 강화 결과까지 4겹 운 | 원하는 4부옵 확률이 약 0.018% 라는 계산, 수개월 파밍. "운 줄여 달라"는 요구가 반복 → 5.5 에서 '정화의 영약'(원하는 부옵이 최소 2회 오르게 보장)을 넣음 (기사·공식 반영) | https://gamerant.com/genshin-impact-players-want-less-rng-artifact-farming/ , https://www.hoyolab.com/article/1400520 , https://www.gamesradar.com/au/games/open-world/genshin-impact-announces-a-huge-change-for-update-5-5-your-custom-made-artifacts-cant-be-absolute-trash-anymore-so-hold-onto-your-sanctifying-elixirs/ |
| 1-15 | 로스트아크 | 장신구(목걸이·귀걸이·반지)에 각인 2 + 감소 각인 1. 어빌리티 스톤은 '세공'(성공 확률이 성공하면 내려가고 실패하면 올라감, 상한 75%)으로 각인 포인트를 얻음. 팔찌는 무작위 능력 최대 5개, 재굴림 횟수 제한, 잠긴 줄 있음 | 각인 조합표 + 확률 세공 화면 | 세공은 운 요소가 크다는 설명이 공통. 버전·지역마다 세부 수치가 달라 검색만으로 확정 못 함 (위키·공략) | https://maxroll.gg/lost-ark/resources/ability-stone-system-guide , https://maxroll.gg/lost-ark/resources/bracelet-system-guide |
| 1-16 | Diablo Immortal (모바일) | 출시 전 "세트 아이템 없음, 전설 능력은 주 슬롯에만, 보조 슬롯은 희귀까지"로 단순화를 내세움. 이후 세트 아이템을 넣고 드롭 보장을 추가 | 슬롯별 역할 분리 | 모바일용 단순화 시도였으나 결국 세트를 되돌림. 옵션 설계 자체에 대한 비판 자료는 못 찾음(검색 요약만으로 판단) (공식) | https://news.blizzard.com/en-us/article/23574266/itemization-in-diablo-immortal |

#### 1 정리
- 옵션 수는 줄이는 방향으로 수렴: D3 Loot 2.0 "적게, 더 좋게", D4 S4 "4 → 전설 3·희귀 2", Last Epoch 4칸. 6칸 이상(PoE·Torchlight)은 깊지만 진입 장벽·필터 필요 비판.
- 재굴림은 "전체 재굴림(운)"보다 "한 줄 고르기·결정적 제작"이 호평(D3 마법부여, Last Epoch, D4 담금질). 무한 반복을 막으려고 횟수 자원(단조 잠재력, 담금질 횟수)을 둔다.
- 캐주얼·모바일 쪽(아처로, Brotato, Vampire Survivors)은 무작위 옵션 없이 **등급으로 열리는 고정 능력**, **계열 개수 보너스**, **조합(진화)** 으로 깊이를 낸다.
- 운이 여러 겹이면(원신 4겹) 장기적으로 피로·불만이 커지고 결국 보장 장치를 넣게 된다.
- 조건부·소수점 옵션은 "체감 안 되는 줄"로 비판받음(D4 출시판).

---

### 2. 방어 방식이 빌드 방향을 가르는가

| # | 게임 | 구조 | 플레이어가 보는 것 | 효과·비판 | 출처 |
|---|---|---|---|---|---|
| 2-1 | Path of Exile 1·2 | 방어 핵심 3종: **방어도(Armour)** = 물리 타격 감소(큰 타격일수록 효율↓), **회피(Evasion)** = 확률로 안 맞음(PoE2 최대 95%), **에너지 보호막(ES)** = 체력 앞의 재생되는 보호막(피해 끊기면 다시 참). 방어구 바탕이 힘=방어도 / 민첩=회피 / 지능=ES, 두 가지 섞인 바탕도 있음. "모든 빌드가 1~2개를 쓴다" | 방어구 바탕 이름·요구 능력치만 보고 방향을 앎 | 방어 선택이 패시브 트리 위치·능력치·캐릭터 클래스까지 끌고 감. 극단 예: Chaos Inoculation(체력을 1로 고정, 카오스 면역) → 체력 대신 ES 만 쌓는 완전히 다른 빌드, 체력 물약 무용. 반대로 "PoE2 방어도는 약하다, 한 가지만 올려서는 안 단단하다"는 균형 비판 (위키·공략·의견) | https://maxroll.gg/poe2/getting-started/defence-guide , https://mobalytics.gg/poe-2/guides/defences-basics , https://maxroll.gg/poe/resources/defenses-and-defensive-layering , https://www.sportskeeda.com/mmo/path-exile-2-chaos-inoculation-explained , https://www.sportskeeda.com/mmo/why-build-armor-path-exile-2 , https://www.poe2wiki.net/wiki/List_of_body_armours |
| 2-2 | Diablo 4 | 출시~시즌 10: 방어도(물리) + 원소 저항(기본 상한 70%, 효과로 85%까지). 시즌 4에 방어도 상한을 쉽게 채우게 바꿈. **시즌 11(2025-12) 방어 대개편**: 방어도·저항을 체감 감소가 있는 '등급' 수치로, 방어도가 모든 피해에 적용, 물리 저항 신설, 고통 단계별 저항 감소 제거, 강화(Fortify)를 별도 체력층으로. 새 지표 **'인내(Toughness)'**: 모든 감소를 반영해 실제로 버틸 수 있는 피해량을 하나로 보여줌 | 출시판: 여러 저항 수치. 시즌 11 이후: '인내' 숫자 하나 + 마우스 올리면 피해 종류별 | 방어가 "상한 채우기 숙제"가 되는 문제를 여러 번 고침. '인내'는 "도움 되는 지표냐 숫자일 뿐이냐" 논쟁 기사 있음 (공식·기사) | https://www.icy-veins.com/d4/news/diablo-4s-biggest-defense-rework-ever-lands-in-season-11/ , https://icy-veins.com/d4/news/toughness-in-diablo-4-helpful-metric-or-just-a-number/ , https://news.blizzard.com/en-us/diablo4/24014289 , https://www.wowhead.com/diablo-4/ko/news/armor-redesigned-for-diablo-4-season-4-easy-to-reach-cap-339158 |
| 2-3 | Last Epoch | 저항(상한 75%, 상한 올리기 불가), 방어도(타격만, 지속 피해엔 무효), 회피(상한 85%, 지역 레벨 따라 효율 변화), 막기(피해를 없애지 않고 방어도 보너스), 인내(Endurance, 체력 낮을 때 감소 — 한 방 사망 방지), 수호(Ward, 체력 앞 보호층), 치명타 회피 | 여러 방어층 수치 | 방어층을 겹치는(layering) 설계. 회피·막기·치명타 회피는 효율 체감이 크다는 포럼 지적. "게임이 너무 어렵다면 저항부터 채워라" 류 기사 = 저항 상한 숙제가 신규에게 함정 (공략·기사) | https://maxroll.gg/last-epoch/resources/defenses-explained , https://icy-veins.com/last-epoch/resistances-and-mitigation , https://mein-mmo.de/en/last-epoch-resistenzen-erklaert,1097631 , https://forum.lastepoch.com/t/overhauling-defenses-in-last-epoch/25081/1 |
| 2-4 | Hades | 방어구 장비 없음. 주 방어는 **대시 중 무적**(조작 실력). 보조로 아테나 은총의 튕겨내기(Deflect), 대시 무적 연장, 죽음 저항(Death Defiance = 추가 목숨). '갓 모드'는 무적이 아니라 죽을 때마다 피해 저항이 조금씩 오르는 접근성 옵션 | 체력 + 남은 목숨 수. 방어 수치는 거의 없음 | 방어를 실력·움직임으로 옮긴 설계. 장갑 적(경직 불가) 앞에서 회피·튕겨내기가 중요해짐. 개발자(카사빈)가 갓 모드는 Hades 구조에 맞춘 것이라 다른 게임에 옮기기 어렵다고 말함. "방어 수치가 없다"는 설계 의도를 직접 밝힌 자료는 못 찾음(검색 요약만으로 판단) | https://hades.wiki.fextralife.com/Combat , https://www.pcgamer.com/hades-guide-tips-and-tricks , https://www.inverse.com/gaming/hades-god-mode-interview |
| 2-5 | Vampire Survivors | 방어 = 패시브 '방어(Armor)' 레벨당 받는 피해 −1(고정 감소), 최대 체력(Hollow Heart), 회복(Pummarola). 장비 없음 | 아이콘 레벨 | 단순하지만 고정 감소라 후반엔 약하다는 의견("사실상 쓸모없다", 포럼). 방어 패시브도 결국 무기 진화 재료로서 가치가 큼 (위키·의견) | https://rogueranker.com/vampire-survivors-passive-items/ , https://primagames.com/gaming/vampire-survivors-passive-item-guide , https://steamcommunity.com/app/1794680/discussions/0/3276942370876950888 |
| 2-6 | Brotato | 방어도: 받는 피해 비율 = 1 / (1 + 방어도/15) (체감 감소, 음수 방어도면 피해 증가). 회피: 상한 60%(일부 아이템·캐릭터는 70·90%). 최대 체력·회복·흡혈 별도. 무기 계열이 방어에도 영향(예: 둔기 = 방어도·체력↑ 속도↓ — 출처 간 차이 있음) | 능력치 화면의 수치와 % | "회피·속도보다 최대 체력·방어도가 더 믿을 만하다"는 공략. 공식 위키 수식이 있어 예측 가능. 수천 방어도에서도 맞았다는 일화(확인 안 됨) (위키·공략) | https://brotato.wiki.spellsandguns.com/Armor , https://brotato.wiki.spellsandguns.com/Dodge , https://www.gamepressure.com/newsroom/brotato-all-stats-harvesting-and-engineering-explained/z04b5e |
| 2-7 | Halls of Torment (서바이버류) | 장비 칸(투구·갑옷·장갑·신발 등)에 방어 성격: 막기(Block) 중심. 예: '엘프 신발' = **이동한 거리만큼 막기 확률 증가**, 판금 갑옷 = 고정 막기, 불꽃 껍질 = 막기 + 닿는 적 화상 | 장비마다 고정 효과 | "체력보다 막기를 올려라" 공략. 이동만 하는 조작에서 '움직임 = 방어'를 장비 효과로 준 사례 (공략, 출처 간 이름·수치 엇갈림) | https://dotesports.com/general/news/all-items-and-equipment-in-halls-of-torment , https://gamesradar.com/halls-of-torment-items-tier-list |
| 2-8 | 몬스터 헌터 (World·Rise·Wilds) | 방어구는 방어력 + 원소 내성 + **스킬**(공격 스킬 포함). 세트 효과(같은 몬스터 장비 n부위), 장식주 슬롯으로 스킬 조정, 부위 섞기 | 스킬 목록·레벨이 핵심, 방어 수치는 부차 | 방어구가 사실상 "스킬 장착 칸" → 공격 스킬 위주 메타("최선의 방어는 공격"). 그래도 가호(Divine Blessing)·회피 거리 등 방어 스킬이 추천되는 무기도 있음(랜스 등) (공략) | https://www.pcgamer.com/au/monster-hunter-world-armor-skills-guide/ , https://www.destructoid.com/best-offensive-skills-in-monter-hunter-wilds/ , https://deltiasgaming.com/?p=166067 |
| 2-9 | 엘든 링 | 장비 무게 비율로 구르기 종류가 바뀜: 30% 미만 가벼움(가장 멀리·무적 시간 김), 30~70% 보통, 70~100% 무거움(회복 동작 거의 2배, '뚱뚱 구르기'), 100% 초과면 구르기 불가. 무거운 갑옷 = 강인도·피해 흡수↑ | 무게 % 와 구르기 상태 | **방어를 올리면 움직임이 나빠지는** 명확한 교환. 가벼운 회피 빌드 vs 무거운 버티기 빌드로 갈림 (위키) | https://eldenring.wiki.gg/wiki/Equipment_Load , https://www.GameSpot.com/articles/avoid-the-elden-ring-fat-roll-early-heres-how-to-roll-quickly/1100-6501012/ |

#### 2 정리
- 방어 방식이 빌드를 가르는 대표 예는 PoE(방어도/회피/ES 가 능력치·트리·클래스까지 끌고 감)와 엘든 링(무게 ↔ 움직임). 이 둘은 "방어 종류마다 대가가 다르다"는 공통점이 있다.
- 방어 수치가 많고 상한이 있으면 "상한 채우기 숙제"가 된다(D4 저항, Last Epoch 저항 75%). D4 는 결국 '인내' 하나로 합쳐 보여주는 쪽으로 갔다.
- 방어 수치가 거의 없는 게임(Hades)은 조작 실력(대시 무적)이 방어를 대신한다. 이동만 조작하는 우리 게임엔 대시가 없으므로, Hades 식을 그대로 가져오면 방어 수단이 '피해 다니기'뿐이다.
- 서바이버류(VS·Brotato)는 방어를 단순 수치 몇 개로 두고, Brotato 는 체감 감소 수식·회피 상한으로 극단을 막는다. VS 의 고정 감소는 후반에 약하다는 의견이 있다.
- Halls of Torment 은 "움직인 거리만큼 막기" 같은 **이동과 묶인 방어**를 장비로 준다 — 이동만 조작하는 구조와 맞는 선례.

---

### 우리 설계에 줄 제안

1. 옵션은 넣되 적게: 등급 3단계에 맞춰 옵션 0/1/2줄(최대 2~3), 조건부·소수점 옵션은 빼고 굵은 옵션만 둔다(1-3, 1-5, 1-4, 1-6). 강화는 지금처럼 실패 없음 유지, 재굴림은 "한 줄만 골라 후보 2개 중 선택"(1-3)이나 결정적 제작(1-6)으로 하고, 운을 여러 겹 쌓지 않는다(1-14).
2. (당시 안, 뒤에 바뀜 — KNW-02 속성 넷·GER-13 속성 칩) '속성'은 따로 원소 체계를 만들지 말고 기존 **태그**(열·구조·흐름·연결·신호·전류)를 옵션으로 쓴다: 무기 옵션 = "○ 태그 스킬 강화", 방어 옵션 = "○ 태그 피해 감소". 스킬·몹 약점과 한 체계로 묶여 설명이 늘지 않는다(1-11 Brotato 의 숨은 태그, 1-10 아처로 2 의 장비 성향 — 검색 요약 근거).
3. 방어구는 없애지 말고 **방어 방식 3갈래**로 둔다: 막기(고정·체감 감소, Brotato 식 1/(1+A/k)), 피하기(확률, 상한 둠 — 이동 거리·속도에 따라 오름), 보호막(재생되는 체력 앞 층). 방어구 바탕이 갈래를 정해 빌드 방향을 가르게 한다(2-1, 2-6, 2-7).
4. 각 갈래에 대가를 붙인다: 무거운 막기형 = 이동 속도↓, 가벼운 피하기형 = 체력↓, 보호막형 = 끊기면 재생이 멈춤 — 이동만 하는 조작에서 이동 속도가 곧 실력이라 엘든 링 무게식 교환이 가장 직관적이다(2-9, 2-1).
5. 저항 상한 채우기 숙제는 만들지 않는다: 방어 수치는 화면에 "버틸 수 있는 양" 하나로 합쳐 보여주고 세부는 눌렀을 때만(2-2 D4 '인내', 2-3).
6. 장신구 칸은 수치보다 **규칙을 바꾸는 고정 능력**(고유 장비) 담당으로 두고, 무기 계열(날·충격·사출·장치)은 Brotato 처럼 "같은 계열 수"나 장신구와의 짝으로 추가 보너스를 주면 무작위 옵션 없이도 빌드가 갈린다(1-11, 1-9, 1-10, 1-12).

※ 위 내용은 모두 검색 요약을 근거로 했다(원문 직접 열람 못 함: news.blizzard.com·wowhead.com·poewiki.net·brotato 위키가 이 세션 네트워크에서 막힘). 수치를 설계에 쓰기 전에 원문 확인 권장.


## R11 직업 체계

조사일 2026-12-13. WebSearch 만 썼다.

### 읽기 전에 (출처 수준)

- WebFetch 는 이 세션 네트워크에서 막혀 원문을 열지 못했다(poewiki.net, grimdawn.com, nme.com, albionline.blogspot.com, tweaktown.com 모두 실패). **그래서 아래 모든 행은 검색 결과 요약만으로 정리한 것이다.** 표의 "근거" 칸 표시:
  - **요약**: 공식 사이트·주요 매체·위키를 검색 요약으로 확인.
  - **요약·커뮤니티**: 포럼·팬 위키·개인 글이 주 근거. 흐름은 맞지만 수치·문구는 틀릴 수 있다.
- 검색 요약끼리 수치가 어긋난 것은 칸 안에 적었다. 확인하지 못한 것(Titan Quest 1편 조합 이름 목록, 메이플스토리 현행 3·4차 전직 레벨, Last Epoch 개발자가 마스터리를 늦게 고르게 한 이유, Brotato 개발자의 설계 의도)은 넣지 않았다.
- 행 번호(예: [1-3])는 마지막 "제안"에서 근거로 쓴다.

---

### 1) 직업을 고르는 방식 / 직업 없는 방식 / 섞은 방식이 방향 감각에 주는 효과

| # | 게임 | 구조 | 플레이어가 보는 것 | 효과·비판 | 근거 | 출처 |
|---|---|---|---|---|---|---|
| 1-1 | Diablo 4 | 고정 직업. 직업마다 스킬 트리 | 처음에 직업을 고르고, 그 직업 트리만 본다 | 2022년 출시 전 인터뷰에서 Joe Piepiora 는 처음부터 넓게 열린 선택지를 주면 신규 플레이어가 이해할 맥락이 없어 "무서운 화면에서 빠져나가려고 아무 버튼이나 누를" 것이라 했고, 그래서 선택지를 "꽤 좁혀" 뒀다. 2026-04(Lord of Hatred) 에는 오히려 "전부 갈라지는" 트리로 바꿨다(초기 단순함 → 나중 깊이로 이동) | 요약 | https://www.nme.com/news/diablo-4-skill-tree-rework-will-help-new-players-avoid-a-scary-screen-3362395 , https://news.xbox.com/en-us/2026/04/22/diablo-4-skill-tree-overhaul/ , https://pcgamer.com/blizzard-overhauls-diablo-4-skill-system-to-enable-more-distinct-character-builds |
| 1-2 | Diablo 3 | 고정 직업. 스킬·룬이 레벨마다 하나 이상 열림(만렙 60까지) | 기본은 "안내 모드"(칸마다 넣을 수 있는 스킬 종류 제한). 옵션의 "선택 모드"를 켜면 아무 스킬이나 아무 칸에 | 덜 익숙한 사람을 위한 기본값 + 숙련자를 위한 옵션. 커뮤니티에선 "선택 모드가 기본이어야 하고 안내 모드는 튜토리얼로 불러야 한다"는 의견이 많았다 | 요약·커뮤니티 | https://di.diablowiki.net/EM , https://games.softpedia.com/blog/Use-Diablo-3-s-Elective-Mode-to-Equip-Any-Skills-You-Want-269828.shtml |
| 1-3 | Path of Exile 1 | 섞음. 직업 = 하나의 큰 패시브 트리에서의 **시작 위치**. 나중에 전직(Ascendancy) | 처음부터 1,325개 노드의 트리 전체가 보인다. 전직은 1~3막 시련 6개 → 첫 미궁(권장 레벨 약 33)에서 고른다. 전직 포인트는 미궁 4단계 통틀어 8점 | 방향은 "시작 위치 근처부터 퍼진다"로 생긴다. 비판: 트리가 처음 보기에 "압도적이고 어지럽다"는 글이 꾸준하다. 노드 숨기기·경로 강조·추천 빌드를 요구하는 제안이 나온다. 전직 되돌리기는 자료마다 다름(영구 / 미궁 제단에서 변경 가능) | 요약·커뮤니티 | https://maxroll.gg/poe/getting-started/passive-skill-tree-for-beginners , https://www.pathofexile.com/forum/view-thread/3596912 , https://maxroll.gg/poe/getting-started/labyrinth-guide , https://timesaver.gg/blog/poe-labyrinth-ascendancy-points-guide , https://pathofexile.fandom.com/wiki/Ascendancy_class |
| 1-4 | Path of Exile 2 | 1편과 같은 "시작 위치" 구조. 스킬 젬은 직업 제한이 없고 무기 종류·능력치 조건만 있다 | 2막의 시련(Trial of the Sekhemas)을 처음 깨면 전직을 고르고 2점을 받는다. 0.2.0f 패치 뒤로는 전직을 바꿀 수 있다(그 전 자료는 영구라고 함) | 한 기자는 처음엔 트리가 무서웠지만 "열린 세계형 캐릭터 만들기"로 여기니 좋아졌다고 썼다. 다른 글은 트리 화면이 "결정 마비"를 준다고 했다 | 요약 | https://maxroll.gg/poe2/getting-started/trials-of-ascendancy , https://pcgamer.com/games/rpg/path-of-exile-2-ascendancy-trial-of-the-sekhemas , https://game8.co/games/Path-of-Exile-2/archives/488772 , https://www.pcgamer.com/games/rpg/path-of-exile-2s-huge-passive-skill-tree-used-to-scare-me-but-now-ive-started-treating-it-as-open-world-character-creation-ive-fallen-in-love-with-the-whole-thing , https://thenerdstash.com/?p=694140 |
| 1-5 | Last Epoch | 섞음. 기본 직업 5개 → 각 3개 마스터리 중 1개 | 기본 직업 트리에 20점 이상 쓰고 + 캠페인의 마스터리 퀘스트(약 3~4장, 레벨 15~20, 약 3시간)를 하면 고를 수 있다. 고른 뒤 다른 마스터리 트리에도 점수를 넣을 수 있다 | 마스터리 선택은 영구(패시브 점수는 다시 배분 가능). 잠그기 전에 "시간의 끝" 지역을 나가 더 시험해 볼 수 있다. 개발자가 왜 늦게 고르게 했는지는 확인 못 함 | 요약 | https://maxroll.gg/last-epoch/resources/passives-and-skills , https://primagames.com/tips/how-to-unlock-mastery-in-last-epoch , https://upcomer.com/can-you-change-mastery-in-last-epoch , https://www.gameskinny.com/tips/how-character-masteries-work-in-last-epoch/ |
| 1-6 | Grim Dawn | 섞음. 마스터리 2개 조합 = 직업 | 레벨 2에 첫 마스터리, 레벨 10에 두 번째. 두 개의 조합으로 직업명이 붙는다(예: Soldier+Demolitionist = Commando) | 한 번 고르면 못 바꾼다. 첫 마스터리 막대를 거의 채운 뒤 두 번째를 넣으라는 조언이 있다(한쪽에 먼저 집중) | 요약·커뮤니티 | https://grimdawn.com/guide/character/masteries , https://forums.crateentertainment.com/t/grim-dawns-dual-class-system/94002 , https://progameguides.com/grim-dawn/best-classes-to-choose-in-grim-dawn/ |
| 1-7 | Titan Quest / Titan Quest 2 | 섞음. 마스터리 2개 | 레벨 2에 첫, 레벨 8에 두 번째. 1편은 기본 36조합 + 확장 9조합. 2편(앞서 해보기)은 Storm+Earth = Elementalist, Warfare+Earth = Battlemage 등 조합마다 이름 | 두 마스터리 스킬을 자유롭게 섞어 쓴다 | 요약 | https://www.gamespot.com/articles/titan-quest-updated-hands-on-the-masteries-of-titan-quest/1100-6152224/ , https://game8.co/games/Titan-Quest-2/archives/541495 |
| 1-8 | Albion Online | 직업 없음. **입는 장비가 곧 능력**. Destiny Board 로 성장 | 가죽 갑옷을 입고 싸우면 Destiny Board 의 가죽 갑옷 가지가 자라고, 더 높은 단계 가죽을 입을 수 있게 된다 | 설계 목표가 "분류·제약 없이 방향은 준다". 가지는 위로 갈수록 더 세분되고 요구량이 커져 특화가 생긴다. 이전 판은 너무 일직선이라는 플레이어 불만으로 바뀌었다 | 요약 | https://www.engadget.com/2014-06-04-albion-online-redefines-character-progression-through-the-destin.html , https://albionline.blogspot.com/2016/04/albion-online-classless-system-you-are.html , https://www.pcgamer.com/uk/how-i-became-the-leather-shoe-guy-in-albion-online |
| 1-9 | Final Fantasy XIV | 섞음. 손에 든 무기·도구 = 직업(Armoury 시스템) | 무기를 바꿔 들면 직업이 바뀐다(그 직업 시작 퀘스트를 했어야 함). 한 캐릭터가 모든 직업을 키운다 | 무기만 바꾸면 방어구가 벗겨지는 불편 → 장비 세트로 해결. 메뉴로 고르자는 요청도 있으나 "무기 = 직업" 원칙을 지키자는 쪽도 있다 | 요약 | https://na.finalfantasyxiv.com/a_realm_reborn/game/ , https://www.gameskinny.com/tips/how-to-switch-classes-in-ffxiv/ |
| 1-10 | Monster Hunter | 직업·레벨 없음. 무기 14종이 사실상 역할 | 언제든 무기를 바꾼다. Wilds 는 두 무기를 들고 사냥 중 교체, 훈련장에서 다 시험 | 방향은 "무기 하나를 익히는 것"에서 나온다. 초보용 무기 추천(한손검, 랜스) 가이드가 많다 | 요약 | https://kotaku.com/tips-for-playing-monster-hunter-4-ultimate-1686280419 , https://www.icy-veins.com/monster-hunter-wilds/beginner-overview |
| 1-11 | RuneScape | 직업 없음. 하는 행동의 기술이 오름(광석 캐면 채광) | 기술 목록과 레벨. 전투는 근접·원거리·마법 삼각 | 직업이 없어도 전투 삼각이 사실상 세 갈래 방향을 준다(위키도 전사·궁수·마법사로 부름) | 요약 | https://runescape.wiki/w/Combat_skills , https://oldschool.runescape.wiki/w/Combat_triangle |
| 1-12 | Ultima Online | 직업 없음. 사용 기반 성장(성공할 때 확률로 오름). 모든 기술 합계 상한 700(2013년부터 720) | 기술 목록 + 가장 높은 기술로 정해지는 칭호 | 합계 상한 때문에 모두 키울 수 없어 저절로 특화가 생긴다 | 요약 | https://uoguide.com/Skill_Cap , https://uo.com/wiki/ultima-online-wiki/player/stats/skills-stats-and-attributes/ |
| 1-13 | Oblivion → Skyrim | Oblivion: 처음에 직업(주요 기술) 선택. Skyrim: 직업 없음, 시작은 종족만 | Skyrim: 쓴 기술이 오르고 그게 레벨을 올린다. 초반 길가의 수호석 셋(전사·마법사·도적)이 해당 기술 성장 20% 빠르게 | Howard: Oblivion 에선 3시간쯤 하다 "기술을 잘못 골랐다"며 다시 시작하는 패턴이 있었고, Skyrim 은 "가장 많이 쓰는 기술로 직업이 만들어진다". 비판: 후반엔 모두 비슷한 만능 "반신"이 되고, 밸런스가 만능을 부추기며, 초반 의미 있는 선택이 적다 | 요약(Howard 발언은 2차 보도) / 비판은 요약·커뮤니티 | https://www.playstationlifestyle.net/?p=133817 , https://kotaku.com/the-next-elder-scrolls-has-new-combat-levelling-5728236 , https://en.uesp.net/wiki/Skyrim:Standing_Stone , https://www.sportskeeda.com/esports/5-biggest-issues-skyrim-and-5-mods-address-them , https://forums.nexusmods.com/topic/473746-skyrim-isnt-dumbed-down-purists-are/page/9 |
| 1-14 | Kenshi | 직업 없음. 하는 대로 오름. 맷집은 맞아서 오름 | 기술 수치 | 맷집 경험치는 받은 피해가 현재 맷집보다 클수록 크다(작으면 0.1배, 50 넘게 크면 6배). "일부러 맞기" 같은 훈련 놀이가 생긴다 | 요약·커뮤니티 | https://kenshi.fandom.com/wiki/Toughness , https://steamcommunity.com/app/233860/discussions/0/3780246249194097641 |
| 1-15 | Romancing SaGa(2편 리메이크 등) | 직업 대신 "번뜩임": 전투 중 그 무기 기술을 쓰다가 새 기술을 깨친다 | 번뜩일 확률이 전구 아이콘 밝기로 보인다. 캐릭터 16타입이 배울 수 있는 목록을 정한다 | 행동(무기 사용)이 곧 성장 경로. 무엇을 쓰면 무엇이 나오는지 표(차트)를 공개해 방향을 준다 | 요약·커뮤니티 | https://saga.fandom.com/wiki/Glimmer , https://www.siliconera.com/how-to-unlock-glimmer-skills-in-romancing-saga-2-revenge-of-the-seven/ |
| 1-16 | Elden Ring | 출신(직업) = 시작 능력치·장비뿐 | 처음에 출신을 고른다 | "어떤 출신이든 결국 어떤 빌드도 된다", 다만 초반에는 영향이 크다 | 요약 | https://twinfinite.net/guides/elden-ring-classes-guide-best-class-every-build-starting-origin/ , https://www.cbr.com/elden-ring-classes-ranked |
| 1-17 | Vampire Survivors | 캐릭터 = 시작 무기 + 패시브 하나 | 판 시작 전 캐릭터 선택 | 패시브가 시작 무기의 약점을 메우고, 일부는 초반에만 크다가 레벨이 오르면 사라진다 | 요약·커뮤니티 | https://tvtropes.org/pmwiki/pmwiki.php/Characters/VampireSurvivors |
| 1-18 | Archero | 영웅 = 기본 능력치 + 고유 능력(첫 영웅은 능력 없음). 스킬은 판 중 무작위 중 고르기 | 판 밖: 영웅·재능 / 판 안: 무작위 스킬 고르기 | 영구 성장(재능)과 판 중 선택을 나눴다 | 요약 | https://www.androidauthority.com/archero-guide-heroes-abilities-1086651 , https://progameguides.com/archero/archero-hero-tier-list/ |
| 1-19 | Brotato | 캐릭터 = 능력치·시작 무기 + 규칙 비틀기(예: 근접 무기 못 듦, 재료 50% 덜 떨굼) | 32명, 기본 5명, 나머지는 도전 달성으로 해금 | 캐릭터가 "이번 판에서 할 일"을 정해 줘 방향이 분명하다. 강함이 같지 않게 의도됨(커뮤니티 균형 모드 설명) | 요약·커뮤니티 | https://commonsensegamer.com/brotato-how-to-unlock-all-characters/ , https://www.gameskinny.com/?p=191825 , https://github.com/DarkTwinge/Brotato-BalanceMod |
| 1-20 | 메이플스토리(클래식 월드 자료) | 초보자로 시작 → 10레벨 1차 전직(전사·마법사·궁수·도적) → 30레벨 2차 전직(시험 후 세부 직업 선택) | 1~9레벨은 직업 없는 초보자 | 고르기 전에 게임을 먼저 해 본다. 현행 서버의 3·4차 전직 레벨은 확인 못 함 | 요약·커뮤니티 | https://meowdb.com/msclassic/ko/guides/beginners-guide-first-steps-in-maple-world , https://www.u4n.com/ko/news/maplestory-classic-world-first-and-second-job-advancement-guide.html |
| 1-21 | (설계 글) 직업 있음 vs 없음 | — | — | 직업은 선택지를 좁혀 마비를 줄이고 정체성을 준다. 직업 없음은 중간에 고쳐 갈 수 있지만, 모두가 조금씩 다 하고 아무도 뛰어나지 않게 될 위험. 비공식 실무자 의견 수준 | 요약·커뮤니티 | https://mud.co.uk/richard/edge3.htm , https://www.gamedeveloper.com/design/a-classy-clarification-of-class-systems-in-rpgs- , https://www.wayline.io/blog/rpg-class-homogenization |

#### 1) 정리
- 고정 직업(D3·D4)은 방향이 처음부터 분명하지만, 대신 회사가 "처음엔 좁게, 나중에 넓게"로 선택지 양을 조절한다(1-1, 1-2).
- 직업 없는 게임도 방향을 따로 준다: 장비 가지(1-8), 무기 종류(1-9, 1-10), 전투 삼각(1-11), 합계 상한(1-12), 수호석(1-13), 번뜩임 표(1-15).
- 직업 없음의 대표 비판은 "후반 만능화"와 "초반 선택이 의미 없음"(1-13, 1-21). 상한·특화 보상이 없으면 생긴다(1-12와 대비).
- 핵앤슬래시·생존류의 "캐릭터"는 직업이라기보다 시작 무기·규칙 하나(1-16~1-19). 가볍고, 다음 판에 바꿀 수 있다.

---

### 2) "행동으로 성장" 하고 뒤에 직업명·칭호를 붙이는 방식

| # | 게임 | 구조 | 플레이어가 보는 것 | 효과·비판 | 근거 | 출처 |
|---|---|---|---|---|---|---|
| 2-1 | Skyrim | 많이 쓴 기술로 "직업"이 저절로 만들어진다(Howard). 이름표는 따로 없다 | 기술 별자리와 레벨 | 직업명을 안 보여 주니 "나는 뭐다"가 약하다는 비판(1-13)과 이어짐 | 요약 | https://kotaku.com/the-next-elder-scrolls-has-new-combat-levelling-5728236 |
| 2-2 | Oblivion 튜토리얼 | 튜토리얼에서 쓴 기술로 NPC(Baurus)가 21개 직업 중 하나를 추천, 플레이어가 받거나 고른다 | 튜토리얼 끝에 "당신은 ○○ 같군" 대사 + 직업 선택 창 | 순수 전투·마법·잠입은 잘 맞히지만 섞어 하면 엉뚱하게 추천(예: 전투+마법 → 궁수). 튜토리얼에서 못 올리는 기술이 있어 무시하라는 조언도 | 요약·커뮤니티 | https://Uesp.Net/wiki/Oblivion:Tutorial , https://steamcommunity.com/app/22330/discussions/0/3938911974193156838 , https://forums.nexusmods.com/topic/45440-the-tutorial |
| 2-3 | Dungeon Siege(1편) | 직업 없음. 근접·원거리·자연 마법·전투 마법 4갈래가 쓰는 만큼 오름(처치가 아니라 준 피해로) | 갈고닦은 기술에 따라 분류명이 붙는다 | 여러 갈래를 섞으면 손해라는 평. 2편은 포인트 방식으로 바뀜 | 요약·커뮤니티 | https://dungeonsiege.fandom.com/wiki/Statistics_(Dungeon_Siege) , https://dungeonsiege.fandom.com/wiki/Classes_(Dungeon_Siege) |
| 2-4 | Ultima Online | 가장 높은 기술 + 수준 단계가 칭호(Master 90, Grandmaster 100, Elder 110, Legendary 120) | 캐릭터 정보창 칭호. 기본은 최고 기술, 바꿀 수 있다 | 직업 선택 없이 "지금 무엇에 가장 능한가"를 이름으로 보여 준다 | 요약 | https://uo.com/wiki/ultima-online-wiki/player/skill-titles-order/ |
| 2-5 | 마비노기 | 직업 없음. ① 숨은 조건을 이루면 이름 앞에 타이틀(예: 맨손으로 곰 잡기). ② 탤런트: 관련 스킬 랭크로 탤런트 레벨이 저절로 오르고, 레벨에 따른 접두어 + 탤런트명이 칭호 | 이름 앞 칭호. 두 탤런트가 섞이면 혼합 칭호(근접 14 + 마법 12 → 레벨 12 "Spellsword") | 하는 일로 직업명이 정해지는 가장 가까운 선례. 칭호는 하루 한 번 바꿀 수 있고 현재 탤런트와 달라도 된다. 최고 단계는 해당 스킬 랭크의 약 90%를 채워야 한다(2012 자료) | 요약·커뮤니티 | https://www.gamemeca.com/view.php?gid=45605 , https://wiki.mabinogiworld.com/view/Talent , https://wiki.mabinogiworld.com/view/Talents |
| 2-6 | Kingdoms of Amalur | 힘·기교·마법 세 트리에 넣은 점수 분포로 "운명 카드"(=직업)가 열린다. 한 트리·두 트리 혼합·세 트리 만능 카드 | 조건이 보이는 카드 목록에서 열린 것 하나를 장착 | 행동(점수 배분)이 먼저, 이름(직업)은 뒤에. 한쪽만 깊게 / 둘 섞기 / 고루 모두에 이름과 보상이 있다. 카드별 요구 점수는 위키마다 다름 | 요약·커뮤니티 | https://amalur.fandom.com/wiki/Destinies , https://kingdomsofamalur.wiki.fextralife.com/Destinies |
| 2-7 | Grim Dawn / Titan Quest | 두 마스터리 조합에 따라 직업명이 자동으로 붙는다 | 직업명 | 플레이어가 고른 두 가지가 곧 이름 → 이름이 정체성을 준다 | 요약 | (1-6, 1-7 출처) |
| 2-8 | Albion Online | 그 장비로 싸운 만큼 Destiny Board 가지가 자라 다음 단계 장비가 열린다 | 가지별 진행도 | 직업명 대신 "어느 가지를 얼마나"가 정체성. 한 기자는 "가죽 신발 전문가"가 됐다는 글을 썼다 | 요약 | https://www.engadget.com/2014-06-04-albion-online-redefines-character-progression-through-the-destin.html , https://pcgamer.com/how-i-became-the-leather-shoe-guy-in-albion-online |
| 2-9 | Last Epoch | 기본 직업 트리에 20점을 쓰는 것(=그 직업으로 충분히 놀아 봄)이 마스터리 선택 자격 | 마스터리 퀘스트 + 3개 중 선택 창 | "충분히 해 본 뒤에 이름을 고른다"는 조건 방식 | 요약 | https://maxroll.gg/last-epoch/resources/passives-and-skills |
| 2-10 | Final Fantasy XIV | 기본 클래스를 일정 레벨까지 키우고 소울 크리스탈을 얻으면 상위 직업(잡)으로 | 클래스 → 잡 이름 변화 | 해금 레벨은 자료마다 다름(10 / 30) | 요약 | https://www.gameskinny.com/tips/how-to-switch-classes-in-ffxiv/ |

#### 2) 정리
- 이름 붙이는 방식은 세 가지: (a) 자동으로 붙는 칭호(UO, 마비노기, Dungeon Siege), (b) 조건을 채우면 열리는 이름을 플레이어가 고르기(Amalur, Last Epoch, FFXIV), (c) 행동을 보고 추천만 하기(Oblivion).
- 자동 칭호는 섞어 하는 경우를 다루는 장치가 따로 있어야 한다: 마비노기의 혼합 칭호, Amalur 의 2·3트리 카드. 이 장치가 없으면 엉뚱한 이름이 붙는다(Oblivion, 2-2).

---

### 3) 처음에 고르기 vs 나중에 고르기

| # | 게임 | 구조 | 플레이어가 보는 것 | 효과·비판 | 근거 | 출처 |
|---|---|---|---|---|---|---|
| 3-1 | Oblivion → Skyrim | 처음 선택 → 선택 없앰 | — | 처음 고르게 하자 약 3시간 뒤 "잘못 골랐다"며 다시 시작하는 일이 흔했다(Howard). 그래서 Skyrim 에서 없앴다 | 요약(2차 보도) | https://www.playstationlifestyle.net/?p=133817 , https://www.psu.com/news/bethesda-explains-elder-scrolls-v-classes-axe/ |
| 3-2 | Diablo 4 | 직업은 처음, 트리 깊이는 나중 | 처음엔 좁은 선택지 | 맥락 없이 넓은 선택을 주면 아무 버튼이나 누른다(Piepiora 2022). 그 뒤 2026 개편에서 넓힘 | 요약 | (1-1 출처) |
| 3-3 | Path of Exile 1 | 기본 직업은 처음, 전직은 약 레벨 33 첫 미궁 | 1~3막 시련 6개를 지나며 미궁 입장권을 모음 | 전직 전에 게임 규칙을 충분히 익힌다. 그래도 처음부터 보이는 거대한 트리가 신규에게 부담(1-3) | 요약·커뮤니티 | (1-3 출처) |
| 3-4 | Path of Exile 2 | 전직을 2막으로 당김. 0.2.0f 뒤로 변경 가능 | 2막 선택 보스 → 시련 → 제단에서 선택 | 더 일찍 고르되, 되돌릴 수 있게 해 부담을 줄임 | 요약 | (1-4 출처) |
| 3-5 | Last Epoch | 기본 직업은 처음, 마스터리는 약 3시간(레벨 15~20) 뒤 | 기본 트리 20점 + 퀘스트 | 선택은 영구이지만, 잠그기 전에 나가서 더 시험할 수 있다 | 요약 | (1-5 출처) |
| 3-6 | Grim Dawn / Titan Quest | 첫 마스터리 레벨 2, 둘째 레벨 10(TQ 8) | — | 첫 선택이 아주 이르다(레벨 2). 둘째는 첫째를 어느 정도 익힌 뒤 | 요약 | (1-6, 1-7 출처) |
| 3-7 | 메이플스토리 | 1~9레벨 초보자 → 10레벨 1차 | — | 직업 없이 먼저 해 보게 한 뒤 고르게 함 | 요약·커뮤니티 | (1-20 출처) |
| 3-8 | Elden Ring | 처음 고르지만 영향은 초반뿐 | — | 처음 선택이 "틀려도" 회복 가능 → 부담이 적다 | 요약 | (1-16 출처) |
| 3-9 | Monster Hunter | 고르지 않고, 훈련장에서 전부 시험, 언제든 교체 | — | 선택 부담을 "시험해 보기"로 덜어 줌 | 요약 | (1-10 출처) |
| 3-10 | (설계 글) | — | — | 선택지가 너무 많으면 "선택이 없는 것과 같다" — 직업은 이 마비를 줄이는 장치 | 요약·커뮤니티 | (1-21 출처) |

#### 3) 정리
- 처음 고르게 하면 "모르고 고른 것"을 되돌리려는 재시작이 생긴다(3-1). 이를 줄이는 방법: 영향이 작은 첫 선택(3-8), 시험해 보기(3-9), 나중에 바꾸기 허용(3-4).
- 큰 갈림길은 대개 "게임을 몇 시간 해 본 뒤"(3-3 약 레벨 33, 3-5 약 3시간, 3-7 10레벨)에 둔다. 조건은 시간보다 "그 갈래에 충분히 투자함"(Last Epoch 20점)이 많다.

---

### 우리 설계에 줄 제안

1. 처음에 직업을 고르게 하지 않는다. 대신 행동 기록이 기준을 넘으면 **이름(칭호)이 저절로 붙게** 한다. 예: "검을 가장 많이 쓴 사람 → 검사, 많이 피한 사람 → 날랜 ○○". 섞어서 하면 혼합 이름을 붙인다. 방향 감각은 "내가 지금 무엇인지 이름으로 본다"에서 나온다. [1-13, 2-1, 2-4, 2-5, 2-2(섞어 하면 오판함)]
2. (당시 안, 뒤에 「팔 부품 하나」로 — SKL-14) 시작 때는 직업 대신 **시작 무기 하나**만 가볍게 고르게 한다. 그 무기 계열 영역이 처음 펼쳐질 트리 영역(PoE 의 시작 위치)이 된다. 영향은 초반에만 있고, 다른 무기를 쓰면 언제든 다른 영역이 자란다. [1-3, 1-16, 1-17, 1-19, 3-8, 3-9]
3. 갈림길(전직처럼 한 갈래를 깊게 하는 선택)은 **처음 몇 판 뒤**, 한 영역 기준값을 충분히 채운 뒤에 연다. 되돌리기도 허용한다(모바일이라 다시 시작 비용이 크다). [3-1, 3-3, 3-4, 3-5, 2-9]
4. "만능 캐릭터"를 막는 장치를 함께 둔다: 동시에 크게 키울 수 있는 영역 수에 상한을 두거나, 한 영역을 깊게 판 사람에게 따로 보상을 준다. 직업 없는 설계가 받는 비판(후반 만능화)을 미리 막는다. [1-12, 1-8, 1-13, 1-21]
5. 지금의 "트리 전체를 보여 주되 내 영역·이웃만 펼침"은 유지한다. 처음부터 전부 펼치면 압도된다는 선례가 뚜렷하다. 이웃 영역을 섞는 경로에는 혼합 이름·보상을 걸어 "다음에 뭘 키울지"를 보여 준다. 무엇을 하면 무엇이 생기는지는 SaGa 의 전구처럼 확률·진행도로 표시한다. [1-1, 1-3, 1-4, 2-5, 2-6, 1-15]

(기획자 질문 "직업이 있어야 방향성이 나오나"에 대한 답: 선례로 보면 방향을 주는 것은 "처음 고르는 직업"이 아니라 ① 지금 나를 부르는 이름, ② 다음 목표가 보이는 진행도, ③ 만능을 막는 상한이다. 직업 없는 게임들도 이 세 가지로 방향을 줬다.)


## R12 시즌

조사일 2026-12-13. 도구: WebSearch만 사용. WebFetch는 이 세션 네트워크에서 막혀 원문을 열지 못했다(blizzard.com, icy-veins.com, player.one 등 모두 이름 풀기 실패). **그래서 아래 내용은 모두 검색 결과 요약을 근거로 한 것이다**(표의 [요약] 표시). 출처끼리 말이 다른 곳은 따로 적었고, 확인하지 못한 것은 뺐다.

용어: "시즌" = 정해진 기간마다 새 캐릭터로 시작하는 별도 모드. 끝나면 보통 상시 모드(Standard·Eternal·Legacy·Non-ladder)로 옮겨진다.

---

### 1) 시즌 없이 운영하는 게임 — 끝을 본 사람에게 주는 다시 할 거리

| # | 게임 | 구조 | 플레이어가 보는 것 | 효과·비판 | 출처 |
|---|---|---|---|---|---|
| A1 | Grim Dawn | 시즌 없음. 확장팩(Ashes of Malmouth, Forgotten Gods, 마지막 확장 Fangs of Asterkarn 2026-07-23 출시)과 도전 모드를 계속 더함 | ① Crucible: 유료 DLC 투기장, 3단계(Aspirant·Challenger·Gladiator) ② Shattered Realm: Forgotten Gods에서 더한 끝없는 던전, Waystone으로 더 높은 층부터 시작, 시간 제한 ③ Ascendant Mode(Fangs of Asterkarn): Ultimate 난이도 100레벨 캐릭터가 메뉴에서 켜는 상위 변형, 새 보상과 강한 적(The Dread). 나중에 끌 수 있게 고침 ④ 로그라이크 던전 2개 | 출시 10년 만에 마지막 확장. 끝없는 던전은 무작위성 때문에 좋아하는 의견이 있고, 투기장은 변형 규칙이 짜증난다는 의견도 있다(포럼 개인 의견). 반복 부담(grind)을 줄이는 패치도 나옴. [요약] | https://www.grimdawn.com/guide/game-settings/shattered-realm/ · https://static03.gog.com/game/grim_dawn_crucible · https://www.grimdawn.com/guide/game-settings/ascendant-mode/ · https://www.destructoid.com/grim-dawns-ascendant-mode-sounds-like-an-arpg-fans-dream-come-true/ · https://www.rpgsite.net/news/20474-grim-dawn-fangs-asterkarn-expansion-launches-on-july-23 · https://forums.crateentertainment.com/t/how-i-feel-about-gds-endgame/129153 · https://www.pcgamesn.com/grim-dawn/update-reduce-grind |
| A2 | Titan Quest (Anniversary Edition) | 시즌 없음. 원작 뒤 몇 해에 걸쳐 확장 3개(Ragnarök, Atlantis, Eternal Embers) | Ragnarök: 5막, 10번째 마스터리, 레벨 상한 85 / Eternal Embers: Legendary 난이도 전용 4막 퀘스트, 11번째 마스터리 | Ragnarök 평가는 대체로 긍정, Eternal Embers는 엇갈림(Steam 표시). 확장을 안 산 사람에게 확장 전용 아이템이 떨어지지만 못 줍는 불만. [요약] | https://store.steampowered.com/app/741350 · https://store.steampowered.com/app/1804460/ · https://steamcommunity.com/app/475150/discussions/0/4859966604381250974/ |
| A3 | Torchlight 2 | 시즌 없음. New Game Plus + Mapworks + 모드(Steam Workshop) | 최종 보스 뒤 같은 캐릭터로 NG+(적이 레벨에 맞춰 강해짐), Mapworks에서 무작위 맵 구매·실행 | 리뷰어가 Mapworks를 다시 할 거리의 핵심으로 봄. 모드(Synergies 등)가 끝 콘텐츠를 크게 늘림. 자료는 2013–2017년 것. [요약] | https://torchlight.fandom.com/wiki/Torchlight_II · https://www.gamesradar.com/torchlight-ii-review · https://www.pcgamer.com/au/torchlight-2-synergies-mod-adds-new-class-new-enemies-and-a-huge-amount-of-end-game-content |
| A4 | Torchlight 3 | 캐릭터 초기화 시즌은 확인 못 함. 끝 콘텐츠 Fazeer's Dun'djinn + Contracts(명성으로 보상) + Fort(집 꾸미기) | Contracts가 "두 번째 경험치 막대"처럼 몇 시간마다 금화·장비·꾸미기 지급. 한 안내서는 "시즌 행사용 새 Contracts"를 언급 | 끝 콘텐츠가 밋밋하다는 비판이 많음. 유물(Relic) 선택이 캐릭터를 바꿔 재시작 동기가 된다는 평도 있음. [요약] | https://www.thegamer.com/torchlight-3-review/ · https://www.destructoid.com/review-torchlight-iii/ · https://geektogeekmedia.com/geekery/reviews/torchlight-3-endgame · https://gamebanshee.com/3drh6 |
| A5 | Diablo 2 원판(래더 전) | 래더 없이 출시. 래더 시즌 1은 패치 1.10(2003-10-28)에서 시작 | 래더 캐릭터는 별도 경제, 시즌이 끝나면 비래더 캐릭터 풀로 합쳐짐(아이템·능력치 유지) | 즉 "시즌 없이 시작 → 몇 해 뒤 시즌 추가"의 오래된 선례. 원판 출시일(2000년)은 검색 결과 밖 일반 지식. [요약] | https://theamazonbasin.com/wiki/index.php?title=1.10 · https://forums.penny-arcade.com/discussion/comment/9823775 |
| A6 | Hades | 시즌 없음. Pact of Punishment(Heat) | 15개 변형 규칙을 골라 Heat를 올림(쉬운 것 +1, 어려운 것 +2). **Heat는 무기별로 따로 기록**. 일부 규칙은 상한이 있음 | 개발자(Greg Kasavin): "다시 하기가 최우선 목표", Slay the Spire Ascension에서 영감. 보상으로 Weapon Aspects. 비판: 보상이 한 단계씩만 주어져 처음부터 높게 하고 싶은 숙련자를 벌줌, 보상 구조가 이기기에 치우침. [요약] | https://kotaku.com/everything-you-need-to-know-about-hades-endgame-1845239105 · https://www.tomsguide.com/features/hades-exclusive-interview-supergiant · https://forums.penny-arcade.com/discussion/comment/46381276/ |
| A7 | Hades II | 시즌 없음. Oath of the Unseen(Fear) | Chronos를 처음 이긴 뒤 열림. 16개 Vow로 Fear 누적. Testament(정해진 무기로 보스 격파)를 하면 Nightmare 재료 → Silver Pool 강화 | 1편 Heat와 같은 구조. Fear 최대값 등 수치는 한 안내서만 주장해 확인 못 함. [요약] | https://www.GameSpot.com/gallery/hades-2-nightmare-oath-of-unseen-testaments-guide/2900-5392/ · https://hades.fandom.com/wiki/Oath_of_the_Unseen · https://rogueranker.com/hades-2-post-game/ |
| A8 | Vampire Survivors | 시즌 없음. 무료 업데이트 + 유료 DLC 병행 | Inverse 모드(Gracia's Mirror 획득 시: 맵 뒤집힘, 적 체력·속도↑, 대신 금화·행운↑), Endless 모드(Seventh Trumpet: 한 바퀴마다 적 부활·강화), 업데이트마다 도전 스테이지 추가(Chaos 1.3.0, Laborratory, Darkasso 1.11.1 등) | 무료 업데이트가 꾸준해 다시 들어올 이유가 됨. [요약] | https://gamerant.com/vampire-survivors-inverse-game-mode/ · https://gamespot.com/articles/new-vampire-survivors-update-will-add-challenge-stage-two-relics/1100-6511266/ · https://www.pcgamesn.com/vampire-survivors/laborratory-update · https://www.windowscentral.com/gaming/vampire-survivors-gets-another-free-darker-update-because-there-wasnt-already-enough-to-do |
| A9 | Brotato | 시즌 없음. 위험도(Danger) 0–5 | 처음엔 0만 열림, 이기면 다음 단계 열림. 일부 캐릭터 해금이 위험도 클리어에 묶임(예: Danger 3 → Masochist, Danger 5 → Demon) | 캐릭터 수 × 위험도 단계가 곱해져 반복 목표가 됨. 위험도별 세부 규칙은 출처마다 다름. [요약] | https://brotato.wiki.spellsandguns.com/Dangers · https://attackofthefanboy.com/guides/brotato-all-characters-and-how-to-unlock-each · https://store.epicgames.com/news/our-brotato-guide-highlights-the-best-spuds-to-take-into-battle |
| A10 | Slay the Spire | 시즌 없음. Ascension 20단계(2편은 10단계) | 캐릭터별로 클리어할 때마다 다음 단계 열림, 불리한 효과가 누적 | "단계마다 배울 것 하나"라는 평. 캐릭터별 진행이 "불필요한 반복"이라는 불만도 있음. 일반 모드만으로 수백 시간 했다는 평도. [요약] | https://wikipedia.com/wiki/Slay_the_Spire · https://www.avclub.com/why-slay-the-spire-has-such-staying-power · https://www.pcgamesn.com/slay-the-spire-2/ascension-levels · https://steamcommunity.com/app/646570/discussions/0/6722218992173007839/?ctp=4 |
| A11 | Dead Cells | 시즌 없음. Boss Stem Cell(BC) 1→5 | 현재 최고 난이도로 최종 보스를 이기면 BC 하나 획득 → 시작 지점에서 켜서 난이도 올림. 5BC에서 새 지역·새 최종 보스·진엔딩(일부 출처) | Custom 모드로 BC 해금이 되는지는 출처끼리 충돌(패치로 바뀐 듯). [요약] | https://steamcommunity.com/app/588650/discussions/0/1734336452562002803 · https://kotaku.com/here-s-where-dead-cells-is-at-in-2021-1846136545 · https://www.nintendolife.com/news/2021/09/dead_cells_practice_makes_perfect_update_makes_the_game_easier_but_only_if_you_want_that |
| A12 | Lost Ark | 캐릭터 초기화 없음. 새 레이드를 계속 더함(군단장 레이드 Valtan 2022-05 → Vykas … → 2024 카제로스 레이드). 한국의 "시즌 3"·티어 4 전환도 초기화가 아니라 장비 이전 | 기존 레이드 옆에 새 레이드 추가. 티어 3 장비를 티어 4로 옮기고 상급 재련도 이어짐. 서구판은 Hyper Express 행사로 뒤늦은 캐릭터를 끌어올림 | 개발 쪽 표현 "진행 이전은 초기화가 아니다(기존 장비 가치 보존)". 서구판은 출시 속도 맞추려 관문 하나를 빼고 보상 유지. 시즌3에 Hyper Express가 붙는지는 확인 못 함. [요약] | https://www.pcgamesn.com/lost-ark-online/update-legion-raid · https://www.playlostark.com/en-gb/news/articles/announcing-the-announcement-of-the-2024-summer-roadmap-update · https://maxroll.gg/lost-ark/news/kr-dev-letter-tier-4-season-3 · https://www.invenglobal.com/articles/28281/single-player-as-the-goal-for-progression-lost-ark-8th-anniversary-stream-hosted-by-director-byung-tak-lee |
| A13 | 원신 | 캐릭터 초기화 없음. 상시 도전 콘텐츠만 주기적으로 새로 고침 | Spiral Abyss 9–12층이 주기적으로 초기화(1–8층은 그대로). Imaginarium Theater는 정해진 기간마다 원소 제한 등 규칙이 바뀜. 재클리어 보상은 첫 클리어보다 적음(Theater 첫 1100 / 이후 620 원석) | 초기화 주기는 출처마다 다름(월 1회 16일 / 1일·16일 / 몇 주마다). "깊은 육성(Abyss) vs 넓은 육성(Theater)"으로 서로 다른 육성을 요구. [요약] | https://www.icy-veins.com/genshin-impact/spiral-abyss · https://icy-veins.com/genshin-impact/imaginarium-theater · https://neonsect.com/genshin-impact/genshin-endgame-abyss-vs-theater-2026/ · https://www.siliconera.com/how-to-beat-genshin-impact-imaginarium-theater/ |
| A14 | Undecember | **시즌 없이 출시(한국 2022-01-13) → 약 15개월 뒤(2023-04-27, Act 12와 함께) Season Mode 추가**. 기존 게임은 Standard Mode로 남음 | → 2)·3)에 자세히 | 3)의 핵심 선례. [요약] | https://www.gematsu.com/2021/12/undecember-launches-january-13-2022-in-south-korea-in-early-2022-worldwide · https://www.mmobomb.com/news/new-act-season-mode-coming-to-undecember-april |

정리: 시즌 없는 게임의 다시 할 거리는 크게 네 가지다. ① 조합형 난이도 사다리(Hades Heat·Hades II Fear·StS Ascension·Brotato 위험도·Dead Cells BC·Grim Dawn Ascendant) ② 끝없는/무작위 던전(Grim Dawn Shattered Realm, TL2 Mapworks, Vampire Survivors Endless) ③ 큰 확장·새 레이드(Grim Dawn, Titan Quest, Lost Ark) ④ 주기적으로 규칙이 바뀌는 상시 도전 칸(원신 Abyss·Theater). 대부분 **기록을 캐릭터·무기별로** 남겨 "다른 캐릭터로 처음부터"가 자연스럽게 생긴다(A6, A9, A10).

---

### 2) 시즌을 하는 게임 — 구조와 장단점

| # | 게임 | 구조 | 플레이어가 보는 것 | 효과·비판 | 출처 |
|---|---|---|---|---|---|
| B1 | Path of Exile | 도전 리그(약 3–4개월) + 상시 Standard/Hardcore. 리그가 끝나면 캐릭터·보관함이 상위 상시 리그로 이동(재시작 때 2–6일 걸리는 단계도 있음). SSF→거래 리그 이동은 한 방향 | 리그마다 새 장치. 일부 장치는 코어(=Standard와 이후 리그 전체)로 편입: 3.13에서 Heist와 고친 Harvest, Expedition 등. 편입 안 되고 고유 아이템·보스만 남기도 함 | 플레이어 대다수가 도전 리그에서 함(수치 공개 없음). 리셋 이유로 "통화 비축으로 새 것 다 사는 것 방지·밸런스 변경 뒤 죽은 경제 방지"가 거론됨(제3자 해설, GGG 직접 인용 못 찾음). 편입된 Harvest는 크게 약해졌다는 의견. [요약] | https://www.poewiki.net/wiki/League · https://pathofexile.com/forum/view-thread/2091028 · https://www.poewiki.net/wiki/Version_3.13.0 · https://primagames.com/tips/does-path-of-exile-2-0-2-0-update-have-an-economy-reset · https://www.notebookcheck.net/Path-of-Exile-co-creator-online-RPGs-must-protect-their-economies-even-if-it-costs-developers-cash.1199206.0.html |
| B2 | Path of Exile 2 (얼리 액세스) | 도전 리그 → Standard. 얼리 액세스 Standard는 새 캐릭터를 못 만드는 별도 리그로 둠 | 얼리 액세스 캐릭터는 정식 Standard로 옮기지 않음(PC Gamer) | 정식 출시 때 "어디로 가는가"를 따로 정해야 했던 사례. 세부는 바뀌었을 수 있음. [요약] | https://pcgamer.com/games/rpg/when-path-of-exile-2-early-access-ends-grinding-gear-games-wont-be-murdering-your-beloved-characters · https://www.poe2wiki.net/wiki/Leagues |
| B3 | Diablo 3 | **출시 뒤(패치 2.1, 2014-08-26) 시즌 추가**. 시즌 캐릭터는 금화·재료·이전 정복자(Paragon) 경험치 없이 시작 | 시즌이 끝나면 아이템·금화·Paragon 경험치가 일반 캐릭터로 넘어감. 장인 레벨은 일반 쪽보다 높을 때만 넘어감. 처음 얻은 시즌 업적은 일반 모드에도 부여. 2.7.1의 Ethereal 무기는 시즌에서만 떨어지고 일반으로 안 넘어감 | 끝 콘텐츠 보강 패치(전설 보석, Greater Rift)와 함께 들어옴. D3 출시 연도(2012)는 일반 지식. Paragon이 "경험치"로 넘어가는지 "레벨"인지 출처 표현이 다름. [요약] | https://news.blizzard.com/en-us/article/14569138/patch-2-1-0-ptr-patch-notes-updated-august-13 · https://www.gamepressure.com/diabloiiireaperofsouls/season-mode/ze6cc2 · https://cinemablend.com/games/Diablo-3-Patch-2-1-Seasons-Bring-Exclusive-Challenges-Rewards-66781.html · https://gameinformer.com/b/news/archive/2014/08/28/blizzard-buffs-diablo-iii-s-end-game-with-seasons-legendary-gems.aspx |
| B4 | Diablo 4 | 시즌 영역 + 상시 Eternal 영역. 시즌이 끝나면 캐릭터·장비·Paragon이 Eternal로 이동, **시즌 전용 장치(예: 시즌1 Malignant Hearts)는 사라짐** | 시즌마다 주제·임시 능력·배틀패스. 2026 확장 Lord of Hatred와 함께 시작한 시즌은 주제 없이 시스템 개편만(확장에 집중), 이후 보통 주기로 복귀 예고 | 비판: 시즌이 반복적이고 "게임을 앞으로 밀지 못함", 시즌 때마다 부정 평가 급증(VideoGamer), 시즌1이 출시 직후라 너무 이름(Windows Central), 개발진이 "지치면 쉬어라"라고 말함(PC Gamer). Eternal 사용자: 시즌마다 모은 장비 가치가 무너짐, 새 퀘스트라인은 시즌에만, 배틀패스가 시즌 쪽이라 Eternal 홀대(Dexerto). 반론: 이른 시즌이 있었기에 시즌4 개선이 가능(Windows Central). Renown·제단 진행이 이월되는지는 출처끼리 충돌 → 확인 못 함. [요약] | https://www.gamesradar.com/heres-what-happens-to-your-diablo-4-character-when-a-season-ends · https://support.blizzard.com/en/article/340698 · https://www.videogamer.com/news/diablo-4-season-9-is-another-dud-for-fans-so-far-as-players-become-tired-with-seasons-that-dont-push-the-game-forward · https://www.windowscentral.com/gaming/diablo-4-having-its-first-season-so-soon-after-launch-was-a-mistake · https://pcgamer.com/diablo-4-developers-gently-suggest-players-should-take-a-break-as-the-brutal-grind-continues-to-wear-them-down · https://dexerto.com/diablo/diablo-4-community-convinced-blizzard-doesnt-care-about-eternal-realm-players-2848981 · https://comicbook.com/gaming/feature/no-seasonal-update-can-fix-diablo-ivs-core-loop-burnout · https://www.gamesradar.com/games/diablo/diablo-4-lord-of-hatred-is-so-big-that-blizzard-decided-the-new-season-doesnt-need-its-own-theme-but-it-will-include-major-system-upgrades/ |
| B5 | Diablo 2 Resurrected | 래더 시즌(패치 2.4부터). 끝나면 래더 캐릭터 → 비래더 | 래더 전용 룬워드는 그 시즌이 끝나면 모두에게 풀림(2.4 방식, 2.6에서 2.4 룬워드 비래더 개방). 2.6 룬워드는 예외로 래더·싱글에만 | "시즌 전용 규칙 묶음을 끝나면 상시로 편입"의 사례. 2.6 룬워드가 그 뒤 풀렸는지는 확인 못 함. [요약] | https://www.wowhead.com/diablo-2/it/news/new-runewords-in-diablo-ii-resurrected-patch-2-4-and-beyond-325369 · https://maxroll.gg/d2/news/patch-2-6-final-patch-notes · https://news.blizzard.com/en-gb/article/23788293/diablo-ii-resurrected-patch-2-4-ladder-now-live |
| B6 | Last Epoch | Cycle(약 3–4개월) + 상시 Legacy(+ 오프라인). Cycle이 끝나면 그 Cycle의 캐릭터·아이템·통화가 Legacy로 옮겨져 기존 것과 합쳐짐. Legacy → Cycle 이동은 안 됨 | 처음 캐릭터 만들 때 Cycle/Legacy 선택. 한 번은 Cycle 도중 리셋으로 기존 캐릭터를 Legacy로 옮긴 일도 있음(Harbingers of Ruin, 예외적) | 포럼: Legacy로 옮겨지면 흥미를 잃는다, Legacy 경제가 부풀었다, Cycle이 새로 시작할 이유를 준다. 포럼 답변으로 "새 콘텐츠는 Legacy·오프라인에도 온다"(공식 공지로는 확인 못 함). [요약] | https://icy-veins.com/last-epoch/standard-vs-cycle-character-creation · https://www.ginx.tv/en/last-epoch/wipes-cycles · https://www.pcgamesn.com/last-epoch/imperial-uprising-event-cycle-refresh · https://forum.lastepoch.com/t/seasons/75203 · https://forum.lastepoch.com/t/this-cycle-reset-actually-made-me-enjoy-playing-legacy-again/74091 |
| B7 | Undecember | 2023-04-27부터 Season Mode(약 3–4개월) + 기존 Standard Mode. 끝나면 시즌 캐릭터 → Standard 캐릭터로 전환 | 캐릭터 만들 때 모드 선택. **시즌 모드는 우편함·창고·경매장·길드·이벤트가 따로**. 초기 규칙: 시즌 종료 시 Rune Master 경험치를 Standard에 더해 줌. 뒤에 Hardcore(목숨 3개) 같은 변형 모드 추가. 한 시즌(The Forge)은 카드 자료를 초기화 | 개발 쪽이 "앞으로 시즌 체계를 강화하겠다"(Director's Letter, 세부 미확인). 최신 시즌 규칙은 확인 못 함. [요약] | https://www.mmobomb.com/news/new-act-season-mode-coming-to-undecember-april · https://www.gamedeveloper.com/press-release/hack-and-slash-undecember-new-update-preview-act-12-ganida-new-in-game-contents · https://www.pocketgamer.com/undecember/season-3-launch · https://www.pocketgamer.com/undecember/the-forge-season/ |

장점(선례가 말하는 것): 새 경제·같은 출발선에서 다시 하는 재미, 리그 장치로 실험한 뒤 좋은 것만 상시로 편입(B1, B5), 오래 쉰 사용자의 복귀 계기(B6 포럼).
단점: 초기화 피로·"게임이 앞으로 안 나아감"(B4), 상시 영역 홀대와 상시 경제 부풀기(B4, B6), 시즌 장치가 끝나면 사라져 들인 노력이 날아간 느낌(B4).

---

### 3) 시즌을 나중에 더할 수 있게 하려면 처음부터 나눠 둘 것 — 사례

| # | 나눠 둘 것 | 사례(게임) | 플레이어가 보는 것 | 효과·주의 | 출처 |
|---|---|---|---|---|---|
| C1 | **나중에 붙인 사례 자체** | D2 원판(출시 뒤 1.10에서 래더), Diablo 3(2.1), Undecember(출시 15개월 뒤) | 기존 게임은 그대로 "상시"가 되고, 시즌은 새 캐릭터 전용 모드로 옆에 붙음 | 세 게임 모두 "기존=상시, 새 모드=시즌, 끝나면 상시로 합침" 같은 모양으로 붙였다 → 지금 저장 구조에 "모드" 칸 하나와 합치기 규칙만 있으면 나중에 붙일 수 있다는 근거. [요약] | A5, B3, A14/B7 출처 |
| C2 | **캐릭터에 모드 표시(생성 때 선택)** | Last Epoch, Undecember, PoE | 캐릭터 만들 때 Cycle/Legacy, Season/Standard, 리그 선택 | 모드 간 상호작용(거래·파티) 금지가 기본(D2 래더/비래더). [요약] | B6, B7, https://forums.penny-arcade.com/discussion/comment/9823775 |
| C3 | **계정 단위(구매·꾸미기)와 모드 단위(보관함 내용) 분리** | PoE | 산 보관함 칸 수는 모든(미래 포함) 리그에 적용, 보관함 **내용**은 같은 리그·같은 규칙 표시(flag)끼리만 공유. 리그가 끝나면 그 보관함은 상위 리그에 "꺼내기 전용" 탭으로 붙음 | 유료로 산 것은 시즌을 타지 않게 해야 반발이 없다. 계정 여러 개 사이에는 안 넘어감. [요약] | https://www.poe2wiki.net/wiki/Currency_Stash_Tab · https://www.poewiki.net:443/wiki/Stash |
| C4 | **모드별로 사회·경제 기능 분리** | Undecember | 시즌 모드는 우편함·창고·경매장·길드·이벤트가 따로 | 경제를 새로 시작하려면 거래소·우편도 모드별이어야 한다. [요약] | https://www.mmobomb.com/news/new-act-season-mode-coming-to-undecember-april |
| C5 | **시즌 종료 = 상시로 합치는 한 방향 규칙** | D2, D3, D4, PoE, Last Epoch, Undecember | 끝나면 캐릭터·아이템이 상시로. 중복되는 진행은 "높은 쪽"(D3 장인), 처음 얻은 업적은 상시에도 부여(D3), 계정 경험치 일부를 상시에 더함(D3 Paragon 경험치, Undecember Rune Master 경험치). 되돌리기는 없음(PoE SSF, LE) | 합치기 규칙을 처음부터 정해 두지 않으면 PoE2 얼리 액세스처럼 별도 보관 리그가 또 생김(B2). [요약] | B1–B3, B6, B7 출처 |
| C6 | **시즌 전용 규칙 묶음(켜고 끄는 단위)** | D4 시즌 장치, D3 Ethereal, D2R 래더 룬워드, PoE 리그 장치 | 시즌 동안만 있는 장치·아이템. 끝나면 ① 사라짐(D4 Malignant Hearts, D3 Ethereal 비이전) ② 상시로 풀림(D2R 룬워드) ③ 손봐서 코어 편입(PoE Heist·Harvest·Expedition) | 사라지는 쪽은 "노력이 날아감"·상시 홀대 비판(B4). 풀리는 쪽은 상시 사용자도 결국 받음. 그러려면 규칙이 묶음 단위로 켜고 끌 수 있어야 함. [요약] | B4, B3, B5, B1 출처 |
| C7 | **시즌 없이도 쓰는 "규칙 표시" 모드** | PoE(Hardcore·SSF flag), Undecember(Hardcore 목숨 3개), Grim Dawn Ascendant | 같은 게임에 규칙만 다른 모드를 캐릭터 표시로 구분 | 시즌을 안 해도 "규칙 묶음 + 캐릭터 표시" 틀은 하드코어·도전 모드에 먼저 쓸 수 있다(구조를 미리 검증). [요약] | https://www.poewiki.net:443/wiki/Stash · B7, A1 출처 |

---

### 우리 설계에 줄 제안

1. 지금은 시즌 없이 가고, 끝을 본 사람에게는 **조합형 난이도 사다리**(Heat·Fear처럼 제약을 골라 쌓고, 기록은 캐릭터·무기별)와 **끝없는/무작위 층**을 준다. 캐릭터별 기록이라 "새 캐릭터로 다시"가 초기화 없이 생긴다. (A1, A6, A7, A9, A10, A11)
2. 저장 자료를 처음부터 **계정 층**(구매·꾸미기·업적·해금 기록)과 **캐릭터 층**(레벨·장비·보관함 내용)으로 나누고, 캐릭터·보관함·거래·우편 자료에 `mode` 칸을 둔다(지금은 늘 "상시"). 유료로 준 것은 계정 층에만 둔다. (C1–C4: PoE, Undecember)
3. **시즌 종료 합치기 규칙**(시즌 → 상시 한 방향, 보관함은 꺼내기 전용, 중복 진행은 높은 쪽, 처음 얻은 업적은 상시에도)을 지금 문서로 정해 둔다. 시즌을 실제로 만들 때 따로 설계하지 않아도 된다. (C5: D3, PoE, LE, Undecember)
4. 콘텐츠 규칙(적 변형·전용 아이템·장치)을 **켜고 끄는 묶음 단위**로 자료에 넣는다. 시즌을 열면 묶음 하나를 시즌 모드에만 켜고, 끝나면 "상시로 편입/버림"을 고른다. 먼저 하드코어·도전 모드에 써서 틀을 검증할 수 있다. (C6, C7: D2R, PoE, Grim Dawn Ascendant)
5. 시즌을 열더라도 **새 콘텐츠는 상시에도 준다**. 시즌만 새 퀘스트·보상을 받으면 상시 사용자가 떠난다는 비판이 반복된다. 시즌 첫 도입도 너무 이르면 비판받았다. (B4, B6; 반대 모델 A1, A12)

---

#### 확인 못 한 것(뺐거나 표시만 함)
- WebFetch가 막혀 모든 항목을 원문으로 다시 확인하지 못함(전부 [요약]).
- D4 Renown·제단이 시즌 사이 이월되는지(출처 충돌), D2R 2.6 룬워드의 비래더 개방 여부, Undecember 최신 시즌 규칙, Lost Ark 한국 시즌3에 Hyper Express가 붙는지, PoE Standard 사용자 비율(공식 수치 없음), GGG가 리그 리셋 이유를 직접 말한 인용, Torchlight 3의 시즌 여부.
- Diablo 2 원판(2000)·Diablo 3(2012) 출시 연도는 검색 결과에 없던 일반 지식.


## R13 웹 게임 엔진 · 건물 안 처리

조사일 2026-12-13. 도구: WebSearch만 썼다. WebFetch로 본문을 열려 했지만 이 세션 네트워크에서 utsubo.com·riotgames.com·gafferongames.com 이 막혀서(호스트 미허용) 본문은 못 열었다.
→ **아래 내용은 모두 검색 결과 요약을 근거로 한다.** 그 가운데 포럼 글·사례 하나·제3자 비교 글만 근거인 것은 ※ 로 표시했다.
확인 못 한 것(출처를 못 찾은 것)은 표에서 빼고 맨 끝 「확인 못 한 것」에 적었다.

---

### 조사 1 — 웹 게임 엔진 선택

#### 1-A. 엔진별 비교

| 대상 | 방식 | 장점 | 단점·비판 | 출처(URL) |
|---|---|---|---|---|
| **three.js 그대로 + 직접 만든 규칙부** (현재 설계) | 지금 뷰어의 렌더러를 그대로 쓰고, 게임 규칙은 화면과 떨어진 순수 JS 모듈로 짠다 | 추가로 받을 파일이 없다(three.js 전체가 gzip 약 168KB ※제3자 집계). 빌드 도구 없이 지금처럼 ES 모듈로 쓴다. `InstancedMesh` 하나로 5,000개를 draw call 1번에 그린 예가 있다. 인스턴스마다 모양이 달라야 하면 `BatchedMesh`(r159+)를 쓴다 | 엔진 기능(충돌, 파티클, 씬 관리, UI)이 없어 직접 짜야 한다. 인스턴싱은 draw call만 줄이고 정점 수는 그대로라서 몹 모델은 low-poly여야 한다. 모바일은 draw call 100개 안쪽을 권한다(블로그·포럼 ※) | https://blog.logrocket.com/three-js-vs-babylon-js/ · https://salivity.github.io/three.js/article/three-js-instancedmesh-how-to-reduce-draw-calls · https://discourse.threejs.org/t/the-drawcall-once-advantage-of-instancedmesh-does-not-seem-to-be-reflected/18278 · https://discourse.threejs.org/tag/batchedmesh/1121.md |
| **Babylon.js** | 3D 게임 엔진(씬·물리 연동·GUI·인스펙터 포함). Apache 2.0 | 기능이 많다. thin instance가 메시 X개나 instanced mesh보다 빠르다는 포럼 보고가 있다. WebGPU 지원이 낫다는 평이 있다(※) | 전체 번들이 gzip 약 1.4MB(※제3자 집계). 트리 셰이킹은 ES6 패키지와 번들러가 있어야 한다고 공식 문서에 나온다. 공식 CDN은 "프로덕션에 쓰지 말라"고 한다. three.js와 한 페이지에 두면 엔진 둘을 받고, 각 엔진이 WebGL 상태를 따로 기억해서 서로 충돌할 수 있다(PlayCanvas 포럼 의견 ※) | https://en.wikipedia.org/wiki/Babylon.js · https://documentation-epx38z8s4-babylonjs.vercel.app/setup/frameworkPackages/es6Support · https://forum.babylonjs.com/t/mesh-with-thin-instance-slower-than-with-full-vertices/46756 · https://forum.babylonjs.com/t/babylon-bundle-size/48068 |
| **PlayCanvas** | 3D 엔진. 엔진은 MIT, 에디터는 별도 제품 | 엔진만 npm ES 모듈(트리 셰이킹 가능)로 쓸 수 있다. 공식 문서에 "import map + CDN" 설정법이 있어서 번들러 없이 쓸 수 있다. WebGPU·WebGL2 | 에디터 가격·조건은 이번 검색으로 확인하지 못했다. three.js와 같은 캔버스에 두면 상태가 충돌한다는 포럼 의견이 있다(※) | https://developer.playcanvas.com/user-manual/engine · https://playcanvas.com/products/engine · https://forum.playcanvas.com/t/playcanvas-and-three-js-on-same-canvas/15837 |
| **Phaser 4** (2D) | 2D 프레임워크, MIT. v4.0.0은 2026-04 출시, 렌더러를 새로 만들었다 | 전체 gzip 345KB, arcade판 313KB. 2D 탄막·몹 게임에 쓴 사례가 많다 | 2D라서 three.js 3D 도시와 어울리게 하려면 따로 겹쳐 그려야 한다. **Vampire Survivors**는 Phaser로 시작했지만 적이 많아지면 고사양 PC에서도 느려져서 2023-08에 Unity로 옮겼다. 다만 옮긴 뒤 베타 때 오히려 느려졌다는 보고도 있었다 | https://app.unpkg.com/phaser@4.2.1/files/README.md · https://raw.githubusercontent.com/phaserjs/phaser/HEAD/changelog/v4/4.0/CHANGELOG-v4.0.0.md · https://www.pcgamer.com/vampire-survivors-was-such-a-big-hit-its-getting-a-whole-new-engine · https://www.gamingonlinux.com/2023/07/vampire-survivors-switching-to-new-game-engine-on-august-17 · https://news.xbox.com/en-us/2023/04/13/vampire-survivors-dlc-2-launch/ |
| **PixiJS v8** (2D) | 2D 렌더러 | 공식 가이드에 **three.js의 WebGL 컨텍스트를 받아 같은 캔버스에 같이 그리는 법**이 있다(`clearBeforeRender:false`). HUD나 2D 이펙트를 3D 위에 얹을 때 쓸 수 있다 | 스텐실을 켜야 하고, 두 렌더러 크기를 같이 맞춰야 하며, 텍스처는 서로 못 쓴다. 렌더러를 바꿔 그릴 때 상태를 리셋하다가 WebGL INVALID_OPERATION이 났다는 이슈가 있다(※) | https://pixijs.com/8.x/guides/third-party/mixing-three-and-pixi · https://www.Github.com/pixijs/pixijs/issues/10484 |
| **Godot 4 웹 내보내기** | 엔진 전체가 wasm으로 돌아간다. 웹에서는 Compatibility 렌더러(WebGL2)만 된다 | 4.3부터 단일 스레드 내보내기가 기본이 되면서 macOS·iOS 호환 문제가 대부분 풀렸다(공식 문서·진행 보고). wasm은 gzip으로 약 1/4까지 줄어들고, 안 쓰는 기능을 빼고 템플릿을 다시 빌드하면 더 작아진다 | 공식 문서에도 웹은 "모바일에서 caveat가 있고, 네이티브가 훨씬 낫다"고 나온다. 단일 스레드에서는 오디오 지연이 늘고, 낮은 FPS에서 소리가 끊긴다. iOS에서 실행 중 리로드·크래시가 났다는 포럼 보고가 여러 건 있다(메모리 부족, WebGL context loss, 오디오 문제). "300MB를 넘으면 리로드된다"는 말은 공식 확인이 안 됐다(※). 내보낸 폴더가 43MB였다는 사례도 있다(※). three.js와 캔버스·컨텍스트를 나눌 수 없어서 따로 띄워야 한다 | https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html · https://godotengine.org/article/progress-report-web-export-in-4-3/ · https://forum.godotengine.org/t/webgl-context-loss-and-app-crash-in-godot-4-3-exported-web-on-ios-browsers/81024 · https://forum.godotengine.org/t/game-crashes-randomly-on-ios-devices-html-export/114043 · https://forum.godotengine.org/t/sounds-crash-my-web-game-on-mobile-browser-godot-4-5-dev5-html-export-on-itch/113237 |
| **Unity Web(구 WebGL)** | C#을 wasm으로 빌드한다 | 공식적으로 iOS Safari 15 이상을 지원한다. 도구와 자산이 풍부하다 | Unity 6 기본 URP 빈 프로젝트가 10.7MB이고, 많이 덜어내야 약 2~4.7MB가 된다. 빈 빌드도 메모리를 약 200MB 쓴다는 보고가 있다(※). Safari는 문서에 없는 메모리 한도를 넘으면 페이지를 리로드하고, iPhone 8 힙이 약 210MB였다는 포럼 표가 있다(※). wasm 덩어리를 다 받아야 시작된다(Poki). LTO 빌드는 30~40분 걸린다는 보고가 있다(※) | https://docs.unity3d.com/Manual/webgl-browsercompatibility · https://docs.unity.com/en-us/engine/6000.0/manual/platform-specific/webgl/develop/memory · https://discussions.unity.com/t/smallest-possible-webgl-build-size/917019 · https://discussions.unity.com/t/web-build-memory-consumption-on-unity-6/1613334 · https://discussions.unity.com/t/webgl-builds-crash-issue-on-ios-browsers-unity3d/692261 · https://developers.poki.com/guide/web-game-engines |
| **Cocos Creator** | 에디터 중심 엔진(2D·3D) | 빈 프로젝트가 709KB라서 모바일 웹에 맞는다고 Poki가 평했다. 라이선스비·로열티는 없다(Poki) | 라이선스 표기가 출처마다 다르다("MIT 런타임" 대 "Free·Proprietary"). 원문을 확인해야 한다. 에디터와 빌드 절차가 있어야 한다 | https://developers.poki.com/guide/web-game-engines · https://alternativeto.net/software/cocos-creator |
| **Excalibur** (2D) | TypeScript 2D 엔진, BSD-2 | 상용으로 쓸 수 있다. 약 300KB(※제3자 집계) | 2D이고, 3D 도시와 합치는 사례는 찾지 못했다 | https://www.Github.com/excaliburjs/Excalibur · https://excaliburjs.com/ · https://app.cinevva.com/guides/web-game-engines-comparison |
| (기준) Poki 웹게임 용량 권고 | 포털 가이드 | 첫 다운로드 5MB 이하, 전체 8MB 이하 | 페이지마다 기준이 조금 다르다(8~10MB, Defold는 20MB) | https://developers.poki.com/guide/web-game-engines · https://developers.poki.com/guide/easy-access |

#### 1-B. "게임 규칙을 엔진과 떼어 직접 짜는 것"이 흔한가 — 결정론·고정 틱 관행

| 대상 | 방식 | 장점 | 단점·비판 | 출처(URL) |
|---|---|---|---|---|
| Gaffer On Games「Deterministic Lockstep」 | 입력만 주고받고 시뮬레이션은 양쪽이 똑같이 돌린다 | 통신량이 작고 리플레이가 쉽다 | "물리 시뮬레이션은 대부분 결정론적이지 않다"고 경고한다. 그래서 엔진 물리에 기대면 이 방식을 쓰기 어렵다 | https://gafferongames.com/post/deterministic_lockstep/ |
| **Factorio** | 결정론적 lockstep. 네트워크로는 플레이어 행동만 보내고, 리플레이는 틱마다 입력을 저장한다 | 중앙 서버가 없어도 된다. 어긋나면(desync) 그때 상태를 덤프해서 원인을 추적한다 | desync는 게임 코드나 모드 버그 탓이다. 멀티스레드를 결정론적으로 만들기 어렵다(FFF #415). 버전·모드·설정이 바뀌면 리플레이가 깨진다(포럼 ※) | https://factorio.com/blog/post/fff-76 · https://wiki.factorio.com/Desynchronization · https://factorio.com/blog/post/fff-188 · https://direct.factorio.com/blog/post/fff-415 |
| **League of Legends** 서버 | 서버에 들어온 입력을 프레임마다 순서대로 녹화한다. Chronobreak(되감기)과 디버깅에 쓴다 | 재생을 실시간보다 빠르게 돌릴 수 있다. 자동 테스트 장비로 어긋남(divergence)을 잡는다 | 고정 틱이 아니라 측정한 프레임 시간(delta)을 기록하는 방식이다. 서버 전체를 100% 결정론적으로 만드는 건 불가능했다. 클라이언트는 결정론적이지 않다 | https://technology.riotgames.com/node/67 · https://technology.riotgames.com/node/68 · https://technology.riotgames.com/node/84 |
| 서버 점수 검증(상금형 모바일 게임 사례) | 서버가 원래 seed에서 녹화된 입력을 같은 규칙 코드로 다시 돌려 점수를 직접 계산한다 | 클라이언트가 보낸 점수를 믿지 않아도 된다 | 사례 글 하나뿐이다(※) | https://dev.to/gowtham_r_2002/dont-trust-the-score-building-server-authoritative-validation-for-a-prize-based-mobile-game-246i |
| 로직·렌더 분리 일반론 | 시뮬레이션은 순수 상태 + 단계 함수로 두고, 화면은 시뮬레이션이 낸 이벤트를 받아 그린다. 난수는 단계 함수 안에서 상태의 RNG로만 뽑는다(Crimsonland 재작성) | 화면 없이 테스트할 수 있고, 실시간보다 빠르게 돌릴 수 있다. 리플레이와 네트워크에 쓸 수 있다 | 블로그·오픈소스 문서가 근거다(※) | https://bugnet.io/blog/why-you-should-decouple-game-logic-from-rendering · https://www.mintlify.com/banteg/crimson/rewrite/architecture/deterministic-pipeline · https://80.lv/articles/divide-and-conquer-deterministic-and-scripted-match3-engine/ |
| JS에서 결정론을 지킬 때 주의점 | — | seedrandom 같은 정수 연산 PRNG는 브라우저가 달라도 같은 수열을 낸다 | `Math.random`은 seed를 넣을 수 없고 알고리즘도 구현마다 다르다. `Math.sin/cos` 등은 명세상 "implementation-approximated"라서, V8·SpiderMonkey는 fdlibm 포트를 쓰고 JSC는 cmath를 쓴다. 실제로 V8 버전만 바뀌어도 물리가 어긋난 이슈가 있다. 고정 틱이 프레임을 못 따라가면 슬로모션이 되니 시뮬레이션을 30Hz로 낮추는 게 흔한 대응이다(포럼 ※) | https://v8.dev/blog/math-random · https://npmjs.com/package/seedrandom · https://esdiscuss.org/topic/es6-accuracy-of-special-functions · https://macwright.com/2020/02/14/math-keeps-changing · https://codeberg.org/perplexdotgg/bounce/issues/8 · https://impactjs.com/forums/help/deterministic-game-loop |

#### 조사 1 — 우리 설계에 줄 제안

1. **직접 만드는 쪽을 유지하자.** 우리가 "엔진"이라 부른 부분(같은 입력이면 같은 결과, seed 난수, JSON 상태, 화면 없는 실행기)은 렌더링 엔진이 아니라 **규칙 시뮬레이션**이다. Factorio·LoL·점수 검증 사례에서 보듯 이 부분은 Unity·Godot을 써도 엔진 물리와 떼어 직접 짜는 게 보통이다. 엔진 물리는 대체로 결정론적이지 않다(Gaffer). 다른 엔진을 가져와도 이 부분은 결국 직접 짜야 한다. 그러니 문서에서는 "엔진" 대신 "규칙부/시뮬레이션" 같은 이름을 권한다.
2. **화면 엔진을 바꾸거나 더하면 손해가 크다.** Babylon·PlayCanvas를 three.js 옆에 두면 엔진 두 개를 받아야 하고 WebGL 상태가 충돌할 위험이 있다. Godot·Unity는 wasm이 MB 단위이고 iOS 메모리 리로드 보고가 있으며 캔버스를 따로 써야 한다. 이미 three.js로 도시를 그리는 페이지 안의 "게임 모드"에는 맞지 않는다. Poki 권고(첫 다운로드 5MB 이하)에 비춰 봐도 그렇다.
3. **몹·탄막은 `InstancedMesh`(종류별 1개)와 객체 풀로 그리고, draw call 100개 안쪽을 목표로 잡자.** Vampire Survivors가 Phaser 시절 "적이 많을 때 느려짐" 때문에 엔진을 옮긴 예가 있으니, 수치 상한(몹 100·탄 N)을 일찍 정하고 실제 iPhone에서 재 보자.
4. **규칙부 안에서는 `Math.random`·`Math.sin/cos`·`Date.now`를 쓰지 않는다.** seed PRNG(정수 연산)를 쓰고, 삼각함수가 필요하면 표나 직접 만든 근사로 대신한다. 고정 틱은 30Hz 정도로 두고 화면은 보간한다. 화면 없는 실행기로 같은 seed와 입력을 돌려 상태 JSON 해시가 같은지 검사하면 된다.
5. 2D HUD나 이펙트가 정말 필요하면 PixiJS를 three.js 컨텍스트에 얹는 공식 방법이 있다. 다만 상태 리셋 이슈가 있으니 처음에는 DOM/CSS HUD로 충분하다.

---

### 조사 2 — 위치 기반·도시 게임에서 "건물 안에서 하는 일" 처리

| 대상 | 방식 | 장점 | 단점·비판 | 출처(URL) |
|---|---|---|---|---|
| **포켓몬 GO** 포켓스톱·체육관 | 건물에 들어가지 않는다. 플레이어 주위에 퍼지는 원(범위) 안에 들면 밖에서 돌린다 | 사유지에 들어가거나 길을 건널 필요가 없다. Niantic은 "밖에 나가 돌리는 것이 탐험을 권하는 임무"라고 했다 | 상호작용 거리를 2021년에 줄였다가 반발로 되돌렸다. 범위 수치가 민감하다 | https://pokemongo.com/en/news/sep-taskforce-update · https://www.nintendolife.com/news/2021/08/pokemon_go_reduces_pokestop_spin_distance_in_america_and_new_zealand · https://niantic.helpshift.com/hc/faq/117-visiting-pokestops-and-gyms · https://bulbapedia.bulbagarden.net/wiki/PokéStop |
| **Ingress** 포털 | 40m 행동 범위 안에서 "hack" 버튼을 누른다. 길안내 기능이 범위에 들면 상호작용 화면으로 자동 전환한다는 설명이 있다(※대만 기사) | 머무를 필요 없이 범위에 들어가 바로 누르면 된다. 포털마다 약 5분 쿨다운이 있고, 4번 해킹하면 4시간 동안 소진되어 반복 수집을 막는다 | 실제 건물 안과는 상관이 없다 | https://support.ingress.com/hc/en-us/articles/41140372539035-Understanding-the-Scanner · https://ingress.fandom.com/wiki/Area_of_Influence · https://en.wikipedia.org/wiki/Ingress_(video_game) |
| **해리포터: 위저드 유나이트** | 지도 위 Inn(먹어서 주문 에너지 회복)·Greenhouse(식물 재배)·Fortress(전투)를 밖에서 쓴다. Fortress 전투는 별도의 도전 화면에서 한다 | 건물 종류마다 기능을 하나씩 준다(먹기·키우기·싸우기) | 건물 내부는 표현하지 않는다(가이드 요약 ※) | https://www.pocketgamer.com/harry-potter-wizards-unite/harry-potter-wizards-unite-cheats-tips-inns-and-greenhouses-explained/ · https://toucharcade.com/2019/06/28/harry-potter-wizards-unite-fortress-guide-everything-you-need-to-beat-wizarding-challenges/ |
| **원신 비경(Domain)** | 필드의 입구(문·포털)로 순간이동해서 따로 만든 전투 공간으로 들어간다 | 공간을 전투용으로 따로 설계할 수 있다 | 들어가면 "바깥이 없는 내부"라서 공간과 상호작용할 여지가 적다는 건축 비평이 있다. 초기 비경의 지맥 이상(Ley Line Disorder)이 특정 캐릭터를 벌주는 구조라 비판받았다 | https://mediacommons.org/imr/node/16495 · https://en.wikipedia.org/wiki/Genshin_Impact · https://tvtropes.org/pmwiki/pmwiki.php/GenshinImpact/TropesEToG |
| **스타듀밸리** | 건물 내부는 따로 만든 "location(맵)"이다. 문 타일에 warp를 걸어 옮겨 간다 | 내부를 작게 따로 만들어서 바깥 맵 크기와 상관이 없다. 모드로 내부를 더하기 쉽다 | 장소를 옮길 때 로딩 멈춤이 있어서 미리 불러오는 모드가 나왔다. 문과 내부 이름이 안 맞으면 warp가 실패한다(모드 커뮤니티 ※) | https://stardewvalleywiki.com/Modding:Maps · https://github.com/Pathoschild/StardewMods/blob/stable/ContentPatcher/docs/author-guide/custom-locations.md · https://www.curseforge.com/stardewvalley/mods/location-preload-faster-map-loading |
| **사이버펑크 2077** (GTA와 비교) | 들어갈 수 있는 건물은 일부다. 의뢰·사이드퀘스트 장소는 고유 내부로 만들었다 | 이야기가 있는 곳에는 손으로 만든 내부가 있다 | "못 들어가는 건물이 많아 얕다"는 비판이 있다. 반대로 "의뢰마다 고유 내부가 있다"는 반론도 있다. 바깥 도시가 "실제 장소 같지 않다"는 전직 개발자 평이 있다 | https://leveluptalk.com/news/cyberpunk-2077-second-look-2026/ · https://www.gamepressure.com/editorials/who-does-it-best-cyberpunk-2077-vs-gta-and-deus-ex/z73ac-2 · https://forums.tomsguide.com/threads/now-is-the-best-time-to-play-cyberpunk-2077.506701/ |
| **Watch Dogs / Watch Dogs 2** | 1편의 "Privacy Invasion"은 카메라를 해킹해 건물 안 NPC를 몰래 본다. 2편은 그 방 안의 카메라·컴퓨터·전자기기를 해킹하는 놀이를 더했다. 시야 밖도 해킹할 수 있다 | 직접 들어가지 않고도 "건물 안 정보"를 얻는 놀이가 된다 | 엿보는 장면마다 연출과 방을 만들어야 한다 | https://www.gamedeveloper.com/design/game-design-deep-dive-i-watch-dogs-2-i-s-invasion-of-privacy-missions · https://en.wikipedia.org/wiki/Watch_Dogs_2 |
| **데스 스트랜딩** 시설·도시 | 시설에 도착하면 바닥에서 터미널이 올라오고, 배송 수락 같은 일을 메뉴로 처리한다. 차고(엘리베이터)와 개인실만 작은 공간으로 따로 있다 | 건물 내부를 거의 만들지 않고도 "도착"을 연출한다 | 도시가 "거대한 묘지 같다", 늘 같은 홀로그램 안내원만 있고 드나드는 사람이 없다는 비평이 있다(NPC 처리가 어려워 비었다고 본다) | https://www.escapistmagazine.com/the-gnawing-terror-of-death-strandings-tomb-cities/ · https://deathstranding.fandom.com/wiki/Customization · https://www.powerpyx.com/death-stranding-story-ending-explained/ |
| **Darkest Dungeon** 마을(Hamlet) | 걸어 다니는 마을 대신 한 장짜리 마을 화면에 건물이 있고, 누르면 건물별 메뉴가 열린다 | 건물마다 내부를 만들지 않고 기능과 일러스트로 처리한다 | 디자인 의도를 밝힌 개발자 자료는 찾지 못했다(위키·가이드 근거 ※) | https://darkestdungeon.wiki.gg/wiki/Estate · https://www.gamepressure.com/darkestdungeon/town/zf75b1 |
| **Interior Mapping**(가짜 내부 셰이더) | 창문 면에서 시선 광선을 방의 벽·천장·바닥과 교차시켜 큐브맵이나 아틀라스를 보여 준다. van Dongen이 2008년에 발표했고, 2018년 PS4 Spider-Man으로 널리 알려졌다 | 모델링 없이 수많은 창 너머에 방이 보인다. 엔진 문서와 셰이더 예제가 많다 | 들어가거나 부딪히거나 만질 수 없다. 겉으로만 보이는 효과다 | https://gamedeveloper.com/programming/interior-mapping-rendering-real-rooms-without-geometry · https://docs.unrealengine.com/udk/Three/DevelopmentKitGemsInteriorMapping.html · https://gaijinentertainment.github.io/DagorEngine/assets/shaders/rendinst_interior_mapping.html |
| **스타필드** — 미리 만든 내부를 재사용 | 손으로 만든 POI·내부를 여러 행성에서 되풀이해 쓴다 | 만드는 비용이 적다 | 같은 배치가 반복되어 "어디에 시체와 전리품이 있는지 외우게 된다"는 비판이 있다(포럼 ※). 전직 베데스다 디자이너는 절차 생성 행성이 "samey"하다고 했다. 다른 개발사는 Daggerfall식 던전 생성이 나았을 거라고 했다 | https://feddit.it/post/3901586/4284928 · https://www.gamesradar.com/games/rpg/starfield-designer-admits-bethesdas-space-epic-isnt-the-same-caliber-as-fallout-and-elder-scrolls-because-its-full-of-procedural-generation-the-planets-start-to-feel-very-samey · https://wccftech.com/starfield-would-have-benefited-from-daggerfall-like-proc-gen-for-dungeons-instead-of-reusing-premade-ones-says-oncelost-dev/amp/ |

#### 조사 2 — 우리 설계에 줄 제안

1. **"가까이 머물면 조사"는 "범위에 들면 [들어가기] 버튼"으로 바꾸자.** 포켓몬 GO와 Ingress는 기다리게 하지 않는다. 범위 원을 보여 주고 버튼을 누르게 하거나, 범위에 들면 상호작용 화면으로 바로 넘어간다. 대신 쿨다운과 소진(Ingress 5분·4회·4시간)으로 반복 수집을 막는다.
2. **건물 안은 바깥 도시와 이어 그리지 말고 "따로 떨어진 작은 공간"으로 만들자.** 스타듀 location, 원신 비경, 우리 균열이 모두 이 방식이다. 균열 전투장을 돌리는 장치(같은 규칙 실행기에 다른 맵 JSON)를 그대로 쓰면 비용이 작다. 건물마다 내부를 모델링하지 말고 **용도별 공용 틀 3~5종**(상가·사무·관공서·주거·병원 등)을 만든다.
3. **같은 틀이 반복되는 문제(스타필드 비판)는 실제 자료로 막자.** 틀 안의 안내판·층별 안내·업장 이름은 그 건물의 실제 층별 안내와 업장 데이터로 채우고, 배치 변형은 건물 ID를 seed로 정한다. 이러면 우선순위인 "건물 내부 정보"가 게임 안에서 바로 보인다.
4. **가장 가벼운 단계는 "입구 연출 + 패널"이다.** 문이 열리는 짧은 연출 뒤 층별 안내 패널을 띄우는 방식으로, Darkest Dungeon 마을과 데스 스트랜딩 터미널이 이렇게 한다. 먼저 이걸로 시작하고, 전투나 탐색이 필요한 건물만 공용 틀 공간을 연다. 데스 스트랜딩이 "텅 빈 묘지 같다"는 평을 받았으니 패널에도 사람과 업장의 흔적(문구·아이콘)을 넣자.
5. **밖에서 보는 모습은 창문에 interior mapping 셰이더를 쓰거나, Watch Dogs식 "스캔하면 건물 안 정보가 보임"으로 처리하면 "안이 있다"는 느낌을 싸게 줄 수 있다.** 다만 interior mapping은 들어갈 수 없는 겉모습 효과일 뿐이다. 그리고 실제 사진이 아니라 용도별로 그린 텍스처만 써야 한다(항공·위성 사진 금지 규칙).

---

### 확인 못 한 것(표에서 뺌)

- 젤다(신들의 트라이포스·꿈꾸는 섬)의 집 내부가 별도 방으로 처리되는지: 검색으로 확인하지 못했다. BotW 건물 진입 방식도 출처를 못 찾았다.
- GTA V에서 들어갈 수 있는 건물의 비율이나 개수: 출처를 못 찾았다.
- three.js·PixiJS·Godot의 라이선스 원문: 이번 검색 결과에 나오지 않았다(일반적으로는 MIT로 알려져 있으나 이번에 확인하지 않음).
- PlayCanvas 에디터 가격, Cocos Creator 라이선스 원문, Godot 빈 웹 내보내기의 공식 용량.
- 모바일 RPG에서 "건물 진입 = 2D 일러스트 화면" 방식을 다룬 개발 글(Darkest Dungeon 외 사례를 찾지 못함).
- Riot·Gaffer·utsubo 글의 본문: 호스트가 막혀서 본문은 열지 못했고 검색 요약만 썼다.

## R14 상성(속성 유불리)과 옵션 과다 비판

조사일 2026-12-13. 방법: WebSearch 만 씀. WebFetch 는 news.blizzard.com · wowhead.com · icy-veins.com · gamedeveloper.com 이 이 환경에서 막혀(호스트 해석 실패) 본문을 하나도 못 열었다.
→ **아래 표는 전부 검색 요약으로 판단한 것이다(본문 직접 확인 0건).** 그중 근거가 플레이어 포럼·한 사람 의견뿐인 줄은 `[포럼]`, 2차 전달(인터뷰를 남이 옮김 등)은 `[2차]` 로 따로 표시했다. 검색에서 확인 못 한 것(Halls of Torment 의 속성 구조, Brotato 적 저항 유무, 서머너즈 워 배율 등)은 표에서 뺐다.
줄 앞 번호(D1, P3 …)는 마지막 "제안"의 근거 번호다.

---

### 1) 디아블로 4 — 옵션 비판의 실제 내용과 바뀐 것

| # | 시점 | 구조 | 플레이어가 보는 것 | 효과·비판 | 출처 |
|---|---|---|---|---|---|
| D1 | 출시(2023.6) | 아이템마다 옵션 여러 줄. 조건부 옵션이 많음: "부상 적(체력 35% 이하)에게 피해", "건강(80% 이상)할 때", "취약 적에게", "가까운/먼 적에게" 등 | 비슷비슷한 % 줄이 잔뜩, 조건이 언제 켜지는지 게임 안 설명이 거의 없음(부상 상태 툴팁 없음) | 비판은 **개수 + 조건부 + 작은 수치**에 몰림: "옵션이 많아 복잡하고 헷갈리면서 동시에 지루하다", 조건부 스탯은 "무작위이고 헷갈린다", 포럼에선 "+0.2% 치명 피해(특정 조건 적에게)" 같은 건 체감되는 강화가 아니라는 조롱 `[포럼]`. 피해 계산상 곱연산 몇 개만 쓸모 있다는 지적 `[포럼]` | https://mein-mmo.de/en/why-does-the-game-insist-on-being-so-boring-items-frustrate-players-in-diablo-4,1087697/ · https://charlieintel.com/diablo/diablo-4s-boring-unique-items-are-putting-players-to-sleep-302220 · https://us.forums.blizzard.com/en/d4/t/stop-being-general/103943 · https://www.gfinityesports.com/article/diablo-4-injured-meaning |
| D2 | 시즌 1(2023.7) | "취약" 조건 피해가 너무 커서 모든 빌드가 취약을 걸어야 했음 | — | 블리자드가 취약을 너프해 "필수 조건(hard requirement)"이 덜 되게 함 → **조건부 옵션이 실제로는 '숙제'가 됐다**는 사례 | https://gamesradar.com/diablo-4-season-1-patch-nerfs-vulnerable-to-make-it-less-of-a-hard-requirement-for-builds |
| D3 | 시즌 2(2023.10, 1.2.0) | 원소 저항: 곱연산·상한 없음 → 합연산, 기본 상한 70%(최대 85%). 세계 등급 3·4에서 모든 원소 저항 -25%/-50%. 방어도는 물리만 막게 바뀜 | 원소별 저항 % | 블리자드 스스로 "저항이 다른 피해 감소 스탯보다 못하다"고 인정(2023.6 모닥불 대화)하고 고침. 즉 출시판 저항 문제는 **"너무 많아서"가 아니라 "쓸모없어서"** | https://www.wowhead.com/diablo-4/it/news/resistances-to-be-adjusted-for-higher-world-tiers-diablo-4-season-2-333529 · https://www.icy-veins.com/d4/news/diablo-4-season-2-campfire-chat-summary-october-10th/ · https://blizzardwatch.com/2023/10/16/diablo-4-totally-changing-resistances-armor-work-patch-1-2-season-2 |
| D4 | 시즌 4 "Loot Reborn"(2024.5, 1.4.0) | 전설 옵션 3줄, 희귀 2줄로 줄임. **조건부 옵션 다수 삭제**, 대부분 "피해 증가·주 능력치·최대 생명력" 같은 단순 옵션으로. 남은 조건부는 소수만 '담금질(Tempering)' 옵션으로. 담금질(옵션 추가)·명품화(수치 강화) 도입. 드롭 수 감소 | 줄 수 적고 숫자 큰 아이템 | 공개 테스트 서버를 거친 첫 시즌. 스팀 평가 '복합적'→'대체로 긍정적', 스팀 동시 접속 최고치. 리뷰: "옵션 수를 줄여 더 단순하고 이해하기 쉬워졌다". 남은 비판은 시즌 고유 콘텐츠 부족, 후반 전설 품질, "비고 지루하고 반복적" 같은 것 — **상성·원소가 사라져 밋밋해졌다는 비판은 검색에서 못 찾음** | https://vulkk.com/2024/05/04/diablo-4-update-1-4-0-changes-and-patch-note-overview/ · https://maxroll.gg/d4/news/the-itemization-campfire-chat-wrap-up · https://www.sportskeeda.com/mmo/5-biggest-changes-coming-diablo-4-season-4 · https://www.gamespot.com/articles/diablo-4-season-4-loot-overhaul-is-going-over-very-well-with-fans/1100-6523491/ · https://www.gamesradar.com/games/diablo/good-diablo-4-season-4-vibes-keep-coming-as-steam-reviews-recover-to-mostly-positive-and-the-action-rpg-hits-a-new-all-time-peak · https://dexerto.com/diablo/diablo-4-players-slam-season-4-endgames-trash-legendary-items-2764092 · https://www.inverse.com/gaming/diablo-4-season-4-loot-reborn-review |
| D5 | 시즌 11(2025.12, 2.5.0) 방어 개편 | 방어도·저항을 **수치(레이팅)+체감 감소**로. 방어도가 모든 피해 유형을 줄임. 고문 단계별 방어도·저항 감점 삭제. 피해 감소 스킬·정복자 노드는 방어도/전체 저항 곱 보너스로 바꿈. 물리 저항 추가. 새 스탯 **'강인함(Toughness)'** = 방어도·생명력·저항·피해 감소를 합친 실효 체력 근사치 | 숫자 하나로 "얼마나 단단한가" | 이유(개발자): 난이도·고문 단계가 늘자 옛 체계가 제대로 작동 못 함. 반응은 엇갈림: "저항 %는 원래 별 도움 안 됐다, 순이득"(Sportskeeda 필자) vs "강인함 숫자가 실제 전투 체감과 다를 수 있다"(부스팅 업체 블로그) | https://www.icy-veins.com/d4/news/diablo-4s-biggest-defense-rework-ever-lands-in-season-11/ · https://www.icy-veins.com/d4/news/why-diablo-4-is-redesigning-monsters-and-defenses-in-season-11/ · https://www.sportskeeda.com/mmo/diablo-4-how-damage-resistance-reworked-season-11 · https://icy-veins.com/d4/news/toughness-in-diablo-4-helpful-metric-or-just-a-number/ · https://boostmatch.gg/blog/diablo-4/articles/diablo-4-toughness-stat-guide |
| D6 | 시즌 15(검색 시점 최신) | 단일 원소 저항 옵션이 '전체 저항' 옵션보다 값이 너무 낮아 "거의 쓸모없다" → 크게 올림(패치 노트엔 없고 테스트 서버에서 발견) | — | 저항 관련 불만은 끝까지 **"원소별 저항이 쓸모없다/전체 저항 하나면 된다"** 쪽. 원소별로 맞춰 끼는 재미 요구는 아님 | https://www.icy-veins.com/d4/news/diablo-4-players-found-a-resistance-change-blizzard-never-announced/ · https://kami-labs.fr/en/diablo-4/diablo-4-resistances-saison-15-buff-non-annonce/ · https://us.forums.blizzard.com/en/d4/t/feedback-single-resistances-on-equipment-feel-almost-worthless-lets-improve-this-a-bit/229157 |
| D7 | 원소(상성)의 위치 | 불·냉기·번개·암흑·독 피해 유형은 있으나 **몬스터별 원소 약점이 화면에 드러나지 않음**(숨은 저항이 있다는 포럼 글) | 피해 유형 이름만 | 비판은 "상성이 없어졌다"가 아니라 "원소가 **원소라서 있을 뿐**, 각자 고유 효과·상호작용이 없다", "게임이 피해 유형을 거의 설명 안 한다", 레딧 "이상하고 쓸모없다" `[포럼]`. 독이 유독 세다는 불균형 불만 | https://us.forums.blizzard.com/en/d4/t/why-is-every-single-mob-in-pit-40-damage-resist-why-no-firecoldshadowpoisonlightning-resist/225368 · https://us.forums.blizzard.com/en/d3/t/diablo-4-elements-effect/5969 · https://www.sportskeeda.com/mmo/what-physical-non-physical-damage-diablo-4 · https://www.dexerto.fr/diablo-4/les-degats-elementaires-de-diablo-4-sont-dans-la-ligne-de-mire-des-joueurs-1508751/ · https://www.charlieintel.com/diablo/diablo-4-players-feel-poison-damage-is-broken-in-the-game-303458/ |

**1번 정리**: 옵션 비판의 핵심은 ①줄 수 ②조건부 옵션 ③체감 안 되는 작은 수치였다. 저항은 별개 갈래로, "많아서"가 아니라 "약해서·쓸모없어서" 비판받았고 시즌 2·11·15에 걸쳐 고쳤다. 디아 4는 처음부터 '적마다 약점이 다른' 상성을 보여 주지 않았으므로 시즌 4 단순화로 상성이 사라진 것이 아니고, 그런 비판도 검색에서 나오지 않았다. 원소 쪽 불만은 "원소마다 고유한 맛이 없다"였다.

---

### 2) 상성이 있는 게임들 — 구조와 효과·비판

| # | 게임 | 구조 | 플레이어가 보는 것 | 효과·비판 | 출처 |
|---|---|---|---|---|---|
| P1 | 패스 오브 엑자일 1·2 | 원소 저항 3종(화염·냉기·번개) 상한 75%(최대 90%) + 카오스 저항. PoE2 는 막(Act)마다 원소 저항 -10% 감점, 막 보상으로 +저항 | 장비 옵션에 저항 %, 캐릭터 창 저항 숫자 | "저항 채우기에 옵션 칸을 너무 많이 써서 장비 선택이 좁아진다", PoE2 는 제작대(저항 붙이기)가 없어 "저항 상한 맞추기가 끔찍하다", "필수 스탯은 선택이 아니다". 신규 유저는 막 감점을 눈치 못 채고 죽음 `[포럼]` | https://www.pathofexile.com/forum/view-thread/3629096 · https://pathofexile.com/forum/view-thread/3629096/page/3 · https://www.pathofexile.com/forum/view-thread/3639064 · https://mobalytics.gg/poe-2/guides/resistances |
| P2 | 패스 오브 엑자일(원소 상태이상) | 원소마다 고유 효과: 화염=점화(지속 피해), 냉기=냉각·동결(행동 정지), 번개=감전(받는 피해 증가) | 적 위 상태 아이콘 | 원소가 **'무엇을 막느냐'보다 '무엇을 하느냐'**로 구분됨 — 상성표 없이도 원소 특색이 생기는 방식 | https://www.poewiki.net/wiki/Ailment · https://www.poe2wiki.net/wiki/Elemental_Ailments · https://mobalytics.gg/poe-2/guides/ailments |
| P3 | 라스트 에포크 | 저항 7종(화염·냉기·번개·물리·공허·독·사령) 상한 75%. 적이 구역 레벨당 1% 관통(상한 뒤 적용) | 7개 저항 숫자 | "저항은 방어라기보다 **세금**", "75% 상한 7개는 PoE 3개보다 훨씬 쉽게 죽은 스탯이 된다". 반론: 직업 저항·세트로 어렵지 않다, 실제로는 짝지어져 3개쯤 `[포럼]` | https://forum.lastepoch.com/t/are-there-too-many-resistance-stats/25330 · https://forum.lastepoch.com/t/too-many-defensive-layers/73534/9 · https://steamcommunity.com/app/899770/discussions/0/5446521858555769039 |
| P4 | 그림 던 | 피해·저항 유형 8~10종(화염·냉기·번개·산·관통·출혈·활력·이더·혼돈 등) + 군중제어 저항 | 저항 칸 다수 | 개발자: "피해 유형이 너무 많으면 빌드 짜기를 오히려 방해하고 일반 플레이어가 해석하기 어렵다". 개발진이 "너무 많아졌다, 후속작이면 줄일 것"이라 했다는 전언 `[2차]`. "저항이 모자라 쓸 수 없는 에픽·전설이 많다", 신규 유저가 1막에 저항을 모르면 계속 죽는다 `[포럼]` | https://forums.crateentertainment.com/t/grim-dawn-faq-compilation-of-dev-feedback/99268/4 · https://steamcommunity.com/app/219990/discussions/0/6333797474867133500 · https://forums.crateentertainment.com/t/ridiculous-over-emphasis-on-resists/39274 · https://forums.crateentertainment.com/t/new-player-game-has-no-focus/34035 |
| P5 | 디아블로 2(·레저렉션) | 지옥 난이도 몹에 원소/물리/마법 **면역**(저항 100% 초과) | 몹 이름 밑 "불 면역" 등 | "한 원소에 몰아주라고 시너지를 만들어 놓고 면역으로 벌준다 — 둘 중 하나만 있어야 했다", "다른 원소를 섞거나 인피니티(면역 깨는 룬워드)를 쓰는 수밖에", "면역은 난이도가 아니라 지루함" `[포럼]`. 옹호: 보스엔 면역 없음, 용병·대체 빌드로 해결 | https://us.forums.blizzard.com/en/d2r/t/get-rid-of-synergies-or-immunities/109584 · https://us.forums.blizzard.com/en/d2r/t/could-we-please-get-rid-of-immunes/125881?page=8 · https://us.forums.blizzard.com/en/d2r/t/monster-immunities/261 |
| P6 | 디아블로 2 레저렉션 2.5(2022) | **분쇄 부적(Sunder Charm)** 6종: 가방에 있으면 특정 면역을 깸(본인만). 2.6 에서 드롭처 확대 | 부적 하나 | 블리자드 명시 목적: "빌드 다양성을 높이려고" — 면역이 빌드를 묶는다는 걸 인정한 해결책 | https://news.blizzard.com/en-us/article/23827590 · https://maxroll.gg/d2/resources/sundered-charms |
| P7 | 디아블로 3 | 면역 없앰, 대신 저항(레벨 따라 증가). 무기 원소 비중도 낮춤 | — | 개발진: "어떤 빌드로는 말 그대로 못 잡는 몹을 만들고 싶지 않다", 대신 몹 능력으로 직업마다 다른 위협을 줌. 반대로 '단순화(dumbed down)' 사례로 계속 거론됨 `[2차: 팬 위키 정리]` | https://di.diablowiki.net/Immune · https://us.forums.blizzard.com/en/d3/t/unpopular-opinion-bring-immune-monsters-back/10015 |
| P8 | 몬스터 헌터(월드~와일즈) | 몬스터·부위별 속성 약점(별 1~3), 속성 무기 | 수렵 노트의 약점 별 | 전통적으로 "무속성(물리) 메타, 속성은 기껏 중간"; 와일즈는 약점 별3 맞는 무기면 속성이 기본값이라는 가이드도 있음. 약점 별1은 사실상 약점 아님 `[포럼 다수]` | https://steamcommunity.com/app/2246340/discussions/0/596267713823772663 · https://www.sportskeeda.com/esports/how-elemental-damage-work-monster-hunter-wilds · https://techwiser.com/monster-hunter-wilds-elemental-vs-raw-weapon-damage-which-one-is-better/ |
| P9 | 몬스터 헌터 와일즈 | 무기 2개 휴대, 탈것(세크레트) 위에서만 교체 | 주·보조 무기 | 개발자 팁: "좋아하는 무기 종류를 속성만 다르게 두 개 들고 가라". 예: 네르스킬라는 불 약점 → 껍질 부수면 번개 약점 — **싸움 중 약점이 바뀌어 교체할 이유를 만듦** | https://news.xbox.com/en-us/2025/02/28/monster-hunter-wilds-tips-from-developers/ · https://mobalytics.gg/mhw/guides/how-to-swap-two-weapons |
| P10 | 원신 | 캐릭터마다 원소 1개, 원소끼리 **반응**(증발·융해·과부하 등), 같은 원소 둘이면 공명 | 원소 오라 표시, 반응 글자 | 파티 짜기가 "원소 조합" 중심 — 주 딜러 원소를 먼저 정하고 반응 맞는 서포터를 붙임. 상성(누가 누구를 이김)보다 **조합(둘을 섞으면 무엇이 됨)**이 축 | https://icy-veins.com/genshin-impact/elements-and-elemental-reactions · https://www.ibtimes.com/genshin-impact-elemental-resonance-guide-how-it-works-best-combos-3207776 |
| P11 | 포켓몬 본편 | 18타입(9세대 스텔라 포함 19), 상성표 289칸, 복합 타입 곱 | "효과가 굉장했다!" 문구 | 표를 직접 안 보여 주고 전투 피드백으로 약 10시간에 걸쳐 익히게 함(분석 글). 18타입은 외우거나 표를 찾아봐야 한다는 부담 지적 | https://saschb2b.github.io/game-mechanics/games/pokemon-rse/type-chart · https://bulbapedia.bulbagarden.net/wiki/Type_chart |
| P12 | 포켓몬 카드게임(TCG) | 18타입을 약 11개 에너지 타입으로 **묶음**(바위·땅·격투→격투, 물·얼음→물 등), 카드당 타입 1개 | 약점·저항 각 1개 | 디렉터 인터뷰 전언: "깊이는 두되 단순하게 하려고 줄였다" `[2차]`. 탁상에선 모든 상성을 기억하기 어렵다는 이유 | https://pokemondb.net/pokebase/140887/why-are-there-fewer-types-in-the-tcg-than-in-the-games · https://bulbapedia.bulbagarden.net/wiki/Type_(TCG) |
| P13 | 파이어 엠블렘 | 검>도끼>창>검 **3각 상성**. 풍화설월에서 뺐다가 인게이지에서 '브레이크'(유리한 상성으로 치면 적 반격 봉쇄)와 함께 복귀 | 공격 전 예측 화면의 화살표 | 풍화설월 제거는 "대담하지만 의견 갈림", 인게이지 복귀는 리뷰에서 대체로 환영("전통적 맛을 살림") | https://gamerant.com/fire-emblem-engage-weapon-triangle-balance-advantage-state-drawbacks/ · https://www.gamespot.com/articles/fire-emblem-engage-10-biggest-changes/1100-6510336/ · https://twinfinite.net/opinion/fire-emblem-engages-gameplay-leaves-three-houses-dust/ |
| P14 | 하데스 1 / 하데스 2 | 1편: 원소 상성 없음, 신마다 저주 상태이상(아레스 파멸, 데메테르 냉기, 디오니소스 숙취 등). 2편: 은혜마다 원소(불·물·흙·공기·에테르) 속성, **같은 원소 개수를 모으면 '주입' 은혜가 열림** | 은혜 카드의 원소 아이콘 | 1편은 원소 대신 '신(=효과 묶음)'이 특색을 맡음. 2편은 원소를 적 상성이 아니라 **빌드 모으기 조건**으로 씀 (1편 '의도적으로 원소를 뺐다'는 개발 의도는 확인 못 함) | https://gamerant.com/hades-all-status-curses-explained-guide/ · https://www.pockettactics.com/hades-2/boons · https://maxroll.gg/hades-2/guides/hades-2-boons-and-gods-guide |
| P15 | 뱀파이어 서바이버즈 | 원소 상성 없음. 적에게 '동결 저항·넉백 저항·디버프 저항·즉사 저항' 수치 | 보스가 얼지 않음 등 | 상성은 원소가 아니라 **"이 적에겐 이 효과가 안 먹힘"**(예: 보스 Hag 는 동결·넉백·디버프 저항) 정도로만 | https://vampire-survivors.fandom.com/wiki/Debuff_resistance · https://vampire-survivors.fandom.com/wiki/Enemies |
| P16 | 브로타토 | '원소 피해'는 원소 무기·화상에 붙는 **성장 스탯**(근접·원거리 피해와 같은 급) | 스탯 창 한 줄 | 원소 = 빌드 계열(무기 묶음 보너스)일 뿐, 적 약점·저항 체계는 검색에서 확인 안 됨 | https://brotato.wiki.spellsandguns.com/Elemental_Damage · https://brotato.wiki.spellsandguns.com/Stats |
| P17 | 아처로 | 판 안에서 고르는 원소 스킬: 화염(불붙임·지속), 번개(근처 적 연쇄), 독, 얼음 원·검 등 | 스킬 카드 | 등급표는 **원소 효과의 성능**(화염·번개 상위, 얼음 검 하위)으로 매김. 적 원소 약점 체계는 검색에서 확인 안 됨 | https://progameguides.com/mobile/archero-abilities-tier-list/ · https://www.gamezebo.com/walkthroughs/archero-skills-list-a-list-of-skills-and-what-they-do/ |

---

### 3) 상성이 단조로움을 막는 방식 — 유형별

| # | 방식 | 대표 게임 | 플레이어가 하는 일 | 효과·비판 | 출처 |
|---|---|---|---|---|---|
| S1 | 적마다 약점이 달라 **바꿔 끼게** 함 | 몬헌(P8·P9), 포켓몬 GO 레이드, AFK 저니 | 출발 전 무기/파티 교체, 와일즈는 싸움 중 교체 | 맞추면 이득이 분명할 때만 작동. 몬헌은 약점이 약하면(별1~2) 그냥 물리 무기로 감 | P8·P9, 4장 A1·A3 |
| S2 | **빌드 하나로 다 잡고**, 방어는 저항 상한 숙제 | PoE(P1)·라스트 에포크(P3)·그림 던(P4)·디아4 시즌2(D3) | 장비 옵션 칸을 저항으로 채움 | "세금", "필수 스탯은 선택이 아니다", 종류 많을수록 죽은 스탯 — 상성이 재미가 아니라 **장부 정리**가 됨 | P1·P3·P4·D3·D6 |
| S3 | **면역**(하드 카운터) | 디아2(P5) | 두 번째 원소를 섞거나 면역 깨는 장비 | "못 잡는 몹" → 짜증·빌드 강제. 해결: 디아3 면역 삭제·저항으로 대체(P7), 디아2R 면역 깨는 부적(P6), 하데스 등은 효과 저항만(P15). 설계 글: 하드 카운터는 양쪽 다 불만족, 상성이 너무 세면 **재미있는 결정이 캐릭터 고를 때 한 번뿐**이 됨, 답 없는 보스는 판을 망친 느낌 | https://waywardstrategy.com/2021/07/27/hard-counters/ · https://lawofgamedesign.com/2015/04/22/theory-doing-rps-right/ · https://www.gamedeveloper.com/design/rock-scissors-paper-design-in-jrpg-styled-games · https://critpoints.net/2025/05/06/building-counterplay-for-pvp-games |
| S4 | 원소가 **고유 효과**를 가짐(상성표 없이 특색) | PoE 상태이상(P2), 아처로(P17), DRG 서바이버(4장 A5), 하데스 1 저주(P14) | 원하는 손맛(지속딜·연쇄·감속)으로 원소를 고름 | 디아4 원소 불만("원소라서 있을 뿐", D7)의 정반대 해법 | P2·P17·P14·D7 |
| S5 | 원소 **조합·모으기** | 원신 반응(P10), 하데스 2 주입(P14), 브로타토 계열 보너스(P16) | 둘을 섞거나 같은 걸 모아 보너스 | 적 쪽 상성 없이도 선택에 의미가 생김 | P10·P14·P16 |

**상성 종류 수와 이해 난이도(찾은 자료만)**

| # | 게임 | 종류 수 | 자료가 말하는 것 | 출처 |
|---|---|---|---|---|
| N1 | 파이어 엠블렘 | 3(삼각) | 빼자 "의견 갈림", 되살리자 환영(P13) | P13 |
| N2 | 인디 몬스터 수집 게임 JourneyMon 개발 일지 | 소수 | "한 번 플레이로 파악할 만큼 단순하게", 불>물>풀 삼각을 튜토리얼로 재사용 | https://ilgingell.itch.io/journeymon-quick-start/devlog/990534/journeymon-devlog-2-designing-a-type-chart |
| N3 | PoE | 원소 3 + 카오스 1 | 라스트 에포크 7개와 비교해 "3개가 낫다"는 플레이어 비교(P3) `[포럼]` | P3 |
| N4 | AFK 아레나 | 진영 6개, 유리하면 +25% | "꽤 기본적, 경쟁작보다 빈약한 보너스"라는 평 | https://gamerempire.net/afk-arena-faction-advantages-guide/ · https://afk-arena.fandom.com/wiki/Faction |
| N5 | 라스트 에포크 | 7 | "죽은 스탯 되기 쉽다" `[포럼]` | P3 |
| N6 | 그림 던 | 8~10 | 개발자도 "너무 많으면 해석이 어렵다"(P4) | P4 |
| N7 | 포켓몬 본편 / TCG | 18 / 약 11 | 본편은 10시간 피드백으로 익힘, 카드게임은 단순하게 하려 묶음(P11·P12) | P11·P12 |

(수치로 "몇 개부터 어렵다"를 측정한 연구는 찾지 못했다.)

---

### 4) 자동 공격(이동·자동 전투) 게임에서 상성을 쓰는 방식

| # | 게임 | 구조 | 플레이어가 상성에 맞춰 하는 일 | 효과·비판 | 출처 |
|---|---|---|---|---|---|
| A1 | AFK 아레나 / AFK 저니(자동 전투 수집형) | 진영 상성 +25% 피해, 팀 구성 보너스 | **전투 전 팀 교체**(저니는 특정 스킬 필요 시 바로 교체하라고 안내) | 상성 보너스 25% 는 "빈약"하다는 평(N4). 자동 전투에선 결정이 편성 단계로 몰린다는 일반 비판(다른 게임 사례) | https://afk-arena.fandom.com/wiki/Faction · https://www.prydwen.gg/afk-journey/guides/beginner-guide · https://medium.com/ggdigest/auto-battling-your-way-to-victory-is-not-a-good-design-109937a1f236 |
| A2 | 레이드: 섀도우 레전드 | 전투 전 팀 설정 버튼 | 전투 전 교체 | — | https://forum.plarium.com/raid-shadow-legends/843_news/20589_update-highlights-4-30/2 |
| A3 | 포켓몬 GO 레이드 | 보스 타입 고정, 18타입 상성 | **레이드 전 배틀 파티(6마리) 편성**, 미리 '카운터 파티' 여러 개 저장 | 초기 '자동 선택'이 상성·기술을 무시해 비판 → 2017 에 상성 반영하게 고침(그래도 기술은 무시). "주변 다수가 상성을 모르고 자동 선택에 맡긴다" `[포럼]` | https://gamerant.com/pokemon-go-auto-pick-raid-battles/ · https://comicbook.com/gaming/news/pokemon-go-chansey-raids · https://bleedingcool.com/games/why-to-ignore-recommended-suggestions-in-pokemon-go-raids |
| A4 | 아처로 | 판 안 스킬 선택에 원소 효과 | **판 안에서 원소 효과 고르기**(상성 맞추기보다 효과 성능 기준) | P17 | P17 |
| A5 | 딥 락 갤럭틱: 서바이버(자동 사격 생존류) | 피해 유형 5종: 냉기(감속·동결), 화염(지속 피해), 산(표식 — 집중 공격), 전기(주변 연쇄 + 치명 증가), 플라스마 | 무기·업그레이드로 유형 고르기 | 유형마다 **효과가 다름**. 본편은 적별 유형 저항·약점이 있으나 서바이버의 적별 표는 확인 못 함 | https://estnn.com/deep-rock-galactic-survivor-damage-types · https://itemlevel.net/deep-rock-galactic-survivor-all-damage-types-explained/ · https://deeprockgalactic.wiki.gg/wiki/Damage |
| A6 | 하데스 2 | 원소 = 은혜 모으기 조건 | 판 안 은혜 고를 때 원소 개수 맞추기 | P14 | P14 |
| A7 | 뱀파이어 서바이버즈 | 원소 없음, 보스의 효과 저항 | 사실상 없음(동결 무기가 보스에 안 먹힘을 감수) | P15 | P15 |

**4번 정리**: 자동 공격·자동 전투 게임에서 상성에 맞추는 행동은 거의 다 **판(전투) 시작 전 편성·장착 교체**(A1~A3) 아니면 **판 안 스킬 고르기에서 원소 '효과' 고르기**(A4~A6)다. 적 쪽 약점에 실시간으로 맞추는 사례는 찾지 못했다. 생존류(뱀서·브로타토·아처로)는 적 원소 약점을 거의 안 쓰고 원소를 효과·빌드 계열로 쓴다.

---

### 기획자 질문에 대한 답 — "옵션이 많아 비판받은 게 상성 문제였나?"

**아니오(대부분) / 일부만 관련.**
- 디아 4 옵션 비판은 ①줄 수 ②"취약·부상·가까운 적에게" 같은 조건부 옵션 ③체감 안 되는 작은 수치였다(D1·D2). 시즌 4 는 줄 수를 3/2 로 줄이고 조건부 대부분을 단순 옵션으로 바꿔 호평받았다(D4).
- 저항은 따로 비판받았는데, 내용은 "원소 저항이 다른 방어보다 약하다·단일 원소 저항은 쓸모없다"였지 상성 재미 문제가 아니었다(D3·D5·D6). 디아 4 는 적별 원소 약점을 애초에 보여 주지 않아 단순화로 없어진 상성이 없고, "상성이 없어져 밋밋하다"는 비판도 찾지 못했다(D4·D7).
- 다만 "특색 없음" 걱정은 근거가 있다: 디아 4 원소 불만은 "원소가 **고유 효과 없이** 이름만 다르다"였다(D7). 즉 위험은 '상성 삭제'가 아니라 '원소마다 맛이 없는 것'이다.

### 우리 설계에 줄 제안

1. 방어는 계속 "버틸 수 있는 양" 숫자 하나로 둔다. 원소별 저항 상한 채우기는 어느 게임에서도 "세금·장부 정리"로 비판받았고, 디아 4 도 결국 '강인함' 한 숫자로 모았다 (D3·D5·D6·P1·P3·P4).
2. 특색은 상성표가 아니라 **원소마다 다른 효과**로 낸다: 예) 불=지속 피해, 얼음=느리게, 번개=옆으로 튐. 이동만 하는 조작에서도 손맛이 달라진다 (P2·P17·A5·D7).
3. 상성을 넣는다면 **3가지 삼각 하나**, 유리 +30% 안팎의 '부드러운' 차이만. 면역(0 피해)은 두지 않는다 — "못 잡는 적"은 디아 2 이후 계속 짜증 요인이었고 디아 3·D2R 이 직접 없애거나 깨는 수단을 넣었다 (P5·P6·P7·S3·N1·N2).
4. 상성에 맞추는 시점은 **판 시작 전 장착 교체**(다음 구역 적 원소를 출발 화면에 보여 줌) + 판 안 스킬 고르기. 판 안 실시간 대응은 자동 공격 게임 선례가 없다. '추천 장착' 버튼을 둔다면 상성을 반영해야 한다(포켓몬 GO 자동 선택 비판) (A1~A4·A3).
5. 조건부·소수점 옵션은 만들지 않는다 — 시즌 1 '취약'처럼 조건부가 결국 필수 숙제가 된다 (D1·D2·D4).
6. (뒤로 미룸) 원소끼리 섞거나 같은 원소를 모으면 보너스가 붙는 '조합' 방식이 적 쪽 상성 없이도 고르는 맛을 준다 — 나중에 검토 (P10·P14·S5).

---
막힌 곳: news.blizzard.com · wowhead.com · icy-veins.com · gamedeveloper.com 본문 열기 불가(이 세션 네트워크 허용 목록 밖). 블리자드 1.4.0 패치 노트의 '삭제된 조건부 옵션 목록'과 하데스 1 원소 미채택 의도, Halls of Torment 구조는 확인 못 해 뺐다.

## R15 상성을 납득시키는 방식 — 스타크래프트·롤·롤토체스·에이지·토탈 워·파이어 엠블렘

조사일 2026-12-13. 방법: WebSearch 만 씀(본문 직접 확인 0건, 검색 요약으로 판단). 배경: 원소·물질로 짠 상성 넷(전기·기계·전파·코드, 살·쇠·코드, 열·전기·냉각, 해킹 셋)이 모두 인과가 맞지 않아 기각됨.

| # | 게임 | 상성의 축 | 이유가 납득되는 방식 | 출처 |
|---|---|---|---|---|
| S1 | 스타크래프트 1 | 공격 방식 3(일반·진동·폭발) × 몸 크기 3(소·중·대). 폭발은 대형 100%·중형 75%·소형 50%, 진동은 소형 100%·중형 50%·대형 25%. 고리 아님(표) | 크기와 장갑이라는 **몸의 성질**과 공격 방식이 맞물림. 블리자드: 적 유닛 종류와 보너스 피해를 보고 뽑으라 | https://liquipedia.net/starcraft/Damage_Type · https://classic.battle.net/scc/GS/damage.shtml · https://news.blizzard.com/en-us/article/5740272/game-guide-terran-unit-combos |
| S2 | 스타크래프트 2 | 몸 성질 태그(경장갑·중장갑·생체·거대) + 태그별 추가 피해(예: 불곰 +중장갑, 화염차 +경장갑) | 「중장갑엔 관통」 같은 몸 성질 기준. 커뮤니티 일부는 1편보다 단조롭다고 봄 `[포럼]` | https://liquipedia.net/starcraft2/Marauder · https://starcraft.fandom.com/wiki/Light · https://tl.net/forum/starcraft-2/160624-broodwar-starcraft2-damage-types-and-inflation?view=all |
| S3 | 스타크래프트 종족 | 종족마다 장단점(테란 느리지만 다재다능, 저그 싸고 빨리 불어남, 프로토스 단단하지만 느림) | 종족 상성은 고정 배율이 아니라 **장단점의 대가**에서 생김 | https://news.blizzard.com/en-gb/starcraft/20961942/ · https://guildorder.com/games/sc2/wiki/race-overview |
| S4 | 리그 오브 레전드 | 역할군: 암살자는 원딜·마법사에 강함, 탱커·전사는 원거리에 고전, 근접한 마법사는 탱커에 짐. 위키: 각 역할군은 앞선 두 역할군에 카운터 | **거리·속도·단단함**의 맞바꿈. 라이엇은 카운터를 「위협을 줄이거나 넘는 행동·선택·전략」으로 봄 | https://leagueoflegends.fandom.com/wiki/Champion_classes · https://www.leagueoflegends.com/en-us/news/dev/quick-gameplay-thoughts-may-14/ · https://progameguides.com/league-of-legends-wild-rift/league-of-legends-wild-rift-all-classes-explained |
| S5 | 롤토체스(TFT) | 고정 상성표 없음. 상대를 정찰하고 **배치·아이템**으로 맞춤(암살자엔 뒷줄 보호, 회복 많은 상대엔 치유 감소) | 「무엇이 무엇을 이긴다」가 아니라 「상대가 하는 일을 막는 수」 | https://mobalytics.gg/blog/tft-positioning-guide-how-to-get-the-most-from-your-units/ · https://mobalytics.gg/blog/tft/tft-how-to-counter-assassin-shade-comps/ |
| S6 | 에이지 오브 엠파이어 2·4 | 공격 등급 × 방어 등급. 창병 → 기병, 산병 → 궁수, 궁수 → 창병. 4편: 창병은 기병에 3배, 궁수에게 2배로 맞음 | 무기와 몸(갑옷·말)의 성질로 설명됨 | https://liquipedia.net/ageofempires/Armor_class · https://ageofempires.fandom.com/wiki/Attack_(Age_of_Empires_IV) · https://divy1211.github.io/AoE2DE_UGC_Guide/general/damage_calculation/ |
| S7 | 토탈 워 | 창 → 기병 → (칼·궁수) → 창. 아카데미: 기병은 창에 막히고, 창은 칼에 밀리고, 칼은 궁수에 약하고, 궁수는 기병에 약함 | **실제 역사**: 창벽이 기병 돌격을 멈춤. 다만 단순화라는 역사가 비판 있음 | https://academy.totalwar.com/?p=210 · https://wiki.totalwar.com/w/Pikemen_(M2TW_unit).html · https://acoup.blog/2022/04/01/collection-total-wars-missing-infantry-type/ |
| S8 | 파이어 엠블렘 | 검 → 도끼 → 창 → 검 | 디렉터(풍화설월): 「양식화된 장치이고 현실적이지 않다」. 풍화설월은 삼각을 뺌 | https://fireemblemwiki.org/wiki/Weapon_Triangle · https://nintendoeverything.com/fire-emblem-three-houses-director-on-why-the-game-doesnt-use-the-weapon-triangle/ |
| S9 | 설계 일반 | 가위바위보 = 비이행 게임. 순환이면 「한 가지가 다 이기는」 일이 없음 | 대처 수단 없는 상대는 짜증, 고정 순환은 「정답 외우기」로 무너질 수 있음 | https://en.wikipedia.org/wiki/Intransitive_game · https://www.gamedeveloper.com/design/rock-paper-scissors---and-why-games-don-t-really-get-it |

**정리**
- 납득되는 상성은 원소·물질이 아니라 **몸의 성질과 싸우는 방식**에서 나온다(S1·S2·S4·S6·S7). 원소 고리는 파이어 엠블렘 제작진도 「현실적이지 않다」고 함(S8).
- 고리가 생기는 곳은 **맞바꿈**이 있을 때다: 빠르면 약하고, 단단하면 느리고, 멀리 치면 가까이 약하다(S3·S4·S7). 세 게임(토탈 워 역사, 롤 역할군, 에이지)이 같은 꼴로 모인다: **단단함 → 돌진 → 원거리 → 단단함**.
- 스타크래프트 식(공격 방식 × 몸 크기·장갑)은 고리가 아니라 표다. 고리 위에 덧붙이는 2층으로는 쓸 수 있다.
- 롤토체스 식은 고정표 대신 상대를 보고 배치·아이템을 바꾸는 것. 우리 게임의 「균열 입구에 주 유형 표시 → 들어가기 전 개조 바꾸기」와 같다.

## R16 상식으로 원소 상호작용 — 야숨·디비니티

조사일 2026-12-13. 방법: WebSearch 만 씀(본문 직접 확인 0건). 배경: R15 의 역할 상성(장갑·돌진·원거리)이 스킬과 따로 놀고 해킹 테마와 무관해 보류.

| # | 게임 | 구조 | 출처 |
|---|---|---|---|
| E1 | 젤다 야숨 | 화학 엔진(물리 엔진과 따로): 불·물·얼음·바람·전기가 물체 상태를 바꿈. 규칙 셋 — 원소가 물체 상태를 바꾼다, 원소끼리 상태를 바꾼다, 물체끼리는 못 바꾼다(GDC 2017 발표) | https://gamesbeat.com/the-legend-of-zelda-breath-of-the-wild-makes-chemistry-just-as-important-as-physics/ · https://zeldauniverse.net/features/simple-complexity-how-breath-of-the-wilds-simple-systems-generate-infinite-fun/ · https://zeldawiki.wiki/wiki/Element |
| E2 | 젤다 야숨 | 전기: 쇠 무기는 벼락을 끌어들임, 감전되면 무기를 떨어뜨림 | https://saschb2b.github.io/game-mechanics/games/zelda-botw/chemistry-engine |
| E3 | 디비니티: 오리지널 신 1·2 | 바닥 상태: 물에 번개 → 감전 바닥(모두 감전·기절), 물에 불 → 김(불붙음 해제), 기름·독에 불 → 불붙음·폭발, 비 → 물 바닥·구름 제거 | https://larian.com/support/faqs/what-is-environment-interaction_35 · https://www.gamepressure.com/originalsinii/environmental-effects-and-combinations/zea274 · https://divinityoriginalsin.wiki.fextralife.com/Environmental+Effects |

**정리**: 두 게임 모두 상성표가 아니라 **원소가 상태를 바꾸는 짧은 규칙**을 쓰고, 규칙은 현실 상식(물에 전기가 통한다, 물을 부으면 불이 꺼지고 김이 난다)이다. 앞선 R14 의 원신 반응·PoE 상태이상과 같은 결이다.


## R17 동료·서브 캐릭터 육성 — 경험치 나누기, 장비 넘기기, 동료 시너지

조사일 2026-12-13. 방법: WebSearch 만 씀(본문 직접 확인 0건, 게임 사이트가 네트워크에서 막힘 — 모두 검색 요약 근거). 배경: 러너 한 명이 아니라 서브 캐릭터 여럿을 함께 키우고 데리고 다니며 시너지를 내는 안. 가챠는 원하지 않음. 안 맞는 장비를 서브에게 주어 키우고 싶음. 레벨을 플레이 시간 대비로 할지, 데리고 다니는 여럿 모두에게 시간을 쳐 줄지 고민.

### 가. 동료가 크는 방식(경험치)

| # | 게임 | 방식 | 평가 | 출처 |
|---|---|---|---|---|
| C1 | 디아블로 2 용병 | 용병이 잡으면 많이, 플레이어가 잡으면 적게 받음. 용병 레벨은 플레이어를 넘지 못함 | 용병 레벨이 뒤처진다는 포럼 글 | diablo2.wiki.fextralife.com/Mercenaries · classic.battle.net/diablo2exp/basics/hirelings.shtml |
| C2 | 포켓몬 6세대 이후 학습장치 | 싸우지 않은 포켓몬도 50%씩. 8세대부터 끌 수 없음 | 팀 레벨이 너무 높아져 너무 쉽다는 불만이 많음. 끌 수 있던 때는 난이도를 고를 수 있어 옹호 | pokecommunity.com/threads/310010 · gamerant.com(스칼렛·바이올렛 자동 전투와 학습장치) |
| C3 | 포켓몬 키우미집 | 맡긴 포켓몬이 플레이어 걸음마다 경험치 | 평가 자료 없음 | bulbapedia(Daycare center) |
| C4 | 페르소나 5 로열 | 대기 멤버 경험치가 관계 랭크에 따라 늘다가 10랭크면 전투 멤버와 같음 | 관계를 쌓으면 대기 멤버도 크는 해금형 | gamerant.com(P5R 경험치) · megamitensei.fandom.com/wiki/Party_Switch |
| C5 | 드래곤 퀘스트 11 | 대기 멤버도 경험치를 받음(양은 확인 못 함) | 평가 자료 없음 | kamigame.jp(控えキャラの経験値) |
| C6 | 파이널 판타지 12 | 대기 멤버는 레벨 경험치는 없고 기술 해금 점수만 받음 | 레벨과 기술 해금을 나눈 예 | finalfantasy.fandom.com/wiki/Final_Fantasy_XII_stats |
| C7 | 파이어 엠블렘 창염의 궤적 | 장 목표 보너스 경험치를 모아 거점에서 아무에게나 나눠 줌 | 플레이어가 고르는 「경험치 주머니」 | fireemblemwiki.org/wiki/Bonus_experience |
| C8 | 파이어 엠블렘 풍화설월 | 처치 경험치가 큼 | 강한 캐릭터가 다 잡아 후열이 안 큰다(한 명 쏠림) | samurai-gamers.com(Three Houses leveling) |
| C9 | 제노블레이드 3 | 보너스 경험치를 휴식처에서 원하는 멤버에게 | 공략마다 설명이 달라 확정 못 함 | goombastomp.com(XC3 bonus exp) |
| C10 | 몬스터 헌터 라이즈 동료 도장 | 파티에 없는 동료만 포인트로 훈련 | 약한 동료 따라잡기용 방치 훈련. 평가 자료 없음 | monsterhunterrise.wiki.fextralife.com/Buddy+Dojo |
| C11 | 어쌔신 크리드 브라더후드 | 견습생을 임무에 보내 경험치, 성공 확률 표시 | 새롭고 보람 있다 / 깊이 부족, 안 써도 깰 수 있음 | gamesradar.com(Brotherhood review) · cgmagonline.com |
| C12 | WoW 주둔지 추종자 | 시간제 임무에 보냄 | 하루에 여러 번 접속하게 함(「팜빌 같다」), 다른 놀이를 밀어냄 → 다음 확장팩에서 현역 수 제한 | engadget.com(2014 garrisons) · massivelyop.com(2016 garrisons) |
| C13 | 파이널 판타지 14 집사 | 탐사로 경험치, 집사 레벨은 플레이어의 그 직업 레벨을 넘지 못함 | 평가 자료 없음 | ffxiv.consolegameswiki.com/wiki/Retainer_Ventures |
| C14 | 드래곤즈 도그마 폰 | 다른 플레이어 세계에서 지식을 배워 옴 | 2편 핵심이라는 호평 / 대사 반복, 배움이 체감되지 않음 | shacknews.com(pawn quests) · gamesradar.com(pawns repeating) |
| C15 | 디아블로 4 용병(증오의 그릇) | 경험치 대신 친밀도. 고용 용병은 다 받고 지원군은 절반. 단계마다 기술 포인트, 5단계에 거래 | 데리고 다닌 정도에 따라 차등 | kotaku.com(VoH mercenaries guide) · game8.co(Diablo 4 477738) |
| C16 | 가디언 테일즈 | 무기 스킬은 리더만. 영웅마다 체인 스킬로 앞 상태이상을 이어받아 연계 | 동료 AI 불만 평가는 못 찾음 | guardian-tales.fandom.com/wiki/Party |
| C17 | 원신 | 교체식 파티, 캐릭터끼리 원소 반응. 레벨은 전투 + 경험치 책 | 교체·반응이 가장 만족스럽다 / 새 캐릭터 키우는 재료 반복이 고되다, 몇 명으로 쏠림 | pcgamer.com(Genshin grind) · thegamer.com(elemental switch) |
| C18 | 아처로 정령 | 최대 2마리가 따라다니며 자동 공격, 리더 공격력 일부를 물려받음 | 한 손 모바일에서 동료 수를 적게 둔 예 | gamezebo.com(Archero pet guide) |
| C19 | 뱀파이어 서바이버즈 | — | 후반 화면이 너무 복잡하다, 효과 숨기기 요청·모드 | steamcommunity.com/app/1794680(discussions) |
| C20 | 따라잡기 사례 | 새 동료를 파티 레벨에 자동으로 맞춤(Rise of the Third Power) / 늦게 합류한 동료가 1레벨(옥토패스 2) | 1레벨 합류는 불만 | steamcommunity.com/app/1971650(discussions) |

### 나. 장비 넘기기·여러 캐릭터·동료 시너지·얻는 법

| # | 게임 | 방식 | 평가 | 출처 |
|---|---|---|---|---|
| G1 | 패스 오브 엑자일 1·2 | 공유 보관함, 본캐가 주운 장비를 부캐가 꺼내 씀 | 부캐를 빨리 키움 / 캐릭터마다 캠페인을 처음부터 다시 해 지루하다는 불만이 수년째 | pcgamer.com(PoE campaign skip) · steamcommunity.com/app/2694490(discussions) |
| G2 | 디아블로 2 용병 장비 | 용병에게 갑옷·투구·무기. 오라 룬워드가 본캐 약점을 메움(번개 소서리스 + Infinity) | 시리즈에서 사랑받아 D4에 다시 들어옴 / 고용을 바꾸면 장비를 먼저 벗겨야 | gamesradar.com(D4 VoH mercenary) · gamerguides.com(D2R mercenaries) |
| G3 | 디아블로 3 추종자 | 시즌 23 개편으로 장비 칸 14개, 일부 효과가 플레이어에게 퍼짐 | 혼자 하는 사람 동기가 크게 늘었다 / 무적 유물이 사실상 필수(정답 하나로 몰림) | mein-mmo.de(season 23 solo) · icy-veins.com/d3/follower-skills-and-gearing-guide |
| G4 | 디아블로 4 용병 | 장비를 못 입힘, 친밀도·스킬 트리 | 가장 흥미로운 재도입 / D2·D3보다 줄었다 | stevivor.com(VoH review) · gamerguides.com(VoH review) |
| G5 | 디아블로 4 계정 명성 | 명성 보상이 계정 단위 | 부캐 부담 줄임 | maxroll.gg/d4/resources/renown |
| G6 | WoW 계승품 | 계정 공유 장비 + 경험치 보너스 → 뒤에 보너스 삭제 | 바뀐 뒤 쓸모가 없다 | us.forums.blizzard.com(heirloom changes) |
| G7 | WoW 전투부대 | 공유 은행, 평판 계정 단위, 부캐 반복 보상 줄임 | 다시 쌓기 괴로움이 줄었다 / 부캐를 할 이유가 남나 | worldofwarcraft.blizzard.com/news/24061008 · pcgamer.com(warbands) |
| G8 | 보더랜드 | 은행으로 캐릭터끼리 장비 넘김 | BL4 은행 구조에 반발 기사 | opencritic.com/news/21646 |
| G9 | 발더스 게이트 3 | 캠프에서 동료 교체·장비 나눔, 대화·퀘스트로 합류, 동료 최대 3명 | 공유 보관함 불편 → 패치로 보완 | bg3.wiki/wiki/Camp |
| G10 | 다키스트 던전 | 스트레스로 쉬는 영웅이 생겨 번갈아 씀 | 분위기 호평 / 다시 키우는 반복이 플레이를 억지로 늘린다 | honestgamers.com(Darkest Dungeon review) |
| G11 | XCOM 2 선택된 자의 전쟁 | 같이 출전한 병사끼리 유대 → 능력, 피로 | 병사에게 정이 든다 | pcgamesn.com(war of the chosen relationship) |
| G12 | 파이어 엠블렘 지원 | 가까이서 함께 싸우면 지원 수치 → 보너스·대화 | 캐릭터에 애착 / 보너스가 작다 | gamedeveloper.com(Fire Emblem support system) |
| G13 | 원신 원소 반응 | 다른 캐릭터의 물과 전기가 만나 감전, 젖은 적에게 번짐(획득은 가챠 — 피할 예) | 팀 짜는 재미가 큼 | icy-veins.com/genshin-impact/electro-charged-elemental-reaction |
| G14 | 디비니티: 원죄 2 | 한 동료가 물 바닥을 깔고 다른 동료가 전기로 터뜨림 | 대표 장점 | gamepressure.com/originalsinii/environmental-effects-and-combinations/zea274 |
| G15 | 롤토체스(TFT) | 같은 특성 유닛을 모으면 시너지 | 상점·아이템 운이 짜증 난다 | pcgamer.com(TFT overview) |
| G16 | 뱀파이어 서바이버즈 | 정해진 조합표로 무기 진화 | 이동만 조작해도 조합 찾는 재미 | vampire-survivors.fandom.com/wiki/Evolution |
| G17 | Yet Another Zombie Survivors / Tri Survive | 판 중 동료 2명 모집해 셋이 다님 / 탱커·딜러·힐러 시너지 | Cubed3 8/10 | cubed3.com(Yet Another Zombie Survivors) · store.steampowered.com/app/3072970 |
| G18 | 환상수호전 | 108명이 이야기·조건으로 합류 | 짧은 대화로도 개성 / 놓치면 영영 못 얻음, 게임 안 목록 없음 | gamespot.com(Suikoden V review) |
| G19 | 매스 이펙트 2 | 모집 미션으로 합류, 동료마다 충성 미션 | 게임의 최고 부분이라는 평 | rpgsite.net(ME2 loyalty missions) |

**정리**
- 경험치는 「나누면 한 명 쏠림(C1, C8), 다 주면 너무 쉬움(C2)」. 중간 해법은 데리고 다닌 동료는 다 받되 **본캐를 넘지 못하게**(C1, C13), 안 데리고 다닌 동료는 일부 + 따라잡기(C4, C15, C20).
- 키우는 재미는 레벨보다 다른 축(장비·기술 해금·관계)에 둔 예가 많다(C6, C15, G11, G12).
- 장비를 동료에게 입히는 방식은 호평(G2, G3), 못 입히게 한 D4 는 「줄었다」(G4). 다만 정답 하나로 몰리면 안 된다(G3).
- 부캐를 따로 처음부터 키우는 반복이 가장 큰 불만(G1, G7).
- 동료 시너지는 서로 다른 캐릭터의 속성이 만나는 반응이 대표(G13, G14) — 우리 CBT-08 과 같은 결.
- 방치 임무는 자주 접속하게 만들어 비판(C12), 피로·스트레스로 교대 강제는 억지 반복 비판(G10).
- 한 손 모바일은 동료를 적게(C18), 화면 복잡 대비(C19).
