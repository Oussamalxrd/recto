// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Makes the dictionary of one language for Look Up out of Wiktionary, which https://kaikki.org has taken apart already.
//
//   node tools/dictionary.mjs de                 builds %LOCALAPPDATA%/recto-dictionaries/de.dictionary
//   node tools/dictionary.mjs de verwirrt ging   looks words up in it, as the app does
//   node tools/dictionary.mjs de-en              the same, explained in another language: dictionary/pairs.mjs, out of de.dictionary
// Languages: de, en, fr, es, ar. Each is made out of the Wiktionary that is written in it, but Arabic, which the English one explains,
// and the Spanish words the Spanish one has no page of, or one that doesn't say what they mean.
//
// The source is downloaded by hand to recto-dictionaries/source: https://kaikki.org/dictionary/rawdata.html, "de-extract.jsonl.gz",
// "fr-extract.jsonl.gz", "es-extract.jsonl.gz", and for English and Arabic "raw-wiktextract-data.jsonl.gz" (3 GB), kept as "en-extract.jsonl.gz",
// with curl -R, which keeps its date: that one goes into the dictionary.
// For ar-de and ar-fr also FreeDict Arabic-English, unpacked to source/freedict/ara-eng: https://download.freedict.org/dictionaries/ara-eng/
// It is read packed, line by line. Nothing of this goes into the project folder or into Git: the texts are Wiktionary's, under
// CC BY-SA 4.0 and not under Recto's licence. What the licence asks for stands in the head of the file (meta).
// dictionary/file.mjs writes the file, source.mjs is what is taken from an entry, languages.mjs what differs, link.mjs form to base word.
// Reading the file and finding a word is the app's own code, web/js/dictionary.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import readline from 'node:readline'
import crypto from 'node:crypto'; import { pathToFileURL } from 'node:url'; import { promisify } from 'node:util'
import { write, open } from './dictionary/file.mjs'; import { reader } from './dictionary/source.mjs'
import { link } from './dictionary/link.mjs'; import { languages } from './dictionary/languages.mjs'
import { find } from '../web/js/dictionary/find.js'; import { languageFor, partsOfId } from '../web/js/dictionary/languages.js'; import { buildPair } from './dictionary/pairs.mjs'

export const folder = path.join(process.env.LOCALAPPDATA ?? path.join(process.env.HOME ?? '.', '.cache'), 'recto-dictionaries')

const deflate = b => promisify(zlib.deflateRaw)(b, { level: 9, memLevel: 9 })

const SAYS = 750 // from this weight a little word has a meaning of its own: "them" is asked for, the "times" of "two times two" hardly
const LEADS = 1.5 // so many times the weight of a word its likeness of a form has to have to go before it
/**
 * The more there is about a word, the likelier it is meant: into how many languages it is translated, how many words are made of it,
 * how many meanings it has. Little words count more, and what is out of use hardly.
 */
export const weigh = (raw, entry, lang) => {
    const n = (raw.translations?.length ?? 0) + Math.min(30, lang.made?.(raw) ?? raw.derived?.length ?? 0) + 3 * entry.s.length
    const gone = entry.s.every(m => m.l?.some(l => lang.gone.test(l)))
    const adjective = entry.k === 'a' ? lang.adjective ?? 2 : 1 // "bon" is a paper, too
    return n * (lang.order?.(raw) ?? 1) * adjective * (lang.usual?.[entry.w] === entry.p ? 50 : 1) * (lang.little.test(entry.p) ? 30 : 1) * (gone ? .1 : 1)
}

