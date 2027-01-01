// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What the dictionaries from one language into another (pairs.mjs) need of an edition of Wiktionary, in files of its own, so that
// its source, up to 3 GB packed, is read only once:
//   <edition>-<code>.jsonl.gz    its entries of another language, whole
//   <edition>-tables.jsonl.gz    of its own language only { word, pos, tags, translations }, and only translations into ours
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { once } from 'node:events'

export const OURS = ['en', 'ar', 'fr', 'de']
const EDITIONS = ['en', 'fr', 'de']

/** The lines of a packed file. Not with readline, which also ends one at U+2028, and that stands inside some sentences. */
async function* input(file) {
    const gz = zlib.createGunzip({ chunkSize: 1 << 20 }), src = fs.createReadStream(file, { highWaterMark: 1 << 20 }); src.on('error', e => gz.destroy(e)); src.pipe(gz)
    let rest = []
    for await (const piece of gz) {
        let at = 0
        for (let end; (end = piece.indexOf(10, at)) >= 0; at = end + 1) { const part = piece.subarray(at, end); yield (rest.length ? Buffer.concat([...rest, part]) : part).toString(); rest = [] }
        if (at < piece.length) rest.push(Buffer.from(piece.subarray(at)))
    }
    if (rest.length) yield Buffer.concat(rest).toString()
}
const output = file => {
    const gz = zlib.createGzip({ level: 4 }), to = fs.createWriteStream(file + '.part'); gz.pipe(to); let text = ''
    const put = async last => { const t = text; text = ''; if (t && !gz.write(t) && !last) await once(gz, 'drain') }
    return { line: async o => { text += (typeof o === 'string' ? o : JSON.stringify(o)) + '\n'; if (text.length > 1 << 20) await put() },
        end: async () => { await put(true); gz.end(); await once(to, 'close'); const { mtime } = fs.statSync(file + '.part'); fs.renameSync(file + '.part', file); return mtime } }
}
/** Translations stand under the word, or under one of its meanings. */
const translations = e => [...e.translations ?? [], ...(e.senses ?? []).flatMap(s => (s.translations ?? []).map(t => ({ sense: s.glosses?.at(-1), ...t })))]
    .flatMap(t => { const code = t.lang_code ?? t.code; return OURS.includes(code) && code !== e.lang_code && t.word ? [{ c: code, w: t.word, s: t.sense, i: t.sense_index, t: t.tags, r: t.raw_tags, n: t.note }] : [] })

/** Makes those of an edition that are missing. They keep the date of their source. */
export async function slices(folder, edition) {
    const source = path.join(folder, 'source', edition + '-extract.jsonl.gz'), to = path.join(folder, 'source', 'slices'), name = n => path.join(to, `${edition}-${n}.jsonl.gz`)
    const others = OURS.filter(c => c !== edition), all = [...others, 'tables']
    if (all.every(n => fs.existsSync(name(n)))) return
    if (!fs.existsSync(source)) throw new Error('Missing: ' + source)
    fs.mkdirSync(to, { recursive: true })
    const out = Object.fromEntries(all.map(n => [n, output(name(n))])), sign = new RegExp(`"lang_code": ?"(?:${OURS.join('|')})"`), count = {}
    for await (const l of input(source)) {
        if (!sign.test(l)) continue
        const e = JSON.parse(l), c = e.lang_code
        if (others.includes(c)) { await out[c].line(l); count[c] = (count[c] ?? 0) + 1 } else if (c === edition) {
            const t = translations(e); if (!t.length) continue
            await out.tables.line({ word: e.word, pos: e.pos, pos_title: e.pos_title, tags: e.tags, senses: (e.senses ?? []).map(s => s.glosses?.at(-1)).filter(Boolean).slice(0, 40), translations: t }); count.tables = (count.tables ?? 0) + 1
        }
    }
    const { atime, mtime } = fs.statSync(source)
    for (const n of all) { await out[n].end(); fs.utimesSync(name(n), atime, mtime) }
    return count
}
export async function* slice(folder, edition, what) {
    for await (const l of input(path.join(folder, 'source', 'slices', `${edition}-${what}.jsonl.gz`))) yield JSON.parse(l)
}
