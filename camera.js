/* PulseCore + camera heart rate (rPPG).
 * The webcam looks at the skin of the forehead. With every heartbeat the skin colour changes a tiny bit (more blood = slightly less green light reflected).
 * This file averages the green channel of a forehead box 30 times a second, removes the slow drift, finds the strongest frequency between 0.7 and 3 Hz
 * (that is 42-180 beats per minute) and multiplies it by 60. A second "background" box checks that the wobble is a real pulse and not room light.
 * The video never leaves the browser. It is optional: it loads after the app and stops the camera when you leave the page. */
(function () {
  const T = (window.I18N && window.I18N.t) || (x => x);
  const $ = id => document.getElementById(id);
  const view = $('v-camera');
  if (!view) return;
  const cam = $('camView'), cx = cam.getContext('2d', {willReadFrequently: true});
  const sig = $('camSig'), sx = sig.getContext('2d');
  const hist = $('camHist'), hx = hist.getContext('2d');
  const video = document.createElement('video'); video.playsInline = true; video.muted = true;

  const FS = 30, WIN = 12, LOW = 0.7, HIGH = 3.0;
  const AMP_MIN = 0.0004;     // minimum pulse strength (relative to the brightness) in the forehead box; flat line = nothing there
  const QUALITY_MIN = 0.30;   // minimum sharpness of the spectral peak (0..1)
  const LEAK_MAX = 0.30;      // max (background power / forehead power) at the pulse frequency: high = room light, not a pulse
  const LOCK_COUNT = 3;       // good readings in a row before a number is shown

  let samples = [], bpm = 0, recent = [], jump = 0, history = [], lastCalc = 0, filtered = [], running = false, stream = null;
  let writer = null, serPort = null, okCount = 0;
  const RX = 240, RY = 70, RW = 160, RH = 60;     // forehead box (centred)
  const FX = 20, FY = 20, FW = 120, FH = 60;      // background reference box

  const ok = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  if (!ok) { $('camStart').disabled = true; setMsg('Your browser cannot open the camera here. Use Chrome or Edge over https.', true); }
  if (!navigator.serial) $('camSend').hidden = true;

  function setMsg(m, err) { const n = $('camNote'); n.textContent = m ? T(m) : ''; n.hidden = !m; n.classList.toggle('err', !!err); }
  function setStatus(msg, kind) { const s = $('camStatus'); s.textContent = T(msg); s.dataset.k = kind || ''; }

  async function start() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({video: {width: 640, height: 480}});
      video.srcObject = stream; await video.play();
      samples = []; okCount = 0; bpm = 0; recent = []; jump = 0; running = true; setMsg('');
      setTimeout(lockCamera, 3000);                  // let the camera settle, then freeze its auto exposure / white balance
      paintBtn(); requestAnimationFrame(loop);
    } catch (e) { setMsg(T('Camera error:') + ' ' + e.message, true); }
  }
  /* Auto exposure and auto white balance make the picture breathe, which looks like a fake pulse. Where the camera allows it, freeze them. */
  async function lockCamera() {
    try {
      const tr = stream && stream.getVideoTracks()[0]; if (!tr || !tr.getCapabilities) return;
      const cap = tr.getCapabilities(), adv = {};
      if (cap.exposureMode && cap.exposureMode.indexOf('manual') >= 0) adv.exposureMode = 'manual';
      if (cap.whiteBalanceMode && cap.whiteBalanceMode.indexOf('manual') >= 0) adv.whiteBalanceMode = 'manual';
      if (cap.focusMode && cap.focusMode.indexOf('manual') >= 0) adv.focusMode = 'manual';
      const st = tr.getSettings ? tr.getSettings() : {};
      if (adv.exposureMode && st.exposureTime) adv.exposureTime = st.exposureTime;
      if (adv.whiteBalanceMode && st.colorTemperature) adv.colorTemperature = st.colorTemperature;
      if (Object.keys(adv).length) await tr.applyConstraints({advanced: [adv]});
    } catch (e) { /* not supported on this camera: nothing to do */ }
  }
  function stop() {
    running = false;
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null; samples = []; okCount = 0; bpm = 0; recent = []; jump = 0; filtered = [];
    $('camBpm').textContent = '--'; $('camBpm').dataset.k = '';
    setStatus('Waiting...');
    cx.clearRect(0, 0, cam.width, cam.height);
    paintBtn();
  }
  function paintBtn() {
    const b = $('camStart');
    b.classList.toggle('on', running);
    b.querySelector('i').className = 'fa-solid ' + (running ? 'fa-video-slash' : 'fa-video');
    b.querySelector('span').textContent = T(running ? 'Stop Camera' : 'Start Camera');
  }
  $('camStart').onclick = () => running ? stop() : start();

  $('camSend').onclick = async () => {
    if (writer) {                                      // disconnect
      try { writer.releaseLock(); await serPort.close(); } catch (e) {}
      writer = null; serPort = null; $('camSend').querySelector('span').textContent = T('Send to display Arduino'); $('camSer').textContent = T('Display Arduino: not connected (optional)'); return;
    }
    try {
      serPort = await navigator.serial.requestPort();
      await serPort.open({baudRate: 9600});
      writer = serPort.writable.getWriter();
      $('camSend').querySelector('span').textContent = T('Disconnect display Arduino');
      $('camSer').textContent = T('Display Arduino: connected');
    } catch (e) { setMsg(T('Serial error:') + ' ' + e.message, true); }
  };

  const ma = (x, w) => { const out = new Array(x.length); let s = 0; for (let i = 0; i < x.length; i++) { s += x[i]; if (i >= w) s -= x[i - w]; out[i] = s / Math.min(i + 1, w); } return out; };
  function resample(sm, key) {                         // uniform 30 Hz
    const t0 = sm[0].t, t1 = sm[sm.length - 1].t, n = Math.floor((t1 - t0) / 1000 * FS), out = []; let j = 0;
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 1000 / FS;
      while (j < sm.length - 2 && sm[j + 1].t < t) j++;
      const a = sm[j], b = sm[j + 1], k = (t - a.t) / (b.t - a.t || 1);
      out.push(a[key] + (b[key] - a[key]) * Math.max(0, Math.min(1, k)));
    }
    return out;
  }
  function prep(key) {                                 // remove drift, smooth a little, drop warm-up
    const x = resample(samples, key), trend = ma(x, FS * 1.5);
    let hp = x.map((v, i) => v - trend[i]); hp = ma(hp, 4);
    return hp.slice(FS);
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

  /* ---- signal analysis (pure function, also used by the tests) ----
   * What makes a camera pulse unstable, and what we do about it:
   *  1) The camera changes exposure / white balance / the room light flickers  -> divide by the mean (AC/DC) and subtract what the
   *     background box sees (it only contains this common "light" wobble, not the pulse).
   *  2) A head movement makes a big spike                                      -> clip the signal at 3 standard deviations.
   *  3) The spectrum has several peaks (noise, the 2nd harmonic)               -> prefer the peak closest to the last good BPM.
   *  4) One bad second changes the number a lot                                -> a jump of more than 15 BPM must repeat 3 times to be accepted,
   *                                                                               and the shown number is the median of the last readings. */
  function analyse(samples, prevBpm) {
    const v = resample(samples, 'v'), r = resample(samples, 'rv');
    const mean = a => a.reduce((p, q) => p + q, 0) / a.length;
    const mv = mean(v), mr = mean(r);
    const nv = v.map(x => x / mv - 1), nr = r.map(x => x / mr - 1);
    // remove slow drift from both, then remove the light wobble shared with the background box
    const detr = a => { const tr = ma(a, FS * 1.5); return a.map((x, i) => x - tr[i]); };
    const dv = detr(nv), dr = detr(nr);
    let cov = 0, vr = 0;
    for (let i = 0; i < dv.length; i++) { cov += dv[i] * dr[i]; vr += dr[i] * dr[i]; }
    const beta = vr > 1e-12 ? Math.max(0, Math.min(1.2, cov / vr)) : 0;
    let x = dv.map((a, i) => a - beta * dr[i]);
    x = ma(ma(x, 3), 3).slice(FS);                                     // gentle low-pass, drop warm-up
    const hr = ma(ma(dr, 3), 3).slice(FS);
    const m0 = mean(x), sd = Math.sqrt(mean(x.map(a => (a - m0) * (a - m0)))) || 1e-9;
    const clipped = x.map(a => Math.max(m0 - 3 * sd, Math.min(m0 + 3 * sd, a)));   // tame head-movement spikes
    const P = spectrum(hann(clipped)), Q = spectrum(hann(hr));
    let best = 0, bf = 0, tot = 0;
    P.forEach(([f, p]) => { tot += p; if (p > best) { best = p; bf = f; } });
    // candidate peaks: local maxima that are at least 40% as strong as the best one
    const cands = [];
    for (let k = 2; k < P.length - 2; k++) {
      const p = P[k][1];
      if (p >= P[k - 1][1] && p >= P[k + 1][1] && p >= P[k - 2][1] && p >= P[k + 2][1] && p >= 0.4 * best) cands.push(P[k][0]);
    }
    let pf = bf;
    if (prevBpm) {                                                      // stay near the last good value when there is a clear choice
      const near = cands.filter(f => Math.abs(f * 60 - prevBpm) <= 12);
      if (near.length) pf = near.reduce((a, b) => Math.abs(a * 60 - prevBpm) < Math.abs(b * 60 - prevBpm) ? a : b);
    } else {                                                            // first reading: avoid locking on the 2nd harmonic
      const half = cands.find(f => Math.abs(f - bf / 2) <= 0.06 && f >= LOW);
      if (half) { const ph = P.find(([f]) => Math.abs(f - half) < 0.006)[1]; if (ph >= 0.6 * best) pf = half; }
    }
    let near = 0, nearRef = 0;
    P.forEach(([f, p], i) => { if (Math.abs(f - pf) <= 0.1) { near += p; nearRef += Q[i][1]; } });
    const quality = tot > 0 ? near / tot : 0, leak = near > 0 ? nearRef / near : 1;
    return {nb: pf * 60, quality, leak, amp: sd, beta, sig: x};
  }

  function noReading(msg) {
    bpm = 0; okCount = 0; recent.length = 0; jump = 0;
    $('camBpm').textContent = '--'; $('camBpm').dataset.k = '';
    setStatus(msg);
    draw(sx, sig, filtered, '#FF6B7B', null);
  }
  const median = a => { const b = a.slice().sort((p, q) => p - q), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  function compute() {
    if (resample(samples, 'v').length < FS * 6) return;
    const A = analyse(samples, bpm || 0);
    filtered = A.sig || [];
    $('camDbg').textContent = 'amp ' + (A.amp * 100).toFixed(2) + '% (min ' + (AMP_MIN * 100).toFixed(2) + '%) | quality ' + A.quality.toFixed(2) + ' (min ' + QUALITY_MIN + ') | leak ' + A.leak.toFixed(2) + ' (max ' + LEAK_MAX + ')';
    if (A.amp < AMP_MIN) return noReading('No pulse signal (flat)');
    if (A.leak > LEAK_MAX) return noReading('Room light / no skin - not a pulse');
    if (A.quality < QUALITY_MIN) return noReading('Signal poor - keep still');
    okCount++;
    if (okCount < LOCK_COUNT) { setStatus(T('Locking on pulse...') + ' ' + okCount + '/' + LOCK_COUNT); draw(sx, sig, filtered, '#FF6B7B', null); return; }
    const nb = A.nb;
    if (bpm && Math.abs(nb - bpm) > 15) {                              // a sudden big jump must repeat before we believe it
      if (++jump < 3) { draw(sx, sig, filtered, '#FF6B7B', null); return; }
      bpm = nb; recent.length = 0;
    } else { jump = 0; bpm = bpm ? 0.8 * bpm + 0.2 * nb : nb; }
    recent.push(bpm); if (recent.length > 5) recent.shift();
    const shown = Math.round(median(recent));
    history.push(shown); if (history.length > 60) history.shift();
    updateUI(shown);
    if (writer) writer.write(new TextEncoder().encode(shown + '\n')).catch(() => {});
  }
  function updateUI(b) {
    const good = b >= 60 && b <= 100;
    $('camBpm').textContent = b; $('camBpm').dataset.k = good ? 'ok' : 'bad';
    setStatus(good ? 'Normal' : (b > 100 ? 'ALERT: Tachycardia (high)' : 'ALERT: Bradycardia (low)'), good ? 'ok' : 'bad');
    $('camMin').textContent = Math.min(...history); $('camMax').textContent = Math.max(...history);
    $('camAvg').textContent = Math.round(history.reduce((a, c) => a + c, 0) / history.length);
    draw(sx, sig, filtered, '#FF6B7B', null);
    draw(hx, hist, history, '#7BE3B8', [60, 100]);
  }
  function draw(c, cv, d, color, band) {
    c.clearRect(0, 0, cv.width, cv.height); c.fillStyle = '#071E25'; c.fillRect(0, 0, cv.width, cv.height);
    if (!d.length) return;
    let mn = Math.min(...d), mx = Math.max(...d);
    if (band) { mn = Math.min(mn, 50); mx = Math.max(mx, 110); }
    const rg = (mx - mn) || 1, Y = v => cv.height - 10 - (v - mn) / rg * (cv.height - 20);
    if (band) { c.strokeStyle = '#2C5560'; c.lineWidth = 1; band.forEach(v => { c.beginPath(); c.moveTo(0, Y(v)); c.lineTo(cv.width, Y(v)); c.stroke(); }); }
    c.strokeStyle = color; c.lineWidth = 2.5; c.lineJoin = 'round'; c.beginPath();
    d.forEach((v, i) => { const x = i / (d.length - 1 || 1) * cv.width; i ? c.lineTo(x, Y(v)) : c.moveTo(x, Y(v)); });
    c.stroke();
  }
  function greenMean(x, y, w, h) { const img = cx.getImageData(x, y, w, h).data; let g = 0; for (let i = 1; i < img.length; i += 4) g += img[i]; return g / (img.length / 4); }

  function loop() {
    if (!running) return;
    cx.save(); cx.translate(cam.width, 0); cx.scale(-1, 1); cx.drawImage(video, 0, 0, cam.width, cam.height); cx.restore();
    const g = greenMean(RX, RY, RW, RH), rg = greenMean(FX, FY, FW, FH), now = performance.now();   // forehead, background
    samples.push({t: now, v: g, rv: rg});
    while (samples.length && now - samples[0].t > (WIN + 2) * 1000) samples.shift();
    cx.lineWidth = 3;
    cx.strokeStyle = '#22c55e'; cx.strokeRect(RX, RY, RW, RH);
    cx.strokeStyle = '#38bdf8'; cx.strokeRect(FX, FY, FW, FH);
    cx.fillStyle = '#38bdf8'; cx.font = '14px Arial'; cx.fillText(T('background ref'), FX + 4, FY + FH + 16);
    const span = (now - samples[0].t) / 1000;
    if (span < 8) { cx.fillStyle = '#facc15'; cx.font = '18px Arial'; cx.fillText(T('Collecting') + ' ' + span.toFixed(0) + '/8 s', 15, 460); setStatus('Collecting data...'); }
    if (now - lastCalc > 1000 && span >= 8) { lastCalc = now; compute(); }
    requestAnimationFrame(loop);
  }

  window.PCCam = {analyse};
  window.addEventListener('hashchange', () => { if (running && location.hash !== '#camera') stop(); });   // never leave the camera on in the background
  window.addEventListener('pagehide', () => { if (running) stop(); });
  draw(sx, sig, [], '#FF6B7B', null); draw(hx, hist, [], '#7BE3B8', [60, 100]);
  paintBtn();
})();
