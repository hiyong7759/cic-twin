"""던전 화면 검사가 함께 쓰는 토막 — 그래픽카드가 없는 컴퓨터(GitHub 자동 검사)에서도 제시간에 끝나게 한다.
존재 이유: 그래픽카드가 없으면 도시 한 장을 그리는 데 2~6초가 걸려, 컨트롤러 검사 하나가 39분을 쓰고 나머지 검사는 돌지도 못했다(2026-12-23).
  단추·창·게임 상태를 보는 검사는 매 장 3D 를 그릴 필요가 없으므로, 그런 컴퓨터에서만 3D 는 장소가 바뀔 때(도시 ↔ 싸움터) 한 장씩만 그린다. 화면의 글·창·지도·게임 계산은 그대로 매 장 돈다.
  걸어 다니며 자리·시점을 보는 검사(dungeon_view_test.py)는 그림 처리 프로그램이 새로 생기는지도 보므로 열 장에 한 장은 그린다(lite(10)).
  맥에서 돌리는 검사는 쓰지 않는다 — 거기서는 매 장 다 그린다.
사용: SOFT 가 참이면 page.add_init_script(LITE). 맥에서 흉내 내려면 QA_SOFT=1
"""
import os, sys

SOFT = sys.platform != "darwin" or bool(os.environ.get("QA_SOFT"))
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if SOFT else ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]
def lite(every=0):   # every: 몇 장에 한 번 3D 를 그릴지(0 = 장소가 바뀔 때만)
    return """(() => { const wait = setInterval(() => {
  const D = window.__dungeon, msg = document.querySelector('#msg'); if (!D || !msg?.hidden) return; clearInterval(wait);   // 불러오는 동안의 3D 준비는 그대로 한다
  const r = D.view.renderer, real = r.render; let place = null, draw = false, n = 0; const every = %d;
  const tick = () => { const now = D.state?.mode || 'title'; draw = now !== place || (every > 0 && ++n %% every === 0); place = now; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  r.render = (scene, cam) => { if (draw) return real.call(r, scene, cam); if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld(); if (!cam.parent && cam.matrixWorldAutoUpdate) cam.updateMatrixWorld(); };   // 자리 계산은 이름표·누르기가 쓰므로 그대로 둔다
}, 50); })()""" % every


LITE = lite()
