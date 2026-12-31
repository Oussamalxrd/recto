// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.IntentSender;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Insets;
import android.database.ContentObserver;
import android.graphics.Rect;
import android.hardware.display.DisplayManager;
import android.net.Uri;
import android.media.AudioAttributes;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.text.format.DateFormat;
import android.util.Base64;
import android.util.Log;
import android.view.Display;
import android.view.DisplayCutout;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The Android side of Recto: one full-screen web view, plus everything the web
 * cannot do itself: files, "Open with", system bars, the phone's brightness, volume keys,
 * haptics and the back gesture. The reader lives in assets/web.
 * The launcher doesn't start it by this name but through one of two entries in the manifest, see AppIcon.java.
 */
public class RectoActivity extends Activity {
    private static final String TAG = "Recto";
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int PICK = 1;
    private static final String CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' blob:; "
            + "img-src 'self' blob: data:; font-src 'self' blob: data:; media-src 'self' blob: data:; connect-src 'self' blob: data:; "
            + "frame-src 'self' about: blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private FrameLayout root;
    private WebView web;
    private File books, covers, inbox;
    private SharedPreferences prefs;
    private boolean ready, reading, covered, barsVisible = true, barsNight, volumeKeys;
    private boolean ownBar, wantsStatus, watching, resumed;
    private volatile String insets = "0,0,0,0";
    private int imeBottom;
    private final List<String> waiting = new ArrayList<>();
    private int inboxCount;
    private boolean wantsInstall, visiting;
    private Drive drive;
    private GoalNote goal;
    private Posting posting;
    private Photo photo;
    private java.util.function.Consumer<JSONObject> dictionaries, free;

