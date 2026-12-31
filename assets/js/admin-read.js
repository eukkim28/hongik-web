// 홍익관광복지재단 관리자 — 사업자등록증·고유번호증에서 번호·대표자·주소 읽기
// 모두 이 브라우저 안에서 처리함(서류를 밖으로 보내지 않음). 홈택스 PDF는 글자를 그대로, 사진·스캔은 글자 인식(OCR)으로
(function () {
  const A = window.HADMIN; if (!A) return;
  const V = new URL('../vendor/', document.currentScript.src).href;
  // '상        호'처럼 벌어진 이름표도 찾도록 글자 사이 공백(과 인식 잡티)을 허용
  const lab = (...ws) => new RegExp('^[^가-힣A-Za-z0-9]*(?:' + ws.map(w => [...w].map(c => c.replace(/[()]/, '\\$&')).join('[\\s_.,、·|\'-]*')).join('|') + ')\\s*(?:\\([^)]*\\))?\\s*[:：;.]?\\s*(.*)$');
  const NAME = lab('법인명(단체명)', '상호(법인명)', '상호', '법인명', '단체명', '기관명'), CEO = lab('성명(대표자)', '대표자(관리인)', '대표자성명', '대표자', '성명'),
    ADDR = lab('사업장소재지', '소재지'), HQ = lab('본점소재지', '본점'), STOP = lab('사업의종류', '업태', '종목', '본점소재지', '본점', '사업자의주소', '발급사유', '교부사유', '개업연월일', '개업일', '생년월일', '공동사업자', '법인등록번호', '주류', '사업자단위', '전자세금', '상호', '성명', '대표자', '단체명', '법인명', '유의사항');
  const CUT = /\s*(?:생\s*년\s*월\s*일|주\s*민\s*등\s*록|개\s*업\s*연?\s*월\s*일|법\s*인\s*등\s*록).*$/;
  const dash = d => `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
  // 사업자번호 검사 숫자: 한 글자라도 잘못 읽으면 대부분 걸러짐
  function valid(d) {
    if (!/^\d{10}$/.test(d)) return false; const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
    let s = w.reduce((a, x, i) => a + x * d[i], 0) + Math.floor(d[8] * 5 / 10); return (10 - s % 10) % 10 === +d[9];
  }
  const clean = s => s.replace(CUT, '').replace(/[|_"'`~]+/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,)])/g, '$1').replace(/\(\s+/g, '(').trim();
  function parse(lines) {
    const r = { biz_no: '', ok: false, name: '', ceo: '', address: '' }, nums = [];
    lines.forEach(t => { for (const m of t.matchAll(/(?<!\d)(\d{3})\s*[-–—~.]?\s*(\d{2})\s*[-–—~.]?\s*(\d{5})(?!\d)/g)) nums.push({ d: m[1] + m[2] + m[3], l: /번\s*호/.test(t) && !/법\s*인\s*등\s*록/.test(t) }); });
    const n = nums.find(x => valid(x.d) && x.l) || nums.find(x => valid(x.d)) || nums.find(x => x.l); if (n) { r.biz_no = dash(n.d); r.ok = valid(n.d); }
    let hq = '';
    const block = i => {   // 주소는 여러 줄일 수 있음: 다음 이름표가 나올 때까지 이어 붙임
      let s = (ADDR.exec(lines[i]) || HQ.exec(lines[i]))[1];
      for (let k = i + 1; k < lines.length && k < i + 4; k++) {
        const t = lines[k]; if (STOP.test(t) || /[:：]/.test(t) || !/[가-힣]/.test(t)) break;
        const inParen = (s.match(/\(/g) || []).length > (s.match(/\)/g) || []).length; if (!inParen && !/^\s*[(\d]|[동층호실관]/.test(t)) break;
        s += (inParen ? '' : ' ') + t.trim();
      }
      return clean(s);
    };
    lines.forEach((t, i) => {
      let m;
      if (!r.name && (m = NAME.exec(t)) && clean(m[1])) r.name = clean(m[1]);
      if (!r.ceo && (m = CEO.exec(t)) && clean(m[1])) r.ceo = clean(m[1]).replace(/^[:：\s]+/, '');
      if (!r.address && ADDR.test(t)) r.address = block(i);
      if (!hq && HQ.test(t)) hq = block(i);
    });
    if (!r.address) r.address = hq;
    if (!/[가-힣A-Za-z]{2}/.test(r.ceo) || r.ceo.length > 40) r.ceo = '';
    if (/^(?:[가-힣]\s){1,3}[가-힣]$/.test(r.ceo)) r.ceo = r.ceo.replace(/\s/g, '');
    if (!/[가-힣]{2,}.*\d/.test(r.address)) r.address = '';
    return r;
  }
  let pdfLib, ocrLib; const seen = [];   // seen: 마지막에 인식한 줄(점검용)
  const pdf = () => (pdfLib = pdfLib || import(V + 'pdfjs/pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = V + 'pdfjs/pdf.worker.min.mjs'; return m; }));
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('LIB')); document.head.append(s); });
  const ocr = () => (ocrLib = ocrLib || (window.Tesseract ? Promise.resolve() : script(V + 'ocr/tesseract.min.js')).catch(e => { ocrLib = null; throw e; }));
  async function recognize(canvas) {
    await ocr();
    seen.length = 0; const w = await window.Tesseract.createWorker('kor', 1, { workerPath: V + 'ocr/worker.min.js', corePath: V + 'ocr', langPath: V + 'ocr', gzip: true });
    try {
      const run = async psm => { await w.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: '1' }); const ls = (await w.recognize(canvas)).data.text.split('\n').map(x => x.trim()).filter(Boolean); seen.push(ls); return parse(ls); };
      const a = await run('6'); if (a.ok && a.ceo && a.address) return a;
      const b = await run('4'), best = {}; for (const k of ['name', 'ceo', 'address']) best[k] = a[k] || b[k];
      const n = a.ok || !b.biz_no ? a : b; return { ...best, biz_no: n.biz_no, ok: n.ok };
    } finally { w.terminate(); }
  }
  // 사진은 가로 2200 안팎의 흑백으로 맞춤 (작으면 키움)
  function gray(src, W, H) {
    const k = Math.min(3, 2200 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.filter = 'grayscale(1) contrast(1.25)'; x.drawImage(src, 0, 0, c.width, c.height); return c;
  }
  async function readPdf(blob, photo) {
    const lib = await pdf(), task = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), cMapUrl: V + 'pdfjs/cmaps/', cMapPacked: true, wasmUrl: V + 'pdfjs/wasm/' }), doc = await task.promise;
    try {
      const page = await doc.getPage(1), items = (await page.getTextContent()).items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5] })).sort((a, b) => b.y - a.y);
      const rows = []; items.forEach(i => { const l = rows[rows.length - 1]; if (l && Math.abs(l.y - i.y) <= 4) l.xs.push(i); else rows.push({ y: i.y, xs: [i] }); });
      const r = parse(rows.map(l => l.xs.sort((a, b) => a.x - b.x).map(i => i.s).join(' ')));
      if (r.biz_no || !photo) return r;
      const v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 2200 / Math.max(v1.width, v1.height) }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise;
      return await recognize(gray(c, c.width, c.height));
    } finally { task.destroy(); }
  }
  // photo=false 이면 오래 걸리는 글자 인식은 하지 않음
  // PDF의 모든 쪽을 그림 주소로 (휴대폰은 PDF를 화면 안에 못 보여 줌)
  A.pdfImages = async (blob, wide = 1700) => {
    const lib = await pdf(), task = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), cMapUrl: V + 'pdfjs/cmaps/', cMapPacked: true, wasmUrl: V + 'pdfjs/wasm/' }), doc = await task.promise, out = [];
    try {
      for (let n = 1; n <= Math.min(doc.numPages, 20); n++) {
        const page = await doc.getPage(n), vp = page.getViewport({ scale: wide / page.getViewport({ scale: 1 }).width }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise; out.push(c.toDataURL('image/jpeg', .88));
      }
      return out;
    } finally { task.destroy(); }
  };
  A.readBiz = async (blob, photo = true) => {
    if (blob.type === 'application/pdf') return readPdf(blob, photo);
    if (!photo) return null;
    const b = await createImageBitmap(blob); try { return await recognize(gray(b, b.width, b.height)); } finally { b.close(); }
  };
  A.readBiz.seen = seen; A.readBiz.parse = parse; A.readBiz.valid = valid;
})();
