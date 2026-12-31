"""지금은 없는 건물 가려내기. 왜: 지도에서 아파트 단지·공원 안에 실제로 없는 집과 창고가 보였다. GIS건물통합정보에는 헐린 건물의
외곽선이 철거 표시 없이 남아 있는데, 단지가 들어서며 필지가 하나로 합쳐져 그 옛 외곽선이 단지의 주소·실거래·업장까지 물려받아
"자료가 있는 건물"처럼 보였기 때문이다. 필지 전체에 붙는 주소·실거래·업장은 그 건물이 있다는 근거로 치지 않는다.
merge_buildings.py 가 대장·주소를 붙이기 전에 부른다. 그래야 옛 외곽선이 진짜 건물의 대장·업장을 가로채지 못하고, 자료를 새로 받아도 되살아나지 않는다.

기준: 통합정보 외곽선인데 국가기본도(국토지리정보원)와 OSM 어디에도 그 자리에 건물이 없으면 의심한다. 그중
  뺀다   ① 자기 대장 날짜가 있는데 그 필지의 지금 대장에 그 날짜의 건물이 없다(대장이 말소됨)
         ② 자기 대장이 없고, 그 필지의 지금 대장에도 크기가 맞는 옛 건물이 없다. 아파트 단지 필지는 경비실 같은 작은 대장과 우연히 크기가 맞을 수 있어 크기를 보지 않는다
         ③ 필지 대장이 모두 2020년 이후인데(새 단지) 국가기본도에 없고, 자기 날짜가 그보다 이르거나, 200㎡ 이상이 대장과 안 맞는다
            (예: 음성아이파크 자리의 1999년 공장 — 2026-12-02 사용자 확인)
         ④ 아파트 단지 안의 '무벽건물'(정자·자전거 보관대·주차장 입구 지붕). 벽 없는 지붕인데 창문 달린 상자 집으로 그려졌다
  남긴다 그 밖(지금 대장에 맞는 건물이 있거나, 대장이 없는 필지) → 확실하지 않으므로 빼지 않고 data/raw/ghosts.json 의 unsure 에 적는다
"""
from shapely.affinity import scale
from shapely.ops import unary_union
from shapely.strtree import STRtree

SHIFT = 2.0        # m. 두 지도 사이 외곽선 어긋남을 봐주는 여유. 근거 없음(넉넉할수록 덜 뺀다)
COVER = 0.2        # 겹친 면적이 이보다 작으면 그 자리에 건물이 없다고 본다. 근거 없음
COVER_APT = 0.6    # 아파트 단지 안 기준. 헐린 옛 건물이 새 동과 우연히 걸친 것은 0.20~0.59, 오래된 단지의 진짜 동은 0.90 이상(2026-12-31 측정)
NEW_FROM = "20200101"; BIG = 200   # ③ 의 새 단지 기준일과 큰 외곽선(㎡). 이보다 작으면 경비실·창고일 수 있어 둔다
NO_INFO_UNTIL = "20120101"   # 통합정보에서 층수·용도·날짜가 모두 빈 외곽선은 2011년에 한꺼번에 등록된 옛 건물이다(PROGRESS v3.22). 그 뒤에 지은 건물의 대장과는 크기가 맞아도 같은 건물이 아니다
CANOPY = "BDC005"  # 국가기본도 건물 구분(buld_se) 무벽건물. 설명서의 번호(BDK005)와 앞 글자가 달라 층수·면적으로 맞춰 본 것(2026-12-31)
FIT = (0.6, 1.6)   # 대장 건축면적 ÷ 외곽선 면적. merge_buildings 의 '건축면적 근사' 짝짓기와 같은 범위


class Seen:
    """다른 지도(국가기본도·OSM)에 그 자리 건물이 있는지 본다. 왜: 헐린 건물은 새로 그린 지도에서 먼저 사라진다."""
    def __init__(self, geoms, kx, ky):
        self.m = lambda g: scale(g, kx, ky, origin=(0, 0))          # 경위도 → m (겹친 비율과 여유만 재므로 원점은 상관없다)
        self.g = [self.m(g).buffer(SHIFT) for g in geoms]
        self.t = STRtree(self.g)

    def cover(self, geom):
        g = self.m(geom)
        hit = [self.g[i] for i in self.t.query(g)]
        return unary_union(hit).intersection(g).area / g.area if hit else 0.0


def is_apt(items):
    return any(it["main"] == "공동주택" and "아파트" in it["detail"] for it in items)


def is_canopy(se, items):
    """아파트 단지 안의 벽 없는 지붕인가. 단지 밖의 것(공장 사이 지붕·농가 헛간)은 크고 실물로 쓰여 그대로 둔다."""
    return se == CANOPY and is_apt(items)


def judge(gisdate, has_own, size, items, cover, in_ngii):
    """통합정보 외곽선 하나를 판정한다 → (뺄까, 까닭). 의심할 것이 없으면 까닭이 None. items = 그 필지의 지금 건축물대장."""
    fits = any(FIT[0] < float(it["arch"] or 0) / max(size, 1) < FIT[1] for it in items)
    first = min((it["approved"] for it in items if len(it["approved"] or "") == 8), default="")
    if first >= NEW_FROM and not in_ngii and (gisdate < first if gisdate else (not fits and size >= BIG)): return True, "새 단지 전 옛 건물"
    if cover >= (COVER_APT if is_apt(items) else COVER): return False, None
    if not items: return False, "대장 없는 필지"
    if gisdate:
        return (False, "지금 대장에 같은 날짜 건물 있음") if any(it["approved"] == gisdate for it in items) else (True, "대장 말소")
    if not has_own: fits = any(FIT[0] < float(it["arch"] or 0) / max(size, 1) < FIT[1] for it in items if (it["approved"] or "") < NO_INFO_UNTIL)
    if has_own: return (False, "지금 대장에 크기 맞는 건물 있음") if fits else (True, "대장 말소")
    if is_apt(items): return True, "아파트 단지 안 근거 없음"
    return (False, "지금 대장에 크기 맞는 건물 있음") if fits else (True, "근거 없음")
