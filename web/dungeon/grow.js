// 자라는 적 — 한 마리가 작은 간판 조각에서 거리만 한 덩치까지 끊기지 않고 자라게 한다. 게임과 미리 보기(scripts/dungeon_art/preview/cast.html)가 함께 쓴다.
// 존재 이유: 단계마다 다른 모델로 바꿔 끼우면 '다른 놈으로 바뀌었다'로 보인다. 같은 심을 품은 채 간판 조각을 끌어다 붙이며 커져야 '그놈이 컸다'로 읽힌다
//   (사용자 2026-12-29 「하나가 계속 성장하는 형태로 만들어」).
// 방식: 모델 하나에 다 자란 모습까지 들어 있고, 조각마다 크기·자리만 맡는 뼈(G_…)가 따로 있다. 동작은 이 뼈를 건드리지 않아 자라는 중에도 걷고 때린다.
//   아직 안 붙은 조각은 그리지 않는다 → 어린 적은 어린 적만큼만 무겁다.
// 변신: 성장과 따로다. 크기는 그대로 두고 제 조각을 다시 짜 맞춰 다른 모양·다른 싸움법이 된다(사용자 2026-12-29 「체력이 절반일 때」). 언제 부를지는 게임이 정한다.
// 바뀌는 정보: 변신했나(formed) · 자란 정도(1 = 갓 떨어진 조각 ~ 5 = 다 자람. 사이 값도 된다. 5 를 넘기면 모습은 그대로, 몸집만 더 커진다)
import * as THREE from 'three';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const back = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;       // 살짝 커졌다가 제 크기로: 철컥 붙는 느낌
const three = (v) => (Array.isArray(v) ? v : [v, v, v]);
const sorted = new WeakMap();

