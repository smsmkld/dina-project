/* ===== Helpers ===== */
const $ = id => document.getElementById(id);
const all = sel => document.querySelectorAll(sel);
const setAll = (k, v) => all('[data-k="' + k + '"]').forEach(e => e.textContent = v);
const canvas = $('ecg'), canvas2 = $('ecg2'), gVal = $('gVal');

/* ===== State ===== */
let running = true, bpm = 72, sound = false;
let readings = [72], seconds = 24 * 60, phase = 0;
const wave = Array(300).fill(60);
const log = [];                              // history rows {time, bpm}

/* ===== Settings (saved in the browser) ===== */
const S = {name: 'User', low: 60, high: 100, sound: false};
try { Object.assign(S, JSON.parse(localStorage.getItem('pulsecare') || '{}')); } catch (e) {}
function save(){ try { localStorage.setItem('pulsecare', JSON.stringify(S)); } catch (e) {} }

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
function drawChart(cv, fs){
  const c = cv.getContext('2d'), w = cv.width, h = cv.height, L = fs * 3, B = fs * 2, T = 10;
  c.clearRect(0, 0, w, h);
  c.font = fs + 'px Poppins, sans-serif'; c.fillStyle = '#16264f'; c.strokeStyle = '#e3ebf8'; c.lineWidth = 1;
  const y = v => T + (h - B - T) * (1 - (v - 40) / 60);
  [40, 60, 80, 100].forEach(v => {
    c.beginPath(); c.moveTo(L, y(v)); c.lineTo(w, y(v)); c.stroke();
    c.fillText(v, 4, y(v) + 5);
  });
  const now = new Date();
  for (let i = 0; i < 5; i++){
    const d = new Date(now - (4 - i) * 5 * 60000);
    c.fillText(d.toTimeString().slice(0, 5), L + i * (w - L - fs * 3) / 4 - 4, h - 6);
  }
  const step = (w - L) / (wave.length - 1);
  c.beginPath();
  wave.forEach((v, i) => i ? c.lineTo(L + i * step, y(v)) : c.moveTo(L, y(v)));
  c.strokeStyle = '#1f6feb'; c.lineWidth = 2.5; c.lineJoin = 'round'; c.stroke();
  c.lineTo(w, h - B); c.lineTo(L, h - B); c.closePath();
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(31,111,235,.18)'); g.addColorStop(1, 'rgba(31,111,235,0)');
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
  all('.js-sound').forEach(b => b.textContent = v ? '🔊' : '🔇');
  $('setSound').checked = v;
}
all('.js-sound').forEach(b => b.onclick = () => setSound(!sound));

/* ===== Router: sidebar links switch pages ===== */
const views = ['dashboard', 'live', 'daily', 'ai', 'history', 'device', 'settings'];
let current = 'dashboard';
function route(){
  const h = location.hash.slice(1);
  current = views.includes(h) ? h : 'dashboard';
  views.forEach(n => $('v-' + n).hidden = n !== current);
  all('.nav a').forEach(a => a.classList.toggle('active', a.dataset.view === current));
  if (current === 'history') renderHistory();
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
    wave.push(beatShape(t) + (Math.random() - .5) * 1.5);
    wave.shift();
    if (t > 0.22 && !beatFired){
      beatFired = true; lubDub();
      all('.js-heart').forEach(h => { h.classList.add('beat'); setTimeout(() => h.classList.remove('beat'), 350); });
    }
    if (t < 0.22) beatFired = false;
    if (current === 'dashboard') drawChart(canvas, 14);
    if (current === 'live') drawChart(canvas2, 18);
  }
  last = now;
  requestAnimationFrame(loop);
}

/* ===== Status helper ===== */
function applyStatus(){
  const ok = bpm >= S.low && bpm <= S.high;
  all('.js-status').forEach(s => {
    s.textContent = ok ? '✔ Normal Range' : '⚠ Out of Range';
    s.className = 'badge js-status ' + (ok ? 'ok' : 'warn');
  });
}

