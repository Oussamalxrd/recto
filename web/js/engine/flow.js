// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Continuous vertical scrolling through the whole book. Chapters are stacked in
// one native scroller and loaded a few screens ahead of the reader.
import { SectionView } from './section.js'

export class Flow extends EventTarget {
    views = new Map()
    loc = null
    away = false // on the way to a place: what is on the screen until then is no place of the reader's
    #loading = new Map()
    #extending = null

    constructor(host, book) {
        super()
        this.host = host
        this.book = book
        this.order = book.sections.filter(s => s.linear).map(s => s.index)
        this.inner = document.createElement('div')
        this.inner.className = 'flow-inner'
        host.append(this.inner)
        let timer = 0, last = 0
        host.addEventListener('scroll', this.onscroll = e => {
            this.#extend()
            if (e.timeStamp - last > 120) { last = e.timeStamp; this.#track() }
            clearTimeout(timer)
            timer = setTimeout(() => { this.#track(); this.#trim() }, 140)
        }, { passive: true })
    }

    configure({ metrics, style }) {
        if (metrics) this.m = metrics
        if (style) this.style = style
        this.#pad()
    }
    #pad() {
        const { m, lens, host } = this, foot = m.bottom + 40
        this.more = lens ? Math.max(0, host.clientHeight - lens - m.scrollPad - foot) : 0
        this.above = Math.max(m.top - 30, lens ? lens - m.scrollPad : 0)
        this.inner.style.paddingTop = this.above + 'px'
        this.inner.style.paddingBottom = foot + this.more + 'px'
    }
    /** Room before the first line and after the last, so that both reach the lens of the Line Guide at this height; null
     *  without one. The text stays where it is. */
    makeRoom(lens) {
        const y = this.host.scrollTop, before = this.above
        this.lens = lens
        this.#pad()
        if (this.above !== before) this.host.scrollTop = y + this.above - before
    }

    #neighbour(s, d) { return this.order[this.order.indexOf(s) + d] ?? null }

    // A frame that is moved in the page loses its document, so a chapter goes to
    // its final place first and is only let into the layout once it is ready.
    async #load(s, where = 'after') {
        if (this.views.get(s)?.ready) return this.views.get(s)
        if (!this.#loading.has(s)) {
            const v = new SectionView(this.book, s)
            this.views.set(s, v)
            const slot = document.createElement('div')
            slot.className = 'slot waiting'
            v.slot = slot
            this.inner[where === 'before' ? 'prepend' : 'append'](slot)
            this.#loading.set(s, v.load(slot, this.m, this.style, 'scroll')
                .then(async () => {
                    // settings may have changed while the chapter was loading
                    if (!v.dead && (v.m !== this.m || v.style !== this.style)) await v.apply(this.m, this.style, 'scroll')
                    if (!v.dead) this.onview?.(v)
                    return v
                })
                .catch(e => { if (!v.dead) console.warn(e); v.failed = true; return v })
                .finally(() => this.#loading.delete(s)))
        }
        return this.#loading.get(s)
    }

    #range() {
        const loaded = this.order.filter(s => this.views.get(s)?.placed)
        return [loaded[0], loaded[loaded.length - 1]]
    }

    #place(v, where) {
        const { host } = this
        const h = host.scrollHeight, y = host.scrollTop
        v.slot.classList.remove('waiting')
        v.placed = true
        if (where === 'before') host.scrollTop = y + host.scrollHeight - h
    }

