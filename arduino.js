/* PulseCare + Arduino (USB cable).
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

  /* one line from the Arduino: the first number is the heart rate. Outside 20-250 (for example a raw sensor value) = no signal. */
  function handleLine(line) {
    const m = String(line).match(/\d+/);
    if (!m) return;
    const n = parseInt(m[0], 10);
    feed(n >= 20 && n <= 250 ? n : 0);
  }

  async function openPort(p) {
    try { await p.open({baudRate: 9600}); }
    catch (e) { note(T('Could not open the USB port. Close the Arduino Serial Monitor and try again.'), true); return; }
    port = p; on = true; paint(); setSource('usb'); note(T('Connected. Put your finger on the pulse sensor.'));
    const dec = new TextDecoderStream();
    pipeDone = p.readable.pipeTo(dec.writable).catch(() => {});
    reader = dec.readable.getReader();
    let buf = '';
    try {
      while (on) {
        const {value, done} = await reader.read();
        if (done) break;
        buf += value;
        let k;
        while ((k = buf.indexOf('\n')) >= 0) { handleLine(buf.slice(0, k)); buf = buf.slice(k + 1); }
        if (buf.length > 400) buf = '';
      }
    } catch (e) { /* cable pulled */ }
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
    if (on) { await closePort(); setSource('demo'); note(''); return; }      // user disconnects: back to demo numbers
    note(T('Choose the Arduino port in the window that opens.'));
    let p;
    try { p = await navigator.serial.requestPort(); } catch (e) { note(T('No device selected.')); return; }
    openPort(p);
  }
  btns.forEach(b => { b.onclick = toggle; });

  navigator.serial.addEventListener('disconnect', e => { if (on && e.target === port) closePort().then(() => { feed(0); note(T('The Arduino was disconnected.'), true); }); });
  setInterval(() => {                                           // keep the hint honest while connected
    if (!on) return;
    note(T(devState === 'live' ? 'Receiving your heart rate from the Arduino. Blood oxygen is still demo data.' : 'No pulse yet. Put your finger on the sensor.'));
  }, 1500);

  paint();
  navigator.serial.getPorts().then(ps => { if (ps.length && !on) openPort(ps[0]); }).catch(() => {});   // reopen a port you already allowed
})();
