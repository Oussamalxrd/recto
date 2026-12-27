// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Something is lifted out of its list and put down in another place: a book, after a press and hold, or a collection.
import { $, h, haptic, move } from './ui.js'

const HOLD = 380    // held still this much longer after it was lifted, the menu opens
const AWAY = 8      // moved this far, it is carried
const ROOM = 260    // the others make room, in milliseconds
const EDGE = 96     // so close to an edge the page scrolls along …
const PACE = 900    // … at up to so many points a second

let hand = null, waiting = new Set // hand: 'held' by a finger, 'landing' after it
/** Is a book in the hand? Then `f` runs once it has been put down. */
export const busy = f => { if (hand && f) waiting.add(f); return !!hand }
/** While a finger holds a book, it must not scroll the page. */
export const held = () => hand === 'held'
const free = () => {
    const all = [...waiting]
    hand = null
    waiting.clear()
    for (const f of all) f()
}

/**
 * Starts with a finger that has been resting on `grip`.
 * cells: the elements in their present order; item: the one to move; look: the part of it that is lifted
 * open(): opens the menu of the book, and returns it; done(cells): the new order
 * upright: a list with handles. It moves only up and down, at once, and has no menu. cls: a class for what is in the hand
 */
export const lift = ({ e, root, grip, cells, item, look, open, done, upright, cls }) => {
    const { pointerId, clientX: x0, clientY: y0 } = e
    let menu = null, up = null, x = x0, y = y0
    const big = `scale(${upright ? 1.02 : 1.05})`, after = cells.at(-1).nextSibling
    hand = 'held'
    // It leaves the page at once, while nothing moves yet: whatever is animated inside the shelf makes
    // the web view paint all that follows it again, and that would cost the first pictures of the way.
    const own = look.getBoundingClientRect()
    const box = h('div.in-hand' + (cls ? '.' + cls : ''), { 'aria-hidden': 'true', style: { left: own.left + 'px', top: own.top + 'px', width: own.width + 'px', height: own.height + 'px' } }, look.cloneNode(true))
    $('#layers').append(box)
    item.style.visibility = 'hidden'
    cells.forEach((c, i) => { c.style.order = i })
    const swell = move(box, [{ transform: 'none' }, { transform: big }], { duration: 180, easing: 'ease-out' })
    const putBack = () => {
        for (const c of cells) c.style.order = ''
        item.style.visibility = ''
        box.remove()
    }
    const show = () => { clearTimeout(timer); timer = 0; menu = open() }
    let timer = open ? setTimeout(show, HOLD) : 0

    const start = () => {
        clearTimeout(timer)
        menu?.close()
        swell.cancel()
        up = { order: [...cells], rest: 0, last: performance.now(), frame: requestAnimationFrame(tick) }
    }
    const at = () => `translate(${upright ? 0 : x - x0}px,${y - y0}px) ${big}`
    const place = c => { const t = c.offsetTop - root.scrollTop; return [c.offsetLeft + c.offsetWidth / 2, t + c.offsetHeight / 2] } // where it belongs, not where it is gliding
    const aim = () => {
        const { order } = up, o = root.getBoundingClientRect()
        const mx = own.left + own.width / 2 + x - x0 - o.left, my = own.top + own.height / 2 + y - y0 - o.top
        const far = c => { const [cx, cy] = place(c); return upright ? Math.abs(cy - my) : Math.hypot(cx - mx, cy - my) }
        let best = item, least = far(item) * .8 // the place it has is worth a little more, or two could take turns
        for (const c of order) if (c !== item) { const d = far(c); if (d < least) { least = d; best = c } }
        if (best !== item) moveTo(order.indexOf(best))
    }
    const moveTo = to => {
        const { order } = up, seen = r => r.bottom > 0 && r.top < innerHeight
        const before = new Map(order.filter(c => c !== item).map(c => [c, c.getBoundingClientRect()]))
        order.splice(to, 0, ...order.splice(order.indexOf(item), 1))
        order.forEach((c, i) => { c.style.order = i })
        for (const c of before.keys()) c.slide?.cancel()
        const after = [...before].map(([c, a]) => [c, a, c.getBoundingClientRect()])
        for (const [c, a, b] of after) {
            if (!seen(a) && !seen(b)) continue // only what is on the screen glides: each one costs a layer
            const dx = a.left - b.left, dy = a.top - b.top
            if (Math.abs(dx) + Math.abs(dy) < 1) continue
            c.slide = move(c, [{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: ROOM, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'none' })
        }
        haptic()
    }
    const tick = now => {
        if (!up) return
        const r = root.getBoundingClientRect(), top = r.top + EDGE, foot = Math.min(innerHeight, r.bottom) - EDGE - 40, dt = Math.min(.05, (now - up.last) / 1000)
        up.last = now
        const pull = y < top ? -(top - y) / EDGE : y > foot ? (y - foot) / EDGE : 0
        if (pull) {
            const was = root.scrollTop
            up.rest += Math.max(-1, Math.min(1, pull)) * PACE * dt
            const whole = Math.trunc(up.rest)
            up.rest -= whole
            root.scrollTop = was + whole
            if (root.scrollTop !== was) aim()
        }
        up.frame = requestAnimationFrame(tick)
    }
    const onmove = ev => {
        if (ev.pointerId !== pointerId) return
        x = ev.clientX
        y = ev.clientY
        if (!up) {
            if (Math.hypot(x - x0, y - y0) < (upright ? 3 : AWAY)) return
            start()
        }
        box.style.transform = at()
        aim()
    }
    const stop = ev => {
        if (ev.pointerId !== pointerId) return
        for (const [t, f] of on) removeEventListener(t, f, true)
        if (!up) {
            if (timer && ev.type === 'pointerup') show()
            clearTimeout(timer)
            const back = () => { putBack(); free() }
            hand = 'landing'
            return move(box, [{ transform: getComputedStyle(box).transform }, { transform: 'none' }], { duration: 160, easing: 'ease-out' }).finished.then(back, back)
        }
        cancelAnimationFrame(up.frame)
        const { order } = up, to = look.getBoundingClientRect()
        up = null
        hand = 'landing'
        done(order)
        const land = () => {
            // moved for good only now: an element that leaves the page for a moment loses the finger on it
            order.forEach(c => c.parentNode?.insertBefore(c, after?.parentNode === c.parentNode ? after : null))
            putBack()
            free()
        }
        move(box, [{ transform: at() }, { transform: `translate(${to.left - own.left}px,${to.top - own.top}px)` }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' }).finished.then(land, land)
    }
    const on = [['pointermove', onmove], ['pointerup', stop], ['pointercancel', stop]]
    for (const [t, f] of on) addEventListener(t, f, true)
    if (e.pointerType === 'mouse') try { grip.setPointerCapture(pointerId) } catch { /* let go already */ }
}
