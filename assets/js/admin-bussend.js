// 홍익관광 관리자 — 차량·기사 → 차량 사진 보내기 (고객용: 사진·좌석수만 / 우리용: 전체 정보)
// 버스를 고르면 PDF를 만들어 Gmail 초안에 붙이거나 내려받음. 발송은 사람이 Gmail에서 직접 누름.
// 고객용에서는 기사·보험·할부 정보를 읽지도 고르지도 못함 (page() 의 mode 확인)
(() => {
  const A = window.HADMIN; if (!A || !A.busKit) return;
  const { esc, toast, DEMO } = A, $ = id => document.getElementById(id), K = A.busKit;
  const OPT = [['type', '차종'], ['model', '모델 · 연식'], ['plate', '차량번호']];                                   // 고객용에서 더 넣을 수 있는 것
  const INNER = [['driver', '담당 기사 · 연락처'], ['check', '보험 · 검사'], ['money', '할부 · 월 고정비'], ['note', '특이사항 · 비고']];   // 우리용에만
  const MAIL_RE = /^[^\s@,]+@[^\s@,]+\.[a-zA-Z]{2,}$/;
  let mode = 'guest', on = new Set(), off = new Set(), show = {}, to = {}, busy = false, turn = 0, std = false;
  const cars = () => A.garage().vehicles, pics = v => K.gallery(v), usable = v => mode === 'inner' || pics(v).length > 0;
  const chosen = () => cars().filter(v => on.has(v.id) && usable(v)), photosOf = v => pics(v).filter(p => !off.has(p.url) && !(asStd(v) && LIFT_PIC.includes(p.slot)));
  // 리프트 버스는 시트를 채워 일반 버스로도 운행함: '일반 버스로 안내'를 누르면 그때의 좌석수로 적고 휠체어 사진은 뺌 (고객용에서만)
  const LIFT_PIC = ['lift', 'wc'], isLift = v => v.vtype === '리프트', asStd = v => mode === 'guest' && std && isLift(v) && Number(v.std_seats) > 0;
  const has = k => !!show[k] && (mode === 'inner' || OPT.some(o => o[0] === k));

  // ---------- 글 ----------
  function seats(v) {   // 리프트 버스의 seats에는 휠체어 자리로 바뀌는 좌석이 섞인 것이 있어 '28+6W' 글에서 일반 좌석을 먼저 읽음
    if (asStd(v)) return `${Number(v.std_seats)}석`;
    const w = Number(v.wheelchair_seats || 0), m = w && String(v.seat_desc || '').split('+').map(s => s.trim()).find(s => /^\d+$/.test(s)), n = Number(m || v.seats || 0);
    return w ? `일반 ${n}석 · 휠체어 ${w}석` : n ? `${n}석` : '좌석수 미입력';
  }
  const sizeOf = v => (/우등|BX/.test(`${v.kind_label} ${v.model}`) ? '우등' : /중형|카운티|레스타/.test(`${v.kind_label} ${v.model}`) ? '중형' : '대형');
  const typeName = v => asStd(v) ? `${sizeOf(v)} 버스` : v.vtype === '리프트' ? '휠체어 리프트 버스' : v.vtype === '우등' ? '우등 버스' : /^(대형|중형)$/.test(v.kind_label || '') ? `${v.kind_label} 버스` : v.kind_label || '버스';
  const nameOf = (v, i, n) => mode === 'inner' ? `${v.short_no} 버스` : has('type') ? typeName(v) : n > 1 ? `차량 ${i + 1}` : '차량 안내';
  function facts(v) {
    const r = [];
    if (has('type') && mode === 'inner') r.push(['차종', typeName(v)]);
    if (has('model')) r.push(['모델 · 연식', [v.model, v.year ? v.year + '년식' : ''].filter(Boolean).join(' · ') || '-']);
    if (has('plate')) r.push(['차량번호', v.plate || '-']);
    return mode === 'inner' ? [...r, ...INNER.filter(([k]) => has(k)).flatMap(([k]) => K.inner(v, k))] : r;
  }

  // ---------- 사진: PDF에 넣으려면 그림 글자(data URI)로 바꿔야 함 ----------
  const cache = new Map();
  function photo(url) {
    if (!cache.has(url)) cache.set(url, (async () => {
      let r; try { r = await fetch(url); if (!r.ok) throw new Error('사진 ' + r.status); }
      catch (e) { await new Promise(z => setTimeout(z, 400)); r = await fetch(url, { cache: 'reload' }); if (!r.ok) throw new Error('사진 ' + r.status); }   // 화면용으로 저장된 사진은 다시 읽기가 막힐 때가 있어 한 번 더 새로 받음
      const b = await createImageBitmap(await r.blob()), k = Math.min(1, 1400 / Math.max(b.width, b.height)), c = document.createElement('canvas');
      c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
      return { src: c.toDataURL('image/jpeg', .86), a: b.width / b.height };
    })().catch(e => { cache.delete(url); throw e; }));
    return cache.get(url);
  }

  // ---------- 종이 (A4 비율 760 × 1114) ----------
  const W = 760, H = 1108, GAP = 10, FONT = "font-family:Pretendard,'Malgun Gothic','Apple SD Gothic Neo',sans-serif;color:#0F1B33";
  const foot = '<div style="position:absolute;left:0;right:0;bottom:0;padding-top:10px;border-top:1px solid #C9D1E0;display:flex;justify-content:space-between;font-size:14px;color:#44506A"><span>홍익관광복지재단</span><span>02-3141-8500 · hongiktour@gmail.com</span></div>';
  // 사진은 자르지 않음: 첫 장은 크게, 나머지는 두 장씩 높이를 맞춰 나란히
  function rowsOf(ps, big) {
    const one = (p, max) => { const h = Math.min(max, W / p.a); return { h, items: [{ ...p, w: h * p.a }] }; };
    const out = []; let rest = ps.slice();
    if (rest.length) out.push(one(rest.shift(), rest.length ? big : Math.min(760, big + 220)));
    while (rest.length > 1) { const a = rest.shift(), b = rest.shift(), h = Math.min(290, (W - GAP) / (a.a + b.a)); out.push({ h, items: [a, b].map(p => ({ ...p, w: h * p.a })) }); }
    if (rest.length) out.push(one(rest[0], 290));
    return out;
  }
  async function pagesOf(list) {
    const out = [], date = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
    for (const [i, v] of list.entries()) {
      const ps = await Promise.all(photosOf(v).map(async p => ({ ...(await photo(p.url)), cap: mode === 'inner' ? K.slotName(p.slot) : '' })));
      const f = facts(v), cap = mode === 'inner' ? 24 : 0;
      const head = first => `<div style="display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:12px;border-bottom:3px solid #0F1B33"><div><div style="font-size:15px;font-weight:600;color:#44506A">홍익관광복지재단${mode === 'inner' ? ' · 내부용' : ''}</div><div style="font-size:30px;font-weight:800;line-height:1.3">${esc(nameOf(v, i, list.length))}${first ? '' : ' (이어서)'}</div></div><div style="font-size:15px;color:#44506A">${date}</div></div>`;
      const top = `<div style="margin-top:14px;padding:14px 20px;border-radius:10px;background:#EEF2FB;display:flex;align-items:center;gap:18px"><span style="font-size:17px;font-weight:600;color:#44506A">좌석수</span><span style="font-size:27px;font-weight:800">${esc(seats(v))}</span></div>`
        + (f.length ? `<table style="width:100%;margin-top:12px;border-collapse:collapse;font-size:15.5px">${pair(f)}</table>` : '');
      const lines = f.length ? Math.ceil(f.length / 2) : 0, headH = 76, topH = 84 + (lines ? 12 + lines * 38 + f.filter(x => x[1].length > 22).length * 22 : 0), limit = H - 50;
      let body = head(true) + top, y = headH + topH;
      const close = () => { out.push(`<div style="${FONT};position:relative;height:${H}px;overflow:hidden">${body}${foot}</div>`); };
      for (const r of rowsOf(ps, Math.max(260, Math.min(480, limit - y - 40)))) {
        if (y + GAP + r.h + cap > limit) { close(); body = head(false); y = headH + 4; }
        body += `<div style="display:flex;justify-content:center;gap:${GAP}px;margin-top:${GAP}px">${r.items.map(p => `<div style="width:${p.w.toFixed(1)}px"><img src="${p.src}" alt="" style="display:block;width:100%;height:${r.h.toFixed(1)}px;border-radius:6px"/>${cap ? `<div style="height:${cap}px;font-size:13.5px;line-height:24px;text-align:center;color:#44506A">${esc(p.cap)}</div>` : ''}</div>`).join('')}</div>`;
        y += GAP + r.h + cap;
      }
      if (!ps.length) body += '<div style="margin-top:24px;padding:40px 0;text-align:center;font-size:17px;color:#44506A;border:1px dashed #C9D1E0;border-radius:10px">등록된 사진이 없습니다</div>';
      close();
    }
    return out;
  }
  function pair(f) {
    const td = ([k, v]) => `<th style="width:17%;padding:7px 10px;border:1px solid #C9D1E0;background:#F5F7FB;text-align:left;font-weight:600">${esc(k)}</th><td style="width:33%;padding:7px 10px;border:1px solid #C9D1E0">${esc(v)}</td>`;
    let h = ''; for (let i = 0; i < f.length; i += 2) h += `<tr>${td(f[i])}${f[i + 1] ? td(f[i + 1]) : '<td colspan="2" style="border:0"></td>'}</tr>`; return h;
  }
  const pdf = async list => { const R = window.HRECEIPT, out = []; for (const p of await pagesOf(list)) out.push(R.onPaper(await R.shot(p, W, 2.2), false, 1, 30)); return R.toPdf(out); };

  // ---------- 화면 ----------
  function open(id) {
    mode = 'guest'; std = false; on = new Set(id ? [id] : []); off = new Set(); show = { type: false, model: false, plate: false }; to = { name: '', manager: '', email: '' };
    $('bmBody').innerHTML = `<div class="bm-side">
      <section><h3>① 누구에게 보내나요?</h3><div class="bm-mode" role="group" aria-label="고객용 · 우리용">
        <button type="button" data-mode="guest"><b>고객용</b><small>사진과 좌석수만 나옵니다</small></button><button type="button" data-mode="inner"><b>우리용</b><small>기사 · 보험 · 할부까지 모두</small></button></div></section>
      <section><h3>② 버스 고르기 <small id="bmCnt"></small></h3><div class="bm-cars" id="bmCars"></div></section>
      <section><h3 id="bmOptT"></h3><div class="bm-opts" id="bmOpts"></div></section>
      <section id="bmPicSec"><h3>④ 넣을 사진 <small>누르면 빠지고, 다시 누르면 들어갑니다</small></h3><div id="bmPics"></div></section>
      <section><h3>⑤ 받는 사람</h3><label>거래처 <small>이름이나 초성으로 찾기 (선택)</small><input id="bmTo" autocomplete="off" placeholder="예: 인천서희학교" /></label><label>이메일<input id="bmMail" type="email" inputmode="email" autocomplete="off" placeholder="name@example.com" /></label></section></div>
      <div class="bm-view"><h3>보낼 모습 <small id="bmPages"></small></h3><div id="bmPaper" aria-live="polite"></div></div>`;
    $('busSend').hidden = false; document.body.style.overflow = 'hidden'; paint();
    if (A.ensureClientOptions && !DEMO) A.ensureClientOptions();
  }
  const close = () => { $('busSend').hidden = true; document.body.style.overflow = ''; turn++; };
  function paint() {
    const inner = mode === 'inner', list = chosen();
    $('busSend').querySelectorAll('[data-mode]').forEach(b => { const y = b.dataset.mode === mode; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    $('bmCnt').textContent = list.length ? `${list.length}대 골랐습니다` : '여러 대도 됩니다';
    $('bmCars').innerHTML = cars().filter(v => v.active || inner || on.has(v.id)).map(v => { const n = pics(v).length, ok = usable(v), y = on.has(v.id) && ok;
      return `<button type="button" data-car="${esc(v.id)}" class="${y ? 'on' : ''}" aria-pressed="${y}"${ok ? '' : ' disabled'}>${v.photo_url ? `<img src="${esc(v.photo_url)}" alt="" loading="lazy" />` : '<i>📷</i>'}<span><b>${esc(v.short_no)}</b><small>${esc(typeName(v))}</small><small>${n ? `사진 ${n}장` : '사진 없음'}</small></span></button>`; }).join('');
    $('bmOptT').innerHTML = inner ? '③ 넣을 정보 <small>빼고 싶은 것은 누르세요</small>' : '③ 더 넣을 정보 <small>안 누르면 사진과 좌석수만 나옵니다</small>';
    $('bmOpts').innerHTML = (inner ? [...OPT, ...INNER] : OPT).map(([k, t]) => `<button type="button" data-opt="${k}" class="${show[k] ? 'on' : ''}" aria-pressed="${!!show[k]}">${show[k] ? '✓ ' : ''}${t}</button>`).join('')
      + (!inner && list.some(isLift) ? `<button type="button" data-std class="${std ? 'on' : ''}" aria-pressed="${std}">${std ? '✓ ' : ''}리프트 버스를 일반 버스로 안내</button>` : '');
    $('bmPicSec').hidden = !list.some(v => pics(v).length);
    $('bmPics').innerHTML = list.filter(v => pics(v).length).map(v => `<p>${esc(v.short_no)}</p><div class="bm-pics">${pics(v).filter(p => !(asStd(v) && LIFT_PIC.includes(p.slot))).map(p => { const y = !off.has(p.url); return `<button type="button" data-pic="${esc(p.url)}" class="${y ? 'on' : ''}" aria-pressed="${y}" aria-label="${esc(v.short_no)} ${esc(K.slotName(p.slot))}"><img src="${esc(p.url)}" alt="" loading="lazy" /><i>${y ? '✓' : '뺌'}</i></button>`; }).join('')}</div>`).join('');
    preview(list);
  }
  async function preview(list) {
    const my = ++turn, box = $('bmPaper');
    if (!list.length) { box.innerHTML = '<p class="bm-none">왼쪽에서 버스를 고르면 여기에 보입니다.</p>'; $('bmPages').textContent = ''; return; }
    try {
      const ps = await pagesOf(list); if (my !== turn) return;
      box.innerHTML = ps.map(p => `<div class="bm-sheet"><div>${p}</div></div>`).join(''); $('bmPages').textContent = `A4 ${ps.length}장`; fit();
    } catch (e) { if (my === turn) { box.innerHTML = '<p class="bm-none">사진을 불러오지 못했습니다. 잠시 후 다시 골라 주세요.</p>'; $('bmPages').textContent = ''; } }
  }
  function fit() { const box = $('bmPaper'); if (!box) return; const w = Math.min(620, box.clientWidth), k = (w - 32) / W; box.querySelectorAll('.bm-sheet').forEach(s => { s.style.width = w + 'px'; s.style.height = H * k + 32 + 'px'; s.firstElementChild.style.transform = `scale(${k})`; }); }
  window.addEventListener('resize', () => { if (!$('busSend').hidden) fit(); });

  $('bmBody').addEventListener('click', e => {
    const m = e.target.closest('[data-mode]'), c = e.target.closest('[data-car]'), o = e.target.closest('[data-opt]'), p = e.target.closest('[data-pic]');
    if (m) { if (m.dataset.mode === mode) return; mode = m.dataset.mode; const all = mode === 'inner'; show = Object.fromEntries([...OPT, ...INNER].map(([k]) => [k, all])); }
    else if (c) { const id = cars().find(v => String(v.id) === c.dataset.car).id; on.has(id) ? on.delete(id) : on.add(id); }
    else if (e.target.closest('[data-std]')) { const no = std ? null : chosen().find(v => isLift(v) && !(Number(v.std_seats) > 0)); if (no) { toast(`${no.short_no} 버스는 일반으로 쓸 때의 좌석 수가 아직 없습니다. 버스 정보 고치기에서 먼저 적어 주세요.`); return; } std = !std; }
    else if (o) show[o.dataset.opt] = !show[o.dataset.opt];
    else if (p) { const u = p.dataset.pic; off.has(u) ? off.delete(u) : off.add(u); }
    else return;
    paint();
  });
  $('bmBody').addEventListener('input', e => { if (e.target.id === 'bmMail') to.email = e.target.value.trim(); if (e.target.id === 'bmTo') { to.name = e.target.value.trim(); to.manager = ''; } });
  const fill = p => { to = { name: p.name || '', manager: p.manager || '', email: p.email || '' }; $('bmTo').value = to.name; $('bmMail').value = to.email; if (!to.email) toast('이 거래처에는 저장된 이메일이 없습니다. 주소를 직접 적어 주세요.'); };
  if (window.HFIND) { HFIND.use('#bmTo', el => (A.peopleOptions ? A.peopleOptions('name', '', A.clientOptions ? A.clientOptions() : [], fill, el) : [])); HFIND.use('#bmMail', el => (A.peopleOptions ? A.peopleOptions('email', $('bmTo').value.trim(), [], fill, el) : [])); }
  document.querySelectorAll('[data-bmclose]').forEach(b => b.addEventListener('click', close));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('busSend').hidden && !(document.getElementById('hfPop') || { hidden: true }).hidden === false) close(); });

  // ---------- 보내기 ----------
  function ready() {
    const list = chosen();
    if (!list.length) { toast('보낼 버스를 먼저 골라 주세요.'); return null; }
    if (mode === 'guest' && std) { const no = list.find(v => isLift(v) && !asStd(v)); if (no) { toast(`${no.short_no} 버스는 일반으로 쓸 때의 좌석 수가 아직 없습니다. 버스 정보 고치기에서 먼저 적어 주세요.`); return null; } }
    if (mode === 'guest') { const none = list.find(v => !photosOf(v).length); if (none) { toast(`${none.short_no} 버스의 사진이 모두 빠져 있습니다. 한 장은 넣어 주세요.`); return null; } }
    return list;
  }
  const fileName = list => `홍익관광복지재단 ${mode === 'inner' ? '차량 정보(내부용)' : '차량 사진'} ${list.length > 1 ? list.length + '대' : mode === 'inner' ? list[0].short_no : seats(list[0])}.pdf`.replace(/[\\/:*?"<>|]/g, ' ');
  function mailText(list) {
    const mg = to.manager, who = [to.name, /(실|팀|부|과|처|국|센터|담당)$/.test(mg) ? mg.replace(/ ?담당$/, '') + ' 담당자' : mg || '담당자'].filter(Boolean).join(' '), inner = mode === 'inner';
    return { subject: `[홍익관광복지재단] ${inner ? `차량 정보 (내부용) ${list.map(v => v.short_no).join(', ')}` : '차량 사진 안내'}`,
      body: [...(inner ? ['차량 정보를 첨부합니다. 회사 내부용이니 밖으로 전달하지 마세요.'] : [`${who}님, 안녕하세요.`, '홍익관광복지재단입니다.', '', '요청하신 차량 사진과 좌석수를 첨부해 보내 드립니다.']), '',
        ...list.map((v, i) => `■ ${inner || list.length > 1 || has('type') ? nameOf(v, i, list.length) + ': ' : '좌석수: '}${seats(v)}`), '',
        ...(inner ? [] : ['궁금하신 점이 있으시면 이 메일에 회신하시거나 02-3141-8500으로 연락 주세요.', '', '감사합니다.', '']), '홍익관광복지재단 드림', '대표전화 02-3141-8500', 'hongiktour@gmail.com'].join('\n') };
  }
  async function run(btn, text, fn) { if (busy) return; busy = true; const t = btn.textContent; btn.disabled = true; btn.textContent = text; try { await fn(); } catch (e) { toast('PDF를 만들지 못했습니다. 잠시 후 다시 눌러 주세요.'); } finally { busy = false; btn.disabled = false; btn.textContent = t; } }
  $('bmSave').addEventListener('click', e => { const list = ready(); if (!list) return;
    run(e.currentTarget, '만드는 중…', async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await pdf(list)); a.download = fileName(list); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('PDF를 다운로드 폴더에 저장했습니다.'); }); });
  $('bmSend').addEventListener('click', e => { const list = ready(); if (!list) return;
    if (!MAIL_RE.test(to.email)) { toast(to.email ? '이메일 주소를 다시 확인해 주세요. 예: name@school.go.kr' : '받는 사람 이메일을 적어 주세요.'); $('bmMail').focus(); return; }
    if (mode === 'inner' && !confirm(`‘우리용’에는 기사 연락처, 보험료, 할부 같은 회사 정보가 들어 있습니다.\n\n받는 사람: ${to.email}\n\n손님께 보내는 것이면 취소를 누르고 ‘고객용’을 골라 주세요. 이대로 준비할까요?`)) return;
    run(e.currentTarget, '메일 준비 중…', () => A.sendPdf(async () => ({ blob: await pdf(list), to: to.email, ...mailText(list), filename: fileName(list) }))); });
  A.sendBus = open;
  $('gaSendPic').addEventListener('click', () => { if (!cars().length) { toast('먼저 버스를 등록해 주세요.'); return; } open(); });
  A.busSendTest = { pagesOf: () => pagesOf(chosen()), mailText: () => mailText(chosen()), pdf: () => pdf(chosen()), seats };
})();
