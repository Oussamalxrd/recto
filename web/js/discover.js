// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The free books on the screen: the Discover tab with a language, its genres and a search, two rows a day on Home, and the page of
// a book, from where it is downloaded (free.js). Home asks no server for anything: its covers are in the app, on this device
// already, or drawn. In the app are the first ones of each row. In Discover and on the page of a book the others come from their own
// source's server when they get near the screen, and then stay on the device for a while. Of Project Gutenberg only those that somebody
// made: what a program made there, Recto draws nicer.
import { db, save, books, today } from './store.js'
import { LANGUAGES, CATALOGUE, GUTENBERG, linkOf, wareOf, pictureOf, fold } from './shelf.js'
import { PAINTINGS } from './paintings.js'
import { free, sourceOf } from './free.js'
import { groundOf } from './importer.js'
import { accountSheet } from './account.js'
import { face } from './picture.js'
import { dotted } from './update.js'
import { openLink } from './reader.js'
import { fromRight, quote } from './direction.js'
import { $, h, fill, icon, iconEl, native, haptic, sheet, button, move } from './ui.js'

const ROW = 12 // so many covers in a row; Show More has all. The app has the covers of so many (tests/free.test.mjs)
let app = null
export const bindDiscover = a => { app = a }

const right = b => b.lang === 'ar'
const rowsOf = lang => CATALOGUE[lang]
/** Those whose books are for Home and the search too. */
const forAll = lang => rowsOf(lang).filter(r => !r.alone)
/** Out of its tab a row says its language too, but for English. */
const nameOf = (lang, row) => lang === 'en' || row.alone ? row.name : `${LANGUAGES[lang]} ${row.name}`

/* ---------------------------------- covers --------------------------------- */

/** As Recto draws it for the library (importer.js), but in letters: a hundred pictures would take too long. */
const drawn = b => {
    const [ground, ink] = groundOf(b.title), longest = Math.max(...b.title.split(/[\s-]+/).map(w => w.length))
    let s = Math.min(12.5, 79 / (longest * .6)) // in hundredths of the width
    while (s > 6 && b.title.length * .52 * s / 79 > 5) s -= .5
    return h('div.bare.lettered', { dir: fromRight(b.title) ? 'rtl' : 'ltr', style: { '--c': ground, '--on': ink, '--s': s.toFixed(1) } }, h('b', b.title), b.author ? h('span', b.author) : null)
}
/** The covers that have come, now or before: key -> address on this device. */
const here = new Map(JSON.parse(native?.freeCovers?.() || '[]').map(f => [f.replace(/\.\w+$/, ''), '/free/' + f]))
const near = native?.freeCover && new IntersectionObserver(list => {
    for (const { isIntersecting, target } of list) if (isIntersecting) { near.unobserve(target); native.freeCover(target.dataset.n, wareOf(target.dataset.n).cover ?? '') }
}, { scrollMargin: '400px' })
/** Those that didn't come, as without a connection, and how often: they are asked for again when the tab is shown again, twice at most. */
const missing = new Map()
const askAgain = () => { for (const el of document.querySelectorAll('#discover .cover[data-n]')) if (missing.get(el.dataset.n) < 3) near?.observe(el) }
/** quiet: no server is asked for it, but it is shown if it comes for another place. */
const coverOf = (b, quiet) => {
    const el = h('div.cover' + (right(b) ? '.from-right' : ''), { style: { '--r': b.ratio, '--glow': 'none' } })
    const picture = src => {
        const img = h('img', { alt: '', decoding: 'async', src })
        img.onerror = () => { here.delete(b.key); el.replaceChildren(drawn(b)); el.style.setProperty('--glow', 'none'); wait() } // put away to make room
        el.replaceChildren(img)
        el.style.setProperty('--glow', `url("${src}")`)
    }
    const wait = () => { if (b.asks && near) { el.dataset.n = b.key; el.picture = picture; if (!quiet) near.observe(el) } }
    if (b.inside) picture(pictureOf(b))
    else if (b.asks && here.has(b.key)) picture(here.get(b.key))
    else { el.append(drawn(b)); wait() }
    return el
}
/** Android has fetched one: its name in the file system. It takes the place of the drawn one only when it can be shown. */
export const tellCover = async ({ n, cover }) => {
    if (!cover) { missing.set(n, (missing.get(n) ?? 0) + 1); return }
    const src = '/free/' + cover, img = h('img', { alt: '', src })
    try { await img.decode() } catch { return }
    here.set(n, src)
    for (const el of document.querySelectorAll(`.cover[data-n="${n}"]`)) { el.picture?.(src); delete el.dataset.n }
}

