/**
 * Backend E-Pin (API versi 3)
 * - Semua akses data wajib token login; tiap akun hanya melihat datanya sendiri
 * - Kata sandi disimpan sebagai hash
 *
 * Cara pasang:
 * 1. Buat salinan Google Sheet sebagai cadangan.
 * 2. Ekstensi -> Apps Script, ganti seluruh isi Code.gs dengan file ini.
 * 3. Jalankan setupSheets() sekali.
 * 4. Deploy -> Manage deployments -> edit -> Version: New version (URL tetap sama).
 * 5. Daftar/masuk lewat aplikasi, lalu (opsional) jalankan klaimDataLama().
 */
const SPREADSHEET_ID = '1svM9g4JmkN0DZuEjZ1_JdOjVtRh6VZESZ7EsrKfWwu0';

// Isi dengan email akun Anda sebelum menjalankan klaimDataLama()
const EMAIL_PEMILIK = '';

const SCHEMAS = {
  Users: ['id', 'nama', 'email', 'telepon', 'password', 'created_at', 'salt', 'hash', 'wallets'],
  Transaksi: ['id', 'user_id', 'tipe', 'nominal', 'tanggal', 'kategori', 'akun', 'catatan', 'lampiran', 'created_at', 'akun_tujuan'],
  Anggaran: ['id', 'user_id', 'kategori', 'batas', 'periode', 'created_at'],
  Tabungan: ['id', 'user_id', 'nama', 'terkumpul', 'target', 'deadline', 'ikon', 'created_at'],
  Tagihan: ['id', 'user_id', 'nama', 'nominal', 'hari', 'kategori', 'akun', 'created_at'],
  Rutin: ['id', 'user_id', 'nama', 'tipe', 'nominal', 'hari', 'kategori', 'akun', 'akun_tujuan', 'terakhir', 'created_at']
};
const KINDS = { transaksi: 'Transaksi', anggaran: 'Anggaran', tabungan: 'Tabungan', tagihan: 'Tagihan', rutin: 'Rutin' };
const NUMBERS = ['nominal', 'batas', 'terkumpul', 'target', 'hari'];
const SAMPLE_IDS = ['TX-1001', 'TX-1002', 'TX-1003', 'BG-101', 'BG-102', 'BG-103', 'BG-104', 'SV-101', 'SV-102', 'SV-103'];

let cachedSS = null;
let cachedZone = '';
function getSS() {
  if (!cachedSS) cachedSS = SpreadsheetApp.openById(SPREADSHEET_ID);
  return cachedSS;
}

// Aman dijalankan berulang: hanya menambah sheet/kolom yang belum ada
function setupSheets() {
  Object.keys(SCHEMAS).forEach(getSheet);
  MailApp.getRemainingDailyQuota(); // memunculkan izin kirim email (untuk lupa kata sandi)
}

function getSheet(name) {
  const ss = getSS();
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  const width = sheet.getLastColumn();
  const headers = width ? sheet.getRange(1, 1, 1, width).getValues()[0] : [];
  const missing = SCHEMAS[name].filter(h => headers.indexOf(h) === -1);
  if (missing.length) sheet.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]);
  return sheet;
}

function readTable(name) {
  const sheet = getSheet(name);
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const rows = values.slice(1).map((row, i) => {
    const obj = { _row: i + 2 };
    headers.forEach((h, c) => obj[h] = row[c]);
    return obj;
  });
  return { sheet, headers, rows };
}

// Teks selalu disimpan sebagai teks (mencegah rumus & konversi tanggal otomatis)
function cell(v) {
  if (v === undefined || v === null || v === '') return '';
  return typeof v === 'number' ? v : "'" + String(v);
}

function writeRow(table, obj, rowNumber) {
  const values = table.headers.map(h => cell(obj[h]));
  table.sheet.getRange(rowNumber || table.sheet.getLastRow() + 1, 1, 1, values.length).setValues([values]);
}

