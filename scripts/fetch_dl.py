"""V-World '공간정보 다운로드'의 CC BY 파일을 수집 영역으로 잘라 data/raw 에 저장한다.
왜: V-World 오픈API 로 받은 데이터는 이용약관 제19조상 무단 저장할 수 없지만, 다운로드 서비스에서 개별 라이선스가
표시된 자료는 그 라이선스를 따른다. 건물·지적·도로·경계 파일은 'CC BY'(출처 표시)라 저장·가공·공개할 수 있다(docs/vworld-free.md).
바뀌는 정보: data/raw/vworld_dl/ 에 사람이 V-World 에 로그인해 받은 zip(충청북도판). 새 판을 받아 넣고 다시 돌리면 된다.
받을 파일(데이터셋 → 파일 이름 앞부분):
  GIS건물통합정보(국가중점, 충청북도 전체데이터) → AL_D010_43_*.zip
  국가기본도_건물(오픈마켓)                     → 국가기본도_건물_충북.zip
  연속지적도형정보(국가중점, 충청북도 전체데이터) → AL_D002_43_*.zip
  국가기본도_차도중심선(오픈마켓)                 → 국가기본도_차도중심선_충북.zip
  국가기본도_읍면동구역경계(오픈마켓)             → 국가기본도_읍면동구역경계_충북.zip
  (토지이음) (도시계획)시설정보 SHP 전국판 → 충북 KLIP_003_*_43000.zip 을 data/raw/upis_dl/x/43/ 에 풀어 둔다 (V-World 아님, 제한 없음)
산출: bldginfo.geojson(예전 V-World WFS lt_c_bldginfo 와 같은 칸 이름), ngii_buildings.geojson,
      parcels.geojson(예전 WFS lp_pa_cbnd_bubun 과 같은 칸: pnu·jibun '248-1 대'·emd_nm·li_nm·addr),
      ngii_roads.geojson(차도중심선 조각: 차로 수·도로 폭·도로 구분), parks.geojson(도시계획 광장·공원·녹지), zones.geojson(생활권 맹동면·덕산읍 경계)
"""
import glob, json, pathlib, re, zipfile
import shapefile
from pyproj import Transformer
from common import *

DL = ROOT / "data/raw/vworld_dl"


def shp_of(pattern):
    """zip 이름(glob)에 맞는 가장 최근 파일을 풀어 .shp 경로를 돌려준다. 압축 안 한 이름은 cp949(한글 윈도우) 로 되어 있다."""
    zs = sorted(DL.glob(pattern))
    if not zs: raise SystemExit(f"다운로드 파일이 없습니다: data/raw/vworld_dl/{pattern} (docs/vworld-free.md 의 '받을 파일' 참고)")
    z = zs[-1]; out = DL / "x" / z.stem
    if not out.exists():
        with zipfile.ZipFile(z) as f:
            for m in f.infolist():
                try: name = m.filename.encode("cp437").decode("cp949")
                except (UnicodeEncodeError, UnicodeDecodeError): name = m.filename
                p = out / name; p.parent.mkdir(parents=True, exist_ok=True)
                if not m.is_dir(): p.write_bytes(f.read(m))
    shps = sorted(out.rglob("*.shp"))
    if not shps: raise SystemExit(f"{z.name} 안에 .shp 가 없습니다")
    return shps, z.name


def epsg_of(shp):
    """.prj 글자로 좌표계를 고른다. 국가중점데이터는 중부원점(5186), 국가기본도는 UTM-K(5179)."""
    prj = pathlib.Path(shp).with_suffix(".prj").read_text(errors="ignore")
    if "Central_Belt_2010" in prj or "Central Belt 2010" in prj: return 5186
    if "Unified" in prj or "UTM-K" in prj: return 5179
    if "Korean 1985" in prj and "Modified Central Belt" in prj: return 5174   # 토지이음 도시계획 파일(옛 베셀 좌표). .prj 글자에는 TOWGS84 가 없어 EPSG 번호로 바꿔야 수백 m 어긋나지 않는다
    raise SystemExit(f"좌표계를 모릅니다: {shp}")


