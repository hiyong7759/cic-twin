"""국토부 실거래(매매·전세·월세)를 필지의 건물에 붙인다. 왜: 건물을 누르면 최근 거래가를 보게 한다. 동이 적힌 매매는 그 동에만, 나머지는 단지 전체에 붙인다(docs/real-trade.md).
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import collections
import json
import re
from common import *


def run(ctx):
    """실거래"""
    by_pnu_b, out = ctx.by_pnu_b, ctx.out
    # ---- 실거래(국토부, fetch_trade.py): 필지(pnu)의 모든 건물에 붙인다 (docs/real-trade.md) ----
    # 아파트는 거래에 동이 일부만 적혀 있어 단지(필지) 단위로 붙는다. 전월세는 월세 금액이 0이면 전세, 있으면 월세. 목록은 거래일 최신순.
    TRADE = json.load(open(ROOT / "data/raw/trade.json"))
    TR_LABEL = {"apt_m": "아파트", "offi_m": "오피스텔", "offi_j": "오피스텔", "apt_j": "아파트", "nrg_m": "상업업무용"}
    _up = ROOT / "data/cache/aptunits.json"
    APTU = json.load(open(_up)) if _up.exists() else {}   # {pnu: [[단지명, 동, 층, 호, 전용면적]…]}. 없으면(캐시를 아직 못 받음) 전월세를 면적으로 동에 나누지 못하고 단지 전체로 둔다
    tr_by = collections.defaultdict(lambda: {"m": [], "j": [], "w": []})
    for r in TRADE["rows"]:
        dt = f"{r['ym']}-{r['day']:02d}"; a = round(r["area"]) if r["area"] else None
        t = tr_by[r["pnu"]]
        if r["k"].endswith("_m"): t["m"].append([dt, a, r["floor"], r["amt"], r["dong"], TR_LABEL[r["k"]] if r["k"] != "nrg_m" else (r["use"] or "상업업무용")])
        elif r["rent"] > 0: t["w"].append([dt, a, r["floor"], r["dep"], r["rent"], r["dong"], TR_LABEL[r["k"]]])
        else: t["j"].append([dt, a, r["floor"], r["dep"], r["dong"], TR_LABEL[r["k"]]])
    RT_N = {"m": 0, "j": 0, "w": 0, "b": 0, "split": 0}
    dnorm = lambda v: re.sub(r"\s|동$", "", v or "")
    for pnu, bl in by_pnu_b.items():
        t = tr_by.get(pnu)
        if not t: continue
        srt = lambda v: sorted(v, key=lambda x: x[0], reverse=True)
        for k in "mjw": RT_N[k] += len(t[k])
        nm = next((r["name"] for r in TRADE["rows"] if r["pnu"] == pnu and r["name"]), None)
        # 매매에는 동이 적힌 거래가 많아(88%) 그 동의 건물에만 붙이고, 동이 없는 매매와 전세·월세(자료에 동·호가 없음)는 단지 전체로 둔다.
        # 단지 건물 이름·동 칸에서 동을 못 찾으면 매매도 단지 전체.
        tok = {i: {dnorm(out[i].get("dong")), dnorm((out[i]["name"] or "").split()[-1] if out[i]["name"] else "")} - {""} for i in bl}
        named = {dnorm(r[4]) for r in t["m"] if r[4]} & set().union(*tok.values()) if tok else set()
        for i in bl:
            mine = [r for r in t["m"] if not r[4] or dnorm(r[4]) in tok[i]] if named else t["m"]
            # 공동주택 동·층·호·전용면적 자료(aptunits)로 이 동에 있는 전용면적을 알면, 동 구분이 없는 전월세(와 동 미상 매매)는
            # 그 면적의 거래만 남긴다. 같은 면적의 다른 동 거래는 구분할 수 없어 섞여 있다(화면에 밝힘).
            ars = sorted({round(u[4]) for u in APTU.get(pnu, []) if u[4] and dnorm(u[1]) in tok[i]})
            near = lambda a: a is not None and any(abs(a - x) <= 1 for x in ars)
            j_, w_ = ([r for r in t[k] if near(r[1])] for k in ("j", "w")) if ars else (t["j"], t["w"])
            mine = [r for r in mine if r[4] or near(r[1])] if ars else mine
            rt = {k: srt(v) for k, v in (("m", mine), ("j", j_), ("w", w_)) if v}
            if not rt: continue
            rt.update({"nm": nm, "cn": {k: len(t[k]) for k in "mjw" if t[k]}})
            if ars: rt["ar"] = ars
            if named: rt["sp"] = 1; RT_N["split"] += 1
            out[i]["rt"] = rt; RT_N["b"] += 1
    print("실거래 붙은 건물", RT_N["b"], "동 구분 적용", RT_N["split"], "거래 매매", RT_N["m"], "전세", RT_N["j"], "월세", RT_N["w"])
    ctx.RT_N = RT_N; ctx.TRADE = TRADE
