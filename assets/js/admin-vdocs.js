// 홍익관광복지재단 관리자 — 버스 서류 (자동차등록증·보험·검사). 표 vehicle_docs + 비공개 저장소 vehicle-docs
// 등록증에 적힌 내용은 company_vehicles.reg(jsonb). 버스 프로필(admin-garage.js)에서 씀
(function () {
  const A = window.HADMIN; if (!A) return;
  const { sb, DEMO, esc, toast } = A, B = 'vehicle-docs', KIND = { reg: '자동차등록증', ins: '보험 서류', insp: '검사 서류', etc: '기타 서류' };
  const dot = s => s ? String(s).replace(/-/g, '.') : '', won = n => Number(n || 0).toLocaleString('ko-KR');
  const DEMO_IMG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1270"><rect width="900" height="1270" fill="#fff" stroke="#777"/><text x="450" y="150" font-size="52" text-anchor="middle">자 동 차 등 록 증 (예시)</text><text x="90" y="300" font-size="32">자동차등록번호: 경기77바3061</text><text x="90" y="360" font-size="32">차명: 그랜버드</text></svg>');
  let docs = null, loading = null;
  // 등록증 내용: 칸 이름, 화면 이름, 예시, 뒤에 붙는 말
  const REG = [['vin', '차대번호', 'KNGGBK6X1HK000000'], ['type', '형식', 'HD2-442-17PaZ6-T'], ['made', '제작연월', '2017-03'], ['engine', '원동기형식', 'D6CG'], ['cc', '배기량', '12742', 'cc'], ['power', '정격출력', '440/1800', 'Ps/rpm'],
    ['length', '길이', '12490', 'mm'], ['width', '너비', '2490', 'mm'], ['height', '높이', '3550', 'mm'], ['gross', '총중량', '15400', 'kg'], ['price', '출고가격 (부가세 제외)', '177563636', '원'], ['mortgage', '저당 설정일', '2023-06-26'], ['doc_no', '등록증 번호', '202609-000000'], ['issued', '등록증 발급일', '2026-09-09'], ['note', '등록증 비고', '구조변경 내용']];
  const NUM = ['cc', 'length', 'width', 'height', 'gross', 'price'];
  const show = (k, v, u) => k === 'price' || NUM.includes(k) ? `${won(v)}${u}` : /^\d{4}-\d{2}(-\d{2})?$/.test(v) && k !== 'doc_no' ? dot(v) : `${v}${u ? ' ' + u : ''}`;

  async function load(force) {
    if (docs && !force) return docs; if (loading) return loading;
    loading = (async () => {
      if (DEMO) { docs = docs || [{ id: 'vd1', vehicle_id: 'v1', kind: 'reg', old: false, path: '', name: '자동차등록증 3061.pdf', mime: 'image/svg+xml', size: 150000, issued_on: '2026-09-09', created_at: new Date().toISOString() }]; return docs; }
      const { data, error } = await sb.from('vehicle_docs').select('*').order('old').order('issued_on', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
      if (error) throw error; docs = data || []; return docs;
    })();
    try { return await loading; } finally { loading = null; }
  }
  const of = id => (docs || []).filter(d => d.vehicle_id === id);
  const btn = d => `<li><button type="button" class="cf-open" data-vd="${d.id}"><b>📄 ${KIND[d.kind]}${d.old ? ' <i class="vd-old">예전 것</i>' : ''}</b><small>${esc([d.issued_on ? dot(d.issued_on) + ' 발급' : '', d.note || d.name].filter(Boolean).join(' · '))}</small></button></li>`;
  const listHTML = v => docs ? (of(v.id).length ? `<ul class="cf-list vd-list">${of(v.id).map(btn).join('')}</ul>` : '<p class="cf-none">아직 올린 서류가 없습니다.</p>') : '<p class="cf-none">서류를 불러오는 중입니다…</p>';
  A.vdocSection = v => {
    const r = v.reg || {}, rows = REG.filter(x => r[x[0]] !== undefined && r[x[0]] !== null && r[x[0]] !== '');
    if (!docs) load().then(paint).catch(e => { console.warn('서류', e); document.querySelectorAll('[data-vdlist]').forEach(el => { el.innerHTML = '<p class="cf-none">서류를 불러오지 못했습니다. 창을 닫고 다시 열어 주세요.</p>'; }); });
    return `<section class="gp-sec" id="gpDocs"><h3>📄 자동차등록증 · 서류</h3>
      <div data-vdlist="${v.id}">${listHTML(v)}</div>
      <div class="cf-add">${Object.keys(KIND).map(k => `<label class="a-btn">＋ ${KIND[k]}<input type="file" accept="image/*,application/pdf" data-vdadd="${k}" data-vid="${v.id}" aria-label="${KIND[k]} 올리기" /></label>`).join('')}</div>
      ${rows.length ? `<details class="vd-reg" open><summary>등록증에 적힌 내용</summary><dl class="gp-dl vd-dl">${rows.map(([k, l, , u]) => `<div><dt>${l}</dt><dd>${esc(show(k, r[k], u || ''))}</dd></div>`).join('')}</dl></details>` : ''}</section>`;
  };
  A.vdocBtn = v => `<button type="button" class="btn btn-primary vd-top" data-vdfirst="${v.id}">📄 자동차등록증 보기</button>`;
  const paint = () => { const vs = A.garage().vehicles; document.querySelectorAll('[data-vdlist]').forEach(el => { const v = vs.find(x => x.id === el.dataset.vdlist); if (v) el.innerHTML = listHTML(v); }); };

  // ---------- 정보 고치기 창에 들어가는 칸 ----------
  A.vdocFields = v => { const r = v.reg || {}; return `<fieldset class="dp-set"><legend>📄 자동차등록증 내용 <small>(등록증을 보고 적으세요 · 없으면 비워 두세요)</small></legend><div class="vd-in">${REG.map(([k, l, ph, u]) => `<label>${l}${u ? ` <small>(${u})</small>` : ''}<input data-reg="${k}" value="${esc(r[k] ?? '')}" placeholder="${k === 'note' ? ph : '예: ' + ph}"${NUM.includes(k) ? ' inputmode="numeric"' : ''} autocomplete="off" /></label>`).join('')}</div></fieldset>`; };
  A.vdocRead = (box, old) => { const r = { ...(old || {}) }; box.querySelectorAll('[data-reg]').forEach(i => { const k = i.dataset.reg, t = i.value.trim(), n = t.replace(/\D/g, ''); if (!t || (NUM.includes(k) && !n)) delete r[k]; else r[k] = NUM.includes(k) ? Number(n) : t; }); return r; };

  // ---------- 올리기 ----------
  document.addEventListener('change', async e => {
    const i = e.target.closest && e.target.closest('[data-vdadd]'); if (!i || !i.files[0]) return;
    const file = i.files[0], kind = i.dataset.vdadd, vid = i.dataset.vid; i.value = ''; toast('올리는 중입니다…');
    try {
      const p = await window.HDOCS.prepare(file), mime = p.pdf ? 'application/pdf' : 'image/jpeg', path = `${vid}/${kind}-${crypto.randomUUID()}.${p.pdf ? 'pdf' : 'jpg'}`;
      const rec = { vehicle_id: vid, kind, path, name: p.name.slice(0, 120), mime, size: p.blob.size };
      await load();
      // 새 등록증을 올리면 전 등록증은 지우지 않고 '예전 것'으로 남김
      const olds = kind === 'reg' ? of(vid).filter(d => d.kind === 'reg' && !d.old).map(d => d.id) : [];
      if (DEMO) { docs.forEach(d => { if (olds.includes(d.id)) d.old = true; }); docs.unshift({ ...rec, id: 'vd' + Date.now(), created_at: new Date().toISOString() }); }
      else {
        const up = await sb.storage.from(B).upload(path, p.blob, { contentType: mime }); if (up.error) throw up.error;
        const r = await sb.from('vehicle_docs').insert(rec); if (r.error) { await sb.storage.from(B).remove([path]); throw r.error; }
        if (olds.length) { const o = await sb.from('vehicle_docs').update({ old: true }).in('id', olds); if (o.error) console.warn('예전 표시', o.error); }
        await load(true);
      }
      paint(); toast(kind === 'reg' ? '등록증을 올렸습니다. 검사일이나 정원이 바뀌었으면 정보 고치기에서 함께 고쳐 주세요.' : '서류를 올렸습니다.');
    } catch (x) { toast({ TOO_BIG: '파일이 너무 큽니다. 8MB 이하로 올려 주세요.', BAD_FILE: '사진(JPG, PNG)이나 PDF 파일만 올릴 수 있습니다.' }[x.message] || '올리지 못했습니다: ' + x.message); }
  });
  // 버스를 지울 때: 표는 저절로 지워지므로 저장소 파일만 정리. 버스를 지운 뒤에 부름
  A.vdocPaths = async id => { try { await load(); return of(id).map(d => d.path).filter(Boolean); } catch (e) { return []; } };
  A.vdocDrop = paths => { if (paths.length && !DEMO) sb.storage.from(B).remove(paths); docs = null; };

  // ---------- 크게 보기 ----------
  const w = document.createElement('div'); w.className = 'cf-view vd-view'; w.hidden = true; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', '버스 서류 보기'); document.body.append(w);
  let cur = null, url = '', back = null;
  const close = () => { w.hidden = true; w.innerHTML = ''; if (url) URL.revokeObjectURL(url); url = ''; cur = null; if (back && back.isConnected) back.focus(); };
  async function open(d) {
    back = document.activeElement; cur = d; const me = d, v = A.garage().vehicles.find(x => x.id === d.vehicle_id) || {};
    w.innerHTML = `<div class="cf-box"><header><div><h2>${esc(v.short_no || '')} ${KIND[d.kind]}${d.old ? ' <i class="vd-old">예전 것</i>' : ''}</h2><small>${esc([v.plate, d.issued_on ? dot(d.issued_on) + ' 발급' : '', d.note].filter(Boolean).join(' · '))}</small></div>
      <div class="cf-btns"><button type="button" class="a-btn" data-w="print">🖨️ 출력</button><button type="button" class="a-btn" data-w="down">내려받기</button><button type="button" class="a-btn cf-del" data-w="del">지우기</button><button type="button" class="d-close" data-w="close" aria-label="닫기">✕</button></div></header>
      <div class="cf-body"><div class="cf-doc"><p class="muted">불러오는 중입니다…</p></div></div></div>`;
    w.hidden = false; w.querySelector('[data-w="close"]').focus(); const box = w.querySelector('.cf-doc');
    try {
      let srcs;
      if (DEMO) srcs = [DEMO_IMG];
      else {
        const { data, error } = await sb.storage.from(B).download(d.path); if (error) throw error; if (cur !== me) return;
        const blob = new Blob([data], { type: d.mime }); url = URL.createObjectURL(blob);
        srcs = d.mime === 'application/pdf' ? await A.pdfImages(blob) : [url]; if (cur !== me) return;   // 휴대폰은 PDF를 바로 못 보여 주므로 그림으로 바꿔 보여 줌
      }
      box.innerHTML = srcs.map((s, i) => `<img src="${s}" alt="${esc(v.short_no || '')} ${KIND[d.kind]} ${i + 1}쪽" />`).join('');
    } catch (e) { console.warn('서류 보기', e); if (cur === me) box.innerHTML = url ? '<p class="muted">화면에 그리지 못했습니다. 내려받기를 눌러 여세요.</p>' : '<p class="muted">파일을 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.</p>'; }
  }
  function print() {
    const imgs = [...w.querySelectorAll('.cf-doc img')]; if (!imgs.length) return;
    const f = document.createElement('iframe'); f.className = 'vd-print'; f.setAttribute('aria-hidden', 'true'); document.body.append(f); const p = f.contentDocument;
    p.head.innerHTML = '<title>자동차등록증</title><style>@page{size:A4;margin:0}body{margin:0}img{display:block;width:210mm;height:296mm;object-fit:contain;break-after:page}img:last-child{break-after:auto}</style>';
    imgs.forEach(i => { const n = p.createElement('img'); n.src = i.src; p.body.append(n); });
    Promise.all([...p.images].map(i => i.decode().catch(() => 0))).then(() => { f.contentWindow.onafterprint = () => f.remove(); f.contentWindow.focus(); f.contentWindow.print(); });
  }
  w.addEventListener('click', async e => {
    const b = e.target.closest('[data-w]'); if (e.target === w || (b && b.dataset.w === 'close')) return close();
    if (!b || !cur) return; const d = cur;
    if (b.dataset.w === 'print') return print();
    if (b.dataset.w === 'down') { if (!url && !DEMO) return; const a = document.createElement('a'); a.href = url || DEMO_IMG; a.download = d.name; document.body.append(a); a.click(); a.remove(); return; }
    if (!confirm(`${KIND[d.kind]} (${d.name}) 파일을 지울까요?\n지우면 되돌릴 수 없습니다.`)) return;
    try {
      if (DEMO) docs = docs.filter(x => x.id !== d.id);
      else { const q = await sb.from('vehicle_docs').delete().eq('id', d.id); if (q.error) throw q.error; const r = await sb.storage.from(B).remove([d.path]); if (r.error) console.warn('파일 정리', r.error); await load(true); }
      close(); paint(); toast('지웠습니다.');
    } catch (x) { toast('지우지 못했습니다: ' + x.message); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !w.hidden) { e.stopImmediatePropagation(); close(); } }, true);
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-vd]'); if (b) { const d = (docs || []).find(x => x.id === b.dataset.vd); if (d) open(d); return; }
    const f = e.target.closest('[data-vdfirst]'); if (!f) return;
    try { await load(); } catch (x) { toast('서류를 불러오지 못했습니다.'); return; }
    const d = of(f.dataset.vdfirst).find(x => x.kind === 'reg' && !x.old);
    if (d) open(d); else { toast('아직 등록증이 없습니다. 아래에서 올려 주세요.'); const s = document.getElementById('gpDocs'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
})();
