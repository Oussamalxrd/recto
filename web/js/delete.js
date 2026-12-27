// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Deleting books, one or many. Nobody can take it back, so the order matters.
import { db, files, save, flush } from './store.js'
import { sync } from './sync/sync.js'

/**
 * The records go first: an upload or download that ends from here on sees that the book is gone.
 * They are written before the first file goes, so nothing is listed without its file if Recto is closed meanwhile.
 */
export const deleteBooks = async list => {
    list = list.filter(b => db.books[b.id] === b)
    const ids = new Set(list.map(b => b.id))
    for (const b of list) {
        delete db.books[b.id]
        sync.forget(b)
    }
    for (const c of db.collections) if (c.books.some(x => ids.has(x))) c.books = c.books.filter(x => !ids.has(x))
    if (ids.has(db.current)) db.current = null
    save()
    flush()
    // one that cannot be removed must not keep the others; added again meanwhile, a book keeps its files
    for (const id of ids) if (!db.books[id]) try { await files.remove(id) } catch (e) { console.warn('file not removed', e) }
}