/* ===== Every second: new reading ===== */
function tick(){
  if (!running) return;
  bpm = Math.round(Math.min(Math.max(bpm + (Math.random() - .5) * 4, 58), 95));
  readings.push(bpm); seconds++;
  setAll('bpm', bpm); setGauge(bpm); applyStatus();
  setAll('avg', Math.round(readings.reduce((a, b) => a + b) / readings.length));
  setAll('max', Math.max(95, ...readings));
  setAll('min', Math.min(58, ...readings));
  setAll('mins', Math.floor(seconds / 60));
  setAll('sync', new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}));
}
setInterval(tick, 1000);

/* ===== History: one row every 5 seconds ===== */
function renderHistory(){
  $('histBody').innerHTML = log.slice(-30).reverse().map(r => {
    const ok = r.bpm >= S.low && r.bpm <= S.high;
    return '<tr><td>' + r.time + '</td><td><b>' + r.bpm + '</b></td><td>' + (ok ? '✔ Normal' : '⚠ Out of range') + '</td></tr>';
  }).join('') || '<tr><td colspan="3">No readings yet.</td></tr>';
}
setInterval(() => {
  if (!running) return;
  log.push({time: new Date().toLocaleTimeString(), bpm});
  if (current === 'history') renderHistory();
}, 5000);

/* ===== Start / Pause ===== */
function setRunning(v){
  running = v;
  $('startBtn').classList.toggle('on', v);
  $('pauseBtn').classList.toggle('on', !v);
  all('.js-live').forEach(b => { b.textContent = v ? '● Live' : '❚❚ Paused'; b.classList.toggle('off', !v); });
  all('.js-sensor').forEach(s => s.textContent = v ? '✔ Active' : '○ Idle');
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
    '<div class="bar"><div class="fill"><i style="height:0" data-h="' + v + '"></i></div><span>' + labels[i] + '</span></div>').join('');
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
const getKey = () => { try { return localStorage.getItem('pulsecare_key') || ''; } catch (e) { return ''; } };
const GEMINI_MODELS = ['gemini-2.5-flash-lite', 'gemini-flash-latest', 'gemini-flash-lite-latest'];
function systemPrompt(v){
  return [
    'You are the AI Wellbeing Assistant inside PulseCare, a smart heart-monitor web app (ESP32 sensor).',
    'Live readings right now: heart rate ' + v.bpm + ' BPM; average today ' + v.avg + ', highest ' + v.max + ', lowest ' + v.min + '; monitoring time ' + v.minutes + ' min. A normal resting range is about 60-100 BPM.',
    '',
    'Rules:',
    '- Answer naturally and helpfully, like a knowledgeable and friendly assistant. Keep answers concise (up to about 6 sentences).',
    "- Reply in the same language and dialect the user writes in (Egyptian Arabic if they write Egyptian Arabic).",
    '- Your scope is ONLY health: heart health, medical questions, symptoms, sleep, stress, anxiety, exercise, nutrition and wellbeing. If the user asks about anything unrelated (programming, homework, news, etc.), politely say you can only help with health and heart topics.',
    '- Use the live readings when they help (for example, say if the BPM is normal or a bit high).',
    '- You are not a doctor and cannot diagnose. If the user mentions chest pain, fainting, trouble breathing, or the BPM is far outside the normal range, tell them to contact a doctor or emergency services right away.'
  ].join('\n');
}
async function askGeminiDirect(v){
  const contents = history.slice(-10).map(m => ({role: m.role === 'assistant' ? 'model' : 'user', parts: [{text: m.content.slice(0, 1000)}]}));
  let lastErr = 'unknown error';
  for (const model of GEMINI_MODELS){
    const cfg = {maxOutputTokens: 1000};
    if (model.indexOf('gemini-2.5') === 0) cfg.thinkingConfig = {thinkingBudget: 0};
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'x-goog-api-key': getKey()},
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({systemInstruction: {parts: [{text: systemPrompt(v)}]}, contents, generationConfig: cfg})
      });
      const d = await r.json();
      if (r.ok){
        const parts = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
        const text = parts.map(p => p.text || '').join('').trim();
        if (text) return text;
        lastErr = 'Empty reply'; continue;
      }
      lastErr = (d.error && d.error.message) || ('HTTP ' + r.status);
      if (r.status === 403 || (r.status === 400 && /api key/i.test(lastErr))) throw new Error('The API key is not valid. Check it in Settings.');
    } catch (e) {
      if (/API key is not valid/.test(e.message)) throw e;
      lastErr = e.name === 'TimeoutError' ? 'The assistant took too long. Please try again.' : e.message;
    }
  }
  throw new Error(lastErr);
}

