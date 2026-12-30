// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The Home tab: books to go on with, books to read next, and the reading goals.
import { db, save, books, today } from './store.js'
import { many, todays, clock, spoken, arc, dash, glow, tick, partOf, turn, goalPage, redrawGoal, covered } from './goal.js'
import { full, streak, streakPage } from './streak.js'
import { updateCard, dotted } from './update.js'
import { syncCard, accountSheet } from './account.js'
import { face } from './picture.js'
import { yearOf } from './finished.js'
import { hues } from './colour.js'
import { spineRight } from './direction.js'
import { freeRows } from './discover.js'
import { coverEl, openable, dots, meta, cloud, percent, reading, previous, byRecent, emptyShelf, openCollection } from './library.js'
import { $, h, fill, icon, iconEl, native, haptic, popover, wheel, calm, glide, anyOpen } from './ui.js'

/** The moment the goal is reached, in milliseconds. Change it here. */
export const CHEER = {
    arc: 900,       // the arc glides to its end; everything below starts when it arrives
    glow: 900,      // it glows once
    check: 400,     // the round mark fades in and grows from 92 %
    penAfter: 150,  // the check starts this much after its mark …
    pen: 400,       // … and draws itself
    textAfter: 250, // then the minutes
    text: 400,
    day: 400,       // today fills in the week
    link: 300,      // then the line from yesterday grows
    calm: 200,      // with "reduce motion": one plain fade
}
const GLIDE = 500 // from the ring down to the goals
/** The goal page. */
export const PAGE = {
    rise: 500,          // slides up …
    fade: 220,          // … while its content fades in
    from: .6,           // the round mark grows from this size …
    over: 1.035,        // … a little over its own, and settles
    short: [120, 280],  // the short stroke of the check, from the tap on
    long: [330, 550],   // the long one; then one light vibration
    fall: 270,          // slides down
    count: 500,         // the number on the streak page counts up
}
/** The box with the wheel. */
const BOX = {
    open: 250,
    close: 150,
}
/** What a new goal changes, on Home and on the goal page. */
export const TURN = {
    fade: 250,          // the check mark fades into the arc, or the other way round
    roll: 320,          // meanwhile the digits roll into place
    glide: 500,         // the arc glides to its new end
}

let app
export const bindHome = a => { app = a }

const reached = () => todays().done

/* --------------------------------- shelves ------------------------------- */

const ARC = 'M10.83 34.17A16.5 16.5 0 1 1 34.17 34.17'
const ring = () => {
    const { min: n, part: p } = todays()
    return h('button.round.ring', { type: 'button', 'aria-label': `Reading goal: ${n} of ${many(db.goals.daily, 'minute')}`, onclick: showGoals,
        html: `<svg viewBox="0 0 45 45"><path d="${ARC}"/>${p >= .5 ? `<path class="p" pathLength="100" stroke-dasharray="${p.toFixed(1)} 200" d="${ARC}"/>` : ''}</svg>`
            + `<b${n > 99 ? ' class="long"' : ''}>${n}</b><small>${db.goals.daily}</small>` })
}

const heading = (title, sub, onmore) => h(onmore ? 'button.sec-head' : 'div.sec-head', onmore ? { type: 'button', onclick: onmore } : {},
    h('h2', title, onmore ? iconEl('right') : null), sub ? h('p', sub) : null)
const card = (b, cls) => {
    const c = h('div.go-card' + cls, { style: { '--c': b.color ?? '#555' } }, openable(b),
        h('button.info', { type: 'button', onclick: () => app.openBook(b.id, $('.cover', c)) },
            h('b', { dir: 'auto' }, b.title), b.author ? h('span', { dir: 'auto' }, b.author) : null,
            h('small', `Book • ${b.finished ? 'Finished' : b.opened ? percent(b) : 'New'}`)), cloud(b), dots(b))
    return c
}
const band = (row, head, list, make) => list.length ? h('section.band', head, h('div.strip-row', { 'data-row': row }, list.slice(0, 14).map(make))) : null

