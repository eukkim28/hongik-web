// 홍익관광 관리자 — 계약된 견적서를 배차표에 넣기 (기간·요일을 골라 한 번에)
// 저장은 RPC dispatch_add_from_doc(모두 들어가거나 하나도 안 들어감), 되돌리기는 dispatch_remove_doc
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, at = s => new Date(s + 'T00:00:00');
  const addD = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
  const DOW = '일월화수목금토', won = n => Math.round(n).toLocaleString('ko-KR'), num = v => Number(String(v || '').replace(/\D/g, '') || 0);
  const md = s => `${+s.slice(5, 7)}/${+s.slice(8)}(${DOW[at(s).getDay()]})`;

  // 관공서 공휴일 (2027년은 월력요항 기준. 해가 바뀌면 새해 것을 더할 것)
  const HOL = { '2026-12-25': '성탄절', '2027-01-01': '새해 첫날', '2027-02-06': '설 연휴', '2027-02-07': '설날', '2027-02-08': '설 연휴', '2027-02-09': '대체공휴일', '2027-03-01': '삼일절', '2027-05-01': '노동절', '2027-05-03': '대체공휴일', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일', '2027-07-17': '제헌절', '2027-07-19': '대체공휴일', '2027-08-15': '광복절', '2027-08-16': '대체공휴일', '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴', '2027-10-03': '개천절', '2027-10-04': '대체공휴일', '2027-10-09': '한글날', '2027-10-11': '대체공휴일', '2027-12-25': '성탄절', '2027-12-27': '대체공휴일', '2028-01-01': '새해 첫날', '2028-01-26': '설 연휴', '2028-01-27': '설날', '2028-01-28': '설 연휴', '2028-03-01': '삼일절' };
  A.holiday = day => HOL[day] || '';

  let doc = null, items = [], done = null, busy = false;

  // 견적서의 '출발일 · 기간' 글을 날짜로
  function dates(text, base) {
    const t = String(text || '').trim(), y0 = +base.slice(0, 4), day = (m, d, y) => { const s = `${y}-${pad(m)}-${pad(d)}`; return iso(at(s)) === s ? s : ''; };
    const near = (m, d) => { const s = day(m, d, y0); return s && s < addD(base, -30) ? day(m, d, y0 + 1) : s; };
    let m;
    if ((m = /(20\d\d)[-./년]\s*(\d{1,2})[-./월]\s*(\d{1,2})일?\s*~\s*(20\d\d)[-./년]\s*(\d{1,2})[-./월]\s*(\d{1,2})/.exec(t))) return [day(+m[2], +m[3], m[1]), day(+m[5], +m[6], m[4])];
    if ((m = /(20\d\d)[-./년]\s*(\d{1,2})[-./월]\s*(\d{1,2})/.exec(t))) { const s = day(+m[2], +m[3], m[1]); return [s, s]; }
    if ((m = /(\d{1,2})\/(\d{1,2})\s*~\s*(?:(\d{1,2})\/)?(\d{1,2})/.exec(t))) { const s = near(+m[1], +m[2]); let e = s && day(+(m[3] || m[1]), +m[4], +s.slice(0, 4)); if (e && e < s) e = day(+(m[3] || m[1]), +m[4], +s.slice(0, 4) + 1); return [s, e]; }
    if ((m = /(\d{1,2})\/(\d{1,2})/.exec(t))) { const s = near(+m[1], +m[2]); return [s, s]; }
    if ((m = /(20\d\d)\s*년?/.exec(t))) return [`${m[1]}-01-01`, `${m[1]}-12-31`];
    return ['', ''];
  }
  const guess = t => (/통학|통근|출퇴근|셔틀/.test(t) ? '통근' : /리프트|휠체어|복지|장애인/.test(t) ? '복지' : /여행|관광|투어|답사/.test(t) ? '여행' : '전세');
  const span = x => (x.start && x.end ? Math.round((at(x.end) - at(x.start)) / 864e5) + 1 : 0);
  function list(x) {
    const n = span(x), out = []; if (n < 1 || n > 400) return out;
    for (let i = 0; i < n; i++) { const d = addD(x.start, i); if (x.flip[d] !== undefined ? x.flip[d] : base(x, d)) out.push(d); }
    return out;
  }
  const base = (x, d) => x.days.has(at(d).getDay()) && !(x.hol && HOL[d]) && !x.off.some(([a, b]) => d >= a && d <= b);
  const isShort = x => span(x) > 0 && span(x) <= 7;

  // opt: 견적 문의에서 열면 문의의 기간·요일·시간·비고를 넘겨받음
  A.planDispatch = (d, onDone, opt = {}) => {
    doc = d; done = onDone; busy = false;
    const text = i => [i.dest, i.d, i.car].join(' '), want = i => { const m = /(\d{2,3})\s*일/.exec(`${i.dest || ''} ${i.d || ''}`); return m ? +m[1] : 0; };
    // 버스가 아닌 줄(도우미·통행료·부족 금액 등)은 따로 배차하지 않고 첫 버스 금액에 합침
    const all = d.items.filter(i => i.dest || num(i.price)), sub = i => !/→/.test(i.dest || '') && /부족 금액|조정액|도우미|지도요원|통행료|주차비|식비|숙박비/.test(i.dest || ''), bus = all.some(i => !sub(i)) ? all.filter(i => !sub(i)) : all.slice(0, 1), plus = all.filter(i => !bus.includes(i));
    items = bus.map(i => {
      const [s, e] = dates(i.d, d.doc_date), x = { name: i.dest || '운행', start: s, end: e || s, off: [], flip: {}, hol: true, days: new Set([1, 2, 3, 4, 5]), kind: guess(text(i) + ' ' + d.client), time: /^\d{1,2}:\d\d$/.test(i.t || '') ? i.t.padStart(5, '0') : '', driver: '', car: '', count: num(i.qty) > 20 ? 1 : Math.max(1, num(i.qty)), total: num(i.qty) * num(i.price), vtype: /리프트/.test(i.car) ? '리프트' : /우등|28/.test(i.car) ? '우등' : /대형/.test(i.car) ? '일반' : '', want: want(i), open: false };
      if (opt.start && (!x.start || (x.start.endsWith('-01-01') && x.end.endsWith('-12-31')))) { x.start = opt.start; x.end = opt.end || opt.start; }   // 견적서에 날짜가 있으면 그것이 먼저, '2027년'처럼 연도뿐이면 문의의 기간
      x.kind = opt.kind || x.kind; x.time = x.time || opt.time || '';
      x.note = opt.note || '';
      if (isShort(x)) { x.days = new Set([0, 1, 2, 3, 4, 5, 6]); x.hol = false; }
      if (opt.days) x.days = new Set([...opt.days].map(c => DOW.indexOf(c)).filter(n => n >= 0));
      return x;
    });
    if (items[0]) { items[0].total += plus.reduce((s, i) => s + num(i.qty) * num(i.price), 0); items[0].plus = plus.map(i => i.dest).filter(Boolean); }
    if (!items.length) { toast('견적서에 품목이 없습니다. 품목을 먼저 넣어 주세요.'); return; }
    $('ctPlan').hidden = false; document.body.style.overflow = 'hidden'; $('ctSub').textContent = `${d.client} · ${won(items.reduce((s, x) => s + x.total, 0))}원`;
    draw();
    if (A.loadGarage && !A.garage().vehicles.length && !DEMO) A.loadGarage().then(lists).catch(() => {}); else lists();
  };
  function lists() {
    const g = A.garage ? A.garage() : { vehicles: [], drivers: [] };
    $('dl-ct-drivers').innerHTML = g.drivers.filter(x => x.active !== false).map(x => `<option value="${esc(x.name)}">${esc(x.vehicle_short_no || '')}</option>`).join('');
    $('dl-ct-cars').innerHTML = g.vehicles.filter(v => v.active !== false).map(v => `<option value="${esc(v.short_no)}">${esc(v.vtype)} ${v.seats ? v.seats + '석' : ''}</option>`).join('');
  }
  function months(x) {
    const on = new Set(list(x)); let h = '', c = x.start.slice(0, 7);
    while (c <= x.end.slice(0, 7)) {
      const f = c + '-01', last = new Date(+c.slice(0, 4), +c.slice(5), 0).getDate(); let g = '<i></i>'.repeat(at(f).getDay());
      for (let k = 1; k <= last; k++) { const d = `${c}-${pad(k)}`, w = at(d).getDay(); g += d < x.start || d > x.end ? `<span>${k}</span>` : `<button type="button" data-flip="${d}" class="${on.has(d) ? 'on' : ''}${w === 0 || HOL[d] ? ' sun' : ''}" aria-pressed="${on.has(d)}" aria-label="${+c.slice(5)}월 ${k}일 ${DOW[w]}요일${HOL[d] ? ' ' + HOL[d] : ''}">${k}</button>`; }
      h += `<div class="ct-m"><b>${+c.slice(0, 4)}년 ${+c.slice(5)}월</b><div>${[...DOW].map(w => `<em>${w}</em>`).join('')}${g}</div></div>`;
      const n = new Date(+c.slice(0, 4), +c.slice(5), 1); c = `${n.getFullYear()}-${pad(n.getMonth() + 1)}`;
    }
    return h;
  }
  function sumLine(x) {
    const n = list(x).length, s = span(x); if (!x.start || !x.end) return '<b>시작하는 날과 끝나는 날을 골라 주세요.</b>';
    if (s < 1) return '<b class="bad">끝나는 날이 시작하는 날보다 빠릅니다.</b>'; if (s > 400) return '<b class="bad">한 번에 400일까지만 넣을 수 있습니다. 기간을 나눠 주세요.</b>';
    if (!n) return '<b class="bad">운행하는 날이 없습니다. 요일을 골라 주세요.</b>';
    const each = x.total / (n * x.count), diff = n - x.want;
    return `<b>운행일 ${n}일${x.count > 1 ? ` × 버스 ${x.count}대` : ''}</b>${x.total ? ` · ${x.count > 1 ? '한 대에 ' : ''}하루 약 ${won(each)}원씩 나눠 적습니다` : ' · 금액은 비워 둡니다'}${x.plus && x.plus.length ? `<br>${esc(x.plus.join(', '))} 금액도 합쳐서 나눕니다` : ''}${x.want && diff ? `<br><span class="warn">견적서에는 ${x.want}일로 적혀 있습니다. ${Math.abs(diff)}일을 ${diff > 0 ? '더 빼야' : '더 넣어야'} 맞습니다.</span>` : x.want ? '<br><span class="good">견적서의 운행 일수와 같습니다 ✓</span>' : ''}`;
  }
  const foot = () => { const ok = items.every(x => list(x).length), n = new Set(items.flatMap(list)).size; $('ctSave').disabled = !ok || busy; $('ctSave').textContent = ok ? `배차표에 넣기 (${n}일)` : '배차표에 넣기'; };
  function draw() {
    $('ctBody').innerHTML = items.map((x, i) => `<fieldset class="dp-set ct-it" data-i="${i}"><legend>${items.length > 1 ? `품목 ${i + 1} · ` : ''}${esc(x.name)}</legend>
      <div class="dp-two"><label>시작하는 날<input type="date" data-k="start" value="${x.start}" /></label><label>끝나는 날<input type="date" data-k="end" value="${x.end}" /></label></div>
      ${isShort(x) ? '' : `<div class="dp-lab">운행하는 요일<div class="dp-chips ct-dow">${[1, 2, 3, 4, 5, 6, 0].map(w => `<button type="button" class="dp-chip${x.days.has(w) ? ' on' : ''}" data-dow="${w}" aria-pressed="${x.days.has(w)}">${DOW[w]}</button>`).join('')}</div></div>
      <label class="dc-send"><input type="checkbox" data-k="hol"${x.hol ? ' checked' : ''} /> <span><b>공휴일은 빼기</b></span></label>
      <div class="dp-lab">쉬는 기간 빼기 <small>방학처럼 여러 날 쉬는 때</small><div class="ct-off"><input type="date" data-o="a" aria-label="쉬기 시작하는 날" /><span>~</span><input type="date" data-o="b" aria-label="쉬는 마지막 날" /><button type="button" class="a-btn" data-offadd>빼기</button></div>
        ${x.off.length ? `<div class="ct-offs">${x.off.map(([a, b], k) => `<button type="button" data-offdel="${k}" aria-label="${md(a)}부터 ${md(b)}까지 쉬는 기간 취소">${md(a)} ~ ${md(b)} ✕</button>`).join('')}</div>` : ''}</div>`}
      <label>하루에 가는 버스 <small>몇 대</small><input data-k="count" inputmode="numeric" value="${x.count}" /></label>
      <p class="ct-sum" role="status">${sumLine(x)}</p>
      ${span(x) > 0 && span(x) <= 400 ? `<details class="ct-cal"${x.open ? ' open' : ''}><summary>달력에서 하루씩 넣고 빼기</summary><div class="ct-ms">${x.open ? months(x) : ''}</div></details>` : ''}
      <div class="dp-two"><label>기사 이름 <small>정해졌으면</small><input data-k="driver" value="${esc(x.driver)}" list="dl-ct-drivers" autocomplete="off" placeholder="나중에 정해도 됩니다" /></label><label>차량번호 <small>정해졌으면</small><input data-k="car" value="${esc(x.car)}" list="dl-ct-cars" inputmode="numeric" autocomplete="off" placeholder="예: 2351" /></label></div>
      <div class="dp-two"><label>출발 시간<input type="time" data-k="time" value="${x.time}" /></label><label>운행 종류<select data-k="kind">${A.KINDS.map(([k, n]) => `<option value="${k}"${k === x.kind ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
      ${x.count > 1 ? '<p class="e-hint">버스가 여러 대면 기사와 차량번호는 첫 번째 버스에만 들어갑니다. 나머지는 배차표에서 정하세요.</p>' : ''}
    </fieldset>`).join('');
    foot();
  }
  const refresh = i => { const b = $('ctBody').querySelector(`[data-i="${i}"]`); b.querySelector('.ct-sum').innerHTML = sumLine(items[i]); foot(); };
  const of = e => { const b = e.target.closest('[data-i]'); return b ? +b.dataset.i : -1; };

  $('ctBody').addEventListener('click', e => {
    const i = of(e), x = items[i]; if (!x) return; let b;
    if ((b = e.target.closest('[data-dow]'))) { const w = +b.dataset.dow; if (x.days.has(w)) x.days.delete(w); else x.days.add(w); x.flip = {}; draw(); $('ctBody').querySelector(`[data-i="${i}"] [data-dow="${w}"]`).focus(); }
    else if ((b = e.target.closest('[data-flip]'))) { const d = b.dataset.flip, now = b.classList.contains('on'); if (base(x, d) === !now) delete x.flip[d]; else x.flip[d] = !now; b.classList.toggle('on', !now); b.setAttribute('aria-pressed', String(!now)); refresh(i); }
    else if (e.target.closest('[data-offadd]')) { const f = $('ctBody').querySelector(`[data-i="${i}"]`), a = f.querySelector('[data-o="a"]').value, z = f.querySelector('[data-o="b"]').value || a; if (!a || z < a) { toast('쉬는 기간의 시작하는 날과 마지막 날을 골라 주세요.'); return; } x.off.push([a, z]); Object.keys(x.flip).forEach(d => { if (d >= a && d <= z) delete x.flip[d]; }); draw(); }
    else if ((b = e.target.closest('[data-offdel]'))) { x.off.splice(+b.dataset.offdel, 1); draw(); }
  });
  $('ctBody').addEventListener('toggle', e => { const i = of(e); if (i < 0 || !e.target.matches('.ct-cal')) return; items[i].open = e.target.open; if (e.target.open) e.target.querySelector('.ct-ms').innerHTML = months(items[i]); }, true);
  $('ctBody').addEventListener('change', e => {
    const i = of(e), x = items[i], k = e.target.dataset.k; if (!x || !k) return;
    if (k === 'hol') { x.hol = e.target.checked; x.flip = {}; draw(); return; }
    if (k === 'count') { x.count = Math.max(1, Math.min(30, num(e.target.value) || 1)); draw(); return; }
    x[k] = e.target.value.trim();
    if (k === 'start' || k === 'end') { if (k === 'start' && (!x.end || x.end < x.start)) x.end = x.start; x.flip = {}; const was = x.days.size === 7 && !x.hol; if (isShort(x) && !was) { x.days = new Set([0, 1, 2, 3, 4, 5, 6]); x.hol = false; } else if (!isShort(x) && was) { x.days = new Set([1, 2, 3, 4, 5]); x.hol = true; } draw(); }
    const g = A.garage ? A.garage() : { drivers: [], vehicles: [] };
    if (k === 'driver') { const d = g.drivers.find(y => y.name === x.driver); if (d && d.vehicle_short_no && !x.car) { x.car = d.vehicle_short_no; e.target.closest('[data-i]').querySelector('[data-k="car"]').value = x.car; } }
  });
  const close = () => { if (busy) return; $('ctPlan').hidden = true; document.body.style.overflow = ''; };
  document.querySelectorAll('[data-ctclose]').forEach(b => b.addEventListener('click', close));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('ctPlan').hidden) close(); });

  $('ctSave').addEventListener('click', async () => {
    const days = new Set(items.flatMap(list)), n = items.reduce((s, x) => s + list(x).length * x.count, 0), all = [...days].sort();
    if (!all.length || !confirm(`${doc.client}\n${md(all[0])} ~ ${md(all[all.length - 1])} · ${days.size}일 · 배차 ${n}줄을 배차표에 넣을까요?\n\n잘못 넣었으면 이 견적서에서 한 번에 뺄 수 있습니다.`)) return;
    const pay = items.flatMap(x => {
      const parts = x.name.replace(/\s*\((왕복|편도)\)\s*$/, '').split(/\s*→\s*/), work = x.kind === '통근', g = (/\((왕복|편도)\)/.exec(x.name) || [])[1] || '', ds = list(x);
      const row = { driver: '', car: '', kind: x.kind, paid: false, t1: work ? x.time : '', commute: work ? x.name : '', t2: work ? '' : x.time, origin: !work && parts.length > 1 ? parts[0] : '', dest: work ? '' : parts.length > 1 ? parts.slice(1).join(' → ') : x.name, gubun: g, vtype: x.vtype, s: false, d: false, j: false, period: ds.length > 1 ? `${+x.start.slice(5, 7)}/${+x.start.slice(8)}~${+x.end.slice(5, 7)}/${+x.end.slice(8)}` : '', client: doc.client, manager: doc.client_manager || '', phone: doc.client_phone || '', payday: '', note: x.note || '', tip: '' };
      const first = { ...row, driver: x.driver, car: x.car }; if (x.count === 1 || (!x.driver && !x.car)) return [{ dates: ds, row: first, count: x.count, total: x.total }];
      const one = Math.floor(x.total / x.count); return [{ dates: ds, row: first, count: 1, total: x.total - one * (x.count - 1) }, { dates: ds, row, count: x.count - 1, total: one * (x.count - 1) }];
    });
    busy = true; foot(); let res = { days: days.size, rows: n, ref: 'D-DEMO', first: all[0] };
    if (!DEMO) {
      const r = await sb.rpc('dispatch_add_from_doc', { p_doc: doc.id, p_items: pay });
      if (r.error) { busy = false; foot(); toast(/ALREADY/.test(r.error.message) ? '이미 배차표에 들어 있는 견적서입니다. 새로고침해 주세요.' : '배차표에 넣지 못했습니다: ' + r.error.message); return; }
      res = r.data;
    }
    busy = false; close(); toast(`배차표에 ${res.days}일, ${res.rows}줄을 넣었습니다.`);
    document.dispatchEvent(new CustomEvent('admin:quotes-changed'));
    if (done) done(res);
  });

  // 배차표에서 빼기: 지난 운행은 남길지 물어봄
  A.unplanDispatch = async d => {
    const now = iso(new Date()); let past = 0, next = 0, set = 0;
    if (!DEMO) {
      const r = await sb.from('dispatch_sheets').select('sheet_date,rows').contains('rows', JSON.stringify([{ ref: d.dispatch_ref }])); if (r.error) { toast('배차표를 읽지 못했습니다: ' + r.error.message); return null; }
      r.data.forEach(s => s.rows.filter(x => x.ref === d.dispatch_ref).forEach(x => { if (s.sheet_date < now) past++; else { next++; if (x.driver || x.car) set++; } }));
    } else next = d.dispatch_days || 1;
    if (!confirm(`${d.client}의 배차 ${next || past}줄을 배차표에서 뺄까요?${set ? `\n기사나 버스를 정해 둔 ${set}줄도 함께 빠집니다.` : ''}${past && next ? `\n이미 지난 운행 ${past}줄은 기록으로 남깁니다.` : ''}\n\n빼면 되돌릴 수 없고, 다시 넣으려면 날짜를 새로 골라야 합니다.`)) return null;
    if (DEMO) return { left: 0 };
    const r = await sb.rpc('dispatch_remove_doc', { p_doc: d.id, p_from: past && next ? now : null });
    if (r.error) { toast('빼지 못했습니다: ' + r.error.message); return null; }
    toast(`배차표에서 ${r.data}줄을 뺐습니다.`); document.dispatchEvent(new CustomEvent('admin:quotes-changed'));
    return { left: past && next ? past : 0 };
  };
})();
