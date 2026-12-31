// 속도 재기: 주소를 /?speed 로 열면 지도의 네 자리를 저절로 돌며 초당 몇 장을 그리는지 재서 크게 보인다.
// 왜: 개발하는 곳에는 휴대폰도 그래픽카드도 없다. 사람이 자기 기기로 주소만 열면 숫자가 나오게 해, 실제 기기에서 쓸 만한지 확인한다(사용자 2026-12-31 "나머지 다 하고").
// 바뀌는 정보: 잰 값은 화면에만 보이고 어디로도 보내지 않는다. 재다가 꺼졌는지 알려고 이 기기에만 '재던 자리'를 적어 둔다.
// 쓰는 곳: main.js(주소에 ?speed 가 있을 때만 불러옴).
const KEY = "cic_speed", wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 자리: [이름, 주시점, 카메라, 시각]. 앞의 두 자리는 scripts/qa/perf_probe.py 와 같다. 마지막은 첫 자리를 다시 재서 뜨거워져 느려지는지 본다
const FAR = [[0, 20, 0], [-900, 1100, 1700], 14], CITY = [[-150, 30, -150], [-260, 90, -40]];
const SPOTS = [["전체 조망", ...FAR], ["도심 가까이", ...CITY, 14], ["도심 밤", ...CITY, 21], ["전체 조망 다시", ...FAR]];
const SETTLE = 7000, SPAN = 5000;      // 해상도 자동 조절(main.js perf, 2초마다 한 단계)이 자리 잡는 시간과 재는 시간. 모두 50초 안팎(근거 없음, 임의 값)
const mark = (v) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* 저장을 막은 기기 */ } };
const el = (tag, text, css = "") => { const e = document.createElement(tag); e.textContent = text; e.style.cssText = css; return e; };
let box = null, busy = false, lost = false;
function show(...kids) {
  if (!box) { box = el("div", "", "position:fixed;z-index:90;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));max-width:460px;margin:auto;padding:16px;box-sizing:border-box;background:#161b22;color:#e6edf3;border:1px solid #30363d;border-radius:12px;font-size:15px;max-height:80vh;overflow:auto"); box.id = "speed"; box.setAttribute("role", "status"); document.body.append(box); }
  box.replaceChildren(...kids);
}
const button = (text, fn) => { const b = el("button", text, "margin:12px 6px 0 0;min-height:44px;font-size:14px"); b.className = "fbtn"; b.onclick = () => fn(b); return b; };
const close = () => { box?.remove(); box = null; };

/** 한 자리: 장면 사이 시간을 모아 초당 장수와 느린 5% 를 낸다. 도중에 화면을 가렸으면 처음부터 다시 잰다 */
async function spot() {
  for (;;) {
    while (document.hidden) await wait(300);
    let hid = false, last = 0, run = true; const d = [], onHide = () => { hid = true; };
    document.addEventListener("visibilitychange", onHide);
    const step = (t) => { if (last) d.push(t - last); last = t; if (run) requestAnimationFrame(step); }; requestAnimationFrame(step);
    await wait(SPAN); for (let i = 0; d.length < 3 && i < 100 && !hid; i++) await wait(200);      // 아주 느린 기기도 세 장은 모은다
    run = false; document.removeEventListener("visibilitychange", onHide); if (hid || !d.length) continue;
    const s = [...d].sort((a, b) => a - b); return { fps: d.length * 1000 / d.reduce((a, b) => a + b, 0), slow: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] };
  }
}
// 말로 옮기는 기준은 해상도 자동 조절(main.js perf)과 같다: 35장 아래면 해상도를 낮추고, 25장 아래로 이어지면 빛 번짐을 끈다
const word = (f) => (f >= 35 ? "부드러움" : f >= 25 ? "쓸 만함" : "느림");

