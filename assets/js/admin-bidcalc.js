// 홍익관광복지재단 관리자 — 입찰 공고 › 얼마 쓸지 계산
// 기초금액·예비가격 범위·낙찰하한율은 서버 함수 g2b-price가 나라장터에서 읽음. 예정가격은 예비가격 15개 중 4개를 추첨해 평균 내므로 확률로만 보여 줌
(function () {
  const A = window.HADMIN; if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const won = n => `${Math.round(n).toLocaleString('ko-KR')}원`, com = n => (n || n === 0 ? Number(n).toLocaleString('ko-KR') : ''), val = s => { const n = Number(String(s || '').replace(/[^\d.]/g, '')); return n > 0 ? n : null; };
  /** 예정가격 ÷ 기초금액이 나올 수 있는 값들(작은 순). 같은 범위면 늘 같은 결과 */
  const memo = {};
  function spread(lo, hi) {
    const key = lo + '/' + hi; if (memo[key]) return memo[key];
    let s = 20270101; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, w = (hi - lo) / 15, out = [];
    for (let n = 0; n < 10000; n++) { const left = Array.from({ length: 15 }, (_, i) => i); let sum = 0; for (let k = 0; k < 4; k++) { const i = left.splice(Math.floor(rnd() * left.length), 1)[0]; sum += lo + w * (i + rnd()); } out.push(1 + sum / 400, 1 + (lo + hi - sum / 4) / 100); }   // 뒤집은 값도 함께 넣어 한쪽으로 치우치지 않게
    return (memo[key] = out.sort((a, b) => a - b));
  }
  const M = A.bidMath = {
    spread,
    /** 공고 방식: floor=하한선 바로 위가 이김, low=하한선 없이 제일 낮은 금액, talk=제안서 점수가 큼 */
    kind: m => /협상/.test(m || '') ? 'talk' : /최저가/.test(m || '') && !/제한적최저가/.test(m) ? 'low' : 'floor',
    /** 하한선을 넘을 확률이 p가 되는 금액(10원 단위 올림) */
    bidAt: (base, rate, lo, hi, p) => { const d = spread(lo, hi); return Math.ceil(base * d[Math.min(d.length - 1, Math.floor(p * d.length))] * rate / 100 / 10 - 1e-9) * 10; },
    /** 이 금액이 하한선 이상일 확률 */
    pass: (bid, base, rate, lo, hi) => { const d = spread(lo, hi), x = bid / (base * rate / 100); let a = 0, b = d.length; while (a < b) { const m = (a + b) >> 1; if (d[m] <= x + 1e-12) a = m + 1; else b = m; } return a / d.length; },
    /** 이 금액이 예정가격 이하일 확률 */
    under: (bid, base, lo, hi) => { const d = spread(lo, hi), x = bid / base; let a = 0, b = d.length; while (a < b) { const m = (a + b) >> 1; if (d[m] < x - 1e-12) a = m + 1; else b = m; } return 1 - a / d.length; },
  };
  let r = null, c = {}, info = '', back = null, auto = false, fixed = false;   // fixed = 낙찰하한율을 나라장터에서 받아 고정으로 보여 줌
  // auto = 내가 쓸 금액을 아직 직접 고르지 않음
  const w = document.createElement('div'); w.className = 'cf-view bc-view'; w.hidden = true; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', '입찰 금액 계산'); document.body.append(w);
  const $ = id => document.getElementById(id);
  const pc = p => p > .995 ? '거의 100%' : p < .005 ? '거의 0%' : `약 ${Math.round(p * 100)}%`;
  const left = bid => !c.cost ? '' : bid >= c.cost ? `<em class="ok">${won(bid - c.cost)} 남음 (${((bid - c.cost) / bid * 100).toFixed(1)}%)</em>` : `<em class="no">${won(c.cost - bid)} 손해</em>`;
  const ready = () => c.base && (M.kind(r.method) !== 'floor' || c.rate), at = p => Math.ceil(c.base * p / 100 / 10 - 1e-6) * 10, pct = () => c.bid / c.base * 100;
  /** % 막대의 양 끝: 하한선이 있으면 탈락선이 생길 수 있는 구간 앞뒤 1%, 없으면 60%부터 예정가격 위 끝까지 */
  const ends = () => { const lo = c.lo ?? -3, hi = c.hi ?? 3; return M.kind(r.method) === 'floor' ? [c.rate * (1 + lo / 100) - 1, c.rate * (1 + hi / 100) + 1] : [60, 100 + hi]; };
  function sync(from) {   // 금액 ↔ % ↔ 막대를 같은 값으로
    const on = !!ready(), box = $('bcAdj'); box.classList.toggle('off', !on); box.querySelectorAll('input[id="bcPct"],input[type="range"],button').forEach(x => { x.disabled = !on; });
    if (on && auto) c.bid = M.kind(r.method) === 'floor' ? M.bidAt(c.base, c.rate, c.lo ?? -3, c.hi ?? 3, .5) : c.cost ? Math.ceil(c.cost / .95 / 10) * 10 : null;
    if (from !== 'bid') $('bcBid').value = com(c.bid);
    const fl = M.kind(r.method) === 'floor', gap = on && fl && c.bid ? pct() - c.rate : null;
    $('bcRt').innerHTML = `<span>낙찰하한율</span><b>${fl ? (c.rate ? c.rate + '%' : '확인 필요') : '없음'}</b><small>${gap == null ? (fl ? '이 비율보다 낮으면 탈락합니다' : '공고에 하한율이 없습니다') : Math.abs(gap) < .0005 ? '우리가 하한율과 같습니다' : `우리가 <b class="${gap < 0 ? 'no' : 'ok'}">${Math.abs(gap).toFixed(3)}%p ${gap < 0 ? '낮음' : '높음'}</b>`}</small>`;
    if (!on) return;
    const [a, b] = ends(), sl = $('bcSl'); sl.min = a.toFixed(2); sl.max = b.toFixed(2);
    if (from !== 'sl') sl.value = c.bid ? pct() : (a + b) / 2;
    if (from !== 'pct') $('bcPct').value = c.bid ? pct().toFixed(3) : '';
    sl.setAttribute('aria-valuetext', c.bid ? `${pct().toFixed(2)}%, ${won(c.bid)}` : '');
    $('bcEnds').innerHTML = `<span>${a.toFixed(1)}%</span><span>${b.toFixed(1)}%</span>`;
  }
  function result(from) {
    sync(from);
    const k = M.kind(r.method), lo = c.lo ?? -3, hi = c.hi ?? 3, base = c.base; let h = '';
    if (!base) h = '<p class="bc-tip">기초금액을 넣으면 계산됩니다. 공고문이나 나라장터 공고 화면에 있습니다.</p>';
    else if (k === 'floor' && !c.rate) h = '<p class="bc-tip">낙찰하한율을 넣으면 계산됩니다. 공고문에서 <b>낙찰하한율</b>을 찾아 넣어 주세요.</p>';
    else if (k === 'floor') {
      const row = (t, p, s, on) => { const b = M.bidAt(base, c.rate, lo, hi, p); return `<button type="button" class="bc-row${(c.bid ? c.bid === b : on) ? ' on' : ''}" data-bcbid="${b}"><span><b>${t}</b><small>${s}</small></span><span><strong>${won(b)}</strong>${left(b)}</span></button>`; };
      h = `<h3>쓸 만한 금액</h3><p>이 공고는 <b>탈락선 바로 위에서 가장 낮게 쓴 회사</b>가 유리합니다. 누르면 위 칸에 들어갑니다.</p>
        ${row('낮게', .3, '탈락선을 넘을 확률 약 30%. 탈락 위험이 큽니다')}${row('가운데', .5, '탈락선을 넘을 확률 약 50%', 1)}${row('조금 높게', .7, '탈락선을 넘을 확률 약 70%. 더 낮은 회사에 질 수 있습니다')}
        <p class="bc-sm">탈락선은 추첨 결과에 따라 <b>${won(base * (1 + lo / 100) * c.rate / 100)} ~ ${won(base * (1 + hi / 100) * c.rate / 100)}</b> 사이에서 정해집니다.${/적격심사/.test(r.method || '') ? ' 금액이 맞아도 실적·신용 점수까지 합격점을 넘어야 합니다.' : ''}</p>`;
    } else {
      const cap = Math.floor(base * spread(lo, hi)[Math.floor(.1 * 20000)] / 10) * 10, row = (t, m) => { const b = Math.ceil(c.cost / (1 - m) / 10) * 10; return `<button type="button" class="bc-row${c.bid === b ? ' on' : ''}" data-bcbid="${b}"><span><b>${t}</b><small>기초금액의 ${(b / base * 100).toFixed(1)}%</small></span><span><strong>${won(b)}</strong>${left(b)}</span></button>`; };
      h = `<h3>쓸 만한 금액</h3><p>${k === 'low' ? '이 공고는 <b>탈락선 없이 가장 낮게 쓴 회사</b>가 이깁니다. 우리 원가가 기준입니다.' : '이 공고는 <b>제안서 점수와 가격 점수를 합쳐</b> 정합니다. 가격 점수 계산식은 공고문을 봐 주세요.'}</p>${c.cost ? row('이윤 3%', .03) + row('이윤 5%', .05) + row('이윤 10%', .1) : '<p class="bc-tip">우리 원가를 넣으면 이윤 3%, 5%, 10%일 때 금액이 나옵니다.</p>'}
        <p class="bc-sm">예정가격보다 높게 쓰면 탈락합니다. <b>${won(cap)}</b> 이하로 쓰면 대체로 안전합니다.</p>`;
    }
    let my = '';
    if (base && c.bid && (k !== 'floor' || c.rate)) {
      const over = M.under(c.bid, base, lo, hi), p = k === 'floor' ? M.pass(c.bid, base, c.rate, lo, hi) : 1, bad = p < .3 || over < .5 || (c.cost && c.bid < c.cost);
      my = `<div class="bc-my${bad ? ' bad' : ''}"><b>${won(c.bid)}을 쓰면</b><ul>${k === 'floor' ? `<li>탈락선을 넘을 확률 <b>${pc(p)}</b></li>` : ''}${over < .9 ? `<li>예정가격 안에 들 확률 <b>${pc(over)}</b></li>` : ''}${c.cost ? `<li>${left(c.bid)}</li><li>본전은 기초금액의 <b>${(c.cost / base * 100).toFixed(2)}%</b></li>` : '<li>원가를 넣으면 남는 돈도 나옵니다</li>'}</ul></div>`;
    }
    $('bcMy').innerHTML = my; $('bcOut').innerHTML = h;
  }
  const unit = () => c.base && r.price && c.base < r.price * .5;
  function paint() {
    const k = M.kind(r.method), inp = (id, t, v, u, s = '') => `<label>${t}<span class="bc-in"><input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(v)}"><i>${u}</i></span>${s ? `<small>${s}</small>` : ''}</label>`;
    w.innerHTML = `<div class="cf-box bc-box"><header><div><h2>얼마 쓸지 계산</h2><small>${esc(r.title)}</small></div><div class="cf-btns"><button type="button" class="a-btn" data-bc="close" aria-label="닫기">닫기</button></div></header>
      <div class="bc-body"><div class="bc-l">${info ? `<p class="bc-tip">${info}</p>` : ''}${unit() ? '<p class="bc-tip"><b>단가 입찰</b>로 보입니다. 총액이 아니라 공고문에 적힌 단위(1대 1회, 1일, 1인 등)의 금액입니다. 원가도 같은 단위로 넣어 주세요.</p>' : ''}
        ${inp('bcBase', '기초금액', com(c.base), '원', c.guess ? '아직 공개되지 않아 <b>예산 금액</b>을 넣어 두었습니다. 공개되면 다시 열어 주세요.' : '부가세가 들어 있는지 공고문에서 확인하세요.')}
        ${k === 'floor' && !fixed ? inp('bcRate', '낙찰하한율', c.rate ?? '', '%', '이 비율보다 낮게 쓰면 탈락합니다.') : ''}
        <p class="bc-sm">예비가격 범위 <b>${c.lo ?? -3}% ~ +${c.hi ?? 3}%</b>${c.lo == null ? ' (공개 전이라 어림값)' : ''}</p>
        ${inp('bcCost', '우리 원가', com(c.cost), '원', '계약 기간 전체에 드는 돈입니다. 기름값·인건비·보험·관리비를 넣고, 기초금액에 부가세가 있으면 원가도 부가세를 넣어 주세요.')}
      </div><div class="bc-r"><div class="bc-adj" id="bcAdj"><h3>우리가 쓸 금액</h3><p class="bc-rt" id="bcRt"></p>
          <div class="bc-two">${inp('bcPct', '우리가 쓸 %', '', '%')}${inp('bcBid', '금액', com(c.bid), '원')}</div>
          <input type="range" id="bcSl" step="0.01" aria-label="우리가 쓸 %"><div class="bc-ends" id="bcEnds" aria-hidden="true"></div>
          <div class="bc-steps">${[-.5, -.1, -.01, .01, .1, .5].map(n => `<button type="button" class="a-btn" data-bcstep="${n}" aria-label="${Math.abs(n)}% ${n < 0 ? '내리기' : '올리기'}">${n < 0 ? '−' : '+'}${Math.abs(n)}%</button>`).join('')}</div><p class="bc-sm">%는 기초금액 기준입니다. 하한율은 개찰 때 정해지는 예정가격 기준이라, 실제 탈락선은 조금 움직입니다.</p></div>
        <div id="bcMy" aria-live="polite"></div><button type="button" class="btn btn-primary" data-bc="save">이 금액 저장</button><div class="bc-out" id="bcOut"></div></div></div>
      <p class="bc-foot">예정가격은 개찰 때 추첨으로 정해져서 낙찰을 보장하는 금액은 아닙니다. 투찰 전에 공고문의 기초금액과 하한율을 다시 확인해 주세요.</p></div>`;
    result();
  }
  const close = () => { w.hidden = true; r = null; if (back && back.isConnected) back.focus(); };
  A.openBidCalc = async (row, from) => {
    r = row; back = from || null; c = { ...(row.calc || {}) }; auto = !c.bid; fixed = false; info = '나라장터에서 기초금액과 하한율을 불러오는 중입니다…'; w.hidden = false; paint(); w.querySelector('[data-bc="close"]').focus();
    let d = null;
    try { if (DEMO) d = { ok: true, base: Math.round((row.price || 5e7) * 1.1), lo: -3, hi: 3, rate: 87.745 }; else { const x = await sb.functions.invoke('g2b-price', { body: { bid_no: row.bid_no } }); if (x.error) throw x.error; d = x.data; } } catch (e) { console.warn('bidcalc', e); }
    if (r !== row) return;
    const cost = val(($('bcCost') || {}).value), bid = val(($('bcBid') || {}).value); c.cost = cost; if (!auto) c.bid = bid;   // 불러오는 동안 적은 값은 지키기
    if (d && d.ok) { info = d.partial ? '일부 숫자를 받지 못했습니다. 빈칸은 공고문을 보고 넣어 주세요.' : ''; if (d.base) { c.base = d.base; c.guess = false; } else if (!c.base || c.guess) { c.base = d.budget || (d.est ? Math.round(d.est * 1.1) : null); c.guess = !!c.base; } if (d.rate) { c.rate = d.rate; fixed = true; } if (d.lo != null && d.hi != null) { c.lo = d.lo; c.hi = d.hi; } if (d.method) r.method = d.method; }
    else info = '나라장터에서 숫자를 받지 못했습니다. 공고문을 보고 직접 넣어도 계산됩니다.';
    paint();
  };
  w.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'bcSl' || id === 'bcPct') { const p = val(e.target.value); auto = false; c.bid = p && p < 200 ? at(p) : null; return result(id === 'bcSl' ? 'sl' : 'pct'); }
    const key = { bcBase: 'base', bcRate: 'rate', bcCost: 'cost', bcBid: 'bid' }[id]; if (!key) return;
    c[key] = val(e.target.value); if (key === 'bid') auto = false; if (key === 'base') c.guess = false; if (key === 'rate' && c.rate > 100) c.rate = null;
    if (key !== 'rate') { const n = e.target.value.length - e.target.selectionStart; e.target.value = com(c[key]); const p = Math.max(0, e.target.value.length - n); e.target.setSelectionRange(p, p); }
    result(key);
  });
  w.addEventListener('click', async e => {
    if (e.target === w) return close();
    const b = e.target.closest('[data-bc],[data-bcbid],[data-bcstep]'); if (!b) return;
    if (b.dataset.bcbid) { auto = false; c.bid = Number(b.dataset.bcbid); return result(); }
    if (b.dataset.bcstep) { auto = false; c.bid = at(Math.max(1, (c.bid ? pct() : Number($('bcSl').value)) + Number(b.dataset.bcstep))); return result(); }
    if (b.dataset.bc === 'close') return close();
    const row = r, calc = { ...c, at: new Date().toISOString() }; b.disabled = true;
    if (!DEMO) { const { error } = await sb.from('g2b_bids').update({ calc }).eq('bid_no', row.bid_no); if (error) { b.disabled = false; return toast('저장하지 못했습니다: ' + error.message); } }
    row.calc = calc; b.disabled = false; toast('계산한 금액을 저장했습니다.'); close(); document.dispatchEvent(new Event('admin:bids'));
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !w.hidden) { e.stopImmediatePropagation(); close(); } }, true);
})();
