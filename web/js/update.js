// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// New versions of the Android app. Finding, checking and installing happen on the Android side (Updater.java); this is what
// the reader sees of it: the card on Home, the notes behind it, the row in Account, and afterwards the page "What's New".
import { db, save } from './store.js'
import { NEWS, linesOf, shortLine } from './news.js'
import { appIcon } from './appicon.js'
import { off } from './trial.js'
import { showMe } from './demo.js'
import { h, fill, iconEl, button, native, haptic, sheet, toast } from './ui.js'

const REST = 3 * 86400e3 // how long Later keeps the card away

export const update = new class extends EventTarget {
    state = 'idle'
    set(now) {
        const asked = this.state === 'checking'
        Object.assign(this, { version: null, notes: '', percent: 0, message: '' }, now, { state: now.state ?? 'idle' })
        if (this.state === 'latest' && asked) toast('Recto is up to date', 'done')
        if (this.state === 'failed' && asked) toast(this.message)
        this.#tell()
    }
    #tell() { this.dispatchEvent(new Event('change')) }
    get offered() { return !!this.version && this.state !== 'latest' }
    get working() { return ['downloading', 'installing'].includes(this.state) }
    /** How much of it is there, from 0 to 1. */
    get part() { return this.state === 'installing' ? 1 : this.percent / 100 }
    get text() {
        return { downloading: `Downloading… ${this.percent}\u00a0%`, installing: 'Installing. Recto closes; open it again.', failed: this.message }[this.state]
            || shortLine(this.notes) || 'A new version is ready'
    }
    /** Put off, and only this version. A clock that was turned back doesn't make it longer. */
    get rests() {
        const { v, t } = db.later ?? {}, gone = Date.now() - t
        return v === this.version && gone >= 0 && gone < REST
    }
    later() {
        db.later = { v: this.version, t: Date.now() }
        save()
        native?.laterUpdate?.() // no notification about it either
        this.#tell()
    }
    install() {
        haptic()
        delete db.later
        save()
        if (!native.installUpdate()) toast('Allow Recto to install its updates, then come back')
    }
}
try { if (native) update.set(JSON.parse(native.updateState())) } catch { /* none yet */ }

/** Keeps an element painted while it is on the page. */
const live = (el, paint) => {
    const f = () => el.isConnected ? paint() : update.removeEventListener('change', f)
    paint()
    update.addEventListener('change', f)
    return el
}

/** An element with the state in words and the pill that fills up. It is built anew only when something else has to stand
 *  there: a percent more must not take a button away from under a finger. */
const offer = (el, build) => {
    const said = h('small')
    let was = null
    return live(el, () => {
        el.hidden = !update.offered || (el.matches('.notice') && update.rests)
        const now = [update.state, update.version, el.hidden].join()
        if (now !== was) fill(el, el.hidden ? [] : build(said))
        was = now
        said.textContent = update.text
        el.style.setProperty('--p', update.part)
    })
}
const pill = cls => {
    const word = update.state === 'failed' ? 'Try Again' : 'Update'
    return h('button.' + cls + (update.working ? '.fills' : ''), { type: 'button', disabled: update.working, onclick: () => update.install() },
        word, update.working ? h('span', { 'aria-hidden': 'true' }, word) : null)
}

/** The release's own words, only ever as text. */
const written = () => {
    const out = h('div.release'), lines = linesOf(update.notes)
    if (!lines.length) lines.push({ text: 'Fixes and improvements.' })
    let list
    for (const { item, text } of lines) {
        if (!item) { list = null; out.append(h('p', text)); continue }
        if (!list) out.append(list = h('ul'))
        list.append(h('li', text))
    }
    return out
}
const notes = () => {
    haptic()
    const s = sheet({ title: `Recto ${update.version}`, size: 'large', cls: 'account-page.with-foot', left: h('span'),
        right: button('close', 'Close', () => s.close(), 'round'), body: written() })
    s.panel.append(offer(h('div.foot-bar'), said => [update.state === 'available' ? null : said, pill('wide.main'),
        update.working ? null : h('button.wide.plain', { type: 'button', onclick: () => { haptic(); s.close(); update.later() } }, 'Later')]))
}

/** The notification was tapped. Taken back meanwhile, or installed: then GitHub says so. */
export const openUpdate = () => update.offered ? notes() : native.checkUpdate()

/** The card at the top of Home. */
export const updateCard = () => offer(h('div.notice.offer'), said => [
    h('button.body', { type: 'button', onclick: notes }, appIcon(), h('span', h('b', `Recto ${update.version} is ready`), said)), pill('do')])

/** A button with a red dot for as long as an update waits, also after Later. */
export const dotted = (el, name) => live(el, () => {
    el.classList.toggle('dotted', update.offered)
    el.setAttribute('aria-label', name + (update.offered ? ', an update is ready' : ''))
})

/** The row in Account. In a browser there is none: that has the newest version by itself. */
export const updatesRow = () => {
    if (!native) return null
    if (off) return h('div.set-row', iconEl('download'), h('span', 'Updates'), h('em', 'Off'))
    const row = h('button.set-row', { type: 'button', onclick: () => {
        if (update.offered) return notes()
        haptic()
        native.checkUpdate()
    } })
    return live(row, () => fill(row, iconEl('download'), h('span', 'Updates', update.offered && update.state !== 'available' ? h('small', update.text) : null),
        update.offered ? h('i.red-dot') : null,
        h('em', update.offered ? `${update.version} available` : update.state === 'checking' ? 'Checking…' : globalThis.RECTO_VERSION), iconEl('right')))
}

/** What the newest page of news.js says. onclose hears whether it was swept away. */
export const whatsNew = onclose => {
    const title = 'What’s New in Recto'
    const s = sheet({ title, size: 'large', cls: 'account-page.with-foot.news', onclose, body: [appIcon(), h('h2', title),
        h('ul', NEWS[0].rows.filter(r => native || !r.app).map(r => h('li', h('span.sign' + (r.tinted ? '.tinted' : ''), iconEl(r.icon)), h('div', h('b', r.title), h('p', r.text),
            r.show ? h('button.show-me', { type: 'button', 'aria-label': `Show Me: ${r.title}`, onclick: e => showMe(r.show, e.currentTarget) }, 'Show Me') : null))))] })
    s.panel.append(h('div.foot-bar', h('button.wide.main', { type: 'button', onclick: () => { haptic(); s.close() } }, 'Continue')))
}
