// 네온시티(최종 도시 그림)를 불러와 게임 장면에 놓는다. 그림과 빛 계산은 scripts/dungeon_art/preview(city_look.js·neon/) 것을 그대로 쓴다.
// 존재 이유: 도시 그림은 따로 계속 고쳐지므로 게임 쪽에는 「불러오기·끼우기·보이기」만 둔다. 건물 배치는 기본 도시와 같아 땅 격자(data/city.json)는 그대로 맞는다(2026-12-23 두 그림에서 뽑아 견줌: 벽·문·바닥 모두 같음).
// 게임에 맞춘 것: 땅 위의 차와 행인은 부딪히는 자리가 정해져 있어 세워 두고, 고가도로와 하늘길의 차만 달린다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder_reference.js';   // 웹어셈블리를 쓰지 않는 풀기: 사이트 보안 규칙(CSP)을 느슨하게 하지 않으려고
import { loadLook, patchLook, lampCones, WetMirror, nightEnv, CityProps, splitStatic, nearFirst, depthFirst, loadRooms, loadWalls, envFit } from './city_look.js';
import { dressFolk } from './folk.js';

const ENV = 0.4;
async function unzip(buf) { const a = new Uint8Array(buf, 0, 2); return a[0] === 31 && a[1] === 139 ? new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf; }   // 서버가 이미 풀어 보냈으면 그대로
export async function take(url, onProgress) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); if (!onProgress || !r.body) return unzip(await r.arrayBuffer());
  const all = +r.headers.get('content-length') || 0, rd = r.body.getReader(), out = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; onProgress(url, n, all); } return unzip(await new Blob(out).arrayBuffer());
}

export class City {
  constructor(renderer, scene, cam) { this.r = renderer; this.scene = scene; this.cam = cam; this.G = new THREE.Group(); }
  // cut = 건물 안에 들어갔을 때 바깥을 지우는 계산(view.js patchCut), before = 소품 묶음을 합치기 전에 할 일(place.js 가 빌려 갈 것을 챙긴다)
  async load(base, cut, before, onProgress) {
    const at = base + 'assets/neon/', get = (f) => take(at + f);
    const [glb, look, traffic, cars, stalls, folk] = await Promise.all([take(at + 'city_zone_web.glb.gz', onProgress), loadLook(at, this.r), fetch(at + 'traffic.json').then((r) => r.json()), get('cars_near.bin'), get('props_near.bin'), get('crowd_near.bin')]);
    this.look = look; this.theme = look.theme; await Promise.all([loadRooms(look, at), loadWalls(look, at)]);
    this.scene.environment = nightEnv(this.r, look.theme); this.scene.environmentIntensity = ENV; const fit = envFit(this.r, this.scene.environment, ENV); if (fit) look.u.uSh = { value: fit };
    const root = await new Promise((ok, no) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(glb, '', (g) => ok(g.scene), no));
    root.traverse((o) => {
      const m = o.isMesh && o.material; if (!m || m.userData.cut) return; const n = m.name || '';
      if (m.emissive && (m.emissiveMap || m.emissive.getHex() !== 0)) m.emissiveIntensity = /^fac_/.test(n) ? 1.1 : n === 'signs' || n === 'shop' || n === 'led' ? 1.5 : n === 'lamp' ? 2.16 : n === 'rail' ? 0.72 : /^neon_/.test(n) ? 2.4 : 1;
      m.userData.cut = true; cut(m); patchLook(m, look, { reflect: true });
    });
    this.G.add(root, (this.cones = lampCones(look, { strength: 0.06 }))); before(this.G);
    splitStatic(root); this.r.setOpaqueSort(nearFirst(this.cam));
    this.props = new CityProps(root, { ...traffic, walk: [], paths: traffic.paths.filter((p) => p.z > 3) }, null, look); this.props.lights.material.uniforms.tail.value.set(1, 0.12, 0.5);
    this.props.addCars(cars); await this.props.addProps(stalls, look); this.props.addNear(folk, look); dressFolk(this.props);
    this.mirror = new WetMirror(look); this.mirror.collect(root);
    // 하늘: 위는 짙은 남색, 지평선은 안개색이라 먼 건물이 이음 없이 녹는다
    const c = (h) => ({ value: new THREE.Color(h) });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: c(look.theme.sky), hor: c(look.theme.fog) },
      vertexShader: 'varying vec3 v; void main() { v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 v; uniform vec3 top, hor; void main() { gl_FragColor = vec4(mix(hor, top, clamp(v.y / 0.6, 0.0, 1.0)), 1.0); }' }));
    this.sky.name = 'void_sky'; this.sky.frustumCulled = false; this.sky.renderOrder = -30; this.G.add(this.sky);
    return this;
  }
  // 깊이 먼저 찍기: 벽의 앞뒤를 먼저 가려 두면 가려진 벽의 창·방 계산을 하지 않아 빨라진다. 건물 안이거나 벽을 뚫어 보는 동안은 뚫린 자리까지 가려 버리므로 끈다(on = view.js 가 정함)
  deep(on) { if (!this.deepL) { if (!on) return; this.deepL = depthFirst(this.G.children[0]); this.props.depth(); } for (const d of this.deepL) d.visible = on; this.props.deepOn(on); }
  px(v) { for (const o of [this.props.lights, this.props.sky]) if (o) o.material.uniforms.px.value = v; }
  // 장면마다: 차를 움직이고, 보이는 것만 추리고, 젖은 길에 비칠 그림을 한 번 더 그린다. inside = 건물 안(바깥은 보이지 않는다)
  update(dt, inside) {
    const u = this.look.u; this.G.children[0].visible = true; this.cones.visible = this.sky.visible = this.props.group.visible = !inside; for (const o of [this.props.lights, this.props.sky]) if (o) o.visible = !inside;
    if (inside) { u.uRk.value = 0; return; }
    this.sky.position.copy(this.cam.position); this.props.step(dt); if (this.props.sky) this.props.sky.visible = true; u.uT.value += dt; this.props.update(this.cam); this.mirror.render(this.r, this.scene, this.cam, [this.cones], this.props);
  }
}
