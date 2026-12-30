// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
package com.oussama.recto;

import android.content.Context;

/** Arabic books from Hindawi (safahat.org), each with a fixed address of its own; the covers too. */
final class Hindawi extends BookSource {
    Hindawi(Context app) { super(app); }
    @Override String name() { return "Hindawi"; }
    @Override String home() { return "https://downloads.hindawi.org"; }
    @Override String domain() { return "hindawi\\.org|safahat\\.org"; }
    @Override boolean knows(String n) { return n.matches("hi\\d{8}"); }
    @Override String pathOf(String n) { return "/books/" + n.substring(2) + ".epub"; }
    @Override String coverOf(String n, String version) { return "/covers/svg/270x360/" + n.substring(2) + ".svg"; }
}
