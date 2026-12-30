// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Arabic, explained in English, out of the English Wiktionary. It has a build() of its own, because Arabic is found in another way
// (web/js/dictionary/arabic.js): every form keeps its vowel signs and says which entry it belongs to.
//
//   entry: as in source.mjs, and r root, q how likely the word is meant at all; an example is [sentence, what it means in English]
//   form:  "RRadd|relation|number|shape|weight|kind": how the key becomes the base's (RR letters off, base 36), which entry of that key,
//          the vowel signs, weight and kind of the entry (v, a, n; l little word, m name)
//
// Wiktionary's entries say nothing about how common a word is. Two things do: how often English words are translated with it, and
// how often it stands in the example sentences, which have their vowel signs.
import { languages as spoken } from '../../web/js/dictionary/languages.js'
import { fold, shapeOf, pack, readings } from '../../web/js/dictionary/arabic.js'
import { shorten } from './source.mjs'

const KIND = { noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', name: 'proper noun', intj: 'interjection', prep: 'preposition', pron: 'pronoun', det: 'determiner', conj: 'conjunction', num: 'numeral', article: 'article', particle: 'particle',
    contraction: 'contraction', phrase: 'phrase', prep_phrase: 'phrase', adv_phrase: 'phrase', proverb: 'proverb', postp: 'postposition' }
const KINDS = { verb: 'v', adj: 'a', noun: 'n', num: 'n' }
const LITTLE = new Set(['prep', 'pron', 'conj', 'particle', 'det', 'article'])
const GONE = /^(?:obsolete|archaic|rare|dated|uncommon|dialectal|colloquial|historical|nonstandard|misspelling|Egypt|Iraq|Yemen|Morocco|Levantine|al-Andalus|slang|Internet|neologism)\b/i
const DULL = /^(?:countable|uncountable|usually uncountable|countable and uncountable|collective|transitive and intransitive|also|and|or|etc\.?)$/i
const LABELS = /^\(([^()]*(?:\([^()]*\)[^()]*)*)\) */
const SUN = /^([تثدذرزسشصضطظلن])\u0651/
const clean = s => (s ?? '').replace(/\s+/g, ' ').trim()
const bare = s => s.replace(/[\u0640\u200e\u200f\u06d6-\u06ed]/g, '')

/** What a form in a table is, or '' for one that needs no name; null for one to leave out. */
const PERSON = t => t.has('first-person') ? t.has('plural') ? 'we' : 'I' : t.has('second-person') ? t.has('dual') ? 'you two' : t.has('plural') ? t.has('feminine') ? 'you f. pl.' : 'you pl.' : t.has('feminine') ? 'you f.' : 'you'
    : t.has('dual') ? 'they two' : t.has('plural') ? t.has('feminine') ? 'they f.' : 'they' : t.has('feminine') ? 'she' : 'he'
const verbal = t => {
    if (t.has('participle')) return t.has('passive') ? 'passive participle' : 'active participle'
    if (t.has('noun-from-verb')) return 'verbal noun'
    if (!t.has('active') && !t.has('passive')) return null
    const mood = t.has('imperative') ? 'imperative' : t.has('jussive') ? 'jussive' : t.has('subjunctive') ? 'subjunctive' : t.has('past') ? 'past tense' : t.has('non-past') ? 'present tense' : null
    return mood && `${mood}${t.has('passive') ? ' passive' : ''}: ${PERSON(t)}`
}
const nominal = (t, own) => {
    const out = []
    if (t.has('feminine') && !own.has('feminine')) out.push('feminine')
    if (t.has('plural')) out.push('plural'); else if (t.has('dual')) out.push('dual'); else if (t.has('singulative')) out.push('singulative'); else if (t.has('paucal')) out.push('plural')
    if (t.has('elative')) return 'comparative'
    return out.join(' ')
}
const CASE = ['accusative', 'genitive', 'nominative']

