/* ===== Helpers ===== */
const T = (window.I18N && window.I18N.t) || (x => x);
const $ = id => document.getElementById(id);
const all = sel => document.querySelectorAll(sel);
const setAll = (k, v) => all('[data-k="' + k + '"]').forEach(e => e.textContent = v);
const canvas = $('ecg'), canvas2 = $('ecg2'), gVal = $('gVal');

/* ===== State ===== */
let running = true, bpm = 72, sound = false;
let readings = [], seconds = 0, phase = 0;
const wave = Array(300).fill(60);
const spoSeries = [];                                    // blood oxygen is simulated; only while a signal exists (demo mode or a connected device)
let spo2 = 97, spoReadings = [];
const log = (() => { try { return JSON.parse(localStorage.getItem('pulsecare_log' + PC.ns) || '[]'); } catch (e) { return []; } })();                              // history rows {time, bpm}

/* ===== Settings (saved in the browser) ===== */
const S = {name: 'User', low: 60, high: 100, spoLow: 95, sound: false};
try { Object.assign(S, JSON.parse(localStorage.getItem('pulsecare' + PC.ns) || '{}')); } catch (e) {}
S.name = PC.user.name;
function save(){ try { localStorage.setItem('pulsecare' + PC.ns, JSON.stringify(S)); } catch (e) {} }

/* ===== Gauge ===== */
const ARC = 386;
function setGauge(v){
  const p = Math.min(Math.max((v - 40) / 100, 0), 1);
  gVal.style.strokeDasharray = ARC + ' 515';
  gVal.style.strokeDashoffset = ARC * (1 - p);
}

/* ===== ECG shape ===== */
function beatShape(t){
  if (t < 0.10) return 62 + Math.sin(t / 0.10 * Math.PI) * 4;
  if (t > 0.18 && t < 0.22) return 62 - (t - 0.18) / 0.04 * 12;
  if (t >= 0.22 && t < 0.28) return 50 + (t - 0.22) / 0.06 * 42;
  if (t >= 0.28 && t < 0.34) return 92 - (t - 0.28) / 0.06 * 56;
  if (t >= 0.34 && t < 0.38) return 36 + (t - 0.34) / 0.04 * 26;
  if (t > 0.50 && t < 0.70) return 62 + Math.sin((t - 0.5) / 0.2 * Math.PI) * 8;
  return 62;
}

/* ===== Drawing (works for any canvas) ===== */
/* colors come from CSS custom properties on the canvas (--c-line, --c-text, --c-grid, --c-fill-a, --c-fill-b, --c-glow) */
const chartTheme = new WeakMap();
function themeOf(cv){
  let t = chartTheme.get(cv);
  if (!t){
    const cs = getComputedStyle(cv), g = n => cs.getPropertyValue(n).trim();
    t = {line: g('--c-line') || '#E5484D', text: g('--c-text') || '#5B7279', grid: g('--c-grid') || '#DCE6E4',
         fillA: g('--c-fill-a') || 'rgba(229,72,77,.16)', fillB: g('--c-fill-b') || 'rgba(229,72,77,0)', glow: Number(g('--c-glow')) || 0};
    chartTheme.set(cv, t);
  }
  return t;
}
const CHART_FONT = '"IBM Plex Sans", "IBM Plex Sans Arabic", system-ui, sans-serif';
function drawChart(cv, fs){
  const c = cv.getContext('2d'), w = cv.width, h = cv.height, L = fs * 3, B = fs * 2, T = 10;
  c.clearRect(0, 0, w, h);
  const th = themeOf(cv);
  c.font = fs + 'px ' + CHART_FONT; c.fillStyle = th.text; c.strokeStyle = th.grid; c.lineWidth = 1;
  const y = v => T + (h - B - T) * (1 - (v - 40) / 60);
  [40, 60, 80, 100].forEach(v => {
    c.beginPath(); c.moveTo(L, y(v)); c.lineTo(w, y(v)); c.stroke();
    c.fillText(v, 12, y(v) + 5);
  });
  const now = new Date();
  for (let i = 0; i < 5; i++){
    const d = new Date(now - (4 - i) * 5 * 60000);
    c.fillText(d.toTimeString().slice(0, 5), L + i * (w - L - fs * 3) / 4 - 4, h - 6);
  }
  const step = (w - L) / (wave.length - 1);
  c.beginPath();
  wave.forEach((v, i) => i ? c.lineTo(L + i * step, y(v)) : c.moveTo(L, y(v)));
  c.strokeStyle = th.line; c.lineWidth = 2.5; c.lineJoin = 'round';
  if (th.glow){ c.shadowColor = th.line; c.shadowBlur = th.glow; }
  c.stroke(); c.shadowBlur = 0;
  c.lineTo(w, h - B); c.lineTo(L, h - B); c.closePath();
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, th.fillA); g.addColorStop(1, th.fillB);
  c.fillStyle = g; c.fill();
}

/* ===== Heartbeat sound ===== */
let audio;
function thump(freq, when, vol){
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = freq; o.type = 'sine';
  g.gain.setValueAtTime(vol, when);
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.15);
  o.connect(g).connect(audio.destination);
  o.start(when); o.stop(when + 0.16);
}
function lubDub(){
  if (!sound) return;
  audio = audio || new (window.AudioContext || window.webkitAudioContext)();
  const t = audio.currentTime;
  thump(60, t, 0.9); thump(48, t + 0.22, 0.6);
}
function setSound(v){
  sound = v; S.sound = v; save();
  all('.js-sound').forEach(b => b.innerHTML = v ? '<i class="fa-solid fa-volume-high"></i>' : '<i class="fa-solid fa-volume-xmark"></i>');
  $('setSound').checked = v;
}
all('.js-sound').forEach(b => b.onclick = () => setSound(!sound));

