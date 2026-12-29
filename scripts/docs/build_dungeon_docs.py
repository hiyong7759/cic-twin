#!/usr/bin/env python3
"""docs/games/dungeon/ 핵앤슬래시 설계 문서의 검사·생성기.

존재 이유: 모듈로 나눈 설계는 전체 그림(무엇이 무엇과 이어지나)과 깊은 그림(모듈 하나와 그 이웃)을
같이 봐야 이해된다. 사람이 맞추지 않고 md 에서 바로 만든다.

  python3 scripts/docs/build_dungeon_docs.py          # 검사 + sian.html 다시 만들기
  python3 scripts/docs/build_dungeon_docs.py --check  # 검사만. sian.html 이 낡았어도 실패

검사하는 것: 규칙 번호는 한 번만 정의 · 가리킨 번호는 정의됨 · 계수 키는 한 번만 정의되고 쓴 키는 정의됨 ·
links.md 의 모듈 코드가 있음. 마크다운 그리기는 build_sim_docs.py 의 것을 같이 쓴다.
"""
import html
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_sim_docs as S  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
D = ROOT / "docs/games/dungeon"
MOD = D / "modules"
RID = r"(?:[A-Z]{3}|DG)-\d{2}"
LAYERS = ["바탕", "판 밖", "판 안", "성장"]
DOCS = [("README.md", "입구 · 공통 원칙"), ("decisions.md", "결정 · 승인 대기"), ("flows.md", "흐름"),
        ("links.md", "연계 표"), ("engine.md", "엔진"), ("research.md", "선례 조사"), ("worldview.md", "세계관 초안"), ("story-draft.md", "서사 초안"), ("skills-draft.md", "스킬 갈래 초안"), ("party-draft.md", "서브 캐릭터 초안")]
OWNER = {"DG": "README.md", "DGE": "engine.md"}
EXT = {"지도 자료": ("MAP", "지도 자료")}
ORDER = ["CTY", "FLD", "RSH", "EDG", "BOS", "RFT", "CBT", "KNW", "SKL", "GER"]  # 연계도에서 선이 덜 꼬이는 순서
ERR = []

# 전체 그림에 쓰는 요약. 글은 짧게, 근거는 규칙 번호로만 단다(번호는 검사한다).
LOOP = [
    ("도시를 돌아다닌다", "싸움이 없다. 건물을 조사해 지식 조각을, 길가에서 재료를 모으고 장비를 맞춘다", ["FLD-01", "FLD-03", "FLD-04"]),
    ("불 켜진 문의 건물을 고른다", "등급마다 문 셋, 모두 열다섯. 문 앞에서 「여유·알맞음·벅참」을 보고 고른다. 찾은 문은 큰 지도에서 바로 간다", ["CTY-08", "FLD-05"]),
    ("건물마다 다른 놀이로 싸운다", "첫 건물은 90초 폭주. 네 문에서 밀려오는 몹을 버티며, 30초마다 내 스킬 하나를 그 안에서만 크게 키운다", ["RSH-01", "RSH-02", "RSH-03"]),
    ("보스 하나와 겨룬다", "정화도가 차면 보스전 문이 켜진다. 간판 용과 과열 용광로가 번갈아 나오고, 공격을 읽고 피하며 쓰러뜨려 봉인한다", ["BOS-01", "BOS-03", "BOS-05"]),
    ("끝나면 상자, 쓰러지면 바로 다시", "시간이 다 되면 남은 몹이 한꺼번에 봉인되고 상자가 나온다. 쓰러지면 상자만 없다", ["RSH-05", "CBT-03"]),
    ("쌓이고, 갈고닦는다", "보상·지식·행동 수치가 쌓여 새 스킬이 생기고, 숙련·스킬 트리·시너지·장비로 키운다. 많이 쓴 쪽으로 직업이 생긴다", ["RFT-09", "SKL-02", "SKL-07", "SKL-10"]),
    ("구역이 밝아진다", "정화도가 오를수록 구역이 단계별로 밝아지고, 일정 이상이면 보스전 문이 켜진다", ["CTY-04", "CTY-05"]),
]
POWER = [
    ("팔 부품 강도", "등급·강화", "GER-02"),
    ("스킬 위력", "스킬마다 정해진 값", "SKL-01"),
    ("숙련 배율", "반복한 만큼", "SKL-04"),
    ("지식 보정", "그 속성 지식이 있으면", "KNW-04"),
    ("팔 부품 계열", "날·충격·사출·장치", "GER-03"),
    ("시너지", "통찰한 두 스킬을 함께 장착", "SKL-12"),
]


