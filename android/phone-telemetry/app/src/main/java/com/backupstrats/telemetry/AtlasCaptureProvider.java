package com.backupstrats.telemetry;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.UUID;

/** A temporary write grant for one explicitly launched platform camera capture. */
public final class AtlasCaptureProvider extends ContentProvider {
    static File directory(Context c) { return new File(c.getNoBackupFilesDir(), "atlas-camera"); }
    static Uri create(Context c, boolean video) throws IOException {
        File dir = directory(c);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Camera staging unavailable");
        String name = UUID.randomUUID() + (video ? ".mp4" : ".jpg");
        if (!new File(dir, name).createNewFile()) throw new IOException("Camera staging failed");
        return new Uri.Builder().scheme("content").authority(c.getPackageName()+".atlas.capture")
                .appendPath(name).build();
    }
    static File capture(Context c, Uri uri) {
        if (uri == null || !(c.getPackageName()+".atlas.capture").equals(uri.getAuthority())
                || uri.getPathSegments().size()!=1) throw new IllegalArgumentException("Invalid capture");
        String name = uri.getLastPathSegment();
        if (name == null || !name.matches("[a-f0-9-]{36}\\.(mp4|jpg)"))
            throw new IllegalArgumentException("Invalid capture");
        return new File(directory(c), name);
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) {
        return capture(getContext(),u).getName().endsWith(".mp4") ? "video/mp4" : "image/jpeg";
    }
    @Override public Cursor query(Uri u,String[] projection,String s,String[] a,String order) {
        File f = capture(getContext(),u);
        String[] cols = projection == null ? new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE} : projection;
        MatrixCursor m = new MatrixCursor(cols);
        MatrixCursor.RowBuilder row = m.newRow();
        for(String col:cols) row.add(OpenableColumns.SIZE.equals(col) ? Long.valueOf(f.length()) :
            OpenableColumns.DISPLAY_NAME.equals(col) ? f.getName() : null);
        return m;
    }
    @Override public ParcelFileDescriptor openFile(Uri u,String mode) throws FileNotFoundException {
        File f = capture(getContext(),u);
        if(!f.isFile()) throw new FileNotFoundException("Expired capture");
        int flags = ParcelFileDescriptor.parseMode(mode) & ~ParcelFileDescriptor.MODE_CREATE;
        return ParcelFileDescriptor.open(f,flags);
    }
    @Override public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    @Override public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
    @Override public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
}
