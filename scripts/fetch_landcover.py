"""지적도(지목), 도로 중심선(차로수), 도시계획 공원·녹지, 도로명주소 도로구간(도로 모양·폭)을 받아 data/raw/ 에 저장."""
import json
import wfs
from common import *

for name, layer, keyf in [("parcels", "lp_pa_cbnd_bubun", "pnu"),
                          ("roads", "lt_l_moctlink", "link_id"),
                          ("parks", "lt_c_upisuq153", "present_sn"),
                          # 도로구간: 관리번호(rds_man_no)가 군마다 따로 매겨져 겹치므로 시군구코드·첫 좌표까지 묶어 키로 쓴다 (번호만 쓰면 167개가 빠짐)
                          ("streets", "lt_l_sprd", lambda f: (f["properties"]["sig_cd"], f["properties"]["rds_man_no"], tuple(f["geometry"]["coordinates"][0][0])))]:
    fs = wfs.fetch(layer, keyf)
    save_json(ROOT / f"data/raw/{name}.geojson", {"type": "FeatureCollection", "features": fs})
    print(name, len(fs))
