// 홍익관광복지재단 관리자 — 차량·기사 › 차량 관리대장 (정기검사일 · 정기점검일 · 차량만료일 · 디젤/CNG · 특이사항 · 비고)
// 버스 목록(company_vehicles)의 칸을 그대로 씀: inspection_until = 정기검사일, checkup_until = 정기점검일, age_until = 차량만료일, fuel, notice = 특이사항, memo = 비고
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A, $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0'), today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const dot = s => (s ? s.replace(/-/g, '.') : '-'), left = s => (s ? Math.round((new Date(s + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5) : null);
  const DATES = [['inspection_until', '정기검사일', 30], ['checkup_until', '정기점검일', 30], ['age_until', '차량만료일', 90]], FUELS = ['디젤', 'CNG'];
  A.bookDates = DATES;
  let edit = null;
  const cars = () => (A.garage ? A.garage().vehicles : []);
  const due = (s, w) => { const n = left(s); if (n === null) return ''; const c = n < 0 ? 'due-over' : n <= w ? 'due-soon' : ''; return c ? `<span class="due ${c}">${n < 0 ? `${-n}일 지남` : n ? `${n}일 남음` : '오늘'}</span>` : ''; };
  const dateCell = (v, [k, , w]) => (v[k] ? `<b>${dot(v[k])}</b>${v.active ? due(v[k], w) : ''}` : '<span class="muted">-</span>');
  const model = v => [v.model, v.year ? v.year + '년식' : ''].filter(Boolean).join(' · ');

  // ---------- 화면 표 ----------
  A.renderBook = () => {
    const all = cars(), on = all.filter(v => v.active);
    const card = (t, v, s) => `<div class="kpi"><span>${t}</span><strong>${v}</strong><div class="kpi-sub"><small>${s}</small></div></div>`;
    $('gaCards').hidden = !all.length;
    $('gaCards').innerHTML = DATES.map(([k, n, w]) => { const near = on.filter(v => v[k] && left(v[k]) <= w), over = near.filter(v => left(v[k]) < 0).length, none = on.filter(v => !v[k]).length;
      return card(`${n} <small>(${w}일 안)</small>`, near.length ? `<b class="bad">${near.length}대</b>` : '0대', [over ? `날짜 지남 ${over}대` : '', none ? `날짜 미입력 ${none}대` : '모두 입력함'].filter(Boolean).join(' · ')); }).join('')
      + card('디젤 / CNG', `${on.filter(v => v.fuel === '디젤').length} / ${on.filter(v => v.fuel === 'CNG').length}대`, on.some(v => !v.fuel) ? `미입력 ${on.filter(v => !v.fuel).length}대` : '모두 입력함');
    $('gaList').innerHTML = all.length ? `<table class="a-table dp-table fx-table bk-table"><thead><tr><th>버스</th><th>차종</th><th>연료</th>${DATES.map(d => `<th>${d[1]}</th>`).join('')}<th>특이사항</th><th>비고</th></tr></thead><tbody>${all.map(v => `
      <tr data-bk="${v.id}" class="${v.active ? '' : 'inactive'}"><td data-l="버스" class="nowrap"><b>${esc(v.short_no)}</b><small>${esc(v.plate || '')}${v.active ? '' : ' · 쉼'}</small></td><td data-l="차종">${esc(v.vtype || '-')}<small>${esc(model(v))}</small></td>
        <td data-l="연료">${v.fuel ? `<span class="pill bk-${v.fuel === 'CNG' ? 'cng' : 'ds'}">${esc(v.fuel)}</span>` : '<span class="muted">-</span>'}</td>${DATES.map(d => `<td data-l="${d[1]}" class="nowrap bk-d">${dateCell(v, d)}</td>`).join('')}
        <td data-l="특이사항" class="bk-t">${v.notice ? esc(v.notice) : '<span class="muted">-</span>'}</td><td data-l="비고" class="bk-t">${v.memo ? esc(v.memo) : '<span class="muted">-</span>'}</td></tr>`).join('')}</tbody></table>`
      : '<div class="dp-empty"><p><b>등록된 버스가 없습니다.</b></p><p>버스 현황표에서 버스를 먼저 추가하세요.</p></div>';
    $('gaFoot').textContent = '버스를 누르면 날짜 · 연료 · 특이사항 · 비고를 고칠 수 있습니다 · 날짜는 다음에 받을 날(만료되는 날)을 넣으세요';
  };
  // 버스 프로필 안
  A.bookSection = v => `<section class="gp-sec"><h3>📒 차량 관리대장 <span class="fx-add"><button type="button" class="a-btn" data-bkprint="${v.id}">🖨️ 관리대장 출력</button><button type="button" class="a-btn" data-bk="${v.id}">✏️ 고치기</button></span></h3><dl class="gp-dl">
    ${DATES.map(d => `<div><dt>${d[1]}</dt><dd>${v[d[0]] ? `${dot(v[d[0]])} ${v.active ? due(v[d[0]], d[2]) : ''}` : '-'}</dd></div>`).join('')}<div><dt>디젤 / CNG</dt><dd>${esc(v.fuel || '-')}</dd></div><div><dt>특이사항</dt><dd class="bk-pre">${esc(v.notice || '-')}</dd></div><div><dt>비고</dt><dd class="bk-pre">${esc(v.memo || '-')}</dd></div></dl></section>`;

  // ---------- 고치는 창 ----------
  function open(v) {
    if (!v) return; edit = v;
    $('bkTitle').textContent = `${v.short_no} 버스 관리대장`;
    $('bkBody').innerHTML = `
      <fieldset class="dp-set"><legend>① 날짜</legend><div class="dp-two">
        <label>정기검사일<input id="bk_inspection_until" type="date" value="${esc(v.inspection_until || '')}" /></label>
        <label>정기점검일<input id="bk_checkup_until" type="date" value="${esc(v.checkup_until || '')}" /></label></div>
        <div class="dp-two"><label>차량만료일<input id="bk_age_until" type="date" value="${esc(v.age_until || '')}" /></label></div>
        <p class="e-hint">다음에 받을 날을 넣으세요. 검사·점검은 30일 전, 차량만료는 90일 전부터 빨간 알림이 뜹니다.</p></fieldset>
      <fieldset class="dp-set"><legend>② 디젤 / CNG</legend><div class="dp-chips" id="bkFuel">${FUELS.map(f => `<button type="button" class="dp-chip${v.fuel === f ? ' on' : ''}" data-val="${f}">${f}</button>`).join('')}</div></fieldset>
      <fieldset class="dp-set"><legend>③ 특이사항 · 비고</legend>
        <label>특이사항<textarea id="bk_notice" rows="3" maxlength="500" placeholder="예: 뒷문 잠금장치 뻑뻑함">${esc(v.notice || '')}</textarea></label>
        <label>비고<textarea id="bk_memo" rows="2" maxlength="500">${esc(v.memo || '')}</textarea></label></fieldset>`;
    $('bkEditor').hidden = false; document.body.style.overflow = 'hidden'; $('bkBody').scrollTop = 0;
  }
  const close = () => { $('bkEditor').hidden = true; edit = null; if ($('gaProfile').hidden) document.body.style.overflow = ''; };
  document.querySelectorAll('[data-bkclose]').forEach(el => el.addEventListener('click', close));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('bkEditor').hidden) { e.stopPropagation(); close(); } }, true);
  $('bkBody').addEventListener('click', e => { const c = e.target.closest('#bkFuel .dp-chip'); if (c) { const was = c.classList.contains('on'); $('bkFuel').querySelectorAll('.dp-chip').forEach(x => x.classList.toggle('on', x === c && !was)); } });
  $('bkForm').addEventListener('submit', async e => {
    e.preventDefault(); const btn = $('bkSave'); if (btn.disabled || !edit) return;
    const bad = DATES.find(([k]) => { const el = $('bk_' + k); return el.validity.badInput || (el.value && (el.value < '2000-01-01' || el.value > '2100-01-01')); });
    if (bad) { toast(`${bad[1]} 날짜를 확인해 주세요.`); $('bk_' + bad[0]).focus(); return; }
    const f = $('bkFuel').querySelector('.on'), v = edit, rec = { fuel: f ? f.dataset.val : null, notice: $('bk_notice').value.trim() || null, memo: $('bk_memo').value.trim() || null };
    DATES.forEach(([k]) => { rec[k] = $('bk_' + k).value || null; });
    btn.disabled = true;
    try { if (!DEMO) { const { error } = await sb.from('company_vehicles').update(rec).eq('id', v.id).select('id').single(); if (error) throw error; }
      Object.assign(cars().find(x => x.id === v.id) || v, rec); close(); document.dispatchEvent(new CustomEvent('admin:book')); toast('저장했습니다.');
    } catch (er) { toast('저장하지 못했습니다: ' + (er.message || er)); } finally { btn.disabled = false; }
  });
  function onClick(e) { const p = e.target.closest('[data-bkprint]'), b = e.target.closest('[data-bk]'); if (p) return A.printBook(p.dataset.bkprint); if (b) open(cars().find(v => v.id === b.dataset.bk)); }
  $('gaList').addEventListener('click', onClick); $('gpBody').addEventListener('click', onClick);

  // ---------- 출력 (A4 가로): 전체 표 / 버스 한 대(관리대장 + 정비 내역) ----------
  const head = (h, s) => `<header class="glp-head"><div><small>(주)홍익관광복지재단</small><h1>${h}</h1></div><p>${s}<br />출력일 ${dot(today())}</p></header>`;
  const foot = '<p class="glp-foot">(주)홍익관광복지재단 · 02-3141-8500</p>';
  A.bookPrintHTML = id => {
    const v = id && cars().find(x => x.id === id);
    if (v) { const th = (t, x) => `<th>${t}</th><td>${x}</td>`, drv = A.garage().drivers.filter(d => d.active && d.vehicle_short_no === v.short_no).map(d => d.name).join(', ');
      return `${head(`${esc(v.short_no)} 버스 차량 관리대장`, esc(v.plate || ''))}<table class="glp-info bk-info">
        <tr>${th('차종', esc([v.vtype, model(v)].filter(Boolean).join(' · ')))}${th('디젤 / CNG', esc(v.fuel || '-'))}${th('담당 기사', esc(drv || '-'))}</tr>
        <tr>${DATES.map(d => th(d[1], dot(v[d[0]]))).join('')}</tr>
        <tr><th>특이사항</th><td colspan="5" class="bk-pre">${esc(v.notice || '-')}</td></tr><tr><th>비고</th><td colspan="5" class="bk-pre">${esc(v.memo || '-')}</td></tr></table>
        <h2 class="bk-h2">정비 내역</h2>${A.fixPrintTable(A._fix.list().filter(l => l.vehicle_short_no === v.short_no))}${foot}`; }
    const all = cars();
    return `${head('차량 관리대장', `전체 ${all.length}대`)}<table class="glp-table bk-print"><thead><tr><th>No</th><th>버스</th><th>차량번호</th><th>차종</th><th>모델 · 연식</th><th>디젤/CNG</th>${DATES.map(d => `<th>${d[1]}</th>`).join('')}<th>특이사항</th><th>비고</th></tr></thead><tbody>${all.map((x, i) => `<tr class="${x.active ? '' : 'off'}"><td>${i + 1}</td><td><b>${esc(x.short_no)}</b></td><td>${esc(x.plate || '-')}</td><td>${esc(x.vtype || '-')}</td><td>${esc(model(x) || '-')}</td><td>${esc(x.fuel || '')}</td>${DATES.map(d => `<td>${x[d[0]] ? dot(x[d[0]]) : ''}</td>`).join('')}<td class="l bk-pre">${esc(x.notice || '')}</td><td class="l bk-pre">${esc(x.memo || '')}</td></tr>`).join('')}</tbody></table>${foot}`;
  };
})();
