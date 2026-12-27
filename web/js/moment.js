// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Today's goal is reached in the middle of a book: the title on the page makes room for a message and comes back.
import { db } from './store.js'
import { h, haptic, calm } from './ui.js'
import { CHEER } from './home.js'

/** In milliseconds. Change it here. */
const MOMENT = {
    fade: 350,  // title and message cross over
    stay: 3000, // from the start until the way back begins
}
const wait = ms => new Promise(r => setTimeout(r, ms))

export class Moment {
    /** While it is on, turning pages leave their title out: the message is in its place. */
    on = false
    #run = null

    constructor(reader) {
        this.reader = reader
        this.el = h('div.said', { role: 'status' }) // there from the start, or it is not read out
        reader.root.append(this.el)
    }

    /** Not while a page is turning. */
    async #still(run) {
        const { reader } = this
        while (run === this.#run && (reader.touching || reader.blink.on || reader.pager?.busy || !reader.stage?.loc)) await wait(60)
        return run === this.#run
    }
    #title(on) {
        this.on = !on
        this.reader.root.classList.toggle('saying', !on)
        this.reader.pager?.retitle()
    }

    async show() {
        this.stop()
        const run = this.#run = {}
        if (!await this.#still(run) || !db.goals.on) return
        const { reader, el } = this
        const cross = (e, to) => e?.animate([{ opacity: 1 - to }, { opacity: to }],
            { duration: calm.matches ? CHEER.calm : MOMENT.fade, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'both' }).finished.catch(() => {})
        haptic()
        this.place()
        el.replaceChildren(h('span', { html: '<svg viewBox="0 0 17 17" aria-hidden="true"><circle cx="8.5" cy="8.5" r="8.5"/><path d="M5.2 8.9L7.6 11.6L11.8 5.6"/></svg>' }, 'Today’s reading goal reached'))
        let title = reader.titleCopy() // takes the place of the one on the paper in the same picture
        this.#title(false)
        cross(el.firstChild, 1)
        cross(title?.firstChild, 0)?.then(() => title.remove())
        await wait(MOMENT.stay)
        if (!await this.#still(run)) return
        title = reader.titleCopy()
        reader.root.classList.remove('saying')
        cross(title?.firstChild, 1)
        await cross(el.firstChild, 0)
        if (!await this.#still(run)) return title?.remove()
        this.#title(true)
        title?.remove()
        el.replaceChildren()
    }

    /** Pages without a title of their own need a ground for it. */
    place() {
        const { reader } = this
        this.el.classList.toggle('grounded', !reader.pager || reader.fixed)
        this.el.classList.toggle('left', !!reader.pager && reader.metrics.cols > 1)
    }

    stop() {
        this.#run = null
        this.el.replaceChildren()
        if (this.on) this.#title(true)
    }
}
