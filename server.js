// PulseCare backend: serves the site + a /api/chat endpoint that talks to Google Gemini (free tier).
// It tries several Gemini models automatically, so you never have to test them by hand.
// Run with start.bat, then open http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const KEY = process.env.GEMINI_API_KEY;                      // secret: lives only in .env
const TIMEOUT_MS = Number(process.env.TIMEOUT_MS) || 10000;  // max wait per model

// Models are tried in this order until one answers. (GEMINI_MODEL in .env, if set, goes first.)
const MODELS = Array.from(new Set([process.env.GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite'].filter(Boolean)));
let best = null;                                              // remembers the last model that worked

const FILES = { '/': 'index.html', '/index.html': 'index.html', '/style.css': 'style.css', '/script.js': 'script.js', '/login.js': 'login.js', '/i18n.js': 'i18n.js', '/voice.js': 'voice.js', '/device.js': 'device.js', '/config.js': 'config.js' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

function buildSystem(v, p, lang, voice, mode) {
  return [
    'You are the AI Wellbeing Assistant inside PulseCare, a smart heart-monitor web app (ESP32 sensor).',
    p ? 'User profile: name ' + p.name + ', age ' + p.age + ', chronic condition: ' + (p.condition || 'none reported') + '. Take the age and condition into account.' : '',
    lang === 'ar' ? 'The app interface language is Arabic (Egyptian dialect). Reply in the language the user writes in; if unsure, use Arabic.' : '',
    voice ? 'VOICE MODE: the user is talking to you by voice and may be unable to type or read. Your answer will be read aloud by a text-to-speech voice. Reply in the same language the user just spoke. If the user spoke Arabic, answer in natural, friendly Egyptian colloquial Arabic (عامية مصرية) with simple everyday words, and write EVERY word with full Arabic diacritics (tashkeel: fatha, damma, kasra, sukun, shadda, tanwin) so the voice pronounces it correctly. If the user spoke English, answer in simple natural English. Keep it to 1 to 3 short, calm sentences. No lists, markdown, emojis, links or numbers written as symbols.' : '',
    'Live readings right now: ' + (mode !== 'oxygen' ? 'heart rate ' + v.bpm + ' BPM; average today ' + v.avg + ', highest ' + v.max + ', lowest ' + v.min + '; monitoring time ' + v.minutes + ' min. A normal resting range is about 60-100 BPM. ' : '') + (mode !== 'heart' ? 'Blood oxygen (SpO2) right now: ' + v.spo2 + '% (normal is 95-100%; below 90% is urgent).' : '') + (mode === 'heart' || mode === 'oxygen' ? ' This monitor tracks only ' + (mode === 'heart' ? 'heart rate' : 'blood oxygen') + '; do not mention the other one.' : ''),
    '',
    'Rules:',
    '- Answer naturally and helpfully, like a knowledgeable and friendly assistant. Keep answers concise (up to about 6 sentences).',
    '- Reply in the same language and dialect the user writes in (Egyptian Arabic if they write Egyptian Arabic).',
    '- Your scope is ONLY health: heart health, medical questions, symptoms, sleep, stress, anxiety, exercise, nutrition and wellbeing. If the user asks about anything unrelated (programming, homework, news, etc.), politely say you can only help with health and heart topics.',
    '- Use the live readings when they help (for example, say if the BPM is normal or a bit high).',
    '- You are not a doctor and cannot diagnose. If the user mentions chest pain, fainting, trouble breathing, or the BPM is far outside the normal range, tell them to contact a doctor or emergency services right away.'
  ].join('\n');
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    var data = '';
    req.on('data', function (c) { data += c; if (data.length > 20000) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', function () { resolve(data); });
    req.on('error', reject);
  });
}

// Try each model until one gives a reply.
async function callGemini(payloadFor) {
  const order = best ? [best].concat(MODELS.filter(function (m) { return m !== best; })) : MODELS;
  let lastErr = 'unknown error';
  for (const model of order) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: payloadFor(model)
      });
      const d = await r.json();
      if (r.ok) {
        const parts = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
        const text = parts.map(function (p) { return p.text || ''; }).join('').trim();
        if (text) { best = model; console.log('Answered by ' + model); return text; }
        lastErr = 'empty reply';
        continue;
      }
      lastErr = (d.error && d.error.message) || ('HTTP ' + r.status);
      console.error('[' + model + '] ' + r.status + ': ' + lastErr);
      if (r.status === 403 || (r.status === 400 && /api key/i.test(lastErr))) break;  // key problem: other models will not help
    } catch (e) {
      lastErr = e.name === 'TimeoutError' ? 'timeout' : (e.message + ' ' + ((e.cause && e.cause.code) || ''));
      console.error('[' + model + '] ' + lastErr);
    }
  }
  throw new Error(lastErr);
}

