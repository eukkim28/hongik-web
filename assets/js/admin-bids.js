// 홍익관광복지재단 관리자 — 오늘 할 일 › 입찰 공고 (나라장터 용역 중 전세버스·휠체어 리프트 버스 관련, 서울·경기·인천 먼저)
// 서버 함수 g2b-bids가 조달청 공개 자료를 받아 g2b_bids 표에 넣고 첨부파일에서 연식·실적 조건 문장을 뽑음. 투찰은 나라장터에서 직접
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const COLS = 'bid_no,ord,title,agency,demand,price,close_at,method,url,tel,regions,area,city_only,wheel,cancelled,conds,cond_state,pick,calc';
  const SITE = 'https://www.data.go.kr/data/15129394/openapi.do';
  const OURS = /고양|마포/;   // 우리 사업자 주소(경기 고양시·서울 마포구): 이 시·구로 좁힌 공고는 노란색으로 표시하지 않음
  const ERR = { 30: '인증키가 아직 등록되지 않았습니다. 발급 직후라면 한두 시간 뒤에 다시 눌러 주세요. 계속되면 인증키를 다시 넣어 주세요.', 31: '인증키 사용 기간이 끝났습니다. 공공데이터포털에서 연장해 주세요.', 20: '활용신청이 아직 승인되지 않았습니다. 공공데이터포털에서 신청 상태를 확인해 주세요.', 23: '나라장터에 요청이 한꺼번에 몰렸습니다. 1분 뒤에 새로고침을 눌러 주세요.', 22: '오늘 조회할 수 있는 횟수를 다 썼습니다. 내일 다시 나옵니다.' };
  let state = 'idle', rows = [], note = '', at = 0, busy = null, reading = false, far = false, skip = false, keyForm = false, more = new Set();
  // 참가 가능 여부는 본점(고양시) 기준. 버스 대수는 운행 중인 우리 차량과 비교
  const ELSE = /충청|충북|충남|대전|세종|강원|전라|전북|전남|광주광역|경상|경북|경남|대구|부산|울산|제주/, OFF = /솔루션|단말기|블랙박스|키오스크|모니터링/;
  let fleet = [];
  const org = r => `${r.agency || ''} ${r.demand || ''} ${r.title}`, homes = r => r.regions.filter(x => /서울|경기|인천|전국/.test(x));
  const seoulOnly = r => r.regions.length > 0 && r.regions.every(x => /^서울/.test(x));   // 본점이 고양시라 못 들어갈 수 있음
  const shut = r => r.city_only && !r.regions.some(x => OURS.test(x));   // 다른 시·군 업체만
  const isNear = r => { const o = org(r), cut = o.replace(/경기(대회|장)/g, ''); if (/인천/.test(o)) return true; return r.area === 'near' && !(cut !== o && ELSE.test(cut) && !/서울|경기/.test(cut) && !homes(r).length); };   // '경기대회'를 경기도로 읽지 않게
  /** 공고가 요구하는 대수가 우리 버스보다 많으면 그 대수, 아니면 0. 리프트 버스는 좌석을 다시 달 수 있어 어느 크기든 될 수 있다고 봄 */
  const lack = A.bidLack = (r, cars = fleet) => {
    if (!cars.length) return 0; let worst = 0;
    const chk = (n, lo, hi) => { const have = cars.filter(v => hi ? v.cap >= lo - 1 && v.cap <= hi + 1 : v.lift || v.cap >= lo).length; if (n > have && n < 500) worst = Math.max(worst, n); };
    for (const t of [r.title, ...(r.conds || []).map(c => c.t)]) {
      let s = t.replace(/(\d+) ?인승? ?[~\-–∼] ?(\d+) ?인승[^\d]{0,20}(\d+) ?대(?!당)/g, (_, a, b, n) => { chk(+n, +a, +b); return ' '; });
      s = s.replace(/(\d+) ?인승(?:[^\d]|\(\d+석[^)]*\)){0,24}?(\d+) ?대(?!당)/g, (_, a, n) => { chk(+n, +a); return ' '; });
      s.replace(/(대형)?(?:버스|차량)[^\d]{0,12}(\d+) ?대 ?이상/g, (_, big, n) => { chk(+n, big ? 45 : 0); return ' '; });
    }
    return worst;
  };
  const tell = () => document.dispatchEvent(new Event('admin:bids'));
  const live = r => !r.cancelled && r.close_at && new Date(r.close_at) > new Date();
  const p2 = n => String(n).padStart(2, '0');
  const when = s => { const d = new Date(s); return `${d.getMonth() + 1}/${d.getDate()} (${'일월화수목금토'[d.getDay()]}) ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const dday = s => { const a = new Date(s), b = new Date(); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0); const n = Math.round((a - b) / 864e5); return n <= 0 ? '<b class="bad">오늘 마감</b>' : n <= 3 ? `<b class="bad">D-${n}</b>` : `<b>D-${n}</b>`; };
  const money = n => { n = Number(n || 0); if (!n) return '금액 미기재'; const e = Math.floor(n / 1e8), m = Math.round((n % 1e8) / 1e4); return (e ? `${e.toLocaleString('ko-KR')}억 ` : '') + (m || !e ? `${m.toLocaleString('ko-KR')}만` : '').trim() + '원'; };
  const short = r => r.replace('특별시', '').replace('광역시', '').replace('특별자치시', '').replace(/^경기도$/, '경기').replace(/^(경기도|서울) /, '');
  const area = r => r.regions.includes('확인 필요') ? '지역 제한 확인 필요' : !r.regions.length || r.regions.some(x => /전국/.test(x)) ? '전국 업체 가능' : `${r.regions.slice(0, 3).map(short).join('·')}${r.regions.length > 3 ? ` 외 ${r.regions.length - 3}곳` : ''} 업체만`;
  async function call(body) {
    const { data, error } = await sb.functions.invoke('g2b-bids', { body });
    if (error) throw error; return data;
  }
  async function pull() { const { data, error } = await sb.from('g2b_bids').select(COLS).gte('close_at', new Date().toISOString()).order('close_at'); if (error) throw error; rows = data; }
  async function load(force) {
    if (DEMO) { if (state !== 'ok') { rows = demo(); fleet = [...Array(6).fill({ cap: 45 }), ...Array(5).fill({ cap: 30, lift: true }), { cap: 30 }, { cap: 25 }, { cap: 21 }]; state = 'ok'; } at = Date.now(); return; }
    const st = await sb.rpc('admin_g2b_status'); if (st.error) throw st.error;
    if (!st.data.has_key) { state = 'key'; return; }
    if (!fleet.length) { const v = await sb.from('company_vehicles').select('vtype,seats,capacity').eq('active', true); if (!v.error) fleet = v.data.map(x => ({ cap: x.capacity || (x.seats || 0) + 1, lift: x.vtype === '리프트' })); }
    await pull(); if (rows.length) { state = 'ok'; tell(); }
    const r = await call({ action: 'fetch', force: !!force }); note = '';
    if (r.error === 'api') note = ERR[+r.code] || '나라장터 자료를 받지 못했습니다. 잠시 후 다시 눌러 주세요.';
    else if (r.error) throw new Error(r.error);
    else if (r.code) note = '일부 공고를 받지 못했습니다. 잠시 후 다시 눌러 주세요.';
    if (!r.skipped) await pull();
    state = 'ok'; at = Date.now(); read();
  }
  async function read() {   // 첨부파일 조건은 몇 건씩 뒤에서 읽어 채움
    if (reading || DEMO) return; reading = true;
    try { for (let i = 0; i < 25; i++) { if (!rows.some(r => r.cond_state === 'wait' && live(r))) break; const r = await call({ action: 'read' }); await pull(); tell(); if (r.error || !r.left) break; } } catch (e) { console.warn('bids read', e); }
    reading = false; tell();
  }
  A.loadBids = force => {
    if (busy || (!force && state === 'ok' && Date.now() - at < 10 * 60 * 1000)) return busy;
    if (state !== 'ok' && state !== 'key') state = 'load';
    busy = load(force).catch(e => { console.warn('bids', e); if (state === 'ok') toast('입찰 공고를 새로 불러오지 못했습니다.'); else state = 'err'; }).finally(() => { busy = null; tell(); });
    tell(); return busy;
  };
  const cond = r => {
    if (r.cond_state === 'wait') return '<small class="bd-c">공고문에서 연식·실적 조건을 읽는 중입니다…</small>';
    if (r.cond_state === 'fail') return '<small class="bd-c">첨부파일을 읽지 못했습니다. 조건은 공고문에서 확인해 주세요.</small>';
    if (!r.conds.length) return '<small class="bd-c">공고문에서 연식·실적 조건을 찾지 못했습니다.</small>';
    const all = more.has(r.bid_no), list = all ? r.conds : r.conds.slice(0, 2);
    return `<span class="bd-cs">${list.map(c => `<span><b>${esc(c.k)}</b>${esc(c.t)}</span>`).join('')}</span>${r.conds.length > 2 ? `<button type="button" class="bd-more" data-bmore="${esc(r.bid_no)}">${all ? '접기' : `조건 ${r.conds.length - 2}개 더 보기`}</button>` : ''}`;
  };
  const line = r => `<div class="td-row td-mail td-bid${r.pick === 'like' ? ' like' : ''}${r.pick === 'skip' ? ' off' : ''}"><span class="td-l">${dday(r.close_at)}</span><span class="td-m"><b>${esc(r.title)}</b><span class="bd-tags">${r.pick === 'like' ? '<i class="on">⭐ 관심</i>' : ''}${r.wheel ? '<i class="wh">♿ 장애인 차량</i>' : ''}<i${shut(r) || seoulOnly(r) || r.regions.includes('확인 필요') ? ' class="am"' : ''}>${esc(area(r))}${seoulOnly(r) ? ' · 본점 확인 필요' : ''}</i>${lack(r) ? `<i class="am">대수 부족 · ${lack(r)}대 필요</i>` : ''}${r.calc && r.calc.bid ? `<i class="on">💰 쓸 금액 ${Number(r.calc.bid).toLocaleString('ko-KR')}원</i>` : ''}</span>
      <small class="bd-i">${esc(r.demand || r.agency || '')} · <b>${money(r.price)}</b> · ${when(r.close_at)} 마감</small>${cond(r)}</span>
      <span class="td-r">${/^https:\/\//.test(r.url || '') ? `<a class="a-btn td-re" href="${esc(r.url)}" target="_blank" rel="noopener">공고 보기</a>` : ''}${r.pick === 'skip' ? `<button type="button" class="a-btn" data-bpick="${esc(r.bid_no)}">되돌리기</button>` : `<span class="bd-two"><button type="button" class="a-btn" data-bpick="${esc(r.bid_no)}" data-v="${r.pick === 'like' ? '' : 'like'}">${r.pick === 'like' ? '관심 풀기' : '관심'}</button><button type="button" class="a-btn" data-bpick="${esc(r.bid_no)}" data-v="skip">안 함</button></span>${r.pick === 'like' ? `<button type="button" class="a-btn bc-open" data-bcalc="${esc(r.bid_no)}">💰 얼마 쓸지 계산</button>` : ''}`}</span></div>`;
  const form = () => `<form class="bd-key" id="bdKey" autocomplete="off"><p>나라장터 공고를 받아 오려면 <b>무료 인증키</b>가 한 번 필요합니다. 나라장터 로그인은 필요 없습니다.</p><ol><li><a href="${SITE}" target="_blank" rel="noopener">공공데이터포털 신청 화면</a>을 열고 로그인합니다.</li><li><b>활용신청</b>을 누릅니다. 바로 자동 승인됩니다.</li><li>마이페이지에 나온 <b>인증키</b>를 복사해 아래에 붙여넣고 저장합니다.</li></ol><label>인증키<input type="password" id="bdKeyIn" autocomplete="new-password" spellcheck="false"></label><button type="submit" class="a-btn">저장하고 공고 불러오기</button></form>`;
  A.bidSec = () => {
    const all = rows.filter(r => live(r) && (r.pick === 'like' || !OFF.test(r.title))), ok = all.filter(r => r.pick || !shut(r)), cut = all.length - ok.length, rank = r => (r.pick === 'like' ? 0 : 1), sort = (a, b) => rank(a) - rank(b) || a.close_at.localeCompare(b.close_at);
    const near = ok.filter(r => r.pick !== 'skip' && (isNear(r) || r.pick === 'like')).sort(sort), etc = ok.filter(r => !r.pick && !isNear(r)).sort(sort), no = ok.filter(r => r.pick === 'skip').sort(sort);
    const again = `<button type="button" class="a-btn" data-bload${busy ? ' disabled' : ''}>${busy ? '불러오는 중…' : '↻ 새로고침'}</button>`;
    const html = state === 'key' ? form()
      : state === 'err' ? `<p class="td-none">입찰 공고를 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.</p><div class="td-mfoot">${again}</div>`
      : state !== 'ok' ? '<p class="td-none">나라장터 공고를 불러오는 중입니다. 처음에는 1분쯤 걸릴 수 있습니다…</p>'
      : `${note ? `<p class="bd-note">${esc(note)}</p>` : ''}${near.length ? `<div class="td-list">${near.map(line).join('')}</div>` : '<p class="td-none">지금 서울·경기·인천에 맞는 공고가 없습니다.</p>'}<div class="td-mfoot">${again}${etc.length ? `<button type="button" class="a-btn" data-bfar>${far ? '다른 지역 공고 접기' : `다른 지역·전국 가능 공고 ${etc.length}건 보기`}</button>` : ''}${no.length ? `<button type="button" class="a-btn" data-bskip>${skip ? '안 함 접기' : `안 함 ${no.length}건 보기`}</button>` : ''}<button type="button" class="a-btn" data-bkey>인증키 바꾸기</button></div>${keyForm ? form() : ''}${far && etc.length ? `<h3 class="td-h3">다른 지역·전국 가능 공고</h3><div class="td-list">${etc.map(line).join('')}</div>` : ''}${skip && no.length ? `<h3 class="td-h3">안 함으로 넘긴 공고</h3><div class="td-list">${no.map(line).join('')}</div>` : ''}${cut ? `<p class="td-none">여주시, 평택시처럼 다른 시·군 업체만 참가할 수 있는 공고 ${cut}건은 뺐습니다.</p>` : ''}<p class="td-none"><b>관심</b>을 누르면 <b>얼마 쓸지 계산</b> 버튼이 생깁니다. 나라장터 용역 공고 중 전세버스·통근버스·셔틀·수송·장애인 차량 공고입니다. 마감된 공고는 저절로 빠집니다. 조건은 첨부파일에서 자동으로 찾은 문장이라 빠진 내용이 있을 수 있으니, 투찰 전에 공고문을 꼭 확인해 주세요. 학교장터(S2B)에만 올라온 공고는 나오지 않습니다.</p>`;
    return { id: 'bids', icon: '🏛️', title: '입찰 공고', n: state === 'ok' ? near.length : 0, badge: state === 'ok' ? '' : state === 'key' ? '설정' : state === 'err' ? '!' : '…', unit: '건', sub: '나라장터 · 서울·경기·인천', html };
  };
  const panel = document.getElementById('tdPanel');
  panel.addEventListener('click', async e => {
    const b = e.target.closest('[data-bload], [data-bfar], [data-bskip], [data-bkey], [data-bmore], [data-bpick], [data-bcalc]'); if (!b) return;
    const d = b.dataset;
    if (d.bcalc !== undefined) { const x = rows.find(q => q.bid_no === d.bcalc); return void (x && A.openBidCalc && A.openBidCalc(x, b)); }
    if (d.bload !== undefined) return void A.loadBids(true);
    if (d.bfar !== undefined) { far = !far; return tell(); }
    if (d.bskip !== undefined) { skip = !skip; return tell(); }
    if (d.bkey !== undefined) { keyForm = !keyForm; return tell(); }
    if (d.bmore !== undefined) { more.has(d.bmore) ? more.delete(d.bmore) : more.add(d.bmore); return tell(); }
    const r = rows.find(x => x.bid_no === d.bpick), v = d.v || null; if (!r) return;
    b.disabled = true;
    if (!DEMO) { const { error } = await sb.from('g2b_bids').update({ pick: v }).eq('bid_no', r.bid_no); if (error) { b.disabled = false; return toast('저장하지 못했습니다: ' + error.message); } }
    r.pick = v; toast(v === 'like' ? '관심 공고로 올렸습니다. 얼마 쓸지 계산할 수 있습니다.' : v === 'skip' ? '안 함으로 넘겼습니다.' : '되돌렸습니다.'); tell();
  });
  panel.addEventListener('submit', async e => {
    if (e.target.id !== 'bdKey') return; e.preventDefault();
    const inp = document.getElementById('bdKeyIn'), btn = e.target.querySelector('button'), v = inp.value.trim();
    if (!/^[A-Za-z0-9+/=%_-]{40,200}$/.test(v)) return toast('인증키가 맞지 않습니다. 긴 글자를 처음부터 끝까지 복사해 주세요.');
    if (DEMO) return toast('예시 화면에서는 저장하지 않습니다.');
    btn.disabled = true; const { error } = await sb.rpc('admin_set_g2b_key', { p_key: v }); btn.disabled = false; inp.value = '';
    if (error) return toast('저장하지 못했습니다: ' + error.message);
    keyForm = false; state = 'idle'; toast('저장했습니다. 공고를 불러옵니다.'); A.loadBids(true);
  });
  function demo() {
    const D = (n, h = 10) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
    const x = (bid_no, title, demand, price, close_at, regions, o = {}) => ({ bid_no, ord: '000', title, agency: demand, demand, price, close_at, regions, area: 'near', city_only: false, wheel: false, cancelled: false, conds: [], cond_state: 'ok', pick: null, url: 'https://www.g2b.go.kr/', ...o });
    return [
      x('DEMO1', '(예시) 2027년 직원 통근버스 임차 용역', '(예시) 경기 ○○공사', 184000000, D(2), ['경기도'], { conds: [{ k: '연식', t: '차량은 최초 등록 후 5년 이내의 차량으로 투입하여야 함' }, { k: '실적', t: '최근 3년 이내 단일 계약 1억원 이상 전세버스 운행 실적이 있는 업체' }, { k: '차량', t: '44인승 이상 버스 3대' }] }),
      x('DEMO2', '(예시) 장애인복지관 휠체어 리프트 버스 임차 용역', '(예시) 서울 ○○복지관', 38500000, D(6, 14), ['서울특별시', '경기도'], { wheel: true, conds: [{ k: '휠체어', t: '휠체어 3대 이상을 고정할 수 있는 리프트 차량이어야 함' }, { k: '연식', t: '차령 9년 미만 차량' }] }),
      x('DEMO3', '(예시) 현장체험학습 전세버스 임차', '(예시) 안성 ○○초등학교', 12600000, D(9), ['경기도 안성시'], { city_only: true, cond_state: 'wait' }),
      x('DEMO4', '(예시) 선수단 수송 버스 임차 용역', '(예시) 강원 ○○체육회', 73000000, D(5), [], { area: 'far', cond_state: 'fail' }),
      x('DEMO5', '(예시) 셔틀버스 운행 용역', '(예시) 고양 ○○축제', 0, D(0, 23), ['경기도'], { cond_state: 'none' })];
  }
})();
