// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The sentence round a highlight, for lists: only the marked words are kept in the library.

const ROOM = 60, LEAD = 26 // what stands on the first lines; so much of the words before may stay if they would push the marked ones out
const bare = s => s.replace(/\s+/g, '')
const tidy = s => s.replace(/\s+/g, ' ')

/** The text from a to b, tidy, with a space where another paragraph begins. */
export const between = ({ raw, breaks }, a, b) => {
    let lo = 0, hi = breaks.length
    while (lo < hi) { const mid = (lo + hi) >> 1; if (breaks[mid] > a) hi = mid; else lo = mid + 1 }
    let out = '', at = a
    for (; breaks[lo] < b; lo++) { out += raw.slice(at, breaks[lo]) + ' '; at = breaks[lo] }
    return tidy(out + raw.slice(at, b))
}

let cutter = null, language = null
const sentences = (text, lang) => {
    if (!globalThis.Intl?.Segmenter) return [...text.matchAll(/[^.!?؟…]+[.!?؟…]*["”»’)\]]*\s*/g)].map(m => ({ index: m.index, segment: m[0] }))
    if (!cutter || language !== lang) {
        try { cutter = new Intl.Segmenter(lang || undefined, { granularity: 'sentence' }) } catch { cutter = new Intl.Segmenter(undefined, { granularity: 'sentence' }) }
        language = lang
    }
    return [...cutter.segment(text)]
}

/**
 * raw: the text of the chapter; breaks: where its paragraphs begin. Answers { before, own, after }, or null if the
 * chapter doesn't have the marked words at this place: then only what was kept with the highlight is certain.
 */
export const passage = (chapter, a, b, text, lang) => {
    const { raw, breaks } = chapter
    if (!(a >= 0 && b > a && b <= raw.length)) return null
    const own = raw.slice(a, b)
    if (!own.trim() || (text && bare(text) !== bare(own))) return null
    let from = 0, to = raw.length
    for (const at of breaks) { if (at <= a) from = at; else if (at >= b) { to = at; break } }
    from = Math.max(from, a - 1200)
    to = Math.min(to, b + 1200)
    let start = from, end = to
    for (const { index, segment } of sentences(raw.slice(from, to), lang)) {
        const x = from + index, y = x + segment.length
        if (x <= a) start = x
        if (y >= b) { end = y; break }
    }
    let before = between(chapter, start, a).trimStart()
    if (before.length > LEAD && before.length + Math.min(own.length, LEAD) > ROOM) {
        const cut = before.slice(-LEAD), gap = cut.indexOf(' ')
        before = '…' + (gap < 0 || gap > LEAD - 4 ? cut : cut.slice(gap + 1))
    }
    return { before, own: between(chapter, a, b).slice(0, 600), after: own.length > 600 ? '' : between(chapter, b, end).trimEnd().slice(0, 400) }
}
