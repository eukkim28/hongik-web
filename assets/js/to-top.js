// '맨 위로' 버튼 — 홈페이지 모든 페이지와 관리자가 같이 쓴다. 조금 내려가면 나타나고, 떠 있는 문의 버튼·아래 띠 바로 위에 자리를 잡는다.
(function () {
  const css = document.createElement('style');
  css.textContent = `
.to-top { position: fixed; right: 24px; bottom: 24px; z-index: 45; display: grid; place-items: center; align-content: center; gap: 1px; width: 62px; height: 62px; padding: 0; border: 1px solid #D5DBE6; border-radius: 50%; background: #fff; color: #0A1630; font: inherit; font-size: 13.5px; font-weight: 800; line-height: 1.2; letter-spacing: -.02em; cursor: pointer; box-shadow: 0 8px 24px rgba(10, 22, 48, .2); opacity: 0; visibility: hidden; transform: translateY(10px); transition: opacity .2s, transform .2s, visibility .2s; }
.to-top.on { opacity: 1; visibility: visible; transform: none; }
.to-top:hover { background: #0A1630; border-color: #0A1630; color: #fff; }
.to-top:focus-visible { outline: 3px solid rgba(31, 71, 200, .55); outline-offset: 3px; }
.to-top svg { width: 20px; height: 20px; }
@media (max-width: 860px) { .to-top { right: 14px; width: 56px; height: 56px; font-size: 13px; } }
@media (prefers-reduced-motion: reduce) { .to-top { transition: none; } }
@media print { .to-top { display: none; } }`;
  document.head.appendChild(css);
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'to-top'; b.setAttribute('aria-label', '맨 위로 가기');
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V6M5.5 12 12 5.5 18.5 12"/></svg>맨 위';
  document.body.appendChild(b);
  // 다른 떠 있는 버튼(문의 버튼 묶음, 휴대폰 아래 띠)이 보이면 그 위로
  const place = () => {
    let gap = innerWidth <= 860 ? 18 : 24;
    document.querySelectorAll('.quick, .mobile-bar').forEach(el => { const r = el.getBoundingClientRect(); if (r.height && getComputedStyle(el).display !== 'none') gap = Math.max(gap, innerHeight - r.top + 12); });
    b.style.bottom = gap + 'px';
  };
  let on = false;
  const check = () => { const now = scrollY > Math.min(600, innerHeight * .7); if (now === on) return; on = now; if (on) place(); b.classList.toggle('on', on); };
  addEventListener('scroll', check, { passive: true });
  addEventListener('resize', () => { place(); check(); });
  b.addEventListener('click', () => { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); b.blur(); });
  // 탭을 바꾸거나 표를 접어 화면 길이가 달라져도 다시 확인
  if ('ResizeObserver' in window) new ResizeObserver(() => { place(); check(); }).observe(document.body);
  place(); check();
})();
