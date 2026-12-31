"""공개 지도 자료에 집주인 실명이 남았는지 찾는다(건물 이름·공사 핀·검색 목록). 사용: .venv/bin/python scripts/qa/person_names.py
왜: 대장·인허가의 건물 이름에 실명이 섞여 오고, common.hide_person 은 글자 모양으로만 가려서 새 자료에는 못 본 모양이 있을 수 있다.
실명 모양이 하나라도 있으면 실패한다. 이름은 화면·로그에 다시 퍼지지 않게 성만 남겨 적는다."""
import json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from common import ROOT, SURNAME, hide_person
T = ROOT / "web/data/tiles"
names = {b["name"] for f in T.glob("t_*.json") for b in json.load(open(f)).get("buildings", []) if b.get("name")}
names |= {p["nm"] for p in json.load(open(T / "index.json"))["pins"] if p["k"] == "site"}
for i in json.load(open(T / "search.json"))["items"]:
    names |= {i.get("sub", "").split(" · ")[-1]} | ({i["name"]} if i["t"] != "biz" else set())
bad = sorted(n for n in names if hide_person(n) != n.strip() or re.search(rf"(?<![가-힣])[{SURNAME}][가-힣]{{2}}\s*(씨|님|氏)", n))
for n in bad: print("실명으로 보임:", n[0] + "○○…", f"({len(n)}자)")
print("건물·공사·검색 이름", len(names), "개, 실명으로 보이는 것", len(bad))
sys.exit(bool(bad))
