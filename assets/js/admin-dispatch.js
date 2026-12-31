// 홍익관광 관리자 — 배차표
// 날짜별 한 장(dispatch_sheets.rows), 기사·장소·업체 자동완성 목록(dispatch_masters).
// 저장은 버전 확인(RPC dispatch_save_sheet) — 다른 곳에서 먼저 고쳤으면 최신 내용으로 다시 불러옴.
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const $ = id => document.getElementById(id);

  const FIELDS = ['driver', 'car', 'kind', 't1', 'commute', 't2', 'origin', 'dest', 'gubun', 'vtype', 's', 'd', 'j', 'period', 'client', 'manager', 'phone', 'amount', 'payday', 'paid', 'note', 'tip'];
  // 운행 종류를 안 골랐으면 내용으로 짐작 (대시보드 집계용)
  const guessKind = r => r.kind || (/하나개/.test((r.client || '') + (r.dest || '') + (r.commute || '')) ? '하나개' : (r.commute && !r.origin && !r.dest) ? '통근' : '전세');
  // 수고비·도로비·주차비: true = 포함, 'no' = 불포함, 그 밖 = 아직 안 정함 (엑셀·인쇄 양식의 수·도·주 칸)
  const INCL = [['s', '수고비'], ['d', '도로비'], ['j', '주차비']], inclWord = v => (v === 'no' ? '불포함' : v ? '포함' : '');
  const inclText = r => ['포함', '불포함'].map(w => { const l = INCL.filter(([k]) => inclWord(r[k]) === w).map(x => x[1]); return l.length ? `${l.join('·')} ${w}` : ''; }).filter(Boolean);
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayISO = () => iso(new Date());
  const dayLabel = s => { const d = new Date(s + 'T00:00:00'); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`; };
  const fmtTime = v => (v || '').replace(/^0(\d):/, '$1:');
  const digits = v => String(v || '').replace(/\D/g, '');
  const fmtMoney = v => { const t = String(v ?? '').trim(); if (!t) return ''; return /^[\d,]+$/.test(t) && digits(t) ? Number(digits(t)).toLocaleString('ko-KR') + '원' : t; };
  function fmtPhone(v) {
    const t = String(v ?? '').trim(), d = digits(t); if (!d) return t;
    if (/^01/.test(d) && d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
    if (/^01/.test(d) && d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    if (/^02/.test(d) && d.length === 10) return `02-${d.slice(2, 6)}-${d.slice(6)}`;
    if (/^02/.test(d) && d.length === 9) return `02-${d.slice(2, 5)}-${d.slice(5)}`;
    if (d.length === 8 && /^1[568]/.test(d)) return `${d.slice(0, 4)}-${d.slice(4)}`;
    if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
    return t;
  }
  // 결제일: 831 → 8/31, 20270105 → 2027. 1. 5 처럼 대충 쳐도 날짜로 정리
  function fmtPayday(str) {
    const s = String(str || '').trim(); if (!s) return '';
    const nums = s.match(/\d+/g); if (!nums) return s;
    const Y = +cur.slice(0, 4), M = +cur.slice(5, 7); let y, m, d;
    if (nums.length >= 3) { y = +nums[0]; m = +nums[1]; d = +nums[2]; if (nums[0].length <= 2) y = 2000 + y; }
    else if (nums.length === 2) { y = Y; m = +nums[0]; d = +nums[1]; }
    else { const g = nums[0];
      if (g.length >= 7) { y = +g.slice(0, 4); m = +g.slice(4, 6); d = +g.slice(6, 8); }
      else if (g.length === 6) { y = 2000 + +g.slice(0, 2); m = +g.slice(2, 4); d = +g.slice(4, 6); }
      else if (g.length === 4) { y = Y; m = +g.slice(0, 2); d = +g.slice(2, 4); }
      else if (g.length === 3) { y = Y; m = +g.slice(0, 1); d = +g.slice(1, 3); }
      else { y = Y; m = M; d = +g; } }
    if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return s;
    return y === Y ? `${m}/${d}` : `${y}. ${m}. ${d}`;
  }

  // ---------- 상태 ----------
  let cur = todayISO();
  const sheets = {};                 // { date: { rows, version } }
  let masters = { drivers: [], places: [], clients: [], version: 0 };
  let index = [];                    // [{ date, n }] 저장된 날짜 목록
  let editing = null;                // 편집 중인 줄 번호 (-1 = 새 줄)
  let insertAt = -1;                 // 새 줄을 넣을 자리 (-1 = 맨 아래)
  const rows = () => (sheets[cur] ? sheets[cur].rows : []);
  A.dispatch = { rows, date: () => cur, fmtPhone: v => fmtPhone(v), fmtMoney, guessKind, splitNote, inclText, go: d => go(d), fmtTime: v => fmtTime(v), local: () => sheets };   // 기사용 배차표(admin-drivers.js)가 씀

  // ---------- 서버 ----------
  async function loadMasters() {
    if (DEMO) { masters = { drivers: [{ name: '박재원', car: '2351' }, { name: '황영환', car: '2410' }], places: ['교하-세브란스', '마곡역-광화문'], clients: [{ name: '(예시) 한빛테크', manager: '김민지', phone: '010-1234-5678' }], version: 1 }; return; }
    const { data } = await sb.from('dispatch_masters').select('drivers,places,clients,version').eq('id', 1).maybeSingle();
    if (data) masters = { drivers: data.drivers || [], places: data.places || [], clients: data.clients || [], version: data.version };
  }
  async function loadIndex() {
    if (DEMO) { index = Object.keys(sheets).filter(d => sheets[d].rows.length).map(d => ({ date: d, n: sheets[d].rows.length })); return; }
    const { data } = await sb.from('dispatch_sheets').select('sheet_date,rows').order('sheet_date', { ascending: false }).limit(400);
    index = (data || []).map(r => ({ date: r.sheet_date, n: (r.rows || []).length })).filter(x => x.n);
  }
  async function loadSheet(date, force) {
    if (sheets[date] && !force) return;
    if (DEMO) { sheets[date] = sheets[date] || { rows: date === todayISO() ? demoRows() : [], version: 0 }; return; }
    const { data, error } = await sb.from('dispatch_sheets').select('rows,version').eq('sheet_date', date).maybeSingle();
    if (error) { toast('배차표를 불러오지 못했습니다: ' + error.message); return; }
    sheets[date] = { rows: data ? data.rows || [] : [], version: data ? data.version : 0 };
  }
  async function saveSheet(date) {
    const s = sheets[date];
    tag('저장 중…');
    if (DEMO) { s.version++; tag('미리보기 — 실제로 저장되지 않습니다'); await loadIndex(); renderJump(); return true; }
    const { data, error } = await sb.rpc('dispatch_save_sheet', { p_date: date, p_rows: s.rows, p_base: s.version || 0 });
    if (error) {
      if (String(error.message).includes('CONFLICT')) {
        await loadSheet(date, true); render();
        alert(`${dayLabel(date)} 배차표를 다른 곳에서 먼저 고쳤습니다.\n최신 내용으로 다시 불러왔으니, 방금 입력한 내용이 빠졌다면 한 번 더 입력해 주세요.`);
        tag('최신 내용으로 다시 불러왔습니다');
      } else { tag('저장 실패 — 인터넷 연결을 확인해 주세요', true); toast('저장 실패: ' + error.message); }
      return false;
    }
    s.version = data; tag('저장됨 ✓');
    loadIndex().then(renderJump);
    return true;
  }
  async function saveMasters() {
    if (DEMO) return;
    let r = await sb.rpc('dispatch_save_masters', { p_drivers: masters.drivers, p_places: masters.places, p_clients: masters.clients, p_base: masters.version });
    if (r.error && String(r.error.message).includes('CONFLICT')) {   // 다른 곳에서 목록이 바뀜 → 합쳐서 다시 저장
      const mine = masters; await loadMasters();
      mine.drivers.forEach(d => { if (!masters.drivers.find(x => x.name === d.name)) masters.drivers.push(d); });
      mine.clients.forEach(c => { if (!masters.clients.find(x => x.name === c.name)) masters.clients.push(c); });
      masters.places = [...new Set([...masters.places, ...mine.places])];
      r = await sb.rpc('dispatch_save_masters', { p_drivers: masters.drivers, p_places: masters.places, p_clients: masters.clients, p_base: masters.version });
    }
    if (!r.error) masters.version = r.data;
  }
  const tag = (t, bad) => { const el = $('dpSaved'); el.textContent = t; el.classList.toggle('bad', !!bad); };

  // ---------- 그리기 ----------
  function render() {
    $('dpDate').value = cur;
    $('dpDay').textContent = (A.dispatch.label && A.dispatch.label()) || dayLabel(cur) + (cur === todayISO() ? ' · 오늘' : '');
    if (A.dispatch.paint) A.dispatch.paint();   // 일주일·한 달 보기(admin-dispatch-view.js)
    const list = rows();
    $('dpCount').textContent = list.length ? `${list.length}건` : '';
    // 같은 기사가 하루에 여러 번 운행하면 몇 번째인지 표시
    const nth = (r, i) => { const all = list.filter(x => r.driver && x.driver === r.driver); return all.length > 1 ? `<small class="nth">${list.slice(0, i + 1).filter(x => x.driver === r.driver).length}번째 운행 (총 ${all.length}건)</small>` : ''; };
    $('dpRows').innerHTML = list.map((r, i) => `
      <tr data-i="${i}" class="${r.driver ? '' : 'need'}">
        <td class="no">${i + 1}<small class="kind k-${guessKind(r)}">${A.kindName(guessKind(r))}</small></td>
        <td><b>${esc(r.driver) || '<span class="todo">기사 미정</span>'}</b><small>${esc(r.car) || ''}</small>${nth(r, i)}</td>
        <td class="nowrap"><b>${esc(fmtTime(r.t2 || r.t1)) || '-'}</b>${r.t1 && r.t2 ? `<small>통근 ${esc(fmtTime(r.t1))}</small>` : ''}</td>
        <td>${r.commute ? `<small class="commute">${esc(r.commute)}</small>` : ''}<b>${esc(r.origin)}${r.dest ? ' → ' + esc(r.dest) : ''}</b></td>
        <td class="nowrap">${r.gubun ? `<span class="pill st-quoted">${esc(r.gubun)}</span>` : ''}${r.vtype ? ` <span class="pill vt-${r.vtype === '리프트' ? 'lift' : r.vtype === '우등' ? 'prem' : 'std'}">${esc(r.vtype)}</span>` : ''}${inclText(r).map(t => `<small>${t}</small>`).join('')}</td>
        <td><b>${esc(r.client)}</b><small>${esc([r.manager, fmtPhone(r.phone)].filter(Boolean).join(' · '))}</small></td>
        <td class="nowrap money"><b>${guessKind(r) === '하나개' && !r.amount ? '<span class="muted">예약 매출</span>' : esc(fmtMoney(r.amount))}</b>${r.amount ? (r.paid ? '<small class="paid-ok">입금 완료</small>' : `<small class="paid-no">${r.payday ? '결제 ' + esc(r.payday) : '미입금'}</small>`) : ''}</td>
        <td class="note">${r.tip ? `<b class="tip">🚍 ${esc(r.tip)}</b>` : ''}<div class="clamp" title="${esc(r.note || '')}">${esc(shortNote(r.note))}</div>${r.period ? `<small>기간 ${esc(r.period)}</small>` : ''}</td>
        <td class="nowrap acts">
          <button class="a-btn sm" data-act="up" ${i === 0 ? 'disabled' : ''} aria-label="위로">▲</button>
          <button class="a-btn sm" data-act="down" ${i === list.length - 1 ? 'disabled' : ''} aria-label="아래로">▼</button>
          <button class="a-btn sm" data-act="next">운행 추가</button>
          <button class="a-btn sm" data-act="dup">복제</button>
          <button class="a-btn sm danger" data-act="del">삭제</button>
        </td>
      </tr>`).join('');
    $('dpEmpty').hidden = list.length > 0;
    $('dpTableWrap').hidden = list.length === 0;
    renderLists();
  }
  function renderJump() {
    $('dpJump').innerHTML = '<option value="">📁 저장된 배차표 열기…</option>' +
      index.map(x => `<option value="${x.date}">${dayLabel(x.date)} — ${x.n}건</option>`).join('');
  }
  // 거래처 목록 + 배차표가 기억한 업체
  function clientList() { const m = new Map(); [...(A.clientOptions ? A.clientOptions() : []), ...masters.clients].forEach(c => { if (c && c.name && !m.has(c.name)) m.set(c.name, c); }); return [...m.values()]; }
  function renderLists() {
    const g = A.garage ? A.garage() : { vehicles: [], drivers: [] };
    const drv = [...g.drivers.filter(d => d.active).map(d => ({ name: d.name, car: (d.vehicle_short_no || '') + (d.emp_type === '예비' ? ' 예비기사' : '') })), ...masters.drivers.filter(d => !g.drivers.some(x => x.name === d.name))];
    $('dl-dp-drivers').innerHTML = drv.map(d => `<option value="${esc(d.name)}">${esc(d.car || '')}</option>`).join('');
    $('dl-dp-cars').innerHTML = g.vehicles.filter(v => v.active).map(v => `<option value="${esc(v.short_no)}">${esc(v.vtype)} ${v.seats ? v.seats + '석' : ''}</option>`).join('');
    $('dl-dp-places').innerHTML = masters.places.map(p => `<option value="${esc(p)}"></option>`).join('');
    $('dl-dp-clients').innerHTML = clientList().map(c => `<option value="${esc(c.name)}">${esc([c.manager, c.phone].filter(Boolean).join(' '))}</option>`).join('');
  }
  // 견적에서 배차할 때 자동으로 적힌 말(… · 견적 Q번호)과 사무실이 직접 쓴 말을 나눔
  const AUTO = /^(\d+명|비장애인 \d+명|장애인 \d+명|휠체어 \d+명|전동 휠체어 \d+대|안내견 \d+마리|[월화수목금토일]+( 왕복| 편도)?|경유 .+|복귀 경유 .+|(목적지|복귀) (늦어도 )?\d\d:\d\d( 도착(\(희망\))?)?|복귀 도착 .+|📌 .+)$/;
  function splitNote(note) {
    const all = String(note || '').trim(), m = /(^|\s·\s)견적 (?:Q\d{6}-\d+|\S+-\d{4}-\d{4}(?:-\d+)?)/.exec(all);
    if (!m) return { auto: [], own: all };
    const head = all.slice(0, m.index).split(' · ').map(t => t.trim()).filter(Boolean), tail = all.slice(m.index + m[0].length).replace(/^[\s·]+/, '');
    return { auto: head.filter(t => AUTO.test(t)), own: [...head.filter(t => !AUTO.test(t)), tail].filter(Boolean).join(' · ') };
  }
  // 화면의 비고 칸: 직접 쓴 말 먼저, 그다음 인원·경유·시간. 상세 위치(📌)는 줄을 눌러야 보임
  const shortNote = note => { const n = splitNote(note); return [n.own, ...n.auto.filter(t => !t.startsWith('📌'))].filter(Boolean).join(' · '); };
  const HEAD = ['연번', '차량번호', '시간', '출근/퇴근', '시간', '출발지', '행선지', '구분', '차종', '수', '도', '주', '기간', '업체', '담당자', '연락처', '금액', '결제일', '비고'];
  // (운행 종류·입금 여부는 화면과 대시보드용 — 인쇄 양식은 엑셀과 같게 유지)
  const cells = (r, i) => [r.driver || i + 1, r.car, fmtTime(r.t1), r.commute, fmtTime(r.t2), r.origin, r.dest, r.gubun, r.vtype,
    inclWord(r.s), inclWord(r.d), inclWord(r.j), r.period, r.client, r.manager, fmtPhone(r.phone), fmtMoney(r.amount), r.payday, r.note];

  // ---------- 날짜 이동 ----------
  async function go(date) { cur = date; await loadSheet(cur); render(); }
  const shift = n => { const d = new Date(cur + 'T00:00:00'); d.setDate(d.getDate() + n); go(iso(d)); };

  // ---------- 편집 창 ----------
  const chipGroup = (name, opts, val) => `<div class="dp-chips" data-group="${name}">${opts.map(o => `<button type="button" class="dp-chip${val === o ? ' on' : ''}" data-val="${o}">${o}</button>`).join('')}</div>`;
  let times = {};                    // 시간 입력칸 { t1, t2 }
  // 세부 종류: 안 고르면 업체 이름과 구간으로 자동
  const subChips = r => { const k = r.kind || '전세', auto = A.subOf({ ...r, sub: '' }, k, A.findClient ? A.findClient(r) : null, false), list = A.SUBS[k] || [];
    return `<div class="dp-lab">세부 종류 <small>안 고르면 자동으로 나뉩니다${auto && auto !== '미분류' ? ` (지금은 <b>${esc(auto)}</b>)` : ''}</small><div class="dp-chips dp-subs" data-group="sub">${list.map(x => `<button type="button" class="dp-chip${r.sub === x ? ' on' : ''}" data-val="${x}">${x}</button>`).join('')}</div></div>`; };
  const redoSubs = () => { const on = g => { const b = $('dpeBody').querySelector(`[data-group="${g}"] .dp-chip.on`); return b ? b.dataset.val : ''; }, v = k => ($('dpe_' + k) || {}).value || ''; $('dpeSubs').innerHTML = subChips({ kind: on('kind') || '전세', sub: on('sub'), client: v('client'), origin: v('origin'), dest: v('dest'), commute: v('commute'), note: v('note'), period: v('period') }); };
  function openEditor(i, pre, at = -1) {
    editing = i; insertAt = at;
    const r = i >= 0 ? { ...rows()[i] } : Object.assign(Object.fromEntries(FIELDS.map(f => [f, ['s', 'd', 'j', 'paid'].includes(f) ? false : ''])), pre || {});
    if (i >= 0 && !r.kind) r.kind = guessKind(r);
    $('dpeTitle').textContent = i >= 0 ? `${i + 1}번 배차 고치기` : at >= 0 ? `${r.driver || r.car || ''} 다음 운행 추가` : '새 배차 추가';
    $('dpeSub').textContent = dayLabel(cur);
    const inp = (f, ph, extra = '') => `<input id="dpe_${f}" value="${esc(r[f] || '')}" placeholder="${ph}" ${extra} />`;
    const timeBox = (f, label) => `<div class="dp-lab dp-time">${label}<div class="q-time"><input type="hidden" id="dpe_${f}" /></div><p class="dt-err" hidden></p></div>`;
    $('dpeBody').innerHTML = `
      <fieldset class="dp-set"><legend>운행 종류</legend>
        <div class="dp-chips dp-kinds" data-group="kind">${A.KINDS.map(([k, n]) => `<button type="button" class="dp-chip${(r.kind || '전세') === k ? ' on' : ''}" data-val="${k}">${n}</button>`).join('')}</div>
        <div id="dpeSubs">${subChips(r)}</div>
        <p class="e-hint">하나개 셔틀을 운행하는 버스는 "하나개 셔틀"을 고르면 그날 하나개 예약 매출이 이 버스 실적으로 잡힙니다(금액 칸은 비워 두세요).</p>
      </fieldset>
      <fieldset class="dp-set"><legend>① 기사 · 차량</legend>
        <div class="dp-two">
          <label>기사 이름${inp('driver', '이름', 'list="dl-dp-drivers" autocomplete="off"')}</label>
          <label>차량번호${inp('car', '예: 2351', 'inputmode="numeric" list="dl-dp-cars" autocomplete="off"')}</label>
        </div>
      </fieldset>
      <fieldset class="dp-set"><legend>② 출근·퇴근 노선 <small>(통근 운행이 있을 때)</small></legend>
        ${timeBox('t1', '시간')}
        <label>노선${inp('commute', '예: 교하-세브란스', 'list="dl-dp-places" autocomplete="off"')}</label>
      </fieldset>
      <fieldset class="dp-set"><legend>③ 전세 운행</legend>
        ${timeBox('t2', '출발 시간')}
        <div class="dp-two">
          <label>출발지${inp('origin', '출발지', 'list="dl-dp-places" autocomplete="off"')}</label>
          <label>행선지${inp('dest', '행선지', 'list="dl-dp-places" autocomplete="off"')}</label>
        </div>
        <div class="dp-two">
          <div class="dp-lab">구분${chipGroup('gubun', ['왕복', '편도'], r.gubun)}</div>
          <div class="dp-lab">차종${chipGroup('vtype', ['일반', '우등', '리프트'], r.vtype)}</div>
        </div>
        <div class="dp-lab">금액에 포함되나요? <small>안 정했으면 비워 두세요. 다시 누르면 선택이 풀립니다.</small>
          <div class="dp-incl">${INCL.map(([k, l]) => `<div role="group" aria-label="${l}"><b>${l}</b>${chipGroup(k, ['포함', '불포함'], inclWord(r[k]))}</div>`).join('')}</div>
        </div>
        <label>기간${inp('period', '당일 / 1박2일', 'list="dl-dp-period"')}</label>
      </fieldset>
      <fieldset class="dp-set"><legend>④ 업체 · 금액</legend>
        <div class="dp-two">
          <label>업체${inp('client', '업체(거래처) 이름', 'list="dl-dp-clients" autocomplete="off"')}</label>
          <label>업체 담당자${inp('manager', '담당자 이름')}</label>
        </div>
        <div class="dp-two">
          <label>연락처${inp('phone', '010-0000-0000', 'inputmode="tel"')}</label>
          <label>금액${inp('amount', '숫자만 (예: 500000) 또는 협의', 'inputmode="numeric"')}</label>
        </div>
        <div class="dp-two">
          <label>결제일${inp('payday', '예: 831 → 8/31', 'inputmode="numeric"')}</label>
          <label>사무실 비고 <small>기사님께 안 보입니다</small>${inp('note', '메모')}</label>
        </div>
        <div class="dp-chips multi"><button type="button" class="dp-chip paid-chip${r.paid ? ' on' : ''}" data-flag="paid">💰 입금 완료</button></div>
      </fieldset>
      <fieldset class="dp-set"><legend>⑤ 기사님께 보일 말 <small>(짧게)</small></legend>
        ${inp('tip', '예: 정문 앞에서 대기', 'maxlength="60" aria-label="기사님께 보일 말"')}
        <p class="e-hint" id="dpeTipHint">기사님 배차표의 '꼭 볼 것' 칸에 나옵니다.</p>
      </fieldset>
      ${r.ref ? `<p class="e-hint">${/^D-/.test(r.ref) ? '견적서' : `견적 ${esc(r.ref)}`}에서 자동으로 들어온 배차입니다.</p>` : ''}
      ${i >= 0 ? '<button type="button" class="d-delete" id="dpeDelete">이 배차 삭제</button>' : ''}`;
    times = {};
    ['t1', 't2'].forEach(f => {
      const lab = $('dpe_' + f).closest('.dp-time'), err = lab.querySelector('.dt-err');
      times[f] = window.HTIME.mount(lab.querySelector('.q-time'), { onError: (h, msg) => { err.textContent = msg; err.hidden = !msg; } });
      times[f].h.setAttribute('aria-label', f === 't1' ? '출근·퇴근 시' : '출발 시');
      if (r[f]) times[f].set(r[f]);
    });
    if (A.driverTip) A.driverTip(r, cur).then(t => { if (t && editing === i && $('dpeTipHint')) $('dpeTipHint').innerHTML = `비워 두면 견적 내용으로 자동으로 들어갑니다: <b>${esc(t)}</b>`; });
    $('dpEditor').hidden = false; document.body.style.overflow = 'hidden';
    if (i < 0) setTimeout(() => (at >= 0 ? times.t2.h : $('dpe_driver')).focus(), 60);
  }
  function closeEditor() { $('dpEditor').hidden = true; document.body.style.overflow = ''; editing = null; }
  document.querySelectorAll('[data-dpclose]').forEach(el => el.addEventListener('click', closeEditor));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dpEditor').hidden) closeEditor(); });

  // 편집 창 안 동작: 칩 선택, 자동 채움, 형식 정리
  $('dpeBody').addEventListener('click', async e => {
    const chip = e.target.closest('.dp-chip');
    if (chip) {
      if (chip.dataset.flag) chip.classList.toggle('on');
      else { const was = chip.classList.contains('on'); chip.parentElement.querySelectorAll('.dp-chip').forEach(c => c.classList.remove('on')); if (!was) chip.classList.add('on'); if (chip.parentElement.dataset.group === 'kind') redoSubs(); }
      return;
    }
    if (e.target.id === 'dpeDelete') {
      await removeRow(editing);
    }
  });
  $('dpeBody').addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'dpe_driver') {
      const name = e.target.value.trim(), g = A.garage ? A.garage() : { drivers: [] };
      const gd = g.drivers.find(x => x.name === name), d = masters.drivers.find(x => x.name === name);
      const car = (gd && gd.vehicle_short_no) || (d && d.car);
      if (car && !$('dpe_car').value) $('dpe_car').value = car;
      if (car) autoVtype(car);
    }
    if (id === 'dpe_car') autoVtype(e.target.value.trim());
    if (id === 'dpe_client') { const c = clientList().find(x => x.name === e.target.value.trim());
      if (c) { if (c.manager && !$('dpe_manager').value) $('dpe_manager').value = c.manager; if (c.phone && !$('dpe_phone').value) $('dpe_phone').value = fmtPhone(c.phone); } }
    if (['dpe_client', 'dpe_origin', 'dpe_dest', 'dpe_commute', 'dpe_period'].includes(id)) redoSubs();
    if (id === 'dpe_phone') e.target.value = fmtPhone(e.target.value);
    if (id === 'dpe_payday') e.target.value = fmtPayday(e.target.value);
    if (id === 'dpe_amount') { const t = e.target.value.trim(); if (/^[\d,]+$/.test(t) && digits(t)) e.target.value = Number(digits(t)).toLocaleString('ko-KR'); }
  });

  // 업체·담당자·전화: 초성으로 찾고, 고르면 세 칸이 함께 채워짐
  const people = f => el => A.peopleOptions(f, f === 'name' ? '' : $('dpe_client').value, masters.clients, p => { const was = $('dpe_client').value.trim(), other = was && A.clientKey(was) !== A.clientKey(p.name); $('dpe_client').value = p.name; ['manager', 'phone'].forEach(k => { if (p[k] || other) $('dpe_' + k).value = p[k] || ''; }); redoSubs(); }, el);
  if (A.peopleOptions) [['#dpe_client', 'name'], ['#dpe_manager', 'manager'], ['#dpe_phone', 'phone']].forEach(([s, f]) => HFIND.use(s, people(f)));
  else document.addEventListener('DOMContentLoaded', () => [['#dpe_client', 'name'], ['#dpe_manager', 'manager'], ['#dpe_phone', 'phone']].forEach(([s, f]) => HFIND.use(s, people(f))));

  // 등록된 버스면 차종 자동 선택
  function autoVtype(car) {
    const g = A.garage ? A.garage() : { vehicles: [] };
    const v = g.vehicles.find(x => x.short_no === String(car).replace(/\D/g, '').slice(-4));
    if (!v) return;
    const want = v.vtype === '리무진' ? '우등' : v.vtype;
    const box = $('dpeBody').querySelector('[data-group="vtype"]');
    if (box && !box.querySelector('.dp-chip.on')) box.querySelectorAll('.dp-chip').forEach(c => c.classList.toggle('on', c.dataset.val === want));
  }

  $('dpEditorForm').addEventListener('submit', async e => {
    e.preventDefault();
    const bad = Object.values(times).find(t => t.check());
    if (bad) { bad.h.focus(); bad.box.scrollIntoView({ block: 'center' }); return; }
    const v = f => $('dpe_' + f).value.trim();
    const pick = g => { const on = $('dpeBody').querySelector(`[data-group="${g}"] .dp-chip.on`); return on ? on.dataset.val : ''; };
    const flag = k => !!$('dpeBody').querySelector(`[data-flag="${k}"].on`);
    const old = editing >= 0 ? rows()[editing] : {};
    const r = { driver: v('driver'), car: v('car'), t1: times.t1.value, commute: v('commute'), t2: times.t2.value, origin: v('origin'), dest: v('dest'),
      kind: pick('kind') || '전세', gubun: pick('gubun'), vtype: pick('vtype'), ...Object.fromEntries(INCL.map(([k]) => [k, { 포함: true, 불포함: 'no' }[pick(k)] || false])), period: v('period'), paid: flag('paid'),
      client: v('client'), manager: v('manager'), phone: fmtPhone(v('phone')), amount: v('amount'), payday: fmtPayday(v('payday')), note: v('note'), tip: v('tip') };
    if (pick('sub')) r.sub = pick('sub');
    if (old.ref) r.ref = old.ref;
    if (old.src) r.src = old.src;
    // 거래처에 연결 (같은 업체면 그대로, 바뀌었으면 찾거나 새로 만듦)
    if (r.client) { r.cid = old.cid && old.client === r.client ? old.cid : (A.ensureClient ? (await A.ensureClient(r.client, r.manager, r.phone)) || '' : ''); }
    if (!FIELDS.some(f => f !== 'kind' && r[f])) { toast('내용을 하나 이상 입력해 주세요.'); return; }
    if (!sheets[cur]) sheets[cur] = { rows: [], version: 0 };
    if (editing >= 0) rows()[editing] = r; else rows().splice(insertAt >= 0 ? insertAt : rows().length, 0, r);
    learn(r);
    closeEditor(); render();
    if (await saveSheet(cur)) saveMasters();
  });
  // 자주 쓰는 기사·장소·업체 자동 기억
  function learn(r) {
    if (r.driver) { const d = masters.drivers.find(x => x.name === r.driver); if (!d) masters.drivers.push({ name: r.driver, car: r.car }); else if (r.car) d.car = r.car; }
    [r.commute, r.origin, r.dest].forEach(p => { if (p && !masters.places.includes(p)) masters.places.push(p); });
    if (r.client) { const c = masters.clients.find(x => x.name === r.client);
      if (!c) masters.clients.push({ name: r.client, manager: r.manager, phone: r.phone });
      else { if (r.manager) c.manager = r.manager; if (r.phone) c.phone = r.phone; } }
  }

  // ---------- 삭제 ----------
  // 같은 견적에서 여러 대가 들어온 줄이면 '이 줄만 / 모두' 를 고르게 함
  function askDelete(i, same) {
    const r = rows()[i], box = $('dpDelAsk'), what = [r.origin, r.dest].filter(Boolean).join(' → ') || r.commute || r.client || '내용 없음';
    box.innerHTML = `<b>${i + 1}번 배차를 삭제할까요?</b><p>${esc([fmtTime(r.t2 || r.t1), what, r.driver || '기사 미정'].filter(Boolean).join(' · '))}<br>삭제하면 되돌릴 수 없습니다.</p>
      <div><button type="button" class="btn dp-del-yes" value="one">${same > 1 ? '이 줄만 삭제' : '삭제'}</button>${same > 1 ? `<button type="button" class="btn dp-del-yes" value="all">같은 견적 ${same}줄 모두 삭제</button>` : ''}<button type="button" class="a-btn" value="">취소</button></div>`;
    box.returnValue = '';
    return new Promise(ok => {
      box.onclick = e => { const b = e.target.closest('button'); if (b) box.close(b.value); };
      box.onclose = () => ok(box.returnValue);
      box.showModal(); box.querySelector('[value=""]').focus();
    });
  }
  async function removeRow(i) {
    const date = cur, r = rows()[i], ref = r.ref, same = ref ? rows().filter(x => x.ref === ref).length : 1;
    const how = await askDelete(i, same);
    if (!how || cur !== date) return;
    // 묻는 동안 목록이 바뀌었으면(다시 불러옴) 엉뚱한 줄을 지우지 않게 멈춤
    const list = rows(), at = list.indexOf(r);
    if (at < 0) { toast('배차표가 바뀌었습니다. 다시 눌러 주세요.'); return; }
    if (how === 'all') sheets[date].rows = list.filter(x => x.ref !== ref); else list.splice(at, 1);
    if (!$('dpEditor').hidden) closeEditor();
    render();
    if (!await saveSheet(date)) return;
    toast(how === 'all' ? `배차 ${same}줄을 삭제했습니다.` : '배차를 삭제했습니다.');
    if (ref && !DEMO) await freeQuote(ref);
  }
  // 그 견적의 배차가 어느 날짜에도 안 남았으면, 견적 문의에서 다시 배차표에 추가할 수 있게 풀어 줌
  async function freeQuote(ref) {
    const { data, error } = await sb.from('dispatch_sheets').select('sheet_date').contains('rows', JSON.stringify([{ ref }])).limit(1);
    if (error || data.length) return;
    if (/^D-/.test(ref)) {   // 견적서에서 바로 넣은 배차
      const b = await sb.from('biz_documents').update({ dispatched_at: null, dispatch_ref: null, dispatch_days: null }).eq('dispatch_ref', ref).select('quote_id'); if (b.error) return;
      const q = (b.data[0] || {}).quote_id; if (q) await sb.from('quote_requests').update({ dispatched_at: null }).eq('id', q);
      toast('이 견적서의 배차를 모두 삭제했습니다. 견적서에서 다시 배차표에 넣을 수 있습니다.'); document.dispatchEvent(new CustomEvent('admin:quotes-changed')); return;
    }
    const r = await sb.from('quote_requests').update({ dispatched_at: null }).eq('ref_code', ref);
    if (r.error) return;
    toast('이 견적의 배차를 모두 삭제했습니다. 견적 문의에서 다시 배차표에 추가할 수 있습니다.');
    document.dispatchEvent(new CustomEvent('admin:quotes-changed'));
  }

  // ---------- 목록 동작 ----------
  $('dpRows').addEventListener('click', async e => {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const i = +tr.dataset.i, b = e.target.closest('[data-act]'), list = rows();
    if (!b) return openEditor(i);
    if (b.dataset.act === 'del') return removeRow(i);
    if (b.dataset.act === 'up' && i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
    else if (b.dataset.act === 'down' && i < list.length - 1) [list[i + 1], list[i]] = [list[i], list[i + 1]];
    // 같은 버스의 다음 운행: 기사·차량만 채운 새 줄을, 그 기사의 마지막 운행 바로 아래에
    else if (b.dataset.act === 'next') { let at = i; list.forEach((x, n) => { if (x.driver && x.driver === list[i].driver && n > at) at = n; }); return openEditor(-1, { driver: list[i].driver, car: list[i].car, vtype: list[i].vtype }, at + 1); }
    // 복제·불러온 줄은 견적과 끊되(ref), 경유지를 찾을 수 있게 출처(src)만 남김
    else if (b.dataset.act === 'dup') { const c = JSON.parse(JSON.stringify(list[i])); if (c.ref) c.src = c.ref; delete c.ref; list.splice(i + 1, 0, c); }
    render(); await saveSheet(cur);
  });
  $('dpAdd').addEventListener('click', () => openEditor(-1));
  $('dpAdd2').addEventListener('click', () => openEditor(-1));
  $('dpPrev').addEventListener('click', () => (A.dispatch.step ? A.dispatch.step(-1) : shift(-1)));
  $('dpNext').addEventListener('click', () => (A.dispatch.step ? A.dispatch.step(1) : shift(1)));
  $('dpToday').addEventListener('click', () => go(todayISO()));
  $('dpDate').addEventListener('change', e => go(e.target.value || todayISO()));
  $('dpJump').addEventListener('change', e => { if (e.target.value) { if (A.dispatch.day) A.dispatch.day(); go(e.target.value); e.target.value = ''; } });

  // 최근 배차표 불러오기 (매일 비슷한 통근 노선을 다시 쓰기)
  $('dpRecent').addEventListener('click', async () => {
    const src = index.find(x => x.date < cur);   // 이 날짜보다 앞선 가장 가까운 배차표 (미리 넣어 둔 미래 배차는 가져오지 않음)
    if (!src) { alert('이 날짜보다 앞선 배차표가 없습니다.'); return; }
    if (rows().length && !confirm(`지금 ${dayLabel(cur)} 배차표에 ${dayLabel(src.date)} 내용을 아래에 이어 붙일까요?`)) return;
    await loadSheet(src.date);
    const copy = JSON.parse(JSON.stringify(sheets[src.date].rows)).map(r => { if (r.ref) r.src = r.ref; delete r.ref; r.amount = r.amount || ''; r.payday = ''; return r; });
    if (!sheets[cur]) sheets[cur] = { rows: [], version: 0 };
    sheets[cur].rows.push(...copy);
    render(); await saveSheet(cur);
    toast(`${dayLabel(src.date)} 배차 ${copy.length}건을 불러왔습니다.`);
  });
  $('dpExcel').addEventListener('click', () => {
    if (!rows().length) { alert('먼저 배차 내용을 입력하세요.'); return; }
    const title = `${dayLabel(cur).replace(/ \((.)\)/, ' ($1요일)')} 배차표`;
    const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><style>td,th{border:1px solid #999;padding:4px 6px;text-align:center;mso-number-format:"\\@";}</style></head><body><table>
      <tr><td colspan="${HEAD.length}" style="font-size:16px;font-weight:bold;border:none;">${esc(title)}</td></tr>
      <tr>${HEAD.map(h => `<th>${h}</th>`).join('')}</tr>
      ${rows().map((r, i) => `<tr>${cells(r, i).map(c => `<td>${esc(c || '')}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel' }));
    a.download = `배차표_${cur}.xls`; document.body.appendChild(a); a.click(); a.remove();
  });

  // 견적 화면에서 '배차표 열기'를 누르면 그 날짜로
  A.dispatchDate = d => { if (d) cur = d; if (A.dispatch.day) A.dispatch.day(); };
  // 거래처 프로필에서 '배차 추가': 오늘 배차표에 업체가 채워진 새 줄
  let pendingClient = null;
  A.newDispatchForClient = c => { pendingClient = c; if (A.dispatch.day) A.dispatch.day(); A.openTab('dispatch'); };
  function openPending() { if (!pendingClient) return; const c = pendingClient; pendingClient = null; openEditor(-1, { client: c.name, manager: c.manager || '', phone: c.phone || '' }); }

  // ---------- 시작 · 실시간 ----------
  let started = false;
  document.addEventListener('admin:tab', async e => {
    if (e.detail !== 'dispatch') return;
    if (started) { await loadSheet(cur, true); render(); openPending(); return; }   // 탭을 다시 열면 최신 내용으로
    started = true;
    tag('불러오는 중…');
    await Promise.all([loadMasters(), loadSheet(cur), A.loadGarage ? A.loadGarage() : null, A.ensureClientOptions ? A.ensureClientOptions() : null]);
    await loadIndex();
    render(); renderJump(); tag(DEMO ? '미리보기 — 실제로 저장되지 않습니다' : '저장됨 ✓');
    openPending();
    if (DEMO) return;
    sb.channel('admin-dispatch').on('postgres_changes', { event: '*', schema: 'public', table: 'dispatch_sheets' }, p => {
      const r = p.new; if (!r || !r.sheet_date) return;
      const s = sheets[r.sheet_date];
      if (s && s.version >= r.version) return;
      sheets[r.sheet_date] = { rows: r.rows || [], version: r.version };
      loadIndex().then(renderJump);
      if (r.sheet_date !== cur && A.dispatch.paint) A.dispatch.paint();
      if (r.sheet_date === cur && $('dpEditor').hidden) { render(); tag('다른 곳에서 고친 내용을 불러왔습니다 ✓'); }
    }).subscribe();
  });

  function demoRows() {
    return [
      { driver: '박재원', car: '2351', t1: '06:40', commute: '교하-세브란스', t2: '09:30', origin: '서울 강남구 본사', dest: '강원 평창 리조트', gubun: '왕복', vtype: '우등', s: true, d: true, j: false, period: '1박2일', client: '(예시) 한빛테크', manager: '김민지', phone: '010-1234-5678', amount: '1,200,000', payday: '10/31', note: '86명 · 2호차' },
      { driver: '', car: '', t1: '09:30', commute: '', t2: '', origin: '마포구 장애인복지관', dest: '인천 을왕리', gubun: '왕복', vtype: '리프트', s: false, d: false, j: false, period: '', client: '(예시) 마포복지관', manager: '이정훈', phone: '02-3123-4567', amount: '', payday: '', note: '24명 · 휠체어 5명 · 견적 Q260930-5531', ref: 'Q260930-5531' },
    ];
  }
})();
