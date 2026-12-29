// 화질을 저절로 맞추는 셈(SCN-11). 화면과 떼어 둔 까닭: 이 셈은 기기 속도에 달려 있어, 시각을 넣어 돌려 봐야 확인할 수 있다(tests/game/pace.test.mjs).
// 움직이는 장마다 걸린 시간(ms)을 넣으면 서른 장씩 모아 판단하고, 바꿀 것이 있으면 true 를 준다. 숫자는 보고 정함(근거 없음)
const N = 30, SLOW = 30, FAST = 19, CALM = 10, SCALES = [1, 0.8, 0.65];

/** level 0 낮음 ~ 2 높음, step = 낮음에서도 느릴 때 움직이는 동안의 해상도를 더 줄인 걸음, best = 올라갈 수 있는 끝, stop = 올려 봤더니 느렸다(다시 안 올린다) */
export function createPace({ level = 1, step = 0, best = 1, stop = false } = {}) {
  const s = { level, step, stop }; let buf = [], calm = 0, rose = false, trial = null, locked = false;
  const down = () => (s.level > 0 ? (s.level--, true) : s.step < SCALES.length - 1 ? (s.step++, true) : false);
  const up = () => (s.step > 0 ? (s.step--, true) : s.level < best ? (s.level++, true) : false);
  return {
    get level() { return s.level; }, get scale() { return s.level === 0 ? SCALES[s.step] : 1; }, get state() { return { ...s }; },
    feed(dt) {
      buf.push(Math.min(dt, 400)); if (buf.length < N) return false;
      const a = buf.sort((x, y) => x - y).slice(0, N - 3), avg = a.reduce((x, y) => x + y, 0) / a.length; buf = [];   // 자료를 받다 한두 장 늦은 것은 뺀다 — 그것까지 세면 잠깐 버벅인 기기가 내내 낮은 화질로 남는다
      if (trial) {                                                                    // 방금 내렸다. 그대로면 느려서가 아니라 기기가 초당 30장으로 묶어 둔 것(절전) → 되돌리고 이번에는 더 내리지 않는다
        const t = trial; trial = null;
        if (t.avg < 36 && Math.abs(avg - t.avg) < 1.5) { s.level = t.level; s.step = t.step; locked = true; return true; }
      }
      if (avg > SLOW) {
        calm = 0; if (locked && avg < 36) return false;
        if (rose) { rose = false; s.stop = true; return down(); }
        const was = { avg, level: s.level, step: s.step }; if (!down()) return false; trial = was; return true;
      }
      if (avg > FAST || s.stop || locked) { calm = 0; return false; }
      if (++calm < CALM) return false;                                                // 삼백 장 내내 빠르면 한 걸음 올려 본다
      calm = 0; if (!up()) return false; rose = true; return true;
    },
  };
}
