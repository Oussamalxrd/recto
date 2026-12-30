// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.content.Context;

/** Books from Standard Ebooks, by the link on its own page of a book, which may answer with a page of thanks first: that is for the reader's
 *  eyes and opens in the window, where the file then comes by itself. */
final class StandardEbooks extends BookSource {
    StandardEbooks(Context app) { super(app); }
    @Override String name() { return "Standard Ebooks"; }
    @Override String home() { return "https://standardebooks.org"; }
    @Override String domain() { return "standardebooks\\.org"; }
    /** se-jane-austen.persuasion: the parts of its address there, with a dot between them. */
    @Override boolean knows(String n) { return n.length() < 180 && n.matches("se-[a-z0-9_-]+(\\.[a-z0-9_-]+){1,3}"); }
    @Override String pathOf(String n) { return "/ebooks/" + n.substring(3).replace('.', '/') + "/downloads/" + n.substring(3).replace('.', '_') + ".epub"; }
    /** version: the sign of the cover, which changes with it. An old one is not found, and Recto's drawn cover stays. */
    @Override String coverOf(String n, String version) {
        if (!version.matches("[0-9a-f]{40}")) return null;
        String[] part = n.substring(3).split("\\.");
        return "/images/covers/" + String.join("_", part) + "/" + version + "/cover@2x.jpg";
    }
}
