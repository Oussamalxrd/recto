// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The lists of free books: a wrong number or a book that is in them twice would only show on the phone. And
// volumes that become one book.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { LISTS } from '../web/js/freelist.js'
import { CATALOGUE, LANGUAGES, SOURCES, linkOf, wareOf, wareBySign, signOf, ownedIn, fold } from '../web/js/shelf.js'
import { list } from '../web/js/dictionary/list.js'
import { join } from '../web/js/epub/join.js'
import { Zip } from '../web/js/epub/zip.js'

const all = Object.values(CATALOGUE).flat().flatMap(r => r.books)
const once = list => assert.deepEqual(list.filter((x, i) => list.indexOf(x) !== i), [])

test('every free book', () => {
    assert.deepEqual(Object.keys(CATALOGUE).sort(), Object.keys(LANGUAGES).sort())
    once(all.map(b => b.key))
    once(all.map(signOf))
    once(all.map(b => b.lang + '|' + fold(b.title) + '|' + fold(b.author)))
    const known = new Set(['key', 'title', 'author', 'volumes', 'ratio', 'tint', 'cover', 'art'])
    for (const b of Object.values(LISTS).flat().flatMap(r => r.books)) for (const k of Object.keys(b)) assert.ok(known.has(k), `${b.key}: ${k}`) // nothing else goes into the app
    for (const b of all) {
        assert.match(b.key, { pg: /^pg[1-9]\d{0,5}$/, se: /^se-[a-z0-9_-]+(\.[a-z0-9_-]+){1,3}$/, hi: /^hi\d{8}$/ }[b.from], b.key) // as the Java classes want it
        assert.ok(b.title.trim() === b.title && b.title && typeof b.author === 'string' && SOURCES[b.from] && LANGUAGES[b.lang], b.key)
        assert.equal(b.from === 'hi', b.lang === 'ar', b.key)
        if (b.from === 'se') assert.equal(b.lang, 'en')
        assert.equal(wareOf(b.key), b)
        assert.equal(wareBySign(signOf(b)), b)
        assert.match(linkOf(b.key), /^https:\/\/(www\.gutenberg\.org|standardebooks\.org|www\.safahat\.org)\/[a-z0-9/_-]+$/)
        if (b.cover) { assert.equal(b.from, 'pg'); assert.match(b.cover, /^[A-Za-z0-9_-]{1,60}\.jpg$/, b.key) } // as Gutenberg.java wants it
        if (b.art) { assert.equal(b.art, 'se'); assert.ok(b.from === 'pg' && b.inside, b.key) }
    }
    for (const [lang, rows] of Object.entries(CATALOGUE)) {
        once(rows.map(r => r.id))
        assert.ok(rows.length > 1 && rows.every(r => r.books.length > 1), lang)
    }
})

test('the languages always stand in one order, for the books and for the dictionaries', () => {
    assert.deepEqual(Object.keys(LANGUAGES), ['en', 'ar', 'fr', 'de', 'es'])
    assert.deepEqual(Object.keys(list), Object.keys(LANGUAGES))
})

test('100 to 200 of each source', () => {
    for (const from of Object.keys(SOURCES)) {
        const n = all.filter(b => b.from === from).length
        assert.ok(n >= 100 && n <= 200, `${from}: ${n}`)
    }
})

test('a book in one language is not the same book in another', () => {
    const pairs = Object.values(all.reduce((o, b) => { (o[fold(b.title) + '|' + fold(b.author)] ??= []).push(b); return o }, {})).filter(l => l.length > 1)
    assert.ok(pairs.length >= 3)
    for (const [a, b] of pairs) for (const [mine, other] of [[a, b], [b, a]]) {
        const book = { title: mine.title, author: mine.author, lang: mine.lang }
        for (const owned of [ownedIn([{ ...book, free: signOf(mine) }]), ownedIn([{ ...book, lang: mine.lang + '-XX' }])]) assert.ok(owned(mine) && !owned(other), mine.key)
        const nameless = ownedIn([{ ...book, lang: undefined }]) // a file of the reader's own that doesn't say its language
        assert.ok(nameless(mine) && nameless(other))
        assert.ok(ownedIn([{ ...book, title: 'Another title', free: signOf(mine) }])(mine))
    }
})

