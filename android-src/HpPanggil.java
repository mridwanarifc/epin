package id.cahyono.epindigital;

import java.util.Locale;

/** Mencocokkan ucapan dengan nama asisten, termasuk salah dengar yang wajar ("Epin" jadi "evin" atau "e pin"). */
public final class HpPanggil {
    private HpPanggil() {}

    private static String huruf(String s) {
        return s.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N} ]", " ").replaceAll("\\s+", " ").trim();
    }

    public static boolean cocok(String ucapan, String nama) {
        if (ucapan == null || nama == null) return false;
        String n = huruf(nama).replace(" ", "");
        if (n.isEmpty()) return false;
        String[] kata = huruf(ucapan).split(" ");
        for (int i = 0; i < kata.length; i++) {
            if (mirip(kata[i], n)) return true;
            // "e pin" terdengar sebagai dua kata
            if (i + 1 < kata.length && kata[i].length() <= 2 && mirip(kata[i] + kata[i + 1], n)) return true;
        }
        return false;
    }

    // Sama, atau beda satu huruf tanpa memendek (agar "pin" tidak memanggil "Epin")
    private static boolean mirip(String a, String n) {
        if (a.equals(n)) return true;
        if (n.length() < 4 || a.length() < n.length() || a.length() > n.length() + 1) return false;
        int i = 0;
        while (i < n.length() && a.charAt(i) == n.charAt(i)) i++;
        if (a.length() == n.length()) return a.substring(i + 1).equals(n.substring(i + 1));
        return a.substring(i + 1).equals(n.substring(i));
    }
}
