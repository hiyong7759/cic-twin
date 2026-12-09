// 비·눈 입자. 왜: 실제 날씨가 비·눈이면 장면에도 빗줄기·눈송이를 내려 위쪽 날씨 위젯과 같은 상태를 보이게 한다
// (사용자 2026-12-07 "실제 시간과 날씨에 따라 밤낮이나 날씨를 동일하게", 시안 docs/realtime-sky-sian.html).
// 바뀌는 정보: sky.js 의 날씨 상태(WX.p = "rain" | "snow" | null). 입자는 카메라 둘레 상자 안에서만 돌려 쓴다(멀리는 안개가 가린다).
// 휴대폰(터치 화면)은 개수를 절반으로. 쓰는 곳: main.js.
import * as THREE from "three";

const BOX = 520, H = 480;                                   // 카메라 둘레 상자 반폭·높이(m). 보고 정함
const COUNT = { rain: 9000, snow: 6000 };

export function createWeather({ scene, camera }) {
  const coarse = matchMedia("(pointer:coarse)").matches;
  let obj = null, kind = null, pos = null, vel = null, n = 0, night = 0;
  const box = new THREE.Vector3();

  function clear() { if (obj) { scene.remove(obj); obj.geometry.dispose(); obj.material.dispose(); obj = null; } }

  function build(k) {
    clear(); kind = k; if (!k) return;
    n = Math.round(COUNT[k] * (coarse ? 0.5 : 1));
    const per = k === "rain" ? 2 : 1;
    pos = new Float32Array(n * per * 3); vel = new Float32Array(n);
    const c = camera.position; box.copy(c);
    for (let i = 0; i < n; i++) {
      const x = c.x + (Math.random() - 0.5) * BOX * 2, y = c.y - H / 2 + Math.random() * H, z = c.z + (Math.random() - 0.5) * BOX * 2;
      vel[i] = k === "rain" ? 90 + Math.random() * 40 : 4 + Math.random() * 4;     // 낙하 속도(m/s): 비는 실제(~9m/s)보다 빠르게 그려야 줄로 보인다
      if (per === 2) pos.set([x, y, z, x + 0.5, y - 9, z], i * 6); else pos.set([x, y, z], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    obj = k === "rain"
      ? new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xdde6f0, transparent: true, opacity: 0.5, fog: false, depthWrite: false }))
      : new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 3, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
    obj.frustumCulled = false; obj.renderOrder = 5;
    setNight(night); scene.add(obj);
  }

  function setNight(v) {
    night = v;
    if (obj && kind === "rain") obj.material.color.set(0xdde6f0).lerp(new THREE.Color(0x8899aa), v);
  }

  /** 매 프레임: 떨어뜨리고, 카메라 둘레 상자를 벗어난 입자는 반대편으로 옮긴다 */
  function update(dt) {
    if (!obj) return;
    const c = camera.position, per = kind === "rain" ? 2 : 1, a = pos;
    for (let i = 0; i < n; i++) {
      const o = i * per * 3; let x = a[o], y = a[o + 1], z = a[o + 2];
      y -= vel[i] * dt;
      if (kind === "snow") { x += Math.sin(y * 0.05 + i) * dt * 1.5; }
      if (y < c.y - H / 2) y += H; else if (y > c.y + H / 2) y -= H;
      if (x < c.x - BOX) x += BOX * 2; else if (x > c.x + BOX) x -= BOX * 2;
      if (z < c.z - BOX) z += BOX * 2; else if (z > c.z + BOX) z -= BOX * 2;
      a[o] = x; a[o + 1] = y; a[o + 2] = z;
      if (per === 2) { a[o + 3] = x + 0.5; a[o + 4] = y - 9; a[o + 5] = z; }
    }
    obj.geometry.attributes.position.needsUpdate = true;
  }

  return {
    /** "rain" | "snow" | null. 같은 값이면 그대로 둔다 */
    set(k) { if ((k || null) !== kind) build(k || null); },
    setNight, update,
    get kind() { return kind; },
  };
}
