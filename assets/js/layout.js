// 공통 머리말·꼬리말 — 메뉴, 연락처, 회사 정보는 여기 한 곳만 고치면 모든 페이지에 반영됩니다.
// 각 페이지: <body data-page="home|fleet|services|about|quote|faq"> + <div id="layout-top"></div> ... <div id="layout-bottom"></div>
(function () {
  const SITE = {
    tel: '02-3141-8500',
    telRaw: '0231418500',
    email: 'hongiktour@gmail.com',
    hanagaeUrl: 'https://hongiktour.vercel.app/',
    hanagaeOpen: Date.now() >= Date.parse('2027-03-01T00:00:00+09:00'),   // 겨울 휴운이 끝나는 날. 다음 휴운 때는 이 줄만 고칩니다
    menu: [
      { key: 'services', label: '서비스', href: 'services.html' },
      { key: 'fleet', label: '차량 안내', href: 'fleet.html' },
      { key: 'travel', label: '여행상품', href: 'travel.html' },
      { key: 'about', label: '회사소개', href: 'about.html' },
      { key: 'quote', label: '견적 문의', href: 'quote.html' },
      { key: 'faq', label: '자주 묻는 질문', href: 'faq.html' },
    ],
    offices: [
      { name: '서울 사무소', addr: '서울시 마포구 서강로 137', detail: '신촌 코업레지던스 15층 1501호' },
      { name: '본사·차고지', addr: '경기도 고양시 덕양구 동헌로 321-44', detail: '(대자동)', tel: '031-969-0984(5)', telRaw: '0319690984' },
    ],
    biz: [
      '<b>(주)홍익관광복지재단</b> · 대표이사 전인자 · 사업자등록번호 312-81-15332 · 전세버스',
      '<b>(주)홍익여행사</b> · 대표이사 전인자 · 사업자등록번호 105-81-78286 · 여행알선',
    ],
  };
  window.HONGIK_SITE = SITE;

  const page = document.body.dataset.page || '';
  const isQuote = page === 'quote';
  const ICON = {
    tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
    kakao: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.9 5.3 4.7 6.7l-1 3.6c-.1.3.3.6.6.4l4.2-2.8c.5.1 1 .1 1.5.1 5.5 0 10-3.6 10-8S17.5 3 12 3z"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>',
  };
  const logo = `<a href="index.html" class="logo" aria-label="(주)홍익관광복지재단, (주)홍익여행사 홈"><span class="logo-mark">H</span><span class="logo-text"><strong><b>(주)홍익관광복지재단</b><i> / </i><b>(주)홍익여행사</b></strong><span>HONGIK TOUR · 1987</span></span></a>`;
  const nav = SITE.menu.map(m => `<a href="${m.href}"${m.key === page ? ' class="active" aria-current="page"' : ''}>${m.label}</a>`).join('');

  const top = document.getElementById('layout-top');
  if (top) top.outerHTML = `
  <div class="topbar">
    <div class="container">
      <a class="hanagae" href="${SITE.hanagaeUrl}" target="_blank" rel="noopener"><span class="badge">${SITE.hanagaeOpen ? '운행중' : '3월 운행'}</span> <b>하나개 해수욕장 셔틀버스</b> ${SITE.hanagaeOpen ? '예약하기' : '안내 보기'} →</a>
      <a class="tel" href="mailto:${SITE.email}">${SITE.email}</a>
    </div>
  </div>
  <header class="site-header" id="header">
    <div class="container">
      ${logo}
      <nav class="nav" id="nav" aria-label="주 메뉴">${nav}</nav>
      <div class="header-cta">
        <a class="header-tel" href="tel:${SITE.telRaw}"><small>대표전화</small><strong>${SITE.tel}</strong></a>
        ${isQuote ? '' : '<a class="btn btn-primary" href="quote.html">견적 문의</a>'}
        <button class="menu-toggle" id="menuToggle" aria-label="메뉴 열기" aria-expanded="false"><span></span><span></span><span></span></button>
      </div>
    </div>
  </header>`;

  const bottom = document.getElementById('layout-bottom');
  if (bottom) bottom.outerHTML = `
  <footer class="site-footer">
    <div class="container">
      <div class="footer-top">
        <div>
          ${logo}
          <a class="footer-tel" href="tel:${SITE.telRaw}">${SITE.tel}</a>
          <a href="mailto:${SITE.email}">${SITE.email}</a>
        </div>
        <div>
          <h4>서비스</h4>
          <ul>
            <li><a href="services.html#charter">기업 전세버스</a></li>
            <li><a href="services.html#commute">통근·통학 셔틀</a></li>
            <li><a href="services.html#vip">VIP 의전·행사</a></li>
            <li><a href="fleet.html?type=lift">휠체어 리프트 버스</a></li>
            <li><a href="services.html#tour">관광·여행</a></li>
          </ul>
        </div>
        <div>
          <h4>안내</h4>
          <ul>
            <li><a href="fleet.html">차량 안내</a></li>
            <li><a href="travel.html">여행상품</a></li>
            <li><a href="about.html">회사소개</a></li>
            <li><a href="quote.html">견적 문의</a></li>
            <li><a href="check.html">견적 확인하기</a></li>
            <li><a href="faq.html">자주 묻는 질문</a></li>
            <li><a href="${SITE.hanagaeUrl}" target="_blank" rel="noopener">하나개 셔틀 예약</a></li>
          </ul>
        </div>
        <div>
          <h4>오시는 길</h4>
          <ul>${SITE.offices.map(o => `<li><b style="color:#fff">${o.name}</b><br />${o.addr}<br />${o.detail}${o.tel ? `<br /><a href="tel:${o.telRaw}">${o.tel}</a>` : ''}</li>`).join('')}</ul>
        </div>
      </div>
      <div class="footer-biz">
        ${SITE.biz.map(b => `<div>${b}</div>`).join('')}
        <div style="margin-top:14px">© <span id="year">2026</span> HONGIK TOUR. All rights reserved. · <a href="admin/" class="footer-admin">관리자</a></div>
      </div>
    </div>
  </footer>
  ${isQuote ? '' : `
  <div class="quick" aria-label="빠른 문의">
    <a class="q-quote" href="quote.html" aria-label="견적 문의"><span>견적 문의</span>${ICON.doc}</a>
    <a class="q-kakao" href="#" data-kakao aria-label="카카오톡 상담"><span>카카오톡 상담</span>${ICON.kakao}</a>
    <a class="q-tel" href="tel:${SITE.telRaw}" aria-label="전화 문의"><span>${SITE.tel}</span>${ICON.tel}</a>
  </div>`}
  <nav class="mobile-bar" aria-label="빠른 문의">
    <a href="tel:${SITE.telRaw}">${ICON.tel}전화</a>
    <a href="#" data-kakao>${ICON.kakao}카톡</a>
    <a class="m-quote" href="${isQuote ? '#quoteForm' : 'quote.html'}">${isQuote ? '견적 작성' : '견적 문의'}</a>
  </nav>`;

  // 직원(관리자)이 로그인한 상태면 모든 화면에 '관리자 화면' 버튼 — 고객에게는 안 보임
  try {
    const raw = localStorage.getItem('sb-vcrwjtswpgmoauzzuwpb-auth-token');
    const s = raw && JSON.parse(raw);
    const exp = s && (s.expires_at || (s.currentSession && s.currentSession.expires_at));
    const hasRefresh = s && (s.refresh_token || (s.currentSession && s.currentSession.refresh_token));
    if (s && (hasRefresh || (exp && exp * 1000 > Date.now()))) {
      document.body.insertAdjacentHTML('beforeend', '<a class="staff-admin-btn" href="admin/">🔧 관리자 화면</a>');
    }
  } catch (e) { /* 저장소를 못 읽으면 버튼 없이 */ }
})();
