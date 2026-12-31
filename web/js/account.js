// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Account: who is reading, signing in with Google, what is seen of the syncing, and the way to the settings.
import { db, save, books } from './store.js'
import { h, fill, iconEl, button, native, haptic, sheet, toast, toggle, confirm, dialog, move } from './ui.js'
import { sync, available } from './sync/sync.js'
import { drive } from './sync/drive.js'
import { me } from './me.js'
import { face, pictureMenu } from './picture.js'
import { settingsPage, aboutPage } from './settings.js'
import { updatesRow } from './update.js'
import { trial, off } from './trial.js'

let app
export const bindAccount = a => { app = a }

const ago = t => {
    const m = Math.round((Date.now() - t) / 60000)
    if (!t) return 'Not synced yet'
    if (m < 2) return 'Synced just now'
    if (m < 60) return `Synced ${m} minutes ago`
    const d = new Date(t)
    return 'Synced ' + (d.toDateString() === new Date().toDateString() ? 'at ' + d.toLocaleTimeString([], { timeStyle: 'short' }) : 'on ' + d.toLocaleDateString([], { dateStyle: 'medium' }))
}
const line = () => {
    const { step, waiting } = sync
    const wait = waiting ? ` · ${waiting} large ${waiting === 1 ? 'book waits' : 'books wait'} for Wi-Fi` : ''
    return {
        working: step ? step.up ? `Uploading book ${step.n} of ${step.of}` : `Downloading, ${step.of} to go` : 'Syncing…',
        offline: 'Offline. Syncs when there is a connection.', signin: 'Paused. Sign in again to carry on.',
        full: 'Your Google Drive is full', error: sync.message + '. Trying again soon.',
    }[sync.state] ?? ago(db.sync?.last) + wait
}

/** The same in a word or two, for the end of a row. */
const brief = () => ({ working: 'Syncing…', offline: 'Offline', signin: 'Paused', full: 'Drive is full', error: 'Trying again soon' })[sync.state]
    ?? ago(db.sync?.last).replace(/^Synced (at |on )?/, '').replace(/^./, c => c.toUpperCase())

const live = (el, paint) => {
    const f = () => el.isConnected ? paint() : sync.removeEventListener('change', f)
    paint()
    // connected by the time anything changes
    setTimeout(() => sync.addEventListener('change', f))
    return el
}

export const signIn = async () => {
    haptic()
    try {
        await sync.signIn()
        toast(`Signed in as ${db.sync.email}`, 'done')
        return true
    } catch (e) {
        if (e.kind === 'cancelled') { if (e.message === 'scope') toast('Recto needs the Google Drive permission to sync') }
        else if (trial && ['offline', 'setup'].includes(e.kind)) toast('Sign-in is off in Recto Test')
        else if (e.kind === 'offline') toast('No connection to Google')
        else dialog({ title: 'Google sign-in didn’t work', actions: [{ label: 'OK' }],
            message: e.kind === 'setup' ? 'This copy of Recto isn’t registered with Google.' : e.message || 'Try again in a moment.' })
        return false
    }
}
// Google's script has to be there before the tap that opens its window
const ready = () => { if (!native) drive.prepare().catch(() => {}) }

/** The card on Home: an invitation, or a note that syncing has stopped. */
export const syncCard = () => {
    if (!available) return null
    const el = h('div.notice')
    return live(el, () => {
        const paused = sync.on && sync.state === 'signin'
        el.hidden = sync.on ? !paused : !!db.prefs.noSignIn || !books().length
        if (el.hidden) return el.replaceChildren()
        ready()
        fill(el, h('button.body', { type: 'button', onclick: accountSheet }, iconEl('cloudDone'),
            h('span', h('b', paused ? 'Sync is paused' : 'Sync your books'), h('small', paused ? db.sync.email : 'With your Google account'))),
        paused ? null : h('button.quiet', { type: 'button', onclick: () => { db.prefs.noSignIn = true; save(); el.hidden = true } }, 'Later'),
        h('button.do', { type: 'button', onclick: press }, 'Sign In'))
    })
}

/* ---------------------------------- pages -------------------------------- */

const row = (ic, label, onclick, ...end) => h('button.set-row', { type: 'button', onclick }, iconEl(ic), h('span', label), end, iconEl('right'))
const press = async e => { // Google's window opens once
    const b = e.currentTarget
    b.disabled = true
    await signIn()
    b.disabled = false
}

const syncRow = go => {
    const said = h('em')
    return live(row('sync', 'Sync', () => go('Sync', syncPage), said), () => { said.textContent = sync.on ? brief() : '' })
}

