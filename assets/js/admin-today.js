// 홍익관광 관리자 — 오늘 할 일 (새 견적 문의 · 답장할 메일(admin-mail.js) · 입찰 공고(admin-bids.js) · 오늘 운행 · 연락할 고객 · 받을 돈 · 입력이 빠진 곳)
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => iso(new Date());
  const addD = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const dow = s => '일월화수목금토'[new Date(s + 'T00:00:00').getDay()];
  const md = s => `${+s.slice(5, 7)}/${+s.slice(8, 10)} (${dow(s.slice(0, 10))})`;
  const won = n => Math.round(n).toLocaleString('ko-KR');
  const digits = v => String(v || '').replace(/\D/g, '');
  const amt = r => (/^[\d,\s원]+$/.test(String(r.amount || '').trim()) ? Number(digits(r.amount) || 0) : 0);
  const kind = r => r.kind || (/하나개/.test((r.client || '') + (r.dest || '') + (r.commute || '')) ? '하나개' : '');
  const route = r => r.commute || [r.origin, r.dest].filter(Boolean).join(' → ') || '-';
  const ago = s => { const h = Math.floor((Date.now() - new Date(s)) / 36e5); return h < 1 ? '방금 전' : h < 24 ? `${h}시간 전` : `${Math.floor(h / 24)}일 전`; };
  let open = false, tok = 0;

  const URGENT = ['quotes', 'mail', 'calls', 'pay', 'miss'];   // 처리해야 끝나는 일(숫자를 파랗게)
  let cur = '', secs = [];   // 왼쪽에서 고른 목록
  const sec = (id, icon, title, n, body, foot = '', unit = '건', sub = '') => ({ id, icon, title, n, body, foot, unit, sub });
  const row = (attr, left, main, sub, right = '') => `<button type="button" class="td-row" ${attr}><span class="td-l">${left}</span><span class="td-m"><b>${main}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="td-r">${right}</span></button>`;

  async function run() {
    const t = today(), tm = addD(t, 1), from = addD(t, -45), my = ++tok;
    $('tdLoading').hidden = false;
    let sheets = [], han = [], veh = [];
    try {
      if (DEMO) { const d = A.demoSheets(from, tm); sheets = d.sheets; han = d.hanagae; veh = d.vehicles; }
      else {
        const [s, h, v] = await Promise.all([
          sb.from('dispatch_sheets').select('sheet_date,rows').gte('sheet_date', from).lte('sheet_date', tm),
          sb.rpc('biz_hanagae_daily', { p_from: from, p_to: tm }),
          sb.from('company_vehicles').select('short_no,vtype,active').eq('active', true).order('sort_order').order('short_no')]);
        if (s.error || h.error || v.error) throw (s.error || h.error || v.error);
        sheets = s.data || []; han = h.data || []; veh = v.data || [];
      }
      const [al, vip, over] = await Promise.all([A.clientAlerts(), A.vipData(), A.overduePay()]);
      if (my !== tok) return;
      draw(t, tm, sheets, han, veh, al, vip, over);
    } catch (e) { if (my === tok) toast('오늘 할 일을 불러오지 못했습니다: ' + (e.message || e)); }
    if (my === tok) $('tdLoading').hidden = true;
  }

  function draw(t, tm, sheets, han, veh, al, vip, over) {
    const of = d => (sheets.find(s => s.sheet_date === d) || {}).rows || [];
    const now = of(t), next = of(tm), qs = A.quoteList(), fresh = qs.filter(q => q.status === 'new'), wait = qs.filter(q => q.status === 'contacted');
    const cars = new Set(now.map(r => digits(r.car).slice(-4)).filter(Boolean)), idle = veh.filter(v => v.active !== false && !cars.has(v.short_no));
    const ids = new Set(al.todo.map(x => x.id)), care = vip.list.filter(x => x.s.care && !ids.has(x.c.id)), cid = new Set([...ids, ...care.map(x => x.c.id)]), re = al.reengage.filter(x => !cid.has(x.id));
    const calls = al.todo.length + care.length + re.length;
    // 입력이 빠진 배차: 버스 없음(오늘까지), 금액 없음(같은 견적·같은 날 같은 업체 묶음 전체가 비었을 때)
    const miss = [], grp = {};
    sheets.filter(s => s.sheet_date <= t).forEach(s => (s.rows || []).forEach(r => {
      if (!digits(r.car)) miss.push({ d: s.sheet_date, t: '버스 없음', r });
      if (kind(r) !== '하나개') { const k = r.ref || `${s.sheet_date}|${r.client}`; const g = grp[k] = grp[k] || { sum: 0, d: s.sheet_date, r }; g.sum += amt(r); }
    }));
    Object.values(grp).filter(g => !g.sum).forEach(g => miss.push({ d: g.d, t: '금액 없음', r: g.r }));
    const hanDays = new Set(); sheets.forEach(s => (s.rows || []).forEach(r => { if (kind(r) === '하나개') hanDays.add(s.sheet_date); }));
    han.filter(h => h.trip_date <= t && !hanDays.has(h.trip_date)).forEach(h => miss.push({ d: h.trip_date, t: '배차 없음', r: { client: '하나개 셔틀', dest: '하나개' } }));
    miss.sort((a, b) => b.d.localeCompare(a.d));

    $('tdDate').textContent = `${+t.slice(0, 4)}년 ${+t.slice(5, 7)}월 ${+t.slice(8)}일 ${dow(t)}요일`;
    $('tdCards').innerHTML = [['quotes', '새 견적 문의', `${fresh.length}건`, fresh.length], ['runs', '오늘 운행', `${now.length}건`, 0], ['calls', '연락할 고객', `${calls}곳`, calls], ['pay', '결제일 지난 돈', over.length ? `${won(over.reduce((a, x) => a + x.amount, 0))}원` : '없음', over.length]]
      .map(([k, l, v, hot]) => `<button type="button" class="td-card${hot ? ' hot' : ''}" data-jump="${k}"><span>${l}</span><strong>${v}</strong></button>`).join('');
    const runRow = d => r => row(`data-day="${d}"`, esc((r.t2 || r.t1 || '').replace(/^0/, '') || '시간 미정'), esc(route(r)), esc([r.client, kind(r) ? A.kindName(kind(r)) : ''].filter(Boolean).join(' · ')), `${r.driver ? esc(r.driver) : '<b class="bad">기사 미정</b>'}<small>${r.car ? esc(r.car) : '<b class="bad">버스 미정</b>'}</small>`);
    secs = [
      sec('quotes', '📝', '새 견적 문의', fresh.length, fresh.map(q => row(`data-quote="${q.id}"`, ago(q.created_at), esc(q.org_name || q.contact_name || '-'), esc([q.service, [q.origin, q.destination].filter(Boolean).join(' → '), q.depart_date ? md(q.depart_date) + ' 출발' : ''].filter(Boolean).join(' · ')), '열기 ›')).join(''), `새 문의가 없습니다.${wait.length ? ` 연락한 뒤 견적을 아직 안 보낸 문의가 ${wait.length}건 있습니다.` : ''}`),
      sec('calls', '📞', '연락할 고객', calls,
        al.todo.map(x => row(`data-cl="${x.id}"`, x.late ? `<b class="bad">${x.late}일 지남</b>` : '오늘', esc(x.name), esc(x.body || '다시 연락하기로 한 날입니다'), '열기 ›')).join('')
        + care.map(x => row(`data-cl="${x.c.id}"`, A.vipBadge(x.s.grade), esc(x.c.name), x.s.quiet === null ? '아직 연락 기록이 없습니다' : `마지막 거래·연락 후 ${x.s.quiet}일 (기준 ${x.s.care.limit}일)`, '열기 ›')).join('')
        + re.map(x => row(`data-cl="${x.id}"`, '다시 영업', esc(x.name), `작년 ${md(x.date)} 이용, 올해는 아직 문의가 없습니다`, '열기 ›')).join(''), '오늘 연락할 고객이 없습니다.', '곳'),
      sec('runs', '🚌', '오늘 운행', now.length, now.map(runRow(t)).join(''), '오늘 운행이 없습니다.', '건', md(t)),
      sec('next', '🌙', '내일 운행', next.length, next.map(runRow(tm)).join(''), '내일 운행이 없습니다.', '건', md(tm)),
      sec('pay', '💸', '결제일 지난 돈', over.length, over.map(x => row(x.id ? `data-cl="${x.id}"` : `data-day="${x.date}"`, `결제일 ${md(x.due)}`, esc(x.name), `${md(x.date)} 운행`, `<b class="bad">${won(x.amount)}원</b>`)).join(''), '결제일이 지난 돈이 없습니다.'),
      sec('miss', '✏️', '입력이 빠진 배차', miss.length, miss.map(m => row(`data-day="${m.d}"`, md(m.d), esc(m.r.client || '-'), esc(route(m.r)), `<b class="warn">${m.t}</b>`)).join(''), '빠진 입력이 없습니다.', '건', '최근 45일'),
      sec('idle', '🅿️', '오늘 쉬는 버스', idle.length, `<div class="td-buses">${idle.map(v => `<span><b>${esc(v.short_no)}</b> ${esc(v.vtype)}</span>`).join('')}</div>`, '모든 버스가 운행합니다.', '대', md(t)),
    ];
    const ml = A.mailSec && A.mailSec(); if (ml) secs.splice(1, 0, ml);
    const wx = A.weatherSec && A.weatherSec(); if (wx) secs.splice(secs.findIndex(x => x.id === 'pay'), 0, wx);
    const bd = A.bidSec && A.bidSec(); if (bd) secs.splice(ml ? 2 : 1, 0, bd);
    if (!secs.some(x => x.id === cur)) cur = (secs.find(x => x.n && URGENT.includes(x.id)) || secs.find(x => x.n) || secs[0]).id;
    pick(cur);
  }
  function pick(id) {
    const x = secs.find(k => k.id === id); if (!x) return; cur = id;
    $('tdTabs').innerHTML = secs.map(k => `<button type="button" role="tab" data-sec="${k.id}" aria-selected="${k.id === id}" class="${k.id === id ? 'on' : ''}"><span>${k.icon} ${k.title}</span><b class="${k.n ? (URGENT.includes(k.id) ? 'hot' : 'has') : ''}">${k.badge || k.n}</b></button>`).join('');
    document.querySelectorAll('#tdCards [data-jump]').forEach(b => b.classList.toggle('on', b.dataset.jump === id));
    $('tdBody').innerHTML = `<h2>${x.icon} ${x.title} <b>${x.badge || x.html && !x.unit ? '' : x.n + x.unit}</b>${x.sub ? ` <small>${x.sub}</small>` : ''}</h2>${x.html ? x.html : x.n ? `<div class="td-list">${x.body}</div>` : `<p class="td-none">${x.foot}</p>`}`;
  }

  $('tdPanel').addEventListener('click', e => {
    const q = s => e.target.closest(s); let b;
    if ((b = q('[data-sec], [data-jump]'))) { const top = b.dataset.jump && innerWidth < 860; pick(b.dataset.sec || b.dataset.jump); if (top) $('tdTabs').scrollIntoView({ behavior: 'smooth', block: 'center' }); const t = b.dataset.sec && document.querySelector('#tdTabs .on'); if (t) t.focus({ preventScroll: true }); return; }
    if ((b = q('[data-quote]'))) return A.openQuote(b.dataset.quote);
    if ((b = q('[data-cl]'))) return A.showClient(b.dataset.cl);
    if ((b = q('[data-day]'))) { A.dispatchDate(b.dataset.day); A.openTab('dispatch'); }
  });
  document.addEventListener('admin:tab', e => { open = e.detail === 'today'; if (open) { run(); if (A.loadMail) A.loadMail(); if (A.loadBids) A.loadBids(); if (A.loadWeather) A.loadWeather(); } });
  document.addEventListener('admin:weather', () => {
    const i = secs.findIndex(x => x.id === 'wx'); if (!open || i < 0) return;
    const s = document.querySelector('.wx-hs'), left = s ? s.scrollLeft : 0; secs[i] = A.weatherSec(); pick(cur); const n = document.querySelector('.wx-hs'); if (n) n.scrollLeft = left;
  });
  document.addEventListener('admin:mail', () => {
    if (!open || !secs.length) return;
    const m = A.mailSec(), i = secs.findIndex(x => x.id === 'mail');
    if (m) secs.splice(i < 0 ? 1 : i, i < 0 ? 0 : 1, m); else if (i >= 0) secs.splice(i, 1);
    pick(secs.some(x => x.id === cur) ? cur : secs[0].id);
  });
  document.addEventListener('admin:bids', () => {
    const i = secs.findIndex(x => x.id === 'bids'); if (!open || i < 0) return;
    const typing = document.activeElement && document.activeElement.id === 'bdKeyIn'; secs[i] = A.bidSec(); if (!typing) pick(cur);
  });
  ['admin:quotes', 'admin:vip'].forEach(n => document.addEventListener(n, () => { if (open) run(); }));
})();
