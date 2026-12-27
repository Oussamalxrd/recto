// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;

/**
 * The phone's own notification when the reading goal is reached, and the way to its permission.
 * The reader is in the middle of a book then: it goes into the list, without a banner, sound or vibration.
 */
final class GoalNote {
    static final String OPEN = "com.oussama.recto.GOAL_REACHED";
    static final int ASK = 3;
    private static final String CHANNEL = "goals", REFUSED = "postRefused";
    private static final int ID = 1; // always the same one, so a new note replaces the old

    interface Page { /** answered: the reader has just been asked. */ void posting(boolean allowed, boolean answered); }

    private final Activity activity;
    private final NotificationManager notes;
    private final SharedPreferences prefs;
    private final Page page;
    private boolean leaving, away, explained;
    private long askedAt;

    GoalNote(Activity activity, SharedPreferences prefs, Page page) {
        this.activity = activity;
        this.prefs = prefs;
        this.page = page;
        notes = activity.getSystemService(NotificationManager.class);
    }

    /** Default importance puts it with the notes that count; a higher one brings the banner, a lower one hides it among the silent. */
    private void channel() {
        NotificationChannel c = new NotificationChannel(CHANNEL, "Reading goals", NotificationManager.IMPORTANCE_DEFAULT);
        c.setSound(null, null);
        c.enableVibration(false);
        c.enableLights(false);
        c.setShowBadge(false);
        c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        notes.createNotificationChannel(c); // leaves alone what the reader has changed
    }

    boolean allowed() {
        if (!notes.areNotificationsEnabled()) return false;
        NotificationChannel c = notes.getNotificationChannel(CHANNEL);
        return c == null || c.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    void show(String title, String text, int color) {
        if (!allowed()) return;
        channel();
        Intent open = new Intent(activity, RectoActivity.class).setAction(OPEN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        notes.notify(ID, new Notification.Builder(activity, CHANNEL)
                .setSmallIcon(R.drawable.note)
                .setColor(activity.getColor(R.color.icon_ground))
                .setLargeIcon(check(activity.getResources().getDimensionPixelSize(android.R.dimen.notification_large_icon_width), color))
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text)) // the whole text, on small screens too
                .setContentIntent(PendingIntent.getActivity(activity, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setLocalOnly(true) // a watch would buzz
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .build());
    }

    void drop() { notes.cancel(ID); }

    /** The round check of the Home screen, tick() in goal.js. */
    static Bitmap check(int size, int color) {
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.scale(size / 50f, size / 50f);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0xFF000000 | color);
        c.drawCircle(25, 25, 25, p);
        p.setColor(0xFFFFFFFF);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(4.2f);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
        Path mark = new Path();
        mark.moveTo(15.6f, 26.2f);
        mark.lineTo(22.4f, 34);
        mark.lineTo(34.2f, 16.4f);
        c.drawPath(mark, p);
        return b;
    }

    // ------------------------------------------------------------ permission

    /** Only when the reader turns the switch on: Android's question, or the phone's settings where it no longer asks. */
    void ask() {
        channel();
        if (allowed()) page.posting(true, true);
        else if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            explained = activity.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS);
            askedAt = SystemClock.uptimeMillis();
            activity.requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, ASK);
        } else settings();
    }

    void onAnswer() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            prefs.edit().remove(REFUSED).apply();
            if (allowed()) page.posting(true, true);
            else settings(); // the channel alone is turned off
            return;
        }
        // Android doesn't say whether it has asked at all. After the last no it never does again, and answers at once.
        boolean again = activity.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS);
        boolean silent = !explained && !again && (prefs.getBoolean(REFUSED, false) || SystemClock.uptimeMillis() - askedAt < 500);
        if (explained && !again) prefs.edit().putBoolean(REFUSED, true).apply();
        if (silent) settings();
        else page.posting(false, true);
    }

    private void settings() {
        Intent app = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS), one = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_CHANNEL_ID, CHANNEL);
        leaving = notes.areNotificationsEnabled() && open(one) || open(app);
        if (!leaving) page.posting(false, true);
    }

    private boolean open(Intent i) {
        try { activity.startActivity(i.putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName())); return true; }
        catch (ActivityNotFoundException | SecurityException e) { return false; }
    }

    /** Android comes back from its question once more before it opens the settings: only this says that they are on screen. */
    void onPause() {
        away = leaving;
        leaving = false;
    }

    /** Perhaps changed in the phone's settings meanwhile. */
    void onResume() {
        page.posting(allowed(), away);
        away = false;
    }
}
