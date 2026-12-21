// PulseCore - display unit for the camera heart-rate page.
// The website sends one BPM number per line over USB (9600 baud).
// This sketch shows it on a 7-segment display, moves a servo needle, lights a green/red LED and beeps.
#include <Servo.h>

// ---------- Pins ----------
const int GREEN = 3, RED = 4, SPK = 8;
const int SERVO_PIN = 9, MUTE_PIN = 2;
const int SEG[7] = {5, 6, 7, 10, 11, 12, 13};  // segments a b c d e f g
const int DP_PIN = A0;                         // dot (marks the LAST symbol)

// true  = common cathode (COM pin goes to GND)
// false = common anode   (COM pin goes to +5V)
const bool COMMON_CATHODE = true;

// bit0 = a ... bit6 = g
const byte DIGITS[10] = {
  0b0111111, // 0
  0b0000110, // 1
  0b1011011, // 2
  0b1001111, // 3
  0b1100110, // 4
  0b1101101, // 5
  0b1111101, // 6
  0b0000111, // 7
  0b1111111, // 8
  0b1101111  // 9
};

// status letters
const byte PAT_N = 0b1010100;  // n  (normal)
const byte PAT_H = 0b1110110;  // H  (high, above 100)
const byte PAT_L = 0b0111000;  // L  (low, below 60)

Servo needle;
int bpm = 0;
int shownValue = -1;           // -1 = blank display
unsigned long lastData = 0, lastBeat = 0, abnormalSince = 0;
bool wasAbnormal = false;

void showPattern(byte pattern, bool dp) {
  for (int s = 0; s < 7; s++) {
    bool on = pattern & (1 << s);
    digitalWrite(SEG[s], COMMON_CATHODE ? on : !on);
  }
  digitalWrite(DP_PIN, COMMON_CATHODE ? dp : !dp);
}

// Shows: status letter first, then the BPM digits one at a time.
// The dot lights on the LAST symbol only.
// example: 75  ->  n ... 7 ... 5.
//          124 ->  H ... 1 ... 2 ... 4.
//          48  ->  L ... 4 ... 8.
void updateDisplay() {
  static unsigned long t = 0, wait = 0;
  static int step = 0, n = 0;
  static byte pat[4];

  if (shownValue < 0) { showPattern(0, false); step = 0; wait = 0; return; }
  if (millis() - t < wait) return;
  t = millis();

  if (step == 0) {                        // start a new cycle
    int v = shownValue;
    n = 0;
    pat[n++] = (v < 60) ? PAT_L : (v > 100 ? PAT_H : PAT_N);  // status letter
    if (v >= 100) pat[n++] = DIGITS[(v / 100) % 10];
    pat[n++] = DIGITS[(v / 10) % 10];
    pat[n++] = DIGITS[v % 10];
  }

  int idx = step / 2;
  if (step % 2 == 0) {                    // show a symbol
    showPattern(pat[idx], idx == n - 1);
    wait = (idx == 0) ? 1000 : 700;
  } else {                                // short blank between symbols
    showPattern(0, false);
    wait = (idx == n - 1) ? 1200 : (idx == 0 ? 500 : 250);
  }
  step++;
  if (step >= 2 * n) step = 0;
}

void setup() {
  Serial.begin(9600);
  Serial.setTimeout(20);
  pinMode(GREEN, OUTPUT);
  pinMode(RED, OUTPUT);
  pinMode(MUTE_PIN, INPUT_PULLUP);
  for (int i = 0; i < 7; i++) pinMode(SEG[i], OUTPUT);
  pinMode(DP_PIN, OUTPUT);
  showPattern(0, false);
  needle.attach(SERVO_PIN);
  needle.write(0);
}

void loop() {
  updateDisplay();

  if (Serial.available()) {
    int v = Serial.parseInt();
    if (v > 0) { bpm = v; lastData = millis(); }
  }
  unsigned long now = millis();

  // no data for 10 s: silence everything
  if (now - lastData > 10000) { bpm = 0; wasAbnormal = false; }
  if (bpm == 0) {
    shownValue = -1;
    digitalWrite(GREEN, LOW);
    digitalWrite(RED, LOW);
    noTone(SPK);
    needle.write(0);
    return;
  }

  shownValue = bpm;
  bool muted = (digitalRead(MUTE_PIN) == LOW);

  // needle: 40 BPM = 0 deg ... 160 BPM = 180 deg
  needle.write(constrain(map(bpm, 40, 160, 0, 180), 0, 180));

  bool abnormal = (bpm < 60 || bpm > 100);

  if (abnormal) {
    if (!wasAbnormal) { abnormalSince = now; wasAbnormal = true; }
    digitalWrite(RED, HIGH);
    digitalWrite(GREEN, LOW);

    unsigned long level = (now - abnormalSince) / 3000;
    if (level > 4) level = 4;
    unsigned long interval = 1000 - level * 200;
    int freq = 1500 + level * 500;

    if (!muted && now - lastBeat >= interval) {
      lastBeat = now;
      tone(SPK, freq, 150);
    }
  } else {
    wasAbnormal = false;
    digitalWrite(GREEN, HIGH);
    digitalWrite(RED, LOW);

    unsigned long interval = 60000UL / bpm;
    if (!muted && now - lastBeat >= interval) {
      lastBeat = now;
      tone(SPK, 1000, 50);
    }
  }
}
