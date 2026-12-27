// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// A new theme, font, layout or page turn: the text goes at once, the colours fade, and the text comes back on its new pages.
import { mix } from './engine/style.js'
import { h, calm } from './ui.js'

/** In milliseconds. Change it here. */
const BLINK = {
    colour: 450, // from the tap: page, controls and panel fade to the new colour
    text: 400,   // from the tap until the text begins to come back, later if its pages aren't ready
    fade: 200,   // how long the text takes for that
    calm: 150,   // with "reduce motion": colours and text, each a short fade without the pause
}
const EASE = 'ease-in-out'
const wait = ms => new Promise(r => setTimeout(r, Math.max(0, ms)))
/** The screen has changed; the timer is for a page nobody sees, which gets no frames. */
const shown = () => Promise.race([new Promise(r => requestAnimationFrame(() => setTimeout(r))), wait(120)])

export class Blink {
    #run = null

    constructor(reader) {
        this.reader = reader
        // The old colour of the page, fading over the new one: the browser moves that by itself, also while pages are laid out.
        this.veil = h('div.veil', { 'aria-hidden': true })
        reader.root.prepend(this.veil)
    }

    /** From the tap until the text is back. */
    get on() { return !!this.#run }

    /** The page's colour at this moment, perhaps half-way through the last blink. */
    #colour() {
        const left = +getComputedStyle(this.veil).opacity
        return left > 0 ? mix(this.reader.style.bg, this.from, left) : this.reader.style.bg
    }
    #mark(on, ms) {
        const { root } = this.reader
        for (const el of on ? [root, ...document.querySelectorAll('#layers > .layer')] : document.querySelectorAll('.blinking')) {
            el.style.setProperty('--blink', on ? ms + 'ms' : null)
            el.classList.toggle('blinking', on)
        }
    }

    /** paint() sets the new colours, lay() makes the pages. Another change on the way takes over from here. */
    async show(paint, lay) {
        const run = this.#run = {}, { reader, veil } = this, { root } = reader, start = performance.now()
        const [colour, text, fade] = calm.matches ? [BLINK.calm, 0, BLINK.calm] : [BLINK.colour, BLINK.text, BLINK.fade]
        this.from = this.#colour()
        this.#mark(true, colour)
        root.classList.add('blank')
        this.coming?.cancel()
        paint()
        clearTimeout(this.clock)
        this.clock = setTimeout(() => this.#bars(), colour / 2)
        veil.style.background = this.from
        this.leaving?.cancel()
        this.leaving = veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: colour, easing: EASE })
        try {
            await shown()
            if (run !== this.#run) return
            await lay()
            if (run !== this.#run) return
            await wait(start + text - performance.now())
        } finally {
            if (run === this.#run) {
                root.classList.remove('blank')
                this.coming = (reader.flow ? reader.flowHost : reader.host).animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, easing: EASE })
            }
        }
        await wait(Math.max(fade, start + colour - performance.now()))
        if (run === this.#run) this.stop()
    }

    /** The phone's clock is black or white and nothing in between, so it changes when the page is half-way. */
    #bars() {
        clearTimeout(this.clock)
        this.clock = 0
        this.reader.bars()
    }

    stop() {
        this.#run = null
        if (this.clock) this.#bars()
        this.reader.root.classList.remove('blank')
        this.#mark(false)
        for (const a of [this.leaving, this.coming]) a?.cancel()
        this.reader.settled()
    }
}
