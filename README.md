# E-Pin — Aplikasi Android APK (Build Otomatis via GitHub)

Project ini sudah dikonfigurasi dengan **Capacitor + GitHub Actions** agar Anda bisa langsung mendapatkan file **`.apk`** tanpa perlu menginstal Android Studio di komputer.

## 1. Hubungkan ke Google Sheet Anda
Spreadsheet ID Anda sudah dipasang di `google-apps-script/Code.gs` dan `www/assets/js/config.js`:
`1svM9g4JmkN0DZuEjZ1_JdOjVtRh6VZESZ7EsrKfWwu0`

1. Buka Google Sheet Anda → **Ekstensi → Apps Script**.
2. Tempel isi file `google-apps-script/Code.gs`, lalu jalankan fungsi `setupSheets()` sekali.
3. Klik **Terapkan (Deploy) → Deployment Baru → Aplikasi Web**.
   - *Execute as*: **Me (Saya)**
   - *Who has access*: **Anyone (Siapa saja)**
4. Salin **URL Aplikasi Web** yang muncul, lalu tempelkan ke `APPS_SCRIPT_URL` di file `www/assets/js/config.js`.

## 2. Cara Mendapatkan File `.apk` dari GitHub
1. Ekstrak file ZIP ini dan upload **semua file & foldernya** (termasuk `.github/workflows/build-apk.yml`) ke repository GitHub Anda.
2. Buka tab **Actions** di repository GitHub Anda.
3. Klik workflow **Build Android APK (E-Pin)** yang sedang berjalan (tunggu ±3–5 menit hingga centang hijau).
4. Klik hasil run tersebut → gulir ke bawah ke bagian **Artifacts** → klik **`E-Pin-Android-APK`** untuk mengunduh file `app-debug.apk`.
5. Kirim file `.apk` tersebut ke HP Android Anda lalu instal.

## 3. Build APK Secara Lokal (Opsional jika punya Android Studio)
```bash
npm install
npx cap add android
npx cap sync android
npx cap open android
```
Lalu di Android Studio pilih **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