def err(m):
    ERR.append(m)


def rel(p):
    return str(Path(p).relative_to(D))


def md_files():
    return [D / f for f, _ in DOCS] + sorted(MOD.glob("*.md"))


def coef():
    vals, where = {}, {}
    for p in md_files():
        for r in S.table_rows(p.read_text(encoding="utf-8"), "계수 키"):
            k = r[0]
            if k in vals:
                err(f"계수 {k} 가 두 번 정의됨: {rel(where[k])} · {rel(p)}")
            vals[k], where[k] = r[1], p
    for p in md_files():
        for k in set(re.findall(r"`([a-z]{3}\.[a-z_]+)`", p.read_text(encoding="utf-8"))):
            if k not in vals:
                err(f"{rel(p)}: 정의 안 된 계수 {k}")
    return vals


def read_modules():
    mods = {}
    files = sorted(MOD.glob("*.md"), key=lambda p: (ORDER.index(p.stem.upper()) if p.stem.upper() in ORDER else 99, p.stem))
    for p in files:
        t = p.read_text(encoding="utf-8")
        m = re.match(r"# ([A-Z]{3}) (.+)", t)
        why = re.search(r"^> \*\*존재 이유\*\* — (.+)$", t, re.M)
        layer = re.search(r"^> \*\*층\*\* — (.+)$", t, re.M)
        if not (m and why and layer) or layer.group(1).strip() not in LAYERS:
            err(f"{rel(p)}: 첫 줄 '# CODE 이름', '> **존재 이유** — …', '> **층** — {'/'.join(LAYERS)}' 가 필요")
            continue
        mods[m.group(1)] = {"name": m.group(2).strip(), "why": why.group(1).strip(), "layer": layer.group(1).strip(), "file": p}
    return mods


def rules():
    """규칙 번호 → {파일, 제목, 상태, 본문에서 가리킨 번호들}."""
    defs = {}
    for p in md_files():
        cur = None
        for line in p.read_text(encoding="utf-8").splitlines():
            h = re.match(rf"^###\s+({RID})\s+(.*)$", line)
            if h:
                rid, title = h.group(1), h.group(2)
                if rid in defs:
                    err(f"{rid} 가 두 번 정의됨")
                code = rid.split("-")[0]
                own = OWNER.get(code, f"modules/{code.lower()}.md")
                if rel(p) != own:
                    err(f"{rid} 는 {own} 에 있어야 한다")
                st = re.search(r"〔([^〕]+)〕", title)
                defs[rid] = {"file": p, "title": re.sub(r"\s*〔[^〕]+〕", "", title).strip(),
                             "status": st.group(1) if st else "", "refs": set()}
                cur = rid
                continue
            if line.startswith("## "):
                cur = None
            if cur:
                defs[cur]["refs"] |= set(re.findall(rf"\b({RID})\b", line)) - {cur}
    for p in md_files():
        for rid in set(re.findall(rf"\b({RID})\b", p.read_text(encoding="utf-8"))):
            if rid not in defs and not rid.startswith(("GEN-", "ENG-")):  # GEN·ENG 는 /sim 규칙
                err(f"{p.name}: 없는 규칙 {rid}")
    return defs


def kind(status):
    if "검토 중" in status:
        return "open"
    if "사용자 기준" in status:
        return "std"
    if "제안" in status and "결정" in status:
        return "mix"
    return "dec" if "결정" in status else "prop"


def read_links(mods):
    out = []
    for r in S.table_rows((D / "links.md").read_text(encoding="utf-8"), "값"):
        v, a, b, when, rule = (r + [""] * 5)[:5]
        src = EXT[a][0] if a in EXT else (re.findall(r"\b[A-Z]{3}\b", a) or [""])[0]
        if src != "MAP" and src not in mods:
            err(f"links.md: 주는 곳 {a}")
        for dst in re.findall(r"\b([A-Z]{3})\b", b):
            if dst not in mods:
                err(f"links.md: 받는 곳 {dst}")
            out.append({"v": v, "a": src, "b": dst, "when": when, "rule": rule})
    return out


