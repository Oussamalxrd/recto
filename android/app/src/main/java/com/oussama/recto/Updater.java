// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Updates from this app's GitHub releases: the newest asset named Recto-x.y.apk.
 * Looked up when the app is started or come back to (LookTime.java says when it is time again), by hand in Account, and in the
 * background about every hour, less often if Android saves battery (UpdateNote.java).
 * The file is only installed when it is this app, newer, and signed with the same key.
 * Android asks to confirm the first time; after that it may update without asking.
 * What was found is written down: the offer has to be there at every start, not only after a look at GitHub.
 */
final class Updater {
    /** Forks: point this at your own repository. */
    static final String REPO = "Oussamalxrd/recto";
    private static final Pattern ASSET = Pattern.compile("^Recto-(\\d+(?:\\.\\d+)*)\\.apk$");
    private static final String TAG = "Recto", FULL = "This phone has too little free space";

    private static Updater self;
    static synchronized Updater of(Context c) {
        if (self == null) self = new Updater(c.getApplicationContext());
        return self;
    }

    private final Context app;
    private final SharedPreferences prefs;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private Consumer<String> listener;
    private JSONObject state = new JSONObject();
    private String version, url, notes, digest;
    private boolean busy, opened; // opened: Recto was on the screen since this process began
    private boolean checking, waited, wanted; // a check is running, the reader waits for its answer, they have tapped Update meanwhile

    private Updater(Context app) {
        this.app = app;
        prefs = app.getSharedPreferences("app", Context.MODE_PRIVATE);
        recall();
    }

    private void remember() {
        SharedPreferences.Editor e = prefs.edit().putLong("updateCheck", System.currentTimeMillis());
        try {
            if (version == null) e.remove("update");
            else e.putString("update", new JSONObject().put("version", version).put("url", url).put("notes", notes).put("digest", digest).toString());
        } catch (JSONException never) { /* plain text */ }
        e.apply();
    }

    private void recall() {
        String known = prefs.getString("update", null);
        if (known == null) return;
        try {
            JSONObject u = new JSONObject(known);
            String v = u.getString("version"), link = u.getString("url");
            if (!newer(v, installed()) || !trusted(link)) { prefs.edit().remove("update").apply(); return; } // installed meanwhile
            version = v;
            url = link;
            notes = u.optString("notes");
            digest = u.has("digest") ? u.getString("digest") : null;
            tell("available", null, null);
        } catch (Exception e) { Log.w(TAG, "update known before", e); }
    }

    private boolean trusted(String link) throws IOException { return link.startsWith(server("https://github.com") + "/"); }

    /** The page hears every change as JSON: { state, version, notes, percent, message }. */
    synchronized void listen(Consumer<String> l) {
        listener = l;
    }
    synchronized String now() { return state.toString(); }

    private synchronized void tell(String name, String key, Object value) {
        try {
            state = new JSONObject().put("state", name).put("version", version).put("notes", notes);
            if (key != null) state.put(key, value);
        } catch (JSONException never) { return; }
        if (listener != null) listener.accept(state.toString());
    }

    /** Recto comes to the screen. The first time in this process is a fresh start, also if the job or the widget had begun it. */
    void maybeCheck() {
        if (BuildConfig.TRIAL) return;
        boolean fresh = !opened;
        opened = true;
        if (LookTime.due(System.currentTimeMillis(), prefs.getLong("updateCheck", 0), fresh)) check(false);
    }

    /** answered: GitHub said something. version is the newest one if it is newer than this, else null. */
    interface Found { void found(boolean answered, String version); }

    void check(boolean asked) { check(asked, (answered, version) -> { }); }
    /** Without anybody watching. */
    void look(Found then) { check(false, then); }

    private synchronized void check(boolean asked, Found then) {
        if (busy) {
            if (asked && checking) { waited = true; tell("checking", null, null); } // the silent one answers the reader too
            then.found(false, null);
            return;
        }
        busy = checking = true;
        waited = asked;
        if (asked) tell("checking", null, null);
        io.execute(() -> {
            String problem = null;
            try {
                find(new JSONArray(get(server("https://api.github.com") + "/repos/" + REPO + "/releases?per_page=20")), installed());
                remember();
            } catch (Exception e) {
                Log.w(TAG, "update check", e);
                problem = e instanceof JSONException ? "GitHub sent something unreadable" : reason(e);
            }
            String found = version;
            checked(problem);
            then.found(problem == null, found);
        });
    }