/* ===== Router: sidebar links switch pages ===== */
const views = ['dashboard', 'live', 'spo2', 'finger', 'daily', 'ai', 'forecast', 'zones', 'breathe', 'report', 'history', 'settings'];
let current = 'dashboard';
function route(){
  const h = location.hash.slice(1);
  current = views.includes(h) ? h : 'dashboard';
  views.forEach(n => $('v-' + n).hidden = n !== current);
  all('.nav a').forEach(a => a.classList.toggle('active', a.dataset.view === current));
  if (current === 'history') renderHistory();
  if (current === 'forecast') renderFcStats();
  if (current === 'dashboard' || current === 'spo2') drawSpo();
  const act = document.querySelector('.nav a.active');
  if (act) act.scrollIntoView({inline: 'center', block: 'nearest'});
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

/* ===== Waveform loop ===== */
let last = performance.now(), beatFired = false;
function loop(now){
  if (running){
    const dt = (now - last) / 1000;
    phase += dt * bpm / 60;
    const t = phase % 1;
    const flat = devState === 'waiting' || devState === 'off';   // no device, or no pulse yet: flat line, no beat sound
    wave.push(flat ? 62 : beatShape(t) + (Math.random() - .5) * 1.5);
    wave.shift();
    if (!flat && t > 0.22 && !beatFired){
      beatFired = true; lubDub();
      all('.js-heart').forEach(h => { h.classList.add('beat'); setTimeout(() => h.classList.remove('beat'), 350); });
    }
    if (t < 0.22) beatFired = false;
    if (current === 'dashboard') drawChart(canvas, 21);
    if (current === 'live') drawChart(canvas2, 19);
  }
  last = now;
  requestAnimationFrame(loop);
}

/* ===== Status helper ===== */
function applyStatus(){
  if (devState === 'off' || devState === 'waiting'){
    all('.js-status').forEach(s => { s.innerHTML = '<i class="fa-solid fa-plug-circle-xmark"></i> ' + T(devState === 'off' ? 'Not connected' : 'No signal'); s.className = 'badge js-status off'; });
    return;
  }
  const ok = bpm >= S.low && bpm <= S.high;
  all('.js-status').forEach(s => {
    s.innerHTML = ok ? '<i class="fa-solid fa-circle-check"></i> ' + T('Normal Range') : '<i class="fa-solid fa-triangle-exclamation"></i> ' + T('Out of Range');
    s.className = 'badge js-status ' + (ok ? 'ok' : 'warn');
  });
}

/* ===== Blood oxygen (SpO2) ===== */
const RING = 326.7;
function spoState(v){
  if (v >= S.spoLow) return ['ok', 'circle-check', 'Normal'];
  if (v >= 90) return ['warn', 'triangle-exclamation', 'Low'];
  return ['bad', 'triangle-exclamation', 'Very low'];
}
function applySpo(){
  if (devState === 'off' || devState === 'waiting'){            // no signal: show nothing
    all('.js-ring').forEach(r => { r.style.strokeDasharray = RING; r.style.strokeDashoffset = RING; r.dataset.s = 'off'; });
    all('.js-spo-status').forEach(b => { b.className = 'badge js-spo-status off'; b.innerHTML = '<i class="fa-solid fa-plug-circle-xmark"></i> ' + T(devState === 'off' ? 'Not connected' : 'No signal'); });
    setAll('spo2', '--'); setAll('spoAvg', '--'); setAll('spoMax', '--'); setAll('spoMin', '--');
    drawSpo();
    return;
  }
  const v = Math.round(spo2), st = spoState(v);
  all('.js-ring').forEach(r => { r.style.strokeDasharray = RING; r.style.strokeDashoffset = RING * (1 - Math.min(v, 100) / 100); r.dataset.s = st[0]; });
  all('.js-spo-status').forEach(b => { b.className = 'badge js-spo-status ' + st[0]; b.innerHTML = '<i class="fa-solid fa-' + st[1] + '"></i> ' + T(st[2]); });
}
function drawSpoChart(cv, fs){
  if (!cv) return;
  const c = cv.getContext('2d'), w = cv.width, h = cv.height, L = fs * 3, B = 10, T = 10;
  c.clearRect(0, 0, w, h);
  const th = themeOf(cv);
  c.font = fs + 'px ' + CHART_FONT; c.fillStyle = th.text; c.strokeStyle = th.grid; c.lineWidth = 1;
  const y = v => T + (h - B - T) * (1 - (v - 85) / 15);
  [85, 90, 95, 100].forEach(v => { c.beginPath(); c.moveTo(L, y(v)); c.lineTo(w, y(v)); c.stroke(); c.fillText(v + '%', 12, y(v) + 5); });
  if (spoSeries.length < 2) return;
  const step = (w - L) / (spoSeries.length - 1);
  c.beginPath();
  spoSeries.forEach((v, i) => i ? c.lineTo(L + i * step, y(Math.min(Math.max(v, 85), 100))) : c.moveTo(L, y(Math.min(Math.max(v, 85), 100))));
  c.strokeStyle = th.line; c.lineWidth = 2.5; c.lineJoin = 'round'; c.stroke();
  c.lineTo(w, h - B); c.lineTo(L, h - B); c.closePath();
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, th.fillA); g.addColorStop(1, th.fillB);
  c.fillStyle = g; c.fill();
}
function drawSpo(){ drawSpoChart($('spoChart'), 19); drawSpoChart($('spoChart2'), 18); }