function friendly(msg) {
  if (/api key|permission|403/i.test(msg)) return 'The API key is not valid. Please check GEMINI_API_KEY in your .env file.';
  return 'The assistant could not answer right now (the connection to Google may be slow). Please try again in a moment.';
}

async function chat(req, res) {
  const send = function (code, obj) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  if (!KEY) return send(500, { error: 'GEMINI_API_KEY is missing. Check your .env file.' });
  try {
    const body = JSON.parse(await readBody(req));
    const vit = body.vitals || {};
    const n = function (x) { return Math.round(Number(x)) || 0; };
    const pr = body.profile && typeof body.profile === 'object' ? { name: String(body.profile.name || '').slice(0, 30), age: n(body.profile.age), condition: String(body.profile.condition || '').slice(0, 60) } : null;
    const v = { bpm: n(vit.bpm), avg: n(vit.avg), max: n(vit.max), min: n(vit.min), minutes: n(vit.minutes), spo2: n(vit.spo2) };

    let messages = (Array.isArray(body.messages) ? body.messages : [])
      .filter(function (m) { return (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim(); })
      .map(function (m) { return { role: m.role, content: m.content.slice(0, 1000) }; })
      .slice(-10);
    while (messages.length && messages[0].role !== 'user') messages.shift();
    if (!messages.length) return send(400, { error: 'No message' });

    const contents = messages.map(function (m) {
      return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] };
    });
    // Fast mode: Gemini 2.5 models can skip long "thinking", so answers come quicker.
    const payloadFor = function (model) {
      const cfg = { maxOutputTokens: 1000 };
      if (model.indexOf('gemini-2.5') === 0) cfg.thinkingConfig = { thinkingBudget: 0 };
      return JSON.stringify({ systemInstruction: { parts: [{ text: buildSystem(v, pr, body.lang === 'ar' ? 'ar' : 'en', !!body.voice, body.mode === 'heart' || body.mode === 'oxygen' ? body.mode : 'both') }] }, contents: contents, generationConfig: cfg });
    };

    try {
      send(200, { reply: await callGemini(payloadFor) });
    } catch (e) {
      send(502, { error: friendly(e.message) });
    }
  } catch (e) {
    console.error(e);
    send(500, { error: 'Server error' });
  }
}

// Which websites may call /api/chat from a browser (comma-separated, set ALLOWED_ORIGINS on the host).
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://smsmkld.github.io,http://localhost:3000').split(',').map(function (s) { return s.trim(); });
// Simple per-IP limit so nobody can drain the free Gemini quota.
const hits = new Map();
function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(function (t) { return now - t < 60000; });
  list.push(now); hits.set(ip, list);
  return list.length > 15;
}

http.createServer(function (req, res) {
  const url = req.url.split('?')[0];
  const origin = req.headers.origin;
  if (origin && ORIGINS.indexOf(origin) !== -1) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req.method === 'POST' && url === '/api/chat') {
    if (origin && ORIGINS.indexOf(origin) === -1) { res.writeHead(403, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Origin not allowed' })); }
    const ip = ((req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress;
    if (limited(ip)) { res.writeHead(429, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Too many messages. Please wait a minute.' })); }
    return chat(req, res);
  }
  if (req.method === 'GET' && url === '/health') { res.writeHead(200); return res.end('ok'); }
  const file = FILES[url];
  if (req.method === 'GET' && file) {
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] });
    return fs.createReadStream(path.join(__dirname, file)).pipe(res);
  }
  res.writeHead(404); res.end('Not found');
}).listen(PORT, function () { console.log('PulseCare running at http://localhost:' + PORT); });