/** entries: an (async) iterable of wiktextract's entries, of any language; more: of another edition, for words and meanings this one doesn't have. */
export async function build(entries, lang, { date = '', block, more } = {}) {
    if (lang.build) return lang.build(entries, lang, { date, block, write, deflate })
    const read = reader(lang), words = [], known = new Map, links = new Map; let lines = 0
    const little = new Set // words that hold a sentence together: "them" is no form of "it"
    const aside = [], empty = new Map // entries that only name another word; pages without a meaning
    const weights = new Map // how much a word is asked for, as far as Wiktionary shows it; only a ranked dictionary has them
    const keep = (entry, raw, weight) => { const key = lang.fold(entry.w), big = lang.capital(entry.w); words.push([key, JSON.stringify(entry), weight && weight - lines * 1e-9, entry.w + '\t' + entry.p, raw.translations?.length ?? 0]); known.set(key, (known.get(key) ?? 0) | (big ? 2 : 1)) }
    for await (const raw of entries) {
        if (raw.lang_code !== lang.code) continue
        lines++
        const e = lang.prepare?.(raw) ?? raw, all = read.entry(e) ?? null, entry = e.only ? null : all, weight = entry && lang.ranked ? weigh(raw, entry, lang) : undefined
        if (all && !entry) aside.push([all, raw])
        if (more && e.blank) { const l = empty.get(raw.word); if (l) l.push([e, raw]); else empty.set(raw.word, [[e, raw]]) }
        if (weight >= SAYS && lang.little.test(entry.p)) little.add(entry.w)
        if (weight) for (const k of [entry.w, entry.w + '\t' + (entry.k ?? (lang.noun.test(entry.p) ? 'n' : ''))]) weights.set(k, Math.max(weights.get(k) ?? 0, weight))
        // of the same weight, the one that comes first in Wiktionary stays the first
        if (entry) keep(entry, raw, weight)
        for (const f of read.forms(e)) {
            let of = links.get(f.form); if (!of) links.set(f.form, of = new Map)
            const id = f.base + '\t' + f.kind; let l = of.get(id); if (!l) of.set(id, l = { base: f.base, kind: f.kind, participle: false, old: true, spare: true, loose: true, what: new Set })
            l.participle ||= !!f.participle; l.old &&= !!f.old; l.spare &&= !!f.spare; l.loose &&= !!f.loose; if (f.what) l.what.add(f.what)
        }
    }
    let explained = 0, added = 0
    const fresh = new Map // words only the other edition has: [its page, what it says]
    if (more) {
        for (const w of [...empty.keys()]) if (known.get(lang.fold(w)) & (lang.capital(w) ? 2 : 1)) empty.delete(w)
        const found = new Map
        for await (const raw of more) {
            if (raw.lang_code !== lang.code) continue
            const page = empty.get(raw.word)?.find(([e]) => e.pos === raw.pos), other = !page && !(known.get(lang.fold(raw.word)) & (lang.capital(raw.word) ? 2 : 1)) && lang.added(raw), says = (page || other) && lang.explain(raw); if (!says?.length) continue
            if (other) { const id = other.word + '\t' + other.pos_title, there = fresh.get(id); if (there) { there[1].push(...says); there[0].forms.push(...other.forms) } else fresh.set(id, [other, says]); continue }
            const there = found.get(page); if (there) there.push(...says); else found.set(page, says)
        }
        for (const [[e, raw], s] of found) {
            const entry = read.entry({ ...e, senses: [{ glosses: ['–'] }] }); if (!entry) continue
            Object.assign(entry, { s, e: lang.other.code }); explained++; lines++
            const weight = weigh(raw, entry, lang); weights.set(entry.w, weight); weights.set(entry.w + '\t' + (entry.k ?? (lang.noun.test(entry.p) ? 'n' : '')), weight)
            keep(entry, raw, weight)
        }
    }
    if (lang.ranked) {
        // nouns of the same spelling stay together, in Wiktionary's order, unless one is translated far more often than the one before
        // it: "palais" is a palace first and then a palate. None at all says nothing, for they may all stand under the last one.
        const same = new Map
        for (const w of words) {
            const all = same.get(w[3]); if (!all) { same.set(w[3], [w]); continue }
            let i = all.length; while (i && all[i - 1][4] && w[4] > 1.5 * all[i - 1][4]) i--
            all.splice(i, 0, w)
        }
        for (const all of same.values()) { const most = Math.max(...all.map(w => w[2])); all.forEach((w, i) => { w[2] = most - i * 1e-6 }) }
    }
    const has = w => known.get(lang.fold(w)) & (lang.capital(w) ? 2 : 1)
    /** zappelnden → zappelnd → zappeln: a base word without an entry leads on to its own. */
    const bases = (form, seen = []) => {
        const out = []
        for (const l of links.get(form)?.values() ?? []) {
            if (l.spare && has(form)) continue
            if (has(l.base)) out.push(l)
            else if (!seen.includes(l.base) && seen.length < 4) for (const m of bases(l.base, [...seen, form])) if (!lang.ranked || !m.kind || !l.kind || m.kind === l.kind) out.push({ ...m, ...lang.ranked && { kind: m.kind || l.kind }, far: true, participle: l.participle || m.participle, old: l.old || m.old, what: m.participle || !l.what.size ? m.what : l.what })
        }
        return out
    }
    // "Diminutivo de casa": casa says more. But if there is no such page, this is all there is to say
    for (const [entry, raw] of aside) if (!bases(entry.w).length) keep(entry, raw, weigh(raw, entry, lang))
    const weight = l => ((l.kind || !l.old ? weights.get(l.base + '\t' + l.kind) : undefined) ?? weights.get(l.base) ?? 0) * (lang.seldom?.test(lang.relations([...l.what])) ? .05 : 1)
    const relations = [''], number = new Map([['', 0]]), forms = new Map; let lost = 0
    for (const form of links.keys()) {
        const all = bases(form), key = lang.fold(form); if (!all.length && !has(form)) lost++
        for (const l of all) {
            const what = lang.relations([...l.what]); if (!number.has(what)) { number.set(what, relations.length); relations.push(what) }
            const capitalForm = lang.capital(form), capitalBase = lang.capital(l.base), base = lang.fold(l.base)
            if (key === base && capitalForm === capitalBase) continue
            if (lang.ranked && !l.kind && all.some(o => o.kind === 'v' && o.base === l.base && !(l.old && o.old))) continue // "est" is the verb être, not the noun, too
            const plain = o => o.what.size === 1 && o.what.has(lang.old)
            if (lang.ranked && l.old && plain(l) && all.some(o => o.old && o.base === l.base && !plain(o))) continue // "British spelling" says more than "variant"
            const heavy = lang.ranked && !lang.shy?.has(form) && (l.kind === 'v' || !little.has(form)) && !l.old && !l.loose && weight(l) > LEADS * (l.what.has('comparative') ? 4 : 1) * (weights.get(form) ?? Infinity)
            const id = [key, base, capitalForm, capitalBase, l.kind].join('\t'), there = forms.get(id)
            if (!there || there[2] && !l.far) forms.set(id, [key, link(key, base, { capitalForm, capitalBase, participle: l.participle, old: l.old, lead: heavy, kind: l.kind, relation: number.get(what) }), l.far, lang.ranked ? weight(l) : 0])
        }
    }
    // these come last, and only where the app finds nothing so far, so that what it finds in this edition stays as it is
    if (fresh.size) {
        const table = rows => { const m = new Map; for (const [k, v] of rows.sort((a, b) => b[2] - a[2])) { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]) } return async k => m.get(k) ?? [] }
        const dict = { meta: { ranked: 1, relations: [...relations] }, word: table(words.map(w => [w[0], w[1], w[2]])), form: table([...forms.values()].map(f => [f[0], f[1], f[3]])) }
        const taken = new Set([...known.keys(), ...[...forms.values()].map(f => f[0])]), formed = new Set([...forms.values()].map(f => f[0])), open = async (word, raw) => { const r = await find(dict, lang, word); return !r.list.length || !!raw && lang.guessed(word, raw, r) }
        for (const [raw, s] of fresh.values()) {
            const key = lang.fold(raw.word), before = await find(dict, lang, raw.word); if (formed.has(key) || !await open(raw.word, raw)) continue
            const e = lang.prepare(raw), entry = read.entry({ ...e, senses: [{ glosses: ['–'] }] }); if (!entry) continue
            Object.assign(entry, { s, e: lang.other.code, a: 1 }); added++; lines++
            keep(entry, raw, weigh(raw, entry, lang))
            const by = new Map
            for (const f of read.forms(e)) if (!taken.has(lang.fold(f.form)) && !(f.spare && fresh.has(f.form + '\t' + raw.pos_title))) { const l = by.get(f.form); if (l) l.what.add(f.what); else by.set(f.form, { ...f, what: new Set([f.what]) }) }
            for (const [form, l] of by) {
                const what = lang.relations([...l.what].filter(Boolean)), to = lang.fold(form); if (to === key || !await open(form, before.list.length ? raw : null)) continue
                if (!number.has(what)) { number.set(what, relations.length); relations.push(what) }
                forms.set([to, key, l.kind, 'added'].join('\t'), [to, link(to, key, { capitalForm: lang.capital(form), capitalBase: lang.capital(entry.w), participle: !!l.participle, old: false, lead: false, kind: l.kind, relation: number.get(what) }), false, 1])
            }
        }
    }
    const count = { lines, entries: words.length, words: known.size, forms: new Set([...forms.values()].map(f => f[0])).size, links: forms.size, 'forms without a word': lost, ...more && { 'explained in another language': explained, 'words only another edition has': added } }
    const meta = { format: 1, ...lang.ranked && { ranked: 1 }, lang: lang.code, name: lang.name, source: lang.source, site: lang.site, licence: lang.licence, licenceUrl: lang.licenceUrl, date, ...explained + added && { other: { [lang.other.code]: { source: lang.other.source, site: lang.other.site, part: lang.other.part } } },
        changes: 'Shortened and rearranged for Recto; extracted with wiktextract, kaikki.org', count: { entries: count.entries, words: count.words, forms: count.forms }, relations }
    return { ...await write({ meta, words, forms: [...forms.values()].map(f => [f[0], f[1], f[3]]), deflate, block }), count, left: read.left, unknown: read.unknown }
}