def tag_table():
    k = S.table_rows((MOD / "knw.md").read_text(encoding="utf-8"), "속성")
    i = {r[0]: r for r in S.table_rows((MOD / "skl.md").read_text(encoding="utf-8"), "속성")}
    return [{"tag": r[0], "use": r[1], "rift": r[2], "syn": i.get(r[0], ["", "", ""])[1],
             "kind": i.get(r[0], ["", "", ""])[2]} for r in k]


# ---------------------------------------------------------------- 그리기
def page_id(p):
    p = Path(p)
    return ("m-" if p.parent == MOD else "d-") + p.stem.lower()


def badge_html(h):
    return re.sub(r"〔([^〕]+)〕", lambda m: f'<span class="st {kind(m.group(1))}">{html.escape(m.group(1))}</span>', h)


def chip(rid, defs):
    return f'<a class="rid" href="#r-{rid}">{rid}</a>'


def mod_chip(c, mods):
    if c == "MAP":
        return '<span class="mc ext">지도 자료</span>'
    return f'<a class="mc" href="#{page_id(mods[c]["file"])}"><b>{c}</b> {html.escape(mods[c]["name"])}</a>'


def status_bar(rids, defs):
    n = defaultdict(int)
    for r in rids:
        n[kind(defs[r]["status"])] += 1
    tot = max(1, len(rids))
    seg = "".join(f'<i class="{k}" style="width:{n[k] * 100 / tot:.1f}%"></i>' for k in ("dec", "mix", "std", "prop", "open") if n[k])
    return f'<span class="bar">{seg}</span>'


