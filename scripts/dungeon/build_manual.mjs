// 조작 설명서 문서 만들기: web/dungeon/manual.js(단일 원본) → web/dungeon/manual.md
// 존재 이유: 설명서를 손으로 또 쓰면 기능과 어긋난다. 게임 안 도움말과 같은 표에서 문서가 저절로 나오게 한다.
// 사용: node scripts/dungeon/build_manual.mjs [--check]   (--check 는 낡았으면 실패)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const { MANUAL, GROUPS, COACH } = await import(join(root, 'web/dungeon/manual.js'));
const cell = (a) => (a.length ? a.map((k) => '`' + k + '`').join(' ') : '—');
let md = '<!-- 이 문서는 web/dungeon/manual.js 에서 만든다. 직접 고치지 않는다(node scripts/dungeon/build_manual.mjs). -->\n# NEON-V 균열 — 조작 설명서\n\n키보드·마우스와 Xbox 컨트롤러(브라우저가 인식하는 표준 패드)를 둘 다 쓸 수 있다. 게임 안에서는 `H` 로 같은 내용을 본다.\n';
for (const g of GROUPS) {
  md += `\n## ${g}\n\n| 하는 일 | 키보드·마우스 | 컨트롤러 | 설명 |\n|---|---|---|---|\n`;
  for (const m of MANUAL.filter((x) => x.g === g)) md += `| ${m.name} | ${cell(m.kb)} | ${cell(m.pad)} | ${m.text.replace(/\{\w+:([^}]+)\}/g, '$1')} |\n`;
}
const KEY = { map: 'Tab', dodge: 'Space', flask0: '1', flask1: '2', pick: 'F', inv: 'I', up: 'W', left: 'A', down: 'S', right: 'D' };
md += '\n## 처음 안내\n\n처음 겪을 때 한 번씩 뜬다. 설정의 게임 갈래에서 끄거나 다시 볼 수 있다.\n\n| 안내 | 글 |\n|---|---|\n' + Object.values(COACH).map(([t, x]) => `| ${t} | ${x.replace(/\{(\w+)\}/g, (_, k) => '`' + KEY[k] + '`')} |\n`).join('');
const out = join(root, 'web/dungeon/manual.md');
if (process.argv.includes('--check')) {
  if (!existsSync(out) || readFileSync(out, 'utf8') !== md) { console.error('manual.md 가 낡았습니다: node scripts/dungeon/build_manual.mjs'); process.exit(1); }
  console.log('manual.md 최신');
} else { writeFileSync(out, md); console.log('manual.md 만듦'); }
