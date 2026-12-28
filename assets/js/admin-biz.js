// 홍익관광 관리자 — 비즈니스 대시보드 (회사 전체 = 배차표 + 하나개 셔틀, 운행일 기준)
// 회사 전체 → 장르(운행 종류) → 버스 → 고객 → 운행까지 눌러서 내려간다. 오늘 할 일은 admin-today.js, 고객 등급은 admin-vip.js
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
  const KINDS = A.KINDS.map(x => x[0]);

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
  async function fetchAll(from, to, tFrom, tTo) {   // tFrom~tTo: 추이 차트용(작년~올해) 배차·하나개
    if (DEMO) { const d = demoData(tFrom, tTo, from, to); d.logs = A.loadLogs ? await A.loadLogs(from, to) : []; return d; }
    const [s, h, q, v, dr] = await Promise.all([
      sb.from('dispatch_sheets').select('sheet_date,rows').gte('sheet_date', tFrom).lte('sheet_date', tTo),
      sb.rpc('biz_hanagae_daily', { p_from: tFrom, p_to: tTo }),
      sb.from('quote_requests').select('created_at,status,service').gte('created_at', from + 'T00:00:00+09:00').lte('created_at', to + 'T23:59:59+09:00'),
      sb.from('company_vehicles').select('short_no,plate,vtype,kind_label,seats,active,monthly_fixed').order('sort_order').order('short_no'),
      sb.from('company_drivers').select('name,emp_type,monthly_pay,daily_pay,vehicle_short_no,active'),
    ]);
    const logs = A.loadLogs ? await A.loadLogs(from, to) : [];
    const err = s.error || h.error || q.error || v.error || dr.error;
    if (err) throw err;
    return { sheets: s.data || [], hanagae: h.data || [], quotes: q.data || [], vehicles: v.data || [], drivers: dr.data || [], logs };
  }

  // 배차표 줄 + 하나개 예약 매출 → 운행 목록 (rev=매출, paidAmt=입금)
  function expand(data, inR) {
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
    return { hanDay, runs, orphan, all: runs.concat(orphan) };
  }

  // 한 기간의 모든 숫자 계산
  function compute(data, r) {
    const inR = d => d >= r.from && d <= r.to;
    const days = daysBetween(r.from, r.to);
    const { hanDay, runs, all } = expand(data, inR);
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

    const clients = {}; runs.filter(x => x.kind !== '하나개').forEach(x => { const c = (x.client || '(업체 미입력)').trim(); const o = clients[c] = clients[c] || { name: c, runs: 0, rev: 0, unpaid: 0 }; o.runs++; o.rev += x.rev; o.unpaid += x.rev - x.paidAmt; });
    const drivers = {}; runs.forEach(x => { const n = (x.driver || '').trim(); if (!n) return; const o = drivers[n] = drivers[n] || { name: n, runs: 0, days: new Set(), rev: 0 }; o.runs++; o.days.add(x.date); o.rev += x.rev; });
    const quotes = data.quotes.filter(q => inR(iso(new Date(q.created_at))));
    return { r, days, revenue, cost, laborTotal, laborNoBus, fixedTotal, variTotal, noPay, laborOf, profit: revenue - cost, paid, unpaid: revenue - paid, overdue, runs: all.length, util, quotes: quotes.length, won: quotes.filter(q => q.status === 'won').length,
      han, buses, clients: Object.values(clients).sort((a, b) => b.rev - a.rev), drivers: Object.values(drivers).map(o => ({ ...o, days: o.days.size })).sort((a, b) => b.runs - a.runs), all, act };
  }
  function busStat(no, vehicle, xs, days) {
    const ds = new Set(xs.map(x => x.date));
    const kinds = {}; xs.forEach(x => { kinds[x.kind] = (kinds[x.kind] || 0) + 1; });
    const drv = {}; xs.forEach(x => { if (x.driver) drv[x.driver] = (drv[x.driver] || 0) + 1; });
    const rev = xs.reduce((a, x) => a + x.rev, 0);
    return { no, vehicle, runs: xs.length, days: ds.size, idle: vehicle ? days - ds.size : null, util: vehicle ? pct(ds.size, days) : null, rev,
      perDay: ds.size ? rev / ds.size : 0, perRun: xs.length ? rev / xs.length : 0,
      mainKind: Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${A.kindName(k)} ${n}`).join(' · '),
      mainDriver: (Object.entries(drv).sort((a, b) => b[1] - a[1])[0] || [''])[0], dates: ds };
  }
  function dueDate(x) {
    const s = String(x.payday || '').trim(); const m = s.match(/(\d+)\D+(\d+)(?:\D+(\d+))?/); if (!m) return null;
    if (m[3]) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    return `${x.date.slice(0, 4)}-${pad(m[1])}-${pad(m[2])}`;
  }

  // ---------- 화면 상태 ----------
  let view = 'sales';   // sales 매출 · util 가동률 · cost 비용·이익
  let sel = { kind: null, car: null, client: null }, trendMode = 'month', showLast = true, busBy = 'rev', busGrp = '', showIdle = false, moreRuns = false, last = null;
  const NOBUS = '미지정';
  const carOf = x => carKey(x) || NOBUS;
  const clientOf = x => (x.kind === '하나개' ? '하나개 셔틀 손님' : (x.client || '(업체 미입력)').trim());
  const isSel = () => !!(sel.kind || sel.car || sel.client);
  const hit = x => (!sel.kind || x.kind === sel.kind) && (!sel.car || carOf(x) === sel.car) && (!sel.client || clientOf(x) === sel.client);
  const sumOf = (xs, f) => xs.reduce((a, x) => a + (f(x) || 0), 0);
  const grpName = v => (!v ? NOBUS : v.vtype === '일반' ? (/중형/.test(v.kind_label || '') || (v.seats && v.seats < 30) ? '중형' : '대형') : v.vtype);
  const GRPS = ['우등', '대형', '중형', '리프트'];
  const big = n => (n >= 10000 ? `${(Math.round(n / 1000) / 10).toLocaleString('ko-KR')}만원` : `${won(n)}원`);
  // 증감: 기준이 0이면 "새로"
  const delta = (a, b) => {
    if (!b) return a ? '<span class="dl up">▲ 새로</span>' : '<span class="muted">-</span>';
    const p = Math.round(((a - b) / Math.abs(b)) * 100);
    return p ? `<span class="dl ${p > 0 ? 'up' : 'down'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>` : '<span class="dl">변동 없음</span>';
  };
  const points = (a, b) => { const p = Math.round((a - b) * 10) / 10; return p ? `<span class="dl ${p > 0 ? 'up' : 'down'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%p</span>` : '<span class="dl">변동 없음</span>'; };
  const card = (label, val, sub, d) => `<div class="kpi"><span>${label}</span><strong>${val}</strong><div class="kpi-sub">${d || ''}${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  const busLabel = no => (no === NOBUS ? '버스 미지정' : no);

  function render(cur, prev, data) {
    last = { cur, prev, data };
    document.querySelectorAll('#bzViews [data-view]').forEach(b => { const on = b.dataset.view === view; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    document.querySelectorAll('#bzDash [data-v]').forEach(el => { el.hidden = el.dataset.v !== view; });
    $('bzTrendSec').hidden = view === 'cost'; $('bzPath').hidden = view !== 'sales';
    $('bzTrendT').textContent = view === 'util' ? '가동률 추이' : '매출 추이';
    if (view === 'util') return renderUtil(cur, prev, data);
    if (view === 'cost') return renderCost(cur, prev);
    const t = today(), xs = cur.all.filter(hit), ps = prev.all.filter(hit), on = isSel();
    const rev = sumOf(xs, x => x.rev), prv = sumOf(ps, x => x.rev), paid = sumOf(xs, x => x.paidAmt), unpaid = rev - paid;
    const inNow = t >= cur.r.from && t <= cur.r.to, leftDays = inNow ? daysBetween(t, cur.r.to) - 1 : 0;
    const planned = sumOf(xs.filter(x => x.date > t), x => x.rev);
    const y = +anchor.slice(0, 4);

    // 지금 보고 있는 위치
    const crumbs = [sel.kind && ['kind', A.kindName(sel.kind)], sel.car && ['car', busLabel(sel.car) + (sel.car === NOBUS ? '' : ' 버스')], sel.client && ['client', sel.client]].filter(Boolean);
    $('bzPath').innerHTML = `<button type="button" class="bz-crumb${on ? '' : ' on'}" data-clear="all">회사 전체</button>${crumbs.map(([k, n]) => `<span>›</span><button type="button" class="bz-crumb on" data-clear="${k}" aria-label="${esc(n)} 빼기">${esc(n)} ✕</button>`).join('')}`;

    // 결론 한 줄
    const who = crumbs.map(c => esc(c[1])).join(' · ');
    const p = prv ? Math.round(((rev - prv) / prv) * 100) : null;
    const cmpTxt = !rev && !prv ? '' : p === null ? '' : p === 0 ? `${prev.r.label}과 같습니다. ` : `${prev.r.label}보다 ${Math.abs(p)}% ${p > 0 ? '늘었습니다' : '줄었습니다'}. `;
    $('bzHead').innerHTML = `${esc(cur.r.label)} ${who ? who + ' ' : ''}매출은 <b>${big(rev)}</b>입니다. ${esc(cmpTxt)}${unpaid > 0 ? `받을 돈은 <b>${big(unpaid)}</b>입니다.` : ''}`;
    $('bzRange').textContent = `${cur.r.from} ~ ${cur.r.to} · 비교 ${prev.r.label}${leftDays > 0 ? ` · 아직 ${leftDays}일 남음` : ''}${planned ? ` · 앞으로 예정된 운행 ${big(planned)} 포함` : ''}`;

    // 큰 숫자 4개
    const yTo = y === +t.slice(0, 4) ? t : `${y}-12-31`;
    const yAll = expand(data, d => d >= `${y}-01-01` && d <= yTo).all.filter(hit), lAll = expand(data, d => d >= `${y - 1}-01-01` && d <= `${y - 1}${yTo.slice(4)}`).all.filter(hit);
    const yRev = sumOf(yAll, x => x.rev), lRev = sumOf(lAll, x => x.rev);
    const over = cur.overdue.filter(hit);
    $('bzCards').innerHTML = [
      card(`${esc(cur.r.label)} 매출`, won(rev) + '원', `${esc(prev.r.label)} ${big(prv)}`, delta(rev, prv)),
      card(`${y}년 누계`, won(yRev) + '원', lRev ? `작년 같은 기간 ${big(lRev)}` : '작년 기록 없음', lRev ? delta(yRev, lRev) : ''),
      card('받을 돈 <small>(미수금)</small>', won(unpaid) + '원', over.length ? `<b class="bad">결제일 지난 ${over.length}건</b>` : '결제일 지난 건 없음'),
      on ? card('회사 매출에서 비중', (cur.revenue ? Math.round(rev / cur.revenue * 100) : 0) + '%', `회사 전체 ${big(cur.revenue)}`)
        : cur.cost ? card('이익 <small>(추정)</small>', `<span class="${cur.profit < 0 ? 'bad' : ''}">${won(cur.profit)}원</span>`, `비용 ${big(cur.cost)} · 이익률 ${pct(cur.profit, cur.revenue)}%`)
          : card('이익', '<span class="muted">계산 전</span>', '운행일지·고정비·급여를 넣으면 나옵니다'),
    ].join('');

    renderTrend();

    // 장르별
    $('bzKindSec').hidden = !!sel.kind;
    if (!sel.kind) {
      const qk = {}; (data.quotes || []).forEach(q => { const d = iso(new Date(q.created_at)); if (d < cur.r.from || d > cur.r.to) return; const k = A.kindOfService(q.service), o = qk[k] = qk[k] || { n: 0, w: 0 }; o.n++; if (q.status === 'won') o.w++; });
      const g = KINDS.map(k => { const a = xs.filter(x => x.kind === k); return { k, rev: sumOf(a, x => x.rev), n: a.length, prv: sumOf(ps.filter(x => x.kind === k), x => x.rev), q: qk[k] || { n: 0, w: 0 } }; }).sort((a, b) => b.rev - a.rev || b.n - a.n);
      const mx = Math.max(1, ...g.map(x => x.rev));
      $('bzKinds').innerHTML = `<div class="bz-r bz-rk th"><span>장르</span><span></span><span>매출</span><span>비중</span><span>${esc(cmpShort())} 대비</span><span>운행</span><span>${on ? '' : '문의 → 계약'}</span></div>` + g.map(x => `<button type="button" class="bz-r bz-rk${x.n ? '' : ' zero'}" data-kind="${x.k}" ${x.n ? '' : 'disabled'}><b>${A.kindName(x.k)}</b><i class="bz-b"><i style="width:${x.rev / mx * 100}%"></i></i><b class="n">${big(x.rev)}</b><span class="n">${rev ? Math.round(x.rev / rev * 100) : 0}%</span><span class="n">${delta(x.rev, x.prv)}</span><span class="n">${x.n}건</span><span class="n">${on ? '' : x.q.n ? `${x.q.n} → ${x.q.w}건` : '-'}</span></button>`).join('');
    }

    // 버스별
    $('bzBusSec').hidden = !!sel.car;
    if (!sel.car) {
      const m = {}; xs.forEach(x => { const k = carOf(x); (m[k] = m[k] || []).push(x); });
      const pm = {}; ps.forEach(x => { pm[carOf(x)] = (pm[carOf(x)] || 0) + x.rev; });
      const past = cur.r.from > t ? 0 : daysBetween(cur.r.from, cur.r.to > t ? t : cur.r.to);   // 쉰 날은 오늘까지만
      const veh = no => data.vehicles.find(v => v.short_no === no);
      const nos = [...new Set([...data.vehicles.filter(v => v.active).map(v => v.short_no), ...Object.keys(m)])];
      let g = nos.map(no => { const a = m[no] || [], dd = new Set(a.map(x => x.date)), ds = dd.size, r = sumOf(a, x => x.rev), v = veh(no); return { rest: Math.max(0, past - [...dd].filter(d => d <= t).length), no, v, grp: no === NOBUS ? NOBUS : v ? grpName(v) : '미등록', n: a.length, ds, rev: r, per: ds && no !== NOBUS ? r / ds : 0, prv: pm[no] || 0 }; });
      $('bzGrps').innerHTML = [['', '전체', g], ...GRPS.map(k => [k, k, g.filter(x => x.grp === k)])].filter(x => x[2].length).map(([k, n, a]) => `<button type="button" class="bz-grp${busGrp === k ? ' on' : ''}" data-grp="${k}"><b>${n} <small>${a.filter(x => x.no !== NOBUS).length}대</small></b><span>${big(sumOf(a, x => x.rev))}</span></button>`).join('');
      if (busGrp) g = g.filter(x => x.grp === busGrp);
      const act = g.filter(x => x.n).sort((a, b) => (a.no === NOBUS) - (b.no === NOBUS) || b[busBy] - a[busBy] || b.n - a.n), idle = g.filter(x => !x.n);
      const mx = Math.max(1, ...act.map(x => x[busBy]));
      document.querySelectorAll('#bzBusBy [data-by]').forEach(b => b.classList.toggle('on', b.dataset.by === busBy));
      $('bzBusRows').innerHTML = (act.length ? `<div class="bz-r bz-rb th"><span>버스</span><span></span><span>매출</span><span>하루 매출</span><span>운행한 날</span><span>${esc(cmpShort())} 대비</span></div>` : '') + act.map(x => `<button type="button" class="bz-r bz-rb" data-car="${esc(x.no)}"><b class="${x.no === NOBUS ? 'warn' : ''}">${esc(busLabel(x.no))} <small>${x.no === NOBUS ? `배차 ${x.n}건` : esc(x.grp)}</small></b><i class="bz-b"><i style="width:${x[busBy] / mx * 100}%"></i></i><b class="n">${big(x.rev)}</b><span class="n">${x.no === NOBUS ? '-' : `<em>하루 </em>${big(x.per)}`}</span><span class="n">${x.ds}일${on || x.no === NOBUS ? '' : ` <small>쉰 날 ${x.rest}일</small>`}</span><span class="n">${delta(x.rev, x.prv)}</span></button>`).join('')
        + (!act.length ? '<p class="a-empty">이 기간에 운행 기록이 없습니다.</p>' : '')
        + (idle.length && !on ? `<button type="button" class="bz-fold" id="bzIdle" aria-expanded="${showIdle}">운행 없는 버스 ${idle.length}대 ${showIdle ? '접기 ▴' : '보기 ▾'}</button>${showIdle ? `<div class="bz-idle">${idle.map(x => `<span><b>${esc(x.no)}</b> ${esc(x.grp)}</span>`).join('')}</div>` : ''}` : '');
    }

    // 고객별 (VIP 등급 함께)
    $('bzClientSec').hidden = !!sel.client;
    if (!sel.client) {
      const m = {}; xs.forEach(x => { const c = clientOf(x), o = m[c] = m[c] || { c, rev: 0, n: 0, un: 0 }; o.rev += x.rev; o.n++; o.un += x.rev - x.paidAmt; });
      const g = Object.values(m).sort((a, b) => b.rev - a.rev || b.n - a.n).slice(0, 10), mx = Math.max(1, ...g.map(x => x.rev));
      const draw = badge => { $('bzClients').innerHTML = g.length ? `<div class="bz-r bz-rc th"><span>고객</span><span></span><span>매출</span><span>비중</span><span>운행</span><span>받을 돈</span></div>` + g.map(x => `<button type="button" class="bz-r bz-rc" data-client="${esc(x.c)}"><b>${esc(x.c)} ${badge(x.c)}</b><i class="bz-b"><i style="width:${x.rev / mx * 100}%"></i></i><b class="n">${big(x.rev)}</b><span class="n">${rev ? Math.round(x.rev / rev * 100) : 0}%</span><span class="n">${x.n}건</span><span class="n">${x.un > 0 ? `<b class="bad">${big(x.un)}</b>` : '<span class="muted">없음</span>'}</span></button>`).join('') : '<p class="a-empty">이 기간에 거래 기록이 없습니다.</p>'; };
      draw(() => '');
      const tok = ++vipTok;
      if (A.vipData) A.vipData().then(v => { if (tok !== vipTok) return; const by = {}; v.list.forEach(x => { by[A.clientKey(x.c.name)] = x.s.grade; }); draw(n => { const gr = by[A.clientKey(n)]; return ['VVIP', 'VIP', '골드'].includes(gr) ? A.vipBadge(gr) : ''; }); }).catch(() => {});
    }

    // 운행 목록 (무언가를 골랐을 때)
    $('bzRunSec').hidden = !on;
    if (on) {
      const a = [...xs].sort((x, z) => z.date.localeCompare(x.date)), show = moreRuns ? a : a.slice(0, 15);
      $('bzRunN').textContent = `${a.length}건`;
      $('bzRuns').innerHTML = show.map(x => `<button type="button" class="bz-r bz-rr" data-day="${x.date}"><b>${+x.date.slice(5, 7)}/${+x.date.slice(8)} (${'일월화수목금토'[D(x.date).getDay()]})</b><span>${A.kindName(x.kind)}</span><span>${esc(busLabel(carOf(x)))}</span><span class="l">${esc(clientOf(x))}<small>${esc(x.commute || [x.origin, x.dest].filter(Boolean).join(' → '))}</small></span><b class="n">${x.rev ? big(x.rev) : '-'}</b><span class="n">${!x.rev ? '' : x.rev - x.paidAmt > 0 ? '<span class="bad">받을 돈</span>' : '<span class="paid-ok">입금 완료</span>'}</span></button>`).join('') + (a.length > show.length ? `<button type="button" class="bz-fold" id="bzMoreRuns">나머지 ${a.length - show.length}건 더 보기 ▾</button>` : '');
    }
    $('bzMore').hidden = on;
    if (!on) renderDetail(cur);
  }
  let vipTok = 0;
  const cmpShort = () => (mode === 'ytd' || cmp === 'y' ? '작년' : mode !== 'month' ? '직전' : { prev: '전월', m2: '2개월 전', q: '3개월 전', h: '6개월 전' }[cmp] || '전월');

  // ---------- 추이 차트 (올해 · 작년 두 선) ----------
  function trendData() {
    const { data } = last, y = +anchor.slice(0, 4), t = today(), mo = anchor.slice(5, 7);
    const all = expand(data, d => d >= `${y - 1}-01-01` && d <= `${y}-12-31`).all, first = all.map(x => x.date).sort()[0] || null;
    const util = view === 'util', act = new Set(data.vehicles.filter(v => v.active).map(v => v.short_no));
    const mine = util ? [] : all.filter(hit), mk = (yy, n, key, sum) => Array.from({ length: n }, (_, i) => { const k = key(yy, i); return !first || k < first.slice(0, k.length) || k > t.slice(0, k.length) ? null : sum(k); });
    if (util) {   // 가동률 = 나간 버스 수(날마다) ÷ (버스 대수 × 날수), 오늘까지만
      const out = {}, seen = new Set(); all.forEach(x => { const k = carKey(x); if (!act.has(k) || x.date > t || seen.has(k + x.date)) return; seen.add(k + x.date); [x.date, x.date.slice(0, 7)].forEach(d => { out[d] = (out[d] || 0) + 1; }); });
      const share = (k, n) => (act.size && n ? Math.round((out[k] || 0) / (act.size * n) * 1000) / 10 : 0);
      if (trendMode === 'month') { const f = yy => mk(yy, 12, (a, i) => `${a}-${pad(i + 1)}`, k => { const e = endOfMonth(k + '-01'); return share(k, +(e > t ? t : e).slice(8)); }); return { labels: Array.from({ length: 12 }, (_, i) => `${i + 1}월`), a: f(y), b: f(y - 1), an: `${y}년`, bn: `${y - 1}년` }; }
      const n = +endOfMonth(`${y}-${mo}-01`).slice(8), f = yy => mk(yy, n, (a, i) => `${a}-${mo}-${pad(i + 1)}`, k => share(k, 1));
      return { labels: Array.from({ length: n }, (_, i) => `${i + 1}일`), a: f(y), b: f(y - 1), an: `${y}년 ${+mo}월`, bn: `${y - 1}년 ${+mo}월` };
    }
    if (trendMode === 'month') {
      const m = {}; mine.forEach(x => { const k = x.date.slice(0, 7); m[k] = (m[k] || 0) + x.rev; });
      const f = yy => mk(yy, 12, (a, i) => `${a}-${pad(i + 1)}`, k => m[k] || 0);
      return { labels: Array.from({ length: 12 }, (_, i) => `${i + 1}월`), a: f(y), b: f(y - 1), an: `${y}년`, bn: `${y - 1}년` };
    }
    const m = {}; mine.forEach(x => { m[x.date] = (m[x.date] || 0) + x.rev; });
    const n = +endOfMonth(`${y}-${mo}-01`).slice(8), f = yy => mk(yy, n, (a, i) => `${a}-${mo}-${pad(i + 1)}`, k => m[k] || 0);
    return { labels: Array.from({ length: n }, (_, i) => `${i + 1}일`), a: f(y), b: f(y - 1), an: `${y}년 ${+mo}월`, bn: `${y - 1}년 ${+mo}월` };
  }
  function renderTrend() {
    if (!last || view === 'cost') return;
    const util = view === 'util', V = v => (util ? `${v}%` : won(v) + '원'), S = v => (util ? `${v}%` : man(v)), T = trendData(), box = $('bzChart'), W = Math.max(300, box.clientWidth), small = W < 640, H = small ? 250 : 320, L = small ? (util ? 48 : 66) : 70, R = 18, top = 34, bot = 34;
    const hasB = T.b.some(v => v !== null), useB = hasB && showLast, n = T.labels.length;
    const mx = Math.max(0, ...T.a.map(v => v || 0), ...(useB ? T.b.map(v => v || 0) : []));
    const raw = (mx || (util ? 100 : 1000000)) / 4, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p10).find(k => k >= raw), max = step * 4;
    const X = i => L + (W - L - R) * (trendMode === 'month' ? (i + .5) / n : i / (n - 1)), Y = v => top + (H - top - bot) * (1 - v / max);
    const tick = v => (v === 0 ? '0' : util ? `${v}%` : `${(v / 10000).toLocaleString('ko-KR')}만`);
    const line = (arr, c) => { let d = '', pen = false; arr.forEach((v, i) => { if (v === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; }); return `<path d="${d}" class="tl ${c}"/>`; };
    const r = trendMode === 'month' ? 5 : 4;
    const dots = (arr, c) => arr.map((v, i) => (v === null || (trendMode === 'day' && small && !v) ? '' : `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="${r}" class="td ${c}"/>`)).join('');
    const peak = T.a.indexOf(Math.max(...T.a.map(v => (v === null ? -1 : v)))), lastI = T.a.reduce((a, v, i) => (v !== null ? i : a), -1);
    const lab = T.a.map((v, i) => { if (!v) return ''; if (!(trendMode === 'month' && !small) && i !== peak && i !== lastI) return ''; const anc = i === 0 && trendMode === 'day' ? 'start' : i === n - 1 && trendMode === 'day' ? 'end' : 'middle'; return `<text x="${X(i).toFixed(1)}" y="${(Y(v) - 13).toFixed(1)}" text-anchor="${anc}" class="tv">${S(v)}</text>`; }).join('');
    const every = trendMode === 'month' ? 1 : small ? 5 : n > 20 && W < 1100 ? 3 : 1;
    const sel0 = trendMode === 'month' && mode === 'month' ? +anchor.slice(5, 7) - 1 : -1;
    box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(T.an)} ${util ? '가동률' : '매출'} 추이 꺾은선 차트">
      ${sel0 >= 0 ? `<rect x="${X(sel0) - (W - L - R) / n / 2}" y="${top - 20}" width="${(W - L - R) / n}" height="${H - top - bot + 20}" class="ts"/>` : ''}
      ${[0, 1, 2, 3, 4].map(i => `<line x1="${L}" x2="${W - R}" y1="${Y(step * i)}" y2="${Y(step * i)}" class="tg${i ? '' : ' z'}"/><text x="${L - 10}" y="${Y(step * i) + 5}" text-anchor="end" class="ta">${tick(step * i)}</text>`).join('')}
      ${T.labels.map((l, i) => ((i % every === 0) ? `<text x="${X(i)}" y="${H - 10}" text-anchor="middle" class="ta${i === sel0 ? ' on' : ''}">${trendMode === 'month' && small ? l.replace('월', '') : every === 1 && trendMode === 'day' ? l.replace('일', '') : l}</text>` : '')).join('')}
      ${useB ? line(T.b, 'b') + dots(T.b, 'b') : ''}${line(T.a, 'a')}${dots(T.a, 'a')}${lab}
      <line id="bzCross" y1="${top - 10}" y2="${H - bot}" class="tc" visibility="hidden"/></svg><div class="bz-tip" id="bzTip" hidden></div>`;
    $('bzLegend').innerHTML = `<span class="lg a"><i></i>${T.an}</span><button type="button" class="lg b${useB ? ' on' : ''}" id="bzLast" ${hasB ? '' : 'disabled'} aria-pressed="${useB}"><i></i>${T.bn}${hasB ? (useB ? '' : ' 켜기') : ' · 기록 없음'}</button>`;
    $('bzTrendNote').textContent = [hasB ? '' : `${T.bn} 기록이 아직 없습니다. 기록이 쌓이면 회색 점선이 자동으로 함께 나옵니다.`, !util && last.data.sheets.some(x => x.sheet_date > today()) ? '이번 달과 이후 금액에는 배차표에 넣어 둔 예정 운행도 들어 있습니다.' : ''].filter(Boolean).join(' ');
    $('bzTrendTbl').innerHTML = `<thead><tr><th>${trendMode === 'month' ? '월' : '날짜'}</th><th>${T.an}</th><th>${T.bn}</th><th>증감</th></tr></thead><tbody>${T.labels.map((l, i) => (T.a[i] === null && T.b[i] === null ? '' : `<tr><td>${l}</td><td class="money">${T.a[i] === null ? '-' : V(T.a[i])}</td><td class="money">${T.b[i] === null ? '-' : V(T.b[i])}</td><td>${T.a[i] !== null && T.b[i] ? (util ? points(T.a[i], T.b[i]) : delta(T.a[i], T.b[i])) : '-'}</td></tr>`)).join('')}</tbody>`;
    // 가까운 점의 값 보여 주기 · 월을 누르면 그 달로 이동
    const svg = box.querySelector('svg'), near = e => { const x = e.clientX - svg.getBoundingClientRect().left; let b = 0; T.labels.forEach((_, i) => { if (Math.abs(X(i) - x) < Math.abs(X(b) - x)) b = i; }); return b; };
    const hide = () => { $('bzTip').hidden = true; $('bzCross').setAttribute('visibility', 'hidden'); };
    svg.addEventListener('pointermove', e => { const i = near(e); if (T.a[i] === null && (!useB || T.b[i] === null)) return hide();
      const c = $('bzCross'); c.setAttribute('x1', X(i)); c.setAttribute('x2', X(i)); c.setAttribute('visibility', 'visible');
      const tip = $('bzTip'); tip.hidden = false; tip.innerHTML = `<b>${T.labels[i]}</b><span><i class="a"></i>${T.an}<b>${T.a[i] === null ? '-' : V(T.a[i])}</b></span>${useB ? `<span><i class="b"></i>${T.bn}<b>${T.b[i] === null ? '-' : V(T.b[i])}</b></span>` : ''}`;
      const w = tip.offsetWidth; tip.style.left = `${Math.min(W - w - 4, Math.max(4, X(i) + (X(i) > W / 2 ? -w - 14 : 14)))}px`; });
    svg.addEventListener('pointerleave', hide);
    if (trendMode === 'month') svg.addEventListener('click', e => { const i = near(e); if (T.a[i] === null) return; mode = 'month'; anchor = `${anchor.slice(0, 4)}-${pad(i + 1)}-01`; syncControls(); run(); });
  }

  // ---------- 매출 탭: 빠진 입력 · 버스 × 장르 · 날짜별 표 ----------
  function renderDetail(cur) {
    const notes = [], orphanDays = cur.all.filter(x => x.orphan).length, noBus = cur.all.filter(x => !x.orphan && !carKey(x)).length;
    if (orphanDays) notes.push(`하나개 운행 <b>${orphanDays}일</b>이 배차표에 없어 버스별 실적에 빠져 있습니다. 배차표에 "하나개 셔틀" 줄을 넣어 주세요.`);
    if (noBus) notes.push(`버스 번호가 없는 배차가 <b>${noBus}건</b> 있습니다. 배차표에서 버스를 넣으면 버스별 매출에 들어갑니다.`);
    $('bzMiss').hidden = !notes.length;
    $('bzMissN').textContent = `입력이 빠진 곳이 ${notes.length}가지 있습니다`;
    $('bzAlerts').innerHTML = notes.map(a => `<li>${a}</li>`).join('');

    // 버스 × 장르 표
    const ks = KINDS.filter(k => cur.all.some(x => x.kind === k)), rows = {};
    cur.all.forEach(x => { const c = carOf(x), o = rows[c] = rows[c] || {}; o[x.kind] = (o[x.kind] || 0) + x.rev; });
    const tot = o => Object.values(o).reduce((a, b) => a + b, 0), list = Object.entries(rows).sort((a, b) => (a[0] === NOBUS) - (b[0] === NOBUS) || tot(b[1]) - tot(a[1])), mxc = Math.max(1, ...list.flatMap(([, o]) => Object.values(o)));
    $('bzCross2').innerHTML = `<thead><tr><th>버스</th>${ks.map(k => `<th>${A.kindName(k)}</th>`).join('')}<th>합계</th></tr></thead><tbody>${list.map(([c, o]) => `<tr><td><b>${esc(busLabel(c))}</b></td>${ks.map(k => (o[k] === undefined ? '<td class="money muted">-</td>' : `<td class="money"><button type="button" class="bz-cell" style="background:rgba(31,71,200,${(.05 + o[k] / mxc * .22).toFixed(2)})" data-cell="${esc(c)}|${k}">${big(o[k])}</button></td>`)).join('')}<td class="money"><b>${big(tot(o))}</b></td></tr>`).join('') || `<tr><td class="a-empty">기록이 없습니다.</td></tr>`}</tbody>`;

    const groups = {}, keyOf = d => (mode === 'ytd' ? d.slice(0, 7) : d);
    cur.all.forEach(x => { const k = keyOf(x.date); const g = groups[k] = groups[k] || { k, runs: 0, rev: 0, paid: 0, cars: new Set(), han: 0 }; g.runs++; g.rev += x.rev; g.paid += x.paidAmt; if (carKey(x)) g.cars.add(carKey(x)); if (x.kind === '하나개') g.han += x.rev; });
    $('bzPeriodHead').textContent = mode === 'ytd' ? '월' : '날짜';
    $('bzPeriods').innerHTML = Object.values(groups).sort((a, b) => a.k.localeCompare(b.k)).map(g => `<tr><td><b>${esc(mode === 'ytd' ? `${+g.k.slice(5)}월` : `${+g.k.slice(5, 7)}/${+g.k.slice(8)} (${'일월화수목금토'[D(g.k).getDay()]})`)}</b></td><td>${g.runs}건</td><td>${g.cars.size}대</td><td class="money"><b>${won(g.rev)}원</b></td><td class="money">${won(g.han)}원</td><td class="money">${g.rev - g.paid > 0 ? `<span class="bad">${won(g.rev - g.paid)}원</span>` : '-'}</td></tr>`).join('') || '<tr><td colspan="6" class="a-empty">기록이 없습니다.</td></tr>';
  }

  // ---------- 가동률 탭 ----------
  function utilOf(cur, data) {   // 오늘까지 지난 날만 센다
    const t = today(), end = cur.r.to > t ? t : cur.r.to, days = cur.r.from > t ? 0 : daysBetween(cur.r.from, end), act = data.vehicles.filter(v => v.active);
    const xs = cur.all.filter(x => !x.orphan && x.date <= end), on = {}; xs.forEach(x => { const k = carKey(x); if (k) (on[k] = on[k] || {})[x.date] = (((on[k] || {})[x.date]) || 0) + 1; });
    const list = act.map(v => { const d = on[v.short_no] || {}, n = Object.keys(d).length; return { v, d, n, runs: Object.values(d).reduce((a, b) => a + b, 0), util: days ? Math.round(n / days * 1000) / 10 : 0 }; });
    const out = list.reduce((a, b) => a + b.n, 0);
    return { days, end, act, xs, list, out, util: days && act.length ? Math.round(out / (act.length * days) * 1000) / 10 : null, used: list.filter(b => b.n).length };
  }
  function renderUtil(cur, prev, data) {
    const u = utilOf(cur, data), p = utilOf(prev, data), t = today();
    $('bzHead').innerHTML = u.util === null ? `${esc(cur.r.label)}은 아직 시작하지 않았습니다.` : `${esc(cur.r.label)} 가동률은 <b>${u.util}%</b>입니다. ${u.act.length}대 중 <b>${u.used}대</b>가 운행했습니다.`;
    $('bzRange').textContent = `가동률 = 버스가 나간 날 ÷ 전체 날수 · ${cur.r.from} ~ ${u.end}${cur.r.to > t && u.days ? ' (오늘까지)' : ''} · 비교 ${prev.r.label}`;
    $('bzCards').innerHTML = [
      card('가동률', u.util === null ? '-' : u.util + '%', p.util === null ? '' : `${esc(prev.r.label)} ${p.util}%`, u.util === null || p.util === null ? '' : points(u.util, p.util)),
      card('운행한 버스', `${u.used}대`, `등록 버스 ${u.act.length}대`),
      card('하루 평균 나간 버스', u.days ? `${Math.round(u.out / u.days * 10) / 10}대` : '-', u.days ? `${u.days}일 기준` : ''),
      card('운행 건수', `${u.xs.length}건`, `${esc(prev.r.label)} ${p.xs.length}건`, delta(u.xs.length, p.xs.length)),
    ].join('');
    renderTrend();
    const g = [...u.list].sort((a, b) => b.n - a.n || b.runs - a.runs || a.v.short_no.localeCompare(b.v.short_no));
    $('bzUtilRows').innerHTML = `<div class="bz-r bz-ru th"><span>버스</span><span></span><span>가동률</span><span>운행한 날</span><span>쉰 날</span><span>운행</span></div>` + g.map(b => `<button type="button" class="bz-r bz-ru" data-car="${esc(b.v.short_no)}"><b>${esc(b.v.short_no)} <small>${esc(grpName(b.v))}</small></b><i class="bz-b tr"><i style="width:${b.util}%"></i></i><b class="n">${b.util}%</b><span class="n">${b.n}일</span><span class="n"><em>쉰 날 </em>${u.days - b.n}일</span><span class="n">${b.runs}건</span></button>`).join('');
    // 버스 × 날짜 달력 (한 달까지)
    const n = daysBetween(cur.r.from, cur.r.to); $('bzCalSec').hidden = n < 2 || n > 31;
    if (n > 1 && n <= 31) {
      const ds = Array.from({ length: n }, (_, i) => addD(cur.r.from, i)), all = {}; cur.all.forEach(x => { const k = carKey(x); if (k) (all[k] = all[k] || {})[x.date] = ((all[k] || {})[x.date] || 0) + 1; });
      $('bzCal').innerHTML = `<thead><tr><th>버스</th>${ds.map(d => { const w = D(d).getDay(); return `<th class="${w === 0 ? 'su' : w === 6 ? 'sa' : ''}${d === t ? ' now' : ''}">${+d.slice(8)}<small>${'일월화수목금토'[w]}</small></th>`; }).join('')}</tr></thead><tbody>${g.map(b => `<tr><th>${esc(b.v.short_no)}</th>${ds.map(d => { const c = (all[b.v.short_no] || {})[d]; return `<td>${c ? `<button type="button" class="${d > t ? 'plan' : ''}" data-day="${d}" title="${+d.slice(5, 7)}/${+d.slice(8)} ${esc(b.v.short_no)} 운행 ${c}건${d > t ? ' (예정)' : ''}" aria-label="${+d.slice(5, 7)}월 ${+d.slice(8)}일 ${esc(b.v.short_no)} 운행 ${c}건">${c > 1 ? c : ''}</button>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody>`;
    }
    const dr = {}; u.xs.forEach(x => { const m = (x.driver || '').trim(); if (!m) return; const o = dr[m] = dr[m] || { m, d: new Set(), n: 0 }; o.d.add(x.date); o.n++; });
    const dl = Object.values(dr).sort((a, b) => b.d.size - a.d.size || b.n - a.n);
    $('bzUtilDrv').innerHTML = dl.length ? `<div class="bz-r bz-ru th"><span>기사</span><span></span><span>운행한 날</span><span>운행</span><span></span><span></span></div>` + dl.map(o => `<div class="bz-r bz-ru"><b>${esc(o.m)}</b><i class="bz-b tr"><i style="width:${u.days ? o.d.size / u.days * 100 : 0}%"></i></i><b class="n">${o.d.size}일</b><span class="n">${o.n}건</span></div>`).join('') : '<p class="a-empty">기사가 입력된 배차가 없습니다.</p>';
  }

  // ---------- 비용·이익 탭 ----------
  function renderCost(cur, prev) {
    const has = cur.cost > 0, spare = Object.values(cur.laborOf).filter(o => o.spare).reduce((a, o) => a + o.pay, 0);
    $('bzHead').innerHTML = has ? `${esc(cur.r.label)} 비용은 <b>${big(cur.cost)}</b>, 남은 이익은 <b class="${cur.profit < 0 ? 'bad' : ''}">${big2(cur.profit)}</b>입니다.` : `${esc(cur.r.label)}에 입력한 비용이 아직 없습니다. 비용을 넣으면 이익이 계산됩니다.`;
    $('bzRange').textContent = `${cur.r.from} ~ ${cur.r.to} · 비교 ${prev.r.label} · 이익은 4대보험·퇴직금이 빠진 추정치`;
    $('bzCards').innerHTML = [
      card('매출', won(cur.revenue) + '원', `${esc(prev.r.label)} ${big(prev.revenue)}`, delta(cur.revenue, prev.revenue)),
      card('비용', won(cur.cost) + '원', `${esc(prev.r.label)} ${big(prev.cost)}`, cur.cost || prev.cost ? delta(cur.cost, prev.cost).replace('dl up', 'dl').replace('dl down', 'dl') : ''),
      card('이익 <small>(추정)</small>', has ? `<span class="${cur.profit < 0 ? 'bad' : ''}">${won(cur.profit)}원</span>` : '<span class="muted">계산 전</span>', has && cur.revenue ? `이익률 ${pct(cur.profit, cur.revenue)}%` : ''),
      card('입금 완료', won(cur.paid) + '원', `매출의 ${pct(cur.paid, cur.revenue)}%`),
    ].join('');
    const parts = [['기사 급여', cur.laborTotal, 'garage', cur.laborTotal ? `정규 ${big(cur.laborTotal - spare)} · 예비 ${big(spare)}` : '차량·기사 → 기사 관리표에서 월급·일당을 넣어 주세요'], ['버스 고정비', cur.fixedTotal, 'garage', cur.fixedTotal ? '보험 · 할부 · 기타' : '차량·기사 → 버스 정보에서 보험료·할부금을 넣어 주세요'], ['운행일지 비용', cur.variTotal, 'logs', cur.variTotal ? '주유 · 통행료 · 정비' : '운행일지에 주유·통행료·정비비를 넣어 주세요']], mx = Math.max(1, ...parts.map(x => x[1]));
    $('bzParts').innerHTML = parts.map(([n, v, tab, d]) => `<button type="button" class="bz-r bz-rp" data-tabgo="${tab}"><b>${n}</b><i class="bz-b"><i style="width:${v / mx * 100}%"></i></i><b class="n">${v ? big(v) : '입력 전'}</b><span class="n">${cur.cost ? Math.round(v / cur.cost * 100) : 0}%</span><small>${d}</small></button>`).join('');
    $('bzNoPay').innerHTML = cur.noPay.length ? `급여 정보가 없는 기사 <b>${cur.noPay.length}명</b>: ${cur.noPay.slice(0, 8).map(esc).join(', ')}${cur.noPay.length > 8 ? ' 외' : ''}` : '';
    const buses = [...cur.buses].filter(b => b.runs || b.cost).sort((a, b) => b.rev - a.rev || b.runs - a.runs);
    $('bzBuses').innerHTML = buses.map(b => `
      <tr class="${b.vehicle ? '' : 'unreg'}">
        <td class="no"><b>${b.no === '(미지정)' ? '버스 미지정' : esc(b.no)}</b>${b.vehicle ? `<small>${esc(b.vehicle.vtype)} ${b.vehicle.seats ? b.vehicle.seats + '석' : ''}</small>` : b.no === '(미지정)' ? '' : '<small class="bad">미등록</small>'}</td>
        <td><b>${b.days}일</b>${b.vehicle ? `<small>쉬는 날 ${b.idle}일</small>` : ''}</td>
        <td>${b.util === null ? '-' : `<b>${b.util}%</b>`}</td>
        <td><b>${b.runs}건</b></td>
        <td class="money"><b>${won(b.rev)}원</b></td>
        <td class="money">${won(b.perDay)}원<small>건당 ${won(b.perRun)}원</small></td>
        <td class="money">${b.cost ? won(b.cost) + '원' : '-'}${b.fixed || b.labor ? `<small>${[b.fixed ? `고정비 ${man(b.fixed)}` : '', b.labor ? `급여 ${man(b.labor)}` : ''].filter(Boolean).join(' · ')} 포함</small>` : ''}</td>
        <td class="money">${b.cost ? `<b class="${b.profit < 0 ? 'bad' : ''}">${won(b.profit)}원</b>` : '<span class="muted">계산 전</span>'}</td>
        <td>${b.km !== null && b.km !== undefined ? b.km.toLocaleString('ko-KR') + 'km' : '-'}${b.km && b.liters ? `<small>${(b.km / b.liters).toFixed(1)}km/L</small>` : ''}</td>
        <td>${esc(b.mainKind || '-')}</td>
        <td>${esc(b.mainDriver || '-')}</td>
      </tr>`).join('') || '<tr><td colspan="11" class="a-empty">이 기간에 운행 기록이 없습니다.</td></tr>';
    $('bzDrivers').innerHTML = cur.drivers.map(d => { const p = cur.laborOf[d.name]; return `<tr><td><b>${esc(d.name)}</b>${p ? `<small>${p.spare ? '예비' : '정규'}</small>` : ''}</td><td>${d.days}일</td><td>${d.runs}건</td><td class="money">${won(d.rev)}원</td><td class="money">${p ? won(p.pay) + '원' : '<span class="bad">미입력</span>'}</td></tr>`; }).join('') || '<tr><td colspan="5" class="a-empty">기사가 입력된 배차가 없습니다.</td></tr>';
  }
  const big2 = n => (n < 0 ? '-' + big(-n) : big(n));

  let runTok = 0;
  async function run() {
    const r = range(), c = cmpRange(r), tok = ++runTok, y = +anchor.slice(0, 4);
    $('bzLoading').hidden = false;
    try {
      const from = c.from < r.from ? c.from : r.from, to = r.to > c.to ? r.to : c.to, lo = `${y - 1}-01-01`, hi = `${y}-12-31`;
      const data = await fetchAll(from, to, from < lo ? from : lo, to > hi ? to : hi);
      if (tok !== runTok) return;
      render(compute(data, r), compute(data, c), data);
    } catch (e) { toast('대시보드를 불러오지 못했습니다: ' + (e.message || e)); }
    if (tok === runTok) $('bzLoading').hidden = true;
  }
  const redraw = () => { if (last) render(last.cur, last.prev, last.data); };

  // ---------- 조작 ----------
  function syncControls() {
    document.querySelectorAll('#bzModes .dp-chip').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    $('bzCmpRow').hidden = mode === 'ytd';
    [...$('bzCmp').options].forEach(o => { o.hidden = o.disabled = mode !== 'month' && !['prev', 'y'].includes(o.value); });
    $('bzCmp').options[0].textContent = mode === 'month' ? '전월' : '직전 같은 기간';
    $('bzCmp').value = cmp;
    $('bzCustom').hidden = mode !== 'custom';
    ['bzPrev', 'bzNext'].forEach(id => { $(id).hidden = mode === 'custom'; });
    $('bzPick').hidden = mode === 'custom';
    $('bzPick').type = mode === 'month' ? 'month' : 'date';
    $('bzPick').value = mode === 'month' ? anchor.slice(0, 7) : anchor;
    document.querySelectorAll('#bzTrendMode [data-tm]').forEach(b => b.classList.toggle('on', b.dataset.tm === trendMode));
  }
  $('bzModes').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (!b) return; mode = b.dataset.mode; if (mode !== 'month' && !['prev', 'y'].includes(cmp)) cmp = 'prev';
    if (mode === 'custom') { if (!custom) custom = { from: addD(today(), -29), to: today() }; $('bzFrom').value = custom.from; $('bzTo').value = custom.to; anchor = custom.to; } syncControls(); run(); });
  $('bzCmp').addEventListener('change', e => { cmp = e.target.value; run(); });
  $('bzPick').addEventListener('change', e => { const v = e.target.value; if (!v) return; anchor = v.length === 7 ? v + '-01' : v; run(); });
  $('bzPrev').addEventListener('click', () => { shift(-1); });
  $('bzNext').addEventListener('click', () => { shift(1); });
  function shift(n) { anchor = mode === 'month' ? addM(anchor, n) : mode === 'week' ? addD(anchor, 7 * n) : mode === 'ytd' ? `${+anchor.slice(0, 4) + n}-01-01` : addD(anchor, n); syncControls(); run(); }
  $('bzApply').addEventListener('click', () => { const f = $('bzFrom').value, t = $('bzTo').value; if (!f || !t || f > t) { toast('시작일과 종료일을 확인해 주세요.'); return; } custom = { from: f, to: t }; anchor = t; run(); });
  $('bzTrendMode').addEventListener('click', e => { const b = e.target.closest('[data-tm]'); if (!b) return; trendMode = b.dataset.tm; syncControls(); renderTrend(); });
  $('bzLegend').addEventListener('click', e => { if (e.target.closest('#bzLast')) { showLast = !showLast; renderTrend(); } });
  $('bzBusBy').addEventListener('click', e => { const b = e.target.closest('[data-by]'); if (b) { busBy = b.dataset.by; redraw(); } });
  $('bzViews').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b && b.dataset.view !== view) { view = b.dataset.view; redraw(); } });
  const pick = o => { view = 'sales'; sel = { ...sel, ...o }; moreRuns = false; redraw(); $('bzPath').scrollIntoView({ block: 'center' }); };
  $('bzDash').addEventListener('click', e => {
    const q = s => e.target.closest(s); let b;
    if ((b = q('[data-clear]'))) return pick(b.dataset.clear === 'all' ? { kind: null, car: null, client: null } : { [b.dataset.clear]: null });
    if ((b = q('[data-kind]'))) return pick({ kind: b.dataset.kind });
    if ((b = q('[data-car]'))) return pick({ car: b.dataset.car });
    if ((b = q('[data-client]'))) return pick({ client: b.dataset.client });
    if ((b = q('[data-cell]'))) { const [car, kind] = b.dataset.cell.split('|'); return pick({ car, kind }); }
    if ((b = q('[data-grp]'))) { busGrp = b.dataset.grp; return redraw(); }
    if ((b = q('[data-day]'))) { if (A.dispatchDate) A.dispatchDate(b.dataset.day); return A.openTab('dispatch'); }
    if ((b = q('[data-tabgo]'))) return A.openTab(b.dataset.tabgo);
    if (q('#bzIdle')) { showIdle = !showIdle; return redraw(); }
    if (q('#bzMoreRuns')) { moreRuns = true; return redraw(); }
    if (q('#bzGoVip')) return A.openTab('vip');
  });
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (last && $('bzChart').clientWidth) renderTrend(); }, 150); });

  let started = false;
  document.addEventListener('admin:tab', e => { if (e.detail !== 'biz') return; if (!started) { started = true; syncControls(); } run(); });

  // ---------- 미리보기용 예시 ----------
  function demoData(tFrom, tTo, from, to) {
    const vehicles = [['5010', '우등', '우등', 28], ['1568', '일반', '대형', 43], ['2410', '일반', '대형', 44], ['1569', '일반', '중형', 24], ['3061', '리프트', '리프트', 28], ['2523', '리프트', '리프트', 16], ['3468', '리프트', '리프트', 25]]
      .map(([short_no, vtype, kind_label, seats]) => ({ short_no, vtype, kind_label, seats, active: true, monthly_fixed: short_no === '5010' ? 1200000 : 0 }));
    const sheets = [], hanagae = [], end = addD(today(), 12), noLast = new URLSearchParams(location.search).has('nolast');
    const start = noLast ? `${today().slice(0, 4)}-01-01` : tFrom;
    for (let d = start > tFrom ? start : tFrom; d <= tTo && d <= end; d = addD(d, 1)) {
      const dow = D(d).getDay(), dd = +d.slice(8), m = +d.slice(5, 7), rows = [], up = 1 + (+d.slice(0, 4) - +today().slice(0, 4)) * .12, w = n => String(Math.round(n * up / 10000) * 10000), ok = d < addD(today(), -15);
      if (dow > 0 && dow < 6) rows.push({ kind: '통근', driver: '박재원', car: '2410', commute: '대화역-파주', client: '(예시) 파주정밀', amount: w(200000), paid: ok });
      if (dd % (m === 5 || m === 10 ? 3 : 6) === 0) rows.push({ kind: '전세', driver: '황영환', car: '1568', origin: '서울', dest: '평창', client: '(예시) 한빛테크', amount: w(900000), paid: ok, payday: `${m}/${Math.min(28, dd + 3)}` });
      if (dd === 9 || dd === 21) rows.push({ kind: '의전', driver: '황영환', car: '5010', origin: '인천공항', dest: '서울', client: '(예시) 국제행사위원회', amount: w(800000), paid: ok });
      if (dd % 7 === 0) rows.push({ kind: '복지', driver: '노준호', car: '2523', origin: '마포복지관', dest: '을왕리', vtype: '리프트', client: '(예시) 마포복지관', amount: w(650000), paid: true });
      if (dow === 0 && dd > 14) rows.push({ kind: '여행', driver: '문준기', car: '5010', origin: '고양', dest: '설악산', client: '홍길동', amount: w(700000), paid: ok });
      if (dow === 6) { rows.push({ kind: '하나개', driver: '문준기', car: '3061', client: '하나개 셔틀' }); hanagae.push({ trip_date: d, revenue: 780000, paid: 700000, unpaid: 80000, passengers: 52, bookings: 20 }); }
      if (dd === 24) rows.push({ kind: '전세', client: '(예시) 한빛테크', origin: '서울', dest: '수원' });
      if (rows.length) sheets.push({ sheet_date: d, rows });
    }
    const drivers = [{ name: '박재원', emp_type: '정규', monthly_pay: 3800000, vehicle_short_no: '2410', active: true }, { name: '황영환', emp_type: '정규', monthly_pay: 3600000, vehicle_short_no: '5010', active: true },
      { name: '문준기', emp_type: '예비', daily_pay: 180000, active: true }];
    return { drivers, sheets, hanagae, quotes: [{ created_at: from + 'T10:00:00', status: 'won', service: '기업 전세' }, { created_at: from + 'T11:00:00', status: 'new', service: '휠체어 리프트' }, { created_at: to + 'T09:00:00', status: 'quoted', service: 'VIP 의전·행사' }], vehicles };
  }
  A.demoSheets = (from, to) => demoData(from, to, from, to);
})();
