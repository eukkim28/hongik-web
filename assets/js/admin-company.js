// 홍익관광복지재단 관리자 — 우리 회사 서류 (사업자등록증). 보기·내려받기·바꾸기, 견적서 메일에 첨부
// 목록 = biz_settings.docs(jsonb), 파일 = 비공개 저장소 client-docs/company/ (로그인한 관리자만). 공개 폴더에 두지 않음
(function () {
  const A = window.HADMIN, el = document.getElementById('dcCompany'); if (!A || !el) return;
  const { sb, DEMO, esc, toast } = A, B = 'client-docs', T = '사업자등록증';
  const DEMO_IMG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="700" height="960"><rect width="700" height="960" fill="#fff" stroke="#999"/><text x="350" y="150" font-size="44" text-anchor="middle">사업자등록증 (예시)</text></svg>');
  const dot = s => { const d = new Date(s); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; };
  let docs = null, loading = null;
  function load(force) {
    if (docs && !force) return Promise.resolve(docs); if (loading) return loading;
    loading = (async () => {
      if (DEMO) return docs = docs || [{ kind: 'biz', name: '홍익관광복지재단 사업자등록증.pdf', path: '', mime: 'image/svg+xml', size: 90000, issued_on: '2026-05-12' }];
      const { data, error } = await sb.from('biz_settings').select('docs').eq('id', 1).maybeSingle(); if (error) throw error;
      return docs = (data && data.docs) || [];
    })().finally(() => { loading = null; });
    return loading;
  }
  const biz = () => (docs || []).find(d => d.kind === 'biz');
  const fetchBlob = async d => { if (DEMO) return (await fetch(DEMO_IMG)).blob(); const { data, error } = await sb.storage.from(B).download(d.path); if (error) throw error; return new Blob([data], { type: d.mime }); };
  const pick = t => `<label class="a-btn">${t}<input type="file" accept="image/*,application/pdf" id="dcCoFile" aria-label="우리 ${T} 올리기" /></label>`;
  async function paint(force) {
    try { await load(force); } catch (e) { el.innerHTML = `<p>우리 회사 ${T}을 불러오지 못했습니다. 새로고침해 주세요.</p>`; return; }
    const d = biz();
    el.innerHTML = `<div class="co-t"><b>📄 우리 회사 ${T}</b><small>${d ? esc(d.issued_on ? `${dot(d.issued_on)} 발급` : `${dot(d.at)} 올림`) + ' · 견적서 메일에 같이 첨부됩니다' : '아직 올리지 않았습니다'}</small></div>
      <div class="cf-add">${d ? '<button type="button" class="a-btn" data-co="view">보기</button><button type="button" class="btn btn-primary" data-co="down">내려받기</button>' : ''}${pick(d ? '새 것으로 바꾸기' : '＋ 올리기')}</div>`;
    document.dispatchEvent(new CustomEvent('admin:company-docs'));
  }
  const saveAs = (url, name) => { const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); };

  // 메일에 붙일 파일. 없으면 null, 못 읽으면 오류
  A.companyBiz = async () => { await load(); const d = biz(); return d ? { blob: await fetchBlob(d), filename: d.name } : null; };
  A.companyBizReady = async () => { await load(); return !!biz(); };

  const w = document.createElement('div'); w.className = 'cf-view vd-view'; w.hidden = true; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', `우리 회사 ${T} 보기`); document.body.append(w);
  let back = null, seq = 0; const close = () => { seq++; w.hidden = true; w.innerHTML = ''; if (back && back.isConnected) back.focus(); };
  async function view(d) {
    back = document.activeElement; const me = ++seq;
    w.innerHTML = `<div class="cf-box"><header><div><h2>우리 회사 ${T}</h2><small>${esc(d.name)}</small></div><div class="cf-btns"><button type="button" class="a-btn" data-co="down">내려받기</button><button type="button" class="d-close" data-co="close" aria-label="닫기">✕</button></div></header><div class="cf-body"><div class="cf-doc"><p class="muted">불러오는 중입니다…</p></div></div></div>`;
    w.hidden = false; w.querySelector('[data-co="close"]').focus();
    try {
      const blob = await fetchBlob(d), srcs = d.mime === 'application/pdf' ? await A.pdfImages(blob) : [URL.createObjectURL(blob)]; if (me !== seq) return;
      w.querySelector('.cf-doc').innerHTML = srcs.map((s, i) => `<img src="${s}" alt="우리 회사 ${T} ${i + 1}쪽" />`).join('');
    } catch (e) { if (me === seq) w.querySelector('.cf-doc').innerHTML = '<p class="muted">화면에 그리지 못했습니다. 내려받기를 눌러 여세요.</p>'; }
  }
  async function act(e) {
    if (e.target === w) return close(); const b = e.target.closest('[data-co]'), d = biz(); if (!b) return;
    if (b.dataset.co === 'close') return close(); if (!d) return;
    if (b.dataset.co === 'view') return view(d);
    b.disabled = true;
    try { const u = URL.createObjectURL(await fetchBlob(d)); saveAs(u, d.name); setTimeout(() => URL.revokeObjectURL(u), 60000); toast(`${T}을 내려받았습니다.`); } catch (x) { toast('내려받지 못했습니다. 잠시 후 다시 눌러 주세요.'); }
    b.disabled = false;
  }
  el.addEventListener('click', act); w.addEventListener('click', act);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !w.hidden) { e.stopImmediatePropagation(); close(); } }, true);

  el.addEventListener('change', async e => {
    const i = e.target; if (i.id !== 'dcCoFile' || !i.files[0]) return; const file = i.files[0]; i.value = '';
    if (biz() && !confirm(`‘${file.name}’ 파일로 바꿀까요?\n\n지금 올려 둔 ${T}은 지워지고, 앞으로 보내는 메일에는 새 파일이 첨부됩니다.`)) return;
    toast('올리는 중입니다…');
    try {
      const p = await window.HDOCS.prepare(file), ext = p.pdf ? 'pdf' : 'jpg', mime = p.pdf ? 'application/pdf' : 'image/jpeg', path = `company/biz-${crypto.randomUUID()}.${ext}`;
      const rec = { kind: 'biz', name: `홍익관광복지재단 ${T}.${ext}`, path, mime, size: p.blob.size, at: new Date().toISOString() };
      if (DEMO) docs = [rec];
      else {
        await load(true); const old = biz(), up = await sb.storage.from(B).upload(path, p.blob, { contentType: mime }); if (up.error) throw up.error;
        const next = [...docs.filter(d => d.kind !== 'biz'), rec], r = await sb.from('biz_settings').update({ docs: next }).eq('id', 1).select('id');
        if (r.error || !r.data.length) { await sb.storage.from(B).remove([path]); throw r.error || new Error('저장되지 않았습니다'); }
        docs = next; if (old) sb.storage.from(B).remove([old.path]);
      }
      paint(); toast(`${T}을 올렸습니다.`);
    } catch (x) { toast({ TOO_BIG: '파일이 너무 큽니다. 8MB 이하로 올려 주세요.', BAD_FILE: '사진(JPG, PNG)이나 PDF 파일만 올릴 수 있습니다.' }[x.message] || '올리지 못했습니다: ' + x.message); }
  });
  A.paintCompany = paint;
})();
