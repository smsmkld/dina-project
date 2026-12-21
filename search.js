/* PulseCore search box (top bar).
 * Type a word (Arabic or English) and get matching pages, settings and actions; press Enter or click to go there.
 * Nothing here talks to the internet: it only searches the names of things inside the site. */
(function () {
  const T = (window.I18N && window.I18N.t) || (x => x);
  const input = document.querySelector('.topbar input[type=search]');
  if (!input) return;
  const $ = id => document.getElementById(id);

  /* page: opens a page.   setting: opens Settings (or another page) and highlights the control.   action: does something. */
  const ITEMS = [
    {t: 'Dashboard', type: 'page', icon: 'house', hash: '#dashboard', kw: 'home main summary heart rate bpm الرئيسية الصفحة نبض ملخص'},
    {t: 'Live Monitoring', type: 'page', icon: 'chart-line', hash: '#live', kw: 'monitor ecg wave graph live realtime المراقبة مباشر موجة رسم'},
    {t: 'Heart Zones', type: 'page', icon: 'gauge-high', hash: '#zones', kw: 'zones zone max heart rate age exercise cardio fat burn مناطق النبض منطقة رياضة تمرين حرق'},
    {t: 'Breathing', type: 'page', icon: 'wind', hash: '#breathe', kw: 'breathing breathe relax calm anxiety stress تنفس التنفس استرخاء هدوء قلق توتر'},
    {t: "Doctor's Report", type: 'page', icon: 'file-medical', hash: '#report', kw: 'report pdf doctor print download تقرير الدكتور طباعة تحميل'},
    {t: 'Blood Oxygen', type: 'page', icon: 'lungs', hash: '#spo2', kw: 'oxygen spo2 o2 saturation اكسجين الاكسجين اوكسجين تشبع'},
    {t: 'Finger Pulse', type: 'page', icon: 'fingerprint', hash: '#finger', kw: 'finger camera webcam laptop pulse no sensor sensor broken اصبع صباع كاميرا اللابتوب نبض بالكاميرا من غير سينسور'},
    {t: 'Daily Overview', type: 'page', icon: 'chart-column', hash: '#daily', kw: 'day today average hourly ملخص اليوم يومي متوسط'},
    {t: 'AI Assistant', type: 'page', icon: 'robot', hash: '#ai', kw: 'chat ask gemini wellbeing help مساعد ذكاء اصطناعي شات اسال'},
    {t: 'Health Forecast', type: 'page', icon: 'wand-magic-sparkles', hash: '#forecast', kw: 'prediction predict risk analyze توقعات تنبؤ خطر تحليل'},
    {t: 'History', type: 'page', icon: 'clock-rotate-left', hash: '#history', kw: 'log readings records past سجل قراءات تاريخ'},
    {t: 'Settings', type: 'page', icon: 'gear', hash: '#settings', kw: 'preferences options profile اعدادات ضبط'},

    {t: 'Gemini API key (for the AI Assistant)', type: 'setting', icon: 'key', hash: '#settings', focus: '#setKey', kw: 'api key token gemini google test مفتاح'},
    {t: 'Test key', type: 'setting', icon: 'vial-circle-check', hash: '#settings', focus: '#testKey', kw: 'check verify api key اختبار المفتاح'},
    {t: 'Your name', type: 'setting', icon: 'user', hash: '#settings', focus: '#setName', kw: 'profile name اسم الاسم الملف'},
    {t: 'Age', type: 'setting', icon: 'cake-candles', hash: '#settings', focus: '#setAge', kw: 'profile years سن العمر'},
    {t: 'Chronic condition (optional)', type: 'setting', icon: 'notes-medical', hash: '#settings', focus: '#setCond', kw: 'disease illness diabetes asthma مرض مزمن سكر ضغط ربو'},
    {t: 'Normal range: minimum BPM', type: 'setting', icon: 'heart', hash: '#settings', focus: '#setLow', kw: 'heart rate low limit threshold min نطاق طبيعي نبض اقل حد'},
    {t: 'Normal range: maximum BPM', type: 'setting', icon: 'heart', hash: '#settings', focus: '#setHigh', kw: 'heart rate high limit threshold max نطاق طبيعي نبض اعلى حد'},
    {t: 'Blood oxygen: minimum normal %', type: 'setting', icon: 'lungs', hash: '#settings', focus: '#setSpo', kw: 'oxygen spo2 limit threshold اكسجين حد اقل نسبه'},
    {t: 'Heartbeat sound', type: 'setting', icon: 'volume-high', hash: '#settings', focus: '#setSound', kw: 'beep audio sound mute volume speaker loud صوت نبض بيب'},
    {t: 'Delete profile', type: 'setting', icon: 'trash', hash: '#settings', focus: '#delBtn', kw: 'remove account حذف الملف مسح حساب'},

    {t: 'Clear history', type: 'action', icon: 'trash', hash: '#history', focus: '#clearHist', kw: 'delete erase remove readings log مسح حذف السجل'},
    {t: 'Analyze my history', type: 'action', icon: 'wand-magic-sparkles', hash: '#forecast', focus: '#fcBtn', kw: 'forecast predict risk analysis تحليل سجل توقع'},
    {t: 'Voice call', type: 'action', icon: 'phone', hash: '#ai', focus: '#callBtn', kw: 'talk speak microphone voice call مكالمه صوتيه صوت تكلم ميكروفون'},
    {t: 'Connect Arduino', type: 'action', icon: 'plug', hash: '#dashboard', focus: '.hr-card .js-connect', kw: 'usb cable device serial connect sensor arduino توصيل اردوينو كابل حساس'},
    {t: 'Notifications', type: 'action', icon: 'bell', run: () => { const b = $('bellBtn'); if (b) b.click(); }, kw: 'alerts bell warnings اشعارات تنبيهات جرس'},
    {t: 'Language', type: 'action', icon: 'globe', run: () => { const b = document.querySelector('.topbar .js-lang'); if (b) b.click(); }, kw: 'english arabic translate switch عربي انجليزي لغه ترجمه'},
    {t: 'Switch user', type: 'action', icon: 'right-from-bracket', run: () => { const b = $('userChip'); if (b) b.click(); }, kw: 'logout log out sign out change account user خروج تسجيل تبديل مستخدم حساب'},
    {t: 'Quick Actions', type: 'action', icon: 'bolt', hash: '#dashboard', focus: '#startBtn', kw: 'start pause monitoring بدء ايقاف مراقبه'}
  ];
  const TAG = {page: 'Page', setting: 'Setting', action: 'Action'};

  /* ---- matching: same letters for أ/ا ى/ي ة/ه, no diacritics, no case ---- */
  const norm = s => String(s).toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  function score(it, q) {
    const title = norm(it.t + ' ' + T(it.t)), hay = title + ' ' + norm(it.kw);
    const words = title.split(' ');
    let s = 0;
    for (const tok of q.split(' ')) {
      if (!hay.includes(tok)) return -1;                          // every word typed must be found somewhere
      s += words.some(w => w.startsWith(tok)) ? 3 : title.includes(tok) ? 2 : 1;
    }
    if (title.startsWith(q)) s += 3;
    return s;
  }
  function find(raw) {
    const q = norm(raw);
    if (!q) return ITEMS.filter(i => i.type === 'page');           // empty box: show the pages
    return ITEMS.map((it, i) => ({it, i, s: score(it, q)})).filter(x => x.s > 0)
      .sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.it).slice(0, 8);
  }

  /* ---- panel ---- */
  const panel = document.createElement('div');
  panel.className = 'search-panel'; panel.hidden = true; panel.setAttribute('role', 'listbox');
  document.body.appendChild(panel);
  let shown = [], active = -1, query = '';

  function place() {
    const r = input.getBoundingClientRect(), w = Math.max(r.width, 300);
    panel.style.top = (r.bottom + 8) + 'px';
    panel.style.width = Math.min(w, innerWidth - 24) + 'px';
    const rtl = document.documentElement.dir === 'rtl';
    const left = rtl ? r.right - Math.min(w, innerWidth - 24) : r.left;
    panel.style.left = Math.max(12, Math.min(left, innerWidth - Math.min(w, innerWidth - 24) - 12)) + 'px';
  }
  function row(icon, title, tag, idx) {
    const d = document.createElement('div');
    d.className = 'sp-item' + (idx === active ? ' on' : ''); d.setAttribute('role', 'option'); d.dataset.i = idx;
    d.innerHTML = '<span class="sp-ico"><i class="fa-solid fa-' + icon + '"></i></span><span class="sp-t"></span><small class="sp-tag"></small>';
    d.querySelector('.sp-t').textContent = title; d.querySelector('.sp-tag').textContent = tag;
    return d;
  }
  function render() {
    panel.innerHTML = '';
    shown = find(input.value);
    query = input.value.trim();
    shown.forEach((it, i) => panel.appendChild(row(it.icon, T(it.t), T(TAG[it.type]), i)));
    if (query) {                                                   // nothing fits? the assistant can still answer
      const ask = {t: 'Ask the AI assistant', type: 'action', icon: 'robot', ask: true};
      shown.push(ask);
      const d = row('robot', T('Ask the AI assistant') + ': ' + query, T('Action'), shown.length - 1);
      d.classList.add('ask'); panel.appendChild(d);
      if (shown.length === 1) { const n = document.createElement('div'); n.className = 'sp-none'; n.textContent = T('No results. Try another word.'); panel.insertBefore(n, panel.firstChild); }
    }
    active = shown.length ? (active >= 0 && active < shown.length ? active : 0) : -1;
    mark();
  }
  function mark() { panel.querySelectorAll('.sp-item').forEach(e => e.classList.toggle('on', +e.dataset.i === active)); }
  function open() { render(); place(); panel.hidden = false; }
  function close() { panel.hidden = true; active = -1; }

  /* ---- go to a result ---- */
  function highlight(sel) {
    const el = document.querySelector(sel);
    if (!el || el.offsetParent === null) return;                   // not on screen (for example the voice button on a browser without voice)
    el.scrollIntoView({block: 'center', behavior: 'smooth'});
    try { el.focus({preventScroll: true}); } catch (e) {}
    const box = el.closest('.set-row, .actions, .card') || el;
    box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash');
    setTimeout(() => box.classList.remove('flash'), 1800);
  }
  function go(it) {
    const text = query;
    close(); input.blur();
    if (it.ask) {                                                  // open the assistant with the question typed, ready to send
      location.hash = '#ai';
      setTimeout(() => { const f = document.querySelector('#v-ai .chatform input'); if (f) { f.value = text; f.focus(); } }, 150);
      return;
    }
    if (it.run) { it.run(); return; }
    const same = location.hash === it.hash;
    if (!same) location.hash = it.hash;
    if (it.focus) setTimeout(() => highlight(it.focus), same ? 30 : 220);
  }

  input.addEventListener('focus', () => { active = -1; open(); });
  input.addEventListener('input', () => { active = -1; open(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (panel.hidden) open(); else { active = (active + 1) % shown.length; mark(); } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (!panel.hidden) { active = (active - 1 + shown.length) % shown.length; mark(); } }
    else if (e.key === 'Enter') { e.preventDefault(); if (!panel.hidden && shown[active]) go(shown[active]); }
    else if (e.key === 'Escape') { close(); input.blur(); }
  });
  panel.addEventListener('mousedown', e => {                       // mousedown (not click) so the input does not lose focus first
    const r = e.target.closest('.sp-item'); if (!r) return;
    e.preventDefault(); go(shown[+r.dataset.i]);
  });
  panel.addEventListener('mousemove', e => { const r = e.target.closest('.sp-item'); if (r && +r.dataset.i !== active) { active = +r.dataset.i; mark(); } });
  document.addEventListener('mousedown', e => { if (!panel.hidden && e.target !== input && !panel.contains(e.target)) close(); });
  window.addEventListener('resize', () => { if (!panel.hidden) place(); });
  window.addEventListener('scroll', () => { if (!panel.hidden) close(); }, {passive: true});
  document.addEventListener('keydown', e => {                      // press "/" anywhere to start searching
    if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); input.focus(); }
  });
})();
