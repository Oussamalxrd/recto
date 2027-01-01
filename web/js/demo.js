// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// "Show Me", on the page What's New: a small screen on which a finger shows how something is done. What it does stands in demos.js,
// step by step; here are the parts it is drawn with, and the player. They are Recto's own, the menu, the sheet, the card, the
// clock, in the reader's theme, so a demonstration always looks like the real thing. Nothing on the small screen can be touched,
// and nothing is written down: no book, no minute, no setting. It needs neither a dictionary nor the internet.
import { db, books } from './store.js'
import { system } from './system.js'
import { off } from './trial.js'
import { h, fill, button, haptic, sheet, sheetCard, halfOf, menuCard, menuComes, menuGoes, pickRow, pickMenu, move, calm } from './ui.js'
import { DEMOS, storyOf } from './demos.js'
import { ROOM } from './passagemenu.js'
import { entryCard, results, furtherWays, switchOf } from './lookup.js'
import { rowOf, cardOf, weighs } from './dictionaries.js'
import { shelf } from './dictionary/shelf.js'
import { languageFor, partsOfId, nameOf, titleOf } from './dictionary/languages.js'
import { mostlyRight } from './direction.js'
import { resolveStyle, fontStack } from './engine/style.js'
import { layOut, LOW } from './engine/metrics.js'
import { Selection } from './engine/marks.js'
import { Pair, phoneBar, TOP, TOP_NOTE, READING, SIDE, WIDE, TIME, BATTERY } from './topbar.js'
import { parts, seat, timeOf } from './clock.js'
import { settingsPage, percentRow } from './settings.js'

/** In milliseconds. Change it here. */
const TIMES = {
    start: 350,  // before the finger comes
    way: 620,    // from one place to the next
    press: 170,  // a tap
    hold: 520,   // a finger that stays on a word
    rest: 1100,  // after a step, to read its line
    last: 1700,  // after the last one
    still: 3000, // with "reduce motion": each picture
}
const LEAST = { W: 340, H: 470 }, MOST = { W: 430, H: 760 } // of the small screen, in its own px; with less room it is drawn smaller
const LINE = 25.5 // px, of the page of a book
const STATUS = 36 // px the phone keeps for its bar on it
const wait = ms => new Promise(r => setTimeout(r, ms))
const between = (a, v, b) => Math.max(a, Math.min(b, v))

const ICONS = '<svg viewBox="0 0 62 14" width="62" height="14" fill="currentColor" aria-hidden="true"><path d="M0 10h2.6v3H0zM4 7.5h2.6V13H4zM8 4.8h2.6V13H8zM12 2h2.6v11H12z"/>'
    + '<path d="M27 12.6l2.4-3a3.7 3.7 0 0 0-4.8 0zM22.8 7.4l1.1 1.3a4.9 4.9 0 0 1 6.2 0l1.1-1.3a6.6 6.6 0 0 0-8.4 0zM20.4 4.5l1.1 1.3a8.7 8.7 0 0 1 11 0l1.1-1.3a10.4 10.4 0 0 0-13.2 0z"/>'
    + '<path d="M40.5 2.5h16a2.5 2.5 0 0 1 2.5 2.5v4.5a2.5 2.5 0 0 1-2.5 2.5h-16A2.5 2.5 0 0 1 38 9.5V5a2.5 2.5 0 0 1 2.5-2.5zM60 5.5c.8.3 1.3 1 1.3 1.8s-.5 1.5-1.3 1.8z"/></svg>'
const NEWS = '<svg viewBox="0 0 44 14" width="44" height="14" fill="currentColor" aria-hidden="true"><path d="M1.5 2.5h11v7.5H7l-3 2.8V10H1.5z"/><path d="M18 3h12v8.5H18zM19.4 4.6L24 8l4.6-3.4z" fill-rule="evenodd"/><circle cx="38" cy="7.3" r="4.6"/></svg>'

/** The small screen. */
class Stage {
    #here = new Map() // part -> how it goes again
    #spot = null

