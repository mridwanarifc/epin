(function () {
  const DB = window.EPIN_DB;
  const $ = id => document.getElementById(id);
  let currentTxType = 'Pemasukan';
  let currentAnalysisTab = 'Pengeluaran';
  let selectedExportFormat = 'csv';
  const busy = new Set();

  const INCOME_CATEGORIES = ['Gaji Bulanan', 'Bonus', 'Usaha / Bisnis', 'Lainnya'];
  const EXPENSE_CATEGORIES = ['Makanan & Minuman', 'Belanja Bulanan', 'Hiburan', 'Transportasi', 'Tagihan & Utilitas', 'Tagihan KPR', 'Tagihan CC', 'Kesehatan', 'Pendidikan', 'Lainnya'];
  const ICONS = {
    'Makanan & Minuman': '🍽️', 'Belanja Bulanan': '🛒', 'Hiburan': '🛍️', 'Transportasi': '🚗', 'Tagihan & Utilitas': '💡',
    'Tagihan KPR': '🏠', 'Tagihan CC': '💳', 'Kesehatan': '💊', 'Pendidikan': '📚', 'Gaji Bulanan': '💰', 'Bonus': '🎁',
    'Usaha / Bisnis': '💼', 'Lainnya': '📌', 'Transfer': '🔁'
  };

  const data = () => DB.data();
  const nativeApp = () => Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const formatRp = n => 'Rp ' + Math.round(Number(n || 0)).toLocaleString('id-ID');
  const icon = c => ICONS[c] || '💳';
  const parseMoney = id => Number($(id).value.replace(/\D/g, ''));
  const setMoney = (id, n) => { $(id).value = n ? Math.round(n).toLocaleString('id-ID') : ''; };
  const newId = prefix => `${prefix}-${Date.now()}`;
  const sum = list => list.reduce((s, t) => s + Number(t.nominal || 0), 0);
  const options = (list, selected) => list.map(v => `<option value="${esc(v)}"${v === selected ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const actionBtn = (action, id, label, title) => `<button type="button" class="del-btn" data-action="${action}" data-id="${esc(id)}" title="${title}">${label}</button>`;

  // Tanggal lokal (toISOString() memakai UTC sehingga bergeser sehari di Indonesia)
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => ymd(new Date());
  const currentMonth = () => today().slice(0, 7);
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const monthLabel = ym => `${MONTHS[Number(ym.slice(5, 7)) - 1] || ''} ${ym.slice(0, 4)}`;
  const sorted = list => [...list].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)) || String(b.id).localeCompare(String(a.id)));

  let toastTimer;
  function showToast(msg) {
    $('toast').textContent = msg;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3000);
  }

  // Cegah data dobel akibat tombol ditekan dua kali
  async function once(name, fn) {
    if (busy.has(name)) return;
    busy.add(name);
    try { await fn(); } finally { busy.delete(name); }
  }

  /* ---------- Dompet ---------- */
  function walletBalances() {
    const bal = {};
    data().wallets.forEach(w => { bal[w] = 0; });
    data().transaksi.forEach(t => {
      const n = Number(t.nominal || 0);
      if (t.tipe === 'Pemasukan') bal[t.akun] = (bal[t.akun] || 0) + n;
      else bal[t.akun] = (bal[t.akun] || 0) - n;
      if (t.tipe === 'Transfer') bal[t.akun_tujuan] = (bal[t.akun_tujuan] || 0) + n;
    });
    return bal;
  }

  const walletRow = (name, value, extra) => `
    <div class="tx-item">
      <div class="tx-left"><div class="tx-icon">👛</div><div><div class="tx-title">${esc(name)}</div></div></div>
      <div class="tx-amount ${value < 0 ? 'expense' : ''}">${value < 0 ? '-' : ''}${formatRp(Math.abs(value))}</div>${extra || ''}
    </div>`;

  function renderWalletManager() {
    const bal = walletBalances();
    $('walletList').innerHTML = data().wallets.map(w => walletRow(w, bal[w], w === 'Tabungan' ? '' :
      actionBtn('renameWallet', w, '✏️', 'Ubah nama') + actionBtn('deleteWallet', w, '🗑', 'Hapus'))).join('');
  }

  function walletNameTaken(name) {
    return data().wallets.some(w => w.toLowerCase() === name.toLowerCase());
  }

  window.addWallet = function (e) {
    e.preventDefault();
    const name = $('newWalletName').value.trim();
    if (!name) return;
    if (walletNameTaken(name)) return showToast('Nama dompet sudah ada');
    data().wallets.push(name);
    DB.save();
    DB.saveWallets();
    $('newWalletName').value = '';
    refresh();
    showToast(`Dompet "${name}" ditambahkan`);
  };

  function renameWallet(old) {
    const name = (prompt('Nama dompet baru:', old) || '').trim();
    if (!name || name === old) return;
    if (name.toLowerCase() !== old.toLowerCase() && walletNameTaken(name)) return showToast('Nama dompet sudah ada');
    const d = data();
    d.wallets[d.wallets.indexOf(old)] = name;
    d.transaksi.forEach(t => {
      if (t.akun !== old && t.akun_tujuan !== old) return;
      if (t.akun === old) t.akun = name;
      if (t.akun_tujuan === old) t.akun_tujuan = name;
      DB.upsert('transaksi', t);
    });
    d.tagihan.forEach(b => { if (b.akun === old) { b.akun = name; DB.upsert('tagihan', b); } });
    d.rutin.forEach(r => {
      if (r.akun !== old && r.akun_tujuan !== old) return;
      if (r.akun === old) r.akun = name;
      if (r.akun_tujuan === old) r.akun_tujuan = name;
      DB.upsert('rutin', r);
    });
    DB.save();
    DB.saveWallets();
    refresh();
  }

  function deleteWallet(name) {
    const d = data();
    if (d.transaksi.some(t => t.akun === name || t.akun_tujuan === name)) {
      return showToast('Dompet masih punya transaksi. Ubah namanya, atau hapus transaksinya dulu.');
    }
    if ([...d.tagihan, ...d.rutin].some(x => x.akun === name || x.akun_tujuan === name)) {
      return showToast('Dompet masih dipakai tagihan atau transaksi rutin');
    }
    if (!confirm(`Hapus dompet "${name}"?`)) return;
    d.wallets = d.wallets.filter(w => w !== name);
    DB.save();
    DB.saveWallets();
    refresh();
  }

  /* ---------- Navigasi ---------- */
  const renderers = {
    dashboard: renderDashboard, analisis: renderAnalisis, anggaran: renderAnggaran,
    tabungan: renderTabungan, riwayat: renderRiwayat, tagihan: renderTagihan
  };
  const activeScreen = () => document.querySelector('.screen.active').id.replace('screen-', '');

  function refresh() {
    const id = activeScreen();
    if (renderers[id]) renderers[id]();
    if ($('modalWallets').classList.contains('open')) renderWalletManager();
    if (id === 'catat') populateWalletOptions($('txAkun').value, $('txAkunTujuan').value);
    renderSyncStatus();
  }

  window.navigate = function (screenId, keepEditState) {
    if (!['login', 'register'].includes(screenId) && !DB.session) screenId = 'login';
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    $('screen-' + screenId).classList.add('active');
    $('bottomNav').classList.toggle('visible', !['login', 'register'].includes(screenId));
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.nav === screenId));
    if (screenId === 'catat' && !keepEditState) resetCatatForm();
    if (screenId === 'riwayat') initFilters();
    if (screenId === 'ekspor') initExportDates();
    if (renderers[screenId]) renderers[screenId]();
    window.scrollTo(0, 0);
  };

  window.openModal = function (id) {
    if (id === 'modalPassword' && !DB.canSync()) return showToast(SYNC_ERRORS.local);
    if (id === 'modalReset') $('resetEmail').value = $('loginIdentifier').value.includes('@') ? $('loginIdentifier').value : '';
    if (id === 'modalWallets') renderWalletManager();
    $(id).classList.add('open');
    if (id === 'modalSettings') renderSyncStatus();
  };
  window.closeModal = id => $(id).classList.remove('open');

  /* ---------- Akun & sinkron ---------- */
  const SYNC_ERRORS = {
    offline: 'Tidak ada koneksi. Data aman di HP dan akan dikirim ulang.',
    auth: 'Sesi berakhir. Silakan masuk lagi.',
    oldBackend: 'Server belum diperbarui (Code.gs).',
    server: 'Server sedang bermasalah. Akan dicoba lagi.',
    local: 'Belum tersambung. Keluar lalu masuk lagi saat online.'
  };

  let syncing = false, lastNotice = '';
  async function syncNow() {
    if (syncing || !DB.session || !DB.canSync()) return renderSyncStatus();
    syncing = true;
    try {
      const r = await DB.sync();
      if (!r.ok && r.reason === 'auth') {
        window.handleLogout();
        return showToast(SYNC_ERRORS.auth);
      }
      if (r.ok || (r.reason === 'offline' && data().synced)) runRecurring();
      else if (r.reason !== lastNotice) showToast(SYNC_ERRORS[r.reason] || SYNC_ERRORS.server);
      lastNotice = r.ok ? '' : r.reason;
      if (DB.session) { refresh(); scheduleReminders(data().tagihan.length > 0); }
    } finally {
      syncing = false;
    }
  }

  function renderSyncStatus() {
    if (!DB.session) return;
    const pending = data().queue.length;
    const problem = !DB.canSync() ? 'Belum tersambung ke server. Perubahan hanya ada di HP ini. Ketuk untuk masuk lagi.'
      : pending && DB.lastError ? `${pending} perubahan belum terkirim. ${SYNC_ERRORS[DB.lastError] || SYNC_ERRORS.server} Ketuk untuk coba lagi.` : '';
    $('dashSync').style.display = problem ? '' : 'none';
    $('dashSync').textContent = problem ? '⚠️ ' + problem : '';
    $('syncStatus').textContent = !DB.canSync() ? SYNC_ERRORS.local
      : pending ? `Sinkron otomatis: ${pending} perubahan menunggu dikirim.` : 'Sinkron otomatis aktif. Semua perubahan sudah terkirim.';
  }

  window.handleRegister = function (e) {
    e.preventDefault();
    once('auth', async () => {
      const nama = $('regNama').value.trim();
      const email = $('regEmail').value.trim().toLowerCase();
      const telepon = $('regTelepon').value.trim();
      const pass = $('regPassword').value;
      if (!nama || !email || !pass) return showToast('Lengkapi semua field wajib');
      if (pass.length < 6) return showToast('Kata sandi minimal 6 karakter');
      if (pass !== $('regConfirm').value) return showToast('Konfirmasi kata sandi tidak cocok');
      if (DB.users.some(u => u.email === email)) return showToast('Email sudah terdaftar, silakan masuk');

      showToast('Mendaftarkan akun...');
      const r = await DB.api({ action: 'register', nama, email, telepon, password: pass });
      if (r && r.code === 'exists') return showToast('Email sudah terdaftar, silakan masuk');
      if (r && r.code === 'phone') return showToast('Nomor HP sudah dipakai akun lain');
      const online = Boolean(r && r.status === 'ok');
      const user = {
        id: online ? r.user.id : newId('USR'), nama, email, telepon, ...(await DB.hashPassword(pass)),
        token: online ? r.token : '', remotePending: !online
      };
      DB.users.push(user);
      DB.setSession(user);
      e.target.reset();
      navigate('dashboard');
      if (online) await syncNow();
      else showToast('Akun dibuat di HP. Masuk lagi saat online untuk menyambungkan.');
    });
  };

  window.handleLogin = function (e) {
    e.preventDefault();
    once('auth', async () => {
      const identifier = $('loginIdentifier').value.trim().toLowerCase();
      const password = $('loginPassword').value;
      if (!identifier || !password) return showToast('Isi email/HP dan kata sandi');
      showToast('Memeriksa akun...');

      let user = DB.users.find(u => u.email === identifier || (u.telepon && u.telepon === identifier));
      const localOk = Boolean(user) && (await DB.hashPassword(password, user.salt)).hash === user.hash;

      let r = await DB.api({ action: 'login', identifier, password });
      // Akun yang baru ada di HP: daftarkan ke server
      if (r && r.code === 'auth' && localOk && user.remotePending) {
        r = await DB.api({ action: 'register', nama: user.nama, email: user.email, telepon: user.telepon, password });
      }

      if (r && r.status === 'ok') {
        const email = String(r.user.email).toLowerCase();
        user = DB.users.find(u => u.email === email);
        if (!user) { user = { email }; DB.users.push(user); }
        Object.assign(user, { id: r.user.id, nama: r.user.nama, telepon: String(r.user.telepon || ''), token: r.token, remotePending: false }, await DB.hashPassword(password));
      } else if (!localOk || (r && r.code === 'limit') || (r && r.code === 'auth' && !user.remotePending)) {
        return showToast(!r ? 'Tidak ada koneksi dan akun tidak cocok di HP ini'
          : r.code === 'oldBackend' ? SYNC_ERRORS.oldBackend
          : r.code === 'limit' ? 'Terlalu banyak percobaan. Coba lagi 10 menit lagi.'
          : 'Akun belum terdaftar atau kata sandi salah');
      }

      DB.setSession(user);
      $('loginPassword').value = '';
      navigate('dashboard');
      showToast('Selamat datang, ' + user.nama);
      await syncNow();
    });
  };

  window.handleLogout = function () {
    cancelReminders();
    DB.setSession(null);
    closeModal('modalSettings');
    navigate('login');
  };

  /* ---------- Daftar transaksi ---------- */
  function txRow(tx) {
    const transfer = tx.tipe === 'Transfer';
    const cls = tx.tipe === 'Pemasukan' ? 'income' : transfer ? 'transfer' : 'expense';
    const prefix = tx.tipe === 'Pemasukan' ? '+' : transfer ? '⇄ ' : '-';
    const sub = transfer ? `${tx.akun} → ${tx.akun_tujuan || ''}` : `${tx.kategori} • ${tx.akun}`;
    return `
      <div class="tx-item">
        <div class="tx-left">
          <div class="tx-icon">${transfer ? '🔁' : icon(tx.kategori)}</div>
          <div><div class="tx-title">${esc(tx.catatan || tx.kategori)}</div><div class="tx-sub">${esc(sub)}</div></div>
        </div>
        <div style="display:flex;align-items:center;gap:4px;">
          <div><div class="tx-amount ${cls}">${prefix}${formatRp(tx.nominal)}</div><div class="tx-sub" style="text-align:right">${esc(tx.tanggal)}</div></div>
          ${actionBtn('editTx', tx.id, '✏️', 'Ubah')}${actionBtn('deleteTx', tx.id, '🗑', 'Hapus')}
        </div>
      </div>`;
  }
  const txList = (list, empty) => list.length ? sorted(list).map(txRow).join('') : `<div class="empty-state">${empty}</div>`;

  function renderDashboard() {
    const user = DB.session;
    if (!user) return;
    $('dashUserName').textContent = user.nama;
    $('dashAvatar').textContent = String(user.nama).split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase() || 'EP';
    const tx = data().transaksi;
    const totalIn = sum(tx.filter(t => t.tipe === 'Pemasukan'));
    const totalOut = sum(tx.filter(t => t.tipe === 'Pengeluaran'));
    $('dashSaldo').textContent = formatRp(totalIn - totalOut);
    $('dashPemasukan').textContent = formatRp(totalIn);
    $('dashPengeluaran').textContent = formatRp(totalOut);
    const bal = walletBalances();
    $('dashWallets').innerHTML = Object.keys(bal).map(w => walletRow(w, bal[w])).join('');

    const due = data().tagihan.filter(b => !billPaid(b) && billDaysLeft(b) <= 7);
    $('dashBills').innerHTML = due.length ? `<div class="card" data-action="openBills" data-id="" style="border-color:var(--accent-orange);cursor:pointer;">
      <div class="card-title">🔔 Tagihan perlu dibayar</div>
      ${due.map(b => `<div class="tx-sub" style="margin-top:6px;">${esc(b.nama)} — ${formatRp(b.nominal)} (${dueText(b)})</div>`).join('')}</div>` : '';

    renderDonut('dashDonut', 'dashLegend', tx.filter(t => String(t.tanggal).startsWith(currentMonth())), 'Pengeluaran');
    $('dashRecentTx').innerHTML = txList(sorted(tx).slice(0, 8), 'Belum ada transaksi.<br/>Tekan tombol <strong>+</strong> di bawah untuk mulai mencatat.');
  }

  function initFilters() {
    const keep = (id, label, list) => {
      const prev = $(id).value;
      $(id).innerHTML = `<option value="">${label}</option>` + options(list, prev);
    };
    keep('histWallet', 'Semua dompet', data().wallets);
    keep('histCategory', 'Semua kategori', [...new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES])]);
  }

  function renderRiwayat() {
    const q = $('histSearch').value.trim().toLowerCase();
    const type = $('histType').value, wallet = $('histWallet').value, cat = $('histCategory').value;
    const list = data().transaksi.filter(t =>
      (!type || t.tipe === type) && (!cat || t.kategori === cat) &&
      (!wallet || t.akun === wallet || t.akun_tujuan === wallet) &&
      (!q || [t.catatan, t.kategori, t.akun, t.akun_tujuan].join(' ').toLowerCase().includes(q)));
    $('histList').innerHTML = txList(list, 'Tidak ada transaksi yang cocok.');
  }
  window.renderRiwayat = renderRiwayat;

  function renderDonut(donutId, legendId, list, tipe) {
    const totals = {};
    list.filter(t => t.tipe === tipe).forEach(t => {
      const k = tipe === 'Transfer' ? `${t.akun} → ${t.akun_tujuan}` : (t.kategori || 'Lainnya');
      totals[k] = (totals[k] || 0) + Number(t.nominal);
    });
    const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, e) => s + e[1], 0);
    if (!total) {
      $(donutId).style.background = '#E2E8F0';
      $(legendId).innerHTML = `<div class="tx-sub">Belum ada ${tipe.toLowerCase()} pada periode ini</div>`;
      return;
    }
    const colors = ['#0F9D76', '#F28C38', '#3B82F6', '#8B5CF6', '#EF4444'];
    const top = entries.slice(0, 4);
    const rest = entries.slice(4).reduce((s, e) => s + e[1], 0);
    if (rest) top.push(['Kategori lain', rest]);
    let deg = 0;
    $(donutId).style.background = `conic-gradient(${top.map(([, v], i) => {
      const next = deg + (v / total) * 100;
      const stop = `${colors[i]} ${deg}% ${next}%`;
      deg = next;
      return stop;
    }).join(', ')})`;
    $(legendId).innerHTML = top.map(([c, v], i) => `
      <div class="legend-item"><span><i class="legend-dot" style="background:${colors[i]}"></i>${esc(c)}</span><strong>${Math.round((v / total) * 100)}%</strong></div>`).join('');
  }

  window.setAnalysisTab = function (tipe, btn) {
    currentAnalysisTab = tipe;
    document.querySelectorAll('#analysisTabs .tab-btn').forEach(b => b.classList.toggle('active', b === btn));
    renderAnalisis();
  };

  function renderAnalisis() {
    if (!$('analysisMonthPicker').value) $('analysisMonthPicker').value = currentMonth();
    const ym = $('analysisMonthPicker').value;
    const year = ym.slice(0, 4);
    const monthTx = data().transaksi.filter(t => String(t.tanggal).startsWith(ym));
    renderDonut('analysisDonut', 'analysisLegend', monthTx, currentAnalysisTab);

    const inOf = Array(12).fill(0), outOf = Array(12).fill(0);
    data().transaksi.filter(t => String(t.tanggal).startsWith(year + '-')).forEach(t => {
      const m = Number(t.tanggal.slice(5, 7)) - 1;
      if (t.tipe === 'Pemasukan') inOf[m] += Number(t.nominal);
      if (t.tipe === 'Pengeluaran') outOf[m] += Number(t.nominal);
    });
    const max = Math.max(1, ...inOf, ...outOf);
    const h = v => (v > 0 ? Math.max(6, Math.round((v / max) * 88)) : 2);
    $('analysisBarChart').innerHTML = MONTHS.map((m, i) => `
      <div class="bar-col" title="${m} ${year} — Masuk: ${formatRp(inOf[i])}, Keluar: ${formatRp(outOf[i])}">
        <div class="bar-pair"><div class="bar-in" style="height:${h(inOf[i])}px"></div><div class="bar-out" style="height:${h(outOf[i])}px"></div></div>
        <span class="bar-label">${m.slice(0, 3)}</span>
      </div>`).join('');
    $('analysisList').innerHTML = txList(monthTx.filter(t => t.tipe === currentAnalysisTab), `Belum ada ${currentAnalysisTab.toLowerCase()} di ${monthLabel(ym)}.`);
  }
  window.renderAnalisis = renderAnalisis;

  /* ---------- Catat / ubah transaksi ---------- */
  function populateWalletOptions(origin, dest) {
    const w = [...data().wallets];
    [origin, dest].forEach(x => { if (x && !w.includes(x)) w.push(x); });
    $('txAkun').innerHTML = options(w, w.includes(origin) ? origin : w[0]);
    $('txAkunTujuan').innerHTML = options(w, w.includes(dest) ? dest : w[1] || w[0]);
  }

  function showType(tipe, category) {
    currentTxType = tipe;
    document.querySelectorAll('#txTypeTabs .tab-btn').forEach(b => b.classList.toggle('active', b.textContent.trim() === tipe));
    $('groupKategori').style.display = tipe === 'Transfer' ? 'none' : 'block';
    $('groupAkunTujuan').style.display = tipe === 'Transfer' ? 'block' : 'none';
    if (tipe !== 'Transfer') {
      const list = tipe === 'Pemasukan' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      // Kategori lama dari Sheet tetap dipertahankan saat diubah
      $('txKategori').innerHTML = options(category && !list.includes(category) ? [...list, category] : list, category);
    }
  }
  window.setTxType = tipe => showType(tipe);

  function resetCatatForm() {
    $('editTxId').value = '';
    $('catatTitle').textContent = 'Pencatatan Keuangan';
    $('btnSaveTx').textContent = 'Simpan Transaksi';
    $('txNominal').value = '';
    $('txCatatan').value = '';
    $('txTanggal').value = today();
    $('txRepeat').checked = false;
    $('groupRepeat').style.display = '';
    showType('Pemasukan');
    populateWalletOptions();
  }

  const findTx = id => data().transaksi.find(t => String(t.id) === String(id));

  function editTx(id) {
    const tx = findTx(id);
    if (!tx) return;
    $('editTxId').value = tx.id;
    $('catatTitle').textContent = 'Ubah Transaksi';
    $('btnSaveTx').textContent = 'Perbarui Transaksi';
    $('txRepeat').checked = false;
    $('groupRepeat').style.display = 'none';
    showType(tx.tipe, tx.kategori);
    populateWalletOptions(tx.akun, tx.akun_tujuan);
    setMoney('txNominal', tx.nominal);
    $('txTanggal').value = tx.tanggal;
    $('txCatatan').value = tx.catatan || '';
    navigate('catat', true);
  }

  // Setoran target ditandai di ID (TP_<idTarget>_<waktu>) agar tetap terhubung setelah sinkron
  const topupAmount = tx => (tx && tx.tipe === 'Transfer' && tx.akun_tujuan === 'Tabungan' ? Number(tx.nominal) : 0);
  function adjustTarget(txId, delta) {
    const m = /^TP_(.+)_\d+$/.exec(String(txId));
    const target = m && data().tabungan.find(s => String(s.id) === m[1]);
    if (!target || !delta) return;
    target.terkumpul = Math.max(0, Number(target.terkumpul || 0) + delta);
    DB.upsert('tabungan', target);
  }

  function addTx(tx) {
    data().transaksi.push(tx);
    DB.save();
    DB.upsert('transaksi', tx);
  }

  window.saveTransaction = function (e) {
    e.preventDefault();
    const editId = $('editTxId').value;
    const nominal = parseMoney('txNominal');
    if (!nominal) return showToast('Masukkan nominal lebih dari 0');
    const transfer = currentTxType === 'Transfer';
    const tx = {
      id: editId || newId('TX'),
      tipe: currentTxType,
      nominal,
      tanggal: $('txTanggal').value,
      kategori: transfer ? 'Transfer' : $('txKategori').value,
      akun: $('txAkun').value,
      akun_tujuan: transfer ? $('txAkunTujuan').value : '',
      catatan: $('txCatatan').value.trim() || (transfer ? 'Transfer antar akun' : $('txKategori').value)
    };
    if (transfer && tx.akun === tx.akun_tujuan) return showToast('Akun asal dan tujuan tidak boleh sama');

    if (editId) {
      const list = data().transaksi;
      const i = list.findIndex(t => String(t.id) === String(editId));
      if (i === -1) return showToast('Transaksi sudah tidak ada');
      const delta = topupAmount(tx) - topupAmount(list[i]);
      list[i] = tx;
      DB.save();
      DB.upsert('transaksi', tx);
      adjustTarget(tx.id, delta);
    } else {
      addTx(tx);
      if ($('txRepeat').checked) createRecurring(tx);
    }
    resetCatatForm(); // mencegah simpan dobel
    navigate('dashboard');
    showToast(editId ? 'Transaksi diperbarui' : 'Transaksi disimpan');
  };

  function removeItem(kind, id, question) {
    if (!confirm(question)) return false;
    data()[kind] = data()[kind].filter(x => String(x.id) !== String(id));
    DB.save();
    DB.remove(kind, id);
    return true;
  }

  function deleteTx(id) {
    const tx = findTx(id);
    if (!removeItem('transaksi', id, 'Hapus transaksi ini?')) return;
    adjustTarget(id, -topupAmount(tx));
    refresh();
    showToast('Transaksi dihapus');
  }

  /* ---------- Anggaran ---------- */
  function renderAnggaran() {
    const ym = currentMonth();
    const spent = {};
    data().transaksi.filter(t => t.tipe === 'Pengeluaran' && String(t.tanggal).startsWith(ym))
      .forEach(t => { spent[t.kategori] = (spent[t.kategori] || 0) + Number(t.nominal); });
    const list = data().anggaran;
    const totalBatas = list.reduce((s, a) => s + Number(a.batas), 0);
    const totalPakai = [...new Set(list.map(a => a.kategori))].reduce((s, c) => s + (spent[c] || 0), 0);
    $('budgetSisa').textContent = formatRp(Math.max(0, totalBatas - totalPakai));
    $('budgetTotal').textContent = 'dari ' + formatRp(totalBatas);
    $('budgetPct').textContent = (totalBatas ? Math.round((totalPakai / totalBatas) * 100) : 0) + '%';
    $('budgetList').innerHTML = list.length ? list.map(a => {
      const used = spent[a.kategori] || 0;
      const p = a.batas > 0 ? Math.round((used / a.batas) * 100) : 0;
      const color = p >= 100 ? '#EF4444' : p >= 80 ? '#F28C38' : '#0F9D76';
      return `<div class="card" style="padding:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:13.5px;">${icon(a.kategori)} ${esc(a.kategori)}</strong>
          <div style="display:flex;align-items:center;gap:8px;"><span style="font-size:12px;font-weight:700;color:${color}">${p}%</span>
          ${actionBtn('editBudget', a.id, '✏️', 'Ubah')}${actionBtn('deleteBudget', a.id, '🗑', 'Hapus')}</div>
        </div>
        <div class="tx-sub" style="margin-top:4px;">${formatRp(used)} / ${formatRp(a.batas)} (Bulan ${monthLabel(ym)})</div>
        <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, p)}%;background:${color};"></div></div>
      </div>`;
    }).join('') : '<div class="card empty-state">Belum ada anggaran bulanan.<br/>Klik <strong>+ Buat Anggaran</strong> untuk mulai membatasi pengeluaran.</div>';
  }

  window.openBudgetModal = function (item) {
    $('bgTitle').textContent = item ? 'Ubah Anggaran' : 'Buat Anggaran Baru';
    $('bgId').value = item ? item.id : '';
    $('bgKategori').innerHTML = options(item && !EXPENSE_CATEGORIES.includes(item.kategori) ? [...EXPENSE_CATEGORIES, item.kategori] : EXPENSE_CATEGORIES, item && item.kategori);
    setMoney('bgBatas', item && item.batas);
    openModal('modalAnggaran');
  };

  window.addAnggaran = function (e) {
    e.preventDefault();
    const id = $('bgId').value;
    const kategori = $('bgKategori').value;
    const batas = parseMoney('bgBatas');
    if (!batas) return showToast('Masukkan batas anggaran yang valid');
    const list = data().anggaran;
    if (list.some(a => a.kategori === kategori && String(a.id) !== id)) {
      return showToast(`Anggaran ${kategori} sudah ada. Ubah yang lama.`);
    }
    let item = list.find(a => String(a.id) === id);
    if (item) Object.assign(item, { kategori, batas });
    else { item = { id: newId('BG'), kategori, batas, periode: currentMonth() }; list.push(item); }
    DB.save();
    DB.upsert('anggaran', item);
    closeModal('modalAnggaran');
    $('bgId').value = '';
    $('bgBatas').value = '';
    renderAnggaran();
    showToast('Anggaran disimpan');
  };

  /* ---------- Tabungan ---------- */
  function renderTabungan() {
    const list = data().tabungan;
    const collected = list.reduce((s, t) => s + Number(t.terkumpul || 0), 0);
    const wallet = walletBalances().Tabungan || 0;
    $('savingTotal').textContent = formatRp(collected);
    $('savingWalletBalance').textContent = (wallet < 0 ? '-' : '') + formatRp(Math.abs(wallet));
    $('savingWalletBalance').style.color = wallet < 0 ? 'var(--accent-red)' : 'var(--primary)';
    $('savingNote').textContent = collected > wallet
      ? `⚠️ Target melebihi saldo dompet Tabungan sebesar ${formatRp(collected - wallet)}. Sesuaikan lewat tombol ✏️.`
      : wallet > collected ? `Belum dialokasikan ke target: ${formatRp(wallet - collected)}` : '';
    $('savingList').innerHTML = list.length ? list.map(s => {
      const p = s.target > 0 ? Math.min(100, Math.round((Number(s.terkumpul || 0) / s.target) * 100)) : 0;
      return `<div class="card" style="padding:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:13.5px;">${esc(s.ikon || '🎯')} ${esc(s.nama)}</strong>
          <div style="display:flex;align-items:center;gap:8px;"><span style="font-size:12px;font-weight:700;color:var(--primary)">${p}%</span>
          ${actionBtn('editSaving', s.id, '✏️', 'Ubah')}${actionBtn('deleteSaving', s.id, '🗑', 'Hapus')}</div>
        </div>
        <div class="tx-sub" style="margin-top:4px;">${formatRp(s.terkumpul)} / ${formatRp(s.target)}</div>
        <div class="progress-track"><div class="progress-fill" style="width:${p}%"></div></div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
          <span class="tx-sub">Target: ${esc(s.deadline)}</span>
          <button type="button" class="btn btn-primary btn-sm" data-action="topup" data-id="${esc(s.id)}">+ Nabung</button>
        </div>
      </div>`;
    }).join('') : '<div class="card empty-state">Belum ada target tabungan.<br/>Klik <strong>+ Tambah Target</strong> untuk mulai menabung.</div>';
  }

  const findSaving = id => data().tabungan.find(s => String(s.id) === String(id));

  window.openSavingModal = function (item) {
    $('svTitle').textContent = item ? 'Ubah Target Tabungan' : 'Tambah Target Tabungan';
    $('svId').value = item ? item.id : '';
    $('svNama').value = item ? item.nama : '';
    setMoney('svTarget', item && item.target);
    $('svDeadline').value = item ? item.deadline : '';
    openModal('modalTabungan');
  };

  window.addTabungan = function (e) {
    e.preventDefault();
    const id = $('svId').value;
    const nama = $('svNama').value.trim();
    const target = parseMoney('svTarget');
    const deadline = $('svDeadline').value.trim();
    if (!nama || !target) return showToast('Lengkapi data target tabungan');
    let item = id && findSaving(id);
    if (item) Object.assign(item, { nama, target, deadline });
    else { item = { id: newId('SV'), nama, terkumpul: 0, target, deadline, ikon: '🎯' }; data().tabungan.push(item); }
    DB.save();
    DB.upsert('tabungan', item);
    closeModal('modalTabungan');
    $('svId').value = '';
    $('svNama').value = '';
    renderTabungan();
    showToast('Target tabungan disimpan');
  };

  function openTopup(id) {
    const item = findSaving(id);
    if (!item) return;
    $('topupId').value = id;
    $('topupTargetName').textContent = item.nama;
    $('topupNominal').value = '';
    $('topupSource').innerHTML = options(data().wallets.filter(w => w !== 'Tabungan'));
    openModal('modalTopup');
  }

  window.submitTopup = function (e) {
    e.preventDefault();
    const item = findSaving($('topupId').value);
    const nominal = parseMoney('topupNominal');
    const source = $('topupSource').value;
    if (!nominal) return showToast('Masukkan nominal setoran yang valid');
    if (!item || !source) return showToast('Pilih dompet asal');
    if (nominal > (walletBalances()[source] || 0) && !confirm(`Saldo ${source} tidak cukup. Tetap catat?`)) return;
    addTx({ id: `TP_${item.id}_${Date.now()}`, tipe: 'Transfer', nominal, tanggal: today(), kategori: 'Transfer', akun: source, akun_tujuan: 'Tabungan', catatan: 'Nabung: ' + item.nama });
    item.terkumpul = Number(item.terkumpul || 0) + nominal;
    DB.save();
    DB.upsert('tabungan', item);
    $('topupNominal').value = '';
    closeModal('modalTopup');
    renderTabungan();
    showToast(`Berhasil nabung ${formatRp(nominal)}`);
  };

  /* ---------- Tagihan rutin ---------- */
  const billTxPrefix = b => `BILL_${b.id}_${currentMonth()}`;
  const billPaid = b => data().transaksi.some(t => String(t.id).startsWith(billTxPrefix(b)));
  function billDaysLeft(b) {
    const now = new Date();
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return Math.min(b.hari, last) - now.getDate();
  }
  const dueText = b => { const n = billDaysLeft(b); return n < 0 ? `terlambat ${-n} hari` : n === 0 ? 'jatuh tempo hari ini' : `${n} hari lagi`; };
  const findBill = id => data().tagihan.find(b => b.id === id);

  function renderTagihan() {
    renderRecurring();
    const list = [...data().tagihan].sort((a, b) => a.hari - b.hari);
    $('billList').innerHTML = list.length ? list.map(b => {
      const paid = billPaid(b);
      return `<div class="card" style="padding:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:13.5px;">${icon(b.kategori)} ${esc(b.nama)}</strong>
          <div>${actionBtn('editBill', b.id, '✏️', 'Ubah')}${actionBtn('deleteBill', b.id, '🗑', 'Hapus')}</div>
        </div>
        <div class="tx-sub">${formatRp(b.nominal)} • tiap tanggal ${b.hari} • ${esc(b.akun)}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
          <span class="tx-sub">${paid ? '✅ Lunas bulan ini' : dueText(b)}</span>
          ${paid ? '' : `<button type="button" class="btn btn-primary btn-sm" data-action="payBill" data-id="${esc(b.id)}">Bayar</button>`}
        </div>
      </div>`;
    }).join('') : '<div class="card empty-state">Belum ada tagihan rutin.<br/>Tambahkan KPR, kartu kredit, listrik, dan lainnya.</div>';
  }

  window.openBillModal = function (b) {
    $('billTitle').textContent = b ? 'Ubah Tagihan' : 'Tambah Tagihan';
    $('billId').value = b ? b.id : '';
    $('billName').value = b ? b.nama : '';
    setMoney('billAmount', b && b.nominal);
    $('billDay').value = b ? b.hari : '';
    $('billCategory').innerHTML = options(EXPENSE_CATEGORIES, b ? b.kategori : 'Tagihan & Utilitas');
    $('billWallet').innerHTML = options(data().wallets, b && b.akun);
    openModal('modalBill');
  };

  window.saveBill = function (e) {
    e.preventDefault();
    const bill = {
      id: $('billId').value || newId('BL'), nama: $('billName').value.trim(), nominal: parseMoney('billAmount'),
      hari: Number($('billDay').value), kategori: $('billCategory').value, akun: $('billWallet').value
    };
    if (!bill.nama || !bill.nominal) return showToast('Lengkapi data tagihan');
    const list = data().tagihan;
    const i = list.findIndex(b => b.id === bill.id);
    if (i === -1) list.push(bill); else list[i] = bill;
    DB.save();
    DB.upsert('tagihan', bill);
    closeModal('modalBill');
    renderTagihan();
    scheduleReminders(true);
  };

  function payBill(id) {
    const b = findBill(id);
    if (!b || billPaid(b) || !confirm(`Catat pembayaran ${b.nama} ${formatRp(b.nominal)} dari ${b.akun}?`)) return;
    addTx({ id: `${billTxPrefix(b)}_${Date.now()}`, tipe: 'Pengeluaran', nominal: b.nominal, tanggal: today(), kategori: b.kategori, akun: b.akun, akun_tujuan: '', catatan: b.nama });
    renderTagihan();
    scheduleReminders();
  }

  /* ---------- Transaksi rutin ---------- */
  const addMonth = ym => {
    const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 1);
    return ymd(d).slice(0, 7);
  };
  const dueDate = (ym, day) => {
    const last = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate();
    return `${ym}-${String(Math.min(day, last)).padStart(2, '0')}`;
  };

  // ID tetap per bulan, jadi dua perangkat tidak membuat transaksi ganda
  function runRecurring() {
    let made = 0;
    data().rutin.forEach(r => {
      let ym = addMonth(r.terakhir || currentMonth());
      let changed = false;
      for (; ym <= currentMonth() && dueDate(ym, r.hari) <= today(); ym = addMonth(ym)) {
        const id = `RUT_${r.id}_${ym}`;
        if (!findTx(id)) {
          addTx({ id, tipe: r.tipe, nominal: r.nominal, tanggal: dueDate(ym, r.hari), kategori: r.kategori, akun: r.akun, akun_tujuan: r.akun_tujuan || '', catatan: r.nama });
          made++;
        }
        r.terakhir = ym;
        changed = true;
      }
      if (changed) { DB.save(); DB.upsert('rutin', r); }
    });
    if (made) showToast(`${made} transaksi rutin dicatat`);
  }

  function createRecurring(tx) {
    const rule = {
      id: newId('RT'), nama: tx.catatan, tipe: tx.tipe, nominal: tx.nominal, hari: Number(tx.tanggal.slice(8, 10)),
      kategori: tx.kategori, akun: tx.akun, akun_tujuan: tx.akun_tujuan, terakhir: tx.tanggal.slice(0, 7)
    };
    data().rutin.push(rule);
    DB.save();
    DB.upsert('rutin', rule);
  }

  function renderRecurring() {
    $('recurringList').innerHTML = data().rutin.length ? data().rutin.map(r => `
      <div class="tx-item">
        <div class="tx-left"><div class="tx-icon">🔁</div><div><div class="tx-title">${esc(r.nama)}</div>
        <div class="tx-sub">${esc(r.tipe)} • tiap tanggal ${r.hari} • ${formatRp(r.nominal)}</div></div></div>
        ${actionBtn('deleteRecurring', r.id, '🗑', 'Hentikan')}
      </div>`).join('') : '<div class="empty-state">Centang "Ulangi setiap bulan" saat mencatat transaksi.</div>';
  }

  /* ---------- Notifikasi tagihan (hanya APK) ---------- */
  const notifier = () => (nativeApp() ? window.Capacitor.Plugins.LocalNotifications : null);
  let reminderChain = Promise.resolve();

  async function clearPending(plugin) {
    const { notifications } = await plugin.getPending();
    if (notifications.length) await plugin.cancel({ notifications: notifications.map(n => ({ id: n.id })) });
  }

  function cancelReminders() {
    const plugin = notifier();
    if (plugin) reminderChain = reminderChain.then(() => clearPending(plugin)).catch(() => {});
  }

  // Jadwalkan ulang: H-1 dan hari H pukul 09.00, untuk 3 bulan ke depan
  function scheduleReminders(ask) {
    const plugin = notifier();
    if (!plugin) return;
    reminderChain = reminderChain.then(async () => {
      let perm = await plugin.checkPermissions();
      if (ask && perm.display !== 'granted' && !localStorage.getItem('epin_notif_asked')) {
        localStorage.setItem('epin_notif_asked', '1');
        perm = await plugin.requestPermissions();
      }
      if (perm.display !== 'granted') return;
      await clearPending(plugin);
      if (!DB.session) return;
      const list = [];
      for (let i = 0, ym = currentMonth(); i < 3; i++, ym = addMonth(ym)) {
        data().tagihan.forEach(b => {
          if (i === 0 && billPaid(b)) return;
          const due = dueDate(ym, b.hari);
          [1, 0].forEach(before => {
            const at = new Date(`${due}T09:00:00`);
            at.setDate(at.getDate() - before);
            if (at > new Date()) list.push({ at, body: `${b.nama} ${formatRp(b.nominal)} — ${before ? 'jatuh tempo besok' : 'jatuh tempo hari ini'}` });
          });
        });
      }
      list.sort((x, y) => x.at - y.at);
      if (list.length) {
        await plugin.schedule({ notifications: list.slice(0, 60).map((n, i) => ({ id: i + 1, title: 'Tagihan E-Pin', body: n.body, schedule: { at: n.at, allowWhileIdle: true } })) });
      }
    }).catch(err => console.warn('Notifikasi gagal:', err));
  }

  /* ---------- Kata sandi ---------- */
  const PASSWORD_ERRORS = { wrong: 'Kata sandi lama salah', short: 'Kata sandi baru minimal 6 karakter', code: 'Kode salah atau sudah kedaluwarsa', limit: 'Terlalu banyak percobaan. Coba lagi nanti.' };
  const passwordError = r => (!r ? 'Perlu koneksi internet' : PASSWORD_ERRORS[r.code] || SYNC_ERRORS[r.code] || 'Gagal, coba lagi');

  window.changePassword = function (e) {
    e.preventDefault();
    once('password', async () => {
      const oldPassword = $('pwOld').value, newPassword = $('pwNew').value;
      if (newPassword !== $('pwConfirm').value) return showToast('Konfirmasi kata sandi tidak cocok');
      const user = DB.account();
      const r = await DB.api({ action: 'changePassword', token: user.token, oldPassword, newPassword });
      if (!r || r.status !== 'ok') return showToast(passwordError(r));
      await DB.setCredentials(user, newPassword, r.token);
      e.target.reset();
      closeModal('modalPassword');
      showToast('Kata sandi diganti');
    });
  };

  window.requestReset = function () {
    once('password', async () => {
      const email = $('resetEmail').value.trim().toLowerCase();
      if (!email) return showToast('Isi email Anda');
      const r = await DB.api({ action: 'requestReset', email });
      showToast(r && r.status === 'ok' ? 'Jika email terdaftar, kode sudah dikirim' : passwordError(r));
    });
  };

  window.resetPassword = function (e) {
    e.preventDefault();
    once('password', async () => {
      const email = $('resetEmail').value.trim().toLowerCase();
      const newPassword = $('resetNew').value;
      const r = await DB.api({ action: 'resetPassword', email, code: $('resetCode').value.trim(), newPassword });
      if (!r || r.status !== 'ok') return showToast(passwordError(r));
      let user = DB.users.find(u => u.email === email);
      if (!user) { user = { email }; DB.users.push(user); }
      Object.assign(user, { id: r.user.id, nama: r.user.nama, telepon: r.user.telepon });
      await DB.setCredentials(user, newPassword, r.token);
      DB.setSession(user);
      e.target.reset();
      closeModal('modalReset');
      navigate('dashboard');
      showToast('Kata sandi baru tersimpan');
      await syncNow();
    });
  };

  /* ---------- Cadangkan & pulihkan ---------- */
  window.backupData = function () {
    once('export', async () => {
      const { transaksi, anggaran, tabungan, tagihan, rutin, wallets } = data();
      const json = JSON.stringify({ app: 'epin', versi: 1, transaksi, anggaran, tabungan, tagihan, rutin, wallets });
      try {
        await EPIN_EXPORT.deliver(`cadangan-epin-${today()}.json`, new TextEncoder().encode(json), 'application/json');
      } catch (err) {
        if (!/cancel/i.test(err && err.message)) showToast('Gagal membuat cadangan');
      }
    });
  };

  window.restoreData = async function (input) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      const backup = JSON.parse(await file.text());
      if (backup.app !== 'epin') throw new Error('bukan cadangan E-Pin');
      if (!confirm('Gabungkan isi cadangan ke akun ini?')) return;
      const count = DB.restore(backup);
      closeModal('modalSettings');
      refresh();
      showToast(`${count} data dipulihkan`);
    } catch (e) {
      showToast('File cadangan tidak valid');
    }
  };

  /* ---------- Ekspor ---------- */
  function setRange(fromOffset, toOffset) {
    const n = new Date();
    $('expStart').value = ymd(new Date(n.getFullYear(), n.getMonth() + fromOffset, 1));
    $('expEnd').value = ymd(new Date(n.getFullYear(), n.getMonth() + toOffset + 1, 0));
  }
  function initExportDates() { if (!$('expStart').value || !$('expEnd').value) setRange(0, 0); }

  window.setExportPreset = function (preset, btn) {
    document.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === btn));
    if (preset === 0) setRange(0, 0);
    else if (preset === 1) setRange(-1, -1);
    else setRange(-2, 0);
  };

  window.selectExportFormat = function (fmt, el) {
    selectedExportFormat = fmt;
    document.querySelectorAll('.export-option').forEach(o => {
      o.classList.toggle('selected', o === el);
      o.querySelector('.opt-check').textContent = o === el ? '✓' : '○';
    });
    $('exportBtnLabel').textContent = `Unduh Laporan (${fmt.toUpperCase()})`;
  };

  function pdfLines(list, start, end) {
    const totalIn = sum(list.filter(t => t.tipe === 'Pemasukan'));
    const totalOut = sum(list.filter(t => t.tipe === 'Pengeluaran'));
    const col = (v, n) => String(v || '').slice(0, n).padEnd(n);
    const lines = ['LAPORAN KEUANGAN E-PIN', `Periode: ${start} s/d ${end}`, '',
      `Total Pemasukan  : ${formatRp(totalIn)}`, `Total Pengeluaran: ${formatRp(totalOut)}`, `Selisih          : ${formatRp(totalIn - totalOut)}`, '',
      `${col('Tanggal', 10)} ${col('Tipe', 11)} ${col('Kategori', 18)} ${col('Akun', 24)} ${'Nominal'.padStart(16)}`, '-'.repeat(83)];
    list.forEach(t => {
      const akun = t.tipe === 'Transfer' ? `${t.akun} → ${t.akun_tujuan}` : t.akun;
      lines.push(`${col(t.tanggal, 10)} ${col(t.tipe, 11)} ${col(t.kategori, 18)} ${col(akun, 24)} ${formatRp(t.nominal).padStart(16)}`);
      if (t.catatan && t.catatan !== t.kategori) lines.push('           ' + String(t.catatan).slice(0, 72));
    });
    return lines;
  }

  window.downloadReport = function () {
    once('export', async () => {
      const start = $('expStart').value, end = $('expEnd').value;
      const list = sorted(data().transaksi.filter(t => (!start || t.tanggal >= start) && (!end || t.tanggal <= end))).reverse();
      if (!list.length) return showToast('Tidak ada transaksi pada periode tersebut');
      const isPdf = selectedExportFormat === 'pdf';
      const name = `laporan-epin-${start}-sd-${end}.${isPdf ? 'pdf' : 'csv'}`;
      try {
        const bytes = isPdf ? EPIN_EXPORT.pdf(pdfLines(list, start, end)) : new TextEncoder().encode(EPIN_EXPORT.csv(list));
        await EPIN_EXPORT.deliver(name, bytes, isPdf ? 'application/pdf' : 'text/csv;charset=utf-8');
        showToast(`Laporan siap (${list.length} transaksi)`);
      } catch (err) {
        if (!/cancel/i.test(err && err.message)) showToast('Gagal mengekspor laporan');
      }
    });
  };

  /* ---------- Init ---------- */
  const actions = {
    editTx, deleteTx, renameWallet, deleteWallet, payBill,
    fixSync: () => (DB.canSync() ? syncNow() : window.handleLogout()),
    openBills: () => navigate('tagihan'),
    topup: openTopup,
    editBudget: id => openBudgetModal(data().anggaran.find(a => String(a.id) === id)),
    deleteBudget: id => { if (removeItem('anggaran', id, 'Hapus anggaran ini?')) renderAnggaran(); },
    editSaving: id => openSavingModal(findSaving(id)),
    deleteSaving: id => { if (removeItem('tabungan', id, 'Hapus target tabungan ini?')) renderTabungan(); },
    editBill: id => openBillModal(findBill(id)),
    deleteBill: id => { if (removeItem('tagihan', id, 'Hapus tagihan ini?')) { renderTagihan(); scheduleReminders(); } },
    deleteRecurring: id => { if (removeItem('rutin', id, 'Hentikan transaksi rutin ini?')) renderTagihan(); }
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (el) actions[el.dataset.action](el.dataset.id);
  });
  document.addEventListener('input', e => {
    if (e.target.classList.contains('money')) {
      const digits = e.target.value.replace(/\D/g, '').slice(0, 15);
      e.target.value = digits ? Number(digits).toLocaleString('id-ID') : '';
    }
  });
  const autoSync = () => { if (DB.session && !document.hidden) syncNow(); };
  window.addEventListener('online', autoSync);
  document.addEventListener('visibilitychange', autoSync);

  document.addEventListener('DOMContentLoaded', async () => {
    await DB.init();
    DB.onChange(renderSyncStatus);
    $('analysisMonthPicker').value = currentMonth();
    navigate(DB.session ? 'dashboard' : 'login');
    if (DB.session) {
      if (!DB.canSync() || data().synced) { runRecurring(); refresh(); }
      syncNow();
    }
    setInterval(autoSync, 120000);

    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    const App = nativeApp() && window.Capacitor.Plugins.App;
    if (App) {
      App.addListener('backButton', () => {
        const modal = document.querySelector('.modal-backdrop.open');
        if (modal) return closeModal(modal.id);
        if (['dashboard', 'login'].includes(activeScreen())) return App.exitApp();
        navigate(activeScreen() === 'register' ? 'login' : 'dashboard');
      });
    }
  });
})();
