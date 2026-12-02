"""바닥 칠하기 도구(paint_ground.Painter)와 나무 좌표 변환을 준비한다. 왜: 바닥 그림과 나무 위치는 조각마다 칠하면서 만들어지므로 조각 저장(tiles.write) 전에 준비해 둔다.
입력·출력은 build_scene.py 가 만든 ctx 에서 읽고 쓴다(각 함수 첫 줄이 읽는 것, 끝 줄이 내놓는 것).
"""
import geo
import paint_ground
from common import *


def run(ctx):
    """바닥 칠하기 준비"""
    D, IH, IW, W, ZN, elev = ctx.D, ctx.IH, ctx.IW, ctx.W, ctx.ZN, ctx.elev
    painter = paint_ground.Painter(IW, IH, ZN, ctx.roadnet)
    tree_xyz = lambda px, py, k: [px * geo.RES - W / 2, elev(px * geo.RES - W / 2, D / 2 - py * geo.RES), py * geo.RES - D / 2, k]   # 정사영상 px → [x, 고도, z, 종류]
    ctx.painter = painter; ctx.tree_xyz = tree_xyz
