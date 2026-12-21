/* PulseCore extras: Doctor's report (PDF), Breathing exercise, Heart-rate zones.
 * Everything runs in the browser. The report reads the readings saved on this device; breathing and zones read the live BPM shown on the page. */
(function () {
  const T = (window.I18N && window.I18N.t) || (x => x);
  const AR = !!(window.I18N && window.I18N.ar);
  const $ = id => document.getElementById(id);
  const ns = (window.PC && window.PC.ns) || '';
  const user = (window.PC && window.PC.user) || {};
  const fmt = (s, o) => T(s).replace(/\{(\w+)\}/g, (m, k) => o[k] != null ? o[k] : m);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const loc = AR ? 'ar-EG' : 'en-GB';
  const liveBpm = () => { const e = document.querySelector('[data-k="bpm"]'); const v = e ? parseInt(e.textContent, 10) : NaN; return isFinite(v) && v > 0 ? v : null; };
  const settings = () => { try { return Object.assign({low: 60, high: 100}, JSON.parse(localStorage.getItem('pulsecare' + ns) || '{}')); } catch (e) { return {low: 60, high: 100}; } };
  const readLog = () => { try { return JSON.parse(localStorage.getItem('pulsecare_log' + ns) || '[]'); } catch (e) { return []; } };

  /* ================= 1) Doctor's report ================= */
  function renderReport() {
    const box = $('reportSheet'); if (!box) return;
    const S = settings(), log = readLog().filter(r => typeof r.bpm === 'number');
    const now = new Date(), name = user.name || '-', age = user.age || '-', cond = user.condition || T('None');
    let body = '';
    if (!log.length) {
      body = '<p class="rep-empty">' + esc(T('No saved readings yet. Connect the device and put your finger on the sensor; readings are saved every 5 seconds.')) + '</p>';
    } else {
      const b = log.map(r => r.bpm), mn = Math.min.apply(null, b), mx = Math.max.apply(null, b), av = Math.round(b.reduce((p, q) => p + q, 0) / b.length);
      const out = b.filter(v => v < S.low || v > S.high).length, pct = Math.round(out / b.length * 100);
      const hi = b.filter(v => v > S.high).length, lo = b.filter(v => v < S.low).length;
      const t0 = log[0].ts ? new Date(log[0].ts) : null, t1 = log[log.length - 1].ts ? new Date(log[log.length - 1].ts) : null;
      const mins = t0 && t1 ? Math.max(1, Math.round((t1 - t0) / 60000)) : null;
      body += '<div class="rep-stats">'
        + '<div><b>' + log.length + '</b><small>' + esc(T('Readings')) + '</small></div>'
        + '<div><b>' + av + '</b><small>' + esc(T('Average BPM')) + '</small></div>'
        + '<div><b>' + mn + '</b><small>' + esc(T('Lowest BPM')) + '</small></div>'
        + '<div><b>' + mx + '</b><small>' + esc(T('Highest BPM')) + '</small></div>'
        + '<div><b>' + pct + '%</b><small>' + esc(T('Outside normal range')) + '</small></div>'
        + (mins ? '<div><b>' + mins + '</b><small>' + esc(T('Minutes covered')) + '</small></div>' : '') + '</div>';
      const verdict = pct === 0 ? 'All readings were inside the normal range.' : (hi >= lo ? 'Some readings were above the normal range (fast heart rate).' : 'Some readings were below the normal range (slow heart rate).');
      const nDemo = log.filter(r => r.demo).length;
      if (nDemo) body += '<p class="rep-note" style="background:#FFF6E0"><b>⚠</b> ' + esc(T('Includes demo (test) data, not only real measurements.')) + ' (' + nDemo + '/' + log.length + ')</p>';
      body += '<p class="rep-note"><b>' + esc(T('Summary')) + ':</b> ' + esc(T(verdict)) + ' ' + esc(fmt('Normal range used: {a} to {b} BPM.', {a: S.low, b: S.high})) + '</p>';
      const rows = log.slice(-12).reverse().map(r => {
        const ok = r.bpm >= S.low && r.bpm <= S.high, d = r.ts ? new Date(r.ts) : null;
        return '<tr><td>' + esc(d ? d.toLocaleDateString(loc) + ' ' + d.toLocaleTimeString(loc, {hour: '2-digit', minute: '2-digit', second: '2-digit'}) : (r.time || '')) + (r.demo ? ' <span class="tag-demo">' + esc(T('Demo')) + '</span>' : '') + '</td><td><b>' + r.bpm + '</b></td><td class="' + (ok ? 'ok' : 'bad') + '">' + esc(T(ok ? 'Normal' : 'Out of range')) + '</td></tr>';
      }).join('');
      body += '<h4>' + esc(T('Latest readings')) + '</h4><table><thead><tr><th>' + esc(T('Time')) + '</th><th>BPM</th><th>' + esc(T('Status')) + '</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }
    box.innerHTML = '<div class="rep-head"><div><h2>PulseCore</h2><span>' + esc(T('Heart-rate report')) + '</span></div><div class="rep-date">' + esc(now.toLocaleDateString(loc, {year: 'numeric', month: 'long', day: 'numeric'})) + '</div></div>'
      + '<div class="rep-person"><div><small>' + esc(T('Name')) + '</small><b>' + esc(name) + '</b></div><div><small>' + esc(T('Age')) + '</small><b>' + esc(age) + '</b></div><div><small>' + esc(T('Chronic condition (optional)')) + '</small><b>' + esc(cond) + '</b></div></div>'
      + body
      + '<p class="rep-foot">' + esc(T('This report is generated from a low-cost educational sensor. It is not a medical device and does not diagnose. Please confirm any unusual reading with a medical device and your doctor.')) + '</p>';
  }
  if ($('repPrint')) $('repPrint').onclick = () => { renderReport(); window.print(); };

  /* ================= 2) Breathing exercise ================= */
  const IN = 4, OUT = 6, CYCLE = IN + OUT;
  let br = null;
  function setBr(txt, sub) { $('brWord').textContent = txt; $('brSub').textContent = sub || ''; }
  function brStop(done) {
    if (!br) return; cancelAnimationFrame(br.raf);
    const before = br.before, after = liveBpm(), full = done;
    br = null; $('brOrb').style.transform = 'scale(.6)'; $('brStart').querySelector('span').textContent = T('Start'); $('brStart').classList.remove('on'); $('brStart').querySelector('i').className = 'fa-solid fa-play';
    const res = $('brResult');
    if (!full) { setBr(T('Ready'), T('Press Start and follow the circle')); res.hidden = true; return; }
    setBr(T('Well done'), '');
    let msg;
    if (before == null || after == null) msg = T('Heart rate was not available, but a slow breathing round always helps you relax.');
    else if (after < before) msg = fmt('Your heart rate went from {a} to {b} BPM: {d} lower.', {a: before, b: after, d: before - after});
    else msg = fmt('Your heart rate went from {a} to {b} BPM. Try another round; it can take a few minutes to settle.', {a: before, b: after});
    res.hidden = false; res.textContent = msg;
  }
  function brStart() {
    const mins = parseFloat($("brLen").value) || 1, total = mins * 60;
    br = {t0: performance.now(), total: total, before: liveBpm(), last: ''};
    $('brResult').hidden = true; $('brStart').querySelector('span').textContent = T('Stop'); $('brStart').classList.add('on'); $('brStart').querySelector('i').className = 'fa-solid fa-stop';
    const loop = now => {
      if (!br) return;
      const el = (now - br.t0) / 1000;
      if (el >= br.total) { brStop(true); return; }
      const ph = el % CYCLE, inhale = ph < IN;
      const p = inhale ? ph / IN : 1 - (ph - IN) / OUT, e = .5 - .5 * Math.cos(Math.PI * p);
      $('brOrb').style.transform = 'scale(' + (0.6 + 0.4 * e).toFixed(3) + ')';
      const w = inhale ? T('Breathe in') : T('Breathe out'); if (w !== br.last) { br.last = w; $('brWord').textContent = w; }
      const left = Math.ceil(br.total - el); $('brSub').textContent = fmt('{s} s left', {s: left}) + (liveBpm() ? '  ·  ' + liveBpm() + ' BPM' : '');
      br.raf = requestAnimationFrame(loop);
    };
    br.raf = requestAnimationFrame(loop);
  }
  if ($('brStart')) { $('brStart').onclick = () => br ? brStop(false) : brStart(); setBr(T('Ready'), T('Press Start and follow the circle')); }

  /* ================= 3) Heart-rate zones ================= */
  const ZONES = [
    {n: 'Rest / warm-up', a: .5, b: .6, c: '#7BC8F0', tip: 'Easy walking. Good for recovery.'},
    {n: 'Light (fat burn)', a: .6, b: .7, c: '#34D399', tip: 'You can talk easily. Burns fat steadily.'},
    {n: 'Moderate (cardio)', a: .7, b: .8, c: '#FBBF24', tip: 'Breathing faster. Builds heart fitness.'},
    {n: 'Hard', a: .8, b: .9, c: '#FB923C', tip: 'Hard to talk. Only for short periods.'},
    {n: 'Maximum', a: .9, b: 1, c: '#EE4B5C', tip: 'Very hard. Stop if you feel unwell.'}];
  function ageNow() { const v = parseInt($('zAge').value, 10); return v >= 5 && v <= 110 ? v : null; }
  function renderZones() {
    const a = ageNow(), box = $('zBody'); if (!box) return;
    if (!a) { box.innerHTML = '<p class="note">' + esc(T('Enter an age between 5 and 110.')) + '</p>'; return; }
    const mx = 220 - a, cur = liveBpm();
    let zi = -1; if (cur) ZONES.forEach((z, i) => { if (cur >= mx * z.a && (cur < mx * z.b || (i === 4 && cur >= mx * z.a))) zi = i; });
    const pct = cur ? Math.min(100, Math.max(0, (cur / mx - .4) / .6 * 100)) : null;
    let h = '<div class="z-max"><b>' + mx + '</b><small>' + esc(T('Estimated maximum heart rate (220 − age)')) + '</small></div>';
    h += '<div class="z-bar">' + ZONES.map((z, i) => '<span class="' + (i === zi ? 'on' : '') + '" style="background:' + z.c + '">' + Math.round(mx * z.a) + '</span>').join('') + (pct != null ? '<i class="z-mark" style="inset-inline-start:' + pct + '%"></i>' : '') + '</div>';
    h += '<p class="z-now">' + (cur ? esc(fmt('Your heart rate now: {n} BPM', {n: cur})) + (zi >= 0 ? ' · <b>' + esc(T(ZONES[zi].n)) + '</b>' : ' · ' + esc(T('Below the exercise zones (resting)'))) : esc(T('Connect the device to see where your heart rate is now.'))) + '</p>';
    h += '<table><thead><tr><th>' + esc(T('Zone')) + '</th><th>%</th><th>BPM</th><th>' + esc(T('What it feels like')) + '</th></tr></thead><tbody>' + ZONES.map((z, i) => '<tr class="' + (i === zi ? 'on' : '') + '"><td><i class="z-dot" style="background:' + z.c + '"></i> ' + esc(T(z.n)) + '</td><td>' + Math.round(z.a * 100) + '–' + Math.round(z.b * 100) + '</td><td><b>' + Math.round(mx * z.a) + '–' + Math.round(mx * z.b) + '</b></td><td>' + esc(T(z.tip)) + '</td></tr>').join('') + '</tbody></table>';
    box.innerHTML = h;
  }
  if ($('zAge')) { $('zAge').value = user.age || ''; $('zAge').oninput = renderZones; renderZones(); setInterval(() => { if (!$('v-zones').hidden) renderZones(); }, 1500); }

  /* ================= routing hooks ================= */
  function onRoute() {
    const h = location.hash;
    if (h === '#report') renderReport();
    if (h === '#zones') { if ($('zAge') && !$('zAge').value && user.age) $('zAge').value = user.age; renderZones(); }
    if (h !== '#breathe' && br) brStop(false);
  }
  window.addEventListener('hashchange', onRoute); onRoute();
})();
