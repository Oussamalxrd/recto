// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// From what is marked in a book to what Look Up shows: a word, a phrase, a word the end of a line cut in two, a verb in two parts,
// a compound. The dictionary has the last say on all of them.
import { lookUp } from './lookup.js'

const nothing = word => ({ word, how: null, list: [], also: [] })
const ROMAN = /^(?=[IVXL]{2}|[VX]$)(?:X{0,3}|XL|LX{0,3})(?:IX|IV|V?I{0,3})$/ // "Chapter XL" isn't extra large
const LONGEST = 8 // words in a phrase; who marks more wants no dictionary

/**
 * around: { before, after }, the text of the paragraph on both sides, if there is one.
 * What lookUp() says, and maybe
 *   verb: { entry, all, part, sure }   the two-part verb this is only the first half of; sure: it is the word that is meant
 *   parts: [{ entry, all }]            the words a compound is made of, that has no entry itself
 *   phrase: true                       more than one word was marked
 */
export async function find(dict, lang, text, { before = '', after = '' } = {}) {
    const whole = clean(text), words = whole.split(' ')
    if (lang.readings) return words.length > LONGEST ? nothing(whole) : { ...await lang.readings(dict, text, { before, after }), ...words.length > 1 && { phrase: true } }
    if (!/[\p{L}\p{N}]/u.test(whole)) return nothing(whole)
    if (words.length > 1) {
        const r = words.length > LONGEST ? nothing(whole) : await lookUp(dict, lang, whole)
        // "hörte plötzlich auf": marked from the verb to its first part
        const verb = !r.how && words.length <= LONGEST && await lang.twoParts?.(dict, lang, words[0], before, whole.slice(words[0].length))
        return { ...r, word: whole, phrase: true, ...verb && { verb } }
    }
    if (lang.expects && ROMAN.test(whole)) return nothing(whole)
    const cut = await joined(dict, lang, whole, before, after)
    if (cut) return cut
    const short = lang.expects && await dotted(dict, lang, whole, after)
    if (short) return short
    const named = amid(whole, before) || !!lang.address?.(whole, after), titled = named && !!lang.titled?.(whole, before)
    const asks = lang.expects?.(before, after, whole), found = await single(dict, lang, whole, { hint: asks === 's' ? 'v' : asks, bent: asks === 's', named: named && !titled })
    // "Kneller" is a painter and no old spelling of anything
    if (lang.expects && found.how === 'old' && named && !titled && found.list.every(x => x.old && !lang.capital(x.entry.w))) return nothing(found.word)
    const verb = await lang.twoParts?.(dict, lang, found.word, before, after, found.list[0]?.entry)
    if (verb) found.verb = verb
    if (!found.how && lang.expects && /^\./.test(after)) { const etc = await lookUp(dict, lang, whole + '.'); if (etc.how) return etc }
    if (!found.how && !verb) { const parts = await lang.partsOf?.(dict, lang, found.word); if (parts) found.parts = parts }
    return found
}

async function single(dict, lang, word, sense) {
    const r = await lookUp(dict, lang, word, sense)
    if (r.how && (!lang.bound || lang.bound(r.list[0].entry.p, r.word) || !lang.inside(r.word).length)) return r
    // "Vio-line": a hyphen the book has kept from the end of a printed line
    if (/\p{L}-\p{Ll}/u.test(word)) { const s = await lookUp(dict, lang, word.replaceAll('-', '')); if (s.how) return s }
    for (const i of lang.inside?.(r.word) ?? []) {
        const s = await lookUp(dict, lang, i.word, { hint: i.hint === 'n' && sense.hint === 'v' ? 'v' : i.hint ?? sense.hint, named: sense.named || !!i.amid && amid(i.word, r.word) }); if (s.how && (!i.kind || (s.list[0].entry.k ?? 'n') === i.kind || i.said && s.list[0].entry.k === 'a')) return { ...s, list: [...i.said ? s.list.slice(0, 1).map(x => ({ entry: x.entry, relation: i.said })) : s.list, ...r.list] }
    }
    return r
}

