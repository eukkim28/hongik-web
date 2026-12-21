// 홍익관광 관리자 — 비즈니스 대시보드 (회사 전체 = 배차표 전세·통근·여행 + 하나개 셔틀, 운행일 기준)
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const D = s => new Date(s + 'T00:00:00');
  const addD = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
  const addM = (s, n) => { const d = D(s); d.setDate(1); d.setMonth(d.getMonth() + n); return iso(d); };
  const endOfMonth = s => { const d = D(s); d.setMonth(d.getMonth() + 1, 0); return iso(d); };
  const daysBetween = (a, b) => Math.round((D(b) - D(a)) / 864e5) + 1;
  const today = () => iso(new Date());
  const won = n => Math.round(n).toLocaleString('ko-KR');
  const man = n => n >= 10000 ? (Math.round(n / 1000) / 10).toLocaleString('ko-KR') + '만' : won(n);
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const digits = v => String(v || '').replace(/\D/g, '');
  const amountOf = r => (/^[\d,\s원]+$/.test(String(r.amount || '').trim()) ? Number(digits(r.amount) || 0) : 0);
  const kindOf = r => r.kind || (/하나개/.test((r.client || '') + (r.dest || '') + (r.commute || '')) ? '하나개' : (r.commute && !r.origin && !r.dest) ? '통근' : '전세');
  const carKey = r => digits(r.car).slice(-4);
  const KINDS = ['전세', '통근', '하나개', '여행'];

  // ---------- 기간 ----------
  let mode = 'month', cmp = 'prev', anchor = today(), custom = null;
  function range() {
    if (mode === 'day') return { from: anchor, to: anchor, label: anchor };
    if (mode === 'week') { const d = D(anchor), wd = (d.getDay() + 6) % 7; const f = addD(anchor, -wd); return { from: f, to: addD(f, 6), label: `${f} 주` }; }
    if (mode === 'month') { const f = anchor.slice(0, 8) + '01'; return { from: f, to: endOfMonth(f), label: `${+f.slice(0, 4)}년 ${+f.slice(5, 7)}월` }; }
    if (mode === 'ytd') { const y = anchor.slice(0, 4); const to = y === today().slice(0, 4) ? today() : `${y}-12-31`; return { from: `${y}-01-01`, to, label: `${y}년 누계` }; }
    return { from: custom.from, to: custom.to, label: `${custom.from} ~ ${custom.to}` };
  }
  function cmpRange(r) {
    if (mode === 'month') {
      const back = { prev: 1, m2: 2, q: 3, h: 6, y: 12 }[cmp] || 1;
      const f = addM(r.from, -back); return { from: f, to: endOfMonth(f), label: `${+f.slice(0, 4)}년 ${+f.slice(5, 7)}월` };
    }
    if (mode === 'ytd' || cmp === 'y') {
      const f = String(+r.from.slice(0, 4) - 1) + r.from.slice(4), t = String(+r.to.slice(0, 4) - 1) + r.to.slice(4);
      return { from: f, to: t, label: '작년 같은 기간' };
    }
    const n = daysBetween(r.from, r.to);
    return { from: addD(r.from, -n), to: addD(r.from, -1), label: '직전 같은 기간' };
  }

  // ---------- 데이터 ----------
  async function fetchAll(from, to) {
    if (DEMO) { const d = demoData(from, to); d.logs = A.loadLogs ? await A.loadLogs(from, to) : []; return d; }
    const [s, h, q, v, dr] = await Promise.all([
      sb.from('dispatch_sheets').select('sheet_date,rows').gte('sheet_date', from).lte('sheet_date', to),
      sb.rpc('biz_hanagae_daily', { p_from: from, p_to: to }),
      sb.from('quote_requests').select('created_at,status').gte('created_at', from + 'T00:00:00+09:00').lte('created_at', to + 'T23:59:59+09:00'),
      sb.from('company_vehicles').select('short_no,plate,vtype,seats,active,monthly_fixed').order('sort_order').order('short_no'),
      sb.from('company_drivers').select('name,emp_type,monthly_pay,daily_pay,vehicle_short_no,active'),
    ]);
    const logs = A.loadLogs ? await A.loadLogs(from, to) : [];
    const err = s.error || h.error || q.error || v.error || dr.error;
    if (err) throw err;
    return { sheets: s.data || [], hanagae: h.data || [], quotes: q.data || [], vehicles: v.data || [], drivers: dr.data || [], logs };
  }

  // 한 기간의 모든 숫자 계산
  function compute(data, r) {
    const inR = d => d >= r.from && d <= r.to;
    const days = daysBetween(r.from, r.to);
    const hanDay = {}; data.hanagae.filter(x => inR(x.trip_date)).forEach(x => { hanDay[x.trip_date] = x; });
    const runs = [];
    data.sheets.filter(s => inR(s.sheet_date)).forEach(s => (s.rows || []).forEach(row => runs.push({ ...row, date: s.sheet_date, kind: kindOf(row) })));
    // 하나개 매출을 그날 '하나개' 줄(버스)에 나눠 배정
    const hanRuns = {}; runs.filter(x => x.kind === '하나개').forEach(x => (hanRuns[x.date] = hanRuns[x.date] || []).push(x));
    runs.forEach(x => {
      if (x.kind === '하나개' && !amountOf(x)) {
        const h = hanDay[x.date], n = hanRuns[x.date].length;
        x.rev = h ? Number(h.revenue) / n : 0; x.paidAmt = h ? Number(h.paid) / n : 0;
      } else { x.rev = amountOf(x); x.paidAmt = x.paid ? x.rev : 0; }
    });
    // 배차표에 버스가 안 적힌 하나개 운행일 → '하나개(버스 미지정)'
    const orphan = Object.values(hanDay).filter(h => !hanRuns[h.trip_date]).map(h => ({ date: h.trip_date, kind: '하나개', car: '', driver: '', client: '하나개 셔틀', rev: Number(h.revenue), paidAmt: Number(h.paid), orphan: true }));
    const all = runs.concat(orphan);
    const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
    const revenue = sum(all, x => x.rev), paid = sum(all, x => x.paidAmt);
    const t = today();
    const overdue = runs.filter(x => x.kind !== '하나개' && x.rev && !x.paid && dueDate(x) && dueDate(x) < t);
    const han = { revenue: sum(Object.values(hanDay), h => Number(h.revenue)), pax: sum(Object.values(hanDay), h => Number(h.passengers)), days: Object.keys(hanDay).length };

    // 버스별
    const act = data.vehicles.filter(v => v.active);
    const byCar = {};
    runs.forEach(x => { const k = carKey(x) || '(미지정)'; (byCar[k] = byCar[k] || []).push(x); });
    const logsIn = (data.logs || []).filter(l => inR(l.log_date));

    // 기사 급여 → 버스별로 나눔
    //  정규: 월급 × 기간 일수 / 30.4 를 그 기간 기사가 운전한 버스별 운행일 비율로 (운행 없으면 주 운행 버스, 그것도 없으면 '버스 미지정')
    //  예비: 배차표에 이름이 나온 날마다 일당 1번, 그날 운전한 버스들에 똑같이 나눔
    const labor = {}, laborOf = {}; let laborNoBus = 0;
    const addL = (no, amt) => { if (!amt) return; if (no) labor[no] = (labor[no] || 0) + amt; else laborNoBus += amt; };
    const dayCars = {};   // 이름 → 날짜 → Set(버스)
    runs.forEach(x => { const n = (x.driver || '').trim(); if (!n) return; const m = dayCars[n] = dayCars[n] || {}; (m[x.date] = m[x.date] || new Set()).add(carKey(x) || ''); });
    const drvList = data.drivers || [];
    drvList.forEach(d => {
      const n = (d.name || '').trim(), dc = dayCars[n] || {}, dates = Object.keys(dc);
      if (d.emp_type === '예비') {
        const pay = Number(d.daily_pay || 0); if (!pay) return;
        dates.forEach(dt => { const cars = [...dc[dt]]; cars.forEach(c => addL(c, pay / cars.length)); });
        laborOf[n] = { pay: pay * dates.length, days: dates.length, spare: true };
      } else {
        if (!d.active) return;
        const pay = Number(d.monthly_pay || 0) * days / 30.4; if (!pay) return;
        const perCar = {}; let tot = 0;
        dates.forEach(dt => { const cars = [...dc[dt]]; cars.forEach(c => { perCar[c] = (perCar[c] || 0) + 1 / cars.length; }); tot++; });
        if (tot) Object.entries(perCar).forEach(([c, w]) => addL(c, pay * w / tot));
        else addL(d.vehicle_short_no || '', pay);
        laborOf[n] = { pay, days: dates.length, spare: false };
      }
    });
    const noPay = Object.keys(dayCars).filter(n => { const d = drvList.find(x => (x.name || '').trim() === n); return !d || (d.emp_type === '예비' ? !Number(d.daily_pay) : !Number(d.monthly_pay)); });
    const costOf = no => { const v = data.vehicles.find(x => x.short_no === no);
      const vari = logsIn.filter(l => l.vehicle_short_no === no && l.kind !== 'odo').reduce((a, l) => a + Number(l.amount || 0), 0);
      const fixed = v && v.active ? Number(v.monthly_fixed || 0) * days / 30.4 : 0;
      const odo = logsIn.filter(l => l.vehicle_short_no === no && l.odometer).map(l => Number(l.odometer));
      const liters = logsIn.filter(l => l.vehicle_short_no === no && l.kind === 'fuel').reduce((a, l) => a + Number(l.liters || 0), 0);
      const lab = labor[no] || 0;
      return { cost: vari + fixed + lab, fixed, labor: lab, vari, km: odo.length > 1 ? Math.max(...odo) - Math.min(...odo) : null, liters }; };
    const withCost = b => { const c = costOf(b.no); return Object.assign(b, c, { profit: b.rev - c.cost }); };
    const buses = data.vehicles.map(v => busStat(v.short_no, v, byCar[v.short_no] || [], days)).filter(b => b.vehicle.active || b.runs).map(withCost);
    Object.keys(byCar).filter(k => !data.vehicles.some(v => v.short_no === k)).forEach(k => buses.push(withCost(busStat(k, null, byCar[k], days))));
    const unlinkedCost = logsIn.filter(l => l.kind !== 'odo' && !data.vehicles.some(v => v.short_no === l.vehicle_short_no) && !buses.some(b => b.no === l.vehicle_short_no)).reduce((a, l) => a + Number(l.amount || 0), 0);
    // 버스가 없는(미지정) 급여: 배차표 버스칸이 비었거나 주 버스가 없는 정규 기사
    const busNos = new Set(buses.map(b => b.no));
    Object.entries(labor).filter(([no]) => !busNos.has(no)).forEach(([, amt]) => { laborNoBus += amt; });
    const laborTotal = Object.values(laborOf).reduce((a, o) => a + o.pay, 0);
    const fixedTotal = buses.reduce((a, b) => a + (b.fixed || 0), 0), variTotal = buses.reduce((a, b) => a + (b.vari || 0), 0) + unlinkedCost;
    const cost = buses.reduce((a, b) => a + b.cost, 0) + unlinkedCost + laborNoBus;
    const opDays = sum(buses.filter(b => b.vehicle && b.vehicle.active), b => b.days);
    const util = act.length ? pct(opDays, act.length * days) : null;

    const kinds = KINDS.map(k => { const xs = all.filter(x => x.kind === k); return { k, runs: xs.filter(x => !x.orphan).length + (k === '하나개' ? orphan.length : 0), rev: sum(xs, x => x.rev) }; });
    const clients = {}; runs.filter(x => x.kind !== '하나개').forEach(x => { const c = (x.client || '(업체 미입력)').trim(); const o = clients[c] = clients[c] || { name: c, runs: 0, rev: 0, unpaid: 0 }; o.runs++; o.rev += x.rev; o.unpaid += x.rev - x.paidAmt; });
    const drivers = {}; runs.forEach(x => { const n = (x.driver || '').trim(); if (!n) return; const o = drivers[n] = drivers[n] || { name: n, runs: 0, days: new Set(), rev: 0 }; o.runs++; o.days.add(x.date); o.rev += x.rev; });
    const quotes = data.quotes.filter(q => inR(iso(new Date(q.created_at))));
    return { r, days, revenue, cost, laborTotal, laborNoBus, fixedTotal, variTotal, noPay, laborOf, profit: revenue - cost, paid, unpaid: revenue - paid, overdue, runs: all.length, util, quotes: quotes.length, won: quotes.filter(q => q.status === 'won').length,
      han, buses, kinds, clients: Object.values(clients).sort((a, b) => b.rev - a.rev), drivers: Object.values(drivers).map(o => ({ ...o, days: o.days.size })).sort((a, b) => b.runs - a.runs), all, act };
  }
  function busStat(no, vehicle, xs, days) {
    const ds = new Set(xs.map(x => x.date));
    const kinds = {}; xs.forEach(x => { kinds[x.kind] = (kinds[x.kind] || 0) + 1; });
    const drv = {}; xs.forEach(x => { if (x.driver) drv[x.driver] = (drv[x.driver] || 0) + 1; });
    const rev = xs.reduce((a, x) => a + x.rev, 0);
    return { no, vehicle, runs: xs.length, days: ds.size, idle: vehicle ? days - ds.size : null, util: vehicle ? pct(ds.size, days) : null, rev,
      perDay: ds.size ? rev / ds.size : 0, perRun: xs.length ? rev / xs.length : 0,
      mainKind: Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · '),
      mainDriver: (Object.entries(drv).sort((a, b) => b[1] - a[1])[0] || [''])[0], dates: ds };
  }
  function dueDate(x) {
    const s = String(x.payday || '').trim(); const m = s.match(/(\d+)\D+(\d+)(?:\D+(\d+))?/); if (!m) return null;
    if (m[3]) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    return `${x.date.slice(0, 4)}-${pad(m[1])}-${pad(m[2])}`;
  }

  // ---------- 그리기 ----------
  const delta = (a, b, money) => {
    if (b === null || b === undefined) return '';
    if (!b) return a ? '<span class="dl up">▲ 새로</span>' : '';
    const p = Math.round(((a - b) / Math.abs(b)) * 1000) / 10;
    if (!p) return '<span class="dl">– 변동 없음</span>';
    return `<span class="dl ${p > 0 ? 'up' : 'down'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%</span><small class="dl-was">${money ? man(b) + '원' : b}</small>`;
  };
  const card = (label, val, sub, d) => `<div class="kpi"><span>${label}</span><strong>${val}</strong><div class="kpi-sub">${d || ''}${sub ? `<small>${sub}</small>` : ''}</div></div>`;

  function render(cur, prev) {
    $('bzRange').textContent = `${cur.r.label}  (${cur.r.from} ~ ${cur.r.to}) · 비교: ${prev.r.label}`;
    const conv = cur.quotes ? pct(cur.won, cur.quotes) + '%' : '-';
    $('bzCards').innerHTML = [
      card('총 매출 <small>(하나개 포함)</small>', won(cur.revenue) + '원', '', delta(cur.revenue, prev.revenue, true)),
      card('비용 <small>(운행일지+고정비+기사 급여)</small>', won(cur.cost) + '원', cur.cost ? `운행일지 ${man(cur.variTotal)} · 고정비 ${man(cur.fixedTotal)} · 급여 ${man(cur.laborTotal)}` : '운행일지·고정비·급여를 넣으면 계산됩니다', delta(cur.cost, prev.cost, true)),
      card('기사 급여 <small>(이 기간)</small>', won(cur.laborTotal) + '원', cur.laborTotal ? `정규 ${man(Object.values(cur.laborOf).filter(o => !o.spare).reduce((a, o) => a + o.pay, 0))} · 예비 ${man(Object.values(cur.laborOf).filter(o => o.spare).reduce((a, o) => a + o.pay, 0))}` : '기사 관리표에 월급·일당을 넣으면 계산됩니다', delta(cur.laborTotal, prev.laborTotal, true)),
      card('이익 <small>(추정)</small>', `<span class="${cur.profit < 0 ? 'bad' : ''}">${won(cur.profit)}원</span>`, cur.revenue ? `이익률 ${pct(cur.profit, cur.revenue)}%` : '', delta(cur.profit, prev.profit, true)),
      card('입금 완료', won(cur.paid) + '원', `입금률 ${pct(cur.paid, cur.revenue)}%`, delta(cur.paid, prev.paid, true)),
      card('미수금', won(cur.unpaid) + '원', cur.overdue.length ? `<b class="bad">결제일 지난 ${cur.overdue.length}건</b>` : '결제일 지난 건 없음', ''),
      card('운행 건수', cur.runs + '건', `하나개 ${cur.han.days}일 포함`, delta(cur.runs, prev.runs)),
      card('차량 가동률', cur.util === null ? '-' : cur.util + '%', cur.act.length ? `등록 버스 ${cur.act.length}대 기준` : '<b class="bad">차량·기사 탭에 버스를 등록하세요</b>', prev.util === null || cur.util === null ? '' : delta(cur.util, prev.util)),
      card('견적 전환율', conv, `문의 ${cur.quotes}건 → 계약 ${cur.won}건`, ''),
      card('하나개 셔틀', won(cur.han.revenue) + '원', `탑승 ${cur.han.pax}명 · ${cur.han.days}일 운행`, delta(cur.han.revenue, prev.han.revenue, true)),
    ].join('');

    // 오늘 알림 (월별·주별·일별에서 오늘이 포함될 때)
    const t = today(), alerts = [];
    if (t >= cur.r.from && t <= cur.r.to && cur.act.length) {
      const idle = cur.act.filter(v => !cur.all.some(x => x.date === t && carKey(x) === v.short_no));
      if (idle.length) alerts.push(`🅿️ <b>오늘 운행 없는 버스 ${idle.length}대</b>: ${idle.map(v => esc(v.short_no) + '(' + esc(v.vtype) + ')').join(', ')}`);
    }
    const low = cur.buses.filter(b => b.vehicle && b.vehicle.active && cur.days >= 7 && b.util < 30);
    if (low.length) alerts.push(`📉 <b>가동률 30% 미만</b>: ${low.map(b => `${esc(b.no)}(${b.util}%)`).join(', ')}`);
    if (cur.overdue.length) alerts.push(`💸 <b>결제일 지난 미수 ${cur.overdue.length}건</b>: ${cur.overdue.slice(0, 5).map(x => `${esc(x.client || '-')} ${won(x.rev)}원`).join(', ')}${cur.overdue.length > 5 ? ' …' : ''}`);
    if (cur.noPay.length) alerts.push(`👤 <b>급여 정보가 없는 기사 ${cur.noPay.length}명</b>: ${cur.noPay.slice(0, 8).map(esc).join(', ')}${cur.noPay.length > 8 ? ' …' : ''} — 차량·기사 → 기사 관리표에서 월급(정규) 또는 일당(예비)을 넣으면 이익에 반영됩니다`);
    const orphanDays = cur.all.filter(x => x.orphan).length;
    if (orphanDays) alerts.push(`🚌 하나개 운행 ${orphanDays}일이 배차표에 버스가 없어 <b>버스별 실적에 빠져 있습니다</b> (배차표에 "하나개" 줄을 넣어 주세요)`);
    $('bzAlerts').innerHTML = alerts.map(a => `<li>${a}</li>`).join('');
    $('bzAlerts').hidden = !alerts.length;
    // 거래처: 오늘 연락할 곳 · 작년 이맘때 이용했는데 올해 아직인 곳 (기간과 관계없이 항상)
    const tok = ++alertTok;
    if (A.clientAlerts) A.clientAlerts().then(ca => {
      if (tok !== alertTok) return;
      const link = x => `<a href="#" data-client="${x.id}">${esc(x.name)}</a>`;
      const extra = [];
      if (ca.todo.length) extra.push(`📞 <b>오늘 연락할 거래처 ${ca.todo.length}곳</b>: ${ca.todo.slice(0, 6).map(x => `${link(x)}${x.late ? ` <small>(${x.late}일 지남)</small>` : ''}`).join(', ')}${ca.todo.length > 6 ? ' …' : ''}`);
      if (ca.reengage.length) extra.push(`🔄 <b>작년 이맘때 이용한 거래처 ${ca.reengage.length}곳</b>이 올해는 아직 문의가 없습니다: ${ca.reengage.slice(0, 6).map(link).join(', ')}${ca.reengage.length > 6 ? ' …' : ''} — 먼저 연락해 보세요`);
      if (!extra.length) return;
      $('bzAlerts').insertAdjacentHTML('afterbegin', extra.map(a => `<li class="bz-cl">${a}</li>`).join(''));
      $('bzAlerts').hidden = false;
    }).catch(() => {});

    // 버스별
    const pb = {}; prev.buses.forEach(b => { pb[b.no] = b; });
    const buses = [...cur.buses].sort((a, b) => b.rev - a.rev || b.runs - a.runs);
    $('bzBuses').innerHTML = buses.map(b => `
      <tr class="${b.vehicle ? '' : 'unreg'}">
        <td class="no"><b>${esc(b.no)}</b>${b.vehicle ? `<small>${esc(b.vehicle.vtype)} ${b.vehicle.seats ? b.vehicle.seats + '석' : ''}</small>` : '<small class="bad">미등록</small>'}</td>
        <td><b>${b.days}일</b>${b.vehicle ? `<small>쉬는 날 ${b.idle}일</small>` : ''}</td>
        <td>${b.util === null ? '-' : `<div class="bar"><i style="width:${Math.min(100, b.util)}%"></i></div><b>${b.util}%</b>`}</td>
        <td><b>${b.runs}건</b></td>
        <td class="money"><b>${won(b.rev)}원</b>${pb[b.no] ? delta(b.rev, pb[b.no].rev, true) : ''}</td>
        <td class="money">${won(b.perDay)}원<small>건당 ${won(b.perRun)}원</small></td>
        <td class="money">${b.cost ? won(b.cost) + '원' : '-'}${b.fixed || b.labor ? `<small>${[b.fixed ? `고정비 ${man(b.fixed)}` : '', b.labor ? `급여 ${man(b.labor)}` : ''].filter(Boolean).join(' · ')} 포함</small>` : ''}</td>
        <td class="money"><b class="${b.profit < 0 ? 'bad' : ''}">${won(b.profit)}원</b></td>
        <td>${b.km !== null && b.km !== undefined ? b.km.toLocaleString('ko-KR') + 'km' : '-'}${b.km && b.liters ? `<small>${(b.km / b.liters).toFixed(1)}km/L</small>` : ''}</td>
        <td>${esc(b.mainKind || '-')}</td>
        <td>${esc(b.mainDriver || '-')}</td>
      </tr>`).join('') || '<tr><td colspan="11" class="a-empty">이 기간에 운행 기록이 없습니다.</td></tr>';

    // 종류별 · 거래처 · 기사
    $('bzKinds').innerHTML = cur.kinds.map(k => { const p = prev.kinds.find(x => x.k === k.k); return `<tr><td><span class="kind k-${k.k}">${k.k}</span></td><td><b>${k.runs}건</b></td><td class="money"><b>${won(k.rev)}원</b>${delta(k.rev, p ? p.rev : 0, true)}</td><td>${pct(k.rev, cur.revenue)}%<div class="bar"><i style="width:${pct(k.rev, cur.revenue)}%"></i></div></td></tr>`; }).join('');
    $('bzClients').innerHTML = cur.clients.slice(0, 15).map((c, i) => `<tr><td class="no">${i + 1}</td><td><b>${esc(c.name)}</b></td><td>${c.runs}건</td><td class="money"><b>${won(c.rev)}원</b></td><td class="money">${c.unpaid > 0 ? `<b class="bad">${won(c.unpaid)}원</b>` : '<span class="paid-ok">없음</span>'}</td></tr>`).join('') || '<tr><td colspan="5" class="a-empty">거래 기록이 없습니다.</td></tr>';
    $('bzDrivers').innerHTML = cur.drivers.map(d => { const p = cur.laborOf[d.name]; return `<tr><td><b>${esc(d.name)}</b>${p ? `<small>${p.spare ? '예비' : '정규'}</small>` : ''}</td><td>${d.days}일</td><td>${d.runs}건</td><td class="money">${won(d.rev)}원</td><td class="money">${p ? won(p.pay) + '원' : '<span class="bad">미입력</span>'}</td></tr>`; }).join('') || '<tr><td colspan="5" class="a-empty">기사가 입력된 배차가 없습니다.</td></tr>';

    // 기간별 상세 (월별·주별·기간 → 날짜별, 연누계 → 월별)
    const groups = {};
    const keyOf = d => (mode === 'ytd' ? d.slice(0, 7) : d);
    cur.all.forEach(x => { const k = keyOf(x.date); const g = groups[k] = groups[k] || { k, runs: 0, rev: 0, paid: 0, cars: new Set(), han: 0 }; g.runs++; g.rev += x.rev; g.paid += x.paidAmt; if (carKey(x)) g.cars.add(carKey(x)); if (x.kind === '하나개') g.han += x.rev; });
    $('bzPeriodHead').textContent = mode === 'ytd' ? '월' : '날짜';
    $('bzPeriods').innerHTML = Object.values(groups).sort((a, b) => a.k.localeCompare(b.k)).map(g => `<tr><td><b>${esc(mode === 'ytd' ? `${+g.k.slice(5)}월` : `${+g.k.slice(5, 7)}/${+g.k.slice(8)} (${'일월화수목금토'[D(g.k).getDay()]})`)}</b></td><td>${g.runs}건</td><td>${g.cars.size}대</td><td class="money"><b>${won(g.rev)}원</b></td><td class="money">${won(g.han)}원</td><td class="money">${g.rev - g.paid > 0 ? `<span class="bad">${won(g.rev - g.paid)}원</span>` : '-'}</td></tr>`).join('') || '<tr><td colspan="6" class="a-empty">기록이 없습니다.</td></tr>';
  }

  let alertTok = 0;
  $('bzAlerts').addEventListener('click', e => { const a = e.target.closest('[data-client]'); if (!a) return; e.preventDefault(); if (A.openClient) A.openClient(a.dataset.client); });
  async function run() {
    const r = range(), c = cmpRange(r);
    $('bzLoading').hidden = false;
    try {
      const from = c.from < r.from ? c.from : r.from, to = r.to > c.to ? r.to : c.to;
      const data = await fetchAll(from, to);
      render(compute(data, r), compute(data, c));
    } catch (e) { toast('대시보드를 불러오지 못했습니다: ' + (e.message || e)); }
    $('bzLoading').hidden = true;
  }

  // ---------- 조작 ----------
  function syncControls() {
    document.querySelectorAll('#bzModes .dp-chip').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    $('bzCmpRow').hidden = mode === 'ytd';
    document.querySelectorAll('#bzCmp .dp-chip').forEach(b => { b.hidden = mode !== 'month' && !['prev', 'y'].includes(b.dataset.cmp); b.classList.toggle('on', b.dataset.cmp === cmp); });
    $('bzCustom').hidden = mode !== 'custom';
    $('bzPick').hidden = mode === 'custom';
    $('bzPick').type = mode === 'month' ? 'month' : 'date';
    $('bzPick').value = mode === 'month' ? anchor.slice(0, 7) : anchor;
  }
  $('bzModes').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (!b) return; mode = b.dataset.mode; if (mode !== 'month' && !['prev', 'y'].includes(cmp)) cmp = 'prev';
    if (mode === 'custom' && !custom) custom = { from: addD(today(), -29), to: today() }; if (mode === 'custom') { $('bzFrom').value = custom.from; $('bzTo').value = custom.to; } syncControls(); run(); });
  $('bzCmp').addEventListener('click', e => { const b = e.target.closest('[data-cmp]'); if (!b) return; cmp = b.dataset.cmp; syncControls(); run(); });
  $('bzPick').addEventListener('change', e => { const v = e.target.value; if (!v) return; anchor = v.length === 7 ? v + '-01' : v; run(); });
  $('bzPrev').addEventListener('click', () => { shift(-1); });
  $('bzNext').addEventListener('click', () => { shift(1); });
  function shift(n) { anchor = mode === 'month' ? addM(anchor, n) : mode === 'week' ? addD(anchor, 7 * n) : mode === 'ytd' ? `${+anchor.slice(0, 4) + n}-01-01` : addD(anchor, n); syncControls(); run(); }
  $('bzApply').addEventListener('click', () => { const f = $('bzFrom').value, t = $('bzTo').value; if (!f || !t || f > t) { toast('시작일과 종료일을 확인해 주세요.'); return; } custom = { from: f, to: t }; run(); });

  let started = false;
  document.addEventListener('admin:tab', e => { if (e.detail !== 'biz') return; if (!started) { started = true; syncControls(); } run(); });

  // ---------- 미리보기용 예시 ----------
  function demoData(from, to) {
    const vehicles = [{ short_no: '3061', vtype: '리프트', seats: 28, active: true, monthly_fixed: 1200000 }, { short_no: '7573', vtype: '우등', seats: 28, active: true }, { short_no: '3468', vtype: '일반', seats: 45, active: true }, { short_no: '2523', vtype: '리프트', seats: 34, active: true }];
    const sheets = [], hanagae = [];
    for (let d = from; d <= to; d = addD(d, 1)) {
      const dow = D(d).getDay(), rows = [];
      if (dow > 0 && dow < 6) rows.push({ kind: '통근', driver: '박재원', car: '3468', commute: '교하-세브란스', client: '세브란스병원', amount: '180000', paid: +d.slice(8) < 20 });
      if (+d.slice(8) % 3 === 0) rows.push({ kind: '전세', driver: '황영환', car: '7573', origin: '서울', dest: '평창', client: '(예시) 한빛테크', amount: '1200000', paid: +d.slice(8) < 10, payday: `${+d.slice(5, 7)}/${Math.min(28, +d.slice(8) + 3)}` });
      if (dow === 6) { rows.push({ kind: '하나개', driver: '문준기', car: '3061', client: '하나개 셔틀' }); hanagae.push({ trip_date: d, revenue: 780000, paid: 700000, unpaid: 80000, passengers: 52, bookings: 20 }); }
      if (+d.slice(8) % 7 === 0) rows.push({ kind: '전세', driver: '노준호', car: '2523', origin: '마포복지관', dest: '을왕리', vtype: '리프트', client: '(예시) 마포복지관', amount: '650000', paid: true });
      if (rows.length) sheets.push({ sheet_date: d, rows });
    }
    const drivers = [{ name: '박재원', emp_type: '정규', monthly_pay: 3800000, vehicle_short_no: '3468', active: true }, { name: '황영환', emp_type: '정규', monthly_pay: 3600000, vehicle_short_no: '7573', active: true },
      { name: '문준기', emp_type: '예비', daily_pay: 180000, active: true }];
    return { drivers, sheets, hanagae, quotes: [{ created_at: from + 'T10:00:00', status: 'won' }, { created_at: from + 'T11:00:00', status: 'new' }, { created_at: to + 'T09:00:00', status: 'quoted' }], vehicles };
  }
})();
