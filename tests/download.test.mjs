// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The way of a dictionary onto the device, with everything that can go wrong on it, against the pretend place that the
// tools use too. Only the storage is made up here: a Map instead of the browser's database.
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'
import { write } from '../tools/dictionary/file.mjs'
import { dictionaries } from '../tools/pretend-dictionaries.mjs'
import { get } from '../web/js/dictionary/browser.js'
import { fileOf, list } from '../web/js/dictionary/list.js'
import { Sha256 } from '../web/js/dictionary/sha256.js'
import { Shelf } from '../web/js/dictionary/shelf.js'

const sha = b => crypto.createHash('sha256').update(b).digest('hex')
const noise = Array.from({ length: 4000 }, (_, i) => ['w' + String(i).padStart(4, '0'), JSON.stringify({ w: 'w' + i, x: crypto.createHash('md5').update(String(i)).digest('hex') })])
const make = async more => (await write({ meta: { lang: 'de', ...more }, words: noise, forms: [], deflate: b => zlib.deflateRawSync(b), block: 4000 })).bytes
const one = await make({ n: 1 }), two = await make({ n: 2 })
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recto-download-'))
fs.writeFileSync(path.join(dir, 'de-1.dictionary'), one)
fs.writeFileSync(path.join(dir, 'de-2.dictionary'), two)
const place = dictionaries(dir); place.state.pause = 10
const server = http.createServer((q, a) => { if (!place.answer(q, a)) { a.writeHead(404); a.end() } })
await new Promise(r => server.listen(0, '127.0.0.1', r))
const at = `http://127.0.0.1:${server.address().port}`
test.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true }) })

const entry = (version, bytes) => ({ version, size: bytes.length, sha256: sha(bytes) }), first = { de: entry(1, one) }
const storage = (kept = new Map(), from = at) => ({
    kept, room: Infinity,
    async have() { return new Map([...this.kept].map(([code, { version, size }]) => [code, { version, size }])) },
    async reader(code) {
        const { blob } = this.kept.get(code)
        return async (a, n) => { if (this.kept.get(code)?.blob !== blob) throw new Error('gone'); return new Uint8Array(await blob.slice(a, a + n).arrayBuffer()) }
    },
    async fetch(code, item, how) {
        const blob = await get(`${from}/recto-dictionaries/${fileOf(code, item.version)}`, item, how)
        if (blob.size > this.room) throw Object.assign(new Error('full'), { kind: 'full' })
        this.kept.set(code, { ...item, blob })
    },
    async remove(code) { this.kept.delete(code) },
})
const begin = (way, from) => { Object.assign(place.state, { way, asked: 0 }); const s = storage(new Map(), from), shelf = new Shelf(s, first); return { s, shelf } }
const quiet = async f => { const { warn } = console; console.warn = () => {}; try { return await f() } finally { console.warn = warn } }
const reads = async (shelf, n = 1) => { const d = await shelf.dictionary('de'); assert.equal(d.meta.n, n); assert.equal(JSON.parse((await d.word('w1234'))[0]).w, 'w1234') }

