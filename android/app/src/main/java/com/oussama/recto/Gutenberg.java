// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.content.Context;

/** Books from Project Gutenberg, by the link on its own page of a book. It wants no program on its site but for what a reader asks for:
 *  one file for each tap on Get, and no covers. */
final class Gutenberg extends BookSource {
    Gutenberg(Context app) { super(app); }
    @Override String name() { return "Project Gutenberg"; }
    @Override String home() { return "https://www.gutenberg.org"; }
    @Override String domain() { return "gutenberg\\.org"; }
    @Override boolean knows(String n) { return n.matches("pg\\d{1,6}"); }
    @Override String pathOf(String n) { return "/ebooks/" + n.substring(2) + ".epub3.images"; }
    @Override boolean leadsTo(String path, String n) { return path.matches("/cache/epub/" + n.substring(2) + "/" + n + "[a-z0-9-]*\\.epub"); }
    @Override String coverOf(String n, String version) { return null; }
}
