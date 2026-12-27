// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The lists of bookmarks and highlights, and what was searched for.
import test from 'node:test'
import assert from 'node:assert/strict'
import { passage, between } from '../web/js/engine/passage.js'
import { withSearch } from '../web/js/searches.js'
import { mostlyRight } from '../web/js/direction.js'
import { stamp, lookAt, write, merge, keyOf } from '../web/js/sync/state.js'

const chapter = (...paragraphs) => ({ raw: paragraphs.join(''), breaks: paragraphs.reduce((all, p) => [...all, all.at(-1) + p.length], [0]).slice(0, -1) })
const find = (c, words) => { const a = c.raw.indexOf(words); return passage(c, a, a + words.length, words, 'en') }

test('a highlight is shown in its whole sentence, and not beyond its paragraph', () => {
    const c = chapter('Chapter 1', 'The sea was calm. Every morning he went down to count the boats. Nobody asked.', 'Rain.')
    assert.deepEqual(find(c, 'went down'), { before: 'Every morning he ', own: 'went down', after: ' to count the boats.' })
    assert.deepEqual(find(c, 'The sea'), { before: '', own: 'The sea', after: ' was calm.' })
    assert.deepEqual(find(c, 'Nobody asked.'), { before: '', own: 'Nobody asked.', after: '' })
    assert.equal(between(c, 0, 16), 'Chapter 1 The sea')
})
test('a long way into a sentence, the marked words still stand on the first lines', () => {
    const c = chapter('He had been told so many times that the light over the harbour would go out before the last boat was home that he stopped asking.')
    const p = find(c, 'the last boat was home')
    assert.ok(p.before.startsWith('…') && p.before.length <= 28, p.before)
    assert.ok(p.after.endsWith('asking.'))
})
test('several sentences and paragraphs in one highlight', () => {
    const c = chapter('One is here. Two is there.', 'Three is new. Four.')
    assert.deepEqual(find(c, 'there.Three'), { before: 'Two is ', own: 'there. Three', after: ' is new.' })
})
test('words that are not at their place are left to what was kept', () => {
    const c = chapter('Quite another text.')
    assert.equal(passage(c, 0, 5, 'Once upon', 'en'), null)
    for (const [a, b] of [[undefined, undefined], [5, 900], [-1, 4], [7, 7], [NaN, 3]]) assert.equal(passage(c, a, b, undefined, 'en'), null)
    assert.equal(passage(c, 0, 5, undefined, 'no such language').own, 'Quite')
})
test('an Arabic sentence is Arabic, also with a Latin name at its start', () => {
    assert.ok(mostlyRight('Marten عاد إلى البيت في المساء'))
    assert.ok(!mostlyRight('The word كتاب means book') && !mostlyRight('') && !mostlyRight(undefined) && !mostlyRight('1932'))
    const p = find(chapter('عاد إلى البيت. كان New York بعيدا جدا؟ ثم نام.'), 'New York')
    assert.deepEqual(p, { before: 'كان ', own: 'New York', after: ' بعيدا جدا؟' })
})

test('the last search comes first, once, and 20 are kept', () => {
    let all = []
    for (let i = 0; i < 30; i++) all = withSearch(all, 'word ' + i)
    assert.equal(all.length, 20)
    all = withSearch(all, 'WORD 15')
    assert.equal(all[0], 'WORD 15')
    assert.equal(all.filter(q => /^word 15$/i.test(q)).length, 1)
})

const device = marks => {
    const db = { device: 'a', books: { 1: { id: '1', title: 'T', author: 'A', added: 1, bookmarks: [], highlights: [], ...marks } }, collections: [], goals: { daily: 5, yearly: 3, on: true }, log: {}, prefs: {}, searches: ['secret'] }
    return { db, look: lookAt(db) }
}
const sent = (d, now) => JSON.parse(JSON.stringify(write(d.db, 'n', now)))
const some = () => Array.from({ length: 6 }, (_, i) => ({ id: 'h' + i, s: 1, a: i * 9, b: i * 9 + 5, color: 'blue', text: 'x', t: 1000 + i }))

test('what was searched for never reaches the synced file', () => {
    const d = device({})
    d.db.prefs.searches = ['secret']
    assert.ok(!JSON.stringify(sent(d, 5000)).includes('secret'))
})
test('deleting several at once syncs like deleting them one by one', () => {
    const one = device({ highlights: some() }), all = device({ highlights: some() }), gone = ['h1', 'h3', 'h4']
    for (const id of gone) { one.db.books[1].highlights = one.db.books[1].highlights.filter(m => m.id !== id); one.look = stamp(one.db, one.look, 9000).look }
    all.db.books[1].highlights = all.db.books[1].highlights.filter(m => !gone.includes(m.id)); stamp(all.db, all.look, 9000)
    assert.deepEqual(sent(all, 9500).books, sent(one, 9500).books)
    const other = device({ highlights: some() })
    merge(other.db, { ...sent(all, 9500), device: 'b' }, 9600)
    assert.deepEqual(other.db.books[1].highlights.map(m => m.id), ['h0', 'h2', 'h5'])
})
test('bookmarks without a date are told apart by their place, and none is lost by syncing', () => {
    const old = () => [{ s: 1, o: 10 }, { s: 1, o: 90 }, { s: 4, o: 0, t: 0 }, { s: 2, o: 5, t: 77 }]
    assert.equal(new Set(old().map(keyOf)).size, 4)
    assert.equal(keyOf(old()[3]), 'b77') // as 1.3 has it
    const a = device({ bookmarks: old() }), b = device({ bookmarks: old() })
    merge(b.db, { ...sent(a, 5000), device: 'c' }, 5001)
    assert.equal(b.db.books[1].bookmarks.length, 4)
    a.db.books[1].bookmarks.splice(1, 1); stamp(a.db, a.look, 6000)
    merge(b.db, { ...sent(a, 6001), device: 'c' }, 6002)
    assert.deepEqual(b.db.books[1].bookmarks.map(m => m.o).sort((x, y) => x - y), [0, 5, 10])
})
