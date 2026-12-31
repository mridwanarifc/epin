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

/** Menjaga asisten suara tetap hidup di latar belakang, dengan tombol Bicara, Jeda, dan Stop di notifikasi. */
public class SuaraService extends Service {
    private static final String LAYAR = "suara.LAYAR", BICARA = "suara.BICARA", JEDA = "suara.JEDA", LANJUT = "suara.LANJUT", STOP = "suara.STOP";
    private static final int ID = 72;
    private PowerManager.WakeLock kunci;
    private boolean depan;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("suara", MODE_PRIVATE);
    }

    static boolean jalan(Context c) {
        return prefs(c).getBoolean("aktif", false);
    }

    static boolean dijeda(Context c) {
        return prefs(c).getBoolean("jeda", false);
    }

    /** Hanya dipanggil selagi layar asisten terlihat: dari situ mikrofon boleh dipakai di latar. */
    static void mulaiDariLayar(Context c) {
        prefs(c).edit().putBoolean("aktif", true).apply();
        try {
            c.startForegroundService(new Intent(c, SuaraService.class).setAction(LAYAR));
        } catch (RuntimeException ignored) {
            // Android menolak; dicoba lagi saat layar dibuka
        }
    }

    static void matikan(Context c) {
        prefs(c).edit().putBoolean("aktif", false).putBoolean("jeda", false).apply();
        c.stopService(new Intent(c, SuaraService.class));
        PortableActivity.tutup();
    }

    private PendingIntent aksi(String nama, int kode) {
        return PendingIntent.getService(this, kode, new Intent(this, SuaraService.class).setAction(nama),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @SuppressWarnings("deprecation")
    private Notification notifikasi() {
        boolean jeda = dijeda(this);
        Notification.Builder b = new Notification.Builder(this, "suara")
                .setSmallIcon(R.drawable.hp_ikon)
                .setContentTitle(jeda ? "Asisten Epin dijeda" : "Asisten Epin siap")
                .setContentText(jeda ? "Tidak mendengarkan" : "Tekan Bicara untuk memberi perintah")
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, PortableActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .setDeleteIntent(aksi("suara.TAMPIL", 4))
                .setOnlyAlertOnce(true)
                .setOngoing(true);
        if (!jeda) {
            PendingIntent bicara = PortableActivity.hidup() ? aksi(BICARA, 5)
                    : PendingIntent.getActivity(this, 6, new Intent(this, PortableActivity.class).putExtra("bicara", true),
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
            startForeground(ID, n, jenis);
        } else if (!depan) {
            startForeground(ID, n);
        } else {
            // Hanya memperbarui tulisan; mendaftar ulang dari latar bisa mencabut izin mikrofon
            getSystemService(NotificationManager.class).notify(ID, n);
        }
        depan = true;
        if (dijeda(this) && kunci.isHeld()) kunci.release();
        if (!dijeda(this) && !kunci.isHeld()) kunci.acquire();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        getSystemService(NotificationManager.class)
                .createNotificationChannel(new NotificationChannel("suara", "Asisten suara", NotificationManager.IMPORTANCE_LOW));
        kunci = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "epin:suara");
        kunci.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String perintah = intent == null ? null : intent.getAction();
        tampil(LAYAR.equals(perintah));
        if (STOP.equals(perintah) || !jalan(this)) {
            matikan(this);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (JEDA.equals(perintah) || LANJUT.equals(perintah)) {
            prefs(this).edit().putBoolean("jeda", JEDA.equals(perintah)).apply();
            if (JEDA.equals(perintah)) PortableActivity.jeda();
            tampil(false);
        }
        if (BICARA.equals(perintah)) PortableActivity.bicara();
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        if (kunci != null && kunci.isHeld()) kunci.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
