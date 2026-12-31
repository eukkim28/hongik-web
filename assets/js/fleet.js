// 차량 안내 — 차량 페이지(fleet.html) 목록·필터·사진 크게 보기 + 홈(index.html) 차량 카드
// 데이터: Supabase fleet_vehicles (관리자 페이지에서 편집). 불러오지 못하면 fleet-data.js / 기존 카드 사용.
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TYPES = ['all', 'premium', 'standard', 'mid', 'lift'];
  const ALIAS = { limousine: 'premium' }; // 우등·리무진은 같은 차량 → 예전 주소(?type=limousine)도 우등·리무진으로

  async function loadFleet() {
    const sb = window.HONGIK_SB;
    if (sb) {
      const { data, error } = await sb.from('fleet_vehicles')
        .select('slug,type,tag,name,summary,specs,points,photos,sort_order')
        .eq('published', true).order('sort_order');
      if (!error && data && data.length) {
        return data.map(r => ({ id: r.slug, type: r.type, tag: r.tag, name: r.name, summary: r.summary || '',
          specs: r.specs || [], points: r.points || [], photos: (r.photos || []).filter(p => p && p.src) }));
      }
    }
    return window.FLEET || null;
  }
  const photosOf = v => v.photos;
  const quoteHref = v => `quote.html?vehicle=${encodeURIComponent(v.id)}&vtype=${v.type}`;

  // ================= 홈 차량 카드 =================
  async function home(grid) {
    const chips = document.querySelectorAll('.chip[data-filter]');
    const fleet = await loadFleet();
    if (fleet && window.HONGIK_SB) {
      // 홈에는 사진이 있는 차량만, 중형은 차량 안내에서만 보여 줌
      grid.innerHTML = fleet.filter(v => v.type !== 'mid' && v.photos.length).map(v => {
        const p = photosOf(v)[0];
        const specs = v.specs.slice(0, 2).map(([k, val]) => `<span>${esc(k)} <b>${esc(val)}</b></span>`).join('');
        return `
          <a class="car" data-type="${v.type}" href="fleet.html#${encodeURIComponent(v.id)}">
            <div class="car-img"><img src="${esc(p.src)}" alt="${esc(p.alt || v.name)}" loading="lazy" /></div>
            <div class="car-body">
              <span class="car-tag${v.type === 'lift' ? ' lift' : ''}">${esc(v.tag)}</span>
              <h3>${esc(v.name)}</h3>
              <p>${esc(v.summary)}</p>
              <div class="car-specs">${specs}</div>
            </div>
          </a>`;
      }).join('');
    }
    function apply(type) {
      chips.forEach(c => c.classList.toggle('active', c.dataset.filter === type));
      let n = 0;
      const firstLift = grid.querySelector('.car[data-type="lift"]');
      grid.querySelectorAll('.car[data-type]').forEach(car => {
        // '전체'에서는 리프트 차량 중 첫 번째(우등 리프트)만 보여 3대가 나란히 나오게 함
        const show = type === 'all' ? car.dataset.type !== 'lift' || car === firstLift : car.dataset.type === type;
        car.hidden = !show;
        if (show) { car.classList.add('in'); n++; }
      });
      grid.classList.toggle('cols-2', n === 2);
      const shown = [...grid.querySelectorAll('.car[data-type]')].filter(c => !c.hidden);
      grid.querySelectorAll('.car').forEach(c => c.classList.toggle('last-odd', n > 1 && n % 2 === 1 && c === shown[n - 1]));
    }
    chips.forEach(c => c.addEventListener('click', () => apply(c.dataset.filter)));
    apply('all');
  }

  // ================= 차량 페이지 =================
  async function page(list) {
    const fleet = await loadFleet();
    if (!fleet) { list.innerHTML = '<p class="a-empty-public">차량 정보를 불러오지 못했습니다. 02-3141-8500으로 문의해 주세요.</p>'; return; }

    list.innerHTML = fleet.map((v, i) => {
      const photos = photosOf(v), main = photos[0];
      const thumbs = photos.map((p, j) => `
        <button class="thumb${j === 0 ? ' active' : ''}${p.video ? ' is-video' : ''}" data-v="${i}" data-p="${j}" aria-label="${esc(p.alt)} 보기">
          <img src="${esc(p.src)}" alt="" loading="lazy" />
        </button>`).join('');
      const specs = v.specs.map(([k, val]) => `<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('');
      const points = v.points.map(t => `<li>${esc(t)}</li>`).join('');
      return `
      <article class="vehicle" id="${esc(v.id)}" data-type="${v.type}">
        <div class="v-gallery">
          ${main ? `<button class="v-main" data-v="${i}" data-p="0" aria-label="사진 크게 보기">
            <img src="${esc(main.src)}" alt="${esc(main.alt)}" loading="${i < 2 ? 'eager' : 'lazy'}" />
            <span class="v-zoom">⤢ 크게 보기 · 사진 ${photos.length}장</span>
          </button>` : `<div class="v-main v-nophoto"><b>${esc(v.name)}</b><span>사진을 준비하고 있습니다</span></div>`}
          ${photos.length > 1 ? `<div class="v-thumbs">${thumbs}</div>` : ''}
        </div>
        <div class="v-info">
          <span class="car-tag${v.type === 'lift' ? ' lift' : ''}">${esc(v.tag)}</span>
          <h2>${esc(v.name)}</h2>
          <p class="v-summary">${esc(v.summary).replace(/\. (?=\S)/g, '.<br class="br-pc"> ')}</p>
          <dl class="v-specs">${specs}</dl>
          <ul class="v-points">${points}</ul>
          <div class="v-actions">
            <a class="btn btn-primary" href="${quoteHref(v)}">이 차량으로 견적 문의</a>
            <a class="btn btn-line" href="tel:0231418500">전화 문의</a>
          </div>
        </div>
      </article>`;
    }).join('');

    // 세로로 찍은 사진은 잘리지 않게 전체를 보여 주고, 남는 양옆은 같은 사진을 흐리게 깔아 채움
    list.querySelectorAll('button.v-main').forEach(btn => {
      const img = btn.querySelector('img');
      const fit = () => {
        const tall = img.naturalHeight > img.naturalWidth;
        btn.classList.toggle('tall', tall);
        btn.style.setProperty('--bg', tall ? `url("${img.currentSrc || img.src}")` : 'none');
      };
      img.addEventListener('load', fit);
      if (img.complete && img.naturalWidth) fit();
    });

    // 썸네일 → 대표 사진 교체, 대표 사진 → 크게 보기
    list.addEventListener('click', e => {
      const t = e.target.closest('.thumb');
      if (t) {
        const p = photosOf(fleet[t.dataset.v])[t.dataset.p];
        const card = t.closest('.vehicle');
        const mainBtn = card.querySelector('.v-main');
        const img = mainBtn.querySelector('img');
        img.src = p.src; img.alt = p.alt;
        mainBtn.dataset.p = t.dataset.p;
        mainBtn.classList.toggle('is-video', !!p.video);
        mainBtn.setAttribute('aria-label', p.video ? '영상 재생' : '사진 크게 보기');
        card.querySelectorAll('.thumb').forEach(b => b.classList.toggle('active', b === t));
        return;
      }
      const m = e.target.closest('button.v-main');
      if (m) openLightbox(+m.dataset.v, +m.dataset.p);
    });

    // 필터
    const chips = document.querySelectorAll('.chip[data-filter]');
    const vehicles = list.querySelectorAll('.vehicle');
    const count = document.getElementById('filterCount');
    const liftNote = document.getElementById('liftNote');
    function applyFilter(type, push) {
      let n = 0;
      chips.forEach(c => {
        const on = c.dataset.filter === type;
        c.classList.toggle('active', on);
        c.setAttribute('aria-selected', on);
        // 모바일 가로 스크롤 줄에서 선택된 칩이 보이게
        if (on) { const row = c.parentElement; row.scrollLeft = c.offsetLeft - row.offsetLeft - 16; }
      });
      vehicles.forEach(el => {
        const show = type === 'all' || el.dataset.type === type;
        el.hidden = !show;
        if (show) n++;
      });
      liftNote.hidden = type !== 'lift';
      count.textContent = `${n}개 차종`;
      if (push) history.replaceState(null, '', type === 'all' ? location.pathname : `${location.pathname}?type=${type}`);
    }
    chips.forEach(c => c.addEventListener('click', () => {
      applyFilter(c.dataset.filter, true);
      const top = document.getElementById('filterBar').offsetTop - 20;
      if (window.scrollY > top) window.scrollTo({ top, behavior: 'smooth' });
    }));
    let param = new URLSearchParams(location.search).get('type');
    param = ALIAS[param] || param;
    applyFilter(TYPES.includes(param) ? param : 'all', false);
    // 홈에서 특정 차량(#slug)으로 들어온 경우 그 차량으로 이동
    if (location.hash) {
      const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (el) setTimeout(() => el.scrollIntoView(), 50);
    }

    // 사진 크게 보기
    const lb = document.getElementById('lightbox');
    const lbImg = document.getElementById('lbImg');
    const lbCap = document.getElementById('lbCaption');
    const lbCount = document.getElementById('lbCount');
    // 영상: photos 항목에 video 주소가 있으면 크게 보기에서 재생 (src는 정지 화면)
    const lbVid = document.createElement('video');
    lbVid.controls = true; lbVid.muted = true; lbVid.loop = true; lbVid.playsInline = true; lbVid.hidden = true;
    lbImg.after(lbVid);
    const stopVid = () => { lbVid.pause(); lbVid.removeAttribute('src'); lbVid.load(); lbVid.hidden = true; };
    let cur = { v: 0, p: 0 }, lastFocus = null;
    function show() {
      const photos = photosOf(fleet[cur.v]), p = photos[cur.p];
      lbImg.src = p.src; lbImg.alt = p.alt; lbImg.hidden = !!p.video;
      if (p.video) { lbVid.poster = p.src; lbVid.src = p.video; lbVid.setAttribute('aria-label', p.alt); lbVid.hidden = false; lbVid.play().catch(() => {}); } else stopVid();
      lbCap.textContent = p.alt;
      lbCount.textContent = `${cur.p + 1} / ${photos.length}`;
      const multi = photos.length > 1;
      document.getElementById('lbPrev').hidden = !multi;
      document.getElementById('lbNext').hidden = !multi;
    }
    function openLightbox(v, p) {
      cur = { v, p }; lastFocus = document.activeElement;
      show(); lb.hidden = false; document.body.style.overflow = 'hidden';
      document.getElementById('lbClose').focus();
    }
    function close() { stopVid(); lb.hidden = true; document.body.style.overflow = ''; lastFocus && lastFocus.focus(); }
    function step(d) { const n = photosOf(fleet[cur.v]).length; cur.p = (cur.p + d + n) % n; show(); }
    document.getElementById('lbClose').addEventListener('click', close);
    document.getElementById('lbPrev').addEventListener('click', () => step(-1));
    document.getElementById('lbNext').addEventListener('click', () => step(1));
    lb.addEventListener('click', e => { if (e.target === lb) close(); });
    document.addEventListener('keydown', e => {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    });
    let sx = null;
    lb.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', e => {
      if (sx === null) return;
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
      sx = null;
    });
  }

  const list = document.getElementById('vehicleList');
  const grid = document.getElementById('fleetGrid');
  if (list) page(list);
  else if (grid) home(grid);
})();