def read(pattern, boxes=None):
    """수집 상자(BOXES) 중 하나라도 걸치는 도형만 경위도 GeoJSON Feature 로 읽는다. pattern 이 .shp 로 끝나면 data/raw 아래 풀린 파일 경로(glob)."""
    if pattern.endswith(".shp"):
        shps = sorted((ROOT / "data/raw").glob(pattern)); name = pattern
        if not shps: raise SystemExit(f"파일이 없습니다: data/raw/{pattern} (docs/vworld-free.md 의 '받을 파일' 참고)")
    else:
        shps, name = shp_of(pattern)
    feats = []
    for shp in shps:
        epsg = epsg_of(shp)
        to = Transformer.from_crs(f"EPSG:{epsg}", "EPSG:4326", always_xy=True)
        fr = Transformer.from_crs("EPSG:4326", f"EPSG:{epsg}", always_xy=True)
        nb = []
        for lo0, la0, lo1, la1 in (boxes or BOXES):
            xs, ys = zip(*[fr.transform(x, y) for x in (lo0, lo1) for y in (la0, la1)])
            nb.append((min(xs), min(ys), max(xs), max(ys)))
        r = shapefile.Reader(str(shp), encoding="cp949", encodingErrors="replace")
        names = [f[0] for f in r.fields[1:]]
        for sr in r.iterShapeRecords():
            if sr.shape.shapeType == 0: continue
            b = sr.shape.bbox
            if not any(b[2] >= x0 and b[0] <= x1 and b[3] >= y0 and b[1] <= y1 for x0, y0, x1, y1 in nb): continue
            g = sr.shape.__geo_interface__
            def tr(c): return [tr(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(v, 7) for v in to.transform(c[0], c[1])]
            feats.append({"type": "Feature", "geometry": {"type": g["type"], "coordinates": tr(g["coordinates"])},
                          "properties": dict(zip(names, sr.record))})
    print(f"{name}: {len(feats)}개")
    return feats


def txt(v):
    """날짜 칸은 date 로 읽히므로 'YYYY-MM-DD' 글자로, 빈 값은 None."""
    v = str(v).strip() if v not in (None, "") else ""
    return v or None


def num(v):
    try: return float(v)
    except (TypeError, ValueError): return 0.0


def buildings():
    # GIS건물통합정보: 칸 이름은 국가중점데이터 컬럼정의서(AL_D010). 예전 WFS 결과와 같은 이름으로 바꿔 merge_buildings 가 그대로 읽게 한다
    out = []
    for f in read("AL_D010_43_*.zip"):
        p = f["properties"]
        out.append({"type": "Feature", "geometry": f["geometry"], "properties": {
            "ufid": p["A1"], "pnu": p["A2"], "bld_nm": (p["A24"] or "").strip() or None, "dong_nm": (p["A25"] or "").strip() or None,
            "grnd_flr": int(num(p["A26"])), "ugrnd_flr": int(num(p["A27"])), "height": num(p["A16"]),
            "archarea": num(p["A12"]), "totalarea": num(p["A14"]), "usability": txt(p["A8"]), "use_nm": txt(p["A9"]),
            "strct": txt(p["A11"]), "useapr_day": txt(p["A13"]), "base_day": txt(p["A22"])}})
    save_json(ROOT / "data/raw/bldginfo.geojson", {"type": "FeatureCollection", "features": out})
    # 국가기본도 건물: 건물통합정보에 없는 동을 채우고 이름(buld_nm)을 준다. 층수 칸(bflr_co)은 아파트도 1로 적힌 경우가 많아 2 이상만 쓴다
    out = []
    for f in read("국가기본도_건물_*.zip"):
        p = f["properties"]
        fl = int(num(p.get("bflr_co")))
        out.append({"type": "Feature", "geometry": f["geometry"], "properties": {
            "nf_id": p.get("nf_id"), "pnu": p.get("pnu_no") or "", "name": (p.get("buld_nm") or "").strip(), "floors": fl if fl >= 2 else None,
            "se": p.get("buld_se") or ""}})   # 건물 구분: 벽 없는 지붕(무벽건물)을 가려내는 데 쓴다(ghosts.py)
    save_json(ROOT / "data/raw/ngii_buildings.geojson", {"type": "FeatureCollection", "features": out})


def parcels():
    # 연속지적도: A1 PNU, A3 법정동명('충청북도 진천군 덕산읍 두촌리'), A4 지번('248-1'), A5 지번+지목('248-1대')
    out = []
    for f in read("AL_D002_43_*.zip"):
        p = f["properties"]
        dong = (p["A3"] or "").split(); jb = (p["A4"] or "").strip()
        if (p["A1"] or " " * 11)[10] == "2" and not jb.startswith("산"): jb = "산" + jb   # 임야(산) 지번: PNU 11번째 자리가 2. A4 에는 "산"이 없다
        jm = re.sub(r"^[\d\-산\s]+", "", p["A5"] or "").strip()
        emd = next((w for w in dong if re.search(r"[읍면동]$", w)), ""); li = dong[-1] if dong and dong[-1].endswith("리") else ""
        out.append({"type": "Feature", "geometry": f["geometry"], "properties": {
            "pnu": p["A1"], "jibun": f"{jb} {jm}".strip(), "emd_nm": emd, "li_nm": li, "addr": f"{p['A3']} {jb}".strip(), "base_day": txt(p["A6"])}})
    save_json(ROOT / "data/raw/parcels.geojson", {"type": "FeatureCollection", "features": out})


def parks():
    # 도시계획시설 공간시설(광장·공원·녹지): 토지이음 데이터개방 「(도시계획)시설정보」 SHP 전국판(공공데이터포털 15047835, 이용허락범위 제한 없음)
    # 에서 충북(KLIP_003_*_43000.zip) 을 풀어 data/raw/upis_dl/x/43/ 에 둔다. 예전 V-World WFS lt_c_upisuq153 과 같은 자료·같은 칸 이름이다.
    out = []
    for f in read("upis_dl/x/43/KLIP_C_UQ153.shp"):
        p = f["properties"]
        out.append({"type": "Feature", "geometry": f["geometry"], "properties": {"present_sn": p["present_sn"], "dgm_nm": (p["dgm_nm"] or "").strip()}})
    save_json(ROOT / "data/raw/parks.geojson", {"type": "FeatureCollection", "features": out})


def zones():
    # 생활권 읍면(맹동면·덕산읍) 경계 → zones.geojson. 예전 V-World WFS lt_c_ademd 대신 국가기본도_읍면동구역경계(CC BY).
    # zones.py·make_city_zone.py 가 '구역 안 것만 남기는' 기준으로 쓴다. 칸 이름은 예전 것(emd_kor_nm·full_nm)에 맞춘다
    SIG = {"43750": "충청북도 진천군", "43770": "충청북도 음성군"}
    out = []
    for f in read("국가기본도_읍면동구역경계_*.zip", [LIFE_BOX]):
        p = f["properties"]; nm = (p.get("adzone_nm") or "").strip()
        if nm in ("맹동면", "덕산읍") and str(p.get("leglcd_se", ""))[:5] in SIG:
            out.append({"type": "Feature", "geometry": f["geometry"], "properties": {
                "emd_cd": str(p["leglcd_se"])[:8], "emd_kor_nm": nm, "full_nm": f"{SIG[str(p['leglcd_se'])[:5]]} {nm}"}})
    assert len(out) == 2, [f["properties"]["full_nm"] for f in out]
    save_json(ROOT / "data/raw/zones.geojson", {"type": "FeatureCollection", "features": out})


def roads():
    # 차도중심선: 왕복 도로도 한 줄이고 cartrk_co 는 전체 차로 수, road_bt 는 전체 도로 폭(m). 예전 도로명주소 도로구간 폭과 거의 같다
    # (혁신도시에서 10↔10·15↔15·20↔20m, 2026-12-02 확인). 30~40m 조각 단위라 이어 붙이기는 scene/roadnet.py 가 한다.
    # road_se 는 도로 구분 코드: RDC014 는 폭 1.5m 줄(자전거도로로 보임), RDC011 은 나들목 연결로로 보인다(코드표 미확인 — 폭으로도 거른다)
    out = []
    for f in read("국가기본도_차도중심선_*.zip"):
        p = f["properties"]
        out.append({"type": "Feature", "geometry": f["geometry"], "properties": {
            "lanes": int(num(p.get("cartrk_co"))), "bt": num(p.get("road_bt")), "se": p.get("road_se") or "", "name": (p.get("road_nm") or "").strip()}})
    save_json(ROOT / "data/raw/ngii_roads.geojson", {"type": "FeatureCollection", "features": out})


def bridges():
    # 육교: 연속수치지형도 「육교」(V-World 다운로드 dsId 30220, 국토지리정보원, CC BY, 전국 면 SHP). 예전 V-World 장소검색 '육교'(fetch_bridges.py, 오픈API —
    # 약관상 저장 불가)를 대신한다(2026-12-03, 사용자 V-World 로그인 후 받음). 혁신도시 보도육교 5곳(연미·교연1·2·대하·중앙)이 예전 위치와 1~5m 안에서 맞았다.
    # 칸: NAME 이름(비면 '육교'), LENG 길이·WIDT 폭·HEIG 높이(m). 위치는 면의 가운데 점 — scene/bridges.py 가 그 점에서 길을 가로지르는 모양을 만든다.
    out = []
    for f in read("연속수치지형도_육교*.zip"):
        g, p = f["geometry"], f["properties"]
        ring = g["coordinates"][0] if g["type"] == "Polygon" else g["coordinates"][0][0]
        lon, lat = sum(x for x, _ in ring) / len(ring), sum(y for _, y in ring) / len(ring)
        out.append({"name": txt(p.get("NAME")) or "육교", "lon": round(lon, 7), "lat": round(lat, 7),
                    "len": num(p.get("LENG")), "w": num(p.get("WIDT")), "h": num(p.get("HEIG"))})
    save_json(ROOT / "data/raw/bridges.json", out)


if __name__ == "__main__":
    buildings()
    parcels()
    roads()
    parks()
    zones()
    bridges()
