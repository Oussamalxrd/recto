// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The free books there are (freelist.js), in one form for the screen: whose they are, and where their page is.
// Recto keeps none of them anywhere: a book comes from its source's own server when the reader taps Get (free.js).
// No browser needed: the tests use it too.
import { LISTS } from './freelist.js'
import { codeOf } from './dictionary/languages.js'

export const LANGUAGES = { en: 'English', ar: 'Arabic', fr: 'French', de: 'German', es: 'Spanish' } // in the order they always stand in

/** What Project Gutenberg's licence (1.E.1) wants to stand wherever one of its books is offered. */
export const GUTENBERG = 'This eBook is for the use of anyone anywhere in the United States and most other parts of the world at no cost and with almost no restrictions whatsoever. You may copy it, give it away or re-use it under the terms of the Project Gutenberg License included with this eBook or online at www.gutenberg.org. If you are not located in the United States, you will have to check the laws of the country where you are located before using this eBook.'

/** Who a book is from: the first two letters of its key. */
export const SOURCES = { pg: { name: 'Project Gutenberg' }, se: { name: 'Standard Ebooks' }, hi: { name: 'Hindawi' }, th: { name: 'thahabi.org' } }
/** The page of a book where it comes from. The files' own addresses are only in the Java classes, which fetch them. */
export const linkOf = key => key.startsWith('pg') ? `https://www.gutenberg.org/ebooks/${key.slice(2)}`
    : key.startsWith('se-') ? `https://standardebooks.org/ebooks/${key.slice(3).replaceAll('.', '/')}`
    : key.startsWith('th') ? `https://thahabi.org/book/${key.slice(2)}` : `https://www.safahat.org/books/${key.slice(2)}/`

/** Without vowel signs, accents and marks, and with letters alike that are often taken for each other. */
export const fold = s => (s ?? '').normalize('NFD').replace(/[\p{M}ـ]/gu, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/œ/gi, 'oe').replace(/ß/g, 'ss').replace(/['’‘ʼʿʾ`´]/g, '').toLowerCase()

/** language -> [{ id, name, books, alone }]. alone: the books of this row are shown in it and on Home, but not in the search. Every book has key, title, author, lang, genre, from, and `parts`, the names of the files it is made of.
 *  real: it has a cover that somebody made, not a program. inside: that is in the app; if it isn't, `asks` says that its source has it. */
export const CATALOGUE = Object.fromEntries(Object.entries(LISTS).map(([lang, rows]) => [lang, rows.map(r => ({ id: r.name, name: r.name, alone: r.books[0]?.key.startsWith('th'),
    books: r.books.map(b => {
        const from = b.key.slice(0, 2), theirs = from === 'hi' && !b.plain
        return { ...b, lang, genre: from === 'th' ? '' : r.name, from, parts: b.volumes?.map(([key]) => key) ?? [b.key],
            ratio: b.ratio ?? (theirs ? 4 / 3 : 1.5), real: !!b.ratio || theirs, inside: !!b.ratio && !b.cover, asks: !!b.cover || theirs }
    }),
})).filter(r => r.books.length)]))
const all = Object.values(CATALOGUE).flat().flatMap(r => r.books)
const byKey = new Map(all.map(b => [b.key, b]))
export const wareOf = key => byKey.get(key)
/** On the pages of thahabi.org the reader makes the file, and may make one of another book there: is this title the one of this book?
 *  Only a title in Arabic letters says so, and one word in common is enough. Short words don't count, unless there is nothing else: الأم. */
export const isFor = (b, title) => {
    const words = s => fold(s).split(/[^\p{L}\p{N}]+/u).map(w => w.replace(/^ال/, '')).filter(Boolean)
    const all = words(b.title), telling = all.filter(w => w.length > 2 && !['كتاب', 'شرح'].includes(w)), own = telling.length ? telling : all
    return b.from !== 'th' || !/[\u0621-\u064a]/.test(title ?? '') || words(title).some(w => own.includes(w))
}
/** The small cover in the app of a book that is `inside`. */
export const pictureOf = b => `img/shelf/${b.key}.webp`

/** What stands as `free` on a book of the library: which free book it is. Hindawi's have only their number, as in the first version.
 *  A work in volumes shares the first number with its first volume, but not this sign. */
export const signOf = b => (b.from === 'hi' ? b.key.slice(2) : b.key) + (b.volumes ? '+' : '')
const bySign = new Map(all.map(b => [signOf(b), b]))
export const wareBySign = sign => bySign.get(sign)
/** The language Discover opens in: the reader's choice in Settings, or with "auto" the one Recto speaks (`system.language`), if there are books in it. */
export const openingLanguage = (choice, spoken) => [choice, codeOf(spoken)].find(l => Object.hasOwn(LANGUAGES, l ?? '')) ?? 'en'

/** Two rows a day for Home, out of all languages in turn, and each time another genre of a language. n is the number of the day. The row that
 *  stands alone takes the first turn its language has in a week. */
export const rowsOfDay = (languages, n, rows = lang => CATALOGUE[lang]) => languages.length ? [1, 2].map(i => {
    const turn = n * 2 + i, lang = languages[turn % languages.length], weekOf = t => Math.floor((t - 1) / 14)
    const alone = rows(lang).find(r => r.alone), others = rows(lang).filter(r => !r.alone)
    if (alone && weekOf(turn - languages.length) < weekOf(turn)) return [lang, alone]
    const nth = Math.floor(turn / languages.length) - (alone ? weekOf(turn) : 0) // its turns are left out, or some genres would never have one
    return [lang, others[nth % others.length]]
}) : []

/** Finds the free book in these books of a library: by its sign, or by title, author and language for one the reader has added by hand.
 *  Candide in English is not Candide in French. A file that doesn't say its language counts for each. */
export const ownedIn = books => {
    const known = new Map(), nameOf = (b, lang) => [fold(b.title), fold(b.author), lang].join('\n')
    for (const b of books) known.set(nameOf(b, codeOf(b.lang) ?? ''), b)
    for (const b of books) if (b.free) known.set(b.free, b)
    return b => known.get(signOf(b)) ?? known.get(nameOf(b, b.lang)) ?? known.get(nameOf(b, ''))
}
