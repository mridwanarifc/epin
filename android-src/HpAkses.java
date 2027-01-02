package id.cahyono.epindigital;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.app.KeyguardManager;
import android.graphics.Path;
import android.os.Bundle;
import android.os.PowerManager;
import android.util.DisplayMetrics;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** Layanan Aksesibilitas: membaca layar dan menekan tombol, hanya saat ada perintah dari Epin. */
public class HpAkses extends AccessibilityService {
    static volatile HpAkses aktif;

    @Override
    protected void onServiceConnected() {
        aktif = this;
    }

    @Override
    public boolean onUnbind(android.content.Intent intent) {
        aktif = null;
        return super.onUnbind(intent);
    }

    /** Dipanggil saat pengguna mematikan Epin dari aplikasi: benar-benar mencabut status
     *  aktif di Settings > Aksesibilitas, supaya aplikasi lain (mis. bank) tidak lagi
     *  mendeteksinya sebagai layanan aksesibilitas yang enabled. Untuk menyalakannya lagi,
     *  pengguna harus membuka Settings > Aksesibilitas secara manual (dibatasi oleh Android). */
    static void matikan() {
        HpAkses s = aktif;
        if (s != null) s.disableSelf();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // Sengaja kosong: layar tidak dipantau, hanya dibaca saat diminta
    }

    @Override
    public void onInterrupt() {
    }

    private static IllegalStateException gagal(String pesan) {
        return new IllegalStateException(pesan);
    }

    void pastikanTerbuka() {
        if (!getSystemService(PowerManager.class).isInteractive() || getSystemService(KeyguardManager.class).isKeyguardLocked()) {
            throw gagal("Layar HP mati atau terkunci. Buka kuncinya dulu.");
        }
    }

    /** Jendela aktif, setelah dipastikan bukan bank, keamanan, atau pengaturan sistem. */
    private AccessibilityNodeInfo akar() {
        pastikanTerbuka();
        AccessibilityNodeInfo r = getRootInActiveWindow();
        if (r == null || r.getPackageName() == null) throw gagal("Layar tidak bisa dibaca");
        String paket = r.getPackageName().toString();
        if (HpFilter.layarDiblokir(paket, HpNotif.label(this, paket))) {
            throw gagal("Layar ini diblokir: bank, keamanan, atau pengaturan sistem");
        }
        return r;
    }

    private static void kumpulkan(AccessibilityNodeInfo n, List<AccessibilityNodeInfo> out, int dalam) {
        if (n == null || dalam > 40 || out.size() > 600) return;
        if (n.isVisibleToUser()) out.add(n);
        for (int i = 0; i < n.getChildCount(); i++) kumpulkan(n.getChild(i), out, dalam + 1);
    }

    private static String labelNode(AccessibilityNodeInfo n) {
        if (n.isPassword()) return "";
        CharSequence s = n.getText() != null && n.getText().length() > 0 ? n.getText() : n.getContentDescription();
        return s == null ? "" : s.toString().replace('\n', ' ').trim();
    }

    private static AccessibilityNodeInfo bisaDiklik(AccessibilityNodeInfo n) {
        for (int i = 0; n != null && i < 6; i++, n = n.getParent()) if (n.isClickable()) return n;
        return null;
    }

    JSONObject layar() throws Exception {
        AccessibilityNodeInfo akar = akar();
        List<AccessibilityNodeInfo> semua = new ArrayList<>();
        kumpulkan(akar, semua, 0);
        boolean adaRahasia = false;
        for (AccessibilityNodeInfo n : semua) adaRahasia |= HpFilter.isiDiblokir(null, labelNode(n));
        Set<String> tombol = new LinkedHashSet<>(), teks = new LinkedHashSet<>();
        for (AccessibilityNodeInfo n : semua) {
            String s = labelNode(n);
            if (s.isEmpty() || HpFilter.isiDiblokir(s, "")) continue;
            // Jika layar menyebut kode rahasia, semua deretan angka ikut disembunyikan
            if (adaRahasia && s.matches(".*\\d[\\d -]{2,}\\d.*")) continue;
            if (s.length() > 80) s = s.substring(0, 80);
            if (bisaDiklik(n) != null) {
                if (tombol.size() < 30) tombol.add(s);
            } else if (teks.size() < 30) {
                teks.add(s);
            }
        }
        String paket = akar.getPackageName().toString();
        return new JSONObject().put("aplikasi", HpNotif.label(this, paket))
                .put("tombol", new JSONArray(tombol)).put("teks", new JSONArray(teks));
    }