def overview(mods, links, defs, cv):
    loop = "".join(
        f'<li><b>{html.escape(t)}</b><span>{html.escape(d)}</span><span class="rs">{" ".join(chip(r, defs) for r in rs)}</span></li>'
        for t, d, rs in LOOP)
    power = '<span class="x">×</span>'.join(
        f'<a class="pf" href="#r-{r}"><b>{html.escape(n)}</b><span>{html.escape(d)}</span><code>{r}</code></a>' for n, d, r in POWER)
    kb = float(cv["knw.bonus"])
    em = float(cv["skl.embody_mult"])
    deep = 1 + (kb - 1) * em
    tags = "".join(f'<tr><td><b>{html.escape(t["tag"])}</b></td><td>{html.escape(t["use"])}</td><td>{html.escape(t["rift"])}</td>'
                   f'<td>{S.inline(t["syn"], {})}</td><td>{html.escape(t["kind"])}</td></tr>' for t in tag_table())
    cols = []
    for layer in LAYERS:
        cards = []
        for c, m in mods.items():
            if m["layer"] != layer:
                continue
            rids = [r for r in defs if r.startswith(c + "-")]
            nin = sum(1 for l in links if l["b"] == c)
            nout = sum(1 for l in links if l["a"] == c)
            cards.append(f'<a class="card" href="#{page_id(m["file"])}"><span class="code">{c}</span>'
                         f'<span class="nm">{html.escape(m["name"])}</span><span class="why">{html.escape(m["why"])}</span>'
                         f'<span class="cnt">규칙 {len(rids)} · 받는 값 {nin} · 주는 값 {nout}</span>{status_bar(rids, defs)}</a>')
        cols.append(f'<div class="layer"><h3>{layer}</h3>{"".join(cards)}</div>')
    return f"""
<h1>전체 그림</h1>
<p class="lead">현실 동네의 위치·지형 위 미래 도시에서 균열을 봉인하는 게임. 위에서 아래로 — 한 판이 도는 고리, 모듈이 값을 주고받는 지도,
강해지는 식, 시너지가 생기는 조합, 속성이 모듈을 꿰는 방식. 무엇이든 누르면 그 모듈의 깊은 그림으로 간다.</p>
<div class="legend"><span class="st dec">결정</span> 사용자가 정함 <span class="st mix">결정 + 제안</span> 방향은 정함, 방식은 제안
<span class="st std">사용자 기준</span> 기준을 규칙으로 옮김(승인 대기) <span class="st prop">제안</span> 승인 대기 <span class="st open">검토 중</span> 사용자가 나중에 정함</div>

<h2>1. 한 판이 도는 고리</h2>
<ol class="loop">{loop}</ol>
<p class="note">마지막 칸에서 다시 첫 칸으로. 정리한 균열은 사라지고 다른 자리에 새로 생긴다 — 언제 생기는지는 검토 중({chip("RFT-02", defs)}). 등급은 입구에 보이고 플레이어가 고른다({chip("RFT-03", defs)}).</p>

<h2>2. 모듈 지도 — 누가 누구에게 값을 주나</h2>
<p class="lead">모듈을 누르면 오가는 값이 아래에 뜨고, 두 번 누르면 깊은 그림으로 간다. 선 = 값이 간다(정본: 연계 표).</p>
<div class="graphbox"><svg id="graph" role="img" aria-label="모듈 연계도"></svg></div>
<div id="gsel" class="gsel">모듈을 하나 누르세요.</div>

<h2>3. 층별 모듈</h2>
<p class="lead">막대 = 그 모듈 규칙의 상태 비율.</p>
<div class="layers">{"".join(cols)}</div>

<h2>4. 강해지는 식 — 스킬 한 번의 피해</h2>
<p class="lead">모두 곱하기, 조건이 안 맞으면 ×1. 무작위 없음({chip("CBT-03", defs)}, {chip("DG-05", defs)}).</p>
<div class="power">{power}</div>

<h2>5. 조합 — 시너지가 생기는 길</h2>
<ol class="chain">
<li><b>같은 속성 지식 {cv["knw.principle_n"]}개</b><span>조사 조각을 모으거나 같은 몹 연구로 깨닫는다</span>{chip("KNW-01", defs)}</li>
<li><b>원리가 열린다</b><span>혼자서는 효과 없음</span>{chip("KNW-05", defs)}</li>
<li><b>그 속성 스킬 둘을 함께 장착</b><span>장착 칸 {cv["skl.slots"]}</span>{chip("SKL-09", defs)}</li>
<li><b>몹 무리 하나를 정리 → 통찰</b><span>조합당 한 번</span>{chip("SKL-10", defs)}</li>
<li><b>이후 함께 장착하면 늘 시너지</b><span>한쪽을 빼면 꺼짐</span>{chip("SKL-11", defs)}</li>
</ol>
<div class="two">
<div><h4>지식 먼저</h4><p>지식을 얻고 스킬을 연습한다. 처음부터 지식 보정 ×{kb:g}.</p></div>
<div><h4>스킬 먼저 — 장인의 길</h4><p>지식 없이 반복한다. 숙련 {cv["skl.hint_levels"]} 단계에서 구간 힌트({chip("SKL-05", defs)}).
나중에 지식을 얻는 순간 보정이 ×{deep:g} 로 커진다(체득 {chip("SKL-06", defs)}).</p></div>
</div>

<h2>6. 속성 하나가 모듈을 꿰는 방식</h2>
<p class="lead">같은 속성이 건물(어디서 지식을 얻나) · 균열(어디서 그 속성을 쓰나) · 시너지(무엇을 얻나)를 잇는다.
속성끼리는 상성표 대신 상식으로 상태를 바꾼다({chip("CBT-08", defs)}). 몹 성질·장비 옵션도 속성과 짝을 이룬다({chip("KNW-07", defs)}, {chip("GER-06", defs)}). 이웃 속성은 스킬 트리에서 함께 펼쳐진다({chip("SKL-07", defs)}).</p>
<div class="tbl"><table class="stack"><thead><tr><th>속성</th><th>건물 용도 {chip("KNW-02", defs)}</th><th>균열 유형 {chip("RFT-06", defs)}</th>
<th>시너지 {chip("SKL-12", defs)}</th><th>종류</th></tr></thead><tbody>{tags}</tbody></table></div>

"""


def neighbors(c, mods, links):
    def side(items, key):
        by = defaultdict(list)
        for l in items:
            by[l[key]].append(l)
        return "".join(
            f'<div class="nb">{mod_chip(k, mods)}<ul>' +
            "".join(f'<li>{html.escape(l["v"])} <span class="when">{html.escape(l["when"])}</span></li>' for l in ls) +
            "</ul></div>" for k, ls in by.items()) or '<div class="nb none">없음</div>'
    return (f'<div class="nbmap"><div class="col"><h5>받는 값</h5>{side([l for l in links if l["b"] == c], "a")}</div>'
            f'<div class="mid"><span>→</span><b>{c}</b><span>→</span></div>'
            f'<div class="col"><h5>주는 값</h5>{side([l for l in links if l["a"] == c], "b")}</div></div>')


