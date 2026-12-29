# 핵앤슬래시 모드 — 분석 기록 (POE2와 다른 게임 비교)

2026-12-11 대화에서 나온 분석을 남긴 것. 결정은 `README.md`, 근거와 비교는 여기. 「근거」는 검색으로 확인한 것, 「판단」은 추정이다.
검색은 대부분 기사·인터뷰 2차 보도라 개발진의 직접 설계 문서는 아니다.

## 0. 분석 원칙 (사용자 지적)
- 왜가 없는 결론은 안 된다(사용자 "왜가 없는 결론은 내가 제일 싫어하는건데").
- 「시간 때우기 = 단순」은 근거 없는 비약이었다. 사용자 말: "가끔하더라도 계속하면 숙련도가 올라가는데", "POE2로 얘기한거는 해보고 싶은데 너무 어려워보여서 좀더 쉬운 버전을 요구한거지". → 목표는 숙련을 없애는 게 아니라 **한 번에 신경 쓸 것을 줄이는 것**.
- 모든 축을 뱀서와 비교하지 않는다. 축마다 맞는 게임을 골라 비교한다. 뱀서는 판이 짧아서 비가역 선택이 가능한 구조라는 조건부 사례다.
- 질문 순서: ① POE2는 왜 그렇게 했나 ② 다른 게임은 쉽게 느끼게 하면서도 노력이 필요하게 어떻게 했나 ③ 우리는 어떻게 적용하나.

## 1. POE2는 어떤 게임인가
무료 핵앤슬래시 액션 RPG. 2026-12-11 에 1.0 정식 출시(5·6막, 듀얼리스트·쉐도우 클래스, 새 리그 추가). 몹을 잡아 장비를 모으고 캐릭터를 조립해 더 강한 지역과 보스에 도전한다. 디아블로 2 뼈대에 엘든링식 보스전 감각을 섞었다는 평가.

## 2. 조작 수준 5단계
| 단계 | 플레이어가 하는 것 | 예시 | 숙련이 자라는 곳 |
|---|---|---|---|
| 0 | 들어가기 전 구성만 | 방치형 | 구성 판단 |
| 1 | 이동만, 공격 자동 | 뱀서라이크 | 위치 선정 |
| 2 | 이동 + 스킬 1~2개 수동 | 모바일 핵슬 | 타이밍 |
| 3 | 이동 + 회피 + 스킬 3~4개 | 하데스류 | 피하며 공격 |
| 4 | POE2 풀 조작 | POE2 | 전부 |
- 어려워 보이는 원인(판단): 동시에 할 일이 많음, 실수가 바로 죽음, 시작점이 없음.
- **결정: 1단계로 시작**, 기술마다 자동/수동 속성을 두어 나중에 늘릴 수 있게 설계(판단).

## 3. 두 개념 구분 — 확정 단위와 반복 단위
- 확정 단위: 선택과 결과가 확정되는 구간 → 「되돌릴 수 있는가」의 기준.
- 반복 단위: 익숙해지려고 다시 하는 구간 → 「같은 걸 다시 해서 늘 수 있는가」의 기준.
- 불필요한 반복(죽은 자리로 되돌아가 찾기, 이미 깬 구간 다시 통과)은 줄이고, 익숙해지는 반복(같은 몹·보스를 다시 만나 패턴 익히기)은 남긴다.
- 판 안(비가역 가능) / 판 밖(재조정 가능)으로 층을 나눈다. 판 밖은 필드(지도 위 탐험)도 포함한다.

