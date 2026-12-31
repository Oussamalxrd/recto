// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The free books on the screen: the Discover tab with a language, its genres and a search, two rows a day on Home, and the page of
// a book, from where it is downloaded (free.js). Home asks no server for anything: its covers are in the app, on this device
// already, or drawn. In the app are the first ones of each row. In Discover and on the page of a book the others come from their own
// source's server when they get near the screen, and then stay on the device for a while. Of Project Gutenberg only those that somebody
// made: what a program made there, Recto draws nicer.
import { db, save, books, today } from './store.js'
import { LANGUAGES, CATALOGUE, GUTENBERG, linkOf, wareOf, pictureOf, fold, openingLanguage, rowsOfDay } from './shelf.js'
import { KINDS, groundPicture, heritage, heritageReady } from './heritage.js'
import { system } from './system.js'
import { PAINTINGS } from './paintings.js'
import { free, sourceOf } from './free.js'
import { groundOf } from './importer.js'
import { accountSheet } from './account.js'
import { face } from './picture.js'
import { dotted } from './update.js'
import { openLink } from './reader.js'
import { fromRight, quote } from './direction.js'
import { $, h, fill, icon, iconEl, native, haptic, sheet, button, move, calm } from './ui.js'

const ROW = 12 // so many covers in a row; Show More has all. The app has the covers of so many (tests/free.test.mjs)
let app = null
export const bindDiscover = a => { app = a }

const right = b => b.lang === 'ar'
const rowsOf = lang => CATALOGUE[lang]
/** Those whose books are found by the search. */
const forAll = lang => rowsOf(lang).filter(r => !r.alone)
/** What stands under the row of thahabi.org. */
const HERITAGE = 'From thahabi.org. You make the file on its page.'
/** Out of its tab a row says its language too, but for English. */
const nameOf = (lang, row) => lang === 'en' || row.alone ? row.name : `${LANGUAGES[lang]} ${row.name}`

/* ---------------------------------- covers --------------------------------- */

