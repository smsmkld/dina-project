/**
 * PulseCare - قاعدة بيانات على Google Sheets + API للتسجيل والدخول (Apps Script Web App)
 *
 * الخطوات:
 *  1) افتحي الشيت > Extensions > Apps Script، والصقي الكود ده مكان أي كود موجود.
 *  2) شغّلي الدالة setupDatabase مرة واحدة (بتعمل التابين والعناوين).
 *  3) Deploy > New deployment > Web app  (Execute as: Me | Who has access: Anyone).
 *  4) انسخي لينك الـ Web app (بينتهي بـ /exec).
 *
 * التابات:
 *  Users    : id, username, salt, passwordHash, status, created, lastLogin, failedAttempts, lockedUntil, token, tokenExpires
 *  Profiles : id, name, age, condition, settings, updated
 *
 * الباسورد بيتخزن مشفّر (salt + hash) مش مكتوب زي ما هو. للتحكم في أي مستخدم: غيّري status لـ blocked.
 */

// ---------------- الإعدادات ----------------
var MAX_USERS = 50;        // أقصى عدد مستخدمين
var MAX_FAILS = 5;         // عدد محاولات الدخول الغلط قبل القفل
var LOCK_MINUTES = 10;     // مدة القفل بالدقايق
var SESSION_DAYS = 30;     // مدة بقاء الجلسة على الجهاز
var HASH_ROUNDS = 1000;    // قوة التشفير

var DEVICES = 'Devices';
var LIVE = 'Live';
var STALE_SECONDS = 20;     // قراءة الجهاز أقدم من كده تعتبر "مفيش إشارة"
var MIN_PUSH_GAP_MS = 1500; // أقل فاصل بين قراءتين من نفس الجهاز
var MAX_PAIR_TRIES = 8;     // محاولات ربط الجهاز الغلط قبل القفل (10 دقايق)

var USERS = 'Users';
var PROFILES = 'Profiles';
var USERS_HEADERS = ['id', 'username', 'salt', 'passwordHash', 'status', 'created', 'lastLogin', 'failedAttempts', 'lockedUntil', 'token', 'tokenExpires'];
var PROFILE_HEADERS = ['id', 'name', 'age', 'condition', 'settings', 'updated'];
var DEVICE_HEADERS = ['deviceId', 'secret', 'pairCode', 'ownerId', 'type', 'label', 'created', 'lastSeen'];
var LIVE_HEADERS = ['deviceId', 'updated', 'bpm', 'spo2'];

// ---------------- تجهيز الشيت (شغّليها مرة واحدة) ----------------
function setupDatabase() {
  var ss = SpreadsheetApp.getActive();
  prepareSheet_(ss, USERS, USERS_HEADERS, '#1f6feb');
  prepareSheet_(ss, PROFILES, PROFILE_HEADERS, '#0ea5a4');
  prepareSheet_(ss, DEVICES, DEVICE_HEADERS, '#B96A00');
  prepareSheet_(ss, LIVE, LIVE_HEADERS, '#EE4B5C');

  var users = ss.getSheetByName(USERS);
  var rule = SpreadsheetApp.newDataValidation().requireValueInList(['active', 'blocked'], true).build();
  users.getRange(2, 5, MAX_USERS + 50, 1).setDataValidation(rule);   // قايمة منسدلة لعمود status
  users.setColumnWidth(4, 260);

  var blank = ss.getSheetByName('Sheet1') || ss.getSheetByName('شيت1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 2) ss.deleteSheet(blank);
  SpreadsheetApp.getUi().alert('تمام! الشيت جاهز. اعملي Deploy كـ Web app دلوقتي.');
}

function prepareSheet_(ss, name, headers, color) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.getRange(2, 1, 1000, headers.length).setNumberFormat('@');          // كل حاجة نص عشان الأرقام ماتتغيرش
  sh.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold').setFontColor('#ffffff').setBackground(color);
  sh.setFrozenRows(1);
  for (var c = 1; c <= headers.length; c++) sh.setColumnWidth(c, 140);
}

