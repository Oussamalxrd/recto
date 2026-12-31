// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.MalformedURLException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;
import java.util.zip.ZipFile;

/**
 * A place free books are downloaded from: Gutenberg, StandardEbooks, Hindawi and Thahabi. A book comes when the reader taps Get, a cover when
 * it comes near the screen, both straight from the source's own server and kept nowhere but on this device. Each class talks to one
 * host only, which is told honestly who asks. A whole book lies in the inbox, as any file that is added, until the page has taken it (free.js).
 * If a source answers with a page instead of a book, as one that checks for robots, Recto stops there. The reader can pass that check
 * in a window of its own (SourcePage.java), as in any browser, and the file that window is given is the one that is fetched. Never try to get
 * around a check.
 */
abstract class BookSource {
    static final String TAG = "Recto", WHO = "Recto/" + BuildConfig.VERSION_NAME + " (+https://github.com/Oussamalxrd/recto)";
    static final long MOST = 300L << 20;
    private static final long SPARE = 32L << 20; // bytes that stay free, and of one book
    private static final int COVER = 6 << 20, COVERS = 40 << 20; // bytes of a cover at most, and of all that are kept
    private static final AtomicInteger COUNT = new AtomicInteger();

    /** kind: what went wrong, in the words of WRONG in free.js; "check" is for the reader, see SourcePage. */
    static final class Fault extends IOException {
        final String kind;
        Fault(String kind, Exception cause) { super(kind, cause); this.kind = kind; }
    }
    /** What to ask for, and what must come. */
    static final class Job {
        final String n, path;
        String who = WHO, cookie; // others only after a check, see caught()
        String host; // where the window found the file, if not at the usual host
        boolean passed;
        volatile boolean stopped;
        volatile HttpURLConnection line;
        Job(String n, String path) { this.n = n; this.path = path; }
    }

    private static BookSource[] all;
    static synchronized BookSource[] all(Context c) {
        if (all == null) { Context app = c.getApplicationContext(); all = new BookSource[] { new Hindawi(app), new Gutenberg(app), new StandardEbooks(app), new Thahabi(app) }; }
        return all;
    }
    /** Whose book it is. n: its key in Recto's list (freelist.js), which is also the name of its files. */
    static BookSource of(Context c, String n) {
        for (BookSource s : all(c)) if (n != null && s.knows(n)) return s;
        throw new IllegalArgumentException("no book");
    }

    final Context app;
    private final File inbox, covers;
    private final ExecutorService books = Executors.newFixedThreadPool(3), pictures = Executors.newFixedThreadPool(2), cut = Executors.newCachedThreadPool();
    final Map<String, Job> coming = new HashMap<>();
    private final Map<String, String> here = new LinkedHashMap<>(); // name -> file in the inbox
    private final Set<String> asked = new HashSet<>(); // covers on their way
    private Consumer<JSONObject> listener;
    private String shown; // the book the window is open for

    BookSource(Context app) {
        this.app = app;
        inbox = new File(app.getCacheDir(), "inbox");
        covers = new File(app.getCacheDir(), "free-covers"); // Android may empty it: they come again
    }

    /** As the reader knows it. */
    abstract String name();
    /** The one host, with its scheme. */
    abstract String home();
    /** Its domain, with everything under it: what the window may show. */
    abstract String domain();
    abstract boolean knows(String n);
    abstract String pathOf(String n);
    /** The reader makes the file on the page of the book, in the window. */
    boolean byHand() { return false; }
    /** Another address of the same file, to which the first one leads. */
    boolean leadsTo(String path, String n) { return false; }
    /** Where a cover is; version: what the list knows of it. null: this one isn't asked for. */
    abstract String coverOf(String n, String version);

    /** The one thing Recto Test asks for on the internet, unless it knows a pretend server: then that one stands in for the sources too. */
    private boolean pretended() { return BuildConfig.TRIAL && Drive.pretends(app); }
    final String host() throws IOException { return pretended() ? Drive.pretend(app) : home(); }

