// 가는 길(SKL-18): 지금 하는 행동이 어느 직업으로, 그다음 어느 상위 직업으로 이어지는지를 왼쪽에서 오른쪽으로 그린다. 보기만 하고 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 스킬 창은 가진 스킬을 줄로 늘어놓기만 하고 직업 지도는 따로 열어야 해서, 무엇을 향해 크고 있는지 보이지 않았다
//   (사용자 2026-12-31 "스킬 테크 트리가 어떻게 타지고 있는지 어떤 방향인지도 하나도 안 보이고").
// 바뀌는 정보: 행동 단계 · 직업 등급과 다음 등급까지 찬 몫 · 이웃 직업의 등급. 모두 engine/game.js jobWay 가 낸 값이다
import { art } from './icons.js';

const W = 540, H = 196, X = [58, 196, 356, 486], ON = '#7dffb0', LIT = '#19f0ff', OFF = '#4a3a8a';
const arc = (x, y, r, v, c) => { const L = 2 * Math.PI * r; return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#2c2060" stroke-width="5"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${L * v} ${L}" transform="rotate(-90 ${x} ${y})"${v > 0 ? '' : ' opacity="0"'}/>`; };
const pct = (v) => Math.floor(v * 100);
const link = (x0, y0, x1, y1, on) => `<path d="M${x0} ${y0}C${(x0 + x1) / 2} ${y0} ${(x0 + x1) / 2} ${y1} ${x1} ${y1}" fill="none" stroke="${on ? LIT : OFF}" stroke-width="${on ? 3 : 2}"${on ? '' : ' stroke-dasharray="5 5"'}/>`;
const icon = (skill, x, y, k, dim) => `<g transform="translate(${x - 24 * k} ${y - 24 * k}) scale(${k})"${dim ? ' opacity=".5"' : ''}>${art(skill)}</g>`.replace('<svg ', '<svg width="48" height="48" ');
const node = (q, x, y, r, sub, me) => `<g class="n" data-id="${q.id}" tabindex="0" role="button" aria-label="${q.id} 자세히" style="cursor:var(--cur-hit, pointer)"><circle cx="${x}" cy="${y}" r="${r}" fill="${me ? 'rgba(25,240,255,.14)' : '#140c2e'}"/>${arc(x, y, r, q.v, q.grade ? ON : LIT)}${icon(q.skill, x, y, r / 30, !q.grade && !me)}`
  + `<text x="${x}" y="${y + r + 17}" text-anchor="middle" font-size="${me ? 15 : 12}" font-weight="700" fill="#fff">${q.id}</text><text x="${x}" y="${y + r + (me ? 33 : 31)}" text-anchor="middle" font-size="${me ? 13 : 11}" fill="${me ? ON : '#b9b2dc'}">${sub}</text></g>`;

/** way = jobWay(...) 의 한 줄. 이름과 숫자는 모두 표에서 온 고정 글이라 그대로 넣는다 */
export function pathSvg(way, over, grades) {
  const y = 80, acts = way.acts, ya = acts.length > 1 ? [48, 136] : [92], yu = way.ups.length > 1 ? [38, 132] : [80]; let s = '';
  acts.forEach((a, i) => { const ok = a.have >= a.need; s += link(X[0] + 48, ya[i], X[1] - 38, y, true) + `<rect x="${X[0] - 50}" y="${ya[i] - 25}" width="98" height="50" fill="#150d33" stroke="${ok ? ON : LIT}" stroke-width="1.5"/><text x="${X[0]}" y="${ya[i] - 5}" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">${a.name}</text><text x="${X[0]}" y="${ya[i] + 14}" text-anchor="middle" font-size="12.5" fill="${ok ? ON : '#cfc6f2'}">${ok ? '✓ ' : ''}${a.have} / ${a.need}단계</text>`; });
  way.ups.forEach((u, i) => { s += link(X[1] + 38, y, X[2] - 27, yu[i], u.grade > 0) + link(X[2] + 27, yu[i], X[3] - 27, y, over.grade > 0); });
  s += node(way, X[1], y, 36, way.next ? `${grades[way.grade + 1]}등급까지 ${pct(way.v)}%` : '끝 등급', true);
  way.ups.forEach((u, i) => { s += node(u, X[2], yu[i], 25, u.grade ? `${grades[u.grade]}등급` : `${u.mate}도 키우면`, false); });
  s += node(over, X[3], y, 25, over.grade ? `${grades[over.grade]}등급` : '맨 끝', false);
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="지금 가는 길: ${way.id}">${s}</svg>`;
}
