// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The reading themes: everything written on a page can be read, and a library of another version keeps working.
import test from 'node:test'
import assert from 'node:assert/strict'
import { THEMES, themeById, resolveStyle, customOf, glassGrounds, contrast } from '../web/js/engine/style.js'
import { HUES, GROUNDS } from '../web/js/engine/highlights.js'

const looks = THEMES.flatMap(t => ['light', 'dark'].map(appearance => ({ name: `${t.name} ${appearance}`,
    style: resolveStyle({ theme: t.id, appearance, size: 3, custom: {} }, false) })))

test('text, grey text and links can be read on every page', () => {
    for (const { name, style: s } of looks) for (const k of ['fg', 'muted', 'link'])
        assert.ok(contrast(s[k], s.bg) >= 4.5, `${name}: ${k} ${s[k]} on ${s.bg} is ${contrast(s[k], s.bg).toFixed(2)}`)
})
test('the grey text can also be read on glass, with a highlight behind it', () => {
    for (const { name, style: s } of looks) for (const ground of [s.bg, ...glassGrounds(s.bg, s.marks, s.dark)])
        assert.ok(contrast(s.soft, ground) >= 4.5, `${name}: ${s.soft} on ${ground} is ${contrast(s.soft, ground).toFixed(2)}`)
})
test('a margin the reader has set stays; the default of 1.3 becomes the new one', () => {
    const margin = custom => resolveStyle({ theme: 'calm', appearance: 'light', size: 3, custom: { calm: custom } }, false).margin
    assert.equal(margin(undefined), 10)
    assert.equal(margin({ font: 'inter', spacing: false, margin: 7.5 }), 10)
    assert.equal(customOf({ custom: { calm: { spacing: false, margin: 7.5 } } }, themeById('calm')).margin, 10)
    assert.equal(margin({ spacing: true, margin: 7.5 }), 7.5)
    assert.equal(margin({ spacing: true, margin: 4 }), 4)
    assert.equal(customOf({ custom: { calm: { spacing: false, margin: 4 } } }, themeById('calm')).margin, 4)
})
test('the themes of 1.3 are still there, and one nobody knows is Original', () => {
    for (const id of ['original', 'quiet', 'paper', 'bold', 'calm', 'focus']) assert.equal(themeById(id).id, id)
    assert.equal(themeById('from-a-later-version').id, 'original')
})
test('Original, Quiet and Bold are black in the dark', () => {
    for (const id of ['original', 'quiet', 'bold']) assert.equal(themeById(id).dark[0], '#000000')
})
test('every theme has its highlights, and the words on them can be read', () => {
    for (const t of THEMES) for (const look of ['light', 'dark']) assert.equal(GROUNDS[t.id][look].length, HUES.length, t.name)
    for (const { name, style: s } of looks) for (const [id, { ground, ink }] of Object.entries(s.marks)) {
        // the measured colours of Calm are so light in the dark that not even white reaches it: there it has to be white
        if (name === 'Calm dark' && id !== 'found') assert.equal(ink, '#ffffff', id)
        else assert.ok(contrast(ink ?? s.fg, ground) >= 4.5, `${name}: ${id} is ${contrast(ink ?? s.fg, ground).toFixed(2)}`)
    }
})