/* ===== Notifications (bell) ===== */
const NOTES_KEY = 'pulsecare_notes' + PC.ns;
let notes = [];
try { notes = JSON.parse(localStorage.getItem(NOTES_KEY) || '[]'); } catch (e) {}
function saveNotes(){ try { localStorage.setItem(NOTES_KEY, JSON.stringify(notes.slice(0, 50))); } catch (e) {} }
const NOTE_TEXT = {   // kind -> [icon, level, title, text with {placeholders}]
  welcome:  ['fa-heart-pulse', 'ok',   'Welcome to PulseCore', "Monitoring is on. We'll alert you here if a reading goes out of range."],
  bpm_high: ['fa-heart-circle-exclamation', 'warn', 'High heart rate', 'Your heart rate reached {v} BPM, above your normal range ({low}-{high}). Sit down and breathe slowly.'],
  bpm_low:  ['fa-heart-circle-exclamation', 'warn', 'Low heart rate', 'Your heart rate dropped to {v} BPM, below your normal range ({low}-{high}).'],
  bpm_ok:   ['fa-heart-circle-check', 'ok', 'Heart rate back to normal', 'Your heart rate is {v} BPM again.'],
  spo2_low: ['fa-lungs', 'warn', 'Blood oxygen is low', 'Your SpO₂ is {v}%, below {min}%. Rest, breathe deeply, and recheck in a few minutes.'],
  spo2_bad: ['fa-lungs', 'bad',  'Blood oxygen is very low', 'Your SpO₂ is {v}%. If you feel short of breath or dizzy, seek medical care now.'],
  spo2_ok:  ['fa-lungs', 'ok',   'Blood oxygen back to normal', 'Your SpO₂ is {v}% again.']
};
const lastNote = {};
function notify(kind, vars){
  const now = Date.now();
  if (kind !== 'welcome' && lastNote[kind] && now - lastNote[kind] < 120000) return;   // do not repeat the same alert too often
  lastNote[kind] = now;
  notes.unshift({id: now + Math.random().toString(36).slice(2, 5), ts: now, kind, vars: vars || {}, read: false});
  notes = notes.slice(0, 50); saveNotes(); renderNotes();
}
function fmtVars(str, vars){ return str.replace(/\{(\w+)\}/g, (m, k) => vars[k] != null ? vars[k] : m); }
function noteTime(ts){
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return T('Just now');
  if (m < 60) return fmtVars(T('{n} min ago'), {n: m});
  return new Date(ts).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
}
function renderNotes(){
  const unread = notes.filter(n => !n.read).length;
  $('bellBtn').classList.toggle('has-unread', unread > 0);
  const list = $('npList');
  if (!notes.length){ list.innerHTML = '<p class="np-empty"><i class="fa-regular fa-bell-slash"></i> ' + T('No notifications yet') + '</p>'; return; }
  list.innerHTML = '';
  notes.forEach(n => {
    const d = NOTE_TEXT[n.kind]; if (!d) return;
    const row = document.createElement('div');
    row.className = 'np-item ' + d[1] + (n.read ? '' : ' unread');
    row.innerHTML = '<span class="np-ico"><i class="fa-solid ' + d[0] + '"></i></span><div class="np-body"><b></b><p></p><small></small></div>';
    row.querySelector('b').textContent = T(d[2]);
    row.querySelector('p').textContent = fmtVars(T(d[3]), n.vars);
    row.querySelector('small').textContent = noteTime(n.ts);
    list.appendChild(row);
  });
}
function placeNotes(){
  const p = $('notifPanel'), r = $('bellBtn').getBoundingClientRect();
  const w = Math.min(360, innerWidth - 24);
  p.style.width = w + 'px'; p.style.top = (r.bottom + 10) + 'px';
  const rtl = document.documentElement.dir === 'rtl';
  const left = rtl ? Math.max(12, Math.min(r.left, innerWidth - w - 12)) : Math.max(12, Math.min(r.right - w, innerWidth - w - 12));
  p.style.left = left + 'px';
}
function openNotes(open){
  const p = $('notifPanel');
  p.hidden = !open; $('bellBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open){ renderNotes(); placeNotes(); }
}
$('bellBtn').onclick = e => { e.stopPropagation(); openNotes($('notifPanel').hidden); };
$('npRead').onclick = () => { notes.forEach(n => { n.read = true; }); saveNotes(); renderNotes(); };
$('npClear').onclick = () => { notes = []; saveNotes(); renderNotes(); };
document.addEventListener('click', e => { if (!$('notifPanel').hidden && !$('notifPanel').contains(e.target)) openNotes(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') openNotes(false); });
window.addEventListener('resize', () => { if (!$('notifPanel').hidden) placeNotes(); });
window.addEventListener('scroll', () => openNotes(false), {passive: true});
setInterval(() => { if (!$('notifPanel').hidden) renderNotes(); }, 30000);   // keep "x min ago" fresh

let lastB = 'ok', lastS = 'ok';
function checkAlerts(){
  const v = Math.round(spo2);
  const b = bpm < S.low ? 'low' : bpm > S.high ? 'high' : 'ok';
  const o = v >= S.spoLow ? 'ok' : v >= 90 ? 'low' : 'bad';
  if (b !== lastB){ lastB = b; notify('bpm_' + b, {v: bpm, low: S.low, high: S.high}); }
  if (o !== lastS){ lastS = o; notify('spo2_' + o, {v, min: S.spoLow}); }
}
try {
  if (!localStorage.getItem('pulsecare_notes_init' + PC.ns)){ localStorage.setItem('pulsecare_notes_init' + PC.ns, '1'); notify('welcome'); }
} catch (e) {}
renderNotes();

/* ===== Every second: new reading ===== */
/* ===== Heart-rate numbers: simulated (demo) or real from an Arduino (arduino.js calls feed()/setSource()) ===== */
const idleSrc = () => 'demo';                            // no device connected: the site shows its own signal (demo numbers) like at the start
window.PCIdleSrc = () => 'demo';
const live = {src: idleSrc(), bpm: null, ts: 0};
let devState = idleSrc();                                // 'demo' | 'off' | 'live' | 'waiting'
function paintLive(){
  const v = running, sig = devState === 'demo' || devState === 'live';
  all('.js-live').forEach(b => {
    b.innerHTML = !v ? '<i class="fa-solid fa-pause"></i> ' + T('Paused') : sig ? '<i class="fa-solid fa-circle"></i> ' + T('Live') : '<i class="fa-solid fa-circle"></i> ' + T(devState === 'off' ? 'Not connected' : 'No signal');
    b.classList.toggle('off', !(v && sig));
  });
}
function setDev(state){
  devState = state; paintLive();
  const txt = T(state === 'live' ? (live.src === 'cam' ? 'Camera pulse' : 'Arduino connected') : state === 'waiting' ? 'Waiting for the Arduino' : state === 'off' ? 'Not connected' : 'Demo data');
  if ($('espText')){ $('espText').textContent = txt; $('espBox').dataset.state = state; }
}
function feed(bpmValue){ live.bpm = bpmValue > 0 ? bpmValue : null; live.ts = Date.now(); }     // 0 / nothing = no finger on the sensor
function setSource(src){ live.src = src; live.bpm = null; live.ts = 0; setDev(src === 'demo' ? 'demo' : src === 'off' ? 'off' : 'waiting'); }
function nextBpm(){                                      // false = no real heart rate right now
  if (live.src === 'off'){ setDev('off'); return false; }
  if (live.src === 'demo'){
    bpm = Math.round(Math.min(Math.max(bpm + (Math.random() - .5) * 4, 58), 95));
    setDev('demo'); return true;
  }
  if (live.bpm == null || Date.now() - live.ts > 8000){ setDev('waiting'); return false; }
  bpm = Math.round(live.bpm); setDev('live'); return true;
}

function noSignalUI(){                                   // nothing to show: no device, or the finger is not on the sensor
  setAll('bpm', '--'); setGauge(0); applyStatus(); applySpo();
  if (!readings.length){ setAll('avg', '--'); setAll('max', '--'); setAll('min', '--'); setAll('mins', '--'); }
}
function tick(){
  if (!running) return;
  if (nextBpm()){
    readings.push(bpm); seconds++;
    setAll('bpm', bpm); setGauge(bpm); applyStatus();
    setAll('avg', Math.round(readings.reduce((a, b) => a + b) / readings.length));
    setAll('max', Math.max(...readings));
    setAll('min', Math.min(...readings));
    setAll('mins', Math.floor(seconds / 60));
  } else {
    noSignalUI();
  }
  if (devState === 'demo' || devState === 'live'){
    spo2 = Math.min(Math.max(spo2 + (Math.random() - .5) * 0.9, 94.2), 99.6);          // blood oxygen is still simulated (no SpO2 sensor yet)
    spoSeries.push(spo2); if (spoSeries.length > 60) spoSeries.shift(); spoReadings.push(spo2);
    setAll('spo2', Math.round(spo2));
    setAll('spoAvg', Math.round(spoReadings.reduce((a, b) => a + b) / spoReadings.length));
    setAll('spoMax', Math.round(Math.max(...spoReadings)));
    setAll('spoMin', Math.round(Math.min(...spoReadings)));
    applySpo(); drawSpo(); checkAlerts();
  }
  setAll('sync', new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}));
}
setInterval(tick, 1000);

/* ===== History: one row every 5 seconds ===== */
function renderHistory(){
  $('histBody').innerHTML = log.slice(-30).reverse().map(r => {
    const ok = r.bpm >= S.low && r.bpm <= S.high;
    return '<tr><td>' + r.time + (r.demo ? ' <span class="tag-demo">' + T('Demo') + '</span>' : '') + '</td><td><b>' + r.bpm + '</b></td><td>' + (r.spo2 != null ? r.spo2 + '%' : '—') + '</td><td>' + (ok && (r.spo2 == null || r.spo2 >= S.spoLow) ? '<i class="fa-solid fa-circle-check"></i> ' + T('Normal') : '<i class="fa-solid fa-triangle-exclamation"></i> ' + T('Out of range')) + '</td></tr>';
  }).join('') || '<tr><td colspan="4">' + T('No readings yet.') + '</td></tr>';
}
$('clearHist').onclick = () => {
  if (!log.length){ renderHistory(); return; }
  if (!confirm(T('Delete all saved readings of this profile? This cannot be undone.'))) return;
  log.length = 0;
  try { localStorage.setItem('pulsecare_log' + PC.ns, '[]'); } catch (e) {}
  renderHistory(); renderFcStats();
};
setInterval(() => {
  if (!running || (devState !== 'live' && devState !== 'demo')) return;          // saves real readings, and demo numbers too (marked 'demo'); nothing while there is no signal
  log.push({ts: Date.now(), time: new Date().toLocaleTimeString(), bpm, spo2: Math.round(spo2), demo: devState === 'demo'});
  if (log.length > 2000) log.splice(0, log.length - 2000);
  try { localStorage.setItem('pulsecare_log' + PC.ns, JSON.stringify(log)); } catch (e) {}
  if (current === 'history') renderHistory();
  if (current === 'forecast') renderFcStats();
}, 5000);

/* ===== Start / Pause ===== */
function setRunning(v){
  running = v;
  $('startBtn').classList.toggle('on', v);
  $('pauseBtn').classList.toggle('on', !v);
  paintLive();
}
$('startBtn').onclick = () => setRunning(true);
$('pauseBtn').onclick = () => setRunning(false);
$('histBtn').onclick = () => location.hash = '#history';
all('[data-act]').forEach(b => b.onclick = () => setRunning(b.dataset.act === 'start'));

/* ===== Bars ===== */
const trend = {
  today: {labels: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], data: [65,78,66,78,90,70,72]},
  week:  {labels: ['W1','W2','W3','W4','W5','W6','W7'], data: [70,64,80,75,68,82,74]},
  month: {labels: ['Jan','Feb','Mar','Apr','May','Jun','Jul'], data: [60,72,68,85,77,66,80]}
};
function renderBars(el, labels, data){
  el.innerHTML = data.map((v, i) =>
    '<div class="bar"><div class="fill"><i style="height:0" data-h="' + v + '"></i></div><span>' + T(labels[i]) + '</span></div>').join('');
  requestAnimationFrame(() => el.querySelectorAll('i').forEach(d => d.style.height = d.dataset.h + '%'));
}
$('tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  all('#tabs button').forEach(x => x.classList.toggle('on', x === b));
  renderBars($('bars'), trend[b.dataset.r].labels, trend[b.dataset.r].data);
});
renderBars($('bars'), trend.today.labels, trend.today.data);
renderBars($('bars2'), ['8AM','9AM','10AM','11AM','12PM','1PM','2PM'], [68,72,70,78,74,71,69]);

