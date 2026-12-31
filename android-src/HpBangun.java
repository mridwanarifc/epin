package id.cahyono.epindigital;

import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import java.util.ArrayList;

/**
 * Panggil nama: pengenal suara Android dijalankan berulang sampai nama asisten terdengar.
 * Semua metode dipanggil di thread utama.
 */
final class HpBangun implements RecognitionListener {
    interface Pendengar {
        void dipanggil();
        void gagal(String pesan);
    }

    private final Context c;
    private final Pendengar pendengar;
    private final Handler utama = new Handler(Looper.getMainLooper());
    private final Runnable dengar = this::dengar;
    private final Runnable bunyikan = () -> redam(false);
    private SpeechRecognizer mesin;
    private String nama = "Epin";
    private boolean jalan, pakaiRedam, diredam;
    private int gagalBeruntun;

    HpBangun(Context c, Pendengar p) {
        this.c = c.getApplicationContext();
        this.pendengar = p;
    }

    void mulai(String namaBaru, boolean redamBip) {
        nama = namaBaru;
        pakaiRedam = redamBip;
        if (jalan) return;
        if (!SpeechRecognizer.isRecognitionAvailable(c)) {
            pendengar.gagal("HP ini tidak punya pengenal suara. Pasang atau aktifkan aplikasi Google.");
            return;
        }
        jalan = true;
        gagalBeruntun = 0;
        utama.postDelayed(dengar, 200);
    }

    void berhenti() {
        jalan = false;
        utama.removeCallbacks(dengar);
        utama.removeCallbacks(bunyikan);
        if (mesin != null) {
            mesin.destroy();
            mesin = null;
        }
        redam(false);
    }

    // Bunyi "bip" pengenal suara diredam sebentar, kecuali sedang ada musik
    private void redam(boolean ya) {
        AudioManager am = c.getSystemService(AudioManager.class);
        if (ya && (!pakaiRedam || diredam || am.isMusicActive())) return;
        if (!ya && !diredam) return;
        diredam = ya;
        am.adjustStreamVolume(AudioManager.STREAM_MUSIC, ya ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE, 0);
    }

    private void dengar() {
        if (!jalan) return;
        if (mesin == null) {
            mesin = SpeechRecognizer.createSpeechRecognizer(c);
            mesin.setRecognitionListener(this);
        }
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "id-ID")
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, c.getPackageName());
        redam(true);
        utama.removeCallbacks(bunyikan);
        utama.postDelayed(bunyikan, 900);
        mesin.startListening(i);
    }

    private void ulangi(long jeda) {
        if (!jalan) return;
        utama.removeCallbacks(dengar);
        utama.postDelayed(dengar, jeda);
    }

    private boolean periksa(Bundle hasil) {
        ArrayList<String> teks = hasil == null ? null : hasil.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (!jalan || teks == null) return false;
        for (String t : teks) {
            if (HpPanggil.cocok(t, nama)) {
                berhenti(); // lepaskan mikrofon sebelum percakapan dimulai
                pendengar.dipanggil();
                return true;
            }
        }
        return false;
    }

    @Override
    public void onPartialResults(Bundle hasil) {
        periksa(hasil);
    }

    @Override
    public void onResults(Bundle hasil) {
        gagalBeruntun = 0;
        redam(true); // bunyi penutup
        utama.removeCallbacks(bunyikan);
        utama.postDelayed(bunyikan, 700);
        if (!periksa(hasil)) ulangi(250);
    }

    @Override
    public void onError(int kode) {
        utama.removeCallbacks(bunyikan);
        utama.postDelayed(bunyikan, 700);
        if (kode == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
            berhenti();
            pendengar.gagal("Izin mikrofon belum diberikan.");
            return;
        }
        if (kode == SpeechRecognizer.ERROR_NO_MATCH || kode == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
            gagalBeruntun = 0;
            ulangi(300);
            return;
        }
        // Kesalahan lain: buat ulang mesin dan beri jeda yang makin panjang
        if (mesin != null) mesin.destroy();
        mesin = null;
        gagalBeruntun++;
        if (gagalBeruntun == 4) pendengar.gagal("Pengenal suara bermasalah (kode " + kode + "). Cek internet dan aplikasi Google.");
        ulangi(Math.min(30000, 1000L * gagalBeruntun));
    }

    @Override
    public void onReadyForSpeech(Bundle b) {
    }

    @Override
    public void onBeginningOfSpeech() {
    }

    @Override
    public void onRmsChanged(float v) {
    }

    @Override
    public void onBufferReceived(byte[] b) {
    }

    @Override
    public void onEndOfSpeech() {
    }

    @Override
    public void onEvent(int i, Bundle b) {
    }
}
