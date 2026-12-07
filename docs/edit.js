// 관리자 모드: 실제 사이트 화면 위에서 바로 수정 (로그인한 관리자에게만 로드됨)
(() => {
  'use strict';
  const FJ = window.FJ;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = FJ.esc;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const IC = window.ICONS || {};
  const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  const DRAFT = 'fj_draft';
  const PREVIEW = 'fj_preview';
  const EMOJIS = ['🥋', '🥇', '🏆', '🏅', '💪', '🔥', '⭐', '✨', '👊', '🙇', '🧒', '👨‍👩‍👧', '🧑‍🎓', '🛡️', '🎯', '⏰', '📍', '📞', '💬', '❤️', '🤝', '🧘', '🏃', '⚡', '🌱', '📅', '✅', '👍', '😊', '柔'];
  let C, dirty = false, preview = false, status = { live: false, newInquiries: 0 };

  const BASE = String(window.__BASE__ || '').replace(/\/$/, '');
  const isImg = v => /^(\/uploads\/|https?:\/\/|data:image\/)/.test(String(v || ''));
  const getP = p => p.split('.').reduce((o, k) => o == null ? o : o[k], C);
  const setP = (p, v) => { const ks = p.split('.'), last = ks.pop(); const o = ks.reduce((o, k) => (o[k] == null ? (o[k] = {}) : o[k]), C); o[last] = v; };

  // ---------- 목록 / 묶음 정의 ----------
  const LISTS = {
    values: { name: '강점', fields: [['icon', '아이콘', 'icon'], ['title', '제목'], ['desc', '설명', 'textarea']], new: () => ({ id: uid(), icon: '🥋', title: '', desc: '' }) },
    programs: { name: '프로그램', fields: [['title', '프로그램 이름'], ['target', '대상 (예: 초등학생)'], ['desc', '설명', 'textarea'], ['icon', '사진 없을 때 보이는 아이콘', 'icon']], new: () => ({ id: uid(), title: '', target: '', desc: '', icon: 'belt', image: '' }) },
    flow: { name: '진행 단계', fields: [['title', '단계 이름'], ['desc', '설명']], new: () => ({ id: uid(), title: '', desc: '' }) },
    steps: { name: '절차', fields: [['title', '단계 이름'], ['desc', '설명']], new: () => ({ id: uid(), title: '', desc: '' }) },
    faqs: { name: '질문', fields: [['q', '질문'], ['a', '답변', 'textarea']], new: () => ({ id: uid(), q: '', a: '' }) },
    notices: { name: '공지', fields: [['title', '제목'], ['date', '날짜', 'date'], ['pinned', '맨 위에 고정', 'check'], ['popup', '사이트 접속 시 팝업으로 띄우기', 'check'], ['format', '작성 방식', 'format'], ['body', '내용', 'notice']], new: () => ({ id: uid(), title: '', date: today(), pinned: false, popup: false, format: 'text', body: '' }) },
    reviews: { name: '후기', fields: [['name', '작성자 (예: 김OO 학부모님)'], ['source', '출처 (선택)'], ['body', '후기 내용', 'textarea']], new: () => ({ id: uid(), name: '', source: '', body: '' }) },
    'site.hours': { name: '운영 시간', fields: [['label', '구분 (예: 평일)'], ['value', '시간 (예: 15:00 - 22:00)']], new: () => ({ label: '', value: '' }) },
    gallery: { name: '사진', fields: [['caption', '사진 설명 (선택)']], new: null }
  };
  const FORMS = {
    info: ['기본 정보', [['site.name', '도장 이름 (로고·제목에 표시)'], ['site.seoSuffix', '브라우저 탭 제목 뒷부분'], ['site.phone', '전화번호'], ['site.address', '주소'], ['site.addressDetail', '찾아오는 길 메모'],
      ['site.instagram', '인스타그램 주소'], ['site.blog', '블로그 주소'], ['site.kakao', '카카오톡 채널 주소'], ['site.reviewLink', '"후기 더 보기" 링크'], ['site.owner', '대표자명'], ['site.bizNo', '사업자등록번호'], ['site.description', '검색·카톡 미리보기 설명', 'textarea']]],
    coach: ['지도자', [['coach.name', '이름'], ['coach.role', '직함'], ['coach.intro', '소개 / 지도 철학', 'textarea'], ['coach.careers', '이력 (한 줄에 하나씩)', 'lines'], ['coach.certs', '자격 · 수상 (한 줄에 하나씩)', 'lines']]],
    about: ['도장 소개', [['site.aboutTitle', '제목', 'title'], ['site.aboutText', '소개 글', 'textarea']]]
  };
  const LABELS = {
    'site.heroEyebrow': '작은 머리글', 'site.heroTitle': '큰 제목', 'site.heroRotate': '번갈아 바뀌는 강조 단어 (한 줄에 하나)', 'site.heroSub': '소개 문구',
    'site.heroEnglish': '큰 영문 띠 (띄어쓰기마다 한 줄)', 'site.mark': '도장 마크 (글자 또는 이모지)', 'site.contactGuide': '상담 안내 문구', 'site.titles.ctaSub': '아래 문구'
  };

  // ---------- 상태 / 저장 ----------
  function change() {
    dirty = true;
    try { sessionStorage.setItem(DRAFT, JSON.stringify(C)); } catch (_) {}
    FJ.render(); bar();
  }
  async function save() {
    const b = $('[data-tb="save"]'); b.disabled = true; b.textContent = '저장 중…';
    try {
      const r = await fetch('/api/admin/content', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(C) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) throw new Error('로그인이 만료됐어요. 다시 로그인해 주세요 (수정 내용은 이 브라우저에 남아 있어요)');
      if (!r.ok) throw new Error(j.error || '저장 실패');
      dirty = false; try { sessionStorage.removeItem(DRAFT); } catch (_) {}
      toast(status.live ? '✅ 저장 · 배포 완료! 방문자에게 바로 보여요' : '✅ 전체 저장 완료! (아직 배포할 서버가 없어서 이 컴퓨터에만 반영돼요)');
    } catch (e) { toast(e.message, true); }
    bar();
  }

  // ---------- 상단 관리자 바 ----------
  function bar() {
    let el = $('#edBar');
    if (!el) { el = document.createElement('div'); el.id = 'edBar'; document.body.prepend(el); document.body.classList.add('fj-admin'); }
    el.innerHTML = `<span class="ed-mode">🛠 관리자<span class="ed-long"> 모드</span></span>
      <span class="ed-status ${dirty ? 'warn' : ''}">${dirty ? '● 저장 안 된 변경사항 있음' : '✓ 모두 저장됨'}</span>
      ${status.visitsTotal != null ? `<span class="ed-visits" title="관리자에게만 보여요 — 방문자 화면에는 안 나와요">👀 오늘 <b>${status.visitsToday || 0}</b> · 누적 <b>${status.visitsTotal || 0}</b></span>` : ''}
      <div class="ed-tools">
        <button data-tb="preview">${preview ? '✏️ 편집으로 돌아가기' : '👁 미리보기'}</button>
        <button data-tb="naver">📝 블로그 글 가져오기</button>
        <button data-tb="info">⚙️ 기본 정보</button>
        <button data-tb="menu">🧭 메뉴</button>
        <a href="${BASE}/admin#panel">📋 상담함${status.newInquiries ? ` <b>${status.newInquiries}</b>` : ''}</a>
        <button data-tb="help">❔ 사용법</button>
        ${dirty ? '<button data-tb="discard">↩ 되돌리기</button>' : ''}
        <button data-tb="save" class="primary" ${dirty ? '' : 'disabled'}>💾 ${status.live ? '전체 저장 · 배포' : '전체 저장'}</button>
        <button data-tb="logout" class="ghost">로그아웃</button>
      </div>`;
  }
  function help(first) {
    modal(`<h3>🛠 관리자 모드 사용법</h3>
      <ul class="ed-help">
        <li><b>✏️ 수정</b> — 글자 위에 마우스를 올리면 나오는 연필 버튼을 눌러 고쳐요.</li>
        <li><b>목록</b>(강점·프로그램·공지·FAQ 등) — 항목에 마우스를 올리면 <b>✏️ 수정 · ↑↓ 순서 · 🗑 삭제</b>, 아래 <b>＋ 추가</b> 버튼.</li>
        <li><b>사진</b> — 사진 칸에 <b>끌어다 놓거나 클릭</b>해서 넣고, 🗑로 지워요. 갤러리는 여러 장을 한 번에 넣을 수 있어요.</li>
        <li><b>아이콘</b> — 강점·프로그램 수정 창에서 라인 아이콘·<b>이모지</b>를 고르거나 <b>🖼 내 이미지</b>를 넣어요. 첫 화면 큰 마크도 눌러서 바꿀 수 있어요.</li>
        <li><b>버튼·라벨 문구</b> — "상담 신청하기", "운영 시간", "ADDRESS" 같은 고정 문구도 눌러서 바꿀 수 있어요. (기본 문구로 되돌리기 가능)</li>
        <li><b>🧭 메뉴</b> — 위 메뉴 옆 <b>✏️ 메뉴 수정</b>이나 관리자 바의 🧭 메뉴에서 이름·순서·숨김을 바꿔요.</li>
        <li><b>강조색</b> — 제목에서 <code>**이렇게**</code> 별표 두 개로 감싸면 남색 굵은 글씨가 돼요.</li>
        <li><b>다른 페이지</b> — 메뉴로 이동해서 계속 수정해도 변경사항은 유지돼요.</li>
        <li><b>💾 ${status.live ? '전체 저장 · 배포' : '전체 저장'}</b> — 다 고친 뒤 꼭 눌러야 방문자 화면에 반영돼요.</li>
      </ul>
      <h4>📐 사진 크기 안내 <small>(올리면 자동으로 줄여서 저장하니 원본 그대로 올려도 돼요)</small></h4>
      <table class="ed-size"><tr><td>서브페이지 배너</td><td>1920 × 600 · 아주 넓은 가로</td></tr><tr><td>지도자 사진</td><td>900 × 1200 · 세로 (3:4)</td></tr>
        <tr><td>도장 소개 사진</td><td>1000 × 1250 · 세로 (4:5)</td></tr><tr><td>프로그램 사진</td><td>1200 × 900 · 가로 (4:3)</td></tr>
        <tr><td>갤러리</td><td>아무 크기 · 목록에선 정사각형으로 잘려 보이고, 누르면 원래 비율</td></tr></table>`,
      first ? '시작하기' : '닫기', null);
  }

  // ---------- 장식 (렌더 후 연필·도구 버튼 붙이기) ----------
  function decorate() {
    if (preview) return;
    $$('[data-e]').forEach(el => { if (!el.querySelector(':scope > .ed-pen')) el.insertAdjacentHTML('beforeend', '<button type="button" class="ed-pen" title="수정">✏️</button>'); });
    $$('[data-form]').forEach(el => { if (!el.querySelector(':scope > .ed-pen')) el.insertAdjacentHTML('beforeend', `<button type="button" class="ed-pen ed-pen-lg">✏️ ${FORMS[el.dataset.form] ? FORMS[el.dataset.form][0] : el.dataset.form.startsWith('hours') ? '운영 시간' : el.dataset.form === 'biz' ? '사업자 정보' : '시간표'} 수정</button>`); });
    $$('[data-li]').forEach(el => {
      const L = LISTS[el.dataset.li], n = (getP(el.dataset.li) || []).length, i = +el.dataset.i;
      el.insertAdjacentHTML('beforeend', `<div class="ed-bar">${L.fields.length ? '<button type="button" data-act="edit">✏️ 수정</button>' : ''}
        <button type="button" data-act="up" ${i === 0 ? 'disabled' : ''} title="앞으로">↑</button><button type="button" data-act="down" ${i === n - 1 ? 'disabled' : ''} title="뒤로">↓</button>
        <button type="button" data-act="del" class="danger" title="삭제">🗑</button></div>`);
    });
    $$('[data-img]').forEach(el => {
      const has = !!FJ.url(getP(el.dataset.img));
      el.insertAdjacentHTML('beforeend', `<div class="ed-imgbar"><span class="ed-size">📐 ${esc(el.dataset.size)}</span>
        <button type="button" data-img-act="pick">📷 ${has ? '사진 바꾸기' : '사진 넣기'}</button>${has ? '<button type="button" data-img-act="del" class="danger">🗑 삭제</button>' : ''}</div>`);
    });
  }

  // ---------- 수정 창 ----------
  function fieldHtml(name, label, type, value) {
    const id = 'f_' + name.replace(/\W/g, '_');
    const hint = type === 'title' ? '<small>줄바꿈 그대로 보여요. <code>**단어**</code>로 감싸면 강조색</small>' : '';
    if (type === 'format') return `<div class="ed-fld"><label>${esc(label)}</label><div class="ed-seg">
        <label><input type="radio" name="${name}" value="text" ${value !== 'html' ? 'checked' : ''}><span>✍️ 글쓰기</span></label>
        <label><input type="radio" name="${name}" value="html" ${value === 'html' ? 'checked' : ''}><span>&lt;/&gt; HTML</span></label></div></div>`;
    if (type === 'notice') return `<div class="ed-fld ed-notice"><label for="${id}">${esc(label)}</label><textarea id="${id}" name="${name}" rows="9">${esc(value)}</textarea>
        <small class="ed-n-text">쓴 그대로(줄바꿈 포함) 보여요.</small>
        <small class="ed-n-html">HTML 태그를 그대로 붙여넣으세요 (예: <code>&lt;b&gt;굵게&lt;/b&gt;</code>, <code>&lt;img src="https://..."&gt;</code>, 표·목록). 스크립트 등 위험한 코드는 자동으로 빠져요.</small>
        <div class="ed-n-html ed-prev"><b>미리보기</b><div class="ed-prev-in body html"></div></div></div>`;
    if (type === 'check') return `<label class="ed-chk"><input type="checkbox" name="${name}" ${value ? 'checked' : ''}> ${esc(label)}</label>`;
    if (type === 'icon' || type === 'emoji') {
      const opts = (type === 'icon' ? Object.keys(IC).map(k => `<button type="button" class="ed-ico${value === k ? ' on' : ''}" data-v="${k}" title="${esc(IC[k][0])}"><svg viewBox="0 0 24 24">${IC[k][1]}</svg></button>`).join('') : '')
        + EMOJIS.map(e => `<button type="button" class="ed-ico emo${value === e ? ' on' : ''}" data-v="${e}">${e}</button>`).join('');
      const img = isImg(value);
      return `<div class="ed-fld" data-icofld><label>${esc(label)}</label><div class="ed-icons">${opts}</div>
        <input type="hidden" name="${name}" value="${esc(value)}"><input class="ed-ico-in" value="${IC[value] || img ? '' : esc(value)}" placeholder="또는 직접 입력 (이모지·글자 붙여넣기)" maxlength="8">
        <div class="ed-ico-img"><span class="ed-ico-prev${img ? ' on' : ''}">${img ? `<img src="${esc(value)}" alt="">` : '🖼'}</span>
          <div><button type="button" class="ed-ico-up">🖼 내 이미지 넣기</button><small>클릭하거나 이 칸에 끌어다 놓기 · 정사각형 PNG(배경 투명) 권장, 512×512 정도</small></div></div></div>`;
    }
    const input = type === 'textarea' || type === 'title' || type === 'lines'
      ? `<textarea id="${id}" name="${name}" rows="${type === 'lines' ? 5 : type === 'title' ? 3 : 5}">${esc(type === 'lines' ? (value || []).join('\n') : value)}</textarea>`
      : `<input id="${id}" name="${name}" type="${type === 'date' ? 'date' : 'text'}" value="${esc(value)}">`;
    return `<div class="ed-fld"><label for="${id}">${esc(label)}</label>${input}${hint}</div>`;
  }
  function readForm(form, fields, set) {
    fields.forEach(([name, , type]) => {
      const el = form.elements[name]; if (!el) return;
      let v = type === 'check' ? el.checked : el.value;
      if (type === 'lines') v = v.split('\n').map(s => s.trim()).filter(Boolean);
      set(name, v);
    });
  }
  function modal(inner, okLabel, onOk, extraBtn) {
    closeModal();
    const m = document.createElement('div'); m.id = 'edModal';
    m.innerHTML = `<form class="ed-box" novalidate>${inner}<div class="ed-actions">${extraBtn || ''}<span></span>${onOk ? '<button type="button" data-m="cancel">취소</button>' : ''}<button type="submit" class="primary">${okLabel}</button></div></form>`;
    document.body.appendChild(m);
    const f = m.querySelector('form');
    f.onsubmit = e => { e.preventDefault(); if (onOk && onOk(f) === false) return; closeModal(); };
    m.addEventListener('click', e => {
      if (e.target === m || e.target.closest('[data-m="cancel"]')) closeModal();
      const ico = e.target.closest('.ed-ico');
      if (ico) { const box = ico.closest('.ed-fld'); box.querySelectorAll('.ed-ico').forEach(b => b.classList.toggle('on', b === ico)); box.querySelector('input[type=hidden]').value = ico.dataset.v; box.querySelector('.ed-ico-in').value = ''; setIcoPrev(box, ''); }
      const up = e.target.closest('.ed-ico-up');
      if (up) pick(false, fs => fs[0] && icoUpload(up.closest('.ed-fld'), fs[0]));
    });
    f.addEventListener('input', e => { if (e.target.classList.contains('ed-ico-in')) { const box = e.target.closest('.ed-fld'); box.querySelector('input[type=hidden]').value = e.target.value.trim(); setIcoPrev(box, ''); box.querySelectorAll('.ed-ico').forEach(b => b.classList.toggle('on', b.dataset.v === e.target.value.trim())); } });
    const first = f.querySelector('input:not([type=checkbox]):not([type=hidden]):not(.ed-ico-in),textarea'); first && setTimeout(() => first.focus(), 30);
    return f;
  }
  // 아이콘 칸에 내 이미지 넣기 (작게 줄여서 업로드)
  function setIcoPrev(box, u) {
    const p = box.querySelector('.ed-ico-prev'); if (!p) return;
    p.classList.toggle('on', !!u); p.innerHTML = u ? `<img src="${esc(u)}" alt="">` : '🖼';
  }
  async function icoUpload(box, file) {
    try {
      toast('🖼 이미지 올리는 중…');
      const u = await upload(file, 512);
      box.querySelector('input[type=hidden]').value = u; box.querySelector('.ed-ico-in').value = '';
      box.querySelectorAll('.ed-ico').forEach(b => b.classList.remove('on')); setIcoPrev(box, u);
      toast('이미지를 넣었어요 — 적용을 눌러주세요');
    } catch (err) { toast(err.message, true); }
  }
  function closeModal() { const m = $('#edModal'); m && m.remove(); }
  addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  function editText(path, type, def) {
    const label = LABELS[path] || (path.startsWith('site.titles.') ? (type === 'text' ? '문구' : '제목') : '내용');
    modal(`<h3>✏️ ${esc(label)} 수정</h3>${fieldHtml('v', label, type === 'emoji' ? 'emoji' : type, getP(path) ?? def ?? '')}`, '적용', f => {
      let v = f.elements.v.value;
      if (type === 'lines') v = v.split('\n').map(s => s.trim()).filter(Boolean);
      setP(path, v); change();
    }, path.startsWith('site.titles.') ? '<button type="button" data-reset class="ghost">기본 문구로</button>' : '');
    const r = $('#edModal [data-reset]');
    if (r) r.onclick = () => { delete (C.site.titles || {})[path.split('.')[2]]; closeModal(); change(); };
  }
  function editItem(list, i, isNew) {
    const L = LISTS[list], item = getP(list)[i];
    modal(`<h3>${isNew ? '＋ 새 ' : '✏️ '}${L.name}${isNew ? ' 추가' : ' 수정'}</h3>${L.fields.map(([n, l, t]) => fieldHtml(n, l, t || 'text', item[n] ?? '')).join('')}`, isNew ? '추가' : '적용', f => {
      readForm(f, L.fields, (n, v) => { item[n] = v; }); change();
    });
    if (isNew) $('#edModal [data-m="cancel"]').onclick = () => { getP(list).splice(i, 1); closeModal(); change(); };
    if (list === 'notices') noticeMode($('#edModal form'));
  }
  // 공지: 글쓰기 / HTML 전환 + HTML 미리보기
  function noticeMode(f) {
    const sync = () => {
      const html = (f.querySelector('input[name=format]:checked') || {}).value === 'html';
      f.classList.toggle('is-html', html);
      const ta = f.querySelector('.ed-notice textarea');
      ta.style.fontFamily = html ? 'ui-monospace,Menlo,monospace' : ''; ta.style.fontSize = html ? '13.5px' : '';
      if (html) f.querySelector('.ed-prev-in').innerHTML = FJ.cleanHtml(ta.value) || '<span style="color:#adb5bd">(비어 있음)</span>';
    };
    f.addEventListener('change', e => { if (e.target.name === 'format') sync(); });
    f.addEventListener('input', e => { if (e.target.closest('.ed-notice')) sync(); });
    sync();
  }
  function editForm(name) {
    if (name === 'timetable') return editTimetable();
    if (name.startsWith('hours')) return editHours(name.split(':')[1]);
    if (name === 'biz') return editBiz();
    const [title, fields] = FORMS[name];
    modal(`<h3>✏️ ${title} 수정</h3>${fields.map(([p, l, t]) => fieldHtml(p, l, t || 'text', getP(p) ?? '')).join('')}`, '적용', f => {
      readForm(f, fields, setP); change();
    });
  }
  function editTimetable() {
    const t = C.timetable = C.timetable || { days: [], slots: [], note: '' };
    t.days = t.days || []; t.slots = t.slots || [];
    const work = JSON.parse(JSON.stringify(t));
    const names = [...new Set((C.programs || []).map(p => p.title).filter(Boolean))];
    const draw = () => {
      const days = DAYS.filter(d => work.days.includes(d));
      return `<h3>✏️ 시간표 수정</h3><p class="ed-sub">칸에 수업 이름을 적으세요. 빈 칸은 수업 없음 · 저장하면 이른 시간부터 자동 정렬돼요.</p>
        <div class="ed-days">${DAYS.map(d => `<label class="ed-chk"><input type="checkbox" data-day="${d}" ${work.days.includes(d) ? 'checked' : ''}> ${d}</label>`).join('')}</div>
        <datalist id="edProg">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <div class="ed-tt"><table><thead><tr><th>시간</th>${days.map(d => `<th>${d}</th>`).join('')}<th></th></tr></thead><tbody>
        ${work.slots.map((s, i) => `<tr><td><input data-r="${i}" data-k="time" value="${esc(s.time)}" placeholder="16:00 - 17:00"></td>${days.map(d => `<td><input list="edProg" data-r="${i}" data-k="${d}" value="${esc((s.cells || {})[d])}"></td>`).join('')}
          <td><button type="button" data-delrow="${i}" class="danger">🗑</button></td></tr>`).join('')}</tbody></table></div>
        <button type="button" data-addrow class="ed-add">＋ 시간대 추가</button>
        ${fieldHtml('note', '시간표 아래 안내 문구', 'text', work.note || '')}`;
    };
    const f = modal(draw(), '적용', form => {
      work.note = form.elements.note.value;
      C.timetable = work; change();
    });
    const box = f; box.classList.add('wide');
    const sync = () => $$('input[data-r]', box).forEach(inp => { const s = work.slots[+inp.dataset.r]; if (inp.dataset.k === 'time') s.time = inp.value; else { s.cells = s.cells || {}; s.cells[inp.dataset.k] = inp.value; } });
    const redraw = () => { sync(); const note = box.elements.note.value; work.note = note; box.firstChild && (box.innerHTML = draw() + box.querySelector('.ed-actions').outerHTML); };
    box.addEventListener('click', e => {
      if (e.target.closest('[data-addrow]')) { sync(); work.slots.push({ id: uid(), time: '', cells: {} }); redraw(); }
      const del = e.target.closest('[data-delrow]'); if (del) { sync(); work.slots.splice(+del.dataset.delrow, 1); redraw(); }
    });
    box.addEventListener('change', e => {
      const d = e.target.dataset.day; if (!d) return;
      sync(); const set = new Set(work.days); e.target.checked ? set.add(d) : set.delete(d); work.days = DAYS.filter(x => set.has(x)); redraw();
    });
    box.addEventListener('input', e => { if (e.target.dataset.r != null) sync(); });
  }

  // ---------- 운영 시간 (제목 + 줄 추가·삭제·순서 한 번에) ----------
  function editHours(tk) {
    const DEF = { ftHours: '운영 시간', locHours: 'OPEN HOURS' }, titles = C.site.titles || {};
    const work = JSON.parse(JSON.stringify(C.site.hours || [])).filter(h => h.label || h.value);
    let title = titles[tk] ?? DEF[tk];
    const draw = () => `<h3>🕒 운영 시간 수정</h3><p class="ed-sub">여기서 고치면 푸터 · 오시는 길 · 상담안내의 운영 시간이 함께 바뀌어요.</p>
      <div class="ed-fld"><label>제목 <small>(이 자리에 보이는 제목)</small></label><input data-title value="${esc(title)}" placeholder="${esc(DEF[tk])}"></div>
      <div class="ed-fld"><label>시간</label><div class="ed-menu">${work.map((h, i) => `<div class="ed-mrow">
        <input data-h="${i}" data-k="label" value="${esc(h.label)}" placeholder="구분 (예: 평일)">
        <input data-h="${i}" data-k="value" class="wide" value="${esc(h.value)}" placeholder="시간 (예: 15:00 - 22:00)">
        <button type="button" data-hmv="${i}:-1" ${i ? '' : 'disabled'} title="위로">↑</button><button type="button" data-hmv="${i}:1" ${i < work.length - 1 ? '' : 'disabled'} title="아래로">↓</button>
        <button type="button" data-hdel="${i}" title="삭제">🗑</button></div>`).join('') || '<p class="ed-sub">아직 없어요. 아래 버튼으로 추가하세요.</p>'}</div></div>
      <button type="button" class="ed-add" data-hadd>＋ 줄 추가</button>`;
    const f = modal(draw(), '적용', () => {
      sync();
      C.site.titles = titles;
      if (title.trim() && title.trim() !== DEF[tk]) titles[tk] = title.trim(); else delete titles[tk];
      C.site.hours = work.map(h => ({ label: h.label.trim(), value: h.value.trim() })).filter(h => h.label || h.value);
      change();
    });
    const sync = () => { title = f.querySelector('[data-title]').value; $$('input[data-h]', f).forEach(inp => { work[+inp.dataset.h][inp.dataset.k] = inp.value; }); };
    const redraw = () => { const act = f.querySelector('.ed-actions').outerHTML; f.innerHTML = draw() + act; };
    f.addEventListener('click', e => {
      const m = e.target.closest('[data-hmv]'), d = e.target.closest('[data-hdel]');
      if (e.target.closest('[data-hadd]')) { sync(); work.push({ label: '', value: '' }); redraw(); const ins = $$('input[data-k="label"]', f); ins.length && ins[ins.length - 1].focus(); }
      if (m) { sync(); const [i, s] = m.dataset.hmv.split(':').map(Number); [work[i], work[i + s]] = [work[i + s], work[i]]; redraw(); }
      if (d) { sync(); work.splice(+d.dataset.hdel, 1); redraw(); }
    });
  }

  // ---------- 푸터 사업자 정보 (항목 이름 + 내용 + 추가 줄) ----------
  function editBiz() {
    const S = C.site, titles = S.titles || {};
    const FIX = [['name', '상호', '도장 이름 (로고·제목에도 쓰여요)'], ['owner', '대표', '대표자 이름 — 상호 옆 괄호에 표시'], ['bizNo', '사업자등록번호', '000-00-00000'], ['address', '주소', '지도 버튼에도 쓰여요'], ['phone', '전화번호', '010-0000-0000']];
    const fix = FIX.map(([k, d, ph]) => ({ k, d, ph, label: titles['biz_' + k] ?? d, value: S[k] || '' }));
    const extra = JSON.parse(JSON.stringify(S.bizExtra || []));
    let title = titles.ftInfo ?? '사업자 정보';
    const row = (a, i, ph, del) => `<div class="ed-mrow"><input data-b="${a}" data-i="${i}" data-k="label" value="${esc((a === 'f' ? fix : extra)[i].label)}" placeholder="${esc(a === 'f' ? fix[i].d : '항목 (예: 이메일)')}">
      <input data-b="${a}" data-i="${i}" data-k="value" class="wide" value="${esc((a === 'f' ? fix : extra)[i].value)}" placeholder="${esc(ph)}">${del ? `<button type="button" data-bdel="${i}" title="삭제">🗑</button>` : ''}</div>`;
    const draw = () => `<h3>🏢 사업자 정보 수정</h3><p class="ed-sub">왼쪽은 항목 이름, 오른쪽은 내용이에요. 내용을 비우면 그 줄은 안 보여요.</p>
      <div class="ed-fld"><label>제목</label><input data-title value="${esc(title)}" placeholder="사업자 정보"></div>
      <div class="ed-fld"><label>항목</label><div class="ed-menu">${fix.map((f, i) => row('f', i, f.ph)).join('')}${extra.map((x, i) => row('x', i, '내용', true)).join('')}</div></div>
      <button type="button" class="ed-add" data-badd>＋ 줄 추가</button>`;
    const f = modal(draw(), '적용', () => {
      sync();
      S.titles = titles;
      const t = (k, v, d) => { v = v.trim(); if (v && v !== d) titles[k] = v; else delete titles[k]; };
      t('ftInfo', title, '사업자 정보');
      fix.forEach(x => { t('biz_' + x.k, x.label, x.d); S[x.k] = x.value.trim(); });
      if (!S.name) S.name = 'FINAL JUDO';
      S.bizExtra = extra.map(x => ({ label: x.label.trim(), value: x.value.trim() })).filter(x => x.label || x.value);
      change();
    });
    const sync = () => { title = f.querySelector('[data-title]').value; $$('input[data-b]', f).forEach(inp => { (inp.dataset.b === 'f' ? fix : extra)[+inp.dataset.i][inp.dataset.k] = inp.value; }); };
    const redraw = () => { const act = f.querySelector('.ed-actions').outerHTML; f.innerHTML = draw() + act; };
    f.addEventListener('click', e => {
      if (e.target.closest('[data-badd]')) { sync(); extra.push({ label: '', value: '' }); redraw(); }
      const d = e.target.closest('[data-bdel]'); if (d) { sync(); extra.splice(+d.dataset.bdel, 1); redraw(); }
    });
  }

  // ---------- 메뉴 (이름 · 영문 · 순서 · 숨김) ----------
  function editMenu() {
    const work = FJ.menu().map(m => ({ id: m.id, label: m.label, en: m.en, hide: m.hide, d: m.def,
      sub: m.sub.map(s => ({ id: s[0], label: s[1], hide: s[2], d: s[4] })) }));
    const at = k => { const [i, j] = String(k).split('.'); return j == null ? [work, +i] : [work[+i].sub, +j]; };
    const item = k => { const [a, i] = at(k); return a[i]; };
    const mv = (k, n) => `<button type="button" data-mv="${k}:-1" ${n[0] ? '' : 'disabled'} title="위로">↑</button><button type="button" data-mv="${k}:1" ${n[1] ? '' : 'disabled'} title="아래로">↓</button>`;
    const draw = () => `<h3>🧭 메뉴 수정</h3><p class="ed-sub">이름을 바꾸고 ↑↓로 순서를 바꿀 수 있어요. ☑ 체크를 풀면 방문자 메뉴에서 숨겨져요. (빈 칸 = 기본 이름)</p>
      <div class="ed-menu">${work.map((m, i) => `<div class="ed-mi">
        <div class="ed-mrow"><input type="checkbox" data-show="${i}" ${m.hide ? '' : 'checked'} title="메뉴에 보이기">
          <input data-mk="${i}" data-k="label" value="${esc(m.label)}" placeholder="${esc(m.d.label)}" aria-label="메뉴 이름">
          <input data-mk="${i}" data-k="en" class="en" value="${esc(m.en)}" placeholder="${esc(m.d.en)}" title="영문 (페이지 배너에 크게 표시)" aria-label="영문">
          ${mv(i, [i > 0, i < work.length - 1])}</div>
        ${m.sub.map((s, j) => `<div class="ed-mrow sub"><span>↳</span><input type="checkbox" data-show="${i}.${j}" ${s.hide ? '' : 'checked'} title="메뉴에 보이기">
          <input data-mk="${i}.${j}" data-k="label" value="${esc(s.label)}" placeholder="${esc(s.d)}" aria-label="하위 메뉴 이름">
          ${mv(i + '.' + j, [j > 0, j < m.sub.length - 1])}</div>`).join('')}</div>`).join('')}</div>`;
    const f = modal(draw(), '적용', () => {
      sync();
      C.site.menu = work.map(m => ({ id: m.id, label: m.label.trim(), en: m.en.trim(), hide: m.hide,
        sub: m.sub.map(s => ({ id: s.id, label: s.label.trim(), hide: s.hide })) }));
      change();
    }, '<button type="button" data-menureset class="ghost">기본 메뉴로</button>');
    const sync = () => {
      $$('input[data-mk]', f).forEach(inp => { item(inp.dataset.mk)[inp.dataset.k] = inp.value; });
      $$('input[data-show]', f).forEach(inp => { item(inp.dataset.show).hide = !inp.checked; });
    };
    const redraw = () => { const act = f.querySelector('.ed-actions').outerHTML; f.innerHTML = draw() + act; };
    f.addEventListener('click', e => {
      const b = e.target.closest('[data-mv]');
      if (b) { sync(); const [k, d] = b.dataset.mv.split(':'); const [a, i] = at(k), j = i + +d; [a[i], a[j]] = [a[j], a[i]]; redraw(); }
      if (e.target.closest('[data-menureset]') && confirm('메뉴 이름·순서·숨김을 처음 상태로 되돌릴까요?')) { delete C.site.menu; closeModal(); change(); }
    });
  }

  // ---------- 네이버 블로그 글 가져오기 (주소 붙여넣기 → 공지 + 갤러리) ----------
  function naverImport() {
    let data = null;
    const inner = `<h3>📝 네이버 블로그 글 가져오기</h3>
      <p class="ed-sub">네이버 블로그 <b>전체공개</b> 글 주소를 붙여넣으면, 글을 <b>사진까지 그대로</b> 공지에 올려요. 아래에서 고른 사진은 <b>갤러리에도</b> 담겨요. (네이버 아이디·비밀번호 필요 없음 · 해시태그·지도는 안 가져와요)</p>
      <div class="ed-fld"><label for="nvUrl">블로그 글 주소</label>
        <input id="nvUrl" type="url" placeholder="https://blog.naver.com/아이디/글번호" autocomplete="off"></div>
      <div id="nvResult"></div>`;
    const f = modal(inner, '불러오기', form => { data ? commit(form) : fetchPost(form); return false; });
    const thumb = u => '/api/admin/naver/thumb?u=' + encodeURIComponent(u);
    const pText = b => (!b.html && !(b.text || '').trim())
      ? '<p><br></p>'
      : `<p${b.align && b.align !== 'left' ? ` style="text-align:${b.align}"` : ''}>${b.html || esc(b.text || '')}</p>`;

    async function fetchPost(form) {
      const url = form.elements.nvUrl.value.trim();
      if (!url) return toast('블로그 글 주소를 넣어주세요', true);
      const res = $('#nvResult'), btn = f.querySelector('.ed-actions .primary');
      res.innerHTML = '<p class="ed-sub">불러오는 중…</p>'; btn.disabled = true;
      try {
        const r = await fetch('/api/admin/naver/import', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || '불러오지 못했어요');
        data = j; renderPreview(res, j); btn.textContent = '공지에 올리기';
      } catch (e) { res.innerHTML = ''; toast(e.message, true); }
      btn.disabled = false;
    }
    function renderPreview(res, j) {
      const raw = (j.blocks || []).map(b => b.type === 'text'
        ? pText(b)
        : `<p style="text-align:center"><img src="${thumb(b.src)}" alt="" loading="lazy"></p>`).join('');
      const bodyPrev = (FJ.cleanHtml ? FJ.cleanHtml(raw) : raw) || '<p class="ed-sub">내용이 없어요.</p>';
      res.innerHTML = `<div class="ed-fld"><label>제목</label><input id="nvTitle" value="${esc(j.title)}"></div>
        <div class="ed-fld"><label>날짜</label><input id="nvDate" type="date" value="${esc(j.date)}"></div>
        <label class="ed-chk"><input type="checkbox" id="nvPin"> 공지 맨 위에 고정</label>
        <div class="ed-fld"><label>공지 미리보기 <small>(블로그 글 그대로 · 사진 포함해서 올라가요)</small></label>
          <div class="nv-preview body html">${bodyPrev}</div></div>
        ${j.images.length ? `<div class="ed-fld"><label>갤러리에도 담을 사진 <small>(체크한 사진만 갤러리에 · ${j.images.length}장)</small> <button type="button" class="ed-add" id="nvAll" style="width:auto;margin:0 0 0 6px;padding:3px 10px">전체 선택/해제</button></label>
          <div class="nv-imgs">${j.images.map(u => `<label class="nv-img"><input type="checkbox" class="nv-pick" value="${esc(u)}" checked>
            <img src="${thumb(u)}" alt="" loading="lazy"><span class="nv-chk">✓</span></label>`).join('')}</div></div>`
          : ''}`;
      const all = $('#nvAll');
      if (all) all.onclick = () => { const ps = $$('.nv-pick', res); const on = ps.some(p => !p.checked); ps.forEach(p => p.checked = on); };
    }
    async function commit(form) {
      const title = ($('#nvTitle').value || data.title || '').trim() || '새 공지';
      const date = $('#nvDate').value || today();
      const pinned = $('#nvPin').checked;
      const picks = new Set($$('.nv-pick', form).filter(p => p.checked).map(p => p.value));
      const btn = f.querySelector('.ed-actions .primary'); btn.disabled = true; btn.textContent = '올리는 중…';
      // 글 안 사진 전부 내려받기 (공지 본문에 넣을 용도)
      const allSrcs = (data.blocks || []).filter(b => b.type === 'image').map(b => b.src);
      const map = {};
      if (allSrcs.length) {
        try {
          const r = await fetch('/api/admin/naver/grab', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ srcs: allSrcs }) });
          const jr = await r.json().catch(() => ({}));
          if (r.ok && jr.images) jr.images.forEach(im => { map[im.src] = im.url; });
        } catch (_) {}
      }
      // 공지 본문 = 블로그 순서대로 (텍스트 + 사진)
      const bodyHtml = (data.blocks || []).map(b =>
        b.type === 'text' ? pText(b) : (map[b.src] ? `<p style="text-align:center"><img src="${map[b.src]}"></p>` : '')
      ).filter(Boolean).join('\n');
      C.notices = C.notices || [];
      C.notices.unshift({ id: uid(), title, date, pinned, popup: false, format: 'html', body: bodyHtml });
      // 갤러리 = 체크한 사진만
      let got = 0; C.gallery = C.gallery || [];
      (data.blocks || []).forEach(b => {
        if (b.type === 'image' && picks.has(b.src) && map[b.src]) { C.gallery.unshift({ id: uid(), src: map[b.src], caption: '' }); got++; }
      });
      const inNotice = Object.keys(map).length;
      closeModal(); change();
      toast(`✅ 공지에 올렸어요 (사진 ${inNotice}장 포함)${got ? ` · 그중 ${got}장 갤러리에도 담음` : ''} — 💾 전체 저장을 눌러주세요`);
    }
  }

  // ---------- 사진 업로드 (브라우저에서 줄인 뒤 업로드) ----------
  async function shrink(file, max) {
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (_) { src = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('이미지를 읽을 수 없어요 (아이폰 HEIC는 JPG로 바꿔서 올려주세요)')); im.src = URL.createObjectURL(file); }); }
    const s = Math.min(1, max / Math.max(src.width, src.height));
    const c = document.createElement('canvas'); c.width = Math.round(src.width * s); c.height = Math.round(src.height * s);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    let d = c.toDataURL('image/webp', 0.82);
    if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', 0.85);
    return d;
  }
  async function upload(file, max) {
    if (!file.type.startsWith('image/')) throw new Error('사진 파일만 올릴 수 있어요');
    const data = await shrink(file, max || 1600);
    const r = await fetch('/api/admin/upload', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || '업로드 실패');
    return j.url;
  }
  async function putImage(path, file, max) {
    try { toast('📷 사진 올리는 중…'); setP(path, await upload(file, max)); change(); toast('사진을 넣었어요 — 다 하면 💾 저장을 눌러주세요'); }
    catch (e) { toast(e.message, true); }
  }
  async function addGallery(files) {
    files = [...files].filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    C.gallery = C.gallery || [];
    let ok = 0;
    for (const f of files) {
      toast(`📷 사진 올리는 중… (${ok + 1}/${files.length})`);
      try { C.gallery.unshift({ id: uid(), src: await upload(f, 1600), caption: '' }); ok++; } catch (e) { toast(e.message, true); }
    }
    change(); toast(`사진 ${ok}장을 갤러리 맨 앞에 넣었어요`);
  }
  function pick(multiple, cb) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = multiple;
    inp.onchange = () => cb(inp.files); inp.click();
  }

  // ---------- 이벤트 ----------
  document.addEventListener('click', async e => {
    // 관리자 바
    const tb = e.target.closest('[data-tb]');
    if (tb) {
      const a = tb.dataset.tb;
      if (a === 'save') return save();
      if (a === 'naver') return naverImport();
      if (a === 'preview') { preview = !preview; try { sessionStorage.setItem(PREVIEW, preview ? '1' : ''); } catch (_) {} FJ.setEdit(!preview); document.body.classList.toggle('ed-preview', preview); FJ.render(); return bar(); }
      if (a === 'info') return editForm('info');
      if (a === 'menu') return editMenu();
      if (a === 'help') return help();
      if (a === 'discard') { if (confirm('저장하지 않은 변경사항을 모두 버릴까요?')) { dirty = false; try { sessionStorage.removeItem(DRAFT); } catch (_) {} location.reload(); } return; }
      if (a === 'logout') {
        if (dirty && !confirm('저장하지 않은 변경사항이 있어요. 그래도 로그아웃할까요?')) return;
        await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        try { localStorage.removeItem('fj_admin'); sessionStorage.removeItem(DRAFT); } catch (_) {}
        dirty = false; location.reload(); return;
      }
    }
    if (preview || !FJ.edit || e.target.closest('#edModal, #edBar')) return;
    if (e.target.closest('[data-menu-edit]')) { e.preventDefault(); return editMenu(); }
    const inEditable = e.target.closest('[data-e],[data-li],[data-form],[data-img],[data-drop],.ed-add');
    if (inEditable) e.preventDefault();   // 관리자 모드에선 링크 이동·사진 확대 대신 수정

    const add = e.target.closest('[data-add]');
    if (add) { const l = add.dataset.add; const arr = getP(l) || (setP(l, []), getP(l)); arr.push(LISTS[l].new()); FJ.render(); return editItem(l, arr.length - 1, true); }
    const imgBtn = e.target.closest('[data-img-act]');
    if (imgBtn) {
      const slot = imgBtn.closest('[data-img]');
      if (imgBtn.dataset.imgAct === 'del') { if (confirm('이 사진을 뺄까요?')) { setP(slot.dataset.img, ''); change(); } return; }
      return pick(false, fs => fs[0] && putImage(slot.dataset.img, fs[0], +slot.dataset.max));
    }
    const act = e.target.closest('.ed-bar [data-act]');
    if (act) {
      const item = act.closest('[data-li]'), l = item.dataset.li, i = +item.dataset.i, arr = getP(l);
      if (act.dataset.act === 'edit') return editItem(l, i);
      if (act.dataset.act === 'del') { if (confirm(`이 ${LISTS[l].name}을(를) 삭제할까요?`)) { arr.splice(i, 1); change(); } return; }
      const j = act.dataset.act === 'up' ? i - 1 : i + 1;
      if (j >= 0 && j < arr.length) { [arr[i], arr[j]] = [arr[j], arr[i]]; change(); }
      return;
    }
    const pen = e.target.closest('.ed-pen');
    if (pen) {
      const f = pen.parentElement.closest('[data-form]');
      if (f && pen.parentElement === f) return editForm(f.dataset.form);
      const t = pen.closest('[data-e]'); if (t) return editText(t.dataset.e, t.dataset.et, t.dataset.def);
    }
    const drop = e.target.closest('[data-drop]'); if (drop) return pick(true, addGallery);
    const slot = e.target.closest('[data-img]');
    if (slot && !slot.dataset.noclick && !e.target.closest('.ed-bar')) return pick(false, fs => fs[0] && putImage(slot.dataset.img, fs[0], +slot.dataset.max));
    const txt = e.target.closest('[data-e]'); if (txt && !e.target.closest('.ed-bar')) return editText(txt.dataset.e, txt.dataset.et, txt.dataset.def);
    const li = e.target.closest('[data-li]'); if (li && LISTS[li.dataset.li].fields.length) return editItem(li.dataset.li, +li.dataset.i);
    const fm = e.target.closest('[data-form]'); if (fm) return editForm(fm.dataset.form);
  }, true);

  // 끌어다 놓기
  let overEl = null;
  const target = e => e.target.closest && e.target.closest('[data-img],[data-drop],#edModal [data-icofld]');
  document.addEventListener('dragover', e => {
    if (!FJ.edit || preview || ![...(e.dataTransfer.types || [])].includes('Files')) return;
    e.preventDefault();
    const t = target(e);
    if (t !== overEl) { overEl && overEl.classList.remove('ed-over'); overEl = t; t && t.classList.add('ed-over'); }
    e.dataTransfer.dropEffect = t ? 'copy' : 'none';
  });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget && overEl) { overEl.classList.remove('ed-over'); overEl = null; } });
  document.addEventListener('drop', e => {
    if (!FJ.edit || preview) return;
    e.preventDefault();
    overEl && overEl.classList.remove('ed-over'); overEl = null;
    const t = target(e), files = e.dataTransfer.files;
    if (!t || !files.length) return toast('사진은 📷 표시가 있는 칸에 놓아주세요', true);
    if (t.hasAttribute('data-icofld')) return icoUpload(t, files[0]);
    if (t.dataset.drop) return addGallery(files);
    putImage(t.dataset.img, files[0], +t.dataset.max);
  });

  addEventListener('beforeunload', e => { /* 다른 페이지로 가도 수정 내용은 임시 저장돼 유지됨 */ });
  addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (dirty) save(); } });

  let tt;
  function toast(m, err) {
    let t = $('#edToast'); if (!t) { t = document.createElement('div'); t.id = 'edToast'; document.body.appendChild(t); }
    t.textContent = m; t.className = 'show' + (err ? ' err' : ''); clearTimeout(tt); tt = setTimeout(() => t.className = '', 3200);
  }

  // ---------- 시작 ----------
  window.FJ_EDIT = {
    decorate,
    async start(fresh) {
      let draft = null; try { draft = JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); } catch (_) {}
      C = draft || fresh; dirty = !!draft;
      ['values', 'programs', 'notices', 'gallery', 'reviews', 'flow', 'steps', 'faqs'].forEach(k => { if (!Array.isArray(C[k])) C[k] = []; });
      C.site = C.site || {}; C.coach = C.coach || {};
      try { preview = sessionStorage.getItem(PREVIEW) === '1'; } catch (_) {}
      FJ.setData(C); FJ.setEdit(!preview); document.body.classList.toggle('ed-preview', preview);
      try { status = await (await fetch('/api/admin/status', { credentials: 'same-origin' })).json(); } catch (_) {}
      bar(); FJ.render();
      let seen = null; try { seen = localStorage.getItem('fj_help'); localStorage.setItem('fj_help', '1'); } catch (_) {}
      if (!seen) help(true);
      else if (dirty) toast('저장 안 된 변경사항을 불러왔어요 — 다 하면 💾 저장을 눌러주세요');
    }
  };
})();
