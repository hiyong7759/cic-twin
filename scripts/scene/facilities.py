"""시설(학교·도서관·단속카메라·공원·충전소·AED·민방위 대피소·공공 체육시설)을 건물에 붙이거나 지도 핀으로 만든다(run), 종류별 개수를 센다(summarize). 왜: 건물에 붙는 것은 정보창 '시설' 줄과 검색으로, 안 붙는 것만 핀으로 보여 지도가 핀으로 가득 차지 않게 한다(docs/data-plan.md 8장).
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import collections
import geo
import json
import labels
import math
import re
from common import *
from shapely.geometry import Point


def run(ctx):
    """시설"""
    ZN, building_of, cnt, elev, out = ctx.ZN, ctx.building_of, ctx.cnt, ctx.elev, ctx.out
    bpolys, btree = ctx.bpolys, ctx.btree
    # ---- 시설 (docs/data-plan.md 8장, 사용자 설계: 건물·시설에 붙는 것은 건물 정보창 '시설' 줄과 검색으로, 안 붙는 것만 지도 핀) ----
    FAC = json.load(open(ROOT / "data/raw/facility.json"))
    LBL = labels.build(geo.to_xy, elev)
    lnorm = labels.norm
    def fdate(v):
        v = re.sub(r"\D", "", str(v or ""))[:8]
        return f"{v[:4]}-{v[4:6]}-{v[6:8]}" if len(v) == 8 else (str(v) if v else None)
    def hm(a, b): return f"{str(a)[:2]}:{str(a)[2:4]}~{str(b)[:2]}:{str(b)[2:4]}" if a and b else None
    def kv(*pairs): return [[k, str(v)] for k, v in pairs if v not in (None, "", "0")]
    items = []                                              # (종류, 이름, 경도, 위도, 도로명주소, 속성 [[이름,값]...], 날짜, 출처)
    for r in FAC["school"]["rows"]:
        if r.get("operSttus") != "운영": continue
        items.append(("school", r["schoolNm"], float(r["longitude"]), float(r["latitude"]), r.get("rdnmadr"),
                      kv(("학교급", r.get("schoolSe")), ("설립", r.get("fondType")), ("설립일", r.get("fondDate")), ("교육지원청", r.get("edcSportNm"))), fdate(r.get("referenceDate")), FAC["school"]["source"]))
    for r in FAC["library"]["rows"]:
        items.append(("library", r["lbrryNm"], float(r["longitude"]), float(r["latitude"]), r.get("rdnmadr"),
                      kv(("구분", r.get("lbrrySe")), ("평일", hm((r.get("weekdayOperOpenHhmm") or "").replace(":", ""), (r.get("weekdayOperColseHhmm") or "").replace(":", ""))),
                         ("토요일", hm((r.get("satOperOperOpenHhmm") or "").replace(":", ""), (r.get("satOperCloseHhmm") or "").replace(":", ""))), ("휴관", r.get("closeDay")),
                         ("좌석", r.get("seatCo") and r["seatCo"] + "석"), ("장서", r.get("bookCo") and r["bookCo"] + "권"), ("전화", r.get("phoneNumber"))), fdate(r.get("referenceDate")), FAC["library"]["source"]))
    for r in FAC["camera"]["rows"]:
        items.append(("camera", (r.get("roadRouteNm") or "도로") + " 단속카메라" + (f" ({re.sub(r'^[(](.*)[)]$', r'\1', r['itlpc'].split(' (')[0])})" if r.get("itlpc") else ""), float(r["longitude"]), float(r["latitude"]), None,
                      kv(("도로", " ".join(filter(None, [r.get("roadKnd"), r.get("roadRouteNm")]))), ("위치", r.get("itlpc")), ("제한속도", r.get("lmttVe") and r["lmttVe"] + "km/h"), ("설치 연도", r.get("installationYear"))),
                      fdate(r.get("referenceDate")), FAC["camera"]["source"]))
    for r in FAC["park"]["rows"]:
        fcl = ", ".join(filter(None, [r.get(k) for k in ("mvmFclty", "amsmtFclty", "cnvnncFclty", "cltrFclty", "etcFclty")]))
        items.append(("park", r["parkNm"], float(r["longitude"]), float(r["latitude"]), None,
                      kv(("종류", r.get("parkSe")), ("면적", r.get("parkAr") and f"{round(float(r['parkAr'])):,}㎡"), ("시설", fcl), ("관리", r.get("institutionNm"))), fdate(r.get("referenceDate")), FAC["park"]["source"]))
    for r in FAC["shelter"]["rows"]:
        items.append(("shelter", r["FCLT_NM"], float(r["LOT_EPST4326"]), float(r["LAT_EPSG4326"]), r.get("ROAD_NM_WHOL_ADDR"),
                      kv(("구분", r.get("FCLT_SE")), ("위치", r.get("FCLTLOC_GRND_UDGD")), ("면적", r.get("FCLT_AREA") and f"{round(float(r['FCLT_AREA'])):,}㎡"),
                         ("최대 수용", r.get("MAX_ACTC_PERNE") and f"{int(float(r['MAX_ACTC_PERNE'])):,}명"), ("지정일", fdate(r.get("DSGN_YMD"))), ("주소", r.get("ROAD_NM_WHOL_ADDR"))),
                      fdate((r.get("DAT_UPDT_PNT") or "")[:10]), FAC["shelter"]["source"]))
    # 공공 체육시설: 마을마다 있는 야외운동기구·멀티코트(간이운동장)는 지도가 핀으로 가득 차서 뺀다(2026-11-26 시내 15곳). 같은 자리(약 10m)에 여러 시설이 겹치면 핀 하나로 묶는다(법무연수원 진천본원 9곳).
    sp_groups = {}
    for r in FAC["sports"]["rows"]:
        if r.get("ftype_nm") != "간이운동장": sp_groups.setdefault((round(float(r["faci_lot"]), 4), round(float(r["faci_lat"]), 4)), []).append(r)
    OUTDOOR_SPORTS = set()                                  # 야외·운동장만 있는 곳은 가까운 건물이 아니라 그 자리의 핀으로 둔다
    for (lo_, la_), rs_ in sp_groups.items():
        r = rs_[0]; nm_ = r["faci_nm"]
        if len(rs_) > 1:                                    # 묶음 이름 = 절반 넘게 공통인 앞 두 단어("법무연수원 진천본원") + "체육시설 N곳". 공통이 없으면 첫 시설 이름
            top, n_top = collections.Counter(" ".join(x["faci_nm"].split()[:2]) for x in rs_).most_common(1)[0]
            nm_ = f"{top if n_top * 2 > len(rs_) else r['faci_nm']} 체육시설 {len(rs_)}곳"
        if all(x.get("inout_gbn_nm") != "실내" for x in rs_): OUTDOOR_SPORTS.add(nm_)
        items.append(("sports", nm_, float(r["faci_lot"]), float(r["faci_lat"]), r.get("faci_road_addr"),
                      kv(("종류", ", ".join(dict.fromkeys(x.get("ftype_nm") for x in rs_ if x.get("ftype_nm")))), ("시설", len(rs_) > 1 and " · ".join(x["faci_nm"] for x in rs_)),
                         ("구분", r.get("inout_gbn_nm")), ("면적", r.get("faci_gfa") and len(rs_) == 1 and f"{round(float(r['faci_gfa'])):,}㎡"), ("관리", r.get("fmng_dept_nm")),
                         ("전화", r.get("faci_tel_no")), ("주소", r.get("faci_road_addr"))), fdate(r.get("updt_dt")), FAC["sports"]["source"]))
    EVID = {}                                               # (이름, 경도, 위도) → 충전소ID. 건물 정보창·지도 핀이 실시간 상태를 찾는 열쇠
    for e in FAC["ev"]["rows"]:
        cs = e["chargers"]; c0 = cs[0]; EVID[(c0["statNm"], float(c0["lng"]), float(c0["lat"]))] = e["statId"]; fast = sum(1 for c in cs if int(c.get("output") or 0) >= 50)
        items.append(("ev", c0["statNm"], float(c0["lng"]), float(c0["lat"]), c0.get("addr"),
                      kv(("충전기", f"{len(cs)}기" + (f" (급속 {fast}기)" if fast else "")), ("최대 출력", f"{max(int(c.get('output') or 0) for c in cs)}kW"), ("이용", c0.get("useTime")),
                         ("운영", c0.get("busiNm")), ("주차", {"Y": "무료", "N": "유료"}.get(c0.get("parkingFree")))), fdate(max((c.get("statUpdDt") or "" for c in cs), default="")), FAC["ev"]["source"] + " (날짜는 충전기 상태 갱신일)"))
    for r in FAC["aed"]["rows"]:
        items.append(("aed", r.get("org") or r.get("buildAddress"), float(r["wgs84Lon"]), float(r["wgs84Lat"]), r.get("buildAddress"),
                      kv(("설치 위치", r.get("buildPlace")), ("평일", hm(r.get("monSttTme"), r.get("monEndTme"))), ("주소", r.get("buildAddress"))), None, FAC["aed"]["source"]))
    def ev_building(nm, x, n_):
        """충전소가 주소·12m 규칙에 걸리지 않았을 때, 이름이 같은 건물이 30m 안에 있으면 그 건물로 본다.
        왜: 주소가 비었거나 옆 번지로 적힌 충전소가 제 건물을 두고 땅에 핀으로 떠 있었다(한국교육과정평가원 본사 — 외곽선에서 19.6m, 2026-12-03 측정).
        이름이 같아야만 하고, 이름에 '주차장'이 들어가면 옥외 충전기라 건물에 붙이지 않는다. 30m 로 넓혀도 2026-12-03 자료에서는 이 한 곳만 더 붙는다."""
        if "주차장" in nm: return None
        k = lnorm(nm)
        if len(k) < 4: return None
        p_ = Point(x, n_)
        for i in btree.query(p_.buffer(30)):
            bn = lnorm(out[i]["name"] or "")
            if len(bn) >= 4 and (bn in k or k in bn) and not bpolys[i].is_empty and bpolys[i].distance(p_) <= 30: return i
        return None

    pins = []
    EVLIVE = {}                                             # 시내 충전소 위치(실시간 숫자를 올릴 지도 위치). 건물에 붙었으면 bid, 아니면 핀 번호
    for k, nm, lo, la, ad, at, d, src in items:
        x, n_ = geo.to_xy(lo, la)
        if not ZN.inside(x, n_): continue
        f = {"k": k, "nm": nm, "a": at, "d": d, "s": src}
        if k == "ev": f["id"] = EVID[(nm, lo, la)]
        i = None if k in ("camera", "park") or (k == "sports" and nm in OUTDOOR_SPORTS) else building_of(lo, la, ad or "")
        if i is None and k == "ev":
            i = ev_building(nm, x, n_)
            if i is not None: cnt["시설 이름으로 건물 찾음 ev"] += 1
        if k == "ev": EVLIVE[f["id"]] = {"id": f["id"], "nm": nm, "x": round(x, 1), "n": round(n_, 1), "h": round(float(elev(x, n_)), 1), "t": len(next(r_["chargers"] for r_ in FAC["ev"]["rows"] if r_["statId"] == f["id"])), "bid": out[i]["id"] if i is not None else None, "pin": None}
        if i is not None: out[i].setdefault("fx", []).append(f); cnt["시설→건물 " + k] += 1; continue
        if k in ("park", "school") and any(lnorm(nm) and (lnorm(nm) in lnorm(l["name"]) or lnorm(l["name"]) in lnorm(nm)) and math.hypot(l["x"] - x, l["n"] - n_) < 400 for l in LBL):
            cnt["시설→기존 라벨 " + k] += 1; continue                     # 이미 지도 라벨로 보이는 학교·공원은 핀을 또 두지 않음
        if k == "ev": EVLIVE[f["id"]]["pin"] = len(pins)
        pins.append({**f, "x": round(x, 1), "n": round(n_, 1), "h": round(float(elev(x, n_)), 1)}); cnt["시설 핀 " + k] += 1
    print("시설", {k: v for k, v in cnt.items() if k.startswith("시설")})
    # live.json·bus.json 은 조각과 건물 id·핀 번호가 맞물리므로 조각을 다 쓴 뒤에 함께 쓴다 (맨 아래)
    LATE = {"live.json": {"about": "충전소 실시간 상태를 올릴 지도 위치. 건물에 붙은 충전소는 bid(건물 id), 안 붙은 것은 pin(index.json pins 번호). scripts/build_scene.py 가 만든다", "ev": list(EVLIVE.values())}}
    ctx.LATE = LATE; ctx.LBL = LBL; ctx.pins = pins

def summarize(ctx):
    """시설 종류별 개수"""
    out, pins = ctx.out, ctx.pins
    FXN = {}                                                # 칩 필터 안내용: 종류별 [건물에 붙은 수, 핀 수]
    for b_ in out:
        for z in b_.get("fx") or []: FXN.setdefault(z["k"], [0, 0])[0] += 1
    for z in pins: FXN.setdefault(z["k"], [0, 0])[1] += 1
    ctx.FXN = FXN
