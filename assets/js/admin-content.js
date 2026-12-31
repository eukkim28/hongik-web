// 홍익관광 관리자 — 콘텐츠 편집 (여행상품 · 차량)
// 사진은 Supabase Storage 'site-media' 버킷에 올리고, 올리기 전에 브라우저에서 WebP로 줄입니다.
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast, flash } = A;
  const $ = id => document.getElementById(id);
  const BUCKET = 'site-media';

  // 홈페이지 기준 상대경로(assets/...)는 관리자 폴더에서 ../ 를 붙여 보여줌
  const view = src => (/^((https?:)?\/\/|data:|blob:)/.test(src) ? src : '../' + src);
  const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
  const newSlug = prefix => `${prefix}-${Date.now().toString(36)}`;

  const KINDS = {
    trips: {
      table: 'travel_products', label: '여행상품', listEl: 'tripsList', folder: 'travel',
      cols: '*', order: 'sort_order',
      blank: () => ({ slug: newSlug('trip'), title: '', category: '꽃·축제', region: '', season_start: null, season_end: null, review_status: 'approved', duration: '', departure: '', season: '', summary: '', description: '',
        highlights: [], itinerary: [], includes: [], excludes: [], price: null, price_note: '인원·일정에 따라 견적', min_people: null, cover_url: null, gallery: [], published: false }),
      name: r => r.title || '(제목 없음)',
      sub: r => [r.category, r.region, r.duration, r.season].filter(Boolean).join(' · '),
      thumb: r => (r.gallery && r.gallery[0]) || r.cover_url,
      preview: r => `../trip.html?p=${encodeURIComponent(r.slug)}&preview=1`,
    },
    fleet: {
      table: 'fleet_vehicles', label: '차량', listEl: 'fleetList', folder: 'fleet',
      cols: '*', order: 'sort_order',
      blank: () => ({ slug: newSlug('bus'), type: 'premium', tag: '우등', name: '', summary: '', specs: [['좌석', ''], ['차종', '']], points: [], photos: [], published: true }),
      name: r => r.name || '(이름 없음)',
      sub: r => [r.tag, ...(r.specs || []).slice(0, 2).map(s => s.join(' '))].filter(Boolean).join(' · '),
      thumb: r => r.photos && r.photos[0] && r.photos[0].src,
      preview: r => `../fleet.html#${encodeURIComponent(r.slug)}`,
    },
  };
  const TYPE_TAG = { premium: '우등·리무진', standard: '대형', mid: '중형', lift: '휠체어 리프트' };
  const data = { trips: [], fleet: [] };

  // ---------- 여행상품 회사 비용 (travel_costs — 관리자만 읽을 수 있는 표) ----------
  let costs = {}, tripView = null; // 상품 id → 비용 / 목록 보기(pending·open·hidden·all)
  const wonK = n => Math.round(n).toLocaleString('ko-KR') + '원';
  const UNITS = { pax: '1인', room: '객실', fixed: '버스 1대' };
  const SEATS = 44; // 대형버스 한 대에 타는 손님 수. 넘으면 버스를 한 대 더 계산
  const busesFor = pax => Math.max(1, Math.ceil(pax / SEATS));
  const blankCost = () => ({ base_pax: 40, items: [
    { g: '차량', name: '유류비', unit: 'fixed', price: null, qty: 1, note: '' }, { g: '차량', name: '통행료·주차료', unit: 'fixed', price: null, qty: 1, note: '' },
    { g: '인력', name: '기사 일당', unit: 'fixed', price: null, qty: 1, note: '' }, { g: '입장', name: '입장료', unit: 'pax', price: null, qty: 1, note: '' },
    { g: '식사', name: '식사', unit: 'pax', price: null, qty: 1, note: '' }], lodging: [], why: '', notes: [], sources: [], pricing: { bus_price: null, margin_pct: 15, market: [] } });
  const itemSum = (it, pax) => (it.price == null || it.price === '' ? null : Number(it.price) * (Number(it.qty) || 0) * (it.unit === 'pax' ? pax : it.unit === 'room' ? Math.ceil(pax / 2) : busesFor(pax)));
  function costTotal(c) {
    const pax = Math.max(1, Number(c.base_pax) || 40); let sum = 0, missing = 0;
    (c.items || []).forEach(it => { const v = itemSum(it, pax); if (v == null) missing++; else sum += v; });
    return { sum, missing, per: sum / pax, pax };
  }
  // 권장 견적 = 전세버스 요금(차량·기사 비용 대신) + 실비(입장·식사·숙박·교통 등) × (1 + 진행비 %)
  // 1인 금액은 1,000원 단위로 올림. 44명을 넘으면 버스 대수만큼 전세버스 요금과 '버스 1대' 비용을 곱함
  // floor = 진행비를 뺀 최저 총액 (이보다 낮추면 밑짐)
  function quoteOf(c, paxIn) {
    const pr = c.pricing || {}, pax = Math.max(1, Number(paxIn || c.base_pax) || 40);
    if (pr.bus_price == null || pr.bus_price === '') return null;
    let real = 0, cost = 0, missReal = 0, missAll = 0;
    (c.items || []).forEach(it => {
      const v = itemSum(it, pax), own = it.g === '차량' || it.g === '인력';
      if (v == null) { missAll++; if (!own) missReal++; return; }
      cost += v; if (!own) real += v;
    });
    const buses = busesFor(pax), bus = Number(pr.bus_price) * buses;
    const per = Math.ceil((bus + real * (1 + (Number(pr.margin_pct) || 0) / 100)) / pax / 1000) * 1000;
    const floor = Math.min(per * pax, Math.ceil((bus + real) / 10000) * 10000);
    return { pax, buses, per, total: per * pax, floor, cost, profit: per * pax - cost, missReal, missAll };
  }
  // 시세는 여행 기간이 같은 상품끼리만 비교 (같은 기간이 없으면 전부)
  function marketOf(c, duration) {
    const all = ((c.pricing || {}).market || []).filter(m => m.per_person_krw), k = s => String(s || '').replace(/\s/g, '');
    const same = all.filter(m => k(m.duration) === k(duration)), use = same.length ? same : all, v = use.map(m => m.per_person_krw);
    return { all, n: use.length, lo: v.length ? Math.min(...v) : null, hi: v.length ? Math.max(...v) : null };
  }
  // 목록 한 줄 요약: 1인 회사 비용 · 1인 권장 견적 · 시세
  function costChips(r) {
    const c = costs[r.id]; if (!c || !(c.items || []).length) return '';
    const t = costTotal(c), q = quoteOf(c), mk = marketOf(c, r.duration);
    return `<div class="tc-line"><span>${t.pax}명 기준 1인</span><span>회사 비용 <b>${wonK(t.per)}</b>${t.missing ? ` <small>(미확인 ${t.missing}개 제외)</small>` : ''}</span>${q ? `<span>권장 견적 <b class="is-quote">${wonK(q.per)}</b></span>` : ''}${mk.n ? `<span>비슷한 상품 ${wonK(mk.lo)} ~ ${wonK(mk.hi)}</span>` : ''}</div>${q ? `
      <div class="tc-line is-group"><span>${t.pax}명 단체 총액</span><span>회사 비용 <b>${wonK(t.sum)}</b></span><span>견적서에 넣을 금액 <b class="is-quote">${wonK(q.total)}</b></span><span>최저 <b>${wonK(q.floor)}</b></span></div>` : ''}`;
  }
  const tripState = r => (r.review_status === 'pending' ? 'pending' : r.published ? 'open' : 'hidden');
  const isEnded = r => !!(r.season_end && r.season_end < new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10));

  // ---------- 목록 ----------
  async function load(kind) {
    const K = KINDS[kind];
    const { data: rows, error } = await sb.from(K.table).select(K.cols).order(K.order).order('created_at');
    if (error) { $(K.listEl).innerHTML = `<p class="a-empty">불러오기 실패: ${esc(error.message)}</p>`; return; }
    data[kind] = rows || [];
    if (kind === 'trips') {
      const { data: cs, error: ce } = await sb.from('travel_costs').select('*');
      if (ce && !DEMO) toast('회사 비용을 불러오지 못했습니다: ' + ce.message);
      costs = Object.fromEntries((cs || []).map(c => [c.product_id, c]));
    }
    render(kind);
  }
  function render(kind) {
    const K = KINDS[kind], all = data[kind];
    let rows = all;
    if (kind === 'trips') {
      const n = s => all.filter(r => tripState(r) === s).length;
      if (!tripView) tripView = n('pending') ? 'pending' : 'all';
      $('tripsTabs').innerHTML = [['pending', '승인 대기'], ['open', '공개 중'], ['hidden', '숨김'], ['all', '전체']]
        .map(([k, l]) => `<button type="button" class="chip${tripView === k ? ' active' : ''}" data-tview="${k}">${l} ${k === 'all' ? all.length : n(k)}</button>`).join('');
      rows = tripView === 'all' ? all : all.filter(r => tripState(r) === tripView);
    }
    const pill = r => (kind === 'trips' && r.review_status === 'pending' ? ['st-wait', '승인 대기'] : kind === 'trips' && r.review_status === 'rejected' && !r.published ? ['st-lost', '버림'] : r.published ? ['st-won', kind === 'trips' && isEnded(r) ? '공개 · 시즌종료' : '공개'] : ['st-lost', '숨김']);
    $(K.listEl).innerHTML = rows.length ? rows.map(r => {
      const i = all.indexOf(r), th = K.thumb(r), pending = kind === 'trips' && r.review_status === 'pending';
      return `
      <div class="c-item${r.published ? '' : ' is-draft'}${pending ? ' is-pending' : ''}" data-id="${r.id}">
        <div class="c-thumb">${th ? `<img src="${esc(view(th))}" alt="" loading="lazy" />` : '<span>사진 없음</span>'}</div>
        <div class="c-info"><b>${esc(K.name(r))}</b><small>${esc(K.sub(r))}</small>${kind === 'trips' ? costChips(r) : ''}</div>
        <span class="pill ${pill(r)[0]}">${pill(r)[1]}</span>
        <div class="c-order">
          <button class="a-btn sm" data-move="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">▲</button>
          <button class="a-btn sm" data-move="1" ${i === all.length - 1 ? 'disabled' : ''} aria-label="아래로">▼</button>
        </div>
        <button class="a-btn" data-edit>${pending ? '일정·비용 보기' : '편집'}</button>
        ${pending ? `<div class="c-review"><a class="a-btn" href="${K.preview(r)}" target="_blank" rel="noopener">손님 화면 미리보기 ↗</a><button class="a-btn danger" data-review="rejected">버림</button><button class="btn btn-primary" data-review="approved">승인하고 공개</button></div>` : ''}
      </div>`;
    }).join('') : `<p class="a-empty">${kind === 'trips' && all.length ? '여기에 해당하는 여행상품이 없습니다.' : `등록된 ${K.label}이 없습니다. 오른쪽 위 버튼으로 추가하세요.`}</p>`;
  }
  Object.keys(KINDS).forEach(kind => {
    $(KINDS[kind].listEl).addEventListener('click', async e => {
      const item = e.target.closest('.c-item'); if (!item) return;
      const idx = data[kind].findIndex(r => r.id === item.dataset.id);
      if (e.target.closest('[data-edit]')) return openEditor(kind, data[kind][idx]);
      const rv = e.target.closest('[data-review]');
      if (rv) return review(data[kind][idx], rv.dataset.review);
      const mv = e.target.closest('[data-move]');
      if (mv) await move(kind, idx, +mv.dataset.move);
    });
  });
  $('tripsTabs').addEventListener('click', e => { const b = e.target.closest('[data-tview]'); if (b) { tripView = b.dataset.tview; render('trips'); } });
  async function review(row, to) {
    const ok = to === 'approved' ? `'${row.title}'을(를) 승인하고 홈페이지에 공개할까요?` : `'${row.title}'을(를) 버릴까요?\n지우지 않고 '숨김'에 남겨 두니 나중에 다시 쓸 수 있습니다.`;
    if (!confirm(ok)) return;
    const patch = { review_status: to, published: to === 'approved' };
    if (!DEMO) {
      const { error } = await sb.from('travel_products').update(patch).eq('id', row.id);
      if (error) return toast('저장 실패: ' + error.message);
    }
    Object.assign(row, patch); render('trips');
    toast(to === 'approved' ? '승인했습니다. 홈페이지에 공개되었습니다.' : "버렸습니다. '숨김'에서 다시 볼 수 있습니다.");
  }
  // 목록을 나눠 볼 때도 화면에 보이는 바로 위·아래 상품과 자리를 바꿈
  async function move(kind, idx, d) {
    const rows = data[kind]; let j = idx + d;
    if (kind === 'trips' && tripView !== 'all') while (rows[j] && tripState(rows[j]) !== tripView) j += d;
    if (j < 0 || j >= rows.length) return;
    rows.splice(j, 0, rows.splice(idx, 1)[0]);
    render(kind);
    if (DEMO) return;
    // 전체 순서를 10 단위로 다시 매김
    const ups = rows.map((r, i) => ({ id: r.id, sort_order: (i + 1) * 10 })).filter((u, i) => rows[i].sort_order !== u.sort_order);
    for (const u of ups) {
      const { error } = await sb.from(KINDS[kind].table).update({ sort_order: u.sort_order }).eq('id', u.id);
      if (error) { toast('순서 저장 실패: ' + error.message); return load(kind); }
      rows.find(r => r.id === u.id).sort_order = u.sort_order;
    }
    toast('순서를 바꿨습니다.');
  }
  document.querySelectorAll('[data-new]').forEach(b => b.addEventListener('click', () => openEditor(b.dataset.new, null)));
  const loaded = {};
  document.addEventListener('admin:tab', e => { if (KINDS[e.detail] && !loaded[e.detail]) { loaded[e.detail] = true; load(e.detail); } });

  // ---------- 편집 창 ----------
  let ed = null; // { kind, row(원본 또는 null), photos:[{src,alt}], removed:[] }

  const field = (label, html, hint) => `<label class="e-field"><span>${label}${hint ? ` <small>${hint}</small>` : ''}</span>${html}</label>`;
  const input = (id, val, attrs = '') => `<input id="${id}" value="${esc(val == null ? '' : val)}" ${attrs} />`;
  const area = (id, val, rows = 3, ph = '') => `<textarea id="${id}" rows="${rows}" placeholder="${esc(ph)}">${esc(val || '')}</textarea>`;

  function tripForm(r) {
    return `
      <nav class="tc-jump" aria-label="바로가기"><button type="button" class="a-btn" data-jump="itinBox">일정</button><button type="button" class="a-btn" data-jump="tcBox">회사 비용</button><button type="button" class="a-btn" data-jump="tcQuote">권장 견적·단체 총액</button><button type="button" class="a-btn" data-jump="phGrid">사진</button><button type="button" class="a-btn" data-jump="tcLodging">추천 숙소</button></nav>
      ${field('상품명 <em>*</em>', input('f_title', r.title, 'maxlength="80" required placeholder="예: 동해안 해안도로 일주"'))}
      <div class="e-grid">
        ${field('종류', input('f_category', r.category, 'list="tripCats" maxlength="20"') + '<datalist id="tripCats"><option>꽃·축제</option><option>바다·섬</option><option>산·자연</option><option>역사·문화</option><option>기차여행</option></datalist>', '홈페이지 분류 탭 이름')}
        ${field('지역', input('f_region', r.region, 'maxlength="20" placeholder="강원 / 전남"'))}
        ${field('여행 기간', input('f_duration', r.duration, 'maxlength="30" placeholder="당일 / 1박 2일"'))}
        ${field('출발', input('f_departure', r.departure, 'maxlength="40" placeholder="서울 · 경기 출발"'))}
        ${field('추천 시기', input('f_season', r.season, 'maxlength="30" placeholder="연중 / 10월~11월"'))}
        ${field('시즌 시작일', input('f_season_start', r.season_start, 'type="date"'), '연중이면 비움')}
        ${field('시즌 종료일', input('f_season_end', r.season_end, 'type="date"'), '지나면 시즌종료')}
      </div>
      ${field('한 줄 소개', area('f_summary', r.summary, 2, '목록 카드와 상단에 나오는 짧은 소개'))}
      ${field('여행 소개', area('f_description', r.description, 4))}
      ${field('이런 곳을 갑니다', area('f_highlights', (r.highlights || []).join('\n'), Math.max(3, (r.highlights || []).length), '한 줄에 하나씩'), '한 줄에 하나씩')}
      <div class="e-field"><span>일정</span><div id="itinBox" class="itin-edit"></div><button type="button" class="a-btn" id="addDay">+ 일정 추가</button></div>
      <div class="e-grid">
        ${field('포함 사항', area('f_includes', (r.includes || []).join('\n'), 3), '한 줄에 하나씩')}
        ${field('불포함 사항', area('f_excludes', (r.excludes || []).join('\n'), 3), '한 줄에 하나씩')}
      </div>
      <div class="e-grid">
        ${field('요금 안내 문구', input('f_price_note', r.price_note, 'maxlength="40" placeholder="예: 인원·일정에 따라 견적"'), '금액은 견적서로')}
        ${field('최소 인원', input('f_min_people', r.min_people, 'type="number" min="1" placeholder="명"'))}
      </div>
      ${photoBlock(true)}
      ${costBlock()}
      <p class="e-url">주소: <code>trip.html?p=${esc(r.slug)}</code></p>`;
  }
  const costBlock = () => `
      <section class="tc-box" id="tcBox">
        <h3>회사 비용 <small>관리자만 봅니다. 손님 화면에는 나오지 않습니다.</small></h3>
        <div class="tc-top"><label>계산 인원 <input id="tcPax" type="number" min="1" max="500" /> 명</label><div id="tcTotal" aria-live="polite"></div></div>
        <div id="tcItems" class="tc-items"></div>
        <button type="button" class="a-btn" id="tcAdd">+ 비용 항목 추가</button>
        <div class="tc-quote" id="tcQuote">
          <h3>권장 견적 <small>손님에게 받을 금액입니다. 인원과 조건을 바꾸면 다시 계산됩니다. 부가세는 따로 더하지 않았습니다.</small></h3>
          <label class="tq-pax">견적 인원 <input id="tqPax" type="number" min="1" max="500" /> 명</label>
          <div class="tc-qin">
            <label>전세버스 1대 요금 (기사·유류비 포함, 원)<input id="tqBus" type="number" min="0" step="10000" placeholder="미입력" /></label>
            <label>실비에 붙이는 진행비 (%)<input id="tqMargin" type="number" min="0" max="100" step="1" /></label>
          </div>
          <div id="tqOut" aria-live="polite"></div>
        </div>
        <div id="tcLodging"></div>
        <div id="tcNotes"></div>
      </section>`;
  function renderQuote() {
    const c = ed.cost, pr = c.pricing, q = quoteOf(c);
    if (document.activeElement !== $('tqPax')) $('tqPax').value = c.base_pax;
    if (document.activeElement !== $('tcPax')) $('tcPax').value = c.base_pax;
    if (!q) { $('tqOut').innerHTML = '<p class="tc-warn">전세버스 요금을 넣으면 권장 견적이 계산됩니다.</p>'; return; }
    const sizes = [...new Set([20, 30, 40, 44, 60, 80, 88, q.pax])].sort((a, b) => a - b);
    const M = marketOf(c, $('f_duration').value), mk = M.all, lo = M.lo, hi = M.hi;
    // 시세와 견줘 총액을 어떻게 넣을지 한 줄로 안내
    const top = M.n ? hi * q.pax : null;
    const tip = !M.n ? '비슷한 상품 시세가 없어 비용으로만 계산했습니다.'
      : q.per > hi ? `비슷한 상품(1인 ${wonK(hi)}까지)보다 비쌉니다. ${top >= q.floor ? `시세에 맞추려면 총액을 ${wonK(top)}까지 낮출 수 있습니다.` : `시세에 맞춘 총액 ${wonK(top)}은 최저 총액보다 낮아 밑집니다. 숙소나 식사를 바꿔 비용부터 줄여야 합니다.`}`
      : q.per < lo ? `비슷한 상품(1인 ${wonK(lo)}부터)보다 쌉니다. 총액을 ${wonK(lo * q.pax)}까지 올려 넣어도 시세 안입니다.`
      : `비슷한 상품 가격 안에 있습니다. 가장 비싼 상품에 맞추면 ${wonK(top)}입니다.`;
    $('tqOut').innerHTML = `
      <h4>${q.pax}명 단체 총액 <small>버스 ${q.buses}대</small></h4>
      <div class="tq-main is-group">
        <div><small>회사 총비용</small><b>${wonK(q.cost)}</b></div>
        <div class="is-main"><small>견적서에 넣을 금액</small><b>${wonK(q.total)}</b><small>1인 ${wonK(q.per)}</small></div>
        <div><small>깎아 줄 수 있는 최저 금액</small><b>${wonK(q.floor)}</b><small>${wonK(q.total - q.floor)}까지 할인 가능</small></div>
        <div><small>비용을 뺀 금액</small><b class="${q.profit < 0 ? 'is-loss' : ''}">${wonK(q.profit)}</b></div>
      </div>
      <p class="tq-tip">${M.n ? `<b>시세로 보면 ${wonK(lo * q.pax)} ~ ${wonK(top)}</b> ` : ''}${tip}</p>
      ${q.missAll ? `<p class="tc-warn">비용 ${q.missAll}개가 미확인이라 실제로 남는 금액은 이보다 적습니다.${q.missReal ? ` 그중 실비 ${q.missReal}개는 견적에도 빠져 있습니다.` : ''}</p>` : ''}
      <h4>인원별 단체 견적</h4>
      <div class="tq-scroll"><table class="tq-table"><thead><tr><th>인원</th><th>버스</th><th>회사 총비용</th><th>넣을 총액</th><th>1인</th><th>최저 총액</th><th>비용을 뺀 금액</th></tr></thead><tbody>${sizes.map(n => { const x = quoteOf(c, n); return `<tr${n === q.pax ? ' class="on"' : ''}><td>${n}명</td><td>${x.buses}대</td><td>${wonK(x.cost)}</td><td><b>${wonK(x.total)}</b></td><td>${wonK(x.per)}</td><td>${wonK(x.floor)}</td><td>${wonK(x.profit)}</td></tr>`; }).join('')}</tbody></table></div>
      ${pr.bus_note ? `<p class="tc-basis">전세버스 요금 근거: ${esc(pr.bus_note)}</p>` : ''}
      ${mk.length ? `<h4>비슷한 상품 시세 (1인) ${lo === hi ? wonK(lo) : `${wonK(lo)} ~ ${wonK(hi)}`}</h4><ul>${mk.map(m => `<li>${esc(m.name)} · ${esc(m.duration || '')} · <b>${wonK(m.per_person_krw)}</b> <small>${esc(m.includes_note || '')}</small> ${/^https?:\/\//.test(m.source || '') ? `<a href="${esc(m.source)}" target="_blank" rel="noopener">출처 ↗</a>` : ''}</li>`).join('')}</ul>` : ''}`;
  }
  function renderCost() {
    const c = ed.cost;
    c.pricing = Object.assign({ bus_price: null, margin_pct: 15, market: [] }, c.pricing);
    $('tqBus').value = c.pricing.bus_price == null ? '' : c.pricing.bus_price;
    $('tqMargin').value = c.pricing.margin_pct;
    $('tcPax').value = c.base_pax;
    $('tcItems').innerHTML = `<div class="tc-row tc-head"><span>구분</span><span>항목</span><span>기준</span><span>단가(원)</span><span>횟수</span><span>합계</span><span></span></div>` + (c.items || []).map((it, i) => `
      <div class="tc-row" data-i="${i}">
        <input data-k="g" value="${esc(it.g || '')}" list="tcGroups" maxlength="10" aria-label="구분" />
        <input data-k="name" value="${esc(it.name || '')}" maxlength="60" aria-label="항목" />
        <select data-k="unit" aria-label="기준">${Object.entries(UNITS).map(([k, l]) => `<option value="${k}"${it.unit === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <input data-k="price" type="number" min="0" step="100" value="${it.price == null ? '' : esc(it.price)}" placeholder="미확인" aria-label="단가" />
        <input data-k="qty" type="number" min="0" step="1" value="${esc(it.qty == null ? 1 : it.qty)}" aria-label="횟수" />
        <b class="tc-sum"></b>
        <button type="button" class="a-btn sm" data-tc-del aria-label="항목 삭제">✕</button>
        <input class="tc-note" data-k="note" value="${esc(it.note || '')}" maxlength="200" placeholder="계산 근거·메모" aria-label="메모" />
      </div>`).join('') + '<datalist id="tcGroups"><option>차량</option><option>인력</option><option>입장</option><option>식사</option><option>숙박</option><option>기타</option></datalist>';
    const link = u => (/^https?:\/\//.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener">출처 ↗</a>` : '');
    $('tcLodging').innerHTML = (c.lodging || []).length ? `<h4>추천 숙소</h4>` + c.lodging.map((l, i) => `
      <div class="tc-hotel"><b>${i + 1}순위 · ${esc(l.name)}</b><small>${esc([l.area, l.type, l.rooms ? `객실 ${l.rooms}개` : '객실 수 미확인', l.phone].filter(Boolean).join(' · '))}</small>
        <p>${esc(l.reason || '')}</p>
        <small>${l.price_per_room_krw_min ? `2인 1실 약 ${wonK(l.price_per_room_krw_min)}${l.price_per_room_krw_max ? ' ~ ' + wonK(l.price_per_room_krw_max) : ''}` : '요금 미확인 (단체 요금 전화 확인)'}${l.bus_parking ? ' · 버스 주차: ' + esc(l.bus_parking) : ''} ${link(l.source)}</small></div>`).join('') : '';
    const ul = (h, xs) => (xs && xs.length ? `<h4>${h}</h4><ul>${xs.join('')}</ul>` : '');
    $('tcNotes').innerHTML = (c.why ? `<h4>추천 이유</h4><p>${esc(c.why)}</p>` : '')
      + ul('확인할 점', (c.notes || []).map(n => `<li>${esc(n)}</li>`))
      + ul('조사한 자료', (c.sources || []).filter(x => /^https?:\/\//.test(x.url || '')).map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title || x.url)}</a></li>`));
    sumCost();
  }
  function sumCost() {
    const c = ed.cost, t = costTotal(c);
    document.querySelectorAll('#tcItems .tc-row[data-i]').forEach(el => { const v = itemSum(c.items[+el.dataset.i], t.pax); el.querySelector('.tc-sum').textContent = v == null ? '미확인' : wonK(v); el.classList.toggle('is-missing', v == null); });
    $('tcTotal').innerHTML = `합계 <b>${wonK(t.sum)}</b> · 1인 <b>${wonK(t.per)}</b>${t.missing ? ` <em>미확인 ${t.missing}개는 빠진 금액</em>` : ''}`;
    renderQuote();
  }
  function wireCost() {
    renderCost();
    $('editorBody').querySelector('.tc-jump').addEventListener('click', e => { const b = e.target.closest('[data-jump]'); if (b) $(b.dataset.jump).scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('tcBox').addEventListener('input', e => {
      if (e.target.id === 'tcPax' || e.target.id === 'tqPax') { ed.cost.base_pax = parseInt(e.target.value, 10) || 40; ed.costDirty = true; return sumCost(); }
      if (e.target.id === 'tqBus' || e.target.id === 'tqMargin') {
        const v = e.target.value;
        if (e.target.id === 'tqBus') ed.cost.pricing.bus_price = v === '' ? null : Math.max(0, Number(v)); else ed.cost.pricing.margin_pct = Math.min(100, Math.max(0, Number(v) || 0));
        ed.costDirty = true; return renderQuote();
      }
      const row = e.target.closest('.tc-row[data-i]'); if (!row) return;
      const k = e.target.dataset.k, v = e.target.value;
      ed.cost.items[+row.dataset.i][k] = k === 'price' ? (v === '' ? null : Math.max(0, Number(v))) : k === 'qty' ? Math.max(0, Number(v) || 0) : v;
      ed.costDirty = true; sumCost();
    });
    $('tcBox').addEventListener('click', e => {
      if (e.target.closest('#tcAdd')) ed.cost.items.push({ g: '기타', name: '', unit: 'fixed', price: null, qty: 1, note: '' });
      else { const b = e.target.closest('[data-tc-del]'); if (!b) return; ed.cost.items.splice(+b.closest('.tc-row').dataset.i, 1); }
      ed.dirty = ed.costDirty = true; renderCost();
    });
  }
  function fleetForm(r) {
    return `
      <div class="e-grid">
        ${field('종류', `<select id="f_type">${Object.entries(TYPE_TAG).map(([k, v]) => `<option value="${k}"${r.type === k ? ' selected' : ''}>${v}</option>`).join('')}</select>`)}
        ${field('표시 이름표', input('f_tag', r.tag, 'maxlength="20"'), '카드 왼쪽 위 작은 글자')}
      </div>
      ${field('차량 이름 <em>*</em>', input('f_name', r.name, 'maxlength="40" required placeholder="예: 우등 프리미엄 버스"'))}
      ${field('소개', area('f_summary', r.summary, 2))}
      <div class="e-field"><span>제원 <small>첫 두 줄이 홈 화면 카드에 나옵니다</small></span><div id="specBox" class="spec-edit"></div><button type="button" class="a-btn" id="addSpec">+ 항목 추가</button></div>
      ${field('특징', area('f_points', (r.points || []).join('\n'), 3, '한 줄에 하나씩'), '한 줄에 하나씩')}
      ${photoBlock()}`;
  }
  const photoBlock = trips => `
      <div class="e-field"><span>사진 <small>첫 번째가 대표 사진 · ← → 로 순서 변경${trips ? '<br>사진 아래에 장소 이름을 적으면 이름이 같은 방문지와 일정 옆에 그 사진이 나옵니다. 이름이 여러 개면 쉼표로 나눕니다.' : ''}</small></span>
        <div class="ph-grid" id="phGrid"></div>
        <label class="a-btn ph-up"><input type="file" id="phFile" accept="image/*" multiple hidden />📷 사진 올리기</label>
        <p class="e-hint" id="phStatus"></p>
      </div>`;

  function openEditor(kind, row) {
    const K = KINDS[kind];
    const r = row ? JSON.parse(JSON.stringify(row)) : K.blank();
    const photos = kind === 'trips'
      ? ((r.gallery && r.gallery.length ? r.gallery : (r.cover_url ? [r.cover_url] : [])).map(src => { const i = (r.photo_info || []).find(x => x.src === src) || {}; return { src, alt: i.place || '', info: i }; }))
      : (r.photos || []).map(p => ({ ...p, alt: p.alt || '' }));
    ed = { kind, row, r, photos, removed: [], costDirty: false };
    if (kind === 'trips') ed.cost = JSON.parse(JSON.stringify((row && costs[row.id]) || blankCost()));
    $('eKind').textContent = row ? `${K.label} 편집` : `새 ${K.label}`;
    $('eTitle').textContent = row ? K.name(row) : `새 ${K.label}`;
    $('editorBody').innerHTML = (kind === 'trips' ? tripForm(r) : fleetForm(r))
      + (row ? `<button type="button" class="d-delete" data-e-delete>이 ${K.label} 삭제</button>` : '');
    $('ePublished').checked = !!r.published;
    $('ePreview').hidden = !row;
    if (row) $('ePreview').href = K.preview(row);
    $('eMsg').hidden = true;
    if (kind === 'trips') { renderItin(r.itinerary || []); wireCost(); }
    else { renderSpecs(r.specs || []); $('f_type').addEventListener('change', e => { $('f_tag').value = TYPE_TAG[e.target.value]; }); }
    renderPhotos();
    $('phFile').addEventListener('change', e => upload([...e.target.files]).then(() => { e.target.value = ''; }));
    $('editor').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('editorBody').querySelector('input,textarea')?.focus(), 50);
  }
  function closeEditor() {
    if (ed && ed.dirty && !confirm('저장하지 않은 변경 사항이 있습니다. 닫을까요?')) return;
    $('editor').hidden = true; document.body.style.overflow = ''; ed = null;
  }
  document.querySelectorAll('[data-eclose]').forEach(el => el.addEventListener('click', closeEditor));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('editor').hidden) closeEditor(); });
  $('editorForm').addEventListener('input', () => { if (ed) ed.dirty = true; });

  // 일정 (여행상품)
  function renderItin(days) {
    $('itinBox').innerHTML = days.map((d, i) => `
      <div class="itin-day" data-i="${i}">
        <div class="itin-head">
          <input class="it-dayname" value="${esc(d.day || `${i + 1}일차`)}" maxlength="12" placeholder="1일차" />
          <input class="it-title" value="${esc(d.title || '')}" maxlength="60" placeholder="예: 서울 → 강릉 → 속초" />
          <button type="button" class="a-btn sm" data-itin-del aria-label="이 날 삭제">삭제</button>
        </div>
        <textarea class="it-items" rows="${Math.max(3, (d.items || []).length + 1)}" placeholder="세부 일정 — 한 줄에 하나씩">${esc((d.items || []).join('\n'))}</textarea>
      </div>`).join('') || '<p class="e-hint">아직 일정이 없습니다.</p>';
    $('addDay').onclick = () => { const cur = readItin(); cur.push({ day: `${cur.length + 1}일차`, title: '', items: [] }); renderItin(cur); ed.dirty = true; };
    $('itinBox').onclick = e => { const b = e.target.closest('[data-itin-del]'); if (!b) return; const cur = readItin(); cur.splice(+b.closest('.itin-day').dataset.i, 1); renderItin(cur); ed.dirty = true; };
  }
  const readItin = () => [...document.querySelectorAll('#itinBox .itin-day')].map(d => ({
    day: d.querySelector('.it-dayname').value.trim(), title: d.querySelector('.it-title').value.trim(), items: lines(d.querySelector('.it-items').value),
  })).filter(d => d.day || d.title || d.items.length);

  // 제원 (차량)
  function renderSpecs(specs) {
    $('specBox').innerHTML = specs.map(([k, v], i) => `
      <div class="spec-row" data-i="${i}">
        <input class="sp-k" value="${esc(k)}" maxlength="20" placeholder="항목 (예: 좌석)" />
        <input class="sp-v" value="${esc(v)}" maxlength="40" placeholder="내용 (예: 28석)" />
        <button type="button" class="a-btn sm" data-spec-del aria-label="삭제">✕</button>
      </div>`).join('');
    $('addSpec').onclick = () => { const cur = readSpecs(true); cur.push(['', '']); renderSpecs(cur); ed.dirty = true; };
    $('specBox').onclick = e => { const b = e.target.closest('[data-spec-del]'); if (!b) return; const cur = readSpecs(true); cur.splice(+b.closest('.spec-row').dataset.i, 1); renderSpecs(cur); ed.dirty = true; };
  }
  const readSpecs = keepEmpty => [...document.querySelectorAll('#specBox .spec-row')]
    .map(r => [r.querySelector('.sp-k').value.trim(), r.querySelector('.sp-v').value.trim()])
    .filter(([k, v]) => keepEmpty || k || v);

  // 사진
  function renderPhotos() {
    $('phGrid').innerHTML = ed.photos.map((p, i) => `
      <div class="ph" data-i="${i}">
        <div class="ph-img"><img src="${esc(view(p.src))}" alt="" />${i === 0 ? '<span class="ph-badge">대표</span>' : p.video ? '<span class="ph-badge">▶ 영상</span>' : ''}</div>
        <input class="ph-alt" value="${esc(p.alt)}" maxlength="80" placeholder="${ed.kind === 'trips' ? '어디 사진인가요? 예: 불국사' : '사진 설명'}" />
        ${p.info && p.info.credit ? `<small class="ph-credit">사진: ${esc(p.info.credit)} · ${esc(p.info.license || '')}</small>` : ''}
        <div class="ph-btns">
          <button type="button" class="a-btn sm" data-ph="-1" ${i === 0 ? 'disabled' : ''} aria-label="앞으로">←</button>
          <button type="button" class="a-btn sm" data-ph="1" ${i === ed.photos.length - 1 ? 'disabled' : ''} aria-label="뒤로">→</button>
          <button type="button" class="a-btn sm danger" data-ph="del" aria-label="사진 빼기">빼기</button>
        </div>
      </div>`).join('') || '<p class="e-hint">사진이 없습니다.</p>';
  }
  const syncAlts = () => document.querySelectorAll('#phGrid .ph').forEach(el => { ed.photos[+el.dataset.i].alt = el.querySelector('.ph-alt').value.trim(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('#phGrid [data-ph]'); if (!b || !ed) return;
    syncAlts();
    const i = +b.closest('.ph').dataset.i, a = b.dataset.ph;
    if (a === 'del') { ed.removed.push(ed.photos[i].src); ed.photos.splice(i, 1); }
    else { const j = i + +a; [ed.photos[i], ed.photos[j]] = [ed.photos[j], ed.photos[i]]; }
    ed.dirty = true; renderPhotos();
  });

  // 올리기 전에 긴 변 1800px, WebP로 줄이기
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const max = 1800, r = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(b => (b ? resolve(b) : reject(new Error('변환 실패'))), 'image/webp', 0.82);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => reject(new Error('이미지를 읽지 못했습니다'));
      img.src = URL.createObjectURL(file);
    });
  }
  async function upload(files) {
    if (!files.length) return;
    const st = $('phStatus');
    syncAlts();
    for (let n = 0; n < files.length; n++) {
      st.textContent = `사진 올리는 중… (${n + 1}/${files.length})`;
      try {
        const blob = await shrink(files[n]);
        const altBase = ed.kind === 'trips' ? '' : $('f_name').value.trim();
        if (DEMO) { ed.photos.push({ src: URL.createObjectURL(blob), alt: altBase }); continue; }
        const path = `${KINDS[ed.kind].folder}/${ed.r.slug}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.webp`;
        const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' });
        if (error) throw error;
        const { data } = sb.storage.from(BUCKET).getPublicUrl(path);
        ed.photos.push({ src: data.publicUrl, alt: altBase });
      } catch (err) {
        st.textContent = `사진을 올리지 못했습니다: ${err.message}`; renderPhotos(); return;
      }
    }
    ed.dirty = true;
    st.textContent = DEMO ? '미리보기에서는 실제로 올라가지 않습니다.' : `${files.length}장을 올렸습니다. 저장을 눌러야 반영됩니다.`;
    renderPhotos();
  }

  // ---------- 저장 ----------
  $('editorForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!ed) return;
    syncAlts();
    const { kind, row, r } = ed, K = KINDS[kind];
    let rec;
    if (kind === 'trips') {
      const title = $('f_title').value.trim();
      if (!title) { flash($('eMsg'), '상품명을 입력해 주세요.', false); $('f_title').focus(); return; }
      const minp = $('f_min_people').value.trim();
      rec = {
        slug: r.slug, title, category: $('f_category').value.trim() || '꽃·축제',
        region: $('f_region').value.trim() || null, season_start: $('f_season_start').value || null, season_end: $('f_season_end').value || null,
        duration: $('f_duration').value.trim() || null, departure: $('f_departure').value.trim() || null, season: $('f_season').value.trim() || null,
        summary: $('f_summary').value.trim() || null, description: $('f_description').value.trim() || null,
        highlights: lines($('f_highlights').value), itinerary: readItin(),
        includes: lines($('f_includes').value), excludes: lines($('f_excludes').value),
        price: null, price_note: $('f_price_note').value.trim() || null,
        min_people: minp ? parseInt(minp, 10) : null,
        gallery: ed.photos.map(p => p.src), photo_info: ed.photos.map(p => ({ ...(p.info || {}), src: p.src, place: p.alt || '' })), cover_url: ed.photos[0] ? ed.photos[0].src : null,
        published: $('ePublished').checked,
        // 승인 대기 상품에 '홈페이지에 공개'를 체크하고 저장하면 승인한 것으로 처리
        review_status: $('ePublished').checked ? 'approved' : (r.review_status || 'approved'),
      };
    } else {
      const name = $('f_name').value.trim();
      if (!name) { flash($('eMsg'), '차량 이름을 입력해 주세요.', false); $('f_name').focus(); return; }
      rec = {
        slug: r.slug, type: $('f_type').value, tag: $('f_tag').value.trim() || TYPE_TAG[$('f_type').value], name,
        summary: $('f_summary').value.trim() || null, specs: readSpecs(false), points: lines($('f_points').value),
        photos: ed.photos.map(p => ({ src: p.src, alt: p.alt || name, ...(p.video ? { video: p.video } : {}) })), published: $('ePublished').checked,
      };
    }
    if (rec.season_start && rec.season_end && rec.season_end < rec.season_start) { flash($('eMsg'), '시즌 종료일이 시작일보다 빠릅니다.', false); $('f_season_end').focus(); return; }
    if (!row) rec.sort_order = ((data[kind].at(-1) || {}).sort_order || 0) + 10;

    if (DEMO) { flash($('eMsg'), '미리보기에서는 저장되지 않습니다. 로그인하면 저장됩니다.', false); return; }
    $('eSave').disabled = true; $('eSave').textContent = '저장 중…';
    const q = row ? sb.from(K.table).update(rec).eq('id', row.id).select().single() : sb.from(K.table).insert(rec).select().single();
    const { data: saved, error } = await q;
    $('eSave').disabled = false; $('eSave').textContent = '저장';
    if (error) { flash($('eMsg'), '저장 실패: ' + error.message, false); return; }

    if (kind === 'trips' && ed.costDirty) {
      const c = ed.cost;
      const { data: cs, error: ce } = await sb.from('travel_costs').upsert({ product_id: saved.id, base_pax: c.base_pax, items: c.items, lodging: c.lodging, why: c.why || null, notes: c.notes, sources: c.sources, pricing: c.pricing, updated_at: new Date().toISOString() }).select().single();
      if (ce) { if (row) Object.assign(row, saved); else { data[kind].push(saved); ed.row = saved; } render(kind); flash($('eMsg'), '상품은 저장했지만 회사 비용은 저장하지 못했습니다: ' + ce.message, false); return; }
      costs[saved.id] = cs;
    }

    // 뺀 사진 중 우리 저장소에 올린 파일은 지움
    const mine = ed.removed.map(u => u.split(`/object/public/${BUCKET}/`)[1]).filter(Boolean).map(decodeURIComponent);
    if (mine.length) await sb.storage.from(BUCKET).remove(mine);

    if (row) Object.assign(row, saved); else data[kind].push(saved);
    render(kind);
    ed.dirty = false;
    toast(`${K.label}을(를) 저장했습니다.${saved.published ? '' : ' (숨김 상태)'}`);
    closeEditor();
  });

  // 삭제 버튼 (편집 창 아래)
  $('editorBody').addEventListener('click', async e => {
    if (!e.target.closest('[data-e-delete]') || !ed || !ed.row) return;
    const K = KINDS[ed.kind];
    if (!confirm(`'${K.name(ed.row)}'을(를) 삭제할까요?\n삭제하면 되돌릴 수 없습니다. 잠시 내리려면 '공개'만 해제하세요.`)) return;
    if (DEMO) { toast('미리보기에서는 삭제되지 않습니다.'); return; }
    const { error } = await sb.from(K.table).delete().eq('id', ed.row.id);
    if (error) { flash($('eMsg'), '삭제 실패: ' + error.message, false); return; }
    data[ed.kind] = data[ed.kind].filter(x => x.id !== ed.row.id);
    const kind = ed.kind; ed.dirty = false; closeEditor(); render(kind); toast('삭제했습니다.');
  });
})();
