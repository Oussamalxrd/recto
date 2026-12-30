// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The dictionary file: one file per language, from which one word can be read without the rest.
//
//   "RECTODI1" | length of the head, 4 bytes, little-endian | head | blocks of words | blocks of forms
//
// Head and blocks are packed one by one (deflate-raw). A block is about 128 KB of lines "key, tab, value", sorted by key.
// The head keeps the first key and the length of every block, so a word costs one read of some 40 KB, its base word another.
// Reading needs nothing but DecompressionStream, which the browser, the web view and Node all have; the bytes come from
// read(from, length), which can be a slice of a Blob, a piece of a download, a file on Android or a file in Node.
// tools/dictionary/file.mjs writes it.
export const MAGIC = 'RECTODI1'
const HEAD = 1 << 14 // read at once: the German head has 12 KB, so one read is enough
const KEPT = 12 // blocks that stay unpacked, a quarter of a megabyte each at most
const dec = new TextDecoder()

const inflate = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())

export async function open(read) {
    const begin = await read(0, HEAD)
    if (begin.length < 12 || dec.decode(begin.subarray(0, 8)) !== MAGIC) throw new Error('not a dictionary')
    const size = new DataView(begin.buffer, begin.byteOffset).getUint32(8, true)
    const { meta, ...index } = JSON.parse(dec.decode(await inflate(12 + size <= begin.length ? begin.subarray(12, 12 + size) : await read(12, size))))
    let at = 12 + size
    for (const part of [index.words, index.forms]) part.at = part.length.map(n => (at += n) - n)
    const kept = new Map() // the last few blocks: a word, its base word and the next one tapped often share them
    const block = (part, i) => {
        const from = part.at[i]; let b = kept.get(from)
        if (!b) { b = read(from, part.length[i]).then(inflate).then(x => dec.decode(x)); b.catch(() => kept.delete(from)) }
        kept.delete(from); kept.set(from, b); if (kept.size > KEPT) kept.delete(kept.keys().next().value)
        return b
    }
    /** Every value under this key; [] if there is none. */
    const find = async (part, key) => {
        let lo = 0, hi = part.first.length - 1
        while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (part.first[mid] <= key) lo = mid; else hi = mid - 1 }
        if (!part.first.length || part.first[lo] > key) return []
        const text = await block(part, lo), out = [], sign = key + '\t'
        for (let i = text.startsWith(sign) ? 0 : text.indexOf('\n' + sign) + 1 || -1; i >= 0 && text.startsWith(sign, i);) {
            const end = text.indexOf('\n', i); out.push(text.slice(i + sign.length, end)); i = end + 1
        }
        return out
    }
    return { meta, word: key => find(index.words, key), form: key => find(index.forms, key) }
}
