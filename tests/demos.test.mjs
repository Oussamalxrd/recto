// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The demonstrations behind "Show Me": whether their steps can be played at all. How they look needs a browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { DEMOS, STORIES, storyOf } from '../web/js/demos.js'
import { languages } from '../web/js/dictionary/languages.js'
import { list } from '../web/js/dictionary/list.js'
import { NEWS } from '../web/js/news.js'
import { passageMenu } from '../web/js/passagemenu.js'
import { icon } from '../web/js/icons.js'
import { tally } from '../tools/stats.mjs'

const all = Object.entries(DEMOS).flatMap(([id, make]) => Object.keys(STORIES).flatMap(language => [true, false].map(ownBar => [`${id}, ${language}, own bar ${ownBar}`, make({ language, ownBar, phone: 'fr-FR' })])))

test('every step says one short line and does something', () => {
    for (const [name, { title, scene, steps }] of all) {
        assert.ok(title && scene, name)
        assert.ok(steps.length >= 2 && steps.length <= 4, name)
        for (const s of steps) assert.ok(s.do.length && s.say.length <= 50 && s.say.endsWith('.'), `${name}: ${s.say}`)
    }
})

test('only what is there comes and goes, and nothing twice', () => {
    for (const [name, { parts, start = [], steps }] of all) {
        const here = new Set(start)
        for (const p of start) assert.ok(parts[p], `${name}: ${p}`)
        for (const [what, a, b] of steps.flatMap(s => [...s.do, ...s.then ?? []])) {
            assert.ok(['hold', 'tap', 'pull', 'away', 'show', 'hide', 'write'].includes(what), `${name}: ${what}`)
            if (what === 'show') { assert.ok(parts[a] && !here.has(a), `${name}: show ${a}`); here.add(a) }
            if (what === 'hide') assert.ok(here.delete(a), `${name}: hide ${a}`)
            if (what === 'pull') assert.ok(b > a, name)
        }
    }
})

test('the story is in the language of the book opened last', () => {
    assert.deepEqual(Object.keys(STORIES).sort(), Object.keys(languages).sort()) // one for each dictionary
    for (const [lang, story] of [['en-GB', 'en'], ['fr', 'fr'], ['de-AT', 'de'], ['ger', 'de'], ['es-419', 'es'], ['ar', 'ar'], ['it', 'en'], ['ru', 'en'], ['', 'en'], [undefined, 'en'], ['und', 'en']])
        assert.equal(storyOf({ title: 'A book', lang }, 'fr-FR'), story, String(lang))
    for (const lang of [undefined, 'en', 'ar-EG']) assert.equal(storyOf({ title: 'مدينة الملح', lang }, 'de'), 'ar') // many files name none or a wrong one
    assert.equal(storyOf({ title: 'بوف کور', lang: 'fa' }, 'de'), 'en')
    assert.deepEqual(['de-CH', 'ar', 'pt-BR'].map(phone => storyOf(undefined, phone)), ['de', 'ar', 'en']) // no book yet
})

test('a story has the word in every other language there is a dictionary for', () => {
    for (const [code, { explained }] of Object.entries(STORIES)) assert.deepEqual(Object.keys(explained ?? {}).sort(), Object.keys(list).filter(id => id.startsWith(code + '-')).sort(), code)
    const last = o => DEMOS.explain({ ownBar: true, ...o }).steps.at(-1).say
    assert.deepEqual([last({ language: 'de', phone: 'ar-MA' }), last({ language: 'de', phone: 'de-DE' }), last({ language: 'es', phone: 'es' }), last({ language: 'ar', phone: 'de' })],
        ['Tap AR to read it in Arabic.', 'Tap EN to read it in English.', 'Tap EN to read it in English.', 'Tap DE to read it in German.'])
})

test('a row of What’s New shows only a demonstration that exists', () => {
    for (const r of NEWS.flatMap(n => n.rows)) if (r.show) assert.ok(Object.hasOwn(DEMOS, r.show), r.title)
})

test('the menu on marked words has a sign and a name for every row, and Look Up is one', () => {
    const rows = passageMenu({ lookup: () => 'here' }).items.filter(i => i !== '-')
    for (const r of rows) assert.ok(r.label && !icon(r.icon).includes('undefined'), r.label)
    assert.equal(rows.find(r => r.label === 'Look Up').action(), 'here')
})

test('a demonstration writes nothing down', () => {
    for (const f of ['demo.js', 'demos.js']) {
        const code = fs.readFileSync(new URL(`../web/js/${f}`, import.meta.url), 'utf8')
        assert.ok(!/\bsave\(|\bflush|\bdb\.[\w.]+ *=[^=]/.test(code), f)
    }
})

test('downloads are counted by app and version, without drafts and checksums', () => {
    const asset = (name, download_count) => ({ name, download_count })
    const [remote, keys] = tally([
        { name: 'Fire Remote 2.0', draft: true, assets: [asset('a.apk', 9)] },
        { name: 'Fire Remote 1.8', published_at: '2026-12-27T22:57:46Z', assets: [asset('Phone.apk', 12), asset('PC.exe', 3), asset('SHA256SUMS.txt', 5)] },
        { name: 'FireKeys 0.4', published_at: '2026-12-27T16:41:14Z', assets: [asset('Keys.apk', 2)] },
        { name: 'Fire Remote 1.7', published_at: '2026-12-27T16:41:20Z', assets: [] },
    ])
    assert.deepEqual([remote.app, remote.total, remote.versions.map(v => [v.version, v.total])], ['Fire Remote', 15, [['1.8', 15], ['1.7', 0]]])
    assert.deepEqual([keys.app, keys.total, keys.versions[0].day], ['FireKeys', 2, '2026-12-27'])
})
