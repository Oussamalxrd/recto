// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Choosing several books in the Library. The shelf stays as it is and is only dressed for it: drawn
// again, every cover would have to be loaded and painted anew before the first picture of the change.
import { $, h, button, icon, iconEl, haptic, move } from './ui.js'

const CHANGE = 300 // the covers shrink and move together, in milliseconds
let picked = null, tools = null, bar = null, timer = 0, steady = null

export const selecting = () => !!picked
const root = () => $('#library')
const cells = () => [...root().querySelectorAll('[data-book]')]
const chosen = () => tools.shown().filter(b => picked.has(b.id))

/** tools: shown() the books on the page; acts() the buttons at its top; remove(books, anchor), addTo(books), share(books) */
export const bindSelect = t => {
    tools = t
    const act = (ic, label, f, text) => h('button.glass' + (text ? '.wordy' : ''), { type: 'button', 'aria-label': label, title: text ? null : label, onclick: e => { haptic(); f(chosen(), e.currentTarget) } }, iconEl(ic), text ? h('span', text) : null)
    bar = h('div.select-bar', { role: 'toolbar', 'aria-label': 'Selected books', inert: true },
        act('trash', 'Delete', t.remove), act('listAdd', 'Add to a collection', t.addTo, 'Add to…'), act('share', 'Share', t.share), h('p', { role: 'status' }))
    $('.tabbar').after(bar)
    // before the covers hear of it: a tap chooses, and holding one is only a long tap
    root().addEventListener('pointerdown', e => { if (picked && e.target.closest('[data-book]')) e.stopPropagation() }, true)
    root().addEventListener('click', e => {
        const cell = picked && e.target.closest('[data-book]')
        if (!cell) return
        e.stopPropagation()
        haptic()
        const { book } = cell.dataset
        if (!picked.delete(book)) picked.add(book)
        fit(cell) // reached before its turn
        cell.classList.add('near')
        paint()
    }, true)
}

/** The two buttons at the top while books are being chosen. */
export const selectActs = () => h('div.acts',
    h('button.glass.all', { type: 'button', onclick: () => {
        haptic()
        const list = tools.shown()
        picked = new Set(picked.size < list.length ? list.map(b => b.id) : [])
        glide(paint)
    } }), button('check', 'Done', () => { haptic(); endSelect() }, 'round.done'))

const mark = c => {
    const on = picked.has(c.dataset.book)
    if (c.classList.contains('picked') !== on) c.classList.toggle('picked', on)
    $('.cover-btn', c).setAttribute('aria-checked', on)
}
const paint = () => {
    const list = chosen(), n = list.length
    for (const c of root().querySelectorAll('.open')) mark(c)
    $('.all', root()).textContent = n && n === tools.shown().length ? 'Deselect All' : 'Select All'
    const [bin, add, share] = bar.children
    bin.disabled = add.disabled = !n
    share.disabled = !n || list.some(b => b.cloud) // only what is on this device
    bar.lastChild.textContent = n === 1 ? '1 book selected' : `${n} books selected`
}

/** Gives a book its circle, or takes it away again: whichever the mode asks for now. */
const fit = c => {
    const open = c.classList.contains('open')
    if (open === !!picked) return
    const btn = $('.cover-btn', c), info = $('.info', c)
    c.classList.toggle('open', !open)
    if (info) info.inert = !open // the row is one thing now; a tap on it still arrives at the row
    if (!open) {
        btn.dataset.label = btn.getAttribute('aria-label')
        btn.setAttribute('role', 'checkbox')
        btn.setAttribute('aria-label', btn.dataset.label.replace(/^Open /, ''))
        ;(info ? c : btn).append(h('span.pick', { 'aria-hidden': 'true', html: icon('check') }))
        return mark(c)
    }
    c.classList.remove('picked')
    $('.pick', c).remove()
    btn.setAttribute('aria-label', btn.dataset.label)
    for (const a of ['role', 'aria-checked', 'data-label']) btn.removeAttribute(a)
}
/** The books nobody sees follow when nothing moves any more, a few at a time: all of them at once would hold up the start. */
const rest = () => {
    clearTimeout(timer)
    const late = cells().filter(c => c.classList.contains('open') !== !!picked)
    const some = () => {
        const now = late.splice(0, 24), btns = now.map(c => $('.cover-btn', c))
        for (const b of btns) b.style.transition = 'none'
        now.forEach(fit)
        timer = now.length ? setTimeout(() => { for (const b of btns) b.style.transition = ''; some() }, 20) : 0
    }
    timer = setTimeout(some, CHANGE + 60)
}

