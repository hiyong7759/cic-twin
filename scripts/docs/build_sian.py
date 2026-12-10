#!/usr/bin/env python3
"""docs/sim-plan.md → docs/sim-plan-sian.html 생성기.

존재 이유: 시안을 손으로 따로 고치면 설계안과 어긋난다(3차 검토 M15).
시안은 설계안에서 기계로 만든다. 시안을 직접 고치지 않는다.

  python3 scripts/docs/build_sian.py          # 다시 만든다
  python3 scripts/docs/build_sian.py --check  # 설계안과 어긋나면 실패(검수에서 돈다)

외부 라이브러리 없이 설계안이 쓰는 마크다운만 다룬다:
제목(#~####), 표, 코드 울타리, 인용, 목록(들여쓰기), 가로줄, **굵게**, `코드`, [글](주소).
"""
import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "docs/sim-plan.md"
OUT = ROOT / "docs/sim-plan-sian.html"

CSS = """
:root{
  /* 지적도 지목 색(scripts/paint_ground.py) — 답(논) 녹, 전(밭) 황토, 대(대지) 회갈 */
  --paper:#F4F3EE; --surface:#FFFFFF; --sunk:#EDEBE3;
  --ink:#1E211F; --muted:#6C7169; --faint:#9A9D94; --line:#DEDBD2;
  --accent:#3B7A52; --accent-soft:#E4EDE4; --gold:#9E7420; --gold-soft:#F2EBDA;
  --alert:#A2462C; --alert-soft:#F4E5E0; --stone:#7E7768; --stone-soft:#EAE7DE;
  --display:"Gowun Batang",Georgia,serif;
  --body:"Noto Sans KR","Apple SD Gothic Neo",sans-serif;
  --mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;
  color-scheme:light;
}
@media (prefers-color-scheme:dark){
  :root:not([data-theme="light"]){
    --paper:#161816; --surface:#1E211F; --sunk:#252825;
    --ink:#E9EAE5; --muted:#9BA096; --faint:#6E736A; --line:#32362F;
    --accent:#7FB98F; --accent-soft:#223026; --gold:#D5AC5E; --gold-soft:#302819;
    --alert:#DC9076; --alert-soft:#33211B; --stone:#B3AB99; --stone-soft:#2A2823;
    color-scheme:dark;
  }
}
:root[data-theme="dark"]{
  --paper:#161816; --surface:#1E211F; --sunk:#252825;
  --ink:#E9EAE5; --muted:#9BA096; --faint:#6E736A; --line:#32362F;
  --accent:#7FB98F; --accent-soft:#223026; --gold:#D5AC5E; --gold-soft:#302819;
  --alert:#DC9076; --alert-soft:#33211B; --stone:#B3AB99; --stone-soft:#2A2823;
  color-scheme:dark;
}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);
  font:400 15.5px/1.75 var(--body);letter-spacing:-.011em;word-break:keep-all;overflow-wrap:break-word;
  -webkit-font-smoothing:antialiased}
.wrap{max-width:900px;margin:0 auto;padding:36px 16px 56px}
header{padding-bottom:24px;border-bottom:2px solid var(--ink);margin-bottom:28px;position:relative}
header .tag{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--accent);
  background:var(--accent-soft);padding:2px 10px;border-radius:999px;margin-bottom:10px}
header .src{font-size:13px;color:var(--muted);margin-top:8px}
#theme{position:absolute;right:0;top:0;border:1px solid var(--line);background:var(--surface);color:var(--ink);
  border-radius:999px;padding:4px 12px;font:500 13px var(--body);cursor:pointer}
nav.toc{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:14px 18px;margin-bottom:36px}
nav.toc ol{margin:0;padding-left:0;list-style:none;columns:2;column-gap:24px}
nav.toc a{color:var(--ink);text-decoration:none;font-weight:500}
nav.toc a:hover{color:var(--accent)}
h1,h2,h3,h4{text-wrap:balance;font-weight:700;margin:0}
h1.doc{font:700 30px/1.3 var(--display)}
section.chap{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:24px 24px 18px;margin:0 0 28px}
section.chap>h1{font:700 24px/1.35 var(--display);padding-bottom:10px;border-bottom:1px solid var(--line);margin-bottom:14px}
h2{font:700 19px/1.4 var(--display);margin:28px 0 10px;color:var(--accent)}
h3{font-size:16.5px;margin:22px 0 8px;padding-left:10px;border-left:3px solid var(--gold)}
h4{font-size:15.5px;margin:18px 0 6px;color:var(--stone)}
p{margin:0 0 10px}
strong{font-weight:700}
code{font:500 .88em var(--mono);background:var(--sunk);padding:1px 5px;border-radius:5px}
pre{background:var(--sunk);border:1px solid var(--line);border-radius:9px;padding:12px 14px;overflow-x:auto;
  font:400 13px/1.6 var(--mono);margin:0 0 14px;white-space:pre}
pre code{background:none;padding:0;font:inherit}
blockquote{margin:0 0 14px;padding:10px 14px;background:var(--gold-soft);border-left:3px solid var(--gold);border-radius:0 9px 9px 0}
blockquote p:last-child{margin:0}
ul,ol{margin:0 0 10px;padding-left:22px}
li{margin:2px 0}
hr{border:0;border-top:1px dashed var(--line);margin:22px 0}
.tbl{overflow-x:auto;margin:0 0 14px}
table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}
th,td{border:1px solid var(--line);padding:6px 9px;vertical-align:top;text-align:left}
th{background:var(--accent-soft);font-weight:700}
tbody tr:nth-child(even) td{background:var(--paper)}
a{color:var(--accent)}
footer{color:var(--faint);font-size:12.5px;margin-top:36px;text-align:center}
@media (max-width:640px){nav.toc ol{columns:1} section.chap{padding:18px 14px 12px}}
@media print{#theme,nav.toc{display:none} section.chap{break-inside:auto;border:0;padding:0}}
"""

