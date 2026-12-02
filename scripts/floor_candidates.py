"""층을 모르는 업장 중 건물 자료로 층이 하나로 유추되는 것만 골라 관리자 승인 목록(inbox)에 후보로 낸다.
왜: 업장 3,070곳 중 1,380곳은 층을 몰라 층별 안내에서 "층 미상"으로 남는다. 틀린 층을 지도에 올릴 수는 없으니, 사용자가 전화·방문으로 확인해 승인한 것만 올라가게 하고 이 스크립트는 확인할 후보만 만든다.
무엇: 빌드의 업장 매칭·층 보완 단계까지를 읽기 전용으로 돌려(web/data 는 쓰지 않음) 후보를 data/reports/inbox/floor-<날짜-시각>.json 새 파일로만 낸다.
  승인 화면(scripts/admin.py)이 그 파일을 queue.json 에 합친다. 이 스크립트는 queue.json 을 열지 않고 status 를 정하지 않는다.
후보 규칙(애매한 것은 올리지 않는다, 사용자 결정): 지상층 중 영업에 쓰는 용도(건축물대장 층별 용도에서 주거·주차·기계실 같은 비영업 용도를 뺀 것) 층이 딱 하나인 다층 건물의 업장은 그 층.
  층이 이미 있는 업장, 호수가 있는 업장(호수→층 단계가 이미 다룸), 후보 층이 여럿인 업장은 올리지 않는다.
  이미 낸 업장(inbox 파일·queue.json)·이미 승인한 업장(data/manual/floor_approved.json)은 다시 올리지 않는다(반려된 것 포함).
정확도: 층을 이미 아는 상가정보 업장 98곳에 같은 규칙을 적용해 92곳이 맞았다(94%, 2026-11-26 측정). 나머지 6%는 사람이 전화로 거른다.
사용: .venv/bin/python scripts/floor_candidates.py [--dry-run]   (--dry-run 은 파일을 쓰지 않고 수만 보여 준다)
"""
import datetime, glob, hashlib, json, re, sys
from types import SimpleNamespace
from common import *
from scene import setup, terrain, buildings, water, biz_match, registry, permit, trade

KST = datetime.timezone(datetime.timedelta(hours=9))
REPORTS = ROOT / "data" / "reports"
# 영업 층이 아닌 대장 용도 말. 용도 이름을 일일이 늘어놓으면 체력단련장·게임시설처럼 빠지는 말이 생겨 거꾸로 "주거·비영업이 아닌 것"을 영업 층으로 본다. 말 목록은 대장 층별 용도명을 눈으로 훑어 고른 것, 문헌 근거 없음.
RESIDENTIAL = r"주택|아파트|기숙사|다세대|다가구|연립|세대"
NON_BUSINESS = r"주차|기계|전기|공용|계단|엘리베이터|승강기|발코니|옥상|옥탑|물탱크|복도|화장실|대피|저수조|펌프|보일러|경비|관리|창고|공동|휴게실|지하|설비|PIT|피트|기타$"


def build_state():
    """업장 매칭·층 보완 직후의 건물 목록을 읽기 전용으로 만든다."""
    ctx = SimpleNamespace()
    setup.run(ctx); terrain.run(ctx); buildings.run(ctx); water.run(ctx); buildings.rooftop(ctx)
    biz_match.match(ctx); registry.run(ctx); permit.run(ctx); trade.run(ctx); biz_match.fill_floors(ctx)
    return ctx.out


def only_commercial_floor(b):
    """대장 지상층 중 영업 용도 층이 하나뿐이면 그 층, 아니면 None. 근거 문구도 함께 돌려준다."""
    rows = [r for r in b["hub"]["flr"] if r[0] and r[0] > 0]
    com = [r for r in rows if r[1] and not re.search(RESIDENTIAL, r[1]) and not re.search(NON_BUSINESS, r[1])]
    floors = {r[0] for r in com}
    if len(floors) != 1: return None, None
    f = next(iter(floors))
    uses = "·".join(dict.fromkeys(r[1] for r in com if r[1]))
    n_floors = len({r[0] for r in rows})
    return f, f"건축물대장(건축HUB) 지상 {n_floors}개 층 중 {f}층만 영업 용도({uses}), 나머지 {n_floors - 1}개 층은 주거·기타. 같은 규칙의 표본 정확도 94%"


