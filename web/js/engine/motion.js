// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// How a page moves, for Curl and Slide: under the finger, and from letting go until it rests. Both directions are worked
// out here, so that going back feels like going on; tests/turning.test.mjs compares them.

export const STEP = .008 // seconds between two points of a way

/** From x, moving at v pixels a second, to a goal, as fast as it goes without swinging. */
export const pull = (x, v, goal, w) => {
    const a = x - goal, b = v + w * a
    return { at: t => goal + (a + b * t) * Math.exp(-w * t), speed: t => (b - w * (a + b * t)) * Math.exp(-w * t) }
}

/** The way to `end`. It aims `past` it, or it would creep over the last pixels. A page that comes to rest on the
 *  screen (`lands`) starts no faster than it can brake. w: how hard it is pulled. */
export const wayTo = (x, v, end, past, w, lands) => {
    const s = Math.sign(past), aim = end + past
    if (s * (end - x) <= 0) return { ...pull(end, 0, end, w), end, time: 0 }
    const most = w * Math.abs(aim - x)
    const way = pull(x, lands ? s * Math.min(s * v, most) : v, aim, w)
    let time = STEP
    while (time < 1.5 && s * (end - way.at(time)) > 0) time += STEP
    // never beyond the end, not even in the last moment: there a curled page folds over
    return { ...way, at: t => s * Math.min(s * way.at(t), s * end), end, time }
}

/** Has the finger, or what follows it, gone far enough for another page? place: 0 at the spine, W at the free edge. */
export const farEnough = (dir, place, W, need) => place < W * (dir > 0 ? 1 - need : need)

// ---- Slide: x is 0 on the page and W when it has left it ----

export const slideWay = (x, v, leaves, W, w) => leaves ? wayTo(x, v, W, 40, w) : wayTo(x, v, 0, -12, w * 1.2, true)
export const SLIDE_NEED = .45

// ---- Curl: x is where the free edge of the paper is, W flat on the page and -W gone ----

/** Radius of the roll when it is fully rolled up. w: width of the sheet. */
export const rollOf = w => Math.min(56, Math.max(26, w * .115))

/** What the finger holds. The page that leaves: its free edge. The one that comes back: the roll, because the free edge
 *  is beyond the spine for the first half of the way. With two pages the free edge is on the screen all the time. */
export const curlGrip = (dir, W, spread) => {
    const R = spread ? 0 : rollOf(W) * 1.14
    if (dir > 0 && !spread) return { x: p => p, place: x => x, gain: 1, need: .58 }
    const gain = 2 - R / W
    return { x: p => gain * p + R - W, place: x => Math.max(0, (x + W - R) / gain), gain, need: spread ? .29 : .58 }
}

/** The place in the grip for a finger at fx that came down at sx, when the page was `gap` away from it. It catches up
 *  within a few centimetres, but only in the direction the finger goes. */
export const follow = (dir, fx, sx, gap, W) => fx + (gap * dir > 0 ? gap * Math.exp(-Math.abs(fx - sx) / (W * .24)) : gap)

export const curlWay = (x, v, leaves, W, spread, w) => leaves
    ? spread ? wayTo(x, v, -W, -W * .06, w, true) : wayTo(x, v, -W * .94, -W * .06, w)
    : wayTo(x, v, W, W * .06, w, true)

/** How far the paper is above or below its line on the way. Where it lands on the screen it has to be level by then, or
 *  its corner jumps. */
export const levelling = (y, way, x, lands) => {
    const { at } = pull(y, 0, 0, 12), near = Math.min(Math.abs(way.end) * .3, Math.abs(way.end - x))
    return t => at(t) * (lands && near ? Math.min(1, Math.abs(way.end - way.at(t)) / near) : 1)
}
