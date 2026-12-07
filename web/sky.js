// 하늘과 시각(낮·노을·밤). 왜: 시간 슬라이더를 움직이면 해(달) 방향·빛 세기·하늘색·안개색이 함께 바뀌고, 밤에는 창문·가로등·불꽃놀이가 켜져
// 야간 도시를 볼 수 있게 한다. 하늘 돔은 카메라를 따라다니는 그라데이션 공이다.
// 실제 날씨(사용자 2026-12-07 "실제 시간과 날씨에 따라 밤낮이나 날씨를 동일하게", 시안 docs/realtime-sky-sian.html): setWeather 로 받은 상태(맑음·구름많음·흐림·비·눈·안개)에 따라
// 하늘을 회색 쪽으로, 햇빛을 약하게, 안개를 가깝게 한다. 해 뜨고 지는 시각은 날짜와 위도로 계산한다(지금까지 6시·18시 고정).
// 바뀌는 정보: 사용자가 고른 시각(0~24, 실시간이면 브라우저 한국 시각), /api/env 날씨(기상청 초단기실황 강수형태·초단기예보 하늘상태, 에어코리아 등급). 밤에 켜질 것들(건물 창 재질 ctx.nightMats, 차량 ctx.cars, 도로 불빛 ctx.roadGlow, 전광판·불꽃 ctx.fx)은 늦게 생기므로 부를 때마다 ctx 에서 읽는다.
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
  const st = sunTimes(new Date());
  const nightOf = (h) => Math.max(1 - step01(h, st.rise - 0.5, st.rise + 1), step01(h, st.set - 0.4, st.set + 1.6));   // 0 = 낮, 1 = 밤 (전환 폭은 6·18시 고정 때와 같게)
  const fog0 = { near: scene.fog.near, far: scene.fog.far };
  let wx = WX["맑음"], wxName = "맑음", haze = 0, lastHour = 14;
  const C = { day: new THREE.Color(0x9ec3e6), dusk: new THREE.Color(0xf3a56b), night: new THREE.Color(0x0b1426),
    sunW: new THREE.Color(0xffffff), moon: new THREE.Color(0x9db4ff), hemiDay: new THREE.Color(0xffffff), hemiNight: new THREE.Color(0x3a4a78) };
  function setSun(hour) {
    lastHour = hour;
    const a = ((hour - st.rise) / (st.set - st.rise)) * Math.PI;   // 해 뜰 때 동쪽 → 해 질 때 서쪽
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
    // 날씨: 구름 낀 만큼 하늘·안개색을 회색으로, 햇빛을 약하게, 안개를 가깝게(미세먼지 나쁨이면 더)
    const gray = new THREE.Color(wx.snow ? 0xc9ced6 : 0x8e969f).lerp(C.night, night * 0.9);
    scene.background.lerp(gray, wx.cloud); scene.fog.color.copy(scene.background);
    skyMat.uniforms.horizon.value.lerp(gray, wx.cloud); skyMat.uniforms.top.value.lerp(gray.clone().multiplyScalar(0.85), wx.cloud);
    sun.intensity *= 1 - (1 - wx.light) * day; hemi.intensity *= 1 - 0.3 * wx.cloud * day;   // 하늘빛도 조금 줄여야 흐린 날이 맑은 날과 구별된다(캡처 보고 정함)
    const f = Math.min(1, wx.fog + haze);
    scene.fog.near = fog0.near * (1 - 0.6 * f); scene.fog.far = fog0.far * (1 - 0.5 * f);
    for (const mt of ctx.nightMats) mt.emissiveIntensity = night * 1.1;
    ctx.cars?.setNight(night); if (ctx.roadGlow) ctx.roadGlow.value = night; ctx.fx?.setNight(night); ctx.fx?.setHour(hour);
    label.textContent = `${String(Math.floor(hour) % 24).padStart(2, "0")}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`;
  }
  /** 날씨 상태 이름(WX 의 키)과 미세먼지 등급을 받아 다시 그린다. 모르는 이름은 맑음 */
  function setWeather(name, grade) {
    wxName = WX[name] ? name : "맑음"; wx = WX[wxName]; haze = HAZE[grade] || 0;
    setSun(lastHour);
  }
  return { setSun, setWeather, skyDome, sunOff, weather: () => ({ name: wxName, ...wx, haze }), sunTimes: st };
}

/** 상태별 연출 값. cloud = 하늘이 회색으로 가는 정도, light = 낮 햇빛 배율, fog = 안개가 가까워지는 정도(0~1), p = 입자.
 *  값은 시안(docs/realtime-sky-sian.html '연출 규칙')을 보고 정함(근거 자료 없음). 안개는 시안 캡처보다 옅게 */
export const WX = {
  "맑음": { cloud: 0, light: 1, fog: 0, p: null },
  "구름많음": { cloud: 0.3, light: 0.7, fog: 0, p: null },
  "흐림": { cloud: 0.75, light: 0.35, fog: 0.25, p: null },
  "비": { cloud: 0.9, light: 0.25, fog: 0.4, p: "rain" },
  "눈": { cloud: 0.8, light: 0.4, fog: 0.35, p: "snow", snow: true },
  "안개": { cloud: 0.6, light: 0.35, fog: 0.7, p: null },
};
const HAZE = { "나쁨": 0.2, "매우나쁨": 0.4 };

/** /api/env 날씨(기상청 강수형태 precip·하늘상태 sky)를 WX 상태 이름으로. 강수가 있으면 강수가 먼저 */
export function weatherName(w) {
  const p = w?.precip || "없음";
  if (/눈/.test(p)) return "눈";                          // 눈·눈날림·빗방울눈날림·비/눈 → 눈
  if (/비|빗방울/.test(p)) return "비";
  return WX[w?.sky] ? w.sky : "맑음";
}

/** 그날 진천(위도 36.9°, 경도 127.4°)의 해 뜨는·지는 시각(한국 시각, 시간 단위). NOAA 근사식(±수 분) */
export function sunTimes(date) {
  const lat = 36.9 * Math.PI / 180, lon = 127.4;
  const n = Math.floor((date - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5);
  const g = 2 * Math.PI / 365 * (n - 1);
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const ha = Math.acos(Math.cos(90.833 * Math.PI / 180) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl)) * 180 / Math.PI;
  const noon = 720 - 4 * lon - eqt;                       // 남중 시각(UTC, 분)
  return { rise: (noon - 4 * ha) / 60 + 9, set: (noon + 4 * ha) / 60 + 9 };
}
