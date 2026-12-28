// 홍익관광 관리자 — 비즈니스 대시보드 (회사 전체 = 배차표 + 하나개 셔틀, 운행일 기준)
// 화면은 왼쪽 메뉴(회사 전체·장르·세부 장르·버스·고객)를 고를 때만 바뀌고, 오른쪽 줄을 누르면 그 자리에서 펼쳐진다. 세부 장르 규칙은 admin-genre.js, 오늘 할 일은 admin-today.js, 고객 등급은 admin-vip.js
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
    if (DEMO) { const d = demoData(tFrom, tTo, from, to); d.logs = A.loadLogs ? await A.loadLogs(from, to) : []; d.cards = await A.loadCards(from, to); return d; }
    const [s, h, q, v, dr] = await Promise.all([
      sb.from('dispatch_sheets').select('sheet_date,rows').gte('sheet_date', tFrom).lte('sheet_date', tTo),
      sb.rpc('biz_hanagae_origin', { p_from: tFrom, p_to: tTo }),
      sb.from('quote_requests').select('created_at,status,service').gte('created_at', from + 'T00:00:00+09:00').lte('created_at', to + 'T23:59:59+09:00'),
      sb.from('company_vehicles').select('short_no,plate,vtype,kind_label,seats,active,monthly_fixed').order('sort_order').order('short_no'),
      sb.from('company_drivers').select('name,emp_type,monthly_pay,daily_pay,vehicle_short_no,active'),
    ]);
    const [logs, cards] = await Promise.all([A.loadLogs ? A.loadLogs(from, to) : [], A.loadCards(from, to)]);
    const err = s.error || h.error || q.error || v.error || dr.error;
    if (err) throw err;
    return { sheets: s.data || [], hanagae: h.data || [], quotes: q.data || [], vehicles: v.data || [], drivers: dr.data || [], logs, cards };
  }

  // 오늘 기준 KPI용: 최근 120일 ~ 앞으로 30일 배차
  async function fetchNow() {
    const a = addD(today(), -120), b = addD(today(), 30);
    if (DEMO) return demoData(a, b, a, b).sheets;
    const s = await sb.from('dispatch_sheets').select('sheet_date,rows').gte('sheet_date', a).lte('sheet_date', b);
    if (s.error) throw s.error;
    return s.data || [];
  }

  // 배차표 줄 + 하나개 예약 매출 → 운행 목록 (rev=매출, paidAmt=입금)
  // parts = 매출 화면용. 하나개 한 줄을 출발지별로 쪼갠 것이라 건수는 반드시 cnt()로 센다.
  const orgOf = s => (/합정/.test(s) ? '합정' : /고속터미널/.test(s) ? '고속터미널' : s || '출발지 미정');
  let rid = 0;
  function expand(data, inR) {
    const hanDay = {}, hanOrg = {};
    data.hanagae.filter(x => inR(x.trip_date)).forEach(h => {
      const o = hanDay[h.trip_date] = hanDay[h.trip_date] || { trip_date: h.trip_date, revenue: 0, paid: 0, passengers: 0 }, k = orgOf(h.origin), m = hanOrg[h.trip_date] = hanOrg[h.trip_date] || {}, g = m[k] = m[k] || { rev: 0, paid: 0, pax: 0 };
      o.revenue += Number(h.revenue); o.paid += Number(h.paid); o.passengers += Number(h.passengers); g.rev += Number(h.revenue); g.paid += Number(h.paid); g.pax += Number(h.passengers);
    });
    if (!data.multi) { const m = {}; data.sheets.forEach(s => (s.rows || []).forEach(r => { if (r.ref) (m[r.ref] = m[r.ref] || new Set()).add(s.sheet_date); })); data.multi = m; }
    const runs = [], parts = [];
    data.sheets.filter(s => inR(s.sheet_date)).forEach(s => (s.rows || []).forEach(row => { const kind = kindOf(row);
      runs.push({ ...row, id: ++rid, date: s.sheet_date, kind, sub: A.subOf(row, kind, data.find ? data.find(row) : null), stay: kind === '여행' ? A.stayOf(row, !!(row.ref && data.multi[row.ref].size > 1)) : '' }); }));
    // 하나개 매출을 그날 '하나개' 줄(버스)에 배정: 출발지를 고른 줄이 있으면 그 줄에, 없으면 똑같이 나눔
    const hanRuns = {}; runs.filter(x => x.kind === '하나개').forEach(x => (hanRuns[x.date] = hanRuns[x.date] || []).push(x));
    runs.forEach(x => {
      if (x.kind === '하나개' && !amountOf(x)) { x.rev = 0; x.paidAmt = 0; x.han = true; }
      else { x.rev = amountOf(x); x.paidAmt = x.paid ? x.rev : 0; parts.push(x.sub ? x : { ...x, sub: '출발지 미정' }); }
    });
    Object.entries(hanRuns).forEach(([d, list]) => { const hs = list.filter(x => x.han), any = hs.filter(x => !x.sub), got = new Set();
      if (hs.length) Object.entries(hanOrg[d] || {}).forEach(([o, g]) => { const own = hs.filter(x => x.sub === o), to = own.length ? own : any.length ? any : hs;
        to.forEach(x => { const p = { ...x, sub: o, rev: g.rev / to.length, paidAmt: g.paid / to.length, pax: g.pax / to.length }; x.rev += p.rev; x.paidAmt += p.paidAmt; got.add(x.id); parts.push(p); }); });
      hs.filter(x => !got.has(x.id)).forEach(x => parts.push({ ...x, sub: x.sub || '출발지 미정' })); });
    // 배차표에 버스가 안 적힌 하나개 운행일 → '하나개(버스 미지정)'
    const orphan = Object.values(hanDay).filter(h => !hanRuns[h.trip_date]).map(h => ({ id: ++rid, date: h.trip_date, kind: '하나개', sub: '', car: '', driver: '', client: '하나개 셔틀', rev: h.revenue, paidAmt: h.paid, orphan: true }));
    orphan.forEach(x => Object.entries(hanOrg[x.date]).forEach(([o, g]) => parts.push({ ...x, sub: o, rev: g.rev, paidAmt: g.paid, pax: g.pax })));
    return { hanDay, runs, orphan, all: runs.concat(orphan), parts };
  }
  const cnt = xs => new Set(xs.map(x => x.id)).size;
  const zeroParts = o => Object.assign(Object.fromEntries(A.COSTS.map(c => [c.k, 0])), o);
  const partOf = kind => (A.COSTS.some(c => c.k === kind && c.grp === 'run') ? kind : 'etc');   // 운행일지 종류 → 비용 종류
  // 월급·월 고정비를 기간만큼 계산할 때 쓰는 개월 수 (한 달 전체면 정확히 1)
  const monthsIn = r => { let n = 0; for (let f = r.from.slice(0, 8) + '01'; f <= r.to; f = addM(f, 1)) { const e = endOfMonth(f); n += daysBetween(f < r.from ? r.from : f, e > r.to ? r.to : e) / +e.slice(8); } return n; };

  // 한 기간의 모든 숫자 계산
  function coIn(c, r) {   // 회사 공통 비용 한 줄이 이 기간에 들어가는 금액
    if (c.cycle === 'once') return c.start_on >= r.from && c.start_on <= r.to ? Number(c.amount) : 0;
    const f = c.start_on > r.from ? c.start_on : r.from, t = c.end_on && c.end_on < r.to ? c.end_on : r.to;
    return f > t ? 0 : Number(c.amount) * monthsIn({ from: f, to: t }) / (c.cycle === 'yearly' ? 12 : 1);
  }
  function compute(data, r) {
    const inR = d => d >= r.from && d <= r.to;
    const days = daysBetween(r.from, r.to), months = monthsIn(r);
    const { hanDay, runs, all, parts } = expand(data, inR);
    const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
    const revenue = sum(all, x => x.rev), paid = sum(all, x => x.paidAmt);
    const t = today();
    const overdue = runs.filter(x => x.kind !== '하나개' && x.rev && !x.paid && dueDate(x) && dueDate(x) < t);
    const han = { revenue: sum(Object.values(hanDay), h => Number(h.revenue)), pax: sum(Object.values(hanDay), h => Number(h.passengers)), days: Object.keys(hanDay).length };

    // 버스별
    const act = data.vehicles.filter(v => v.active);
    const byCar = {};
    runs.forEach(x => { const k = carKey(x) || '(미지정)'; (byCar[k] = byCar[k] || []).push(x); });
    // 법인카드 엑셀 내역: 운행 비용은 운행일지 기록처럼, 회사 비용은 '한 번 나간 회사 공통 비용'처럼 더한다 (skip = 계산에서 뺌)
    const cards = (data.cards || []).filter(t => t.kind !== 'skip' && inR(t.used_on));
    const logsIn = (data.logs || []).filter(l => inR(l.log_date)).concat(cards.filter(t => !t.kind.startsWith('co_')).map(t => ({ card: t.id, log_date: t.used_on, vehicle_short_no: t.vehicle_short_no, kind: t.kind, amount: Number(t.amount), memo: t.merchant }))), costLogs = logsIn.filter(l => l.kind !== 'odo');

    // 기사 급여 → 버스별로 나눔
    //  정규: 월급 × 개월 수(한 달 전체면 1)를 그 기간 기사가 운전한 버스별 운행일 비율로 (운행 없으면 주 운행 버스, 그것도 없으면 '버스 미지정')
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
        const pay = Number(d.monthly_pay || 0) * months; if (!pay) return;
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
      const fixed = v && v.active ? Number(v.monthly_fixed || 0) * months : 0;
      const odo = logsIn.filter(l => l.vehicle_short_no === no && l.odometer).map(l => Number(l.odometer));
      const fuels = logsIn.filter(l => l.vehicle_short_no === no && l.kind === 'fuel'), liters = fuels.some(l => l.card) ? 0 : fuels.reduce((a, l) => a + Number(l.liters || 0), 0);   // 카드 내역엔 리터가 없어 섞이면 연비를 계산하지 않음
      const lab = labor[no] || 0, pk = zeroParts({ labor: lab, fixed });
      costLogs.filter(l => l.vehicle_short_no === no).forEach(l => { pk[partOf(l.kind)] += Number(l.amount || 0); });
      return { cost: vari + fixed + lab, fixed, labor: lab, vari, pk, km: odo.length > 1 ? Math.max(...odo) - Math.min(...odo) : null, liters }; };
    const withCost = b => { const c = costOf(b.no); return Object.assign(b, c, { profit: b.rev - c.cost }); };
    const buses = data.vehicles.map(v => busStat(v.short_no, v, byCar[v.short_no] || [], days)).filter(b => b.vehicle.active || b.runs || costLogs.some(l => l.vehicle_short_no === b.no)).map(withCost);
    Object.keys(byCar).filter(k => !data.vehicles.some(v => v.short_no === k)).forEach(k => buses.push(withCost(busStat(k, null, byCar[k], days))));
    const unlinkedCost = costLogs.filter(l => !buses.some(b => b.no === l.vehicle_short_no)).reduce((a, l) => a + Number(l.amount || 0), 0);
    // 버스가 없는(미지정) 급여: 배차표 버스칸이 비었거나 주 버스가 없는 정규 기사
    const busNos = new Set(buses.map(b => b.no));
    Object.entries(labor).filter(([no]) => !busNos.has(no)).forEach(([, amt]) => { laborNoBus += amt; });
    const laborTotal = Object.values(laborOf).reduce((a, o) => a + o.pay, 0);
    const fixedTotal = buses.reduce((a, b) => a + (b.fixed || 0), 0), variTotal = buses.reduce((a, b) => a + (b.vari || 0), 0) + unlinkedCost;
    const co = (data.co || []).map(c => ({ ...c, amt: coIn(c, r) })).filter(c => c.amt).concat(cards.filter(t => t.kind.startsWith('co_')).map(t => ({ card: t.id, last4: t.last4, kind: t.kind, amount: Number(t.amount), amt: Number(t.amount), cycle: 'once', start_on: t.used_on, memo: t.merchant })).sort((a, b) => b.start_on.localeCompare(a.start_on))), coTotal = co.reduce((a, c) => a + c.amt, 0);
    const cost = buses.reduce((a, b) => a + b.cost, 0) + unlinkedCost + laborNoBus + coTotal;
    const partSum = zeroParts({ labor: laborTotal, fixed: fixedTotal }); costLogs.forEach(l => { partSum[partOf(l.kind)] += Number(l.amount || 0); }); co.forEach(c => { partSum[c.kind] = (partSum[c.kind] || 0) + c.amt; });
    const opDays = sum(buses.filter(b => b.vehicle && b.vehicle.active), b => b.days);
    const util = act.length ? pct(opDays, act.length * days) : null;

    const clients = {}; runs.filter(x => x.kind !== '하나개').forEach(x => { const c = (x.client || '(업체 미입력)').trim(); const o = clients[c] = clients[c] || { name: c, runs: 0, rev: 0, unpaid: 0 }; o.runs++; o.rev += x.rev; o.unpaid += x.rev - x.paidAmt; });
    const drivers = {}; runs.forEach(x => { const n = (x.driver || '').trim(); if (!n) return; const o = drivers[n] = drivers[n] || { name: n, runs: 0, days: new Set(), rev: 0 }; o.runs++; o.days.add(x.date); o.rev += x.rev; });
    const quotes = data.quotes.filter(q => inR(iso(new Date(q.created_at))));
    return { r, days, revenue, cost, laborTotal, laborNoBus, fixedTotal, variTotal, partSum, co, logs: costLogs, noPay, laborOf, profit: revenue - cost, paid, unpaid: revenue - paid, overdue, runs: all.length, util, quotes: quotes.length, won: quotes.filter(q => q.status === 'won').length,
      han, buses, clients: Object.values(clients).sort((a, b) => b.rev - a.rev), drivers: Object.values(drivers).map(o => ({ ...o, days: o.days.size })).sort((a, b) => b.runs - a.runs), all, parts, act };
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
  let uSel = {}, uSide = 'car';
  const NONE = { kind: null, sub: null, car: null, client: null };
  let sel = { ...NONE }, side = 'kind', opened = new Set(), folded = new Set(), trendMode = 'month', showLast = true, busBy = 'rev', busGrp = '', showIdle = false, last = null;
  const NOBUS = '미지정';
  const carOf = x => carKey(x) || NOBUS;
  const clientOf = x => (x.kind === '하나개' ? '하나개 셔틀 손님' : (x.client || '(업체 미입력)').trim());
  const isSel = () => !!(sel.kind || sel.car || sel.client);
  const hit = x => (!sel.kind || x.kind === sel.kind) && (!sel.sub || x.sub === sel.sub) && (!sel.car || carOf(x) === sel.car) && (!sel.client || clientOf(x) === sel.client);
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

  // 줄을 누르면 그 아래에 펼쳐지는 내용
  const sumBy = (xs, key) => { const m = {}; xs.forEach(x => { const k = key(x), o = m[k] = m[k] || { k, xs: [], rev: 0, un: 0, pax: 0 }; o.xs.push(x); o.rev += x.rev; o.un += x.rev - x.paidAmt; o.pax += x.pax || 0; }); return Object.values(m).sort((a, b) => b.rev - a.rev || b.xs.length - a.xs.length); };
  const chev = on => `<i class="cv${on ? ' on' : ''}" aria-hidden="true"></i>`, cv = key => chev(opened.has(key));
  const day1 = d => `${+d.slice(5, 7)}/${+d.slice(8)} (${'일월화수목금토'[D(d).getDay()]})`;
  function runsBox(xs, note = '') {
    const m = {}; xs.forEach(x => { const o = m[x.id] = m[x.id] || { ...x, rev: 0, paidAmt: 0, pax: 0 }; o.rev += x.rev; o.paidAmt += x.paidAmt; o.pax += x.pax || 0; });
    const a = Object.values(m).sort((x, y) => y.date.localeCompare(x.date)), show = a.slice(0, 31);
    return `<div class="bz-open">${note}${show.map(x => `<div class="bz-ln"><b>${day1(x.date)}</b><span>${esc(busLabel(carOf(x)))}</span><span class="l">${esc(clientOf(x))}${x.stay ? ` <i class="st${x.stay === '숙박' ? ' on' : ''}">${x.stay}</i>` : ''}<small>${esc(x.commute || [x.origin, x.dest].filter(Boolean).join(' → ') || (x.pax ? `승객 ${Math.round(x.pax)}명` : ''))}</small></span><b class="n">${x.rev ? big(x.rev) : '-'}</b><span class="n">${!x.rev ? '' : x.rev - x.paidAmt > 0 ? `<span class="bad">받을 돈 ${big(x.rev - x.paidAmt)}</span>` : '<span class="paid-ok">입금 완료</span>'}</span><button type="button" class="a-btn" data-day="${x.date}">배차표 ›</button></div>`).join('') || '<p class="a-empty">운행 기록이 없습니다.</p>'}${a.length > show.length ? `<p class="bz-note">최근 ${show.length}건입니다. 나머지 ${a.length - show.length}건은 배차표에서 볼 수 있습니다.</p>` : ''}</div>`;
  }
  function subBox(xs, kind) {   // 세부 장르 → 업체·학교별 (하나개는 날짜별)
    if (kind === '하나개') return runsBox(xs);
    if (kind === '여행') return ['당일', '숙박'].map(s => [s, xs.filter(x => x.stay === s)]).filter(o => o[1].length).map(([s, a]) => runsBox(a, `<div class="bz-oh"><b>${s} 여행</b><span>운행 ${cnt(a)}건</span><b>${big(sumOf(a, x => x.rev))}</b></div>`)).join('');
    return `<div class="bz-open">${sumBy(xs, clientOf).map(o => `<div class="bz-ln c"><b>${esc(o.k)}</b><b class="n">${big(o.rev)}</b><span class="n">${cnt(o.xs)}건</span><span class="n">${o.un > 0 ? `<span class="bad">받을 돈 ${big(o.un)}</span>` : '<span class="paid-ok">입금 완료</span>'}</span></div>`).join('')}</div>`;
  }

  // 고객은 계속 늘어나므로 매출이 큰 10곳만 먼저 보여 주고, 나머지는 검색(초성 가능)이나 더 보기로 찾는다
  let cliQ = '', cliN = 10, cliM = 10;
  const more = (k, left) => (left > 0 ? `<button type="button" class="bz-more" data-more="${k}">더 보기 <small>나머지 ${left}곳</small></button>` : '');
  function cliList(cur) {
    const g = sumBy(cur.parts, clientOf); if (sel.client && !g.some(o => o.k === sel.client)) g.push({ k: sel.client, rev: 0 });
    const f = cliQ.trim() ? g.filter(o => A.nameHit(o.k, cliQ)) : g, show = f.slice(0, cliN), me = sel.client && !cliQ.trim() && !show.some(o => o.k === sel.client) ? f.filter(o => o.k === sel.client) : [];
    return me.concat(show).map(o => `<button type="button" class="${sel.client === o.k ? 'on' : ''}" ${sel.client === o.k ? 'aria-current="true"' : ''} data-pick="client" data-a="${esc(o.k)}"><span>${esc(o.k)}</span><b>${o.rev ? big(o.rev) : '-'}</b></button>`).join('') + more('side', f.length - show.length - me.length) || `<p class="bz-note">${cliQ.trim() ? '이 기간에 거래한 고객 중에 없습니다.' : '이 기간에 거래가 없습니다.'}</p>`;
  }

  // 왼쪽 메뉴: 여기서 고른 것만 화면 전체를 바꾼다
  function renderSide(cur) {
    const xs = cur.parts, it = (on, t, attr, name, amt, cls = '') => `<button type="button" class="${on ? 'on ' : ''}${cls}" ${on ? 'aria-current="true"' : ''} data-pick="${t}" ${attr}><span>${name}</span><b>${amt ? big(amt) : '-'}</b></button>`;
    let list = '';
    if (side === 'kind') list = KINDS.map(k => ({ k, a: xs.filter(x => x.kind === k) })).map(o => ({ ...o, r: sumOf(o.a, x => x.rev) })).sort((a, b) => b.r - a.r).map(o => it(sel.kind === o.k && !sel.sub, 'kind', `data-a="${o.k}"`, A.kindName(o.k), o.r, sel.kind === o.k ? 'open' : '') + (sel.kind === o.k ? '<div class="bs-sub">' + sumBy(o.a, x => x.sub).map(s => it(sel.sub === s.k, 'sub', `data-a="${o.k}" data-b="${esc(s.k)}"`, esc(s.k), s.rev, 'sb')).join('') + '</div>' : '')).join('');
    if (side === 'car') { const m = Object.fromEntries(sumBy(xs, carOf).map(o => [o.k, o.rev])); list = [...new Set([...last.data.vehicles.filter(v => v.active).map(v => v.short_no), ...Object.keys(m)])].sort((a, b) => (a === NOBUS) - (b === NOBUS) || (m[b] || 0) - (m[a] || 0) || a.localeCompare(b)).map(no => { const v = last.data.vehicles.find(z => z.short_no === no); return it(sel.car === no, 'car', `data-a="${esc(no)}"`, `${esc(busLabel(no))}${v ? ` <small>${esc(grpName(v))}</small>` : ''}`, m[no]); }).join(''); }
    if (side === 'client') list = cliList(cur);
    $('bzSide').innerHTML = `${it(!isSel(), 'all', '', '🏢 회사 전체', cur.revenue, 'all')}<div class="bs-seg" role="tablist" aria-label="나눠 보기">${[['kind', '장르별'], ['car', '버스별'], ['client', '고객별']].map(([k, n]) => `<button type="button" role="tab" data-side="${k}" aria-selected="${side === k}" class="${side === k ? 'on' : ''}">${n}</button>`).join('')}</div>${side === 'client' ? `<input type="search" class="bs-q" id="bzCliQ" value="${esc(cliQ)}" placeholder="고객 이름 찾기 (초성 가능)" aria-label="고객 이름 찾기" autocomplete="off">` : ''}<div class="bs-list">${list}</div>`;
  }

  function render(cur, prev, data) {
    last = { cur, prev, data };
    document.querySelectorAll('#bzViews [data-view]').forEach(b => { const on = b.dataset.view === view; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    document.querySelectorAll('#bzDash [data-v]').forEach(el => { el.hidden = el.dataset.v !== view; });
    $('bzTrendSec').hidden = view === 'cost'; $('bzKpis').hidden = view !== 'util'; $('bzAdds').hidden = view !== 'cost'; $('bzPath').hidden = view === 'sales' ? !isSel() : view === 'util' ? !uSel.t : !cSel.t;
    $('bzTrendT').textContent = view === 'util' ? (uSel.t === 'drv' ? '운행한 날 비율 추이' : '가동률 추이') : '매출 추이';
    if (view === 'util') return renderUtil(cur, prev, data);
    if (view === 'cost') return renderCost(cur, prev);
    renderSide(cur);
    const t = today(), xs = cur.parts.filter(hit), ps = prev.parts.filter(hit), on = isSel();
    const rev = sumOf(xs, x => x.rev), prv = sumOf(ps, x => x.rev), paid = sumOf(xs, x => x.paidAmt), unpaid = rev - paid;
    const inNow = t >= cur.r.from && t <= cur.r.to, leftDays = inNow ? daysBetween(t, cur.r.to) - 1 : 0;
    const planned = sumOf(xs.filter(x => x.date > t), x => x.rev);
    const y = +anchor.slice(0, 4);

    // 지금 보고 있는 위치
    const who = esc([sel.kind && A.kindName(sel.kind), sel.sub, sel.car && busLabel(sel.car) + (sel.car === NOBUS ? '' : ' 버스'), sel.client].filter(Boolean).join(' · '));
    $('bzPath').innerHTML = `<button type="button" class="bz-back" data-pick="all">← 회사 전체로 돌아가기</button>`;

    // 결론 한 줄
    const p = prv ? Math.round(((rev - prv) / prv) * 100) : null;
    const cmpTxt = !rev && !prv ? '' : p === null ? '' : p === 0 ? `${prev.r.label}과 같습니다. ` : `${prev.r.label}보다 ${Math.abs(p)}% ${p > 0 ? '늘었습니다' : '줄었습니다'}. `;
    $('bzHead').innerHTML = `${esc(cur.r.label)} ${who ? `<em>${who}</em> ` : ''}매출은 <b>${big(rev)}</b>입니다. ${esc(cmpTxt)}${unpaid > 0 ? `받을 돈은 <b>${big(unpaid)}</b>입니다.` : ''}`;
    $('bzRange').textContent = `${cur.r.from} ~ ${cur.r.to} · 비교 ${prev.r.label}${leftDays > 0 ? ` · 아직 ${leftDays}일 남음` : ''}${planned ? ` · 앞으로 예정된 운행 ${big(planned)} 포함` : ''}`;

    // 큰 숫자 4개
    const yTo = y === +t.slice(0, 4) ? t : `${y}-12-31`;
    const yAll = expand(data, d => d >= `${y}-01-01` && d <= yTo).parts.filter(hit), lAll = expand(data, d => d >= `${y - 1}-01-01` && d <= `${y - 1}${yTo.slice(4)}`).parts.filter(hit);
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

    // 장르별 + 세부 장르
    $('bzKindSec').hidden = !!sel.sub;
    $('bzKindT').textContent = sel.kind ? `${A.kindName(sel.kind)} 세부 매출` : '장르별 매출';
    if (!sel.sub) {
      const qk = {}; (data.quotes || []).forEach(q => { const d = iso(new Date(q.created_at)); if (d < cur.r.from || d > cur.r.to) return; const k = A.kindOfService(q.service), o = qk[k] = qk[k] || { n: 0, w: 0 }; o.n++; if (q.status === 'won') o.w++; });
      const g = KINDS.filter(k => !sel.kind || k === sel.kind).map(k => { const a = xs.filter(x => x.kind === k); return { k, a, rev: sumOf(a, x => x.rev), n: cnt(a), prv: sumOf(ps.filter(x => x.kind === k), x => x.rev), q: qk[k] || { n: 0, w: 0 } }; }).filter(x => !on || x.n).sort((a, b) => b.rev - a.rev || b.n - a.n);
      const mx = Math.max(1, ...(sel.kind ? sumBy(xs, x => x.sub).map(o => o.rev) : g.map(x => x.rev))), share = r => (rev ? Math.round(r / rev * 100) : 0) + '%';
      const subs = x => sumBy(x.a, z => z.sub).map(o => { const key = `sub|${x.k}|${o.k}`, pv = sumOf(ps.filter(z => z.kind === x.k && z.sub === o.k), z => z.rev);
        return `<button type="button" class="bz-r bz-rk sb" data-open="${esc(key)}" aria-expanded="${opened.has(key)}"><span>${cv(key)}${esc(o.k)}</span><i class="bz-b"><i style="width:${o.rev / mx * 100}%"></i></i><b class="n">${big(o.rev)}</b><span class="n">${share(o.rev)}</span><span class="n">${delta(o.rev, pv)}</span><span class="n">${cnt(o.xs)}건</span><span class="n">${x.k === '하나개' ? `승객 ${Math.round(o.pax)}명` : ''}</span></button>${opened.has(key) ? subBox(o.xs, x.k) : ''}`; }).join('');
      $('bzKinds').innerHTML = !g.length ? '<p class="a-empty">이 기간에 운행 기록이 없습니다.</p>' : `<div class="bz-r bz-rk th"><span>장르</span><span></span><span>매출</span><span>비중</span><span>${esc(cmpShort())} 대비</span><span>운행</span><span>${on ? '' : '문의 → 계약'}</span></div>` + g.map(x => (sel.kind ? subs(x) : `<button type="button" class="bz-r bz-rk${x.n ? '' : ' zero'}" data-foldk="${x.k}" aria-expanded="${!folded.has(x.k)}" ${x.n ? '' : 'disabled'}><b>${x.n ? chev(!folded.has(x.k)) : ''}${A.kindName(x.k)}</b><i class="bz-b"><i style="width:${x.rev / mx * 100}%"></i></i><b class="n">${big(x.rev)}</b><span class="n">${share(x.rev)}</span><span class="n">${delta(x.rev, x.prv)}</span><span class="n">${x.n}건</span><span class="n">${on ? '' : x.q.n ? `${x.q.n} → ${x.q.w}건` : '-'}</span></button>${x.n && !folded.has(x.k) ? subs(x) : ''}`)).join('');
    }

    // 버스별
    $('bzBusSec').hidden = !!sel.car;
    if (!sel.car) {
      const m = {}; xs.forEach(x => { const k = carOf(x); (m[k] = m[k] || []).push(x); });
      const pm = {}; ps.forEach(x => { pm[carOf(x)] = (pm[carOf(x)] || 0) + x.rev; });
      const past = cur.r.from > t ? 0 : daysBetween(cur.r.from, cur.r.to > t ? t : cur.r.to);   // 쉰 날은 오늘까지만
      const veh = no => data.vehicles.find(v => v.short_no === no);
      const nos = [...new Set([...data.vehicles.filter(v => v.active).map(v => v.short_no), ...Object.keys(m)])];
      let g = nos.map(no => { const a = m[no] || [], dd = new Set(a.map(x => x.date)), ds = dd.size, r = sumOf(a, x => x.rev), v = veh(no); return { rest: Math.max(0, past - [...dd].filter(d => d <= t).length), no, v, xs: a, grp: no === NOBUS ? NOBUS : v ? grpName(v) : '미등록', n: cnt(a), ds, rev: r, per: ds && no !== NOBUS ? r / ds : 0, prv: pm[no] || 0 }; });
      $('bzGrps').innerHTML = [['', '전체', g], ...GRPS.map(k => [k, k, g.filter(x => x.grp === k)])].filter(x => x[2].length).map(([k, n, a]) => `<button type="button" class="bz-grp${busGrp === k ? ' on' : ''}" data-grp="${k}"><b>${n} <small>${a.filter(x => x.no !== NOBUS).length}대</small></b><span>${big(sumOf(a, x => x.rev))}</span></button>`).join('');
      if (busGrp) g = g.filter(x => x.grp === busGrp);
      const act = g.filter(x => x.n).sort((a, b) => (a.no === NOBUS) - (b.no === NOBUS) || b[busBy] - a[busBy] || b.n - a.n), idle = g.filter(x => !x.n);
      const mx = Math.max(1, ...act.map(x => x[busBy]));
      document.querySelectorAll('#bzBusBy [data-by]').forEach(b => b.classList.toggle('on', b.dataset.by === busBy));
      $('bzBusRows').innerHTML = (act.length ? `<div class="bz-r bz-rb th"><span>버스</span><span></span><span>매출</span><span>하루 매출</span><span>운행한 날</span><span>${esc(cmpShort())} 대비</span></div>` : '') + act.map(x => `<button type="button" class="bz-r bz-rb" data-open="car|${esc(x.no)}" aria-expanded="${opened.has('car|' + x.no)}"><b class="${x.no === NOBUS ? 'warn' : ''}">${cv('car|' + x.no)}${esc(busLabel(x.no))} <small>${x.no === NOBUS ? `배차 ${x.n}건` : esc(x.grp)}</small></b><i class="bz-b"><i style="width:${x[busBy] / mx * 100}%"></i></i><b class="n">${big(x.rev)}</b><span class="n">${x.no === NOBUS ? '-' : `<em>하루 </em>${big(x.per)}`}</span><span class="n">${x.ds}일${on || x.no === NOBUS ? '' : ` <small>쉰 날 ${x.rest}일</small>`}</span><span class="n">${delta(x.rev, x.prv)}</span></button>${opened.has('car|' + x.no) ? runsBox(x.xs) : ''}`).join('')
        + (!act.length ? '<p class="a-empty">이 기간에 운행 기록이 없습니다.</p>' : '')
        + (idle.length && !on ? `<button type="button" class="bz-fold" id="bzIdle" aria-expanded="${showIdle}">운행 없는 버스 ${idle.length}대 ${showIdle ? '접기 ▴' : '보기 ▾'}</button>${showIdle ? `<div class="bz-idle">${idle.map(x => `<span><b>${esc(x.no)}</b> ${esc(x.grp)}</span>`).join('')}</div>` : ''}` : '');
    }

    // 고객별 (VIP 등급 함께)
    $('bzClientSec').hidden = !!sel.client;
    if (!sel.client) {
      const m = {}; xs.forEach(x => { const c = clientOf(x), o = m[c] = m[c] || { c, xs: [], rev: 0, un: 0 }; o.xs.push(x); o.rev += x.rev; o.un += x.rev - x.paidAmt; });
      const g = Object.values(m).map(o => ({ ...o, n: cnt(o.xs) })).sort((a, b) => b.rev - a.rev || b.n - a.n), top = g.slice(0, cliM), mx = Math.max(1, ...g.map(x => x.rev));
      const draw = badge => { $('bzClients').innerHTML = g.length ? `<div class="bz-r bz-rc th"><span>고객</span><span></span><span>매출</span><span>비중</span><span>운행</span><span>받을 돈</span></div>` + top.map(x => `<button type="button" class="bz-r bz-rc" data-open="client|${esc(x.c)}" aria-expanded="${opened.has('client|' + x.c)}"><b>${cv('client|' + x.c)}${esc(x.c)} ${badge(x.c)}</b><i class="bz-b"><i style="width:${x.rev / mx * 100}%"></i></i><b class="n">${big(x.rev)}</b><span class="n">${rev ? Math.round(x.rev / rev * 100) : 0}%</span><span class="n">${x.n}건</span><span class="n">${x.un > 0 ? `<b class="bad">${big(x.un)}</b>` : '<span class="muted">없음</span>'}</span></button>${opened.has('client|' + x.c) ? runsBox(x.xs) : ''}`).join('') + more('main', g.length - top.length) : '<p class="a-empty">이 기간에 거래 기록이 없습니다.</p>'; };
      draw(() => '');
      const tok = ++vipTok;
      if (A.vipData) A.vipData().then(v => { if (tok !== vipTok) return; const by = {}; v.list.forEach(x => { by[A.clientKey(x.c.name)] = x.s.grade; }); draw(n => { const gr = by[A.clientKey(n)]; return ['VVIP', 'VIP', '골드'].includes(gr) ? A.vipBadge(gr) : ''; }); }).catch(() => {});
    }

    // 운행 목록 (버스나 고객을 골랐을 때)
    $('bzRunSec').hidden = !on;
    if (on) { $('bzRunN').textContent = `${cnt(xs)}건`; $('bzRuns').innerHTML = runsBox(xs); }
    renderDetail(xs, on);
  }
  let vipTok = 0;
  const cmpShort = () => (mode === 'ytd' || cmp === 'y' ? '작년' : mode !== 'month' ? '직전' : { prev: '전월', m2: '2개월 전', q: '3개월 전', h: '6개월 전' }[cmp] || '전월');

  // ---------- 추이 차트 (올해 · 작년 두 선) ----------
  function trendData() {
    const { data } = last, y = +anchor.slice(0, 4), t = today(), mo = anchor.slice(5, 7);
    const all = expand(data, d => d >= `${y - 1}-01-01` && d <= `${y}-12-31`)[view === 'util' ? 'all' : 'parts'], first = all.map(x => x.date).sort()[0] || null;
    const util = view === 'util', act = new Set(data.vehicles.filter(v => v.active && uBus(v)).map(v => v.short_no)), drv = uSel.t === 'drv', per = drv ? 1 : act.size;
    const mine = util ? [] : all.filter(hit), mk = (yy, n, key, sum) => Array.from({ length: n }, (_, i) => { const k = key(yy, i); return !first || k < first.slice(0, k.length) || k > t.slice(0, k.length) ? null : sum(k); });
    if (util) {   // 가동률 = 나간 버스 수(날마다) ÷ (버스 대수 × 날수), 오늘까지만
      const out = {}, seen = new Set(); all.forEach(x => { const k = drv ? drvOf(x) : carKey(x); if ((drv ? k !== uSel.k : !act.has(k)) || x.date > t || seen.has(k + x.date)) return; seen.add(k + x.date); [x.date, x.date.slice(0, 7)].forEach(d => { out[d] = (out[d] || 0) + 1; }); });
      const share = (k, n) => (per && n ? Math.round((out[k] || 0) / (per * n) * 1000) / 10 : 0);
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
    // 표: 월별은 가로로 한눈에, 날짜별·휴대폰은 세로로 (날짜별은 기록이 있는 날만)
    const diff = i => (T.a[i] !== null && T.b[i] ? (util ? points(T.a[i], T.b[i]) : delta(T.a[i], T.b[i])) : '-'), tv = v => (v === null ? '-' : V(v)), add = a => a.reduce((x, v) => x + (v || 0), 0), wide = trendMode === 'month' && $('bzChart').clientWidth >= 860;
    $('bzTrendTbl').className = `a-table${wide ? ' w' : ''}`;
    if (wide) { const r1 = (n, a) => `<tr><th>${n}</th>${a.map((v, i) => `<td class="${i === sel0 ? 'on' : ''}">${v === null ? '-' : S(v)}</td>`).join('')}${util ? '' : `<td><b>${a.some(v => v !== null) ? man(add(a)) : '-'}</b></td>`}</tr>`;
      $('bzTrendTbl').innerHTML = `<thead><tr><th></th>${T.labels.map((l, i) => `<th class="${i === sel0 ? 'on' : ''}">${l}</th>`).join('')}${util ? '' : '<th>합계</th>'}</tr></thead><tbody>${r1(T.an, T.a)}${r1(T.bn, T.b)}<tr><th>증감</th>${T.labels.map((_, i) => `<td>${diff(i)}</td>`).join('')}${util ? '' : '<td></td>'}</tr></tbody>`;
    } else { const ls = T.labels.map((l, i) => i).filter(i => (trendMode === 'month' ? T.a[i] !== null || T.b[i] !== null : T.a[i] || T.b[i]));
      $('bzTrendTbl').innerHTML = `<thead><tr><th>${trendMode === 'month' ? '월' : '날짜'}</th><th>${T.an}</th><th>${T.bn}</th><th>증감</th></tr></thead><tbody>${ls.map(i => `<tr><td>${T.labels[i]}</td><td class="money">${tv(T.a[i])}</td><td class="money">${tv(T.b[i])}</td><td>${diff(i)}</td></tr>`).join('') || '<tr><td colspan="4">이 달의 기록이 없습니다.</td></tr>'}</tbody>`; }
    // 가까운 점의 값 보여 주기 (휴대폰은 손가락으로 누르면 나옴)
    const svg = box.querySelector('svg'), near = e => { const x = e.clientX - svg.getBoundingClientRect().left; let b = 0; T.labels.forEach((_, i) => { if (Math.abs(X(i) - x) < Math.abs(X(b) - x)) b = i; }); return b; };
    const hide = () => { $('bzTip').hidden = true; $('bzCross').setAttribute('visibility', 'hidden'); };
    ['pointermove', 'pointerdown'].forEach(ev => svg.addEventListener(ev, e => { const i = near(e); if (T.a[i] === null && (!useB || T.b[i] === null)) return hide();
      const c = $('bzCross'); c.setAttribute('x1', X(i)); c.setAttribute('x2', X(i)); c.setAttribute('visibility', 'visible');
      const tip = $('bzTip'); tip.hidden = false; tip.innerHTML = `<b>${T.labels[i]}</b><span><i class="a"></i>${T.an}<b>${T.a[i] === null ? '-' : V(T.a[i])}</b></span>${useB ? `<span><i class="b"></i>${T.bn}<b>${T.b[i] === null ? '-' : V(T.b[i])}</b></span>` : ''}`;
      const w = tip.offsetWidth; tip.style.left = `${Math.min(W - w - 4, Math.max(4, X(i) + (X(i) > W / 2 ? -w - 14 : 14)))}px`; }));
    svg.addEventListener('pointerleave', hide);
  }

  // ---------- 매출 탭: 빠진 입력 · 버스 × 장르 · 날짜별 표 ----------
  function renderDetail(xs, on) {
    const notes = [], orphanDays = cnt(xs.filter(x => x.orphan)), noBus = cnt(xs.filter(x => !x.orphan && !carKey(x))), noSub = cnt(xs.filter(x => x.sub === '미분류'));
    if (orphanDays) notes.push(`하나개 운행 <b>${orphanDays}일</b>이 배차표에 없어 버스별 실적에 빠져 있습니다. 배차표에 "하나개 셔틀" 줄을 넣어 주세요.`);
    if (noBus) notes.push(`버스 번호가 없는 배차가 <b>${noBus}건</b> 있습니다. 배차표에서 버스를 넣으면 버스별 매출에 들어갑니다.`);
    if (noSub) notes.push(`세부 종류를 알 수 없는 배차가 <b>${noSub}건</b> 있습니다. 거래처의 업체 종류를 고르거나, 배차를 눌러 <b>세부 종류</b>를 골라 주세요.`);
    $('bzMiss').hidden = !notes.length || on;
    $('bzMissN').textContent = `입력이 빠진 곳이 ${notes.length}가지 있습니다`;
    $('bzAlerts').innerHTML = notes.map(a => `<li>${a}</li>`).join('');

    // 버스 × 장르 표
    $('bzCrossBox').hidden = on;
    const ks = KINDS.filter(k => xs.some(x => x.kind === k)), rows = {};
    xs.forEach(x => { const c = carOf(x), o = rows[c] = rows[c] || {}; o[x.kind] = (o[x.kind] || 0) + x.rev; });
    const tot = o => Object.values(o).reduce((a, b) => a + b, 0), list = Object.entries(rows).sort((a, b) => (a[0] === NOBUS) - (b[0] === NOBUS) || tot(b[1]) - tot(a[1])), mxc = Math.max(1, ...list.flatMap(([, o]) => Object.values(o)));
    $('bzCross2').innerHTML = `<thead><tr><th>버스</th>${ks.map(k => `<th>${A.kindName(k)}</th>`).join('')}<th>합계</th></tr></thead><tbody>${list.map(([c, o]) => `<tr><td><b>${esc(busLabel(c))}</b></td>${ks.map(k => (o[k] === undefined ? '<td class="money muted">-</td>' : `<td class="money"><span class="bz-cell" style="background:rgba(31,71,200,${(.05 + o[k] / mxc * .22).toFixed(2)})">${big(o[k])}</span></td>`)).join('')}<td class="money"><b>${big(tot(o))}</b></td></tr>`).join('') || `<tr><td class="a-empty">기록이 없습니다.</td></tr>`}</tbody>`;

    const groups = {}, keyOf = d => (mode === 'ytd' ? d.slice(0, 7) : d);
    xs.forEach(x => { const k = keyOf(x.date); const g = groups[k] = groups[k] || { k, ids: new Set(), rev: 0, paid: 0, cars: new Set(), han: 0 }; g.ids.add(x.id); g.rev += x.rev; g.paid += x.paidAmt; if (carKey(x)) g.cars.add(carKey(x)); if (x.kind === '하나개') g.han += x.rev; });
    $('bzPeriodHead').textContent = mode === 'ytd' ? '월' : '날짜';
    $('bzPeriods').innerHTML = Object.values(groups).sort((a, b) => a.k.localeCompare(b.k)).map(g => `<tr><td><b>${esc(mode === 'ytd' ? `${+g.k.slice(5)}월` : `${+g.k.slice(5, 7)}/${+g.k.slice(8)} (${'일월화수목금토'[D(g.k).getDay()]})`)}</b></td><td>${g.ids.size}건</td><td>${g.cars.size}대</td><td class="money"><b>${won(g.rev)}원</b></td><td class="money">${won(g.han)}원</td><td class="money">${g.rev - g.paid > 0 ? `<span class="bad">${won(g.rev - g.paid)}원</span>` : '-'}</td></tr>`).join('') || '<tr><td colspan="6" class="a-empty">기록이 없습니다.</td></tr>';
  }

  // ---------- 가동률 탭 ----------
  // 가동률 화면에서 고른 것: car 버스 · grp 차급 · drv 기사
  const drvOf = x => (x.driver || '').trim();
  const uBus = (v, s = uSel) => s.t === 'car' ? v.short_no === s.k : s.t === 'grp' ? grpName(v) === s.k : true;
  function utilOf(cur, data, s = uSel) {   // 오늘까지 지난 날만 센다
    const t = today(), end = cur.r.to > t ? t : cur.r.to, days = cur.r.from > t ? 0 : daysBetween(cur.r.from, end), act = data.vehicles.filter(v => v.active && uBus(v, s)), mine = new Set(act.map(v => v.short_no));
    const xs = cur.all.filter(x => !x.orphan && x.date <= end && (!s.t || (s.t === 'drv' ? drvOf(x) === s.k : mine.has(carKey(x))))), on = {}; xs.forEach(x => { const k = carKey(x); if (k) (on[k] = on[k] || {})[x.date] = (((on[k] || {})[x.date]) || 0) + 1; });
    const list = act.map(v => { const d = on[v.short_no] || {}, n = Object.keys(d).length; return { v, d, n, runs: Object.values(d).reduce((a, b) => a + b, 0), util: days ? Math.round(n / days * 1000) / 10 : 0 }; });
    const drv = s.t === 'drv', out = drv ? new Set(xs.map(x => x.date)).size : list.reduce((a, b) => a + b.n, 0), base = drv ? days : act.length * days;
    return { days, end, act, xs, list, out, util: base ? Math.round(out / base * 1000) / 10 : null, used: list.filter(b => b.n).length };
  }
  const drivers = xs => { const m = {}; xs.forEach(x => { const k = drvOf(x); if (!k) return; const o = m[k] = m[k] || { k, d: new Set(), n: 0 }; o.d.add(x.date); o.n++; }); return Object.values(m).sort((a, b) => b.d.size - a.d.size || b.n - a.n); };
  function renderUtilSide(cur) {
    const u = utilOf(cur, last.data, {}), it = (t, k, name, val, cls = '') => { const on = uSel.t === t && uSel.k === k; return `<button type="button" class="${on ? 'on ' : ''}${cls}" ${on ? 'aria-current="true"' : ''} data-pick="${t || 'all'}" data-a="${esc(k || '')}"><span>${name}</span><b>${val}</b></button>`; }, pc = v => (v === null ? '-' : v + '%');
    let list = '';
    if (uSide === 'car') list = [...u.list].sort((a, b) => b.n - a.n || b.runs - a.runs || a.v.short_no.localeCompare(b.v.short_no)).map(b => it('car', b.v.short_no, `${esc(b.v.short_no)} <small>${esc(grpName(b.v))}</small>`, pc(b.util))).join('');
    if (uSide === 'grp') list = [...new Set(u.act.map(grpName))].map(k => ({ k, o: utilOf(cur, last.data, { t: 'grp', k }) })).sort((a, b) => b.o.util - a.o.util).map(({ k, o }) => it('grp', k, `${esc(k)} <small>${o.act.length}대</small>`, pc(o.util))).join('');
    if (uSide === 'drv') { const g = drivers(u.xs).map(o => [o.k, o.d.size]); if (uSel.t === 'drv' && !g.some(o => o[0] === uSel.k)) g.push([uSel.k, 0]); list = g.map(([k, n]) => it('drv', k, esc(k), `${n}일`)).join('') || '<p class="bz-note">기사가 입력된 배차가 없습니다.</p>'; }
    $('bzSide').innerHTML = `${it(undefined, undefined, '🚌 전체 버스', pc(u.util), 'all')}<div class="bs-seg" role="tablist" aria-label="나눠 보기">${[['car', '버스별'], ['grp', '차급별'], ['drv', '기사별']].map(([k, n]) => `<button type="button" role="tab" data-side="${k}" aria-selected="${uSide === k}" class="${uSide === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="bs-list">${list}</div>`;
  }
  // ---------- 가동률 KPI: 앞으로 30일 예약 · 평일/주말 · 1대당 하루 매출 · 오래 쉬는 버스 · 기사 연속 운행 ----------
  const LONG = 7;   // 버스가 쉰 날, 기사가 연속 운행한 날의 주의 기준(일)
  const streakNow = set => { let d = today(), n = 0; if (!set.has(d)) d = addD(d, -1); while (set.has(d)) { n++; d = addD(d, -1); } return n; };
  const streakMax = set => { let best = 0; set.forEach(d => { if (set.has(addD(d, -1))) return; let n = 0; while (set.has(addD(d, n))) n++; best = Math.max(best, n); }); return best; };
  function nowOf(data, s = uSel) {   // 고른 기간과 상관없이 오늘 기준 (최근 120일 ~ 앞으로 30일)
    const t = today(), act = data.vehicles.filter(v => v.active && uBus(v, s)), mine = new Set(act.map(v => v.short_no)), byCar = {}, byDrv = {}; let noBus = 0;
    data.now.forEach(d => (d.rows || []).forEach(r => { const c = carKey(r), k = drvOf(r), dt = d.sheet_date;
      if (k) (byDrv[k] = byDrv[k] || new Set()).add(dt); if (c) (byCar[c] = byCar[c] || new Set()).add(dt); else if (dt > t) noBus++; }));
    const days = Array.from({ length: 30 }, (_, i) => addD(t, i + 1)), drv = s.t === 'drv', on = d => (drv ? +!!(byDrv[s.k] && byDrv[s.k].has(d)) : [...mine].filter(c => byCar[c] && byCar[c].has(d)).length), base = drv ? 1 : act.length;
    const ahead = days.map(d => ({ d, n: on(d) })), sum = ahead.reduce((a, x) => a + x.n, 0);
    const buses = act.map(v => { const ds = [...(byCar[v.short_no] || [])].sort(), last = ds.filter(d => d <= t).pop() || null; return { v, last, next: ds.find(d => d > t) || null, gap: last ? daysBetween(last, t) - 1 : null }; });
    return { ahead, base, sum, rate: base ? Math.round(sum / (base * 30) * 1000) / 10 : 0, noBus, buses, rest: buses.filter(b => b.gap === null || b.gap >= LONG).sort((a, b) => (b.gap === null ? 999 : b.gap) - (a.gap === null ? 999 : a.gap)), streak: k => streakNow(byDrv[k] || new Set()), byDrv };
  }
  function weekOf(u, s = uSel) {   // 요일별 가동률 (오늘까지)
    const mine = new Set(u.act.map(v => v.short_no)), per = s.t === 'drv' ? 1 : u.act.length, seen = new Set(), n = Array(7).fill(0), days = Array(7).fill(0);
    for (let i = 0; i < u.days; i++) days[(D(u.end).getDay() - i % 7 + 7) % 7]++;
    u.xs.forEach(x => { const k = s.t === 'drv' ? s.k : carKey(x); if ((s.t !== 'drv' && !mine.has(k)) || seen.has(k + x.date)) return; seen.add(k + x.date); n[D(x.date).getDay()]++; });
    const of = ws => { const o = ws.reduce((a, w) => a + n[w], 0), d = ws.reduce((a, w) => a + days[w], 0); return { out: o, days: d, util: d && per ? Math.round(o / (d * per) * 1000) / 10 : null, avg: d ? Math.round(o / d * 10) / 10 : 0 }; };
    return { wd: of([1, 2, 3, 4, 5]), we: of([6, 0]), of };
  }
  function renderKpi(u, data) {
    const s = uSel.t, drv = s === 'drv', N = nowOf(data), W = weekOf(u), pc = v => (v === null ? '-' : v + '%'), mine = new Set(u.act.map(v => v.short_no)), rev = sumOf(u.xs.filter(x => mine.has(carKey(x))), x => x.rev), slots = u.act.length * u.days;
    const names = (a, f) => a.slice(0, 3).map(f).join(', ') + (a.length > 3 ? ` 외 ${a.length - 3}` : ''), tired = drivers(u.xs.concat(Object.keys(N.byDrv).map(k => ({ driver: k })))).map(o => ({ k: o.k, n: N.streak(o.k) })).filter(o => o.n >= LONG).sort((a, b) => b.n - a.n);
    const per = card('버스 1대당 하루 매출', slots ? big(Math.round(rev / slots)) : '-', '쉰 날도 포함한 평균'), week = drv ? card('평일 · 주말 운행', `${W.wd.out}일 · ${W.we.out}일`, '월~금 · 토일') : card('평일 가동률', pc(W.wd.util), `주말 ${pc(W.we.util)}`);
    const me = N.buses[0], now = drv ? N.streak(uSel.k) : 0, red = (v, bad) => (bad ? `<span class="bad">${v}</span>` : v);
    const cs = drv ? [card('앞으로 30일 예정', `${N.sum}일`, '배차표에 넣은 운행 기준'), card('지금 연속 운행', red(`${now}일`, now >= LONG), now >= LONG ? '쉬는 날을 확인해 주세요' : '오늘까지 이어서'), card('이 기간 최장 연속', `${streakMax(new Set(u.xs.map(x => x.date)))}일`, ''), week]
      : s === 'car' ? [card('앞으로 30일 예약률', N.rate + '%', `30일 중 ${N.sum}일 예약`), week, per, card('마지막 운행', me && me.last ? (me.gap ? red(`${me.gap}일 전`, me.gap >= LONG) : '오늘') : '-', me && me.next ? `다음 예약 ${day1(me.next)}` : '다음 예약 없음')]
      : [card('앞으로 30일 예약률', N.rate + '%', `하루 평균 ${Math.round(N.sum / 3) / 10}대`), week, per, card(`${LONG}일 이상 쉬는 버스`, red(`${N.rest.length}대`, N.rest.length), N.rest.length ? names(N.rest, b => esc(b.v.short_no)) : '없음'), card(`${LONG}일 이상 연속 운행 기사`, red(`${tired.length}명`, tired.length), tired.length ? names(tired, o => `${esc(o.k)} ${o.n}일`) : '없음')];
    $('bzKpis').className = `kpis bz-kx n${cs.length}`; $('bzKpis').innerHTML = cs.join('');
    // 앞으로 30일
    const one = N.base === 1;
    $('bzAheadN').textContent = drv ? `30일 중 ${N.sum}일 운행 예정` : `예약률 ${N.rate}%`;
    $('bzAhead').innerHTML = N.ahead.map(x => { const w = D(x.d).getDay(), k = N.base ? x.n / N.base : 0; return `<button type="button" data-day="${x.d}" class="${x.n ? '' : 'no'}${k > .55 ? ' dk' : ''}" style="${x.n ? `background:rgba(31,71,200,${(.12 + k * .75).toFixed(2)})` : ''}"><span class="${w === 0 ? 'su' : w === 6 ? 'sa' : ''}">${day1(x.d)}</span><b>${one ? (x.n ? '예약' : '비어 있음') : x.n ? `${x.n}대 예약` : '비어 있음'}</b></button>`; }).join('');
    $('bzAheadNote').innerHTML = !s && N.noBus ? `버스 번호가 없는 예정 배차 <b>${N.noBus}건</b>은 빠져 있습니다. 배차표에서 버스를 정하면 들어갑니다.` : '';
    // 평일·주말
    const wr = (name, o, sub) => `<div class="bz-r bz-ru${sub ? ' sb' : ''}"><b>${name}</b><i class="bz-b tr"><i style="width:${o.util || 0}%"></i></i><b class="n">${pc(o.util)}</b><span class="n">${drv ? `${o.out}일 운행` : `하루 ${o.avg}대`}</span></div>`;
    $('bzWeek').innerHTML = wr('평일 <small>월~금</small>', W.wd) + [1, 2, 3, 4, 5].map(w => wr('일월화수목금토'[w] + '요일', W.of([w]), 1)).join('') + wr('주말 <small>토·일</small>', W.we) + [6, 0].map(w => wr('일월화수목금토'[w] + '요일', W.of([w]), 1)).join('');
    // 오래 쉬는 버스
    $('bzRestSec').hidden = drv || s === 'car' || !N.rest.length;
    $('bzRestN').textContent = `${N.rest.length}대`;
    $('bzRest').innerHTML = `<div class="bz-r bz-rs th"><span>버스</span><span>쉰 날</span><span>마지막 운행</span><span>다음 예약</span></div>` + N.rest.map(b => `<div class="bz-r bz-rs"><b>${esc(b.v.short_no)} <small>${esc(grpName(b.v))}</small></b><b class="n bad">${b.gap === null ? '120일 넘음' : `${b.gap}일째`}</b><span class="n"><em>마지막 </em>${b.last ? day1(b.last) : '기록 없음'}</span><span class="n"><em>다음 </em>${b.next ? day1(b.next) : '없음'}</span></div>`).join('');
    return N;
  }
  function renderUtil(cur, prev, data) {
    renderUtilSide(cur);
    const u = utilOf(cur, data), p = utilOf(prev, data), t = today(), s = uSel.t, one = s === 'car' || s === 'drv', L = esc(cur.r.label), P = esc(prev.r.label);
    const who = s === 'car' ? `${esc(uSel.k)} 버스` : s === 'grp' ? `${esc(uSel.k)} 버스` : s === 'drv' ? `${esc(uSel.k)} 기사님` : '';
    $('bzPath').innerHTML = '<button type="button" class="bz-back" data-pick="all">← 전체 버스로 돌아가기</button>';
    $('bzHead').innerHTML = u.util === null ? `${L}은 아직 시작하지 않았습니다.` : s === 'drv' ? `${L} <em>${who}</em>은 ${u.days}일 중 <b>${u.out}일</b> 운행했습니다.` : s === 'car' ? `${L} <em>${who}</em> 가동률은 <b>${u.util}%</b>입니다. ${u.days}일 중 <b>${u.out}일</b> 운행했습니다.` : `${L} ${who ? `<em>${who}</em> ` : ''}가동률은 <b>${u.util}%</b>입니다. ${u.act.length}대 중 <b>${u.used}대</b>가 운행했습니다.`;
    $('bzRange').textContent = `${s === 'drv' ? '' : '가동률 = 버스가 나간 날 ÷ 전체 날수 · '}${cur.r.from} ~ ${u.end}${cur.r.to > t && u.days ? ' (오늘까지)' : ''} · 비교 ${prev.r.label}`;
    const cars = s === 'drv' ? sumBy(u.xs.filter(x => carKey(x)), carKey).sort((a, b) => b.xs.length - a.xs.length) : [], rev = sumOf(u.xs, x => x.rev);
    const runs = card('운행 건수', `${u.xs.length}건`, `${P} ${p.xs.length}건`, delta(u.xs.length, p.xs.length)), rate = card('가동률', u.util === null ? '-' : u.util + '%', p.util === null ? '' : `${P} ${p.util}%`, u.util === null || p.util === null ? '' : points(u.util, p.util));
    $('bzCards').innerHTML = (s === 'car' ? [rate, card('운행한 날', `${u.out}일`, `쉰 날 ${u.days - u.out}일`), runs, card('하루 매출', u.out ? big(rev / u.out) : '-', '운행한 날 평균')]
      : s === 'drv' ? [card('운행한 날', `${u.out}일`, `${P} ${p.out}일`), card('운행이 없던 날', `${u.days - u.out}일`, `${u.days}일 기준`), runs, card('주로 탄 버스', cars.length ? esc(cars[0].k) : '-', cars.length > 1 ? `모두 ${cars.length}대` : '')]
      : [rate, card('운행한 버스', `${u.used}대`, `${s ? esc(uSel.k) : '등록'} 버스 ${u.act.length}대`), card('하루 평균 나간 버스', u.days ? `${Math.round(u.out / u.days * 10) / 10}대` : '-', u.days ? `${u.days}일 기준` : ''), runs]).join('');
    const N = renderKpi(u, data);
    renderTrend();
    const g = [...u.list].sort((a, b) => b.n - a.n || b.runs - a.runs || a.v.short_no.localeCompare(b.v.short_no));
    $('bzUtilBus').hidden = one; $('bzUtilDrvSec').hidden = s === 'drv'; $('bzUtilRun').hidden = !one;
    if (one) { $('bzUtilRunN').textContent = `${u.xs.length}건`; $('bzUtilRuns').innerHTML = runsBox(cur.parts.filter(x => !x.orphan && x.date <= u.end && (s === 'drv' ? drvOf(x) === uSel.k : carKey(x) === uSel.k))); }
    if (!one) $('bzUtilRows').innerHTML = `<div class="bz-r bz-ru th"><span>버스</span><span></span><span>가동률</span><span>운행한 날</span><span>쉰 날</span><span>하루 매출</span></div>` + g.map(b => `<button type="button" class="bz-r bz-ru" data-open="util|${esc(b.v.short_no)}" aria-expanded="${opened.has('util|' + b.v.short_no)}"><b>${cv('util|' + b.v.short_no)}${esc(b.v.short_no)} <small>${esc(grpName(b.v))}</small></b><i class="bz-b tr"><i style="width:${b.util}%"></i></i><b class="n">${b.util}%</b><span class="n">${b.n}일</span><span class="n"><em>쉰 날 </em>${u.days - b.n}일</span><span class="n"><em>하루 매출 </em>${u.days ? big(Math.round(sumOf(u.xs.filter(x => carKey(x) === b.v.short_no), x => x.rev) / u.days)) : '-'}</span></button>${opened.has('util|' + b.v.short_no) ? runsBox(cur.parts.filter(x => carKey(x) === b.v.short_no && x.date <= u.end)) : ''}`).join('');
    // 버스 × 날짜 달력 (한 달까지)
    const n = daysBetween(cur.r.from, cur.r.to); $('bzCalSec').hidden = n < 2 || n > 31;
    if (n > 1 && n <= 31) {
      const ds = Array.from({ length: n }, (_, i) => addD(cur.r.from, i)), all = {}; cur.all.forEach(x => { const k = carKey(x); if (k && (s !== 'drv' || drvOf(x) === uSel.k)) (all[k] = all[k] || {})[x.date] = ((all[k] || {})[x.date] || 0) + 1; });
      $('bzCal').innerHTML = `<thead><tr><th>버스</th>${ds.map(d => { const w = D(d).getDay(); return `<th class="${w === 0 ? 'su' : w === 6 ? 'sa' : ''}${d === t ? ' now' : ''}">${+d.slice(8)}<small>${'일월화수목금토'[w]}</small></th>`; }).join('')}</tr></thead><tbody>${g.filter(b => s !== 'drv' || all[b.v.short_no]).map(b => `<tr><th>${esc(b.v.short_no)}</th>${ds.map(d => { const c = (all[b.v.short_no] || {})[d]; return `<td>${c ? `<button type="button" class="${d > t ? 'plan' : ''}" data-day="${d}" title="${+d.slice(5, 7)}/${+d.slice(8)} ${esc(b.v.short_no)} 운행 ${c}건${d > t ? ' (예정)' : ''}" aria-label="${+d.slice(5, 7)}월 ${+d.slice(8)}일 ${esc(b.v.short_no)} 운행 ${c}건">${c > 1 ? c : ''}</button>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody>`;
    }
    const dl = drivers(u.xs);
    $('bzUtilDrv').innerHTML = dl.length ? `<div class="bz-r bz-ru th"><span>기사</span><span></span><span>운행한 날</span><span>운행</span><span>지금 연속</span><span>최장 연속</span></div>` + dl.map(o => { const c = N.streak(o.k), m = streakMax(o.d), hot = v => (v >= LONG ? `<b class="bad">${v}일</b>` : `${v}일`); return `<div class="bz-r bz-ru"><b>${esc(o.k)}</b><i class="bz-b tr"><i style="width:${u.days ? o.d.size / u.days * 100 : 0}%"></i></i><b class="n">${o.d.size}일</b><span class="n">${o.n}건</span><span class="n"><em>지금 연속 </em>${hot(c)}</span><span class="n"><em>최장 연속 </em>${hot(m)}</span></div>`; }).join('') : '<p class="a-empty">기사가 입력된 배차가 없습니다.</p>';
  }

  // ---------- 비용·이익 탭 ----------
  // 왼쪽에서 고른 것: car 버스 · part 비용 종류 · drv 기사. 모든 줄을 더하면 회사 전체 비용·이익과 같다(나누지 못한 것은 '버스 미지정').
  let cSel = {}, cSide = 'car';
  const big2 = n => (n < 0 ? '-' + big(-n) : big(n));
  const COMMON = '회사 공통';
  const howTo = c => (c.k === 'labor' ? '차량·기사의 기사 관리표에서 월급이나 일당을 넣어 주세요.' : c.k === 'fixed' ? '차량·기사의 버스 정보에서 보험료와 할부금을 넣어 주세요.' : c.grp === 'run' ? '영수증이 생기면 날짜, 버스, 금액을 넣어 주세요.' : '매달 나가는 돈은 한 번만 넣으면 계속 계산됩니다.');
  const PARTS = A.COSTS.map(c => [c.k, c.name, c.j, c.grp, howTo(c)]);   // 비용 항목은 admin-costs.js 에서 관리
  const isCo = k => k.startsWith('co_'), BASE = ['labor', 'fixed', 'fuel', 'repair', 'co_rent'];
  let allParts = false;   // 왼쪽 메뉴에서 입력 전 항목까지 보기
  const partName = k => (PARTS.find(p => p[0] === k) || [])[1] || '';
  const neutral = s => s.replace('dl up', 'dl').replace('dl down', 'dl');   // 비용은 늘고 준 것에 좋고 나쁨 색을 쓰지 않음
  const share = (a, b) => { const p = b ? a / b * 100 : 0; return p > 0 && p < 1 ? '1% 미만' : Math.round(p) + '%'; };
  const isNoBus = no => no === '(미지정)';
  function costRows(cur) {
    const rows = cur.buses.filter(b => !isNoBus(b.no)).map(b => ({ k: b.no, v: b.vehicle, rev: b.rev, cost: b.cost, pk: b.pk, km: b.km, liters: b.liters, days: b.days, runs: b.runs }));
    const z = n => (Math.abs(n) < 1 ? 0 : n), pk = {}, ck = {}; PARTS.forEach(([p]) => { if (isCo(p)) { pk[p] = 0; ck[p] = cur.partSum[p]; return; } ck[p] = 0; pk[p] = z(cur.partSum[p] - sumOf(rows, o => o.pk[p])); });
    const rest = { k: NOBUS, v: null, rev: z(cur.revenue - sumOf(rows, o => o.rev)), cost: sumOf(Object.values(pk), x => x), pk, km: null, liters: 0, days: null, runs: null };
    if (rest.rev || rest.cost) rows.push(rest);
    const co = sumOf(Object.values(ck), x => x); if (co) rows.push({ k: COMMON, v: null, rev: 0, cost: co, pk: ck, km: null, liters: 0, days: null, runs: null });
    return rows.map(o => ({ ...o, profit: o.rev - o.cost })).sort((a, b) => (a.k === COMMON) - (b.k === COMMON) || (a.k === NOBUS) - (b.k === NOBUS) || !a.cost - !b.cost || (a.cost ? b.profit - a.profit : b.rev - a.rev) || a.k.localeCompare(b.k));
  }
  function costDrivers(cur) {
    const m = {}; cur.drivers.forEach(d => { m[d.name] = { k: d.name, days: d.days, runs: d.runs, rev: d.rev, pay: 0 }; });
    Object.entries(cur.laborOf).forEach(([k, o]) => { m[k] = Object.assign(m[k] || { k, days: 0, runs: 0, rev: 0 }, { pay: o.pay, spare: o.spare }); });
    return Object.values(m).sort((a, b) => b.pay - a.pay || b.days - a.days || a.k.localeCompare(b.k));
  }
  const profitTxt = o => (o.cost ? `<span class="${o.profit < 0 ? 'bad' : ''}">${big2(o.profit)}</span>` : o.rev ? '<span class="muted">계산 전</span>' : '-');
  const busOf = o => `${esc(busLabel(o.k))}${o.v ? ` <small>${esc(grpName(o.v))}</small>` : o.k === NOBUS || o.k === COMMON ? '' : ' <small class="bad">미등록</small>'}`;
  function renderCostSide(cur) {
    const it = (t, k, name, val, cls = '') => { const on = cSel.t === t && cSel.k === k; return `<button type="button" class="${on ? 'on ' : ''}${cls}" ${on ? 'aria-current="true"' : ''} data-pick="${t || 'all'}" data-a="${esc(k || '')}"><span>${name}</span><b>${val}</b></button>`; };
    let list = '', cap = '';
    if (cSide === 'car') { cap = '이익'; list = costRows(cur).map(o => it('car', o.k, busOf(o), profitTxt(o))).join(''); }
    if (cSide === 'part') { cap = '비용'; const on = PARTS.filter(([k]) => allParts || cur.partSum[k] || BASE.includes(k) || cSel.k === k), left = PARTS.filter(p => p[0] !== 'co_none').length - on.filter(p => p[0] !== 'co_none').length;
      list = A.COST_GROUPS.map(([g, name]) => { const a = on.filter(p => p[3] === g).sort((x, y) => cur.partSum[y[0]] - cur.partSum[x[0]]); return a.length ? (g === 'run' || g === 'co' ? `<p class="bs-gh">${name}</p>` : '') + a.map(([k, n]) => it('part', k, n, cur.partSum[k] ? big(cur.partSum[k]) : '입력 전')).join('') : ''; }).join('') + (left ? `<button type="button" class="bz-more" data-more="part">입력 전 항목 ${left}개 더 보기</button>` : ''); }
    if (cSide === 'drv') { cap = '급여'; const g = costDrivers(cur); if (cSel.t === 'drv' && !g.some(o => o.k === cSel.k)) g.push({ k: cSel.k, pay: 0 }); list = g.map(o => it('drv', o.k, esc(o.k), o.pay ? big(o.pay) : '입력 전')).join('') || '<p class="bz-note">기사가 입력된 배차가 없습니다.</p>'; }
    $('bzSide').innerHTML = `${it(undefined, undefined, '🧾 회사 전체', cur.cost ? profitTxt(cur) : '계산 전', 'all')}<div class="bs-seg" role="tablist" aria-label="나눠 보기">${[['car', '버스별'], ['part', '비용별'], ['drv', '기사별']].map(([k, n]) => `<button type="button" role="tab" data-side="${k}" aria-selected="${cSide === k}" class="${cSide === k ? 'on' : ''}">${n}</button>`).join('')}</div>${list.startsWith('<button') ? `<p class="bs-cap">오른쪽 숫자는 <b>${cap}</b>입니다</p>` : ''}<div class="bs-list">${list}</div>`;
  }
  // 펼친 내용: 급여는 기사별, 고정비는 버스별, 나머지는 운행일지 기록
  const cardBtn = id => `<button type="button" class="a-btn" data-editcard="${esc(id)}">고치기</button>`;
  const goBtn = (k, txt = '') => { if (k === 'co_none') return '<p class="bz-note">고치기를 눌러 비용 항목을 골라 주세요. 같은 가맹점은 한 번에 바뀝니다.</p>'; const g = A.COSTS.find(c => c.k === k).grp; return g === 'people' || g === 'bus' ? `<button type="button" class="a-btn" data-tabgo="garage">${txt || '차량·기사에서 입력하기 ›'}</button>` : `<button type="button" class="a-btn" data-addcost="${k}">${txt || '＋ 넣기'}</button>`; };
  const coLines = (cur, k) => cur.co.filter(c => c.kind === k).map(c => `<div class="bz-ln c co"><b>${esc(c.memo || partName(k))}<small>${c.card ? `💳 ${day1(c.start_on)} 카드${c.last4 ? ' ' + esc(c.last4) : ''}` : A.cycleText(c)}${c.cycle === 'once' ? '' : ` · ${big(Number(c.amount))}`}</small></b><b class="n">${big(c.amt)}</b><span class="n"></span><span class="n">${c.card ? cardBtn(c.card) : `<button type="button" class="a-btn" data-editco="${esc(c.id)}">고치기</button>`}</span></div>`).join('');
  function logLines(ls) {
    const a = [...ls].sort((x, y) => y.log_date.localeCompare(x.log_date)), show = a.slice(0, 31);
    return show.map(l => `<div class="bz-ln"><b>${day1(l.log_date)}</b><span>${esc(l.vehicle_short_no || '버스 없음')}</span><span class="l">${esc(partName(partOf(l.kind)))}<small>${(l.card ? '💳 ' : '') + esc([l.driver, l.memo].filter(Boolean).join(' · '))}</small></span><b class="n">${big(Number(l.amount || 0))}</b><span class="n">${Number(l.liters) ? `${Number(l.liters).toLocaleString('ko-KR')}L` : ''}</span><span>${l.card ? cardBtn(l.card) : ''}</span></div>`).join('') + (a.length > show.length ? `<p class="bz-note">최근 ${show.length}건입니다. 나머지 ${a.length - show.length}건은 기간을 줄이면 볼 수 있습니다.</p>` : '');
  }
  const logsOfBus = (cur, row) => cur.logs.filter(l => (row.k === NOBUS ? !cur.buses.some(b => b.no === l.vehicle_short_no) : l.vehicle_short_no === row.k));
  function partBox(cur, k, row) {
    const P = PARTS.find(p => p[0] === k), sum = row ? row.pk[k] : cur.partSum[k];
    let h = '';
    if (!sum) h = `<p class="bz-note">${row && cur.partSum[k] ? '이 기간에 이 버스에 들어간 금액이 없습니다.' : P[4]}</p>`;
    else if (k === 'labor') h = row ? '<p class="bz-note">기사가 이 버스를 운전한 날만큼 급여를 나눈 금액입니다.</p>' : costDrivers(cur).filter(o => o.pay).map(o => `<div class="bz-ln c"><b>${esc(o.k)}</b><b class="n">${big(o.pay)}</b><span class="n">${o.days}일</span><span class="n">${o.spare ? '예비 (일당)' : '정규 (월급)'}</span></div>`).join('');
    else if (k === 'fixed') h = row ? '<p class="bz-note">보험료, 할부금 등 매달 나가는 돈을 고른 기간만큼 계산한 금액입니다.</p>' : costRows(cur).filter(o => o.pk.fixed).sort((a, b) => b.pk.fixed - a.pk.fixed).map(o => `<div class="bz-ln c"><b>${busOf(o)}</b><b class="n">${big(o.pk.fixed)}</b><span class="n"></span><span class="n">${o.days ? `운행 ${o.days}일` : '운행 없음'}</span></div>`).join('');
    else if (isCo(k)) h = coLines(cur, k);
    else h = logLines((row ? logsOfBus(cur, row) : cur.logs).filter(l => partOf(l.kind) === k));
    return `<div class="bz-open">${h}<div class="bz-go">${goBtn(k)}${P[3] === 'run' ? ' <button type="button" class="a-btn" data-tabgo="logs">운행일지 보기 ›</button>' : ''}</div></div>`;
  }
  function partRows(cur, row) {   // 금액이 있는 항목만 묶음별로, 입력 전 항목은 맨 아래에 모아 둔다
    const pk = row ? row.pk : cur.partSum, tot = row ? row.cost : cur.cost, mx = Math.max(1, ...Object.values(pk));
    const line = ([k, n]) => { const id = `cp|${k}`; return `<button type="button" class="bz-r bz-rp" data-open="${id}" aria-expanded="${opened.has(id)}"><b>${cv(id)}${n}</b><i class="bz-b"><i style="width:${pk[k] / mx * 100}%"></i></i><b class="n">${big(pk[k])}</b><span class="n">비용의 ${share(pk[k], tot)}</span></button>${opened.has(id) ? partBox(cur, k, row) : ''}`; };
    const body = A.COST_GROUPS.map(([g, name]) => { const a = PARTS.filter(p => p[3] === g && pk[p[0]]).sort((x, y) => pk[y[0]] - pk[x[0]]); return a.length ? (g === 'run' || g === 'co' ? `<div class="bz-gh"><b>${name}</b><b>${big(sumOf(a, p => pk[p[0]]))}</b></div>` : '') + a.map(line).join('') : ''; }).join('');
    const none = row ? [] : PARTS.filter(p => !pk[p[0]] && p[0] !== 'co_none');
    return (body || (row ? '<p class="a-empty">이 버스에 입력한 비용이 아직 없습니다.</p>' : '')) + (none.length ? `<div class="bz-gh"><b>아직 넣지 않은 항목 ${none.length}개</b></div><div class="bz-none">${none.map(([k, n, , g]) => (g === 'people' || g === 'bus' ? `<button type="button" class="dp-chip" data-tabgo="garage">＋ ${n}</button>` : `<button type="button" class="dp-chip" data-addcost="${k}">＋ ${n}</button>`)).join('')}</div>` : '');
  }
  function renderCost(cur, prev) {
    renderCostSide(cur);
    const s = cSel.t, L = esc(cur.r.label), P = esc(prev.r.label), rows = costRows(cur), has = cur.cost > 0, show = (id, on) => { $(id).hidden = !on; };
    $('bzPath').innerHTML = '<button type="button" class="bz-back" data-pick="all">← 회사 전체로 돌아가기</button>';
    $('bzRange').textContent = `${cur.r.from} ~ ${cur.r.to} · 비교 ${prev.r.label}${cur.partSum.co_none ? ` · 분류 전 카드 사용 ${big(cur.partSum.co_none)}` : ''} · 이익 = 매출 − 입력한 비용 (추정치)`;
    const blank = { rev: 0, cost: 0, profit: 0, pk: Object.fromEntries(PARTS.map(p => [p[0], 0])), days: 0, runs: 0, km: null, liters: 0 };
    const row = s === 'car' ? rows.find(o => o.k === cSel.k) || { ...blank, k: cSel.k, v: null } : null, prow = s === 'car' ? costRows(prev).find(o => o.k === cSel.k) || blank : null;
    const three = (o, p) => [card('매출', won(o.rev) + '원', `${P} ${big(p.rev)}`, delta(o.rev, p.rev)),
      card('비용', o.cost ? won(o.cost) + '원' : '<span class="muted">입력 전</span>', `${P} ${big(p.cost)}`, o.cost || p.cost ? neutral(delta(o.cost, p.cost)) : ''),
      card('이익 <small>(추정)</small>', o.cost ? `<span class="${o.profit < 0 ? 'bad' : ''}">${won(o.profit)}원</span>` : '<span class="muted">계산 전</span>', o.cost && o.rev ? `이익률 ${pct(o.profit, o.rev)}%` : o.cost ? '' : '비용을 넣으면 나옵니다')];
    show('bzPartSec', !s || s === 'car'); show('bzCostBus', !s || (s === 'part' && cSel.k !== 'labor' && !isCo(cSel.k))); show('bzCostDrv', !s || (s === 'part' && cSel.k === 'labor'));
    show('bzCostLog', s === 'part' && !['labor', 'fixed'].includes(cSel.k)); $('bzCostLogT').textContent = isCo(cSel.k || '') ? '넣은 내용' : '기록'; show('bzCostRun', (s === 'car' && cSel.k !== NOBUS && cSel.k !== COMMON) || s === 'drv'); show('bzCostHint', false);
    const hint = (txt, k) => { show('bzCostHint', true); $('bzCostHint').innerHTML = `<span>${txt}</span>${goBtn(k)}`; };

    if (!s) {
      $('bzHead').innerHTML = has ? `${L} 비용은 <b>${big(cur.cost)}</b>, 남은 이익은 <b class="${cur.profit < 0 ? 'bad' : ''}">${big2(cur.profit)}</b>입니다.` : `${L}에 입력한 비용이 아직 없습니다. 비용을 넣으면 이익이 계산됩니다.`;
      $('bzCards').innerHTML = [...three({ rev: cur.revenue, cost: cur.cost, profit: cur.profit }, { rev: prev.revenue, cost: prev.cost }), card('입금 완료', won(cur.paid) + '원', `매출의 ${pct(cur.paid, cur.revenue)}%`)].join('');
      $('bzParts').innerHTML = partRows(cur);
    } else if (s === 'car') {
      const nm = `<em>${esc(busLabel(row.k))}${row.k === NOBUS ? '' : ' 버스'}</em>`, common = row.k === COMMON;
      $('bzHead').innerHTML = common ? `${L} <em>회사 공통 비용</em>은 <b>${big(row.cost)}</b>입니다. 버스에 나누지 않은 비용입니다.` : row.cost ? `${L} ${nm} 이익은 <b class="${row.profit < 0 ? 'bad' : ''}">${big2(row.profit)}</b>입니다. 매출은 <b>${big(row.rev)}</b>, 비용은 <b>${big(row.cost)}</b>입니다.` : `${L} ${nm} 매출은 <b>${big(row.rev)}</b>입니다. 비용을 넣으면 이익이 계산됩니다.`;
      $('bzCards').innerHTML = common ? [card('회사 공통 비용', won(row.cost) + '원', `${P} ${big(prow.cost)}`, neutral(delta(row.cost, prow.cost))), card('비용에서 비중', Math.round(row.cost / cur.cost * 100) + '%', `전체 비용 ${big(cur.cost)}`), card('매출에서 비중', cur.revenue ? pct(row.cost, cur.revenue) + '%' : '-', `매출 ${big(cur.revenue)}`), card('버스 1대당', big(Math.round(row.cost / Math.max(1, cur.act.length))), `등록 버스 ${cur.act.length}대로 나눈 금액`)].join('') : [...three(row, prow), row.k === NOBUS ? card('버스 미지정이란', '<span class="muted">확인 필요</span>', '버스 번호가 없는 매출과 비용') : row.km ? card('주행 거리', `${row.km.toLocaleString('ko-KR')}km`, row.liters ? `1L에 ${(row.km / row.liters).toFixed(1)}km` : '') : card('운행한 날', `${row.days}일`, `운행 ${row.runs}건`)].join('');
      $('bzParts').innerHTML = partRows(cur, row);
    } else if (s === 'part') {
      const [k, n, j, , how] = PARTS.find(p => p[0] === cSel.k), v = cur.partSum[k], pv = prev.partSum[k], used = k === 'labor' ? costDrivers(cur).filter(o => o.pay).length : rows.filter(o => o.pk[k]);
      $('bzHead').innerHTML = v ? `${L} <em>${n}</em>${j} <b>${big(v)}</b>입니다. 전체 비용의 <b>${share(v, cur.cost)}</b>입니다.` : `${L}에 입력한 <em>${n}</em> 금액이 아직 없습니다.`;
      $('bzCards').innerHTML = [card(n, v ? won(v) + '원' : '<span class="muted">입력 전</span>', `${P} ${big(pv)}`, v || pv ? neutral(delta(v, pv)) : ''), card('비용에서 비중', v ? share(v, cur.cost) : '-', `전체 비용 ${big(cur.cost)}`), card('매출에서 비중', cur.revenue && v ? pct(v, cur.revenue) + '%' : '-', `매출 ${big(cur.revenue)}`),
        isCo(k) ? card('넣은 내용', `${cur.co.filter(c => c.kind === k).length}건`, v ? '아래에서 고칠 수 있습니다' : '') : k === 'labor' ? card('급여가 있는 기사', `${used}명`, cur.noPay.length ? `<b class="bad">급여 미입력 ${cur.noPay.length}명</b>` : '') : card('비용이 있는 버스', `${used.filter(o => o.k !== NOBUS).length}대`, used.length && used.some(o => o.k !== NOBUS) ? `가장 많은 버스 ${esc([...used].filter(o => o.k !== NOBUS).sort((a, b) => b.pk[k] - a.pk[k])[0].k)}` : '')].join('');
      if (!v) { hint(how, k); show('bzCostBus', false); show('bzCostLog', false); }
      if (isCo(k)) { const a = cur.co.filter(c => c.kind === k); $('bzCostLogN').textContent = `${a.length}건`; $('bzCostLogs').innerHTML = `${a.length ? `<div class="bz-open">${coLines(cur, k)}</div>` : '<p class="a-empty">이 기간에 들어간 내용이 없습니다.</p>'}<div class="bz-go">${goBtn(k)}</div>`; } else if (k !== 'labor' && k !== 'fixed') { const ls = cur.logs.filter(l => partOf(l.kind) === k); $('bzCostLogN').textContent = `${ls.length}건`; $('bzCostLogs').innerHTML = ls.length ? `<div class="bz-open">${logLines(ls)}</div>` : '<p class="a-empty">기록이 없습니다.</p>'; $('bzCostLogs').innerHTML += `<div class="bz-go">${goBtn(k)}</div>`; }
    } else {
      const g = costDrivers(cur), o = g.find(x => x.k === cSel.k) || { k: cSel.k, days: 0, runs: 0, rev: 0, pay: 0 }, p = costDrivers(prev).find(x => x.k === cSel.k) || { pay: 0, days: 0, rev: 0, runs: 0 };
      $('bzHead').innerHTML = `${L} <em>${esc(o.k)} 기사님</em>은 <b>${o.days}일</b> 운행했습니다. ${o.pay ? `급여는 <b>${big(o.pay)}</b>입니다.` : '급여는 아직 입력 전입니다.'}`;
      $('bzCards').innerHTML = [card(o.pay ? `급여 <small>(${o.spare ? '예비' : '정규'})</small>` : '급여', o.pay ? won(o.pay) + '원' : '<span class="muted">입력 전</span>', o.pay ? `${P} ${big(p.pay)}` : ''), card('운행한 날', `${o.days}일`, `운행 ${o.runs}건`), card('운행한 매출', won(o.rev) + '원', `${P} ${big(p.rev)}`, delta(o.rev, p.rev)), card('운행 하루당 급여', o.pay && o.days ? big(Math.round(o.pay / o.days)) : '-', o.spare ? '일당' : '급여 ÷ 운행한 날')].join('');
      if (!o.pay) hint(PARTS[0][4], 'labor');
    }

    // 버스별: 전체는 이익, 비용 종류를 골랐을 때는 그 비용
    const pick = s === 'part' && cSel.k !== 'labor' ? cSel.k : null, idle = o => !o.rev && !o.cost;
    $('bzCostBusT').textContent = pick ? `버스별 ${partName(pick).replace('버스 ', '')}` : '버스별 이익'; $('bzCostBusS').textContent = pick ? '' : '줄을 누르면 비용 내용이 펼쳐집니다';
    if (pick) { const a = rows.filter(o => o.pk[pick]).sort((x, y) => y.pk[pick] - x.pk[pick]), mx = Math.max(1, ...a.map(o => o.pk[pick])), sum = cur.partSum[pick];
      $('bzBuses').innerHTML = a.map(o => `<div class="bz-r bz-rp"><b>${busOf(o)}</b><i class="bz-b"><i style="width:${o.pk[pick] / mx * 100}%"></i></i><b class="n">${big(o.pk[pick])}</b><span class="n">${share(o.pk[pick], sum)}</span></div>`).join('') || '<p class="a-empty">아직 입력한 금액이 없습니다.</p>';
    } else if (!s) { const a = rows.filter(o => !idle(o)), rest = rows.length - a.length, mx = Math.max(1, ...a.filter(o => o.cost).map(o => Math.abs(o.profit)));
      $('bzBuses').innerHTML = (a.length ? '<div class="bz-r bz-rb th"><span>버스</span><span></span><span>매출</span><span>비용</span><span>이익</span><span>이익률</span></div>' : '') + a.map(o => { const id = `cb|${o.k}`, on = opened.has(id); return `<button type="button" class="bz-r bz-rb" data-open="${esc(id)}" aria-expanded="${on}"><b>${cv(id)}${busOf(o)}</b><i class="bz-b${o.profit < 0 ? ' neg' : ''}"><i style="width:${o.cost ? Math.abs(o.profit) / mx * 100 : 0}%"></i></i><span class="n"><em>매출 </em>${o.rev ? big(o.rev) : '-'}</span><span class="n"><em>비용 </em>${o.cost ? big(o.cost) : '입력 전'}</span><b class="n"><em>이익 </em>${profitTxt(o)}</b><span class="n"><em>이익률 </em>${o.cost && o.rev ? pct(o.profit, o.rev) + '%' : '-'}</span></button>${on ? `<div class="bz-open">${PARTS.filter(([k]) => o.pk[k]).map(([k, n]) => `<div class="bz-ln c"><b>${n}</b><b class="n">${big(o.pk[k])}</b><span class="n">${share(o.pk[k], o.cost)}</span><span class="n"></span></div>`).join('') || '<p class="bz-note">이 버스에 입력한 비용이 아직 없습니다. 보험료·할부금은 차량·기사, 주유·정비비는 운행일지에서 넣어 주세요.</p>'}${o.k === COMMON ? '<p class="bz-note">임대료, 직원 급여처럼 버스 한 대에 넣을 수 없는 비용입니다.</p>' : o.k === NOBUS ? '<p class="bz-note">배차표나 운행일지에 버스 번호가 없는 매출과 비용입니다. 번호를 넣으면 그 버스로 옮겨집니다.</p>' : o.km ? `<p class="bz-note">주행 ${o.km.toLocaleString('ko-KR')}km${o.liters ? ` · 1L에 ${(o.km / o.liters).toFixed(1)}km` : ''}</p>` : ''}</div>` : ''}`; }).join('') + (rest ? `<p class="bz-note">매출과 비용이 모두 없는 버스 ${rest}대는 뺐습니다.</p>` : '') || '<p class="a-empty">이 기간에 운행 기록이 없습니다.</p>'; }

    // 기사별
    $('bzNoPay').hidden = !cur.noPay.length;
    $('bzNoPay').innerHTML = cur.noPay.length ? `급여 정보가 없는 기사 <b>${cur.noPay.length}명</b>: ${cur.noPay.slice(0, 8).map(esc).join(', ')}${cur.noPay.length > 8 ? ' 외' : ''}` : '';
    const dl = costDrivers(cur), dm = Math.max(1, ...dl.map(o => o.pay));
    $('bzDrivers').innerHTML = dl.length ? '<div class="bz-r bz-rb th"><span>기사</span><span></span><span>급여</span><span>운행한 날</span><span>운행한 매출</span><span>구분</span></div>' + dl.map(o => { const id = `cd|${o.k}`, on = opened.has(id); return `<button type="button" class="bz-r bz-rb" data-open="${esc(id)}" aria-expanded="${on}"><b>${cv(id)}${esc(o.k)}</b><i class="bz-b"><i style="width:${o.pay / dm * 100}%"></i></i><b class="n">${o.pay ? big(o.pay) : '<span class="bad">미입력</span>'}</b><span class="n"><em>운행 </em>${o.days}일</span><span class="n"><em>매출 </em>${o.rev ? big(o.rev) : '-'}</span><span class="n">${o.pay ? (o.spare ? '예비' : '정규') : '-'}</span></button>${on ? runsBox(cur.parts.filter(x => !x.orphan && drvOf(x) === o.k)) : ''}`; }).join('') : '<p class="a-empty">기사가 입력된 배차가 없습니다.</p>';
    // 고른 버스·기사의 운행 목록
    if (s === 'car' || s === 'drv') { const xs = cur.parts.filter(x => !x.orphan && (s === 'car' ? carKey(x) === cSel.k : drvOf(x) === cSel.k)); $('bzCostRunN').textContent = `${cnt(xs)}건`; $('bzCostRuns').innerHTML = runsBox(xs); }
  }

  let runTok = 0;
  async function run() {
    const r = range(), c = cmpRange(r), tok = ++runTok, y = +anchor.slice(0, 4);
    $('bzLoading').hidden = false;
    try {
      const from = c.from < r.from ? c.from : r.from, to = r.to > c.to ? r.to : c.to, lo = `${y - 1}-01-01`, hi = `${y}-12-31`;
      const [data, now, co] = await Promise.all([fetchAll(from, to, from < lo ? from : lo, to > hi ? to : hi), fetchNow(), A.loadCompanyCosts()]); data.now = now; data.co = co;
      data.find = A.clientFinder ? await A.clientFinder() : null;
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
  // 왼쪽 메뉴(와 '회사 전체로 돌아가기')만 화면 전체를 바꾼다
  function choose(t, a, b) {
    opened.clear(); if (t === 'all') { cliQ = ''; cliN = 10; }
    if (view === 'util') uSel = t === 'all' ? {} : { t, k: a }; else if (view === 'cost') cSel = t === 'all' ? {} : { t, k: a }; else {
    sel = { ...NONE };
    if (t === 'kind' || t === 'sub') { sel.kind = a; sel.sub = t === 'sub' ? b : null; }
    if (t === 'car') sel.car = a;
    if (t === 'client') sel.client = a; }
    redraw();
    const phone = innerWidth <= 860, el = phone && !$('bzPath').hidden ? $('bzPath') : $('bzSplit'), y = el.getBoundingClientRect().top;
    if (phone || y < 0) scrollTo({ top: scrollY + y - (phone ? 166 : 140), behavior: 'smooth' });
  }
  $('bzSide').addEventListener('input', e => { if (e.target.id !== 'bzCliQ') return; cliQ = e.target.value; cliN = 10; $('bzSide').querySelector('.bs-list').innerHTML = cliList(last.cur); });
  const flip = (set, k) => { set.has(k) ? set.delete(k) : set.add(k); redraw(); };
  $('bzDash').addEventListener('click', e => {
    const q = s => e.target.closest(s); let b;
    if ((b = q('[data-pick]'))) return choose(b.dataset.pick, b.dataset.a, b.dataset.b);
    if ((b = q('[data-side]'))) { if (view === 'util') { uSide = b.dataset.side; return renderUtilSide(last.cur); } if (view === 'cost') { cSide = b.dataset.side; return renderCostSide(last.cur); } side = b.dataset.side; return renderSide(last.cur); }
    if (q('#bzAddCost')) return A.openCost(null);
    if (q('#bzCards2')) return A.openCards();
    if ((b = q('[data-editcard]'))) return A.openCardTxn(b.dataset.editcard);
    if ((b = q('[data-addcost]'))) return isCo(b.dataset.addcost) ? A.openCost(null, b.dataset.addcost) : A.openLog(b.dataset.addcost, view === 'cost' && cSel.t === 'car' ? cSel.k : '');
    if ((b = q('[data-editco]'))) return A.openCost(last.data.co.find(c => c.id === b.dataset.editco));
    if ((b = q('[data-more]'))) { if (b.dataset.more === 'part') { allParts = true; return renderCostSide(last.cur); } if (b.dataset.more === 'main') { cliM += 20; return redraw(); } cliN += 20; $('bzSide').querySelector('.bs-list').innerHTML = cliList(last.cur); return; }
    if ((b = q('[data-open]'))) return flip(opened, b.dataset.open);
    if ((b = q('[data-foldk]'))) return flip(folded, b.dataset.foldk);
    if ((b = q('[data-grp]'))) { busGrp = b.dataset.grp; return redraw(); }
    if ((b = q('[data-day]'))) { if (A.dispatchDate) A.dispatchDate(b.dataset.day); return A.openTab('dispatch'); }
    if ((b = q('[data-tabgo]'))) return A.openTab(b.dataset.tabgo);
    if (q('#bzIdle')) { showIdle = !showIdle; return redraw(); }
    if (q('#bzGoVip')) return A.openTab('vip');
  });
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (last && $('bzChart').clientWidth) renderTrend(); }, 150); });

  let started = false;
  document.addEventListener('admin:tab', e => { if (e.detail !== 'biz') return; if (!started) { started = true; syncControls(); } run(); });

  document.addEventListener('admin:cost', () => { if (started && !$('bzDash').hidden) run(); });

  // ---------- 미리보기용 예시 ----------
  function demoData(tFrom, tTo, from, to) {
    const vehicles = [['5010', '우등', '우등', 28], ['1568', '일반', '대형', 43], ['2410', '일반', '대형', 44], ['1569', '일반', '중형', 24], ['3061', '리프트', '리프트', 28], ['2523', '리프트', '리프트', 16], ['3468', '리프트', '리프트', 25]]
      .map(([short_no, vtype, kind_label, seats]) => ({ short_no, vtype, kind_label, seats, active: true, monthly_fixed: { 5010: 1200000, 1568: 600000, 2410: 600000, 1569: 400000, 3061: 800000, 2523: 450000, 3468: 900000 }[short_no] }));
    const sheets = [], hanagae = [], end = addD(today(), 12), noLast = new URLSearchParams(location.search).has('nolast');
    const start = noLast ? `${today().slice(0, 4)}-01-01` : tFrom;
    for (let d = start > tFrom ? start : tFrom; d <= tTo && d <= end; d = addD(d, 1)) {
      const dow = D(d).getDay(), dd = +d.slice(8), m = +d.slice(5, 7), rows = [], up = 1 + (+d.slice(0, 4) - +today().slice(0, 4)) * .12, w = n => String(Math.round(n * up / 10000) * 10000), ok = d < addD(today(), -15);
      if (dow > 0 && dow < 6) { rows.push({ kind: '통근', driver: '박재원', car: '2410', commute: '대화역-파주', client: '(예시) 파주정밀', amount: w(200000), paid: ok }); if (dow === 2 || dow === 4) rows.push({ kind: '통근', driver: '노준호', car: '1569', commute: '후곡마을-학교', client: dow === 2 ? '(예시) 일산초등학교' : '(예시) 일산고등학교', amount: w(150000), paid: ok }); }
      if (dd % (m === 5 || m === 10 ? 3 : 6) === 0) rows.push({ kind: '전세', driver: '황영환', car: '1568', origin: '서울', dest: '평창', client: dd % 12 === 0 ? '(예시) 가온그룹' : dd % 18 === 0 ? '(예시) 고양시청' : '(예시) 한빛테크', amount: w(900000), paid: ok, payday: `${m}/${Math.min(28, dd + 3)}` });
      if (dd === 9 || dd === 21) rows.push({ kind: '의전', driver: '황영환', car: '5010', origin: '인천공항', dest: '서울', client: '(예시) 국제행사위원회', amount: w(800000), paid: ok });
      if (dd % 7 === 0) rows.push({ kind: '복지', driver: '노준호', car: '2523', origin: '마포복지관', dest: '을왕리', vtype: '리프트', client: dd === 21 ? '(예시) 서부장애인협회' : '(예시) 마포복지관', amount: w(650000), paid: true });
      if (dow === 0 && dd > 14) rows.push({ kind: '여행', driver: '문준기', car: '5010', origin: '고양', dest: dd < 22 ? '설악산' : '강릉', client: dd < 22 ? '(예시) 한마음산악회' : '(예시) 한빛테크', period: dd < 22 ? '1박2일' : '당일', amount: w(700000), paid: ok });
      if ([3, 10, 13, 17, 24, 27].includes(dd)) rows.push({ kind: '전세', driver: '노준호', car: '1569', origin: '고양', dest: '서울', client: '(예시) ' + { 3: '미래상사', 10: '새한산업', 13: '은혜교회', 17: '하늘유치원', 24: '대성건설', 27: '가족모임' }[dd], amount: w(250000), paid: ok });
      if ((dow === 0 || dow === 6) && d > addD(today(), -10) && d <= today()) rows.push({ kind: '통근', driver: '박재원', car: '2410', commute: '대화역-파주', client: '(예시) 파주정밀', amount: w(200000), paid: ok });
      if (dd === 8) rows.push({ kind: '여행', driver: '문준기', car: '5010', origin: '고양', dest: '오대산', client: '(예시) 한마음산악회', period: '당일', amount: w(600000), paid: ok });
      if (dow === 6) { rows.push({ kind: '하나개', driver: '문준기', car: '3061', client: '하나개 셔틀' }); hanagae.push({ trip_date: d, origin: '고속터미널(직통)', revenue: 540000, paid: 500000, unpaid: 40000, passengers: 36, bookings: 14 }, { trip_date: d, origin: '합정', revenue: 240000, paid: 200000, unpaid: 40000, passengers: 16, bookings: 6 }); }
      if (dd === 24) rows.push({ kind: '전세', client: '(예시) 한빛테크', origin: '서울', dest: '수원' });
      if (rows.length) sheets.push({ sheet_date: d, rows });
    }
    const drivers = [{ name: '박재원', emp_type: '정규', monthly_pay: 3800000, vehicle_short_no: '2410', active: true }, { name: '황영환', emp_type: '정규', monthly_pay: 3600000, vehicle_short_no: '5010', active: true },
      { name: '문준기', emp_type: '예비', daily_pay: 180000, active: true }];
    return { drivers, sheets, hanagae, quotes: [{ created_at: from + 'T10:00:00', status: 'won', service: '기업 전세' }, { created_at: from + 'T11:00:00', status: 'new', service: '휠체어 리프트' }, { created_at: to + 'T09:00:00', status: 'quoted', service: 'VIP 의전·행사' }], vehicles };
  }
  A.demoSheets = (from, to) => { const d = demoData(from, to, from, to), m = {}; d.hanagae.forEach(h => { m[h.trip_date] = m[h.trip_date] || { trip_date: h.trip_date }; }); d.hanagae = Object.values(m); return d; };
})();