/* ===== AI assistant (real AI through our backend: POST /api/chat) ===== */
const history = [];
let waiting = false;

function addMsg(role, text){
  const d = document.createElement('div');
  d.className = 'msg ' + role; d.textContent = text;
  $('log').appendChild(d); $('log').scrollTop = $('log').scrollHeight;
  return d;
}
addMsg('bot', "Hi! I'm your wellbeing assistant. Tell me how you're feeling. 💙");

async function ask(text){
  if (waiting || !text) return;
  waiting = true;
  all('.chatform input').forEach(i => i.disabled = true);
  addMsg('user', text);
  const pending = addMsg('bot', '...');
  $('bubble').textContent = '...';
  history.push({role: 'user', content: text});
  const avg = Math.round(readings.reduce((a, b) => a + b) / readings.length);
  let reply;
  const vitals = {bpm, avg, max: Math.max(95, ...readings), min: Math.min(58, ...readings), minutes: Math.floor(seconds / 60)};
  try {
    if (getKey()) {
      reply = await askGeminiDirect(vitals);          // key saved in this browser (Settings)
    } else {
      const r = await fetch((window.PULSECARE_API || '') + '/api/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({messages: history, vitals})
      });
      let data;
      try { data = await r.json(); }
      catch (e) { throw new Error('No assistant yet. Open Settings and paste your Gemini API key (or run start.bat).'); }
      if (!r.ok) throw new Error(data.error || 'Request failed');
      reply = data.reply;
    }
    history.push({role: 'assistant', content: reply});
  } catch (err) {
    console.error(err);
    history.pop();
    reply = '⚠️ ' + (err.name === 'TimeoutError' ? 'The assistant took too long. Please try again.' : err.message);
  }
  pending.textContent = reply;
  $('bubble').textContent = reply;
  $('log').scrollTop = $('log').scrollHeight;
  waiting = false;
  all('.chatform input').forEach(i => { i.disabled = false; });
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
  $('heroName').textContent = S.name || 'User';
  applyStatus();
}
$('setName').value = S.name; $('setLow').value = S.low; $('setHigh').value = S.high;
$('setName').oninput = e => { S.name = e.target.value.trim() || 'User'; save(); applySettings(); };
$('setLow').onchange = e => { S.low = Number(e.target.value) || 60; save(); applySettings(); };
$('setHigh').onchange = e => { S.high = Number(e.target.value) || 100; save(); applySettings(); };
$('setSound').onchange = e => setSound(e.target.checked);
$('setKey').value = getKey();
$('setKey').onchange = e => {
  const v = e.target.value.trim();
  try { v ? localStorage.setItem('pulsecare_key', v) : localStorage.removeItem('pulsecare_key'); } catch (err) {}
  $('keyMsg').textContent = v ? '✔ Key saved in this browser only.' : 'Key removed.';
};

/* ===== Start ===== */
setRunning(true);
setSound(false);          // browsers block audio until a click, so it always starts off
applySettings();
setGauge(bpm);
route();
requestAnimationFrame(loop);