    constructor(demo, { w, h: height }, still) {
        this.demo = demo
        this.still = still
        this.k = Math.min(1, w / LEAST.W, height / LEAST.H)
        this.H = Math.min(MOST.H, height / this.k)
        this.W = Math.min(MOST.W, w / this.k, Math.max(LEAST.W, this.H * .8))
        this.dot = h('i')
        this.finger = h('div.demo-finger', this.dot)
        this.screen = h('div.demo-screen', { inert: true, style: { width: this.W + 'px', height: this.H + 'px', transform: `scale(${this.k})` } }, this.finger)
        this.el = h('div.demo-frame', { style: { width: this.W * this.k + 'px', height: this.H * this.k + 'px' } }, this.screen)
    }
    /** Once it is on the page and can be measured. */
    begin() {
        this.#put(this.demo.scene(this))
        for (const name of this.demo.start ?? []) this.#show(name, true)
    }

    /* ----- what can be on it: each gives back { el, come, go }, or only its element ----- */

    #put(el) { if (!el.isConnected) this.finger.before(el); return el }
    #layer(...kids) { return this.#put(h('div.layer' + (this.dark === undefined ? '' : this.dark ? '.dark' : '.light'), kids)) }

    /** A page of a book in the reader's theme and font, but in the normal size. text: demos.js. */
    page(language, { title, before, word, after, more }) {
        const right = mostlyRight(before), letters = right ? 'arabic' : 'latin', { W, H } = this
        const s = resolveStyle({ ...db.prefs, size: 3 }, system.dark, letters)
        const m = this.metrics = layOut({ W, H: Math.max(H, LOW), sat: 0, sab: 0, paged: true, style: { ...s, margin: 10 } })
        this.dark = s.dark
        this.right = right
        this.night = s.night
        for (const [name, v] of [['--sat', '0px'], ['--paper', s.bg], ['--muted', s.muted], ['--soft', s.soft], ['--low', s.low]]) this.screen.style.setProperty(name, v)
        this.text = h('div.demo-text', { lang: language, dir: right ? 'rtl' : 'ltr', style: { top: m.top + 'px', left: m.mx + 'px', right: m.mx + 'px',
            'font-family': fontStack(s.font, letters), 'font-weight': s.bold ? 600 : 400, height: Math.floor((H - m.top - 34) / LINE) * LINE + 'px', 'line-height': LINE + 'px', 'text-align': s.justify === false ? 'start' : 'justify' } },
        h('p', before, h('span', { 'data-at': 'word' }, word), after), more.map(t => h('p', t)))
        this.sheet = h('div.demo-leaf', h('div.demo-title', { dir: 'auto', style: { top: m.head + 'px' } }, title), this.text)
        return h('div.demo-page' + (s.dark ? '.dark' : '.light'), { style: { '--ink': s.fg, background: s.bg } }, this.sheet)
    }
    marks(at) {
        const place = this.sheet.getBoundingClientRect(), r = this.#target(at).getBoundingClientRect(), { k } = this, sel = new Selection(null, {})
        sel.start({ el: this.sheet, frame: this.text, rects: () => [{ x: (r.left - place.left) / k, y: (r.top - place.top) / k, w: r.width / k, h: r.height / k }] }, 0, { a: 0, b: 1 })
        this.marked = sel
        return { go: () => sel.clear() }
    }

