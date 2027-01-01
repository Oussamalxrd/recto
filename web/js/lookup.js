// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Look Up: a panel over the lower half of the page, or beside the word on a wide screen, with what the dictionary says about it.
// Nothing here goes online but "Search Web" and "Download", and only when they are tapped. What is said in an entry is in the language it is
// explained in, and so are its headings; what Recto itself says is in English. A language may have several dictionaries, each explaining it in
// another one. They are told apart by an id, "de" or "de-en"; a small switch goes from one to the next.
import { db, save } from './store.js'
import { h, fill, iconEl, button, menu, sheet, segmented, haptic, move } from './ui.js'
import { find } from './dictionary/find.js'
import { mostlyRight } from './direction.js'
import { shelf } from './dictionary/shelf.js'
import { dictionaryRow, dictionariesSheet } from './dictionaries.js'
import { languageFor, partsOfId, forCard, nameOf, titleOf, codeOf } from './dictionary/languages.js'

const SLOW = 250 // ms before the panel says that it is looking
const FEW = 3 // synonyms on a card
const ELSE = 3 // other readings of an Arabic word below its card; all of them are in the whole entry
const webSearch = text => 'https://www.google.com/search?q=' + encodeURIComponent(text)
const outside = (href, props, ...kids) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', ...props }, ...kids)

/** The dictionary to look in: what the reader has chosen for this book, or else its own language. Null if that is unknown. */
const languageOf = rec => rec.lookUpIn ?? codeOf(rec.lang)
/** Which of a language's dictionaries: the one used last, or else the first one that is here, its own before all others. */
const dictionaryFor = code => { const here = shelf.hereOf(code), last = db.prefs.explainIn?.[code]; return here.includes(last) ? last : here[0] ?? code }

/** One card's worth: the word's meanings, or for a word whose only meaning is its grammar what else one can say for it. */
const short = (lang, entry) => {
    const meanings = forCard(lang, entry).slice(0, 2)
    const same = meanings.length ? [] : (entry.sy ?? []).flatMap(([, words]) => words.map(w => [w].flat()[0])).slice(0, FEW)
    return { meanings: meanings.length || same.length ? meanings : entry.s.slice(0, 2), same }
}

const labels = l => l?.length ? h('i.mood', l.join(', ') + ': ') : null
/** Arabic words in a line that runs from left to right: together they are read from right to left, and only they. */
const arabic = (...kids) => h('bdi.grammar-ar', { lang: 'ar', dir: 'rtl' }, ...kids)
const kindOf = (lang, e) => {
    const all = [lang.kind?.(e.p) ?? e.p, e.g && (lang.gender?.(e.g) ?? e.g)].filter(Boolean)
    if (lang.explained !== 'ar') return all.join(', ')
    const [theirs, ours] = [x => !/[ء-ي]/.test(x), x => /[ء-ي]/.test(x)].map(f => all.filter(f)) // "اسم, der"
    return [ours.length ? arabic(ours.join('، ')) : null, ours.length && theirs.length ? ', ' : null, theirs.join(', ')]
}

/** Words of the language that is explained, where the entry itself is in another: Arabic, from right to left, in an English one. */
const theirs = (lang, ...kids) => lang.explained ? h('bdi', { lang: lang.code, dir: lang.dir ?? 'ltr' }, ...kids) : kids
/** What the entry is written in, for the element round it. The word, how it is said and its grammar always run from left to right; in Arabic only the meanings don't. */
const spoken = lang => ({ lang: lang.explained ?? lang.code, dir: 'ltr' })
const aside = lang => lang.explained === 'ar' ? { dir: 'rtl' } : {}
/** The word is known, but nobody has explained it in this language yet. Recto says so itself, and shows no other word instead. */
const silent = lang => h('p.meaning.none', { lang: 'en', dir: 'ltr' }, `Wiktionary has no ${nameOf(lang.into)} meaning for it yet.`)

