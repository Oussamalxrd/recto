// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.accounts.Account;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.IntentSender;
import android.net.ConnectivityManager;
import android.util.Log;

import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Google sign-in and Google Drive for the page. The page decides what to sync
 * (web/js/sync); this holds the access token, which the page never sees, and moves
 * books between Drive and the phone's storage without passing them through the page.
 *
 * Asks only for "drive.file": the files Recto itself made, nothing else in the Drive.
 */
final class Drive {
    static final int SIGN_IN = 2;
    /** Answers that are not from the server. */
    private static final int OFFLINE = 0, NEEDS_SIGN_IN = -1, CANCELLED = -2, NOT_SET_UP = -3, BROKEN = -4;
    private static final Scope SCOPE = new Scope("https://www.googleapis.com/auth/drive.file");
    private static final String TAG = "Recto";

    interface Page {
        void reply(int call, int status, String text);
        void progress(int call, double done);
    }

    private final Activity activity;
    private final Page page;
    private final File books, covers;
    // small things must not wait behind a large book
    private final ExecutorService calls = Executors.newFixedThreadPool(2), files = Executors.newSingleThreadExecutor();
    private volatile String token, email;
    private int asking;

    Drive(Activity activity, File books, File covers, Page page) {
        this.activity = activity;
        this.books = books;
        this.covers = covers;
        this.page = page;
    }

    void close() {
        calls.shutdown();
        files.shutdown();
    }

    // ------------------------------------------------------------- signing in

    private AuthorizationRequest request() {
        AuthorizationRequest.Builder b = AuthorizationRequest.builder().setRequestedScopes(Collections.singletonList(SCOPE));
        if (email != null && !email.isEmpty()) b.setAccount(new Account(email, "com.google"));
        return b.build();
    }

    /** With `ask`, Google may show its account and permission screens; without, it answers from what was allowed before. */
    void signIn(int call, String account, boolean ask) {
        if (BuildConfig.TRIAL) { pretendSignIn(call); return; }
        email = account;
        token = null;
        Identity.getAuthorizationClient(activity).authorize(request()).addOnSuccessListener(r -> {
            PendingIntent screen = r.getPendingIntent();
            if (!r.hasResolution() || screen == null) { done(call, r); return; }
            if (!ask) { page.reply(call, NEEDS_SIGN_IN, ""); return; }
            asking = call;
            try { activity.startIntentSenderForResult(screen.getIntentSender(), SIGN_IN, null, 0, 0, 0); }
            catch (IntentSender.SendIntentException e) { page.reply(call, BROKEN, String.valueOf(e.getMessage())); }
        }).addOnFailureListener(e -> failed(call, e));
    }

    void onResult(Intent data) {
        int call = asking;
        asking = 0;
        try { done(call, Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(data)); }
        catch (ApiException e) { failed(call, e); }
    }

    private void done(int call, AuthorizationResult r) {
        token = r.getAccessToken();
        // Google lets people untick the permission on its screen
        if (token == null || !r.getGrantedScopes().contains(SCOPE.getScopeUri())) { token = null; page.reply(call, CANCELLED, "scope"); return; }
        page.reply(call, 200, "{}");
    }

    private void failed(int call, Exception e) {
        Log.w(TAG, "sign-in", e);
        int code = e instanceof ApiException ? ((ApiException) e).getStatusCode() : CommonStatusCodes.ERROR;
        page.reply(call, code == CommonStatusCodes.CANCELED ? CANCELLED : code == CommonStatusCodes.NETWORK_ERROR ? OFFLINE
                : code == CommonStatusCodes.DEVELOPER_ERROR ? NOT_SET_UP : BROKEN, String.valueOf(e.getMessage()));
    }

    /** Forgets the account on this phone; other devices stay signed in. */
    void signOut() {
        String old = token;
        token = email = null;
        if (BuildConfig.TRIAL) return;
        if (old != null) Identity.getAuthorizationClient(activity).clearToken(ClearTokenRequest.builder().setToken(old).build());
        Identity.getSignInClient(activity).signOut();
    }

    /** Recto Test never asks Google: it knows only the pretend Drive, or none. */
    private void pretendSignIn(int call) {
        try { server(); }
        catch (IOException e) { page.reply(call, NOT_SET_UP, String.valueOf(e.getMessage())); return; }
        token = "pretend";
        page.reply(call, 200, "{}");
    }

    boolean metered() {
        ConnectivityManager c = (ConnectivityManager) activity.getSystemService(Context.CONNECTIVITY_SERVICE);
        return c != null && c.isActiveNetworkMetered();
    }

    // ---------------------------------------------------------------- requests

    private interface Job { String run() throws IOException; }
    static final class Refused extends IOException {
        final int status;
        Refused(int status, String text) { super(text); this.status = status; }
    }

    private void answer(ExecutorService on, int call, Job job) {
        on.execute(() -> {
            try { page.reply(call, 200, job.run()); }
            catch (Refused e) { page.reply(call, e.status, e.getMessage()); }
            catch (java.io.FileNotFoundException e) { Log.w(TAG, "drive", e); page.reply(call, BROKEN, "The phone’s storage is full or not ready"); }
            catch (IOException e) { page.reply(call, OFFLINE, String.valueOf(e.getMessage())); } // the connection broke somewhere
            catch (Exception e) { Log.w(TAG, "drive", e); page.reply(call, BROKEN, String.valueOf(e.getMessage())); }
        });
    }

