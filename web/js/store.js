// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Where books, covers and reading data live.
//   Android app: real files, through the Native bridge
//   Browser:     IndexedDB, falling back to memory in private windows
import { stamp, lookAt, merge, keepGoal, dayOf, noted } from './sync/state.js'

const native = globalThis.Native
export const isApp = !!native

const DEFAULTS = {
    version: 2,
    books: {},          // id -> record
    collections: [],    // { id, name, books: [id], order: [id] }
    order: null,        // ids in the reader's own order, once there is one; see order.js
    lists: null,        // ids of the collections, likewise
    prefs: {
        size: 3, theme: 'original', appearance: 'auto', turn: 'curl', custom: {},
        brightness: null, bothMargins: false, volumeKeys: false, hyphenate: true, keepAwake: true, askedBrightness: false,
        vibration: 'medium', goalNote: false, colour: 'blue', widgetPercent: true, widgetBackground: 'pure',
        topBar: 'phone', readingBar: 'none', batteryPercent: true,
        discover: true, discoverLanguage: 'auto', // the tab, and the language it opens in. Up to 1.5.3 `freeLanguage` was the one used last: no longer read
        freeBooks: null, freeLanguages: null, // null until the reader chooses, see discover.js
        explainIn: {},  // book language -> the dictionary Look Up used last, if there are several: { de: 'de-en' }
        freeHow: false, // the steps for thahabi.org have been shown
        sort: 'recent', sorts: {}, view: 'grid', guideDim: 'medium', lastColor: 'yellow',
    },
    goals: { daily: 5, yearly: 3, on: true },
    log: {},            // yyyy-mm-dd -> seconds read
    current: null,      // the book last read
    open: null,         // the book on screen, reopened by the next launch
}

class Files {
    async read() { return native.read('library.json') || null }
    write(json) { native.write('library.json', json) }
    /** Only the first one: after it Recto has begun a new library. */
    async keepUnreadable(json) { if (!native.read('library-unreadable.json')) native.write('library-unreadable.json', json) }
    // the reader's name and pictures: not synced, and not in the phone's backup
    async readMe() { return native.read('me.json') || null }
    writeMe(json) { native.write('me.json', json) }
    // likewise what was searched for
    async readSearches() { return native.read('searches.json') || null }
    writeSearches(json) { native.write('searches.json', json) }
    // page counts per book and text size: a cache, kept apart from the library
    async readLayout(id) { return JSON.parse(native.read(`layout-${id}.json`) || 'null') }
    writeLayout(id, data) { native.write(`layout-${id}.json`, JSON.stringify(data)) }
    async getBook(id) {
        const r = await fetch(`/book/${id}.epub`)
        return r.ok ? r.blob() : null
    }
    async hasBook(id) {
        const r = await fetch(`/book/${id}.epub`)
        r.body?.cancel().catch(() => {})
        return r.ok
    }
    async putBook(id, blob) {
        // picked in the web view itself: hand it over in slices
        const step = 3 << 20
        for (let at = 0; at < blob.size || at === 0; at += step) {
            const bytes = new Uint8Array(await blob.slice(at, at + step).arrayBuffer())
            native.append(`${id}.epub`, base64(bytes), at === 0)
        }
    }
    async putCover(id, blob) {
        native.putCover(id, base64(new Uint8Array(await blob.arrayBuffer())))
    }
    removeDownload(id) { native.removeDownload(id) }
    coverURL(id, stamp) { return `/cover/${id}.webp?v=${stamp ?? 0}` }
    remove(id) { native.remove(id) }
}

const base64 = bytes => {
    let s = ''
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return btoa(s)
}

