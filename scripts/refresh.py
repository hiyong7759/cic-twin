"""변하는 자료 주기 갱신 + 갱신 보고서 (docs/data-plan.md 9장, 사용자 승인 2026-11-18)
왜: 공사 필지·업장 영업 상태·실거래는 시간이 지나면 바뀐다. 사람이 기억하지 않아도 주기적으로 다시 받고, 성공·실패와 자료 기준일을 화면과 보고서에 남긴다.
무엇: fetch_permit(건축인허가) · fetch_license(업장 인허가) · fetch_trade(실거래)를 차례로 돌린다(권장 주기 주 1회). 실패한 자료는 이전 파일을 그대로 두고 '실패'로 적는다.
  이어서 화면 데이터를 다시 만든다(merge_buildings → make_city_zone → build_scene). --no-build 로 건너뛸 수 있다.
결과: web/data/refresh.json(화면 '자료 갱신일'용) · docs/refresh-report.md(사람이 읽는 보고서). 키는 어디에도 쓰지 않는다.
사용: .venv/bin/python scripts/refresh.py [--no-build] [--only permit,license,trade]"""
import datetime, json, pathlib, runpy, shutil, subprocess, sys, time, urllib.request
import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
SCR = ROOT / "scripts"
sys.path.insert(0, str(SCR))
from common import save_json
KST = datetime.timezone(datetime.timedelta(hours=9))
STALE_DAYS = 8          # 이 일수보다 오래 성공 못 하면 경고

def _permit(f):
    P = json.load(open(f)); ds = [r["crtnDay"] for v in P.values() for r in v if r.get("crtnDay")]
    d = max(ds) if ds else ""
    return sum(len(v) for v in P.values()), (f"{d[:4]}-{d[4:6]}-{d[6:8]}" if len(d) == 8 else None), "건축인허가 자료 생성일"
def _license(f):
    L = json.load(open(f)); ds = [r.get("DAT_UPDT_PNT", "")[:10] for v in L.values() for r in v["rows"] if r.get("DAT_UPDT_PNT")]
    return sum(len(v["rows"]) for v in L.values()), (max(ds) if ds else None), "업장 정보 최신 수정일"
def _trade(f):
    T = json.load(open(f)); ds = [f"{r['ym']}-{r['day']:02d}" for r in T["rows"]]
    return len(T["rows"]), (max(ds) if ds else None), "가장 최근 거래일"
SOURCES = {
    "permit": ("건축인허가(공사 필지·건물 이력)", "fetch_permit.py", "data/raw/permit.json", _permit),
    "license": ("업장 영업 상태(행안부 인허가)", "fetch_license.py", "data/raw/license.json", _license),
    "trade": ("실거래(국토부)", "fetch_trade.py", "data/raw/trade.json", _trade),
}

def run_source(sid):
    name, script, out, summarize = SOURCES[sid]
    fp = ROOT / out; bak = fp.with_suffix(".prev"); prev = summarize(fp)[0] if fp.exists() else None
    if fp.exists(): shutil.copy2(fp, bak)
    n = [0]; o_get, o_open = requests.get, urllib.request.urlopen
    def g(*a, **k): n[0] += 1; return o_get(*a, **k)
    def u(*a, **k): n[0] += 1; return o_open(*a, **k)
    requests.get, urllib.request.urlopen = g, u
    t0, err = time.time(), None
    try:
        sys.argv = [script]; runpy.run_path(str(SCR / script), run_name="__main__")
    except KeyboardInterrupt: raise                  # 사람이 멈춘 것은 다음 자료·빌드로 넘어가지 않고 그대로 멈춘다
    except BaseException as e:                       # SystemExit 포함. 메시지는 키가 섞일 수 있어 종류만 남긴다
        err = type(e).__name__
    finally:
        requests.get, urllib.request.urlopen = o_get, o_open
    if err is None and fp.exists():                  # 수집 스크립트가 일부만 받고도 끝까지 가는 경우를 잡는다(업장 상태 수집이 서비스별 오류를 삼킨 적이 있음)
        rows_now, bad = summarize(fp)[0], 0
        if sid == "license": bad = sum(1 for v in json.load(open(fp)).values() if v.get("error"))
        if bad: err = f"일부 업종 수집 실패({bad}개)"
        elif prev and rows_now < prev * 0.8: err = f"행 수가 크게 줄어듦({prev}→{rows_now})"
    if err and bak.exists(): shutil.copy2(bak, fp)   # 실패하면 이전 파일로 되돌린다
    if bak.exists(): bak.unlink()
    rec = {"id": sid, "name": name, "ok": err is None, "calls": n[0], "sec": round(time.time() - t0), "error": err, "rows_prev": prev}
    rows, date, label = summarize(fp) if fp.exists() else (None, None, "자료 없음")   # 한 번도 성공 못 한 자료가 또 실패해도 보고서는 남긴다
    rec.update(rows=rows, data_date=date, date_label=label)
    return rec

