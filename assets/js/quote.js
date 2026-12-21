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
  function syncWheelchair() {
    const lift = checked('service') === '휠체어 리프트' || $('vehicle_type').value === '휠체어 리프트';
    $('wheelchairField').hidden = !lift;
    if (lift && !$('vehicle_type').value) $('vehicle_type').value = '휠체어 리프트';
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
    $('returnTimeField').hidden = oneWay || regOneWay;
    if (oneWay || regOneWay) $('return_time').value = '';
    $('returnTimeLabel').textContent = regular ? '돌아오는 편 출발 시간' : '복귀 출발 시간';
    $('depart_time').previousElementSibling.textContent = regular ? '가는 편 출발 시간' : '출발 시간';
    const note = $('dateNote');
    note.textContent = regular ? '종료일이 정해지지 않았으면 비워 두셔도 됩니다.'
      : oneWay ? '' : '당일 왕복이면 복귀일은 비워 두셔도 됩니다.';
    note.hidden = !note.textContent;
  }

  // 경유지: 여러 곳 추가
  const WP_MAX = 8;
  let wpSeq = 0;
  function renumberWp() {
    const items = [...$('wpList').children];
    items.forEach((el, i) => { el.querySelector('.q-stop-head b').textContent = `경유지 ${i + 1}`; });
    $('wpAdd').hidden = items.length >= WP_MAX;
  }
  function addWaypoint() {
    if ($('wpList').children.length >= WP_MAX) return;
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
        <div class="q-field">
          <label for="wp_time_${n}">경유지 출발 시간</label>
          <input type="time" id="wp_time_${n}" class="wp-time" step="600" />
        </div>
      </div>`;
    el.querySelector('.q-wp-del').addEventListener('click', () => { el.remove(); renumberWp(); });
    $('wpList').appendChild(el);
    renumberWp();
    el.querySelector('.wp-name').focus();
  }
  $('wpAdd').addEventListener('click', addWaypoint);
  const waypointList = () => [...$('wpList').children].map(el => ({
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

  // 인원 → 필요 대수 안내
  function syncHint() {
    const n = parseInt($('passengers').value, 10);
    const hint = $('busHint');
    if (!n || n < 1) { hint.hidden = true; return; }
    const big = Math.ceil(n / 44);
    hint.textContent = n <= 44
      ? `${n}명이면 대형버스 1대로 운행할 수 있습니다. (우등은 28석 기준)`
      : `${n}명이면 대형버스(44석) 기준 약 ${big}대가 필요합니다.`;
    hint.hidden = false;
  }
  form.addEventListener('change', e => {
    if (e.target.name === 'service' || e.target.id === 'vehicle_type') syncWheelchair();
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
  function validate() {
    const errs = [];
    const need = [
      ['depart_date', checked('trip_type') === '정기 운행' ? '운행 시작일을 선택해 주세요' : '출발일을 선택해 주세요'],
      ['passengers', '탑승 인원을 입력해 주세요'],
      ['contact_name', '담당자 성함을 입력해 주세요'],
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
    const wps = waypointList();
    const place = (n, a) => vid(n) || vid(a);
    const route = {
      origin: { name: vid('origin'), address: vid('origin_addr'), time: vid('depart_time') },
      destination: { name: vid('destination'), address: vid('dest_addr'), time: vid('return_time') },
      waypoints: wps,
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
      return_time: val('return_time'),
      origin: place('origin', 'origin_addr'),
      destination: place('destination', 'dest_addr'),
      waypoints: wps.map(w => (w.name || w.address) + (w.time ? ` ${w.time}` : '')).join(' → '),
      route,
      passengers: val('passengers'),
      wheelchairs: $('wheelchairField').hidden ? '' : val('wheelchairs'),
      vehicle_type: val('vehicle_type'),
      vehicle_count: val('vehicle_count'),
      org_name: val('org_name'),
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
      ['일정', date + (p.depart_time ? ` ${p.depart_time} 출발` : '') + (p.return_time ? ` · ${p.return_time} 복귀 출발` : '')],
      ['경로', [p.origin, ...r.waypoints.map(w => w.name || w.address), p.destination].join(' → ')],
      ['인원', `${p.passengers}명` + (p.wheelchairs && +p.wheelchairs > 0 ? ` (휠체어 ${p.wheelchairs}명)` : '')],
      ['담당자', `${p.contact_name} · ${p.phone}`],
    ];
    $('doneSummary').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    document.querySelector('.quote-section').hidden = true;
    document.querySelector('.page-hero').hidden = true;
    $('quoteDone').hidden = false;
    window.scrollTo({ top: 0 });
  }
})();
