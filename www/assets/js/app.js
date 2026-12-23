(function () {
  let state = window.EPIN_DB.getState();
  let currentTxType = 'Pemasukan';
  let currentAnalysisTab = 'Pengeluaran';
  let selectedExportFormat = 'csv';

  function formatRp(num) {
    return 'Rp ' + Math.round(Number(num || 0)).toLocaleString('id-ID');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2600);
  }

  function getCategoryIcon(cat) {
    const map = {
      'Makanan & Minuman': '🍽️',
      'Belanja Bulanan': '🛒',
      'Belanja & Hiburan': '🛍️',
      'Transportasi': '🚗',
      'Transportasi & Bensin': '⛽',
      'Tagihan': '🧾',
      'Tagihan & Utilitas': '💡',
      'Kesehatan': '💊',
      'Pendidikan': '📚',
      'Gaji Bulanan': '💰',
      'Bonus': '🎁',
      'Usaha / Bisnis': '💼',
      'Transfer': '🔁'
    };
    return map[cat] || '💳';
  }

  function getCurrentMonth() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function getMonthLabel(ym) {
    const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    const [y, m] = ym.split('-');
    return `${months[Number(m) - 1] || ''} ${y}`;
  }

  function getFilteredTxByPeriod(startDate, endDate) {
    return state.transaksi.filter(t => {
      const d = String(t.tanggal || '').slice(0, 10);
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    });
  }

  // NAVIGATION
  window.navigate = function (screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const target = document.getElementById('screen-' + screenId);
    if (target) target.classList.add('active');

    const nav = document.getElementById('bottomNav');
    nav.classList.toggle('visible', !['login', 'register'].includes(screenId));

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.nav === screenId);
    });

    if (screenId === 'dashboard') renderDashboard();
    if (screenId === 'analisis') renderAnalisis();
    if (screenId === 'anggaran') renderAnggaran();
    if (screenId === 'tabungan') renderTabungan();
    if (screenId === 'ekspor') initExportDates();
    window.scrollTo(0, 0);
  };

  window.openModal = function (id) {
    if (id === 'modalSettings') {
      document.getElementById('settingScriptUrl').value = window.EPIN_DB.getScriptUrl();
    }
    document.getElementById(id).classList.add('open');
  };

  window.closeModal = function (id) {
    document.getElementById(id).classList.remove('open');
  };

  // AUTH (Real local account validation + Google Sheet sync)
  window.handleRegister = async function (e) {
    e.preventDefault();
    const nama = document.getElementById('regNama').value.trim();
    const email = document.getElementById('regEmail').value.trim().toLowerCase();
    const telepon = document.getElementById('regTelepon').value.trim();
    const pass = document.getElementById('regPassword').value;
    const confirm = document.getElementById('regConfirm').value;

    if (!nama || !email || !pass) return showToast('Lengkapi semua field wajib');
    if (pass.length < 4) return showToast('Kata sandi minimal 4 karakter');
    if (pass !== confirm) return showToast('Konfirmasi kata sandi tidak cocok');

    if (state.users.some(u => u.email === email)) {
      return showToast('Email sudah terdaftar, silakan masuk');
    }

    const user = { id: 'USR-' + Date.now(), nama, email, telepon, password: pass };
    state.users.push(user);
    state.session = { id: user.id, nama: user.nama, email: user.email, telepon: user.telepon };
    window.EPIN_DB.saveState(state);

    if (window.EPIN_DB.hasRemote()) {
      await window.EPIN_DB.postRemote({ action: 'register', nama, email, telepon, password: pass });
    }

    showToast('Akun berhasil dibuat!');
    navigate('dashboard');
  };

  window.handleLogin = async function (e) {
    e.preventDefault();
    const identifier = document.getElementById('loginIdentifier').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;

    if (!identifier || !password) return showToast('Isi email/HP dan kata sandi');

    // 1. Cek di Google Sheet jika terhubung
    if (window.EPIN_DB.hasRemote()) {
      const res = await window.EPIN_DB.postRemote({ action: 'login', identifier, password });
      if (res && res.status === 'ok') {
        state.session = res.user;
        window.EPIN_DB.saveState(state);
        state = await window.EPIN_DB.syncFromSheet();
        showToast('Berhasil masuk & sinkron Google Sheet!');
        return navigate('dashboard');
      }
    }

    // 2. Cek akun lokal
    const found = state.users.find(u => (u.email === identifier || (u.telepon && u.telepon === identifier)) && u.password === password);
    if (!found) {
      return showToast('Akun belum terdaftar atau kata sandi salah. Silakan Daftar dulu.');
    }

    state.session = { id: found.id, nama: found.nama, email: found.email, telepon: found.telepon };
    window.EPIN_DB.saveState(state);
    showToast('Selamat datang kembali, ' + found.nama + '!');
    navigate('dashboard');
  };


  window.handleSocialAuth = function (provider) {
    showToast(`Login ${provider} adalah fitur tambahan. Silakan daftar dengan email.`);
    navigate('register');
  };

  window.handleLogout = function () {
    state.session = null;
    window.EPIN_DB.saveState(state);
    closeModal('modalSettings');
    navigate('login');
  };

  // SETTINGS (Google Sheet Web App URL)
  window.saveSettings = async function (e) {
    e.preventDefault();
    const url = document.getElementById('settingScriptUrl').value.trim();
    state.scriptUrl = url;
    window.EPIN_DB.saveState(state);
    if (url) {
      showToast('Menghubungkan & sinkronisasi...');
      state = await window.EPIN_DB.syncFromSheet();
      showToast('Sinkronisasi Google Sheet selesai!');
      renderDashboard();
    } else {
      showToast('URL dikosongkan (mode penyimpanan lokal)');
    }
    closeModal('modalSettings');
  };

  window.manualSync = async function () {
    if (!window.EPIN_DB.hasRemote()) {
      return showToast('Isi URL Apps Script di menu Pengaturan dulu');
    }
    showToast('Menyinkronkan data...');
    state = await window.EPIN_DB.syncFromSheet();
    renderDashboard();
    showToast('Data terbaru berhasil dimuat!');
  };

  // DASHBOARD (100% real calculations)
  function renderDashboard() {
    const user = state.session || { nama: 'Pengguna' };
    document.getElementById('dashUserName').textContent = user.nama;
    const initials = user.nama.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
    document.getElementById('dashAvatar').textContent = initials || 'EP';

    const totalIn = state.transaksi.filter(t => t.tipe === 'Pemasukan').reduce((s, t) => s + Number(t.nominal), 0);
    const totalOut = state.transaksi.filter(t => t.tipe === 'Pengeluaran').reduce((s, t) => s + Number(t.nominal), 0);
    const saldo = totalIn - totalOut;

    document.getElementById('dashSaldo').textContent = formatRp(saldo);
    document.getElementById('dashPemasukan').textContent = formatRp(totalIn);
    document.getElementById('dashPengeluaran').textContent = formatRp(totalOut);

    const currentMonth = getCurrentMonth();
    const monthTx = state.transaksi.filter(t => String(t.tanggal).startsWith(currentMonth));
    renderDonut('dashDonut', 'dashLegend', monthTx, 'Pengeluaran');

    const txContainer = document.getElementById('dashRecentTx');
    if (state.transaksi.length === 0) {
      txContainer.innerHTML = '<div class="empty-state">Belum ada transaksi.<br/>Tekan tombol <strong>+</strong> di bawah untuk mulai mencatat.</div>';
      return;
    }

    const recent = [...state.transaksi].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)) || String(b.id).localeCompare(String(a.id))).slice(0, 8);
    txContainer.innerHTML = recent.map(tx => {
      const cls = tx.tipe === 'Pemasukan' ? 'income' : (tx.tipe === 'Transfer' ? 'transfer' : 'expense');
      const prefix = tx.tipe === 'Pemasukan' ? '+' : (tx.tipe === 'Transfer' ? '⇄ ' : '-');
      const sub = tx.tipe === 'Transfer' ? `${tx.akun} → ${tx.akun_tujuan || ''}` : `${tx.kategori} • ${tx.akun}`;
      return `
        <div class="tx-item">
          <div class="tx-left">
            <div class="tx-icon">${tx.tipe === 'Transfer' ? '🔁' : getCategoryIcon(tx.kategori)}</div>
            <div style="min-width:0">
              <div class="tx-title">${tx.catatan || tx.kategori}</div>
              <div class="tx-sub">${sub}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <div>
              <div class="tx-amount ${cls}">${prefix}${formatRp(tx.nominal)}</div>
              <div class="tx-sub" style="text-align:right">${tx.tanggal}</div>
            </div>
            <button class="del-btn" onclick="deleteTransaction('${tx.id}')" title="Hapus">🗑</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderDonut(donutId, legendId, list, tipe) {
    const filtered = list.filter(t => t.tipe === tipe);
    const totals = {};
    let sum = 0;
    filtered.forEach(t => {
      const k = t.kategori || 'Lainnya';
      totals[k] = (totals[k] || 0) + Number(t.nominal);
      sum += Number(t.nominal);
    });

    const colors = ['#0F9D76', '#F28C38', '#3B82F6', '#8B5CF6', '#EF4444'];
    const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);

    if (sum === 0) {
      document.getElementById(donutId).style.background = '#E2E8F0';
      document.getElementById(legendId).innerHTML = `<div class="tx-sub">Belum ada ${tipe.toLowerCase()} pada periode ini</div>`;
      return;
    }

    const top = entries.slice(0, 4);
    const otherSum = entries.slice(4).reduce((s, e) => s + e[1], 0);
    if (otherSum > 0) top.push(['Lainnya', otherSum]);

    let deg = 0;
    const stops = top.map(([, val], i) => {
      const pct = (val / sum) * 100;
      const next = deg + pct;
      const stop = `${colors[i % colors.length]} ${deg}% ${next}%`;
      deg = next;
      return stop;
    });
    document.getElementById(donutId).style.background = `conic-gradient(${stops.join(', ')})`;

    document.getElementById(legendId).innerHTML = top.map(([cat, val], i) => `
      <div class="legend-item">
        <span><i class="legend-dot" style="background:${colors[i % colors.length]}"></i>${cat}</span>
        <strong>${Math.round((val / sum) * 100)}%</strong>
      </div>
    `).join('');
  }

  // CATAT TRANSAKSI (Pemasukan, Pengeluaran, Transfer)
  window.setTxType = function (tipe, btn) {
    currentTxType = tipe;
    document.querySelectorAll('#txTypeTabs .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    document.getElementById('groupKategori').style.display = tipe === 'Transfer' ? 'none' : 'block';
    document.getElementById('groupAkunTujuan').style.display = tipe === 'Transfer' ? 'block' : 'none';
  };

  window.saveTransaction = async function (e) {
    e.preventDefault();
    const nominal = Number(document.getElementById('txNominal').value);
    if (!nominal || nominal <= 0) return showToast('Masukkan nominal lebih dari 0');

    const tx = {
      id: 'TX-' + Date.now(),
      tipe: currentTxType,
      nominal,
      tanggal: document.getElementById('txTanggal').value,
      kategori: currentTxType === 'Transfer' ? 'Transfer' : document.getElementById('txKategori').value,
      akun: document.getElementById('txAkun').value,
      akun_tujuan: currentTxType === 'Transfer' ? document.getElementById('txAkunTujuan').value : '',
      catatan: document.getElementById('txCatatan').value.trim() || (currentTxType === 'Transfer' ? 'Transfer antar akun' : document.getElementById('txKategori').value)
    };

    if (currentTxType === 'Transfer' && tx.akun === tx.akun_tujuan) {
      return showToast('Akun asal dan tujuan tidak boleh sama');
    }

    state.transaksi.push(tx);
    window.EPIN_DB.saveState(state);

    if (window.EPIN_DB.hasRemote()) {
      await window.EPIN_DB.postRemote({ action: 'addTransaksi', ...tx });
    }

    document.getElementById('txNominal').value = '';
    document.getElementById('txCatatan').value = '';
    showToast('Transaksi berhasil disimpan!');
    navigate('dashboard');
  };

  window.deleteTransaction = async function (id) {
    if (!confirm('Hapus transaksi ini?')) return;
    state.transaksi = state.transaksi.filter(t => String(t.id) !== String(id));
    window.EPIN_DB.saveState(state);
    if (window.EPIN_DB.hasRemote()) {
      await window.EPIN_DB.postRemote({ action: 'deleteTransaksi', id });
    }
    showToast('Transaksi dihapus');
    renderDashboard();
    if (document.getElementById('screen-analisis').classList.contains('active')) renderAnalisis();
  };

  // ANALISIS & GRAFIK (100% real data by month + 12-month bar chart)
  window.setAnalysisTab = function (tipe, btn) {
    currentAnalysisTab = tipe;
    document.querySelectorAll('#analysisTabs .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderAnalisis();
  };

  window.renderAnalisis = function () {
    const picker = document.getElementById('analysisMonthPicker');
    if (!picker.value) picker.value = getCurrentMonth();
    const ym = picker.value;
    const year = ym.split('-')[0];

    const monthTx = state.transaksi.filter(t => String(t.tanggal).startsWith(ym));
    renderDonut('analysisDonut', 'analysisLegend', monthTx, currentAnalysisTab);

    // 12-month real bar chart
    const months = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    const monthlyIn = Array(12).fill(0);
    const monthlyOut = Array(12).fill(0);
    state.transaksi.forEach(t => {
      const d = String(t.tanggal || '');
      if (d.startsWith(year + '-')) {
        const mIdx = Number(d.slice(5, 7)) - 1;
        if (mIdx >= 0 && mIdx < 12) {
          if (t.tipe === 'Pemasukan') monthlyIn[mIdx] += Number(t.nominal);
          if (t.tipe === 'Pengeluaran') monthlyOut[mIdx] += Number(t.nominal);
        }
      }
    });
    const maxVal = Math.max(1, ...monthlyIn, ...monthlyOut);

    document.getElementById('analysisBarChart').innerHTML = months.map((m, i) => {
      const hIn = monthlyIn[i] > 0 ? Math.max(6, Math.round((monthlyIn[i] / maxVal) * 88)) : 2;
      const hOut = monthlyOut[i] > 0 ? Math.max(6, Math.round((monthlyOut[i] / maxVal) * 88)) : 2;
      return `
        <div class="bar-col" title="${m} ${year} — Masuk: ${formatRp(monthlyIn[i])}, Keluar: ${formatRp(monthlyOut[i])}">
          <div class="bar-pair">
            <div class="bar-in" style="height:${hIn}px"></div>
            <div class="bar-out" style="height:${hOut}px"></div>
          </div>
          <span class="bar-label">${m}</span>
        </div>
      `;
    }).join('');

    const filtered = monthTx.filter(t => t.tipe === currentAnalysisTab);
    const listEl = document.getElementById('analysisList');
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">Belum ada ${currentAnalysisTab.toLowerCase()} di ${getMonthLabel(ym)}.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(tx => `
      <div class="tx-item">
        <div class="tx-left">
          <div class="tx-icon">${getCategoryIcon(tx.kategori)}</div>
          <div>
            <div class="tx-title">${tx.kategori}</div>
            <div class="tx-sub">${tx.catatan} • ${tx.tanggal}</div>
          </div>
        </div>
        <div class="tx-amount ${currentAnalysisTab === 'Pemasukan' ? 'income' : 'expense'}">
          ${currentAnalysisTab === 'Pemasukan' ? '+' : '-'}${formatRp(tx.nominal)}
        </div>
      </div>
    `).join('');
  };

  // ANGGARAN (Terpakai dihitung otomatis dari transaksi Pengeluaran bulan ini!)
  function renderAnggaran() {
    const currentMonth = getCurrentMonth();
    const spentByCat = {};
    state.transaksi
      .filter(t => t.tipe === 'Pengeluaran' && String(t.tanggal).startsWith(currentMonth))
      .forEach(t => {
        spentByCat[t.kategori] = (spentByCat[t.kategori] || 0) + Number(t.nominal);
      });

    const totalBatas = state.anggaran.reduce((s, a) => s + Number(a.batas), 0);
    const totalPakai = state.anggaran.reduce((s, a) => s + Number(spentByCat[a.kategori] || 0), 0);
    const sisa = Math.max(0, totalBatas - totalPakai);
    const pct = totalBatas ? Math.min(100, Math.round((totalPakai / totalBatas) * 100)) : 0;

    document.getElementById('budgetSisa').textContent = formatRp(sisa);
    document.getElementById('budgetTotal').textContent = 'dari ' + formatRp(totalBatas);
    document.getElementById('budgetPct').textContent = pct + '%';

    const listEl = document.getElementById('budgetList');
    if (state.anggaran.length === 0) {
      listEl.innerHTML = '<div class="card empty-state">Belum ada anggaran bulanan.<br/>Klik <strong>+ Buat Anggaran</strong> untuk mulai membatasi pengeluaran.</div>';
      return;
    }

    listEl.innerHTML = state.anggaran.map(a => {
      const used = Number(spentByCat[a.kategori] || 0);
      const p = Number(a.batas) > 0 ? Math.round((used / Number(a.batas)) * 100) : 0;
      const barW = Math.min(100, p);
      const color = p >= 100 ? '#EF4444' : (p >= 80 ? '#F28C38' : '#0F9D76');
      return `
        <div class="card" style="padding:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13.5px;">${getCategoryIcon(a.kategori)} ${a.kategori}</strong>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;font-weight:700;color:${color}">${p}%</span>
              <button class="del-btn" onclick="deleteAnggaran('${a.id}')">🗑</button>
            </div>
          </div>
          <div class="tx-sub" style="margin-top:4px;">${formatRp(used)} / ${formatRp(a.batas)} (Bulan ${getMonthLabel(currentMonth)})</div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${barW}%;background:${color};"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  window.addAnggaran = async function (e) {
    e.preventDefault();
    const kategori = document.getElementById('bgKategori').value;
    const batas = Number(document.getElementById('bgBatas').value);
    if (!batas || batas <= 0) return showToast('Masukkan batas anggaran yang valid');

    const item = { id: 'BG-' + Date.now(), kategori, batas, periode: getCurrentMonth() };
    state.anggaran.push(item);
    window.EPIN_DB.saveState(state);
    if (window.EPIN_DB.hasRemote()) await window.EPIN_DB.postRemote({ action: 'addAnggaran', ...item });

    document.getElementById('bgBatas').value = '';
    closeModal('modalAnggaran');
    renderAnggaran();
    showToast('Anggaran disimpan!');
  };

  window.deleteAnggaran = async function (id) {
    if (!confirm('Hapus anggaran ini?')) return;
    state.anggaran = state.anggaran.filter(a => String(a.id) !== String(id));
    window.EPIN_DB.saveState(state);
    if (window.EPIN_DB.hasRemote()) await window.EPIN_DB.postRemote({ action: 'deleteAnggaran', id });
    renderAnggaran();
    showToast('Anggaran dihapus');
  };

  // TABUNGAN (Custom nominal top-up + delete)
  function renderTabungan() {
    const total = state.tabungan.reduce((s, t) => s + Number(t.terkumpul || 0), 0);
    document.getElementById('savingTotal').textContent = formatRp(total);

    const listEl = document.getElementById('savingList');
    if (state.tabungan.length === 0) {
      listEl.innerHTML = '<div class="card empty-state">Belum ada target tabungan.<br/>Klik <strong>+ Tambah Target</strong> untuk mulai menabung.</div>';
      return;
    }

    listEl.innerHTML = state.tabungan.map(s => {
      const p = Number(s.target) > 0 ? Math.min(100, Math.round((Number(s.terkumpul || 0) / Number(s.target)) * 100)) : 0;
      return `
        <div class="card" style="padding:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13.5px;">${s.ikon || '🎯'} ${s.nama}</strong>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;font-weight:700;color:var(--primary)">${p}%</span>
              <button class="del-btn" onclick="deleteTabungan('${s.id}')">🗑</button>
            </div>
          </div>
          <div class="tx-sub" style="margin-top:4px;">${formatRp(s.terkumpul)} / ${formatRp(s.target)}</div>
          <div class="progress-track"><div class="progress-fill" style="width:${p}%"></div></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
            <span class="tx-sub">Target: ${s.deadline}</span>
            <button class="btn btn-primary btn-sm" onclick="openTopupModal('${s.id}', '${s.nama.replace(/'/g, "\\'")}')">+ Nabung</button>
          </div>
        </div>
      `;
    }).join('');
  }

  window.openTopupModal = function (id, nama) {
    document.getElementById('topupId').value = id;
    document.getElementById('topupTargetName').textContent = nama;
    document.getElementById('topupNominal').value = '';
    openModal('modalTopup');
  };

  window.submitTopup = async function (e) {
    e.preventDefault();
    const id = document.getElementById('topupId').value;
    const nominal = Number(document.getElementById('topupNominal').value);
    if (!nominal || nominal <= 0) return showToast('Masukkan nominal setoran yang valid');

    const item = state.tabungan.find(s => String(s.id) === String(id));
    if (!item) return;
    item.terkumpul = Number(item.terkumpul || 0) + nominal;
    window.EPIN_DB.saveState(state);

    if (window.EPIN_DB.hasRemote()) {
      await window.EPIN_DB.postRemote({ action: 'topupTabungan', id, nominal });
    }
    closeModal('modalTopup');
    renderTabungan();
    showToast(`Berhasil nabung ${formatRp(nominal)}!`);
  };

  window.addTabungan = async function (e) {
    e.preventDefault();
    const nama = document.getElementById('svNama').value.trim();
    const target = Number(document.getElementById('svTarget').value);
    const deadline = document.getElementById('svDeadline').value.trim();
    if (!nama || !target || target <= 0) return showToast('Lengkapi data target tabungan');

    const item = { id: 'SV-' + Date.now(), nama, terkumpul: 0, target, deadline, ikon: '🎯' };
    state.tabungan.push(item);
    window.EPIN_DB.saveState(state);
    if (window.EPIN_DB.hasRemote()) await window.EPIN_DB.postRemote({ action: 'addTabungan', ...item });

    document.getElementById('svNama').value = '';
    document.getElementById('svTarget').value = '';
    document.getElementById('svDeadline').value = '';
    closeModal('modalTabungan');
    renderTabungan();
    showToast('Target tabungan dibuat!');
  };

  window.deleteTabungan = async function (id) {
    if (!confirm('Hapus target tabungan ini?')) return;
    state.tabungan = state.tabungan.filter(s => String(s.id) !== String(id));
    window.EPIN_DB.saveState(state);
    if (window.EPIN_DB.hasRemote()) await window.EPIN_DB.postRemote({ action: 'deleteTabungan', id });
    renderTabungan();
    showToast('Target tabungan dihapus');
  };

  // EKSPOR LAPORAN (Filter periode aktif + CSV / HTML-PDF / Excel-compatible)
  function initExportDates() {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
    if (!document.getElementById('expStart').value) document.getElementById('expStart').value = first;
    if (!document.getElementById('expEnd').value) document.getElementById('expEnd').value = last;
  }

  window.setExportPreset = function (monthsBack, btn) {
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    const now = new Date();
    if (monthsBack === 0) {
      document.getElementById('expStart').value = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      document.getElementById('expEnd').value = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
    } else if (monthsBack === 1) {
      document.getElementById('expStart').value = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split('T')[0];
      document.getElementById('expEnd').value = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split('T')[0];
    } else {
      document.getElementById('expStart').value = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString().split('T')[0];
      document.getElementById('expEnd').value = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
    }
  };

  window.selectExportFormat = function (fmt, el) {
    selectedExportFormat = fmt;
    document.querySelectorAll('.export-option').forEach(o => {
      o.classList.remove('selected');
      o.querySelector('.opt-check').textContent = '○';
    });
    el.classList.add('selected');
    el.querySelector('.opt-check').textContent = '✓';
    document.getElementById('exportBtnLabel').textContent = `Unduh Laporan (${fmt.toUpperCase()})`;
  };

  window.downloadReport = function () {
    const start = document.getElementById('expStart').value;
    const end = document.getElementById('expEnd').value;
    const list = getFilteredTxByPeriod(start, end);

    if (list.length === 0) {
      return showToast('Tidak ada transaksi pada periode tersebut');
    }

    if (selectedExportFormat === 'csv' || selectedExportFormat === 'xlsx') {
      const header = 'ID,Tanggal,Tipe,Kategori,Akun,Akun Tujuan,Nominal,Catatan\n';
      const rows = list.map(t => [
        t.id, t.tanggal, t.tipe, t.kategori, t.akun, t.akun_tujuan || '', t.nominal,
        `"${String(t.catatan || '').replace(/"/g, '""')}"`
      ].join(','));
      const blob = new Blob([header + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-epin-${start}-sd-${end}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Laporan (${list.length} transaksi) berhasil diunduh!`);
    } else {
      const totalIn = list.filter(t => t.tipe === 'Pemasukan').reduce((s, t) => s + Number(t.nominal), 0);
      const totalOut = list.filter(t => t.tipe === 'Pengeluaran').reduce((s, t) => s + Number(t.nominal), 0);
      const w = window.open('', '_blank');
      w.document.write(`
        <html><head><title>Laporan E-Pin</title>
        <style>body{font-family:sans-serif;padding:24px;}table{width:100%;border-collapse:collapse;margin-top:16px;}th,td{border:1px solid #ddd;padding:8px;font-size:12px;text-align:left;}th{background:#0F9D76;color:#fff;}</style>
        </head><body>
        <h2>Laporan Keuangan E-Pin</h2>
        <p>Periode: ${start} s/d ${end}</p>
        <p><strong>Total Pemasukan:</strong> ${formatRp(totalIn)} | <strong>Total Pengeluaran:</strong> ${formatRp(totalOut)} | <strong>Selisih:</strong> ${formatRp(totalIn - totalOut)}</p>
        <table><thead><tr><th>Tanggal</th><th>Tipe</th><th>Kategori</th><th>Akun</th><th>Catatan</th><th>Nominal</th></tr></thead>
        <tbody>${list.map(t => `<tr><td>${t.tanggal}</td><td>${t.tipe}</td><td>${t.kategori}</td><td>${t.akun}</td><td>${t.catatan || ''}</td><td>${formatRp(t.nominal)}</td></tr>`).join('')}</tbody>
        </table>
        <script>window.print();</script></body></html>
      `);
      w.document.close();
    }
  };

  // INIT
  document.addEventListener('DOMContentLoaded', () => {
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('txTanggal').value = today;
    document.getElementById('analysisMonthPicker').value = getCurrentMonth();

    // Auto-login jika session masih tersimpan
    if (state.session) {
      navigate('dashboard');
    } else {
      navigate('login');
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
})();
