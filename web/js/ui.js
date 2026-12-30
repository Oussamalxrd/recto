// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Small interface toolkit: springs, menus, sheets, dialogs, sliders.
import { icon } from './icons.js'
import { haptic } from './vibration.js'
export { icon, haptic }

export const $ = (sel, root = document) => root.querySelector(sel)

/** h('div.card', { onclick }, child, 'text') */
export const h = (spec, props, ...kids) => {
    const [tag, ...cls] = spec.split('.')
    const el = document.createElement(tag || 'div')
    if (cls.length) el.className = cls.join(' ')
    if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) {
        kids.unshift(props)
        props = null
    }
    for (const [k, v] of Object.entries(props ?? {})) {
        if (v == null || v === false) continue
        if (k === 'html') el.innerHTML = v
        else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x)
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
        else if (k in el && k !== 'list') el[k] = v
        else el.setAttribute(k, v)
    }
    for (const kid of kids.flat(3)) if (kid != null && kid !== false) el.append(kid)
    return el
}
/** Replaces an element's children, skipping empty ones. */
export const fill = (el, ...kids) => el.replaceChildren(...kids.flat(3).filter(k => k != null && k !== false))
export const iconEl = (name, cls) => {
    const t = document.createElement('template')
    t.innerHTML = icon(name, cls)
    return t.content.firstChild
}
export const button = (name, label, onclick, cls = 'round.glass') =>
    h('button.' + cls, { type: 'button', 'aria-label': label, title: label, onclick, html: icon(name) })

export const native = globalThis.Native

/* ------------------------------- motion ------------------------------- */

const cache = new Map()
/** A damped spring as a CSS easing: { easing, duration } */
export const spring = (response = .4, damping = .85) => {
    const key = response + '/' + damping
    if (cache.has(key)) return cache.get(key)
    const w = 2 * Math.PI / response, z = Math.min(damping, .9999)
    const wd = w * Math.sqrt(1 - z * z)
    const x = t => 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t))
    let end = .15
    while (end < 2.5 && (Math.abs(1 - x(end)) > .0015 || Math.abs(1 - x(end + .03)) > .0015)) end += .01
    const n = Math.ceil(end * 48)
    const pts = Array.from({ length: n + 1 }, (_, i) => i === n ? 1 : +x(i / n * end).toFixed(4))
    const out = { easing: `linear(${pts.join(',')})`, duration: Math.round(end * 1000) }
    cache.set(key, out)
    return out
}
export const calm = matchMedia('(prefers-reduced-motion: reduce)')
export const move = (el, frames, opts = {}) => {
    const s = opts.spring ? spring(...opts.spring) : {}
    const a = el.animate(frames, { ...s, fill: 'both', ...opts, spring: undefined,
        ...calm.matches ? { duration: 1 } : {} })
    return a
}
/** Scrolls to a place in a set time; a finger on the page takes over. */
export const glide = (el, top, ms = 500) => new Promise(done => {
    const from = el.scrollTop, way = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, top)) - from
    if (calm.matches || Math.abs(way) < 2) { el.scrollTop = from + way; return done() }
    const stops = ['pointerdown', 'wheel', 'touchstart']
    const end = () => { on = false; for (const s of stops) el.removeEventListener(s, end); done() }
    let on = true, t0
    for (const s of stops) el.addEventListener(s, end, { passive: true })
    const step = t => {
        if (!on) return
        const p = Math.min(1, (t - (t0 ??= t)) / ms)
        el.scrollTop = from + way * (p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2)
        if (p < 1) requestAnimationFrame(step)
        else end()
    }
    requestAnimationFrame(step)
})
const settle = async (a, clear = true) => {
    try { await a.finished } catch { return false }
    if (clear) try { a.commitStyles?.(); a.cancel() } catch { /* detached */ }
    return true
}

/* ------------------------------- layers ------------------------------- */

const stack = []
const root = () => $('#layers')
/** Closes the topmost menu, sheet or dialog. Returns false if none is open. */
export const closeTop = () => {
    const top = stack[stack.length - 1]
    if (!top) return false
    if (!top.back?.()) top.close()
    return true
}
export const closeAll = () => { for (const l of [...stack].reverse()) l.close(true) }
export const anyOpen = () => stack.length > 0

const push = layer => { stack.push(layer); tellEdges(); return layer }
const drop = layer => { const i = stack.indexOf(layer); if (i >= 0) { stack.splice(i, 1); tellEdges() } }
/** A swipe from the edge of the screen turns the page of a book, but goes back as everywhere while something lies over it. */
let covered = false, above = 0
const tellEdges = () => {
    const now = above > 0 || stack.some(l => !l.floating)
    if (now !== covered) native?.setCovered(covered = now)
}
/** For something over the page that is none of these layers, as a picture in full. What it returns ends that. */
export const coverPage = () => {
    above++
    tellEdges()
    return () => { above--; tellEdges() }
}

/**
 * A swipe back starts as a touch, which has closed a menu by the time Android takes it for its gesture. That was the step
 * back already: the page behind stays. Only for a moment, because with buttons at the foot no touch comes before a back.
 */
let taken = -Infinity
export const steppedBack = () => { const just = performance.now() - taken < 1500; taken = -Infinity; return just }

/** A touch that has closed something must not also press the button behind it, where its click arrives. */
const swallowClick = lifted => {
    const over = ['pointerdown', 'keydown']
    const stop = e => { e.preventDefault(); e.stopPropagation(); off() }
    const off = () => { removeEventListener('click', stop, true); for (const t of over) removeEventListener(t, off, true) }
    addEventListener('click', stop, true)
    for (const t of over) addEventListener(t, off, true)
    if (lifted) return void setTimeout(off, 400) // the finger has left already: its click is next
    const end = e => {
        for (const t of ends) removeEventListener(t, end, true)
        if (e.type === 'pointercancel') {
            taken = performance.now()
            addEventListener('pointerdown', () => { taken = -Infinity }, { capture: true, once: true })
        }
        setTimeout(off, 400) // a swipe has no click
    }
    const ends = ['pointerup', 'pointercancel']
    for (const t of ends) addEventListener(t, end, true)
}

/* -------------------------------- menu -------------------------------- */

/**
 * The glass of a menu with its rows, as they look: menu() makes them work, demo.js only shows them.
 * live: [button, item] of every row on show; run hears a row chosen by keyboard or screen reader.
 */
