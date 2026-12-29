// 하늘과 시각(낮·노을·밤). 왜: 시간 슬라이더를 움직이면 해(달) 방향·빛 세기·하늘색·안개색이 함께 바뀌고, 밤에는 창문·가로등·불꽃놀이가 켜져
// 야간 도시를 볼 수 있게 한다. 하늘 돔은 카메라를 따라다니는 그라데이션 공이다.
// 실제 날씨(사용자 2026-12-07 "실제 시간과 날씨에 따라 밤낮이나 날씨를 동일하게", 시안 docs/realtime-sky-sian.html): setWeather 로 받은 상태(맑음·구름많음·흐림·비·눈·안개)에 따라
// 하늘을 회색 쪽으로, 햇빛을 약하게, 안개를 가깝게 한다. 해 뜨고 지는 시각은 날짜와 위도로 계산한다(지금까지 6시·18시 고정).
// 바뀌는 정보: 사용자가 고른 시각(0~24, 실시간이면 브라우저 한국 시각), /api/env 날씨(기상청 초단기실황 강수형태·초단기예보 하늘상태, 에어코리아 등급). 밤에 켜질 것들(차량 ctx.cars, 간판 ctx.signs, 전광판·불꽃 ctx.fx)은 늦게 생기므로 부를 때마다 ctx 에서 읽는다.
// 쓰는 곳: main.js.
import * as THREE from "three";
import { LITE, U, GLSL, toneFog } from "./look.js";
import { setFacadeHour } from "./facade.js";

