(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const ICONS = window.ICONS || {};
  const ICON_OPTS = Object.keys(ICONS).map(k => [k, ICONS[k][0]]);
  const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  const BASE = String(window.__BASE__ || '').replace(/\/$/, '');
  const app = $('#app');
  let C = null, INQ = [], dirty = false, tab = 'dash', inqFilter = 'new';

  // ---------- api ----------
  async function api(u, o = {}) {
    const r = await fetch(u, { credentials: 'same-origin', ...o, headers: { 'Content-Type': 'application/json', ...(o.headers || {}) } });
    let j = {}; try { j = await r.json(); } catch (_) {}
    if (r.status === 401 && u !== '/api/admin/login') { showLogin(); throw new Error(j.error || '로그인이 필요합니다'); }
    if (!r.ok) throw new Error(j.error || `요청 실패 (${r.status})`);
    return j;
  }
  let tt;
  function toast(m, err) { const t = $('#toast'); t.textContent = m; t.className = 'show' + (err ? ' err' : ''); clearTimeout(tt); tt = setTimeout(() => t.className = '', 2600); }

  // ---------- path helpers ----------
  const getP = p => p.split('.').reduce((o, k) => o == null ? o : o[k], C);
  const setP = (p, v) => { const ks = p.split('.'), last = ks.pop(); const o = ks.reduce((o, k) => (o[k] == null ? (o[k] = {}) : o[k]), C); o[last] = v; };
  function markDirty() { if (!dirty) { dirty = true; $('.savebar') && $('.savebar').classList.add('show'); } }

  // ---------- fields ----------
  function F(p, label, type = 'text', opt = {}) {
    const v = getP(p);
    const ph = opt.ph ? ` placeholder="${esc(opt.ph)}"` : '';
    let input;
    if (type === 'check') return `<label class="chk"><input type="checkbox" data-p="${p}" data-t="check" ${v ? 'checked' : ''}> ${esc(label)}</label>`;
    if (type === 'image') return imgField(p, label, opt);
    if (type === 'textarea') input = `<textarea data-p="${p}" rows="${opt.rows || 4}"${ph}>${esc(v)}</textarea>`;
    else if (type === 'lines') input = `<textarea data-p="${p}" data-t="lines" rows="${opt.rows || 5}"${ph}>${esc((v || []).join('\n'))}</textarea>`;
    else if (type === 'select') input = `<select data-p="${p}">${opt.options.map(o => `<option value="${esc(o[0])}" ${o[0] === v ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
    else input = `<input type="${type}" data-p="${p}" value="${esc(v)}"${ph}>`;
    return `<div class="fld"><label>${esc(label)}</label>${input}${opt.help ? `<p class="help">${esc(opt.help)}</p>` : ''}</div>`;
  }
  function imgField(p, label, opt) {
    const v = getP(p);
    return `<div class="fld"><label>${esc(label)}</label><div class="imgf"><div class="pv" style="${v ? `background-image:url('${esc(v)}')` : ''}">${v ? '' : '없음'}</div>
      <div class="row"><button class="btn line sm" data-act="upload" data-p="${p}">${v ? '사진 변경' : '사진 올리기'}</button>${v ? `<button class="btn danger sm" data-act="clearimg" data-p="${p}">삭제</button>` : ''}</div></div>
      ${opt.help ? `<p class="help">${esc(opt.help)}</p>` : ''}</div>`;
  }

  // ---------- list editors ----------
  const LISTS = {
    values: {
      new: () => ({ id: uid(), icon: 'dojo', title: '', desc: '' }), label: x => x.title,
      fields: p => `<div class="grid2">${F(p + '.title', '제목', 'text', { ph: '예) 안전한 훈련 환경' })}${F(p + '.icon', '아이콘', 'select', { options: ICON_OPTS })}</div>${F(p + '.desc', '설명', 'textarea', { rows: 3 })}`
    },
    programs: {
      new: () => ({ id: uid(), title: '', target: '', desc: '', image: '', icon: 'belt' }), label: x => x.title,
      fields: p => `<div class="grid2">${F(p + '.title', '프로그램명', 'text', { ph: '예) 유소년부', help: '시간표 칸에 같은 이름을 쓰면 같은 색으로 표시돼요' })}${F(p + '.target', '대상', 'text', { ph: '예) 초등 1~6학년' })}</div>
        ${F(p + '.desc', '설명', 'textarea', { rows: 3 })}<div class="grid2">${F(p + '.image', '사진 (선택)', 'image')}${F(p + '.icon', '사진 없을 때 아이콘', 'select', { options: ICON_OPTS })}</div>`
    },
    notices: {
      new: () => ({ id: uid(), title: '', date: today(), pinned: false, popup: false, body: '' }), label: x => x.title,
      fields: p => `<div class="grid2">${F(p + '.title', '제목')}${F(p + '.date', '날짜', 'date')}</div>
        ${F(p + '.pinned', '상단 고정', 'check')}${F(p + '.popup', '접속 시 팝업으로 띄우기', 'check')}${F(p + '.body', '내용', 'textarea', { rows: 6 })}`
    },
    reviews: {
      new: () => ({ id: uid(), name: '', source: '', body: '' }), label: x => x.name,
      fields: p => `<div class="grid2">${F(p + '.name', '작성자', 'text', { ph: '예) 김OO 학부모님' })}${F(p + '.source', '출처 (선택)', 'text', { ph: '예) 네이버 리뷰' })}</div>${F(p + '.body', '후기 내용', 'textarea', { rows: 3 })}`
    },
    flow: {
      new: () => ({ id: uid(), title: '', desc: '' }), label: x => x.title,
      fields: p => `${F(p + '.title', '단계 이름', 'text', { ph: '예) 낙법' })}${F(p + '.desc', '설명', 'text')}`
    },
    steps: {
      new: () => ({ id: uid(), title: '', desc: '' }), label: x => x.title,
      fields: p => `${F(p + '.title', '단계 이름', 'text', { ph: '예) 방문 상담' })}${F(p + '.desc', '설명', 'text')}`
    },
    faqs: {
      new: () => ({ id: uid(), q: '', a: '' }), label: x => x.q,
      fields: p => `${F(p + '.q', '질문')}${F(p + '.a', '답변', 'textarea', { rows: 3 })}`
    },
    hours: {
      new: () => ({ label: '', value: '' }), label: x => x.label,
      fields: p => `<div class="grid2">${F(p + '.label', '구분', 'text', { ph: '예) 평일' })}${F(p + '.value', '시간', 'text', { ph: '예) 15:00 - 22:00' })}</div>`
    }
  };
  const moveBtns = (path, i, n) => `<div class="row">
    <button class="btn line sm" data-act="up" data-path="${path}" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="위로">↑</button>
    <button class="btn line sm" data-act="down" data-path="${path}" data-i="${i}" ${i === n - 1 ? 'disabled' : ''} aria-label="아래로">↓</button>
    <button class="btn danger sm" data-act="del" data-path="${path}" data-i="${i}">삭제</button></div>`;
  function listEditor(key, path, emptyMsg) {
    const L = LISTS[key], arr = getP(path) || [];
    return (arr.length ? arr.map((x, i) => `<div class="item"><div class="item-h"><b>${i + 1}. ${esc(L.label(x) || '(새 항목)')}</b>${moveBtns(path, i, arr.length)}</div>${L.fields(path + '.' + i)}</div>`).join('')
      : `<div class="empty">${emptyMsg || '아직 항목이 없어요. 비어 있으면 사이트에서 이 섹션은 숨겨집니다.'}</div>`)
      + `<button class="btn" data-act="add" data-path="${path}" data-key="${key}">+ 추가</button>`;
  }

  // ---------- pages ----------
  const TABS = [
    ['dash', '대시보드'], ['inq', '상담 신청함'], ['site', '기본 정보'], ['hero', '메인 화면'], ['about', '도장 소개'], ['values', '도장 강점'],
    ['coach', '지도자'], ['programs', '프로그램'], ['timetable', '시간표'], ['contactpage', '상담안내 페이지'], ['notices', '공지사항'], ['gallery', '갤러리'],
    ['reviews', '후기'], ['settings', '설정 · 백업']
  ];
  const newCount = () => INQ.filter(x => x.status === 'new').length;
  const title = (t, d) => `<h1>${t}</h1><p class="desc">${d}</p>`;

  const PAGES = {
    dash() {
      const s = C.site;
      const todo = [
        [s.phone, '전화번호 입력', 'site'], [s.address, '주소 입력', 'site'], [(s.hours || []).length, '운영 시간 입력', 'site'],
        [s.heroImage || C.gallery.length, '메인 사진 등록', 'gallery'], [C.values.length, '도장 강점 3개 작성', 'values'],
        [C.coach.name, '지도자 소개 작성', 'coach'], [C.programs.length, '프로그램 등록', 'programs'],
        [(C.timetable.slots || []).length, '시간표 입력', 'timetable'], [C.gallery.length >= 4, '갤러리 사진 4장 이상', 'gallery'],
        [s.kakao || s.blog, '카카오톡/블로그 링크 (선택)', 'site']
      ];
      const done = todo.filter(t => t[0]).length;
      const ex = (JSON.stringify(C).match(/\(예시\)/g) || []).length;
      return title('대시보드', '사이트 현황을 한눈에 확인하세요.') + (ex ? `<div class="panel warn"><h2>⚠ 예시 내용 ${ex}곳</h2><p>"(예시)"로 표시된 내용은 실제 정보가 아닙니다. 기본 정보(운영시간·주소), 지도자, 시간표 메뉴에서 실제 내용으로 바꿔주세요.</p></div>` : '') + `
        <div class="stats">
          <button class="stat${newCount() ? ' alert' : ''}" data-tab="inq"><small>새 상담 신청</small><b>${newCount()}</b></button>
          <button class="stat" data-tab="notices"><small>공지사항</small><b>${C.notices.length}</b></button>
          <button class="stat" data-tab="gallery"><small>갤러리 사진</small><b>${C.gallery.length}</b></button>
          <button class="stat" data-tab="programs"><small>프로그램</small><b>${C.programs.length}</b></button>
        </div>
        <div class="panel"><h2>사이트 완성도 ${done}/${todo.length}</h2><ul class="todo">${todo.map(t => `<li class="${t[0] ? 'ok' : ''}"><span>${t[0] ? '✓' : '○'} ${t[1]}</span>${t[0] ? '' : `<button class="btn line sm" data-tab="${t[2]}">바로가기</button>`}</li>`).join('')}</ul></div>
        <div class="panel"><h2>빠른 작업</h2><div class="row"><button class="btn" data-act="quick-notice">+ 공지 쓰기</button><button class="btn line" data-tab="gallery">+ 사진 올리기</button><a class="btn line" href="${BASE}/" target="_blank">사이트 보기 ↗</a></div></div>`;
    },
    site() {
      return title('기본 정보', '연락처, 주소, 운영 시간, SNS 링크 등. 비워두면 사이트에서 해당 항목이 숨겨집니다.') + `
        <div class="panel"><h2>도장 정보</h2><div class="grid2">${F('site.name', '도장 이름 (로고에 표시)')}${F('site.seoSuffix', '검색 제목 뒤에 붙는 말', 'text', { ph: '예) OO동 유도체육관' })}</div>
          ${F('site.description', '검색 결과 설명 (선택)', 'textarea', { rows: 2, help: '네이버·구글 검색과 카톡 링크 미리보기에 나오는 문장. 비우면 메인 소개 문구를 씁니다.' })}
          <div class="grid2">${F('site.phone', '전화번호', 'tel', { ph: '010-0000-0000' })}${F('site.owner', '대표자명 (푸터)')}</div>
          <div class="grid2">${F('site.address', '주소', 'text', { help: '지도 버튼은 이 주소로 검색합니다' })}${F('site.addressDetail', '찾아오는 길 메모', 'text', { ph: '예) OO역 2번 출구 도보 5분, 건물 3층' })}</div>
          ${F('site.bizNo', '사업자등록번호 (푸터)')}</div>
        <div class="panel"><h2>운영 시간</h2>${listEditor('hours', 'site.hours', '운영 시간을 추가하세요. 예) 평일 / 15:00 - 22:00')}</div>
        <div class="panel"><h2>링크</h2><div class="grid2">${F('site.instagram', '인스타그램 주소')}${F('site.blog', '블로그 주소')}${F('site.kakao', '카카오톡 채널 주소', 'text', { ph: 'https://pf.kakao.com/...' })}${F('site.reviewLink', '후기 더보기 링크', 'text', { ph: '네이버 플레이스 리뷰 주소 등' })}</div></div>`;
    },
    hero() {
      return title('메인 화면', '첫 화면 문구와 사진. **굵게** 처럼 별표 두 개로 감싸면 강조색으로 표시돼요.') + `
        <div class="panel">${F('site.heroEyebrow', '작은 머리글', 'text', { ph: 'JUDO ACADEMY' })}
          ${F('site.heroTitle', '큰 제목', 'textarea', { rows: 2, help: '줄바꿈 그대로 표시됩니다' })}
          ${F('site.heroSub', '소개 문구', 'textarea', { rows: 3 })}
          ${F('site.heroEnglish', '큰 영문 띠 문구', 'text', { help: '띄어쓰기마다 한 줄씩 크게 표시돼요. 비우면 숨김. 예) Fall Rise Repeat' })}
          ${F('site.heroRotate', '돌아가는 강조 단어 (한 줄에 하나)', 'lines', { rows: 3, help: '큰 제목의 **굵은 단어** 자리에서 번갈아 바뀌며 나타나요. 비우면 고정.' })}
          ${F('site.heroImage', '대표 사진 (카톡·검색 미리보기용)', 'image', { help: '링크를 공유할 때 미리보기로 뜨는 사진. 비우면 갤러리 첫 사진을 씁니다.' })}
          ${F('site.subImage', '서브페이지 상단 배너 사진 (선택)', 'image', { help: '어둡게 덮여서 배경으로 깔려요. 비우면 네이비 배경.' })}</div>`;
    },
    about() {
      return title('도장 소개', '소개 > 관장 프로필 페이지 맨 위에 나오는 도장 소개 글입니다.') + `<div class="panel">
        ${F('site.aboutTitle', '소개 제목', 'textarea', { rows: 2, help: '**굵게** 강조 가능' })}${F('site.aboutText', '소개 글', 'textarea', { rows: 7 })}${F('site.aboutImage', '소개 사진 (선택)', 'image')}</div>`;
    },
    contactpage() {
      return title('상담안내 페이지', '상담 절차, 안내 문구, 자주 묻는 질문') + `
        <div class="panel">${F('site.contactGuide', '상담 폼 위 안내 문구', 'textarea', { rows: 2 })}</div>
        <div class="panel"><h2>상담 · 등록 절차</h2>${listEditor('steps', 'steps')}</div>
        <div class="panel"><h2>자주 묻는 질문</h2>${listEditor('faqs', 'faqs')}</div>`;
    },
    values() { return title('도장 강점', '"우리 도장이 갖춘 기본기" 카드. 3개를 권장해요.') + `<div class="panel">${listEditor('values', 'values')}</div>`; },
    coach() {
      return title('지도자', '이름을 비우면 섹션이 숨겨집니다.') + `<div class="panel"><div class="grid2">${F('coach.name', '이름')}${F('coach.role', '직함', 'text', { ph: '관장' })}</div>
        ${F('coach.photo', '프로필 사진', 'image')}${F('coach.intro', '소개 / 지도 철학', 'textarea', { rows: 3 })}
        <div class="grid2">${F('coach.careers', '이력 (한 줄에 하나)', 'lines', { rows: 6 })}${F('coach.certs', '자격 · 수상 (한 줄에 하나)', 'lines', { rows: 6 })}</div></div>`;
    },
    programs() { return title('프로그램', '수업 프로그램 카드. 상담 신청 폼의 "관심 프로그램" 목록에도 쓰입니다.') + `<div class="panel">${listEditor('programs', 'programs')}</div><div class="panel"><h2>수업 진행 순서</h2>${listEditor('flow', 'flow')}</div>`; },
    timetable() {
      const t = C.timetable; t.days = t.days || []; t.slots = t.slots || [];
      const days = DAYS.filter(d => t.days.includes(d));
      const names = [...new Set(C.programs.map(p => p.title).filter(Boolean))];
      return title('시간표', '칸에 수업 이름을 적으세요. 빈 칸은 수업 없음. 오늘 요일은 사이트에서 자동 강조됩니다.') + `
        <div class="panel"><h2>운영 요일</h2>${DAYS.map(d => `<label class="chk"><input type="checkbox" data-day="${d}" ${t.days.includes(d) ? 'checked' : ''}> ${d}</label>`).join('')}</div>
        <div class="panel"><h2>시간표</h2>
          <datalist id="progNames">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
          ${t.slots.length ? `<div class="tt-ed"><table><thead><tr><th>시간</th>${days.map(d => `<th>${d}</th>`).join('')}<th></th></tr></thead><tbody>
          ${t.slots.map((s, i) => `<tr><td class="time"><input data-p="timetable.slots.${i}.time" value="${esc(s.time)}" placeholder="16:00-17:00"></td>
            ${days.map(d => `<td><input list="progNames" data-p="timetable.slots.${i}.cells.${d}" value="${esc((s.cells || {})[d])}"></td>`).join('')}
            <td class="act">${moveBtns('timetable.slots', i, t.slots.length)}</td></tr>`).join('')}</tbody></table></div>`
            : '<div class="empty">시간대를 추가하세요.</div>'}
          <div class="row" style="margin-top:12px"><button class="btn" data-act="tt-add">+ 시간대 추가</button>${t.slots.length ? '<button class="btn line" data-act="tt-sort">시간순 정렬</button>' : ''}</div>
        </div>
        <div class="panel">${F('timetable.note', '시간표 아래 안내 문구 (선택)', 'text', { ph: '예) 공휴일은 휴관합니다' })}</div>`;
    },
    notices() { return title('공지사항', '"상단 고정"은 맨 위에, "팝업"은 사이트 접속 시 창으로 뜹니다 (오늘 하루 보지 않기 지원).') + `<div class="panel">${listEditor('notices', 'notices')}</div>`; },
    gallery() {
      const g = C.gallery;
      return title('갤러리', '사진은 올릴 때 자동으로 줄여서(최대 1600px) 저장되니 원본 그대로 올려도 돼요. 첫 번째 사진이 메인 사진 대체로 쓰입니다.') + `
        <div class="drop" id="drop">사진을 여기로 끌어다 놓거나 <button class="btn sm" data-act="g-pick">사진 선택 (여러 장 가능)</button></div>
        ${g.length ? `<div class="gal">${g.map((x, i) => `<div class="gi"><div class="ph" style="background-image:url('${esc(x.src)}')">${C.site.heroImage === x.src ? '<span class="hero">메인</span>' : ''}</div>
          <div class="b"><input data-p="gallery.${i}.caption" value="${esc(x.caption)}" placeholder="설명 (선택)">
          <div class="row"><button class="btn line sm" data-act="up" data-path="gallery" data-i="${i}" ${i === 0 ? 'disabled' : ''}>←</button><button class="btn line sm" data-act="down" data-path="gallery" data-i="${i}" ${i === g.length - 1 ? 'disabled' : ''}>→</button>
          <button class="btn line sm" data-act="g-hero" data-i="${i}">메인</button><button class="btn danger sm" data-act="del" data-path="gallery" data-i="${i}">삭제</button></div></div></div>`).join('')}</div>`
          : '<div class="empty">아직 사진이 없어요. 인스타그램 사진을 저장해서 올려보세요.</div>'}`;
    },
    reviews() { return title('후기', '관원·학부모 후기 (본인 동의를 받은 내용만 올려주세요).') + `<div class="panel">${listEditor('reviews', 'reviews')}</div>`; },
    inq() {
      const list = INQ.filter(x => inqFilter === 'all' || x.status === inqFilter);
      const dt = ms => new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      return title('상담 신청', '사이트 상담 폼으로 들어온 신청. 여기서 바뀌는 내용은 바로 저장됩니다.') + `
        <div class="filter">${[['new', `새 신청 ${newCount()}`], ['done', '연락 완료'], ['all', '전체']].map(f => `<button data-filter="${f[0]}" class="${inqFilter === f[0] ? 'on' : ''}">${f[1]}</button>`).join('')}
          <button data-act="inq-reload" title="새로고침">↻</button></div>
        ${list.length ? list.map(x => `<div class="inq ${x.status}"><div class="top"><b>${esc(x.name)} · ${x.masked ? `<span class="masked" title="접수 7일 경과 — 개인정보 보호로 뒤 4자리만 보관됩니다">${esc(x.phone)} 🔒</span>` : `<a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>`}</b><span class="meta">${dt(x.createdAt)}</span></div>
          <div class="meta">${x.program ? '관심: ' + esc(x.program) : ''}${x.program && x.time ? ' · ' : ''}${x.time ? '연락 가능: ' + esc(x.time) : ''}</div>
          ${x.message ? `<div class="msg">${esc(x.message)}</div>` : ''}
          <div class="row" style="margin-top:8px">${x.status === 'new' ? `<button class="btn sm" data-act="inq-status" data-id="${x.id}" data-s="done">연락 완료로 표시</button>` : `<button class="btn line sm" data-act="inq-status" data-id="${x.id}" data-s="new">새 신청으로 되돌리기</button>`}
          <button class="btn danger sm" data-act="inq-del" data-id="${x.id}">삭제</button></div></div>`).join('')
          : '<div class="empty">해당하는 상담 신청이 없어요.</div>'}`;
    },
    settings() {
      return title('설정 · 백업', '') + `
        <div class="panel"><h2>백업</h2><p class="desc">사이트 내용 전체(사진 주소 포함)를 파일로 내려받습니다. 큰 수정 전에 받아두세요.</p><a class="btn line" href="${BASE}/api/admin/backup">백업 파일 받기</a></div>
        <div class="panel"><h2>사용하지 않는 사진 정리</h2><p class="desc">삭제했거나 교체한 사진 파일을 서버에서 지워 용량을 줄입니다. (저장된 내용 기준, 1시간 이내 올린 파일은 보존)</p><button class="btn line" data-act="cleanup">정리하기</button></div>
        <div class="panel"><h2>비밀번호</h2><p class="desc">관리자 비밀번호는 서버 환경변수 <code>ADMIN_PASSWORD</code> 로 바꿉니다. 로그인은 12시간 유지됩니다.</p><button class="btn danger" data-act="logout">로그아웃</button></div>`;
    }
  };

  // ---------- render ----------
  function render() {
    const y = $('.main') ? window.scrollY : 0;
    app.innerHTML = `<div class="shell"><aside class="side"><a class="brand" href="${BASE}/" title="사이트 메인으로">${esc(C.site.name || '유도관')}<small>관리자 · 누르면 메인으로</small></a>
      <nav>${TABS.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}${k === 'inq' && newCount() ? `<span class="cnt">${newCount()}</span>` : ''}</button>`).join('')}</nav>
      <div class="bottom"><a href="${BASE}/">✏️ 사이트 화면에서 편집하기</a><button data-act="logout">로그아웃</button></div></aside>
      <main class="main"><div class="mtop"><button class="btn line sm" data-act="nav">☰</button><b>${esc((TABS.find(t => t[0] === tab) || [])[1])}</b></div>${PAGES[tab]()}</main></div>
      <div class="savebar${dirty ? ' show' : ''}"><span>저장하지 않은 변경사항이 있어요</span><button class="btn" data-act="save">저장</button></div>
      <input type="file" id="filePick" accept="image/*" hidden><input type="file" id="galPick" accept="image/*" multiple hidden>`;
    return y;
  }
  const rerender = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };
  function go(t) { tab = t; document.body.classList.remove('nav-open'); render(); window.scrollTo(0, 0); }

  // ---------- image upload (브라우저에서 줄인 뒤 업로드) ----------
  async function shrink(file, max = 1600) {
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (_) { src = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('이미지를 읽을 수 없어요 (HEIC는 jpg로 바꿔 올려주세요)')); im.src = URL.createObjectURL(file); }); }
    const w = src.width, h = src.height, s = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    let d = c.toDataURL('image/webp', 0.82);
    if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', 0.85);
    return d;
  }
  async function uploadFile(file) {
    if (!file.type.startsWith('image/')) throw new Error('이미지 파일만 올릴 수 있어요');
    const data = await shrink(file);
    return (await api('/api/admin/upload', { method: 'POST', body: JSON.stringify({ data }) })).url;
  }
  async function addGallery(files) {
    files = [...files].filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    let ok = 0;
    for (const f of files) {
      toast(`사진 올리는 중… (${ok + 1}/${files.length})`);
      try { C.gallery.push({ id: uid(), src: await uploadFile(f), caption: '' }); ok++; } catch (e) { toast(e.message, true); }
    }
    markDirty(); rerender();
    toast(`${ok}장 추가됨 — 저장을 눌러야 사이트에 반영돼요`);
  }

  // ---------- events ----------
  function onField(e) {
    const el = e.target;
    if (el.dataset.day) {
      const d = el.dataset.day, set = new Set(C.timetable.days || []);
      el.checked ? set.add(d) : set.delete(d);
      C.timetable.days = DAYS.filter(x => set.has(x)); markDirty(); return rerender();
    }
    const p = el.dataset.p; if (!p) return;
    let v = el.value;
    if (el.dataset.t === 'check') v = el.checked;
    else if (el.dataset.t === 'lines') v = el.value.split('\n').map(s => s.trim()).filter(Boolean);
    setP(p, v); markDirty();
  }
  app.addEventListener('input', onField);
  app.addEventListener('change', e => { if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') onField(e); });

  app.addEventListener('change', async e => {
    if (e.target.id === 'galPick') { await addGallery(e.target.files); e.target.value = ''; }
    if (e.target.id === 'filePick') {
      const f = e.target.files[0], p = e.target.dataset.p; e.target.value = '';
      if (!f || !p) return;
      try { toast('사진 올리는 중…'); setP(p, await uploadFile(f)); markDirty(); rerender(); toast('사진 변경됨 — 저장을 눌러주세요'); } catch (err) { toast(err.message, true); }
    }
  });

  app.addEventListener('dragover', e => { const d = e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
  app.addEventListener('dragleave', e => { const d = e.target.closest('#drop'); d && d.classList.remove('over'); });
  app.addEventListener('drop', e => { const d = e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.remove('over'); addGallery(e.dataTransfer.files); } });

  app.addEventListener('click', async e => {
    const tb = e.target.closest('[data-tab]'); if (tb) return go(tb.dataset.tab);
    const fl = e.target.closest('[data-filter]'); if (fl) { inqFilter = fl.dataset.filter; return rerender(); }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, path = b.dataset.path, i = +b.dataset.i;
    const arr = path ? getP(path) : null;
    try {
      switch (act) {
        case 'nav': document.body.classList.toggle('nav-open'); return;
        case 'save': return save();
        case 'add': {
          if (!getP(path)) setP(path, []);
          getP(path).push(LISTS[b.dataset.key].new()); markDirty(); rerender();
          const items = $$('.item'); items.length && items[items.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        case 'del': if (!confirm('삭제할까요? (저장해야 반영됩니다)')) return; arr.splice(i, 1); markDirty(); return rerender();
        case 'up': if (i > 0) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; markDirty(); rerender(); } return;
        case 'down': if (i < arr.length - 1) { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; markDirty(); rerender(); } return;
        case 'upload': { const f = $('#filePick'); f.dataset.p = b.dataset.p; return f.click(); }
        case 'clearimg': setP(b.dataset.p, ''); markDirty(); return rerender();
        case 'g-pick': return $('#galPick').click();
        case 'g-hero': C.site.heroImage = C.gallery[i].src; markDirty(); rerender(); return toast('메인 사진으로 지정됨 — 저장을 눌러주세요');
        case 'tt-add': C.timetable.slots.push({ id: uid(), time: '', cells: {} }); markDirty(); return rerender();
        case 'tt-sort': C.timetable.slots.sort((a, c) => { const f = t => { const m = String(t || '').match(/(\d{1,2})\s*[:시]\s*(\d{2})?/); return m ? +m[1] * 60 + +(m[2] || 0) : 9999; }; return f(a.time) - f(c.time); }); markDirty(); return rerender();
        case 'quick-notice': C.notices.unshift(LISTS.notices.new()); markDirty(); return go('notices');
        case 'inq-reload': INQ = await api('/api/admin/inquiries'); rerender(); return toast('새로고침됨');
        case 'inq-status': await api('/api/admin/inquiries/' + b.dataset.id, { method: 'PATCH', body: JSON.stringify({ status: b.dataset.s }) });
          INQ.find(x => x.id === b.dataset.id).status = b.dataset.s; return rerender();
        case 'inq-del': if (!confirm('이 상담 신청을 삭제할까요?')) return;
          await api('/api/admin/inquiries/' + b.dataset.id, { method: 'DELETE' }); INQ = INQ.filter(x => x.id !== b.dataset.id); return rerender();
        case 'cleanup': { if (dirty) return toast('먼저 변경사항을 저장해 주세요', true); const r = await api('/api/admin/cleanup', { method: 'POST', body: '{}' }); return toast(`사진 ${r.removed}개 정리됨`); }
        case 'logout': if (dirty && !confirm('저장하지 않은 변경사항이 사라집니다. 로그아웃할까요?')) return;
          await api('/api/admin/logout', { method: 'POST', body: '{}' }); dirty = false; try { localStorage.removeItem('fj_admin'); } catch (_) {} return showLogin();
      }
    } catch (err) { toast(err.message, true); }
  });

  async function save() {
    const btn = $('.savebar .btn'); btn.disabled = true;
    try {
      const startMin = t => { const m = String(t || '').match(/(\d{1,2})\s*[:시]\s*(\d{2})?/); return m ? +m[1] * 60 + +(m[2] || 0) : 9999; };
      (C.timetable.slots || []).sort((a, b) => startMin(a.time) - startMin(b.time));
      await api('/api/admin/content', { method: 'PUT', body: JSON.stringify(C) });
      dirty = false; $('.savebar').classList.remove('show'); toast('저장 완료 — 사이트에 반영되었어요');
    } catch (e) { toast(e.message, true); } finally { btn.disabled = false; }
  }
  addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 's' && C) { e.preventDefault(); dirty && save(); } });
  addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- login / boot ----------
  function showLogin() {
    C = null;
    app.innerHTML = `<div class="login"><form id="lf"><h1>관리자 로그인</h1><p>도장 홈페이지 관리</p>${window.__DEMO_PW__ ? `<p class="demo-pw">🧪 테스트용 비밀번호: <b>${esc(window.__DEMO_PW__)}</b></p>` : ''}
      <div class="fld"><label>비밀번호</label><input type="password" name="pw" autocomplete="current-password" autofocus required></div>
      <button class="btn">로그인</button></form></div>`;
    $('#lf').onsubmit = async e => {
      e.preventDefault();
      try {
        await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: e.target.pw.value }) });
        try { localStorage.setItem('fj_admin', '1'); } catch (_) {}
        if (location.hash !== '#panel') return location.href = BASE + '/';   // 로그인하면 실제 사이트 화면에서 바로 편집
        boot();
      }
      catch (err) { toast(err.message, true); }
    };
  }
  async function boot() {
    try {
      await api('/api/admin/status');
      try { localStorage.setItem('fj_admin', '1'); } catch (_) {}
      if (location.hash !== '#panel') { location.href = BASE + '/'; return; }   // 이미 로그인 상태면 사이트 편집 화면으로
      [C, INQ] = await Promise.all([api('/api/admin/content'), api('/api/admin/inquiries')]);
      ['values', 'programs', 'notices', 'gallery', 'reviews', 'flow', 'steps', 'faqs'].forEach(k => { if (!Array.isArray(C[k])) C[k] = []; });
      C.site = C.site || {}; C.coach = C.coach || {}; C.timetable = C.timetable || { days: [], slots: [] };
      render();
    } catch (_) { /* 401 이면 api()가 로그인 화면을 띄움 */ }
  }
  boot();
})();
