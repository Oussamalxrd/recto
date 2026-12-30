// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What a device knows, when it changed, and how two devices' knowledge is combined.
//
// Every device writes one file of its own and reads the others', so nothing is ever
// overwritten. Each piece (a place, a highlight, a title …) carries the time it last
// changed; the later one wins. Deleting leaves a dated note, so an older copy on
// another device does not bring the thing back. Combining is the same in any order
// and any number of times.
//
// The app itself just changes the library. stamp() compares it with how it looked
// last time and dates whatever is different.

const J = JSON.stringify
const FAR = 400 * 86400e3 // deletion notes are dropped after this long

/** yyyy-mm-dd, on this device's clock. */
export const dayOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const newDevice = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('')

/* ---------------------------------- pieces -------------------------------- */

const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] != null && o[k] !== '').map(k => [k, o[k]]))
const PLACE = ['pos', 'progress'], STATUS = ['finished', 'want'], DETAILS = ['title', 'author', 'sortTitle', 'sortAuthor']
const place = b => ({ pos: b.pos ? { s: b.pos.s, o: b.pos.o ?? 0 } : null, progress: b.progress ?? 0 })
const status = b => ({ finished: b.finished || null, want: !!b.want })
const details = b => ({ title: b.title ?? '', author: b.author ?? '', sortTitle: b.sortTitle ?? '', sortAuthor: b.sortAuthor ?? '' })
export const spot = b => b.pos ? b.pos.s + ':' + (b.pos.o ?? 0) : '' // the page number of a place differs per screen
/** Another device's place has come for the open book, and what is on the screen is still the one from before. Writing that
 *  down would date the old place as the newest. seen: { was, here }, the book's spot when the reader last wrote or went to it,
 *  and the screen's then; null while the book is opening. here: the screen's now, another one once a page has been turned. */
export const overtaken = (b, seen, here) => !seen || spot(b) !== seen.was && here === seen.here
/** The last page a browser noted while it was closing, { pos, progress, opened }: it was read then, not now. */
export const noted = (b, last) => {
    if (last.opened <= Math.max(b.opened ?? 0, b.t?.p ?? 0)) return false
    const was = spot(b), { p, ...t } = times(b), { pos, progress, opened } = last
    Object.assign(b, pos && { pos, progress }, { opened })
    if (spot(b) !== was) b.t = { ...t, p: opened }
    return true
}
/** What a bookmark or highlight is known by. A bookmark without a date is known by its place. */
export const keyOf = m => m.id ?? 'b' + (m.t || m.s + ':' + (m.o ?? m.a))
const plain = ({ u, ...m }) => J(m, Object.keys(m).sort())

// records from before stamps existed get sensible dates
const times = b => ({
    x: b.t?.x ?? b.added ?? 0,
    p: b.t?.p ?? b.opened ?? 0,
    s: b.t?.s ?? (b.finished || (b.want ? b.added : 0) || 0),
    d: b.t?.d ?? 0,
})
const markTime = m => m.u ?? m.t ?? 0
const born = c => parseInt(c.id.slice(1), 36) || 0
const orderOf = o => J(o.order ?? null) // the reader's own order; the later one wins as a whole
const listsOf = o => J(o.lists ?? null) // and the order of the collections, likewise
const members = c => ({ ...Object.fromEntries(c.books.map(id => [id, born(c)])), ...c.m })

/* -------------------------------- daily goal ------------------------------ */

// A day counts with the goal that applied on it, so a new goal leaves the days before alone.
//   db.aims.first  [day, minutes, made]  the goal of all days before the first change
//   db.aims.days   { day: [minutes, set] }  the goal from this day on; where several reach a day, the one set last
// db.goals.daily stays the goal of today. Version 1.3 knows only that one.