/** As Recto draws it for the library (importer.js), but in letters: a hundred pictures would take too long. */
const drawn = b => {
    if (b.kind) return heritage(b, h)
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
const LATE = 90 // milliseconds: a cover that takes longer than that would jump in, so it fades
/** quiet: no server is asked for it, but it is shown if it comes for another place. */
const coverOf = (b, quiet) => {
    const el = h('div.cover' + (right(b) ? '.from-right' : ''), { style: { '--r': b.ratio, '--glow': 'none' } })
    const word = () => { el.classList.add('worded'); el.replaceChildren(drawn(b)) }
    const glow = src => el.style.setProperty('--glow', src ? `url("${new URL(src, document.baseURI)}")` : 'none')
    /** It lies over what was there, the drawn one or only a colour, until it can be seen. */
    const picture = (src, late) => {
        const img = h('img.over', { alt: '', decoding: 'async' }), since = performance.now()
        const there = () => { el.replaceChildren(img); img.classList.remove('over') }
        img.onload = () => {
            glow(src)
            if (!late && performance.now() - since < LATE || !el.isConnected || calm.matches) return there()
            const a = move(img, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' })
            a.finished.then(() => { there(); a.cancel() }).catch(() => {})
        }
        img.onerror = () => { here.delete(b.key); word(); glow(b.kind && groundPicture(b.kind)); wait() } // put away to make room
        img.src = src
        el.append(img)
    }
    const wait = () => { if (b.asks && near) { el.dataset.n = b.key; el.picture = picture; if (!quiet) near.observe(el) } }
    if (b.tint) el.style.setProperty('background', b.tint)
    if (b.inside) picture(pictureOf(b))
    else if (b.asks && here.has(b.key)) picture(here.get(b.key))
    else { word(); if (b.kind) glow(groundPicture(b.kind)); wait() }
    return el
}
/** Android has fetched one: its name in the file system. It takes the place of the drawn one only when it can be shown. */
export const tellCover = async ({ n, cover }) => {
    if (!cover) { missing.set(n, (missing.get(n) ?? 0) + 1); return }
    const src = '/free/' + cover, img = h('img', { alt: '', src })
    try { await img.decode() } catch { return }
    here.set(n, src)
    for (const el of document.querySelectorAll(`.cover[data-n="${n}"]`)) { el.picture?.(src, true); delete el.dataset.n }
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
export const wareChanged = b => { for (const el of document.querySelectorAll(b ? `[data-ware="${b.key}"]` : '[data-ware]:not(.resting *)')) paint(el) } // a resting pane is looked at when it is shown again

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
        h('div.ware-hero', { style: { '--tint': b.tint ?? KINDS[b.kind]?.ground[0] ?? (b.real ? 'transparent' : groundOf(b.title)[0]) } }, h('div.at', { 'data-ware': b.key }, coverOf(b)),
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
        band(`free-${lang}-${row.id}`, nameOf(lang, row), row.alone ? HERITAGE : lang === 'en' ? 'Free books' : `Free books in ${LANGUAGES[lang]}`, list, () => {
            haptic()
            choose(lang)
            inside = { lang, row, home: true }
            show()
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

/** The change from one language to another, in milliseconds. */
export const SWITCH = {
    fade: 180,  // the old rows go while the new ones come
    wait: 200,  // for covers at most, before that; one that takes longer fades in by itself
    paint: 400, // for the rows to be drawn at most, and a picture that comes later than after `pause` was held up by that
    pause: 40,
    slice: 9,   // covers are made and laid out for so long, then the screen gets its turn
}

const NARROW = 110 // no cover with its gap is narrower, on any screen

let inside = null // one whole row: { lang, row }, and whether it was opened from Home
let picked = null // the language tapped here, or with Show More on Home: until Recto is closed, and never written down
const chosen = () => picked ?? openingLanguage(db.prefs.discoverLanguage, system.language)
const choose = lang => { picked = lang }
/** The setting has changed: it counts at once. */
export const languageChosen = () => { picked = null }

const frame = () => new Promise(r => requestAnimationFrame(r)), sleep = ms => new Promise(r => setTimeout(r, ms))
let root = null, front = null // the tab, and what stands in it: { parts, field, chips, out, run }. It stays in the page, behind a whole row too
const panes = new Map() // language -> its rows, kept as they are while Recto runs: { lang, el, bands, place }
let shown = null, turn = 0, fading = null

/* While the tab is hidden, its height can't be set. */
let due = null
const goTo = top => { if (root.hidden) due = top; else root.scrollTop = top }

/** A language with the heads of its rows. The strips have their height from the start (--tall), so nothing moves when the covers come. */
const paneOf = lang => {
    if (panes.has(lang)) return panes.get(lang)
    const bands = rowsOf(lang).map((row, i, { [i - 1]: before }) => {
        const by = sources(row), strip = h('div.strip-row', { 'data-row': row.id })
        const more = () => { haptic(); inside = { lang, row }; show() }
        return { row, strip, made: 0, el: h('section.band.wares', { style: { '--tall': Math.max(...row.books.slice(0, ROW).map(b => b.ratio)) } }, head(row.name, row.alone ? HERITAGE : before && sources(before) === by ? null : 'From ' + by, more), strip) }
    })
    const pane = { lang, bands, el: h('div.pane'), place: null }
    panes.set(lang, pane)
    return pane
}
/** Puts the heads in. With an end only until then: says whether all are there. */
const heads = (pane, end = Infinity) => {
    for (const b of pane.bands.slice(pane.el.children.length)) {
        pane.el.append(b.el)
        if (end < Infinity) b.el.offsetHeight // laid out now, so that it counts
        if (performance.now() > end) break
    }
    return pane.el.children.length === pane.bands.length
}
/** Puts covers into a band until there are so many, or the time is over. Says whether it is done. */
const pour = (band, most, end) => {
    const list = band.row.books.slice(0, Math.min(ROW, most))
    if (band.asleep) { // it was there before: woken, and what has changed meanwhile
        band.asleep = false
        band.strip.classList.remove('asleep')
        for (const el of band.strip.querySelectorAll('[data-ware]')) paint(el)
    }
    for (let first = true; band.made < list.length; first = false) {
        if (!first && performance.now() > end) return false
        band.strip.append(cell(list[band.made++]))
        band.strip.offsetWidth // laid out now, so that it counts
    }
    return true
}
/** The bands on the screen now, or for a pane that is about to come. While the tab is hidden, none is. */
const inView = (pane, moved = 0) => pane.bands.filter(b => {
    const r = b.el.getBoundingClientRect()
    return r.height && r.bottom - moved > 0 && r.top - moved < innerHeight
})
/** All the rest, a few covers for each picture on the screen, those the reader is looking at first. */
const pourAll = async (pane, mine) => {
    await frame() // what has just changed is drawn first
    for (;;) {
        await frame()
        if (mine !== turn) return
        const open = b => b.asleep || b.made < Math.min(ROW, b.row.books.length)
        const next = inView(pane).find(open) ?? pane.bands.find(open)
        if (!next) return
        pour(next, ROW, performance.now() + SWITCH.slice)
    }
}

const resting = pane => pane.el.classList.contains('resting')
/** The pane that has gone takes no more part in anything until it is wanted again. */
const rest = pane => {
    pane.el.classList.remove('coming', 'ready', 'going')
    pane.el.classList.add('resting')
    pane.el.style.translate = ''
    for (const b of pane.bands) { b.asleep = true; b.strip.classList.add('asleep') }
}
/** Ends a fade that is still running, as when the next language is tapped. */
const settle = () => {
    if (!fading) return
    const { old, runs } = fading
    fading = null
    for (const a of runs) a.cancel()
    rest(old)
}
const mark = lang => { for (const c of front.chips.children) c.setAttribute('aria-checked', String(c.dataset.lang === lang)) }

/** Shows a language at once, with its covers coming a few at a time: at the start, and where nobody sees the change. */
const land = lang => {
    const mine = ++turn, pane = paneOf(lang)
    settle()
    mark(lang)
    for (const p of panes.values()) if (p !== pane && !resting(p)) rest(p)
    heads(pane)
    pane.el.classList.remove('coming', 'ready', 'resting')
    if (!pane.el.isConnected) front.out.append(pane.el)
    shown = pane
    pourAll(pane, mine)
}
/** Waits until the rows, which nobody sees yet, are drawn. A phone takes up to 150 ms for that the first time, and a fade that began before would
 *  jump over most of its way, because its time runs on. Nothing tells when it is done, but with a change in every picture the next one has to
 *  wait for it: so it is, once four in a row have come without a pause. */
const drawnFirst = async (el, next) => {
    const from = performance.now()
    let last = from, even = 0
    try {
        for (let n = 0; even < 4 && last - from < SWITCH.paint; n++) {
            el.style.opacity = n % 2 ? .002 : .003
            if (!await next()) return false
            const now = performance.now()
            even = now - last < SWITCH.pause ? even + 1 : 0
            last = now
        }
        return true
    } finally { el.style.opacity = '' }
}
/** The first Arabic letters make the browser look for a font that has them, which takes a while: better one by one than with the first covers.
 *  These are the fonts under a cover and on one that Recto draws. */
const letters = ['600 13px var(--ui)', '400 13px var(--ui)', '700 15px var(--serif)', '500 9px var(--serif)']
/** Goes over to another language while the reader looks on: the old rows stay until the first new ones are ready. The last tap counts. */
const turnTo = async lang => {
    const mine = ++turn, pane = paneOf(lang), old = shown
    settle()
    mark(lang)
    for (const p of panes.values()) if (p !== pane && p !== old && !resting(p)) rest(p)
    if (pane === old) return pourAll(pane, mine)
    const next = async () => { await frame(); return mine === turn }
    if (!await next()) return // the chip first
    // It is laid out unseen, a piece for each picture on the screen. A place further down is one that was left by way of Home; with a chip
    // the page stays where it is, because the chips are at its top
    pane.el.classList.add('coming')
    pane.el.classList.remove('resting')
    if (!pane.el.isConnected) front.out.append(pane.el)
    const moved = pane.place === null ? 0 : pane.place - root.scrollTop
    if (lang === 'ar') {
        await Promise.race([heritageReady(), sleep(SWITCH.wait)])
        while (letters.length) {
            const probe = h('i.probe', { style: { font: letters.shift() } }, 'كتاب من بغداد')
            front.out.append(probe)
            probe.offsetWidth
            probe.remove()
            if (!await next()) return
        }
    }
    for (let done = false; !done;) {
        if (!await next()) return
        done = heads(pane, performance.now() + SWITCH.slice)
    }
    if (!await next()) return
    const first = inView(pane, moved), across = Math.ceil(innerWidth / NARROW) + 1
    for (const b of first) for (let done = false; !done;) {
        done = pour(b, across, performance.now() + SWITCH.slice)
        if (!await next()) return
    }
    const covers = first.flatMap(b => [...b.strip.querySelectorAll('img')].slice(0, across))
    await Promise.race([Promise.all(covers.map(i => i.decode().catch(() => {}))), sleep(SWITCH.wait)])
    pane.el.classList.add('ready')
    if (!await drawnFirst(pane.el, next)) return
    front.out.style.minHeight = root.scrollTop ? `${root.scrollTop + root.clientHeight - front.out.offsetTop}px` : '' // or a language with few rows would move the page
    pane.el.classList.remove('coming', 'ready')
    old.el.classList.add('going')
    shown = pane
    if (moved) { root.scrollTop = pane.place; old.el.style.translate = `0 ${moved}px` }
    pane.place = root.scrollTop
    old.place = null
    const o = { duration: SWITCH.fade, easing: 'linear' }
    const runs = [move(old.el, [{ opacity: 1 }, { opacity: 0 }], o), move(pane.el, [{ opacity: 0 }, { opacity: 1 }], o)]
    fading = { old, runs }
    await runs[1].finished.catch(() => {})
    if (fading?.runs === runs) settle()
    if (mine === turn) { askAgain(); pourAll(pane, mine) }
}

/** Shows a whole row from its beginning, or the tab where the reader left it. */
const show = () => {
    front ??= build()
    for (const el of [...root.children]) if (!front.parts.includes(el)) el.remove()
    for (const el of front.parts) el.hidden = !!inside
    root.classList.toggle('inside', !!inside)
    if (inside) whole(inside)
    else if (shown?.lang !== chosen()) { land(chosen()); if (front.field.value) front.run() }
    else pourAll(shown, ++turn) // where it was interrupted
    app.edge(root)
    goTo(inside ? 0 : shown.place ?? 0)
}
const whole = async ({ lang, row }) => {
    const mine = ++turn, shelf = h('div.shelf.wares')
    settle()
    root.append(h('header', button('left', 'Back', () => { haptic(); discoverBack() }, 'round')),
        h('div.whole-head', h('h1', nameOf(lang, row)), h('p.quiet', row.alone ? `${row.books.length} books from thahabi.org. Tap one, and make an EPUB of it on the page that opens.` : `${row.books.length} free books from ${sources(row)}`),
            row.alone ? h('button.show-more', { type: 'button', onclick: () => howTo() }, 'How It Works') : null), shelf)
    for (let at = 0; at < row.books.length && mine === turn; await frame()) {
        const end = performance.now() + SWITCH.slice, some = []
        while (at < row.books.length && performance.now() < end) some.push(cell(row.books[at++]))
        shelf.append(...some)
    }
}
const build = () => {
    root = $('#discover')
    // where the reader is in a language. Only the rows count, not a whole row in their place
    root.addEventListener('scroll', () => { if (!inside && shown && !root.hidden) shown.place = root.scrollTop }, { passive: true })
    const input = h('input', { type: 'search', dir: 'auto', placeholder: 'Title or author', autocomplete: 'off', spellcheck: false, 'aria-label': 'Search free books' })
    const clear = h('button.clear', { type: 'button', hidden: true, 'aria-label': 'Clear', html: icon('clear'), onclick: () => { input.value = ''; run(); input.focus() } })
    const hits = h('div.hits'), out = h('div.results', hits)
    const chips = h('div.lang-chips', { role: 'radiogroup', 'aria-label': 'Language' }, free.languages.map(l => h('button', { type: 'button', role: 'radio', 'data-lang': l, onclick: () => {
        haptic()
        choose(l)
        turnTo(l)
    } }, LANGUAGES[l])))
    const run = () => {
        const q = input.value.trim()
        clear.hidden = !q
        root.classList.toggle('finding', !!q)
        if (!q) return fill(hits)
        const found = search(q, chosen())
        fill(hits, found.length ? h('div.rows', found.map(line)) : h('div.empty', iconEl('search'), h('h3', 'No results'), h('p', `No free book matches ${quote(q)}.`)))
    }
    input.addEventListener('input', run)
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur() })
    const parts = [h('header', h('h1', 'Discover'), h('div.acts', dotted(h('button.round.avatar', { type: 'button', onclick: accountSheet }, face()), 'Account'))),
        h('div.within', h('label.field', iconEl('search'), input, clear)), chips, out]
    root.append(...parts)
    heritageReady() // when a font comes, the whole page is laid out again: now there is little on it
    return { parts, field: input, chips, out, run }
}

/** Drawn once, and then only what has changed in it: the place in it stays. */
export const drawDiscover = () => {
    if (!front || !inside && shown?.lang !== chosen()) show()
    if (due !== null && !root.hidden) { root.scrollTop = due; due = null }
    wareChanged()
    askAgain()
}
/** One step back inside the tab, or to Home if a row was opened there. stay: its own button was pressed. */
export const discoverBack = stay => {
    if (!inside) return false
    const home = inside.home && !stay
    inside = null
    show()
    if (home) app.showTab('home')
    return true
}
