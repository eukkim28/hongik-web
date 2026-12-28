// 홍익관광 관리자 — 법인카드 엑셀 올리기: 읽기 → 가맹점별 자동 분류 → 확인 → 저장(card_txns)
// 하나개 관리자의 '엑셀 입금확인' 흐름과 같다: 자동으로 맞춘 것은 그대로, 모르는 것만 사람이 확인한다.
// 엑셀 파일은 이 컴퓨터 안에서만 읽고 올리지 않는다. 카드번호는 뒤 4자리만 저장한다.
(function () {
  const A = window.HADMIN;
  if (!A || !A.COSTS) return;
  const { sb, DEMO, esc, toast } = A;
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0'), won = n => Number(n || 0).toLocaleString('ko-KR');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, today = () => iso(new Date());
  const addD = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const day = s => `${+s.slice(5, 7)}/${+s.slice(8)}`;
  const changed = () => document.dispatchEvent(new CustomEvent('admin:cost'));
  const KINDS = A.COSTS.filter(c => c.grp === 'run' || c.grp === 'co'), of = k => KINDS.find(c => c.k === k), isRun = k => (of(k) || {}).grp === 'run';
  const mKey = s => String(s || '').toUpperCase().replace(/\(주\)|㈜|주식회사|\(유\)|유한회사/g, '').replace(/[\s()[\]·.,\-_/*]/g, '');

  // ---------- 가맹점 이름 → 비용 항목 (위에서부터 먼저 맞는 것). 셋째 칸 1 = 확실, 0 = 추측(사람이 확인) ----------
  const WORDS = [
    [/요소수|유록스|애드블루|ADBLUE/, 'adblue', 1], [/타이어|티스테이션|TIRE/, 'tire', 1], [/^(?!.*주유).*세차/, 'wash', 1],
    [/주유|오일뱅크|SOIL|에쓰오일|칼텍스|SK에너지|석유|LPG|충전소|알뜰/, 'fuel', 1],
    [/도로공사|하이패스|톨게이트|주차|파킹|PARKING|대교|터널|고속도로주식/, 'toll', 1],
    [/교통안전공단|검사소|자동차검사|번호판|차량등록/, 'inspect', 1], [/과태료|범칙금|경찰청|경찰서/, 'fine', 1],
    [/공업사|정비|카센[타터]|블루핸즈|오토큐|부품|밧데리|배터리|자일대우|자동차유리|자동차서비스/, 'repair', 1], [/모터스|오토|현대자동차|기아자동차/, 'repair', 0],
    [/휴게소/, 'meal', 1], [/국민연금|건강보험|고용보험|근로복지공단/, 'co_ins', 1],
    [/공제조합|손해보험|화재해상|화재보험|생명보험|해상보험/, 'co_none', 0],
    [/코레일|한국철도|KTX|SRT|에스알|여객선|해운|케이블카|수목원|박물관|렌[터트]카/, 'co_trip', 0], [/호텔|모텔|여관|펜션|리조트|콘도|야놀자|여기어때/, 'co_trip', 0],
    [/^KT|케이티|SK텔레콤|SKT|유플러스|LGU|한국전력|한전|도시가스|상수도|수도요금|통신/, 'co_util', 1],
    [/국세|지방세|세무서|위택스|이택스|환경개선/, 'co_tax', 1], [/시청|구청|군청/, 'co_tax', 0],
    [/세무|회계|법무|노무|협회|버스운송사업조합/, 'co_pro', 1],
    [/네이버페이|카카오페이|토스페이|이니시스|나이스페이|NHNKCP|다날|갤럭시아/, 'co_none', 0],
    [/가비아|호스팅|GOOGLE|구글|FACEBK|META|SUPABASE|네이버광고|카카오광고|현수막/, 'co_ad', 1],
    [/수수료|연회비/, 'co_fee', 1], [/문구|오피스|알파|다이소|토너|프린터|사무|쿠팡|하이마트|컴퓨터|인쇄/, 'co_office', 0],
    [/식당|식육|갈비|국밥|칼국수|냉면|횟집|치킨|피자|분식|반점|김밥|식품|마트|편의점|GS25|^CU|씨유|세븐일레븐|이마트24|커피|카페|스타벅스|투썸|이디야|베이커리|파리바게|뚜레쥬르/, 'co_welfare', 0],
  ];
  const guess = (name, biz) => { for (const t of [mKey(name), mKey(biz)]) if (t) for (const [re, k, sure] of WORDS) if (re.test(t)) return { kind: k, sure: !!sure }; return { kind: 'co_none', sure: false }; };

  // ---------- 엑셀 읽기 ----------
  let lib = null;
  const loadLib = () => (window.XLSX ? Promise.resolve() : (lib = lib || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'; s.integrity = 'sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT'; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => { lib = null; s.remove(); no(new Error('LIB')); }; document.head.append(s); })));
  const head = v => String(v ?? '').replace(/\(.*?\)|\[.*?\]/g, '').replace(/[\s·/*:]/g, '');
  const NAMES = {
    date: ['이용일자', '이용일시', '이용일', '승인일자', '승인일시', '승인일', '사용일자', '사용일시', '사용일', '거래일자', '거래일시', '거래일', '결제일시', '매출일자', '매출일', '이용날짜', '일자', '날짜'],
    time: ['승인시간', '이용시간', '거래시간', '사용시간', '승인시각', '시간'],
    shop: ['가맹점명', '이용가맹점명', '이용가맹점', '가맹점', '이용하신곳', '이용하신가맹점', '사용처', '이용처', '가맹점상호', '상호', '상호명', '이용내역', '이용내용'],
    amt: ['이용금액', '승인금액', '사용금액', '거래금액', '국내이용금액', '매출금액', '이용금액원', '총금액', '합계금액', '합계', '결제금액', '금액', '원화금액', '청구금액'],
    cancel: ['취소금액', '승인취소금액'], state: ['취소여부', '승인취소여부', '승인상태', '취소상태', '거래상태', '이용상태', '상태', '승인구분', '매출구분', '거래구분', '이용구분', '승인취소', '구분', '전표상태', '비고'],
    card: ['카드번호', '이용카드', '이용카드번호', '카드', '카드뒤4자리', '카드끝자리', '카드명'], appr: ['승인번호'], biz: ['업종', '업종명', '가맹점업종', '가맹점업종명', '업태'],
  };
  const pick = (hs, names) => { for (const n of names) { const i = hs.indexOf(n); if (i >= 0) return i; } return -1; };
  const cols = r => { const hs = Array.from(r, head), o = {}; Object.entries(NAMES).forEach(([k, n]) => { o[k] = pick(hs, n); }); if (o.amt < 0) o.amt = hs.findIndex(h => /금액/.test(h) && !/취소|부가|봉사|할인|해외|잔액|포인트|예정|한도/.test(h)); return o; };
  const num = v => { if (typeof v === 'number') return Math.round(v); const s = String(v ?? '').trim(), n = Number(s.replace(/[^0-9.]/g, '')) || 0; return Math.round(/^[-−△▲(]/.test(s) ? -n : n); };
  function toDate(v) {
    if (v === '' || v == null) return null;
    let y, m, d, x; const s = String(v).trim();
    if (/^\d{5}(\.\d+)?$/.test(s)) { const p = XLSX.SSF.parse_date_code(Number(s)); if (p) [y, m, d] = [p.y, p.m, p.d]; }
    else if ((x = s.match(/^(20\d{2})(\d{2})(\d{2})/))) [, y, m, d] = x;
    else if ((x = s.match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})/))) [, y, m, d] = x;
    else if ((x = s.match(/^(\d{2})\D(\d{1,2})\D(\d{1,2})(\D|$)/))) { [, y, m, d] = x; y = 2000 + +y; }
    else if ((x = s.match(/^(\d{1,2})\D+(\d{1,2})(\D|$)/))) { [, m, d] = x; const n = new Date(); y = n.getFullYear(); if (`${y}-${pad(+m)}-${pad(+d)}` > addD(today(), 1)) y--; }
    if (!(+y > 2000 && +m >= 1 && +m <= 12 && +d >= 1 && +d <= 31)) return null;
    const r = `${y}-${pad(+m)}-${pad(+d)}`; return iso(new Date(r + 'T00:00:00')) === r ? r : null;
  }
  const toTime = (v, dv) => { const x = `${v ?? ''}`.match(/(\d{1,2}):(\d{2})/) || `${dv ?? ''}`.match(/\s(\d{1,2}):(\d{2})/); return x ? `${pad(+x[1])}:${x[2]}` : ''; };
  const text = u8 => { try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('euc-kr').decode(u8); } };
  function parse(buf) {   // → { rows, bad(읽지 못한 줄 수) }
    const u8 = new Uint8Array(buf), bin = (u8[0] === 0x50 && u8[1] === 0x4B) || (u8[0] === 0xD0 && u8[1] === 0xCF);
    const wb = bin ? XLSX.read(u8, { type: 'array', codepage: 949 }) : XLSX.read(text(u8), { type: 'string', raw: true });   // 카드사 .xls 는 속이 웹페이지·CSV 인 경우가 많다
    const rows = []; let bad = 0, found = false, bank = false;
    wb.SheetNames.forEach(sn => {
      const a = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
      const hi = a.findIndex(r => { const c = cols(r), hs = Array.from(r, head); if (hs.some(h => /^출금/.test(h)) && hs.some(h => /^입금/.test(h))) bank = true; return c.date >= 0 && c.shop >= 0 && c.amt >= 0; });
      if (hi < 0) return; found = true;
      const c = cols(a[hi]), g = (r, k) => (c[k] >= 0 ? r[c[k]] : '');
      a.slice(hi + 1).forEach(r => {
        const shop = String(g(r, 'shop')).replace(/\s+/g, ' ').trim(), date = toDate(g(r, 'date')); let amount = num(g(r, 'amt'));
        if (/^(합계|총계|소계|총합계)/.test(head(shop || r.find(x => String(x).trim()) || ''))) return;
        const back = Math.abs(num(g(r, 'cancel'))), yn = /취소여부/.test(head(a[hi][c.state])) && /^(Y|O|예)$/i.test(String(g(r, 'state')).trim()), st = yn ? '취소' : String(g(r, 'state'));
        if (!amount && !back) return; if (!date || !shop) { bad++; return; }
        const part = /부분/.test(st) && /취소/.test(st); let off = /취소|환불|반품/.test(st) && !/취소(불|아님|없)|미취소|정상/.test(st) && !part;
        if (back) { if (!amount) { amount = -back; } else { amount -= back; off = false; if (!amount) { rows.push({ gone: true }); return; } } }
        const cd = String(g(r, 'card')).match(/(\d{3,4})\D*$/), ap = String(g(r, 'appr')).replace(/\D/g, '');
        rows.push({ date, time: toTime(g(r, 'time'), g(r, 'date')), shop, amount, off: off || amount < 0, part: part && !back, biz: String(g(r, 'biz')).trim(), last4: cd ? cd[1] : '', appr: ap ? ap.padStart(8, '0') : '' });
      });
    });
    if (!found) throw new Error(bank ? 'BANK' : 'HEAD');
    return { rows, bad };
  }

  // ---------- 저장소 ----------
  const mem = { txns: [], rules: {}, buses: {}, uploads: [] };   // 예시 화면(?demo)용
  A.allRows = async q => { const out = []; for (let i = 0; ; i += 1000) { const { data, error } = await q().range(i, i + 999); if (error) throw error; out.push(...(data || [])); if (!data || data.length < 1000) return out; } };   // 한 번에 1,000줄까지만 오므로 나눠 읽는다
  A.loadCards = async (from, to) => (DEMO ? mem.txns.filter(t => t.used_on >= from && t.used_on <= to) : A.allRows(() => sb.from('card_txns').select('*').gte('used_on', from).lte('used_on', to).order('used_on').order('id')));
  async function loadBase(from, to) {
    if (DEMO) return { old: mem.txns, rules: mem.rules, buses: mem.buses, logs: await A.loadLogs(from, to), co: await A.loadCompanyCosts() };
    const [old, ru, bu, logs, co] = await Promise.all([A.loadCards(addD(from, -120), addD(to, 7)), A.allRows(() => sb.from('card_rules').select('key,kind').order('key')), A.allRows(() => sb.from('card_buses').select('last4,vehicle_short_no').order('last4')), A.loadLogs(from, to), A.loadCompanyCosts()]);
    return { old, rules: Object.fromEntries(ru.map(r => [r.key, r.kind])), buses: Object.fromEntries(bu.map(b => [b.last4, b.vehicle_short_no || ''])), logs, co };
  }

  // ---------- 분류 ----------
  let S = null;   // { file, rows, groups, buses, dup, gone, bad }
  const same = (a, b) => a.last4 === b.last4 && Math.abs(a.amount) === Math.abs(b.amount) && (a.appr && b.appr ? a.appr === b.appr : mKey(a.shop) === mKey(b.shop));
  function build(file, parsed, base) {
    let rows = parsed.rows.filter(r => !r.gone), gone = parsed.rows.length - rows.length, dup = 0;
    const old = base.old.map(t => ({ last4: t.last4 || '', amount: Number(t.amount), appr: t.approval_no || '', shop: t.merchant })), drop = new Set();
    // 취소: 이미 저장한 결제의 취소면 빼기(−)로 넣고, 같은 파일에 결제가 있으면 둘 다 뺀다
    rows.forEach(r => { if (!r.off) return;
      if (old.some(o => o.amount > 0 && same(o, r))) { r.amount = -Math.abs(r.amount); return; }
      const p = rows.find(x => !x.off && !drop.has(x) && x.date <= r.date && same(x, r));
      if (p) { drop.add(p); drop.add(r); gone++; } else if (r.amount > 0) { drop.add(r); gone++; } });
    rows = rows.filter(r => !drop.has(r));
    const seen = {}, keys = new Set(base.old.map(t => t.dkey));
    rows.forEach(r => { const k = r.appr ? `a|${r.last4}|${r.appr}|${r.amount}` : `n|${r.date}|${r.time}|${r.last4}|${mKey(r.shop)}|${r.amount}`; seen[k] = (seen[k] || 0) + 1; r.dkey = r.appr ? k : `${k}|${seen[k]}`; r.again = keys.has(r.dkey) || (r.appr && seen[k] > 1); });
    dup = rows.filter(r => r.again).length; rows = rows.filter(r => !r.again);
    const groups = {}, used = new Set();
    rows.forEach((r, i) => { r.i = i; const key = mKey(r.shop) || r.shop, g = groups[key] = groups[key] || { key, name: r.shop, rows: [], ...(base.rules[key] ? { kind: base.rules[key], sure: true, known: true } : guess(r.shop, r.biz)) }; g.rows.push(r);
      // 손으로 이미 넣은 비용이면 두 번 더해지지 않게 뺀다
      const log = isRun(g.kind) && base.logs.find(l => !used.has(l) && Number(l.amount) === r.amount && Math.abs(new Date(l.log_date) - new Date(r.date)) <= 864e5);
      const fix = !log && !isRun(g.kind) && base.co.find(c => c.kind === g.kind && (c.cycle === 'once' ? !used.has(c) && Number(c.amount) === r.amount && Math.abs(new Date(c.start_on) - new Date(r.date)) <= 3 * 864e5 : c.cycle === 'monthly' && c.start_on <= r.date && (!c.end_on || c.end_on >= r.date) && Math.abs(Number(c.amount) - r.amount) <= Number(c.amount) * .3));
      if (log || fix) { used.add(log || fix); r.kind = 'skip'; r.note = log ? '운행일지에 이미 있어 뺐습니다' : fix.cycle === 'once' ? '이미 넣은 비용이라 뺐습니다' : '매달 비용으로 계산하고 있어 뺐습니다'; }
      if (r.part) { g.sure = false; r.note = '부분 취소된 결제입니다. 금액을 확인해 주세요'; } });
    const cards = [...new Set(rows.map(r => r.last4).filter(Boolean))].sort();
    return { file, rows, groups: Object.values(groups), cards, buses: Object.fromEntries(cards.map(c => [c, base.buses[c] || ''])), dup, gone, bad: parsed.bad };
  }
  const kindOf = (g, r) => r.kind || g.kind, busOf = r => r.bus ?? (S.buses[r.last4] || '');

  // ---------- 화면 ----------
  document.body.insertAdjacentHTML('beforeend', `<aside class="drawer editor dp-editor cd-editor" id="cdEditor" hidden aria-label="법인카드 엑셀 올리기"><div class="drawer-bg" data-cdclose></div>
    <form class="drawer-panel" id="cdForm" role="dialog" aria-modal="true" aria-labelledby="cdTitle" novalidate autocomplete="off">
      <header><div><small>비용·이익</small><h2 id="cdTitle"></h2></div><button type="button" class="d-close" data-cdclose aria-label="닫기">✕</button></header>
      <div class="d-body" id="cdBody"></div>
      <footer class="e-foot"><button type="button" class="a-btn dp-big" data-cdclose>취소</button><button type="submit" class="btn btn-primary dp-save" id="cdSave">저장</button></footer>
    </form></aside><input type="file" id="cdFile" accept=".xlsx,.xls,.csv" hidden />`);
  const opt = (v, n, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`;
  const kindSel = (cur, attr, name) => `<select ${attr} aria-label="${esc(name)} 비용 항목">${opt('co_none', '❓ 골라 주세요', cur)}<optgroup label="버스 운행 비용">${KINDS.filter(c => c.grp === 'run').map(c => opt(c.k, `${c.icon} ${c.name}`, cur)).join('')}</optgroup><optgroup label="회사 공통 비용">${KINDS.filter(c => c.grp === 'co' && !c.auto).map(c => opt(c.k, `${c.icon} ${c.name}`, cur)).join('')}</optgroup>${opt('skip', '🚫 계산에서 빼기', cur)}</select>`;
  const needBus = async () => { if (A.loadGarage && !A.garage().vehicles.length) await A.loadGarage(); };   // 차량·기사 화면을 안 열었으면 버스 목록이 비어 있다
  const vehicles = () => (A.garage ? A.garage().vehicles : []).filter(v => v.active);
  const busSel = (cur, attr, name) => { const vs = vehicles(); return `<select ${attr} aria-label="${esc(name)} 버스">${opt('', '버스 정하지 않음', cur)}${cur && !vs.some(v => v.short_no === cur) ? opt(cur, cur, cur) : ''}${vs.map(v => opt(v.short_no, `${v.short_no} ${v.vtype || ''}`, cur)).join('')}</select>`; };
  const openEd = (title, save) => { $('cdTitle').textContent = title; $('cdSave').hidden = !save; $('cdSave').disabled = false; $('cdSave').textContent = save || ''; $('cdEditor').hidden = false; document.body.style.overflow = 'hidden'; };
  const close = () => { $('cdEditor').hidden = true; document.body.style.overflow = ''; S = null; one = null; };

  let one = null;   // 저장된 한 건 고치기
  async function drawStart() {
    S = null; one = null; openEd('법인카드 엑셀 올리기', '');
    $('cdBody').innerHTML = `<fieldset class="dp-set"><legend>① 카드사에서 엑셀 받기</legend><ol class="cd-ol"><li>카드사 <b>법인(기업) 홈페이지</b>에 로그인합니다.</li><li><b>이용내역</b> 또는 <b>승인내역</b>을 엽니다. 매번 <b>같은 메뉴</b>에서 받아 주세요.</li><li>기간을 <b>한 주</b>나 <b>한 달</b>로 정하고 조회합니다.</li><li><b>엑셀 다운로드</b>를 누릅니다.</li></ol></fieldset>
      <fieldset class="dp-set"><legend>② 받은 파일 고르기</legend><button type="button" class="btn btn-primary cd-pick" data-cdpick>📄 엑셀 파일 고르기</button><p class="a-sub">항목을 자동으로 나눠서 먼저 보여 줍니다. 저장을 누르기 전에는 아무것도 들어가지 않습니다. 기간이 겹치는 파일을 올려도 같은 결제는 한 번만 들어갑니다.</p></fieldset>
      <fieldset class="dp-set"><legend>올린 파일</legend><div id="cdPast"><p class="a-sub">불러오는 중…</p></div></fieldset>`;
    let past = [];
    if (DEMO) past = mem.uploads; else { const { data, error } = await sb.from('card_uploads').select('*').order('created_at', { ascending: false }).limit(24); if (error) { if ($('cdPast')) $('cdPast').innerHTML = '<p class="a-sub">목록을 불러오지 못했습니다.</p>'; return; } past = data; }
    if ($('cdPast')) $('cdPast').innerHTML = past.length ? past.map(u => `<div class="cd-past"><div><b>${esc(u.from_on || '')} ~ ${esc(u.to_on || '')}</b><small>${esc(u.file_name || '')}</small></div><b class="n">${u.n}건 · ${won(u.total)}원</b><button type="button" class="a-btn" data-cddel="${esc(u.id)}">지우기</button></div>`).join('') : '<p class="a-sub">아직 올린 파일이 없습니다.</p>';
  }
  function drawReview() {
    const tot = {}; let sum = 0, skip = 0; S.groups.forEach(g => g.rows.forEach(r => { const k = kindOf(g, r); if (k === 'skip') { skip += r.amount; return; } tot[k] = (tot[k] || 0) + r.amount; sum += r.amount; }));
    const by = f => S.groups.filter(f).sort((a, b) => amt(b) - amt(a)), amt = g => g.rows.reduce((a, r) => a + r.amount, 0);
    const ask = by(g => !g.sure), ok = by(g => g.sure), ds = S.rows.map(r => r.date).sort();
    const line = g => { const n = S.groups.indexOf(g), mixed = g.rows.some(r => r.kind && r.kind !== g.kind && !r.note), run = g.rows.some(r => isRun(kindOf(g, r))), notes = [...new Set(g.rows.map(r => r.note).filter(Boolean))];
      return `<div class="cd-g${g.kind === 'co_none' ? ' ask' : ''}"><button type="button" class="cd-nm" data-cdopen="${n}" aria-expanded="${!!g.open}"><b>${esc(g.name)}</b><small>${g.rows.length}건 · ${g.open ? '접기' : '자세히'}${g.known ? ' · 지난번에 고른 항목' : ''}</small>${notes.length ? `<small class="cd-note">${notes.map(esc).join(', ')}</small>` : ''}</button><b class="n">${won(amt(g))}원</b>${kindSel(g.kind, `data-cdk="${n}"`, g.name)}
        ${g.open ? `<div class="cd-rows">${g.rows.map(r => `<div class="cd-r"><b>${day(r.date)}</b><span>${won(r.amount)}원${r.last4 ? `<small>카드 ${esc(r.last4)}</small>` : ''}${r.note ? `<small class="cd-note">${esc(r.note)}</small>` : ''}</span>${kindSel(kindOf(g, r), `data-cdrk="${n}|${r.i}"`, `${day(r.date)} 결제`)}${isRun(kindOf(g, r)) ? busSel(busOf(r), `data-cdrb="${n}|${r.i}"`, `${day(r.date)} 결제`) : '<span></span>'}</div>`).join('')}</div>` : mixed ? '<p class="cd-note cd-full">일부 결제는 항목이 다릅니다. 자세히를 눌러 확인해 주세요.</p>' : ''}${run && !g.open && g.rows.some(r => isRun(kindOf(g, r)) && !busOf(r)) ? '<p class="cd-full a-sub">버스가 정해지지 않은 결제가 있습니다.</p>' : ''}</div>`; };
    openEd('법인카드 내역 확인', S.rows.length ? `${S.rows.length}건 저장` : '');
    $('cdBody').innerHTML = `<div class="cd-sum"><b>${ds.length ? `${ds[0]} ~ ${ds[ds.length - 1]}` : '새로 넣을 내역이 없습니다'}</b><strong>비용 ${won(sum)}원</strong>
        <p>${[`새 결제 ${S.rows.length}건`, skip && `계산에서 뺀 금액 ${won(skip)}원`, S.gone && `취소된 결제 ${S.gone}건 제외`, S.dup && `이미 올린 결제 ${S.dup}건 제외`].filter(Boolean).join(' · ')}</p>${S.bad ? `<p class="cd-note">날짜나 가맹점이 없어 읽지 못한 줄이 ${S.bad}개 있습니다. 엑셀에서 확인해 주세요.</p>` : ''}
        <div class="cd-tot">${KINDS.filter(c => tot[c.k]).sort((a, b) => tot[b.k] - tot[a.k]).map(c => `<span>${c.icon} ${c.name} <b>${won(tot[c.k])}원</b></span>`).join('')}</div></div>
      ${ask.length ? `<fieldset class="dp-set"><legend>⚠️ 확인해 주세요 <small>${ask.length}곳</small></legend><p class="a-sub">맞으면 그대로 두고, 다르면 바꿔 주세요. 저장하면 다음 달부터 같은 가맹점은 자동으로 들어갑니다.</p>${ask.map(line).join('')}</fieldset>` : ''}
      ${S.cards.length && S.groups.some(g => g.rows.some(r => isRun(kindOf(g, r)))) ? `<fieldset class="dp-set"><legend>💳 카드마다 쓰는 버스</legend><p class="a-sub">버스마다 카드가 따로 있으면 골라 주세요. 한 번만 고르면 기억합니다. 여러 버스가 같이 쓰는 카드는 그대로 두세요.</p>${S.cards.map(c => `<div class="cd-card"><b>끝번호 ${esc(c)}</b>${busSel(S.buses[c], `data-cdcb="${esc(c)}"`, `카드 ${c}`)}</div>`).join('')}</fieldset>` : ''}
      ${ok.length ? `<fieldset class="dp-set"><legend>✅ 자동으로 나눈 곳 <small>${ok.length}곳</small></legend>${ok.map(line).join('')}</fieldset>` : ''}
      <p><button type="button" class="a-btn" data-cdpick>다른 파일 고르기</button></p>`;
  }
  function drawOne() {
    const t = one; openEd('카드 결제 고치기', '저장');
    $('cdBody').innerHTML = `<div class="cd-sum"><b>${esc(t.used_on)}${t.used_time ? ' ' + esc(t.used_time) : ''}</b><strong>${esc(t.merchant)}</strong><p>${won(t.amount)}원${t.last4 ? ` · 카드 끝번호 ${esc(t.last4)}` : ''}</p></div>
      <fieldset class="dp-set"><legend>비용 항목</legend>${kindSel(t.kind, 'id="cdOneKind"', t.merchant)}<label class="a-check"><input type="checkbox" id="cdOneAll" checked />같은 가맹점의 분류 전 결제도 함께 바꾸고 다음부터 자동으로 넣기</label></fieldset>
      <fieldset class="dp-set"><legend>버스 <small>(운행 비용만)</small></legend>${busSel(t.vehicle_short_no || '', 'id="cdOneBus"', t.merchant)}</fieldset>`;
  }
  A.openCards = () => drawStart();
  A.openCardTxn = async id => { await needBus(); if (DEMO) one = mem.txns.find(t => t.id === id); else { const { data, error } = await sb.from('card_txns').select('*').eq('id', id).single(); if (error) return toast('불러오지 못했습니다: ' + error.message); one = data; } if (one) drawOne(); };

  $('cdFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    openEd('엑셀을 읽는 중입니다', ''); $('cdBody').innerHTML = '<p class="a-sub">잠시만 기다려 주세요.</p>';
    try {
      await Promise.all([loadLib(), needBus()]); const p = parse(await f.arrayBuffer()), ds = p.rows.filter(r => r.date).map(r => r.date).sort();
      if (!ds.length) throw new Error('EMPTY');
      S = build(f.name, p, await loadBase(addD(ds[0], -3), addD(ds[ds.length - 1], 3))); drawReview();
    } catch (err) {
      const m = String(err && err.message);
      const why = m === 'LIB' ? '엑셀 읽는 기능을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.' : m === 'BANK' ? '통장 거래내역 파일입니다. 법인카드 이용내역 엑셀을 올려 주세요.' : m === 'EMPTY' ? '결제 내역이 없는 파일입니다.' : /password|encrypt/i.test(m) ? '비밀번호가 걸린 파일입니다. 엑셀에서 비밀번호를 풀어 저장한 뒤 올려 주세요.' : m === 'HEAD' ? '날짜, 가맹점, 금액 칸을 찾지 못했습니다. 카드사 이용내역 엑셀이 맞는지 확인해 주세요.' : '파일을 읽지 못했습니다. ' + m;
      await drawStart(); $('cdBody').insertAdjacentHTML('afterbegin', `<p class="cd-err" role="alert">${esc(why)}</p>`);
    }
  });
  $('cdEditor').addEventListener('click', async e => {
    const q = s => e.target.closest(s); let b;
    if (q('[data-cdclose]')) return close();
    if (q('[data-cdpick]')) return $('cdFile').click();
    if ((b = q('[data-cdopen]'))) { const g = S.groups[+b.dataset.cdopen]; g.open = !g.open; return drawReview(); }
    if ((b = q('[data-cddel]'))) { const id = b.dataset.cddel; if (!confirm('이 파일로 넣은 카드 내역을 모두 지울까요? 이익 계산에서도 빠집니다.')) return;
      if (DEMO) { mem.uploads = mem.uploads.filter(u => u.id !== id); mem.txns = mem.txns.filter(t => t.upload_id !== id); } else { const { error } = await sb.from('card_uploads').delete().eq('id', id); if (error) return toast('지우지 못했습니다: ' + error.message); }
      changed(); toast('지웠습니다.'); drawStart(); }
  });
  $('cdBody').addEventListener('change', e => {
    const d = e.target.dataset, v = e.target.value, rowOf = s => { const [g, i] = s.split('|').map(Number); return S.groups[g].rows.find(r => r.i === i); };
    if (!S) return;
    if (d.cdk) { const g = S.groups[+d.cdk]; g.kind = v; g.touched = true; g.rows.forEach(r => { if (r.kind !== 'skip' || !r.note) r.kind = null; }); }
    else if (d.cdrk) { const r = rowOf(d.cdrk); r.kind = v; r.note = null; }
    else if (d.cdrb) rowOf(d.cdrb).bus = v;
    else if (d.cdcb) S.buses[d.cdcb] = v;
    else return;
    const y = $('cdBody').scrollTop, key = Object.keys(d)[0], val = d[key]; drawReview(); $('cdBody').scrollTop = y;
    const el = [...$('cdBody').querySelectorAll('select')].find(s => s.dataset[key] === val); if (el) el.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('cdEditor').hidden) close(); });
  $('cdForm').addEventListener('submit', async e => {
    e.preventDefault(); const btn = $('cdSave'); if (btn.disabled || btn.hidden) return; btn.disabled = true;
    try {
      if (one) {
        const kind = $('cdOneKind').value, vehicle_short_no = isRun(kind) ? $('cdOneBus').value || null : null, key = mKey(one.merchant), all = $('cdOneAll').checked && kind !== 'co_none';
        const near = all ? (DEMO ? mem.txns.filter(t => t.kind === 'co_none') : await A.allRows(() => sb.from('card_txns').select('id,merchant').eq('kind', 'co_none').order('id'))).filter(t => t.id !== one.id && mKey(t.merchant) === key).map(t => t.id) : [];
        if (DEMO) { mem.txns.forEach(t => { if (t.id === one.id) Object.assign(t, { kind, vehicle_short_no }); else if (near.includes(t.id)) t.kind = kind; }); if (all) mem.rules[key] = kind; }
        else {
          const rs = [await sb.from('card_txns').update({ kind, vehicle_short_no }).eq('id', one.id)];
          for (let i = 0; i < near.length; i += 100) rs.push(await sb.from('card_txns').update({ kind }).in('id', near.slice(i, i + 100)));
          if (all) rs.push(await sb.from('card_rules').upsert({ key, kind, updated_at: new Date().toISOString() }));
          const bad = rs.find(r => r.error); if (bad) throw bad.error;
        }
        close(); changed(); return toast(near.length ? `${near.length + 1}건을 바꿨습니다.` : '저장했습니다.');
      }
      if (!S || !S.rows.length) return;
      const rows = [], rules = [];
      S.groups.forEach(g => { if (g.kind !== 'co_none') rules.push({ key: g.key, kind: g.kind }); g.rows.forEach(r => { const kind = kindOf(g, r); rows.push({ used_on: r.date, used_time: r.time || null, merchant: r.shop.slice(0, 120), amount: r.amount, kind, vehicle_short_no: isRun(kind) ? busOf(r) : '', last4: r.last4, approval_no: r.appr, note: r.note || '', dkey: r.dkey }); }); });
      const buses = S.cards.map(c => ({ last4: c, vehicle_short_no: S.buses[c] })); let n = rows.length;
      if (DEMO) { const id = 'u' + Date.now(), ds = rows.map(r => r.used_on).sort(); mem.uploads.unshift({ id, file_name: S.file, from_on: ds[0], to_on: ds[ds.length - 1], n, total: rows.reduce((a, r) => a + r.amount, 0) }); rows.forEach((r, i) => mem.txns.push({ ...r, id: `${id}-${i}`, upload_id: id })); rules.forEach(r => { mem.rules[r.key] = r.kind; }); buses.forEach(b => { mem.buses[b.last4] = b.vehicle_short_no; }); }
      else { const { data, error } = await sb.rpc('card_save', { p_file: S.file, p_rows: rows, p_rules: rules, p_buses: buses }); if (error) throw error; n = data; }
      const ds = rows.map(r => r.used_on).sort(); close(); changed(); toast(`카드 내역 ${n}건을 넣었습니다. (${day(ds[0])} ~ ${day(ds[ds.length - 1])})`);
    } catch (err) { toast('저장하지 못했습니다: ' + (err.message || err)); } finally { btn.disabled = false; }
  });
  A._cards = { parse, build, guess, loadLib };   // 점검용
})();