def cross(c, mods, defs):
    mine = [r for r in defs if r.startswith(c + "-")]
    uses, used = defaultdict(set), defaultdict(set)
    for r in mine:
        for t in defs[r]["refs"]:
            if not t.startswith(c + "-"):
                uses[t.split("-")[0]].add(t)
    for r, d in defs.items():
        if r.startswith(c + "-"):
            continue
        for t in d["refs"]:
            if t.startswith(c + "-"):
                used[r.split("-")[0]].add(r)

    def grp(g):
        return "".join(f'<div class="xr"><span class="xm">{lab(k, mods)}</span>' +
                       " ".join(f'<a class="rid" href="#r-{r}" title="{html.escape(defs[r]["title"])}">{r}</a>' for r in sorted(v)) +
                       "</div>" for k, v in sorted(g.items())) or '<div class="none">없음</div>'
    return (f'<div class="cross"><div><h5>이 모듈이 기대는 규칙</h5>{grp(uses)}</div>'
            f'<div><h5>이 모듈 규칙을 쓰는 곳</h5>{grp(used)}</div></div>')


def lab(k, mods):
    if k in mods:
        return f'<a href="#{page_id(mods[k]["file"])}"><b>{k}</b> {html.escape(mods[k]["name"])}</a>'
    return {"DG": "<b>DG</b> 공통 원칙", "DGE": "<b>DGE</b> 엔진"}.get(k, k)


def rule_index(rids, defs):
    return '<ul class="ridx">' + "".join(
        f'<li><a class="rid" href="#r-{r}">{r}</a> {html.escape(defs[r]["title"])} '
        f'<span class="st {kind(defs[r]["status"])}">{html.escape(defs[r]["status"])}</span></li>' for r in rids) + "</ul>"


def render(p, defs):
    h = badge_html("".join(S.blocks(p.read_text(encoding="utf-8").splitlines(), {r: 1 for r in defs})))
    # 선례 조사(research.md)의 R 번호: 갈래 제목에 id, 규칙의 「근거:」 줄에서 링크
    h = re.sub(r'<h2>R(\d+) ', r'<h2 id="rs-R\1">R\1 ', h)
    return re.sub(r"근거: [^<]*", lambda m: re.sub(
        r"\bR(\d+)\b", r'<a class="rid" href="#rs-R\1">R\1</a>', m.group(0)), h)


def build(mods, links, defs, cv):
    secs, nav_d, nav_m = [], [], []
    rule_page = {}
    for f, label in DOCS:
        p = D / f
        secs.append(f'<section id="{page_id(p)}" class="page">{render(p, defs)}</section>')
        nav_d.append(f'<a href="#{page_id(p)}">{label}</a>')
    for c, m in mods.items():
        rids = [r for r in defs if r.startswith(c + "-")]
        body = render(m["file"], defs)
        top = (f'<div class="deep"><h5>규칙 한눈에</h5>{status_bar(rids, defs)}{rule_index(rids, defs)}</div>'
               f'<h2>옆에 같이 쓰이는 것</h2>{neighbors(c, mods, links)}{cross(c, mods, defs)}<h2>규칙 전문</h2>')
        body = body.replace("</blockquote>", "</blockquote>" + top, 1)
        secs.append(f'<section id="{page_id(m["file"])}" class="page">{body}</section>')
        nav_m.append(f'<a href="#{page_id(m["file"])}"><b>{c}</b> {html.escape(m["name"])}</a>')
    for r, d in defs.items():
        rule_page[r] = page_id(d["file"])
    order = [c for c in ORDER if c in mods] + [c for c in mods if c not in ORDER]
    nodes = [{"id": "MAP", "name": "지도 자료", "layer": "지도", "href": ""}] + [
        {"id": c, "name": mods[c]["name"], "layer": mods[c]["layer"], "href": page_id(mods[c]["file"])} for c in order]
    data = json.dumps({"rules": rule_page, "nodes": nodes, "layers": ["지도"] + LAYERS,
                       "links": [{k: l[k] for k in ("a", "b", "v", "when")} for l in links]}, ensure_ascii=False)
    ov = f'<section id="overview" class="page">{overview(mods, links, defs, cv)}</section>'
    return PAGE.format(css=S.CSS + CSS, js=JS.replace("__DATA__", data.replace("</", "<\\/")),
                       nav_d="".join(nav_d), nav_m="".join(nav_m), body=ov + "\n".join(secs))


