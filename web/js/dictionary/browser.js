// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Where the browser version has its dictionaries: in a database of their own beside the library's, each as a Blob, which
// stays on the disk and is read in slices. They come from the server Recto itself comes from. If the browser can't store
// one there is none: 29 MB are not kept in memory instead.
import { fileOf } from './list.js'
import { Sha256 } from './sha256.js'

const STILL = 30000 // ms without a byte: the connection is gone
const PIECE = 1 << 20
const BREATH = 12 // ms of work after which the page gets its turn
const breathe = () => new Promise(r => { // a timer would wait 4 ms and more each time
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => { port1.close(); r() }
    port2.postMessage(0)
})
/** kind: what went wrong, see WRONG in dictionaries.js. */
export const fault = (kind, cause) => Object.assign(new Error('dictionary: ' + kind, { cause }), { kind })

/** The file at an address, if it is the right one. It is never in memory as a whole: the browser puts large Blobs on the disk. */
export const get = async (url, { size, sha256 }, { signal, onpart, still = STILL } = {}) => {
    const stop = new AbortController(), given = () => stop.abort()
    signal?.addEventListener('abort', given)
    if (signal?.aborted) given()
    let timer = 0
    const alive = () => { clearTimeout(timer); timer = setTimeout(given, still) }
    try {
        alive()
        const r = await fetch(url, { signal: stop.signal, cache: 'no-store' }).catch(e => { throw fault('offline', e) })
        if (!r.ok) throw fault('server', new Error(r.status))
        const sum = new Sha256(), blobs = [], from = r.body.getReader()
        let at = 0, piece = [], n = 0, since = performance.now()
        for (;;) {
            const { done, value } = await from.read().catch(e => { throw fault('cut', e) })
            if (done) break
            alive()
            at += value.length
            if (at > size) throw fault('damaged')
            for (let i = 0; i < value.length; i += 1 << 16) {
                sum.add(value.subarray(i, i + (1 << 16)))
                if (performance.now() - since > BREATH) { await breathe(); since = performance.now() }
            }
            piece.push(value)
            if ((n += value.length) >= PIECE) { blobs.push(new Blob(piece)); piece = []; n = 0 }
            onpart?.(at / size)
        }
        if (at < size) throw fault('cut')
        if (sum.end() !== sha256) throw fault('damaged')
        return new Blob([...blobs, ...piece])
    } catch (e) {
        stop.abort() // nothing more of it is wanted
        throw signal?.aborted ? fault('cancelled') : e
    } finally {
        clearTimeout(timer)
        signal?.removeEventListener('abort', given)
    }
}

let base
const run = async (mode, f) => {
    base ??= new Promise((resolve, reject) => {
        const r = indexedDB.open('recto-dictionaries', 1)
        r.onupgradeneeded = () => r.result.createObjectStore('files')
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
    }).catch(e => { base = null; throw e })
    const db = await base
    return new Promise((resolve, reject) => {
        const t = db.transaction('files', mode), r = f(t.objectStore('files'))
        t.oncomplete = () => resolve(r.result)
        t.onerror = t.onabort = () => reject(t.error ?? r.error)
    })
}

export const browser = {
    /** Every dictionary there is: its language, version and size. */
    async have() {
        try { return new Map((await run('readonly', s => s.getAll())).map(({ code, version, size }) => [code, { version, size }])) }
        catch (e) { console.warn('no storage for dictionaries', e); return new Map() }
    },
    async reader(code) {
        const file = await run('readonly', s => s.get(code))
        if (!file) throw fault('missing')
        return async (from, length) => new Uint8Array(await file.blob.slice(from, from + length).arrayBuffer())
    },
    /** It takes the place of an older one only when all of it is there. */
    async fetch(code, item, { signal, onpart }) {
        const { version, size } = item, room = await navigator.storage?.estimate?.().catch(() => null)
        if (room && room.quota - room.usage < size) throw fault('full')
        const blob = await get(new URL('/recto-dictionaries/' + fileOf(code, version), location.origin), item, { signal, onpart })
        try { await run('readwrite', s => s.put({ code, version, size, blob }, code)) }
        catch (e) { throw fault(/quota/i.test(e?.name) ? 'full' : 'place', e) }
    },
    remove: code => run('readwrite', s => s.delete(code)),
}