def known_ids():
    """이미 낸·합쳐진·승인된 업장 id. 같은 업장을 다시 올리지 않기 위해 읽는다(읽기만 함)."""
    ids = set()
    for f in glob.glob(str(REPORTS / "inbox" / "floor-*.json")):
        ids |= {i["id"] for i in json.load(open(f)).get("items", [])}
    q = REPORTS / "queue.json"
    if q.exists(): ids |= {i["id"] for i in json.load(open(q)).get("items", [])}
    return ids


def approved_keys():
    """승인되어 data/manual/floor_approved.json 에 있는 (건물 주소, 업장 이름). 형식은 승인 화면 세션이 정한다 — 없으면 빈 집합."""
    p = ROOT / "data" / "manual" / "floor_approved.json"
    if not p.exists(): return set()
    d = json.load(open(p)); rows = d.get("items", d) if isinstance(d, dict) else d
    return {(r.get("building", {}).get("addr") or r.get("addr"), r.get("title") or r.get("n")) for r in rows}


def make_items(out):
    """후보 항목(승인 목록 형식). 건물 층수 밖의 후보는 버린다."""
    seen, approved, now = known_ids(), approved_keys(), datetime.datetime.now(KST).isoformat(timespec="seconds")
    items, skipped = [], {}
    for b in out:
        if (b["floors"] or 0) < 2 or not b.get("hub"): continue
        f, why = only_commercial_floor(b)
        for z in b["biz"]:
            if z["f"] is not None or z.get("ho"): continue
            if f is None: continue
            if f > b["floors"]: skipped["층수 밖"] = skipped.get("층수 밖", 0) + 1; continue
            if (b["addr"], z["n"]) in approved: skipped["이미 승인"] = skipped.get("이미 승인", 0) + 1; continue
            iid = "floor:" + hashlib.sha1(f"{b['addr']}|{z['n']}".encode()).hexdigest()[:12]
            if iid in seen: skipped["이미 냄"] = skipped.get("이미 냄", 0) + 1; continue
            seen.add(iid)
            tel = ((z.get("e") or {}).get("tel")) or ((z.get("l") or {}).get("tel")) or None
            items.append({"id": iid, "kind": "floor", "status": "pending", "title": z["n"], "sub": z.get("a") or b["addr"], "floor": f,
                          "diff": [["층", "미상", f"{f}층"]], "evidence": why, "evidenceUrl": None, "tel": tel,
                          "building": {"id": b["id"], "addr": b["addr"], "floors": b["floors"], "under": b["under"]},
                          "biz": {"s": z["s"], "a": z.get("a"), "c": z.get("c")}, "approvedFloor": None, "createdAt": now})
    return items, skipped


if __name__ == "__main__":
    items, skipped = make_items(build_state())
    by_b = {}
    for i in items: by_b.setdefault(i["building"]["addr"], []).append(i)
    print(f"후보 {len(items)}곳 · 건물 {len(by_b)}동 · 전화번호 있음 {sum(1 for i in items if i['tel'])}곳 · 건너뜀 {skipped}")
    if "--dry-run" in sys.argv or not items: sys.exit(0)
    inbox = REPORTS / "inbox"; inbox.mkdir(parents=True, exist_ok=True)
    path = inbox / f"floor-{datetime.datetime.now(KST):%Y%m%d-%H%M}.json"
    assert not path.exists(), "같은 분에 이미 낸 파일이 있다(낸 파일은 고치지 않는다)"
    save_json(path, {"items": items})
    print("냄:", path.relative_to(ROOT))
