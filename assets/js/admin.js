// 홍익관광 관리자 — 견적 문의 관리
(function () {
  const sb = window.HONGIK_SB;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STATUS = { new: '신규', contacted: '연락함', quoted: '견적 발송', won: '계약', lost: '무산' };
  // 로컬 미리보기 전용: ?demo 로 열면 로그인 없이 예시 데이터로 화면 확인
  const DEMO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('demo');

  let quotes = [];
  let filter = 'all';
  let current = null;
  let knownIds = new Set();

  // ---------- 공통 ----------
  const fmtPhone = v => {
    const d = String(v || '').replace(/\D/g, '');
    if (d.startsWith('02')) return d.replace(/^(02)(\d{3,4})(\d{4})$/, '$1-$2-$3');
    return d.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
  };
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const fmtDate = s => {
    if (!s) return '-';
    const d = new Date(s + 'T00:00:00');
    const y = d.getFullYear() !== new Date().getFullYear() ? `${String(d.getFullYear()).slice(2)}.` : '';
    return `${y}${d.getMonth() + 1}/${d.getDate()}(${DOW[d.getDay()]})`;
  };
  const fmtDay = q => fmtDate(q.depart_date)
    + (q.return_date && q.return_date !== q.depart_date ? ` ~ ${fmtDate(q.return_date)}` : '');
  const fmtWhen = q => fmtDay(q)
    + (q.depart_time ? ` ${q.depart_time}` : '');
  // 출발지 → 경유지 → 목적지 (주소·시간 포함, 2026-10 이후 문의)
  const stopTxt = (s, fallback, timeLabel) => {
    if (!s) return fallback || '';
    const name = s.name || fallback || '';
    return [name, s.address && s.address !== name ? s.address : '', s.detail ? `📌 상세 위치: ${s.detail}` : '', s.time ? `${timeLabel} ${s.time}${s.fixed ? ' ❗꼭 지켜야 함' : ''}` : '', s.by ? `늦어도 ${s.by}까지 도착` : ''].filter(Boolean).join('\n');
  };
  const routeRows = q => {
    const r = q.route || {};
    const wps = Array.isArray(r.waypoints) ? r.waypoints : [];
    const rwps = Array.isArray(r.return_waypoints) ? r.return_waypoints : [];
    const stops = list => list.map((w, i) => `${i + 1}. ` + stopTxt(w, '', '출발').replace(/\n/g, ' · ')).join('\n');
    return [
      ['운행 요일', r.regular ? `${r.regular.days || '-'} · 하루 ${r.regular.mode || ''}` : ''],
      ['출발지', stopTxt(r.origin, q.origin, '출발')],
      ['경유지', wps.length ? stops(wps) : q.waypoints],
      ['목적지', stopTxt(r.destination ? { ...r.destination, time: '', by: r.arrive_by } : null, q.destination, '')],
      ['돌아오는 편', q.return_time ? `목적지에서 ${q.return_time} 출발` : ''],
      ['돌아오는 경유지', rwps.length ? stops(rwps) : ''],
      ['돌아오는 편 도착지', r.return_destination || r.return_arrive_by ? stopTxt({ ...(r.return_destination || { name: q.origin }), by: r.return_arrive_by }, r.return_destination_text, '') : ''],
    ];
  };
  const fmtCreated = s => {
    const d = new Date(s), now = new Date();
    const hm = d.toTimeString().slice(0, 5);
    if (d.toDateString() === now.toDateString()) return `오늘 ${hm}`;
    return `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
  };
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
  }
  function flash(el, msg, ok) {
    el.textContent = msg; el.className = 'a-msg ' + (ok ? 'ok' : 'err'); el.hidden = false;
    setTimeout(() => { el.hidden = true; }, 3000);
  }
  // 다른 관리자 스크립트와 공유
  // 매출 장르(운행 종류) — 배차표에는 짧은 이름(왼쪽)으로 저장하고 화면에는 오른쪽 이름을 보여 준다
  const KINDS = [['전세', '기업·단체 전세'], ['통근', '통근·통학'], ['의전', '의전·행사'], ['복지', '복지·기관'], ['여행', '관광·여행'], ['하나개', '하나개 셔틀']];
  const kindName = k => (KINDS.find(x => x[0] === k) || [k, k])[1];
  const kindOfService = v => (/통근/.test(v || '') ? '통근' : /관광|여행/.test(v || '') ? '여행' : /의전|VIP/.test(v || '') ? '의전' : /리프트|복지/.test(v || '') ? '복지' : '전세');
  window.HADMIN = { KINDS, kindName, kindOfService, sb, DEMO, esc, toast, flash, openTab: n => openTab(n), timeStops: q => timeStops(q), quoteList: () => quotes,
    // 회사 지메일의 '메일 쓰기' 창 주소 (받는 사람·제목이 채워짐)
    writeMail: (to, subject = '') => `https://mail.google.com/mail/?authuser=hongiktour%40gmail.com&view=cm&fs=1&tf=cm&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}` };

  // ---------- 로그인 ----------
  async function boot() {
    if (DEMO) { $('userEmail').textContent = '미리보기'; showApp(); return; }
    const { data: { session } } = await sb.auth.getSession();
    if (session) { $('userEmail').textContent = session.user.email; showApp(); }
    else $('loginView').hidden = false;
  }
  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    $('loginError').hidden = true;
    // 하나개 관리자와 같은 방식: 아이디만 쓰면 @hongikttour.com 을 붙여 로그인 (이메일 전체를 써도 됨)
    const id = $('loginEmail').value.trim();
    const email = id.includes('@') ? id : `${id}@hongikttour.com`;
    const { data, error } = await sb.auth.signInWithPassword({ email, password: $('loginPw').value });
    if (error) { $('loginError').textContent = '아이디 또는 비밀번호를 확인해 주세요.'; $('loginError').hidden = false; return; }
    $('userEmail').textContent = data.user.email;
    $('loginView').hidden = true;
    showApp();
  });
  $('logoutBtn').addEventListener('click', async () => { if (!DEMO) await sb.auth.signOut(); location.reload(); });

  function showApp() {
    $('appView').hidden = false;
    // 다른 관리자 스크립트(대시보드·배차표 등)가 모두 준비된 뒤에 첫 화면을 연다
    const first = () => openGroup(lastTab._g || 'work');
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', first, { once: true }); else setTimeout(first, 0);
    load(true);
    setInterval(() => load(false), 60000);
  }

  // ---------- 탭 ----------
  // 메뉴 두 단계: 묶음(업무·홈페이지·사용법) → 그 안의 탭. 마지막으로 본 탭은 기억(이 컴퓨터에만)
  const GROUP_FIRST = { work: 'today', site: 'trips', help: 'help' };
  const lastTab = {};
  try { Object.assign(lastTab, JSON.parse(localStorage.getItem('hongik_admin_last') || '{}')); } catch (e) {}
  function openGroup(g) { openTab(lastTab[g] || GROUP_FIRST[g]); }
  function openTab(name) {
    const btn = document.querySelector(`.a-tab[data-tab="${name}"]`);
    const group = btn ? btn.dataset.group : 'work';
    document.querySelectorAll('.a-group').forEach(b => b.classList.toggle('active', b.dataset.group === group));
    document.querySelectorAll('.a-tab').forEach(t => { t.hidden = t.dataset.group !== group || t.dataset.group === 'help'; });
    document.querySelector('.a-subtabs').hidden = group === 'help';
    lastTab[group] = name; lastTab._g = group;
    try { localStorage.setItem('hongik_admin_last', JSON.stringify(lastTab)); } catch (e) {}
    document.querySelectorAll('.a-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== name; });
    if (name === 'settings') { loadMailConfig(); loadTgRoom(); }
    document.dispatchEvent(new CustomEvent('admin:tab', { detail: name })); // 콘텐츠 편집(admin-content.js)용
  }
  document.querySelectorAll('.a-tab').forEach(t => t.addEventListener('click', () => openTab(t.dataset.tab)));
  document.querySelectorAll('.a-group').forEach(b => b.addEventListener('click', () => openGroup(b.dataset.group)));
  document.querySelectorAll('[data-goto-help]').forEach(b => b.addEventListener('click', () => {
    openTab('help'); $('help-' + b.dataset.gotoHelp).scrollIntoView({ behavior: 'smooth' });
  }));

  // ---------- 목록 ----------
  async function load(first) {
    let rows;
    if (DEMO) rows = demoRows();
    else {
      const { data, error } = await sb.from('quote_requests').select('*').order('created_at', { ascending: false }).limit(1000);
      if (error) { toast('불러오기 실패: ' + error.message); return; }
      rows = data;
    }
    const fresh = rows.filter(r => !knownIds.has(r.id) && r.status === 'new');
    if (!first && fresh.length) toast(`🔔 새 견적 문의 ${fresh.length}건`);
    knownIds = new Set(rows.map(r => r.id));
    quotes = rows;
    render();
    document.dispatchEvent(new Event('admin:quotes'));
    $('lastSync').textContent = `마지막 확인 ${new Date().toTimeString().slice(0, 5)} · 1분마다 자동으로 새로 고칩니다`;
  }
  $('refreshBtn').addEventListener('click', () => load(false));

  function render() {
    const counts = { all: quotes.length, new: 0, contacted: 0, quoted: 0, won: 0, lost: 0 };
    quotes.forEach(q => { counts[q.status] = (counts[q.status] || 0) + 1; });
    document.querySelectorAll('[data-count]').forEach(b => { b.textContent = counts[b.dataset.count] || 0; });
    $('newBadge').textContent = counts.new; $('newBadge').hidden = !counts.new;
    $('newBadgeG').textContent = counts.new; $('newBadgeG').hidden = !counts.new;
    document.title = (counts.new ? `(${counts.new}) ` : '') + '관리자 | 홍익관광복지재단';

    const term = $('search').value.trim();
    const list = quotes.filter(q => {
      if (filter !== 'all' && q.status !== filter) return false;
      if (!term) return true;
      return HFIND.has([q.ref_code, q.org_name, q.org_dept, q.contact_name, q.origin, q.destination, q.waypoints, q.service, q.email, q.phone], term);
    });

    $('quoteRows').innerHTML = list.map(q => `
      <tr data-id="${q.id}" class="${q.status === 'new' ? 'is-new' : ''}">
        <td><span class="pill st-${q.status}">${STATUS[q.status]}</span>${q.dispatched_at ? '<small class="dd-mini">🚌 배차됨</small>' : ''}</td>
        <td class="nowrap"><b>${fmtCreated(q.created_at)}</b><small>${esc(q.ref_code)}</small></td>
        <td><b>${esc(q.org_name || q.contact_name)}</b><small>${q.org_name ? esc([q.org_dept, q.contact_name].filter(Boolean).join(' · ')) : '개인'}</small></td>
        <td class="nowrap">${fmtPhone(q.phone)}</td>
        <td class="nowrap">${fmtWhen(q)}</td>
        <td class="route">${esc(q.origin)} → ${esc(q.destination)}</td>
        <td class="nowrap">${q.passengers || '-'}명${q.wheelchairs > 0 ? ` <span class="wc">♿${q.wheelchairs}</span>` : ''}${q.route && +q.route.guide_dogs > 0 ? ` <span class="wc">🐕‍🦺${+q.route.guide_dogs}</span>` : ''}</td>
        <td class="nowrap">${esc(q.service || '-')}</td>
      </tr>`).join('');
    $('emptyMsg').hidden = list.length > 0;
  }
  $('search').addEventListener('input', render);
  document.querySelectorAll('#statusFilter .st').forEach(b => b.addEventListener('click', () => {
    filter = b.dataset.st;
    document.querySelectorAll('#statusFilter .st').forEach(x => x.classList.toggle('active', x === b));
    render();
  }));
  $('quoteRows').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-id]');
    if (tr) openDrawer(tr.dataset.id);
  });

  // ---------- 상세 ----------
  // 받은 서류: 이 문의에 붙은 것과 이 거래처가 전에 보낸 것
  let qFiles = [];
  async function paintFiles(q) {
    qFiles = []; const F = window.HADMIN.files; if (!F) return;
    $('dFilesCard').hidden = !q.org_name;
    const xs = await F.section($('dFiles'), { clientId: q.client_id, quoteId: q.id });
    if (current === q) { qFiles = xs; $('dFilesCard').hidden = !q.org_name && !xs.length; }
  }
  function openDrawer(id) {
    current = quotes.find(q => q.id === id);
    if (!current) return;
    const q = current;
    $('dCode').textContent = `${q.ref_code} · ${fmtCreated(q.created_at)} 접수`;
    $('dTitle').textContent = q.org_name ? [q.org_name, q.org_dept, q.contact_name].filter(Boolean).join(' · ') : `${q.contact_name} (개인)`;
    const tel = String(q.phone).replace(/\D/g, '');
    $('dContact').innerHTML = `
      <a class="c-btn" href="tel:${tel}">📞 ${fmtPhone(q.phone)}</a>
      <a class="c-btn" href="sms:${tel}">💬 문자</a>
      ${q.email ? `<a class="c-btn" href="${esc(window.HADMIN.writeMail(q.email, '[홍익관광복지재단] 견적 안내 ' + q.ref_code))}" target="_blank" rel="noopener">✉️ 메일</a>` : ''}
      ${q.client_id && window.HADMIN.showClient ? '<button type="button" class="c-btn" id="dClient">🤝 거래처 보기</button>' : ''}`;
    if ($('dClient')) $('dClient').addEventListener('click', () => window.HADMIN.showClient(q.client_id));   // 보던 문의 위에 겹쳐 열고, 닫으면 그대로 돌아옴
    paintInfo();
    paintTimes();
    $('dMemo').value = q.admin_memo || '';
    paintFiles(q); qDocs = []; loadQuoteDocs(q); if (window.HADMIN.loadDocs) window.HADMIN.loadDocs();
    syncSteps();
    if ($('drawer').hidden) history.pushState({ quote: q.id }, '');   // 휴대폰·브라우저 '뒤로'로 목록에 돌아가게
    $('drawer').hidden = false;
    document.body.style.overflow = 'hidden';
    document.querySelector('#drawer .d-body').scrollTop = 0;
  }
  // ---------- 운행 시간 확정: 손님 희망 시간은 두고, 우리가 정한 시간을 따로 저장 ----------
  // 저장 모양: quote_requests.confirmed = { times: { depart, wp0…, arrive, ret, rwp0…, ret_arrive }, waypoints_text, return_waypoints_text, at }
  let timeRows = [];
  function timeStops(q) {
    const r = q.route || {}, wps = Array.isArray(r.waypoints) ? r.waypoints : [], rwps = Array.isArray(r.return_waypoints) ? r.return_waypoints : [];
    const back = q.trip_type === '왕복' || (q.trip_type === '정기 운행' && (r.regular || {}).mode !== '편도') || !!q.return_time;
    const wp = (key, leg) => (w, i) => ({ key: key + i, leg, name: w.name || w.address, act: '출발', wish: w.time || '', fixed: !!w.fixed, at: w, no: i + 1 });
    return [
      { key: 'depart', leg: '가는 편', name: q.origin, act: '출발', wish: q.depart_time || '', at: r.origin },
      ...wps.map(wp('wp', '가는 편')),
      { key: 'arrive', leg: '가는 편', name: q.destination, act: '도착', wish: r.arrive_by || '', by: true, at: r.destination },
      ...(back ? [
        { key: 'ret', leg: '돌아오는 편', name: q.destination, act: '출발', wish: q.return_time || '' },
        ...rwps.map(wp('rwp', '돌아오는 편')),
        { key: 'ret_arrive', leg: '돌아오는 편', name: r.return_destination_text || q.origin, act: '도착', wish: r.return_arrive_by || '', by: true, at: r.return_destination },
      ] : []),
    ];
  }
  const showTimes = () => { $('dTimes').open = true; $('dTimes').scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  function paintTimes(keepOpen) {
    const q = current, box = $('dTimes'), T = window.HTIME, stops = timeStops(q), c = q.confirmed, saved = (c && c.times) || {};
    const must = stops.some(s => s.fixed);
    box.open = keepOpen || (must && !c); box.classList.remove('need');
    const at = c && c.at ? new Date(c.at) : null;
    let leg = '';
    box.innerHTML = `<summary>⏱ 운행 시간 확정 <span class="${c ? 'dt-ok' : 'dt-no'}">${c ? `확정함${at ? ` · ${at.getMonth() + 1}/${at.getDate()}` : ''}` : '아직 안 함 · 통화로 정해지면 넣으세요'}</span></summary>
      <div class="dt-body">
        ${stops.some(s => s.wish) ? '<div class="dt-fill"><button type="button" class="btn btn-primary q-btn" id="dtFill">손님 문의 시간으로 한 번에 채우기</button><p>채운 뒤 안 되는 시간만 고치고 <b>확정 저장</b>을 누르세요.</p></div>' : ''}
        ${stops.map((s, i) => {
          const head = s.leg !== leg ? `<h4>${leg = s.leg}</h4>` : '';
          const wish = s.wish ? `손님 희망 ${s.by ? '늦어도 ' : ''}<b>${T.timeKo(s.wish)}</b>${s.fixed ? ' <b class="d-must">❗꼭 지켜야 함</b>' : ''}` : '손님이 시간을 적지 않음';
          return `${head}<div class="dt-row"><div class="dt-name"><b>${esc(s.name)} ${s.act}</b><small>${wish}</small></div>
            <div class="q-time"><input type="hidden" id="dt_${i}" /></div><p class="dt-err" hidden></p></div>`;
        }).join('')}
        <div class="dt-acts"><button type="button" class="btn btn-primary" id="dtSave">확정 저장</button><button type="button" class="a-btn" id="dtCopy">📋 손님께 보낼 시간 안내 복사</button></div>
        <p class="q-help dt-help"><b>확정 저장</b>을 누르면 손님의 견적 확인하기 화면에도 확정 시간이 보입니다. <b>시간 안내 복사</b>는 위 시간을 문자나 카톡에 붙여넣을 글로 만들어 줍니다. 저절로 보내지지는 않습니다.</p>
        ${q.dispatched_at ? '<p class="dt-warn">이미 배차표에 넣은 건입니다. 시간을 바꾸면 배차표에서도 고쳐 주세요.</p>' : ''}
      </div>`;
    timeRows = [...box.querySelectorAll('.dt-row')].map((el, i) => {
      const err = el.querySelector('.dt-err');
      const t = T.mount(el.querySelector('.q-time'), { onError: (h, msg) => { err.textContent = msg; err.hidden = !msg; } });
      el.querySelector('.q-hm input').setAttribute('aria-label', `${stops[i].name} ${stops[i].act} 확정 시`);
      if (saved[stops[i].key]) t.set(saved[stops[i].key]);
      return { ...stops[i], t };
    });
    if ($('dtFill')) $('dtFill').addEventListener('click', () => {
      const typed = timeRows.some(x => x.wish && x.t.value && x.t.value !== x.wish);
      const all = !typed || confirm('이미 다르게 넣은 시간이 있습니다. 그 시간도 손님 문의 시간으로 바꿀까요?\n취소를 누르면 빈 칸만 채웁니다.');
      timeRows.forEach(x => { if (x.wish && (all || !x.t.value)) x.t.set(x.wish); });
      const no = timeRows.filter(x => !x.t.value).length;
      toast(no ? `채웠습니다. 손님이 시간을 적지 않은 ${no}곳은 비어 있습니다.` : '모두 채웠습니다. 확인하고 확정 저장을 누르세요.');
    });
    $('dtSave').addEventListener('click', saveTimes);
    $('dtCopy').addEventListener('click', copyTimes);
  }
  // 적다 만 시간이 있으면 그 칸으로 보내고 false
  function timesOk() {
    const bad = timeRows.filter(x => x.t.check());
    if (bad.length) { bad[0].t.h.focus(); bad[0].t.box.scrollIntoView({ block: 'center' }); }
    return !bad.length;
  }
  // 넣어 두고 아직 확정 저장하지 않은 시간이 있는지
  const timesDirty = () => { const saved = (current.confirmed && current.confirmed.times) || {}; return timeRows.some(x => (x.t.value || '') !== (saved[x.key] || '')); };
  async function saveTimes() {
    if (!current || !timesOk()) return false;
    const times = {};
    timeRows.forEach(x => { if (x.t.value) times[x.key] = x.t.value; });
    // 확정하지 않은 경유지는 희망 시간을 '(희망)'으로 남김
    const text = pre => timeRows.filter(x => x.key.startsWith(pre)).map(x => x.name + (x.t.value ? ` ${x.t.value}` : x.wish ? ` ${x.wish}(희망)` : '')).join(' → ');
    const confirmed = Object.keys(times).length ? { times, waypoints_text: text('wp'), return_waypoints_text: text('rwp'), at: new Date().toISOString() } : null;
    if (!await update({ confirmed })) return false;
    paintInfo(); paintTimes(true); paintNext();
    flash($('dMsg'), confirmed ? '운행 시간을 확정했습니다. 견적서와 배차표를 새로 만들면 이 시간이 들어갑니다.' : '확정한 시간을 모두 지웠습니다.', true);
    toast(confirmed ? '운행 시간을 확정했습니다.' : '확정한 시간을 모두 지웠습니다.');
    return true;
  }
  async function copyTimes() {
    const q = current; if (!q || !timesOk()) return;
    if (!timeRows.some(x => x.t.value)) { toast('확정 시간을 하나 이상 넣어 주세요.'); return; }
    const ko = window.HTIME.timeKo; let leg = '';
    const lines = timeRows.flatMap(x => {
      const head = x.leg !== leg ? ['', `■ ${leg = x.leg}`] : [];
      if (!x.t.value) return head;
      const moved = x.wish && (x.by ? x.t.value > x.wish : x.t.value !== x.wish);
      return [...head, `- ${x.name}: ${ko(x.t.value)} ${x.act}${x.act === '도착' ? ' 예정' : ''}${moved ? ` (요청하신 시간 ${ko(x.wish)}에서 조정)` : ''}`];
    });
    const text = [`[홍익관광복지재단] 운행 시간 안내 (${q.ref_code})`, `일정: ${fmtDay(q)}`, ...lines, '', '당일 도로 상황에 따라 시간이 달라질 수 있습니다.', '문의: 02-3141-8500'].join('\n');
    try { await navigator.clipboard.writeText(text); toast('손님께 보낼 안내 문구를 복사했습니다.'); }
    catch { toast('복사하지 못했습니다. 다시 눌러 주세요.'); }
  }

  // ---------- 문의 내용: 손님 접수증과 같은 모양으로 한 줄에 한 곳씩 ----------
  const SOURCE = s => !s ? '' : s === 'web' ? '홈페이지' : s.startsWith('fleet') ? '차량 안내 페이지' : s.startsWith('travel') ? '여행상품 페이지' : s;
  function paintInfo() {
    const q = current, r = q.route || {}, saved = (q.confirmed && q.confirmed.times) || {}, ko = window.HTIME.timeKo;
    const sub = o => (o && o.address && o.address !== o.name ? o.address : '');
    const legs = {};
    timeStops(q).forEach(s => {
      const wish = s.wish ? `${s.by ? '늦어도 ' : ''}${ko(s.wish)} ${s.act}` : '', done = saved[s.key];
      (legs[s.leg] = legs[s.leg] || []).push({
        role: s.no ? '경유지' : s.act, no: s.no, name: s.name, must: s.fixed, sub: sub(s.at), spot: (s.at || {}).detail || '',
        time: done ? `${ko(done)} ${s.act} 확정${s.wish && s.wish !== done ? ` (손님 희망 ${wish})` : ''}` : wish ? `${wish} 희망` : '',
      });
    });
    const two = !!legs['돌아오는 편'], sameDay = q.trip_type === '왕복' && q.return_date && q.return_date === q.depart_date;
    const rows = [
      { k: '운행 종류', v: [q.service, q.trip_type].filter(Boolean).join(' · ') },
      { k: '일정', v: fmtDay(q) + (sameDay ? ' · 당일 왕복' : '') },
      { k: '운행 요일', v: r.regular ? `${r.regular.days} · 하루 ${r.regular.mode}` : '' },
      { k: two ? '가는 편' : '경로', stops: legs['가는 편'] },
      ...(two ? [{ k: '돌아오는 편', stops: legs['돌아오는 편'] }] : []),
      { k: '인원', v: `${q.passengers || '-'}명` + (window.HRECEIPT.aids(q) ? ` (${window.HRECEIPT.aids(q)})` : '') },
      { k: '희망 차량', v: q.vehicle_type ? window.HRECEIPT.carName(q.vehicle_type) + (q.vehicle_count ? (q.vehicle_type.includes('대 +') ? ` · 모두 ${q.vehicle_count}대` : ` · ${q.vehicle_count}대`) : '') : '추천 요청' + (q.vehicle_count ? ` · ${q.vehicle_count}대` : '') },
      { k: '이메일', v: q.email }, { k: '요청사항', v: q.message }, { k: '들어온 곳', v: SOURCE(q.source) },
    ].filter(x => x.stops || x.v);
    $('dInfo').innerHTML = window.HRECEIPT.html(rows);
  }

  // ---------- 지금 할 일: 단계마다 다음에 누를 것 하나만 크게 ----------
  let qDocs = [];
  async function loadQuoteDocs(q) {
    if (DEMO) { if (q.status === 'quoted') { qDocs = [{ id: 'd1', type: 'estimate', doc_date: q.depart_date, total: 2400000, shared_at: null }]; paintNext(); } return; }
    const { data } = await sb.from('biz_documents').select('id,type,doc_date,total,shared_at').eq('quote_id', q.id).order('created_at', { ascending: false });
    if (current !== q) return;
    qDocs = data || []; paintNext();
  }
  // 견적서를 손님의 '견적 확인하기' 화면에 올리기·내리기 (한 문의에 하나만 보임)
  async function shareEstimate(on) {
    const q = current, d = qDocs.find(x => x.type === 'estimate'); if (!d) return;
    if (on && !(d.total > 0)) { toast('견적서에 단가가 없습니다. 견적서를 열어 단가를 넣고 저장해 주세요.'); return; }
    if (!DEMO) {
      const off = await sb.from('biz_documents').update({ shared_at: null }).eq('quote_id', q.id).not('shared_at', 'is', null);
      const r = off.error || !on ? off : await sb.from('biz_documents').update({ shared_at: new Date().toISOString() }).eq('id', d.id);
      if (r.error) { toast('바꾸지 못했습니다: ' + r.error.message); loadQuoteDocs(q); return; }
    }
    if (current !== q) return;
    qDocs.forEach(x => { x.shared_at = on && x === d ? new Date().toISOString() : null; });
    paintNext();
    toast(on ? '손님 화면에 올렸습니다. 안내 글을 복사해 손님께 알려 주세요.' : '손님 화면에서 내렸습니다.');
  }
  async function copyGuide() {
    const q = current;
    const text = [`[홍익관광복지재단] ${q.org_name || q.contact_name} 견적서가 준비되었습니다.`, '', '아래 주소에서 접수번호와 전화번호를 넣으시면 확인하실 수 있습니다.', new URL('../check.html', location.href).href, `접수번호: ${q.ref_code}`, '', '문의: 02-3141-8500'].join('\n');
    try { await navigator.clipboard.writeText(text); toast('안내 글을 복사했습니다. 문자나 카톡에 붙여넣으세요.'); } catch { toast('복사하지 못했습니다. 다시 눌러 주세요.'); }
  }
  const DOC_NAME = { estimate: '견적서', invoice: '청구서', statement: '거래명세서', receipt: '입금표' };
  function paintNext() {
    const q = current, n = Math.max(1, q.vehicle_count || 1), est = qDocs.some(d => d.type === 'estimate');
    const btn = (act, label, main) => `<button type="button" class="${main ? 'btn btn-primary' : 'a-btn'} q-btn" data-act="${act}">${label}</button>`;
    const make = main => btn('doc', est ? '＋ 견적서 하나 더 만들기' : '🧾 견적서 만들기', main && !est);
    const newest = qDocs.find(d => d.type === 'estimate'), seen = qDocs.find(d => d.shared_at), answer = main => btn('won', '계약하기로 했습니다', main) + btn('lost', '안 하기로 했습니다');
    const quoted = !newest ? ['손님 답을 기다리는 단계입니다', '답이 오면 결과를 눌러 주세요. 견적서를 아직 안 만들었다면 먼저 만들어 주세요.', make(true) + answer(false)]
      : newest.shared_at ? ['손님 답을 기다리는 단계입니다', '견적서가 손님의 견적 확인하기 화면에 보이는 중입니다. 아직 안 알렸다면 안내 글을 복사해 문자나 카톡으로 보내세요.', answer(true) + (q.email ? btn('mail', '✉️ 이메일로 보내기') : '') + btn('guide', '📋 안내 글 복사') + btn('unshare', '견적서 내리기') + make(false)]
      : ['견적서를 손님께 보내세요', `${q.email ? `<b class="q-to">${esc(q.email)}</b> 앞으로 견적서와 인사말이 담긴 메일이 Gmail에 준비됩니다. 확인하고 발송만 누르세요.` : '손님이 이메일을 적지 않았습니다. 손님 화면에 올리고 안내 글을 문자로 보내세요.'} 손님 화면에 올리면 접수번호와 전화번호로 금액을 볼 수 있습니다.${seen ? ' 지금은 예전 견적서가 보이는 중입니다.' : ''}`, (q.email ? btn('mail', '✉️ 이메일로 보내기', true) : '') + btn('share', seen ? '새 견적서로 바꿔 올리기' : '손님 화면에 올리기', !q.email) + answer(false) + make(false)];
    const S = {
      new: ['손님께 전화해 일정과 시간을 확인하세요', '통화로 시간이 정해지면 아래 ‘운행 시간 확정’에 넣어 두세요. 통화가 끝나면 버튼을 눌러 다음 단계로 넘어갑니다.', btn('contacted', '통화했습니다', true) + make(false)],
      contacted: q.confirmed ? ['견적서를 만들어 손님께 보내세요', '확정한 시간과 손님 정보는 자동으로 채워집니다. 단가만 넣으면 됩니다. 저장하면 ‘견적 발송’ 단계로 바뀝니다.', make(true)]
        : ['운행 시간을 확정한 다음 견적서를 만드세요', '<b>1.</b> 통화에서 정한 시간을 넣고 확정 저장 <b>2.</b> 견적서 만들기. 시간을 확정해야 견적서를 만들 수 있습니다.', btn('times', '⏱ 1. 운행 시간 확정하기') + make(true)],
      quoted,
      won: q.dispatched_at ? ['배차표에 들어갔습니다', '기사·차량·금액은 배차표에서 채우세요.', btn('dispatch-open', '배차표 열기', true)]
        : !q.depart_date ? ['출발일이 없어 배차표에 넣을 수 없습니다', '배차표에서 직접 추가해 주세요.', '']
        : q.trip_type === '정기 운행' && est ? ['배차표에 넣으세요', '정기 운행입니다. 요일과 방학을 고르면 운행하는 날 모두 한 번에 들어가고, 견적 금액은 날짜별로 나눠 적힙니다.', btn('plan', '🚌 배차표에 넣기', true)]
        : ['배차표에 넣으세요', `운행일 배차표에 버스 ${n}대가 ${n}줄로 들어갑니다${q.return_date && q.return_date !== q.depart_date && q.trip_type !== '정기 운행' ? ' (운행하는 날마다)' : ''}. 기사와 차량은 배차표에서 정합니다.`, btn('dispatch', '🚌 배차표에 추가', true)],
      lost: ['진행하지 않는 문의입니다', '이유를 메모에 남겨 두면 다음 견적에 도움이 됩니다. 다시 진행하게 되면 위에서 단계를 바꾸세요.', ''],
    }[q.status] || ['', '', ''];
    $('dNext').innerHTML = `<div class="q-next-t"><small>지금 할 일</small><b>${S[0]}</b><p>${S[1]}</p></div>
      ${S[2] ? `<div class="q-next-b">${S[2]}</div>` : ''}
      ${qDocs.length ? `<div class="q-docs"><small>이 문의로 만든 문서</small>${qDocs.map(d => `<button type="button" class="a-btn" data-doc="${d.id}">🧾 ${DOC_NAME[d.type] || '문서'} · ${fmtDate(d.doc_date)} · ${Number(d.total || 0).toLocaleString()}원${d.shared_at ? ' · 손님에게 보임' : ''}</button>`).join('')}</div>` : ''}
      ${q.dispatched_at && q.status !== 'won' ? '<p class="q-warn">이미 배차표에 들어 있는 건입니다. 운행하지 않게 되었다면 배차표에서도 지워 주세요.</p>' : ''}`;
    paintFollow();
  }
  // 아래로 내리면 '지금 할 일' 버튼이 화면 아래에 따라다님
  function paintFollow() {
    const main = $('dNext').querySelector('.q-next-b .btn-primary'), doc = $('dNext').querySelector('.q-next-b [data-act="doc"]');
    const list = [current && current.status === 'new' ? doc : null, main].filter((b, i, a) => b && a.indexOf(b) === i);
    $('dFollow').innerHTML = list.length ? `<div><p><small>지금 할 일</small><b>${$('dNext').querySelector('.q-next-t b').textContent}</b></p>${list.map(b => b.outerHTML).join('')}</div>` : '';
    $('dFollow').hidden = !list.length || nextSeen;
  }
  let nextSeen = true;
  new IntersectionObserver(es => { nextSeen = es[es.length - 1].isIntersecting; if (current) paintFollow(); }, { root: document.querySelector('#drawer .d-body') }).observe($('dNext'));
  $('dFollow').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) $('dNext').querySelector(`[data-act="${b.dataset.act}"]`).click(); });
  $('dNext').addEventListener('click', async e => {
    const b = e.target.closest('button'), q = current; if (!b || !q) return;
    if (b.dataset.doc) { closeDrawer(); window.HADMIN.openDocById(b.dataset.doc); return; }
    const act = b.dataset.act;
    if (act === 'doc') {
      if (timesDirty()) {
        if (!confirm('넣은 운행 시간이 아직 저장되지 않았습니다.\n확정 저장하고 견적서를 만들까요?')) return;
        if (!await saveTimes()) return;
      }
      if (!q.confirmed) {   // 운행 시간을 확정하기 전에는 견적서로 넘어가지 않음
        showTimes(); $('dTimes').classList.add('need');
        toast('운행 시간을 먼저 확정해 주세요. 시간을 넣고 확정 저장을 누르면 견적서를 만들 수 있습니다.'); return;
      }
      closeDrawer(); window.HADMIN.newDocFromQuote(q);
    }
    else if (act === 'times') showTimes();
    else if (act === 'share' || act === 'unshare') { b.disabled = true; await shareEstimate(act === 'share'); b.disabled = false; }
    else if (act === 'mail') window.HADMIN.mailDocById(qDocs.find(x => x.type === 'estimate').id);
    else if (act === 'guide') copyGuide();
    else if (act === 'dispatch') addToDispatch();
    else if (act === 'plan') planFromQuote(q, b);
    else if (act === 'dispatch-open') { closeDrawer(); window.HADMIN.dispatchDate(q.depart_date); openTab('dispatch'); }
    else document.querySelector(`#dSteps [data-st="${act}"]`).click();
  });
  // 견적서 편집 화면에서 원래 문의로 돌아오기
  window.HADMIN.openQuote = id => {
    if (!quotes.some(q => q.id === id)) { toast('이 견적서의 문의를 찾지 못했습니다.'); return; }
    if (!$('drawer').hidden) {   // 거래처 창에서 고른 경우: 같은 문의면 그대로, 다른 문의면 메모를 저장하고 바꿈
      if (current && current.id === id) return;
      const memo = $('dMemo').value.trim() || null;
      if (current && memo !== (current.admin_memo || null)) saveMemo(current, memo);
    }
    openTab('quotes'); openDrawer(id);
  };

  // ---------- 새 버전 알림: 열어 둔 화면이 옛 버전이면 새로고침을 권함 ----------
  const myVer = ((document.querySelector('script[src*="/admin.js"]') || {}).src || '').split('?v=')[1];
  async function checkVersion() {
    if (document.hidden || $('newVer')) return;
    try {
      const m = /\/admin\.js\?v=(\d+)/.exec(await (await fetch(location.pathname, { cache: 'no-store' })).text());
      if (!m || !myVer || +m[1] <= +myVer) return;
      const bar = document.createElement('div'); bar.id = 'newVer'; bar.className = 'new-ver'; bar.setAttribute('role', 'status');
      bar.innerHTML = '<span>관리자 화면이 새로 바뀌었습니다. 적던 내용을 저장한 뒤 눌러 주세요.</span><button type="button" class="a-btn">새로고침</button>';
      bar.querySelector('button').addEventListener('click', () => location.reload());
      document.body.append(bar);
    } catch (e) { /* 인터넷이 끊겼을 때는 다음에 다시 확인 */ }
  }
  setInterval(checkVersion, 5 * 60000);
  document.addEventListener('visibilitychange', checkVersion);

  // 정기 운행: 이 문의의 견적서로 운행하는 날을 모두 넣음 (admin-plan.js)
  async function planFromQuote(q, b) {
    const d = qDocs.find(x => x.shared_at && x.type === 'estimate') || qDocs.find(x => x.type === 'estimate'); if (!d) return;
    let full = { id: d.id, client: q.org_name || q.contact_name, doc_date: d.doc_date, items: [{ d: `${q.depart_date.replace(/-/g, '.')}~${(q.return_date || q.depart_date).replace(/-/g, '.')}`, t: q.depart_time, dest: `${q.origin} → ${q.destination}`, car: '', qty: '1', price: String(d.total || '') }] };
    if (!DEMO) {
      b.disabled = true; const r = await sb.from('biz_documents').select('*').eq('id', d.id).single(); b.disabled = false;
      if (r.error) { toast('견적서를 읽지 못했습니다: ' + r.error.message); return; }
      full = r.data;
    }
    const reg = (q.route || {}).regular || {}, back = ((q.confirmed || {}).times || {}).ret || q.return_time;
    window.HADMIN.planDispatch(full, () => {
      Object.assign(q, { dispatched_at: new Date().toISOString(), status: 'won' });
      if (current === q) { syncSteps(); loadQuoteDocs(q); } render();
      if (window.HADMIN.loadDocs) window.HADMIN.loadDocs();
    }, { start: q.depart_date, end: q.return_date, days: reg.days, kind: kindOfService(q.service), time: ((q.confirmed || {}).times || {}).depart || q.depart_time,
      note: [window.HRECEIPT.aids(q), back ? `돌아오는 편 ${back} 출발` : ''].filter(Boolean).join(' · ') });
  }

  async function addToDispatch() {
    const q = current; if (!q) return;
    if (!confirm(`${q.ref_code} 견적을 배차표에 추가할까요?\n운행일: ${fmtWhen(q)}\n차량: ${Math.max(1, q.vehicle_count || 1)}대`)) return false;
    if (DEMO) { Object.assign(q, { dispatched_at: new Date().toISOString(), status: 'won' }); syncSteps(); render(); flash($('dMsg'), '미리보기: 배차표에 추가된 것처럼 표시만 합니다.', true); return true; }
    const { data, error } = await sb.rpc('dispatch_add_from_quote', { p_quote_id: q.id });
    if (error) {
      const m = String(error.message);
      flash($('dMsg'), m.includes('ALREADY') ? '이미 배차표에 추가된 견적입니다.' : m.includes('NO_DATE') ? '출발일이 없습니다.' : '배차표 추가 실패: ' + m, false);
      return false;
    }
    Object.assign(q, { dispatched_at: new Date().toISOString(), status: q.status === 'lost' ? q.status : 'won' });
    syncSteps(); render();
    flash($('dMsg'), `배차표에 추가했습니다: ${(data.dates || []).join(', ')} (날마다 ${data.per_day}줄)`, true);
    return true;
  }
  function syncSteps() {
    document.querySelectorAll('#dSteps button').forEach(b => { const on = b.dataset.st === current.status; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    paintNext();
  }
  function closeDrawer(fromBack) {
    if ($('drawer').hidden) return;
    const q = current, memo = $('dMemo').value.trim() || null;
    // 적어 둔 메모를 저장하지 않고 닫아도 잃어버리지 않게 저장
    if (q && quotes.includes(q) && memo !== (q.admin_memo || null)) saveMemo(q, memo);
    $('drawer').hidden = true; document.body.style.overflow = ''; current = null;
    if (fromBack !== true && history.state && history.state.quote) history.back();
  }
  async function saveMemo(q, memo) {
    if (!DEMO) {
      const { error } = await sb.from('quote_requests').update({ admin_memo: memo }).eq('id', q.id);
      if (error) { toast('메모 저장 실패: ' + error.message); return false; }
    }
    q.admin_memo = memo; toast('메모를 저장했습니다.');
    return true;
  }
  window.HADMIN.closeQuote = () => closeDrawer();
  window.HADMIN.quoteOpen = () => !$('drawer').hidden;
  // 문의 위에 겹쳐 열린 창(서류 보기 · 거래처 편집 · 거래처)이 있으면 맨 위 것부터 닫음
  const closeTop = () => {
    const top = [['.cf-view', '[data-v="close"]'], ['#clEditor', '[data-ceclose]'], ['#clProfile', '[data-cpclose]']]
      .map(([box, btn]) => [document.querySelector(box), btn]).find(([box]) => box && !box.hidden);
    if (top) top[0].querySelector(top[1]).click();
    return !!top;
  };
  window.addEventListener('popstate', () => {
    if (!$('drawer').hidden && closeTop()) { history.pushState({ quote: current.id }, ''); return; }
    closeDrawer(true);
  });
  document.addEventListener('admin:clientclose', () => { if (current) paintFiles(current); });
  document.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', () => closeDrawer()));
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !$('clEditor').hidden) return;   // 거래처를 고치는 중이면 적던 내용을 지킴
    if (!$('clProfile').hidden) closeTop(); else if (!$('drawer').hidden) closeDrawer();
  });

  async function update(patch) {
    if (DEMO) { Object.assign(current, patch); return true; }
    const { error } = await sb.from('quote_requests').update(patch).eq('id', current.id);
    if (error) { flash($('dMsg'), '저장 실패: ' + error.message, false); return false; }
    Object.assign(current, patch);
    return true;
  }
  $('dSteps').addEventListener('click', async e => {
    const b = e.target.closest('button[data-st]');
    if (!b || !current || b.dataset.st === current.status) return;
    if (await update({ status: b.dataset.st })) {
      syncSteps(); render(); flash($('dMsg'), `단계를 '${STATUS[b.dataset.st]}'(으)로 바꿨습니다.`, true);
    }
  });
  $('saveMemo').addEventListener('click', async () => {
    if (current) await saveMemo(current, $('dMemo').value.trim() || null);
  });
  document.addEventListener('admin:quotes-changed', () => load(false));
  $('copyBtn').addEventListener('click', async () => {
    const q = current; if (!q) return;
    const text = [
      `[견적 문의 ${q.ref_code}]`,
      `회사/단체: ${q.org_name ? [q.org_name, q.org_dept].filter(Boolean).join(' · ') : '개인'}`,
      `담당자: ${q.contact_name} ${fmtPhone(q.phone)}${q.email ? ' / ' + q.email : ''}`,
      `운행: ${[q.service, q.trip_type].filter(Boolean).join(' · ')}`,
      `일정: ${fmtWhen(q)}`,
      `경로: ${q.origin} → ${q.destination}${q.waypoints ? ` (경유: ${q.waypoints})` : ''}`,
      ...routeRows(q).filter(r => r[1] && r[0] !== '경유지').map(([k, v]) => `${k}: ${String(v).replace(/\n/g, ' / ')}`),
      `인원: ${q.passengers || '-'}명${window.HRECEIPT.aids(q) ? ` (${window.HRECEIPT.aids(q)})` : ''}`,
      `차량: ${window.HRECEIPT.carName(q.vehicle_type) || '추천 요청'}${q.vehicle_count ? ` ${q.vehicle_count}대` : ''}`,
      q.message ? `요청사항: ${q.message}` : '',
    ].filter(Boolean).join('\n');
    try { await navigator.clipboard.writeText(text); toast('요약을 복사했습니다. 카톡에 붙여넣으세요.'); }
    catch { toast('복사하지 못했습니다. 다시 눌러 주세요.'); }
  });
  $('deleteBtn').addEventListener('click', async () => {
    if (!current || !confirm(`${current.ref_code} 문의를 삭제할까요?\n삭제하면 되돌릴 수 없습니다.${qFiles.length ? (current.client_id ? '\n받은 서류는 거래처에 남습니다.' : '\n받은 서류도 함께 지워집니다.') : ''}`)) return;
    if (!DEMO) {
      const { error } = await sb.from('quote_requests').delete().eq('id', current.id);
      if (error) { flash($('dMsg'), '삭제 실패: ' + error.message, false); return; }
      if (!current.client_id && qFiles.length) { try { await window.HADMIN.files.drop(qFiles); } catch (e) { toast('서류 파일은 지우지 못했습니다: ' + e.message); } }
    }
    quotes = quotes.filter(q => q !== current);
    closeDrawer(); render(); toast('삭제했습니다.');
  });

  // ---------- 메일 알림 설정 ----------
  async function loadMailConfig() {
    let cfg = { webapp_url: null, enabled: false };
    if (!DEMO) {
      const { data, error } = await sb.rpc('admin_get_quote_email_config');
      if (error) { $('mailState').textContent = '설정을 불러오지 못했습니다.'; return; }
      cfg = data || cfg;
    }
    $('mailUrl').value = cfg.webapp_url || '';
    $('mailEnabled').checked = !!cfg.enabled;
    paintMail(cfg);
  }
  function paintMail(cfg) {
    const on = cfg.enabled && cfg.webapp_url;
    $('mailState').textContent = on ? '새 견적이 오면 메일로도 알려드립니다.' : cfg.webapp_url ? '주소는 등록됐지만 꺼져 있습니다.' : '아직 설정 전입니다. 아래 "설정 방법 보기"를 참고하세요.';
    $('mailPill').textContent = on ? '사용 중' : '꺼짐';
    $('mailPill').className = 'a-pill ' + (on ? 'ok' : 'off');
  }
  $('mailForm').addEventListener('submit', async e => {
    e.preventDefault();
    const url = $('mailUrl').value.trim();
    if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
      flash($('mailMsg'), '주소 형식이 맞지 않습니다. https://script.google.com/macros/s/…/exec 형태여야 합니다.', false); return;
    }
    if (DEMO) { paintMail({ webapp_url: url, enabled: $('mailEnabled').checked }); flash($('mailMsg'), '저장했습니다. (미리보기)', true); return; }
    const { data, error } = await sb.rpc('admin_set_quote_email_config', { p_url: url, p_enabled: $('mailEnabled').checked });
    if (error) { flash($('mailMsg'), '저장 실패: ' + error.message, false); return; }
    paintMail(data); flash($('mailMsg'), '저장했습니다.', true);
  });


  // ---------- 견적 문의 텔레그램 방 (notify_routes key='quote') ----------
  // 하나개 알림 방(기본 방)은 건드리지 않는다. 'quote' 줄만 만들고 지운다.
  let tgRoom = null;
  let tgTopics = []; // 서비스별 주제(quote:서비스)
  const TG_ERR = {
    401: '알림 서버의 비밀값이 맞지 않습니다. 관리자에게 알려 주세요.',
    500: '알림 서버에 봇 설정이 없습니다. 관리자에게 알려 주세요.',
    502: '텔레그램이 거부했습니다. 봇이 그 방에서 나갔는지 확인해 주세요.',
  };
  async function tgWait(since, check) {
    for (let i = 0; i < 8; i++) {
      await new Promise(r => setTimeout(r, 900));
      const { data } = await sb.rpc('admin_last_notify_result');
      if (data && data.found && new Date(data.created) >= since && (!check || check(data))) return data;
    }
    return null;
  }
  async function loadTgRoom() {
    if (DEMO) { tgRoom = null; paintTg(); return; }
    const { data, error } = await sb.rpc('admin_notify_routes');
    if (error) { $('tgState').textContent = '설정을 불러오지 못했습니다.'; return; }
    tgRoom = (data || []).find(r => r.key === 'quote') || null;
    tgTopics = (data || []).filter(r => /^quote:/.test(r.key) && r.chat_id);
    paintTg();
  }
  function paintTg() {
    const on = tgRoom && tgRoom.chat_id;
    $('tgState').textContent = on
      ? (tgTopics.length ? `견적 전용 방으로 알림이 갑니다. 서비스별 주제 ${tgTopics.length}개로 나눠 받습니다.` : '견적 전용 방으로 알림이 갑니다.')
      : '⚠️ 견적 전용 방이 아직 연결되지 않아 텔레그램 알림이 가지 않습니다. 아래 "견적 문의 텔레그램 방"에서 연결해 주세요.';
    $('tgPill').textContent = on ? '전용 방' : '연결 필요';
    $('tgPill').className = 'a-pill ' + (on ? 'ok' : 'off');
    const box = $('tgNow');
    box.hidden = !on;
    if (!on) return;
    box.innerHTML = `
      <div><b>연결된 방</b><span>${esc(tgRoom.name || '')} <code>${esc(tgRoom.chat_id)}</code></span></div>
      ${tgTopics.length ? `<div><b>서비스별 주제</b><span>${tgTopics.map(r => esc(r.key.slice(6))).join(' · ')}</span></div>` : ''}
      <div class="a-row-btns">
        <button class="btn btn-primary" type="button" id="tgTest">🔔 시험 알림 보내기</button>
        <button class="a-btn" type="button" id="tgOff">연결 해제</button>
      </div>`;
    $('tgOff').addEventListener('click', () => {
      if (!confirm('견적 전용 방 연결을 해제할까요?\n해제하면 견적 문의 텔레그램 알림이 가지 않습니다.')) return;
      setTgRoom('', false, '연결을 해제했습니다. 견적 문의 텔레그램 알림이 멈췄습니다.');
    });
    $('tgTest').addEventListener('click', async e => {
      const btn = e.currentTarget;
      btn.disabled = true; btn.textContent = '보내는 중…';
      const since = new Date(Date.now() - 3000);
      const { error } = await sb.rpc('admin_test_quote_telegram');
      if (error) { btn.disabled = false; btn.textContent = '🔔 시험 알림 보내기'; flash($('tgMsg'), '보내지 못했습니다: ' + error.message, false); return; }
      const res = await tgWait(since, d => !String(d.content || '').includes('"mode":"chats"'));
      btn.disabled = false; btn.textContent = '🔔 시험 알림 보내기';
      if (!res) flash($('tgMsg'), '보냈습니다. 새 그룹에 시험 알림이 왔는지 확인해 주세요.', true);
      else if (res.status_code === 200) flash($('tgMsg'), '✅ 시험 알림을 보냈습니다. 새 그룹을 확인해 주세요.', true);
      else flash($('tgMsg'), '보내지 못했습니다. ' + (TG_ERR[res.status_code] || `(코드 ${res.status_code})`), false);
    });
  }
  async function setTgRoom(chatId, mirror, okMsg, name) {
    if (DEMO) { tgRoom = chatId ? { key: 'quote', chat_id: chatId, mirror, name } : null; paintTg(); flash($('tgMsg'), okMsg + ' (미리보기)', true); return; }
    const { error } = await sb.rpc('admin_set_notify_route', { p_key: 'quote', p_chat_id: chatId, p_thread_id: null, p_mirror: !!mirror });
    if (error) { flash($('tgMsg'), '저장하지 못했습니다: ' + error.message, false); return; }
    // 연결 해제·방 변경 때는 예전 방의 서비스별 주제 연결도 함께 지운다
    for (const r of tgTopics) if (!chatId || String(r.chat_id) !== String(chatId)) await sb.rpc('admin_set_notify_route', { p_key: r.key, p_chat_id: '', p_thread_id: null, p_mirror: false });
    await loadTgRoom();
    if (tgRoom && name) tgRoom.name = name;
    paintTg();
    flash($('tgMsg'), okMsg, true);
  }
  $('tgFind').addEventListener('click', async () => {
    const btn = $('tgFind'), box = $('tgFound');
    btn.disabled = true; btn.textContent = '찾는 중…';
    box.innerHTML = '<p class="a-sub">텔레그램에서 방 목록을 가져오는 중입니다…</p>';
    let chats = [];
    if (DEMO) {
      chats = [{ id: -1001111111111, type: 'supergroup', name: '하나개 셔틀 예약' }, { id: -1002222222222, type: 'group', name: '홍익관광 견적 문의' }];
    } else {
      const since = new Date(Date.now() - 3000);
      const { error } = await sb.rpc('admin_telegram_find_chats');
      if (error) { btn.disabled = false; btn.textContent = '🔍 봇이 들어간 방 찾기'; box.innerHTML = `<p class="a-msg err">찾지 못했습니다: ${esc(error.message)}</p>`; return; }
      const res = await tgWait(since, d => String(d.content || '').includes('"mode":"chats"') || d.status_code !== 200);
      if (!res) { btn.disabled = false; btn.textContent = '🔍 봇이 들어간 방 찾기'; box.innerHTML = '<p class="a-sub">결과를 받지 못했습니다. 잠시 뒤 다시 눌러 주세요.</p>'; return; }
      if (res.status_code !== 200) { btn.disabled = false; btn.textContent = '🔍 봇이 들어간 방 찾기'; box.innerHTML = `<p class="a-msg err">찾지 못했습니다. ${esc(TG_ERR[res.status_code] || '(코드 ' + res.status_code + ')')}</p>`; return; }
      try { chats = JSON.parse(res.content || '{}').chats || []; } catch (e) { chats = []; }
    }
    btn.disabled = false; btn.textContent = '🔍 봇이 들어간 방 찾기';
    const groups = chats.filter(c => /group|channel/.test(String(c.type || '')));
    if (!groups.length) {
      box.innerHTML = '<p class="a-sub"><b>아직 새 그룹이 보이지 않습니다.</b> 새 그룹에 <b>/start</b> 를 보낸 뒤 1분쯤 지나 다시 눌러 주세요. (봇은 최근 24시간 안의 글만 볼 수 있습니다.)</p>';
      return;
    }
    const cur = tgRoom && String(tgRoom.chat_id);
    box.innerHTML = '<p class="a-sub">견적 알림을 받을 방을 고르세요. 하나개 예약 방은 고르지 마세요.</p>' + groups.map(c => `
      <div class="tg-chat">
        <div><b>${esc(c.name || '(이름 없음)')}</b><span><code>${esc(String(c.id))}</code></span></div>
        ${String(c.id) === cur ? '<span class="a-pill ok">연결됨</span>'
          : `<button class="a-btn" type="button" data-tg-pick="${esc(String(c.id))}" data-tg-name="${esc(c.name || '')}">이 방으로 받기</button>`}
      </div>`).join('');
    box.querySelectorAll('[data-tg-pick]').forEach(b => b.addEventListener('click', () => {
      if (!confirm(`"${b.dataset.tgName}" 방으로 견적 문의 알림을 받을까요?`)) return;
      setTgRoom(b.dataset.tgPick, false, '연결했습니다. 아래 "시험 알림 보내기"로 확인해 주세요.', b.dataset.tgName);
      box.innerHTML = '';
    }));
  });

  // ---------- 미리보기용 예시 ----------
  function demoRows() {
    const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    const ago = m => new Date(Date.now() - m * 60000).toISOString();
    return [
      { id: '1', ref_code: 'Q260930-1024', created_at: ago(12), status: 'new', service: '기업 전세', trip_type: '왕복', depart_date: day(21), return_date: day(22), depart_time: '08:00', origin: '서울 강남구 테헤란로 본사', destination: '강원 평창 리조트', passengers: 130, wheelchairs: 0, vehicle_type: '우등 4대 + 대형 1대', vehicle_count: null, org_name: '(예시) 한빛테크', org_dept: '인사팀', contact_name: '김민지', phone: '01012345678', email: 'hr@example.com', message: '1박 2일 워크숍입니다. 짐이 많아요.', source: 'web' },
      { id: '2', ref_code: 'Q260930-5531', created_at: ago(95), status: 'new', service: '휠체어 리프트', trip_type: '왕복', depart_date: day(9), depart_time: '09:30', origin: '마포구 장애인복지관', destination: '인천 을왕리', passengers: 24, wheelchairs: 2, route: { able_people: 19, disabled_people: 5, power_chairs: 2, guide_dogs: 1 }, vehicle_type: '우등 리프트', org_name: '(예시) 마포복지관', contact_name: '이정훈', phone: '0231234567', message: '전동휠체어 2대 포함', source: 'fleet:lift-standard' },
      { id: '3', ref_code: 'Q260929-8812', created_at: ago(1500), status: 'contacted', service: '통근·통학 셔틀', trip_type: '정기 운행', depart_date: day(30), return_date: day(395), depart_time: '07:20', return_time: '18:10', origin: '일산 대화역', destination: '파주 LCD 산업단지', waypoints: '주엽역 07:35', route: { origin: { name: '일산 대화역', address: '경기 고양시 일산서구 중앙로 1569', detail: '5번 출구 앞 버스정류장 뒤쪽', time: '07:20' }, destination: { name: '파주 LCD 산업단지', address: '경기 파주시 월롱면 엘지로 245', time: '18:10' }, waypoints: [{ name: '주엽역', address: '경기 고양시 일산서구 중앙로 1430', time: '07:35', fixed: true }], arrive_by: '08:20', return_arrive_by: '19:20', return_waypoints: [{ name: '주엽역', address: '경기 고양시 일산서구 중앙로 1430', time: '18:40' }], return_waypoints_text: '주엽역 18:40', return_destination: { name: '일산 마두역', address: '경기 고양시 일산동구 중앙로 1180' }, return_destination_text: '일산 마두역', regular: { mode: '왕복', days: '월화수목금' } }, passengers: 40, wheelchairs: 0, vehicle_type: '대형', vehicle_count: 2, org_name: '(예시) 파주정밀', contact_name: '박서준', phone: '01098765432', admin_memo: '월 단가 문의, 다음주 재통화', source: 'web' },
      { id: '4', ref_code: 'Q260926-3307', created_at: ago(6000), status: 'quoted', service: 'VIP 의전·행사', trip_type: '편도', depart_date: day(5), depart_time: '17:00', origin: '인천공항 T2', destination: '서울 신라호텔', passengers: 18, wheelchairs: 0, vehicle_type: '리무진', org_name: '(예시) 국제학회 사무국', contact_name: 'Olivia Kim', phone: '01055556666', email: 'office@example.org', source: 'web' },
      { id: '5', ref_code: 'Q260920-9981', created_at: ago(14000), status: 'won', service: '관광·여행', trip_type: '왕복', depart_date: day(-3), origin: '고양시청', destination: '설악산', passengers: 44, wheelchairs: 0, contact_name: '최영자', phone: '01011112222', admin_memo: '계약 완료 · 대형 1대', source: 'web' },
    ];
  }

  boot();
})();