CSS = """
.legend{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;font-size:13px;color:var(--muted);margin:0 0 6px}
.st{display:inline-block;font:600 11.5px/1.6 var(--body);padding:0 8px;border-radius:999px;vertical-align:2px;margin-left:4px;letter-spacing:0}
.st.dec{background:var(--accent);color:var(--surface)}.st.mix{background:var(--accent-soft);color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.st.open{background:transparent;color:#b0453a;box-shadow:inset 0 0 0 1px #b0453a}.bar i.open{background:#b0453a}
.st.std{background:var(--gold-soft);color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}.st.prop{background:var(--sunk);color:var(--muted);box-shadow:inset 0 0 0 1px var(--line)}
.bar{display:flex;height:6px;border-radius:3px;overflow:hidden;background:var(--sunk);margin-top:6px}
.bar i{display:block}.bar i.dec{background:var(--accent)}.bar i.mix{background:#8fbf9c}.bar i.std{background:var(--gold)}.bar i.prop{background:var(--faint)}
.layers{grid-template-columns:repeat(4,minmax(0,1fr))}
.shell>*,main,.page{min-width:0}
ol.loop{list-style:none;padding:0;margin:0 0 8px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;counter-reset:s}
ol.loop li{counter-increment:s;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:3px}
ol.loop li b::before{content:counter(s) "  ";color:var(--gold);font-family:var(--mono)}
ol.loop li span{font-size:13px;color:var(--muted);line-height:1.5}.rs{margin-top:auto}
.rs a,.chain a.rid,.ridx a.rid{margin-right:6px}
.note{font-size:13.5px;color:var(--muted)}
.graphbox{overflow-x:auto;background:var(--surface);border:1px solid var(--line);border-radius:14px}
#graph{display:block;width:100%;min-width:680px;height:auto}
#graph .e{fill:none;stroke:var(--faint);stroke-opacity:.45;stroke-width:1.5}#graph .e.on,#graph .e.in{stroke-opacity:1}#graph .e.on{stroke:var(--accent);stroke-width:2.4}#graph .e.in{stroke:var(--gold);stroke-width:2.4}
#graph .n rect{fill:var(--paper);stroke:var(--line)}#graph .n text{fill:var(--ink);font:600 13px var(--body)}#graph .n .c{fill:var(--accent);font:700 12px var(--mono)}
#graph .n{cursor:pointer}#graph .n.on rect{fill:var(--accent-soft);stroke:var(--accent);stroke-width:2}#graph .n.dim{opacity:.35}#graph .e.dim{opacity:.25}
#graph .lt{fill:var(--muted);font:600 12px var(--body)}
.gsel{margin:10px 0 0;padding:12px 14px;background:var(--surface);border:1px solid var(--line);border-radius:12px;font-size:13.5px;color:var(--muted);min-height:48px}
.gsel h4{margin:0 0 6px;color:var(--ink)}.gsel .cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.gsel ul{margin:0;padding-left:18px;color:var(--ink)}.gsel .in{color:var(--gold)}.gsel .out{color:var(--accent)}
.power{display:flex;flex-wrap:wrap;align-items:stretch;gap:6px}
.pf{display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:8px 10px;text-decoration:none;color:var(--ink);min-width:110px;flex:1}
.pf span{font-size:12.5px;color:var(--muted);line-height:1.45}.pf code{margin-top:4px;align-self:flex-start;font-size:11px}.pf:hover{border-color:var(--accent)}
.x{align-self:center;color:var(--gold);font:700 18px var(--mono)}
ol.chain{list-style:none;padding:0;margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px}
ol.chain li{flex:1;min-width:150px;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:8px 10px;position:relative;display:flex;flex-direction:column;gap:2px}
ol.chain li span{font-size:12.5px;color:var(--muted)}ol.chain li:not(:last-child)::after{content:"→";position:absolute;right:-8px;top:40%;color:var(--gold);font-weight:700}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.two>div{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
.two h4{margin:0 0 4px;color:var(--ink)}.two p{margin:0;font-size:14px}
.deep{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin:0 0 6px}
h5{margin:0 0 6px;font-size:12.5px;color:var(--muted)}
.ridx{list-style:none;padding:0;margin:8px 0 0;font-size:14px}.ridx li{padding:2px 0}
.nbmap h5{text-align:center}.mc{text-decoration:none;color:var(--ink);font-size:14px}.mc b{color:var(--accent);font-family:var(--mono)}.mc.ext{color:var(--muted)}
.cross{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0 0 10px}.cross>div{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px 14px}
.xr{font-size:13.5px;padding:3px 0}.xm{display:inline-block;min-width:120px}.xm a{text-decoration:none;color:var(--ink)}.xm b{color:var(--accent);font-family:var(--mono)}
.none{color:var(--faint);font-size:13px}
@media (max-width:900px){ol.loop{grid-template-columns:repeat(2,minmax(0,1fr))}.layers{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:600px){ol.loop,.two,.cross,.gsel .cols{grid-template-columns:1fr}ol.chain li::after{display:none}
.stack thead{display:none}.stack tr{display:grid;padding-block:8px}.stack td{display:flow-root;border:0;padding:3px 0 3px 7em}.stack td::before{content:attr(data-l);float:left;width:6.5em;margin-left:-7em;color:var(--muted)}}
"""

