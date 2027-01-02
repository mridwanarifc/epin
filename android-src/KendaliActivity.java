package id.cahyono.epindigital;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

/** Layar "Kendali HP" yang dibuka langsung dari tombol panel notifikasi/Quick Settings.
 *  Sengaja terpisah dari MainActivity/index.html (tidak lewat login atau halaman depan
 *  aplikasi utama), supaya selalu bisa tampil seketika apa pun kondisi aplikasi utama. */
public class KendaliActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        registerPlugin(HpPlugin.class);
        super.onCreate(state);
        getBridge().getWebView().loadUrl("https://localhost/kendali-tile.html");
    }
}