function clean(obj) {
  const out = {};
  Object.keys(obj).forEach(k => {
    if (k === '_row' || k === 'user_id' || k === 'created_at' || k === 'lampiran') return;
    let v = obj[k];
    if (v instanceof Date) {
      const format = k === 'periode' || k === 'terakhir' ? 'yyyy-MM' : k === 'deadline' ? 'MMM yyyy' : 'yyyy-MM-dd';
      cachedZone = cachedZone || getSS().getSpreadsheetTimeZone();
      v = Utilities.formatDate(v, cachedZone, format);
    }
    out[k] = v;
  });
  return out;
}

function jsonResponse(obj) {
  obj.api = 3;
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail(message, code) {
  return jsonResponse({ status: 'error', message, code: code || '' });
}

// Sengaja tidak ada akses data lewat GET
function doGet() {
  return jsonResponse({ status: 'ok', message: 'E-Pin API aktif', versi: 10 });
}

/* ---------- Akun ---------- */
function toHex(bytes) {
  return bytes.map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

function hashPassword(password, salt) {
  let value = salt + ':' + password;
  for (let i = 0; i < 1000; i++) {
    value = toHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value + salt, Utilities.Charset.UTF_8));
  }
  return value;
}

function secret() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('TOKEN_SECRET');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('TOKEN_SECRET', s);
  }
  return s;
}

function makeToken(user) {
  return user.id + '.' + toHex(Utilities.computeHmacSha256Signature(user.id + '|' + user.hash, secret()));
}

function session(user) {
  return jsonResponse({
    status: 'ok',
    token: makeToken(user),
    user: { id: user.id, nama: user.nama, email: user.email, telepon: String(user.telepon || '') }
  });
}

function findByToken(token) {
  const users = readTable('Users');
  const id = String(token || '').split('.')[0];
  const user = users.rows.find(u => String(u.id) === id);
  return user && user.hash && makeToken(user) === token ? { users, user } : null;
}

function register(body) {
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!email || password.length < 4) return fail('Data pendaftaran tidak lengkap');
  const users = readTable('Users');
  if (users.rows.some(u => String(u.email).toLowerCase() === email)) return fail('Email sudah terdaftar', 'exists');
  const phone = String(body.telepon || '').trim();
  if (phone && users.rows.some(u => String(u.telepon) === phone)) return fail('Nomor HP sudah dipakai akun lain', 'phone');
  const salt = Utilities.getUuid();
  const user = {
    id: 'USR-' + Utilities.getUuid().slice(0, 13), nama: body.nama || email, email,
    telepon: phone, password: '', created_at: new Date().toISOString(),
    salt, hash: hashPassword(password, salt), wallets: ''
  };
  writeRow(users, user);
  return session(user);
}

function login(body) {
  const identifier = String(body.identifier || '').trim().toLowerCase();
  const password = String(body.password || '');
  const cache = CacheService.getScriptCache();
  const key = 'fail:' + identifier;
  const failures = Number(cache.get(key) || 0);
  if (failures >= 5) return fail('Terlalu banyak percobaan. Coba lagi 10 menit lagi.', 'limit');

  const users = readTable('Users');
  const user = users.rows.find(u => String(u.email).toLowerCase() === identifier || (u.telepon && String(u.telepon) === identifier));
  let ok = false;
  if (user && user.hash) {
    ok = hashPassword(password, user.salt) === user.hash;
  } else if (user && password && String(user.password) === password) {
    // Akun lama: ubah ke hash dan hapus kata sandi teks biasa
    ok = true;
    user.salt = Utilities.getUuid();
    user.hash = hashPassword(password, user.salt);
    user.password = '';
    writeRow(users, user, user._row);
  }
  if (!ok) {
    cache.put(key, String(failures + 1), 600);
    return fail('Email/HP atau kata sandi salah', 'auth');
  }
  cache.remove(key);
  return session(user);
}

function setPassword(users, user, password) {
  user.salt = Utilities.getUuid();
  user.hash = hashPassword(password, user.salt);
  user.password = '';
  writeRow(users, user, user._row);
}

