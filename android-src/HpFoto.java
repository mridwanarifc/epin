package id.cahyono.epindigital;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.pm.PackageManager;
import android.graphics.ImageFormat;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.media.Image;
import android.media.ImageReader;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Size;
import android.view.Surface;
import android.view.TextureView;
import android.view.WindowManager;
import android.widget.Toast;

import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;

/** Mengambil satu foto. Pratinjaunya tampil di layar, hasilnya disimpan di Galeri (album Epin). */
public class HpFoto extends Activity implements TextureView.SurfaceTextureListener {
    static volatile CountDownLatch selesai;
    static volatile String hasil, galat;

    private final Handler utama = new Handler(Looper.getMainLooper());
    private CameraDevice kamera;
    private ImageReader pembaca;
    private TextureView layar;
    private boolean tuntas;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (android.os.Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        layar = new TextureView(this);
        layar.setSurfaceTextureListener(this);
        setContentView(layar);
        Toast.makeText(this, "Epin mengambil foto", Toast.LENGTH_SHORT).show();
        utama.postDelayed(() -> akhiri(null, "Kamera tidak merespons"), 8000);
    }

    private void akhiri(String nama, String pesan) {
        if (tuntas) return;
        tuntas = true;
        hasil = nama;
        galat = pesan;
        utama.removeCallbacksAndMessages(null);
        if (kamera != null) kamera.close();
        if (pembaca != null) pembaca.close();
        CountDownLatch s = selesai;
        if (s != null) s.countDown();
        finish();
    }

    @Override
    public void onSurfaceTextureAvailable(SurfaceTexture tekstur, int w, int h) {
        try {
            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                akhiri(null, "Izin kamera belum diberikan");
                return;
            }
            boolean depan = "depan".equals(getIntent().getStringExtra("kamera"));
            int arah = depan ? CameraCharacteristics.LENS_FACING_FRONT : CameraCharacteristics.LENS_FACING_BACK;
            CameraManager cm = getSystemService(CameraManager.class);
            for (String id : cm.getCameraIdList()) {
                CameraCharacteristics c = cm.getCameraCharacteristics(id);
                Integer hadap = c.get(CameraCharacteristics.LENS_FACING);
                if (hadap == null || hadap != arah) continue;
                Size[] ukuran = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP).getOutputSizes(ImageFormat.JPEG);
                Size foto = ukuran[0];
                for (Size s : ukuran) {
                    if ((long) s.getWidth() * s.getHeight() > (long) foto.getWidth() * foto.getHeight()) foto = s;
                }
                Size[] kecil = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP).getOutputSizes(SurfaceTexture.class);
                for (Size s : kecil) {
                    if (s.getWidth() <= 1280 && (long) s.getWidth() * foto.getHeight() == (long) s.getHeight() * foto.getWidth()) {
                        tekstur.setDefaultBufferSize(s.getWidth(), s.getHeight());
                        break;
                    }
                }
                Integer putar = c.get(CameraCharacteristics.SENSOR_ORIENTATION);
                pembaca = ImageReader.newInstance(foto.getWidth(), foto.getHeight(), ImageFormat.JPEG, 1);
                pembaca.setOnImageAvailableListener(this::simpan, utama);
                buka(cm, id, new Surface(tekstur), putar == null ? 90 : putar);
                return;
            }
            akhiri(null, "Kamera tidak ditemukan");
        } catch (Exception e) {
            akhiri(null, "Kamera gagal dibuka");
        }
    }

    @SuppressWarnings({"deprecation", "MissingPermission"})
    private void buka(CameraManager cm, String id, Surface pratinjau, int putar) throws Exception {
        cm.openCamera(id, new CameraDevice.StateCallback() {
            @Override
            public void onOpened(CameraDevice d) {
                kamera = d;
                try {
                    d.createCaptureSession(Arrays.asList(pratinjau, pembaca.getSurface()), new CameraCaptureSession.StateCallback() {
                        @Override
                        public void onConfigured(CameraCaptureSession sesi) {
                            try {
                                CaptureRequest.Builder p = d.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                                p.addTarget(pratinjau);
                                sesi.setRepeatingRequest(p.build(), null, utama);
                                // Jeda supaya fokus dan pencahayaan sempat menyesuaikan
                                utama.postDelayed(() -> {
                                    try {
                                        CaptureRequest.Builder f = d.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
                                        f.addTarget(pembaca.getSurface());
                                        f.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
                                        f.set(CaptureRequest.JPEG_ORIENTATION, putar);
                                        sesi.capture(f.build(), null, utama);
                                    } catch (Exception e) {
                                        akhiri(null, "Gagal mengambil foto");
                                    }
                                }, 1500);
                            } catch (Exception e) {
                                akhiri(null, "Gagal menyiapkan kamera");
                            }
                        }

                        @Override
                        public void onConfigureFailed(CameraCaptureSession sesi) {
                            akhiri(null, "Gagal menyiapkan kamera");
                        }
                    }, utama);
                } catch (Exception e) {
                    akhiri(null, "Gagal menyiapkan kamera");
                }
            }

            @Override
            public void onDisconnected(CameraDevice d) {
                akhiri(null, "Kamera sedang dipakai aplikasi lain");
            }

            @Override
            public void onError(CameraDevice d, int kode) {
                akhiri(null, "Kamera bermasalah");
            }
        }, utama);
    }

    private void simpan(ImageReader r) {
        try (Image g = r.acquireNextImage()) {
            ByteBuffer b = g.getPlanes()[0].getBuffer();
            byte[] data = new byte[b.remaining()];
            b.get(data);
            String nama = "Epin_" + new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(new Date()) + ".jpg";
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, nama);
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            v.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Epin");
            Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            try (OutputStream o = getContentResolver().openOutputStream(uri)) {
                o.write(data);
            }
            akhiri(nama, null);
        } catch (Exception e) {
            akhiri(null, "Foto gagal disimpan");
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        akhiri(null, "Kamera tertutup sebelum foto diambil");
    }

    @Override
    public void onSurfaceTextureSizeChanged(SurfaceTexture s, int w, int h) {
    }

    @Override
    public boolean onSurfaceTextureDestroyed(SurfaceTexture s) {
        return true;
    }

    @Override
    public void onSurfaceTextureUpdated(SurfaceTexture s) {
    }
}