/** entries: an (async) iterable of wiktextract's lines with something Arabic in them. */
export async function build(entries, lang, { date, block, write, deflate }) {
    const words = [], translated = new Map, sentences = [], left = {}, count = (what, n = 1) => { left[what] = (left[what] ?? 0) + n }; let lines = 0
    for await (const raw of entries) {
        for (const t of raw.translations ?? []) if ((t.lang_code ?? t.code) === 'ar' && t.word && raw.lang_code !== 'ar') {
            const w = t.word.replace(/^(?:ٱل|ال|اَل|اَلْ|الْ)(?=\S{2})/, ''), s = shapeOf(w.includes(' ') ? '' : w); if (!s.key) continue
            let all = translated.get(s.key); if (!all) translated.set(s.key, all = []); all.push({ s, k: KINDS[raw.pos] ?? '', word: raw.word.toLowerCase() })
        }
        if (raw.lang_code !== 'ar') continue
        lines++
        const e = read(raw, count); if (e) words.push(e)
        for (const s of raw.senses ?? []) for (const x of s.examples ?? []) if ((x.text?.match(/[\u064b-\u0652]/g) ?? []).length > x.text?.length / 5) sentences.push(x.text)
    }
    // a page that only names a form of another word, "plural of …", has a base; it is looked for by its vowels
    const by = new Map; for (const w of words) if (w.entry) { const l = by.get(w.key); if (l) l.push(w); else by.set(w.key, [w]) }
    const near = (word, fits = () => true, must) => {
        const s = shapeOf(bare(word)), all = (by.get(s.key) ?? []).filter(w => agree(s, w.shape)), good = all.filter(fits)
        return (good.length || must ? good : all).sort((a, b) => (pack(b.shape) === pack(s)) - (pack(a.shape) === pack(s)) || b.n - a.n)[0]
    }
    for (const w of words) if (w.entry) {
        // of three verbs that are all مات only one has "to die" in its text
        const says = w.entry.s.map(m => m.t).join(' ; ').toLowerCase()
        w.n = (translated.get(w.key) ?? []).reduce((n, t) => n + (agree(t.s, w.shape) ? (t.k === (w.entry.k ?? '') ? 1 : .4) * (t.s.signs.some(x => x !== '.') ? 1 : .5) * (says.includes(t.word) ? 1 : .3) : 0), 0) * 3 + Math.min(20, w.derived) + w.entry.s.length
        if (LITTLE.has(w.pos)) w.n = w.n * 4 + 60
        if (w.gone) w.n *= .15
        if (w.entry.n) w.n *= .7
        if (w.entry.k === 'v') w.n *= { 'form I': 2, 'form II': .6 }[w.entry.g] ?? 1 // a shadda is hardly ever printed, so the plain verb is the likelier one
        for (const [word, text, times] of lang.usual) if (w.entry.w === word && text.test(w.entry.p + ': ' + w.entry.s[0].t)) w.n *= times
    }
    for (const w of words) for (const o of w.of) {
        const verb = /verbal noun|participle/.test(o.what), noun = /^(?:plural|dual|feminine|singulative)/.test(o.what) // أموال is the plural of مَال and not of مَالَ
        o.to = near(o.word, verb ? w => w.entry.k === 'v' : noun ? w => w.entry.k !== 'v' : undefined, verb)
        if (o.to && w.entry && /verbal noun|participle/.test(o.what)) (w.entry.f ??= []).push([o.what + ' of', o.to.entry.w])
        // a word that is made of a verb has its root
        if (o.to?.entry.r && w.entry && !w.entry.r) w.entry.r = o.to.entry.r
    }
    /* the forms: of every entry its own, and of a page that is none those of its base */
    const relations = [''], number = new Map([['', 0]]), forms = new Map
    const relate = what => { if (!number.has(what)) { number.set(what, relations.length); relations.push(what) } return number.get(what) }
    const add = (to, text, what) => {
        what = what.replace(/^(?:masculine|common) (?=plural)|(?<=^feminine|^masculine) singular$/, '').replace('female equivalent', 'feminine')
        const s = shapeOf(text); if (!s.key || /[^\u0621-\u064a]/.test(s.key)) return
        const shape = pack(s); if (s.key === to.key && shape === pack(to.shape)) return
        const id = s.key + '\t' + shape, all = to.forms.get(id), [head, who] = what.split(': ')
        if (!all) { to.forms.set(id, new Map([[head, new Set(who ? [who] : [])]])); return }
        const there = all.get(head); if (there) { if (who) there.add(who) } else all.set(head, new Set(who ? [who] : []))
    }
    for (const w of words) if (w.entry) w.forms = new Map
    for (const w of words) {
        const targets = w.entry ? [[w, '']] : w.of.filter(o => o.to).map(o => [o.to, o.what])
        if (!targets.length) { if (!w.entry) count('forms without a word'); continue }
        for (const [to, what] of targets) {
            if (what) add(to, w.w, what)
            for (const [text, said] of w.all) add(to, text, what ? /plural|dual/.test(said) && !/plural|dual/.test(what) ? what + ', ' + said.replace(/^feminine /, '') : what : said)
        }
    }
    // participles and verbal nouns nobody has written a page for have no table either
    const shapes = new Set(words.filter(w => w.entry).map(w => w.key + '\t' + pack(w.shape)))
    for (const w of words) if (w.entry) for (const [id, whats] of [...w.forms]) if (shapes.has(id) && [...whats.keys()].every(x => /variant|alternative|with a pronoun/.test(x))) w.forms.delete(id)
    for (const w of words) if (w.entry?.k === 'v') for (const [id, whats] of [...w.forms]) {
        const what = [...whats.keys()].find(x => /participle|verbal noun/.test(x)); if (!what) continue
        if (shapes.has(id)) { w.forms.delete(id); continue } // it has a page
        const text = w.texts.get(id); if (!text) continue
        // of قَاضٍ the last letter comes back: قَاضِيَة
        const weak = /\u064d$/.test(text) ? text.slice(0, -1) + 'ِي' : null, still = /\u0649|\u064b/.test(text.slice(-2))
        const ends = /participle/.test(what) ? weak ? [['', ''], ['َة', ''], ['ًا', ' (accusative)'], ['َات', ', plural']] : still ? [] : [['َة', ''], ['ُونَ', ', plural'], ['ِينَ', ', plural'], ['ِي', ', plural'], ['ُو', ', plural'], ['َات', ', plural'], ['ًا', ' (accusative)']]
            : /ة$/.test(text) ? [] : [['ًا', ' (accusative)'], ['َات', ', plural']]
        for (const [end, more] of ends) add(w, (weak ?? text) + end, what + more)
        if (weak) for (const end of ['ُونَ', 'ِينَ']) add(w, text.slice(0, -1) + end, what + ', plural')
    }

    const last = async () => { // the entries and forms as they are written, by the weights of now
        const lists = new Map
        for (const w of words) if (w.entry) { w.entry.q = Math.round(4 * Math.log2(1 + w.n)); const l = lists.get(w.key); if (l) l.push(w); else lists.set(w.key, [w]) }
        for (const l of lists.values()) l.sort((a, b) => b.n - a.n).forEach((w, i) => { w.no = i })
        const out = [], outForms = []
        for (const [key, l] of lists) for (const w of l) {
            out.push([key, JSON.stringify(w.entry), 1e6 - w.no])
            for (const [id, whats] of w.forms) {
                const [from, shape] = id.split('\t'), every = [...whats.keys()], names = every.filter(x => !((!x || x === 'form') && every.length > 1 || x === 'feminine plural' && every.includes('plural')))
                // the subjunctive is only named where it looks different from the present
                const heads = names.some(x => /^present/.test(x)) ? names.filter(x => !/^(?:subjunctive|jussive)/.test(x)) : names.some(x => /^subj/.test(x)) ? names.filter(x => !/^jussive/.test(x)) : names
                const said = heads.slice(0, 2).map(x => x + (whats.get(x).size ? ': ' + [...whats.get(x)].filter((p, i, a) => !(p.startsWith('they f') && a.includes('they'))).join(', ') : '')).join('; ')
                let same = 0; while (same < from.length && from[same] === key[same]) same++
                outForms.push([from, [(from.length - same).toString(36).padStart(2, '0') + key.slice(same), relate(said).toString(36), w.no.toString(36), shape, w.entry.q.toString(36), LITTLE.has(w.pos) ? 'l' : w.entry.n ? 'm' : w.entry.k ?? ''].join('|'), w.entry.q])
            }
        }
        return { out, outForms, lists }
    }
    // how often a word is really meant: the example sentences are read with the weights so far, and what is found in them counts
    let made = await last()
    const table = rows => { const m = new Map; for (const [k, v, q] of rows.sort((a, b) => b[2] - a[2])) { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]) } return async k => m.get(k) ?? [] }
    const dict = { meta: { relations }, word: table(made.out), form: table(made.outForms) }, met = new Map
    for (const s of new Set(sentences)) for (const m of s.matchAll(/[\u0621-\u0652\u0670\u0671]+/g)) {
        if ((m[0].match(/[\u064b-\u0652]/g) ?? []).length * 2 < m[0].length - 2) continue
        const r = await readings(dict, m[0], { before: s.slice(0, m.index) }); if (r.list.length) { const id = r.list[0].entry.w + '\t' + r.list[0].entry.p + '\t' + r.list[0].entry.s[0].t; met.set(id, (met.get(id) ?? 0) + 1) }
    }
    for (const w of words) if (w.entry) w.n += 4 * (met.get(w.entry.w + '\t' + w.entry.p + '\t' + w.entry.s[0].t) ?? 0)
    made = await last()
    const total = { lines, entries: made.out.length, words: made.lists.size, forms: new Set(made.outForms.map(f => f[0])).size, links: made.outForms.length, sentences: sentences.length }
    const meta = { format: 1, ranked: 1, lang: lang.code, name: lang.name, source: lang.source, site: lang.site, licence: lang.licence, licenceUrl: lang.licenceUrl, date,
        changes: 'Shortened and rearranged for Recto; extracted with wiktextract, kaikki.org', count: { entries: total.entries, words: total.words, forms: total.forms }, relations }
    return { ...await write({ meta, words: made.out, forms: made.outForms, deflate, block }), count: total, left, unknown: {} }
}

