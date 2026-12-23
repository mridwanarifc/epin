/**
 * Adapter Database E-Pin v3
 * - Menyimpan semua data (users, transaksi, anggaran, tabungan, settings) secara persisten di localStorage
 * - Terhubung ke Google Sheet jika APPS_SCRIPT_URL diisi (bisa lewat config.js atau menu Pengaturan di aplikasi)
 * - Tidak ada angka dummy/palsu yang di-hardcode: saldo, grafik, dan anggaran dihitung 100% dari data asli pengguna.
 */
window.EPIN_DB = (function () {
  const STORAGE_KEY = 'epin_store_v3';

  const EMPTY_DATA = {
    session: null,
    users: [],
    transaksi: [],
    anggaran: [],
    tabungan: [],
    scriptUrl: ''
  };

  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...EMPTY_DATA, ...parsed };
      }
    } catch (e) {}
    const fresh = JSON.parse(JSON.stringify(EMPTY_DATA));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    return fresh;
  }

  function saveLocal(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getScriptUrl() {
    const state = loadLocal();
    return (state.scriptUrl || (window.EPIN_CONFIG && window.EPIN_CONFIG.APPS_SCRIPT_URL) || '').trim();
  }

  function hasRemote() {
    return Boolean(getScriptUrl());
  }

  async function syncFromSheet() {
    const url = getScriptUrl();
    if (!url) return loadLocal();
    try {
      const res = await fetch(url + '?action=getAll');
      const json = await res.json();
      if (json.status === 'ok') {
        const current = loadLocal();
        if (Array.isArray(json.transaksi)) current.transaksi = json.transaksi.map(t => ({ ...t, nominal: Number(t.nominal) }));
        if (Array.isArray(json.anggaran)) current.anggaran = json.anggaran.map(a => ({ ...a, batas: Number(a.batas) }));
        if (Array.isArray(json.tabungan)) current.tabungan = json.tabungan.map(s => ({ ...s, terkumpul: Number(s.terkumpul), target: Number(s.target) }));
        saveLocal(current);
        return current;
      }
    } catch (e) {
      console.warn('Gagal sinkronisasi Google Sheet:', e);
    }
    return loadLocal();
  }

  async function postRemote(payload) {
    const url = getScriptUrl();
    if (!url) return null;
    try {
      const res = await fetch(url, {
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
    getScriptUrl,
    hasRemote,
    syncFromSheet,
    postRemote
  };
})();
