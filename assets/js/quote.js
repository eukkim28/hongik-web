// 견적 문의 폼
(function () {
  const form = document.getElementById('quoteForm');
  if (!form) return;
  const $ = id => document.getElementById(id);
  const val = name => (form.elements[name] && form.elements[name].value || '').trim();
  const vid = id => ($(id) && $(id).value || '').trim();
  const checked = name => (form.querySelector(`input[name="${name}"]:checked`) || {}).value || '';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // 오늘 이전 날짜 선택 방지
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $('depart_date').min = today;
  $('return_date').min = today;
  $('depart_date').addEventListener('change', () => {
    $('return_date').min = $('depart_date').value || today;
    if ($('return_date').value && $('return_date').value < $('depart_date').value) $('return_date').value = '';
  });

  // 시간 고르기: '오전 9시' + '30분'을 목록에서 선택 (오전·오후를 따로 고르지 않아도 됨)
  const HOURS = [['오전', [5, 6, 7, 8, 9, 10, 11]], ['오후', [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]], ['새벽', [0, 1, 2, 3, 4]]];
  const hourKo = h => h === 0 ? '밤 12시 (자정)' : h < 5 ? `새벽 ${h}시` : h < 12 ? `오전 ${h}시` : h === 12 ? '낮 12시' : `오후 ${h - 12}시`;
  const timeKo = t => { const [h, m] = String(t).split(':'); return t ? hourKo(+h).replace(' (자정)', '') + (+m ? ` ${+m}분` : '') : ''; };
  const p2 = n => String(n).padStart(2, '0');
  function mountTime(box) {
    const out = box.querySelector('input[type="hidden"]');
    const h = document.createElement('select'), m = document.createElement('select');
    h.id = out.id + '_h'; m.id = out.id + '_m';
    m.setAttribute('aria-label', '분');
    h.innerHTML = '<option value="">시간 선택</option>' + HOURS.map(([g, list]) => `<optgroup label="${g}">${list.map(n => `<option value="${p2(n)}">${hourKo(n)}</option>`).join('')}</optgroup>`).join('');
    m.innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${p2(i * 5)}">${p2(i * 5)}분</option>`).join('');
    const sync = () => { m.disabled = !h.value; if (!h.value) m.value = '00'; out.value = h.value ? `${h.value}:${m.value}` : ''; };
    h.addEventListener('change', sync); m.addEventListener('change', sync);
    box.append(h, m); sync();
  }
  form.querySelectorAll('.q-time').forEach(mountTime);

  // 차량 안내 페이지에서 넘어온 경우 미리 선택 (?vehicle=lift-mid 등)
  const params = new URLSearchParams(location.search);
  const VEHICLE = { premium: '우등·리무진', limousine: '우등·리무진', standard: '대형' };
  const v = params.get('vehicle') || '';
  const vtype = params.get('vtype') || (v.startsWith('lift') ? 'lift' : v);
  if (vtype === 'lift') {
    $('vehicle_type').value = '휠체어 리프트';
    form.querySelector('input[name="service"][value="휠체어 리프트"]').checked = true;
  } else if (VEHICLE[vtype]) {
    $('vehicle_type').value = VEHICLE[vtype];
  }
  const trip = params.get('trip');
  const tripTitle = params.get('tripTitle');
  if (tripTitle) $('message').value = `관심 여행상품: ${tripTitle}
`;
  const svc = params.get('service');
  if (svc) {
    const r = form.querySelector(`input[name="service"][value="${CSS.escape(svc)}"]`);
    if (r) r.checked = true;
  }
  // 통근·통학 셔틀은 정기 운행으로 시작
  if (checked('service') === '통근·통학 셔틀') form.querySelector('input[name="trip_type"][value="정기 운행"]').checked = true;

  // 휠체어 인원 칸: 리프트 서비스/차량을 고르면 표시
  let autoLift = false;   // 1번에서 리프트를 골라 희망 차량이 저절로 채워졌는지
  function syncWheelchair() {
    const lift = checked('service') === '휠체어 리프트' || $('vehicle_type').value === '휠체어 리프트';
    $('wheelchairField').hidden = !lift;
    if (lift && !$('vehicle_type').value) { $('vehicle_type').value = '휠체어 리프트'; autoLift = true; }
  }

  // 운행 형태별 화면: 왕복 / 편도 / 정기 운행
  const setLabel = (id, text, req) => { $(id).innerHTML = esc(text) + (req ? ' <em>*</em>' : ''); };
  function syncTrip() {
    const type = checked('trip_type');
    const regular = type === '정기 운행';
    const oneWay = type === '편도';
    const regOneWay = regular && checked('reg_mode') === '편도';
    setLabel('departDateLabel', regular ? '운행 시작일' : '출발일', true);
    setLabel('returnDateLabel', regular ? '운행 종료일' : '복귀일', false);
    $('returnField').hidden = oneWay;
    if (oneWay) $('return_date').value = '';
    $('regModeField').hidden = !regular;
    $('daysField').hidden = !regular;
    const back = !oneWay && !regOneWay;
    $('backSection').hidden = !back;
    $('goLeg').hidden = !back;
    const note = $('dateNote');
    note.textContent = regular ? '종료일이 정해지지 않았으면 비워 두셔도 됩니다.'
      : oneWay ? '' : '당일 왕복이면 복귀일은 비워 두셔도 됩니다.';
    note.hidden = !note.textContent;
    syncBack();
  }
  const hasBack = () => !$('backSection').hidden;

  // 돌아오는 편: 입력한 장소 이름과 복귀일을 그대로 보여 줌
  const dayKo = s => { const d = new Date(s + 'T00:00:00'); return `${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})`; };
  function syncBack() {
    const from = vid('destination') || vid('dest_addr'), to = vid('origin') || vid('origin_addr');
    $('backFrom').textContent = from ? `${from}에서 다시 출발` : '목적지에서 다시 출발';
    $('backTo').textContent = to ? `${to} 도착` : '출발지에 도착';
    const dep = $('depart_date').value, ret = $('return_date').value;
    $('backDate').textContent = checked('trip_type') !== '왕복' || !dep ? '' : ret && ret !== dep ? dayKo(ret) : `${dayKo(dep)} 당일`;
    $('rwpCopy').hidden = !waypointList('wpList').length || $('rwpList').children.length > 0;
  }
  form.addEventListener('input', syncBack);
  form.addEventListener('change', syncBack);

  // 경유지: 여러 곳 추가
  const WP_MAX = 8;
  let wpSeq = 0;
  const ADD_BTN = { wpList: 'wpAdd', rwpList: 'rwpAdd' };   // 가는 편 · 돌아오는 편
  function renumberWp(listId) {
    const items = [...$(listId).children];
    items.forEach((el, i) => { el.querySelector('.q-stop-head b').textContent = `경유지 ${i + 1}`; });
    $(ADD_BTN[listId]).hidden = items.length >= WP_MAX;
    syncBack();
  }
  function addWaypoint(listId, preset) {
    if ($(listId).children.length >= WP_MAX) return;
    const n = ++wpSeq;
    const el = document.createElement('div');
    el.className = 'q-stop q-wp';
    el.innerHTML = `
      <div class="q-stop-head"><b>경유지</b><button type="button" class="q-wp-del">삭제</button></div>
      <div class="q-stop-grid">
        <div class="q-field">
          <label for="wp_name_${n}">장소명</label>
          <input type="text" id="wp_name_${n}" class="wp-name" placeholder="예: ○○역 1번 출구" maxlength="100" autocomplete="off" />
        </div>
        <div class="q-field">
          <label for="wp_addr_${n}">주소</label>
          <div class="q-addr"><input type="text" id="wp_addr_${n}" class="wp-addr" placeholder="도로명 또는 지번 주소" maxlength="150" autocomplete="off" /><button type="button" class="q-addr-btn" data-addr="wp_addr_${n}" data-name="wp_name_${n}">주소 검색</button></div>
        </div>
        <div class="q-field q-time-field">
          <label for="wp_time_${n}_h">경유지에서 출발하는 시간</label>
          <div class="q-time"><input type="hidden" id="wp_time_${n}" class="wp-time" /></div>
        </div>
      </div>`;
    mountTime(el.querySelector('.q-time'));
    el.querySelector('.q-wp-del').addEventListener('click', () => { el.remove(); renumberWp(listId); });
    if (preset) { el.querySelector('.wp-name').value = preset.name; el.querySelector('.wp-addr').value = preset.address; }
    $(listId).appendChild(el);
    renumberWp(listId);
    if (!preset) el.querySelector('.wp-name').focus();
  }
  $('wpAdd').addEventListener('click', () => addWaypoint('wpList'));
  $('rwpAdd').addEventListener('click', () => addWaypoint('rwpList'));
  // 가는 편 경유지를 거꾸로(돌아오는 순서로) 넣기. 시간은 달라서 비워 둠
  $('rwpCopy').addEventListener('click', () => waypointList('wpList').reverse().forEach(w => addWaypoint('rwpList', w)));
  const waypointList = listId => [...$(listId).children].map(el => ({
    name: el.querySelector('.wp-name').value.trim(),
    address: el.querySelector('.wp-addr').value.trim(),
    time: el.querySelector('.wp-time').value,
  })).filter(w => w.name || w.address);

  // 주소 검색 (카카오 우편번호 서비스, 키 불필요)
  let postcodeReady;
  function loadPostcode() {
    if (window.daum && window.daum.Postcode) return Promise.resolve();
    if (!postcodeReady) postcodeReady = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
      s.onload = ok; s.onerror = () => { postcodeReady = null; fail(); };
      document.head.appendChild(s);
    });
    return postcodeReady;
  }
  function closeAddr() { $('addrModal').hidden = true; $('addrEmbed').innerHTML = ''; document.body.style.overflow = ''; }
  async function openAddr(addrId, nameId) {
    try { await loadPostcode(); } catch (e) { $(addrId).focus(); return; }
    $('addrModal').hidden = false;
    document.body.style.overflow = 'hidden';
    new window.daum.Postcode({
      width: '100%', height: '100%',
      oncomplete(d) {
        const addr = d.roadAddress || d.jibunAddress || d.address;
        $(addrId).value = addr + (d.buildingName ? ` (${d.buildingName})` : '');
        const nm = $(nameId);
        if (nm && !nm.value.trim() && d.buildingName) nm.value = d.buildingName;
        fieldError($(addrId), '');
        syncBack();
        closeAddr();
        $(addrId).focus();
      },
    }).embed($('addrEmbed'), { autoClose: false });
  }
  form.addEventListener('click', e => {
    const b = e.target.closest('.q-addr-btn');
    if (b) openAddr(b.dataset.addr, b.dataset.name);
  });
  $('addrClose').addEventListener('click', closeAddr);
  $('addrModal').addEventListener('click', e => { if (e.target === $('addrModal')) closeAddr(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('addrModal').hidden) closeAddr(); });

  // 인원 → 필요 대수 안내: 우등만 · 대형만 · 우등+대형 조합 (누르면 희망 차량·대수에 들어감)
  const SEAT = { premium: 28, standard: 44 }, COMBO = '우등+대형 조합';
  // 둘 다 1대 이상 쓰면서 대수가 가장 적은 조합. 대수가 같으면 남는 좌석이 가장 적은 쪽
  function comboFor(n) {
    for (let total = 2; ; total++) {
      for (let p = total - 1; p >= 1; p--) if (p * SEAT.premium + (total - p) * SEAT.standard >= n) return { p, s: total - p };
    }
  }
  const comboText = c => `우등 ${c.p}대 + 대형 ${c.s}대`;
  let autoCount = false;   // 필요 대수를 안내에서 골라 채웠는지 (직접 고치면 해제)
  const isLift = () => checked('service') === '휠체어 리프트' || $('vehicle_type').value === '휠체어 리프트';
  function plans(n) {
    const list = [
      { type: '우등·리무진', title: '우등·리무진', seat: '28인승', count: Math.ceil(n / SEAT.premium) },
      { type: '대형', title: '대형', seat: '44인승', count: Math.ceil(n / SEAT.standard) },
    ].map(x => ({ ...x, text: `${x.count}대` }));
    if (n > SEAT.standard) { const c = comboFor(n); list.push({ type: COMBO, title: '우등 + 대형', seat: '조합', count: c.p + c.s, text: comboText(c) }); }
    return list;
  }
  function syncHint() {
    const n = parseInt($('passengers').value, 10), ok = n >= 1 && n <= 5000, lift = isLift();
    $('busPlan').hidden = !ok || lift;
    $('busHint').hidden = !ok || !lift;
    if (!ok) return;
    if (lift) { $('busHint').textContent = '리프트 버스는 휠체어 이용 인원에 따라 좌석 수가 달라집니다. 인원을 확인한 뒤 차량과 대수를 안내해 드립니다.'; return; }
    const list = plans(n), cur = $('vehicle_type').value, hit = list.find(x => x.type === cur);
    if (autoCount && hit) $('vehicle_count').value = hit.count;
    $('busPlan').innerHTML = `<p class="q-plan-title"><b>${n.toLocaleString()}명</b> 기준 필요 대수</p>
      <div class="q-plan-list">${list.map(x => `<button type="button" class="q-plan-item${x.type === cur ? ' on' : ''}" data-plan="${x.type}" aria-pressed="${x.type === cur}"><span>${x.title} <small>${x.seat}</small></span><b>${x.text}</b></button>`).join('')}</div>
      <p class="q-plan-note">누르시면 희망 차량과 필요 대수에 바로 들어갑니다.</p>`;
  }
  $('busPlan').addEventListener('click', e => {
    const b = e.target.closest('[data-plan]'); if (!b) return;
    $('vehicle_type').value = b.dataset.plan; autoCount = true;
    syncHint();
    $('busPlan').querySelector('.on').focus();
  });
  $('vehicle_count').addEventListener('input', () => { autoCount = false; });
  // 조합을 고르고 대수가 안내와 같으면 '우등 2대 + 대형 1대'처럼 구체적으로 보냄
  function vehicleTypeOut() {
    const t = val('vehicle_type'), n = parseInt(val('passengers'), 10);
    if (t !== COMBO || !(n > SEAT.standard)) return t;
    const c = comboFor(n), cnt = val('vehicle_count');
    return !cnt || +cnt === c.p + c.s ? comboText(c) : t;
  }
  form.addEventListener('change', e => {
    // 리프트를 골랐다가 다른 운행으로 바꾸면, 저절로 채워진 희망 차량은 비움
    if (e.target.id === 'vehicle_type') autoLift = false;
    if (e.target.name === 'service' && autoLift && e.target.value !== '휠체어 리프트') { $('vehicle_type').value = ''; autoLift = false; }
    if (e.target.name === 'service' || e.target.id === 'vehicle_type') { syncWheelchair(); syncHint(); }
    if (e.target.name === 'service' && e.target.value === '통근·통학 셔틀') {
      form.querySelector('input[name="trip_type"][value="정기 운행"]').checked = true;
      syncTrip();
    }
    if (e.target.name === 'trip_type' || e.target.name === 'reg_mode') syncTrip();
  });
  $('passengers').addEventListener('input', syncHint);
  syncWheelchair(); syncTrip();

  // 연락처 자동 하이픈
  $('phone').addEventListener('input', e => {
    const d = e.target.value.replace(/\D/g, '').slice(0, 11);
    e.target.value = d.length < 4 ? d
      : d.length < 8 ? `${d.slice(0, 3)}-${d.slice(3)}`
      : d.startsWith('02') && d.length <= 10 ? `${d.slice(0, 2)}-${d.slice(2, d.length - 4)}-${d.slice(-4)}`
      : `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
  });

  // 검증
  function fieldError(el, msg) {
    const box = el.closest('.q-field') || el.closest('.q-agree');
    box.classList.toggle('invalid', !!msg);
    let m = box.querySelector('.q-msg');
    if (msg) {
      if (!m) { m = document.createElement('span'); m.className = 'q-msg'; box.appendChild(m); }
      m.textContent = msg;
    } else if (m) m.remove();
  }
  // 연락처: 회사·단체 / 개인 (개인이면 회사·부서 칸을 숨기고 보내지 않음)
  const isPerson = () => checked('customer_type') === '개인';
  function syncCustomer() {
    const person = isPerson();
    $('orgField').hidden = $('deptField').hidden = person;
    setLabel('contactLabel', person ? '성함' : '담당자 성함', true);
    if (person) fieldError($('org_name'), '');
    fieldError($('contact_name'), '');
  }
  form.querySelectorAll('input[name="customer_type"]').forEach(r => r.addEventListener('change', syncCustomer));
  syncCustomer();

  function validate() {
    const errs = [];
    const need = [
      ['depart_date', checked('trip_type') === '정기 운행' ? '운행 시작일을 선택해 주세요' : '출발일을 선택해 주세요'],
      ['passengers', '탑승 인원을 입력해 주세요'],
      ...(isPerson() ? [] : [['org_name', '회사·단체명을 입력해 주세요']]),
      ['contact_name', isPerson() ? '성함을 입력해 주세요' : '담당자 성함을 입력해 주세요'],
    ];
    need.forEach(([id, msg]) => {
      const bad = !$(id).value.trim();
      fieldError($(id), bad ? msg : '');
      if (bad) errs.push($(id));
    });
    // 출발지·목적지: 장소명이나 주소 중 하나는 필요
    [['origin', 'origin_addr', '출발지'], ['destination', 'dest_addr', '목적지']].forEach(([n, a, label]) => {
      const bad = !vid(n) && !vid(a);
      fieldError($(n), bad ? `${label} 장소명이나 주소를 입력해 주세요` : '');
      if (bad) errs.push($(n));
    });
    if (checked('trip_type') === '정기 운행') {
      const bad = !form.querySelector('input[name="run_days"]:checked');
      fieldError($('daysField').querySelector('input'), bad ? '운행 요일을 하나 이상 선택해 주세요' : '');
      if (bad) errs.push($('daysField').querySelector('input'));
    }
    const digits = $('phone').value.replace(/\D/g, '');
    const badPhone = digits.length < 9 || digits.length > 11;
    fieldError($('phone'), badPhone ? '연락 가능한 번호를 입력해 주세요' : '');
    if (badPhone) errs.push($('phone'));
    const email = $('email').value.trim();
    const badEmail = email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    fieldError($('email'), badEmail ? '이메일 형식을 확인해 주세요' : '');
    if (badEmail) errs.push($('email'));
    fieldError($('agree'), $('agree').checked ? '' : '개인정보 수집·이용에 동의해 주세요');
    if (!$('agree').checked) errs.push($('agree'));
    return errs;
  }
  form.addEventListener('input', e => {
    const box = e.target.closest('.invalid');
    if (box) fieldError(e.target, '');
  });

  const ERR = {
    INVALID_NAME: '담당자 성함을 확인해 주세요.',
    INVALID_PHONE: '연락처를 확인해 주세요.',
    INVALID_ROUTE: '출발지와 목적지를 입력해 주세요.',
    TOO_LONG: '입력 내용이 너무 깁니다. 줄여서 다시 보내 주세요.',
    TOO_MANY: '짧은 시간에 요청이 많습니다. 잠시 후 다시 시도하시거나 전화로 문의해 주세요.',
  };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    $('formError').hidden = true;
    if (form.elements.website.value) return; // 스팸 봇
    const errs = validate();
    if (errs.length) { errs[0].focus(); errs[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }

    const type = checked('trip_type');
    const regular = type === '정기 운행';
    const wps = waypointList('wpList');
    const back = hasBack();
    const rwps = back ? waypointList('rwpList') : [];
    const stopsText = list => list.map(w => (w.name || w.address) + (w.time ? ` ${w.time}` : '')).join(' → ');
    const returnTime = back ? vid('return_time') : '';
    const place = (n, a) => vid(n) || vid(a);
    const route = {
      origin: { name: vid('origin'), address: vid('origin_addr'), time: vid('depart_time') },
      destination: { name: vid('destination'), address: vid('dest_addr'), time: returnTime },
      waypoints: wps,
      return_waypoints: rwps,
      return_waypoints_text: stopsText(rwps),
    };
    if (regular) {
      route.regular = {
        mode: checked('reg_mode'),
        days: [...form.querySelectorAll('input[name="run_days"]:checked')].map(i => i.value).join(''),
      };
    }
    const payload = {
      service: checked('service'),
      trip_type: type,
      depart_date: val('depart_date'),
      return_date: val('return_date'),
      depart_time: val('depart_time'),
      return_time: returnTime,
      origin: place('origin', 'origin_addr'),
      destination: place('destination', 'dest_addr'),
      waypoints: stopsText(wps),
      route,
      passengers: val('passengers'),
      wheelchairs: $('wheelchairField').hidden ? '' : val('wheelchairs'),
      vehicle_type: vehicleTypeOut(),
      vehicle_count: val('vehicle_count') || (/^우등 (\d+)대 \+ 대형 (\d+)대$/.exec(vehicleTypeOut()) || []).slice(1).reduce((x, y) => x + +y, 0) || '',
      org_name: isPerson() ? '' : val('org_name'),
      org_dept: isPerson() ? '' : val('org_dept'),
      contact_name: val('contact_name'),
      phone: val('phone'),
      email: val('email'),
      message: val('message'),
      source: trip ? `travel:${trip}` : v ? `fleet:${v}` : (document.referrer.includes('fleet') ? 'fleet' : 'web'),
    };

    const btn = $('submitBtn');
    btn.disabled = true; btn.textContent = '보내는 중…';
    try {
      const { data, error } = await window.HONGIK_SB.rpc('submit_quote_request', { p: payload });
      if (error) throw error;
      showDone(data, payload);
    } catch (err) {
      const key = Object.keys(ERR).find(k => String(err.message || '').includes(k));
      $('formError').textContent = key ? ERR[key] : '전송 중 문제가 생겼습니다. 잠시 후 다시 시도하시거나 02-3141-8500으로 연락 주세요.';
      $('formError').hidden = false;
      btn.disabled = false; btn.textContent = '견적 요청하기';
    }
  });

  function showDone(code, p) {
    $('doneCode').textContent = code;
    const r = p.route;
    const date = p.return_date && p.return_date !== p.depart_date ? `${p.depart_date} ~ ${p.return_date}` : p.depart_date;
    const rows = [
      ['운행', `${p.service} · ${p.trip_type}` + (r.regular ? ` (${r.regular.days} · ${r.regular.mode})` : '')],
      ['일정', date],
      [hasBack() ? '가는 편' : '경로', [p.origin, ...r.waypoints.map(w => w.name || w.address), p.destination].join(' → ') + (p.depart_time ? ` · ${timeKo(p.depart_time)} 출발` : '')],
      ...(hasBack() ? [['돌아오는 편', [p.destination, ...r.return_waypoints.map(w => w.name || w.address), p.origin].join(' → ') + (p.return_time ? ` · ${timeKo(p.return_time)} 출발` : '')]] : []),
      ['인원', `${p.passengers}명` + (p.wheelchairs && +p.wheelchairs > 0 ? ` (휠체어 ${p.wheelchairs}명)` : '')],
      ...(p.vehicle_type ? [['희망 차량', p.vehicle_type + (p.vehicle_count && !p.vehicle_type.includes('대 +') ? ` ${p.vehicle_count}대` : '')]] : []),
      ...(p.org_name ? [['회사·단체', [p.org_name, p.org_dept].filter(Boolean).join(' · ')]] : []),
      [p.org_name ? '담당자' : '성함', `${p.contact_name} · ${p.phone}`],
    ];
    $('doneSummary').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    document.querySelector('.quote-section').hidden = true;
    document.querySelector('.page-hero').hidden = true;
    $('quoteDone').hidden = false;
    window.scrollTo({ top: 0 });
  }
})();
