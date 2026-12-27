// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The page that slides: a picture of it on a card that lies over the live page. Under the finger a script puts it in its
// place. Let go, it gets its whole way at once, and the browser moves it, at the rate of the screen.

import { slideWay, STEP } from './motion.js'

const ROUND = 47 / 414 // its corners, as a part of the width
const DIM = .24        // how much darker the page under it is, as long as that is covered
const EDGE = 60        // within so many pixels of either end its shadow comes and goes

const part = cls => Object.assign(document.createElement('div'), { className: cls })

export class Card {
    #x = 0
    #way = null // { at, speed, moves } while the browser moves it

    /** above: the card that stays over this one. x: 0 lies on the page, W has left it, on the side of the spine. */
    constructor(host, picture, { W, rtl, above = null }) {
        this.W = W
        this.side = rtl ? 1 : -1
        this.picture = picture
        this.round = Math.min(47, W * ROUND)
        this.shade = part('slip-shade')
        this.edge = part('slip-edge')
        this.edge.style.setProperty('--round', this.round + 'px')
        this.edge.classList.toggle('at-left', rtl)
        this.el = part('slip')
        this.el.append(this.edge, picture)
        for (const el of [this.shade, this.el]) host.insertBefore(el, above?.shade ?? null)
    }

    get moving() { return !!this.#way }
    get #time() { return (this.#way.moves[0].currentTime ?? 0) / 1000 }
    get x() { return this.#way ? this.#inside(this.#way.at(this.#time)) : this.#x }
    /** Pixels a second, away from the page. */
    get speed() { return this.#way ? this.#way.speed(this.#time) : 0 }
    #inside(x) { return Math.max(0, Math.min(this.W, x)) }

    /** How each part looks there. */
    #parts() {
        const { W, side, round } = this
        return [
            [this.el, x => ({ transform: `translate3d(${side * x}px,0,0)` })],
            [this.shade, x => ({ opacity: DIM * (1 - x / W) })],
            [this.edge, x => ({ opacity: Math.min(1, x / EDGE, (W - x) / EDGE) })],
            [this.picture, x => ({ borderRadius: Math.min(round, x) + 'px' })],
        ]
    }

    put(x) {
        this.#x = this.#inside(x)
        for (const [el, look] of this.#parts()) Object.assign(el.style, look(this.#x))
        for (const m of this.#way?.moves ?? []) m.cancel()
        this.#way = null
    }
    stop() { this.put(this.x) }

    /** Moves by itself from where it is; w: how hard it is pulled. Answers when it is there, and never if something else comes first. */
    run(leaves, v, w) {
        this.stop()
        const way = slideWay(this.#x, v, leaves, this.W, w), { end, time } = way
        if (!time) { this.put(end); return Promise.resolve() }
        const n = Math.round(time / STEP), points = Array.from({ length: n + 1 }, (_, i) => i === n ? end : this.#inside(way.at(i * STEP)))
        const moves = this.#parts().map(([el, look]) => el.animate(points.map(look), { duration: time * 1000, fill: 'forwards' }))
        this.#way = { ...way, moves }
        return new Promise(there => { moves[0].finished.then(() => { this.put(end); there() }, () => {}) })
    }

    remove() {
        this.put(this.#x)
        this.shade.remove()
        this.el.remove()
    }
}

/** The picture of a page, copied from where all of them are drawn; `old` is one that is not needed any more. */
export const pictureOf = (page, old) => {
    const c = old ?? document.createElement('canvas')
    if (c.width !== page.width || c.height !== page.height) { c.width = page.width; c.height = page.height }
    c.className = 'slip-page'
    c.getContext('2d', { alpha: false }).drawImage(page, 0, 0)
    return c
}
