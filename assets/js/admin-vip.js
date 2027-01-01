// 홍익관광 관리자 — VIP 관리 (업체·개인 고객을 최근 1년 매출로 등급 매기기)
// 등급·기준 계산은 admin-clients.js(A.vipData), 기준 저장은 biz_settings.vip, 직접 정한 등급은 company_clients.vip_manual
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { esc, toast } = A;
  const $ = id => document.getElementById(id);
  const won = n => Math.round(n || 0).toLocaleString('ko-KR');
  const big = n => (n >= 10000 ? `${(Math.round(n / 1000) / 10).toLocaleString('ko-KR')}만원` : `${won(n)}원`);
  const dot = s => (s ? `${s.slice(2, 4)}.${+s.slice(5, 7)}.${+s.slice(8, 10)}` : '-');
  const ORDER = ['VVIP', 'VIP', '골드', '일반', '문의'], TOP = ['VVIP', 'VIP', '골드'];
  let D = null, fg = '', who = '', q = '', cho = '', open = false;

  async function run() {
    $('vpLoading').hidden = false;
    try { D = await A.vipData(); draw(); } catch (e) { toast('고객을 불러오지 못했습니다: ' + (e.message || e)); }
    $('vpLoading').hidden = true;
  }
  function draw() {
    const all = D.list.filter(x => !who || (who === 'p') === x.person), total = all.reduce((a, x) => a + x.s.rev365, 0), T = total || 1;
    const top = all.filter(x => TOP.includes(x.s.grade)), topRev = top.reduce((a, x) => a + x.s.rev365, 0), care = all.filter(x => x.s.care);
    document.querySelectorAll('#vpWho [data-who]').forEach(b => b.classList.toggle('on', b.dataset.who === who));
    $('vpHead').innerHTML = top.length
      ? `골드 이상 고객 <b>${top.length}${who === 'p' ? '명' : '곳'}</b>이 최근 1년 매출의 <b>${Math.round(topRev / T * 100)}%</b>를 만들었습니다.${care.length ? ` 지금 챙길 고객은 <b>${care.length}${who === 'p' ? '명' : '곳'}</b>입니다.` : ''}`
      : '아직 골드 이상 고객이 없습니다. 운행과 금액이 쌓이면 등급이 자동으로 정해집니다.';
    $('vpGrades').innerHTML = ORDER.map(k => { const a = all.filter(x => x.s.grade === k), r = a.reduce((m, x) => m + x.s.rev365, 0), g = D.cfg.grades.find(x => x.k === k);
      return `<button type="button" class="vp-g${fg === k ? ' on' : ''}" data-g="${k}"><span>${A.vipBadge(k)}<small>${g ? `1년 ${big(g.min)} 이상` : k === '일반' ? '이용한 적 있음' : '문의만 한 고객'}</small></span><strong>${a.length}<em>${who === 'p' ? '명' : '곳'}</em></strong><i class="bz-b"><i style="width:${r / T * 100}%"></i></i><small>매출 ${big(r)} · ${Math.round(r / T * 100)}%</small></button>`; }).join('');
    const ranked = all.filter(x => !fg || x.s.grade === fg).sort((a, b) => b.s.rev365 - a.s.rev365 || ORDER.indexOf(a.s.grade) - ORDER.indexOf(b.s.grade) || b.s.qs.length - a.s.qs.length || a.c.name.localeCompare(b.c.name, 'ko'));
    const list = ranked.map((x, i) => ({ ...x, no: i + 1 })).filter(x => (!q.trim() || HFIND.has(x.find, q)) && (!cho || HFIND.head(x.c.name) === cho));   // 순위는 찾기 전 순위 그대로
    $('vpCho').innerHTML = HFIND.bar(ranked.map(x => x.c.name), cho);
    const mx = Math.max(1, ...ranked.map(x => x.s.rev365));
    $('vpN').textContent = `${list.length}${who === 'p' ? '명' : '곳'}`;
    $('vpList').innerHTML = list.length ? `<div class="bz-r bz-rv th"><span>순위</span><span>고객</span><span></span><span>최근 1년 매출</span><span>이용</span><span>문의 → 계약</span><span>마지막 이용</span><span>다음 등급까지</span></div>` + list.map((x, i) => { const s = x.s;
      return `<button type="button" class="bz-r bz-rv" data-id="${x.c.id}"><b class="rk">${x.no}</b><span class="nm"><b>${esc(x.c.name)}</b> ${A.vipBadge(s.grade)}<small>${x.person ? '개인' : esc(x.c.kind)}${s.mainKind ? ` · 주로 ${A.kindName(s.mainKind)}` : ''}${x.c.vip_manual ? ' · 등급 직접 지정' : ''}${s.care ? ` · <b class="warn">${s.quiet === null ? '연락 기록 없음' : `${s.quiet}일째 조용함`}</b>` : ''}</small></span><i class="bz-b"><i style="width:${s.rev365 / mx * 100}%"></i></i><b class="n">${big(s.rev365)}</b><span class="n">${s.runs365}건</span><span class="n">${s.qs.length ? `${s.qs.length} → ${s.won}건` : '-'}</span><span class="n">${dot(s.doneRun)}</span><span class="n">${s.next1 && s.rev365 && !x.c.vip_manual ? `${s.next1.k} ${big(s.next1.need)}` : '-'}</span></button>`; }).join('')
      : `<p class="a-empty">${q.trim() ? `"${esc(q.trim())}"에 맞는 고객이 없습니다.` : '여기에 해당하는 고객이 없습니다.'}</p>`;
    if (!$('vpForm').contains(document.activeElement)) $('vpForm').innerHTML = D.cfg.grades.map((g, i) => `<div class="vp-f">${A.vipBadge(g.k)}<label>최근 1년 매출 <input inputmode="numeric" data-min="${i}" value="${g.min / 10000}" /> 만원 이상</label><label>연락 없이 <input inputmode="numeric" data-day="${i}" value="${g.contact}" /> 일 지나면 알림</label></div>`).join('') + '<button type="submit" class="btn btn-primary">기준 저장</button>';
  }
  $('vpGrades').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { fg = fg === b.dataset.g ? '' : b.dataset.g; draw(); } });
  $('vpQ').addEventListener('input', e => { q = e.target.value; cho = ''; if (D) draw(); });
  $('vpCho').addEventListener('click', e => { const b = e.target.closest('[data-cho]'); if (b) { cho = b.dataset.cho; q = $('vpQ').value = ''; draw(); const n = $('vpCho').querySelector('.on'); if (n) n.focus({ preventScroll: true }); } });
  $('vpWho').addEventListener('click', e => { const b = e.target.closest('[data-who]'); if (b) { who = b.dataset.who; draw(); } });
  $('vpList').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) A.showClient(b.dataset.id); });
  $('vpForm').addEventListener('submit', async e => {
    e.preventDefault();
    const v = s => Number(String($('vpForm').querySelector(s).value).replace(/[^\d.]/g, '')) || 0;
    const grades = D.cfg.grades.map((g, i) => ({ k: g.k, min: Math.round(v(`[data-min="${i}"]`) * 10000), contact: Math.round(v(`[data-day="${i}"]`)) }));
    if (!(grades[0].min > grades[1].min && grades[1].min > grades[2].min)) return toast('VVIP, VIP, 골드 순서로 금액이 커야 합니다.');
    const err = await A.saveVip({ grades }); if (err) return toast('저장 실패: ' + err);
    document.activeElement.blur(); await run(); toast('등급 기준을 저장했습니다.');
  });
  document.addEventListener('admin:tab', e => { open = e.detail === 'vip'; if (open) run(); });
  document.addEventListener('admin:vip', () => { if (open) run(); });
})();
