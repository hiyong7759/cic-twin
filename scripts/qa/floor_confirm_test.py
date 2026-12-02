"""운영자 확인 층 반영 검사(biz_match.confirm_floors): 층 채움·출처·날짜, 이미 있는 층은 안 덮음, '없음'은 뺌, 못 찾은 기록은 셈, 같은 이름·업종 여럿에 걸리면 셈.
사용: .venv/bin/python scripts/qa/floor_confirm_test.py   (가짜 건물·업장과 임시 파일만 쓴다)"""
import json, os, pathlib, sys, tempfile
from types import SimpleNamespace
from collections import Counter
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from scene import biz_match

def z(n, c, f=None, fs=None): return {"n": n, "g": "음식", "c": c, "f": f, "s": "s", "a": "x", **({"fs": fs} if fs else {})}
out = [{"id": "gis1", "addr": "진천군 가상읍 예시로 1", "biz": [z("가", "한식"), z("나", "카페"), z("다", "분식", 3, "e"), z("라", "분식")]},
       {"id": "gis2", "addr": "", "biz": [z("마", "미용")]},
       {"id": "gis3", "addr": "진천군 가상읍 예시로 3", "biz": [z("바", "사무"), z("바", "사무")]}]
rec = lambda k, **kw: {"k": k, "n": "?", "a": "?", "at": "2026-11-26T15:00:00+09:00", **kw}
conf = {"items": [rec("진천군 가상읍 예시로 1|가|한식", f=2, gone=False), rec("진천군 가상읍 예시로 1|나|카페", f=None, gone=True),
                  rec("진천군 가상읍 예시로 1|다|분식", f=1, gone=False), rec("gis2|마|미용", f=-1, gone=False), rec("진천군 가상읍 예시로 3|바|사무", f=4, gone=False), rec("없는 주소|없|없", f=1, gone=False),
                  rec("진천군 가상읍 예시로 1|라|분식", f="<img src=x onerror=alert(1)>", gone=False), rec("x|y|z", f=0, gone=False), rec("x|y|z2", f=True, gone=False),
                  rec("x|y|z3", f=99, gone=False), {"k": "x|y|z4", "f": 1, "gone": False}, {"k": "x|y|z5", "f": 1, "gone": False, "at": "어제"}, "엉뚱한 값", {"gone": True}]}
with tempfile.TemporaryDirectory() as d:
    p = pathlib.Path(d) / "c.json"; p.write_text(json.dumps(conf))
    os.environ["FLOOR_CONFIRMED_FILE"] = str(p)
    ctx = SimpleNamespace(SRC={}, cnt=Counter(), out=out); biz_match.confirm_floors(ctx)
fails = []
def check(name, ok):
    print(("통과 " if ok else "실패 ") + name)
    if not ok: fails.append(name)
b1 = {z_["n"]: z_ for z_ in out[0]["biz"]}
check("층 없는 업장에 층·출처 u·확인일", b1["가"]["f"] == 2 and b1["가"]["fs"] == "u" and b1["가"]["fd"] == "2026-11-26")
check("'없음'은 지도에서 뺌", "나" not in b1 and ctx.cnt["운영자 확인: 없음으로 뺌"] == 1)
check("이미 층 있는 업장은 덮어쓰지 않고 다름을 셈", b1["다"]["f"] == 3 and b1["다"]["fs"] == "e" and ctx.cnt["운영자 확인과 다른 기존 층(덮어쓰지 않음)"] == 1)
check("기록 없는 업장은 그대로", b1["라"]["f"] is None)
check("형식이 어긋난 기록은 건너뛰고 셈(글자 층·0·불리언·범위 밖·날짜 없음·엉뚱한 값)", b1["라"].get("fs") is None and ctx.cnt["운영자 확인 기록 형식 어긋남(건너뜀)"] == 8)
check("주소 없는 건물은 건물 번호로 찾음, 지하 층", out[1]["biz"][0]["f"] == -1)
check("못 찾은 기록을 셈", ctx.cnt["운영자 확인 기록 중 업장 못 찾음"] == 1)
check("같은 이름·업종 업장 여럿에 걸린 기록을 셈", ctx.cnt["운영자 확인 기록이 같은 이름·업종 업장 여럿에 걸림(확인 필요)"] == 1)
check("출처 u: 이름·짧은 표시·최근 날짜·업장마다 다름", ctx.SRC["u"]["short"] == "확인" and ctx.SRC["u"]["d"] == "2026-11-26" and ctx.SRC["u"]["varies"] is True)
sys.exit(1 if fails else 0)
