// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Getting a free book: it comes into the library, where it is like any other and syncs like any other. shelf.js says which there
// are, discover.js shows them. Each comes straight from its source's own server when the reader taps Get, fetched by Java
// (BookSource.java). Those servers let no other page read their files, so a browser only leads to the page of the book there.
// A work in several volumes is fetched in parts and becomes one book here. The books of thahabi.org are made on their pages by the reader: there
// Get leads to the window at once (Thahabi.java).
import { db, save, quietly } from './store.js'
import { LANGUAGES, CATALOGUE, SOURCES, linkOf, signOf, ownedIn, isFor } from './shelf.js'
import { addBook, addInbox } from './importer.js'
import { join } from './epub/join.js'
import { openLink } from './reader.js'
import { quote } from './direction.js'
import { native, haptic, dialog, toast } from './ui.js'

const shelves = !native || native.getFree ? Object.keys(LANGUAGES) : []
/** The key is the book's; `parts` its files, by the name they are asked for with: how much is here, and where it lies. */
const jobs = new Map()
const got = new Set() // since Recto started: they stay in their row, with a check
const taken = new Set() // files of the inbox
const checks = [] // who waits for the reader to pass a check, one after the other
let app = null, queue = Promise.resolve(), tell = () => {}

const WRONG = {
    offline: 'There is no connection right now.',
    cut: 'The download was cut off. Try again.',
    full: 'There isn’t enough storage on this device.',
    place: 'It can’t be stored on this device.',
}
const away = b => `${SOURCES[b.from].name} didn’t give out this book. You can look at its page instead.`

/** Whose file it is, by the name it is asked for with. A volume may be a book of its own in the list too. */
const waiting = name => [...jobs.values()].find(j => j.parts.has(name))?.book

let index = null
const own = b => {
    if (!index) {
        index = ownedIn(Object.values(db.books))
        queueMicrotask(() => { index = null }) // a row asks for each of its books at once, and then the library may change
    }
    return index(b)
}

export const free = {
    /** The languages there are books in: none in an app that can't fetch any. */
    languages: shelves,
    possible: shelves.length > 0,
    /** Whether there is anything to see of them: the reader can switch Discover off. What is on its way comes all the same. */
    get shown() { return free.possible && db.prefs.discover !== false },
    /** The rows on Home. */
    get on() { return free.shown && (db.prefs.freeBooks ?? true) },
    /** The book in the library. Sources make their files anew now and then, so the file itself says nothing. */
    own,
    /** How much of it is here, while it comes; otherwise undefined. */
    partOf(b) {
        const j = jobs.get(b.key)
        if (!j) return
        const all = [...j.parts.values()]
        return Math.min(.99, all.reduce((n, p) => n + (p.file ? 1 : p.part), 0) / all.length)
    },
    isNew: b => got.has(b.key),
    /** onchange(book): it comes, stops, or is there. */
    bind(a, onchange) { app = a; tell = onchange },

    get(b) {
        haptic()
        if (jobs.has(b.key) || free.own(b)) return
        if (!native) return lead(b)
        const j = begin(b)
        tell(b)
        for (const name of j.parts.keys()) native.getFree(name)
    },
    stop(b) {
        haptic()
        const j = jobs.get(b.key)
        if (!j || j.adding) return // too late: it is on its way into the library
        drop(b)
        tell(b)
    },
}

const begin = b => {
    const j = { book: b, parts: new Map(b.parts.map(name => [name, { part: 0 }])) }
    jobs.set(b.key, j)
    return j
}
/** In a browser: the page of the book at its source, where the reader downloads it as on any website. */
const lead = async b => {
    const { name } = SOURCES[b.from]
    const how = b.from === 'th' ? 'On its page there, tap تحميل PDF / EPUB, choose EPUB and tap إنشاء الملف. Then add the file to your Library.' : `A browser doesn’t let Recto fetch books from other websites. Download the EPUB${b.volumes ? 's of all volumes' : ''} on the page of ${name}, then add ${b.volumes ? 'them' : 'it'} to your Library.`
    if (await dialog({ title: `Get it from ${name}`, message: how,
        actions: [{ label: 'Cancel', cancel: true }, { label: 'Open Page', value: true }] })) globalThis.open(linkOf(b.key), '_blank', 'noopener')
}

/** Ends what is still on its way, and what lies there already. */
const drop = b => {
    const j = jobs.get(b.key)
    jobs.delete(b.key)
    for (const [name, p] of j?.parts ?? []) {
        native.stopFree(name)
        if (p.file) { native.tookFree(name); native.discard(p.file) }
    }
    if (checks[0] === b) next()
    else if (checks.includes(b)) checks.splice(checks.indexOf(b), 1)
}

