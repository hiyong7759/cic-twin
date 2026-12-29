"""게임이 읽는 적 모델을 gzip 으로 싸서 web/dungeon/assets/cast/*.glb.gz 로 둔다.
존재 이유: 자라는 적은 다섯 단계와 변신 동작까지 한 파일에 들어 있어 그대로 주면 첫 화면이 늦다. 싸면 1/4 안팎이라 전에 쓰던 적보다도 작다. 푸는 일은 브라우저가 한다(city.js 의 take).
원본은 preview/cast/*.glb 하나뿐이고, 적을 다시 만들면 이것도 다시 돌린다.
사용: python3 scripts/dungeon_art/pack_cast.py [--check]   (--check = 싼 것이 원본과 같은지만 본다)
"""
import gzip, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC, DST = ROOT / "scripts/dungeon_art/preview/cast", ROOT / "web/dungeon/assets/cast"
USED = ["glyph", "chain", "pond", "rush", "giant", "dragon", "furnace"]   # view.js 의 CAST_OF·BOSS_OF 와 짝

bad = []
for n in USED:
    raw, out = (SRC / f"mob_g_{n}.glb").read_bytes(), DST / f"mob_g_{n}.glb.gz"
    if "--check" in sys.argv:
        if not out.exists() or gzip.decompress(out.read_bytes()) != raw: bad.append(out.name)
    else:
        out.write_bytes(gzip.compress(raw, 9, mtime=0)); print(out.name, len(raw) // 1024, "→", out.stat().st_size // 1024, "KB")
if bad: sys.exit(f"적 모델이 원본과 다릅니다: {bad} — python3 scripts/dungeon_art/pack_cast.py 를 돌리세요")