// ---------------- نقطة الدخول ----------------
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'push') return out_(push_(p));      // الجهاز (ESP8266) بيبعت قراءاته هنا
  return out_({ ok: true, app: 'PulseCare', message: 'API is running' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    switch (body.action) {
      case 'signup': return out_(signup_(body));
      case 'login': return out_(login_(body));
      case 'profile': return out_(getProfile_(body));
      case 'saveProfile': return out_(saveProfile_(body));
      case 'linkDevice': return out_(linkDevice_(body));
      case 'unlinkDevice': return out_(unlinkDevice_(body));
      case 'live': return out_(live_(body));
      default: return out_(fail_('bad_request', 'Unknown action.'));
    }
  } catch (err) {
    return out_(fail_('server', 'Server error, please try again.'));
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

// ---------------- العمليات ----------------
function signup_(b) {
  var username = String(b.username || '').trim();
  var password = String(b.password || '');
  var name = String(b.name || '').trim();
  var age = Number(b.age);
  var condition = String(b.condition || '').trim();

  if (!/^[A-Za-z0-9_.\-]{3,20}$/.test(username)) return fail_('invalid_username', 'Username must be 3-20 letters, numbers, dot, dash or underscore.');
  if (password.length < 6 || password.length > 64) return fail_('invalid_password', 'Password must be 6-64 characters.');
  if (!name || name.length > 20) return fail_('invalid_name', 'Please enter your name (up to 20 characters).');
  if (!(age >= 1 && age <= 120)) return fail_('invalid_age', 'Please enter a valid age (1-120).');
  if (condition.length > 60) return fail_('invalid_condition', 'Condition is too long (max 60 characters).');

  var users = sheet_(USERS);
  var rows = users.getDataRange().getValues();
  if (rows.length - 1 >= MAX_USERS) return fail_('full', 'Registration is closed: the limit of ' + MAX_USERS + ' users was reached.');
  if (findUser_(rows, username) > 0) return fail_('exists', 'This username is already taken.');

  var id = 'u' + new Date().getTime().toString(36) + Math.random().toString(36).slice(2, 5);
  var salt = Utilities.getUuid().replace(/-/g, '');
  var token = newToken_();
  var now = new Date().toISOString();
  users.appendRow([id, username, salt, hashPassword_(password, salt), 'active', now, now, '0', '', token, expiry_()]);
  sheet_(PROFILES).appendRow([id, name, String(age), condition, '', now]);

  return { ok: true, token: token, profile: { id: id, username: username, name: name, age: age, condition: condition } };
}

function login_(b) {
  var username = String(b.username || '').trim();
  var password = String(b.password || '');
  var users = sheet_(USERS);
  var rows = users.getDataRange().getValues();
  var i = findUser_(rows, username);
  var bad = fail_('bad_credentials', 'Wrong username or password. If you do not have an account, please sign up.');
  if (i < 1) return bad;

  var row = rows[i], r = i + 1;
  if (String(row[4]) === 'blocked') return fail_('blocked', 'This account is blocked. Please contact the admin.');

  var lockedUntil = Number(row[8]) || 0;
  if (lockedUntil > Date.now()) {
    return fail_('locked', 'Too many wrong attempts. Try again in ' + Math.ceil((lockedUntil - Date.now()) / 60000) + ' minute(s).');
  }

  if (hashPassword_(password, String(row[2])) !== String(row[3])) {
    var fails = (Number(row[7]) || 0) + 1;
    users.getRange(r, 8).setValue(String(fails));
    if (fails >= MAX_FAILS) {
      users.getRange(r, 8).setValue('0');
      users.getRange(r, 9).setValue(String(Date.now() + LOCK_MINUTES * 60000));
    }
    return bad;
  }

  var token = String(row[9] || '');
  if (!token || !(new Date(String(row[10])).getTime() > Date.now())) {     // نكمّل بنفس الجلسة لو لسه صالحة (عشان أكتر من جهاز)
    token = newToken_();
    users.getRange(r, 10).setValue(token);
    users.getRange(r, 11).setValue(expiry_());
  }
  users.getRange(r, 7).setValue(new Date().toISOString());
  users.getRange(r, 8).setValue('0');
  users.getRange(r, 9).setValue('');

  return { ok: true, token: token, profile: profileById_(String(row[0]), String(row[1])) };
}

function getProfile_(b) {
  var s = session_(b.token);
  if (!s.ok) return s;
  return { ok: true, profile: profileById_(s.id, s.username) };
}

function saveProfile_(b) {
  var s = session_(b.token);
  if (!s.ok) return s;
  var p = b.profile || {};
  var name = String(p.name || '').trim();
  var age = Number(p.age);
  var condition = String(p.condition || '').trim();
  if (!name || name.length > 20 || !(age >= 1 && age <= 120) || condition.length > 60) return fail_('invalid_profile', 'Invalid profile data.');
  var settings = p.settings ? JSON.stringify(p.settings).slice(0, 2000) : '';

  var sh = sheet_(PROFILES);
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === s.id) {
      sh.getRange(i + 1, 2, 1, 5).setValues([[name, String(age), condition, settings || String(rows[i][4]), new Date().toISOString()]]);
      return { ok: true, profile: profileById_(s.id, s.username) };
    }
  }
  sh.appendRow([s.id, name, String(age), condition, settings, new Date().toISOString()]);
  return { ok: true, profile: profileById_(s.id, s.username) };
}