/** 하늘 돔을 장면에 올리고 시각을 적용하는 setSun 을 돌려준다 */
export function createSky({ renderer, scene, sun, hemi, ctx, label }) {
  // 하늘 돔: 천정색 ↔ 지평선색 그라데이션 (setSun 에서 갱신)
  const cloud = { value: 0.3 }, uT = { value: 0 }, moonD = { value: new THREE.Vector3() };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...U, cloud, uT, moonD },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `${LITE ? "#define LITE\n" : ""}varying vec3 vP; uniform float cloud, uT; uniform vec3 moonD; ${GLSL}
    void main(){ vec3 d = normalize( vP ); vec3 c = skyCol( d ); float day = 1. - uNight;
      float s = max( dot( d, uSunD ), 0. );
      c += uSunC * day * ( smoothstep( .99985, .99992, s ) * 14. + .5 * pow( s, 900. ) ) * ( 1. - cloud );
      // 별과 달(밤, 맑을수록)
      if ( uNight > .02 && d.y > 0. ) { vec3 q = d * 190.; vec3 i = floor( q ); float h = h12( i.xy + i.z * 17.3 ); vec3 o = fract( q ) - .5;
        c += vec3( .8, .87, 1. ) * step( .9965, h ) * smoothstep( .28, .0, length( o ) ) * ( .25 + .9 * fract( h * 977. ) ) * smoothstep( .05, .4, d.y ) * uNight * ( 1. - cloud ) * .55;
        float m = dot( d, moonD ); c += vec3( 1., .96, .88 ) * uNight * ( 1. - cloud ) * ( smoothstep( .99990, .99993, m ) * 2.2 + .05 * pow( max( m, 0. ), 700. ) ); }
      // 구름: 높은 곳에 깔린 얇은 층 두 겹
      if ( d.y > .012 ) { vec2 p = d.xz / ( d.y + .16 );
        #ifdef LITE
        float n = texture2D( uNoise, p * .055 + uT * .0004 ).r * .66 + texture2D( uNoise, p * .19 + uT * .0007 ).r * .34;
        #else
        float n = texture2D( uNoise, p * .055 + uT * .0004 ).r * .62 + texture2D( uNoise, p * .19 + uT * .0007 ).r * .28 + texture2D( uNoise, p * .7 ).b * .10;
        #endif
        float k = smoothstep( .62 - .34 * cloud, .82 - .22 * cloud, n ) * smoothstep( .012, .16, d.y ) * ( .55 + .4 * cloud );
        vec3 cc = mix( mix( uHor, vec3( 1. ) * dot( uHor, vec3( .4 ) ), .55 ) * 1.12 + uSunC * ( .05 + .22 * pow( s, 5. ) ), uHor * .75, smoothstep( .5, .95, n ) * .55 ); c = mix( c, cc, k ); }
      gl_FragColor = vec4( c, 1. );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(14000, 32, 16), skyMat);
  skyDome.renderOrder = 5;                          // 불투명한 것 가운데 맨 나중: 건물·땅에 가려진 하늘은 계산하지 않는다
  scene.add(skyDome);
  const sunOff = new THREE.Vector3(0, 3000, 0);
  const step01 = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  const st = sunTimes(new Date());
  const nightOf = (h) => Math.max(1 - step01(h, st.rise - 0.5, st.rise + 1), step01(h, st.set - 0.4, st.set + 1.6));   // 0 = 낮, 1 = 밤 (전환 폭은 6·18시 고정 때와 같게)
  const fog0 = { near: scene.fog.near, far: scene.fog.far };
  let wx = WX["맑음"], wxName = "맑음", haze = 0, lastHour = 14;
  const L = (r, g, b) => new THREE.Color().setRGB(r, g, b);   // 선형 밝기 값
  const C = { sunNoon: L(1, 0.95, 0.87), sunLow: L(1, 0.52, 0.22), moon: L(0.66, 0.76, 1), white: L(1, 1, 1),
    fillDay: L(0.62, 0.79, 1.0), fillLow: L(0.62, 0.60, 0.80), fillNight: L(0.27, 0.31, 0.44),
    topDay: L(0.085, 0.215, 0.56), horDay: L(0.44, 0.61, 0.82), topLow: L(0.16, 0.20, 0.42), horLow: L(0.80, 0.47, 0.27),
    topNight: L(0.0022, 0.0042, 0.011), horNight: L(0.024, 0.021, 0.024), horNightCloud: L(0.05, 0.045, 0.045), gndNight: L(0.03, 0.025, 0.02) };
  function setSun(hour) {
    lastHour = hour;
    const a = ((hour - st.rise) / (st.set - st.rise)) * Math.PI;   // 해 뜰 때 동쪽 → 해 질 때 서쪽
    const t = Math.max(Math.sin(a), 0), night = nightOf(hour), day = 1 - night;
    if (t > 0.03) sunOff.set(Math.cos(a) * 3000, t * 3000 + 50, 1300);           // 위도 37° 라 한낮에도 해가 남쪽으로 기운다
    else sunOff.set(1400, 2300, 1500);                                           // 달
    sun.position.copy(sun.target.position).add(sunOff);
    const low = 1 - Math.min(t * 2.4, 1), gray = wx.cloud, clear = 1 - gray;      // low: 해가 낮을수록 1(노을)
    // 햇빛: 한낮 흰빛 → 해 질 녘 주황, 밤에는 약한 달빛. 세기는 맑은 날 햇빛:하늘빛 ≈ 5:1 에 맞춰 화면을 보고 정함
    sun.color.lerpColors(C.sunNoon, C.sunLow, low).lerp(C.moon, night);
    sun.intensity = (0.5 + 6.0 * Math.pow(t, 0.6)) * day * (1 - (1 - wx.light) * 0.95) + 0.22 * night * clear;
    hemi.color.lerpColors(C.fillDay, C.fillLow, low).lerp(C.white, gray * 0.7).lerp(C.fillNight, night);
    hemi.groundColor.setHex(0x6d675c).lerp(new THREE.Color(0x2a2622), night);
    hemi.intensity = (0.5 + 0.52 * t) * day * (1 + 0.25 * gray) + 0.62 * night;
    // 하늘: 위·지평선 두 색. 안개·유리 반사가 같은 색을 쓴다
    const top = new THREE.Color().lerpColors(C.topDay, C.topLow, low), hor = new THREE.Color().lerpColors(C.horDay, C.horLow, low);
    const g = new THREE.Color(wx.snow ? 0xb9bfc7 : 0x959ca3).multiplyScalar(0.35 + 0.65 * Math.min(1, t * 1.6 + 0.25));
    top.lerp(g.clone().multiplyScalar(0.8), gray).lerp(C.topNight, night); hor.lerp(g, gray).lerp(new THREE.Color().lerpColors(C.horNight, C.horNightCloud, gray), night);
    U.uTop.value.copy(top); U.uHor.value.copy(hor); U.uSunD.value.copy(sunOff).normalize(); moonD.value.copy(U.uSunD.value);
    U.uSunC.value.copy(sun.color).multiplyScalar(day * clear * (0.8 + 1.2 * low)); U.uNight.value = night; U.uHour.value = hour; cloud.value = 0.26 + 0.7 * gray;
    U.uGnd.value.setRGB(0.20, 0.19, 0.17).multiplyScalar(0.25 + 0.75 * t * (0.4 + 0.6 * wx.light)).lerp(C.gndNight, night);
    scene.background.copy(hor); scene.fog.color.copy(hor).lerp(top, 0.12);
    const f = Math.min(1, wx.fog + haze);
    scene.fog.near = fog0.near * (1 - 0.6 * f); scene.fog.far = fog0.far * (1 - 0.5 * f);
    renderer.toneMappingExposure = 0.88 + 0.62 * low * day + 0.42 * night;            // 사진기 노출: 어두워질수록 조금 더 받아들인다(캡처를 보고 정함)
    toneFog(scene.fog.color, renderer.toneMappingExposure);
    setFacadeHour(hour);
    ctx.cars?.setNight(night); ctx.signs?.setHour(hour); ctx.fx?.setNight(night); ctx.fx?.setHour(hour);
    label.textContent = `${String(Math.floor(hour) % 24).padStart(2, "0")}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`;
  }
  /** 날씨 상태 이름(WX 의 키)과 미세먼지 등급을 받아 다시 그린다. 모르는 이름은 맑음 */
  function setWeather(name, grade) {
    wxName = WX[name] ? name : "맑음"; wx = WX[wxName]; haze = HAZE[grade] || 0;
    setSun(lastHour);
  }
  return { tick: (dt) => { uT.value += dt; }, setSun, setWeather, skyDome, sunOff, weather: () => ({ name: wxName, ...wx, haze }), sunTimes: st };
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
