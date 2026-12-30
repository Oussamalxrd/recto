// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Recto's own clock and battery, in the Android app. Android can only hide its whole bar and no single sign in it, so Recto
// hides that and draws what the reader wants to see: in its place (TopBar), or small on the line of a book's title (MarginBar).
// RectoActivity.java hides the bar and tells time, battery and cameras, and only as long as one of the two is wanted.
import { db, save } from './store.js'
import { h, native } from './ui.js'
import { timeOf, batterySaid, parts, seat, LOW } from './clock.js'

/** The rows in Settings, in their order. The first is what everybody has who never touched it. */
export const TOP = [['phone', 'Phone’s Bar'], ['both', 'Clock and Battery'], ['clock', 'Clock'], ['battery', 'Battery'], ['none', 'Nothing']]
export const TOP_NOTE = 'Swipe down to see the phone’s bar and its icons.'
export const READING = [['none', 'Nothing'], ['clock', 'Clock'], ['battery', 'Battery'], ['both', 'Clock and Battery']]
const chosen = (list, key) => list.some(([id]) => id === db.prefs[key]) ? db.prefs[key] : list[0][0]

/** { hour, minute, h24, level, charging, bar, own, holes }: bar, the phone's is to be seen; own, it can be hidden here at all;
 *  level is null without a battery. */
let now = native?.status ? JSON.parse(native.status()) : null
const all = [] // everything that shows it

export const phoneBar = {
    /** In a browser there is nothing to hide. Android 10 moves the page if its bar goes, so there it stays. */
    get canHide() { return !!now?.own },
    get canTell() { return !!now },
    get h24() { return now?.h24 ?? true },
    get top() { return this.canHide ? chosen(TOP, 'topBar') : 'phone' },
    get reading() { return this.canTell ? chosen(READING, 'readingBar') : 'none' },
    /** The charge as a number in the battery, or only the icon. A device without a battery has nothing to choose. */
    get percent() { return db.prefs.batteryPercent },
    get hasBattery() { return now?.level != null },
    choose(key, id) {
        db.prefs[key] = id
        save()
        this.start()
    },
    /** Android hides its bar or shows it, and listens to clock and battery only if somebody looks at them. */
    start() {
        if (!now) return
        const own = this.top !== 'phone'
        native.topBar(own, own || this.reading !== 'none')
        for (const x of all) x.draw()
    },
    /** From RectoActivity.java: another minute, another charge, or the phone's bar has come or gone. */
    tell(status) {
        now = status
        for (const x of all) x.draw()
    },
}

// A slim outline with the charge as a number in it, or filled as far as it is charged. The bolt stands small beside the number;
// without one it is cut out of the charge, and stands in the gap.
const BOLT = 'M2.15 -5.6L-4.45 .9H-1.05L-2.15 5.6L4.45 -.9H1.05Z'
let masks = 0
const batterySign = () => {
    const id = 'bolt-' + ++masks, big = 'transform="translate(11.8 6) scale(.86)"'
    return `<svg viewBox="0 0 26 12" aria-hidden="true"><mask id="${id}"><rect width="26" height="12" fill="#fff"/><path class="cut" ${big} d="${BOLT}"/></mask>`
        + '<rect class="shell" x=".5" y=".5" width="22.6" height="11" rx="3.6"/><path class="nub" d="M24.3 4.2c.8.3 1.2 1 1.2 1.8s-.4 1.5-1.2 1.8z"/>'
        + `<g class="filled"><g mask="url(#${id})"><rect class="charge" x="2" y="2" height="8" rx="2.2"/></g><path class="bolt" ${big} d="${BOLT}"/></g>`
        + `<g class="numbered"><text y="9.15" text-anchor="middle"></text><path class="bolt" transform="translate(18.9 6) scale(.5)" d="${BOLT}"/></g></svg>`
}

/** Clock and battery in boxes of a fixed size: another minute changes what is written in one and moves nothing. */
export class Pair {
    #was = ''

