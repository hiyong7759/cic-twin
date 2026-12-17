// 러너 동작 재생기 — 걷는 중에도 쏘고, 맞고, 물약을 마시게 한다. 규칙은 계산하지 않는다(DGE-09).
// 존재 이유: 러너 glb 에는 걷기·달리기·서 있기(온몸) 말고 윗몸 동작(shot·wave·trap·guard·hurt·drink)과
//   온몸 동작(sweep·roll·down)이 따로 들어 있다. 이름 그대로 한 번 재생하는 일을 한 곳에 모아, 화면(view.js)은
//   사건이 났을 때 fire('shot') 한 줄과 매 프레임 locomote('run') 한 줄만 부른다.
// 방식: 걷기·달리기·서 있기 클립을 아랫몸 / 윗몸 두 벌로 쪼개 따로 재생한다. 윗몸 동작이 오면 윗몸 쪽만 갈아 끼우고
//   발은 그대로 걷게 두며, 온몸 동작(sweep·roll·down)이 오면 둘 다 비운다. (같은 뼈에 두 동작을 겹치면 반반 섞이므로 쪼개서 쓴다)
// 동작 이름과 사건(규칙부 note)의 짝은 scripts/dungeon_art/README.md 「러너 동작」 표.
import * as THREE from 'three';

const UPPER = /^(spine_0[123]|neck_01|Head|clavicle_|upperarm_|lowerarm_|hand_|(index|middle|ring|pinky|thumb)_0)/;
const trackBone = (t) => t.name.split('.')[0];
const part = (clip, upper) => new THREE.AnimationClip(clip.name + (upper ? '@up' : '@low'), clip.duration, clip.tracks.filter((t) => UPPER.test(trackBone(t)) === upper));

export const UPPER_ONLY = ['shot', 'wave', 'trap', 'guard', 'hurt', 'drink'];      // 걷는 중에 겹쳐 쓰는 윗몸 동작
export const FULL_BODY = ['sweep', 'roll', 'down'];                                  // 발까지 쓰는 온몸 동작
const HOLD = new Set(['down']);                                                       // 끝 자세를 유지(쓰러짐)

export class RunnerAnim {
  /** mixer: 러너 AnimationMixer, clips: {이름(소문자): AnimationClip} */
  constructor(mixer, clips) {
    this.mixer = mixer; this.clips = clips;
    this.low = {}; this.up = {};
    for (const n of ['idle', 'walk', 'run']) if (clips[n]) { this.low[n] = mixer.clipAction(part(clips[n], false)); this.up[n] = mixer.clipAction(part(clips[n], true)); }
    this.loco = null; this.shot = null; this.full = null; this.busyUntil = 0; this.fullUntil = 0; this.t = 0;
    mixer.addEventListener('finished', (e) => { if (e.action === this.full && !HOLD.has(e.action._nv)) this._restore(); });      // 온몸 동작이 끝나면 걷기로 돌아온다
  }
  /** 매 프레임 dt 와 함께 부른다 */
  update(dt) { this.t += dt; this.mixer.update(dt); }
  /** 서 있기·걷기·달리기 중 하나. 온몸 동작이 도는 중에는 무시한다 */
  locomote(name) {
    if (this.full || !this.low[name] || this.loco === name) return;
    const prev = this.loco; this.loco = name;
    for (const set of [this.low, this.up]) {
      const next = set[name]; next.enabled = true;
      if (set === this.up && this.shot) { next.setEffectiveWeight(0); next.play(); continue; }      // 윗몸 동작 중이면 윗몸은 아직 비워 둔다
      next.reset().play(); if (prev && set[prev]) set[prev].crossFadeTo(next, 0.2, false); else next.setEffectiveWeight(1);
    }
  }
  /** 한 번 재생하는 동작을 시작한다. 없는 이름은 false */
  fire(name, { speed = 1 } = {}) {
    const clip = this.clips[name]; if (!clip) return false;
    const a = this.mixer.clipAction(clip); a._nv = name;
    a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = HOLD.has(name); a.timeScale = speed; a.enabled = true;
    if (UPPER_ONLY.includes(name)) {
      if (this.shot && this.shot !== a) this.shot.fadeOut(0.08);
      a.setEffectiveWeight(1).fadeIn(0.06).play(); this.shot = a;
      if (this.loco && this.up[this.loco]) this.up[this.loco].fadeOut(0.06);                        // 윗몸 걷기 팔 흔들기는 잠시 끈다
      const dur = clip.duration / speed;
      clearTimeout(this._to); this._to = setTimeout(() => this._upperDone(a), Math.max(0, (dur - 0.15) * 1000));
    } else {                                                                                       // 온몸: 걷기를 모두 비운다
      if (this.full) this.full.stop();
      for (const set of [this.low, this.up]) Object.values(set).forEach((x) => x.fadeOut(0.05));
      if (this.shot) { this.shot.fadeOut(0.05); this.shot = null; }
      a.setEffectiveWeight(1).fadeIn(0.05).play(); this.full = a;
    }
    return true;
  }
  _upperDone(a) {
    if (this.shot !== a) return;
    a.fadeOut(0.15); this.shot = null;
    const u = this.loco && this.up[this.loco]; if (u && !this.full) { u.enabled = true; u.reset().fadeIn(0.15).play(); }
  }
  _restore() {
    const l = this.loco; this.full = null; this.loco = null; if (l) this.locomote(l);
  }
  /** 다시 서게 한다(쓰러짐에서 일어날 때) */
  reset() { if (this.full) { this.full.stop(); this.full = null; } this.shot = null; const l = this.loco || 'idle'; this.loco = null; this.locomote(l); }
}
