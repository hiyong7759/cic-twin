#!/usr/bin/env python3
"""docs/sim/ 시뮬레이터 설계 문서의 검사·생성기.

존재 이유: 설계를 모듈로 나눠 두면 모듈 사이 연계·규칙 번호·계수 키가 어긋나기 쉽다.
사람이 맞추지 않고 이 스크립트가 맞춘다.

  python3 scripts/docs/build_sim_docs.py          # 검사 + 생성 구역·sian.html 다시 만들기
  python3 scripts/docs/build_sim_docs.py --check  # 검사만. 생성물이 낡았어도 실패 (검수에서 돈다)
  python3 scripts/docs/build_sim_docs.py --tests  # tests/game 에 시험이 없는 규칙 번호를 센다

검사하는 것
  - 규칙 번호(ABC-12)는 한 번만 정의되고, 정의된 파일이 그 코드의 주인이다
  - 문서 어디서든 가리킨 규칙 번호는 정의되어 있다
  - links.md 의 모듈 코드·규칙이 있고, 규칙은 주는 모듈의 것이다
  - 모듈 파일마다 존재 이유·층이 있고 연계가 하나 이상 있다
  - 계수 키는 한 번만 정의되고, balance.md 레버는 정의된 레버(✓) 키다
  - 파일 길이 상한
생성하는 것
  - 모듈 파일의 「받는 것 / 주는 것」(gen:io), README 의 모듈 표(gen:modules)·관계도(gen:map)
  - docs/sim/sian.html — 넓게(전체 지도·연계 행렬) · 깊게(모듈 하나) 보는 화면
"""
import html
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
D = ROOT / "docs/sim"
MOD = D / "modules"
MAX_LINES = 230
LAYERS = ["입력", "실행", "도시 상태", "성장", "평가", "보여주기"]
DOCS = [("README.md", "입구"), ("links.md", "연계"), ("flows.md", "시간 흐름"), ("terms.md", "쓰는 말"),
        ("balance.md", "밸런스"), ("engine.md", "엔진 공통"), ("build.md", "만드는 순서"), ("decisions.md", "결정")]
OWNER_DOC = {"GEN": "README.md", "BAL": "balance.md", "ENG": "engine.md"}
RID = r"[A-Z]{3}-\d{2}"
ERR = []


def err(msg):
    ERR.append(msg)


# ---------------------------------------------------------------- 읽기
def md_files():
    return sorted(D.glob("*.md")) + sorted(MOD.glob("*.md"))


def rel(p):
    return str(p.relative_to(D))


def table_rows(text, header_first):
    """header 첫 칸이 header_first 인 표의 행들(칸 목록)."""
    rows, lines, i = [], text.splitlines(), 0
    while i < len(lines):
        c = split_row(lines[i])
        if c and c[0] == header_first and i + 1 < len(lines) and re.fullmatch(r"\|?[\s:|-]+\|?", lines[i + 1].strip()):
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(split_row(lines[i]))
                i += 1
            continue
        i += 1
    return rows


def split_row(line):
    s = line.strip()
    if not s.startswith("|"):
        return None
    s = s.strip("|")
    return [c.strip() for c in re.split(r"(?<!\\)\|", s)]


def strip_gen(text):
    return re.sub(r"<!-- gen:(\w+)[^>]*-->.*?<!-- /gen -->", "", text, flags=re.S)


def read_modules():
    mods = {}
    for p in sorted(MOD.glob("*.md")):
        if "-" in p.stem:
            continue
        t = p.read_text(encoding="utf-8")
        m = re.match(r"# ([A-Z]{3}) (.+)", t)
        why = re.search(r"^> \*\*존재 이유\*\* — (.+)$", t, re.M)
        layer = re.search(r"^> \*\*층\*\* — (.+)$", t, re.M)
        if not m or m.group(1).lower() != p.stem:
            err(f"{rel(p)}: 첫 줄은 '# {p.stem.upper()} 이름' 이어야 한다")
            continue
        if not why or not layer or layer.group(1).strip() not in LAYERS:
            err(f"{rel(p)}: '> **존재 이유** — …' 와 '> **층** — {'/'.join(LAYERS)}' 가 있어야 한다")
            continue
        if "<!-- gen:io -->" not in t:
            err(f"{rel(p)}: <!-- gen:io --> 구역이 없다")
        mods[m.group(1)] = {"name": m.group(2).strip(), "why": why.group(1).strip(),
                            "layer": layer.group(1).strip(), "file": p}
    return mods


def collect_rules(mods):
    defs = {}
    for p in md_files():
        t = strip_gen(p.read_text(encoding="utf-8"))
        found = re.findall(rf"^#{{2,4}}\s+({RID})\b", t, re.M) + re.findall(rf"^\|\s*\*\*({RID})\*\*", t, re.M)
        for rid in found:
            if rid in defs:
                err(f"{rid} 가 두 번 정의됨: {rel(defs[rid])} · {rel(p)}")
            defs[rid] = p
            code = rid[:3]
            want = OWNER_DOC.get(code)
            if want:
                ok = rel(p) == want
            else:
                ok = code in mods and p.parent == MOD and (p.stem == code.lower() or p.stem.startswith(code.lower() + "-"))
            if not ok:
                err(f"{rid} 는 {rel(p)} 에 정의되면 안 된다(주인: {want or 'modules/' + code.lower() + '.md'})")
    for p in md_files():
        t = strip_gen(p.read_text(encoding="utf-8"))
        for rid in sorted(set(re.findall(rf"\b({RID})\b", t))):
            if rid not in defs:
                err(f"{rel(p)}: 없는 규칙 {rid} 를 가리킨다")
    return defs


