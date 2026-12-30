// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Going back a page has to feel like going on: the same time to rest, the same swipe, no creeping, no jump.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { curlShape } from '../web/js/engine/curl.js'
import { curlGrip, curlWay, farEnough, follow, levelling, rollOf, slideWay, SLIDE_NEED } from '../web/js/engine/motion.js'

const WIDTHS = [320, 414, 820, 1366], SPEEDS = [0, 300, 800, 1500, 2500]
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n)
/** How long the last pixels of a way take. */
const last = (way, px) => { let t = way.time; while (t > 0 && Math.abs(way.end - way.at(t)) < px) t -= .001; return way.time - t }
/** A finger `went` over the page, and its mirror image: the place of the page under it. */
const both = (W, from, went, spread = false) => [1, -1].map(dir => {
    const grip = curlGrip(dir, W, spread), sx = dir > 0 ? W - from : from
    const place = follow(dir, sx - dir * went, sx, grip.place(dir > 0 ? W : -W) - sx, W)
    return { dir, grip, place, x: Math.max(-W, Math.min(W, grip.x(place))) }
})

test('Slide: a page comes back in about the time it leaves', () => {
    for (const W of WIDTHS) for (const v of SPEEDS) for (const done of [.1, .3, .5]) {
        const on = slideWay(W * done, v, true, W, 14), back = slideWay(W * (1 - done), -v, false, W, 14)
        assert.ok(Math.abs(on.time - back.time) < .1, `${W} wide, ${v}: ${on.time} and ${back.time}`)
        assert.ok(last(back, 30) < .12)
    }
})

test('Curl: a page comes back in about the time it leaves, and its corner does not creep', () => {
    for (const spread of [false, true]) for (const W of WIDTHS) for (const v of SPEEDS) for (const went of [.3, .5]) {
        const [on, back] = both(W, W * .15, W * went, spread).map(f => curlWay(f.x, -f.dir * v * f.grip.gain, f.dir > 0, W, spread, 14))
        // the picture stands for three more frames while the live page moves under it
        assert.ok(Math.abs(on.time - back.time - .05) < .14, `${W} wide, ${v}, spread ${spread}: ${on.time} and ${back.time}`)
        assert.ok(back.time < .5)
        assert.ok(last(back, 30) < .12, `${W} wide, ${v}: ${last(back, 30)}`)
        if (spread) assert.ok(last(on, 30) < .12)
    }
})

test('a page turned by a tap takes the same time both ways', () => {
    for (const W of WIDTHS) {
        const [a, b] = [curlWay(W, 0, true, W, false, 10.5), curlWay(-W, 0, false, W, false, 10.5)]
        assert.ok(Math.abs(a.time - b.time) < .03)
        const [c, d] = [slideWay(0, 0, true, W, 13), slideWay(W, 0, false, W, 13)]
        assert.ok(Math.abs(c.time - d.time) < .1)
    }
})

test('no way swings past its end, and a page on its end stays there', () => {
    for (const W of WIDTHS) for (const v of [-5000, -800, 0, 800, 5000, 10000]) for (const x of range(-W, W, 9)) for (const leaves of [true, false]) {
        const way = curlWay(x, v, leaves, W, false, 14)
        if (!way.time) continue
        const s = Math.sign(way.end - x)
        for (const t of range(0, way.time, 200)) assert.ok(s * (way.end - way.at(t)) >= 0, `${W}, ${v}: ${way.at(t)} for ${way.end}`)
    }
    assert.equal(slideWay(0, -900, false, 414, 14).time, 0)
    assert.equal(curlWay(-414, -900, true, 414, false, 14).time, 0) // barely pulled back, and let go
})

test('Curl: what comes back stays under the finger as calmly as what leaves', () => {
    for (const spread of [false, true]) for (const W of WIDTHS) for (const from of [0, .02, .15, .4]) for (const went of range(0, .55, 11)) {
        const [on, back] = both(W, W * from, W * went, spread)
        assert.ok(Math.abs(W - on.place - back.place) < .01)
    }
    // it begins at the spine and follows without a jump
    for (const W of WIDTHS) {
        const grip = curlGrip(-1, W, false)
        assert.ok(Math.abs((W + grip.x(0)) / 2 - rollOf(W) * .57) < .01)
        for (const x of range(-W * .8, W, 9)) assert.ok(Math.abs(grip.x(grip.place(x)) - x) < .01)
    }
})

test('Curl: the paper never folds over at the end, wherever the finger let go', () => {
    const W = 384, H = 832, y0 = 500
    for (const x of [-300, 0, 200, 340]) for (const v of [0, 1500, 6000]) for (const up of [-300, -30, 5, 200]) {
        const way = curlWay(x, v, false, W, false, 14), rise = levelling(up, way, x, true)
        for (const t of range(way.time * .8, way.time, 60)) {
            const g = curlShape(way.at(t), y0 + rise(t), y0, W, H)
            assert.ok(Math.abs(g.dy) < .75, `from ${x}, ${v} fast, ${up} up: leans ${g.dy}`)
            if (t === way.time) assert.ok(Math.abs(g.dy) < .001 && Math.abs(g.c - W) < .01)
        }
    }
})

test('the same short or slow swipe turns the page in both directions', () => {
    const W = 414
    for (const [name, need] of [['slide', SLIDE_NEED], ['curl', curlGrip(1, W, false).need], ['spread', curlGrip(1, W, true).need]])
        for (const went of range(0, 1, 40).filter(p => Math.abs(p - need) > .001))
            // back means that the page behind is there again, so the answer is the other way round
            assert.equal(farEnough(1, W * (1 - went), W, need), !farEnough(-1, W * went, W, need), `${name} ${went}`)
    assert.equal(curlGrip(1, W, false).need, curlGrip(-1, W, false).need)
    assert.equal(curlGrip(1, W, true).need, curlGrip(-1, W, true).need)
})

test('reader.js calls the pages and Scroll alike: the second argument of goTo() is options in both', () => {
    // once Scroll took it for a word it had to find, and a new way of turning went to the start of the book
    const code = n => fs.readFileSync(new URL(`../web/js/engine/${n}.js`, import.meta.url), 'utf8')
    for (const n of ['pager', 'flow']) assert.match(code(n), /async goTo\(target, \{[^)]*\} = \{\}\)/, n)
})
