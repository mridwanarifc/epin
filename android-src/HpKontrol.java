package id.cahyono.epindigital;

import android.Manifest;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.AlarmClock;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.telecom.TelecomManager;
import android.telephony.SmsManager;
import android.view.KeyEvent;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Menjalankan satu perintah dari Epin di HP. */
final class HpKontrol {
    private final Context c;
    private final Handler utama = new Handler(Looper.getMainLooper());
    private MediaPlayer dering;

    HpKontrol(Context c) {
        this.c = c;
    }

    private static IllegalStateException gagal(String pesan) {
        return new IllegalStateException(pesan);
    }

    private void perluIzin(String izin, String nama) {
        if (c.checkSelfPermission(izin) != PackageManager.PERMISSION_GRANTED) {
            throw gagal("Izin " + nama + " belum diberikan. Buka Pengaturan E-Pin > Kendali HP.");
        }
    }

    private static HpNotif notif() {
        HpNotif n = HpNotif.aktif;
        if (n == null) throw gagal("Akses notifikasi belum aktif. Buka Pengaturan E-Pin > Kendali HP.");
        return n;
    }

    JSONObject jalankan(String aksi, JSONObject a) throws Exception {
        String id = a.optString("id"), tujuan = a.optString("tujuan").trim(), pesan = a.optString("pesan").trim();
        String nilai = a.optString("nilai").trim();
        switch (aksi) {
            case "notifikasi": return notif().daftar(a.optString("aplikasi"), a.optString("kata"));
            case "hapus_notifikasi": return notif().hapus(id);
            case "balas": return notif().balas(id, pesan);
            case "sms": return sms(tujuan, pesan);
            case "wa": return wa(tujuan, pesan);
            case "telepon": return telepon(tujuan);
            case "jawab_telepon":
            case "tutup_telepon": return panggilan(aksi.equals("jawab_telepon"));
            case "media": return media(nilai.toLowerCase());
            case "volume": return volume(nilai.toLowerCase());
            case "mode": return mode(nilai.toLowerCase());
            case "senter": return senter(!nilai.equalsIgnoreCase("mati"));
            case "cari": return cari(!nilai.equalsIgnoreCase("mati"));
            case "status": return status();
            case "buka": return buka(nilai);
            case "daftar_aplikasi": return new JSONObject().put("aplikasi", new JSONArray(aplikasi().keySet()));
            case "alarm": return alarm(nilai);
            case "timer": return timer(nilai);
            case "navigasi":
                if (nilai.isEmpty()) throw gagal("Sebutkan tujuan");
                return tampilkan(new Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=" + Uri.encode(nilai))), "navigasi ke " + nilai);
            case "foto": return foto(nilai.toLowerCase());
            case "layar": return akses().layar();
            case "tekan": return akses().tekan(nilai, a.has("dikonfirmasi"));
            case "ketik": return akses().ketik(nilai);
            case "geser": return akses().geser(nilai.toLowerCase());
            case "kembali":
            case "beranda": return akses().navigasiSistem(aksi);
            default: throw gagal("Aksi belum didukung aplikasi ini");
        }
    }

    private static HpAkses akses() {
        HpAkses s = HpAkses.aktif;
        if (s == null) throw gagal("Aksesibilitas belum aktif. Buka Pengaturan E-Pin > Kendali HP.");
        return s;
    }

    private JSONObject foto(String kamera) throws Exception {
        perluIzin(Manifest.permission.CAMERA, "kamera");
        if (Build.VERSION.SDK_INT < 29) throw gagal("Foto perlu Android 10 ke atas");
        CountDownLatch tunggu = new CountDownLatch(1);
        HpFoto.hasil = null;
        HpFoto.galat = null;
        HpFoto.selesai = tunggu;
        tampilkan(new Intent(c, HpFoto.class).putExtra("kamera", kamera), "kamera");
        if (!tunggu.await(10, TimeUnit.SECONDS) || HpFoto.hasil == null) {
            throw gagal(HpFoto.galat != null ? HpFoto.galat : "Kamera tidak terbuka. Cek izin tampil di atas aplikasi lain.");
        }
        return new JSONObject().put("foto_tersimpan_di_galeri_hp", HpFoto.hasil);
    }

    /* ---------- Kontak, SMS, telepon, WA ---------- */
    private String nomor(String tujuan) throws Exception {
        if (tujuan.isEmpty()) throw gagal("Sebutkan nama kontak atau nomor");
        if (tujuan.matches("\\+?[0-9 ()-]{3,20}")) return tujuan.replaceAll("[^0-9+]", "");
        perluIzin(Manifest.permission.READ_CONTACTS, "kontak");
        Map<String, String> hasil = new LinkedHashMap<>();
        Map<String, String> persis = new LinkedHashMap<>();
        Uri uri = ContactsContract.CommonDataKinds.Phone.CONTENT_URI;
        String[] kolom = {ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER};
        try (Cursor k = c.getContentResolver().query(uri, kolom, kolom[0] + " LIKE ?", new String[]{"%" + tujuan + "%"}, kolom[0])) {
            while (k != null && k.moveToNext()) {
                // Nomor yang sama dengan format 08 dan +62 dianggap satu
                String no = k.getString(1).replaceAll("[^0-9+]", "").replaceFirst("^\\+62", "0");
                hasil.put(no, k.getString(0));
                if (k.getString(0).equalsIgnoreCase(tujuan)) persis.put(no, k.getString(0));
            }
        }
        if (!persis.isEmpty()) hasil = persis;
        if (hasil.size() == 1) return hasil.keySet().iterator().next();
        if (hasil.isEmpty()) throw gagal("Kontak " + tujuan + " tidak ditemukan");
        StringBuilder s = new StringBuilder();
        int i = 0;
        for (Map.Entry<String, String> e : hasil.entrySet()) {
            if (i++ == 6) break;
            s.append(e.getValue()).append(' ').append(e.getKey()).append("; ");
        }
        throw gagal("Ada beberapa nomor: " + s + "Tanyakan yang mana, lalu kirim nomornya sebagai tujuan.");
    }

    private JSONObject sms(String tujuan, String pesan) throws Exception {
        perluIzin(Manifest.permission.SEND_SMS, "SMS");
        if (pesan.isEmpty()) throw gagal("Isi pesan kosong");
        String no = nomor(tujuan);
        SmsManager m = Build.VERSION.SDK_INT >= 31 ? c.getSystemService(SmsManager.class) : SmsManager.getDefault();
        m.sendMultipartTextMessage(no, null, m.divideMessage(pesan), null, null);
        return new JSONObject().put("sms_diserahkan_ke_sistem", no);
    }

    private JSONObject wa(String tujuan, String pesan) throws Exception {
        if (pesan.isEmpty()) throw gagal("Isi pesan kosong");
        String no = nomor(tujuan).replace("+", "").replaceFirst("^0", "62");
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + no + "?text=" + Uri.encode(pesan)));
        String paket = null;
        for (String p : new String[]{"com.whatsapp", "com.whatsapp.w4b"}) {
            if (paket == null && c.getPackageManager().getLaunchIntentForPackage(p) != null) paket = p;
        }
        if (paket == null) throw gagal("WhatsApp tidak terpasang");
        i.setPackage(paket);
        HpAkses s = HpAkses.aktif;
        if (s == null) return tampilkan(i, "BELUM terkirim: chat WA dibuka, tekan kirim di HP, atau aktifkan Aksesibilitas di Pengaturan E-Pin > Kendali HP");
        s.pastikanTerbuka();
        tampilkan(i, "WhatsApp");
        if (!s.kirimWa(paket, pesan)) throw gagal("Tidak terkirim otomatis. Periksa chat WA di HP.");
        return new JSONObject().put("tombol_kirim_wa_ditekan", no);
    }

    private JSONObject telepon(String tujuan) throws Exception {
        perluIzin(Manifest.permission.CALL_PHONE, "telepon");
        String no = nomor(tujuan);
        c.getSystemService(TelecomManager.class).placeCall(Uri.fromParts("tel", no, null), null);
        return new JSONObject().put("menelepon", no);
    }

    @SuppressWarnings("deprecation")
    private JSONObject panggilan(boolean jawab) throws Exception {
        perluIzin(Manifest.permission.ANSWER_PHONE_CALLS, "angkat telepon");
        if (Build.VERSION.SDK_INT < 26) throw gagal("Perlu Android 8 ke atas");
        TelecomManager t = c.getSystemService(TelecomManager.class);
        if (jawab) {
            t.acceptRingingCall();
        } else {
            if (Build.VERSION.SDK_INT < 28) throw gagal("Versi Android ini tidak bisa menutup telepon");
            t.endCall();
        }
        return new JSONObject().put(jawab ? "telepon_dijawab" : "telepon_ditutup", true);
    }

    /* ---------- Suara, senter, cari HP, status ---------- */
    private JSONObject media(String nilai) throws Exception {
        int key;
        switch (nilai) {
            case "putar": case "lanjut": case "play": key = KeyEvent.KEYCODE_MEDIA_PLAY; break;
            case "jeda": case "pause": key = KeyEvent.KEYCODE_MEDIA_PAUSE; break;
            case "berikut": case "berikutnya": case "next": key = KeyEvent.KEYCODE_MEDIA_NEXT; break;
            case "sebelumnya": key = KeyEvent.KEYCODE_MEDIA_PREVIOUS; break;
            case "stop": key = KeyEvent.KEYCODE_MEDIA_STOP; break;
            default: throw gagal("nilai media: putar, jeda, berikutnya, sebelumnya, stop");
        }
        AudioManager am = c.getSystemService(AudioManager.class);
        am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, key));
        am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, key));
        return new JSONObject().put("media", nilai);
    }

    private JSONObject volume(String nilai) throws Exception {
        AudioManager am = c.getSystemService(AudioManager.class);
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        int kini = am.getStreamVolume(AudioManager.STREAM_MUSIC);
        int baru;
        if (nilai.equals("naik")) baru = kini + Math.max(1, max / 5);
        else if (nilai.equals("turun")) baru = kini - Math.max(1, max / 5);
        else if (nilai.equals("bisu")) baru = 0;
        else if (nilai.matches("\\d{1,3}%?")) baru = Math.round(Integer.parseInt(nilai.replace("%", "")) * max / 100f);
        else throw gagal("nilai volume: naik, turun, bisu, atau 0-100");
        baru = Math.max(0, Math.min(max, baru));
        am.setStreamVolume(AudioManager.STREAM_MUSIC, baru, AudioManager.FLAG_SHOW_UI);
        return new JSONObject().put("volume_persen", Math.round(baru * 100f / max));
    }

    private JSONObject mode(String nilai) throws Exception {
        int m = nilai.equals("dering") ? AudioManager.RINGER_MODE_NORMAL : nilai.equals("getar") ? AudioManager.RINGER_MODE_VIBRATE
                : nilai.equals("senyap") ? AudioManager.RINGER_MODE_SILENT : -1;
        if (m < 0) throw gagal("nilai mode: dering, getar, senyap");
        if (!c.getSystemService(NotificationManager.class).isNotificationPolicyAccessGranted()) {
            throw gagal("Izin Jangan Ganggu belum diberikan. Buka Pengaturan E-Pin > Kendali HP.");
        }
        c.getSystemService(AudioManager.class).setRingerMode(m);
        return new JSONObject().put("mode", nilai);
    }

    private JSONObject senter(boolean nyala) throws Exception {
        CameraManager cm = c.getSystemService(CameraManager.class);
        for (String id : cm.getCameraIdList()) {
            if (Boolean.TRUE.equals(cm.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE))) {
                cm.setTorchMode(id, nyala);
                return new JSONObject().put("senter", nyala ? "nyala" : "mati");
            }
        }
        throw gagal("HP ini tidak punya lampu senter");
    }

    private void berhentiDering() {
        if (dering != null) dering.release();
        dering = null;
    }

    private JSONObject cari(boolean nyala) throws Exception {
        utama.post(() -> {
            utama.removeCallbacksAndMessages(null);
            berhentiDering();
            if (!nyala) return;
            try {
                AudioManager am = c.getSystemService(AudioManager.class);
                int lama = am.getStreamVolume(AudioManager.STREAM_ALARM);
                am.setStreamVolume(AudioManager.STREAM_ALARM, am.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0);
                MediaPlayer p = new MediaPlayer();
                p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
                p.setDataSource(c, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
                p.setLooping(true);
                p.prepare();
                p.start();
                dering = p;
                utama.postDelayed(() -> {
                    berhentiDering();
                    am.setStreamVolume(AudioManager.STREAM_ALARM, lama, 0);
                }, 30000);
            } catch (Exception e) {
                berhentiDering();
            }
        });
        return new JSONObject().put("dering", nyala ? "berbunyi 30 detik" : "dihentikan");
    }

    private JSONObject status() throws Exception {
        BatteryManager b = c.getSystemService(BatteryManager.class);
        Intent s = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        AudioManager am = c.getSystemService(AudioManager.class);
        return new JSONObject().put("baterai_persen", b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY))
                .put("sedang_diisi", s != null && s.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0)
                .put("terkunci", c.getSystemService(KeyguardManager.class).isKeyguardLocked())
                .put("mode", am.getRingerMode() == AudioManager.RINGER_MODE_SILENT ? "senyap"
                        : am.getRingerMode() == AudioManager.RINGER_MODE_VIBRATE ? "getar" : "dering")
                .put("musik_diputar", am.isMusicActive());
    }

    /* ---------- Membuka aplikasi ---------- */
    private Map<String, String> aplikasi() {
        Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> list = c.getPackageManager().queryIntentActivities(i, 0);
        Map<String, String> out = new java.util.TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (ResolveInfo r : list) out.put(r.loadLabel(c.getPackageManager()).toString(), r.activityInfo.packageName);
        return out;
    }

    private JSONObject tampilkan(Intent i, String keterangan) throws Exception {
        if (!Settings.canDrawOverlays(c)) {
            throw gagal("Izin tampil di atas aplikasi lain belum diberikan. Buka Pengaturan E-Pin > Kendali HP.");
        }
        c.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        JSONObject out = new JSONObject().put("dibuka", keterangan);
        if (c.getSystemService(KeyguardManager.class).isKeyguardLocked()) out.put("catatan", "HP terkunci, buka kuncinya untuk melihat");
        return out;
    }

    private JSONObject buka(String nama) throws Exception {
        String q = nama.toLowerCase();
        if (q.isEmpty()) throw gagal("Sebutkan nama aplikasi");
        String paket = null, label = null;
        for (Map.Entry<String, String> e : aplikasi().entrySet()) {
            String x = e.getKey().toLowerCase();
            if (x.equals(q) || (paket == null && x.contains(q))) {
                label = e.getKey();
                paket = e.getValue();
                if (x.equals(q)) break;
            }
        }
        if (paket == null) throw gagal("Aplikasi " + nama + " tidak ditemukan");
        // Aplikasi keuangan tidak dibuka dari jarak jauh
        if (HpFilter.aplikasiDiblokir(paket, label)) throw gagal("Aplikasi keuangan dan keamanan diblokir");
        return tampilkan(c.getPackageManager().getLaunchIntentForPackage(paket), label);
    }

    private JSONObject alarm(String jam) throws Exception {
        if (!jam.matches("([01]?\\d|2[0-3])[:.][0-5]\\d")) throw gagal("nilai alarm berbentuk HH:MM");
        String[] p = jam.split("[:.]");
        Intent i = new Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, Integer.parseInt(p[0]))
                .putExtra(AlarmClock.EXTRA_MINUTES, Integer.parseInt(p[1])).putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        return tampilkan(i, "alarm " + jam);
    }

    private JSONObject timer(String menit) throws Exception {
        if (!menit.matches("\\d{1,4}") || Integer.parseInt(menit) < 1 || Integer.parseInt(menit) > 1440) {
            throw gagal("nilai timer adalah menit, 1 sampai 1440");
        }
        Intent i = new Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, Integer.parseInt(menit) * 60)
                .putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        return tampilkan(i, "timer " + menit + " menit");
    }
}