/** Dresses a shelf that was just drawn. */
export const dress = () => {
    if (!picked) return
    const here = new Set(tools.shown().map(b => b.id))
    if (!here.size) return endSelect(true)
    for (const id of picked) if (!here.has(id)) picked.delete(id)
    clearTimeout(timer)
    root().classList.add('selecting')
    cells().forEach(fit)
    paint()
}

/**
 * Changes the shelf so that what can be seen glides to its new place. The rows move together, because
 * the line under the covers goes: the book in the middle of the screen stays where it is, and the
 * same one again on the way back, or the page would creep.
 * Only covers that are on the screen are animated, each one costs a layer; and only they are measured,
 * all of them before anything is changed, or the page would be laid out again for every one.
 */
const glide = change => {
    const el = root(), all = cells(), H = innerHeight
    const spot = c => { const r = $('.cover-btn', c).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.height / 2] }
    const seen = ([, y, half]) => y + half > -40 && y - half < H + 40
    let from = 0, to = all.length // the first one whose lower edge is on the screen
    while (from < to) { const m = (from + to) >> 1; if (all[m].getBoundingClientRect().bottom > -40) to = m; else from = m + 1 }
    while (to < all.length && all[to].getBoundingClientRect().top < H + 40) to++
    const near = new Set(all.slice(from, to)), more = near.size // so many on either side can come in
    const some = all.slice(Math.max(0, from - more), to + more), was = some.map(spot)
    const middle = some.reduce((best, c, i) => {
        if (!near.has(c) || best >= 0 && some[best].dataset.book === steady) return best
        return best < 0 || c.dataset.book === steady || Math.abs(was[i][1] - H / 2) < Math.abs(was[best][1] - H / 2) ? i : best
    }, -1)
    const top = el.scrollTop
    steady = some[middle]?.dataset.book
    for (const c of el.querySelectorAll('.near')) if (!near.has(c)) c.classList.remove('near')
    for (const c of near) c.classList.add('near')
    change()
    const now = some.map(spot)
    let by = 0
    if (middle >= 0 && top > 0) {
        el.scrollTop = top + now[middle][1] - was[middle][1]
        by = el.scrollTop - top // less, where the page ends
    }
    some.forEach((c, i) => {
        const [x, y] = was[i], [nx, ny, half] = now[i], dx = x - nx, dy = y - ny + by
        if (!near.has(c) && !seen([nx, ny - by, half])) return
        fit(c) // one that comes in from beside the screen
        if (Math.abs(dx) + Math.abs(dy) > 1) move(c, [{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: CHANGE, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'none' })
    })
    rest()
}
const nearby = () => root().querySelectorAll('.near')
const swap = () => {
    const old = $('.acts', root()), byKey = old.contains(document.activeElement), acts = tools.acts()
    old.replaceWith(acts)
    for (const b of acts.children) b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CHANGE * .8, easing: 'ease-out' })
    if (byKey) acts.lastChild.focus({ preventScroll: true })
}
const tabs = on => {
    $('.tabbar').inert = on
    $('.tabbar').classList.toggle('away', on)
    bar.inert = !on
    bar.classList.toggle('on', on)
}

export const startSelect = () => {
    picked = new Set()
    steady = null
    glide(() => {
        root().classList.add('selecting')
        swap()
        nearby().forEach(fit)
        paint()
    })
    tabs(true)
}
/** Says whether books were being chosen. now: without an animation */
export const endSelect = now => {
    if (!picked) return false
    picked = null
    const back = list => {
        root().classList.remove('selecting')
        list.forEach(fit)
        swap()
    }
    if (now) {
        clearTimeout(timer)
        back(cells())
    } else glide(() => back(nearby()))
    tabs(false)
    return true
}
