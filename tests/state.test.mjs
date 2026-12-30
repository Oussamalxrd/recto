// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// node --test tests/*.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { stamp, lookAt, write, merge, renewDevice, clearLog, ownLog, keepGoal, goalOn, dayOf } from '../web/js/sync/state.js'
import { arrange, reorder, inOrder } from '../web/js/order.js'
import { spineRight, fromRight } from '../web/js/direction.js'

let clock = 1.7e12
const wait = (ms = 1000) => clock += ms
const device = (id, books = {}) => {
    const db = { device: id, books, collections: [], goals: { daily: 5, yearly: 3, on: true }, log: {}, prefs: {} }
    const d = { db, look: lookAt(db),
        do(f) { f(db); const r = stamp(db, d.look, clock); d.look = r.look; return r.changed },
        file: () => JSON.parse(JSON.stringify(write(db, id, clock))),
        take(...from) { let r; for (const f of from) r = merge(db, f.file ? f.file() : f, clock); d.look = lookAt(db); return r } }
    return d
}
const book = (id, o = {}) => ({ id, title: 'T' + id, author: 'A', added: clock, opened: 0, progress: 0, size: 9, bookmarks: [], highlights: [], ...o })
const add = id => db => { db.books[id] = book(id) }
const at = (id, s, o) => db => Object.assign(db.books[id], { pos: { s, o, k: 3, key: 'layout' }, progress: s / 10, opened: clock })
const view = d => { const f = d.file(); delete f.device; delete f.name; delete f.log; return f }
const same = (...ds) => { for (const d of ds.slice(1)) assert.deepEqual(view(d), view(ds[0])) }
const meet = (...ds) => { for (let i = 0; i < 2; i++) { const files = ds.map(d => d.file()); ds.forEach((d, k) => d.take(...files.filter((_, j) => j !== k))) } }

