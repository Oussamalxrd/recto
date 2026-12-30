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
import android.os.Bundle;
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

import java.io.IOException;

/**
 * A window with the own page of a source of free books, when it answers with one instead of a book, as to ask whether a person is there.
 * It opens the same address the download asked for, the reader does what the page wants, and the file it then gives is caught here and
 * fetched by BookSource.java. Nothing is filled in or pressed by Recto. This web view has nothing to do with the one of the books:
 * no bridge, no files of the app, and only the source's own pages in it.
 */
public final class SourcePage extends Activity {
    private String n;
    private WebView web;
    private boolean caught, offline;

    @SuppressLint("SetJavaScriptEnabled") // the check needs it
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        n = getIntent().getStringExtra("n");
        BookSource books;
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
        s.setUserAgentString(s.getUserAgentString() + " " + BookSource.WHO); // here too it is said who asks
        ProgressBar busy = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView v, int percent) {
                busy.setProgress(percent);
                busy.setVisibility(percent < 100 ? View.VISIBLE : View.INVISIBLE);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return r.isForMainFrame() && !books.isTheirs(r.getUrl().toString());
            }
            @Override public void onPageStarted(WebView v, String url, Bitmap icon) {
                if (!books.isTheirs(url)) v.stopLoading();
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                int code = e.getErrorCode();
                if (r.isForMainFrame() && !caught && (code == ERROR_HOST_LOOKUP || code == ERROR_CONNECT || code == ERROR_TIMEOUT)) { offline = true; finish(); }
            }
        });
        web.setDownloadListener((url, who, disposition, type, length) -> {
            if (caught || !books.isBook(url, n)) return;
            caught = true;
            try { books.caught(n, url, who, CookieManager.getInstance().getCookie(url)); }
            catch (IOException e) { Log.w(BookSource.TAG, "free book", e); caught = false; }
            finish();
        });
        setContentView(window(busy, books.name()));
        // Recto's page behind goes on showing its own clock and battery: the phone's would lie over them
        WindowInsetsController bars = android.os.Build.VERSION.SDK_INT >= 30 && getIntent().getBooleanExtra("ownBar", false) ? getWindow().getInsetsController() : null;
        if (bars != null) bars.hide(WindowInsets.Type.statusBars());
        web.loadUrl(address);
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            if (isFinishing() && !caught) BookSource.of(this, n).left(n, offline);
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }

    /** A card in the middle, as large as the screen lets it be: on a small phone nearly all of it, on a tablet a window. */
    private View window(ProgressBar busy, String source) {
        int ink = getColor(R.color.widget_ink), quiet = getColor(R.color.widget_quiet), ground = getColor(R.color.widget_card_soft);
        TextView title = new TextView(this), note = new TextView(this);
        title.setText(getString(R.string.check_title, source));
        title.setTextColor(ink);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        note.setText(R.string.check_note);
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
        room.setOnClickListener(v -> finish()); // beside the card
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
