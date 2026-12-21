/* PulseCore + Arduino (USB cable).
 * The Arduino prints the heart rate as a number on every line (9600 baud), for example:   72
 * This file reads those lines in the browser (Web Serial: Chrome / Edge on a computer) and hands the
 * numbers to script.js, so the gauge, chart, alerts, history, forecast and assistant use the real heart rate. */
(function () {
  const T = (window.I18N && window.I18N.t) || (x => x);
  const btns = Array.prototype.slice.call(document.querySelectorAll('.js-connect'));
  const notes = Array.prototype.slice.call(document.querySelectorAll('.js-connnote'));
  if (!navigator.serial || !btns.length) return;          // phones / Firefox: no Web Serial, the button stays hidden
  btns.forEach(b => { b.hidden = false; });

  let port = null, reader = null, pipeDone = null, on = false;
  const note = (m, err) => notes.forEach(n => { n.textContent = m || ''; n.hidden = !m; n.classList.toggle('err', !!err); });
  function paint() {
    btns.forEach(b => {
      b.classList.toggle('on', on);
      b.querySelector('i').className = 'fa-solid ' + (on ? 'fa-plug-circle-xmark' : 'fa-plug');
      b.querySelector('span').textContent = T(on ? 'Disconnect Arduino' : 'Connect Arduino');
    });
  }

  /* What the Arduino sends can be:
       (a) the heart rate already calculated, one number per line (20-250), or
       (b) the raw sensor signal (values like 300-700, many per second): then the page finds the beats itself and calculates the BPM. */
  let lastLine = '', lineCount = 0, recent = [], rawMode = false, bytes = 0;
  const win = [], ibis = [];
  let lastBeat = 0, rawBpm = 0;

  function noSignal() { ibis.length = 0; lastBeat = 0; rawBpm = 0; feed(0); }
  function rawSample(v, t) {
    win.push([t, v]);
    while (win.length && t - win[0][0] > 3000) win.shift();
    if (win.length < 20) return;
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < win.length; i++) { const x = win[i][1]; if (x < mn) mn = x; if (x > mx) mx = x; }
    const amp = mx - mn;
    if (amp < 30) { noSignal(); return; }                        // flat line: no finger on the sensor
    const th = mn + amp * 0.6, prev = win[win.length - 2][1];
    if (prev < th && v >= th && t - lastBeat > 300) {            // rising edge = a beat
      if (lastBeat) {
        const ibi = t - lastBeat;
        if (ibi >= 300 && ibi <= 1500) { ibis.push(ibi); if (ibis.length > 6) ibis.shift(); } else ibis.length = 0;
      }
      lastBeat = t;
      if (ibis.length >= 3) {
        const bpm = 60000 / (ibis.reduce((s, x) => s + x, 0) / ibis.length);
        if (bpm >= 30 && bpm <= 220) { rawBpm = Math.round(bpm); feed(rawBpm); }
      }
    }
  }
  setInterval(() => {                                            // raw mode: keep the value alive between beats, drop it when beats stop
    if (!on || !rawMode) return;
    if (rawBpm && Date.now() - lastBeat < 3000) feed(rawBpm); else if (lastBeat && Date.now() - lastBeat >= 3000) noSignal();
  }, 1000);

  function handleLine(line) {
    line = String(line).trim();
    if (!line) return;
    lastLine = line; lineCount++;
    const m = line.match(/\d+/);
    if (!m) return;
    const n = parseInt(m[0], 10);
    recent.push(n); if (recent.length > 30) recent.shift();
    if (recent.length >= 12) {                                   // raw signal = mostly values above 260 (not a heart rate) or jumping around quickly
      let high = 0, jumps = 0;
      for (let i = 0; i < recent.length; i++) { if (recent[i] > 260) high++; if (i && Math.abs(recent[i] - recent[i - 1]) > 25) jumps++; }
      rawMode = high >= recent.length * 0.6 || jumps >= 5;       // one odd value in a stream of heart rates does not count
    }
    if (rawMode) rawSample(n, Date.now());
    else feed(n >= 20 && n <= 250 ? n : 0);
  }

  async function openPort(p) {
    try { await p.open({baudRate: 9600}); }
    catch (e) { note(T('Could not open the USB port. Close the Arduino Serial Monitor and try again.'), true); return; }
    port = p; on = true; paint(); setSource('usb'); note(T('Connected. Put your finger on the pulse sensor.'));
    const dec = new TextDecoderStream();
    pipeDone = p.readable.pipeTo(dec.writable).catch(() => {});
    reader = dec.readable.getReader();
    let buf = '', flush = 0;
    lastLine = ''; lineCount = 0; bytes = 0; recent = []; rawMode = false; win.length = 0; ibis.length = 0; lastBeat = 0; rawBpm = 0;
    try {
      while (on) {
        const {value, done} = await reader.read();
        if (done) break;
        buf += value; bytes += value.length;
        const parts = buf.split(/\r\n|\r|\n/);                  // any kind of line ending
        buf = parts.pop();
        parts.forEach(handleLine);
        if (buf.length > 400) { handleLine(buf.slice(0, 40)); buf = ''; }    // endless text with no line ending: show a sample so the hint can explain
        clearTimeout(flush);
        if (buf) flush = setTimeout(() => { handleLine(buf); buf = ''; }, 700);   // a line that never gets a line ending
      }
    } catch (e) { /* cable pulled */ }
    clearTimeout(flush);
    if (on) { await closePort(); feed(0); note(T('The Arduino was disconnected.'), true); }   // lost, not closed by the user
  }
  async function closePort() {
    on = false;
    try { if (reader) await reader.cancel(); } catch (e) {}
    try { if (pipeDone) await pipeDone; } catch (e) {}
    try { if (port) await port.close(); } catch (e) {}
    port = reader = pipeDone = null; paint();
  }

  async function toggle() {
    if (on) { await closePort(); setSource(window.PCIdleSrc ? window.PCIdleSrc() : 'off'); note(''); return; }      // user disconnects: no data (or demo numbers if Demo mode is on)
    note(T('Choose the Arduino port in the window that opens.'));
    let p;
    try { p = await navigator.serial.requestPort(); } catch (e) { note(T('No device selected.')); return; }
    openPort(p);
  }
  btns.forEach(b => { b.onclick = toggle; });

  navigator.serial.addEventListener('disconnect', e => { if (on && e.target === port) closePort().then(() => { feed(0); note(T('The Arduino was disconnected.'), true); }); });
  function hint() {
    if (devState === 'live') return T(rawMode ? 'Raw sensor signal detected: the heart rate is calculated from the waveform. Blood oxygen is still demo data.' : 'Receiving your heart rate from the Arduino. Blood oxygen is still demo data.');
    if (!bytes) return T('Nothing received yet. If your sketch prints only when it detects a beat, put your finger on the sensor. Otherwise check the sketch (Serial.begin(9600) and Serial.println) and that you chose the right port.');
    if (!lineCount) return T('Data is arriving but not as lines of text. Use Serial.begin(9600) and Serial.println(...) in the sketch.');
    if (/[\uFFFD\u0000-\u0008]/.test(lastLine)) return T('The Arduino text looks garbled. Make sure the sketch uses Serial.begin(9600).') + ' «' + lastLine.slice(0, 24) + '»';
    return T(rawMode ? 'Put your finger on the sensor (the signal is flat).' : 'No pulse yet. Put your finger on the sensor.') + ' ' + T('Arduino sends:') + ' «' + lastLine.slice(0, 24) + '»';
  }
  setInterval(() => { if (on) note(hint()); }, 500);     // keep the hint honest while connected

  paint();
  navigator.serial.getPorts().then(ps => { if (ps.length && !on) openPort(ps[0]); }).catch(() => {});   // reopen a port you already allowed
})();
