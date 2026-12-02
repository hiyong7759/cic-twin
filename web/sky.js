// 하늘과 시각(낮·노을·밤). 왜: 시간 슬라이더를 움직이면 해(달) 방향·빛 세기·하늘색·안개색이 함께 바뀌고, 밤에는 창문·가로등·불꽃놀이가 켜져
// 야간 도시를 볼 수 있게 한다. 하늘 돔은 카메라를 따라다니는 그라데이션 공이다.
// 바뀌는 정보: 사용자가 고른 시각(0~24). 밤에 켜질 것들(건물 창 재질 ctx.nightMats, 차량 ctx.cars, 도로 불빛 ctx.roadGlow, 전광판·불꽃 ctx.fx)은 늦게 생기므로 부를 때마다 ctx 에서 읽는다.
// 쓰는 곳: main.js.
import * as THREE from "three";

/** 하늘 돔을 장면에 올리고 시각을 적용하는 setSun 을 돌려준다 */
export function createSky({ scene, sun, hemi, ctx, label }) {
  // 하늘 돔: 천정색 ↔ 지평선색 그라데이션 (setSun 에서 갱신)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x5d93d6) }, horizon: { value: new THREE.Color(0xc6dcef) } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 horizon; varying vec3 vP; void main(){ float t = pow(clamp(vP.y,0.0,1.0),0.55); gl_FragColor = vec4(mix(horizon, top, t),1.0);\n #include <colorspace_fragment>\n }",
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(14000, 32, 16), skyMat);
  scene.add(skyDome);
  const sunOff = new THREE.Vector3(0, 3000, 0);
  const step01 = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  const nightOf = (h) => Math.max(1 - step01(h, 5.5, 7), step01(h, 17.6, 19.6));   // 0 = 낮, 1 = 밤
  const C = { day: new THREE.Color(0x9ec3e6), dusk: new THREE.Color(0xf3a56b), night: new THREE.Color(0x0b1426),
    sunW: new THREE.Color(0xffffff), moon: new THREE.Color(0x9db4ff), hemiDay: new THREE.Color(0xffffff), hemiNight: new THREE.Color(0x3a4a78) };
  function setSun(hour) {
    const a = ((hour - 6) / 12) * Math.PI;                 // 6시 동쪽 → 18시 서쪽
    const t = Math.max(Math.sin(a), 0), night = nightOf(hour), day = 1 - night;
    if (t > 0.03) sunOff.set(-Math.cos(a) * 3000, t * 3500 + 50, 800);
    else sunOff.set(1400, 2800, -900);                                           // 달
    sun.position.copy(sun.target.position).add(sunOff);
    sun.intensity = (0.25 + 1.5 * t) * day + 0.18 * night;
    sun.color.lerpColors(C.sunW, C.moon, night);
    hemi.intensity = (0.45 + 0.5 * t) * day + 0.25 * night;
    hemi.color.lerpColors(C.hemiDay, C.hemiNight, night);
    const sky = new THREE.Color().lerpColors(C.dusk, C.day, Math.min(t * 2.2, 1)).lerp(C.night, night);
    scene.background.copy(sky); scene.fog.color.copy(sky);
    skyMat.uniforms.horizon.value.copy(sky).lerp(new THREE.Color(0xffffff), 0.25 * day);
    skyMat.uniforms.top.value.lerpColors(new THREE.Color(0x4a86d0), new THREE.Color(0x050a16), night).lerp(new THREE.Color(0x6a5a8a), (1 - Math.min(t * 3, 1)) * day * 0.5);
    for (const mt of ctx.nightMats) mt.emissiveIntensity = night * 1.1;
    ctx.cars?.setNight(night); if (ctx.roadGlow) ctx.roadGlow.value = night; ctx.fx?.setNight(night); ctx.fx?.setHour(hour);
    label.textContent = `${String(Math.floor(hour) % 24).padStart(2, "0")}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`;
  }
  return { setSun, skyDome, sunOff };
}
