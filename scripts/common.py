import json, os, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
# 원점 상자 (경도, 위도) — ① 단계까지의 범위. 로컬 좌표 원점·정사영상 픽셀 격자의 기준이라 범위를 넓혀도 바꾸지 않는다 (geo.py)
LON_MIN, LON_MAX = 127.522, 127.558
LAT_MIN, LAT_MAX = 36.895, 36.925

# ---- 범위 확장 ②: 구역(zones.py)을 덮는 수집 상자들 ----
# 생활권(맹동면+덕산읍)을 감싸는 상자 + 나들목 4곳 반경 IC_R(m). 수집 스크립트는 상자마다 받아 키로 합친다 (cells()).
LIFE_BOX = (127.4716, 36.862, 127.5931, 36.9562)             # (lon0, lat0, lon1, lat1)
IC_R = 1000
ICS = {"진천IC": (127.4785, 36.872), "대소JC": (127.4722, 36.941), "북진천IC": (127.4511, 36.9447), "금왕꽃동네IC": (127.5525, 36.9545)}
def _ic_box(lon, lat, r=IC_R * 1.05):
    import math
    dlon, dlat = r / (111320 * math.cos(math.radians(lat))), r / 110574
    return (lon - dlon, lat - dlat, lon + dlon, lat + dlat)
BOXES = [LIFE_BOX] + [_ic_box(*c) for c in ICS.values()]
EXT_BOX = (min(b[0] for b in BOXES), min(b[1] for b in BOXES), max(b[2] for b in BOXES), max(b[3] for b in BOXES))   # 전체를 감싸는 상자 (고도 격자용)

def cells(size_km=1.5, boxes=None):
    """수집 상자들을 한 변 약 size_km 칸으로 쪼갠 (lon0, lat0, lon1, lat1) 목록. API 한 번에 받는 양을 제한하려는 용도."""
    import math
    out = []
    for lo0, la0, lo1, la1 in (boxes or BOXES):
        nx = max(1, math.ceil((lo1 - lo0) * 88900 / (size_km * 1000))); ny = max(1, math.ceil((la1 - la0) * 111300 / (size_km * 1000)))
        for i in range(nx):
            for j in range(ny):
                out.append((lo0 + (lo1 - lo0) * i / nx, la0 + (la1 - la0) * j / ny, lo0 + (lo1 - lo0) * (i + 1) / nx, la0 + (la1 - la0) * (j + 1) / ny))
    return out

def load_env():
    env = {}
    for line in (ROOT / ".env").read_text().splitlines():
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip()
    return env


def data_go_key():
    """공공데이터포털(data.go.kr) 인증키. 포털이 주는 인코딩된 키(%2B 등)도 그대로 쓸 수 있게 풀어 돌려준다."""
    import urllib.parse
    k = load_env().get("DATA_GO_KR_KEY", "")
    if not k: raise SystemExit("DATA_GO_KR_KEY 없음 — ./setup-key.sh 로 .env 에 입력")
    return urllib.parse.unquote(k) if "%" in k else k


# 빌드나 수집이 도중에 끊겨도 화면 자료·캐시가 반쯤 쓴 파일로 깨지지 않게, 임시 파일에 다 쓴 뒤 한 번에 바꿔 끼운다.
def save_json(path, obj, **kw):
    path = pathlib.Path(path); tmp = path.with_name(path.name + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f: json.dump(obj, f, ensure_ascii=False, **kw)
    os.replace(tmp, path)


# 수집 스크립트가 오류로 멈출 때 requests 오류 글에는 요청 주소(serviceKey=·key=·경로 속 키)가 통째로 실린다.
# 터미널·로그·refresh 보고서로 키가 새지 않게 .env 의 값(그대로·URL 인코딩된 꼴)을 *** 로 가린다.
def hide_keys(text):
    import urllib.parse
    for v in load_env().values() if (ROOT / ".env").exists() else ():
        if len(v) < 8: continue                              # 짧은 값은 키가 아니다(일반 글자를 가리지 않게). 8 = 근거 없음
        for form in {v, urllib.parse.unquote(v), urllib.parse.quote(v, safe=""), urllib.parse.quote_plus(v)}:
            text = text.replace(form, "***")
    return text


# 어느 스크립트든 잡히지 않은 오류로 멈추면 그 글을 hide_keys 로 가린 뒤 찍는다 (common 을 불러 쓰는 모든 스크립트에 걸린다).
def _excepthook(tp, val, tb):
    import sys, traceback
    sys.stderr.write(hide_keys("".join(traceback.format_exception(tp, val, tb))))
import sys as _sys
_sys.excepthook = _excepthook
