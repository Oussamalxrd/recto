// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The reading screen: page gestures, controls, notes and everything in the menu.
import { Epub } from './epub/epub.js'
import { Pager } from './engine/pager.js'
import { Flow } from './engine/flow.js'
import { PageCounter } from './engine/counter.js'
import { resolveStyle } from './engine/style.js'
import { layOut, LOW } from './engine/metrics.js'
import { drawHighlights, markAt, Selection, COLORS, UNDERLINE, colorOf } from './engine/marks.js'
import { fromRight, lettersOf } from './direction.js'
import { db, save, files, today } from './store.js'
import { system } from './system.js'
import { $, h, icon, iconEl, button, menu, sheet, dialog, toast, slider, haptic, native, move, copyText, closeTop, anyOpen, calm } from './ui.js'
import { contentsSheet } from './contents.js'
import { lookUpSheet } from './lookup.js'
import { passageMenu, ROOM } from './passagemenu.js'
import { keyOf, spot, overtaken } from './sync/state.js'
import { searchSheet, themesSheet, noteSheet, footnoteSheet, imageViewer, finishedSheet } from './panels.js'
import { Moment } from './moment.js'
import { Blink } from './blink.js'
import { notification } from './notification.js'
import { MarginBar } from './topbar.js'

const LAYOUT_VERSION = 3
const QUICK = 160 // ms: a finger that moves on sooner swipes, and doesn't hold the page it has come down on
const TOLD = 1600 // ms that "Bookmark: Added" stays
const CLEAR = 14 // px between the marked words and the panel of Look Up
const NARROW = 232 // px that panel keeps at least beside a long word
const RIBBON = { width: 15, tail: 30, notch: 6.5 } // the tail ends that far below the status bar
const ribbonLeft = m => m.W - m.ribbon

// the first line or two of a page, cut after a whole word
const opening = t => {
    t = t.replace(/\s+/g, ' ').trim()
    return t.length < 140 ? t : t.slice(0, 140).replace(/[\s,;:—–-]*\S*$/u, '') + '…'
}

export class Reader extends EventTarget {
    lifted = { x: 0, y: 0 } // how far the page has moved aside for Look Up

    constructor(root) {
        super()
        this.root = root
        this.host = $('.stage', root)
        this.flowHost = $('.flow', root)
        this.dimmer = $('.dimmer', root)
        this.#buildChrome()
        this.moment = new Moment(this)
        this.blink = new Blink(this)
        this.ribbon = h('div.ribbon', { 'aria-hidden': true })
        this.root.append(this.ribbon)
        this.margin = new MarginBar(this)
        this.#bindPaged()
        this.#bindFlow()
        this.#bindKeys()
        let timer = 0
        const refit = () => {
            clearTimeout(timer)
            timer = setTimeout(() => {
                // a keyboard over a note or a search must not re-paginate the book
                if (!this.book || /^(input|textarea)$/i.test(document.activeElement?.localName)) return
                if (this.#fits() === false) this.restyle({ blink: false })
            }, 90)
        }
        addEventListener('focusout', refit)
        addEventListener('resize', refit)
        this.refit = refit
        system.addEventListener('change', () => this.restyle())
    }

    get prefs() { return db.prefs }
    get stage() { return this.flow ?? this.pager }

    /* ------------------------------ opening ----------------------------- */

    async open(id) {
        this.rec = db.books[id]
        this.rec.bookmarks ??= []
        this.rec.highlights ??= []
        this.history = null
        this.landed = this.laying = this.seen = null
        this.turn = this.prefs.turn
        this.letters = lettersOf(this.rec)
        this.style = resolveStyle(this.prefs, system.dark, this.letters)
        this.#paint()
        this.root.classList.add('loading')
        const token = this.token = {}
        const blob = await files.getBook(id)
        if (!blob) throw new Error('The file of this book is missing. Add it again and it opens where you left off, with your notes.')
        const book = await Epub.open(blob, { fontsAsData: !!globalThis.RECTO_FONT_CDN })
        if (token !== this.token) return
        this.book = book
        if (this.rec.rtl !== book.rtl) { this.rec.rtl = book.rtl; save() } // the file knows better than the guess from language and title
        this.#flattenContents()
        this.counts = null
        this.counter = new PageCounter(book, () => this.pager?.busy || this.touching || this.blink.on)
        const { pos } = this.rec
        await this.#lay(pos ?? { s: this.#firstText() })
        if (token !== this.token) return
        this.#saw(pos)
        this.root.classList.remove('loading')
        this.#tickStart()
        this.#count()
    }

    // open new books at the beginning, like a real one
    #firstText() { return book0(this.book) }

    async #mount(pos) {
        this.pager?.destroy()
        this.flow?.destroy()
        this.pager = this.flow = null
        this.metrics = this.#measure()
        this.shape = this.#shape()
        const scroll = this.prefs.turn === 'scroll'
        this.host.hidden = scroll
        this.flowHost.hidden = !scroll
        this.root.classList.toggle('scrolls', scroll)
        this.scrub.stand(scroll)
        ;(scroll ? this.rail : this.els.progress).prepend(this.scrub)
        ;(scroll ? this.rail : this.chrome).append(this.bubble)
        for (const el of [this.els.left, this.els.count]) el.classList.toggle('glass', scroll)
        const stage = scroll ? new Flow(this.flowHost, this.book) : new Pager(this.host, this.book)
        this[scroll ? 'flow' : 'pager'] = stage
        stage.onview = v => {
            drawHighlights(v, this.rec.highlights, this.style, this.flash?.s === v.index ? this.flash : null)
            if (scroll) for (const b of this.rec.bookmarks) if (b.s === v.index) stage.heightOf(v, b.o) // not later, in the middle of a scroll
        }
        stage.decorate = (x, p, m, s) => this.book && this.#furniture(x, p, m, s)
        stage.configure({ metrics: this.metrics, style: this.style, dpr: this.dpr, turn: this.prefs.turn })
        this.#fitControls()
        stage.addEventListener('move', () => this.#moved())
        stage.addEventListener('turnstart', () => { this.clearSelection(); this.showChrome(false) })
        stage.addEventListener('rest', () => this.#rested())
        stage.addEventListener('restyled', () => this.#update())
        stage.addEventListener('edge', e => this.#edge(e.detail.dir))
        this.selection = new Selection(stage, {
            haptic: () => haptic(),
            onchange: () => {},
            onmove: on => {
                if (on) this.selMenu?.close()
                else this.#selectionMenu()
            },
        })
        this.selection.onedge = async dir => {
            const { view } = this.selection
            const k = stage.loc.k + dir
            if (k < 0 || k >= view.pages) return
            haptic('heavy')
            await stage.goTo({ s: view.index, k })
        }
        const same = pos.key && pos.key === this.#layoutKey()
        // the number of the page only counts for the layout it was written down in, the word for every other
        await stage.goTo(same && !scroll ? { s: pos.s, k: pos.k } : pos.o != null ? { s: pos.s, o: pos.o } : pos, { fade: false })
        this.#land(pos)
        this.#update()
    }
    // Pages begin elsewhere on every screen. As long as nobody turns one, the place
    // stays exactly as it was, or it would creep back a little on each device.
    #land(pos) {
        const { stage } = this
        this.landed = pos?.o != null && stage?.loc ? { s: stage.loc.s, at: stage.offset(), o: pos.o } : null
    }

    /** Whether a jump to this place would end where the reader is now. */
    #shows({ s, o }) {
        const { stage, flow } = this, v = stage.views.get(s)
        if (stage.loc?.s !== s || !v?.ready) return false
        return flow ? Math.abs(flow.past({ s, o })) < this.style.fs * 2 : v.pageOfOffset(o) === stage.loc.k
    }

    async close() {
        this.token = null
        clearTimeout(this.followTimer)
        clearTimeout(this.telling)
        this.told = null
        this.blink.stop()
        this.moment.stop()
        this.#tickStop()
        this.#remember()
        this.clearSelection()
        this.guide?.off()
        this.showChrome(false, true)
        const { book, pager, flow, counter } = this
        this.book = this.pager = this.flow = this.counter = null
        // free the chapters once the closing animation has finished with them
        setTimeout(() => {
            counter?.destroy()
            pager?.destroy()
            flow?.destroy()
            book?.destroy()
        }, 700)
    }

    /* ------------------------------ layout ------------------------------ */

    #measure() {
        const box = this.root.getBoundingClientRect()
        const css = getComputedStyle(document.documentElement)
        const sat = Math.max(12, parseFloat(css.getPropertyValue('--sat')) || 0)
        const sab = Math.max(12, parseFloat(css.getPropertyValue('--sab')) || 0)
        const dpr = this.dpr = devicePixelRatio || 1
        // whole device pixels per page, so bitmaps and live pages coincide
        const whole = v => {
            let n = Math.floor(v)
            for (let i = 0; i < 24 && Math.abs(n * dpr - Math.round(n * dpr)) > .001; i++) n--
            return n
        }
        const full = { W: this.root.offsetWidth || box.width, H: this.root.offsetHeight || box.height }
        const W = whole(full.W), H = whole(full.H)
        const side = Math.max(...['--sal', '--sar'].map(name => parseFloat(css.getPropertyValue(name)) || 0))
        const m = layOut({ W, H, sat, sab, side, paged: this.prefs.turn !== 'scroll', style: this.style, whole })
        return { full, side, ribbon: Math.max(m.mx * .55, 18) + 9, ...m }
    }

    #fits() {
        const a = this.metrics, b = this.#measure()
        return a && a.W === b.W && a.H === b.H && a.top === b.top && a.bottom === b.bottom && a.cols === b.cols && a.mx === b.mx
            && this.dpr === (devicePixelRatio || 1)
    }

