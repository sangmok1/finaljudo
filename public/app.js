(() => {
  'use strict';
  const IC = window.ICONS || {};
  let C = window.__C__ || {}, S = C.site || {}, EDIT = false, GAL = [];
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  // GitHub Pages 데모처럼 하위 경로에서 열 때: window.__BASE__ = '/저장소이름'
  const BASE = String(window.__BASE__ || '').replace(/\/$/, '');
  const url = u => { u = String(u || '').trim(); return /^(https?:\/\/|\/uploads\/|data:image\/)/i.test(u) ? u : ''; };
  const telOf = p => String(p || '').replace(/[^\d+]/g, '');
  const has = a => Array.isArray(a) && a.length > 0;
  const getP = p => p.split('.').reduce((o, k) => o == null ? o : o[k], C);
  // 아이콘: 라인 아이콘 이름이면 SVG, 아니면 이모지/글자로 표시
  // 아이콘 값: 라인 아이콘 이름 / 이모지·글자 / 직접 올린 이미지 주소
  const isImg = v => /^(\/uploads\/|https?:\/\/|data:image\/)/.test(String(v || ''));
  const icon = n => isImg(n) ? `<img class="ic img" src="${esc(n)}" alt="" aria-hidden="true">`
    : n && !IC[n] ? `<span class="ic emo" aria-hidden="true">${esc(n)}</span>`
    : `<svg viewBox="0 0 24 24" class="ic" aria-hidden="true">${(IC[n] || IC.dojo || ['', ''])[1]}</svg>`;
  const ext = 'target="_blank" rel="noopener"';
  const DAY_ALL = ['월', '화', '수', '목', '금', '토', '일'];
  const TODAY = ['일', '월', '화', '수', '목', '금', '토'][new Date().getDay()];
  const NM = () => S.name || '';
  const MARK = () => isImg(S.mark) ? `<img class="mk-img" src="${esc(S.mark)}" alt="">` : esc(S.mark || '柔');
  const fmtDate = d => (d || '').replace(/-/g, '.');

  // ---------- 편집 모드용 표시 (관리자 모드일 때만 속성이 붙음) ----------
  const E = (p, t) => EDIT ? ` data-e="${p}" data-et="${t || 'text'}"` : '';      // 글자 수정
  const LI = (l, i) => EDIT ? ` data-li="${l}" data-i="${i}"` : '';                 // 목록 항목
  const FORM = f => EDIT ? ` data-form="${f}"` : '';                                 // 묶음 수정
  const ADD = (l, label) => EDIT ? `<div class="ed-addrow"><button type="button" class="ed-add" data-add="${l}">＋ ${label} 추가</button></div>` : '';
  const T = (k, d) => (S.titles || {})[k] || d;
  // 고정 문구(버튼·라벨 등): 관리자 모드에선 눌러서 바꿀 수 있음 → site.titles[k]
  const X = (k, d) => EDIT ? `<span data-e="site.titles.${k}" data-et="text" data-def="${esc(d)}">${esc(T(k, d))}</span>` : esc(T(k, d));
  const head = (k, eb, d, sub = '') => `<div class="sec-head reveal"><p class="eyebrow">${X('eb_' + k, eb)}</p><h2${E('site.titles.' + k, 'title')}${EDIT ? ` data-def="${esc(d)}"` : ''}>${rich(T(k, d))}</h2>${sub}</div>`;
  const empty = msg => `<div class="empty-state reveal"><span class="mk">${MARK()}</span><p>${EDIT ? '비어 있어요. 아래 ＋ 버튼으로 추가하세요.' : msg}</p></div>`;
  // 사진 칸: 관리자 모드에선 비어 있어도 "사진 넣기" 칸을 보여줌
  function imgSlot(p, size, cls, alt, max, fallback) {
    const u = url(getP(p));
    if (!u && !EDIT) return fallback ? `<div class="${cls}">${fallback}</div>` : '';
    const attr = EDIT ? ` data-img="${p}" data-size="${size}" data-max="${max || 1600}"` : '';
    return `<div class="${cls}${u ? '' : ' img-empty'}"${attr}>${u ? `<img src="${esc(u)}" alt="${esc(alt)}" loading="lazy">`
      : (fallback || '') + `<div class="ph-hint"><b>📷 사진 넣기</b><small>끌어다 놓거나 클릭<br>권장 ${size}</small></div>`}</div>`;
  }

  // ---------- 메뉴 / 라우팅 ----------
  const MENU_DEF = [
    { id: 'introduction', label: '소개', en: 'Introduction', sub: [['profile', '관장 프로필'], ['location', '오시는 길']] },
    { id: 'lesson', label: '수업안내', en: 'Lesson', sub: [['program', '프로그램'], ['timetable', '시간표']] },
    { id: 'contact', label: '상담안내', en: 'Contact', sub: [] },
    { id: 'board', label: '게시판', en: 'Board', sub: [['notice', '공지사항'], ['gallery', '갤러리']] }
  ];
  // 관리자가 바꾼 메뉴 이름·순서·숨김(site.menu)을 기본 메뉴에 덮어씀. 하위 메뉴는 [id, 이름, 숨김]
  function buildMenu() {
    const cfg = Array.isArray(S.menu) ? S.menu : [], at = (arr, id) => arr.findIndex(x => x && x.id === id);
    return MENU_DEF.map((d, di) => {
      const ci = at(cfg, d.id), c = ci >= 0 ? cfg[ci] : {}, sc = Array.isArray(c.sub) ? c.sub : [];
      const sub = d.sub.map((s, si) => { const k = at(sc, s[0]), x = k >= 0 ? sc[k] : {}; return [s[0], (x.label || '').trim() || s[1], !!x.hide, k >= 0 ? k : 100 + si, s[1]]; })
        .sort((a, b) => a[3] - b[3]);
      return { id: d.id, label: (c.label || '').trim() || d.label, en: (c.en || '').trim() || d.en, hide: !!c.hide, sub, o: ci >= 0 ? ci : 100 + di, def: d };
    }).sort((a, b) => a.o - b.o);
  }
  const visSub = m => m.sub.filter(s => EDIT || !s[2]);
  const visMenu = () => MENU.filter(m => EDIT || !m.hide);
  const href = (m, s) => BASE + '/' + m.id + (s ? '/' + s[0] : '');
  const hrefTop = m => href(m, visSub(m)[0] || m.sub[0]);
  const segs = location.pathname.slice(BASE.length).split('/').filter(Boolean);
  let MENU = [], TOP = null, SUB = null;
  function route() {
    MENU = buildMenu();
    TOP = MENU.find(m => m.id === segs[0]) || null;
    SUB = TOP && TOP.sub.length ? (TOP.sub.find(s => s[0] === segs[1]) || visSub(TOP)[0] || TOP.sub[0]) : null;
  }
  const L = Object.fromEntries(Object.entries({
    profile: '/introduction/profile', location: '/introduction/location', program: '/lesson/program',
    timetable: '/lesson/timetable', contact: '/contact', notice: '/board/notice', gallery: '/board/gallery'
  }).map(([k, v]) => [k, BASE + v]));

  // ---------- 공용 블록 ----------
  function hero() {
    const ring = `${NM()} · 柔道 · ${NM()} · 柔道 · `.toUpperCase();
    const big = `${NM()} · FALL · RISE · REPEAT · 柔道 · `.toUpperCase();
    return `<section class="hero"><div class="hero-ring" aria-hidden="true"><svg viewBox="0 0 600 600"><defs><path id="bigring" d="M300,300 m-260,0 a260,260 0 1,1 520,0 a260,260 0 1,1 -520,0"/></defs><text><textPath href="#bigring" textLength="1630" lengthAdjust="spacing">${esc(big + big)}</textPath></text></svg></div><div class="wrap hero-in">
      <div class="hero-txt reveal">
        ${S.heroEyebrow || EDIT ? `<p class="eyebrow"${E('site.heroEyebrow')}>${esc(S.heroEyebrow || '(작은 머리글)')}</p>` : ''}
        <h1${E('site.heroTitle', 'title')}>${heroTitle()}</h1>
        ${EDIT ? `<p class="ed-note"${E('site.heroRotate', 'lines')}>🔄 번갈아 바뀌는 단어: ${esc((S.heroRotate || []).join(' · ') || '없음')}</p>` : ''}
        ${S.heroSub || EDIT ? `<p class="lead"${E('site.heroSub', 'textarea')}>${rich(S.heroSub || '(소개 문구)')}</p>` : ''}
        <div class="hero-btns"><a class="btn" href="${L.contact}">${X('btnContact', '상담 신청하기')}</a><a class="btn ghost" href="${L.timetable}">${X('btnTimetable', '시간표 보기')}</a></div>
      </div>
      <div class="hero-vis reveal">
        <div class="hero-photo empty"${E('site.mark', 'emoji')}>${MARK()}</div>
        <div class="badge" aria-hidden="true"><svg viewBox="0 0 200 200"><defs><path id="ring" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0"/></defs><text><textPath href="#ring" textLength="486" lengthAdjust="spacing">${esc(ring)}</textPath></text></svg><span class="badge-c">${MARK()}</span></div>
      </div></div><span class="scroll-cue">SCROLL</span></section>`;
  }
  // 강조 단어(**..**)는 heroRotate 단어들과 번갈아 바뀜
  function heroTitle() {
    const words = (S.heroRotate || []).filter(Boolean);
    let html = rich(S.heroTitle || NM());
    if (words.length) html = html.replace(/<b>(.+?)<\/b>/, (_, w) => `<b class="rot">${[w, ...words.map(esc)].map((x, i) => `<span class="${i ? '' : 'on'}">${x}</span>`).join('')}</b>`);
    return html.split('<br>').map((ln, i) => `<span class="ln"><span style="--i:${i}">${ln}</span></span>`).join('');
  }
  function engBand() {
    const w = String(S.heroEnglish || '').split(/\s+/).filter(Boolean);
    if (!w.length && !EDIT) return '';
    return `<div class="eng-band reveal"${E('site.heroEnglish')}>${w.length ? w.map(x => `<span>${esc(x)}</span>`).join('') : '<span class="ed-ph">(큰 영문 띠 — 비어 있음)</span>'}</div>`;
  }
  const valueCards = () => `<div class="cards c3">${(C.values || []).map((v, i) => `<article class="card reveal"${LI('values', i)}>${icon(v.icon)}<h3>${esc(v.title)}</h3><p>${rich(v.desc)}</p></article>`).join('')}</div>${ADD('values', '강점')}`;
  const programCards = list => `<div class="cards c3">${list.map((p, i) => {
    const im = url(p.image);
    return `<a class="card prog reveal" href="${L.program}#p-${esc(p.id)}"${LI('programs', i)}>${im ? `<div class="prog-img"><img src="${esc(im)}" alt="${esc(p.title)}" loading="lazy"></div>` : `<div class="prog-ic">${icon(p.icon || 'belt')}</div>`}
      <div class="prog-b">${p.target ? `<span class="tag">${esc(p.target)}</span>` : ''}<h3>${esc(p.title)}</h3><p>${rich(p.desc)}</p></div></a>`;
  }).join('')}</div>`;
  const galDrop = () => EDIT ? `<div class="ed-drop" data-drop="gallery">📷 사진을 여기로 끌어다 놓거나 클릭하세요 <small>여러 장 한 번에 가능 · 아무 크기나 OK (자동으로 줄여서 저장, 목록에선 정사각형으로 보여요)</small></div>` : '';
  const galGrid = list => `<div class="gal">${list.map(x => `<button class="g-item reveal" data-gi="${GAL.indexOf(x)}"${LI('gallery', C.gallery.indexOf(x))} aria-label="${esc(x.caption || '사진 크게 보기')}"><img src="${esc(x.src)}" alt="${esc(x.caption)}" loading="lazy" decoding="async"></button>`).join('')}</div>`;
  const instaCta = () => url(S.instagram) ? `<div class="insta-cta reveal"><p>${X('instaText', '훈련 모습과 소식은 인스타그램에서 더 볼 수 있어요')}</p><a class="btn sm" href="${esc(url(S.instagram))}" ${ext}>${X('instaBtn', '인스타그램 바로가기')} ↗</a></div>` : '';
  const sortedNotices = () => (C.notices || []).slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.date).localeCompare(String(a.date)));
  const noticeRows = list => `<div class="notice-list reveal">${list.map(x => `<a class="n-item" href="${L.notice}?id=${encodeURIComponent(x.id)}" data-nid="${esc(x.id)}"${LI('notices', C.notices.indexOf(x))}>${x.pinned ? '<span class="pin">공지</span>' : ''}<span class="t">${esc(x.title)}</span><time>${esc(fmtDate(x.date))}</time></a>`).join('')}</div>`;
  const hours = () => (S.hours || []).filter(h => h.label || h.value);
  const hoursList = () => `<ul class="hours">${(S.hours || []).map((h, i) => (h.label || h.value) ? `<li${LI('site.hours', i)}><span>${esc(h.label)}</span><b>${esc(h.value)}</b></li>` : '').join('')}</ul>${ADD('site.hours', '운영 시간')}`;
  const more = (to, k, label) => `<div class="center"><a class="btn ghost sm" href="${to}">${X(k, label)} →</a></div>`;

  // ---------- 페이지네이션 (공지·갤러리) ----------
  const curPage = () => Math.max(1, parseInt(new URLSearchParams(location.search).get('page'), 10) || 1);
  // total: 전체 개수, per: 페이지당 개수, base: 해당 목록 페이지 경로 → 숫자 페이지 링크 묶음
  function pager(total, per, base) {
    if (EDIT) return '';   // 관리자 모드에선 전부 보여주므로 페이지 번호 숨김
    const pages = Math.ceil(total / per);
    if (pages <= 1) return '';
    const cur = Math.min(curPage(), pages);
    const link = (p, label, cls, dis) => dis
      ? `<span class="pg ${cls} off">${label}</span>`
      : `<a class="pg ${cls}${p === cur ? ' on' : ''}" href="${base}?page=${p}"${p === cur ? ' aria-current="page"' : ''}>${label}</a>`;
    const win = 2;   // 현재 페이지 양옆으로 보일 번호 수
    let lo = Math.max(1, cur - win), hi = Math.min(pages, cur + win);
    if (cur <= win + 1) hi = Math.min(pages, win * 2 + 2);
    if (cur >= pages - win) lo = Math.max(1, pages - win * 2 - 1);
    let nums = '';
    if (lo > 1) { nums += link(1, '1', 'num'); if (lo > 2) nums += '<span class="pg gap">…</span>'; }
    for (let p = lo; p <= hi; p++) nums += link(p, p, 'num');
    if (hi < pages) { if (hi < pages - 1) nums += '<span class="pg gap">…</span>'; nums += link(pages, pages, 'num'); }
    return `<nav class="pager" aria-label="페이지 이동">${link(cur - 1, '‹ 이전', 'prev', cur === 1)}<span class="pg-nums">${nums}</span>${link(cur + 1, '다음 ›', 'next', cur === pages)}</nav>`;
  }
  // 목록을 현재 페이지에 맞게 자르기 (관리자 모드에선 전부 보여줌)
  const paged = (list, per) => { if (EDIT) return list; const cur = Math.min(curPage(), Math.max(1, Math.ceil(list.length / per))); return list.slice((cur - 1) * per, cur * per); };

  // 시간표 (시작 시간이 이른 순으로 정렬)
  const startMin = t => { const m = String(t || '').match(/(\d{1,2})\s*[:시]\s*(\d{2})?/); return m ? +m[1] * 60 + +(m[2] || 0) : 9999; };
  const hasTT = () => { const t = C.timetable || {}; return has(t.slots) && has(t.days); };
  const ttDays = () => DAY_ALL.filter(d => ((C.timetable || {}).days || []).includes(d));
  function tone(txt) {
    const i = (C.programs || []).map(p => p.title).filter(Boolean).findIndex(p => txt.includes(p));
    return i < 0 ? 't0' : 't' + (i % 5 + 1);
  }
  function ttBlock() {
    const t = C.timetable, days = ttDays();
    const cell = (s, d) => { const v = (s.cells || {})[d] || ''; return v ? `<span class="cls ${tone(v)}">${esc(v)}</span>` : ''; };
    return `<div class="tt-wrap reveal"><table class="tt"><thead><tr><th>시간</th>${days.map(d => `<th class="${d === TODAY ? 'today' : ''}">${d}${d === TODAY ? '<small>오늘</small>' : ''}</th>`).join('')}</tr></thead>
      <tbody>${t.slots.map(s => `<tr><th>${esc(s.time)}</th>${days.map(d => `<td class="${d === TODAY ? 'today' : ''}">${cell(s, d)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="tt-m reveal"><div class="tt-tabs" role="tablist">${days.map(d => `<button role="tab" data-day="${d}" class="${d === TODAY ? 'is-today' : ''}">${d}</button>`).join('')}</div><div class="tt-list"></div></div>
      ${t.note ? `<p class="tt-note">${rich(t.note)}</p>` : ''}`;
  }
  function showDay(d) {
    const box = $('.tt-list'); if (!box) return;
    $$('.tt-tabs button').forEach(b => b.classList.toggle('on', b.dataset.day === d));
    const rows = C.timetable.slots.filter(s => (s.cells || {})[d]);
    box.innerHTML = rows.length ? rows.map(s => `<div class="tt-row"><time>${esc(s.time)}</time><span class="cls ${tone(s.cells[d])}">${esc(s.cells[d])}</span></div>`).join('')
      : `<div class="tt-empty">${d}요일은 수업이 없습니다.</div>`;
  }

  function channels() {
    const tel = telOf(S.phone), kakao = url(S.kakao), insta = url(S.instagram);
    return (tel ? `<a class="c-big" href="tel:${esc(tel)}">${icon('phone')}<span><small>${X('chTel', '전화 상담')}</small><b>${esc(S.phone)}</b></span></a>` : '')
      + (kakao ? `<a class="c-big" href="${esc(kakao)}" ${ext}>${icon('users')}<span><small>${X('chKakao', '카카오톡 채널')}</small><b>${X('chKakaoBtn', '카톡으로 문의하기')}</b></span></a>` : '')
      + (insta ? `<a class="c-big" href="${esc(insta)}" ${ext}>${icon('heart')}<span><small>${X('chInsta', '인스타그램')}</small><b>${X('chInstaBtn', 'DM으로 문의하기')}</b></span></a>` : '')
      + (EDIT && !tel ? `<div class="c-big ed-ph">📞 전화번호가 비어 있어요 (기본 정보에서 입력)</div>` : '');
  }
  const ctaBand = () => `<section class="cta-band"><div class="wrap reveal"><p class="eyebrow light">${X('eb_cta', 'Contact')}</p><h2${E('site.titles.cta', 'title')}>${rich(T('cta', '유도, **지금 시작해 보세요**'))}</h2><p${E('site.titles.ctaSub')}>${esc(T('ctaSub', '궁금한 점은 부담 없이 문의해 주세요.'))}</p>
    <div class="hero-btns"><a class="btn white" href="${L.contact}">${X('btnContact', '상담 신청하기')}</a>${telOf(S.phone) ? `<a class="btn ghost-w" href="tel:${esc(telOf(S.phone))}">${X('btnCall', '전화하기')}</a>` : ''}</div></div></section>`;

  // ---------- 홈 ----------
  function home() {
    const out = [hero(), engBand()];
    if (has(C.values) || EDIT) out.push(`<section class="sec${engBand() ? ' tight' : ''}"><div class="wrap"><div class="divider"></div>${head('values', 'Value', '우리 도장이 갖춘 **기본기**를 알아보세요')}${valueCards()}${more(L.profile, 'moreAbout', '도장 소개 보러가기')}</div></section>`);
    if (has(C.programs) || EDIT) out.push(`<section class="sec soft"><div class="wrap">${head('programsHome', 'Program', `${esc(NM())}의 **맞춤형** 교육을 알아보세요`)}${programCards((C.programs || []).slice(0, 3))}${ADD('programs', '프로그램')}${more(L.program, 'moreProgram', '프로그램 상세 보러가기')}</div></section>`);
    if (has(C.reviews) || EDIT) out.push(`<section class="sec"><div class="wrap">${head('reviews', 'Review', `${esc(NM())}인 이유, 관원들의 후기가 **증명**합니다`)}
      <div class="cards c3">${(C.reviews || []).slice(0, 6).map((r, i) => `<article class="card rv reveal"${LI('reviews', i)}><p>${rich(r.body)}</p><p class="who">${esc(r.name)}${r.source ? `<span>${esc(r.source)}</span>` : ''}</p></article>`).join('')}</div>
      ${EDIT && !has(C.reviews) ? '<p class="ed-hint">후기가 없으면 방문자 화면에선 이 섹션이 숨겨져요.</p>' : ''}${ADD('reviews', '후기')}
      ${url(S.reviewLink) ? `<div class="center"><a class="btn ghost sm" href="${esc(url(S.reviewLink))}" ${ext}>${X('moreReview', '후기 더 보러가기')} ↗</a></div>` : ''}</div></section>`);
    const n = sortedNotices();
    if (n.length || GAL.length || EDIT) out.push(`<section class="sec soft"><div class="wrap">${head('board', 'Board', '도장 **소식**')}<div class="home-board${(n.length || EDIT) && (GAL.length || EDIT) ? '' : ' one'}">
      ${n.length || EDIT ? `<div><div class="hb-h"><h3>${X('hbNotice', '공지사항')}</h3><a href="${L.notice}">${X('moreLink', '더보기')} +</a></div>${noticeRows(n.slice(0, 5))}${ADD('notices', '공지')}</div>` : ''}
      ${GAL.length || EDIT ? `<div><div class="hb-h"><h3>${X('hbGallery', '갤러리')}</h3><a href="${L.gallery}">${X('moreLink', '더보기')} +</a></div>${galDrop()}<div class="gal g3">${GAL.slice(0, 6).map((x, i) => `<button class="g-item reveal" data-gi="${i}"${LI('gallery', C.gallery.indexOf(x))}><img src="${esc(x.src)}" alt="${esc(x.caption)}" loading="lazy"></button>`).join('')}</div></div>` : ''}
    </div></div></section>`);
    out.push(ctaBand());
    return out.join('');
  }

  // ---------- 서브페이지 ----------
  const PAGES = {
    'introduction/profile'() {
      const c = C.coach || {};
      const list = (t, a) => has(a) ? `<h4>${t}</h4><ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
      const about = S.aboutText || EDIT;
      const aImg = imgSlot('site.aboutImage', '1000×1250 (세로 4:5)', 'about-ph reveal', NM());
      const cImg = imgSlot('coach.photo', '900×1200 (세로 3:4)', 'coach-ph', c.name);
      return `${about ? `<section class="sec"><div class="wrap"><div class="about${aImg ? '' : ' no-ph'}">${aImg}
          <div class="about-tx reveal"${FORM('about')}><p class="eyebrow">${X('eb_about', 'About')}</p><h2>${rich(S.aboutTitle || NM())}</h2><p>${rich(S.aboutText || '(도장 소개 글)')}</p></div></div></div></section>` : ''}
        <section class="sec${about ? ' soft' : ''}"><div class="wrap">${head('coach', 'Introduction', '함께하는 **지도자**를 소개합니다')}
        ${c.name || EDIT ? `<div class="coach${cImg ? '' : ' no-ph'} reveal">${cImg}
          <div${FORM('coach')}><p class="role">${esc(c.role)}</p><h3>${esc(c.name || '(이름)')}</h3>${c.intro ? `<p class="intro">${rich(c.intro)}</p>` : ''}${list(X('coachCareers', '이력'), c.careers)}${list(X('coachCerts', '자격 · 수상'), c.certs)}</div></div>`
          : empty('관장 프로필을 준비하고 있습니다.')}
      </div></section>
      ${has(C.values) || EDIT ? `<section class="sec${about ? '' : ' soft'}"><div class="wrap">${head('valuesSub', 'Value', '우리 도장이 갖춘 **기본기**')}${valueCards()}</div></section>` : ''}`;
    },
    'introduction/location'() {
      const q = encodeURIComponent(S.address || '');
      return `<section class="sec"><div class="wrap">${head('location', 'Location', '찾아오시는 **길**')}
        ${S.address || hours().length || EDIT ? `<div class="loc">
          <div class="loc-box reveal"${FORM('info')}><h3>${X('locAddr', 'ADDRESS')}</h3>${S.address ? `<p class="addr">${esc(S.address)}</p>${S.addressDetail ? `<p class="addr2">${rich(S.addressDetail)}</p>` : ''}
            <div class="loc-btns"><a class="chip" href="https://map.naver.com/p/search/${q}" ${ext}>네이버 지도 ↗</a><a class="chip" href="https://map.kakao.com/?q=${q}" ${ext}>카카오맵 ↗</a><button class="chip" id="copyAddr" type="button">주소 복사</button></div>` : '<p class="addr2">주소를 준비하고 있습니다.</p>'}
            ${S.phone ? `<h3 class="mt">${X('locTel', 'TEL')}</h3><p class="addr"><a href="tel:${esc(telOf(S.phone))}">${esc(S.phone)}</a></p>` : ''}</div>
          <div class="loc-box reveal"${FORM('hours:locHours')}><h3>${esc(T('locHours', 'OPEN HOURS'))}</h3>${hours().length || EDIT ? hoursList() : '<p class="addr2">운영 시간을 준비하고 있습니다.</p>'}</div>
        </div>` : empty('오시는 길 정보를 준비하고 있습니다.')}
      </div></section>`;
    },
    'lesson/program'() {
      const P = C.programs || [];
      return `<section class="sec"><div class="wrap">${head('programs', 'Program', `${esc(NM())}의 **맞춤형** 교육 프로그램`)}
        ${P.length ? `<div class="prog-rows">${P.map((p, i) => `<article class="prow reveal${i % 2 ? ' rev' : ''}" id="p-${esc(p.id)}"${LI('programs', i)}>
            ${imgSlot(`programs.${i}.image`, '1200×900 (가로 4:3)', 'prow-img', p.title, 1600, icon(p.icon || 'belt'))}
            <div class="prow-tx"><span class="num">${String(i + 1).padStart(2, '0')}</span>${p.target ? `<span class="tag">${esc(p.target)}</span>` : ''}<h3>${esc(p.title)}</h3><p>${rich(p.desc)}</p>
            <div class="row-btns"><a class="btn sm" href="${L.contact}?program=${encodeURIComponent(p.title)}">${X('progAsk', '이 수업 상담하기')}</a><a class="btn ghost sm" href="${L.timetable}">${X('btnTimetable', '시간표 보기')}</a></div></div></article>`).join('')}</div>` : empty('수업 프로그램을 준비하고 있습니다.')}
        ${ADD('programs', '프로그램')}
      </div></section>
      ${has(C.flow) || EDIT ? `<section class="sec soft"><div class="wrap">${head('flow', 'Class Flow', '수업은 이렇게 **진행**됩니다')}
        <ol class="flow">${(C.flow || []).map((f, i) => `<li class="reveal"${LI('flow', i)}><span class="num">${String(i + 1).padStart(2, '0')}</span><h3>${esc(f.title)}</h3><p>${rich(f.desc)}</p></li>`).join('')}</ol>${ADD('flow', '진행 단계')}</div></section>` : ''}`;
    },
    'lesson/timetable'() {
      return `<section class="sec"><div class="wrap">${head('timetable', 'Lesson', '수업 **시간표**를 참고하세요')}<div${FORM('timetable')}>${hasTT() ? ttBlock() : empty('시간표를 준비하고 있습니다.')}</div></div></section>`;
    },
    contact() {
      const progs = (C.programs || []).map(p => p.title).filter(Boolean);
      const pre = new URLSearchParams(location.search).get('program') || '';
      return `${has(C.steps) || EDIT ? `<section class="sec soft"><div class="wrap">${head('steps', 'Process', '등록까지 **이렇게** 진행돼요')}
          <ol class="steps">${(C.steps || []).map((f, i) => `<li class="reveal"${LI('steps', i)}><span class="num">STEP ${i + 1}</span><h3>${esc(f.title)}</h3><p>${rich(f.desc)}</p></li>`).join('')}</ol>${ADD('steps', '절차')}</div></section>` : ''}
        <section class="sec"><div class="wrap">${head('contact', 'Contact', '부담 없이 **상담**하세요', `<p class="sub"${E('site.contactGuide', 'textarea')}>${rich(S.contactGuide || '남겨주신 연락처로 확인 후 연락드립니다.')}</p>`)}
        <div class="contact">
          <div class="c-info reveal"><div${FORM('info')}>${channels()}</div>${hours().length || EDIT ? `<div class="loc-box"${FORM('hours:locHours')}><h3>${esc(T('locHours', 'OPEN HOURS'))}</h3>${hoursList()}</div>` : ''}</div>
          <form class="f reveal" id="askForm" novalidate>
            <div class="row2"><label>${X('fName', '이름')} *<input name="name" maxlength="40" required autocomplete="name"></label>
            <label>${X('fPhone', '연락처')} *<input name="phone" type="tel" maxlength="30" required placeholder="010-0000-0000" autocomplete="tel"></label></div>
            <div class="row2"><label>${X('fProgram', '관심 프로그램')}<select name="program"><option value="">선택 안 함</option>${progs.map(p => `<option ${p === pre ? 'selected' : ''}>${esc(p)}</option>`).join('')}<option>기타</option></select></label>
            <label>${X('fTime', '연락 가능한 시간')}<input name="time" maxlength="100" placeholder="예) 평일 저녁 6시 이후"></label></div>
            <label>${X('fMsg', '문의 내용')}<textarea name="message" rows="5" maxlength="1000" placeholder="나이, 유도 경험, 궁금한 점 등을 적어주세요"></textarea></label>
            <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
            <label class="agree"><input type="checkbox" name="agree"> ${X('fAgree', '상담을 위한 개인정보(이름·연락처) 수집 및 이용에 동의합니다. 상담 목적 외에는 사용하지 않습니다.')}</label>
            <p class="msg" role="alert"></p>
            <button class="btn" type="${EDIT ? 'button' : 'submit'}">${X('fSubmit', '상담 신청하기')}</button>
          </form>
        </div></div></section>
        ${has(C.faqs) || EDIT ? `<section class="sec soft"><div class="wrap">${head('faq', 'FAQ', '자주 묻는 **질문**')}
          <div class="faq">${(C.faqs || []).map((f, i) => `<details class="reveal"${LI('faqs', i)}${EDIT ? ' open' : ''}><summary>${esc(f.q)}</summary><p>${rich(f.a)}</p></details>`).join('')}</div>${ADD('faqs', '질문')}</div></section>` : ''}`;
    },
    'board/notice'() {
      const n = sortedNotices(), per = 10;
      return `<section class="sec"><div class="wrap">${head('notice', 'Notice', '도장 **공지사항**')}
        ${n.length ? noticeRows(paged(n, per)) + pager(n.length, per, L.notice) : empty('등록된 공지사항이 없습니다.')}
        ${ADD('notices', '공지')}
      </div></section>`;
    },
    'board/gallery'() {
      const per = 24;
      return `<section class="sec"><div class="wrap">${head('gallery', 'Gallery', '도장의 **순간들**')}${galDrop()}
        ${GAL.length ? galGrid(paged(GAL, per)) + pager(GAL.length, per, L.gallery) : empty('사진을 준비하고 있습니다.')}
        ${instaCta()}
      </div></section>`;
    }
  };

  function subPage() {
    const key = TOP.id + (SUB ? '/' + SUB[0] : '');
    const bg = url(S.subImage);
    const bgAttr = EDIT ? ` data-img="site.subImage" data-size="1920×600 (아주 넓은 가로)" data-max="2000" data-noclick="1"` : '';
    return `<section class="sub-hero"${bgAttr}${bg ? ` style="background-image:linear-gradient(rgba(8,18,48,.72),rgba(8,18,48,.72)),url('${esc(bg)}')"` : ''}>
        <div class="wrap"><p class="eyebrow light">${esc(TOP.en)}</p><h1>${esc(TOP.label)}</h1><p class="crumb"><a href="${BASE}/">HOME</a> › ${esc(TOP.label)}${SUB ? ' › ' + esc(SUB[1]) : ''}</p></div>
        <span class="sub-hero-bg" aria-hidden="true">${esc(TOP.en)}</span>
        <div class="badge sub-badge" aria-hidden="true"><svg viewBox="0 0 200 200"><defs><path id="ring" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0"/></defs><text><textPath href="#ring" textLength="486" lengthAdjust="spacing">${esc(`${NM()} · ${TOP.en} · ${NM()} · ${TOP.en} · `.toUpperCase())}</textPath></text></svg><span class="badge-c">${MARK()}</span></div></section>
      ${visSub(TOP).length ? `<nav class="sub-tabs" aria-label="${esc(TOP.label)} 하위 메뉴"><div class="wrap">${visSub(TOP).map(s => `<a href="${href(TOP, s)}" class="${s === SUB ? 'on' : ''}${EDIT && s[2] ? ' ed-hidden' : ''}">${esc(s[1])}</a>`).join('')}</div></nav>` : ''}
      ${PAGES[key]()}${key === 'contact' ? '' : ctaBand()}`;
  }

  // ---------- header / footer ----------
  function header() {
    $('#logoText').textContent = NM();
    $('.logo').href = BASE + '/';
    $('.logo .mk').innerHTML = MARK();
    $('#nav').innerHTML = visMenu().map(m => `<div class="nv${m === TOP ? ' on' : ''}${EDIT && m.hide ? ' ed-hidden' : ''}"><a href="${hrefTop(m)}">${esc(m.label)}</a>
      ${visSub(m).length ? `<div class="dd">${visSub(m).map(s => `<a href="${href(m, s)}" class="${s === SUB ? 'on' : ''}${EDIT && s[2] ? ' ed-hidden' : ''}">${esc(s[1])}</a>`).join('')}</div>` : ''}</div>`).join('')
      + (EDIT ? '<div class="nv ed-menu-btn"><button type="button" data-menu-edit>✏️ 메뉴 수정</button></div>' : '');
    const snsEl = $('#hdSocial');
    if (snsEl) {
      const SNS = {
        blog: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#03C75A"/><text x="12" y="15.6" text-anchor="middle" font-family="Pretendard,system-ui,sans-serif" font-size="7.6" font-weight="800" fill="#fff">blog</text></svg>',
        instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="igg" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#feda75"/><stop offset=".35" stop-color="#fa7e1e"/><stop offset=".6" stop-color="#d62976"/><stop offset=".85" stop-color="#962fbf"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient></defs><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#igg)"/><rect x="5.6" y="5.6" width="12.8" height="12.8" rx="4" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="12" cy="12" r="3.05" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="16.6" cy="7.4" r="1.05" fill="#fff"/></svg>'
      };
      const sns = [['blog', '네이버 블로그', url(S.blog)], ['instagram', '인스타그램', url(S.instagram)]].filter(x => x[2]);
      snsEl.innerHTML = sns.map(x => `<a class="sns sns-${x[0]}" href="${esc(x[2])}" ${ext} aria-label="${x[1]}" title="${x[1]}">${SNS[x[0]]}</a>`).join('');
    }
    $('#drawerNav').innerHTML = `<a class="dt" href="${BASE}/">홈</a>` + visMenu().map(m => `<div class="dg"><a class="dt${m === TOP ? ' on' : ''}" href="${hrefTop(m)}">${esc(m.label)}</a>
      ${visSub(m).length ? `<div class="ds">${visSub(m).map(s => `<a href="${href(m, s)}" class="${s === SUB ? 'on' : ''}">${esc(s[1])}</a>`).join('')}</div>` : ''}</div>`).join('');
    $('#drawerLinks').innerHTML = [[url(S.instagram), '인스타그램'], [url(S.blog), '블로그'], [telOf(S.phone) && 'tel:' + telOf(S.phone), '전화하기']]
      .filter(x => x[0]).map(x => `<a class="chip" href="${esc(x[0])}" ${x[0].startsWith('http') ? ext : ''}>${x[1]}</a>`).join('');
  }
  function footer() {
    const links = [[url(S.blog), '블로그'], [url(S.instagram), '인스타그램'], [url(S.kakao), '카카오톡']].filter(x => x[0]);
    const info = [[T('biz_name', '상호'), NM() + (S.owner ? ` (${T('biz_owner', '대표')} ${S.owner})` : '')], [T('biz_bizNo', '사업자등록번호'), S.bizNo], [T('biz_address', '주소'), S.address], [T('biz_phone', '전화번호'), S.phone]]
      .concat((S.bizExtra || []).map(x => [x.label, x.value])).filter(x => x[1]);
    return `<div class="wrap"${FORM('info')}>
      <div class="ft-top"><span class="ft-logo" title="메인으로">${esc(NM())}</span><div class="ft-links"><a href="#top">▲ TOP</a>${links.map(l => `<a href="${esc(l[0])}" ${ext}>${l[1]}</a>`).join('')}</div></div>
      <div class="ft-cols">
        <div${FORM('biz')}><h4>${esc(T('ftInfo', '사업자 정보'))}</h4><dl>${info.map(i => `<dt>${i[0]}</dt><dd>${esc(i[1])}</dd>`).join('')}</dl></div>
        ${hours().length || EDIT ? `<div${FORM('hours:ftHours')}><h4>${esc(T('ftHours', '운영 시간'))}</h4><dl>${(S.hours || []).map((h, i) => (h.label || h.value) ? `<div class="ft-h"${LI('site.hours', i)}><dt>${esc(h.label)}</dt><dd>${esc(h.value)}</dd></div>` : '').join('')}</dl>${ADD('site.hours', '운영 시간')}</div>` : ''}
        <div><h4>${X('ftMenu', '바로가기')}</h4><ul class="ft-menu">${visMenu().map(m => `<li><a href="${hrefTop(m)}">${esc(m.label)}</a></li>`).join('')}</ul></div>
      </div>
      <p class="copy">Copyright © ${esc(NM())} All rights reserved.</p></div>`;
  }

  // ---------- render (관리자 모드에서 수정할 때마다 다시 호출) ----------
  let rotTimer = null, io = null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function render() {
    S = C.site || (C.site = {});
    if (C.timetable && Array.isArray(C.timetable.slots)) C.timetable.slots.sort((a, b) => startMin(a.time) - startMin(b.time));
    GAL = (C.gallery || []).filter(x => url(x.src));
    route();
    document.body.classList.toggle('edit-mode', EDIT);
    header();
    document.body.classList.toggle('is-sub', !!TOP);
    $('#main').innerHTML = TOP ? subPage() : home();
    $('#ft').innerHTML = footer();
    const tel = telOf(S.phone);
    $('#ctaBar').innerHTML = (tel ? `<a class="call" href="tel:${esc(tel)}">전화 문의</a>` : '') + `<a class="ask" href="${L.contact}">상담 신청</a>`;
    if (hasTT() && $('.tt-list')) { const d = ttDays(); showDay(d.includes(TODAY) ? TODAY : d[0]); }
    // 바뀌는 강조 단어 (관리자 모드에선 멈춤)
    clearInterval(rotTimer);
    const rot = $('.rot');
    if (rot && !EDIT) {
      const sp = $$('span', rot); let k = 0;
      rot.style.minWidth = Math.max(...sp.map(x => x.scrollWidth)) + 'px';
      rotTimer = setInterval(() => { sp[k].className = 'out'; k = (k + 1) % sp.length; sp[k].className = 'on'; setTimeout(() => sp.forEach((x, j) => j !== k && (x.className = '')), 700); }, 2400);
    }
    $$('.cards,.gal,.flow,.steps,.faq').forEach(g => [...g.children].forEach((c, i) => c.style.setProperty('--d', (i % 6) * 90 + 'ms')));
    if (EDIT || !('IntersectionObserver' in window)) $$('.reveal').forEach(el => el.classList.add('in'));
    else {
      io = io || new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
      $$('.reveal').forEach(el => io.observe(el));
    }
    bindForm();
    onScroll(); motion();
    if (window.FJ_EDIT && EDIT) window.FJ_EDIT.decorate();
  }

  // ---------- motion ----------
  const prog = document.createElement('div');
  prog.id = 'progress'; document.body.appendChild(prog);
  let ticking = false;
  function motion() {
    ticking = false;
    const h = document.documentElement.scrollHeight - innerHeight;
    prog.style.transform = `scaleX(${h > 0 ? scrollY / h : 0})`;
    if (!reduce && !EDIT) $$('.eng-band span').forEach((el, i) => { const r = el.getBoundingClientRect(); const p = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; el.style.transform = `translateX(${(i % 2 ? -1 : 1) * p * 22}%)`; });
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(motion); } }, { passive: true });

  // 이스터에그: 柔 배지 / 푸터 로고 4번 연속 클릭 → 관리자
  const SMALL = () => matchMedia('(max-width: 720px)').matches;   // 휴대폰 화면
  let eggN = 0, eggT = 0;
  document.addEventListener('click', e => {
    if (EDIT) return;
    const el = e.target.closest('.badge, .ft-logo'); if (!el) return;
    const now = Date.now(); eggN = now - eggT < 700 ? eggN + 1 : 1; eggT = now;
    el.classList.remove('egg'); void el.offsetWidth; el.classList.add('egg');
    if (eggN >= 4 && !SMALL()) { eggN = 0; location.href = BASE + '/admin'; return; }   // 관리자 모드는 PC 화면에서만
    // 푸터 로고 한 번만 누르면 메인으로 (연속 클릭이면 이스터에그 대기)
    if (el.classList.contains('ft-logo') && eggN === 1) setTimeout(() => { if (eggN === 1 && Date.now() - eggT >= 600) location.pathname === BASE + '/' ? scrollTo({ top: 0, behavior: 'smooth' }) : (location.href = BASE + '/'); }, 650);
  });

  // ---------- interactions ----------
  const hd = $('#hd'), toTop = $('#toTop'), cta = $('#ctaBar');
  function onScroll() {
    const y = window.scrollY;
    hd.classList.toggle('scrolled', y > 20);
    toTop.classList.toggle('show', y > 600);
    cta.classList.toggle('show', y > 400 && !$('#askForm') && !EDIT);
  }
  addEventListener('scroll', onScroll, { passive: true });

  const setMenu = open => { document.body.classList.toggle('menu-open', open); $('#menuBtn').setAttribute('aria-expanded', open); $('#drawer').setAttribute('aria-hidden', !open); };
  $('#menuBtn').onclick = () => setMenu(!document.body.classList.contains('menu-open'));
  $('#drawer').addEventListener('click', e => { if (e.target.id === 'drawer' || e.target.closest('a, .drawer-x')) setMenu(false); });

  const modal = $('#modal');
  let onKey = null;
  function openModal(html, keyHandler) {
    modal.innerHTML = html; modal.hidden = false; document.body.style.overflow = 'hidden';
    onKey = keyHandler || null;
    const x = modal.querySelector('.m-x,.lb-x'); x && x.focus();
  }
  function closeModal() { modal.hidden = true; modal.innerHTML = ''; document.body.style.overflow = ''; onKey = null; }
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close]')) closeModal(); });
  addEventListener('keydown', e => { if (modal.hidden) return; if (e.key === 'Escape') closeModal(); else onKey && onKey(e); });

  function lightbox(i) {
    const n = GAL.length; i = (i + n) % n; const g = GAL[i];
    openModal(`<button class="lb-x" data-close aria-label="닫기">✕</button>${n > 1 ? '<button class="lb-nav lb-prev" data-go="-1" aria-label="이전">‹</button><button class="lb-nav lb-next" data-go="1" aria-label="다음">›</button>' : ''}
      <div class="lb"><img src="${esc(g.src)}" alt="${esc(g.caption)}">${g.caption ? `<p>${esc(g.caption)}</p>` : ''}<span class="lb-cnt">${i + 1} / ${n}</span></div>`,
      e => { if (e.key === 'ArrowLeft') lightbox(i - 1); if (e.key === 'ArrowRight') lightbox(i + 1); });
    modal.querySelectorAll('[data-go]').forEach(b => b.onclick = ev => { ev.stopPropagation(); lightbox(i + +b.dataset.go); });
    let sx = null; const im = modal.querySelector('.lb');
    im.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    im.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) lightbox(i + (dx < 0 ? 1 : -1)); sx = null; });
  }
  // 공지 HTML: 허용한 태그·속성만 남기고 스크립트·이벤트·위험한 주소는 제거
  const OK_TAGS = new Set('a b strong i em u s br p div span h1 h2 h3 h4 h5 h6 ul ol li blockquote img table thead tbody tfoot tr th td hr small mark sub sup figure figcaption code pre caption center font'.split(' '));
  const DROP_TAGS = new Set('script style iframe object embed form input button textarea select link meta base svg math frame frameset noscript template'.split(' '));
  const OK_ATTR = { a: ['href', 'target', 'title'], img: ['src', 'alt', 'width', 'height', 'title'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'], font: ['color', 'size'] };
  const safeUrl = (u, img) => /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(u.trim()) || (img && /^data:image\/(png|jpe?g|gif|webp);/i.test(u.trim()));
  function cleanHtml(html) {
    const root = new DOMParser().parseFromString('<div>' + String(html || '') + '</div>', 'text/html').body.firstChild;
    (function walk(el) {
      [...el.children].forEach(c => {
        const t = c.tagName.toLowerCase();
        if (DROP_TAGS.has(t)) return c.remove();
        if (!OK_TAGS.has(t)) { walk(c); c.replaceWith(...c.childNodes); return; }
        [...c.attributes].forEach(a => {
          const n = a.name.toLowerCase(), v = a.value;
          const ok = (OK_ATTR[t] || []).includes(n) || n === 'class' || n === 'align'
            || (n === 'style' && !/url\s*\(|expression|javascript:|position\s*:\s*(fixed|absolute|sticky)|z-index/i.test(v));
          if (!ok || ((n === 'href' || n === 'src') && !safeUrl(v, t === 'img'))) c.removeAttribute(a.name);
        });
        if (t === 'a' && /^https?:/i.test(c.getAttribute('href') || '')) { c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener noreferrer'); }
        if (t === 'img') c.setAttribute('loading', 'lazy');
        walk(c);
      });
    })(root);
    return root.innerHTML;
  }
  const noticeBody = x => x.format === 'html' ? `<div class="body html">${cleanHtml(x.body)}</div>` : `<div class="body">${esc(x.body)}</div>`;
  const noticeHtml = (x, popup) => `<div class="m-box notice${x.format === 'html' ? ' wide' : ''}"><button class="m-x" data-close aria-label="닫기">✕</button><h3>${esc(x.title)}</h3><time>${esc(fmtDate(x.date))}</time>${noticeBody(x)}
    ${popup ? `<div class="m-foot"><button data-hide-today="${esc(x.id)}">오늘 하루 보지 않기</button><button data-close>닫기</button></div>` : ''}</div>`;
  const findNotice = id => (C.notices || []).find(v => String(v.id) === String(id));

  document.addEventListener('click', e => {
    if (EDIT) { const t = e.target.closest('.tt-tabs button'); if (t) showDay(t.dataset.day); return; }  // 관리자 모드 클릭은 edit.js가 처리
    const g = e.target.closest('.g-item'); if (g) return lightbox(+g.dataset.gi);
    const n = e.target.closest('[data-nid]'); if (n) { const x = findNotice(n.dataset.nid); if (x) { e.preventDefault(); openModal(noticeHtml(x)); } return; }
    const t = e.target.closest('.tt-tabs button'); if (t) return showDay(t.dataset.day);
    const h = e.target.closest('[data-hide-today]');
    if (h) { try { localStorage.setItem('fj_pop_' + h.dataset.hideToday, new Date().toDateString()); } catch (_) {} return closeModal(); }
    if (e.target.id === 'copyAddr' && navigator.clipboard) navigator.clipboard.writeText(S.address).then(() => { e.target.textContent = '복사됨 ✓'; setTimeout(() => e.target.textContent = '주소 복사', 1500); });
  });

  function bindForm() {
    const form = $('#askForm');
    if (!form || EDIT) return;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const msg = form.querySelector('.msg'), btn = form.querySelector('button[type=submit]');
      const d = Object.fromEntries(new FormData(form)); d.agree = form.agree.checked;
      if (!d.name.trim()) return msg.textContent = '이름을 입력해 주세요.';
      if (!/^[0-9+\-() ]{8,30}$/.test(d.phone.trim())) return msg.textContent = '연락처를 정확히 입력해 주세요.';
      if (!d.agree) return msg.textContent = '개인정보 수집·이용에 동의해 주세요.';
      msg.textContent = ''; btn.disabled = true; btn.textContent = '보내는 중…';
      try {
        const r = await fetch('/api/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || '전송에 실패했습니다.');
        form.innerHTML = '<div class="done"><b>상담 신청이 접수되었습니다</b>확인 후 빠르게 연락드릴게요. 감사합니다!</div>';
      } catch (err) { msg.textContent = err.message || '전송에 실패했습니다. 잠시 후 다시 시도해 주세요.'; btn.disabled = false; btn.textContent = T('fSubmit', '상담 신청하기'); }
    });
  }

  // ---------- 첫 렌더 ----------
  render();
  requestAnimationFrame(() => document.body.classList.add('loaded'));
  // 공지 링크로 들어온 경우 (/board/notice?id=...)
  const qid = new URLSearchParams(location.search).get('id');
  if (qid && findNotice(qid)) openModal(noticeHtml(findNotice(qid)));

  // 관리자 모드: 로그인한 적 있는 브라우저에서만 확인 (일반 방문자는 추가 요청 없음)
  let wasAdmin = false; try { wasAdmin = !SMALL() && localStorage.getItem('fj_admin') === '1'; } catch (_) {}
  window.FJ = {
    get data() { return C; },
    setData(d) { C = d; },
    setEdit(v) { EDIT = !!v; },
    get edit() { return EDIT; },
    render, esc, url, getP, cleanHtml, menuDef: MENU_DEF, menu: () => buildMenu()
  };
  if (wasAdmin) {
    fetch('/api/admin/content', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : Promise.reject()).then(fresh => {
      const v = (document.querySelector('script[src*="app.js"]').src.split('?v=')[1] || '');
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = BASE + '/edit.css?v=' + v; document.head.appendChild(css);
      const js = document.createElement('script'); js.src = BASE + '/edit.js?v=' + v; js.onload = () => window.FJ_EDIT.start(fresh); document.body.appendChild(js);
    }).catch(() => { try { localStorage.removeItem('fj_admin'); } catch (_) {} showPopup(); });
  } else showPopup();

  function showPopup() {
    const pop = !TOP && sortedNotices().find(x => x.popup);
    if (!pop || EDIT) return;
    let seen = null; try { seen = localStorage.getItem('fj_pop_' + pop.id); } catch (_) {}
    if (seen !== new Date().toDateString()) setTimeout(() => modal.hidden && !EDIT && openModal(noticeHtml(pop, true)), 700);
  }
})();
