// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What only Spanish asks for: pronouns written onto the end of a verb, which move its accent ("dímelo", "vámonos", "díjole"),
// spellings of older books, and which of two words of the same spelling a sentence means ("el vino", "él vino").
const set = s => new Set(s.trim().split(/\s+/))
const PLAIN = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' }
const plain = s => s.replace(/[áéíóú]/g, c => PLAIN[c])

const TAIL = /^(.{2,}?)((?:me|te|se|nos|os|vos)?(?:me|te|se|nos|os|lo|la|le|los|las|les))$/
/** Words that are made anew all the time, so that no dictionary has them all: "cosita", "cuerpecillo", "grandísimo", "dulcemente". */
const made = low => {
    const out = [], add = (word, said, kind) => { if (word.length > 2 && !out.some(o => o.word === word)) out.push({ word, said, kind, hint: 'n' }) }
    const adverb = /^(.{3,})mente$/.exec(low)?.[1]
    if (adverb) { if (/a$/.test(adverb)) add(adverb.slice(0, -1) + 'o', 'adverbio en -mente', 'a'); add(adverb, 'adverbio en -mente', 'a') }
    const [, stem, end, vowel] = /^(.{3,}?)(ísim|it|ill|uel|ec(?:it|ill)|c(?:it|ill))([oa])s?$/.exec(low) ?? []
    if (stem) {
        const said = end === 'ísim' ? 'superlativo' : 'diminutivo', kind = end === 'ísim' ? 'a' : 'n', soft = [stem.replace(/qu$/, 'c'), stem.replace(/gu$/, 'g'), stem.replace(/c$/, 'z'), stem]
        for (const s of new Set(soft)) for (const x of /^c/.test(end) ? ['', 'e', vowel] : [vowel, 'e', '', vowel === 'o' ? 'a' : 'o']) add(s + x, said, kind)
        if (/on$/.test(stem)) add(stem.replace(/on$/, 'ón'), said, kind)
    }
    return out
}

const OF = { dello: 'ello', dellos: 'ellos', della: 'ella', dellas: 'ellas', del: 'el', deste: 'este', desta: 'esta', destos: 'estos', destas: 'estas', desto: 'esto', dese: 'ese', desa: 'esa', deso: 'eso', desos: 'esos', desas: 'esas' }
/**
 * The verb with its pronouns taken off, or what else a longer word is made of: [{ word, hint, kind, said }].
 * The dictionary says which of them there is, and only a word of this kind will do.
 */
export const inside = word => {
    const low = word.normalize('NFC').toLowerCase()
    if (OF[low]) return [{ word: OF[low] }] // "dellos": de ellos
    const out = [], add = w => { if (w.length > 1 && w !== low && !out.includes(w)) out.push(w) }
    if (/[aeií]ll[oae]s?$/.test(low)) add(plain(low.replace(/ll[oae]s?$/, 'r'))) // "escribillos": escribirlos
    // every way to part it, the longest verb first: "dándoselo" is dándose + lo and dando + se + lo
    for (let n = 2; n <= 6; n++) {
        const at = low.length - n; if (at < 2) break
        const m = TAIL.exec(low); if (!m) break
        if (!/^(?:(?:me|te|se|nos|os|vos)?(?:me|te|se|nos|os|lo|la|le|los|las|les))$/.test(low.slice(at))) continue
        const stem = low.slice(0, at), tail = low.slice(at), bare = plain(stem)
        if (/[áéíóú]$/.test(stem)) add(stem) // "quedóse", "llevóla": the accent was always there
        add(bare)
        if (/[aei]$/.test(bare) && /^os/.test(tail)) add(bare + 'd') // "sentaos", "veníos"
        if (/mo$/.test(bare) && /^(?:nos|se)/.test(tail)) add(bare + 's') // "vámonos", "digámoselo"
        if (/[aeií]$/.test(stem)) for (const [a, b] of [[/ia$/, 'ía'], [/ian$/, 'ían']]) if (a.test(bare)) add(bare.replace(a, b)) // "decíale"
        if (/ian$|iamos$/.test(bare)) add(bare.replace(/ian$/, 'ían').replace(/iamos$/, 'íamos'))
        if (/[aei]ndo$|[aeií]r$/.test(stem)) add(stem)
        if (/[aeio]$/.test(bare)) add(bare.slice(0, -1) + { a: 'á', e: 'é', i: 'í', o: 'ó' }[bare.at(-1)]) // "volviose", as it is written now
    }
    return [...out.map(w => ({ word: w, hint: 'v', kind: 'v' })), ...made(low)]
}

