// 홍익관광복지재단 관리자 — 차량·기사 › 부품 거래처 (버스 수리 부품점 · 정비소 연락처와 거래 금액)
// parts_vendors 표. 거래 금액은 정비 내역(vehicle_logs.shop)에서 업체 이름이 같은 기록을 모아 계산 (따로 적지 않음)
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A, $ = id => document.getElementById(id);
  const KINDS = ['부품', '정비소', '타이어', '기타'];
  const digits = v => String(v || '').replace(/\D/g, ''), won = n => Number(n || 0).toLocaleString('ko-KR'), dot = s => (s ? s.replace(/-/g, '.') : '-');
  const pad = n => String(n).padStart(2, '0'), today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const key = s => String(s || '').trim().toLowerCase();
  const tel = v => { const d = digits(v); if (d.startsWith('02') && (d.length === 9 || d.length === 10)) return `02-${d.slice(2, -4)}-${d.slice(-4)}`; if (d.length === 10 || d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, -4)}-${d.slice(-4)}`; if (d.length === 8) return `${d.slice(0, 4)}-${d.slice(4)}`; return String(v || '').trim(); };
  const biz = v => { const d = digits(v); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : String(v || '').trim(); };
  let list = [], loaded = false, edit = null, q = '';
  const sort = () => list.sort((a, b) => (b.active - a.active) || a.name.localeCompare(b.name, 'ko'));
  A.loadVendors = async () => {
    if (DEMO) { if (!loaded) list = [
      { id: 'p1', name: '(예시) 고양대형공업사', kind: '정비소', manager: '김소장', phone: '031-000-1234', address: '경기 고양시 덕양구', parts: ['엔진오일', '라이닝 전', '라이닝 후', '디스크'], active: true },
      { id: 'p2', name: '(예시) 한결부품', kind: '부품', manager: '이과장', phone: '010-0000-5678', parts: ['경유 휠타', '드라이휠타', '배터리'], parts_note: '벨트류', bank_account: '농협 000-0000-0000-00', memo: '오후 4시 전 주문하면 당일 배송', active: true }]; loaded = true; return sort(); }
    try { list = await A.allRows(() => sb.from('parts_vendors').select('*').order('name').order('id')); loaded = true; sort(); }
    catch (e) { toast('부품 거래처를 불러오지 못했습니다: ' + (e.message || e)); }
    return list;
  };
  A.vendorNames = () => list.filter(v => v.active).map(v => v.name);
  A.vendorsReady = () => loaded;
  const fixes = v => A._fix.list().filter(l => key(l.shop) === key(v.name));
  const stat = v => { const xs = fixes(v), y = today().slice(0, 4); return { n: xs.length, sum: xs.reduce((a, l) => a + Number(l.amount || 0), 0), year: xs.filter(l => l.log_date.startsWith(y)).reduce((a, l) => a + Number(l.amount || 0), 0), last: xs.reduce((a, l) => (l.log_date > a ? l.log_date : a), '') }; };
  const partsTxt = v => [...(v.parts || []), v.parts_note].filter(Boolean).join(', ');
  const telLink = p => (p ? `<a href="tel:${esc(digits(p))}" class="vd-tel">📞 ${esc(p)}</a>` : '');
  const shown = () => { const k = key(q).replace(/\s/g, ''); return k ? list.filter(v => [v.name, v.kind, v.manager, digits(v.phone), v.phone, v.phone2, v.address, partsTxt(v), v.memo].some(x => key(x).replace(/\s/g, '').includes(k))) : list; };

  // ---------- 목록 ----------
  A.renderVendor = () => {
    const on = list.filter(v => v.active), st = on.map(v => [v, stat(v)]), y = today().slice(0, 4), top = st.slice().sort((a, b) => b[1].year - a[1].year)[0], sum = st.reduce((a, x) => a + x[1].year, 0);
    const card = (t, v, s) => `<div class="kpi"><span>${t}</span><strong>${v}</strong><div class="kpi-sub"><small>${s}</small></div></div>`;
    $('gaCards').hidden = !list.length;
    $('gaCards').innerHTML = card('부품 거래처', `${on.length}곳`, KINDS.map(k => [k, on.filter(v => v.kind === k).length]).filter(x => x[1]).map(x => `${x[0]} ${x[1]}`).join(' · ')) + card(`${y}년 거래 금액`, `${won(sum)}원`, '정비 내역 기준') + card('가장 많이 거래한 곳', top && top[1].year ? esc(top[0].name) : '-', top && top[1].year ? `${won(top[1].year)}원` : '');
    const names = new Set(list.map(v => key(v.name))), un = [...new Map(A._fix.list().filter(l => l.shop && !names.has(key(l.shop))).map(l => [key(l.shop), l.shop.trim()])).values()];
    const rows = shown();
    $('gaList').innerHTML = (un.length && !q ? `<div class="vd-un"><b>정비 내역에는 있는데 아직 등록하지 않은 업체</b>${un.map(n => `<button type="button" class="a-btn" data-vdnew="${esc(n)}">＋ ${esc(n)}</button>`).join('')}</div>` : '')
      + (rows.length ? `<table class="a-table dp-table fx-table vd-table"><thead><tr><th>업체</th><th>담당자 · 전화</th><th>취급 부품</th><th>${y}년 거래</th><th>마지막 거래</th><th>비고</th></tr></thead><tbody>${rows.map(v => { const s = stat(v); return `
        <tr data-vd="${v.id}" class="${v.active ? '' : 'inactive'}"><td data-l="업체"><b>${esc(v.name)}</b><small><span class="pill bk-ds">${esc(v.kind)}</span>${v.active ? '' : ' 거래 중지'}</small></td><td data-l="연락처"><span>${esc(v.manager || '')}</span>${telLink(v.phone)}${telLink(v.phone2)}${v.manager || v.phone || v.phone2 ? '' : '<span class="muted">-</span>'}</td>
        <td data-l="취급 부품" class="bk-t">${esc(partsTxt(v)) || '<span class="muted">-</span>'}</td><td data-l="올해 거래" class="nowrap money">${s.year ? `<b>${won(s.year)}원</b>` : '<span class="muted">-</span>'}${s.n ? `<small>전체 ${s.n}건 · ${won(s.sum)}원</small>` : ''}</td><td data-l="마지막 거래" class="nowrap">${dot(s.last)}</td><td data-l="비고" class="bk-t">${esc(v.memo || '') || '<span class="muted">-</span>'}</td></tr>`; }).join('')}</tbody></table>`
        : `<div class="dp-empty"><p><b>${q ? '찾는 거래처가 없습니다.' : '등록한 부품 거래처가 없습니다.'}</b></p>${q ? '' : '<p>＋ 거래처 추가를 눌러 부품점과 정비소 연락처를 넣으세요.</p>'}</div>`);
    $('gaFoot').textContent = '업체를 누르면 고칠 수 있습니다 · 거래 금액은 정비 내역의 정비업체 이름이 같은 기록을 자동으로 더한 값입니다';
  };

  // ---------- 입력 창 ----------
  function open(v, name) {
    edit = v || null; const r = v || { name: name || '', kind: name ? '정비소' : '부품', parts: [], active: true }, t = (id, l, val, ph, ex) => `<label>${l}<input id="vd_${id}" value="${esc(val || '')}" placeholder="${ph || ''}" autocomplete="off" ${ex || 'maxlength="100"'} /></label>`;
    const xs = v ? fixes(v) : [], s = v && stat(v);
    $('vdTitle').textContent = v ? v.name : '새 부품 거래처';
    $('vdBody').innerHTML = `
      <fieldset class="dp-set"><legend>① 업체</legend>${t('name', '업체 이름', r.name, '예: ○○부품', 'maxlength="60"')}
        <div class="dp-lab">구분<div class="dp-chips" id="vdKind">${KINDS.map(k => `<button type="button" class="dp-chip${r.kind === k ? ' on' : ''}" data-val="${k}">${k}</button>`).join('')}</div></div></fieldset>
      <fieldset class="dp-set"><legend>② 연락처</legend><div class="dp-two">${t('manager', '담당자', r.manager, '예: 김과장')}${t('phone', '전화', r.phone, '예: 010-0000-0000', 'inputmode="tel" maxlength="30"')}</div>
        <div class="dp-two">${t('phone2', '다른 전화 · 팩스', r.phone2, '', 'inputmode="tel" maxlength="30"')}${t('address', '주소', r.address, '', 'maxlength="200"')}</div></fieldset>
      <fieldset class="dp-set"><legend>③ 취급 부품</legend><div class="fx-items" id="vdParts">${A.fixItems.map(k => `<button type="button" class="fx-item${(r.parts || []).includes(k) ? ' on' : ''}" data-val="${k}" aria-pressed="${(r.parts || []).includes(k)}">${k}</button>`).join('')}</div>${t('parts_note', '그 밖의 부품', r.parts_note, '예: 벨트류, 타이어', 'maxlength="200"')}</fieldset>
      <fieldset class="dp-set"><legend>④ 결제 · 비고</legend><div class="dp-two">${t('biz_no', '사업자등록번호', r.biz_no, '000-00-00000', 'inputmode="numeric" maxlength="20"')}${t('bank_account', '입금 계좌', r.bank_account, '은행 · 계좌번호 · 예금주')}</div>
        <label>비고<textarea id="vd_memo" rows="2" maxlength="500" placeholder="예: 오후 4시 전 주문하면 당일 배송">${esc(r.memo || '')}</textarea></label>
        <label class="a-check"><input type="checkbox" id="vd_active"${r.active ? ' checked' : ''} /> 거래 중 <small>거래를 그만두면 끄세요</small></label></fieldset>
      ${v ? `<fieldset class="dp-set"><legend>⑤ 이 업체의 정비 내역</legend>${xs.length ? `<p class="e-hint">전체 ${s.n}건 · ${won(s.sum)}원${xs.length > 10 ? ' (최근 10건만 표시)' : ''}</p><ul class="vd-fix">${xs.slice(0, 10).map(l => `<li><b>${dot(l.log_date)}</b><span>${esc(l.vehicle_short_no || '')} · ${esc(l.memo || '')}</span><b>${won(l.amount)}원</b></li>`).join('')}</ul>` : '<p class="e-hint">아직 없습니다. 정비 내역의 정비업체에 이 이름을 적으면 여기에 모입니다.</p>'}</fieldset><button type="button" class="d-delete" id="vdDelete">이 거래처 삭제</button>` : ''}`;
    $('vdEditor').hidden = false; document.body.style.overflow = 'hidden'; $('vdBody').scrollTop = 0;
  }
  const close = () => { $('vdEditor').hidden = true; edit = null; document.body.style.overflow = ''; };
  A.newVendor = () => open(null);
  document.querySelectorAll('[data-vdclose]').forEach(el => el.addEventListener('click', close));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('vdEditor').hidden) { e.stopPropagation(); close(); } }, true);
  $('vdBody').addEventListener('change', e => { if (e.target.id === 'vd_phone' || e.target.id === 'vd_phone2') e.target.value = tel(e.target.value); if (e.target.id === 'vd_biz_no') e.target.value = biz(e.target.value); });
  $('vdBody').addEventListener('click', async e => {
    const c = e.target.closest('#vdKind .dp-chip'), p = e.target.closest('#vdParts .fx-item');
    if (c) return $('vdKind').querySelectorAll('.dp-chip').forEach(x => x.classList.toggle('on', x === c));
    if (p) return p.setAttribute('aria-pressed', p.classList.toggle('on'));
    if (e.target.id !== 'vdDelete' || !edit || !confirm(`${edit.name} 거래처를 삭제할까요? 되돌릴 수 없습니다.\n정비 내역 기록은 그대로 남습니다.`)) return;
    const v = edit; if (!DEMO) { const { error } = await sb.from('parts_vendors').delete().eq('id', v.id); if (error) return toast('삭제하지 못했습니다: ' + error.message); }
    list = list.filter(x => x.id !== v.id); close(); A.renderVendor(); toast('삭제했습니다.');
  });
  $('vdForm').addEventListener('submit', async e => {
    e.preventDefault(); const btn = $('vdSave'); if (btn.disabled) return;
    const val = id => $('vd_' + id).value.trim() || null, old = edit, name = val('name');
    if (!name) { toast('업체 이름을 적어 주세요.'); return $('vd_name').focus(); }
    if (list.some(x => key(x.name) === key(name) && (!old || x.id !== old.id))) { toast('같은 이름의 거래처가 이미 있습니다.'); return $('vd_name').focus(); }
    const rec = { name, kind: ($('vdKind').querySelector('.on') || { dataset: { val: '부품' } }).dataset.val, manager: val('manager'), phone: val('phone') && tel(val('phone')), phone2: val('phone2') && tel(val('phone2')), address: val('address'), parts: [...$('vdParts').querySelectorAll('.on')].map(b => b.dataset.val), parts_note: val('parts_note'), biz_no: val('biz_no') && biz(val('biz_no')), bank_account: val('bank_account'), memo: val('memo'), active: $('vd_active').checked, updated_at: new Date().toISOString() };
    const xs = old && old.name !== name ? fixes(old) : [];
    if (xs.length && !confirm(`이 업체의 정비 내역 ${xs.length}건도 새 이름(${name})으로 바뀝니다. 저장할까요?`)) return;
    btn.disabled = true;
    try {
      let saved;
      if (DEMO) saved = { ...(old || {}), ...rec, id: old ? old.id : 'p' + Date.now() };
      else { const { data, error } = await (old ? sb.from('parts_vendors').update(rec).eq('id', old.id) : sb.from('parts_vendors').insert(rec)).select('*').single(); if (error) throw error; saved = data; }
      const i = list.findIndex(x => x.id === saved.id); if (i >= 0) list[i] = saved; else list.push(saved); sort();
      if (xs.length) { if (!DEMO) { const { error } = await sb.from('vehicle_logs').update({ shop: name }).in('id', xs.map(l => l.id)); if (error) { close(); A.renderVendor(); return toast('거래처는 저장했지만 정비 내역의 이름은 바꾸지 못했습니다: ' + error.message); } } xs.forEach(l => { l.shop = name; }); }
      close(); A.renderVendor(); toast('저장했습니다.');
    } catch (er) { toast(er.code === '23505' ? '같은 이름의 거래처가 이미 있습니다.' : '저장하지 못했습니다: ' + (er.message || er)); } finally { btn.disabled = false; }
  });
  $('gaList').addEventListener('click', e => { if (e.target.closest('.vd-tel')) return; const n = e.target.closest('[data-vdnew]'), r = e.target.closest('[data-vd]'); if (n) open(null, n.dataset.vdnew); else if (r) open(list.find(v => v.id === r.dataset.vd)); });
  $('vdQ').addEventListener('input', e => { q = e.target.value; A.renderVendor(); });

  // ---------- 출력 (A4 가로) ----------
  A.vendorCount = () => shown().length;
  A.vendorPrintHTML = () => { const rows = shown(); return `<header class="glp-head"><div><small>(주)홍익관광복지재단</small><h1>부품 거래처</h1></div><p>${rows.length}곳${q.trim() ? ` · 찾기: ${esc(q.trim())}` : ''}<br />출력일 ${dot(today())}</p></header>
    <table class="glp-table bk-print"><thead><tr><th>No</th><th>업체</th><th>구분</th><th>담당자</th><th>전화</th><th>취급 부품</th><th>주소</th><th>사업자번호</th><th>입금 계좌</th><th>${today().slice(0, 4)}년 거래(원)</th><th>비고</th></tr></thead><tbody>${rows.map((v, i) => `<tr class="${v.active ? '' : 'off'}"><td>${i + 1}</td><td class="l"><b>${esc(v.name)}</b>${v.active ? '' : ' (거래 중지)'}</td><td>${esc(v.kind)}</td><td>${esc(v.manager || '')}</td><td class="nw">${[v.phone, v.phone2].filter(Boolean).map(esc).join('<br />')}</td><td class="l">${esc(partsTxt(v))}</td><td class="l">${esc(v.address || '')}</td><td class="nw">${esc(v.biz_no || '')}</td><td>${esc(v.bank_account || '')}</td><td class="r">${won(stat(v).year)}</td><td class="l bk-pre">${esc(v.memo || '')}</td></tr>`).join('')}</tbody></table><p class="glp-foot">(주)홍익관광복지재단 · 02-3141-8500</p>`; };
})();