/* ===== Direct Gemini call (key stays in this browser only) ===== */
const cleanKey = k => String(k || '').replace(/^\s*(export\s+)?GEMINI_API_KEY\s*=/i, '').replace(/[\s"'\u200b-\u200f\ufeff]/g, '');
const getKey = () => { try { return cleanKey(localStorage.getItem('pulsecare_key')); } catch (e) { return ''; } };
const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
// Google retires models for new accounts, so remember the last one that worked and try it first.
function modelOrder(){
  let saved = ''; try { saved = localStorage.getItem('pulsecare_model') || ''; } catch (e) {}
  return GEMINI_MODELS.indexOf(saved) > 0 ? [saved].concat(GEMINI_MODELS.filter(m => m !== saved)) : GEMINI_MODELS;
}
function markModel(m){ try { localStorage.setItem('pulsecare_model', m); } catch (e) {} }
const KEY_REJECTED = 'Google rejected this API key. In Settings, paste the whole key again (no spaces), press Test key, or create a new key at aistudio.google.com/apikey.';
const BUSY = /high demand|overloaded|unavailable|try again later|\b503\b/i;
const friendlyErr = m => BUSY.test(m) ? "Google's AI servers are busy right now. Please try again in a minute." : m;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function profileLine(){
  const u = PC.user;
  return 'User profile: name ' + u.name + ', age ' + u.age + ', chronic condition: ' + (u.condition || 'none reported') + '. Take the age and condition into account (for example, normal ranges and cautions differ with age or conditions such as diabetes, hypertension, asthma or heart disease).';
}
function systemPrompt(v){
  return [
    'You are the AI Wellbeing Assistant inside PulseCore, a smart heart-monitor web app (ESP32 sensor).',
    profileLine(),
    (window.PCVoice && window.PCVoice.short()) ? 'VOICE MODE: the user is talking to you by voice and may be unable to type or read. Your answer will be read aloud by a text-to-speech voice. Reply in the same language the user just spoke. If the user spoke Arabic, answer in natural, friendly Egyptian colloquial Arabic (عامية مصرية) with simple everyday words, and write EVERY word with full Arabic diacritics (tashkeel: fatha, damma, kasra, sukun, shadda, tanwin) so the voice pronounces it correctly. If the user spoke English, answer in simple natural English. Keep it to 1 to 3 short, calm sentences. No lists, markdown, emojis, links or numbers written as symbols.' : '',
    'The app interface language is ' + (window.I18N && window.I18N.ar ? 'Arabic (Egyptian dialect)' : 'English') + '. Reply in the language the user writes in; if unsure, use the interface language.',
    v.bpm ? 'Live readings right now: heart rate ' + v.bpm + ' BPM; average today ' + v.avg + ', highest ' + v.max + ', lowest ' + v.min + '; monitoring time ' + v.minutes + ' min. A normal resting range is about 60-100 BPM. Blood oxygen (SpO2) right now: ' + v.spo2 + '% (normal is 95-100%; below 90% is urgent).' : 'There is NO live heart-rate reading right now (the device is not connected or no finger is on the sensor). Do not invent a heart rate; if asked, say a device must be connected first. A normal resting range is about 60-100 BPM.',
    '',
    'Rules:',
    '- Answer naturally and helpfully, like a knowledgeable and friendly assistant. Keep answers concise (up to about 4 short sentences).',
    "- Reply in the same language and dialect the user writes in (Egyptian Arabic if they write Egyptian Arabic).",
    '- Your scope is ONLY health: heart health, medical questions, symptoms, sleep, stress, anxiety, exercise, nutrition and wellbeing. If the user asks about anything unrelated (programming, homework, news, etc.), politely say you can only help with health and heart topics.',
    '- Use the live readings when they help (for example, say if the BPM is normal or a bit high).',
    '- You are not a doctor and cannot diagnose. If the user mentions chest pain, fainting, trouble breathing, or the BPM is far outside the normal range, tell them to contact a doctor or emergency services right away.'
  ].join('\n');
}
async function askGeminiDirect(v, onText){
  const contents = history.slice(-10).map(m => ({role: m.role === 'assistant' ? 'model' : 'user', parts: [{text: m.content.slice(0, 1000)}]}));
  let lastErr = 'unknown error';
  for (const model of modelOrder()){
    const cfg = {maxOutputTokens: 500};
    if (model.indexOf('gemini-2.5') === 0) cfg.thinkingConfig = {thinkingBudget: 0};
    const ctl = new AbortController();
    let timer = setTimeout(() => ctl.abort(), 12000);          // no first word in 12 s -> try next model
    let text = '';
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':streamGenerateContent?alt=sse', {
        method: 'POST', signal: ctl.signal,
        headers: {'Content-Type': 'application/json', 'x-goog-api-key': getKey()},
        body: JSON.stringify({systemInstruction: {parts: [{text: systemPrompt(v)}]}, contents, generationConfig: cfg})
      });
      if (!r.ok){
        let d = {}; try { d = await r.json(); } catch (e) {}
        lastErr = (d.error && d.error.message) || ('HTTP ' + r.status);
        if (r.status === 401 || r.status === 403 || /api key not valid|api key is not valid|API_KEY_INVALID|invalid api key|api key expired/i.test(lastErr)) throw new Error(KEY_REJECTED);
        if (r.status === 429) throw new Error('Too many requests or the free quota is used up. Wait a minute and try again.');
        continue;
      }
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;){
        const {value, done} = await reader.read();
        if (done) break;
        buf += dec.decode(value, {stream: true});
        const lines = buf.split('\n'); buf = lines.pop();
        for (const line of lines){
          if (line.indexOf('data:') !== 0) continue;
          try {
            const d = JSON.parse(line.slice(5));
            const parts = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
            const piece = parts.map(p => p.text || '').join('');
            if (piece){ clearTimeout(timer); text += piece; if (onText) onText(text); }
          } catch (e) {}
        }
      }
      clearTimeout(timer);
      if (text.trim()){ markModel(model); return text.trim(); }
      lastErr = 'Empty reply';
    } catch (e) {
      clearTimeout(timer);
      if (/API key is not valid|Too many requests/.test(e.message)) throw e;
      if (text.trim()) return text.trim();                      // got part of an answer: keep it
      lastErr = e.name === 'AbortError' ? 'The assistant took too long. Please try again.' : e.message;
    }
  }
  throw new Error(friendlyErr(lastErr));
}

