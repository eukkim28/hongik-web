// 홍익관광 관리자 — 거래처 (견적을 요청하는 업체 관리)
// 데이터: company_clients + client_contacts. 견적 문의(quote_requests.client_id)·견적서(biz_documents.client_id)·
// 배차표 줄(rows[].cid, 없으면 업체 이름)로 연결. 이름 비교는 DB의 client_name_key와 같은 규칙(clientKey).
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const $ = id => document.getElementById(id);
  const KINDS = ['기업', '학교', '복지관·장애인단체', '관공서', '여행사', '개인·기타'];
  const STATUS = ['신규', '거래 중', '단골', '휴면'];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const digits = v => String(v || '').replace(/\D/g, '');
  const won = n => Math.round(Number(n) || 0).toLocaleString('ko-KR');
  const man = n => n >= 10000 ? (Math.round(n / 1000) / 10).toLocaleString('ko-KR') + '만' : won(n);
  const dot = s => s ? s.slice(2, 10).replace(/-/g, '.') : '-';
  function fmtPhone(v) { const d = digits(v); if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`; if (d.length === 10) return d.startsWith('02') ? `02-${d.slice(2, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`; if (d.length === 9 && d.startsWith('02')) return `02-${d.slice(2, 5)}-${d.slice(5)}`; return String(v || '').trim(); }
  const amountOf = a => (/^[\d,\s원]+$/.test(String(a || '').trim()) ? Number(digits(a) || 0) : 0);
  // DB public.client_name_key 와 같은 규칙
  const clientKey = s => String(s || '').toLowerCase()
    .replace(/\(주\)|㈜|주식회사|\(유\)|유한회사|\(사\)|사단법인|\(재\)|재단법인/g, '')
    .replace(/[\s\-_.,·()\[\]'"]/g, '');

  let clients = [], contacts = [], quotes = [], docs = [], runs = [], notes = [], loaded = false, loading = null, loadedAt = 0;
  const NKIND = { 전화: '📞', 방문: '🏢', 메일: '✉️', 문자: '💬', 메모: '📝' };
  // ---------- VIP 등급 (최근 1년 매출 기준, 기준은 VIP 관리 탭에서 바꿈) ----------
  const VIP_DEF = { grades: [{ k: 'VVIP', min: 30000000, contact: 30 }, { k: 'VIP', min: 10000000, contact: 60 }, { k: '골드', min: 3000000, contact: 90 }] };
  let vipCfg = VIP_DEF;
  const okCfg = v => v && Array.isArray(v.grades) && v.grades.length === 3 && v.grades.every((g, i) => g.k === VIP_DEF.grades[i].k && g.min > 0 && g.contact > 0);
  let fStatus = 'all', fKind = '', term = '', cho = '', prof = null, edit = null, showAll = false;

  // ---------- 불러오기 ----------
  async function load() {
    if (DEMO) { if (!loaded) demo(); loaded = true; loadedAt = Date.now(); return; }
    const from = addDays(today(), -365 * 3);
    const [c, ct, q, d, s, nt, vs] = await Promise.all([
      sb.from('company_clients').select('*').order('name'),
      sb.from('client_contacts').select('*').order('sort_order').order('created_at'),
      sb.from('quote_requests').select('id,ref_code,created_at,status,client_id,org_name,contact_name,phone,email,service,trip_type,origin,destination,depart_date,vehicle_type,vehicle_count,passengers,wheelchairs').order('created_at', { ascending: false }).limit(3000),
      sb.from('biz_documents').select('id,type,doc_date,client,client_id,total,client_email,mail_thread').order('doc_date', { ascending: false }).limit(3000),
      sb.from('dispatch_sheets').select('sheet_date,rows').gte('sheet_date', from),
      sb.from('client_notes').select('*').order('note_date', { ascending: false }).order('created_at', { ascending: false }).limit(5000),
      sb.from('biz_settings').select('vip').eq('id', 1).maybeSingle(),
    ]);
    const err = c.error || ct.error || q.error || d.error || s.error || nt.error;
    if (err) { toast('거래처를 불러오지 못했습니다: ' + err.message); return; }
    vipCfg = vs.data && okCfg(vs.data.vip) ? vs.data.vip : VIP_DEF;
    clients = c.data || []; contacts = ct.data || []; quotes = q.data || []; docs = d.data || []; notes = nt.data || [];
    runs = [];
    (s.data || []).forEach(sh => (sh.rows || []).forEach(r => { if (r.client || r.cid) runs.push({ ...r, date: sh.sheet_date }); }));
    loaded = true; loadedAt = Date.now();
  }
  const ensureLoaded = () => (loaded && Date.now() - loadedAt < 120000 ? Promise.resolve() : (loading = loading || load().finally(() => { loading = null; })));
  A.loadClients = async () => { await load(); return clients; };

  // 업체 찾기(없으면 만들기) — 견적서·배차표 저장 때 사용
  A.ensureClient = async (name, manager, phone, email, dept) => {
    name = String(name || '').trim(); if (!name) return null;
    if (DEMO) {
      let c = clients.find(x => clientKey(x.name) === clientKey(name));
      if (!c) { c = { id: 'c' + Date.now(), name, kind: '기업', created_at: new Date().toISOString(), active: true }; clients.push(c); }
      return c.id;
    }
    const { data, error } = await sb.rpc('client_ensure', { p_name: name, p_manager: manager || null, p_phone: phone || null, p_email: email || null, p_source: 'admin' });
    if (error) { console.warn('client_ensure', error); return null; }
    // 담당자의 부서가 비어 있으면 채움 (적어 둔 내용은 바꾸지 않음)
    if (data && dept && manager) await sb.from('client_contacts').update({ title: dept }).eq('client_id', data).eq('name', String(manager).trim()).or('title.is.null,title.eq.');
    loaded = false;   // 다음에 거래처 탭을 열 때 새로 불러옴
    return data;
  };
  // 자동완성용: [{ id, name, manager, phone }]
  A.clientOptions = () => clients.filter(c => c.active !== false).map(c => { const p = primaryOf(c.id); return { id: c.id, name: c.name, manager: personOf(p, c), dept: (p && p.title) || '', phone: p ? fmtPhone(p.phone) : '', email: (p && p.email) || c.email || '' }; });
  A.ensureClientOptions = async () => { try { await ensureLoaded(); } catch (e) {} return A.clientOptions(); };

  // 메일 연결용: 이 거래처의 이메일 주소들 · 모든 거래처의 주소 목록
  const low = v => String(v || '').trim().toLowerCase();
  // 담당자 이름이 업체 이름뿐이면(메일에 온 이름) 견적서·배차표 담당자 칸에는 넣지 않음. '복지관 김팀장'처럼 사람을 가리키면 그대로 씀
  const ORG_ONLY = /협회|복지관|체육회|주식회사|㈜|\(주\)|\(사\)|사단법인|재단|센터|센타|관광|투어|여행|학교|유치원|병원|교회|공단|공사|은행|요양원|구청|시청|군청|연맹|연합|조합|기획|야학|시설|장복|Korea/;
  const personOf = (p, c) => { const n = String((p && p.name) || '').trim(); return n && (clientKey(n) === clientKey(c.name) || (ORG_ONLY.test(n.replace(/\((?!주\)|사\))[^)]*\)/g, '')) && !/[팀과]$|[^지]부$|센터장|님|팀장|과장|대리|주임|주무관|선생|부장|차장|국장|실장|소장|원장|관장|간사|복지사|담당|이사|대표/.test(n))) ? '' : n; };
  // 메일에 온 이름 다듬기: 뒤에 붙은 메일 주소·아이디는 빼고, 아이디뿐이면 이름으로 보지 않음
  const mailName = (raw, mail) => { const n = String(raw || '').replace(/\S*@\S*/g, m => (m.match(/^.*[가-힣)]/) || [''])[0]).replace(/([가-힣)])[A-Za-z0-9_.]{4,}$/, '$1').trim(); return !/[가-힣A-Za-z]/.test(n) || low(n) === low(mail).split('@')[0] || /^[a-z]+[\d_.]+$/i.test(n) ? '' : n; };
  // 이름이 비어 있는 담당자를 메일에 온 이름으로 채움 (적어 둔 이름은 바꾸지 않음)
  A.fillContactNames = async list => {
    await ensureLoaded(); let n = 0;
    for (const m of list || []) for (const p of contacts.filter(x => !String(x.name || '').trim() && x.email && low(x.email) === low(m.mail))) {
      const name = mailName(m.name, m.mail); if (!name) continue;
      if (!DEMO) { const { data, error } = await sb.from('client_contacts').update({ name }).eq('id', p.id).or('name.is.null,name.eq.').select('id'); if (error) { console.warn('contact name', error); continue; } if (!data.length) continue; }
      p.name = name; n++;
    }
    return n;
  };
  A.clientEmails = async id => { await ensureLoaded(); const c = clients.find(x => x.id === id); if (!c) return []; const { qs, ds } = linked(c); return [...new Set([...contactsOf(id).map(p => p.email), c.email, ...qs.map(q => q.email), ...ds.map(d => d.client_email)].map(low).filter(e => /@.+\./.test(e)))]; };
  A.clientPeople = async () => { await ensureLoaded(); return [...contacts.map(p => ({ id: p.client_id, email: low(p.email), name: (clients.find(c => c.id === p.client_id) || {}).name, manager: personOf(p, clients.find(c => c.id === p.client_id) || {}), phone: fmtPhone(p.phone) })), ...clients.map(c => ({ id: c.id, email: low(c.email), name: c.name, manager: '', phone: '' }))].filter(x => x.email && x.name); };
  A.CLIENT_KINDS = KINDS;

  // 견적서·배차표의 업체·담당자·연락처·이메일 칸 자동 목록. 한 줄 = 담당자 한 명, 고르면 네 칸이 함께 채워짐
  // field: name | manager | phone | email, client: 지금 업체 칸의 글, extra: 거래처에 없는 업체(지난 문서·배차표), done(사람): 채우기
  A.peopleOptions = (field, client, extra, done, el) => {
    if (!loaded) ensureLoaded().then(() => { if (loaded) HFIND.refresh(el); });
    const at = {}; docs.forEach(d => { const k = clientKey(d.client); if (!at[k] || d.doc_date > at[k]) at[k] = d.doc_date; });
    const all = clients.filter(c => c.active !== false).flatMap(c => { const ps = contactsOf(c.id); return (ps.length ? ps : [{}]).map(p => ({ name: c.name, manager: personOf(p, c), dept: p.title || '', phone: fmtPhone(p.phone || (ps.length ? '' : c.phone)), email: p.email || (ps.length > 1 ? '' : c.email) || '' })); });
    const by = {}; all.forEach(p => (by[clientKey(p.name)] = by[clientKey(p.name)] || []).push(p));
    (extra || []).forEach(x => { const k = clientKey(x.name); if (!k) return; const ps = by[k] = by[k] || [], m = String(x.manager || '').trim(), ph = digits(x.phone), em = low(x.email);
      if (ps.length && (!(m || ph || em) || ps.some(p => (m && p.manager === m) || (ph && digits(p.phone) === ph) || (em && low(p.email) === em)))) return;
      const p = { name: x.name, manager: m, dept: x.dept || '', phone: fmtPhone(x.phone), email: em }; ps.push(p); all.push(p); });
    const k = clientKey(client); let xs = all;
    if (field !== 'name') xs = (k ? by[k] || [] : all).filter(p => p[field]);
    const seen = new Set(), rec = p => at[clientKey(p.name)] || '';
    return xs.slice().sort((a, b) => (rec(a) < rec(b) ? 1 : rec(a) > rec(b) ? -1 : 0) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      .filter(p => { const s = [p.name, p.manager, p.phone, p.email].join('|'); return !seen.has(s) && seen.add(s); })
      .map(p => ({ v: p[field], sub: ['name', 'dept', 'manager', 'phone', 'email'].filter(f => f !== field && p[f]).map(f => p[f]).join(' · '), keys: [p[field], ...['name', 'manager', 'phone', 'email'].filter(f => f !== field).map(f => p[f])], pick: () => done(p) }));
  };
  // 이 업체가 다녀온 곳 (견적 문의 · 배차표)
  A.clientTrips = () => [...quotes.filter(q => q.destination).map(q => ({ id: q.client_id, name: (clients.find(c => c.id === q.client_id) || {}).name || q.org_name || '', dest: `${q.origin ? q.origin + ' → ' : ''}${q.destination}${/왕복|편도/.test(q.trip_type || '') ? ` (${q.trip_type})` : ''}`, date: q.depart_date || '' })),
    ...runs.map(r => ({ id: r.cid || '', name: r.client || '', dest: r.dest ? `${r.origin ? r.origin + ' → ' : ''}${r.dest}${/왕복|편도/.test(r.gubun || '') ? ` (${r.gubun})` : ''}` : r.commute || '', date: r.date, car: r.vtype || '' }))].filter(x => x.dest);
  HFIND.use('#cmRows [data-k="org"]', () => clients.filter(c => c.active !== false).map(c => ({ v: c.name, sub: c.kind, keys: [c.name] })));

  // ---------- 계산 ----------
  const contactsOf = id => contacts.filter(x => x.client_id === id).sort((a, b) => (b.is_primary - a.is_primary) || (a.sort_order - b.sort_order));
  const primaryOf = id => contactsOf(id)[0] || null;
  function linked(c) {
    const key = clientKey(c.name);
    const rs = runs.filter(r => r.cid ? r.cid === c.id : clientKey(r.client) === key);
    const qs = quotes.filter(q => q.client_id === c.id);
    const ds = docs.filter(d => d.client_id ? d.client_id === c.id : clientKey(d.client) === key);
    return { rs, qs, ds };
  }
  function stats(c) {
    const { rs, qs, ds } = linked(c), t = today(), y = t.slice(0, 4);
    const runDates = [...new Set(rs.map(r => r.date))].sort();
    const lastRun = runDates[runDates.length - 1] || null;
    const lastQuote = qs.length ? qs.map(q => q.created_at.slice(0, 10)).sort().pop() : null;
    const created = (c.created_at || '').slice(0, 10);
    const lastAct = [lastRun, lastQuote, created].filter(Boolean).sort().pop();
    const days365 = runDates.filter(d => d >= addDays(t, -365) && d <= t).length;
    const yearRev = rs.filter(r => r.date.startsWith(y)).reduce((a, r) => a + amountOf(r.amount), 0);
    const totalRev = rs.reduce((a, r) => a + amountOf(r.amount), 0);
    const unpaidRuns = rs.filter(r => amountOf(r.amount) && !r.paid && r.kind !== '하나개');
    const unpaid = unpaidRuns.reduce((a, r) => a + amountOf(r.amount), 0);
    let status;
    if (lastAct && lastAct < addDays(t, -180)) status = '휴면';
    else if (days365 >= 4) status = '단골';
    else if (lastRun && lastRun >= addDays(t, -90)) status = '거래 중';
    else if (!runDates.length) status = '신규';
    else status = '거래 중';
    const ns = notes.filter(n => n.client_id === c.id);
    const pend = ns.filter(n => n.next_date && !n.next_done).sort((a, b) => a.next_date.localeCompare(b.next_date));
    const next = pend[0] || null, lastNote = ns.length ? ns.map(n => n.note_date).sort().pop() : null;
    // 작년 이맘때(1년 전 2주 앞 ~ 6주 뒤) 운행했는데, 최근 300일 문의·운행이 없고 최근 60일 연락 기록도 없으면 → 다시 영업
    const lyFrom = addDays(t, -365 - 14), lyTo = addDays(t, -365 + 45);
    const lastYear = runDates.filter(d => d >= lyFrom && d <= lyTo);
    const recent = runDates.some(d => d >= addDays(t, -300)) || (lastQuote && lastQuote >= addDays(t, -300)) || (lastNote && lastNote >= addDays(t, -60));
    const reengage = c.active !== false && lastYear.length && !recent ? lastYear[0] : null;
    // VIP: 최근 1년(오늘까지 운행한 것) 매출로 등급. 직접 정한 등급이 있으면 그것이 먼저
    const rs365 = rs.filter(r => r.date >= addDays(t, -365) && r.date <= t), rev365 = rs365.reduce((a, r) => a + amountOf(r.amount), 0);
    const auto = (vipCfg.grades.find(g => rev365 >= g.min) || {}).k || (rs365.length || runDates.length ? '일반' : '문의');
    const grade = c.vip_manual || auto, gi = vipCfg.grades.findIndex(g => g.k === auto);
    const up = gi === 0 ? null : vipCfg.grades[gi < 0 ? 2 : gi - 1];
    const doneRun = runDates.filter(d => d <= t).pop() || null;
    const lastTouch = [doneRun, lastQuote, lastNote].filter(Boolean).sort().pop() || null;
    const gc = vipCfg.grades.find(g => g.k === grade), quiet = lastTouch ? Math.round((new Date(t) - new Date(lastTouch)) / 864e5) : null;
    const care = c.active !== false && gc && !pend.length && !runDates.some(d => d > t) && (quiet === null || quiet > gc.contact) ? { quiet, limit: gc.contact } : null;
    const kc = {}; rs.forEach(r => { const k = r.kind || '전세'; kc[k] = (kc[k] || 0) + 1; });
    const mainKind = (Object.entries(kc).sort((a, b) => b[1] - a[1])[0] || [''])[0];
    return { rev365, runs365: rs365.length, auto, grade, next1: up ? { k: up.k, need: up.min - rev365 } : null, lastTouch, quiet, care, mainKind, doneRun, rs, qs, ds, ns, next, nextLate: next && next.next_date <= t ? Math.round((new Date(t) - new Date(next.next_date)) / 864e5) : null, reengage, runDates, lastRun, lastQuote, days365, yearRev, totalRev, unpaid, unpaidRuns, status,
      won: qs.filter(q => q.status === 'won').length };
  }
  // 같은 업체 같아요: 이름이 서로 포함되거나, 담당자 전화가 같은 경우
  function dupsOf(c) {
    const k = clientKey(c.name), phones = new Set(contactsOf(c.id).map(x => digits(x.phone)).filter(p => p.length >= 9));
    return clients.filter(o => o.id !== c.id && (() => {
      const ok = clientKey(o.name);
      if (k.length >= 2 && ok.length >= 2 && (k.includes(ok) || ok.includes(k))) return true;
      return contactsOf(o.id).some(x => phones.has(digits(x.phone)));
    })());
  }

  // ---------- 목록 ----------
  const card = (label, val, sub) => `<div class="kpi"><span>${label}</span><strong>${val}</strong><div class="kpi-sub">${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  const vipBadge = g => `<span class="vg vg-${{ VVIP: 'vv', VIP: 'v', '골드': 'g', '일반': 'n', '문의': 'q' }[g] || 'n'}">${g === '문의' ? '문의만' : g}</span>`;
  const stPill = s => `<span class="pill cl-st cl-${{ '신규': 'new', '거래 중': 'on', '단골': 'vip', '휴면': 'sleep' }[s]}">${s}</span>`;
  function filtered(all, skipCho) {
    const t = term.trim().toLowerCase();
    const okSt = x => fStatus === 'all' || (fStatus === 'unpaid' ? x.s.unpaid > 0 : fStatus === 'todo' ? x.s.nextLate !== null : fStatus === 'reengage' ? !!x.s.reengage : x.s.status === fStatus);
    return all.filter(x => okSt(x) && (!fKind || x.c.kind === fKind) && (skipCho || !cho || HFIND.head(x.c.name) === cho)
      && (skipCho || !t || HFIND.has([x.c.name, x.c.memo, x.c.biz_no, x.c.phone, x.c.email, ...contactsOf(x.c.id).flatMap(p => [p.name, p.phone, p.title, p.email])], t)));
  }
  function render() {
    const all = clients.map(c => ({ c, s: stats(c) }));
    const counts = { all: all.length, unpaid: all.filter(x => x.s.unpaid > 0).length, todo: all.filter(x => x.s.nextLate !== null).length, reengage: all.filter(x => x.s.reengage).length };
    STATUS.forEach(s => { counts[s] = all.filter(x => x.s.status === s).length; });
    document.querySelectorAll('#clStatus [data-st]').forEach(b => { b.classList.toggle('active', b.dataset.st === fStatus); const n = b.querySelector('b'); if (n) n.textContent = counts[b.dataset.st] || 0; });
    const ym = today().slice(0, 7);
    $('clCards').innerHTML = [
      card('전체 거래처', `${all.length}곳`, `이번 달 새로 ${all.filter(x => (x.c.created_at || '').startsWith(ym)).length}곳`),
      card('📞 오늘 연락할 곳', `<span class="${counts.todo ? 'bad' : ''}">${counts.todo}곳</span>`, '다시 연락할 날이 오늘이거나 지난 곳'),
      card('🔄 다시 영업', `${counts.reengage}곳`, '작년 이맘때 이용, 올해는 아직'),
      card('단골', `${counts['단골']}곳`, '최근 1년 4일 넘게 운행'),
      card('휴면', `${counts['휴면']}곳`, '6개월 넘게 거래 없음 — 다시 연락해 보세요'),
      card('올해 매출 (배차표)', `${won(all.reduce((a, x) => a + x.s.yearRev, 0))}원`, ''),
      card('미수금', `${won(all.reduce((a, x) => a + x.s.unpaid, 0))}원`, `${counts.unpaid}곳`),
    ].join('');
    const list = filtered(all).sort((a, b) => ((b.s.nextLate !== null) - (a.s.nextLate !== null)) || (b.s.lastRun || b.s.lastQuote || '').localeCompare(a.s.lastRun || a.s.lastQuote || '') || a.c.name.localeCompare(b.c.name, 'ko'));
    $('clCho').innerHTML = HFIND.bar(filtered(all, true).map(x => x.c.name), cho);
    if (cho) list.sort((a, b) => a.c.name.localeCompare(b.c.name, 'ko'));   // ㄱㄴㄷ을 누르면 가나다 순서
    const dupN = clients.filter(c => dupsOf(c).length).length;
    $('clDup').hidden = !dupN;
    $('clDup').innerHTML = dupN ? `🔁 <b>같은 업체로 보이는 거래처 ${dupN}곳</b>이 있습니다. 업체를 열어 <b>합치기</b>를 눌러 정리하세요. (표에 🔁 표시)` : '';
    if (!clients.length) {
      $('clList').innerHTML = '<div class="dp-empty"><p><b>아직 거래처가 없습니다.</b></p><p>홈페이지 견적 문의가 들어오거나, 견적서·배차표에 업체를 적어 저장하면 자동으로 생깁니다. ＋ 거래처 추가로 직접 넣어도 됩니다.</p></div>';
      return;
    }
    $('clList').innerHTML = list.length ? `<table class="a-table dp-table cl-table"><thead><tr><th>업체</th><th>담당자 · 연락처</th><th>상태</th><th>최근 문의</th><th>견적 → 계약</th><th>올해 매출</th><th>미수금</th><th>최근 운행</th><th>다음 연락</th></tr></thead><tbody>${
      list.map(({ c, s }) => { const p = primaryOf(c.id), n = contactsOf(c.id).length;
        return `<tr data-id="${c.id}" class="${c.active === false ? 'inactive' : ''}">
          <td><b>${esc(c.name)}</b>${['VVIP', 'VIP', '골드'].includes(s.grade) ? ' ' + vipBadge(s.grade) : ''}${dupsOf(c).length ? ' <span title="같은 업체로 보이는 거래처가 있습니다">🔁</span>' : ''}<small>${esc(c.kind)}</small></td>
          <td>${p ? `${esc(p.name || p.email || '-')}${p.title ? ` <small class="cl-inline">${esc(p.title)}</small>` : ''}<small>${esc(fmtPhone(p.phone) || '')}${n > 1 ? ` · 외 ${n - 1}명` : ''}</small>` : '<span class="muted">-</span>'}</td>
          <td>${stPill(s.status)}</td>
          <td>${s.lastQuote ? dot(s.lastQuote) : '-'}</td>
          <td>${s.qs.length ? `<b>${s.qs.length}</b> → <b>${s.won}</b>건` : '-'}</td>
          <td class="money">${s.yearRev ? `<b>${won(s.yearRev)}원</b>` : '-'}</td>
          <td class="money">${s.unpaid ? `<b class="bad">${won(s.unpaid)}원</b>` : '-'}</td>
          <td>${s.lastRun ? dot(s.lastRun) : '-'}<small>${s.runDates.length ? `총 ${s.runDates.length}일` : ''}</small></td>
          <td>${nextCell(s)}</td></tr>`; }).join('')}</tbody></table>`
      : '<p class="a-empty">조건에 맞는 거래처가 없습니다.</p>';
  }

  // ---------- 프로필 ----------
  const row2 = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const QST = { new: '신규', contacted: '연락함', quoted: '견적 발송', won: '계약', lost: '무산' };
  const DTYPE = { estimate: '견적서', invoice: '청구서', statement: '거래명세서', receipt: '입금표' };
  const route = r => r.commute || [r.origin, r.dest].filter(Boolean).join(' → ') || r.kind || '-';
  // 견적 문의 화면 위에 겹쳐 열렸는지
  const overQuote = () => !!(A.quoteOpen && A.quoteOpen());
  async function openProfile(id) {
    await ensureLoaded();
    const c = clients.find(x => x.id === id); if (!c) { toast('거래처를 찾을 수 없습니다.'); return; }
    prof = c; showAll = false; renderProfile();
    $('clProfile').querySelector('footer [data-cpclose]').textContent = overQuote() ? '← 문의로' : '닫기';
    $('clProfile').hidden = false; document.body.style.overflow = 'hidden';
  }
  A.openClient = async id => { A.openTab('clients'); await openProfile(id); };
  function renderProfile() {
    const c = prof; if (!c) return;
    const s = stats(c), cts = contactsOf(c.id), dups = dupsOf(c), pick = f => c[f] ? { v: c[f], t: '' } : { v: (cts.find(p => p[f]) || {})[f] || '', t: ' <small class="muted">담당자</small>' }, tel = pick('phone'), em = pick('email');
    $('cpTitle').textContent = c.name;
    // 자주 가는 구간·차종
    const top = (arr, n = 3) => Object.entries(arr.reduce((m, k) => { if (k) m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, n);
    const routes = top(s.rs.map(route)), vts = top(s.rs.map(r => r.vtype));
    // 거래 흐름
    const ev = [];
    s.qs.forEach(q => ev.push({ d: q.created_at.slice(0, 10), go: `data-oq="${q.id}"`, html: `<span class="cl-ev q">📝 견적 문의</span> <b>${esc(q.ref_code)}</b> · ${esc([q.origin, q.destination].filter(Boolean).join(' → '))}${q.depart_date ? ` · 출발 ${dot(q.depart_date)}` : ''} <span class="pill st-${q.status}">${QST[q.status] || q.status}</span>` }));
    s.ds.forEach(d => ev.push({ d: d.doc_date, go: `data-od="${d.id}"`, mail: d.mail_thread, html: `<span class="cl-ev d">🧾 ${DTYPE[d.type] || d.type}</span> 합계 <b>${won(d.total)}원</b>` }));
    const byDate = {}; s.rs.forEach(r => (byDate[r.date] = byDate[r.date] || []).push(r));
    Object.entries(byDate).forEach(([d, rs]) => { const amt = rs.reduce((a, r) => a + amountOf(r.amount), 0), unpaid = rs.some(r => amountOf(r.amount) && !r.paid && r.kind !== '하나개');
      ev.push({ d, html: `<span class="cl-ev r">🚌 운행</span> ${rs.length}건 · ${esc(route(rs[0]))}${rs[0].car ? ` · ${esc(rs[0].car)}` : ''}${amt ? ` · <b>${won(amt)}원</b> ${unpaid ? '<span class="bad">미수</span>' : '<span class="paid-ok">입금</span>'}` : ''}` }); });
    ev.sort((a, b) => b.d.localeCompare(a.d));
    const evShow = showAll ? ev : ev.slice(0, 15);
    // 한눈에 보기: 마지막 견적 · 진행 중인 문의 (마지막 메일은 Gmail에서 읽어 와 아래에 채움)
    const lastDoc = s.ds.slice().sort((a, b) => b.doc_date.localeCompare(a.doc_date))[0], openQ = s.qs.filter(q => ['new', 'contacted', 'quoted'].includes(q.status)).sort((a, b) => b.created_at.localeCompare(a.created_at))[0], lastNote = s.ns[0];
    const brief = `<section class="gp-sec cp-brief"><h3>👀 한눈에 보기</h3><dl>
        <div><dt>마지막 대화</dt><dd id="cpLastMail">${lastNote ? `${dot(lastNote.note_date)} ${esc(lastNote.kind)} · ${esc((lastNote.body || '').slice(0, 60))}` : '기록이 없습니다'}</dd></div>
        <div><dt>마지막 서류</dt><dd>${lastDoc ? `<span>${dot(lastDoc.doc_date)} ${DTYPE[lastDoc.type] || ''} · <b>${won(lastDoc.total)}원</b></span><button type="button" class="a-btn" data-od="${lastDoc.id}">열기</button>` : '만든 서류가 없습니다'}</dd></div>
        ${openQ ? `<div><dt>진행 중</dt><dd><span>${esc([openQ.origin, openQ.destination].filter(Boolean).join(' → ') || openQ.ref_code)} <span class="pill st-${openQ.status}">${QST[openQ.status]}</span></span><button type="button" class="a-btn" data-oq="${openQ.id}">열기</button></dd></div>` : ''}
        ${s.lastRun ? `<div><dt>마지막 운행</dt><dd>${dot(s.lastRun)} · 총 ${s.runDates.length}일</dd></div>` : ''}</dl></section>
      <section class="gp-sec" id="cpMails"></section>`;
    $('cpBody').innerHTML = `
      <div class="cp-head">
        <div class="cp-tags">${vipBadge(s.grade)}${stPill(s.status)}<span class="pill cl-kind">${esc(c.kind)}</span>${c.active === false ? '<span class="pill st-lost">거래 안 함</span>' : ''}</div>
        <dl class="gp-dl cp-info">
          ${row2('사업자번호', esc(c.biz_no || '-'))}${row2('대표자', esc(c.ceo || '-'))}
          ${row2('대표 전화', tel.v ? `<a href="tel:${esc(digits(tel.v))}">${esc(fmtPhone(tel.v))}</a>${tel.t}` : '-')}${row2('이메일', em.v ? `<a href="${esc(A.writeMail(em.v))}" target="_blank" rel="noopener">${esc(em.v)}</a>${em.t}` : '-')}
          ${row2('주소', esc(c.address || '-'))}${c.memo ? row2('메모', esc(c.memo).replace(/\n/g, '<br>')) : ''}
        </dl>
      </div>
      <div class="cp-vip"><b>👑 고객 등급</b><div class="dp-chips" data-group="vip">${[['', `자동 (${s.auto === '문의' ? '문의만' : s.auto})`], ...vipCfg.grades.map(g => [g.k, g.k])].map(([v, l]) => `<button type="button" class="dp-chip${(c.vip_manual || '') === v ? ' on' : ''}" data-vip="${v}">${l}</button>`).join('')}</div><small>최근 1년 매출 ${won(s.rev365)}원${s.next1 && !c.vip_manual ? ` · ${s.next1.k}까지 ${won(s.next1.need)}원` : ''}</small></div>
      ${dups.length ? `<div class="cp-dup"><span>🔁 <b>같은 업체 같아요:</b></span> ${dups.map(o => `<span class="cp-dup-one">${esc(o.name)} <button type="button" class="a-btn" data-merge="${o.id}">이 업체를 여기로 합치기</button></span>`).join('')}</div>` : ''}
      <div class="cp-acts">
        <button type="button" class="btn btn-primary" data-go="estimate">🧾 견적서 만들기</button>
        <button type="button" class="a-btn dp-big" data-go="dispatch">🚌 배차 추가</button>
        <button type="button" class="a-btn dp-big" data-go="invoice">📄 청구서</button>
      </div>
      ${brief}
      <section class="gp-sec"><h3>👤 담당자 <small>${cts.length}명</small></h3>
        ${cts.length ? `<ul class="gp-drivers">${cts.map(p => `<li>${p.name || !p.email ? `<b>${esc(p.name || '(이름 없음)')}</b>` : ''}${p.title ? `<span class="muted">${esc(p.title)}</span>` : ''}${p.is_primary ? '<span class="pill ga-reg">대표 담당</span>' : ''}${p.email ? `<a href="${esc(A.writeMail(p.email))}" target="_blank" rel="noopener" class="cp-mail">✉️ ${esc(p.email)}</a>` : ''}${p.phone ? `<a href="tel:${esc(digits(p.phone))}">📞 ${esc(fmtPhone(p.phone))}</a>` : ''}</li>`).join('')}</ul>` : '<p class="muted">등록된 담당자가 없습니다. ✏️ 정보 고치기에서 추가하세요.</p>'}
      </section>
      <section class="gp-sec"><h3>📎 받은 서류 <small>사업자등록증·고유번호증, 명함</small></h3><div id="cpFiles"></div></section>
      ${s.reengage ? `<div class="cp-re">🔄 <b>작년 ${dot(s.reengage)}에 이용</b>했는데 올해는 아직 문의가 없습니다. 연락해 보고 아래 상담 기록에 남겨 두세요.</div>` : ''}
      <section class="gp-sec cp-notes"><h3>📝 상담 기록 <small>${s.ns.length}건${s.next ? ` · 다음 연락 ${dot(s.next.next_date)}` : ''}</small></h3>
        <div class="cn-form">
          <div class="dp-chips cn-kinds" data-group="nkind">${Object.keys(NKIND).map((k, i) => `<button type="button" class="dp-chip${i === 0 ? ' on' : ''}" data-val="${k}">${NKIND[k]} ${k}</button>`).join('')}</div>
          <div class="cn-row"><input type="date" id="cnDate" value="${today()}" aria-label="날짜" />
            <input id="cnWho" list="dl-cn-who" placeholder="통화한 사람 (선택)" /><datalist id="dl-cn-who">${cts.map(p => `<option value="${esc(p.name || '')}"></option>`).join('')}</datalist></div>
          <textarea id="cnBody" rows="3" placeholder="예: 11월 워크숍 예정, 대형 2대 문의 — 다음 주에 견적 보내기로 함"></textarea>
          <div class="cn-next"><span>📅 다시 연락할 날</span>
            ${[['1주 뒤', 7], ['2주 뒤', 14], ['1달 뒤', 30], ['3달 뒤', 91]].map(([l, n]) => `<button type="button" class="a-btn" data-nextin="${n}">${l}</button>`).join('')}
            <input type="date" id="cnNext" aria-label="다시 연락할 날" /><button type="button" class="a-btn" data-nextin="0">없음</button></div>
          <button type="button" class="btn btn-primary" id="cnSave">＋ 기록 남기기</button>
        </div>
        ${s.ns.length ? `<ul class="cn-list">${s.ns.map(n => noteItem(n)).join('')}</ul>` : '<p class="muted">아직 상담 기록이 없습니다.</p>'}
      </section>
      <div class="kpis gp-kpis">
        ${card('올해 매출', `${won(s.yearRev)}원`, `전체 ${man(s.totalRev)}원`)}
        ${card('운행', `${s.runDates.length}일`, `최근 1년 ${s.days365}일`)}
        ${card('견적 → 계약', `${s.qs.length} → ${s.won}건`, s.qs.length ? `계약률 ${Math.round(s.won / s.qs.length * 100)}%` : '')}
        ${card('미수금', `<span class="${s.unpaid ? 'bad' : ''}">${won(s.unpaid)}원</span>`, s.unpaidRuns.length ? `${s.unpaidRuns.length}건` : '없음')}
      </div>
      <div class="gp-grid">
        <section class="gp-sec"><h3>📍 자주 가는 구간</h3>${routes.length ? `<dl class="gp-dl">${routes.map(([k, n]) => row2(esc(k), `${n}건`)).join('')}</dl>` : '<p class="muted">운행 기록이 없습니다.</p>'}</section>
        <section class="gp-sec"><h3>🚌 자주 쓰는 차종</h3>${vts.length ? `<dl class="gp-dl">${vts.map(([k, n]) => row2(esc(k), `${n}건`)).join('')}</dl>` : '<p class="muted">-</p>'}</section>
      </div>
      ${s.unpaidRuns.length ? `<section class="gp-sec"><h3>💸 미수금 <small>(배차표에서 💰 입금 완료를 켜지 않은 운행)</small></h3>
        <div class="a-table-wrap"><table class="a-table ga-runs"><thead><tr><th>운행일</th><th>구간</th><th>결제일</th><th>금액</th></tr></thead><tbody>
        ${s.unpaidRuns.sort((a, b) => a.date.localeCompare(b.date)).map(r => `<tr><td>${dot(r.date)}</td><td>${esc(route(r))}</td><td>${esc(r.payday || '-')}</td><td><b>${won(amountOf(r.amount))}원</b></td></tr>`).join('')}</tbody></table></div></section>` : ''}
      <section class="gp-sec"><h3>🕘 거래 흐름 <small>문의 → 견적서 → 운행 → 입금 (최근 순)</small></h3>
        ${ev.length ? `<ul class="cl-timeline">${evShow.map(e => `<li><time>${dot(e.d)}</time><div>${e.html}${e.go ? ` <button type="button" class="a-btn sm" ${e.go}>열기</button>` : ''}${e.mail && A.mailUrl ? ` <a class="a-btn sm" href="${A.mailUrl(e.mail)}" target="_blank" rel="noopener">요청 메일</a>` : ''}</div></li>`).join('')}</ul>${ev.length > evShow.length ? `<button type="button" class="a-btn" id="cpMore">더 보기 (${ev.length - evShow.length}건)</button>` : ''}` : '<p class="muted">아직 기록이 없습니다.</p>'}
      </section>`;
    fillMails(c.id);
    if (A.files) A.files.section($('cpFiles'), { clientId: c.id });
  }
  A.clientById = id => clients.find(x => x.id === id);
  A.patchClient = (id, f) => { const c = A.clientById(id); if (!c) return; Object.assign(c, f); if (prof && prof.id === id && !$('clProfile').hidden) { renderProfile(); } };
  // 주고받은 메일: 누르면 Gmail의 그 메일이 열림. 내용은 저장하지 않고 볼 때마다 읽어 옴
  async function fillMails(id, force) {
    const el = $('cpMails'); if (!el || !A.clientMails) return;
    const head = '<h3>✉️ 주고받은 메일 <small>누르면 그 메일이 열립니다</small></h3>';
    el.innerHTML = head + '<p class="muted">Gmail에서 찾는 중입니다…</p>';
    const r = await A.clientMails(id, force); if (!prof || prof.id !== id || !el.isConnected) return;
    if (r.state === 'noaddr') { el.innerHTML = head + '<p class="muted">등록된 이메일이 없습니다. 아래 ✏️ 정보 고치기에서 담당자 이메일을 넣으면 주고받은 메일이 나옵니다.</p>'; return; }
    if (r.state !== 'ok') { el.innerHTML = head + '<p class="muted">메일을 불러오지 못했습니다.</p><button type="button" class="a-btn" data-remail>다시 불러오기</button>'; return; }
    el.innerHTML = head + (r.list.length ? `<div class="cp-mails">${r.list.map(m => A.mailLine(m)).join('')}</div>` : '<p class="muted">최근 2년 동안 주고받은 메일이 없습니다.</p>');
    const m = r.list[0], n = $('cpLastMail'), ln = (notes.filter(x => x.client_id === id)[0] || {}).note_date || '';
    if (m && n && m.at.slice(0, 10) >= ln) n.innerHTML = A.mailLine(m, true);
  }
  function noteItem(n) {
    const late = n.next_date && !n.next_done && n.next_date <= today();
    return `<li class="${late ? 'late' : ''}"><div class="cn-top"><time>${dot(n.note_date)}</time><span class="cn-kind">${NKIND[n.kind] || ''} ${esc(n.kind)}</span>${n.contact_name ? `<b>${esc(n.contact_name)}</b>` : ''}
      <button type="button" class="a-btn cn-del" data-ndel="${n.id}" aria-label="기록 지우기">🗑</button></div>
      ${n.body ? `<p>${esc(n.body).replace(/\n/g, '<br>')}</p>` : ''}
      ${n.next_date ? `<div class="cn-nextline">${n.next_done ? `<span class="paid-ok">✅ ${dot(n.next_date)} 연락 완료</span>` : `<span class="${late ? 'bad' : ''}">📅 ${dot(n.next_date)}에 다시 연락${late ? (n.next_date === today() ? ' — 오늘' : ' — 지났어요') : ''}</span> <button type="button" class="a-btn" data-ndone="${n.id}">✅ 연락했어요</button>`}</div>` : ''}</li>`;
  }
  function nextCell(s) {
    if (!s.next) return s.reengage ? '<span class="cl-re">🔄 다시 영업</span>' : '-';
    const d = s.next.next_date;
    return s.nextLate !== null ? `<b class="bad">${dot(d)}</b><small class="bad">${s.nextLate ? `${s.nextLate}일 지남` : '오늘'}</small>` : `${dot(d)}<small>${esc((s.next.body || '').slice(0, 14))}</small>`;
  }
  async function saveNote() {
    const c = prof; if (!c) return;
    const on = $('cpBody').querySelector('[data-group="nkind"] .dp-chip.on');
    const rec = { client_id: c.id, note_date: $('cnDate').value || today(), kind: on ? on.dataset.val : '전화', contact_name: $('cnWho').value.trim() || null,
      body: $('cnBody').value.trim() || null, next_date: $('cnNext').value || null };
    if (!rec.body && !rec.next_date) { toast('내용이나 다시 연락할 날을 넣어 주세요.'); $('cnBody').focus(); return; }
    let saved = { ...rec, id: 'n' + Date.now(), next_done: false, created_at: new Date().toISOString() };
    if (!DEMO) { const { data, error } = await sb.from('client_notes').insert(rec).select().single(); if (error) { toast('저장 실패: ' + error.message); return; } saved = data; }
    // 새 기록을 남기면 그 전에 잡혀 있던 연락 예정은 끝난 것으로
    const older = notes.filter(n => n.client_id === c.id && n.next_date && !n.next_done && n.id !== saved.id).map(n => n.id);
    if (older.length) { if (!DEMO) await sb.from('client_notes').update({ next_done: true, updated_at: new Date().toISOString() }).in('id', older); notes.forEach(n => { if (older.includes(n.id)) n.next_done = true; }); }
    notes.unshift(saved); renderProfile(); render(); toast('상담 기록을 남겼습니다.');
  }
  async function updNote(id, patchObj) {
    if (!DEMO) { const { error } = await sb.from('client_notes').update({ ...patchObj, updated_at: new Date().toISOString() }).eq('id', id); if (error) { toast('저장 실패: ' + error.message); return; } }
    const n = notes.find(x => x.id === id); if (n) Object.assign(n, patchObj);
    renderProfile(); render();
  }
  // 대시보드용: 오늘 연락할 곳 · 다시 영업할 곳
  A.clientAlerts = async () => {
    await ensureLoaded();
    const all = clients.filter(c => c.active !== false).map(c => ({ c, s: stats(c) }));
    return {
      todo: all.filter(x => x.s.nextLate !== null).sort((a, b) => b.s.nextLate - a.s.nextLate).map(x => ({ id: x.c.id, name: x.c.name, late: x.s.nextLate, body: x.s.next.body || '' })),
      reengage: all.filter(x => x.s.reengage).map(x => ({ id: x.c.id, name: x.c.name, date: x.s.reengage })),
    };
  };
  // VIP 관리 · 오늘 할 일 · 대시보드용
  A.vipBadge = vipBadge;
  A.showClient = id => openProfile(id);
  A.vipData = async () => {
    await ensureLoaded();
    return { cfg: vipCfg, list: clients.filter(c => c.active !== false).map(c => ({ c, s: stats(c), p: primaryOf(c.id), find: [c.name, c.phone, c.email, ...contactsOf(c.id).flatMap(p => [p.name, p.phone, p.email])], person: c.kind === '개인·기타' })) };
  };
  A.clientKey = clientKey;
  A.nameHit = (name, q) => HFIND.has(name, q);   // 이름·초성 검색 (admin-find.js)
  // 배차 줄 → 거래처 찾기 (대시보드 세부 장르용)
  A.clientFinder = async () => { await ensureLoaded(); const id = new Map(clients.map(c => [c.id, c])), nm = new Map(clients.map(c => [clientKey(c.name), c])); return r => id.get(r.cid) || nm.get(clientKey(r.client)) || null; };
  A.findClient = r => clients.find(c => c.id === r.cid) || (r.client ? clients.find(c => clientKey(c.name) === clientKey(r.client)) : null) || null;
  A.saveVip = async cfg => {
    if (!okCfg(cfg)) return '숫자를 확인해 주세요.';
    if (!DEMO) { const { error } = await sb.from('biz_settings').update({ vip: cfg }).eq('id', 1); if (error) return error.message; }
    vipCfg = cfg; return '';
  };
  async function setVip(v) {
    const c = prof; if (!c) return;
    if (!DEMO) { const { error } = await sb.from('company_clients').update({ vip_manual: v || null }).eq('id', c.id); if (error) { toast('저장 실패: ' + error.message); return; } }
    c.vip_manual = v || null; renderProfile(); render(); document.dispatchEvent(new Event('admin:vip'));
    toast(v ? `${c.name} 등급: ${v} (직접 지정)` : '등급을 자동으로 바꿨습니다.');
  }
  // 결제일이 지난 미수 (배차표 결제일 칸 기준)
  A.overduePay = async () => {
    await ensureLoaded(); const t = today();
    const due = r => { const m = String(r.payday || '').match(/(\d+)\D+(\d+)(?:\D+(\d+))?/); return !m ? null : m[3] ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : `${r.date.slice(0, 4)}-${pad(m[1])}-${pad(m[2])}`; };
    return runs.filter(r => amountOf(r.amount) && !r.paid && r.kind !== '하나개' && due(r) && due(r) < t).map(r => { const c = clients.find(x => r.cid ? x.id === r.cid : clientKey(x.name) === clientKey(r.client)); return { id: c ? c.id : '', name: r.client || '-', amount: amountOf(r.amount), due: due(r), date: r.date }; }).sort((a, b) => a.due.localeCompare(b.due));
  };
  A.clientsChanged = () => { loaded = false; };
  const closeProfile = () => { $('clProfile').hidden = true; document.body.style.overflow = overQuote() ? 'hidden' : ''; prof = null; document.dispatchEvent(new Event('admin:clientclose')); };
  document.querySelectorAll('[data-cpclose]').forEach(el => el.addEventListener('click', closeProfile));
  $('cpEdit').addEventListener('click', () => { const c = prof; closeProfile(); openEditor(c); });
  $('cpBody').addEventListener('click', async e => {
    const od = e.target.closest('[data-od]'); if (od) { closeProfile(); if (overQuote()) A.closeQuote(); A.openDocById(od.dataset.od); return; }
    const oq = e.target.closest('[data-oq]'); if (oq) { closeProfile(); A.openQuote(oq.dataset.oq); return; }
    if (e.target.closest('[data-remail]')) { fillMails(prof.id, true); return; }
    if (e.target.id === 'cpMore') { showAll = true; renderProfile(); return; }
    const kchip = e.target.closest('[data-group="nkind"] .dp-chip');
    if (kchip) { kchip.parentElement.querySelectorAll('.dp-chip').forEach(x => x.classList.toggle('on', x === kchip)); return; }
    const nin = e.target.closest('[data-nextin]');
    if (nin) { $('cnNext').value = +nin.dataset.nextin ? addDays(today(), +nin.dataset.nextin) : ''; return; }
    const vp = e.target.closest('[data-vip]'); if (vp) { await setVip(vp.dataset.vip); return; }
    if (e.target.id === 'cnSave') { await saveNote(); return; }
    const dn = e.target.closest('[data-ndone]');
    if (dn) { await updNote(dn.dataset.ndone, { next_done: true }); toast('연락 완료로 표시했습니다. 새 기록을 남기면 다음 연락일도 정할 수 있어요.'); return; }
    const dl = e.target.closest('[data-ndel]');
    if (dl) { if (!confirm('이 상담 기록을 지울까요?')) return; if (!DEMO) { const { error } = await sb.from('client_notes').delete().eq('id', dl.dataset.ndel); if (error) { toast('삭제 실패: ' + error.message); return; } } notes = notes.filter(n => n.id !== dl.dataset.ndel); renderProfile(); render(); return; }
    const go = e.target.closest('[data-go]');
    if (go) {
      const c = prof, p = primaryOf(c.id), info = { id: c.id, name: c.name, manager: personOf(p, c), dept: (p && p.title) || '', phone: p ? fmtPhone(p.phone) : '', email: (p && p.email) || c.email || '' };
      closeProfile(); if (overQuote()) A.closeQuote();
      if (go.dataset.go === 'dispatch') { if (A.newDispatchForClient) A.newDispatchForClient(info); }
      else if (A.newDocForClient) A.newDocForClient(info, go.dataset.go);
      return;
    }
    const mg = e.target.closest('[data-merge]');
    if (mg) {
      const src = clients.find(x => x.id === mg.dataset.merge), dst = prof;
      if (!src || !confirm(`"${src.name}"을(를) "${dst.name}"(으)로 합칠까요?\n\n견적 문의·견적서·배차표·담당자가 모두 "${dst.name}"(으)로 옮겨지고, "${src.name}"은(는) 목록에서 사라집니다.`)) return;
      if (!DEMO) { const { error } = await sb.rpc('client_merge', { p_src: src.id, p_dst: dst.id }); if (error) { toast('합치기 실패: ' + error.message); return; } await load(); }
      else { clients = clients.filter(x => x.id !== src.id); contacts.forEach(x => { if (x.client_id === src.id) x.client_id = dst.id; }); quotes.forEach(q => { if (q.client_id === src.id) q.client_id = dst.id; }); runs.forEach(r => { if (clientKey(r.client) === clientKey(src.name) || r.cid === src.id) { r.cid = dst.id; r.client = dst.name; } }); }
      prof = clients.find(x => x.id === dst.id) || dst; renderProfile(); render(); toast('합쳤습니다.');
    }
  });

  // ---------- 편집 ----------
  const inp = (id, v, ph = '', extra = '') => `<input id="${id}" value="${esc(v ?? '')}" placeholder="${ph}" ${extra} />`;
  const contactRow = (p = {}) => `<div class="cl-ct" data-cid="${esc(p.id || '')}">
      <div class="cl-ct-grid"><input class="ct-name" value="${esc(p.name || '')}" placeholder="이름" /><input class="ct-title" value="${esc(p.title || '')}" placeholder="부서·직책 (예: 총무팀 과장)" />
      <input class="ct-phone" value="${esc(fmtPhone(p.phone))}" placeholder="010-0000-0000" inputmode="tel" /><input class="ct-email" value="${esc(p.email || '')}" placeholder="이메일 (선택)" inputmode="email" /></div>
      <div class="cl-ct-acts"><label class="a-check"><input type="radio" name="ct_primary" ${p.is_primary ? 'checked' : ''} /> 대표 담당</label><button type="button" class="a-btn ct-del">✕ 빼기</button></div></div>`;
  // 세부 종류: 안 고르면 이름으로 자동 판단
  const segChips = r => { const list = A.SEGS[r.kind] || []; if (!list.length) return ''; const auto = A.segOf({ kind: r.kind, name: r.name || '' });
    return `<div class="dp-lab">세부 종류 <small>대시보드의 장르별 매출이 이 기준으로 나뉩니다</small><div class="dp-chips dp-subs" data-group="segment">${[['', `자동${auto[0] === r.kind && auto[1] ? ` (${auto[1]})` : ''}`], ...list.map(x => [x, x])].map(([v, l]) => `<button type="button" class="dp-chip${(list.includes(r.segment) ? r.segment : '') === v ? ' on' : ''}" data-val="${v}">${l}</button>`).join('')}</div></div>`; };
  function openEditor(c) {
    edit = { row: c || null };
    const r = c || { kind: '기업', active: true };
    $('ceTitle').textContent = c ? `${c.name}` : '새 거래처';
    const cts = c ? contactsOf(c.id) : [];
    $('ceBody').innerHTML = `
      <fieldset class="dp-set"><legend>업체 정보</legend>
        <label>업체 이름${inp('ce_name', r.name, '예: (주)한빛테크')}</label>
        <div class="dp-lab">업체 종류<div class="dp-chips" data-group="kind">${KINDS.map(k => `<button type="button" class="dp-chip${r.kind === k ? ' on' : ''}" data-val="${k}">${k}</button>`).join('')}</div></div>
        <div id="ceSeg">${segChips(r)}</div>
        <div class="dp-two"><label>사업자번호 <small>(청구서용)</small>${inp('ce_biz', r.biz_no, '000-00-00000', 'inputmode="numeric"')}</label><label>대표자${inp('ce_ceo', r.ceo, '')}</label></div>
        <div class="dp-two"><label>대표 전화${inp('ce_phone', fmtPhone(r.phone), '02-000-0000', 'inputmode="tel"')}</label><label>이메일${inp('ce_email', r.email, '', 'inputmode="email"')}</label></div>
        <label>주소${inp('ce_addr', r.address, '')}</label>
        <label>메모${inp('ce_memo', r.memo, '예: 매년 10월 워크숍, 리프트 차량 필요')}</label>
        <label class="a-check"><input type="checkbox" id="ce_active" ${r.active === false ? '' : 'checked'} /> 거래 중인 업체 (거래를 끊었으면 체크 해제)</label>
      </fieldset>
      <fieldset class="dp-set"><legend>👤 담당자 <small>(한 회사에 여러 명 가능)</small></legend>
        <div id="ce_contacts">${(cts.length ? cts : [{ is_primary: true }]).map(contactRow).join('')}</div>
        <button type="button" class="a-btn dp-big" id="ce_addct">＋ 담당자 추가</button>
      </fieldset>
      ${c ? '<button type="button" class="d-delete" id="ceDelete">이 거래처 삭제</button>' : ''}`;
    $('clEditor').hidden = false; document.body.style.overflow = 'hidden';
  }
  const closeEditor = () => { $('clEditor').hidden = true; document.body.style.overflow = overQuote() ? 'hidden' : ''; edit = null; };
  document.querySelectorAll('[data-ceclose]').forEach(el => el.addEventListener('click', closeEditor));
  $('ceBody').addEventListener('change', e => {
    if (e.target.matches('.ct-phone, #ce_phone')) e.target.value = fmtPhone(e.target.value);
    if (e.target.id === 'ce_biz') { const d = digits(e.target.value); if (d.length === 10) e.target.value = `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`; }
  });
  $('ceBody').addEventListener('click', async e => {
    const chip = e.target.closest('.dp-chip');
    if (chip) { chip.parentElement.querySelectorAll('.dp-chip').forEach(x => x.classList.toggle('on', x === chip)); if (chip.parentElement.dataset.group === 'kind') $('ceSeg').innerHTML = segChips({ kind: chip.dataset.val, name: $('ce_name').value }); return; }
    if (e.target.id === 'ce_addct') { $('ce_contacts').insertAdjacentHTML('beforeend', contactRow({ is_primary: !$('ce_contacts').children.length })); $('ce_contacts').lastElementChild.querySelector('input').focus(); return; }
    if (e.target.closest('.ct-del')) { e.target.closest('.cl-ct').remove(); return; }
    if (e.target.id === 'ceDelete' && edit && edit.row) {
      const s = stats(edit.row);
      if (!confirm(`"${edit.row.name}" 거래처를 삭제할까요?${s.qs.length || s.rs.length ? `\n\n견적 ${s.qs.length}건·운행 ${s.runDates.length}일 기록은 지워지지 않고 연결만 끊깁니다. 거래를 안 하는 업체면 삭제 대신 "거래 중" 체크만 해제하세요.` : ''}\n\n이 거래처에 보관한 서류(사업자등록증·명함)가 있으면 함께 지워집니다.`)) return;
      const files = A.files ? await A.files.list({ clientId: edit.row.id }).catch(() => []) : [];
      if (!DEMO) { const { error } = await sb.from('company_clients').delete().eq('id', edit.row.id); if (error) { toast('삭제 실패: ' + error.message); return; } }
      if (files.length) { try { await A.files.drop(files); } catch (x) { toast('서류 파일은 지우지 못했습니다: ' + x.message); } }
      clients = clients.filter(x => x.id !== edit.row.id); contacts = contacts.filter(x => x.client_id !== edit.row.id);
      closeEditor(); render(); toast('삭제했습니다.');
    }
  });
  $('clForm').addEventListener('submit', async e => {
    e.preventDefault();
    const v = id => $(id).value.trim();
    const name = v('ce_name'); if (!name) { toast('업체 이름을 입력해 주세요.'); return; }
    const on = $('ceBody').querySelector('[data-group="kind"] .dp-chip.on');
    const sg = $('ceBody').querySelector('[data-group="segment"] .dp-chip.on');
    const rec = { name, kind: on ? on.dataset.val : '기업', segment: (sg && sg.dataset.val) || null, biz_no: v('ce_biz') || null, ceo: v('ce_ceo') || null, phone: digits(v('ce_phone')) ? fmtPhone(v('ce_phone')) : null,
      email: v('ce_email') || null, address: v('ce_addr') || null, memo: v('ce_memo') || null, active: $('ce_active').checked, updated_at: new Date().toISOString() };
    const cts = [...$('ce_contacts').querySelectorAll('.cl-ct')].map((el, i) => ({ id: el.dataset.cid || null, name: el.querySelector('.ct-name').value.trim() || null, title: el.querySelector('.ct-title').value.trim() || null,
      phone: digits(el.querySelector('.ct-phone').value) ? fmtPhone(el.querySelector('.ct-phone').value) : null, email: el.querySelector('.ct-email').value.trim() || null,
      is_primary: el.querySelector('[name="ct_primary"]').checked, sort_order: (i + 1) * 10 })).filter(x => x.name || x.phone || x.email);
    if (cts.length && !cts.some(x => x.is_primary)) cts[0].is_primary = true;
    // 같은 이름의 다른 업체가 있으면 알림
    const same = clients.find(x => x.id !== (edit.row && edit.row.id) && clientKey(x.name) === clientKey(name));
    if (same && !confirm(`"${same.name}" 거래처가 이미 있습니다. 그래도 따로 저장할까요?\n(같은 업체면 취소하고 그 업체에 담당자를 추가하세요)`)) return;
    let saved;
    if (DEMO) { saved = { ...(edit.row || { id: 'c' + Date.now(), created_at: new Date().toISOString() }), ...rec }; }
    else {
      const q = edit.row ? sb.from('company_clients').update(rec).eq('id', edit.row.id).select().single() : sb.from('company_clients').insert({ ...rec, source: 'manual' }).select().single();
      const { data, error } = await q; if (error) { toast('저장 실패: ' + error.message); return; }
      saved = data;
      const old = contactsOf(saved.id), keep = cts.filter(x => x.id).map(x => x.id);
      const gone = old.filter(x => !keep.includes(x.id)).map(x => x.id);
      if (gone.length) { const r = await sb.from('client_contacts').delete().in('id', gone); if (r.error) toast('담당자 정리 실패: ' + r.error.message); }
      for (const ct of cts) {
        const body = { client_id: saved.id, name: ct.name, title: ct.title, phone: ct.phone, email: ct.email, is_primary: ct.is_primary, sort_order: ct.sort_order };
        const r = ct.id ? await sb.from('client_contacts').update(body).eq('id', ct.id) : await sb.from('client_contacts').insert(body);
        if (r.error) { toast('담당자 저장 실패: ' + r.error.message); break; }
      }
      const r2 = await sb.from('client_contacts').select('*').eq('client_id', saved.id);
      contacts = contacts.filter(x => x.client_id !== saved.id).concat(r2.data || []);
    }
    if (DEMO) { contacts = contacts.filter(x => x.client_id !== saved.id).concat(cts.map((x, i) => ({ ...x, id: x.id || 'ct' + Date.now() + i, client_id: saved.id }))); }
    const i = clients.findIndex(x => x.id === saved.id); if (i >= 0) clients[i] = saved; else clients.push(saved);
    closeEditor(); render(); toast('저장했습니다.');
    openProfile(saved.id);
  });

  // ---------- 출력 · 엑셀 ----------
  function listTableHTML() {
    const all = filtered(clients.map(c => ({ c, s: stats(c) }))).sort((a, b) => a.c.name.localeCompare(b.c.name, 'ko'));
    return `<table class="glp-table"><thead><tr><th>No</th><th>업체</th><th>종류</th><th>상태</th><th>대표 담당</th><th>연락처</th><th>사업자번호</th><th>최근 문의</th><th>견적→계약</th><th>최근 운행</th><th>올해 매출</th><th>미수금</th><th>다음 연락</th></tr></thead><tbody>
      ${all.map(({ c, s }, i) => { const p = primaryOf(c.id); return `<tr><td>${i + 1}</td><td class="l"><b>${esc(c.name)}</b></td><td>${esc(c.kind)}</td><td>${s.status}</td><td>${esc(p ? [p.name, p.title].filter(Boolean).join(' ') : '-')}</td>
        <td>${esc(fmtPhone(p && p.phone) || fmtPhone(c.phone) || '-')}</td><td>${esc(c.biz_no || '-')}</td><td>${s.lastQuote ? dot(s.lastQuote) : '-'}</td><td>${s.qs.length ? `${s.qs.length}→${s.won}` : '-'}</td>
        <td>${s.lastRun ? dot(s.lastRun) : '-'}</td><td class="r">${s.yearRev ? won(s.yearRev) : '-'}</td><td class="r">${s.unpaid ? won(s.unpaid) : '-'}</td><td>${s.next ? dot(s.next.next_date) : s.reengage ? '다시 영업' : '-'}</td></tr>`; }).join('') || '<tr><td colspan="13">거래처가 없습니다.</td></tr>'}
      </tbody><tfoot><tr><td colspan="10"><b>합계 ${all.length}곳</b></td><td class="r"><b>${won(all.reduce((a, x) => a + x.s.yearRev, 0))}</b></td><td class="r"><b>${won(all.reduce((a, x) => a + x.s.unpaid, 0))}</b></td><td></td></tr></tfoot></table>`;
  }
  const filterLabel = () => [{ all: '전체', unpaid: '미수 있음', todo: '오늘 연락할 곳', reengage: '다시 영업' }[fStatus] || fStatus, fKind, cho ? `첫소리 ${cho}` : '', term.trim() ? `검색 "${term.trim()}"` : ''].filter(Boolean).join(' · ');
  $('clPrint').addEventListener('click', async () => {
    await ensureLoaded();
    const s = $('gaPrintSheet');
    s.innerHTML = `<header class="glp-head"><div><small>(주)홍익관광복지재단</small><h1>거래처 목록</h1></div><p>${esc(filterLabel())}<br />출력일 ${today().replace(/-/g, '.')}</p></header>${listTableHTML()}<p class="glp-note">※ 매출·미수금은 배차표 금액 기준(금액 단위: 원). 상태: 신규(운행 전) · 거래 중(최근 3개월 운행) · 단골(최근 1년 4일 넘게 운행) · 휴면(6개월 넘게 거래 없음)</p><p class="glp-foot">(주)홍익관광복지재단 · 02-3141-8500</p>`;
    s.dataset.kind = 'list';
    document.body.classList.add('print-ga'); window.print();
  });
  $('clExcel').addEventListener('click', async () => {
    await ensureLoaded();
    const tmp = document.createElement('div'); tmp.innerHTML = listTableHTML();
    const cellsOf = tr => [...tr.children].map(c => `<${c.tagName.toLowerCase()}${c.colSpan > 1 ? ` colspan="${c.colSpan}"` : ''}>${esc(c.textContent.trim())}</${c.tagName.toLowerCase()}>`).join('');
    const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><style>td,th{border:1px solid #999;padding:4px 6px;mso-number-format:"\\@";}th{background:#EEF0F3;}</style></head><body><table>
      <tr><td colspan="13" style="font-size:16px;font-weight:bold;border:none;">${esc(`홍익관광복지재단 거래처 목록 (${filterLabel()} · ${today()})`)}</td></tr>
      ${[...tmp.querySelectorAll('tr')].map(tr => `<tr>${cellsOf(tr)}</tr>`).join('')}</table></body></html>`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel' }));
    a.download = `거래처목록_${today()}.xls`; document.body.appendChild(a); a.click(); a.remove();
  });

  // ---------- 조작 ----------
  $('clStatus').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (b) { fStatus = b.dataset.st; render(); } });
  $('clKind').innerHTML = '<option value="">모든 종류</option>' + KINDS.map(k => `<option>${k}</option>`).join('');
  $('clKind').addEventListener('change', e => { fKind = e.target.value; render(); });
  // 글자로 찾기와 ㄱㄴㄷ 단추는 하나만 켜짐 (둘이 겹쳐 아무것도 안 나오는 일이 없게)
  $('clSearch').addEventListener('input', e => { term = e.target.value; cho = ''; render(); });
  $('clCho').addEventListener('click', e => { const b = e.target.closest('[data-cho]'); if (b) { cho = b.dataset.cho; term = $('clSearch').value = ''; render(); const n = $('clCho').querySelector('.on'); if (n) n.focus({ preventScroll: true }); } });
  $('clAdd').addEventListener('click', () => openEditor(null));

  // ---------- 메일에서 거래처 찾기: 주고받은 분들을 보여 주고, 고른 것만 등록 ----------
  let found = [], finding = 0, onlySent = false;
  const ORG_NAME = /협회|복지관|체육회|주식회사|㈜|\(주\)|\(사\)|사단법인|재단|센터|관광|투어|여행|학교|유치원|병원|교회|공단|공사|은행|요양원|구청|시청|군청|연맹|연합|조합|기획/;
  // 보낸 견적서·청구서 파일 이름에서 업체 이름 짐작: "견적서- 평택동방학교261113 일.hwp" → 평택동방학교
  const docOrg = docs => { for (const f of [...(docs || [])].sort((a, b) => /타견|세일여행/.test(a) - /타견|세일여행/.test(b))) { const s = f.replace(/\.[a-z]+$/i, '').replace(/^.*(?:견적서|견저서|거래명세서|거래내역서|청구서|계약서)[\s\-_–]*/, '').replace(/\d{4,}.*$/, '').replace(/[\s\-_(]+$/, '').trim(); if (/[가-힣]{3}/.test(s)) return s; } return ''; };
  // 연락처 이름 나누기: "양주도담학교-홍효선주무관님" → 업체 + 담당자, 뒤에 붙은 메일 아이디는 뺌
  const splitName = raw => { const s = String(raw || '').replace(/\S*@\S*/g, '').replace(/[A-Za-z0-9_.]{5,}$/, '').trim(), p = s.split(/\s*[-–ㅡ]\s*/); if (!ORG_NAME.test(s)) return ['', s]; return p.length > 1 && ORG_NAME.test(p[0]) ? [p[0], p.slice(1).join(' ')] : p.length > 1 && !ORG_NAME.test(p[0]) && ORG_NAME.test(p[p.length - 1]) ? [p[p.length - 1], p[0]] : [s, '']; };
  const talked = x => x.got || (x.docs || []).length;
  const closeFind = () => { finding++; $('cmFinder').hidden = true; document.body.style.overflow = ''; };
  document.querySelectorAll('[data-cmclose]').forEach(el => el.addEventListener('click', closeFind));
  const cmCount = () => { const n = found.filter(x => x.on).length; $('cmSave').textContent = n ? `고른 ${n}곳 거래처에 넣기` : '거래처에 넣기'; $('cmSave').disabled = !n; };
  function drawFind(msg) {
    $('cmState').textContent = msg;
    const rest = found.filter(x => !talked(x)).length;
    $('cmRows').innerHTML = found.map((x, i) => !talked(x) && !onlySent ? '' : `<div class="cm-row${x.on ? ' on' : ''}" data-i="${i}"><input type="checkbox" class="cm-on" ${x.on ? 'checked' : ''} aria-label="${esc(x.name || x.mail)} 고르기" />
      <div class="cm-main"><div class="cm-grid"><label>업체 이름<input data-k="org" value="${esc(x.org)}" placeholder="업체 이름을 적어 주세요" /></label><label>담당자<input data-k="name" value="${esc(x.name)}" /></label><label>전화<input data-k="phone" value="${esc(x.phone)}" inputmode="tel" /></label><label>종류<select data-k="kind">${KINDS.map(k => `<option${k === x.kind ? ' selected' : ''}>${k}</option>`).join('')}</select></label></div>
      <p>${esc(x.mail)} · 메일 ${x.n}건 · 마지막 ${dot(x.at)} ${x.id ? `<a href="${A.mailUrl(x.id)}" target="_blank" rel="noopener">${esc(x.subject || '메일 보기')}</a>` : ''}${(x.docs || []).length ? `<br />보낸 서류: ${esc(x.docs[0])}` : ''}</p></div></div>`).join('') + (rest && !onlySent ? `<button type="button" class="a-btn dp-big" id="cmMore">견적서도 답장도 없던 ${rest}명도 보기</button>` : '');
    cmCount();
  }
  const guessKind = s => /학교|유치원|어린이집|교육청/.test(s) ? '학교' : /복지|장애인|요양/.test(s) ? '복지관·장애인단체' : /여행|투어|관광/.test(s) ? '여행사' : /시청|구청|군청|도청|공사$|공단|국회|관세|세관|경찰|보건소|\.go\.kr/.test(s) ? '관공서' : '기업';
  $('clFind').addEventListener('click', async () => {
    const my = ++finding; found = []; $('cmFinder').hidden = false; document.body.style.overflow = 'hidden'; onlySent = false; drawFind('Gmail에서 주고받은 분들을 찾는 중입니다. 1년 치라 2분쯤 걸립니다…');
    await ensureLoaded();
    const have = new Set((await A.clientPeople()).map(p => p.email)), r = await A.mailSenders(n => { if (my === finding) $('cmState').textContent = `Gmail에서 찾는 중입니다. 1년 치라 2분쯤 걸립니다… 메일 ${n}건을 읽었습니다.`; });
    if (my !== finding) return;
    if (!r) { drawFind('메일을 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.'); return; }
    await A.fillContactNames(r);
    found = r.filter(x => !have.has(x.mail)).map(x => { const [on, who] = splitName(x.name), org = on || docOrg(x.docs) || x.org || ''; return { ...x, org, name: who, phone: fmtPhone(x.phone), kind: guessKind(`${org} ${x.mail}`), on: !!(org && x.sent && ((x.docs || []).length || (x.biz && x.got))) }; }).sort((a, b) => b.on - a.on || b.at.localeCompare(a.at));
    drawFind(found.length ? `메일을 주고받은 분 중 거래처에 없는 분이 ${found.filter(talked).length}명입니다. 견적서나 청구서를 보낸 곳과 버스 이야기를 나눈 곳은 미리 골라 두었습니다. 업체 이름을 확인하고 아래 버튼을 눌러 주세요.${r.miss ? ` (메일 일부 ${r.miss}묶음은 읽지 못했습니다. 나중에 한 번 더 눌러 주세요.)` : ''}` : '새로 넣을 분이 없습니다. 메일을 주고받은 분이 모두 거래처에 있습니다.');
  });
  $('cmRows').addEventListener('click', e => { if (e.target.id === 'cmMore') { onlySent = true; drawFind($('cmState').textContent); } });
  $('cmRows').addEventListener('input', e => {
    const el = e.target, box = el.closest('[data-i]'); if (!box) return; const x = found[+box.dataset.i];
    if (el.classList.contains('cm-on')) x.on = el.checked; else { x[el.dataset.k] = el.value; if (el.dataset.k === 'org' && el.value.trim()) x.on = true; }
    box.classList.toggle('on', x.on); box.querySelector('.cm-on').checked = x.on; cmCount();
  });
  $('cmSave').addEventListener('click', async () => {
    const xs = found.filter(x => x.on), no = xs.find(x => !clientKey(x.org)); if (no) { toast(`${no.name || no.mail}의 업체 이름을 적어 주세요.`); const el = $('cmRows').querySelector(`[data-i="${found.indexOf(no)}"] [data-k="org"]`); el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); return; }
    $('cmSave').disabled = true; let ok = 0;
    for (const x of xs) {
      $('cmState').textContent = `거래처에 넣는 중입니다… ${ok + 1} / ${xs.length}`;
      if (DEMO) { await A.ensureClient(x.org, x.name, x.phone, x.mail); }
      else { const { error } = await sb.rpc('client_ensure', { p_name: x.org.trim(), p_manager: x.name.trim() || null, p_phone: x.phone || null, p_email: x.mail, p_kind: x.kind, p_source: 'mail' }); if (error) { toast('저장 실패: ' + error.message); break; } }
      x.saved = true; ok++;
    }
    found = found.filter(x => !x.saved); await load(); render(); toast(`${ok}명을 거래처에 넣었습니다.`);
    if (found.length) drawFind(`${ok}명을 넣었습니다. 남은 ${found.length}명은 필요할 때 넣으세요.`); else closeFind();
  });
  $('clList').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) openProfile(tr.dataset.id); });
  $('clRefresh').addEventListener('click', async () => { await load(); render(); toast('새로 불러왔습니다.'); });

  document.addEventListener('admin:tab', async e => {
    if (e.detail !== 'clients') return;
    $('clLoading').hidden = false;
    await load(); render();
    $('clLoading').hidden = true;
  });

  // ---------- 미리보기용 예시 ----------
  function demo() {
    const t = today(), d = n => addDays(t, n);
    clients = [
      { id: 'c1', name: '(예시) 한빛테크', kind: '기업', biz_no: '123-45-67890', ceo: '이한빛', phone: '02-555-1234', address: '서울 강남구 테헤란로 1', memo: '매년 10월 워크숍', created_at: d(-400) + 'T00:00:00', active: true },
      { id: 'c2', name: '(예시) 마포복지관', kind: '복지관·장애인단체', phone: '02-3123-4567', created_at: d(-200) + 'T00:00:00', active: true },
      { id: 'c3', name: '(예시) 파주정밀', kind: '기업', created_at: d(-500) + 'T00:00:00', active: true },
      { id: 'c4', name: '(예시) 서울초등학교', kind: '학교', created_at: d(-5) + 'T00:00:00', active: true },
      { id: 'c7', name: '(예시) 가온그룹', kind: '기업', segment: '대기업', created_at: d(-300) + 'T00:00:00', active: true },
      { id: 'c5', name: '(예시) 한빛테크 주식회사', kind: '기업', created_at: d(-3) + 'T00:00:00', active: true },
    ];
    contacts = [
      { id: 'p1', client_id: 'c1', name: '김민지', title: '총무팀 과장', phone: '010-1234-5678', email: 'mj@example.com', is_primary: true, sort_order: 10 },
      { id: 'p2', client_id: 'c1', name: '박준호', title: '인사팀', phone: '010-2222-3333', is_primary: false, sort_order: 20 },
      { id: 'p3', client_id: 'c2', name: '이정훈', title: '사회복지사', phone: '010-4444-5555', is_primary: true, sort_order: 10 },
      { id: 'p4', client_id: 'c3', name: '박서준', phone: '010-9876-5432', is_primary: true, sort_order: 10 },
      { id: 'p5', client_id: 'c4', name: '최유진', title: '교무부장', phone: '02-300-1111', is_primary: true, sort_order: 10 },
      { id: 'p6', client_id: 'c5', name: '김민지', phone: '010-1234-5678', is_primary: true, sort_order: 10 },
    ];
    quotes = [
      { id: 'q1', ref_code: 'Q260926-1201', created_at: d(-6) + 'T10:00:00', status: 'won', client_id: 'c1', origin: '서울 본사', destination: '평창 리조트', depart_date: d(20) },
      { id: 'q2', ref_code: 'Q260801-0920', created_at: d(-60) + 'T10:00:00', status: 'won', client_id: 'c1', origin: '서울 본사', destination: '여수', depart_date: d(-40) },
      { id: 'q3', ref_code: 'Q260930-5531', created_at: d(-1) + 'T10:00:00', status: 'new', client_id: 'c2', origin: '마포구 장애인복지관', destination: '인천 을왕리', depart_date: d(14) },
      { id: 'q4', ref_code: 'Q261001-0101', created_at: d(-2) + 'T10:00:00', status: 'quoted', client_id: 'c4', origin: '서울초', destination: '에버랜드', depart_date: d(25) },
      { id: 'q5', ref_code: 'Q261001-0102', created_at: d(-3) + 'T10:00:00', status: 'new', client_id: 'c5', origin: '서울', destination: '강릉', depart_date: d(30) },
    ];
    docs = [{ id: 'd1', type: 'estimate', doc_date: d(-5), client: '(예시) 한빛테크', client_id: 'c1', total: 2400000 }, { id: 'd2', type: 'invoice', doc_date: d(-35), client: '(예시) 한빛테크', client_id: 'c1', total: 1800000 }];
    runs = [
      { date: d(-40), client: '(예시) 한빛테크', cid: 'c1', origin: '서울 본사', dest: '여수', car: '7573', vtype: '일반', kind: '전세', amount: '1,800,000', paid: true },
      { date: d(-39), client: '(예시) 한빛테크', cid: 'c1', origin: '여수', dest: '서울 본사', car: '7573', vtype: '일반', kind: '전세', amount: '', paid: false },
      { date: d(-10), client: '(예시) 한빛테크', cid: 'c1', origin: '서울 본사', dest: '판교', car: '5010', vtype: '우등', kind: '전세', amount: '600,000', paid: false, payday: '10/31' },
    ];
    for (let i = 1; i <= 22; i++) runs.push({ date: d(-i), client: '(예시) 파주정밀', commute: '대화역-파주LCD', car: '2410', vtype: '일반', kind: '통근', amount: '180,000', paid: i > 5 });
    clients.push({ id: 'c6', name: '(예시) 일산고등학교', kind: '학교', created_at: d(-400) + 'T00:00:00', active: true });
    contacts.push({ id: 'p7', client_id: 'c6', name: '정하늘', title: '2학년 부장', phone: '031-900-1234', is_primary: true, sort_order: 10 });
    runs.push({ date: d(-360), client: '(예시) 일산고등학교', origin: '일산고', dest: '경주', car: '2410', vtype: '일반', kind: '전세', amount: '2,400,000', paid: true });
    notes = [
      { id: 'n1', client_id: 'c1', note_date: d(-8), kind: '전화', contact_name: '김민지', body: '11월 워크숍 대형 2대 문의. 이번 주 안에 견적서 보내기로 함', next_date: d(-1), next_done: false },
      { id: 'n2', client_id: 'c1', note_date: d(-60), kind: '방문', contact_name: '박준호', body: '연간 행사 일정 받음 (5월 체육대회, 10월 워크숍)', next_date: d(-45), next_done: true },
      { id: 'n3', client_id: 'c2', note_date: d(-1), kind: '전화', contact_name: '이정훈', body: '을왕리 리프트 차량 견적 요청 확인 — 휠체어 5명', next_date: d(0), next_done: false },
      { id: 'n4', client_id: 'c3', note_date: d(-3), kind: '메일', body: '11월 통근 계약 연장 문의', next_date: d(20), next_done: false },
    ];
    runs.push({ date: d(-250), client: '(예시) 마포복지관', origin: '마포구 장애인복지관', dest: '남이섬', car: '3061', vtype: '리프트', kind: '전세', amount: '650,000', paid: true });
  }
})();
