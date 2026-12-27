// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Today's reading: how it is drawn, how one state of it turns into another, and the page that shows it large.
import { db, today } from './store.js'
import { $, h, fill, button, haptic, sheet, calm } from './ui.js'
import { shareText } from './reader.js'
import { CHEER, PAGE, TURN, adjustDay } from './home.js'

export const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`

export const todays = () => {
    const sec = Math.floor(db.log[today()] ?? 0), goal = db.goals.daily
    return { sec, goal, min: Math.floor(sec / 60), done: sec >= goal * 60, part: Math.min(100, sec / (goal * 60) * 100) }
}
/** Seconds only until there is a whole minute. */
export const clock = s => s.sec < 60 ? `0:${String(s.sec).padStart(2, '0')}` : String(s.min)
export const spoken = s => s.done ? `goal reached, ${many(s.min, 'minute')}` : `${clock(s)} of your ${s.goal}-minute goal`

const HALF = 'M4 156.5A152.5 152.5 0 0 1 309 156.5'
export const dash = part => `${Math.max(.1, part).toFixed(1)} 200`
export const arc = part => `<svg class="arc" viewBox="0 0 313 161" aria-hidden="true"><path d="${HALF}"/>${part > 0 ? `<path class="p" pathLength="100" stroke-dasharray="${dash(part)}" d="${HALF}"/>` : ''}</svg>`
export const glow = `<svg class="arc glow" viewBox="0 0 313 161" aria-hidden="true"><path class="p" d="${HALF}"/></svg>`
export const tick = () => h('div.tick', { html: '<svg viewBox="0 0 50 50" aria-hidden="true"><path pathLength="100" stroke-dasharray="100 200" d="M15.6 26.2L22.4 34L34.2 16.4"/></svg>' })
const BEND = 67 // of the check's length is left after its short stroke

/* -------------------------------- turning -------------------------------- */

/** How far an arc is filled at this moment, also halfway through a glide. */
export const partOf = path => path ? parseFloat(getComputedStyle(path).strokeDasharray) : 0

/** The digits roll into place, the last one longest. */
const roll = el => {
    const text = el.textContent
    fill(el, [...text].map(c => /\d/.test(c) ? h('div.reel', h('em', c), h('div', [3, 2, 1, 0].map(k => h('div', String((+c + 10 - k) % 10))))) : c))
    const all = [...el.querySelectorAll('.reel > div')].map((r, i) => r.animate([{ transform: 'none' }, { transform: 'translateY(-75%)' }],
        { duration: TURN.roll + i * 90, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' }).finished)
    Promise.all(all).then(() => { el.textContent = text }).catch(() => {})
}

/**
 * The goal has moved. `out` was on show and lies on top of `into`, which has replaced it.
 * `path` is the arc that is seen meanwhile, `from` how full it was.
 */
export const turn = (was, now, { path, from, out, into }) => {
    const drop = () => { for (const e of out) e.remove() }
    const fade = (els, frames, duration, delay, fill) => els.map(e => e.animate(frames.map(opacity => ({ opacity })), { duration, delay, easing: 'ease-out', fill }))
    const glide = frames => path?.animate(frames, { duration: TURN.glide, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' })
    if (calm.matches) { drop(); return fade(into, [0, 1], CHEER.calm, 0, 'backwards') }
    if (was.done === now.done) {
        drop()
        if (!now.done) glide([{ strokeDasharray: dash(from) }, { strokeDasharray: dash(now.part) }])
        return
    }
    const wait = now.done ? TURN.glide : 0
    fade(into, [0, 1], TURN.fade, wait, 'backwards')
    fade(out, [1, 0], TURN.fade, wait, 'both')[0]?.finished.then(drop).catch(() => {})
    if (now.done) {
        glide([{ strokeDasharray: dash(from) }, { strokeDasharray: dash(100) }])
        const pen = into.map(e => $('.tick path', e)).find(Boolean)
        pen?.animate([{ strokeDashoffset: 100, opacity: 0 }, { opacity: 1, offset: .02 }, { strokeDashoffset: 0, opacity: 1 }], { duration: CHEER.pen, delay: wait + TURN.fade / 2, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'backwards' })
            .finished.then(() => pen.isConnected && haptic('done')).catch(() => {})
    } else {
        const digits = into.map(e => $('strong', e)).find(Boolean)
        if (digits) roll(digits)
        path?.animate([{ strokeDasharray: dash(100) }, { strokeDasharray: dash(100), offset: TURN.fade / (TURN.fade + TURN.glide), easing: 'cubic-bezier(.2,.7,.3,1)' }, { strokeDasharray: dash(now.part) }],
            { duration: TURN.fade + TURN.glide })
    }
}

/* --------------------------------- the page ------------------------------ */

const face = s => h('div.goal-face' + (s.done ? '.done' : ''), s.done
    ? [tick(), h('h2', 'Daily Goal Reached'), h('p.sum', many(s.min, 'minute')), h('p', 'Well done! Today counts towards your streak.')]
    : [h('div.today', { role: 'img', 'aria-label': `Today’s reading: ${spoken(s)}`, html: arc(s.part) }, h('div', h('strong', clock(s)), h('span', `of your ${s.goal}-minute goal`))),
        h('hr'), h('h2', 'Today’s Reading'), h('p.sum', `${many(s.goal - s.min, 'minute')} to go`), h('p', 'Every page brings you closer.')])
const message = s => `I read ${s.min ? many(s.min, 'minute') : 'less than a minute'} today${s.done ? ' and reached my reading goal' : ''}.`

/** Brings a page up from below: the round mark grows while the rest fades in. */
export const raise = (title, el, foot, onclose) => {
    const body = h('div.goal-page', h('div.goal-stage', { 'aria-live': 'polite' }, el), foot)
    const self = sheet({ title, size: 'full', scrim: false, times: { ...PAGE, calm: CHEER.calm }, body, left: '', right: button('close', 'Close', () => self.close(), 'round'), onclose })
    if (calm.matches) return self
    const close = $('.round', self.bar)
    for (const e of [close, ...el.children, foot]) if (!e.matches('.tick')) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PAGE.fade, delay: e === close ? PAGE.fade / 2 : 60, easing: 'ease-out', fill: 'backwards' })
    $('.tick', el)?.animate([{ opacity: 0, transform: `scale(${PAGE.from})`, easing: 'cubic-bezier(.2,.7,.4,1)' }, { opacity: 1, offset: .4 },
        { transform: `scale(${PAGE.over})`, offset: .6, easing: 'ease-in-out' }, { opacity: 1, transform: 'none' }], { duration: PAGE.rise, fill: 'backwards' })
    return self
}

let page = null
export const covered = () => !!page
export const goalPage = () => {
    if (page) return
    haptic()
    const state = todays(), el = face(state)
    const share = h('button.keep', { type: 'button', disabled: !state.sec, onclick: () => { haptic(); shareText(message(todays())) } }, h('span', 'Share'))
    const foot = h('div.goal-foot', share, h('button.goal-adjust', { type: 'button', onclick: e => adjustDay(e.currentTarget) }, 'Adjust Goal'))
    const self = raise('Daily Goal', el, foot, () => { page = null })
    page = { state, stage: el.parentNode, share, face: el }
    const mark = $('.tick', el)
    if (!mark || calm.matches) return
    const at = ms => ms / PAGE.long[1]
    $('path', mark).animate([{ strokeDashoffset: 100, opacity: 0 }, { strokeDashoffset: 100, opacity: 0, offset: at(PAGE.short[0]) }, { opacity: 1, offset: at(PAGE.short[0] + 10), strokeDashoffset: 97 },
        { strokeDashoffset: BEND, opacity: 1, offset: at(PAGE.short[1]) }, { strokeDashoffset: BEND, opacity: 1, offset: at(PAGE.long[0]), easing: 'cubic-bezier(.3,.3,.3,1)' }, { strokeDashoffset: 0, opacity: 1 }],
    { duration: PAGE.long[1] }).finished.then(() => mark.isConnected && !self.closed && haptic('done')).catch(() => {})
}
/** The page follows when the goal or the minutes change behind it. */
export const redrawGoal = () => {
    if (!page) return
    const was = page.state, now = todays(), old = page.face
    if (JSON.stringify(was) === JSON.stringify(now)) return
    const from = was.done ? 100 : partOf($('.p', old)), el = face(now)
    for (const f of [...page.stage.children]) if (f !== old) f.remove() // still leaving from the change before
    page.stage.prepend(el)
    old.setAttribute('aria-hidden', true)
    turn(was, now, { path: $('.p', now.done ? old : el), from, out: [old], into: [el] })
    if (was.done !== now.done && !calm.matches) {
        // the words move over from where they were
        const y = $('h2', old).offsetTop - $('h2', el).offsetTop
        for (const e of el.querySelectorAll('h2, p')) e.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: TURN.fade + 50, delay: now.done ? TURN.glide : 0, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'backwards' })
    }
    Object.assign(page, { state: now, face: el })
    page.share.disabled = !now.sec
}
