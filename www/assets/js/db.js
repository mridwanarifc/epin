/**
 * Adapter Database E-Pin
 * Terhubung ke Google Sheet melalui Google Apps Script Web App URL (di assets/js/config.js)
 * dan otomatis menyimpan cache di localStorage agar tetap jalan offline / saat URL belum diisi.
 */
window.EPIN_DB = (function () {
  const STORAGE_KEY = 'epin_store_v1';

  const DEFAULT_DATA = {
    user: { id: 'USR-1', nama: 'Budi Santoso', email: 'budi.santoso@email.com', telepon: '0812-3456-7890' },
    transaksi: [
      { id: 'TX-1001', tipe: 'Pemasukan', nominal: 6800000, tanggal: '2026-12-01', kategori: 'Gaji Bulanan', akun: 'Rekening Bank BCA', catatan: 'Gaji bulanan Desember' },
      { id: 'TX-1002', tipe: 'Pengeluaran', nominal: 1365000, tanggal: '2026-12-10', kategori: 'Makanan & Minuman', akun: 'Rekening Bank BCA', catatan: 'Makan & kopi bulan ini' },
      { id: 'TX-1003', tipe: 'Pengeluaran', nominal: 845000, tanggal: '2026-12-14', kategori: 'Belanja Bulanan', akun: 'Rekening Bank BCA', catatan: 'Supermarket' },
      { id: 'TX-1004', tipe: 'Pengeluaran', nominal: 585000, tanggal: '2026-12-18', kategori: 'Transportasi', akun: 'E-Wallet', catatan: 'Bensin & ojek online' },
      { id: 'TX-1005', tipe: 'Pengeluaran', nominal: 455000, tanggal: '2026-12-23', kategori: 'Tagihan', akun: 'Rekening Bank BCA', catatan: 'Listrik & internet' }
    ],
    anggaran: [
      { id: 'BG-101', kategori: 'Makanan & Minuman', batas: 2000000, terpakai: 1500000, periode: '2026-12' },
      { id: 'BG-102', kategori: 'Belanja & Hiburan', batas: 1500000, terpakai: 1200000, periode: '2026-12' },
      { id: 'BG-103', kategori: 'Transportasi & Bensin', batas: 800000, terpakai: 350000, periode: '2026-12' },
      { id: 'BG-104', kategori: 'Tagihan & Utilitas', batas: 700000, terpakai: 200000, periode: '2026-12' }
    ],
    tabungan: [
      { id: 'SV-101', nama: 'Dana Darurat', terkumpul: 5000000, target: 10000000, deadline: 'Des 2027', ikon: '🛡️' },
      { id: 'SV-102', nama: 'Laptop Baru Kerja', terkumpul: 2400000, target: 6000000, deadline: 'Mei 2027', ikon: '💻' },
      { id: 'SV-103', nama: 'Liburan Akhir Tahun', terkumpul: 1000000, target: 4000000, deadline: 'Des 2027', ikon: '🌴' }
    ]
  };

  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_DATA));
    return JSON.parse(JSON.stringify(DEFAULT_DATA));
  }

  function saveLocal(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function hasRemote() {
    return Boolean(window.EPIN_CONFIG && window.EPIN_CONFIG.APPS_SCRIPT_URL);
  }

  async function syncFromSheet() {
    if (!hasRemote()) return loadLocal();
    try {
      const res = await fetch(window.EPIN_CONFIG.APPS_SCRIPT_URL + '?action=getAll');
      const json = await res.json();
      if (json.status === 'ok') {
        const current = loadLocal();
        if (Array.isArray(json.transaksi) && json.transaksi.length) current.transaksi = json.transaksi;
        if (Array.isArray(json.anggaran) && json.anggaran.length) current.anggaran = json.anggaran;
        if (Array.isArray(json.tabungan) && json.tabungan.length) current.tabungan = json.tabungan;
        saveLocal(current);
        return current;
      }
    } catch (e) {
      console.warn('Gagal sinkronisasi Google Sheet, memakai data lokal:', e);
    }
    return loadLocal();
  }

  async function postRemote(payload) {
    if (!hasRemote()) return null;
    try {
      const res = await fetch(window.EPIN_CONFIG.APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      return await res.json();
    } catch (e) {
      console.warn('Gagal kirim ke Google Sheet:', e);
      return null;
    }
  }

  return {
    getState: loadLocal,
    saveState: saveLocal,
    hasRemote,
    syncFromSheet,
    postRemote
  };
})();
