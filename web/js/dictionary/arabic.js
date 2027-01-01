// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Finding Arabic words. A book hardly ever writes the short vowels, and little words stand together with the next one ("وبالكتاب"
// is and, with, the, book), so most words can be read in several ways. All that the dictionary knows are worked out and put
// in the order of their likelihood; the panel shows the first one as the card and the others below it, never one as if it were certain.
//
// Every form in the dictionary has its vowels (its shape), and points to one entry among those that are written alike.
// tools/dictionary/arabic.mjs writes it.
const set = s => new Set(s.trim().split(/\s+/))
const SIGNS = '\u064b-\u065f\u0670\u06d6-\u06ed', OTHER = '\u0640\u00ad\u200b-\u200f\u2060-\u2069\ufeff'
const NOISE = new RegExp(`[${OTHER}]`, 'g'), ANY = new RegExp(`[${SIGNS}${OTHER}]`, 'g')
const SAME = { أ: 'ا', إ: 'ا', آ: 'ا', ٱ: 'ا', ى: 'ي', ی: 'ي', ة: 'ه', ک: 'ك' }
const same = c => SAME[c] ?? c
/** Letters of a printed page that Unicode has in all their shapes, and the ligature of lam and alif. */
const plain = s => s.replace(/[\ufb50-\ufdff\ufe70-\ufefc]/g, c => c.normalize('NFKC')).normalize('NFC')

/** The key of a word: without vowel signs, every alif alike, and the two endings many books don't tell apart. */
export const fold = s => plain(s).replace(ANY, '').replace(/[أإآٱىیةک]/g, same).replace(/\s+/g, ' ').trim()

/* ------------------------------------ shapes ------------------------------------ */

// The sign on every letter: a u i, o for none on purpose, . for nothing written; n N m the endings -an -un -in. A capital has a
// shadda, S is one alone. A letter stands before its sign only where the key has lost it: "إiSاl" ...
const VOWEL = { '\u064e': 'a', '\u064f': 'u', '\u0650': 'i', '\u0652': 'o', '\u0670': 'a', '\u064b': 'n', '\u064c': 'N', '\u064d': 'm' }
/** { key, letters, signs } of a word as it is written; the two lists have one item for each letter of the key. */
export const shapeOf = text => {
    const letters = [], signs = []
    for (const c of plain(text).replace(NOISE, '')) {
        if (c === '\u0651') signs[signs.length - 1] = signs.at(-1) === '.' ? 'S' : signs.at(-1)?.toUpperCase()
        else if (VOWEL[c]) { if (signs.length) signs[signs.length - 1] = signs.at(-1) === 'S' ? VOWEL[c].toUpperCase() : VOWEL[c] }
        else if (!/[\u0653-\u065f\u06d6-\u06ed]/.test(c)) { letters.push(c); signs.push('.') }
    }
    return { key: letters.map(same).join(''), letters, signs }
}
/** Written short; the last vowel says only what the word does in its sentence, and is left out. */
export const pack = ({ key, letters, signs }) => signs.map((s, i) => (letters[i] === key[i] ? '' : letters[i])
    + (i < signs.length - 1 ? s : /[AUIS]/.test(s) ? 'S' : '.')).join('')
export const unpack = (key, text) => {
    const letters = [], signs = []; let i = 0
    for (const k of key) { letters.push(/[\u0600-\u06ff]/.test(text[i] ?? '') ? text[i++] : k); signs.push(text[i++] ?? '.') }
    return { key, letters, signs }
}

