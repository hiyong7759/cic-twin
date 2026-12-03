"""업장(상가정보·음성군 인허가·행안부 업종별 인허가·개방시설)을 건물에 붙이고(match), 층이 빈 업장의 층을 근거가 있는 것만 추정해 채운다(fill_floors). 왜: 이 도시 안내의 우선순위가 건물과 건물 안 업장이라, 출처가 다른 업장을 같은 건물·같은 업장으로 합치고 출처·확인일을 남겨야 한다.
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import collections
import difflib
import geo
import json
import os
import pathlib
import re
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree
from common import *

# 같은 건물·같은 업종 묶음에서 출처가 다른 두 업장의 이름이 이만큼 닮으면 같은 가게로 합친다. 근거: 2026-11-26 측정 — 유사도 0.8 이상 23쌍은 눈으로 본 7쌍 모두 같은 가게,
# 0.6~0.8 구간은 7쌍 중 3쌍만 같은 가게(오합침 위험)라 0.8 으로 정했다.
NEAR_SAME_NAME = 0.8


def match(ctx):
    """업장→건물 매칭"""
    out = ctx.out
    # ---- 업장 → 건물 매칭 (외곽선 안, 없으면 12m 이내 최근접) ----
    GROUPS = [("카페", r"카페|커피|베이커리|제과|빵|디저트|아이스크림|비알코올"), ("의료", r"의원|병원|치과|한의원|약국|의약품|보건|동물병원"),
              ("교육", r"학원|교습|교육|태권도|피아노|독서실|스터디|어린이집|유치원|복지시설"), ("음식", r"음식|식당|치킨|피자|분식|국밥|고기|횟집|초밥|족발|김밥|중국|한식|주점|호프"),
              ("생활", r"미용|헤어|네일|세탁|사진|휴대폰|수리|욕탕"), ("운동", r"헬스|필라테스|요가|골프|스포츠|체육"),
              ("쇼핑", r"마트|편의점|소매|식료품|정육|떡|꽃|안경|판매"), ("부동산·금융", r"부동산|중개|은행(?:$|[\s(])|보험|세무|법무|금융|우체국")]   # 은행은 이름 끝이나 지점명 앞에서만 — '작은행복'(맥주집) 같은 이름이 금융으로 가지 않게
    def group_of(name, cat):
        for text in (name, cat):                        # 상호 우선, 그다음 분류
            for g, rx in GROUPS:
                if re.search(rx, text): return g
        return "기타"
    def norm_biz(n):                                    # 중복 판정용: 지점 표기 제거
        return re.sub(r"\(.*?\)|\s|진천|음성|충북|혁신도시|혁신|신도시|덕산|맹동|본점|직영점|점$", "", n)
    FLOOR_RX = re.compile(r"(지하\s?(\d+)|B(\d+))\s?(층|F)?|(\d+)\s?(층|F)\b")
    def floor_of(name):
        m = FLOOR_RX.search(name)
        if not m: return None
        if m.group(1): return -int(m.group(2) or m.group(3))
        return int(m.group(5))
    # 업장 정보는 출처가 여러 곳이라 건물마다 '어느 출처의 무엇'인지 키(SRC)를 붙여 화면이 출처·확인일을 보여 주게 한다.
    #   s 상가정보(층·업종·좌표) → e 음성군 인허가(영업상태·인허가일·전화)를 같은 업장에 덧붙임
    #   o 공공기관 개방시설은 업장이 아닌 시설 정보라 건물의 fac 목록으로 따로 둔다
    SANGGA = json.load(open(ROOT / "data/raw/sangga.json")); OPEN = json.load(open(ROOT / "data/raw/opendata.json"))
    ym = SANGGA["stdrYm"]
    SRC = {"s": {"n": "소상공인시장진흥공단 상가(상권)정보", "short": "소진공", "d": f"{ym[:4]}-{ym[4:]}", "portal": True},
           "e": {"n": "충청북도 음성군 일반음식점·미용실 현황", "short": "음성군", "d": None, "portal": True},   # 날짜는 행마다 있어 아래에서 채움
           "o": {"n": "공공기관 충북혁신도시 공공자원 개방현황", "short": "개방시설", "d": None, "portal": True}}
    bpolys = [Polygon(b["polys"][0][0]).buffer(0) for b in out]
    btree = STRtree(bpolys)
    norm_addr = lambda a: re.sub(r"^(충청북도|충북)\s*", "", (a or "")).strip()
    addr_base = lambda a: re.sub(r"\s*\(.*$", "", re.sub(r"\s*,.*$", "", norm_addr(a)))        # 호수(", 202호")와 뒤에 붙은 괄호 건물명("대하로 3 (해오름타운)") 제외한 건물 주소
    addr2b = collections.defaultdict(list)
    for i, b in enumerate(out):
        if b["addr"]: addr2b[norm_addr(b["addr"])].append(i)
    for b in out: b["biz"] = []
    def building_of(lon, lat, addr):
        """주소가 건물과 같으면 그 건물(여럿이면 좌표 가까운 것), 아니면 좌표가 들어가거나 12m 이내 가까운 건물."""
        x, n = geo.to_xy(lon, lat); pt = Point(x, n)
        byaddr = [i for i in addr2b.get(addr_base(addr), []) if not bpolys[i].is_empty]
        if byaddr: return min(byaddr, key=lambda i: bpolys[i].distance(pt))
        cand = [i for i in btree.query(pt.buffer(12)) if not bpolys[i].is_empty]
        inside = [i for i in cand if bpolys[i].contains(pt)]
        return inside[0] if inside else (min(cand, key=lambda i: bpolys[i].distance(pt)) if cand else None)
    def same_biz(a, c):
        flat = lambda n: re.sub(r"[()\s]", "", n or "")                   # '달(식당)' = '달식당' 처럼 괄호 기호만 뺀 비교도 같은 업장으로 본다
        if flat(a) == flat(c) or (len(flat(a)) >= 3 and flat(a) in flat(c)) or (len(flat(c)) >= 3 and flat(c) in flat(a)): return True
        ka, kc = norm_biz(a), norm_biz(c)
        if ka == kc or (len(ka) >= 3 and ka in kc) or (len(kc) >= 3 and kc in ka): return True
        fa, fc = re.sub(r"[·,.&，]", "", flat(a)), re.sub(r"[·,.&，]", "", flat(c))        # 쉼표·점·& 같은 기호만 다른 이름('카페,온온'='카페온온', '피자블랙&푸드'='피자블랙푸드')과 철자 한두 글자 차이('금잔디'='금잔듸')
        return min(len(fa), len(fc)) >= 5 and difflib.SequenceMatcher(None, fa, fc).ratio() >= NEAR_SAME_NAME
    def floor_num(v):
        v = (v or "").strip()
        return int(v) if v.isdigit() and int(v) <= 60 else None      # 201·636 같은 값은 호수가 층칸에 들어간 것
    cnt = collections.Counter()
    ln_cnt = collections.Counter()                      # (건물, 지번) 별 상가 수 — 건축물대장을 어느 건물에 붙일지 정하는 데 씀
    for q in SANGGA["items"]:
        i = building_of(q["lon"], q["lat"], q["rdnmAdr"])
        if i is None: cnt["상가 건물없음"] += 1; continue
        if q.get("lnoCd"): ln_cnt[(i, q["lnoCd"])] += 1
        name = (q["bizesNm"] + (" " + q["brchNm"] if q["brchNm"] else "")).strip()
        if name in ("업소명없음", ""): name = f"상호 미등록 ({q['indsSclsNm'] or q['indsMclsNm'] or '업종 미상'})"
        f = floor_num(q["flrNo"])
        flat = lambda n: re.sub(r"[()\s]|지점|점$", "", n or "")
        dup = next((z for z in out[i]["biz"] if flat(z["n"]) == flat(name) and (z["f"] == f or z["f"] is None or f is None)), None)   # 같은 업소가 층 있는 기록·없는 기록으로 두 번 오는 경우
        if dup:
            if dup["f"] is None and f is not None: dup["f"] = f
            cnt["상가 중복 합침"] += 1; continue
        cat = " > ".join(filter(None, [q["indsLclsNm"], q["indsMclsNm"], q["indsSclsNm"]]))
        out[i]["biz"].append({"n": name, "g": group_of(name, cat), "c": q["indsSclsNm"] or "", "f": f, "s": "s", "a": q["rdnmAdr"]}); cnt["상가정보"] += 1
    def addr_tail(addr):
        """도로명주소 뒤 ', 110,111호' ', 3층' ', 3층 301호' 에서 (층, [호수...]). 층이 없으면 None."""
        m = re.search(r",\s*(.+)$", addr or "")
        if not m: return None, []
        t = m.group(1); fl = None
        fm = re.search(r"(지하|B)?\s*(\d+)\s*층", t)
        if fm: fl = -int(fm.group(2)) if fm.group(1) else int(fm.group(2)); t = t.replace(fm.group(0), " ")
        return fl, re.findall(r"\d+(?:-\d+)?", t)
    edates = set()
    for kind in ("restaurant", "beauty"):
        for r in OPEN[kind]["rows"]:
            nm_, addr = r["사업장명"], r["도로명전체주소"]
            i = next(iter(sorted(addr2b.get(addr_base(addr), []))), None)
            if i is None: cnt["음성군 건물없음"] += 1; continue
            info = {"st": r.get("상세영업상태명"), "lic": r.get("인허가일자"), "tel": (r.get("소재지전화") or r.get("전화번호") or "").replace("- ", "-").strip() or None, "d": r.get("데이터기준일자")}
            edates.add(info["d"])
            z = next((z for z in out[i]["biz"] if same_biz(nm_, z["n"])), None)
            afl, ahos = addr_tail(addr)
            if z: z["e"] = info; cnt["음성군→상가 덧붙임"] += 1
            else:
                z = {"n": nm_, "g": group_of(nm_, r["업태구분명"]), "c": r["업태구분명"], "f": None, "s": "e", "a": addr_base(addr), "e": info}
                out[i]["biz"].append(z); cnt["음성군 단독"] += 1
            if ahos: z["ho"] = ahos; cnt["호수 있는 업장"] += 1
            if afl is not None and z["f"] is None: z["f"] = afl; z["fs"] = "e"; cnt["음성군 주소 층"] += 1
    SRC["e"]["d"] = max((d for d in edates if d), default=None); SRC["e"]["partial"] = None in edates       # 일부 행은 확인일이 비어 있음
    # 행정안전부 업종별 인허가(fetch_license.py): 영업 상태·인허가일·폐업일·갱신일이 행마다 있다. 상가정보 업장에 덧붙이고(l), 상가정보에 없는 영업 중 업장은 새로 더한다.
    # 폐업·휴업 업장은 상가정보에 이미 있는 것에만 표시한다(없는 것을 새로 만들어 보여 주지 않음).
    LIC = json.load(open(ROOT / "data/raw/license.json"))
    OPEN_ST = {"영업중", "영업", "정상영업", "영업/정상", "영업개시", "정상"}
    ldates = []
    for svc, v in LIC.items():
        for r in v["rows"]:
            nm_, addr = (r["BPLC_NM"] or "").strip(), r["ROAD_NM_ADDR"] or r["LOTNO_ADDR"]
            if not nm_: continue
            i = next(iter(sorted(addr2b.get(addr_base(addr), []))), None)
            if i is None: cnt["인허가 건물없음"] += 1; continue
            st = (r["DTL_SALS_STTS_NM"] or r["SALS_STTS_NM"] or "").strip()
            d = (r["DAT_UPDT_PNT"] or "")[:10] or None; ldates.append(d)
            info = {"st": st, "open": st in OPEN_ST, "lic": r["LCPMT_YMD"] or None, "clo": r["CLSBIZ_YMD"] or None, "tel": (r["TELNO"] or "").strip() or None, "d": d, "k": v["label"]}
            z = next((z for z in out[i]["biz"] if same_biz(nm_, z["n"])), None)
            afl, ahos = addr_tail(addr)
            if z:
                # 한 가게가 인허가를 여러 개 가질 수 있다(휴게음식점 영업 중 + 담배소매업 폐업 등). 영업 중 기록을 우선하고,
                # 폐업 기록은 상가정보 업종과 같은 업종 묶음일 때만 '폐업'으로 쓴다(다른 업종 인허가의 폐업으로 영업 중인 가게를 폐업으로 보이지 않게).
                if not info["open"] and (group_of(nm_, v["label"]) != z["g"] or v["label"] in ("담배소매업", "건물위생관리")):   # 담배소매·위생관리는 다른 주업종 가게가 부업으로 갖는 인허가라 폐업을 가게 폐업으로 보지 않음
                    cnt["인허가 폐업(업종 다름, 무시)"] += 1; continue
                if z.get("l") and z["l"]["open"] and not info["open"]: continue
                z["l"] = info; cnt["인허가→업장 덧붙임"] += 1
            elif info["open"]:
                z = {"n": nm_, "g": group_of(nm_, v["label"]), "c": v["label"], "f": None, "s": "l", "a": addr_base(addr), "l": info}
                out[i]["biz"].append(z); cnt["인허가 단독"] += 1
            else: cnt["인허가 폐업(업장 없음)"] += 1; continue
            if ahos and not z.get("ho"): z["ho"] = ahos
            if afl is not None and z["f"] is None: z["f"] = afl; z["fs"] = "l"
    # 폐업한 업장은 화면에 두지 않는다 (사용자: "폐업된 업장은 안 나오는 게 맞지"). 상가정보가 아직 싣고 있어도 인허가에서 폐업이면 뺀다.
    for b_ in out:
        keep = [z for z in b_["biz"] if not (z.get("l") and not z["l"]["open"])]
        cnt["폐업 업장 뺌"] += len(b_["biz"]) - len(keep); b_["biz"] = keep
    SRC["l"] = {"n": "행정안전부 업종별 인허가 조회서비스", "short": "인허가", "d": max((d for d in ldates if d), default=None), "portal": True}
    # (예전에는 상가정보·인허가에 없는 업장을 V-World 장소검색(fetch_biz.py, biz.json)으로 보조했으나, 그 결과는 약관상 저장할 수 없어
    #  2026-12-02 뺐다 — 사용자 승인 "권장대로 해", docs/vworld-free.md. 빠지는 업장은 그 보조로만 있던 약 317곳)
    seen = set()
    for b in out: b["fac"] = []
    for kind in ("facility_kca", "facility_keis"):
        for r in OPEN[kind]["rows"]:
            k = (r["기관명"], r["자원유형"], r["주소"], r["이용시간"])
            if k in seen: continue
            seen.add(k); c = OPEN["coords"].get(r["주소"])
            i = building_of(c[0], c[1], r["주소"]) if c else None
            if i is None: cnt["시설 건물없음"] += 1; continue
            out[i]["fac"].append({"o": r["기관명"], "t": r["자원유형"], "time": r.get("이용시간"), "fee": r.get("사용료"), "cap": r.get("수용인원") or None, "tel": r.get("연락처"), "note": r.get("참고사항")}); cnt["개방시설"] += 1
    # 어린이집·우체국·은행 지점(fetch_places.py, 공공데이터포털 파일): 상가정보에 금융업이 없고 어린이집도 빠진 곳이 많아 더한다(사용자 2026-12-03 "어린이집이랑 우체국 넣고 은행도").
    # 위치는 도로명주소가 같은 건물(읍면 빼고 '군 도로명 번호'로 비교 — 읍면 없이 쓴 주소가 있음), 지번 주소면 필지 대표점이 들어간 건물. 같은 이름 업장이 이미 있으면 더하지 않는다.
    PL = json.load(open(ROOT / "data/raw/places.json"))
    PSRC = {"daycare": ("c", "충북도"), "post": ("w", "우정본부"), "bank": ("d", "예금보험")}
    for name, (k, short) in PSRC.items():
        v = PL["sets"][name]; SRC[k] = {"n": v["label"].replace(" · ", " "), "short": short, "d": v["fileDate"], "portal": True}
    road2b = collections.defaultdict(list)
    for a, ids in addr2b.items():
        m = re.match(r"(\S+[군시])\s+(?:\S+[읍면]\s+)?(\S+(?:로|길))\s*(\d+(?:-\d+)?)$", a)
        if m: road2b[" ".join(m.groups())] += ids
    for q in PL["rows"]:
        ids = [i for i in road2b.get(q["road"] or "", []) if not bpolys[i].is_empty]
        i = max(ids, key=lambda i: bpolys[i].area) if ids else (building_of(q["lon"], q["lat"], None) if "lon" in q else None)   # 한 주소에 여러 동이면 가장 큰 동
        if i is None: cnt[f"{q['kind']} 건물없음"] += 1; continue
        near = [j for j in btree.query(bpolys[i].centroid.buffer(150)) if bpolys[j].distance(bpolys[i]) < 150]     # 상가정보가 같은 곳을 옆 건물에 붙여 둔 경우(석장어린이집)도 같은 곳으로 본다
        if any(same_biz(q["n"], z["n"]) for j in near for z in out[j]["biz"]): cnt[f"{q['kind']} 이미 있음"] += 1; continue
        k = PSRC[q["set"]][0]
        out[i]["biz"].append({"n": q["n"], "g": group_of(q["n"], q["kind"]), "c": q["kind"], "f": None, "s": k, "a": q["show"], **({"tel": q["tel"], "ts": k} if q.get("tel") else {})})
        cnt[q["kind"]] += 1
    ctx.SRC = SRC; ctx.addr2b = addr2b; ctx.addr_base = addr_base; ctx.bpolys = bpolys; ctx.btree = btree; ctx.building_of = building_of; ctx.cnt = cnt; ctx.group_of = group_of; ctx.ln_cnt = ln_cnt; ctx.same_biz = same_biz

def fill_floors(ctx):
    """층 보완"""
    SRC, cnt, out = ctx.SRC, ctx.cnt, ctx.out
    # ---- 층 보완(추정): 층이 비어 있는 업장 중 근거가 있는 것만 채우고, 어디서 온 값인지(fs)를 '추정'으로 남긴다 ----
    #   단층 건물(추정 표시 없음): 건물 지상층수가 1이고 그 층수가 대장·통합정보·OSM 에서 온 것(1층 가정·불확실이 아님)이며 지하가 없으면 모든 업장은 1층
    #   x 호수 첫 자리: 호수가 3~4자리 숫자이면 첫 자리(백의 자리)를 층으로 본다. 건물 지상층수 이하일 때만 (101호→1층, 305호→3층)
    RELIABLE = {"건축물대장", "건물통합정보", "OSM"}
    confirm_floors(ctx)
    SRC["x"] = {"n": "호수 첫 자리로 추정 (301호 → 3층)", "short": "추정", "d": None, "portal": False, "note": "호수가 건물 지상층수 이하일 때만"}
    for b in out:
        for z in b["biz"]:
            if z["f"] is not None: continue
            hn = next((int(h) // 100 for h in z.get("ho") or [] if re.fullmatch(r"\d{3,4}", h)), None)
            if hn and 1 <= hn <= max(b["floors"], 1) and (b["floors"] >= 2 or b["hsrc"] in RELIABLE):
                z["f"], z["fs"] = hn, "x"; cnt["층 추정(호수)"] += 1
            elif b["floors"] == 1 and not b["under"] and b["hsrc"] in RELIABLE:
                z["f"] = 1; cnt["층(단층 건물)"] += 1          # 1층밖에 없는 건물이라 확정으로 본다(추정 표시 안 함)


def confirm_floors(ctx):
    """운영자가 현장에서 확인한 층(data/manual/floor_confirmed.json, scripts/field.py 가 적음)을 업장에 반영한다.
    왜: 층은 공개 자료 어디에도 없어 직접 가서 보는 것이 가장 정확하다(사용자 결정 2026-11-26). 이 값은 추정(x)보다 앞서 채운다.
    업장은 '건물 주소|상호|업종'(주소가 없으면 건물 번호)으로 찾는다. 건물 번호(gis123)는 자료를 다시 만들 때 바뀔 수 있어서다.
    이미 층이 있는 업장은 덮어쓰지 않고, 확인한 층과 다르면 몇 곳인지 센다. '없음'으로 적은 업장은 지도에서 뺀다.
    환경변수 FLOOR_CONFIRMED_FILE 이 있으면 그 파일을 읽는다(연습·검사용)."""
    SRC, cnt, out = ctx.SRC, ctx.cnt, ctx.out
    path = pathlib.Path(os.environ.get("FLOOR_CONFIRMED_FILE") or ROOT / "data/manual/floor_confirmed.json")
    if not path.exists(): return
    items = json.load(open(path, encoding="utf-8")).get("items") or []
    def valid(i):
        """git 에 올라가는 파일이라 손편집·병합·실수로 이상한 값이 들어올 수 있다. 공개 지도에 넣기 전에 형식을 확인하고 맞지 않으면 건너뛴다."""
        if not isinstance(i, dict) or not isinstance(i.get("k"), str) or not isinstance(i.get("gone"), bool): return False
        if not re.fullmatch(r"\d{4}-\d\d-\d\d.*", str(i.get("at"))): return False
        f = i.get("f")
        return i["gone"] or (isinstance(f, int) and not isinstance(f, bool) and -9 <= f <= 60 and f != 0)
    bad = [i for i in items if not valid(i)]
    if bad: cnt["운영자 확인 기록 형식 어긋남(건너뜀)"] += len(bad)
    by_key = {i["k"]: i for i in items if valid(i)}
    dates = []
    used = set()
    for b in out:
        addr = b["addr"] or b["id"]
        keep = []
        for z in b["biz"]:
            k = f'{addr}|{z["n"]}|{z["c"]}'
            c = by_key.get(k)
            if c is None: keep.append(z); continue
            # 한 건물에 이름·업종이 같은 업장이 둘 이상이면 자료에 구별할 번호가 없어 한 기록이 모두에 걸린다(2026-11-26 현재 현장 화면에 해당 0곳).
            # 고칠 수 없으니 생기면 빌드 기록에 보이게 센다
            if k in used: cnt["운영자 확인 기록이 같은 이름·업종 업장 여럿에 걸림(확인 필요)"] += 1
            used.add(k)
            if c.get("gone"): cnt["운영자 확인: 없음으로 뺌"] += 1; continue          # 가 보니 없는 가게
            keep.append(z)
            if z["f"] is None:
                z["f"], z["fs"], z["fd"] = c["f"], "u", c["at"][:10]; dates.append(z["fd"]); cnt["운영자 확인 층"] += 1
            elif z["f"] != c["f"]: cnt["운영자 확인과 다른 기존 층(덮어쓰지 않음)"] += 1
        b["biz"] = keep
    if len(used) < len(by_key): cnt["운영자 확인 기록 중 업장 못 찾음"] += len(by_key) - len(used)
    SRC["u"] = {"n": "운영자 현장 확인 (전화·방문)", "short": "확인", "d": max(dates, default=None), "portal": False, "varies": True,
                "note": "업장마다 확인한 날이 다름(최근 날짜 표시)"}
