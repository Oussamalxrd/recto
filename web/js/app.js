// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Start-up, tabs, opening and closing books, and the bridge to the Android app.
import { system } from './system.js'
import { db, load, save, flush, flushLast, files, found } from './store.js'
import { $, h, haptic, native, move, toast, dialog, closeTop, closeAll, anyOpen, steppedBack, glide } from './ui.js'
import { spineRight, quote } from './direction.js'
import { bind, drawLibrary, drawSearch, libraryBack } from './library.js'
import { endSelect } from './select.js'
import { bindHome, drawHome, newDay } from './home.js'
import { bindAccount } from './account.js'
import { me } from './me.js'
import { picture, googlePhoto } from './picture.js'
import { addBook, addFiles, addInbox, renewCovers, sharpenCovers } from './importer.js'
import { Reader } from './reader.js'
import { imageViewer } from './panels.js'
import { searches } from './searches.js'
import { READING_FONTS, fontFaceCSS } from './engine/style.js'
import { icon } from './icons.js'
import { update, whatsNew, openUpdate } from './update.js'
import { missed, newer } from './news.js'
import { vibration } from './vibration.js'
import { colour } from './colour.js'
import { startWidget, tellWidget } from './widget.js'
import { goalPage } from './goal.js'
import { notification } from './notification.js'
import { streakPage } from './streak.js'
import { phone } from './dictionary/phone.js'
import { sync } from './sync/sync.js'
import { drive } from './sync/drive.js'
import { phoneBar, TopBar } from './topbar.js'
import { free, startFree, tellFree } from './free.js'
import { bindDiscover, drawDiscover, discoverBack, wareChanged, tellCover } from './discover.js'

const flight = $('#flight'), readerEl = $('#reader'), door = $('#door'), shelf = $('#app')
/** The cover turns on its spine: 1 for one on the left, -1 on the right. */
const hinge = b => door.classList.toggle('from-right', spineRight(b)) ? -1 : 1
const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
const draw = { home: drawHome, library: drawLibrary, discover: drawDiscover, search: () => { drawSearch(); $('#search').refresh?.() } }

