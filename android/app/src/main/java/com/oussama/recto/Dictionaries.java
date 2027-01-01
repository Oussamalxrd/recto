// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The dictionaries for Look Up. Each is one file from one fixed place, and only fetched when the reader taps Download; which
 * ones there are, their size and SHA-256 stand in web/js/dictionary/list.js, a part of the app.
 * They lie where neither the backup nor the move to a new phone looks. A file gets its name only when all of it is there
 * and right. The page reads them piece by piece, see piece().
 */
final class Dictionaries {
    private static final String HOST = "https://oussamalxrd.github.io", PLACE = "/recto-dictionaries/", TAG = "Recto";
    private static final String CODE = "[a-z]{2,3}(?:-[a-z]{2,3})?"; // "de", or "de-en": German explained in English
    private static final Pattern FILE = Pattern.compile("(" + CODE + ")-(\\d{1,6})\\.dictionary");
    private static final long SPARE = 8L << 20; // bytes that stay free
    private static final int MOST = 8 << 20; // of one piece

    private static Dictionaries self;
    static synchronized Dictionaries of(Context c) {
        if (self == null) self = new Dictionaries(c.getApplicationContext());
        return self;
    }

    /** kind: what went wrong, in the words of WRONG in dictionaries.js. */
    private static final class Fault extends IOException {
        final String kind;
        Fault(String kind, Exception cause) { super(kind, cause); this.kind = kind; }
    }
    private static final class Job {
        String code, sha256;
        int version;
        long size;
        volatile boolean stopped;
        volatile HttpURLConnection line;
    }

    private final Context app;
    private final File dir;
    private final ExecutorService io = Executors.newCachedThreadPool(); // none waits for another, which may have come to a halt
    private final Map<String, Job> coming = new HashMap<>();
    private final Set<File> writing = new HashSet<>();
    private int count;
    private Consumer<JSONObject> listener;

    private Dictionaries(Context app) {
        this.app = app;
        dir = new File(app.getNoBackupFilesDir(), "dictionaries");
        // of downloads the phone had ended: there is only one of this class, so nothing can be on its way yet
        File[] halves = dir.listFiles((d, n) -> n.endsWith(".part"));
        if (halves != null) for (File f : halves) f.delete();
    }

    /** The page hears { code, part } on the way and { code, kind } at the end; the kind of a good one is "done". */
    synchronized void listen(Consumer<JSONObject> l) { listener = l; }
    /** A new page may be listening before the old one is gone. */
    synchronized void forget(Consumer<JSONObject> l) { if (listener == l) listener = null; }
    private synchronized void tell(String code, String key, Object value) {
        try { if (listener != null) listener.accept(new JSONObject().put("code", code).put(key, value)); }
        catch (JSONException never) { /* plain values */ }
    }

    private static String name(String code, int version) { return code + "-" + version + ".dictionary"; }
    private File[] files(String code) {
        // never only what it begins with: "de-en-1.dictionary" is none of "de"
        Pattern own = Pattern.compile(Pattern.quote(code) + "-\\d{1,6}\\.dictionary(?:\\.\\d+\\.part)?");
        File[] all = dir.listFiles((d, n) -> own.matcher(n).matches());
        return all == null ? new File[0] : all;
    }

