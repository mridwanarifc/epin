package id.cahyono.epindigital;

import android.content.Context;

import org.json.JSONObject;

import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.TreeMap;

/** Perintah HP dari percakapan di aplikasi ini, dengan persetujuan pengguna untuk tindakan tertentu. */
final class HpPerintah {
    /** Bertambah setiap kali pengguna berbicara; persetujuan hanya sah setelah pengguna menjawab. */
    static volatile int ucapan;

    private static final class Tunggu {
        String isi;
        int ucapan;
        long sampai;
    }

    private final Map<String, Tunggu> tunggu = new HashMap<>();
    private final HpKontrol kontrol;

    HpPerintah(Context c) {
        kontrol = new HpKontrol(c.getApplicationContext());
    }

    JSONObject jalankan(String aksi, JSONObject a) throws Exception {
        String kode = a.optString("konfirmasi");
        a.remove("konfirmasi");
        a.remove("dikonfirmasi"); // hanya boleh diisi di sini
        boolean perlu = aksi.matches("balas|sms|wa|telepon|jawab_telepon")
                || (aksi.equals("tekan") && HpFilter.tombolBerisiko(a.optString("nilai")));
        if (perlu) {
            TreeMap<String, String> urut = new TreeMap<>();
            for (Iterator<String> i = a.keys(); i.hasNext(); ) {
                String k = i.next();
                urut.put(k, a.optString(k));
            }
            String isi = aksi + "|" + urut;
            Tunggu t = tunggu.get(kode);
            if (t == null || !t.isi.equals(isi) || t.ucapan >= ucapan || System.currentTimeMillis() > t.sampai) {
                Tunggu baru = new Tunggu();
                baru.isi = isi;
                baru.ucapan = ucapan;
                baru.sampai = System.currentTimeMillis() + 180000;
                String nomor = String.valueOf(1000 + (int) (Math.random() * 9000));
                tunggu.put(nomor, baru);
                return new JSONObject().put("perlu_konfirmasi", true).put("konfirmasi", nomor)
                        .put("pesan", "Bacakan tujuan dan isinya, lalu tanyakan apakah jadi. Hanya jika pengguna menjawab ya, "
                                + "panggil lagi dengan isian yang SAMA PERSIS plus konfirmasi ini.");
            }
            tunggu.remove(kode);
            a.put("dikonfirmasi", "ya");
        }
        return kontrol.jalankan(aksi, a);
    }
}
