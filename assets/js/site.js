// 홍익관광 — 공용 스크립트
(function () {
  const FOUNDED = 1987;

  // 운영 연수 자동 계산 (9월 10일 창립 기준)
  const now = new Date();
  let years = now.getFullYear() - FOUNDED;
  if (now.getMonth() < 8 || (now.getMonth() === 8 && now.getDate() < 10)) years -= 1;
  document.querySelectorAll('[data-years]').forEach(el => { el.textContent = years; });
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = now.getFullYear();

  // 헤더 그림자
  const header = document.getElementById('header');
  const onScroll = () => header && header.classList.toggle('scrolled', window.scrollY > 10);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // 모바일 메뉴
  const toggle = document.getElementById('menuToggle');
  const nav = document.getElementById('nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open);
    });
    nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }));
  }

  // (차량 필터는 fleet.js 에서 처리)

  // 카카오톡 채널 링크 (채널 개설 후 주소 입력)
  // 주소가 비어 있으면 모든 카카오톡 버튼을 숨김 (site.css 의 html:not(.has-kakao))
  const KAKAO_URL = '';
  if (KAKAO_URL) document.documentElement.classList.add('has-kakao');
  document.querySelectorAll('[data-kakao]').forEach(a => {
    if (KAKAO_URL) { a.href = KAKAO_URL; a.target = '_blank'; a.rel = 'noopener'; }
    else a.addEventListener('click', e => { e.preventDefault(); alert('카카오톡 채널 준비 중입니다. 02-3141-8500으로 연락 주세요.'); });
  });

  // 페이지 안 바로가기(서비스·회사소개): 지금 보고 있는 구역 표시
  const jumps = document.querySelectorAll('.svc-jump a[href^="#"]');
  if (jumps.length && 'IntersectionObserver' in window) {
    const spy = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        jumps.forEach(a => {
          const on = a.getAttribute('href') === '#' + e.target.id;
          a.classList.toggle('active', on);
          if (on) a.parentElement.scrollLeft = a.offsetLeft - 16;
        });
      });
    }, { rootMargin: document.body.dataset.page === 'faq' ? '-26% 0px -72% 0px' : '-45% 0px -50% 0px' });
    jumps.forEach(a => { const s = document.querySelector(a.getAttribute('href')); if (s) spy.observe(s); });
  }

  // 스크롤 등장 효과
  const io = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach(el => io ? io.observe(el) : el.classList.add('in'));
})();