    void get(String n) { start(new Job(n, pathOf(n))); }

    /** The page hears { n, part } on the way and { n, kind, file } at the end, where the kind of a good one is "done". */
    synchronized void listen(Consumer<JSONObject> l) { listener = l; }
    /** A new page may be listening before the old one is gone. */
    synchronized void forget(Consumer<JSONObject> l) { if (listener == l) listener = null; }
    synchronized void tell(String n, String key, Object value, String file) {
        try { if (listener != null) listener.accept(new JSONObject().put("n", n).put(key, value).put("file", file)); }
        catch (JSONException never) { /* plain values */ }
    }

    /** For a page that starts: adds what is on its way, and what has come and was not taken yet. */
    synchronized void state(JSONArray names, JSONObject files) throws JSONException {
        for (String n : coming.keySet()) names.put(n);
        for (Map.Entry<String, String> e : here.entrySet()) files.put(e.getKey(), e.getValue());
        if (shown != null) names.put(shown);
    }
    synchronized void taken(String n) { here.remove(n); }

    synchronized void start(Job j) {
        if (coming.containsKey(j.n)) return;
        if (here.containsKey(j.n)) { tell(j.n, "kind", "done", here.get(j.n)); return; }
        coming.put(j.n, j);
        books.execute(() -> {
            String kind = "done", file = null;
            try { file = fetch(j); }
            catch (Exception e) {
                kind = e instanceof Fault ? ((Fault) e).kind : "place";
                if (!j.stopped) Log.w(TAG, "free book", e);
            }
            synchronized (this) {
                if (coming.remove(j.n, j)) {
                    if (file != null) here.put(j.n, file);
                    // the reader has passed a check and it still is no book: that is the end, not another window
                    tell(j.n, "kind", j.passed && kind.equals("check") ? "server" : kind, file);
                } else if (file != null) new File(inbox, file).delete(); // stopped in the last moment
            }
        });
    }

    /** At once: what the job still has to put away it does by itself, and nobody hears of it any more. */
    synchronized void stop(String n) {
        Job j = coming.remove(n);
        if (j == null) return;
        j.stopped = true;
        tell(n, "kind", "cancelled", null);
        HttpURLConnection c = j.line;
        if (c != null) cut.execute(c::disconnect); // ends a read that waits
    }
    private synchronized void onward(Job j, double part) { if (coming.get(j.n) == j) tell(j.n, "part", part, null); }

    /** Only from this host, also after every redirect; a file the reader has made may lie at another one of the same domain. */
    HttpURLConnection connect(String path, Job j) throws IOException {
        String host = j != null && j.host != null ? j.host : host(), link = host + path;
        for (int hop = 0; hop < 4 && (link.startsWith(host + "/") || byHand() && isTheirs(link)); hop++) {
            HttpURLConnection c = (HttpURLConnection) new URL(link).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", j == null ? WHO : j.who);
            c.setRequestProperty("Accept-Encoding", "identity");
            if (j != null) {
                if (j.cookie != null && link.startsWith(host + "/")) c.setRequestProperty("Cookie", j.cookie);
                j.line = c;
                if (j.stopped) throw new IOException("stopped"); // before there was a line to cut
            }
            int code;
            try { code = c.getResponseCode(); }
            catch (IOException e) { throw new Fault("offline", e); }
            if (code == 200) return c;
            String next = c.getHeaderField("Location");
            c.disconnect();
            if (code < 300 || code >= 400 || next == null) throw refused(code);
            try { link = new URL(new URL(link), next).toString(); }
            catch (MalformedURLException e) { throw new Fault("server", e); }
        }
        throw refused(302);
    }
    /** The host answered, but not with a file. Not there, or broken: a check looks different. */
    private static Fault refused(int code) { return new Fault(code == 404 || code == 410 || code >= 500 && code != 503 ? "server" : "check", new IOException("answer " + code)); }
    /** A server may call its books anything, so only the file itself says whether it is one. */
    private static boolean isEpub(File f) {
        try (ZipFile z = new ZipFile(f)) { return z.getEntry("META-INF/container.xml") != null; }
        catch (IOException e) { return false; }
    }
    private static String newName() { return System.currentTimeMillis() + "-free" + COUNT.incrementAndGet() + ".epub"; }

