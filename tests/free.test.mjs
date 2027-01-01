// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The lists of free books: a wrong number or a book that is in them twice would only show on the phone. And
// volumes that become one book.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { LISTS } from '../web/js/freelist.js'
import { CATALOGUE, LANGUAGES, SOURCES, linkOf, wareOf, wareBySign, signOf, ownedIn, isFor, fold, rowsOfDay, openingLanguage } from '../web/js/shelf.js'
import { KINDS, MEDALLION, setWords, halfBetween } from '../web/js/heritage.js'
import { PAINTINGS } from '../web/js/paintings.js'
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
    const known = new Set(['key', 'title', 'author', 'volumes', 'ratio', 'tint', 'cover', 'art', 'plain', 'kind'])
    for (const b of Object.values(LISTS).flat().flatMap(r => r.books)) for (const k of Object.keys(b)) assert.ok(known.has(k), `${b.key}: ${k}`) // nothing else goes into the app
    for (const b of all) {
        assert.match(b.key, { pg: /^pg[1-9]\d{0,5}$/, se: /^se-[a-z0-9_-]+(\.[a-z0-9_-]+){1,3}$/, hi: /^hi\d{8}$/, th: /^th[1-9]\d{0,5}$/ }[b.from], b.key) // as the Java classes want it
        assert.ok(b.title.trim() === b.title && b.title && typeof b.author === 'string' && SOURCES[b.from] && LANGUAGES[b.lang], b.key)
        assert.equal(b.from === 'hi' || b.from === 'th', b.lang === 'ar', b.key)
        if (b.from === 'se') assert.equal(b.lang, 'en')
        assert.equal(wareOf(b.key), b)
        assert.equal(wareBySign(signOf(b)), b)
        assert.match(linkOf(b.key), /^https:\/\/(www\.gutenberg\.org|standardebooks\.org|www\.safahat\.org|thahabi\.org)\/[a-z0-9/_-]+$/)
        if (b.cover) assert.match(b.cover, { pg: /^[A-Za-z0-9_-]{1,60}\.jpg$/, se: /^[0-9a-f]{40}$/ }[b.from], b.key) // as Gutenberg.java and StandardEbooks.java want it
        if (b.art) assert.ok(b.inside && (b.art === 'painting' || b.art === 'se' && b.from === 'pg'), b.key)
        if (b.plain) assert.ok(b.from === 'hi' && !b.asks && !b.real, b.key)
        assert.equal(Object.hasOwn(KINDS, b.kind ?? ''), b.from === 'th', b.key)
    }
    for (const [lang, rows] of Object.entries(CATALOGUE)) {
        once(rows.map(r => r.id))
        assert.ok(rows.length > 1 && rows.every(r => r.books.length > 1), lang)
    }
})

test('the languages always stand in one order, for the books and for the dictionaries', () => {
    assert.deepEqual(Object.keys(LANGUAGES), ['en', 'ar', 'fr', 'de', 'es'])
    const own = Object.keys(list).filter(id => !id.includes('-')), pairs = Object.keys(list).filter(id => id.includes('-')), all = Object.keys(LANGUAGES)
    assert.deepEqual(own, all)
    assert.deepEqual(pairs, all.flatMap(a => all.map(b => `${a}-${b}`)).filter(id => pairs.includes(id)))
})

test('100 books of each source, and more', () => {
    for (const from of Object.keys(SOURCES)) assert.ok(all.filter(b => b.from === from).length >= 100, from)
})

