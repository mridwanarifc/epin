// Pengaturan > Kendali HP: izin dan sakelar untuk perintah dari Epin Portable (hanya di aplikasi Android)
(function () {
'use strict';
const C = window.Capacitor;
if (!C || !C.isNativePlatform() || !C.Plugins.EpinHp) return;
const Hp = C.Plugins.EpinHp, $ = id => document.getElementById(id);
const ikon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IZIN = [
  ['notif', 'Tampilkan notifikasi', 'Penanda bahwa kendali HP sedang aktif', '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 8H4c0-1 2-2 2-8M10 21h4"/>'],
  ['akses', 'Akses notifikasi', 'Membacakan dan membalas WA, SMS, email', '<path d="M4 5h16v11H9l-5 4zM8 9h8M8 12h5"/>', true],
  ['aksesibilitas', 'Aksesibilitas', 'Kirim WA otomatis dan menekan tombol', '<path d="M9 11V5a1.5 1.5 0 0 1 3 0v5l5 1.4a2 2 0 0 1 1.4 2.3L17.5 20H11l-5-6c-.8-1.2.7-2.4 1.8-1.4L9 14"/>', true],
  ['kontak', 'Kontak', 'Mencari nomor dari nama', '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>'],
  ['telepon', 'SMS & telepon', 'Mengirim SMS, menelepon, angkat panggilan', '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4c0 1-1 2-2 2C10 20 4 14 3 6c0-1 1-2 2-2"/>'],
  ['kamera', 'Kamera', 'Mengambil foto', '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>'],
  ['overlay', 'Tampil di atas aplikasi', 'Membuka aplikasi, alarm, navigasi', '<rect x="3" y="3" width="13" height="13" rx="2"/><path d="M8 21h11a2 2 0 0 0 2-2V8"/>'],
  ['senyap', 'Jangan Ganggu', 'Mengganti mode dering atau senyap', '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>'],
  ['baterai', 'Tanpa penghemat baterai', 'Agar tetap hidup di latar belakang', '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M22 11v2M7 10v4M11 10v4"/>'],
];

const gaya = document.createElement('style');
gaya.textContent = `
#modalKendali .modal-sheet{max-height:94vh;padding-bottom:calc(28px + env(safe-area-inset-bottom))}
#modalKendali svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.kd-hero{border-radius:22px;padding:18px;color:#fff;background:linear-gradient(135deg,#334155,#64748b);transition:background .3s}
.kd-hero.hidup{background:linear-gradient(135deg,#6d4aff,#3b82f6 55%,#14b8a6)}
.kd-hero.jeda{background:linear-gradient(135deg,#b45309,#f59e0b)}
.kd-atas{display:flex;align-items:center;gap:14px}
.kd-orb{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;background:#ffffff2e;flex:none}
.hidup .kd-orb{animation:kd 2s infinite}
@keyframes kd{0%{box-shadow:0 0 0 0 #ffffff80}80%,100%{box-shadow:0 0 0 14px #fff0}}
.kd-atas b{display:block;font-size:17px}
.kd-atas small{display:block;opacity:.88;font-size:12.5px;line-height:1.4}
.kd-atas>div:nth-child(2){flex:1}
.kd-saklar{appearance:none;-webkit-appearance:none;width:54px;height:32px;border-radius:99px;background:#0004;position:relative;flex:none;cursor:pointer;transition:background .2s}
.kd-saklar::after{content:"";position:absolute;top:3px;left:3px;width:26px;height:26px;border-radius:50%;background:#fff;transition:left .2s}
.kd-saklar:checked{background:#ffffff66}
.kd-saklar:checked::after{left:25px}
.kd-alur{display:flex;justify-content:space-between;align-items:center;gap:4px;margin-top:16px;font-size:11.5px;font-weight:700}
.kd-alur span{padding:6px 10px;border-radius:99px;background:#ffffff26}
.kd-judul{display:flex;justify-content:space-between;align-items:center;margin:18px 0 8px;font-weight:800;font-size:14px}
.kd-judul small{color:var(--text-muted);font-weight:600}
.kd-garis{height:6px;border-radius:9px;background:var(--border);overflow:hidden;margin-bottom:6px}
.kd-garis i{display:block;height:100%;background:#14b8a6;transition:width .3s}
.kd-baris{display:flex;align-items:center;gap:12px;padding:11px 0;border-bottom:1px solid var(--border)}
.kd-baris .kd-ik{width:40px;height:40px;border-radius:13px;display:grid;place-items:center;background:#8b5cf61f;color:#7c3aed;flex:none}
.kd-baris>div{flex:1;min-width:0}
.kd-baris b{display:block;font-size:14px}
.kd-baris small{display:block;color:var(--text-muted);font-size:12px;line-height:1.35}
.kd-baris button{border:0;border-radius:99px;padding:8px 14px;font-weight:700;font-size:12.5px;background:#7c3aed;color:#fff;flex:none}
.kd-baris button.ok{background:#14b8a624;color:#0d9488}
.kd-baris button:disabled{background:var(--border);color:var(--text-muted)}
.kd-bantu{position:relative;margin-top:14px;padding:16px;border-radius:18px;background:#f59e0b17;border:1px solid #f59e0b40;font-size:13px;line-height:1.7}
.kd-bantu>b{display:block;font-size:14px;padding-right:30px}
#modalKendali .kd-bantu>svg{position:absolute;top:16px;right:16px;color:#a16207}
.kd-bantu ol{padding-left:20px;margin:8px 0 12px}
.kd-bantu button{display:flex;justify-content:center;align-items:center;gap:8px;width:100%;border:1px solid var(--border);border-radius:14px;padding:14px;font-weight:700;background:transparent;color:inherit}
.kd-judul.kd-ucap{justify-content:flex-start;gap:8px}
#modalKendali .kd-ucap svg{color:#1d4ed8}
.kd-contoh{display:flex;flex-wrap:wrap;gap:10px 8px}
.kd-contoh span{font-size:13px;padding:9px 15px;border-radius:99px;background:#3b82f61a;color:var(--text-main)}
.kd-tombol{display:flex;justify-content:center;align-items:center;gap:10px;width:100%;border:0;border-radius:16px;padding:18px 12px;font-weight:700;font-size:14px;background:#7c3aed;color:#fff}
.kd-aman{display:flex;align-items:center;gap:12px;margin-top:14px;padding:16px;border:1px solid var(--border);border-radius:16px;font-size:12.5px;line-height:1.55}
#modalKendali .kd-aman svg{width:26px;height:26px;color:#1e3a8a}
html[data-theme="dark"] #modalKendali :is(.kd-ucap,.kd-aman) svg{color:#93c5fd}
`;
document.head.append(gaya);

const modal = document.createElement('div');
modal.id = 'modalKendali'; modal.className = 'modal-backdrop';
modal.innerHTML = `<div class="modal-sheet">
<div class="card-header"><div class="card-title">Kendali HP</div><button type="button" class="icon-btn ghost" id="kdTutup" aria-label="Tutup"><svg class="i" aria-hidden="true"><use href="#i-x"></use></svg></button></div>
<div class="kd-hero" id="kdHero">
  <div class="kd-atas"><div class="kd-orb">${ikon('<path d="M7 2h10v20H7zM11 18h2"/>')}</div>
  <div><b id="kdNama">Nonaktif</b><small id="kdKet">Nyalakan agar Epin bisa memberi perintah ke HP ini</small></div>
  <input type="checkbox" class="kd-saklar" id="kdSaklar" aria-label="Kendali HP"></div>
  <div class="kd-alur"><span>Epin Portable</span>→<span>Server E-Pin</span>→<span>HP ini</span></div>
</div>
<div class="kd-judul">Izin <small id="kdHitung"></small></div>
<div class="kd-garis"><i id="kdGaris"></i></div>
<div id="kdDaftar"></div>
<div class="kd-bantu" id="kdBantu" hidden>${ikon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>')}<b>Muncul "App was denied access"?</b>
<ol><li>Tutup pesannya, lalu ketuk tombol di bawah.</li><li>Ketuk titik tiga (⋮) di kanan atas.</li><li>Pilih <b>Izinkan setelan terbatas</b>, lalu kembali ke sini.</li></ol>
<button type="button" id="kdInfo">Buka Info Aplikasi ${ikon('<path d="M14 4h6v6M20 4l-9 9M18 13v6H5V6h6"/>')}</button></div>
<div id="kdApl" hidden><div class="kd-judul">Aplikasi yang boleh dibacakan</div><div id="kdAplDaftar"></div></div>
<div class="kd-judul kd-ucap">${ikon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>')}Coba ucapkan ke Epin</div>
<div class="kd-contoh"><span>"Bacakan notifikasi"</span><span>"Kirim WA ke Budi: saya otw"</span><span>"Nyalakan senter HP"</span><span>"Cari HP saya"</span><span>"Ambil foto"</span></div>
<div class="kd-judul">Keamanan &amp; Privasi</div>
<button type="button" class="kd-tombol" id="kdTile">${ikon('<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 8H4c0-1 2-2 2-8M10 21h4M3 5l2-2M21 5l-2-2"/>')}Pasang tombol Start/Stop di panel notifikasi</button>
<div class="kd-aman">${ikon('<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-4.500"/>')}<span>Bank, dompet digital, autentikator, Pengaturan HP, dan pesan berisi OTP selalu diblokir demi keamanan Anda.</span></div>
</div>`;
document.body.append(modal);

const menu = [...document.querySelectorAll('.menu-row')].find(b => b.getAttribute('onclick') === 'bukaPortable()');
if (menu) {
  menu.insertAdjacentHTML('beforebegin', `<button type="button" class="menu-row" id="kdMenu"><span class="tile tone-purple">${ikon('<path d="M7 2h10v20H7zM11 18h2"/>').replace('<svg ', '<svg class="i" ')}</span><span>Kendali HP<small>Izin notifikasi, WA, dan perintah suara</small></span><svg class="i" aria-hidden="true"><use href="#i-chevron-right"></use></svg></button>`);
}

let data = null, sibuk = false, pesan = '', jadwal = 0;
const akun = () => window.EPIN_DB && window.EPIN_DB.account();
async function segarkan() {
  data = await Hp.status();
  const on = data.aktif, saklar = $('kdSaklar');
  saklar.checked = on; saklar.disabled = sibuk || !data.didukung;
  $('kdHero').className = 'kd-hero' + (on ? data.jeda ? ' jeda' : ' hidup' : '');
  $('kdNama').textContent = sibuk ? 'Menyambungkan…' : on ? data.jeda ? 'Dijeda' : 'Aktif' : 'Nonaktif';
  $('kdKet').textContent = pesan || (!data.didukung ? 'Perlu Android 8 ke atas' : on ? data.keadaan : 'Nyalakan agar Epin bisa memberi perintah ke HP ini');
  const perlu = IZIN.filter(z => !(z[4] && !data.lengkap));
  const ada = perlu.filter(z => data.izin[z[0]]).length;
  $('kdHitung').textContent = ada + ' dari ' + perlu.length + ' aktif';
  $('kdGaris').style.width = ada / perlu.length * 100 + '%';
  const tanda = IZIN.map(z => +data.izin[z[0]]).join('') + data.lengkap;
  if ($('kdDaftar').dataset.t !== tanda) {
    $('kdDaftar').dataset.t = tanda; $('kdDaftar').innerHTML = '';
    for (const [k, nama, ket, d, khusus] of IZIN) {
      const tak = khusus && !data.lengkap, beri = data.izin[k];
      const el = document.createElement('div'); el.className = 'kd-baris';
      el.innerHTML = `<span class="kd-ik">${ikon(d)}</span><div><b>${nama}</b><small>${tak ? 'Tidak ada di APK standar' : ket}</small></div><button type="button"${beri ? ' class="ok"' : ''}${tak ? ' disabled' : ''}>${tak ? '—' : beri ? '✓ Aktif' : 'Izinkan'}</button>`;
      el.querySelector('button').onclick = () => Hp.buka({izin: k}).catch(e => window.alert(e.message));
      $('kdDaftar').append(el);
    }
  }
  $('kdBantu').hidden = !(data.lengkap && data.sdk >= 33 && !(data.izin.akses && data.izin.aksesibilitas));
  $('kdApl').hidden = !data.aplikasi.length;
  const tandaApl = data.aplikasi.map(a => a.paket + a.boleh).join();
  if ($('kdAplDaftar').dataset.t !== tandaApl) {
    $('kdAplDaftar').dataset.t = tandaApl; $('kdAplDaftar').innerHTML = '';
    for (const a of data.aplikasi) {
      const el = document.createElement('label'); el.className = 'kd-baris';
      const nama = document.createElement('div'); nama.innerHTML = '<b></b>'; nama.firstChild.textContent = a.nama;
      const c = document.createElement('input'); c.type = 'checkbox'; c.checked = a.boleh; c.style.cssText = 'width:20px;height:20px';
      c.onchange = () => Hp.bolehAplikasi({paket: a.paket, boleh: c.checked});
      el.append(nama, c); $('kdAplDaftar').append(el);
    }
  }
}

// Menyambungkan otomatis memakai akun yang sedang masuk, tanpa mengetik kode
async function sambungkan() {
  const user = akun();
  if (!user || !user.token) throw new Error('Masuk akun dan sambungkan internet dulu');
  const kode = await window.EPIN_DB.api({action: 'ptCode', token: user.token});
  if (!kode || kode.status !== 'ok') throw new Error((kode && kode.message) || 'Server tidak terjangkau');
  const r = await window.EPIN_DB.api({action: 'ptPair', code: kode.code});
  if (!r || r.status !== 'ok') throw new Error((r && r.message) || 'Gagal menyambungkan');
  await Hp.sambung({device: r.device, pemilik: String(user.email).toLowerCase()});
}
$('kdSaklar').onchange = async e => {
  const on = e.target.checked; pesan = '';
  try {
    if (on && !(data && data.tersambung)) { sibuk = true; await segarkan(); await sambungkan(); }
    await Hp.aktifkan({on});
    if (on && !data.izin.notif) await Hp.buka({izin: 'notif'});
  } catch (err) { pesan = err.message; }
  sibuk = false; segarkan();
};
$('kdInfo').onclick = () => Hp.buka({izin: 'info'});
$('kdTile').onclick = () => Hp.pasangTombol().catch(e => window.alert(e.message));
const tutup = () => { window.closeModal('modalKendali'); clearInterval(jadwal); };
$('kdTutup').onclick = tutup;
modal.addEventListener('click', e => { if (e.target === modal) tutup(); });
if ($('kdMenu')) $('kdMenu').onclick = () => {
  window.closeModal('modalSettings'); window.openModal('modalKendali');
  pesan = ''; segarkan(); clearInterval(jadwal); jadwal = setInterval(segarkan, 1500);
};

// APK tanpa kontrol HP: menu Kendali HP disembunyikan.
// Dibuka dari panel notifikasi (aplikasi baru dimulai): langsung tampilkan halamannya.
Hp.status().then(d => {
  if (!d.lengkap) $('kdMenu')?.remove();
  if (d.bukaKendali) {
    window.closeModal('modalSettings'); window.openModal('modalKendali');
    pesan = ''; segarkan(); clearInterval(jadwal); jadwal = setInterval(segarkan, 1500);
  }
});

// Keluar atau ganti akun: kendali HP ikut diputus
let kosongSejak = 0;
setInterval(async () => {
  const s = await Hp.status();
  if (!s.tersambung) return;
  const user = akun(), email = user ? String(user.email).toLowerCase() : '';
  if (email === s.pemilik) { kosongSejak = 0; return; }
  if (!kosongSejak) kosongSejak = Date.now();
  else if (Date.now() - kosongSejak > 8000) { await Hp.putus(); kosongSejak = 0; }
}, 5000);
})();
