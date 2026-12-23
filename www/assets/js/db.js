/**
 * Adapter Database E-Pin v7
 * - Data dipisah per akun di localStorage
 * - Semua kiriman ke Google Sheet masuk antrean yang tersimpan, diulang sampai berhasil
 * - Kata sandi lokal disimpan sebagai hash PBKDF2
 */
window.EPIN_DB = (function () {
  const KEY = 'epin_store_v4';
  const OLD_KEY = 'epin_store_v3';
  const DEFAULT_WALLETS = ['Rekening Bank BCA', 'Rekening Bank Mandiri', 'Dompet Tunai', 'E-Wallet (GoPay/OVO/DANA)', 'Tabungan'];
  const KINDS = {
    transaksi: { add: 'addTransaksi', del: 'deleteTransaksi' },
    anggaran: { add: 'addAnggaran', del: 'deleteAnggaran' },
    tabungan: { add: 'addTabungan', del: 'deleteTabungan' }
  };
  const CATEGORY_ALIAS = { 'Transportasi & Bensin': 'Transportasi', 'Tagihan': 'Tagihan & Utilitas', 'Belanja & Hiburan': 'Hiburan' };

  let root = { session: null, users: [], data: {}, sheetOwner: '' };
  let listener = () => {};
  let chain = Promise.resolve();

  const scriptUrl = () => ((window.EPIN_CONFIG && window.EPIN_CONFIG.APPS_SCRIPT_URL) || '').trim();
  const emptyData = () => ({ transaksi: [], anggaran: [], tabungan: [], tagihan: [], wallets: [...DEFAULT_WALLETS], queue: [], synced: false });
  const save = () => localStorage.setItem(KEY, JSON.stringify(root));
  const currentKey = () => (root.session ? String(root.session.email).toLowerCase() : '');

  function dataFor(key) {
    if (!root.data[key]) root.data[key] = emptyData();
    return root.data[key];
  }

  const category = c => CATEGORY_ALIAS[c] || c;

  // Google Sheet dapat mengembalikan sel tanggal sebagai ISO UTC
  function localDate(v) {
    const s = String(v || '');
    if (!s.includes('T')) return s.slice(0, 10);
    const d = new Date(s);
    if (isNaN(d)) return s.slice(0, 10);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  const normalize = {
    transaksi: t => ({ ...t, nominal: Number(t.nominal) || 0, tanggal: localDate(t.tanggal), kategori: category(t.kategori) }),
    anggaran: a => ({ ...a, batas: Number(a.batas) || 0, kategori: category(a.kategori) }),
    tabungan: s => ({ ...s, terkumpul: Number(s.terkumpul) || 0, target: Number(s.target) || 0 })
  };

  async function hashPassword(password, salt) {
    const enc = new TextEncoder();
    const saltHex = salt || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(saltHex), iterations: 100000 }, key, 256);
    return { salt: saltHex, hash: Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('') };
  }

  async function init() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { root = { ...root, ...JSON.parse(raw) }; return; }
      const oldRaw = localStorage.getItem(OLD_KEY);
      if (!oldRaw) return;
      const old = JSON.parse(oldRaw);
      for (const u of old.users || []) {
        const { password, ...rest } = u;
        root.users.push({ ...rest, ...(await hashPassword(String(password || ''))), remotePending: true });
      }
      root.session = old.session || null;
      const owner = String((old.session && old.session.email) || (root.users[0] && root.users[0].email) || '_legacy').toLowerCase();
      const d = dataFor(owner);
      for (const k of Object.keys(KINDS)) d[k] = (old[k] || []).map(normalize[k]);
      if (Array.isArray(old.wallets) && old.wallets.length) d.wallets = old.wallets;
      if (owner !== '_legacy') root.sheetOwner = owner;
      save();
      localStorage.removeItem(OLD_KEY); // berisi kata sandi teks biasa
    } catch (e) {
      console.warn('Gagal memuat data:', e);
    }
  }

  function setSession(user) {
    root.session = user ? { id: user.id, nama: user.nama || user.email, email: String(user.email).toLowerCase(), telepon: user.telepon || '' } : null;
    if (user) {
      const key = currentKey();
      if (root.data._legacy) { root.data[key] = root.data._legacy; delete root.data._legacy; }
      if (!root.sheetOwner) root.sheetOwner = key;
    }
    save();
  }

  // Satu Google Sheet = satu akun, agar data akun lain di HP ini tidak tercampur
  const canSync = () => Boolean(scriptUrl() && root.session && root.sheetOwner === currentKey());

  async function api(payload) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = payload
        ? await fetch(scriptUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctrl.signal })
        : await fetch(scriptUrl() + '?action=getAll', { signal: ctrl.signal });
      return await res.json();
    } catch (e) {
      console.warn('Google Sheet tidak terjangkau:', e);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function send(op) {
    if (op.type === 'topup') {
      const r = await api({ action: 'topupTabungan', id: op.id, nominal: op.nominal });
      return Boolean(r && r.status === 'ok');
    }
    const k = KINDS[op.kind];
    // Ubah = hapus + tambah. Operasi tetap di antrean sampai "tambah" berhasil.
    // Kiriman ulang juga menghapus dulu supaya tidak dobel.
    const mustDelete = op.type === 'delete' || op.replace || op.tried;
    op.tried = true;
    save();
    if (mustDelete) {
      const r = await api({ action: k.del, id: op.id });
      if (!r) return false;
      if (op.type === 'delete') return true;
    }
    const r = await api({ action: k.add, ...op.item });
    return Boolean(r && r.status === 'ok');
  }

  async function drain(key) {
    const d = dataFor(key);
    while (d.queue.length) {
      const op = d.queue[0];
      if (!(await send(op))) return false;
      const i = d.queue.indexOf(op);
      if (i !== -1) d.queue.splice(i, 1);
      save();
      listener();
    }
    return true;
  }

  const locked = fn => (chain = chain.then(fn, fn));

  function flush() {
    if (!canSync()) return Promise.resolve(true);
    const key = currentKey();
    return locked(() => drain(key)).then(ok => { listener(); return ok; });
  }

  function enqueue(op) {
    if (!canSync()) return;
    const d = dataFor(currentKey());
    if (op.type !== 'topup') {
      const older = d.queue.filter(o => o.kind === op.kind && o.id === op.id);
      if (op.type === 'upsert') op.replace = op.replace || older.some(o => o.replace || o.tried);
      d.queue = d.queue.filter(o => !older.includes(o));
    }
    d.queue.push(op);
    save();
    flush();
  }

  const upsert = (kind, item, replace) => enqueue({ type: 'upsert', kind, id: String(item.id), item: { ...item }, replace: Boolean(replace) });
  const remove = (kind, id) => enqueue({ type: 'delete', kind, id: String(id) });
  const topup = (id, nominal) => enqueue({ type: 'topup', kind: 'topup', id: String(id), nominal });

  function sync() {
    if (!canSync()) return Promise.resolve({ ok: false, reason: 'local' });
    const key = currentKey();
    return locked(async () => {
      const d = dataFor(key);
      if (!(await drain(key))) return { ok: false, reason: 'offline' };
      const json = await api();
      if (!json || json.status !== 'ok' || !Array.isArray(json.transaksi)) return { ok: false, reason: 'offline' };
      for (const kind of Object.keys(KINDS)) {
        if (!Array.isArray(json[kind])) continue;
        const remote = json[kind].map(normalize[kind]);
        const ids = new Set(remote.map(x => String(x.id)));
        // Sinkron pertama: data yang hanya ada di HP diunggah, bukan ditimpa
        if (!d.synced) {
          d[kind].filter(x => !ids.has(String(x.id))).forEach(item => {
            d.queue.push({ type: 'upsert', kind, id: String(item.id), item: { ...item } });
          });
        }
        let merged = remote;
        d.queue.filter(o => o.kind === kind).forEach(o => {
          merged = merged.filter(x => String(x.id) !== o.id);
          if (o.type === 'upsert') merged.push(o.item);
        });
        d[kind] = merged;
      }
      d.transaksi.forEach(t => {
        [t.akun, t.akun_tujuan].forEach(w => { if (w && !d.wallets.includes(w)) d.wallets.push(w); });
      });
      d.synced = true;
      save();
      const ok = await drain(key);
      return { ok, reason: ok ? '' : 'offline' };
    }).then(r => { listener(); return r; });
  }

  return {
    DEFAULT_WALLETS, init, save, setSession, hashPassword, canSync, api, upsert, remove, topup, flush, sync,
    hasRemote: () => Boolean(scriptUrl()),
    get session() { return root.session; },
    get users() { return root.users; },
    data: () => dataFor(currentKey() || '_guest'),
    onChange: fn => { listener = fn; }
  };
})();