test('the books of thahabi.org stand in one row, the fifth of Arabic, and nothing else in it', () => {
    for (const [lang, rows] of Object.entries(CATALOGUE)) for (const r of rows) {
        assert.equal(!!r.alone, lang === 'ar' && r === rows[4], r.name)
        for (const b of r.books) assert.equal(b.from === 'th', !!r.alone, b.key)
    }
    assert.deepEqual(CATALOGUE.ar.slice(4, 7).map(r => r.name), ['Classical Heritage', 'Islam and Its Heroes', 'Islamic Thought'])
    const b = wareOf('th1107')
    for (const [title, is] of [[b.title, true], ['رِياضُ الصّالحين من كلام سيد المرسلين', true], ['صيد الخاطر', false], ['كتاب الأذكار', false], ['book-1107', true], [undefined, true]]) assert.equal(isFor(b, title), is, title)
    assert.ok(isFor(wareOf('pg1342'), 'قصة'))
    // every one is known by its own title, and by the longer one it has on that site
    for (const b of all) if (b.from === 'th') assert.ok(isFor(b, b.title), b.key)
    for (const [key, title, is] of [['th22272', 'الأم للشافعي ط -أخرى', true], ['th22272', 'الرسالة للشافعي', false], ['th2574', 'تفسير القرطبي', true], ['th3494', 'موطأ مالك ت الأعظمي', true],
        ['th9570', 'متن الشاطبية = حرز الأماني - الكتاب النفيس', true], ['th8533', 'شرح ألفية ابن مالك للشاطبي = المقاصد الشافية', true],
        ['th3080', 'تفسير الزمخشري = الكشاف عن حقائق غوامض التنزيل', true], ['th2991', 'الكتاب لسيبويه', true], ['th22521', 'الشفاء المنطق', true], ['th6034', 'شرح الطحاوية ت الأرناؤوط', true], ['th3264', 'شرح السنة للبربهاري', false]]) assert.equal(isFor(wareOf(key), title), is, title)
})

test('Classical Heritage begins with well-known books of all kinds, and the same subject is always the same kind', () => {
    const { books } = CATALOGUE.ar.find(r => r.alone), kinds = books.map(b => b.kind)
    assert.equal(Object.keys(KINDS).length, 7)
    assert.equal(new Set(kinds.slice(0, 4)).size, 4)
    assert.deepEqual([...new Set(kinds.slice(0, 12))].sort(), Object.keys(KINDS).sort())
    for (const [kind, ...keys] of [['science', 515, 20907, 13261, 9686, 3264, 12850, 3345, 5796, 3139], ['history', 6887, 491], ['heart', 9602, 13179], ['quran', 6059, 4783], ['hadith', 2145, 2243]])
        for (const k of keys) assert.equal(wareOf('th' + k).kind, kind, k)
})

test('a work stands only once in Classical Heritage, and not if Hindawi has it', () => {
    const plain = s => fold(s).split(/[^\p{L}]+/u).filter(w => !['كتاب', 'الكتاب', 'ديوان', 'رساله'].includes(w)).join(' '), theirs = new Set(all.filter(b => b.from === 'hi').map(b => plain(b.title)))
    const ours = all.filter(b => b.from === 'th')
    once(ours.map(b => plain(b.title) + '|' + fold(b.author)))
    // the same title, but another book: a play about Majnun Layla, a book about Ibn Khaldun, and a younger commentary on al-Mutanabbi
    assert.deepEqual(ours.filter(b => theirs.has(plain(b.title))).map(b => b.key).sort(), ['th1297', 'th187', 'th25877', 'th5467'])
})

test('two rows a day on Home, and Classical Heritage once a week if Arabic is among the languages', () => {
    const start = 20818 // the end of 2026
    for (const languages of [['ar'], ['en', 'ar'], ['ar', 'de', 'es'], ['en', 'ar', 'fr', 'de'], Object.keys(LANGUAGES)]) {
        const days = Array.from({ length: 7 * 60 }, (_, i) => rowsOfDay(languages, start + i)), when = days.flatMap((d, i) => d.some(([, r]) => r.alone) ? [i] : [])
        assert.ok(days.every(d => d.length === 2 && d.every(([lang, r]) => CATALOGUE[lang].includes(r)) && d[0][1] !== d[1][1]), languages)
        assert.ok(Math.abs(when.length - 60) <= 1, `${languages}: ${when.length} times in 60 weeks`)
        assert.ok(when.slice(1).every((n, i) => n - when[i] >= 4 && n - when[i] <= 10), languages)
        // every other row has its turn too
        for (const lang of languages) for (const r of CATALOGUE[lang]) assert.ok(days.some(d => d.some(([, x]) => x === r)), `${languages}: ${lang} ${r.name}`)
    }
    assert.ok(Array.from({ length: 60 }, (_, i) => rowsOfDay(['en', 'fr'], start + i)).flat().every(([lang, r]) => lang !== 'ar' && !r.alone))
    assert.deepEqual(rowsOfDay([], start), [])
})

