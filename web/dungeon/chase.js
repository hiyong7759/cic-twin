// 뒤따라가는 시점(FLD-10): 도시와 보통 건물 안에서 러너 등 뒤를 따라가며 마우스로 둘러본다.
// 왜: 위에서 보면 건물이 길과 입구를 가려 길 찾기가 어려웠다(사용자 2026-12-22 "gta6같은 뷰로 하는것도 이상한가?" → "도시에 넣어 봐").
//     적이 사방에서 몰려오는 곳은 위에서 본다. 어느 곳이 어느 시점인지는 engine/data.js PLACE_VIEW 한 곳에 있다.
//     보통 건물에 들어가도 시점과 거리는 그대로다(사용자 2026-12-23 "아닌 곳에서는 굳이 바뀔 필요 없지 않나?"). 안에서는 그 방 벽 앞까지만 물러난다.
//     벽에 등을 붙이거나 문을 드나들 때도 NEAR 보다 가까이 붙지 않고, 대신 카메라와 러너 사이의 벽을 그리지 않는다(view.js patchCut).
// 화면 전용이다. 규칙부에는 돌려 놓은 이동 방향만 들어간다.
import * as THREE from 'three';

const TURN = 0.0024, LOW = -0.3, HIGH = 1.05;           // 마우스 1픽셀에 도는 각(라디안), 올려다보기·내려다보기 끝
const FAR = 5, EYE = 1.55, UP = 0.2;                    // 러너와의 거리(m), 바라보는 높이(m), 처음 내려다보는 각
const NEAR = 2.2;                                       // 벽에 막혀도 이만큼은 떨어진다(m). 더 붙으면 러너 뒤통수만 보인다
const HOLD_S = 0.7;                                     // 트인 뒤 물러나기까지 기다리는 시간(초)
const FOLLOW = 18, LOOK_S = 0.028;                      // 러너를 따라가는 빠르기(1/초. 달릴 때 0.6 m 쯤 뒤처졌다가 멈추면 따라붙는다), 둘러보기를 고르게 하는 시간(초)
const RISE_S = [0.5, 1.1];                              // 싸움터에 들어설 때 등 뒤에 머무는 시간, 위로 떠오르는 시간(초)
const BLEND_S = 0.45, SKIN = 0.35;                      // 두 시점이 바뀌는 시간(초), 벽에서 띄우는 거리(m)

// 카메라가 따라가는 점. 러너는 누르는 즉시 최고 빠르기로 걷고 벽에 스치면 뚝뚝 끊기므로, 거기에 바로 붙이면 화면 전체가 튄다
// (사용자 2026-12-22 "왜 이렇게 흔들려 화면이", "아직도 조금 덜컹거리는"). 빠르기가 이어지게 가속하며 따라가고, 지나치지는 않는다
export class Follow {
  constructor() { this.p = null; this.v = [0, 0, 0]; }
  step(to, dt, snap) {
    if (snap || !this.p) { this.p = to.slice(); this.v = [0, 0, 0]; return this.p; }
    const e = Math.exp(-FOLLOW * dt); for (let i = 0; i < 3; i++) { const d = this.p[i] - to[i], m = (this.v[i] + FOLLOW * d) * dt; this.p[i] = to[i] + (d + m) * e; this.v[i] = (this.v[i] - FOLLOW * m) * e; }
    return this.p;
  }
}