/** Has this word a capital letter though it doesn't begin a sentence? "chez Emma", "M. Homais", but not a whole line in capitals. */
const amid = (word, before) => /^\p{Lu}[^\p{Lu}]*$/u.test(word) && /(?:[\p{L}\p{N},’')]|(?:^|\s)(?:\p{Lu}|MM|Mm?es?|Mlles?|Mrs?|Dr|St)\.)\s*$/u.test(before)

/** "M. Homais", "Mr. Holmes": the full stop belongs to the word. At the end of a sentence it doesn't. */
const dotted = async (dict, lang, word, after) => {
    if (!/^\./.test(after) || !(word.length === 1 || lang.capital(word) && /^\.\s*[\p{Lu}\p{Ll}]/u.test(after) && (word.length < 4 || word.length < 7 && !(await dict.word(lang.fold(word))).length))) return null
    const key = lang.fold(word) + '.'
    if (word.length === 1 && (await dict.word(lang.fold(word))).some(x => lang.little.test(JSON.parse(x).p))) return null // "It is I."
    if (word.length === 1 && lang.capital(word) && !lang.title?.test(word)) return nothing(word) // "L. L." are the initials of somebody
    return (await dict.word(key)).length || (await dict.form(key)).length ? { ...await lookUp(dict, lang, word + '.'), word: word + '.' } : null
}

/** "Vio-line", or "Vio- line": only one half of it is marked. "Ein- und Ausgang" is none, for the dictionary knows no "Einund". */
const joined = async (dict, lang, word, before, after) => {
    // "va-t-il" is no "vat", and of "est-ce" only what has an entry of its own is a word
    if (lang.clitics?.(after)) {
        const t = /^t$/i.test(word) && /-$/.test(before) && await lookUp(dict, lang, word + lang.clitics(after))
        return t?.how ? t : null
    }
    const chain = lang.hyphened && await hyphened(dict, lang, word, before, after)
    if (chain) return chain
    const behind = /^[\u00ad\u2060]*[-\u2010]\s*(\p{Ll}+)/u.exec(after)?.[1], front = /(\p{L}+)[-\u2010]\s*$/u.exec(before)?.[1]
    for (const w of [behind && word + behind, front && !lang.capital(word) && front + word]) {
        const r = w && await lookUp(dict, lang, clean(w)); if (r?.how && !(lang.expects && r.list[0].entry.n && !lang.capital(w))) return r
    }
    return null
}

/** "peut-être", "to-day", "drawing-room": one word in the book, or three, though a tap marks only a part of it. */
const hyphened = async (dict, lang, word, before, after) => {
    const front = /(?:[\p{L}\p{N}'’]+[-\u2010\u2011])+$/u.exec(before)?.[0] ?? '', behind = /^(?:[-\u2010\u2011][\p{L}\p{N}'’]+)+/u.exec(after)?.[0] ?? ''
    if (!front && !behind) return null
    const all = (front + word + behind).split(/[-\u2010\u2011]/), at = front.split(/[-\u2010\u2011]/).length - 1, last = at + word.split('-').length
    const leans = !!front && !!lang.clitics?.('-' + word + after)
    // the whole, or else the longest part of it that has the word in it
    const parts = []
    for (let a = 0; a <= at; a++) for (let b = all.length; b >= last; b--) if (b - a > last - at) parts.push(all.slice(a, b))
    for (const p of parts.sort((a, b) => b.length - a.length)) for (const by of lang.hyphened) {
        const r = await lookUp(dict, lang, p.join(by)); if (r.how && !(r.via && by === '') && (r.how === 'own' || !leans) && !(r.list[0].entry.n && !lang.capital(all[0]))) return r // a "moor-gate" isn't Moorgate
    }
    return null
}

/** One line, without soft hyphens, and without what stands round the words. */
const clean = text => text.replace(/[\u00ad\u200b\u2060\ufeff]/g, '').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.'’]+$/gu, '').trim()
