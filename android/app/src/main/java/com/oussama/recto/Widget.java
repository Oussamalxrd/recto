// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.fonts.Font;
import android.graphics.fonts.FontFamily;
import android.graphics.fonts.FontStyle;
import android.os.Build;
import android.os.Bundle;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.util.Log;
import android.util.SizeF;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The widget on the Home Screen: the book read last, and today's goal. The page says what is on it (widget.js), which is
 * kept in a small folder of its own with a small cover. Nothing here opens the library or a book, and without a widget
 * nothing is drawn and no alarm is set.
 *
 * The launcher draws it, in its own process: it ignores Recto's font, so the title is a picture. Title, track and card get
 * their colours from the resources over there, and so follow light and dark without Recto.
 */
public final class Widget extends AppWidgetProvider {
    static final String BOOK = "com.oussama.recto.WIDGET_BOOK", GOAL = "com.oussama.recto.WIDGET_GOAL", ID = "id";
    private static final String MIDNIGHT = "com.oussama.recto.WIDGET_MIDNIGHT", TAG = "Recto";
    /** Lower than this it is one row; narrower, a small one. In dp. */
    private static final float ROW = 120, WIDE = 230;
    private static Typeface serif;

    // ---------------------------------------------------------- what is on it

    /** What the page has said; nothing if the file is missing or damaged. */
    private static JSONObject read(Context c) {
        try { return new JSONObject(new String(Files.readAllBytes(file(c).toPath()), StandardCharsets.UTF_8)); }
        catch (IOException | JSONException e) { return new JSONObject(); }
    }
    private static boolean hasBook(JSONObject now) {
        JSONObject b = now.optJSONObject("book");
        return b != null && !b.optString("id").isEmpty();
    }
    /** The reader's choice of the background. A file from before there was one has none: Pure. */
    private static boolean soft(JSONObject now) { return "soft".equals(now.optString("background")); }

    private static File dir(Context c) {
        File d = new File(c.getFilesDir(), "widget");
        d.mkdirs();
        return d;
    }
    private static File file(Context c) { return new File(dir(c), "now.json"); }

    /** Something on it has changed. Kept even without a widget: one may be added while Recto is closed. */
    static synchronized void tell(Context c, String json) {
        try {
            File tmp = new File(dir(c), "now.tmp");
            try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(json.getBytes(StandardCharsets.UTF_8)); }
            Files.move(tmp.toPath(), file(c).toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) { Log.w(TAG, "widget", e); }
        draw(c);
    }

