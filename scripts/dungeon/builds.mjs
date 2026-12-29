// 재 볼 러너의 성장(DGE-06). 존재 이유: 폭주(headless_rush.mjs)와 보스전(headless_boss.mjs)을 같은 러너로 재야 어려움을 견줄 수 있다
import { GROW } from '../../web/dungeon/engine/game.js';
const sk = (l) => ({ level: l, xp: 0, xpBy: {}, embodied: false, branch: null });
// 러너 성장: [팔·피부 등급, 강화, 스킬 숙련들, 행동 단계, 지식, 직업 등급들]. 등급마다 하나씩 알맞은 러너가 있고, 끝에 「다 키움」을 하나 더 둔다
export const BUILDS = { 처음: [0, 0, []], '1등급 뒤': [0, 3, [['휩쓸기', 1], ['파동', 1]], 2], 마법: [1, 3, [['휩쓸기', 4], ['파동', 3], ['잔상', 2]], 5], 희귀: [2, 3, [['휩쓸기', 6], ['파동', 6], ['디지털 비', 3]], 10, 1, [['레인메이커', 2]]],
  끝까지: [2, 5, [['휩쓸기', 10], ['반격막', 9], ['디지털 비', 7]], 18, 1, [['레인메이커', 3], ['실드', 2]]], '다 키움': [2, 5, [['씨앗비', 10], ['전력망', 10], ['중계 사슬', 10], ['데이터', 10], ['휩쓸기', 10]], 40, 1, [['레인메이커', 4], ['아카이버', 4], ['하드와이어', 4], ['링커', 4], ['브로드캐스터', 4], ['클라우드 시더', 3], ['그리드 위버', 3], ['릴레이', 3]]] };
export function dress(s, ctx, build) {       // 새 러너에게 그 성장을 입힌다. 돌려주는 값은 지식 등급
  const [g, up, L, act = 0, know = 0, jobs = []] = BUILDS[build];
  for (const k of ['arm', 'skin']) { s.gear[k].grade = g; s.gear[k].up = up; } for (const [id, l] of L) { s.skills[id] = sk(l); s.equipped.push(id); }
  s.grow = {}; for (const k of GROW) s.grow[k] = act * ctx.C['skl.grow_unit'][k]; for (const [j, q] of jobs) s.jobs[j] = q; if (build === '다 키움') s.rank = 5;
  return know;
}