export const menuCard = ({ width = 250, cls = '', roomy = false, run }) => {
    const panel = h('div.menu.glass' + (roomy ? '.roomy' : '') + (cls && '.' + cls), { role: 'menu', style: { width: width + 'px' } })
    const live = []
    let ticks = false
    const add = (it, into) => {
        if (!it) return
        if (it === '-') return into.append(h('div.sep'))
        if (it.heading) return into.append(h('div.heading', it.heading))
        if (it.el) return into.append(it.el)
        if (it.row) {
            const row = h('div.row')
            for (const x of it.row) add({ ...x, tile: true }, row)
            return into.append(row)
        }
        const b = h('button.item', { type: 'button', role: 'menuitem', disabled: it.off,
            className: 'item' + (it.danger ? ' danger' : '') + (it.tile ? ' tile' : '') + (it.checked ? ' checked' : '') + (it.title ? ' titled' : '') + (it.hidden ? ' unseen' : '') },
        ticks && !it.title ? h('span.tk', { html: it.checked ? icon('check') : '' }) : null,
        roomy ? it.icon && h('span.ic', { html: icon(it.icon) })
            : it.icon !== undefined || it.checked !== undefined
                ? h('span.ic', { html: it.checked ? icon('check') : it.icon ? icon(it.icon) : '' }) : null,
        it.swatch ? h('span.swatch', { style: { background: it.swatch } }) : null,
        h('span.txt', it.label, it.sub ? h('small', it.sub) : null), it.title ? iconEl('down') : it.items && !it.tile ? iconEl('right') : null)
        if (it.name) b.setAttribute('aria-label', it.name)
        if (it.checked !== undefined) { b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', !!it.checked) }
        if (it.items) b.setAttribute('aria-haspopup', 'menu')
        if (it.back) b.setAttribute('aria-label', `Back from ${it.label}`)
        b.addEventListener('click', e => { if (e.detail === 0) run?.(it) }) // keyboard, screen reader
        live.push([b, it])
        into.append(b)
    }
    const show = list => {
        live.length = 0
        ticks = roomy && list.some(i => i?.checked !== undefined)
        panel.replaceChildren()
        for (const it of list) add(it, panel)
    }
    return { panel, live, show }
}
/** How a menu comes and goes: out of its button, or out of so small a size. */
export const menuComes = (panel, size = .4, light = 0) => move(panel, [
    { transform: `scale(${size})`, opacity: light },
    { opacity: 1, offset: .25 },
    { transform: 'none', opacity: 1 }], { spring: [.36, .78] })
export const menuGoes = (panel, size = .6) => move(panel, [{ transform: getComputedStyle(panel).transform, opacity: 1 },
    { transform: `scale(${size})`, opacity: 0 }], { duration: 170, easing: 'cubic-bezier(.4,0,.7,.6)' })

/**
 * items: { icon, label, name (for screen readers), sub, action, checked, danger, off, hidden } | '-' |
 *        { heading } | { row: [items] } | { icon, label, items } opens those items in its place, under a row that leads back;
 *        with head that row is a title, with the item's own icon
 * roomy: the menus of the shelves, with a column of its own for the check mark.
 * middle: centred on its anchor; over it, if that is only a small button.
 * hidden: only for screen readers, and for the keyboard once it gets there.
 */
export const menu = ({ anchor, point, items, width = 250, morph = false, dark, cls = '', onclose, floating = false, roomy = false, middle = false }) => {
    const byKey = document.activeElement?.matches?.(':focus-visible:not(input, textarea)') && document.activeElement
    let r = anchor ? anchor.getBoundingClientRect() : { left: point.x, right: point.x, top: point.y, bottom: point.y, width: 0, height: 0 }
    const onto = morph || (middle && r.height < 60)
    if (onto && !morph) r = new DOMRect(r.left, r.top + r.height / 2 - 8, r.width, 16) // the dots, not the room around them
    const { panel, live, show } = menuCard({ width, cls, roomy, run: it => run(it) })
    // a floating menu leaves the page behind it touchable (text selection)
    const layer = h('div.layer' + (floating ? '.floating' : '') + (dark ? '.dark' : dark === false ? '.light' : ''), panel)
    const run = it => {
        if (it.off || self.closed) return
        haptic()
        if (it.items || it.back) return turnTo(it)
        self.close()
        it.action?.()
    }
    show(items)
    root().append(layer)

    // place next to the anchor, inside the screen
    const { innerWidth: W, innerHeight: H } = window
    const style = getComputedStyle(document.documentElement)
    const sat = parseFloat(style.getPropertyValue('--sat')) || 0
    const sab = parseFloat(style.getPropertyValue('--sab')) || 0
    const pw = panel.offsetWidth
    let ph = panel.offsetHeight
    const below = H - sab - r.bottom, above = r.top - sat
    const up = morph ? r.top > H / 2 : onto ? H - sab - r.top < ph + 8 && r.top > H / 2 : below < ph + 16 && (above > below || above > ph + 16)
    const tallest = H - sat - sab - 16
    if (ph > tallest) { panel.style.maxHeight = tallest + 'px'; panel.style.overflowY = 'auto'; ph = tallest }
    let x = middle ? r.left + r.width / 2 - pw / 2 : anchor ? (r.left + r.width / 2 > W / 2 ? r.right - pw : r.left) : r.left - pw / 2
    x = Math.max(10, Math.min(W - pw - 10, x))
    // too little room on either side: slide over the anchor rather than shrink
    let y = onto ? (up ? r.bottom - ph : r.top) : up ? r.top - ph - 8 : r.bottom + 8
    y = Math.max(onto ? Math.min(r.top, sat + 6) : sat + 6, Math.min(H - sab - ph - 8, y))
    panel.style.left = x + 'px'
    panel.style.top = y + 'px'
    const ox = Math.max(20, Math.min(pw - 20, (r.left + r.right) / 2 - x)), oy = up ? ph - (onto ? r.height / 2 : 0) : onto ? r.height / 2 : 0
    panel.style.transformOrigin = `${ox}px ${oy}px`
    if (morph) anchor.style.visibility = 'hidden'
    menuComes(panel, onto ? Math.max(.18, r.width / pw) : .4, morph ? .4 : 0)

    /** The items of an item, in the same glass; the first row leads back. */
    const turnTo = it => {
        const from = panel.offsetHeight
        show(it.items ? [{ icon: it.head ? it.icon : 'left', label: it.label, title: it.head, items: null, back: true }, '-', ...it.items] : items)
        const to = Math.min(panel.scrollHeight, tallest), top = parseFloat(panel.style.top) + (up ? from - to : 0)
        if (to === tallest) Object.assign(panel.style, { maxHeight: tallest + 'px', overflowY: 'auto' })
        panel.style.top = Math.max(sat + 6, Math.min(H - sab - to - 8, top)) + 'px'
        if (!calm.matches) panel.animate([{ height: from + 'px' }, { height: to + 'px' }], { duration: 220, easing: 'cubic-bezier(.3,.8,.3,1)' })
        for (const el of panel.children) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' })
        if (byKey) live[0][0].focus()
    }
    if (byKey) live.find(([b]) => !b.disabled)?.[0].focus({ preventScroll: true })
    layer.addEventListener('keydown', e => {
        const way = { ArrowDown: 1, ArrowUp: -1 }[e.key]
        if (!way && e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation()
        if (!way) return self.close()
        const all = live.map(([b]) => b).filter(b => !b.disabled), i = all.indexOf(document.activeElement)
        all[(i + way + all.length) % all.length]?.focus()
    })

    // press, slide across items, release: like a native menu
    let active = null, armed = false
    const over = e => {
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.item')
        const hit = live.find(([b]) => b === el && !b.disabled)?.[0] ?? null
        if (hit !== active) {
            active?.classList.remove('on')
            hit?.classList.add('on')
            if (armed && hit) haptic()
            active = hit
        }
    }
    let sy = 0, scrolled = false
    layer.addEventListener('pointerdown', e => {
        armed = false
        scrolled = false
        sy = e.clientY
        if (!panel.contains(e.target)) { e.preventDefault(); if (!floating) swallowClick(); self.close(); return }
        over(e)
        armed = true
    })
    layer.addEventListener('pointermove', e => {
        if (!armed) return
        if (panel.scrollHeight > panel.clientHeight + 1 && Math.abs(e.clientY - sy) > 8) {
            scrolled = true
            active?.classList.remove('on')
            active = null
            return
        }
        over(e)
    })
    layer.addEventListener('pointerup', () => {
        if (!armed) return
        armed = false
        const hit = live.find(([b]) => b === active)
        active?.classList.remove('on')
        active = null
        if (hit && !scrolled) { swallowClick(true); run(hit[1]) }
    })
    layer.addEventListener('pointercancel', () => { armed = false; active?.classList.remove('on'); active = null })
    layer.addEventListener('contextmenu', e => e.preventDefault())

    const self = push({
        panel, el: layer, floating,
        close(now) {
            if (self.closed) return
            self.closed = true
            drop(self)
            layer.style.pointerEvents = 'none'
            if (morph && byKey) anchor.style.visibility = ''
            if (byKey?.isConnected) byKey.focus({ preventScroll: true })
            const done = () => { layer.remove(); if (morph) anchor.style.visibility = '' }
            if (now) done()
            else {
                if (morph) setTimeout(() => { anchor.style.visibility = '' }, 110)
                settle(menuGoes(panel, morph ? .25 : .6), false).then(done)
            }
            onclose?.()
        },
    })
    return self
}

/* ------------------------------ popover ------------------------------- */

const TIP = 13 // how far the arrow sticks out
/** The outline of a box with its arrow at x, below it or above it. */
const outline = (w, hh, r, x, below) => {
    const t = TIP, b = TIP + hh
    const tip = (y, s) => ` L${x + s * 15},${y} Q${x + s * 11},${y} ${x + s * 8},${y + s * 3} L${x + s * 2.5},${y + s * (TIP - 2)} Q${x},${y + s * (TIP + .5)} ${x - s * 2.5},${y + s * (TIP - 2)} L${x - s * 8},${y + s * 3} Q${x - s * 11},${y} ${x - s * 15},${y}`
    return `M${r},${t}${x !== null && !below ? tip(t, -1) : ''} L${w - r},${t} A${r},${r} 0 0 1 ${w},${t + r} L${w},${b - r} A${r},${r} 0 0 1 ${w - r},${b}`
        + `${x !== null && below ? tip(b, 1) : ''} L${r},${b} A${r},${r} 0 0 1 0,${b - r} L0,${t + r} A${r},${r} 0 0 1 ${r},${t} Z`
}
/**
 * A glass box that points at its anchor, above it, or below if there is no room. It grows out of
 * the arrow. A tap beside it closes it and does nothing else. times: { open, close } in milliseconds
 */
export const popover = ({ anchor, label, body, cls = '', times = {}, onclose }) => {
    const glass = h('div.pop-glass'), rim = h('div.pop-rim')
    const box = h('div.pop' + (cls && '.' + cls), { role: 'dialog', 'aria-label': label }, h('div.pop-shadow'), glass, rim, h('div.pop-body', body))
    const layer = h('div.layer', box)
    root().append(layer)

    const { innerWidth: W, innerHeight: H } = window, r = anchor.getBoundingClientRect()
    const style = getComputedStyle(document.documentElement)
    const top = (parseFloat(style.getPropertyValue('--sat')) || 0) + 6, foot = H - (parseFloat(style.getPropertyValue('--sab')) || 0) - 8
    const w = box.offsetWidth, hh = box.offsetHeight, round = parseFloat(getComputedStyle(box).borderTopLeftRadius)
    const above = r.top - TIP - hh >= top || r.top - top > foot - r.bottom
    const wish = above ? r.top + 4 - TIP - hh : r.bottom - 4 + TIP, y = Math.max(top, Math.min(foot - hh, wish))
    const mid = r.left + r.width / 2, x = Math.max(10, Math.min(W - w - 10, mid - w / 2))
    // pushed over its anchor on a very low screen, it has nothing to point at
    const at = Math.abs(y - wish) > 1 ? null : Math.max(round + 16, Math.min(w - round - 16, mid - x))
    const d = outline(w, hh, round, at, above)
    glass.style.clipPath = `path("${d}")`
    rim.innerHTML = `<svg width="${w}" height="${hh + 2 * TIP}" aria-hidden="true"><path d="${d}"/></svg>`
    Object.assign(box.style, { left: x + 'px', top: y + 'px', transformOrigin: `${at ?? w / 2}px ${above ? hh + TIP : -TIP}px` })

    // the parts fade one by one: a see-through parent would take the page away from the glass
    const play = (from, to, duration, easing) => {
        const fade = [...box.children].map(c => c.animate([{ opacity: from }, { opacity: to, offset: calm.matches || to < from ? 1 : .45 }, { opacity: to }], { duration, fill: 'both' }))
        if (calm.matches) return fade[0]
        const size = o => ({ transform: o ? 'none' : 'scale(.15)' })
        return box.animate([size(from), size(to)], { duration, easing, fill: 'both' })
    }
    play(0, 1, times.open ?? 250, 'cubic-bezier(.2,.75,.3,1)')
    layer.addEventListener('click', e => { if (!box.contains(e.target)) { e.stopPropagation(); self.close() } })
    layer.addEventListener('contextmenu', e => e.preventDefault())
    const gone = () => self.close(true)
    addEventListener('resize', gone)
    const self = push({
        el: layer, box,
        close(now) {
            if (self.closed) return
            self.closed = true
            drop(self)
            removeEventListener('resize', gone)
            layer.style.pointerEvents = 'none'
            onclose?.()
            if (now) return layer.remove()
            settle(play(1, 0, times.close ?? 150, 'cubic-bezier(.4,0,.8,.5)'), false).then(() => layer.remove())
        },
    })
    return self
}

/** A question in a glass box at its anchor. actions: [{ label, danger, action }]; a tap beside it or going back means no. */
export const ask = ({ anchor, title, text, actions }) => {
    const byKey = document.activeElement?.matches?.(':focus-visible')
    const box = popover({ anchor, label: title ?? text, cls: 'ask', body: [title ? h('b', title) : null, h('p', text), h('div.asks', actions.map(a =>
        h('button', { type: 'button', className: a.danger ? 'danger' : '', onclick: () => { haptic(); box.close(); a.action() } }, a.label)))],
    onclose: () => byKey && anchor.focus({ preventScroll: true }) })
    if (byKey) $('button', box.box).focus({ preventScroll: true })
    return box
}

/* -------------------------------- sheet ------------------------------- */

/** A sheet as it looks: sheet() makes it work, demo.js only shows it. */
export const sheetCard = ({ title, body, size = 'auto', cls = '', left, right, header }) => {
    const bar = h('div.bar', h('div.side', left), h('div.title', title ?? ''), h('div.side.end', right))
    const scroller = h('div.body', body)
    return { bar, scroller, panel: h('div.sheet.' + size + (cls && '.' + cls), { role: 'dialog', 'aria-label': title ?? '' }, bar, header, scroller) }
}
/** So much of a sheet of size 'half' is to be seen while it rests, on a screen of this height. */
export const halfOf = height => Math.max(height * .52, 300)

/** size: 'auto' (floating card) | 'large' | 'half' (rests over the lower half until it is pulled up) | 'full' (a whole page); times: { rise, fall, calm } in milliseconds, for a page
 *  onclose hears whether it was swept away, as by a book that opens, and not closed by the reader
 *  aside: for 'half', gives the side ('left', 'right') it stands at instead, or null; asked again when the window changes
 *  grow: gives the button it grows out of and shrinks back into; back(), set on what it returns: may take a step back instead of closing */
export const sheet = ({ title, body, size = 'auto', cls = '', dark, left, right, header, scrim = true, times, grow, aside, onclose, onopen }) => {
    const full = size === 'full', soft = (full || !!grow) && calm.matches
    if (grow) times = { rise: 350, fall: 250, calm: 150 }
    const { panel, bar, scroller } = sheetCard({ title, body, size, cls, right, header, left: left ?? button('close', 'Close', () => self.close(), 'round.fill') })
    const shade = h('div.scrim' + (scrim ? '' : '.unseen'))
    const layer = h('div.layer' + (dark ? '.dark' : dark === false ? '.light' : ''), shade, panel)
    root().append(layer)
    const travel = () => panel.offsetHeight + (full ? 0 : 40)
    // where the panel is, and where it rests: 0 is all the way up
    let y = 0, home = 0
    const half = () => panel.classList.contains('aside') ? 0 : Math.max(0, panel.offsetHeight - halfOf(innerHeight))
    const rest = to => { y = home = to; panel.style.transform = to ? `translateY(${to}px)` : ''; panel.classList.toggle('resting', to > 0) }
    const seat = () => {
        const side = aside?.(), up = self?.up && !panel.classList.contains('aside')
        panel.classList.remove('aside', 'left', 'right')
        if (side) panel.classList.add('aside', side)
        rest(up ? 0 : half())
    }
    let self
    if (size === 'half') seat()
    const enter = [{ transform: `translateY(${travel()}px)` }, { transform: home ? `translateY(${home}px)` : 'none' }], fade = [{ opacity: 0 }, { opacity: 1 }]
    /** As small as the button, over it. */
    const small = () => {
        const r = grow?.()?.getBoundingClientRect()
        return r?.width && r.bottom > 0 && r.top < innerHeight ? `translate(${r.left - panel.offsetLeft}px,${r.top - panel.offsetTop}px) scale(${r.width / panel.offsetWidth})` : null
    }
    const seed = !soft && small()
    if (grow) panel.classList.add('grows')
    if (seed) panel.classList.add('growing')
    ;(soft ? panel.animate(fade, times.calm)
        : seed ? panel.animate([{ transform: seed, opacity: 0 }, { opacity: 1, offset: .25 }, { transform: 'translate(0px,0px) scale(1)', opacity: 1 }], { duration: times.rise, easing: 'cubic-bezier(.3,.85,.25,1)', fill: 'both' })
        : move(panel, enter, full ? { duration: times.rise, easing: 'cubic-bezier(.16,1,.3,1)' } : { spring: [.44, .92] }))
        .finished.then(a => { a.cancel(); panel.classList.remove('growing'); onopen?.() }).catch(() => {})
    move(shade, [{ opacity: 0 }, { opacity: 1 }], { duration: seed ? times.rise : 260, easing: 'ease-out' })
    shade.addEventListener('pointerdown', e => {
        e.preventDefault()
        if (!self.back) { swallowClick(); return self.close() }
        // with a step to take back inside, a swipe back must not close it all: only a finger that lifts again has tapped
        const ends = ['pointerup', 'pointercancel'], end = ({ type }) => {
            for (const t of ends) removeEventListener(t, end)
            if (type === 'pointerup' && !self.closed) { swallowClick(true); self.close() }
        }
        for (const t of ends) addEventListener(t, end)
    })

    // drag down to dismiss, from the bar or from content scrolled to its top
    let start = null
    const samples = []
    const set = v => {
        v += home
        y = v < 0 ? full ? 0 : -Math.pow(-v, .7) : v
        panel.style.transform = `translateY(${y}px)`
        shade.style.opacity = Math.max(0, 1 - Math.max(0, y - home) / (travel() - home))
        for (const a of shade.getAnimations()) a.cancel()
    }
    const begin = (cx, cy, target) => {
        const scrollers = []
        for (let el = target; el && el !== panel; el = el.parentElement)
            if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) scrollers.push(el)
        start = { cx, cy, scrollers, on: null, bar: bar.contains(target) || header?.contains?.(target),
            busy: !!target.closest('input,textarea,.slider,.wheel,[data-nodrag]') }
        samples.length = 0
    }
    const drag = (cx, cy, e) => {
        if (!start || start.busy) return
        const dx = cx - start.cx, dy = cy - start.cy
        if (start.on === null) {
            if (Math.abs(dy) < 5 && Math.abs(dx) < 5) return
            start.on = Math.abs(dy) > Math.abs(dx) && (start.bar || home > 0 || (dy > 0 && start.scrollers.every(s => s.scrollTop <= 0)))
            if (start.on) { start.cy = cy; for (const a of panel.getAnimations()) a.cancel() }
        }
        if (!start.on) return
        if (e.cancelable) e.preventDefault()
        set(cy - start.cy)
        samples.push([performance.now(), cy])
        if (samples.length > 6) samples.shift()
    }
    const end = () => {
        const s = start
        start = null
        if (!s?.on) return
        const [t0, y0] = samples[0] ?? [0, 0], [t1, y1] = samples[samples.length - 1] ?? [1, 0]
        const v = (y1 - y0) / Math.max(1, t1 - t0) * 1000
        if (size === 'half') { // to the nearest place it can rest at, seen from where the finger was going
            const aim = y + v * (home ? .18 : .1), places = [0, half(), travel()]
            const to = places.reduce((a, b) => Math.abs(b - aim) < Math.abs(a - aim) ? b : a)
            return to === places[2] ? self.close() : slide(to)
        }
        if (v > 550 || (y > panel.offsetHeight * .4 && v > -200)) return self.close()
        slide(0)
    }
    const slide = to => {
        const from = y
        rest(to)
        shade.style.opacity = ''
        move(panel, [{ transform: `translateY(${from}px)` }, { transform: to ? `translateY(${to}px)` : 'none' }], { spring: [.36, .86] })
            .finished.then(a => a.cancel()).catch(() => {})
    }
    const raise = () => { if (home > 0 && !self.closed) slide(0) }
    const refit = () => { for (const a of panel.getAnimations()) a.cancel(); seat() }
    if (size === 'half') {
        // what a finger does by pulling, a wheel and the Tab key do as well
        scroller.addEventListener('wheel', e => { if (e.deltaY > 0) raise() }, { passive: true })
        panel.addEventListener('focusin', e => { if (e.target.matches(':focus-visible') && e.target.getBoundingClientRect().bottom > innerHeight) { raise(); layer.scrollTop = 0 } })
        addEventListener('resize', refit)
    }
    panel.addEventListener('touchstart', e => { if (e.touches.length === 1) begin(e.touches[0].clientX, e.touches[0].clientY, e.target) }, { passive: true })
    panel.addEventListener('touchmove', e => drag(e.touches[0].clientX, e.touches[0].clientY, e), { passive: false })
    panel.addEventListener('touchend', end)
    panel.addEventListener('touchcancel', end)
    bar.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'mouse' || e.target.closest('button')) return
        begin(e.clientX, e.clientY, e.target)
        const mv = ev => drag(ev.clientX, ev.clientY, ev)
        const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); end() }
        addEventListener('pointermove', mv)
        addEventListener('pointerup', up)
    })

    self = push({
        panel, el: layer, bar, body: scroller, shade,
        get up() { return !home },
        /** Where it rests over the page, wherever a finger has moved it to. */
        get place() { return new DOMRect(panel.offsetLeft, panel.offsetTop + half(), panel.offsetWidth, panel.offsetHeight) },
        refit,
        setTitle: t => { $('.title', bar).textContent = t },
        close(now) {
            if (self.closed) return
            self.closed = true
            drop(self)
            removeEventListener('resize', refit)
            layer.style.pointerEvents = 'none'
            if (document.activeElement && layer.contains(document.activeElement)) document.activeElement.blur()
            onclose?.(!!now)
            if (now) return layer.remove()
            const from = y
            const o = getComputedStyle(shade).opacity, end = !soft && small(), was = getComputedStyle(panel)
            const shrink = end && [{ transform: was.transform === 'none' ? 'translate(0px,0px) scale(1)' : was.transform, opacity: was.opacity }, { opacity: was.opacity, offset: .6 }, { transform: end, opacity: 0 }]
            if (end) panel.classList.add('growing')
            for (const a of [...panel.getAnimations(), ...shade.getAnimations()]) a.cancel()
            move(shade, [{ opacity: o }, { opacity: 0 }], { duration: 240, easing: 'ease-out' })
            settle(soft ? panel.animate(fade, { duration: times.calm, direction: 'reverse', fill: 'both' })
                : end ? panel.animate(shrink, { duration: times.fall, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' })
                : move(panel, [{ transform: `translateY(${from}px)` }, { transform: `translateY(${travel()}px)` }],
                    { duration: full ? times.fall : 290, easing: 'cubic-bezier(.36,.02,.3,1)' }), false).then(() => layer.remove())
        },
    })
    return self
}

/* ------------------------------- dialogs ------------------------------ */

export const dialog = ({ title, message, actions, input, dark }) => new Promise(resolve => {
    const field = input ? h('input', { type: 'text', value: input.value ?? '', placeholder: input.placeholder ?? '', 'aria-label': title,
        dir: 'auto', maxLength: input.max ?? 80, autocapitalize: 'words', enterKeyHint: 'done' }) : null
    const missing = () => !!field && !input.optional && !field.value.trim()
    const finish = v => { resolve(v); self.close() } // the answer first: closing counts as none
    const card = h('div.dialog.glass' + (field ? '.name' : ''), { role: 'alertdialog' }, h('h3', title), message ? h('p', message) : null, field,
        h('div.actions' + (actions.length > 2 ? '.tall' : ''), actions.map(a => h('button', {
            type: 'button', className: a.danger ? 'danger' : a.cancel ? '' : 'main', disabled: !a.cancel && missing(),
            onclick: () => finish(a.cancel ? null : field ? field.value.trim() : a.value ?? true),
        }, a.label))))
    field?.addEventListener('keydown', e => { 
        if (e.key !== 'Enter' || e.isComposing || missing()) return
        e.preventDefault() // or it would also press the button that gets the focus next
        finish(field.value.trim())
    })
    field?.addEventListener('input', () => { $('.main', card).disabled = missing() })
    const shade = h('div.scrim')
    const layer = h('div.layer.center' + (dark ? '.dark' : dark === false ? '.light' : ''), shade, card)
    root().append(layer)
    move(shade, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 })
    move(card, [{ transform: 'scale(1.14)', opacity: 0 }, { transform: 'none', opacity: 1 }], { spring: [.32, .9] })
    if (field) setTimeout(() => { field.focus(); field.setSelectionRange(field.value.length, field.value.length) }, 80)
    const self = push({
        close(now) {
            if (self.closed) return
            self.closed = true
            drop(self)
            resolve(null)
            layer.style.pointerEvents = 'none'
            if (now) return layer.remove()
            move(shade, [{ opacity: 1 }, { opacity: 0 }], { duration: 160 })
            settle(move(card, [{ opacity: 1 }, { opacity: 0 }], { duration: 160 }), false).then(() => layer.remove())
        },
    })
})
export const confirm = (title, message, label, danger = true) =>
    dialog({ title, message, actions: [{ label: 'Cancel', cancel: true }, { label, danger }] })