    private String server() throws IOException {
        return BuildConfig.TRIAL ? pretend(activity) : "https://www.googleapis.com";
    }

    /** The address in files/test-server. Only this phone or the computer it is plugged into, never a real service. */
    static String pretend(Context c) throws IOException {
        if (!pretends(c)) throw new IOException("This is off in Recto Test");
        String s = new String(Files.readAllBytes(new File(c.getFilesDir(), "test-server").toPath())).trim();
        if (!s.matches("http://127\\.0\\.0\\.1:\\d+")) throw new IOException("Recto Test only talks to 127.0.0.1");
        return s;
    }

    static boolean pretends(Context c) { return new File(c.getFilesDir(), "test-server").isFile(); }

    private HttpURLConnection open(String method, String url) throws IOException {
        String t = token;
        if (t == null) throw new Refused(401, "");
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(60000);
        c.setRequestMethod(method);
        c.setRequestProperty("Authorization", "Bearer " + t);
        return c;
    }

    private static byte[] read(InputStream in) throws IOException {
        if (in == null) return new byte[0];
        try (InputStream i = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[1 << 14];
            for (int n; (n = i.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private static int check(HttpURLConnection c) throws IOException {
        int code = c.getResponseCode();
        if (code >= 200 && code < 300) return code;
        throw new Refused(code, new String(read(c.getErrorStream()), StandardCharsets.UTF_8));
    }

    private static void send(HttpURLConnection c, String type, byte[] body) throws IOException {
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", type);
        c.setFixedLengthStreamingMode(body.length);
        try (OutputStream out = c.getOutputStream()) { out.write(body); }
    }

    private static String path(String p) {
        if (!p.matches("/(upload/)?drive/v3/[^\\s#]*")) throw new IllegalArgumentException("bad path");
        return p;
    }

    /** One small request with text in and out. */
    void call(int call, String method, String path, String type, String body) {
        answer(calls, call, () -> {
            HttpURLConnection c = open(method, server() + path(path));
            try {
                if (!body.isEmpty()) send(c, type, body.getBytes(StandardCharsets.UTF_8));
                check(c);
                return new String(read(c.getInputStream()), StandardCharsets.UTF_8);
            } finally { c.disconnect(); }
        });
    }

    /** The photo of the account, as a data URL. */
    void photo(int call, String link) {
        answer(calls, call, () -> Photo.fetch(link, BuildConfig.TRIAL ? pretend(activity) : Photo.HOST));
    }

    private File local(boolean cover, String id) {
        if (!id.matches("[0-9a-f]+")) throw new IllegalArgumentException("bad name");
        return new File(cover ? covers : books, id + (cover ? ".webp" : ".epub"));
    }

    private void copy(int call, InputStream in, OutputStream out, long total) throws IOException {
        byte[] buf = new byte[1 << 16];
        long done = 0, told = 0;
        for (int n; (n = in.read(buf)) > 0; ) {
            out.write(buf, 0, n);
            done += n;
            long now = System.currentTimeMillis();
            if (total > 0 && now - told > 200) { told = now; page.progress(call, (double) done / total); }
        }
        if (total > 0 && done != total) throw new java.net.SocketException("cut off");
    }

    /** Creates a Drive file from a book or cover on this phone; answers with the file's JSON. */
    void upload(int call, boolean cover, String id, String meta) {
        answer(cover ? calls : files, call, () -> {
            File f = local(cover, id);
            if (!f.isFile()) throw new Refused(404, "no local file");
            String type = cover ? "image/webp" : "application/epub+zip", to;
            HttpURLConnection c = open("POST", server() + "/upload/drive/v3/files?uploadType=resumable&fields=id");
            try {
                c.setRequestProperty("X-Upload-Content-Type", type);
                c.setRequestProperty("X-Upload-Content-Length", String.valueOf(f.length()));
                send(c, "application/json; charset=UTF-8", meta.getBytes(StandardCharsets.UTF_8));
                check(c);
                to = c.getHeaderField("Location");
            } finally { c.disconnect(); }
            if (to == null || !to.startsWith(server() + "/")) throw new IllegalStateException("no place to upload to");
            c = open("PUT", to);
            try (InputStream in = new FileInputStream(f)) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", type);
                c.setFixedLengthStreamingMode(f.length());
                try (OutputStream out = c.getOutputStream()) { copy(call, in, out, f.length()); }
                check(c);
                return new String(read(c.getInputStream()), StandardCharsets.UTF_8);
            } finally { c.disconnect(); }
        });
    }

    /** Fetches a Drive file into this phone's storage. It only appears there once it is complete. */
    void download(int call, boolean cover, String id, String file) {
        answer(cover ? calls : files, call, () -> {
            if (!file.matches("[\\w-]+")) throw new IllegalArgumentException("bad file");
            File to = local(cover, id), tmp = new File(to.getPath() + ".part");
            HttpURLConnection c = open("GET", server() + "/drive/v3/files/" + file + "?alt=media");
            try {
                check(c);
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(tmp)) { copy(call, in, out, c.getContentLengthLong()); }
                Files.move(tmp.toPath(), to.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
                return new JSONObject().put("size", to.length()).toString();
            } catch (org.json.JSONException never) { return "{}"; }
            finally { tmp.delete(); c.disconnect(); }
        });
    }
}
