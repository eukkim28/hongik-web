// 시간 입력칸 공용 (견적 문의 폼 · 관리자 운행 시간 확정)
(() => {
  // 시간 넣기: 오전·오후·새벽을 누르고, 시·분은 직접 치거나 아래 목록에서 고름.
  // 숫자부터 쳐도 막지 않고, 빠진 것을 바로 알려 줌. 14시·1430·9:30처럼 쳐도 알아들음
  const hourKo = h => h === 0 ? '밤 12시' : h < 5 ? `새벽 ${h}시` : h < 12 ? `오전 ${h}시` : h === 12 ? '낮 12시' : `오후 ${h - 12}시`;
  const timeKo = t => { const [h, m] = String(t).split(':'); return t ? hourKo(+h) + (+m ? ` ${+m}분` : '') : ''; };
  const p2 = n => String(n).padStart(2, '0');
  const AP_HOURS = { 오전: [5, 6, 7, 8, 9, 10, 11], 오후: [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 새벽: [12, 1, 2, 3, 4, 5] };
  const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
  const boxes = [];
  // onError(시 입력칸, 안내 문장 또는 '') · onChange(HH:MM 또는 '')
  function mount(box, { onError = () => {}, onChange = () => {} } = {}) {
    const out = box.querySelector('input[type="hidden"]'), id = out.id;
    out.insertAdjacentHTML('afterend', `
      <div class="q-seg q-ap" role="radiogroup" aria-label="오전·오후·새벽">${Object.keys(AP_HOURS).map(k => `<label><input type="radio" name="${id}_ap" value="${k}" /><span>${k}</span></label>`).join('')}</div>
      <div class="q-hm">
        <div class="q-num"><input type="text" id="${id}_h" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="-" /><span>시</span></div>
        <div class="q-num"><input type="text" id="${id}_m" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="00" aria-label="분" /><span>분</span></div>
        <button type="button" class="q-time-clear" hidden>지우기</button>
      </div>
      <div class="q-pop" hidden></div>`);
    const [h, m] = box.querySelectorAll('.q-hm input');
    const pop = box.querySelector('.q-pop'), clear = box.querySelector('.q-time-clear'), aps = [...box.querySelectorAll('.q-ap input')];
    const ap = () => { const r = aps.find(x => x.checked); return r ? r.value : ''; };
    const setAp = v => aps.forEach(x => { x.checked = x.value === v; });
    let open = '';

    // 화면에 적힌 값을 정리해 HH:MM으로. 문제가 있으면 안내 문장을 돌려줌 (비어 있으면 미정 = 정상)
    function commit() {
      out.value = '';
      const joined = h.value.trim().match(/^(\d{1,2})\D+(\d{1,2})\D*$/) || h.value.trim().match(/^(\d{1,2})(\d{2})$/);
      if (joined) { h.value = joined[1]; m.value = joined[2]; }
      h.value = h.value.replace(/\D/g, ''); m.value = m.value.replace(/\D/g, '');
      clear.hidden = !(ap() || h.value || m.value);
      if (clear.hidden) return '';
      if (h.value === '') return '몇 시인지 넣어 주세요. 아직 모르시면 지우기를 눌러 주세요';
      let n = +h.value;
      if (n > 23) return '시는 1부터 12까지 넣어 주세요';
      if (n > 12) { setAp('오후'); n -= 12; } else if (n === 0) { setAp('새벽'); n = 12; }
      h.value = n;
      if (!ap()) return '오전·오후·새벽 중에 골라 주세요';
      if (ap() === '오전' && n === 12) return '낮 12시는 오후를, 밤 12시는 새벽을 골라 주세요';
      if (ap() === '새벽' && n > 6 && n < 12) return '새벽은 밤 12시부터 6시까지입니다. 오전이나 오후를 골라 주세요';
      if (m.value !== '' && +m.value > 59) return '분은 0부터 59까지 넣어 주세요';
      m.value = p2(+m.value || 0);
      const h24 = ap() === '오후' ? (n === 12 ? 12 : n + 12) : ap() === '새벽' ? n % 12 : n;
      out.value = `${p2(h24)}:${m.value}`;
      return '';
    }
    const check = () => { const e = commit(); onError(h, e); onChange(out.value); box.classList.toggle('need-ap', !ap() && !!h.value); return e; };

    function show(kind) {
      open = kind; pop.hidden = !kind;
      if (!kind) return;
      if (kind === 'h' && !ap()) { pop.innerHTML = '<p>먼저 오전·오후·새벽을 골라 주세요</p>'; return; }
      const list = kind === 'h' ? AP_HOURS[ap()] : MINUTES, cur = kind === 'h' ? h.value : m.value;
      const label = n => kind === 'm' ? `${p2(n)}분` : n === 12 ? (ap() === '새벽' ? '밤 12시' : '낮 12시') : `${n}시`;
      pop.innerHTML = `<div class="q-chips">${list.map(n => `<button type="button" tabindex="-1" data-v="${n}"${cur !== '' && +cur === n ? ' class="on"' : ''}>${label(n)}</button>`).join('')}</div>`;
      pop.scrollIntoView({ block: 'nearest' });
    }
    // PC에서 마우스로 누르면 바로 숫자를 칠 수 있게 커서를 '시' 칸으로 (휴대폰은 자판이 목록을 가리므로 목록만)
    let mouse = false;
    box.querySelector('.q-ap').addEventListener('pointerdown', e => { mouse = e.pointerType === 'mouse'; });
    aps.forEach(r => r.addEventListener('keydown', () => { mouse = false; }));
    aps.forEach(r => r.addEventListener('change', () => { if (h.value) { check(); show(''); } else { onError(h, ''); commit(); onChange(''); if (mouse) h.focus(); show('h'); } }));
    h.addEventListener('focus', () => { h.select(); show('h'); });
    m.addEventListener('focus', () => { m.select(); show('m'); });
    h.addEventListener('input', () => { clear.hidden = false; box.classList.toggle('need-ap', !ap() && !!h.value); });
    m.addEventListener('input', () => { clear.hidden = false; });
    h.addEventListener('change', check); m.addEventListener('change', check);
    pop.addEventListener('mousedown', e => e.preventDefault());   // 고르는 동안 입력칸 포커스 유지
    pop.addEventListener('click', e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (open === 'h') { h.value = b.dataset.v; check(); show('m'); } else { m.value = p2(+b.dataset.v); check(); show(''); }
    });
    clear.addEventListener('click', () => { setAp(''); h.value = m.value = ''; check(); show(''); });
    box.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { show(''); e.stopPropagation(); } });
    box.addEventListener('focusout', e => { if (e.relatedTarget && !pop.contains(e.relatedTarget)) show(''); });
    // 값 넣기 ('' = 비우기)
    const set = v => {
      const [hh, mm] = String(v || '').split(':');
      if (!v) { setAp(''); h.value = m.value = ''; } else { setAp(+hh >= 12 ? '오후' : +hh < 5 ? '새벽' : '오전'); h.value = +hh % 12 || 12; m.value = mm; }
      check(); show('');
    };
    const api = { box, h, check, set, get value() { return out.value; }, close: () => show('') };
    boxes.push(api);
    return api;
  }
  document.addEventListener('pointerdown', e => {
    for (let i = boxes.length - 1; i >= 0; i--) { if (!boxes[i].box.isConnected) boxes.splice(i, 1); else if (!boxes[i].box.contains(e.target)) boxes[i].close(); }
  });
  window.HTIME = { mount, timeKo, p2 };
})();