// ---------------- الأجهزة ----------------
/** الجهاز بيبعت: ?action=push&id=...&key=...&bpm=72&spo2=97  (أي واحد من bpm / spo2 كفاية) */
function push_(p) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var id = String(p.id || ''), key = String(p.key || '');
    var devs = sheet_(DEVICES), drows = devs.getDataRange().getValues();
    var i = findRow_(drows, 0, id);
    if (i < 1 || String(drows[i][1]) !== key) return fail_('bad_device', 'Unknown device or wrong key.');

    var bpm = Number(p.bpm), spo2 = Number(p.spo2);
    bpm = (bpm > 0 && bpm <= 250) ? Math.round(bpm) : '';
    spo2 = (spo2 > 0 && spo2 <= 100) ? Math.round(spo2 * 10) / 10 : '';

    var live = sheet_(LIVE), lrows = live.getDataRange().getValues();
    var j = findRow_(lrows, 0, id), now = Date.now();
    if (j > 0 && now - Number(lrows[j][1]) < MIN_PUSH_GAP_MS) return { ok: true, skipped: true };
    if (j > 0) live.getRange(j + 1, 2, 1, 3).setValues([[String(now), String(bpm), String(spo2)]]);
    else live.appendRow([id, String(now), String(bpm), String(spo2)]);
    devs.getRange(i + 1, 8).setValue(new Date(now).toISOString());
    return { ok: true };
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/** المستخدم بيربط جهاز بحسابه بكود الربط (6 أرقام) */
function linkDevice_(b) {
  var s = session_(b.token);
  if (!s.ok) return s;
  var cache = CacheService.getScriptCache(), ck = 'pair:' + s.id;
  if (Number(cache.get(ck) || 0) >= MAX_PAIR_TRIES) return fail_('locked', 'Too many wrong attempts. Try again in 10 minute(s).');

  var devs = sheet_(DEVICES), rows = devs.getDataRange().getValues();
  var i = findRow_(rows, 0, String(b.deviceId || '').trim());
  if (i < 1 || String(rows[i][2]) !== String(b.pairCode || '').trim()) {
    cache.put(ck, String(Number(cache.get(ck) || 0) + 1), 600);
    return fail_('bad_pair', 'Wrong device ID or pairing code.');
  }
  var owner = String(rows[i][3] || '');
  if (owner && owner !== s.id) return fail_('taken', 'This device is already linked to another account.');
  devs.getRange(i + 1, 4).setValue(s.id);
  return { ok: true, device: { deviceId: String(rows[i][0]), type: String(rows[i][4]), label: String(rows[i][5]) } };
}

function unlinkDevice_(b) {
  var s = session_(b.token);
  if (!s.ok) return s;
  var devs = sheet_(DEVICES), rows = devs.getDataRange().getValues();
  var i = findRow_(rows, 0, String(b.deviceId || ''));
  if (i < 1 || String(rows[i][3]) !== s.id) return fail_('not_linked', 'This device is not linked to your account.');
  devs.getRange(i + 1, 4).setValue('');
  return { ok: true };
}

/** الموقع بيسأل: آخر قراءة لجهازي */
function live_(b) {
  var s = session_(b.token);
  if (!s.ok) return s;
  var rows = sheet_(DEVICES).getDataRange().getValues();
  var i = findRow_(rows, 0, String(b.deviceId || ''));
  if (i < 1 || String(rows[i][3]) !== s.id) return fail_('not_linked', 'This device is not linked to your account.');
  var lrows = sheet_(LIVE).getDataRange().getValues();
  var j = findRow_(lrows, 0, String(rows[i][0]));
  if (j < 1) return { ok: true, bpm: null, spo2: null, ageSec: null, stale: true };
  var age = Math.round((Date.now() - Number(lrows[j][1])) / 1000);
  return { ok: true, bpm: lrows[j][2] === '' ? null : Number(lrows[j][2]), spo2: lrows[j][3] === '' ? null : Number(lrows[j][3]), ageSec: age, stale: age > STALE_SECONDS };
}

function findRow_(rows, col, value) {
  for (var i = 1; i < rows.length; i++) if (String(rows[i][col]) === value) return i;
  return -1;
}

