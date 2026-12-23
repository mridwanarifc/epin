/**
 * Google Apps Script Backend untuk Aplikasi E-Pin
 * Spreadsheet ID: 1svM9g4JmkN0DZuEjZ1_JdOjVtRh6VZESZ7EsrKfWwu0
 *
 * Cara Deploy:
 * 1. Buka Google Sheet Anda -> Ekstensi -> Apps Script
 * 2. Paste seluruh kode ini ke Code.gs
 * 3. Jalankan fungsi setupSheets() sekali dari editor Apps Script untuk membuat sheet otomatis
 * 4. Klik Terapkan (Deploy) -> Deployment Baru -> Aplikasi Web (Web App)
 *    - Jalankan sebagai (Execute as): Saya (Me)
 *    - Yang memiliki akses (Who has access): Siapa saja (Anyone)
 * 5. Salin URL Web App yang dihasilkan ke `assets/js/config.js`
 */

const SPREADSHEET_ID = '1svM9g4JmkN0DZuEjZ1_JdOjVtRh6VZESZ7EsrKfWwu0';

function getSS() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function setupSheets() {
  const ss = getSS();
  const schemas = {
    'Users': ['id', 'nama', 'email', 'telepon', 'password', 'created_at'],
    'Transaksi': ['id', 'user_id', 'tipe', 'nominal', 'tanggal', 'kategori', 'akun', 'catatan', 'lampiran', 'created_at'],
    'Anggaran': ['id', 'user_id', 'kategori', 'batas', 'periode', 'created_at'],
    'Tabungan': ['id', 'user_id', 'nama', 'terkumpul', 'target', 'deadline', 'ikon', 'created_at']
  };

  Object.keys(schemas).forEach(name => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.appendRow(schemas[name]);
    } else if (sheet.getLastRow() === 0) {
      sheet.appendRow(schemas[name]);
    }
  });

  // Seed data contoh jika Transaksi masih kosong
  const txSheet = ss.getSheetByName('Transaksi');
  if (txSheet.getLastRow() === 1) {
    txSheet.appendRow(['TX-1001', 'USR-1', 'Pemasukan', 6500000, '2026-11-25', 'Gaji Bulanan', 'Rekening Bank BCA', 'Gaji bulanan November', '', new Date().toISOString()]);
    txSheet.appendRow(['TX-1002', 'USR-1', 'Pengeluaran', 350000, '2026-11-24', 'Belanja Bulanan', 'Rekening Bank BCA', 'Supermarket', '', new Date().toISOString()]);
    txSheet.appendRow(['TX-1003', 'USR-1', 'Pengeluaran', 45000, '2026-12-23', 'Makanan & Minuman', 'Dompet Tunai', 'Kopi & Kafe', '', new Date().toISOString()]);
  }

  const budgetSheet = ss.getSheetByName('Anggaran');
  if (budgetSheet.getLastRow() === 1) {
    budgetSheet.appendRow(['BG-101', 'USR-1', 'Makanan & Minuman', 2000000, '2026-12', new Date().toISOString()]);
    budgetSheet.appendRow(['BG-102', 'USR-1', 'Belanja & Hiburan', 1500000, '2026-12', new Date().toISOString()]);
    budgetSheet.appendRow(['BG-103', 'USR-1', 'Transportasi & Bensin', 800000, '2026-12', new Date().toISOString()]);
    budgetSheet.appendRow(['BG-104', 'USR-1', 'Tagihan & Utilitas', 700000, '2026-12', new Date().toISOString()]);
  }

  const savingSheet = ss.getSheetByName('Tabungan');
  if (savingSheet.getLastRow() === 1) {
    savingSheet.appendRow(['SV-101', 'USR-1', 'Dana Darurat', 5000000, 10000000, 'Des 2027', 'shield', new Date().toISOString()]);
    savingSheet.appendRow(['SV-102', 'USR-1', 'Laptop Baru Kerja', 2400000, 6000000, 'Mei 2027', 'laptop', new Date().toISOString()]);
    savingSheet.appendRow(['SV-103', 'USR-1', 'Liburan Akhir Tahun', 1000000, 4000000, 'Des 2027', 'palm', new Date().toISOString()]);
  }
}

