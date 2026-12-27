// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The font of a book: one that can write its language, and nothing the reader has chosen is lost over it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { THEMES, themeById, resolveStyle, customOf, isCustom, fontsFor, fontOf, chooseFont, facesOf, fontStack } from '../web/js/engine/style.js'
import { lettersOf } from '../web/js/direction.js'

const prefs = (theme = 'original', custom = {}) => ({ theme, appearance: 'light', size: 3, custom })

test('a book is written in the letters of its language, an Arabic one also if it names a wrong one or none', () => {
    for (const lang of ['ar', 'ar-EG', 'fa', 'ur-PK', 'ara']) assert.equal(lettersOf({ lang, title: 'Muqaddimah' }), 'arabic', lang)
    assert.equal(lettersOf({ lang: 'en', title: 'مقدمة ابن خلدون' }), 'arabic')
    assert.equal(lettersOf({ title: 'مقدمة ابن خلدون' }), 'arabic')
    assert.equal(lettersOf({ lang: 'en', title: 'The word سلام and what it means' }), 'latin')
    assert.equal(lettersOf({ lang: 'he', title: 'הנמל' }), 'other')
    assert.equal(lettersOf({ lang: 'ru', title: 'Гавань' }), 'cyrillic')
    assert.equal(lettersOf({ lang: 'sr-Latn', title: 'Luka' }), 'latin')
    assert.equal(lettersOf({ lang: 'el' }), 'greek')
    for (const b of [{}, { lang: 'en-GB' }, { lang: 'und', title: '1984' }, { lang: 'arn' }]) assert.equal(lettersOf(b), 'latin')
})
test('only fonts that can write the book are offered', () => {
    assert.deepEqual(fontsFor('arabic'), ['original', 'naskh', 'amiri'])
    assert.deepEqual(fontsFor('latin'), ['original', 'literata', 'source-serif', 'gelasio', 'charis', 'garamond', 'tinos', 'inter', 'nunito', 'source-sans', 'atkinson', 'dyslexic'])
    assert.deepEqual(fontsFor('cyrillic'), ['original', 'literata', 'source-serif', 'inter'])
    assert.deepEqual(fontsFor('other'), ['original'])
})
test('every theme has a font for every book, and in Latin ones its own', () => {
    for (const t of THEMES) {
        assert.equal(resolveStyle(prefs(t.id), false).font, t.font)
        assert.equal(resolveStyle(prefs(t.id), false, 'arabic').font, t.font === 'original' ? 'original' : 'naskh')
        for (const l of ['arabic', 'cyrillic', 'greek', 'other']) assert.ok(fontsFor(l).includes(resolveStyle(prefs(t.id), false, l).font), `${t.id} ${l}`)
    }
})
test('Arabic fonts are loaded only for Arabic books', () => {
    for (const t of THEMES) for (const l of ['latin', 'cyrillic', 'greek', 'other'])
        assert.doesNotMatch(facesOf(resolveStyle(prefs(t.id), false, l)), /arabic|amiri/i)
    assert.match(facesOf(resolveStyle(prefs(), false, 'arabic')), /Noto Naskh Arabic/)
    const amiri = facesOf(resolveStyle(prefs('calm', { calm: { arabic: 'amiri' } }), false, 'arabic'))
    assert.match(amiri, /Amiri/)
    assert.doesNotMatch(amiri, /Naskh/)
    assert.match(fontStack('original', 'arabic'), /Noto Naskh Arabic/)
    assert.doesNotMatch(fontStack('original'), /Arabic/)
})
test('a font chosen in an Arabic book leaves the other books alone, and the other way round', () => {
    const theme = themeById('calm'), c = customOf(prefs('calm', { calm: { font: 'inter', bold: true } }), theme)
    chooseFont(c, 'amiri', 'arabic')
    assert.equal(c.font, 'inter')
    assert.equal(fontOf(c, 'arabic'), 'amiri')
    assert.equal(fontOf(c), 'inter')
    chooseFont(c, 'tinos', 'latin')
    assert.equal(fontOf(c, 'arabic'), 'amiri')
    assert.equal(fontOf(c), 'tinos')
})
test('choosing what the book gets anyway is no change, so no star', () => {
    const theme = themeById('calm')
    for (const l of ['arabic', 'cyrillic', 'latin']) {
        const c = customOf(prefs(), theme), before = JSON.stringify(c)
        chooseFont(c, fontOf(c, l), l)
        assert.equal(JSON.stringify(c), before, l)
    }
    const c = customOf(prefs(), theme)
    chooseFont(c, 'amiri', 'arabic')
    assert.ok(isCustom(prefs('calm', { calm: c }), theme))
    chooseFont(c, 'naskh', 'arabic')
    assert.ok(!isCustom(prefs('calm', { calm: c }), theme))
})
test('a font from a later version is not asked for', () => {
    const c = prefs('calm', { calm: { font: 'later', arabic: 'later' } })
    assert.equal(resolveStyle(c, false, 'arabic').font, 'naskh')
    assert.equal(resolveStyle(c, false).font, 'original')
})
