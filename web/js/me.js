// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Who is reading: a name and a picture of the reader's own, and the photo of the Google account. They have a
// file of their own beside the library, which is neither synced nor part of the phone's backup.
import { db, files } from './store.js'

// the pictures are finished squares as data URLs; link and asked belong to Google's
const kept = { name: '', own: null, google: null, link: '', asked: 0 }

export const me = new class extends EventTarget {
    async load() { try { Object.assign(kept, JSON.parse(await files.readMe())) } catch { /* nothing yet */ } }
    set(change) {
        Object.assign(kept, change)
        files.writeMe(JSON.stringify(kept))
        this.dispatchEvent(new Event('change'))
    }
    /** What the reader has typed, for a device without an account. */
    get typed() { return kept.name }
    get own() { return kept.own }
    get google() { return db.sync ? kept.google : null }
    get link() { return kept.link }
    get asked() { return kept.asked }

    get name() { return (db.sync?.name || kept.name || db.sync?.email || '').trim() }
    /** The best one first. */
    get pictures() { return [this.own, this.google].filter(Boolean) }
    get letter() {
        const [c] = this.name.match(/\p{L}\p{M}*/u) ?? this.name.match(/\S/u) ?? ['']
        return [...c.toUpperCase()].length > [...c].length ? c : c.toUpperCase() // ß has no capital of one letter
    }
    /** Another account, or none. */
    forgetGoogle() { this.set({ google: null, link: '', asked: 0 }) }
}