    /** The check is over, problem says why without an answer. What was tapped meanwhile comes now; a version known before is still there. */
    private synchronized void checked(String problem) {
        boolean go = wanted && url != null;
        busy = checking = wanted = false;
        if (go) install();
        else if (problem == null) tell(version == null ? "latest" : "available", null, null);
        else if (waited) tell("failed", "message", problem);
    }

    /** Recto Test never asks GitHub, only a pretend one. */
    private String server(String real) throws IOException { return BuildConfig.TRIAL ? Drive.pretend(app) : real; }

    /** Keeps the highest version in the list that is newer than the installed one. */
    void find(JSONArray releases, String current) throws JSONException, IOException {
        String version = null, url = null, notes = null, digest = null; // the known one stays until all is read: Update may be tapped meanwhile
        for (int i = 0; i < releases.length(); i++) {
            JSONObject r = releases.getJSONObject(i);
            JSONArray assets = r.optJSONArray("assets");
            if (r.optBoolean("draft") || r.optBoolean("prerelease") || assets == null) continue;
            for (int j = 0; j < assets.length(); j++) {
                JSONObject a = assets.getJSONObject(j);
                Matcher m = ASSET.matcher(a.optString("name"));
                String link = a.optString("browser_download_url");
                if (!m.matches() || !trusted(link) || !newer(m.group(1), version == null ? current : version)) continue;
                version = m.group(1);
                url = link;
                notes = r.isNull("body") ? "" : r.optString("body");
                digest = a.isNull("digest") ? null : a.optString("digest");
            }
        }
        synchronized (this) {
            this.version = version;
            this.url = url;
            this.notes = notes;
            this.digest = digest;
        }
    }

