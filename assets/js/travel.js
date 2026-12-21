// 여행상품 — 목록(travel.html), 상세(trip.html), 홈 미리보기(index.html)
// 상품 데이터는 Supabase travel_products (관리자 페이지에서 등록·수정, published=true 만 공개)
(function () {
  const sb = window.HONGIK_SB;
  if (!sb) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const won = n => Number(n).toLocaleString('ko-KR') + '원';
  const priceText = p => p.price ? `${won(p.price)}~${p.price_note ? ` <small>${esc(p.price_note)}</small>` : ''}` : esc(p.price_note || '견적 문의');
  const COLS = 'slug,title,category,duration,departure,season,summary,price,price_note,cover_url,sort_order';

  function card(p) {
    return `
      <a class="trip reveal" href="trip.html?p=${encodeURIComponent(p.slug)}">
        <div class="trip-img"><img src="${esc(p.cover_url || 'assets/img/travel-coast.webp')}" alt="${esc(p.title)}" loading="lazy" /></div>
        <div class="trip-body">
          <span class="trip-meta">${esc([p.category, p.duration].filter(Boolean).join(' · '))}</span>
          <h3>${esc(p.title)}</h3>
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
  async function list() {
    const box = $('travelList');
    const { data, error } = await sb.from('travel_products').select(COLS).eq('published', true)
      .order('sort_order').order('created_at', { ascending: false });
    box.setAttribute('aria-busy', 'false');
    if (error || !data || !data.length) { box.innerHTML = ''; $('travelEmpty').hidden = false; return; }

    const cats = [...new Set(data.map(p => p.category).filter(Boolean))];
    $('travelChips').insertAdjacentHTML('beforeend', cats.map(c => `<button class="chip" data-cat="${esc(c)}" role="tab">${esc(c)}</button>`).join(''));
    function show(cat) {
      const rows = cat === 'all' ? data : data.filter(p => p.category === cat);
      box.innerHTML = rows.map(card).join('');
      revealNew(box);
      $('travelCount').textContent = `${rows.length}개 상품`;
      document.querySelectorAll('#travelChips .chip').forEach(b => b.classList.toggle('active', b.dataset.cat === cat));
    }
    $('travelChips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) show(b.dataset.cat); });
    const want = new URLSearchParams(location.search).get('cat');
    show(want && cats.includes(want) ? want : 'all');
  }

  // ---------- 상세 ----------
  async function detail() {
    const qs = new URLSearchParams(location.search);
    const slug = qs.get('p') || '';
    // ?preview=1 : 관리자로 로그인한 상태면 비공개 상품도 미리보기 (고객에게는 여전히 안 보임)
    let q = sb.from('travel_products').select('*').eq('slug', slug);
    if (!qs.has('preview')) q = q.eq('published', true);
    const { data: p } = await q.maybeSingle();
    if (p && !p.published) document.body.insertAdjacentHTML('afterbegin', '<div class="preview-banner">미리보기 · 아직 공개되지 않은 상품입니다</div>');
    $('tripMain').setAttribute('aria-busy', 'false');
    if (!p) { $('tripMain').hidden = true; $('tripMissing').hidden = false; document.title = '여행상품을 찾을 수 없습니다 | 홍익관광'; return; }

    document.title = `${p.title} | 홍익관광 여행상품`;
    const meta = document.querySelector('meta[name="description"]');
    if (meta && p.summary) meta.content = p.summary;
    $('crumbTitle').textContent = p.title;
    $('tripTitle').textContent = p.title;
    $('tripSummary').textContent = p.summary || '';
    $('tripCover').style.backgroundImage = `url('${p.cover_url || 'assets/img/travel-coast.webp'}')`;
    $('tripMeta').innerHTML = [p.category, p.duration, p.season].filter(Boolean).map(t => `<span>${esc(t)}</span>`).join('');

    const photos = (Array.isArray(p.gallery) && p.gallery.length ? p.gallery : [p.cover_url]).filter(Boolean);
    $('tripGallery').innerHTML = `
      <div class="tg-main"><img id="tgMain" src="${esc(photos[0])}" alt="${esc(p.title)}" /></div>
      ${photos.length > 1 ? `<div class="v-thumbs">${photos.map((src, i) => `<button class="thumb${i ? '' : ' active'}" data-src="${esc(src)}" aria-label="사진 ${i + 1}"><img src="${esc(src)}" alt="" /></button>`).join('')}</div>` : ''}`;
    $('tripGallery').addEventListener('click', e => {
      const t = e.target.closest('.thumb'); if (!t) return;
      $('tgMain').src = t.dataset.src;
      $('tripGallery').querySelectorAll('.thumb').forEach(b => b.classList.toggle('active', b === t));
    });

    if (p.description) { $('tripDesc').innerHTML = esc(p.description).replace(/\n/g, '<br>'); $('blockDesc').hidden = false; }
    if (p.highlights && p.highlights.length) {
      $('tripHighlights').innerHTML = p.highlights.map(h => `<li>${esc(h)}</li>`).join('');
      $('blockHighlights').hidden = false;
    }
    if (Array.isArray(p.itinerary) && p.itinerary.length) {
      $('tripItinerary').innerHTML = p.itinerary.map(d => `
        <div class="it-day">
          <div class="it-label">${esc(d.day)}</div>
          <div class="it-body"><b>${esc(d.title || '')}</b><ul>${(d.items || []).map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>
        </div>`).join('');
      $('blockItinerary').hidden = false;
    }
    if ((p.includes && p.includes.length) || (p.excludes && p.excludes.length)) {
      $('tripIncludes').innerHTML = (p.includes || []).map(i => `<li>${esc(i)}</li>`).join('') || '<li>-</li>';
      $('tripExcludes').innerHTML = (p.excludes || []).map(i => `<li>${esc(i)}</li>`).join('') || '<li>-</li>';
      $('blockInc').hidden = false;
    }

    const facts = [['여행 기간', p.duration], ['출발', p.departure], ['추천 시기', p.season], ['최소 인원', p.min_people ? `${p.min_people}명 이상` : '']].filter(r => r[1]);
    $('tripFacts').innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    $('tripPrice').innerHTML = `<small>예상 금액</small><strong>${priceText(p)}</strong>`;
    $('tripQuote').href = `quote.html?service=${encodeURIComponent('관광·여행')}&trip=${encodeURIComponent(p.slug)}&tripTitle=${encodeURIComponent(p.title)}`;
    // 모바일 하단 '견적 문의' 버튼도 이 상품으로 연결
    const mq = document.querySelector('.mobile-bar .m-quote');
    if (mq) mq.href = $('tripQuote').href;
  }

  // ---------- 홈 미리보기 (최대 3개) ----------
  async function home() {
    const box = document.querySelector('[data-travel-home]');
    const { data, error } = await sb.from('travel_products').select(COLS).eq('published', true)
      .order('sort_order').order('created_at', { ascending: false }).limit(3);
    if (error || !data || !data.length) return; // 불러오지 못하면 기존 카드 유지
    box.innerHTML = data.map(card).join('');
    revealNew(box);
  }

  if ($('travelList')) list();
  else if ($('tripMain')) detail();
  else if (document.querySelector('[data-travel-home]')) home();
})();
