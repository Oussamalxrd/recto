// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.PackageManager.ComponentEnabledSetting;
import android.os.Build;
import android.util.Log;

import java.util.Arrays;

import static android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DEFAULT;
import static android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
import static android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED;

/**
 * Recto's icon on the Home Screen. The manifest has two launcher entries for the same activity, and exactly one of them is
 * switched on. Which one, Android itself remembers, across updates too; only a choice that waits is kept here.
 */
final class AppIcon {
    static final String PAGE = "page", RIBBON = "ribbon";
    private static final String WISH = "icon", TAG = "Recto";

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("app", Context.MODE_PRIVATE); }

    /** Page's entry has the name that every icon put on a Home Screen before 1.4 points to. */
    private static ComponentName entry(Context c, boolean page) {
        return new ComponentName(c, page ? "com.oussama.recto.MainActivity" : "com.oussama.recto.Ribbon");
    }

    /** What the launcher shows, or null: none, both, or Android doesn't say. */
    private static String shown(Context c) {
        try {
            PackageManager pm = c.getPackageManager();
            int page = pm.getComponentEnabledSetting(entry(c, true)), ribbon = pm.getComponentEnabledSetting(entry(c, false));
            boolean p = page == COMPONENT_ENABLED_STATE_DEFAULT || page == COMPONENT_ENABLED_STATE_ENABLED, r = ribbon == COMPONENT_ENABLED_STATE_ENABLED;
            return p == r ? null : p ? PAGE : RIBBON;
        } catch (RuntimeException e) { Log.w(TAG, "icon", e); return null; }
    }

    /** The reader's choice, also while it still waits. */
    static synchronized String chosen(Context c) {
        String now = prefs(c).getString(WISH, null);
        if (now == null) now = shown(c);
        return RIBBON.equals(now) ? RIBBON : PAGE;
    }

    /** Only noted: a launcher may close the app over it, so it happens when the reader has left. */
    static synchronized void choose(Context c, String name) {
        if (!PAGE.equals(name) && !RIBBON.equals(name)) return;
        if (name.equals(shown(c))) prefs(c).edit().remove(WISH).apply();
        else prefs(c).edit().putString(WISH, name).apply();
    }

    /** The reader has left Recto. */
    static synchronized void change(Context c) {
        String wish = prefs(c).getString(WISH, null);
        if (wish != null) {
            show(c, !RIBBON.equals(wish));
            prefs(c).edit().remove(WISH).apply();
        }
        mend(c);
    }

    /** No icon, or two: back to Page. */
    static synchronized void mend(Context c) {
        if (shown(c) != null) return;
        Log.w(TAG, "icon: wrong state, back to Page");
        prefs(c).edit().remove(WISH).apply();
        show(c, true);
    }

    private static void show(Context c, boolean page) {
        PackageManager pm = c.getPackageManager();
        int p = page ? COMPONENT_ENABLED_STATE_DEFAULT : COMPONENT_ENABLED_STATE_DISABLED, r = page ? COMPONENT_ENABLED_STATE_DEFAULT : COMPONENT_ENABLED_STATE_ENABLED;
        if (Build.VERSION.SDK_INT >= 33) try { // both in one go
            pm.setComponentEnabledSettings(Arrays.asList(new ComponentEnabledSetting(entry(c, true), p, PackageManager.DONT_KILL_APP),
                    new ComponentEnabledSetting(entry(c, false), r, PackageManager.DONT_KILL_APP)));
            return;
        } catch (RuntimeException e) { Log.w(TAG, "icon", e); }
        try { // the new one first, and the old one only goes if that worked
            pm.setComponentEnabledSetting(entry(c, page), page ? p : r, PackageManager.DONT_KILL_APP);
            pm.setComponentEnabledSetting(entry(c, !page), page ? r : p, PackageManager.DONT_KILL_APP);
        } catch (RuntimeException e) { Log.w(TAG, "icon", e); }
    }
}