/** What it costs to read the book's letters from `at` on as this form; null if its signs say something else. */
const differs = (book, at, form, { article = false } = {}) => {
    let cost = 0
    const n = form.key.length
    for (let i = 0; i < n; i++) {
        const c = book.letters[at + i], f = form.letters[i], s = book.signs[at + i], t = form.signs[i]
        if (c === undefined) break // a letter the word has lost before its ending
        if (c !== f && same(c) === same(f)) {
            const alif = 'أإآ'.includes(c)
            if (c === 'آ' && f === 'أ' && form.letters[i + 1] === 'ى') break // "رآه", from رأى
            if (alif && (i || c === 'آ' || 'أإآ'.includes(f)) || c === 'ة' || f === 'ة' && c !== 'ه') return null // "أن" is not "إن"
            cost += alif ? 6 : c === 'ه' ? 7 : c === 'ا' ? i ? 8 : book.key[at + 1] === 'ل' && f === 'أ' ? 9 : 3 : c === 'ي' ? 5 : c === 'ى' ? 10 : 1
        }
        if (s === undefined || s === '.' || 'اىوي'.includes(c) && t === '.') continue
        const shadda = /[A-Z]/.test(s) && s !== 'N', had = /[A-Z]/.test(t) && t !== 'N', low = s === 'N' ? 'N' : s.toLowerCase(), lowT = t === 'N' ? 'N' : t.toLowerCase()
        if (shadda && !had && !(article && !i)) return null // the sun letters are doubled after the article
        if (i === n - 1) continue
        if ('aui'.includes(low) && 'auio'.includes(lowT) && low !== lowT || low === 'o' && ('aui'.includes(lowT) || had)) return null
        if (!shadda && had) cost += 4
    }
    return cost
}

/* ---------------------------------- one reading --------------------------------- */

// What stands together with a word: before it ...
const BEFORE = { و: 'and', ف: 'then', ب: 'with, by, in', ل: 'to, for', ك: 'like', س: 'will', ا: '?', ال: 'the' }
const SHOWN = { و: 'وَ', ف: 'فَ', ب: 'بِ', ل: 'لِ', ك: 'كَ', س: 'سَ', ا: 'أَ', ال: 'الْ' }
// ... and after it. The first one is said behind a noun, the second behind a verb or a little word.
const BEHIND = { ه: ['his', 'him'], ها: ['her', 'her'], هم: ['their', 'them'], هما: ['their', 'them (two)'], هن: ['their', 'them'], ك: ['your', 'you'], كم: ['your', 'you'], كما: ['your', 'you (two)'], كن: ['your', 'you'], نا: ['our', 'us'], ي: ['my', 'me'], ني: ['', 'me'] }
const TAILS = Object.keys(BEHIND).sort((a, b) => b.length - a.length)

/** Every way to take the little words off the front: { n letters, parts, needs }. needs: v a verb in the present, n a noun, '' anything. */
const fronts = (key, letters) => {
    const out = [], begin = [[0, []]]
    if ('وف'.includes(key[0])) begin.push([1, [key[0]]])
    if (letters[0] === 'أ' && key.length > 3) { begin.push([1, ['ا']]); if ('وف'.includes(key[1])) begin.push([2, ['ا', key[1]]]) }
    for (const [n, parts] of begin) {
        const c = key[n], add = (m, more, needs, lost = '', dear = 0) => out.push({ n: n + m, parts: [...parts, ...more], needs, lost, dear })
        add(0, [], '')
        if (key.startsWith('ال', n) && letters[n] !== 'أ' && letters[n] !== 'إ') add(2, ['ال'], 'n')
        if (c === 'س') add(1, ['س'], 'v')
        if ('بلك'.includes(c ?? '-')) {
            add(1, [c], c === 'ل' ? 'l' : 'p', '', c === 'ل' && key[n + 1] === 'ل' ? 6 : 0) // "لليل" is for the night, hardly for a night
            if (c === 'ل' && key[n + 1] === 'ل') { // the article loses its alif: "للكتاب", and "لليل" even a lam
                add(2, ['ل', 'ال'], 'n'); add(1, ['ل', 'ال'], 'n'); add(2, ['ل'], 'p', 'ال'); add(1, ['ل'], 'p', 'ال')
            } else if (key.startsWith('ال', n + 1) && letters[n + 1] !== 'أ' && letters[n + 1] !== 'إ') add(3, [c, 'ال'], 'n')
        }
    }
    return out
}
/** The word that is left in the middle, as it may stand in the dictionary: "مدرست" of "مدرسته" is "مدرسه". */
const middles = (key, tail) => {
    const out = [[key, 0]], cut = key.slice(0, -1)
    if (!tail) return out
    if (/ت$/.test(key)) out.push([cut + 'ه', 0, 'ة'])
    if (/ا$/.test(key)) out.push([cut + 'ي', 0, 'ى'])
    if (/[ؤئ]$/.test(key)) out.push([cut + 'ا', 0, 'أ'], [cut + 'ء', 0]) // "يملؤها", "أبنائه"
    if (/و$/.test(key)) out.push([key + 'ا', 0])
    if (/تمو$/.test(key)) out.push([cut, 0])
    if (/ا$/.test(key)) out.push([key + 'ي', 0, 'ى']) // "رآه"
    return out
}