test('the sum of a file is right however it is cut', () => {
    assert.equal(new Sha256().end(), sha(''))
    for (const n of [1, 55, 56, 63, 64, 65, 119, 120, 1000, 70000]) {
        const b = crypto.randomBytes(n), sum = new Sha256()
        for (let i = 0; i < n;) { const k = 1 + (i * 7 + n) % 200; sum.add(b.subarray(i, i + k)); i += k }
        assert.equal(sum.end(), sha(b), String(n))
    }
})
test('nothing is asked before the reader taps, and the list names a real file', async () => {
    const { shelf } = begin('whole')
    assert.equal(await shelf.dictionary('de'), null)
    assert.equal(place.state.asked, 0)
    assert.deepEqual(shelf.of('de'), { size: one.length, here: undefined, newer: false, part: undefined, wrong: undefined, offered: true })
    for (const [code, { version, size, sha256 }] of Object.entries(list)) {
        assert.match(fileOf(code, version), /^[a-z]{2}(-[a-z]{2})?-\d+\.dictionary$/)
        assert.ok(size < 1e8 && /^[0-9a-f]{64}$/.test(sha256), code)
    }
})
test('complete: it says how far it is, and is read afterwards', async () => {
    const { s, shelf } = begin('slow'), { fetch } = s, parts = [], told = []
    // every step, as it comes: the shelf tells of them only now and then, so how many it tells of depends on the speed
    s.fetch = (code, item, { onpart, ...how }) => fetch.call(s, code, item, { ...how, onpart: p => { onpart(p); parts.push([p, shelf.of(code).part]) } })
    shelf.addEventListener('change', () => told.push(shelf.of('de').part))
    const end = shelf.download('de')
    assert.equal(shelf.download('de'), end) // a second tap doesn't start it again
    await end
    assert.equal(place.state.asked, 1)
    assert.ok(parts.length > 1 && parts.every(([p, known], i) => p === known && (!i || p >= parts[i - 1][0])), parts.join(' '))
    assert.equal(parts.at(-1)[0], 1)
    assert.ok(told[0] === 0 && told[1] > 0 && told.at(-1) === undefined, told.join())
    assert.equal(shelf.of('de').here, 1)
    await reads(shelf)
})
test('cancelled: nothing stays, and it can start again', async () => {
    const { s, shelf } = begin('slow'), end = shelf.download('de')
    while (!shelf.of('de').part) await new Promise(r => setTimeout(r, 5))
    shelf.cancel('de')
    await end
    assert.deepEqual([s.kept.size, shelf.of('de').part, shelf.of('de').wrong, await shelf.dictionary('de')], [0, undefined, undefined, null])
    place.state.way = 'whole'
    await shelf.download('de')
    await reads(shelf)
})
test('cut off, damaged, not there, no internet, full: one word for each, nothing is kept, and the next try works', () => quiet(async () => {
    const empty = http.createServer(() => {}); await new Promise(r => empty.listen(0, '127.0.0.1', r))
    const nobody = `http://127.0.0.1:${empty.address().port}`; await new Promise(r => empty.close(r))
    for (const [way, wrong, from] of [['cut', 'cut'], ['damaged', 'damaged'], ['missing', 'server'], ['whole', 'offline', nobody], ['whole', 'full']]) {
        const { s, shelf } = begin(way, from)
        if (wrong === 'full') s.room = 1000
        await shelf.download('de')
        assert.deepEqual([shelf.of('de').wrong, shelf.of('de').part, s.kept.size, await shelf.dictionary('de')], [wrong, undefined, 0, null], wrong)
        if (from) continue
        place.state.way = 'whole'
        s.room = Infinity
        await shelf.download('de')
        assert.equal(shelf.of('de').wrong, undefined)
        await reads(shelf)
    }
}))
test('a file of another size or a connection that falls silent', async () => {
    const url = `${at}/recto-dictionaries/de-1.dictionary`, kind = k => e => e.kind === k
    place.state.way = 'whole'
    await assert.rejects(get(url, { size: one.length - 10, sha256: sha(one) }), kind('damaged'))
    await assert.rejects(get(url, { size: one.length + 10, sha256: sha(one) }), kind('cut'))
    await assert.rejects(get(url, first.de, { signal: AbortSignal.abort() }), kind('cancelled'))
    place.state.way = 'slow'
    await assert.rejects(get(url, first.de, { still: 5 }), kind('cut'))
})
test('deleted while a book is open: it is offered again, without an error', async () => {
    const { s, shelf } = begin('whole')
    await shelf.download('de')
    await reads(shelf)
    let told = 0
    shelf.addEventListener('change', () => told++)
    await shelf.remove('de')
    assert.ok(told)
    assert.deepEqual([await shelf.dictionary('de'), shelf.of('de').here, shelf.of('de').offered], [null, undefined, true])
    await shelf.download('de')
    await reads(shelf)
    s.kept.clear() // in another window
    assert.equal(await shelf.dictionary('de'), null)
})
test('a newer one: the old one works until it is there, also if that fails', () => quiet(async () => {
    const { s, shelf } = begin('whole')
    await shelf.download('de')
    const later = new Shelf(s, { de: entry(2, two) })
    await later.look()
    assert.deepEqual([later.of('de').here, later.of('de').newer], [1, true])
    await reads(later)
    place.state.way = 'cut'
    const end = later.download('de')
    await reads(later)
    await end
    assert.equal(later.of('de').wrong, 'cut')
    await reads(later)
    place.state.way = 'whole'
    await later.download('de')
    assert.deepEqual([later.of('de').here, later.of('de').newer], [2, false])
    await reads(later, 2)
    // an older Recto leaves a newer one alone
    await shelf.look()
    assert.equal(shelf.of('de').newer, false)
}))

