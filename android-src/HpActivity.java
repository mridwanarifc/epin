package id.cahyono.epindigital;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.StatusBarManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;


import java.util.HashSet;
import java.util.Set;

/** Layar pengaturan "Epin": sambungkan akun, beri izin, pilih aplikasi. */
public class HpActivity extends Activity {
    private final Handler utama = new Handler(Looper.getMainLooper());
    private LinearLayout isi;
    private TextView status;
    private Switch aktif;
    private final Runnable segarkan = new Runnable() {
        @Override
        public void run() {
            status.setText("Akses notifikasi: " + (HpNotif.aktif != null ? "aktif" : "belum")
                    + "\nAksesibilitas: " + (HpAkses.aktif != null ? "aktif" : "belum")
                    + "\nPerintah dari Epin fisik: " + (HpService.prefs(HpActivity.this).getString("device", "").isEmpty() ? "akun E-Pin belum terhubung" : HpService.keadaan));
            aktif.setChecked(HpService.jalan(HpActivity.this));
            utama.postDelayed(this, 2000);
        }
    };

    private void teks(String s, int size) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setPadding(0, 16, 0, 8);
        isi.addView(t);
    }

    private void tombol(String s, Runnable aksi) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setOnClickListener(v -> {
            try {
                aksi.run();
            } catch (Exception e) {
                status.setText("Tidak bisa membuka pengaturan ini di HP Anda");
            }
        });
        isi.addView(b);
    }

    @SuppressLint("BatteryLife")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setTitle("Izin Epin");
        ScrollView scroll = new ScrollView(this);
        scroll.setFitsSystemWindows(true);
        isi = new LinearLayout(this);
        isi.setOrientation(LinearLayout.VERTICAL);
        isi.setPadding(40, 40, 40, 80);
        scroll.addView(isi);
        setContentView(scroll);

        teks("Izin kendali HP", 24);
        if (Build.VERSION.SDK_INT < 26) teks("Fitur ini perlu Android 8 ke atas.", 16);
        status = new TextView(this);
        isi.addView(status);

        teks("1. Beri izin", 18);
        String app = "package:" + getPackageName();
        tombol("Akses notifikasi", () -> startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
        tombol("Aksesibilitas (kirim WA otomatis dan tekan tombol)", () -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        tombol("Info aplikasi (Izinkan setelan terbatas)", () -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(app))));
        tombol("Kontak, SMS, telepon, kamera, pemberitahuan", this::mintaIzin);
        tombol("Tampil di atas aplikasi lain (untuk membuka aplikasi)", () -> startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse(app))));
        tombol("Jangan Ganggu (untuk mode senyap)", () -> startActivity(new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)));
        tombol("Abaikan penghemat baterai", () -> startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse(app))));

        teks("2. Berjalan di latar", 18);
        aktif = new Switch(this);
        aktif.setText("Epin berjalan di latar belakang");
        aktif.setChecked(HpService.jalan(this));
        aktif.setOnCheckedChangeListener((v, on) -> {
            // Abaikan perubahan yang hanya menyamakan tampilan dengan keadaan sekarang
            if (on == HpService.jalan(this)) return;
            if (on) {
                HpService.prefs(this).edit().putBoolean("aktif", true).putBoolean("jeda", false).apply();
                HpService.mulaiDariLayar(this);
                HpTile.segarkan(this);
            }
            else HpService.matikan(this);
        });
        isi.addView(aktif);
        if (Build.VERSION.SDK_INT >= 33) {
            tombol("Pasang tombol Start/Stop di panel notifikasi", () -> getSystemService(StatusBarManager.class).requestAddTileService(
                    new ComponentName(this, HpTile.class), "Epin", Icon.createWithResource(this, R.drawable.hp_ikon),
                    getMainExecutor(), hasil -> { }));
            // Tanpa izin ini notifikasi "Epin HP berjalan" tidak terlihat
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 3);
            }
        } else if (Build.VERSION.SDK_INT >= 24) {
            teks("Tombol Start/Stop: tarik panel notifikasi, ketuk ikon edit, lalu seret \"Epin\".", 14);
        }

        teks("Aplikasi yang boleh dibacakan", 18);
        teks("Bank, dompet digital, autentikator, dan pesan berisi OTP selalu diblokir. Daftar terisi setelah notifikasi masuk.", 14);
        Set<String> off = new HashSet<>(HpService.prefs(this).getStringSet("off", new HashSet<>()));
        for (String paket : HpService.prefs(this).getStringSet("seen", new HashSet<>())) {
            CheckBox box = new CheckBox(this);
            box.setText(HpNotif.label(this, paket));
            box.setChecked(!off.contains(paket));
            box.setOnCheckedChangeListener((v, on) -> {
                if (on) off.remove(paket); else off.add(paket);
                HpService.prefs(this).edit().putStringSet("off", new HashSet<>(off)).apply();
            });
            isi.addView(box);
        }
    }

    private void mintaIzin() {
        String[] izin = {Manifest.permission.READ_CONTACTS, Manifest.permission.SEND_SMS, Manifest.permission.CALL_PHONE,
                Manifest.permission.ANSWER_PHONE_CALLS, Manifest.permission.CAMERA, Build.VERSION.SDK_INT >= 33 ? Manifest.permission.POST_NOTIFICATIONS : Manifest.permission.READ_CONTACTS};
        requestPermissions(izin, 2);
    }

    @Override
    protected void onResume() {
        super.onResume();
        HpService.mulaiDariLayar(this);
        utama.postDelayed(segarkan, 300);
    }

    @Override
    protected void onPause() {
        utama.removeCallbacks(segarkan);
        super.onPause();
    }
}