JS = r"""{
const D=__DATA__,R=D.rules,root=document.documentElement;
for(const t of document.querySelectorAll('table.stack'))for(const tr of t.tBodies[0].rows)[...tr.cells].forEach((c,i)=>c.dataset.l=t.tHead.rows[0].cells[i].textContent.replace(/[A-Z]+-\d+/,'').trim());
document.getElementById('theme').onclick=()=>{const d=root.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');root.dataset.theme=d==='dark'?'light':'dark'};
const svg=document.getElementById('graph'),sel=document.getElementById('gsel'),NS='http://www.w3.org/2000/svg';
const W=1000,cols=D.layers.length,colX=i=>75+i*(W-150)/(cols-1),pos={};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mx=Math.max(...D.layers.map(L=>D.nodes.filter(n=>n.layer===L).length)),H=70+mx*64;
D.layers.forEach((L,i)=>{const ns=D.nodes.filter(n=>n.layer===L),top=70+(mx-ns.length)*32;ns.forEach((n,j)=>{pos[n.id]={x:colX(i),y:top+j*64}})});
svg.setAttribute('viewBox',`0 0 ${W} ${H+10}`);
let g='';D.layers.forEach((L,i)=>g+=`<text class="lt" x="${colX(i)}" y="28" text-anchor="middle">${esc(L)}</text>`);
const pair={};D.links.forEach(l=>{const k=l.a+'>'+l.b;(pair[k]=pair[k]||[]).push(l)});
Object.keys(pair).forEach(k=>{const[a,b]=k.split('>'),p=pos[a],q=pos[b];if(!p||!q)return;
 let d;if(Math.abs(p.x-q.x)<1){const s=p.x+70;d=`M${p.x+60} ${p.y}C${s+40} ${p.y} ${s+40} ${q.y} ${q.x+60} ${q.y}`}
 else{const dx=(q.x-p.x)/2,sx=p.x+(q.x>p.x?60:-60),ex=q.x+(q.x>p.x?-60:60);d=`M${sx} ${p.y}C${sx+dx} ${p.y} ${ex-dx} ${q.y} ${ex} ${q.y}`}
 g+=`<path class="e" data-a="${a}" data-b="${b}" d="${d}" marker-end="url(#ar)"><title>${esc(pair[k].map(l=>l.v).join(' · '))}</title></path>`});
D.nodes.forEach(n=>{const p=pos[n.id];g+=`<g class="n" data-id="${n.id}" tabindex="0"><rect x="${p.x-60}" y="${p.y-20}" width="120" height="40" rx="10"/>`+
 (n.id==='MAP'?`<text x="${p.x}" y="${p.y+5}" text-anchor="middle">${esc(n.name)}</text>`:`<text class="c" x="${p.x-50}" y="${p.y+5}">${n.id}</text><text x="${p.x-14}" y="${p.y+5}">${esc(n.name)}</text>`)+`</g>`});
const mk=(id,c)=>`<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:var(${c})"/></marker>`;
svg.innerHTML=`<defs>${mk('ar','--faint')}${mk('aro','--accent')}${mk('ari','--gold')}</defs>`+g;
let cur=null;
function pick(id){const n=D.nodes.find(x=>x.id===id);if(cur===id&&n.href){location.hash=n.href;return}cur=id;
 svg.querySelectorAll('.n').forEach(e=>{const on=e.dataset.id===id,nb=D.links.some(l=>(l.a===id&&l.b===e.dataset.id)||(l.b===id&&l.a===e.dataset.id));e.classList.toggle('on',on);e.classList.toggle('dim',!on&&!nb)});
 svg.querySelectorAll('.e').forEach(e=>{const o=e.dataset.a===id,i=e.dataset.b===id;e.classList.toggle('on',o);e.classList.toggle('in',i);e.classList.toggle('dim',!o&&!i);e.setAttribute('marker-end',`url(#${o?'aro':i?'ari':'ar'})`)});
 const li=(ls,k)=>ls.length?'<ul>'+ls.map(l=>`<li>${esc(l.v)} — <b>${esc(l[k])}</b></li>`).join('')+'</ul>':'<p>없음</p>';
 sel.innerHTML=`<h4>${esc(n.id==='MAP'?'':n.id+' ')}${esc(n.name)}${n.href?` <a href="#${n.href}">깊게 보기 →</a>`:''}</h4><div class="cols"><div><b class="in">받는 값</b>${li(D.links.filter(l=>l.b===id),'a')}</div><div><b class="out">주는 값</b>${li(D.links.filter(l=>l.a===id),'b')}</div></div>`}
svg.addEventListener('click',e=>{const n=e.target.closest('.n');if(n)pick(n.dataset.id)});
svg.addEventListener('keydown',e=>{const n=e.target.closest('.n');if(n&&e.key==='Enter')pick(n.dataset.id)});
function show(){const h=location.hash.slice(1)||'overview';let page=h,anchor=null;
 if(h.startsWith('r-')){page=R[h.slice(2)];anchor=h}
 if(h.startsWith('rs-')){page='d-research';anchor=h}
 let el=document.getElementById(page);if(!el||!el.classList.contains('page')){page='overview';el=document.getElementById(page)}
 document.querySelectorAll('.page').forEach(s=>s.classList.toggle('on',s===el));
 document.querySelectorAll('nav.side a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+page));
 const t=anchor&&el.querySelector('#'+CSS.escape(anchor));if(t)t.scrollIntoView();else scrollTo(0,0)}
addEventListener('hashchange',show);show();
}"""

