// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;

/**
 * The phone's permission for notifications and the way to it. There is one permission for all of Recto, and a channel for each
 * kind of notification, which the reader can turn off by itself in the phone's settings: GoalNote.java, UpdateNote.java.
 */
final class Posting {
    static final String GOALS = "goals", UPDATES = "updates";
    static final int ASK = 3;
    private static final String REFUSED = "postRefused";

    interface Page { /** kind is a channel. answered: the reader has just been asked for it. */ void posting(String kind, boolean allowed, boolean answered); }

    private final Activity activity;
    private final SharedPreferences prefs;
    private final Page page;
    private String kind = GOALS; // the one that was asked for last
    private boolean leaving, away, explained;
    private long askedAt;

    Posting(Activity activity, SharedPreferences prefs, Page page) {
        this.activity = activity;
        this.prefs = prefs;
        this.page = page;
    }

    private static NotificationManager notes(Context c) { return c.getSystemService(NotificationManager.class); }

    /** Default importance puts it with the notes that count; a higher one brings a banner, a lower one hides it among the silent. */
    static void channel(Context c, String kind) {
        NotificationChannel n = new NotificationChannel(kind, UPDATES.equals(kind) ? "Updates" : "Reading goals", NotificationManager.IMPORTANCE_DEFAULT);
        n.setSound(null, null);
        n.enableVibration(false);
        n.enableLights(false);
        n.setShowBadge(false);
        n.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        notes(c).createNotificationChannel(n); // leaves alone what the reader has changed
    }

    static boolean allowed(Context c, String kind) {
        if (!notes(c).areNotificationsEnabled()) return false;
        NotificationChannel n = notes(c).getNotificationChannel(kind);
        return n == null || n.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    private boolean allowed() { return allowed(activity, kind); }

    /** Only when the reader turns a switch on: Android's question, or the phone's settings where it no longer asks. */
    void ask(String kind) {
        this.kind = kind;
        channel(activity, kind);
        if (allowed()) page.posting(kind, true, true);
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
            if (allowed()) page.posting(kind, true, true);
            else settings(); // the channel alone is turned off
            return;
        }
        // Android doesn't say whether it has asked at all. After the last no it never does again, and answers at once.
        boolean again = activity.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS);
        boolean silent = !explained && !again && (prefs.getBoolean(REFUSED, false) || SystemClock.uptimeMillis() - askedAt < 500);
        if (explained && !again) prefs.edit().putBoolean(REFUSED, true).apply();
        if (silent) settings();
        else page.posting(kind, false, true);
    }

    private void settings() {
        Intent app = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS), one = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_CHANNEL_ID, kind);
        leaving = notes(activity).areNotificationsEnabled() && open(one) || open(app);
        if (!leaving) page.posting(kind, false, true);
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
        page.posting(kind, allowed(), away);
        away = false;
    }
}
