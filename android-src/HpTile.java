package id.cahyono.epindigital;

import android.annotation.SuppressLint;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** Tombol Start/Stop di panel notifikasi (Quick Settings). */
public class HpTile extends TileService {
    static void segarkan(Context c) {
        if (Build.VERSION.SDK_INT >= 24) requestListeningState(c, new ComponentName(c, HpTile.class));
    }

    private void gambar() {
        Tile t = getQsTile();
        if (t == null) return;
        boolean jalan = HpService.jalan(this);
        t.setState(jalan ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel("Epin HP");
        t.updateTile();
    }

    @Override
    public void onStartListening() {
        gambar();
    }

    @Override
    public void onClick() {
        if (isLocked()) {
            unlockAndRun(this::ubah);
        } else {
            ubah();
        }
    }

    private void ubah() {
        if (HpService.jalan(this)) {
            HpService.matikan(this);
            gambar();
        } else {
            // Mikrofon hanya boleh dinyalakan dari layar, jadi aplikasinya dibuka
            HpService.prefs(this).edit().putBoolean("aktif", true).putBoolean("jeda", false).apply();
            buka();
        }
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    @SuppressWarnings("deprecation")
    private void buka() {
        Intent i = new Intent(this, PortableActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_IMMUTABLE));
        } else {
            startActivityAndCollapse(i);
        }
    }
}
