// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The place in a book is never lost: not to an older one with a newer date, and not to where the text only passes by.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as state from '../web/js/sync/state.js'

const NOW = Date.now(), HOUR = 3600e3
const book = (s, o, t) => ({ id: '1', title: 'T', author: 'A', added: NOW - 99 * HOUR, opened: t, pos: { s, o }, progress: s / 10, size: 9, bookmarks: [], highlights: [], t: { x: NOW - 99 * HOUR, p: t, s: 0, d: 0 } })
const library = (device, b) => ({ version: 2, device, books: { 1: b }, collections: [], goals: { daily: 5, yearly: 3, on: true }, log: {}, prefs: {} })
const fileOf = (device, b) => JSON.parse(JSON.stringify(state.write(library(device, b), device)))

test('a browser that was closed too quickly remembers the last page with the time it was read, not the time it starts again', async t => {
    const notes = new Map()
    globalThis.localStorage = { getItem: k => notes.get(k) ?? null, setItem: (k, v) => notes.set(k, v), removeItem: k => notes.delete(k) }
    t.mock.method(console, 'warn', () => {}) // no database here
    const { db, load, flush, combine, files } = await import('../web/js/store.js')
    const start = async noted => {
        await files.put('kv', 'library', JSON.stringify(library('browser', book(2, 0, NOW - 9 * HOUR))))
        // what 1.4 leaves behind
        localStorage.setItem('recto-last', JSON.stringify({ id: '1', pos: { s: 3, o: 40 }, progress: .3, opened: noted }))
        await load()
        flush()
    }
    await start(NOW - 8 * HOUR)
    assert.deepEqual([db.books[1].pos.s, db.books[1].t.p], [3, NOW - 8 * HOUR])
    combine(fileOf('phone', book(7, 100, NOW - 2 * HOUR))) // read on since then, on a phone with 1.4
    assert.deepEqual(db.books[1].pos, { s: 7, o: 100 })
    await start(NOW - HOUR)
    combine(fileOf('phone', book(7, 100, NOW - 2 * HOUR))) // here it is the browser that knows better
    assert.deepEqual([db.books[1].pos.s, db.books[1].t.p], [3, NOW - HOUR])
})

test('a place from another device stays until the page has gone there, unless the reader turns a page', () => {
    const b = book(2, 50, NOW - 5 * HOUR), seen = { was: state.spot(b), here: '2:50' }
    assert.equal(state.overtaken(b, seen, '2:50'), false) // nothing has come
    state.merge({ ...library('here', b), books: { 1: b } }, fileOf('old phone', book(4, 10, NOW - HOUR)))
    assert.equal(b.pos.s, 4)
    assert.equal(state.overtaken(b, seen, '2:50'), true) // the page on the screen is the old one
    assert.equal(state.overtaken(b, seen, '2:900'), false) // turned: that is where the reader is now
    assert.equal(state.overtaken(b, null, '1:0'), true) // the book is only just opening
})

test('Scroll goes to the place it is told, whatever else it is told, and says while it is on its way', async () => {
    const { Flow } = await import('../web/js/engine/flow.js')
    const el = () => ({ style: {}, append() {}, addEventListener() {} })
    globalThis.document = { createElement: el }
    const flow = new Flow({ ...el(), scrollTop: 0, clientHeight: 800, scrollHeight: 40000 }, { sections: [0, 1, 2, 3].map(index => ({ index, linear: true })) })
    flow.m = { top: 90, bottom: 60, ph: 650, W: 400, mx: 30 }
    for (let i = 0; i < 4; i++) flow.views.set(i, { index: i, placed: true, ready: true, pages: 15, height: 10000, length: 10000, slot: { offsetTop: i * 10000 }, yOfOffset: o => o, caretAt: (x, y) => Math.round(y) })
    const way = flow.goTo({ s: 3, o: 1952 }, { fade: false }) // as reader.js opens a book
    assert.equal(flow.away, true) // here the screen still shows the first chapter
    await way
    assert.deepEqual([flow.loc.s, flow.away], [3, false])
    assert.ok(Math.abs(flow.loc.o - 1952) < 12, `at ${flow.loc.o}`)
    delete globalThis.document
})