const NOUN = set(`el un una unos unas del al este esta estos estas ese esa esos esas aquel aquella aquellos aquellas mi mis tu tus su sus nuestro nuestra nuestros nuestras vuestro vuestra vuestros vuestras
    cada algún alguna algunos algunas ningún ninguna cierto cierta otro otra otros otras dos tres cuatro cinco seis siete ocho nueve diez cien mil mucho mucha muchos muchas tanto tanta poco poca pocos pocas gran buen mal primer tercer cuyo cuya cuyos cuyas qué san`)
const VERB = set('yo tú él ella ellos ellas nosotros vosotros usted ustedes me te se nos os le les no quien quién')
const HAVE = set('he has ha hemos habéis han había habías habíamos habíais habían hube hubo hubieron habré habrá habrán habría habrían haya hayan hayas hubiera hubiese hubieran hubiesen haber habiendo')
const BE = set('ser siendo sido es son era eran fue fueron será serán sería serían sea sean fuese fuera está están estaba estaban estoy estás estar estuvo estando queda quedó quedaba parece parecía')
const BEFORE_NOUN = set('de a en con por para sin sobre entre desde hacia hasta según contra tras ante bajo')
const LITTLE = set('ya muy más tan bien mal siempre también casi')

/** What kind of word is likely after these; the letters are explained in french.js. */
export const expects = before => {
    const words = before.slice(-60).toLowerCase().match(/\p{L}+|[^\p{L}\s]/gu) ?? [], [a, b] = words.reverse()
    if (!a || /[^\p{L}]/u.test(a)) return null
    if (HAVE.has(a)) return 'h'
    if (BE.has(a) || LITTLE.has(a) && BE.has(b)) return 'p'
    if (/^(?:la|los|las|lo)$/.test(a)) return /^(?:se|me|te|nos|os|no|que|quien|ya|yo|él|ella)$/.test(b ?? '') && !(b === 'que' && a !== 'lo') ? 'v' : a === 'lo' ? null : 'n'
    if (NOUN.has(a)) return 'n'
    if (VERB.has(a)) return 'v'
    return BEFORE_NOUN.has(a) ? 'o' : null
}

/** What may be tried for a word that isn't there. */
export const guesses = key => {
    const out = [], add = w => { if (w !== key && !out.includes(w)) out.push(w) }
    add(plain(key)) // before 1911 and 1952: "á", "fué", "vió", "dió"
    if (/x/.test(key)) add(key.replace(/x/g, 'j')) // "dexar", "Quixote"
    if (/qu[ao]/.test(key)) add(key.replace(/qu(?=[ao])/g, 'cu')) // "quando"
    if (/ss/.test(key)) add(key.replace(/ss/g, 's'))
    if (/ç/.test(key)) add(key.replace(/ç/g, 'z')), add(key.replace(/ç/g, 'c'))
    if (/ph/.test(key)) add(key.replace(/ph/g, 'f'))
    if (/th/.test(key)) add(key.replace(/th/g, 't'))
    if (/^[aeiou]/.test(key)) add({ a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' }[key[0]] + key.slice(1)) // capitals often go without: "Angel"
    if (/^desta?s?$|^deste$/.test(key)) add('de' + key.slice(1))
    if (/^f[aeiou]/.test(key)) add('h' + key.slice(1)) // "fermosa", "facer"
    if (/^es[tpc]/.test(key)) add('ex' + key.slice(2)) // "estraño"
    if (/[aeou]ir/.test(key)) add(key.replace(/ir/, 'ír')) // "oir"
    if (/ion$/.test(key)) add(key.replace(/ion$/, 'ión'))
    return out
}

/** A relation for the card: "pretérito imperfecto" instead of "3.ª persona del singular del pretérito imperfecto de indicativo". */
export const brief = said => said.split('; ')[0].replace(/^.*? personas? del \S+ del /, '')
    .replace(/^presente de indicativo$/, 'presente').replace(/^(pretérito \S+(?: simple)?|futuro) de indicativo$/, '$1').replace(/^(.*) de subjuntivo$/, 'subjuntivo, $1')
