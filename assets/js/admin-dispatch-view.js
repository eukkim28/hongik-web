// 홍익관광 관리자 — 배차표의 일주일 · 한 달 보기 (읽기만 함. 고치는 것은 하루 보기에서)
(() => {
  const A = window.HADMIN; if (!A || !A.dispatch) return;
  const { sb, DEMO, esc } = A, D = A.dispatch, $ = id => document.getElementById(id), KEY = 'hongik_dp_view';
  const DOW = '일월화수목금토', pad = n => String(n).padStart(2, '0'), at = s => new Date(s + 'T00:00:00');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, add = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); }, today = () => iso(new Date());
  const md = s => `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일 (${DOW[at(s).getDay()]})`;
  const panel = document.querySelector('[data-panel="dispatch"]');
  let view = 'day', turn = 0;
  try { const v = localStorage.getItem(KEY); if (['day', 'week', 'month'].includes(v)) view = v; } catch (e) { /* 저장이 막힌 브라우저 */ }

  function range() {
    const c = D.date();
    if (view === 'week') { const a = add(c, -at(c).getDay()); return [a, add(a, 6)]; }   // 일요일부터 토요일
    const y = +c.slice(0, 4), m = +c.slice(5, 7); return [`${c.slice(0, 7)}-01`, iso(new Date(y, m, 0))];
  }
  D.label = () => { if (view === 'day') return ''; const [a, b] = range(); return view === 'month' ? `${+a.slice(0, 4)}년 ${+a.slice(5, 7)}월` : `${md(a)} ~ ${md(b)}`; };
  D.step = n => { const c = D.date();
    if (view === 'month') return D.go(iso(new Date(+c.slice(0, 4), +c.slice(5, 7) - 1 + n, 1)));
    D.go(add(c, view === 'week' ? 7 * n : n)); };
  const shape = () => {
    const on = view !== 'day'; panel.classList.toggle('dv-on', on); $('dvBody').hidden = !on;
    $('dvTabs').querySelectorAll('[data-dv]').forEach(b => { const y = b.dataset.dv === view; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    const w = view === 'month' ? ['지난달', '다음 달'] : view === 'week' ? ['지난주', '다음 주'] : ['전날', '다음 날']; $('dpPrev').setAttribute('aria-label', w[0]); $('dpNext').setAttribute('aria-label', w[1]);
  };
  D.day = () => { view = 'day'; shape(); };   // 다른 화면에서 날짜를 정해 열 때. 기억해 둔 보기는 바꾸지 않음

  async function read(a, b) {
    if (DEMO) return Object.fromEntries(Object.entries(D.local()).filter(([d]) => d >= a && d <= b).map(([d, s]) => [d, s.rows]));
    const { data, error } = await sb.from('dispatch_sheets').select('sheet_date,rows').gte('sheet_date', a).lte('sheet_date', b); if (error) throw error;
    return Object.fromEntries(data.map(r => [r.sheet_date, r.rows || []]));
  }
  async function nextDay(after) {
    if (DEMO) return Object.keys(D.local()).filter(d => d > after && D.local()[d].rows.length).sort()[0];
    const { data } = await sb.from('dispatch_sheets').select('sheet_date').gt('sheet_date', after).neq('rows', '[]').order('sheet_date').limit(1); return data && data[0] && data[0].sheet_date;
  }
  const time = r => D.fmtTime(r.t1 && r.t2 ? (r.t1 < r.t2 ? r.t1 : r.t2) : r.t1 || r.t2) || '';
  const sorted = rs => rs.slice().sort((x, y) => { const k = r => [r.t1, r.t2].filter(Boolean).sort()[0] || '99'; return k(x) < k(y) ? -1 : k(x) > k(y) ? 1 : 0; });
  const route = r => [r.commute, [r.origin, r.dest].filter(Boolean).join(' → ')].filter(Boolean).join(' / ') || '-';
  const hol = d => (A.holiday ? A.holiday(d) : ''), cls = d => { const w = at(d).getDay(); return w === 0 || hol(d) ? 'sun' : w === 6 ? 'sat' : ''; };

  function week(a, by) {   // 넓은 화면은 일~토 일곱 칸, 좁은 화면은 날짜별로 아래로 (CSS)
    let h = ''; for (let i = 0; i < 7; i++) { const d = add(a, i), rs = sorted(by[d] || []);
      h += `<section class="dv-day ${cls(d)}${d === today() ? ' today' : d < today() ? ' past' : ''}"><button type="button" data-go="${d}" aria-label="${md(d)} 배차표 열기"><small>${DOW[i]}</small><b>${+d.slice(5, 7)}/${+d.slice(8)}</b><em>${rs.length ? rs.length + '건' : ''}</em></button>${d === today() || hol(d) ? `<p class="dv-note">${esc([d === today() ? '오늘' : '', hol(d)].filter(Boolean).join(' · '))}</p>` : ''}
        ${rs.map(r => `<div class="dv-run ${r.driver ? `k-${esc(D.guessKind(r))}` : 'dv-need'}"><b>${esc(time(r)) || '시간 미정'}</b><span>${r.driver ? esc(r.driver) : '기사 미정'}${r.car ? ` · ${esc(r.car)}` : ''}</span><strong>${esc(r.client || '업체 미입력')}</strong><small>${esc(route(r))}</small></div>`).join('') || '<p class="dv-empty">배차 없음</p>'}</section>`; }
    return `<div class="dv-week">${h}</div>`;
  }
  function month(a, b, by) {
    let h = [...DOW].map((x, i) => `<span class="${i ? i === 6 ? 'sat' : '' : 'sun'}">${x}</span>`).join('') + '<span></span>'.repeat(at(a).getDay());
    for (let d = a; d <= b; d = add(d, 1)) { const rs = sorted(by[d] || []), need = rs.some(r => !r.driver), max = rs.length > 3 ? 2 : 3;
      h += `<button type="button" data-go="${d}" class="${[cls(d), d === today() ? 'today' : d < today() ? 'past' : ''].join(' ').trim()}" aria-label="${md(d)} ${rs.length ? `배차 ${rs.length}건` : '배차 없음'}${need ? ', 기사 미정 있음' : ''}"><b>${+d.slice(8)}<small>${esc(hol(d))}</small></b>
        ${rs.slice(0, max).map(r => `<i class="${r.driver ? `k-${esc(D.guessKind(r))}` : 'dv-need'}">${esc([r.driver ? r.car || r.driver : '미정', r.client || r.dest || r.commute].filter(Boolean).join(' '))}</i>`).join('')}${rs.length > max ? `<span class="more">외 ${rs.length - max}건</span>` : ''}${rs.length ? `<span class="cnt${need ? ' dv-need' : ''}">${rs.length}건</span>` : ''}</button>`; }
    return `<div class="dv-m">${h}</div>`;
  }
  D.paint = async () => {
    shape(); if (view === 'day') return;
    const my = ++turn, [a, b] = range(), box = $('dvBody');
    try {
      const by = await read(a, b); if (my !== turn) return;
      const all = Object.values(by).flat(), need = all.filter(r => !r.driver).length, next = all.length ? '' : await nextDay(b); if (my !== turn) return;
      box.innerHTML = (all.length ? `<p class="dv-sum">배차 <b>${all.length}건</b>${need ? ` · <span class="dv-need">기사 미정 ${need}건</span>` : ' · 기사 모두 정해짐'}</p>`
        : `<div class="dv-none"><span>이 기간에는 배차가 없습니다.${next ? ` 다음 배차는 <b>${+next.slice(0, 4)}년 ${md(next)}</b>입니다.` : ''}</span>${next ? `<button type="button" class="a-btn dp-big" data-jump="${next}">그 날짜로 가기</button>` : ''}</div>`) + (view === 'week' ? week(a, by) : month(a, b, by));
    } catch (e) { if (my === turn) box.innerHTML = '<p class="dv-none">배차표를 불러오지 못했습니다. 인터넷을 확인하고 다시 눌러 주세요.</p>'; }
  };
  $('dvTabs').addEventListener('click', e => { const b = e.target.closest('[data-dv]'); if (!b || b.dataset.dv === view) return; view = b.dataset.dv; try { localStorage.setItem(KEY, view); } catch (x) { /* 무시 */ } shape(); $('dvBody').innerHTML = ''; D.go(D.date()); });
  $('dvBody').addEventListener('click', e => { const g = e.target.closest('[data-go]'), j = e.target.closest('[data-jump]'); if (g) { D.day(); D.go(g.dataset.go); window.scrollTo(0, 0); } else if (j) D.go(j.dataset.jump); });
  shape();
})();
