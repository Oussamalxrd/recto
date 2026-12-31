// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

/** Whether it is time to ask GitHub for a new version. Nothing of Android in here, so tests/look-time.test.mjs can run it. */
final class LookTime {
    private static final long MINUTE = 60_000L, STARTED = 5 * MINUTE, BACK = 60 * MINUTE;

    private LookTime() { }

    /** last: when GitHub answered last, 0 for never. fresh: Recto has just been started, not only come back to. */
    static boolean due(long now, long last, boolean fresh) {
        return last <= 0 || last > now // the clock was turned back
                || now - last > (fresh ? STARTED : BACK);
    }
}
