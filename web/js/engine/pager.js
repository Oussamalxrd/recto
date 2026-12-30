// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The paginated reading surface: keeps the current chapter and its neighbours
// laid out side by side, and turns pages with Curl, Slide (slide.js) or Fast Fade.
import { SectionView } from './section.js'
import { Snapshots } from './snapshot.js'
import { SheetRenderer, curlShape } from './curl.js'
import { Card, pictureOf } from './slide.js'
import { curlGrip, curlWay, farEnough, follow, levelling, SLIDE_NEED } from './motion.js'
import { mix, rgb01 } from './style.js'

const idle = globalThis.requestIdleCallback
    ? f => requestIdleCallback(f, { timeout: 600 }) : f => setTimeout(f, 60)
const same = (a, b) => a && b && a.s === b.s && a.k === b.k
const keyOf = p => p.s + ':' + p.k

export class Pager extends EventTarget {
    views = new Map()
    loc = null          // the page the reader is on, once every flight lands
    live = null         // the page shown by the DOM underneath
    flights = []
    #pictures = new Map() // of pages kept ready for turning: textures for the curl, canvases for everything else
    #pool = []
    #loading = new Map()
    #raf = 0
    #lastT = 0
    #epoch = 0

    constructor(host, book) {
        super()
        this.host = host
        this.book = book
        this.order = book.sections.filter(s => s.linear).map(s => s.index)
        this.strip = document.createElement('div')
        this.strip.className = 'strip'
        this.head = document.createElement('canvas')
        this.foot = document.createElement('canvas')
        this.head.className = 'hf hf-top'
        this.foot.className = 'hf hf-bottom'
        host.append(this.strip, this.head, this.foot)
        this.snaps = new Snapshots()
        try { this.sheet = new SheetRenderer() } catch (e) { console.warn(e); this.sheet = { ok: false } }
        if (this.sheet.canvas) {
            this.sheet.canvas.style.visibility = 'hidden'
            host.append(this.sheet.canvas)
            this.sheet.onlost = this.sheet.onrestored = () => { this.#forget(); this.#landAll() }
        }
    }

    configure({ metrics, style, dpr, turn }) {
        if (metrics) this.m = metrics
        if (style) this.style = style
        if (dpr) this.dpr = dpr
        if (turn && turn !== this.turn) {
            this.#landAll()
            this.#forget()
            this.turn = turn
        }
        const { m } = this
        this.host.style.width = m.W + 'px'
        this.host.style.height = m.H + 'px'
        this.snaps.resize(m, this.dpr)
        if (this.sheet.ok) this.sheet.resize(m.W, m.H, this.dpr)
        const size = (c, h) => {
            c.width = Math.round(m.W * this.dpr)
            c.height = Math.round(h * this.dpr)
            c.style.width = m.W + 'px'
            c.style.height = h + 'px'
        }
        size(this.head, m.top)
        size(this.foot, m.bottom)
        const s = this.style
        this.look = s.dark
            ? { back: rgb01(mix(s.bg, '#ffffff', .11)), show: .16, shadow: 1, glow: .05 }
            : { back: rgb01(mix(s.bg, '#000000', .025)), show: .13, shadow: 1, glow: .02 }
        this.invalidate()
    }

    // ---- chapters ----

    #load(s) {
        if (this.views.get(s)?.ready) return Promise.resolve(this.views.get(s))
        if (!this.#loading.has(s)) {
            const view = new SectionView(this.book, s)
            view.el.style.visibility = 'hidden' // until #arrange has given it a place
            this.views.set(s, view)
            const job = view.load(this.strip, this.m, this.style).then(async v => {
                // settings may have changed while the chapter was loading
                if (v.dead) return v
                if (v.m !== this.m || v.style !== this.style) await v.apply(this.m, this.style)
                if (!v.dead) this.onview?.(v)
                return v
            }).catch(e => {
                if (!view.dead) console.warn(e)
                view.failed = true
                return view
            }).finally(() => { if (this.#loading.get(s) === job) this.#loading.delete(s) })
            this.#loading.set(s, job)
        }
        return this.#loading.get(s)
    }

    #neighbour(s, d) {
        const i = this.order.indexOf(s)
        return i < 0 ? null : this.order[i + d] ?? null
    }

    #arrange() {
        const cur = this.views.get(this.live?.s)
        if (!cur) return
        const { rtl } = this.book
        const place = (v, left) => { v.left = left; v.el.style.left = left + 'px' }
        const chain = new Set([cur])
        place(cur, cur.left)
        for (const d of [1, -1]) {
            let from = cur
            for (let s = this.#neighbour(this.live.s, d); s != null; s = this.#neighbour(s, d)) {
                const v = this.views.get(s)
                if (!v?.ready) break
                place(v, (d > 0) !== rtl ? from.left + from.width : from.left - v.width)
                chain.add(v)
                from = v
            }
        }
        for (const v of this.views.values()) v.el.style.visibility = chain.has(v) ? '' : 'hidden'
    }

    /** Loads the chapters around the current one, drops the distant ones. */
    async #surround() {
        // never compete with a page in the air; landing calls this again
        if (this.flights.length || this.dead) return
        const epoch = this.#epoch
        const job = this.surrounding = {} // a later call takes over from an earlier one
        const { s } = this.loc
        const keep = new Set([s])
        for (const d of [1, -1]) {
            let n = s, pages = 0
            for (let i = 0; i < 3 && (i === 0 || pages < 3); i++) {
                n = this.#neighbour(n, d)
                if (n == null) break
                keep.add(n)
                const v = await this.#load(n)
                if (epoch !== this.#epoch || job !== this.surrounding || this.dead) return
                pages += v.pages
                this.#arrange()
            }
        }
        for (const [i, v] of this.views) if (!keep.has(i) && i !== this.live.s
        && !this.flights.some(f => f.page.s === i)) {
            this.snaps.drop(v)
            v.destroy()
            this.views.delete(i)
            this.#loading.delete(i)
        }
        this.#arrange()
        this.#prewarm()
    }

    #surroundSoon() {
        clearTimeout(this.surroundTimer)
        this.surroundTimer = setTimeout(() => idle(() => this.loc && this.#surround()), 40)
    }

    // ---- page arithmetic ----

    next(p) {
        const v = this.views.get(p.s)
        if (!v?.ready) return undefined
        if (p.k + 1 < v.pages) return { s: p.s, k: p.k + 1 }
        const s = this.#neighbour(p.s, 1)
        if (s == null) return null
        return this.views.get(s)?.ready ? { s, k: 0 } : undefined
    }
    prev(p) {
        if (p.k > 0) return { s: p.s, k: p.k - 1 }
        const s = this.#neighbour(p.s, -1)
        if (s == null) return null
        const v = this.views.get(s)
        return v?.ready ? { s, k: v.pages - 1 } : undefined
    }
    before(a, b) { return a.s === b.s ? a.k < b.k : this.order.indexOf(a.s) < this.order.indexOf(b.s) }

    // ---- live page ----

    #show(p) {
        const v = this.views.get(p.s)
        const changed = this.live?.s !== p.s
        this.live = { ...p }
        if (changed) this.#arrange()
        this.strip.style.transform = `translate3d(${-(v.left + v.pageX(p.k))}px,0,0)`
        this.paintFurniture()
    }

    /** Running title and page number, drawn identically on live and turning pages. */
    paintFurniture() {
        if (!this.live) return
        const { m, dpr } = this
        for (const [c, y] of [[this.head, 0], [this.foot, m.H - m.bottom]]) {
            const x = c.getContext('2d')
            x.setTransform(1, 0, 0, 1, 0, 0)
            x.clearRect(0, 0, c.width, c.height)
            x.setTransform(dpr, 0, 0, dpr, 0, -y * dpr)
            this.decorate?.(x, this.live, m, this.style)
        }
    }

    /** The title has come or gone: also on the pages kept ready for turning. */
    retitle() {
        this.invalidate()
        this.paintFurniture()
        this.#surroundSoon()
    }

    view(p = this.loc) { return this.views.get(p.s) }

    /** Jump to a chapter position: { s, k } | { s, o } | { s, hash } */
    async goTo(target, { fade = true } = {}) {
        this.#landAll()
        const token = this.goToken = {}
        const old = this.live && fade ? this.#picture(this.live) : null
        const s = this.order.includes(target.s) ? target.s
            : this.order.reduce((a, b) => Math.abs(b - target.s) < Math.abs(a - target.s) ? b : a)
        const v = await this.#load(s)
        if (token !== this.goToken || this.dead) return
        const k = Math.max(0, Math.min(v.pages - 1, target.hash ? v.pageOfAnchor(target.hash)
            : target.k != null ? (target.k < 0 ? v.pages + target.k : target.k)
                : target.o != null ? v.pageOfOffset(target.o) : 0))
        if (old) this.#overlay(old)
        if (!this.live) { v.left = 0; this.live = { s, k } }
        else if (!this.views.get(this.live.s)?.ready || this.live.s !== s) this.live = { s, k }
        this.#arrange()
        this.loc = { s, k }
        this.#show(this.loc)
        if (old) this.#fadeOverlay(170)
        this.#moved('jump')
        this.#surroundSoon()
    }

    #moved(how) {
        this.dispatchEvent(new CustomEvent('move', { detail: { how } }))
        this.#surroundSoon()
    }