const firstDay = log => Object.keys(log ?? {}).sort()[0]
const setLater = (a, b) => !a || b[1] > a[1] || (b[1] === a[1] && String(b[0]) > String(a[0]))
/** The goal so far holds for every day so far, unless more is known already. */
export const keepGoal = (db, n = db.goals.daily, now = Date.now()) => {
    const day = firstDay(db.log)
    db.aims ??= { first: null, days: {} }
    if (day) db.aims.first ??= [day, n, now]
}
/** The daily goal, in minutes, that applied on a day before today. */
export const goalOn = (db, day) => {
    let last = null
    for (const [from, a] of Object.entries(db.aims?.days ?? {})) if (from <= day && setLater(last, a)) last = a
    return last?.[0] ?? db.aims?.first?.[1] ?? db.goals.daily
}
const mergeAims = (db, r, now) => {
    const { aims } = db
    // a device on 1.3 has only its goal of now; that says something about days nobody else knows
    const seen = firstDay(r.log), theirs = r.aims ? r.aims.first : seen && [seen, r.goals?.daily ?? db.goals.daily, now]
    const mine = aims.first
    // the longest record knows best; for the same one, whoever wrote the goal down first
    if (theirs && (!mine || theirs[0] < mine[0] || (r.aims && theirs[0] === mine[0]
        && (theirs[2] < mine[2] || (theirs[2] === mine[2] && theirs[1] < mine[1]))))) aims.first = [...theirs]
    for (const [day, a] of Object.entries(r.aims?.days ?? {})) if (setLater(aims.days[day], a)) aims.days[day] = [...a]
}
/** The goal of now may come from a device that keeps no record of it. */
const noteGoal = db => {
    const { days, first } = db.aims, t = db.t?.g ?? 0
    const last = Object.values(days).reduce((a, b) => setLater(a, b) ? b : a, null)
    if (t && (last || first) && (last ?? [first[1]])[0] !== db.goals.daily) days[dayOf(new Date(t))] = [db.goals.daily, t]
}

/* --------------------------------- stamping ------------------------------- */

const lookAt = db => ({
    books: new Map(Object.values(db.books).map(b => [b.id, {
        p: spot(b), s: J(status(b)), d: J(details(b)), x: times(b).x,
        marks: new Map([...b.bookmarks ?? [], ...b.highlights ?? []].map(m => [keyOf(m), { text: plain(m), t: markTime(m) }])),
    }])),
    collections: new Map(db.collections.map(c => [c.id, { name: c.name, t: c.t ?? born(c), books: new Set(c.books), order: orderOf(c) }])),
    goals: J(db.goals), order: orderOf(db), lists: listsOf(db),
})
export { lookAt }

/** Dates everything that differs from `before`; returns how it looks now and whether anything did. */
export const stamp = (db, before, now = Date.now()) => {
    const after = lookAt(db)
    let changed = false
    // always later than what it replaces, even if another device's clock runs ahead
    const at = (...old) => { changed = true; return Math.max(now, ...old.map(t => (t ?? 0) + 1)) }
    db.gone ??= {}
    const { daily } = JSON.parse(before.goals)
    keepGoal(db, daily, now)
    for (const [id, n] of after.books) {
        const b = db.books[id], o = before.books.get(id)
        if (!o) { b.t = { ...times(b), x: at(db.gone[id], b.t?.x) }; continue }
        for (const k of ['p', 's', 'd']) if (n[k] !== o[k]) b.t = { ...times(b), ...b.t, [k]: at(times(b)[k]) }
        for (const [k, { text }] of n.marks) if (o.marks.get(k)?.text !== text) {
            const m = [...b.bookmarks ?? [], ...b.highlights ?? []].find(m => keyOf(m) === k)
            m.u = at(b.gone?.[k], markTime(m))
        }
        for (const [k, m] of o.marks) if (!n.marks.has(k)) (b.gone ??= {})[k] = at(m.t)
    }
    for (const [id, o] of before.books) if (!after.books.has(id)) db.gone[id] = at(db.gone[id], o.x)
    for (const c of db.collections) {
        const o = before.collections.get(c.id)
        if (c.order && orderOf(c) !== o?.order) c.ot = at(c.ot)
        if (!o) { c.t = at(db.gone[c.id]); c.m = Object.fromEntries(c.books.map(id => [id, c.t])); continue }
        if (c.name !== o.name) c.t = at(c.t ?? born(c))
        const has = new Set(c.books)
        for (const id of has) if (!o.books.has(id)) (c.m = members(c))[id] = at(Math.abs(c.m[id] ?? 0))
        for (const id of o.books) if (!has.has(id)) { c.m = { [id]: born(c), ...members(c) }; c.m[id] = -at(Math.abs(c.m[id])) }
    }
    for (const [id, o] of before.collections) if (!after.collections.has(id)) db.gone[id] = at(db.gone[id], o.t)
    if (after.goals !== before.goals) {
        (db.t ??= {}).g = at(db.t.g)
        if (db.goals.daily !== daily) db.aims.days[dayOf(new Date(now))] = [db.goals.daily, db.t.g]
    }
    if (db.order && after.order !== before.order) (db.t ??= {}).o = at(db.t.o)
    if (db.lists && after.lists !== before.lists) (db.t ??= {}).c = at(db.t.c)
    return { look: after, changed }
}

/* ------------------------------- reading time ----------------------------- */