export const drawHome = () => {
    const root = $('#home')
    const all = books(), now = reading().slice(0, 3)
    const fresh = now.length ? [] : all.filter(b => !b.opened).sort((a, b) => b.added - a.added).slice(0, 3)
    const goals = db.goals.on && all.length, [days, ofYear] = goals ? goalSections(now[0] ?? fresh[0]) : []
    const at = new Map([...root.querySelectorAll('.strip-row')].map(r => [r.dataset.row, r.scrollLeft]))
    fill(root,
        h('section.band',
            h('header', h('h1', 'Home'), h('div.acts', goals ? ring() : null,
                dotted(h('button.round.avatar', { type: 'button', onclick: accountSheet }, face()), 'Account'))),
            h('div.notices', native ? updateCard() : null, syncCard()),
            all.length ? null : emptyShelf('Start with a book', 'Add an EPUB from this device and it will be waiting here, at the page you left.'),
            now.length || fresh.length ? [heading(now.length ? 'Continue' : 'Start Reading'),
                h('div.strip-row', { 'data-row': 'now' }, (now.length ? now : fresh).map(b => card(b, '')))] : null),
        band('want', heading('Want to Read', 'Books you would like to read next.', () => openCollection('want')), all.filter(b => b.want).sort(byRecent),
            b => h('div.cell', openable(b), meta(b))),
        band('previous', heading('Previous', null, () => openCollection('previous')), previous(), b => card(b, '.plain')),
        days, freeRows(), ofYear)
    for (const r of root.querySelectorAll('.strip-row')) r.scrollLeft = at.get(r.dataset.row) ?? 0
    redrawGoal()
    app.edge(root)
    drawnOn = today()
}
let drawnOn = ''
/** The minutes of yesterday are not today's. */
export const newDay = () => drawnOn !== '' && drawnOn !== today()

/* ------------------------------ reading goals ---------------------------- */

/** 0 for Sunday … 6 for Saturday, as in the device's region. */
const firstDay = () => {
    if (native?.firstDay) return native.firstDay()
    try {
        const l = new Intl.Locale(navigator.language)
        return (l.getWeekInfo?.() ?? l.weekInfo).firstDay % 7
    } catch { return 1 }
}
const week = () => {
    const now = today(), { done, part } = todays()
    const start = new Date()
    start.setDate(start.getDate() - (start.getDay() - firstDay() + 7) % 7)
    let before = false
    return h('div.week', Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start)
        d.setDate(start.getDate() + i)
        const day = today(d), hit = full(day), joined = hit && before
        before = hit
        return h('i' + (hit ? '.full' : day < now ? '.past' : '') + (joined ? '.joined' : '') + (day === now ? '.now' : ''),
            { role: 'img', 'aria-label': `${d.toLocaleDateString(undefined, { weekday: 'long' })}${hit ? ', goal reached' : ''}`,
                // today fills up along its outline
                html: day === now && !done && part > 0 ? `<svg aria-hidden="true"><circle pathLength="100" stroke-dasharray="${dash(part)}"/></svg>` : '' },
            d.toLocaleDateString(undefined, { weekday: 'narrow' }))
    }))
}

const adjust = (anchor, title, unit, say, max, value, done, foot) => {
    haptic()
    const dial = wheel({ max, value: Math.min(max, value), label: title, say, onrest: v => { done(v); save(); drawHome() } })
    popover({ anchor, label: title, cls: 'dial', times: BOX, body: [h('h3', title), h('p', unit), dial, foot], onclose: () => dial.stop() })
    dial.focus({ preventScroll: true })
}
export const adjustDay = anchor => adjust(anchor, 'Daily Goal', 'min/day', n => `${many(n, 'minute')} a day`, 1440, db.goals.daily, v => {
    db.goals.daily = v
    db.cheered = reached() ? today() : null // reached by moving the goal is no moment to celebrate; the next time is
}, hues())
const adjustYear = e => adjust(e.currentTarget, 'Yearly Goal', 'books/year', n => `${many(n, 'book')} a year`, 200, db.goals.yearly, v => { db.goals.yearly = v })
const more = (cls, onclick, ...text) => h('button.' + cls, { type: 'button', onclick }, h('span', text), iconEl('right'))

