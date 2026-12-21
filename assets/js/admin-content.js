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
      blank: () => ({ slug: newSlug('trip'), title: '', category: '버스여행', duration: '', departure: '', season: '', summary: '', description: '',
        highlights: [], itinerary: [], includes: [], excludes: [], price: null, price_note: '', min_people: null, cover_url: null, gallery: [], published: false }),
      name: r => r.title || '(제목 없음)',
      sub: r => [r.category, r.duration, r.price ? Number(r.price).toLocaleString() + '원~' : r.price_note].filter(Boolean).join(' · '),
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
  const TYPE_TAG = { premium: '우등·리무진', standard: '대형', lift: '휠체어 리프트' };
  const data = { trips: [], fleet: [] };

  // ---------- 목록 ----------
  async function load(kind) {
    const K = KINDS[kind];
    const { data: rows, error } = await sb.from(K.table).select(K.cols).order(K.order).order('created_at');
    if (error) { $(K.listEl).innerHTML = `<p class="a-empty">불러오기 실패: ${esc(error.message)}</p>`; return; }
    data[kind] = rows || [];
    render(kind);
  }
  function render(kind) {
    const K = KINDS[kind], rows = data[kind];
    $(K.listEl).innerHTML = rows.length ? rows.map((r, i) => {
      const th = K.thumb(r);
      return `
      <div class="c-item${r.published ? '' : ' is-draft'}" data-id="${r.id}">
        <div class="c-thumb">${th ? `<img src="${esc(view(th))}" alt="" loading="lazy" />` : '<span>사진 없음</span>'}</div>
        <div class="c-info"><b>${esc(K.name(r))}</b><small>${esc(K.sub(r))}</small></div>
        <span class="pill ${r.published ? 'st-won' : 'st-lost'}">${r.published ? '공개' : '숨김'}</span>
        <div class="c-order">
          <button class="a-btn sm" data-move="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">▲</button>
          <button class="a-btn sm" data-move="1" ${i === rows.length - 1 ? 'disabled' : ''} aria-label="아래로">▼</button>
        </div>
        <button class="a-btn" data-edit>편집</button>
      </div>`;
    }).join('') : `<p class="a-empty">등록된 ${K.label}이 없습니다. 오른쪽 위 버튼으로 추가하세요.</p>`;
  }
  Object.keys(KINDS).forEach(kind => {
    $(KINDS[kind].listEl).addEventListener('click', async e => {
      const item = e.target.closest('.c-item'); if (!item) return;
      const idx = data[kind].findIndex(r => r.id === item.dataset.id);
      if (e.target.closest('[data-edit]')) return openEditor(kind, data[kind][idx]);
      const mv = e.target.closest('[data-move]');
      if (mv) await move(kind, idx, +mv.dataset.move);
    });
  });
  async function move(kind, idx, d) {
    const rows = data[kind], j = idx + d;
    if (j < 0 || j >= rows.length) return;
    [rows[idx], rows[j]] = [rows[j], rows[idx]];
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
      ${field('상품명 <em>*</em>', input('f_title', r.title, 'maxlength="80" required placeholder="예: 동해안 해안도로 일주"'))}
      <div class="e-grid">
        ${field('종류', input('f_category', r.category, 'list="tripCats" maxlength="20"') + '<datalist id="tripCats"><option>버스여행</option><option>기차여행</option><option>시즌여행</option><option>패키지</option><option>해외여행</option></datalist>')}
        ${field('여행 기간', input('f_duration', r.duration, 'maxlength="30" placeholder="당일 / 1박 2일"'))}
        ${field('출발', input('f_departure', r.departure, 'maxlength="40" placeholder="서울 · 경기 출발"'))}
        ${field('추천 시기', input('f_season', r.season, 'maxlength="30" placeholder="연중 / 10월~11월"'))}
      </div>
      ${field('한 줄 소개', area('f_summary', r.summary, 2, '목록 카드와 상단에 나오는 짧은 소개'))}
      ${field('여행 소개', area('f_description', r.description, 4))}
      ${field('이런 곳을 갑니다', area('f_highlights', (r.highlights || []).join('\n'), 3, '한 줄에 하나씩'), '한 줄에 하나씩')}
      <div class="e-field"><span>일정</span><div id="itinBox" class="itin-edit"></div><button type="button" class="a-btn" id="addDay">+ 일정 추가</button></div>
      <div class="e-grid">
        ${field('포함 사항', area('f_includes', (r.includes || []).join('\n'), 3), '한 줄에 하나씩')}
        ${field('불포함 사항', area('f_excludes', (r.excludes || []).join('\n'), 3), '한 줄에 하나씩')}
      </div>
      <div class="e-grid">
        ${field('가격 (1인, 원)', input('f_price', r.price, 'type="number" min="0" step="1000" placeholder="비우면 안내 문구 표시"'))}
        ${field('가격 안내 문구', input('f_price_note', r.price_note, 'maxlength="40" placeholder="예: 인원에 따라 견적"'))}
        ${field('최소 인원', input('f_min_people', r.min_people, 'type="number" min="1" placeholder="명"'))}
      </div>
      ${photoBlock()}
      <p class="e-url">주소: <code>trip.html?p=${esc(r.slug)}</code></p>`;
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
  const photoBlock = () => `
      <div class="e-field"><span>사진 <small>첫 번째가 대표 사진 · ← → 로 순서 변경</small></span>
        <div class="ph-grid" id="phGrid"></div>
        <label class="a-btn ph-up"><input type="file" id="phFile" accept="image/*" multiple hidden />📷 사진 올리기</label>
        <p class="e-hint" id="phStatus"></p>
      </div>`;

  function openEditor(kind, row) {
    const K = KINDS[kind];
    const r = row ? JSON.parse(JSON.stringify(row)) : K.blank();
    const photos = kind === 'trips'
      ? ((r.gallery && r.gallery.length ? r.gallery : (r.cover_url ? [r.cover_url] : [])).map(src => ({ src, alt: r.title || '' })))
      : (r.photos || []).map(p => ({ src: p.src, alt: p.alt || '' }));
    ed = { kind, row, r, photos, removed: [] };
    $('eKind').textContent = row ? `${K.label} 편집` : `새 ${K.label}`;
    $('eTitle').textContent = row ? K.name(row) : `새 ${K.label}`;
    $('editorBody').innerHTML = (kind === 'trips' ? tripForm(r) : fleetForm(r))
      + (row ? `<button type="button" class="d-delete" data-e-delete>이 ${K.label} 삭제</button>` : '');
    $('ePublished').checked = !!r.published;
    $('ePreview').hidden = !row;
    if (row) $('ePreview').href = K.preview(row);
    $('eMsg').hidden = true;
    if (kind === 'trips') renderItin(r.itinerary || []);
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
        <textarea class="it-items" rows="3" placeholder="세부 일정 — 한 줄에 하나씩">${esc((d.items || []).join('\n'))}</textarea>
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
        <div class="ph-img"><img src="${esc(view(p.src))}" alt="" />${i === 0 ? '<span class="ph-badge">대표</span>' : ''}</div>
        <input class="ph-alt" value="${esc(p.alt)}" maxlength="80" placeholder="사진 설명" />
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
        const altBase = (ed.kind === 'trips' ? $('f_title').value : $('f_name').value).trim();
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
      const price = $('f_price').value.trim(), minp = $('f_min_people').value.trim();
      rec = {
        slug: r.slug, title, category: $('f_category').value.trim() || '버스여행',
        duration: $('f_duration').value.trim() || null, departure: $('f_departure').value.trim() || null, season: $('f_season').value.trim() || null,
        summary: $('f_summary').value.trim() || null, description: $('f_description').value.trim() || null,
        highlights: lines($('f_highlights').value), itinerary: readItin(),
        includes: lines($('f_includes').value), excludes: lines($('f_excludes').value),
        price: price ? Math.max(0, parseInt(price, 10)) : null, price_note: $('f_price_note').value.trim() || null,
        min_people: minp ? parseInt(minp, 10) : null,
        gallery: ed.photos.map(p => p.src), cover_url: ed.photos[0] ? ed.photos[0].src : null,
        published: $('ePublished').checked,
      };
    } else {
      const name = $('f_name').value.trim();
      if (!name) { flash($('eMsg'), '차량 이름을 입력해 주세요.', false); $('f_name').focus(); return; }
      rec = {
        slug: r.slug, type: $('f_type').value, tag: $('f_tag').value.trim() || TYPE_TAG[$('f_type').value], name,
        summary: $('f_summary').value.trim() || null, specs: readSpecs(false), points: lines($('f_points').value),
        photos: ed.photos.map(p => ({ src: p.src, alt: p.alt || name })), published: $('ePublished').checked,
      };
    }
    if (!row) rec.sort_order = ((data[kind].at(-1) || {}).sort_order || 0) + 10;

    if (DEMO) { flash($('eMsg'), '미리보기에서는 저장되지 않습니다. 로그인하면 저장됩니다.', false); return; }
    $('eSave').disabled = true; $('eSave').textContent = '저장 중…';
    const q = row ? sb.from(K.table).update(rec).eq('id', row.id).select().single() : sb.from(K.table).insert(rec).select().single();
    const { data: saved, error } = await q;
    $('eSave').disabled = false; $('eSave').textContent = '저장';
    if (error) { flash($('eMsg'), '저장 실패: ' + error.message, false); return; }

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
