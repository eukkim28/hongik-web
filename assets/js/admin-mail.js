// 홍익관광복지재단 관리자 — 오늘 할 일 › 답장할 메일 (hongiktour@gmail.com)
// 목록은 Apps Script(tools/estimate-mail.gs, action:'inbox')가 Gmail에서 그때그때 읽어 줌. 메일 내용은 우리 DB에 저장하지 않음
// 처리함 표시만 mail_done(thread_id, last_at)에 저장. 그 뒤에 새 메일이 오면 다시 나옴
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc, toast } = A;
  const KEEP = 3 * 60 * 1000, FREE = /^(gmail|naver|daum|hanmail|kakao|nate|hotmail|outlook|yahoo|icloud|live|korea|me|msn)\.|(^|\.)[a-z]{2,4}\.(go|sc|es|ms|hs)\.kr$/;   // 공용 주소와 교육청 주소(여러 학교가 같이 씀)는 정확히 같을 때만
  // 답장할 필요가 없는 안내 메일(계산서·명세서·알림): 숨기지 않고 아래에 접어 둠. 회신(Re:)이거나 문의·거래처 주소면 사람 메일로 봄
  const BOT_FROM = /@(.+\.)?(hometax\.go\.kr|makebill\.com|bill36524\.com|logisbill\.com|smileedi\.com|gabia\.com|nicepg\.co\.kr|alba\.co\.kr|sta\.or\.kr|s2b\.kr)$|@[^@]*(card|capital|bill|tax)\.(com|co\.kr|go\.kr)$|^(webmaster|admin|mailsender|service-?mail|notice|customer|help)@|notice@/;
  const BOT_SUBJ = /^\s*[([](광고|수신확인)[)\]]|이용대금 ?명세서|세금계산서.{0,12}(도착했|발행되|발행하였|발행 되)|로그인 ?되었습니다/;
  const isBot = m => !/^\s*(re|답장|회신) ?:/i.test(m.subject || '') && !match(m.mail) && (/발신 ?전용/.test(m.name) || BOT_FROM.test(m.mail) || BOT_SUBJ.test(m.subject || ''));
  let url = '', state = 'idle', rows = [], done = {}, people = null, made = {}, at = 0, busy = null, showDone = false, showBot = false;
  const tell = () => document.dispatchEvent(new Event('admin:mail'));
  const isDone = m => done[m.id] && new Date(done[m.id]) >= new Date(m.at);
  const days = s => { const d = Math.floor((Date.now() - new Date(s)) / 864e5); return d < 1 ? '오늘 받음' : d >= 3 ? `<b class="bad">${d}일 지남</b>` : `${d}일 지남`; };
  const dom = e => String(e || '').split('@')[1] || '';
  // 보낸 주소가 견적 문의·거래처에 있으면 연결 (같은 회사 주소도, 네이버·지메일 같은 공용 주소는 정확히 같을 때만)
  function match(mail) {
    const same = f => { const xs = f.filter(x => x.email); return xs.find(x => x.email === mail) || (dom(mail) && !FREE.test(dom(mail)) ? xs.find(x => dom(x.email) === dom(mail)) : null); };
    const q = same(A.quoteList().map(x => ({ id: x.id, name: x.org_name || x.contact_name, ref: x.ref_code, email: String(x.email || '').trim().toLowerCase() })));
    if (q) return { q: q.id, attr: `data-quote="${q.id}"`, label: `견적 문의 · ${q.name || q.ref}` };
    const c = same(people || []);
    return c ? { attr: `data-cl="${c.id}"`, label: `거래처 · ${c.name}`, c, exact: c.email === mail } : null;
  }
  A.mailUrl = id => `https://mail.google.com/mail/u/?authuser=hongiktour%40gmail.com#all/${encodeURIComponent(id)}`;
  // Apps Script에 물어보기 (로그인한 관리자만)
  async function call(body, ms) {
    if (!url) { const cfg = await sb.from('biz_settings').select('mail').eq('id', 1).maybeSingle(); url = (cfg.data && cfg.data.mail && cfg.data.mail.url) || ''; if (!url) throw new Error('메일 연결 없음'); }
    const { data: { session } } = await sb.auth.getSession(), stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms || 45000);
    try { const r = await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ session: session.access_token, ...body }), signal: stop.signal })).json(); if (!r.ok) throw new Error(r.error || '응답 오류'); return r; } finally { clearTimeout(timer); }
  }
  // 거래처와 주고받은 메일 (최근 것부터). 저장하지 않고 5분만 기억
  const seen = {};
  A.clientMails = async (id, force) => {
    if (!force && seen[id] && Date.now() - seen[id].t < 3e5) return seen[id].v;
    const emails = await A.clientEmails(id); if (!emails.length) return { state: 'noaddr', list: [] };
    try {
      const ago = h => new Date(Date.now() - h * 36e5).toISOString();
      const r = DEMO ? { mails: [{ id: 'aaaaaaaa11', subject: 'Re: 워크숍 버스 견적', text: '보내 주신 견적서 확인했습니다. 내부 결재 후 연락드리겠습니다.', at: ago(30), mine: false, n: 4 }, { id: 'aaaaaaaa12', subject: '10월 운행 세금계산서', text: '세금계산서 발행해 보내 드립니다.', at: ago(700), mine: true, n: 2 }] } : await call({ action: 'history', emails: emails.slice(0, 12) });
      if (!Array.isArray(r.mails)) throw new Error('응답 오류');
      seen[id] = { t: Date.now(), v: { state: 'ok', list: r.mails } }; return seen[id].v;
    } catch (e) { console.warn('client mails', e); return { state: 'err', list: [] }; }
  };
  const day = s => { const d = new Date(s); return `${d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '년 '}${d.getMonth() + 1}월 ${d.getDate()}일`; };
  A.mailLine = (m, short) => `<a class="cp-mline${short ? ' short' : ''}" href="${A.mailUrl(m.id)}" target="_blank" rel="noopener"><span><b>${day(m.at)}</b> ${m.mine ? '우리가 보냄' : '상대가 보냄'}</span><strong>${esc(m.subject || '(제목 없음)')}</strong>${m.text ? `<small>${esc(m.text)}</small>` : ''}</a>`;
  A.clientMailLine = async id => { const r = await A.clientMails(id), m = r.list[0]; return m ? `<p class="dc-brief-h">마지막 메일 <small>누르면 열립니다</small></p>${A.mailLine(m, true)}` : ''; };
  // 메일을 주고받은 분들 (거래처 미리 넣기용)
  A.mailSenders = async tick => {
    if (DEMO) return [{ mail: 'park@example-school.kr', name: '박행정', org: '(예시) 한들초등학교', phone: '032-123-4567', n: 6, at: new Date().toISOString(), subject: '2027년 통학버스 견적', id: 'aaaaaaaa21', biz: true, sent: true, got: true }, { mail: 'choi@example.net', name: '최담당', org: '', phone: '', n: 1, at: new Date(Date.now() - 9e8).toISOString(), subject: '안내드립니다', id: 'aaaaaaaa22', biz: false, sent: false, got: true }, { mail: 'song@example.net', name: '(예시) 가람복지관', org: '', phone: '', n: 1, at: new Date(Date.now() - 9e9).toISOString(), subject: '홍익관광입니다', id: 'aaaaaaaa23', biz: false, sent: true, got: false, docs: ['견적서-가람복지관261103.hwp'] }];
    try {
      // 60개 대화씩, 두 묶음을 함께 읽음. 실패한 묶음은 세 번까지 다시 시도하고, 그래도 안 되면 그 묶음만 건너뜀
      const all = {}, pages = []; let next = 0, last = 30, n = 0, miss = 0;
      const lane = async () => {
        while (next < last) {
          const k = next++; let r = null;
          for (let t = 0; t < 3 && !r; t++) { try { r = await call({ action: 'people', start: k * 60 }, 90000); } catch (e) { console.warn('people', k, e); if (/너무 많이|too many/i.test(e.message)) { last = 0; break; } await new Promise(z => setTimeout(z, 2500)); } }
          if (!r) { miss++; continue; }
          pages[k] = r.people; n += r.threads || 0; tick(n);
          if (r.next === null || r.next === undefined) last = Math.min(last, k);
        }
      };
      await Promise.all([lane(), lane()]);
      if (!pages.some(Boolean)) return null;
      pages.filter(Boolean).forEach(list => list.forEach(p => { const o = all[p.mail]; if (!o) all[p.mail] = p; else { o.n += p.n; o.biz = o.biz || p.biz; o.sent = o.sent || p.sent; o.got = o.got || p.got; ['org', 'phone', 'name'].forEach(f => { if (!o[f]) o[f] = p[f]; }); o.docs = (o.docs || []).concat(p.docs || []).slice(0, 6); } }));   // 최근 묶음이 먼저
      const out = Object.values(all).filter(p => !BOT_FROM.test(p.mail)); out.miss = miss; return out;
    } catch (e) { console.warn('people', e); return null; }
  };
  async function load() {
    if (DEMO) {
      const ago = h => new Date(Date.now() - h * 36e5).toISOString();
      rows = [{ id: 'aaaaaaaa01', name: '(예시) 김담당', mail: 'kim@example.com', subject: '1월 워크숍 버스 견적 문의드립니다', text: '안녕하세요. 1월 15일 45명 워크숍으로 버스 2대가 필요합니다. 견적 부탁드립니다.', at: ago(5), n: 1, unread: true },
        { id: 'aaaaaaaa02', name: '(예시) 이과장', mail: 'lee@example.co.kr', subject: 'Re: 견적서 확인했습니다', text: '보내 주신 견적서 잘 받았습니다. 출발 시간을 30분 앞당길 수 있을까요?', at: ago(98), n: 3, unread: false }];
      rows.push({ id: 'aaaaaaaa03', name: '(예시) 카드사', mail: 'notice@examplecard.co.kr', subject: '이용대금 명세서 안내', text: '이번 달 이용대금 명세서입니다.', at: ago(30), n: 1, unread: true });
      state = 'ok'; at = Date.now(); return;
    }
    const cfg = await sb.from('biz_settings').select('mail').eq('id', 1).maybeSingle(); if (cfg.error) throw cfg.error;
    url = (cfg.data && cfg.data.mail && cfg.data.mail.url) || '';
    if (!url) { state = 'off'; return; }
    const { data: { session } } = await sb.auth.getSession(), stop = new AbortController(), timer = setTimeout(() => stop.abort(), 45000);
    try {
      const [r, d, c, b] = await Promise.all([
        fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ session: session.access_token, action: 'inbox' }), signal: stop.signal }).then(x => x.json()),
        sb.from('mail_done').select('thread_id,last_at').gte('last_at', new Date(Date.now() - 20 * 864e5).toISOString()),
        A.clientPeople(), sb.from('biz_documents').select('id,mail_thread').not('mail_thread', 'is', null)]);
      if (!r.ok || !Array.isArray(r.mails)) throw new Error(r.error || '응답 오류');
      if (d.error || b.error) throw (d.error || b.error);
      rows = r.mails.map(m => ({ ...m, name: String(m.name || '').replace(/^[\\"\s]+|[\\"\s]+$/g, '') })); done = Object.fromEntries(d.data.map(x => [x.thread_id, x.last_at]));
      if (A.fillContactNames) A.fillContactNames(rows).catch(e => console.warn('contact name', e));   // 이름 없던 담당자는 메일에 온 이름으로
      people = c; made = Object.fromEntries(b.data.map(x => [x.mail_thread, x.id]));
      state = 'ok'; at = Date.now();
    } finally { clearTimeout(timer); }
  }
  A.loadMail = force => {
    if (busy || (!force && state === 'ok' && Date.now() - at < KEEP)) return busy;
    if (state !== 'ok') state = 'load';
    busy = load().catch(e => { console.warn('mail', e); if (state === 'ok') toast('메일을 새로 불러오지 못했습니다.'); else state = 'err'; }).finally(() => { busy = null; tell(); });
    tell(); return busy;
  };
  const line = (m, off) => {
    const k = match(m.mail);
    return `<div class="td-row td-mail${off ? ' off' : ''}"><span class="td-l">${days(m.at)}</span><span class="td-m"><b>${esc(m.name || m.mail)}</b>${k ? ` <button type="button" class="td-tag" ${k.attr}>${esc(k.label)}</button>` : ''}<span class="td-sub">${esc(m.subject || '(제목 없음)')}</span><small>${esc(m.text)}</small>${m.name ? `<small class="td-ad">${esc(m.mail)}</small>` : ''}</span>
      <span class="td-r">${off ? `<button type="button" class="a-btn" data-mundo="${esc(m.id)}">되돌리기</button>` : `<a class="a-btn td-re" href="https://mail.google.com/mail/u/?authuser=hongiktour%40gmail.com#all/${encodeURIComponent(m.id)}" target="_blank" rel="noopener">✉️ 답장하기</a>${isBot(m) ? '' : `<button type="button" class="a-btn td-mk" data-mquote="${esc(m.id)}">🧾 견적서 ${made[m.id] ? '열기' : '만들기'}</button>`}<button type="button" class="a-btn" data-mdone="${esc(m.id)}">처리함</button>`}</span></div>`;
  };
  A.mailSec = () => {
    if (state === 'off') return null;
    const left = rows.filter(m => !isDone(m)), bots = left.filter(isBot).sort((a, b) => b.at.localeCompare(a.at)), list = left.filter(m => !isBot(m)).map(m => [m, match(m.mail) ? 1 : 0]).sort((a, b) => b[1] - a[1] || b[0].at.localeCompare(a[0].at)).map(x => x[0]), old = rows.filter(isDone);
    const again = `<button type="button" class="a-btn" data-mload${busy ? ' disabled' : ''}>${busy ? '불러오는 중…' : '↻ 새로고침'}</button>`;
    const html = state === 'err' ? `<p class="td-none">메일을 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.</p><div class="td-mfoot">${again}</div>`
      : state !== 'ok' ? '<p class="td-none">Gmail에서 메일을 불러오는 중입니다…</p>'
      : `${list.length ? `<div class="td-list">${list.map(m => line(m)).join('')}</div>` : '<p class="td-none">답장할 메일이 없습니다.</p>'}<div class="td-mfoot">${again}${bots.length ? `<button type="button" class="a-btn" data-mbot>${showBot ? '안내 메일 접기' : `계산서·명세서·안내 메일 ${bots.length}건 보기`}</button>` : ''}${old.length ? `<button type="button" class="a-btn" data-mold>${showDone ? '처리한 메일 접기' : `처리한 메일 ${old.length}건 보기`}</button>` : ''}</div>${showBot && bots.length ? `<h3 class="td-h3">계산서·명세서·안내 메일</h3><div class="td-list">${bots.map(m => line(m)).join('')}</div>` : ''}${showDone && old.length ? `<h3 class="td-h3">처리한 메일</h3><div class="td-list">${old.map(m => line(m, true)).join('')}</div>` : ''}<p class="td-none">최근 14일 동안 받은 메일 중 아직 답장하지 않은 것만 나옵니다. 광고는 빠지고, 계산서와 카드 명세서 같은 안내 메일은 건수에 넣지 않고 접어 둡니다. 처리함을 눌러도 Gmail의 메일은 지워지지 않습니다.</p>`;
    return { id: 'mail', icon: '✉️', title: '답장할 메일', n: state === 'ok' ? list.length : 0, badge: state === 'ok' ? '' : state === 'err' ? '!' : '…', unit: '건', sub: 'hongiktour@gmail.com', html };
  };
  document.getElementById('tdPanel').addEventListener('click', async e => {
    const b = e.target.closest('[data-mquote], [data-mdone], [data-mundo], [data-mload], [data-mold], [data-mbot]'); if (!b) return;
    if (b.dataset.mload !== undefined) return void A.loadMail(true);
    if (b.dataset.mbot !== undefined) { showBot = !showBot; return tell(); }
    if (b.dataset.mold !== undefined) { showDone = !showDone; return tell(); }
    if (b.dataset.mquote) {   // 보낸 분의 이름·이메일을 채워 견적서 화면으로
      const m = rows.find(x => x.id === b.dataset.mquote); if (!m) return;
      if (made[m.id]) return A.openDocById(made[m.id]);
      const k = match(m.mail) || {}, q = k.q && A.quoteList().find(x => x.id === k.q); at = 0;   // 돌아오면 '열기'로 바뀌게 새로 읽음
      if (q) return A.newDocFromQuote({ ...q, email: m.mail, mail_thread: m.id });
      return A.newDocForClient({ id: (k.c && k.c.id) || null, name: (k.c && k.c.name) || m.org || '', manager: (k.exact && k.c.manager) || m.name || '', phone: (k.exact && k.c.phone) || m.phone || '', email: m.mail, thread: m.id }, 'estimate');
    }
    const id = b.dataset.mdone || b.dataset.mundo, m = rows.find(x => x.id === id); if (!m) return;
    b.disabled = true;
    if (!DEMO) {
      const { error } = await (b.dataset.mdone ? sb.from('mail_done').upsert({ thread_id: id, last_at: m.at, done_at: new Date().toISOString() }) : sb.from('mail_done').delete().eq('thread_id', id));
      if (error) { b.disabled = false; return toast('저장하지 못했습니다: ' + error.message); }
    }
    if (b.dataset.mdone) done[id] = m.at; else delete done[id];
    toast(b.dataset.mdone ? '처리함으로 옮겼습니다.' : '다시 답장할 메일에 넣었습니다.'); tell();
  });
})();
