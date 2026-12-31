// 홍익관광 관리자 — 차량·기사 (버스 현황표: 보험·할부·월 고정비 / 기사 관리표: 정규·예비기사, 이달 운행·지급 예정)
// 회사 보유 버스 목록 = 버스별 KPI의 기준. 기사 이달 운행은 배차표(dispatch_sheets)에서 이름으로 셉니다.
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const $ = id => document.getElementById(id);
  const VT = ['일반', '우등', '리프트'];
  const digits = v => String(v || '').replace(/\D/g, '');
  const shortNo = plate => digits(plate).slice(-4);
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const won = n => Math.round(Number(n) || 0).toLocaleString('ko-KR');
  const money = v => Number(digits(v) || 0);
  const daysLeft = s => s ? Math.round((new Date(s + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5) : null;
  function dueBadge(label, s, w = 30) {
    const n = daysLeft(s); if (n === null) return '';
    const cls = n < 0 ? 'due-over' : n <= w ? 'due-soon' : 'due-ok';
    const txt = n < 0 ? `${label.replace('만료', '')} 만료 ${-n}일 지남` : n <= w ? `${label} ${n}일 남음` : `${label} ~${s.slice(2).replace(/-/g, '.')}`;
    return `<span class="due ${cls}">${txt}</span>`;
  }
  function fmtPhone(v) { const d = digits(v); if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`; if (d.length === 10) return d.startsWith('02') ? `02-${d.slice(2, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`; return String(v || '').trim(); }

  // ---------- 버스 돈 계산 ----------
  const INS = { 월: ['매달', 1], 분기: ['분기마다', 3], 연: ['1년', 12] }, insOf = p => INS[p] || INS.연;   // 보험료 내는 방식: 이름, 몇 달 치인지
  const insMonthly = v => Number(v.insurance_fee || 0) / insOf(v.insurance_period)[1];
  const loanOn = v => Number(v.loan_monthly || 0) > 0 && (!v.loan_until || v.loan_until >= today());
  const loanLeft = v => { // 남은 개월(이번 달 포함)
    if (!v.loan_until) return null;
    const t = new Date(), e = new Date(v.loan_until + 'T00:00:00');
    return Math.max(0, (e.getFullYear() - t.getFullYear()) * 12 + e.getMonth() - t.getMonth() + 1);
  };
  const extraSum = v => (v.extra_costs || []).reduce((a, x) => a + Number(x.amount || 0), 0);
  const fixedOf = v => Math.round(insMonthly(v) + (loanOn(v) ? Number(v.loan_monthly) : 0) + extraSum(v));

  let vehicles = [], drivers = [], sub = 'vehicles', dfilter = 'all', vview = 'cards', edit = null, prof = null;
  let month = today().slice(0, 7), runs = {}, allRows = [], runsMonth = null, logsM = [], logsMonth = null;
  try { vview = localStorage.getItem('hongik_ga_view') || 'cards'; } catch (e) {}
  A.garage = () => ({ vehicles, drivers });   // 배차표·대시보드에서 사용

  function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); }
  async function load() {
    if (DEMO) {
      vehicles = [{ id: 'v1', photo_url: '../assets/img/lift-side.webp', photos: [{ slot: 'right', url: '../assets/img/lift-side.webp' }, { slot: 'front', url: '../assets/img/lift-gen-premium-front.webp' }, { slot: 'interior', url: '../assets/img/lift-interior-34.webp' }, { slot: 'seat', url: '../assets/img/interior-44.webp' }, { slot: 'lift', url: '../assets/img/lift-in-use.webp' }, { slot: 'wc', url: '../assets/img/lift-wheelchair-space.webp' }], plate: '경기77바3061', short_no: '3061', vtype: '리프트', model: '기아 그랜버드', seats: 28, wheelchair_seats: 6, year: 2019, reg_date: '2019-03-12', insurer: '전국버스공제조합', insurance_fee: 4800000, insurance_period: '연', insurance_until: addDays(20), inspection_until: addDays(200), checkup_until: addDays(12), age_until: addDays(900), fuel: '디젤', notice: '리프트 유압 소음 있음, 다음 점검 때 확인', memo: '복지관 정기 운행', loan_company: '현대캐피탈', loan_monthly: 2350000, loan_until: addDays(400), loan_day: 25, extra_costs: [{ name: '차고지비', amount: 150000 }, { name: 'GPS·통신', amount: 22000 }], active: true },
        { id: 'v2', photo_url: '../assets/img/fleet-premium-studio-v2.webp', plate: '경기70바7573', short_no: '7573', vtype: '우등', model: '기아 그랜버드', seats: 28, year: 2018, insurer: '전국버스공제조합', insurance_fee: 390000, insurance_period: '월', insurance_until: addDays(-3), inspection_until: addDays(-2), age_until: addDays(60), fuel: 'CNG', loan_monthly: 0, extra_costs: [{ name: '차고지비', amount: 150000 }], active: true },
        { id: 'v3', plate: '경기76자3468', short_no: '3468', vtype: '일반', model: '현대 유니버스', seats: 45, year: 2017, insurance_fee: 0, loan_company: 'KB캐피탈', loan_monthly: 1800000, loan_until: addDays(-40), extra_costs: [], active: true }];
      vehicles.forEach(v => { v.monthly_fixed = fixedOf(v); });
      drivers = [{ id: 'd1', name: '박재원', phone: '01012345678', vehicle_short_no: '3061', emp_type: '정규', monthly_pay: 3800000, can_vtypes: ['리프트', '일반'], active: true },
        { id: 'd2', name: '황영환', phone: '01023456789', vehicle_short_no: '7573', emp_type: '정규', monthly_pay: 3600000, can_vtypes: ['우등'], active: true },
        { id: 'd3', name: '김예비', phone: '01098765432', emp_type: '예비', daily_pay: 180000, can_vtypes: ['일반', '우등'], bank_account: '농협 000-0000-0000-00', active: true }];
      return;
    }
    const [v, d] = await Promise.all([
      sb.from('company_vehicles').select('*').order('sort_order').order('short_no'),
      sb.from('company_drivers').select('*').order('sort_order').order('name'),
    ]);
    if (v.error || d.error) { toast('차량·기사 목록을 불러오지 못했습니다.'); return; }
    vehicles = v.data || []; drivers = d.data || [];
  }
  A.loadGarage = async () => { await load(); return { vehicles, drivers }; };

  // 이달 배차표에서 기사별 운행 모으기 { 이름: [{date, car, origin, dest, client, kind}] }
  async function loadRuns() {
    if (runsMonth === month) return;
    const [y, m] = month.split('-').map(Number);
    const from = `${month}-01`, to = ymd(new Date(y, m, 0));
    let sheets = [];
    if (DEMO) {
      sheets = [1, 3, 4, 8, 15, 22].map(d => ({ sheet_date: `${month}-${pad(d)}`, rows: [
        { driver: '박재원', car: '3061', origin: '교하', dest: '세브란스', client: '(예시) 한빛복지관', kind: '통근', amount: '350,000' },
        { driver: d % 2 ? '김예비' : '황영환', car: d % 2 ? '3468' : '7573', origin: '마곡역', dest: '광화문', client: '(예시) 한빛테크', kind: '전세', amount: '600,000' }] }))
        .concat([{ sheet_date: `${month}-09`, rows: [{ driver: '이대타', car: '3468', origin: '서울', dest: '하나개', kind: '하나개' }] }]);
    } else {
      const { data, error } = await sb.from('dispatch_sheets').select('sheet_date,rows').gte('sheet_date', from).lte('sheet_date', to);
      if (error) { toast('배차표를 불러오지 못했습니다.'); return; }
      sheets = data || [];
    }
    runs = {}; allRows = [];
    sheets.sort((a, b) => a.sheet_date.localeCompare(b.sheet_date)).forEach(s => (s.rows || []).forEach(r => {
      const name = String(r.driver || '').trim();
      const x = { date: s.sheet_date, driver: name, car: r.car || '', origin: r.origin || '', dest: r.dest || '', client: r.client || '', kind: r.kind || '', amount: r.amount || '' };
      allRows.push(x);
      if (name) (runs[name] = runs[name] || []).push(x);
    }));
    runsMonth = month;
  }
  async function loadLogsM() {
    if (logsMonth === month || !A.loadLogs) return;
    const [y, m] = month.split('-').map(Number);
    logsM = await A.loadLogs(`${month}-01`, ymd(new Date(y, m, 0)));
    logsMonth = month;
  }
  const runDays = name => new Set((runs[name] || []).map(x => x.date)).size;
  const payOf = d => d.emp_type === '예비' ? Number(d.daily_pay || 0) * runDays(d.name) : Number(d.monthly_pay || 0);

  // ---------- 목록 ----------
  const card = (label, val, sub) => `<div class="kpi"><span>${label}</span><strong>${val}</strong><div class="kpi-sub">${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  const stdTxt = v => v.vtype === '리프트' && Number(v.std_seats) > 0 ? `일반으로 ${Number(v.std_seats)}석` : '';   // 시트를 채워 일반 버스로 쓸 때
  const seatTxt = v => [v.kind_label, v.seat_desc || (v.seats ? v.seats + '석' : ''), stdTxt(v), v.capacity ? `정원 ${v.capacity}명` : ''].filter(Boolean).join(' · ');
  const vtPill = t => `<span class="pill vt-${t === '리프트' ? 'lift' : t === '일반' ? 'std' : 'prem'}">${esc(t)}</span>${t === '리프트' ? '<span class="pill vt-std">일반 겸용</span>' : ''}`;
  function render() {
    document.querySelectorAll('#gaTabs .dp-chip').forEach(b => b.classList.toggle('on', b.dataset.sub === sub));
    document.querySelectorAll('#gaDFilter .dp-chip').forEach(b => b.classList.toggle('on', b.dataset.f === dfilter));
    $('gaAdd').textContent = sub === 'fix' ? '＋ 정비 내역 넣기' : sub === 'vendor' ? '＋ 거래처 추가' : sub === 'vehicles' ? '＋ 버스 추가' : '＋ 기사 추가'; $('gaAdd').hidden = sub === 'book';
    $('fxBar').hidden = sub !== 'fix'; $('vdBar').hidden = sub !== 'vendor'; $('gaPrint').textContent = ['fix', 'book', 'vendor'].includes(sub) ? '🖨️ 표로 출력' : '🖨️ 출력';
    $('gaDrvBar').hidden = sub !== 'drivers';
    $('gaVBar').hidden = sub !== 'vehicles';
    if (sub === 'fix') { $('gaAlert').hidden = true; A.renderFix(); } else if (sub === 'book') { renderAlert(); A.renderBook(); } else if (sub === 'vendor') { $('gaAlert').hidden = true; A.renderVendor(); } else if (sub === 'vehicles') renderVehicles(); else renderDrivers();
  }

  const duesOf = v => [dueBadge('보험', v.insurance_until), dueBadge('검사', v.inspection_until), dueBadge('점검', v.checkup_until), dueBadge('차량만료', v.age_until, 90)].filter(s => s && !s.includes('due-ok'));
  function renderAlert() {
    const alerts = vehicles.filter(v => v.active).flatMap(v => duesOf(v).map(b => `<b>${esc(v.short_no)}</b> ${b}`));
    $('gaAlert').innerHTML = alerts.length ? `⚠️ 확인이 필요한 차량: ${alerts.join(' · ')}` : '';
    $('gaAlert').hidden = !alerts.length;
  }
  function renderVehicles() {
    const on = vehicles.filter(v => v.active); renderAlert();
    const sum = f => on.reduce((a, v) => a + f(v), 0);
    const tIns = sum(insMonthly), tLoan = sum(v => loanOn(v) ? Number(v.loan_monthly) : 0), tExtra = sum(extraSum), tFixed = sum(fixedOf);
    $('gaCards').innerHTML = vehicles.length ? [
      card('운행 중 버스', `${on.length}대`, vehicles.length > on.length ? `쉬는 버스 ${vehicles.length - on.length}대` : '전체 운행 중'),
      card('한 달 고정비 합계', `${won(tFixed)}원`, `1년이면 ${won(tFixed * 12)}원`),
      card('보험료 <small>(한 달 기준)</small>', `${won(tIns)}원`, '분기 금액은 ÷3, 1년 금액은 ÷12로 계산'),
      card('할부금 <small>(한 달)</small>', `${won(tLoan)}원`, `할부 중 ${on.filter(loanOn).length}대`),
      card('기타 고정비 <small>(한 달)</small>', `${won(tExtra)}원`, '차고지비·GPS 등'),
    ].join('') : '';
    $('gaCards').hidden = !vehicles.length;
    $('gaFoot').textContent = '버스를 누르면 사진과 모든 정보(기사·보험·할부·이달 운행·비용)를 볼 수 있습니다 · 버스 번호(끝 4자리)가 배차표 차량번호와 연결됩니다';
    document.querySelectorAll('#gaVView .dp-chip').forEach(b => b.classList.toggle('on', b.dataset.v === vview));
    if (!vehicles.length) { $('gaList').innerHTML = '<div class="dp-empty"><p><b>등록된 버스가 없습니다.</b></p><p>＋ 버스 추가로 회사 버스를 한 대씩 등록하세요. 보험료·할부금을 넣으면 한 달 고정비가 자동으로 계산됩니다.</p></div>'; return; }
    $('gaList').innerHTML = vview === 'cards' ? vehicleCards() : vehicleTable(on, tIns, tLoan, tExtra, tFixed);
  }
  function vehicleCards() {
    return `<div class="ga-cards">${vehicles.map(v => {
      const drv = drivers.filter(d => d.vehicle_short_no === v.short_no && d.active).map(d => d.name).join(', ');
      const dues = duesOf(v).join(' ');
      return `<button type="button" class="ga-card${v.active ? '' : ' inactive'}" data-id="${v.id}">
        <div class="ga-card-img">${v.photo_url ? `<img src="${esc(v.photo_url)}" alt="${esc(v.short_no)} 버스 사진" loading="lazy" />` : '<span>📷<small>사진 없음</small></span>'}${v.active ? '' : '<em>쉼</em>'}${photoList(v).length > 1 ? `<i class="ga-card-cnt">📷 ${photoList(v).length}</i>` : ''}</div>
        <div class="ga-card-body">
          <div class="ga-card-top"><strong>${esc(v.short_no)}</strong>${vtPill(v.vtype)}</div>
          <p>${esc(v.plate)}</p>
          <p class="ga-card-sub">${[seatTxt(v), v.model || '', v.year ? v.year + '년식' : ''].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</p>
          <p class="ga-card-drv">👤 ${esc(drv || '기사 미지정')}</p>
          ${dues ? `<div class="ga-card-dues">${dues}</div>` : ''}
          <p class="ga-card-fixed">월 고정비 <b>${won(fixedOf(v))}원</b></p>
        </div></button>`;
    }).join('')}</div>`;
  }
  function vehicleTable(on, tIns, tLoan, tExtra, tFixed) {
    return `<table class="a-table dp-table ga-table"><thead><tr><th>번호</th><th>차량번호</th><th>차종 · 인승</th><th>모델 · 연식</th><th>주 기사</th><th>보험</th><th>할부</th><th>기타 (월)</th><th>월 고정비</th><th>정기검사</th><th>상태</th></tr></thead><tbody>${
      vehicles.map(v => {
        const drv = drivers.filter(d => d.vehicle_short_no === v.short_no && d.active).map(d => d.name).join(', ');
        const ins = Number(v.insurance_fee || 0);
        const insCell = ins || v.insurer || v.insurance_until
          ? `${ins ? `<b>${won(insMonthly(v))}원</b><small>${v.insurance_period === '월' ? '매달' : `${insOf(v.insurance_period)[0]} ${won(ins)}원`}${v.insurer ? ' · ' + esc(v.insurer) : ''}</small>` : esc(v.insurer || '')}${dueBadge('보험', v.insurance_until)}` : '-';
        const left = loanLeft(v);
        const loanCell = Number(v.loan_monthly || 0)
          ? (loanOn(v) ? `<b>${won(v.loan_monthly)}원</b><small>${v.loan_company ? esc(v.loan_company) + ' · ' : ''}${left !== null ? `${left}개월 남음 (~${v.loan_until.slice(2).replace(/-/g, '.')})` : ''}${v.loan_day ? ` · 매달 ${v.loan_day}일` : ''}</small>`
            : `<span class="due due-ok">완납</span><small>${v.loan_until ? v.loan_until.slice(2).replace(/-/g, '.') + ' 끝남' : ''}</small>`) : '-';
        const ex = v.extra_costs || [];
        return `<tr data-id="${v.id}" class="${v.active ? '' : 'inactive'}"><td class="no"><b>${esc(v.short_no)}</b></td>
          <td>${esc(v.plate)}${v.reg_date ? `<small>등록 ${v.reg_date.slice(2).replace(/-/g, '.')}</small>` : ''}</td>
          <td>${vtPill(v.vtype)}<small>${esc(seatTxt(v))}</small></td>
          <td>${esc(v.model || '-')}<small>${v.year ? v.year + '년식' : ''}</small></td><td>${esc(drv || '-')}</td>
          <td class="money">${insCell}</td><td class="money">${loanCell}</td>
          <td class="money">${ex.length ? `<b>${won(extraSum(v))}원</b><small>${ex.map(x => esc(x.name)).join(', ')}</small>` : '-'}</td>
          <td class="money ga-fixed"><b>${won(fixedOf(v))}원</b></td>
          <td>${dueBadge('검사', v.inspection_until) || '-'}</td>
          <td>${v.active ? '<span class="pill st-won">운행</span>' : '<span class="pill st-lost">쉼</span>'}</td></tr>`;
      }).join('')}</tbody>
      <tfoot><tr class="lg-total"><td colspan="5"><b>합계 (운행 중 ${on.length}대)</b></td><td class="money"><b>${won(tIns)}원</b></td><td class="money"><b>${won(tLoan)}원</b></td><td class="money"><b>${won(tExtra)}원</b></td><td class="money ga-fixed"><b>${won(tFixed)}원</b></td><td colspan="2"></td></tr></tfoot></table>`;
  }

  function renderDrivers() {
    const [y, m] = month.split('-');
    $('gaMonth').textContent = `${y}년 ${+m}월`;
    $('gaAlert').hidden = true;
    const list = drivers.filter(d => dfilter === 'all' || (d.emp_type || '정규') === dfilter)
      .sort((a, b) => (b.active - a.active) || ((a.emp_type === '예비') - (b.emp_type === '예비')) || a.name.localeCompare(b.name, 'ko'));
    const reg = drivers.filter(d => d.active && d.emp_type !== '예비'), spare = drivers.filter(d => d.active && d.emp_type === '예비');
    const sparePay = spare.reduce((a, d) => a + payOf(d), 0), spareDays = spare.reduce((a, d) => a + runDays(d.name), 0);
    const unknown = Object.keys(runs).filter(n => !drivers.some(d => d.name === n));
    $('gaCards').hidden = false;
    $('gaCards').innerHTML = [
      card('정규 기사', `${reg.length}명`, `월급 합계 ${won(reg.reduce((a, d) => a + Number(d.monthly_pay || 0), 0))}원`),
      card('예비 기사', `${spare.length}명`, '필요할 때 불러 쓰는 기사'),
      card(`${+m}월 예비기사 운행`, `${spareDays}일`, '배차표에 이름이 들어간 날 수'),
      card(`${+m}월 예비기사 지급 예정`, `${won(sparePay)}원`, '일당 × 운행일 수'),
    ].join('');
    $('gaFoot').textContent = '줄을 누르면 고칠 수 있습니다 · 운행일 수는 배차표 "기사 이름"으로 셉니다(같은 날 여러 건이어도 1일) · 이름을 배차표와 똑같이 적어 주세요';
    const warn = unknown.length ? `<p class="ga-alert">⚠️ 배차표에는 있는데 기사 목록에 없는 이름: <b>${unknown.map(esc).join(', ')}</b> — ＋ 기사 추가로 등록하면 운행일이 잡힙니다.</p>` : '';
    if (!drivers.length) { $('gaList').innerHTML = warn + '<div class="dp-empty"><p><b>등록된 기사가 없습니다.</b></p><p>＋ 기사 추가로 정규 기사와 예비 기사를 등록하세요. 예비 기사는 일당을 넣으면 이달 지급액이 자동 계산됩니다.</p></div>'; return; }
    $('gaList').innerHTML = warn + `<table class="a-table dp-table ga-table"><thead><tr><th>이름</th><th>연락처</th><th>주 버스 · 가능 차종</th><th>${+m}월 운행</th><th>급여 기준</th><th>${+m}월 지급 예정</th><th>면허 · 입사일</th><th>상태</th></tr></thead><tbody>${
      list.map(d => {
        const sp = d.emp_type === '예비', rs = runs[d.name] || [], days = runDays(d.name);
        return `<tr data-id="${d.id}" class="${d.active ? '' : 'inactive'}"><td><b>${esc(d.name)}</b><small><span class="pill ${sp ? 'ga-spare' : 'ga-reg'}">${sp ? '예비' : '정규'}</span></small></td>
          <td>${esc(fmtPhone(d.phone) || '-')}</td>
          <td>${esc(d.vehicle_short_no || '-')}<small>${(d.can_vtypes || []).map(esc).join(' · ')}</small></td>
          <td class="money">${days ? `<b>${days}일</b><small>${rs.length}건</small>` : '<span class="muted">-</span>'}</td>
          <td class="money">${sp ? (d.daily_pay ? `일당 <b>${won(d.daily_pay)}원</b>` : '<span class="todo">일당 미입력</span>') : (d.monthly_pay ? `월 <b>${won(d.monthly_pay)}원</b>` : '-')}</td>
          <td class="money ga-fixed">${payOf(d) ? `<b>${won(payOf(d))}원</b>` : '-'}</td>
          <td>${esc(d.license || '-')}<small>${d.joined_on ? d.joined_on.replace(/-/g, '.') + ' 입사' : ''}</small></td>
          <td>${d.active ? '<span class="pill st-won">근무</span>' : '<span class="pill st-lost">쉼</span>'}</td></tr>`;
      }).join('')}</tbody>
      <tfoot><tr class="lg-total"><td colspan="3"><b>합계</b></td><td class="money"><b>${list.reduce((a, d) => a + runDays(d.name), 0)}일</b></td><td></td><td class="money ga-fixed"><b>${won(list.filter(d => d.active).reduce((a, d) => a + payOf(d), 0))}원</b></td><td colspan="2"></td></tr></tfoot></table>`;
  }

  $('gaTabs').addEventListener('click', async e => { const b = e.target.closest('[data-sub]'); if (!b) return; sub = b.dataset.sub; if (sub === 'drivers') await loadRuns(); if (sub === 'fix') await A.loadFixes(); if (sub === 'vendor') await Promise.all([A.loadFixes(), A.loadVendors()]); render(); });
  $('gaDFilter').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { dfilter = b.dataset.f; render(); } });
  const shiftMonth = async d => { const [y, m] = month.split('-').map(Number); const t = new Date(y, m - 1 + d, 1); month = `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; await loadRuns(); render(); };
  $('gaPrev').addEventListener('click', () => shiftMonth(-1));
  $('gaNext').addEventListener('click', () => shiftMonth(1));
  $('gaList').addEventListener('click', e => {
    const el = e.target.closest('[data-id]'); if (!el) return;
    if (['fix', 'book', 'vendor'].includes(sub)) return;
    if (sub === 'vehicles') openProfile(vehicles.find(x => x.id === el.dataset.id));
    else open(drivers.find(x => x.id === el.dataset.id));
  });
  $('gaVView').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; vview = b.dataset.v; try { localStorage.setItem('hongik_ga_view', vview); } catch (er) {} render(); });
  $('gaAdd').addEventListener('click', () => (sub === 'fix' ? A.newFix() : sub === 'vendor' ? A.newVendor() : open(null)));
  $('gaExcel').addEventListener('click', async () => {
    let table = $('gaList').querySelector('table'), tmp = null;
    if (sub === 'drivers') {
      if (!drivers.length) { alert('먼저 기사를 등록해 주세요.'); return; }
      await loadRuns(); if (withSec()) secAll = await loadAllSecrets();
      tmp = document.createElement('div'); tmp.style.cssText = 'position:absolute;left:-99999px;top:0;';
      tmp.innerHTML = driverListHTML(); document.body.appendChild(tmp); table = tmp.querySelector('table');
    }
    if (!table && sub === 'vehicles' && vehicles.length) {   // 사진 보기 중이면 표를 잠깐 만들어서 저장
      const on = vehicles.filter(v => v.active), sum = f => on.reduce((a, v) => a + f(v), 0);
      tmp = document.createElement('div'); tmp.style.cssText = 'position:absolute;left:-99999px;top:0;';
      tmp.innerHTML = vehicleTable(on, sum(insMonthly), sum(v => loanOn(v) ? Number(v.loan_monthly) : 0), sum(extraSum), sum(fixedOf));
      document.body.appendChild(tmp); table = tmp.querySelector('table');
    }
    if (sub === 'vendor') { table = null; if (A.vendorCount()) { tmp = document.createElement('div'); tmp.style.cssText = 'position:absolute;left:-99999px;top:0;'; tmp.innerHTML = A.vendorPrintHTML(); document.body.appendChild(tmp); table = tmp.querySelector('table'); } }
    if (sub === 'book' && vehicles.length) { tmp = document.createElement('div'); tmp.style.cssText = 'position:absolute;left:-99999px;top:0;'; tmp.innerHTML = A.bookPrintHTML(); document.body.appendChild(tmp); table = tmp.querySelector('table'); }
    if (sub === 'fix' && table) { tmp = document.createElement('div'); tmp.style.cssText = 'position:absolute;left:-99999px;top:0;'; tmp.innerHTML = A.fixPrintHTML(); document.body.appendChild(tmp); table = tmp.querySelector('table'); }
    if (!table) { alert(sub === 'fix' ? '저장할 정비 내역이 없습니다.' : '먼저 등록해 주세요.'); return; }
    const title = sub === 'fix' ? `홍익관광복지재단 ${A.fixTitle()}` : sub === 'vendor' ? `홍익관광복지재단 부품 거래처 (${today()})` : sub === 'book' ? `홍익관광복지재단 차량 관리대장 (${today()})` : sub === 'vehicles' ? `홍익관광복지재단 버스 현황표 (${today()})` : `홍익관광복지재단 기사 관리표 (${$('gaMonth').textContent})`;
    const cellsOf = tr => [...tr.children].map(c => `<${c.tagName.toLowerCase()}${c.colSpan > 1 ? ` colspan="${c.colSpan}"` : ''}>${esc(c.innerText.replace(/\s*\n+\s*/g, ' / ').trim())}</${c.tagName.toLowerCase()}>`).join('');
    const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><style>td,th{border:1px solid #999;padding:4px 6px;mso-number-format:"\\@";}th{background:#EEF0F3;}</style></head><body><table>
      <tr><td colspan="15" style="font-size:16px;font-weight:bold;border:none;">${esc(title)}</td></tr>
      ${[...table.querySelectorAll('tr')].map(tr => `<tr>${cellsOf(tr)}</tr>`).join('')}</table></body></html>`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel' }));
    a.download = `${sub === 'fix' ? '정비내역_' + today() : sub === 'vendor' ? '부품거래처_' + today() : sub === 'book' ? '차량관리대장_' + today() : sub === 'vehicles' ? '버스현황표_' + today() : '기사관리표_' + month}.xls`; document.body.appendChild(a); a.click(); a.remove();
    if (tmp) tmp.remove();
  });

  // ---------- 버스 사진 여러 장 (중고차 앱처럼 칸마다) ----------
  const SLOTS = [['front', '앞모습'], ['right', '오른쪽 옆 (출입문 쪽)'], ['left', '왼쪽 옆'], ['rear', '뒷모습'],
    ['interior', '실내 (앞에서)'], ['interior2', '실내 (뒤에서)'], ['seat', '좌석'], ['dash', '운전석 · 계기판'],
    ['lift', '휠체어 문 · 리프트', 'lift'], ['wc', '휠체어 고정 공간', 'lift'], ['trunk', '짐칸'], ['studio', '스튜디오 (손님용)']];
  const SLOT_NAME = Object.fromEntries(SLOTS.map(s => [s[0], s[1]])); SLOT_NAME.etc = '기타';
  const ORDER = [...SLOTS.map(s => s[0]), 'etc'];
  function photoList(v) {
    const ps = (v.photos || []).filter(p => p && p.url);
    if (!ps.length && v.photo_url) return [{ slot: 'etc', url: v.photo_url }];   // 예전 사진 1장
    return ps.slice().sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot));
  }
  const gallery = v => { const l = photoList(v), i = l.findIndex(p => p.url === v.photo_url); if (i > 0) l.unshift(l.splice(i, 1)[0]); return l; };
  const slotsFor = v => SLOTS.filter(s => !s[2] || v.vtype === '리프트' || (v.photos || []).some(p => p.slot === s[0]));
  let gpSel = 0, upSlot = 'etc', upReplace = null;

  // ---------- 출력: 기사 관리표 · 버스 현황표 (A4 가로) / 기사 운행 명세 (A4 세로) ----------
  const ymLabel = () => { const [y, m] = month.split('-'); return `${y}년 ${+m}월`; };
  const pHead = (title, sub) => `<header class="glp-head"><div><small>(주)홍익관광복지재단</small><h1>${title}</h1></div><p>${sub}<br />출력일 ${today().replace(/-/g, '.')}</p></header>`;
  const pFoot = '<p class="glp-foot">(주)홍익관광복지재단 · 02-3141-8500</p>';
  let secAll = null;
  async function loadAllSecrets() {
    if (DEMO) return Object.fromEntries(drivers.filter(d => d.name === '박재원').map(d => [d.id, { rrn: '630728-1******', license_no: '11-11-******-40' }]));
    const { data, error } = await sb.from('company_driver_secrets').select('driver_id,rrn,license_no');
    if (error) { toast('주민등록번호·면허번호를 불러오지 못했습니다: ' + error.message); return {}; }
    return Object.fromEntries((data || []).map(x => [x.driver_id, x]));
  }
  const withSec = () => $('gaIncSec') && $('gaIncSec').checked;
  function driverListHTML() {
    const sec = withSec() ? (secAll || {}) : null;
    const list = drivers.filter(d => dfilter === 'all' || (d.emp_type || '정규') === dfilter)
      .sort((a, b) => (b.active - a.active) || ((a.emp_type === '예비') - (b.emp_type === '예비')) || a.name.localeCompare(b.name, 'ko'));
    const on = list.filter(d => d.active);
    const regN = on.filter(d => d.emp_type !== '예비').length, spN = on.length - regN;
    const total = on.reduce((a, d) => a + payOf(d), 0), days = list.reduce((a, d) => a + runDays(d.name), 0);
    const fil = dfilter === 'all' ? '전체' : dfilter + ' 기사';
    return pHead('기사 관리표', `${ymLabel()} · ${fil}`) + `
      <p class="glp-sum">정규 <b>${regN}명</b> · 예비 <b>${spN}명</b> · ${ymLabel()} 운행 합계 <b>${days}일</b> · 지급 예정 합계 <b>${won(total)}원</b></p>
      <table class="glp-table${sec ? ' glp-wide' : ''}"><thead><tr><th>No</th><th>이름</th><th>구분</th><th>연락처</th><th>주 버스</th><th>가능 차종</th><th>운행</th><th>급여 기준</th><th>지급 예정</th><th>지급 계좌</th><th>면허</th>${sec ? '<th>주민등록번호</th><th>면허번호</th>' : ''}<th>입사일</th><th>상태</th></tr></thead><tbody>
      ${list.map((d, i) => { const sp = d.emp_type === '예비', rs = runs[d.name] || [];
        return `<tr class="${d.active ? '' : 'off'}"><td>${i + 1}</td><td class="l"><b>${esc(d.name)}</b></td><td>${sp ? '예비' : '정규'}</td><td>${esc(fmtPhone(d.phone) || '-')}</td><td>${esc(d.vehicle_short_no || '-')}</td>
          <td>${esc((d.can_vtypes || []).join(', ') || '-')}</td><td>${rs.length ? `${runDays(d.name)}일 (${rs.length}건)` : '-'}</td>
          <td class="r">${sp ? (d.daily_pay ? `일당 ${won(d.daily_pay)}` : '일당 미입력') : (d.monthly_pay ? `월 ${won(d.monthly_pay)}` : '-')}</td>
          <td class="r"><b>${payOf(d) ? won(payOf(d)) : '-'}</b></td><td class="l">${esc(d.bank_account || '-')}</td><td>${esc(d.license || '-')}</td>${sec ? `<td>${esc((sec[d.id] || {}).rrn || '-')}</td><td>${esc((sec[d.id] || {}).license_no || '-')}</td>` : ''}
          <td>${d.joined_on ? esc(d.joined_on.replace(/-/g, '.')) : '-'}</td><td>${d.active ? '근무' : '쉼'}</td></tr>`; }).join('')
        || `<tr><td colspan="${sec ? 15 : 13}">등록된 기사가 없습니다.</td></tr>`}
      </tbody><tfoot><tr><td colspan="6"><b>합계 (근무 중 ${on.length}명)</b></td><td><b>${days}일</b></td><td></td><td class="r"><b>${won(total)}</b></td><td colspan="${sec ? 6 : 4}"></td></tr></tfoot></table>
      <p class="glp-note">※ 운행일 수는 배차표의 기사 이름 기준(같은 날 여러 건이어도 1일). 예비 기사 지급 예정 = 일당 × 운행일 수. 금액 단위: 원</p>` + pFoot;
  }
  function vehicleListHTML() {
    const on = vehicles.filter(v => v.active), sum = f => on.reduce((a, v) => a + f(v), 0);
    const tmp = document.createElement('div');
    tmp.innerHTML = vehicleTable(on, sum(insMonthly), sum(v => loanOn(v) ? Number(v.loan_monthly) : 0), sum(extraSum), sum(fixedOf));
    const rows = [...tmp.querySelectorAll('tr')].map(tr => `<tr class="${tr.classList.contains('inactive') ? 'off' : ''}">${[...tr.children].map(c => { const tag = c.tagName.toLowerCase();
      const txt = [...c.childNodes].map(n => (n.textContent || '').trim()).filter(Boolean).map(esc).join('<br />');
      return `<${tag}${c.colSpan > 1 ? ` colspan="${c.colSpan}"` : ''}>${txt || '-'}</${tag}>`; }).join('')}</tr>`);
    return pHead('버스 현황표', `운행 중 ${on.length}대 / 전체 ${vehicles.length}대`) + `
      <p class="glp-sum">한 달 고정비 합계 <b>${won(sum(fixedOf))}원</b> (1년 ${won(sum(fixedOf) * 12)}원) · 보험료(월) <b>${won(sum(insMonthly))}원</b> · 할부금(월) <b>${won(sum(v => loanOn(v) ? Number(v.loan_monthly) : 0))}원</b></p>
      <table class="glp-table glp-bus"><thead>${rows[0]}</thead><tbody>${rows.slice(1, -1).join('')}</tbody><tfoot>${rows[rows.length - 1]}</tfoot></table>` + pFoot;
  }
  function stmtHTML(d, s) {
    const rs = runs[d.name] || [], sp = d.emp_type === '예비', days = runDays(d.name);
    return `<div class="glp-stmt">` + pHead(`${esc(d.name)} 기사 운행 명세`, `${ymLabel()} · ${sp ? '예비 기사' : '정규 기사'}`) + `
      <table class="glp-info"><tr><th>이름</th><td>${esc(d.name)}</td><th>연락처</th><td>${esc(fmtPhone(d.phone) || '-')}</td></tr>
        <tr><th>구분</th><td>${sp ? '예비 기사' : '정규 기사'}</td><th>지급 계좌</th><td>${esc(d.bank_account || '-')}</td></tr>${s ? `<tr><th>주민등록번호</th><td>${esc(s.rrn || '-')}</td><th>면허번호</th><td>${esc(s.license_no || '-')}</td></tr>` : ''}</table>
      <table class="glp-table"><thead><tr><th>No</th><th>날짜</th><th>버스</th><th>구간</th><th>업체</th><th>종류</th></tr></thead><tbody>
        ${rs.map((x, i) => `<tr><td>${i + 1}</td><td>${x.date.slice(5).replace('-', '/')} (${'일월화수목금토'[new Date(x.date + 'T00:00:00').getDay()]})</td><td>${esc(x.car || '-')}</td><td class="l">${esc([x.origin, x.dest].filter(Boolean).join(' → ') || '-')}</td><td class="l">${esc(x.client || '-')}</td><td>${esc(x.kind || '-')}</td></tr>`).join('')
          || '<tr><td colspan="6">이달 배차표에 운행 기록이 없습니다.</td></tr>'}
      </tbody></table>
      <table class="glp-info glp-pay">
        <tr><th>운행일 수</th><td>${days}일 (${rs.length}건)</td></tr>
        ${sp ? `<tr><th>일당</th><td>${d.daily_pay ? won(d.daily_pay) + '원' : '미입력'}</td></tr><tr class="sum"><th>지급액</th><td>${won(payOf(d))}원 <small>(일당 × 운행일 수)</small></td></tr>`
             : `<tr><th>월 급여</th><td>${d.monthly_pay ? won(d.monthly_pay) + '원' : '-'}</td></tr>`}
      </table>
      <div class="glp-sign"><div><span>작성</span><i></i></div><div><span>확인 (기사)</span><i></i></div><div><span>지급일</span><i></i></div></div>` + pFoot + '</div>';
  }
  function printSheet(html, kind) {
    const s = $('gaPrintSheet');
    s.innerHTML = html; s.dataset.kind = kind;
    document.body.classList.add('print-ga'); window.print();
  }
  window.addEventListener('afterprint', () => document.body.classList.remove('print-ga'));
  $('gaPrint').addEventListener('click', async () => {
    if (sub === 'fix') A.printFix();
    else if (sub === 'vendor') { if (!A.vendorCount()) { alert('출력할 거래처가 없습니다.'); return; } printSheet(A.vendorPrintHTML(), 'list'); }
    else if (sub === 'book') { if (!vehicles.length) { alert('먼저 버스를 등록해 주세요.'); return; } A.printBook(); }
    else if (sub === 'drivers') { await loadRuns(); if (withSec()) secAll = await loadAllSecrets(); printSheet(driverListHTML(), 'list'); }
    else { if (!vehicles.length) { alert('먼저 버스를 등록해 주세요.'); return; } printSheet(vehicleListHTML(), 'list'); }
  });

  // ---------- 버스 프로필 (사진 + 모든 정보 한 화면) ----------
  const LOGK = { fuel: '⛽ 주유', toll: '🛣️ 통행료·주차', repair: '🔧 정비·수리', etc: '🧾 기타', odo: '📏 계기판' };
  const amountOf = a => (/^[\d,\s원]+$/.test(String(a || '').trim()) ? Number(digits(a) || 0) : 0);
  const sameCar = (car, no) => shortNo(car) === no;
  const row2 = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  async function openProfile(v) {
    if (!v) return;
    prof = v; gpSel = 0;
    $('gpTitle').textContent = `${v.short_no} 버스`;
    $('gpBody').innerHTML = '<p class="muted" style="padding:20px">불러오는 중…</p>';
    $('gaProfile').hidden = false; document.body.style.overflow = 'hidden';
    await Promise.all([loadRuns(), loadLogsM(), A.loadFixes()]);
    if (prof !== v) return;
    renderProfile();
  }
  function renderProfile() {
    const v = prof; if (!v) return;
    const [y, m] = month.split('-');
    const drv = drivers.filter(d => d.vehicle_short_no === v.short_no);
    const rs = allRows.filter(x => sameCar(x.car, v.short_no));
    const days = new Set(rs.map(x => x.date)).size, rev = rs.reduce((a, x) => a + amountOf(x.amount), 0);
    const lg = logsM.filter(l => l.vehicle_short_no === v.short_no);
    const cost = lg.filter(l => l.kind !== 'odo').reduce((a, l) => a + Number(l.amount || 0), 0);
    const fixed = fixedOf(v), left = loanLeft(v), ex = v.extra_costs || [];
    const ins = Number(v.insurance_fee || 0);
    const gal = gallery(v); if (gpSel >= gal.length) gpSel = 0;
    const cur = gal[gpSel];
    $('gpBody').innerHTML = `
      <div class="gp-hero">
        <div class="gp-gallery">
          <div class="gp-photo">${cur ? `<button type="button" class="gp-main" data-lb="${gpSel}" aria-label="사진 크게 보기"><img src="${esc(cur.url)}" alt="${esc(v.short_no)} ${esc(SLOT_NAME[cur.slot] || '')}" /></button>
            <span class="gp-tag">${esc(SLOT_NAME[cur.slot] || '기타')}${cur.url === v.photo_url ? ' · ⭐ 대표' : ''}</span><span class="gp-cnt">⤢ ${gpSel + 1} / ${gal.length}</span>`
            : '<button type="button" class="gp-empty" data-up="front">📷<small>아직 사진이 없습니다<br />눌러서 앞모습부터 올리세요</small></button>'}</div>
          ${gal.length > 1 ? `<div class="gp-thumbs">${gal.map((p, i) => `<button type="button" class="gp-thumb${i === gpSel ? ' on' : ''}" data-sel="${i}" aria-label="${esc(SLOT_NAME[p.slot] || '기타')}"><img src="${esc(p.url)}" alt="" loading="lazy" /></button>`).join('')}</div>` : ''}
        </div>
        <div class="gp-id">
          <div class="gp-no"><strong>${esc(v.short_no)}</strong>${vtPill(v.vtype)}${v.active ? '<span class="pill st-won">운행</span>' : '<span class="pill st-lost">쉼</span>'}</div>
          <p class="gp-plate">${esc(v.plate)}</p>
          <p class="gp-model">${[v.model, v.year ? v.year + '년식' : '', seatTxt(v)].filter(Boolean).map(esc).join(' · ') || '-'}</p>
          <div class="gp-dues">${dueBadge('보험', v.insurance_until)} ${dueBadge('검사', v.inspection_until)}</div>
          <div class="gp-fixed">한 달 고정비 <b>${won(fixed)}원</b></div>
          ${A.vdocBtn(v)}
        </div>
      </div>
      <p class="muted gp-status" id="gpStatus"></p>

      <section class="gp-sec"><h3>📷 사진 <small>${gal.length}장 · 빈 칸을 누르면 올라갑니다 (휴대폰은 바로 촬영 가능)</small><span class="fx-add"><button type="button" class="btn btn-primary" id="gpSend">✉️ 이 버스 사진 보내기</button></span></h3>
        <div class="gp-slots">
          ${slotsFor(v).map(([k, label]) => slotTile(v, k, label, (v.photos || []).find(p => p.slot === k) || (k === 'etc' ? null : null))).join('')}
          ${photoList(v).filter(p => p.slot === 'etc').map(p => slotTile(v, 'etc', '기타', p)).join('')}
          <button type="button" class="gp-slot gp-slot-empty gp-slot-more" data-up="etc"><span>＋</span><b>기타 사진</b><small>여러 장 한꺼번에</small></button>
        </div>
      </section>

      ${A.vdocSection(v)}

      <section class="gp-sec"><h3>👤 담당 기사 <span class="fx-add"><button type="button" class="a-btn" id="gpDrv">기사 바꾸기</button></span></h3>
        ${drv.length ? `<ul class="gp-drivers">${drv.map(d => `<li class="${d.active ? '' : 'inactive'}"><b>${esc(d.name)}</b><span class="pill ${d.emp_type === '예비' ? 'ga-spare' : 'ga-reg'}">${d.emp_type === '예비' ? '예비' : '정규'}</span>${d.phone ? `<a href="tel:${esc(digits(d.phone))}">📞 ${esc(fmtPhone(d.phone))}</a>` : ''}</li>`).join('')}</ul>` : '<p class="muted">담당 기사가 없습니다. 기사 바꾸기를 눌러 고르세요.</p>'}
      </section>

      <div class="gp-grid">
        <section class="gp-sec"><h3>🛡️ 보험</h3><dl class="gp-dl">
          ${row2('보험사', esc(v.insurer || '-'))}
          ${row2('보험료', ins ? `${won(ins)}원 <small>(${insOf(v.insurance_period)[0]} · 한 달 ${won(insMonthly(v))}원)</small>` : '-')}
          ${row2('보험 만료', v.insurance_until ? esc(v.insurance_until.replace(/-/g, '.')) : '-')}
        </dl></section>
        <section class="gp-sec"><h3>💳 할부</h3><dl class="gp-dl">
          ${Number(v.loan_monthly || 0) ? `
          ${row2('할부 회사', esc(v.loan_company || '-'))}
          ${row2('한 달 할부금', `${won(v.loan_monthly)}원${v.loan_day ? ` <small>(매달 ${v.loan_day}일)</small>` : ''}`)}
          ${row2('끝나는 날', v.loan_until ? `${esc(v.loan_until.replace(/-/g, '.'))} <small>${loanOn(v) ? `(${left}개월 남음 · 남은 금액 약 ${won(left * v.loan_monthly)}원)` : '(완납)'}</small>` : '-')}` : row2('할부', '없음')}
        </dl></section>
      </div>

      ${A.bookSection(v)}

      ${A.fixSection(v.short_no)}

      <section class="gp-sec"><h3>🧾 한 달 고정비 내역</h3><dl class="gp-dl">
        ${row2('보험료 (한 달 환산)', `${won(insMonthly(v))}원`)}
        ${row2('할부금', loanOn(v) ? `${won(v.loan_monthly)}원` : '0원')}
        ${ex.map(x => row2(esc(x.name || '기타'), `${won(x.amount)}원`)).join('')}
        ${row2('<b>합계</b>', `<b>${won(fixed)}원</b> <small>(1년 ${won(fixed * 12)}원)</small>`)}
      </dl></section>

      <section class="gp-sec"><h3>🚌 ${y}년 ${+m}월 운행 <small>(배차표 기준)</small>
        <span class="gp-mnav"><button type="button" class="a-btn" data-gpm="-1" aria-label="전달">◀</button><button type="button" class="a-btn" data-gpm="1" aria-label="다음 달">▶</button></span></h3>
        <div class="kpis gp-kpis">
          ${card('운행일', `${days}일`, `${rs.length}건`)}
          ${card('배차표 금액', `${won(rev)}원`, '하나개 매출은 대시보드에서')}
          ${card('운행일지 비용', `${won(cost)}원`, `${lg.filter(l => l.kind !== 'odo').length}건`)}
          ${card('고정비 (한 달)', `${won(fixed)}원`, '')}
        </div>
        ${rs.length ? `<div class="a-table-wrap"><table class="a-table ga-runs"><thead><tr><th>날짜</th><th>기사</th><th>구간</th><th>업체</th><th>금액</th></tr></thead><tbody>${rs.map(x => `<tr><td>${x.date.slice(5).replace('-', '/')}</td><td>${esc(x.driver || '-')}</td><td>${esc([x.origin, x.dest].filter(Boolean).join(' → ') || x.kind || '-')}</td><td>${esc(x.client || '-')}</td><td>${amountOf(x.amount) ? won(amountOf(x.amount)) + '원' : esc(x.amount || '-')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">이달 배차표에 이 버스 번호가 없습니다.</p>'}
      </section>

      <section class="gp-sec"><h3>⛽ ${+m}월 비용 기록 <small>(운행일지)</small></h3>
        ${lg.length ? `<div class="a-table-wrap"><table class="a-table ga-runs"><thead><tr><th>날짜</th><th>종류</th><th>금액</th><th>주유량 · 계기판</th></tr></thead><tbody>${lg.slice().sort((a, b) => a.log_date.localeCompare(b.log_date)).map(l => `<tr><td>${l.log_date.slice(5).replace('-', '/')}</td><td>${LOGK[l.kind] || esc((A.COSTS.find(c => c.k === l.kind) || {}).name || l.kind)}</td><td>${l.kind === 'odo' ? '-' : won(l.amount) + '원'}</td><td>${[l.liters ? l.liters + 'L' : '', l.odometer ? won(l.odometer) + 'km' : ''].filter(Boolean).join(' · ') || '-'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">이달 운행일지 기록이 없습니다.</p>'}
      </section>`;
  }
  function slotTile(v, k, label, p) {
    if (!p) return `<button type="button" class="gp-slot gp-slot-empty" data-up="${k}"><span>＋</span><b>${esc(label)}</b></button>`;
    const cover = p.url === v.photo_url;
    return `<div class="gp-slot${cover ? ' cover' : ''}"><button type="button" class="gp-slot-img" data-lbu="${esc(p.url)}" aria-label="${esc(label)} 크게 보기"><img src="${esc(p.url)}" alt="" loading="lazy" />${cover ? '<i>⭐ 대표</i>' : ''}</button>
      <b>${esc(label)}</b>
      <div class="gp-slot-acts"><button type="button" class="a-btn" data-up="${k}" data-rep="${esc(p.url)}">바꾸기</button>${cover ? '' : `<button type="button" class="a-btn" data-cover="${esc(p.url)}" title="대표 사진으로">⭐</button>`}<button type="button" class="a-btn" data-del="${esc(p.url)}" aria-label="사진 지우기">🗑</button></div></div>`;
  }
  const gFile = url => url && url.includes('/site-media/garage/') ? url.split('/site-media/')[1] : null;
  const removeFiles = urls => { const ps = urls.map(gFile).filter(Boolean); if (ps.length && !DEMO) sb.storage.from('site-media').remove(ps); };
  async function savePhotos(v, photos, cover) {
    if (!cover || !photos.some(p => p.url === cover)) cover = (['front', 'right', 'left'].map(s => photos.find(p => p.slot === s)).find(Boolean) || photos[0] || {}).url || null;
    if (!DEMO) { const { error } = await sb.from('company_vehicles').update({ photos, photo_url: cover }).eq('id', v.id); if (error) throw error; }
    v.photos = photos; v.photo_url = cover;
  }

  // 사진 크게 보기 (← → 키, 밀어서 넘기기)
  const lb = document.createElement('div');
  lb.className = 'gp-lb'; lb.hidden = true;
  lb.innerHTML = '<button type="button" class="gp-lb-x" aria-label="닫기">✕</button><button type="button" class="gp-lb-nav" data-d="-1" aria-label="이전 사진">‹</button><figure><img alt="" /><figcaption></figcaption></figure><button type="button" class="gp-lb-nav" data-d="1" aria-label="다음 사진">›</button>';
  document.body.appendChild(lb);
  let lbI = 0, lbX = null;
  function lbShow() { const l = gallery(prof), p = l[lbI]; if (!p) return; lb.querySelector('img').src = p.url; lb.querySelector('figcaption').textContent = `${prof.short_no} · ${SLOT_NAME[p.slot] || '기타'}   ${lbI + 1} / ${l.length}`; }
  const lbStep = d => { const n = gallery(prof).length; lbI = (lbI + d + n) % n; lbShow(); };
  const lbOpen = i => { lbI = i; lbShow(); lb.hidden = false; };
  lb.addEventListener('click', e => { const nb = e.target.closest('[data-d]'); if (nb) { lbStep(+nb.dataset.d); return; } if (e.target === lb || e.target.closest('.gp-lb-x')) lb.hidden = true; });
  document.addEventListener('keydown', e => { if (lb.hidden) return; if (e.key === 'Escape') lb.hidden = true; if (e.key === 'ArrowLeft') lbStep(-1); if (e.key === 'ArrowRight') lbStep(1); });
  lb.addEventListener('touchstart', e => { lbX = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => { if (lbX === null) return; const dx = e.changedTouches[0].clientX - lbX; if (Math.abs(dx) > 40) lbStep(dx < 0 ? 1 : -1); lbX = null; });

  const closeProfile = () => { $('gaProfile').hidden = true; document.body.style.overflow = ''; prof = null; };
  document.querySelectorAll('[data-gpclose]').forEach(el => el.addEventListener('click', closeProfile));
  $('gpEdit').addEventListener('click', () => { const v = prof; closeProfile(); sub = 'vehicles'; open(v); });
  $('gpBody').addEventListener('click', e => { if (!e.target.closest('#gpSend')) return; const id = prof.id; closeProfile(); A.sendBus(id); });
  $('gpBody').addEventListener('click', e => { if (!e.target.closest('#gpDrv')) return; const v = prof; closeProfile(); sub = 'vehicles'; open(v); $('ga_driver').scrollIntoView({ block: 'center' }); $('ga_driver').focus(); });

  // ---------- 버스 프로필 출력 (A4 세로 한 장) ----------
  function printHTML(v) {
    const [y, m] = month.split('-');
    const gal = gallery(v), drv = drivers.filter(d => d.vehicle_short_no === v.short_no);
    const rs = allRows.filter(x => sameCar(x.car, v.short_no));
    const lg = logsM.filter(l => l.vehicle_short_no === v.short_no && l.kind !== 'odo');
    const ins = Number(v.insurance_fee || 0), left = loanLeft(v), ex = v.extra_costs || [];
    const dot = s => s ? esc(s.replace(/-/g, '.')) : '-';
    const tr = (k, val) => `<tr><th>${k}</th><td>${val}</td></tr>`;
    const box = (title, rows) => `<div class="gpp-box"><h3>${title}</h3><table>${rows}</table></div>`;
    const photo = (p, big) => `<figure class="${big ? 'big' : ''}"><img src="${esc(p.url)}" alt="" /><figcaption>${esc(SLOT_NAME[p.slot] || '기타')}${p.url === v.photo_url ? ' (대표)' : ''}</figcaption></figure>`;
    return `
      <header class="gpp-head"><div><small>(주)홍익관광복지재단 · 버스 프로필</small><h1>${esc(v.short_no)} <span>${esc(v.plate)}</span></h1></div>
        <p>${esc(v.vtype)} · ${v.active ? '운행 중' : '쉬는 중'}<br />출력일 ${today().replace(/-/g, '.')}</p></header>
      ${gal.length ? `<div class="gpp-photos n${Math.min(gal.length, 7)}">${gal.slice(0, 7).map((p, i) => photo(p, i === 0)).join('')}</div>${gal.length > 7 ? `<p class="gpp-more">사진 ${gal.length - 7}장 더 있음 (관리자 화면에서 확인)</p>` : ''}` : '<p class="gpp-nophoto">등록된 사진이 없습니다.</p>'}
      <div class="gpp-grid">
        ${box('기본 정보', tr('차량번호', esc(v.plate)) + tr('차종', esc(v.vtype)) + tr('모델 · 연식', esc([v.model, v.year ? v.year + '년식' : ''].filter(Boolean).join(' · ') || '-'))
          + ((v.reg || {}).vin ? tr('차대번호', esc(v.reg.vin)) : '') + tr('차종류', esc(v.kind_label || '-')) + tr('좌석 · 정원', esc([v.seat_desc || (v.seats ? v.seats + '석' : ''), stdTxt(v), v.capacity ? `정원 ${v.capacity}명` : ''].filter(Boolean).join(' · ') || '-')) + tr('최초 등록일', dot(v.reg_date)))}
        ${box('담당 기사', drv.length ? drv.map(d => tr(esc(d.name), `${d.emp_type === '예비' ? '예비' : '정규'} · ${esc(fmtPhone(d.phone) || '-')}`)).join('') : tr('-', '지정된 기사 없음'))}
        ${box('보험 · 검사', tr('보험사', esc(v.insurer || '-')) + tr('보험료', ins ? `${won(ins)}원 (${insOf(v.insurance_period)[0]})` : '-')
          + tr('보험 만료', dot(v.insurance_until)) + tr('정기검사일', dot(v.inspection_until)) + tr('정기점검일', dot(v.checkup_until)) + tr('차량만료일', dot(v.age_until)) + tr('디젤 / CNG', esc(v.fuel || '-')))}
        ${box('할부', Number(v.loan_monthly || 0) ? tr('할부 회사', esc(v.loan_company || '-')) + tr('한 달 할부금', `${won(v.loan_monthly)}원${v.loan_day ? ` (매달 ${v.loan_day}일)` : ''}`)
          + tr('끝나는 날', v.loan_until ? `${dot(v.loan_until)} ${loanOn(v) ? `(${left}개월 남음)` : '(완납)'}` : '-') + (loanOn(v) && left ? tr('남은 금액(약)', `${won(left * v.loan_monthly)}원`) : '') : tr('할부', '없음'))}
        ${box('한 달 고정비', tr('보험료 (월 환산)', `${won(insMonthly(v))}원`) + tr('할부금', loanOn(v) ? `${won(v.loan_monthly)}원` : '0원')
          + ex.map(x => tr(esc(x.name || '기타'), `${won(x.amount)}원`)).join('') + `<tr class="sum"><th>합계</th><td>${won(fixedOf(v))}원 <small>(1년 ${won(fixedOf(v) * 12)}원)</small></td></tr>`)}
        ${box(`${y}년 ${+m}월 운행 요약`, tr('운행일 · 건수', `${new Set(rs.map(x => x.date)).size}일 · ${rs.length}건`) + tr('배차표 금액', `${won(rs.reduce((a, x) => a + amountOf(x.amount), 0))}원`)
          + tr('운행일지 비용', `${won(lg.reduce((a, l) => a + Number(l.amount || 0), 0))}원 (${lg.length}건)`))}
      </div>
      ${v.notice ? `<div class="gpp-box gpp-memo"><h3>특이사항</h3><p>${esc(v.notice)}</p></div>` : ''}${v.memo ? `<div class="gpp-box gpp-memo"><h3>비고</h3><p>${esc(v.memo)}</p></div>` : ''}
      <p class="gpp-foot">(주)홍익관광복지재단 · 02-3141-8500</p>`;
  }
  // 차량 사진 보내기(admin-bussend.js)에서 씀. inner()는 '우리용'에만 들어가는 정보
  A.busKit = { gallery, slotName: k => SLOT_NAME[k] || '기타', inner(v, k) {
    const dot = s => s ? s.replace(/-/g, '.') : '-', ins = Number(v.insurance_fee || 0), left = loanLeft(v);
    if (k === 'driver') { const ds = drivers.filter(d => d.active && d.vehicle_short_no === v.short_no); return ds.length ? ds.map(d => ['담당 기사', [d.name, fmtPhone(d.phone)].filter(Boolean).join(' · ')]) : [['담당 기사', '지정된 기사 없음']]; }
    if (k === 'check') return [['최초 등록일', dot(v.reg_date)], ['보험사', v.insurer || '-'], ['보험료', ins ? `${won(ins)}원 (${insOf(v.insurance_period)[0]})` : '-'], ['보험 만료', dot(v.insurance_until)], ['정기검사일', dot(v.inspection_until)], ['정기점검일', dot(v.checkup_until)], ['차량만료일', dot(v.age_until)], ['디젤 / CNG', v.fuel || '-']];
    if (k === 'money') return [['할부', Number(v.loan_monthly || 0) ? `${v.loan_company || ''} 월 ${won(v.loan_monthly)}원`.trim() : '없음'], ...(Number(v.loan_monthly || 0) ? [['할부 끝나는 날', v.loan_until ? `${dot(v.loan_until)} ${loanOn(v) ? `(${left}개월 남음)` : '(완납)'}` : '-']] : []), ...(v.extra_costs || []).map(x => [x.name || '기타', `월 ${won(x.amount)}원`]), ['한 달 고정비 합계', `${won(fixedOf(v))}원`]];
    if (k === 'note') return [['특이사항', v.notice], ['비고', v.memo]].filter(x => x[1]);
    return [];
  } };
  $('gpPrint').addEventListener('click', async () => {
    const v = prof; if (!v) return;
    const sheet = $('gpPrintSheet');
    sheet.innerHTML = printHTML(v);
    $('gpStatus') && ($('gpStatus').textContent = '출력 준비 중… (사진 불러오는 중)');
    await Promise.all([...sheet.querySelectorAll('img')].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; setTimeout(r, 8000); })));
    $('gpStatus') && ($('gpStatus').textContent = '');
    document.body.classList.add('print-bus'); window.print();
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('print-bus'));
  $('gpBody').addEventListener('click', async e => {
    const mb = e.target.closest('[data-gpm]');
    if (mb) { const [y, m] = month.split('-').map(Number); const d = new Date(y, m - 1 + Number(mb.dataset.gpm), 1); month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; await Promise.all([loadRuns(), loadLogsM()]); renderProfile(); return; }
    const v = prof; if (!v) return;
    const sel = e.target.closest('[data-sel]'); if (sel) { gpSel = +sel.dataset.sel; renderProfile(); return; }
    const big = e.target.closest('[data-lb]'); if (big) { lbOpen(+big.dataset.lb); return; }
    const one = e.target.closest('[data-lbu]'); if (one) { lbOpen(Math.max(0, gallery(v).findIndex(p => p.url === one.dataset.lbu))); return; }
    const up = e.target.closest('[data-up]');
    if (up) { upSlot = up.dataset.up; upReplace = up.dataset.rep || null; $('gpFile').multiple = upSlot === 'etc'; $('gpFile').click(); return; }
    const cv = e.target.closest('[data-cover]');
    if (cv) { try { await savePhotos(v, photoList(v), cv.dataset.cover); gpSel = 0; renderProfile(); render(); toast('대표 사진으로 정했습니다.'); } catch (er) { toast('저장 실패: ' + er.message); } return; }
    const del = e.target.closest('[data-del]');
    if (del) {
      if (!confirm('이 사진을 지울까요?')) return;
      const url = del.dataset.del;
      try { await savePhotos(v, photoList(v).filter(p => p.url !== url), v.photo_url === url ? null : v.photo_url); removeFiles([url]); gpSel = 0; renderProfile(); render(); toast('사진을 지웠습니다.'); }
      catch (er) { toast('지우지 못했습니다: ' + er.message); }
    }
  });
  // 사진: 긴 변 1600px WebP로 줄여서 올림 → 버스에 저장
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const r = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(b => (b ? resolve(b) : reject(new Error('변환 실패'))), 'image/webp', 0.82);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => reject(new Error('사진 파일을 읽지 못했습니다'));
      img.src = URL.createObjectURL(file);
    });
  }
  $('gpFile').addEventListener('change', async e => {
    const files = [...e.target.files]; e.target.value = '';
    const v = prof; if (!files.length || !v) return;
    const slot = upSlot, before = photoList(v);
    let photos = before.map(p => ({ ...p })), last = null;
    try {
      for (let i = 0; i < files.length; i++) {
        $('gpStatus').textContent = `사진 올리는 중… (${i + 1}/${files.length})`;
        const blob = await shrink(files[i]);
        let url;
        if (DEMO) url = URL.createObjectURL(blob);
        else {
          const path = `garage/${v.short_no}/${slot}-${Date.now()}-${i}.webp`;
          const up = await sb.storage.from('site-media').upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' });
          if (up.error) throw up.error;
          url = sb.storage.from('site-media').getPublicUrl(path).data.publicUrl;
        }
        if (slot !== 'etc') photos = photos.filter(p => p.slot !== slot);
        else if (upReplace) photos = photos.filter(p => p.url !== upReplace);
        photos.push({ slot, url }); last = url;
      }
      const cover = upReplace && upReplace === v.photo_url ? last : v.photo_url;   // 대표 사진을 바꾸면 새 사진이 대표
      await savePhotos(v, photos, cover);
      removeFiles(before.filter(p => !photos.some(q => q.url === p.url)).map(p => p.url));
      gpSel = Math.max(0, gallery(v).findIndex(p => p.url === last));
      $('gpStatus').textContent = '';
      renderProfile(); render(); toast(files.length > 1 ? `사진 ${files.length}장을 저장했습니다.` : `${SLOT_NAME[slot] || '사진'} 사진을 저장했습니다.`);
    } catch (err) { $('gpStatus').textContent = '사진을 올리지 못했습니다: ' + (err.message || err); }
  });

  // ---------- 편집 창 ----------
  const inp = (id, v, ph = '', extra = '') => `<input id="${id}" value="${esc(v ?? '')}" placeholder="${ph}" ${extra} />`;
  const moneyInp = (id, v, ph = '0') => inp(id, Number(v) ? won(v) : '', ph, 'inputmode="numeric" data-money');
  const chips = (group, opts, cur, multi) => `<div class="dp-chips${multi ? ' multi' : ''}" data-group="${group}">${opts.map(([val, label]) => `<button type="button" class="dp-chip${(multi ? (cur || []).includes(val) : cur === val) ? ' on' : ''}" data-val="${val}">${label}</button>`).join('')}</div>`;
  const chipVal = g => { const on = $('gaeBody').querySelector(`[data-group="${g}"] .dp-chip.on`); return on ? on.dataset.val : null; };
  const chipVals = g => [...$('gaeBody').querySelectorAll(`[data-group="${g}"] .dp-chip.on`)].map(b => b.dataset.val);
  const extraRow = (x = {}) => `<div class="ga-extra"><input class="ga-ex-name" value="${esc(x.name || '')}" placeholder="항목 (예: 차고지비)" /><input class="ga-ex-amt" value="${Number(x.amount) ? won(x.amount) : ''}" placeholder="한 달 금액" inputmode="numeric" data-money /><button type="button" class="a-btn ga-ex-del" aria-label="항목 지우기">✕</button></div>`;

  // 버스의 담당 기사: 저장은 기사 표(company_drivers.vehicle_short_no) 한 곳에만 함
  const mainDrivers = no => (no ? drivers.filter(d => d.active && d.vehicle_short_no === no) : []);
  const driverPick = no => {
    const cur = (mainDrivers(no)[0] || {}).id;
    const opt = d => `<option value="${esc(d.id)}"${d.id === cur ? ' selected' : ''}>${esc(d.name)}${d.vehicle_short_no && d.vehicle_short_no !== no ? ` (지금 ${esc(d.vehicle_short_no)} 담당)` : ''}</option>`;
    const group = (label, list) => (list.length ? `<optgroup label="${label}">${list.map(opt).join('')}</optgroup>` : '');
    const on = drivers.filter(d => d.active);
    return `<select id="ga_driver"><option value="">담당 기사 없음</option>${group('정규 기사', on.filter(d => d.emp_type !== '예비'))}${group('예비 기사', on.filter(d => d.emp_type === '예비'))}</select>`;
  };
  // 고른 기사를 이 버스로 옮기고, 전에 맡던 기사는 담당 버스를 비움. 버스 번호를 고치면 담당 기사도 새 번호로 따라감
  async function saveMainDriver(oldNo, no, pick) {
    const was = mainDrivers(oldNo), same = pick === ((was[0] || {}).id || '');
    const keep = same ? was : drivers.filter(d => d.id === pick), drop = same ? [] : was.filter(d => d.id !== pick);
    for (const [list, to] of [[drop, null], [keep.filter(d => d.vehicle_short_no !== no), no]]) {
      if (!list.length) continue;
      if (!DEMO) { const { data, error } = await sb.from('company_drivers').update({ vehicle_short_no: to }).in('id', list.map(d => d.id)).select('id'); if (error || data.length !== list.length) throw error || new Error('바뀐 기사가 없습니다'); }
      list.forEach(d => { d.vehicle_short_no = to; });
    }
  }

  function open(row) {
    edit = { kind: sub, row };
    const r = row || {};
    $('gaeTitle').textContent = sub === 'vehicles' ? (row ? `${row.short_no} 버스` : '새 버스') : (row ? `${row.name} 기사` : '새 기사');
    if (sub === 'vehicles') {
      // 예전에 '월 고정비' 한 칸으로만 넣은 금액은 기타 항목으로 옮겨 보여줌 (저장해도 사라지지 않게)
      let extras = r.extra_costs || [];
      if (row && !extras.length && !Number(r.insurance_fee) && !Number(r.loan_monthly) && Number(r.monthly_fixed)) extras = [{ name: '월 고정비(기존 입력)', amount: r.monthly_fixed }];
      $('gaeBody').innerHTML = `
      <fieldset class="dp-set"><legend>버스 정보</legend>
        <label>차량번호 (전체) <small>예: 경기77바3061 — 끝 4자리가 배차표 차량번호와 연결됩니다</small>${inp('ga_plate', r.plate, '경기77바3061')}</label>
        <label>👤 담당 기사 <small>(배차표에서 이 기사를 고르면 이 버스가 자동으로 채워짐)</small>${driverPick(row && row.short_no)}</label>
        <p class="ga-drv-note" id="ga_drv_note" hidden></p>
        <div class="dp-lab">배차표 차종 <small>(배차표·대시보드 구분용)</small>${chips('vtype', VT.map(v => [v, v]), r.vtype || '일반')}</div>
        <div class="dp-two"><label>차종류 <small>(현황표 표기)</small>${inp('ga_kind', r.kind_label, '예: 대형 · 중형 · 리프트(중형)', 'list="dl-ga-kind"')}</label><label>정원 (명)${inp('ga_cap', r.capacity, '예: 47', 'inputmode="numeric"')}</label></div>
        <datalist id="dl-ga-kind">${['우등', '대형', '중형', '리프트', '리프트(중형)', '수입차', '승용차', '승합차'].map(k => `<option value="${k}"></option>`).join('')}</datalist>
        <label>좌석수 표기 <small>(현황표 그대로, 예: 28+6W+보(1))</small>${inp('ga_seatdesc', r.seat_desc, '예: 45석+보(1)')}</label>
        <div class="dp-two"><label>모델${inp('ga_model', r.model, '기아 그랜버드')}</label><label>연식${inp('ga_year', r.year, '2019', 'inputmode="numeric" maxlength="4"')}</label></div>
        <div class="dp-two"><label>좌석 수${inp('ga_seats', r.seats, '45', 'inputmode="numeric"')}</label><label>휠체어석 <small>(리프트 차량)</small>${inp('ga_wc', r.wheelchair_seats, '0', 'inputmode="numeric"')}</label></div>
        <label>일반 버스로 쓸 때 좌석 수 <small>(리프트 차량만 · 시트를 모두 채웠을 때)</small>${inp('ga_std', r.std_seats, '예: 45', 'inputmode="numeric"')}</label>
        <label>최초 등록일 <small>(선택)</small>${inp('ga_reg', r.reg_date, '', 'type="date"')}</label>
      </fieldset>
      ${A.vdocFields(r)}
      <fieldset class="dp-set"><legend>🛡️ 보험 · 정기검사 <small>(만료 30일 전부터 빨간 알림)</small></legend>
        <label>보험사${inp('ga_insurer', r.insurer, '예: 전국버스공제조합')}</label>
        <div class="dp-lab">보험료 내는 방식${chips('insper', [['분기', '분기마다 (1년에 4번)'], ['연', '1년에 한 번'], ['월', '매달']], Number(r.insurance_fee) ? r.insurance_period || '연' : '분기')}</div>
        <label><span id="ga_ins_lab">보험료 (1년 금액, 원)</span>${moneyInp('ga_insfee', r.insurance_fee, '예: 4,800,000')}</label>
        <div class="dp-two"><label>보험 만료일${inp('ga_ins', r.insurance_until, '', 'type="date"')}</label><label>정기검사일${inp('ga_insp', r.inspection_until, '', 'type="date"')}</label></div>
      </fieldset>
      <fieldset class="dp-set"><legend>💳 할부 <small>(없으면 비워 두세요)</small></legend>
        <div class="dp-two"><label>할부 회사${inp('ga_loanco', r.loan_company, '예: 현대캐피탈')}</label><label>한 달 할부금 (원)${moneyInp('ga_loan', r.loan_monthly, '예: 2,350,000')}</label></div>
        <div class="dp-two"><label>할부 끝나는 날${inp('ga_loanuntil', r.loan_until, '', 'type="date"')}</label><label>매달 내는 날 (일)${inp('ga_loanday', r.loan_day, '예: 25', 'inputmode="numeric"')}</label></div>
      </fieldset>
      <fieldset class="dp-set"><legend>🧾 기타 매달 나가는 돈 <small>(차고지비·GPS·지입료 등 자유롭게)</small></legend>
        <div id="ga_extras">${extras.map(extraRow).join('')}</div>
        <button type="button" class="a-btn dp-big" id="ga_exadd">＋ 항목 추가</button>
      </fieldset>
      <p class="ga-total">한 달 고정비 합계 <b id="ga_fixedsum">0원</b><small>보험(월 환산) + 할부금 + 기타 — 대시보드 이익 계산에 들어갑니다</small></p>
      <fieldset class="dp-set"><legend>기타</legend>
        <label>비고${inp('ga_memo', r.memo, '')}</label>
        <label class="a-check"><input type="checkbox" id="ga_active" ${r.active === false ? '' : 'checked'} /> 운행 중 (매각·장기 정비면 체크 해제)</label>
      </fieldset>`;
    } else {
      const sp = (r.emp_type || '정규') === '예비';
      const rs = row ? (runs[row.name] || []) : [];
      const [, m] = month.split('-');
      $('gaeBody').innerHTML = `
      <fieldset class="dp-set"><legend>기사 정보</legend>
        <div class="dp-lab">구분${chips('emp', [['정규', '정규 기사'], ['예비', '예비 기사 (필요할 때만)']], r.emp_type || '정규')}</div>
        <div class="dp-two"><label>이름 <small>(배차표와 똑같이)</small>${inp('ga_name', r.name, '이름')}</label><label>연락처${inp('ga_phone', fmtPhone(r.phone), '010-0000-0000', 'inputmode="tel"')}</label></div>
        <label>주 운행 버스 <small>(배차표에서 이 기사를 고르면 자동으로 채워짐 · 예비 기사는 비워도 됨)</small>
          <select id="ga_vehicle"><option value="">—</option>${vehicles.map(v => `<option value="${esc(v.short_no)}"${v.short_no === r.vehicle_short_no ? ' selected' : ''}>${esc(v.short_no)} · ${esc(v.vtype)} ${v.seats ? v.seats + '석' : ''}</option>`).join('')}</select></label>
        <div class="dp-lab">운전할 수 있는 차종 <small>(여러 개 고를 수 있음)</small>${chips('canvt', VT.map(v => [v, v]), r.can_vtypes || [], true)}</div>
      </fieldset>
      <fieldset class="dp-set"><legend>💰 급여</legend>
        <label id="ga_pay_m"${sp ? ' hidden' : ''}>한 달 급여 (원)${moneyInp('ga_mpay', r.monthly_pay, '예: 3,800,000')}</label>
        <label id="ga_pay_d"${sp ? '' : ' hidden'}>일당 (원) <small>— 배차표에 이름이 들어간 날 수 × 일당 = 이달 지급액</small>${moneyInp('ga_dpay', r.daily_pay, '예: 180,000')}</label>
        <label>지급 계좌 (선택)${inp('ga_bank', r.bank_account, '예: 농협 000-0000-0000-00')}</label>
      </fieldset>
      <fieldset class="dp-set"><legend>기타</legend>
        <div class="dp-two"><label>면허 종류${inp('ga_license', r.license, '1종 대형')}</label><label>입사일${inp('ga_joined', r.joined_on, '', 'type="date"')}</label></div>
        <label>메모${inp('ga_memo', r.memo, '특이사항 (예: 주말만 가능)')}</label>
        <label class="a-check"><input type="checkbox" id="ga_active" ${r.active === false ? '' : 'checked'} /> 근무 중</label>
      </fieldset>
      <fieldset class="dp-set ga-secret"><legend>🔒 주민등록번호 · 면허번호 <small>(로그인한 관리자만 · 출력·엑셀에는 안 나옴)</small></legend>
        <button type="button" class="a-btn dp-big" id="ga_secret_show"${row ? '' : ' hidden'}>👁 눌러서 보기</button>
        <div id="ga_secret_body"${row ? ' hidden' : ''}><div class="dp-two">
          <label>주민등록번호${inp('ga_rrn', '', '000000-0000000', 'inputmode="numeric" autocomplete="off"')}</label>
          <label>면허번호${inp('ga_licno', '', '00-00-000000-00', 'inputmode="numeric" autocomplete="off"')}</label></div></div>
      </fieldset>
      ${row ? `<fieldset class="dp-set"><legend>🚌 ${+m}월 운행 내역 <small>(배차표 기준 · ${new Set(rs.map(x => x.date)).size}일 ${rs.length}건)</small></legend>
        <button type="button" class="a-btn dp-big" id="gaStmt">🖨️ ${+m}월 운행 명세 출력</button>
        ${rs.length ? `<div class="a-table-wrap"><table class="a-table ga-runs"><thead><tr><th>날짜</th><th>버스</th><th>구간</th><th>업체</th></tr></thead><tbody>${rs.map(x => `<tr><td>${x.date.slice(5).replace('-', '/')}</td><td>${esc(x.car || '-')}</td><td>${esc([x.origin, x.dest].filter(Boolean).join(' → ') || x.kind || '-')}</td><td>${esc(x.client || '-')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">이달 배차표에 이 이름이 없습니다.</p>'}
      </fieldset>` : ''}`;
    }
    $('gaeBody').insertAdjacentHTML('beforeend', row ? '<button type="button" class="d-delete" id="gaeDelete">삭제</button>' : '');
    if (sub === 'drivers') loadSecret(row);
    syncForm();
    $('gaEditor').hidden = false; document.body.style.overflow = 'hidden';
  }

  // 주민등록번호·면허번호: 따로 된 표(company_driver_secrets)에서 기사 창을 열 때만 불러옴
  const fmtRrn = s => { const d = digits(s); return d.length === 13 ? `${d.slice(0, 6)}-${d.slice(6)}` : String(s || '').trim(); };
  const fmtLic = s => { const d = digits(s); return d.length === 12 ? `${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4, 10)}-${d.slice(10)}` : String(s || '').trim(); };
  async function loadSecret(row) {
    const ed = edit; ed.secret = { rrn: '', license_no: '' }; ed.secretReady = !row;
    if (!row) return;
    if (DEMO) { ed.secret = row.name === '박재원' ? { rrn: '630728-1******', license_no: '11-11-******-40' } : ed.secret; }
    else {
      const { data, error } = await sb.from('company_driver_secrets').select('rrn,license_no').eq('driver_id', row.id).maybeSingle();
      if (error) { toast('주민등록번호·면허번호를 불러오지 못했습니다.'); return; }
      if (data) ed.secret = { rrn: data.rrn || '', license_no: data.license_no || '' };
    }
    if (edit !== ed) return;
    $('ga_rrn').value = ed.secret.rrn; $('ga_licno').value = ed.secret.license_no; ed.secretReady = true;
    const has = ed.secret.rrn || ed.secret.license_no;
    $('ga_secret_show').textContent = has ? '👁 눌러서 보기' : '＋ 입력하기 (아직 없음)';
  }

  // 편집 중 화면 맞추기: 보험료 이름표, 월 고정비 합계, 정규/예비 급여 칸
  function syncForm() {
    if (!edit) return;
    if (edit.kind === 'vehicles') {
      const per = chipVal('insper') || '분기', fee = money($('ga_insfee').value);
      $('ga_ins_lab').textContent = `보험료 (${{ 월: '한 달 금액', 분기: '한 번 낼 때 금액', 연: '1년 금액' }[per]}, 원)${per !== '연' && fee ? ` · 1년이면 ${won(fee * 12 / insOf(per)[1])}원` : ''}`;
      const v = { insurance_period: per, insurance_fee: money($('ga_insfee').value), loan_monthly: money($('ga_loan').value), loan_until: $('ga_loanuntil').value || null, extra_costs: readExtras() };
      $('ga_fixedsum').textContent = won(fixedOf(v)) + '원';
    } else {
      const sp = chipVal('emp') === '예비';
      $('ga_pay_m').hidden = sp; $('ga_pay_d').hidden = !sp;
    }
  }
  const readExtras = () => [...$('gaeBody').querySelectorAll('.ga-extra')].map(el => ({ name: el.querySelector('.ga-ex-name').value.trim(), amount: money(el.querySelector('.ga-ex-amt').value) })).filter(x => x.name || x.amount);

  const close = () => { $('gaEditor').hidden = true; document.body.style.overflow = ''; edit = null; };
  document.querySelectorAll('[data-gaclose]').forEach(el => el.addEventListener('click', close));
  $('gaeBody').addEventListener('input', e => {
    if (e.target.matches('[data-money]')) { const n = money(e.target.value); e.target.value = n ? won(n) : ''; }
    syncForm();
  });
  $('gaeBody').addEventListener('change', syncForm);
  $('gaeBody').addEventListener('click', async e => {
    const chip = e.target.closest('.dp-chip');
    if (chip) {
      if (chip.parentElement.classList.contains('multi')) chip.classList.toggle('on');
      else chip.parentElement.querySelectorAll('.dp-chip').forEach(c => c.classList.toggle('on', c === chip));
      syncForm(); return;
    }
    if (e.target.closest('#ga_secret_show')) { $('ga_secret_body').hidden = false; e.target.closest('#ga_secret_show').hidden = true; return; }
    if (e.target.closest('#gaStmt')) { printSheet(stmtHTML(edit.row, withSec() && edit.secretReady ? { rrn: $('ga_rrn').value, license_no: $('ga_licno').value } : null), 'stmt'); return; }
    if (e.target.id === 'ga_exadd') { $('ga_extras').insertAdjacentHTML('beforeend', extraRow()); $('ga_extras').lastElementChild.querySelector('input').focus(); return; }
    if (e.target.closest('.ga-ex-del')) { e.target.closest('.ga-extra').remove(); syncForm(); return; }
    if (e.target.id !== 'gaeDelete' || !edit || !edit.row) return;
    if (!confirm('삭제할까요? 잠시 쉬는 경우라면 "운행 중/근무 중" 체크만 해제하세요.')) return;
    const table = edit.kind === 'vehicles' ? 'company_vehicles' : 'company_drivers', papers = edit.kind === 'vehicles' ? await A.vdocPaths(edit.row.id) : [];
    if (!DEMO) { const { error } = await sb.from(table).delete().eq('id', edit.row.id); if (error) { toast('삭제 실패: ' + error.message); return; } }
    if (edit.kind === 'vehicles') { removeFiles(photoList(edit.row).map(p => p.url)); A.vdocDrop(papers); }   // 버스 사진·서류도 함께 정리
    if (edit.kind === 'vehicles') vehicles = vehicles.filter(x => x.id !== edit.row.id); else drivers = drivers.filter(x => x.id !== edit.row.id);
    close(); render(); toast('삭제했습니다.');
  });
  // 다른 버스를 맡고 있는 기사를 고르면 그 버스가 비게 된다고 미리 알려 줌
  $('gaeBody').addEventListener('change', e => {
    if (e.target.id !== 'ga_driver') return;
    const d = drivers.find(x => x.id === e.target.value), no = edit && edit.row ? edit.row.short_no : '', el = $('ga_drv_note'), from = d && d.vehicle_short_no && d.vehicle_short_no !== no ? d.vehicle_short_no : '';
    el.hidden = !from;
    el.textContent = from ? `${d.name} 기사님은 지금 ${from} 버스 담당입니다. 저장하면 이 버스로 옮겨지고, ${from} 버스는 담당 기사가 없게 됩니다.` : '';
  });
  $('gaForm').addEventListener('submit', async e => {
    e.preventDefault();
    const v = id => ($(id) ? $(id).value.trim() : '');
    const n = id => (v(id) ? parseInt(digits(v(id)), 10) : null);
    let rec, table;
    if (edit.kind === 'vehicles') {
      const plate = v('ga_plate'); const sn = shortNo(plate);
      if (sn.length < 4) { toast('차량번호를 끝 4자리 숫자까지 입력해 주세요.'); return; }
      if (v('ga_year') && !/^(19[89]\d|20\d\d)$/.test(v('ga_year'))) { toast('연식은 2024처럼 연도 네 자리로 적어 주세요.'); $('ga_year').focus(); return; }
      const day = n('ga_loanday');
      rec = { plate, short_no: sn, vtype: chipVal('vtype') || '일반', kind_label: v('ga_kind') || null, seat_desc: v('ga_seatdesc') || null, capacity: n('ga_cap'), model: v('ga_model') || null, year: n('ga_year'), seats: n('ga_seats'), wheelchair_seats: n('ga_wc'), std_seats: n('ga_std') || null, reg_date: v('ga_reg') || null,
        insurer: v('ga_insurer') || null, insurance_fee: money(v('ga_insfee')), insurance_period: chipVal('insper') || '분기', insurance_until: v('ga_ins') || null, inspection_until: v('ga_insp') || null,
        loan_company: v('ga_loanco') || null, loan_monthly: money(v('ga_loan')), loan_until: v('ga_loanuntil') || null, loan_day: day && day <= 31 ? day : null,
        extra_costs: readExtras(), memo: v('ga_memo') || null, active: $('ga_active').checked, reg: A.vdocRead($('gaeBody'), (edit.row || {}).reg) };
      rec.monthly_fixed = fixedOf(rec);
      table = 'company_vehicles';
    } else {
      if (!v('ga_name')) { toast('이름을 입력해 주세요.'); return; }
      rec = { name: v('ga_name'), phone: digits(v('ga_phone')) || null, vehicle_short_no: v('ga_vehicle') || null, license: v('ga_license') || null,
        joined_on: v('ga_joined') || null, memo: v('ga_memo') || null, active: $('ga_active').checked,
        emp_type: chipVal('emp') || '정규', can_vtypes: chipVals('canvt'), monthly_pay: money(v('ga_mpay')), daily_pay: money(v('ga_dpay')), bank_account: v('ga_bank') || null };
      table = 'company_drivers';
    }
    let saved = { ...(edit.row || {}), ...rec, id: edit.row ? edit.row.id : 'new' + Date.now() };
    if (!DEMO) {
      const q = edit.row ? sb.from(table).update(rec).eq('id', edit.row.id).select().single() : sb.from(table).insert(rec).select().single();
      const { data, error } = await q;
      if (error) { toast(String(error.message).includes('duplicate') ? (table === 'company_vehicles' ? '같은 번호(끝 4자리)의 버스가 이미 있습니다.' : '같은 이름의 기사가 이미 있습니다.') : '저장 실패: ' + error.message); return; }
      saved = data;
    }
    if (edit.kind === 'drivers' && edit.secretReady && !DEMO) {   // 바뀐 경우만 저장 (불러오기 전이면 건드리지 않음)
      const sec = { rrn: fmtRrn(v('ga_rrn')) || null, license_no: fmtLic(v('ga_licno')) || null };
      if ((sec.rrn || '') !== (edit.secret.rrn || '') || (sec.license_no || '') !== (edit.secret.license_no || '')) {
        const { error } = await sb.from('company_driver_secrets').upsert({ driver_id: saved.id, ...sec, updated_at: new Date().toISOString() });
        if (error) toast('주민등록번호·면허번호 저장 실패: ' + error.message);
      }
    }
    let drvErr = '';
    if (edit.kind === 'vehicles') { try { await saveMainDriver(edit.row ? edit.row.short_no : '', saved.short_no, v('ga_driver')); } catch (err) { drvErr = '버스는 저장했지만 담당 기사를 바꾸지 못했습니다. ' + (err.message || err); } }
    const list = edit.kind === 'vehicles' ? vehicles : drivers;
    const i = list.findIndex(x => x.id === saved.id); if (i >= 0) list[i] = saved; else list.push(saved);
    const kind = edit.kind;
    close(); render(); toast(drvErr || '저장했습니다.');
    if (kind === 'vehicles') openProfile(saved);   // 저장 후 버스 프로필로 (사진 올리기 쉽게)
  });

  let started = false;
  document.addEventListener('admin:tab', async e => { if (e.detail !== 'garage') return; if (!started) { started = true; await load(); } if (sub === 'drivers') await loadRuns(); if (sub === 'fix') await A.loadFixes(); if (sub === 'vendor') await Promise.all([A.loadFixes(), A.loadVendors()]); render(); });
  // 정비 내역이 바뀌면 보고 있던 화면을 다시 그림
  A.printFix = no => printSheet(A.fixPrintHTML(no), 'list');
  A.printBook = async id => { if (id) await A.loadFixes(); printSheet(A.bookPrintHTML(id), 'list'); };
  document.addEventListener('admin:book', () => { if (prof) renderProfile(); render(); });
  A.showFix = () => { closeProfile(); sub = 'fix'; render(); };
  document.addEventListener('admin:fix', async () => { logsMonth = null; if (!started) return; if (prof) { await loadLogsM(); if (prof) renderProfile(); } if (sub === 'fix') render(); });
})();
