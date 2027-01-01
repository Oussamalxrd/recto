// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Arabic in German and in French, through English: what an Arabic word means in English, and what that is in the other language.
//
// An English word alone is no bridge: "bank" is Ufer and Bank, "matter" is Sache and Materie. So it is never the word that is looked up but
// one meaning of it, a row in the tables of translations of the English Wiktionary. Which row it is is decided by what speaks for it:
//   - the Arabic word itself stands in that row, too
//   - the English meanings beside it ("matter, affair, concern") lead to the same German word
//   - the German word, looked up in English, means those as well
//   - the words in brackets ("spring (of water)") are in the name of the row
//   - the German or French Wiktionary has the Arabic word under that German word
// A row nothing speaks for is taken only if it is the first one, and never beside one with a better reason. A pronoun, an article or
// another small word is never what a noun, a verb or an adjective means. FreeDict is asked only for a word nothing else has anything for.
//
//   FreeDict Arabic-English (arabeyes.org): GNU General Public License, version 2 or later
import fs from 'node:fs'; import path from 'node:path'
import { slice } from './slices.mjs'; import { everything } from './file.mjs'
import { fold, shapeOf } from '../../web/js/dictionary/arabic.js'; import { unlink } from '../../web/js/dictionary/lookup.js'

const MOST = { words: 4, senses: 8 }
const DIALECT = /Alemannic|Bavarian|Low-German|Plautdietsch|Luxemb|Pennsylvania|Swabian|Central-Franconian|Palatine|Rhine|Ripuarian|Silesian|Zipser|Hunsrik|Cimbrian|transliteration|Middle|Old-/i
const SELDOM = /archaic|obsolete|dated|rare|uncommon|historical|colloquial|informal|slang|vulgar|derogatory|regional|dialect|Switzerland|Austria|Louisiana|Quebec|Canada|Belgium|childish|poetic|literary|plural$/i
const ARTICLE = { de: /^(?:der|die|das|ein|eine|sich|jemanden|jemandem|etwas|jdn\.?|jdm\.?|etw\.?) /i, fr: /^(?:une?|les?|la|se|qqn|qqch|quelqu[’']un|quelque chose) |^(?:l|s)[’'](?=\p{L})/iu }
const clean = (w, into) => { let t = w.replace(/[\u200e\u200f\u2066-\u2069]/g, '').replace(/^\((sich|se)\) /, '$1 ').replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/’/g, "'").split(/ (?:or|oder|ou) |[;/]/)[0].replace(/[.!?…]+$/, '').trim(); const sich = /^(?:sich|se) |^s'/i.exec(t)?.[0]; t = t.replace(ARTICLE[into], '').trim(); return { w: sich ? sich.toLowerCase() + t : t, k: t.toLowerCase() } }
const STOP = new Set('a an the of to in on or and for with by from at as that which who it its is be being been not one some any etc esp something someone somebody thing person make'.split(' '))
const words = t => (t.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(w => !STOP.has(w)).map(w => w.replace(/ies$/, 'y').replace(/(?:tten|ting|ing|ed|es|s)$/, ''))

/* -------------------------------------------------- the sources -------------------------------------------------- */

/** FreeDict: word without signs -> its English words. */
export function freedict(folder) {
    const file = path.join(folder, 'source', 'freedict', 'ara-eng', 'ara-eng.tei'), out = new Map; if (!fs.existsSync(file)) throw new Error('Missing: ' + file)
    for (const [, entry] of fs.readFileSync(file, 'utf8').matchAll(/<entry>(.*?)<\/entry>/gs)) {
        const word = /<orth>(.*?)<\/orth>/s.exec(entry)?.[1].trim(); if (!word || /\s/.test(word)) continue
        const list = [...entry.matchAll(/<quote>(.*?)<\/quote>/gs)].map(m => m[1].trim().toLowerCase().replace(/^to /, '')).filter(w => /^[a-z][a-z' -]*$/.test(w))
        for (const k of new Set([fold(word), fold(word.replace(/^ال(?=..)/, ''))])) { const l = out.get(k) ?? new Set; list.forEach(w => l.add(w)); out.set(k, l) }
    }
    return out
}
/** English word -> [{ kind, rows: [{ name, own: [{ w, k }], ar }] }] */
async function tables(folder, into, RAW) {
    const out = new Map
    for await (const { word, pos, translations } of slice(folder, 'en', 'tables')) {
        const rows = [...Map.groupBy(translations.filter(t => t.c === into || t.c === 'ar'), t => t.s ?? '')].map(([name, l]) => {
            const all = l.filter(t => t.c === into && !DIALECT.test([t.t, t.r].join())).map(t => ({ ...clean(t.w, into), seldom: SELDOM.test([t.t, t.r, t.n].join()), fem: t.t?.includes('feminine') && !t.t.includes('masculine') })).filter(t => /^[\p{L}][\p{L}' -]*$/u.test(t.w) && t.w.length < 40 && t.k !== 'etc'), good = all.filter(t => !t.seldom)
            return { name, low: !good.length, own: (good.length ? good : all).filter((t, i, a) => a.findIndex(x => x.k === t.k) === i).slice(0, 5), ar: l.filter(t => t.c === 'ar').map(t => shapeOf(t.w.replace(/[\u200e\u200f\u2066-\u2069]/g, '').replace(/\s*\([^)]*\)/g, '').trim())) }
        }).filter(r => r.own.length)
        if (!rows.length) continue
        for (const id of new Set([word, word.toLowerCase()])) { const l = out.get(id), e = { word, kind: RAW[pos] ?? 'x', rows }; if (l) l.push(e); else out.set(id, [e]) }
    }
    return out
}

/* ------------------------------------------------- an English meaning ------------------------------------------------- */

// "to be or become generous" is no verb in English, and none in German: großzügig sein oder werden
const PUT = {
    de: { be: 'X sein', become: 'X werden', both: 'X sein oder werden', make: 'X machen' },
    fr: { be: 'être X', become: 'devenir X', both: 'être ou devenir X', make: 'rendre X' },
}
const upper = w => w[0].toUpperCase() + w.slice(1)
/** What English says by a form of the word is put into that form, or left out: "birds" is Vögel, "more just" gerechter, "drilling" das Bohren. f: how the word is bent. */
const FORMED = {
    de: { plural: (w, f) => f?.Plural?.split(', ')[0], more: (w, f) => f?.Komparativ?.split(', ')[0], doing: w => /^\p{Ll}+n$/u.test(w) && upper(w), being: w => /^\p{Ll}+n$/u.test(w) && w + 'd' },
    fr: { plural: (w, f) => f?.Pluriel?.split(', ')[0] ?? (/[sxz]$/.test(w) ? w : w + 's'), more: w => ({ bon: 'meilleur', mauvais: 'pire' })[w] ?? 'plus ' + w, doing: w => `fait ${/^[aeiouyhéèêâîôœ]/.test(w) ? 'd’' : 'de '}${w}` },
}
// "a male given name, equivalent to English John"
const NAMED = [[/^an? male given name(?:[,:] (?!equivalent|from)(.+))?/, 'männlicher Vorname', 'prénom masculin'], [/^an? female given name(?:[,:] (?!equivalent|from)(.+))?/, 'weiblicher Vorname', 'prénom féminin'], [/^an? (?:unisex )?given name(?:[,:] (?!equivalent|from)(.+))?/, 'Vorname', 'prénom'], [/^an? surname(?:[,:] (?!equivalent|from)(.+))?/, 'Familienname', 'nom de famille']]
const nameOf = (gloss, into) => { for (const [x, de, fr] of NAMED) { const m = x.exec(gloss); if (m) { const who = m[1]?.replace(/\(.*$/, '').split(/,| and | or |;/)[0].trim(); return (into === 'de' ? de : fr) + (who && /^\p{Lu}[\p{L}' -]{1,20}$/u.test(who) ? `, ${who}` : '') } } }
// what hangs on a word is given up only if the whole has no row: "to be certain of", "a camel of either sex". "A kind of bird" is no kind
const HANGS = / (?:of|to|for|with|from|at|by|on|in|about|upon|towards?|against|into)$/
const HEAD = /^((?!(?:kind|type|sort|species|part|piece|act|name|state|form|variety|member|genus|quality|process|place|time|one|someone|something|anything|that|this|what|who|those|noun|any|all|set|group|way|lack|number|unit|end|side)\b)[a-z]+) (?:of|with|for|in|from|who|which|that|used|made|given|on|worn) /
const ROUND = [[/^(?:be or become|become or be|be or get) (.+)$/, 'both'], [/^(?:be|feel) (.+)$/, 'be'], [/^become (.+)$/, 'become'], [/^(?:make|render|cause to be|cause to become) (?:(?:something|someone|somebody) )?(.+)$/, 'make']]
const ANYBODY = /^(?:(?:some|any|every|no)(?:one|body|thing)|person|thing|one)$/ // "something used to catch flies" is no word for something
const TAIL = / (?:something|someone|somebody|oneself|sth|sb|one's self|a thing|a person|people)$/
const plain = t => { for (let was; was !== t;) { was = t; t = t.replace(/\s*[([][^()[\]]*[)\]]/g, '') } return t.replace(/\s*[([].*$/, '') } // "someone بِ (bi) something" stands in brackets itself
/** The parts of a meaning that are words: "spring, source (of water)" -> [{ t: 'spring' }, { t: 'source' }], and what stands in brackets. */
export function partsOf(gloss, kind) {
    const about = [...gloss.matchAll(/\(([^)]*)\)/g)].map(m => m[1]).filter(x => !/\p{Script=Arabic}/u.test(x)).join(' ')
    const text = plain(gloss.replace(/^(?:\p{Script=Arabic}[^:]*: )?(?:(?:female|feminine) equivalent|synonym|ellipsis|plural|alternative (?:form|spelling)) of .*?[“"]([^”"]+)[”"].*$/u, '$1')).replace(/^.*\b(?:equivalent to|same as)\b.*$/, '')
    const out = []
    for (const p of text.split(/[,;/]| and (?=to )/).flatMap(p => /^\s*(?:to )?(?:an? |the )?\S+(?: \S+)? or (?!become|be |get )/.test(p) && !/\b(?:be|become) or /.test(p) && p.split(/ or /).at(-1).trim().split(' ').length < 4 ? p.split(/ or /) : [p])) { // "an ornament of pearl or silver" is no silver
        let t = p.trim().replace(/[.:!?]+$/, '').replace(/^(?:or|and|also|especially|esp\.|e\.g\.|i\.e\.) /, '').replace(/^(?:an?|the|one's|his|one(?= third| fourth| fifth| half)) /i, ''), verb = false
        if (/^to /.test(t)) { t = t.slice(3); verb = true }
        while (TAIL.test(t)) t = t.replace(TAIL, '')
        if (!t || t.length > 36 || /\p{Script=Arabic}/u.test(t) || t.split(' ').length > 5) continue
        const r = (verb || kind === 'v') && ROUND.find(([x]) => x.test(t))
        out.push({ t, ...r && { adj: r[0].exec(t)[1].replace(/^(?:very|too|so) /, ''), put: r[1] } })
    }
    return { about, parts: out }
}

/* --------------------------------------------------- the bridge --------------------------------------------------- */

const SMALL = /pron|artik|article|determin|déterminant|konjunktion|conjonct|präposition|préposition|partikel|particule|kontraktion/i
// those that have a noun, too: "das Ich", "le moi"
const VERY_SMALL = { de: 'ich du er sie es wir ihr mich dich ihn uns euch mir dir ihm ihnen sich was wer wen wem wessen der die das den dem des ein eine einer eines einem einen dieser diese dieses jener jene jenes welcher welche welches mein dein unser und oder aber dass zu in an auf von mit bei aus nach für um'.split(' '),
    fr: 'je tu il elle on nous vous ils elles me te se le la les lui leur leurs moi toi soi qui que quoi dont où quel quelle un une des du de au aux à en dans par pour sur avec et ou mais si ce cet cette ces celui celle ceux mon ma ta sa mes tes ses notre votre'.split(' ') }
const same = (a, b) => a.key === b.key && a.signs.every((s, i) => { const t = b.signs[i]; return i === a.signs.length - 1 || s === '.' || t === '.' || t === undefined || s === t || s === 'S' && /[AUI]/.test(t) || t === 'S' && /[AUI]/.test(s) })

/** back: German word -> [{ kind, s }], its pages in the English Wiktionary; direct: Arabic word -> the German words it stands under in the German one. */
export async function bridge({ folder, into, near, RAW, back }) {
    const english = await tables(folder, into, RAW), free = freedict(folder)
    const own = everything(fs.readFileSync(path.join(folder, into + '.dictionary'))), weight = new Map // how much a word of the language counts
    own.words.forEach(([, t], i) => { const e = JSON.parse(t), k = e.w.toLowerCase(); if (!weight.has(k) || into === 'de' && weight.get(k).n < t.length) weight.set(k, { n: into === 'de' ? t.length : own.words.length - i, e }) })
    // the English words in the form they stand in the tables
    const en = everything(fs.readFileSync(path.join(folder, 'en.dictionary'))), bases = new Map
    for (const [key, value] of en.forms) { const l = unlink(key, value), what = en.meta.relations[l.relation] ?? '', how = /^plural/.test(what) ? 'plural' : /comparative/.test(what) ? 'more' : /(?:-ing|present participle|gerund)/.test(what) ? 'ing' : null; if (how) { const all = bases.get(key) ?? []; all.push({ base: l.capitalBase ? upper(l.base) : l.base, how }); bases.set(key, all) } }
    // the small words of the other language: what has an entry as a noun, verb or adjective there, or as an adverb, is none
    const some = new Map; for (const [, t] of own.words) { const e = JSON.parse(t), k = e.w.toLowerCase(), l = some.get(k); if (l) l.add(e.k ?? e.p); else some.set(k, new Set([e.k ?? e.p])) }
    const isSmall = w => { const l = some.get(w); return !!l && ![...l].some(p => /^[vna]$|[Aa]dverb|^(?:Substantiv|Nom)/.test(p)) && [...l].some(p => SMALL.test(p)) }
    const small = new Set([...some.keys()].filter(isSmall).concat(VERY_SMALL[into]))
    const bend = Object.fromEntries([...weight].filter(([, x]) => x.e.f).map(([k, x]) => [k, Object.fromEntries(x.e.f)]))
    const means = new Map, turned = new Map // German word -> what it is in English; English word -> the German ones that are it before anything else
    for (const [w, list] of back) for (const e of list) {
        if (e.kind === 'm') continue
        const k = w.toLowerCase(), all = means.get(k) ?? new Set; means.set(k, all)
        e.s.forEach((m, i) => { const { parts } = partsOf(m.t, e.kind); parts.forEach((p, j) => { if (ANYBODY.test(p.t)) return; all.add(p.t); if (!i && j < 2 && !/\(/.test(m.t) /* "resembling (an intermezzo)" */ && !/\s/.test(w) && !SELDOM.test((m.l ?? []).join())) { const l = turned.get(p.t), o = { w, k, kind: e.kind, j }; if (l) l.push(o); else turned.set(p.t, [o]) } }) })
    }
    // "go ahead" has "allez-y" as well, which is no verb in a dictionary, and a German noun has a capital letter
    const fit = (w, kind) => !('nvam'.includes(kind) || kind === 'adv') || !small.has(w.toLowerCase()) ? fits(w, kind) : false
    const fits = (w, kind) => into === 'fr' ? kind !== 'v' || /^(?:se |s'|ne )?[\p{L}-]+(?:er|ir|re)(?: |$)/u.test(w) : kind === 'n' ? /(?:^|[ -])\p{Lu}/u.test(w) : kind === 'v' ? /n(?: |$)/.test(w) && !/^\p{Lu}\S*$/u.test(w) : kind === 'a' ? !/^\p{Lu}/u.test(w) : true
    /** The rows of an English word that can be meant. */
    const rowsOf = (t, kind) => {
        const pages = english.get(t) ?? english.get(t.toLowerCase()) ?? [], fits = pages.map(p => ({ p, n: near(p.kind, kind) })).filter(o => o.n >= 3 || o.p.kind === 'x' || / /.test(t) && o.n >= 2).sort((a, b) => b.n - a.n)
        return fits.length ? fits.filter(o => o.n === fits[0].n).flatMap(({ p }) => p.rows.map(r => ({ ...r, en: p.word, own: r.own.filter(o => fit(o.w, kind)) })).filter(r => r.own.length)).map((r, no, all) => ({ ...r, no, of: all.length })) : []
    }
    const spare = (t, kind) => (turned.get(t) ?? []).filter(o => near(o.kind, kind) >= 4 && fit(o.w, kind) && weight.has(o.k)).sort((a, b) => a.j - b.j || weight.get(b.k).n - weight.get(a.k).n).slice(0, 2).map(o => ({ w: o.w, k: o.k }))

    /** [{ t: 'Auge', k: its words, n: how sure }] */
    /** How many meanings of a page are, looked up in English, among those of the entry: "Onkel" is the uncle and not the blind one. */
    const tells = (s, e) => { const here = new Set(e.s.flatMap(m => words(m.t))), whole = new Set(e.s.flatMap(m => partsOf(m.t).parts.map(p => p.t))), all = m => (m.t.match(/\p{L}+/gu) ?? []).flatMap(w => [...means.get(w.toLowerCase()) ?? []]); return s.reduce((n, m) => { const l = all(m); return n + (l.some(t => whole.has(t)) ? 1 : l.some(t => { const x = words(t); return x.length && x.every(w => here.has(w)) }) ? .3 : 0) }, 0) }
    return Object.assign(({ key, shape, kind, e, direct = new Set, alone }) => {
        const list = e.s.map(m => { const { about, parts } = partsOf(m.t, kind); return { m, about, all: new Set(words(m.t)), parts: kind === 'm' ? parts.slice(0, 1) : parts } }) /* "a mountain north of Medina, Saudi Arabia" */, extra = kind === 'm' ? [] : [...free.get(key) ?? []]
        const formed = (t, how, rows) => rows.flatMap(r => { const own = r.own.flatMap(o => { const w = FORMED[into][how]?.(o.w, bend[o.k]); return w ? [{ ...o, w }] : [] }); return own.length ? [{ ...r, own }] : [] })
        const look = (t, k) => {
            const than = k === 'a' && bases.get(t.toLowerCase())?.find(x => x.how === 'more'); if (than) { const l = formed(t, 'more', rowsOf(than.base, 'a')); if (l.length) return l } // "greater" has a row of its own, but that is Greater London
            const rows = rowsOf(t, k); if (rows.length || spare(t, k).length) return rows
            const more = k === 'a' && /^more ([a-z]+)$/.exec(t)?.[1]; if (more) return formed(t, 'more', rowsOf(more, 'a'))
            for (const { base, how } of bases.get(t.toLowerCase()) ?? []) {
                const l = how === 'plural' && k === 'n' ? formed(t, how, rowsOf(base, 'n')) : how === 'ing' && k === 'n' ? formed(t, 'doing', rowsOf(base, 'v')) : how === 'ing' && k === 'a' ? formed(t, 'being', rowsOf(base, 'v')) : []
                if (l.length) return l
            }
            if (HANGS.test(t)) return look(t.replace(HANGS, ''), k)
            if (k === 'n' && /^(?:fe)?male [a-z]+$/.test(t)) return look(t.replace(/^\w+ /, ''), k)
            const head = k === 'n' && HEAD.exec(t + ' ')?.[1]; return head ? rowsOf(head, 'n') : rows
        }
        const find = p => { if (p.adj && !/\b(?:about|to)\b/.test(p.adj) && !rowsOf(p.t, 'v').length) { const l = look(p.adj, 'a').map(r => ({ ...r, put: p.put })); if (l.length || !HANGS.test(p.adj)) return l; p.adj = p.adj.replace(HANGS, ''); return look(p.adj, 'a').map(r => ({ ...r, put: p.put })) } delete p.adj; return look(p.t, kind) }
        for (const g of list) for (const p of g.parts) { p.rows = find(p); p.gives = new Set(p.rows.flatMap(r => r.own.map(o => o.k))) }
        /** What speaks for a German word in this meaning. */
        const hit = (o, p, g) => {
            let n = direct.has(o.k) ? 4 : 0
            n += 3 * Math.min(2, g.parts.filter(x => x !== p && x.t !== p.t && x.gives.has(o.k)).length)
            n += 1 * Math.min(2, list.filter(x => x !== g && x.parts.some(y => y.t !== p.t && y.gives.has(o.k))).length)
            if (!weight.has(o.k)) n -= .5
            if (o.fem && !e.fe && kind === 'n' && /^(?:fe)?male |person|man\b/.test(g.m.t)) n -= .5
            const there = means.get(o.k); if (there) n += (there.has(p.adj ?? p.t) ? 1 : 0) + 1.5 * Math.min(2, g.parts.filter(x => x !== p && there.has(x.adj ?? x.t)).length)
            return n
        }
        const out = [], taken = new Set
        const meaning = (g, every) => {
            const around = new Set(words(g.about + ' ' + (g.m.l ?? []).join(' '))), found = []
            for (const [i, p] of g.parts.entries()) {
                const en = p.adj ?? p.t, self = words(en), spares = spare(en, p.adj ? 'a' : kind), known = spares.length > 0
                let best = p.rows.map(r => {
                    const own = r.own.map((o, j) => ({ ...o, n: hit(o, p, g) - j * .2 })).sort((a, b) => b.n - a.n), name = words(r.name)
                    const sure = (r.ar.some(a => same(a, shape)) ? 5 : 0) + 2.5 * Math.min(2, name.filter(w => around.has(w)).length) + 2 * Math.min(2, name.filter(w => !self.includes(w) && g.all.has(w)).length)
                    return { r, own, n: own[0].n + sure + (r.of === 1 ? 2 : r.no === 0 ? r.of < 4 ? 1.5 : 1 : r.no === 1 ? .5 : 0) - (known && !r.own.some(o => means.get(o.k)?.has(en)) ? 1.5 : 0) - (r.low ? 1.5 : 0) }
                })
                // "imperative" has only the row "essential action: Muss". The word that is the imperative before anything else has no row there
                if (spares.length && !best.some(x => x.n >= 2)) best.push({ r: { en, put: p.put }, own: spares.map((o, j) => ({ ...o, n: hit(o, p, g) - j })), n: 1 + hit(spares[0], p, g) })
                best = best.sort((a, b) => b.n - a.n)
                if (best.length) found.push({ i, p, ...best[0] })
            }
            if (!found.length) return
            const top = Math.max(...found.map(f => f.n)), good = found.filter(f => f.n >= (f.n === top ? every ? 1.5 : 2.5 : Math.max(2.5, top * .4))); if (!good.length) return
            const text = [], keys = new Set, plain = []
            const add = (f, o) => { const t = f.r.put ? PUT[into][f.r.put].replace('X', o.w) : o.w, k = t.toLowerCase(); if (!keys.has(k) && !taken.has(k) && text.length < MOST.words) { keys.add(k); text.push(t); plain.push(o.k) } }
            // the surest word of each first, in the order of the English ones
            for (const f of good) add(f, f.own[0])
            for (const f of good) for (const o of f.own.slice(1)) if (o.n >= Math.max(2.5, f.own[0].n * .6) && !(o.fem && !e.fe && f.own.some(x => !x.fem && o.k.startsWith(x.k.slice(0, 4))))) add(f, o)
            if (text.length) { keys.forEach(k => taken.add(k)); out.push({ t: text.join(', '), n: top, k: plain, en: g.m.t }) }
        }
        for (const [no, g] of list.entries()) {
            if (out.length >= MOST.senses) break
            const name = kind === 'm' && nameOf(g.m.t, into); if (name) { if (!taken.has(name)) { taken.add(name); out.push({ t: name, n: 9, k: [name.toLowerCase()], no }) } continue }
            const n = out.length; meaning(g, !n); if (out.length > n) out.at(-1).no = no
        }
        // FreeDict writes no vowel signs, so much there is another word of the same letters: "coward" for the cheese dealer. Only what has
        // a word in common with the English meaning is taken: "toxicity" for "the quality of toxicity"
        const told = list.flatMap(g => [...g.all]), akin = !out.length && alone ? extra.filter(t => words(t).some(w => told.some(x => x === w || w.length > 3 && x.length > 3 && x.slice(0, Math.max(4, Math.min(x.length, w.length) - 2)) === w.slice(0, Math.max(4, Math.min(x.length, w.length) - 2))))) : []
        if (akin.length) { // only what two of its words agree on, or the only one there is
            const g = { m: { t: '' }, about: '', all: new Set, parts: akin.slice(0, 12).map(t => { const rows = rowsOf(t, kind); return { t, rows, gives: new Set(rows.flatMap(r => r.own.map(o => o.k))) } }) }
            g.parts = g.parts.filter(p => p.rows.length); list.push(g)
            if (g.parts.length === 1 && g.parts[0].rows.length === 1 || g.parts.some(p => [...p.gives].some(k => g.parts.some(x => x !== p && x.gives.has(k))))) { meaning(g, false); if (out.length) out.free = true }
        }
        return { s: out, free: out.free }
    }, { tells })
}
