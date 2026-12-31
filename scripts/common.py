import json, os, pathlib, re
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

# 건물 이름에서 개인 이름 빼기. 왜: 건축물대장·건축인허가의 건물 이름에는 "아무개씨 단독주택", "단독주택 (아무개)"처럼 집주인 실명이 적힌 것이 있어,
# 그대로 두면 공개 지도에서 누가 어느 집에 사는지 검색된다(docs/dev-process.md '개인 이름은 저장하지 않는다'). 이름만 빼고 용도는 남긴다.
# 사전 없이 글자 모양으로 가리므로 완전하지 않다: 자료를 새로 받으면 scripts/qa/person_names.py 가 남은 후보를 찾는다.
SURNAME = "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용"
_USE = r"(?:단독주택|다가구|주택|근생|근린|일반음식점|농기계|농가|창고|축사|공장|사무소|상가|관리사)"
_NOT_PERSON = r"(?!민원실|기계실|전기실|관리실|주차장|소매점|정비소|고물상|연구소|기숙사)"
_PERSON = [re.compile(rf"[가-힣]{{2,4}}(?:\s*,\s*[가-힣]{{2,4}})*\s*(?:씨|님|氏)\s*(?={_USE})"),        # 아무개씨 단독주택
           re.compile(rf"(?<=[가-힣])\s*\({_NOT_PERSON}[{SURNAME}][가-힣]{{2}}(?:씨|님)?\)"),            # 단독주택 (아무개)
           re.compile(rf"^[{SURNAME}][가-힣](?!리)[가-힣](?:\s+(?={_USE})|(?=관리사))")]                             # 아무개 단독주택 (마산리 창고는 땅 이름)
def hide_person(name):
    for rx in _PERSON: name = rx.sub("", name or "")
    return name.strip()
