// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What was searched for in books, the last one first. It stays on this device: in a file of its own beside the library,
// which is neither synced nor part of the phone's backup.
import { files } from './store.js'

const MOST = 20
const same = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase()
export const withSearch = (all, q) => [q, ...all.filter(x => !same(x, q))].slice(0, MOST)

const keep = all => { searches.all = all; files.writeSearches(JSON.stringify(all)) }
export const searches = {
    all: [],
    async load() {
        try {
            const all = JSON.parse(await files.readSearches())
            if (Array.isArray(all)) this.all = all.filter(q => typeof q === 'string').slice(0, MOST)
        } catch { /* nothing yet */ }
    },
    add(q) {
        q = q.trim().replace(/\s+/g, ' ')
        if (q && q !== this.all[0]) keep(withSearch(this.all, q))
    },
    clear() { keep([]) },
}
