// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Locale;

/**
 * A window with the own page of a source of free books, when it answers with one instead of a book, as to ask whether a person is there.
 * It opens the same address the download asked for, the reader does what the page wants, and the file it then gives is caught here and
 * fetched by BookSource.java. Nothing is filled in or pressed by Recto. This web view has nothing to do with the one of the books:
 * no bridge, no files of the app, and only the source's own pages in it.
 *
 * At thahabi.org (`byHand`) the page of a book is always opened here, and the reader makes the file on it. A file that the page made by itself has
 * no address on a server but one inside the page (blob:), or is all in the address (data:). It is read out of the page after the page has
 * offered it for download, and nothing else is touched there.
 */
public final class SourcePage extends Activity {
    private String n;
    private WebView web;
    private boolean caught, offline;
    private File part; // a file on its way out of the page
    private FileOutputStream out;
    private BookSource books;
    private TextView note;

    @SuppressLint("SetJavaScriptEnabled") // the check needs it
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        n = getIntent().getStringExtra("n");
        String address;
        try { books = BookSource.of(this, n); address = books.show(n); }
        catch (IOException | IllegalArgumentException e) { finish(); return; }

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setSaveFormData(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // Here too it is said who asks. Not where the page makes the file: it does so in a worker, whose script Android fetches without what is
        // added here, and a check the reader has passed counts for one name only. There the web view's own stays, which says that it is one,
        // and every request has the name of the app beside it.
        if (!books.byHand()) s.setUserAgentString(s.getUserAgentString() + " " + BookSource.WHO);
        ProgressBar busy = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView v, int percent) {
                busy.setProgress(percent);
                busy.setVisibility(percent < 100 ? View.VISIBLE : View.INVISIBLE);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return r.isForMainFrame() && !books.isTheirs(plain(r.getUrl().toString()));
            }
            @Override public void onPageStarted(WebView v, String url, Bitmap icon) {
                if (!books.isTheirs(plain(url))) v.stopLoading();
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                int code = e.getErrorCode();
                if (r.isForMainFrame() && !caught && (code == ERROR_HOST_LOOKUP || code == ERROR_CONNECT || code == ERROR_TIMEOUT)) { offline = true; finish(); }
            }
        });
        web.setDownloadListener((url, who, disposition, type, length) -> {
            if (caught || part != null) return;
            if (books.byHand()) {
                String all = (type + " " + disposition + " " + url.substring(0, Math.min(url.length(), 2000)).split("[?#]", 2)[0]).toLowerCase(Locale.ROOT);
                if (all.contains("pdf") && !all.contains("epub")) { note.setText(R.string.make_other); return; }
                if (url.startsWith("data:") || url.startsWith("blob:") && books.isTheirs(plain(url))) { take(url); return; }
                if (!books.isBook(url, n)) { note.setText(R.string.make_lost); return; }
            }
            if (!books.isBook(url, n)) return;
            caught = true;
            try { books.caught(n, url, who, CookieManager.getInstance().getCookie(url)); }
            catch (IOException e) { Log.w(BookSource.TAG, "free book", e); caught = false; }
            finish();
        });
        setContentView(window(busy, books.name()));
        // Recto's page behind goes on showing its own clock and battery: the phone's would lie over them
        WindowInsetsController bars = android.os.Build.VERSION.SDK_INT >= 30 && getIntent().getBooleanExtra("ownBar", false) ? getWindow().getInsetsController() : null;
        if (bars != null) bars.hide(WindowInsets.Type.statusBars());
        if (books.byHand() && android.os.Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        web.loadUrl(address);
    }

    private static String plain(String url) { return url.startsWith("blob:") ? url.substring(5) : url; }

    // u: the address of the file, k: a name in the page that nothing else has
    static final String START = "(function(u,k){var s=window[k]={};fetch(u).then(function(r){return r.arrayBuffer()}).then(function(b){s.b=new Uint8Array(b)}).catch(function(){s.no=1})})";
    // the piece from i on in base64; '' while it isn't there yet, '.' at the end, '!' if it can't be read
    static final String PIECE = "(function(k,i,n){var s=window[k];if(!s||s.no)return'!';if(!s.b)return'';if(i>=s.b.length){delete window[k];return'.'}"
        + "var t='',p=s.b.subarray(i,i+n);for(var j=0;j<p.length;j+=8192)t+=String.fromCharCode.apply(null,p.subarray(j,j+8192));return btoa(t)})";
    private static final int STEP = 768 << 10;

    /** Reads the file out of the page, piece by piece, for there is no bridge. */
    private void take(String url) {
        try {
            part = books.room();
            out = new FileOutputStream(part);
            if (url.startsWith("data:")) {
                int comma = url.indexOf(',');
                String head = url.substring(0, Math.max(comma, 0));
                if (!head.endsWith(";base64")) { taken(false); return; }
                out.write(Base64.decode(Uri.decode(url.substring(comma + 1)), Base64.DEFAULT));
                taken(true);
                return;
            }
            String k = "recto" + Long.toHexString(System.nanoTime());
            web.evaluateJavascript(START + "(" + JSONObject.quote(url) + ",'" + k + "')", null);
            next(k, 0);
        } catch (IOException | IllegalArgumentException e) { Log.w(BookSource.TAG, "free book", e); taken(false); }
    }
    private void next(String k, long at) {
        if (part == null) return; // the window was closed meanwhile
        web.evaluateJavascript(PIECE + "('" + k + "'," + at + "," + STEP + ")", said -> {
            if (part == null) return;
            try {
                String piece = new JSONArray("[" + said + "]").optString(0, "!");
                if (piece.isEmpty()) { note.postDelayed(() -> next(k, at), 100); return; }
                if (piece.equals(".") || piece.equals("!")) { taken(piece.equals(".")); return; }
                byte[] b = Base64.decode(piece, Base64.DEFAULT);
                out.write(b);
                if (at + b.length > BookSource.MOST) taken(false);
                else next(k, at + b.length);
            } catch (IOException | JSONException | IllegalArgumentException e) { Log.w(BookSource.TAG, "free book", e); taken(false); }
        });
    }
    /** whole: all of it is here. If it is no book, the reader can go on in the window. */
    private void taken(boolean whole) {
        try {
            if (out != null) out.close();
            caught = whole && books.handed(n, part);
        } catch (IOException e) { Log.w(BookSource.TAG, "free book", e); }
        if (part != null) part.delete(); // it has another name by now, if it was one
        part = null;
        out = null;
        if (caught) finish();
        else note.setText(whole ? R.string.make_other : R.string.make_lost);
    }

    /** Where the reader makes the file there may be more than one page to go through. */
    private void goBack() {
        if (books.byHand() && web.canGoBack()) web.goBack();
        else finish();
    }
    @SuppressWarnings("deprecation") // up to Android 12
    @Override
    public void onBackPressed() { goBack(); }

    @Override
    protected void onDestroy() {
        if (web != null) {
            if (part != null) taken(false);
            if (isFinishing() && !caught) books.left(n, offline);
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }

    /** A card in the middle, as large as the screen lets it be: on a small phone nearly all of it, on a tablet a window. */
    private View window(ProgressBar busy, String source) {
        int ink = getColor(R.color.widget_ink), quiet = getColor(R.color.widget_quiet), ground = getColor(R.color.widget_card_soft);
        TextView title = new TextView(this);
        note = new TextView(this);
        title.setText(books.byHand() ? source : getString(R.string.check_title, source));
        title.setTextColor(ink);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        note.setText(books.byHand() ? R.string.make_note : R.string.check_note);
        note.setTextColor(quiet);
        note.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.addView(title);
        words.addView(note);

        ImageButton close = new ImageButton(this);
        close.setImageResource(R.drawable.close);
        close.setImageTintList(ColorStateList.valueOf(ink));
        GradientDrawable disc = new GradientDrawable();
        disc.setShape(GradientDrawable.OVAL);
        disc.setColor(getColor(R.color.widget_track));
        close.setBackground(new RippleDrawable(ColorStateList.valueOf(quiet), disc, null));
        close.setContentDescription(getString(R.string.check_close));
        close.setOnClickListener(v -> finish());

        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(20), dp(12), dp(12), dp(8));
        bar.addView(words, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        bar.addView(close, new LinearLayout.LayoutParams(dp(48), dp(48)));

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(ground);
        shape.setCornerRadius(dp(28));
        card.setBackground(shape);
        card.setClipToOutline(true);
        card.addView(bar);
        card.addView(busy, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(4)));
        card.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        FrameLayout room = new Room(this, dp(600), dp(760));
        room.addView(card, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
        if (!books.byHand()) room.setOnClickListener(v -> finish()); // beside the card; not where the reader is at work
        card.setClickable(true);
        int gap = dp(12);
        room.setOnApplyWindowInsetsListener((v, in) -> {
            int l, t, r, b;
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                l = i.left; t = i.top; r = i.right; b = i.bottom;
            } else { l = in.getSystemWindowInsetLeft(); t = in.getSystemWindowInsetTop(); r = in.getSystemWindowInsetRight(); b = in.getSystemWindowInsetBottom(); }
            v.setPadding(l + gap, t + gap, r + gap, b + gap);
            return in;
        });
        return room;
    }
    private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    /** Gives its child all the room there is, but no more than this. */
    private static final class Room extends FrameLayout {
        private final int width, height;
        Room(Context c, int width, int height) { super(c); this.width = width; this.height = height; }
        @Override protected void onMeasure(int w, int h) {
            View card = getChildAt(0);
            card.getLayoutParams().width = Math.max(1, Math.min(width, MeasureSpec.getSize(w) - getPaddingLeft() - getPaddingRight()));
            card.getLayoutParams().height = Math.max(1, Math.min(height, MeasureSpec.getSize(h) - getPaddingTop() - getPaddingBottom()));
            super.onMeasure(w, h);
        }
    }
}
