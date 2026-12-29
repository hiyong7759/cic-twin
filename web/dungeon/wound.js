// 상처 — 맞을수록 부품이 떨어져 나가고, 부러진 자리에서 불꽃이 튀고, 몸이 기운다. 게임과 미리 보기(scripts/dungeon_art/preview/cast.html)가 함께 쓴다.
// 존재 이유: 체력 막대를 읽지 않아도 '얼마나 부서졌나'가 몸에서 보여야 한다. 껍데기 색만 바꾸면 잘 안 보인다(사용자 2026-12-29 「몹들은 뭐가 상처 입은 모습이 뭔지 잘 안 보여」) → 윤곽이 바뀌는 것(부품이 빠짐·기울어짐)을 앞세운다.
//   러너는 거꾸로 은은하게: 맞는 순간만 잠깐 끊기고, 많이 다쳤을 때만 작은 상처 몇 군데가 남는다(「러너는 너무 과하고」).
// 방식: 새 모델이 없다. 자라는 적은 조각마다 크기·자리만 맡는 뼈(G_…, grow.js)가 있으므로, 그 뼈를 떼어 바닥에 떨어뜨린다. 계산은 떨어지는 조각 몇 개뿐이다.
// 바뀌는 정보: 다친 정도(0 = 멀쩡, 1 = 쓰러지기 직전)
import * as THREE from 'three';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), V = () => new THREE.Vector3(), M4 = () => new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const t1 = V(), t2 = V(), t3 = V(), q1 = new THREE.Quaternion(), m1 = M4(), m2 = M4();

/** 불꽃 조각 모음. 화면에 하나만 만들어 모두가 함께 쓴다(그리는 횟수 1) */
export function sparks(scene, max = 220) {
  const g = new THREE.ConeGeometry(0.035, 0.34, 3).rotateX(Math.PI / 2), mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), max);
  mesh.frustumCulled = false; mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.count = 0; scene.add(mesh); const P = [], c = new THREE.Color(), s = V();
  return {
    mesh,
    /** at 에서 n 개를 튀긴다. dir = 주로 튀는 쪽(없으면 사방) */
    burst(at, { n = 12, speed = 5, dir = null, color = 0xff5a4a, size = 1, life = 0.6 } = {}) {
      for (let i = 0; i < n && P.length < max; i++) { const v = V().randomDirection(); v.y = Math.abs(v.y) * 0.9 + 0.15; if (dir) v.addScaledVector(dir, 0.9); v.multiplyScalar(speed * (0.4 + Math.random() * 0.8)); P.push({ p: at.clone(), v, t: life * (0.5 + Math.random() * 0.7), T: life, color, size: size * (0.6 + Math.random() * 0.8) }); }
    },
    tick(dt) {
      let n = 0; for (let i = P.length - 1; i >= 0; i--) if ((P[i].t -= dt) <= 0) P.splice(i, 1);
      for (const o of P) { o.v.y -= 11 * dt; o.p.addScaledVector(o.v, dt); if (o.p.y < 0.03) { o.p.y = 0.03; o.v.y *= -0.35; o.v.x *= 0.6; o.v.z *= 0.6; } q1.setFromUnitVectors(t1.set(0, 0, 1), t2.copy(o.v).normalize()); const k = Math.min(1, o.t / o.T * 2) * o.size; mesh.setMatrixAt(n, m1.compose(o.p, q1, s.set(k, k, k))); mesh.setColorAt(n, c.set(o.color)); n++; }
      mesh.count = n; if (n) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    },
  };
}

