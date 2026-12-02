"""건축물대장(건축HUB) 수집 → data/raw/hub.json
왜: 상가정보에는 상가 호수가 없고 층 정보도 33%만 채워져 있다. 국토교통부 건축HUB 건축물대장정보 서비스(공공데이터포털)의
층별개요(층별 용도·면적)·전유부(호수·층·용도·면적)·표제부(건물 구분)를 받아 층별 안내에 호수와 층 용도를 채운다.
업장이 있는 건물의 지번(상가정보 lnoCd)마다 한 번씩 조회한다."""
import json, time, requests
from concurrent.futures import ThreadPoolExecutor
from common import *
BASE = "https://apis.data.go.kr/1613000/BldRgstHubService/"
key = data_go_key()
KEEP = {"getBrTitleInfo": ["mgmBldrgstPk", "bldNm", "dongNm", "newPlatPlc", "mainAtchGbCd", "mainPurpsCdNm", "etcPurps", "useAprDay", "crtnDay"],
        "getBrFlrOulnInfo": ["mgmBldrgstPk", "flrGbCdNm", "flrNo", "mainPurpsCdNm", "etcPurps", "area", "crtnDay"],
        "getBrExposPubuseAreaInfo": ["dongNm", "hoNm", "flrGbCdNm", "flrNo", "exposPubuseGbCdNm", "mainPurpsCdNm", "area", "crtnDay"]}

def call(op, ln):
    """한 지번의 모든 행. 한 건이면 item 이 객체로 오는 점과 일시 오류(재시도)를 처리."""
    rows, page = [], 1
    while True:
        p = {"serviceKey": key, "sigunguCd": ln[:5], "bjdongCd": ln[5:10], "platGbCd": str(int(ln[10]) - 1), "bun": ln[11:15], "ji": ln[15:19],
             "numOfRows": 1000, "pageNo": page, "_type": "json"}
        for attempt in range(6):
            try:
                j = requests.get(BASE + op, params=p, timeout=60).json()["response"]; break
            except Exception:                    # 동시 호출이 몰리면 오류 본문이 오거나 응답이 끊김 → 잠시 뒤 재시도
                if attempt == 5: raise
                time.sleep(3 * (attempt + 1))
        if j["header"]["resultCode"] != "00": raise RuntimeError(f"{op} {ln} {j['header']}")
        b = j["body"]; it = (b.get("items") or {}).get("item") if isinstance(b.get("items"), dict) else None
        it = it if isinstance(it, list) else ([it] if it else [])
        rows += [{k: r.get(k) for k in KEEP[op]} for r in it]
        if len(rows) >= int(b.get("totalCount") or 0) or not it: return rows   # 한 쪽에 최대 100행만 와서(numOfRows 1000 을 줘도) 받은 행 수로 끝을 판단한다
        page += 1

lns = sorted({i["lnoCd"] for i in json.load(open(ROOT / "data/raw/sangga.json"))["items"] if i.get("lnoCd")})
# 이어 받기: 받은 지번은 data/cache/hub_cache.json 에 저장해 두고, 하루 호출 한도(개발계정 10,000건 — 지번 하나에 3번 호출)에 닿으면
# 거기서 멈춘다. 다음 날 다시 실행하면 안 받은 지번부터 이어서 받는다. hub.json 은 지금까지 받은 것으로 만든다.
cache_p = ROOT / "data/cache/hub_cache.json"
cache = json.load(open(cache_p)) if cache_p.exists() else {}
old = ROOT / "data/raw/hub.json"
if not cache and old.exists(): cache = json.load(open(old))                 # ① 때 받은 것 재사용
todo = [ln for ln in lns if ln not in cache]
DAILY = 3000                                                              # 지번 수 상한 = 호출 9,000건
print("지번", len(lns), "받아 둔 것", len(lns) - len(todo), "이번에 받을 것", min(len(todo), DAILY), "/ 남음", len(todo))
def one(ln):
    try: return ln, {"title": call("getBrTitleInfo", ln), "flr": call("getBrFlrOulnInfo", ln), "expos": call("getBrExposPubuseAreaInfo", ln)}
    except Exception as e: return ln, hide_keys(str(e))          # 연결 오류 글에는 serviceKey 가 든 주소가 실린다
stop = None
with ThreadPoolExecutor(4) as ex:
    for n, (ln, r) in enumerate(ex.map(one, todo[:DAILY])):
        if isinstance(r, str):
            stop = stop or r; continue                                    # 한도 오류 등: 이 지번은 다음에
        cache[ln] = r
        if n % 100 == 0: save_json(cache_p, cache)
save_json(cache_p, cache)
out = {ln: cache[ln] for ln in lns if ln in cache}
save_json(ROOT / "data/raw/hub.json", out)
if stop: print("중단 사유(예: 하루 한도):", stop[:200])
print("지번", len(out), "/", len(lns), "표제부", sum(len(v["title"]) for v in out.values()), "층별개요", sum(len(v["flr"]) for v in out.values()), "전유부", sum(len(v["expos"]) for v in out.values()),
      "대장 없는 지번", sum(1 for v in out.values() if not v["title"]))
