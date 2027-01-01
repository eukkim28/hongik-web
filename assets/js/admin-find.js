// 모든 탭 공용 찾기: 초성(ㅇㅊㅅㅎ) · 치는 중인 글자(이 → 인천) · 전화번호 일부
//  - HFIND.has(글, 찾는말): 검색 칸용 / HFIND.pick(목록, 찾는말): 순위대로 고르기
//  - <input list="…">는 누르거나 치면 저절로 큰 목록으로 바뀜. 칸마다 다른 목록이 필요하면 HFIND.use(선택자, 함수)
(() => {
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅗㅏ', 'ㅗㅐ', 'ㅗㅣ', 'ㅛ', 'ㅜ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅠ', 'ㅡ', 'ㅡㅣ', 'ㅣ'];
  const JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  const PAIR = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' };   // 초성만 이어 치면 자판이 겹받침으로 묶음
  const code = ch => { const c = ch.charCodeAt(0) - 0xAC00; return c >= 0 && c < 11172 ? c : -1; };
  const first = ch => { const c = code(ch); return c < 0 ? ch : CHO[Math.floor(c / 588)]; };
  const jamo = ch => { const c = code(ch); return c < 0 ? ch : CHO[Math.floor(c / 588)] + JUNG[Math.floor(c % 588 / 28)] + JONG[c % 28]; };
  const digits = s => String(s || '').replace(/\D/g, '');
  const flat = s => String(s ?? '').normalize('NFC').toLowerCase().replace(/\s/g, '');
  const bare = s => flat(s).replace(/\((주|유|사|재|예시)\)|㈜|주식회사|유한회사|사단법인|재단법인|사회복지법인/g, '').replace(/[-_.,·()[\]'"]/g, '');
  const term = s => flat(s).replace(/[ㄳㄵㄶㄺㄻㄼㄽㄾㄿㅀㅄ]/g, c => PAIR[c]);
  // 글자마다 같거나 초성이 같으면 맞음. 마지막 글자는 치는 중이어도 맞음 (이 → 인)
  const at = (t, q, i) => { const n = q.length - 1; if (i + n >= t.length) return false; for (let k = 0; k < n; k++) if (t[i + k] !== q[k] && !(CHO.includes(q[k]) && first(t[i + k]) === q[k])) return false; return jamo(t[i + n]).startsWith(jamo(q[n])); };
  const pos = (t, q) => { for (let i = 0; i + q.length <= t.length; i++) if (at(t, q, i)) return i; return -1; };
  // 0 = 앞에서부터 맞음, 1 = 중간에 있음, -1 = 없음
  function rank(text, q) {
    const k = term(q); if (!k) return 0;
    const a = pos(flat(text), k), k2 = term(bare(q)), b = k2 ? pos(bare(text), k2) : -1;
    if (a === 0 || b === 0) return 0;
    if (a > 0 || b > 0) return 1;
    return /^[\d\s().-]+$/.test(q) && digits(q).length >= 3 && digits(text).includes(digits(q)) ? 1 : -1;
  }
  const has = (text, q) => (Array.isArray(text) ? text : [text]).some(x => rank(x, q) >= 0);
  const loose = (text, q) => { const t = bare(text), k = [...term(bare(q))].map(jamo).join(''); if (!k) return false; for (let i = 0; i < t.length; i++) if ([...t.slice(i, i + q.length + 2)].map(jamo).join('').startsWith(k)) return true; return false; };   // 받침이 다음 글자로 넘어가는 중 (강 → 가온)
  // o.keys[0]이 주로 찾는 이름, 나머지는 담당자·전화 등(두 글자부터)
  function pick(list, q) {
    if (!term(q)) return list;
    const more = term(q).length >= 2;
    const r = list.map((o, i) => { let s = rank(o.keys[0], q); if (s < 0 && more && o.keys.slice(1).some(x => x && rank(x, q) >= 0)) s = 2; return [s, i, o]; }).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
    return r.length ? r : list.filter(o => loose(o.keys[0], q));
  }

  // ---------- 칸 아래 큰 목록 ----------
  const uses = []; const MAX = 40;
  const use = (sel, fn) => uses.push([sel, fn]);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let pop = null, inp = null, opts = [], cur = -1, quiet = false, mute = null;
  const sourceOf = el => { const u = uses.find(([s]) => el.matches(s)); if (u) return u[1]; const id = el.dataset.list; return id ? () => { const d = document.getElementById(id); return d ? [...d.options].map(o => ({ v: o.value, sub: o.textContent !== o.value ? o.textContent : '', keys: [o.value, o.textContent] })) : []; } : null; };
  function ready(el) {   // 브라우저 기본 목록은 초성을 몰라서 끔
    if (!el || el.tagName !== 'INPUT') return null;
    if (el.hasAttribute('list')) { el.dataset.list = el.getAttribute('list'); el.removeAttribute('list'); }
    const src = sourceOf(el); if (src && !el.hasAttribute('role')) { el.setAttribute('autocomplete', 'off'); el.setAttribute('role', 'combobox'); el.setAttribute('aria-autocomplete', 'list'); el.setAttribute('aria-expanded', 'false'); }
    return src;
  }
  function close() { if (!inp) return; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); inp = null; opts = []; cur = -1; if (pop) pop.hidden = true; }
  function place() {
    if (!inp) return; if (!inp.isConnected) { close(); return; }
    const r = inp.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) { pop.style.visibility = 'hidden'; return; }
    const w = Math.min(Math.max(r.width, 320), innerWidth - 16), below = innerHeight - r.bottom - 12, up = below < 200 && r.top > below;
    Object.assign(pop.style, { visibility: '', width: w + 'px', left: Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px', maxHeight: Math.min(380, Math.max(150, up ? r.top - 12 : below)) + 'px', top: up ? '' : r.bottom + 6 + 'px', bottom: up ? innerHeight - r.top + 6 + 'px' : '' });
  }
  function open(el, all) {
    const src = ready(el); if (!src || el.readOnly || el.disabled) { close(); return; }
    const v = el.value.trim(); let list = src(el) || []; if (!all || v) { const same = list.some(o => o.v === v); if (!(all && same)) list = pick(list, v); }   // 이미 고른 값이면 누를 때 전체를 보여 줌
    if (!list.length || (!all && list.length === 1 && list[0].v === v && !list[0].pick)) { close(); return; }
    if (!pop) { pop = document.createElement('div'); pop.className = 'hf-pop'; pop.id = 'hfPop'; pop.setAttribute('role', 'listbox'); document.body.append(pop);
      pop.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') e.preventDefault(); }); pop.addEventListener('mousedown', e => e.preventDefault());
      pop.addEventListener('click', e => { const b = e.target.closest('[data-hf]'); if (b) choose(+b.dataset.hf, true); }); }
    if (inp && inp !== el) close();
    inp = el; opts = list.slice(0, MAX); cur = -1;
    pop.innerHTML = opts.map((o, i) => `<div class="hf-o" role="option" id="hf${i}" data-hf="${i}" aria-selected="false"><b>${esc(o.v)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</div>`).join('') + (list.length > MAX ? `<p>${list.length - MAX}개가 더 있습니다. 한 글자 더 치면 줄어듭니다.</p>` : '');
    pop.hidden = false; pop.scrollTop = 0; el.setAttribute('aria-expanded', 'true'); el.setAttribute('aria-controls', 'hfPop'); place();
  }
  function choose(i, byMouse) {
    const o = opts[i], el = inp; if (!o || !el) return; close(); quiet = true;
    if (byMouse) { mute = el; el.blur(); mute = null; }   // 조합 중인 한글을 먼저 끝냄. 이때 나는 change는 막음
    if (o.pick) o.pick(o, el);
    else { el.value = o.v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
    quiet = false;
  }
  window.addEventListener('change', e => { if (mute && e.target === mute) e.stopImmediatePropagation(); }, true);
  document.addEventListener('focusin', e => ready(e.target));
  document.addEventListener('input', e => { if (!quiet && e.isTrusted && e.target.tagName === 'INPUT' && document.activeElement === e.target) open(e.target, !e.target.value.trim()); });
  document.addEventListener('click', e => { if (e.target.tagName === 'INPUT') { if (inp !== e.target) open(e.target, true); } else if (inp && !e.target.closest('.hf-pop')) { const l = e.target.closest('label'); if (!l || !l.contains(inp)) close(); } });
  document.addEventListener('focusout', e => { if (e.target === inp) setTimeout(() => { if (inp && document.activeElement !== inp) close(); }, 150); });
  window.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (!inp) { if (e.key === 'ArrowDown' && e.target.tagName === 'INPUT' && e.target.getAttribute('role') === 'combobox') { open(e.target, true); if (inp) e.preventDefault(); } return; }
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); }
    else if (e.key === 'Enter' && cur >= 0) { e.stopImmediatePropagation(); e.preventDefault(); choose(cur); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); cur = e.key === 'ArrowDown' ? Math.min(cur + 1, opts.length - 1) : Math.max(cur - 1, 0);
      pop.querySelectorAll('.hf-o').forEach((x, i) => { x.classList.toggle('on', i === cur); x.setAttribute('aria-selected', i === cur); if (i === cur) x.scrollIntoView({ block: 'nearest' }); });
      inp.setAttribute('aria-activedescendant', 'hf' + cur);
    }
  }, true);
  window.addEventListener('scroll', e => { if (e.target !== pop) place(); }, true); window.addEventListener('resize', place);
  const refresh = el => { if (el && document.activeElement === el && inp !== el) open(el, !el.value.trim()); };   // 목록을 늦게 불러왔을 때
  // ---------- ㄱㄴㄷ 단추 ---------- 이름의 첫소리로 나눔. (주)·(예시) 같은 앞말은 빼고, 쌍자음은 홑자음으로, 한글이 아니면 '영문·숫자'
  const KEYS = [...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ'], ETC = '영문·숫자', SOFT = { ㄲ: 'ㄱ', ㄸ: 'ㄷ', ㅃ: 'ㅂ', ㅆ: 'ㅅ', ㅉ: 'ㅈ' };
  const head = name => { const c = first((bare(name) || flat(name))[0] || ''), k = SOFT[c] || c; return KEYS.includes(k) ? k : ETC; };
  const bar = (names, now) => { const n = {}; names.forEach(x => { const k = head(x); n[k] = (n[k] || 0) + 1; });
    return `<button type="button" class="w${now ? '' : ' on'}" data-cho="" aria-pressed="${!now}">전체</button>` + [...KEYS, ETC].map(k => `<button type="button" class="${k === ETC ? 'w' : ''}${now === k ? ' on' : ''}" data-cho="${k}" aria-pressed="${now === k}" aria-label="${k} ${n[k] || 0}곳"${n[k] || now === k ? '' : ' disabled'}>${k}</button>`).join(''); };
  window.HFIND = { head, bar, has, rank, pick, use, refresh };
})();
