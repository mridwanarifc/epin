package id.cahyono.epindigital;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationManager;
import android.app.StatusBarManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.HashSet;
import java.util.Set;

/** Jembatan antara halaman Pengaturan > Kendali HP dan Android. */
@CapacitorPlugin(name = "EpinHp")
public class HpPlugin extends Plugin {
    private boolean boleh(String izin) {
        return getContext().checkSelfPermission(izin) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean punyaLayanan(Class<?> kelas) {
        try {
            getContext().getPackageManager().getServiceInfo(new ComponentName(getContext(), kelas), 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private boolean terdaftar(String kunci, Class<?> kelas) {
        String daftar = Settings.Secure.getString(getContext().getContentResolver(), kunci);
        ComponentName saya = new ComponentName(getContext(), kelas);
        if (daftar == null) return false;
        for (String s : daftar.split(":")) if (saya.equals(ComponentName.unflattenFromString(s))) return true;
        return false;
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        JSObject izin = new JSObject();
        izin.put("notif", Build.VERSION.SDK_INT < 33 || boleh(Manifest.permission.POST_NOTIFICATIONS));
        izin.put("akses", terdaftar("enabled_notification_listeners", HpNotif.class));
        izin.put("aksesibilitas", terdaftar(Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, HpAkses.class));
        izin.put("kontak", boleh(Manifest.permission.READ_CONTACTS));
        izin.put("telepon", boleh(Manifest.permission.SEND_SMS) && boleh(Manifest.permission.CALL_PHONE)
                && (Build.VERSION.SDK_INT < 26 || boleh(Manifest.permission.ANSWER_PHONE_CALLS)));
        izin.put("kamera", boleh(Manifest.permission.CAMERA));
        izin.put("overlay", Settings.canDrawOverlays(c));
        izin.put("senyap", c.getSystemService(NotificationManager.class).isNotificationPolicyAccessGranted());
        izin.put("baterai", c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName()));

        Set<String> off = HpService.prefs(c).getStringSet("off", new HashSet<>());
        JSArray aplikasi = new JSArray();
        for (String paket : HpService.prefs(c).getStringSet("seen", new HashSet<>())) {
            JSObject a = new JSObject();
            a.put("paket", paket);
            a.put("nama", HpNotif.label(c, paket));
            a.put("boleh", !off.contains(paket));
            aplikasi.put(a);
        }

        JSObject r = new JSObject();
        r.put("didukung", Build.VERSION.SDK_INT >= 26);
        r.put("lengkap", punyaLayanan(HpNotif.class));
        r.put("sdk", Build.VERSION.SDK_INT);
        r.put("tersambung", !HpService.prefs(c).getString("device", "").isEmpty());
        r.put("pemilik", HpService.prefs(c).getString("pemilik", ""));
        r.put("aktif", HpService.jalan(c));
        r.put("jeda", HpService.prefs(c).getBoolean("jeda", false));
        r.put("keadaan", HpService.keadaan);
        r.put("izin", izin);
        r.put("aplikasi", aplikasi);
        call.resolve(r);
    }

    /** Menyimpan token perangkat hasil penyambungan otomatis dari halaman E-Pin. */
    @PluginMethod
    public void sambung(PluginCall call) {
        String device = call.getString("device", "");
        if (device.isEmpty()) {
            call.reject("Token kosong");
            return;
        }
        HpService.prefs(getContext()).edit().putString("device", device).putString("pemilik", call.getString("pemilik", "")).apply();
        call.resolve();
    }

    @PluginMethod
    public void putus(PluginCall call) {
        HpService.matikan(getContext());
        HpService.prefs(getContext()).edit().remove("device").remove("pemilik").apply();
        call.resolve();
    }

    @PluginMethod
    public void aktifkan(PluginCall call) {
        if (call.getBoolean("on", false)) HpService.nyalakan(getContext());
        else HpService.matikan(getContext());
        call.resolve();
    }

    @PluginMethod
    public void bolehAplikasi(PluginCall call) {
        Set<String> off = new HashSet<>(HpService.prefs(getContext()).getStringSet("off", new HashSet<>()));
        String paket = call.getString("paket", "");
        if (call.getBoolean("boleh", true)) off.remove(paket);
        else off.add(paket);
        HpService.prefs(getContext()).edit().putStringSet("off", off).apply();
        call.resolve();
    }

    @SuppressLint("BatteryLife")
    @PluginMethod
    public void buka(PluginCall call) {
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        String[] minta = null;
        Intent i = null;
        switch (call.getString("izin", "")) {
            case "notif":
                if (Build.VERSION.SDK_INT >= 33) minta = new String[]{Manifest.permission.POST_NOTIFICATIONS};
                break;
            case "kontak": minta = new String[]{Manifest.permission.READ_CONTACTS}; break;
            case "telepon":
                minta = Build.VERSION.SDK_INT >= 26
                        ? new String[]{Manifest.permission.SEND_SMS, Manifest.permission.CALL_PHONE, Manifest.permission.ANSWER_PHONE_CALLS}
                        : new String[]{Manifest.permission.SEND_SMS, Manifest.permission.CALL_PHONE};
                break;
            case "kamera": minta = new String[]{Manifest.permission.CAMERA}; break;
            case "akses": i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS); break;
            case "aksesibilitas": i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS); break;
            case "overlay": i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, app); break;
            case "senyap": i = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS); break;
            case "baterai": i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, app); break;
            default: i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app);
        }
        try {
            if (minta != null) getActivity().requestPermissions(minta, 41);
            else if (i != null) getActivity().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("Pengaturan ini tidak bisa dibuka di HP Anda");
        }
    }

    /** Dipanggil dari halaman Kendali HP mandiri (KendaliActivity) saat belum tersambung,
     *  untuk mengarahkan pengguna masuk akun dulu di aplikasi utama. */
    @PluginMethod
    public void bukaUtama(PluginCall call) {
        Intent i = new Intent(getContext(), MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        getContext().startActivity(i);
        call.resolve();
    }

    /** Tombol tutup (X) di halaman Kendali HP mandiri. */
    @PluginMethod
    public void tutup(PluginCall call) {
        if (getActivity() != null) getActivity().finish();
        call.resolve();
    }

    @PluginMethod
    public void pasangTombol(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33) {
            call.reject("Tarik panel notifikasi, ketuk ikon edit, lalu seret \"Kendali HP\".");
            return;
        }
        getContext().getSystemService(StatusBarManager.class).requestAddTileService(new ComponentName(getContext(), HpTile.class),
                "Kendali HP", Icon.createWithResource(getContext(), R.drawable.hp_ikon), getContext().getMainExecutor(), hasil -> { });
        call.resolve();
    }
}
