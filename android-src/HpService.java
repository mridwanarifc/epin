package id.cahyono.epindigital;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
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

/** Menunggu perintah dari Epin Portable (lewat Apps Script) lalu menjalankannya di HP ini. */
public class HpService extends Service {
    private static final String EPIN_URL = "https://script.google.com/macros/s/AKfycbwiEMT1QRTMPeMtyNt89DXOxEIlyc9bz1OM0K1yLNoSPfcyf0n3gnugJNhCXTFksuXr/exec";
    private static final String JEDA = "epin.JEDA", LANJUT = "epin.LANJUT", STOP = "epin.STOP", TAMPIL = "epin.TAMPIL";
    static volatile String keadaan = "Belum berjalan";

    private static final OkHttpClient HTTP = new OkHttpClient.Builder().readTimeout(45, TimeUnit.SECONDS).build();
    private volatile Thread pekerja;
    private PowerManager.WakeLock kunci;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("hp", MODE_PRIVATE);
    }

    static boolean jalan(Context c) {
        return prefs(c).getBoolean("aktif", false) && !prefs(c).getString("device", "").isEmpty();
    }

    static void mulai(Context c) {
        try {
            if (Build.VERSION.SDK_INT >= 26 && jalan(c)) c.startForegroundService(new Intent(c, HpService.class));
        } catch (RuntimeException e) {
            keadaan = "Buka aplikasi E-Pin untuk menyalakan";
        }
    }

    static void nyalakan(Context c) {
        prefs(c).edit().putBoolean("aktif", true).putBoolean("jeda", false).apply();
        keadaan = "Menyambungkan…";
        mulai(c);
        HpTile.segarkan(c);
    }

    static void matikan(Context c) {
        prefs(c).edit().putBoolean("aktif", false).putBoolean("jeda", false).apply();
        keadaan = "Dimatikan";
        c.stopService(new Intent(c, HpService.class));
        HpTile.segarkan(c);
        // Cabut juga layanan aksesibilitas di OS, supaya aplikasi lain (mis. bank) tidak
        // lagi melihatnya sebagai enabled saat Epin dimatikan.
        HpAkses.matikan();
    }

    private PendingIntent aksi(String nama, int kode) {
        return PendingIntent.getService(this, kode, new Intent(this, HpService.class).setAction(nama),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @SuppressWarnings("deprecation")
    private Notification notifikasi() {
        boolean jeda = prefs(this).getBoolean("jeda", false);
        Notification.Builder b = new Notification.Builder(this, "hp")
                .setSmallIcon(R.drawable.hp_ikon)
                .setContentTitle(jeda ? "Kendali HP dijeda" : "Kendali HP aktif")
                .setContentText(jeda ? "Perintah dari Epin tidak dijalankan" : "Menunggu perintah dari Epin Portable")
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .setDeleteIntent(aksi(TAMPIL, 4))
                .addAction(new Notification.Action.Builder(0, jeda ? "Lanjutkan" : "Jeda", aksi(jeda ? LANJUT : JEDA, jeda ? 2 : 1)).build())
                .addAction(new Notification.Action.Builder(0, "Stop", aksi(STOP, 3)).build())
                .setOnlyAlertOnce(true)
                .setOngoing(true);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    private void tampil() {
        Notification n = notifikasi();
        if (Build.VERSION.SDK_INT >= 34) startForeground(71, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(71, n);
        // CPU dijaga tetap bangun selagi tidak dijeda
        boolean jeda = prefs(this).getBoolean("jeda", false);
        if (jeda) keadaan = "Dijeda";
        if (jeda && kunci.isHeld()) kunci.release();
        if (!jeda && !kunci.isHeld()) kunci.acquire();
    }

    static JSONObject kirim(JSONObject body) throws Exception {
        Request r = new Request.Builder().url(EPIN_URL)
                .post(RequestBody.create(MediaType.get("text/plain"), body.toString())).build();
        try (Response res = HTTP.newCall(r).execute()) {
            if (!res.isSuccessful()) throw new IOException("HTTP " + res.code());
            return new JSONObject(res.body().string());
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        getSystemService(NotificationManager.class)
                .createNotificationChannel(new NotificationChannel("hp", "Kendali HP", NotificationManager.IMPORTANCE_LOW));
        kunci = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "epin:hp");
        kunci.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String perintah = intent == null ? null : intent.getAction();
        tampil();
        if (STOP.equals(perintah) || !jalan(this)) {
            matikan(this);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (JEDA.equals(perintah) || LANJUT.equals(perintah)) {
            prefs(this).edit().putBoolean("jeda", JEDA.equals(perintah)).apply();
            keadaan = "Menyambungkan…";
            tampil();
        }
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
                    Thread.sleep(1000);
                    continue;
                }
                String device = prefs(this).getString("device", "");
                JSONObject r = kirim(new JSONObject().put("action", "ptHpTunggu").put("device", device));
                if ("auth".equals(r.optString("code"))) {
                    prefs(this).edit().remove("device").apply();
                    matikan(this);
                    keadaan = "Sambungan diputus. Nyalakan lagi untuk menyambung.";
                    stopSelf();
                    return;
                }
                if (!"ok".equals(r.optString("status"))) {
                    String pesan = r.optString("message");
                    keadaan = pesan.contains("tidak dikenali")
                            ? "Apps Script belum diperbarui. Deploy Code.gs terbaru." : "Server menolak: " + pesan;
                    Thread.sleep(15000);
                    continue;
                }
                keadaan = prefs(this).getBoolean("jeda", false) ? "Dijeda" : "Menunggu perintah";
                tunda = 3000;
                JSONArray list = r.optJSONArray("perintah");
                for (int i = 0; list != null && i < list.length(); i++) {
                    if (pekerja != Thread.currentThread()) return; // dimatikan pengguna
                    JSONObject p = list.getJSONObject(i);
                    JSONObject hasil;
                    try {
                        if (prefs(this).getBoolean("jeda", false)) throw new IllegalStateException("Kendali HP sedang dijeda");
                        hasil = kontrol.jalankan(p.getString("aksi"), p.getJSONObject("args"));
                    } catch (Exception e) {
                        hasil = new JSONObject().put("gagal", String.valueOf(e.getMessage()));
                    }
                    kirim(new JSONObject().put("action", "ptHpHasil").put("device", device)
                            .put("id", p.getString("id")).put("hasil", hasil));
                }
            } catch (InterruptedException stop) {
                return;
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
