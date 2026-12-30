// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// node --test tests/*.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { NEWS, newer, missed, linesOf, shortLine, SHORT } from '../web/js/news.js'
import { icon } from '../web/js/icons.js'

const page = v => [{ version: v, rows: [] }]

test('versions are compared number by number', () => {
    assert.ok(newer('1.10', '1.9'))
    assert.ok(newer('1.7.1', '1.7'))
    assert.ok(!newer('1.4', '1.4.0'))
    assert.ok(!newer('1.3', '1.4'))
})

test('the page shows once: after the update, not again, and not before its version runs', () => {
    assert.ok(missed('1.3', '1.4', page('1.4')))
    assert.ok(missed(undefined, '1.4', page('1.4')), 'from a version that did not note itself')
    assert.ok(!missed('1.4', '1.4', page('1.4')))
    assert.ok(!missed('1.3', '1.3', page('1.4')))
})

test('a small fix shows no page, unless the version before it was skipped', () => {
    assert.ok(!missed('1.4', '1.4.1', page('1.4')))
    assert.ok(missed('1.3', '1.4.1', page('1.4')))
})

test('the card takes a short first line and nothing longer', () => {
    assert.equal(shortLine('New Home and widget\n\n- One thing\n- Another'), 'New Home and widget')
    assert.equal(shortLine('## **Fixes**\r\n- One'), 'Fixes')
    assert.equal(shortLine('- ' + 'x'.repeat(SHORT + 1)), null)
    assert.equal(shortLine(''), null)
    assert.equal(shortLine(null), null)
    assert.deepEqual(linesOf('Hello\n\n- **a** b'), [{ item: false, text: 'Hello' }, { item: true, text: 'a b' }])
})

test('every page has one to four rows, each with an icon that exists', () => {
    for (const { version, rows } of NEWS) {
        assert.ok(rows.length >= 1 && rows.length <= 4, version)
        for (const r of rows) assert.ok(r.title && r.text && !icon(r.icon).includes('undefined'), r.title)
    }
    assert.ok(NEWS.every((n, i) => !i || newer(NEWS[i - 1].version, n.version)), 'newest first')
})

test('every version with a page has a line for the card in CHANGELOG.md', () => {
    const sections = fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').split(/^## /m)
    for (const { version } of NEWS) assert.ok(shortLine(sections.find(s => s.split(/\s/, 1)[0] === version)?.replace(/^.*\n+/, '')), version)
})