/** Do the signs of two spellings go together? Where one has none, it says nothing. */
const agree = (a, b) => a.key === b.key && a.letters.every((c, i) => c === b.letters[i] || c === 'ا' || b.letters[i] === 'ا' || c === 'ه' || c === 'ي')
    && a.signs.every((s, i) => { const t = b.signs[i]; return i === a.signs.length - 1 || s === '.' || t === '.' || s === t || s === 'S' || /[nNm]/.test(s + t) })

const texts = (s, raw) => {
    const all = (s.glosses ?? []).map(clean).filter(Boolean), mood = LABELS.exec(clean((s.raw_glosses ?? []).at(-1)))?.[1], l = mood && !all.at(-1)?.startsWith('(') ? mood.split(/, /).filter(x => x && !DULL.test(x)).slice(0, 4) : []
    return { all, l }
}
/** One page: { w, key, shape, pos, entry or null, of: [{ word, what }], all: [[form, what it is]], derived, gone }. */
function read(e, count) {
    const forms = e.forms ?? [], w = bare(forms.find(f => f.tags?.includes('canonical'))?.form ?? e.word).replace(/^اَ?ل(?=لّ)/, 'ال'), raw = forms.find(f => f.tags?.includes('canonical'))?.form ?? ''
    if (['character', 'symbol', 'suffix', 'prefix', 'affix', 'infix', 'interfix', 'circumfix', 'punct', 'root'].includes(e.pos) || /^ـ/.test(raw) || e.pos === 'pron' && e.senses.some(s => s.tags?.includes('enclitic'))) { count('entries: letters, parts of words'); return null }
    if (!/^[\u0621-\u065f\u0670\u0671\s]+$/.test(w)) { count('entries: with other signs'); return null }
    const shape = shapeOf(w), of = [], s = [], heads = new Map, plainForms = forms.filter(f => !f.source)
    for (const m of e.senses) {
        const { all, l } = texts(m), last = all.at(-1); if (!last || m.tags?.includes('misspelling') || /^For non-idiomatic uses/.test(last)) continue
        const base = m.form_of?.[0] ?? m.alt_of?.[0]
        const spelt = !base && /^((?:[\w-]+ )?(?:spelling|form)) of ([\u0621-\u0671]+)(?: \([^)]*\))?$/.exec(last) // "Egypt spelling of ..."
        if (spelt) { of.push({ word: spelt[2], what: spelt[1] }); continue }
        if (base && !(/:$/.test(all[0]) && all.length > 1)) {
            const what = clean(last.split(/ of /)[0]).replace(/ \(form [IVXq]+\)/, ''), known = m.alt_of ? /^\w[\w -]{0,30}$/.test(what) ? what[0].toLowerCase() + what.slice(1) : 'variant' : what[0]?.toLowerCase() + what.slice(1)
            for (const b of m.form_of ?? m.alt_of) of.push({ word: b.word.replace(/[\s:].*$/, ''), what: known.length < 40 ? known : 'form' })
            // "that" is all that is said of some
            if (!/: ./.test(last)) continue
        }
        // a common part and special ones: 2, 2a, 2b
        const x = { t: shorten(last, 220) }; if (l.length) x.l = l
        const own = (m.examples ?? []).filter(x => x.text && (x.translation ?? x.english) && x.text.length < 160).sort((a, b) => !!a.ref - !!b.ref || a.text.length - b.text.length).slice(0, 2).map(x => [clean(x.text), clean(x.translation ?? x.english)]).filter(x => x[1].length < 200)
        if (own.length) x.x = own
        if (all.length > 1) {
            const top = all[0]; let h = heads.get(top)
            if (!h) { heads.set(top, h = { no: heads.size + 1, n: 0 }); if (!/:$/.test(top) || top.length > 60) s.push({ t: shorten(top, 220), n: String(h.no) }) }
            x.n = h.no + String.fromCharCode(97 + h.n++ % 26)
        } else { x.n = String(heads.size + 1); if (!heads.has(last)) heads.set(last, { no: heads.size + 1, n: 0 }) }
        if (!s.some(y => y.t === x.t)) s.push(x)
    }
    if (s.every((m, i) => m.n === String(i + 1))) for (const m of s) delete m.n // counted anyway
    if (!s.length && !of.length) { count('entries: without a meaning'); return null }
    const own = new Set(plainForms.find(f => f.tags?.includes('canonical'))?.tags ?? []), all = [], texts2 = new Map
    const put = (form, what) => { const t = bare(form); if (what === null || !t || /[\s-]/.test(t)) return; all.push([t, what]); const k = shapeOf(t); texts2.set(k.key + '\t' + pack(k), t) }
    for (const f of plainForms) {
        const t = new Set(f.tags ?? []); if (!/^[\u0621-\u0671]+$/.test(f.form) || t.has('table-tags')) continue
        if (t.has('canonical')) { if (bare(f.form) !== w) put(f.form, 'variant'); continue }
        if (e.pos === 'verb') { if (t.has('alternative')) put(f.form, 'variant'); else if (t.has('noun-from-verb')) put(f.form, 'verbal noun'); else if (t.has('non-past')) put(f.form, 'present tense: he'); continue }
        put(f.form, t.has('alternative') ? 'variant' : nominal(t, own) || 'form')
    }
    // the tables. Without the vowels of the cases the most are alike, so few are left of the 70 or 140
    for (const pass of [0, 1]) for (const f of forms) if (f.source && /^[\u0621-\u0671]+$/.test(f.form)) {
        const t = new Set(f.tags ?? []); if (t.has('table-tags') || t.has('inflection-template') || t.has('error-unrecognized-form')) continue
        if (e.pos === 'verb') { if (!pass) put(f.form, verbal(t)); continue }
        if (LITTLE.has(e.pos) && [...t].some(x => /person/.test(x))) { if (!pass) put(f.form, 'with a pronoun'); continue }
        if (/^(?:prep|conj|adv)$/.test(e.pos) || t.has('definite') !== !!pass) continue // "around" has no plural
        const what = nominal(t, own), c = CASE.find(c => t.has(c)), text = pass && !/^ال/.test(shape.key) ? f.form.replace(/^[اٱ]\u064e?ل\u0652?/, '').replace(SUN, '$1') : f.form
        put(text, what ? what + (t.has('construct') && shapeOf(f.form).key.at(-1).match(/[ايو]/) && /dual|plural/.test(what) ? ' (before another word)' : '') : (/ا$/.test(shapeOf(f.form).key) && t.has('indefinite') && c === 'accusative' ? 'accusative (indefinite)' : c ? c + ' (before another word)' : ''))
    }
    const out = { w, p: KIND[e.pos] ?? e.pos }, roman = plainForms.find(f => f.tags?.includes('romanization'))?.form
    if (KINDS[e.pos]) out.k = KINDS[e.pos]
    if (e.pos === 'name') out.n = 1
    if (roman) out.i = roman
    const order = [...own].find(t => /^form-/.test(t)); if (e.pos === 'verb' && order) out.g = 'form ' + order.slice(5).toUpperCase().replace('Q', 'q')
    if (e.pos === 'noun') { const g = ['masculine', 'feminine'].filter(x => own.has(x)); if (g.length) out.g = g.map(x => x[0] + '.').join(' or ') }
    const root = e.etymology_templates?.find(t => /^ar-root(?:box)?$/.test(t.name))?.args?.[1]; if (root && /^[\u0621-\u064a]( [\u0621-\u064a]){1,4}$/.test(root)) out.r = root
    const f = [], head = (name, test) => { const l = [...new Set(plainForms.filter(x => test(new Set(x.tags ?? []))).map(x => bare(x.form)))].slice(0, 3); if (l.length) f.push([name, l.join('، ')]) }
    if (e.pos === 'verb') { head('present', t => t.has('non-past')); head('verbal noun', t => t.has('noun-from-verb')) } else {
        head('plural', t => t.has('plural') && !t.has('canonical') && !t.has('feminine')); head('feminine', t => t.has('feminine') && !t.has('plural') && !t.has('dual') && !t.has('canonical') && !t.has('singulative'))
        head('one', t => t.has('singulative')); head('comparative', t => t.has('elative'))
    }
    if (f.length) out.f = f
    out.s = s
    const sy = [...new Set([...(e.synonyms ?? []), ...e.senses.flatMap(s => s.synonyms ?? [])].map(y => bare(y.word ?? '')))].filter(y => y && /^[\u0621-\u0671\s]+$/.test(y)).slice(0, 10); if (sy.length) out.sy = [['', sy]]
    const lines = (e.etymology_text ?? '').split('\n'); let o = /^Etymology tree/.test(lines[0]) ? lines.slice(1).filter(l => /^(?:From|Inherited|Borrowed|Learned|Perhaps|Probably|Possibly|Uncertain|Unknown)\b/.test(l)).join(' ') : lines.join(' ')
    o = clean(o); if (o.length > 8) out.o = shorten(o, 200)
    return { w, key: shape.key, shape, pos: e.pos, entry: s.length ? out : null, of, all, texts: texts2, derived: e.derived?.length ?? 0, gone: s.length > 0 && s.every(m => m.l?.some(l => GONE.test(l))) }
}

export const ar = {
    ...spoken.ar, edition: 'en', source: 'Wiktionary', ranked: true, build,
    site: 'https://en.wiktionary.org/', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    /** Words two readings of which are both common, so that the measure needs a push. */
    usual: [['يَوْمَ', /^conj/, .02], ['مَا', /^conj/, .2], ['وَاحِد', /^pron/, .02], ['أَمْر', /matter/, 6], ['هِنْد', /given name/, .1], ['مَضَى', /to be sharp/, .1], ['رَأَى', /to see \(/, 8],
        ['مَال', /property/, 3], ['مَالَ', /to bend/, .5], ['كَمَال', /perfection/, 40], ['سَاقَ', /to drive/, 1.6], ['سَقْي', /watering/, 6], ['نُقْطَة', /dot/, 2], ['سُوق', /market/, 2], ['بَدَلًا', /instead/, 60], ['رُوح', /spirit/, 2], ['نَظَر', /seeing/, 2]],
}
