"""국토교통부 실거래가 수집 → data/raw/trade.json (docs/real-trade.md)
왜: 건물 정보창 '실거래' 줄(매매·전세·월세 카운트)과 상세 목록에 쓴다. 키는 .env 의 DATA_GO_KR_KEY.
무엇: 진천군(43750)·음성군(43770)의 최근 12개월 아파트 매매·전월세, 오피스텔 매매·전월세, 상업업무용 매매.
연결: 거래의 법정동+지번으로 지적도 필지(pnu)를 찾는다. 상업업무용은 지번이 `1**`처럼 가려진 거래가 많아 위치를 몰라 연결하지 않고 개수만 센다.
취소된 거래(cdealType=O)는 뺀다. 매수·매도자 구분은 저장하지 않는다."""
import datetime, json, re, urllib.parse, urllib.request
from common import *
key = data_go_key()
B = "http://apis.data.go.kr/1613000/"
SVC = {"apt_m": "RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade", "apt_j": "RTMSDataSvcAptRent/getRTMSDataSvcAptRent",
       "offi_m": "RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade", "offi_j": "RTMSDataSvcOffiRent/getRTMSDataSvcOffiRent",
       "nrg_m": "RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade"}
today = datetime.date.today()
months = []
y, m = today.year, today.month
for _ in range(12):
    months.append(f"{y}{m:02d}"); m -= 1
    if m == 0: y, m = y - 1, 12
months.reverse()

def get(path, p):
    q = urllib.parse.urlencode({**p, "serviceKey": key})
    for a in range(4):
        try:
            with urllib.request.urlopen(f"{B}{path}?{q}", timeout=40) as r: return r.read().decode()
        except Exception:
            if a == 3: raise

idx = {}
for f in json.load(open(ROOT / "data/raw/parcels.geojson"))["features"]:
    p = f["properties"]
    if len(p.get("pnu") or "") == 19 and p.get("jibun"): idx[(p["emd_nm"] + " " + p["li_nm"], p["jibun"].split()[0])] = p["pnu"]
num = lambda v: int(re.sub(r"[^\d]", "", v or "") or 0)
rows, masked, cancel, nomatch = [], 0, 0, 0
for kind, path in SVC.items():
    for lawd in ("43750", "43770"):
        for ym in months:
            items, page = [], 1
            while True:                                      # 한 달 거래가 1,000건을 넘으면 다음 쪽까지 받는다
                t = get(path, {"LAWD_CD": lawd, "DEAL_YMD": ym, "numOfRows": 1000, "pageNo": page})
                code = (re.search(r"<resultCode>(.*?)</resultCode>", t) or [None, None])[1]
                if code not in ("00", "000"): raise SystemExit(f"실거래 오류 {kind} {lawd} {ym}: {code} {(re.search(r'<resultMsg>(.*?)</resultMsg>', t) or [None, ''])[1]}")   # 한도 초과 등을 '0건'으로 넘기지 않는다
                got = re.findall(r"<item>(.*?)</item>", t, re.S); items += got
                if len(got) < 1000 or page * 1000 >= int((re.search(r"<totalCount>(\d+)</totalCount>", t) or [0, 0])[1]): break
                page += 1
            for it in items:
                d = {k: v.strip() for k, v in re.findall(r"<(\w+)>(.*?)</", it)}
                if d.get("cdealType") == "O": cancel += 1; continue
                jb = d.get("jibun", "")
                if "*" in jb: masked += 1; continue
                pnu = idx.get((d.get("umdNm", ""), jb))
                if not pnu: nomatch += 1; continue
                r = {"k": kind, "ym": f"{d['dealYear']}-{int(d['dealMonth']):02d}", "day": int(d["dealDay"]), "area": float(d.get("excluUseAr") or d.get("buildingAr") or 0) or None,
                     "floor": d.get("floor") or None, "pnu": pnu, "name": d.get("aptNm") or d.get("offiNm") or None, "dong": d.get("aptDong") or None, "use": d.get("buildingUse") or None}
                if kind.endswith("_m"): r["amt"] = num(d.get("dealAmount"))
                else: r["dep"], r["rent"] = num(d.get("deposit")), num(d.get("monthlyRent"))
                rows.append(r)
save_json(ROOT / "data/raw/trade.json", {"months": [months[0], months[-1]], "masked": masked, "cancel": cancel, "rows": rows})
print("거래", len(rows), "지번 가려짐", masked, "취소", cancel, "필지 못 찾음(시내 밖 포함)", nomatch)
