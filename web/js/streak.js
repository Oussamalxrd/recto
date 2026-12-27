// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Days in a row on which the reading goal was reached, and the page that shows them large.
import { db, today } from './store.js'
import { goalOn } from './sync/state.js'
import { h, haptic, calm } from './ui.js'
import { shareText } from './reader.js'
import { many, raise } from './goal.js'
import { PAGE } from './home.js'

/** A day counts with the goal it had. */
export const full = day => (db.log[day] ?? 0) >= (day === today() ? db.goals.daily : goalOn(db, day)) * 60

export const streak = () => {
    const hit = d => full(today(d))
    const d = new Date(), done = hit(d)
    let n = 0
    if (!done) d.setDate(d.getDate() - 1)
    while (hit(d) && n < 5000) { n++; d.setDate(d.getDate() - 1) }
    // longest run on record
    const days = Object.keys(db.log).filter(full).sort()
    let best = 0, run = 0, prev = null
    for (const k of days) {
        const t = new Date(k + 'T12:00')
        run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1
        best = Math.max(best, run)
        prev = t
    }
    return { now: n, best: Math.max(best, n), done }
}

/** One day is no streak yet: until the second, the page shows the record. */
const words = ({ now, best, done }) => {
    if (!best) return { n: 0, title: 'Reading Streak', text: 'Reach your goal today to start.' }
    if (now > 1 && now < best) return { n: now, title: 'Reading Streak', text: done ? 'Come back tomorrow to keep it going.' : 'Reach your goal today to keep it going.' }
    return { n: best, title: 'Longest Streak', text: now > 1 ? 'This is your best one yet.' : !now ? 'Read today to start a new one.'
        : `Reach your goal ${done ? 'tomorrow' : 'today'} too, and a new streak begins.` }
}

export const streakPage = () => {
    haptic()
    const state = streak(), { n, title, text } = words(state), days = many(n, 'day')
    const number = h('strong', String(n))
    const face = h('div.goal-face.done', h('div.tick', { role: 'img', 'aria-label': days, style: { '--digits': n > 999 ? 4.3 : 3 } }, number),
        h('h2', title), h('p.sum', days), h('p', text))
    raise('Reading Streak', face, h('div.goal-foot.alone', h('button.keep', { type: 'button', disabled: !n, onclick: () => {
        haptic()
        shareText(title === 'Longest Streak' ? `My longest reading streak: ${days}.` : `I’ve reached my reading goal ${days} in a row.`)
    } }, h('span', 'Share'))))
    if (calm.matches || !n) return
    let t0
    const step = t => {
        const p = Math.min(1, (t - (t0 ??= t)) / PAGE.count)
        number.textContent = String(Math.round(n * (1 - (1 - p) ** 3)))
        if (p < 1 && number.isConnected) requestAnimationFrame(step)
    }
    number.textContent = '0'
    requestAnimationFrame(step)
}