    /** Re-lays out everything around the same text position; word: a place { s, o } that has to be on the page shown then. */
    async restyle(anchor, word) {
        this.#landAll()
        this.#epoch++
        const { s } = this.loc
        const job = this.restyling = {}
        this.snaps.dropAll()
        const v = this.views.get(s)
        for (const [i, w] of this.views) if (i !== s) {
            w.destroy()
            this.views.delete(i)
        }
        this.#loading.clear()
        await v.apply(this.m, this.style)
        if (job !== this.restyling || this.dead) return
        this.onview?.(v)
        const k = Math.min(v.pages - 1, v.pageOfOffset(word?.s === s ? word.o : anchor))
        v.left = 0
        this.loc = { s, k }
        this.live = { s, k }
        this.#arrange()
        this.#show(this.loc)
        this.dispatchEvent(new CustomEvent('restyled'))
        this.#surroundSoon()
    }

    /** Colour-only changes keep every page break where it is. */
    async recolour() {
        this.#landAll()
        this.invalidate()
        await Promise.all([...this.views.values()].filter(v => v.ready).map(async v => {
            await v.apply(this.m, this.style)
            if (!v.dead) this.onview?.(v)
        }))
        if (this.dead) return
        this.snaps.dropAll()
        this.paintFurniture()
        this.#surroundSoon()
    }

