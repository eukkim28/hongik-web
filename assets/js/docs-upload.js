// 손님 서류 첨부 (사업자등록증·고유번호증, 명함). 견적 문의와 견적 확인하기가 같이 씀. 관리자만 볼 수 있는 곳에 저장됨
(() => {
  const URL_ = 'https://vcrwjtswpgmoauzzuwpb.supabase.co/functions/v1/quote-docs', MAX = 8 * 1024 * 1024;
  const KINDS = [['biz', '사업자등록증 또는 고유번호증'], ['card', '명함']];
  const MSG = { TOO_BIG: '파일이 너무 큽니다. 8MB 이하로 올려 주세요.', BAD_FILE: '사진(JPG, PNG)이나 PDF 파일만 올릴 수 있습니다.', FULL: '더 올릴 수 없습니다. hongiktour@gmail.com으로 보내 주세요.', TOO_MANY: '잠시 후 다시 시도해 주세요.', NOT_FOUND: '접수 내역을 찾지 못했습니다.' };
  // 사진은 글자가 읽히는 크기로 줄이고 위치 정보 없이 새로 저장. PDF는 그대로
  async function prepare(file) {
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') { if (file.size > MAX) throw new Error('TOO_BIG'); return { blob: file, name: file.name, pdf: true }; }
    const src = URL.createObjectURL(file), img = new Image();
    try {
      await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src; });
      const k = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .86)); if (!blob) throw 0;
      return { blob, name: file.name.replace(/\.[^.]*$/, '') + '.jpg' };
    } catch (e) { throw new Error('BAD_FILE'); } finally { URL.revokeObjectURL(src); }
  }
  // box 안에 첨부 칸을 만듦. have = 이미 받은 종류
  function mount(box, { have = [], onChange } = {}) {
    const picked = {}; let busy = 0;
    box.innerHTML = KINDS.map(([k, n]) => `<div class="qd-row" data-k="${k}"><div class="qd-t"><b>${n}</b><span role="status"></span></div>
      <label class="qd-pick"><input type="file" accept="image/*,application/pdf" aria-label="${n} 파일 고르기" /><span>파일 고르기</span></label><button type="button" class="qd-del" aria-label="${n} 빼기" hidden>빼기</button></div>`).join('');
    const paint = (k, msg, bad) => {
      const r = box.querySelector(`[data-k="${k}"]`), p = picked[k], s = r.querySelector('.qd-t span');
      s.textContent = msg || (p ? p.name : have.includes(k) ? '받았습니다' : '사진이나 PDF'); s.className = bad ? 'bad' : p || have.includes(k) ? 'ok' : '';
      r.querySelector('.qd-pick span').textContent = p ? '다시 고르기' : have.includes(k) ? '새로 올리기' : '파일 고르기'; r.querySelector('.qd-del').hidden = !p;
    };
    KINDS.forEach(([k]) => paint(k));
    box.addEventListener('change', async e => {
      const r = e.target.closest('.qd-row'), f = e.target.files && e.target.files[0]; if (!r || !f) return;
      e.stopPropagation(); const k = r.dataset.k; e.target.value = ''; paint(k, '확인하는 중…'); busy++;
      try { picked[k] = await prepare(f); paint(k); } catch (x) { delete picked[k]; paint(k, MSG[x.message] || MSG.BAD_FILE, true); }
      busy--; if (onChange) onChange();
    });
    box.addEventListener('click', e => { const b = e.target.closest('.qd-del'); if (!b) return; const k = b.closest('.qd-row').dataset.k; delete picked[k]; paint(k); if (onChange) onChange(); });
    return {
      kinds: () => Object.keys(picked), busy: () => busy > 0,
      // 하나씩 보내고 보내지 못한 것만 남김. 돌려주는 값: { sent:[], failed:'이유' }
      async send(code, phone, source) {
        const sent = []; let failed = '';
        for (const k of Object.keys(picked)) {
          paint(k, '보내는 중…');
          try {
            const f = new FormData(); f.append('code', code); f.append('phone', phone); f.append('kind', k); f.append('source', source); f.append('file', picked[k].blob, picked[k].name);
            const key = window.HONGIK_SB.supabaseKey, r = await (await fetch(URL_, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}` }, body: f })).json();
            if (!r.ok) throw new Error(r.error);
            sent.push(k); have.push(k); delete picked[k]; paint(k);
          } catch (x) { failed = MSG[x.message] || '보내지 못했습니다. 잠시 후 다시 시도해 주세요.'; paint(k, failed, true); }
        }
        if (onChange) onChange();
        return { sent, failed };
      },
    };
  }
  window.HDOCS = { mount, prepare };
})();
