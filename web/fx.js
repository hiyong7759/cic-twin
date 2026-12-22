// 지도 위에 "도시가 살아 있는 느낌"을 주는 두 가지 연출: 홀로그램 전광판과 야간 불꽃놀이.
// 왜: 대전 3D 지도처럼 지역 홍보 문구·특산물(맹동 수박)을 눈에 띄게 보여 주고, 밤 장면을 풍성하게 하기 위해서다.
// 전광판은 나중에 공사 안내·정책 같은 시민 제보를 같은 모양으로 띄울 자리다(지금은 홍보 전광판 하나).
// 바뀌는 정보: 위치·문구·시간표는 fx-config.json. 불꽃놀이는 저녁(해 진 뒤 ~ 밤 11시)에만, 그 시간이 되면 안내 → 발사 → 쉼을 되풀이한다.
// 개발용 스위치(주소 뒤 ?fx=): off 끄기 · on 낮이든 밤이든 계속 발사 · test 낮이든 밤이든 짧은 주기(8초 안내 → 40초 발사 → 10초 쉼).
import * as THREE from "three";
import { LITE, U } from "./look.js";

// 아래 셰이더들은 화면에 보일 색을 바로 낸다. 컴퓨터는 마지막에 색 처리를 한 번 더 하므로(post.js) 그 앞 단계인 빛 세기로 바꿔 낸다
const NIGHT = LITE ? "" : "uniform float uNight; ", OUT = LITE ? "" : "gl_FragColor.rgb = pow( gl_FragColor.rgb, vec3( 2.2 ) ); if ( uNight >= 0.5 ) gl_FragColor.a = pow( gl_FragColor.a, 2.2 ) * 0.8;";
// 화면 글꼴(맥·윈도우 모두 한글이 나오는 순서)
const FONT = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const PARTICLES = 9000;      // 불꽃 알갱이 상한: 이 화면은 CPU 로 그려 느려서 적게 잡음. 넘치면 가장 오래된 알갱이부터 덮어씀 (근거 없음: 설계 판단, 느리면 줄인다)
const GRAVITY = 35;          // 불꽃이 떨어지는 가속도(m/s²): 보기 좋게 천천히 처지도록 실제(9.8)보다 크게 잡은 값 (근거 없음: 보고 정함)
const ROCKET_V = 150;        // 쏘아 올리는 속도(m/s): 위로 약 320m 올라가 터짐 (v²/2g, 근거 없음: 보고 정함)
const TEST_TIMES = { notice_s: 8, show_s: 40, rest_s: 10 };   // ?fx=test 짧은 주기
const HUES = [0.0, 0.07, 0.13, 0.33, 0.52, 0.6, 0.75, 0.9];   // 터지는 색 후보: 빨강·주황·금·초록·청록·파랑·보라·분홍 (근거 없음: 보기 좋게 고른 값)

/** 글자판 그림(테두리 모서리 + 제목 + 줄). 홀로그램 전광판 한 장의 얼굴 */
function panelTexture(item) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512;
  const x = c.getContext("2d");
  x.strokeStyle = item.color; x.lineWidth = 8; x.lineCap = "square";
  const L = 30, A = 70;                                           // 모서리 괄호 위치와 길이
  for (const [px, py, dx, dy] of [[L, L, 1, 1], [1024 - L, L, -1, 1], [L, 512 - L, 1, -1], [1024 - L, 512 - L, -1, -1]]) {
    x.beginPath(); x.moveTo(px + dx * A, py); x.lineTo(px, py); x.lineTo(px, py + dy * A); x.stroke();
  }
  x.fillStyle = "rgba(10,14,30,0.55)"; x.fillRect(L + 6, L + 6, 1024 - 2 * L - 12, 512 - 2 * L - 12);
  x.textAlign = "center"; x.textBaseline = "middle";
  x.shadowColor = item.color; x.shadowBlur = 24;
  x.fillStyle = "#fff"; x.font = `800 150px ${FONT}`; x.fillText(item.title, 512, 190);
  x.shadowBlur = 10; x.fillStyle = "#ffe9ec"; x.font = `600 56px ${FONT}`;
  (item.lines || []).forEach((t, i) => x.fillText(t, 512, 330 + i * 72));
  return new THREE.CanvasTexture(c);
}

const TIME_UNIFORM = { value: 0 };   // 모든 홀로그램이 같이 쓰는 시계(초)