    // ---- bitmaps ----

    invalidate() {
        this.#epoch++
        for (const t of this.#pictures.values()) this.#pool.push(t)
        this.#pictures.clear()
    }
    /** One kind of picture is of no use for the other. */
    #forget() {
        if (this.sheet.ok) for (const t of [...this.#pictures.values(), ...this.#pool]) this.sheet.release(t)
        this.#pictures.clear()
        this.#pool = []
    }
    /** The curl is drawn by the graphics chip; without one, pages fade. */
    get #rolls() { return this.turn === 'curl' && this.sheet.ok }
    get #slides() { return this.turn === 'slide' }

    #picture(p) {
        const key = keyOf(p)
        const hit = this.#pictures.get(key)
        if (hit) {
            this.#pictures.delete(key) // refresh its place in the queue
            this.#pictures.set(key, hit)
            return hit
        }
        const v = this.views.get(p.s)
        const bitmap = this.snaps.draw(v, p.k, this.style.bg, x => this.decorate?.(x, p, this.m, this.style))
        const busy = new Set(this.flights.flatMap(f => [f.tex, f.backTex, f.card?.picture]))
        const free = this.#pool.findIndex(t => !busy.has(t))
        let reuse = free < 0 ? undefined : this.#pool.splice(free, 1)[0]
        if (!reuse && this.#pictures.size >= 5) for (const [k, t] of this.#pictures) if (!busy.has(t)) {
            this.#pictures.delete(k)
            reuse = t
            break
        }
        const t = this.#rolls ? this.sheet.texture(bitmap, reuse) : pictureOf(bitmap, reuse)
        this.#pictures.set(key, t)
        return t
    }

    // Everything a turn needs is prepared while the reader is reading.
    async #prewarm() {
        if (this.turn === 'curl' && !this.sheet.ok) return
        const epoch = this.#epoch
        const here = { ...this.loc }
        const wanted = () => {
            const n = this.next(here), p = this.prev(here)
            // the next one too where a second swipe may come before the first page has landed
            return [here, p, this.m.cols > 1 || this.#slides ? n : null].filter(Boolean)
        }
        for (const p of wanted()) {
            const v = this.views.get(p.s)
            if (v) await this.snaps.prepare(v)
            if (this.dead) return
        }
        for (const p of wanted()) {
            await new Promise(r => idle(r))
            if (this.dead || epoch !== this.#epoch || this.flights.length || !same(here, this.loc)) return
            if (!this.#pictures.has(keyOf(p)) && this.views.get(p.s)?.ready) this.#picture(p)
        }
        clearTimeout(this.rehearsal)
        if (this.#slides && !this.rehearsed) this.rehearsal = setTimeout(() => this.#rehearse(), 700)
        // the next chapter's twin, so crossing into it is exact as well
        const n = this.next(here)
        if (n && n.s !== here.s) await this.snaps.prepare(this.views.get(n.s))
    }

    /** The first card ever drawn costs the graphics chip several frames. So one lies on its own page for a moment, where
     *  nobody can see it, before the reader turns the first one. */
    #rehearse() {
        // while a book opens, its page is still hidden and nothing would be drawn
        if (this.dead || !this.#slides || this.flights.length || !this.view(this.live)?.ready
            || this.host.checkVisibility?.({ checkOpacity: true }) === false) return
        this.rehearsed = true
        const card = this.trial = new Card(this.host, this.#picture(this.live), { W: this.m.W, rtl: this.book.rtl })
        card.put(.5)
        setTimeout(() => this.#endTrial(card), 120)
    }
    #endTrial(card = this.trial) {
        if (!card || card !== this.trial) return
        card.remove()
        this.trial = null
    }

    async marksChanged(s) {
        const v = this.views.get(s)
        if (!v?.ready) return
        await this.snaps.refreshMarks(v)
        for (const [k, t] of this.#pictures) if (k.startsWith(s + ':')) {
            this.#pictures.delete(k)
            this.#pool.push(t)
        }
        this.#surroundSoon()
    }

    // ---- flights ----

    /** The old page lies over the new one and fades. */
    #overlay(picture) {
        this.#uncover()
        const flat = !this.#rolls, c = flat ? picture : this.sheet.canvas
        if (flat) {
            c.style.borderRadius = ''
            this.host.append(c)
        }
        else {
            c.style.visibility = 'visible'
            this.sheet.clear()
            this.sheet.drawFlat(picture)
        }
        this.overlaid = { c, flat }
    }
    #fadeOverlay(ms) {
        const over = this.overlaid
        over.fading = over.c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' })
        over.fading.finished.then(() => { if (this.overlaid === over) this.#uncover() }).catch(() => {})
    }
    #uncover() {
        const over = this.overlaid
        if (!over) return
        this.overlaid = null
        if (over.flat) over.c.remove()
        else over.c.style.visibility = 'hidden'
        over.fading?.cancel()
    }

    #sheetFor(page) { return this.flights.find(f => same(f.page, page)) }

    /** Starts a turn; returns the flight, null at the book's ends, or undefined
     *  while the neighbouring chapter is still loading. */
    begin(dir) {
        if (!this.loc) return undefined
        const target = dir > 0 ? this.next(this.loc) : this.prev(this.loc)
        if (!target) return target
        const page = dir > 0 ? this.loc : target
        this.#uncover()
        this.#endTrial()
        let f = this.#sheetFor(page)
        if (f) f.goal = dir > 0 ? 1 : 0
        else if (this.#slides) {
            const over = this.flights.filter(o => this.before(o.page, page)).reduce((a, b) => a && this.before(b.page, a.page) ? a : b, null)
            f = { page, goal: dir > 0 ? 1 : 0, card: new Card(this.host, this.#picture(page), { W: this.m.W, rtl: this.book.rtl, above: over?.card }) }
            f.card.put(dir > 0 ? 0 : this.m.W)
            this.flights.push(f)
        } else {
            if (this.m.cols > 1 && this.flights.length) this.#landAll()
            const { W, H } = this.m
            f = {
                page, goal: dir > 0 ? 1 : 0, tex: this.#picture(page),
                backTex: this.m.cols > 1 ? this.#picture(dir > 0 ? target : this.loc) : null,
                x: dir > 0 ? W : -W, y: H * .86, y0: H * .86, held: false, way: null,
            }
            this.flights.push(f)
        }
        f.dir = dir
        f.from = this.loc
        this.loc = target
        if (dir > 0 && !this.#sheetAbove(target)) this.#show(target)
        if (!f.card) {
            this.sheet.canvas.style.visibility = 'visible'
            this.#run()
        }
        this.dispatchEvent(new CustomEvent('turnstart'))
        return f
    }
    // the live page must stay above every sheet still in the air
    #sheetAbove(target) { return this.flights.some(f => !this.before(f.page, target)) }

    /** Turn by tap, key or volume button. */
    async flip(dir) {
        let target = dir > 0 ? this.next(this.loc) : this.prev(this.loc)
        if (target === undefined) {
            await this.ensure(dir)
            if (this.dead) return false
            target = dir > 0 ? this.next(this.loc) : this.prev(this.loc)
        }
        if (target === null) this.dispatchEvent(new CustomEvent('edge', { detail: { dir } }))
        if (!target) return false
        if (!this.#rolls && !this.#slides) {
            this.#fadeTo(target)
            return true
        }
        const f = this.begin(dir)
        if (!f) return false
        if (f.card) this.#send(f, f.card.speed, 13)
        else {
            f.arc = true
            this.#roll(f, f.way?.speed(f.t) ?? 0, 10.5)
        }
        this.#moved('turn')
        return true
    }

    #fadeTo(target) {
        this.#landAll()
        this.#overlay(this.#picture(this.live))
        this.loc = target
        this.#show(target)
        this.#fadeOverlay(180)
        this.#moved('turn')
    }

    // finger tracking -------------------------------------------------------

    /** A page that moves by itself stops under the finger. Null if the finger is on another one. */
    catch(x) {
        const f = this.flights.at(-1), { W } = this.m
        if (!f?.card?.moving || !same(f.page, f.goal ? this.prev(this.loc) : this.loc)) return null
        if ((this.book.rtl ? W - x : x) > W - f.card.x) return null
        const v = f.card.speed
        f.from = this.loc
        this.#hold(f, x)
        f.speed = v
        return f
    }
    /** Where it was going: the finger has only touched it, or already means the next page. */
    letGo(f) { this.#send(f, f.speed, 14) }
    #hold(f, x) {
        f.held = true
        f.card.stop()
        f.sx = x
        f.x = f.card.x
    }

    grab(dir, x, y) {
        if (!this.#rolls && !this.#slides) {
            const t = dir > 0 ? this.next(this.loc) : this.prev(this.loc)
            if (!t) return t
            return { fade: true, dir }
        }
        const f = this.begin(dir)
        if (!f) return f
        if (f.card) {
            this.#hold(f, x)
            return f
        }
        const { W, cols } = this.m
        f.held = true
        f.way = null
        f.arc = false
        f.grip = curlGrip(dir, W, cols > 1)
        f.sx = this.book.rtl ? W - x : x
        f.gap = f.grip.place(f.x) - f.sx
        f.y0 = f.y = y
        this.drag(f, x, y)
        return f
    }

    drag(f, x, y) {
        if (f.fade) return
        if (f.card) return f.card.put(f.x + (this.book.rtl ? x - f.sx : f.sx - x))
        const { W } = this.m
        f.place = follow(f.dir, this.book.rtl ? W - x : x, f.sx, f.gap, W)
        f.tx = Math.max(-W, Math.min(W, f.grip.x(f.place)))
        // a page that is being laid down leans less and less, or a finger going up or down would twist it at the end
        f.ty = f.dir > 0 ? y : f.y0 + (y - f.y0) * Math.min(1, (W - f.tx) / W)
        this.#run()
    }

    /** The finger leaves at so many pixels a second. Answers whether another page is there than before it came. */
    release(f, vx) {
        if (f.fade) {
            this.#fadeTo(f.dir > 0 ? this.next(this.loc) : this.prev(this.loc))
            return
        }
        const { W } = this.m
        const v = this.book.rtl ? -vx : vx
        let turned = v < 0
        if (Math.abs(v) <= 260) turned = f.card ? farEnough(f.dir, W - f.card.x, W, SLIDE_NEED) : farEnough(f.dir, f.place, W, f.grip.need)
        f.goal = turned ? 1 : 0
        this.loc = turned ? this.next(f.page) ?? this.loc : f.page
        if (f.card) this.#send(f, Math.max(-5200, Math.min(5200, -v)), 14)
        else {
            f.x = f.tx
            this.#roll(f, Math.max(-5200, Math.min(5200, v)) * f.grip.gain, 14)
        }
        const moved = !same(f.from, this.loc)
        if (moved) this.#moved('turn')
        return moved
    }

    /** The browser takes the card the rest of its way. */
    #send(f, v, w) {
        f.held = false
        f.card.run(f.goal === 1, v, w).then(() => {
            if (this.dead || !this.flights.includes(f)) return
            if (f.goal) return this.#landed(f)
            // the live page moves into place two frames before the card goes
            for (const o of this.flights) if (o !== f && !this.before(o.page, f.page)) this.#drop(o)
            this.#show(f.page)
            const rests = () => this.flights.includes(f) && !f.held && !f.goal && !f.card.moving
            requestAnimationFrame(() => requestAnimationFrame(() => { if (rests()) this.#landed(f) }))
        })
    }
    #landed(f) {
        this.#land(f)
        if (!this.flights.length) this.#rest()
    }
    #drop(f) {
        f.card?.remove()
        this.flights = this.flights.filter(o => o !== f)
    }

    /** The paper goes the rest of its way, drawn picture by picture. */
    #roll(f, v, w) {
        const { W, cols } = this.m, leaves = f.goal === 1
        f.held = false
        f.t = f.hold = 0
        f.way = curlWay(f.x, v, leaves, W, cols > 1, w)
        f.rise = levelling(f.y - f.y0, f.way, f.x, !leaves || cols > 1)
        this.#run()
    }

    #run() {
        if (this.#raf) return
        this.#lastT = 0
        this.#raf = requestAnimationFrame(this.#tick)
    }

    #tick = t => {
        this.#raf = 0
        const dt = this.#lastT ? Math.min(.034, (t - this.#lastT) / 1000) : 1 / 120
        this.#lastT = t
        const { W, H } = this.m
        const { sheet } = this
        for (const f of [...this.flights]) {
            if (f.held) {
                // a touch of smoothing hides sensor noise without adding lag
                const a = 1 - Math.exp(-dt * 90)
                f.x += ((f.tx ?? f.x) - f.x) * a
                f.y += ((f.ty ?? f.y) - f.y) * a
                continue
            }
            f.t += dt
            const { end, time, at } = f.way, there = f.t >= time
            f.x = there ? end : at(f.t)
            f.y = f.y0 + f.rise(f.t)
            if (!there) continue
            if (f.goal) this.#land(f)
            // the live page moves into place before the sheet goes
            else if (!f.hold++) {
                this.flights = this.flights.filter(o => o === f || this.before(o.page, f.page))
                this.#show(f.page)
            } else if (f.hold > 3) this.#land(f)
        }
        if (this.flights.length && sheet.ok) {
            sheet.clear()
            const list = [...this.flights].sort((a, b) => this.before(a.page, b.page) ? 1 : -1)
            for (const f of list) {
                const hinge = this.m.cols > 1 ? W / 2 : 0
                const u = (W - f.x) / (2 * W)
                const lift = f.arc ? Math.sin(Math.PI * Math.min(1, Math.max(0, u))) * H * .13 : 0
                const px = hinge ? W - (W - f.x) * .5 : f.x
                const g = curlShape(px, f.y - lift, f.y0, W, H, hinge)
                sheet.drawCurl(f.tex, g, this.look, { back: f.backTex, hinge, mirror: this.book.rtl })
            }
            this.#raf = requestAnimationFrame(this.#tick)
        } else if (!this.flights.length) this.#rest()
    }

    #land(f) {
        this.#drop(f)
        if (!this.flights.length) {
            if (!same(this.live, this.loc)) this.#show(this.loc)
        } else if (f.goal) {
            const top = this.flights.reduce((a, b) => this.before(a.page, b.page) ? b : a)
            const under = this.next(top.page)
            if (under && !same(under, this.live)) this.#show(under)
        }
    }

    #landAll() {
        this.#endTrial()
        if (!this.flights.length) return
        for (const f of this.flights) this.#drop(f)
        if (this.loc && !same(this.live, this.loc) && this.views.get(this.loc.s)?.ready) this.#show(this.loc)
        this.#rest()
    }

    #rest() {
        if (this.#rolls && !this.overlaid) {
            this.sheet.clear()
            this.sheet.canvas.style.visibility = 'hidden'
        }
        this.dispatchEvent(new CustomEvent('rest'))
        this.#surroundSoon()
    }

    get busy() { return this.flights.length > 0 }

    /** Which chapter, and where in it, lies under a point of the screen. */
    at(x, y) {
        const v = this.views.get(this.live?.s)
        if (!v?.ready) return null
        const r = this.host.getBoundingClientRect()
        return { view: v, x: v.pageX(this.live.k) + x - r.left, y: y - r.top }
    }

    /** First character of the page on screen. */
    offset() {
        const v = this.view()
        return v?.ready ? v.startOfPage(this.loc.k) : 0
    }

    /** Makes sure the page in that direction exists (used when a turn starts early). */
    async ensure(dir) {
        const s = this.#neighbour(this.loc.s, dir)
        if (s == null) return
        await this.#load(s)
        if (!this.dead) this.#arrange()
    }

    destroy() {
        this.dead = true
        cancelAnimationFrame(this.#raf)
        clearTimeout(this.surroundTimer)
        clearTimeout(this.rehearsal)
        this.snaps.dropAll()
        this.snaps.canvas.remove()
        for (const v of this.views.values()) v.destroy()
        this.views.clear()
        this.sheet.gl?.getExtension('WEBGL_lose_context')?.loseContext()
        this.host.replaceChildren()
    }
}
