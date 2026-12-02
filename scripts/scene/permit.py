"""건축인허가(허가·착공·사용승인일)를 건물에 붙인다. 왜: 정보창 '건물 이력'과 공사 필지 판정의 근거. 필지에 건물이 여럿이면 이름·연면적이 맞는 허가만 붙인다(잘못 붙이느니 안 붙임).
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import collections
import json
from common import *


def run(ctx):
    """건축인허가"""
    PNU_OF, SRC, cnt, out = ctx.PNU_OF, ctx.SRC, ctx.cnt, ctx.out
    # ---- 건축인허가(건축HUB, fetch_permit.py): 허가일·착공일·사용승인일 → 건물 정보창 '건물 이력' 칸 ----
    # 필지에 건물이 하나면 그 필지의 허가를 모두, 여럿이면(아파트 동 등) 건물 이름이 허가 건물명에 들어 있거나 연면적이 ±35% 이내인 허가만 붙인다(잘못 붙이느니 안 붙임).
    PERMIT = json.load(open(ROOT / "data/raw/permit.json"))
    dfmt = lambda v: f"{v[:4]}-{v[4:6]}-{v[6:8]}" if v and len(v) == 8 and v.isdigit() else None
    by_pnu_b = collections.defaultdict(list)
    for i, b in enumerate(out):
        if PNU_OF.get(b["id"]): by_pnu_b[PNU_OF[b["id"]]].append(i)
    pdates = []
    for pnu, bl in by_pnu_b.items():
        prs = PERMIT.get(pnu)
        if not prs: continue
        for i in bl:
            b = out[i]; tot = float((b.get("reg") or {}).get("total") or 0)
            if len(bl) == 1: sel = prs
            else:
                nm = (b["name"] or "").replace(" ", "")
                sel = [r for r in prs if (nm and len(nm) >= 3 and nm in (r["bldNm"] or "").replace(" ", "")) or (tot > 0 and r["totArea"] and 0.65 < float(r["totArea"]) / tot < 1.35)]
            rows = sorted(({"pms": dfmt(r["archPmsDay"]), "st": dfmt(r["realStcnsDay"]) or None, "stp": dfmt(r["stcnsSchedDay"]), "use": dfmt(r["useAprDay"]), "k": r["archGbCdNm"], "p": r["mainPurpsCdNm"],
                            "a": round(float(r["totArea"]), 1) if r["totArea"] else None} for r in sel if r["archPmsDay"] and (r["archGbCdNm"] or r["mainPurpsCdNm"])), key=lambda r: r["pms"] or "", reverse=True)[:4]
            if not rows: cnt["허가 못 붙임(여러 건물)"] += 1 if len(bl) > 1 else 0; continue
            b["pms"] = rows; cnt["허가 붙은 건물"] += 1
            pdates += [r["crtnDay"] for r in sel if r["crtnDay"]]
    SRC["p"] = {"n": "국토교통부 건축HUB 건축인허가정보", "short": "인허가", "d": None, "portal": True, "note": "자료 생성일 " + (dfmt(max(pdates)) if pdates else "-")}
    ctx.PERMIT = PERMIT; ctx.by_pnu_b = by_pnu_b; ctx.dfmt = dfmt; ctx.pdates = pdates