PAGE = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>핵앤슬래시 설계 구조</title>
<meta name="claude:search" content="게임 설계 문서를 구조로 보는 페이지. 전체 그림에서 한 판의 고리, 모듈 연계도, 강해지는 식, 시너지 조합, 속성 연결표를 보고, 모듈을 누르면 그 모듈의 규칙과 이웃 모듈을 깊게 본다. 설계 지도, 모듈 관계도.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=Noto+Sans+KR:wght@400;500;700&display=swap" rel="stylesheet">
<!-- 생성 파일: scripts/docs/build_dungeon_docs.py 가 docs/games/dungeon/*.md 에서 만든다. 직접 고치지 않는다. -->
<style>{css}</style>
</head>
<body>
<div class="shell">
<nav class="side">
<div class="brand">핵앤슬래시 설계 구조</div>
<button id="theme" type="button">밝게/어둡게</button>
<h4>전체 그림</h4><a href="#overview">한눈에 보기</a>{nav_d}
<h4>깊은 그림 — 모듈</h4>{nav_m}
</nav>
<main>
{body}
</main>
</div>
<script>{js}</script>
</body>
</html>
"""


def main():
    check = "--check" in sys.argv
    S.RID = RID  # 마크다운 그리기에서 DG-01 도 번호로 잇는다
    links_map = {f"modules/{p.stem}.md": "#" + page_id(p) for p in MOD.glob("*.md")}
    links_map.update({f: "#" + page_id(D / f) for f, _ in DOCS})
    links_map["dungeon/README.md"] = "#d-readme"
    S.md_link = lambda h: links_map.get(h, h)
    mods = read_modules()
    defs = rules()
    cv = coef()
    links = read_links(mods)
    for _, _, rs in LOOP:
        for r in rs:
            if r not in defs:
                err(f"LOOP 의 없는 규칙 {r}")
    for *_, r in POWER:
        if r not in defs:
            err(f"POWER 의 없는 규칙 {r}")
    if ERR:
        print("\n".join("✗ " + e for e in ERR))
        sys.exit(1)
    out = build(mods, links, defs, cv)
    sp = D / "sian.html"
    stale = not sp.exists() or sp.read_text(encoding="utf-8") != out
    if check and stale:
        print("생성물이 낡았다: python3 scripts/docs/build_dungeon_docs.py")
        sys.exit(1)
    if stale and not check:
        sp.write_text(out, encoding="utf-8")
    print(f"모듈 {len(mods)} · 규칙 {len(defs)} · 연계 {len(links)} · 계수 {len(cv)} — " + ("일치" if not stale else "다시 만듦"))


if __name__ == "__main__":
    main()