/** word: as it stands in the book; what: how it belongs to the entry, if that is about another word. */
const heading = (lang, entry, what, more) => [
    h('div.lemma', h('b', theirs(lang, entry.w)), entry.i ? h('span.ipa', entry.i) : null),
    h('p.kind', kindOf(lang, entry), entry.r ? h('span', (lang.words.root ?? 'root') + ' ', theirs(lang, entry.r)) : null, more ? h('span', more) : null),
    what ? h('p.kind', what) : null]

/** "وَ and + الْ the + plural of كِتَاب + ـهم their": the little words that Arabic writes together with the next one. */
const together = (lang, { entry, relation: said, parts = [], itself }, whole) => {
    if (said === undefined && !parts.length) return null
    const small = ([form, means]) => h('i.joined', theirs(lang, form), ' ' + (lang.joined?.(means) ?? means)), behind = parts.filter(([form]) => form[0] === 'ـ')
    const is = said && (whole ? lang.form?.(said) ?? said : lang.brief(said)).replace(/: ([^;]+)/g, ' ($1)')
    if (itself && !parts.length) return is
    const all = [...parts.filter(p => !behind.includes(p)).map(small), [is && `${is} ${lang.words.of} `, theirs(lang, entry.w)], ...behind.map(small)]
    return all.map((x, i) => [i ? ' + ' : null, x])
}

const relation = (lang, word, x, whole) => {
    if (lang.readings) return together(lang, x, whole)
    if (x.relation === undefined) return null
    if (lang.around) { // "Träumen: جمع Traum، حالة الجر", or "schönen ← schön"
        const [before, after] = lang.around(x.relation) ?? [], base = theirs(lang, x.entry.w)
        return before === undefined ? [theirs(lang, word), ' ← ', base] : [theirs(lang, word), ': ', arabic(before, base, after)]
    }
    const said = whole ? lang.form?.(x.relation) ?? x.relation : lang.brief(x.relation)
    if (lang.into) return [theirs(lang, word), `: ${said ? `${said} ${lang.words.of}` : lang.words.formOf} `, theirs(lang, x.entry.w)]
    const of = lang.ofWord?.(x.entry.w) ?? `${lang.words.of} ${x.entry.w}`
    return `${word}: ${said ? `${said} ${of}` : `${lang.words.formOf} ${lang.ofWord ? of : x.entry.w}`}`
}

/** One card: the word, how it belongs to its entry, and what that means. all: [{ entry, relation }]; less: without its source, and one meaning. */
export const entryCard = (lang, dict, word, all, { what, less, onclick } = {}) => {
    const { entry } = all[0], { meanings, same } = short(lang, entry)
    if (less) meanings.splice(1)
    return h('button.entry-card', { type: 'button', onclick },
        h('div', spoken(lang), heading(lang, entry, what ?? relation(lang, word, all[0])),
            meanings.map((m, i) => h('p.meaning', aside(lang), meanings.length > 1 ? h('span.no', i + 1) : null, h('span', entry.e ? { lang: entry.e } : {}, labels(m.l), m.t))),
            same.length ? h('p.meaning', h('span', same.join(', '))) : null, entry.s.length ? null : silent(lang)),
        less ? null : h('small.source', { lang: 'en' }, (entry.v === 1 ? dict.meta.other?.en : entry.v === 3 ? dict.meta.other?.free : dict.meta.other?.[entry.e])?.source ?? dict.meta.source, lang.explained ? ` · ${titleOf(lang.id ?? lang.code)}` : entry.e ? ` · explained in ${nameOf(entry.e)}` : null), iconEl('right', 'go'))
}
const line = (...kids) => h('p.says', ...kids)