class Database {
    #db
    #mem = new Map()
    #urls = new Map()
    #open() {
        return this.#db ??= new Promise((resolve, reject) => {
            const r = indexedDB.open('recto', 1)
            r.onupgradeneeded = () => { for (const s of ['kv', 'books', 'covers']) r.result.createObjectStore(s) }
            r.onsuccess = () => resolve(r.result)
            r.onerror = () => reject(r.error)
        }).catch(e => { console.warn('storage unavailable', e); return null })
    }
    async #run(store, mode, f) {
        const db = await this.#open()
        if (!db) return null
        return new Promise((resolve, reject) => {
            const t = db.transaction(store, mode)
            const r = f(t.objectStore(store))
            t.oncomplete = () => resolve(r.result)
            t.onerror = t.onabort = () => reject(t.error)
        })
    }
    async get(store, key) {
        try {
            const v = await this.#run(store, 'readonly', s => s.get(key))
            return v ?? this.#mem.get(store + key) ?? null
        } catch { return this.#mem.get(store + key) ?? null }
    }
    async put(store, key, value) {
        this.#mem.set(store + key, value)
        try {
            if (await this.#open()) {
                await this.#run(store, 'readwrite', s => s.put(value, key))
                this.#mem.delete(store + key)
            }
        } catch (e) { console.warn(e) }
    }
    async read() {
        navigator.storage?.persist?.().catch(() => {})
        return this.get('kv', 'library')
    }
    write(json) { this.put('kv', 'library', json) }
    async keepUnreadable(json) { if (!await this.get('kv', 'library-unreadable')) await this.put('kv', 'library-unreadable', json) }
    readMe() { return this.get('kv', 'me') }
    writeMe(json) { this.put('kv', 'me', json) }
    readSearches() { return this.get('kv', 'searches') }
    writeSearches(json) { this.put('kv', 'searches', json) }
    readLayout(id) { return this.get('kv', 'layout:' + id) }
    writeLayout(id, data) { this.put('kv', 'layout:' + id, data) }
    getBook(id) { return this.get('books', id) }
    async hasBook(id) { return !!await this.get('books', id) }
    putBook(id, blob) { return this.put('books', id, blob) }
    async putCover(id, blob) {
        const old = this.#urls.get(id)
        if (old) URL.revokeObjectURL(old)
        this.#urls.set(id, URL.createObjectURL(blob))
        await this.put('covers', id, blob)
    }
    getCover(id) { return this.get('covers', id) }
    async removeDownload(id) { await this.#drop([['books', id], ['kv', 'layout:' + id]]) }
    coverURL(id) { return this.#urls.get(id) ?? '' }
    async loadCovers(ids) {
        await Promise.all(ids.map(async id => {
            const blob = await this.get('covers', id)
            if (blob && !this.#urls.has(id)) this.#urls.set(id, URL.createObjectURL(blob))
        }))
    }
    async remove(id) {
        URL.revokeObjectURL(this.#urls.get(id))
        this.#urls.delete(id)
        await this.#drop([['books', id], ['covers', id], ['kv', 'layout:' + id]])
    }
    async #drop(list) {
        for (const [s, key] of list) {
            this.#mem.delete(s + key)
            try { await this.#run(s, 'readwrite', o => o.delete(key)) } catch { /* memory only */ }
        }
    }
}

export const files = isApp ? new Files() : new Database()
export const db = structuredClone(DEFAULTS)
/** Books being added: their files are written before the library knows them. */
export const adding = new Set()

// every change is dated on its way to storage, for combining with other devices
let look = lookAt(db)
export const changes = new EventTarget()
const date = () => {
    const r = stamp(db, look)
    look = r.look
    if (r.changed) changes.dispatchEvent(new Event('change'))
}
/** Takes what another device knows into the library. */
export const combine = file => {
    date()
    const out = merge(db, file)
    look = lookAt(db)
    return out
}
/** For changes that are not the reader's own: nothing is dated. */
export const quietly = f => { date(); f(); look = lookAt(db) }

/** Was there a library when Recto started? If not, this is a new install. */
export let found = false

let timer = 0
export const flush = () => {
    clearTimeout(timer)
    timer = 0
    date()
    files.write(JSON.stringify(db))
    changes.dispatchEvent(new Event('saved'))
}
/** Saves at once, for a page that is about to disappear. */
export const flushLast = () => {
    flush()
    if (isApp) return // written already
    // a browser drops database writes that are still running when the page goes; this one lands
    const { id, pos, progress, opened } = db.books[db.open] ?? {}
    try { if (id) localStorage.setItem('recto-last', JSON.stringify({ id, pos, progress, opened })) } catch { /* private window */ }
}
/** Saves soon; bursts of changes become one write. */
export const save = () => { timer ||= setTimeout(flush, 350) }

export const load = async () => {
    let json
    try {
        json = await files.read()
        if (json) {
            found = true
            const saved = JSON.parse(json)
            Object.assign(db, saved, {
                version: DEFAULTS.version,
                prefs: { ...DEFAULTS.prefs, ...saved.prefs },
                goals: { ...DEFAULTS.goals, ...saved.goals },
            })
            // 1.0 kept a screen brightness of its own here
            if (isApp && saved.version < 2) db.prefs.brightness = null
            keepGoal(db) // from before 1.4, which began to remember the goal of each day
            look = lookAt(db)
        }
    } catch (e) {
        console.warn('library could not be read', e)
        if (json) await files.keepUnreadable(json) // the next save writes over it
    }
    if (!isApp) try {
        const last = JSON.parse(localStorage.getItem('recto-last')), b = db.books[last?.id]
        if (b && noted(b, last)) {
            db.open = b.id
            look = lookAt(db) // it has its date
        }
        localStorage.removeItem('recto-last')
    } catch { /* nothing noted */ }
    await files.loadCovers?.(Object.keys(db.books))
}

export const books = () => Object.values(db.books)
export const today = (d = new Date()) => dayOf(d)
