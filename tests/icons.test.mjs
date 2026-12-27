// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// node --test tests/*.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const all = (text, re) => [...text.matchAll(re)].map(m => m[1])
const res = 'android/app/src/main/res/'

for (const [name, svg, front] of [['Page', 'web/icon.svg', 'icon_front'], ['Ribbon', 'web/icon-ribbon.svg', 'ribbon_front']])
    test(`${name} is the same drawing in the pages and for the launcher`, () => {
        const paths = all(read(res + `drawable/${front}.xml`), /android:pathData="([^"]+)"/g)
        assert.ok(paths.length > 1)
        assert.deepEqual(all(read(svg), / d="([^"]+)"/g), paths)
    })

test('Ribbon has the same colours in both', () => {
    const svg = read('web/icon-ribbon.svg'), [ground] = all(read(res + 'values/styles.xml'), /name="ribbon_ground">(#\w+)</g)
    assert.deepEqual(all(svg, /fill="(#\w+)"/g), [ground, '#fff', '#FF3B30'])
    assert.deepEqual(all(read(res + 'drawable/ribbon_front.xml'), /fillColor="(#\w+)"/g), ['#FFFFFFFF', '#FFFF3B30'])
})

test('two entries for the launcher, one of them on, and Page has the old name', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml'), entries = manifest.match(/<activity-alias[^]*?<\/activity-alias>/g)
    const of = key => entries.map(e => e.match(new RegExp(`android:${key}="([^"]+)"`))[1])
    assert.deepEqual(of('name'), ['.MainActivity', '.Ribbon'])
    assert.deepEqual(of('enabled'), ['true', 'false'])
    assert.deepEqual(of('targetActivity'), ['.RectoActivity', '.RectoActivity'])
    assert.equal(manifest.split('category.LAUNCHER').length - 1, 2, 'no other way to an icon')
    for (const e of entries) assert.equal(e.split('<action').length - 1, 1, 'opening and sharing belong to the activity')
})
