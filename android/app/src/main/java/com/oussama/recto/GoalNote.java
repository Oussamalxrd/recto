// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;

/**
 * The phone's own notification when the reading goal is reached.
 * The reader is in the middle of a book then: it goes into the list, without a banner, sound or vibration.
 */
final class GoalNote {
    static final String OPEN = "com.oussama.recto.GOAL_REACHED";
    private static final int ID = 1; // always the same one, so a new note replaces the old

    private final Activity activity;
    private final NotificationManager notes;

    GoalNote(Activity activity) {
        this.activity = activity;
        notes = activity.getSystemService(NotificationManager.class);
    }

    void show(String title, String text, int color) {
        if (!Posting.allowed(activity, Posting.GOALS)) return;
        Posting.channel(activity, Posting.GOALS);
        Intent open = new Intent(activity, RectoActivity.class).setAction(OPEN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        notes.notify(ID, new Notification.Builder(activity, Posting.GOALS)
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
}