/** root = glb 를 읽거나 복제한 것. holoize 를 먼저 부르고 나서 부른다(윤곽선도 함께 자라게). 자라는 모델이 아니면 null */
export function grower(root) {
  let top = null; root.traverse((o) => { if (o.userData?.grow) top = o; }); if (!top) return null;
  const T = top.userData.grow, N = T.size.length, bones = [], birth = {}, views = [];
  top.traverse((o) => { if (o.isBone) { const p = birth[o.parent?.name] || 1, own = T.bones[o.name]; birth[o.name] = Math.max(p, own?.b || 1); if (own) bones.push({ o, home: o.position.clone(), ...own }); } });
  const meshes = []; root.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  for (const o of meshes) {                                              // 늦게 붙는 조각을 뒤로 모아 두고, 그릴 만큼만 자른다
    const { index, cut } = order(o, birth, N), g = new THREE.BufferGeometry(); for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]);
    g.setIndex(index); g.boundingSphere = o.geometry.boundingSphere; g.boundingBox = o.geometry.boundingBox; o.geometry = g; views.push([g, cut]);
  }
  let formed = 0, now = 0, goal = 1, from = 1, sec = 0, left = 0;
  const read = (list, g) => { const x = clamp(g, 1, N) - 1, i = Math.min(N - 2, Math.floor(x)); return mix(list[i], list[i + 1], x - i); };
  const me = {
    max: N, name: T.name,
    get level() { return now; },
    height: (g = now) => read([T.size, T.sizeB, T.sizeC][formed], formed ? Math.max(T.form, g) : g) * Math.max(1, 1 + (g - N) * 0.18),
    radius: (g = now) => read([T.wide, T.wideB, T.wideC][formed], formed ? Math.max(T.form, g) : g) * Math.max(1, 1 + (g - N) * 0.18),
    /** 동작 빠르기: 어릴 때는 잽싸고 클수록 묵직하다. mixer.timeScale 에 넣는다 */
    pace: (g = now) => mix(1.2, 0.72, clamp((g - 1) / (N - 1))),
    /** 지금 단계에 맞는 동작 이름. 쓰러짐만 단계마다 따로 있다(낮게 뜬 어린 적이 땅속으로 꺼지지 않게) */
    anim(name) { if (name === 'Shift') return formed > 1 ? 'ShiftC' : name; const end = ['', 'B', 'C'][formed]; return (name === 'Death' && formed < 2 && now < N - 0.5 ? 'Death' + Math.max(formed ? T.form : 1, Math.round(now)) : name) + end; },
    /** 변신할 수 있나(변신 모습이 있는 계통이고 충분히 자랐을 때) */
    get canShift() { return !!T.form && now >= T.form - 0.01 && formed < me.shifts; },
    /** 몇 번 변신했나(0 = 처음 모양). 졸개는 한 번, 보스는 두 번까지 */
    get formed() { return formed; },
    shifts: T.sizeC ? 2 : T.form ? 1 : 0,
    /** 몇 단계부터 변신하나. 변신 모습이 없으면 0 */
    shiftAt: T.form || 0,
    /** 다음 모양으로 변신한다. 부른 뒤 anim('Shift') 를 한 번 틀고, 끝나면 하던 동작을 anim(…) 으로 이어 간다. false 를 주면 처음 모양(판을 다시 시작할 때) */
    shift(on = true) { if (on && !me.canShift) return false; formed = on ? formed + 1 : 0; return true; },
    set(g) {
      g = Math.max(1, g); if (g === now) return me; now = goal = g; const x = Math.min(g, N) - 1, i = Math.min(N - 2, Math.floor(x)), f = x - i;
      top.scale.setScalar(mix(T.scale[i], T.scale[i + 1], ease(f)) * Math.max(1, 1 + (g - N) * 0.18));
      for (const b of bones) {
        let k, e = ease(f), fly = 0;
        if (b.b > i + 2) { b.o.scale.setScalar(1e-4); continue; }        // 아직 안 붙음
        const s0 = three(b.s[i]), s1 = three(b.s[i + 1]);
        if (b.b === i + 2) { const u = clamp((f - b.w * 0.42) / 0.58); k = Math.max(1e-4, back(u)) * (u > 0 ? Math.min(1, u * 4) : 0); fly = (1 - u) ** 2; b.o.scale.set(s1[0] * k + 1e-4, s1[1] * k + 1e-4, s1[2] * k + 1e-4); }   // 바깥에서 날아와 붙는다
        else b.o.scale.set(mix(s0[0], s1[0], e), mix(s0[1], s1[1], e), mix(s0[2], s1[2], e));
        const p0 = b.p[i], p1 = b.p[i + 1]; b.o.position.set(b.home.x + mix(p0[0], p1[0], e) + b.f[0] * fly, b.home.y + mix(p0[1], p1[1], e) + b.f[1] * fly, b.home.z + mix(p0[2], p1[2], e) + b.f[2] * fly);
      }
      const n = Math.min(N, Math.ceil(g - 1e-6)); for (const [geo, cut] of views) geo.setDrawRange(0, cut[n]);
      return me;
    },
    /** s 초에 걸쳐 g 까지 자란다. tick 을 프레임마다 부른다 */
    to(g, s = 1) { from = now; goal = g; sec = left = s; return me; },
    tick(dt) { if (left <= 0) return false; left = Math.max(0, left - dt); const g = goal; me.set(mix(from, g, sec ? 1 - left / sec : 1)); goal = g; return true; },
  };
  return me.set(1);
}

function order(o, birth, N) {
  const g = o.geometry; if (sorted.has(g)) return sorted.get(g);
  const J = o.skeleton.bones.map((b) => birth[b.name] || 1), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index.array, at = (v) => { let m = 1; for (let k = 0; k < 4; k++) if (sw.getComponent(v, k) > 0.01) m = Math.max(m, J[si.getComponent(v, k)]); return m; };
  const box = Array.from({ length: N + 1 }, () => []); for (let i = 0; i < ix.length; i += 3) box[Math.max(at(ix[i]), at(ix[i + 1]), at(ix[i + 2]))].push(ix[i], ix[i + 1], ix[i + 2]);
  const all = new ix.constructor(ix.length), cut = [0]; let n = 0; for (let k = 1; k <= N; k++) { all.set(box[k], n); n += box[k].length; cut[k] = n; }
  const r = { index: new THREE.BufferAttribute(all, 1), cut }; sorted.set(g, r); return r;
}
