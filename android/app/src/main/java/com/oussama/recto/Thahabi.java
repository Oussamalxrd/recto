// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.content.Context;

/** Arabic books from thahabi.org, which has no files to fetch: it makes one on the page of a book, when somebody asks for it there. So Get opens
 *  that page in the window, the reader passes its check and makes the EPUB, and what the page then hands over is caught. No program ever
 *  asks this site for anything else. */
final class Thahabi extends BookSource {
    Thahabi(Context app) { super(app); }
    @Override String name() { return "thahabi.org"; }
    @Override String home() { return "https://thahabi.org"; }
    @Override String domain() { return "thahabi\\.org"; }
    @Override boolean knows(String n) { return n.matches("th[1-9]\\d{0,5}"); }
    @Override String pathOf(String n) { return "/book/" + n.substring(2); }
    @Override boolean byHand() { return true; }
    @Override void get(String n) { tell(n, "kind", "check", null); }
    /** Its files are made anew each time, at addresses that nobody knows before. Whether one is a book, the file itself says. */
    @Override boolean isBook(String url, String n) { return isTheirs(url); }
    @Override String coverOf(String n, String version) { return null; }
}