THEME_JS = """(function(){var b=document.getElementById('theme'),r=document.documentElement;
b.onclick=function(){var d=r.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
r.dataset.theme=d==='dark'?'light':'dark';};})();"""


def inline(s):
    codes = []

    def keep(m):
        codes.append("<code>" + html.escape(m.group(1)) + "</code>")
        return f"\x00{len(codes) - 1}\x00"

    t = _fmt(re.sub(r"`([^`]+)`", keep, s))  # 코드는 자리표로 빼 두고 굵게 등을 먼저 적용
    return re.sub(r"\x00(\d+)\x00", lambda m: codes[int(m.group(1))], t)


def _fmt(t):
    t = html.escape(t, quote=False)
    t = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", lambda m: f'<a href="{m.group(2)}">{m.group(1)}</a>', t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])", r"<em>\1</em>", t)
    return t


def cells(line):
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|"):
        line = line[:-1]
    return [c.strip() for c in re.split(r"(?<!\\)\|", line)]


LIST_RE = re.compile(r"^(\s*)([-*]|\d+\.)\s+(.*)$")


def render_list(items):
    """items: [(indent, ordered, text)] → 중첩 목록 HTML."""
    out, stack = [], []  # stack: (indent, tag)
    for ind, ordered, text in items:
        tag = "ol" if ordered else "ul"
        while stack and ind < stack[-1][0]:
            out.append(f"</li></{stack.pop()[1]}>")
        if not stack or ind > stack[-1][0]:
            out.append(f"<{tag}>")
            stack.append((ind, tag))
        else:
            out.append("</li>")
        out.append("<li>" + inline(text))
    while stack:
        out.append(f"</li></{stack.pop()[1]}>")
    return "".join(out)