let toastEl
/** A short message at the foot of the screen; returns a function that ends it early. */
export const toast = (text, ic, { stay = 2100 } = {}) => {
    toastEl?.remove()
    const el = toastEl = h('div.toast.glass', { role: 'alert' }, ic ? iconEl(ic) : null, h('span', text))
    root().append(el)
    move(el, [{ transform: 'translate(-50%,24px) scale(.92)', opacity: 0 }, { transform: 'translate(-50%,0)', opacity: 1 }], { spring: [.4, .8] })
    const close = () => {
        clearTimeout(timer)
        settle(move(el, [{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%,10px)' }], { duration: 220 }), false)
            .then(() => el.remove())
    }
    const timer = setTimeout(close, stay)
    return close
}

let noticeEl
/** A message in the middle of the screen, with a sign, a word and a sentence. It never takes a touch. */
export const notice = (ic, title, text) => {
    noticeEl?.remove()
    const el = noticeEl = h('div.told', { role: 'alert' }, iconEl(ic), h('b', title), h('p', text))
    root().append(el)
    const [come, stay, go] = [200, 1400, 300], all = come + stay + go
    el.animate([{ opacity: 0 }, { opacity: 1, offset: come / all }, { opacity: 1, offset: (come + stay) / all }, { opacity: 0 }], { duration: all, fill: 'both' })
        .finished.then(() => el.remove(), () => {})
}

/* ------------------------------- controls ----------------------------- */

/** Horizontal slider; calls oninput while dragging and onchange at the end. */
export const slider = ({ value = 0, min = 0, max = 1, step = 0, label = '', oninput, onchange, cls = '' }) => {
    const fill = h('div.fill'), thumb = h('div.thumb')
    const track = h('div.track', fill)
    const el = h('div.slider' + (cls && '.' + cls), { role: 'slider', tabIndex: 0, 'aria-label': label,
        'aria-valuemin': min, 'aria-valuemax': max }, track, thumb)
    const set = v => {
        value = Math.max(min, Math.min(max, step ? Math.round((v - min) / step) * step + min : v))
        const p = (value - min) / (max - min || 1)
        el.style.setProperty('--p', p)
        el.setAttribute('aria-valuenow', +value.toFixed(3))
    }
    set(value)
    let grab = null, upright = false
    const where = e => upright ? e.clientY : e.clientX
    el.addEventListener('pointerdown', e => {
        const box = el.getBoundingClientRect(), inset = 14
        const from = (upright ? box.top : box.left) + inset, way = (upright ? box.height : box.width) - 2 * inset
        const at = from + way * ((value - min) / (max - min || 1))
        // grabbing near the thumb keeps the offset; elsewhere it jumps there
        grab = { from, way, off: Math.abs(where(e) - at) < 30 ? where(e) - at : 0, moved: false }
        el.setPointerCapture(e.pointerId)
        el.classList.add('active')
        if (!grab.off) go(e)
    })
    const go = e => {
        const { from, way, off } = grab
        const before = value
        set(min + (where(e) - off - from) / way * (max - min))
        if (value !== before) {
            if (step) haptic()
            oninput?.(value)
        }
    }
    el.addEventListener('pointermove', e => { if (grab) { grab.moved = true; go(e) } })
    const up = () => {
        if (!grab) return
        grab = null
        el.classList.remove('active')
        onchange?.(value)
    }
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.follow = v => { if (!grab) set(v) } // moved from outside
    el.addEventListener('keydown', e => {
        const d = { ArrowLeft: -1, ArrowDown: upright ? 1 : -1, ArrowRight: 1, ArrowUp: upright ? -1 : 1 }[e.key]
        if (!d) return
        e.preventDefault()
        e.stopPropagation()
        set(value + d * (step || (max - min) / 20))
        oninput?.(value)
        onchange?.(value)
    })
    el.set = set
    /** Standing, it begins at the top. */
    el.stand = on => {
        upright = on
        el.classList.toggle('upright', on)
        el.setAttribute('aria-orientation', on ? 'vertical' : 'horizontal')
    }
    Object.defineProperty(el, 'value', { get: () => value })
    return el
}

export const toggle = (on, onchange, label) => {
    const b = h('button.switch', { type: 'button', role: 'switch', 'aria-checked': on, 'aria-label': label })
    b.addEventListener('click', () => {
        on = !on
        b.setAttribute('aria-checked', on)
        haptic()
        onchange(on)
    })
    b.set = v => { on = v; b.setAttribute('aria-checked', on) }
    return b
}

/** With `quiet`, a tap makes no vibration of its own, and `onpick` also hears a tap on the present one. */
export const segmented = (names, index, onpick, { label, quiet } = {}) => {
    const pill = h('div.pill')
    const el = h('div.segmented', { role: 'tablist', 'aria-label': label, style: { '--n': names.length, '--i': index } }, pill,
        names.map((n, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': i === index,
            onclick: () => { if (i === index && !quiet) return; set(i); if (!quiet) haptic(); onpick(i) } }, n)))
    const set = i => {
        index = i
        el.style.setProperty('--i', i)
        el.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-selected', j === i))
    }
    return el
}

/** The menu of pickRow(): [id, name] of each, the chosen one with a check mark, and a line below them. */
export const pickMenu = (list, chosen, pick, note) => ({ roomy: true, width: 262, items: [
    ...list.map(([id, name]) => ({ label: name, checked: id === chosen, action: () => pick(id) })),
    ...note ? ['-', { el: h('p.menu-note', note) }] : []] })
/** One of a few, in a menu at the end of the row. note: a line below them. */
export const pickRow = (label, list, chosen, pick, note) => {
    const said = h('em'), end = h('span.pick-end', said, iconEl('down'))
    const show = () => { said.textContent = list.find(([id]) => id === chosen())[1] }
    show()
    return h('button.set-row', { type: 'button', 'aria-haspopup': 'menu', onclick: () => {
        haptic()
        menu({ anchor: end, ...pickMenu(list, chosen(), id => { pick(id); show() }, note) })
    } }, h('span', label), end)
}

/** Buttons, one of them chosen: all is id -> button. With a keyboard they are one stop, and the arrows choose. */
export const choice = (spec, label, all, chosen, onpick) => {
    const ids = Object.keys(all), buttons = Object.values(all)
    const mark = () => buttons.forEach((b, i) => {
        const on = ids[i] === chosen()
        b.setAttribute('aria-checked', on)
        b.tabIndex = on ? 0 : -1
    })
    const pick = i => { haptic(); onpick(ids[i]); mark() }
    buttons.forEach((b, i) => {
        b.type = 'button'
        b.setAttribute('role', 'radio')
        b.addEventListener('click', () => pick(i))
    })
    mark()
    return h(spec, { role: 'radiogroup', 'aria-label': label, onkeydown: e => {
        const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
        if (!way) return
        e.preventDefault()
        const i = (buttons.indexOf(document.activeElement) + way + buttons.length) % buttons.length
        pick(i)
        buttons[i].focus()
    } }, buttons)
}

const SLOW = 3, BRAKE = 6.7, PUSH = 60 // rows per second from which it brakes; rows per second, per second
const COAST = .5 // seconds in which a free spin loses two thirds of its speed
const GLIDE = 250, AHEAD = .15 // up to so many rows per second the browser moves them; seconds it knows in advance
/**
 * A drum of numbers to turn. `onrest` hears the number as soon as the wheel stands still.
 * text: what stands on a row; off: is this row only shown? The wheel turns back from it.
 */
export const wheel = ({ min = 1, max, value, label, text = String, say = text, off = () => false, onrest }) => {
    const STEP = .431, R = 1 / Math.sin(STEP) // the angle between two rows, and the radius of the drum in rows
    const drum = h('div.drum')
    const el = h('div.wheel', { tabIndex: 0, role: 'spinbutton', 'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max }, h('div.wheel-band'), drum)
    const rows = new Map() // only the few that can be seen
    let pos = value, shown = value, frame = 0, grab = null, idle = 0, aim = value
    const glides = new Map() // the rows that the browser is moving
    const clamp = v => Math.max(min, Math.min(max, v))
    const row = () => el.clientHeight / 5
    // how a row looks that is d rows away from the middle
    const face = d => {
        const a = d * STEP, far = Math.abs(d)
        return {
            transform: `translateY(calc(${(R * Math.sin(a)).toFixed(3)} * var(--row))) scaleY(${Math.cos(a).toFixed(3)})`,
            opacity: (far < 1 ? 1 - .52 * far : Math.max(0, .48 - .26 * (far - 1))).toFixed(3),
        }
    }
    const make = n => {
        let r = rows.get(n)
        if (!r) { rows.set(n, r = h('div' + (off(n) ? '.off' : ''), text(n))); drum.append(r) }
        return r
    }
    const count = () => {
        const mid = clamp(Math.round(pos))
        if (mid !== shown) {
            shown = mid
            haptic('wheel')
        }
        el.setAttribute('aria-valuenow', shown)
        el.setAttribute('aria-valuetext', say(shown))
    }
    const paint = () => {
        count()
        for (const [n, r] of rows) if (Math.abs(n - pos) >= 3) { r.remove(); rows.delete(n) }
        for (let n = Math.max(min, Math.ceil(pos - 2.99)); n <= Math.min(max, pos + 2.99); n++) Object.assign(make(n).style, face(n - pos))
    }
    // Android's web view gives a script 60 pictures a second on every screen. What the browser moves by
    // itself runs as fast as the screen: it gets each row's way through the drum shortly before the row
    // comes up. `at` tells the place after so many seconds of the run.
    const glide = (at, total, side) => {
        const when = p => { // the moment at which the wheel gets to a place
            let a = 0, b = total
            for (let i = 0; i < 20; i++) { const mid = (a + b) / 2; if ((at(mid) - p) * side < 0) a = mid; else b = mid }
            return b
        }
        let next = null
        return (t, now) => {
            next ??= side > 0 ? Math.ceil(pos - 3) : Math.floor(pos + 3)
            const last = clamp(at(total) + 3 * side)
            for (; (last - next) * side >= 0; next += side) {
                if (next < min || next > max) continue
                const n = next, comes = when(n - 3 * side)
                if (comes > t + AHEAD) break
                const from = Math.max(t, comes), left = total - t, goes = when(n + 3 * side), moves = []
                const mark = s => { const f = face(Math.max(-3, Math.min(3, n - at(s)))); moves.push({ offset: Math.min(1, (s - t) / left), ...f }) }
                if (from > t) moves.push({ offset: 0, ...face(3 * side) })
                // three marks for every row the wheel turns, and never more than 16 ms without one
                for (let s = from; s < goes; s += Math.min(.016, .0003 / Math.max(1e-6, Math.abs(at(s + .001) - at(s))))) mark(s)
                mark(goes)
                if (goes < total) moves.push({ ...moves[moves.length - 1], offset: 1 })
                const move = make(n).animate(moves, { duration: left * 1000, fill: 'both' })
                move.startTime = now
                glides.set(n, move)
            }
            for (const n of glides.keys()) if ((n - pos) * side < -4) { glides.delete(n); rows.get(n).remove(); rows.delete(n) }
        }
    }
    const halt = () => {
        cancelAnimationFrame(frame)
        frame = 0
        if (!glides.size) return
        for (const g of glides.values()) g.cancel()
        glides.clear()
        paint()
    }
    /** The row to stand on: the nearest one that can be chosen. */
    const allowed = n => {
        for (let d = 0; d <= max - min; d++) for (const to of [n - d, n + d]) if (to >= min && to <= max && !off(to)) return to
        return n
    }
    const rest = (now = calm.matches) => {
        halt()
        const to = allowed(shown)
        if (to !== shown && !now) return run(to)
        pos = to
        paint()
        if (value !== shown) { value = shown; onrest?.(value) }
    }
    // Runs out freely, and brakes softly and evenly onto a number once it is slow: half a row before the
    // end, where the last tick is, 2.6 rows a second are left, and those take 0.4 s to stop.
    const run = (to, speed = 0) => {
        halt()
        aim = to = clamp(to)
        const from = pos, way = Math.abs(to - from), side = Math.sign(to - from)
        const v = Math.max(0, speed * side), parts = [] // [seconds, rows covered after t seconds]
        if (v > SLOW && way > SLOW ** 2 / 2 / BRAKE) {
            const free = (way - SLOW ** 2 / 2 / BRAKE) / (v - SLOW)
            parts.push([free * Math.log(v / SLOW), t => free * v * (1 - Math.exp(-t / free))], [SLOW / BRAKE, t => SLOW * t - BRAKE * t * t / 2])
        } else if (v * v / 2 / BRAKE >= way) parts.push([v ? 2 * way / v : 0, t => v * t - v * v / way * t * t / 4])
        else { // too slow to get there: a little push, an even stretch, the same landing
            const top = Math.min(Math.max(v, 5, way * 3), Math.sqrt((way + v * v / 2 / PUSH) / (1 / 2 / PUSH + 1 / 2 / BRAKE)))
            const push = (top - v) / PUSH, even = (way - (top * top - v * v) / 2 / PUSH - top * top / 2 / BRAKE) / top
            parts.push([push, t => v * t + PUSH * t * t / 2], [even, t => top * t], [top / BRAKE, t => top * t - BRAKE * t * t / 2])
        }
        const total = parts.reduce((sum, [time]) => sum + time, 0)
        const at = t => {
            let gone = 0
            for (const [time, f] of parts) {
                if (t < time) return from + side * (gone + f(t))
                gone += f(time)
                t -= time
            }
            return to
        }
        let t0, moving
        const step = now => {
            const t = (now - (t0 ??= now)) / 1000
            pos = at(t)
            if (t >= total) { count(); return rest() }
            if (moving) count()
            else {
                paint()
                if (Math.abs(at(t + .01) - pos) <= GLIDE / 100) moving = glide(at, total, side)
            }
            moving?.(t, now)
            frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
    }
    // to a number that was tapped or typed; far away it starts fast
    const turn = n => {
        n = clamp(n)
        if (calm.matches) { pos = n; paint(); return rest() }
        const way = n - pos
        run(n, Math.sign(way) * (SLOW + Math.max(0, Math.abs(way) - 1) / .07))
    }
    // let go at so many rows a second
    const release = v => {
        const s = Math.sign(v), fast = Math.max(0, Math.abs(v) - SLOW), stop = Math.min(Math.abs(v), SLOW) ** 2 / 2 / BRAKE
        let to = Math.round(pos + s * (fast * COAST + stop))
        if (Math.abs(v) > 1.5 && (to - pos) * s < stop / 2) to += s // never back against the hand
        run(to, v)
    }
    el.addEventListener('pointerdown', e => {
        if (e.button) return
        grab = { y: e.clientY, pos, spun: !!frame, moved: false, trail: [[e.timeStamp, e.clientY]] }
        halt()
        el.setPointerCapture(e.pointerId)
    })
    el.addEventListener('pointermove', e => {
        if (!grab) return
        if (!grab.moved) {
            const way = e.clientY - grab.y
            if (Math.abs(way) < 4) return
            grab.moved = true
            grab.y += 4 * Math.sign(way) // counts from here, or the wheel would jump by those 4
        }
        const p = grab.pos - (e.clientY - grab.y) / row(), end = clamp(p)
        pos = end + (p - end) / 3 // gives a little at both ends
        grab.trail.push([e.timeStamp, e.clientY])
        while (grab.trail.length > 2 && e.timeStamp - grab.trail[0][0] > 90) grab.trail.shift()
        paint()
    })
    const up = e => {
        const g = grab
        grab = null
        if (!g) return
        if (!g.moved) {
            const r = el.getBoundingClientRect(), y = (e.clientY - r.top - r.height / 2) / row() / R
            return g.spun || e.type !== 'pointerup' ? run(Math.round(pos)) : turn(shown + Math.round(Math.asin(Math.max(-1, Math.min(1, y))) / STEP))
        }
        const [t0, y0] = g.trail[0], held = e.timeStamp - g.trail[g.trail.length - 1][0] > 60
        release(held ? 0 : (y0 - e.clientY) / Math.max(1, e.timeStamp - t0) / row() * 1000)
    }
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', e => {
        e.preventDefault()
        halt()
        pos = clamp(pos + e.deltaY * (e.deltaMode ? 33 : 1) / 60)
        paint()
        clearTimeout(idle)
        idle = setTimeout(() => run(Math.round(pos)), 110)
    }, { passive: false })
    el.addEventListener('keydown', e => {
        const n = frame ? aim : shown // keys pressed quickly add up
        const to = { ArrowUp: n + 1, ArrowRight: n + 1, ArrowDown: n - 1, ArrowLeft: n - 1, PageUp: n + 10, PageDown: n - 10, Home: min, End: max }[e.key]
        if (to === undefined) return
        e.preventDefault()
        e.stopPropagation()
        turn(to)
    })
    /** Stands still at once, with the number that is in the middle. */
    el.stop = () => { clearTimeout(idle); grab = null; rest(true) }
    /** Other rows can be chosen now, or there are more or fewer of them. */
    el.refresh = (last = max) => {
        max = last
        el.setAttribute('aria-valuemax', max)
        for (const [n, r] of rows) if (n > max && !glides.has(n)) { r.remove(); rows.delete(n) } else r.classList.toggle('off', off(n))
        if (frame || grab) return // it looks for its row when it comes to rest
        if (pos > max || off(shown)) run(allowed(clamp(shown)))
        else paint()
    }
    paint()
    return el
}

/** Calls back after the finger has rested on an element. */
export const longPress = (el, f, ms = 420) => {
    let timer = 0, sx = 0, sy = 0
    const stop = () => { clearTimeout(timer); timer = 0 }
    el.addEventListener('pointerdown', e => {
        if (e.button) return
        sx = e.clientX
        sy = e.clientY
        stop()
        delete el.dataset.held // a touch that is held brings no click
        timer = setTimeout(() => {
            timer = 0
            el.dataset.held = '1'
            haptic('heavy')
            f(e)
        }, ms)
    })
    el.addEventListener('pointermove', e => { if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) stop() })
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, stop)
    el.addEventListener('contextmenu', e => e.preventDefault())
    // the click that ends a long press is not a tap
    el.addEventListener('click', e => {
        if (!el.dataset.held) return
        delete el.dataset.held
        e.stopImmediatePropagation()
        e.preventDefault()
    }, true)
}

export const copyText = async text => {
    if (native) { native.copy(text); return true }
    try { await navigator.clipboard.writeText(text); return true } catch { /* blocked: fall back */ }
    const t = h('textarea', { value: text, style: { position: 'fixed', opacity: 0 } })
    document.body.append(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    return ok
}
