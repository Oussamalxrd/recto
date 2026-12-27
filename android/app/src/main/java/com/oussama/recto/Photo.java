// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.ColorSpace;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.Executor;
import java.util.function.Consumer;

/**
 * The reader's picture: one chosen on this phone, or the photo of the Google account. The page gets it
 * as a data URL and keeps only the square it cuts out of it; nothing is stored here.
 */
final class Photo {
    static final int PICK = 4;
    /** The only place Google's photos come from. */
    static final String HOST = "https://lh3.googleusercontent.com";
    private static final int SHORT = 1536, LONG = 4096, MOST = 5 << 20; // as in picture.js; bytes from Google

    private final Activity activity;
    private final Executor io;
    private final Consumer<String> page; // called on any thread

    Photo(Activity activity, Executor io, Consumer<String> page) {
        this.activity = activity;
        this.io = io;
        this.page = page;
    }

    /** The phone's own picker shows the picture to Recto and nothing else, so no permission is needed. */
    void pick() {
        Intent any = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
        if (Build.VERSION.SDK_INT >= 33 && open(new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*"))) return;
        if (!open(any)) page.accept("recto.say('This phone has no app for choosing pictures')");
    }

    private boolean open(Intent i) {
        try { activity.startActivityForResult(i, PICK); return true; }
        catch (ActivityNotFoundException | SecurityException e) { return false; }
    }

    void onResult(Intent data) {
        Uri uri = data == null ? null : data.getData();
        if (uri == null) return;
        page.accept("recto.picture.coming()"); // one that is only in the cloud can take a while
        io.execute(() -> {
            String out = "";
            try { out = small(ImageDecoder.createSource(activity.getContentResolver(), uri)); }
            catch (IOException | RuntimeException | OutOfMemoryError e) { Log.w("Recto", "picture", e); }
            page.accept("recto.picture.take('" + out + "')"); // Base64 needs no quoting
        });
    }

    /** Upright, and without what is hidden in the file. The phone also knows kinds that its web view doesn't, such as HEIC. */
    private static String small(ImageDecoder.Source source) throws IOException {
        Bitmap b = ImageDecoder.decodeBitmap(source, (decoder, info, s) -> {
            int w = info.getSize().getWidth(), h = info.getSize().getHeight();
            double k = Math.min(1, Math.min(SHORT / (double) Math.min(w, h), LONG / (double) Math.max(w, h)));
            decoder.setTargetSize(Math.max(1, (int) Math.round(w * k)), Math.max(1, (int) Math.round(h * k)));
            decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
        });
        boolean clear = b.hasAlpha();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        if (!b.compress(clear ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG, 92, out)) throw new IOException("not written");
        b.recycle();
        return url(clear ? "image/png" : "image/jpeg", out.toByteArray());
    }

    private static String url(String type, byte[] data) { return "data:" + type + ";base64," + Base64.encodeToString(data, Base64.NO_WRAP); }

    /** The photo at this address, if it is on this host, also after every redirect. The key to the Drive is never sent along. */
    static String fetch(String link, String host) throws IOException {
        for (int hop = 0; hop < 4; hop++) {
            if (!link.startsWith(host + "/")) throw new IllegalArgumentException("not Google’s place for photos");
            HttpURLConnection c = (HttpURLConnection) new URL(link).openConnection();
            try {
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(15000);
                c.setReadTimeout(30000);
                int code = c.getResponseCode();
                String next = c.getHeaderField("Location"), type = c.getContentType();
                if (code >= 300 && code < 400 && next != null) { link = new URL(new URL(link), next).toString(); continue; }
                if (code != 200) throw new Drive.Refused(code, "");
                if (type == null || !type.matches("image/[\\w.+-]+")) throw new IllegalStateException("not a picture");
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[1 << 14];
                try (InputStream in = c.getInputStream()) {
                    for (int n; (n = in.read(buf)) > 0; ) {
                        out.write(buf, 0, n);
                        if (out.size() > MOST) throw new IllegalStateException("too large");
                    }
                }
                return url(type, out.toByteArray());
            } finally { c.disconnect(); }
        }
        throw new IllegalStateException("too many redirects");
    }
}