    #layoutKey() {
        const { metrics: m, style: s } = this
        return [LAYOUT_VERSION, m.colW, m.ph, m.mx, s.fs, s.arabic ? s.font + '+' : s.font, s.bold, s.line, s.char, s.word, s.justify, s.hyphenate].join('|') // + since 1.4, for Recto's own Arabic letters
    }

    #paint() {
        const { style: s, root } = this
        root.style.backgroundColor = s.bg
        root.style.setProperty('--ink', s.fg)
        for (const [name, colour] of [['--paper', s.bg], ['--muted', s.muted], ['--soft', s.soft], ['--low', s.low]]) root.style.setProperty(name, colour)
        // what is open over the book goes along, and what opens there later has the page's colour to be made of
        $('#layers').style.setProperty('--paper', s.bg)
        $('#layers').style.setProperty('--soft', s.soft)
        for (const el of [root, ...document.querySelectorAll('#layers > .layer:is(.dark, .light)')]) {
            el.classList.toggle('dark', s.dark)
            el.classList.toggle('light', !s.dark)
        }
        this.dispatchEvent(new CustomEvent('paint', { detail: s }))
        if (!this.blink.on) this.bars()
    }
    /** The phone's clock and battery go with the page. */
    bars() { this.dispatchEvent(new CustomEvent('bars', { detail: this.style })) }

    /** What decides where lines and pages end. */
    #shape() {
        const { metrics: m, style: s } = this
        return [m.W, m.H, m.top, m.bottom, m.cols, m.mx, this.dpr, s.fs, s.font, s.bold, s.line, s.char, s.word, s.justify, s.hyphenate].join()
    }
    /** The first word on the screen, or the one the reader came for, as long as nobody has turned a page since. */
    #here() {
        const { stage, landed } = this, { s } = stage.loc, at = stage.offset()
        return { s, o: landed?.s === s && landed.at === at ? landed.o : at }
    }

    /** Brings the book in line with the settings, whichever of them has changed. The place stays. */
    async restyle({ blink = true } = {}) {
        if (!this.book) return
        const next = resolveStyle(this.prefs, system.dark, this.letters), { turn } = this.prefs
        if (blink && turn === this.turn && JSON.stringify(next) === JSON.stringify(this.style)) return this.laying
        this.clearSelection()
        this.guide?.pause()
        const paint = () => {
            this.style = next
            this.turn = turn
            this.#paint()
            this.#update()
        }
        if (blink && !document.hidden && !this.root.classList.contains('loading')) return this.blink.show(paint, () => this.#lay())
        paint()
        await this.#lay()
        if (!this.blink.on) this.settled()
    }
    /** The text is back after a change. */
    settled() {
        this.#update()
        this.#markAgain()
        this.guide?.resume()
    }

    /** One change after the other: what comes in the meantime is done afterwards in one go, only as it is wanted last. */
    #lay(pos) {
        this.stale = true
        if (this.laying) return this.laying
        const { book } = this
        const job = this.laying = (async () => {
            while (this.stale && this.book === book) {
                this.stale = false
                await this.#layOnce(pos)
                pos = null
            }
        })().finally(() => { if (this.laying === job) this.laying = null })
        return job
    }
    async #layOnce(pos) {
        const { stage, book, style } = this, { turn } = this.prefs
        // while Look Up is open, its words are what the reader is at: they stay on the screen
        const { marked } = this, sought = marked?.panel && !marked.panel.closed ? { s: marked.s, o: marked.a } : null
        const word = this.guide?.on && stage?.loc ? sought ?? this.guide.word() : null
        const place = pos ?? (stage?.loc ? this.#here() : this.rec.pos ?? { s: this.#firstText() })
        let moved = true
        if (!stage?.loc || !!this.flow !== (turn === 'scroll')) {
            this.counter.stop()
            await this.#mount(place)
        } else {
            this.metrics = this.#measure()
            moved = this.#shape() !== this.shape
            const tinted = JSON.stringify(stage.style) !== JSON.stringify(style)
            stage.configure({ metrics: this.metrics, style, dpr: this.dpr, turn })
            if (moved) {
                this.counter.stop()
                this.shape = this.#shape()
                this.#fitControls()
                await stage.restyle(place.o, sought)
                if (book === this.book) this.#land(!sought || this.#shows(place) ? place : this.#shows(sought) ? sought : null)
            } else if (tinted) await stage.recolour()
        }
        if (book !== this.book) return
        if (word && moved) {
            this.guide.seat(word)
            if (this.flow) this.#land(sought ? null : place)
        }
        this.#update()
        if (!moved || pos) return
        clearTimeout(this.countTimer)
        this.countTimer = setTimeout(() => this.#count(), 500)
    }

    setTurn(mode) {
        if (this.prefs.turn === mode) return
        this.prefs.turn = mode
        save()
        return this.restyle()
    }

    /* --------------------------- page numbers --------------------------- */

    #flattenContents() {
        const out = []
        const walk = (items, depth) => {
            for (const it of items ?? []) {
                const at = it.href && this.book.resolve(it.href)
                if (at && it.label) out.push({ label: it.label, depth, ...at })
                walk(it.subitems, depth + 1)
            }
        }
        walk(this.book.toc, 0)
        this.toc = out
        this.anchors = new Map()
        for (const t of out) if (t.hash) {
            if (!this.anchors.has(t.index)) this.anchors.set(t.index, [])
            this.anchors.get(t.index).push(t.hash)
        }
    }

    async #count() {
        const { counter, book } = this
        if (!counter || this.prefs.turn === 'scroll' && !this.metrics) return
        const key = this.#layoutKey()
        const id = this.rec.id
        const cache = await files.readLayout(id).catch(() => null) ?? {}
        if (book !== this.book) return
        let data = cache[key]
        if (!data) {
            data = await counter.run(this.metrics, this.style, this.anchors, starts => {
                this.partial = starts
                if (this.stage?.loc && !this.pager?.busy) this.#update(true)
            })
            if (!data || book !== this.book || key !== this.#layoutKey()) return
            const entries = Object.entries(cache).slice(-3)
            files.writeLayout(id, Object.fromEntries([...entries, [key, data]]))
        }
        if (book !== this.book) return
        let total = 0
        const base = []
        for (const { index, linear } of book.sections) {
            base[index] = total
            if (linear) total += data.starts[index].length
        }
        this.counts = { ...data, base, total }
        for (const t of this.toc) t.page = base[t.index] + (t.hash ? data.marks[t.index + '#' + t.hash] ?? 0 : 0) + 1
        this.partial = null
        this.pager?.invalidate()
        this.#update()
        this.pager?.paintFurniture()
        this.dispatchEvent(new CustomEvent('counted'))
    }

    /** Page number of a text position, or null while pages are being counted. */
    pageAt(s, o) {
        const c = this.counts
        if (!c) return null
        const starts = c.starts[s] ?? [0]
        let lo = 0, hi = starts.length - 1
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1
            if (starts[mid] <= o) lo = mid
            else hi = mid - 1
        }
        return c.base[s] + lo + 1
    }
    /** Page and chapter of a text position, as far as they are known; both empty for a chapter the book doesn't have. */
    whereIs(s, o = 0) {
        if (!this.book.sections[s]) return { page: null, chapter: '' }
        const page = this.pageAt(s, o) || null
        const t = this.toc.findLast(t => page ? t.page <= page : t.index <= s)
        return { page, chapter: t?.label ?? '' }
    }
    locate(page) {
        const c = this.counts
        const order = this.book.sections.filter(s => s.linear)
        let hit = order[0].index
        for (const { index } of order) if (c.base[index] < page) hit = index
        const k = page - 1 - c.base[hit]
        return this.flow ? { s: hit, o: c.starts[hit][k] ?? 0 }
            : { s: hit, k: Math.floor(k / this.metrics.cols) }
    }
    #numberOf(p) {
        const c = this.counts
        if (c && this.flow) return this.flow.atEnd ? c.total : this.pageAt(p.s, p.o ?? 0)
        if (c) return c.base[p.s] + p.k * this.metrics.cols + 1
        const known = this.partial
        if (!known) return null
        let n = 0
        for (const { index, linear } of this.book.sections) {
            if (index === p.s) return n + p.k * this.metrics.cols + 1
            if (!known[index]) return null
            if (linear) n += known[index].length
        }
        return null
    }

    get page() {
        const { loc } = this.stage ?? {}
        return loc ? this.#numberOf(loc) : null
    }
    get progress() {
        const { stage, counts, book } = this
        if (!stage?.loc) return this.rec?.progress ?? 0
        const v = stage.view()
        if (counts) {
            const last = this.page + (this.pager ? this.metrics.cols - 1 : 0)
            return Math.min(1, last / counts.total)
        }
        const order = book.sections.filter(s => s.linear)
        const size = order.reduce((a, s) => a + s.size, 0) || 1
        const before = order.filter(s => s.index < stage.loc.s).reduce((a, s) => a + s.size, 0)
        return Math.min(1, (before + book.sections[stage.loc.s].size * (stage.loc.k + 1) / (v?.pages || 1)) / size)
    }

    /** The contents entry the reader is in. */
    chapter(loc = this.stage?.loc) {
        if (!loc) return null
        let hit = null
        const page = this.counts ? this.#numberOf(loc) + (this.pager ? this.metrics.cols - 1 : 0) : null
        for (const t of this.toc) {
            if (page != null ? t.page <= page : t.index < loc.s || (t.index === loc.s && !t.hash)) hit = t
        }
        return hit
    }
    pagesLeft() {
        const { stage, counts } = this
        if (!stage?.loc) return ''
        const { cols } = this.metrics
        let left
        if (counts) {
            const page = this.page + (this.pager ? cols - 1 : 0)
            const next = this.toc.find(t => t.page > page)
            left = (next ? next.page : counts.total + 1) - page - 1
        } else left = (stage.view()?.pages ?? 1) - stage.loc.k - 1
        return left <= 0 ? 'Last page in chapter' : left === 1 ? '1 page left in chapter' : `${left} pages left in chapter`
    }

    // running title, folio and bookmark ribbon: part of the paper itself
    #furniture(x, p, m, s, part) {
        const cols = m.cols
        const w = m.W / cols, middle = c => m.mx + m.colW / 2 + c * (m.colW + m.gap) // of a page
        const kept = this.margin.keeps(m), most = Math.min(w - 96, kept ? 2 * (middle(0) - kept) : Infinity) // clock and battery stand beside the title
        x.textBaseline = 'middle'
        x.textAlign = 'center'
        x.fillStyle = s.muted
        x.font = '500 12px Inter, system-ui, sans-serif'
        const fit = (t, max) => {
            if (x.measureText(t).width <= max) return t
            while (t && x.measureText(t + '…').width > max) t = t.slice(0, -1)
            return t.trimEnd() + '…'
        }
        const head = (t, at) => {
            x.direction = fromRight(t) ? 'rtl' : 'ltr'
            x.fillText(fit(t, most), at, m.head)
            x.direction = 'ltr'
        }
        if (!this.book?.sections[p.s].fixed) {
            const chapter = cols > 1 ? this.chapter(p)?.label : null
            if (part === 'title' || !this.moment.on) head(this.rec.title, middle(0))
            if (part === 'title') return
            if (cols > 1) head(chapter ?? this.rec.title, middle(1))
            const n = this.#numberOf(p)
            const view = this.pager?.views.get(p.s)
            if (n != null) for (let c = 0; c < cols; c++) {
                if (c && view && p.k * cols + c >= view.columns) break
                x.fillText(String(n + c), middle(this.book.rtl ? cols - 1 - c : c), m.H - m.foot)
            }
        }
        if (this.#bookmarksOn(p).length) {
            const { width, tail, notch } = RIBBON, bx = ribbonLeft(m), end = m.sat + tail
            x.fillStyle = '#ff3b30'
            x.beginPath()
            x.moveTo(bx, 0)
            x.lineTo(bx + width, 0)
            x.lineTo(bx + width, end)
            x.lineTo(bx + width / 2, end - notch)
            x.lineTo(bx, end)
            x.closePath()
            x.fill()
        }
    }

    /** Whether the screen is low, as that of a phone on its side: “Two Pages” has a setting of its own there. */
    get low() { return this.root.offsetHeight < LOW }
    get fixed() { return !!this.book?.sections[this.stage?.loc?.s]?.fixed }
    /** The title alone, pixel for pixel as on the paper, to fade it. Null where there is none. */
    titleCopy() {
        const { pager } = this
        if (!pager?.live || this.fixed) return null
        const c = pager.head.cloneNode(), x = c.getContext('2d')
        x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
        this.#furniture(x, pager.live, this.metrics, this.style, 'title')
        const el = h('div.hf.hf-top', c)
        pager.head.after(el)
        return el
    }

    /* ------------------------------ movement ---------------------------- */

    #moved() {
        this.active = Date.now()
        this.#update()
        clearTimeout(this.saveTimer)
        this.saveTimer = setTimeout(() => this.#remember(), 700)
        if (this.pager) this.guide?.pause() // over scrolling text it stands still
    }
    #rested() {
        this.#update()
        this.guide?.resume()
    }

    remember() { this.#remember() }
    #remember() {
        const { stage, rec, flow } = this
        if (!stage?.loc || !rec || !this.seen || flow?.away) return
        flow?.look()
        if (!stage.view()?.ready) return
        if (!this.#overtaken()) {
            // while pages are being laid out, their number goes with the settings of before
            rec.pos = { ...this.#here(), k: stage.loc.k, key: this.pager && !this.laying ? this.#layoutKey() : null }
            rec.progress = this.progress
            this.#saw(rec.pos)
        }
        rec.opened = Date.now()
        if (rec.want && rec.progress > .01) rec.want = false
        db.current = rec.id
        save()
    }

    /** The screen shows this place of the book. */
    #saw(pos) { this.seen = this.stage?.loc ? { was: spot({ pos }), here: spot({ pos: this.#here() }) } : null }
    #overtaken() { return !!this.stage?.loc && overtaken(this.rec, this.seen, spot({ pos: this.#here() })) }

    async goTo(target, { remember = true } = {}) {
        await this.laying
        const { stage } = this
        if (!stage?.loc) return
        if (remember) this.history = { back: { s: stage.loc.s, o: stage.offset() } }
        this.clearSelection()
        await stage.goTo(target)
        this.guide?.resume(true)
        this.#update()
    }
    /** Another device has read on: go there, with a way back. */
    async follow(again) {
        const { book, rec: { pos } } = this
        if (!book || !pos || again && !this.#overtaken()) return // a page turned meanwhile counts
        clearTimeout(this.followTimer)
        if (this.touching || this.pager?.busy) { this.followTimer = setTimeout(() => this.follow(true), 300); return }
        clearTimeout(this.saveTimer)
        await this.goTo({ s: pos.s, o: pos.o })
        if (book !== this.book) return
        this.#land(pos)
        this.#saw(pos)
        toast('Continued from your other device', 'cloudDone')
    }
    /** Highlights and bookmarks have come from another device. */
    marksArrived() {
        if (!this.stage) return
        for (const s of this.stage.views.keys()) this.#redrawMarks(s)
        this.bookmarksChanged()
        this.dispatchEvent(new CustomEvent('marks'))
    }

    async #undoSkip() {
        const h0 = this.history
        if (!h0 || !this.stage?.loc) return
        const here = { s: this.stage.loc.s, o: this.stage.offset() }
        this.history = h0.back ? { forward: here } : { back: here }
        await this.stage.goTo(h0.back ?? h0.forward)
        this.guide?.resume(true)
        this.#update()
    }

    async flip(dir) {
        if (!this.stage?.loc || this.blink.on) return
        this.clearSelection()
        this.active = Date.now()
        if (this.chromeOn) this.showChrome(false)
        return this.stage.flip(dir)
    }

    #edge(dir) {
        if (dir < 0) return haptic()
        if (this.rec.finished) return toast('You’ve reached the end', 'done')
        finishedSheet(this)
    }

    /** Turns to a passage and flashes it (search results, notes). */
    async reveal(s, a, b) {
        this.flash = { s, a, b }
        await this.goTo({ s, o: a })
        const v = this.stage.views.get(s)
        const redraw = () => {
            if (!v?.ready || v.dead) return
            drawHighlights(v, this.rec.highlights, this.style, this.flash)
            this.stage.marksChanged(s)
        }
        redraw()
        clearTimeout(this.flashTimer)
        this.flashTimer = setTimeout(() => { this.flash = null; redraw() }, 2600)
    }

    /* ------------------------------ controls ---------------------------- */

    #buildChrome() {
        const el = this.chrome = $('.chrome', this.root)
        this.els = {
            close: button('close', 'Close book', () => this.dispatchEvent(new CustomEvent('exit'))),
            left: h('div.left-label', { dir: 'auto' }),
            mark: button('bookmark', 'Bookmark this page', () => this.toggleBookmark()),
            undo: button('back', 'Return to previous place', () => { haptic(); this.#undoSkip() }),
            more: button('more', 'Menu', e => this.#mainMenu(e.currentTarget)),
            count: h('div.count'),
        }
        this.els.progress = h('div.progress', this.els.count)
        this.scrub = slider({ min: 0, max: 1, label: 'Position in book', cls: 'scrub',
            oninput: v => this.#scrubbing(v), onchange: v => this.#scrubbed(v) })
        this.bubble = h('div.bubble.glass', h('b', { dir: 'auto' }), h('span'))
        this.rail = h('div.rail') // where the scrolling page has its bar
        el.append(h('div.top', this.els.close, this.els.left, this.els.mark),
            this.bubble, this.rail,
            h('div.bottom', this.els.undo, this.els.progress, this.els.more))
        el.inert = true
    }

    showChrome(on, now) {
        if (on === !!this.chromeOn) return
        this.chromeOn = on
        this.root.classList.toggle('chrome-on', on)
        this.chrome.inert = !on
        if (now) this.chrome.getAnimations({ subtree: true }).forEach(a => a.finish())
        native?.setBars(on)
        this.dispatchEvent(new CustomEvent('controls', { detail: on }))
        if (on) this.#update()
    }

    #update(light) {
        const { stage, els } = this
        if (!stage?.loc) return
        const { counts } = this
        const page = this.page
        els.left.textContent = this.told ?? (this.blink.on ? this.rec.title : this.pagesLeft())
        this.moment.place()
        this.margin.draw()
        els.count.textContent = counts ? `${page} of ${counts.total}` : page ? `Page ${page}` : `${Math.round(this.progress * 100)}%`
        this.scrub.set(counts ? (page - 1) / Math.max(1, counts.total - 1) : this.progress)
        this.scrub.classList.toggle('off', !counts)
        this.#showMark()
        els.undo.classList.toggle('gone', !this.history)
        if (this.history) els.undo.innerHTML = icon(this.history.back ? 'back' : 'forward')
        if (light) this.pager?.paintFurniture()
    }
    /** The bookmark in the controls, and the ribbon over scrolling text. */
    #showMark() {
        const { els } = this, marked = this.#bookmarksOn(this.stage.loc).length > 0
        if (els.mark.dataset.on !== String(marked)) {
            els.mark.dataset.on = marked
            els.mark.innerHTML = icon(marked ? 'bookmarkFill' : 'bookmark')
            els.mark.setAttribute('aria-label', marked ? 'Remove bookmark' : 'Bookmark this page')
            this.ribbon.classList.toggle('on', marked)
        }
    }
    /** What lies over the page goes by its measures; the ribbon has the same place and size as on the paper of a turning page. */
    #fitControls() {
        const { metrics: m, root, ribbon: { style } } = this, { width, tail, notch } = RIBBON
        root.classList.toggle('low', m.low)
        for (const [name, v] of [['--head', m.head], ['--foot', m.foot], ['--leaf', 2 * m.mx + m.colW]]) root.style.setProperty(name, v + 'px')
        style.left = (m.full.W - m.W) / 2 + ribbonLeft(m) + 'px'
        style.width = width + 'px'
        style.height = m.sat + tail + 'px'
        style.clipPath = `polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - ${notch}px), 0 100%)`
    }

    #scrubPage(v) { return 1 + Math.round(v * (this.counts.total - 1)) }
    #scrubbing(v) {
        if (!this.counts) return
        const page = this.#scrubPage(v)
        let chapter = ''
        for (const t of this.toc) if (t.page <= page) chapter = t.label
        this.bubble.firstChild.textContent = chapter || this.rec.title
        this.bubble.lastChild.textContent = `Page ${page}`
        this.bubble.style.setProperty('--p', v)
        this.bubble.classList.add('on')
        this.els.count.textContent = `${page} of ${this.counts.total}`
    }
    #scrubbed(v) {
        this.bubble.classList.remove('on')
        if (this.counts && this.#scrubPage(v) !== this.page) this.goTo(this.locate(this.#scrubPage(v)))
    }

    #mainMenu(anchor) {
        menu({
            anchor, morph: true, dark: this.style.dark, width: 249, roomy: true, cls: 'book.paper',
            items: [
                { row: [
                    { icon: 'guide', label: 'Line Guide', ...this.guide?.on ? { items: this.#guideItems(), head: true } : { action: () => this.toggleGuide(true) } },
                    { icon: 'share', label: 'Share', action: () => this.shareBook() },
                ] }, '-',
                { icon: 'contents', label: 'Contents', action: () => contentsSheet(this) },
                { icon: 'search', label: 'Search Book', action: () => searchSheet(this) },
                { icon: 'themes', label: 'Themes & Settings', action: () => themesSheet(this) },
            ],
        })
    }

    shareBook() {
        const { title, author } = this.rec
        shareText(author ? `${title} — ${author}` : title)
    }

    /* ------------------------------ bookmarks --------------------------- */

    #bookmarksOn(p) {
        const { rec, stage, flow } = this
        if (flow) {
            // From half a screen before the place until a full screen after it, the nearest first. At the end of
            // the book the text can't come up any further, so everything on the screen counts.
            const { H } = this.metrics, before = flow.atEnd ? H : H / 2
            return (rec?.bookmarks ?? []).map(b => ({ b, past: flow.past(b) })).filter(x => x.past != null && x.past >= -before && x.past <= H)
                .sort((x, y) => Math.abs(x.past) - Math.abs(y.past)).map(x => x.b)
        }
        const list = rec?.bookmarks?.filter(b => b.s === p.s) ?? []
        if (!list.length || !stage) return []
        const v = stage.views.get(p.s)
        if (!v?.ready) return []
        return list.filter(b => (b.o ? v.pageOfOffset(b.o) : 0) === p.k)
    }

    toggleBookmark() {
        const { stage, rec } = this
        if (!stage?.loc) return
        const here = this.#bookmarksOn(stage.loc)
        haptic('heavy')
        const gone = this.flow ? here.slice(0, 1) : here // two on one page show as one there
        if (here.length) rec.bookmarks = rec.bookmarks.filter(b => !gone.includes(b))
        else {
            const o = stage.offset(), v = stage.view()
            rec.bookmarks.push({ s: stage.loc.s, o, t: Date.now(),
                text: opening(v.textBetween(o, Math.min(v.length, o + 160))) })
        }
        save()
        this.#tell(`Bookmark: ${here.length ? 'Removed' : 'Added'}`)
        this.bookmarksChanged()
        move(this.els.mark, [{ transform: 'scale(.8)' }, { transform: 'none' }], { spring: [.32, .5] }).finished.then(a => a.cancel()).catch(() => {})
    }

    /** For a moment in the place of "pages left". */
    #tell(text) {
        clearTimeout(this.telling)
        this.told = text
        this.telling = setTimeout(() => { this.told = null; this.#update() }, TOLD)
    }

    bookmarksChanged() {
        this.pager?.invalidate()
        this.pager?.paintFurniture()
        this.#update()
    }

    /* --------------------------- highlights ----------------------------- */

    #redrawMarks(s) {
        const v = this.stage?.views.get(s)
        if (!v?.ready) return
        drawHighlights(v, this.rec.highlights, this.style)
        this.stage.marksChanged(s)
    }

    addHighlight(color, note) {
        const { view, a, b } = this.selection
        const text = this.selection.text
        // one passage, one highlight: absorb what it overlaps
        const over = this.rec.highlights.filter(x => x.s === view.index && x.a < b && x.b > a)
        const hl = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), s: view.index,
            a: Math.min(a, ...over.map(x => x.a)), b: Math.max(b, ...over.map(x => x.b)), color, text,
            note: [note, ...over.map(x => x.note)].filter(Boolean).join('\n') || undefined, t: Date.now() }
        if (over.length) hl.text = view.textBetween(hl.a, hl.b)
        this.rec.highlights = this.rec.highlights.filter(x => !over.includes(x)).concat(hl)
        this.prefs.lastColor = color
        save()
        this.#redrawMarks(view.index)
        return hl
    }
    changeHighlight(hl, change) {
        Object.assign(hl, change)
        if (change.color) this.prefs.lastColor = change.color
        save()
        this.#redrawMarks(hl.s)
    }
    removeHighlight(hl) { this.removeMarks('highlights', [hl]) }
    /** kind: bookmarks | highlights. All in one go: written, dated for sync and drawn once. */
    removeMarks(kind, marks) {
        const gone = new Set(marks.map(keyOf))
        this.rec[kind] = this.rec[kind].filter(m => !gone.has(keyOf(m)))
        save()
        if (kind === 'bookmarks') this.bookmarksChanged()
        else for (const s of new Set(marks.map(m => m.s))) this.#redrawMarks(s)
        this.dispatchEvent(new CustomEvent('marks'))
    }

    #colorRow(current, pick) {
        return h('div.colors', { 'data-nodrag': '' }, [...COLORS, UNDERLINE].map(c => h('button.color' + (c.id === 'underline' ? '.under' : ''), {
            type: 'button', 'aria-label': c.name, 'aria-pressed': c.id === current, style: { '--c': c.dot },
            onclick: () => { haptic(); pick(c.id) },
        }, c.id === 'underline' ? iconEl('underline') : c.id === current ? iconEl('check') : null)))
    }

    #highlightMenu(hl) {
        const v = this.stage.views.get(hl.s)
        const host = v.el.getBoundingClientRect()
        const rects = v.rects(hl.a, hl.b).map(r => ({ l: host.left + r.x, t: host.top + r.y, r: host.left + r.x + r.w, b: host.top + r.y + r.h }))
            .filter(r => r.r > 0 && r.l < innerWidth)
        if (!rects.length) return
        const box = { left: Math.min(...rects.map(r => r.l)), right: Math.max(...rects.map(r => r.r)),
            top: Math.min(...rects.map(r => r.t)), bottom: Math.max(...rects.map(r => r.b)) }
        let m
        const row = this.#colorRow(hl.color, color => { this.changeHighlight(hl, { color }); m.close() })
        m = menu({
            anchor: { getBoundingClientRect: () => ({ ...box, width: box.right - box.left, height: box.bottom - box.top }), style: {} },
            dark: this.style.dark, width: 262,
            items: [{ el: row }, '-',
                { icon: 'note', label: hl.note ? 'Edit Note' : 'Add Note', action: () => noteSheet(this, hl) },
                { icon: 'copy', label: 'Copy', action: async () => { if (await copyText(hl.text)) toast('Copied', 'copy') } },
                { icon: 'share', label: 'Share…', action: () => this.shareQuote(hl.text, hl.note) }, '-',
                { icon: 'trash', label: 'Remove', danger: true, action: async () => {
                    if (!hl.note) return this.removeHighlight(hl)
                    const what = await dialog({ title: 'Remove this note?', dark: this.style.dark, actions: [
                        { label: 'Remove Note', value: 'note', danger: true },
                        { label: 'Remove Highlight & Note', value: 'all', danger: true }, { label: 'Cancel', cancel: true }] })
                    if (what === 'note') this.changeHighlight(hl, { note: undefined })
                    else if (what === 'all') this.removeHighlight(hl)
                } }],
        })
    }

    shareQuote(text, note) {
        const { title, author } = this.rec
        shareText(`“${text}”\n${note ? `\n${note}\n` : ''}\n— ${title}${author ? ', ' + author : ''}`)
    }

    /* ------------------------------ selection --------------------------- */

    clearSelection() {
        this.selMenu?.close()
        this.selMenu = null
        this.selection?.clear()
    }

    #selectionMenu() {
        const sel = this.selection
        if (!sel?.active) return
        this.selMenu?.close(true)
        const r = sel.screenRect()
        this.selMenu = menu({ floating: true, dark: this.style.dark, ...passageMenu({
            highlight: () => this.#pickColor(),
            note: () => {
                const hl = this.addHighlight(this.prefs.lastColor === 'underline' ? 'yellow' : this.prefs.lastColor)
                this.clearSelection()
                noteSheet(this, hl, true)
            },
            translate: () => { translate(sel.text); this.clearSelection() },
            lookup: () => this.#lookUp(),
            search: () => { const t = sel.text; this.clearSelection(); searchSheet(this, t.slice(0, 80)) },
            copy: async () => {
                const ok = await copyText(sel.text)
                this.clearSelection()
                if (ok) toast('Copied', 'copy')
            },
            share: () => { this.shareQuote(sel.text); this.clearSelection() },
        }), anchor: { style: {}, getBoundingClientRect: () => ({ ...r, top: r.top - ROOM.above, bottom: r.bottom + ROOM.below, width: r.right - r.left, height: r.bottom - r.top }) } })
    }

    /** The panel with the dictionary. The words stay marked as long as it is open, also after the window has changed. */
    #lookUp() {
        const { selection } = this, { view, a, b, text } = selection
        selection.hold()
        this.marked = { s: view.index, a, b }
        this.marked.panel = lookUpSheet({ reader: this, text, ...view.around(a, b), box: () => this.#wordBox(),
            onclose: () => { this.marked = null; this.#lift(); this.clearSelection() } })
        this.#showWord()
    }
    /** Where the marked words are while the page lies in its place. */
    #wordBox() {
        const { selection } = this
        if (!selection?.active) return null
        const { left, top } = selection.view.el.getBoundingClientRect()
        const [x, y = 0] = getComputedStyle(this.flow ? this.flowHost : this.host).translate.split(' ').map(v => parseFloat(v) || 0) // on its way, too
        const lines = selection.rects.map(r => new DOMRect(left - x + r.x, top - y + r.y, r.w, r.h)).filter(r => r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight)
        if (!lines.length) return null
        const [l, t, r, b] = [Math.min(...lines.map(r => r.left)), Math.min(...lines.map(r => r.top)), Math.max(...lines.map(r => r.right)), Math.max(...lines.map(r => r.bottom))]
        return new DOMRect(l, t, r - l, b - t)
    }
    /** Moves the page aside just as far as the panel would cover the marked words. */
    #showWord() {
        const s = this.marked.panel, box = this.#wordBox(), side = s.panel.classList.contains('aside')
        s.panel.style.width = ''
        if (!box) return this.#lift()
        let { place } = s
        const css = getComputedStyle(document.documentElement), inset = name => (parseFloat(css.getPropertyValue(name)) || 0) + CLEAR
        if (!side) return this.#lift(0, Math.max(0, Math.min(box.bottom + CLEAR - place.top, box.top - inset('--sat')))) // of a long passage the beginning
        if (box.bottom <= place.top || box.top >= place.bottom) return this.#lift()
        const room = () => place.left > innerWidth / 2 - place.width / 2 ? [inset('--sal'), place.left - CLEAR] : [place.right + CLEAR, innerWidth - inset('--sar')]
        let [from, to] = room()
        if (box.width > to - from) { // a long word in very large letters: the panel gives way as far as it can
            s.panel.style.width = Math.max(NARROW, Math.floor(place.width - box.width + to - from)) + 'px';
            ({ place } = s);
            [from, to] = room()
        }
        // wider than what is left beside the panel: as much of its beginning as there is room for
        this.#lift(box.width > to - from ? box.left - from : box.right > to ? box.right - to : Math.min(0, box.left - from))
    }
    /** By so many pixels to the left and up; none puts the page back. Nothing is laid out for that, and the place in the book stays. */
    #lift(x = 0, y = 0) {
        if (x === this.lifted.x && y === this.lifted.y) return
        this.lifted = { x, y }
        for (const el of [this.host, this.flowHost, $('.guide', this.root), this.ribbon, this.margin.el]) {
            const from = getComputedStyle(el).translate, to = x || y ? `${-x}px ${-y}px` : 'none'
            for (const a of el.getAnimations()) if (a.id === 'lift') a.cancel()
            el.style.translate = to === 'none' ? '' : to
            const a = move(el, [{ translate: from }, { translate: to }], { spring: [.44, .92], id: 'lift' })
            a.finished.then(() => a.cancel()).catch(() => {})
        }
    }
    #markAgain() {
        const { marked, selection } = this, view = marked && this.stage?.views.get(marked.s)
        if (view?.ready && !selection.active && selection.start(view, marked.a, marked)) selection.hold()
        if (!marked?.panel || marked.panel.closed) return
        marked.panel.refit() // the word may be on the other side now, and Android tells of its edges only after the window has changed
        this.#showWord()
    }

    #pickColor() {
        const sel = this.selection
        const r = sel.screenRect()
        const hl = this.addHighlight(this.prefs.lastColor)
        this.clearSelection()
        let m
        const row = this.#colorRow(hl.color, color => { this.changeHighlight(hl, { color }); m.close() })
        m = menu({ dark: this.style.dark, width: 262, items: [{ el: row }],
            anchor: { style: {}, getBoundingClientRect: () => ({ ...r, width: r.right - r.left, height: r.bottom - r.top }) } })
    }

    /* ------------------------------- gestures --------------------------- */

    #bindPaged() {
        const el = this.host
        let g = null
        const finish = () => { clearTimeout(g?.timer); g = null; this.touching = false }
        el.addEventListener('pointerdown', e => {
            if (e.button || !this.pager?.loc) return
            if (g) { // the other thumb is already at the next page
                if (g.mode !== 'turn' || g.mouse) return
                lift(g, g.track.at(-1))
            }
            this.touching = true
            this.active = Date.now()
            g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, mode: '', track: [[e.timeStamp, e.clientX, e.clientY]],
                mouse: e.pointerType === 'mouse', top: this.#forClock(e) }
            el.setPointerCapture(e.pointerId)
            g.caught = this.pager.catch(e.clientX)
            const mine = g
            g.timer = setTimeout(() => { if (g === mine && !g.mode && !g.caught) this.#hold(g) }, 430)
        })
        el.addEventListener('pointermove', e => {
            if (!g || e.pointerId !== g.id) return
            const dx = e.clientX - g.x, dy = e.clientY - g.y
            g.track.push([e.timeStamp, e.clientX, e.clientY])
            if (g.track.length > 8) g.track.shift()
            if (!g.mode) {
                if (Math.hypot(dx, dy) < (g.mouse ? 5 : 9)) return
                clearTimeout(g.timer)
                if (g.top && dy > Math.abs(dx)) this.margin.stepAside()
                const dir = (dx < 0) !== this.book.rtl ? 1 : -1
                if (g.caught && !(e.timeStamp - g.t < QUICK && Math.abs(dx) > Math.abs(dy) && dir === (g.caught.goal ? 1 : -1))) {
                    g.mode = 'turn'
                    g.dir = dir
                    g.flight = g.caught
                    return
                }
                // a second swipe the same way means the next page, wherever it begins
                if (g.caught) this.pager.letGo(g.caught)
                const inMargin = g.x < this.metrics.mx * 1.4 || g.x > this.metrics.W - this.metrics.mx * 1.4
                if (g.mouse && !inMargin && !g.caught) {
                    g.mode = this.#selectFrom(g.x, g.y) ? 'select' : 'none'
                } else if (Math.abs(dx) > Math.abs(dy) * .9) {
                    this.clearSelection()
                    if (this.guide?.on) this.guide.pause()
                    g.dir = dir
                    g.mode = 'turn'
                    // a page that slides starts under the finger, without a jump
                    g.flight = this.pager.grab(g.dir, this.turn === 'slide' ? e.clientX : g.x, g.y)
                    if (g.flight === undefined) this.pager.ensure(g.dir)
                    if (g.flight === null) { g.mode = 'none'; g.edge = true }
                } else if (dy > 0 && !this.selection?.active && !g.top) {
                    g.mode = 'pull'
                    this.dispatchEvent(new CustomEvent('pull', { detail: { phase: 'start', x: e.clientX, y: e.clientY } }))
                } else g.mode = 'none'
            }
            if (g.mode === 'turn') {
                // the neighbouring chapter may have finished loading meanwhile
                if (g.flight === undefined) g.flight = this.pager.grab(g.dir, e.clientX, e.clientY)
                if (g.flight) this.pager.drag(g.flight, e.clientX, e.clientY)
            } else if (g.mode === 'select') this.selection.extendTo(e.clientX, e.clientY)
            else if (g.mode === 'pull')
                this.dispatchEvent(new CustomEvent('pull', { detail: { phase: 'move', dx, dy } }))
        })
        const lift = (s, [t, x, y], cancelled) => {
            finish()
            const recent = s.track.filter(p => t - p[0] < 110)
            const first = recent[0] ?? s.track[s.track.length - 1]
            const dt = Math.max(8, t - first[0]) / 1000
            const vx = (x - first[1]) / dt, vy = (y - first[2]) / dt
            if (s.mode === 'turn' && s.flight) {
                const done = this.pager.release(s.flight, cancelled ? (s.dir > 0) !== this.book.rtl ? 600 : -600 : vx)
                if (done) haptic('page')
            } else if (s.mode === 'turn') {
                // its chapter is still being laid out: the page turns as soon as it is there
                if (!cancelled && Math.abs(vx) > 260 && (vx < 0) !== this.book.rtl === s.dir > 0) { haptic('page'); this.flip(s.dir) }
            } else if (s.mode === 'pull')
                this.dispatchEvent(new CustomEvent('pull', { detail: { phase: 'end', dy: y - s.y, vy: cancelled ? -999 : vy } }))
            else if (s.mode === 'select') this.#selectionMenu()
            else if (s.edge && s.dir > 0) this.#edge(1)
            else if (!s.mode) {
                if (s.caught) this.pager.letGo(s.caught)
                if (!cancelled && !(s.caught && t - s.t > 300)) this.#tap(x, y, s.caught)
            }
        }
        const up = e => { if (g && e.pointerId === g.id) lift(g, [e.timeStamp, e.clientX, e.clientY], e.type === 'pointercancel') }
        el.addEventListener('pointerup', up)
        el.addEventListener('pointercancel', up)
        el.addEventListener('contextmenu', e => e.preventDefault())
        let wheelAt = 0, wheelSum = 0
        el.addEventListener('wheel', e => {
            e.preventDefault()
            const now = Date.now()
            if (now - wheelAt > 260) wheelSum = 0
            if (wheelSum === Infinity) { wheelAt = now; return }
            wheelAt = now
            wheelSum += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
            if (Math.abs(wheelSum) > 40) {
                this.flip(wheelSum > 0 ? 1 : -1)
                wheelSum = Infinity
            }
        }, { passive: false })
    }

    /** A finger that comes down where the phone's clock is, while that is hidden, asks for the clock and nothing else. */
    #forClock(e) { return !this.chromeOn && e.clientY < this.metrics.sat }

    #bindFlow() {
        const el = this.flowHost
        let g = null
        el.addEventListener('pointerdown', e => {
            if (e.button || !this.flow?.loc) return
            this.active = Date.now()
            g = { x: e.clientX, y: e.clientY, mode: '', top: this.#forClock(e) }
            const mine = g
            g.timer = setTimeout(() => { if (g === mine && !g.mode) this.#hold(g) }, 430)
        })
        el.addEventListener('pointermove', e => {
            if (!g) return
            if (g.mode === 'select') return this.selection.extendTo(e.clientX, e.clientY)
            if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 9) {
                clearTimeout(g.timer)
                if (g.top && e.clientY > g.y) this.margin.stepAside()
                if (e.pointerType === 'mouse' && !g.mode && this.#selectFrom(g.x, g.y)) g.mode = 'select'
                else g.mode ||= 'scroll'
            }
        })
        const end = e => {
            if (!g) return
            clearTimeout(g.timer)
            const s = g
            g = null
            if (s.mode === 'select') this.#selectionMenu()
            else if (!s.mode && e.type === 'pointerup') this.#tap(e.clientX, e.clientY)
        }
        el.addEventListener('pointerup', end)
        el.addEventListener('pointercancel', end)
        // keep the browser from scrolling while a long press selects text, and in a swipe that only asks for the clock
        el.addEventListener('touchmove', e => { if (g?.top || g?.mode === 'select') e.preventDefault() }, { passive: false })
        el.addEventListener('contextmenu', e => e.preventDefault())
        let last = 0
        el.addEventListener('scroll', () => {
            this.active = Date.now()
            if (this.flow?.loc && this.rec.bookmarks.length) this.#showMark()
            if (this.chromeOn && Date.now() - last > 80) this.showChrome(false)
            if (this.selMenu && !this.selMenu.closed) { this.selMenu.close(); this.selHidden = true }
            last = Date.now()
            clearTimeout(this.scrollTimer)
            this.scrollTimer = setTimeout(() => {
                if (this.selHidden && this.selection?.active) this.#selectionMenu()
                this.selHidden = false
            }, 260)
        }, { passive: true })
    }

    #hold(g) {
        if (this.#selectFrom(g.x, g.y)) {
            g.mode = 'select'
            haptic('heavy')
        } else {
            const img = this.#pictureAt(g.x, g.y)
            if (img) { g.mode = 'none'; haptic('heavy'); imageViewer(img) }
        }
    }

    #selectFrom(x, y) {
        const at = this.stage.at(x, y)
        if (!at || at.view.fixed) return false
        const o = at.view.caretAt(at.x, at.y, { near: 14 })
        if (o == null) return false
        this.selMenu?.close()
        this.showChrome(false)
        return this.selection.start(at.view, o)
    }

    #pictureAt(x, y) {
        const at = this.stage.at(x, y)
        if (!at) return null
        const el = at.view.elementAt(at.x, at.y)
        const img = el?.closest?.('img,svg')
        if (!img) return null
        const rect = at.view.boxOf(img)
        const { naturalWidth: w, naturalHeight: h } = img
        if (w && h) { // only the picture itself, not the space object-fit leaves around it
            const k = Math.min(rect.width / w, rect.height / h)
            const dx = (rect.width - w * k) / 2, dy = (rect.height - h * k) / 2
            Object.assign(rect, { left: rect.left + dx, top: rect.top + dy, width: w * k, height: h * k })
        }
        const inner = img.localName === 'svg' ? img.querySelector('image') : null
        const src = img.localName === 'img' ? img.currentSrc || img.src
            : inner?.href?.baseVal ?? 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(img))
        return { src, rect, invert: img.dataset.invert !== undefined, paper: at.view.fixed ? '#fff' : this.style.bg, dark: this.style.dark && !at.view.fixed }
    }

    /** flying: the tap was on a page that moved, and says nothing about what is on it. */
    #tap(x, y, flying) {
        if (this.selection?.active) return this.clearSelection()
        if (flying) return this.#zone(x, y, this.root.offsetWidth, this.root.offsetHeight, true)
        const at = this.stage.at(x, y)
        const { W, H } = { W: this.root.offsetWidth, H: this.root.offsetHeight }
        if (at && !at.view.fixed) {
            const hl = markAt(at.view, at.x, at.y)
            if (hl) { haptic(); return this.#highlightMenu(hl) }
        }
        if (at) {
            let a = null
            for (const [dx, dy] of [[0, 0], [-9, 0], [9, 0], [0, -9], [0, 9]]) {
                a = at.view.elementAt(at.x + dx, at.y + dy)?.closest?.('a')
                if (a && link(a)) break
                a = null
            }
            if (a) return this.#follow(a, at.view)
            const media = at.view.elementAt(at.x, at.y)?.closest?.('audio,video')
            if (media) return media.paused ? media.play().catch(() => {}) : media.pause()
            // a second tap on a picture opens it full screen
            const edge = this.flow ? 0 : Math.min(96, W * .2)
            const img = x > edge && x < W - edge && this.#pictureAt(x, y)
            const now = Date.now()
            if (img && this.lastTap && now - this.lastTap.t < 330 && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < 30) {
                clearTimeout(this.tapTimer)
                this.lastTap = null
                return imageViewer(img)
            }
            if (img) {
                this.lastTap = { t: now, x, y }
                clearTimeout(this.tapTimer)
                this.tapTimer = setTimeout(() => this.#zone(x, y, W, H), 270)
                return
            }
        }
        this.#zone(x, y, W, H)
    }

    #zone(x, y, W, H, onlyEdges) {
        const edge = this.flow ? 0 : Math.min(96, W * .2)
        if (!onlyEdges && this.pager && this.guide?.on && y < H - this.metrics.bottom && x > edge && x < W - edge) return this.guide.tap(y)
        if (x < edge || x > W - edge) {
            const right = x > W / 2
            const dir = this.prefs.bothMargins ? 1 : right !== this.book.rtl ? 1 : -1
            haptic('page')
            this.flip(dir)
        } else if (!onlyEdges) {
            haptic()
            this.showChrome(!this.chromeOn)
        }
    }

    async #follow(a, view) {
        haptic()
        const href = link(a)
        if (/^(https?|mailto|tel):/i.test(href)) return openLink(href, this.style.dark)
        const at = this.book.resolve(href, view.index)
        if (!at) return
        const note = await footnote(this.book, a, at).catch(() => null)
        if (note) return footnoteSheet(this, note, () => this.goTo({ s: at.index, hash: at.hash }))
        this.goTo({ s: at.index, hash: at.hash })
    }

    #bindKeys() {
        addEventListener('keydown', e => {
            if (!this.stage?.loc || e.altKey) return
            if (e.key === 'Escape') {
                e.preventDefault()
                if (closeTop()) return
                if (this.selection?.active) return this.clearSelection()
                return this.dispatchEvent(new CustomEvent('exit'))
            }
            if (anyOpen() || /input|textarea/i.test(e.target.localName)) return
            if (e.ctrlKey || e.metaKey) {
                if (e.key === 'f') { e.preventDefault(); searchSheet(this) }
                if (e.key === 'c' && this.selection?.active) copyText(this.selection.text)
                return
            }
            const fwd = this.book.rtl ? -1 : 1
            const act = {
                ArrowRight: () => this.flip(fwd), ArrowLeft: () => this.flip(-fwd),
                ArrowDown: () => this.guide?.on ? this.guide.step(1) : this.flip(1),
                ArrowUp: () => this.guide?.on ? this.guide.step(-1) : this.flip(-1),
                PageDown: () => this.flip(1), PageUp: () => this.flip(-1),
                ' ': () => this.flip(e.shiftKey ? -1 : 1),
                Home: () => this.goTo({ s: this.stage.order[0], k: 0 }),
                End: () => this.goTo({ s: this.stage.order[this.stage.order.length - 1], k: -1 }),
                b: () => this.toggleBookmark(), t: () => contentsSheet(this),
                '+': () => this.resize(1), '=': () => this.resize(1), '-': () => this.resize(-1),
                Enter: () => this.showChrome(!this.chromeOn),
            }[e.key]
            if (act) { e.preventDefault(); act() }
        })
    }

    resize(d) {
        const size = Math.max(0, Math.min(11, this.prefs.size + d))
        if (size === this.prefs.size) return false
        this.prefs.size = size
        save()
        this.restyle({ blink: false })
        return true
    }

    /* ------------------------------ line guide -------------------------- */

    toggleGuide(on) {
        this.guide ??= new LineGuide(this)
        if (on) {
            this.showChrome(false)
            this.guide.start()
        } else this.guide.off()
    }
    #guideItems() {
        const set = v => { this.prefs.guideDim = v; save(); this.guide.draw() }
        return [{ heading: 'Background Dimming' },
            ...['high', 'medium', 'low', 'none'].map(v => ({ label: v[0].toUpperCase() + v.slice(1),
                checked: this.prefs.guideDim === v, action: () => set(v) })), '-',
            { label: 'Turn Off Line Guide', action: () => this.guide.off() }]
    }

    /* ----------------------------- reading time ------------------------- */

    #tickStart() {
        this.active = Date.now()
        let last = Date.now()
        this.tick = setInterval(() => {
            const now = Date.now(), dt = Math.min(15, (now - last) / 1000)
            last = now
            // idle for three minutes, or in the background: not reading
            if (document.hidden || now - this.active > 180000) return native?.keepAwake(false)
            native?.keepAwake(this.prefs.keepAwake)
            const day = today()
            const before = db.log[day] ?? 0
            db.log[day] = before + dt
            const goal = db.goals.daily * 60
            if (db.goals.on && before < goal && db.log[day] >= goal) {
                this.moment.show()
                notification.show()
            }
            save()
        }, 10000)
    }
    #tickStop() {
        clearInterval(this.tick)
        native?.keepAwake(false)
    }
}

