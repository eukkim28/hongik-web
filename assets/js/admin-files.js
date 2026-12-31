// 홍익관광복지재단 관리자 — 받은 서류 (사업자등록증·고유번호증, 명함)
// client_docs 표 + 비공개 저장소 client-docs. 견적 문의 · 거래처 · 견적서·청구서 화면이 같이 씀
(function () {
  const A = window.HADMIN; if (!A) return;
  const { sb, DEMO, esc, toast } = A, NAME = { biz: '사업자등록증(고유번호증)', card: '명함', etc: '기타 서류' }, B = 'client-docs';
  const day = s => { const d = new Date(s); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; }, size = n => n > 1e6 ? `${(n / 1e6).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1000))}KB`;
  let demo = [{ id: 'f1', client_id: 'c1', quote_id: '1', kind: 'biz', path: '', name: '사업자등록증.jpg', mime: 'image/jpeg', size: 412000, source: 'quote', created_at: new Date().toISOString() }];
  const DEMO_IMG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="700" height="960"><rect width="700" height="960" fill="#fff" stroke="#999"/><text x="350" y="150" font-size="44" text-anchor="middle">사업자등록증 (예시)</text><text x="70" y="280" font-size="28">등록번호: 000-00-00000</text><text x="70" y="340" font-size="28">대표자: 홍길동</text><text x="70" y="400" font-size="28">소재지: 서울시 ○○구</text></svg>');
  // 이 문의에 붙은 것과 이 거래처가 전에 보낸 것을 함께 봄
  async function list({ clientId, quoteId }) {
    if (!clientId && !quoteId) return [];
    if (DEMO) return demo.filter(x => (clientId && x.client_id === clientId) || (quoteId && x.quote_id === quoteId));
    let q = sb.from('client_docs').select('*').eq('ready', true);
    q = clientId && quoteId ? q.or(`client_id.eq.${clientId},quote_id.eq.${quoteId}`) : clientId ? q.eq('client_id', clientId) : q.eq('quote_id', quoteId);
    const { data, error } = await q.order('created_at', { ascending: false }); if (error) throw error; return data || [];
  }
  const views = new Map();   // 화면에 그려진 칸 → 어느 거래처·문의인지
  async function section(el, o) {
    if (!el) return [];
    if (!o.clientId && !o.quoteId) { views.delete(el); el.innerHTML = ''; return []; }
    const key = `${o.clientId || ''}|${o.quoteId || ''}`; views.set(el, { ...o, key }); el.classList.add('cf');
    let xs; try { xs = await list(o); } catch (e) { if ((views.get(el) || {}).key === key) el.innerHTML = '<p class="muted">서류를 불러오지 못했습니다.</p>'; return []; }
    if ((views.get(el) || {}).key !== key) return xs;
    views.get(el).xs = xs;
    el.innerHTML = (xs.length ? `<ul class="cf-list">${xs.map(x => `<li><button type="button" class="cf-open" data-cf="${x.id}"><b>📎 ${NAME[x.kind]}</b><small>${esc(x.name || '')} · ${day(x.created_at)}</small></button></li>`).join('')}</ul>` : '<p class="cf-none">서류 아직 없음</p>')
      + (o.compact ? '' : `<div class="cf-add">${['biz', 'card', 'etc'].map(k => `<label class="a-btn">＋ ${k === 'biz' ? '사업자등록증' : NAME[k]}<input type="file" accept="image/*,application/pdf" data-cfadd="${k}" aria-label="${NAME[k]} 올리기" /></label>`).join('')}</div>`);
    return xs;
  }
  const refresh = () => [...views].forEach(([el, o]) => { if (el.isConnected) section(el, o); else views.delete(el); });

  // 메일이나 카톡으로 받은 서류를 직원이 올리기
  document.addEventListener('change', async e => {
    const i = e.target.closest && e.target.closest('[data-cfadd]'); if (!i || !i.files[0]) return;
    const o = views.get(i.closest('.cf')), kind = i.dataset.cfadd, file = i.files[0]; i.value = ''; if (!o) return;
    toast('올리는 중입니다…');
    try {
      const p = await window.HDOCS.prepare(file), mime = p.pdf ? 'application/pdf' : 'image/jpeg', path = `admin/${o.clientId || o.quoteId}/${kind}-${crypto.randomUUID()}.${p.pdf ? 'pdf' : 'jpg'}`;
      const rec = { client_id: o.clientId || null, quote_id: o.quoteId || null, kind, path, name: p.name.slice(0, 120), mime, size: p.blob.size, source: 'admin', ready: true };
      if (DEMO) demo.unshift({ ...rec, id: 'f' + Date.now(), created_at: new Date().toISOString() });
      else {
        const up = await sb.storage.from(B).upload(path, p.blob, { contentType: mime }); if (up.error) throw up.error;
        const r = await sb.from('client_docs').insert(rec); if (r.error) { await sb.storage.from(B).remove([path]); throw r.error; }
      }
      refresh(); document.dispatchEvent(new CustomEvent('admin:files-changed')); toast('서류를 올렸습니다.');
    } catch (x) { toast({ TOO_BIG: '파일이 너무 큽니다. 8MB 이하로 올려 주세요.', BAD_FILE: '사진(JPG, PNG)이나 PDF 파일만 올릴 수 있습니다.' }[x.message] || '올리지 못했습니다: ' + x.message); }
  });
  document.addEventListener('click', e => { const b = e.target.closest('[data-cf]'); if (!b) return; const o = views.get(b.closest('.cf')), x = o && (o.xs || []).find(y => y.id === b.dataset.cf); if (x) open(x, o.clientId || x.client_id); });

  // 크게 보기: 왼쪽 서류, 오른쪽에 거래처 정보를 보면서 적는 칸
  const v = document.createElement('div'); v.className = 'cf-view'; v.hidden = true; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', '받은 서류 보기'); document.body.append(v);
  let cur = null, url = '', back = null;
  const close = () => { v.hidden = true; v.innerHTML = ''; if (url) URL.revokeObjectURL(url); url = ''; cur = null; if (back && back.isConnected) back.focus(); };
  async function open(x, clientId) {
    back = document.activeElement; cur = { x, blob: null, clientId };
    v.innerHTML = `<div class="cf-box"><header><div><h2>${NAME[x.kind]}</h2><small>${esc(x.name || '')} · ${size(x.size)} · ${day(x.created_at)} ${x.source === 'admin' ? '직원이 올림' : '손님이 보냄'}</small></div>
      <div class="cf-btns"><button type="button" class="a-btn" data-v="down">내려받기</button><button type="button" class="a-btn cf-del" data-v="del">지우기</button><button type="button" class="d-close" data-v="close" aria-label="닫기">✕</button></div></header>
      <div class="cf-body"><div class="cf-doc"><p class="muted">불러오는 중입니다…</p></div><form class="cf-form" hidden></form></div></div>`;
    v.hidden = false; v.querySelector('[data-v="close"]').focus(); const me = cur;
    if (clientId && x.kind === 'biz') {
      const c = DEMO ? (A.clientById && A.clientById(clientId)) || { name: '예시 업체' } : (await sb.from('company_clients').select('id,name,biz_no,ceo,address').eq('id', clientId).maybeSingle()).data;
      if (cur !== me) return;
      if (c) { const f = v.querySelector('.cf-form'); f.hidden = false;
        f.innerHTML = `<h3>${esc(c.name)}</h3><div class="cf-read" role="status"><p>서류를 보면서 한 번만 적어 두세요. 거래처 정보에 저장됩니다.</p></div>
          <label>사업자번호(고유번호)<input name="biz_no" value="${esc(c.biz_no || '')}" placeholder="000-00-00000" inputmode="numeric" autocomplete="off" /></label>
          <label>대표자<input name="ceo" value="${esc(c.ceo || '')}" autocomplete="off" /></label>
          <label>주소<textarea name="address" rows="3">${esc(c.address || '')}</textarea></label><button type="submit" class="btn btn-primary">저장</button><button type="button" class="a-btn" data-v="read">서류에서 다시 읽어 채우기</button>`; }
    }
    try {
      if (DEMO) { v.querySelector('.cf-doc').innerHTML = `<img src="${DEMO_IMG}" alt="${NAME[x.kind]}" />`; fill(me); return; }
      const { data, error } = await sb.storage.from(B).download(x.path); if (error) throw error; if (cur !== me) return;
      me.blob = new Blob([data], { type: x.mime }); url = URL.createObjectURL(me.blob);
      v.querySelector('.cf-doc').innerHTML = x.mime === 'application/pdf' ? `<iframe src="${url}" title="${NAME[x.kind]}"></iframe>` : `<img src="${url}" alt="${NAME[x.kind]}" />`;
      fill(me);
    } catch (e) { if (cur === me) v.querySelector('.cf-doc').innerHTML = '<p class="muted">파일을 불러오지 못했습니다.</p>'; }
  }
  // 서류에서 사업자번호·대표자·주소를 읽어 빈 칸에 채움 (admin-read.js). 저장은 사람이 확인하고 누름
  const same = (a, b) => { const n = s => String(s || '').replace(/주식회사|\(주\)|㈜|\(연습\)|[^가-힣A-Za-z0-9]/g, ''); a = n(a); b = n(b); return a.includes(b) || b.includes(a); };
  async function fill(me, force) {
    const f = v.querySelector('.cf-form'), keys = ['biz_no', 'ceo', 'address']; if (!f || f.hidden || !A.readBiz) return;
    const box = f.querySelector('.cf-read'), btn = f.querySelector('[data-v="read"]'), empty = keys.filter(k => !f[k].value.trim()), say = (cls, ...t) => { box.className = 'cf-read ' + cls; box.innerHTML = t.filter(Boolean).map(x => `<p>${x}</p>`).join(''); };
    if (!force && !empty.length && me.x.mime !== 'application/pdf') return;   // 이미 다 적힌 거래처의 사진은 다시 읽지 않음
    btn.disabled = true; say('busy', me.x.mime === 'application/pdf' ? '서류를 읽는 중입니다…' : '사진의 글자를 읽는 중입니다. 10초쯤 걸립니다…');
    let r = null; try { r = DEMO ? { biz_no: '123-45-67891', ok: true, name: f.querySelector('h3').textContent, ceo: '홍길동', address: '서울특별시 마포구 예시로 10' } : await A.readBiz(me.blob); } catch (e) { console.warn('서류 읽기', e); }
    if (cur !== me) return; btn.disabled = false;
    if (!r || !keys.some(k => r[k])) { say('warn', '서류의 글자를 읽지 못했습니다. 서류를 보면서 직접 적어 주세요.'); return; }
    const done = keys.filter(k => r[k] && (force || !f[k].value.trim())), miss = keys.filter(k => !f[k].value.trim() && !r[k]);
    done.forEach(k => { f[k].value = r[k]; f[k].classList.add('auto'); });
    const L = { biz_no: '사업자번호', ceo: '대표자', address: '주소' }, num = s => s.replace(/\D/g, '');
    const w = [
      r.biz_no && !r.ok && done.includes('biz_no') ? '사업자번호가 정확하지 않을 수 있습니다. 숫자를 꼭 확인하세요.' : '',
      r.biz_no && !done.includes('biz_no') && num(r.biz_no) !== num(f.biz_no.value) ? `저장된 사업자번호가 서류(${esc(r.biz_no)})와 다릅니다.` : '',
      r.name && !same(r.name, f.querySelector('h3').textContent) ? `서류의 상호는 <b>${esc(r.name)}</b>입니다. 이 거래처의 서류가 맞는지 확인하세요.` : '',
      miss.length ? `${miss.map(k => L[k]).join('·')} 칸은 읽지 못했습니다. 직접 적어 주세요.` : ''];
    say(w.some(Boolean) ? 'warn' : 'ok', done.length ? '서류에서 읽어 채웠습니다. 서류와 맞는지 보고 <b>저장</b>을 누르세요.' : '이미 적혀 있는 거래처입니다.', ...w);
  }
  v.addEventListener('input', e => e.target.classList.remove('auto'));
  v.addEventListener('change', e => { if (e.target.name === 'biz_no') { const d = e.target.value.replace(/\D/g, ''); if (d.length === 10) e.target.value = `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`; } });
  v.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, id = cur.clientId, d = f.biz_no.value.replace(/\D/g, '');
    if (d && d.length !== 10) { toast('사업자번호는 숫자 10자리입니다.'); f.biz_no.focus(); return; }
    const rec = { biz_no: d ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : null, ceo: f.ceo.value.trim() || null, address: f.address.value.trim() || null, updated_at: new Date().toISOString() };
    if (!DEMO) { const { error } = await sb.from('company_clients').update(rec).eq('id', id); if (error) { toast('저장 실패: ' + error.message); return; } }
    if (A.patchClient) A.patchClient(id, rec); f.biz_no.value = rec.biz_no || ''; f.querySelectorAll('.auto').forEach(i => i.classList.remove('auto')); toast('거래처 정보에 저장했습니다.');
  });
  v.addEventListener('click', async e => {
    const b = e.target.closest('[data-v]'); if (e.target === v || (b && b.dataset.v === 'close')) return close();
    if (!b || !cur) return; const { x, blob } = cur;
    if (b.dataset.v === 'read') { if (blob || DEMO) fill(cur, true); return; }
    if (b.dataset.v === 'down') { if (!blob) return; const a = document.createElement('a'); a.href = url; a.download = x.name || NAME[x.kind]; document.body.append(a); a.click(); a.remove(); return; }
    if (!confirm(`${NAME[x.kind]} (${x.name || ''}) 파일을 지울까요?\n지우면 되돌릴 수 없습니다.`)) return;
    try { await drop([x]); close(); refresh(); document.dispatchEvent(new CustomEvent('admin:files-changed')); toast('지웠습니다.'); } catch (er) { toast('지우지 못했습니다: ' + er.message); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !v.hidden) { e.stopImmediatePropagation(); close(); } }, true);
  async function drop(xs) {
    if (!xs.length) return;
    if (DEMO) { demo = demo.filter(y => !xs.some(x => x.id === y.id)); return; }
    const r = await sb.storage.from(B).remove(xs.map(x => x.path)); if (r.error) throw r.error;
    const q = await sb.from('client_docs').delete().in('id', xs.map(x => x.id)); if (q.error) throw q.error;
  }

  // 메일에 넣는 서류 요청: 아직 받지 않았고 요청한 적도 없는 거래처의 첫 메일에만 { on, why, card }
  async function ask(clientId) {
    if (!clientId) return { on: true, why: '아직 서류를 받지 않은 곳입니다.', card: false };
    const xs = await list({ clientId }), c = DEMO ? (A.clientById && A.clientById(clientId)) || {} : (await sb.from('company_clients').select('kind,biz_no,docs_asked_at').eq('id', clientId).maybeSingle()).data || {}, card = xs.some(x => x.kind === 'card');
    if (xs.some(x => x.kind === 'biz')) return { on: false, why: '사업자등록증(고유번호증)을 이미 받았습니다.', card };
    if (c.biz_no) return { on: false, why: '사업자번호가 이미 적혀 있는 거래처입니다.', card };
    if (c.kind === '개인·기타') return { on: false, why: '개인 손님입니다.', card };
    if (c.docs_asked_at) return { on: false, why: `${day(c.docs_asked_at)} 메일에서 이미 요청했습니다.`, card };
    return { on: true, why: '아직 서류를 받지 않은 거래처입니다.', card };
  }
  const askText = card => `처음 거래하시는 경우 사업자등록증(또는 고유번호증)${card ? '을' : '과 담당자님 명함을'} 이 메일에 회신으로 보내 주시기 바랍니다.\n전에 보내 주셨다면 다시 보내지 않으셔도 됩니다.`;
  async function asked(clientId) { const at = new Date().toISOString(); if (!clientId) return; if (!DEMO) await sb.from('company_clients').update({ docs_asked_at: at }).eq('id', clientId); if (A.patchClient) A.patchClient(clientId, { docs_asked_at: at }); }
  A.files = { list, section, drop, ask, askText, asked };
})();