    /** Loads the chapters around the screen, one run at a time. */
    #extend(goal) {
        if (this.#extending || !this.loc) return this.#extending
        const run = this.#extending = this.#grow(goal).finally(() => { if (this.#extending === run) this.#extending = null })
        return run
    }
    // On the way to a place it is the room around that place that counts, not around the
    // one still on the screen: too short a page would stop before it gets there.
    async #grow(goal) {
        const { host } = this
        const ahead = host.clientHeight * 2.5
        for (let i = 0; i < 6; i++) {
            const [a, b] = this.#range()
            if (a == null) break
            const next = this.#neighbour(b, 1), prev = this.#neighbour(a, -1)
            const at = goal?.() ?? host.scrollTop
            if (next != null && host.scrollHeight - at - host.clientHeight < ahead) {
                const v = await this.#load(next)
                if (v.dead) break
                this.#place(v, 'after')
            } else if (prev != null && at < ahead) {
                const v = await this.#load(prev, 'before')
                if (v.dead) break
                this.#place(v, 'before')
            } else break
        }
    }
    #clear() {
        for (const v of this.views.values()) { v.slot.remove(); v.destroy() }
        this.views.clear()
        this.#loading.clear()
        this.#extending = null
    }

    // Measured in the layout: on the screen everything is smaller while a book opens.
    #current() {
        const y = this.host.scrollTop + this.m.top
        let best = null
        for (const s of this.order) {
            const v = this.views.get(s)
            if (!v?.placed) continue
            const top = v.slot.offsetTop
            if (top <= y + 1 || !best) best = { v, top: y - top }
            if (top + v.height > y) break
        }
        return best
    }

    #locate() {
        const c = this.#current()
        if (!c) return null
        const y = Math.max(0, c.top)
        return { s: c.v.index, y, k: Math.min(c.v.pages - 1, Math.floor(y / this.m.ph)), o: this.offset(c) }
    }

    /** Where the text is now: while it scrolls, loc is a moment old, and may be in the chapter before. */
    look() {
        const at = this.#locate()
        if (at) this.loc = at
        return !!at
    }
    #track() {
        if (!this.look()) return
        this.dispatchEvent(new CustomEvent('move', { detail: { how: 'turn' } }))
    }

    /** Forgets chapters far behind, but only while nothing is moving. */
    #trim() {
        if (!this.loc || this.#extending) return
        const at = this.order.indexOf(this.loc.s)
        for (const [s, w] of this.views) if (w.placed && Math.abs(this.order.indexOf(s) - at) > 6) {
            const above = this.order.indexOf(s) < at
            const h = this.host.scrollHeight, y = this.host.scrollTop
            w.slot.remove()
            w.destroy()
            this.views.delete(s)
            if (above) this.host.scrollTop = y - (h - this.host.scrollHeight)
        }
    }

    /** The very end of the book is on screen. */
    get atEnd() {
        const { host } = this
        return host.scrollTop >= host.scrollHeight - host.clientHeight - this.more - 4
            && this.#range()[1] === this.order[this.order.length - 1]
    }

    /** First character at the top of the screen. */
    offset(c = this.#current()) {
        if (!c) return 0
        const { v } = c
        const top = Math.max(0, c.top)
        const o = v.caretAt(v.rtl ? this.m.W - this.m.mx - 1 : this.m.mx + 1, top + 6)
        return o ?? Math.round(v.length * top / Math.max(1, v.height))
    }

    view() { return this.loc && this.views.get(this.loc.s) }

    /** word: a place { s, o } that has to be on the screen afterwards. If the target would leave it out, it goes there instead.
     *  Pager.goTo() takes options of its own in the same place, and reader.js calls both alike. */
    async goTo(target, { word } = {}) {
        const token = this.goToken = {}
        this.away = true
        try { await this.#goTo(token, target, word) } finally { if (token === this.goToken) this.away = false }
    }
    async #goTo(token, target, word) {
        const s = this.order.includes(target.s) ? target.s
            : this.order.reduce((a, b) => Math.abs(b - target.s) < Math.abs(a - target.s) ? b : a)
        if (!this.views.get(s)?.placed) {
            this.#clear()
            const v = await this.#load(s)
            if (token !== this.goToken || v.dead) return
            this.#place(v, 'after')
        }
        const v = this.views.get(s)
        let y = 0
        if (target.hash) {
            const el = v.doc.getElementById(target.hash)
            y = el ? el.getBoundingClientRect().top : 0
        } else if (target.o != null) y = target.o > 0 ? v.yOfOffset(target.o) : 0
        else if (target.k) y = target.k * this.m.ph
        this.loc = { s, y, k: Math.floor(y / this.m.ph), o: target.o ?? 0 }
        const goal = () => Math.max(0, v.slot.offsetTop + y - (y > 0 ? this.m.top : 0) + (y > 0 ? 4 : -this.m.top))
        await this.#extending
        await this.#extend(goal)
        if (token !== this.goToken || v.dead) return
        if (word && !this.#holds(goal(), word)) return this.goTo(word)
        this.host.scrollTop = goal()
        this.#track()
        this.#extend()
    }
    /** Whether a place is on the screen, with its whole line, once the text is scrolled to there. */
    #holds(top, { s, o }) {
        const { host, m } = this, v = this.views.get(s)
        if (!v?.placed) return false
        const y = v.slot.offsetTop + this.heightOf(v, o) - Math.min(top, host.scrollHeight - host.clientHeight)
        return y > m.top - 6 && y < host.clientHeight - m.bottom - this.style.fs * 2
    }

    async restyle(o, word) {
        const { s } = this.loc
        this.#clear()
        await this.goTo({ s, o }, { word })
        this.dispatchEvent(new CustomEvent('restyled'))
    }
    async recolour() {
        await Promise.all([...this.views.values()].filter(v => v.ready).map(async v => {
            await v.apply(this.m, this.style, 'scroll')
            if (!v.dead) this.onview?.(v)
        }))
    }

    /** A screenful up or down (volume keys, space bar). */
    async flip(dir) {
        const { host, m } = this
        const max = host.scrollHeight - host.clientHeight
        if (dir > 0 && host.scrollTop >= max - 2 && this.#neighbour(this.#range()[1], 1) == null) {
            this.dispatchEvent(new CustomEvent('edge', { detail: { dir } }))
            return false
        }
        host.scrollBy({ top: dir * (m.H - m.top - 24), behavior: 'smooth' })
        return true
    }

    /** How far the reader has scrolled past a place, in pixels: 0 after a jump to it, less before it, null while its chapter
     *  is not loaded. Asked at every step of a scroll, so it only looks up what the browser knows already. */
    past({ s, o }) {
        const v = this.views.get(s)
        if (!v?.placed) return null
        return this.host.scrollTop + this.m.top - v.slot.offsetTop - this.heightOf(v, o)
    }
    /** Where a place is within its chapter. Finding it costs a little, so the chapter keeps it. */
    heightOf(v, o) {
        if (v.known?.height !== v.height) v.known = { height: v.height, at: new Map() }
        const { at } = v.known
        if (!at.has(o)) at.set(o, o > 0 ? v.yOfOffset(o) : 0)
        return at.get(o)
    }

    at(x, y) {
        for (const v of this.views.values()) {
            if (!v.placed) continue
            const r = v.el.getBoundingClientRect()
            if (y >= r.top && y < r.bottom) return { view: v, x: x - r.left, y: y - r.top }
        }
        return null
    }
    marksChanged() {}
    get busy() { return false }

    destroy() {
        this.host.removeEventListener('scroll', this.onscroll)
        for (const v of this.views.values()) v.destroy()
        this.views.clear()
        this.host.replaceChildren()
    }
}
