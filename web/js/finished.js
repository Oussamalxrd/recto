// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// When a book was finished. It is one number, as it always was, so a device on 1.3 still
// understands it and hands it on unharmed:
//   a moment        marked just now, or a day chosen by hand (its noon)
//   midYear(year)   only the year is known; no moment is exactly that one
//   1               no date: finished, but it counts for no year
import { save } from './store.js'
import { h, fill, button, menu, sheet, wheel, haptic } from './ui.js'

const UNDATED = 1
const midYear = y => Date.UTC(y, 6, 2, 12)
const yearOnly = t => t === midYear(new Date(t).getUTCFullYear())
const dated = b => b.finished > UNDATED
/** The year a book was read in, or null. */
export const yearOf = b => dated(b) ? new Date(b.finished).getFullYear() : null

/** Day, month and year as the region puts them. */
const order = () => new Intl.DateTimeFormat(undefined, { calendar: 'gregory', day: 'numeric', month: 'long', year: 'numeric' })
    .formatToParts(new Date()).map(p => p.type).filter(t => ['day', 'month', 'year'].includes(t))

export const editFinished = (b, done) => {
    const now = new Date(), thisYear = now.getFullYear()
    let whole = !dated(b) || !yearOnly(b.finished)
    const old = dated(b) && whole ? new Date(b.finished) : null, start = old ?? now
    let y = yearOf(b) ?? thisYear, m = start.getMonth() + 1
    const days = () => new Date(y, m, 0).getDate()
    let d = Math.min(start.getDate(), days())
    const month = new Intl.DateTimeFormat(undefined, { calendar: 'gregory', month: 'long' })
    const wheels = {
        year: wheel({ min: 1900, max: thisYear + 3, value: y, label: 'Year', off: n => n > thisYear, onrest: v => { y = v; follow() } }),
        month: wheel({ max: 12, value: m, label: 'Month', text: n => month.format(new Date(2001, n - 1, 15)),
            off: n => new Date(y, n - 1, 1) > now, onrest: v => { m = v; follow() } }),
        day: wheel({ max: days(), value: d, label: 'Day', off: n => new Date(y, m - 1, n) > now, onrest: v => { d = v } }),
    }
    // no 31 February, and nothing that is still to come
    const follow = () => { wheels.month.refresh(); wheels.day.refresh(days()) }
    const row = h('div.date-wheels')
    const lay = () => fill(row, h('div.date-band'), (whole ? order() : ['year']).map(k => { wheels[k].classList.add(k); return wheels[k] }))
    lay()

    const set = t => { haptic(); b.finished = t; save(); s.close(); done() }
    const chosen = () => {
        for (const k of ['year', 'month', 'day']) wheels[k].stop() // a wheel may still be turning; each limits the next
        if (!whole) return midYear(y)
        if (old && old.getFullYear() === y && old.getMonth() === m - 1 && old.getDate() === d) return b.finished
        return Math.min(Date.now(), +new Date(y, m - 1, d, 12, 0, 0, 1))
    }
    const look = v => { whole = v; lay(); if (v) follow() }
    const s = sheet({ title: 'Edit Finished Date', cls: 'date', left: h('span'), right: button('close', 'Close', () => s.close(), 'round.glass'),
        body: [h('div.date-row', row, button('more', 'Full date or only the year', e => menu({ anchor: e.currentTarget, morph: true, roomy: true, items: [
            { label: 'Full Date', checked: whole, action: () => look(true) },
            { label: 'Year Only', checked: !whole, action: () => look(false) }] }), 'round.fill')),
        h('button.wide.main', { type: 'button', onclick: () => set(chosen()) }, 'Done'),
        h('button.date-none', { type: 'button', onclick: () => set(UNDATED) }, 'Don’t Set Date')],
        onclose: () => { for (const w of Object.values(wheels)) w.stop() } })
}