    /** What is here: { de: { version, size } }, of each language the newest. */
    JSONObject have() {
        JSONObject out = new JSONObject();
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) {
            Matcher m = FILE.matcher(f.getName());
            if (!m.matches()) continue;
            int version = Integer.parseInt(m.group(2));
            JSONObject known = out.optJSONObject(m.group(1));
            if (known != null && known.optInt("version") >= version) continue;
            try { out.put(m.group(1), new JSONObject().put("version", version).put("size", f.length())); }
            catch (JSONException never) { /* plain values */ }
        }
        return out;
    }

    synchronized JSONArray coming() { return new JSONArray(coming.keySet()); }

    /** Fetches one. If it is on its way already, the page only hears the rest. */
    synchronized void get(String code, int version, long size, String sha256) {
        if (!FILE.matcher(name(code, version)).matches() || !sha256.matches("[0-9a-f]{64}") || size < 1) throw new IllegalArgumentException("no dictionary");
        if (coming.containsKey(code)) return;
        if (new File(dir, name(code, version)).isFile()) { tell(code, "kind", "done"); return; }
        Job j = new Job();
        j.code = code;
        j.version = version;
        j.size = size;
        j.sha256 = sha256;
        coming.put(code, j);
        io.execute(() -> {
            String kind = "done";
            try { fetch(j); }
            catch (Exception e) {
                kind = e instanceof Fault ? ((Fault) e).kind : "place";
                if (!j.stopped) Log.w(TAG, "dictionary", e);
            }
            synchronized (this) { if (coming.remove(code, j)) tell(code, "kind", kind); }
        });
    }

    /** At once: what the job still has to put away it does by itself, and nobody hears of it any more. */
    synchronized void stop(String code) {
        Job j = coming.remove(code);
        if (j == null) return;
        j.stopped = true;
        tell(code, "kind", "cancelled");
        HttpURLConnection c = j.line;
        if (c != null) io.execute(c::disconnect); // ends a read that waits
    }
    private synchronized void onward(Job j, double part) { if (coming.get(j.code) == j) tell(j.code, "part", part); }

    synchronized void remove(String code) {
        if (!code.matches(CODE)) return;
        for (File f : files(code)) if (!f.getName().endsWith(".part")) f.delete();
    }

    /** Recto Test never asks the real place, only a pretend one. */
    private String host() throws IOException { return BuildConfig.TRIAL ? Drive.pretend(app) : HOST; }

    /** Only from this host, also after every redirect. */
    private HttpURLConnection connect(Job j) throws IOException {
        String host = host(), link = host + PLACE + name(j.code, j.version);
        for (int hop = 0; hop < 4; hop++) {
            if (!link.startsWith(host + "/")) break;
            HttpURLConnection c = (HttpURLConnection) new URL(link).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "Recto-Android");
            c.setRequestProperty("Accept-Encoding", "identity");
            j.line = c;
            if (j.stopped) throw new IOException("stopped"); // before there was a line to cut
            int code = c.getResponseCode();
            if (code == 200) return c;
            String next = c.getHeaderField("Location");
            c.disconnect();
            if (code < 300 || code >= 400 || next == null) throw new Fault("server", new IOException("answer " + code));
            link = new URL(new URL(link), next).toString();
        }
        throw new Fault("server", new IOException("led elsewhere"));
    }

    private void fetch(Job j) throws Exception {
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Fault("place", null);
        if (dir.getUsableSpace() < j.size + SPARE) throw new Fault("full", null);
        File part;
        synchronized (this) {
            if (j.stopped) throw new IOException("stopped");
            for (File f : files(j.code)) if (f.getName().endsWith(".part") && !writing.contains(f)) f.delete(); // of a download the phone had ended
            // a name of its own: one that was cancelled may still be putting its file away
            part = new File(dir, name(j.code, j.version) + "." + ++count + ".part");
            writing.add(part);
        }
        try { fetch(j, part); }
        finally {
            part.delete();
            synchronized (this) { writing.remove(part); }
        }
    }
    private void fetch(Job j, File part) throws Exception {
        HttpURLConnection c;
        try { c = connect(j); }
        catch (Fault e) { throw e; }
        catch (IOException e) { throw new Fault("offline", e); }
        try {
            MessageDigest sum = MessageDigest.getInstance("SHA-256");
            long done = 0, told = 0;
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part)) {
                byte[] buf = new byte[1 << 16];
                for (int n; (n = read(in, buf)) > 0; ) {
                    if (j.stopped) throw new IOException("stopped");
                    if ((done += n) > j.size) throw new Fault("damaged", null);
                    write(out, buf, n);
                    sum.update(buf, 0, n);
                    long now = System.currentTimeMillis();
                    if (now - told > 150) { told = now; onward(j, (double) done / j.size); }
                }
                out.getFD().sync();
            }
            if (done < j.size) throw new Fault("cut", null);
            StringBuilder hex = new StringBuilder();
            for (byte b : sum.digest()) hex.append(String.format("%02x", b));
            if (!j.sha256.contentEquals(hex)) throw new Fault("damaged", null);
            synchronized (this) {
                if (j.stopped) throw new IOException("stopped");
                Files.move(part.toPath(), new File(dir, name(j.code, j.version)).toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
                for (File f : files(j.code)) if (!f.getName().equals(name(j.code, j.version)) && !writing.contains(f)) f.delete(); // the one it takes the place of
            }
        } finally { c.disconnect(); }
    }
    private static int read(InputStream in, byte[] buf) throws Fault {
        try { return in.read(buf); }
        catch (IOException e) { throw new Fault("cut", e); }
    }
    private static void write(FileOutputStream out, byte[] buf, int n) throws Fault {
        try { out.write(buf, 0, n); }
        catch (IOException e) { throw new Fault(String.valueOf(e.getMessage()).contains("ENOSPC") ? "full" : "place", e); }
    }

    /**
     * A piece of a file, less at its end. The page asks for it in the address and not with a Range header: the web view
     * may apply that one a second time, to what it is given.
     */
    byte[] piece(String file, String from, String length) throws IOException {
        if (!FILE.matcher(file).matches() || from == null || length == null || !from.matches("\\d{1,10}") || !length.matches("\\d{1,8}")) throw new IOException("bad piece");
        long at = Long.parseLong(from);
        int n = Integer.parseInt(length);
        if (n > MOST) throw new IOException("too much at once");
        try (RandomAccessFile f = new RandomAccessFile(new File(dir, file), "r")) {
            byte[] out = new byte[(int) Math.max(0, Math.min(n, f.length() - at))];
            f.seek(at);
            f.readFully(out);
            return out;
        }
    }
}