def read_links(mods, defs):
    rows = table_rows((D / "links.md").read_text(encoding="utf-8"), "값")
    links = []
    for r in rows:
        if len(r) < 5:
            err(f"links.md: 칸이 모자란 줄 {r}")
            continue
        v, a, b, when, rule = r[:5]
        for c in (a, b):
            if c not in mods:
                err(f"links.md: 없는 모듈 {c} ({v})")
        if rule not in defs:
            err(f"links.md: 없는 규칙 {rule} ({v})")
        elif rule[:3] != a:
            err(f"links.md: {v} 의 규칙 {rule} 은 주는 모듈 {a} 의 것이 아니다")
        if a == b:
            err(f"links.md: 자기 자신에게 주는 값 {v}")
        links.append({"v": v, "a": a, "b": b, "when": when, "rule": rule})
    seen = set()
    for l in links:
        k = (l["v"], l["a"], l["b"])
        if k in seen:
            err(f"links.md: 같은 줄이 두 번 {k}")
        seen.add(k)
    for c in mods:
        if not any(l["a"] == c or l["b"] == c for l in links):
            err(f"{c}: 연계가 하나도 없다")
    return links


def collect_coef():
    keys = {}
    for p in sorted(MOD.glob("*.md")):
        for r in table_rows(p.read_text(encoding="utf-8"), "키"):
            lever = r[2] if len(r) > 2 else ""
            for k in re.findall(r"`([^`]+)`", r[0]):
                if k in keys:
                    err(f"계수 {k} 가 두 번 정의됨: {rel(keys[k][0])} · {rel(p)}")
                keys[k] = (p, lever.startswith("✓") or lever.startswith("임계") or "✓" in lever)
    bal = (D / "balance.md").read_text(encoding="utf-8")
    for r in table_rows(bal, "기준"):
        if not r[0].startswith("BAL-"):
            continue
        for k in re.findall(r"`([^`]+)`", r[1]):
            if k not in keys:
                err(f"balance.md: 레버 {k} 가 어느 모듈에도 정의되지 않았다")
            elif not keys[k][1]:
                err(f"balance.md: {k} 는 레버(✓)가 아니라 설계 기준이다 — 실행기가 못 건드린다")
    return keys


def check_lengths():
    for p in md_files():
        n = len(p.read_text(encoding="utf-8").splitlines())
        if n > MAX_LINES:
            err(f"{rel(p)}: {n}줄 — {MAX_LINES}줄 넘으면 나눈다")


# ---------------------------------------------------------------- 생성: 마크다운 구역
def gen_io(code, links):
    ins = [l for l in links if l["b"] == code]
    outs = [l for l in links if l["a"] == code]
    out = ["<!-- gen:io -->", "## 받는 것", ""]
    if ins:
        out += ["| 값 | 어디서 | 언제 | 만드는 규칙 |", "|---|---|---|---|"]
        out += [f"| {l['v']} | [{l['a']}]({l['a'].lower()}.md) | {l['when']} | {l['rule']} |" for l in ins]
    else:
        out.append("없음 — 고정 파일과 판 번호에서 출발한다.")
    out += ["", "## 주는 것", ""]
    if outs:
        out += ["| 값 | 어디로 | 언제 | 만드는 규칙 |", "|---|---|---|---|"]
        out += [f"| {l['v']} | [{l['b']}]({l['b'].lower()}.md) | {l['when']} | {l['rule']} |" for l in outs]
    else:
        out.append("없음.")
    out.append("<!-- /gen -->")
    return "\n".join(out)


def gen_modules_table(mods, links):
    out = ["<!-- gen:modules (build_sim_docs.py 가 modules/*.md 와 links.md 에서 만든다) -->",
           "| 층 | 코드 | 모듈 | 존재 이유 | 받는 값 | 주는 값 |", "|---|---|---|---|---|---|"]
    for c in ordered(mods):
        m = mods[c]
        nin = sum(1 for l in links if l["b"] == c)
        nout = sum(1 for l in links if l["a"] == c)
        out.append(f"| {m['layer']} | [{c}](modules/{c.lower()}.md) | {m['name']} | {m['why']} | {nin} | {nout} |")
    out.append("<!-- /gen -->")
    return "\n".join(out)


def gen_map(mods, links):
    out = ["<!-- gen:map (links.md 에서 만든다. 화살표 = 값이 간다. 값 이름은 links.md · sian.html) -->", "```mermaid", "flowchart LR"]
    for i, layer in enumerate(LAYERS):
        out.append(f'  subgraph L{i}["{layer}"]')
        for c in ordered(mods):
            if mods[c]["layer"] == layer:
                out.append(f'    {c}["{c} {mods[c]["name"]}"]')
        out.append("  end")
    to = defaultdict(set)
    for l in links:
        to[l["a"]].add(l["b"])
    for a in ordered(mods):
        if to[a]:
            out.append(f"  {a} --> " + " & ".join(c for c in ordered(mods) if c in to[a]))
    out += ["```", "<!-- /gen -->"]
    return "\n".join(out)


def ordered(mods):
    return sorted(mods, key=lambda c: (LAYERS.index(mods[c]["layer"]), list(mods).index(c)))


