// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What only French asks for: words that lean on the next one ("l’homme", "qu’il"), pronouns behind a verb ("va-t-il", "donne-le-moi"),
// spellings of older books, and which of two words of the same spelling a sentence means ("les portes", "tu portes").
const set = s => new Set(s.trim().split(/\s+/))

const LEANING = /^(?:l|d|j|n|s|t|m|c|ç|qu|jusqu|lorsqu|puisqu|quoiqu|quelqu|presqu)'(?=\p{L})/u
const BEHIND = '(?:t-)?(?:ils|elles|il|elle|on|je|tu|nous|vous|ce|les|le|la|lui|leur|moi|toi|y|en)'
const PRONOUNS = new RegExp(`^-${BEHIND}(?:-${BEHIND}|-(?:m|t)'(?:en|y))*(?![\\p{L}'-])|^-(?:m|t)'(?:en|y)(?![\\p{L}'-])`, 'u')
const straight = s => s.replace(/[’ʼ`´]/g, "'").replace(/[\u2010\u2011]/g, '-')

/** The pronouns a verb has behind it, at the beginning of a text: "-t-il", "-le-moi". */
export const clitics = after => PRONOUNS.exec(straight(after).toLowerCase())?.[0] ?? ''

/** The word inside another one: [{ word, hint }], for "qu’il" il, for "l’homme" homme, for "donne-le" donne. */
export const inside = word => {
    const plain = straight(word), low = plain.toLowerCase(), out = []
    const lean = LEANING.exec(low)?.[0] ?? '', dash = low.indexOf('-', lean.length)
    const tail = dash > 0 && clitics(low.slice(dash)) === low.slice(dash) ? low.length - dash : 0
    const rest = word.slice(lean.length, word.length - tail)
    if (lean || tail) out.push({ word: rest, amid: !!lean, hint: tail || /^(?:j|n|s|t|m|c|ç)'/.test(lean) ? 'v' : lean === "l'" ? /^(?:avoir|être|a|as|est)$/i.test(rest) ? 'v' : 'n' : lean === "d'" ? 'o' : null })
    return out
}

/** Little words that are nouns behind an article. */
export const NOUNS = set('son ton pas point or vers bien mal fois devant derrière sous car être avoir été moi tu si mais oui non pourquoi comment rien tout personne')
const NOUN = set(`un une des du au aux cet cette ces mon ton son ma ta sa mes tes ses nos vos leurs notre votre quel quelle quels quelles quelques plusieurs chaque aucun aucune
    deux trois quatre cinq six sept huit neuf dix cent mille premier première petit petite petits petites grand grande grands grandes bon bonne vieux vieille jeune beau belle autre autres`)
const VERB = set("je tu il ils elles on elle ne nous vous me te se qui j' n' m' t' s' c' ça cela")
const HAVE = set("ai as a avons avez ont avais avait avions aviez avaient aurai auras aura aurez auront aurait auraient eut eurent ayant avoir")
const BE = set('est es suis sommes êtes sont était étais étaient étions étiez fut fus furent sera serai seras serez seront serait serais seraient soit soient fût été étant')
const LITTLE = set('pas plus point jamais bien déjà encore toujours tout rien aussi presque')
const BEFORE_NOUN = set("de d' à dans sur sous par pour sans avec chez entre vers contre depuis pendant selon parmi dès après avant")

/** What kind of word is likely after these: 'v' the form of a verb, 'n' a noun or an adjective, 'p' a participle or an adjective, 'h' a participle, or else whatever is likeliest ("avoir peur"), 'o' anything but the form of a verb, or null. */
export const expects = (before, after = '', word = '') => {
    if (clitics(after)) return 'v'
    const words = straight(before.slice(-60)).toLowerCase().match(/\p{L}+'?|[^\p{L}\s]/gu) ?? [], [a, b, c] = words.reverse()
    if (!a || /[^\p{L}']/u.test(a)) return null
    if (a === 'en' && /ant$/i.test(word)) return 'v' // "en suivant"
    if (BE.has(a) || LITTLE.has(a) && BE.has(b)) return 'p' // "elle est entrée"
    if (/^(?:le|la|les|l'|du|au)$/.test(a) && /^(?:plus|moins|mieux)$/i.test(word)) return null // "le plus profond", "du moins"
    if (/^(?:le|la|les|l')$/.test(a)) return VERB.has(b) || b === 'lui' ? 'v' : 'n'
    if (a === 'leur' || a === 'y' || a === 'en' || a === 'lui') return VERB.has(b) ? 'v' : a === 'leur' ? 'n' : null
    if (NOUN.has(a)) return 'n'
    if (VERB.has(a)) return 'v'
    if (HAVE.has(a) || LITTLE.has(a) && (HAVE.has(b) || HAVE.has(c) && LITTLE.has(b))) return 'h'
    return BEFORE_NOUN.has(a) ? 'o' : null
}

/** What may be tried for a word that isn't there. */
export const guesses = key => {
    const out = []
    // before 1835: "il étoit", "les François", "enfans", "momens"
    if (/oi(?:s|t|ent|se|ses)$/.test(key)) out.push(key.replace(/oi(s|t|ent|se|ses)$/, 'ai$1'))
    if (/[ae]ns$/.test(key)) out.push(key.replace(/ns$/, 'nts'))
    if (/(?:oî|oi)t/.test(key)) out.push(key.replace(/o[iî]t/, 'aît'))
    if (/^(?:re|dé|contre|satis)?fes(?:ai|oi|an)/.test(key)) out.push(key.replace('fes', 'fais').replace(/oi/, 'ai')) // "fesait"
    if (/tems$/.test(key)) out.push(key.replace(/tems$/, 'temps'))
    if (/foibl/.test(key)) out.push(key.replace('foibl', 'faibl'))
    // capitals often go without their accent: "Etat", "A", "Ecole"
    for (const [plain, all] of [['e', 'éêè'], ['a', 'àâ'], ['o', 'ô'], ['i', 'î'], ['c', 'ç']]) if (key[0] === plain) for (const x of all) out.push(x + key.slice(1))
    return out
}

/** A relation for the card: "imparfait" instead of "3ᵉ personne du singulier de l’imparfait de l’indicatif". */
export const brief = said => said.split('; ')[0].replace(/^.*? personnes? du \S+ (?:de l’|du )/, '')
    .replace(/^présent de l’indicatif.*$/, 'présent').replace(/^imparfait de l’indicatif$/, 'imparfait').replace(/^(présent|imparfait) du subjonctif$/, 'subjonctif $1')
    .replace(/^conditionnel présent$/, 'conditionnel').replace(/^(participe passé) .*$/, '$1')
/** "de prendre", "d’avoir". */
export const ofWord = w => (/^(?:[aeiouyàâäéèêëîïôöùûüœæ]|h(?:abi|abl|eur|ab|é|i[^é]|o[mnr]|u[im]))/i.test(w) ? 'd’' : 'de ') + w
