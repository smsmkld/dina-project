/* PulseCore profiles.
 * - config.js PULSECARE_AUTH empty  -> simple local profiles stored in this browser (no password).
 * - PULSECARE_AUTH set              -> real accounts (sign in / sign up) kept in a Google Sheet via Apps Script. */
(function () {
  const LS = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const $ = id => document.getElementById(id);
  const T = (window.I18N && window.I18N.t) || (x => x);
  const API = window.PULSECARE_AUTH || '';
  const remote = !!API;
  const users = LS.get('pulsecare_users', []);
  const activeId = localStorage.getItem('pulsecare_active');
  let user = users.find(u => u.id === activeId) || null;
  if (remote && !(user && user.remote && user.token)) user = null;       // accounts mode: must be signed in
  const saveUsers = () => LS.set('pulsecare_users', users);

  async function call(body) {
    const r = await fetch(API, {method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(25000)});  // plain text body: no CORS preflight
    return r.json();
  }

  let syncTimer = 0;
  window.PC = {
    user, users, saveUsers, remote, ver: (document.currentScript && (document.currentScript.src.match(/\?v=\w+/) || [''])[0]) || '',
    ns: user ? ':' + user.id : '',
    logout() {
      if (user && user.remote) { user.token = ''; saveUsers(); }
      localStorage.removeItem('pulsecare_active'); location.reload();
    },
    removeUser() {
      if (!user) return;
      ['pulsecare', 'pulsecare_log'].forEach(k => localStorage.removeItem(k + ':' + user.id));
      users.splice(users.indexOf(user), 1); saveUsers();
      localStorage.removeItem('pulsecare_active'); location.reload();
    },
    syncProfile() {                                                      // push name/age/condition to the sheet
      if (!remote || !user || !user.token) return;
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        call({action: 'saveProfile', token: user.token, profile: {name: user.name, age: user.age, condition: user.condition || ''}}).catch(() => {});
      }, 1500);
    }
  };

  const ver = (document.currentScript && (document.currentScript.src.match(/\?v=\w+/) || [''])[0]) || '';
  function start() {
    $('login').hidden = true; $('app').hidden = false;
    const s = document.createElement('script'); s.src = 'script.js' + ver; document.body.appendChild(s);
    if (remote && user) {                                                // blocked / expired accounts are signed out
      call({action: 'profile', token: user.token}).then(res => {
        if (res && res.ok) {
          const p = res.profile; user.name = p.name || user.name; user.age = p.age || user.age; user.condition = p.condition || '';
          saveUsers();
        } else if (res && (res.error === 'session' || res.error === 'blocked')) {
          sessionStorage.setItem('pulsecare_msg', res.message || 'Please sign in again.');
          window.PC.logout();
        }
      }).catch(() => {});                                                // offline: keep working
    }
  }
  if (user) return start();

  /* ----- login screen ----- */
  $('login').hidden = false;
  const err = $('lgErr'), btn = $('lgSubmit');
  const note = sessionStorage.getItem('pulsecare_msg');
  if (note) { err.textContent = T(note); sessionStorage.removeItem('pulsecare_msg'); }
  function enter(u) { localStorage.setItem('pulsecare_active', u.id); location.reload(); }

  const form = $('loginForm');
  function show(sel, on) { form.querySelectorAll(sel).forEach(e => { e.hidden = !on; }); }

  if (!remote) {
    /* local profiles (no password) */
    if (users.length) {
      $('lgExisting').hidden = false;
      const box = $('lgUsers');
      users.forEach(u => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'lg-user';
        const n = document.createElement('b'); n.textContent = u.name;
        const a = document.createElement('small'); a.textContent = u.age + ' ' + T('years') + (u.condition ? ' · ' + u.condition : '');
        b.appendChild(n); b.appendChild(a);
        b.onclick = () => enter(u);
        box.appendChild(b);
      });
    }
    form.addEventListener('submit', e => {
      e.preventDefault();
      const name = $('lgName').value.trim(), age = Number($('lgAge').value), condition = $('lgCond').value.trim();
      if (!name) { err.textContent = T('Please enter your name.'); return; }
      if (!(age >= 1 && age <= 120)) { err.textContent = T('Please enter a valid age (1-120).'); return; }
      const u = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, age, condition, created: Date.now()};
      if (!users.length) {   // first profile adopts any data saved before profiles existed
        ['pulsecare', 'pulsecare_log'].forEach(k => {
          const v = localStorage.getItem(k);
          if (v != null) { localStorage.setItem(k + ':' + u.id, v); localStorage.removeItem(k); }
        });
      }
      users.push(u); saveUsers(); enter(u);
    });
    return;
  }

  /* accounts mode */
  let mode = 'in';
  $('lgTabs').hidden = false;
  show('.rm', true);
  function setMode(m) {
    mode = m; err.textContent = '';
    $('lgTabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    show('.up', m === 'up');
    btn.textContent = T(m === 'up' ? 'Create account' : 'Sign in');
    $('lgIntro').textContent = T(m === 'up' ? 'Create an account to save your profile.' : 'Sign in with your username and password.');
    $('lgPass').autocomplete = m === 'up' ? 'new-password' : 'current-password';
  }
  $('lgTabs').addEventListener('click', e => { if (e.target.dataset.m) setMode(e.target.dataset.m); });
  setMode('in');
  if (note) err.textContent = T(note);          // e.g. "This account is blocked"

  form.addEventListener('submit', async e => {
    e.preventDefault(); err.textContent = '';
    const username = $('lgUser').value.trim(), password = $('lgPass').value;
    if (!username || !password) { err.textContent = T('Please enter your username and password.'); return; }
    const body = {action: mode === 'up' ? 'signup' : 'login', username, password};
    if (mode === 'up') {
      body.name = $('lgName').value.trim(); body.age = Number($('lgAge').value); body.condition = $('lgCond').value.trim();
      if (!body.name) { err.textContent = T('Please enter your name.'); return; }
      if (!(body.age >= 1 && body.age <= 120)) { err.textContent = T('Please enter a valid age (1-120).'); return; }
    }
    btn.disabled = true; form.classList.add('lg-wait'); const label = btn.textContent; btn.textContent = T('Please wait...');
    try {
      const res = await call(body);
      if (!res || !res.ok) { err.textContent = T((res && res.message) || 'Something went wrong. Please try again.'); return; }
      const p = res.profile;
      const old = users.find(u => u.id === p.id);
      const rec = {id: p.id, username: p.username, name: p.name, age: p.age, condition: p.condition || '', remote: true, token: res.token, created: Date.now()};
      if (old) Object.assign(old, rec); else users.push(rec);
      saveUsers(); enter(rec);
    } catch (x) {
      err.textContent = T('Could not reach the server. Check your internet and try again.');
    } finally {
      btn.disabled = false; form.classList.remove('lg-wait'); btn.textContent = label;
    }
  });
})();