const shapes = new WeakMap();
/** 뼈마다 그 조각의 가운데와 크기(기본 자세에서). 모델마다 한 번만 센다 */
function shape(root, units) {
  const mesh = []; root.traverse((o) => { if (o.isSkinnedMesh && o.name !== 'rim' && o.geometry.attributes.skinIndex) mesh.push(o); });
  const key = mesh[0].geometry.attributes.skinIndex; if (shapes.has(key)) return shapes.get(key);
  const sk = mesh[0].skeleton, own = sk.bones.map((b) => { for (let o = b; o; o = o.parent) if (units.includes(o)) return o.name; return null; }), box = {};
  for (const o of mesh) { const p = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex; for (let i = 0; i < p.count; i += 2) { const n = own[si.getX(i)]; if (n) (box[n] ||= new THREE.Box3()).expandByPoint(t1.fromBufferAttribute(p, i)); } }
  const r = {}; for (const u of units) { const b = box[u.name]; if (!b) continue; const inv = sk.boneInverses[sk.bones.indexOf(u)], size = b.getSize(V()), a = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z'; r[u.name] = { c: b.getCenter(V()).applyMatrix4(inv), long: V().set(+(a === 'x'), +(a === 'y'), +(a === 'z')), thin: Math.min(size.x, size.y, size.z) / 2, half: size.length() / 2, low: b.min.y }; }
  shapes.set(key, r); return r;
}

/** 자라는 적의 상처. root = 적, grow = grower(root), holo = holoize(root), fx = sparks(scene) */
export function wounder(root, { grow, holo, fx }) {
  let top = null; root.traverse((o) => { if (o.userData?.grow) top = o; }); const G = top.userData.grow.bones, isG = (o) => o.isBone && !!G[o.name], heart = [];
  top.traverse((o) => { if (/^(heart|mid|bloom|G_body)$/.test(o.name)) heart.push(o); }); const above = new Set(); for (const h of heart) for (let o = h; o; o = o.parent) above.add(o);
  // 떨어질 수 있는 조각 = 심을 품지 않고, 태어난 뒤에 붙은 것. 들보와 프레스처럼 한 줄로 이어진 것은 함께 떨어진다
  const kids = (o) => { let n = 0; o.traverse((c) => { if (c !== o && isG(c)) n++; }); return n; }, can = (o) => isG(o) && !above.has(o) && G[o.name].b > 1, units = [];
  top.traverse((o) => { if (!can(o) || kids(o)) return; let u = o; for (let p = o.parent; p; p = p.parent) if (can(p) && kids(p) <= 1) u = p; if (!units.includes(u)) units.push(u); });
  const S = units.length ? shape(root, units) : {}; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const line = units.filter((u) => S[u.name]).map((u) => ({ u, k: rnd() - G[u.name].b * 0.12 + (S[u.name].low < 0.25 ? 2 : 0) })).sort((a, b) => a.k - b.k).map((x) => x.u);      // 늦게 붙은 것부터. 땅을 딛고 선 받침은 맨 나중(먼저 빠지면 몸이 떠 보인다)
  const mats = [], uHurt = { value: 0 }; root.traverse((o) => { if (o.isMesh && !mats.includes(o.material)) mats.push(o.material); }); for (const m of mats) scar(m, uHurt);
  const lamp = mats.filter((m) => m.name === 'sign' || m.name === 'hot').map((m) => [m, m.emissiveIntensity]);
  const dim = () => holo?.uniforms.uDim.value ?? 1, lit = () => holo?.uniforms.uFlash.value > 0;
  let hurt = 0, off = [], time = 0, home = null; const lean = V(), leanTo = V(), center = V();
  const list = () => { const now = line.filter((u) => G[u.name].b <= grow.level + 0.01); return now.slice(0, Math.ceil(now.length * (now.length > 12 ? 0.55 : 0.7))); };

  function drop(u, dir) {
    u.updateWorldMatrix(true, false); const s = S[u.name], q = new THREE.Quaternion(), sc = V(), p = V(); u.matrixWorld.decompose(p, q, sc); const c = s.c.clone().applyMatrix4(u.matrixWorld); center.setFromMatrixPosition(root.matrixWorld); center.y = c.y;
    const o = c.clone().sub(center); o.y = 0; if (o.lengthSq() < 0.01) o.set(rnd() - 0.5, 0, rnd() - 0.5); o.normalize(); if (dir) o.addScaledVector(dir, 0.5).normalize(); const big = s.half * sc.x, pw = 3.2 + rnd() * 1.8;
    off.push({ u, s, q, sc, c, v: V().set(o.x * pw, 3.6 + rnd() * 2.2, o.z * pw), w: V().set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(9 / (0.6 + big)), pos: u.position.clone(), quat: u.quaternion.clone(), scale: u.scale.clone(), t: 0, down: 0, back: -1, ember: 0.2 });
    fx?.burst(c, { n: 16, speed: 6.5, dir: o, size: 1.1 + big * 0.3 }); leanTo.add(t3.copy(o).applyQuaternion(root.getWorldQuaternion(q1).invert()).multiplyScalar(1));
  }
  const me = {
    get hurt() { return hurt; }, get lost() { return off.filter((o) => o.back < 0).length; }, parts: line.length,
    /** 다친 정도를 정한다(0~1). 늘어난 만큼 부품이 떨어진다. dir = 맞아서 밀리는 쪽(세계 좌표, 없어도 됨) */
    set(k, dir) { k = clamp(k); if (k < hurt) return me.heal(k); hurt = k; uHurt.value = k; const L = list(), n = Math.floor(clamp((k - 0.06) / 0.86) * L.length + 1e-6); let have = me.lost; for (const u of L) { if (have >= n) break; if (off.some((o) => o.u === u)) continue; drop(u, dir); have++; } return me; },
    /** 떨어진 것이 날아와 다시 붙는다(변신·다시 시작). 0초면 바로 */
    heal(k = 0, sec = 0) { hurt = k; uHurt.value = k; leanTo.set(0, 0, 0); if (!sec) { for (const o of off) put(o); off = []; lean.set(0, 0, 0); top.rotation.set(0, 0, 0); } else for (const o of off) if (o.back < 0) { o.back = 0; o.sec = sec; } return me; },
    /** 프레임마다. 동작(mixer)과 grow.tick 을 다 부른 다음에. floor = 부품이 떨어질 바닥 높이(몸이 튕겨 날아가는 동안에는 따로 준다) */
    tick(dt, floor = root.position.y) {
      time += dt; const stand = grow.formed && grow.shifts > 1 ? 0 : 1, n = Math.max(1, leanTo.length()), big = 0.13 * hurt * stand;       // 부품이 빠진 쪽으로 기운다. 공장·심이 된 보스는 기울지 않는다
      lean.lerp(t1.copy(leanTo).multiplyScalar(big / n), Math.min(1, dt * 5)); const tw = hurt > 0.6 ? 0.012 * Math.sin(time * 31) * (Math.sin(time * 2.3) > 0.5 ? 1 : 0) : 0; top.rotation.set(lean.z + tw, 0, -lean.x + tw);
      const on = hurt < 0.15 ? 1 : Math.sin(time * 23) * Math.sin(time * 7.7 + 1) > 0.75 - hurt * 0.9 ? 1 - 0.8 * Math.min(1, hurt * 1.4) : 1 - 0.35 * hurt; if (!lit()) for (const [m, e] of lamp) m.emissiveIntensity = e * on * dim();                      // 간판 불이 깜빡이며 어두워진다
      for (let i = off.length - 1; i >= 0; i--) {
        const o = off[i], fl = floor; o.t += dt;
        if (o.back >= 0) { o.back += dt / o.sec; const k = clamp(o.back), e = k * k * (3 - 2 * k); if (k >= 1) { put(o); off.splice(i, 1); continue; } place(o); o.u.position.lerp(o.pos, e); o.u.quaternion.slerp(o.quat, e); o.u.scale.lerp(o.scale, e); continue; }
        if (o.down < 1.2) {
          o.v.y -= 15 * dt; o.c.addScaledVector(o.v, dt); const w = o.w.length(); if (w > 1e-3) o.q.premultiply(q1.setFromAxisAngle(t1.copy(o.w).divideScalar(w), w * dt));
          const lo = fl + o.s.thin * o.sc.x * 0.9; if (o.c.y < lo) {
            if (o.v.y < -2) fx?.burst(t2.set(o.c.x, fl + 0.05, o.c.z), { n: 7, speed: 3.2, size: 0.8 }); o.c.y = lo; o.v.y *= Math.abs(o.v.y) > 1.2 ? -0.32 : 0; o.v.x *= 0.62; o.v.z *= 0.62; o.w.multiplyScalar(0.5); }
          if (o.c.y < lo + 0.35) { const a = t1.copy(o.s.long).applyQuaternion(o.q), y = a.y; if (Math.abs(y) > 0.01) { t2.crossVectors(a, UP); if (t2.lengthSq() < 1e-4) t2.set(1, 0, 0); o.q.premultiply(q1.setFromAxisAngle(t2.normalize(), -Math.sign(y) * Math.min(Math.abs(Math.asin(clamp(y, -1, 1))), dt * 6))); } o.down += dt; }   // 긴 쪽이 바닥에 눕는다
        }
        place(o);
        if ((o.ember -= dt) < 0) { o.ember = 0.25 + Math.random() * (o.t < 2 ? 0.25 : 0.9); m1.copy(o.u.parent.matrixWorld); fx?.burst(t2.copy(o.pos).applyMatrix4(m1), { n: 3, speed: 2.4, size: 0.7, life: 0.45, color: Math.random() < 0.3 ? 0xffd0d0 : 0xff4436 }); }                                          // 부러진 자리의 불꽃
      }
    },
  };
  function place(o) { o.u.parent.updateWorldMatrix(true, false); m1.compose(t1.set(0, 0, 0), o.q, o.sc); t2.copy(o.s.c).applyMatrix4(m1); m1.setPosition(t3.copy(o.c).sub(t2)); m2.copy(o.u.parent.matrixWorld).invert().multiply(m1).decompose(o.u.position, o.u.quaternion, o.u.scale); }
  function put(o) { o.u.position.copy(o.pos); o.u.quaternion.copy(o.quat); o.u.scale.copy(o.scale); }
  return me;
}

/** 껍데기: 조각마다 이미 있는 번호로 차례를 정해 검게 타고, 갈라진 틈이 벌겋게 달아오른다(holo.js 의 재질 위에 덧댄다) */
function scar(m, uHurt) {
  if (!/^(Main|holo_fin|tube)$/.test(m.name) || m.userData.scar) return; m.userData.scar = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + 'w';
  m.onBeforeCompile = (sh, r) => {
    was(sh, r); sh.uniforms.uHurt = uHurt; let f = sh.fragmentShader.replace('uniform vec3 uA', 'uniform float uHurt; uniform vec3 uA');
    f = f.replace('vec3 col = base * lit', `if (uHurt > 0.0) {
    if (vU.x > 1900.0 && vU.x < 2900.0) { float hid = fract(vG * 7.31 + 0.13), dead = step(hid, uHurt * 0.62), crk = step(hid, uHurt * 0.85); vec2 cc = vec2(vU.x - 2000.0, vU.y) * 5.0 + hid * 40.0;
      float cv = abs(sin(cc.x + 1.7 * sin(cc.y * 1.3)) + sin(cc.y * 1.1 + 1.3 * sin(cc.x))), beat = 0.65 + 0.35 * sin(uTime * 7.0 + hid * 30.0); base = mix(base, base * 0.10, dead) + vec3(1.0, 0.30, 0.24) * crk * beat * 1.3 * (1.0 - smoothstep(0.05, 0.20, cv)); }
    else if (vU.x < 1900.0) lit *= 1.0 - 0.75 * step(1.0 - uHurt * 0.7, h2(vec2(floor(uTime * 11.0), floor(vO.y * 3.0) + uSeed))); }
  vec3 col = base * lit`); sh.fragmentShader = f;
  };
  m.needsUpdate = true;
}

/** 러너의 상처: 평소에는 거의 안 보이고, 맞는 순간 짧게 끊기고, 많이 다치면 작은 자리 몇 군데가 끊긴 채 남는다. 얼굴·머리카락은 건드리지 않는다 */
export function runnerWound(root, { fx = null, top = 1.38 } = {}) {
  const uH = { value: 0 }, uPop = { value: 0 }, uT = { value: 0 }, done = new Set(); let next = 1;
  root.traverse((o) => {
    if (!o.isMesh || done.has(o.material) || !o.material.isMeshStandardMaterial && !o.material.isMeshBasicMaterial) return; const m = o.material, was = m.onBeforeCompile, key = m.customProgramCacheKey(); done.add(m); m.customProgramCacheKey = () => key + 'rw';
    m.onBeforeCompile = (sh, r) => {
      was.call(m, sh, r); Object.assign(sh.uniforms, { uH, uPop, uT }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vQ; uniform float uH, uPop, uT; vec3 w3(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }`).replace('#include <opaque_fragment>', `
  if (uH + uPop > 0.0 && vQ.y < ${top.toFixed(2)}) { vec3 x = vQ * 11.0, p = floor(x), f = fract(x); float a = 9.0, b = 9.0, id = 1.0; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) for (int k = -1; k < 2; k++) { vec3 g = vec3(i, j, k), o = w3(p + g); float d = length(g + o - f); if (d < a) { b = a; a = d; id = o.x; } else if (d < b) b = d; }
    float on = step(id, max(0.0, uH - 0.35) * 0.11 + uPop * 0.10), ln = step(0.80, fract(vQ.y * 85.0 + uT * 1.5));
    outgoingLight = mix(outgoingLight, outgoingLight * 0.45 + vec3(0.02, 0.38, 0.48) * ln, on * 0.85); }
#include <opaque_fragment>`);
    }; m.needsUpdate = true;
  });
  return {
    set(k) { uH.value = clamp(k); }, hit() { uPop.value = 1; },
    tick(dt) { uT.value += dt; uPop.value = Math.max(0, uPop.value - dt * 4.5); if (fx && uH.value > 0.6 && (next -= dt) < 0) { next = 0.7 + Math.random() * 1.4; fx.burst(t1.set(0.2 * (Math.random() < 0.5 ? -1 : 1), 0.95 + Math.random() * 0.3, 0).applyMatrix4(root.matrixWorld), { n: 3, speed: 1.5, size: 0.4, life: 0.35, color: 0x5fe6ff }); } },
  };
}