/** The whole file, one line after the other. Lines of other languages aren't even parsed. */
export async function* lines(file, code) {
    const gz = zlib.createGunzip(), src = fs.createReadStream(file, { highWaterMark: 1 << 20 }); src.on('error', e => gz.destroy(e)); src.pipe(gz)
    const sign = new RegExp(`"lang_code": ?"${code}"`)
    for await (const l of readline.createInterface({ input: gz, crlfDelay: Infinity })) if (sign.test(l)) yield JSON.parse(l)
}

/** A dictionary on the disk, read piece by piece as the app does it. read.bytes says how much that was. */
export async function fromDisk(file) {
    const h = await fs.promises.open(file), read = async (from, length) => { const b = new Uint8Array(length); const { bytesRead } = await h.read(b, 0, length, from); read.bytes += bytesRead; read.times++; return b.subarray(0, bytesRead) }
    read.bytes = read.times = 0
    return { dict: await open(read), read, close: () => h.close() }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const [code, ...words] = process.argv.slice(2), pair = !languages[code] && languageFor(code), lang = languages[code] ?? pair
    if (!lang) { console.error(`Which language? ${Object.keys(languages).join(', ')}, or one explained in another, as de-en`); process.exit(1) }
    const file = path.join(folder, code + '.dictionary')
    if (words.length) {
        const { dict, close } = await fromDisk(file)
        for (const w of words) { const r = await find(dict, lang, w); console.log(`\n${w}: ${r.how ?? 'not found'}`); for (const p of r.parts ?? []) console.log('   part', JSON.stringify(p.entry)); for (const x of r.list) console.log('  ', x.relation ?? '', JSON.stringify(x.entry)); if (r.also.length) console.log('   also', r.also.map(x => x.entry.w).join(', ')) }
        await close()
    } else {
        const start = Date.now(), source = pair ? path.join(folder, partsOfId(code).code + '.dictionary') : path.join(folder, 'source', lang.edition + '-extract.jsonl.gz')
        if (!fs.existsSync(source)) { console.error('Missing: ' + source); process.exit(1) }
        const second = lang.other && path.join(folder, 'source', lang.other.code + '-extract.jsonl.gz')
        if (second && !fs.existsSync(second)) { console.error('Missing: ' + second); process.exit(1) }
        const r = pair ? await buildPair(folder, code, { deflate }) : await build(lines(source, code), lang, { date: fs.statSync(source).mtime.toISOString().slice(0, 10), ...second && { more: lines(second, code) } })
        fs.writeFileSync(file + '.part', r.bytes); fs.renameSync(file + '.part', file)
        const { bytes, ...rest } = r; fs.writeFileSync(file + '.json', JSON.stringify({ size: bytes.length, ...rest }, null, 1))
        console.log(`For web/js/dictionary/list.js, with the next version if this one was published:\n    ${code}: { version: 1, size: ${bytes.length}, sha256: '${crypto.createHash('sha256').update(bytes).digest('hex')}' },`)
        console.log(JSON.stringify({ seconds: Math.round((Date.now() - start) / 1000), MB: +(bytes.length / 1e6).toFixed(1), ...rest }, null, 1))
    }
}
