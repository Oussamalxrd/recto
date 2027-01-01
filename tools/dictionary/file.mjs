// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Writes the dictionary file. What it looks like, and reading it, is in web/js/dictionary/file.js, which the app uses too.
import zlib from 'node:zlib'
import { MAGIC, open } from '../../web/js/dictionary/file.js'
export { open }
const BLOCK = 1 << 17
const enc = new TextEncoder()

/** Not localeCompare: the order has to be the same on every device. */
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0

/** Lines [key, value], or [key, value, weight] with the heaviest of a key first, become blocks. One key never lies in two blocks, or half of it would not be found. */
async function pack(lines, deflate, size) {
    const first = [], jobs = []; let text = '', start, last, plain = 0
    const close = () => { const raw = enc.encode(text); plain += raw.length; first.push(start); jobs.push(deflate(raw)); text = '' }
    for (const [key, value] of lines.sort((a, b) => order(a[0], b[0]) || (b[2] ?? 0) - (a[2] ?? 0) || order(a[1], b[1]))) {
        if (/[\t\n]/.test(key) || value.includes('\n')) throw new Error('a line break in ' + key)
        if (text.length > size && key !== last) close()
        if (!text) start = key
        text += key + '\t' + value + '\n'; last = key
    }
    if (text) close()
    const parts = await Promise.all(jobs) // side by side: it is most of the work
    return { index: { first, length: parts.map(p => p.length) }, parts, plain }
}

/** meta: what the app shows of a dictionary. words and forms: [key, value]. deflate(bytes) packs as hard as it can. */
export async function write({ meta, words, forms, deflate, block = BLOCK }) {
    const w = await pack(words, deflate, block), f = await pack(forms, deflate, block)
    const head = await deflate(enc.encode(JSON.stringify({ meta, words: w.index, forms: f.index })))
    const begin = new Uint8Array(12); begin.set(enc.encode(MAGIC)); new DataView(begin.buffer).setUint32(8, head.length, true)
    const all = [begin, head, ...w.parts, ...f.parts], out = new Uint8Array(all.reduce((n, p) => n + p.length, 0))
    let at = 0; for (const p of all) { out.set(p, at); at += p.length }
    const sum = parts => parts.reduce((n, p) => n + p.length, 0)
    return { bytes: out, sizes: { head: head.length, words: sum(w.parts), forms: sum(f.parts), plain: w.plain + f.plain } }
}

/** Every line of a finished dictionary, in its order: { meta, words: [[key, value]], forms: [[key, value]] }. */
export function everything(bytes) {
    const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(8, true), { meta, words, forms } = JSON.parse(zlib.inflateRawSync(bytes.subarray(12, 12 + size)))
    let at = 12 + size
    const part = ({ length }) => length.flatMap(n => zlib.inflateRawSync(bytes.subarray(at, at += n)).toString().split('\n').slice(0, -1).map(l => { const i = l.indexOf('\t'); return [l.slice(0, i), l.slice(i + 1)] }))
    return { meta, words: part(words), forms: part(forms) }
}
