// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Two things only German asks for: verbs in two parts ("er hörte plötzlich auf" is aufhören), and compounds nobody has written
// an entry for ("Violinspiel" is Violine and Spiel). Both would rather find nothing than something wrong.
import { unlink } from './lookup.js'

const set = s => new Set(s.trim().split(/\s+/))

/* ------------------------------ verbs in two parts ------------------------------ */

// First parts of verbs. At the end of a clause these can hardly be anything else ...
const FIRST = set(`ab an auf aus bei ein los mit nach vor zu zurück weg fort nieder empor entgegen um unter durch über bevor
    heran heraus herein herunter herauf herab herüber herum hervor herbei hernieder umher einher hinterher daher dahin davon
    hinein hinaus hinauf hinunter hinab hinüber hinweg hinzu hindurch hin her heim zusammen auseinander voran voraus vorbei vorüber vorweg
    herzu hintenüber hintan aneinander aufeinander durcheinander entzwei dazwischen raus rein rauf runter rüber ran rum teil statt preis dar inne umhin überein zugute`)
// ... and these can: "er kam wieder", "sie saß da", "er schlief gut". They are offered, but never as the first card.
const PERHAPS = set(`wieder weiter da dabei dafür dagegen daran darauf dazu daneben dahinter darüber darunter draus drauf dran drein drauflos
    gegenüber gegen wider entlang voll frei fest tot hoch fern leer kaputt beiseite klein groß gut schön klar bereit krank nahe schwarz still vorher
    kahl kalt kurz offen quer sauber schief wach übereinander ineinander nebeneinander beieinander gegeneinander zueinander umeinander beisammen bekannt bloß breit fertig fremd gerade irre krumm kund
    lieb satt warm weich wert wohl übel übrig aufwärts abwärts vorwärts rückwärts seitwärts einwärts allein anheim blank dicht falsch gesund heilig nass naß näher platt richtig scharf schlapp schlecht trocken
    wahr zufrieden zugrunde zuvor zuwider abhanden acht aufrecht bankrott blau brach daheim danieder darnieder einig fehl flach glatt Halt halt heil hier instand kehrt kopf lahm leicht leid locker
    müßig pleite recht rot ruhig schwer sicher stand stramm stumm tief verloren vorlieb weh weis weit wett wund zunichte zurecht zutage zuteil zuschanden vonstatten
    stehen liegen sitzen hängen stecken bleiben fallen kennen spazieren bestehen`)
const AFTER = set('und oder aber sondern denn als wie bis sowie') // a clause can end before these without a comma
// "sie ging hinaus in den Garten": behind a first part that is no preposition itself the sentence may go on
const PREPOSITION = set('in im ins auf aus an am zu zum zur mit von vom vor nach bei beim durch über unter um für gegen ohne hinter neben zwischen')
const LONG = /^(?:her|hin|zurück|empor|nieder|ent|aus?einander|zusammen|weg|fort|los|ein$|vor[^ ]|davon|umher)/
const PAIRS = set('auf|ab hin|her hin|wieder ab|zu ab|an nach|nach durch|durch über|über um|um aus|ein ein|aus auf|nieder mit|ohne an|für')
const TIME = /^(?:Tag|Nacht|Zeit|Woche|Jahr|Monat|Morgen|Vormittag|Nachmittag|Abend|Stunde|Winter|Sommer|Weile|Leben|Minute)[ens]*$/
const ACCORDING = /^(?:Meinung|Ansicht|Reihe|Natur|Erfahrung|Gefühl|Wissen|Schätzung|Aussage|Auffassung|Sinn|Wort|Namen?|Art|Größe|Alter|Möglichkeit|Bedarf|Angaben?|Überzeugung|Willen?|Form)$/
// clauses that stand inside another one begin with these, or with a preposition before them ("mit dem", "in welchem")
const ARTICLE = set('der die das dem den')
const INSIDE = set(`daß dass weil als wenn wie ob während nachdem bevor ehe bis seit seitdem sobald solange soweit sofern falls da damit obwohl obgleich obschon wiewohl trotzdem indem wo woher wohin womit wodurch worauf woran worin wovon wozu warum
    der die das dem den deren dessen denen welcher welche welches welchem welchen was wer wen wem ohne um statt anstatt so je nur`)
