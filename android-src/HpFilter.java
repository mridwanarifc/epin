package id.cahyono.epindigital;

import java.util.regex.Pattern;

/** Menentukan notifikasi yang tidak boleh keluar dari HP: OTP, kode rahasia, bank, dompet digital, autentikator. */
public final class HpFilter {
    private HpFilter() {}

    private static final int F = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;

    // Cocok dengan satu bagian nama paket (dipisah titik / garis bawah)
    private static final Pattern PAKET = Pattern.compile(
            "(^|[._])(bca|bcadigital|mybca|bmri|livin|mandiri|bankmandiri|bri|brimo|brilinkmobile|bni|bnimobile|btn|btnmobile|cimb|cimbniaga|permata|permatabank|danamon|ocbc|ocbcnisp|"
            + "jago|seabank|bankbkemobile|jenius|btpn|bsi|bsm|bsimobile|megasyariah|bankmega|maybank|muamalat|panin|uob|hsbc|dbs|digibank|neobank|bnc|allobank|superbank|krom|"
            + "gopay|gopaymerchant|ovo|dana|linkaja|shopeepay|flip|sakuku|paypal|wise|bibit|ajaib|stockbit|pluang|pintu|indodax|tokocrypto|"
            + "authenticator\\d*|authy|otp|bank|mbanking)([._]|$)", F);
    private static final String[] PAKET_PERSIS = {"ovo.id", "id.dana", "com.telkom.mwallet", "com.bca", "src.com.bni", "id.co.bri.brimo"};

    private static final Pattern NAMA_APLIKASI = Pattern.compile(
            "bank|mbanking|m-banking|mobile banking|authenticator|\\b(bca|brimo|livin|gopay|ovo|dana|linkaja|shopeepay)\\b", F);

    // Pengirim SMS atau chat resmi lembaga keuangan
    private static final Pattern PENGIRIM = Pattern.compile(
            "^\\s*(info)?(bca|bank bca|halo ?bca|bri|bank bri|bni|bank bni|mandiri|bank mandiri|btn|cimb( niaga)?|bsi|bank jago|jago|seabank|jenius|gopay|ovo|dana|linkaja|shopeepay|permatabank|danamon|ocbc)\\s*$", F);

    private static final Pattern RAHASIA = Pattern.compile(
            "\\botp\\b|one[- ]?time|\\b(kode|code)\\b[^\\n]{0,60}?\\b\\d{4,8}\\b|\\b\\d{4,8}\\b[^\\n]{0,60}?\\b(kode|code)\\b|\\bG-\\d{4,8}\\b|"
            + "kode (verifikasi|rahasia|keamanan|aktivasi|autentikasi|masuk|login)|(verification|security|login|confirmation) code|"
            + "kata sandi|password|passcode|\\bpin\\b|\\bcvv\\b|"
            + "jangan (berikan|bagikan|beritahu|kasih)|don'?t share|do not share|never share", F);

    private static final Pattern BERISIKO = Pattern.compile(
            "kirim|send|bayar|\\bpay\\b|beli|\\bbuy\\b|hapus|delete|remove|transfer|pesan|order|checkout|check out|setuju|agree|accept|terima|konfirmasi|confirm|izinkan|allow|^\\s*(ok|oke|okay|ya|yes)\\s*$|lanjut|continue|keluar|log ?out|uninstall|copot|install|pasang|unduh|download|panggil|\\bcall\\b|posting|\\bpost\\b|bagikan|share|blokir|block|lapor|report|reset|submit|simpan|save|unsubscribe|berhenti", F);

    // Layar sistem: dari sini izin bisa diubah atau aplikasi dipasang, jadi tidak boleh disentuh dari jauh
    private static final Pattern SISTEM = Pattern.compile(
            "settings|packageinstaller|permission|security|securitycenter|systemui|com\\.android\\.vending|id\\.cahyono\\.epindigital", F);

    public static boolean tombolBerisiko(String label) {
        return label != null && BERISIKO.matcher(label).find();
    }

    public static boolean layarDiblokir(String paket, String label) {
        return aplikasiDiblokir(paket, label) || SISTEM.matcher(paket).find();
    }

    public static boolean aplikasiDiblokir(String paket, String label) {
        if (paket == null) return true;
        for (String p : PAKET_PERSIS) if (paket.equalsIgnoreCase(p)) return true;
        return PAKET.matcher(paket).find() || (label != null && NAMA_APLIKASI.matcher(label).find());
    }

    public static boolean isiDiblokir(String judul, String isi) {
        if (judul != null && PENGIRIM.matcher(judul).find()) return true;
        return RAHASIA.matcher((judul == null ? "" : judul) + "\n" + (isi == null ? "" : isi)).find();
    }
}
