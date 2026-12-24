// 여는 동안의 안전망 — 무엇이 잘못돼 못 열 때 「도시를 짓는 중」에서 멈춰 있지 않고, 까닭과 할 일을 알려 준다(SCN-11).
// 왜: 자료나 코드 하나만 못 받아도, 3D 를 못 그리는 브라우저여도 막대가 영원히 돌았다(2026-12-24 점검에서 찾음).
// 본 코드(sim.js)가 못 와도 돌아야 하므로 import 없는 보통 스크립트로 가장 먼저 읽는다.
(() => {
  const box = () => document.getElementById("boot");
  let shown = false;
  function fail(gl) {
    const b = box(); if (!b || shown) return; shown = true; clearTimeout(slow);
    b.classList.add("bad"); b.querySelector("b").textContent = gl ? "3D 지도를 그릴 수 없어요" : "받다가 끊겼어요";
    const p = document.createElement("p"), k = document.createElement("button");
    p.textContent = gl ? "브라우저 설정에서 하드웨어(그래픽) 가속을 켜거나, 다른 브라우저로 열어 주세요." : "인터넷 연결을 확인하고 다시 시도해 주세요.";
    k.className = "gbtn"; k.textContent = "다시 시도"; k.onclick = () => location.reload(); b.append(p, k); k.focus();
  }
  const slow = setTimeout(() => { const t = box()?.querySelector("b"); if (t && !shown) t.textContent = "연결이 느려요. 조금만 더 기다려 주세요"; }, 20000);
  // 그림 한 장을 못 받은 것(img)은 치명적이지 않다. 코드(script)와 잡히지 않은 오류만 본다
  addEventListener("error", (e) => { if (e.target === window ? true : e.target?.tagName === "SCRIPT") fail(/WebGL/i.test(e.message ?? "")); }, true);
  addEventListener("unhandledrejection", (e) => fail(/WebGL/i.test(String(e.reason?.message ?? e.reason))));
})();