const app = {
    tab: 'home',
    busy: false,
    /** The id of the book on the screen. */
    get showing() { return reader.book ? reader.rec.id : null },

    refresh() {
        drawHome()
        drawLibrary()
        if (free.shown && $('#discover').firstChild) drawDiscover()
        if ($('#search').firstChild) $('#search').refresh()
    },

    showTab(name) {
        const old = this.tab
        const names = tabs()
        $('.tabbar').style.setProperty('--i', names.indexOf(name))
        for (const b of document.querySelectorAll('.tabbar button')) b.setAttribute('aria-selected', b.dataset.tab === name)
        if (old === name) return name === 'discover' && discoverBack(true) || glide($('#' + name), 0)
        endSelect(true)
        this.tab = name
        for (const n of Object.keys(TABS)) $('#' + n).hidden = n !== name
        draw[name]()
        const el = $('#' + name)
        move(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }).finished.then(a => a.cancel()).catch(() => {})
        this.tellNews()
    },

    /** The reader has switched Discover on or off in Settings, or Recto has just started. */
    drawTabs() {
        const names = tabs(), bar = $('.tabbar')
        for (const b of bar.querySelectorAll('button')) b.hidden = !names.includes(b.dataset.tab)
        bar.style.setProperty('--n', names.length)
        if (names.includes(this.tab)) bar.style.setProperty('--i', names.indexOf(this.tab))
        else this.showTab('home')
    },

    /** "What's New" opens once after an update, over Home and never over anything else. Until then the version before stays noted. */
    tellNews(ms = 500) {
        clearTimeout(this.telling)
        if (!missed(db.seen, version)) return
        this.telling = setTimeout(() => {
            if (reader.book || this.tab !== 'home' || document.hidden) return // all of them come back here
            if (this.busy || this.taking || anyOpen()) return this.tellNews()
            const before = db.seen
            const note = v => { db.seen = v; save() }
            note(version)
            whatsNew(swept => { if (swept) { note(before); this.tellNews() } }) // a book opened in this moment
        }, ms)
    },

    /** Titles fade under the status bar as the page scrolls. */
    edge(root) {
        root.onscroll ??= () => root.classList.toggle('scrolled', root.scrollTop > 6)
        root.onscroll()
    },

    /* ----- opening: the cover swings open while it grows into the page ----- */

    async openBook(id, cover, passage, { still = false } = {}) {
        if (this.busy || reader.book || !db.books[id]) return
        const b = db.books[id]
        if (await this.away(b)) {
            if (still || !await this.fetch(id) || this.busy || reader.book) return
            cover = this.findCover(id)
        }
        this.busy = true
        if (!still) haptic()
        closeAll()
        endSelect(true)
        topBar.book = true
        flight.hidden = false
        const W = innerWidth, H = innerHeight
        const r = cover?.isConnected ? cover.getBoundingClientRect() : null
        const start = r?.width ? `translate(${r.left}px,${r.top}px) scale(${r.width / W},${r.height / H})`
            : `translate(${W * .1}px,${H * .1}px) scale(.8)`
        door.hidden = !r
        door.firstChild.style.backgroundImage = `url("${files.coverURL(id, b.cover)}")`
        const way = hinge(b)
        if (r) cover.style.visibility = 'hidden'
        flight.classList.add('flying')
        const opts = still ? { duration: 1 } : { spring: [.62, 1] }
        const zoom = move(flight, [{ transform: start, opacity: r ? 1 : 0 }, { opacity: 1, offset: .15 }, { transform: 'none', opacity: 1 }], opts)
        const swing = r && move(door, [{ transform: 'perspective(1500px) rotateY(0deg)' }, { transform: `perspective(1500px) rotateY(${-9 * way}deg)`, offset: .1 },
            { transform: `perspective(1500px) rotateY(${-118 * way}deg)` }], { ...opts, spring: [.7, 1] })
        const push = move(shelf, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.93)', opacity: .5 }], { duration: still ? 1 : 420, easing: 'cubic-bezier(.3,.1,.3,1)' })
        try {
            const opening = reader.open(id)
            opening.catch(() => {})
            await Promise.all([zoom.finished, swing?.finished].map(p => p?.catch(() => {})))
            await opening
            native?.reading(true)
            db.open = id // where the next launch picks up
            save()
            if (!native?.canSetBrightness()) dim(db.prefs.brightness)
            if (passage) reader.reveal(passage.s, passage.a, passage.b)
        } catch (e) {
            console.warn(e)
            flight.hidden = true
            topBar.book = false
            reader.close()
            dialog({ title: 'This book can’t be opened', message: e.message, actions: [{ label: 'OK' }] })
        }
        door.hidden = true
        flight.classList.remove('flying')
        for (const a of [zoom, swing, push]) a?.cancel()
        shelf.inert = !flight.hidden
        shelf.style.visibility = flight.hidden ? '' : 'hidden'
        if (cover) cover.style.visibility = ''
        this.busy = false
        // put this book first on the shelf while nobody is looking
        setTimeout(() => reader.book && !this.busy && this.refresh(), 900)
    },

    /** Is the file still in Google Drive? After a new phone was set up from a backup, all of them are. */
    async away(b) {
        if (sync.on && !b.cloud && b.f?.e && !await files.hasBook(b.id)) b.cloud = true
        return !!b.cloud
    },

    /** A book that is only in Google Drive comes first. Returns whether it is still wanted. */
    async fetch(id) {
        haptic()
        if (sync.partOf(id) != null) return false // tapped twice
        const { tab } = this
        try { await sync.fetch(id) } catch (e) {
            if (!db.books[id]) return false // deleted meanwhile
            const why = { offline: 'There is no connection right now.', signin: 'Sign in to Google again first.' }[e.kind]
            dialog({ title: 'This book can’t be downloaded', message: why ?? e.message, actions: [{ label: 'OK' }] })
            return false
        }
        return !!db.books[id] && tab === this.tab && !anyOpen() && !document.hidden
    },

    async closeBook(from = 'none') {
        if (this.busy || !reader.book) return
        this.busy = true
        closeAll()
        const { rec } = reader
        const { id } = rec
        native?.reading(false)
        db.open = null
        dim(null)
        reader.close()
        bars()
        topBar.book = false
        shelf.style.visibility = ''
        shelf.inert = false
        this.refresh()
        let cover = this.findCover(id)
        const W = innerWidth, H = innerHeight
        const r = cover?.getBoundingClientRect()
        door.hidden = !r
        door.firstChild.style.backgroundImage = `url("${files.coverURL(id, rec.cover)}")`
        const way = hinge(rec)
        if (r) cover.style.visibility = 'hidden'
        flight.classList.add('flying')
        await frame()
        const end = r ? `translate(${r.left}px,${r.top}px) scale(${r.width / W},${r.height / H})` : `translate(${W * .12}px,${H * .3}px) scale(.76)`
        const opts = { spring: [.52, 1] }
        const zoom = move(flight, [{ transform: from, opacity: 1 }, { transform: end, opacity: r ? 1 : 0 }], opts)
        const swing = r && move(door, [{ transform: `perspective(1500px) rotateY(${-112 * way}deg)` }, { transform: 'perspective(1500px) rotateY(0deg)' }], { spring: [.5, 1] })
        const push = move(shelf, [{ transform: 'scale(.93)', opacity: .5 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.6,.3,1)' })
        await Promise.all([zoom.finished, swing?.finished].map(p => p?.catch(() => {})))
        flight.hidden = true
        door.hidden = true
        flight.classList.remove('flying', 'pulled')
        flight.style.transform = ''
        behind(false)
        for (const a of [zoom, swing, push]) a?.cancel()
        // the shelf may have been redrawn meanwhile
        cover = this.findCover(id) ?? cover
        for (const c of document.querySelectorAll(`.cover[data-id="${id}"]`)) c.style.visibility = ''
        this.busy = false
        sync.soon(.3)
        this.tellNews()
    },
    /** Deleted on another device. */
    async removed({ id, title }) {
        if (reader.book && reader.rec.id === id) await this.closeBook()
        toast(`${quote(title)} was deleted on another device`, 'trash')
    },

    findCover(id) {
        const root = $('#' + this.tab)
        const all = [...root.querySelectorAll(`.cover[data-id="${id}"]`)]
        const inView = el => {
            const r = el.getBoundingClientRect()
            return r.width && r.bottom > 60 && r.top < innerHeight - 60 && r.right > 0 && r.left < innerWidth
        }
        const hit = all.find(inView)
        if (hit) return hit
        all[0]?.scrollIntoView({ block: 'center', inline: 'nearest' })
        return all.find(inView) ?? null
    },

    /* ----- adding books ----- */

    pick() {
        if (native) return native.pickBooks()
        $('#picker').click()
    },
    adding(n) {
        this.taking = true
        return toast(n > 1 ? `Adding ${n} books…` : 'Adding book…', 'file', { stay: 60000 })
    },
    async take(list, run) {
        if (!list.length) return
        const n = list.length
        const done = this.adding(n)
        const out = await run(list)
        done()
        this.taking = false
        this.tellNews()
        this.refresh()
        const { added, known, failed } = out
        if (failed.length) dialog({
            title: failed.length === n && n === 1 ? 'This file can’t be added' : `${failed.length} of ${n} files couldn’t be added`,
            message: failed.slice(0, 4).map(f => n === 1 ? f.why : `${f.name}: ${f.why}`).join('\n'), actions: [{ label: 'OK' }] })
        else if (added.length > 1) toast(`${added.length} books added`, 'done')
        else if (!added.length && known.length) toast('Already in your library', 'done')
        // a single book opens straight away, as it does from any file manager
        const only = n === 1 && (added[0] ?? known[0])
        if (only) {
            if (reader.book) { if (reader.rec.id === only) return; await this.closeBook() }
            if (this.openOnAdd) { this.openOnAdd = false; return this.openBook(only) }
            if (added.length) {
                this.showTab(this.tab === 'search' ? 'library' : this.tab)
                toast(`${quote(db.books[only].title)} added`, 'done')
            }
        }
    },

    /** The notification was tapped. An open book stays as it is. */
    async goalReached() {
        while (this.busy) await new Promise(r => setTimeout(r, 50))
        if (reader.book) return
        closeAll()
        this.showTab('home')
        if (db.goals.on) streakPage()
    },

    /** The notification about a new version was tapped. An open book makes room: installing closes Recto anyway. */
    async updateFound() {
        const quiet = async () => { while (this.busy) await new Promise(r => setTimeout(r, 50)) }
        await quiet()
        closeAll()
        if (reader.book) await this.closeBook()
        await quiet()
        this.showTab('home')
        openUpdate()
    },

    /** A tap on the widget: the book at its page, or today's goal. An open book makes room. */
    async fromWidget(id) {
        const quiet = async () => { while (this.busy) await new Promise(r => setTimeout(r, 50)) }
        await quiet()
        closeAll()
        if (reader.book && reader.rec.id === id) return
        if (reader.book) await this.closeBook()
        await quiet()
        if (id) return this.openBook(id, this.findCover(id))
        this.showTab('home')
        if (db.goals.on) goalPage()
    },

    /** Android back gesture. Returns true when there was something to go back from. */
    back() {
        if (this.busy || steppedBack()) return true
        if (imageViewer.close?.()) return true
        if (anyOpen()) return closeTop()
        if (reader.book) {
            if (reader.selection?.active) reader.clearSelection()
            else this.closeBook()
            return true
        }
        if (this.tab === 'library' && libraryBack()) return true
        if (this.tab === 'discover' && discoverBack()) return true
        if (this.tab !== 'home') { this.showTab('home'); return true }
        return false
    },
}

const version = globalThis.RECTO_VERSION ?? '0'
const reader = new Reader(readerEl)
const topBar = new TopBar()
bind(app)
bindHome(app)
bindAccount(app)
free.bind(app, wareChanged)
bindDiscover(app)

reader.addEventListener('exit', () => app.closeBook())
reader.addEventListener('bars', e => bars(e.detail))
reader.addEventListener('controls', e => { topBar.controls = e.detail })
reader.addEventListener('brightness', e => brightness(e.detail))

// pull the page down to put the book away
let pulled = null
reader.addEventListener('pull', ({ detail: d }) => {
    if (app.busy) return
    if (d.phase === 'start') {
        pulled = { t: 'none' }
        flight.classList.add('pulled')
        behind(true)
    }
    else if (d.phase === 'move' && pulled) {
        const y = Math.max(0, d.dy), k = 1 - Math.min(.3, y / innerHeight * .5)
        pulled.t = `translate(${d.dx * .5 + innerWidth * (1 - k) / 2}px,${y * .8}px) scale(${k})`
        flight.style.transform = pulled.t
    } else if (d.phase === 'end' && pulled) {
        const t = pulled.t
        pulled = null
        if (d.dy > innerHeight * .15 || d.vy > 650) return app.closeBook(t)
        flight.style.transform = ''
        move(flight, [{ transform: t }, { transform: 'none' }], { spring: [.36, .9] }).finished
            .then(a => { a.cancel(); if (!pulled) { flight.classList.remove('pulled'); behind(false) } }).catch(() => {})
    }
})
// the library waits, dimmed, behind a page that is being pulled away
const behind = on => Object.assign(shelf.style, on ? { visibility: '', transform: 'scale(.93)', opacity: .5 }
    : { visibility: reader.book ? 'hidden' : '', transform: '', opacity: '' })

// The slider moves the phone's own brightness where that is allowed, so the phone's
// slider keeps working too. Anywhere else it can only darken the page.
const dim = v => { $('.dimmer').style.opacity = v == null ? 0 : (1 - v) * .82 }
const brightness = v => native?.canSetBrightness() ? native.setBrightness(v) : dim(v)
const phoneBrightness = (v, allowed) => {
    if (allowed) {
        db.prefs.brightness = null
        dim(null)
    }
    system.dispatchEvent(new CustomEvent('brightness', { detail: { v, allowed } }))
}
const bars = style => {
    const night = style ? style.dark : system.dark
    native?.barStyle(night)
    topBar.look(night, style?.low)
    $('meta[name="theme-color"]')?.setAttribute('content', style?.bg ?? (system.dark ? '#000000' : '#ffffff'))
}

/* ---------------------------------- start --------------------------------- */

// reading fonts are declared here too: previews, notes and page bitmaps use them
document.head.append(h('style', READING_FONTS.filter(f => f !== 'original').map(fontFaceCSS).join('\n')
    + fontFaceCSS('display')))

const TABS = { home: ['homeFill', 'Home'], library: ['tabLibrary', 'Library'], discover: ['tabDiscover', 'Discover'], search: ['tabSearch', 'Search'] }
const tabs = () => Object.keys(TABS).filter(n => n !== 'discover' || free.shown)
for (const b of document.querySelectorAll('.tabbar button')) {
    const [ic, label] = TABS[b.dataset.tab]
    b.innerHTML = icon(ic) + `<span>${label}</span>`
    b.addEventListener('click', () => { haptic(); app.showTab(b.dataset.tab) })
}
$('#picker').addEventListener('change', e => {
    const list = [...e.target.files]
    e.target.value = ''
    app.take(list, addFiles)
})
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('dropping') })
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dropping') })
addEventListener('drop', e => {
    e.preventDefault()
    document.body.classList.remove('dropping')
    app.take([...e.dataTransfer.files], addFiles)
})
addEventListener('keydown', e => { if (e.key === 'Escape' && !reader.book && (closeTop() || endSelect())) e.preventDefault() })
document.addEventListener('contextmenu', e => { if (!/input|textarea/i.test(e.target.localName)) e.preventDefault() })

