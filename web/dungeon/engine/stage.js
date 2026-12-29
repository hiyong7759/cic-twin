// 힘 단계(SKL-16) — 공격마다 지금 몇 단계인지, 그 단계에서 무엇이 달라지는지.
// 존재 이유: 키워도 넓이와 피해 숫자만 커지고 기본 공격은 끝까지 똑같아 강해진 맛이 없었다(사용자 2026-12-24 "업그레이드 될 때마다 그냥 범위만 커지든지 공격력만 커지면 재미가 없고 … 조금 더 작게 시작해서 좀 크게").
//   그래서 단계마다 새 동작이 붙고, 화면과 소리는 이 단계 하나만 보고 같이 커진다(vfx.js·sfx.js).
//   싸우는 도중에는 바뀌지 않는다. 카드를 고르는 순간에만 오른다 — 저절로 바뀌면 왜 달라졌는지 알 수 없다(사용자 2026-12-24 "기본 공격이 빨리 바뀌니까 그리고 왜 이게 바뀐 건지 … 인지가 돼야 되는데").
// 바뀌는 정보: 없음. 숙련·행동 단계·고른 카드에서 그때그때 셈한다(저장하지 않는다).
import { isRush } from './rush.js';
import { growTier } from './game.js';

export const STAGES = 5;
const past = (L, v) => L.filter((q) => v >= q).length;   // 넘긴 기준의 수
export function stageOf(s, ctx, id) {
  const C = ctx.C, run = isRush(s) ? s.run : null, sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0), cards = run && id !== '기본 공격' ? sum(run.grown?.[id]) : 0;   // 기본 공격은 어느 카드를 고르든 한 번에 하나씩만 오른다
  const base = id === '기본 공격' ? past(C['skl.stage_hand'], growTier(s, ctx, '때리기')) + (run ? Object.values(run.grown || {}).reduce((a, o) => a + sum(o), 0) : 0) : past(C['skl.branch_levels'], s.skills[id]?.level || 0);
  return Math.min(STAGES, 1 + base + cards);
}
export const stageSize = (s, ctx, id) => (id === '기본 공격' ? 1 : ctx.C['skl.stage_size'][stageOf(s, ctx, id) - 1]);
export const echoes = (ctx, st) => past(ctx.C['skl.echo_at'], st);      // 이 단계에서 저절로 이어지는 횟수
export const finEvery = (ctx, st) => ctx.C['skl.fin_every'][st - 1];    // 기본 공격 몇 번째마다 마무리인지(0 = 없음)
const FIN = { 날: 'skl.fin_cut', 충격: 'skl.fin_slam', 사출: 'skl.fin_fan', 장치: 'skl.fin_link' };
export const finSize = (ctx, fam, st) => ctx.C[FIN[fam] || FIN.사출][st - 1];