/* ------------------------------ getting a book ----------------------------- */

const paint = el => {
    const b = wareOf(el.dataset.ware), mine = free.own(b), part = mine ? undefined : free.partOf(b), coming = part !== undefined
    el.classList.toggle('coming', coming)
    el.classList.toggle('kept', !!mine)
    el.style.setProperty('--p', part ?? 0)
    if (!el.matches('.ware-get')) {
        // the book opens out of this cover, and goes back into it
        const cover = $('.cover', el)
        if (mine) cover.dataset.id = mine.id
        else delete cover.dataset.id
        return
    }
    const small = el.matches('.small'), word = mine ? 'Read' : coming ? `${Math.round(part * 100)}\u00a0%` : 'Get'
    el.classList.toggle('fills', coming && !small)
    el.setAttribute('aria-label', mine ? `Read ${b.title}` : coming ? `${word}, stop downloading ${b.title}` : `Get ${b.title}`)
    if (small && coming) { if (!$('.ware-spin', el)) fill(el, h('i.ware-spin'), h('i.ware-stop')) }
    else if (coming && el.firstElementChild) { el.firstChild.data = word; el.firstElementChild.textContent = word } // so that it fills without a jump
    else fill(el, word, coming ? h('span', { 'aria-hidden': 'true' }, word) : null)
}
/** Something has changed with this book, or with any of them. */
export const wareChanged = b => { for (const el of document.querySelectorAll(b ? `[data-ware="${b.key}"]` : '[data-ware]')) paint(el) }

const press = b => {
    const mine = free.own(b)
    if (mine) return app.openBook(mine.id, app.findCover(mine.id))
    if (free.partOf(b) !== undefined) free.stop(b)
    else free.get(b)
}
const getButton = (b, cls) => {
    const el = h('button.ware-get' + cls, { type: 'button', 'data-ware': b.key, onclick: () => press(b) })
    paint(el)
    return el
}
/** How the reader makes a file at thahabi.org, with the words that stand on the buttons there. go: what comes after it, the first time. */
const howTo = go => {
    haptic()
    const says = (...words) => h('li', h('span', words.map((w, i) => i % 2 ? h('b', { dir: 'auto' }, w) : w)))
    const s = sheet({ title: 'How It Works', cls: 'how', left: h('span'), right: button('close', 'Close', () => s.close(), 'round.fill'), body: h('div.pad',
        h('ol.demo-steps.end', says('On the page of the book, tap ', 'تحميل PDF / EPUB', '.'), says('Choose ', 'EPUB', ' and the whole book, ', 'الكتاب كاملًا', '.'),
            says('Tap ', 'إنشاء الملف', ' and wait until the file is ready.'), says(native ? 'Recto takes the file and puts it in your Library.' : 'Add the file to your Library.')),
        h('p.quiet', 'If the page first asks whether you are a person, answer that. If the file is ready and nothing happens, tap ', h('b', { dir: 'auto' }, 'حفظ الملف'), '.'),
        go ? h('button.wide.main', { type: 'button', onclick: () => { s.close(); go() } }, 'Open the Page') : null) })
}
/** A book of thahabi.org has all there is to know on its page there, and it is made there too: a tap leads straight to it. */
const opens = b => {
    if (b.from !== 'th' || free.own(b) || free.partOf(b) !== undefined) return warePage(b)
    if (!native || db.prefs.freeHow) return free.get(b)
    howTo(() => { db.prefs.freeHow = true; save(); free.get(b) })
}
const cell = (b, quiet) => {
    const el = h('button.ware-cell', { type: 'button', 'data-ware': b.key, onclick: () => opens(b) },
        h('span.at', coverOf(b, quiet), h('i.ware-spin'), h('i.have', iconEl('check'))), h('b', { dir: 'auto' }, b.title), h('small', { dir: 'auto' }, b.author || '\u00a0'))
    paint(el)
    return el
}
const line = b => {
    const el = h('div.book-row.ware-row', { 'data-ware': b.key }, h('button.opens', { type: 'button', onclick: () => warePage(b) }, coverOf(b),
        h('span.info', h('b', { dir: 'auto' }, b.title), h('span', { dir: 'auto' }, b.author || '\u00a0'), h('small', `${LANGUAGES[b.lang]} · ${sourceOf(b).name}`))), getButton(b, '.small'))
    paint(el)
    return el
}

