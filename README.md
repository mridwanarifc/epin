# E-Pin — Aplikasi Android APK (Build Otomatis via GitHub)

Project ini sudah dikonfigurasi dengan **Capacitor + GitHub Actions** agar Anda bisa langsung mendapatkan file **`.apk`** tanpa perlu menginstal Android Studio di komputer.

## 1. Hubungkan ke Google Sheet Anda
1. Buat salinan Google Sheet sebagai cadangan.
2. **Ekstensi → Apps Script**, ganti isi `Code.gs` dengan `google-apps-script/Code.gs`.
3. Jalankan `setupSheets()` sekali dan setujui izinnya (termasuk kirim email untuk "lupa kata sandi").
4. **Deploy → Manage deployments → ikon pensil → Version: New version → Deploy**. URL tetap sama, jadi `config.js` tidak perlu diubah. Arsipkan deployment lain kalau ada.
5. Daftar atau masuk di aplikasi.
6. Untuk mengambil data versi lama: isi `EMAIL_PEMILIK` di `Code.gs`, simpan, jalankan `klaimDataLama()`. Data muncul otomatis saat aplikasi dibuka.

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

## 4. Kunci tanda tangan tetap (disarankan)
Tanpa ini, setiap build memakai kunci baru sehingga APK baru tidak bisa menimpa yang lama.
```bash
keytool -genkeypair -keystore debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=E-Pin"
base64 -w0 debug.keystore
```
Simpan hasil `base64` sebagai secret `DEBUG_KEYSTORE_BASE64` di **Settings → Secrets and variables → Actions**. Jangan unggah file kuncinya ke repository.