    /** Recto is on screen. The launcher says nothing about a new size of the text, and the title is a picture. */
    static synchronized void look(Context c) {
        if (ids(c).length > 0 && !looks(c).equals(c.getSharedPreferences("widget", Context.MODE_PRIVATE).getString("looks", ""))) draw(c);
    }
    private static String looks(Context c) {
        return c.getResources().getConfiguration().fontScale + " " + c.getResources().getDisplayMetrics().densityDpi;
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        Context c = context.getApplicationContext();
        PendingResult done = goAsync();
        new Thread(() -> {
            try {
                if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) AppIcon.mend(c);
                draw(c);
            } finally { done.finish(); }
        }).start();
    }

    private static int[] ids(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, Widget.class));
    }

    private static synchronized void draw(Context c) {
        int[] ids = ids(c);
        JSONObject now = ids.length > 0 ? read(c) : new JSONObject();
        boolean book = hasBook(now);
        for (int id : ids) {
            RemoteViews v;
            try { v = !book ? empty(c, soft(now)) : sized(c, now, AppWidgetManager.getInstance(c), id); }
            catch (JSONException | RuntimeException | OutOfMemoryError e) { Log.w(TAG, "widget", e); v = empty(c, soft(now)); }
            try { AppWidgetManager.getInstance(c).updateAppWidget(id, v); }
            catch (RuntimeException e) { Log.w(TAG, "widget", e); } // too many pictures for this phone: the last ones stay
        }
        if (ids.length > 0) c.getSharedPreferences("widget", Context.MODE_PRIVATE).edit().putString("looks", looks(c)).apply();
        clock(c, book && seconds(now) > 0);
    }

    /** Minutes of another day are not today's. */
    private static int seconds(JSONObject now) {
        JSONObject g = now.optJSONObject("goal");
        return g != null && LocalDate.now().toString().equals(g.optString("day")) ? Math.max(0, g.optInt("seconds")) : 0;
    }

    /** One alarm after midnight, only while there is something to set back. It doesn't wake the phone. */
    private static void clock(Context c, boolean on) {
        PendingIntent p = PendingIntent.getBroadcast(c, 0, new Intent(c, Widget.class).setAction(MIDNIGHT), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        AlarmManager a = c.getSystemService(AlarmManager.class);
        a.cancel(p);
        if (on) a.setWindow(AlarmManager.RTC, LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() + 1000, 600000, p);
    }

    // ---------------------------------------------------------------- layouts

    static RemoteViews empty(Context c, boolean soft) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_empty);
        card(v, soft);
        v.setOnClickPendingIntent(android.R.id.background, tap(c, 0, Intent.ACTION_MAIN, null));
        return v;
    }

    /** Said for Pure too: a launcher may keep the views it has and only change them. */
    private static void card(RemoteViews v, boolean soft) {
        v.setInt(android.R.id.background, "setBackgroundResource", soft ? R.drawable.widget_card_soft : R.drawable.widget_card);
    }

    private static PendingIntent tap(Context c, int code, String action, String id) {
        Intent i = new Intent(c, RectoActivity.class).setAction(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (id != null) i.putExtra(ID, id);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** The launcher shows one of them upright and another sideways, or on the other half of a foldable. */
    private static RemoteViews sized(Context c, JSONObject now, AppWidgetManager m, int id) throws JSONException {
        Bundle o = m.getAppWidgetOptions(id);
        if (Build.VERSION.SDK_INT >= 31) {
            List<SizeF> sizes = o.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
            if (sizes != null && !sizes.isEmpty()) {
                Map<SizeF, RemoteViews> all = new LinkedHashMap<>();
                for (SizeF s : sizes) if (all.size() < 6 && !all.containsKey(s)) all.put(s, one(c, now, s.getWidth(), s.getHeight()));
                return new RemoteViews(all);
            }
        }
        int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT),
                ww = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH), hh = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        if (w <= 0 || h <= 0) { // a launcher that doesn't say
            AppWidgetProviderInfo i = m.getAppWidgetInfo(id);
            float d = c.getResources().getDisplayMetrics().density;
            return i == null ? one(c, now, 250, 110) : one(c, now, i.minWidth / d, i.minHeight / d);
        }
        RemoteViews upright = one(c, now, w, h);
        return ww <= 0 || hh <= 0 || ww == w && hh == h ? upright : new RemoteViews(one(c, now, ww, hh), upright);
    }

    /** One size, in dp. Everything is worked out from the measures of the draft: 317 x 77, 317 x 170 and 150 x 170. */
    static RemoteViews one(Context c, JSONObject now, float w, float h) throws JSONException {
        Pen p = new Pen(c);
        JSONObject b = now.getJSONObject("book"), g = now.optJSONObject("goal");
        String title = b.optString("title"), author = b.optString("author");
        int read = Math.max(0, Math.min(100, b.optInt("percent"))), colour = 0xFF000000 | now.optInt("colour", 0x459AD6);
        String percent = now.optBoolean("number", true) ? read + "\u00a0%" : "";
        boolean row = h < ROW, small = !row && w < WIDE, goal = g != null, soft = soft(now);
        float scale = c.getResources().getConfiguration().fontScale;
        RemoteViews v = new RemoteViews(c.getPackageName(), row ? R.layout.widget_row : small ? R.layout.widget_small : R.layout.widget_big);
        card(v, soft);
        float s = Pen.SHADOW, ring = row ? Math.min(37, h - 16) : 31;

        if (row) {
            float side = Math.min(12, h * .16f), top = Math.min(10, h * .13f), high = Math.min(h - 2 * top, 72);
            Bitmap cover = p.cover(b, w * .3f, high);
            float left = side + p.dp(cover.getWidth()) - 2 * s, k = Math.min(scale, (h - 10) / 40);
            float room = w - left - 13 - (goal ? Math.max(ring + 10, 48) + 16 : 18);
            if (goal && room < 84) { goal = false; room = w - left - 13 - 14; } // the name of the book comes first
            while (k > .5f && p.tall(title, 17.8f * k, room, 1) + p.tall(author, 12.5f * k) + 3 * k > h - 4) k -= .04f;
            k = p.whole(title, 17.8f, k, room, 1);
            v.setImageViewBitmap(R.id.cover, cover);
            v.setViewPadding(R.id.box, p.px(side - s), 0, p.px(goal ? 16 : 14), 0);
            v.setViewPadding(R.id.words, p.px(13 - s - Pen.EDGE), 0, 0, p.px(3 * k));
            title(v, p, title, 17.8f * k, room, 1);
            words(v, p, author, percent, 12.5f * k, room);
        } else if (small) {
            float side = 14, k = Math.min(scale, 1.4f), foot = 15 * k + 15;
            Bitmap cover = p.cover(b, w - 2 * side - (goal ? ring + 10 : 0), h - 2 * side - foot);
            v.setImageViewBitmap(R.id.cover, cover);
            float up = side + Math.max(0, h - 2 * side - foot - p.dp(cover.getHeight()) + 2 * s) / 2;
            v.setViewPadding(R.id.box, p.px(side - s), p.px(up - s), p.px(goal ? side : side - s), p.px(up - 2));
            v.setViewPadding(R.id.foot, p.px(s), 0, p.px(goal ? 0 : s), 0);
            v.setViewPadding(R.id.goal, 0, p.px(s), 0, 0);
            v.setTextViewText(R.id.percent, percent);
            v.setTextViewTextSize(R.id.percent, TypedValue.COMPLEX_UNIT_DIP, 13.2f * k);
            v.setViewPadding(R.id.percent, p.px(10), 0, 0, 0);
            v.setViewVisibility(R.id.percent, percent.isEmpty() ? View.GONE : View.VISIBLE);
        } else {
            float side = 16, wide = w * .38f, high = Math.min(h - 2 * side, wide * 1.5f);
            Bitmap cover = p.cover(b, wide, high);
            float room = w - side - p.dp(cover.getWidth()) + 2 * s - 16 - side, grown = Math.max(1, Math.min(1.35f, high / 138));
            // two lines of the title if there is room for them above the ring, then the author
            float free = high - 4 - (goal ? ring + 12 : 12), most = scale * grown, k = most, up = (h - high) / 2;
            int lines = 2;
            // measured, because the lines of another script are taller
            while (k > .5f && p.tall(title, 21 * k, room, lines) + p.tall(author, 13.5f * k) > free) {
                k -= .04f;
                if (lines == 2 && k < Math.min(most, .93f)) { lines = 1; k = most; }
            }
            k = p.whole(title, 21, k, room, lines);
            v.setImageViewBitmap(R.id.cover, cover);
            v.setViewPadding(R.id.box, p.px(side - s), p.px(up - s), p.px(side), p.px(up - s));
            v.setViewPadding(R.id.words, p.px(16 - s - Pen.EDGE), p.px(s - 4), 0, p.px(s)); // a line has air above its letters
            v.setViewPadding(soft ? R.id.bar_soft : R.id.bar, p.px(Pen.EDGE), 0, 0, 0);
            v.setViewPadding(R.id.goal, 0, 0, 0, p.px(12));
            title(v, p, title, 21 * k, room, lines);
            words(v, p, author, "", 13.5f * k, room);
        }
        if (!row) {
            int bar = soft ? R.id.bar_soft : R.id.bar;
            v.setViewVisibility(R.id.bar, soft ? View.GONE : View.VISIBLE);
            v.setViewVisibility(R.id.bar_soft, soft ? View.VISIBLE : View.GONE);
            v.setProgressBar(bar, 100, read, false);
            v.setContentDescription(bar, read + " %");
        }
        v.setOnClickPendingIntent(android.R.id.background, tap(c, 1, BOOK, b.getString("id")));
        if (small || row && title.isEmpty()) v.setContentDescription(android.R.id.background, title + ", " + read + " %");
        v.setViewVisibility(R.id.goal, goal ? View.VISIBLE : View.GONE);
        if (goal) goal(c, v, p, seconds(now), Math.max(1, g.optInt("minutes", 1)), colour, soft, ring, Math.min(scale, 1.25f));
        return v;
    }

    private static void title(RemoteViews v, Pen p, String text, float size, float width, int lines) {
        Bitmap b = text.isEmpty() ? null : p.title(text, size, width, lines);
        v.setViewVisibility(R.id.title, b == null ? View.GONE : View.VISIBLE);
        if (b == null) return;
        v.setImageViewBitmap(R.id.title, b);
        v.setContentDescription(R.id.title, text);
    }

    /** "Jane Austen · 16 %": a long name gives way, the number stays. */
    private static void words(RemoteViews v, Pen p, String author, String percent, float size, float width) {
        TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        t.setTextSize(p.pt(size));
        String end = author.isEmpty() || percent.isEmpty() ? percent : " · " + percent;
        float room = p.pt(width) * .97f;
        String all;
        for (float left = room - t.measureText(end); ; left -= p.pt(4)) { // letters that are joined change their width where they are cut
            CharSequence name = TextUtils.ellipsize(author, t, Math.max(0, left), TextUtils.TruncateAt.END);
            if (name.length() < 3 && !name.toString().equals(author)) { all = percent; break; }
            // an Arabic name keeps its own direction, and the number stays behind it
            all = (author.isEmpty() ? "" : "\u2068" + name + "\u2069") + end;
            if (t.measureText(all) <= room) break;
        }
        v.setTextViewText(R.id.author, all);
        v.setViewPadding(R.id.author, p.px(Pen.EDGE), 0, 0, 0);
        v.setTextViewTextSize(R.id.author, TypedValue.COMPLEX_UNIT_DIP, size);
        v.setViewVisibility(R.id.author, all.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private static void goal(Context c, RemoteViews v, Pen p, int seconds, int goal, int colour, boolean soft, float ring, float scale) {
        int read = seconds / 60;
        boolean done = seconds >= goal * 60;
        v.setOnClickPendingIntent(R.id.goal, tap(c, 2, GOAL, null));
        v.setContentDescription(R.id.goal, done ? c.getString(R.string.widget_done) : "Today’s reading: " + read + " of " + goal + (goal == 1 ? " minute" : " minutes"));
        v.setViewVisibility(R.id.track, done || soft ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.track_soft, done || !soft ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.minutes, done ? View.GONE : View.VISIBLE);
        if (done) { v.setImageViewBitmap(R.id.arc, p.stamped(GoalNote.check(p.px(ring * .87f), colour))); return; }
        v.setImageViewBitmap(soft ? R.id.track_soft : R.id.track, p.arc(ring, 1, 0xFFFFFFFF));
        v.setImageViewBitmap(R.id.arc, p.arc(ring, Math.min(1, seconds / (goal * 60f)), colour));
        v.setTextViewText(R.id.minutes, String.valueOf(read));
        v.setTextViewTextSize(R.id.minutes, TypedValue.COMPLEX_UNIT_DIP, ring * (read > 99 ? .29f : .37f) * scale);
    }

    // --------------------------------------------------------------- pictures

    /** Draws in dp, at the density of the screen. */
    private static final class Pen {
        static final float SHADOW = 7, EDGE = 1.5f; // room around a cover for its shadow, and around a title for letters that reach out of their place
        private final Context c;
        private final DisplayMetrics screen;

        Pen(Context c) {
            this.c = c;
            screen = c.getResources().getDisplayMetrics();
        }
        float pt(float dp) { return dp * screen.density; }
        int px(float dp) { return Math.max(0, Math.round(dp * screen.density)); }
        float dp(int px) { return px / screen.density; }

        private Bitmap sheet(int w, int h) { return stamped(Bitmap.createBitmap(Math.max(1, w), Math.max(1, h), Bitmap.Config.ARGB_8888)); }
        /** Or the launcher would scale it. */
        Bitmap stamped(Bitmap b) {
            b.setDensity(screen.densityDpi);
            return b;
        }

        /** How high a title gets, and a line in the phone's own font. */
        float tall(String title, float size, float width, int lines) { return title.isEmpty() ? 0 : dp(set(title, size, width, lines).getHeight()); }
        float tall(String text, float size) {
            if (text.isEmpty()) return 0;
            TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            t.setTextSize(pt(size));
            t.setElegantTextHeight(true); // the taller of the two ways a launcher may draw it
            return dp(StaticLayout.Builder.obtain(text, 0, text.length(), t, 1 << 20).setUseLineSpacingFromFallbacks(true).build().getHeight());
        }
        /** With large text a title is cut early: somewhat smaller letters, if they show all of it. */
        float whole(String title, float size, float k, float width, int lines) {
            for (float x = k; x >= 1; x -= .04f) if (set(title, size * x, width, lines).getText().toString().equals(title)) return x;
            return k;
        }

        private int edge() { return px(EDGE); }

        private StaticLayout set(String text, float size, float width, int lines) {
            TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
            t.setTypeface(serif(c));
            t.setTextSize(pt(size));
            t.setColor(0xFFFFFFFF);
            int room = px(width) - 2 * edge();
            StaticLayout l = lay(text, t, room, lines);
            int last = l.getLineCount() - 1, cut = l.getEllipsisCount(last) > 0 ? l.getLineStart(last) + l.getEllipsisStart(last) : 0;
            // it ends after a whole word, unless hardly anything of the line would be left
            int word = cut > 0 ? text.lastIndexOf(' ', cut) : -1;
            if (word > l.getLineStart(last) + (cut - l.getLineStart(last)) / 3) l = lay(text.substring(0, word).replaceAll("[\\s\\p{Punct}،؛–—]+$", "") + "…", t, room, lines);
            return l;
        }
        Bitmap title(String text, float size, float width, int lines) {
            StaticLayout l = set(text, size, width, lines);
            float wide = 0;
            for (int i = 0; i < l.getLineCount(); i++) wide = Math.max(wide, l.getLineRight(i));
            Bitmap b = sheet(Math.min(l.getWidth(), (int) Math.ceil(wide)) + 2 * edge(), l.getHeight());
            Canvas on = new Canvas(b);
            on.translate(edge(), 0);
            l.draw(on);
            return b;
        }
        /** On the left like every other title in Recto, whichever way it runs. */
        private static StaticLayout lay(String text, TextPaint t, int width, int lines) {
            boolean right = TextDirectionHeuristics.FIRSTSTRONG_LTR.isRtl(text, 0, text.length());
            return StaticLayout.Builder.obtain(text, 0, text.length(), t, Math.max(1, width)).setTextDirection(TextDirectionHeuristics.FIRSTSTRONG_LTR)
                    .setAlignment(right ? Layout.Alignment.ALIGN_OPPOSITE : Layout.Alignment.ALIGN_NORMAL).setLineSpacing(0, right ? .95f : .82f)
                    .setMaxLines(lines).setEllipsize(TextUtils.TruncateAt.END).setUseLineSpacingFromFallbacks(true).setIncludePad(false).build();
        }

        /** A ring that begins at the top; part 1 is all of it. */
        Bitmap arc(float size, float part, int colour) {
            Bitmap b = sheet(px(size), px(size));
            Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeCap(Paint.Cap.ROUND);
            line.setStrokeWidth(pt(size * .095f));
            line.setColor(colour);
            float in = line.getStrokeWidth() / 2;
            if (part > 0) new Canvas(b).drawArc(new RectF(in, in, b.getWidth() - in, b.getHeight() - in), -90, 360 * part, false, line);
            return b;
        }

        /** The cover as large as it fits, with round corners and the shadow that is seen in the light. */
        Bitmap cover(JSONObject book, float wide, float high) {
            Bitmap from = small(book);
            float ratio = from == null ? 1.5f : (float) from.getHeight() / from.getWidth();
            float w = Math.max(8, Math.min(wide, high / ratio)), h = w * ratio;
            if (h > high) h = high; // a very low one
            Bitmap b = sheet(px(w + 2 * SHADOW), px(h + 2 * SHADOW));
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            RectF r = new RectF(pt(SHADOW), pt(SHADOW), b.getWidth() - pt(SHADOW), b.getHeight() - pt(SHADOW));
            p.setColor(book.optInt("ground", 0x555555) | 0xFF000000);
            p.setShadowLayer(pt(4), 0, pt(1.5f), 0x4D000000);
            Canvas c = new Canvas(b);
            float round = pt(Math.min(4, 2 + w / 46));
            c.drawRoundRect(r, round, round, p);
            if (from == null) return b;
            p.clearShadowLayer();
            BitmapShader s = new BitmapShader(from, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
            Matrix m = new Matrix();
            m.setRectToRect(new RectF(0, 0, from.getWidth(), from.getHeight()), r, Matrix.ScaleToFit.FILL);
            s.setLocalMatrix(m);
            p.setShader(s);
            c.drawRoundRect(r, round, round, p);
            return b;
        }

        /** The widget's own small cover, made again when the book or its cover is another one. */
        private Bitmap small(JSONObject book) {
            String id = book.optString("id"), stamp = book.optString("cover");
            if (stamp.isEmpty() || !(id + stamp).matches("[\\w.-]+")) return null;
            File own = new File(dir(c), "cover-" + id + "-" + stamp + ".webp");
            Bitmap b = own.isFile() ? BitmapFactory.decodeFile(own.getPath()) : null;
            if (b != null) return b;
            File from = new File(c.getFilesDir(), "covers/" + id + ".webp");
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(from.getPath(), o);
            if (o.outWidth <= 0 || o.outHeight <= 0) return null;
            float k = Math.min(1, Math.min(pt(150) / o.outWidth, pt(230) / o.outHeight)); // no size shows it larger
            o.inJustDecodeBounds = false;
            o.inSampleSize = Math.max(1, Integer.highestOneBit((int) (1 / k)));
            Bitmap full = BitmapFactory.decodeFile(from.getPath(), o);
            if (full == null) return null;
            b = Bitmap.createScaledBitmap(full, Math.max(1, Math.round(o.outWidth * o.inSampleSize * k)), Math.max(1, Math.round(o.outHeight * o.inSampleSize * k)), true);
            File[] old = dir(c).listFiles((d, n) -> n.startsWith("cover-"));
            if (old != null) for (File f : old) f.delete();
            try (FileOutputStream out = new FileOutputStream(own)) { b.compress(Bitmap.CompressFormat.WEBP, 90, out); }
            catch (IOException e) { own.delete(); }
            return b;
        }
    }

    /** The serif of Home; what it doesn't have, such as Arabic, comes from the phone's own fonts. */
    private static Typeface serif(Context c) {
        if (serif == null) try {
            FontFamily own = new FontFamily.Builder(new Font.Builder(c.getResources(), R.font.recto_display).setWeight(700).build()).build();
            serif = new Typeface.CustomFallbackBuilder(own).setSystemFallback("serif").setStyle(new FontStyle(700, FontStyle.FONT_SLANT_UPRIGHT)).build();
        } catch (IOException | RuntimeException e) { serif = Typeface.create(Typeface.SERIF, Typeface.BOLD); }
        return serif;
    }
}