/** add() answers { id }, or throws with a reason for the reader. */
const put = async (b, j, add) => {
    j.adding = true
    const { id } = await add()
    jobs.delete(b.key)
    if (db.books[id] && isFor(b, db.books[id].title)) quietly(() => { db.books[id].free = signOf(b) }) // also on one that was there before
    save()
    got.add(b.key)
    tell(b)
    if (app.showing || app.busy) return // everything is drawn again when the book closes
    app.refresh()
    toast(`Added ${quote(db.books[id]?.title ?? b.title)}`, 'done')
}
const fromInbox = async (b, j) => {
    const files = [...j.parts.entries()]
    try {
        await put(b, j, async () => {
            if (files.length === 1) {
                const { added, known, failed } = await addInbox([{ file: files[0][1].file, name: b.title + '.epub', ware: b }])
                if (failed.length) throw new Error(failed[0].why)
                return { id: added[0] ?? known[0] }
            }
            const volumes = await Promise.all(b.volumes.map(async ([n, name]) => {
                const r = await fetch('/inbox/' + j.parts.get(n).file)
                if (!r.ok) throw new Error('The file could not be read.')
                return { blob: await r.blob(), name }
            }))
            const r = await addBook(await join(volumes, b.title), '', undefined, b)
            for (const [, p] of files) native.discard(p.file)
            return r
        })
    } catch (e) {
        console.warn('free book', e)
        drop(b)
        tell(b)
        fail(b, e.message)
    } finally { for (const [name] of files) native.tookFree(name) }
}

const fail = async (b, why, page) => {
    if (app.showing || app.busy) return toast(`${quote(b.title)} couldn’t be downloaded`, 'cloudDown') // never a box over the page
    const go = await dialog({ title: 'This book can’t be downloaded', message: why, actions: page ? [{ label: 'OK', cancel: true }, { label: 'Open Page', value: true }] : [{ label: 'OK' }] })
    if (page && go) openLink(linkOf(b.key))
}

/* ---- a check at a source: the reader passes it in a window of its own (SourcePage.java), or the book doesn't come ---- */

const ask = b => {
    if (app.showing || app.busy || document.hidden && !checks.length) { drop(b); tell(b); return fail(b, away(b), true) } // never over the page of a book
    if (checks.includes(b)) return
    checks.push(b)
    if (checks.length === 1) open()
}
const open = () => {
    const b = checks[0], [name] = [...jobs.get(b.key)?.parts ?? []].find(([, p]) => p.check) ?? []
    if (name) native.askFree(name)
    else next()
}
const next = () => { checks.shift(); if (checks.length) open() }

/** What Android says: { n, part } on the way, { n, kind, file } at the end, { n, cover } for a picture (discover.js). n is the name of a file. */
export const tellFree = ({ n, part, kind, file }) => {
    const b = waiting(n), j = b && jobs.get(b.key), p = j?.parts.get(n)
    if (!p) { if (kind === 'done' && file) late(n, file); return }
    if (!kind) { p.part = part; return tell(b) }
    const asked = p.check
    p.check = kind === 'check'
    if (p.check) { p.part = 0; tell(b); return ask(b) }
    if (kind === 'done') {
        if (taken.has(file)) return
        taken.add(file)
        p.file = file
        tell(b)
        // other volumes may be waiting for the same check, which is passed now
        if (asked && checks[0] === b) open()
        if ([...j.parts.values()].every(x => x.file)) queue = queue.then(() => jobs.get(b.key) === j && fromInbox(b, j))
        return
    }
    drop(b)
    tell(b)
    if (kind !== 'cancelled') fail(b, kind === 'server' ? away(b) : WRONG[kind] ?? WRONG.place, kind === 'server')
}
/** Nobody waits for it any more. */
const late = (n, file) => { if (!taken.has(file)) { taken.add(file); native.tookFree(n); native.discard(file) } }

/** Goes on with what was on its way when the page was started anew, and takes in what came meanwhile. */
export const startFree = () => {
    if (!free.possible || !native) return
    const { coming = [], here = {} } = JSON.parse(native.freeBooks())
    const names = new Set([...coming, ...Object.keys(here)])
    for (const b of shelves.flatMap(l => CATALOGUE[l].flatMap(r => r.books))) if (b.parts.some(n => names.has(n)) && !b.parts.some(waiting)) {
        begin(b)
        tell(b)
        for (const name of b.parts) if (!names.has(name)) native.getFree(name)
    }
    for (const [n, file] of Object.entries(here)) tellFree({ n, kind: 'done', file })
}
/** Where a book is from, in words. */
export const sourceOf = b => SOURCES[b.from]