function sheetToObjects(sheetName) {
  const sheet = getSS().getSheetByName(sheetName);
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return [];
  const headers = data[0];
  return data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const action = (e.parameter.action || 'getAll').toString();
    if (action === 'getAll') {
      return jsonResponse({
        status: 'ok',
        transaksi: sheetToObjects('Transaksi'),
        anggaran: sheetToObjects('Anggaran'),
        tabungan: sheetToObjects('Tabungan')
      });
    }
    if (action === 'getSheet' && e.parameter.sheet) {
      return jsonResponse({
        status: 'ok',
        data: sheetToObjects(e.parameter.sheet)
      });
    }
    return jsonResponse({ status: 'error', message: 'Action tidak dikenali' });
  } catch (err) {
    return jsonResponse({ status: 'error', message: err.toString() });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action || '';
    const ss = getSS();

    if (action === 'register') {
      const sheet = ss.getSheetByName('Users');
      const users = sheetToObjects('Users');
      if (users.some(u => u.email === body.email)) {
        return jsonResponse({ status: 'error', message: 'Email sudah terdaftar' });
      }
      const id = 'USR-' + Date.now();
      sheet.appendRow([id, body.nama, body.email, body.telepon || '', body.password, new Date().toISOString()]);
      return jsonResponse({ status: 'ok', user: { id, nama: body.nama, email: body.email, telepon: body.telepon || '' } });
    }

    if (action === 'login') {
      const users = sheetToObjects('Users');
      const user = users.find(u => (u.email === body.identifier || String(u.telepon) === String(body.identifier)) && String(u.password) === String(body.password));
      if (!user) {
        return jsonResponse({ status: 'error', message: 'Email/HP atau kata sandi salah' });
      }
      return jsonResponse({ status: 'ok', user: { id: user.id, nama: user.nama, email: user.email, telepon: user.telepon } });
    }

    if (action === 'addTransaksi') {
      const sheet = ss.getSheetByName('Transaksi');
      const id = 'TX-' + Date.now();
      const row = [
        id,
        body.user_id || 'USR-1',
        body.tipe,
        Number(body.nominal),
        body.tanggal,
        body.kategori,
        body.akun,
        body.catatan || '',
        body.lampiran || '',
        new Date().toISOString()
      ];
      sheet.appendRow(row);
      return jsonResponse({ status: 'ok', id });
    }

    if (action === 'addAnggaran') {
      const sheet = ss.getSheetByName('Anggaran');
      const id = 'BG-' + Date.now();
      sheet.appendRow([id, body.user_id || 'USR-1', body.kategori, Number(body.batas), body.periode || '2026-12', new Date().toISOString()]);
      return jsonResponse({ status: 'ok', id });
    }

    if (action === 'addTabungan') {
      const sheet = ss.getSheetByName('Tabungan');
      const id = 'SV-' + Date.now();
      sheet.appendRow([id, body.user_id || 'USR-1', body.nama, Number(body.terkumpul || 0), Number(body.target), body.deadline, body.ikon || 'shield', new Date().toISOString()]);
      return jsonResponse({ status: 'ok', id });
    }

    if (action === 'topupTabungan') {
      const sheet = ss.getSheetByName('Tabungan');
      const data = sheet.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]) === String(body.id)) {
          const current = Number(data[i][3] || 0);
          sheet.getRange(i + 1, 4).setValue(current + Number(body.nominal || 0));
          return jsonResponse({ status: 'ok', terkumpul: current + Number(body.nominal || 0) });
        }
      }
      return jsonResponse({ status: 'error', message: 'Target tabungan tidak ditemukan' });
    }

    return jsonResponse({ status: 'error', message: 'Action POST tidak dikenali' });
  } catch (err) {
    return jsonResponse({ status: 'error', message: err.toString() });
  }
}
