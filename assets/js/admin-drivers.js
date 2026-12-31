// 홍익관광 관리자 — 배차표 보내기
// 사무실 배차표(admin-dispatch.js)의 같은 줄로 ① 기사님용 한 장(짧게) ② 차고 운영팀용 한 장(모든 내용) ③ 기사 한 분씩의 운행 안내를 그림.
// ①③에는 금액·결제일·사무실 비고를 넣지 않음. ②의 금액·결제일은 처음에 빼 두고 화면에서 켤 때만 넣음. 카톡으로 보내는 일은 사람이 직접 함(이미지 복사·저장·공유 창까지만).
(function () {
  const A = window.HADMIN;
  if (!A || !A.dispatch) return;
  const { sb, DEMO, esc, toast } = A, D = A.dispatch;
  const $ = id => document.getElementById(id);
  const tm = v => (v || '').replace(/^0(\d):/, '$1:');
  const md = s => { const d = new Date(s + 'T00:00:00'); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
  const dow = s => '일월화수목금토'[new Date(s + 'T00:00:00').getDay()];

  // ---------- 견적에서 들르는 곳 가져오기 ----------
  const quotes = {};   // 접수번호 → 견적 문의
  const refOf = r => r.ref || r.src || '';
  async function loadQuotes(list) {
    const refs = [...new Set(list.map(refOf).filter(Boolean))];
    if (!refs.length) return true;
    if (DEMO) { A.quoteList().forEach(q => { quotes[q.ref_code] = q; }); return true; }
    const { data, error } = await sb.from('quote_requests')
      .select('ref_code,trip_type,origin,destination,depart_date,depart_time,return_date,return_time,passengers,wheelchairs,route,confirmed').in('ref_code', refs);
    if (error) return false;
    data.forEach(q => { quotes[q.ref_code] = q; });
    return true;
  }
  // 이 줄이 견적 그대로일 때만 견적의 경유지·시간을 씀 (사무실에서 시간이나 장소를 고쳤으면 옛 내용이 나가지 않게)
  function fromQuote(r, date) {
    const q = quotes[refOf(r)]; if (!q) return null;
    const regular = q.trip_type === '정기 운행', last = regular ? '' : q.return_date && q.return_date > q.depart_date ? q.return_date : q.depart_date;
    const times = (q.confirmed && q.confirmed.times) || {};
    if (r.origin !== q.origin || r.dest !== q.destination || (r.t2 || '') !== (times.depart || q.depart_time || '')) return null;
    if (date < q.depart_date || (last && date > last)) return null;
    const stops = A.timeStops(q).map(s => ({ ...s, time: times[s.key] || s.wish || '', detail: (s.at || {}).detail || '', address: (s.at || {}).address || '' }));
    const go = stops.filter(s => s.leg === '가는 편'), back = stops.filter(s => s.leg !== '가는 편');
    const many = !!last && last > q.depart_date, day = !many ? '' : date === q.depart_date ? 'first' : date === last ? 'last' : 'mid';
    return { q, go, back, day, last };
  }

  // ---------- 배차표 한 줄 → 운행 (한 줄에 통근과 전세가 같이 있으면 운행 2건) ----------
  // 견적에서 자동으로 들어온 비고(…· 견적 Q번호)는 운행 내용과 같은 말이라 빼고, 사무실이 적은 말만 남김
  const ownNote = (note, p) => { const n = D.splitNote(note); return p ? n.own : [...n.auto, n.own].filter(Boolean).join(' · '); };
  const moneyOf = r => ({ amount: D.fmtMoney(r.amount), pay: r.amount ? (r.paid ? '입금 완료' : r.payday ? `결제 ${r.payday}` : '') : '' });
  function runsOf(r, i, date) {
    const out = [], charter = r.origin || r.dest || !(r.commute || (r.t1 && r.t2));
    if (r.commute || (r.t1 && r.t2)) {
      const p = String(r.commute || '').split(/\s*(?:-|→|~)\s*/).filter(Boolean);
      out.push({ i, time: r.t1 || '', from: p.length === 2 ? p[0] : r.commute || '통근', to: p.length === 2 ? p[1] : '', gubun: '통근', client: charter ? '' : r.client || '', manager: charter ? '' : r.manager, phone: charter ? '' : D.fmtPhone(r.phone), tip: charter ? '' : r.tip || '', own: charter ? '' : r.tip || '', legs: [], ...(charter ? {} : { ...moneyOf(r), note: ownNote(r.note), period: r.period || '', inc: '' }) });
    }
    if (!charter) return out;
    const p = fromQuote(r, date), x = { i, time: r.t2 || (r.commute ? '' : r.t1) || '', from: r.origin || '', to: r.dest || '', gubun: r.gubun || (D.guessKind(r) === '하나개' ? '셔틀' : ''), client: r.client || '', manager: r.manager || '', phone: D.fmtPhone(r.phone), own: r.tip || '', inc: D.inclText(r).join(', '), legs: [], end: '', ...moneyOf(r), note: ownNote(r.note, p), period: r.period || '' };
    if (!x.from && !x.to) x.from = r.client || D.guessKind(r);
    if (!p) {
      x.stale = !!r.ref && !!quotes[r.ref];
      x.short = x.full = r.period && r.period !== '당일' ? [r.period] : [];
    } else {
      const { q, go, back, day, last } = p, at = (list, key) => (list.find(s => s.key === key) || {}).time || '';
      const wps = go.filter(s => /^wp/.test(s.key)), ret = at(back, 'ret'), arrive = at(go, 'arrive');
      const chair = window.HRECEIPT.aids(q) ? [window.HRECEIPT.aids(q)] : [];
      const via = (list, max) => list.length > max ? [`${list[0].name} ${tm(list[0].time)} 외 ${list.length - 1}곳 경유`] : list.map(s => `${s.name} ${tm(s.time)} 경유`.replace(/\s+/g, ' '));
      const home = ret ? [`복귀 ${day === 'first' ? `${md(last)} ` : ''}${tm(ret)}`] : [];
      x.people = q.passengers; x.chair = chair[0] || ''; x.wish = !q.confirmed;
      x.end = day === 'first' ? '' : at(back, 'ret_arrive') || (day ? '' : ret) || arrive;
      x.legs = [['가는 편', go], ...(back.length ? [[day === 'first' ? `오는 편 · ${md(last)} (${dow(last)})` : '오는 편', back]] : [])];
      if (day === 'last') {
        x.time = ret; x.from = q.destination; x.to = (back.find(s => s.key === 'ret_arrive') || {}).name || q.origin; x.gubun = '복귀';
        const rw = back.filter(s => /^rwp/.test(s.key)); x.legs = [x.legs[1]].filter(Boolean);
        x.short = [...chair, ...via(rw, 1)]; x.full = [...chair, ...via(rw, 3)];
      } else if (day === 'mid') {
        x.time = ''; x.from = q.destination; x.to = ''; x.gubun = '일정 중'; x.legs = [];
        x.short = x.full = [`복귀 ${md(last)}${ret ? ' ' + tm(ret) : ''}`];
      } else {
        x.short = [...chair, ...via(wps, 1), ...home];
        x.full = [...chair, ...via(wps, 3), ...(arrive ? [`${tm(arrive)}까지 도착`] : []), ...home.map(h => h + ' 출발')];
      }
    }
    out.push(x);
    return out;
  }
  // 같은 기사의 운행을 하루 한 묶음으로. 순서는 사무실 배차표 순서, 묶음 안은 시간 순서
  function unitsOf(list, date) {
    const map = new Map();
    list.forEach((r, i) => {
      const key = r.driver ? 'd' + r.driver.trim() : r.car ? 'c' + r.car.trim() : 'r' + i;
      if (!map.has(key)) map.set(key, { key, driver: (r.driver || '').trim(), runs: [] });
      runsOf(r, i, date).forEach(x => map.get(key).runs.push({ ...x, car: (r.car || '').trim(), vtype: r.vtype || '' }));
    });
    const units = [...map.values()];
    units.forEach(u => {
      u.runs.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
      u.cars = [...new Set(u.runs.map(x => x.car).filter(Boolean))];
    });
    return units;
  }

  // ---------- ① 한 장 배차표 ----------
  const FONT = "font-family:'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR','Noto Sans CJK KR',sans-serif;";
  const sig = x => JSON.stringify([x.time, x.from, x.to, x.gubun, x.client, x.phone, x.own, x.full]);
  // z = 이름·차량·시간 크기, y = 장소·업체·꼭 볼 것 크기 (버스가 많으면 긴 글자부터 줄임)
  function sheetHtml(units, date, land, z, y = z, opt = {}) {
    if (opt.ops) return opsHtml(units, date, land, z, y, opt.money);
    const px = n => `${(n * z).toFixed(2)}px`, py = n => `${(n * y).toFixed(2)}px`, W = land ? 1122 : 793, line = '#9AA2B5', ink = '#1C2540';
    const cols = land ? [4, 9.5, 7.5, 8, 24.5, 6, 20, 20.5] : [5.5, 13, 10, 11, 25, 0, 17.5, 18];
    const css = `.w{width:${W}px;padding:24px ${land ? 34 : 26}px 18px;background:#fff;color:#111;${FONT}}
      h1{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 11px;font-size:27px;line-height:1.3}h1 span{font-size:18px}
      table{width:100%;border-collapse:collapse;table-layout:fixed}th{background:${ink};color:#fff;font-size:${(16 * Math.min(z, 1)).toFixed(2)}px;padding:${px(5)} 0;font-weight:700;white-space:nowrap}
      td{border:1px solid ${line};padding:${px(4)} ${px(6)};text-align:center;font-size:${py(17)};line-height:1.28}
      .f td{border-top:2.5px solid ${ink}}.a td{background:#F3F5FA}.n{font-size:${px(14)};color:#555}.d{font-size:${px(20)};font-weight:800}.c{font-size:${px(19)};font-weight:700}
      .t{font-size:${px(22)};font-weight:800}.r{font-size:${py(19)};font-weight:700}.r i{font-style:normal;font-weight:400;color:#667}.r em{font-style:normal;font-weight:400;font-size:${py(15)}}
      .k small{display:inline-block;margin-left:${py(6)};font-size:${py(15)};white-space:nowrap}.m{text-align:left;font-weight:700;font-size:${py(16)}}.no{color:#C5221F}
      p{margin:9px 0 0;font-size:13px;color:#555}`;
    const run = (x, span) => {
      const tip = x.own ? esc(x.own) : (span > 2 ? x.full : x.short || []).map(esc).join(span > 2 ? '<br/>' : ' · ');
      return td('t', esc(tm(x.time)) || '-', span) + td('r', `${esc(x.from)}${x.to ? ` <i>→</i> ${esc(x.to)}` : ''}${!land && x.gubun ? ` <em>(${esc(x.gubun)})</em>` : ''}`, span)
        + (land ? td('', esc(x.gubun), span) : '') + td('k', `${esc(x.client)}${x.phone ? `<small>${esc(x.phone)}</small>` : ''}`, span) + td('m', tip, span);
    };
    const body = bodyHtml(units, sig, {
      unit: (x, no, k) => td('n', no, k) + td('d', x.driver ? esc(x.driver) : '<span class="no">미정</span>', k),
      car: (car, k) => td('c', esc(car) || '<span class="no">미정</span>', k), run,
    });
    const head = ['번호', '기사', '차량', '출발', '출발지 → 행선지', '구분', '업체 · 연락처', '꼭 볼 것'];
    return `<style>${css}</style><div class="w"><h1>${md(date)} (${dow(date)}) 배차표<span>버스 ${units.length}대</span></h1><table><colgroup>${cols.filter(Boolean).map(c => `<col style="width:${c}%"/>`).join('')}</colgroup>
      <tr>${head.filter((_, i) => cols[i]).map(h => `<th>${h}</th>`).join('')}</tr>${body}</table><p>홍익관광복지재단 02-3141-8500</p></div>`;
  }
  const td = (cls, body, span) => `<td class="${cls}"${span > 1 ? ` rowspan="${span}"` : ''}>${body}</td>`;
  // 기사별로 묶고, 같은 일을 가는 버스가 이어지면 시간·장소를 한 칸으로 합친 표 몸통. line = 버스마다 따로 보여 줄 칸
  function bodyHtml(units, sig, { unit, car, run, line = () => '' }) {
    let body = '', band = 0;
    for (let u = 0; u < units.length; u++) {
      // 같은 일을 가는 버스가 이어지면 시간·장소를 한 칸으로 합침
      let n = 1;
      if (units[u].runs.length === 1) while (units[u + n] && units[u + n].runs.length === 1 && sig(units[u + n].runs[0]) === sig(units[u].runs[0])) n++;
      const alt = band++ % 2 ? ' a' : '';
      for (let g = 0; g < n; g++) {
        const x = units[u + g], k = x.runs.length;
        x.runs.forEach((r, i) => {
          body += `<tr class="${!g && !i ? 'f' : ''}${alt}">`
            + (i ? '' : unit(x, u + g + 1, k))
            + (x.cars.length > 1 ? car(r.car || '-', 1, r) : i ? '' : car(x.cars[0] || '', k, x.runs.find(o => o.vtype) || r))
            + (g ? '' : run(r, k === 1 ? n : 1)) + line(r) + '</tr>';
        });
      }
      u += n - 1;
    }
    return body;
  }

  // ---------- ② 차고 운영팀용 한 장 (모든 내용) ----------
  function opsHtml(units, date, land, z, y, money) {
    const px = n => `${(n * z).toFixed(2)}px`, py = n => `${(n * y).toFixed(2)}px`, W = land ? 1122 : 793, ink = '#1C2540';
    const cols = land ? [3, 8, 8.4, 5.4, 15, 6, 15, money ? 9 : 0] : [3.6, 9, 7, 6.8, 15.2, 6.2, 15, money ? 10 : 0];
    const css = `.w{width:${W}px;padding:20px 24px 14px;background:#fff;color:#111;${FONT}}
      h1{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 9px;font-size:24px;line-height:1.3}h1 span{font-size:16px}
      table{width:100%;border-collapse:collapse;table-layout:fixed}th{background:${ink};color:#fff;font-size:${(14 * Math.min(z, 1)).toFixed(2)}px;padding:${px(4)} 0;font-weight:700;white-space:nowrap}
      td{border:1px solid #9AA2B5;padding:${px(3)} ${px(5)};text-align:center;font-size:${py(14)};line-height:1.3}
      .f td{border-top:2.2px solid ${ink}}.a td{background:#F3F5FA}.n{font-size:${px(12.5)};color:#555}.d{font-size:${px(17)};font-weight:800}.c{font-size:${px(17)};font-weight:700}
      .t{font-size:${px(18)};font-weight:800}.r{font-size:${py(16)};font-weight:700}.r i{font-style:normal;font-weight:400;color:#667}
      small{display:inline-block;margin:0 0 0 ${py(4)};font-size:${py(13)};font-weight:400;color:#222;white-space:nowrap}.m{text-align:left}.nb,.d{white-space:nowrap}.m b{font-weight:800}.no{color:#C5221F}
      p{margin:7px 0 0;font-size:12px;color:#555}`;
    // 출발지·출발 시간은 앞 칸에 있으니 나머지만 두 줄로: 130명 · 경유 합정역 8:00 · 도착 12:00 / 복귀 15:00 · 경유 18:00 · 도착 19:00
    // 올 때 경유지가 갈 때와 같으면 시간만. 상세 위치(건물 앞 등)는 기사 한 분씩 안내에 있음
    const nb = (label, time) => time ? `<span class="nb">${label} <b>${esc(tm(time))}</b></span>` : '', dot = '&nbsp;· ';
    const names = l => l.filter(s => /^r?wp/.test(s.key)).map(s => s.name).sort().join('|');
    const legText = (l, same) => {
      const start = l.find(s => s.key === 'ret'), end = l.find(s => /arrive$/.test(s.key)), via = l.filter(s => /^r?wp/.test(s.key));
      const list = same && via.every(s => s.time) ? via.map(s => `<b>${esc(tm(s.time))}</b>`) : via.map(s => nb(esc(s.name), s.time) || esc(s.name));
      return [start ? nb('복귀', start.time) || '복귀' : '', list.length ? `<span class="nb">경유 ${list[0]}</span>${list.slice(1).map(t => ', ' + t).join('')}` : '', end ? nb('도착', end.time) : ''].filter(Boolean).join(dot);
    };
    const detail = x => {
      const legs = x.legs.map(([, l], i) => legText(l, i > 0 && names(l) === names(x.legs[0][1])));
      const head = [x.people ? `${x.people}명` : '', esc(x.chair || ''), x.inc ? `<span class="nb">${esc(x.inc)}</span>` : ''];
      if (!x.legs.length) legs.push((x.full || []).filter(t => t !== x.period).map(esc).join(' · '));
      return [[...head, legs.shift()].filter(Boolean).join(dot), ...legs, x.own ? `<b>기사님께: ${esc(x.own)}</b>` : '', esc(x.note || '')].filter(Boolean).join('<br/>');
    };
    const run = (x, span) => td('t', esc(tm(x.time)) || '-', span) + td('r', `${esc(x.from)}${x.to ? ` <i>→</i> ${esc(x.to)}` : ''}`, span)
      + td('', `${esc(x.gubun)}${x.period ? `<small>${esc(x.period)}</small>` : ''}`, span)
      + td('', `<b>${esc(x.client)}</b>${x.manager ? `<small>${esc(x.manager)}</small>` : ''}${x.phone ? `<small>${esc(x.phone)}</small>` : ''}`, span) + td('m', detail(x), span);
    const body = bodyHtml(units, x => JSON.stringify([x.time, x.from, x.to, x.gubun, x.period, x.client, x.manager, x.phone, detail(x)]), {
      unit: (x, no, k) => td('n', no, k) + td('d', x.driver ? esc(x.driver) : '<span class="no">미정</span>', k),
      car: (car, k, r) => td('c', `${esc(car) || '<span class="no">미정</span>'}${r.vtype ? `<small>${esc(r.vtype)}</small>` : ''}`, k),
      run, line: x => money ? td('', `${esc(x.amount || '')}${x.pay ? `<small>${esc(x.pay)}</small>` : ''}`, 1) : '',
    });
    // 금액 칸은 버스마다 다르므로 합치지 않고 맨 오른쪽에 둠
    const w = [...cols.slice(0, 7), 100 - cols.reduce((a, b) => a + b, 0), cols[7]].filter(Boolean);
    const head = ['번호', '기사', '차량', '출발', '출발지 → 행선지', '구분', '업체 · 담당자', '비고', ...(money ? ['금액'] : [])];
    return `<style>${css}</style><div class="w"><h1>${md(date)} (${dow(date)}) 배차표 · 운영팀<span>버스 ${units.length}대 · 운행 ${units.reduce((a, u) => a + u.runs.length, 0)}건</span></h1><table><colgroup>${w.map(c => `<col style="width:${c}%"/>`).join('')}</colgroup>
      <tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${body}</table><p>홍익관광복지재단 02-3141-8500${money ? ' · 금액이 들어 있습니다. 기사님께 보내지 마세요.' : ''}</p></div>`;
  }
  // 한 장에 들어가는 가장 큰 글자를 찾음. 가로로 너무 작아지면 세로로
  function fitSheet(units, date, opt = {}) {
    const host = document.createElement('div'); host.style.cssText = 'all:initial;position:fixed;left:-9999px;top:0';
    const root = host.attachShadow({ mode: 'open' }); document.body.append(host);
    const best = land => {
      const H = land ? 793 : 1122;
      for (let z = opt.ops ? 1.08 : 1.2; z > .3; z -= .03) for (const k of opt.ops ? [1] : [1, .88, .76, .66]) {
        const html = sheetHtml(units, date, land, z, z * k, opt);
        root.innerHTML = `<div style="line-height:1.5;word-break:keep-all;overflow-wrap:break-word"><style>*{box-sizing:border-box}</style>${html}</div>`;
        const w = root.querySelector('.w');
        if (w.getBoundingClientRect().height <= H - 4) return { html, land, z, y: z * k, W: land ? 1122 : 793 };
      }
      return { html: sheetHtml(units, date, land, .33, .22, opt), land, z: .33, y: .22, W: land ? 1122 : 793 };
    };
    try { const a = best(true); if (!opt.ops && a.z >= .85) return a; const b = best(false); return (opt.ops ? b.y > a.y : b.y / b.W > a.y / a.W) ? b : a; } finally { host.remove(); }
  }

  // ---------- ③ 기사 한 분께 보내는 운행 안내 ----------
  function cardHtml(u, date) {
    const css = `.w{width:540px;background:#fff;color:#111;${FONT}}header{padding:22px 28px;background:#1C2540;color:#fff}header p{margin:0;font-size:22px}header b{display:block;margin-top:2px;font-size:36px;line-height:1.3}
      main{padding:4px 28px 26px}h2{margin:22px -28px 0;padding:10px 28px;background:#E3E8F6;font-size:22px;color:#1C2540}h3{margin:18px 0 2px;font-size:20px;color:#3B4FA3}
      .s{display:flex;gap:14px;padding:11px 0;border-bottom:1px solid #D5D9E4}.s time{flex:0 0 108px;font-size:32px;font-weight:800;line-height:1.2}.s div{flex:1;min-width:0}.s b{display:block;font-size:26px;line-height:1.35}.s small{display:block;margin-top:2px;font-size:20px;line-height:1.4;color:#333}.s small.ad{font-size:17px;color:#666}
      .tip{margin-top:16px;padding:14px 18px;border-radius:12px;background:#FFF3D6;font-size:23px;font-weight:700;line-height:1.45}.tel{margin-top:14px;padding:14px 18px;border-radius:12px;background:#EEF1F8;font-size:21px;line-height:1.45}.tel b{display:block;font-size:29px}
      footer{padding:0 28px 22px;font-size:16px;color:#666}`;
    const stop = (t, name, detail, address) => `<div class="s"><time>${esc(tm(t)) || '-'}</time><div><b>${esc(name)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}${address && address !== name ? `<small class="ad">${esc(address)}</small>` : ''}</div></div>`;
    const one = (x, n) => {
      const act = s => /wp/.test(s.key) ? '' : ' ' + s.act;
      const stops = x.legs.length
        ? x.legs.map(([t, list]) => (x.legs.length > 1 ? `<h3>${esc(t)}</h3>` : '') + list.map(s => stop(s.time, (s.name || '') + act(s), s.detail, s.address)).join('')).join('')
        : stop(x.time, x.from + (x.to ? ' 출발' : ''), '', '') + (x.to ? stop('', x.to + ' 도착', '', '').replace('<time>-</time>', '<time></time>') : '');
      const tips = [x.own, x.chair, ...(!x.own && !x.legs.length ? x.full || [] : [])].filter(Boolean);
      const who = [[x.client, x.manager].filter(Boolean).join(' '), x.people ? `${x.people}명` : ''].filter(Boolean).join(' · ');
      return `${u.runs.length > 1 ? `<h2>${n + 1}번째 운행${x.gubun ? ` · ${esc(x.gubun)}` : ''}${u.cars.length > 1 && x.car ? ` · 차량 ${esc(x.car)}` : ''}</h2>` : ''}${stops}
        ${tips.length ? `<div class="tip">${tips.map(esc).join('<br/>')}</div>` : ''}${who || x.phone || x.inc ? `<div class="tel">${esc(who)}${x.inc ? `${who ? '<br/>' : ''}${esc(x.inc)}` : ''}${x.phone ? `<b>${esc(x.phone)}</b>` : ''}</div>` : ''}`;
    };
    return `<style>${css}</style><div class="w"><header><p>${md(date)} (${dow(date)}) 운행 안내${u.runs.length > 1 ? ` · 운행 ${u.runs.length}건` : ''}</p><b>${u.driver ? esc(u.driver) + ' 기사님' : '기사 미정'}${u.cars.length === 1 ? ` · ${esc(u.cars[0])}` : ''}</b></header><main>${u.runs.map(one).join('')}</main><footer>홍익관광복지재단 02-3141-8500</footer></div>`;
  }

  // ---------- 보내기 전에 알려 줄 것 ----------
  function warnings(units) {
    const w = [], runs = units.flatMap(u => u.runs), name = u => u.driver || u.cars[0];
    const nd = units.filter(u => !u.driver).length, nc = units.filter(u => !u.cars.length).length;
    if (nd || nc) w.push([nd ? `기사 미정 ${nd}대` : '', nc ? `차량번호 미정 ${nc}대` : ''].filter(Boolean).join(' · '));
    units.filter(u => u.runs.length > 1).forEach(u => u.runs.forEach((x, i) => {
      const p = u.runs[i - 1];
      if (p && x.time && p.time && (x.time === p.time || (p.end && x.time < p.end))) w.push(`${name(u)}: ${tm(p.time)} 운행${p.end ? `(${tm(p.end)} 끝남)` : ''}과 ${tm(x.time)} 운행 시간이 겹칩니다`);
    }));
    const seen = {};
    units.forEach(u => u.runs.forEach(x => { if (!x.car || !x.time) return; const k = x.car + x.time; if (seen[k] && seen[k] !== u.key) w.push(`차량 ${x.car}이(가) ${tm(x.time)}에 두 기사에게 배정되어 있습니다`); seen[k] = u.key; }));
    const wish = new Set(runs.filter(x => x.wish).map(x => x.i)).size, stale = runs.filter(x => x.stale).length;
    if (wish) w.push(`운행 시간을 아직 확정하지 않은 배차 ${wish}건 — 손님 희망 시간으로 나갑니다`);
    if (stale) w.push(`견적과 시간·장소가 다른 배차 ${stale}건 — 경유지는 빠집니다. 필요하면 배차를 눌러 '기사님께 보일 말'에 적어 주세요`);
    return w;
  }

  // ---------- 화면 ----------
  const S = 2; let units = [], date = '', pick = '', shot = null, made = {}, done = new Set(), turn = 0, warn = [], money = false;   // 금액은 처음에 빼고, 켤 때만 넣음
  const OPS = '@ops', one = () => pick && pick !== OPS;   // one = 기사 한 분을 고른 상태
  const phone = () => matchMedia('(pointer: coarse)').matches;
  const box = $('drSend');
  const png = cv => new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('image')), 'image/png'));
  const title = () => pick === OPS ? '배차표 운영팀용' : pick ? `${(units.find(u => u.key === pick) || {}).driver || '기사 미정'} 기사님 운행 안내` : '배차표 기사님용';
  const fileName = () => `홍익관광복지재단 ${title()} ${date}`;

  async function open(first = '') {
    if (!D.rows().length) { toast('먼저 배차를 추가해 주세요.'); return; }
    date = D.date(); pick = first; made = {}; units = []; money = $('drMoney').querySelector('input').checked = false;
    $('drTitle').textContent = `${md(date)} (${dow(date)}) 배차표 보내기`;
    $('drPreview').innerHTML = '<p>만드는 중…</p>'; $('drList').innerHTML = ''; $('drWarn').hidden = true; acts(false);
    if (!box.open) box.showModal();
    const ok = await loadQuotes(D.rows());
    if (!ok) toast('견적의 경유지를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 열어 주세요.');
    units = unitsOf(D.rows(), date);
    warn = warnings(units);
    list(); show();
  }
  function list() {
    const mark = k => done.has(date + k) ? '<em>✓</em>' : '';
    const sum = u => u.runs.map(x => `${tm(x.time)} ${x.to || x.from}`.trim()).join(' / ');
    $('drList').innerHTML = `<button type="button" data-k="" class="${pick ? '' : 'on'}"><b>기사님용 한 장 ${mark('')}</b><small>짧고 크게 · 금액 없음</small></button>
      <button type="button" data-k="${OPS}" class="${pick === OPS ? 'on' : ''}"><b>차고 운영팀용 한 장 ${mark(OPS)}</b><small>${money ? '금액 있음' : '금액 없음'} · 버스 ${units.length}대</small></button><p>기사님 한 분씩</p>`
      + units.map(u => `<button type="button" data-k="${esc(u.key)}" class="${pick === u.key ? 'on' : ''}"><b>${esc(u.driver) || '기사 미정'}${u.cars.length ? ` · ${esc(u.cars.join(', '))}` : ''} ${mark(u.key)}</b><small>${esc(sum(u))}</small></button>`).join('');
  }
  function acts(on) {
    const p = phone(), list = p ? [['share', '카톡으로 보내기'], ['save', '이미지 저장']] : [['copy', '이미지 복사'], ['save', '이미지 저장'], ['print', '인쇄']];
    if (!one()) list.splice(2, 0, ['pdf', 'PDF 저장']);
    $('drMoney').hidden = pick !== OPS;
    $('drActs').innerHTML = list.map(([k, t], i) => `<button type="button" class="${i ? 'a-btn dp-big' : 'btn btn-primary'}" data-do="${k}"${on ? '' : ' disabled'}>${t}</button>`).join('');
    $('drHow').textContent = p ? '카톡으로 보내기를 누르면 받을 분을 고르는 창이 열립니다.' : '이미지 복사를 누른 뒤 카톡 대화창에서 Ctrl+V를 누르면 사진으로 들어갑니다.';
  }
  async function show() {
    const single = one(), me = ++turn, k = pick, key = k === OPS ? `${OPS}${money ? 1 : 0}` : k; acts(false);
    try {
      if (!made[key]) {
        const f = single ? { html: cardHtml(units.find(u => u.key === k), date), W: 540 } : fitSheet(units, date, k === OPS ? { ops: true, money } : {});
        const cv = await window.HRECEIPT.shot(f.html, f.W, S);
        made[key] = { cv, land: f.land, blob: await png(cv), small: single ? '' : k === OPS ? (f.y < .64 ? '내용이 많아 한 장으로는 글자가 작습니다. 카톡보다 PDF나 인쇄로 보시는 것이 좋습니다' : '') : 20 * f.z / f.W < .017 ? '버스가 많아 한 장으로는 글자가 작습니다. 기사님 한 분씩 보내는 운행 안내를 함께 쓰세요' : '' };
      }
      if (me !== turn) return;
      shot = made[key];
      const img = new Image(); img.alt = title(); img.className = single ? 'card' : ''; img.src = URL.createObjectURL(shot.blob);
      img.onload = () => URL.revokeObjectURL(img.src);
      const w = [...warn, shot.small].filter(Boolean);
      $('drWarn').hidden = !w.length; $('drWarn').innerHTML = w.map(x => `<li>${esc(x)}</li>`).join('');
      $('drPreview').replaceChildren(img); acts(true);
    } catch (e) { if (me === turn) $('drPreview').innerHTML = '<p>만들지 못했습니다. 창을 닫고 다시 눌러 주세요.</p>'; }
  }
  // A4 종이에 올리기 (인쇄·PDF)
  function paper() {
    if (one()) return window.HRECEIPT.onPaper(shot.cv, false, .72);
    return window.HRECEIPT.onPaper(shot.cv, shot.land, 1);
  }
  const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  const DO = {
    copy: async () => { await navigator.clipboard.write([new ClipboardItem({ 'image/png': shot.blob })]); return '복사했습니다. 카톡 대화창에서 Ctrl+V를 누르세요.'; },
    save: async () => {
      const f = new File([shot.blob], `${fileName()}.png`, { type: 'image/png' });
      if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return ''; }
      save(shot.blob, f.name); return '이미지를 저장했습니다.';
    },
    share: async () => {
      const f = new File([shot.blob], `${fileName()}.png`, { type: 'image/png' });
      if (!(navigator.canShare && navigator.canShare({ files: [f] }))) { save(shot.blob, f.name); return '이 휴대폰은 바로 보내기가 안 되어 이미지로 저장했습니다. 카톡에서 사진으로 보내 주세요.'; }
      await navigator.share({ files: [f] }); return '';
    },
    pdf: async () => { save(window.HRECEIPT.toPdf([paper()]), `${fileName()}.pdf`); return 'PDF를 저장했습니다.'; },
    print: async () => {
      const cv = paper(), i = new Image(); i.src = cv.toDataURL('image/png'); await i.decode();
      const p = $('drPrintSheet'); p.className = 'dr-print' + (cv.width > cv.height ? ' land' : ''); p.replaceChildren(i);
      document.body.classList.add('print-driver'); window.print(); return '';
    },
  };
  $('drActs').addEventListener('click', async e => {
    const b = e.target.closest('[data-do]'); if (!b || !shot) return;
    try {
      const msg = await DO[b.dataset.do](); done.add(date + pick); list();
      if (msg) $('drHow').textContent = msg;
    } catch (err) { if (err.name !== 'AbortError') $('drHow').textContent = b.dataset.do === 'copy' ? '복사하지 못했습니다. 이미지 저장을 눌러 주세요.' : '처리하지 못했습니다. 다시 눌러 주세요.'; }
  });
  $('drList').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; pick = b.dataset.k; list(); show(); });
  $('drClose').addEventListener('click', () => box.close());
  $('dpSend').addEventListener('click', () => open());
  $('drMoney').querySelector('input').addEventListener('change', e => { money = e.target.checked; list(); show(); });
  window.addEventListener('afterprint', () => document.body.classList.remove('print-driver'));

  // 배차 편집 창: 비워 두면 기사님께 무엇이 나가는지 미리 보여 줌
  A.driverTip = async (r, d) => {
    if (refOf(r) && !quotes[refOf(r)]) await loadQuotes([r]);
    const x = runsOf({ ...r, tip: '' }, 0, d).pop();
    return ((x && x.short) || []).join(' · ');
  };
})();
