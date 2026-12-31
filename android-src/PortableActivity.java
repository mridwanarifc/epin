package id.cahyono.epindigital;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

public class PortableActivity extends Activity {
    private static final String HOST = "epin.local";
    private static final String OTA_URL = "https://api.tenclass.net/xiaozhi/ota/";
    private static final String EPIN_URL = "https://script.google.com/macros/s/AKfycbwiEMT1QRTMPeMtyNt89DXOxEIlyc9bz1OM0K1yLNoSPfcyf0n3gnugJNhCXTFksuXr/exec";
    private static final String VERSION = "2.6.1";

    private final OkHttpClient http = new OkHttpClient.Builder()
            .readTimeout(40, TimeUnit.SECONDS).pingInterval(20, TimeUnit.SECONDS).build();
    private WebView web;
    private SharedPreferences prefs;
    private PermissionRequest pendingPermission;
    private WebSocket socket;
    private volatile int socketId;
    private MediaPlayer player;
    private String deviceId = "", clientId = "";
    private static PortableActivity layar;
    private final ExecutorService antrean = Executors.newSingleThreadExecutor();
    private HpPerintah perintah;
    private boolean bicaraNanti;

    static boolean hidup() {
        return layar != null;
    }

    static void bicara() {
        if (layar != null) layar.js("window.epinBicara && epinBicara()");
    }

    static void jeda() {
        if (layar != null) layar.js("window.epinPause && epinPause()");
    }

    static void tutup() {
        PortableActivity m = layar;
        if (m != null) m.runOnUiThread(m::finishAndRemoveTask);
    }

    /** WebView yang tetap dianggap terlihat, agar percakapan tidak terhenti saat pindah aplikasi. */
    private static final class Web extends WebView {
        Web(Context c) {
            super(c);
        }

