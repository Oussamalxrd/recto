// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What Recto's own clock and battery say and where they stand. Only sums, so that the tests can go through every kind of
// screen; topbar.js draws them.

export const LOW = 15 // per cent: from here on the battery is red, and shows by itself

/** The time as the phone writes it, and in words that are clear to a screen reader. */
export const timeOf = ({ hour, minute, h24 }) => {
    const mm = String(minute).padStart(2, '0')
    if (h24) return { text: `${String(hour).padStart(2, '0')}:${mm}`, said: `${hour}:${mm}` }
    const text = `${hour % 12 || 12}:${mm}`
    return { text, said: `${text} ${hour < 12 ? 'AM' : 'PM'}` }
}
export const batterySaid = ({ level, charging }) => `Battery ${level} percent${charging ? ', charging' : level <= LOW ? ', low' : ''}`

/** What is on show for a choice in Settings. A low battery comes along by itself. */
export const parts = (choice, { level, charging }) => ({
    clock: choice === 'both' || choice === 'clock',
    battery: level != null && (choice === 'both' || choice === 'battery' || level <= LOW && !charging),
})

const GAP = 8 // px between either of them and a camera, or the other one
/**
 * How far from the left clock and battery begin, on a line of height h round y. left, right: what stays free at the sides;
 * clock, battery: their widths, 0 for one that isn't there; holes: [left, top, right, bottom] of every camera. Whatever a
 * camera would cover moves inwards, beside it. null for one that has no room.
 */
export const seat = ({ W, y, h, left, right, clock = 0, battery = 0, holes = [] }) => {
    const near = holes.filter(([, top, , bottom]) => bottom > y - h / 2 - 2 && top < y + h / 2 + 2)
    const beside = (x, w, past) => {
        for (let i = 0; i <= near.length; i++) {
            const hole = near.find(([l, , r]) => r > x - GAP && l < x + w + GAP)
            if (!hole) break
            x = past(hole)
        }
        return x
    }
    const from = left, to = W - right - battery
    let a = clock ? beside(from, clock, ([, , r]) => r + GAP) : null
    let b = battery ? beside(to, battery, ([l]) => l - GAP - battery) : null
    if (a !== null && a + clock > W - right) a = null
    if (b !== null && b < left) b = null
    if (a !== null && b !== null && a + clock + GAP > b) { if (a !== from && b === to) a = null; else b = null }
    return { clock: a, battery: b }
}