/** What find() has found, as cards. card: makes one of them, as entryCard() or with something behind it. */
export const results = (card, lang, dict, r) => {
    const cards = [], { verb, parts } = r, base = r.list.length ? card(lang, dict, r.word, r.list) : null
    if (verb) {
        const two = card(lang, dict, r.word, verb.all.map(entry => ({ entry })), { what: r.phrase ? null : `${r.word} … ${verb.part}` })
        cards.push(...verb.sure || !base ? [two, base] : [base, two])
    } else cards.push(base)
    // without vowel signs nobody can be sure, so what else the word may be stands there too
    const others = lang.readings ? r.list.slice(1).filter(x => x.entry.s.length).slice(0, ELSE) : []
    if (others.length) cards.push(line('It could also be:'), ...others.map(x => card(lang, dict, r.word, [x], { less: true })))
    if (parts) cards.push(line(`Not in the ${nameOf(lang.code)} dictionary as one word. It is made of:`), ...parts.map(p => card(lang, dict, p.entry.w, p.all.map(entry => ({ entry })))))
    return cards.filter(Boolean)
}
/** The small switch between the dictionaries of a language: what each explains it in. */
export const switchOf = (ids, id, onpick) => {
    const into = ids.map(i => partsOfId(i).into), el = segmented(into.map(c => c.toUpperCase()), ids.indexOf(id), i => onpick(ids[i]), { label: 'Explained in' })
    el.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-label', nameOf(into[i])))
    return el
}
/** The two rows under every answer. */
export const furtherWays = (text, manage) => h('div.ways', outside(webSearch(text), { className: 'way' }, h('span', 'Search Web'), iconEl('search')),
    h('button.way', { type: 'button', onclick: manage }, h('span', 'Manage Dictionaries'), iconEl('right')))

/** The page a meaning is from. In a table of translations it is that of the other word: "Ufer" from "rivage". */
const pageOf = (lang, { meta }, { w, b }) => outside(meta.site + 'wiki/' + encodeURIComponent((b ?? lang.page?.(w) ?? w).replaceAll(' ', '_')) + (!b && /\/\/en\./.test(meta.site) ? '#' + nameOf(lang.code) : ''), {}, meta.source)

/** Where the meanings of a dictionary in another language are from. Arabic in German: its page there, the English one if they came through English, or both;
 *  3 is a word only FreeDict has an English meaning for, which the English tables then translate. */
const sourcesOf = (lang, dict, entry) => [entry.v === 3 && dict.meta.other.free && outside(dict.meta.other.free.site, {}, dict.meta.other.free.source), entry.v !== 1 && entry.v !== 3 && pageOf(lang, dict, entry), entry.v && pageOf(lang, { meta: dict.meta.other.en }, { w: entry.w })].filter(Boolean).map(a => [a, ', '])

/** Everything the dictionary has about one entry. */
const wholeEntry = (lang, dict, entry, what) => {
    const { words } = lang
    const section = (name, ...kids) => h('section', h('h4', name), ...kids)
    const example = x => lang.explained ? h('p.example.both', theirs(lang, x[0]), h('small', x[1])) : quoted(x)
    const quoted = x => { const [text, from] = [x].flat(); return h('p.example', text, from ? h('small', entry.e ? { lang: entry.e } : {}, from) : null) }
    return h('article.entry', heading(lang, entry, what, entry.y && entry.y !== entry.w ? entry.y : null),
        entry.f?.length ? h('p.forms', entry.f.map(([name, form]) => h('span', lang.around ? h('i', arabic(lang.form(name)), ' ') : h('i', (lang.form?.(name) ?? name) + ' '), theirs(lang, form)))) : null,
        entry.s.length ? h('ol', aside(lang), entry.s.map((m, i) => h('li', h('span.no', m.n ?? i + 1), h('div', h('p', entry.e ? { lang: entry.e } : {}, labels(m.l), m.t), (m.x ?? []).map(example))))) : silent(lang),
        entry.sy?.length ? section(words.synonyms, lang.explained ? entry.sy.map(([, list]) => h('p', theirs(lang, list.join('، ')))) : entry.sy.map(([no, list]) => h('p', no ? h('span.no', no) : null,
            list.map(w => { const [name, label] = [w].flat(); return label ? `${name} (${label})` : name }).join(', ')))) : null,
        entry.ph?.length ? section(words.phrases, entry.ph.map(p => { const [text, means] = [p].flat(); return h('p', h('span', text), means ? h('span.means', ' – ' + means) : null) })) : null,
        entry.o ? section(words.origin, h('p', entry.o)) : null,
        h('p.source', { lang: 'en', dir: 'ltr' }, lang.into ? entry.s.length ? sourcesOf(lang, dict, entry) : null : [entry.e && dict.meta.other?.[entry.e], !entry.a && dict.meta].filter(Boolean).map(m => [outside(m.site + 'wiki/' + encodeURIComponent((lang.page?.(entry.w) ?? entry.w).replaceAll(' ', '_')) + (m.part ? '#' + m.part : ''), {}, m.source), ', ']),
            outside(dict.meta.licenceUrl, {}, dict.meta.licence)))
}