// sheets and dialogs stay above the on-screen keyboard
let keyboard = 0
const lift = () => {
    const v = visualViewport
    const h = Math.max(keyboard, v ? innerHeight - v.height - v.offsetTop : 0)
    document.documentElement.style.setProperty('--kb', (h > 80 ? h : 0) + 'px')
    document.documentElement.classList.toggle('typing', h > 80)
}
visualViewport?.addEventListener('resize', lift)

let edges = ''
const insets = (top, bottom, left, right) => {
    const now = [top, bottom, left, right].join()
    if (now === edges) return
    edges = now
    const s = document.documentElement.style
    s.setProperty('--sat', top + 'px')
    s.setProperty('--sab', bottom + 'px')
    s.setProperty('--sal', left + 'px')
    s.setProperty('--sar', right + 'px')
    topBar.draw()
    reader.refit()
}

// The first launch finds one public-domain book on the shelf, so there is a page to turn.
const starter = async () => {
    if (db.sampled || Object.keys(db.books).length) return
    db.sampled = true
    save()
    try {
        const blob = await (globalThis.RECTO_SAMPLE?.() ?? fetch('sample.epub').then(r => r.ok ? r.blob() : null))
        if (blob) await addBook(blob)
    } catch (e) { console.warn('starter book', e) }
}