def blocks(lines):
    """마크다운 줄 → HTML 조각 목록. h1 은 ('h1', 글) 로 따로 돌려준다."""
    res, i, n = [], 0, len(lines)
    while i < n:
        ln = lines[i]
        s = ln.strip()
        if not s:
            i += 1
            continue
        if s.startswith("```"):
            j = i + 1
            while j < n and not lines[j].strip().startswith("```"):
                j += 1
            res.append("<pre><code>" + html.escape("\n".join(lines[i + 1:j])) + "</code></pre>")
            i = j + 1
            continue
        m = re.match(r"^(#{1,4})\s+(.*)$", s)
        if m:
            lv, text = len(m.group(1)), m.group(2)
            res.append(("h1", text) if lv == 1 else f"<h{lv}>{inline(text)}</h{lv}>")
            i += 1
            continue
        if re.fullmatch(r"-{3,}|\*{3,}", s):
            res.append("<hr>")
            i += 1
            continue
        if s.startswith(">"):
            buf = []
            while i < n and lines[i].strip().startswith(">"):
                buf.append(re.sub(r"^\s*>\s?", "", lines[i]))
                i += 1
            inner = [b for b in blocks(buf) if not isinstance(b, tuple)]
            res.append("<blockquote>" + "".join(inner) + "</blockquote>")
            continue
        if s.startswith("|") and i + 1 < n and re.fullmatch(r"\|?[\s:|-]+\|?", lines[i + 1].strip()):
            head = cells(s)
            i += 2
            rows = []
            while i < n and lines[i].strip().startswith("|"):
                rows.append(cells(lines[i]))
                i += 1
            t = ["<div class=\"tbl\"><table><thead><tr>"]
            t += [f"<th>{inline(c)}</th>" for c in head]
            t.append("</tr></thead><tbody>")
            for r in rows:
                r = (r + [""] * len(head))[:len(head)]
                t.append("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>")
            t.append("</tbody></table></div>")
            res.append("".join(t))
            continue
        if LIST_RE.match(ln):
            items = []
            while i < n:
                m = LIST_RE.match(lines[i])
                if m:
                    items.append([len(m.group(1).expandtabs(4)), m.group(2)[0].isdigit(), m.group(3)])
                    i += 1
                elif lines[i].strip() and lines[i].startswith((" ", "\t")) and items:
                    items[-1][2] += " " + lines[i].strip()  # 이어지는 줄
                    i += 1
                else:
                    break
            res.append(render_list(items))
            continue
        buf = [inline(s)]  # 첫 줄은 무조건 먹는다(표 머리 없는 | 줄 등)
        i += 1
        while i < n:
            t = lines[i].strip()
            if (not t or t.startswith(("```", "#", ">", "|")) or LIST_RE.match(lines[i])
                    or re.fullmatch(r"-{3,}|\*{3,}", t)):
                break
            buf.append(inline(t))
            i += 1
        res.append("<p>" + "<br>".join(buf) + "</p>")
    return res


def build():
    md = SRC.read_text(encoding="utf-8").splitlines()
    parts = blocks(md)
    title = parts[0][1] if parts and isinstance(parts[0], tuple) else "설계안"
    body, toc, open_sec, k = [], [], False, 0
    for p in parts[1:]:
        if isinstance(p, tuple):
            if open_sec:
                body.append("</section>")
            k += 1
            toc.append(f'<li><a href="#s{k}">{inline(p[1])}</a></li>')
            body.append(f'<section class="chap" id="s{k}"><h1>{inline(p[1])}</h1>')
            open_sec = True
        else:
            body.append(p)
    if open_sec:
        body.append("</section>")
    return f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(re.sub(r"[*`]", "", title))}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=Noto+Sans+KR:wght@400;500;700&display=swap" rel="stylesheet">
<!-- 생성 파일: scripts/docs/build_sian.py 가 docs/sim-plan.md 에서 만든다. 직접 고치지 않는다. -->
<style>{CSS}</style>
</head>
<body>
<div class="wrap">
<header>
<span class="tag">설계안 시안 · 생성본</span>
<button id="theme" type="button">밝게/어둡게</button>
<h1 class="doc">{inline(title)}</h1>
<p class="src">원문 <code>docs/sim-plan.md</code> 에서 기계로 만든 화면. 내용이 다르면 원문이 맞다.</p>
</header>
<nav class="toc"><ol>{"".join(toc)}</ol></nav>
{chr(10).join(body)}
<footer>scripts/docs/build_sian.py 로 생성</footer>
</div>
<script>{THEME_JS}</script>
</body>
</html>
"""


def main():
    out = build()
    if "--check" in sys.argv:
        cur = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if cur != out:
            print("docs/sim-plan-sian.html 이 docs/sim-plan.md 와 다릅니다: python3 scripts/docs/build_sian.py")
            sys.exit(1)
        print("시안 = 설계안 (일치)")
        return
    OUT.write_text(out, encoding="utf-8")
    print(f"{OUT.relative_to(ROOT)} 생성 ({len(out):,} 바이트)")


if __name__ == "__main__":
    main()
