package id.cahyono.epindigital;

import android.content.Intent;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** Diisi HpTile/HpService saat membuka app dari panel notifikasi: minta halaman
     *  Pengaturan > Kendali HP langsung terbuka. Dibaca sekali oleh HpPlugin.status(). */
    static volatile boolean perluBukaKendali;

    @Override
    public void onCreate(Bundle state) {
        registerPlugin(PortablePlugin.class);
        registerPlugin(HpPlugin.class);
        super.onCreate(state);
        perluBukaKendali = getIntent().getBooleanExtra("bukaKendali", false);

        // Keyboard: kecilkan WebView setinggi keyboard agar halaman bisa digulir
        ViewCompat.setOnApplyWindowInsetsListener(getBridge().getWebView(), (v, wi) -> {
            Insets i = wi.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            ViewGroup.MarginLayoutParams p = (ViewGroup.MarginLayoutParams) v.getLayoutParams();
            p.setMargins(i.left, i.top, i.right, i.bottom);
            v.setLayoutParams(p);
            return WindowInsetsCompat.CONSUMED;
        });

        // Layar penuh untuk game, dipanggil dari JavaScript: EpinLayar.penuh(true/false)
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void penuh(boolean on) {
                runOnUiThread(() -> {
                    WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
                    c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    if (on) c.hide(WindowInsetsCompat.Type.systemBars());
                    else c.show(WindowInsetsCompat.Type.systemBars());
                });
            }
        }, "EpinLayar");
    }

    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent.getBooleanExtra("bukaKendali", false) && getBridge() != null) {
            // Halaman sudah dimuat: langsung perintahkan JS membuka modalnya
            runOnUiThread(() -> getBridge().getWebView().evaluateJavascript(
                    "window.openModal && window.openModal('modalKendali')", null));
        }
    }
}