/**
 * The panel for a passage of a book.
 * rec: the book; text, before, after: what is marked, and its paragraph round it; box: gives where it is on the screen;
 * reader: whose colours and text size it has.
 */
export const lookUpSheet = ({ reader, text, before, after, box, onclose }) => {
    const { rec } = reader, shown = text.replace(/\s+/g, ' ').trim()
    const back = button('left', 'Back', () => home(), 'round.fill')
    const which = h('div.which', { hidden: true }), said = h('div'), main = h('div.pad.finds', which, said), whole = h('div.pad.whole', { hidden: true })
    let turn = 0 // counts the answers asked for: a late one is thrown away

    const paint = () => {
        const { style } = reader, night = style.night
        // as large as the book's own words, within what a panel can hold
        s.el.style.setProperty('--z', Math.min(1.5, Math.max(.94, style.fs / 17)))
        s.el.style.setProperty('--scrim', `rgba(0,0,0,${night ? .5 : .2})`)
    }
    // sideways, and on any wide window, there is room beside the word
    const aside = () => {
        if (innerWidth <= innerHeight) return null
        const r = box()
        return r && (r.left + r.right) / 2 > innerWidth / 2 ? 'left' : 'right'
    }
    const s = sheet({ title: shown, size: 'half', cls: 'lookup', dark: reader.style.dark, aside,
        left: back, right: button('close', 'Close', () => s.close(), 'round.fill'), body: [main, whole],
        onclose: () => { turn++; reader.removeEventListener('paint', paint); shelf.removeEventListener('change', other); onclose?.() } })
    const head = s.bar.querySelector('.title'), titled = text => { s.setTitle(text); head.dir = 'auto'; head.lang = mostlyRight(text) ? 'ar' : '' } // Arabic letters are drawn larger
    titled(shown)
    back.hidden = true
    reader.addEventListener('paint', paint)
    paint()

    /* the way into an entry and back */
    let from = null, scrolled = 0
    const swap = (away, come, way) => {
        away.hidden = true
        come.hidden = false
        move(come, [{ opacity: 0, transform: `translateX(${way * 24}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' })
            .finished.then(a => a.cancel()).catch(() => {})
    }
    const home = () => {
        if (whole.hidden) return false
        swap(whole, main, -1)
        back.hidden = true
        titled(shown)
        s.body.scrollTop = scrolled
        from?.focus({ preventScroll: true })
        return true
    }
    s.back = home // one step back, before the panel closes
    const open = (card, title, content) => {
        haptic()
        from = card
        scrolled = s.body.scrollTop
        fill(whole, content)
        titled(title)
        back.hidden = false
        swap(main, whole, 1)
        s.body.scrollTop = 0
    }

    /** One card; what opens with it is everything about all of its entries. */
    const card = (lang, dict, word, all, { what, less } = {}) => {
        const el = entryCard(lang, dict, word, all, { what, less, onclick: () => open(el, all[0].entry.w, h('div', spoken(lang),
            all.filter((x, i) => !i || x.entry.s.length).map((x, i) => wholeEntry(lang, dict, x.entry, i || !what ? relation(lang, word, x, true) : what)))) })
        return h('div', el)
    }

    /** Which dictionary to look in: only where the book's own language doesn't lead to an answer, or the reader has chosen before. */
    const chooser = code => {
        const own = codeOf(rec.lang), all = [...new Set([...shelf.codes, own].filter(Boolean))]
        if (all.length < 2 && code) return null
        const b = h('button.way', { type: 'button', onclick: () => menu({ anchor: b, dark: reader.style.dark, width: 250, roomy: true, cls: 'paper',
            items: all.map(c => ({ label: titleOf(c) ?? c, sub: c === own ? 'Language of the book' : undefined, checked: c === code, action: () => {
                if (c === own) delete rec.lookUpIn
                else rec.lookUpIn = c
                save()
                look()
            } })) }) }, h('span', 'Look up this book in'), h('em', code ? titleOf(code) ?? code : 'Choose'), iconEl('down'))
        return h('div.ways', b)
    }
    const ways = () => furtherWays(shown, () => dictionariesSheet(reader.style.dark))

    /** Dictionaries of other languages that know the word too, in one quiet line. */
    const others = async (code, mine) => {
        const found = []
        for (const c of new Set([...shelf.here.keys()].filter(languageFor).map(id => partsOfId(id).code).filter(c => c !== code))) {
            const id = dictionaryFor(c), lang = languageFor(id), dict = await shelf.dictionary(id).catch(() => null), r = dict && await find(dict, lang, text).catch(() => null)
            if (r?.list.length) found.push([c, () => { const el = results(card, lang, dict, r); row.replaceWith(...el) }])
        }
        if (mine !== turn || !found.length) return
        const row = line('Also in ', found.flatMap(([c, show], i) => [i ? ', ' : null, h('button', { type: 'button', onclick: show }, nameOf(c))]))
        main.querySelector('.answer').append(row)
    }

    /** The language there is no dictionary for on this device: to download, if there is one. */
    const missing = code => [line(!code ? 'This book doesn’t say which language it is in.'
        : shelf.of(code).offered ? `There is no ${nameOf(code)} dictionary on this device yet.` : `There is no dictionary for ${nameOf(code) ?? code} yet.`),
    code && shelf.of(code).offered ? h('div.ways', dictionaryRow(code, { dark: reader.style.dark, offer: true })) : null]

    /** DE | EN | AR, if there are several dictionaries for this language. It stays as it is while the answer below it changes. */
    let offered = ''
    const offer = (code, id) => {
        const all = shelf.hereOf(code), now = all.length > 1 ? all.join() : ''
        which.hidden = !now
        if (now === offered && which.at === id) return
        offered = now
        which.at = id
        if (!now) return fill(which)
        const el = switchOf(all, id, next => {
            which.at = next
            db.prefs.explainIn = { ...db.prefs.explainIn, [code]: next }
            save()
            look()
        })
        fill(which, el)
    }

    const state = () => JSON.stringify(shelf.hereOf(languageOf(rec)).map(id => [id, shelf.of(id).here]))
    let used // the dictionaries there were for the answer on the screen, with their versions
    const look = async () => {
        const mine = ++turn, code = languageOf(rec)
        let id = code
        const show = (answer, extra) => { if (mine === turn) fill(said, h('div.answer', answer), extra, ways()) }
        const wait = setTimeout(() => show(line('Looking it up…')), SLOW)
        try {
            await shelf.look()
            if (mine !== turn) return
            used = state()
            if (code) id = dictionaryFor(code)
            offer(code, id)
            const lang = languageFor(id), dict = code ? await shelf.dictionary(id) : null
            if (!dict) show(missing(code), chooser(code))
            else {
                const r = await find(dict, lang, text, { before, after })
                const cards = results(card, lang, dict, r)
                const none = !cards.length && line(`“${shown.length > 60 ? shown.slice(0, 60) + '…' : shown}” isn’t in the ${nameOf(code)} dictionary${lang.into ? `, explained in ${nameOf(lang.into)}` : ''}.`)
                show(none || cards, none || rec.lookUpIn ? chooser(code) : null)
            }
            others(code, mine)
        } catch (e) {
            if (mine !== turn) return
            if (!(await shelf.look()).has(id)) return look() // deleted in this moment
            console.warn(e)
            show(line('The dictionary can’t be read. Delete it under Manage Dictionaries, then download it again.'))
        } finally { clearTimeout(wait) }
    }
    // downloaded, renewed or deleted while the panel is open
    const other = () => { if (state() !== used) look() }
    look().then(() => { if (!s.closed) shelf.addEventListener('change', other) })
    return s
}