const boot = async () => {
    if (native) insets(...native.insets().split(',').map(Number))
    await Promise.all([load(), me.load(), searches.load()])
    if (!found) db.seen = version // a new install has missed nothing; noted before the first book makes it look like an old one
    vibration.set(db.prefs.vibration)
    colour.show()
    bars()
    phoneBar.start()
    system.addEventListener('change', () => reader.book || bars())
    await starter()
    app.drawTabs()
    app.refresh()
    // back to the page that was open; cleared first, so a book that breaks the page is not opened twice
    const fresh = location.hash === '#fresh' // opened with a file, by the ring on the widget or by the notification about a new version
    const last = !fresh && db.books[db.open] ? db.open : null
    db.open = null
    if (location.hash) history.replaceState(null, '', location.pathname + location.search)
    if (last) {
        flush()
        await app.openBook(last, null, null, { still: true })
    }
    // headings and covers are there when the first frame shows, within reason
    await Promise.race([new Promise(r => setTimeout(r, 600)), Promise.all([
        document.fonts.load('700 33px "Recto Display"'), document.fonts.load('600 14px Inter'),
        ...[...document.querySelectorAll('#home .likeness img, #home .cover img')].slice(0, 7).map(i => i.decode().catch(() => {})),
    ]).catch(() => {})])
    shelf.classList.add('ready')
    native?.ready(db.prefs.volumeKeys)
    if (missed(db.seen, version)) app.tellNews(fresh ? 2500 : 500)
    else if (!db.seen || newer(version, db.seen)) { // a small fix has no page
        if (native && !last) toast(`Updated to Recto ${version}`, 'done')
        db.seen = version
        save()
    }
}

