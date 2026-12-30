// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Highlights, search hits and the text selection, drawn behind the words; the sign of a note above them.
// `dot` is the colour in menus and lists. On the page it depends on the theme: highlights.js.
export const COLORS = [
    { id: 'yellow', name: 'Yellow', dot: '#ffd60a' },
    { id: 'green', name: 'Green', dot: '#7ed957' },
    { id: 'blue', name: 'Blue', dot: '#6cb8ff' },
    { id: 'pink', name: 'Pink', dot: '#ff8fb0' },
    { id: 'purple', name: 'Purple', dot: '#b99bff' },
]
export const UNDERLINE = { id: 'underline', name: 'Underline', light: '#ff3b30', dark: '#ff6961', dot: '#ff3b30' }
export const colorOf = id => id === 'underline' ? UNDERLINE : COLORS.find(c => c.id === id) ?? COLORS[0]

const box = (r, cls, bg) => {
    const d = document.createElement('div')
    d.className = 'mark ' + cls
    d.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;background-color:${bg}`
    return d
}

/** The sign of a note, 23 wide: a grey disc with a light ring and three lines of writing. */
export const NOTE = { size: 23, disc: '#6d6d73', light: '#f3f3f5', ring: 9.9, lines: 'M7.4 8.6h8.2M7.4 11.5h8.2M7.4 14.4h4.9' }
const TOUCH = 46 // so much around it opens the highlight
const sign = (x, y) => {
    const { size, disc, light, ring, lines } = NOTE, r = size / 2, d = document.createElement('div')
    d.className = 'pin'
    d.style.cssText = `left:${x - r}px;top:${y - r}px`
    d.innerHTML = `<svg viewBox="0 0 ${size} ${size}" fill="none" stroke="${light}" stroke-width="1.5" stroke-linecap="round">`
        + `<circle cx="${r}" cy="${r}" r="${r}" fill="${disc}" stroke="none"/><circle cx="${r}" cy="${r}" r="${ring}"/><path d="${lines}"/></svg>`
    return d
}

/** Redraws a chapter's highlights; remembers their boxes for hit testing. */
export const drawHighlights = (view, list, style, flash) => {
    const out = [], pins = [], words = []
    view.marks = []
    const ground = (id, a, b) => {
        const { ground, ink } = style.marks[id]
        if (ink) words.push({ id, a, b, ink })
        return ground
    }
    for (const hl of list) {
        if (hl.s !== view.index) continue
        const c = colorOf(hl.color), rects = view.rects(hl.a, hl.b)
        if (c === UNDERLINE) {
            const red = c[style.dark ? 'dark' : 'light']
            for (const r of rects) out.push(box({ ...r, y: r.y + r.h - Math.max(3, r.h * .16), h: 2 }, 'underline', red))
        } else if (rects.length) {
            const bg = ground(c.id, hl.a, hl.b)
            for (const r of rects) out.push(box({ x: r.x - 1, y: r.y, w: r.w + 2, h: r.h }, '', bg))
        }
        if (hl.note && rects.length) {
            // just above the first letter, which in an Arabic line stands on the right
            const [f] = rects, x = view.rtl ? f.x + f.w : f.x, y = f.y - 5
            pins.push(sign(x, y))
            view.marks.push({ hl, rects: [{ x: x - TOUCH / 2, y: y - TOUCH / 2, w: TOUCH, h: TOUCH }], note: true })
        }
        view.marks.push({ hl, rects })
    }
    if (flash) {
        const bg = ground('found', flash.a, flash.b)
        for (const r of view.rects(flash.a, flash.b)) out.push(box({ x: r.x - 2, y: r.y, w: r.w + 4, h: r.h }, 'found', bg))
    }
    view.hl.replaceChildren(...out)
    view.pins.replaceChildren(...pins)
    view.colour(words)
}

export const markAt = (view, x, y) => {
    const inside = (r, p) => x >= r.x - p && x <= r.x + r.w + p && y >= r.y - p && y <= r.y + r.h + p
    const list = view.marks ?? []
    const far = ({ rects: [r] }) => Math.hypot(x - r.x - r.w / 2, y - r.y - r.h / 2)
    return (list.filter(m => m.note && inside(m.rects[0], 0)).sort((a, b) => far(a) - far(b))[0]
        ?? [...list].reverse().find(m => !m.note && m.rects.some(r => inside(r, 3))))?.hl ?? null
}

/** The reader's text selection with its two drag handles. */
export class Selection {
    constructor(stage, { onchange, onmove, haptic }) {
        this.stage = stage // Pager or Flow
        this.onchange = onchange
        this.onmove = onmove
        this.haptic = haptic
    }
    get active() { return !!this.view }
    get text() { return this.view ? this.view.textBetween(this.a, this.b) : '' }

    /** Marks the word at an offset, or exactly { a, b }. */
    start(view, offset, exact) {
        const w = exact ? { start: exact.a, end: exact.b } : view.wordAt(offset)
        if (!w) return false
        this.clear()
        this.view = view
        this.a = w.start
        this.b = w.end
        this.anchor = w
        this.layer = document.createElement('div')
        this.layer.className = 'sel'
        view.el.insertBefore(this.layer, view.frame)
        this.knobs = ['a', 'b'].map(end => {
            const k = document.createElement('div')
            k.className = 'knob ' + end
            k.append(document.createElement('i'))
            k.addEventListener('pointerdown', e => this.#grab(e, end, k))
            view.el.append(k)
            return k
        })
        this.#draw()
        return true
    }

    /** Extends word by word while the first long press is still held. */
    extendTo(x, y) {
        const at = this.stage.at(x, y)
        if (!at || at.view !== this.view) return
        const o = at.view.caretAt(at.x, at.y)
        const w = o == null ? null : at.view.wordAt(o) ?? { start: o, end: o }
        if (!w) return
        const a = Math.min(this.anchor.start, w.start), b = Math.max(this.anchor.end, w.end)
        if (a === this.a && b === this.b) return
        this.a = a
        this.b = b
        this.haptic?.()
        this.#draw()
    }

    #grab(e, end, knob) {
        e.preventDefault()
        e.stopPropagation()
        knob.setPointerCapture(e.pointerId)
        const r = this.view.rects(this.a, this.b)
        const line = end === 'a' ? r[0] : r[r.length - 1]
        const host = this.view.el.getBoundingClientRect()
        const hx = host.left + (end === 'a' ? line.x : line.x + line.w), hy = host.top + line.y + line.h / 2
        const dx = e.clientX - hx, dy = e.clientY - hy
        this.onmove?.(true)
        let hold = 0
        const mv = ev => {
            const at = this.stage.at(ev.clientX - dx, ev.clientY - dy)
            if (!at || at.view !== this.view) return
            const { m } = this.view
            let { x, y } = at
            if (this.view.flow === 'paged') {
                y = Math.max(m.top + 2, Math.min(m.top + m.ph - 2, y))
                // resting in the outer corner carries the selection to the next page
                const corner = end === 'b' && ev.clientY > innerHeight - m.bottom * 1.15
                if (corner && !hold) hold = setTimeout(() => { hold = 0; this.onedge?.(1) }, 700)
                else if (!corner) { clearTimeout(hold); hold = 0 }
            }
            const o = this.view.caretAt(x, y)
            if (o == null) return
            const a = end === 'a' ? Math.min(o, this.b - 1) : this.a
            const b = end === 'b' ? Math.max(o, this.a + 1) : this.b
            if (a === this.a && b === this.b) return
            this.a = a
            this.b = b
            this.#draw()
        }
        const up = () => {
            clearTimeout(hold)
            knob.removeEventListener('pointermove', mv)
            knob.removeEventListener('pointerup', up)
            knob.removeEventListener('pointercancel', up)
            this.onmove?.(false)
        }
        knob.addEventListener('pointermove', mv)
        knob.addEventListener('pointerup', up)
        knob.addEventListener('pointercancel', up)
    }

    #draw() {
        const rects = this.rects = this.view.rects(this.a, this.b)
        this.layer.replaceChildren(...rects.map(r => box(r, '', 'var(--selection)')))
        if (!rects.length) return
        const f = rects[0], l = rects[rects.length - 1]
        const put = (k, x, r) => { k.style.cssText = `left:${x}px;top:${r.y}px;height:${r.h}px` }
        put(this.knobs[0], f.x, f)
        put(this.knobs[1], l.x + l.w, l)
        this.onchange?.()
    }

    /** Bounding box on screen of the selected lines that are visible. */
    screenRect() {
        const host = this.view.el.getBoundingClientRect()
        const vis = this.rects.map(r => ({ left: host.left + r.x, top: host.top + r.y, right: host.left + r.x + r.w, bottom: host.top + r.y + r.h }))
            .filter(r => r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight)
        if (!vis.length) return { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2 }
        return {
            left: Math.min(...vis.map(r => r.left)), right: Math.max(...vis.map(r => r.right)),
            top: Math.min(...vis.map(r => r.top)), bottom: Math.max(...vis.map(r => r.bottom)),
        }
    }

    /** The words stay marked, but nobody can change them: while something about them is open. */
    hold() { for (const k of this.knobs) k.remove() }

    clear() {
        if (!this.view) return
        this.layer.remove()
        for (const k of this.knobs) k.remove()
        this.view = null
        this.rects = []
    }
}