/* ===== AI Health Forecast ===== */
function historyStats(){
  const rows = log.slice(-1000);
  if (rows.length < 12) return null;
  const nums = k => rows.map(r => r[k]).filter(x => typeof x === 'number');
  const av = a => a.reduce((p, q) => p + q, 0) / a.length;
  const r1 = x => Math.round(x * 10) / 10;
  const st = a => ({min: Math.min(...a), max: Math.max(...a), avg: r1(av(a))});
  const halves = a => { const m = Math.floor(a.length / 2); return {firstHalfAvg: r1(av(a.slice(0, m))), secondHalfAvg: r1(av(a.slice(m)))}; };
  const pct = (a, fn) => Math.round(a.filter(fn).length / a.length * 100);
  const b = nums('bpm'), o = nums('spo2');
  const iso = t => t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') : null;
  return {
    readings: rows.length, demoReadings: rows.filter(r => r.demo).length, from: iso(rows[0].ts), to: iso(rows[rows.length - 1].ts),
    heartRate: Object.assign(st(b), halves(b), {percentOutsideNormalRange: pct(b, v => v < S.low || v > S.high), normalRange: S.low + '-' + S.high}),
    bloodOxygen: o.length ? Object.assign(st(o), halves(o), {percentBelow95: pct(o, v => v < 95), percentBelow90: pct(o, v => v < 90)}) : null,
    recentReadings: rows.slice(-12).map(r => ({bpm: r.bpm, spo2: r.spo2}))
  };
}
function renderFcStats(){
  const st = historyStats(), box = $('fcStats');
  if (!st){ box.innerHTML = '<div><b>' + log.length + '</b><small>' + T('Readings saved (need at least 12)') + '</small></div>'; return; }
  box.innerHTML = '<div><b>' + st.readings + '</b><small>' + T('Readings analyzed') + '</small></div>'
    + '<div><b>' + st.heartRate.avg + '</b><small>' + T('Average BPM') + '</small></div>'
    + '<div><b>' + (st.bloodOxygen ? st.bloodOxygen.avg + '%' : '--') + '</b><small>' + T('Average SpO₂') + '</small></div>'
    + '<div><b>' + st.heartRate.percentOutsideNormalRange + '%</b><small>' + T('BPM outside range') + '</small></div>';
}
const STR = {type: 'STRING'}, STRS = {type: 'ARRAY', items: {type: 'STRING'}};
const FORECAST_SCHEMA = {
  type: 'OBJECT',
  properties: {
    riskLevel: {type: 'STRING', enum: ['low', 'moderate', 'high']}, riskLabel: STR, summary: STR, conditionsTitle: STR,
    possibleConditions: {type: 'ARRAY', items: {type: 'OBJECT', properties: {name: STR, likelihood: STR, why: STR}, required: ['name', 'likelihood', 'why']}},
    watchForTitle: STR, watchFor: STRS, tipsTitle: STR, tips: STRS, disclaimer: STR
  },
  required: ['riskLevel', 'riskLabel', 'summary', 'conditionsTitle', 'possibleConditions', 'watchForTitle', 'watchFor', 'tipsTitle', 'tips', 'disclaimer']
};
async function geminiJSON(prompt){
  let lastErr = 'unknown error';
  for (let round = 0; round < 3; round++){
  if (round) await sleep(2000 * round);              // Google is busy: wait a little and try all models again
  for (const model of modelOrder()){
    const cfg = {maxOutputTokens: 3500, responseMimeType: 'application/json', responseSchema: FORECAST_SCHEMA};
    if (model.indexOf('gemini-2.5') === 0) cfg.thinkingConfig = {thinkingBudget: 0};
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST', signal: AbortSignal.timeout(30000),
        headers: {'Content-Type': 'application/json', 'x-goog-api-key': getKey()},
        body: JSON.stringify({contents: [{role: 'user', parts: [{text: prompt}]}], generationConfig: cfg})
      });
      const d = await r.json();
      if (!r.ok){
        lastErr = (d.error && d.error.message) || ('HTTP ' + r.status);
        if (r.status === 401 || r.status === 403 || /api key not valid|api key is not valid|API_KEY_INVALID|invalid api key/i.test(lastErr))
          throw new Error(KEY_REJECTED);
        if (r.status === 429) throw new Error('Too many requests or the free quota is used up. Wait a minute and try again.');
        continue;
      }
      const parts = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
      const txt = parts.map(p => p.text || '').join('').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
      const out = JSON.parse(txt); markModel(model); return out;
    } catch (e){
      if (/API key is not valid|Too many requests/.test(e.message)) throw e;
      lastErr = e.name === 'TimeoutError' ? 'The analysis took too long. Please try again.'
        : e instanceof SyntaxError ? 'The AI sent an unreadable answer. Please press Analyze again.' : e.message;
    }
  }
  if (!BUSY.test(lastErr)) break;
  }
  throw new Error(friendlyErr(lastErr));
}
function el(tag, cls, text){ const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function renderForecast(d, lang){
  const box = $('fcResult'); box.innerHTML = ''; box.hidden = false;
  box.dir = /arabic/i.test(lang) ? 'rtl' : 'ltr';
  const lvl = String(d.riskLevel || 'low').toLowerCase();
  const cls = lvl === 'high' ? 'bad' : lvl === 'moderate' ? 'warn' : 'ok';
  const head = el('div', 'card-head'); head.appendChild(el('h3', '', T('Your forecast')));
  head.appendChild(el('span', 'badge ' + cls, (d.riskLabel || lvl).toString()));
  box.appendChild(head);
  box.appendChild(el('p', 'fc-summary', d.summary || ''));
  const conds = Array.isArray(d.possibleConditions) ? d.possibleConditions : [];
  if (conds.length){
    box.appendChild(el('h4', '', d.conditionsTitle || T('Possible concerns')));
    const ul = el('ul', 'fc-list');
    conds.slice(0, 6).forEach(c => {
      const li = el('li'); const t = el('div', 'fc-cond');
      t.appendChild(el('b', '', c.name || ''));
      const lk = String(c.likelihood || '').toLowerCase();
      t.appendChild(el('span', 'badge ' + (/high|عال/.test(lk) ? 'bad' : /moder|medium|متوسط/.test(lk) ? 'warn' : 'ok'), c.likelihood || ''));
      li.appendChild(t); li.appendChild(el('p', 'note', c.why || '')); ul.appendChild(li);
    });
    box.appendChild(ul);
  }
  [['watchForTitle', T('What to watch'), 'watchFor'], ['tipsTitle', T('What you can do'), 'tips']].forEach(([tk, tdef, k]) => {
    const arr = Array.isArray(d[k]) ? d[k] : [];
    if (!arr.length) return;
    box.appendChild(el('h4', '', d[tk] || tdef));
    const ul = el('ul', 'fc-bullets'); arr.slice(0, 6).forEach(x => ul.appendChild(el('li', '', String(x)))); box.appendChild(ul);
  });
  box.appendChild(el('p', 'fc-disclaimer', d.disclaimer || T('This is not a medical diagnosis. Please talk to a doctor about any concern.')));
}
async function runForecast(){
  const msg = $('fcMsg'), btn = $('fcBtn');
  const st = historyStats();
  if (!st){ msg.textContent = ' ' + T('Keep monitoring for a little while - at least 12 saved readings are needed.'); return; }
  if (!getKey()){ msg.innerHTML = ' ' + T('Add your Gemini API key first:') + ' <a href="#settings">' + T('Open Settings') + '</a>.'; return; }
  const lang = $('fcLang').value, age = $('fcAge').value.trim(), notes = $('fcNotes').value.trim();
  btn.disabled = true; msg.textContent = ' ' + T('Analyzing your history...');
  const prompt = [
    'You are a careful health-insights assistant inside PulseCore, a heart-rate and blood-oxygen (SpO2) monitoring app.',
    'Based ONLY on the user data below, estimate what health risks the person might face if these patterns continue, and which conditions are worth discussing with a doctor.',
    'Rules: you are not a doctor and cannot diagnose; use cautious wording such as "may", "could", "worth checking". Do not invent data. If the readings look normal, say so and keep riskLevel "low". If values are dangerous (for example SpO2 below 90% or very abnormal heart rate), set riskLevel "high" and say to seek medical care.',
    'Heart-rate and SpO2 values from a wearable sensor can be inaccurate, so mention that when it matters.',
    'If demoReadings is greater than 0, part of the data is demo (test) numbers, not real measurements; say so briefly and do not draw strong conclusions from them.',
    'Write every text field in: ' + lang + '.',
    'Return ONLY JSON with this shape: {"riskLevel":"low|moderate|high","riskLabel":"short label in the output language","summary":"2-3 sentences","conditionsTitle":"heading","possibleConditions":[{"name":"","likelihood":"Low|Moderate|High in the output language","why":"one sentence tied to the data"}],"watchForTitle":"heading","watchFor":["..."],"tipsTitle":"heading","tips":["..."],"disclaimer":"one sentence"}. Max 4 conditions, 4 watchFor, 5 tips.',
    '',
    'User age: ' + (age || 'not given'),
    'Chronic condition: ' + (PC.user.condition || 'none reported'),
    'User notes/symptoms: ' + (notes || 'none'),
    'History summary (JSON): ' + JSON.stringify(st)
  ].join('\n');
  try {
    const d = await geminiJSON(prompt);
    renderForecast(d, lang); msg.textContent = '';
    $('fcResult').scrollIntoView({behavior: 'smooth', block: 'start'});
  } catch (err){ msg.textContent = ' ' + T('Error:') + ' ' + T(err.message); }
  btn.disabled = false;
}
$('fcBtn').onclick = runForecast;

/* ===== AI assistant (real AI through our backend: POST /api/chat) ===== */
const history = [];
let waiting = false;

function addMsg(role, text){
  const d = document.createElement('div');
  d.className = 'msg ' + role; d.dir = 'auto'; d.textContent = text;
  $('log').appendChild(d); $('log').scrollTop = $('log').scrollHeight;
  return d;
}
addMsg('bot', T("Hi! I'm your wellbeing assistant. Tell me how you're feeling."));

/* spoken Arabic arrives with diacritics (for the voice); on screen we show it without them */
const vis = s => (window.PCVoice && window.PCVoice.plain) ? window.PCVoice.plain(s) : s;
async function ask(text){
  if (waiting || !text) return {ok: false, text: ''};
  waiting = true;
  all('.chatform input').forEach(i => i.disabled = true);
  addMsg('user', text);
  const pending = addMsg('bot', '...');
  $('bubble').textContent = '...';
  history.push({role: 'user', content: text});
  const has = (devState === 'demo' || devState === 'live') && readings.length > 0;
  const avg = has ? Math.round(readings.reduce((a, b) => a + b) / readings.length) : 0;
  let reply, ok = false, noKeyErr = false;
  const vitals = has ? {spo2: Math.round(spo2), bpm, avg, max: Math.max(...readings), min: Math.min(...readings), minutes: Math.floor(seconds / 60)} : {spo2: 0, bpm: 0, avg: 0, max: 0, min: 0, minutes: 0};
  try {
    if (getKey()) {
      reply = await askGeminiDirect(vitals, t => {
        pending.textContent = vis(t); $('bubble').textContent = vis(t); $('log').scrollTop = $('log').scrollHeight;
      });          // key saved in this browser (Settings)
    } else {
      const noKey = () => { const er = new Error('No API key'); er.noKey = true; return er; };
      let r, data;
      try {
        r = await fetch((window.PULSECARE_API || '') + '/api/chat', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({messages: history, vitals, profile: {name: PC.user.name, age: PC.user.age, condition: PC.user.condition || ''}, lang: (window.I18N && window.I18N.lang) || 'en', voice: !!(window.PCVoice && window.PCVoice.short())})
        });
        data = await r.json();
      } catch (e) { throw noKey(); }                       // no backend here and no key saved
      if (!r.ok) throw new Error(data.error || 'Request failed');
      reply = data.reply;
    }
    history.push({role: 'assistant', content: vis(reply)});
    ok = true;
  } catch (err) {
    console.error(err);
    history.pop();
    reply = err.noKey ? null : T('Error:') + ' ' + T(err.name === 'TimeoutError' ? 'The assistant took too long. Please try again.' : err.message);
    noKeyErr = !!err.noKey;
    if (err.noKey){
      const html = T('To use the assistant, add your Gemini API key first.') + ' <a href="#settings">' + T('Open Settings') + '</a> ' + T('and paste it there (it is saved only in this browser).');
      pending.innerHTML = html; $('bubble').innerHTML = html; reply = null;
    }
  }
  if (reply !== null){ pending.textContent = vis(reply); $('bubble').textContent = vis(reply); }
  $('log').scrollTop = $('log').scrollHeight;
  waiting = false;
  all('.chatform input').forEach(i => { i.disabled = false; });
  if (ok && window.PCVoice) window.PCVoice.afterReply(reply);
  return {ok: ok, text: ok ? reply : (reply || ''), noKey: noKeyErr};
}
all('.chips').forEach(c => c.addEventListener('click', e => { if (e.target.dataset.m) ask(e.target.dataset.m); }));
all('form.chatform').forEach(f => f.addEventListener('submit', e => {
  e.preventDefault();
  const inp = f.querySelector('input'), v = inp.value.trim();
  if (!v) return;
  inp.value = ''; ask(v);
}));

