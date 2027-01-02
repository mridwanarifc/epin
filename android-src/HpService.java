package id.cahyono.epindigital;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.concurrent.TimeUnit;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

/** Berjalan di latar belakang: menunggu perintah dari server lalu menjalankannya. */
public class HpService extends Service {
    private static final String EPIN_URL = "https://script.google.com/macros/s/AKfycbwiEMT1QRTMPeMtyNt89DXOxEIlyc9bz1OM0K1yLNoSPfcyf0n3gnugJNhCXTFksuXr/exec";
    static volatile String keadaan = "Belum berjalan";

    private static final OkHttpClient HTTP = new OkHttpClient.Builder().readTimeout(45, TimeUnit.SECONDS).build();
    private volatile Thread pekerja;
    private boolean depan;
    private PowerManager.WakeLock kunci;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("hp", MODE_PRIVATE);
    }

    private static final String JEDA = "epin.JEDA", LANJUT = "epin.LANJUT", STOP = "epin.STOP", TAMPIL = "epin.TAMPIL", BICARA = "epin.BICARA", DARI_LAYAR = "epin.LAYAR";

    static boolean jalan(Context c) {
        return prefs(c).getBoolean("aktif", true);
    }

    static void mulai(Context c) {
        try {
            if (jalan(c)) c.startForegroundService(new Intent(c, HpService.class));
        } catch (RuntimeException e) {
            keadaan = "Buka aplikasi Epin untuk menyalakan layanan";
        }
    }

    /** Dipanggil saat layar aplikasi terbuka: hanya dari sini mikrofon boleh dipakai di latar. */
    static void mulaiDariLayar(Context c) {
        if (jalan(c)) c.startForegroundService(new Intent(c, HpService.class).setAction(DARI_LAYAR));
    }

    /** Dinyalakan oleh pengguna: sakelar di aplikasi atau tombol di panel notifikasi. */
    static void nyalakan(Context c) {
        prefs(c).edit().putBoolean("aktif", true).putBoolean("jeda", false).apply();
        mulai(c);
        HpTile.segarkan(c);
    }

    /** Stop: layanan mati, notifikasi hilang, dan tidak hidup lagi setelah HP restart. */
    static void matikan(Context c) {
        prefs(c).edit().putBoolean("aktif", false).putBoolean("jeda", false).apply();
        keadaan = "Dimatikan";
        c.stopService(new Intent(c, HpService.class));
        MainActivity.tutup();
        HpTile.segarkan(c);
        // Cabut juga layanan aksesibilitas di OS, supaya aplikasi lain (mis. bank) tidak
        // lagi melihatnya sebagai enabled saat Epin dimatikan.
        HpAkses.matikan();
    }

    static JSONObject kirim(JSONObject body) throws Exception {
        Request r = new Request.Builder().url(EPIN_URL)
                .post(RequestBody.create(MediaType.get("text/plain"), body.toString())).build();
        try (Response res = HTTP.newCall(r).execute()) {
            if (!res.isSuccessful()) throw new IOException("HTTP " + res.code());
            return new JSONObject(res.body().string());
        }
    }

    private PendingIntent aksi(String nama, int kode) {
        return PendingIntent.getService(this, kode, new Intent(this, HpService.class).setAction(nama),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @SuppressWarnings("deprecation")
    private Notification notifikasi() {
        boolean jeda = prefs(this).getBoolean("jeda", false);
        PendingIntent buka = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(this, "hp")
                .setSmallIcon(R.drawable.hp_ikon)
                .setContentTitle(jeda ? "Epin dijeda" : "Epin berjalan")
                .setContentText(jeda ? "Perintah tidak dijalankan" : "Tekan Bicara untuk memberi perintah")
                .setContentIntent(buka)
                .setDeleteIntent(aksi(TAMPIL, 4))
                .setOnlyAlertOnce(true)
                .setOngoing(true);
        if (!jeda) {
            // Jika layar Epin sudah tertutup, Bicara membukanya lagi
            PendingIntent bicara = MainActivity.hidup() ? aksi(BICARA, 5)
                    : PendingIntent.getActivity(this, 6, new Intent(this, MainActivity.class).putExtra("bicara", true),
                    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            b.addAction(new Notification.Action.Builder(0, "Bicara", bicara).build());
        }
        b.addAction(new Notification.Action.Builder(0, jeda ? "Lanjutkan" : "Jeda", aksi(jeda ? LANJUT : JEDA, jeda ? 2 : 1)).build())
                .addAction(new Notification.Action.Builder(0, "Stop", aksi(STOP, 3)).build());
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    private void tampil(boolean dariLayar) {
        Notification n = notifikasi();
        boolean mik = dariLayar && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        if (Build.VERSION.SDK_INT >= 30 && (mik || !depan)) {
            int jenis = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
            if (mik) jenis |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            startForeground(71, n, jenis);
        } else if (!depan) {
            startForeground(71, n);
        } else {
            // Hanya memperbarui tulisan; mendaftar ulang dari latar bisa mencabut izin mikrofon
            getSystemService(NotificationManager.class).notify(71, n);
        }
        depan = true;
        boolean jeda = prefs(this).getBoolean("jeda", false);
        if (jeda) keadaan = "Dijeda";
        // CPU dijaga tetap bangun selagi tidak dijeda
        if (jeda && kunci.isHeld()) kunci.release();
        if (!jeda && !kunci.isHeld()) kunci.acquire();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        getSystemService(NotificationManager.class)
                .createNotificationChannel(new NotificationChannel("hp", "Epin berjalan", NotificationManager.IMPORTANCE_LOW));
        kunci = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "epin:hp");
        kunci.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String perintah = intent == null ? null : intent.getAction();
        tampil(DARI_LAYAR.equals(perintah));
        if (STOP.equals(perintah) || !jalan(this)) {
            matikan(this);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (JEDA.equals(perintah) || LANJUT.equals(perintah)) {
            prefs(this).edit().putBoolean("jeda", JEDA.equals(perintah)).apply();
            keadaan = "Siap";
            if (JEDA.equals(perintah)) MainActivity.jeda();
            tampil(false);
        }
        if (BICARA.equals(perintah)) MainActivity.bicara();
        HpTile.segarkan(this);
        if (pekerja == null) {
            pekerja = new Thread(this::putaran, "epin-hp");
            pekerja.start();
        }
        return START_STICKY;
    }

    private void putaran() {
        HpKontrol kontrol = new HpKontrol(this);
        long tunda = 3000;
        while (pekerja == Thread.currentThread()) {
            try {
                if (prefs(this).getBoolean("jeda", false)) {
                    try {
                        Thread.sleep(1000);
                    } catch (InterruptedException stop) {
                        return;
                    }
                    continue;
                }
                String device = prefs(this).getString("device", "");
                if (device.isEmpty()) {
                    try {
                        Thread.sleep(3000);
                    } catch (InterruptedException stop) {
                        return;
                    }
                    continue;
                }
                JSONObject r = kirim(new JSONObject().put("action", "ptHpTunggu").put("device", device));
                if ("auth".equals(r.optString("code"))) {
                    keadaan = "Sambungan diputus. Masukkan kode baru.";
                    prefs(this).edit().remove("device").apply();
                    keadaan = "Sambungan E-Pin diputus. Hubungkan ulang dengan suara.";
                    continue;
                }
                if (!"ok".equals(r.optString("status"))) throw new IOException(r.optString("message"));
                keadaan = prefs(this).getBoolean("jeda", false) ? "Dijeda" : "Tersambung";
                tunda = 3000;
                JSONArray list = r.optJSONArray("perintah");
                for (int i = 0; list != null && i < list.length(); i++) {
                    if (pekerja != Thread.currentThread()) return; // dimatikan pengguna
                    JSONObject p = list.getJSONObject(i);
                    JSONObject hasil;
                    try {
                        if (prefs(this).getBoolean("jeda", false)) throw new IllegalStateException("Epin HP sedang dijeda di ponsel");
                        hasil = kontrol.jalankan(p.getString("aksi"), p.getJSONObject("args"));
                    } catch (Exception e) {
                        hasil = new JSONObject().put("gagal", String.valueOf(e.getMessage()));
                    }
                    kirim(new JSONObject().put("action", "ptHpHasil").put("device", device)
                            .put("id", p.getString("id")).put("hasil", hasil));
                }
            } catch (Exception e) {
                keadaan = "Server tidak terjangkau, mencoba lagi";
                try {
                    Thread.sleep(tunda);
                } catch (InterruptedException stop) {
                    return;
                }
                tunda = Math.min(60000, tunda * 2);
            }
        }
    }

    @Override
    public void onDestroy() {
        Thread t = pekerja;
        pekerja = null;
        if (t != null) t.interrupt();
        if (kunci != null && kunci.isHeld()) kunci.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
