// Tampilan: pengaturan, status, teks percakapan, gerak karakter, dan panggilan nama. Protokol Xiaozhi ada di app.js.
(function () {
'use strict';
const $ = id => document.getElementById(id);
const App = window.EpinApp, A = window.Avatar;
const DASAR = {latar: 'lembayung', bingkai: 'dekat', nama: 'Epin', bangun: false, sapa: true, redam: true, subtitle: true};
let set = {...DASAR, ...A.AWAL};
try { Object.assign(set, JSON.parse(localStorage.getItem('epin.tampilan') || '{}')); } catch {}
const simpan = () => { try { localStorage.setItem('epin.tampilan', JSON.stringify(set)); } catch {} };

function terapkan(rupa) {
  document.documentElement.dataset.latar = set.latar;
  $('nama').textContent = set.nama || 'Epin';
  if (rupa) { A.atur(set); A.bingkai(set.bingkai); }
}

// ---------- menu pengaturan ----------
const PIL = {
  model: [['panjang', 'Panjang'], ['bob', 'Bob'], ['kuncir', 'Kuncir'], ['sanggul', 'Sanggul'], ['hijab', 'Hijab']],
  latar: [['lembayung', 'Lembayung'], ['senja', 'Senja'], ['laut', 'Laut'], ['kebun', 'Kebun'], ['malam', 'Malam']],
  bingkai: [['dekat', 'Dekat'], ['badan', 'Setengah badan']],
};
const tombol = (induk, teks, aktif, aksi) => {
  const b = document.createElement('button'); b.textContent = teks; b.setAttribute('aria-pressed', aktif); b.onclick = aksi; induk.append(b); return b;
};
function ubah(k, v) { set[k] = v; simpan(); terapkan(k !== 'latar'); gambarMenu(); }
function gambarMenu() {
  for (const el of document.querySelectorAll('[data-pil]')) {
    el.textContent = ''; const k = el.dataset.pil;
    for (const [v, t] of PIL[k]) tombol(el, t, set[k] === v, () => ubah(k, v));
  }
  const hijab = set.model === 'hijab';
  $('labelRambut').textContent = hijab ? 'Warna hijab' : 'Warna rambut';
  for (const el of document.querySelectorAll('[data-warna]')) {
    el.textContent = ''; const k = el.dataset.warna === 'rambut' && hijab ? 'hijab' : el.dataset.warna;
    for (const c of A.PILIHAN[k]) {
      const b = tombol(el, '', set[k] === c, () => ubah(k, c)); b.style.background = c; b.setAttribute('aria-label', k + ' ' + c);
    }
  }
  const c = document.querySelector('[data-centang]'); c.textContent = '';
  for (const [k, t] of [['kacamata', 'Kacamata'], ['anting', 'Anting'], ['jepit', 'Jepit bunga']]) tombol(c, t, set[k], () => ubah(k, !set[k]));
  $('namaIsi').value = set.nama;
  for (const k of ['bangun', 'sapa', 'redam', 'subtitle']) $(k).checked = set[k];
  $('volume').value = App.volume;
  gambarAkun();
}
$('atur').onclick = () => { gambarMenu(); $('tabir').hidden = false; };
$('tutup').onclick = () => { $('tabir').hidden = true; };
$('tabir').onclick = e => { if (e.target === $('tabir')) $('tabir').hidden = true; };
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => {
  for (const x of document.querySelectorAll('[data-tab]')) x.setAttribute('aria-pressed', x === b);
  for (const x of document.querySelectorAll('[data-isi]')) x.hidden = x.dataset.isi !== b.dataset.tab;
};
for (const k of ['bangun', 'sapa', 'redam', 'subtitle']) $(k).onchange = e => { set[k] = e.target.checked; simpan(); $('pesanBangun').textContent = ''; };
$('namaIsi').onchange = e => { set.nama = e.target.value.trim() || 'Epin'; e.target.value = set.nama; simpan(); terapkan(false); };
$('volume').oninput = e => { App.volume = +e.target.value; };
function gambarAkun(pesan) {
  const ada = App.terhubung;
  $('akun').textContent = pesan || (ada ? '✓ Terhubung ke akun E-Pin' : 'Belum terhubung. Buat kode di E-Pin → Pengaturan → Hubungkan ke EPin Portable.');
  $('sambung').hidden = ada; $('putus').hidden = !ada;
}
$('hubung').onclick = async () => {
  const kode = $('kode').value.trim();
  if (!/^\d{6}$/.test(kode)) return gambarAkun('Kode harus 6 angka.');
  gambarAkun('Menghubungkan…');
  const hasil = await App.hubungkan(kode);
  $('kode').value = ''; gambarAkun(App.terhubung ? '' : hasil);
};
$('putus').onclick = () => { App.putus(); gambarAkun(); };
$('ulang').onclick = () => { const {nama, bangun, sapa, redam, subtitle} = set; set = {...DASAR, ...A.AWAL, nama, bangun, sapa, redam, subtitle}; simpan(); terapkan(true); gambarMenu(); };
if (!window.AndroidBridge) $('pesanBangun').textContent = 'Panggil nama hanya berfungsi di aplikasi Android.';

// ---------- panggilan nama ----------
let diamSejak = 0, siaga = false, kirimTerakhir = 0;
function aturBangun(now) {
  if (!window.AndroidBridge?.wake) return;
  const boleh = set.bangun && App.powered && App.state === 'idle' && !App.game && !App.radio;
  if (!boleh) diamSejak = 0; else if (!diamSejak) diamSejak = now;
  // saat ada pesan (mis. error), beri waktu untuk dibaca lalu tetap dengarkan namanya lagi
  const mau = boleh && now - diamSejak > (App.system ? 8000 : 900);
  if (mau && !siaga) App.lepasMik(); // mikrofon harus bebas untuk pengenal suara
  // diulang berkala: aman, dan menyambung lagi setelah jeda
  if (mau !== siaga || (mau && now - kirimTerakhir > 3000)) { siaga = mau; kirimTerakhir = now; window.AndroidBridge.wake(mau, set.nama, set.redam); }
}
window.epinBangun = () => {
  siaga = false; diamSejak = 0;
  if (!App.powered || App.state !== 'idle') return;
  A.emosi('happy', 3000);
  A.sapa(); kilatPercik();
  App.bangun(set.sapa ? 'Halo ' + set.nama : null);
};
// hiasan: percikan bintang saat namanya dipanggil
function kilatPercik() {
  const el = $('percik');
  el.classList.remove('nyala'); void el.offsetWidth; el.classList.add('nyala');
}
window.epinBangunGagal = pesan => { $('pesanBangun').textContent = pesan; };

// ---------- status, teks, dan karakter ----------
const STATUS = {idle: 'Ketuk Bicara', connecting: 'Menyambungkan…', listening: 'Mendengarkan…', speaking: 'Berbicara…', activating: 'Aktivasi', starting: 'Menyiapkan…'};
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'], BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const tulis = (el, t) => { if (el.textContent !== t) el.textContent = t; };
function detak() {
  const now = performance.now(), s = App.state;
  aturBangun(now);
  const d = new Date(Date.now() + 7 * 3600e3);
  tulis($('jam'), String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'));
  tulis($('tanggal'), `${HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]}`);
  const kunci = !App.powered ? 'mati' : s === 'idle' && siaga ? 'siaga' : s;
  if ($('status').dataset.s !== kunci) $('status').dataset.s = kunci;
  if (document.body.dataset.s !== kunci) document.body.dataset.s = kunci;
  tulis($('status').lastChild, kunci === 'mati' ? 'Mati' : kunci === 'siaga' ? `Panggil "${set.nama}"` : App.thinking && s !== 'speaking' ? 'Berpikir…' : STATUS[s] || App.status);
  const layar = App.powered && (App.game || App.radio || App.system);
  $('layar').hidden = !layar;
  const chat = App.chat, tampil = !layar && App.powered && chat && set.subtitle;
  $('teks').hidden = !tampil;
  if (tampil) {
    tulis($('siapa'), s === 'speaking' ? set.nama : App.thinking ? 'Anda' : '');
    tulis($('teks').lastElementChild, chat);
  }
  $('boot').classList.toggle('dengar', s === 'listening');
  document.body.classList.toggle('mati', !App.powered);
  A.lampu(App.lamp);
  A.keadaan(!App.powered ? 'sleep' : App.thinking ? 'thinking' : s === 'connecting' ? 'thinking' : s, App.level());
}
if (window.AndroidBridge) document.documentElement.classList.add('android');
terapkan(true);
setInterval(detak, 80);
})();