/* The Android app: Dictionaries.java has the files and the download. Here a made-up one stands behind the bridge. */
const calls = [], android = { here: {}, coming: [] }
globalThis.Native = {
    dictionaries: () => JSON.stringify(android.here), dictionariesComing: () => JSON.stringify(android.coming),
    getDictionary: (...a) => calls.push(['get', ...a]), stopDictionary: c => calls.push(['stop', c]), removeDictionary: c => { calls.push(['remove', c]); delete android.here[c] },
}
const { phone } = await import('../web/js/dictionary/phone.js?app') // a copy of its own, for the shelf has loaded it without a bridge
delete globalThis.Native
const bytes = async url => { // what RectoActivity.java answers
    const u = new URL(url, 'http://x'), from = +u.searchParams.get('from'), length = +u.searchParams.get('length')
    if (u.pathname !== '/dictionary/de-1.dictionary' || !android.here.de) return new Response(null, { status: 404 })
    return new Response(one.slice(from, from + length))
}
test('in the Android app: the same, by way of the bridge', () => quiet(async () => {
    const real = globalThis.fetch
    globalThis.fetch = bytes
    try {
        const shelf = new Shelf(phone, first)
        assert.equal(await shelf.dictionary('de'), null)
        let end = shelf.download('de')
        assert.deepEqual(calls.splice(0), [['get', 'de', 1, one.length, sha(one)]])
        phone.tell({ code: 'de', part: .4 })
        assert.equal(shelf.of('de').part, .4)
        shelf.cancel('de')
        assert.deepEqual(calls.splice(0), [['stop', 'de']])
        phone.tell({ code: 'de', kind: 'cancelled' })
        await end
        assert.deepEqual([shelf.of('de').part, shelf.of('de').wrong], [undefined, undefined])
        end = shelf.download('de')
        phone.tell({ code: 'de', kind: 'full' })
        await end
        assert.equal(shelf.of('de').wrong, 'full')
        phone.tell({ code: 'de', kind: 'done' }) // of nobody's: nothing happens
        end = shelf.download('de')
        android.here.de = { version: 1, size: one.length }
        phone.tell({ code: 'de', kind: 'done' })
        await end
        assert.equal(shelf.of('de').here, 1)
        await reads(shelf)
        const open = await shelf.dictionary('de')
        await shelf.remove('de')
        await assert.rejects(open.word('w0001'), e => e.kind === 'missing')
        assert.equal(await shelf.dictionary('de'), null)
    } finally { globalThis.fetch = real }
}))
test('in the Android app: a download from before this page goes on', async () => {
    android.coming = ['de']
    const shelf = new Shelf(phone, first)
    assert.equal(shelf.of('de').part, 0)
    phone.tell({ code: 'de', part: .7 })
    assert.equal(shelf.of('de').part, .7)
    android.here.de = { version: 1, size: one.length }
    phone.tell({ code: 'de', kind: 'done' })
    await shelf.download('de')
    await shelf.look()
    assert.equal(shelf.of('de').here, 1)
})