test('a book added on one device appears on the other, waiting to be downloaded', () => {
    const a = device('a'), b = device('b')
    a.do(add('1')); wait()
    const r = b.take(a)
    assert.deepEqual(r.added, ['1'])
    assert.equal(b.db.books[1].cloud, true)
    same(a, b)
})
test('the later place wins, whichever side reads first', () => {
    const a = device('a'), b = device('b')
    a.do(add('1')); b.take(a); wait()
    a.do(at('1', 5, 100)); wait(); b.do(at('1', 2, 50))
    meet(a, b)
    assert.deepEqual([a.db.books[1].pos.s, b.db.books[1].pos.s], [2, 2])
    same(a, b)
})
test('the language a book is looked up in stays on its device, and a sync leaves it alone', () => {
    const a = device('a'), b = device('b')
    a.do(add('1')); meet(a, b); a.do(db => { db.books[1].lookUpIn = 'de' }); wait()
    b.do(at('1', 3, 5)); meet(a, b)
    assert.deepEqual([a.db.books[1].lookUpIn, a.db.books[1].pos.s, b.db.books[1].lookUpIn], ['de', 3, undefined])
})
test('which free book a book is: the same on every device, without a date, and a device that does not know it takes nothing away', () => {
    const a = device('a'), b = device('b')
    a.do(add('1')); a.do(add('2')); a.do(db => { db.books[1].free = 'pg1342'; db.books[2].free = '97086179+' })
    b.take(a)
    assert.deepEqual([b.db.books[1].free, b.db.books[2].free], ['pg1342', '97086179+'])
    same(a, b)
    wait(); b.do(at('1', 4, 0))
    const old = b.file()
    for (const x of Object.values(old.books)) delete x.free // as 1.3 and 1.4 write it
    a.take(old)
    assert.deepEqual([a.db.books[1].free, a.db.books[1].pos.s], ['pg1342', 4])
    const c = device('c')
    c.take(old); c.take(a)
    assert.equal(c.db.books[1].free, 'pg1342')
    meet(a, b, c)
    same(a, b, c)
})
test('the same place on another screen size is not a change', () => {
    const a = device('a'); a.do(add('1')); a.do(at('1', 5, 100)); wait()
    assert.equal(a.do(db => { db.books[1].pos = { s: 5, o: 100, k: 9, key: 'other' } }), false)
})
test('highlights made on both sides are all kept; a deleted one stays deleted', () => {
    const a = device('a'), b = device('b')
    a.do(add('1')); a.do(db => db.books[1].highlights.push({ id: 'h1', s: 1, a: 1, b: 9, color: 'yellow', t: clock })); b.take(a); wait()
    a.do(db => db.books[1].highlights.push({ id: 'h2', s: 1, a: 20, b: 29, color: 'blue', t: clock }))
    b.do(db => { db.books[1].highlights = []; db.books[1].bookmarks.push({ s: 1, o: 4, t: clock }) }); wait()
    meet(a, b)
    assert.deepEqual(a.db.books[1].highlights.map(h => h.id), ['h2'])
    assert.equal(a.db.books[1].bookmarks.length, 1)
    same(a, b)
})
test('a note changed after it was deleted elsewhere survives, changed before does not', () => {
    const a = device('a'), b = device('b')
    a.do(add('1')); a.do(db => db.books[1].highlights.push({ id: 'h', s: 1, a: 1, b: 9, color: 'yellow', t: clock })); b.take(a); wait()
    a.do(db => { db.books[1].highlights = [] }); wait()
    b.do(db => { db.books[1].highlights[0].note = 'mine' })
    meet(a, b)
    assert.equal(a.db.books[1].highlights[0].note, 'mine')
    wait(); b.do(db => { db.books[1].highlights[0].note = 'more' }); wait(); a.do(db => { db.books[1].highlights = [] })
    meet(a, b)
    assert.equal(b.db.books[1].highlights.length, 0)
    same(a, b)
})
test('a deleted book goes everywhere and does not come back; adding it again works', () => {
    const a = device('a'), b = device('b'), c = device('c')
    a.do(add('1')); b.take(a); c.take(a); wait()
    a.do(db => { delete db.books[1] })
    const r = b.take(a)
    assert.equal(r.removed[0].id, '1')
    b.take(c); a.take(c, b)
    assert.equal(a.db.books[1] ?? b.db.books[1], undefined)
    wait(); b.do(add('1')); meet(a, b, c)
    assert.ok(a.db.books[1] && c.db.books[1])
    same(a, b, c)
})
test('collections: names, members added on both sides, removals, deletion', () => {
    const a = device('a'), b = device('b'), id = 'c' + clock.toString(36)
    a.do(add('1')); a.do(add('2')); a.do(add('3'))
    a.do(db => db.collections.push({ id, name: 'X', books: ['1'] })); b.take(a); wait()
    a.do(db => { db.collections[0].books = ['2', '1'] }); wait()
    b.do(db => { db.collections[0].books = ['3']; db.collections[0].name = 'Y' })
    meet(a, b)
    assert.deepEqual([...a.db.collections[0].books].sort(), ['2', '3'])
    assert.equal(a.db.collections[0].name, 'Y')
    same(a, b)
    wait(); b.do(db => { db.collections = [] }); meet(a, b)
    assert.equal(a.db.collections.length, 0)
})
test('collections from before stamps existed', () => {
    const id = 'c' + clock.toString(36), a = device('a', { 1: book('1'), 2: book('2') }), b = device('b')
    a.db.collections.push({ id, name: 'Old', books: ['1', '2'] }); a.look = lookAt(a.db); b.take(a); wait()
    a.do(db => { db.collections[0].books = ['2'] }); meet(a, b)
    assert.deepEqual(b.db.collections[0].books, ['2'])
})
test('the order: new books in front, moved ones share the places on show', () => {
    const list = ['1', '2', '3', '4', '5'].map((id, i) => book(id, { added: i }))
    const ids = (order, fresh) => arrange(list, order, fresh).map(b => b.id).join('')
    assert.equal(ids(['3', '1', 'gone', '2'], (a, b) => b.added - a.added), '54312')
    assert.equal(ids(null), '12345')
    // on show are only 1, 2 and 5; 3, 4 and a book that is not here right now stay where they are
    assert.deepEqual(reorder(['1', '2', '3', '4', '5'], ['3', '1', 'away', '4', '2'], ['2', '5', '1']), ['2', '3', '5', 'away', '4', '1'])
})
test('an own order: the later one wins as a whole, for the library and for a collection', () => {
    const a = device('a'), b = device('b'), id = 'c' + clock.toString(36)
    for (const x of ['1', '2', '3']) a.do(add(x))
    a.do(db => db.collections.push({ id, name: 'X', books: ['1', '2', '3'] })); b.take(a); wait()
    assert.equal(a.do(db => { db.order = ['3', '1', '2'] }), true); wait()
    b.do(db => { db.order = ['2', '3', '1']; db.collections[0].order = ['3', '2', '1'] }); wait()
    a.do(db => { db.collections[0].books = ['2', '1', '3'] }) // no order of its own: nothing to win with
    meet(a, b)
    assert.deepEqual([a.db.order, a.db.collections[0].order], [['2', '3', '1'], ['3', '2', '1']])
    same(a, b)
    assert.equal(a.do(() => {}), false)
})
test('an own order survives a device on 1.3, which does not know it', () => {
    const a = device('a'), b = device('b'), id = 'c' + clock.toString(36)
    a.do(add('1')); a.do(add('2')); a.do(db => db.collections.push({ id, name: 'X', books: ['1', '2'], order: ['2', '1'] })); a.do(db => { db.order = ['2', '1'] })
    b.take(a); wait(); b.do(at('1', 4, 0))
    const old = b.file(); delete old.order; delete old.t.o; for (const c of old.collections) { delete c.order; delete c.ot }
    a.take(old)
    assert.deepEqual([a.db.order, a.db.collections[0].order], [['2', '1'], ['2', '1']])
})
test('the order of the collections: by age until it is set, the later one wins as a whole, new ones come last', () => {
    const a = device('a'), b = device('b'), names = d => inOrder(d.db).map(c => c.name).join('')
    const make = name => db => { wait(); db.collections.push({ id: 'c' + clock.toString(36), name, books: [] }) }
    for (const n of ['A', 'B', 'C']) a.do(make(n))
    b.take(a); wait()
    assert.deepEqual([names(a), names(b)], ['ABC', 'ABC'])
    assert.equal(JSON.stringify(a.file()).includes('lists'), false)
    const put = s => db => { db.lists = [...s].map(n => db.collections.find(c => c.name === n).id) }
    a.do(put('CAB')); wait(); b.do(put('BCA')); wait()
    a.do(make('D')); meet(a, b)
    assert.deepEqual([names(a), names(b)], ['BCAD', 'BCAD'])
    same(a, b)
    wait(); a.do(db => { db.collections = db.collections.filter(c => c.name !== 'C') }); wait(); b.do(put('DCBA')); meet(a, b)
    assert.deepEqual([names(a), names(b)], ['DBA', 'DBA'])
    same(a, b)
    // a device on 1.3 does not know the order and hands on none
    const old = b.file(); delete old.lists; delete old.t.c; wait(); a.take(old)
    assert.equal(names(a), 'DBA')
})
test('the side of the spine: guessed until the file was read, then the same on every device', () => {
    assert.deepEqual([{ lang: 'ar', title: 'x' }, { lang: 'en-GB', title: 'x' }, { title: '«تاريخ» 2' }, { title: 'שלום' }, { title: '1984' }, {}, { lang: 'arn', title: 'x' }, { lang: 'ar', title: 'تاريخ', rtl: false }, { lang: 'en', title: 'x', rtl: true }].map(spineRight),
        [true, false, true, true, false, false, false, false, true])
    assert.deepEqual(['ISO تعلم', '٢٠٢٤ سنة', '', undefined].map(fromRight), [false, true, false, false])
    const a = device('a'), b = device('b')
    a.do(add('1')); a.do(at('1', 5, 100)); b.take(a); wait()
    assert.equal(JSON.stringify(a.file()).includes('rtl'), false)
    assert.equal(a.do(db => { db.books[1].rtl = false }), false) // opened there: nothing the reader did, so no date
    wait(); b.do(at('1', 7, 10)); meet(a, b)
    assert.equal(b.db.books[1].rtl, false)
    assert.equal(b.db.books[1].pos.s, 7)
    same(a, b)
    const c = device('c'); c.take(a)
    assert.equal(c.db.books[1].rtl, false)
    const old = b.file(); delete old.books[1].rtl; a.take(old) // 1.3 hands it on without
    assert.equal(a.db.books[1].rtl, false)
})
test('books deleted on one device and moved on the other are gone; the new order holds for the rest', () => {
    const a = device('a'), b = device('b'), id = 'c' + clock.toString(36)
    for (const x of ['1', '2', '3', '4']) a.do(add(x))
    a.do(db => { db.order = ['1', '2', '3', '4']; db.collections.push({ id, name: 'X', books: ['1', '2', '3'], order: ['1', '2', '3'] }) }); b.take(a); wait()
    a.do(db => { for (const x of ['1', '3']) delete db.books[x]; db.collections[0].books = ['2'] }); wait()
    b.do(db => { db.order = ['3', '4', '1', '2']; db.collections[0].order = ['3', '2', '1'] })
    meet(a, b)
    for (const d of [a, b]) {
        assert.deepEqual(Object.keys(d.db.books).sort(), ['2', '4'])
        assert.deepEqual(arrange(Object.values(d.db.books), d.db.order).map(x => x.id), ['4', '2'])
        assert.deepEqual(d.db.collections[0].books.filter(x => d.db.books[x]), ['2'])
    }
    same(a, b)
})
test('a library from 1.3 says nothing new until its books are put in order', () => {
    const a = device('a'); a.do(add('1')); a.do(db => db.collections.push({ id: 'c1', name: 'X', books: ['1'] }))
    const text = JSON.stringify(a.file())
    assert.doesNotMatch(text, /order|"ot?":/)
    assert.equal(a.do(() => {}), false)
})
test('reading time adds up and is not counted twice', () => {
    const a = device('a'), b = device('b')
    a.do(db => { db.log['2026-12-25'] = 100 }); b.do(db => { db.log['2026-12-25'] = 50.4 })
    for (let i = 0; i < 4; i++) meet(a, b)
    assert.equal(Math.round(a.db.log['2026-12-25']), 150); assert.equal(Math.round(b.db.log['2026-12-25']), 150)
    b.do(db => { db.log['2026-12-25'] += 10 }); meet(a, b)
    assert.equal(Math.round(a.db.log['2026-12-25']), 160)
    renewDevice(b.db); assert.deepEqual(ownLog(b.db), {}); meet(a, b)
    assert.equal(Math.round(b.db.log['2026-12-25']), 160)
    wait(); a.do(db => clearLog(db, clock)); meet(a, b)
    assert.deepEqual([a.db.log, b.db.log], [{}, {}])
    b.do(db => { db.log['2026-12-26'] = 30 }); meet(a, b)
    assert.equal(a.db.log['2026-12-26'], 30)
})
/* the daily goal of each day; `days(n)` is a log of n days up to today, 6 minutes each */
const DAY = 86400e3
const ago = n => dayOf(new Date(clock - n * DAY))
const days = (n, from = 0) => Object.fromEntries(Array.from({ length: n }, (_, i) => [ago(i + from), 360]))
const goal = n => db => { db.goals.daily = n }
const streak = d => { let n = 0; for (let i = 0; ; i++) { const k = ago(i); if ((d.db.log[k] ?? 0) < (i ? goalOn(d.db, k) : d.db.goals.daily) * 60) { if (i) return n } else n++ } }
/** A library from 1.3, opened by this version. */
const upgraded = (id, log, daily = 5) => { const d = device(id); d.db.log = log; d.db.goals.daily = daily; keepGoal(d.db, daily, clock); d.look = lookAt(d.db); return d }
/** A device that stays on 1.3: it neither keeps nor sends the goal of each day. */
const old = (id, log = {}, daily = 5) => {
    const d = device(id), { do: act, file, take } = d
    d.db.log = log; d.db.goals.daily = daily; d.look = lookAt(d.db)
    d.do = f => { const r = act(f); delete d.db.aims; return r }
    d.file = () => { const f = file(); delete f.aims; return f }
    d.take = (...from) => { const r = take(...from.map(f => { const x = structuredClone(f.file ? f.file() : f); delete x.aims; return x })); delete d.db.aims; return r }
    return d
}
test('a higher goal takes today, not the thirty days before it', () => {
    const a = upgraded('a', days(30))
    assert.equal(streak(a), 30); wait()
    a.do(goal(17))
    assert.equal(streak(a), 29); assert.equal(goalOn(a.db, ago(1)), 5)
    wait(); a.do(goal(6)); assert.equal(streak(a), 30)
    wait(DAY); assert.equal(goalOn(a.db, ago(1)), 6); assert.equal(goalOn(a.db, ago(2)), 5)
})
test('a lower goal does not fill the days that were missed', () => {
    const a = upgraded('a', days(30), 10)
    assert.equal(streak(a), 0); wait()
    a.do(goal(5)); assert.equal(streak(a), 1)
    wait(DAY); a.do(db => { db.log[ago(0)] = 360 }); assert.equal(streak(a), 2)
})
test('two goals on one day: the last one counts for it', () => {
    const a = upgraded('a', days(9)); wait()
    a.do(goal(17)); wait(); a.do(goal(8)); wait()
    assert.deepEqual(Object.values(a.db.aims.days).map(x => x[0]), [8])
    wait(DAY); assert.equal(goalOn(a.db, ago(1)), 8); assert.equal(goalOn(a.db, ago(2)), 5)
})
test('a library without reading time gets its first goal with the first minutes', () => {
    const a = device('a'); a.do(add('1')); assert.equal(a.db.aims.first, null)
    a.do(db => { db.log[ago(0)] = 360 }); wait(DAY); a.do(goal(17))
    assert.equal(goalOn(a.db, ago(1)), 5)
})
test('goals changed on two devices: both agree about every day', () => {
    const a = upgraded('a', days(20)), b = device('b'); meet(a, b)
    assert.equal(streak(b), 20)
    wait(DAY); a.do(db => { db.log[ago(0)] = 360 }); a.do(goal(17)); wait(); b.do(goal(4)); meet(a, b); same(a, b)
    assert.deepEqual([a.db.goals.daily, streak(a), streak(b)], [4, 21, 21])
    wait(3 * DAY); b.do(goal(9)); wait(); a.do(db => { db.goals.yearly = 8 }); meet(a, b); same(a, b)
    for (const d of [a, b]) assert.deepEqual([d.db.goals.daily, goalOn(d.db, ago(0)), goalOn(d.db, ago(1)), goalOn(d.db, ago(9))], [4, 4, 4, 5])
})
test('a new device does not judge the old days by its own goal', () => {
    const a = upgraded('a', days(40), 6), b = device('b')
    b.do(goal(30)); wait(); b.do(db => { db.log[ago(0)] = 60 }); wait()
    meet(a, b); same(a, b)
    assert.equal(b.db.goals.daily, 30); assert.equal(goalOn(b.db, ago(5)), 6)
})
test('with 1.3 on the other device nothing is forgotten', () => {
    const a = upgraded('a', days(30)), b = old('b'); meet(a, b); wait()
    a.do(goal(17)); meet(a, b)
    assert.equal(b.db.goals.daily, 17); assert.equal(streak(a), 29)
    wait(2 * DAY); b.do(goal(12)); meet(a, b); wait(); b.do(add('1')); meet(a, b)
    assert.deepEqual([0, 1, 2, 3].map(n => goalOn(a.db, ago(n))), [12, 17, 17, 5])
    // and when 1.3 is updated later, it learns the days from the other device
    const c = upgraded('b', b.db.log, b.db.goals.daily); c.db.t = b.db.t; c.db.logs = b.db.logs; wait()
    meet(a, c)
    for (const d of [a, c]) assert.deepEqual([0, 1, 2, 3].map(n => goalOn(d.db, ago(n))), [12, 17, 17, 5])
    assert.deepEqual(c.db.aims, a.db.aims)
})
test('the days of a device on 1.3 keep the goal they were read with', () => {
    const a = device('a'), b = old('b', days(30)); a.do(goal(17)); wait()
    a.take(b)
    assert.equal(a.db.goals.daily, 17); assert.equal(streak(a), 29)
})
test('a clock that runs wrong does not freeze a place for ever', () => {
    const a = device('a'), b = device('b')
    a.do(add('1')); b.take(a)
    const now = clock; clock += 86400e3; a.do(at('1', 9, 0)); clock = now + 1000
    b.take(a); b.do(at('1', 3, 0)); meet(a, b)
    assert.equal(a.db.books[1].pos.s, 3)
    same(a, b)
})
test('three devices, thousands of random changes, any order: all agree', () => {
    let seed = 7
    const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff, (seed >>> 9) % n) // the low bits repeat themselves
    for (let round = 0; round < 400; round++) {
        const ds = ['a', 'b', 'c'].map(x => device(x))
        for (let step = 0; step < 60; step++) {
            wait(rnd(3) * 500)
            const d = ds[rnd(3)], ids = Object.keys(d.db.books), id = ids[rnd(ids.length || 1)], b = d.db.books[id]
            const k = rnd(17)
            if (k === 0 || !b) { const x = String(rnd(6)); d.do(db => db.books[x] || add(x)(db)) } // a known book keeps its record
            else if (k === 1) d.do(db => { delete db.books[id]; for (const c of db.collections) c.books = c.books.filter(x => x !== id) })
            else if (k < 4) d.do(at(id, rnd(9), rnd(500)))
            else if (k === 4) d.do(db => db.books[id].highlights.push({ id: 'h' + step + d.db.device, s: 1, a: rnd(99), b: 100, color: 'blue', t: clock }))
            else if (k === 5) d.do(db => db.books[id].highlights.splice(0, 1))
            else if (k === 6) d.do(db => { const h = db.books[id].highlights[0]; if (h) h.note = 'n' + step })
            else if (k === 7) d.do(db => { db.books[id].want = !db.books[id].want })
            else if (k === 8) d.do(db => db.collections.length < 2 && db.collections.push({ id: 'c' + (clock + step).toString(36), name: 'C' + step, books: [id] }))
            else if (k === 9) d.do(db => { const c = db.collections[0]; if (c) c.books = c.books.includes(id) ? c.books.filter(x => x !== id) : [id, ...c.books] })
            else if (k === 10) d.do(db => { if (rnd(3) === 0) db.collections.pop(); else db.goals.daily = 1 + rnd(9) })
            else if (k === 11) d.do(db => { const x = ago(rnd(5)); db.log[x] = (db.log[x] ?? 0) + 60 })
            else if (k === 12) d.do(db => { db.order = arrange(Object.values(db.books), db.order).map(b => b.id); db.order.unshift(db.order.splice(rnd(db.order.length), 1)[0]) })
            else if (k === 13) d.do(db => { const c = db.collections[0]; if (c) c.order = rnd(2) ? [...c.books] : [...c.books].reverse() })
            else if (k === 15) d.do(db => { for (const b of Object.values(db.books)) b.rtl = b.id.charCodeAt(0) % 2 === 1 })
            else if (k === 14) d.do(db => { db.lists = inOrder(db).map(c => c.id).reverse() })
            else d.take(ds[(ds.indexOf(d) + 1 + rnd(2)) % 3])
        }
        meet(...ds); meet(...ds)
        same(...ds)
        for (const d of ds) { const was = JSON.stringify(d.file()); d.take(...ds.filter(x => x !== d)); assert.equal(JSON.stringify(d.file()), was) }
    }
})
test('a finished date without a day, or without any date, arrives as it was set; 1.3 still sees a finished book', () => {
    const a = device('a'), b = device('b')
    for (const id of ['1', '2']) a.do(add(id))
    b.take(a); wait()
    const year = Date.UTC(2019, 6, 2, 12)
    a.do(db => { db.books[1].finished = 1; db.books[2].finished = year }); meet(a, b)
    assert.deepEqual([b.db.books[1].finished, b.db.books[2].finished], [1, year])
    same(a, b)
    // a device that knows nothing of this writes the same numbers back, and nothing changes
    const old = b.file(); old.device = 'c'
    a.take(old)
    assert.deepEqual([a.db.books[1].finished, a.db.books[2].finished], [1, year])
})
test('a new name reaches the other device with its way of sorting', () => {
    const a = device('a'), b = device('b')
    a.do(db => { db.books[1] = book('1', { title: 'The Old', sortTitle: 'Old, The' }) }); b.take(a); wait()
    a.do(db => { db.books[1].title = 'New'; db.books[1].sortTitle = '' }); meet(a, b)
    assert.deepEqual([b.db.books[1].title, b.db.books[1].sortTitle], ['New', ''])
    same(a, b)
})
