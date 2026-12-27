// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Where the text goes on every kind of screen (web/js/engine/metrics.js).
import test from 'node:test'
import assert from 'node:assert/strict'
import { layOut } from '../web/js/engine/metrics.js'
import { resolveStyle, BASE_SIZE } from '../web/js/engine/style.js'

const prefs = (custom = {}) => ({ theme: 'original', appearance: 'light', size: 3, custom })
const at = (W, H, more = {}, p = prefs()) => layOut({ W, H, sat: 24, sab: 24, paged: true, style: resolveStyle(p, false), ...more })
const SIDEWAYS = [[640, 360], [780, 360], [800, 360], [844, 390], [896, 414], [932, 430], [960, 412]]
const WIDE = [[1024, 768], [1194, 834], [1280, 800], [884, 700], [1366, 768], [1920, 1080]]

test('a phone on its side shows one wide page with at least ten lines', () => {
    for (const [W, H] of SIDEWAYS) for (const [sat, sab] of [[24, 24], [12, 12], [28, 15], [36, 24]]) {
        const m = at(W, H, { sat, sab })
        assert.equal(m.cols, 1, `${W}x${H}`)
        assert.ok(m.ph >= 10 * BASE_SIZE * 1.5, `${W}x${H} with ${sat}/${sab}: ${m.ph}`)
        // title and page number are 12 px high: neither touches the text or the edge
        assert.ok(m.head + 6 < m.top - 6 && m.head - 6 > 12 && m.foot + 6 < m.bottom - 6 && m.foot - 6 > 12)
    }
})
test('two pages on tablets, laptops and an opened foldable, with a narrower gap', () => {
    for (const [W, H] of WIDE) {
        const m = at(W, H)
        assert.equal(m.cols, 2, `${W}x${H}`)
        assert.ok(m.gap < 2 * m.mx && m.gap >= m.mx, `${m.gap} between margins of ${m.mx}`)
        assert.equal(2 * m.mx + 2 * m.colW + m.gap, W)
        assert.equal(m.step, 2 * (m.colW + m.gap))
        assert.equal(m.top, 78)
    }
})
test('the switch counts for low screens only once it was touched there', () => {
    const old = { original: { font: 'inter', bold: false, spacing: false, line: 1.5, char: 0, word: 0, margin: 7.5, justify: null, columns: true } } // as 1.3 wrote it
    assert.equal(at(780, 360, {}, prefs(old)).cols, 1)
    assert.equal(at(1194, 834, {}, prefs(old)).cols, 2)
    assert.equal(at(780, 360, {}, prefs({ original: { columnsLow: true } })).cols, 2)
    assert.equal(at(1194, 834, {}, prefs({ original: { columns: false, columnsLow: true } })).cols, 1)
})
test('the text is in the middle and clear of a camera at either side', () => {
    for (const [W, H] of [...SIDEWAYS, ...WIDE]) for (const paged of [true, false]) for (const side of [0, 36, 48, 90]) {
        const m = at(W, H, { side, paged })
        assert.ok(m.mx >= side + 12)
        assert.equal(2 * m.mx + m.cols * m.colW + (m.cols - 1) * m.gap, W)
    }
})
test('pages begin on whole pixels of the device', () => {
    const dpr = 2.8125, whole = v => { let n = Math.floor(v); while (n % 16) n--; return n }
    const m = at(1184, 832, { whole })
    assert.equal(m.step * dpr % 1, 0)
})
test('on a phone on its side the round buttons stand beside the text, also next to a camera', () => {
    for (const [W, H, side] of [[667, 375, 0], [780, 360, 36], [832, 384, 39.5], [896, 414, 47], [932, 430, 59]])
        assert.ok(at(W, H, { side }).mx >= side + 10 + 48, `${W} x ${H}: ${at(W, H, { side }).mx}`) // .low .chrome in app.css
})