    /** Where menu() would open it. */
    #menu(r, { width, items, roomy }) {
        const { panel, show } = menuCard({ width, roomy }), { W, H } = this
        show(items)
        const layer = this.#layer(panel), pw = panel.offsetWidth, ph = panel.offsetHeight
        const up = H - r.bottom < ph + 16 && r.top > H - r.bottom, mid = (r.left + r.right) / 2, x = between(10, mid > W / 2 ? r.right - pw : r.left, W - pw - 10)
        Object.assign(panel.style, { left: x + 'px', top: between(6, up ? r.top - ph - 8 : r.bottom + 8, H - ph - 8) + 'px', transformOrigin: `${between(20, mid - x, pw - 20)}px ${up ? ph : 0}px` })
        return { el: layer, come: () => menuComes(panel), go: () => menuGoes(panel) }
    }
    menu(at, card) {
        const r = this.#rect(this.#target(at))
        return this.#menu({ ...r, top: r.top - ROOM.above, bottom: r.bottom + ROOM.below }, card)
    }
    /** The menu of a row in Settings. */
    pick(label, chosen) {
        const [list, note] = label === 'Top Bar' ? [TOP, TOP_NOTE] : [READING]
        return this.#menu(this.#rect(this.#target(label).querySelector('.pick-end')), pickMenu(list, chosen, () => {}, note))
    }

    #answer(id, { word, found, source, explained }) {
        const lang = languageFor(id)
        return results(entryCard, lang, { meta: { source: !explained?.[id] ? source : lang.explained === 'fr' ? 'Wiktionnaire' : 'Wiktionary' } }, { word, list: explained?.[id] ?? found })
    }
    /** The panel of Look Up with what was found, at the height it rests at. ids: of several dictionaries, for the switch between them. */
    lookUp(code, text, ids) {
        const { word } = text, { H } = this, which = ids && switchOf(ids, code, () => {})
        which?.querySelectorAll('button').forEach((b, i) => { b.dataset.at = ids[i] })
        this.marked?.hold()
        const { panel, bar } = sheetCard({ title: word, size: 'half', cls: 'lookup.resting', left: h('button', { hidden: true }), right: button('close', 'Close', null, 'round.fill'),
            body: h('div.pad.finds', which ? h('div.which', which) : null, h('div.answer', this.#answer(code, text)), furtherWays(word)) })
        const head = bar.querySelector('.title')
        head.dir = 'auto'
        if (mostlyRight(word)) head.lang = 'ar'
        panel.style.setProperty('--z', 1)
        const shade = h('div.scrim'), layer = this.#layer(shade, panel), home = panel.offsetHeight - halfOf(H)
        layer.style.setProperty('--scrim', `rgba(0,0,0,${this.night ? .5 : .2})`)
        panel.style.transform = `translateY(${home}px)`
        // as in the reader, the page moves aside if the panel would cover the word
        const lift = Math.max(0, this.#rect(this.#target('word')).bottom + 14 - (H - halfOf(H)))
        if (lift) this.sheet.style.translate = `0 ${-lift}px`
        return { el: layer, come: () => {
            move(shade, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' })
            move(panel, [{ transform: `translateY(${H + 40}px)` }, { transform: `translateY(${home}px)` }], { spring: [.44, .92] })
            if (lift) move(this.sheet, [{ translate: 'none' }, { translate: `0 ${-lift}px` }], { spring: [.44, .92] })
        } }
    }

    /** The same panel after a tap on its switch. */
    explain(ids, id, text) {
        const panel = this.screen.querySelector('.sheet.lookup'), which = panel.querySelector('.segmented')
        which.style.setProperty('--i', ids.indexOf(id))
        which.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', ids[i] === id))
        fill(panel.querySelector('.answer'), this.#answer(id, text))
        return {}
    }
    /** The page Dictionaries, at the card of a language that has its own one already. */
    dictionaries(code) {
        const note = id => h('small', weighs(shelf.of(id).size)), act = (id, label, cls) => h('div.does', h('button' + cls, { type: 'button', 'data-at': 'get ' + id }, label))
        const card = cardOf(shelf.allOf(code).map(id => id === code ? rowOf(titleOf(id), false, note(id), act(id, 'Delete', '.away')) : rowOf(nameOf(partsOfId(id).into), shelf.of(id).beta, note(id), act(id, 'Download', '.main'))))
        const { panel } = sheetCard({ title: 'Dictionaries', size: 'large', left: button('left', 'Back', null, 'round'), right: button('close', 'Close', null, 'round'), body: h('div.pad.dictionaries', card) })
        return this.#layer(h('div.scrim'), panel)
    }
    /** One that has been downloaded. */
    got(id) {
        const b = this.#target('get ' + id)
        b.textContent = 'Delete'
        b.className = 'away'
        return {}
    }

    /** The page Settings, at the rows for clock and battery. They stand as at the start, whatever the reader has chosen. */
    settings(label, chosen) {
        this.screen.style.setProperty('--sat', STATUS + 'px')
        const row = (name, list) => pickRow(name, list, () => name === label ? chosen : list[0][0], () => {})
        const page = settingsPage(() => {}, () => {}), card = h('div.card', phoneBar.canHide ? row('Top Bar', TOP) : null, percentRow(true, () => {}), row('While Reading', READING))
        const own = [...page.querySelectorAll('.set-row')].find(r => r.firstChild.textContent === 'While Reading')?.closest('.card')
        if (own) own.replaceWith(card)
        else page.prepend(card)
        const { panel, scroller } = sheetCard({ title: 'Settings', size: 'large', cls: 'account-page', left: button('left', 'Back', null, 'round'), right: button('close', 'Close', null, 'round'), body: h('div.account', page) })
        const el = this.#layer(h('div.scrim'), panel)
        scroller.scrollTop = card.offsetTop - scroller.offsetTop - 6
        return el
    }
    get #status() { return { hour: 18, minute: 24, h24: phoneBar.h24, level: 75, charging: false, percent: true } }
    /** A bar as any phone has it, with the icons that Recto's own leaves out. */
    phoneBar() {
        return this.#layer(h('div.demo-bar', h('b', timeOf(this.#status).text), h('span', { html: NEWS }), h('span', { html: ICONS })))
    }
    topBar(choice) {
        const bar = new Pair('topbar'), now = this.#status, on = parts(choice, now), y = STATUS / 2
        bar.el.classList.add('on')
        bar.el.classList.toggle('white', system.dark)
        bar.write(seat({ W: this.W, y, h: 16, left: SIDE, right: SIDE, clock: on.clock && WIDE.time, battery: on.battery && WIDE.battery }), y, now)
        return this.#layer(bar.el)
    }
    marginBar(choice) {
        const bar = new Pair('marginbar'), now = this.#status, on = parts(choice, now), m = this.metrics, y = m.head - 1, side = m.mx - 6
        bar.el.classList.add('on')
        bar.write(seat({ W: this.W, y, h: 14, left: side, right: side, clock: on.clock && TIME, battery: on.battery && BATTERY }), y, now)
        return this.#layer(bar.el)
    }

    /* ----- what can happen on it ----- */

    #show(name, now = this.still) {
        const made = this.demo.parts[name](this), part = made.nodeType ? { el: this.#put(made) } : made
        this.#here.set(name, part)
        if (now) return
        if (part.come) part.come()
        else if (part.el) move(part.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' })
    }
    #hide(name) {
        const { el, go } = this.#here.get(name)
        this.#here.delete(name)
        const gone = go?.()
        if (!el) return
        if (this.still) return el.remove()
        if (!gone) move(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 250, easing: 'ease-out' })
        setTimeout(() => el.remove(), 250)
    }

    /** A place by its name, or by the words on a row or a button. The one on top counts. */
    #target(name) {
        const el = this.screen.querySelector(`[data-at="${name}"]`)
            ?? [...this.screen.querySelectorAll('.item, .set-row')].findLast(b => (b.querySelector('.txt') ?? b.querySelector('span')).textContent === name)
        if (!el) throw new Error(`nothing on the stage is called ${name}`)
        return el
    }
    /** Where something is, in the px of the small screen. */
    #rect(el) {
        const o = this.screen.getBoundingClientRect(), r = el.getBoundingClientRect(), { k } = this
        return { left: (r.left - o.left) / k, right: (r.right - o.left) / k, top: (r.top - o.top) / k, bottom: (r.bottom - o.top) / k }
    }

    async #go(x, y, ms = TIMES.way) {
        const at = ([a, b]) => `translate(${a}px,${b}px)`, to = [x, y], from = this.#spot ?? [this.W * (this.right ? .15 : .85), this.H * .92]
        const first = !this.#spot
        this.#spot = to
        if (this.still) { Object.assign(this.finger.style, { transform: at(to), opacity: 1 }); return }
        move(this.finger, [{ transform: at(from), ...first && { opacity: 0 } }, { transform: at(to), opacity: 1 }], { duration: ms, easing: 'cubic-bezier(.45,.05,.25,1)' })
        await wait(ms)
    }
    async #press(ms) {
        if (this.still) return
        move(this.dot, [{ transform: 'none' }, { transform: 'scale(.76)' }], { duration: 120, easing: 'ease-out' })
        await wait(ms)
    }
    #lift() { if (!this.still) move(this.dot, [{ transform: 'scale(.76)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' }) }

    async act([what, a, b]) {
        if (what === 'show') this.#show(a)
        else if (what === 'hide') this.#hide(a)
        else if (what === 'write') this.#target(a).querySelector('em').textContent = b
        else if (what === 'away') {
            this.#spot = null
            if (this.still) this.finger.style.opacity = 0
            else move(this.finger, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 })
        } else if (what === 'pull') {
            const x = this.W * .5
            await this.#go(x, a)
            await this.#press(120)
            await this.#go(x, b, 420)
            this.#lift()
        } else {
            const el = this.#target(a), words = document.createRange()
            words.selectNodeContents(el.querySelector('.txt, .set-row > span') ?? el) // a row is tapped where its words are
            const r = this.#rect(words)
            await this.#go((r.left + r.right) / 2, (r.top + r.bottom) / 2)
            if (el.matches('.item')) el.classList.add('on')
            await this.#press(what === 'hold' ? TIMES.hold : TIMES.press)
            this.#lift()
        }
    }
}

