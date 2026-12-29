// 불러오기 지킴이 — 휴대폰이면 PC 게임이라고 먼저 알리고, 게임을 받는 동안 막히면 까닭과 「다시 시도」를 보인다.
// 존재 이유: 게임 코드(main.js)를 받지 못하면 코드 안에 있는 안내도 뜨지 못해, 「불러오는 중」에서 말없이 멈췄다. 그래서 이 파일만 따로 먼저 읽는다(DGE-11)
// 존재 이유(휴대폰 안내): 키보드·마우스 게임이라 휴대폰으로 열면 첫 화면에서 막힌다. 게임을 내려받기 전에 알리고 지도로 돌아갈 길을 준다(사용자 2026-12-29 "안내 넣고 합쳐", DGE-12)
// 바뀌는 정보: 없음. #msg(불러오는 화면)만 본다. 불러오기가 끝나면 스스로 멈춘다
{
  const msg = () => document.querySelector('#msg'), make = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
  const again = () => { const b = make('button', '다시 시도'); b.addEventListener('click', () => location.reload()); return b; };
  // 못 받은 파일 이름을 작게 적는다. 그림을 못 받으면 오류가 글 없이 사건으로만 온다
  const why = (e) => { const u = e?.target?.src; return u ? `받지 못한 파일: ${u.split('?')[0].split('/').pop()}` : String(e?.message || e || ''); };
  window.bootFail = (e) => {
    const m = msg(); if (!m || m.classList.contains('bad')) return; m.classList.add('bad'); m.querySelector('.lslow')?.remove();
    const b = again(); m.querySelector('.lt').replaceChildren('불러오지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요. 진행은 지워지지 않습니다.', make('small', why(e)), b); b.focus();
  };
  addEventListener('error', (e) => { if (e.target instanceof HTMLScriptElement) addEventListener('DOMContentLoaded', () => window.bootFail(e)), document.readyState !== 'loading' && window.bootFail(e); }, true);
  // 받기가 멎으면(끊긴 와이파이처럼 실패도 안 하고 기다리기만 할 때) 15초 뒤에 알린다. 기다리면 이어질 수도 있으므로 화면은 그대로 두고, 다시 움직이면 거둔다
  // 다 받고 도시를 켜는 동안(90% 부터)은 느린 컴퓨터가 일하는 중이라 말하지 않는다
  let seen = '', still = 0;
  const watch = setInterval(() => {
    const m = msg(); if (!m || m.classList.contains('phone')) return; if (m.hidden || m.classList.contains('bad')) return clearInterval(watch);
    const w = m.querySelector('.lb i').style.width, now = w + m.querySelector('.lt').textContent, old = m.querySelector('.lslow');
    if (now !== seen || parseFloat(w) >= 90) { seen = now; still = 0; old?.remove(); return; }
    if (++still < 15 || old) return;
    const box = make('div', '평소보다 오래 걸리고 있습니다. 더 기다려도 되고, 인터넷이 끊겼다면 다시 시도해 주세요.'); box.className = 'lslow'; box.append(again()); m.append(box);
  }, 1000);
  // 게임 코드를 부른다. 화면 틀이 다 읽힌 뒤에 불러야 코드가 찾는 자리들이 있다
  const start = () => { const s = document.createElement('script'); s.type = 'module'; s.src = './main.js'; document.head.append(s); };
  // 손가락으로만 쓰는 기기인가: 마우스가 아예 없거나, 손가락이 먼저인 작은 화면(펜이 있는 휴대폰은 마우스가 있다고 답한다). 터치 되는 노트북은 마우스가 있어 걸리지 않는다
  const has = (q) => matchMedia(q).matches, phone = has('(pointer: coarse)') && (!has('(any-pointer: fine)') || Math.min(screen.width, screen.height) < 600);
  const tell = () => {
    const m = msg(), lt = m.querySelector('.lt'), box = make('div', ''), back = make('a', '현실 지도로 돌아가기'), go = make('button', '그래도 열기'); m.classList.add('phone'); box.className = 'ask'; back.href = '../';
    go.addEventListener('click', () => { m.classList.remove('phone'); lt.textContent = '불러오는 중'; start(); });
    box.append(make('b', 'PC에서 하는 게임입니다'), make('p', '키보드와 마우스, 또는 컨트롤러로 움직입니다. 손가락으로는 할 수 없습니다. 컴퓨터에서 이 주소를 열어 주세요.'), make('code', location.host + location.pathname), back, go); lt.replaceChildren(box);
  };
  addEventListener('DOMContentLoaded', phone ? tell : start);
}
