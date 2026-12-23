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
  const KINDS = ['transaksi', 'anggaran', 'tabungan', 'tagihan', 'rutin'];
  const CATEGORY_ALIAS = { 'Transportasi & Bensin': 'Transportasi', 'Tagihan': 'Tagihan & Utilitas', 'Belanja & Hiburan': 'Hiburan' };

  let root = { session: null, users: [], data: {} };
  let listener = () => {};
  let chain = Promise.resolve();

  const scriptUrl = () => ((window.EPIN_CONFIG && window.EPIN_CONFIG.APPS_SCRIPT_URL) || '').trim();
  const emptyData = () => ({ transaksi: [], anggaran: [], tabungan: [], tagihan: [], rutin: [], wallets: [...DEFAULT_WALLETS], queue: [], synced: false });
  const save = () => localStorage.setItem(KEY, JSON.stringify(root));
  const currentKey = () => (root.session ? String(root.session.email).toLowerCase() : '');

  function dataFor(key) {
    if (!root.data[key]) root.data[key] = emptyData();
    if (!root.data[key].rutin) root.data[key].rutin = [];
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
    tabungan: s => ({ ...s, terkumpul: Number(s.terkumpul) || 0, target: Number(s.target) || 0 }),
    tagihan: b => ({ ...b, nominal: Number(b.nominal) || 0, hari: Number(b.hari) || 1 }),
    rutin: r => ({ ...r, nominal: Number(r.nominal) || 0, hari: Number(r.hari) || 1, terakhir: localDate(r.terakhir).slice(0, 7) })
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
      for (const k of KINDS) d[k] = (old[k] || []).map(normalize[k]);
      if (Array.isArray(old.wallets) && old.wallets.length) d.wallets = old.wallets;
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
    }
    save();
  }

  const account = () => root.users.find(u => String(u.email).toLowerCase() === currentKey());
  const token = () => (account() && account().token) || '';
  const canSync = () => Boolean(scriptUrl() && token());

  // Data dari versi sebelumnya: sinkron ulang penuh, operasi lama yang tak dikenal server dibuang
  function upgrade(d) {
    if (d.v === 2) return;
    d.v = 2;
    d.synced = false;
    d.queue = d.queue.filter(o => o.type === 'upsert' || o.type === 'delete');
    d.tagihan.forEach(item => d.queue.push({ type: 'upsert', kind: 'tagihan', id: String(item.id), item: { ...item } }));
  }

  async function api(payload) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 90000);
    try {
      const res = await fetch(scriptUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctrl.signal });
      const json = await res.json();
      // Backend lama tidak mengirim api:3; jangan kirim atau timpa data apa pun
      return json && json.api === 3 ? json : { status: 'error', code: 'oldBackend' };
    } catch (e) {
      console.warn('Google Sheet tidak terjangkau:', e);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  let lastError = '';

  async function drain(key, auth) {
    const d = dataFor(key);
    while (d.queue.length) {
      const ops = d.queue.slice(0, 10);
      const r = await api({ action: 'batch', token: auth, ops: ops.map(o => ({ type: o.type, kind: o.kind, id: o.id, item: o.item })) });
      if (!r || r.status !== 'ok') {
        lastError = !r ? 'offline' : r.code || 'server';
        return false;
      }
      // Operasi yang diganti selagi dikirim adalah objek baru, jadi tetap ada di antrean
      d.queue = d.queue.filter(o => !ops.includes(o));
      save();
      listener();
    }
    return true;
  }

  const locked = fn => (chain = chain.then(fn, fn));

  function flush() {
    if (!canSync()) return Promise.resolve(true);
    const key = currentKey(), auth = token();
    return locked(() => drain(key, auth)).then(ok => { listener(); return ok; });
  }

  // Antrean tetap disimpan walau belum tersambung, dikirim setelah login ke server
  function enqueue(op) {
    if (!root.session) return;
    if (!op.id) return;
    const d = dataFor(currentKey());
    d.queue = d.queue.filter(o => !(o.kind === op.kind && o.id === op.id));
    d.queue.push(op);
    save();
    flush();
  }

  const upsert = (kind, item) => enqueue({ type: 'upsert', kind, id: String(item.id), item: { ...item } });
  const remove = (kind, id) => enqueue({ type: 'delete', kind, id: String(id) });
  const saveWallets = () => enqueue({ type: 'upsert', kind: 'wallets', id: 'wallets', item: [...dataFor(currentKey()).wallets] });

  function sync() {
    if (!canSync()) return Promise.resolve({ ok: false, reason: 'local' });
    const key = currentKey(), auth = token();
    return locked(async () => {
      const d = dataFor(key);
      upgrade(d);
      const failed = () => ({ ok: false, reason: lastError });
      // Sinkron pertama: unduh dulu, baru kirim
      if (d.synced && !(await drain(key, auth))) return failed();
      const json = await api({ action: 'getAll', token: auth });
      if (!json || json.status !== 'ok') { lastError = !json ? 'offline' : json.code || 'server'; return failed(); }
      for (const kind of KINDS) {
        const remote = (json[kind] || []).map(normalize[kind]);
        const byId = new Map(remote.map(x => [String(x.id), x]));
        if (!d.synced) {
          d[kind].forEach(local => {
            if (!local.id) return;
            const match = byId.get(String(local.id));
            // Backend lama tidak menyimpan dompet tujuan; pulihkan dari HP
            const repair = match && kind === 'transaksi' && !match.akun_tujuan && local.akun_tujuan;
            if (repair) match.akun_tujuan = local.akun_tujuan;
            if (!match || repair) d.queue.push({ type: 'upsert', kind, id: String(local.id), item: { ...(match || local) } });
          });
        }
        let merged = remote;
        d.queue.filter(o => o.kind === kind).forEach(o => {
          merged = merged.filter(x => String(x.id) !== o.id);
          if (o.type === 'upsert') merged.push(o.item);
        });
        d[kind] = merged;
      }
      const pendingWallets = d.queue.some(o => o.kind === 'wallets');
      const before = JSON.stringify(json.wallets);
      if (Array.isArray(json.wallets) && !pendingWallets) {
        // Daftar di server yang berlaku. Dompet bawaan yang sudah dihapus tidak dihidupkan lagi.
        const custom = d.synced ? [] : d.wallets.filter(w => !DEFAULT_WALLETS.includes(w));
        d.wallets = [...new Set([...json.wallets, ...custom, 'Tabungan'])];
      }
      // Dompet yang masih dipakai data tetap harus ada
      [...d.transaksi, ...d.rutin, ...d.tagihan].forEach(t => {
        [t.akun, t.akun_tujuan].forEach(w => { if (w && !d.wallets.includes(w)) d.wallets.push(w); });
      });
      if (!pendingWallets && JSON.stringify(d.wallets) !== before) {
        d.queue.push({ type: 'upsert', kind: 'wallets', id: 'wallets', item: [...d.wallets] });
      }
      d.synced = true;
      lastError = '';
      save();
      return (await drain(key, auth)) ? { ok: true } : failed();
    }).then(r => { listener(); return r; });
  }

  async function setCredentials(user, password, newToken) {
    Object.assign(user, await hashPassword(password), { token: newToken, remotePending: false });
    save();
  }

  // Pulihkan cadangan: digabung berdasarkan ID, tidak menghapus apa pun
  function restore(backup) {
    let count = 0;
    const d = dataFor(currentKey());
    for (const kind of KINDS) {
      (Array.isArray(backup[kind]) ? backup[kind] : []).forEach(raw => {
        if (!raw || !raw.id) return;
        const item = normalize[kind](raw);
        d[kind] = d[kind].filter(x => String(x.id) !== String(item.id)).concat(item);
        d.queue = d.queue.filter(o => !(o.kind === kind && o.id === String(item.id)));
        d.queue.push({ type: 'upsert', kind, id: String(item.id), item: { ...item } });
        count++;
      });
    }
    const names = (Array.isArray(backup.wallets) ? backup.wallets : []).filter(w => typeof w === 'string');
    d.wallets = [...new Set([...d.wallets, ...names])];
    save();
    saveWallets();
    return count;
  }

  return {
    setCredentials, restore, account,
    get lastError() { return lastError; },
    DEFAULT_WALLETS, init, save, setSession, hashPassword, canSync, api, upsert, remove, saveWallets, flush, sync,
    hasRemote: () => Boolean(scriptUrl()),
    get session() { return root.session; },
    get users() { return root.users; },
    data: () => dataFor(currentKey() || '_guest'),
    onChange: fn => { listener = fn; }
  };
})();
