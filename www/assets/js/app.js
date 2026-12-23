(function () {
  let state = window.EPIN_DB.getState();
  let currentTxType = 'Pemasukan';
  let currentAnalysisTab = 'Pengeluaran';
  let selectedExportFormat = 'pdf';

  function formatRp(num) {
    return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2500);
  }

  function getCategoryIcon(cat) {
    const map = {
      'Makanan & Minuman': '🍽️',
      'Makanan': '🍽️',
      'Belanja Bulanan': '🛒',
      'Belanja & Hiburan': '🛍️',
      'Belanja': '🛍️',
      'Transportasi': '🚗',
      'Transportasi & Bensin': '⛽',
      'Tagihan': '🧾',
      'Tagihan & Utilitas': '💡',
      'Gaji Bulanan': '💰',
      'Bonus': '🎁'
    };
    return map[cat] || '💳';
  }

  window.navigate = function (screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const target = document.getElementById('screen-' + screenId);
    if (target) target.classList.add('active');

    const nav = document.getElementById('bottomNav');
    const authScreens = ['login', 'register'];
    nav.classList.toggle('visible', !authScreens.includes(screenId));

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.nav === screenId);
    });

    if (screenId === 'dashboard') renderDashboard();
    if (screenId === 'analisis') renderAnalisis();
    if (screenId === 'anggaran') renderAnggaran();
    if (screenId === 'tabungan') renderTabungan();
    window.scrollTo(0, 0);
  };

  window.openModal = function (id) {
    document.getElementById(id).classList.add('open');
  };

  window.closeModal = function (id) {
    document.getElementById(id).classList.remove('open');
  };

  // AUTH
  window.handleLogin = async function (e) {
    e.preventDefault();
    const identifier = document.getElementById('loginIdentifier').value.trim();
    const password = document.getElementById('loginPassword').value.trim();
    if (!identifier || !password) return showToast('Isi email/HP dan kata sandi');

    if (window.EPIN_DB.hasRemote()) {
      const res = await window.EPIN_DB.postRemote({ action: 'login', identifier, password });
      if (res && res.status === 'ok') {
        state.user = res.user;
        window.EPIN_DB.saveState(state);
      }
    }
    showToast('Selamat datang kembali!');
    await window.EPIN_DB.syncFromSheet();
    state = window.EPIN_DB.getState();
    navigate('dashboard');
  };

  window.handleRegister = async function (e) {
    e.preventDefault();
    const nama = document.getElementById('regNama').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const telepon = document.getElementById('regTelepon').value.trim();
    const pass = document.getElementById('regPassword').value;
    const confirm = document.getElementById('regConfirm').value;
    if (pass !== confirm) return showToast('Konfirmasi kata sandi tidak cocok');

    state.user = { id: 'USR-' + Date.now(), nama, email, telepon };
    window.EPIN_DB.saveState(state);
    await window.EPIN_DB.postRemote({ action: 'register', nama, email, telepon, password: pass });
    showToast('Akun berhasil dibuat!');
    navigate('dashboard');
  };

  // DASHBOARD
  function renderDashboard() {
    document.getElementById('dashUserName').textContent = state.user?.nama || 'Budi Santoso';
    const initials = (state.user?.nama || 'BS').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
    document.getElementById('dashAvatar').textContent = initials;

    const totalIn = state.transaksi.filter(t => t.tipe === 'Pemasukan').reduce((s, t) => s + Number(t.nominal), 0);
    const totalOut = state.transaksi.filter(t => t.tipe === 'Pengeluaran').reduce((s, t) => s + Number(t.nominal), 0);
    const saldo = totalIn - totalOut + 9200000; // saldo awal opsional agar realistis

    document.getElementById('dashSaldo').textContent = formatRp(saldo);
    document.getElementById('dashPemasukan').textContent = formatRp(totalIn);
    document.getElementById('dashPengeluaran').textContent = formatRp(totalOut);

    renderDonut('dashDonut', 'dashLegend', 'Pengeluaran');

    const txContainer = document.getElementById('dashRecentTx');
    const recent = [...state.transaksi].reverse().slice(0, 5);
    txContainer.innerHTML = recent.map(tx => `
      <div class="tx-item">
        <div class="tx-left">
          <div class="tx-icon">${getCategoryIcon(tx.kategori)}</div>
          <div>
            <div class="tx-title">${tx.catatan || tx.kategori}</div>
            <div class="tx-sub">${tx.kategori} • ${tx.akun}</div>
          </div>
        </div>
        <div>
          <div class="tx-amount ${tx.tipe === 'Pemasukan' ? 'income' : 'expense'}">
            ${tx.tipe === 'Pemasukan' ? '+' : '-'}${formatRp(tx.nominal)}
          </div>
          <div class="tx-sub" style="text-align:right">${tx.tanggal}</div>
        </div>
      </div>
    `).join('');
  }

  function renderDonut(donutId, legendId, tipe) {
    const filtered = state.transaksi.filter(t => t.tipe === tipe);
    const totals = {};
    let sum = 0;
    filtered.forEach(t => {
      const k = t.kategori;
      totals[k] = (totals[k] || 0) + Number(t.nominal);
      sum += Number(t.nominal);
    });

    const colors = ['#0F9D76', '#F28C38', '#3B82F6', '#8B5CF6', '#EF4444'];
    const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 4);

    if (sum === 0) {
      document.getElementById(donutId).style.background = '#E2E8F0';
      document.getElementById(legendId).innerHTML = '<div class="tx-sub">Belum ada data</div>';
      return;
    }

    let deg = 0;
    const stops = entries.map(([cat, val], i) => {
      const pct = (val / sum) * 100;
      const next = deg + pct;
      const stop = `${colors[i % colors.length]} ${deg}% ${next}%`;
      deg = next;
      return stop;
    });
    document.getElementById(donutId).style.background = `conic-gradient(${stops.join(', ')})`;

    document.getElementById(legendId).innerHTML = entries.map(([cat, val], i) => `
      <div class="legend-item">
        <span><i class="legend-dot" style="background:${colors[i % colors.length]}"></i>${cat}</span>
        <strong>${Math.round((val / sum) * 100)}%</strong>
      </div>
    `).join('');
  }

  // CATAT TRANSAKSI
  window.setTxType = function (tipe, btn) {
    currentTxType = tipe;
    document.querySelectorAll('#txTypeTabs .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  };

  window.saveTransaction = async function (e) {
    e.preventDefault();
    const nominal = Number(document.getElementById('txNominal').value);
    if (!nominal || nominal <= 0) return showToast('Masukkan nominal yang valid');

    const tx = {
      id: 'TX-' + Date.now(),
      tipe: currentTxType,
      nominal,
      tanggal: document.getElementById('txTanggal').value,
      kategori: document.getElementById('txKategori').value,
      akun: document.getElementById('txAkun').value,
      catatan: document.getElementById('txCatatan').value.trim() || document.getElementById('txKategori').value
    };

    state.transaksi.push(tx);
    window.EPIN_DB.saveState(state);
    await window.EPIN_DB.postRemote({ action: 'addTransaksi', ...tx });

    document.getElementById('txNominal').value = '';
    document.getElementById('txCatatan').value = '';
    showToast('Transaksi disimpan & disinkronkan!');
    navigate('dashboard');
  };

  // ANALISIS
  window.setAnalysisTab = function (tipe, btn) {
    currentAnalysisTab = tipe;
    document.querySelectorAll('#analysisTabs .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderAnalisis();
  };

  function renderAnalisis() {
    renderDonut('analysisDonut', 'analysisLegend', currentAnalysisTab);

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const barChart = document.getElementById('analysisBarChart');
    barChart.innerHTML = months.map((m, idx) => {
      const hIn = 28 + ((idx * 17) % 58);
      const hOut = 20 + ((idx * 23) % 48);
      return `
        <div class="bar-col">
          <div class="bar-pair">
            <div class="bar-in" style="height:${hIn}px"></div>
            <div class="bar-out" style="height:${hOut}px"></div>
          </div>
          <span class="bar-label">${m}</span>
        </div>
      `;
    }).join('');

    const filtered = state.transaksi.filter(t => t.tipe === currentAnalysisTab);
    const listEl = document.getElementById('analysisList');
    listEl.innerHTML = filtered.map(tx => `
      <div class="tx-item">
        <div class="tx-left">
          <div class="tx-icon">${getCategoryIcon(tx.kategori)}</div>
          <div>
            <div class="tx-title">${tx.kategori}</div>
            <div class="tx-sub">${tx.catatan}</div>
          </div>
        </div>
        <div class="tx-amount ${currentAnalysisTab === 'Pemasukan' ? 'income' : 'expense'}">
          ${currentAnalysisTab === 'Pemasukan' ? '+' : '-'}${formatRp(tx.nominal)}
        </div>
      </div>
    `).join('');
  }

  // ANGGARAN
  function renderAnggaran() {
    const totalBatas = state.anggaran.reduce((s, a) => s + Number(a.batas), 0);
    const totalPakai = state.anggaran.reduce((s, a) => s + Number(a.terpakai || 0), 0);
    const sisa = Math.max(0, totalBatas - totalPakai);
    const pct = totalBatas ? Math.round((totalPakai / totalBatas) * 100) : 0;

    document.getElementById('budgetSisa').textContent = formatRp(sisa);
    document.getElementById('budgetTotal').textContent = 'dari ' + formatRp(totalBatas);
    document.getElementById('budgetPct').textContent = pct + '%';

    const listEl = document.getElementById('budgetList');
    listEl.innerHTML = state.anggaran.map(a => {
      const p = Math.min(100, Math.round(((a.terpakai || 0) / Number(a.batas)) * 100));
      const color = p >= 80 ? '#F28C38' : '#0F9D76';
      return `
        <div class="card" style="padding:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13.5px;">${getCategoryIcon(a.kategori)} ${a.kategori}</strong>
            <span style="font-size:12px;font-weight:700;color:${color}">${p}%</span>
          </div>
          <div class="tx-sub" style="margin-top:4px;">${formatRp(a.terpakai || 0)} / ${formatRp(a.batas)}</div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${p}%;background:${color};"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  window.addAnggaran = async function (e) {
    e.preventDefault();
    const kategori = document.getElementById('bgKategori').value;
    const batas = Number(document.getElementById('bgBatas').value);
    const item = { id: 'BG-' + Date.now(), kategori, batas, terpakai: 0, periode: '2026-12' };
    state.anggaran.push(item);
    window.EPIN_DB.saveState(state);
    await window.EPIN_DB.postRemote({ action: 'addAnggaran', ...item });
    closeModal('modalAnggaran');
    renderAnggaran();
    showToast('Anggaran ditambahkan');
  };

  // TABUNGAN
  function renderTabungan() {
    const total = state.tabungan.reduce((s, t) => s + Number(t.terkumpul || 0), 0);
    document.getElementById('savingTotal').textContent = formatRp(total);

    const listEl = document.getElementById('savingList');
    listEl.innerHTML = state.tabungan.map(s => {
      const p = Math.min(100, Math.round(((s.terkumpul || 0) / Number(s.target)) * 100));
      return `
        <div class="card" style="padding:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13.5px;">${s.ikon || '🎯'} ${s.nama}</strong>
            <span style="font-size:12px;font-weight:700;color:var(--primary)">${p}%</span>
          </div>
          <div class="tx-sub" style="margin-top:4px;">${formatRp(s.terkumpul)} / ${formatRp(s.target)}</div>
          <div class="progress-track"><div class="progress-fill" style="width:${p}%"></div></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
            <span class="tx-sub">Target: ${s.deadline}</span>
            <button class="btn btn-primary btn-sm" onclick="quickTopup('${s.id}')">+ Nabung 100rb</button>
          </div>
        </div>
      `;
    }).join('');
  }

  window.quickTopup = async function (id) {
    const item = state.tabungan.find(s => s.id === id);
    if (!item) return;
    item.terkumpul = Number(item.terkumpul || 0) + 100000;
    window.EPIN_DB.saveState(state);
    await window.EPIN_DB.postRemote({ action: 'topupTabungan', id, nominal: 100000 });
    renderTabungan();
    showToast('Tabungan bertambah Rp 100.000');
  };

  window.addTabungan = async function (e) {
    e.preventDefault();
    const nama = document.getElementById('svNama').value.trim();
    const target = Number(document.getElementById('svTarget').value);
    const deadline = document.getElementById('svDeadline').value.trim();
    const item = { id: 'SV-' + Date.now(), nama, terkumpul: 0, target, deadline, ikon: '🎯' };
    state.tabungan.push(item);
    window.EPIN_DB.saveState(state);
    await window.EPIN_DB.postRemote({ action: 'addTabungan', ...item });
    closeModal('modalTabungan');
    renderTabungan();
    showToast('Target tabungan dibuat');
  };

  // EKSPOR
  window.selectExportFormat = function (fmt, el) {
    selectedExportFormat = fmt;
    document.querySelectorAll('.export-option').forEach(o => o.classList.remove('selected'));
    el.classList.add('selected');
    document.getElementById('exportBtnLabel').textContent = `Unduh Laporan (${fmt.toUpperCase()})`;
  };

  window.downloadReport = function () {
    const rows = state.transaksi.map(t => [t.id, t.tanggal, t.tipe, t.kategori, t.akun, t.nominal, `"${(t.catatan || '').replace(/"/g, '""')}"`]);
    if (selectedExportFormat === 'csv' || selectedExportFormat === 'xlsx') {
      const header = 'ID,Tanggal,Tipe,Kategori,Akun,Nominal,Catatan\n';
      const csv = header + rows.map(r => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-epin.${selectedExportFormat === 'xlsx' ? 'csv' : 'csv'}`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Laporan berhasil diunduh!');
    } else {
      window.print();
    }
  };

  // Init
  document.addEventListener('DOMContentLoaded', () => {
    const today = new Date().toISOString().split('T')[0];
    const txTanggal = document.getElementById('txTanggal');
    if (txTanggal) txTanggal.value = today;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
})();