async function measure(o) {
  if (busy) return; busy = true;
  const { renderer, camera, controls, tiles, setSun, setWeather, LITE } = o, full = Math.min(devicePixelRatio, LITE ? 1.75 : 2), out = [], n = (v) => String(Math.round(v));
  let lock = null; try { lock = await navigator.wakeLock.request("screen"); } catch { /* 화면 켜 두기를 막은 기기: 그대로 잰다 */ }
  setWeather("맑음"); controls.enabled = false;                          // 날씨와 손길에 따라 값이 달라지지 않게
  for (const [i, [name, t, c, h]] of SPOTS.entries()) {
    mark(name); show(el("b", `재는 중 ${i + 1}/${SPOTS.length} · ${name}`), el("div", "화면을 만지지 말고 그대로 두세요. 1분쯤 걸립니다.", "color:#8b949e;margin-top:4px"));
    setSun(h); controls.target.set(...t); camera.position.set(...c); controls.update();
    await wait(SETTLE); for (let k = 0; !tiles.idle() && k < 60; k++) await wait(500);            // 조각을 다 받은 뒤에 잰다(최대 30초 더)
    out.push({ name, ...await spot(), res: renderer.getPixelRatio() / full });
  }
  mark(""); lock?.release().catch(() => 0); controls.enabled = true; busy = false; if (lost) return;
  const avg = out.length * 1000 / out.reduce((a, r) => a + 1000 / r.fps, 0), min = out.reduce((a, r) => (r.fps < a.fps ? r : a));
  const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info"), gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  const dev = `${screen.width}×${screen.height} 화면 ${devicePixelRatio}배 · ${LITE ? "휴대폰용" : "컴퓨터용"} 그림 · ${gpu}`;
  const table = el("table", "", "width:100%;margin-top:10px;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums");
  const line = (cells, tag = "td") => { const tr = el("tr", ""); cells.forEach((x, i) => tr.append(el(tag, x, `padding:3px 0;font-weight:400;text-align:${i ? "right" : "left"}${tag === "th" ? ";color:#8b949e" : ""}`))); table.append(tr); };
  line(["자리", "초당", "멈칫", "해상도"], "th"); for (const r of out) line([r.name, n(r.fps) + "장", n(r.slow) + "ms", n(r.res * 100) + "%"]);
  const text = [`현실 맵 초당 평균 ${n(avg)}장, 가장 느린 곳 ${n(min.fps)}장(${min.name}) · ${word(avg)}`, ...out.map((r) => `${r.name}: ${n(r.fps)}장, 멈칫 ${n(r.slow)}ms, 해상도 ${n(r.res * 100)}%`), dev].join("\n");
  window.__speed = { avg, out, text };                                  // 자동 검사용
  show(el("div", `초당 평균 ${n(avg)}장 · ${word(avg)}`, "font-size:22px;font-weight:700"), el("div", `가장 느린 곳 ${n(min.fps)}장 (${min.name})`, "margin-top:2px"), table, el("div", dev, "margin-top:8px;color:#8b949e;font-size:12px;overflow-wrap:anywhere"),
    button("결과 복사", async (b) => { try { await navigator.clipboard.writeText(text); b.textContent = "복사함"; } catch { b.textContent = "복사가 막혔습니다"; } }), button("다시 재기", () => measure(o)), button("닫기", close));
}

/** 지난번에 재다가 꺼졌으면 또 꺼지지 않게 바로 재지 않고 먼저 알린다 */
export function begin(o) {
  let died = ""; try { died = localStorage.getItem(KEY) || ""; } catch { /* 저장을 막은 기기 */ } mark("");
  addEventListener("pagehide", () => { if (!lost) mark(""); });          // 스스로 닫은 것은 꺼진 것이 아니다. 메모리가 모자라 꺼질 때는 이 신호가 오지 않는다
  o.renderer.domElement.addEventListener("webglcontextlost", () => { if (busy) { lost = true; show(el("b", "그래픽 메모리가 모자라 화면이 끊겼습니다")); } });
  if (died) show(el("b", `지난번에 재다가 꺼졌습니다 (${died})`), el("div", "이 문장을 그대로 알려 주면 됩니다.", "color:#8b949e;margin-top:4px"), button("다시 재기", () => measure(o)), button("닫기", close));
  else measure(o);
}