    /** 1.10 is newer than 1.9; 1.7.1 is newer than 1.7. */
    static boolean newer(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int d = (i < x.length ? Integer.parseInt(x[i]) : 0) - (i < y.length ? Integer.parseInt(y[i]) : 0);
            if (d != 0) return d > 0;
        }
        return false;
    }

    private String installed() throws PackageManager.NameNotFoundException {
        return app.getPackageManager().getPackageInfo(app.getPackageName(), 0).versionName;
    }

    /** Later was tapped. */
    synchronized void later() { UpdateNote.settled(app, version); }

    /** Android's one-time switch "Allow from this source". */
    boolean allowed() { return app.getPackageManager().canRequestPackageInstalls(); }
    static Intent allowScreen(Context c) {
        return new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName()));
    }

    synchronized void install() {
        if (url == null) return;
        if (checking) { wanted = true; tell("downloading", "percent", 0); return; } // checked() begins it
        if (busy) return;
        busy = true;
        UpdateNote.settled(app, version);
        tell("downloading", "percent", 0);
        io.execute(() -> {
            File apk = new File(app.getCacheDir(), "update.apk");
            String problem = null;
            try {
                download(url, apk);
                verify(apk);
                tell("installing", null, null);
                commit(apk);
            } catch (Exception e) {
                Log.w(TAG, "update", e);
                problem = reason(e);
            } finally {
                apk.delete();
                busy = false;
            }
            if (problem != null) tell("failed", "message", problem); // only now, or a quick Try Again would be lost
        });
    }

    private static String reason(Exception e) {
        if (BuildConfig.TRIAL && e instanceof java.net.ConnectException) return "Updates are off in Recto Test";
        if (e instanceof java.net.UnknownHostException || e instanceof java.net.ConnectException || e instanceof java.net.SocketTimeoutException)
            return "No connection to GitHub";
        if (e instanceof javax.net.ssl.SSLException) return "No secure connection to GitHub";
        if (e instanceof java.net.SocketException || e instanceof java.net.ProtocolException || e instanceof java.io.EOFException)
            return "The download was cut off";
        if (String.valueOf(e.getMessage()).contains("ENOSPC")) return FULL;
        return e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
    }

    private static HttpURLConnection connect(String link) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(link).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", "Recto-Android");
        int code = c.getResponseCode();
        if (code != 200) {
            c.disconnect();
            throw new IOException(code == 403 || code == 429 ? "GitHub is busy, try again in an hour" : "GitHub answered " + code);
        }
        return c;
    }

    private static String get(String link) throws IOException {
        HttpURLConnection c = connect(link);
        try (InputStream in = c.getInputStream()) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[1 << 14];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } finally { c.disconnect(); }
    }

    private void download(String link, File to) throws Exception {
        HttpURLConnection c = connect(link);
        java.security.MessageDigest sha = java.security.MessageDigest.getInstance("SHA-256");
        long total = c.getContentLengthLong(), done = 0;
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(to)) {
            byte[] buf = new byte[1 << 16];
            int shown = 0;
            for (int n; (n = in.read(buf)) > 0; ) {
                out.write(buf, 0, n);
                sha.update(buf, 0, n);
                done += n;
                int p = total > 0 ? (int) (done * 100 / total) : 0;
                if (p > shown) tell("downloading", "percent", shown = p);
            }
        } finally { c.disconnect(); }
        if (total > 0 && done != total) throw new IOException("The download was cut off");
        StringBuilder hex = new StringBuilder("sha256:");
        for (byte b : sha.digest()) hex.append(String.format("%02x", b));
        if (digest != null && digest.startsWith("sha256:") && !digest.contentEquals(hex)) throw new IOException("The download is damaged");
    }

    /**
     * Android 10 and the first Android 13 read the signature of a file only for the old GET_SIGNATURES, and put it where the new flag wants it: so both.
     * If there is still none to read, Android's installer decides: it refuses an update with another key itself.
     */
    @SuppressWarnings("deprecation")
    void verify(File apk) throws Exception {
        PackageManager pm = app.getPackageManager();
        PackageInfo next = pm.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES);
        PackageInfo mine = pm.getPackageInfo(app.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
        if (next == null || !next.packageName.equals(mine.packageName)) throw new IOException("The file is not Recto");
        if (next.getLongVersionCode() <= mine.getLongVersionCode()) throw new IOException("The file is not newer");
        Set<String> key = signers(next);
        if (!key.isEmpty() && !key.equals(signers(mine))) throw new IOException("The file is not signed by Recto’s key");
    }

    private static Set<String> signers(PackageInfo p) {
        Set<String> out = new HashSet<>();
        if (p.signingInfo != null) for (Signature s : p.signingInfo.getApkContentsSigners()) out.add(s.toCharsString());
        return out;
    }

    private void commit(File apk) throws IOException {
        PackageInstaller installer = app.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(app.getPackageName());
        params.setSize(apk.length());
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(params);
        try (PackageInstaller.Session s = installer.openSession(id)) {
            try (OutputStream out = s.openWrite("recto.apk", 0, apk.length()); InputStream in = new FileInputStream(apk)) {
                byte[] buf = new byte[1 << 16];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                s.fsync(out);
            }
            Intent answer = new Intent(app, Receiver.class).setPackage(app.getPackageName());
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(app, id, answer, flags).getIntentSender());
        } catch (IOException | RuntimeException e) {
            installer.abandonSession(id);
            throw e;
        }
    }

    /** Android's answer: ask the person to confirm, or say what went wrong. And the first word to a new version: nothing is left to tell of it. */
    public static class Receiver extends BroadcastReceiver {
        @Override
        @SuppressWarnings("deprecation")
        public void onReceive(Context c, Intent i) {
            if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) {
                if (of(c).version == null) UpdateNote.drop(c); // else a still newer one waits
                UpdateNote.plan(c);
                return;
            }
            Updater u = of(c);
            int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
                try { c.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
                catch (RuntimeException e) { u.tell("failed", "message", "Android did not show its install screen"); }
            } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) u.tell("available", null, null); // Cancel
            else if (status != PackageInstaller.STATUS_SUCCESS) {
                Log.w(TAG, "install " + status + ": " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)); // in words for programmers
                u.tell("failed", "message", status == PackageInstaller.STATUS_FAILURE_STORAGE ? FULL
                        : status == PackageInstaller.STATUS_FAILURE_BLOCKED ? "This phone doesn’t allow the update" : "Android refused the update (" + status + ")");
            }
        }
    }
}
