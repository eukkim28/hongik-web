// 홍익관광 관리자 — 차량·기사 › 정비 내역 (날짜 · 정비업체 · 정비내역 · 금액 · 주행거리 · 기사 확인)
// 따로 장부를 두지 않고 운행일지(vehicle_logs)의 정비·수리(repair)·타이어(tire) 기록을 그대로 쓴다 → 비용·이익에 한 번만 계산됨.
// memo = 정비내역, shop = 정비업체, driver = 확인하는 기사, confirmed_on = 기사가 확인한 날(없으면 확인 전)
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A, $ = id => document.getElementById(id);
  const KINDS = [['repair', '🔧 정비·수리'], ['tire', '⚙️ 타이어']], isFix = k => k === 'repair' || k === 'tire';
  const ITEMS = ['엔진오일', '부동액', '제네레타', '세루모터', '경유 휠타', '배터리', '디스크', '드라이휠타', '라이닝 전', '라이닝 후', '프리 히터', '라바 휠타', '구리스', '미션오일', '데후 오일'];
  // 정비내역은 memo 한 칸에 "엔진오일 (10W-40 20리터), 배터리, 직접 쓴 내용"으로 저장. 다시 열 때 항목은 버튼, 괄호 안은 상세 내용, 나머지는 기타 칸으로 나눔
  const cut = m => { const out = []; let d = 0, s = ''; for (const ch of String(m || '')) { if (ch === '(') d++; if (ch === ')' && d) d--; if (ch === ' ' && !d && s.endsWith(',')) { out.push(s.slice(0, -1)); s = ''; } else s += ch; } return [...out, s].map(x => x.trim()).filter(Boolean); };
  const splitMemo = m => { const on = new Map(), rest = []; cut(m).forEach(x => { const r = x.match(/^([^(]+?)\s*(?:\((.*)\))?$/), k = r ? r[1].replace(/ (교환|교체)$/, '') : '', det = (r && r[2]) || '', ks = k === '라이닝 전/후' ? ['라이닝 전', '라이닝 후'] : [k];
    if (ks.every(q => ITEMS.includes(q) && !on.has(q))) ks.forEach(q => on.set(q, det)); else rest.push(x); }); return { on, rest: rest.join(', ') }; };
  const oneLine = s => String(s || '').replace(/\s*\n+\s*/g, ', ').trim();
  const detail = s => { const v = oneLine(s); let d = 0; for (const ch of v) { if (ch === '(') d++; if (ch === ')') d--; if (d < 0) break; } return d ? v.replace(/[()]/g, ' ').replace(/ {2,}/g, ' ').trim() : v; };   // 짝이 안 맞는 괄호는 뺌
  const joinMemo = (on, rest) => { const x = '라이닝 전', y = '라이닝 후', both = on.has(x) && on.has(y) && on.get(x) === on.get(y), w = (n, d) => (d ? `${n} (${d})` : n);
    return [...ITEMS.filter(i => on.has(i) && !(both && i === y)).map(i => w(both && i === x ? '라이닝 전/후' : i, on.get(i))), rest].filter(Boolean).join(', '); };
  let dets = {};   // 항목별로 적은 상세 내용 (버튼을 껐다 켜도 남아 있음)
  const pad = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, today = () => ymd(new Date());
  const addD = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const digits = v => String(v ?? '').replace(/\D/g, ''), won = n => Number(n || 0).toLocaleString('ko-KR'), dot = s => s.replace(/-/g, '.');
  const garage = () => (A.garage ? A.garage() : { vehicles: [], drivers: [] });
  const CARD_NOTE = '정비 내역에 적어 뺐습니다';
  let list = [], edit = null, bus = '', year = today().slice(0, 4), only = '';
  const COLS = 'id,log_date,vehicle_short_no,driver,kind,amount,odometer,memo,shop,confirmed_on,created_at';
  const sort = () => list.sort((a, b) => b.log_date.localeCompare(a.log_date) || String(b.created_at || '').localeCompare(String(a.created_at || '')));

  let demoDone = false;
  A.loadFixes = async () => {
    if (DEMO) { if (!demoDone) { demoDone = true; const t = today(); list = [
      { id: 'f1', log_date: addD(t, -3), vehicle_short_no: '3061', driver: '박재원', kind: 'repair', amount: 420000, odometer: 353980, shop: '(예시) 고양대형공업사', memo: '라이닝 전/후, 디스크', confirmed_on: addD(t, -3) },
      { id: 'f2', log_date: addD(t, -9), vehicle_short_no: '7573', driver: '황영환', kind: 'tire', amount: 1240000, odometer: 410200, shop: '(예시) 덕양타이어', memo: '뒤 타이어 4본 교체', confirmed_on: null },
      { id: 'f3', log_date: addD(t, -40), vehicle_short_no: '3061', driver: '박재원', kind: 'repair', amount: 185000, odometer: 351200, shop: '(예시) 고양대형공업사', memo: '엔진오일 (10W-40, 20리터), 경유 휠타', confirmed_on: addD(t, -39) }]; } return sort(); }
    try { list = await A.allRows(() => sb.from('vehicle_logs').select(COLS).in('kind', ['repair', 'tire']).order('log_date', { ascending: false }).order('id')); sort(); }
    catch (e) { toast('정비 내역을 불러오지 못했습니다: ' + (e.message || e)); }
    return list;
  };

  // ---------- 목록 ----------
  const miss = '<span class="fx-miss">미입력</span>';
  const okCell = l => (l.confirmed_on ? `<span class="pill st-won">✅ ${esc(l.driver || '기사')} 확인</span><small>${dot(l.confirmed_on)}</small>`
    : `<button type="button" class="a-btn fx-ok" data-fxok="${l.id}">확인 전 · 눌러서 확인</button><small>${l.driver ? esc(l.driver) + ' 기사' : '기사 미정'}</small>`);
  const shown = () => list.filter(l => (!year || l.log_date.startsWith(year)) && (!bus || l.vehicle_short_no === bus) && (!only || !l.confirmed_on));
  const table = (rows, noBus) => `<table class="a-table dp-table fx-table"><thead><tr><th>날짜</th>${noBus ? '' : '<th>버스</th>'}<th>정비업체</th><th>정비내역</th><th>금액</th><th>주행거리</th><th>기사 확인</th></tr></thead><tbody>${rows.map(l => `
    <tr data-fx="${l.id}"><td data-l="날짜" class="nowrap"><b>${dot(l.log_date)}</b></td>${noBus ? '' : `<td data-l="버스"><b>${l.vehicle_short_no ? esc(l.vehicle_short_no) : miss}</b></td>`}
      <td data-l="정비업체">${l.shop ? esc(l.shop) : miss}</td><td data-l="정비내역" class="fx-memo">${l.memo ? esc(l.memo) : miss}${l.kind === 'tire' ? '<small>타이어</small>' : ''}</td>
      <td data-l="금액" class="nowrap money"><b>${won(l.amount)}원</b></td><td data-l="주행거리" class="nowrap">${l.odometer ? won(l.odometer) + 'km' : miss}</td><td data-l="기사 확인">${okCell(l)}</td></tr>`).join('')}</tbody></table>`;
  A.renderFix = () => {
    const vs = garage().vehicles.filter(v => v.active || list.some(l => l.vehicle_short_no === v.short_no)), ys = [...new Set([today().slice(0, 4), ...list.map(l => l.log_date.slice(0, 4))])].sort().reverse();
    $('fxBus').innerHTML = '<option value="">전체 버스</option>' + vs.map(v => `<option value="${esc(v.short_no)}"${v.short_no === bus ? ' selected' : ''}>${esc(v.short_no)} · ${esc(v.vtype)}</option>`).join('');
    $('fxYear').innerHTML = ys.map(y => `<option value="${y}"${y === year ? ' selected' : ''}>${y}년</option>`).join('') + `<option value=""${year ? '' : ' selected'}>전체 기간</option>`;
    $('fxWait').classList.toggle('on', !!only); $('fxWait').setAttribute('aria-pressed', !!only);
    const base = list.filter(l => (!year || l.log_date.startsWith(year)) && (!bus || l.vehicle_short_no === bus)), sum = base.reduce((a, l) => a + Number(l.amount || 0), 0), wait = base.filter(l => !l.confirmed_on).length;
    const by = {}; base.forEach(l => { if (l.vehicle_short_no) by[l.vehicle_short_no] = (by[l.vehicle_short_no] || 0) + Number(l.amount || 0); }); const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    const card = (t, v, s) => `<div class="kpi"><span>${t}</span><strong>${v}</strong><div class="kpi-sub"><small>${s}</small></div></div>`, label = year ? `${year}년` : '전체 기간';
    $('gaCards').hidden = !base.length;
    $('gaCards').innerHTML = card('정비비 합계', `${won(sum)}원`, `${label}${bus ? ` · ${esc(bus)}` : ''}`) + card('정비 건수', `${base.length}건`, base.length ? `한 건 평균 ${won(Math.round(sum / base.length))}원` : '')
      + card('기사 확인 전', wait ? `<b class="bad">${wait}건</b>` : '0건', wait ? '확인을 받아 주세요' : '모두 확인했습니다') + (bus ? '' : card('정비비가 가장 많은 버스', top && top[1] ? esc(top[0]) : '-', top && top[1] ? `${won(top[1])}원` : ''));
    const rows = shown();
    $('gaList').innerHTML = rows.length ? table(rows) : `<div class="dp-empty"><p><b>${only ? '기사 확인을 기다리는 정비가 없습니다.' : '적어 둔 정비 내역이 없습니다.'}</b></p>${only ? '' : '<p>＋ 정비 내역 넣기를 눌러 날짜, 정비업체, 정비내역, 금액, 주행거리를 적으세요.</p>'}</div>`;
    $('gaFoot').textContent = '줄을 누르면 고칠 수 있습니다 · 여기에 적은 정비비는 운행일지와 대시보드 비용·이익에 자동으로 들어갑니다';
  };
  // 버스 프로필 안의 정비 내역
  A.fixSection = no => { const xs = list.filter(l => l.vehicle_short_no === no), sum = xs.reduce((a, l) => a + Number(l.amount || 0), 0);
    return `<section class="gp-sec"><h3>🔧 정비 내역 <small>${xs.length ? `전체 ${xs.length}건 · ${won(sum)}원` : ''}</small><span class="fx-add">${xs.length ? `<button type="button" class="a-btn" data-fxprint="${esc(no)}">🖨️ 표로 출력</button>` : ''}<button type="button" class="a-btn" data-fxadd="${esc(no)}">＋ 정비 내역 넣기</button></span></h3>
      ${xs.length ? `<div class="a-table-wrap">${table(xs.slice(0, 5), true)}</div>${xs.length > 5 ? `<button type="button" class="a-btn" data-fxall="${esc(no)}">전체 ${xs.length}건 보기</button>` : ''}` : '<p class="muted">적어 둔 정비 내역이 없습니다.</p>'}</section>`; };

  // ---------- 입력 창 ----------
  const lastOdo = (no, date, id) => list.filter(l => l.vehicle_short_no === no && l.odometer && l.id !== id && l.log_date <= date).sort((a, b) => b.log_date.localeCompare(a.log_date) || b.odometer - a.odometer)[0];
  function draw(r) {
    const g = garage(), mm = splitMemo(r.memo); dets = Object.fromEntries(mm.on); const shops = [...new Set([...(A.vendorNames ? A.vendorNames() : []), ...list.map(l => l.shop).filter(Boolean)])], ok = !!r.confirmed_on;
    $('fxTitle').textContent = edit ? '정비 내역 고치기' : '정비 내역 넣기';
    $('fxBody').innerHTML = `
      <fieldset class="dp-set"><legend>① 버스 · 날짜</legend><div class="dp-two">
        <label>버스<select id="fx_bus"><option value="">골라 주세요</option>${g.vehicles.map(v => `<option value="${esc(v.short_no)}"${v.short_no === r.vehicle_short_no ? ' selected' : ''}>${esc(v.short_no)} · ${esc(v.vtype)}</option>`).join('')}</select></label>
        <label>정비한 날짜<input id="fx_date" type="date" value="${esc(r.log_date)}" max="${today()}" /></label></div></fieldset>
      <fieldset class="dp-set"><legend>② 정비 내용</legend>
        <label>정비업체<input id="fx_shop" value="${esc(r.shop || '')}" list="dl-fx-shops" maxlength="60" placeholder="예: ○○공업사" autocomplete="off" /></label><datalist id="dl-fx-shops">${shops.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
        <div class="dp-lab">정비내역 <small>한 것을 모두 누르세요. 다시 누르면 빠집니다. 누르면 아래에 상세 내용 칸이 나옵니다</small><div class="fx-items" id="fxItems">${ITEMS.map(q => `<button type="button" class="fx-item${mm.on.has(q) ? ' on' : ''}" data-fxq="${q}" aria-pressed="${mm.on.has(q)}">${q}</button>`).join('')}<button type="button" class="fx-item etc${mm.rest ? ' on' : ''}" data-fxetc aria-pressed="${!!mm.rest}">✏️ 기타 (직접 작성)</button></div></div>
        <div class="fx-dets" id="fxDets" hidden></div>
        <label id="fxEtcBox"${mm.rest ? '' : ' hidden'}>기타 내용<textarea id="fx_etc" rows="2" maxlength="400" placeholder="예: 뒤 타이어 4본 교체, 리프트 점검">${esc(mm.rest)}</textarea></label>
        <p class="fx-sel" id="fxSel" aria-live="polite"></p>
        <div class="dp-two"><label>금액 (원)<input id="fx_amount" value="${r.amount || r.amount === 0 ? won(r.amount) : ''}" inputmode="numeric" placeholder="무상 수리면 0" /></label>
          <label>주행거리 (km)<input id="fx_odo" value="${r.odometer ? won(r.odometer) : ''}" inputmode="numeric" placeholder="예: 352,410" /></label></div>
        <p class="e-hint" id="fxOdoHint"></p>
        <div class="dp-lab">비용 항목 <small>대시보드에서 나뉘는 기준입니다</small><div class="dp-chips" data-fxg="kind">${KINDS.map(([k, n]) => `<button type="button" class="dp-chip${r.kind === k ? ' on' : ''}" data-val="${k}">${n}</button>`).join('')}</div></div></fieldset>
      <fieldset class="dp-set"><legend>③ 기사 확인</legend>
        <label>확인할 기사<input id="fx_driver" value="${esc(r.driver || '')}" list="dl-fx-drivers" placeholder="이름" autocomplete="off" /></label><datalist id="dl-fx-drivers">${g.drivers.filter(d => d.active).map(d => `<option value="${esc(d.name)}"></option>`).join('')}</datalist>
        <div class="dp-chips fx-conf" data-fxg="ok"><button type="button" class="dp-chip${ok ? '' : ' on'}" data-val="">확인 전</button><button type="button" class="dp-chip${ok ? ' on' : ''}" data-val="1">✅ 기사 확인함</button></div>
        <label id="fxOkDate"${ok ? '' : ' hidden'}>확인한 날짜<input id="fx_ok" type="date" value="${esc(r.confirmed_on || today())}" max="${today()}" /></label>
        <p class="e-hint">기사님이 정비 내용을 보고 맞다고 하면 '기사 확인함'을 누르세요. 나중에 목록에서 눌러도 됩니다.</p></fieldset>
      ${edit ? '<button type="button" class="d-delete" id="fxDelete">이 정비 내역 삭제</button>' : ''}`;
    hint(); drawDets(); sel(); $('fxEditor').hidden = false; document.body.style.overflow = 'hidden'; $('fxBody').scrollTop = 0;
  }
  const picked = g => { const b = $('fxBody').querySelector(`[data-fxg="${g}"] .on`); return b ? b.dataset.val : ''; };
  const picks = () => [...$('fxItems').querySelectorAll('[data-fxq].on')].map(b => b.dataset.fxq);
  const memoNow = () => joinMemo(new Map(picks().map(k => [k, detail(dets[k])])), $('fxEtcBox').hidden ? '' : oneLine($('fx_etc').value));
  function drawDets() { const ks = picks(); $('fxDets').hidden = !ks.length;
    $('fxDets').innerHTML = ks.length ? `<p>상세 내용 <small>안 적어도 됩니다</small></p>${ks.map(k => `<label><span>${k}</span><input data-fxd="${k}" value="${esc(dets[k] || '')}" maxlength="150" placeholder="예: 제품명, 수량, 교환·수리" autocomplete="off" /></label>`).join('')}` : ''; }
  function sel() { const m = memoNow(); $('fxSel').innerHTML = m ? `선택한 정비내역: <b>${esc(m)}</b>` : '아직 고른 정비내역이 없습니다.'; }
  function hint() { const no = $('fx_bus').value, l = no && lastOdo(no, $('fx_date').value || today(), edit && edit.id), n = Number(digits($('fx_odo').value)); const low = l && n && n < l.odometer;
    $('fxOdoHint').textContent = l ? `${low ? '⚠️ 지난 정비 때보다 적습니다. ' : ''}지난 정비: ${dot(l.log_date)} · ${won(l.odometer)}km${n && !low ? ` (그 뒤로 ${won(n - l.odometer)}km)` : ''}` : ''; $('fxOdoHint').classList.toggle('bad', !!low); return low; }
  const mainDriver = no => { const d = garage().drivers.find(x => x.active && x.vehicle_short_no === no); return d ? d.name : ''; };
  A.openFix = async (row, pre) => { if (A.loadGarage && !garage().vehicles.length) await A.loadGarage(); if (!list.length) await A.loadFixes(); if (A.loadVendors && !A.vendorsReady()) await A.loadVendors();
    edit = row ? list.find(l => l.id === row.id) || row : null; const no = (pre && pre.bus) || '';
    draw(edit || { log_date: (pre && pre.date) || today(), vehicle_short_no: no, kind: (pre && pre.kind) || 'repair', driver: mainDriver(no), amount: '' }); };
  const close = () => { $('fxEditor').hidden = true; edit = null; if ($('gaProfile').hidden) document.body.style.overflow = ''; };
  document.querySelectorAll('[data-fxclose]').forEach(el => el.addEventListener('click', close));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('fxEditor').hidden) { e.stopPropagation(); close(); } }, true);
  const changed = () => { sort(); document.dispatchEvent(new CustomEvent('admin:fix')); document.dispatchEvent(new CustomEvent('admin:cost')); };

  // 법카 내역에 같은 결제가 있으면 카드 쪽을 빼서 두 번 계산되지 않게 함 (정비 내역을 지우면 되돌림)
  const cardsNear = async (date, amount) => (amount ? (await A.loadCards(addD(date, -3), addD(date, 3))).filter(t => Number(t.amount) === amount) : []);
  async function setCard(t, patch) { if (DEMO) { Object.assign(t, patch); return; } const { error } = await sb.from('card_txns').update(patch).eq('id', t.id); if (error) throw error; }
  async function freeCard(l) { const t = (await cardsNear(l.log_date, Number(l.amount))).find(x => x.kind === 'skip' && x.note === CARD_NOTE); if (t) await setCard(t, { kind: l.kind, note: null }); }

  $('fxBody').addEventListener('click', async e => {
    const q = e.target.closest('.fx-item'); if (q) { const on = q.classList.toggle('on'); q.setAttribute('aria-pressed', on); if (q.hasAttribute('data-fxetc')) { $('fxEtcBox').hidden = !on; if (on) $('fx_etc').focus(); } else drawDets(); sel(); return; }
    const c = e.target.closest('.dp-chip'); if (c) { c.parentElement.querySelectorAll('.dp-chip').forEach(x => x.classList.toggle('on', x === c)); if (c.parentElement.dataset.fxg === 'ok') $('fxOkDate').hidden = !c.dataset.val; return; }
    if (e.target.id !== 'fxDelete' || !edit || !confirm('이 정비 내역을 삭제할까요? 비용에서도 빠집니다.')) return;
    const l = edit;
    try { if (!DEMO) { const { error } = await sb.from('vehicle_logs').delete().eq('id', l.id); if (error) throw error; } await freeCard(l); } catch (er) { return toast('삭제하지 못했습니다: ' + (er.message || er)); }
    list = list.filter(x => x.id !== l.id); close(); changed(); toast('삭제했습니다.');
  });
  $('fxBody').addEventListener('input', e => { if (e.target.id === 'fx_odo') hint(); if (e.target.dataset.fxd) dets[e.target.dataset.fxd] = e.target.value; if (e.target.dataset.fxd || e.target.id === 'fx_etc') sel(); });
  $('fxBody').addEventListener('change', e => {
    if (e.target.id === 'fx_amount' || e.target.id === 'fx_odo') { const n = digits(e.target.value); e.target.value = n ? won(n) : ''; }
    if (e.target.id === 'fx_bus' && !edit) { const names = garage().drivers.map(d => d.name), cur = $('fx_driver').value.trim(); if (!cur || names.includes(cur)) $('fx_driver').value = mainDriver(e.target.value); }
    hint();
  });
  $('fxForm').addEventListener('submit', async e => {
    e.preventDefault(); const btn = $('fxSave'); if (btn.disabled) return;
    const v = id => $(id).value.trim(), ok = !!picked('ok');
    const need = [['fx_bus', '버스를 골라 주세요.'], ['fx_date', '날짜를 넣어 주세요.'], ['fx_shop', '정비업체를 적어 주세요.'], ['fx_amount', '금액을 적어 주세요. 무상 수리면 0을 적으세요.'], ['fx_odo', '주행거리를 적어 주세요.'], ['fx_driver', '확인할 기사 이름을 적어 주세요.']]
      .find(([id]) => !(id === 'fx_amount' || id === 'fx_odo' ? digits(v(id)) : v(id)));
    const memo = memoNow(), etcOn = !$('fxEtcBox').hidden && !$('fx_etc').value.trim();
    if ((!need || ['fx_amount', 'fx_odo', 'fx_driver'].includes(need[0])) && (!memo || etcOn)) { toast(etcOn ? '기타 내용을 적어 주세요.' : '정비내역을 하나 이상 눌러 주세요.'); (etcOn ? $('fx_etc') : $('fxItems').firstElementChild).focus(); return; }
    if (need) { toast(need[1]); $(need[0]).focus(); return; }
    const rec = { log_date: v('fx_date'), vehicle_short_no: v('fx_bus'), kind: picked('kind') || 'repair', shop: v('fx_shop'), memo, amount: Number(digits(v('fx_amount'))), odometer: Number(digits(v('fx_odo'))), driver: v('fx_driver'), confirmed_on: ok ? v('fx_ok') || today() : null };
    if (!rec.odometer || rec.odometer > 5000000) { toast('주행거리를 확인해 주세요.'); $('fx_odo').focus(); return; }
    if (rec.log_date > today()) { toast('정비한 날짜가 오늘보다 뒤입니다.'); $('fx_date').focus(); return; }
    if (rec.confirmed_on && rec.confirmed_on < rec.log_date) { toast('확인한 날짜가 정비한 날짜보다 빠릅니다.'); $('fx_ok').focus(); return; }
    if (hint() && !confirm('주행거리가 지난 정비 때보다 적습니다. 이대로 저장할까요?')) { $('fx_odo').focus(); return; }
    btn.disabled = true;
    try {
      let saved; const old = edit;
      if (DEMO) saved = { ...(old || {}), ...rec, id: old ? old.id : 'f' + Date.now() };
      else { const { data, error } = await (old ? sb.from('vehicle_logs').update(rec).eq('id', old.id) : sb.from('vehicle_logs').insert(rec)).select(COLS).single(); if (error) throw error; saved = data; }
      const moved = !old || old.log_date !== rec.log_date || Number(old.amount) !== rec.amount;
      const i = list.findIndex(l => l.id === saved.id); if (i >= 0) list[i] = saved; else list.push(saved);
      close(); toast('저장했습니다.');
      if (moved) try {
        if (old) await freeCard(old);
        const t = (await cardsNear(rec.log_date, rec.amount)).find(x => ['repair', 'tire', 'etc', 'co_none'].includes(x.kind));
        if (t && confirm(`법카 내역에 같은 금액이 있습니다.\n${dot(t.used_on)} · ${t.merchant} · ${won(t.amount)}원\n\n같은 결제인가요? '확인'을 누르면 비용이 두 번 계산되지 않게 카드 쪽을 뺍니다.`)) await setCard(t, { kind: 'skip', note: CARD_NOTE });
      } catch (er) { toast('저장했지만 법카 내역은 확인하지 못했습니다: ' + (er.message || er)); }
      changed();
    } catch (er) { toast('저장하지 못했습니다: ' + (er.message || er)); } finally { btn.disabled = false; }
  });

  // 목록·프로필에서 누르기
  async function onList(e) {
    const ok = e.target.closest('[data-fxok]'), tr = e.target.closest('[data-fx]'), add = e.target.closest('[data-fxadd]'), all = e.target.closest('[data-fxall]');
    if (ok) { e.stopPropagation(); const l = list.find(x => x.id === ok.dataset.fxok); if (!l) return; if (!l.driver) { A.openFix(l); return toast('확인할 기사 이름을 먼저 적어 주세요.'); }
      if (!confirm(`${l.driver} 기사님이 확인했습니까?\n\n${l.vehicle_short_no || ''} · ${dot(l.log_date)}\n${l.shop || ''} · ${l.memo || ''}\n${won(l.amount)}원${l.odometer ? ` · ${won(l.odometer)}km` : ''}`)) return;
      const confirmed_on = today() < l.log_date ? l.log_date : today();
      if (!DEMO) { const { error } = await sb.from('vehicle_logs').update({ confirmed_on }).eq('id', l.id); if (error) return toast('저장하지 못했습니다: ' + error.message); }
      l.confirmed_on = confirmed_on; changed(); return toast('기사 확인으로 바꿨습니다.'); }
    const pr = e.target.closest('[data-fxprint]'); if (pr) return A.printFix(pr.dataset.fxprint);
    if (add) return A.openFix(null, { bus: add.dataset.fxadd });
    if (all) { bus = all.dataset.fxall; year = ''; only = ''; A.showFix(); return; }
    if (tr) A.openFix(list.find(x => x.id === tr.dataset.fx));
  }
  $('gaList').addEventListener('click', onList); $('gpBody').addEventListener('click', onList);
  $('fxBus').addEventListener('change', e => { bus = e.target.value; A.renderFix(); });
  $('fxYear').addEventListener('change', e => { year = e.target.value; A.renderFix(); });
  $('fxWait').addEventListener('click', () => { only = only ? '' : '1'; A.renderFix(); });
  A.newFix = () => A.openFix(null, { bus });
  A.fixTitle = () => `${bus ? bus + ' 버스 ' : ''}정비 내역 (${year ? year + '년' : '전체 기간'}${only ? ' · 기사 확인 전' : ''})`;

  // ---------- 출력 (A4 가로): 확인 전이면 기사 서명 칸을 비워 둠 ----------
  A.fixPrintHTML = no => { const one = no || bus, yr = no ? '' : year, wait = no ? '' : only, rows = (no ? list.filter(l => l.vehicle_short_no === no) : shown()).slice().sort((a, b) => a.log_date.localeCompare(b.log_date)), sum = rows.reduce((a, l) => a + Number(l.amount || 0), 0), v = garage().vehicles.find(x => x.short_no === one);
    return `<header class="glp-head"><div><small>(주)홍익관광복지재단</small><h1>${one ? esc(one) + ' 버스 ' : ''}차량 정비 내역</h1></div><p>${yr ? yr + '년' : '전체 기간'}${v ? ` · ${esc(v.plate || '')}` : one ? '' : ' · 전체 버스'}${wait ? ' · 기사 확인 전' : ''}<br />출력일 ${dot(today())}</p></header>
      <p class="glp-sum">정비 <b>${rows.length}건</b> · 합계 <b>${won(sum)}원</b> · 기사 확인 전 <b>${rows.filter(l => !l.confirmed_on).length}건</b></p>
      ${A.fixPrintTable(rows)}<p class="glp-foot">(주)홍익관광복지재단 · 02-3141-8500</p>`; };
  A.fixPrintTable = xs => { const rows = xs.slice().sort((a, b) => a.log_date.localeCompare(b.log_date)), sum = rows.reduce((a, l) => a + Number(l.amount || 0), 0);
    return `<table class="glp-table fx-print"><thead><tr><th>No</th><th>날짜</th><th>버스</th><th>정비업체</th><th>정비내역</th><th>금액</th><th>주행거리</th><th>기사</th><th>기사 확인 (서명)</th></tr></thead><tbody>${rows.map((l, i) => `<tr><td>${i + 1}</td><td>${dot(l.log_date)}</td><td><b>${esc(l.vehicle_short_no || '-')}</b></td><td class="l">${esc(l.shop || '-')}</td><td class="l">${esc(l.memo || '-')}</td><td class="r">${won(l.amount)}</td><td class="r">${l.odometer ? won(l.odometer) + 'km' : '-'}</td><td>${esc(l.driver || '-')}</td><td class="sg">${l.confirmed_on ? `확인 ${dot(l.confirmed_on)}` : ''}</td></tr>`).join('') || '<tr><td colspan="9">정비 내역이 없습니다.</td></tr>'}</tbody>
      <tfoot><tr><td colspan="5"><b>합계</b></td><td class="r"><b>${won(sum)}</b></td><td colspan="3"></td></tr></tfoot></table>`; };
  A.fixItems = ITEMS;
  A._fix = { list: () => list, isFix };
})();
