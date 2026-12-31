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
    if (sameDay()) $('return_date').value = $('depart_date').value;   // 당일 왕복이면 출발일을 따라감
  });

  // 시간 입력칸은 time-input.js (관리자와 같이 씀)
  const { timeKo } = window.HTIME;
  const timeBoxes = [];
  function mountTime(box, onChange) {
    const t = window.HTIME.mount(box, { onError: (h, msg) => fieldError(h, msg), onChange });
    timeBoxes.push(t);
    return t;
  }
  form.querySelectorAll('.q-time').forEach(b => mountTime(b));

  // 차량 안내 페이지에서 넘어온 경우 미리 선택 (?vehicle=lift-mid 등)
  const params = new URLSearchParams(location.search);
  const VEHICLE = { premium: '우등·리무진', limousine: '우등·리무진', standard: '대형', mid: '중형' };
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

  // 차량 안내에서 리프트 버스를 보고 온 경우 종류까지 미리 선택
  const LIFT = { 'lift-premium': '우등', 'lift-standard': '대형', 'lift-mid': '중형' };
  if (LIFT[v]) form.querySelector(`input[name="lift_type"][value="${LIFT[v]}"]`).checked = true;

  // 장애인·전동 휠체어·안내견 칸: 리프트 서비스/차량을 고르면 표시
  let autoLift = false;   // 1번에서 리프트를 골라 희망 차량이 저절로 채워졌는지
  let autoAid = false;    // 리프트를 골라 휠체어·안내견 칸이 저절로 열렸는지
  const AID = ['able_people', 'disabled_people', 'power_chairs', 'guide_dogs'];
  const aidNum = id => $('aidOn').checked ? Math.max(0, parseInt($(id).value, 10) || 0) : 0;
  const chairs = () => aidNum('power_chairs');
  // 비장애인·장애인은 적은 그대로 받음 (자리를 다 채우지 않고 가는 경우가 많아 저절로 채우지 않음). 합이 탑승 인원보다 많을 때만 알려 줌
  const overPeople = () => $('aidOn').checked && +$('passengers').value > 0 && aidNum('able_people') + aidNum('disabled_people') > +$('passengers').value;
  function checkPeople(show) {
    if (!overPeople()) fieldError($('disabled_people'), '');
    else if (show) fieldError($('disabled_people'), '비장애인과 장애인을 더한 수가 탑승 인원보다 많습니다');
    return overPeople();
  }
  ['passengers', 'able_people', 'disabled_people'].forEach(id => $(id).addEventListener('blur', () => checkPeople(true)));
  function syncWheelchair() {
    const lift = checked('service') === '휠체어 리프트' || $('vehicle_type').value === '휠체어 리프트';
    if (lift && !$('aidOn').checked) { $('aidOn').checked = autoAid = true; }
    else if (!lift && autoAid && !AID.some(aidNum)) { $('aidOn').checked = autoAid = false; }
    $('aidFields').hidden = !$('aidOn').checked;
    if ((checked('service') === '휠체어 리프트' || chairs()) && !$('vehicle_type').value) { $('vehicle_type').value = '휠체어 리프트'; autoLift = true; }
    else if (autoLift && checked('service') !== '휠체어 리프트' && !chairs()) { $('vehicle_type').value = ''; autoLift = false; }
  }
  $('aidOn').addEventListener('change', () => {
    autoAid = false; $('aidFields').hidden = !$('aidOn').checked;
    if ($('aidOn').checked) { if (chairs() && !$('vehicle_type').value) { $('vehicle_type').value = '휠체어 리프트'; autoLift = true; } $('able_people').focus(); }
    else if (autoLift && checked('service') !== '휠체어 리프트') { $('vehicle_type').value = ''; autoLift = false; }
    syncHint();
  });
  AID.forEach(id => $(id).addEventListener('input', () => {
    checkPeople();
    const lift = checked('service') === '휠체어 리프트';
    if (chairs() && !$('vehicle_type').value) { $('vehicle_type').value = '휠체어 리프트'; autoLift = true; }
    else if (!chairs() && autoLift && !lift) { $('vehicle_type').value = ''; autoLift = false; }
    syncHint();
  }));

  // 운행 형태별 화면: 왕복 / 편도 / 정기 운행
  const setLabel = (id, text, req) => { $(id).innerHTML = esc(text) + (req ? ' <em>*</em>' : ''); };
  // 당일 왕복 버튼: 켜면 복귀일 = 출발일. 복귀일을 다른 날로 고르면 저절로 꺼지고, 같은 날로 고르면 켜짐
  function sameDay() { return $('sameDay').getAttribute('aria-pressed') === 'true'; }
  function setSameDay(on) { $('sameDay').setAttribute('aria-pressed', on); }
  $('sameDay').addEventListener('click', () => {
    setSameDay(!sameDay());
    $('return_date').value = sameDay() ? $('depart_date').value : '';
    fieldError($('return_date'), '');
    syncBack();
  });
  $('return_date').addEventListener('change', () => {
    if (checked('trip_type') !== '왕복') return;
    const v = $('return_date').value;
    if (v) { setSameDay(v === $('depart_date').value); fieldError($('return_date'), ''); }
    else if (sameDay()) setSameDay(false);
    syncBack();
  });
  function syncTrip() {
    const type = checked('trip_type');
    const regular = type === '정기 운행';
    const oneWay = type === '편도';
    const regOneWay = regular && checked('reg_mode') === '편도';
    setLabel('departDateLabel', regular ? '운행 시작일' : '출발일', true);
    setLabel('returnDateLabel', regular ? '운행 종료일' : '복귀일', !regular);
    $('sameDay').hidden = type !== '왕복';
    $('returnField').classList.toggle('has-same', type === '왕복');
    if (type !== '왕복') { if (sameDay()) $('return_date').value = ''; setSameDay(false); fieldError($('return_date'), ''); }
    $('returnField').hidden = oneWay;
    if (oneWay) $('return_date').value = '';
    $('regModeField').hidden = !regular;
    $('daysField').hidden = !regular;
    const back = !oneWay && !regOneWay;
    $('backSection').hidden = !back;
    $('goLeg').hidden = !back;
    const note = $('dateNote');
    note.textContent = regular ? '종료일이 정해지지 않았으면 비워 두셔도 됩니다.' : '';
    note.hidden = !note.textContent;
    syncBack();
  }
  const hasBack = () => !$('backSection').hidden;
  const backEndOther = () => hasBack() && checked('back_end') === 'other';   // 돌아오는 편 도착지가 출발지와 다름

  // 돌아오는 편: 입력한 장소 이름과 복귀일을 그대로 보여 줌
  const dayKo = s => { const d = new Date(s + 'T00:00:00'); return `${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})`; };
  function syncBack() {
    const from = vid('destination') || vid('dest_addr'), other = checked('back_end') === 'other',
      to = other ? vid('back_end_name') || vid('back_end_addr') : vid('origin') || vid('origin_addr');
    $('backEndFields').hidden = !other;
    $('backFrom').textContent = from ? `${from}에서 다시 출발` : '목적지에서 다시 출발';
    $('backTo').textContent = to ? `${to} 도착` : other ? '도착할 곳을 적어 주세요' : '출발지에 도착';
    const dep = $('depart_date').value, ret = $('return_date').value;
    $('backDate').textContent = checked('trip_type') !== '왕복' || !dep || !ret ? '' : ret !== dep ? dayKo(ret) : `${dayKo(dep)} 당일`;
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
        <div class="q-field q-detail">
          <label for="wp_detail_${n}">상세 위치 <small>(선택)</small></label>
          <input type="text" id="wp_detail_${n}" class="wp-detail" placeholder="예: 2번 출구 앞 편의점 옆" maxlength="100" autocomplete="off" />
        </div>
        <div class="q-field q-time-field">
          <label for="wp_time_${n}_h">희망 출발 시간 <small>(선택)</small></label>
          <div class="q-time"><input type="hidden" id="wp_time_${n}" class="wp-time" /></div>
          <div class="q-fix" hidden>
            <div class="q-seg q-seg-sm q-seg-end" role="radiogroup" aria-label="시간 조정 가능 여부">
              <label><input type="radio" name="wp_fix_${n}" value="" checked /><span>조정 가능</span></label>
              <label><input type="radio" name="wp_fix_${n}" value="1" class="wp-fix" /><span>꼭 지켜야 함</span></label>
            </div>
            <p class="q-fix-note" hidden>도로 상황상 어려운 시간이면 담당자가 먼저 연락드리겠습니다.</p>
          </div>
        </div>
      </div>`;
    mountAddr(el.querySelector('.q-addr'));
    const fix = el.querySelector('.q-fix');
    mountTime(el.querySelector('.q-time'), v => { fix.hidden = !v; });
    fix.addEventListener('change', () => { fix.querySelector('.q-fix-note').hidden = !fix.querySelector('.wp-fix').checked; });
    el.querySelector('.q-wp-del').addEventListener('click', () => { el.remove(); renumberWp(listId); });
    if (preset) { el.querySelector('.wp-name').value = preset.name; el.querySelector('.wp-addr').value = preset.address; el.querySelector('.wp-detail').value = preset.detail || ''; }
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
    detail: el.querySelector('.wp-detail').value.trim(),
    time: el.querySelector('.wp-time').value,
    ...(el.querySelector('.wp-time').value && el.querySelector('.wp-fix').checked ? { fixed: true } : {}),
  // 상세 위치만 적은 경유지는 그것을 장소명으로 씀 (버려지지 않게)
  })).map(w => (w.name || w.address || !w.detail ? w : { ...w, name: w.detail, detail: '' })).filter(w => w.name || w.address);

  // 주소 검색 (카카오 우편번호 서비스, 키 불필요)
  // 카카오 우편번호 검색은 도로명·지번만 찾아서 '서울역'을 치면 역삼동이 나옴. 자주 쓰는 역·공항·터미널은 이름으로 바로 고르게 함
  // [이름, 주소, 다른 이름들] 주소는 2026-12-31 카카오 우편번호와 대조함
  const PLACES = [
    ['서울역', '서울 용산구 한강대로 405'],
    ['용산역', '서울 용산구 한강대로23길 55'],
    ['청량리역', '서울 동대문구 왕산로 214'],
    ['수서역 (SRT)', '서울 강남구 밤고개로 99', '수서역'],
    ['영등포역', '서울 영등포구 경인로 846'],
    ['광명역', '경기 광명시 광명역로 21'],
    ['행신역', '경기 고양시 덕양구 소원로 102'],
    ['수원역', '경기 수원시 팔달구 덕영대로 924'],
    ['서울고속버스터미널 (경부·영동)', '서울 서초구 신반포로 194', '고속터미널 강남고속버스터미널 경부터미널 고속버스터미널'],
    ['센트럴시티터미널 (호남)', '서울 서초구 신반포로 176', '고속터미널 호남터미널 센트럴시티 고속버스터미널'],
    ['동서울종합터미널', '서울 광진구 강변역로 50', '동서울터미널'],
    ['서울남부터미널', '서울 서초구 효령로 292', '남부터미널'],
    ['인천국제공항 제1여객터미널', '인천 영종구 공항로 272', '인천공항 인천공항1터미널 인천공항제1터미널'],
    ['인천국제공항 제2여객터미널', '인천 영종구 제2터미널대로 446', '인천공항 인천공항2터미널 인천공항제2터미널'],
    ['김포공항 국내선', '서울 강서구 하늘길 112', '김포공항 김포국제공항'],
    ['김포공항 국제선', '서울 강서구 하늘길 38', '김포공항 김포국제공항'],
    ['코엑스', '서울 강남구 영동대로 513', 'coex'],
    ['킨텍스 제1전시장', '경기 고양시 일산서구 킨텍스로 217-60', '킨텍스 kintex'],
    ['킨텍스 제2전시장', '경기 고양시 일산서구 킨텍스로 217-59', '킨텍스 kintex'],
    ['잠실종합운동장', '서울 송파구 올림픽로 25', '잠실운동장 잠실야구장'],
    ['롯데월드', '서울 송파구 올림픽로 240'],
    ['올림픽공원', '서울 송파구 올림픽로 424'],
    ['국회의사당', '서울 영등포구 의사당대로 1', '국회'],
    ['서울시청', '서울 중구 세종대로 110'],
    ['경복궁', '서울 종로구 사직로 161'],
    ['에버랜드', '경기 용인시 처인구 포곡읍 에버랜드로 199'],
    ['부산역', '부산 동구 중앙대로 206'],
    ['대전역', '대전 동구 중앙로 215'],
    ['동대구역', '대구 동구 동대구로 550'],
    ['강릉역', '강원특별자치도 강릉시 용지로 176'],
    ['오송역', '충북 청주시 흥덕구 오송읍 오송가락로 123'],
    ['천안아산역', '충남 아산시 배방읍 희망로 100'],
    ['전주역', '전북특별자치도 전주시 덕진구 동부대로 680'],
    ['광주송정역', '전남광주통합특별시 광산구 상무대로 201'],
    ['여수엑스포역', '전남광주통합특별시 여수시 망양로 2', '여수역'],
    ['김해국제공항', '부산 강서구 공항진입로 108', '김해공항'],
    ['제주국제공항', '제주특별자치도 제주시 공항로 2', '제주공항'],
  ];
  const QUICK = ['서울역', '용산역', '수서역', '고속터미널', '인천공항', '김포공항'];
  const flat = t => String(t || '').replace(/[\s()·]/g, '').toLowerCase();
  function findPlaces(text) {
    const q = flat(text);
    if (q.length < 2 || /[로길]\d/.test(q)) return [];   // '광명역로 21'처럼 주소를 친 경우는 제외
    return PLACES.filter(([n, , al]) => [n, ...(al || '').split(' ')].filter(Boolean).map(flat)
      .some(k => k === q || (q.length > 2 && k.startsWith(q)) || q.startsWith(k))).slice(0, 4);
  }
  let postcodeReady;
  function loadPostcode() {
    if (window.kakao && window.kakao.Postcode) return Promise.resolve();
    if (!postcodeReady) postcodeReady = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
      s.onload = ok; s.onerror = () => { postcodeReady = null; fail(); };
      document.head.appendChild(s);
    });
    return postcodeReady;
  }
  // 주소칸은 직접 치지 않고 검색으로만 채움 (틀린 주소 방지). 검색 창을 못 불러올 때만 직접 입력을 엶
  let addrManual = false;
  function mountAddr(wrap) {
    const input = wrap.querySelector('input'), box = document.createElement('div');
    box.className = 'q-addr-in';
    wrap.prepend(box); box.append(input);
    box.insertAdjacentHTML('beforeend', '<button type="button" class="q-addr-clear" aria-label="주소 지우기">×</button>');
    if (!addrManual) { input.readOnly = true; input.placeholder = '눌러서 주소 검색'; }
  }
  form.querySelectorAll('.q-addr').forEach(mountAddr);
  function allowManualAddr(id) {
    addrManual = true;
    form.querySelectorAll('.q-addr input').forEach(i => { i.readOnly = false; i.placeholder = '도로명 또는 지번 주소'; });
    $(id).focus();
  }
  function closeAddr() { $('addrModal').hidden = true; $('addrEmbed').innerHTML = ''; document.body.style.overflow = ''; }
  async function openAddr(addrId, nameId) {
    try { await loadPostcode(); } catch (e) { allowManualAddr(addrId); return; }
    const put = (addr, name) => {
      $(addrId).value = addr;
      const nm = $(nameId);
      if (nm && !nm.value.trim() && name) nm.value = name;
      fieldError($(addrId), '');
      syncBack();
      closeAddr();
      $(addrId).focus();
    };
    // 이름으로 찾은 곳을 주소 검색 결과 위에 보여 줌. 없으면 자주 찾는 곳 단추
    const showHits = text => {
      const box = $('addrHits'), hits = findPlaces(text);
      box.innerHTML = hits.length
        ? hits.map(p => `<button type="button" class="q-hit" data-i="${PLACES.indexOf(p)}"><span><b>${p[0]}</b><small>${p[1]}</small></span><i>선택</i></button>`).join('')
        : `<div class="q-quick"><span>자주 찾는 곳</span>${QUICK.map(t => `<button type="button" data-q="${t}">${t}</button>`).join('')}</div>`;
    };
    $('addrHits').onclick = e => {
      const hit = e.target.closest('[data-i]'), quick = e.target.closest('[data-q]');
      if (hit) { const p = PLACES[+hit.dataset.i]; put(p[1], p[0]); return; }
      if (!quick) return;
      const found = findPlaces(quick.dataset.q);
      if (found.length === 1) put(found[0][1], found[0][0]); else showHits(quick.dataset.q);
    };
    showHits($(nameId) ? $(nameId).value : '');
    $('addrModal').hidden = false;
    document.body.style.overflow = 'hidden';
    new window.kakao.Postcode({
      width: '100%', height: '100%',
      onsearch(d) { showHits(d.q); },
      oncomplete(d) {
        const addr = d.roadAddress || d.jibunAddress || d.address;
        put(addr + (d.buildingName ? ` (${d.buildingName})` : ''), d.buildingName);
      },
    }).embed($('addrEmbed'), { autoClose: false });
  }
  form.addEventListener('click', e => {
    const wrap = e.target.closest('.q-addr'); if (!wrap) return;
    const b = wrap.querySelector('.q-addr-btn'), input = wrap.querySelector('input');
    if (e.target.closest('.q-addr-clear')) { input.value = ''; syncBack(); input.focus(); return; }
    if (e.target.closest('.q-addr-btn') || (e.target === input && input.readOnly)) openAddr(b.dataset.addr, b.dataset.name);
  });
  form.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.readOnly && e.target.closest('.q-addr')) { e.preventDefault(); e.target.click(); }
  });
  $('addrClose').addEventListener('click', closeAddr);
  $('addrModal').addEventListener('click', e => { if (e.target === $('addrModal')) closeAddr(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('addrModal').hidden) closeAddr(); });

  // 인원 → 필요 대수 안내: 우등만 · 대형만 · 우등+대형 조합 (누르면 희망 차량·대수에 들어감)
  const SEAT = { premium: 28, standard: 44, mid: 24 }, COMBO = '우등+대형 조합';
  // 둘 다 1대 이상 쓰면서 대수가 가장 적은 조합. 대수가 같으면 남는 좌석이 가장 적은 쪽
  function comboFor(n) {
    for (let total = 2; ; total++) {
      for (let p = total - 1; p >= 1; p--) if (p * SEAT.premium + (total - p) * SEAT.standard >= n) return { p, s: total - p };
    }
  }
  // 고를 수 있는 조합들: 대형 1대부터 늘려 가며 필요한 우등 대수를 맞춤 (대수가 적은 순으로 최대 6개)
  function comboList(n) {
    const list = [];
    for (let s = 1; s <= Math.ceil(n / SEAT.standard); s++) {
      const p = Math.max(1, Math.ceil((n - s * SEAT.standard) / SEAT.premium));
      if (!list.length || list[list.length - 1].p !== p) list.push({ p, s });
    }
    return list.sort((a, b) => (a.p + a.s) - (b.p + b.s)).slice(0, 6).sort((a, b) => a.s - b.s);
  }
  let combo = null;   // 손님이 고르거나 고친 조합 (없으면 추천 조합)
  const curCombo = n => combo || comboFor(n);
  const comboText = c => `우등 ${c.p}대 + 대형 ${c.s}대`;
  let autoCount = false;   // 필요 대수를 안내에서 골라 채웠는지 (직접 고치면 해제)
  const isLift = () => checked('service') === '휠체어 리프트' || $('vehicle_type').value === '휠체어 리프트';
  function plans(n) {
    const list = [
      { type: '우등·리무진', title: '우등·리무진', seat: '28인승', count: Math.ceil(n / SEAT.premium) },
      { type: '대형', title: '대형', seat: '44인승', count: Math.ceil(n / SEAT.standard) },
    ].map(x => ({ ...x, text: `${x.count}대` }));
    // 중형은 한 대로 되는 인원이거나 손님이 직접 고른 경우에만
    if (n <= SEAT.mid || $('vehicle_type').value === '중형') { const c = Math.ceil(n / SEAT.mid); list.push({ type: '중형', title: '중형', seat: '24인승', count: c, text: `${c}대` }); }
    if (n > SEAT.standard || $('vehicle_type').value === COMBO) { const c = curCombo(n); list.push({ type: COMBO, title: '우등 + 대형', seat: '조합', count: c.p + c.s, text: comboText(c) }); }
    return list;
  }
  function syncHint() {
    const n = parseInt($('passengers').value, 10), ok = n >= 1 && n <= 5000, lift = isLift();
    $('liftField').hidden = $('vehicle_type').value !== '휠체어 리프트';
    $('busPlan').hidden = !ok || lift;
    $('busHint').hidden = !ok || !lift;
    const mixing = ok && !lift && $('vehicle_type').value === COMBO;
    $('vehicle_count').readOnly = mixing;   // 조합은 아래 − ＋ 로 바꿈 (합계가 저절로 들어감)
    if (mixing) autoCount = true;
    if (!ok) return;
    if (lift) { $('busHint').textContent = '리프트 버스는 전동 휠체어 대수에 따라 일반 좌석 수가 달라집니다. 확인한 뒤 차량과 대수를 안내해 드립니다.'; return; }
    const list = plans(n), cur = $('vehicle_type').value, hit = list.find(x => x.type === cur);
    if (autoCount && hit) $('vehicle_count').value = hit.count;
    $('busPlan').innerHTML = `<p class="q-plan-title"><b>${n.toLocaleString()}명</b> 기준 필요 대수</p>
      <div class="q-plan-list">${list.map(x => `<button type="button" class="q-plan-item${x.type === cur ? ' on' : ''}" data-plan="${x.type}" aria-pressed="${x.type === cur}"><span>${x.title} <small>${x.seat}</small></span><b>${x.text}</b></button>`).join('')}</div>
      ${mixing ? comboPanel(n) : '<p class="q-plan-note">누르시면 희망 차량과 버스 대수에 바로 들어갑니다. 조합은 누른 뒤 대수를 바꿀 수 있습니다.</p>'}`;
  }
  function comboPanel(n) {
    const c = curCombo(n), seats = c.p * SEAT.premium + c.s * SEAT.standard, left = seats - n, opts = comboList(n);
    const step = (k, name, seat) => `<div class="q-step-row"><span>${name} <small>${seat}인승</small></span>
      <div class="q-stepper"><button type="button" data-step="${k}-" aria-label="${name} 한 대 빼기"${c[k] <= 1 ? ' disabled' : ''}>−</button><b>${c[k]}대</b><button type="button" data-step="${k}+" aria-label="${name} 한 대 더하기"${c[k] >= 100 ? ' disabled' : ''}>+</button></div></div>`;
    return `<div class="q-mix">
      ${opts.length > 1 ? `<p class="q-mix-title">조합을 고르거나 대수를 직접 바꾸세요</p>
      <div class="q-mix-opts">${opts.map(o => `<button type="button" data-mix="${o.p},${o.s}" class="${o.p === c.p && o.s === c.s ? 'on' : ''}" aria-pressed="${o.p === c.p && o.s === c.s}">${comboText(o)}</button>`).join('')}</div>` : '<p class="q-mix-title">대수를 직접 바꾸실 수 있습니다</p>'}
      <div class="q-mix-steps">${step('p', '우등·리무진', SEAT.premium)}${step('s', '대형', SEAT.standard)}</div>
      <p class="q-mix-sum${left < 0 ? ' short' : ''}" role="status">모두 ${c.p + c.s}대 · ${seats.toLocaleString()}석 · ${left < 0 ? `${-left}석이 모자랍니다` : left ? `${left}석 여유` : '좌석이 딱 맞습니다'}</p>
    </div>`;
  }
  $('busPlan').addEventListener('click', e => {
    const mix = e.target.closest('[data-mix]'), st = e.target.closest('[data-step]');
    if (mix || st) {
      const c = curCombo(parseInt($('passengers').value, 10));
      if (mix) { const [p, s] = mix.dataset.mix.split(',').map(Number); combo = { p, s }; }
      else { const k = st.dataset.step[0]; combo = { ...c, [k]: Math.min(100, Math.max(1, c[k] + (st.dataset.step[1] === '+' ? 1 : -1))) }; }
      const sel = mix ? `[data-mix="${mix.dataset.mix}"]` : `[data-step="${st.dataset.step}"]`;
      syncHint();
      const again = $('busPlan').querySelector(sel); if (again && !again.disabled) again.focus();
      return;
    }
    const b = e.target.closest('[data-plan]'); if (!b) return;
    $('vehicle_type').value = b.dataset.plan; autoCount = true;
    syncHint();
    $('busPlan').querySelector('.on').focus();
  });
  $('vehicle_count').addEventListener('input', () => { autoCount = false; });
  // 조합은 '우등 2대 + 대형 1대'처럼 구체적으로 보냄
  function vehicleTypeOut() {
    const t = val('vehicle_type'), n = parseInt(val('passengers'), 10);
    if (t === '휠체어 리프트' && checked('lift_type')) return `${checked('lift_type')} 리프트`;   // 우등 리프트 · 대형 리프트 · 중형 리프트
    return t === COMBO && n >= 1 ? comboText(curCombo(n)) : t;
  }
  form.addEventListener('change', e => {
    // 리프트를 골랐다가 다른 운행으로 바꾸면, 저절로 채워진 희망 차량은 비움
    if (e.target.id === 'vehicle_type') autoLift = false;
    if (e.target.name === 'service' && autoLift && e.target.value !== '휠체어 리프트' && !chairs()) { $('vehicle_type').value = ''; autoLift = false; }
    if (e.target.name === 'service' || e.target.id === 'vehicle_type') { syncWheelchair(); syncHint(); }
    if (e.target.name === 'service' && e.target.value === '통근·통학 셔틀') {
      form.querySelector('input[name="trip_type"][value="정기 운행"]').checked = true;
      syncTrip();
    }
    if (e.target.name === 'trip_type' || e.target.name === 'reg_mode') syncTrip();
  });
  $('passengers').addEventListener('input', () => { combo = null; checkPeople(); syncHint(); });   // 인원이 바뀌면 조합도 다시 추천
  syncWheelchair(); syncTrip(); syncHint();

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
  const files = window.HDOCS.mount($('docsBox'));   // 사업자등록증·명함 (선택). 접수한 뒤 접수번호로 올림
  // 연락처: 회사·단체 / 개인 (개인이면 회사·부서 칸을 숨기고 보내지 않음)
  const isPerson = () => checked('customer_type') === '개인';
  function syncCustomer() {
    const person = isPerson();
    $('orgField').hidden = $('deptField').hidden = $('docsField').hidden = person;
    setLabel('contactLabel', person ? '성함' : '담당자 성함', true);
    if (person) fieldError($('org_name'), '');
    fieldError($('contact_name'), '');
  }
  form.querySelectorAll('input[name="customer_type"]').forEach(r => r.addEventListener('change', syncCustomer));
  syncCustomer();

  // 날짜 확인: 크롬은 2월 30일 같은 없는 날짜도 숫자를 그대로 보여 주고 값은 비워 버림 → 알려 주고 보내기를 막음
  const DATE_IDS = ['depart_date', 'return_date'];
  function dateMsg(id) {
    const e = $(id), v = e.value, reg = checked('trip_type') === '정기 운행';
    if (e.validity.badInput) return '날짜 확인 부탁드립니다.';
    if (!v) return '';
    if (v < today) return '이미 지난 날짜입니다. 다시 확인해 주세요';
    if (+v.slice(0, 4) > +today.slice(0, 4) + 10) return '연도를 다시 확인해 주세요';
    if (id === 'return_date' && $('depart_date').value && v < $('depart_date').value) return reg ? '운행 종료일이 시작일보다 빠릅니다' : '복귀일이 출발일보다 빠릅니다';
    return '';
  }
  function checkDate(id) {
    const e = $(id), msg = dateMsg(id);
    if (msg || e.value || e.dataset.bad) fieldError(e, msg);
    e.dataset.bad = msg ? '1' : '';
  }
  DATE_IDS.forEach(id => {
    let t;
    const later = () => { clearTimeout(t); if (!dateMsg(id)) DATE_IDS.forEach(checkDate); else t = setTimeout(() => checkDate(id), 900); };   // 적는 중에는 기다림
    ['keyup', 'input', 'change'].forEach(n => $(id).addEventListener(n, later));
    $(id).addEventListener('blur', () => { clearTimeout(t); checkDate(id); });
  });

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
    if (checkPeople(true)) errs.push($('disabled_people'));
    if (checked('trip_type') === '왕복') {
      const bad = !$('return_date').value && !sameDay();
      fieldError($('return_date'), bad ? '복귀일을 고르거나 당일 왕복을 눌러 주세요' : '');
      if (bad) errs.push($('return_date'));
    }
    DATE_IDS.forEach(id => {
      const msg = dateMsg(id); if (!msg) return;
      checkDate(id);
      if (!errs.includes($(id))) id === 'depart_date' ? errs.unshift($(id)) : errs.push($(id));
    });
    // 출발지·목적지: 장소명이나 주소 중 하나는 필요
    [['origin', 'origin_addr', '출발지'], ['destination', 'dest_addr', '목적지']].forEach(([n, a, label]) => {
      const bad = !vid(n) && !vid(a);
      fieldError($(n), bad ? `${label} 장소명이나 주소를 입력해 주세요` : '');
      if (bad) errs.push($(n));
    });
    if (backEndOther()) {
      const bad = !vid('back_end_name') && !vid('back_end_addr');
      fieldError($('back_end_name'), bad ? '돌아오는 편 도착지의 장소명이나 주소를 입력해 주세요' : '');
      if (bad) errs.push($('back_end_name'));
    }
    if (checked('trip_type') === '정기 운행') {
      const bad = !form.querySelector('input[name="run_days"]:checked');
      fieldError($('daysField').querySelector('input'), bad ? '운행 요일을 하나 이상 선택해 주세요' : '');
      if (bad) errs.push($('daysField').querySelector('input'));
    }
    // 시간: 적다 만 것이 있으면 알려 줌 (비워 두면 미정). 화면에 보이는 칸만
    timeBoxes.forEach(t => { if (t.box.isConnected && !t.box.closest('[hidden]') && t.check()) errs.push(t.h); });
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
    if (!isPerson() && files.busy()) { $('formError').textContent = '첨부 파일을 확인하는 중입니다. 잠시 후 다시 눌러 주세요.'; $('formError').hidden = false; return; }
    const errs = validate();
    if (errs.length) { errs[0].focus(); errs[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }

    const type = checked('trip_type');
    const regular = type === '정기 운행';
    const wps = waypointList('wpList');
    const back = hasBack();
    const rwps = back ? waypointList('rwpList') : [];
    const stopsText = list => list.map(w => (w.name || w.address) + (w.time ? ` ${w.time}${w.fixed ? '(꼭)' : ''}` : '')).join(' → ');
    const returnTime = back ? vid('return_time') : '';
    const place = (n, a) => vid(n) || vid(a);
    const route = {
      origin: { name: vid('origin'), address: vid('origin_addr'), detail: vid('origin_detail'), time: vid('depart_time') },
      destination: { name: vid('destination'), address: vid('dest_addr'), detail: vid('dest_detail'), time: returnTime },
      waypoints: wps,
      return_waypoints: rwps,
      ...(vid('arrive_by') ? { arrive_by: vid('arrive_by') } : {}),
      ...(back && vid('return_arrive_by') ? { return_arrive_by: vid('return_arrive_by') } : {}),
      return_waypoints_text: stopsText(rwps),
      ...(aidNum('able_people') ? { able_people: aidNum('able_people') } : {}),
      ...(aidNum('disabled_people') ? { disabled_people: aidNum('disabled_people') } : {}),
      ...(aidNum('power_chairs') ? { power_chairs: aidNum('power_chairs') } : {}),
      ...(aidNum('guide_dogs') ? { guide_dogs: aidNum('guide_dogs') } : {}),
      ...(backEndOther() ? { return_destination: { name: vid('back_end_name'), address: vid('back_end_addr'), detail: vid('back_end_detail') }, return_destination_text: vid('back_end_name') || vid('back_end_addr') } : {}),
    };
    // 상세 위치만 모은 글 (텔레그램·배차표 메모용)
    route.details_text = [['출발지', route.origin], ...wps.map((w, i) => [`경유지${i + 1}`, w]), ['목적지', route.destination],
      ...rwps.map((w, i) => [`돌아오는 경유지${i + 1}`, w]), ['돌아오는 도착지', route.return_destination]]
      .filter(([, s]) => s && s.detail).map(([k, s]) => `${k}: ${s.detail}`).join(' / ');
    if (regular) {
      route.regular = {
        mode: checked('reg_mode'),
        days: [...form.querySelectorAll('input[name="run_days"]:checked')].map(i => i.value).join(''),
      };
    }
    const attach = isPerson() ? [] : files.kinds(); if (attach.length) route.docs = attach;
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
      wheelchairs: chairs() || '',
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
    let code;
    try {
      const { data, error } = await window.HONGIK_SB.rpc('submit_quote_request', { p: payload });
      if (error) throw error;
      code = data;
    } catch (err) {
      const key = Object.keys(ERR).find(k => String(err.message || '').includes(k));
      $('formError').textContent = key ? ERR[key] : '전송 중 문제가 생겼습니다. 잠시 후 다시 시도하시거나 02-3141-8500으로 연락 주세요.';
      $('formError').hidden = false;
      btn.disabled = false; btn.textContent = '견적 요청하기';
      return;
    }
    let docs = null;
    if (attach.length) { btn.textContent = '서류 보내는 중…'; docs = await files.send(code, payload.phone, 'quote'); }
    showDone(code, payload, docs);   // 접수는 끝났으므로 여기서 문제가 생겨도 '전송 실패'로 보이지 않게 밖에 둠
  });

  function showDone(code, p, docs) {
    $('doneDocs').hidden = !docs;
    if (docs) {
      const names = docs.sent.map(k => k === 'biz' ? '사업자등록증(고유번호증)' : '명함').join(', ');
      $('doneDocs').className = 'done-docs' + (docs.failed ? ' bad' : '');
      $('doneDocs').innerHTML = (names ? `첨부하신 ${names}도 함께 받았습니다.` : '') + (docs.failed ? ` 견적 요청은 접수되었지만 보내지 못한 서류가 있습니다. <a href="check.html">견적 확인하기</a>에서 다시 보내 주세요.` : '');
    }
    $('doneCode').innerHTML = esc(code).replace(/-(?=\d)/, '-<wbr>');   // 줄이 넘치면 회사명 뒤에서만 나눔
    const rows = window.HRECEIPT.rowsFrom(p);
    $('doneSummary').innerHTML = window.HRECEIPT.html(rows);
    window.HRECEIPT.actions($('doneActions'), $('doneSaveNote'), { code, at: window.HRECEIPT.dayFull(today), rows });
    document.querySelector('.quote-section').hidden = true;
    document.querySelector('.page-hero').hidden = true;
    $('quoteDone').hidden = false;
    window.scrollTo({ top: 0 });
  }
})();