const AUX = set(`ist sind war waren wäre wären bin bist seid sei seien hat haben hatte hatten hätte hätten habe habt wird werden wurde wurden würde würden werde kann können konnte konnten könnte könnten
    muß muss müssen mußte musste mußten mussten müßte müsste soll sollen sollte sollten will wollen wollte wollten darf dürfen durfte durften dürfte mag mögen mochte mochten möchte möchten ließ ließen läßt lässt`)
// asked for constantly and never the verb of a clause, though some are spelled like one ("eine" is from "einen")
const SMALL = set(`der die das den dem des ein eine einen einem einer eines kein keine keinen keinem keiner mein meine meinen meinem meiner sein seine seinen seinem seiner seines ihr ihre ihren ihrem ihrer ihres dein deine unser unsere euer eure
    ich du er sie es wir ihn ihm uns euch mich dich mir dir sich man in im ins an am auf aus zu zum zur mit von vom vor nach bei beim durch über unter um für gegen ohne hinter neben zwischen und oder aber denn als wie
    nicht noch nur schon sehr so da dann nun jetzt immer wieder ganz auch doch ja nein mal hier dort alle alles allen aller viel viele vielen etwas nichts mehr wenig bald gleich sofort plötzlich langsam rasch schnell heute gestern morgen weit laut leise`)

