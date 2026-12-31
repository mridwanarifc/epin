package id.cahyono.epindigital;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/** Layar pengaturan "Epin HP": sambungkan akun, beri izin, pilih aplikasi. */
public class HpActivity extends Activity {
    private final Handler utama = new Handler(Looper.getMainLooper());
    private LinearLayout isi;
    private TextView status;
    private final Runnable segarkan = new Runnable() {
        @Override
        public void run() {
            boolean tersambung = !HpService.prefs(HpActivity.this).getString("device", "").isEmpty();
            status.setText("Akun: " + (tersambung ? "tersambung" : "belum") + "\nLayanan: " + HpService.keadaan
                    + "\nAkses notifikasi: " + (HpNotif.aktif != null ? "aktif" : "belum")
                    + "\nAksesibilitas: " + (HpAkses.aktif != null ? "aktif" : "belum"));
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
        setTitle("Epin HP");
        ScrollView scroll = new ScrollView(this);
        scroll.setFitsSystemWindows(true);
        isi = new LinearLayout(this);
        isi.setOrientation(LinearLayout.VERTICAL);
        isi.setPadding(40, 40, 40, 80);
        scroll.addView(isi);
        setContentView(scroll);

        teks("Epin HP", 24);
        if (Build.VERSION.SDK_INT < 26) teks("Fitur ini perlu Android 8 ke atas.", 16);
        status = new TextView(this);
        isi.addView(status);

        teks("1. Sambungkan akun", 18);
        teks("Di aplikasi E-Pin: Pengaturan > Hubungkan ke EPin Portable > buat kode.", 14);
        EditText kode = new EditText(this);
        kode.setHint("Kode 6 digit");
        kode.setInputType(InputType.TYPE_CLASS_NUMBER);
        isi.addView(kode);
        tombol("Sambungkan", () -> sambungkan(kode.getText().toString().trim()));

        teks("2. Beri izin", 18);
        String app = "package:" + getPackageName();
        tombol("Akses notifikasi", () -> startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
        tombol("Aksesibilitas (kirim WA otomatis dan tekan tombol)", () -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        tombol("Info aplikasi (Izinkan setelan terbatas)", () -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(app))));
        tombol("Kontak, SMS, telepon, kamera, pemberitahuan", this::mintaIzin);
        tombol("Tampil di atas aplikasi lain (untuk membuka aplikasi)", () -> startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse(app))));
        tombol("Jangan Ganggu (untuk mode senyap)", () -> startActivity(new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)));
        tombol("Abaikan penghemat baterai", () -> startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse(app))));

        teks("3. Nyalakan", 18);
        Switch aktif = new Switch(this);
        aktif.setText("Izinkan Epin mengendalikan HP ini");
        aktif.setChecked(HpService.prefs(this).getBoolean("aktif", false));
        aktif.setOnCheckedChangeListener((v, on) -> {
            HpService.prefs(this).edit().putBoolean("aktif", on).apply();
            if (on) {
                HpService.mulai(this);
            } else {
                stopService(new Intent(this, HpService.class));
                HpService.keadaan = "Dimatikan";
            }
        });
        isi.addView(aktif);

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

    private void sambungkan(String kode) {
        if (kode.length() != 6) {
            status.setText("Kode harus 6 digit");
            return;
        }
        status.setText("Menyambungkan…");
        new Thread(() -> {
            String pesan;
            try {
                JSONObject r = HpService.kirim(new JSONObject().put("action", "ptPair").put("code", kode));
                String device = r.optString("device");
                if (device.isEmpty()) {
                    pesan = r.optString("message", "Gagal menyambungkan");
                } else {
                    HpService.prefs(this).edit().putString("device", device).apply();
                    HpService.mulai(this);
                    pesan = "Tersambung";
                }
            } catch (Exception e) {
                pesan = "Server tidak terjangkau";
            }
            String akhir = pesan;
            utama.post(() -> status.setText(akhir));
        }).start();
    }

    @Override
    protected void onResume() {
        super.onResume();
        HpService.mulai(this);
        utama.postDelayed(segarkan, 300);
    }

    @Override
    protected void onPause() {
        utama.removeCallbacks(segarkan);
        super.onPause();
    }
}
