// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The sync run against a pretend Google Drive. node --test tests/*.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

// the importer needs a page to draw on; here it only says that a book has arrived
registerHooks({ resolve: (name, context, next) => name.endsWith('/importer.js')
    ? { url: 'data:text/javascript,export const arrived = id => globalThis.arrived(id), renewCovers = async () => false', shortCircuit: true } : next(name, context) })
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: () => JSON.stringify({ token: 'x', until: Date.now() + 3600e3 }), setItem() {} } })

const HOST = 'https://www.googleapis.com'
let photo = 'https://lh3.googleusercontent.com/a/1=s64'
let cloud, uploading, downloading // these run with the kind of a file while it is on its way
const put = meta => { const id = 'drive' + (cloud.size + 1); cloud.set(id, { id, trashed: false, ...meta }); return id }
globalThis.fetch = async (address, { method, body }) => {
    const url = new URL(address), path = url.pathname, answer = (o, headers) => new Response(JSON.stringify(o), { headers })
    if (url.searchParams.get('alt') === 'media') {
        const { kind } = cloud.get(path.split('/').pop()).appProperties
        await downloading?.(kind)
        return new Response(kind)
    }
    if (path === '/drive/v3/about') return answer({ user: { displayName: 'A', emailAddress: 'a@example.com', photoLink: photo } })
    if (method === 'GET') {
        const q = url.searchParams.get('q')
        const kinds = q.includes('mimeType=') ? ['root', 'data'] : ['state', 'book', 'cover'].filter(k => q.includes(`value='${k}'`))
        return answer({ files: [...cloud.values()].filter(f => !f.trashed && kinds.includes(f.appProperties.kind)) })
    }
    if (method === 'PUT') {
        const meta = JSON.parse(url.searchParams.get('meta'))
        await uploading?.(meta.appProperties.kind)
        return answer({ id: put(meta) })
    }
    if (method === 'PATCH') {
        const f = cloud.get(path.split('/').pop())
        if (!path.startsWith('/upload/')) Object.assign(f, JSON.parse(body))
        return answer({ id: f.id })
    }
    const type = url.searchParams.get('uploadType')
    if (type === 'resumable') return answer({}, { Location: `${HOST}/put?${new URLSearchParams({ meta: body })}` })
    return answer({ id: put(type === 'multipart' ? JSON.parse(body.split('\r\n')[3]) : JSON.parse(body)) })
}

const { db, files, adding, flush } = await import('../web/js/store.js')
const { sync } = await import('../web/js/sync/sync.js')
const { deleteBooks } = await import('../web/js/delete.js')
const { me } = await import('../web/js/me.js')
const { drive } = await import('../web/js/sync/drive.js')
drive.signOut = () => {} // the key is for the next test too
sync.app = { refresh() {}, reader: { book: null }, async removed() {} }

const add = async id => {
    await files.putBook(id, new Blob(['book']))
    await files.putCover(id, new Blob(['cover']))
    db.books[id] = { id, title: 'T', author: 'A', added: Date.now(), opened: 0, progress: 0, size: 4, cover: 1, bookmarks: [], highlights: [] }
}
const remove = id => deleteBooks([db.books[id]].filter(Boolean))
const start = async () => {
    cloud = new Map()
    uploading = downloading = null
    globalThis.arrived = async id => { delete db.books[id].cloud }
    db.books = {}
    db.device = 'a'
    db.sync = { email: 'a@example.com', name: '', seen: {}, sent: [], done: null, own: null, trash: [], last: 0 }
    await add('1')
    flush()
}
const inDrive = () => [...cloud.values()].filter(f => !f.trashed && ['book', 'cover'].includes(f.appProperties.kind)).map(f => f.appProperties.kind).sort()
const sent = () => [...cloud.values()].filter(f => ['book', 'cover'].includes(f.appProperties.kind)).map(f => f.appProperties.kind)

