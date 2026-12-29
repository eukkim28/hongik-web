// 홍익관광 관리자 — 운행일지 (주유·통행료·정비·기타 비용 + 계기판 주행거리)
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const $ = id => document.getElementById(id);
  // 종류는 admin-costs.js 의 '운행 비용' 목록을 그대로 쓴다
  const RUN = A.COSTS.filter(c => c.grp === 'run'), KIND = Object.fromEntries(RUN.map(c => [c.k, { icon: c.icon, name: c.name, eg: c.eg }])); KIND.odo = { icon: '📏', name: '주행거리' };
  const ORDER = [...RUN.map(c => c.k), 'odo'];
  const COL = { fuel: 'fuel', adblue: 'fuel', toll: 'toll', repair: 'repair', tire: 'repair' }, col = k => COL[k] || 'etc';   // 요약표는 네 칸으로 묶음
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const digits = v => String(v ?? '').replace(/\D/g, '');
  const won = n => Number(n || 0).toLocaleString('ko-KR');
  const addM = (ym, n) => { const d = new Date(ym + '-01T00:00:00'); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const endOf = ym => { const d = new Date(ym + '-01T00:00:00'); d.setMonth(d.getMonth() + 1, 0); return `${ym}-${pad(d.getDate())}`; };

  let month = today().slice(0, 7), bus = '', logs = [], edit = null;
  const garage = () => (A.garage ? A.garage() : { vehicles: [], drivers: [] });

  async function load() {
    if (DEMO) { logs = demo(); return; }
    const { data, error } = await sb.from('vehicle_logs').select('*').gte('log_date', month + '-01').lte('log_date', endOf(month)).order('log_date', { ascending: false }).order('created_at', { ascending: false });
    if (error) { toast('운행일지를 불러오지 못했습니다: ' + error.message); return; }
    logs = data || [];
  }

  // ---------- 그리기 ----------
  function render() {
    const [y, m] = month.split('-');
    $('lgMonth').textContent = `${y}년 ${+m}월`;
    const vs = garage().vehicles.filter(v => v.active || logs.some(l => l.vehicle_short_no === v.short_no));
    $('lgBus').innerHTML = '<option value="">전체 버스</option>' + vs.map(v => `<option value="${esc(v.short_no)}"${v.short_no === bus ? ' selected' : ''}>${esc(v.short_no)} · ${esc(v.vtype)}</option>`).join('');
    const list = logs.filter(l => !bus || l.vehicle_short_no === bus);

    // 버스별 요약
    const byBus = {};
    logs.forEach(l => {
      const k = l.vehicle_short_no || '(버스 미지정)';
      const o = byBus[k] = byBus[k] || { no: k, fuel: 0, liters: 0, toll: 0, repair: 0, etc: 0, odo: [] };
      if (l.kind === 'odo') { if (l.odometer) o.odo.push(l.odometer); } else o[col(l.kind)] += Number(l.amount || 0);
      if (l.kind === 'fuel' && l.liters) o.liters += Number(l.liters);
      if (l.kind === 'fuel' && l.odometer) o.odo.push(l.odometer);
    });
    const rows = Object.values(byBus).sort((a, b) => a.no.localeCompare(b.no));
    const tot = rows.reduce((t, o) => { ['fuel', 'toll', 'repair', 'etc'].forEach(k => { t[k] += o[k]; }); return t; }, { fuel: 0, toll: 0, repair: 0, etc: 0 });
    $('lgSummary').innerHTML = rows.length ? rows.map(o => {
      const km = o.odo.length > 1 ? Math.max(...o.odo) - Math.min(...o.odo) : null;
      const sum = o.fuel + o.toll + o.repair + o.etc;
      return `<tr><td class="no"><b>${esc(o.no)}</b></td><td class="money">${won(o.fuel)}원${o.liters ? `<small>${o.liters.toLocaleString('ko-KR')}L</small>` : ''}</td>
        <td class="money">${won(o.toll)}원</td><td class="money">${won(o.repair)}원</td><td class="money">${won(o.etc)}원</td><td class="money"><b>${won(sum)}원</b></td>
        <td>${km !== null ? km.toLocaleString('ko-KR') + 'km' : '<small class="muted">계기판 2번 이상 입력 시</small>'}${km && o.liters ? `<small>연비 ${(km / o.liters).toFixed(1)}km/L</small>` : ''}</td></tr>`;
    }).join('') + `<tr class="lg-total"><td><b>합계</b></td><td class="money"><b>${won(tot.fuel)}원</b></td><td class="money"><b>${won(tot.toll)}원</b></td><td class="money"><b>${won(tot.repair)}원</b></td><td class="money"><b>${won(tot.etc)}원</b></td><td class="money"><b>${won(tot.fuel + tot.toll + tot.repair + tot.etc)}원</b></td><td></td></tr>`
      : '<tr><td colspan="7" class="a-empty">이 달에 입력된 기록이 없습니다.</td></tr>';

    // 기록 목록
    $('lgRows').innerHTML = list.map(l => `
      <tr data-id="${l.id}">
        <td class="nowrap"><b>${+l.log_date.slice(5, 7)}/${+l.log_date.slice(8)}</b></td>
        <td><span class="lg-kind lg-${l.kind}">${KIND[l.kind].icon} ${KIND[l.kind].name}</span></td>
        <td><b>${esc(l.vehicle_short_no || '-')}</b><small>${esc(l.driver || '')}</small></td>
        <td class="money"><b>${l.kind === 'odo' ? '-' : won(l.amount) + '원'}</b>${l.liters ? `<small>${Number(l.liters)}L</small>` : ''}</td>
        <td>${l.odometer ? Number(l.odometer).toLocaleString('ko-KR') + 'km' : ''}</td>
        <td class="note">${esc([l.shop, l.memo].filter(Boolean).join(' · '))}</td>
      </tr>`).join('');
    $('lgEmpty').hidden = list.length > 0;
    $('lgListWrap').hidden = list.length === 0;
  }

  // ---------- 편집 창 ----------
  function open(row, kind) {
    edit = row;
    const r = row || { log_date: today(), kind: kind || 'fuel', vehicle_short_no: bus || '', driver: '', amount: '', liters: '', odometer: '', memo: '' };
    const g = garage();
    $('lgeTitle').textContent = row ? '기록 고치기' : '새 기록';
    $('lgeBody').innerHTML = `
      <fieldset class="dp-set"><legend>① 무엇을 적나요?</legend>
        <div class="dp-chips lg-kinds" data-group="kind">${ORDER.map(k => `<button type="button" class="dp-chip${r.kind === k ? ' on' : ''}" data-val="${k}">${KIND[k].icon} ${KIND[k].name}</button>`).join('')}</div>
      </fieldset>
      <fieldset class="dp-set"><legend>② 날짜 · 버스</legend>
        <div class="dp-two">
          <label>날짜<input id="lg_date" type="date" value="${esc(r.log_date)}" /></label>
          <label>버스<select id="lg_bus"><option value="">—</option>${g.vehicles.map(v => `<option value="${esc(v.short_no)}"${v.short_no === r.vehicle_short_no ? ' selected' : ''}>${esc(v.short_no)} · ${esc(v.vtype)}</option>`).join('')}</select></label>
        </div>
        <label>기사 <small>(선택)</small><input id="lg_driver" value="${esc(r.driver || '')}" list="dl-lg-drivers" placeholder="이름" autocomplete="off" /></label>
      </fieldset>
      <fieldset class="dp-set"><legend>③ 금액 · 내용</legend>
        <div class="dp-two lg-money">
          <label>금액 (원)<input id="lg_amount" value="${r.amount ? won(r.amount) : ''}" inputmode="numeric" placeholder="영수증 금액" /></label>
          <label class="lg-liters">주유량 (L) <small>(선택)</small><input id="lg_liters" value="${esc(r.liters || '')}" inputmode="decimal" placeholder="예: 150" /></label>
        </div>
        <label class="lg-odo">계기판 km <small>(주행거리·연비 계산용)</small><input id="lg_odo" value="${r.odometer ? won(r.odometer) : ''}" inputmode="numeric" placeholder="예: 352,410" /></label>
        <label>메모<input id="lg_memo" value="${esc(r.memo || '')}" placeholder="예: 영동고속도로" /></label>
      </fieldset>
      ${row ? '<button type="button" class="d-delete" id="lgeDelete">이 기록 삭제</button>' : ''}`;
    $('dl-lg-drivers').innerHTML = g.drivers.filter(d => d.active).map(d => `<option value="${esc(d.name)}"></option>`).join('');
    syncKind();
    $('lgEditor').hidden = false; document.body.style.overflow = 'hidden';
  }
  function syncKind() {
    const on = $('lgeBody').querySelector('[data-group="kind"] .dp-chip.on'), k = on ? on.dataset.val : 'fuel';
    $('lg_memo').placeholder = (KIND[k] && KIND[k].eg) || '';
    $('lgeBody').querySelector('.lg-money').hidden = k === 'odo';
    $('lgeBody').querySelector('.lg-liters').hidden = k !== 'fuel';
    $('lgeBody').querySelector('.lg-odo').hidden = !(k === 'odo' || k === 'fuel');
  }
  const isFix = k => k === 'repair' || k === 'tire';   // 정비·타이어는 정비 내역 창(admin-fix.js)에서 적음
  A.openLog = async (k, no) => { if (isFix(k)) return A.openFix(null, { kind: k, bus: no }); if (A.loadGarage && !garage().vehicles.length) await A.loadGarage(); open(null, k); if (no && [...$('lg_bus').options].some(o => o.value === no)) $('lg_bus').value = no; };   // 대시보드에서 바로 입력
  const close = () => { $('lgEditor').hidden = true; document.body.style.overflow = ''; edit = null; };
  document.querySelectorAll('[data-lgclose]').forEach(el => el.addEventListener('click', close));
  $('lgeBody').addEventListener('click', async e => {
    const chip = e.target.closest('.dp-chip');
    if (chip && !edit && isFix(chip.dataset.val)) { const pre = { kind: chip.dataset.val, bus: $('lg_bus').value, date: $('lg_date').value }; close(); A.openFix(null, pre); return; }
    if (chip) { chip.parentElement.querySelectorAll('.dp-chip').forEach(c => c.classList.toggle('on', c === chip)); syncKind(); return; }
    if (e.target.id !== 'lgeDelete' || !edit) return;
    if (!confirm('이 기록을 삭제할까요?')) return;
    if (!DEMO) { const { error } = await sb.from('vehicle_logs').delete().eq('id', edit.id); if (error) { toast('삭제 실패: ' + error.message); return; } }
    logs = logs.filter(l => l.id !== edit.id); close(); render(); toast('삭제했습니다.'); document.dispatchEvent(new CustomEvent('admin:cost'));
  });
  $('lgeBody').addEventListener('change', e => {
    if (e.target.id === 'lg_amount' || e.target.id === 'lg_odo') { const n = digits(e.target.value); e.target.value = n ? won(n) : ''; }
    if (e.target.id === 'lg_driver') { const d = garage().drivers.find(x => x.name === e.target.value.trim()); if (d && d.vehicle_short_no && !$('lg_bus').value) $('lg_bus').value = d.vehicle_short_no; }
  });
  $('lgForm').addEventListener('submit', async e => {
    e.preventDefault();
    const on = $('lgeBody').querySelector('[data-group="kind"] .dp-chip.on'), kind = on ? on.dataset.val : 'fuel';
    const amount = kind === 'odo' ? 0 : Number(digits($('lg_amount').value) || 0);
    const odo = Number(digits($('lg_odo').value) || 0) || null;
    const liters = kind === 'fuel' && $('lg_liters').value.trim() ? parseFloat($('lg_liters').value.replace(/[^\d.]/g, '')) || null : null;
    if (!$('lg_bus').value) { toast('버스를 골라 주세요.'); return; }
    if (kind === 'odo' ? !odo : !amount) { toast(kind === 'odo' ? '계기판 km를 입력해 주세요.' : '금액을 입력해 주세요.'); return; }
    const rec = { log_date: $('lg_date').value || today(), vehicle_short_no: $('lg_bus').value, driver: $('lg_driver').value.trim() || null, kind, amount,
      liters, odometer: odo, memo: $('lg_memo').value.trim() || null };
    let saved = { ...(edit || {}), ...rec, id: edit ? edit.id : 'n' + Date.now() };
    if (!DEMO) {
      const q = edit ? sb.from('vehicle_logs').update(rec).eq('id', edit.id).select().single() : sb.from('vehicle_logs').insert(rec).select().single();
      const { data, error } = await q; if (error) { toast('저장 실패: ' + error.message); return; }
      saved = data;
    }
    if (saved.log_date.slice(0, 7) === month) { const i = logs.findIndex(l => l.id === saved.id); if (i >= 0) logs[i] = saved; else logs.unshift(saved); }
    else logs = logs.filter(l => l.id !== saved.id);
    logs.sort((a, b) => b.log_date.localeCompare(a.log_date));
    close(); render(); toast('저장했습니다.'); document.dispatchEvent(new CustomEvent('admin:cost'));
  });

  // ---------- 조작 ----------
  $('lgAdd').addEventListener('click', () => open(null));
  document.querySelectorAll('[data-lgquick]').forEach(b => b.addEventListener('click', () => (isFix(b.dataset.lgquick) ? A.openFix(null, { kind: b.dataset.lgquick, bus }) : open(null, b.dataset.lgquick))));
  $('lgRows').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; const l = logs.find(x => x.id === tr.dataset.id); if (isFix(l.kind)) A.openFix(l); else open(l); });
  document.addEventListener('admin:fix', async () => { if (started) { await load(); render(); } });
  $('lgPrev').addEventListener('click', async () => { month = addM(month, -1); await load(); render(); });
  $('lgNext').addEventListener('click', async () => { month = addM(month, 1); await load(); render(); });
  $('lgBus').addEventListener('change', e => { bus = e.target.value; render(); });

  // ---------- 출력 (A4 세로): 버스별 요약 + 날짜순 기록 + 서명란 ----------
  function printHTML() {
    const [y, m] = month.split('-');
    const list = logs.filter(l => !bus || l.vehicle_short_no === bus).slice().sort((a, b) => a.log_date.localeCompare(b.log_date) || String(a.vehicle_short_no).localeCompare(String(b.vehicle_short_no)));
    const byBus = {};
    list.forEach(l => {
      const k = l.vehicle_short_no || '(미지정)';
      const o = byBus[k] = byBus[k] || { no: k, fuel: 0, liters: 0, toll: 0, repair: 0, etc: 0, odo: [] };
      if (l.kind !== 'odo') o[col(l.kind)] += Number(l.amount || 0);
      if (l.kind === 'fuel' && l.liters) o.liters += Number(l.liters);
      if (l.odometer) o.odo.push(Number(l.odometer));
    });
    const rows = Object.values(byBus).sort((a, b) => a.no.localeCompare(b.no));
    const tot = rows.reduce((t, o) => { ['fuel', 'toll', 'repair', 'etc', 'liters'].forEach(k => { t[k] += o[k]; }); return t; }, { fuel: 0, toll: 0, repair: 0, etc: 0, liters: 0 });
    const all = tot.fuel + tot.toll + tot.repair + tot.etc;
    const v = bus ? garage().vehicles.find(x => x.short_no === bus) : null;
    const title = bus ? `${esc(bus)} 버스 운행일지` : '운행일지';
    const sub = `${y}년 ${+m}월${v ? ` · ${esc(v.plate || '')} · ${esc(v.vtype || '')}` : bus ? '' : ' · 전체 버스'}`;
    const dow = s => '일월화수목금토'[new Date(s + 'T00:00:00').getDay()];
    return `<header class="glp-head"><div><small>(주)홍익관광복지재단</small><h1>${title}</h1></div><p>${sub}<br />출력일 ${today().replace(/-/g, '.')}</p></header>
      <p class="glp-sum">기록 <b>${list.length}건</b> · 비용 합계 <b>${won(all)}원</b>${tot.liters ? ` · 주유량 <b>${tot.liters.toLocaleString('ko-KR')}L</b>` : ''}</p>
      <h2 class="lgp-h">버스별 비용 요약</h2>
      <table class="glp-table"><thead><tr><th>버스</th><th>주유·요소수</th><th>주유량</th><th>통행료·주차</th><th>정비·타이어</th><th>그 밖</th><th>합계</th><th>주행거리</th><th>연비</th></tr></thead><tbody>
        ${rows.map(o => { const km = o.odo.length > 1 ? Math.max(...o.odo) - Math.min(...o.odo) : null; return `<tr><td><b>${esc(o.no)}</b></td><td class="r">${won(o.fuel)}</td><td class="r">${o.liters ? o.liters.toLocaleString('ko-KR') + 'L' : '-'}</td><td class="r">${won(o.toll)}</td><td class="r">${won(o.repair)}</td><td class="r">${won(o.etc)}</td><td class="r"><b>${won(o.fuel + o.toll + o.repair + o.etc)}</b></td><td class="r">${km !== null ? km.toLocaleString('ko-KR') + 'km' : '-'}</td><td class="r">${km && o.liters ? (km / o.liters).toFixed(1) + 'km/L' : '-'}</td></tr>`; }).join('') || '<tr><td colspan="9">이 달에 입력된 기록이 없습니다.</td></tr>'}
      </tbody>${rows.length > 1 ? `<tfoot><tr><td><b>합계</b></td><td class="r"><b>${won(tot.fuel)}</b></td><td class="r">${tot.liters ? tot.liters.toLocaleString('ko-KR') + 'L' : '-'}</td><td class="r"><b>${won(tot.toll)}</b></td><td class="r"><b>${won(tot.repair)}</b></td><td class="r"><b>${won(tot.etc)}</b></td><td class="r"><b>${won(all)}</b></td><td colspan="2"></td></tr></tfoot>` : ''}</table>
      <h2 class="lgp-h">기록 목록 <small>(날짜순 · 금액 단위: 원)</small></h2>
      <table class="glp-table"><thead><tr><th>No</th><th>날짜</th><th>종류</th><th>버스</th><th>기사</th><th>금액</th><th>주유량</th><th>계기판</th><th>메모</th></tr></thead><tbody>
        ${list.map((l, i) => `<tr><td>${i + 1}</td><td>${+l.log_date.slice(5, 7)}/${+l.log_date.slice(8)} (${dow(l.log_date)})</td><td>${KIND[l.kind] ? KIND[l.kind].name : esc(l.kind)}</td><td>${esc(l.vehicle_short_no || '-')}</td><td>${esc(l.driver || '-')}</td>
          <td class="r">${l.kind === 'odo' ? '-' : won(l.amount)}</td><td class="r">${l.liters ? Number(l.liters) + 'L' : '-'}</td><td class="r">${l.odometer ? Number(l.odometer).toLocaleString('ko-KR') + 'km' : '-'}</td><td class="l">${esc([l.shop, l.memo].filter(Boolean).join(' · '))}</td></tr>`).join('') || '<tr><td colspan="9">기록이 없습니다.</td></tr>'}
      </tbody></table>
      <div class="glp-sign"><div><span>작성</span><i></i></div><div><span>확인</span><i></i></div></div>
      <p class="glp-foot">(주)홍익관광복지재단 · 02-3141-8500</p>`;
  }
  $('lgPrint').addEventListener('click', () => {
    $('lgPrintSheet').innerHTML = printHTML();
    document.body.classList.add('print-lg'); window.print();
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('print-lg'));

  let started = false;
  document.addEventListener('admin:tab', async e => {
    if (e.detail !== 'logs') return;
    if (!started) { started = true; if (A.loadGarage) await A.loadGarage(); }
    await load(); render();
  });

  function demo(mm = month) {
    const d = n => `${mm}-${pad(n)}`;
    return [
      { id: 'l1', log_date: d(3), vehicle_short_no: '3061', driver: '박재원', kind: 'fuel', amount: 285000, liters: 170, odometer: 352410, memo: '' },
      { id: 'l2', log_date: d(5), vehicle_short_no: '3061', driver: '박재원', kind: 'toll', amount: 18400, memo: '영동고속도로' },
      { id: 'l3', log_date: d(12), vehicle_short_no: '7573', driver: '황영환', kind: 'repair', amount: 420000, memo: '브레이크 패드' },
      { id: 'l4', log_date: d(20), vehicle_short_no: '3061', driver: '박재원', kind: 'fuel', amount: 262000, liters: 158, odometer: 353980 },
      { id: 'l5', log_date: d(6), vehicle_short_no: '2410', driver: '박재원', kind: 'fuel', amount: 310000, liters: 185, odometer: 410200 },
      { id: 'l6', log_date: d(18), vehicle_short_no: '2410', driver: '박재원', kind: 'fuel', amount: 298000, liters: 178, odometer: 411350 },
      { id: 'l7', log_date: d(9), vehicle_short_no: '5010', driver: '황영환', kind: 'etc', amount: 35000, memo: '세차' },
    ];
  }
  A.loadLogs = async (from, to) => {    // 대시보드에서 기간 비용 조회
    if (DEMO) { const out = []; for (let m = from.slice(0, 7); m <= to.slice(0, 7);) { out.push(...demo(m)); const [y, n] = m.split('-').map(Number); m = n === 12 ? `${y + 1}-01` : `${y}-${pad(n + 1)}`; } return out; }
    return A.allRows(() => sb.from('vehicle_logs').select('log_date,vehicle_short_no,driver,kind,amount,liters,odometer,memo').gte('log_date', from).lte('log_date', to).order('log_date').order('id'));
  };
})();