    // ------------------------------------------------------------ life cycle

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("app", MODE_PRIVATE);
        books = dir(new File(getFilesDir(), "books"));
        covers = dir(new File(getFilesDir(), "covers"));
        inbox = dir(new File(getCacheDir(), "inbox"));

        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            w.getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        } else {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        root = new FrameLayout(this);
        root.setBackgroundColor(ground());
        setContentView(root);
        // the page places its own margins; the web view must not add a second set
        root.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> { if (r - l != or - ol || b - t != ob - ot) v.post(this::claimEdges); });
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            applyInsets(insets);
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : insets.consumeSystemWindowInsets();
        });
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);

        Intent by = getIntent();
        // Coming back from the recent apps starts with the old intent again: a tap on the notification or the widget is long over.
        boolean old = (state != null || (by.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) && isTap(by);
        holdSplash();
        createWebView(!bringsFiles(by) && (old || !Widget.GOAL.equals(by.getAction()) && !UpdateNote.OPEN.equals(by.getAction())));
        barsNight = isNight();
        styleBars();
        ownBar = Build.VERSION.SDK_INT >= 30 && prefs.getBoolean("ownBar", false); // before the page can say so, or the phone's bar would show first
        if (ownBar) placeBars();
        io.execute(this::sweepInbox);
        io.execute(() -> AppIcon.mend(getApplicationContext()));
        Updater.of(this).listen(now -> js("recto.update(" + now + ")"));
        dictionaries = said -> main.post(() -> { // the end of a download has to arrive, also in a page that is still starting
            if (ready || said.has("kind")) call("recto.dictionary(" + said + ")");
        });
        Dictionaries.of(this).listen(dictionaries);
        free = said -> main.post(() -> { // what has come is in freeBooks() too, for a page that starts only now
            if (ready) call("recto.free(" + said + ")");
        });
        for (BookSource s : BookSource.all(this)) s.listen(free);
        drive = new Drive(this, books, covers, new Drive.Page() {
            @Override public void reply(int call, int status, String text) { js("recto.drive.reply(" + call + "," + status + "," + JSONObject.quote(text) + ")"); }
            @Override public void progress(int call, double done) { js("recto.drive.progress(" + call + "," + done + ")"); }
        });
        goal = new GoalNote(this);
        posting = new Posting(this, prefs, (kind, allowed, answered) -> js("recto.posting('" + kind + "'," + allowed + "," + answered + ")"));
        io.execute(() -> UpdateNote.plan(getApplicationContext()));
        photo = new Photo(this, io, code -> main.post(() -> call(code)));
        if (!old) take(by);
    }

    private static boolean isTap(Intent i) {
        return GoalNote.OPEN.equals(i.getAction()) || UpdateNote.OPEN.equals(i.getAction()) || Widget.BOOK.equals(i.getAction()) || Widget.GOAL.equals(i.getAction());
    }

    /** Nothing half-built on screen: the splash stays until the shelf or the open page is complete. */
    private void holdSplash() {
        final long limit = SystemClock.uptimeMillis() + 3000;
        root.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
            @Override
            public boolean onPreDraw() {
                if (!ready && SystemClock.uptimeMillis() < limit) { root.postInvalidateDelayed(50); return false; }
                root.getViewTreeObserver().removeOnPreDrawListener(this);
                return true;
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        take(intent);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (ready) web.evaluateJavascript("recto.pause()", null); // the place in the book is safe even if the app is swiped away
        web.onPause();
        resumed = false;
        watchStatus(false);
        posting.onPause();
        getContentResolver().unregisterContentObserver(brightnessWatch);
        getSystemService(DisplayManager.class).unregisterDisplayListener(displayWatch);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        visiting = false;
        if (reading || ownBar) placeBars();
        resumed = true;
        watchStatus(wantsStatus);
        askForRate();
        getSystemService(DisplayManager.class).registerDisplayListener(displayWatch, main);
        getContentResolver().registerContentObserver(Settings.System.getUriFor(Settings.System.SCREEN_BRIGHTNESS), false, brightnessWatch);
        tellBrightness(); // changed meanwhile, or just allowed
        posting.onResume();
        io.execute(() -> Widget.look(getApplicationContext()));
        if (wantsInstall && Updater.of(this).allowed()) Updater.of(this).install();
        wantsInstall = false;
        Updater.of(this).maybeCheck();
    }

    /** Left for good, not for a page Recto itself has opened (a file picker, Google, the settings), and not because the screen went dark. */
    @Override
    protected void onStop() {
        super.onStop();
        if (!visiting && !isChangingConfigurations() && getSystemService(PowerManager.class).isInteractive()) AppIcon.change(getApplicationContext());
    }

    /** Whatever Recto opens comes through this one or the next. */
    @Override
    public void startActivityForResult(Intent i, int request, Bundle options) {
        super.startActivityForResult(i, request, options);
        visiting = true;
    }

    @Override
    public void startIntentSenderForResult(IntentSender s, int request, Intent fill, int mask, int values, int extra, Bundle options) throws IntentSender.SendIntentException {
        super.startIntentSenderForResult(s, request, fill, mask, values, extra, options);
        visiting = true;
    }

    @Override
    protected void onDestroy() {
        Updater.of(this).listen(null);
        Dictionaries.of(this).forget(dictionaries);
        for (BookSource s : BookSource.all(this)) s.forget(free);
        drive.close();
        io.shutdown();
        root.removeView(web);
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        root.setBackgroundColor(ground());
        web.getSettings().setTextZoom(100);
        askForRate();
        js("recto.night(" + isNight() + ")");
        tellStatus();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    private void goBack() {
        if (!ready) { moveTaskToBack(true); return; }
        web.evaluateJavascript("recto.back()", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    // -------------------------------------------------------------- web view

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createWebView(boolean resume) {
        web = new WebView(this);
        web.setBackgroundColor(ground());
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false); // it adds two of its own to every long press
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true); // the page has its own text selection
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        web.setLayerType(View.LAYER_TYPE_NONE, null);
        askForRate();
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setBlockNetworkLoads(true); // only Updater, Drive, Photo, Dictionaries and the kinds of BookSource talk to the network, never a book
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setOffscreenPreRaster(true);
        if (Build.VERSION.SDK_INT >= 33) s.setAlgorithmicDarkeningAllowed(false);
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.println(m.messageLevel() == ConsoleMessage.MessageLevel.ERROR ? Log.ERROR : Log.INFO, TAG,
                        m.message() + " (" + m.sourceId().replaceAll(".*/", "") + ":" + m.lineNumber() + ")");
                return true;
            }
        });
        web.setWebViewClient(new Client());
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0)
            WebView.setWebContentsDebuggingEnabled(true);
        root.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(resume ? HOME : HOME + "#fresh");
    }

    // A foldable opens, the app moves to another screen, or the resolution changes.
    private final DisplayManager.DisplayListener displayWatch = new DisplayManager.DisplayListener() {
        @Override public void onDisplayAdded(int id) { }
        @Override public void onDisplayRemoved(int id) { }
        @Override public void onDisplayChanged(int id) { askForRate(); }
    };

    /** The highest rate this display has at its present resolution, for as long as something moves. */
    private void askForRate() {
        Display d = Build.VERSION.SDK_INT >= 30 ? getDisplay() : getWindowManager().getDefaultDisplay();
        if (d == null) return;
        Display.Mode now = d.getMode(), best = now;
        for (Display.Mode m : d.getSupportedModes())
            if (m.getPhysicalWidth() == now.getPhysicalWidth() && m.getPhysicalHeight() == now.getPhysicalHeight()
                    && m.getRefreshRate() > best.getRefreshRate()) best = m;
        boolean fast = best.getRefreshRate() > 61; // 60 Hz screens report 60.0001 and the like
        if (Build.VERSION.SDK_INT >= 35) {
            float rate = fast ? best.getRefreshRate() : View.REQUESTED_FRAME_RATE_CATEGORY_HIGH;
            if (web.getRequestedFrameRate() != rate) web.setRequestedFrameRate(rate);
        }
        // An adaptive display follows the view and rests in between. Others need the mode itself, which
        // holds the rate even while nothing moves: not for an open book, it would cost hours of battery.
        boolean adapts = Build.VERSION.SDK_INT >= 36 && d.hasArrSupport();
        int mode = fast && !adapts && !reading ? best.getModeId() : 0;
        WindowManager.LayoutParams a = getWindow().getAttributes();
        if (a.preferredDisplayModeId == mode) return;
        a.preferredDisplayModeId = mode;
        getWindow().setAttributes(a);
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null ? "/" : u.getPath();
            try {
                if (path.startsWith("/book/")) return file(new File(books, name(path)), "application/epub+zip");
                if (path.startsWith("/cover/")) return file(new File(covers, name(path)), "image/webp");
                if (path.startsWith("/inbox/")) return file(new File(inbox, name(path)), "application/epub+zip");
                if (path.startsWith("/free/")) return file(BookSource.cover(RectoActivity.this, name(path)), path.endsWith(".svg") ? "image/svg+xml" : "image/jpeg");
                if (path.startsWith("/dictionary/")) {
                    byte[] piece = Dictionaries.of(RectoActivity.this).piece(name(path), u.getQueryParameter("from"), u.getQueryParameter("length"));
                    return respond("application/octet-stream", new ByteArrayInputStream(piece), piece.length);
                }
                if (path.equals("/")) path = "/index.html";
                return respond(type(path), getAssets().open("web" + path), -1);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers(0), null);
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // the app is a single page: anything else belongs in a browser
            if (!HOST.equals(request.getUrl().getHost()) && request.hasGesture()) open(request.getUrl().toString());
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // Android may reclaim the renderer in the background, or it may crash.
            // After a crash while reading, fall back to the simpler page painter.
            if (detail.didCrash() && reading) prefs.edit().putInt("crashes", prefs.getInt("crashes", 0) + 1).apply();
            Log.w(TAG, "renderer gone, crash=" + detail.didCrash());
            root.removeView(view);
            view.destroy();
            ready = false;
            covered = false;
            leaveReading();
            createWebView(!detail.didCrash()); // a page that crashes is not opened again by itself
            return true;
        }
    }

    private static String name(String path) throws IOException {
        String n = path.substring(path.lastIndexOf('/') + 1);
        if (!n.matches("[\\w.-]+") || n.contains("..")) throw new IOException("bad name");
        return n;
    }

    private static WebResourceResponse file(File f, String type) throws IOException {
        if (!f.isFile()) throw new IOException("missing");
        return respond(type, new FileInputStream(f), f.length());
    }

    private static WebResourceResponse respond(String type, InputStream in, long length) {
        return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, 200, "OK", headers(length), in);
    }

    private static Map<String, String> headers(long length) {
        Map<String, String> h = new HashMap<>();
        h.put("Content-Security-Policy", CSP);
        h.put("X-Content-Type-Options", "nosniff");
        h.put("Cache-Control", "no-cache");
        if (length >= 0) h.put("Content-Length", String.valueOf(length));
        return h;
    }

    private static String type(String path) {
        String ext = path.substring(path.lastIndexOf('.') + 1);
        switch (ext) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "woff2": return "font/woff2";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "webp": return "image/webp";
            case "epub": return "application/epub+zip";
            default: return "application/octet-stream";
        }
    }

    /** Runs a script if the page has started. */
    private void js(String code) {
        main.post(() -> {
            if (ready) web.evaluateJavascript(code, null);
        });
    }

    // ---------------------------------------------------------- window chrome

    private boolean isNight() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }
    private int ground() { return isNight() ? 0xFF000000 : 0xFFFFFFFF; }

    @SuppressWarnings("deprecation")
    private void applyInsets(WindowInsets in) {
        float d = getResources().getDisplayMetrics().density;
        int top, bottom, left, right, ime = 0;
        if (Build.VERSION.SDK_INT >= 30) {
            // sizes that do not change when the bars hide, so the page never jumps
            Insets b = in.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            top = b.top; bottom = b.bottom; left = b.left; right = b.right;
            ime = in.getInsets(WindowInsets.Type.ime()).bottom;
        } else {
            top = in.getStableInsetTop(); bottom = in.getStableInsetBottom();
            left = in.getStableInsetLeft(); right = in.getStableInsetRight();
            int sys = in.getSystemWindowInsetBottom();
            if (sys > bottom + 100 * d) ime = sys;
        }
        String now = top / d + "," + bottom / d + "," + left / d + "," + right / d;
        if (!now.equals(insets)) { insets = now; js("recto.insets(" + now + ")"); }
        if (Build.VERSION.SDK_INT >= 30) {
            phoneBar = in.isVisible(WindowInsets.Type.statusBars());
            // pulled down by the reader: for a moment, as over the page of a book
            main.removeCallbacks(hideAgain);
            if (phoneBar && ownBar) main.postDelayed(hideAgain, 4000);
        }
        DisplayCutout cut = in.getDisplayCutout();
        JSONArray all = new JSONArray();
        if (cut != null) for (Rect r : cut.getBoundingRects())
            if (!r.isEmpty()) all.put(new JSONArray(Arrays.asList(r.left / d, r.top / d, r.right / d, r.bottom / d)));
        holes = all;
        tellStatus();
        if (ime != imeBottom) { imeBottom = ime; js("recto.keyboard(" + ime / d + ")"); }
    }

    @SuppressWarnings("deprecation")
    private void styleBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(barsNight ? 0 : mask, mask);
        } else {
            View v = getWindow().getDecorView();
            int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            v.setSystemUiVisibility(barsNight ? v.getSystemUiVisibility() & ~mask : v.getSystemUiVisibility() | mask);
        }
    }

    /**
     * Over the page of a book all bars are hidden, until its controls come. The upper one is hidden everywhere if Recto draws a
     * clock and battery of its own (topbar.js); the lower one with the line for gestures stays.
     * Over the page, bars that come for a moment take the first swipe from the edge for themselves, and only the second goes
     * back. Everywhere else one has to be enough, so there the bars have Android's usual behaviour: they stay when the reader
     * pulls them down, and hideAgain takes the upper one away.
     */
    @SuppressWarnings("deprecation")
    private void placeBars() {
        boolean page = reading && !barsVisible;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(covered || (ownBar && !page) ? WindowInsetsController.BEHAVIOR_DEFAULT : WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            int all = WindowInsets.Type.systemBars(), upper = WindowInsets.Type.statusBars();
            if (page) c.hide(all);
            else if (ownBar) { c.show(all & ~upper); c.hide(upper); }
            else c.show(all);
        } else {
            View v = getWindow().getDecorView();
            int bars = View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION;
            int now = v.getSystemUiVisibility() & ~(bars | View.SYSTEM_UI_FLAG_IMMERSIVE | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            v.setSystemUiVisibility(page ? now | bars | (covered ? View.SYSTEM_UI_FLAG_IMMERSIVE : View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY) : now);
        }
    }
    private final Runnable hideAgain = () -> { if (ownBar) placeBars(); };

    // What Recto's own clock and battery show. Android is only listened to while Recto is on the screen and shows one of them.
    private volatile JSONArray holes = new JSONArray(); // the cameras in the screen, in CSS pixels
    private volatile boolean phoneBar = true;
    private String told = "";
    private final BroadcastReceiver statusWatch = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { tellStatus(); }
    };

    private void watchStatus(boolean on) {
        if (on != watching) {
            watching = on;
            if (on) {
                IntentFilter f = new IntentFilter(Intent.ACTION_TIME_TICK); // once a minute
                for (String a : new String[] { Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_BATTERY_CHANGED }) f.addAction(a);
                registerReceiver(statusWatch, f);
            } else unregisterReceiver(statusWatch);
        }
        if (on) tellStatus();
    }

    private void tellStatus() {
        if (!ready || !wantsStatus) return;
        String now = status();
        if (now.equals(told)) return; // the battery also reports its warmth
        told = now;
        js("recto.status(" + now + ")");
    }

    /** As the phone's own sign: on the cable, and it takes the power. Many phones stop at 80 or 85 % to spare the battery. */
    private static boolean charges(Intent b) {
        int does = b.getIntExtra(BatteryManager.EXTRA_STATUS, 0);
        return b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0 && (does == BatteryManager.BATTERY_STATUS_CHARGING || does == BatteryManager.BATTERY_STATUS_FULL);
    }

    private String status() {
        try {
            LocalTime t = LocalTime.now();
            Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED)); // the last word on it, kept by Android
            int level = b == null ? -1 : b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), scale = b == null ? 0 : b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            boolean known = level >= 0 && scale > 0 && b.getBooleanExtra(BatteryManager.EXTRA_PRESENT, true);
            return new JSONObject().put("hour", t.getHour()).put("minute", t.getMinute()).put("h24", DateFormat.is24HourFormat(this))
                    .put("level", known ? Math.round(100f * level / scale) : JSONObject.NULL)
                    .put("charging", known && charges(b))
                    // in a split screen or a window the phone keeps its bar, whatever Recto wants
                    .put("bar", phoneBar || isInMultiWindowMode()).put("own", Build.VERSION.SDK_INT >= 30).put("holes", holes).toString();
        } catch (JSONException never) { throw new IllegalStateException(never); }
    }

    /**
     * With the bars hidden, a swipe that starts at the very edge turns the page
     * instead of going back. Android honours this for the full height only then.
     * With a panel over the page it goes back, as everywhere.
     */
    private void claimEdges() {
        int w = root.getWidth(), h = root.getHeight(), e = Math.round(48 * getResources().getDisplayMetrics().density);
        root.setSystemGestureExclusionRects(reading && !covered && !barsVisible
                ? Arrays.asList(new Rect(0, 0, e, h), new Rect(w - e, 0, w, h)) : Collections.emptyList());
    }

    private void leaveReading() {
        reading = false;
        barsVisible = true;
        placeBars();
        askForRate();
        claimEdges();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    // Brightness: Recto only ever moves the phone's own setting and never puts one
    // on its window. A window with its own brightness locks the phone's slider.
    private final ContentObserver brightnessWatch = new ContentObserver(main) {
        @Override
        public void onChange(boolean self) { tellBrightness(); }
    };
    private int brightnessWanted = -1;
    private final Runnable writeBrightness = () -> {
        if (Settings.System.canWrite(this))
            Settings.System.putInt(getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, brightnessWanted);
        brightnessWanted = -1;
    };

    private double phoneBrightness() {
        return Math.min(1, Settings.System.getInt(getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, 128) / 255.0);
    }

    private void tellBrightness() {
        if (ready) web.evaluateJavascript("recto.brightness(" + phoneBrightness() + "," + Settings.System.canWrite(this) + ")", null);
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        if (reading && volumeKeys && (code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_UP)) {
            if (e.getRepeatCount() % 6 == 0) js("recto.volume(" + (code == KeyEvent.KEYCODE_VOLUME_DOWN ? 1 : -1) + ")");
            return true;
        }
        return super.onKeyDown(code, e);
    }

    @Override
    public boolean onKeyUp(int code, KeyEvent e) {
        if (reading && volumeKeys && (code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_UP)) return true;
        return super.onKeyUp(code, e);
    }

    // ------------------------------------------------------------- adding books

    private static boolean bringsFiles(Intent i) {
        return i != null && i.getAction() != null && i.getAction().matches("android\\.intent\\.action\\.(VIEW|SEND|SEND_MULTIPLE)");
    }

    /** "Open with" and "Share" from other apps. */
    @SuppressWarnings("deprecation")
    private void take(Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        List<Uri> uris = new ArrayList<>();
        switch (intent.getAction()) {
            case GoalNote.OPEN:
                setIntent(new Intent(this, RectoActivity.class));
                call("recto.goalReached()");
                return;
            case UpdateNote.OPEN:
                setIntent(new Intent(this, RectoActivity.class));
                call("recto.updateFound()");
                return;
            case Widget.BOOK:
                String id = intent.getStringExtra(Widget.ID);
                setIntent(new Intent(this, RectoActivity.class));
                if (id != null) call("recto.widget.book(" + JSONObject.quote(id) + ")");
                return;
            case Widget.GOAL:
                setIntent(new Intent(this, RectoActivity.class));
                call("recto.widget.goal()");
                return;
            case Intent.ACTION_VIEW:
                if (intent.getData() != null) uris.add(intent.getData());
                break;
            case Intent.ACTION_SEND:
                Uri one = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (one != null) uris.add(one);
                break;
            case Intent.ACTION_SEND_MULTIPLE:
                List<Uri> many = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (many != null) uris.addAll(many);
                break;
            default:
                return;
        }
        setIntent(new Intent(this, RectoActivity.class)); // a restart must not add it twice
        copyIn(uris, true);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == Drive.SIGN_IN) { drive.onResult(data); return; }
        if (request == Photo.PICK) { photo.onResult(result == RESULT_OK ? data : null); return; }
        if (request != PICK || result != RESULT_OK || data == null) return;
        List<Uri> uris = new ArrayList<>();
        ClipData clip = data.getClipData();
        if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) uris.add(clip.getItemAt(i).getUri());
        else if (data.getData() != null) uris.add(data.getData());
        copyIn(uris, false);
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        super.onRequestPermissionsResult(request, names, results);
        if (request == Posting.ASK) posting.onAnswer();
    }

    private void copyIn(List<Uri> uris, boolean open) {
        if (uris.isEmpty()) return;
        if (ready) web.evaluateJavascript("recto.copying(" + uris.size() + ")", null); // cloud files can take a while
        io.execute(() -> {
            JSONArray list = new JSONArray();
            for (Uri uri : uris) {
                String to = System.currentTimeMillis() + "-" + inboxCount++ + ".epub";
                File target = new File(inbox, to);
                try (InputStream in = getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(target)) {
                    if (in == null) throw new IOException("no stream");
                    byte[] buf = new byte[1 << 16];
                    for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                    list.put(new JSONObject().put("file", to).put("name", displayName(uri)));
                } catch (Exception e) {
                    Log.w(TAG, "could not copy " + uri, e);
                    target.delete();
                    try { list.put(new JSONObject().put("name", displayName(uri))); } catch (JSONException never) { /* plain text */ }
                }
            }
            // JSON inside a JavaScript string literal
            String call = "recto.inbox(" + JSONObject.quote(list.toString()) + "," + open + ")";
            main.post(() -> call(call));
        });
    }

    /** Now, or as soon as the page has started. On the main thread. */
    private void call(String code) {
        if (ready) web.evaluateJavascript(code, null);
        else waiting.add(code);
    }

    private String displayName(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Exception e) { /* fall through */ }
        String last = uri.getLastPathSegment();
        return last == null ? "Book.epub" : last.substring(last.lastIndexOf('/') + 1);
    }

    /** Files left behind by an import that was interrupted long ago. */
    private void sweepInbox() {
        File[] old = inbox.listFiles();
        if (old != null) for (File f : old) if (System.currentTimeMillis() - f.lastModified() > 86400000L) f.delete();
    }

    private static File dir(File f) { f.mkdirs(); return f; }

    private boolean start(Intent i) {
        try { startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; }
        catch (ActivityNotFoundException | SecurityException e) { return false; }
    }
    private void open(String url) {
        if (url.matches("(?i)(https?|mailto|tel):.*")) start(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
    }

    // ------------------------------------------------------ called by the page

    /** Methods run on a background thread; anything visual is posted to the main one. */
    @SuppressWarnings("unused")
    private class Bridge {
        private File doc(String name) throws IOException {
            if (!name.matches("(library|library-unreadable|me|searches|layout-[0-9a-f]+)\\.json")) throw new IOException("bad name");
            return new File(getFilesDir(), name);
        }

        @JavascriptInterface
        public String read(String name) {
            try {
                File f = doc(name);
                return f.isFile() ? new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8) : "";
            } catch (IOException e) { Log.w(TAG, "read", e); return ""; }
        }

        /** Written beside the old file and swapped in, so a crash never leaves half a library. */
        @JavascriptInterface
        public void write(String name, String text) {
            try {
                File f = doc(name), tmp = new File(getFilesDir(), name + ".tmp");
                try (FileOutputStream out = new FileOutputStream(tmp)) {
                    out.write(text.getBytes(StandardCharsets.UTF_8));
                    out.getFD().sync();
                }
                Files.move(tmp.toPath(), f.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (IOException e) { Log.e(TAG, "write", e); }
        }

        @JavascriptInterface
        public void append(String file, String base64, boolean first) {
            try (FileOutputStream out = new FileOutputStream(new File(books, name(file)), !first)) {
                out.write(Base64.decode(base64, Base64.DEFAULT));
            } catch (IOException e) { Log.e(TAG, "append", e); }
        }

        @JavascriptInterface
        public void putCover(String id, String base64) {
            try (FileOutputStream out = new FileOutputStream(new File(covers, name(id + ".webp")))) {
                out.write(Base64.decode(base64, Base64.DEFAULT));
            } catch (IOException e) { Log.e(TAG, "cover", e); }
        }

        @JavascriptInterface
        public void adopt(String file, String id) throws IOException {
            Files.move(new File(inbox, name(file)).toPath(), new File(books, name(id + ".epub")).toPath(), StandardCopyOption.REPLACE_EXISTING);
        }

        @JavascriptInterface
        public void discard(String file) throws IOException { new File(inbox, name(file)).delete(); }

        @JavascriptInterface
        public void remove(String id) throws IOException {
            new File(books, name(id + ".epub")).delete();
            new File(covers, name(id + ".webp")).delete();
            new File(getFilesDir(), name("layout-" + id + ".json")).delete();
        }

        @JavascriptInterface
        public void pickBooks() {
            main.post(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                        .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/epub+zip", "application/epub",
                                "application/x-epub+zip", "application/octet-stream"})
                        .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try { startActivityForResult(i, PICK); }
                catch (ActivityNotFoundException e) { js("recto.say('This phone has no app for choosing files')"); }
            });
        }

        @JavascriptInterface
        public void ready(boolean volume) {
            main.post(() -> {
                ready = true;
                told = "";
                volumeKeys = volume;
                root.invalidate();
                web.evaluateJavascript("recto.insets(" + insets + ")", null);
                tellStatus();
                web.evaluateJavascript("recto.update(" + Updater.of(RectoActivity.this).now() + ")", null); // GitHub may have answered while the page was starting
                for (String call : waiting) web.evaluateJavascript(call, null);
                waiting.clear();
            });
        }

        /** Room for the status bar, camera and gesture bar in CSS pixels: top, bottom, left, right. */
        @JavascriptInterface
        public String insets() { return insets; }

        @JavascriptInterface
        public boolean night() { return isNight(); }

        /** The first day of the week, 0 for Sunday … 6 for Saturday. The choice in the regional settings comes before the region. */
        @JavascriptInterface
        public int firstDay() {
            String set = Locale.getDefault().getUnicodeLocaleType("fw");
            int day = set == null ? -1 : Arrays.asList("sun", "mon", "tue", "wed", "thu", "fri", "sat").indexOf(set);
            return day >= 0 ? day : android.icu.util.Calendar.getInstance().getFirstDayOfWeek() - 1;
        }

        /** True when the renderer has crashed before while turning pages. */
        @JavascriptInterface
        public boolean simple() { return prefs.getInt("crashes", 0) >= 2; }

        @JavascriptInterface
        public void reading(boolean on) {
            main.post(() -> {
                if (!on) { leaveReading(); return; }
                reading = true;
                barsVisible = false;
                placeBars();
                askForRate();
                claimEdges();
            });
        }

        @JavascriptInterface
        public void setBars(boolean visible) {
            main.post(() -> { if (reading) { barsVisible = visible; placeBars(); claimEdges(); } });
        }

        /** A panel, a menu or a question lies over the page. */
        @JavascriptInterface
        public void setCovered(boolean on) { main.post(() -> { covered = on; if (reading) placeBars(); claimEdges(); }); }

        /** own: the phone's bar gives way to Recto's clock and battery. watch: one of them shows, there or in the margin of a book. */
        @JavascriptInterface
        public void topBar(boolean own, boolean watch) {
            main.post(() -> {
                boolean hide = own && Build.VERSION.SDK_INT >= 30;
                if (hide != ownBar) {
                    ownBar = hide;
                    prefs.edit().putBoolean("ownBar", hide).apply();
                    placeBars();
                }
                wantsStatus = watch;
                told = "";
                watchStatus(watch && resumed);
            });
        }
        /** JSON, as sent to recto.status(). */
        @JavascriptInterface
        public String status() { return RectoActivity.this.status(); }

        @JavascriptInterface
        public void barStyle(boolean night) { main.post(() -> { barsNight = night; styleBars(); }); }

        @JavascriptInterface
        public void keepAwake(boolean on) {
            main.post(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        // Google Drive: every call is answered through recto.drive.reply(call, status, text)
        @JavascriptInterface
        public void driveSignIn(int call, String account, boolean ask) { main.post(() -> drive.signIn(call, account, ask)); }
        @JavascriptInterface
        public void driveSignOut() { main.post(() -> drive.signOut()); }
        @JavascriptInterface
        public void drive(int call, String method, String path, String type, String body) { drive.call(call, method, path, type, body); }
        @JavascriptInterface
        public void driveUpload(int call, boolean cover, String id, String meta) { drive.upload(call, cover, id, meta); }
        @JavascriptInterface
        public void driveDownload(int call, boolean cover, String id, String file) { drive.download(call, cover, id, file); }
        @JavascriptInterface
        public void drivePhoto(int call, String link) { drive.photo(call, link); }
        /** Answered through recto.picture. */
        @JavascriptInterface
        public void pickPhoto() { main.post(() -> photo.pick()); }
        /** Mobile data, or a hotspot that says so. */
        @JavascriptInterface
        public boolean metered() { return drive.metered(); }

        /** Keeps the cover: the book is still in Google Drive. */
        @JavascriptInterface
        public void removeDownload(String id) throws IOException {
            new File(books, name(id + ".epub")).delete();
            new File(getFilesDir(), name("layout-" + id + ".json")).delete();
        }

        /** Empty in Recto itself. Recto Test says "pretend" if it knows a pretend server, else "off": then it goes nowhere but to the sources of free books. */
        @JavascriptInterface
        public String trial() { return !BuildConfig.TRIAL ? "" : Drive.pretends(RectoActivity.this) ? "pretend" : "off"; }

        /** JSON, as sent to recto.update(). */
        @JavascriptInterface
        public String updateState() { return Updater.of(RectoActivity.this).now(); }

        @JavascriptInterface
        public void checkUpdate() { Updater.of(RectoActivity.this).check(true); }

        /** Android first wants "Allow from this source" for Recto, once; coming back carries on. */
        @JavascriptInterface
        public boolean installUpdate() {
            Updater u = Updater.of(RectoActivity.this);
            boolean go = u.allowed();
            main.post(() -> {
                if (go) u.install();
                else { wantsInstall = true; start(Updater.allowScreen(RectoActivity.this)); }
            });
            return go;
        }

        @JavascriptInterface
        public void laterUpdate() { Updater.of(RectoActivity.this).later(); }

        /** The notification about a new version: the reader's wish, on until they turn it off. */
        @JavascriptInterface
        public boolean updateNote() { return UpdateNote.wanted(getApplicationContext()); }
        @JavascriptInterface
        public void setUpdateNote(boolean on) { UpdateNote.want(getApplicationContext(), on); }

        /** Whether the phone lets Recto post, "goals" or "updates". askToPost() is answered through recto.posting(). */
        @JavascriptInterface
        public boolean canPost(String kind) { return Posting.allowed(RectoActivity.this, kind); }
        @JavascriptInterface
        public void askToPost(String kind) { main.post(() -> posting.ask(kind)); }
        /** The notification when the goal is reached. */
        @JavascriptInterface
        public void postGoal(String title, String text, int color) { goal.show(title, text, color); }
        @JavascriptInterface
        public void dropGoal() { goal.drop(); }

        /** What the widget on the Home Screen shows, as JSON. */
        @JavascriptInterface
        public void widget(String json) { io.execute(() -> Widget.tell(getApplicationContext(), json)); }

        /** Recto's icon, "page" or "ribbon". A new one is put on the Home Screen when the reader leaves. */
        @JavascriptInterface
        public String icon() { return AppIcon.chosen(getApplicationContext()); }
        @JavascriptInterface
        public void setIcon(String name) { AppIcon.choose(getApplicationContext(), name); }

        @JavascriptInterface
        public double brightness() { return phoneBrightness(); }

        /** Whether the person allowed "Modify system settings", which moving the phone's brightness needs. */
        @JavascriptInterface
        public boolean canSetBrightness() { return Settings.System.canWrite(RectoActivity.this); }

        @JavascriptInterface
        public void askBrightness() {
            main.post(() -> start(new Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:" + getPackageName()))));
        }

        @JavascriptInterface
        public void setBrightness(double v) {
            int level = (int) Math.round(Math.max(.004, Math.min(1, v)) * 255);
            main.post(() -> {
                boolean queued = brightnessWanted >= 0;
                brightnessWanted = level;
                if (!queued) main.postDelayed(writeBrightness, 12); // a drag sends far more values than the screen can show
            });
        }

        @JavascriptInterface
        public void volumeKeys(boolean on) { volumeKeys = on; }

        // Straight to the vibrator: some phones play the ticks of performHapticFeedback too faintly to feel.
        // As a touch vibration it still obeys the phone's own setting.
        private final Vibrator vibrator = getSystemService(Vibrator.class);
        private long ticked;

        /** kind: "wheel" a number passes, "tick" a light tap, "done" and "heavy" are firmer. level: 1 low, 2 medium, 3 high. */
        @JavascriptInterface
        public void haptic(String kind, int level) {
            if (vibrator == null || !vibrator.hasVibrator() || level < 1 || level > 3) return;
            boolean wheel = kind.equals("wheel"), rich = shades();
            if (wheel) { // apart from each other, or a fast spin becomes a buzz; the stronger, the longer they ring
                long now = SystemClock.uptimeMillis(), gap = (rich ? new int[] { 45, 52, 60 } : new int[] { 60, 75, 90 })[level - 1];
                if (now - ticked < gap - 2) return;
                ticked = now;
            }
            VibrationEffect e = rich ? shade(kind, level) : simple(level);
            if (Build.VERSION.SDK_INT >= 33) vibrator.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH));
            else vibrator.vibrate(e, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).build());
        }

        /** Can this motor play clicks of any strength? */
        private boolean shades() {
            return Build.VERSION.SDK_INT >= 30 && vibrator.hasAmplitudeControl()
                    && vibrator.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_CLICK)
                    && vibrator.areAllEffectsSupported(VibrationEffect.EFFECT_CLICK, VibrationEffect.EFFECT_HEAVY_CLICK)
                            == Vibrator.VIBRATION_EFFECT_SUPPORT_YES;
        }

        // Measured with the motion sensor: from one level to the next each kind grows by the same factor, 1.3 to 1.6.
        private VibrationEffect shade(String kind, int level) {
            switch (kind) {
                case "wheel": return level == 1 ? click(1f) : pulse(10, level == 2 ? 80 : 180); // a heavy click swallows the next one
                case "done": case "heavy": return level == 2 ? pulse(10, 90)
                        : VibrationEffect.createPredefined(level == 1 ? VibrationEffect.EFFECT_CLICK : VibrationEffect.EFFECT_HEAVY_CLICK);
                default: return level == 3 ? VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK) : click(level == 1 ? .6f : 1f);
            }
        }

        private VibrationEffect click(float strength) {
            return VibrationEffect.startComposition().addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, strength).compose();
        }

        private VibrationEffect pulse(int ms, int strength) { return VibrationEffect.createOneShot(ms, strength); }

        /** Three that differ on any motor: pulses that grow in strength, or in length where that is all it knows.
         *  The phone's own effects are no help here: there is none between a click and a heavy click. */
        private VibrationEffect simple(int level) {
            int i = level - 1;
            if (vibrator.hasAmplitudeControl()) return pulse(new int[] { 15, 17, 20 }[i], new int[] { 160, 205, 255 }[i]);
            return pulse(new int[] { 25, 34, 45 }[i], VibrationEffect.DEFAULT_AMPLITUDE);
        }

        /** "none" without a motor, "off" if the phone's own touch vibration is turned off, or "on". */
        @JavascriptInterface
        public String vibration() {
            if (vibrator == null || !vibrator.hasVibrator()) return "none";
            return allowed(Settings.System.HAPTIC_FEEDBACK_ENABLED) && allowed("vibrate_on") ? "on" : "off"; // the second is for all vibrations
        }

        private boolean allowed(String setting) {
            try { return Settings.System.getInt(getContentResolver(), setting, 1) != 0; }
            catch (RuntimeException e) { return true; } // this Android keeps it to itself
        }

        @JavascriptInterface
        public void copy(String text) {
            main.post(() -> ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE))
                    .setPrimaryClip(ClipData.newPlainText("Recto", text)));
        }

        @JavascriptInterface
        public void share(String text) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            main.post(() -> start(Intent.createChooser(i, null)));
        }

        /** The books' own files, for the app the person picks. False if one of them isn't on this device. */
        @JavascriptInterface
        public boolean shareBooks(String[] ids, String[] names) throws IOException {
            File[] all = new File[ids.length];
            for (int k = 0; k < ids.length; k++) if (!(all[k] = new File(books, name(ids[k] + ".epub"))).isFile()) return false;
            ArrayList<Uri> uris = new ArrayList<>();
            ClipData clip = null;
            for (int k = 0; k < all.length; k++) {
                Uri uri = Shared.offer(RectoActivity.this, all[k], names[k]);
                uris.add(uri);
                if (clip == null) clip = ClipData.newRawUri(names[k], uri); else clip.addItem(new ClipData.Item(uri));
            }
            if (clip == null) return false;
            boolean one = uris.size() == 1;
            Intent i = new Intent(one ? Intent.ACTION_SEND : Intent.ACTION_SEND_MULTIPLE).setType("application/epub+zip").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (one) i.putExtra(Intent.EXTRA_STREAM, uris.get(0)); else i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            i.setClipData(clip);
            Intent pick = Intent.createChooser(i, null)
                    .putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, new ComponentName[]{ new ComponentName(RectoActivity.this, RectoActivity.class) }); // Recto has it already; getComponentName() may be the launcher's entry
            main.post(() -> start(pick));
            return true;
        }

        @JavascriptInterface
        public void openURL(String url) { main.post(() -> open(url)); }

        /** Whichever app the phone has for it. */
        @JavascriptInterface
        public void translate(String text) {
            main.post(() -> {
                if (!start(new Intent(Intent.ACTION_TRANSLATE).putExtra(Intent.EXTRA_TEXT, text)))
                    open("https://translate.google.com/?sl=auto&text=" + Uri.encode(text) + "&op=translate");
            });
        }

        // The dictionaries of Look Up. What becomes of a download is told through recto.dictionary().
        @JavascriptInterface
        public String dictionaries() { return Dictionaries.of(RectoActivity.this).have().toString(); }
        @JavascriptInterface
        public String dictionariesComing() { return Dictionaries.of(RectoActivity.this).coming().toString(); }
        @JavascriptInterface
        public void getDictionary(String code, int version, double size, String sha256) { Dictionaries.of(RectoActivity.this).get(code, version, (long) size, sha256); }
        @JavascriptInterface
        public void stopDictionary(String code) { Dictionaries.of(RectoActivity.this).stop(code); }
        @JavascriptInterface
        public void removeDictionary(String code) { Dictionaries.of(RectoActivity.this).remove(code); }

        // Free books. What becomes of them is told through recto.free(). n: the key of a book in freelist.js, which says whose it is.
        @JavascriptInterface
        public String freeBooks() throws JSONException {
            JSONArray coming = new JSONArray();
            JSONObject here = new JSONObject();
            for (BookSource s : BookSource.all(RectoActivity.this)) s.state(coming, here);
            return new JSONObject().put("coming", coming).put("here", here).toString();
        }
        @JavascriptInterface
        public void getFree(String n) { BookSource.of(RectoActivity.this, n).get(n); }
        /** The same address in a window, where the reader can pass a check. */
        @JavascriptInterface
        public void askFree(String n) {
            BookSource.of(RectoActivity.this, n); // or it throws
            main.post(() -> startActivity(new Intent(RectoActivity.this, SourcePage.class).putExtra("n", n).putExtra("ownBar", ownBar)));
        }
        @JavascriptInterface
        public void stopFree(String n) { BookSource.of(RectoActivity.this, n).stop(n); }
        @JavascriptInterface
        public void tookFree(String n) { BookSource.of(RectoActivity.this, n).taken(n); }
        @JavascriptInterface
        public String freeCovers() { return BookSource.covers(RectoActivity.this).toString(); }
        @JavascriptInterface
        public void freeCover(String n, String version) throws IOException { BookSource.of(RectoActivity.this, n).fetchCover(n, version); }
    }
}