def build():
    t0, ok = time.time(), True
    for s in ("merge_buildings", "make_city_zone", "build_scene"):
        r = subprocess.run([sys.executable, "-W", "ignore", str(SCR / f"{s}.py")], cwd=ROOT, capture_output=True, text=True)
        if r.returncode: ok = False; print(s, "실패:", r.stderr[-300:]); break
    return {"ok": ok, "sec": round(time.time() - t0)}

if __name__ == "__main__":
    args = sys.argv[1:]
    only = args[args.index("--only") + 1].split(",") if "--only" in args else list(SOURCES)
    now = datetime.datetime.now(KST)
    jp = ROOT / "web/data/refresh.json"
    old = json.load(open(jp)) if jp.exists() else {"sources": {}}
    res = [run_source(s) for s in only]
    srcs = dict(old.get("sources", {}))
    for r in res:                                      # 성공하면 갱신 시각을 새로 적고, 실패하면 이전 성공 시각을 그대로 둔다
        prev = srcs.get(r["id"], {})
        srcs[r["id"]] = {**r, "last_ok": now.strftime("%Y-%m-%d %H:%M") if r["ok"] else prev.get("last_ok")}
    b = None if "--no-build" in args else build()
    out = {"run": now.strftime("%Y-%m-%d %H:%M"), "build": b, "sources": srcs}
    jp.parent.mkdir(parents=True, exist_ok=True); save_json(jp, out, indent=1)
    warn = []
    for sid, s in srcs.items():
        lo = s.get("last_ok")
        age = (now.date() - datetime.date.fromisoformat(lo[:10])).days if lo else None
        if lo is None or age > STALE_DAYS: warn.append(f"{s['name']}: " + ("한 번도 성공 못 함" if lo is None else f"마지막 성공 {lo} ({age}일 전)"))
        if not s["ok"]: warn.append(f"{s['name']}: 이번 갱신 실패({s['error']}) — 이전 자료를 그대로 씀")
    if b and not b["ok"]: warn.append("화면 데이터 다시 만들기 실패 — 화면은 이전 데이터 그대로")
    L = [f"# 자료 갱신 보고서", "", f"마지막 실행: {out['run']} KST · 화면 다시 만들기: " + ("건너뜀" if b is None else ("성공" if b["ok"] else "실패") + f" ({b['sec']}초)"), "",
         "| 자료 | 결과 | 호출 | 소요 | 행 수(이전→지금) | 자료 기준일 | 마지막 성공 |", "|---|---|---|---|---|---|---|"]
    for sid, s in srcs.items():
        L.append(f"| {s['name']} | {'성공' if s['ok'] else '실패'} | {s['calls']}건 | {s['sec']}초 | {s.get('rows_prev', '-')}→{s['rows']} | {s['data_date'] or '-'} ({s['date_label']}) | {s['last_ok'] or '-'} |")
    L += ["", "## 경고", ""] + ([f"- {w}" for w in warn] or ["- 없음"]) + ["", f"경고 기준: 마지막 성공이 {STALE_DAYS}일보다 오래되면 알린다. 화면의 '자료 갱신일'은 `web/data/refresh.json`을 읽는다."]
    (ROOT / "docs/refresh-report.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print("\n".join(L))
