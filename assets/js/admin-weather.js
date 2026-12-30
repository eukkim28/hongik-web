// 홍익관광 관리자 — 오늘 할 일의 날씨 달력
// 예보는 서버 함수 weather-sync가 3시간마다 받아 weather_days에 쌓음(약 10일치, 앞의 2~3일은 1시간마다). 그 뒤 날짜는 기상청 30년 평균을 따로 표시
(function () {
  const A = window.HADMIN;
  if (!A) return;
  const { sb, DEMO, esc } = A;
  const pad = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, at = s => new Date(s + 'T00:00:00');
  const addD = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); }, today = () => iso(new Date()), DOW = '일월화수목금토';
  const PLACES = [['seoul', '서울'], ['goyang', '고양'], ['incheon', '인천'], ['hanagae', '인천 무의도 (하나개)', 'incheon'], ['suwon', '수원'], ['chuncheon', '춘천'], ['sokcho', '속초'], ['gangneung', '강릉'], ['pyeongchang', '평창 (대관령)'], ['jecheon', '제천 · 단양'], ['cheongju', '청주'], ['daejeon', '대전'], ['seosan', '서산 · 태안'], ['boryeong', '보령'], ['jeonju', '전주'], ['gwangju', '광주'], ['mokpo', '목포'], ['yeosu', '여수'], ['andong', '안동'], ['daegu', '대구'], ['gyeongju', '경주'], ['pohang', '포항'], ['busan', '부산'], ['jeju', '제주']];
  // 월별 [평균 최고, 평균 최저, 비·눈 온 날수, 눈 온 날수] — 기상청 평년값 1991~2020 (고양은 파주 2002~2020, 경주는 2011~2020)
  const NORM = { seoul: [[2.1,5.1,11,17.9,23.6,27.6,29,30,26.2,20.2,11.9,4.2],[-5.5,-3.2,1.9,8,13.5,18.7,22.3,22.9,17.7,10.6,3.5,-3.4],[3.3,3.4,4.7,6.5,6.8,7.6,13.3,11.8,6.5,4.8,6.4,4.2],[7.1,5.1,2.8,0.2,0,0,0,0,0,0,2.3,6.4]],
    goyang: [[1.8,5.2,11.2,17.9,23.8,27.5,28.8,29.9,26.1,20.3,11.6,3.2],[-10.6,-7.3,-1.9,4.1,10.7,16.5,20.8,21.2,15.1,6.5,-0.4,-8],[4.6,5.1,7,8.9,8.9,9.9,15.8,14.5,8.4,5.7,8.8,7.4],0],
    incheon: [[2.2,4.8,10.1,16.2,21.6,25.6,27.8,29.2,25.8,19.9,12,4.5],[-4.8,-2.8,2.1,7.9,13.1,18,21.8,22.9,18.1,11.4,4.3,-2.7],[5.9,5.2,5.9,7.9,8.4,9.5,15,12.4,8.1,6,8.6,7.7],[7.1,4.4,2,0.2,0,0,0,0,0,0,1.8,6.6]],
    suwon: [[2.8,5.6,11.3,18.2,23.6,27.5,29.3,30.3,26.4,20.4,12.5,4.9],[-6.6,-4.5,0.6,6.4,12.3,17.9,22.1,22.7,17.1,9.4,2.4,-4.2],[6.7,6.2,7,8,8.6,9.6,15.4,14,8.6,6.1,9,8.3],[6.9,5.3,2.2,0.1,0,0,0,0,0,0,1.8,6.8]],
    chuncheon: [[1.9,5.4,11.6,18.9,24.3,28.1,29.3,29.9,25.6,19.6,11.2,3.5],[-9.3,-6.7,-1.1,4.7,11.3,17,21.3,21.3,15.3,7.5,0.4,-6.6],[6.2,5.9,7.3,8.3,9.1,9.9,15.6,14,8.3,6,8,7.5],[8.8,6.3,3.9,0.2,0,0,0,0,0,0,1.8,6.7]],
    gangneung: [[5.3,7.1,11.7,17.9,22.7,25.4,28.1,28.6,24.6,20.3,14,7.7],[-2.7,-1.3,2.6,8.2,13.3,17.5,21.6,21.9,17,11.5,5.6,-0.5],[6.2,5.7,8.8,8.9,9.1,10.8,16,16.4,11.8,7.8,7.3,4.6],[6,6,4.3,0.3,0,0,0,0,0,0,0.9,2.9]],
    sokcho: [[4.2,6,10.6,16.5,20.9,23.5,26.7,27.5,24,19.5,13.1,6.6],[-3.8,-2.2,1.8,7.3,12.1,16.5,20.6,21.2,16.5,10.8,4.7,-1.5],[5.8,5.9,8.3,8.6,9.3,11.5,15.7,15.2,11.7,7,7.9,4.7],[5,5.1,4.1,0.2,0,0,0,0,0,0,0.7,2.2]],
    pyeongchang: [[-1.8,0.6,5.5,12.9,18.4,21.3,23.4,23.6,19.4,14.6,7.5,0.5],[-12.2,-10.1,-4.7,1.2,6.8,11.6,16.6,16.5,10.4,3.5,-2.6,-9.4],[9.4,8.9,11.2,10.4,10.8,12.9,17.8,18.1,13.1,8.9,10.2,8.5],[13,11.8,12,3.3,0.2,0,0,0,0,0.8,5.2,10.9]],
    daejeon: [[4.1,7,12.7,19.4,24.5,27.9,29.6,30.3,26.3,20.8,13.5,6.2],[-5.5,-3.6,1.1,6.9,12.8,18.1,22.2,22.5,17,9.4,2.8,-3.4],[8,7,8.3,8.3,8.2,9.9,16.4,14.8,9.1,6.1,8.5,9.3],[9.8,6,2.8,0.2,0,0,0,0,0,0.1,2.1,7.9]],
    jeonju: [[4.8,7.5,13,19.7,25,28.4,30.6,31.3,27.4,21.7,14.4,7.1],[-4.3,-2.8,1.4,6.9,12.7,18.2,22.7,22.9,17.4,10.1,3.9,-2.1],[8.3,6.9,9.4,8.7,8.9,10.3,16,15,9.3,6.6,8.9,9],[8.3,5,2.3,0.2,0,0,0,0,0,0,1.4,7.2]],
    gwangju: [[5.7,8.3,13.6,19.9,24.8,27.9,30,30.9,27.1,21.9,15,8],[-2.7,-1.5,2.4,7.8,13.4,18.7,22.8,23.2,18.2,11.2,5,-0.8],[10.1,8.2,8.8,8.9,9,10.2,15.1,15,9.6,6.8,8.8,10.2],[9.9,6.3,2.4,0.3,0,0,0,0,0,0,1.1,8.4]],
    yeosu: [[6.6,8.5,12.4,17.4,21.7,24.4,27.3,28.9,25.8,21.3,15.1,8.9],[-0.3,0.9,4.8,9.9,14.7,18.8,22.5,23.8,20,14.5,8.2,2],[4.9,5.7,8,8.8,9.6,10.5,13.8,12.1,9.2,4.8,6.1,5],[3.1,2.4,0.8,0,0,0,0,0,0,0,0.4,2.7]],
    daegu: [[5.9,8.8,14.2,20.6,25.7,28.7,30.8,31.3,27,22,14.9,7.9],[-2.9,-1.1,3.3,8.8,14.1,18.8,22.8,23.1,18,11.4,4.8,-1.2],[4.5,4.7,7.1,8.2,8.8,9.4,13.9,13.4,9.3,5.2,5.1,4.4],[4.2,2.2,1.4,0.1,0,0,0,0,0,0,0.5,3]],
    gyeongju: [[5.9,8.4,14.4,19.7,25.7,27.7,30.6,31.4,26.2,21.6,15.3,7.7],[-4.7,-3.1,1,6,11.7,17,21.4,21.9,16.2,9.3,3,-3.2],[5.1,6.8,7.6,9.8,7.7,9.6,12.8,13.7,12.2,6.7,6.8,5.4],0],
    pohang: [[6.7,9,13.3,19.1,23.5,25.8,29,29.5,25.5,21.4,15.4,8.9],[-1.5,0.2,4.2,9.6,14.4,18.6,22.5,23.3,18.9,13.1,6.6,0.5],[5.7,5.9,8.5,8.2,8.5,9.7,13.7,13.5,11.3,6.4,6.2,4.7],[2.1,2.2,1.1,0,0,0,0,0,0,0,0.2,1.5]],
    busan: [[8.2,10.2,13.8,18.2,22,24.6,27.5,29.5,26.4,22.5,16.6,10.4],[-0.1,1.5,5.3,10.1,14.6,18.3,22.1,23.7,19.8,14.5,8.3,2],[5.4,5.9,8.3,9.2,9.1,10.4,13.6,11.9,9.2,5.3,6,4.7],[1.4,1.2,0.5,0,0,0,0,0,0,0,0.1,0.9]],
    jeju: [[8.6,9.9,13.3,18,22.1,24.9,29.3,30.1,26.1,21.6,16.4,11],[3.7,4,6.6,10.8,15,19.1,23.7,24.8,20.9,15.7,10.4,5.6],[12.2,10.2,10.3,9.4,9.8,11.7,11.8,13.2,11.2,6.7,9.8,11.5],[7.2,4.2,1,0,0,0,0,0,0,0,0.4,5.3]],
    cheongju: [[3.4,6.4,12.5,19.6,24.8,28.2,30,30.6,26.4,20.7,13,5.4],[-5.8,-3.8,1,7,13.1,18.4,22.4,22.6,17,9.4,2.6,-3.7],[7.2,6.4,7.8,8.3,8.1,9.4,15.7,14,8.7,6.1,8.7,8.8],[9.1,5.5,2.8,0.3,0,0,0,0,0,0.1,2.2,8.5]],
    seosan: [[3.3,5.6,10.8,17.3,22.5,26.4,28.5,29.7,26.1,20.5,13,5.7],[-6.2,-4.9,-0.7,5,11.4,17,21.5,21.7,16.1,8.6,2.2,-3.7],[8.6,6.6,6.6,7.8,8,9.3,14.8,13.8,8.1,6.3,9.7,11.5],[11.2,6.2,2.7,0,0,0,0,0,0,0,2.7,9]],
    andong: [[4,7,12.6,19.5,24.7,27.9,29.5,30.1,25.8,20.5,13,5.9],[-7.2,-5.1,-0.2,5.5,11.2,16.5,21,21.2,15.5,8,1,-5.3],[4.9,4.9,7.2,8,8.7,9.6,14.2,13.9,9,5.7,6.2,5.5],[5.5,3.7,2.6,0.3,0,0,0,0,0,0,0.8,4.1]],
    boryeong: [[4.2,6.2,10.8,16.7,21.9,25.7,28.4,29.8,26.2,20.7,13.7,6.7],[-4.4,-3.3,0.4,5.7,11.7,17.1,21.9,22.3,16.9,10.1,4.1,-2],[8.1,6.4,7,7.5,8.1,8.6,13.8,12.1,7.8,6,8.7,10.8],[9.7,5.8,2,0.1,0,0,0,0,0,0,2.6,8]],
    jecheon: [[1.6,4.8,10.8,18.1,23.4,27.1,28.6,29.3,25.1,19.5,11.4,3.7],[-10.8,-8.3,-2.9,2.9,9.2,15.2,19.7,19.8,13.3,5.1,-1.6,-8.3],[6.6,6.3,8.2,8.5,8.8,9.7,16.7,14.5,9.6,5.8,8,7.2],[7.6,6.5,3.8,0.5,0,0,0,0,0,0.2,1.9,5.8]],
    mokpo: [[5.8,7.6,11.9,17.5,22.3,25.7,28.4,30,26.5,21.5,14.9,8.3],[-1.3,-0.6,2.9,8.2,13.5,18.5,22.7,23.5,19,12.7,6.6,0.7],[11,8.9,9,8.7,9.4,9.8,13.2,12.4,8.9,6.2,8.6,11.1],[9.5,5.6,1.9,0.1,0,0,0,0,0,0,1.2,7.8]] };
  const ICON = { sun: '☀️', part: '🌤️', cloud: '☁️', rain: '🌧️', snow: '🌨️', mix: '🌨️', storm: '⛈️', fog: '🌫️' }, WORD = { sun: '맑음', part: '구름 조금', cloud: '흐림', rain: '비', snow: '눈', mix: '비 또는 눈', storm: '천둥·번개', fog: '안개' };
  const symKey = s => /thunder/.test(s) ? 'storm' : /sleet/.test(s) ? 'mix' : /snow/.test(s) ? 'snow' : /rain/.test(s) ? 'rain' : /^fog/.test(s) ? 'fog' : /^clearsky|^fair/.test(s) ? 'sun' : /^partly/.test(s) ? 'part' : 'cloud';
  const hourIcon = (o, h) => { const k = symKey(o.s); return (k === 'sun' || k === 'part') && /night/.test(o.s) ? '🌙' : ICON[k]; };
  const deg = v => `${Math.round(v) || 0}°`, mm = v => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + 'mm';
  const WINDS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'], from = d => WINDS[Math.round(d / 45) % 8] + '풍';
  let place = 'seoul', start = '', sel = '', rows = {}, runs = {}, state = '', got = 0, key = '', tok = 0;
  try { const p = localStorage.getItem('hongik-weather-place'); if (PLACES.some(x => x[0] === p)) place = p; } catch (e) { /* 저장이 막힌 브라우저 */ }
  const week0 = () => { const t = at(today()); return addD(today(), -t.getDay()); };

  // 그 날짜의 예년 값: 달 가운데 값끼리 이어서 계산
  function normal(day) {
    const p = PLACES.find(x => x[0] === place), n = NORM[p[2] || p[0]], d = at(day), m = d.getMonth(), len = new Date(d.getFullYear(), m + 1, 0).getDate(), x = (d.getDate() - .5) / len - .5, o = (m + (x < 0 ? 11 : 1)) % 12, w = Math.abs(x), mix = a => a[m] * (1 - w) + a[o] * w;
    return { hi: mix(n[0]), lo: mix(n[1]), wet: Math.round(Math.max(n[2][m], n[3] ? n[3][m] : 0) / len * 100) };   // 겨울은 강수일수보다 눈 온 날이 많아 큰 쪽을 씀
  }
  // 예보로 볼 만큼 시간이 채워졌는지 (맨 끝 날은 몇 시간치뿐이라 뺌)
  const span = r => Object.values(r.hours || {}).reduce((s, o) => s + (o.p || 1), 0);
  const cast = day => { const r = rows[day]; return r && (day === today() || span(r) >= 12) ? r : null; };
  // 운행에 영향을 주는 날씨
  function warn(r) {
    const h = Object.values(r.hours || {}), wet = h.some(o => o.r >= .1), o = [];
    if (r.snow >= .3) o.push(['snow', '눈', `눈이 옵니다 (녹인 양 ${mm(r.snow)})`]);
    if (r.rain >= 30) o.push(['rain', '큰비', `비가 많이 옵니다 (${mm(r.rain)})`]);
    if (wet && r.lo <= 0) o.push(['ice', '빙판', '비나 눈이 온 뒤 영하로 내려가 길이 얼 수 있습니다']);
    if (r.wind >= 9) o.push(['wind', '강풍', `바람이 강합니다 (초속 ${Math.round(r.wind)}m)`]);
    if (r.fog) o.push(['fog', '안개', '안개가 낄 수 있습니다']);
    if (r.lo <= -12) o.push(['cold', '한파', `아침 기온이 ${deg(r.lo)}까지 내려갑니다`]);
    if (r.hi >= 33) o.push(['heat', '폭염', `낮 기온이 ${deg(r.hi)}까지 오릅니다`]);
    return o;
  }

  async function load(force) {
    const end = addD(start, 34), my = ++tok; if (!force && key === place + start && Date.now() - got < 10 * 6e4) return;
    if (key !== place + start) { rows = {}; state = 'load'; tell(); }
    try {
      if (DEMO) { demo(); }
      else {
        const read = () => sb.from('weather_days').select('day,hours,hi,lo,rain,snow,wind,fog,icon,updated_at').eq('place', place).gte('day', start).lte('day', end);
        let [w, s] = await Promise.all([read(), sb.from('dispatch_sheets').select('sheet_date,rows').gte('sheet_date', start).lte('sheet_date', end)]);
        if (w.error || s.error) throw (w.error || s.error);
        const last = Math.max(0, ...w.data.map(x => Date.parse(x.updated_at)));
        if (end >= today() && start <= addD(today(), 9) && Date.now() - last > 4 * 36e5) { await sb.functions.invoke('weather-sync', { body: {} }); w = await read(); if (w.error) throw w.error; }   // 자동 갱신이 멈췄을 때
        if (my !== tok) return;
        rows = Object.fromEntries(w.data.map(x => [x.day, x])); runs = Object.fromEntries(s.data.map(x => [x.sheet_date, x.rows || []]));
      }
      key = place + start; got = Date.now(); state = 'ok';
    } catch (e) { if (my !== tok) return; console.warn('weather', e); state = 'err'; }
    tell();
  }
  const tell = () => document.dispatchEvent(new CustomEvent('admin:weather'));

  function cell(day) {
    const c = cast(day), n = c ? null : normal(day), t = day === today(), d = at(day), hol = A.holiday && A.holiday(day), w = c ? warn(c) : [], run = (runs[day] || []).length, past = day < today();
    const label = `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일, ${c ? `${WORD[c.icon]}, 최고 ${deg(c.hi)} 최저 ${deg(c.lo)}` : past ? '기록 없음' : `예년 평균 최고 ${deg(n.hi)} 최저 ${deg(n.lo)}`}`;
    return `<button type="button" class="wx-c${c ? '' : ' far'}${t ? ' today' : ''}${day === sel ? ' on' : ''}${past ? ' past' : ''}" data-wxday="${day}" aria-pressed="${day === sel}" aria-label="${label}">
      <span class="wx-d${d.getDay() === 0 || hol ? ' sun' : d.getDay() === 6 ? ' sat' : ''}">${d.getDate() === 1 || day === start ? `${d.getMonth() + 1}/` : ''}${d.getDate()}${t ? ' <em>오늘</em>' : ''}</span>
      ${c ? `<span class="wx-i">${ICON[c.icon] || '☁️'}</span><span class="wx-t"><b class="hi">${deg(c.hi)}</b><b class="lo">${deg(c.lo)}</b></span><span class="wx-x">${c.snow >= .3 ? `눈 ${mm(c.snow)}` : c.rain >= .3 ? `비 ${mm(c.rain)}` : ''}</span><span class="wx-x w">바람 ${Math.round(c.wind)}m/s</span>`
        : past ? '<span class="wx-x">기록 없음</span>' : `<span class="wx-n">예년</span><span class="wx-t"><b class="hi">${deg(n.hi)}</b><b class="lo">${deg(n.lo)}</b></span><span class="wx-x">비·눈 ${n.wet}%</span>`}
      ${w.length ? `<span class="wx-w">${w.slice(0, 2).map(x => `<i class="${x[0]}">${x[1]}</i>`).join('')}</span>` : ''}${run ? `<span class="wx-b">🚌 ${run}</span>` : ''}</button>`;
  }
  function detail() {
    const c = cast(sel), d = at(sel), n = normal(sel), run = runs[sel] || [], name = PLACES.find(x => x[0] === place)[1], hol = A.holiday && A.holiday(sel);
    const head = `<h3>${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})${hol ? ` <em>${esc(hol)}</em>` : ''} · ${name}</h3>`;
    const bus = run.length ? `<button type="button" class="wx-run" data-day="${sel}">🚌 <b>이날 운행 ${run.length}건</b> ${esc([...new Set(run.map(r => r.client).filter(Boolean))].slice(0, 3).join(', '))}<span>배차표 열기 ›</span></button>` : '';
    if (!c) return `<div class="wx-det">${head}<p class="wx-p">${sel < today() ? '이 날짜는 기록이 없습니다. 날씨 기록은 2026년 12월 30일부터 쌓입니다.' : `아직 예보가 나오지 않은 날입니다. 약 10일 전부터 예보가, 2~3일 전부터 1시간마다의 날씨가 나옵니다.<br><b>예년 평균은 최고 ${deg(n.hi)}, 최저 ${deg(n.lo)}이고 비나 눈이 온 날은 10일 중 ${Math.round(n.wet / 10)}일쯤입니다.</b>`}</p>${bus}</div>`;
    const hs = Object.entries(c.hours).sort((a, b) => a[0].localeCompare(b[0])), late = sel === today() && hs[0] && +hs[0][0] > 9, long = hs.some(([, o]) => o.p > 1), w = warn(c), hh = h => (+h === 0 ? '밤 12시' : +h === 12 ? '낮 12시' : `${+h < 12 ? '오전' : '오후'} ${+h % 12}시`), now = pad(new Date().getHours());
    return `<div class="wx-det">${head}
      <div class="wx-sum"><p><span>최고 / 최저</span><b><i class="hi">${deg(c.hi)}</i> / <i class="lo">${deg(c.lo)}</i></b></p><p><span>비</span><b>${c.rain >= .1 ? mm(c.rain) : '없음'}</b></p><p><span>눈 <small>(녹인 양)</small></span><b>${c.snow >= .1 ? mm(c.snow) : '없음'}</b></p><p><span>가장 센 바람</span><b>${Math.round(c.wind)}m/s</b></p></div>
      ${w.length ? `<ul class="wx-al">${w.map(x => `<li><i class="${x[0]}">${x[1]}</i> ${x[2]}</li>`).join('')}</ul>` : ''}
      ${late ? `<p class="wx-p">오늘은 ${hh(hs[0][0])}부터의 날씨만 있습니다.</p>` : ''}
      <div class="wx-hs" tabindex="0" role="group" aria-label="시간별 날씨">${hs.map(([h, o]) => `<div class="wx-h${sel === today() && h === now ? ' now' : ''}${o.p > 1 ? ' six' : ''}"><span>${hh(h)}${o.p > 1 ? `<br>~${(+h + o.p) % 24 === 0 ? '밤 12시' : +h + o.p > 24 ? `새벽 ${+h + o.p - 24}시` : hh(pad(+h + o.p))}` : ''}</span><em>${hourIcon(o, h)}</em><b>${deg(o.t)}</b><small class="${o.r >= .1 ? 'wet' : ''}">${o.r >= .1 ? `${/snow|sleet/.test(o.s) ? '눈' : '비'} ${mm(o.r)}` : '-'}</small><small>${from(o.d)}<br>${Math.round(o.w)}m/s</small><small>습도 ${o.h}%</small></div>`).join('')}</div>
      ${long ? '<p class="wx-p">먼 날짜는 6시간씩 묶어서 나옵니다. 날짜가 가까워지면 1시간마다로 바뀝니다.</p>' : ''}${bus}</div>`;
  }
  function html() {
    const end = addD(start, 34), f = s => `${at(s).getMonth() + 1}월 ${at(s).getDate()}일`;
    const up = Math.max(0, ...Object.values(rows).map(r => Date.parse(r.updated_at) || 0));
    return `<div class="wx"><div class="wx-bar"><label>지역 <select id="wxPlace">${PLACES.map(([k, n]) => `<option value="${k}"${k === place ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="wx-nav"><button type="button" class="a-btn" data-wxgo="-35" aria-label="앞 5주">‹</button><b>${f(start)} ~ ${f(end)}</b><button type="button" class="a-btn" data-wxgo="35" aria-label="다음 5주">›</button>${start !== week0() ? '<button type="button" class="a-btn" data-wxgo="0">오늘로</button>' : ''}</div></div>
      ${state === 'err' ? '<p class="wx-p bad">날씨를 불러오지 못했습니다. 잠시 후 다시 열어 주세요. 아래는 예년 평균입니다.</p>' : ''}
      <div class="wx-g wx-gh">${[...DOW].map((x, i) => `<span class="${i ? i === 6 ? 'sat' : '' : 'sun'}">${x}</span>`).join('')}</div>
      <div class="wx-g${state === 'load' ? ' busy' : ''}">${Array.from({ length: 35 }, (_, i) => cell(addD(start, i))).join('')}</div>
      <p class="wx-key"><span><i></i> 예보</span><span><i class="far"></i> 예년 평균 (예보가 아직 없는 날)</span></p>
      ${detail()}
      <p class="wx-src">예보: <a href="https://www.met.no/en" target="_blank" rel="noopener">MET Norway</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, 하루치로 묶어 표시)${up ? ` · ${new Date(up).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })} 받음` : ''} · 예년 평균: 기상청 평년값. 큰눈·태풍이 예상되면 <a href="https://www.weather.go.kr" target="_blank" rel="noopener">기상청 특보</a>도 확인하세요.</p></div>`;
  }
  A.weatherSec = () => {
    if (!start) { start = week0(); sel = today(); }
    const c = rows[today()] && place && cast(today()), cur = c && c.hours[pad(new Date().getHours())];
    return { id: 'wx', icon: '🌤️', title: '날씨', n: 0, badge: cur ? deg(cur.t) : '달력', unit: '', html: html() };
  };
  A.loadWeather = () => { if (!start || !sel) { start = week0(); sel = today(); } return load(); };
  const root = document.getElementById('tdPanel');
  root.addEventListener('click', e => {
    const d = e.target.closest('[data-wxday]'), g = e.target.closest('[data-wxgo]');
    if (d) { sel = d.dataset.wxday; tell(); const x = root.querySelector('.wx-det'), n = x.querySelector('.wx-h.now'); if (n) n.parentElement.scrollLeft = n.offsetLeft - 60; if (x.getBoundingClientRect().top > innerHeight - 160) x.scrollIntoView({ behavior: 'smooth', block: 'center' }); const b = root.querySelector(`[data-wxday="${sel}"]`); if (b) b.focus({ preventScroll: true }); }
    if (g) { const n = +g.dataset.wxgo; start = n ? addD(start, n) : week0(); sel = start <= today() && today() <= addD(start, 34) ? today() : start; load(true); tell(); }
  });
  root.addEventListener('change', e => { if (e.target.id !== 'wxPlace') return; place = e.target.value; try { localStorage.setItem('hongik-weather-place', place); } catch (x) { /* 무시 */ } load(true); });

  function demo() {
    rows = {}; runs = { [addD(today(), 1)]: [{ client: '(예시) 한빛테크' }, { client: '(예시) 마포복지관' }] };
    for (let i = 0; i < 10; i++) {
      const day = addD(today(), i), n = normal(day), hours = {}, snow = i === 1, rain = i === 4;
      for (let h = 0; h < 24; h += i < 3 ? 1 : 6) hours[pad(i < 3 ? h : h + 3)] = { t: Math.round((n.lo + (n.hi - n.lo) * Math.max(0, Math.sin((h - 5) / 18 * Math.PI))) * 10) / 10, p: i < 3 ? 1 : 6, r: snow && h > 8 && h < 14 ? .6 : rain ? 3 : 0, w: i === 6 ? 11 : 3, d: 315, h: 55, s: snow && h > 8 && h < 14 ? 'lightsnow' : rain ? 'rain' : h < 7 || h > 18 ? 'clearsky_night' : 'fair_day' };
      rows[day] = { day, hours, hi: n.hi, lo: n.lo, rain: rain ? 12 : 0, snow: snow ? 3 : 0, wind: i === 6 ? 11 : 3, fog: i === 5, icon: snow ? 'snow' : rain ? 'rain' : i % 3 ? 'sun' : 'part', updated_at: new Date().toISOString() };
    }
  }
})();
