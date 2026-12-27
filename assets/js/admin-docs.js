// 홍익관광 관리자 — 견적서 · 청구서 · 거래명세서 · 입금표
// 문서 = biz_documents, 공급자(우리 회사) 정보와 인감 = biz_settings.supplier (로그인한 관리자만 읽음)
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const $ = id => document.getElementById(id);

  const TYPES = {
    estimate: { name: '견적서', title: '견 적 서', intro: '아래와 같이 견적합니다.', last: '공급가액' },
    invoice: { name: '청구서', title: '청 구 서', intro: '아래와 같이 청구합니다.', last: '세금포함' },
    statement: { name: '거래명세서', title: '거래명세서', intro: '아래와 같이 거래명세합니다.', last: '세액' },
    receipt: { name: '입금표', title: '거래내역서 / 입금표', intro: '아래 내역과 같이 거래(입금) 확인합니다.', last: '세금' },
  };
  const ORDER = ['estimate', 'invoice', 'statement', 'receipt'];
  const CARS = ['대형', '우등', '리프트', '중형', '소형', '45인승', '28인승', '25인승'];
  const NOTES = ['포함', '별도', '면세'];
  const DEFAULT_SUP = { reg: '312-81-15332', company: '(주)홍익관광복지재단', ceo: '전인자', addr1: '경기도 고양시 덕양구 동헌로 321-44', addr2: '서울시 마포구 서강로 137 신촌코업레지던스 1501',
    bizType: '서비스(운수관련)', bizItem: '전세버스, 여행알선', tel: '(02) 3141-8500', bank: '하나은행 297-810007-78104 (주)홍익관광복지재단', site: 'hongiktour.co.kr', stamp: '' };

  const pad = n => String(n).padStart(2, '0');
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const digits = v => String(v ?? '').replace(/\D/g, '');
  const num = v => Number(digits(v) || 0);
  const comma = n => Number(n || 0).toLocaleString('ko-KR');
  const dateK = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${y}년 ${+m}월 ${+d}일`; };
  const md = s => { if (!s) return ''; const p = s.split('-'); return `${+p[1]}/${+p[2]}`; };
  function fmtPhone(v) {
    const t = String(v ?? '').trim(), d = digits(t); if (!d) return t;
    if (/^01/.test(d) && d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
    if (/^02/.test(d) && d.length === 10) return `02-${d.slice(2, 6)}-${d.slice(6)}`;
    if (/^02/.test(d) && d.length === 9) return `02-${d.slice(2, 5)}-${d.slice(5)}`;
    if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
    return t;
  }
  const lineAmt = it => num(it.qty) * num(it.price);
  const total = d => d.items.reduce((s, it) => s + lineAmt(it), 0);
  const blankItem = () => ({ d: '', t: '', dest: '', car: '', qty: '1', price: '', note: '포함' });
  const blankDoc = type => ({ id: null, type, doc_date: todayISO(), client: '', client_manager: '', client_phone: '', items: [blankItem()], memo: '', quote_id: null, client_id: null });
  // 거래처 목록 + 배차표 업체를 합친 자동완성
  const mergeClients = (a, b) => { const m = new Map(); [...a, ...b].forEach(c => { if (c && c.name && !m.has(c.name)) m.set(c.name, c); }); return [...m.values()]; };
  const fillClientList = () => { $('dl-dc-clients').innerHTML = clients.map(c => `<option value="${esc(c.name)}">${esc([c.manager, c.phone].filter(Boolean).join(' '))}</option>`).join(''); };

  // ---------- 상태 ----------
  let docs = [];
  let sup = { ...DEFAULT_SUP };
  let mailCfg = null;     // Gmail 초안 만들기 연결 {url} (없으면 PDF 내려받기 + Gmail 작성창)
  let clients = [];       // 배차표와 같은 업체 목록(자동완성)
  let doc = null;         // 편집 중인 문서
  let dirty = false;

  // ---------- 서버 ----------
  async function loadAll() {
    if (DEMO) { docs = demoDocs(); return; }
    const [d, s, m] = await Promise.all([
      sb.from('biz_documents').select('*').order('doc_date', { ascending: false }).order('created_at', { ascending: false }).limit(500),
      sb.from('biz_settings').select('supplier,mail').eq('id', 1).maybeSingle(),
      sb.from('dispatch_masters').select('clients').eq('id', 1).maybeSingle(),
    ]);
    if (d.error) { toast('문서를 불러오지 못했습니다: ' + d.error.message); return; }
    docs = d.data || [];
    if (s.data && s.data.supplier) sup = { ...DEFAULT_SUP, ...s.data.supplier };
    mailCfg = (s.data && s.data.mail && s.data.mail.url) ? s.data.mail : null;
    clients = (m.data && m.data.clients) || [];
  }

  // ---------- 목록 ----------
  function renderList() {
    const term = $('dcSearch').value.trim().toLowerCase();
    const list = docs.filter(d => !term || [d.client, d.client_manager, TYPES[d.type].name, d.doc_date].join(' ').toLowerCase().includes(term));
    $('dcRows').innerHTML = list.map(d => `
      <tr data-id="${d.id}">
        <td><span class="pill dt-${d.type}">${TYPES[d.type].name}</span></td>
        <td class="nowrap">${esc(d.doc_date)}</td>
        <td><b>${esc(d.client || '(받는 곳 미입력)')}</b><small>${esc(d.client_manager || '')}</small></td>
        <td class="nowrap money"><b>${comma(d.total)}원</b></td>
        <td class="nowrap">${(d.items || []).length}건</td>
      </tr>`).join('');
    $('dcEmpty').hidden = list.length > 0;
    $('dcListWrap').hidden = list.length === 0;
  }
  $('dcSearch').addEventListener('input', renderList);
  $('dcRows').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) openDoc(JSON.parse(JSON.stringify(docs.find(d => d.id === tr.dataset.id)))); });
  document.querySelectorAll('[data-newdoc]').forEach(b => b.addEventListener('click', () => openDoc(blankDoc(b.dataset.newdoc))));

  // ---------- 편집 ----------
  function openDoc(d) {
    doc = d; if (!Array.isArray(doc.items) || !doc.items.length) doc.items = [blankItem()];
    dirty = false;
    $('dcList').hidden = true; $('dcEdit').hidden = false;
    $('dc_client').value = doc.client || ''; $('dc_manager').value = doc.client_manager || '';
    $('dc_phone').value = doc.client_phone || ''; $('dc_date').value = doc.doc_date || todayISO(); $('dc_memo').value = doc.memo || '';
    fillClientList();
    if (A.ensureClientOptions) A.ensureClientOptions().then(o => { clients = mergeClients(o, clients); fillClientList(); });
    $('dcDelete').hidden = !doc.id;
    $('dcFrom').hidden = !doc.quote_id;
    $('dcFrom').innerHTML = doc.quote_id ? '<span>견적 문의에서 만든 문서입니다. 저장한 뒤 문의로 돌아가면 <b>손님 화면에 올리기</b>를 할 수 있습니다. 이미 올린 견적서는 고쳐 저장하면 손님 화면도 바로 바뀝니다.</span><button type="button" class="a-btn" id="dcToQuote">← 견적 문의로</button>' : '';
    if ($('dcToQuote')) $('dcToQuote').addEventListener('click', () => { if (dirty && !confirm('저장하지 않은 내용이 있습니다. 견적 문의로 돌아갈까요?')) return; const id = doc.quote_id; dirty = false; doc = null; $('dcEdit').hidden = true; $('dcList').hidden = false; renderList(); A.openQuote(id); });
    $('dcNext').hidden = true;
    renderType(); renderItems(); renderPreview(); status(doc.id ? '저장됨 ✓' : '새 문서 — 아직 저장 전');
    window.scrollTo(0, 0);
  }
  function backToList() {
    if (dirty && !confirm('저장하지 않은 내용이 있습니다. 목록으로 돌아갈까요?')) return;
    doc = null; $('dcEdit').hidden = true; $('dcList').hidden = false; renderList();
  }
  $('dcBack').addEventListener('click', backToList);
  const status = (t, bad) => { $('dcStatus').textContent = t; $('dcStatus').classList.toggle('bad', !!bad); };
  const touch = () => { dirty = true; $('dcNext').hidden = true; status('고친 내용이 있습니다 — 저장을 눌러주세요', true); renderPreview(); };

  function renderType() {
    $('dcTypes').innerHTML = ORDER.map(k => `<button type="button" class="dp-chip${doc.type === k ? ' on' : ''}" data-type="${k}">${TYPES[k].name}</button>`).join('');
    document.querySelectorAll('.dc-lastlabel').forEach(el => { el.textContent = TYPES[doc.type].last; });
  }
  $('dcTypes').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (!b) return; doc.type = b.dataset.type; renderType(); renderItems(); touch(); });

  function renderItems() {
    $('dcItems').innerHTML = doc.items.map((it, i) => `
      <div class="dc-item" data-i="${i}">
        <div class="dc-item-head"><b>품목 ${i + 1}</b>
          <span><button type="button" class="a-btn sm" data-iact="dup">복제</button> <button type="button" class="a-btn sm danger" data-iact="del">삭제</button></span></div>
        <div class="dc-grid">
          <label>출발일<div class="dc-date"><input data-f="d" value="${esc(it.d)}" placeholder="10/14" /><input type="date" class="dc-pick" aria-label="달력에서 고르기" /></div></label>
          <label>시간<input data-f="t" value="${esc(it.t)}" placeholder="7:30" /></label>
          <label class="wide">행선지 / 운행구간<input data-f="dest" value="${esc(it.dest)}" placeholder="예: 서울 → 평창 (왕복)" /></label>
          <label>차종<select data-f="car"><option value="">—</option>${[...new Set([...CARS, it.car].filter(Boolean))].map(c => `<option${c === it.car ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
          <label>대수<input data-f="qty" value="${esc(it.qty)}" inputmode="numeric" /></label>
          <label>단가 (원)<input data-f="price" value="${it.price ? comma(num(it.price)) : ''}" inputmode="numeric" placeholder="0" /></label>
          <label><span class="dc-lastlabel">${TYPES[doc.type].last}</span><select data-f="note"><option value="">—</option>${NOTES.map(n => `<option${n === it.note ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        </div>
        <div class="dc-amt">금액 <b data-amt>${comma(lineAmt(it))}원</b></div>
      </div>`).join('');
    $('dcTotal').textContent = comma(total(doc)) + '원';
  }
  $('dcItems').addEventListener('input', e => {
    const box = e.target.closest('.dc-item'); if (!box) return;
    const it = doc.items[+box.dataset.i];
    if (e.target.classList.contains('dc-pick')) { it.d = md(e.target.value); box.querySelector('[data-f="d"]').value = it.d; }
    else if (e.target.dataset.f) it[e.target.dataset.f] = e.target.value;
    box.querySelector('[data-amt]').textContent = comma(lineAmt(it)) + '원';
    $('dcTotal').textContent = comma(total(doc)) + '원';
    touch();
  });
  $('dcItems').addEventListener('change', e => {
    if (e.target.dataset.f === 'price') e.target.value = num(e.target.value) ? comma(num(e.target.value)) : '';
  });
  $('dcItems').addEventListener('click', e => {
    const b = e.target.closest('[data-iact]'); if (!b) return;
    const i = +b.closest('.dc-item').dataset.i;
    if (b.dataset.iact === 'dup') doc.items.splice(i + 1, 0, { ...doc.items[i] });
    else if (doc.items.length > 1) doc.items.splice(i, 1); else doc.items[0] = blankItem();
    renderItems(); touch();
  });
  $('dcAddItem').addEventListener('click', () => { doc.items.push(blankItem()); renderItems(); touch(); const last = $('dcItems').lastElementChild; last.scrollIntoView({ block: 'center', behavior: 'smooth' }); });

  // 받는 곳 · 날짜 · 메모
  [['dc_client', 'client'], ['dc_manager', 'client_manager'], ['dc_phone', 'client_phone'], ['dc_date', 'doc_date'], ['dc_memo', 'memo']].forEach(([id, f]) =>
    $(id).addEventListener('input', e => { doc[f] = e.target.value; touch(); }));
  $('dc_phone').addEventListener('change', e => { e.target.value = fmtPhone(e.target.value); doc.client_phone = e.target.value; renderPreview(); });
  $('dc_client').addEventListener('change', e => {
    const c = clients.find(x => x.name === e.target.value.trim()); if (!c) return;
    if (c.manager && !$('dc_manager').value) { $('dc_manager').value = c.manager; doc.client_manager = c.manager; }
    if (c.phone && !$('dc_phone').value) { $('dc_phone').value = fmtPhone(c.phone); doc.client_phone = $('dc_phone').value; }
    renderPreview();
  });

  // ---------- 문서 모양 (미리보기 · 인쇄 공용) ----------
  const curDoc = () => doc;
  function docHTML(doc = curDoc()) {
    const t = TYPES[doc.type], tot = total(doc);
    const bd = '1px solid #999', C = 'text-align:center;', L = 'text-align:left;', R = 'text-align:right;';
    const th = x => `<th style="border:${bd};padding:6px;background:#eef1f6;font-weight:800;color:#223;font-size:13px;">${x}</th>`;
    const td = (x, st) => `<td style="border:${bd};padding:6px;font-size:13px;${st || C}">${x}</td>`;
    const rows = doc.items.filter(it => it.dest || it.d || num(it.price)).map((it, i) =>
      `<tr>${td(i + 1)}${td(esc(it.d))}${td(esc(it.t))}${td(esc(it.dest), L)}${td(esc(it.car))}${td(esc(it.qty))}${td(num(it.price) ? comma(num(it.price)) : '', R)}${td(lineAmt(it) ? comma(lineAmt(it)) : '', R)}${td(esc(it.note))}</tr>`).join('')
      || `<tr><td colspan="9" style="border:${bd};padding:14px;color:#999;text-align:center;">품목을 입력하세요</td></tr>`;
    const supRow = (k, v) => `<tr><td style="border-bottom:1px solid #e0e0e0;background:#f6f7f9;font-weight:700;padding:5px 8px;white-space:nowrap;width:66px;">${k}</td><td style="border-bottom:1px solid #e0e0e0;padding:5px 8px;">${v}</td></tr>`;
    // 인감은 상호명 바로 오른쪽(간격 8px)에 붙임 — 칸이 좁아도 줄바꿈되지 않게, 위아래로 살짝 겹쳐 줄 높이는 그대로
    const seal = sup.stamp ? `<img src="${sup.stamp}" alt="인감" style="height:48px;width:48px;margin:-14px 0 -14px 8px;vertical-align:middle;flex:0 0 auto;">` : '';
    return `
    <div style="max-width:820px;margin:0 auto;color:#111;font-size:14px;font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;">
      <div style="text-align:center;font-size:32px;font-weight:900;letter-spacing:14px;padding-left:14px;border-bottom:3px solid #111;padding-bottom:10px;margin-bottom:6px;">${esc(t.title)}</div>
      <table style="width:100%;border-collapse:collapse;border:1.5px solid #333;margin-top:14px;"><tr>
        <td style="width:44%;vertical-align:top;border-right:1.5px solid #333;padding:12px 14px;">
          <div style="font-size:20px;font-weight:800;border-bottom:1px solid #bbb;padding-bottom:8px;">${esc(doc.client) || '&nbsp;'} <span style="font-size:15px;font-weight:600;color:#555;">귀하</span></div>
          ${doc.client_manager ? `<div style="font-size:13px;color:#333;margin-top:6px;">현장/담당: ${esc(doc.client_manager)}</div>` : ''}
          ${doc.client_phone ? `<div style="font-size:13px;color:#333;margin-top:4px;">연락처: ${esc(fmtPhone(doc.client_phone))}</div>` : ''}
          <div style="font-size:14px;color:#333;margin-top:6px;">${dateK(doc.doc_date)}</div>
          <div style="font-size:15px;font-weight:700;margin-top:6px;">${esc(t.intro)}</div>
          <div style="margin-top:14px;background:#f1f4fa;border:1px solid #c9d3e6;border-radius:6px;padding:9px 11px;">
            <table style="width:100%;border-collapse:collapse;"><tr>
              <td style="font-weight:800;">합계금액</td>
              <td style="text-align:right;font-weight:800;font-size:20px;">₩ ${comma(tot)}</td>
            </tr></table></div>
        </td>
        <td style="vertical-align:top;padding:0;">
          <table style="width:100%;border-collapse:collapse;"><tr>
            <td style="width:22px;background:#eef1f6;text-align:center;font-weight:800;font-size:12px;border-right:1px solid #ccc;color:#333;line-height:1.3;">공<br>급<br>자</td>
            <td style="padding:0;"><table style="width:100%;border-collapse:collapse;font-size:13px;">
              ${supRow('등록번호', esc(sup.reg))}
              ${supRow('상호', `<span style="display:inline-flex;align-items:center;white-space:nowrap;">${esc(sup.company)}${seal}</span>`)}
              ${supRow('성명', esc(sup.ceo))}
              ${supRow('소재지', esc(sup.addr1) + (sup.addr2 ? '<br>' + esc(sup.addr2) : ''))}
              ${supRow('업태', esc(sup.bizType))}
              ${supRow('종목', esc(sup.bizItem))}
              ${supRow('전화', esc(sup.tel))}
            </table></td></tr></table>
        </td></tr></table>
      <table style="width:100%;border-collapse:collapse;border:1.5px solid #333;border-top:none;">
        <thead><tr>${th('순번')}${th('출발일')}${th('시간')}${th('행선지 / 운행구간')}${th('차종')}${th('대수')}${th('단가')}${th('금액')}${th(esc(t.last))}</tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td colspan="7" style="border:${bd};padding:6px;text-align:right;background:#f1f4fa;font-weight:800;font-size:15px;">합&nbsp;&nbsp;&nbsp;계</td><td style="border:${bd};padding:6px;text-align:right;background:#f1f4fa;font-weight:800;font-size:15px;">${comma(tot)}</td><td style="border:${bd};background:#f1f4fa;"></td></tr></tfoot>
      </table>
      <div style="border:1.5px solid #333;border-top:none;padding:10px 14px;font-size:13.5px;white-space:pre-wrap;line-height:1.7;min-height:20px;">${esc(doc.memo || '')}</div>
      <div style="border:1.5px solid #333;border-top:none;padding:10px 14px;font-size:14px;">
        <div style="font-weight:800;">입금계좌 : ${esc(sup.bank)}</div>
        <div style="color:#1F47C8;margin-top:4px;font-size:13px;">${esc(sup.site)}</div>
      </div>
    </div>`;
  }
  function renderPreview() { $('dcPaper').innerHTML = docHTML(); }

  // ---------- 저장 · 인쇄 · 복제 · 삭제 ----------
  async function save() {
    if (!doc.client.trim()) { toast('받는 곳(업체)을 입력해 주세요.'); $('dc_client').focus(); return false; }
    const rec = { type: doc.type, doc_date: doc.doc_date || todayISO(), client: doc.client.trim(), client_manager: (doc.client_manager || '').trim() || null,
      client_phone: fmtPhone(doc.client_phone) || null, items: doc.items, memo: (doc.memo || '').trim() || null, total: total(doc), quote_id: doc.quote_id || null, client_id: doc.client_id || null };
    if (DEMO) { dirty = false; status('미리보기 — 실제로 저장되지 않습니다'); return true; }
    status('저장 중…');
    // 거래처에 연결 (없으면 새로 만들고 담당자도 추가)
    if (A.ensureClient) rec.client_id = (await A.ensureClient(rec.client, rec.client_manager, rec.client_phone)) || rec.client_id;
    const q = doc.id ? sb.from('biz_documents').update(rec).eq('id', doc.id).select().single() : sb.from('biz_documents').insert(rec).select().single();
    const { data, error } = await q;
    if (error) { status('저장 실패', true); toast('저장 실패: ' + error.message); return false; }
    const isNew = !doc.id;
    Object.assign(doc, data);
    if (isNew) docs.unshift(data); else docs[docs.findIndex(d => d.id === data.id)] = data;
    // 견적 문의에서 만든 견적서를 저장하면, 그 견적을 '견적 발송' 단계로
    if (doc.quote_id && doc.type === 'estimate') {
      await sb.from('quote_requests').update({ status: 'quoted' }).eq('id', doc.quote_id).in('status', ['new', 'contacted']);
      document.dispatchEvent(new CustomEvent('admin:quotes-changed'));
    }
    dirty = false; status('저장됨 ✓'); $('dcDelete').hidden = false;
    return true;
  }
  $('dcSave').addEventListener('click', async () => { if (await save()) paintNext(); });
  // 저장한 다음 할 일을 저장 버튼 바로 위에 보여 줌
  function paintNext() {
    const est = doc.type === 'estimate', wrong = doc.quote_id && !est, t = TYPES[doc.type].name;
    $('dcNext').innerHTML = wrong
      ? `<p><b>‘${t}’로 저장했습니다.</b> 견적 문의에서 만든 문서인데 종류가 견적서가 아닙니다. 견적서가 맞다면 바꿔 주세요.</p><button type="button" class="btn btn-primary q-btn" data-next="fix">견적서로 바꿔 저장</button>`
      : `<p><b>저장했습니다. ${doc.quote_id ? '손님께는 아직 보내지 않았습니다.' : '견적서·청구서 목록에서 다시 열 수 있습니다.'}</b> ${MAIL_HELP()}</p><button type="button" class="btn btn-primary q-btn" data-next="mail">✉️ 이메일로 보내기</button>${doc.quote_id ? '<button type="button" class="a-btn q-btn" data-next="quote">견적 문의로 돌아가기</button>' : ''}`;
    $('dcNext').hidden = false;
  }
  const MAIL_HELP = () => mailCfg ? '이메일로 보내기를 누르면 PDF가 첨부된 메일이 Gmail에 준비됩니다. 확인하고 발송만 누르세요.' : '이메일로 보내기를 누르면 PDF가 내려받아지고 Gmail 작성창이 열립니다. 내려받은 PDF를 끌어다 넣고 발송하세요.';
  $('dcNext').addEventListener('click', async e => {
    const b = e.target.closest('[data-next]'); if (!b) return;
    if (b.dataset.next === 'mail') mailDoc(doc);
    else if (b.dataset.next === 'quote') $('dcToQuote').click();
    else { doc.type = 'estimate'; renderType(); renderItems(); touch(); if (await save()) paintNext(); }
  });

  // ---------- 이메일로 보내기: 받는 사람·제목·본문·PDF를 채운 Gmail 초안. 발송은 사람이 직접 누름 ----------
  const OUR_MAIL = 'hongiktour@gmail.com';
  function mailText(d, q) {
    const t = TYPES[d.type].name, it = d.items.filter(i => i.dest || num(i.price)), who = [d.client, d.client_manager].filter(Boolean).join(' ');
    const uniq = f => [...new Set(it.map(f).filter(Boolean))].join(', ');
    const cars = it.map(i => [i.car, i.qty ? `${i.qty}대` : ''].filter(Boolean).join(' ')).filter(Boolean).join(', ');
    return {
      subject: `[홍익관광복지재단] ${d.client} ${t}${uniq(i => i.d) ? ` (${uniq(i => i.d)} 운행)` : ''}`,
      body: [`${who}님, 안녕하세요.`, '홍익관광복지재단입니다.', '', d.type === 'estimate' ? '문의해 주신 운행의 견적서를 첨부해 보내 드립니다.' : `${t}를 첨부해 보내 드립니다.`, '',
        uniq(i => i.d) ? `■ 운행일: ${uniq(i => i.d)}` : '', uniq(i => i.dest) ? `■ 구간: ${uniq(i => i.dest)}` : '', cars ? `■ 차량: ${cars}` : '', `■ 합계: ${comma(total(d))}원`,
        q && q.ref_code ? `■ 접수번호: ${q.ref_code}` : '', '',
        d.type === 'estimate' ? '내용을 확인하시고 진행 여부를 알려 주시면 차량을 준비하겠습니다.\n일정이나 인원이 바뀌었거나 궁금하신 점이 있으시면 이 메일에 회신하시거나 02-3141-8500으로 연락 주세요.' : '궁금하신 점이 있으시면 이 메일에 회신하시거나 02-3141-8500으로 연락 주세요.',
        '', '감사합니다.', '', '홍익관광복지재단 드림', '대표전화 02-3141-8500', OUR_MAIL].filter((l, i, a) => l || a[i - 1]).join('\n'),
    };
  }
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
  async function mailDoc(d) {
    if (!(total(d) > 0)) { toast('단가가 없습니다. 단가를 넣고 저장한 뒤 보내 주세요.'); return; }
    // 새 창은 버튼을 누른 순간에 열어야 막히지 않음 → 먼저 열고 준비가 끝나면 Gmail로 보냄
    const w = window.open('', '_blank');
    if (w) { w.document.title = '메일 준비 중'; w.document.body.style.cssText = 'font:600 18px sans-serif;padding:48px;color:#0F1B33'; w.document.body.textContent = 'Gmail에 메일을 준비하는 중입니다…'; }
    const go = url => { if (w && !w.closed) { w.opener = null; w.location.href = url; } else toast('새 창이 막혔습니다. 주소창 오른쪽에서 팝업을 허용하고 다시 눌러 주세요.'); };
    let blob, q = null;
    try {
      if (d.quote_id && !DEMO) { const r = await sb.from('quote_requests').select('email,ref_code').eq('id', d.quote_id).maybeSingle(); q = r.data; }
      blob = await window.HRECEIPT.fromHtml(docHTML(d));
    } catch (e) { if (w) w.close(); toast('PDF를 만들지 못했습니다. 인쇄 · PDF 버튼으로 저장해 주세요.'); return; }
    const { subject, body } = mailText(d, q), to = (q && q.email) || '', filename = `홍익관광복지재단 ${TYPES[d.type].name} ${d.client} ${d.doc_date}.pdf`.replace(/[\\/:*?"<>|]/g, ' ');
    const user = encodeURIComponent(OUR_MAIL);
    if (mailCfg && mailCfg.url && !DEMO) {
      try {
        // text/plain: Apps Script는 사전 확인(preflight) 요청을 받지 못하므로 단순 요청으로 보냄
        // 로그인 증표를 함께 보내 스크립트가 관리자인지 확인함
        const { data: { session } } = await sb.auth.getSession();
        const r = await (await fetch(mailCfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ session: session.access_token, to, subject, body, filename, pdf: await b64(blob) }) })).json();
        if (!r.ok) throw new Error(r.error);
        go(`https://mail.google.com/mail/u/?authuser=${user}#drafts?compose=${encodeURIComponent(r.id)}`);
        toast(to ? 'Gmail에 메일을 준비했습니다. 확인하고 발송을 눌러 주세요.' : 'Gmail에 메일을 준비했습니다. 손님이 이메일을 적지 않아 받는 사람은 비어 있습니다.');
        return;
      } catch (e) { toast('자동 첨부에 실패해 PDF를 내려받았습니다. Gmail 창에 끌어다 넣어 주세요.'); }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    go(`https://mail.google.com/mail/?authuser=${user}&view=cm&fs=1&tf=cm&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
  }
  $('dcMail').addEventListener('click', async () => { if (dirty || !doc.id) { if (!(await save())) return; paintNext(); } mailDoc(doc); });
  A.mailDocById = async id => {
    if (!started) { toast('준비하는 중입니다. 잠시 후 다시 눌러 주세요.'); await start(); }
    const d = docs.find(x => x.id === id); if (d) mailDoc(d); else toast('문서를 찾지 못했습니다.');
  };
  A.mailReady = () => !!mailCfg;
  $('dcPrint').addEventListener('click', async () => {
    if (dirty || !doc.id) { if (!(await save())) return; }
    $('dcPrintSheet').innerHTML = docHTML();
    document.body.classList.add('print-doc'); window.print();
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('print-doc'));
  $('dcCopy').addEventListener('change', e => {
    const type = e.target.value; e.target.value = ''; if (!type) return;
    if (dirty && !confirm('지금 문서의 고친 내용은 저장되지 않습니다. 복제할까요?')) return;
    const c = JSON.parse(JSON.stringify(doc)); c.id = null; c.type = type; c.doc_date = todayISO(); delete c.created_at; delete c.updated_at;
    openDoc(c); touch(); toast(`${TYPES[type].name}(으)로 복제했습니다. 확인 후 저장하세요.`);
  });
  $('dcDelete').addEventListener('click', async () => {
    if (!doc.id || !confirm('이 문서를 삭제할까요? 삭제하면 되돌릴 수 없습니다.')) return;
    if (!DEMO) { const { error } = await sb.from('biz_documents').delete().eq('id', doc.id); if (error) { toast('삭제 실패: ' + error.message); return; } }
    docs = docs.filter(d => d.id !== doc.id); dirty = false; backToList(); toast('삭제했습니다.');
  });

  // ---------- 견적 문의 → 견적서 ----------
  let pendingQuote = null;
  let pendingDocId = null;
  A.openDocById = id => { pendingDocId = id; A.openTab('docs'); };
  A.newDocFromQuote = q => { pendingQuote = q; A.openTab('docs'); };
  // 거래처 프로필에서: 업체·담당자가 채워진 새 문서
  let pendingClient = null;
  A.newDocForClient = (c, type) => { pendingClient = { c, type: TYPES[type] ? type : 'estimate' }; A.openTab('docs'); };
  function docFromQuote(q) {
    const cf = q.confirmed || {}, ct = cf.times || {}, rt = q.route || {};   // 확정한 운행 시간이 있으면 그것을 씀
    const d = blankDoc('estimate');
    d.client = q.org_name || q.contact_name || ''; d.client_manager = q.org_name ? [q.org_dept, q.contact_name].filter(Boolean).join(' ') : ''; d.client_phone = fmtPhone(q.phone); d.quote_id = q.id; d.client_id = q.client_id || null;
    const car = q.vehicle_type === '휠체어 리프트' ? '리프트' : (q.vehicle_type || '');
    const route = `${q.origin} → ${q.destination}${q.trip_type === '왕복' ? ' (왕복)' : q.trip_type === '편도' ? ' (편도)' : ''}`;
    const when = md(q.depart_date) + (q.return_date && q.return_date !== q.depart_date ? `~${md(q.return_date)}` : '');
    d.items = [{ d: when, t: ct.depart || q.depart_time || '', dest: route, car, qty: String(q.vehicle_count || 1), price: '', note: '포함' }];
    const mix = /^우등 (\d+)대 \+ 대형 (\d+)대$/.exec(q.vehicle_type || '');
    if (mix) d.items = [['우등', mix[1]], ['대형', mix[2]]].map(([c, n]) => ({ ...d.items[0], car: c, qty: n }));
    d.memo = [q.passengers ? `탑승 인원 ${q.passengers}명` : '', q.wheelchairs > 0 ? `휠체어 ${q.wheelchairs}명` : '', cf.waypoints_text || q.waypoints ? `경유: ${cf.waypoints_text || q.waypoints}` : '', ct.arrive ? `목적지 ${ct.arrive} 도착` : '', ct.ret || q.return_time ? `돌아오는 편 ${ct.ret || q.return_time} 출발` : '', cf.return_waypoints_text || rt.return_waypoints_text ? `돌아오는 경유: ${cf.return_waypoints_text || rt.return_waypoints_text}` : '', q.route && q.route.return_destination_text ? `돌아오는 도착지: ${q.route.return_destination_text}` : '', ct.ret_arrive ? `돌아오는 편 ${ct.ret_arrive} 도착` : ''].filter(Boolean).join(' · ');
    return d;
  }

  // ---------- 시작 ----------
  let started = false;
  async function start() { started = true; await loadAll(); renderList(); }
  A.loadDocs = () => started ? loadAll() : start();
  document.addEventListener('admin:tab', async e => {
    if (e.detail !== 'docs') return;
    if (!started) await start();
    if (pendingClient) { const { c, type } = pendingClient; pendingClient = null; const d = blankDoc(type); Object.assign(d, { client: c.name, client_manager: c.manager || '', client_phone: c.phone || '', client_id: c.id || null }); openDoc(d); touch(); toast(`${c.name} — ${TYPES[type].name}를 채워 주세요.`); }
    if (pendingDocId) { const d = docs.find(x => x.id === pendingDocId); pendingDocId = null; if (d) openDoc(JSON.parse(JSON.stringify(d))); else toast('문서를 찾지 못했습니다.'); }
    if (pendingQuote) { const q = pendingQuote; pendingQuote = null; openDoc(docFromQuote(q)); touch(); toast('견적 문의 내용으로 견적서를 채웠습니다. 단가를 입력하고 저장하세요.'); }
  });

  function demoDocs() {
    return [
      { id: 'd1', type: 'estimate', doc_date: todayISO(), client: '(예시) 한빛테크', client_manager: '김민지', client_phone: '010-1234-5678', total: 2400000, memo: '탑승 인원 86명',
        items: [{ d: '10/21~10/22', t: '08:00', dest: '서울 강남구 본사 → 강원 평창 리조트 (왕복)', car: '우등', qty: '2', price: '1200000', note: '포함' }] },
      { id: 'd2', type: 'invoice', doc_date: todayISO(), client: '(예시) 파주정밀', client_manager: '박서준', client_phone: '010-9876-5432', total: 3300000, memo: '10월 통근 셔틀',
        items: [{ d: '10/1~10/31', t: '07:20', dest: '일산 대화역 → 파주 LCD 산업단지', car: '대형', qty: '2', price: '1650000', note: '포함' }] },
    ];
  }
})();