// the place in the book is written down before the page may disappear
const pause = () => { reader.remember(); flushLast(); tellWidget(); sync.now() }
document.addEventListener('visibilitychange', () => {
    if (document.hidden) return pause()
    if (newDay() && !reader.book && !app.busy) app.refresh()
    app.tellNews()
    tellWidget()
    sync.soon(.2)
})
addEventListener('pagehide', pause)

// called from the Android side
globalThis.recto = {
    app, reader, db,
    back: () => app.back(),
    volume: dir => reader.flip(dir),
    pause,
    brightness: phoneBrightness,
    posting: (kind, allowed, asked) => notification.answer(kind, allowed, asked),
    goalReached: () => app.goalReached(),
    updateFound: () => app.updateFound(),
    widget: { book: id => app.fromWidget(id), goal: () => app.fromWidget() },
    update: state => update.set(state),
    status: s => phoneBar.tell(s),
    drive, sync, picture,
    dictionary: said => phone.tell(said),
    free: said => 'cover' in said ? tellCover(said) : tellFree(said),
    copying: n => app.adding(n),
    say: text => toast(text, 'file'),
    inbox: (json, open) => { app.openOnAdd = open; return app.take(JSON.parse(json), addInbox) },
    insets,
    keyboard: h => { keyboard = h; lift() },
    night: on => system.set(on),
}
try { await boot() } catch (e) { globalThis.RECTO_FAILED?.(); throw e } // start.js
sync.start({ refresh: () => reader.book || app.busy || app.refresh(), reader, removed: b => app.removed(b), photo: googlePhoto })
globalThis.recto.booted = true
startWidget(() => reader.book)
startFree()
setTimeout(async () => { if ([await renewCovers(), await sharpenCovers()].includes(true) && !reader.book && !app.busy) app.refresh() }, 1500)
