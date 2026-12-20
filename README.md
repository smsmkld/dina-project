# PulseCore — Smart Heart Monitor

لوحة تحكم ويب لمراقبة ضربات القلب (ESP32) مع مساعد ذكي للصحة والراحة النفسية يعمل بـ Google Gemini.

A web dashboard for monitoring heart rate (from an ESP32 sensor) with an AI wellbeing assistant powered by Google Gemini.

## Features

- **Dashboard**: live BPM gauge, ECG-style waveform, quick actions, device status, health trend bars
- **Live Monitoring**: large BPM readout and full-width waveform with Start / Pause
- **Daily Overview**: average, highest, lowest BPM and monitoring time
- **AI Assistant**: health-only chat that sees your live readings (replies in the user's language, including Egyptian Arabic)
- **History**: a reading saved every 5 seconds
- **Device Status** and **Settings** (name, normal BPM range, heartbeat sound), saved in the browser
- Optional heartbeat "lub-dub" sound

> The current readings are **simulated** in `script.js`. Connecting the real ESP32 data is the next step.

## Project structure

| File | Purpose |
|------|---------|
| `index.html` | Page layout and all views |
| `style.css` | Styling (must be present next to `index.html`) |
| `script.js` | Simulated readings, charts, routing, sound, chat UI, settings |
| `server.js` | Node.js server: serves the site and `POST /api/chat` (Gemini) |
| `.env` | `GEMINI_API_KEY` and `GEMINI_MODEL` |
| `start.bat` | Windows launcher: checks `server.js`, opens the browser, starts the server |

## Run

Requires **Node.js 20.6+** (for `--env-file`). No `npm install` needed.

**Windows:** double-click `start.bat`.

**Any OS:**
```bash
node --env-file=.env server.js
```
Then open http://localhost:3000

## Configuration (`.env`)

```
GEMINI_API_KEY=your_key
GEMINI_MODEL=gemini-2.5-flash-lite
```

Optional environment variables: `PORT` (default 3000), `TIMEOUT_MS` (per-model wait, default 10000).
If a model fails, the server automatically tries `gemini-flash-latest` and `gemini-flash-lite-latest`.

## Notes

- The assistant answers only health topics and is not a doctor; it advises contacting a doctor for serious symptoms.
- `.env` holds a secret key. Keep this repository private.

## Hosting the assistant for GitHub Pages

GitHub Pages only serves static files, so `server.js` runs separately (free on [Render](https://render.com)):

1. Render → **New → Blueprint** → pick this repo (uses `render.yaml`).
2. When asked, set `GEMINI_API_KEY` (from `.env`). Keep `ALLOWED_ORIGINS` = your Pages address.
3. Copy the service URL (e.g. `https://pulsecare-api.onrender.com`) into `config.js`:
   `window.PULSECARE_API = 'https://pulsecare-api.onrender.com';`
4. Push — Pages redeploys. (Free Render services sleep when idle; the first answer can take ~30 s.)

## Arduino (USB cable)

On the **Heart Rate** card (and the **Live Monitoring** page) press **Connect Arduino** and choose the Arduino port.
Works in **Chrome or Edge on a computer** (phones and Firefox do not support Web Serial; the button is hidden there).

The Arduino must send the heart rate as a number, one per line, at **9600 baud**:

```cpp
Serial.begin(9600);
...
Serial.println(bpm);   // for example 72
```

- A value of `0`, or a number outside 20-250 (for example a raw sensor value like 512), means "no pulse": the page shows `--` and a flat line.
- No valid line for 8 seconds also shows "Waiting for the Arduino".
- Only the heart rate is real. Blood oxygen stays demo data until its own sensor is connected.
- Close the Arduino IDE Serial Monitor first: only one program can use the port.
