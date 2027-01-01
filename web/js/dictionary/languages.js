// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The languages Look Up knows: how a word of theirs is looked for, and what stands over the parts of an entry.
// An entry is in the language it explains, so its headings are too. What is needed to make a dictionary is in tools/dictionary.
import { twoParts, partsOf } from './german.js'
import * as english from './english.js'
import * as french from './french.js'
import * as spanish from './spanish.js'
import * as arabic from './arabic.js'
import { kindIn, genderIn, formIn, joinedIn, aroundIn } from './terms.js'

const strip = s => s.replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '').normalize('NFC')
const capital = s => s[0] !== s[0]?.toLowerCase()
/** "To move, either physically or in an abstract sense:" is the head of the meanings below it, and none itself. */
const half = t => /:$/.test(t)
/** Labels of what a word means only in video games, on computers, in the internet or in slang: "boss" is one of the meanings of "king". */
const MODERN = /\b(?:slang|argot|jerga|jergal|jugendsprach\w*|leetspeak|netzjargon|internet|web|online|software\w*|hardware|edv|gaming)\b|comput|informati(?:k\b|que|cs)|inform[aá]tica|information(?:stechnik| technology)|programmier|programming|programmation|programación|vid[eé]o ?(?:games?|spiele?|juegos?)\b|jeux? vidéo|juegos? de v[ií]deo/i
/** What of an entry may stand on a card, best first: no half meanings, and modern ones only if there is no other. The entry keeps them all. */
export const forCard = (lang, entry) => {
    const all = entry.s.filter(m => !lang.onlyGrammar(m.t)), rest = [m => !lang.half(m.t), m => !m.l?.some(l => MODERN.test(l) || /\bIT\b/.test(l))]
    return rest.reduce((list, fits) => { const some = list.filter(fits); return some.length ? some : list }, all)
}

const de = {
    code: 'de', name: 'Deutsch',
    /** The key of a word: what is written differently but meant to be the same. */
    fold: s => strip(s).replace(/[’ʼ`´]/g, "'").replace(/\s+/g, ' ').toLowerCase(),
    capital,
    /** Nouns have a capital letter, so a small one in the book rules them out; a capital one may only be the start of a sentence. */
    capitalNouns: true,
    /** What may be tried for a word that isn't there. */
    guesses(key) {
        const out = []
        if (key.includes('ß')) out.push(key.replaceAll('ß', 'ss')) // before 1996: mußte, Schloß
        if (key.includes('th')) out.push(key.replaceAll('th', 't')) // before 1901: Thür, thun
        return out
    },
    /** The word inside one with an apostrophe: "geht's" is "geht" and "es". */
    inside: word => { const w = /^(\p{L}{2,})['’ʼ`´]s?$/iu.exec(word)?.[1]; return w ? [{ word: w }] : [] },
    /** "einräumende Subjunktion" says what kind of word it is and not what it means. */
    onlyGrammar: t => !/Bedeutung|[„‚“‘]/.test(t)
        && /^(?:\[\d+\] )?(?:\([^)]*\)[: ]*)?(?:\p{L}+(?:e|er|es) )?\p{L}*(?:subjunktion|konjunktion|präposition|pronomen|artikel|genitiv|dativ|akkusativ)(?![\p{Ll}])/iu.test(t),
    half,
    /** A relation for the card: without the person, the gender and the word itself, which follows. "" if nothing is left. */
    brief: said => said.split('; ')[0].replace(/^\[\d+\] |^Plural \d: \*\*/, '')
        .replace(/ (?:bei nicht |im |nicht )attributiv.*$| (?:des|der) (?:\p{L}+ )*\p{L}*(?:verbs|pronomens|artikels|namens|wortes) .*$/iu, '')
        .replace(/(^|: )\d\.(?: und \d\.)? (?:Person(?: |$))?(?:(?:Maskulinum|Femininum|Neutrum) )?(?:(?:Singular|Plural)(?: |$))?(?:und )?/, '$1')
        .replace(/^(Präsens|Präteritum) (Konjunktiv(?: II?)?|Imperativ)$/, '$2 $1')
        .replace(/(Imperativ) Präsens$|(Konjunktiv I) Präsens$|(Konjunktiv II) Präteritum$/, '$1$2$3').trim(),
    twoParts, partsOf,
    words: { of: 'von', formOf: 'Form von', synonyms: 'Synonyme', phrases: 'Wendungen', origin: 'Herkunft' },
}