## 4. 축별 분석
| 축 | POE2는 왜 | 다른 게임 사례 | 우리 쪽 |
|---|---|---|---|
| ① 조작 | 구르기는 쿨다운이 없고 무적이 아님 → 피하는 위치 판단이 실력(근거). 개발진 이유는 확인 못 함 | 뱀서: 이동만 하고 공격 자동, 위치가 실력(근거). 디아블로 이모탈: 가까운 적 자동 조준, 액션 스킬 5개, 자동 전투는 수동보다 약하게(근거) | 이동만 조작 |
| ② 스킬 | 서포트 젬을 스킬 젬에 직접 끼움. 개발진: 예전 방식이 "never quite right"(근거) | 디아블로 3: 스킬 포인트를 없애 언제든 다른 빌드 시도, 디아블로 2는 "실수할 기회가 많고 리스펙이 없다"(근거, Jay Wilson 발언 인용 보도). 뱀서: 레벨업 3~4택 1, 조합 진화(근거) | 장착 기술은 판 밖에서 언제든 교체. 판 안 선택은 최소 |
| ③ 성장 | 아틀라스 트리를 300+ → 70노드로 줄임, 이유 "너무 커서 효과 희석"(근거). 캐릭터 트리는 확인 못 함 | 디아블로 3: 레벨업 때 아무것도 안 주게 된 것을 Wyatt Cheng 이 후회(근거, 2차). Last Epoch: 패시브 리스펙 가능, 클래스 선택은 영구, 비용은 출처마다 다름(근거). 뱀서: 던전 밖에서 골드로 기본 능력, 실패한 판도 뭔가 남음(근거 분석) | 되돌릴 수 있는 선택 + 레벨업 보상 있음. 영구 선택은 최소 |
| ④ 장비 | 확인 못 함(판단: 드랍이 "한 번 더"의 동력) | 디아블로 3 Loot 2.0: 내 클래스에 맞는 드랍이 더 잘 나오고 드랍 수는 줄이되 질을 높임(근거). 디아블로 이모탈: 등급별 자동 줍기 토글(근거) | 3칸·3등급·자동 줍기, 현재 기술에 맞는 장비가 더 잘 나옴(판단) |
| ⑤ 제작 | 초반에 서로 작용하는 제작 시스템 수를 제한하고 복잡한 것은 엔드게임에 배치(근거, 감독 인터뷰) | Last Epoch: 아이템마다 제작 횟수 예산(Forging Potential)(근거, 세부 미확인) | 합성 하나로 시작, 확장은 나중에 |
| ⑥ 보스 | 1.0에 신규 보스 18종, 여러 페이즈(근거). 설계 이유는 확인 못 함 | 하데스: 공격을 소리·그림으로 미리 알림, 신 모드는 피해 20% 경감으로 시작해 죽을 때마다 2%씩 추가(근거) | 공격 범위를 바닥에 미리 표시, 죽을수록 쉬워지는 보조 모드 |
| ⑦ 엔드게임 | 아틀라스 트리를 줄인 것과 같은 이유로 보임(판단) | 뱀서: 한 판 30분 상한(근거) | 건물 = 던전 입구, 건물 하나는 도전 여러 개 묶음 |
| ⑧ 시즌 | 정기적으로 돌아오게 하려는 것(판단) | — | 지금은 없음. 사용자 "사람들이 좋아하면 확장" |

## 5. 필드와 던전 — 야숨·디아블로 4 (검색 확인)
- 야숨: 사당이 짧은 이유는 큰 지도에서 사당을 **찾아다니는** 시간을 쓰게 하려는 것(후지바야시)과 실패해도 다시 오기 쉽게 하려는 것(아오누마). 사당은 이동 지점 역할도 함. 퍼즐은 "감각적이고 직관적". 적 기지는 탑으로 가는 길목에 놓여 이동 중에 마주침. 적 기지를 피해 갈 수 있게 설계했는지, 사당 안 전투 비중은 확인 못 함.
- 디아블로 4: 던전이 엔드게임 본체(악몽·정점 던전이 월드 티어를 올림). 필드는 지옥불 같은 이벤트로 "던전만 파는 지루함"을 환기. 변주는 지형이 아니라 목표·이벤트·몹 종류. 이벤트 없는 작은 던전은 "불필요"하다는 평, 필드가 "디아블로를 더 주는 것 외에 더 낫지 않다"는 평이 있음.
- 적용: 몹과 재료를 길·건물 근처에 배치, 던전 한 판 짧게, 필드는 이벤트로 변주, 필드 활동은 반드시 던전에 쓰는 보상을 줌.

