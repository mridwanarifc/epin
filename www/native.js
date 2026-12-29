(function () {
  const C = window.Capacitor;
  if (!C || !C.isNativePlatform()) return;
  // EPIN-V2: penanda versi yang terlihat di halaman login
  document.addEventListener('DOMContentLoaded', () => {
    const v = document.createElement('div');
    v.textContent = 'Versi 3';
    v.style.cssText = 'text-align:center;margin-top:12px;font-size:12px;opacity:.6';
    const l = document.getElementById('screen-login');
    if (l) l.append(v);
  });
  const { LocalNotifications: LN, Filesystem, Share, App, CapacitorHttp, SpeechRecognition: SR, TextToSpeech: TTS } = C.Plugins;
  const cfg = window.EPIN_CONFIG || {}, KEY = 'epin_native_notif', CH = 'epin';
  const $ = i => document.getElementById(i);
  if (cfg.HOSTING_URL) cfg.PROXY_URL = cfg.HOSTING_URL + 'proxy.php';

  // Izin notifikasi memakai Android, bukan Firebase
  let izin = 'default';
  const minta = async () => (izin = (await LN.requestPermissions()).display === 'granted' ? 'granted' : 'denied');
  window.Notification = { get permission() { return izin; }, requestPermission: minta };
  const siap = LN.checkPermissions().then(r => { if (r.display === 'granted') izin = 'granted'; })
    .then(() => LN.createChannel({ id: CH, name: 'Pengingat E-Pin', importance: 5, visibility: 1, vibration: true }));

  const aktif = () => localStorage.getItem(KEY) !== '0';
  let antre = Promise.resolve();
  const jadwalkan = () => (antre = antre.then(susun).catch(e => console.warn('Jadwal notifikasi:', e)));
  async function susun() {
    await siap;
    // Jadwal sholat: ambil dulu, supaya jadwal lama tidak hilang saat offline
    let sholat = [], gagal = false;
    const S = window.EPIN_JADWAL, p = window.EPIN_SHOLAT && window.EPIN_SHOLAT.prefs();
    if (S && p && p.on.length) {
      try {
        for (let h = 0; h < 7; h++) {
          const tgl = S.geser(S.kini().date, h), b = await Promise.race([S.bulan(p, tgl.slice(0, 7)), new Promise((_, x) => setTimeout(() => x(new Error('lambat')), 8000))]), hari = b.days[tgl];
          const off = { 'Asia/Makassar': '+08:00', 'Asia/Jayapura': '+09:00' }[b.tz] || '+07:00';
          if (hari) p.on.forEach(k => sholat.push([Date.parse(tgl + 'T' + hari.t[k].slice(0, 5) + ':00' + off), '🕌 Waktu ' + S.nama[k], 'Sudah masuk waktu ' + S.nama[k] + ' untuk ' + p.name]));
        }
      } catch (e) { gagal = true; console.warn('Sholat:', e); }
    }
    const lama = (await LN.getPending()).notifications.filter(n => n.id !== 9001 && !(gagal && n.id >= 5000 && n.id < 6000));
    if (lama.length) await LN.cancel({ notifications: lama.map(n => ({ id: n.id })) });
    if (izin !== 'granted') return;
    const list = [], kini = Date.now();
    const buat = (id, title, body, schedule) => list.push({ id, channelId: CH, title, body, schedule: { ...schedule, allowWhileIdle: true } });
    sholat.filter(x => x[0] > kini).forEach((x, i) => buat(5000 + i, x[1], x[2], { at: new Date(x[0]) }));
    if (aktif()) {
      // Harian: berulang terus walau aplikasi tidak dibuka
      buat(8001, 'Selamat pagi ☀️', 'Jangan lupa mengisi catatan hari ini.', { on: { hour: 6, minute: 0 } });
      buat(8002, 'Selamat malam 🌙', 'Sudahkah mengisi catatan hari ini?', { on: { hour: 20, minute: 0 } });
      const lain = [];
      const ingat = (tanggal, sebelum, jam, title, body) => sebelum.forEach(n => {
        const [h, mnt] = String(jam).split(':').map(Number);
        const d = new Date(tanggal + 'T00:00'); d.setDate(d.getDate() - n); d.setHours(h, mnt || 0, 0, 0);
        if (d > kini) lain.push([d, title, body + (n ? ' (' + n + ' hari lagi)' : ' (hari ini)')]);
      });
      const data = (window.EPIN_DB && window.EPIN_DB.data()) || {};
      const sekarang = new Date();
      for (let m = 0; m < 3; m++) {
        const awal = new Date(sekarang.getFullYear(), sekarang.getMonth() + m, 1);
        const ym = awal.getFullYear() + '-' + String(awal.getMonth() + 1).padStart(2, '0');
        const akhir = new Date(awal.getFullYear(), awal.getMonth() + 1, 0).getDate();
        (data.tagihan || []).forEach(b => {
          const hari = Math.min(Number(b.hari), akhir);
          if (!hari || String(b.lunas || '').includes(ym) || String(b.mulai || ym).slice(0, 7) > ym) return;
          ingat(ym + '-' + String(hari).padStart(2, '0'), [3, 1, 0], 8, 'Tagihan jatuh tempo', b.nama + ' Rp' + Number(b.nominal || 0).toLocaleString('id-ID'));
        });
      }
      const P = window.EPIN_PENGINGAT ? window.EPIN_PENGINGAT() : { due: [], event: [], obat: [] };
      P.due.forEach(x => ingat(x.date, [30, 7, 1, 0], 9, 'Pengingat ' + x.type, x.name || x.type));
      P.event.forEach(x => ingat(x.date, [0], x.jam || 7, 'Acara hari ini', x.name || x.title || x.text || 'Cek kalender E-Pin'));
      (P.tugas || []).forEach(x => ingat(x.tanggal, [0], x.jam || 7, 'Pengingat tugas', x.text));
      lain.sort((a, b) => a[0] - b[0]).slice(0, 200).forEach((x, i) => buat(1000 + i, x[1], x[2], { at: x[0] }));
      P.obat.forEach((o, i) => {
        const [hour, minute] = String(o.time || '').split(':').map(Number);
        if (Number.isInteger(hour) && Number.isInteger(minute)) buat(8100 + i, 'Waktunya minum obat', o.name, { on: { hour, minute } });
      });
    }
    if (list.length) await LN.schedule({ notifications: list });
  }
  window.EPIN_NOTIF = { ulang: jadwalkan, sholat: jadwalkan, lepas: async () => { if (window.EPIN_SHOLAT) window.EPIN_SHOLAT.matikan(); await jadwalkan(); } };

  // Suara: WebView Android tidak punya Web Speech API
  window.SpeechRecognition = class {
    async start() {
      try {
        await SR.requestPermissions();
        const r = await SR.start({ language: 'id-ID', partialResults: false, popup: false });
        if (!this.batal && r.matches && r.matches[0] && this.onresult) this.onresult({ results: [[{ transcript: r.matches[0] }]] });
      } catch (e) { if (this.onerror) this.onerror({ error: 'no-speech' }); }
      if (!this.batal && this.onend) this.onend();
    }
    stop() { SR.stop().catch(() => {}); }
    abort() { this.batal = true; SR.stop().catch(() => {}); }
  };
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  let suara = Promise.resolve(), sesi = 0;
  const tts = {
    speak(u) { const s = sesi; suara = suara.then(() => s === sesi && TTS.speak({ text: u.text, lang: 'id-ID' }).then(() => s === sesi && u.onend && u.onend())).catch(() => {}); },
    cancel() { sesi++; suara = Promise.resolve(); TTS.stop().catch(() => {}); },
    getVoices: () => [], resume() {}, pause() {}
  };
  Object.defineProperty(window, 'speechSynthesis', { value: tts, configurable: true });

  window.EPIN_NATIVE = {
    json: async url => { const r = await CapacitorHttp.get({ url }); return typeof r.data === 'string' ? JSON.parse(r.data) : r.data; },
    async simpan(name, bytes, mime) {
      const url = await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(new Blob([bytes], { type: mime })); });
      const r = await Filesystem.writeFile({ path: name, data: url.split(',')[1], directory: 'CACHE' });
      await Share.share({ title: name, files: [r.uri] }).catch(() => {});
    }
  };

  let tekan = 0;
  App.addListener('backButton', ({ canGoBack }) => {
    const buka = [...document.querySelectorAll('.modal-backdrop.open')].pop();
    if (buka) return window.closeModal(buka.id);
    const layar = (document.querySelector('.screen.active') || {}).id;
    const utama = ['screen-dashboard', 'screen-login'].includes(layar);
    if (!utama) return canGoBack ? history.back() : window.navigate('dashboard');
    // Di layar utama: perlu dua kali tekan untuk keluar
    if (Date.now() - tekan < 2000) return App.minimizeApp();
    tekan = Date.now();
    const t = document.createElement('div');
    t.textContent = 'Tekan sekali lagi untuk keluar';
    t.style.cssText = 'position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:99999;background:#222;color:#fff;padding:10px 16px;border-radius:99px;font-size:14px;white-space:nowrap';
    document.body.append(t);
    setTimeout(() => t.remove(), 2000);
  });
  // Ambil data terbaru dari server (termasuk yang dibuat lewat suara), lalu susun jadwal
  const sinkron = () => Promise.resolve(window.EPIN_SINKRON && window.EPIN_SINKRON()).catch(e => console.warn(e)).then(jadwalkan);
  App.addListener('resume', sinkron);

  window.addEventListener('load', () => {
    const btn = $('notifToggle'), test = $('notifTest'), info = $('notifInfo');
    const tulis = t => { const e = info && (info.querySelector('span') || info); if (e) e.textContent = t; };
    const paint = () => {
      const on = aktif() && izin === 'granted';
      if (test) test.hidden = !on;
      if (btn) btn.textContent = on ? 'Matikan notifikasi' : 'Aktifkan notifikasi';
      tulis(on ? 'Aktif: pukul 06.00, 20.00, serta menjelang jatuh tempo.' : 'Notifikasi pengingat belum aktif.');
    };
    if (btn) btn.onclick = async () => {
      const on = aktif() && izin === 'granted';
      if (!on && await minta() !== 'granted') { tulis('Izin ditolak. Aktifkan di Pengaturan Android.'); return; }
      localStorage.setItem(KEY, on ? '0' : '1'); await jadwalkan(); paint();
    };
    if (test) test.onclick = async () => {
      await LN.schedule({ notifications: [{ id: 9001, channelId: CH, title: 'Tes E-Pin', body: 'Notifikasi lokal berhasil.', schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] });
      tulis('Tes akan muncul dalam 5 detik.');
    };
    siap.then(() => izin === 'granted' || minta()).then(() => { paint(); jadwalkan(); sinkron(); });
    let cap = '', akun = '';
    setInterval(() => {
      const email = (window.EPIN_DB && (window.EPIN_DB.account() || {}).email) || '';
      if (email !== akun) { akun = email; if (email) sinkron(); } const n = JSON.stringify([window.EPIN_DB && window.EPIN_DB.data().tagihan, window.EPIN_PENGINGAT && window.EPIN_PENGINGAT()]); if (n !== cap) { cap = n; jadwalkan(); } }, 15000);
  });
})();
