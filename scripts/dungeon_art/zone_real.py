"""네온도시와 같은 800 m 구역 안의 실제 건물 외곽선·높이를 뽑는다 → out/zone_real.json (시안용)

왜: 사용자 2026-12-22 "네온도시는 현실과 완전 다르자나" — 실제 건물 자리에 네온 옷만 입히면 어떻게 보이는지 견주려고.
    상호·주소는 가져오지 않는다(CTY-02). 입력은 ./scripts/get_site_data.sh 로 받은 web/data/tiles.
"""
import glob, json, math, os
from pathlib import Path
from zone_plan import LON0, LAT0, CX, CY, HALF
ROOT = Path(__file__).resolve().parents[2]
idx = json.load(open(ROOT / "web/data/tiles/index.json")); lon, lat = idx["origin"]          # 왼쪽 위(북서) 모서리의 경위도
kx, ky = idx["width"] / 0.036, idx["depth"] / 0.030          # 지도 영역의 경도·위도 폭(scripts/common.py LON_MIN~LAT_MAX)
ex = (LON0 - lon) * kx - idx["width"] / 2 + CX; ny = (LAT0 - lat) * ky + idx["depth"] / 2 + CY      # 지도 원점은 영역 한가운데(+x 동, +y 북. 화면에서만 -Z 가 북쪽)
out, seen = [], set()
for f in sorted(glob.glob(str(ROOT / "web/data/tiles/t_*.json"))):
    for b in json.load(open(f))["buildings"]:
        if b["id"] in seen: continue
        seen.add(b["id"])
        for p in b["polys"]:
            r = [(round(x - ex, 2), round(y - ny, 2)) for x, y in p[0]]
            if all(abs(x) < HALF - 2 and abs(y) < HALF - 2 for x, y in r): out.append({"ring": r, "h": b["h"]})
dst = Path(os.environ.get("NV_OUT") or Path(__file__).parent / "out") / "zone_real.json"
json.dump(out, open(dst, "w")); print("실제 건물", len(out), dst)