## 6. 폐기·정정한 것
- 「A 시간 때우기 / B 알 게 많으면 안 됨 / C 동네에서 몹 처리 고민」을 판정 기준으로 쓰던 것: A→숙련 금지로 이은 부분이 비약이라 철회. B·C 는 사용자 말 그대로 유지.
- 「야숨 필드는 전투를 피해 가도 된다」: 확인되지 않은 말이라 철회. 필드 몹을 피할 수 있게 한 것은 사용자 결정.
- 죽음 처리의 처음 권장(그 판에서 얻은 것만 잃음)은 "잃은 걸 찾으러 가는 반복"이 생겨서 철회. 사용자 말씀대로 "가진 것 유지, 그 도전의 보상만 없음 + 바로 재도전"으로 바뀜.
- 죽음 처리에서 요즘 게임의 시체 회수 방식(경험치 외 전부 잃고 죽은 자리에서 찾음)을 사용자가 "불필요하다"고 했다.

- 「성장」이라는 이름: POE2 같은 게임의 공통 축(경험치→레벨→스탯)에서 내가 붙인 이름이었다. 사용자가 말한 것은 스킬을 연결하는 통찰이라 이름이 맞지 않아 쓰지 않는다.
- 「스킬을 함께 써 보면 통찰이 쌓인다」: 실행만으로는 통찰이 안 된다는 사용자 결론과 충돌해 철회. 통찰은 원리가 열린 뒤 함께 써 볼 때 생긴다.
- 「스킬과 숙련을 나눠서」, 「쉬운 반복은 문제」, 「조합 수가 복잡도」: 근거 없는 판단이라 철회. 복잡도는 외울 규칙의 수이고, 조합은 추론 가능하면 발견하는 맛이다.
- 「지식 소급 반영」(늦게 얻어도 같은 결과): 사용자가 늦게 얻는 쪽은 깊이 가는 다른 장점이라고 해서 철회.
- 체득 대신 「지식 없이 올린 스킬은 숙련 상한이 더 높다」: 보상이 먼 미래라 체감이 약하다는 판단으로 기각(사용자는 체득을 선택).
- 「공공기관 점령」 설정과 「오류 침식」으로 이름만 바꾸는 안: 이름을 바꿔도 같은 이야기라 해석 문제가 남아 철회. 「생소해서 장점」이라던 말도 과장이라 철회했다.
- 「건물 앞 입구에 40m 규칙·삭제 창구」를 포켓몬 고에서 그대로 가져오는 것: 그 민원은 사람이 직접 방문해서 생긴 것이라 화면에서 하는 우리에게는 맞지 않아 축소했다(삭제 요청 창구만 유지).
- 건물 자체를 던전 입구로 쓰는 안, 공원만 입구로 쓰는 안: 앞은 건물주 민감성, 뒤는 재미(현실 연결·다양성·밀도)가 줄어 기각하고 「건물은 재료, 입구는 공공 공간」으로 정함.
- 수익 모델 검토에서 「확률형 아이템 판매」「돈으로 강함을 사는 경우」를 문제로 든 것: 사용자가 말하지 않은 것을 지어낸 억측이라 철회(사용자: "내가 말하지도 않은 것까지 억측하지 말고").

