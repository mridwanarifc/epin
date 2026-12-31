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

/** Berjalan di latar belakang: menunggu perintah dari server lalu menjalankannya. */
public class HpService extends Service {
    private static final String EPIN_URL = "https://script.google.com/macros/s/AKfycbwiEMT1QRTMPeMtyNt89DXOxEIlyc9bz1OM0K1yLNoSPfcyf0n3gnugJNhCXTFksuXr/exec";
    static volatile String keadaan = "Belum berjalan";

    private static final OkHttpClient HTTP = new OkHttpClient.Builder().readTimeout(45, TimeUnit.SECONDS).build();
    private volatile Thread pekerja;
    private PowerManager.WakeLock kunci;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("hp", MODE_PRIVATE);
    }

    static void mulai(Context c) {
        if (Build.VERSION.SDK_INT >= 26 && prefs(c).getBoolean("aktif", false) && !prefs(c).getString("device", "").isEmpty()) {
            c.startForegroundService(new Intent(c, HpService.class));
        }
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
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("hp", "Kendali dari Epin", NotificationManager.IMPORTANCE_LOW));
        Notification n = new Notification.Builder(this, "hp")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("Epin HP aktif")
                .setContentText("Perangkat Epin dapat mengendalikan ponsel ini")
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, HpActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(71, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(71, n);
        kunci = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "epin:hp");
        kunci.acquire();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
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
                String device = prefs(this).getString("device", "");
                JSONObject r = kirim(new JSONObject().put("action", "ptHpTunggu").put("device", device));
                if ("auth".equals(r.optString("code"))) {
                    keadaan = "Sambungan diputus. Masukkan kode baru.";
                    prefs(this).edit().remove("device").apply();
                    stopSelf();
                    return;
                }
                if (!"ok".equals(r.optString("status"))) throw new IOException(r.optString("message"));
                keadaan = "Tersambung";
                tunda = 3000;
                JSONArray list = r.optJSONArray("perintah");
                for (int i = 0; list != null && i < list.length(); i++) {
                    if (pekerja != Thread.currentThread()) return; // dimatikan pengguna
                    JSONObject p = list.getJSONObject(i);
                    JSONObject hasil;
                    try {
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
