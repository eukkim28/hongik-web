// 여행상품 — 목록(travel.html), 상세(trip.html), 홈 미리보기(index.html)
// 상품 데이터는 Supabase travel_products (관리자 페이지에서 등록·수정, published=true 만 공개)
(function () {
  const sb = window.HONGIK_SB;
  if (!sb) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const won = n => Number(n).toLocaleString('ko-KR') + '원';
  const priceText = p => p.price ? `${won(p.price)}~${p.price_note ? ` <small>${esc(p.price_note)}</small>` : ''}` : esc(p.price_note || '견적 문의');
  const COLS = 'slug,title,category,duration,departure,season,summary,price,price_note,cover_url,sort_order,region,season_start,season_end';

  // 하나개 셔틀: 여행상품 맨 앞에 항상 고정 (관리자 상품 목록과 별개, 예약은 셔틀 예약 사이트)
  const OPEN = (window.HONGIK_SITE || {}).hanagaeOpen;   // 운행 여부는 layout.js 의 hanagaeOpen 한 줄로 정함
  const PINNED = `
      <a class="trip reveal" href="https://hongiktour.vercel.app/" target="_blank" rel="noopener">
        <div class="trip-img"><img src="assets/img/fleet-sunset-v3.webp" alt="해 질 녘 해안도로를 달리는 홍익관광복지재단 버스" loading="lazy" /></div>
        <div class="trip-body">
          <span class="trip-meta">셔틀버스 · 당일 왕복</span>
          <h3>하나개 해수욕장 셔틀버스</h3>
          <p>${OPEN ? '고속터미널과 합정에서 출발하는 왕복 셔틀입니다. 좌석은 온라인으로 예약합니다.' : '고속터미널과 합정에서 출발하는 왕복 셔틀입니다. 겨울에는 쉬고, 2027년 3월 1일부터 온라인으로 예약을 받습니다.'}</p>
          <div class="trip-foot"><span class="trip-price-sm">1인 왕복 20,000원</span><span class="link-arrow">${OPEN ? '예약하기' : '안내 보기'}</span></div>
        </div>
      </a>`;

  // 기차여행: 업무협약을 맺은 홍익관광개발 홈페이지로 연결 (예약·결제는 그쪽에서 함). 제휴 전용 주소를 받으면 TRAIN_URL만 바꾸면 됨
  const TRAIN_URL = 'https://www.ktxtour.co.kr/';
  const TRAIN = `
      <a class="trip reveal" href="${TRAIN_URL}" target="_blank" rel="noopener">
        <div class="trip-img"><img src="assets/img/travel-ktx-boarding-v4.webp" alt="기차역 앞에서 전용버스로 이동하는 여행객들" loading="lazy" /></div>
        <div class="trip-body">
          <span class="trip-meta">기차여행 · 당일 · 숙박</span>
          <h3>KTX·SRT 기차여행</h3>
          <p>업무협약을 맺은 홍익관광개발 홈페이지에서 일정과 요금을 보고 바로 예약하실 수 있습니다.</p>
          <div class="trip-foot"><span class="trip-price-sm">예약·결제: 홍익관광개발</span><span class="link-arrow">상품 보기</span></div>
        </div>
      </a>`;

  function card(p) {
    return `
      <a class="trip reveal${ended(p) ? ' is-ended' : ''}" href="trip.html?p=${encodeURIComponent(p.slug)}">
        <div class="trip-img"><img src="${esc(p.cover_url || 'assets/img/travel-coast-v3.webp')}" alt="${esc(p.title)}" loading="lazy" />${ended(p) ? '<span class="trip-badge">시즌종료</span>' : ''}</div>
        <div class="trip-body">
          <span class="trip-meta">${esc([p.region, p.duration, p.season].filter(Boolean).join(' · '))}</span>
          <h3>${ended(p) ? '[시즌종료] ' : ''}${esc(p.title)}</h3>
          <p>${esc(p.summary || '')}</p>
          <div class="trip-foot"><span class="trip-price-sm">${priceText(p)}</span><span class="link-arrow">자세히</span></div>
        </div>
      </a>`;
  }
  function revealNew(root) {
    // site.js 의 등장 효과는 처음 로드 때만 감시하므로, 나중에 그린 카드는 바로 보이게 함
    root.querySelectorAll('.reveal').forEach(el => requestAnimationFrame(() => el.classList.add('in')));
  }

  // ---------- 목록 ----------
  const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
  const ended = p => !!(p.season_end && p.season_end < today());
  const seasonsOf = p => {
    if (!p.season_start || !p.season_end) return ['연중'];
    const name = m => (m >= 3 && m <= 5 ? '봄' : m >= 6 && m <= 8 ? '여름' : m >= 9 && m <= 11 ? '가을' : '겨울');
    const out = new Set(), d = new Date(p.season_start + 'T00:00:00Z'), e = new Date(p.season_end + 'T00:00:00Z');
    for (let i = 0; i < 12 && d <= e; i++) { out.add(name(d.getUTCMonth() + 1)); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1); }
    return [...out];
  };
  const daysOf = p => { const m = /(\d+)\s*박/.exec(p.duration || ''); return m ? `${m[1]}박 ${+m[1] + 1}일` : '당일'; };
  // 시즌이 끝난 상품은 숨기지 않고 [시즌종료]로 표시해 뒤로 보냄
  const byOpen = rows => [...rows.filter(p => !ended(p)), ...rows.filter(ended)];
  // 맨 앞에 고정하는 카드. any = 계절·기간을 골라도 항상 나옴
  const PINS = [{ category: '바다·섬', duration: '당일', html: PINNED }, { category: '기차여행', any: true, html: TRAIN }];

  async function list() {
    const box = $('travelList');
    const { data, error } = await sb.from('travel_products').select(COLS).eq('published', true)
      .order('sort_order').order('created_at', { ascending: false });
    box.setAttribute('aria-busy', 'false');
    const all = error || !data ? [] : byOpen(data);
    const withPin = [...PINS, ...all];
    const ORDER = ['꽃·축제', '바다·섬', '산·자연', '역사·문화', '기차여행'];
    const rank = c => (ORDER.indexOf(c) + 1 || 99);
    const cats = [...new Set(withPin.map(p => p.category).filter(Boolean))].sort((x, y) => rank(x) - rank(y));
    const cnt = c => withPin.filter(p => p.category === c).length;
    $('filterBar').hidden = withPin.length < 2; // 상품이 하나뿐이면 고를 것이 없으므로 숨김
    $('travelChips').innerHTML = `<button class="chip active" data-cat="all" role="tab">전체 ${withPin.length}</button>`
      + cats.map(c => `<button class="chip" data-cat="${esc(c)}" role="tab">${esc(c)} ${cnt(c)}</button>`).join('');
    const fill = (id, label, vals) => { $(id).innerHTML = `<option value="">${label}</option>` + vals.map(v => `<option>${esc(v)}</option>`).join(''); };
    fill('fSeason', '모든 계절', ['봄', '여름', '가을', '겨울', '연중'].filter(v => withPin.some(p => seasonsOf(p).includes(v))));
    fill('fDays', '모든 기간', [...new Set(withPin.filter(p => !p.any).map(daysOf))].sort((x, y) => (x === '당일' ? 0 : parseInt(x, 10)) - (y === '당일' ? 0 : parseInt(y, 10))));
    const want = new URLSearchParams(location.search).get('cat');
    let cat = want && cats.includes(want) ? want : 'all';
    function show() {
      const se = $('fSeason').value, dy = $('fDays').value;
      const ok = p => (cat === 'all' || p.category === cat) && (p.any || ((!se || seasonsOf(p).includes(se)) && (!dy || daysOf(p) === dy)));
      const rows = all.filter(ok), pins = PINS.filter(ok);
      box.innerHTML = pins.map(p => p.html).join('') + rows.map(card).join('');
      revealNew(box);
      const n = rows.length + pins.length;
      $('travelCount').textContent = `${n}개 상품`;
      $('travelEmpty').hidden = n > 0;
      document.querySelectorAll('#travelChips .chip').forEach(b => b.classList.toggle('active', b.dataset.cat === cat));
    }
    $('travelChips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { cat = b.dataset.cat; show(); } });
    $('fSeason').addEventListener('change', show);
    $('fDays').addEventListener('change', show);
    show();
  }

  // ---------- 상세 ----------
  // "09:30 장소: 볼거리 (약 90분)" 꼴의 줄을 시각·장소·설명으로 나눠 보여줌 (꼴이 다르면 그대로)
  // 사진 이름표(place)가 방문지·일정 이름에 들어 있으면 그 사진을 붙임. 같은 묶음 안에서는 한 번만 쓰고, 안 쓴 사진을 먼저 고름
  const flat = s => String(s || '').replace(/[\s·,.()'"’‘]/g, '');
  const NO_PHOTO = /휴게소|출발$|도착$/;
  function photoPicker(p) {
    const rows = (p.photo_info || []).filter(x => x.src && x.place).map(x => ({ ...x, keys: x.place.split(',').map(flat).filter(Boolean) }));
    const seen = new Set();
    // names: 이 구역의 방문지 이름 전부. 이름이 딱 맞는 곳이 따로 있는 사진은 설명 글에서 먼저 써 버리지 않는다
    return (names) => {
      const mine = new Set(), all = (names || []).map(flat);
      const kept = new Set(rows.filter(x => all.some(n => x.keys.some(k => n.includes(k)))).map(x => x.src));
      return (name, desc) => {
        for (const [by, text] of [['name', flat(name)], ['desc', flat(desc)]]) {
          const hit = rows.map(x => ({ x, n: Math.max(0, ...x.keys.filter(k => text.includes(k)).map(k => k.length)) })).filter(h => h.n && !mine.has(h.x.src) && !(by === 'desc' && kept.has(h.x.src)));
          if (!hit.length) continue;
          const best = Math.max(...hit.map(h => h.n)), same = hit.filter(h => h.n === best);
          const pick = (same.find(h => !seen.has(h.x.src)) || same[0]).x;
          mine.add(pick.src); seen.add(pick.src);
          return pick;
        }
        return null;
      };
    };
  }
  // 사진 속 장소가 방문지 이름과 다르면(예: 케이블카 일정에 호수 사진) 무엇을 찍은 사진인지 적는다
  const cap = (x, name) => { const t = x.place.split(',')[0].trim(); return flat(name).includes(flat(t)) || flat(t).includes(flat(name)) ? '' : `<figcaption>${esc(t)}</figcaption>`; };
  const img = (x, alt) => `<img src="${esc(x.src)}" alt="${esc(alt)}" loading="lazy" decoding="async" />`;
  function stop(line, pick) {
    const m = /^(\d{1,2}:\d{2}(?:\u00b7\d{1,2}:\d{2})*)\s+(.+)$/.exec(line);
    let rest = m ? m[2] : line, dur = '';
    const d = /\s*\((약\s*[^)]+)\)\s*$/.exec(rest);
    if (d) { dur = d[1]; rest = rest.slice(0, d.index); }
    const i = rest.indexOf(': ');
    const name = i > 0 ? rest.slice(0, i) : rest, desc = i > 0 ? rest.slice(i + 2) : '';
    const ph = pick && !NO_PHOTO.test(name) ? pick(name, desc) : null;
    return `<li${ph ? ' class="has-ph"' : ''}><span class="it-time">${m ? esc(m[1]).replace(/\u00b7/g, '<br>') : ''}</span><div><strong>${esc(name)}</strong>${dur ? `<em>${esc(dur)}</em>` : ''}${desc ? `<p>${esc(desc)}</p>` : ''}</div>${ph ? `<figure class="it-ph">${img(ph, ph.place.split(',')[0].trim())}${cap(ph, name)}</figure>` : ''}</li>`;
  }
  async function detail() {
    const qs = new URLSearchParams(location.search);
    const slug = qs.get('p') || '';
    // ?preview=1 : 관리자로 로그인한 상태면 비공개 상품도 미리보기 (고객에게는 여전히 안 보임)
    let q = sb.from('travel_products').select('*').eq('slug', slug);
    if (!qs.has('preview')) q = q.eq('published', true);
    const { data: p } = await q.maybeSingle();
    if (p && !p.published) document.body.insertAdjacentHTML('afterbegin', '<div class="preview-banner">미리보기 · 아직 공개되지 않은 상품입니다</div>');
    $('tripMain').setAttribute('aria-busy', 'false');
    if (!p) { $('tripMain').hidden = true; $('tripMissing').hidden = false; document.title = '여행상품을 찾을 수 없습니다 | 홍익관광복지재단'; return; }

    document.title = `${p.title} | 홍익관광복지재단 여행상품`;
    const meta = document.querySelector('meta[name="description"]');
    if (meta && p.summary) meta.content = p.summary;
    $('crumbTitle').textContent = p.title;
    // 제목은 쌍점(:) 뒤에서 먼저 줄을 바꾸고, '1박 2일'은 한 덩어리로 둔다
    $('tripTitle').innerHTML = ((ended(p) ? '[시즌종료] ' : '') + p.title).split(/(?<=:)\s+/).map(s => `<span class="t-part">${esc(s).replace(/(\d+박)\s+(\d+일)/g, '$1&nbsp;$2')}</span>`).join(' ');
    $('tripSummary').textContent = p.summary || '';
    $('tripCover').style.backgroundImage = `url('${p.cover_url || 'assets/img/travel-coast-v3.webp'}')`;
    $('tripMeta').innerHTML = [p.region, p.duration, p.season].filter(Boolean).map(t => `<span>${esc(t)}</span>`).join('');

    // 위쪽 큰 배경이 대표 사진이므로 아래 사진은 다른 장소부터 최대 6장 (사진이 한 장뿐이면 그 사진)
    const every = (Array.isArray(p.gallery) && p.gallery.length ? p.gallery : [p.cover_url]).filter(Boolean);
    const placeOf = src => ((p.photo_info || []).find(x => x.src === src) || {}).place || src;
    const shown = new Set([placeOf(every[0])]);
    const rest = every.slice(1).filter(src => { const k = placeOf(src); if (shown.has(k)) return false; shown.add(k); return true; }).slice(0, 6);
    const photos = rest.length ? rest : every.slice(0, 1);
    const altOf = src => { const k = placeOf(src); return k === src ? p.title : k.split(',')[0]; };
    $('tripGallery').innerHTML = `
      <div class="tg-main"><img id="tgMain" src="${esc(photos[0])}" alt="${esc(altOf(photos[0]))}" /></div>
      ${photos.length > 1 ? `<div class="v-thumbs">${photos.map((src, i) => `<button class="thumb${i ? '' : ' active'}" data-src="${esc(src)}" aria-label="사진 ${i + 1}: ${esc(altOf(src))}"><img src="${esc(src)}" alt="" /></button>`).join('')}</div>` : ''}`;
    $('tripGallery').addEventListener('click', e => {
      const t = e.target.closest('.thumb'); if (!t) return;
      $('tgMain').src = t.dataset.src; $('tgMain').alt = altOf(t.dataset.src);
      $('tripGallery').querySelectorAll('.thumb').forEach(b => b.classList.toggle('active', b === t));
    });

    if (p.description) { $('tripDesc').innerHTML = esc(p.description).replace(/\n/g, '<br>'); $('blockDesc').hidden = false; }
    const pickFor = photoPicker(p);
    if (p.highlights && p.highlights.length) {
      const pick = pickFor(p.highlights.map(h => h.split(':')[0]));
      $('tripHighlights').innerHTML = p.highlights.map(h => { const i = h.indexOf(':'); const name = i > 0 ? h.slice(0, i).trim() : h, desc = i > 0 ? h.slice(i + 1).trim() : '', ph = pick(name, desc);
        return `<li${ph ? ' class="has-ph"' : ''}>${ph ? `<figure>${img(ph, ph.place.split(',')[0].trim())}${cap(ph, name)}</figure>` : ''}<div><b>${esc(name)}</b>${desc ? `<span>${esc(desc)}</span>` : ''}</div></li>`; }).join('');
      const cards = $('tripHighlights').querySelectorAll('.has-ph');
      if (cards.length % 2) cards[cards.length - 1].classList.add('is-wide');   // 홀수로 남는 카드는 가로로 길게
      const plain = $('tripHighlights').querySelectorAll('li:not(.has-ph)');
      if (cards.length && plain.length % 2) plain[plain.length - 1].classList.add('is-full');
      $('blockHighlights').hidden = false;
    }
    if (Array.isArray(p.itinerary) && p.itinerary.length) {
      const pick = pickFor(p.itinerary.flatMap(d => d.items || []).map(l => l.replace(/^[\d:\u00b7]+\s+/, '').split(': ')[0]).filter(n => !NO_PHOTO.test(n)));
      $('tripItinerary').innerHTML = p.itinerary.map(d => `
        <div class="it-day">
          <div class="it-label">${esc(d.day)}</div>
          <div class="it-body"><b>${esc(d.title || '')}</b><ol class="it-line">${(d.items || []).map(l => stop(l, pick)).join('')}</ol></div>
        </div>`).join('');
      $('blockItinerary').hidden = false;
    }
    if ((p.includes && p.includes.length) || (p.excludes && p.excludes.length)) {
      $('tripIncludes').innerHTML = (p.includes || []).map(i => `<li>${esc(i)}</li>`).join('') || '<li>-</li>';
      $('tripExcludes').innerHTML = (p.excludes || []).map(i => `<li>${esc(i)}</li>`).join('') || '<li>-</li>';
      $('blockInc').hidden = false;
    }

    const cr = (p.photo_info || []).filter(x => x.credit);
    if (cr.length) {
      const a = (u, s) => (/^https:\/\//.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener">${s}</a>` : s);
      $('tripCredits').innerHTML = `<summary>사진 출처</summary><p>여행지 사진은 계절과 날씨에 따라 실제 모습과 다를 수 있습니다. 크기와 비율을 조정해 실었습니다.</p><ul>${cr.map(x => `<li>${esc((x.place || '').split(',')[0])} · ${a(x.source, esc(x.credit))} · ${a(x.license_url, esc(x.license || ''))}</li>`).join('')}</ul>`;
      $('tripCredits').hidden = false;
    }

    const facts = [['지역', p.region], ['여행 기간', p.duration], ['출발', p.departure], ['추천 시기', p.season], ['최소 인원', p.min_people ? `${p.min_people}명 이상` : '']].filter(r => r[1]);
    $('tripFacts').innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    $('tripPrice').innerHTML = ended(p)
      ? '<small>시즌종료</small><strong>다음 시즌 일정 문의</strong>'
      : `<small>요금</small><strong>${priceText(p)}</strong>`;
    $('tripQuote').href = `quote.html?service=${encodeURIComponent('관광·여행')}&trip=${encodeURIComponent(p.slug)}&tripTitle=${encodeURIComponent(p.title)}`;
    // 모바일 하단 '견적 문의' 버튼도 이 상품으로 연결
    const mq = document.querySelector('.mobile-bar .m-quote');
    if (mq) mq.href = $('tripQuote').href;
  }

  // ---------- 홈 미리보기 (하나개·기차여행 고정 + 상품 1개) ----------
  async function home() {
    const box = document.querySelector('[data-travel-home]');
    const { data, error } = await sb.from('travel_products').select(COLS).eq('published', true)
      .order('sort_order').order('created_at', { ascending: false });
    if (error || !data) return; // 불러오지 못하면 기존 카드 유지
    box.innerHTML = PINNED + TRAIN + byOpen(data).slice(0, 1).map(card).join('');
    revealNew(box);
  }

  if ($('travelList')) list();
  else if ($('tripMain')) detail();
  else if (document.querySelector('[data-travel-home]')) home();
})();