test('a book that stays keeps its files in Drive', async () => {
    await start()
    await sync.now(); await sync.now()
    assert.deepEqual(inDrive(), ['book', 'cover'])
    assert.equal(cloud.get(db.books[1].f.e).appProperties.kind, 'book')
    assert.equal(cloud.get(db.books[1].f.c).appProperties.kind, 'cover')
})
test('a book deleted while its EPUB uploads leaves nothing in Drive', async () => {
    await start()
    uploading = async kind => { if (kind === 'book') await remove('1') }
    await sync.now()
    assert.deepEqual(sent(), ['cover', 'book'])
    assert.equal(db.sync.trash.length, 2)
    await sync.now()
    assert.deepEqual(inDrive(), [])
    assert.deepEqual(db.sync.trash, [])
})
test('a book deleted while its cover uploads does not send its EPUB', async () => {
    await start()
    uploading = () => remove('1')
    await sync.now(); await sync.now()
    assert.deepEqual(sent(), ['cover'])
    assert.deepEqual(inDrive(), [])
})
test('the cover goes too when the connection drops after the book was deleted', async () => {
    await start()
    uploading = async kind => { if (kind === 'book') { await remove('1'); throw new Error('no network') } }
    await sync.now()
    assert.equal(sync.state, 'offline')
    uploading = null
    await sync.now()
    assert.deepEqual(sent(), ['cover'])
    assert.deepEqual(inDrive(), [])
})
test('a book deleted and added again during the upload keeps the files that arrived', async () => {
    await start()
    uploading = async kind => { if (kind === 'book') { await remove('1'); await add('1') } }
    await sync.now()
    uploading = null
    await sync.now()
    assert.deepEqual(sent(), ['cover', 'book'])
    assert.deepEqual(inDrive(), ['book', 'cover'])
    assert.equal(cloud.get(db.books[1].f.e).trashed, false)
})

// a book from another device: its files are in Drive, not here
const startElsewhere = async () => {
    await start()
    await files.remove('1')
    const f = kind => put({ appProperties: { kind, book: '1' } })
    Object.assign(db.books[1], { cloud: true, cover: 0, f: { c: f('cover'), e: f('book'), u: 1 } })
    flush()
}
const here = async () => [await files.hasBook('1') && 'book', await files.getCover('1') && 'cover'].filter(Boolean)

test('a book that stays keeps its download', async () => {
    await startElsewhere()
    await sync.now()
    assert.deepEqual(await here(), ['book', 'cover'])
    assert.equal(db.books[1].cloud, undefined)
})
test('a book deleted while it downloads leaves no file on the device', async () => {
    await startElsewhere()
    downloading = async kind => { if (kind === 'book') await remove('1') }
    await sync.now()
    assert.deepEqual(await here(), [])
    assert.equal(sync.state, 'idle')
})
test('a book deleted while its cover downloads leaves no file on the device', async () => {
    await startElsewhere()
    downloading = () => remove('1')
    await sync.now()
    assert.deepEqual(await here(), [])
})
test('a book deleted while its download is being checked leaves no file on the device', async () => {
    await startElsewhere()
    globalThis.arrived = async id => { await remove(id); await files.putCover(id, new Blob(['cover'])); throw new Error('no record') }
    await sync.now()
    assert.deepEqual(await here(), [])
})
test('a book deleted and added again while it downloads keeps its files', async () => {
    await startElsewhere()
    downloading = async kind => { if (kind === 'book') { await remove('1'); await add('1') } }
    await sync.now()
    assert.deepEqual(await here(), ['book', 'cover'])
    assert.ok(db.books[1])
})
test('a book that is just being added again keeps its files, though the library does not know it yet', async () => {
    await startElsewhere()
    downloading = async kind => {
        if (kind !== 'book') return
        await remove('1')
        adding.add('1')
        await add('1')
        delete db.books[1]
    }
    await sync.now()
    adding.delete('1')
    assert.deepEqual(await here(), ['book', 'cover'])
})

