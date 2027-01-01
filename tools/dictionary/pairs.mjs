// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// A dictionary from one language into another: German explained in English, "de-en".
//
// How a word is found doesn't depend on what it is explained in. So each is made out of the language's own finished dictionary: its
// words, their order, how they are bent ("hört auf") and its table "form to base word" stay, and only the meanings are others. Hence
// verbs in two parts, compounds and Arabic with its little words work in all of them.
// The meanings come, in this order,
//   1. from the Wiktionary written in the other language, if it has a page for the word: "Ufer" in the French one
//   2. from the tables of translations there, read backwards: under "rivage" stands the German "Ufer"
// Explained in Arabic: there is no such edition that is large enough. There the tables of the English one are read: for an English word as
// they are, for a German or French one through the English meaning both are translations of.
// Arabic itself in German or French: those editions have few pages of it, which stay and go first, and the rest goes through English (through.mjs).
//
//   entry: as in source.mjs, without examples of its own, synonyms and origin, and
//          v 1 the meanings came through English, 2 some of them did, 3 through FreeDict's English (Arabic); b the word whose page it is from, if that isn't the word itself; h how much its own dictionary says (German, for compounds);
//          fe 1 a woman, to 1 a verb whose form isn't known (Arabic); s may be empty there, where a reading that is left out would make a wrong one the first
import fs from 'node:fs'; import path from 'node:path'
import { everything, write } from './file.mjs'; import { slice, slices } from './slices.mjs'; import { reader, tidy, shorten } from './source.mjs'; import { link } from './link.mjs'; import { bridge } from './through.mjs'; import { little } from './little.mjs'
import { unlink } from '../../web/js/dictionary/lookup.js'
import { fold as foldArabic, shapeOf, page } from '../../web/js/dictionary/arabic.js'
import { languages } from './languages.mjs'

const MOST = { text: 200, senses: 12, brief: 6, examples: 3, example: 130, words: 5 }

/* ------------------------------------------ what kind of word ------------------------------------------ */

/** Wiktextract's names of the kinds: v a n, m for names, and the little ones apart. */
export const RAW = { verb: 'v', adj: 'a', noun: 'n', name: 'm', abbrev: 'n', adv: 'adv', conj: 'conj', prep: 'prep', postp: 'prep', pron: 'pron', det: 'det', article: 'det', particle: 'part', intj: 'intj', num: 'num', contraction: 'prep' }
const OWN = [[/^(?:Substantiv|Nom|noun|Locution nominale)/, 'n'], [/Adverb|adverb/, 'adv'], [/possessi/i, 'det'], [/[Kk]onjunktion|Subjunktion|conjoncti|conjunction/i, 'conj'], [/position|Kontraktion|prépositive|contraction/i, 'prep'], [/article|artikel|determiner|déterminant/i, 'det'], [/pronom|pronoun/i, 'pron'], [/partik|particul|particle/i, 'part'], [/interje|Grußformel|Onomato/i, 'intj'], [/numera|numér|zahl/i, 'num'], [/Abkürzung/, 'n']]
export const kindOf = e => e.n ? 'm' : e.k ?? OWN.find(([test]) => test.test(e.p))?.[1] ?? 'x'
/** How well two kinds go together: a name is a noun, and what is an adverb here is a particle or an adjective there. */
export const near = (a, b) => a === b ? 10 : a === 'v' || b === 'v' ? a === 'x' || b === 'x' ? 2 : 0 : 'nm'.includes(a) && 'nm'.includes(b) ? 3 : 'nm'.includes(a) || 'nm'.includes(b) ? a === 'x' || b === 'x' || a === 'num' || b === 'num' ? 2 : 0 : 4
/** What a word only the other edition has is called in its own language. */
const TITLES = {
    de: { v: 'Verb', a: 'Adjektiv', n: 'Substantiv', m: 'Eigenname', adv: 'Adverb', conj: 'Konjunktion', prep: 'Präposition', pron: 'Pronomen', det: 'Artikel', part: 'Partikel', intj: 'Interjektion', num: 'Numerale', x: 'Wortverbindung' },
    en: { v: 'verb', a: 'adjective', n: 'noun', m: 'proper noun', adv: 'adverb', conj: 'conjunction', prep: 'preposition', pron: 'pronoun', det: 'determiner', part: 'particle', intj: 'interjection', num: 'numeral', x: 'phrase' },
    fr: { v: 'Verbe', a: 'Adjectif', n: 'Nom commun', m: 'Nom propre', adv: 'Adverbe', conj: 'Conjonction', prep: 'Préposition', pron: 'Pronom', det: 'Déterminant', part: 'Particule', intj: 'Interjection', num: 'Numéral', x: 'Locution' },
}
const GENDERS = { de: { der: 'masculine', die: 'feminine', das: 'neuter' }, fr: { masculin: 'masculine', féminin: 'feminine' } }

/* ------------------------------------------- the other edition ------------------------------------------- */

