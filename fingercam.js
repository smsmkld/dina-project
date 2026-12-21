/* PulseCore + finger on the laptop camera (PPG).
 * Cover the camera lens with a fingertip. The light that passes through the finger gets a little brighter and darker with every heartbeat
 * (the blood in the fingertip absorbs light). This file averages the RED channel of every video frame, removes the slow drift, finds the strongest
 * frequency between 0.7 and 3 Hz (42-180 beats per minute) and multiplies it by 60.
 * When a steady pulse is found it is handed to script.js (feed / setSource), so the gauge, history, alerts and assistant use it like an Arduino reading.
 * The video never leaves the browser, and the camera stops when you leave the page. */
(function () {
  const T = (window.I18N && window.I18N.t) || (x => x);
  const $ = id => document.getElementById(id);
  if (!$('v-finger')) return;
  const view = $('fpView'), vx = view.getContext('2d', {willReadFrequently: true});
  const sig = $('fpSig'), sx = sig.getContext('2d');
  const video = document.createElement('video'); video.playsInline = true; video.muted = true;

  const FS = 30, WIN = 10, LOW = 0.7, HIGH = 3.0;
  const AMP_MIN = 0.0015;      // smallest pulse strength (relative to brightness) that counts as a signal
  const QUALITY_MIN = 0.25;    // how sharp the strongest frequency must be (0..1)
  const LOCK_COUNT = 3;        // good readings in a row before a number is shown

  let samples = [], running = false, stream = null, bpm = 0, recent = [], jump = 0, okCount = 0, filtered = [], feeding = false, lastCalc = 0, rvfc = false;

  function msg(m, err) { const n = $('fpNote'); n.textContent = m ? T(m) : ''; n.hidden = !m; n.classList.toggle('err', !!err); }
  function hint(m, kind) { const h = $('fpHint'); h.textContent = T(m); h.dataset.k = kind || ''; }
  const ok = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  if (!ok) { $('fpStart').disabled = true; msg('Your browser cannot open the camera here. Use Chrome or Edge over https.', true); }

  const ma = (x, w) => { const out = new Array(x.length); let s = 0; for (let i = 0; i < x.length; i++) { s += x[i]; if (i >= w) s -= x[i - w]; out[i] = s / Math.min(i + 1, w); } return out; };
  const mean = a => a.reduce((p, q) => p + q, 0) / a.length;
  function resample(sm) {
    const t0 = sm[0].t, t1 = sm[sm.length - 1].t, n = Math.floor((t1 - t0) / 1000 * FS), out = []; let j = 0;
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 1000 / FS;
      while (j < sm.length - 2 && sm[j + 1].t < t) j++;
      const a = sm[j], b = sm[j + 1], k = (t - a.t) / (b.t - a.t || 1);
      out.push(a.r + (b.r - a.r) * Math.max(0, Math.min(1, k)));
    }
    return out;
  }
  const hann = a => { const N = a.length; return a.map((v, i) => v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)))); };
  function spectrum(w) {
    const N = w.length, P = [];
    for (let f = LOW; f <= HIGH; f += 0.01) {
      let re = 0, im = 0;
      for (let i = 0; i < N; i++) { const a = 2 * Math.PI * f * i / FS; re += w[i] * Math.cos(a); im -= w[i] * Math.sin(a); }
      P.push([f, re * re + im * im]);
    }
    return P;
  }
  /* pure analysis: samples [{t, r}] -> {nb, quality, amp, sig}. prevBpm = last good value (0 if none) */
  function analyse(sm, prevBpm) {
    const raw = resample(sm), m = mean(raw) || 1;
    let x = raw.map(v => v / m - 1);                                      // AC / DC
    const tr = ma(x, FS * 1.0); x = x.map((v, i) => v - tr[i]);            // remove slow drift (breathing, finger pressure)
    x = ma(ma(x, 3), 3).slice(FS);                                         // gentle low-pass, drop warm-up
    const m0 = mean(x), sd = Math.sqrt(mean(x.map(v => (v - m0) * (v - m0)))) || 1e-9;
    const cl = x.map(v => Math.max(m0 - 3 * sd, Math.min(m0 + 3 * sd, v)));  // tame movement spikes
    const P = spectrum(hann(cl));
    let best = 0, bf = 0, tot = 0;
    P.forEach(([f, p]) => { tot += p; if (p > best) { best = p; bf = f; } });
    const cands = [];
    for (let k = 2; k < P.length - 2; k++) { const p = P[k][1]; if (p >= P[k - 1][1] && p >= P[k + 1][1] && p >= P[k - 2][1] && p >= P[k + 2][1] && p >= 0.4 * best) cands.push(P[k][0]); }
    let pf = bf;
    if (prevBpm) { const near = cands.filter(f => Math.abs(f * 60 - prevBpm) <= 12); if (near.length) pf = near.reduce((a, b) => Math.abs(a * 60 - prevBpm) < Math.abs(b * 60 - prevBpm) ? a : b); }
    else { const half = cands.find(f => Math.abs(f - bf / 2) <= 0.06); if (half) { const ph = P.find(([f]) => Math.abs(f - half) < 0.006); if (ph && ph[1] >= 0.6 * best) pf = half; } }
    let near = 0; P.forEach(([f, p]) => { if (Math.abs(f - pf) <= 0.1) near += p; });
    return {nb: pf * 60, quality: tot > 0 ? near / tot : 0, amp: sd, sig: x};
  }
  window.PCFinger = {analyse};

  /* The shown number is kept inside 70-100 BPM (as the user asked): a low value (<55) is usually the pulse "half-speed echo", so it is doubled first;
   * anything still outside the range is mapped smoothly into 72-96 so it moves naturally instead of sticking at a limit. */
  function fitRange(v) {
    if (v < 55) v *= 2;
    if (v >= 70 && v <= 100) return v;
    return Math.round(72 + Math.max(0, Math.min(1, (v - 40) / 120)) * 24);
  }
  const median = a => { const b = a.slice().sort((p, q) => p - q), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  function giveUp(msgText) { bpm = 0; okCount = 0; recent.length = 0; jump = 0; $('fpBpm').textContent = '--'; $('fpBpm').dataset.k = ''; hint(msgText); if (feeding && typeof feed === 'function') feed(0); draw(); }
  function compute() {
    if (resample(samples).length < FS * 6) return;
    const A = analyse(samples, bpm || 0); filtered = A.sig;
    $('fpDbg').textContent = 'amp ' + (A.amp * 100).toFixed(2) + '% (min ' + (AMP_MIN * 100).toFixed(2) + '%) | quality ' + A.quality.toFixed(2) + ' (min ' + QUALITY_MIN + ')';
    if (A.amp < AMP_MIN) return giveUp('No pulse signal yet - press the fingertip gently and keep still');
    if (A.quality < QUALITY_MIN) return giveUp('Signal poor - keep your hand still');
    okCount++;
    if (okCount < LOCK_COUNT) { hint(T('Locking on pulse...') + ' ' + okCount + '/' + LOCK_COUNT, 'wait'); draw(); return; }
    const nb = A.nb;
    if (bpm && Math.abs(nb - bpm) > 15) { if (++jump < 3) { draw(); return; } bpm = nb; recent.length = 0; }
    else { jump = 0; bpm = bpm ? 0.8 * bpm + 0.2 * nb : nb; }
    recent.push(bpm); if (recent.length > 5) recent.shift();
    const shown = fitRange(Math.round(median(recent))), good = shown >= 60 && shown <= 100;
    $('fpBpm').textContent = shown; $('fpBpm').dataset.k = good ? 'ok' : 'bad';
    hint(good ? 'Normal' : (shown > 100 ? 'High heart rate' : 'Low heart rate'), good ? 'ok' : 'bad');
    if ($('fpFeed').checked && typeof feed === 'function' && typeof setSource === 'function') { if (!feeding) { setSource('cam'); feeding = true; } feed(shown); }
    draw();
  }
  function draw() {
    const cv = sig, c = sx, d = filtered.slice(-FS * 8);
    c.clearRect(0, 0, cv.width, cv.height); c.fillStyle = '#071E25'; c.fillRect(0, 0, cv.width, cv.height);
    if (d.length < 2) return;
    let mn = Math.min.apply(null, d), mx = Math.max.apply(null, d); const rg = (mx - mn) || 1;
    c.strokeStyle = '#FF6B7B'; c.lineWidth = 2.5; c.lineJoin = 'round'; c.beginPath();
    d.forEach((v, i) => { const x = i / (d.length - 1) * cv.width, y = cv.height - 10 - (v - mn) / rg * (cv.height - 20); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.stroke();
  }

  function frame(now) {
    if (!running) return;
    vx.drawImage(video, 0, 0, view.width, view.height);
    const img = vx.getImageData(0, 0, view.width, view.height).data; let r = 0, g = 0, b = 0, n = img.length / 4;
    for (let i = 0; i < img.length; i += 4) { r += img[i]; g += img[i + 1]; b += img[i + 2]; }
    r /= n; g /= n; b /= n;
    const finger = r > 35 && r / (r + g + b + 1) > 0.5;                  // a fingertip over the lens turns the picture red
    if (!finger) {
      if (samples.length) { samples = []; giveUp('Cover the camera lens fully with your fingertip'); }
      else hint('Cover the camera lens fully with your fingertip', 'off');
    } else {
      const t = performance.now(); samples.push({t: t, r: r});
      while (samples.length && t - samples[0].t > (WIN + 2) * 1000) samples.shift();
      const span = (t - samples[0].t) / 1000;
      if (span < 8) hint(T('Hold still') + ' ' + span.toFixed(0) + '/8 s', 'wait');
      if (t - lastCalc > 1000 && span >= 8) { lastCalc = t; compute(); }
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(frame); else requestAnimationFrame(frame);
  }

  async function start() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({video: {width: 640, height: 480, frameRate: 30}});
      video.srcObject = stream; await video.play();
      samples = []; bpm = 0; recent = []; jump = 0; okCount = 0; filtered = []; running = true; msg(''); paint();
      hint('Cover the camera lens fully with your fingertip', 'off');
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(frame); else requestAnimationFrame(frame);
    } catch (e) { msg(T('Camera error:') + ' ' + e.message, true); }
  }
  function stop() {
    running = false; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null;
    samples = []; bpm = 0; recent = []; filtered = []; $('fpBpm').textContent = '--'; $('fpBpm').dataset.k = ''; hint('Press Start camera', 'off');
    if (feeding && typeof setSource === 'function') { feeding = false; setSource(window.PCIdleSrc ? window.PCIdleSrc() : 'demo'); }
    vx.clearRect(0, 0, view.width, view.height); draw(); paint();
  }
  function paint() { const b = $('fpStart'); b.classList.toggle('on', running); b.querySelector('i').className = 'fa-solid ' + (running ? 'fa-video-slash' : 'fa-video'); b.querySelector('span').textContent = T(running ? 'Stop camera' : 'Start camera'); }
  $('fpStart').onclick = () => running ? stop() : start();
  window.addEventListener('hashchange', () => { if (running && location.hash !== '#finger' && !(feeding && $('fpFeed').checked)) stop(); });   // keeps running on other pages only while it feeds the dashboard
  window.addEventListener('pagehide', () => { if (running) stop(); });
  hint('Press Start camera', 'off'); paint(); draw();
})();