/* ------------------------------ the page of a book ------------------------- */

const LICENCE = {
    pg: ['Project Gutenberg License', 'https://www.gutenberg.org/license'],
    se: ['CC0 1.0 for Standard Ebooks’ work', 'https://creativecommons.org/publicdomain/zero/1.0/'],
}
/** What has to be said about each source. */
const SAYS = {
    pg: GUTENBERG,
    se: 'The book comes straight from Standard Ebooks, who also made the cover. It is in the public domain in the United States. If you are somewhere else, check the law of your country before you get it.',
    hi: 'The book and its cover come straight from Hindawi’s server. What you may do with them stands on Hindawi’s own pages in the book.',
    th: 'You make the file yourself on the page of thahabi.org, and Recto puts it in your Library. What you may do with it stands on that website.',
}
const PLAIN = {
    se: 'The book comes straight from Standard Ebooks. It is in the public domain in the United States. If you are somewhere else, check the law of your country before you get it.',
    hi: 'The book comes straight from Hindawi’s server. What you may do with it stands on Hindawi’s own pages in the book.',
}
/** The cover is Recto's own: which painting is on it. */
const painted = ([by, years, title, place, at]) => link('Painting on the cover', `${title}. ${by} (${years})${place ? ', ' + place : ''}`, `https://www.wikidata.org/wiki/${at}`)
const link = (label, text, url) => h('button.set-row', { type: 'button', onclick: () => { haptic(); openLink(url) } }, h('span', h('small', label), text), iconEl('right'))
export const warePage = b => {
    haptic()
    const facts = [['Language', LANGUAGES[b.lang]], ['Genre', b.genre]].filter(([, v]) => v), art = PAINTINGS[b.key]
    const s = sheet({ title: b.title, size: 'large', cls: 'ware', left: h('span'), right: button('close', 'Close', () => s.close(), 'round.fill'), body: h('div.pad',
        h('div.ware-hero', { style: { '--tint': b.tint ?? (b.real ? 'transparent' : groundOf(b.title)[0]) } }, h('div.at', { 'data-ware': b.key }, coverOf(b)),
            h('h2', { dir: 'auto' }, b.title), b.author ? h('p.by', { dir: 'auto' }, b.author) : null, getButton(b, '')),
        h('div.ware-facts', facts.map(([k, v]) => h('div', h('small', k), h('b', v)))),
        h('div.card', link('Source', sourceOf(b).name + (b.from === 'pg' && !b.volumes ? ` · No. ${b.key.slice(2)}` : ''), linkOf(b.key)), LICENCE[b.from] ? link('Licence', ...LICENCE[b.from]) : null, art ? painted(art) : null),
        b.volumes ? h('p.quiet', `Its ${b.volumes.length} volumes are one book in your Library.`) : null,
        b.art === 'se' ? h('p.quiet', 'The cover here is the one of Standard Ebooks (CC0). The book itself is Project Gutenberg’s.') : null,
        h('p.quiet', (art || b.plain) && PLAIN[b.from] || SAYS[b.from])) })
    return s
}

