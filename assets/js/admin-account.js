// 관리자 비밀번호 바꾸기 — 지금 비밀번호를 한 번 더 확인하고, 바꾼 뒤 다른 기기는 모두 로그아웃
(() => {
  const A = window.HADMIN; if (!A) return;
  const $ = id => document.getElementById(id);
  const box = $('pwEditor'), form = $('pwForm'), msg = $('pwMsg'), save = $('pwSave');
  const F = { now: $('pwNow'), a: $('pwNew'), b: $('pwNew2') };
  let busy = false;

  const say = (t, ok) => { msg.textContent = t; msg.className = 'a-msg ' + (ok ? 'ok' : 'err'); msg.hidden = !t; };
  const RULES = [
    ['len', v => v.length >= 10],
    ['mix', v => /[A-Za-z]/.test(v) && /\d/.test(v)],
    ['same', () => F.a.value !== '' && F.a.value === F.b.value],
  ];
  const check = () => RULES.map(([k, f]) => {
    const ok = f(F.a.value), li = form.querySelector(`[data-rule="${k}"]`);
    li.classList.toggle('ok', ok); li.firstElementChild.textContent = ok ? '✅' : '⬜';
    return ok;
  }).every(Boolean);
  const show = on => Object.values(F).forEach(i => { i.type = on ? 'text' : 'password'; });
  const clear = () => { form.reset(); show(false); say(''); check(); };
  const close = () => { if (busy) return; clear(); box.hidden = true; $('pwBtn').focus(); };

  $('pwBtn').addEventListener('click', () => { clear(); $('pwDone').hidden = true; $('pwBody').hidden = false; save.hidden = false; box.hidden = false; F.now.focus(); });
  box.querySelectorAll('[data-pwclose]').forEach(b => b.addEventListener('click', close));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
  $('pwShow').addEventListener('change', e => show(e.target.checked));
  form.addEventListener('input', () => { check(); if (!busy) say(''); });

  const WHY = e => {
    const c = `${e.code || ''} ${e.message || ''}`;
    if (/same_password|different from the old/i.test(c)) return '지금 비밀번호와 똑같습니다. 다른 비밀번호를 넣어 주세요.';
    if (/weak_password|at least|should contain/i.test(c)) return '너무 쉬운 비밀번호입니다. 더 길게, 영문과 숫자를 섞어 주세요.';
    if (/rate limit|too many|429/i.test(c)) return '여러 번 시도해서 잠시 막혔습니다. 몇 분 뒤에 다시 해 주세요.';
    if (/fetch|network/i.test(c)) return '인터넷 연결을 확인하고 다시 눌러 주세요.';
    return '바꾸지 못했습니다. 비밀번호는 그대로입니다. 잠시 뒤 다시 해 주세요.';
  };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    if (!F.now.value) { say('지금 쓰는 비밀번호를 넣어 주세요.'); F.now.focus(); return; }
    if (!check()) { say('아래 세 가지가 모두 ✅ 가 되어야 바꿀 수 있습니다.'); F.a.focus(); return; }
    if (F.now.value === F.a.value) { say('지금 비밀번호와 똑같습니다. 다른 비밀번호를 넣어 주세요.'); F.a.focus(); return; }
    if (A.DEMO) { say('미리보기에서는 바뀌지 않습니다.'); return; }
    busy = true; save.disabled = true; save.textContent = '바꾸는 중…'; say('');
    try {
      const { data: { session } } = await A.sb.auth.getSession();
      if (!session) { say('로그인이 풀렸습니다. 새로고침하고 다시 로그인해 주세요.'); return; }
      const chk = await A.sb.auth.signInWithPassword({ email: session.user.email, password: F.now.value });
      if (chk.error) {
        const wrong = /invalid/i.test(`${chk.error.code} ${chk.error.message}`);
        say(wrong ? '지금 비밀번호가 맞지 않습니다. 다시 넣어 주세요.' : WHY(chk.error)); if (wrong) F.now.focus(); return;
      }
      const up = await A.sb.auth.updateUser({ password: F.a.value });
      if (up.error) { say(WHY(up.error)); return; }
      const out = await A.sb.auth.signOut({ scope: 'others' });
      $('pwOthers').textContent = out.error
        ? '다른 컴퓨터·휴대폰을 로그아웃시키지 못했습니다. 그 기기에서 직접 로그아웃해 주세요.'
        : '다른 컴퓨터·휴대폰은 한 시간 안에 모두 로그아웃됩니다. 그 기기에서는 새 비밀번호로 다시 로그인해 주세요.';
      clear(); $('pwBody').hidden = true; $('pwDone').hidden = false; save.hidden = true;
    } catch (err) { say(WHY(err || {})); }
    finally { busy = false; save.disabled = false; save.textContent = '비밀번호 바꾸기'; }
  });
  check();
})();