/** 줄무늬가 흐르고 살짝 깜빡이는 홀로그램 글자판 재질 */
function panelMaterial(tex) {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: U.uNight, map: { value: tex }, time: TIME_UNIFORM, op: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `${NIGHT}uniform sampler2D map; uniform float time, op; varying vec2 vUv;
      void main(){ vec4 t = texture2D(map, vUv);
        float scan = 0.82 + 0.18 * sin(vUv.y * 260.0 - time * 4.0);
        float flick = 0.93 + 0.07 * sin(time * 23.0) * sin(time * 7.0);
        gl_FragColor = vec4(t.rgb * 1.3, t.a * scan * flick * op); ${OUT} }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

/** 수박 모양 홀로그램(세로 줄무늬 타원체, 가장자리가 밝고 가로 줄무늬가 흐름) */
function watermelonMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: U.uNight, time: TIME_UNIFORM, op: { value: 1 } },
    vertexShader: `varying vec3 vL, vN, vV, vW;
      void main(){ vL = position; vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; vW = (modelMatrix * vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${NIGHT}uniform float time, op; varying vec3 vL, vN, vV, vW;
      void main(){
        float s = 0.5 + 0.5 * sin(atan(vL.x, vL.z) * 8.0);
        vec3 col = mix(vec3(0.45,1.0,0.55), vec3(0.05,0.55,0.28), smoothstep(0.4,0.6,s));
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        float scan = 0.7 + 0.3 * sin(vW.y * 0.8 - time * 3.0);
        gl_FragColor = vec4(col, (0.22 + 0.78 * rim) * scan * op); ${OUT} }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

/** 땅에서 전광판으로 올라가는 빛기둥(위가 넓고 아래가 좁음, 위쪽이 밝음) */
function beamMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: U.uNight, color: { value: new THREE.Color(color) }, op: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `${NIGHT}uniform vec3 color; uniform float op; varying vec2 vUv; void main(){ gl_FragColor = vec4(color, pow(vUv.y, 1.6) * 0.38 * op); ${OUT} }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

/** 전광판 한 개(빛기둥 + 수박 + 글자판). 위치는 place 에서 땅 높이에 맞춘다 */
function makeHolo(item) {
  const S = item.size || 1, LIFT = 120 * S, g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(55 * S, 4 * S, LIFT, 32, 1, true), beamMaterial(item.color));
  beam.position.y = LIFT / 2;
  g.add(beam);
  let melon = null;
  if (item.kind === "watermelon") {
    melon = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), watermelonMaterial());
    melon.scale.set(48 * S, 36 * S, 36 * S); melon.position.y = LIFT + 40 * S;
    g.add(melon);
  }
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(260 * S, 130 * S), panelMaterial(panelTexture(item)));
  panel.position.y = LIFT + 150 * S;
  g.add(panel);
  g.traverse((o) => { o.renderOrder = 10; o.frustumCulled = false; });
  return { item, group: g, panel, melon, mats: [beam.material, panel.material, melon?.material].filter(Boolean) };
}

/** 터지는 모양의 점 배치(단위 크기). 좌표는 (오른쪽, 위, 보는 사람 쪽)이라 하트·별은 사람 쪽을 향해 납작하게 펼쳐진다 */
const SHAPES = {
  sphere(n) { const a = [], ga = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), t = ga * i; a.push([r * Math.cos(t), y, r * Math.sin(t)]); } return a; },
  ring(n) { return Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2; return [Math.cos(t), Math.sin(t), 0]; }); },
  heart(n) { return Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2; return [16 * Math.sin(t) ** 3 / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 17, 0]; }); },
  star(n) {
    const v = Array.from({ length: 10 }, (_, k) => { const t = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.42 : 1; return [r * Math.cos(t), r * Math.sin(t)]; }), a = [];
    for (let i = 0; i < n; i++) { const e = Math.floor(i / n * 10), f = (i / n * 10) % 1, p = v[e], q = v[(e + 1) % 10]; a.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, 0]); }
    return a;
  },
  saturn(n) { return [...SHAPES.sphere(Math.round(n * 0.6)).map(([x, y, z]) => [x * 0.7, y * 0.7, z * 0.7]), ...SHAPES.ring(Math.round(n * 0.4)).map(([x, y]) => [x * 1.4, y * 0.35, y * 0.94])]; },
};

/** 불꽃 종류표(실제 불꽃놀이의 대표 종류를 가볍게 흉내): 모양·속도·처짐·꼬리·색. weight 는 뽑힐 비율 */
const TYPES = {
  peony:  { weight: 3,   shape: "sphere", n: 260, speed: 130, drag: 1.6, grav: 0.6, ttl: 2.2, size: 16 },                      // 모란: 동그랗게 활짝
  chrys:  { weight: 2,   shape: "sphere", n: 150, speed: 120, drag: 1.4, grav: 0.7, ttl: 2.8, size: 14, trail: 0.05 },          // 국화: 꼬리를 끌며 퍼짐
  willow: { weight: 1.5, shape: "sphere", n: 120, speed: 90,  drag: 1.0, grav: 1.5, ttl: 4.2, size: 12, trail: 0.04, hue: 0.11 }, // 버드나무: 금빛이 길게 늘어짐
  ring:   { weight: 1.5, shape: "ring",   n: 100, speed: 125, drag: 1.5, grav: 0.3, ttl: 2.4, size: 18 },                      // 고리
  heart:  { weight: 1.5, shape: "heart",  n: 120, speed: 105, drag: 1.7, grav: 0.2, ttl: 2.6, size: 18, hue: 0.95 },           // 하트
  star:   { weight: 1,   shape: "star",   n: 110, speed: 105, drag: 1.7, grav: 0.2, ttl: 2.6, size: 18, hue: 0.13 },           // 별
  saturn: { weight: 1,   shape: "saturn", n: 200, speed: 120, drag: 1.6, grav: 0.4, ttl: 2.4, size: 15 },                      // 토성: 공 + 고리
  double: { weight: 1.5, shape: "sphere", n: 200, speed: 125, drag: 1.6, grav: 0.6, ttl: 2.2, size: 16, then: { delay: 0.5, type: "peony", scale: 0.6 } },   // 겹쳐 터짐: 큰 것 뒤 작은 것
};
const TYPE_KEYS = Object.keys(TYPES), TYPE_SUM = TYPE_KEYS.reduce((s, k) => s + TYPES[k].weight, 0);
/** 종류를 비율대로 하나 뽑는다 */
function pickType() { let r = Math.random() * TYPE_SUM; for (const k of TYPE_KEYS) if ((r -= TYPES[k].weight) <= 0) return k; return "peony"; }

/** 불꽃 알갱이 한 무리. 한 번에 그려서 가볍게 하고, 살아 있는 알갱이가 없으면 갱신하지 않는다 */
function makeSparks(camera) {
  const pos = new Float32Array(PARTICLES * 3), col = new Float32Array(PARTICLES * 3), life = new Float32Array(PARTICLES);
  const vel = new Float32Array(PARTICLES * 3), max = new Float32Array(PARTICLES).fill(1), siz = new Float32Array(PARTICLES);
  const drag = new Float32Array(PARTICLES), grav = new Float32Array(PARTICLES), tr = new Float32Array(PARTICLES), trI = new Float32Array(PARTICLES);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("a", new THREE.BufferAttribute(life, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("sz", new THREE.BufferAttribute(siz, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uNight: U.uNight, px: { value: 1000 }, time: TIME_UNIFORM },
    vertexShader: `attribute float a; attribute float sz; attribute vec3 color; varying float vA; varying vec3 vC; uniform float px, time;
      void main(){ vA = a * (0.78 + 0.22 * sin(time * 31.0 + float(gl_VertexID))); vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
        gl_PointSize = max(2.0, sz * (0.35 + 0.65 * a) * px / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${NIGHT}varying float vA; varying vec3 vC;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0 || vA <= 0.0) discard;
        float g = (1.0 - d) * (1.0 - d); gl_FragColor = vec4(vC * (1.0 + 1.4 * g), vA * (0.25 + 0.75 * g)); ${OUT} }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = 11;
  let head = 0, alive = 0;
  const rockets = [], timers = [];
  const c1 = new THREE.Color(), c2 = new THREE.Color(), WARM = new THREE.Color().setHSL(0.11, 1, 0.65), WHITE = new THREE.Color(1, 1, 1);   // 꼬리 금빛, 터지는 순간 섬광

  function emit(x, y, z, vx, vy, vz, color, ttl, size, dr, gr, trail) {
    const i = head; head = (head + 1) % PARTICLES;
    if (life[i] <= 0) alive++;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
    life[i] = 1; max[i] = ttl; siz[i] = size; drag[i] = dr; grav[i] = gr * GRAVITY; trI[i] = trail || 0; tr[i] = trail ? Math.random() * trail : 0;
  }
  function burst(x, y, z, type, scale = 1) {
    const T = TYPES[type];
    emit(x, y, z, 0, 0, 0, WHITE, 0.3, 90 * scale, 0, 0, 0);                         // 터지는 순간의 큰 빛덩어리
    let wx = camera.position.x - x, wz = camera.position.z - z; const len = Math.hypot(wx, wz) || 1; wx /= len; wz /= len;   // 보는 사람 쪽(가로 방향)
    const rx = wz, rz = -wx;                                                         // 오른쪽 = 위 × 보는 쪽
    c1.setHSL(T.hue ?? HUES[(Math.random() * HUES.length) | 0], 1, 0.62);
    c2.setHSL(T.hue ?? HUES[(Math.random() * HUES.length) | 0], 1, 0.62);
    const two = Math.random() < 0.4;
    SHAPES[T.shape](T.n).forEach(([u, v, w], k) => {
      const sp = T.speed * scale * (0.92 + Math.random() * 0.16);
      emit(x, y, z, (u * rx + w * wx) * sp, v * sp, (u * rz + w * wz) * sp, two && k % 2 ? c2 : c1, T.ttl * (0.85 + Math.random() * 0.3), T.size * scale, T.drag, T.grav, T.trail);
    });
    if (T.then) timers.push({ t: T.then.delay, f: () => burst(x, y, z, T.then.type, T.then.scale) });
  }
  return {
    points, mat, get active() { return alive > 0 || rockets.length > 0 || timers.length > 0; },
    /** delay 초 뒤에 (x,y,z)에서 쏘아 올린다. type 을 안 주면 비율대로 뽑는다 */
    launch(x, y, z, type = pickType(), delay = 0, vyK = 0.85 + Math.random() * 0.3) {
      timers.push({ t: delay, f: () => rockets.push({ x, y, z, type, vx: (Math.random() - 0.5) * 12, vy: ROCKET_V * vyK, vz: (Math.random() - 0.5) * 12 }) });
    },
    update(dt, fovPx) {
      mat.uniforms.px.value = fovPx;
      for (let k = timers.length - 1; k >= 0; k--) if ((timers[k].t -= dt) <= 0) { const f = timers[k].f; timers.splice(k, 1); f(); }
      for (let r = rockets.length - 1; r >= 0; r--) {
        const k = rockets[r]; k.vy -= GRAVITY * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt;
        emit(k.x, k.y, k.z, 0, -8, 0, WARM, 0.8, 7, 1, 0.2, 0);
        if (k.vy < 12) { burst(k.x, k.y, k.z, k.type); rockets.splice(r, 1); }
      }
      if (!alive) return;
      let n = 0;
      for (let i = 0; i < PARTICLES; i++) {
        if (life[i] <= 0) continue;
        const j = i * 3, d = Math.exp(-drag[i] * dt);
        vel[j] *= d; vel[j + 1] = vel[j + 1] * d - grav[i] * dt; vel[j + 2] *= d;
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        if (trI[i] && (tr[i] -= dt) <= 0) {                                             // 꼬리: 지나간 자리에 작고 짧은 점을 남긴다
          tr[i] = trI[i];
          c1.setRGB(col[j], col[j + 1], col[j + 2]);
          emit(pos[j], pos[j + 1], pos[j + 2], vel[j] * 0.05, vel[j + 1] * 0.05, vel[j + 2] * 0.05, c1, 0.6, siz[i] * 0.55, 2.5, 0.2, 0);
        }
        life[i] -= dt / max[i];
        if (life[i] <= 0) life[i] = 0; else n++;
      }
      alive = n;
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = geo.attributes.a.needsUpdate = geo.attributes.sz.needsUpdate = true;
    },
  };
}

/** 아래쪽 가운데 안내 글자("불꽃놀이가 N분 N초 뒤에 시작됩니다"). 갑자기 터져 놀라지 않게 하려는 것 */
function makeNotice() {
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:20;pointer-events:none;padding:9px 18px;border-radius:999px;" +
    "background:rgba(14,18,32,.82);color:#fff;font:600 14px " + FONT + ";letter-spacing:-.2px;box-shadow:0 2px 14px rgba(0,0,0,.4);display:none;white-space:nowrap";
  document.body.appendChild(el);
  return { show(t) { el.textContent = t; el.style.display = "block"; }, hide() { el.style.display = "none"; } };
}

/** 효과 전체를 만들어 scene 에 붙이고, 매 프레임 update 로 움직이게 하는 진입점 */
export async function createFx({ scene, camera, renderer, groundAt }) {
  const mode = new URLSearchParams(location.search).get("fx") || "";
  if (mode === "off") return null;
  const cfg = await (await fetch("./fx-config.json")).json();
  const sch = { ...cfg.schedule, ...(mode === "test" ? TEST_TIMES : {}) };
  const holos = cfg.holo.map(makeHolo);
  for (const h of holos) scene.add(h.group);
  const sparks = makeSparks(camera); scene.add(sparks.points);
  const notice = makeNotice();
  const buf = new THREE.Vector2();
  let night = 0, hour = 14, wet = false, phase = "idle", phaseT = 0, nextShot = 0, clock = 0;
  const forced = mode === "on" || mode === "test";

  /** 전광판을 그 자리 땅 높이에 올린다(조각이 불러와진 뒤 한 번, 불꽃 시작 때마다 한 번) */
  const place = () => { for (const h of holos) h.group.position.set(h.item.x, groundAt(h.item.x, h.item.z), h.item.z); };
  const go = (p) => { phase = p; phaseT = 0; };
  /** 발사 한 번(혼자) 또는 여러 발을 거의 동시에(약간 시간차) 쏜다 */
  const launchSet = (count) => {
    const f = cfg.fireworks, s = f.spread, vyK = 0.9 + Math.random() * 0.15;
    for (let i = 0; i < count; i++) sparks.launch(f.x + (Math.random() - 0.5) * s, groundAt(f.x, f.z), f.z + (Math.random() - 0.5) * s, undefined, i * (0.08 + Math.random() * 0.25), count > 1 ? vyK : undefined);
  };
  const fmt = (s) => { const m = Math.floor(s / 60), r = Math.ceil(s % 60); return m ? `${m}분${r ? ` ${r}초` : ""}` : `${r}초`; };

  return {
    place, sparks,
    /** 낮밤 값(0 낮 ~ 1 밤)을 받는다. 전광판은 밤에 또렷하고 낮에는 흐리게 */
    // 낮에는 보통 섞기(불투명한 판), 밤에는 빛을 더하는 섞기(빛남). 왜: 빛을 더하는 방식은 밝은 낮 바닥 위에서 묻혀 간판이 거의 안 보였다
    // (사용자 2026-12-07 "낮에도 보이게"). 바뀌는 문턱 0.5 = 해 질 녘 한가운데(근거 없음: 보고 정함).
    setNight(n) {
      night = n; const day = n < 0.5;
      for (const h of holos) for (const m of h.mats) { m.blending = day ? THREE.NormalBlending : THREE.AdditiveBlending; m.uniforms.op.value = day ? 1 : 0.35 + 0.65 * n; }
    },
    /** 지금 시각(0~24, 태양 슬라이더 값). 불꽃놀이를 저녁에만 하려고 받는다 */
    setHour(h) { hour = h; },
    /** 비·눈이 오는지(sky.js 날씨). 오면 불꽃놀이를 하지 않는다(시안 '연출 규칙') */
    setWet(v) { wet = v; },
    update(dt) {
      clock += dt; TIME_UNIFORM.value = clock;
      for (const h of holos) {
        h.panel.rotation.y = Math.atan2(camera.position.x - h.group.position.x, camera.position.z - h.group.position.z);
        if (h.melon) { h.melon.rotation.y += dt * 0.5; h.melon.position.y += Math.sin(clock * 1.2) * dt * 2; }
      }
      const on = forced || (!wet && night >= sch.nightFrom && hour >= sch.eveningFrom && hour < sch.eveningTo);   // 저녁에만(새벽은 제외)
      if (!on && phase !== "idle") { go("idle"); notice.hide(); }
      else if (on && phase === "idle") { go(mode === "on" ? "show" : "notice"); place(); }
      phaseT += dt;
      if (phase === "notice") {
        notice.show(`불꽃놀이가 ${fmt(Math.max(0, sch.notice_s - phaseT))} 뒤에 시작됩니다`);
        if (phaseT >= sch.notice_s) { go("show"); place(); notice.show("불꽃놀이를 시작합니다"); setTimeout(() => notice.hide(), 4000); nextShot = 0; }
      } else if (phase === "show" && mode !== "on" && phaseT >= sch.show_s) go("rest");
      else if (phase === "rest" && phaseT >= sch.rest_s) { go("notice"); }
      if (phase === "show" && (nextShot -= dt) <= 0) {
        const left = sch.show_s - phaseT;
        if (left < 8 && mode !== "on") { launchSet(3 + ((Math.random() * 3) | 0)); nextShot = 0.5 + Math.random() * 0.4; }   // 마지막 8초는 연달아 크게(마무리)
        else if (Math.random() < 0.35) { launchSet(2 + ((Math.random() * 3) | 0)); nextShot = 2.5 + Math.random() * 1.5; }  // 여러 발 같이
        else { launchSet(1); nextShot = 1.2 + Math.random() * 1.3; }                                                          // 한 발씩 간격을 두고
      }
      if (sparks.active) sparks.update(dt, renderer.getDrawingBufferSize(buf).y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
    },
  };
}