/* ----------------------------------- rows ---------------------------------- */

const head = (title, sub, more) => h('div.sec-head.ware-head', h('div', h('h2', title), sub ? h('p', sub) : null),
    h('button.show-more', { type: 'button', 'aria-label': `Show More: ${title}`, onclick: more }, 'Show More'))
const band = (id, title, sub, list, more, quiet) => h('section.band.wares', head(title, sub, more), h('div.strip-row', { 'data-row': id }, list.slice(0, ROW).map(b => cell(b, quiet))))

/** The languages of the rows on Home: as the reader chose; until then those of the phone and of the books in the library. */
export const homeLanguages = () => {
    const known = [...navigator.languages, ...books().map(b => b.lang ?? '')].map(l => l.slice(0, 2).toLowerCase())
    const list = free.languages.filter(l => db.prefs.freeLanguages?.includes(l) ?? known.includes(l))
    return list.length || db.prefs.freeLanguages ? list : free.languages.slice(0, 1)
}
/** Two rows a day out of all languages in turn, and each time another genre of a language. n is the number of the day. */
export const rowsOfDay = (languages, n, rows = forAll) => languages.length ? [1, 2].map(i => {
    const k = n * 2 + i, lang = languages[k % languages.length]
    return [lang, rows(lang)[Math.floor(k / languages.length) % rows(lang).length]]
}) : []
const dayNumber = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) }

let kept = { key: '', els: [] }, day = { key: '', rows: [] }
/** The rows for Home. They stay as they are while nothing in them changed, so their covers don't come anew each time. */
export const freeRows = () => {
    if (!free.possible || !free.on) return []
    // chosen once a day: a book in a new language doesn't change them under the reader's hands
    const when = today() + JSON.stringify(db.prefs.freeLanguages)
    if (day.key !== when) day = { key: when, rows: rowsOfDay(homeLanguages(), dayNumber()) }
    // a book the reader has already isn't offered, but one that has just come stays, with a check. What moves up then into the first ones
    // may have its cover at its server only: it comes after those that can show theirs
    const late = b => b.asks && !right(b)
    const rows = day.rows.map(([lang, row]) => [lang, row, row.books.filter(b => !free.own(b) || free.isNew(b)).sort((a, b) => late(a) - late(b))]).filter(([, , list]) => list.length)
    const key = JSON.stringify(rows.map(([, , list]) => list.map(b => b.key)))
    if (key !== kept.key) kept = { key, els: rows.map(([lang, row, list]) =>
        band(`free-${lang}-${row.id}`, nameOf(lang, row), lang === 'en' ? 'Free books' : `Free books in ${LANGUAGES[lang]}`, list, () => {
            haptic()
            choose(lang)
            inside = { lang, row, home: true }
            show(0)
            app.showTab('discover')
        }, true)) }
    for (const el of kept.els) for (const c of el.querySelectorAll('[data-ware]')) paint(c)
    return kept.els
}

const sources = row => [...new Set(row.books.map(b => sourceOf(b).name))].sort().join(' and ')

/* ------------------------------------ tab ---------------------------------- */

const all = free.languages.flatMap(l => forAll(l).flatMap(r => r.books))
let index
export const search = (text, lang, list = all) => {
    index ??= new Map(all.map(b => [b, fold(b.title + ' ' + b.author)]))
    const words = fold(text).split(/\s+/).filter(Boolean)
    return list.filter(b => words.every(w => (index.get(b) ?? fold(b.title)).includes(w))).sort((a, b) => (b.lang === lang) - (a.lang === lang))
}