const fr = {
    code: 'fr', name: 'Français',
    /** "cœur" and "coeur" are one word, as are "aujourd’hui" and "aujourd'hui". */
    fold: s => strip(s).replace(/[’ʼ`´]/g, "'").replace(/[\u2010\u2011]/g, '-').replace(/\s+/g, ' ').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae'),
    capital, guesses: french.guesses, inside: french.inside, clitics: french.clitics, expects: french.expects, brief: french.brief, ofWord: french.ofWord,
    title: /^M$/, // "M. Homais"; any other single letter is somebody's initial
    /** What a hyphen may stand for: itself, nothing ("long-temps"), or a space ("très-bien"). */
    hyphened: ['-', '', ' '],
    noun: /^(?:Nom|Locution nominale|Adjectif|Locution adjectivale)/,
    /** Words a sentence is held together with. What stands before one says nothing about it. */
    little: /^(?:Forme (?:de |d’))?(?:Article|Pronom|Déterminant|Préposition|Conjonction|Adjectif (?:possessif|démonstratif|indéfini|interrogatif|numéral)|Particule|Adverbe interrogatif)/i,
    free: /^(?:Adverbe|Locution adverbiale)/,
    /** ... but for these, which are nouns too: "le son". */
    either: (key, hint) => hint === 'n' && french.NOUNS.has(key) || hint === 'v' && /ant$/.test(key) || hint === 'o' && key === 'or',
    /** "d’or" and "n’était" have an entry of their own that is hardly meant, "d’abord" one that is. */
    bound: (p, word) => /^m['’]sieu/i.test(word) || /^(?:Adverbe|Pronom|Conjonction|Préposition|Locution (?:adverbiale|prépositive|conjonctive|pronominale))/.test(p),
    onlyGrammar: () => false, half,
    words: { of: 'de', formOf: 'forme', synonyms: 'Synonymes', phrases: 'Expressions', origin: 'Étymologie' },
}

const en = {
    code: 'en', name: 'English',
    fold: s => strip(s).replace(/[’ʼ`´]/g, "'").replace(/[\u2010\u2011]/g, '-').replace(/\s+/g, ' ').toLowerCase(),
    capital, guesses: english.guesses, inside: english.inside, expects: english.expects, titled: english.titled, address: english.address, brief: english.brief, twoParts: english.twoParts,
    hyphened: ['-', '', ' '],
    noun: /^(?:noun|adjective|proper noun)/,
    little: /^(?:article|pronoun|determiner|preposition|conjunction|particle|contraction|numeral|postposition)/,
    /** What may stand nearly anywhere: "I never went". */
    free: /^adverb/,
    either: (key, hint) => hint === 'v' && english.VERBS.has(key),
    /** "don’t" and "o’clock" have an entry of their own that is meant, "people’s" has one that is hardly. */
    bound: (p, word) => !/['’]s?$/.test(word) || /^(?:contraction|adverb|pronoun|determiner|conjunction|preposition|particle|interjection)/.test(p),
    onlyGrammar: () => false, half,
    words: { of: 'of', formOf: 'form of', synonyms: 'Synonyms', phrases: 'Phrases', origin: 'Origin' },
}

const es = {
    code: 'es', name: 'Español',
    fold: s => strip(s).replace(/[’ʼ`´]/g, "'").replace(/[\u2010\u2011]/g, '-').replace(/\s+/g, ' ').toLowerCase(),
    capital, guesses: spanish.guesses, inside: spanish.inside, expects: spanish.expects, brief: spanish.brief,
    hyphened: ['-', '', ' '],
    noun: /^(?:Sustantivo|Adjetivo|Locución (?:sustantiva|adjetiva))/,
    little: /^(?:Artículo|Pronombre|Preposición|Conjunción|Contracción|Partícula|Adjetivo (?:posesivo|demostrativo|indeterminado|indefinido|interrogativo|cardinal|relativo)|Adverbio (?:relativo|interrogativo|de negación|de afirmación))/,
    free: /^(?:Adverbio(?! de (?:negación|afirmación))|Locución adverbial)/,
    onlyGrammar: () => false, half,
    words: { of: 'de', formOf: 'forma', synonyms: 'Sinónimos', phrases: 'Locuciones', origin: 'Etimología' },
}

/** Explained in English, because no free dictionary explains it in Arabic. It is found in a way of its own: arabic.js. */
const ar = {
    code: 'ar', name: 'Arabic (explained in English)', explained: 'en',
    fold: arabic.fold, capital: () => false, dir: 'rtl', readings: arabic.readings, brief: arabic.brief, page: arabic.page,
    onlyGrammar: () => false, half,
    words: { of: 'of', formOf: 'form of', synonyms: 'Synonyms', phrases: 'Phrases', origin: 'Origin' },
}

export const languages = { de, en, fr, es, ar }

/* ------------------------------ explained in another language ------------------------------ */

/** What a word may be explained in, beside its own language: a dictionary of its own for each, called "de-en". Arabic in English is "ar". */
export const INTO = ['en', 'ar', 'fr', 'de']
const WORDS = { en: { of: 'of', formOf: 'form of', root: 'root' }, fr: { of: 'de', formOf: 'forme de', root: 'racine' }, de: { of: 'von', formOf: 'Form von', root: 'Wurzel' }, ar: { of: 'من', formOf: 'صيغة من', root: 'الجذر' } }
const made = new Map()
/** "de-en": German, found as ever, with the grammar in the words of the other language. */
const pair = id => {
    const [code, into, more] = id.split('-'), lang = languages[code]
    if (!lang || more !== undefined || !INTO.includes(into) || into === code || into === lang.explained) return undefined
    const brief = said => formIn(into, lang.brief(said))
    return { ...lang, id, into, explained: into, words: WORDS[into], ofWord: undefined, onlyGrammar: () => false, brief,
        kind: p => kindIn(into, p), gender: g => genderIn(into, g), form: said => formIn(into, said), joined: means => joinedIn(into, means), around: into === 'ar' ? said => aroundIn(into, lang.brief(said)) : undefined }
}
/** The language of a dictionary, by what that is called: "de", or "de-en". Undefined for one this Recto doesn't know. */
export const languageFor = id => {
    if (!id || Object.hasOwn(languages, id)) return languages[id]
    if (!made.has(id)) made.set(id, pair(id))
    return made.get(id)
}
/** The book language a dictionary is for, and what it explains that in. */
export const partsOfId = id => { const [code, into] = id.split('-'); return { code, into: into ?? languages[code]?.explained ?? code } }

/** What a language is called in Recto, which speaks English. Undefined for what is none. */
export const nameOf = code => {
    try { return new Intl.DisplayNames('en', { type: 'language', fallback: 'none' }).of(code) } catch { return undefined }
}
/** The same where a dictionary is chosen: "Arabic (explained in English)". */
export const titleOf = id => { const { code, into } = partsOfId(id); return into === code ? nameOf(code) : `${nameOf(code)} (explained in ${nameOf(into)})` }
/** The code a dictionary goes by, for what a book calls its language: "de-AT", "deu", "ger". Null if it says nothing usable. */
export const codeOf = lang => {
    try {
        const code = new Intl.Locale(Intl.getCanonicalLocales((lang ?? '').trim().replaceAll('_', '-'))[0]).language
        return /^(und|mul|zxx|mis)$/.test(code) || !nameOf(code) ? null : code
    } catch { return null }
}