def replace_gen(text, name, new):
    pat = re.compile(rf"<!-- gen:{name}\b.*?<!-- /gen -->", re.S)
    if not pat.search(text):
        err(f"<!-- gen:{name} --> 구역이 없다")
        return text
    return pat.sub(lambda _: new, text, count=1)


# ---------------------------------------------------------------- 생성: sian.html
def build_sian(mods, links, defs):
    rule_doc = {rid: doc_id(p) for rid, p in defs.items()}
    sections, nav_docs, nav_mods = [], [], []
    for fname, label in DOCS:
        p = D / fname
        sections.append(section(doc_id(p), md_to_html(p.read_text(encoding="utf-8"), rule_doc), "doc"))
        nav_docs.append(f'<a href="#{doc_id(p)}">{label}</a>')
    for c in ordered(mods):
        m = mods[c]
        body = md_to_html(m["file"].read_text(encoding="utf-8"), rule_doc)
        body = body.replace("</blockquote>", "</blockquote>" + neighbor_map(c, mods, links), 1)  # 제목·존재 이유 바로 아래
        for extra in sorted(MOD.glob(c.lower() + "-*.md")):
            body += md_to_html(extra.read_text(encoding="utf-8"), rule_doc)
        sections.append(section(doc_id(m["file"]), body, "mod"))
        nav_mods.append(f'<a href="#{doc_id(m["file"])}"><b>{c}</b> {html.escape(m["name"])}</a>')
    overview = section("overview", overview_html(mods, links), "doc")
    return PAGE.format(css=CSS, js=JS.replace("__RULES__", json_obj(rule_doc)),
                       nav_docs="".join(nav_docs), nav_mods="".join(nav_mods),
                       body=overview + "".join(sections))


def json_obj(d):
    return "{" + ",".join(f'"{k}":"{v}"' for k, v in sorted(d.items())) + "}"


def doc_id(p):
    p = Path(p)
    return ("m-" if p.parent == MOD else "d-") + p.stem.split("-")[0].lower()


def section(sid, body, kind):
    return f'<section id="{sid}" class="page {kind}">{body}</section>\n'


def overview_html(mods, links):
    cols = []
    for layer in LAYERS:
        cards = []
        for c in ordered(mods):
            m = mods[c]
            if m["layer"] != layer:
                continue
            nin = sum(1 for l in links if l["b"] == c)
            nout = sum(1 for l in links if l["a"] == c)
            cards.append(f'<a class="card" href="#{doc_id(m["file"])}"><span class="code">{c}</span>'
                         f'<span class="nm">{html.escape(m["name"])}</span><span class="why">{html.escape(m["why"])}</span>'
                         f'<span class="cnt">받는 값 {nin} · 주는 값 {nout}</span></a>')
        cols.append(f'<div class="layer"><h3>{layer}</h3>{"".join(cards)}</div>')
    codes = ordered(mods)
    pairs = defaultdict(list)
    for l in links:
        pairs[(l["a"], l["b"])].append(l["v"])
    head = "".join(f'<th class="v"><a href="#{doc_id(mods[c]["file"])}">{c}</a></th>' for c in codes)
    rows = []
    for a in codes:
        tds = []
        for b in codes:
            vs = pairs.get((a, b))
            tds.append(f'<td class="hit" title="{html.escape(" · ".join(vs))}">{len(vs)}</td>' if vs else "<td></td>")
        rows.append(f'<tr><th><a href="#{doc_id(mods[a]["file"])}">{a}</a></th>{"".join(tds)}</tr>')
    return ('<h1>전체 지도</h1><p class="lead">층은 왼쪽에서 오른쪽으로 흐른다 — 입력이 실행을 거쳐 도시 상태를 바꾸고, '
            '쌓인 상태가 성장과 평가가 되고, 보여주기가 그것을 그린다. 모듈을 누르면 그 모듈만 깊게 본다.</p>'
            f'<div class="layers">{"".join(cols)}</div>'
            '<h2>연계 행렬</h2><p class="lead">행 = 주는 모듈, 열 = 받는 모듈, 칸 = 오가는 값의 수. 칸에 올리면 값 이름이 보인다. 정본은 연계(links.md).</p>'
            f'<div class="tbl"><table class="matrix"><thead><tr><th></th>{head}</tr></thead><tbody>{"".join(rows)}</tbody></table></div>')


def neighbor_map(code, mods, links):
    def chips(items, side):
        by = defaultdict(list)
        for l in items:
            by[l[side]].append(l)
        out = []
        for c, ls in by.items():
            vals = "".join(f'<li>{html.escape(l["v"])} <span class="when">{html.escape(l["when"])}</span></li>' for l in ls)
            out.append(f'<div class="nb"><a href="#{doc_id(mods[c]["file"])}"><b>{c}</b> {html.escape(mods[c]["name"])}</a><ul>{vals}</ul></div>')
        return "".join(out) or '<div class="nb none">없음</div>'
    ins = [l for l in links if l["b"] == code]
    outs = [l for l in links if l["a"] == code]
    return (f'<div class="nbmap"><div class="col">{chips(ins, "a")}</div>'
            f'<div class="mid"><span>받는다 →</span><b>{code}</b><span>→ 준다</span></div>'
            f'<div class="col">{chips(outs, "b")}</div></div>')


