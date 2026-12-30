// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// A library that can't be read: Recto starts with an empty one, and what was there is kept beside it instead of written over.
import test from 'node:test'
import assert from 'node:assert/strict'

const files = { 'library.json': '{"version":2,"books":{"a":{"id":"a"' }
globalThis.Native = { read: name => files[name] ?? '', write: (name, text) => { files[name] = text } }
const { load, flush, db } = await import('../web/js/store.js')

test('a damaged library is kept, and only the first one', async t => {
    t.mock.method(console, 'warn', () => {})
    const damaged = files['library.json']
    await load()
    flush()
    assert.deepEqual(JSON.parse(files['library.json']).books, {})
    assert.equal(files['library-unreadable.json'], damaged)
    files['library.json'] = '{'
    await load()
    assert.equal(files['library-unreadable.json'], damaged)
})

test('one that can be read leaves no copy', async () => {
    delete files['library-unreadable.json']
    files['library.json'] = JSON.stringify({ version: 2, books: { a: { id: 'a', title: 'T', bookmarks: [], highlights: [] } } })
    await load()
    assert.equal(db.books.a.title, 'T')
    assert.ok(!('library-unreadable.json' in files))
})