const front = (go, again) => {
    const { on } = sync, { typed } = me
    const rename = async () => {
        haptic()
        const name = await dialog({ title: 'Your Name', input: { value: typed, placeholder: 'Name', optional: true, max: 60 }, actions: [{ label: 'Cancel', cancel: true }, { label: 'Done' }] })
        if (name === null) return
        me.set({ name })
        again()
    }
    return [
        h('div.card.first',
            h('div.who', h('button.portrait', { type: 'button', 'aria-label': 'Your picture', onclick: e => pictureMenu(e.currentTarget) }, face()),
                on ? h('div.names', h('b', { dir: 'auto' }, db.sync.name || db.sync.email), db.sync.name ? h('small', db.sync.email) : null)
                    : h('button.names', { type: 'button', onclick: rename }, h('b' + (typed ? '' : '.unset'), { dir: 'auto' }, typed || 'Add Your Name'), h('small', 'Only on this device'))),
            on || !available ? null : h('button.set-row.sign-in', { type: 'button', onclick: press }, h('span', 'Sign in with Google', h('small', 'Your books, places and notes on all your devices')))),
        on || !available ? null : h('p.hint', 'Everything is kept in a “Recto” folder in your own Google Drive. Recto can only see the files it put there itself.'),
        on || native ? h('div.card', on ? syncRow(go) : off ? h('div.set-row', iconEl('sync'), h('span', 'Sign-in and Sync'), h('em', 'Off')) : null, updatesRow()) : null,
        off ? h('p.hint', 'This is Recto Test, for trying out what comes next. Sign-in, sync and updates are switched off in it. Your books here stay in this app, and your real Recto isn’t touched.') : null,
        h('div.card', row('gear', 'Settings', () => go('Settings', () => settingsPage(() => app.refresh(), go, () => app.drawTabs()))), row('info', 'About', () => go('About', aboutPage))),
        on ? h('div.card', h('button.set-row', { type: 'button', onclick: async () => {
            if (!await confirm('Sign out?', 'Books on this device stay. Books that are only in Google Drive leave the shelf until you sign in again.', 'Sign Out')) return
            toast('Signing out…')
            await sync.signOut()
            toast('Signed out', 'done')
        } }, h('span', 'Sign Out'))) : null]
}

const syncPage = () => {
    const sw = (label, sub, key) => h('div.set-row', h('span', label, h('small', sub)),
        toggle(db.prefs[key] !== false, v => { db.prefs[key] = v; save(); sync.now() }, label))
    const now = h('button.set-row', { type: 'button', onclick: () => { haptic(); sync.state === 'signin' ? signIn() : sync.now() } })
    return h('div.pad',
        h('div.card', live(now, () => fill(now, h('span', sync.state === 'signin' ? 'Sign In Again' : 'Sync Now', h('small', sync.on ? line() : ''))))),
        h('div.card', sw('Download Books Automatically', 'Otherwise a book downloads when you open it', 'autoDownload'),
            native ? sw('Large Books on Wi‑Fi Only', 'Books over 20 MB wait for Wi‑Fi', 'wifiOnly') : null),
        h('p.quiet', 'Books and notes are in the “Recto” folder in your Google Drive. Recto can only see the files it put there itself.'))
}

/** One sheet; its pages take each other's place, and going back leads through them. */
export const accountSheet = () => {
    haptic()
    ready()
    const trail = [{ title: 'Account', make: front }], body = h('div.account')
    const back = button('left', 'Back', () => s.back(), 'round')
    const draw = way => {
        const { title, make, top = 0, at } = trail[trail.length - 1], keys = body.contains(document.activeElement) || document.activeElement === back
        s.setTitle(title)
        back.classList.toggle('gone', trail.length < 2)
        back.disabled = trail.length < 2
        fill(body, make(go, () => draw(0)))
        s.body.scrollTop = top
        if (keys) (way > 0 ? back : body.querySelectorAll('button')[at])?.focus({ preventScroll: true })
        if (way) move(body, [{ opacity: 0, transform: `translateX(${40 * way}px)` }, { opacity: 1, transform: 'none' }], { spring: [.4, .95] }).finished.then(a => a.cancel()).catch(() => {})
    }
    const go = (title, make) => {
        haptic()
        const here = trail[trail.length - 1]
        Object.assign(here, { top: s.body.scrollTop, at: [...body.querySelectorAll('button')].indexOf(document.activeElement) })
        trail.push({ title, make })
        draw(1)
    }
    const s = sheet({ title: 'Account', size: 'large', cls: 'account-page', left: back, right: button('close', 'Close', () => s.close(), 'round'), body })
    s.back = () => {
        if (trail.length < 2) return false
        trail.pop()
        draw(-1)
        return true
    }
    // signed in or out meanwhile, here or because Google wants it
    let who = db.sync?.email
    const watch = () => {
        if (s.closed) return sync.removeEventListener('change', watch)
        if (who === db.sync?.email) return
        who = db.sync?.email
        trail.length = 1
        draw(0)
    }
    sync.addEventListener('change', watch)
    draw(0)
}
