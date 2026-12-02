"""약국·병의원 영업시간표를 업장에 붙이고, 업장 자료에 없으면 새 업장으로 더한다. 왜: 업장 상세가 요일별 표와 "지금 영업 중"을 보여 준다.
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import json
from common import *


def run(ctx):
    """영업시간표"""
    SRC, addr2b, addr_base, building_of, cnt, group_of, out, same_biz = ctx.SRC, ctx.addr2b, ctx.addr_base, ctx.building_of, ctx.cnt, ctx.group_of, ctx.out, ctx.same_biz
    # ---- 약국·병의원 영업시간표(국립중앙의료원, scripts/fetch_hours.py): 이미 있는 업장에 붙이고, 업장 자료에 없으면 새 업장으로 더한다 ----
    # 업장 상세(왼쪽 공통 패널)가 요일별 표와 "지금 영업 중"을 보여 준다. 갱신일은 응답에 없다.
    SRC["m"] = {"n": "국립중앙의료원 전국 약국·병·의원 정보", "short": "의료원", "d": None, "portal": True, "note": "영업시간표, 갱신일 없음"}
    HOURS = json.load(open(ROOT / "data/raw/hours.json"))["rows"] if (ROOT / "data/raw/hours.json").exists() else []
    for r in HOURS:
        # 같은 주소에 건물이 여럿이면 좌표가 가까운 건물이 업장이 있는 건물과 다를 수 있어, 같은 주소의 건물 중에서 같은 이름의 업장을 먼저 찾는다
        same_addr = [j for j in addr2b.get(addr_base(r["addr"]), [])]
        i, z = next(((j, z) for j in same_addr for z in out[j]["biz"] if same_biz(r["nm"], z["n"])), (None, None))
        if i is None:
            i = building_of(r["lng"], r["lat"], r["addr"])
            if i is None: cnt["영업시간 건물 없음"] += 1; continue
            z = next((z for z in out[i]["biz"] if same_biz(r["nm"], z["n"])), None)
        if z is None:
            g = group_of(r["nm"], r.get("div") or "")
            z = {"n": r["nm"], "g": "의료" if g == "기타" else g, "c": r.get("div") or ("약국" if r["k"] == "pharm" else ""), "f": None, "s": "m", "a": addr_base(r["addr"])}
            out[i]["biz"].append(z); cnt["영업시간 새 업장"] += 1
        else: cnt["영업시간 기존 업장"] += 1
        z["hr"] = r["hr"]
        if r.get("tel"): z["tel"] = r["tel"]; z.pop("ts", None)     # ts = 전화번호 출처 키(없으면 화면이 영업시간 자료 m 으로 본다)
    print("업장", dict(cnt), "건물", sum(1 for b in out if b["biz"]), "층 있음", sum(1 for b in out for z in b["biz"] if z["f"] is not None), "/", sum(len(b["biz"]) for b in out))