test('a work in volumes is one book', () => {
    const works = all.filter(b => b.volumes)
    assert.ok(works.some(b => b.title === 'ألف ليلة وليلة'))
    for (const b of works) {
        assert.ok(b.volumes.length > 1 && b.volumes.every(([, name]) => name), b.key)
        assert.deepEqual(b.parts, b.volumes.map(([key]) => key))
        once(b.parts)
        for (const key of b.parts) assert.equal(key.slice(0, 2), b.from)
        assert.ok(signOf(b).endsWith('+')) // or it would be taken for its first volume
    }
})

test('the small covers in the app: one for each book that says so, and no others', () => {
    const files = fs.readdirSync(new URL('../web/img/shelf', import.meta.url)).sort()
    assert.deepEqual(files, all.filter(b => b.inside).map(b => b.key + '.webp').sort())
    for (const b of all) {
        assert.equal(b.inside || !!b.cover, /^#[0-9a-f]{6}$/.test(b.tint ?? ''), b.key)
        assert.ok(!(b.inside && b.asks), b.key) // no server is asked for what is in the app
        assert.equal(b.asks, b.from === 'hi' || !!b.cover, b.key)
        assert.equal(b.real, b.inside || b.asks, b.key) // for the rest Recto draws one
        if (b.from !== 'pg') assert.equal(b.inside, b.from === 'se', b.key) // all of Standard Ebooks', and Hindawi's from its own server only
    }
    assert.ok(wareOf('pg1342').art) // a book of Project Gutenberg that Standard Ebooks has too
})

test('volumes become one book, the same one every time', async () => {
    const one = new Blob([fs.readFileSync(new URL('../web/sample.epub', import.meta.url))]), volumes = [{ blob: one, name: 'Tome I' }, { blob: one, name: 'Tome II & <III>' }]
    const book = await join(volumes, 'Works & Days'), zip = await Zip.open(book), before = await Zip.open(one)
    assert.ok(Buffer.from(await book.arrayBuffer()).equals(Buffer.from(await (await join(volumes, 'Works & Days')).arrayBuffer())))
    const opf = await zip.text('book.opf'), contents = await zip.text('contents.xhtml'), ids = [...opf.matchAll(/<item\s[^>]*?\bid="([^"]+)"/g)].map(m => m[1])
    assert.match(opf, /<dc:title>Works &#38; Days<\/dc:title>/)
    // every prefix is explained, wherever the file did it: the starter book does it in <metadata>, others in <package>
    for (const [, p] of opf.matchAll(/<\/?([\w-]+):/g)) assert.match(opf, new RegExp(`<(?:package|metadata)[^>]*\\sxmlns:${p}=`))
    assert.equal(opf.match(/<dc:title/g).length, 1)
    assert.equal(opf.match(/cover-image/g).length, 1)
    once(ids)
    const spine = [...opf.matchAll(/idref="([^"]+)"/g)].map(m => m[1])
    assert.ok(spine.length > 100 && spine.every(i => ids.includes(i)) && spine[0].startsWith('v1-') && spine.at(-1).startsWith('v2-'))
    for (const [, href] of opf.matchAll(/<item\s[^>]*?href="([^"]+)"/g)) assert.ok(zip.has(href), href)
    for (const [, href] of contents.matchAll(/href="([^"#]+)/g)) assert.ok(zip.has(href), href)
    assert.match(contents, /Tome II &#38; &#60;III&#62;<\/a><ol/)
    // every file of a volume is there as it was
    for (const n of before.names.filter(n => !/^(mimetype|META-INF)|\.(opf|ncx)$/.test(n))) for (const v of ['v1/', 'v2/'])
        assert.ok(Buffer.from(await (await zip.blob(v + n)).arrayBuffer()).equals(Buffer.from(await (await before.blob(n)).arrayBuffer())), v + n)
    await assert.rejects(join([{ blob: new Blob(['no book']), name: '' }], 'x'))
})