    /** Returns the name of the file in the inbox. */
    private String fetch(Job j) throws Exception {
        if (j.stopped) throw new IOException("stopped"); // while it waited for its turn
        if (!inbox.isDirectory() && !inbox.mkdirs()) throw new Fault("place", null);
        String name = newName();
        File part = new File(inbox, name + ".part");
        HttpURLConnection c = connect(j.path, j);
        try {
            long size = c.getContentLengthLong(), done = 0, told = 0;
            if (size > MOST) throw new Fault("server", null);
            if (inbox.getUsableSpace() < Math.max(size, 0) + SPARE) throw new Fault("full", null);
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part)) {
                byte[] buf = new byte[1 << 16];
                for (int n; (n = read(in, buf)) > 0; ) {
                    if (j.stopped) throw new IOException("stopped");
                    if ((done += n) > MOST) throw new Fault("server", null);
                    write(out, buf, n);
                    long now = System.currentTimeMillis();
                    if (size > 0 && now - told > 150) { told = now; onward(j, Math.min(1, (double) done / size)); }
                }
            }
            if (done < size) throw new Fault("cut", null);
            if (!isEpub(part)) throw new Fault("check", null); // it claimed to be a file, and is no book
            Files.move(part.toPath(), new File(inbox, name).toPath(), StandardCopyOption.ATOMIC_MOVE);
            return name;
        } finally {
            part.delete();
            c.disconnect();
        }
    }
    private static int read(InputStream in, byte[] buf) throws Fault {
        try { return in.read(buf); }
        catch (IOException e) { throw new Fault("cut", e); }
    }
    private static void write(FileOutputStream out, byte[] buf, int n) throws Fault {
        try { out.write(buf, 0, n); }
        catch (IOException e) { throw new Fault(String.valueOf(e.getMessage()).contains("ENOSPC") ? "full" : "place", e); }
    }

    // ---------------------------------------------------------------- a check

    /** The address the window opens: the very same one. */
    synchronized String show(String n) throws IOException {
        shown = n;
        return host() + pathOf(n);
    }
    /** Is it the file of this book? The window hands over no others. */
    boolean isBook(String url, String n) {
        try {
            String at = url == null ? "" : url.split("[?#]", 2)[0], host = host();
            return at.equals(host + pathOf(n)) || at.startsWith(host + "/") && leadsTo(at.substring(host.length()), n);
        } catch (IOException e) { return false; }
    }
    /** Only their own pages open in the window. */
    boolean isTheirs(String url) {
        try {
            URI u = new URI(url.split("#", 2)[0].replaceAll("[^!-~]|[\"<>\\\\^`{|}]", "_"));
            if (pretended()) return (u.getScheme() + "://" + u.getAuthority()).equals(host());
            return "https".equals(u.getScheme()) && u.getHost() != null && u.getHost().matches("(?i)([a-z0-9-]+\\.)*(" + domain() + ")");
        } catch (URISyntaxException | IOException e) { return false; }
    }
    /** The window was given the file. A web view leaves fetching it to the app, which goes on as this window. */
    synchronized void caught(String n, String url, String who, String cookie) throws IOException {
        if (!n.equals(shown) || !isBook(url, n)) return;
        shown = null;
        String host = byHand() ? url.replaceFirst("^(\\w+://[^/?#]+).*", "$1") : host();
        Job j = new Job(n, url.substring(host.length()).split("#", 2)[0]);
        j.host = host;
        j.who = who;
        j.cookie = cookie;
        j.passed = true;
        start(j);
    }
    /** Where the window may write a file that its page made there and handed over in pieces: it has no address on any server. */
    File room() throws IOException {
        if (!inbox.isDirectory() && !inbox.mkdirs()) throw new Fault("place", null);
        return new File(inbox, newName() + ".part");
    }
    /** Is it a book? Then it is taken as if it had been fetched. The window goes on if it is none. */
    synchronized boolean handed(String n, File part) throws IOException {
        if (!n.equals(shown) || !isEpub(part)) return false;
        String name = part.getName().replace(".part", "");
        Files.move(part.toPath(), new File(inbox, name).toPath(), StandardCopyOption.ATOMIC_MOVE);
        shown = null;
        here.put(n, name);
        tell(n, "kind", "done", name);
        return true;
    }
    /** The window is gone and there was no file. */
    synchronized void left(String n, boolean offline) {
        if (!n.equals(shown)) return;
        shown = null;
        tell(n, "kind", offline ? "offline" : "cancelled", null);
    }

    // ---------------------------------------------------------------- covers

    /** The file of a cover on this device; name as fetchCover() told it. Its date is when it was wanted last. */
    static File cover(Context c, String name) throws IOException {
        if (!name.matches("[a-z0-9._-]{3,200}\\.(svg|jpg)")) throw new IOException("bad name");
        File f = new File(new File(c.getCacheDir(), "free-covers"), name);
        f.setLastModified(System.currentTimeMillis());
        return f;
    }
    /** Too many: those go that nobody has looked at for longest. If one is wanted again, it is asked for again. */
    private static synchronized void makeRoom(File covers) {
        File[] all = covers.listFiles((d, name) -> !name.endsWith(".part"));
        if (all == null) return;
        Map<File, Long> when = new HashMap<>(); // read once: another thread may change a date while this sorts
        long size = 0;
        for (File f : all) { when.put(f, f.lastModified()); size += f.length(); }
        Arrays.sort(all, Comparator.comparing(when::get));
        for (int i = 0; i < all.length && size > COVERS; i++) { long n = all[i].length(); if (all[i].delete()) size -= n; }
    }

    /** The names of those that are here already. */
    static JSONArray covers(Context c) {
        JSONArray names = new JSONArray();
        String[] all = new File(c.getCacheDir(), "free-covers").list();
        if (all != null) for (String f : all) if (!f.endsWith(".part")) names.put(f);
        return names;
    }

    /** Tells { n, cover: name } when it is there; the page then shows it from this device. It is asked for once. */
    synchronized void fetchCover(String n, String version) throws IOException {
        String path = coverOf(n, version);
        if (path == null) return;
        String name = n + path.substring(path.lastIndexOf('.'));
        if (cover(app, name).isFile()) { tell(n, "cover", name, null); return; }
        if (!asked.add(n)) return;
        pictures.execute(() -> {
            boolean ok = false;
            try { ok = draw(path, name); }
            catch (Exception e) { Log.w(TAG, "free cover " + e); }
            synchronized (this) { asked.remove(n); tell(n, "cover", ok ? name : "", null); }
        });
    }
    private boolean draw(String path, String name) throws IOException {
        if (!covers.isDirectory() && !covers.mkdirs()) return false;
        File part = new File(covers, name + ".part");
        HttpURLConnection c = connect(path, null);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream got = new ByteArrayOutputStream();
            byte[] buf = new byte[1 << 14];
            for (int k; (k = in.read(buf)) > 0; ) { got.write(buf, 0, k); if (got.size() > COVER) return false; }
            byte[] b = got.toByteArray();
            if (b.length < c.getContentLengthLong()) return false;
            if (name.endsWith(".svg") ? !new String(b, 0, Math.min(b.length, 2000), StandardCharsets.UTF_8).contains("<svg") : b.length < 100 || (b[0] & 255) != 0xff || (b[1] & 255) != 0xd8) return false;
            Files.write(part.toPath(), b);
            Files.move(part.toPath(), cover(app, name).toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            makeRoom(covers);
            return true;
        } finally {
            part.delete();
            c.disconnect();
        }
    }
}
