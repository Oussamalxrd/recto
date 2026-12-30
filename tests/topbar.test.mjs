// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Recto's own clock and battery: what they say, when they show, and that no camera covers them (web/js/clock.js).
import test from 'node:test'
import assert from 'node:assert/strict'
import { timeOf, batterySaid, parts, seat, LOW } from '../web/js/clock.js'
import { THEMES, resolveStyle, contrast } from '../web/js/engine/style.js'

test('the time in 12 and 24 hours, as the phone has it', () => {
    const text = (hour, minute, h24) => timeOf({ hour, minute, h24 }).text
    assert.deepEqual([[0, 5], [9, 5], [12, 40], [21, 0]].map(([h, m]) => text(h, m, true)), ['00:05', '09:05', '12:40', '21:00'])
    assert.deepEqual([[0, 5], [9, 5], [12, 40], [21, 0]].map(([h, m]) => text(h, m, false)), ['12:05', '9:05', '12:40', '9:00'])
    assert.deepEqual([0, 11, 12, 23].map(hour => timeOf({ hour, minute: 1, h24: false }).said), ['12:01 AM', '11:01 AM', '12:01 PM', '11:01 PM'])
})
test('a low battery shows by itself, but not while it is charging', () => {
    const full = { level: 80, charging: false }, low = { level: LOW, charging: false }, fed = { level: 5, charging: true }
    assert.deepEqual(parts('clock', full), { clock: true, battery: false })
    assert.deepEqual(parts('clock', { level: LOW + 1, charging: false }), { clock: true, battery: false })
    assert.deepEqual(parts('clock', low), { clock: true, battery: true })
    assert.deepEqual(parts('clock', fed), { clock: true, battery: false })
    assert.deepEqual(parts('none', full), { clock: false, battery: false })
    assert.deepEqual(parts('none', low), { clock: false, battery: true })
    for (const s of [full, low, fed]) {
        assert.deepEqual(parts('both', s), { clock: true, battery: true })
        assert.deepEqual(parts('battery', s), { clock: false, battery: true })
    }
    for (const c of ['both', 'battery', 'clock', 'none']) assert.equal(parts(c, { level: null, charging: false }).battery, false, 'a device without a battery')
    assert.equal(batterySaid(low), 'Battery 15 percent, low')
    assert.equal(batterySaid(fed), 'Battery 5 percent, charging')
})

const CLOCK = 42, BATTERY = 26
test('clock and battery keep clear of a camera, of the edges and of each other, on every width', () => {
    for (let W = 280; W <= 1400; W += 20) for (const [name, hole] of [['none', null], ['middle', [W / 2 - 14, 8, W / 2 + 14, 36]], ['left corner', [12, 8, 40, 36]],
        ['right corner', [W - 40, 8, W - 12, 36]], ['two in a corner', [W - 76, 8, W - 12, 36]], ['wide notch', [W / 2 - 70, 0, W / 2 + 70, 32]], ['sideways', [0, 160, 36, 200]]]) {
        const at = seat({ W, y: 20, h: 16, left: 18, right: 18, clock: CLOCK, battery: BATTERY, holes: hole ? [hole] : [] }), why = `${name} at ${W}: ${JSON.stringify(at)}`
        if (W >= 320) assert.ok(at.clock !== null && at.battery !== null, why)
        for (const [x, w] of [[at.clock, CLOCK], [at.battery, BATTERY]]) if (x !== null) {
            assert.ok(x >= 18 && x + w <= W - 18, why)
            if (hole && hole[1] < 28) assert.ok(x + w <= hole[0] || x >= hole[2], why)
        }
        if (at.clock !== null && at.battery !== null) assert.ok(at.clock + CLOCK < at.battery, why)
        if (!hole || name === 'middle' || name === 'sideways') assert.deepEqual(at, { clock: 18, battery: W - 18 - BATTERY }, why)
    }
})
test('one that is not there takes no room, and a window too small for both keeps the clock', () => {
    assert.deepEqual(seat({ W: 400, y: 20, h: 16, left: 18, right: 18, clock: CLOCK }), { clock: 18, battery: null })
    assert.deepEqual(seat({ W: 100, y: 20, h: 16, left: 18, right: 18, clock: CLOCK, battery: BATTERY }), { clock: 18, battery: null })
})
test('the red of a low battery can be read on every page', () => {
    for (const t of THEMES) for (const appearance of ['light', 'dark']) {
        const s = resolveStyle({ theme: t.id, appearance, size: 3, custom: {} }, false)
        assert.ok(contrast(s.low, s.bg) >= 4.5, `${t.name} ${appearance}: ${contrast(s.low, s.bg).toFixed(2)}`)
    }
})
