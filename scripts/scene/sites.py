"""공사 필지(착공했으나 사용승인 전, 허가만 난 곳)를 건물이 아닌 필지 바닥 도형으로 만든다. 왜: 아직 건물이 없는 공사장을 지도에서 알아보게 한다. 오래된 허가는 만료 규칙(expiry.py)으로 뺀다(docs/data-plan.md W2·9장).
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import expiry
import geo
import json
from shapely.geometry import Polygon, shape
from common import *


def run(ctx):
    """공사 필지"""
    FXN, PERMIT, RT_N, TRADE, ZN, bpolys, btree, dfmt, elev, pdates = ctx.FXN, ctx.PERMIT, ctx.RT_N, ctx.TRADE, ctx.ZN, ctx.bpolys, ctx.btree, ctx.dfmt, ctx.elev, ctx.pdates
    # ---- 공사 필지 (docs/data-plan.md W2): 건물이 아니라 필지 바닥에 표시 ----
    # 공사 중 = 착공일 있음 + 사용승인일 없음, 허가만 = 착공일 없음. 허가 2024년 이후로 한정. 종류·용도가 모두 빈 허가는 뺀다.
    # 필지 도형은 지적도에서 PNU 로 찾는다. 도형이 없는 허가는 '미연결'로 세기만 한다(읍면 전체 기준 — 시내 밖 허가도 섞임).
    SITE_FROM = "2024"
    pgeom = {f["properties"]["pnu"]: shape(f["geometry"]) for f in json.load(open(ROOT / "data/raw/parcels.geojson"))["features"] if len(f["properties"].get("pnu") or "") == 19}
    sites, lost, built, expired = [], 0, 0, 0
    for pnu, rows in PERMIT.items():
        rs = [r for r in rows if (r["archPmsDay"] or "") >= SITE_FROM and not r["useAprDay"] and (r["archGbCdNm"] or r["mainPurpsCdNm"])]
        if not rs: continue
        if expiry.stale_site(rs): expired += 1; continue            # 만료 규칙 (docs/data-plan.md 9장): 허가만 2년·공사 중 4년이 지나면 화면에서 뺀다
        g = pgeom.get(pnu)
        if g is None: lost += 1; continue
        ring = [geo.to_xy(lo, la) for lo, la in (g.geoms[0] if hasattr(g, "geoms") else g).exterior.coords][:-1]
        cx, cn = sum(p_[0] for p_ in ring) / len(ring), sum(p_[1] for p_ in ring) / len(ring)
        if not ZN.inside(cx, cn): continue
        pg = Polygon(ring).buffer(0)
        if not pg.is_empty and pg.area > 0 and sum(bpolys[i].intersection(pg).area for i in btree.query(pg) if not bpolys[i].is_empty) / pg.area > 0.3:
            built += 1; continue                                  # 이미 건물이 선 필지(허가 기록에 사용승인만 안 적힌 것)는 '빈 필지' 표시 대상이 아님
        r0 = max(rs, key=lambda r: r["archPmsDay"])
        sites.append({"s": "c" if any(r["realStcnsDay"] for r in rs) else "p", "x": round(cx, 1), "n": round(cn, 1),
                      "r": [[round(x, 1), round(n, 1), round(float(elev(x, n)), 2)] for x, n in ring],
                      "pms": dfmt(r0["archPmsDay"]), "k": r0["archGbCdNm"], "u": r0["mainPurpsCdNm"]})
        site_pin(ctx, rs, r0, sites[-1], dfmt(max(pdates)) if pdates else None)
    FXN["site"] = [0, len(sites)]                                   # 칩 안내용 수: 공사 필지는 모두 지도 핀(건물에 붙지 않음)
    SITES = {"rt": {"n": RT_N, "to": TRADE["months"][1], "masked": TRADE["masked"]}, "fx": FXN, "c": sum(1 for z in sites if z["s"] == "c"), "p": sum(1 for z in sites if z["s"] == "p"), "lost": lost, "built": built, "expired": expired, "from": SITE_FROM, "d": dfmt(max(pdates)) if pdates else None}
    print("공사 필지", SITES)
    ctx.SITES = SITES; ctx.sites = sites


def site_pin(ctx, rs, r0, site, d):
    """공사 필지 하나의 지도 핀(시설 핀과 같은 모양: index.json pins). 왜: 바닥 빗금만으로는 무슨 공사인지 알 수 없어, 핀에 "공사 중 · 용도"를 보이고
    누르면 허가 내용(용도·연면적·허가일·착공일)을 보여 준다(사용자 승인 2026-11-26 "핀도 박고 권장대로 해"). 자료는 이미 받은 건축인허가 기본개요뿐이다."""
    dfmt, elev = ctx.dfmt, ctx.elev
    building = site["s"] == "c"
    use = r0["mainPurpsCdNm"] or "용도 미상"
    stc = max((r["realStcnsDay"] for r in rs if r["realStcnsDay"]), default=None)
    area = r0.get("totArea")
    kv = [("상태", "공사 중 (착공함, 사용승인 전)" if building else "신축 예정 (허가만 남, 착공 기록 없음)"), ("구분", r0["archGbCdNm"]), ("용도", r0["mainPurpsCdNm"]),
          ("연면적", f"{round(float(area)):,}㎡" if area else None), ("허가일", dfmt(r0["archPmsDay"])),
          ("착공일", dfmt(stc)) if building else ("착공 예정일", dfmt(r0.get("stcnsSchedDay"))), ("위치", r0.get("platPlc"))]
    ctx.pins.append({"k": "site", "st": site["s"], "t": f"{'공사 중' if building else '신축 예정'} · {use}",
                     "nm": (r0.get("bldNm") or "").strip() or f"{use} {r0['archGbCdNm'] or ''}".strip(),
                     "a": [[k, v] for k, v in kv if v], "d": d, "s": "국토교통부 건축HUB 건축인허가 기본개요 (날짜는 자료 생성일)",
                     "x": site["x"], "n": site["n"], "h": round(float(elev(site["x"], site["n"])), 1)})