## 7. 배경·무대 검토 (검색 확인)
- 페르소나 5: 현실 장소를 비튼 던전. 매력은 현실과 던전의 연결. 단 현실 쪽 탐험이 던전보다 재밌다는 비판도 있음.
- Ingress·포켓몬 고: 실제 랜드마크 위에 가상 내용을 얹은 지도 게임. 포켓몬 고는 삭제 요청 양식을 두고 주거지 40m 이내·응급 방해를 삭제 사유로 둠.
- 던전밥: 익숙한 판타지 틀 위에서 현실의 이치(요리 원리)를 비튼 것이 매력.
- 보안 방어 소재 게임: Cyber Defender(타워 디펜스, 교육용), Malware Crusher(정화·격리). 핵앤슬래시와 지도 결합 선례는 확인 못 함.
- 비살상 진행: 언더테일·울티마 4 등 비살상 경로가 있는 게임이 많음. 대부분 폭력 게임에 덧붙인 경로.
- 포켓몬 고 삭제 요청 등: [Niantic 공식](https://niantic.helpshift.com/hc/en/5-report-an-issue-with-a-pokestop-gym/faq/1008-request-modification-or-removal-of-a-pokestop-or-gym/), [AP 보도](https://phys.org/news/2016-07-irked-owners-pry-pokemon-clutch.pdf), [Ingress](https://en.Wikipedia.com/wiki/Ingress_(video_game)), [Cyber Defender](https://education.minecraft.net/en-us/blog/cyber-defender), [Malware Crusher](https://malwarebytesgames.itch.io/malware-crusher), [비폭력 게임](https://www.wikipedia.org/wiki/Nonviolent_game)

## 출처
- Path of Exile 2: [Wikipedia](https://en.wikipedia.org/wiki/Path_of_Exile_2), [N4G](https://n4g.com/path-of-exile-2-1-0-release-december-11-details), [Maxroll 스킬](https://maxroll.gg/poe2/resources/skills-in-path-of-exile-2), [0.3.0 공식](https://www.pathofexile.com/forum/view-thread/3826682), [아틀라스 70노드](https://www.poe-vault.com/poe2/news/path-of-exile-2-1-0-cuts-the-atlas-tree-to-70-nodes-and-adds-25-new-endgame-maps), [감독 인터뷰](https://techradar.com/gaming/six-things-we-learned-about-path-of-exile-2-from-game-director-jonathan-rogers-including-how-there-really-isnt-an-engine-limitation-with-what-the-studio-can-achieve-technically)
- 뱀서: [Substack 분석](https://jboger.substack.com/p/the-secret-sauce-of-vampire-survivors), [Epic](https://store.epicgames.com/news/vampire-survivors-built-genre-autoshooter-bullet-heaven)
- 디아블로 이모탈: [TechRadar](https://www.techradar.com/news/ive-played-diablo-immortal-how-blizzards-dark-action-rpg-plays-on-smartphones), [iXBT](https://ixbt.games/en/news/2026/05/03/diablo-immortal-stala-nastoiashchei-mobilnoi-igroi-blizzard-dobavila-avtoboi.html)
- 디아블로 3: [스킬 시스템](https://gamedeveloper.com/design/diablo-3-s-ability-system), [스킬 포인트 제거](https://www.diablofans.com/news/46974-skill-points-removal-fuels-game-controversy), [Wyatt Cheng Q&A](https://www.wowhead.com/classic/es/news/디아블로-iii-개발에-대한-와이엇-쳉-q-a-지옥불-난이도-현금-경매장-등-327085), [Jay Wilson 목록](https://www.pathofexile.com/forum/view-thread/57134), [Loot 2.0](https://www.shacknews.com/article/83266/diablo-3-patch-201-deploys-with-loot-20), [Loot 2.0 분석](https://game-wisdom.com/critical/loot-2-0-and-diablos-fourth-revival)
- Last Epoch: [Destructoid](https://www.destructoid.com/how-does-respeccing-work-in-last-epoch/), [ProGameGuides](https://progameguides.com/last-epoch/how-to-respec-passives-and-skill-tree-points-in-last-epoch/), [Maxroll](https://maxroll.gg/last-epoch/getting-started/beginners-guide)
- 하데스: [Inverse](https://inverse.com/gaming/hades-god-mode-interview), [Cyberpost](https://cyberpost.co/does-hades-ever-cheat/)
- 야숨: [Nintendo Life](https://www.nintendolife.com/news/2017/12/herers_why_traditional_dungeons_got_axed_in_the_legend_of_zelda_breath_of_the_wild), [NicheGamer](https://nichegamer.com/zelda-breath-of-the-wild-director-explains-the-lack-of-traditional-dungeons-why-the-shrines-are-short), [MikeTendo64](https://miketendo64.com/2017/12/23/interview-zelda-devs-on-shrines-and-divine-beasts/), [UX Collective](https://uxdesign.cc/shrine-design-in-zelda-breath-of-the-wild-f3b1093469cf), [GMTK](https://gmtk.substack.com/p/how-nintendo-solved-zeldas-open-world)
- 디아블로 4: [TechRadar](https://www.techradar.com/news/diablo-4s-open-world-is-as-diablo-as-it-gets), [PC Gamer](https://pcgamer.com/au/heres-how-diablo-4s-shared-world-works), [Push Square](https://www.pushsquare.com/features/preview-diablo-4s-endgame-has-so-much-potential), [PC Gamer 우려](https://www.pcgamer.com/diablo-4-open-world-microtransactions)