# ---------------------------------------------------------------- 마크다운 일부 → HTML
def md_to_html(text, rule_doc):
    text = re.sub(r"<!-- /?gen[^>]*-->\n?", "", text)
    return "".join(blocks(text.splitlines(), rule_doc))


def inline(s, rule_doc):
    codes = []

    def keep(m):
        codes.append("<code>" + html.escape(m.group(1)) + "</code>")
        return f"\x00{len(codes) - 1}\x00"

    t = html.escape(re.sub(r"`([^`]+)`", keep, s), quote=False)
    t = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", lambda m: f'<a href="{md_link(m.group(2))}">{m.group(1)}</a>', t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(rf"\b({RID})\b", lambda m: f'<a class="rid" href="#r-{m.group(1)}">{m.group(1)}</a>'
               if m.group(1) in rule_doc else m.group(1), t)
    return re.sub(r"\x00(\d+)\x00", lambda m: codes[int(m.group(1))], t)


def md_link(href):
    if href.endswith(".md") and "/" not in href.strip("./").replace("modules/", ""):
        name = Path(href).stem
        return "#" + (("m-" if (MOD / (name + ".md")).exists() and name != "README" else "d-") + name.split("-")[0].lower())
    return href


LIST_RE = re.compile(r"^(\s*)([-*]|\d+\.)\s+(.*)$")


def blocks(lines, rd):
    res, i, n = [], 0, len(lines)
    while i < n:
        s = lines[i].strip()
        if not s:
            i += 1
            continue
        if s.startswith("```"):
            lang = s[3:].strip()
            j = i + 1
            while j < n and not lines[j].strip().startswith("```"):
                j += 1
            if lang != "mermaid":
                res.append("<pre><code>" + html.escape("\n".join(lines[i + 1:j])) + "</code></pre>")
            i = j + 1
            continue
        m = re.match(r"^(#{1,4})\s+(.*)$", s)
        if m:
            lv, t = len(m.group(1)), m.group(2)
            rid = re.match(rf"({RID})\b", t)
            idattr = f' id="r-{rid.group(1)}"' if rid else ""
            res.append(f"<h{lv}{idattr}>{inline(t, rd)}</h{lv}>")
            i += 1
            continue
        if re.fullmatch(r"-{3,}", s):
            res.append("<hr>")
            i += 1
            continue
        if s.startswith(">"):
            buf = []
            while i < n and lines[i].strip().startswith(">"):
                buf.append(re.sub(r"^\s*>\s?", "", lines[i]))
                i += 1
            res.append("<blockquote>" + "".join(blocks(buf, rd)) + "</blockquote>")
            continue
        if s.startswith("|") and i + 1 < n and re.fullmatch(r"\|?[\s:|-]+\|?", lines[i + 1].strip()):
            head = split_row(s)
            i += 2
            t = ['<div class="tbl"><table><thead><tr>'] + [f"<th>{inline(c, rd)}</th>" for c in head] + ["</tr></thead><tbody>"]
            while i < n and lines[i].strip().startswith("|"):
                r = (split_row(lines[i]) + [""] * len(head))[:len(head)]
                first = re.match(rf"\*\*({RID})\*\*", r[0])
                idattr = f' id="r-{first.group(1)}"' if first else ""
                t.append(f"<tr{idattr}>" + "".join(f"<td>{inline(c, rd)}</td>" for c in r) + "</tr>")
                i += 1
            res.append("".join(t) + "</tbody></table></div>")
            continue
        if LIST_RE.match(lines[i]):
            items = []
            while i < n and (m := LIST_RE.match(lines[i])):
                items.append((len(m.group(1)), m.group(2)[0].isdigit(), m.group(3)))
                i += 1
            res.append(render_list(items, rd))
            continue
        buf = [inline(s, rd)]
        i += 1
        while i < n:
            t = lines[i].strip()
            if not t or t.startswith(("```", "#", ">", "|")) or LIST_RE.match(lines[i]) or re.fullmatch(r"-{3,}", t):
                break
            buf.append(inline(t, rd))
            i += 1
        res.append("<p>" + "<br>".join(buf) + "</p>")
    return res


def render_list(items, rd):
    out, stack = [], []
    for ind, ordered_, text in items:
        tag = "ol" if ordered_ else "ul"
        while stack and ind < stack[-1][0]:
            out.append(f"</li></{stack.pop()[1]}>")
        if not stack or ind > stack[-1][0]:
            out.append(f"<{tag}>")
            stack.append((ind, tag))
        else:
            out.append("</li>")
        out.append("<li>" + inline(text, rd))
    while stack:
        out.append(f"</li></{stack.pop()[1]}>")
    return "".join(out)