test('the language Discover opens in: the reader\'s, or the phone\'s, or English', () => {
    for (const [choice, spoken, is] of [['auto', 'de-AT', 'de'], ['auto', 'ar-EG', 'ar'], ['auto', 'en-GB', 'en'], ['auto', 'it-IT', 'en'], ['auto', undefined, 'en'], ['auto', 'nonsense!', 'en'],
        ['es', 'de-DE', 'es'], ['ar', 'it', 'ar'], [undefined, 'fr', 'fr'], ['toString', 'fr', 'fr'], ['it', 'fr', 'fr']]) assert.equal(openingLanguage(choice, spoken), is, `${choice}, ${spoken}`)
})

test('a cover for each of the seven kinds, and words that stay inside the medallion', () => {
    assert.deepEqual(fs.readdirSync(new URL('../web/img/heritage', import.meta.url)).sort(), Object.keys(KINDS).map(k => k + '.webp').sort())
    const books = all.filter(b => b.kind)
    for (const k of Object.keys(KINDS)) assert.ok(books.some(b => b.kind === k), k)
    assert.ok(halfBetween(160, 170) > 70 && halfBetween(60, 70) === 0 && halfBetween(100, 110) < halfBetween(150, 160))
    // the font isn't here: letters as wide as those of Amiri, and wider ones
    for (const wide of [.36, .5]) for (const b of [...books, { title: 'كتاب', author: '' }, { title: 'A very long title that somebody has given to this book in the Library', author: 'x' }, { title: 'x'.repeat(200), author: 'y'.repeat(90) }]) {
        const measure = s => [...s].length * wide, { title, author } = setWords(b, measure)
        assert.equal(title.lines.join(' '), b.title)
        title.lines.forEach((l, i) => {
            const y = 165.6 + (i - (title.lines.length - 1) / 2) * 1.35 * title.size
            assert.ok(measure(l) * title.size / 2 < halfBetween(y - title.size / 2, y + title.size / 2), `${b.title}: ${l}`)
        })
        assert.ok(title.size <= 33 && (!author || measure(b.author) * author.size <= 88.01), b.title)
    }
    assert.ok(MEDALLION.inner[0] < MEDALLION.outer[0])
})

test('every painting on a cover is named, with a painter who died more than 70 years ago', () => {
    assert.deepEqual(Object.keys(PAINTINGS).sort(), all.filter(b => b.art === 'painting').map(b => b.key).sort())
    for (const [key, [by, years, title, , at]] of Object.entries(PAINTINGS)) {
        assert.ok(by && title && /^Q\d+$/.test(at), key)
        assert.ok(+/–(\d{4})$/.exec(years)[1] < 1955, key)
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
        assert.equal(b.asks, b.from === 'hi' && !b.plain || !!b.cover, b.key)
        assert.equal(b.real, b.inside || b.asks, b.key) // for the rest Recto draws one
        if (b.lang === 'ar') assert.ok(!b.inside, b.key) // Hindawi's come from its own server only
    }
    // Home asks no server: what it can show is here
    for (const r of Object.entries(CATALOGUE).flatMap(([lang, rows]) => lang === 'ar' ? [] : rows)) for (const b of r.books.slice(0, 12)) assert.ok(b.inside || !b.real, b.key)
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
