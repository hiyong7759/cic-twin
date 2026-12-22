// 뒤따라가는 시점(FLD-10, 시험): 도시에서 러너 등 뒤를 따라가며 마우스로 둘러본다.
// 왜: 위에서 보면 건물이 길과 입구를 가려 길 찾기가 어려웠다(사용자 2026-12-22 "gta6같은 뷰로 하는것도 이상한가?" → "도시에 넣어 봐").
//     싸움터 방은 사방의 적과 바닥 예고가 보여야 하므로 위에서 보는 시점을 그대로 쓴다.
// 화면 전용이다. 규칙부에는 돌려 놓은 이동 방향만 들어간다.
import * as THREE from 'three';

const TURN = 0.0024, LOW = -0.3, HIGH = 1.05;           // 마우스 1픽셀에 도는 각(라디안), 올려다보기·내려다보기 끝
const FAR = 5, EYE = 1.55, UP = 0.2;                    // 러너와의 거리(m), 바라보는 높이(m), 처음 내려다보는 각
const ROOM_FAR = 13, ROOM_UP = 0.72;                    // 일반 건물 안: 벽에 끼지 않게 물러나 비스듬히 내려다본다
const BLEND_S = 0.45, SKIN = 0.35;                      // 두 시점이 바뀌는 시간(초), 벽에서 띄우는 거리(m)

export class Chase {
  constructor() { this.on = false; this.yaw = Math.PI / 2; this.pitch = UP; this.k = 0; this.room = 0; this.dist = FAR; }
  turn(dx, dy) {   // 화면 픽셀만큼 둘러보기
    this.yaw -= dx * TURN; this.pitch = Math.max(LOW, Math.min(HIGH, this.pitch + dy * TURN));
  }
  // 누른 방향(오른쪽 x, 앞 y)을 보고 있는 쪽 기준의 게임 방향으로
  move(x, y) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [c * y + s * x, s * y - c * x]; }
  // 게임 방향을 화면의 오른쪽·아래로(이름표 화살표). 위에서 볼 때는 북쪽이 위
  toView(dx, dy) { if (!this.on) return [dx, -dy]; const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [dx * s - dy * c, -(dx * c + dy * s)]; }
  // 러너에서 카메라 쪽으로 가는 길이 벽에 막히면 그 앞까지만 물러난다
  clear(land, x, y, dx, dy, d) {
    for (let q = 0.4; q <= d; q += 0.1) for (const w of [-0.25, 0, 0.25]) if (land.at(x + dx * q - dy * w, y + dy * q + dx * w) !== 0) return Math.max(0.5, q - SKIN);
    return d;
  }
  // 위에서 보는 카메라(top, 바라보는 곳 look)와 섞어 cam 에 놓는다
  place(cam, top, look, land, rx, ry, rh, zoom, inRoom, now, dt) {
    const go = this.on ? 1 : 0; this.k = now ? go : Math.max(0, Math.min(1, this.k + (go > this.k ? dt : -dt) / BLEND_S));
    this.room = Math.max(0, Math.min(1, this.room + (inRoom ? dt : -dt) / BLEND_S));
    const e = (v) => v * v * (3 - 2 * v), k = e(this.k), r = e(this.room);
    if (k > 0) {
      const p = this.pitch + (Math.max(this.pitch, ROOM_UP) - this.pitch) * r, c = Math.cos(this.yaw), s = Math.sin(this.yaw), far = (FAR + (ROOM_FAR - FAR) * r) * zoom, flat = Math.cos(p);
      const free = inRoom || this.room > 0.5 ? far : this.clear(land, rx, ry, -c, -s, far * flat) / Math.max(flat, 0.2);
      this.dist += (Math.min(free, far) - this.dist) * Math.min(1, dt * (free < this.dist ? 18 : 4));   // 막히면 얼른 다가가고, 트이면 천천히 물러난다
      const at = new THREE.Vector3(rx, rh + EYE, -ry), eye = new THREE.Vector3(rx - c * flat * this.dist, Math.max(rh + 0.35, rh + EYE + Math.sin(p) * this.dist), -(ry - s * flat * this.dist));
      cam.position.copy(top).lerp(eye, k); cam.lookAt(look.clone().lerp(at, k));
    } else { cam.position.copy(top); cam.lookAt(look); }
  }
}
