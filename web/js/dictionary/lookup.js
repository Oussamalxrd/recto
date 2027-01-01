// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// From a word in a book to its entries. Also how "form to base word" is written down: in the key's own letters, since most forms
// are the base word with an ending. "anmutigem" → "`02|7": the sort of link as one letter, take 2 letters off, add nothing, relation 7.
// tools/dictionary/link.mjs writes it.
// lead: asked for far more often than a word that is spelled like the form ("went" is a way, too).
export const CAPITAL_FORM = 1, CAPITAL_BASE = 2, PARTICIPLE = 4, OLD = 8, LEAD = 64, KINDS = ['', 'v', 'a', 'n']

const OUTDONE = 2.5, weight = e => e.h === undefined ? e.s.length : /^Artikel/.test(e.p) ? 1e5 : /\s/.test(e.w) ? 0 : e.h // "den" is the article before all
const shouts = w => w.length > 1 && w !== w.toLowerCase() && w === w.toUpperCase()

export function unlink(key, value) {
    const [body, relation] = value.split('|'), sort = body.charCodeAt(0) - 48
    return { base: key.slice(0, key.length - parseInt(body.slice(1, 3), 36)) + body.slice(3), relation: relation ? parseInt(relation, 36) : 0, kind: KINDS[sort >> 4 & 3],
        capitalForm: !!(sort & CAPITAL_FORM), capitalBase: !!(sort & CAPITAL_BASE), participle: !!(sort & PARTICIPLE), old: !!(sort & OLD), ...sort & LEAD && { lead: true } }
}

/**
 * In a dictionary of another language the first entry may have no meaning, and one behind it may: "gewesen" has an entry of its own as an
 * adjective, but it is from "sein". That one goes first, if it is surely the same word: "einen" is no form of "to unite", nor "will" the noun.
 */
const LITTLE = /^Artikel|pronomen$|^Kontraktion/, PARTICIPLE_OF = /partizip|particip/i
const told = (list, word, ranked) => {
    const [first] = list, low = s => s.toLowerCase()
    if (first.entry.s.length) return list
    const fits = ({ entry: e, relation = '' }) => {
        const { entry: { p, w, k } } = first, alike = [word, w].some(x => low(x) === low(e.w))
        if (!e.s.length || e.n || /^Abkürzung/.test(e.p)) return false
        if (ranked) return e.p === p ? alike : e.k === 'v' && k === 'a' && PARTICIPLE_OF.test(relation)
        return e.p === p || !LITTLE.test(p) && (e.k !== 'v' || !/^Substantiv/.test(p) || alike)
    }
    const x = list.find(fits)
    return x ? [x, ...list.filter(y => y !== x)] : list
}

/**
 * list: what to show, best first: { entry, relation } with the relation only for a base word ("Dativ Plural"). The first one is the card.
 * how: found as an 'own' entry, by its 'base' word, by an 'old' spelling, or null.
 * also: base words that are hardly meant: "Haus" is the genitive of "Hau", too.
 * hint: what the sentence asks for, see expects() of a language; bent: a verb, but none in the infinitive; named: a capital letter inside a sentence. Only a dictionary
 * whose entries are written in the order of their weight heeds them.
 */
