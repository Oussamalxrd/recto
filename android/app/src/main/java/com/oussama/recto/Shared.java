// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;
import java.util.UUID;

/**
 * The one file that is being shared, for the app the person picked. It has a random address of its own
 * that ends after an hour; Android lets only that app in, and nothing else can be asked for. The addresses
 * are written down because Android may stop Recto while the other app is still at work.
 */
public class Shared extends ContentProvider {
    private static final long HOUR = 3600000L;

    static Uri offer(Context c, File book, String name) {
        SharedPreferences list = list(c);
        SharedPreferences.Editor e = list.edit();
        for (String key : list.getAll().keySet()) if (find(c, key) == null) e.remove(key);
        String key = UUID.randomUUID().toString();
        e.putString(key, System.currentTimeMillis() + HOUR + "/" + book.getName()).commit();
        return new Uri.Builder().scheme("content").authority(c.getPackageName() + ".shared").appendPath(key).appendPath(name).build();
    }

    private static SharedPreferences list(Context c) { return c.getSharedPreferences("shared", Context.MODE_PRIVATE); }

    private static File find(Context c, String key) {
        String[] it = list(c).getString(key, "0/").split("/", 2);
        if (Long.parseLong(it[0]) < System.currentTimeMillis() || !it[1].matches("[\\w-]+\\.epub")) return null;
        File f = new File(new File(c.getFilesDir(), "books"), it[1]);
        return f.isFile() ? f : null;
    }

    private File find(Uri uri) {
        List<String> path = uri.getPathSegments();
        return path.size() == 2 ? find(getContext(), path.get(0)) : null;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = find(uri);
        if (f == null || !"r".equals(mode)) throw new FileNotFoundException("not shared");
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] columns, String where, String[] with, String order) {
        if (columns == null) columns = new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
        MatrixCursor c = new MatrixCursor(columns, 1);
        File f = find(uri);
        if (f == null) return c;
        MatrixCursor.RowBuilder row = c.newRow();
        for (String k : columns) row.add(OpenableColumns.DISPLAY_NAME.equals(k) ? uri.getLastPathSegment() : OpenableColumns.SIZE.equals(k) ? (Object) f.length() : null);
        return c;
    }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return "application/epub+zip"; }
    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String where, String[] with) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String where, String[] with) { throw new UnsupportedOperationException(); }
}