// 날짜 칸: 크롬은 연도를 여섯 자리까지 받아서 네 자리를 넣어도 '월'로 넘어가지 않음 → 끝 날짜를 정해 네 자리로 맞춤 (나중에 그려지는 칸도 자동)
(() => {
  const fix = root => root.querySelectorAll && root.querySelectorAll('input[type=date]:not([max]), input[type=month]:not([max])').forEach(e => { e.max = e.type === 'month' ? '9999-12' : '9999-12-31'; });
  fix(document);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && fix(n.parentNode || n)))).observe(document.body, { childList: true, subtree: true });
  // 2월 30일 같은 없는 날짜는 빈칸으로 저장되므로, 칸을 벗어날 때 알려 주고 저장도 막음
  const MSG = '날짜 확인 부탁드립니다.';
  document.addEventListener('focusout', e => { if (e.target.matches && e.target.matches('input[type=date], input[type=month]') && e.target.validity.badInput) window.HADMIN.toast(MSG); });
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button'); if (!b || !/저장|넣기/.test(b.textContent)) return;
    const bad = [...document.querySelectorAll('input[type=date], input[type=month]')].find(x => x.offsetParent && x.validity.badInput); if (!bad) return;
    e.preventDefault(); e.stopImmediatePropagation(); bad.focus(); window.HADMIN.toast(MSG);
  }, true);
})();