CSS = """
:root{--paper:#F4F3EE;--surface:#FFF;--sunk:#EDEBE3;--ink:#1E211F;--muted:#6C7169;--faint:#9A9D94;--line:#DEDBD2;
--accent:#3B7A52;--accent-soft:#E4EDE4;--gold:#9E7420;--gold-soft:#F2EBDA;--stone:#7E7768;
--display:"Gowun Batang",Georgia,serif;--body:"Noto Sans KR","Apple SD Gothic Neo",sans-serif;
--mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;color-scheme:light}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--paper:#161816;--surface:#1E211F;--sunk:#252825;--ink:#E9EAE5;
--muted:#9BA096;--faint:#6E736A;--line:#32362F;--accent:#7FB98F;--accent-soft:#223026;--gold:#D5AC5E;--gold-soft:#302819;--stone:#B3AB99;color-scheme:dark}}
:root[data-theme="dark"]{--paper:#161816;--surface:#1E211F;--sunk:#252825;--ink:#E9EAE5;--muted:#9BA096;--faint:#6E736A;--line:#32362F;
--accent:#7FB98F;--accent-soft:#223026;--gold:#D5AC5E;--gold-soft:#302819;--stone:#B3AB99;color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:400 15px/1.7 var(--body);letter-spacing:-.011em;word-break:keep-all;overflow-wrap:break-word}
.shell{display:grid;grid-template-columns:230px 1fr;min-height:100vh}
nav.side{position:sticky;top:0;height:100vh;overflow:auto;border-right:1px solid var(--line);background:var(--surface);padding:18px 12px}
nav.side h4{margin:16px 8px 6px;font-size:12px;color:var(--muted);letter-spacing:.06em}
nav.side a{display:block;padding:5px 8px;border-radius:8px;color:var(--ink);text-decoration:none;font-size:14px}
nav.side a b{display:inline-block;width:36px;color:var(--accent);font-family:var(--mono);font-size:12.5px}
nav.side a.on{background:var(--accent-soft);font-weight:700}
.brand{font:700 17px/1.3 var(--display);margin:2px 8px 4px}
#theme{margin:6px 8px;border:1px solid var(--line);background:var(--paper);color:var(--ink);border-radius:999px;padding:3px 12px;font:500 12px var(--body);cursor:pointer}
main{padding:28px 32px 64px;max-width:1040px}
.page{display:none}.page.on{display:block}
h1,h2,h3,h4{text-wrap:balance;margin:0}
h1{font:700 26px/1.35 var(--display);margin-bottom:12px}
h2{font:700 19px/1.4 var(--display);margin:28px 0 10px;color:var(--accent)}
h3{font-size:16px;margin:22px 0 8px;padding-left:10px;border-left:3px solid var(--gold)}
h4{font-size:15px;margin:16px 0 6px;color:var(--stone)}
h3[id]:target,tr[id]:target{background:var(--gold-soft)}
p{margin:0 0 10px}.lead{color:var(--muted)}
code{font:500 .87em var(--mono);background:var(--sunk);padding:1px 5px;border-radius:5px}
pre{background:var(--sunk);border:1px solid var(--line);border-radius:9px;padding:12px 14px;overflow-x:auto;font:400 12.5px/1.6 var(--mono);margin:0 0 14px}
pre code{background:none;padding:0;font:inherit}
blockquote{margin:0 0 14px;padding:10px 14px;background:var(--gold-soft);border-left:3px solid var(--gold);border-radius:0 9px 9px 0}
blockquote p:last-child{margin:0}
ul,ol{margin:0 0 10px;padding-left:22px}
.tbl{overflow-x:auto;margin:0 0 14px}
table{border-collapse:collapse;width:100%;font-size:13.5px;font-variant-numeric:tabular-nums}
th,td{border:1px solid var(--line);padding:5px 8px;vertical-align:top;text-align:left}
th{background:var(--accent-soft)}
a{color:var(--accent)}a.rid{font-family:var(--mono);font-size:.88em;text-decoration:none;border-bottom:1px dotted}
.layers{display:grid;grid-template-columns:repeat(6,1fr);gap:10px;margin:8px 0 10px}
.layer h3{border:0;padding:0;margin:0 0 8px;font-size:13px;color:var(--muted)}
.card{display:block;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:8px;color:var(--ink);text-decoration:none}
.card:hover{border-color:var(--accent)}
.card .code{font:700 12px var(--mono);color:var(--accent)}.card .nm{display:block;font-weight:700;margin:2px 0 4px}
.card .why{display:block;font-size:12.5px;line-height:1.5;color:var(--muted)}.card .cnt{display:block;font-size:11.5px;color:var(--faint);margin-top:6px}
table.matrix{width:auto}table.matrix td{text-align:center;min-width:30px}table.matrix td.hit{background:var(--accent-soft);font-weight:700;cursor:help}
table.matrix th.v{writing-mode:vertical-rl;text-align:left}
.nbmap{display:grid;grid-template-columns:1fr 120px 1fr;gap:12px;align-items:start;margin:0 0 22px;padding:14px;background:var(--surface);border:1px solid var(--line);border-radius:14px}
.nbmap .mid{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;align-self:center;font-size:12px;color:var(--muted)}
.nbmap .mid b{font:700 22px var(--mono);color:var(--accent)}
.nb{border:1px solid var(--line);border-radius:10px;padding:6px 10px;margin-bottom:6px;background:var(--paper)}
.nb a{text-decoration:none;color:var(--ink)}.nb a b{color:var(--accent);font-family:var(--mono)}
.nb ul{margin:4px 0 0;padding-left:16px;font-size:12.5px;line-height:1.55}.nb .when{color:var(--faint);font-size:11px}
.nb.none{color:var(--faint);font-size:12.5px}
@media (max-width:900px){.shell{grid-template-columns:1fr}nav.side{position:static;height:auto}.layers{grid-template-columns:repeat(2,1fr)}.nbmap{grid-template-columns:1fr}main{padding:18px 14px}}
"""

