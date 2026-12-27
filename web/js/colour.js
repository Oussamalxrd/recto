// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The colour of the goals and of the small things to tap, chosen by the reader. What each one looks like stands at the top
// of app.css; here is only which one is on.
import { db, save } from './store.js'
import { h, choice } from './ui.js'

const COLOURS = { blue: 'Blue', pink: 'Pink', purple: 'Purple', green: 'Green', orange: 'Orange' }
const FADE = 300 // milliseconds, as .recolour in app.css

const root = document.documentElement
const chosen = () => Object.hasOwn(COLOURS, db.prefs.colour) ? db.prefs.colour : 'blue'
let timer = 0

export const colour = {
    show() { root.dataset.colour = chosen() },
    set(id) {
        if (id === chosen()) return
        db.prefs.colour = id
        save()
        root.classList.add('recolour') // only now: everything would fade at every start too
        this.show()
        clearTimeout(timer)
        timer = setTimeout(() => root.classList.remove('recolour'), FADE + 50)
    },
}

/** The colour of the goals as a number, 0xRRGGBB, for what Android draws. Not asked of the page itself: there it may be fading. */
export const goalColour = () => {
    const probe = h('i', { hidden: true, 'data-colour': chosen() })
    root.append(probe)
    const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')
    c.fillStyle = getComputedStyle(probe).getPropertyValue('--goal')
    probe.remove()
    c.fillRect(0, 0, 1, 1)
    const [r, g, b] = c.getImageData(0, 0, 1, 1).data
    return r << 16 | g << 8 | b
}

/** Five dots, a ring around the chosen one. */
export const hues = () => choice('div.hues', 'Colour', Object.fromEntries(Object.entries(COLOURS).map(([id, name]) =>
    [id, h('button', { 'aria-label': name, 'data-colour': id })])), chosen, id => colour.set(id))
