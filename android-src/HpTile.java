package id.cahyono.epindigital;

import android.annotation.SuppressLint;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** Tombol Start/Stop Kendali HP di panel notifikasi. */
public class HpTile extends TileService {
    static void segarkan(Context c) {
        if (Build.VERSION.SDK_INT >= 24) requestListeningState(c, new ComponentName(c, HpTile.class));
    }

    private void gambar() {
        Tile t = getQsTile();
        if (t == null) return;
        t.setState(HpService.jalan(this) ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel("Kendali HP");
        t.updateTile();
    }

    @Override
    public void onStartListening() {
        gambar();
    }

    @Override
    public void onClick() {
        if (isLocked()) unlockAndRun(this::ubah);
        else ubah();
    }

    /** Ditekan saat ON: langsung matikan koneksi & cabut aksesibilitas.
     *  Ditekan saat OFF: nyalakan koneksi, lalu buka halaman Pengaturan > Kendali HP. */
    private void ubah() {
        if (HpService.jalan(this)) {
            HpService.matikan(this);
        } else {
            HpService.nyalakan(this);
            buka();
        }
        gambar();
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    @SuppressWarnings("deprecation")
    private void buka() {
        // Halaman tersendiri, lepas dari MainActivity/index.html.
        Intent i = new Intent(this, KendaliActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_IMMUTABLE));
        } else {
            startActivityAndCollapse(i);
        }
    }
}
