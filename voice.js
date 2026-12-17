/* PulseCare voice: talk instead of typing.
 *  - Mic button in the chat boxes (dictation, sends automatically when you stop talking)
 *  - "Read replies aloud" toggle
 *  - Voice call: hands-free loop  listen -> assistant thinks -> assistant speaks -> listen ...
 * Uses the browser's Web Speech API (Chrome, Edge, Safari). Optional: if it is missing, nothing here shows up. */
(function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis || null;
  const T = (window.I18N && window.I18N.t) || (x => x);
  const AR = !!(window.I18N && window.I18N.ar);
  const $ = id => document.getElementById(id);
  const hint = $('callHint');

  let callActive = false, muted = false, listening = false, speakOn = false, rec = null, silentRounds = 0, speakToken = 0;
  try { speakOn = localStorage.getItem('pulsecare_speak') === '1'; } catch (e) {}

  /* Arabic arrives with diacritics (tashkeel) so the voice pronounces it right; on screen we show it without them */
  const plain = t => String(t).replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '');
  /* language the person speaks: Arabic (Egyptian) or English. Default follows the site language. */
  let vlang = AR ? 'ar' : 'en';
  try { const s = localStorage.getItem('pulsecare_voice_lang'); if (s === 'ar' || s === 'en') vlang = s; } catch (e) {}

  window.PCVoice = {
    supported: !!SR,
    short: () => callActive || speakOn,
    plain: plain,
    afterReply: text => { if (!callActive && speakOn) speak(text); }
  };

  if (!SR) return;   // unsupported browser: leave the page exactly as it was

  const recLang = () => (vlang === 'ar' ? 'ar-EG' : 'en-US');
  const say = (msg, isErr) => { hint.textContent = msg; hint.hidden = !msg; hint.classList.toggle('err', !!isErr); };
  const note = msg => { say(msg, true); const n = $('callNote'); if (n) { n.textContent = msg; n.hidden = !msg; } };

  /* ---------- speaking ---------- */
  let voices = [];
  function loadVoices() { voices = synth ? synth.getVoices() : []; }
  if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }
  function pickVoice(base, wanted) {
    const list = voices.filter(v => v.lang && v.lang.toLowerCase().replace('_', '-').indexOf(base) === 0);
    const exact = c => list.find(v => v.lang.toLowerCase().replace('_', '-') === c.toLowerCase());
    return exact(wanted) || (base === 'en' && exact('en-GB')) || list[0] || null;
  }
  function clean(t) {
    return String(t)
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, '')
      .replace(/[*_#`>~|]/g, '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')
      .replace(/\s+/g, ' ').replace(/\s+([.!?؟،,])/g, '$1').trim();
  }
  function chunks(t) {   // short pieces: long utterances get cut off by some browsers
    const parts = t.match(/[^.!?؟،\n]+[.!?؟]*/g) || [t], out = [];
    let cur = '';
    parts.forEach(p => { if ((cur + p).length > 170 && cur) { out.push(cur); cur = p; } else cur += p; });
    if (cur.trim()) out.push(cur);
    return out.map(x => x.trim()).filter(Boolean);
  }
  function stopSpeaking() { speakToken++; if (synth) synth.cancel(); }
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* speaks ONE piece; resolves 'ok' | 'skip' (cancelled on purpose) | 'fail' (error, or the phone stayed silent) */
  function utter(text, lang, voice, token) {
    return new Promise(res => {
      let started = false, done = false, watchdog = 0, endGuard = 0;
      const finish = r => { if (done) return; done = true; clearTimeout(watchdog); clearTimeout(endGuard); res(r); };
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang; if (voice) u.voice = voice; u.rate = 1;
      u.onstart = () => {
        started = true; clearTimeout(watchdog);
        endGuard = setTimeout(() => finish('ok'), Math.max(9000, text.length * 160));   // some browsers never send "end"
      };
      u.onend = () => finish('ok');
      u.onerror = e => finish(token !== speakToken || (e && (e.error === 'canceled' || e.error === 'interrupted')) ? 'skip' : 'fail');
      watchdog = setTimeout(() => { if (!started) { try { synth.cancel(); } catch (e) {} finish('fail'); } }, 4500);   // never started = silent failure
      try { if (synth.resume) synth.resume(); synth.speak(u); } catch (e) { finish('fail'); }
    });
  }

  /* speak a whole reply, in the language of the reply. Tries several ways because phones differ:
     the exact voice, then just the language code (ar-EG, ar-SA, ar), and finally the text without diacritics. */
  async function speak(text) {
    if (!synth) return;
    const isAr = /[\u0600-\u06FF]/.test(text);
    const voice = pickVoice(isAr ? 'ar' : 'en', isAr ? 'ar-EG' : 'en-US');
    if (synth.speaking || synth.pending) { stopSpeaking(); await sleep(160); }   // phones drop a speak() that comes right after cancel()
    const token = speakToken;
    const codes = isAr ? ['ar-EG', 'ar-SA', 'ar'] : ['en-US', 'en-GB'];
    const attempts = [];
    if (voice) attempts.push([voice.lang, voice, false]);
    codes.forEach(c => { if (!(voice && voice.lang.replace('_', '-').toLowerCase() === c.toLowerCase())) attempts.push([c, null, isAr && c === 'ar']); });
    let good = null;
    for (const piece of chunks(clean(text))) {
      let spoken = false;
      const order = good ? [good].concat(attempts.filter(a => a !== good)) : attempts;
      for (const a of order) {
        if (token !== speakToken) return;
        const r = await utter(a[2] ? plain(piece) : piece, a[0], a[1], token);
        if (r === 'ok') { good = a; spoken = true; break; }
        if (r === 'skip') return;
      }
      if (!spoken) {
        note(T(isAr ? 'Arabic voice is not working on this device. Install an Arabic voice: Settings > Languages > Text-to-speech.' : 'No voice is available on this device, so replies will be text only.'));
        return;
      }
    }
  }

  /* ---------- listening ---------- */
  function makeRec() {
    const r = new SR();
    r.lang = recLang(); r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    return r;
  }
  function errText(code) {
    if (code === 'not-allowed' || code === 'service-not-allowed') return T('Microphone access was blocked. Allow the microphone for this site and try again.');
    if (code === 'network') return T('The voice service is not available. Check your internet and try again.');
    return '';
  }
  function collect(e) {
    let fin = '', interim = '';
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript;
    }
    return {fin: fin.trim(), all: (fin + interim).trim()};
  }

  /* ----- dictation (mic button next to the text box) ----- */
  function dictate(form, btn) {
    if (callActive) return;
    if (rec) { rec.stop(); return; }                       // tap again = stop and send
    stopSpeaking(); say('');
    const input = form.querySelector('input');
    let text = '', code = '';
    rec = makeRec();
    btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true');
    rec.onresult = e => { const c = collect(e); text = c.all; input.value = text; };
    rec.onerror = e => { code = e.error; };
    rec.onend = () => {
      rec = null; btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false');
      const m = errText(code);
      if (m) { say(m, true); return; }
      const t = text.trim(); input.value = '';
      if (t) ask(t);
    };
    try { rec.start(); } catch (e) { rec = null; btn.classList.remove('on'); }
  }

  /* ---------- buttons in the chat boxes ---------- */
  document.querySelectorAll('form.chatform').forEach(form => {
    const send = form.querySelector('button');
    const mic = document.createElement('button');
    mic.type = 'button'; mic.className = 'mic-btn'; mic.title = T('Speak'); mic.setAttribute('aria-label', T('Speak'));
    mic.innerHTML = '<i class="fa-solid fa-microphone"></i>';
    mic.onclick = () => dictate(form, mic);
    form.insertBefore(mic, send);
    if (form.closest('#v-ai') && synth) {
      const sp = document.createElement('button');
      sp.type = 'button'; sp.className = 'speak-btn' + (speakOn ? ' on' : ''); sp.title = T('Read replies aloud'); sp.setAttribute('aria-label', T('Read replies aloud'));
      sp.innerHTML = '<i class="fa-solid fa-volume-high"></i>';
      sp.onclick = () => {
        speakOn = !speakOn; sp.classList.toggle('on', speakOn);
        try { localStorage.setItem('pulsecare_speak', speakOn ? '1' : '0'); } catch (e) {}
        if (!speakOn) stopSpeaking();
      };
      form.insertBefore(sp, mic);
    }
  });

  /* ---------- voice call ---------- */
  const overlay = $('callOverlay'), stateEl = $('callState'), textEl = $('callText'), orbIcon = $('callOrb').querySelector('i');
  const muteBtn = $('callMute');
  const ICON = {listening: 'fa-microphone', thinking: 'fa-ellipsis', speaking: 'fa-volume-high', muted: 'fa-microphone-slash'};
  function setState(s) {
    overlay.dataset.state = s;
    stateEl.textContent = T({listening: 'Listening...', thinking: 'Thinking...', speaking: 'Speaking...', muted: 'Muted'}[s]);
    orbIcon.className = 'fa-solid ' + ICON[s];
  }

  async function startCall() {
    say('');
    if (!getKey() && !window.PULSECARE_API) { say(T('To use the assistant, add your Gemini API key first.') + ' ', true); const a = document.createElement('a'); a.href = '#settings'; a.textContent = T('Open Settings'); hint.appendChild(a); return; }
    try {                                                  // ask for the microphone first so the permission prompt is clear
      const st = await navigator.mediaDevices.getUserMedia({audio: true});
      st.getTracks().forEach(t => t.stop());
    } catch (e) { say(errText('not-allowed'), true); return; }
    callActive = true; muted = false; silentRounds = 0;
    note(''); textEl.textContent = ''; muteBtn.querySelector('span').textContent = T('Mute'); muteBtn.querySelector('i').className = 'fa-solid fa-microphone';
    overlay.hidden = false; document.body.classList.add('in-call');
    listen();
  }

  function endCall(message) {
    callActive = false; listening = false;
    try { if (rec) { rec.onend = null; rec.abort(); } } catch (e) {}
    rec = null; stopSpeaking();
    overlay.hidden = true; document.body.classList.remove('in-call');
    say(message || '', !!message);
  }

  function listen() {
    if (!callActive || muted || listening) return;
    setState('listening');
    let text = '', code = '';
    listening = true;
    const r = rec = makeRec();
    r.onresult = e => { const c = collect(e); text = c.all; if (text) textEl.textContent = text; };
    r.onerror = e => { code = e.error; };
    r.onend = async () => {
      listening = false; if (rec === r) rec = null;
      if (!callActive || muted) return;
      const err = errText(code);
      if (err) { endCall(err); return; }
      const t = text.trim();
      if (!t) {                                            // nothing heard: try again, but do not listen forever
        if (++silentRounds >= 5) { endCall(T('Call ended because no speech was heard.')); return; }
        setTimeout(listen, 250); return;
      }
      silentRounds = 0;
      await turn(t);
    };
    try { r.start(); } catch (e) { listening = false; setTimeout(listen, 400); }
  }

  async function turn(userText) {
    setState('thinking'); textEl.textContent = userText;
    const res = await ask(userText);
    if (!callActive) return;
    if (res.noKey) { endCall(T('To use the assistant, add your Gemini API key first.')); return; }
    if (!res.ok) { textEl.textContent = res.text || T('Something went wrong. Please try again.'); setTimeout(listen, 2200); return; }
    textEl.textContent = clean(plain(res.text));
    setState('speaking');
    await speak(res.text);
    if (callActive && !muted) listen();
  }

  /* language pill (AI page) + button inside the call: which language you speak */
  const NAMES = {ar: 'العربية', en: 'English'};
  const pill = document.createElement('button');
  pill.type = 'button'; pill.className = 'vlang-btn';
  const callLangBtn = $('callLang');
  function paintLang() {
    pill.innerHTML = '<i class="fa-solid fa-language"></i> <span></span>';
    pill.querySelector('span').textContent = NAMES[vlang];
    pill.title = T('Speech language');
    if (callLangBtn) callLangBtn.querySelector('span').textContent = NAMES[vlang];
  }
  function toggleLang() {
    vlang = vlang === 'ar' ? 'en' : 'ar';
    try { localStorage.setItem('pulsecare_voice_lang', vlang); } catch (e) {}
    paintLang();
    if (callActive && listening) { try { if (rec) { rec.onend = null; rec.abort(); } } catch (e) {} rec = null; listening = false; listen(); }   // restart with the new language
  }
  pill.onclick = toggleLang;
  if (callLangBtn) callLangBtn.onclick = toggleLang;
  paintLang();
  $('callBtn').parentNode.insertBefore(pill, $('callBtn'));

  $('callBtn').hidden = false;
  $('callBtn').onclick = startCall;
  $('callEnd').onclick = () => endCall('');
  $('callOrb').onclick = () => { if (overlay.dataset.state === 'speaking') stopSpeaking(); };   // skip the rest of the reply
  muteBtn.onclick = () => {
    muted = !muted;
    muteBtn.querySelector('span').textContent = T(muted ? 'Unmute' : 'Mute');
    muteBtn.querySelector('i').className = 'fa-solid ' + (muted ? 'fa-microphone-slash' : 'fa-microphone');
    if (muted) { setState('muted'); try { if (rec) { rec.onend = null; rec.abort(); } } catch (e) {} rec = null; listening = false; }
    else listen();
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && callActive) endCall(''); });
  window.addEventListener('pagehide', () => { if (callActive) endCall(''); });
})();
