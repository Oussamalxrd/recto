// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What only English asks for: verbs in two parts ("gave it up" is give up), contractions, older spellings, and which of two words
// of the same spelling a sentence means ("a rose", "he rose"). It would rather offer no verb in two parts than a wrong one.
import { unlink } from './lookup.js'

const set = s => new Set(s.trim().split(/\s+/))
const straight = s => s.replace(/[’ʼ`´]/g, "'")

/* -------------------------------- one word -------------------------------- */

/** The word inside one with an apostrophe: "people’s", "boys’", "they’d" where the dictionary has no entry for the whole. */
export const inside = word => {
    const w = /^(.*\p{L})(?:'(?:s|d|ll|re|ve|m|t)?|n't)$/iu.exec(straight(word))?.[1]
    return w ? [{ word: word.slice(0, w.length) }] : []
}

/** What may be tried for a word that isn't there. */
export const guesses = key => {
    const out = [], plain = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    if (plain !== key) out.push(plain) // "coöperate"
    for (const [a, b] of [['æ', 'ae'], ['æ', 'e'], ['œ', 'oe'], ['œ', 'e']]) if (key.includes(a)) out.push(key.replaceAll(a, b))
    if (/'d$/.test(key)) out.push(key.replace(/'d$/, 'ed')) // "look'd"
    if (/our/.test(key)) out.push(key.replace('our', 'or'))
    if (/is(?:e|es|ed|ing|ation|ations)$/.test(key)) out.push(key.replace(/is(e|es|ed|ing|ation|ations)$/, 'iz$1'))
    if (/\p{L}in$/u.test(key)) out.push(key + 'g') // "waitin’"
    if (/xion/.test(key)) out.push(key.replace('xion', 'ction'))
    return out
}

const NOUN = set(`the a an my your his its our their whose this these those every each some any no another such both either neither two three four five six seven eight nine ten
    first second third last next little great old young good bad own same other poor dear new small large long`)
const VERB = set("i thou ye you he she it we they who will would shall should can could may might must do does did don't doesn't didn't won't wouldn't couldn't can't cannot shouldn't mustn't let's not there i'll you'll he'll she'll we'll they'll it'll i'd you'd he'd she'd we'd they'd")
const HAVE = set("have has had having i've you've we've they've hadn't haven't hasn't he's she's it's")
const BE = set("be been being is am are was were isn't wasn't weren't aren't i'm you're we're they're")
const AUX = set('is are was were am been being be had has have having did does do would could should can')
// verbs that are their own past participle
const SAME = set('come become overcome run outrun overrun put set upset beset cut let shut hit hurt cast broadcast burst spread split shed rid bid forbid beat read thrust')
const MODAL = set('may might must will shall need dare ought')
const LITTLE = set('never always ever just only also already soon now then often almost quite really suddenly slowly quickly still even hardly scarcely not')
// "to" stands before these without an article, and seldom before the verb of the same spelling
const PLACE = set(`bed school church court dinner breakfast supper lunch tea town land shore ground war work sleep death market ruin heaven people man men woman women life light water earth fire business justice reason pity love hope fear anger sight mind heart hand foot table home hell age sea ship board prison jail college mass paper print music
    time science date crime despair action side port north coffee error class sunrise sunset dawn step whist bridge room experience advantage value company
    poor further young long new good right dark general pure mere human first last next worst equal sick rough gentle stern bitter great old little small own other such`)
const BEFORE_NOUN = set('of in at by from with into upon on without for through under over between against during after before towards toward behind beyond among about like as')

/** What kind of word is likely after these: 'v' the form of a verb, 'n' a noun or an adjective, 'p' a participle or an adjective, 'h' a participle, or else whatever is likeliest ("have pleasure"), 'o' anything but the form of a verb, 's' a verb, but not as it stands in a dictionary ("he rose"), or null. */
export const expects = (before, after, word = '') => {
    if (AUX.has(word.toLowerCase())) return 'v' // "this is"
    const words = straight(before.slice(-60)).toLowerCase().match(/\p{L}+(?:'\p{L}+)*|[^\p{L}\s]/gu) ?? []
    let [a, b] = words.reverse()
    if (LITTLE.has(a) && b && /\p{L}/u.test(b)) a = b
    if (!a || /[^\p{L}']/u.test(a)) return null
    if (MODAL.has(word.toLowerCase()) && /^(?:this|that|these|those|all|both|either|neither|one|such|none)$/.test(a)) return 'v' // "this may" is no hawthorn
    if ((HAVE.has(a) || BE.has(a)) && SAME.has(word.toLowerCase())) return 'v'
    if (HAVE.has(a)) return 'h'
    if (BE.has(a)) return 'p'
    if (/^(?:he|she|it|i|we|they)$/.test(a) && !MODAL.has(word.toLowerCase()) && !SAME.has(word.toLowerCase()) && !/^(?:own|rest)$/i.test(word) && !words.slice(1, 3).some(w => AUX.has(w) || MODAL.has(w) || /^(?:let|make|made|see|saw|hear|heard)$/.test(w))) return 's'
    if (VERB.has(a)) return 'v'
    if (a === 'to') return PLACE.has(word.toLowerCase()) && !/^\s+(?:me|him|her|it|them|us|you|the|an?|my|your|his|their|our|this|that|these|those|up|down|out|off|away|back)(?!\p{L})/iu.test(after) || /(?:[^s]s|ed|ing)$|^\p{Lu}/u.test(word) ? 'o' : 'v' // "to dance", but "to bed"; "to hand me my violin"
    if (NOUN.has(a) || /'s$/.test(a)) return 'n'
    return BEFORE_NOUN.has(a) ? 'o' : null
}
/** "Miss Bennet", also where a sentence begins: no verb. */
export const address = (word, after) => word === 'Miss' && /^\s+\p{Lu}/u.test(after)
/** "the Castle", "Lord Godalming": a noun with a capital letter, and not the place or the family of that name. */
export const titled = (word, before) => TITLE.has(word.toLowerCase()) || /(?:^|[^\p{L}])(?:the|an?|my|your|his|her|our|their|this|that)\s+$/iu.test(before)
const TITLE = set('lord lady king queen prince princess duke earl count baron sir captain colonel major general doctor professor bishop judge master castle street road square house hall park church river lake mount cross hill bay bridge station')

/** Little words that are verbs after "I" or "to". */
export const VERBS = set('like round near past save bar down up out back over')

/** A relation for the card: "present of go" instead of "third-person singular present of go". */
export const brief = said => said.split('; ')[0].replace(/^(archaic )?(?:third|second)-person singular present$/, '$1present tense')

/* ---------------------------- verbs in two parts ---------------------------- */

// Second parts that say something on their own ("away", "back"), those that may also stand before a noun, and those that mostly do.
const FREE = set('out away back apart together forward forwards aside ahead'), HALF = set('up down off'), BOUND = set('in on over through about around round along by across under behind')
// "went down the stairs" is going, "put down the book" is putting down
const MOVE = set(`go come run walk climb look fall slip slide rush hurry pass jump step creep crawl drive ride fly race sail row march wander stroll steal gallop ascend sweep roll drop get leap swim glide stare gaze glance
    peer scramble dash dart flow stream float drift tramp lead lean stumble tumble blow spring trot follow stagger rustle shine sit stand live lie travel move swarm`)
// what may come after a second part that has no noun of its own: "came in and", "came in to", but not "came in double harness"
const FREELY = set('and but or to at with from by for again when while as before after until till without because if then so just now once only through')
const THIRD = set('with of to for on at against')
const PART = new Set([...FREE, ...HALF, ...BOUND])
const NOT = set(`be am is are was were been being have has had having do does did done will would shall should can could may might must ought let to and or but not the a an this that
    there here as so if when no yes all more much very than then now up down out off over`)
const OBJECT = set('it them him her me us you himself herself themselves myself yourself itself ourselves everything something anything nothing one all this that these those')
const DET = set('the a an my your his her its our their this that these those some any no every each another both all two three four five six ten one what')
// a noun phrase between the two parts has none of these in it, nor the verb of another clause
const STOP = set(`of in on at by from with into upon to for through under over between against and or but nor that which who whom whose when while as if because until till than so then
    is was were are be been am had has have do did does will would shall should can could may might must not he she we they i there`)

/** The words up to the end of the clause. */
const clause = text => {
    const out = []
    for (const [t] of straight(text).matchAll(/\p{L}+(?:'\p{L}+)*|\d+|--|[^\s\p{L}\d]/gu)) {
        if (!/[\p{L}\d]/u.test(t)) { if (t === '-') return out.concat('-'); break }
        out.push(t)
        if (out.length > 9) break
    }
    return out
}

/** The verb this word is only the first half of: { entry, all, part, sure }, or null. first: the entry of the word by itself. */
export async function twoParts(dict, lang, word, before, after, first) {
    const key = lang.fold(word), hint = expects(before, after, word)?.replace('s', 'v')
    // "rings of smoke up to the ceiling": what the word is by itself is no verb, and nothing asks for one
    if (first && /^(?:noun|adverb)/.test(first.p) && hint !== 'v') return null
    if (NOT.has(key) || lang.capital(word) && !/(?:^|[.!?:;"“”‘’'(–—-])\s*$/.test(before) || hint === 'n') return null
    const words = clause(after).map(w => w.toLowerCase()), begins = w => w !== undefined && (DET.has(w) || OBJECT.has(w))
    if (words.includes('-') && words.indexOf('-') < 3) return null // "a run-up", "the look-out"
    let at = -1, apart = false
    if (PART.has(words[0])) at = 0
    else if (OBJECT.has(words[0]) && PART.has(words[1])) { at = 1; apart = true }
    else if (DET.has(words[0]) || /^\p{Lu}/u.test(clause(after)[0] ?? '')) for (let i = 1; i < 5 && i < words.length; i++) {
        if (PART.has(words[i])) { at = i; apart = true; break }
        if (STOP.has(words[i])) break
    }
    if (at < 0) return null
    const part = words[at], next = words[at + 1], object = begins(next) || /^(?:\p{Lu}|\d)/u.test(clause(after)[at + 1] ?? '')
    if (object && (BOUND.has(part) || apart && !FREE.has(part))) return null // "went in the house", "saw him down the road"
    const end = next === undefined, free = end || FREELY.has(next) || /(?:ly|ing)$/.test(next)
    if (BOUND.has(part) && !end && (apart && at > 1 || (part === 'in' || part === 'on' || part === 'by') && !free)) return null // "found a man in such …", "kept in shorthand", "came on deck"

    const own = (await dict.word(key)).map(x => JSON.parse(x)), bases = new Set(own.some(e => e.k === 'v') ? [key] : [])
    for (const l of (await dict.form(key)).map(x => unlink(key, x))) if (l.kind === 'v' && !l.old) bases.add(lang.fold(l.base))
    if (object && HALF.has(part)) { for (const b of bases) if (MOVE.has(b)) bases.delete(b); if (!bases.size) return null }
    const has = async more => {
        const found = []
        for (const b of bases) for (const e of (await dict.word(b + ' ' + more)).map(x => JSON.parse(x))) if (e.k === 'v') found.push(e)
        return found
    }
    // "put up with", "run out of": three parts are more certain than two
    // ... but "went back to the house" is "go back"
    const two = await has(part), three = THIRD.has(next) && !apart && !(next === 'to' && two.length) ? await has(part + ' ' + next) : [], all = three.length ? three : two
    if (!all.length) return null
    return { entry: all[0], all, part: three.length ? part + ' ' + next : part,
        sure: three.length > 0 || !(part === 'out' && next === 'of') && (end && !(apart && part === 'about') || !BOUND.has(part) && !(apart && (at > 1 || object))) }
}