export async function lookUp(dict, lang, text, { hint = null, bent = false, named = false } = {}) {
    const word = text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.]+$/gu, ''), big = lang.capital(word)
    const read = async key => (await dict.word(key)).map(x => JSON.parse(x))
    const meant = async l => {
        const all = (await read(lang.fold(l.base))).filter(e => lang.capital(e.w) === l.capitalBase), kind = all.filter(e => (e.k ?? 'n') === l.kind)
        if (dict.meta.ranked && !l.kind && !l.old) { const rest = all.filter(e => !e.k && (lang.free.test(e.p) || lang.little.test(e.p))); if (rest.length) return rest } // "better" is from the adverb "well", not from a well
        if (dict.meta.into && !dict.meta.ranked && !l.kind) { const rest = all.filter(e => !e.k); if (rest.length) return rest } // "seine" is from the pronoun "sein"
        return kind.length ? kind : dict.meta.ranked && l.kind === 'v' ? [] : all
    }
    const at = async key => {
        let own = await read(key), links = (await dict.form(key)).map(x => unlink(key, x))
        if (lang.capitalNouns && !big) { // no noun, unless there is nothing else
            const a = own.filter(e => !lang.capital(e.w)), b = links.filter(l => !l.capitalForm)
            if (a.length + b.length) { own = a; links = b }
        }
        if (big && own.some(e => e.n)) own = own.filter(e => !e.a) // "Dios" is God; that a "dios" is any god says only the other edition
        const bases = []
        for (const l of links) for (const entry of await meant(l)) {
            const same = l.capitalForm === big, id = JSON.stringify(entry), there = bases.find(b => b.id === id)
            if (there) { there.participle ||= l.participle; there.same ||= same; if (l.lead || dict.meta.ranked && there.old && !l.old) Object.assign(there, { lead: there.lead || !!l.lead, old: l.old, relation: dict.meta.relations[l.relation] ?? '' }) } else bases.push({ entry, id, same, verb: l.kind === 'v', relation: dict.meta.relations[l.relation] ?? '', participle: l.participle, old: l.old, lead: !!l.lead })
        }
        return own.length + bases.length ? (dict.meta.ranked ? ranked : order)(own, bases) : null
    }
    // At the start of a sentence every word is big, so the other case comes too, behind. A village called Häusern comes last.
    const order = (own, bases) => {
        const same = e => lang.capital(e.w) === big, plain = own.filter(e => !e.n).sort((a, b) => same(b) - same(a)), names = own.filter(e => e.n)
        const silent = plain.length && !plain[0].s.length && !plain[0].k && !lang.capital(plain[0].w) // "dem", of which the other language says only that it is from "der"
        bases.sort((a, b) => (a.entry.n ?? 0) - (b.entry.n ?? 0) || b.same - a.same || b.participle - a.participle || (silent ? (b.entry.p === plain[0].p) - (a.entry.p === plain[0].p) : 0) || weight(b.entry) - weight(a.entry))
        // one explained in another language knows how much is said about a word in its own: "festen" is from "fest", and hardly the verb
        const outdone = bases[0]?.same && (silent ? bases[0].entry.s.length : plain[0]?.k === 'v' && !bases[0].verb && bases[0].entry.h > OUTDONE * plain[0].h)
        const first = !outdone && plain.some(same) || plain.length && !bases.some(b => b.same)
        const near = first ? bases.filter(b => b.participle || b.verb && b.same) : bases // beside an entry of its own: "weiß" is also from "wissen"
        const one = entry => ({ entry }), more = ({ entry, relation, old }) => ({ entry, relation, ...old && { old } })
        const people = near.filter(b => b.entry.n), things = near.filter(b => !b.entry.n)
        return { list: [...first ? plain.map(one) : [], ...things.map(more), ...first ? [] : plain.map(one), ...names.map(one), ...people.map(more)],
            also: bases.filter(b => !near.includes(b)).map(more) }
    }
    // Entries come in the order of their weight, and a link says if its base word weighs more than they do. What the sentence
    // asks for goes before that. Names come last, but where a sentence has a capital letter in the middle: "à Rouen" is the city
    // and not the cloth. At the start of one a name goes first only if it weighs more: "Léon", but not "Pierre".
    const ranked = (own, bases) => {
        const free = own[0] && lang.free?.test(own[0].p), own1 = own.length && lang.either?.(key, hint), little = e => own1 ? false : lang.little.test(e.p)
        const fits = { v: x => x.verb && !x.old, n: x => !x.verb && (x.noun || x.participle), o: x => !x.verb || !('relation' in x) || x.participle, h: x => true, p: x => x.participle || x.noun || x.verb && !('relation' in x) }[hint] ?? (() => true), fit = own1 && hint !== 'v' ? x => x.noun : fits
        const called = named && !own.some(e => lang.little.test(e.p) && !lang.capital(e.w)) // a chapter called "It", "Ce qui leur arriva"
        const spelled = own.some(e => !e.n) || bases.some(b => !b.old) // "grew" may be an old spelling of something, but it is grow
        const all = [...bases.filter(b => b.lead), ...own.map(entry => ({ entry })), ...bases.filter(b => !b.lead)].map(b => {
            const { entry, relation, old, participle } = b, x = { entry, ...'relation' in b && { relation }, ...old && { old } }
            const loud = shouts(entry.w) && !shouts(word) // "It" is not IT
            const place = called && lang.capital(entry.w) && !loud && !('relation' in x) ? -1 : (entry.n && !(big && entry === own[0]) ? 4 : 0) + (loud || !big && lang.capital(entry.w) ? 2 : 0) + (old && !b.lead ? spelled ? 1.5 : .2 : 0) + (bent && entry.k === 'v' && !('relation' in x) && bases.some(b => b.verb && !b.old) ? .5 : 0) + (hint === 'h' && !participle && !little(entry) && !lang.free.test(entry.p) ? .1 : 0) + (hint === 'p' && !participle && (entry.k === 'v' || entry.k !== 'a' && lang.noun.test(entry.p)) ? .1 : 0)
                + (free && hint === 'n' && (entry === own[0] || little(entry)) ? .5 : little(entry) || lang.free?.test(entry.p) && (entry === own[0] || hint === 'p') || fit({ ...x, participle, verb: entry.k === 'v', noun: entry.k === 'a' || lang.noun.test(entry.p) }) ? 0 : 1)
            return { x, place }
        })
        return { list: all.sort((a, b) => a.place - b.place).map(a => a.x), also: [] }
    }
    const key = lang.fold(word), bare = key.replace(/\.+$/, '') // "usw." has its full stop, "geschehen." only ends a sentence
    for (const k of new Set([key, bare])) {
        const f = k && await at(k); if (f && dict.meta.into) f.list = told(f.list, bare, dict.meta.ranked)
        if (f) return { word, how: f.list[0].old ? 'old' : 'relation' in f.list[0] ? 'base' : 'own', ...f }
    }
    for (const k of bare ? lang.guesses(bare) : []) { const f = await at(k); if (f && dict.meta.into) f.list = told(f.list, k, dict.meta.ranked)
        if (f) return { word, how: 'old', via: k, ...f } }
    return { word, how: null, list: [], also: [] }
}