    JSONObject tekan(String nama, boolean dikonfirmasi) throws Exception {
        if (nama.isEmpty()) throw gagal("Sebutkan nama tombol");
        List<AccessibilityNodeInfo> semua = new ArrayList<>();
        kumpulkan(akar(), semua, 0);
        AccessibilityNodeInfo persis = null, mirip = null;
        for (AccessibilityNodeInfo n : semua) {
            String s = labelNode(n);
            if (s.isEmpty() || bisaDiklik(n) == null) continue;
            if (s.equalsIgnoreCase(nama)) {
                persis = n;
                break;
            }
            if (mirip == null && s.toLowerCase().contains(nama.toLowerCase())) mirip = n;
        }
        AccessibilityNodeInfo kena = persis != null ? persis : mirip;
        if (kena == null) throw gagal("Tombol " + nama + " tidak ada di layar. Baca layar untuk melihat pilihan.");
        String label = labelNode(kena);
        if (HpFilter.isiDiblokir(label, "") || HpFilter.aplikasiDiblokir("x", label)) throw gagal("Tombol ini diblokir");
        if (HpFilter.tombolBerisiko(label) && !dikonfirmasi) {
            throw gagal("Tombol \"" + label + "\" perlu persetujuan. Panggil lagi tekan dengan nilai persis: " + label);
        }
        // Yang sudah disetujui harus sama persis, tidak boleh tombol lain yang hanya mirip
        if (dikonfirmasi && persis == null) throw gagal("Tombol bernama persis " + nama + " tidak ada");
        if (!bisaDiklik(kena).performAction(AccessibilityNodeInfo.ACTION_CLICK)) throw gagal("Tombol tidak bisa ditekan");
        return new JSONObject().put("ditekan", label);
    }

    JSONObject ketik(String isi) throws Exception {
        AccessibilityNodeInfo kolom = akar().findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        if (kolom == null) {
            List<AccessibilityNodeInfo> semua = new ArrayList<>();
            kumpulkan(akar(), semua, 0);
            for (AccessibilityNodeInfo n : semua) {
                if (n.isEditable()) {
                    kolom = n;
                    break;
                }
            }
        }
        if (kolom == null || !kolom.isEditable()) throw gagal("Tidak ada kolom isian di layar. Tekan kolomnya dulu.");
        if (kolom.isPassword()) throw gagal("Kolom kata sandi tidak boleh diisi dari jauh");
        Bundle b = new Bundle();
        b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, isi);
        if (!kolom.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b)) throw gagal("Kolom tidak bisa diisi");
        return new JSONObject().put("diketik", isi);
    }

    JSONObject geser(String arah) throws Exception {
        akar();
        DisplayMetrics m = getResources().getDisplayMetrics();
        float x = m.widthPixels / 2f, y = m.heightPixels / 2f, dx = 0, dy = 0;
        // "bawah" berarti melihat isi di bawahnya, jadi jari bergerak ke atas
        if (arah.equals("bawah")) dy = -m.heightPixels / 4f;
        else if (arah.equals("atas")) dy = m.heightPixels / 4f;
        else if (arah.equals("kanan")) dx = -m.widthPixels / 3f;
        else if (arah.equals("kiri")) dx = m.widthPixels / 3f;
        else throw gagal("nilai geser: atas, bawah, kiri, kanan");
        Path p = new Path();
        p.moveTo(x - dx, y - dy);
        p.lineTo(x + dx, y + dy);
        if (!dispatchGesture(new GestureDescription.Builder()
                .addStroke(new GestureDescription.StrokeDescription(p, 0, 300)).build(), null, null)) {
            throw gagal("Layar tidak bisa digeser");
        }
        return new JSONObject().put("digeser", arah);
    }

    JSONObject navigasiSistem(String aksi) throws Exception {
        pastikanTerbuka();
        performGlobalAction(aksi.equals("kembali") ? GLOBAL_ACTION_BACK : GLOBAL_ACTION_HOME);
        return new JSONObject().put("ditekan", aksi);
    }

    /** Menunggu chat WA terbuka berisi pesan yang dimaksud, lalu menekan tombol kirim. */
    boolean kirimWa(String paket, String pesan) throws InterruptedException {
        long batas = System.currentTimeMillis() + 8000;
        while (System.currentTimeMillis() < batas) {
            Thread.sleep(300);
            AccessibilityNodeInfo r = getRootInActiveWindow();
            if (r == null || !paket.contentEquals(r.getPackageName() == null ? "" : r.getPackageName())) continue;
            List<AccessibilityNodeInfo> isian = r.findAccessibilityNodeInfosByViewId(paket + ":id/entry");
            List<AccessibilityNodeInfo> kirim = r.findAccessibilityNodeInfosByViewId(paket + ":id/send");
            if (isian.isEmpty() || kirim.isEmpty() || isian.get(0).getText() == null) continue;
            if (!isian.get(0).getText().toString().trim().equals(pesan)) continue;
            return kirim.get(0).performAction(AccessibilityNodeInfo.ACTION_CLICK);
        }
        return false;
    }
}
