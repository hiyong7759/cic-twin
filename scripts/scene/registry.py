"""건축물대장(건축HUB)의 층별 용도·호수를 업장이 있는 건물에 붙인다. 왜: 건물 정보창의 층별 안내가 "그 층이 무엇에 쓰이나"를 공식 자료로 보여 주고, 호수로 업장의 층을 찾게 한다.
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import collections
import json
import re
from common import *


def run(ctx):
    """건축물대장"""
    SRC, cnt, ln_cnt, out = ctx.SRC, ctx.cnt, ctx.ln_cnt, ctx.out
    # ---- 건축물대장(건축HUB): 층별 용도·호수. 업장이 있는 건물의 지번으로 받은 표제부에서 건물을 고르고(한 필지에 주건축물이 여럿이면 도로명주소로)
    #      그 건물의 층별개요(표제부 관리번호로)·전유부(호마다 관리번호가 달라 동 이름으로)를 붙인다 ----
    HUB = json.load(open(ROOT / "data/raw/hub.json"))
    SRC["h"] = {"n": "국토교통부 건축HUB 건축물대장 (층별개요·전유부)", "short": "대장", "d": None, "portal": True}   # 응답 날짜는 자료 생성일이라 확인일로 쓰지 않는다
    def hub_floor(gb, no):
        try: n = int(no)
        except (TypeError, ValueError): return None
        return n if gb == "지상" else -n if gb == "지하" else None          # 옥탑 등은 층 행에 두지 않음
    def road_key(a):                                                       # '대하4길 10' 처럼 도로명+건물번호 (대장 주소는 읍면이 괄호 안에 있어 전체 비교가 안 맞음)
        m = re.search(r"(\S+(?:로|길))\s+(\d+(?:-\d+)?)", a or "")
        return m.groups() if m else None
    by_ln = collections.defaultdict(collections.Counter)
    for (i, ln), c in ln_cnt.items(): by_ln[ln][i] += c
    hdates = []
    for ln, bc in by_ln.items():
        H = HUB.get(ln)
        if not H or not H["title"]: cnt["대장 없음"] += 1; continue
        mains = [t for t in H["title"] if t["mainAtchGbCd"] == "0"] or H["title"]
        pairs = []                                                          # (건물, 표제부)
        if len(mains) == 1: pairs = [(bc.most_common(1)[0][0], mains[0])]
        else:
            for i in bc:
                t = next((t for t in mains if road_key(out[i]["addr"]) and road_key(t["newPlatPlc"]) == road_key(out[i]["addr"])), None)
                if t: pairs.append((i, t))
                else: cnt["대장 동 불명"] += 1
        for i, t in pairs:
            pk = t["mgmBldrgstPk"]
            flr = sorted([[hub_floor(r["flrGbCdNm"], r["flrNo"]), r["mainPurpsCdNm"], r["etcPurps"] if r["etcPurps"] != r["mainPurpsCdNm"] else None, round(r["area"] or 0, 1)]
                          for r in H["flr"] if r["mgmBldrgstPk"] == pk and hub_floor(r["flrGbCdNm"], r["flrNo"]) is not None], key=lambda r: (-r[0], r[1] or ""))
            ho = sorted([[hub_floor(r["flrGbCdNm"], r["flrNo"]), re.sub(r"^제|호$", "", (r["hoNm"] or "").strip()), r["mainPurpsCdNm"], round(r["area"] or 0, 1)]
                         for r in H["expos"] if (len(mains) == 1 or (r["dongNm"] or "").strip() == (t["dongNm"] or "").strip()) and r["exposPubuseGbCdNm"] == "전유" and hub_floor(r["flrGbCdNm"], r["flrNo"]) is not None], key=lambda r: (-r[0], r[1]))
            if not flr and not ho: continue
            hdates += [r["crtnDay"] for r in H["flr"] if r["mgmBldrgstPk"] == pk and r["crtnDay"]] + [r["crtnDay"] for r in H["expos"] if r["crtnDay"]]
            out[i]["hub"] = {"flr": flr, "ho": ho}; cnt["대장 건물"] += 1; cnt["대장 호"] += len(ho)
            for z in out[i]["biz"]:                                         # 음성군 인허가 주소의 호수 → 대장 전유부에서 그 호의 층을 찾는다(한 곳으로 정해질 때만)
                fl = {r[0] for r in ho for h in z.get("ho", []) if r[1] == h}
                if len(fl) != 1: continue
                f = fl.pop()
                if z["f"] is None: z["f"] = f; z["fs"] = "h"; cnt["호수→층(대장)"] += 1
                elif z["f"] != f: cnt["상가정보 층≠대장 호 층"] += 1
    if hdates: SRC["h"]["note"] = "자료 생성일 " + (lambda a, b: f"{a[:4]}-{a[4:6]}-{a[6:]}" + ("" if a == b else f" ~ {b[:4]}-{b[4:6]}-{b[6:]}"))(min(hdates), max(hdates))
