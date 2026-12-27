// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Where the text goes on a screen: one page or two, the margins, the room above and below. All in CSS pixels.
import { BASE_SIZE } from './style.js'

/** Lower than this is a phone on its side, or a small window: every line counts there. */
export const LOW = 500

const ROOM = 54, LOW_ROOM = 32 // above and below the text, beside what the phone keeps for its bars
const LINES = 10 * BASE_SIZE * 1.5 + 1 // what has to fit on a low screen at the normal size
const LINE = 36, LOW_LINE = 40 // the longest line, in letters' sizes: longer ones are hard to read

/**
 * side: what a camera or the phone's buttons take at the side, the larger of the two: the text stays in the middle whichever
 * way the phone is turned. whole: rounds down to whole pixels of the device, so that every page starts on one.
 */
export const layOut = ({ W, H, sat, sab, side = 0, paged, style, whole = Math.floor }) => {
    const low = paged && H < LOW
    const cols = paged && W >= 720 && W > H * 1.05 && (low ? style.columnsLow : style.columns) ? 2 : 1
    const least = Math.max(16, side + 12), longest = Math.max(560, style.fs * (low ? LOW_LINE : LINE))
    let top = sat + ROOM, bottom = sab + ROOM
    if (low) {
        // the bars are only there together with the controls, so the text may come a little closer to them
        const over = Math.max(0, sat + sab + 2 * LOW_ROOM + LINES - H) / 2
        top = Math.max(12, sat - over) + LOW_ROOM
        bottom = Math.max(12, sab - over) + LOW_ROOM
    }
    top = Math.floor(top)
    bottom = Math.floor(bottom)
    // on a low screen the round buttons stand beside the text, pushed inwards by the camera: half of its strip keeps them off
    let mx = Math.round(Math.max(least, W / cols * style.margin / 100 * (cols > 1 ? 1.35 : 1) + (low ? side / 2 : 0))), gap = 2 * mx
    if (cols > 1) {
        // the gap in the middle is narrower than the two margins together, but never than one: the next page would look in
        const narrower = m => Math.max(0, whole(m * .7))
        const wide = m => (W - 4 * m + narrower(m)) / 2
        if (wide(mx) > longest) mx = Math.round((W - 2 * longest) / 3.3)
        gap = 2 * mx - narrower(mx)
    } else if (W - 2 * mx > longest) {
        mx = Math.round((W - longest) / 2)
        gap = 2 * mx
    }
    const colW = (W - 2 * mx - (cols - 1) * gap) / cols
    return { W, H, sat, sab, low, cols, mx, gap, colW, top, bottom, ph: H - top - bottom, scrollPad: 28,
        step: cols * (colW + gap), // from one page, or pair of pages, to the next
        head: low ? top - 20 : sat + 24, foot: low ? bottom - 20 : sab + 24 } // the middle of title and page number
}