/* ===== Settings page ===== */
function applySettings(){
  $('heroName').textContent = S.name || T('User');
  applyStatus();
}
$('setSpo').value = S.spoLow; $('setName').value = S.name; $('setLow').value = S.low; $('setHigh').value = S.high;
$('chipName').textContent = PC.user.name;
$('fcLang').value = (window.I18N && window.I18N.ar) ? 'Arabic (Egyptian dialect)' : 'English';
$('fcAge').value = PC.user.age;
$('setAge').value = PC.user.age; $('setCond').value = PC.user.condition || '';
function saveProfile(){ PC.saveUsers(); if (PC.syncProfile) PC.syncProfile(); $('chipName').textContent = PC.user.name; $('fcAge').value = PC.user.age; }
$('setName').oninput = e => { PC.user.name = e.target.value.trim() || 'User'; S.name = PC.user.name; save(); saveProfile(); applySettings(); };
$('setAge').onchange = e => { const a = Number(e.target.value); if (a >= 1 && a <= 120){ PC.user.age = a; saveProfile(); } else e.target.value = PC.user.age; };
$('setCond').onchange = e => { PC.user.condition = e.target.value.trim(); saveProfile(); };
$('testKey').onclick = async () => {
  const k = getKey(), m = $('keyMsg');
  if (!k){ m.textContent = T('Paste a key first.'); return; }
  m.textContent = T('Testing...');
  let last = '';
  for (const model of modelOrder()){
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST', signal: AbortSignal.timeout(15000),
        headers: {'Content-Type': 'application/json', 'x-goog-api-key': k},
        body: JSON.stringify({contents: [{role: 'user', parts: [{text: 'Say OK'}]}], generationConfig: {maxOutputTokens: 20}})
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok){ markModel(model); m.textContent = T('The key works (model: ' + model + ').'); return; }
      last = ((d.error && d.error.message) || ('HTTP ' + r.status));
      if (r.status === 401 || r.status === 403 || /api key not valid|API_KEY_INVALID/i.test(last)) break;   // key problem: other models will not help
    } catch (e){ last = T('Could not reach Google:') + ' ' + e.message; }
  }
  m.textContent = T('Google says:') + ' ' + last + ' (' + k.length + ')';
};
$('userChip').onclick = () => PC.logout();
$('switchBtn').onclick = () => PC.logout();
$('delBtn').onclick = () => { if (confirm(T('Delete this profile and all its saved readings from this browser?'))) PC.removeUser(); };
$('setLow').onchange = e => { S.low = Number(e.target.value) || 60; save(); applySettings(); };
$('setHigh').onchange = e => { S.high = Number(e.target.value) || 100; save(); applySettings(); };
$('setSpo').onchange = e => { S.spoLow = Math.min(Math.max(Number(e.target.value) || 95, 80), 99); save(); applySpo(); };
$('setSound').onchange = e => setSound(e.target.checked);
$('setKey').value = getKey();
$('setKey').onchange = e => {
  const v = cleanKey(e.target.value); e.target.value = v;
  try { v ? localStorage.setItem('pulsecare_key', v) : localStorage.removeItem('pulsecare_key'); } catch (err) {}
  $('keyMsg').textContent = T(v ? 'Key saved in this browser only. Press Test key to check it.' : 'Key removed.');
};

