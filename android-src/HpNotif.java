package id.cahyono.epindigital;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Parcelable;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Membaca notifikasi hanya saat diminta; tidak menyimpan isinya. */
public class HpNotif extends NotificationListenerService {
    static volatile HpNotif aktif;

    @Override
    public void onListenerConnected() {
        aktif = this;
    }

    @Override
    public void onListenerDisconnected() {
        aktif = null;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        // Catat nama paketnya saja, untuk daftar centang di layar pengaturan
        String paket = sbn.getPackageName();
        if (paket.equals(getPackageName()) || HpFilter.aplikasiDiblokir(paket, label(this, paket))) return;
        SharedPreferences prefs = getSharedPreferences("hp", MODE_PRIVATE);
        Set<String> seen = new HashSet<>(prefs.getStringSet("seen", new HashSet<>()));
        if (seen.add(paket)) prefs.edit().putStringSet("seen", seen).apply();
    }

    static String label(Context c, String paket) {
        try {
            PackageManager pm = c.getPackageManager();
            return pm.getApplicationLabel(pm.getApplicationInfo(paket, 0)).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return paket;
        }
    }

    private static String teks(Bundle x, String key) {
        CharSequence s = x.getCharSequence(key);
        return s == null ? "" : s.toString();
    }

    /** Isi notifikasi, atau null bila tidak boleh dibacakan. */
    private JSONObject baca(StatusBarNotification s) throws JSONException {
        Notification n = s.getNotification();
        String paket = s.getPackageName();
        String app = label(this, paket);
        if (paket.equals(getPackageName()) || s.isOngoing() || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return null;
        if (getSharedPreferences("hp", MODE_PRIVATE).getStringSet("off", new HashSet<>()).contains(paket)) return null;
        if (HpFilter.aplikasiDiblokir(paket, app)) return null;

        String judul = teks(n.extras, Notification.EXTRA_TITLE);
        StringBuilder semua = new StringBuilder();
        for (String key : Arrays.asList(Notification.EXTRA_TEXT, Notification.EXTRA_BIG_TEXT, Notification.EXTRA_SUB_TEXT)) {
            semua.append(teks(n.extras, key)).append('\n');
        }
        CharSequence[] baris = n.extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
        if (baris != null) for (CharSequence b : baris) semua.append(b).append('\n');

        // Chat (WhatsApp dll): ambil pesan-pesan terakhir
        StringBuilder chat = new StringBuilder();
        Parcelable[] pesan = n.extras.getParcelableArray(Notification.EXTRA_MESSAGES);
        if (pesan != null) {
            for (int i = 0; i < pesan.length; i++) {
                if (!(pesan[i] instanceof Bundle)) continue;
                Bundle m = (Bundle) pesan[i];
                semua.append(teks(m, "text")).append('\n');
                if (i >= pesan.length - 3) {
                    String dari = teks(m, "sender");
                    chat.append(dari.isEmpty() ? "" : dari + ": ").append(teks(m, "text")).append(" | ");
                }
            }
        }
        // Seluruh teks diperiksa; satu saja yang rahasia, notifikasinya dibuang
        if (HpFilter.isiDiblokir(judul, semua.toString())) return null;

        String isi = chat.length() > 0 ? chat.toString() : teks(n.extras, Notification.EXTRA_BIG_TEXT);
        if (isi.isEmpty()) isi = teks(n.extras, Notification.EXTRA_TEXT);
        if (judul.isEmpty() && isi.isEmpty()) return null;
        return new JSONObject().put("id", Integer.toHexString(s.getKey().hashCode())).put("aplikasi", app)
                .put("dari", judul).put("isi", isi.length() > 300 ? isi.substring(0, 300) : isi)
                .put("menit_lalu", Math.max(0, (System.currentTimeMillis() - s.getPostTime()) / 60000))
                .put("bisa_dibalas", aksiBalas(n) != null);
    }

    private static Notification.Action aksiBalas(Notification n) {
        if (n.actions == null) return null;
        for (Notification.Action a : n.actions) {
            RemoteInput[] in = a.getRemoteInputs();
            if (in != null && in.length > 0 && a.actionIntent != null) return a;
        }
        return null;
    }

    JSONObject daftar(String aplikasi, String kata) throws JSONException {
        StatusBarNotification[] semua = getActiveNotifications();
        Arrays.sort(semua, (a, b) -> Long.compare(b.getPostTime(), a.getPostTime()));
        JSONArray out = new JSONArray();
        int jumlah = 0;
        for (StatusBarNotification s : semua) {
            JSONObject x = baca(s);
            if (x == null) continue;
            if (!aplikasi.isEmpty() && !x.getString("aplikasi").toLowerCase().contains(aplikasi.toLowerCase())) continue;
            if (!kata.isEmpty() && !(x.getString("dari") + " " + x.getString("isi")).toLowerCase().contains(kata.toLowerCase())) continue;
            jumlah++;
            if (out.length() < 8) out.put(x);
        }
        return new JSONObject().put("jumlah", jumlah).put("notifikasi", out);
    }

    private StatusBarNotification cari(String id) throws JSONException {
        for (StatusBarNotification s : getActiveNotifications()) {
            // Hanya notifikasi yang lolos saringan yang bisa dibalas atau dihapus
            if (Integer.toHexString(s.getKey().hashCode()).equals(id) && baca(s) != null) return s;
        }
        throw new IllegalStateException("Notifikasi sudah tidak ada. Baca ulang daftar notifikasi.");
    }

    JSONObject balas(String id, String pesan) throws JSONException, PendingIntent.CanceledException {
        if (pesan.isEmpty()) throw new IllegalStateException("Isi balasan kosong");
        StatusBarNotification s = cari(id);
        Notification.Action a = aksiBalas(s.getNotification());
        if (a == null) throw new IllegalStateException("Notifikasi ini tidak punya tombol balas");
        Intent intent = new Intent().addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        Bundle isi = new Bundle();
        for (RemoteInput r : a.getRemoteInputs()) isi.putCharSequence(r.getResultKey(), pesan);
        RemoteInput.addResultsToIntent(a.getRemoteInputs(), intent, isi);
        a.actionIntent.send(this, 0, intent);
        return new JSONObject().put("balasan_dikirim_ke_aplikasi", label(this, s.getPackageName()))
                .put("untuk", s.getNotification().extras.getCharSequence(Notification.EXTRA_TITLE));
    }

    JSONObject hapus(String id) throws JSONException {
        cancelNotification(cari(id).getKey());
        return new JSONObject().put("notifikasi_dihapus", true);
    }
}
