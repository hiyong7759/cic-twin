/* @ds-bundle: {"format":4,"namespace":"Gage","components":[{"name":"Page"},{"name":"Photo"},{"name":"Hero"},{"name":"StatusRow"},{"name":"ActionBar"},{"name":"Notice"},{"name":"Layout"},{"name":"Main"},{"name":"Aside"},{"name":"Section"},{"name":"Intro"},{"name":"ItemList"},{"name":"FactList"},{"name":"ChipList"},{"name":"PeopleList"},{"name":"MedHours"},{"name":"WayBlock"},{"name":"FaqList"},{"name":"PhotoGrid"},{"name":"Footer"},{"name":"Highlights"},{"name":"SectionNav"}]} */
(function () {
  var React = window.React, h = React.createElement, F = React.Fragment;
  function cx() { return Array.prototype.filter.call(arguments, Boolean).join(' '); }
  function only(show) { return show === 'narrow' ? 'hp-only-narrow' : show === 'wide' ? 'hp-only-wide' : ''; }
  function fmt(pr) { return !pr ? '' : (/~$/.test(pr) ? pr.slice(0, -1) + '부터' : pr); }


  /* ===== 변주 층 (Variation layer) =====
     기본 시스템은 한 가지 모습이다. 이 층은 가게 번호(shopId)로 고정된 '작은 차이'만 얹는다. 층을 빼면(industry를 안 주면) 기본 모습이 그대로 나온다.
     모든 후보는 읽기 기준(글자 4.5:1)을 미리 통과한 것만 담았다. 후보 밖의 값은 만들 수 없다. */
  var VAR = (function () {
    var ACCENTS = { blue: ['#0071E3', '#0066CC'], teal: ['#00796B', '#00695C'], green: ['#1F7A3E', '#1B6B37'], amber: ['#B45309', '#9A4607'], red: ['#C62828', '#B02323'], rose: ['#BE185D', '#A3144F'], violet: ['#6D28D9', '#5B21B6'], graphite: ['#1D1D1F', '#1D1D1F'] };
    var TINTS = { neutral: ['#F5F5F7', '#D2D2D7'], warm: ['#F7F4EF', '#DDD7CC'], cool: ['#F1F5F9', '#D3DAE3'] };
    var SHAPES = { soft: {}, crisp: { '--r-card': '16px', '--r-photo': '16px', '--r-thumb': '12px', '--r-pill': '12px' } };
    var INDUSTRIES = {
      food: { name: '음식점·카페', accents: ['red', 'amber', 'green'], tints: ['warm', 'neutral'], shapes: ['soft', 'soft', 'crisp'], heroes: ['split', 'wide'], copy: { open: '영업 중', closed: '오늘 휴무', primary: '예약·문의', list: '메뉴', picks: true } },
      beauty: { name: '미용·뷰티', accents: ['rose', 'graphite', 'violet'], tints: ['warm', 'neutral'], shapes: ['soft', 'crisp'], heroes: ['split', 'wide'], copy: { open: '영업 중', closed: '오늘 휴무', primary: '예약·문의', list: '가격표' } },
      edu: { name: '학원·운동', accents: ['blue', 'green', 'violet'], tints: ['neutral', 'cool'], shapes: ['soft', 'crisp'], heroes: ['split'], copy: { open: '운영 중', closed: '오늘 휴무', primary: '상담 문의', list: '수업' } },
      med: { name: '병의원·약국', accents: ['blue', 'teal', 'green'], tints: ['cool', 'neutral'], shapes: ['soft', 'crisp'], heroes: ['split'], copy: { open: '진료 중', closed: '오늘 휴진', primary: '진료 예약', list: '' } },
      shop: { name: '가게·생활서비스', accents: ['amber', 'teal', 'rose', 'red'], tints: ['warm', 'neutral'], shapes: ['soft', 'crisp'], heroes: ['split', 'wide'], copy: { open: '영업 중', closed: '오늘 휴무', primary: '전화', list: '상품', picks: true } },
      office: { name: '사무·전문직', accents: ['blue', 'graphite', 'teal'], tints: ['cool', 'neutral'], shapes: ['crisp', 'soft'], heroes: ['split'], copy: { open: '상담 가능', closed: '오늘 휴무', primary: '상담 문의', list: '업무' } }
    };
    function hash(s) { var x = 2166136261; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
    function pick(list, seed, dial, salt) { return list[hash(seed + ':' + dial + ':' + salt) % list.length]; }
    /* resolve(업종, 가게 번호, 다시 뽑기 값, 직접 지정) → 이 가게의 변주. 같은 입력은 늘 같은 결과. */
    function resolve(industry, shopId, salt, fixed) {
      var d = INDUSTRIES[industry]; if (!d) return null;
      var seed = String(shopId || industry), s = salt || 0, f = fixed || {};
      var ids = {
        accent: f.accent && ACCENTS[f.accent] ? f.accent : pick(d.accents, seed, 'accent', s),
        tint: f.tint && TINTS[f.tint] ? f.tint : pick(d.tints, seed, 'tint', s),
        shape: f.shape && SHAPES[f.shape] ? f.shape : pick(d.shapes, seed, 'shape', s),
        hero: f.hero || pick(d.heroes, seed, 'hero', s)
      };
      var vars = { '--accent': ACCENTS[ids.accent][0], '--link': ACCENTS[ids.accent][1], '--tint': TINTS[ids.tint][0], '--line': TINTS[ids.tint][1] };
      var sh = SHAPES[ids.shape]; for (var k in sh) vars[k] = sh[k];
      return { industry: industry, ids: ids, vars: vars, copy: d.copy, label: [ids.accent, ids.tint, ids.shape, ids.hero].join(' · ') };
    }
    return { resolve: resolve, INDUSTRIES: INDUSTRIES, ACCENTS: ACCENTS, TINTS: TINTS, SHAPES: SHAPES };
  })();

  /* 가게 페이지 바깥 틀. 넓이에 따라 PC·모바일 배치가 바뀐다(컨테이너 쿼리). */
  function Page(p) {
    /* industry·shopId를 주면 변주 층이 켜진다(색·면·모서리·첫 화면 배치). 안 주면 기본 모습. */
    var v = p.variation || (p.industry ? VAR.resolve(p.industry, p.shopId, p.salt, p.fixed) : null);
    return h('div', { className: cx('hp', p.className), style: v ? v.vars : undefined, 'data-hero': v ? v.ids.hero : undefined, 'data-industry': v ? v.industry : undefined, 'data-variant': v ? v.label : undefined }, p.children);
  }
  /* 사진. src가 없으면 조용한 회색 자리만 보인다. */
  function Photo(p) {
    return h('div', { className: cx('hp-photo', p.className) },
      p.src ? h('img', { src: p.src, alt: p.alt || '', loading: 'lazy' }) : h('span', { className: 'hp-photo__empty' }, '사진'));
  }
  /* 첫 화면: 왼쪽(PC)·위(모바일)에 이름·상태·버튼, 오른쪽·아래에 큰 사진 하나. children = StatusRow, ActionBar. */
  function Hero(p) {
    var has = p.hasPhoto !== false;
    return h('header', { className: cx('hp-hero', has ? 'has-photo' : 'no-photo') },
      h('div', { className: 'hp-wrap hp-hero__in' },
        h('div', { className: 'hp-hero__text' },
          p.kind ? h('div', { className: 'hp-kind' }, h('i', { className: 'hp-kind__icon', 'aria-hidden': 'true' }), h('span', null, p.kind)) : null,
          h('h1', null, p.name),
          p.tagline ? h('p', { className: 'hp-tagline' }, p.tagline) : null,
          p.children),
        has ? h(Photo, { className: 'hp-hero__photo', src: p.photo, alt: p.photoAlt || p.name }) : null,
        h('div', { className: 'hp-hero__deco', 'aria-hidden': 'true' }, h('i', null))));
  }
  function StatusRow(p) {
    var st = p.state || 'open';
    return h('div', { className: 'hp-status' },
      h('div', { className: 'hp-open hp-open--' + st }, h('i', { 'aria-hidden': 'true' }), p.label),
      p.verified ? h('div', { className: 'hp-verified' }, p.verified) : null);
  }
  /* 첫 번째 버튼만 파란 알약(주 버튼). 나머지는 연한 회색 알약. */
  function ActionBar(p) {
    var a = p.actions || [];
    return h('div', { className: cx('hp-actions', only(p.show)) },
      a.map(function (x) { return h('a', { key: x.label, href: x.href || '#', className: cx('hp-btn', x.primary && 'hp-btn--primary') }, x.label); }));
  }
  function Notice(p) { return h('div', { className: 'hp-notice', role: 'note' }, h('b', null, '공지 · ' + p.period), p.text); }
  function Layout(p) { return h('div', { className: 'hp-wrap hp-body' }, p.children); }
  function Main(p) { return h('div', { className: 'hp-main' }, p.children); }
  function Aside(p) { return h('aside', { className: 'hp-aside hp-only-wide', 'aria-label': '가게 정보' }, p.children); }
  function Section(p) {
    return h('section', { id: p.id, className: cx('hp-sec', only(p.show)) }, p.title ? h('h2', null, p.title) : null, p.children);
  }
  function Intro(p) { return h('p', { className: 'hp-intro' }, p.text); }
  function ItemList(p) {
    return h('ul', { className: 'hp-menu' }, (p.items || []).map(function (i) {
      return h('li', { key: i.name, className: 'hp-line' },
        h('div', { className: 'hp-line__row' },
          h('span', { className: 'hp-line__name' }, i.name, i.star ? h('b', { className: 'hp-star' }, '대표') : null),
          i.price ? h('span', { className: 'hp-price' }, fmt(i.price)) : null),
        i.desc ? h('div', { className: 'hp-sub' }, i.desc) : null);
    }));
  }
  function FactList(p) {
    return h('div', { className: cx('hp-facts', 'hp-card', only(p.show)) },
      p.title ? h('h3', null, p.title) : null,
      h('dl', null, (p.rows || []).map(function (r) { return h(F, { key: r.k }, h('dt', null, r.k), h('dd', null, r.v)); })));
  }
  function ChipList(p) { return h('ul', { className: 'hp-chips' }, (p.items || []).map(function (c) { return h('li', { key: c }, c); })); }
  function PeopleList(p) {
    return h('ul', { className: 'hp-people' }, (p.people || []).map(function (x) {
      return h('li', { key: x.name }, h('i', { 'aria-hidden': 'true' }, x.name.charAt(0)), h('div', null, x.name, h('small', null, x.role + (x.line ? ' · ' + x.line : ''))));
    }));
  }
  function MedHours(p) { return h('div', { className: 'hp-med' }, h(ChipList, { items: p.subjects }), h(FactList, { rows: p.rows })); }
  function WayBlock(p) {
    return h('div', { className: cx('hp-way', 'hp-card', only(p.show)) },
      p.title ? h('h3', null, p.title) : null,
      h('div', { className: 'hp-way__line' }, h('b', null, p.floor), ' · ', p.enter),
      p.park ? h('div', { className: 'hp-way__line' }, '주차 ' + p.park) : null,
      h('a', { className: 'hp-link', href: p.href || '#' }, p.mapLabel || '3D 지도에서 건물 보기'));
  }
  function FaqList(p) {
    return h('div', { className: 'hp-faq' }, (p.items || []).map(function (q, i) {
      return h('details', { key: q.q, open: i === 0 && p.openFirst !== false }, h('summary', null, q.q), h('p', null, q.a));
    }));
  }
  /* photos = 사진 주소 목록(없으면 count 만큼 회색 자리) */
  function PhotoGrid(p) {
    var src = p.photos || [], n = Math.min(src.length || p.count || 2, 6), a = [];
    n = n - (n % 2); /* 짝수 장만: 마지막 홀로 남는 한 장은 뺀다 */
    for (var i = 0; i < n; i++) a.push(h(Photo, { key: i, className: 'hp-grid__item', src: src[i], alt: '' }));
    return h('div', { className: 'hp-grid' }, a);
  }
  function Footer(p) { return h('footer', { className: 'hp-wrap hp-foot' }, p.text || ('© ' + (p.year || new Date().getFullYear()) + (p.name ? ' ' + p.name : '') + '. All rights reserved.')); }
  /* 업종 요소: 대표 메뉴·상품을 큰 카드 최대 3개로(음식점·가게). 대표 표시한 항목이 2개 이상일 때만 쓴다. */
  function Highlights(p) {
    var it = (p.items || []).slice(0, 3);
    return h('ul', { className: 'hp-picks', style: { '--n': it.length } }, it.map(function (i) {
      return h('li', { key: i.name, className: 'hp-pick' }, h('b', { className: 'hp-pick__tag' }, '대표'), h('div', { className: 'hp-pick__name' }, i.name),
        i.desc ? h('div', { className: 'hp-sub' }, i.desc) : null, i.price ? h('div', { className: 'hp-pick__price' }, fmt(i.price)) : null);
    }));
  }


  /* 목차 눈금: 화면 오른쪽 가장자리에 구역 수만큼의 눈금만 보이고, 지금 보는 구역의 눈금이 파랗게 길어진다.
     눈금에 마우스를 올리거나 누르면 전체 목차가 펼쳐지고, 고르면 그 구역으로 이동한 뒤 접힌다.
     items = [{id, label}] (구역 3개 미만이면 숨김). Section 의 id 와 맞춘다. show 를 쓰는(한쪽 화면에만 보이는) 구역은 넣지 않는다.
     inline 은 설명·미리보기용(화면에 붙지 않고 제자리에 그림). */
  function SectionNav(p) {
    var items = p.items || [];
    var s1 = React.useState(p.current || null), active = s1[0], setActive = s1[1];
    var s2 = React.useState(!!p.defaultOpen), open = s2[0], setOpen = s2[1];
    var ref = React.useRef(null);
    var key = items.map(function (i) { return i.id; }).join('|');
    React.useEffect(function () {
      if (items.length < 3) return undefined;
      var raf = 0;
      function update() {
        raf = 0;
        var line = window.innerHeight * 0.3, cur = null, found = false;
        for (var i = 0; i < items.length; i++) {
          var el = document.getElementById(items[i].id);
          if (!el) continue;
          found = true;
          if (el.getBoundingClientRect().top <= line) cur = items[i].id;
        }
        var atEnd = window.scrollY > 0 && Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 2;
        if (found && atEnd) { for (var k = items.length - 1; k >= 0; k--) { if (document.getElementById(items[k].id)) { cur = items[k].id; break; } } }
        if (found) setActive(cur);
      }
      function on() { if (!raf) raf = window.requestAnimationFrame(update); }
      function down(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
      function esc(e) { if (e.key === 'Escape') setOpen(false); }
      window.addEventListener('scroll', on, true); window.addEventListener('resize', on);
      document.addEventListener('pointerdown', down); document.addEventListener('keydown', esc); update();
      return function () {
        window.removeEventListener('scroll', on, true); window.removeEventListener('resize', on);
        document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', esc);
        if (raf) window.cancelAnimationFrame(raf);
      };
    }, [key]);
    if (items.length < 3) return null;
    function go(id) {
      return function (e) {
        var el = document.getElementById(id); setOpen(false); if (!el) return;
        e.preventDefault();
        var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); setActive(id);
      };
    }
    var cur = items.filter(function (i) { return i.id === active; })[0];
    return h('div', { className: cx('hp-rail', p.inline && 'hp-rail--inline'), ref: ref },
      h('nav', {
        className: 'hp-rail__box', 'data-open': open ? 'true' : 'false', 'aria-label': '페이지 안 이동',
        onPointerEnter: function (e) { if (e.pointerType === 'mouse') setOpen(true); },
        onPointerLeave: function (e) { if (e.pointerType === 'mouse') setOpen(false); }
      },
        h('button', { type: 'button', className: 'hp-rail__ticks', 'aria-expanded': open ? 'true' : 'false', 'aria-label': '목차 열기' + (cur ? ', 현재 ' + cur.label : ''), onClick: function () { setOpen(!open); } },
          items.map(function (i) { return h('span', { key: i.id, className: 'hp-rail__tick', 'data-on': active === i.id ? 'true' : undefined, 'aria-hidden': 'true' }); })),
        h('ul', { className: 'hp-rail__list' }, items.map(function (i) {
          return h('li', { key: i.id }, h('a', { href: '#' + i.id, onClick: go(i.id), 'aria-current': active === i.id ? 'true' : undefined }, i.label));
        }))));
  }

  window.Gage = { Page: Page, Photo: Photo, Hero: Hero, StatusRow: StatusRow, ActionBar: ActionBar, Notice: Notice, Layout: Layout, Main: Main, Aside: Aside, Section: Section, Intro: Intro, ItemList: ItemList, FactList: FactList, ChipList: ChipList, PeopleList: PeopleList, MedHours: MedHours, WayBlock: WayBlock, FaqList: FaqList, PhotoGrid: PhotoGrid, Footer: Footer, Highlights: Highlights, SectionNav: SectionNav, Variation: VAR };
})();
