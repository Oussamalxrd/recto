// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Full-text search that ignores case, accents and Arabic vowel marks.
import { indexText } from './section.js'
import { between } from './passage.js'

const table = new Map()
const foldChar = c => {
    let f = table.get(c)
    if (f === undefined) {
        if (/[\u0610-\u061a\u064b-\u065f\u0670\u0640\u00ad\u200b-\u200f\u2060\u0300-\u036f]/.test(c)) f = ''
        else if (/\s/.test(c)) f = ' '
        else if (c === '’' || c === '‘') f = '\''
        else if (c === '“' || c === '”') f = '"'
        else if (/[أإآ]/.test(c)) f = 'ا'
        else f = (c.normalize('NFD').replace(/\p{M}/gu, '')[0] ?? c).toLowerCase()[0] ?? c
        table.set(c, f)
    }
    return f
}

export const fold = str => {
    let out = ''
    const map = new Uint32Array(str.length + 1)
    let n = 0
    for (let i = 0; i < str.length; i++) {
        const f = foldChar(str[i])
        // runs of white space match a single space
        if (!f || (f === ' ' && out[n - 1] === ' ')) continue
        map[n++] = i
        out += f
    }
    map[n] = str.length
    return { text: out, map }
}

const BLOCK = 'p,div,li,dt,dd,h1,h2,h3,h4,h5,h6,blockquote,section,article,aside,header,footer,figure,figcaption,td,th,pre,body'
const texts = new WeakMap()
export const sectionText = async (book, index) => {
    let cache = texts.get(book)
    if (!cache) texts.set(book, cache = new Map())
    if (!cache.has(index)) {
        const doc = await book.sectionDocument(index, { measure: true })
        const { nodes, starts } = indexText(doc.body)
        const raw = nodes.map(n => n.data).join('')
        // where another paragraph begins: the text itself doesn't say
        let last = null
        const breaks = starts.filter((_, i) => {
            const block = nodes[i].parentElement.closest(BLOCK), other = block !== last
            last = block
            return other
        })
        cache.set(index, { raw, breaks, ...fold(raw) })
    }
    return cache.get(index)
}

/** Yields { s, start, end, before, match, after } in reading order. */
export async function* search(book, query, signal) {
    const q = fold(query.trim()).text
    if (!q) return
    for (const { index, linear } of book.sections) {
        if (!linear) continue
        await new Promise(r => setTimeout(r))
        if (signal.aborted) return
        let t
        try { t = await sectionText(book, index) } catch { continue }
        for (let at = t.text.indexOf(q); at >= 0; at = t.text.indexOf(q, at + q.length)) {
            const start = t.map[at], end = t.map[at + q.length - 1] + 1
            const a = Math.max(0, start - 46), b = Math.min(t.raw.length, end + 90)
            yield {
                s: index, start, end,
                before: between(t, a, start).replace(a ? /^\S*\s/ : /^/, a ? '…' : ''),
                match: between(t, start, end),
                after: (t.breaks.includes(end) ? ' ' : '') + between(t, end, b).replace(b < t.raw.length ? /\s\S*$/ : /$/, b < t.raw.length ? '…' : ''),
            }
            if (signal.aborted) return
        }
    }
}