export class Chase {
  constructor() { this.on = false; this.yaw = Math.PI / 2; this.pitch = UP; this.k = 0; this.dist = this.goal = FAR; this.vel = this.wait = this.hole = 0; this.sy = this.yaw; this.sp = this.pitch; }
  turn(dx, dy) {   // 화면 픽셀만큼 둘러보기
    this.yaw -= dx * TURN; this.pitch = Math.max(LOW, Math.min(HIGH, this.pitch + dy * TURN));
  }
  // 누른 방향(오른쪽 x, 앞 y)을 보고 있는 쪽 기준의 게임 방향으로
  move(x, y) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [c * y + s * x, s * y - c * x]; }
  // 게임 방향을 화면의 오른쪽·아래로(이름표 화살표). 위에서 볼 때는 북쪽이 위
  toView(dx, dy) { if (!this.on) return [dx, -dy]; const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [dx * s - dy * c, -(dx * c + dy * s)]; }
  // 러너에서 카메라 쪽으로 가는 길이 벽에 막히면 그 앞까지만 물러난다
  clear(land, occ, x, y, h, dx, dy, rise, d) {
    let far = occ.free(x, y, h, dx, dy, rise, d + SKIN) - SKIN;
    for (let q = 0.4; q < far; q += 0.2) if (land.at(x + dx * q, y + dy * q) >= 2) { far = Math.min(far, q + 0.6); break; }   // 벽 그림이 뚫린 가게 앞에서도 건물 안으로 들어가지 않게
    return Math.max(0.5, far);
  }
  // 건물 안: 그 건물 칸을 벗어나기 바로 앞까지
  inside(land, b, x, y, dx, dy, d) { for (let q = 0.2; q < d; q += 0.2) if (land.at(x + dx * q, y + dy * q) !== b + 2) return q - 0.3; return d; }
  // 싸움터에 들어설 때(FLD-10): 도시에서 보던 그대로 등 뒤에서 시작해 위로 떠오른다.
  // 왜: 문을 넘자마자 위에서 보면 러너와 방의 크기가 한순간에 달라져 딴 곳 같았다(사용자 2026-12-31 "밖에서 보는 것과 … 안으로 들어갔을 때 크기나 이런 게 너무 차이가 나서 이질감")
  rise() { this.up = RISE_S[0] + RISE_S[1]; this.yaw = this.sy = Math.PI / 2; this.pitch = this.sp = UP; this.dist = this.goal = FAR; this.vel = this.wait = 0; }
  // 위에서 보는 카메라(top, 바라보는 곳 look)와 섞어 cam 에 놓는다. b = 러너가 있는 건물(밖이면 -1). this.hole = 카메라에서 이 거리 안의 벽은 그리지 않는다
  place(cam, top, look, land, occ, rx, ry, rh, zoom, b, now, dt) {
    const go = this.on ? 1 : 0; this.k = now ? go : Math.max(0, Math.min(1, this.k + (go ? dt : -dt) / BLEND_S));   // 다 바뀐 뒤에는 끝값에 머문다(오르내리면 화면이 떨린다)
    const up = this.up > 0; if (up) { this.up -= dt; this.k = Math.max(0, Math.min(1, this.up / RISE_S[1])); }
    const e = (v) => v * v * (3 - 2 * v), k = e(this.k);
    // 마우스 신호는 장면마다 몰리거나 비어 있어 그대로 쓰면 도는 빠르기가 들쭉날쭉하다. 아주 짧게 고른다
    const g = now ? 1 : 1 - Math.exp(-dt / LOOK_S); this.sy += Math.atan2(Math.sin(this.yaw - this.sy), Math.cos(this.yaw - this.sy)) * g; this.sp += (this.pitch - this.sp) * g;
    if (k > 0) {
      const p = this.sp, c = Math.cos(this.sy), s = Math.sin(this.sy), far = FAR * zoom, flat = Math.cos(p);
      const room = up ? far * flat : b >= 0 ? this.inside(land, b, rx, ry, -c, -s, far * flat) : this.clear(land, occ, rx, ry, rh + EYE, -c, -s, Math.tan(p), far * flat), free = Math.max(NEAR, room / Math.max(flat, 0.2));
      // 막히면 바로 다가가고, 트여도 HOLD_S 동안은 기다렸다 물러난다 — 기둥·간판을 지날 때마다 들락날락하지 않게. 속도까지 이어서 움직여 툭 끊기지 않는다
      const q = Math.min(free, far); this.wait -= dt; if (q < this.goal || this.wait <= 0) { if (q < this.goal - 0.02) this.wait = HOLD_S; this.goal = q; } else if (q < this.goal + 0.02) this.wait = HOLD_S;
      if (now) { this.dist = this.goal; this.vel = 0; } else if (dt > 0) { const w = 2 / (this.goal < this.dist ? 0.16 : 0.5), x = w * dt, f = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = this.dist - this.goal, m = (this.vel + w * d) * dt; this.vel = (this.vel - w * m) * f; this.dist = this.goal + (d + m) * f; }
      const at = new THREE.Vector3(rx, rh + EYE, -ry), eye = new THREE.Vector3(rx - c * flat * this.dist, Math.max(rh + 0.35, rh + EYE + Math.sin(p) * this.dist), -(ry - s * flat * this.dist));
      this.hole = b < 0 && room / Math.max(flat, 0.2) < this.dist - 0.05 ? this.dist - 0.3 : 0;
      cam.position.copy(top).lerp(eye, k); cam.lookAt(look.clone().lerp(at, k));
    } else { this.hole = 0; cam.position.copy(top); cam.lookAt(look); }
  }
}