/* ===== Start ===== */
setRunning(true);
setSound(false);          // browsers block audio until a click, so it always starts off
applySettings();
if (devState === 'demo') setGauge(bpm); else noSignalUI();
applySpo();
route();
requestAnimationFrame(loop);

/* ===== Voice (dictation + voice call) lives in voice.js; it is optional and loads after the app ===== */
(function(){ const v = document.createElement('script'); v.src = 'voice.js' + ((window.PC && window.PC.ver) || ''); document.body.appendChild(v); })();

/* ===== Search box (top bar) lives in search.js ===== */
(function(){ const q = document.createElement('script'); q.src = 'search.js' + ((window.PC && window.PC.ver) || ''); document.body.appendChild(q); })();

/* ===== Arduino (USB) lives in arduino.js; it loads after the app and uses feed() / setSource() ===== */
(function(){ const a = document.createElement('script'); a.src = 'arduino.js' + ((window.PC && window.PC.ver) || ''); document.body.appendChild(a); })();

/* ===== Extras (doctor's report, breathing, heart zones) live in extras.js ===== */
(function(){ const x = document.createElement('script'); x.src = 'extras.js' + ((window.PC && window.PC.ver) || ''); document.body.appendChild(x); })();

/* ===== Finger pulse with the laptop camera lives in fingercam.js; it loads after the app ===== */
(function(){ const f = document.createElement('script'); f.src = 'fingercam.js' + ((window.PC && window.PC.ver) || ''); document.body.appendChild(f); })();
