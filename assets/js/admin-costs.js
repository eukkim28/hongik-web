// 홍익관광 관리자 — 비용 항목 목록(한곳에서 관리) + 회사 공통 비용 입력 창
// grp: people 기사 급여 · bus 버스 고정비(둘 다 차량·기사에서 입력) · run 운행일지(버스마다) · co 회사 공통(company_costs 표)
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const $ = id => document.getElementById(id);
  const C = (k, icon, name, j, grp, eg = '') => ({ k, icon, name, j, grp, eg });
  A.COSTS = [
    C('labor', '👤', '기사 급여', '는', 'people'), C('fixed', '🛡️', '버스 고정비', '는', 'bus', '보험료 · 할부금 · 버스마다 매달 나가는 돈'),
    C('fuel', '⛽', '주유', '는', 'run'), C('adblue', '💧', '요소수', '는', 'run'), C('toll', '🛣️', '통행료·주차', '는', 'run', '예: 영동고속도로'), C('repair', '🔧', '정비·수리', '는', 'run', '예: 브레이크 패드, 엔진오일'), C('tire', '⚙️', '타이어', '는', 'run'),
    C('wash', '🧽', '세차·청소', '는', 'run'), C('inspect', '📋', '검사·등록', '은', 'run', '예: 정기검사, 번호판'), C('meal', '🍚', '기사 식비·숙박', '은', 'run', '예: 1박 2일 기사 숙박'), C('fine', '⚠️', '사고·과태료', '는', 'run', '예: 자기부담금, 주차 과태료'), C('etc', '🧾', '기타 운행 비용', '은', 'run'),
    C('co_staff', '👥', '사무실·정비 직원 급여', '는', 'co', '기사 급여는 여기에 넣지 않습니다'), C('co_ins', '🩺', '4대보험·퇴직금', '은', 'co', '회사가 내는 금액'), C('co_rent', '🏢', '차고지·사무실 임대료', '는', 'co'), C('co_util', '💡', '전기·수도·통신비', '는', 'co', '예: 인터넷, 전화, 관제 단말기'), C('co_tax', '🏛️', '세금·공과금', '은', 'co', '예: 재산세, 환경개선부담금'),
    C('co_loan', '🏦', '대출 이자', '는', 'co', '버스 할부금은 여기에 넣지 않습니다'), C('co_fee', '💳', '카드·은행 수수료', '는', 'co'), C('co_trip', '🧳', '여행상품 경비', '는', 'co', '예: 숙박, 식사, 입장료, KTX'), C('co_ad', '📣', '광고·홈페이지', '는', 'co'), C('co_pro', '📑', '세무·협회비', '는', 'co', '예: 세무 기장료, 조합비'),
    C('co_office', '🖨️', '사무용품·소모품', '은', 'co'), C('co_welfare', '🎁', '식대·접대·복리후생', '은', 'co'), C('co_etc', '🧾', '기타 회사 비용', '은', 'co'),
    { ...C('co_none', '❓', '분류 전 카드 사용', '은', 'co'), auto: true },   // 법인카드 엑셀에서 항목을 못 정한 결제만 (직접 입력 불가)
  ];
  A.COST_GROUPS = [['people', '기사 급여'], ['bus', '버스 고정비'], ['run', '버스 운행 비용'], ['co', '회사 공통 비용']];
  const of = k => A.COSTS.find(c => c.k === k), pad = n => String(n).padStart(2, '0'), digits = v => String(v ?? '').replace(/\D/g, ''), won = n => Number(n || 0).toLocaleString('ko-KR');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const endOf = ym => { const [y, m] = ym.split('-').map(Number); return `${ym}-${pad(new Date(y, m, 0).getDate())}`; };
  const changed = () => document.dispatchEvent(new CustomEvent('admin:cost'));

  let demo = null;
  const demoRows = () => { const s = `${+today().slice(0, 4) - 1}-01-01`; return [['co_staff', 2600000, 'monthly', '배차 담당 1명'], ['co_ins', 900000, 'monthly', ''], ['co_rent', 1500000, 'monthly', '차고지'], ['co_util', 180000, 'monthly', ''], ['co_pro', 1200000, 'yearly', '조합비']].map(([kind, amount, cycle, memo], i) => ({ id: 'c' + i, kind, amount, cycle, memo, start_on: s, end_on: null })).concat({ id: 'c9', kind: 'co_office', amount: 86000, cycle: 'once', start_on: today().slice(0, 8) + '05', end_on: null, memo: '프린터 토너' }); };
  A.loadCompanyCosts = async () => {
    if (DEMO) return (demo = demo || demoRows()).slice();
    const { data, error } = await sb.from('company_costs').select('*').order('start_on', { ascending: false });
    if (error) throw error;
    return data || [];
  };
  A.cycleText = c => (c.cycle === 'once' ? `${+c.start_on.slice(0, 4)}. ${+c.start_on.slice(5, 7)}. ${+c.start_on.slice(8)}. 한 번` : `${c.cycle === 'yearly' ? '1년 금액' : '매달'} · ${+c.start_on.slice(0, 4)}년 ${+c.start_on.slice(5, 7)}월부터${c.end_on ? ` ${+c.end_on.slice(0, 4)}년 ${+c.end_on.slice(5, 7)}월까지` : ''}`);

  // ---------- 입력 창 ----------
  document.body.insertAdjacentHTML('beforeend', `<aside class="drawer editor dp-editor" id="coEditor" hidden aria-label="비용 넣기"><div class="drawer-bg" data-coclose></div>
    <form class="drawer-panel" id="coForm" role="dialog" aria-modal="true" aria-labelledby="coTitle" novalidate autocomplete="off">
      <header><div><small>비용·이익</small><h2 id="coTitle"></h2></div><button type="button" class="d-close" data-coclose aria-label="닫기">✕</button></header>
      <div class="d-body" id="coBody"></div>
      <footer class="e-foot"><button type="button" class="a-btn dp-big" data-coclose>취소</button><button type="submit" class="btn btn-primary dp-save" id="coSave">저장</button></footer>
    </form></aside>`);
  let edit = null, kind = null, cycle = 'monthly', keep = null;   // keep: 항목을 바꾸는 동안 적어 둔 금액·날짜
  const chips = grp => `<div class="dp-chips co-kinds">${A.COSTS.filter(c => c.grp === grp && !c.auto).map(c => `<button type="button" class="dp-chip${kind === c.k ? ' on' : ''}" data-ck="${c.k}">${c.icon} ${c.name}</button>`).join('')}</div>`;
  function draw(v = {}) {
    $('coTitle').textContent = edit ? '비용 고치기' : '비용 넣기'; $('coSave').hidden = !kind;
    const c = kind && of(kind), once = cycle === 'once', ym = (v.start_on || today()).slice(0, 7);
    $('coBody').innerHTML = `<fieldset class="dp-set"><legend>① 회사 공통 비용</legend>${kind ? `<div class="co-now"><b>${c.icon} ${c.name}</b><button type="button" class="a-btn" data-cback>다른 항목 고르기</button></div>` : chips('co')}</fieldset>
      ${edit || kind ? '' : `<fieldset class="dp-set"><legend>또는 버스마다 드는 비용</legend><p class="a-sub">누르면 운행일지 입력 창이 열립니다.</p>${chips('run')}</fieldset>
      <fieldset class="dp-set"><legend>기사 급여 · 버스 보험료 · 할부금</legend><p class="a-sub">차량·기사 화면에 한 번만 넣으면 매달 자동으로 계산됩니다.</p><div><button type="button" class="a-btn dp-big" data-cogo>🔑 차량·기사로 가기</button></div></fieldset>`}
      ${kind ? `<fieldset class="dp-set"><legend>② 얼마나 자주 나가나요?</legend><div class="dp-chips co-cy">${[['monthly', '매달'], ['yearly', '1년에 한 번'], ['once', '이번만']].map(([k, n]) => `<button type="button" class="dp-chip${cycle === k ? ' on' : ''}" data-cy="${k}">${n}</button>`).join('')}</div>${cycle === 'yearly' ? '<p class="a-sub">1년 금액을 넣으면 12달로 나눠 계산합니다.</p>' : ''}</fieldset>
      <fieldset class="dp-set"><legend>③ 금액 · 날짜</legend>${c.eg ? `<p class="a-sub">${c.eg}</p>` : ''}
        <label>${cycle === 'monthly' ? '한 달 금액' : cycle === 'yearly' ? '1년 금액' : '금액'} (원)<input id="co_amount" value="${v.amount ? won(v.amount) : ''}" inputmode="numeric" placeholder="예: 1,500,000" /></label>
        ${once ? `<label>날짜<input type="date" id="co_start" value="${esc(v.start_on || today())}" /></label>` : `<div class="dp-two"><label>언제부터<input type="month" id="co_start" value="${esc(ym)}" /></label><label>언제까지 <small>(계속이면 비워 두세요)</small><input type="month" id="co_end" value="${esc((v.end_on || '').slice(0, 7))}" /></label></div><p class="a-sub">금액이 바뀌면 이 줄에 끝나는 달을 넣고, 바뀐 금액을 새로 넣어 주세요. 그래야 지난달 이익이 그대로 남습니다.</p>`}
        <label>메모 <small>(선택)</small><input id="co_memo" value="${esc(v.memo || '')}" /></label></fieldset>` : ''}
      ${edit ? '<button type="button" class="d-delete" id="coDelete">이 비용 삭제</button>' : ''}`;
  }
  const read = () => ({ amount: Number(digits(($('co_amount') || {}).value)) || 0, memo: (($('co_memo') || {}).value || '').trim(), start_on: ($('co_start') || {}).value ? ($('co_start').value.length === 7 ? $('co_start').value + '-01' : $('co_start').value) : '', end_on: ($('co_end') || {}).value ? endOf($('co_end').value) : null });
  A.openCost = (row, k) => { keep = null; edit = row || null; kind = row ? row.kind : k || null; cycle = row ? row.cycle : 'monthly'; draw(row || {}); $('coEditor').hidden = false; document.body.style.overflow = 'hidden'; };
  const close = () => { $('coEditor').hidden = true; document.body.style.overflow = ''; edit = null; };
  $('coEditor').addEventListener('click', async e => {
    const q = s => e.target.closest(s); let b;
    if (q('[data-coclose]')) return close();
    if (q('[data-cback]')) { keep = read(); kind = null; return draw(keep); }
    if (q('[data-cogo]')) { close(); return A.openTab('garage'); }
    if ((b = q('[data-ck]'))) { if (of(b.dataset.ck).grp === 'run') { close(); return A.openLog(b.dataset.ck); } const v = keep || read(); keep = null; kind = b.dataset.ck; return draw(v); }
    if ((b = q('[data-cy]'))) { const v = read(); cycle = b.dataset.cy; return draw(v); }
    if (q('#coDelete') && edit && confirm('이 비용을 삭제할까요? 지난달 이익 계산에서도 빠집니다.')) {
      if (DEMO) demo = demo.filter(c => c.id !== edit.id); else { const { error } = await sb.from('company_costs').delete().eq('id', edit.id); if (error) return toast('삭제하지 못했습니다: ' + error.message); }
      close(); changed(); toast('삭제했습니다.');
    }
  });
  $('coBody').addEventListener('change', e => { if (e.target.id === 'co_amount') { const n = digits(e.target.value); e.target.value = n ? won(n) : ''; } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('coEditor').hidden) close(); });
  $('coForm').addEventListener('submit', async e => {
    e.preventDefault(); if (!kind) return toast('비용 종류를 골라 주세요.');
    const v = read(); if (!v.amount) return toast('금액을 입력해 주세요.'); if (!v.start_on) return toast('날짜를 넣어 주세요.');
    if (cycle === 'once') v.end_on = null; if (v.end_on && v.end_on < v.start_on) return toast('끝나는 달이 시작하는 달보다 빠릅니다.');
    const rec = { kind, cycle, amount: v.amount, start_on: v.start_on, end_on: v.end_on, memo: v.memo || null };
    if (DEMO) { demo = demo || demoRows(); if (edit) Object.assign(demo.find(c => c.id === edit.id), rec); else demo.unshift({ id: 'c' + Date.now(), ...rec }); }
    else { const { error } = edit ? await sb.from('company_costs').update(rec).eq('id', edit.id) : await sb.from('company_costs').insert(rec); if (error) return toast('저장하지 못했습니다: ' + error.message); }
    close(); changed(); toast('저장했습니다.');
  });
})();