let year = null // the one on show; null is this year
let shown = { key: '', els: [], day: '' }
/** Kept as they are while nothing in them changed, so a sync doesn't cut the animation short. */
const goalSections = next => {
    const last = db.books[db.current], cur = last && !last.finished ? last : next
    const { now, best } = streak()
    const key = JSON.stringify([today(), Math.floor(db.log[today()] ?? 0), db.goals, db.aims, cur?.id, cur?.title, cur?.opened > 0, now, best, year, firstDay(),
        books().filter(b => b.finished).map(b => [b.id, b.finished, b.cover, b.title, spineRight(b)])])
    if (key === shown.key) return shown.els
    const state = todays(), { done } = state
    const gauge = h('div.gauge' + (done ? '.done' : ''),
        h('button.today', { type: 'button', 'aria-label': `Today’s reading: ${spoken(state)}`, onclick: goalPage, html: arc(state.part) + (done ? glow : '') },
            h('div', h('b', 'Today’s Reading'), done ? [tick(), h('span.mins', many(state.min, 'minute'))]
                : [h('strong', clock(state)), h('span', `of your ${state.goal}-minute goal`, iconEl('right'))])),
        done ? h('button.adjust', { type: 'button', onclick: e => adjustDay(e.currentTarget) }, 'Adjust Goal', iconEl('right')) : null)
    const days = h('section.goals', h('div.block', h('h2', 'Reading Goals'), h('p.sub', 'Read every day, see your stats grow, and finish more books.'), gauge,
        cur ? h('button.keep', { type: 'button', onclick: () => app.openBook(cur.id) }, h('span', cur.opened ? 'Keep Reading' : 'Start Reading'), h('small', { dir: 'auto' }, cur.title)) : null,
        week(),
        more('line', streakPage, ...now > 1 ? ['Extend your ', h('b', `${now}-day`), ' streak.'] : ['Start a new streak.']),
        best ? h('p.sub', `Your record is ${many(best, 'day')}.`) : null))
    const ofYear = h('section.year')
    paintYear(ofYear)
    const old = shown, waiting = done && db.cheered !== today()
    if (old.day === today() && old.state.goal !== state.goal && !waiting && !covered()) {
        const out = $('.today > div:last-child', old.gauge), from = old.state.done ? 100 : partOf($('.p', old.gauge))
        out.inert = true
        const into = [...gauge.querySelectorAll('.today > div, .adjust')]
        $('.today', gauge).append(out)
        turn(old.state, state, { path: $('.p', gauge), from, out: [out], into })
    }
    shown = { key, els: [days, ofYear], day: today(), state, gauge }
    watch(days, waiting)
    return shown.els
}

const paintYear = root => {
    const at = yearOf
    const all = books().filter(at), present = new Date().getFullYear()
    const y = year ?? present, goal = db.goals.yearly
    const read = all.filter(b => at(b) === y).sort((a, b) => a.finished - b.finished)
    // a big goal shows a few rows of places, not all of them
    const slots = y < present ? read.length : Math.max(read.length, Math.min(goal, Math.max(12, Math.ceil((read.length + 1) / 3) * 3)))
    const go = (to, name, label) => h('button.turn' + (to < y ? '' : '.next'), { type: 'button', 'aria-label': label, html: icon(name), onclick: () => {
        haptic()
        year = to === present ? null : to
        paintYear(root)
    } })
    fill(root, h('div.block',
        h('div.year-head', all.some(b => at(b) < y) ? go(y - 1, 'arrowLeft', 'Earlier year') : null, h('h3', y === present ? 'Books Read This Year' : `Books Read in ${y}`),
            y < present ? go(y + 1, 'arrowRight', 'Later year') : null),
        h('div.slots', Array.from({ length: slots }, (_, i) => read[i] ? h('div.read', openable(read[i]), iconEl('check')) : h('div.slot', String(i + 1)))),
        y < present ? h('p.sub', read.length ? many(read.length, 'book') : 'No finished books')
            : [read.length >= goal ? more('line', adjustYear, h('b', 'You reached your goal')) : more('line', adjustYear, h('b', many(goal - read.length, 'more book')), ' to reach your goal'),
                h('p.sub', read.length >= goal ? `${many(read.length, 'book')} this year` : 'Keep reading!')]))
}