const TWENTY = Array.from({ length: 20 }, (_, i) => String(i + 1))
const left = async () => (await Promise.all(TWENTY.map(async id => await files.hasBook(id) || await files.getCover(id)))).filter(Boolean).length
test('twenty books deleted at once while some upload leave nothing in Drive or here; the others stay', async () => {
    await start()
    for (const id of TWENTY) await add(id)
    await add('stays')
    db.collections = [{ id: 'c1', name: 'X', books: ['3', 'stays', '7'] }]
    flush()
    let n = 0
    uploading = async () => { if (++n === 9) await deleteBooks(TWENTY.map(id => db.books[id])) }
    await sync.now()
    assert.ok(n > 9 && sent().length > 4)
    uploading = null
    await sync.now(); await sync.now()
    assert.deepEqual(Object.keys(db.books), ['stays'])
    assert.deepEqual(db.collections[0].books, ['stays'])
    assert.deepEqual([inDrive(), await left(), db.sync.trash], [['book', 'cover'], 0, []])
    assert.ok(await files.hasBook('stays'))
    db.collections = []
})
test('twenty books deleted at once while they download leave no file on the device', async () => {
    await start()
    db.books = {}
    for (const id of TWENTY) {
        await add(id)
        await files.remove(id)
        const f = kind => put({ appProperties: { kind, book: id } })
        Object.assign(db.books[id], { cloud: true, cover: 0, f: { c: f('cover'), e: f('book'), u: 1 } })
    }
    flush()
    let n = 0
    downloading = async () => { if (++n === 7) await deleteBooks(Object.values(db.books)) }
    await sync.now(); await sync.now()
    assert.deepEqual([Object.keys(db.books), await left(), inDrive()], [[], 0, []])
})
test('books deleted without a connection leave Drive when it is back', async () => {
    await start()
    for (const id of TWENTY.slice(0, 5)) await add(id)
    flush()
    await sync.now(); await sync.now()
    assert.equal(inDrive().length, 10)
    const { fetch } = globalThis
    globalThis.fetch = async () => { throw new TypeError('no network') }
    await deleteBooks(TWENTY.slice(0, 4).map(id => db.books[id]))
    await sync.now()
    assert.deepEqual([sync.state, db.sync.trash.length, inDrive().length], ['offline', 8, 10])
    globalThis.fetch = fetch
    await sync.now()
    assert.deepEqual([inDrive(), db.sync.trash], [['book', 'cover'], []])
})
test('closed in the middle of deleting: what was written lists no book without its file, and Drive is still told', async () => {
    await start()
    for (const id of TWENTY.slice(0, 5)) await add(id)
    flush()
    await sync.now(); await sync.now()
    const { write, remove } = files, seen = []
    let written
    files.write = json => { written = JSON.parse(json); return write.call(files, json) }
    files.remove = id => { seen.push([id, Object.keys(written.books), written.sync.trash.length]); if (id === '2') throw new Error('in use'); return remove.call(files, id) }
    try { await deleteBooks(['1', '2', '3'].map(id => db.books[id])) } finally { delete files.write; delete files.remove }
    assert.deepEqual(seen, ['1', '2', '3'].map(id => [id, ['4', '5'], 6]))
})

/** Sync doesn't wait for the photo. */
const settled = () => new Promise(r => setTimeout(r, 20))
test('who is signed in already gets the photo with the next run, and it is looked for once a day', async () => {
    await start()
    me.forgetGoogle()
    const links = []
    sync.app.photo = async (link, still) => { links.push(link); if (still()) me.set({ google: 'data:x', link }) }
    await sync.now(); await settled()
    await sync.now(); await settled()
    assert.deepEqual(links, [photo])
    assert.equal(me.google, 'data:x')
    me.set({ asked: Date.now() - 2 * 86400e3 })
    await sync.now(); await settled()
    assert.equal(links.length, 2)
})
test('signing out deletes the photo of the account and leaves the own picture and name', async () => {
    await start()
    me.set({ name: 'Me', own: 'data:own', google: 'data:x', asked: Date.now() })
    await sync.signOut()
    const kept = JSON.parse(await files.readMe())
    assert.deepEqual([kept.name, kept.own, kept.google, kept.asked], ['Me', 'data:own', null, 0])
    assert.deepEqual(me.pictures, ['data:own'])
})
test('a photo that arrives after signing out is not kept', async () => {
    await start()
    me.set({ name: '', own: null, google: null, asked: 0 })
    let go
    sync.app.photo = async (link, still) => { await new Promise(r => { go = r }); if (still()) me.set({ google: 'data:late' }) }
    await sync.now(); await settled()
    await sync.signOut()
    go(); await settled()
    assert.equal(JSON.parse(await files.readMe()).google, null)
    assert.equal(me.asked, 0)
})
test('no connection to the photo does not stop the sync, and it is tried again', async () => {
    await start()
    me.forgetGoogle()
    sync.app.photo = async () => { throw Object.assign(new Error(), { kind: 'offline' }) }
    await sync.now(); await settled()
    assert.equal(sync.state, 'idle')
    assert.equal(me.asked, 0)
    delete sync.app.photo
})
test('the first letter of the name', () => {
    db.sync = null
    for (const [name, letter] of [['oussama', 'O'], [' \u0623\u0633\u0627\u0645\u0629', '\u0623'], ['\u00dfen', '\u00df'], ['\u201cAda', 'A'], ['42', '4'], ['', '']]) {
        me.set({ name })
        assert.equal(me.letter, letter)
    }
})