/** The rest of the sentence as pieces between commas: { words, end }, where end is the mark behind the last one. */
const pieces = text => {
    const out = [{ words: [] }]
    let aside = false
    for (const { 0: t, index, input } of text.replace(/[\u00ad\u2060]/g, '').replace(/\([^()]*\)/g, ' ').matchAll(/[\p{L}\p{N}]+(?:['’-]\p{L}+)*|--|[–—]|[^\s\p{L}\p{N}]/gu)) {
        const last = out.at(-1)
        if (/^(?:--|[–—])$/.test(t)) { // what stands between two dashes is left out
            if (!aside && !/(?:--|[–—])/.test(text.slice(text.indexOf(t) + t.length))) { last.end = '.'; return out }
            aside = !aside
        } else if (aside) continue
        else if (/[\p{L}\p{N}]/u.test(t)) last.words.push(t)
        else if (t === ',') { last.end = ','; out.push({ words: [] }) }
        else if (/[»«„“]/.test(t) && /\s/.test(input[index - 1] ?? '') && /\p{L}/u.test(input[index + 1] ?? '')) { last.words.push(t); last.end = '.'; return out } // the sentence goes on with something quoted
        else if (/[.!?…;:()»«"“”„[\]]/.test(t)) { last.end = '.'; return out }
    }
    out.at(-1).end = '.'
    return out
}

/**
 * The verb this word is only the first half of: { entry, part, sure }, or null. before and after: the text of the paragraph around it.
 * The dictionary has the last say: only a verb that is in it, and says there that it comes apart ("hört auf"), is offered.
 */
export async function twoParts(dict, lang, word, before, after) {
    const big = lang.capital(word), key = lang.fold(word)
    if (SMALL.has(key)) return null // "er räumte sein Zimmer aus"
    if (big && !/(?:^|[.!?:;»«"“”„‚‘’(–—-])\s*$/.test(before)) return null // a noun
    if (/(?:^|\s)zu\s+$/.test(before)) return null // an infinitive
    const rest = pieces(after)
    if (AUX.has(rest[0].words[0]) && /n$/.test(key)) return null // "die er essen wollte, ..."
    // "wenn der Siphon ausgetrocknet ist, ...": at the end of its own clause it has nothing behind it any more
    const own = before.split(/[^\p{L}\p{N}\s'’\u00ad-]/u).at(-1).trim().split(/\s+/)
    if (!rest[0].words.length && own.length > 1 && (INSIDE.has(own[0].toLowerCase()) || INSIDE.has(own[1]))) return null
    const verbs = async k => (await dict.word(k)).map(x => JSON.parse(x)).filter(e => e.k === 'v')
    const links = async k => (await dict.form(k)).map(x => unlink(k, x))
    // "gehört" may be from "gehören", but "gesehen" and "schweigend" are never the verb of a clause
    const finite = (l, k = key) => l.kind === 'v' && !(l.participle && (/^ge/.test(k) && !/^ge/.test(l.base) || PRESENT.test(k)))
    // first the cheap question: is there a first part in the right place at all?
    const spots = rest.flatMap(({ words, end }, p) => words.map((w, i) => ({ p, i, w, end })).filter(s => endsClause(words, s.i)))
    if (!spots.length) return null

    const keys = [key, ...lang.guesses(key)]
    const bases = new Set()
    for (const k of keys) {
        const there = (await dict.word(k)).map(x => JSON.parse(x)).filter(e => !lang.capital(e.w))
        if (there.some(e => e.k === 'v')) { bases.add(k); break } // "sie führen" is hardly from "fahren"
        const from = (await links(k)).filter(l => finite(l, k))
        for (const l of from) bases.add(lang.fold(l.base))
        if (there.length && !AUX.has(k) && !from.some(l => /Präteritum/.test(dict.meta.relations[l.relation]))) return null // "rund" is hardly from "runden", but "brach" is from "brechen"
        if (bases.size) break
    }
    if (!bases.size) return null
    const speaks = async w => { // is this the verb of another clause?
        if (AUX.has(w)) return true
        if (SMALL.has(w) || lang.capital(w) || FIRST.has(w)) return false
        const k = lang.fold(w), there = (await dict.word(k)).map(x => JSON.parse(x)).filter(e => !lang.capital(e.w))
        if (there.some(e => e.k !== 'v')) return false
        const all = (await links(k)).filter(l => !l.capitalForm)
        return all.every(l => l.kind === 'v' || !l.kind) && (there.length > 0 || all.some(l => finite(l, k)))
    }

    /** "zu reden" is no verb of another clause. */
    const another = async (words, from, to) => {
        for (let i = from; i < to; i++) if (words[i - 1] !== 'zu' && await speaks(words[i])) return true
        return false
    }
    let far = false
    for (let p = 0; p < rest.length; p++) {
        const { words } = rest[p]
        if (!words.length) continue
        const from = p || AUX.has(key) ? 0 : joint(words) // behind "und" or a comma another verb may come; "er mußte" has one with it
        if (p) {
            const [a, b] = words
            if (AFTER.has(a) && !INSIDE.has(a)) return null // "und ..." goes on with another verb
            // "die Tür auf", "über das Kanapee hin": a clause that begins like this ends with its verb, never with a first part
            const own = spots.some(s => s.p === p) && (ARTICLE.has(a) || PREPOSITION.has(a) && ARTICLE.has(b))
            if (!own && (INSIDE.has(a) || PREPOSITION.has(a) && INSIDE.has(b)) || /^(?:zu|\p{L}*zu\p{L}+en)$/u.test(words.at(-2) ?? '') || words.at(-2) === 'zu') { far = true; continue }
        }
        for (const s of spots) {
            if (s.p !== p || p && !s.i && words.length > 1) continue // "..., zusammen mit einem Glas"
            const flag = doubt(words, s.i, bases)
            if (flag === 'no') continue
            const found = new Map()
            for (const b of bases) for (const k of [lang.fold(s.w) + b, lang.fold(s.w) + ' ' + b])
                for (const e of await verbs(k)) if (comesApart(e, s.w)) found.set(JSON.stringify(e), e)
            if (!found.size) continue
            // the part belongs to the verb before it
            if (await another(words, from, s.i)) return null
            const all = [...found.values()], names = new Set(all.map(e => e.w))
            return { entry: all[0], all, part: s.w, sure: FIRST.has(s.w) && !flag && (!p || far) && names.size === 1, far }
        }
        if (await another(words, from, words.length)) return null
    }
    return null
}

/** Where "und" or the like may bring another verb. */
const joint = words => { const i = words.findIndex(w => AFTER.has(w)); return i < 0 ? words.length : i }

/** Is the word at i a first part, and does its clause end there? */
function endsClause(words, i) {
    const w = words[i], next = words[i + 1]
    if (!FIRST.has(w) && !PERHAPS.has(w)) return false
    if (next === undefined) return true
    if (AFTER.has(next)) return !PAIRS.has(w + '|' + words[i + 2])
    if (next === 'zu' && FIRST.has(w) && /n$/.test(words[i + 2] ?? '')) return true // "fing an zu reden"
    return PREPOSITION.has(next) && words[i + 2] !== undefined && LONG.test(w) && FIRST.has(w)
}
/** Patterns in which the same word is something else: 'no', or 'perhaps'. */
function doubt(words, i, bases) {
    const w = words[i], [a, b] = [words[i - 1], words[i - 2]]
    if (b && a === 'und' && PAIRS.has(b + '|' + w)) return 'no'
    if (w === 'hin' && (a === 'bis' || a === 'sich' && b === 'vor')) return 'no'
    if (/^(?:über|durch|hindurch)$/.test(w) && TIME.test(a ?? '')) return 'no'
    if (w === 'ein' && words[i + 1] === 'für') return 'no' // "ein für allemal"
    if (w === 'aus' && !bases.has('gehen') && !bases.has('ruhen') && words.slice(Math.max(0, i - 3), i).some(x => /^vo[nm]$/i.test(x))) return 'no' // "man sah vom Bett aus"
    if (w === 'nach' && ACCORDING.test(a ?? '')) return 'no'
    if (/^(?:an|aus|ab|her|auf)$/.test(w) && words.slice(Math.max(0, i - 6), i).some(x => /^vo[nm]$/i.test(x))) return 'perhaps' // "von hier aus"
    return ''
}
const PRESENT = /(?:en|ern|eln)d(?:e[mnrs]?)?$/ // "schweigend", "erschütternde"
const comesApart = (e, part) => (e.f ?? []).some(([, v]) => v.split(', ').some(x => x.endsWith(' ' + part)))

/* ----------------------------------- compounds ----------------------------------- */

// A noun as the first half of a compound looks as it is ("Tuchwaren"), like one of its forms ("Rückenlage", "Tageslicht"), has an
// -s it has nowhere else ("Wohnungstür"), or has lost its -e ("Violinspiel").
const SHORT = 3, MOST = 4
const PREFIX = /^(?:gegen|unter|über|hinter|zwischen|neben|wider|nicht)/ // "Gegenzahl" has no noun in front
const CLEAR = 3 // so many times likelier has one way to cut a word to be than the next
/**
 * The words a compound is made of, [{ entry, all }], or null. Every one of them has an entry, and there is only one way to cut it.
 * all: every entry of that word, for "Strauß" is a bunch of flowers and a bird.
 */
export async function partsOf(dict, lang, word) {
    const key = lang.fold(word), big = lang.capital(word)
    if (!/^\p{L}{6,}$/u.test(key) || PREFIX.test(key)) return null
    const nouns = new Map(), firsts = new Map(), lasts = new Map()
    const read = async k => (await dict.word(k)).map(x => JSON.parse(x))
    const isNoun = e => !e.n && !e.k && e.p !== 'Abkürzung' && /^\p{Lu}\p{Ll}+$/u.test(e.w)
    const kept = (map, k, make) => { if (!map.has(k)) map.set(k, make()); return map.get(k) }
    const heavy = all => Math.max(0, ...all.map(e => e.h ?? JSON.stringify(e).length)) // how much there is to say about it, in its own dictionary
    const part = all => all.length ? { entry: all[0], all, weight: heavy(all) } : null
    let named = false
    const noun = k => kept(nouns, k, async () => {
        const own = await read(k), all = own.filter(isNoun), name = heavy(own.filter(e => e.p === 'Vorname'))
        if (all.length) return name * CLEAR > heavy(all) ? null : part(all) // "Charlotte" is a name before it is a dessert
        if (own.some(e => e.n)) named = true
        for (const l of (await dict.form(k)).map(x => unlink(k, x))) if (l.capitalBase && l.capitalForm && !l.old) {
            const all = (await read(lang.fold(l.base))).filter(isNoun)
            if (all.length) return heavy(own.filter(e => e.k === 'v')) > CLEAR * heavy(all) ? null : part(all) // "Zuhausebleiben" is no plural of "Bleibe"
        }
        return null
    })
    const first = k => kept(firsts, k, async () => !big && (FIRST.has(k) || PERHAPS.has(k)) ? null // "festgeriegelt" has nothing to do with a "Fest"
        : await noun(k) ?? (/s$/.test(k) && k.length > SHORT ? await noun(k.slice(0, -1)) : null) ?? (/e$/.test(k) ? null : await noun(k + 'e')))
    const last = k => kept(lasts, k, async () => {
        if (big) return noun(k)
        const own = (await read(k)).filter(e => e.k === 'a'); if (own.length) return part(own)
        for (const l of (await dict.form(k)).map(x => unlink(k, x))) if (l.kind === 'a' || l.participle && PRESENT.test(k)) {
            const all = (await read(lang.fold(l.base))).filter(e => e.k === l.kind); if (all.length) return part(all)
        }
        return null
    })
    const cut = async (k, count, short) => { // every way to make k out of so many words
        if (count === 1) { const e = await last(k); return e ? [[{ ...e, at: k.length }]] : [] }
        const out = []
        for (let i = short; i <= k.length - short * (count - 1); i++) {
            const e = await first(k.slice(0, i)); if (!e) continue
            for (const rest of await cut(k.slice(i), count - 1, short)) out.push([{ ...e, at: i }, ...rest])
        }
        return out
    }
    const least = parts => Math.min(...parts.map(p => p.weight)), plain = parts => parts.map(({ entry, all }) => ({ entry, all }))
    for (let count = 2; count <= MOST; count++) {
        // the more parts, the easier it is to find some that mean nothing: "Leistungs-kon-diktion"
        const found = await cut(key, count, count > 2 ? SHORT + 1 : SHORT)
        if (!found.length) { if (named) return null; continue } // "Wertheimkassa" is from a name, not from "Wert" and "Heim"
        // "Blut-stein" or "Bluts-tein": the same first word, so the other one decides
        const all = []
        const start = parts => parts.slice(0, -1).map(p => p.entry.w).join()
        for (const s of new Set(found.map(start))) {
            const same = found.filter(parts => start(parts) === s)
            const [one, two] = same.sort((a, b) => b.at(-1).weight - a.at(-1).weight)
            if (two && one.at(-1).weight < 2 * two.at(-1).weight) return null
            all.push(one)
        }
        const [one, two] = all.sort((a, b) => least(b) - least(a))
        if (!two || least(one) >= CLEAR * least(two)) return plain(one)
        // "Krankenkassen-arzt" or "Kranken-kassenarzt": cut in both places it is right either way
        if (all.length === 2 && count === 2) {
            const [a, b] = [one[0].at, two[0].at].sort((x, y) => x - y), middle = b - a > SHORT && await first(key.slice(a, b))
            if (middle) return plain([(one[0].at === a ? one : two)[0], middle, (one[0].at === b ? one : two)[1]])
        }
        return null
    }
    return null
}