function changePassword(auth, body) {
  const next = String(body.newPassword || '');
  const key = 'pw:' + auth.user.id;
  const cache = CacheService.getScriptCache();
  const failures = Number(cache.get(key) || 0);
  if (failures >= 5) return fail('Terlalu banyak percobaan', 'limit');
  if (hashPassword(String(body.oldPassword || ''), auth.user.salt) !== auth.user.hash) {
    cache.put(key, String(failures + 1), 600);
    return fail('Kata sandi lama salah', 'wrong');
  }
  if (next.length < 6) return fail('Kata sandi baru minimal 6 karakter', 'short');
  setPassword(auth.users, auth.user, next);
  return session(auth.user); // token lama di perangkat lain otomatis hangus
}

function requestReset(body) {
  const email = String(body.email || '').trim().toLowerCase();
  const cache = CacheService.getScriptCache();
  if (cache.get('wait:' + email)) return fail('Tunggu 1 menit sebelum meminta kode lagi', 'limit');
  cache.put('wait:' + email, '1', 60);
  const count = Number(cache.get('count:' + email) || 0);
  if (count >= 5) return fail('Batas permintaan kode tercapai. Coba lagi beberapa jam lagi.', 'limit');
  cache.put('count:' + email, String(count + 1), 21600);
  const user = readTable('Users').rows.find(u => String(u.email).toLowerCase() === email);
  if (user) {
    const code = String(parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 8), 16) % 1000000).padStart(6, '0');
    cache.put('reset:' + email, JSON.stringify({ code, tries: 0 }), 600);
    MailApp.sendEmail(email, 'Kode reset kata sandi E-Pin', 'Kode Anda: ' + code + '\nBerlaku 10 menit. Abaikan email ini jika Anda tidak memintanya.');
  }
  return jsonResponse({ status: 'ok' }); // jawaban sama walau email tidak terdaftar
}

function resetPassword(body) {
  const email = String(body.email || '').trim().toLowerCase();
  const next = String(body.newPassword || '');
  const cache = CacheService.getScriptCache();
  const saved = JSON.parse(cache.get('reset:' + email) || 'null');
  if (!saved || saved.tries >= 5) return fail('Kode sudah tidak berlaku, minta kode baru', 'code');
  if (String(body.code) !== saved.code) {
    saved.tries++;
    cache.put('reset:' + email, JSON.stringify(saved), 600);
    return fail('Kode salah', 'code');
  }
  if (next.length < 6) return fail('Kata sandi baru minimal 6 karakter', 'short');
  const users = readTable('Users');
  const user = users.rows.find(u => String(u.email).toLowerCase() === email);
  if (!user) return fail('Akun tidak ditemukan');
  setPassword(users, user, next);
  cache.remove('reset:' + email);
  cache.remove('fail:' + email);
  return session(user);
}

/* ---------- Data ---------- */
function getAll(auth) {
  const out = { status: 'ok', wallets: null };
  Object.keys(KINDS).forEach(kind => {
    out[kind] = readTable(KINDS[kind]).rows.filter(r => String(r.user_id) === String(auth.user.id)).map(clean);
  });
  try { if (auth.user.wallets) out.wallets = JSON.parse(auth.user.wallets); } catch (e) {}
  return jsonResponse(out);
}

// Baris milik akun ini, atau baris versi lama yang belum dimiliki akun mana pun
function findRows(auth, table, id) {
  const known = auth.users.rows.map(u => String(u.id));
  const same = table.rows.filter(r => String(r.id) === String(id) && SAMPLE_IDS.indexOf(String(r.id)) === -1);
  const own = same.filter(r => String(r.user_id) === String(auth.user.id));
  return own.length ? own : same.filter(r => known.indexOf(String(r.user_id)) === -1);
}

