# E-Pin — Aplikasi Android Pencatatan Keuangan Pribadi

Aplikasi pencatatan keuangan pribadi bergaya mobile/Android (PWA — dapat langsung dipasang di layar utama Android) dengan 8 layar lengkap dan integrasi **Google Sheets** sebagai database.

## 8 Layar & Fitur
1. **Login** — Masuk dengan email/nomor HP dan kata sandi
2. **Register** — Pendaftaran akun baru
3. **Dashboard** — Total saldo, ringkasan pemasukan & pengeluaran, menu cepat, grafik donat, riwayat transaksi
4. **Catat Transaksi** — Tab Pemasukan, Pengeluaran, Transfer lengkap dengan kategori, dompet/akun, dan catatan
5. **Analisis & Grafik** — Donut chart kategori + grafik batang bulanan
6. **Anggaran & Target** — Batas anggaran bulanan dengan progress bar otomatis
7. **Tabungan & Impian** — Target tabungan dengan tombol cepat **+ Nabung 100rb**
8. **Laporan & Ekspor** — Pilih periode, format (PDF/Cetak, Excel/CSV), dan unduh laporan

## Cara Menghubungkan ke Google Sheet Anda
Spreadsheet ID Anda sudah dipasang di `google-apps-script/Code.gs` dan `assets/js/config.js`:
`1svM9g4JmkN0DZuEjZ1_JdOjVtRh6VZESZ7EsrKfWwu0`

1. Buka Google Sheet Anda → menu **Ekstensi** → **Apps Script**.
2. Salin isi file `google-apps-script/Code.gs` lalu tempel ke editor Apps Script.
3. Jalankan fungsi `setupSheets()` satu kali untuk membuat tab `Users`, `Transaksi`, `Anggaran`, dan `Tabungan`.
4. Klik **Terapkan (Deploy)** → **Deployment Baru** → pilih **Aplikasi Web (Web App)**.
   - *Jalankan sebagai*: **Saya**
   - *Yang memiliki akses*: **Siapa saja**
5. Salin **URL Aplikasi Web** yang muncul, lalu tempelkan ke `APPS_SCRIPT_URL` di file `assets/js/config.js`.

## Cara Deploy ke GitHub Pages
1. Ekstrak file ZIP ini.
2. Buat repository baru di GitHub dan upload semua file di dalamnya (termasuk folder `.github/workflows/deploy.yml`).
3. Buka **Settings → Pages → Source**, pilih **GitHub Actions**.
4. Setelah selesai, buka URL GitHub Pages Anda di browser Chrome Android lalu pilih **Tambahkan ke Layar Utama (Install App)**.