// db.log is what the app shows: this device's time plus everybody else's (db.logs).
const others = (db, day) => { let n = 0; for (const l of Object.values(db.logs ?? {})) n += l[day] ?? 0; return n }
export const ownLog = db => {
    const out = {}
    for (const day of Object.keys(db.log).sort()) {
        const n = Math.round(db.log[day] - others(db, day))
        if (n > 0) out[day] = n
    }
    return out
}
const total = (db, own) => {
    db.log = {}
    for (const l of [own, ...Object.values(db.logs)]) for (const [d, n] of Object.entries(l)) db.log[d] = (db.log[d] ?? 0) + n
}
export const clearLog = (db, now = Date.now()) => { db.log = {}; db.logs = {}; db.epoch = Math.max(now, (db.epoch ?? 0) + 1) }

/** A fresh identity. The time read so far stays with the old one, whose file keeps counting. */
export const renewDevice = db => {
    const own = ownLog(db)
    if (db.device) (db.logs ??= {})[db.device] = own
    db.device = newDevice()
}

/* ---------------------------------- file ---------------------------------- */

const KEEP = ['id', 'lang', 'series', 'translator', 'added', 'opened', 'size', 'w', 'h', 'color', 'rtl', 'free']
const byKey = (a, b) => keyOf(a) < keyOf(b) ? -1 : 1
const sorted = o => Object.fromEntries(Object.entries(o ?? {}).sort(([a], [b]) => a < b ? -1 : 1))
const recent = (o, now) => sorted(Object.fromEntries(Object.entries(o ?? {}).filter(([, t]) => t > now - FAR)))

/** This device's file. The same knowledge always gives the same text. */
export const write = (db, name, now = Date.now()) => ({
    v: 1, device: db.device, name, epoch: db.epoch ?? 0, log: ownLog(db),
    goals: db.goals, t: { g: db.t?.g ?? 0, o: db.t?.o, c: db.t?.c }, order: db.order ?? undefined, lists: db.lists ?? undefined, gone: recent(db.gone, now),
    aims: db.aims && { first: db.aims.first, days: sorted(db.aims.days) },
    collections: [...db.collections].sort((a, b) => a.id < b.id ? -1 : 1)
        .map(c => ({ id: c.id, name: c.name, t: c.t ?? born(c), m: sorted(members(c)), order: c.order, ot: c.ot })),
    books: Object.fromEntries(Object.keys(db.books).sort().map(id => {
        const b = db.books[id]
        return [id, {
            ...pick(b, KEEP), ...b.drawn && { drawn: true }, ...details(b), ...place(b), ...status(b), t: times(b), f: b.f,
            bookmarks: [...b.bookmarks ?? []].sort(byKey), highlights: [...b.highlights ?? []].sort(byKey), gone: recent(b.gone, now),
        }]
    })),
})

/* --------------------------------- combining ------------------------------ */

// later wins; at the very same moment both sides must still choose alike
const later = (t0, v0, t1, v1) => t1 > t0 || (t1 === t0 && v1 > v0)

const mergeMarks = (b, r) => {
    let changed = false
    b.gone ??= {}
    for (const [k, t] of Object.entries(r.gone ?? {})) if (t > (b.gone[k] ?? 0)) b.gone[k] = t
    for (const list of ['bookmarks', 'highlights']) {
        const mine = new Map((b[list] ?? []).map(m => [keyOf(m), m]))
        for (const m of r[list] ?? []) {
            const k = keyOf(m), have = mine.get(k)
            if (!have || later(markTime(have), plain(have), markTime(m), plain(m))) { mine.set(k, structuredClone(m)); changed = true }
        }
        for (const [k, m] of mine) if (b.gone[k] >= markTime(m)) { // one without a date is only gone if somebody has deleted it
            mine.delete(k); changed = true }
        b[list] = [...mine.values()]
    }
    return changed
}