// ---------------- دوال مساعدة ----------------
function session_(token) {
  token = String(token || '');
  if (token.length < 20) return fail_('session', 'Please sign in again.');
  var rows = sheet_(USERS).getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][9]) === token) {
      if (String(rows[i][4]) === 'blocked') return fail_('blocked', 'This account is blocked. Please contact the admin.');
      if (!(new Date(String(rows[i][10])).getTime() > Date.now())) return fail_('session', 'Session expired. Please sign in again.');
      return { ok: true, id: String(rows[i][0]), username: String(rows[i][1]) };
    }
  }
  return fail_('session', 'Please sign in again.');
}

function profileById_(id, username) {
  var rows = sheet_(PROFILES).getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === id) {
      var settings = null;
      try { settings = rows[i][4] ? JSON.parse(String(rows[i][4])) : null; } catch (e) {}
      return { id: id, username: username, name: String(rows[i][1]), age: Number(rows[i][2]), condition: String(rows[i][3]), settings: settings };
    }
  }
  return { id: id, username: username, name: username, age: 0, condition: '', settings: null };
}

function findUser_(rows, username) {
  var u = String(username).toLowerCase();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][1]).toLowerCase() === u) return i;
  }
  return -1;
}

function sheet_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Run setupDatabase first');
  return sh;
}

function hashPassword_(password, salt) {
  var h = password + salt;
  for (var i = 0; i < HASH_ROUNDS; i++) {
    h = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8));
  }
  return h;
}

function hex_(bytes) {
  var s = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    s += (b < 16 ? '0' : '') + b.toString(16);
  }
  return s;
}

function newToken_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function expiry_() { return new Date(Date.now() + SESSION_DAYS * 86400000).toISOString(); }
function fail_(error, message) { return { ok: false, error: error, message: message }; }
function out_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

// ---------------- أدوات للأدمن (شغّليها من محرر Apps Script) ----------------
/** لو مستخدم نسي الباسورد: اكتبي اسمه والباسورد الجديد تحت وشغّلي الدالة دي. */
function adminResetPassword() {
  var USERNAME = 'اكتبي_اليوزرنيم_هنا';
  var NEW_PASSWORD = 'اكتبي_باسورد_جديد_هنا';
  var users = sheet_(USERS);
  var rows = users.getDataRange().getValues();
  var i = findUser_(rows, USERNAME);
  if (i < 1) { SpreadsheetApp.getUi().alert('اليوزر مش موجود.'); return; }
  var salt = Utilities.getUuid().replace(/-/g, '');
  users.getRange(i + 1, 3).setValue(salt);
  users.getRange(i + 1, 4).setValue(hashPassword_(NEW_PASSWORD, salt));
  users.getRange(i + 1, 8, 1, 2).setValues([['0', '']]);
  users.getRange(i + 1, 10, 1, 2).setValues([['', '']]);                 // يطلّعه من كل الأجهزة
  SpreadsheetApp.getUi().alert('اتغير الباسورد لـ ' + USERNAME);
}

/** أضيفي جهاز جديد: غيّري TYPE و LABEL وشغّلي الدالة، وهتظهر لك بيانات الجهاز (اكتبيها). */
function adminAddDevice() {
  var TYPE = 'esp8266';                 // esp8266 أو arduino
  var LABEL = 'Pulse Sensor project';   // اسم يظهر في الشيت
  var id = 'dev-' + Utilities.getUuid().replace(/-/g, '').slice(0, 6);
  var secret = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
  var pair = String(Math.floor(100000 + Math.random() * 900000));
  sheet_(DEVICES).appendRow([id, secret, pair, '', TYPE, LABEL, new Date().toISOString(), '']);
  SpreadsheetApp.getUi().alert('Device ID: ' + id + '\nSecret key: ' + secret + '\nPairing code: ' + pair +
    '\n\nحطي الـ ID والـ Secret في سكتش الجهاز. وكود الربط (Pairing code) بيدخله المستخدم في الموقع: Settings > Device.');
}

/** لو عايزة تفصلي جهاز عن صاحبه. */
function adminUnlinkDevice() {
  var ID = 'اكتبي_device_id_هنا';
  var devs = sheet_(DEVICES), rows = devs.getDataRange().getValues();
  var i = findRow_(rows, 0, ID);
  if (i < 1) { SpreadsheetApp.getUi().alert('الجهاز مش موجود.'); return; }
  devs.getRange(i + 1, 4).setValue('');
  SpreadsheetApp.getUi().alert('اتفصل الجهاز ' + ID);
}
