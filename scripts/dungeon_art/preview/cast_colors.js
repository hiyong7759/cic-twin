// 색 구분 보기 — 게임에 쓰는 러너·동네 사람·적을 네온 도시 거리에 세워, 도시 색 위에서 바로 구분되는지 본다.
// 왜: 사용자 "맵이랑 러너랑 npc랑 모두 같은 색상이라서 피아식별이랑 뭔가 차별성이 없어도 보이는데". 색의 뜻은 scripts/dungeon_art/README.md 「도시 색 두 벌」.
// 캐릭터는 여기서 만들지 않는다(사용자 "그거 재사용하면 되는데 … 네가 임의로 만들지 말고"). runner.glb · cast/*.glb · holo.js 를 색도 그대로 불러온다.
import * as THREE from 'three';

const WARN = 0xffd21f;      // 게임 view.js 의 TELE_COLOR 와 같다
// 파일, 이름표, 이름표 색, 앞(m), 옆(m), 도는 각
const CAST = [
  ['runner', '러너', '#e8f6ff', 7.6, -0.9, 0.35], ['cast/npc_miro', '정비공 미로', '#ffb95e', 9.4, -3.0, 0.45], ['cast/npc_harang', '쉼터지기 하랑', '#ffb95e', 11.0, -5.9, 0.6],
  ['cast/mob_lantern', '떠도는 연등', '#ff6a60', 9.6, 2.3, -0.3], ['cast/mob_giant', '투영 거인', '#ff6a60', 14.0, 6.3, -0.4], ['cast/mob_glyph', '네온 글자 떼', '#ff6a60', 11.5, 0.6, -0.1],
];

function label(text, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.font = '700 44px "Inter", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.strokeStyle = 'rgba(5,5,14,.85)'; g.strokeText(text, 256, 48); g.fillStyle = color; g.fillText(text, 256, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false, toneMapped: false })); s.scale.set(2.4, 0.45, 1); s.renderOrder = 9; return s;
}
const ring = (r0, r1, color, op) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, fog: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.06; m.renderOrder = 4; return m; };

// 캐릭터 파일이 없으면(다른 가지와 합치기 전) null 을 돌려주고, 화면은 이 단추를 숨긴다
export async function castStage(scene, load, walk) {
  let holo = null; for (const u of ['./holo.js', '../../../web/dungeon/holo.js']) { try { holo = await import(u); break; } catch (e) { /* 다음 자리 */ } }
  if (!holo) return null;
  let files; try { files = await Promise.all(CAST.map(([f]) => load(f + '.glb'))); } catch (e) { return null; }
  const group = new THREE.Group(), mixers = [];
  // 자리: '가게 앞' 시점에서 앞으로 나간 길 위. 앞(a)·옆(b)은 그 시점 기준 m
  const p = new THREE.Vector3(walk.loc[0], 0, -walk.loc[1]), f = new THREE.Vector3(walk.tgt[0], 0, -walk.tgt[1]).sub(p).normalize(), s = new THREE.Vector3(-f.z, 0, f.x), at = (a, b, y = 0) => p.clone().addScaledVector(f, a).addScaledVector(s, b).setY(y), face = Math.atan2(-f.x, -f.z);
  CAST.forEach(([id, name, css, a, b, yaw], i) => {
    const g = files[i], o = g.scene; if (id !== 'runner') holo.holoize(o); o.traverse((q) => { q.frustumCulled = false; });
    const h = new THREE.Box3().setFromObject(o).max.y; o.position.copy(at(a, b)); o.rotation.y = face + yaw; group.add(o);
    const l = label(name, css); l.position.copy(at(a, b, Math.min(h, 3.4) + 0.3)); group.add(l);
    const mx = new THREE.AnimationMixer(o), c = g.animations.find((q) => q.name.toLowerCase() === 'idle') || g.animations[0]; if (c) mx.clipAction(c).play(); mx.update(i * 0.7); mixers.push(mx);
  });
  const w0 = ring(1.10, 1.20, WARN, 0.95), w1 = ring(0.02, 1.10, WARN, 0.2); for (const w of [w0, w1]) { w.position.add(at(6.6, 1.7)); group.add(w); }
  const wl = label('위험 예고', '#ffe15a'); wl.position.copy(at(6.6, 1.7, 0.3)); group.add(wl);
  const kl = new THREE.PointLight(0xbfe8ff, 10, 8, 2); kl.position.copy(at(6.2, -1.0, 2.6)); group.add(kl);      // 러너 둘레 빛: 게임 view.js 의 runLight 와 같은 값
  group.visible = false; scene.add(group);
  let t = 0; const c = at(1.0, 0, 2.3), g = at(9, -0.1, 1.25), b = (v) => [v.x, -v.z, v.y];
  return { group, view: { loc: b(c), tgt: b(g), lens: 24 }, update(dt) { t += dt; holo.holoTime.value += dt; mixers.forEach((m) => m.update(dt)); w1.material.opacity = 0.14 + 0.12 * (0.5 + 0.5 * Math.sin(t * 6)); } };
}