/* ---------------------------------- helpers ---------------------------------- */

const link = a => a.getAttribute('href') ?? a.getAttributeNS('http://www.w3.org/1999/xlink', 'href')

// skip nothing: covers and title pages are part of the book
const book0 = book => book.sections.find(s => s.linear).index

export const openLink = (url, dark) => {
    if (native) return native.openURL(url)
    const host = (() => { try { return new URL(url).host || url } catch { return url } })()
    sheet({ title: 'Open link', dark, body: h('div.pad', h('p.quiet', host),
        h('a.wide.main', { href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Open in browser')) })
}

export const shareText = async text => {
    if (native) return native.share(text)
    if (navigator.share) try { return await navigator.share({ text }) } catch (e) { if (e.name === 'AbortError') return }
    if (await copyText(text)) toast('Copied', 'copy')
}

const translate = text => {
    if (native) return native.translate(text)
    const lang = (navigator.language || 'en').slice(0, 2)
    openLink(`https://translate.google.com/?sl=auto&tl=${lang}&text=${encodeURIComponent(text.trim())}&op=translate`)
}

const EPUB_NS = 'http://www.idpf.org/2007/ops'
const types = el => ((el?.getAttributeNS?.(EPUB_NS, 'type') ?? '') + ' ' + (el?.getAttribute?.('epub:type') ?? '')
    + ' ' + (el?.getAttribute?.('role') ?? '')).toLowerCase()

/** If a link points at a foot- or endnote, returns the note's own content. */
const footnote = async (book, a, at) => {
    if (!at.hash) return null
    const kind = types(a)
    if (/backlink/.test(kind)) return null
    const sure = /noteref|biblioref|glossref/.test(kind)
    const label = a.textContent.trim()
    const win = a.ownerDocument.defaultView
    const raised = a.closest('sup') || a.querySelector('sup') || /super|top/.test(win.getComputedStyle(a).verticalAlign)
    if (!sure && !(/^[[(]?(\d{1,4}|[*†‡§¶]{1,3}|[a-z])[\])]?$/i.test(label) && raised)) return null
    const doc = await book.sectionDocument(at.index)
    let el = doc.getElementById(at.hash) ?? doc.querySelector(`[name="${CSS.escape(at.hash)}"]`)
    if (!el) return null
    const inline = /^(a|span|sup|sub|em|strong|i|b|small)$/
    while (inline.test(el.localName) && el.parentElement && el.parentElement.localName !== 'body') el = el.parentElement
    if (inline.test(el.localName)) el = el.nextElementSibling ?? el
    // a definition list keeps its text in the element that follows
    if (el.localName === 'dt') el = el.nextElementSibling ?? el
    const text = el.textContent.trim()
    if (!text || text.length > 6000) return null
    const out = h('div.note-text')
    const KEEP = /^(p|em|i|b|strong|sup|sub|br|ul|ol|li|blockquote|cite|q|div)$/
    const copy = (from, to) => {
        for (const n of from.childNodes) {
            if (n.nodeType === 3) to.append(n.data)
            else if (n.nodeType === 1 && !/backlink/.test(types(n)) && !/^[↩↑⤴←\s]+︎?$/.test(n.textContent || 'x')) {
                if (KEEP.test(n.localName)) {
                    const c = document.createElement(n.localName)
                    copy(n, c)
                    to.append(c)
                } else copy(n, to)
            }
        }
    }
    copy(el, out)
    out.lang = doc.documentElement.lang || book.metadata.language
    return { label, el: out }
}

const LENS = .24  // where its middle stands in Scroll, as a part of the height
const NEAR = 120   // a line so many pixels away still comes into it; else there is a picture, or nothing

/** Keeps one line lit and dims the rest of the page. On pages the lens goes from line to line. In Scroll it stands still, the
 *  text moves under it, and when that stops the nearest line settles in it. */
class LineGuide {
    on = false
    i = 0
    #kept = null // { s, o, at }: the word the lens is for, as long as nobody has moved since

    constructor(reader) {
        this.r = reader
        this.el = $('.guide', reader.root)
        this.el.append(h('div.shade.a'), h('div.shade.b'), h('div.lens'))
        const host = reader.flowHost, rest = () => { if (this.on && reader.flow?.loc && !reader.blink.on && !reader.laying) this.settle() }
        let timer = 0
        if ('onscrollend' in host) host.addEventListener('scrollend', rest)
        else host.addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(rest, 180) }, { passive: true })
    }
    start() { this.on = true; this.i = 0; this.#kept = null; this.resume() }
    resume(now) {
        if (!this.on) return
        const { flow } = this.r
        if (flow) {
            if (!flow.loc) return
            flow.makeRoom(this.middle)
            return this.settle(now)
        }
        this.list = this.lines()
        if (this.i === Infinity) this.i = this.list.length - 1
        this.i = Math.max(0, Math.min(this.i, this.list.length - 1))
        this.draw()
    }
    pause() { this.el.classList.remove('on') }
    off() { this.on = false; this.pause(); this.r.flow?.makeRoom(null) }
    draw() {
        const { flow, pager, metrics: m, prefs } = this.r, line = flow ? { h: this.tall ?? this.r.style.fs * 1.5 } : this.list?.[this.i]
        if (!this.on || !line || pager?.busy) return this.pause()
        const col = m.cols > 1 && line.x > m.W / 2 ? m.colW + m.gap : 0
        const s = this.el.style
        s.setProperty('--y', (flow ? this.middle - line.h / 2 : line.y) + 'px')
        s.setProperty('--h', line.h + 'px')
        s.setProperty('--x', (m.full.W - m.W) / 2 + col + m.mx - 15 + 'px')
        s.setProperty('--w', m.colW + 30 + 'px')
        s.setProperty('--dim', { high: .88, medium: .72, low: .48, none: 0 }[prefs.guideDim])
        this.el.classList.add('on')
    }
    async step(d) {
        if (this.r.flow) {
            const y = this.r.flowHost.scrollTop + this.middle, mid = l => l.top + l.h / 2
            const next = this.#around(y, this.r.metrics.H / 2).filter(l => (mid(l) - y) * d > 3).sort((a, b) => (mid(a) - mid(b)) * d)[0]
            haptic()
            return next ? this.#bring(next) : this.r.stage.flip(d)
        }
        const i = this.i + d
        if (i >= 0 && i < this.list.length) { this.i = i; haptic(); return this.draw() }
        this.i = d > 0 ? 0 : Infinity
        this.pause()
        if (!await this.r.stage.flip(d)) { this.i = d > 0 ? this.list.length - 1 : 0; this.draw() }
    }
    tap(y) {
        const line = this.list?.[this.i]
        if (line) this.step(y > line.y + line.h / 2 ? 1 : -1)
    }

    // pages -----------------------------------------------------------------
    lines() {
        const { pager } = this.r
        const v = pager?.view()
        if (!v?.ready || v.fixed) return []
        const { k } = pager.loc
        const x0 = v.pageX(k)
        const end = k + 1 < v.pages ? v.startOfPage(k + 1) : v.length
        return v.rects(v.startOfPage(k), end).filter(r => r.page === k)
            .map(r => ({ x: r.x - x0, y: r.y, w: r.w, h: r.h }))
    }

    // Scroll ----------------------------------------------------------------
    /** Its place on the screen, under the buttons also where the screen is low. */
    get middle() { return Math.round(Math.max(this.r.flowHost.clientHeight * LENS, this.r.metrics.top + 14)) }
    /** The chapter at this height of the scrolled text. */
    #chapterAt(y) { return [...this.r.flow.views.values()].find(v => v.placed && y >= v.slot.offsetTop && y < v.slot.offsetTop + v.height) }
    #offsetAt(v, y) {
        const { metrics: m } = this.r, top = Math.max(1, Math.min(v.height - 1, y - v.slot.offsetTop))
        return v.caretAt(v.rtl ? m.W - m.mx - 1 : m.mx + 1, top) ?? Math.round(v.length * top / v.height)
    }
    /** The lines so near to this height, measured in the scrolled text. */
    #around(y, near) {
        const out = []
        for (const v of this.r.flow.views.values()) {
            if (!v.placed || v.fixed) continue
            const { offsetTop: top } = v.slot
            if (y + near < top || y - near > top + v.height) continue
            const from = this.#offsetAt(v, y - near), to = this.#offsetAt(v, y + near)
            // whole lines: what is cut off at either end is further away than the rest
            for (const r of v.rects(Math.max(0, from - 200), Math.min(v.length, to + 200))) out.push({ top: top + r.y, h: r.h })
        }
        return out
    }
    #bring({ top, h }, now) {
        const host = this.r.flowHost, to = top + h / 2 - this.middle
        this.tall = h
        this.draw()
        if (Math.abs(to - host.scrollTop) > 1) host.scrollTo({ top: to, behavior: now || calm.matches ? 'auto' : 'smooth' })
    }
    settle(now) {
        const y = this.r.flowHost.scrollTop + this.middle, far = l => Math.abs(l.top + l.h / 2 - y)
        const line = this.#around(y, NEAR).reduce((a, b) => a && far(a) <= far(b) ? a : b, null)
        if (line && far(line) <= NEAR) this.#bring(line, now)
        else { this.tall = null; this.draw() }
    }

    // the same word after a change of font, size, window or page turn --------
    get #at() { const { flow, pager, flowHost } = this.r; return flow ? Math.round(flowHost.scrollTop) : [pager.loc?.s, pager.loc?.k, this.i].join() }
    word() {
        const { flow, pager, flowHost } = this.r
        if (this.#kept?.at === this.#at) return this.#kept
        if (flow) {
            const y = flowHost.scrollTop + this.middle, v = this.#chapterAt(y)
            return v?.ready && !v.fixed ? { s: v.index, o: this.#offsetAt(v, y) } : null
        }
        const line = this.list?.[this.i], v = pager?.view()
        if (!line || !v?.ready) return null
        const o = v.caretAt(v.pageX(pager.loc.k) + line.x + (v.rtl ? line.w - 1 : 1), line.y + line.h / 2)
        return o == null ? null : { s: v.index, o }
    }
    /** Brings the line with this word into the lens, at once. */
    seat({ s, o }) {
        const { flow, pager, flowHost } = this.r, v = this.r.stage.views.get(s)
        const box = v?.ready && !v.fixed && v.rects(o, Math.min(v.length, o + 60))[0]
        if (flow) {
            flow.makeRoom(this.middle)
            if (box && v.placed) flowHost.scrollTop = v.slot.offsetTop + box.y + box.h / 2 - this.middle
            this.settle(true)
        } else {
            this.list = this.lines()
            const { k } = pager.loc, x = box && box.x - v.pageX(k), far = l => Math.abs(l.y - box.y) + (Math.abs(l.x - x) > this.r.metrics.W / 2 ? 1e4 : 0)
            this.i = box && s === pager.loc.s && box.page === k ? this.list.reduce((a, l, i) => far(l) < far(this.list[a]) ? i : a, 0) : 0
        }
        if (box) this.#kept = { s, o, at: this.#at }
    }
}