    constructor(cls) {
        this.time = h('div.time', { role: 'img' })
        this.battery = h('div.battery', { role: 'img', html: batterySign() })
        this.level = this.battery.querySelector('text')
        this.charge = this.battery.querySelector('.charge')
        this.el = h('div.' + cls, this.time, this.battery)
    }
    /** at: { clock, battery } from the left, null for one that isn't there; y: the middle of the line; now: the status to
     *  show, and percent, whether the charge stands there as a number. No live region, so that a screen reader finds both but isn't told every minute. */
    write(at, y, now) {
        const { time, battery, level, charge, el } = this
        const key = JSON.stringify([at, y, now.hour, now.minute, now.h24, now.level, now.charging, now.percent])
        if (key === this.#was) return
        this.#was = key
        el.style.setProperty('--y', y + 'px')
        for (const [box, x] of [[time, at.clock], [battery, at.battery]]) {
            box.classList.toggle('on', x !== null)
            if (x !== null) box.style.left = x + 'px'
        }
        const { text, said } = timeOf(now)
        if (time.textContent !== text) time.textContent = text
        time.setAttribute('aria-label', said)
        if (now.level == null) return
        const bolt = !!now.charging && now.level < 100 // beside 100 there is no room, and it is full
        level.textContent = now.level
        level.setAttribute('x', now.percent && bolt ? 9.3 : 11.8)
        battery.classList.toggle('percent', !!now.percent)
        battery.setAttribute('aria-label', batterySaid(now))
        battery.classList.toggle('low', now.level <= LOW)
        battery.classList.toggle('charging', now.percent ? bolt : !!now.charging)
        charge.setAttribute('width', Math.max(1.6, 19.6 * now.level / 100).toFixed(1))
    }
}

const inset = name => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0

export const WIDE = { time: 42, battery: 26 } // px, the boxes in the top bar: .topbar in app.css
export const SIDE = 18 // px from the edge of the screen: clear of its round corners

/** In the place of the phone's bar, over everything. As the phone's own, it takes the touches there: a finger that pulls the
 *  phone's bar down must not close the page under it as well. */
export class TopBar extends Pair {
    #book = false
    #controls = false

    constructor() {
        super('topbar')
        all.push(this)
        document.body.append(this.el)
        addEventListener('resize', () => this.draw())
    }
    /** A book is open: then it only comes with the controls. */
    set book(on) { this.#book = on; this.#controls = false; this.draw() }
    set controls(on) { this.#controls = on; this.draw() }
    /** Black or white, as the phone's; low: the red that can be read there. */
    look(dark, low) {
        this.el.classList.toggle('white', dark)
        this.el.style.setProperty('--low', low ?? null)
    }
    draw() {
        const { el } = this, sat = inset('--sat'), { top } = phoneBar
        const mine = top !== 'phone' && sat > 0 && (!this.#book || this.#controls)
        el.classList.toggle('mine', mine)
        el.classList.toggle('on', mine && !now.bar)
        if (!mine) return
        const on = parts(top, now)
        this.write(seat({ W: innerWidth, y: sat / 2, h: 16, left: Math.max(SIDE, inset('--sal') + 8), right: Math.max(SIDE, inset('--sar') + 8),
            clock: on.clock && WIDE.time, battery: on.battery && WIDE.battery, holes: now.holes }), sat / 2, { ...now, percent: phoneBar.percent })
    }
}

export const TIME = 36, BATTERY = 24 // px, the boxes in the margin: .marginbar in app.css
const ASIDE = 3600 // ms the phone's bar stays when it is pulled over a page

/** In a book: small, in the grey of the title and on its line. It lies over the paper and stands still while a page turns.
 *  Scrolling text has no title and runs up to the edge, so there it stands on a strip of paper where the phone's clock would be. */
export class MarginBar extends Pair {
    constructor(reader) {
        super('marginbar')
        all.push(this)
        this.reader = reader
        this.el.prepend(h('div.ground'))
        reader.root.querySelector('.guide').before(this.el) // the Line Guide dims it along with the title
    }
    get wanted() { return phoneBar.reading !== 'none' }
    /** Beside the ribbon of a bookmark, and as far in on the other side. */
    #side(m) { return Math.max(m.ribbon + 4, m.side + 8) }
    /** What the title leaves free on either side. Room for both, always: a battery that comes when it is low moves nothing. */
    keeps(m) { return this.wanted ? this.#side(m) + Math.max(TIME, BATTERY) + 10 : 0 }

    draw() {
        const { reader, el } = this, { metrics: m, flow, pager } = reader
        el.classList.toggle('on', this.wanted)
        if (!this.wanted || !m || !reader.stage?.loc) return
        const on = parts(phoneBar.reading, now), y = flow ? m.sat / 2 : m.head - 1, off = (m.full.W - m.W) / 2, side = off + this.#side(m)
        const at = seat({ W: m.full.W, y, h: 14, left: side, right: side, clock: on.clock && TIME, battery: on.battery && BATTERY, holes: now.holes })
        // a page that is all picture has no title, and what would lie on the picture isn't there either
        const v = pager?.view()
        if (v?.fixed && v.ready) for (const [k, w] of [['clock', TIME], ['battery', BATTERY]]) {
            const l = off + v.fx, t = v.fy
            if (at[k] !== null && at[k] + w > l && at[k] < l + v.vw * v.scale && y + 9 > t && y - 9 < t + v.vh * v.scale) at[k] = null
        }
        this.over = y - 8 < m.sat
        this.write(at, y, { ...now, percent: phoneBar.percent })
    }
    /** The phone's bar comes for a moment, and nobody tells when: where it would lie over this one, this one makes room. */
    stepAside() {
        if (!this.over || !this.wanted) return
        this.el.classList.add('aside')
        clearTimeout(this.timer)
        this.timer = setTimeout(() => this.el.classList.remove('aside'), ASIDE)
    }
}
