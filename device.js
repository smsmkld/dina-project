/* PulseCare devices: where the real readings come from.
 *  - USB cable  : Arduino prints lines such as  72,97   or  {"bpm":72,"spo2":97}   (9600 baud, Chrome / Edge on a computer)
 *  - WiFi device: ESP8266 sends to the Google Sheet; this page reads the latest values every few seconds
 *  - Demo       : simulated numbers (default)
 * Feeds the numbers to script.js through feed() / setSource(). */
(function () {
  const $ = id => document.getElementById(id);
  const T = (window.I18N && window.I18N.t) || (x => x);
  const MODE = window.PC_MODE || 'both';
  const API = window.PULSECARE_AUTH || '';
  const KEY = 'pulsecare_dev' + PC.ns;
  let cfg = {src: 'demo', deviceId: ''};
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  if (!localStorage.getItem(KEY) && (window.PULSECARE_SOURCE === 'usb' || window.PULSECARE_SOURCE === 'cloud')) cfg.src = window.PULSECARE_SOURCE;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} };

  const msgEl = $('devMsg');
  const say = (m, err) => { msgEl.textContent = m || ''; msgEl.classList.toggle('err', !!err); };
  const hasSerial = 'serial' in navigator;
  const cloudOk = !!API && !!(PC.user && PC.user.remote && PC.user.token);

  /* ---------- reading a line from the Arduino ---------- */
  const num = x => { const n = Number(x); return isFinite(n) ? n : 0; };
  function parse(line) {
    line = String(line).trim();
    if (!line) return null;
    if (line[0] === '{') {
      try { const o = JSON.parse(line); return {bpm: num(o.bpm != null ? o.bpm : o.BPM != null ? o.BPM : o.hr), spo2: num(o.spo2 != null ? o.spo2 : o.SpO2 != null ? o.SpO2 : o.SPO2)}; }
      catch (e) { return null; }
    }
    if (/[a-z]/i.test(line)) {                                   // BPM:72,SPO2:97
      const o = {};
      line.split(/[,;\s]+/).forEach(p => {
        const m = p.match(/^([a-z0-9_]+)\s*[:=]\s*(-?[\d.]+)$/i);
        if (!m) return;
        const k = m[1].toLowerCase();
        if (k === 'bpm' || k === 'hr') o.bpm = num(m[2]);
        if (k === 'spo2' || k === 'o2') o.spo2 = num(m[2]);
      });
      return Object.keys(o).length ? o : null;
    }
    const n = line.split(/[,;\s]+/).filter(x => x !== '').map(Number);   // 72,97   or just   72
    if (!n.length || n.some(isNaN)) return null;
    if (n.length >= 2) return {bpm: n[0], spo2: n[1]};
    return MODE === 'oxygen' ? {spo2: n[0]} : {bpm: n[0]};
  }
  function handleLine(line) {
    const v = parse(line);
    if (!v) return;
    if ('bpm' in v && !(v.bpm >= 20 && v.bpm <= 250)) v.bpm = 0;       // outside a human range = no signal
    if ('spo2' in v && !(v.spo2 >= 50 && v.spo2 <= 100)) v.spo2 = 0;
    feed(v);
  }

  /* ---------- USB (Web Serial) ---------- */
  let port = null, reader = null, usbOn = false, pipeDone = null;
  const usbBtn = $('devUsbBtn');
  function paintUsb() {
    usbBtn.innerHTML = usbOn ? '<i class="fa-solid fa-plug-circle-xmark"></i> ' + T('Disconnect') : '<i class="fa-solid fa-plug"></i> ' + T('Connect USB');
  }
  async function openPort(p) {
    try {
      await p.open({baudRate: 9600});
    } catch (e) { say(T('Could not open the USB port. Close the Arduino Serial Monitor and try again.'), true); return; }
    port = p; usbOn = true; paintUsb(); say(T('USB device connected.'));
    const dec = new TextDecoderStream();
    pipeDone = p.readable.pipeTo(dec.writable).catch(() => {});
    reader = dec.readable.getReader();
    let buf = '';
    try {
      while (usbOn) {
        const {value, done} = await reader.read();
        if (done) break;
        buf += value;
        let k;
        while ((k = buf.indexOf('\n')) >= 0) { handleLine(buf.slice(0, k)); buf = buf.slice(k + 1); }
        if (buf.length > 400) buf = '';
      }
    } catch (e) { /* cable pulled */ }
    await closePort(true);
  }
  async function closePort(lost) {
    usbOn = false;
    try { if (reader) await reader.cancel(); } catch (e) {}
    try { if (pipeDone) await pipeDone; } catch (e) {}
    try { if (port) await port.close(); } catch (e) {}
    port = reader = pipeDone = null; paintUsb();
    if (lost && cfg.src === 'usb') say(T('The USB device was disconnected.'), true);
  }
  async function connectUsb() {
    if (usbOn) { await closePort(false); say(''); return; }
    if (!hasSerial) { say(T('USB needs Chrome or Edge on a computer.'), true); return; }
    let p;
    try { p = await navigator.serial.requestPort(); } catch (e) { say(T('No device selected.')); return; }
    openPort(p);
  }
  async function autoUsb() {                                          // reopen the port you already allowed
    if (!hasSerial) return;
    try { const ps = await navigator.serial.getPorts(); if (ps.length && !usbOn) openPort(ps[0]); } catch (e) {}
  }

  /* ---------- WiFi device through the Google Sheet ---------- */
  let pollTimer = 0;
  async function call(body) {
    const r = await fetch(API, {method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(15000)});
    return r.json();
  }
  async function pollOnce() {
    if (document.hidden || !cfg.deviceId || cfg.src !== 'cloud') return;   // do not spend quota when the tab is in the background
    try {
      const d = await call({action: 'live', token: PC.user.token, deviceId: cfg.deviceId});
      if (!d.ok) { say(T(d.message || 'Something went wrong. Please try again.'), true); return; }
      if (d.stale) { say(T('The device is linked but sent nothing in the last 20 seconds.')); return; }
      feed({bpm: d.bpm || 0, spo2: d.spo2 || 0}, (d.ageSec || 0) * 1000);
      say(T('Receiving readings.'));
    } catch (e) { say(T('Could not reach the server. Check your internet and try again.'), true); }
  }
  function startPoll() { stopPoll(); if (cfg.deviceId) { pollOnce(); pollTimer = setInterval(pollOnce, 3000); } }
  function stopPoll() { clearInterval(pollTimer); pollTimer = 0; }

  async function link() {
    const id = $('devId').value.trim(), code = $('devPair').value.trim();
    if (!id || !/^\d{6}$/.test(code)) { say(T('Enter the device ID and the 6-digit pairing code.'), true); return; }
    say(T('Please wait...'));
    try {
      const d = await call({action: 'linkDevice', token: PC.user.token, deviceId: id, pairCode: code});
      if (!d.ok) { say(T(d.message || 'Something went wrong. Please try again.'), true); return; }
      cfg.deviceId = d.device.deviceId; save(); $('devPair').value = '';
      say(T('Linked. Waiting for the first reading...')); paintCloud(); startPoll();
    } catch (e) { say(T('Could not reach the server. Check your internet and try again.'), true); }
  }
  async function unlink() {
    if (!cfg.deviceId) return;
    try { await call({action: 'unlinkDevice', token: PC.user.token, deviceId: cfg.deviceId}); } catch (e) {}
    stopPoll(); cfg.deviceId = ''; save(); setSource('cloud'); paintCloud(); say(T('Device unlinked.'));
  }
  function paintCloud() {
    $('devId').value = cfg.deviceId; $('devId').readOnly = !!cfg.deviceId;
    document.querySelectorAll('.dev-pair').forEach(e => { e.hidden = !!cfg.deviceId || cfg.src !== 'cloud'; });
    $('devLinkBtn').hidden = !!cfg.deviceId; $('devUnlinkBtn').hidden = !cfg.deviceId;
  }

  /* ---------- choosing the source ---------- */
  const sel = $('devSrc');
  async function apply(src, quiet) {
    if (src === 'cloud' && !cloudOk) { src = 'demo'; say(T('WiFi devices need accounts: set the Google Sheet link in config.js and sign in.'), true); }
    if (src === 'usb' && !hasSerial) { src = 'demo'; say(T('USB needs Chrome or Edge on a computer.'), true); }
    cfg.src = src; save(); sel.value = src;
    if (src !== 'usb' && usbOn) await closePort(false);
    if (src !== 'cloud') stopPoll();
    document.querySelectorAll('.dev-usb').forEach(e => { e.hidden = src !== 'usb'; });
    document.querySelectorAll('.dev-cloud').forEach(e => { e.hidden = src !== 'cloud'; });
    paintCloud();
    setSource(src);
    if (!quiet && src === 'demo') say('');
    if (src === 'usb') { paintUsb(); autoUsb(); }
    if (src === 'cloud') { if (cfg.deviceId) startPoll(); else say(T('Enter the device ID and the 6-digit pairing code.')); }
  }
  sel.onchange = () => apply(sel.value);
  usbBtn.onclick = connectUsb;
  $('devLinkBtn').onclick = link;
  $('devUnlinkBtn').onclick = unlink;
  if (hasSerial) { navigator.serial.addEventListener('disconnect', () => { if (usbOn) closePort(true); }); }
  else sel.querySelector('option[value=usb]').disabled = true;
  if (!cloudOk) sel.querySelector('option[value=cloud]').disabled = true;
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cfg.src === 'cloud') pollOnce(); });

  paintUsb();
  apply(cfg.src, true);
})();
