// 홍익관광 관리자 — 견적서 · 청구서 · 거래명세서 · 입금표 (+ 둘째 장 산출내역서)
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
  const carName = c => window.HRECEIPT.carName(c);
  const CARS = ['대형', '우등', '중형', '소형', '리프트 버스', '우등 리프트 버스', '대형 리프트 버스', '중형 리프트 버스', '28인승', '25인승'];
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
  const blankDoc = type => ({ id: null, type, doc_date: todayISO(), client: '', client_dept: '', client_manager: '', client_phone: '', client_email: '', items: [blankItem()], memo: '', quote_id: null, client_id: null, mail_thread: null, calc: null });
  // 거래처 목록 + 배차표 업체를 합친 자동완성
  const mergeClients = (a, b) => { const m = new Map(); [...a, ...b].forEach(c => { if (c && c.name && !m.has(c.name)) m.set(c.name, c); }); return [...m.values()]; };

  // ---------- 상태 ----------
  let docs = [];
  let sup = { ...DEFAULT_SUP };
  let mailCfg = null;     // Gmail 초안 만들기 연결 {url} (없으면 PDF 내려받기 + Gmail 작성창)
  let clients = [];       // 배차표와 같은 업체 목록(자동완성)
  let places = [];        // 배차표에서 쓴 장소
  let filled = {}, lastKey = '';   // 목록에서 골라 채운 값 (업체를 바꾸면 이 값만 지움)
  const keyOf = s => (A.clientKey ? A.clientKey(s) : String(s || '').trim());
  let doc = null;         // 편집 중인 문서
  let dirty = false;

  // ---------- 서버 ----------
  async function loadAll() {
    if (DEMO) { docs = demoDocs(); return; }
    const [d, s, m] = await Promise.all([
      sb.from('biz_documents').select('*').order('doc_date', { ascending: false }).order('created_at', { ascending: false }).limit(500),
      sb.from('biz_settings').select('supplier,mail').eq('id', 1).maybeSingle(),
      sb.from('dispatch_masters').select('clients,places').eq('id', 1).maybeSingle(),
    ]);
    if (d.error) { toast('문서를 불러오지 못했습니다: ' + d.error.message); return; }
    docs = d.data || [];
    if (s.data && s.data.supplier) sup = { ...DEFAULT_SUP, ...s.data.supplier };
    mailCfg = (s.data && s.data.mail && s.data.mail.url) ? s.data.mail : null;
    clients = (m.data && m.data.clients) || []; places = (m.data && m.data.places) || [];
  }

  // ---------- 목록 ----------
  function renderList() {
    const term = $('dcSearch').value.trim();
    const list = docs.filter(d => !term || HFIND.has([d.client, d.client_dept, d.client_manager, d.client_phone, TYPES[d.type].name, d.doc_date, ...(d.items || []).map(it => it.dest)], term));
    $('dcRows').innerHTML = list.map(d => `
      <tr data-id="${d.id}">
        <td><span class="pill dt-${d.type}">${TYPES[d.type].name}</span>${calcOn(d) ? '<small>＋ 산출내역서</small>' : ''}${d.dispatched_at ? `<small class="dc-ok">✅ 배차표 ${d.dispatch_days || 1}일</small>` : ''}</td>
        <td class="nowrap">${esc(d.doc_date)}</td>
        <td><b>${esc(d.client || '(받는 곳 미입력)')}</b><small>${esc([d.client_dept, d.client_manager].filter(Boolean).join(' '))}</small></td>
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
    fileKey = ''; askSet = false; bizSet = false; openR = -1; doc = d; if (!Array.isArray(doc.items) || !doc.items.length) doc.items = [blankItem()];
    dirty = false;
    $('dcList').hidden = true; $('dcEdit').hidden = false;
    $('dc_client').value = doc.client || ''; $('dc_dept').value = doc.client_dept || ''; $('dc_manager').value = doc.client_manager || '';
    $('dc_phone').value = doc.client_phone || ''; $('dc_email').value = doc.client_email || ''; $('dc_date').value = doc.doc_date || todayISO(); $('dc_memo').value = doc.memo || '';
    filled = {}; lastKey = keyOf(doc.client);
    if (A.ensureClientOptions) A.ensureClientOptions().then(o => { clients = mergeClients(o, clients); paintBrief(); });
    $('dcDelete').hidden = !doc.id;
    $('dcFrom').hidden = !doc.quote_id;
    $('dcFrom').innerHTML = doc.quote_id ? '<span>견적 문의에서 만든 문서입니다. 저장한 뒤 문의로 돌아가면 <b>손님 화면에 올리기</b>를 할 수 있습니다. 이미 올린 견적서는 고쳐 저장하면 손님 화면도 바로 바뀝니다.</span><button type="button" class="a-btn" id="dcToQuote">← 견적 문의로</button>' : '';
    const ask = doc.quote_id && A.quoteList && A.quoteList().find(q => q.id === doc.quote_id);
    if (ask && ask.message) $('dcFrom').insertAdjacentHTML('beforeend', `<p class="dc-ask"><b>손님 요청사항</b> ${esc(ask.message)}</p>`);
    if ($('dcToQuote')) $('dcToQuote').addEventListener('click', () => { if (dirty && !confirm('저장하지 않은 내용이 있습니다. 견적 문의로 돌아갈까요?')) return; const id = doc.quote_id; dirty = false; doc = null; $('dcEdit').hidden = true; $('dcList').hidden = false; renderList(); A.openQuote(id); });
    $('dcNext').hidden = true;
    renderType(); renderItems(); renderCalc(); renderPreview(); paintBrief(); status(doc.id ? '저장됨 ✓' : '새 문서 — 아직 저장 전');
    window.scrollTo(0, 0);
  }
  function backToList() {
    if (dirty && !confirm('저장하지 않은 내용이 있습니다. 목록으로 돌아갈까요?')) return;
    doc = null; $('dcEdit').hidden = true; $('dcList').hidden = false; renderList();
  }
  $('dcBack').addEventListener('click', backToList);
  const status = (t, bad) => { $('dcStatus').textContent = t; $('dcStatus').classList.toggle('bad', !!bad); };
  const touch = () => { dirty = true; $('dcNext').hidden = true; status('고친 내용이 있습니다 — 저장을 눌러주세요', true); renderPreview(); };

  // ⑤ 계약되면: 견적서를 배차표에 한 번에 넣기 (admin-plan.js)
  function paintDeal() {
    const box = $('dcDealSet'); box.hidden = doc.type !== 'estimate' || !A.planDispatch; if (box.hidden) return;
    $('dcDeal').innerHTML = doc.dispatched_at
      ? `<p class="dc-dealt"><b>✅ 배차표에 들어 있습니다 · ${doc.dispatch_days || 1}일</b><br>날짜나 금액이 바뀌면 배차표에서 뺀 뒤 다시 넣어 주세요.</p><div class="dc-dealb"><button type="button" class="a-btn dp-big" data-deal="open">🚌 배차표 열기</button><button type="button" class="a-btn dp-big" data-deal="out">배차표에서 빼기</button></div>`
      : `<p class="dc-dealt">손님이 하기로 했으면 눌러 주세요. 운행하는 기간과 요일을 고르면 배차표에 한 번에 들어갑니다. 배차표에 들어가야 매출과 오늘 운행에 나옵니다.</p><button type="button" class="btn btn-primary q-btn" data-deal="in">🤝 계약됐어요 → 배차표에 넣기</button>`;
  }
  $('dcDeal').addEventListener('click', async e => {
    const b = e.target.closest('[data-deal]'); if (!b) return; const d = doc, keep = o => { Object.assign(d, o); const k = docs.find(x => x.id === d.id); if (k) Object.assign(k, o); if (doc === d) paintDeal(); };
    if (b.dataset.deal === 'in') { if (!(total(d) > 0) && !confirm('단가가 없습니다. 금액 없이 배차표에 넣을까요?')) return; if (dirty || !d.id) { if (!(await save())) return; } A.planDispatch(d, r => keep({ dispatched_at: new Date().toISOString(), dispatch_ref: r.ref, dispatch_days: r.days, dispatch_first: r.first })); }
    else if (b.dataset.deal === 'open') { let day = d.dispatch_first; if (!day && !DEMO) { const r = await sb.from('dispatch_sheets').select('sheet_date').contains('rows', JSON.stringify([{ ref: d.dispatch_ref }])).order('sheet_date'); const l = (r.data || []).map(x => x.sheet_date); day = l.find(x => x >= todayISO()) || l[l.length - 1]; } if (day) A.dispatchDate(day); A.openTab('dispatch'); }
    else { b.disabled = true; const r = await A.unplanDispatch(d); b.disabled = false; if (r) keep(r.left ? { dispatch_days: r.left } : { dispatched_at: null, dispatch_ref: null, dispatch_days: null, dispatch_first: null }); }
  });

  function renderType() {
    paintDeal(); paintBiz();
    $('dcTypes').innerHTML = ORDER.map(k => `<button type="button" class="dp-chip${doc.type === k ? ' on' : ''}" data-type="${k}">${TYPES[k].name}</button>`).join('');
    document.querySelectorAll('.dc-lastlabel').forEach(el => { el.textContent = TYPES[doc.type].last; });
  }
  $('dcTypes').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (!b) return; doc.type = b.dataset.type; renderType(); renderItems(); renderCalc(); touch(); });

  function renderItems() {
    $('dcItems').innerHTML = doc.items.map((it, i) => `
      <div class="dc-item" data-i="${i}">
        <div class="dc-item-head"><b>품목 ${i + 1}</b>
          <span><button type="button" class="a-btn sm" data-iact="dup">복제</button> <button type="button" class="a-btn sm danger" data-iact="del">삭제</button></span></div>
        <div class="dc-grid">
          <label>출발일 · 기간<div class="dc-date"><input data-f="d" value="${esc(it.d)}" placeholder="10/14, 1년" /><input type="date" class="dc-pick" aria-label="달력에서 고르기" /></div></label>
          <label>시간<input data-f="t" value="${esc(it.t)}" placeholder="7:30" /></label>
          <label class="wide">행선지 / 운행구간<input data-f="dest" value="${esc(it.dest)}" placeholder="예: 서울 → 평창 (왕복)" /></label>
          <label>차종<select data-f="car"><option value="">—</option>${[...new Set([...CARS, carName(it.car)].filter(Boolean))].map(c => `<option${c === carName(it.car) ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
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
  // 시간: 0830 · 830 · 8시 30분 · 오후 2시 → 08:30 · 14:00. 알아볼 수 없는 글(예: 미정)은 적은 그대로 둠
  function tidyTime(v) {
    const m = /^(오전|오후)?\s*(\d{1,2})\s*(?:[:.]\s*(\d{2})|시\s*(?:(\d{1,2})\s*분?|(반))?)$/.exec(v.trim()) || /^(오전|오후)?\s*(\d{1,2})(\d{2})$/.exec(v.trim());
    if (!m) return v;
    let h = +m[2]; const mm = m[5] ? 30 : +(m[3] || m[4] || 0);
    if (m[1] === '오후' && h < 12) h += 12; if (m[1] === '오전' && h === 12) h = 0;
    return h > 23 || mm > 59 ? v : `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  $('dcItems').addEventListener('change', e => {
    if (e.target.dataset.f === 't') { const v = tidyTime(e.target.value); if (v !== e.target.value) { e.target.value = v; e.target.dispatchEvent(new Event('input', { bubbles: true })); } return; }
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

  // ---------- 산출내역서: 금액이 어떻게 나왔는지 항목별로 보여 주는 둘째 장 (biz_documents.calc) ----------
  const CALC_ITEMS = ['차량 임차료', '유류비', '기사 인건비', '승차 도우미 인건비', '통행료', '주차비', '기사 식비', '기사 숙박비', '보험료', '차량 유지관리비'];
  $('dl-dc-calc').innerHTML = CALC_ITEMS.map(x => `<option value="${x}"></option>`).join('');
  const UNITS = ['대', '명', '일', '회', '개월', '박', 'km', 'L', '식', '시간'];
  const dec = v => { const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
  const won = n => Math.round(n + 1e-6);   // 원 단위 반올림 (그동안 낸 원가계산서와 같은 방식)
  const GROUPS = ['재료비', '노무비', '유류비', '복리후생비', '경비', '보험료'];
  const isFuel = r => /유류|연료|기름/.test(r.name || '');
  const unitsFor = r => isFuel(r) ? { u1: 'km', u2: '대', u3: '일' } : /감가상각|할부|보험|관리비|유지비|임대|기타경비/.test(r.name || '') ? { u1: '대', u2: '개월', u3: '회' } : /부담금|자동차세|지방세|공과금|검사/.test(r.name || '') ? { u1: '대', u2: '회', u3: '회' } : /급여|월급|기본급|수당|직접노무비/.test(r.name || '') ? { u1: '명', u2: '개월', u3: '회' } : /인건비|식비|숙박|도우미/.test(r.name || '') ? { u1: '명', u2: /숙박/.test(r.name) ? '박' : '일', u3: '회' } : { u1: '대', u2: '일', u3: '회' };   // 수량을 적기 전에만 단위를 골라 둠
  const blankRow = (name = '', g = '') => ({ g, name, how: '', lock: false, price: '', q1: '', u1: '대', q2: '', u2: '일', q3: '', u3: '회', div: '', note: '' });
  const blankCalc = () => ({ on: true, send: true, subject: '', title: '산출내역서', rows: [blankRow()], rates: [{ name: '일반관리비', pct: '', ex: '' }, { name: '이윤', pct: '', ex: '' }], vat: 'incl', cut: 0, adj: 0, note: '' });
  // 양식: 실제로 냈던 산출내역서의 항목 순서. 금액은 비워 두고 비율은 그 문서들에 쓴 5%·10%
  const FORMS = {
    school: { label: '학교·입찰 원가계산', make: () => ({ title: '원가계산서', vat: 'add', rates: [{ name: '일반관리비', pct: '5', ex: '' }, { name: '이윤', pct: '10', ex: '재료비' }],
      rows: [['재료비', '직접재료비'], ['재료비', '간접재료비'], ['노무비', '직접노무비 (기사)'], ['노무비', '간접노무비 (안전도우미)'], ['노무비', '안전도우미 식비'], ...['감가상각비', '연료비', '수리수선비', '환경개선부담금', '자동차세', '기타경비', '고용보험료', '산재보험료', '국민건강보험료', '노인장기요양보험료', '국민연금', '임금채권보장기금', '석면피해구제분담금', '지방세'].map(n => ['경비', n])] }) },
    shuttle: { label: '월·기간 셔틀', make: () => ({ title: '산출내역서', vat: 'add', rates: [{ name: '일반관리비', pct: '5', ex: '' }, { name: '이윤', pct: '10', ex: '' }],
      rows: [...['기본급', '시간외근무수당', '연차수당', '퇴직급여충당금'].map(n => ['노무비', n]), ...['국민연금', '건강보험', '장기요양보험', '고용보험', '산재보험'].map(n => ['복리후생비', n]), ...['자동차보험료', '공과금', '차량유지비', '감가상각비', '유류비'].map(n => ['경비', n])] }) },
    day: { label: '하루·단기 전세', make: () => ({ title: '산출내역서', vat: 'incl', rates: [], rows: ['차량 임차료', '유류비', '기사 인건비', '통행료', '주차비'].map(n => ['', n]) }) },
  };
  const SHORT = '부족 금액';
  const calcOn = d => !!(d.calc && d.calc.on && d.type !== 'receipt');
  const qtys = r => [[r.q1, r.u1], [r.q2, r.u2], [r.q3, r.u3]].filter(([q]) => String(q ?? '').trim() !== '');
  const rowAmt = r => won(qtys(r).reduce((s, [q]) => s * dec(q), num(r.price)) / (isFuel(r) && dec(r.div) ? dec(r.div) : 1));
  const formula = r => r.how ? r.how : num(r.price) && qtys(r).length ? [`${comma(num(r.price))}원`, ...qtys(r).map(([q, u], i) => `${dec(q).toLocaleString('ko-KR', { maximumFractionDigits: 3 })}${u || ''}${i === 0 && isFuel(r) && dec(r.div) ? ` ÷ ${dec(r.div)}km/L` : ''}`)].join(' × ') : '';
  // 견적서 품목이 전부 '별도'면 견적서 합계는 부가세를 뺀 금액이므로 공급가액끼리 비교
  const vatOut = d => { const xs = d.items.filter(it => num(it.price)); return xs.length > 0 && xs.every(it => it.note === '별도'); };
  function sums(d, c = d.calc) {
    const rows = c.rows.map(rowAmt), sub = rows.reduce((a, b) => a + b, 0);
    const gsum = {}; c.rows.forEach((r, i) => { if (r.g) gsum[r.g] = (gsum[r.g] || 0) + rows[i]; });
    let run = sub; const rates = c.rates.map(r => { const base = run - (gsum[r.ex] || 0), amt = won(run * dec(r.pct) / 100); run += amt; return { base, amt }; });
    const bySupply = c.vat === 'add' && vatOut(d), trim = n => (+c.cut ? Math.floor(n / +c.cut) * +c.cut : n) + (+c.adj || 0);
    let supply = run, vat = 0, sum = run, fix = 0, pre = bySupply;
    if (c.vat === 'add') {
      if (bySupply) { supply = trim(run); fix = supply - run; }
      vat = won(supply * .1); sum = supply + vat;
      if (!bySupply) {
        const t = trim(sum), S = Math.round(t / 1.1);
        if (t !== sum && S >= run && S + won(S * .1) === t) { fix = S - run; supply = S; vat = t - S; pre = true; }   // 부족 금액을 부가세 앞에 두어 공급가액·세액이 견적서와 같게
        else fix = t - sum;
        sum = t;
      }
    } else { sum = trim(run); fix = sum - run; supply = c.vat === 'incl' ? Math.round(sum / 1.1) : sum; vat = sum - supply; }
    return { rows, sub, gsum, rates, run, supply, vat, sum, fix, pre, bySupply, key: bySupply ? supply : sum };
  }
  const calcGap = d => sums(d).key - total(d);
  // 함께 보낼 때는 두 문서 금액이 같아야 함
  function calcBlock(d) {
    if (!calcOn(d) || !d.calc.send) return '';
    if (!sums(d).sub) return '산출내역서 항목의 금액이 비어 있습니다. 채우거나 ‘함께 보내기’를 꺼 주세요.';
    const g = calcGap(d), n = TYPES[d.type].name, f = sums(d).fix;
    if (g > 0 || f < 0) return `산출내역서의 계산 값이 ${n} 합계보다 ${comma(g > 0 ? g : -f)}원 높습니다. 합계를 넘으면 안 되니 단가를 내려 맞춰 주세요.`;
    return g ? `산출내역서가 ${n} 합계보다 ${comma(-g)}원 부족합니다. ‘부족 금액’을 넣거나 ‘함께 보내기’를 꺼 주세요.` : '';
  }
  const docName = d => TYPES[d.type].name + (calcOn(d) && d.calc.send ? `·${d.calc.title || '산출내역서'}` : '');

  const ASK = { 대: '몇 대', 명: '몇 명', 일: '며칠', 회: '몇 번', 개월: '몇 개월', 박: '몇 박', km: '거리 (km)', L: '몇 리터', 식: '몇 끼', 시간: '몇 시간' };
  let openR = -1;   // 펼쳐 둔 항목 (한 번에 하나)
  let fitShut = false;   // 기초금액 맞추기는 펼쳐 두고, 접으면 그대로 접어 둠
  let easyRow = null;   // 금액 맞추기에서 고른 항목
  const fitRows = c => c.rows.filter(r => !r.lock && (r.name || num(r.price)));
  const easyPick = c => { const xs = fitRows(c); return xs.includes(easyRow) ? easyRow : xs.find(r => /기타/.test(r.name)) || xs.find(r => num(r.price) && !qtys(r).length) || xs[0] || null; };
  function renderCalc() {
    const c = doc.calc, ok = doc.type !== 'receipt', on = calcOn(doc);
    $('dcCalcSet').hidden = !ok; $('dcCalcOn').checked = on; $('dcCalc').hidden = !on; $('dcCalcOnly').hidden = !on;
    if (!on) return;
    const past = docs.filter(d => d.id !== doc.id && d.calc && d.calc.on);
    const unit = (r, k) => `<select data-c="${k}" aria-label="단위">${[...new Set([...UNITS, r[k]].filter(Boolean))].map(u => `<option${u === r[k] ? ' selected' : ''}>${esc(u)}</option>`).join('')}</select>`;
    const qty = (r, n) => `<label><span data-ask>${ASK[r['u' + n]] || '수량'}</span><span class="dc-qty"><input data-c="q${n}" value="${esc(r['q' + n])}" inputmode="decimal" placeholder="—" />${unit(r, 'u' + n)}</span></label>`;
    $('dcCalc').innerHTML = `
      <div class="dc-calc-tools">
        <select id="dcCalcForm" aria-label="양식 고르기"><option value="">양식 고르기…</option>${Object.entries(FORMS).map(([k, f]) => `<option value="${k}">${f.label}</option>`).join('')}</select>
        <button type="button" class="a-btn" data-cact="fromitems">견적 품목으로 채우기</button>
        ${past.length ? `<select id="dcCalcPast" aria-label="지난 산출내역서 불러오기"><option value="">다른 업체 산출내역서 불러오기…</option>${past.slice(0, 60).map(d => `<option value="${d.id}">${esc(`${d.client || ''} · ${d.doc_date}`)}</option>`).join('')}</select>` : ''}
      </div>
      <label>문서 제목<select data-g="title">${['산출내역서', '원가계산서'].map(t => `<option${t === (c.title || '산출내역서') ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>무슨 운행인가요 <small>산출내역서 맨 위 ‘건명’ 줄에 적힙니다. 안 적으면 견적서의 운행구간이 적힙니다.</small><input data-g="subject" value="${esc(c.subject)}" placeholder="예: 2027년 통학버스 운행" /></label>
      <div class="dc-rows">${c.rows.map((r, i) => `
        <div class="dc-row${i === openR ? ' open' : ''}" data-r="${i}">
          <button type="button" class="dc-row-head" data-cact="toggle" aria-expanded="${i === openR}"><span class="dc-row-name">${r.g ? `<small>${esc(r.g)}</small>` : ''}<b>${esc(r.name) || '항목 이름 없음'}</b>${r.lock ? '<em>고정</em>' : ''}</span><span class="dc-row-how" data-form></span><b data-ramt></b></button>
          ${i === openR ? `<div class="dc-row-body">
          <div class="dc-grid">
            <label class="wide">항목 이름<input data-c="name" list="dl-dc-calc" value="${esc(r.name)}" placeholder="예: 차량 임차료" /></label>
            <label class="wide">구분<select data-c="g"><option value="">나누지 않음</option>${[...new Set([...GROUPS, r.g].filter(Boolean))].map(g => `<option${g === r.g ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
            <label class="wide">${isFuel(r) ? '기름값 (원/L) 또는 금액' : '단가 또는 금액 (원)'}<input data-c="price" value="${num(r.price) ? comma(num(r.price)) : ''}" inputmode="numeric" placeholder="0" /></label>
            ${isFuel(r) ? `<label class="wide">연비 (km/L)<input data-c="div" value="${esc(r.div)}" inputmode="decimal" placeholder="거리로 계산할 때만" /></label>` : ''}
          </div>
          <div class="dc-grid dc-g3">${qty(r, 1)}${qty(r, 2)}${qty(r, 3)}</div>
          <div class="dc-grid">
            <label class="wide">산출 근거 직접 쓰기<input data-c="how" value="${esc(r.how)}" placeholder="안 적으면 단가 × 수량이 저절로 적힙니다" /></label>
            <label class="wide">비고<input data-c="note" value="${esc(r.note)}" placeholder="예: 우등 28인승" /></label>
          </div>
          <label class="dc-send"><input type="checkbox" data-c="lock"${r.lock ? ' checked' : ''} /> <span>금액 고정 (공고에서 정한 보험료처럼 바꾸면 안 되는 금액)</span></label>
          <div class="dc-row-foot"><button type="button" class="a-btn sm" data-cact="up"${i ? '' : ' disabled'}>위로</button><button type="button" class="a-btn sm danger" data-cact="del">삭제</button>${i < c.rows.length - 1 ? '<button type="button" class="a-btn" data-cact="next">다음 항목 ›</button>' : ''}</div>
          </div>` : ''}
        </div>`).join('')}</div>
      <button type="button" class="a-btn dp-big" data-cact="add">＋ 항목 추가</button>
      <div class="dc-rates">
        ${c.rates.map((r, i) => `<div class="dc-rate" data-rate="${i}"><input data-t="name" value="${esc(r.name)}" aria-label="비율 항목 이름" /><span class="dc-pct"><input data-t="pct" value="${esc(r.pct)}" inputmode="decimal" placeholder="0" aria-label="${esc(r.name)} 비율" /> %</span><select data-t="ex" aria-label="${esc(r.name)} 계산 기준"><option value="">위 금액 전체</option>${[...new Set([...c.rows.map(x => x.g), r.ex].filter(Boolean))].map(g => `<option value="${esc(g)}"${g === r.ex ? ' selected' : ''}>${esc(g)} 빼고</option>`).join('')}</select><b data-rateamt></b><button type="button" class="a-btn sm" data-cact="delrate" aria-label="${esc(r.name)} 빼기">✕</button></div>`).join('')}
        <button type="button" class="a-btn sm" data-cact="addrate">＋ 비율 항목</button>
      </div>
      <div>
        <label>부가세<select data-g="vat"><option value="incl">합계에 포함 (나눠서 표시)</option><option value="add">10% 더하기 (별도)</option><option value="none">표시 안 함 · 면세</option></select></label>
      </div>
      <label>산출내역서 메모<textarea data-g="note" rows="2" placeholder="예: 운행일수는 학사일정에 따라 바뀔 수 있습니다">${esc(c.note)}</textarea></label>
      <div class="dc-match" id="dcMatch" role="status"></div>
      <details class="dc-fit"${fitShut ? '' : ' open'}><summary>공고 기초금액의 몇 %로 맞추기 (입찰용)</summary>
        <p>고른 항목의 단가(또는 금액)만 바꿔 합계를 넘지 않게 맞추고, 남는 돈은 ‘부족 금액’으로 적습니다. 나머지는 바뀌지 않고, ‘금액 고정’ 항목은 고를 수 없습니다.</p>
        <div class="dc-grid">
          <label class="wide">기준 금액 (원)<input id="dcFitAmt" inputmode="numeric" value="${total(doc) ? comma(total(doc)) : ''}" placeholder="예: 공고의 기초금액" /></label>
          <label>비율 (%)<input id="dcFitPct" inputmode="decimal" value="100" /></label>
          <label>조절할 항목<select id="dcFitRow"><option value="">고르세요</option>${c.rows.map((r, i) => r.lock ? '' : `<option value="${i}">${esc(r.name || `항목 ${i + 1}`)}</option>`).join('')}</select></label>
        </div>
        <button type="button" class="a-btn dp-big" data-cact="fit">이 금액에 맞추기</button>
      </details>
      <label class="dc-send"><input type="checkbox" data-g="send"${c.send ? ' checked' : ''} /> <span><b>견적서와 함께 보내기</b> 인쇄·PDF·이메일에 둘째 장으로 붙습니다. 끄면 저장만 됩니다.</span></label>`;
    $('dcCalc').querySelector('[data-g="vat"]').value = c.vat;
    paintCalc();
  }
  function paintCalc() {
    if (!calcOn(doc)) return;
    const s = sums(doc), g = s.key - total(doc), t = TYPES[doc.type].name;
    $('dcCalc').querySelectorAll('[data-r]').forEach((el, i) => { el.querySelector('[data-form]').textContent = formula(doc.calc.rows[i]); el.querySelector('[data-ramt]').textContent = comma(s.rows[i]) + '원'; });
    $('dcCalc').querySelectorAll('[data-rate]').forEach((el, i) => { el.querySelector('[data-rateamt]').textContent = comma(s.rates[i].amt) + '원'; });
    const busy = document.activeElement && document.activeElement.id === 'dcEasyRow'; if (busy) return;
    const m = $('dcMatch'), T0 = total(doc), er = easyPick(doc.calc); m.className = 'dc-match ' + (!s.sub ? '' : g ? 'bad' : 'ok');
    m.innerHTML = `<div><span>산출 ${s.bySupply ? '공급가액' : '합계'}</span><b>${comma(s.key)}원</b></div><div><span>${t} 합계</span><b>${comma(total(doc))}원</b></div>
      <p>${!s.sub ? '항목의 단가와 수량을 넣으면 자동으로 계산됩니다.' : g > 0 ? `계산 값이 합계보다 ${comma(g)}원 높습니다. 넘으면 안 됩니다.` : g ? `부족 금액 ${comma(-g)}원` : `✓ 두 금액이 같습니다.${s.fix ? ` (부족 금액 ${comma(s.fix)}원 포함${s.pre && !s.bySupply ? ', 부가세 전' : ''})` : ''}`}</p>${!s.sub || !g ? '' : T0 ? `${g < 0 ? `<button type="button" class="btn btn-primary dc-easybtn" data-cact="short">단가는 그대로 두고 부족 금액으로 적기</button>` : ''}<label class="dc-easy">${g < 0 ? '또는 단가를 올려서 맞출 항목' : '단가를 내릴 항목'}<select id="dcEasyRow">${fitRows(doc.calc).map(r => `<option value="${doc.calc.rows.indexOf(r)}"${r === er ? ' selected' : ''}>${esc(r.name || '이름 없는 항목')}</option>`).join('')}</select></label>
      <button type="button" class="${g < 0 ? 'a-btn' : 'btn btn-primary'} dc-easybtn" data-cact="easyfit">${g < 0 ? '이 항목 단가를 올려 맞추기' : `단가를 내려 ${comma(T0)}원에 맞추기`}</button>
      <button type="button" class="dc-alt" data-cact="toprice">반대로, ${t} 금액을 ${comma(s.key)}원으로 바꾸기</button>` : `<button type="button" class="btn btn-primary dc-easybtn" data-cact="toprice">산출 금액 ${comma(s.key)}원을 ${t}에 넣기</button>`}`;
  }
  $('dcCalc').addEventListener('toggle', e => { if (e.target.isConnected && e.target.classList.contains('dc-fit')) fitShut = !e.target.open; }, true);
  $('dcCalcOn').addEventListener('change', e => {
    if (e.target.checked) { if (doc.calc) doc.calc.on = true; else { doc.calc = blankCalc(); openR = 0; } } else if (doc.calc) doc.calc.on = false;
    renderCalc(); touch();
  });
  $('dcCalc').addEventListener('input', e => {
    const el = e.target, c = doc.calc, r = el.closest('[data-r]'), k = el.closest('[data-rate]');
    if (r && el.dataset.c) { c.rows[+r.dataset.r][el.dataset.c] = el.type === 'checkbox' ? el.checked : el.value; c.adj = 0; }
    else if (k && el.dataset.t) { c.rates[+k.dataset.rate][el.dataset.t] = el.value; c.adj = 0; }
    else if (el.dataset.g) { const g = el.dataset.g; c[g] = g === 'send' ? el.checked : g === 'cut' ? +el.value : el.value; if (g === 'vat' || g === 'cut') c.adj = 0; }
    else return;
    touch();
  });
  $('dcCalc').addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'dcEasyRow') { easyRow = doc.calc.rows[+el.value]; el.blur(); paintCalc(); return; }
    if (/^u[123]$/.test(el.dataset.c || '')) { const a = el.closest('label').querySelector('[data-ask]'); if (a) a.textContent = ASK[el.value] || '수량'; }
    if (el.dataset.c === 'price' || el.id === 'dcFitAmt') el.value = num(el.value) ? comma(num(el.value)) : '';
    if (el.dataset.c === 'name') { const r = doc.calc.rows[+el.closest('[data-r]').dataset.r]; if (![r.q1, r.q2, r.q3].some(Boolean)) Object.assign(r, unitsFor(r)); }
    if (['name', 'g', 'lock'].includes(el.dataset.c)) renderCalc();   // 유류비면 연비 칸이 나오고, 구분·조절할 항목 목록도 바뀜
    if (el.id === 'dcCalcForm' && el.value) {
      const f = FORMS[el.value]; el.value = '';
      if (doc.calc.rows.some(r => num(r.price)) && !confirm('지금 적은 산출 항목이 빈 양식으로 바뀝니다. 계속할까요?')) return;
      const m = f.make(); doc.calc = { ...blankCalc(), ...m, subject: doc.calc.subject, send: doc.calc.send, rows: m.rows.map(([g, n]) => { const r = blankRow(n, g); return { ...r, ...unitsFor(r) }; }) };
      openR = 0; renderCalc(); touch(); toast(`${f.label} 양식을 넣었습니다. 필요 없는 항목은 비워 두면 문서에 나오지 않습니다.`);
    }
    if (el.id === 'dcCalcPast' && el.value) {
      const src = docs.find(d => d.id === el.value); el.value = '';
      if (doc.calc.rows.some(r => num(r.price)) && !confirm('지금 적은 산출 항목이 지난 내용으로 바뀝니다. 불러올까요?')) return;
      doc.calc = { ...JSON.parse(JSON.stringify(src.calc)), on: true, adj: 0 }; openR = -1; renderCalc(); touch(); toast('지난 산출내역서를 불러왔습니다. 단가와 수량을 확인해 주세요.');
    }
  });
  $('dcCalc').addEventListener('click', e => {
    const b = e.target.closest('[data-cact]'); if (!b) return;
    const c = doc.calc, i = b.closest('[data-r]') ? +b.closest('[data-r]').dataset.r : -1, act = b.dataset.cact;
    if (act === 'toggle' || act === 'next') { openR = act === 'next' ? i + 1 : openR === i ? -1 : i; renderCalc(); if (openR >= 0) { const el = $('dcCalc').querySelector('.dc-row.open'); if (act === 'next') el.scrollIntoView({ block: 'center' }); el.querySelector('[data-c="price"]').focus({ preventScroll: true }); } return; }
    if (act === 'add') { c.rows.push(blankRow('', (c.rows[c.rows.length - 1] || {}).g)); openR = c.rows.length - 1; }
    else if (act === 'del') { if (c.rows.length > 1) c.rows.splice(i, 1); else c.rows[0] = blankRow(); openR = -1; c.adj = 0; }
    else if (act === 'up') { c.rows.splice(i - 1, 0, c.rows.splice(i, 1)[0]); openR = i - 1; }
    else if (act === 'addrate') c.rates.push({ name: '', pct: '', ex: '' });
    else if (act === 'delrate') { c.rates.splice(+b.closest('[data-rate]').dataset.rate, 1); c.adj = 0; }
    else if (act === 'fromitems') {
      const xs = doc.items.filter(it => it.dest || num(it.price)); if (!xs.length) { toast('위의 품목을 먼저 적어 주세요.'); return; }
      if (c.rows.some(r => num(r.price)) && !confirm('지금 적은 산출 항목이 견적 품목으로 바뀝니다. 계속할까요?')) return;
      c.rows = xs.map(it => ({ ...blankRow('차량 임차료'), price: it.price, q1: it.qty || '1', note: [carName(it.car), it.d].filter(Boolean).join(' · ') })); openR = -1; c.adj = 0;
    } else if (act === 'toprice') { if (total(doc) && !confirm(`${TYPES[doc.type].name} 금액이 ${comma(total(doc))}원에서 ${comma(sums(doc).key)}원으로 바뀝니다. 바꿀까요?`)) return; toPrice(); return; }
    else if (act === 'short') { const g = calcGap(doc); if (g < 0) c.adj = (+c.adj || 0) - g; }
    else if (act === 'easyfit') { const er = easyPick(c); if (!fit(er, total(doc))) return; easyRow = er; }
    else if (act === 'fit') { if (!fit($('dcFitRow').value === '' ? null : c.rows[+$('dcFitRow').value], won(num($('dcFitAmt').value) * dec($('dcFitPct').value) / 100))) return; }
    renderCalc(); touch();
    if (act === 'add') $('dcCalc').querySelector('.dc-rows').lastElementChild.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
  // 산출 금액 → 견적서 첫 품목의 단가. 나누어떨어지지 않으면 단가는 내리고 남는 돈은 '부족 금액' 품목으로
  function toPrice() {
    const xs = doc.items.filter(it => (it.dest || it.d || num(it.price)) && it.dest !== SHORT), it = xs[0], n = it ? num(it.qty) || 1 : 0;
    if (!it) { toast('위의 품목을 먼저 적어 주세요.'); return; }
    const rest = sums(doc).key - xs.slice(1).reduce((s, x) => s + lineAmt(x), 0), p = Math.floor(rest / n), left = rest - p * n;
    if (p < 1) { toast('다른 품목 금액이 산출 금액보다 큽니다. 품목 단가를 먼저 확인해 주세요.'); return; }
    it.qty = String(n); it.price = String(p);
    doc.items = [it, ...(left ? [{ ...blankItem(), dest: SHORT, qty: '1', price: String(left), note: it.note }] : []), ...xs.slice(1)];
    renderItems(); renderCalc(); touch(); toast(left ? `단가 ${comma(p)}원, 부족 금액 ${comma(left)}원으로 넣었습니다.` : '견적서 단가에 넣었습니다.');
  }
  // 고른 항목의 단가를 목표를 넘지 않는 가장 큰 값으로 맞추고, 남는 돈은 '부족 금액'으로 보여 줌 (대표님 규칙 12/30: 초과는 안 됨)
  function fit(r, goal) {
    const c = doc.calc;
    if (!goal) { toast('기준 금액을 적어 주세요.'); return false; }
    if (!r) { toast('어느 항목으로 맞출지 골라 주세요.'); return false; }
    if (rowAmt({ ...r, price: '1000000' }) <= 0) { toast('조절할 항목의 수량이 0입니다. 수량을 먼저 확인해 주세요.'); return false; }
    const old = { price: r.price, cut: c.cut, adj: c.adj }; c.cut = 0; c.adj = 0;
    const at = p => { r.price = String(p); return sums(doc).key; };
    if (at(0) > goal) { Object.assign(r, { price: old.price }); c.cut = old.cut; c.adj = old.adj; toast('다른 항목만으로도 목표 금액을 넘습니다. 조절할 항목을 바꾸거나 다른 단가를 낮춰 주세요.'); return false; }
    let lo = 0, hi = goal; while (at(hi) <= goal) hi *= 2;
    while (lo < hi - 1) { const m = Math.floor((lo + hi) / 2); if (at(m) <= goal) lo = m; else hi = m; }
    if (!lo) { r.price = old.price; c.cut = old.cut; c.adj = old.adj; toast('이 항목은 수량이 많아 1원만 올려도 넘습니다. 다른 항목을 골라 주세요.'); return false; }
    c.adj = goal - at(lo);
    toast(`${r.name || '고른 항목'} ${qtys(r).length ? '단가를' : '금액을'} ${comma(num(old.price))}원에서 ${comma(lo)}원으로 바꿨습니다.${c.adj ? ` 부족 금액은 ${comma(c.adj)}원입니다.` : ' 합계와 딱 맞습니다.'}`);
    return true;
  }

  // 받는 곳 · 날짜 · 메모
  [['dc_client', 'client'], ['dc_dept', 'client_dept'], ['dc_manager', 'client_manager'], ['dc_phone', 'client_phone'], ['dc_email', 'client_email'], ['dc_date', 'doc_date'], ['dc_memo', 'memo']].forEach(([id, f]) =>
    $(id).addEventListener('input', e => { doc[f] = e.target.value; touch(); }));
  $('dc_phone').addEventListener('change', e => { e.target.value = fmtPhone(e.target.value); doc.client_phone = e.target.value; renderPreview(); });
  $('dc_client').addEventListener('change', e => {
    const c = clients.find(x => x.name === e.target.value.trim()); if (!c) return; lastKey = keyOf(c.name);
    if (c.manager && !$('dc_manager').value) { $('dc_manager').value = c.manager; doc.client_manager = c.manager; if (c.dept && !$('dc_dept').value) $('dc_dept').value = doc.client_dept = c.dept; }
    if (c.phone && !$('dc_phone').value) { $('dc_phone').value = fmtPhone(c.phone); doc.client_phone = $('dc_phone').value; }
    if (c.email && !$('dc_email').value) { $('dc_email').value = c.email; doc.client_email = c.email; }
    renderPreview();
  });

  // ---------- 초성으로 찾아 채우기: 업체·담당자·연락처·이메일(한 명을 고르면 네 칸 모두) · 행선지 ----------
  function fill(p) {
    const k = keyOf(p.name), other = lastKey && lastKey !== k && !doc.quote_id;   // 다른 업체로 바꾸면 앞 업체의 연락처가 남지 않게
    doc.client = $('dc_client').value = p.name;
    [['client_dept', 'dc_dept', 'dept'], ['client_manager', 'dc_manager', 'manager'], ['client_phone', 'dc_phone', 'phone'], ['client_email', 'dc_email', 'email']].forEach(([f, id, x]) => {
      const v = p[x] || ''; if (v || other || $(id).value === filled[f]) doc[f] = $(id).value = v; filled[f] = v; });
    lastKey = k; touch(); paintBrief();
  }
  const extraPeople = () => [...docs.filter(d => !doc || d.id !== doc.id).map(d => ({ name: d.client, dept: d.client_dept, manager: d.client_manager, phone: d.client_phone, email: d.client_email })), ...clients];
  [['#dc_client', 'name'], ['#dc_manager', 'manager'], ['#dc_phone', 'phone'], ['#dc_email', 'email']].forEach(([s, f]) =>
    HFIND.use(s, el => (doc && A.peopleOptions ? A.peopleOptions(f, f === 'name' ? '' : doc.client, extraPeople(), fill, el) : [])));
  HFIND.use('#dcItems [data-f="dest"]', el => {
    if (!doc) return []; const k = keyOf(doc.client), seen = new Set(), q = el.value.trim(), day = s => (s ? `${s.slice(0, 4)}년 ${+s.slice(5, 7)}월` : '');
    const xs = [...docs.filter(d => d.id !== doc.id).flatMap(d => (d.items || []).filter(it => it.dest && it.dest !== SHORT).map(it => ({ name: d.client || '', dest: it.dest, date: d.doc_date, car: it.car, price: num(it.price) }))), ...(A.clientTrips ? A.clientTrips() : [])]
      .map(x => ({ ...x, own: !!k && keyOf(x.name) === k })).sort((a, b) => b.own - a.own || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const out = xs.filter(x => (x.own || q) && !seen.has(x.dest) && seen.add(x.dest)).map(x => ({ v: x.dest, sub: [x.own ? '이 업체' : x.name, day(x.date), x.car, x.price ? comma(x.price) + '원' : ''].filter(Boolean).join(' · '), keys: [x.dest] }));
    return q ? [...out, ...places.filter(p => !seen.has(p)).map(p => ({ v: p, sub: '배차표에서 쓴 곳', keys: [p] }))] : out;
  });

  // ---------- 이 업체와의 지난 일: 지난 서류 그대로 가져오기 · 마지막 메일 ----------
  let briefKey = '', briefTimer = 0;
  const pastOf = () => { const k = A.clientKey ? A.clientKey(doc.client) : ''; return k.length < 2 ? [] : docs.filter(d => d.id !== doc.id && A.clientKey(d.client) === k); };
  const longD = s => `${+s.slice(0, 4)}년 ${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일`;
  // 받은 서류와 '메일에 서류 요청 문구 넣기' (직접 켜고 끄면 그대로 둠)
  let fileKey = '', askSet = false;
  async function paintFiles(cid, force) {
    const F = A.files, person = doc && doc.quote_id && A.quoteList && (A.quoteList().find(q => q.id === doc.quote_id) || {}).org_name === null; if (!F) return;
    const key = doc ? '|' + cid : ''; if (key === fileKey && !force) return; if (key !== fileKey && fileKey.length > 1) askSet = false; fileKey = key;
    $('dcFiles').hidden = !cid; F.section($('dcFiles'), { clientId: cid, compact: true });
    $('dcAskBox').hidden = !doc; if (!doc) return;
    const a = person ? { on: false, why: '개인 손님입니다.' } : await F.ask(cid).catch(() => ({ on: false, why: '서류를 받았는지 확인하지 못했습니다.' })); if (fileKey !== key) return;
    if (!askSet) $('dcAsk').checked = a.on;
    $('dcAskWhy').textContent = a.why;
  }
  $('dcAsk').addEventListener('change', () => { askSet = true; });
  // 우리 사업자등록증 첨부: 견적서는 처음부터 켜 두고, 다른 문서는 필요할 때 켬
  let bizSet = false;
  async function paintBiz() {
    if (!bizSet) $('dcBiz').checked = doc.type === 'estimate';
    const ok = A.companyBizReady ? await A.companyBizReady().catch(() => false) : false; $('dcBizBox').hidden = !ok;
  }
  $('dcBiz').addEventListener('change', () => { bizSet = true; });
  document.addEventListener('admin:company-docs', () => { if (doc) paintBiz(); });
  document.addEventListener('admin:files-changed', () => { if (doc) paintFiles(fileKey.slice(1), true); });
  function paintBrief() {
    const el = $('dcBrief'), xs = doc ? pastOf() : [], est = xs.filter(d => d.type === 'estimate'), last = est[0] || xs[0], c = doc && clients.find(x => A.clientKey && A.clientKey(x.name) === A.clientKey(doc.client));
    const cid = (c && c.id) || (last && last.client_id) || (doc && doc.client_id) || '';
    paintFiles(doc ? cid : '');
    if (!doc || (!last && !cid)) { el.hidden = true; el.innerHTML = ''; briefKey = ''; return; }
    el.hidden = false;
    const old = $('dcBriefMail'), key = cid + '|' + (last ? last.id : ''); if (key === briefKey && old) return;   // 같은 업체면 다시 그리지 않음
    briefKey = key;
    el.innerHTML = `${last ? `<p><b>지난번 ${TYPES[last.type].name}</b> ${longD(last.doc_date)} · ${comma(last.total)}원${calcOn(last) ? ' · 산출내역서 있음' : ''}</p>
      <button type="button" class="btn btn-primary" data-past="${last.id}">지난번 서류 그대로 가져오기</button>` : ''}${xs.length > 1 ? `<label>다른 날짜 서류에서 가져오기<select id="dcPastSel"><option value="">고르세요</option>${xs.slice(0, 40).map(d => `<option value="${d.id}">${esc(`${longD(d.doc_date)} ${TYPES[d.type].name} ${comma(d.total)}원`)}</option>`).join('')}</select></label>` : ''}
      <div id="dcBriefMail"></div>`;
    if (cid && A.clientMailLine) A.clientMailLine(cid).then(h => { const m = $('dcBriefMail'); if (m && briefKey === key) m.innerHTML = h; });
  }
  function usePast(id) {
    const src = docs.find(d => d.id === id); if (!src) return;
    if ((total(doc) || doc.items.some(it => it.dest)) && !confirm('지금 적은 품목과 산출내역서가 지난번 내용으로 바뀝니다. 가져올까요?')) return;
    const c = JSON.parse(JSON.stringify(src)), now = doc.items[0] || {};
    doc.items = c.items && c.items.length ? c.items : [blankItem()];
    // 견적 문의에서 만드는 중이면 손님이 적은 기간·시간·메모는 그대로 둠
    if (doc.quote_id && now.d) { const d0 = doc.items[0].d; doc.items.forEach(i => { if (i.d === d0) { i.d = now.d; if (now.t) i.t = now.t; } }); }
    doc.memo = doc.quote_id ? [...new Set([doc.memo, c.memo].filter(Boolean))].join('\n') : c.memo || ''; doc.calc = c.calc || null;
    [['client_dept', 'dc_dept'], ['client_manager', 'dc_manager'], ['client_phone', 'dc_phone'], ['client_email', 'dc_email']].forEach(([f, i]) => { if (!String(doc[f] || '').trim() && c[f]) { doc[f] = c[f]; $(i).value = c[f]; } });
    $('dc_memo').value = doc.memo; openR = -1; easyRow = null; renderItems(); renderCalc(); touch();
    const has = /20\d\d년/.test(JSON.stringify([doc.items, doc.memo, doc.calc]));
    toast(has ? '지난번 서류를 가져왔습니다. 연도와 날짜, 바뀐 금액만 고치고 저장하세요.' : '지난번 서류를 가져왔습니다. 날짜와 바뀐 금액만 고치고 저장하세요.');
  }
  $('dcBrief').addEventListener('click', e => { const b = e.target.closest('[data-past]'); if (b) usePast(b.dataset.past); });
  $('dcBrief').addEventListener('change', e => { if (e.target.id === 'dcPastSel' && e.target.value) { const v = e.target.value; e.target.value = ''; usePast(v); } });
  $('dc_client').addEventListener('input', () => { clearTimeout(briefTimer); briefTimer = setTimeout(() => { if (doc) paintBrief(); }, 250); });

  // 고치는 줄이 오른쪽 미리보기에서도 보이게
  function followRow(sel) {
    const p = $('dcPaper'), el = p.querySelector(sel); p.querySelectorAll('.dc-hl').forEach(x => x.classList.remove('dc-hl')); if (!el) return;
    el.classList.add('dc-hl'); if (p.scrollHeight > p.clientHeight + 4) { const a = el.getBoundingClientRect(), b = p.getBoundingClientRect(); if (a.top < b.top + 40 || a.bottom > b.bottom - 40) p.scrollTop += (a.top - b.top - b.height / 2) / (p.currentCSSZoom || 1); }
  }
  const followNow = () => { const a = document.activeElement, r = a && a.closest('#dcCalc [data-r]'), it = a && a.closest('.dc-item'); followRow(r ? `[data-pr="${r.dataset.r}"]` : it ? `[data-pi="${it.dataset.i}"]` : 'none'); };
  ['dcItems', 'dcCalc'].forEach(id => $(id).addEventListener('focusin', followNow));

  // ---------- 문서 모양 (미리보기 · 인쇄 공용) ----------
  const curDoc = () => doc;
  function headHTML(doc, title, intro, sum) {
    const supRow = (k, v) => `<tr><td style="border-bottom:1px solid #e0e0e0;background:#f6f7f9;font-weight:700;padding:5px 8px;white-space:nowrap;width:66px;">${k}</td><td style="border-bottom:1px solid #e0e0e0;padding:5px 8px;">${v}</td></tr>`;
    // 인감은 상호명 바로 오른쪽(간격 8px)에 붙임 — 칸이 좁아도 줄바꿈되지 않게, 위아래로 살짝 겹쳐 줄 높이는 그대로
    const seal = sup.stamp ? `<img src="${sup.stamp}" alt="인감" style="height:48px;width:48px;margin:-14px 0 -14px 8px;vertical-align:middle;flex:0 0 auto;">` : '';
    return `
      <div style="text-align:center;font-size:32px;font-weight:900;letter-spacing:14px;padding-left:14px;border-bottom:3px solid #111;padding-bottom:10px;margin-bottom:6px;">${esc(title)}</div>
      <table style="width:100%;border-collapse:collapse;border:1.5px solid #333;margin-top:14px;"><tr>
        <td style="width:44%;vertical-align:top;border-right:1.5px solid #333;padding:12px 14px;">
          <div style="font-size:20px;font-weight:800;border-bottom:1px solid #bbb;padding-bottom:8px;">${esc(doc.client) || '&nbsp;'} <span style="font-size:15px;font-weight:600;color:#555;">귀하</span></div>
          ${doc.client_dept ? `<div style="font-size:13px;color:#333;margin-top:6px;">부서(현장): ${esc(doc.client_dept)}</div>` : ''}
          ${doc.client_manager ? `<div style="font-size:13px;color:#333;margin-top:${doc.client_dept ? 4 : 6}px;">담당자: ${esc(doc.client_manager)}</div>` : ''}
          ${doc.client_phone ? `<div style="font-size:13px;color:#333;margin-top:4px;">연락처: ${esc(fmtPhone(doc.client_phone))}</div>` : ''}
          <div style="font-size:14px;color:#333;margin-top:6px;">${dateK(doc.doc_date)}</div>
          <div style="font-size:15px;font-weight:700;margin-top:6px;">${esc(intro)}</div>
          <div style="margin-top:14px;background:#f1f4fa;border:1px solid #c9d3e6;border-radius:6px;padding:9px 11px;">
            <table style="width:100%;border-collapse:collapse;"><tr>
              <td style="font-weight:800;">합계금액</td>
              <td style="text-align:right;font-weight:800;font-size:20px;">₩ ${comma(sum)}</td>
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
        </td></tr></table>`;
  }
  function docHTML(doc = curDoc()) {
    const t = TYPES[doc.type], tot = total(doc);
    const bd = '1px solid #999', C = 'text-align:center;', L = 'text-align:left;', R = 'text-align:right;';
    const th = x => `<th style="border:${bd};padding:6px;background:#eef1f6;font-weight:800;color:#223;font-size:13px;">${x}</th>`;
    const td = (x, st) => `<td style="border:${bd};padding:6px;font-size:13px;${st || C}">${x}</td>`;
    const rows = doc.items.filter(it => it.dest || it.d || num(it.price)).map((it, i) =>
      `<tr data-pi="${doc.items.indexOf(it)}">${td(i + 1)}${td(esc(it.d))}${td(esc(it.t))}${td(esc(it.dest), L)}${td(esc(carName(it.car)))}${td(esc(it.qty))}${td(num(it.price) ? comma(num(it.price)) : '', R)}${td(lineAmt(it) ? comma(lineAmt(it)) : '', R)}${td(esc(it.note))}</tr>`).join('')
      || `<tr><td colspan="9" style="border:${bd};padding:14px;color:#999;text-align:center;">품목을 입력하세요</td></tr>`;
    return `
    <div style="max-width:820px;margin:0 auto;color:#111;font-size:14px;font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;">
      ${headHTML(doc, t.title, t.intro, tot)}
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
  function calcHTML(doc = curDoc()) {
    const c = doc.calc, s = sums(doc), bd = '1px solid #999', bg = 'background:#f1f4fa;font-weight:800;';
    const live = c.rows.map((r, i) => ({ r, a: s.rows[i] })).filter(x => x.a || x.r.how), grouped = live.some(x => x.r.g), N = grouped ? 5 : 4;
    const th = (x, w) => `<th style="border:${bd};padding:7px 6px;background:#eef1f6;font-weight:800;color:#223;font-size:13px;${w ? `width:${w};` : ''}">${x}</th>`;
    const td = (x, st, at = '') => `<td${at} style="border:${bd};padding:7px 8px;font-size:13px;${st || ''}">${x}</td>`;
    const R = 'text-align:right;white-space:nowrap;', C = 'text-align:center;', two = grouped ? ' colspan="2"' : '';
    const row = ({ r, a }, lead = '') => `<tr data-pr="${c.rows.indexOf(r)}">${lead}${td(esc(r.name), C)}${td(esc(formula(r)))}${td(comma(a), R)}${td(esc(r.note), C)}</tr>`;
    const line = (k, how, a, st = '') => `<tr>${td(k, C + st, two)}${td(how, st)}${td(comma(a), R + st)}${td('', st)}</tr>`;
    // 같은 구분끼리 모아 소계를 붙임
    const items = !grouped ? live.map(x => row(x)).join('') : [...new Set(live.map(x => x.r.g || ''))].map(g => {
      const xs = live.filter(x => (x.r.g || '') === g);
      return xs.map((x, i) => row(x, i ? '' : td(esc(g || '기타'), C + 'font-weight:700;', ` rowspan="${xs.length + 1}"`))).join('') + `<tr>${td('소계', C + 'background:#f7f8fb;font-weight:700;')}${td('', 'background:#f7f8fb;')}${td(comma(xs.reduce((n, x) => n + x.a, 0)), R + 'background:#f7f8fb;font-weight:700;')}${td('', 'background:#f7f8fb;')}</tr>`;
    }).join('');
    const rates = c.rates.map((r, i) => ({ r, x: s.rates[i] })).filter(x => dec(x.r.pct));
    const subject = c.subject || [...new Set(doc.items.map(it => it.dest).filter(Boolean))].join(', ');
    const fixRow = s.fix ? line(s.fix > 0 ? SHORT : '끝자리 조정', s.fix > 0 ? '합계에 맞추고 남은 금액' : '', s.fix) : '';
    const body = (items || `<tr><td colspan="${N}" style="border:${bd};padding:14px;color:#999;text-align:center;">산출 항목을 입력하세요</td></tr>`)
      + (rates.length || (grouped && c.vat === 'add') ? line('계', '위 항목의 합', s.sub, bg) : '')
      + rates.map(({ r, x }) => line(esc(r.name || '비율 항목'), `${comma(x.base)}원 × ${dec(r.pct)}%${s.gsum[r.ex] ? ` (${esc(r.ex)} 제외)` : ''}`, x.amt)).join('')
      + (c.vat === 'add' ? (s.pre ? fixRow : '') + line(c.title === '원가계산서' ? '총원가 (공급가액)' : '공급가액', '', s.supply, bg) + line('부가가치세', `${comma(s.supply)}원 × 10%`, s.vat) + (s.pre ? '' : fixRow) : fixRow);
    return `
    <div style="max-width:820px;margin:0 auto;color:#111;font-size:14px;font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;">
      ${headHTML(doc, (c.title || '산출내역서').split('').join(' '), '아래와 같이 산출하였습니다.', s.sum)}
      ${subject ? `<div style="border:1.5px solid #333;border-top:none;padding:9px 14px;font-size:14px;"><b>건명</b>&nbsp;&nbsp;${esc(subject)}</div>` : ''}
      <table style="width:100%;border-collapse:collapse;border:1.5px solid #333;border-top:none;">
        <thead><tr>${grouped ? th('구분', '12%') : ''}${th('항목', grouped ? '20%' : '24%')}${th('산출 근거')}${th('금액 (원)', '17%')}${th('비고', grouped ? '16%' : '20%')}</tr></thead>
        <tbody>${body}</tbody>
        <tfoot><tr>${td('합&nbsp;&nbsp;&nbsp;계', C + bg + 'font-size:15px;', two)}${td(c.vat === 'incl' && s.sum ? `공급가액 ${comma(s.supply)}원 + 부가세 ${comma(s.vat)}원` : c.vat === 'add' ? '부가세 포함' : '', bg)}${td(comma(s.sum), R + bg + 'font-size:15px;')}${td('', bg)}</tr></tfoot>
      </table>
      ${c.note ? `<div style="border:1.5px solid #333;border-top:none;padding:10px 14px;font-size:13.5px;white-space:pre-wrap;line-height:1.7;">${esc(c.note)}</div>` : ''}
    </div>`;
  }
  // 함께 보낼 장들 (견적서 + 산출내역서)
  const pagesOf = d => [docHTML(d), ...(calcOn(d) && d.calc.send ? [calcHTML(d)] : [])];
  async function pdfOf(pages) { const H = window.HRECEIPT, out = []; for (const p of pages) out.push(H.onPaper(await H.shot(p, 760, 2.6), false, 1, 44)); return H.toPdf(out); }
  function renderPreview() {
    $('dcPaper').innerHTML = docHTML() + (calcOn(doc) ? `<div class="dc-page2">${doc.calc.send ? '둘째 장 (함께 보냄)' : '산출내역서 (저장만 하고 보내지 않음)'}</div>` + calcHTML() : '');
    paintCalc(); followNow();
  }

  // ---------- 저장 · 인쇄 · 복제 · 삭제 ----------
  async function save() {
    const em = (doc.client_email || '').trim(); if (em && !/^[^\s@,]+@[^\s@,]+\.[a-zA-Z]{2,}$/.test(em)) { toast('이메일 주소를 다시 확인해 주세요. 예: name@school.go.kr'); $('dc_email').focus(); return false; }
    if (!doc.client.trim()) { toast('받는 곳(업체)을 입력해 주세요.'); $('dc_client').focus(); return false; }
    const rec = { type: doc.type, doc_date: doc.doc_date || todayISO(), client: doc.client.trim(), client_dept: (doc.client_dept || '').trim() || null, client_manager: (doc.client_manager || '').trim() || null,
      client_phone: fmtPhone(doc.client_phone) || null, client_email: (doc.client_email || '').trim() || null, mail_thread: doc.mail_thread || null, items: doc.items, memo: (doc.memo || '').trim() || null, total: total(doc), quote_id: doc.quote_id || null, client_id: doc.client_id || null, calc: doc.calc || null };
    if (DEMO) { dirty = false; status('미리보기 — 실제로 저장되지 않습니다'); return true; }
    status('저장 중…');
    // 거래처에 연결 (없으면 새로 만들고 담당자도 추가)
    if (A.ensureClient) rec.client_id = (await A.ensureClient(rec.client, rec.client_manager, rec.client_phone, rec.client_email, rec.client_dept)) || rec.client_id;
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
    else { doc.type = 'estimate'; renderType(); renderItems(); renderCalc(); touch(); if (await save()) paintNext(); }
  });

  // ---------- 이메일로 보내기: 받는 사람·제목·본문·PDF를 채운 Gmail 초안. 발송은 사람이 직접 누름 ----------
  const OUR_MAIL = 'hongiktour@gmail.com';
  function mailText(d, q, ask, biz) {
    const t = docName(d), it = d.items.filter(i => i.dest || num(i.price)), mg = (d.client_manager || '').trim(), dp = (d.client_dept || '').trim(), who = [d.client, dp, /(실|팀|부|과|처|국|센터|담당)$/.test(mg) ? mg.replace(/ ?담당$/, '') + ' 담당자' : mg || '담당자'].filter(Boolean).join(' ');
    const oneDay = s => /^\d{1,2}\/\d{1,2}(\s*~\s*\d{1,2}\/\d{1,2})?(, |$)/.test(s);
    const uniq = f => [...new Set(it.map(f).filter(Boolean))].join(', ');
    const cars = it.map(i => [carName(i.car), i.qty ? `${i.qty}대` : ''].filter(Boolean).join(' ')).filter(Boolean).join(', ');
    return {
      subject: `[홍익관광복지재단] ${d.client} ${t}${uniq(i => i.d) ? ` (${uniq(i => i.d)}${oneDay(uniq(i => i.d)) ? ' 운행' : ''})` : ''}`,
      body: [`${who}님, 안녕하세요.`, '홍익관광복지재단입니다.', '', d.type === 'estimate' ? `문의해 주신 운행의 ${and(['견적서', calcOn(d) && d.calc.send ? d.calc.title || '산출내역서' : '', biz ? '사업자등록증' : ''])} 첨부해 보내 드립니다.` : `${and([t, biz ? '사업자등록증' : ''])} 첨부해 보내 드립니다.`, '',
        uniq(i => i.d) ? `■ ${oneDay(uniq(i => i.d)) ? '운행일' : '운행 기간'}: ${uniq(i => i.d)}` : '', uniq(i => i.dest) ? `■ 구간: ${uniq(i => i.dest)}` : '', cars ? `■ 차량: ${cars}` : '', `■ 합계: ${comma(total(d))}원`,
        q && q.ref_code ? `■ 접수번호: ${q.ref_code}` : '', '',
        d.type === 'estimate' ? '내용을 확인하시고 진행 여부를 알려 주시면 차량을 준비하겠습니다.\n일정이나 인원이 바뀌었거나 궁금하신 점이 있으시면 이 메일에 회신하시거나 02-3141-8500으로 연락 주세요.' : '궁금하신 점이 있으시면 이 메일에 회신하시거나 02-3141-8500으로 연락 주세요.',
        ...(ask ? ['', ask] : []), '', '감사합니다.', '', '홍익관광복지재단 드림', '대표전화 02-3141-8500', OUR_MAIL].filter((l, i, a) => l || a[i - 1]).join('\n'),
    };
  }
  // ['견적서', '산출내역서', '사업자등록증'] → "견적서, 산출내역서와 사업자등록증을"
  const tail = (w, a, b) => w + ((w.charCodeAt(w.length - 1) - 0xAC00) % 28 ? a : b);
  function and(list) { const x = list.filter(Boolean), last = tail(x.pop(), '을', '를'); return x.length ? `${tail(x.join(', '), '과', '와')} ${last}` : last; }
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
  async function mailDoc(d) {
    if (!(total(d) > 0)) { toast('단가가 없습니다. 단가를 넣고 저장한 뒤 보내 주세요.'); return; }
    const bad = calcBlock(d); if (bad) { toast(bad); return; }
    if (!d.client_email && !d.quote_id && !confirm('받는 사람 이메일이 비어 있습니다.\n\n취소를 누르고 ① 받는 곳의 이메일 칸을 채우면 자동으로 들어갑니다. 이대로 진행하면 Gmail에서 주소를 직접 넣어야 합니다. 이대로 진행할까요?')) { if (doc === d) $('dc_email').focus(); return; }
    return sendPdf(async () => {
      let q = null, ask = '';
      // 요청 문구: 직접 누르지 않았으면 보내는 순간의 서류 상태로 정함
      if (A.files) { const a = await A.files.ask(d.client_id).catch(() => ({ on: false })), on = doc === d && askSet ? $('dcAsk').checked : a.on; if (on) ask = A.files.askText(a.card); }
      if (d.quote_id && !DEMO) { const r = await sb.from('quote_requests').select('email,ref_code').eq('id', d.quote_id).maybeSingle(); q = r.data; }
      let biz = null;
      if (doc === d && !$('dcEdit').hidden ? $('dcBiz').checked : d.type === 'estimate') {
        try { biz = A.companyBiz ? await A.companyBiz() : null; } catch (e) { throw Object.assign(new Error('biz'), { say: '우리 사업자등록증을 불러오지 못해 메일을 만들지 않았습니다. 잠시 후 다시 눌러 주세요.' }); }
      }
      const blob = await pdfOf(pagesOf(d));
      if (ask) A.files.asked(d.client_id);   // 다음 메일에는 저절로 넣지 않음
      return { blob, extra: biz ? [biz] : [], ...mailText(d, q, ask, !!biz), to: d.client_email || (q && q.email) || '', filename: `홍익관광복지재단 ${docName(d)} ${d.client} ${d.doc_date}.pdf`.replace(/[\\/:*?"<>|]/g, ' ') };
    });
  }
  // PDF를 붙인 Gmail 초안 열기 (견적서·청구서, 차량 사진이 같이 씀). make()가 { blob, to, subject, body, filename, extra: [{ blob, filename }] }을 돌려줌
  const saveFile = f => { const a = document.createElement('a'); a.href = URL.createObjectURL(f.blob); a.download = f.filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  async function sendPdf(make) {
    // 새 창은 버튼을 누른 순간에 열어야 막히지 않음 → 먼저 열고 준비가 끝나면 Gmail로 보냄
    const w = window.open('', '_blank');
    if (w) { w.document.title = '메일 준비 중'; w.document.body.style.cssText = 'font:600 18px sans-serif;padding:48px;color:#0F1B33'; w.document.body.textContent = 'Gmail에 메일을 준비하는 중입니다…'; }
    const go = url => { if (w && !w.closed) { w.opener = null; w.location.href = url; } else toast('새 창이 막혔습니다. 주소창 오른쪽에서 팝업을 허용하고 다시 눌러 주세요.'); };
    let m;
    try {
      if (!started && !DEMO) await start();   // 견적서 탭을 아직 안 열었으면 Gmail 연결 정보부터 읽음
      m = await make();
    } catch (e) { if (w) w.close(); toast(e.say || 'PDF를 만들지 못했습니다. 잠시 후 다시 눌러 주세요.'); return; }
    const { blob, to, subject, body, filename, extra = [] } = m, files = [{ blob, filename }, ...extra];
    const user = encodeURIComponent(OUR_MAIL);
    let why = '';
    if (mailCfg && mailCfg.url && !DEMO) {
      try {
        // text/plain: Apps Script는 사전 확인(preflight) 요청을 받지 못하므로 단순 요청으로 보냄
        // 로그인 증표를 함께 보내 스크립트가 관리자인지 확인함
        const { data: { session } } = await sb.auth.getSession();
        const r = await (await fetch(mailCfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ session: session.access_token, to, subject, body, filename, pdf: await b64(blob), more: await Promise.all(extra.map(async x => ({ name: x.filename, type: x.blob.type, data: await b64(x.blob) }))) }) })).json();
        if (!r.ok) throw new Error(r.error);
        const short = extra.length && r.files !== files.length; if (short) extra.forEach(saveFile);
        go(`https://mail.google.com/mail/u/?authuser=${user}#drafts?compose=${encodeURIComponent(r.id)}`);
        toast(short ? '견적서만 첨부되었습니다. 내려받은 사업자등록증을 Gmail 창에 직접 넣어 주세요.' : to ? 'Gmail에 메일을 준비했습니다. 확인하고 발송을 눌러 주세요.' : 'Gmail에 메일을 준비했습니다. 받는 사람 주소가 비어 있으니 Gmail에서 넣어 주세요.');
        return;
      } catch (e) { console.warn('메일 초안', e); why = /너무 많이|too many/i.test(e.message) ? '오늘은 Gmail에 자동으로 첨부할 수 있는 하루 한도를 다 썼습니다.' : 'Gmail에 자동으로 첨부하지 못했습니다.'; }
    }
    for (const [i, f] of files.entries()) { if (i) await new Promise(r => setTimeout(r, 400)); saveFile(f); }   // 여러 개를 한꺼번에 내려받으면 브라우저가 빠뜨릴 수 있어 조금씩 띄움
    const url = `https://mail.google.com/mail/?authuser=${user}&view=cm&fs=1&tf=cm&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    if (!why || !w || w.closed) { go(url); if (why) toast(`${why} 파일 ${files.length}개를 내려받았으니 Gmail 창에 직접 넣어 주세요.`); return; }
    // 자동 첨부가 안 된 때: 바로 Gmail로 넘기지 않고, 파일을 직접 넣어야 한다고 먼저 알려 줌
    const el = (t, css, text) => { const x = w.document.createElement(t); x.style.cssText = css; x.textContent = text; w.document.body.append(x); return x; };
    w.document.title = '첨부 파일을 직접 넣어 주세요'; w.document.body.textContent = ''; w.document.body.style.cssText = 'max-width:680px;margin:0 auto;padding:48px 24px;font:500 19px/1.7 "Malgun Gothic",sans-serif;color:#0F1B33;word-break:keep-all';
    el('h1', 'margin:0 0 12px;font-size:28px', '첨부 파일을 직접 넣어 주세요'); el('p', 'margin:0 0 20px', `${why} 대신 ${files.length > 1 ? `파일 ${files.length}개를` : '파일을'} 이 컴퓨터의 다운로드 폴더에 내려받았습니다.`);
    el('p', 'margin:0 0 24px;padding:16px 18px;border-radius:12px;background:#FFF4DC;font-weight:700;overflow-wrap:anywhere;white-space:pre-line', files.map(f => `📎 ${f.filename}`).join('\n'));
    el('p', 'margin:0', '1. 아래 버튼을 누르면 받는 사람과 내용이 채워진 메일이 열립니다.'); el('p', 'margin:0 0 28px', '2. 내려받은 파일을 메일 창에 끌어다 놓고, 첨부된 것을 확인한 뒤 보내세요.');
    const b = el('a', 'display:inline-block;padding:16px 30px;border-radius:999px;background:#1D46C2;color:#fff;font-weight:800;text-decoration:none', 'Gmail 열기'); b.href = url; b.rel = 'noreferrer';
  }
  A.sendPdf = sendPdf;
  $('dcMail').addEventListener('click', async () => { if (dirty || !doc.id) { if (!(await save())) return; paintNext(); } mailDoc(doc); });
  A.mailDocById = async id => {
    if (!started) { toast('준비하는 중입니다. 잠시 후 다시 눌러 주세요.'); await start(); }
    const d = docs.find(x => x.id === id); if (d) mailDoc(d); else toast('문서를 찾지 못했습니다.');
  };
  A.mailReady = () => !!mailCfg;
  $('dcPrint').addEventListener('click', async () => {
    const bad = calcBlock(doc); if (bad) { toast(bad); return; }
    if (dirty || !doc.id) { if (!(await save())) return; }
    printPages(pagesOf(doc));
  });
  const printPages = pages => { $('dcPrintSheet').innerHTML = pages.map((p, i) => `<div${i ? ' style="break-before:page"' : ''}>${p}</div>`).join(''); document.body.classList.add('print-doc'); window.print(); };
  $('dcCalcOnly').addEventListener('click', async () => { const o = total(doc) ? calcGap(doc) : 0; if (o > 0) { toast(`계산 값이 합계보다 ${comma(o)}원 높습니다. 단가를 내려 맞춘 뒤 인쇄해 주세요.`); return; } if (dirty || !doc.id) { if (!(await save())) return; } printPages([calcHTML()]); });
  window.addEventListener('afterprint', () => document.body.classList.remove('print-doc'));
  $('dcCopy').addEventListener('change', e => {
    const type = e.target.value; e.target.value = ''; if (!type) return;
    if (dirty && !confirm('지금 문서의 고친 내용은 저장되지 않습니다. 복제할까요?')) return;
    const c = JSON.parse(JSON.stringify(doc)); c.id = null; c.type = type; c.doc_date = todayISO(); c.mail_thread = null; ['dispatched_at', 'dispatch_ref', 'dispatch_days', 'dispatch_first'].forEach(k => delete c[k]); delete c.created_at; delete c.updated_at;
    openDoc(c); touch(); toast(`${TYPES[type].name}(으)로 복제했습니다. 확인 후 저장하세요.`);
  });
  $('dcDelete').addEventListener('click', async () => {
    if (doc.dispatched_at) { toast('배차표에 들어 있는 견적서입니다. 먼저 ⑤에서 배차표에서 빼 주세요.'); return; }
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
    d.client = q.org_name || q.contact_name || ''; d.client_dept = q.org_name ? q.org_dept || '' : ''; d.client_manager = q.org_name ? q.contact_name || '' : ''; d.client_phone = fmtPhone(q.phone); d.client_email = String(q.email || '').trim(); d.mail_thread = q.mail_thread || null; d.quote_id = q.id; d.client_id = q.client_id || null;
    const car = q.vehicle_type === '휠체어 리프트' ? '리프트 버스' : carName(q.vehicle_type);
    const route = `${q.origin} → ${q.destination}${q.trip_type === '왕복' ? ' (왕복)' : q.trip_type === '편도' ? ' (편도)' : ''}`;
    const far = q.return_date && q.return_date.slice(0, 4) !== String(q.depart_date).slice(0, 4), yd = s => s.split('-').map(Number).join('.');   // 해가 바뀌면 연도까지
    const when = far ? `${yd(q.depart_date)}~${yd(q.return_date)}` : md(q.depart_date) + (q.return_date && q.return_date !== q.depart_date ? `~${md(q.return_date)}` : '');
    d.items = [{ d: when, t: ct.depart || q.depart_time || '', dest: route, car, qty: String(q.vehicle_count || 1), price: '', note: '포함' }];
    const mix = /^우등 (\d+)대 \+ 대형 (\d+)대$/.exec(q.vehicle_type || '');
    if (mix) d.items = [['우등', mix[1]], ['대형', mix[2]]].map(([c, n]) => ({ ...d.items[0], car: c, qty: n }));
    d.memo = [q.passengers ? `탑승 인원 ${q.passengers}명` : '', window.HRECEIPT.aids(q), rt.regular ? `${rt.regular.days} ${rt.regular.mode}` : '', cf.waypoints_text || q.waypoints ? `경유: ${cf.waypoints_text || q.waypoints}` : '', ct.arrive ? `목적지 ${ct.arrive} 도착` : '', ct.ret || q.return_time ? `돌아오는 편 ${ct.ret || q.return_time} 출발` : '', cf.return_waypoints_text || rt.return_waypoints_text ? `돌아오는 경유: ${cf.return_waypoints_text || rt.return_waypoints_text}` : '', q.route && q.route.return_destination_text ? `돌아오는 도착지: ${q.route.return_destination_text}` : '', ct.ret_arrive ? `돌아오는 편 ${ct.ret_arrive} 도착` : ''].filter(Boolean).join(' · ');
    return d;
  }

  // ---------- 시작 ----------
  let started = false;
  async function start() { started = true; if (A.paintCompany) A.paintCompany(); await loadAll(); renderList(); }
  A.loadDocs = () => started ? loadAll() : start();
  document.addEventListener('admin:tab', async e => {
    if (e.detail !== 'docs') return;
    if (!started) await start();
    if (pendingClient) { const { c, type } = pendingClient; pendingClient = null; const d = blankDoc(type); Object.assign(d, { client: c.name, client_dept: c.dept || '', client_manager: c.manager || '', client_phone: c.phone || '', client_email: c.email || '', mail_thread: c.thread || null, client_id: c.id || null }); openDoc(d); touch(); if (!c.name) $('dc_client').focus(); toast(c.name ? `${c.name} — ${TYPES[type].name}를 채워 주세요.` : '메일 보낸 분의 이름과 이메일을 넣었습니다. 업체 이름부터 적어 주세요.'); }
    if (pendingDocId) { const d = docs.find(x => x.id === pendingDocId); pendingDocId = null; if (d) openDoc(JSON.parse(JSON.stringify(d))); else toast('문서를 찾지 못했습니다.'); }
    if (pendingQuote) { const q = pendingQuote; pendingQuote = null; openDoc(docFromQuote(q)); touch(); toast('견적 문의 내용으로 견적서를 채웠습니다. 단가를 입력하고 저장하세요.'); }
  });

  function demoDocs() {
    return [
      { id: 'd1', type: 'estimate', doc_date: todayISO(), client: '(예시) 한빛테크', client_manager: '김민지', client_phone: '010-1234-5678', total: 2400000, memo: '탑승 인원 86명',
        calc: { ...blankCalc(), rows: [{ ...blankRow('차량 임차료'), price: '700000', q1: '2', q2: '1', u2: '회', note: '우등 28인승' }, { ...blankRow('기사 인건비'), price: '180000', q1: '2', u1: '명', q2: '2' }, { ...blankRow('기사 숙박비'), price: '70000', q1: '2', u1: '명', q2: '1', u2: '박' }, { ...blankRow('통행료'), price: '70000', q1: '2' }] },
        items: [{ d: '10/21~10/22', t: '08:00', dest: '서울 강남구 본사 → 강원 평창 리조트 (왕복)', car: '우등', qty: '2', price: '1200000', note: '포함' }] },
      { id: 'd2', type: 'invoice', doc_date: todayISO(), client: '(예시) 파주정밀', client_manager: '박서준', client_phone: '010-9876-5432', total: 3300000, memo: '10월 통근 셔틀',
        items: [{ d: '10/1~10/31', t: '07:20', dest: '일산 대화역 → 파주 LCD 산업단지', car: '대형', qty: '2', price: '1650000', note: '포함' }] },
    ];
  }
})();