JS = """(function(){
var R=__RULES__,r=document.documentElement;
document.getElementById('theme').onclick=function(){var d=r.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');r.dataset.theme=d==='dark'?'light':'dark';};
function show(){var h=location.hash.slice(1)||'overview',page=h,anchor=null;
 if(h.indexOf('r-')===0){page=R[h.slice(2)];anchor=h;}
 var el=document.getElementById(page);if(!el){page='overview';el=document.getElementById(page);}
 document.querySelectorAll('.page').forEach(function(s){s.classList.toggle('on',s===el);});
 document.querySelectorAll('nav.side a').forEach(function(a){a.classList.toggle('on',a.getAttribute('href')==='#'+page);});
 var t=anchor&&document.getElementById(anchor);if(t)t.scrollIntoView();else window.scrollTo(0,0);}
addEventListener('hashchange',show);show();})();"""

PAGE = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>충북혁신도시 키우기 설계</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=Noto+Sans+KR:wght@400;500;700&display=swap" rel="stylesheet">
<!-- 생성 파일: scripts/docs/build_sim_docs.py 가 docs/sim/*.md 에서 만든다. 직접 고치지 않는다. -->
<style>{css}</style>
</head>
<body>
<div class="shell">
<nav class="side">
<div class="brand">충북혁신도시 키우기 설계</div>
<button id="theme" type="button">밝게/어둡게</button>
<h4>넓게</h4><a href="#overview">전체 지도</a>{nav_docs}
<h4>깊게 — 모듈</h4>{nav_mods}
</nav>
<main>
{body}
</main>
</div>
<script>{js}</script>
</body>
</html>
"""



# ---------------------------------------------------------------- 생성: 게임 자료 (ENG-06)
GAME_DATA = ROOT / "web/game/data"
SECTORS = ["housing", "edu", "care", "green", "traffic", "shop", "industry", "tech", "culture"]
SEC_KO = {"주거": "housing", "교육": "edu", "의료복지": "care", "녹지환경": "green", "교통": "traffic",
          "상권": "shop", "산업": "industry", "기술": "tech", "문화관광": "culture"}
RARITY = {"흔함": "common", "희귀": "rare", "전설": "legend"}


def split_top(s, sep=" · "):
    """괄호 밖의 sep 로만 자른다."""
    out, depth, cur, i = [], 0, "", 0
    while i < len(s):
        if s[i] in "[{(":
            depth += 1
        elif s[i] in "]})":
            depth -= 1
        if depth == 0 and s.startswith(sep, i):
            out.append(cur)
            cur, i = "", i + len(sep)
            continue
        cur += s[i]
        i += 1
    out.append(cur)
    return [x.strip() for x in out]


def parse_value(s):
    """표의 출발값 칸 한 조각 → JSON 값. 읽을 수 없으면 (False, None)."""
    s = s.strip().strip("`").strip()
    s = s.replace("−", "-")
    if re.fullmatch(r"-?[\d.,]+", s):
        return True, float(s.replace(",", "")) if "." in s else int(s.replace(",", ""))
    if s[:1] in "[{":
        if "…" in s:
            return False, None
        js = re.sub(r"([{,])\s*([A-Za-z_]\w*)\s*:", r'\1"\2":', s)
        import json
        try:
            return True, json.loads(js)
        except ValueError:
            return False, None
    return False, None


def map_nums(v, f, skip_first=False):
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        return f(v)
    if isinstance(v, list):
        return [x if (skip_first and i == 0) else map_nums(x, f) for i, x in enumerate(v)]
    if isinstance(v, dict):
        return {k: map_nums(x, f) for k, x in v.items()}
    return v


def num(x):
    x = round(x, 10)
    return int(x) if x == int(x) else x


def parse_range(lever, value):
    """레버 칸 → (lever, min, max). 범위가 안 적힌 ✓ 는 (True, None, None)."""
    l = lever.replace("−", "-")
    if "✓" not in l:
        return False, value, value
    skip = "첫 값" in l
    m = re.search(r"×([\d.]+)~×([\d.]+)", l)
    if m:
        a, b = float(m.group(1)), float(m.group(2))
        return True, map_nums(value, lambda x: num(x * a), skip), map_nums(value, lambda x: num(x * b), skip)
    m = re.search(r"(-?[\d.]+)~(-?[\d.]+)", l)
    if m:
        a, b = float(m.group(1)), float(m.group(2))
        return True, map_nums(value, lambda x: num(a)), map_nums(value, lambda x: num(b))
    return True, None, None


def parse_cards():
    """dck-cards.md 목록 표 → cards.json (DCK-10). 표에 없는 칸(tags·mass·needs·forms·scalePop)은 만들지 않는다."""
    text = (MOD / "dck-cards.md").read_text(encoding="utf-8")
    cards = []
    lvname = {"school": ["학교", "큰 학교", "명문고"], "factory": ["소공장", "중공장", "대공장"],
              "nshop": ["근린상가", "복합상가", "대형 쇼핑몰"]}
    listing, rules = text.split("## 놓는 법", 1)
    how = {r[0]: r for r in table_rows(rules, "id")}                    # DCK-11
    for r in table_rows(listing, "id"):
        if len(r) < 9:
            err(f"dck-cards.md: 칸이 모자란 줄 {r}")
            continue
        cid, name, tier, kind, contrib, cost, months, m2, rar = r[:9]
        c = {"id": cid, "name": name, "tier": None if tier == "—" else tier, "kind": kind,
             "rarity": RARITY.get(rar, rar)}
        w, effect = {}, None
        body = re.sub(r"\((?:비율 조정|정규화|철거 포함|형태:[^)]*)\)", "", contrib).strip()
        if kind == "policy":
            mm = re.fullmatch(r"([^\s]+) 점수 ×([\d.]+)", body)
            if mm:
                effect = {"type": "scoreMult", "sectors": [SEC_KO[x] for x in mm.group(1).split("·")], "v": float(mm.group(2))}
            elif body.startswith("유치 성사"):
                effect = {"type": "recruitProb", "v": 0.15}
            elif body.startswith("상권 소진속도"):
                effect = {"type": "absorbMult", "sector": "shop", "v": 1.3}
            elif body.startswith("정착 유입"):
                effect = {"type": "settleMult", "v": 1.3}
            elif body.startswith("유지비"):
                effect = {"type": "upkeepMult", "v": 0.9}
            else:
                err(f"dck-cards.md: 읽을 수 없는 제도 효과 {cid} {contrib}")
        else:
            for tok in split_top(body):
                mm = re.fullmatch(r"(\S+?)(?:\s+(-?[\d.]+))?", tok.replace("−", "-"))
                if not mm or mm.group(1) not in SEC_KO:
                    err(f"dck-cards.md: 읽을 수 없는 기여 {cid} {tok}")
                    continue
                w[SEC_KO[mm.group(1)]] = float(mm.group(2)) if mm.group(2) else 1.0
            tot = sum(w.values())
            if abs(tot - 1.0) > 1e-9:
                if "정규화" in contrib:
                    w = {k: round(v / tot, 6) for k, v in w.items()}
                else:
                    err(f"dck-cards.md: {cid} 기여 합 {tot} != 1")
            w = {k: num(v) for k, v in w.items()}
        c["w"] = w
        if effect:
            c["effect"] = effect
        c["cost"] = None if cost in ("협상", "—") else int(cost.replace(",", ""))
        if cost == "협상":
            c["negotiated"] = True
        c["months"] = 0 if months == "—" else int(months)
        if "/ha" in m2:
            c["m2PerHa"] = int(m2.replace("/ha", "").replace(",", ""))
            c["m2"] = 0
        else:
            c["m2"] = 0 if m2 == "—" else int(m2.replace(",", ""))
        c["lv"] = lvname.get(cid, [name, name + " Lv2", name + " Lv3"])
        if cid == "nshop":
            c["forms"] = [{"id": "g", "label": "일반"}, {"id": "f", "label": "음식", "tags": ["food"]}]
        if cid in how:
            _, many, site, built = how.pop(cid)[:4]
            if many != "—":
                c["max"], c["unit"] = int(many[:-1]), many[-1]
            if "길가" in site or "물가" in site:
                c["site"] = "road" if "길가" in site else "water"
            if "공원" in site:
                c["park"] = True
            if built != "—":
                c["built"] = built
        cards.append(c)
    if how:
        err(f"dck-cards.md: 놓는 법에 없는 카드 {list(how)}")
    if len(cards) != 70:
        err(f"dck-cards.md: 카드가 {len(cards)}종 (70종이어야 한다)")
    return cards


def parse_coef(cards):
    """모듈 「구현」 표 → coef.json · coef.design.json (ENG-06)."""
    coef, order = {}, 0
    for p in sorted(MOD.glob("*.md")):
        for r in table_rows(p.read_text(encoding="utf-8"), "키"):
            if len(r) < 3:
                continue
            keys = re.findall(r"`([^`]+)`", r[0])
            lever_cell = r[2]
            why = r[3] if len(r) > 3 else ""
            vals = split_top(r[1])
            only = re.search(r"([\w·]+) 만 ×", lever_cell)
            if len(keys) > 1 and len(vals) == 1 and not parse_value(vals[0])[0]:
                vals = vals * len(keys)
            if len(keys) > 1 and len(vals) != len(keys):
                err(f"{rel(p)}: {keys} 와 값 {vals} 개수가 다르다")
                continue
            for i, k in enumerate(keys):
                raw = vals[i] if len(keys) > 1 else r[1]
                ok, v = parse_value(raw)
                targets = [(k, ok, v)]
                if k.endswith(".<부문>"):
                    base = k[:-5]
                    m = re.fullmatch(r"각 `?([\d.]+)`?", raw.strip())
                    if m:
                        targets = [(f"{base}.{s}", True, float(m.group(1))) for s in SECTORS]
                    elif ok and isinstance(v, dict):
                        targets = [(f"{base}.{s}", True, x) for s, x in v.items()]
                    else:
                        err(f"{rel(p)}: {k} 값 '{raw}' 를 읽을 수 없다")
                        continue
                for kk, ok2, v2 in targets:
                    lever_ok = lever_cell
                    if only and kk.split(".")[-1] not in only.group(1).split("·"):
                        lever_ok = "✗ 고정"
                    entry = {"value": v2, "lever": False, "min": v2, "max": v2, "why": f"{rel(p)} · {why}".strip(" ·")}
                    if not ok2:
                        entry.update(value=None, min=None, max=None, pending=raw.strip(" `"))
                    else:
                        lv, mn, mx = parse_range(lever_ok, v2)
                        entry.update(lever=lv, min=mn, max=mx)
                        if lv and mn is None:
                            entry["range"] = "범위 없음 — 실행기는 움직이지 않는다"
                    if kk in coef:
                        continue
                    coef[kk] = entry
    # 표 밖 prose 에서 읽는 것
    sc = (MOD / "scr.md").read_text(encoding="utf-8")
    m = re.search(r"^궁합: (.+)$", sc, re.M)
    pairs = []
    if m:
        for a, b, v in re.findall(r"(\S+?)·(\S+?) (\d+\.\d+|\d+)", m.group(1)):
            if a in SEC_KO and b in SEC_KO:
                pairs.append({"a": SEC_KO[a], "b": SEC_KO[b], "m": float(v)})
    if "score.synergy" in coef and pairs:
        e = coef["score.synergy"]
        e.pop("pending", None)
        e.pop("range", None)
        e.update(value=pairs, lever=True, min=[{**x, "m": num(x["m"] * 0.5)} for x in pairs],
                 max=[{**x, "m": num(x["m"] * 2)} for x in pairs])
    elif "score.synergy" in coef:
        err("scr.md: 궁합 줄을 읽을 수 없다")
    dk = (MOD / "dck.md").read_text(encoding="utf-8")
    m = re.search(r"희귀 1종\(9\)\*\* = 44종: (.+?)\.", dk)
    if m and "unlock.start" in coef:
        rare9 = [x.strip() for x in m.group(1).split("·")]
        ids = [c["id"] for c in cards if c["rarity"] == "common"] + rare9
        known = {c["id"] for c in cards}
        if len(ids) != 44 or any(x not in known for x in ids):
            err(f"dck.md: 처음 해금 목록이 44종이 아니거나 없는 카드가 있다 ({len(ids)})")
        e = coef["unlock.start"]
        e.pop("pending", None)
        e.update(value=ids, min=ids, max=ids)
    design = {k: e["value"] for k, e in coef.items() if not e["lever"]}
    return coef, design


def parse_balance():
    """balance.md 「설정 값」 표 → balance.json (BAL-14·16, 실행기 전용). 이름 칸(점 포함)은 따옴표 없이 적는다."""
    import json
    out = {}
    for r in table_rows((D / "balance.md").read_text(encoding="utf-8"), "키"):
        if len(r) < 2:
            continue
        k = re.findall(r"`([^`]+)`", r[0])
        s = r[1].strip().strip("`").strip()
        if len(k) != 1:
            continue
        ok, v = parse_value(s)
        if not ok and s[:1] in "[{":
            js = re.sub(r"([{\[,])\s*([A-Za-z_][\w.]*)\s*(?=[:,\]}])", r'\1"\2"', s)
            try:
                ok, v = True, json.loads(js)
            except ValueError:
                ok = False
        if not ok:
            err(f"balance.md: {k[0]} 값 '{s}' 를 읽을 수 없다")
            continue
        out[k[0]] = v
    return out


def gen_game_data():
    import json
    cards = parse_cards()
    coef, design = parse_coef(cards)
    dump = lambda o: json.dumps(o, ensure_ascii=False, indent=1) + "\n"
    return {GAME_DATA / "cards.json": dump({"v": 1, "cards": cards}),
            GAME_DATA / "coef.json": dump({"v": 1, "coef": coef}),
            GAME_DATA / "coef.design.json": dump({"v": 1, "fixed": design}),
            GAME_DATA / "balance.json": dump({"v": 1, "balance": parse_balance()})}


# ---------------------------------------------------------------- 실행
def main():
    check = "--check" in sys.argv
    mods = read_modules()
    defs = collect_rules(mods)
    links = read_links(mods, defs)
    collect_coef()
    check_lengths()

    outputs = {}
    for c, m in mods.items():
        t = m["file"].read_text(encoding="utf-8")
        outputs[m["file"]] = replace_gen(t, "io", gen_io(c, links))
    rd = D / "README.md"
    t = rd.read_text(encoding="utf-8")
    t = replace_gen(t, "modules", gen_modules_table(mods, links))
    t = replace_gen(t, "map", gen_map(mods, links))
    outputs[rd] = t
    outputs.update(gen_game_data())

    if "--tests" in sys.argv:
        tests = "".join(p.read_text(encoding="utf-8") for p in (ROOT / "tests/game").glob("*.mjs")) if (ROOT / "tests/game").exists() else ""
        missing = [r for r in sorted(defs) if r not in tests]
        print(f"시험 없는 규칙 {len(missing)} / {len(defs)}")
        print(" ".join(missing))
        return

    if ERR:
        print("\n".join("✗ " + e for e in ERR))
        sys.exit(1)

    stale = []
    for p, new in outputs.items():
        if not p.exists() or p.read_text(encoding="utf-8") != new:
            stale.append(str(p.relative_to(ROOT)) if p.parent == GAME_DATA else rel(p))
            p.parent.mkdir(parents=True, exist_ok=True)
            if not check:
                p.write_text(new, encoding="utf-8")
    # sian 은 생성 구역이 반영된 문서로 만든다
    sian = build_sian(mods, links, defs)
    sp = D / "sian.html"
    if not sp.exists() or sp.read_text(encoding="utf-8") != sian:
        stale.append(rel(sp))
        if not check:
            sp.write_text(sian, encoding="utf-8")
    if check and stale:
        print("생성물이 낡았다: python3 scripts/docs/build_sim_docs.py\n  " + "\n  ".join(stale))
        sys.exit(1)
    print(f"모듈 {len(mods)} · 규칙 {len(defs)} · 연계 {len(links)} — " + ("일치" if check else f"다시 만든 것 {len(stale)}"))


if __name__ == "__main__":
    main()