/** In one line, if the dictionary for Look Up isn't on this device yet. */
const missing = async code => {
    try { await shelf.look() } catch { return null }
    const { here, offered } = shelf.of(code)
    return here || !offered || off ? null : `The first time, Recto offers you the ${nameOf(code)} dictionary to download.`
}

/** Opens a demonstration of demos.js. from: the button that was pressed, which gets the focus back. */
export const showMe = (id, from) => {
    haptic()
    const [last] = books().filter(b => b.opened).sort((a, b) => b.opened - a.opened)
    const demo = DEMOS[id]({ language: storyOf(last, navigator.language), phone: navigator.language, ownBar: phoneBar.canHide })
    const box = h('div.demo-stage', { 'aria-hidden': true }), list = h('ol.demo-steps', { tabIndex: -1, 'aria-label': 'Steps' }, demo.steps.map(s => h('li', h('span', s.say)))), note = h('p.quiet.demo-note', { hidden: true })
    let turn = 0, ended = false, size = null
    const mark = now => [...list.children].forEach((li, i) => {
        li.classList.toggle('now', i === now)
        if (i === now) li.setAttribute('aria-current', 'step')
        else li.removeAttribute('aria-current')
    })
    const build = still => {
        size = { w: box.clientWidth, h: box.clientHeight }
        const stage = new Stage(demo, size, still)
        fill(box, stage.el)
        stage.begin()
        return stage
    }
    const done = () => { ended = true; mark(-1); list.classList.add('end'); note.classList.add('on') }
    const play = async () => {
        const mine = ++turn, still = calm.matches, stage = build(still)
        const pause = async ms => { await wait(ms); return mine === turn }
        const run = async acts => { for (const a of acts ?? []) { await stage.act(a); if (mine !== turn) return false } return true }
        ended = false
        list.classList.remove('end')
        note.classList.remove('on')
        mark(0)
        if (!still && !await pause(TIMES.start)) return
        for (const [i, step] of demo.steps.entries()) {
            mark(i)
            if (!await run(step.do) || !await pause(still ? TIMES.still : i < demo.steps.length - 1 ? TIMES.rest : TIMES.last) || !await run(step.then)) return
        }
        done()
    }
    /** As it stands at the end, at once. */
    const finish = async () => {
        const mine = ++turn, stage = build(true)
        for (const s of demo.steps) for (const a of [...s.do, ...s.then ?? []]) { await stage.act(a); if (mine !== turn) return }
        done()
    }
    const again = () => { if (size) ended ? finish() : play() }
    const watch = new ResizeObserver(() => { if (size && box.clientHeight && (Math.abs(size.w - box.clientWidth) > 1 || Math.abs(size.h - box.clientHeight) > 1)) again() })
    const told = Promise.resolve(demo.note?.({ missing })).then(text => { if (text) { note.textContent = text; note.hidden = false } })
    const s = sheet({ title: demo.title, size: 'large', cls: 'demo', left: h('span'), header: box, body: [list, note],
        onopen: async () => {
            list.focus({ preventScroll: true }) // a screen reader begins with the steps
            await told
            if (s.closed) return
            play()
            watch.observe(box)
        },
        onclose: () => { turn++; size = null; watch.disconnect(); system.removeEventListener('change', again); if (from?.isConnected) from.focus({ preventScroll: true }) } })
    system.addEventListener('change', again)
    s.panel.append(h('div.foot-bar', h('button.wide', { type: 'button', onclick: () => { haptic(); play() } }, 'Again'),
        h('button.wide.main', { type: 'button', onclick: () => { haptic(); s.close() } }, 'Done')))
    return s
}