const LITTLE = /^(?:preposition|conjunction|pronoun|particle|determiner|article)/
/** "I, you, he": never behind a preposition. */
const SUBJECT = set('أَنَا أَنْتَ أَنْتِ أَنْتُمْ أَنْتُمَا أَنْتُنَّ هُوَ هِيَ هُمْ هُمَا هُنَّ نَحْنُ')
const nominal = kind => kind === 'n' || kind === 'a'

/* ---------------------------------- the sentence --------------------------------- */

const PREPOSITION = set('في من الي علي عن مع عند بين بعد قبل تحت فوق امام خلف وراء حول نحو لدي دون غير كل بعض جميع سوي خلال ذات ذو ذا ذي بغير بدون مثل اي منذ ضد اثناء عبر جانب')
const DEFINITE = /^(?:[وف]?[بك]?ال|[وف]?لل)/
/** The word before, if nothing but a space or a quotation mark is between them. */
const wordBefore = before => /([\u0621-\u065f\u0670-\u06d3]+)[\s»«"”“)(]*$/.exec(plain(before.slice(-60)).replace(NOISE, ''))?.[1]
/** What the word before asks for: the points a reading gets, by what it is. next: the word behind has the article. */
const wants = (before, next = false) => {
    const last = wordBefore(before)
    if (!last) return () => 0
    const word = fold(last), bare = word.replace(/^[وف](?=..)/, ''), is = s => word === s || bare === s
    if (is('لم')) return r => r.verb ? r.present ? 14 : -4 : -4
    if (is('لن') || is('كي') || is('لكي')) return r => r.present ? 14 : -4
    // "إن علم الطب نافع": two nouns, the science of medicine, and not that somebody knew it
    const thing = r => r.whole && r.noun && !r.adjective, pair = r => next && thing(r) ? 7 + r.deed : 0
    if (/^[وف]?(?:ب|ل|ك)?أن$/.test(last.replace(ANY, ''))) return r => (r.present ? 7 : r.verb ? 0 : r.noun ? 1 : 2) + pair(r)
    if (/^[وف]?(?:ل)?إن$/.test(last.replace(ANY, ''))) return r => (r.verb ? 0 : 2) + pair(r)
    if (is('قد') || is('لقد')) return r => r.verb && !r.command ? 10 : -4
    if (is('سوف')) return r => r.present ? 14 : -4
    if (is('حتي')) return r => r.present ? 7 : 0
    if (is('لا')) return r => r.verb && !r.command ? r.own ? 0 : 5 : r.twin && thing(r) ? 5 + r.deed : 0 // "لا ذكر له"
    if (is('ما')) return r => r.verb && !r.command ? 5 : 0
    if (is('يا') || is('ايها') || is('ايتها')) return r => r.verb ? -8 : 4
    if (is('لما') || is('كلما') || is('عندما') || is('بينما') || is('حينما')) return r => r.verb && !r.command ? 6 : 0
    if (PREPOSITION.has(word) || PREPOSITION.has(bare)) return r => r.verb ? -10 : r.noun ? 3 : 0
    if (is('هذا') || is('هذه') || is('ذلك') || is('تلك') || is('هولاء')) return r => r.article ? 4 : 0
    if (is('الذي') || is('التي') || is('الذين') || is('كان') || is('كانت') || is('كانوا')) return r => r.verb && !r.command ? 5 : 0
    if (DEFINITE.test(word)) return r => r.article && r.adjective ? 3 : 0
    return () => 0
}

/** Words with several common readings, where a word beside them decides: [entry, before, after, points]. */
const ROUND = [['مَالَ', null, /^\s+(?:[إا]لى|عن|على|نحو|به|بها|بهم)(?![\u0621-\u064a])/, 15], // "مال إلى الأفول": it bent towards, and is no money
    ['مَالِك', /(?:^|\s)(?:يا|بن|ابن)\s+$/, /^\s+(?:ال|بن\s|ابن\s)/, 12]] // "مالك الحزين", "مالك بن أنس": not "your money"
const round = (w, before, after) => ROUND.reduce((n, [entry, a, b, points]) => n + (entry === w && (a?.test(before) || b.test(after)) ? points : 0), 0)

/** Very common words that weigh too little beside another reading of their letters: entry -> [points, where it stands]. "لماذا" is why and not
 *  "for what", "فلما" and when, "أحد" someone and no sharper one. alone: without the article, bare: with nothing behind it, led: with و or ف
 *  before it, or what stands before or behind; the last is how the meaning begins, where two entries have the same vowels. */
const COMMON = { 'لِمَاذَا': [16], 'لَمَّا': [9, 'led'], 'أَحَد': [24, null, null, /^noun: (?:a person|one)/], 'مَتَى': [30, null, null, /^adverb: when/], 'ذَات': [10], 'كُلّ': [4], 'حَال': [13], 'مُطْرَان': [4], 'كَذَٰلِكَ': [9], 'لِأَنَّ': [6], 'أَوَّلًا': [12],
    'حَدَثَ': [8, 'bare'], 'حَزْم': [8], 'أَوْلَى': [24, 'alone'], // "أولى بك": worthier; "الأولى" stays the first one
    'فَهِمَ': [12, /(?:^|\s)(?:[وف]?(?:لما|قد|لقد|لو|[إا]ذا|كما)|ثم|الذي)\s+$/, /^\s+(?:ذلك|هذا|هذه)(?![\u0621-\u064a])/] } // "لو فهم الناس"; else "so they"
const common = ({ w, k, p, s }, { parts }, tail, before, after) => {
    const [points, where, behind, says] = COMMON[w] ?? []; if (!points || says && !says.test(p + ': ' + s[0]?.t) || w === 'أَوْلَى' && k !== 'a') return 0
    return !where || where === 'led' && parts.length || where === 'bare' && !tail || where === 'alone' && !parts.includes('ال') || where.test?.(before) || behind?.test(after) ? points : 0
}

/** Two readings of the same letters: how likely the first one is beside the second.
 *  A word in ة is a thing before it is a woman: "محبة" is love and "معاونتهم" their help, no lover and no helper. The learned are scholars.
 *  described: the word before is one that an adjective here may belong to, or 2 if it asks for one: "القوة العقلية". */
const beside = (a, b, described) => {
    const said = a.said ?? '', page = b.own && b.noun && !b.adjective && b.ta && !b.woman
    if (a.ta && /feminine|participle/.test(said) && !/plural|verbal noun|comparative/.test(said) && (page || /^verbal noun/.test(b.said ?? '') && b.starts === 'م')) {
        if (a.kind === 'a') return described ? a.score : a.score - 6
        return b.score > a.score - (page ? 12 : 14) ? Math.min(a.score, b.score - .5) : a.score
    }
    if (described === 2 && a.own && a.noun && !a.adjective && a.ta && b.kind === 'a' && b.said === 'feminine') return b.score > a.score - 7 ? Math.min(a.score, b.score - .5) : a.score
    return /plural/.test(said) && a.kind === 'a' && !described && b.kind === 'n' && b.score > a.score - FAR && (b.own || /plural/.test(b.said ?? '')) ? a.score - 4 : a.score
}

/* ----------------------------------- looking up ---------------------------------- */

const MOST = 8, FAR = 16 // readings that are shown, and how much less likely than the first one they may be
/** "RRadd|relation|number|shape|weight|kind", see tools/dictionary/arabic.mjs. */
const link = (key, text) => {
    const [body, relation, number, shape, weight, kind] = text.split('|')
    return { base: key.slice(0, key.length - parseInt(body.slice(0, 2), 36)) + body.slice(2), relation: parseInt(relation, 36), number: parseInt(number, 36), shape: unpack(key, shape), weight: parseInt(weight, 36), kind }
}

/** The same answer as lookUp(): { word, how, list: [{ entry, relation, parts, itself }], also }. parts: the little words round it, [[form, what it says]];
 *  itself: the book has the word of the entry, and relation says only what that is. */
export async function readings(dict, text, { before = '', after = '' } = {}) {
    const word = plain(text).replace(NOISE, '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, ''), none = { word, how: null, list: [], also: [] }
    if (!/[\u0621-\u064a]/.test(word) || word.length > 80) return none
    if (/\s/.test(word)) {
        const list = (await dict.word(fold(word))).map(x => ({ entry: JSON.parse(x) }))
        return list.length ? { word, how: 'own', list, also: [] } : none
    }
    const who = WHO.test(word) && WHOSE.test(after), next = NEXT.test(after); let r = await read(dict, word, before, who, next, after)
    // the seat of a hamza has changed, and is not the same in Cairo and Beirut: "شئ", "مسئول", "رءوس"
    if (!r.length) for (const w of seats(word)) if ((r = await read(dict, w, before)).length) break
    // "طفلة", of which the dictionary has only the boy
    if (!r.length && /ة[\u064b-\u0652]*$/.test(word)) r = (await read(dict, word.replace(/ة[\u064b-\u0652]*$/, ''), before)).filter(x => /^[na]$/.test(x.entry.k ?? '') && !x.relation).map(x => ({ ...x, relation: 'feminine' }))
    if (!r.length) return none
    return { word, how: r[0].relation !== undefined && !r[0].itself ? 'base' : 'own', list: r, also: [] }
}
const NEXT = /^\s+ال[\u0621-\u0652]{2}/
// "من" is "from", and before a verb "who"
const WHO = /^[وف]?من$/, WHOSE = /^\s+(?:لا|لم|لن|ليس|كان|كانت|هو|هي|قد|أراد|ي(?!وم|د|مين|سار|قين|اسم)[\u0621-\u0652]{3,})(?![\u0621-\u0652])/
const seats = word => {
    const out = []
    for (const [a, b] of [[/ئ$/, 'يء'], [/يء(?=[\u064b-\u0652]*$)/, 'يئ'], [/ئ/, 'ؤ'], [/ءو/, 'ؤو'], [/ئ/, 'ء'], [/ؤ/, 'ئ'], [/ؤ/, 'ء'], [/اء/, 'ائ'], [/اءه$/, 'اءة'], [/ي(?=[\u064b-\u0652]*[هةن])/, 'ئ'], [/اي(?!$)/, 'ائ']]) if (a.test(word)) out.push(word.replace(a, b))
    return out
}

async function read(dict, word, before, who = false, next = false, after = '') {
    const book = shapeOf(word), { key, letters, signs } = book, asks = wants(before, next && key !== 'شاء'), found = new Map, last = wordBefore(before) ?? ''
    const relations = dict.meta.relations
    for (const front of fronts(key, letters)) for (const tail of ['', ...TAILS]) {
        if (tail && (!key.endsWith(tail) || front.parts.includes('ال') || letters.at(-1) === 'ة' || letters.at(-1) === 'ى')) continue
        const rest = front.lost + key.slice(front.n, key.length - tail.length)
        if (!rest || rest.length < 2 && key.length > 1 && !(tail && 'بلك'.includes(rest) && !front.needs)) continue
        for (const [middle, extra, shows] of middles(rest, tail)) {
            const at = front.n - front.lost.length
            const consider = (shape, weight, about, make) => {
                if (shows && shape.letters.at(-1) !== shows) return
                const cost = front.lost ? 0 : differs(book, at, shape, { article: front.parts.at(-1) === 'ال' })
                if (cost === null || !fits(front, tail, about)) return
                let score = (about.command && letters[at] === 'ا' ? 4 : 0) + weight - cost - extra - price(front, tail, about) + asks({ ...about, article: front.parts.includes('ال'), whole: about.own && !tail && front.parts.every(p => p === 'ال') }) + (about.who ? 12 : 0)
                if (/[nNm]/.test(signs.at(-1)) || /ا$/.test(key) && signs.at(-2) === 'n') score += about.verb ? -20 : 0
                const id = about.id, there = found.get(id)
                Object.assign(about, { ta: shape.letters.at(-1) === 'ة', starts: shape.key[0] })
                // "الفيلة": rather the elephants than an elephant cow
                if (!there || there.score < score || there.score === score && there.about.said === 'feminine' && /^plural/.test(about.said) && about.kind === 'n') found.set(id, { score, make, front, tail, about, letters: front.parts.join('+') + ' ' + middle + ' ' + tail })
                // "نظرت" is I, you or she; which one, only the vowels would say
                else if (there.score === score && about.verb && there.about.said && about.said !== there.about.said && about.said?.split(': ')[0] === there.about.said.split(': ')[0]) there.about.said += ', ' + about.said.split(': ')[1]
            }
            const own = await dict.word(middle)
            own.forEach((x, i) => {
                const entry = JSON.parse(x), about = { who: who && entry.w === 'مَنْ', short: middle.length === 1, alone: /^(?:أَنْ|إِنْ|لٰكِنْ|كَأَنْ)$/.test(entry.w), // "لأنها" is from أَنَّ
                    id: middle + ' ' + i, verb: entry.k === 'v', noun: nominal(entry.k), adjective: entry.k === 'a', past: entry.k === 'v', name: !!entry.n, little: LITTLE.test(entry.p), subject: SUBJECT.has(entry.w), own: true, kind: entry.k, woman: !!entry.fe || entry.q < 6 && /^female/.test(entry.s[0]?.t), twin: own.length > 1, deed: +/^.o.$/.test(shapeOf(entry.w).signs.join('')) }
                consider(shapeOf(entry.w), entry.q + (tail ? 0 : round(entry.w, before, after)) + common(entry, front, tail, before, after), about, async () => ({ entry, ...isPast(entry) && { relation: 'past tense: he', itself: true } }))
            })
            for (const l of (await dict.form(middle)).map(x => link(middle, x))) {
                const said = relations[l.relation], verb = l.kind === 'v' && !/participle|verbal noun|accusative/.test(said), little = l.kind === 'l'
                consider(l.shape, l.weight, { id: l.base + ' ' + l.number, kind: l.kind, verb, noun: !verb && !little, little, name: l.kind === 'm', adjective: l.kind === 'a' || /participle|feminine/.test(said), said, past: /^past/.test(said), present: /^(?:present|jussive|subjunctive)/.test(said), command: /^imperative/.test(said) },
                    async about => ({ entry: JSON.parse((await dict.word(l.base))[l.number]), relation: about.said || undefined }))
            }
        }
    }
    const known = DEFINITE.test(fold(last)), owned = /..(?:ه|ها|هم|هما|هن|ك|كم|نا|ي)$/.test(fold(last)) // "المرأة", "يده"
    for (const a of found.values()) {
        const { parts } = a.front, article = parts.includes('ال'), described = a.tail || parts.length > article || PREPOSITION.has(fold(last)) ? 0 : article ? known ? 2 : +owned : +!!last
        a.now = Math.min(...[...found.values()].map(b => a !== b && a.letters === b.letters ? beside({ ...a.about, score: a.score }, { ...b.about, score: b.score }, described) : a.score))
    }
    for (const r of found.values()) r.score = r.now
    const old = r => /obsolete/.test(r.about.said) // "مال" for "ما ل", what for: never the first one
    const all = [...found.values()].sort((a, b) => old(a) - old(b) || b.score - a.score), near = all.filter(r => r.score > all[0].score - FAR).slice(0, MOST)
    return Promise.all(near.map(async ({ make, front, tail, about }) => {
        const parts = front.parts.map(p => [SHOWN[p], BEFORE[p]])
        if (tail) parts.push(['ـ' + tail, BEHIND[tail][about.noun ? 0 : 1]])
        return { ...await make(about), ...parts.length && { parts } }
    }))
}

/** A verb has its page under "he did", but the page says "to do": what the book has is the past. Not "ليس" (is not), "تعال" (come!). */
const isPast = ({ k, g, w, s, to }) => k === 'v' && (g || to || /^(?:\([^)]*\) )?to /.test(s[0]?.t)) && /[\u064eىا]\u0651?$/.test(w) && !/\s/.test(w) && w !== 'عَسَى'

/** Can these little words stand with this one at all? */
const fits = ({ needs }, tail, r) => {
    if (needs === 'n' && (r.verb || r.little)) return false
    if (needs === 'p' && (r.verb || r.subject)) return false
    if (needs === 'v' && !r.present) return false
    if (tail === 'ني' && !r.verb && !r.little) return false
    if (tail && (r.name || /with a pronoun/.test(r.said ?? '') || r.alone) || tail === 'ي' && r.verb) return false
    if (tail === 'ني' && r.short) return false
    if ((tail || needs === 'p') && /^(?:abbreviation|form)$/.test(r.said ?? '')) return false
    return !(tail && /accusative\b(?! \(before)/.test(r.said ?? ''))
}
/** What it costs to think of little words where the whole might be one, and of the forms that are seldom. */
const price = ({ parts, needs, dear }, tail, r) => {
    let n = r.own && parts.every(p => p === 'ال') && !tail ? r.little ? -8 : -3 : 0 // the whole word has a page of its own: "لأن"
    n += dear
    for (const p of parts) n += { و: 4, ف: 4, ب: 5, ل: 5, ك: 8, س: 3, ا: 12, ال: 0 }[p]
    if (tail) n += /^(?:ي|ك)$/.test(tail) ? 6 : /^(?:كن|كما|هن|كم)$/.test(tail) ? 8 : 4
    if (needs === 'l' && r.verb) n += r.present ? 0 : 10
    if (r.name && (parts.length || tail || !r.own)) n += 3
    const s = r.said ?? ''
    if (/^imperative/.test(s)) n += 9
    if (/passive/.test(s) && !/participle/.test(s)) n += 6
    if (/^(?:jussive|subjunctive)/.test(s)) n += 7
    if (/: I$/.test(s)) n += 2
    if (/singulative/.test(s)) n += 4
    if (/dual|two/.test(s)) n += 6
    if (/before another/.test(s) && !tail) n += 7
    if (/^(?:verbal noun|active participle|passive participle)/.test(s)) n += 5
    if (/f\. pl|they f\./.test(s) && !/,/.test(s)) n += 8
    if (/obsolete/.test(s)) n += 6 // "مال" for "ما ل"
    if (/variant|alternative|obsolete|with a pronoun|^form/.test(s) || /spelling/.test(s) && !/^Egypt/.test(s)) n += 8
    if (s) n += 1
    if (parts.length && 'وف'.includes(parts.at(-1)) && r.verb && r.past) n -= 3 // "فقال": a story goes on like this
    return n
}

/** A relation for the card: "plural" and not "plural (before another word); accusative". */
export const brief = said => said.split('; ')[0].replace(/ \((?!two)[^)]*\)/g, '')
/** The name of its page: Wiktionary writes no vowel signs there. */
export const page = w => w.replace(/ٱ/g, 'ا').replace(ANY, '')
