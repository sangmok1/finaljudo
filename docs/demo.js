// GitHub Pages 테스트용 데모: 서버 대신 이 브라우저(localStorage) 안에서 /api/* 를 흉내 낸다.
// 수정·사진·상담 신청은 테스트하는 사람의 브라우저에만 저장되고 다른 사람에겐 보이지 않는다.
(() => {
  'use strict';
  const BASE = String(window.__BASE__ || '').replace(/\/$/, '');
  const PW = window.__DEMO_PW__ || 'test1234';
  const K = { content: 'fjdemo_content', inq: 'fjdemo_inq', auth: 'fjdemo_auth' };
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } };
  const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const authed = () => get(K.auth, false) === true;

  // 상담 번호: 접수 7일 지나면 뒤 4자리만 남기고 마스킹 (서버와 동일)
  const MASK_DAYS = 7;
  const maskPhone = p => {
    const d = String(p || '').replace(/\D/g, '');
    if (d.length <= 4) return p;
    let hide = d.length - 4, i = 0;
    return String(p).replace(/\d/g, c => i++ < hide ? '*' : c);
  };
  const maskOldInq = list => {
    const cut = Date.now() - MASK_DAYS * 86400000; let ch = false;
    list.forEach(x => { if (!x.masked && x.createdAt < cut && x.phone) { x.phone = maskPhone(x.phone); x.masked = true; ch = true; } });
    if (ch) put(K.inq, list);
    return list;
  };

  // 저장해 둔 내용이 있으면 방문자 화면에도 그 내용으로 보여줌
  const saved = get(K.content, null);
  if (saved && window.__C__) window.__C__ = saved;

  let initial = null;
  async function baseContent() {
    if (saved || get(K.content, null)) return get(K.content, null);
    if (window.__C__) return JSON.parse(JSON.stringify(window.__C__));
    if (!initial) initial = await (await realFetch(BASE + '/content.json')).json();
    return JSON.parse(JSON.stringify(initial));
  }

  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const realFetch = window.fetch.bind(window);

  async function handle(path, method, body) {
    const b = body ? JSON.parse(body) : {};
    if (path === '/api/inquiry' && method === 'POST') {
      if (!String(b.name || '').trim() || !String(b.phone || '').trim()) return json(400, { error: '이름과 연락처를 입력해 주세요.' });
      const list = get(K.inq, []);
      list.unshift({ id: Math.random().toString(16).slice(2, 18), createdAt: Date.now(), status: 'new',
        name: b.name, phone: b.phone, program: b.program || '', time: b.time || '', message: b.message || '' });
      put(K.inq, list);
      return json(200, { ok: true });
    }
    if (!path.startsWith('/api/admin/')) return json(404, { error: '없는 주소' });
    const r = path.slice('/api/admin/'.length);
    if (r === 'login' && method === 'POST') {
      if (b.password !== PW) return json(401, { error: `비밀번호가 틀렸어요 (테스트용: ${PW})` });
      put(K.auth, true); return json(200, { ok: true });
    }
    if (!authed()) return json(401, { error: '로그인이 필요합니다' });
    if (r === 'logout') { localStorage.removeItem(K.auth); return json(200, { ok: true }); }
    if (r === 'status') return json(200, { live: false, demo: true, newInquiries: get(K.inq, []).filter(x => x.status === 'new').length });
    if (r === 'content' && method === 'GET') return json(200, await baseContent());
    if (r === 'content' && method === 'PUT') {
      try { put(K.content, b); } catch (_) { return json(413, { error: '테스트 사이트 저장 공간(브라우저)이 꽉 찼어요. 사진을 몇 장 지워주세요.' }); }
      return json(200, { ok: true });
    }
    if (r === 'upload') {
      if (!/^data:image\/(webp|jpeg|png);base64,/.test(String(b.data || ''))) return json(400, { error: 'jpg/png/webp 이미지만 올릴 수 있습니다' });
      return json(200, { url: b.data });   // 데모에선 사진을 주소 대신 그대로 저장
    }
    if (r === 'inquiries') return json(200, maskOldInq(get(K.inq, [])));
    const m = r.match(/^inquiries\/([\w-]+)$/);
    if (m) {
      let list = get(K.inq, []);
      if (method === 'PATCH') list.forEach(x => { if (x.id === m[1] && b.status) x.status = b.status; });
      if (method === 'DELETE') list = list.filter(x => x.id !== m[1]);
      put(K.inq, list); return json(200, { ok: true });
    }
    if (r === 'cleanup') return json(200, { removed: 0 });
    if (r.startsWith('naver/')) return json(400, { error: '블로그 글 가져오기는 실제 서버(관리자 PC)에서만 돼요. 테스트 사이트에서는 쓸 수 없어요.' });
    return json(404, { error: '없는 주소' });
  }

  window.fetch = async (input, opt = {}) => {
    const u = new URL(typeof input === 'string' ? input : input.url, location.href);
    let p = u.pathname;
    if (BASE && p.startsWith(BASE + '/api/')) p = p.slice(BASE.length);
    if (u.origin === location.origin && p.startsWith('/api/')) return handle(p, (opt.method || 'GET').toUpperCase(), opt.body);
    return realFetch(input, opt);
  };

  // 백업 받기 (링크 이동 대신 파일로)
  document.addEventListener('click', async e => {
    const a = e.target.closest && e.target.closest('a[href$="/api/admin/backup"]'); if (!a) return;
    e.preventDefault();
    const blob = new Blob([JSON.stringify({ content: await baseContent(), inquiries: get(K.inq, []) }, null, 1)], { type: 'application/json' });
    const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = 'finaljudo-backup.json'; l.click();
  });

  // 테스트 사이트 표시 + 초기화
  addEventListener('DOMContentLoaded', () => {
    const el = document.createElement('div');
    el.id = 'demoTag';
    el.innerHTML = '🧪 테스트 사이트 <small>수정·상담 신청은 이 브라우저에만 저장돼요</small> <button type="button">초기화</button>';
    el.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:500;background:rgba(21,24,31,.88);color:#fff;font:600 12.5px/1.3 Pretendard Variable,system-ui,sans-serif;padding:8px 10px 8px 12px;border-radius:10px;display:flex;gap:8px;align-items:center;box-shadow:0 6px 20px rgba(0,0,0,.25)';
    el.querySelector('small').style.cssText = 'opacity:.7;font-weight:500';
    const btn = el.querySelector('button');
    btn.style.cssText = 'border:0;border-radius:7px;background:#e8590c;color:#fff;font:700 12px inherit;padding:5px 9px;cursor:pointer';
    btn.onclick = () => {
      if (!confirm('이 브라우저에 저장된 테스트 수정·상담 신청·로그인을 모두 지우고 처음 상태로 돌릴까요?')) return;
      Object.values(K).forEach(k => localStorage.removeItem(k));
      ['fj_admin', 'fj_help'].forEach(k => localStorage.removeItem(k));
      try { sessionStorage.removeItem('fj_draft'); } catch (_) {}
      location.href = BASE + '/';
    };
    const st = document.createElement('style');
    st.textContent = '@media(max-width:720px){#demoTag{bottom:calc(76px + env(safe-area-inset-bottom))!important;left:8px!important;padding:6px 8px!important}#demoTag small{display:none}}';
    document.head.appendChild(st);
    document.body.appendChild(el);
  });
})();