// pages that only say which form of which word this is, in the words of each edition
const FORM = {
    en: /^(?:inflection of|(?:[\w/, -]+ )?(?:singular|plural|participle|past|present|preterite|imperative|subjunctive|genitive|dative|accusative|nominative|comparative|superlative|degree|gerund|infinitive|indicative|future|historic|tense)(?: [\w/, -]+)? of )/i,
    fr: /^(?:(?:Première|Deuxième|Troisième|1ʳᵉ|2ᵉ|3ᵉ) (?:et \S+ )?personnes? |(?:Datif|Accusatif|Génitif|Nominatif|Pluriel|Singulier|Féminin|Masculin|Prétérit|Passé|Participe|Comparatif|Superlatif|Impératif|Forme|Gérondif|Infinitif)\b.{0,90}? (?:de |d[’']|du |des )|(?:Prétérit|Participe|Pluriel|Passé|Troisième)[^.]* : )/i,
    de: /^(?:(?:\d\. |Plural|Singular|Genitiv|Dativ|Akkusativ|Nominativ|Präteritum|Partizip|Komparativ|Superlativ|Gerundium|Imperativ|Infinitiv|past|simple|present)[^.]* (?:des|der|von|vom|zu|of) |(?:Dekliniert|Konjugiert|Flektiert)e Form)/i,
}
const NAMES = /^(?:(?:an?|the|ein|une?) )?(?:\p{Ll}+ )?(?:surname|Nachname|deutscher Nachname|Nom de famille|Familienname|Patronyme)\b/iu
const EMPTY = /^\S+ \+ \S+$|^(?:Used (?:other than|only)|Ne s’emploie que|Sens (?:manquant|à préciser)|Définition (?:manquante|à compléter)|à préciser|\(?Deprecated|This term needs|The meaning of this term)|ou à compléter|^Vorlage:|^Verbalsubstantiv von|^(?:Nom (?:d[’']action|verbal)|Participe (?:actif|passif))\b|[Mm]anquante ou incomplète/
// "Nom verbal : le fait de أَذِنَ ('aVina)": no meaning, and the letters in brackets are a way to type Arabic
const bare = s => s.replace(/^(?:\s*(?:→|[:;,.])\s*)+/, '').replace(/\s*\((?:voir|cf)[^)]*\)/g, '').replace(/(?<=[\u0621-\u0652])\s*\([^)]*\)/g, '').trim()
// the French Wiktionary writes an Arabic example a second time in those letters: "مِنْ عَالٍ ' ' (min 3âlĩ)". One that has others left is no example
const arabicOnly = s => { const t = s.replace(/[\s']*\([^()]*[A-Za-z][^()]*\)?[\s'.]*$/, '').replace(/\s*(?:'\s*)+$/, ''); return /\p{Script=Latin}/u.test(t) ? '' : t }

const STUCK = /^(?:((?:bi|in)?transitif) (?=\p{Lu}))?(.*)$/su // "transitif Plier, tordre": a label the French Wiktionary wrote without its sign

const meanings = (raw, edition, read) => {
    const e = edition.prepare?.(raw) ?? raw, out = []; let examples = 0
    for (const s of e.senses ?? []) {
        if (s.form_of || s.alt_of && edition.code !== 'en' || !s.glosses?.length) continue
        const [, stuck, t] = STUCK.exec(bare(tidy(s.glosses.at(-1)))); if (!t || !/\p{L}/u.test(t) || s.alt_of || FORM[edition.code].test(t) || NAMES.test(t) || EMPTY.test(t)) continue
        const m = { t: shorten(t, MOST.text) }, l = [...new Set([...stuck ? [stuck] : [], ...read.labels(s)])].filter(x => x.length < 40).slice(0, 4)
        if (l.length) m.l = l
        const both = (s.examples ?? []).map(x => [raw.lang_code === 'ar' ? arabicOnly(tidy(x.text)) : tidy(x.text), tidy(x.translation ?? x.english)]).filter(([a, b]) => a && b && a.length <= MOST.example && b.length <= MOST.example).sort((a, b) => a[0].length - b[0].length)[0]
        if (both && examples < MOST.examples) { m.x = [both]; examples++ }
        if (!out.some(o => o.t.toLowerCase() === m.t.toLowerCase())) out.push(m)
    }
    return out.slice(0, MOST.senses)
}

/** word -> [{ kind, gender, s, no }], from the pages an edition has of this language. */
export async function pages(folder, code, into) {
    const edition = languages[into], read = reader(edition), out = new Map, based = new Map; let n = 0
    for await (const raw of slice(folder, into, code)) {
        if (['character', 'symbol', 'suffix', 'prefix', 'affix', 'infix', 'interfix', 'circumfix', 'punct', 'root', 'romanization', 'combining_form'].includes(raw.pos)) continue
        for (const s of raw.senses ?? []) for (const b of s.form_of ?? []) { const w = tidy(b.word).replace(/[,;.:]+$/, ''); if (w && w !== raw.word && !/\s/.test(raw.word)) { const l = based.get(w); if (l) l.add(raw.word); else based.set(w, new Set([raw.word])) } }
        const s = meanings(raw, edition, read); if (!s.length) continue
        const tags = [...raw.tags ?? [], ...raw.senses.flatMap(s => s.tags ?? []), ...(raw.head_templates ?? []).flatMap(t => Object.values(t.args ?? {}))], word = tidy(raw.word)
        const canonical = raw.forms?.find(f => f.tags?.includes('canonical'))
        const genders = new Set([...tags, ...canonical?.tags ?? []].map(t => ({ m: 'masculine', f: 'feminine', n: 'neuter' })[t] ?? t).filter(t => ['masculine', 'feminine', 'neuter'].includes(t)))
        const e = { kind: RAW[raw.pos] ?? 'x', genders, s, no: n++, raw: { word, forms: raw.forms, ipa: raw.sounds?.find(x => x.ipa)?.ipa, raw_tags: raw.raw_tags, head: raw.head_templates?.[0]?.expansion } }
        const l = out.get(word); if (l) l.push(e); else out.set(word, [e])
    }
    return { pages: out, based }
}

/** word -> kind -> [{ w, n }]: what it is a translation of, the closest first. Under "rivage" the first word is meant more than the fifth. */
async function backwards(folder, code, into, key = w => w) {
    const out = new Map
    for await (const { word, pos, translations } of slice(folder, into, 'tables')) {
        const kind = RAW[pos] ?? 'x', senses = new Map
        if (!/\p{L}/u.test(word) || /^-|-$/.test(word)) continue
        for (const t of translations) if (t.c === code && !(code === 'ar' && DIALECT.test(t.t))) { const id = t.i ?? t.s ?? '', l = senses.get(id); if (l) l.push(t.w); else senses.set(id, [t.w]) }
        let no = 0
        for (const list of senses.values()) { // what is under the first meaning is rather what the word means
            list.forEach((w, i) => { const k = key(clean(w, code)); if (!k) return; const by = out.get(k) ?? new Map; out.set(k, by); const all = by.get(kind) ?? new Map; by.set(kind, all); const o = all.get(word) ?? { w: word, n: 0, at: clean(w, code) }; all.set(word, o); o.n += 1 / (1 + i * .5) / (1 + no * .35) * (/\s/.test(word) ? .5 : 1) })
            no++
        }
    }
    return out
}
const ARTICLE = { de: /^(?:der|die|das|ein|eine|sich) |^\((?:der|die|das|sich)\) /i, en: /^(?:to|an?|the) /i, fr: /^(?:une?|les?|la|se) |^(?:l|s)[’']/i, ar: /^$/ }
const clean = (w, code) => w.replace(/\s*\([^)]*\)/g, '').replace(/[\u200e\u200f]/g, '').trim().replace(ARTICLE[code], '').trim()
const fromTable = all => { const list = [...all.values()].sort((a, b) => b.n - a.n), few = list.filter(o => o.n >= list[0].n * .25).slice(0, MOST.words); return { s: [{ t: few.map(o => o.w).join(', ') }], b: list[0].w } }

/* ------------------------------------------- explained in Arabic ------------------------------------------- */

const arabic = w => w.replace(/[\u200e\u200f\u061c]/g, '').replace(/\s*\([^)]*\)/g, '').replace(/^[،,.…\s]+|[،,.…\s]+$/g, '').trim()
const isArabic = w => /^[\u0621-\u0652\u0670\u0671\s،-]+$/.test(w) && w.length <= 40
// books are read in the written language; its dialects stand in the same table
const DIALECT = /Egypt|Hijazi|Moroccan|Levantine|Gulf|Yemen|Western|Northern|regional|dialect|colloquial|childish|transliteration|Algerian|Tunisian|Iraqi|Najdi|Juba/
const SELDOM = /plural|dual|archaic|obsolete|dated|rare|uncommon|historical|form-of|imperfect|singulative|addressee|familiar|informal/
/** The Arabic words of one meaning in the table, the plain ones if there are any. */
const plainly = list => { const all = list.filter(t => t.c === 'ar' && !DIALECT.test(t.t)).map(t => ({ w: arabic(t.w), seldom: SELDOM.test(t.t) })).filter(o => isArabic(o.w)), good = all.filter(o => !o.seldom); return (good.length ? good : all).map(o => o.w) }
/** Words that differ only in their vowel signs are one; the one with more of them stays. */
const unlike = list => { const by = new Map; for (const w of list) { const k = foldArabic(w), o = by.get(k); if (!o || w.length > o.length) by.set(k, w) } return [...by.values()] }

/** English as it is: each meaning of the table is one. */
async function englishInto(folder) {
    const out = new Map; let n = 0
    for await (const { word, pos, translations } of slice(folder, 'en', 'tables')) {
        const senses = Map.groupBy(translations.filter(t => t.c === 'ar'), t => t.s ?? ''), seen = new Set, s = []
        for (const all of senses.values()) { const l = plainly(all); if (!l.length) continue; const t = unlike(l).slice(0, 4).join('، '); if (!seen.has(t)) { seen.add(t); s.push({ t }) } }
        if (!s.length) continue
        const e = { kind: RAW[pos] ?? 'x', genders: new Set, s: s.slice(0, MOST.senses), no: n++, raw: {} }, all = out.get(word); if (all) all.push(e); else out.set(word, [e])
    }
    return { pages: out, based: new Map }
}
/** What an English meaning names: "shore, bank (of a river)" → shore, bank. */
const named = t => t.replace(/\([^)]*\)/g, '').split(/[,;:/]| or /).map(x => x.trim().replace(/^(?:to|an?|the) /i, '').replace(/[.!?]$/, '')).filter(x => x && x.length < 32)

/** German and French through the English meaning. Two roads: an English meaning that has both, the German and the Arabic word, and the English
 *  words the English Wiktionary explains this one with. The best is where they meet. */
async function throughEnglish(folder, code) {
    const shared = new Map, tables = new Map
    for await (const { word, pos, translations } of slice(folder, 'en', 'tables')) {
        const kind = RAW[pos] ?? 'x', senses = [...Map.groupBy(translations.filter(t => t.c === 'ar' || t.c === code), t => t.s ?? '').values()].map(l => ({ ar: plainly(l), own: l.filter(t => t.c === code).map(t => clean(t.w, code)) }))
        let no = 0
        for (const { own, ar } of senses) {
            no++; if (!ar.length) continue
            const list = unlike(ar).slice(0, 4), id = word.toLowerCase(), all = tables.get(id); if (all) all.push({ kind, list, no }); else tables.set(id, [{ kind, list, no }])
            own.forEach((w, i) => { const l = shared.get(w), o = { kind, en: id, list, no, i }; if (l) l.push(o); else shared.set(w, [o]) })
        }
    }
    const { pages: known, based } = await pages(folder, code, 'en'), out = new Map; let n = 0
    for (const word of new Set([...known.keys(), ...shared.keys()])) {
        const both = shared.get(word) ?? [], own = known.get(word) ?? [], kinds = own.length ? own : [...new Set(both.map(o => o.kind))].map(kind => ({ kind, genders: new Set, s: [], raw: {} })), made = []
        for (const e of kinds) {
            const fits = both.filter(o => near(o.kind, e.kind) >= 3), taken = new Set, s = []
            const put = (list, en) => { const fresh = list.filter(w => !taken.has(foldArabic(w))); if (!fresh.length) return; fresh.forEach(w => taken.add(foldArabic(w))); s.push({ t: fresh.slice(0, 4).join('، '), en }) }
            for (const m of e.s) for (const [i, en] of named(m.t).entries()) { // in the order the word itself has its meanings
                const id = en.toLowerCase(), here = fits.filter(o => o.en === id).sort((a, b) => a.no - b.no || a.i - b.i)
                if (here.length) here.slice(0, 2).forEach(o => put(o.list, en))
                else if (!i || i < 3 && !fits.length) { const o = (tables.get(id) ?? []).filter(o => near(o.kind, e.kind) >= 3).sort((a, b) => near(b.kind, e.kind) - near(a.kind, e.kind) || a.no - b.no)[0]; if (o) put(o.list, en) }
            }
            for (const o of fits.sort((a, b) => a.no + a.i - b.no - b.i)) put(o.list, o.en)
            if (s.length) made.push({ kind: e.kind, genders: e.genders, s: s.slice(0, 6).map(({ t }) => ({ t })), b: own.length ? undefined : s[0].en, no: n++, raw: e.raw })
        }
        if (made.length) out.set(word, made)
    }
    return { pages: out, based }
}

/* ------------------------------------------------ one pair ------------------------------------------------ */

// FreeDict is under the GPL, version 2 or later, and CC BY-SA 4.0 may be taken into version 3 of it, and only into that one. So what is made out of both is under GPL 3
const CROSSED = { licence: 'GPL 3.0', licenceUrl: 'https://www.gnu.org/licenses/gpl-3.0.html', other: { en: { source: 'Wiktionary', site: 'https://en.wiktionary.org/', part: 'Arabic' }, free: { source: 'FreeDict', site: 'https://freedict.org/' } } }

const source = into => into === 'ar' ? languages.en : languages[into]

export async function buildPair(folder, id, { deflate, block } = {}) {
    const [code, into] = id.split('-'), lang = languages[code], edition = source(into)
    await slices(folder, edition.edition)
    const own = everything(fs.readFileSync(path.join(folder, code + '.dictionary')))
    const parts = { folder, code, into, lang, own }
    const { words, forms, relations, count } = code === 'ar' ? await fromArabic(parts) : await fromLatin(parts)
    const date = fs.statSync(path.join(folder, 'source', 'slices', `${edition.edition}-tables.jsonl.gz`)).mtime.toISOString().slice(0, 10)
    const meta = { format: 1, ...own.meta.ranked && { ranked: 1 }, lang: code, into, name: lang.name, source: edition.source, site: edition.site, licence: edition.licence, licenceUrl: edition.licenceUrl, ...code === 'ar' && CROSSED, date,
        changes: 'Shortened and rearranged for Recto; extracted with wiktextract, kaikki.org' + (code === 'ar' ? '; partly put together through English, the most common words by hand, and a few with the help of FreeDict Arabic-English 0.6.3 by Arabeyes.org (GPL 2.0 or later). What is from Wiktionary is under CC BY-SA 4.0' : ''), count, relations }
    return { ...await write({ meta, words, forms, deflate, block }), count }
}

// The pages of a word in their order, but one with far more to say than the first goes before it: "partir" is to leave, and hardly to share
const bySize = (pages = []) => { const all = [...pages].sort((a, b) => LETTER.test(a.s[0].t) - LETTER.test(b.s[0].t)), size = y => y.s.reduce((n, m) => n + 20 + m.t.length, 0), most = all.toSorted((a, b) => size(b) - size(a))[0]; return all.length > 1 && size(most) > 2.5 * size(all[0]) ? [most, ...all.filter(y => y !== most)] : all }
/** How a German word is bent tells two apart that are written alike: "Töne" are heard, "Tone" are baked, "wiederholt" and "wiedergeholt". */
const BENT = /^(?:Plural|Präteritum|Partizip II)/
const bent = ({ f }, { raw }) => {
    const own = (f ?? []).filter(([name]) => BENT.test(name)).flatMap(([, v]) => v.split(', ')); if (!own.length || !(raw.forms?.length > 3)) return 0
    const there = new Set(raw.forms.map(x => x.form.replace(/^(?:die|hat|ist) /, ''))); return own.some(w => there.has(w)) ? 3 : -2
}
/** What several pages say, in their order; that it is the name of a letter, too, comes last. */
const LETTER = /lettre de l[’']alphabet|letter of the \S+ alphabet|Buchstabe des/
const together = got => { const all = got.toSorted((a, b) => a.no - b.no).flatMap(y => y.s); return [...all.filter(m => !LETTER.test(m.t)), ...all.filter(m => LETTER.test(m.t))] }

async function fromLatin({ folder, code, into, lang, own }) {
    const { pages: theirs, based } = into === 'ar' ? code === 'en' ? await englishInto(folder) : await throughEnglish(folder, code) : await pages(folder, code, into)
    const tables = into === 'ar' ? new Map : await backwards(folder, code, into), known = new Map, out = [], count = { own: 0, table: 0, added: 0 }
    const genders = GENDERS[code] ?? {}
    own.words.forEach(([key, text], no) => { const e = JSON.parse(text), l = known.get(e.w), o = { key, e, no, kind: kindOf(e), long: text.length, got: [], g: new Set((e.g ?? '').split(', ').map(g => genders[g]).filter(Boolean)) }; if (l) l.push(o); else known.set(e.w, [o]) })
    const has = new Map, alive = new Set // word -> kinds that are in this dictionary; keys with a meaning
    const put = (key, entry, weight) => { if (entry.s.length) alive.add(key); out.push([key, JSON.stringify(entry), weight]); const l = has.get(entry.w); if (l) l.add(entry.k ?? ''); else has.set(entry.w, new Set([entry.k ?? ''])) }
    const fresh = [], silent = []
    const brief = (o, s, b) => { const { w, p, n, k, i, y, g, f } = o.e; put(o.key, { w, p, ...n && { n }, ...k && { k }, ...i && { i }, ...y && { y }, ...g && { g }, ...f && (s.length || k === 'v') && { f }, s, ...b && { b }, ...code === 'de' && { h: o.long } }, lang.ranked ? -o.no : first(o, s)) }
    // German has no weights of its own. The article comes first, and then the one there is most to say about, for which the little words
    // have a start: "in" is the preposition, but "laut" is loud
    const first = (o, s) => Math.round(/^(?:Artikel|Bestimmter|Unbestimmter)/.test(o.e.p) ? 2e5 : /Abkürzung/.test(o.e.p) ? o.long / 1e3 : o.long * ('adv conj prep pron det part num'.split(' ').includes(o.kind) ? 2 : 1) * (s.length ? 2 : 1))
    for (const word of new Set([...known.keys(), ...theirs.keys()])) {
        const there = known.get(word) ?? []
        // of two words that are written alike the one that is explained at length here is the one that is there: "Ton" is a sound before it is clay
        const mine = lang.ranked ? there : there.toSorted((a, b) => b.long - a.long)
        for (const y of into === 'ar' && code === 'en' ? theirs.get(word) ?? [] : bySize(theirs.get(word))) { // that one has the order of our own already
            let best = null, most = 2.5
            for (const o of mine) {
                let n = near(o.kind, y.kind); if (!n) continue
                if (code === 'de') n += bent(o.e, y)
                if (y.genders.size && o.g.size) n += [...o.g].some(g => y.genders.has(g)) ? 3 : -4
                n -= o.got.length * .3 // "Bank" and "Bank"
                if (n > most) { most = n; best = o }
            }
            if (best) best.got.push(y); else fresh.push([word, y])
        }
        const from = tables.get(word)
        for (const o of there) {
            let s = together(o.got), b = o.got.find(y => y.b)?.b
            if (s.length) count.own++
            else if (!there.some(x => x.got.length && x.kind === o.kind)) {
                const kinds = [...from ?? []].map(([k, all]) => [near(k, o.kind), all]).filter(([n]) => n >= (o.kind === 'm' ? 10 : 3)) /* a place called Ufer is no shore */.sort((a, b) => b[0] - a[0])[0]
                if (kinds) { ({ s, b } = fromTable(kinds[1])); count.table++ }
            }
            if (s.length) { o.said = true; brief(o, s.slice(0, MOST.senses), b) }
        }
        // the other "können" has a meaning, and nobody misses this one
        silent.push(...there.filter(o => !o.said && !(!lang.ranked && (o.e.n || /Abkürzung/.test(o.e.p))) && !there.some(x => x.said && x.kind === o.kind && (!x.g.size || !o.g.size || [...o.g].some(g => x.g.has(g))))))
    }
    // words the language's own dictionary doesn't have, out of both
    const formed = new Set(own.forms.map(f => f[0])), folds = new Set(own.words.map(w => w[0])), added = new Map
    const add = (word, kind, s, more, b) => {
        const key = lang.fold(word); if (!key || word.length > 40 || word.length < 3 || /[\d/…]/.test(word) || /\s/.test(word) && kind !== 'v' || kind === 'm' || /^-|-$/.test(word) || !/\p{Script=Latin}/u.test(word) || !/^[\p{L}'’. -]+$/u.test(word) || /^\p{Lu}+$/u.test(word) || formed.has(key)) return
        if (folds.has(key) && kind !== 'v') return
        const entry = { w: word, p: TITLES[code][kind] ?? TITLES[code].x, ...(kind === 'v' || kind === 'a') && { k: kind }, ...more, s, ...b && { b } }
        put(key, entry, -2e7 - count.added++); added.set(word, entry)
    }
    for (const [word, y] of fresh) if (!known.has(word)) add(word, y.kind, y.s, { ...y.genders.size && GENDERS[code] && y.kind === 'n' && { g: Object.entries(genders).filter(([, g]) => y.genders.has(g)).map(([n]) => n).join(', ') } }, y.b)
    for (const [word, by] of tables) if (!known.has(word) && !theirs.has(word)) for (const [kind, all] of by) if (kind !== 'x') { const { s, b } = fromTable(all); add(word, kind, s, {}, b) }

    /* form to base word: what leads to a word that isn't here is left out */
    const relations = [''], number = new Map([['', 0]]), forms = [], old = own.meta.relations
    const relate = what => { if (!number.has(what)) { number.set(what, relations.length); relations.push(what) } return number.get(what) }
    const spell = (key, big) => key + (big ? '\t1' : '\t0'), spelled = new Map; for (const w of has.keys()) { const k = spell(lang.fold(w), lang.capital(w)); spelled.set(k, [...spelled.get(k) ?? [], ...has.get(w)]) }
    const links = own.forms.map(([key, value], no) => { const l = unlink(key, value), there = spelled.get(spell(l.base, l.capitalBase)); return { key, value, no, l, here: there && !(l.kind === 'v' && lang.ranked && !there.includes('v')) } })
    for (const { key, here } of links) if (here) alive.add(key)
    // An entry without a meaning stays, empty, where a wrong one would take its place: "terrasse" is a terrace, and not from "terrer"
    const mute = Map.groupBy(silent, o => spell(o.key, lang.capital(o.e.w))), empty = new Set(silent.filter(o => alive.has(o.key)))
    for (const x of links) if (!x.here && alive.has(x.key)) for (const o of mute.get(spell(x.l.base, x.l.capitalBase)) ?? []) if (x.l.kind !== 'v' || o.e.k === 'v') { empty.add(o); x.here = true }
    // and a verb in two parts, or "herausschneiden" would be "schneiden" again
    for (const o of silent) if (o.e.k === 'v' && (code === 'de' ? o.e.f?.some(([, v]) => / /.test(v) && !/ \(/.test(v)) : code === 'en' && o.e.w.split(' ').length === 2)) empty.add(o)
    for (const o of empty) brief(o, [])
    for (const { key, value, no, l, here } of links) if (here) forms.push([key, value.replace(/\|.*$/, '') + (l.relation ? '|' + relate(old[l.relation]).toString(36) : ''), -no])
    const taken = new Set([...formed, ...folds])
    for (const [word, e] of added) for (const form of based.get(word) ?? []) {
        const key = lang.fold(form), base = lang.fold(word); if (taken.has(key) || key === base || /\s/.test(form)) continue
        forms.push([key, link(key, base, { capitalForm: lang.capital(form), capitalBase: lang.capital(word), kind: e.k ?? '' }), -1e9])
    }
    return { words: out, forms, relations, count: { entries: out.length, words: new Set(out.map(w => w[0])).size, forms: new Set(forms.map(f => f[0])).size, 'with a page': count.own, 'out of tables': count.table, 'words of their own': count.added, 'without a meaning': empty.size } }
}

/** Arabic keeps all its entries and their places, for a form says by its number which one it belongs to. */
async function fromArabic({ folder, into, own }) {
    const { pages: theirs } = await pages(folder, 'ar', into), tables = await backwards(folder, 'ar', into, foldArabic), by = new Map, count = { own: 0, table: 0, through: 0, free: 0 }
    for (const [word, list] of theirs) { const k = foldArabic(word), l = by.get(k); if (l) l.push(...list); else by.set(k, [...list]) }
    const same = new Map; own.words.forEach(([key, text]) => { const e = JSON.parse(text), o = { key, e, kind: kindOf(e), shape: shapeOf(e.w), got: [] }, l = same.get(key); if (l) l.push(o); else same.set(key, [o]) })
    const cross = await bridge({ folder, into, near, RAW, back: (await pages(folder, into, 'en')).pages })
    const known = new Set(everything(fs.readFileSync(path.join(folder, into + '.dictionary'))).words.map(([, t]) => JSON.parse(t).w))
    const words = []; let no = 0
    for (const [key, there] of same) {
        const from = tables.get(key), alike = (a, b) => near(a.kind, b.kind) >= 10
        for (const o of there) {
            // what the other edition itself has for this word, read backwards out of its tables
            o.table = [...from ?? []].map(([k, all]) => [near(k, o.kind), new Map([...all].filter(([, x]) => { const t = shapeOf(x.at); return t.key === key && agree(t, o.shape) && (there.length === 1 || t.signs.some(c => c !== '.') || o === there.find(z => near(k, z.kind) >= 3)) }))]).filter(([n, all]) => n >= 3 && all.size).sort((a, b) => b[0] - a[0])[0]?.[1]
            o.x = cross({ key, shape: o.shape, kind: /^num/.test(o.e.p) ? 'num' : o.kind, e: o.e, direct: new Set([...o.table?.keys() ?? []].map(w => w.toLowerCase())), alone: there.filter(z => alike(z, o)).length === 1 })
        }
        for (const y of bySize(by.get(key))) {
            const signs = vowels(y.raw, key); let best = null, most = 2.5
            for (const o of there) {
                let n = near(o.kind, y.kind); if (!n) continue
                if (signs.length) n += signs.some(s => agree(s, o.shape)) ? 5 : -12
                n -= o.got.length * .2
                n += .5 * Math.min(4, Math.max(y.s.filter(m => o.x.s.some(x => says(m.t, x))).length, cross.tells(y.s, o.e))) // of two words that are written alike the one that means the same
                if (n > most) { most = n; best = o }
            }
            best?.got.push(y)
        }
        for (const o of there) {
            const long = together(o.got); let s = briefly(long, into, o.kind, known), b = o.got.find(y => y.raw.word !== page(o.e.w))?.raw.word, v // the French edition writes the vowel signs in the titles of its pages, too
            const few = little(into, o.e)
            if (few) { s = few; v = 1; count.through++ }
            else {
                // its own page, then the words it stands under there, then English, and FreeDict if there is nothing else
                const own = o.table && there.filter(z => alike(z, o)).length === 1 && fromTable(o.table)
                if (s.length || own && !o.x.s.length || own && o.x.free) { if (!s.length) { ({ s, b } = own); count.table++ } else count.own++; if (!o.x.free) { const all = 'nmav'.includes(o.kind) ? withEnglish(s, o.x.s) : { s }; /* a page knows a preposition better */ if (all.more) v = 2; s = all.s } }
                else if (o.x.s.length) {
                    const fresh = own && !o.x.s.some(x => says(own.s[0].t, x)) ? own.s : []
                    s = [...o.x.s.filter(x => !x.no), ...fresh, ...o.x.s.filter(x => x.no)].map(({ t }) => ({ t })); v = o.x.free ? 3 : 1; count[o.x.free ? 'free' : 'through']++ }
                else if (long.length) { // nothing short anywhere: the beginning of what the page says, "chercher à se faire tuer"
                    const t = long.map(m => m.t.split(/[,;:(]|…/)[0].replace(/[.\s]+$/, '')).find(t => t.split(' ').length < 9 && !/^(?:jemand|Formel|Fragepart|Nom d)|\p{Script=Arabic}|\\/u.test(t)); if (t) { s = [{ t: into === 'fr' && o.kind !== 'm' ? t[0].toLowerCase() + t.slice(1) : t }]; count.own++ } }
            }
            const { w, p, n, k, i, g, r, q, f } = o.e
            words.push([key, JSON.stringify({ w, p, ...k && { k }, ...n && { n }, ...i && { i }, ...g ? { g } : k === 'v' && /^(?:\([^)]*\) )?to /.test(o.e.s[0].t) && { to: 1 }, ...r && { r }, ...f && { f }, s: s.slice(0, MOST.senses + 4), q, ...b && { b }, ...v && { v }, ...q < 6 && /^female/.test(o.e.s[0].t) && { fe: 1 } }), -no++])
        }
    }
    return { words, forms: own.forms.map(([k, v], i) => [k, v, -i]), relations: own.meta.relations, count: { entries: words.length, words: same.size, forms: own.meta.count.forms, 'with a page': count.own, through: count.through, freedict: count.free, 'out of tables': count.table, 'without a meaning': words.length - count.own - count.table - count.through - count.free } }
}
const stem = w => { const t = w.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''); return t.length > 6 ? t.slice(0, Math.max(5, t.length - 3)) : t }
/** Does a meaning of a page say what was found through English, with one of its words? */
const says = (t, x) => { const all = (t.match(/\p{L}+/gu) ?? []).map(stem); return x.k.some(k => { const w = k.replace(/^(?:sich |se |s')/, '').split(' ').map(stem); return w.every(a => all.includes(a)) }) }
/** The French pages are out of a dictionary of 1860, and "to appoint" begins there with "to pierce". All of a page stays; but what English says as well
 *  goes first, and what it doesn't have, such as the spring that is called عين, comes after that. */
function withEnglish(s, found) {
    const more = found.filter(x => x.n >= 2.5 && !s.some(m => says(m.t, x))).slice(0, 3), rank = new Map
    for (const m of s) { const x = found.find(x => says(m.t, x)); if (x) rank.set(m, x.no) }
    const yes = rank.size ? [...rank].sort((a, b) => a[1] - b[1]).map(([m]) => m) : s.slice(0, 1) // in the order the English entry has them
    return { s: [...yes, ...more.map(({ t }) => ({ t })), ...s.filter(m => !yes.includes(m))].slice(0, MOST.brief), more: more.length > 0 }
}
const WORDS = { de: 2, fr: 3 }, ROLE = { de: /^(?:jemand\w*|etwas|einen?|eine[mrs]?|der|die|das|den|dem) /i, fr: /^(?:(?:une?|les?|la|des|du) |l')(?=\p{L})/iu }
const OBJECT = / (?:(?:à|de|d'|contre|avec|pour|sur|en|dans|par) ?)?(?:quelqu'un|quelque chose|qqn|qqch|q{1,2}c|autrui|etwas|jemande[nmrs]|an jemanden|eine chose)$/iu
/** Of a page of the other edition only what is a translation: "ordonner, donner ordre, commander quelque chose à quelqu'un, avec accusatif" is
 *  ordonner, donner ordre, commander. What describes the word, "Schriftstück, das etwas beglaubigt", is left out. */
export function briefly(s, into, kind, known = new Set) {
    const out = [], taken = new Set
    for (const m of s) {
        if (/:$/.test(m.t)) continue
        let t = m.t.replace(/’/g, "'").replace(/\(.*?\)|\[.*?\]|\(.*$|„.*$|«.*$/g, ' ').replace(/^(?:Par (?:extension|analogie)|Au figuré|sonst|Militär) /, ''); const cut = /…$/.test(t), list = []
        const all = (kind === 'v' ? t.replace(/ et (?=(?:se |s'|faire )?\p{L}+(?:er|ir|re)(?: |$))/gu, ', ') : t).split(/(?<=[;:.])|[,…]|\bou\b(?= )|\boder\b| \/ /).map(p => p.replace(/\s+/g, ' ').trim()); if (cut && all.length > 1) all.splice(all.findLastIndex(Boolean))
        let off = false // "Wort, mit dem etwas benannt wird, eines Dinges, Ortes": what comes after a description belongs to it, up to the next semicolon
        for (let p of all) {
            const end = /[;:.]$/.test(p), no = () => { off = !end && (into === 'de' || list.length > 0) }; if (off) { off = !end; continue } p = p.replace(/[;:.]+$/, '').trim()
            if (!p || /\p{Script=Arabic}|\d/u.test(p)) { if (p && !list.length) break; continue } // "fils de علي", "avec accusatif ou بِ"
            for (let was; was !== p;) { was = p; p = p.replace(OBJECT, '').replace(into === 'de' && kind !== 'v' || into === 'fr' ? ROLE[into] : /^$/, '').replace(into === 'fr' ? / (?:de|d'|à|avec|en|sur|pour|dans|par)$/ : /^$/, '').trim() }
            if (!p || into === 'fr' && /^(?:(?:être|devenir|avoir|faire|rendre|se|plus .*)$|(?:le|la|les)? ?plus )/i.test(p) && kind !== 'a' || /^(?:qui|que|qu'|dont|où|ce|cet|cette|ceux|celui|celle|tout ce|toute? |quelqu|quelque|avec|surtout|se dit|en parlant|etc|comme|par exemple|aussi|ainsi|mais|et|il|elle|on|particule|pluriel|comparatif|nom |accus|dans|der|die|das|dass?|wie|jemand|ein|eine|einer|mit|durch|am|im|in|zu|um|von|beim?|für|Formel|Ehefrau)(?![\p{L}])/iu.test(p) && !(kind !== 'v' && kind !== 'n' && kind !== 'a' && kind !== 'm') || /(?:^| )(?:quelqu'un|quelque chose|etwas|jemand\w*|qui|que|dont|lequel|laquelle)(?: |$)/.test(p)) { no(); continue }
            if (into === 'fr' && /^(?:collectif|(?:au )?(?:pluriel|singulier|masculin|féminin|duel)|sans pluriel|de là|par Dieu|d'une? )/i.test(p)) continue // what a dictionary says about a word
            const size = p.split(' ').filter(w => !/^(?:sich|se|zu|ne|pas)$/i.test(w)).length; if (size > WORDS[into]) { no(); continue }
            if (into === 'de' && (kind === 'n' ? !/^\p{Lu}/u.test(p.split(' ').at(-1)) : kind === 'v' ? !/n$/.test(p) : false)) continue
            if (into === 'fr' && kind === 'v' && !/^(?:(?:se|ne|y|en) |s'|n'|se )*\p{L}+(?:er|ir|re)(?: |$)/iu.test(p)) continue
            const low = p[0].toLowerCase() + p.slice(1), first = p.split(/[ '-]/)[0]; if (into === 'fr' && kind !== 'm' && !(known.has(first) && !known.has(first[0].toLowerCase() + first.slice(1)))) p = low
            const k = p.toLowerCase(); if (!taken.has(k) && list.length < 4) { taken.add(k); list.push(p) }
        }
        const { l, ...rest } = m, labels = l?.filter(x => x.length < 17 && !/[,;]|^Absolument/.test(x)) ?? []
        if (list.length) out.push({ ...rest, ...labels.length && { l: labels }, t: list.join(', ') })
    }
    return out
}
/** The ways a page writes its word with vowel signs. */
const vowels = ({ word, forms, raw_tags, head }, key) => [word, ...(forms ?? []).filter(f => !f.tags?.length || f.tags.includes('canonical')).map(f => f.form), ...raw_tags ?? [], ...head?.match(/[\u0621-\u0652\u0670\u0671]+/g) ?? []].map(w => shapeOf(w ?? '')).filter(s => s.key === key && s.signs.some(c => c !== '.'))
const agree = (a, b) => a.signs.every((s, i) => {
    const t = b.signs[i], x = a.letters[i], y = b.letters[i]
    if (x !== y && !'اى'.includes(x) && !'اى'.includes(y ?? 'ا')) return false // آلة is no إله
    return i === a.signs.length - 1 || s === '.' || t === '.' || t === undefined || s === t || s === 'S' && /[AUI]/.test(t) || t === 'S' && /[AUI]/.test(s)
})
