/* PulseCare profiles: simple per-user login stored in this browser (no password, no server). */
(function () {
  const LS = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const $ = id => document.getElementById(id);
  const users = LS.get('pulsecare_users', []);
  const activeId = localStorage.getItem('pulsecare_active');
  const user = users.find(u => u.id === activeId) || null;
  const saveUsers = () => LS.set('pulsecare_users', users);

  window.PC = {
    user, users, saveUsers,
    ns: user ? ':' + user.id : '',
    logout() { localStorage.removeItem('pulsecare_active'); location.reload(); },
    removeUser() {
      if (!user) return;
      ['pulsecare', 'pulsecare_log'].forEach(k => localStorage.removeItem(k + ':' + user.id));
      users.splice(users.indexOf(user), 1); saveUsers();
      localStorage.removeItem('pulsecare_active'); location.reload();
    }
  };

  const ver = (document.currentScript && (document.currentScript.src.match(/\?v=\w+/) || [''])[0]) || '';
  function start() {
    $('login').hidden = true; $('app').hidden = false;
    const s = document.createElement('script'); s.src = 'script.js' + ver; document.body.appendChild(s);
  }
  if (user) return start();

  /* ----- login screen ----- */
  $('login').hidden = false;
  function enter(u) { localStorage.setItem('pulsecare_active', u.id); location.reload(); }

  const list = $('lgExisting');
  if (users.length) {
    list.hidden = false;
    const box = $('lgUsers');
    users.forEach(u => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'lg-user';
      const n = document.createElement('b'); n.textContent = u.name;
      const a = document.createElement('small'); a.textContent = u.age + ' years' + (u.condition ? ' · ' + u.condition : '');
      b.appendChild(n); b.appendChild(a);
      b.onclick = () => enter(u);
      box.appendChild(b);
    });
  }

  $('loginForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('lgName').value.trim(), age = Number($('lgAge').value), condition = $('lgCond').value.trim();
    const err = $('lgErr');
    if (!name) { err.textContent = 'Please enter your name.'; return; }
    if (!(age >= 1 && age <= 120)) { err.textContent = 'Please enter a valid age (1-120).'; return; }
    const u = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, age, condition, created: Date.now()};
    if (!users.length) {   // first profile adopts any data saved before profiles existed
      ['pulsecare', 'pulsecare_log'].forEach(k => {
        const v = localStorage.getItem(k);
        if (v != null) { localStorage.setItem(k + ':' + u.id, v); localStorage.removeItem(k); }
      });
    }
    users.push(u); saveUsers(); enter(u);
  });
})();
