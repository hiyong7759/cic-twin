"""러너 렌더를 사용자 캐릭터 시트 옆에 나란히 붙인 비교 그림을 만든다(시스템 python3 + Pillow).

왜: 사용자가 "비교는 하는 거냐"고 물었다(2026-12-13). 말로만 비교했다고 하지 않고, 시트와 내 렌더를 한 장에 놓고 눈으로 대 보게 한다.
    시트는 사용자 저작물이고 이 저장소는 공개라 시트가 들어간 비교 그림은 out/ 에만 만든다(커밋하지 않는다).
사용: python3 -I compose_runner_compare.py <시트.png> <출력.png> [parts]   (parts = 파츠 전체 시트)
"""
import sys, os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
sheet_path, dst = sys.argv[1], sys.argv[2]
H = 760


def fit(im, h=H):
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)


sheet = Image.open(sheet_path).convert("RGB")
# 시트(턴어라운드, 1536x1024)의 여자 앞·옆·뒤 세 그림 부분
crop = sheet.crop((60, 0, 760, 680)) if sheet.size == (1536, 1024) and len(sys.argv) > 3 else sheet.crop((20, 70, 555, 985))     # 세 번째 인자가 있으면 '파츠 전체' 시트의 여자 앞·옆·뒤
top = fit(crop)
mine = [Image.open(os.path.join(OUT, f"render_runner_{n}.png")).convert("RGB") for n in ("ref_front", "ref_side", "ref_back")]
# 렌더 가운데만 잘라(위아래 빈 곳 제거) 높이를 맞춘다
mine = [fit(m.crop((int(m.width * .08), int(m.height * .02), int(m.width * .92), int(m.height * .99)))) for m in mine]
bot_w = sum(m.width for m in mine)
W = max(top.width, bot_w)
c = Image.new("RGB", (W, H * 2 + 70), (16, 12, 30))
d = ImageDraw.Draw(c)
d.text((10, 6), "REFERENCE (user sheet)", fill=(25, 240, 255))
c.paste(top, (0, 30))
d.text((10, H + 40), "MINE (Blender render: front / side / back)", fill=(255, 43, 214))
x = 0
for m in mine:
    c.paste(m, (x, H + 64)); x += m.width
c.save(dst)
print("saved", dst, c.size)
