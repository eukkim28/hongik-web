// 견적 요청 접수증: 화면 요약 · 출력 · PDF 저장이 같은 내용을 씀 (외부 프로그램 없이 직접 그림)
// rows: [{ k: '일정', v: '글' }, { k: '가는 편', stops: [{ role: '출발'|'경유지'|'도착', no, name, time, must, sub }] }]
(() => {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function html(rows) {
    const stop = s => `<li class="${s.role === '경유지' ? 'mid' : 'end'}">
      <span class="dr-mark">${s.role === '경유지' ? s.no : s.role}</span>
      <div><b>${s.role === '경유지' ? `<small>경유지</small> ` : ''}${esc(s.name)}</b>
        ${s.time ? `<span class="dr-time">${esc(s.time)}${s.must ? ' <em>꼭 지켜야 함</em>' : ''}</span>` : ''}
        ${s.sub ? `<span class="dr-sub">${esc(s.sub)}</span>` : ''}</div></li>`;
    return rows.map(r => `<div><dt>${esc(r.k)}</dt><dd>${r.stops ? `<ol class="done-route">${r.stops.map(stop).join('')}</ol>` : esc(r.v)}</dd></div>`).join('');
  }

  // ---------- A4 종이에 그리기 ----------
  const SCALE = 2;
  const INK = '#0F1B33', TEXT = '#2B3547', MUTED = '#66718A', LINE = '#DDE2EC', BLUE = '#2F4BC7', RED = '#C5221F', SOFT = '#F3F5FA';

  // 한 장에 들어가도록 글자를 조금씩 줄여 보고(최대 약 20%), 그래도 넘치면 원래 크기로 여러 장
  async function draw(data) {
    for (const z of [1, 1.12, 1.25]) { const pages = await drawAt(data, z); if (pages.length === 1) return pages; }
    return drawAt(data, 1);
  }
  // 휴대폰용 이미지: 좁고 긴 한 장. 먼저 높이를 재고 그 높이로 다시 그림
  async function drawTall(data) {
    const end = {}; await drawAt(data, 1, 8000, end);
    return (await drawAt(data, 1, Math.ceil(end.y) + 130))[0];
  }
  async function drawAt({ code, at, rows }, zoom, tall, end) {
    const W = tall ? 520 : 794 * zoom, H = tall || 1123 * zoom, M = tall ? 34 : 64, LABEL = tall ? 92 : 118, PX = end ? .05 : SCALE;
    const family = getComputedStyle(document.body).fontFamily;
    const all = '홍익관광견적요청접수증번호일경유지출발도착꼭켜야함문의대표전화' + code + at + rows.map(r => r.k + (r.v || '') + (r.stops || []).map(s => s.role + s.name + (s.time || '') + (s.sub || '')).join('')).join('');
    if (document.fonts && document.fonts.load) await Promise.all([500, 700, 800].map(w => document.fonts.load(`${w} 16px ${family}`, all))).catch(() => {});
    const pages = []; let c, y;
    const font = (size, weight = 500) => { c.font = `${weight} ${size}px ${family}`; };
    const text = (s, x, yy, size, weight, color, align = 'left') => { font(size, weight); c.fillStyle = color; c.textAlign = align; c.fillText(s, x, yy); };
    const rule = (yy, color = LINE, h = 1) => { c.fillStyle = color; c.fillRect(M, yy, W - M * 2, h); };
    // 폭에 맞춰 줄 나누기 (띄어쓰기 우선, 긴 낱말은 글자 단위)
    const wrap = (s, max, size, weight) => {
      font(size, weight); const out = [];
      String(s).split('\n').forEach(p => {
        let line = '';
        p.split(/(\s+)/).forEach(word => {
          if (c.measureText(line + word).width <= max) { line += word; return; }
          if (line.trim()) out.push(line.trimEnd());
          line = '';
          [...word.trimStart()].forEach(ch => { if (c.measureText(line + ch).width > max) { out.push(line); line = ''; } line += ch; });
        });
        out.push(line.trimEnd());
      });
      return out;
    };
    const page = first => {
      const cv = document.createElement('canvas'); cv.width = Math.round((tall ? W : 794) * PX); cv.height = Math.round((tall ? H : 1123) * PX);
      c = cv.getContext('2d'); c.scale(PX / zoom, PX / zoom); c.textBaseline = 'alphabetic';
      c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); pages.push(cv);
      if (first) {
        text('홍익관광', M, 84, 17, 800, BLUE);
        text('견적 요청 접수증', M, 122, 30, 800, INK);
        text(`접수일 ${at}`, W - M, 122, 14, 500, MUTED, 'right');
        rule(142, INK, 2);
        c.fillStyle = SOFT; c.fillRect(M, 162, W - M * 2, 68);
        text('접수번호', M + 22, 202, 15, 700, MUTED);
        let size = 24; font(size, 800); while (c.measureText(code).width > W - M * 2 - 150 && size > 14) font(--size, 800);
        text(code, M + 118, 205, size, 800, INK);
        y = 246;
      } else { text(`접수번호 ${code}`, M, 72, 13, 600, MUTED); rule(86); y = 90; }
    };
    const BOTTOM = tall ? Infinity : H - 118, X = M + LABEL, MAX = W - M - X;
    const room = h => { if (y + h > BOTTOM) { page(false); return true; } return false; };

    page(true);
    rows.forEach((r, i) => {
      if (r.stops) {
        const label = () => text(r.k, M, y + 27, 15, 700, MUTED);
        const blocks = r.stops.map(s => {
          const name = wrap(s.name, MAX - 62, 17, 700), sub = s.sub ? wrap(s.sub, MAX - 62, 13.5, 500) : [];
          return { s, name, sub, h: 12 + name.length * 24 + (s.time ? 22 : 0) + sub.length * 20 + 6 };
        });
        room(blocks[0].h + 16); y += 4; label();
        blocks.forEach((b, n) => {
          if (room(b.h)) { y += 4; label(); }
          const mid = b.s.role === '경유지', cx = X + 22, cy = y + 21;
          if (n < blocks.length - 1 && y + b.h + blocks[n + 1].h <= BOTTOM) { c.fillStyle = LINE; c.fillRect(cx - 1, cy + 12, 2, b.h - 22); }
          c.beginPath();
          if (mid) { c.arc(cx, cy, 11, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 1.8; c.strokeStyle = BLUE; c.stroke(); text(String(b.s.no), cx, cy + 4.8, 13, 800, BLUE, 'center'); }
          else { if (c.roundRect) c.roundRect(cx - 22, cy - 12, 44, 24, 12); else c.rect(cx - 22, cy - 12, 44, 24); c.fillStyle = INK; c.fill(); text(b.s.role, cx, cy + 4.6, 13, 700, '#fff', 'center'); }
          let yy = y + 27;
          b.name.forEach(l => { text(l, X + 60, yy, 17, 700, INK); yy += 24; });
          if (b.s.time) { text(b.s.time, X + 60, yy - 1, 14.5, 700, BLUE); if (b.s.must) { font(14.5, 700); const w = c.measureText(b.s.time).width; text('꼭 지켜야 함', X + 70 + w, yy - 1, 13.5, 700, RED); } yy += 22; }
          b.sub.forEach(l => { text(l, X + 60, yy - 1, 13.5, 500, MUTED); yy += 20; });
          y += b.h;
        });
        y += 10;
      } else {
        const lines = wrap(r.v, MAX, 16, 600);
        room(Math.min(lines.length, 3) * 25 + 22);
        text(r.k, M, y + 29, 15, 700, MUTED); y += 29;
        lines.forEach(l => { if (y > BOTTOM) { page(false); y += 29; } text(l, X, y, 16, 600, TEXT); y += 25; });
        y -= 9;
      }
      if (i < rows.length - 1) rule(y);
    });
    if (end) { end.y = y; return pages; }
    pages.forEach((cv, i) => {
      c = cv.getContext('2d');
      rule(H - (tall ? 112 : 98));
      wrap('이 문서는 견적 요청이 접수되었음을 알려 드리는 확인용입니다. 금액과 운행 시간은 담당자가 따로 안내해 드립니다.', W - M * 2, 12.5, 500)
        .forEach((l, n) => text(l, M, H - (tall ? 88 : 74) + n * 18, 12.5, 500, MUTED));
      text('홍익관광 · 대표전화 02-3141-8500', M, H - 52, 13, 700, INK);
      if (pages.length > 1) text(`${i + 1} / ${pages.length}`, W - M, H - 52, 12.5, 500, MUTED, 'right');
    });
    return pages;
  }

  // 그림(JPEG)을 한 장씩 담은 PDF 만들기
  function toPdf(pages) {
    const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
    const put = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); len += b.length; };
    const obj = (n, ...body) => { offs[n] = len; put(`${n} 0 obj\n`); body.forEach(put); put('\nendobj\n'); };
    put('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
    pages.forEach((cv, i) => {
      const n = 3 + i * 3, bin = atob(cv.toDataURL('image/jpeg', .92).split(',')[1]), img = Uint8Array.from(bin, ch => ch.charCodeAt(0));
      const draw = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
      obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /I ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`);
      obj(n + 1, `<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`, img, '\nendstream');
      obj(n + 2, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    });
    const xref = len, count = 3 + pages.length * 3;
    put(`xref\n0 ${count}\n0000000000 65535 f \n` + offs.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join(''));
    put(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  const IN_APP = /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|Line\//i;
  function viewer(blob) {
    const r = new FileReader();
    r.onload = () => {
      const v = document.createElement('div'); v.className = 'img-view'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', '접수증 이미지');
      v.innerHTML = '<div class="img-view-bar"><b>이미지를 길게 누르면 저장됩니다</b><button type="button" class="q-modal-close" aria-label="닫기">×</button></div><img alt="견적 요청 접수증">';
      v.querySelector('img').src = r.result;
      v.querySelector('button').addEventListener('click', () => { v.remove(); document.body.style.overflow = ''; });
      document.body.append(v); document.body.style.overflow = 'hidden'; v.querySelector('button').focus();
    };
    r.readAsDataURL(blob);
  }

  // 화면에 접수증이 뜰 때 미리 그려 두고, 버튼을 누르면 바로 출력·저장
  function prepare(data) {
    const ready = draw(data).then(pages => {
      let sheet = document.getElementById('printSheet');
      if (!sheet) { sheet = document.createElement('div'); sheet.id = 'printSheet'; sheet.setAttribute('aria-hidden', 'true'); document.body.append(sheet); }
      sheet.replaceChildren(...pages.map(cv => { const i = new Image(); i.alt = ''; i.src = cv.toDataURL('image/png'); return i; }));
      return Promise.all([...sheet.children].map(i => i.decode().catch(() => {}))).then(() => pages);
    });
    const tall = drawTall(data).then(cv => new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('image')), 'image/png')));
    tall.catch(() => {});
    const file = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
    return {
      ready,
      // 이미지 저장: 아이폰은 공유창의 '이미지 저장'(사진첩), 그 밖에는 바로 내려받기.
      // 카카오톡 같은 앱 안의 창은 내려받기를 막으므로 이미지를 크게 띄워 길게 눌러 저장하게 함
      image: async () => {
        const blob = await tall, name = `홍익관광 접수증 ${data.code}.png`, ua = navigator.userAgent;
        const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), inApp = IN_APP.test(ua);
        if (ios && navigator.canShare) {
          const f = new File([blob], name, { type: 'image/png' });
          if (navigator.canShare({ files: [f] })) {
            try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
          }
        }
        if (inApp || ios) viewer(blob); else file(blob, name);
      },
      print: () => ready.then(() => window.print()),
      save: () => ready.then(pages => {
        file(toPdf(pages), `홍익관광 접수증 ${data.code}.pdf`);
      }),
    };
  }
  window.HRECEIPT = { html, prepare, toPdf, inApp: IN_APP.test(navigator.userAgent) };
})();
