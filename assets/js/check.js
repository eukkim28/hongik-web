// 견적 확인하기: 접수번호 + 전화번호 전체가 맞을 때만 서버(lookup_quote)가 그 한 건을 돌려줌
(() => {
  const $ = id => document.getElementById(id), R = window.HRECEIPT;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => Number(String(v == null ? '' : v).replace(/\D/g, '') || 0), won = n => `${Number(n || 0).toLocaleString('ko-KR')}원`;
  const TEL = '02-3141-8500';

  $('ckPhone').addEventListener('input', e => {
    const d = e.target.value.replace(/\D/g, '').slice(0, 11), mid = d.length > 10 ? 7 : 6;
    e.target.value = /^01/.test(d) ? [d.slice(0, 3), d.slice(3, mid), d.slice(mid)].filter(Boolean).join('-') : d;
  });
  const fail = (msg, el) => { $('ckError').textContent = msg; $('ckError').hidden = !msg; if (el) el.focus(); };

  $('ckForm').addEventListener('submit', async e => {
    e.preventDefault(); fail('');
    const code = $('ckCode').value.trim(), phone = $('ckPhone').value.trim();
    if (!code) return fail('접수번호를 넣어 주세요.', $('ckCode'));
    if (phone.replace(/\D/g, '').length < 9) return fail('접수할 때 적으신 전화번호를 모두 넣어 주세요.', $('ckPhone'));
    const b = $('ckBtn'); b.disabled = true; b.textContent = '확인하는 중…';
    try {
      const { data, error } = await window.HONGIK_SB.rpc('lookup_quote', { p_code: code, p_phone: phone });
      if (error) throw error;
      if (data.error === 'TOO_MANY') fail(`여러 번 맞지 않아 잠시 확인을 멈췄습니다. 한 시간 뒤 다시 시도하시거나 ${TEL}으로 연락 주세요.`);
      else if (data.error) fail('접수번호와 전화번호가 맞는 접수 내역이 없습니다. 접수증의 번호와 같은지 확인해 주세요.', $('ckCode'));
      else show(data);
    } catch (err) { fail(`불러오지 못했습니다. 잠시 후 다시 시도하시거나 ${TEL}으로 연락 주세요.`); }
    b.disabled = false; b.textContent = '확인하기';
  });

  function show(q) {
    const est = q.status === 'lost' ? null : q.estimate, lost = q.status === 'lost', STEP = ['접수', '상담', '견적', '운행 확정'];
    const at = q.status === 'won' ? 3 : est || q.status === 'quoted' ? 2 : q.status === 'contacted' ? 1 : 0;
    const NOW = lost ? ['상담이 마무리된 문의입니다', `다시 진행하고 싶으시면 ${TEL}으로 연락 주세요.`] : [
      ['견적 요청이 접수되었습니다', '담당자가 내용을 확인한 뒤 연락드리겠습니다.'],
      ['상담이 진행되고 있습니다', '견적서가 준비되면 이 화면에서도 확인하실 수 있습니다.'],
      est ? ['견적서가 준비되었습니다', `내용을 확인하시고, 진행을 원하시면 ${TEL}으로 연락 주세요.`] : ['견적을 안내해 드리는 단계입니다', `견적서를 받지 못하셨다면 ${TEL}으로 연락 주세요.`],
      ['운행이 확정되었습니다', '운행 전에 바뀌는 내용이 있으면 미리 알려 주세요.'],
    ][at];
    $('ckNo').innerHTML = esc(q.ref_code).replace(/-(?=\d)/g, '-<wbr>');
    $('ckSteps').hidden = lost;
    $('ckSteps').innerHTML = STEP.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"${i === at ? ' aria-current="step"' : ''}><span>${i < at ? '✓' : i + 1}</span>${s}</li>`).join('');
    $('ckNow').innerHTML = `<b>${NOW[0]}</b><p>${NOW[1].replace(TEL, `<a href="tel:0231418500">${TEL}</a>`)}</p>`;

    const items = est ? (est.items || []).filter(i => i.dest || num(i.price)) : [];
    const car = i => [R.carName(i.car), `${num(i.qty)}대`].filter(Boolean).join(' '), amt = i => num(i.qty) * num(i.price);
    $('ckEst').hidden = !est;
    $('ckEst').innerHTML = !est ? '' : `<div class="ck-est-h"><h3>견적서</h3><small>${R.dayFull(est.doc_date)}</small></div>
      <ul>${items.map(i => `<li><div><b>${esc(car(i))}</b><small>${esc([i.d, i.t, i.dest].filter(Boolean).join(' · '))}</small></div>
        <div class="ck-amt"><b>${won(amt(i))}</b><small>1대 ${won(num(i.price))}${i.note ? ` · 공급가액 ${esc(i.note)}` : ''}</small></div></li>`).join('')}</ul>
      <p class="ck-total"><span>합계</span><b>${won(est.total)}</b></p>
      ${est.memo ? `<p class="ck-memo">${esc(est.memo)}</p>` : ''}`;

    const rows = R.rowsFrom(q);
    $('ckSummary').innerHTML = R.html(rows);
    const kst = new Date(new Date(q.created_at).getTime() + 9 * 3600000).toISOString().slice(0, 10);
    const money = est ? [
      ...items.map((i, n) => ({ k: n ? '' : '견적', v: `${car(i)} × ${won(num(i.price))} = ${won(amt(i))}${i.note ? ` (공급가액 ${i.note})` : ''}` })),
      { k: '견적 합계', v: won(est.total) }, ...(est.memo ? [{ k: '견적 메모', v: est.memo }] : [])] : [];
    $('ckNote').textContent = '';
    R.actions($('ckActions'), $('ckNote'), { code: q.ref_code, at: R.dayFull(kst), rows: [...money, ...rows],
      ...(est ? { title: '견적 안내', foot: '온라인 확인용 견적 안내입니다. 직인이 있는 견적서가 필요하시면 담당자에게 말씀해 주세요.' } : {}) });
    // 서류 보내기: 회사·단체이고 상담이 끝나지 않은 문의만
    $('ckDocs').hidden = lost || !q.org_name;
    if (!$('ckDocs').hidden) {
      const box = document.createElement('div'), b = $('ckDocsBtn'); $('ckDocsBox').replaceChildren(box);
      const files = window.HDOCS.mount(box, { have: q.docs || [], onChange: () => { b.hidden = !files.kinds().length; } });
      b.hidden = true; b.disabled = false; b.textContent = '서류 보내기';
      b.onclick = async () => { if (files.busy()) return; b.disabled = true; b.textContent = '보내는 중…'; await files.send(q.ref_code, q.phone, 'check'); b.disabled = false; b.textContent = '서류 보내기'; };
    }
    $('ckForm').hidden = true; $('ckResult').hidden = false;
    $('ckResult').focus({ preventScroll: true }); $('ckResult').scrollIntoView({ block: 'start' });
  }
  $('ckAgain').addEventListener('click', e => { e.preventDefault(); $('ckResult').hidden = true; $('ckForm').hidden = false; $('ckCode').value = ''; $('ckCode').focus(); });
})();