let inside = null // one whole row: { lang, row }, and whether it was opened from Home
let left = 0 // how far down the tab was
const chosen = () => {
    const { freeLanguage } = db.prefs
    return free.languages.includes(freeLanguage) ? freeLanguage : homeLanguages()[0] ?? free.languages[0]
}
const choose = lang => { if (db.prefs.freeLanguage !== lang) { db.prefs.freeLanguage = lang; save() } }

let drew = '', field = null
/** Builds the tab, or a whole row in its place, and goes to this height. */
const show = top => {
    const root = $('#discover')
    root.classList.toggle('inside', !!inside)
    if (inside) {
        const { lang, row } = inside
        const whole = h('div.shelf.wares', row.books.map(b => cell(b)))
        fill(root, h('header', button('left', 'Back', () => { haptic(); discoverBack() }, 'round')),
            h('div.whole-head', h('h1', nameOf(lang, row)), h('p.quiet', row.alone ? `${row.books.length} books. Tap one, and make an EPUB of it on the page that opens.` : `${row.books.length} free books from ${sources(row)}`),
                row.alone ? h('button.show-more', { type: 'button', onclick: () => howTo() }, 'How It Works') : null), whole)
    } else front(root)
    drew = `${inside?.lang}/${inside?.row.id}`
    app.edge(root)
    root.scrollTop = top
}
const front = root => {
    const text = field?.value ?? ''
    const input = field = h('input', { type: 'search', dir: 'auto', placeholder: 'Title or author', autocomplete: 'off', spellcheck: false, 'aria-label': 'Search free books', value: text })
    const clear = h('button.clear', { type: 'button', hidden: true, 'aria-label': 'Clear', html: icon('clear'), onclick: () => { input.value = ''; run(); input.focus() } })
    const out = h('div.results')
    const chips = h('div.lang-chips', { role: 'radiogroup', 'aria-label': 'Language' }, free.languages.map(l => h('button', { type: 'button', role: 'radio', 'aria-checked': String(l === chosen()), onclick: e => {
        haptic()
        choose(l)
        for (const c of chips.children) c.setAttribute('aria-checked', String(c === e.currentTarget))
        run()
        move(out, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }).finished.then(a => a.cancel()).catch(() => {})
    } }, LANGUAGES[l])))
    const rows = () => rowsOf(chosen()).map((r, i, { [i - 1]: before }) => {
        const by = sources(r)
        return band(r.id, r.name, r.alone ? 'You make the file on its own page' : before && sources(before) === by ? null : 'From ' + by, r.books, () => { haptic(); left = root.scrollTop; inside = { lang: chosen(), row: r }; show(0) })
    })
    const run = () => {
        const q = input.value.trim()
        clear.hidden = !q
        root.classList.toggle('finding', !!q)
        if (!q) return fill(out, rows())
        const hits = search(q, chosen())
        fill(out, hits.length ? h('div.rows', hits.map(line)) : h('div.empty', iconEl('search'), h('h3', 'No results'), h('p', `No free book matches ${quote(q)}.`)))
    }
    input.addEventListener('input', run)
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur() })
    fill(root, h('header', h('h1', 'Discover'), h('div.acts', dotted(h('button.round.avatar', { type: 'button', onclick: accountSheet }, face()), 'Account'))),
        h('div.within', h('label.field', iconEl('search'), input, clear)), chips, out)
    run()
}

/** Drawn once, and then only what has changed in it: the place in it stays. */
export const drawDiscover = () => {
    if (!$('#discover').firstChild || drew !== `${inside?.lang}/${inside?.row.id}`) return show(0)
    wareChanged()
    askAgain()
}
/** One step back inside the tab, or to Home if a row was opened there. stay: its own button was pressed. */
export const discoverBack = stay => {
    if (!inside) return false
    const home = inside.home && !stay
    inside = null
    show(home ? 0 : left)
    if (home) app.showTab('home')
    return true
}
