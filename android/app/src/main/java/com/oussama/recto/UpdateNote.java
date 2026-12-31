// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;

/**
 * The notification that a new version is there, also while Recto is closed. About once a day Android lets it ask GitHub, at a moment
 * that suits the phone: with internet, and not on a low battery. It only asks if it could also tell. Each version is told once.
 * The reader's wish is kept here and not in the library, because no page is open then.
 */
public class UpdateNote extends JobService {
    static final String OPEN = "com.oussama.recto.UPDATE_FOUND";
    private static final String WISH = "updateNote", TOLD = "updateTold", TAG = "Recto";
    private static final int ID = 2, JOB = 1; // the job waits from one version of Recto to the next: other terms need another number
    private static final long HOUR = 3600_000L;

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("app", Context.MODE_PRIVATE); }

    static boolean wanted(Context c) { return prefs(c).getBoolean(WISH, true); }

    static void want(Context c, boolean on) {
        prefs(c).edit().putBoolean(WISH, on).apply();
        if (!on) drop(c);
        plan(c);
    }

    /** At every start, because Android forgets the job of an app that was stopped by force. One that waits keeps its time. */
    static void plan(Context c) {
        try {
            JobScheduler jobs = c.getSystemService(JobScheduler.class);
            if (!wanted(c) || BuildConfig.TRIAL && !Drive.pretends(c)) { jobs.cancel(JOB); return; } // Recto Test asks nobody
            if (jobs.getPendingJob(JOB) != null) return;
            jobs.schedule(new JobInfo.Builder(JOB, new ComponentName(c, UpdateNote.class))
                    .setPeriodic(24 * HOUR, 8 * HOUR) // somewhere in the last eight hours of each day, counted from now
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setRequiresBatteryNotLow(true)
                    .setBackoffCriteria(HOUR, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                    .setPersisted(true)
                    .build());
        } catch (RuntimeException e) { Log.w(TAG, "no look for updates", e); }
    }

    private JobParameters running;

    @Override
    public boolean onStartJob(JobParameters job) {
        Context app = getApplicationContext();
        if (!wanted(app) || !Posting.allowed(app, Posting.UPDATES)) return false;
        running = job;
        Updater.of(app).look((answered, version) -> {
            if (answered) tell(app, version);
            getMainExecutor().execute(() -> {
                if (running != job) return; // stopped meanwhile
                running = null;
                jobFinished(job, !answered); // no answer: once more in an hour or later
            });
        });
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters job) {
        running = null;
        return true;
    }

    /** version: the newest one if it is newer than this, else null. */
    private static void tell(Context c, String version) {
        if (version == null) { drop(c); return; } // taken back
        if (version.equals(prefs(c).getString(TOLD, null)) || !wanted(c) || !Posting.allowed(c, Posting.UPDATES)) return;
        prefs(c).edit().putString(TOLD, version).commit(); // the app may be gone in a moment
        Posting.channel(c, Posting.UPDATES);
        Intent open = new Intent(c, RectoActivity.class).setAction(OPEN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.getSystemService(NotificationManager.class).notify(ID, new Notification.Builder(c, Posting.UPDATES)
                .setSmallIcon(R.drawable.note)
                .setColor(c.getColor(R.color.icon_ground))
                .setContentTitle("Recto " + version + " is available")
                .setContentText("Tap to see what’s new")
                .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
                .setAutoCancel(true)
                .setLocalOnly(true) // a watch can't install it
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .build());
    }

    /** The reader has dealt with this version in Recto: there is nothing left to tell. */
    static void settled(Context c, String version) {
        if (version != null) prefs(c).edit().putString(TOLD, version).apply();
        drop(c);
    }

    static void drop(Context c) { c.getSystemService(NotificationManager.class).cancel(ID); }
}