function upsert(auth, body) {
  if (body.kind === 'wallets') {
    auth.user.wallets = JSON.stringify(body.item || []);
    writeRow(auth.users, auth.user, auth.user._row);
    return jsonResponse({ status: 'ok' });
  }
  const name = KINDS[body.kind];
  const item = body.item || {};
  // Data rusak dilewati, supaya tidak menahan seluruh antrean di HP
  if (!name || !item.id) return jsonResponse({ status: 'ok', skipped: true });
  const table = readTable(name);
  const rows = findRows(auth, table, item.id);
  const old = rows[0];
  const row = {};
  table.headers.forEach(h => {
    const v = item[h] !== undefined ? item[h] : (old ? old[h] : '');
    row[h] = NUMBERS.indexOf(h) !== -1 ? Number(v) || 0 : v;
  });
  row.id = String(item.id);
  row.user_id = auth.user.id;
  row.created_at = old ? old.created_at : new Date().toISOString();
  writeRow(table, row, old && old._row);
  // Buang baris ganda dengan ID sama (dari bawah agar nomor baris tidak bergeser)
  rows.slice(1).reverse().forEach(r => table.sheet.deleteRow(r._row));
  return jsonResponse({ status: 'ok', id: row.id });
}

function remove(auth, body) {
  const name = KINDS[body.kind];
  if (!name) return jsonResponse({ status: 'ok', skipped: true });
  const table = readTable(name);
  findRows(auth, table, body.id).reverse().forEach(r => table.sheet.deleteRow(r._row));
  return jsonResponse({ status: 'ok' }); // sudah tidak ada = berhasil
}

function doPost(e) {
  let lock = null;
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    // Membaca data tidak perlu mengantre, supaya banyak pengguna tidak saling menunggu
    if (body.action !== 'getAll') {
      lock = LockService.getScriptLock();
      lock.waitLock(30000);
    }
    if (body.action === 'register') return register(body);
    if (body.action === 'login') return login(body);
    if (body.action === 'requestReset') return requestReset(body);
    if (body.action === 'resetPassword') return resetPassword(body);

    const auth = findByToken(body.token);
    if (!auth) return fail('Sesi tidak berlaku, silakan masuk lagi', 'auth');
    if (body.action === 'getAll') return getAll(auth);
    if (body.action === 'changePassword') return changePassword(auth, body);
    if (body.action === 'batch') {
      const ops = (body.ops || []).slice(0, 25);
      for (let i = 0; i < ops.length; i++) {
        const result = ops[i].type === 'delete' ? remove(auth, ops[i]) : upsert(auth, ops[i]);
        const parsed = JSON.parse(result.getContent());
        if (parsed.status !== 'ok') return result;
      }
      return jsonResponse({ status: 'ok' });
    }
    return fail('Action tidak dikenali');
  } catch (err) {
    return fail(String(err));
  } finally {
    if (lock) lock.releaseLock();
  }
}

/* ---------- Dijalankan manual dari editor ---------- */
// Memindahkan data versi lama (user_id "USR-1" dll.) ke akun EMAIL_PEMILIK
function klaimDataLama() {
  const users = readTable('Users').rows;
  const owner = users.find(u => String(u.email).toLowerCase() === EMAIL_PEMILIK.toLowerCase());
  if (!owner) throw new Error('Isi EMAIL_PEMILIK dengan email akun yang sudah terdaftar');
  const known = users.map(u => String(u.id));
  Object.keys(KINDS).forEach(kind => {
    const table = readTable(KINDS[kind]);
    const mine = table.rows.filter(r => String(r.user_id) === String(owner.id)).map(r => String(r.id));
    for (let i = table.rows.length - 1; i >= 0; i--) {
      const r = table.rows[i];
      if (known.indexOf(String(r.user_id)) !== -1) continue;
      if (SAMPLE_IDS.indexOf(String(r.id)) !== -1) continue; // data contoh tidak diambil
      if (mine.indexOf(String(r.id)) !== -1) table.sheet.deleteRow(r._row); // sudah diunggah dari HP
      else table.sheet.getRange(r._row, table.headers.indexOf('user_id') + 1).setValue(owner.id);
    }
  });
}