/* ------------------------------- the moment ------------------------------ */

// While .waiting, the section looks as it did just before the goal was reached.
let eye = null, timer = 0
const watch = (el, waiting) => {
    eye?.disconnect()
    clearTimeout(timer)
    eye = null
    if (!waiting) return
    el.classList.add('waiting')
    // seen for a moment, with no book or sheet in front: scrolling past is not looking
    const look = () => { timer = setTimeout(() => $('#flight').hidden && !anyOpen() && !document.hidden ? cheer(el) : look(), 200) }
    eye = new IntersectionObserver(([e]) => {
        clearTimeout(timer)
        if (e.isIntersecting) look()
    }, { root: $('#home'), rootMargin: '0px 0px -80px', threshold: .9 })
    eye.observe($('.gauge', el))
}

const cheer = el => {
    if (!el.classList.contains('waiting')) return
    eye?.disconnect()
    clearTimeout(timer)
    el.classList.remove('waiting')
    db.cheered = today()
    save()
    const run = (sel, frames, duration, delay = 0, easing = 'ease-out') => $(sel, el)?.animate(frames, { duration, delay, easing, fill: 'backwards' })
    const fade = [{ opacity: 0 }, { opacity: 1 }]
    if (calm.matches) return ['svg .p', '.tick', '.mins', '.now'].forEach(s => run(s, fade, CHEER.calm))
    const t = CHEER.arc
    run('svg .p', [{ strokeDashoffset: 100, opacity: 0 }, { opacity: 1, offset: .04 }, { strokeDashoffset: 0, opacity: 1 }], t, 0, 'cubic-bezier(.25,.6,.25,1)')
    run('.glow', [{ opacity: 0 }, { opacity: .85, offset: .35, easing: 'ease-in-out' }, { opacity: 0 }], CHEER.glow, t - 60)
    run('.tick', [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], CHEER.check, t, 'cubic-bezier(.2,.7,.3,1)')
    run('.tick path', [{ strokeDashoffset: 100, opacity: 0 }, { opacity: 1, offset: .02 }, { strokeDashoffset: 0, opacity: 1 }], CHEER.pen, t + CHEER.penAfter, 'cubic-bezier(.4,.1,.3,1)')
    run('.mins', fade, CHEER.text, t + CHEER.textAfter)
    run('.now', [{ offset: 0, background: 'transparent', color: 'var(--ink)', boxShadow: 'inset 0 0 0 2px var(--day-line)' }], CHEER.day, t + CHEER.textAfter)
    $('.now.joined', el)?.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }],
        { pseudoElement: '::before', duration: CHEER.link, delay: t + CHEER.textAfter + CHEER.day, easing: 'ease-out', fill: 'backwards' })
    setTimeout(() => el.isConnected && haptic('done'), t)
}

/** From the ring: down to where arc, Keep Reading, week and streak are all in view. */
const showGoals = async () => {
    haptic()
    const root = $('#home'), el = $('.goals', root)
    if (!el) return
    if (reached()) watch(el, true)
    const box = $('.block', el).getBoundingClientRect(), arc = $('.gauge', el).getBoundingClientRect()
    const bar = $('.tabbar').getBoundingClientRect().top
    const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0
    const top = root.getBoundingClientRect().top + sat, room = bar - top
    // the whole section in the middle; on a low screen the heading may leave, the streak may not
    const y = box.height <= room ? box.top - top - (room - box.height) / 2 : Math.min(arc.top - top - 8, box.bottom - bar + 12)
    await glide(root, root.scrollTop + y, GLIDE)
    if (reached()) cheer(el)
}