        @Override
        protected void onWindowVisibilityChanged(int visibility) {
            super.onWindowVisibilityChanged(View.VISIBLE);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        prefs = getSharedPreferences("epin", MODE_PRIVATE);
        layar = this;
        perintah = new HpPerintah(this);
        bicaraNanti = getIntent().getBooleanExtra("bicara", false);
        web = new Web(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return asset(request.getUrl());
            }

            // Halaman lain tidak boleh dibuka, supaya jembatan Android tidak bisa dipakai situs luar
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOST.equals(request.getUrl().getHost());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (!HOST.equals(request.getOrigin().getHost())) {
                        request.deny();
                    } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                    } else {
                        pendingPermission = request;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1);
                    }
                });
            }
        });
        // beri jarak dari status bar dan tombol navigasi
        FrameLayout frame = new FrameLayout(this);
        frame.setFitsSystemWindows(true);
        frame.addView(web);
        setContentView(frame);
        web.loadUrl("https://" + HOST + "/index.html");
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Membuka aplikasi berarti menyalakannya lagi setelah Stop
        HpService.prefs(this).edit().putBoolean("aktif", true).apply();
        HpService.mulaiDariLayar(this);
        HpTile.segarkan(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent.getBooleanExtra("bicara", false)) bicara();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        kembali();
    }

    /** Kembali ke E-Pin; percakapan tetap jalan di latar dan dimatikan lewat tombol Stop. */
    private void kembali() {
        if (!HpService.jalan(this)) {
            finish();
            return;
        }
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) HpService.mulaiDariLayar(this);
        if (pendingPermission == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            pendingPermission.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        } else {
            pendingPermission.deny();
        }
        pendingPermission = null;
    }

    private WebResourceResponse asset(Uri url) {
        if (!HOST.equals(url.getHost())) return null;
        String name = url.getLastPathSegment() == null ? "index.html" : url.getLastPathSegment();
        String type = name.endsWith(".js") ? "text/javascript" : "text/html";
        try {
            return new WebResourceResponse(type, "utf-8", getAssets().open("public/portable/" + name));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    new HashMap<>(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private void js(String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    private static String b64(byte[] data) {
        return Base64.encodeToString(data, Base64.NO_WRAP);
    }

    private void done(int id, int status, byte[] body) {
        js("__native.done(" + id + "," + status + ",'" + b64(body) + "')");
    }

    private void event(int id, String type, byte[] data) {
        js("__native.ws(" + id + ",'" + type + "','" + b64(data) + "')");
    }

    private Request.Builder otaRequest(String url) {
        return new Request.Builder().url(url)
                .header("Activation-Version", "1")
                .header("Device-Id", deviceId)
                .header("Client-Id", clientId)
                .header("User-Agent", "epin/" + VERSION)
                .header("Accept-Language", "en-US");
    }

    private String otaBody() throws Exception {
        return new JSONObject()
                .put("version", 2).put("language", "en-US")
                .put("mac_address", deviceId).put("uuid", clientId).put("chip_model_name", "esp32")
                .put("application", new JSONObject().put("name", "xiaozhi").put("version", VERSION))
                .put("board", new JSONObject().put("type", "bread-compact-esp32").put("name", "epin").put("mac", deviceId))
                .put("display", new JSONObject().put("monochrome", false).put("width", 240).put("height", 240))
                .toString();
    }

    private void stopRadio() {
        if (player != null) {
            player.release();
            player = null;
        }
    }

    private final class Bridge {
        @JavascriptInterface
        public void request(int id, String path, String headers, String body) {
            try {
                Request request;
                final boolean isOta = path.equals("api/ota");
                if (path.equals("api/epin")) {
                    request = new Request.Builder().url(EPIN_URL)
                            .post(RequestBody.create(MediaType.get("text/plain"), body)).build();
                } else {
                    JSONObject h = new JSONObject(headers);
                    deviceId = h.getString("Device-Id");
                    clientId = h.getString("Client-Id");
                    String url = isOta ? OTA_URL : OTA_URL + "activate";
                    request = otaRequest(url)
                            .post(RequestBody.create(MediaType.get("application/json"), isOta ? otaBody() : "{}")).build();
                }
                http.newCall(request).enqueue(new Callback() {
                    @Override
                    public void onFailure(Call call, IOException e) {
                        done(id, 0, new byte[0]);
                    }

                    @Override
                    public void onResponse(Call call, Response response) {
                        try (Response r = response) {
                            byte[] data = r.body().bytes();
                            if (isOta && r.isSuccessful()) {
                                // Token disimpan di sisi Android dan tidak diberikan ke halaman
                                JSONObject json = new JSONObject(new String(data, StandardCharsets.UTF_8));
                                JSONObject ws = json.optJSONObject("websocket");
                                if (ws != null) prefs.edit().putString("websocket", ws.toString()).apply();
                                JSONObject safe = new JSONObject();
                                if (json.has("activation")) safe.put("activation", json.get("activation"));
                                data = safe.toString().getBytes(StandardCharsets.UTF_8);
                            }
                            done(id, r.code(), data);
                        } catch (Exception e) {
                            done(id, 0, new byte[0]);
                        }
                    }
                });
            } catch (Exception e) {
                done(id, 0, new byte[0]);
            }
        }

        @JavascriptInterface
        public void wsOpen(final int id) {
            try {
                if (socket != null) socket.cancel();
                socketId = id;
                JSONObject cfg = new JSONObject(prefs.getString("websocket", "{}"));
                final int version = cfg.optInt("version", 1);
                Request.Builder b = new Request.Builder().url(cfg.getString("url"))
                        .header("Protocol-Version", String.valueOf(version))
                        .header("Device-Id", deviceId)
                        .header("Client-Id", clientId);
                String token = cfg.optString("token");
                if (!token.isEmpty()) b.header("Authorization", token.contains(" ") ? token : "Bearer " + token);
                socket = http.newWebSocket(b.build(), new WebSocketListener() {
                    @Override
                    public void onOpen(WebSocket ws, Response response) {
                        event(id, "open", new byte[0]);
                    }

                    @Override
                    public void onMessage(WebSocket ws, String text) {
                        event(id, "text", text.getBytes(StandardCharsets.UTF_8));
                    }

                    @Override
                    public void onMessage(WebSocket ws, ByteString bytes) {
                        int skip = version == 3 ? 4 : version == 2 ? 16 : 0;
                        if (bytes.size() > skip) event(id, "binary", bytes.substring(skip).toByteArray());
                    }

                    @Override
                    public void onClosing(WebSocket ws, int code, String reason) {
                        ws.close(1000, null);
                        event(id, "close", new byte[0]);
                    }

                    @Override
                    public void onFailure(WebSocket ws, Throwable t, Response response) {
                        event(id, "close", new byte[0]);
                    }
                });
            } catch (Exception e) {
                event(id, "close", new byte[0]);
            }
        }

        @JavascriptInterface
        public void wsText(int id, String text) {
            if (socket != null && id == socketId) socket.send(text);
        }

        @JavascriptInterface
        public void wsBinary(int id, String data) {
            if (socket == null || id != socketId) return;
            byte[] audio = Base64.decode(data, Base64.NO_WRAP);
            int version = 1;
            try {
                version = new JSONObject(prefs.getString("websocket", "{}")).optInt("version", 1);
            } catch (Exception ignored) {
                // konfigurasi rusak: pakai versi 1
            }
            if (version == 3) {
                audio = ByteBuffer.allocate(4 + audio.length).put((byte) 0).put((byte) 0)
                        .putShort((short) audio.length).put(audio).array();
            } else if (version == 2) {
                audio = ByteBuffer.allocate(16 + audio.length).putShort((short) 2).putShort((short) 0)
                        .putInt(0).putInt(0).putInt(audio.length).put(audio).array();
            }
            socket.send(ByteString.of(audio));
        }

        @JavascriptInterface
        public void wsClose(int id) {
            if (socket != null && id == socketId) socket.close(1000, null);
        }

        @JavascriptInterface
        public void radioPlay(final String url, final double volume) {
            runOnUiThread(() -> {
                stopRadio();
                try {
                    player = new MediaPlayer();
                    player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build());
                    player.setVolume((float) volume, (float) volume);
                    player.setDataSource(url);
                    player.setOnPreparedListener(p -> {
                        p.start();
                        js("__native.radio('playing')");
                    });
                    player.setOnErrorListener((p, what, extra) -> {
                        js("__native.radio('error')");
                        return true;
                    });
                    player.setOnCompletionListener(p -> js("__native.radio('ended')"));
                    player.prepareAsync();
                } catch (Exception e) {
                    js("__native.radio('error')");
                }
            });
        }

        @JavascriptInterface
        public void radioVolume(final double volume) {
            runOnUiThread(() -> { if (player != null) player.setVolume((float) volume, (float) volume); });
        }

        @JavascriptInterface
        public void hp(final int id, final String aksi, final String argumen) {
            antrean.execute(() -> {
                String hasil;
                try {
                    if (HpService.prefs(PortableActivity.this).getBoolean("jeda", false)) {
                        throw new IllegalStateException("Epin sedang dijeda");
                    }
                    hasil = perintah.jalankan(aksi, new JSONObject(argumen)).toString();
                } catch (Exception e) {
                    hasil = "{\"gagal\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}";
                }
                js("__native.hp(" + id + ",'" + b64(hasil.getBytes(StandardCharsets.UTF_8)) + "')");
            });
        }

        @JavascriptInterface
        public void userSpoke() {
            HpPerintah.ucapan++;
        }

        @JavascriptInterface
        public void setDevice(String device) {
            HpService.prefs(PortableActivity.this).edit().putString("device", device).apply();
        }

        @JavascriptInterface
        public void openSettings() {
            runOnUiThread(() -> startActivity(new Intent(PortableActivity.this, HpActivity.class)));
        }

        @JavascriptInterface
        public void ready() {
            if (bicaraNanti) {
                bicaraNanti = false;
                bicara();
            }
        }

        @JavascriptInterface
        public void close() {
            runOnUiThread(PortableActivity.this::kembali);
        }

        @JavascriptInterface
        public void radioStop() {
            runOnUiThread(PortableActivity.this::stopRadio);
        }
    }

    @Override
    protected void onStop() {
        // Percakapan hanya dihentikan jika tidak diizinkan berjalan di latar
        if (!HpService.jalan(this) || HpService.prefs(this).getBoolean("jeda", false)) jeda();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        if (layar == this) layar = null;
        antrean.shutdown();
        stopRadio();
        if (socket != null) socket.cancel();
        web.destroy();
        web = null;
        HpService.mulai(this); // perbarui tombol Bicara di notifikasi
        super.onDestroy();
    }
}