/** Takes another device's file into the library. Says what is different afterwards. */
export const merge = (db, r, now = Date.now()) => {
    const out = { added: [], removed: [], places: [], marks: [], shelf: false }
    if (r?.v !== 1 || !r.device || !r.books) throw new Error('not a Recto file')
    db.gone ??= {}
    db.logs ??= {}
    keepGoal(db, db.goals.daily, now)
    for (const [id, t] of Object.entries(r.gone ?? {})) if (t > (db.gone[id] ?? 0)) db.gone[id] = t

    for (const id of new Set([...Object.keys(r.books), ...Object.keys(r.gone ?? {})])) {
        const b = db.books[id], o = r.books[id]
        if (!b && !o) continue
        const alive = Math.max(b ? times(b).x : 0, o ? times(o).x : 0)
        if ((db.gone[id] ?? 0) >= alive) {
            if (b) { delete db.books[id]; out.removed.push(b); out.shelf = true }
            continue
        }
        if (!o) continue
        if (!b) {
            db.books[id] = { ...structuredClone(o), cover: 0, cloud: true }
            out.added.push(id)
            out.shelf = true
            continue
        }
        const tb = times(b), to = times(o), t = { ...tb, x: alive }
        if (later(tb.p, J(place(b)), to.p, J(place(o))) && spot(o)) {
            if (spot(o) !== spot(b)) { Object.assign(b, structuredClone(pick(o, PLACE))); out.places.push(id) }
            t.p = to.p
            out.shelf = true
        }
        if (later(tb.s, J(status(b)), to.s, J(status(o)))) { Object.assign(b, status(o)); t.s = to.s; out.shelf = true }
        if (later(tb.d, J(details(b)), to.d, J(details(o)))) { Object.assign(b, details(o)); t.d = to.d; out.shelf = true }
        if ((o.opened ?? 0) > (b.opened ?? 0)) { b.opened = o.opened; out.shelf = true }
        b.added = Math.min(b.added || o.added, o.added || b.added)
        if (b.rtl == null && o.rtl != null) { b.rtl = o.rtl; out.shelf = true } // read from the same file, so never two answers
        if (o.free && !(b.free >= o.free)) { b.free = o.free; out.shelf = true } // which free book it is: no date, and of two the same one everywhere
        if (o.f && (!b.f || later(b.f.u, J(b.f), o.f.u, J(o.f)))) b.f = { ...o.f }
        if (mergeMarks(b, o)) out.marks.push(id)
        b.t = t
    }

    for (const o of r.collections ?? []) {
        let c = db.collections.find(c => c.id === o.id)
        if ((db.gone[o.id] ?? 0) >= Math.max(o.t, c ? c.t ?? born(c) : 0)) continue
        if (!c) db.collections.push(c = { id: o.id, name: o.name, t: o.t, m: {}, books: [] })
        else if (later(c.t ?? born(c), c.name, o.t, o.name)) { c.name = o.name; c.t = o.t; out.shelf = true }
        if (o.order && later(c.ot ?? 0, orderOf(c), o.ot ?? 0, orderOf(o))) { c.order = [...o.order]; c.ot = o.ot; out.shelf = true }
        const m = members(c)
        for (const [id, t] of Object.entries(o.m ?? {})) if (Math.abs(t) > Math.abs(m[id] ?? 0) || (t === -(m[id] ?? 0) && t > 0)) m[id] = t
        c.m = m
        const inside = new Set(Object.keys(m).filter(id => m[id] > 0))
        if (inside.size !== c.books.length || c.books.some(id => !inside.has(id))) {
            c.books = [...[...inside].filter(id => !c.books.includes(id)).sort((a, b) => m[b] - m[a]), ...c.books.filter(id => inside.has(id))]
            out.shelf = true
        }
    }
    const kept = db.collections.filter(c => !((db.gone[c.id] ?? 0) >= (c.t ?? born(c))))
    if (kept.length !== db.collections.length) { db.collections = kept; out.shelf = true }

    if (later(db.t?.g ?? 0, J(db.goals), r.t?.g ?? 0, J(r.goals)) && r.goals && r.t?.g) {
        Object.assign(db.goals, r.goals)
        ;(db.t ??= {}).g = r.t.g
        out.shelf = true
    }

    if (r.order && later(db.t?.o ?? 0, orderOf(db), r.t?.o ?? 0, orderOf(r))) {
        db.order = [...r.order]
        ;(db.t ??= {}).o = r.t.o
        out.shelf = true
    }
    if (r.lists && later(db.t?.c ?? 0, listsOf(db), r.t?.c ?? 0, listsOf(r))) {
        db.lists = [...r.lists]
        ;(db.t ??= {}).c = r.t.c
        out.shelf = true
    }

    // reading time: clearing it on one device clears it on all
    let own = ownLog(db)
    const e = r.epoch ?? 0, mine = db.epoch ?? 0
    if (e > mine) { own = {}; db.logs = {}; db.epoch = e }
    db.logs[r.device] = e >= mine ? r.log ?? {} : {}
    const before = J(sorted(db.log))
    total(db, own)
    const aims = J(db.aims)
    mergeAims(db, e >= mine ? r : { ...r, log: {} }, now)
    noteGoal(db)
    if (J(sorted(db.log)) !== before || J(db.aims) !== aims) out.shelf = true
    return out
}
