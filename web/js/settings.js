// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The settings, and what Recto says about itself. Both are pages of Account.
import { db, save } from './store.js'
import { system } from './system.js'
import { sync } from './sync/sync.js'
import { clearLog } from './sync/state.js'
import { LEVELS, vibration } from './vibration.js'
import { notification } from './notification.js'
import { hues } from './colour.js'
import { appIcon, iconRow } from './appicon.js'
import { whatsNew } from './update.js'
import { openLink } from './reader.js'
import { h, iconEl, haptic, confirm, toast, toggle, segmented, native } from './ui.js'

// "Modify system settings" is given and taken back on Android's own screen
const brightnessRow = () => {
    const note = h('small')
    const row = h('button.set-row', { type: 'button', onclick: () => native.askBrightness() }, h('span', 'Brightness Slider', note), iconEl('right'))
    const show = allowed => { note.textContent = allowed ? 'Moves the phone’s own brightness' : 'Only dims the page. Tap to let it move the phone’s brightness.' }
    show(native.canSetBrightness())
    const follow = e => row.isConnected ? show(e.detail.allowed) : system.removeEventListener('brightness', follow)
    system.addEventListener('brightness', follow)
    return row
}

const vibrationRow = () => {
    if (vibration.state() === 'none') return null
    const note = h('small', 'Touch vibration is turned off in the phone’s settings, so you won’t feel any of these.')
    const row = h('div.set-row.levels', h('span', 'Vibration'), segmented(['Off', 'Low', 'Medium', 'High'], LEVELS.indexOf(db.prefs.vibration), i => {
        db.prefs.vibration = LEVELS[i]
        vibration.set(LEVELS[i])
        save()
        vibration.show()
    }, { label: 'Vibration', quiet: true }), note)
    const look = () => { note.hidden = vibration.state() === 'on' }
    // back from the phone's settings
    const back = () => row.isConnected ? look() : document.removeEventListener('visibilitychange', back)
    document.addEventListener('visibilitychange', back)
    look()
    return h('div.card', row)
}

const GROUNDS = ['pure', 'soft']

/** Black or white, or a softer grey or white with a paper grain: Widget.java has both. */
const backgroundRow = () => h('div.set-row.levels', h('span', 'Widget Background'),
    segmented(['Pure', 'Soft'], Math.max(0, GROUNDS.indexOf(db.prefs.widgetBackground)), i => { db.prefs.widgetBackground = GROUNDS[i]; save() }, { label: 'Widget Background' }))

/** Shows what is really true: the phone can refuse too, now or later in its own settings. */
const notificationRow = () => {
    if (!notification.possible) return null
    const flip = toggle(notification.on, on => notification.want(on), 'Notification')
    const row = h('div.set-row', { hidden: !db.goals.on }, h('span', 'Notification', h('small', 'When you reach your daily goal')), flip)
    const follow = () => row.isConnected ? flip.set(notification.on) : system.removeEventListener('posting', follow)
    system.addEventListener('posting', follow)
    return row
}

export const settingsPage = refresh => {
    const { prefs, goals } = db
    const sw = (label, sub, obj, key, after) => h('div.set-row', h('span', label, sub ? h('small', sub) : null),
        toggle(!!obj[key], v => { obj[key] = v; save(); after?.(v) }, label))
    const note = notificationRow()
    return h('div.pad',
        h('h4', 'Reading'),
        h('div.card',
            sw('Both Margins Advance', 'Either side of the page turns forward', prefs, 'bothMargins'),
            native ? sw('Volume Buttons Turn Pages', null, prefs, 'volumeKeys', v => native.volumeKeys(v)) : null,
            sw('Automatic Hyphenation', null, prefs, 'hyphenate'),
            native ? sw('Keep Screen On While Reading', null, prefs, 'keepAwake') : null,
            native ? brightnessRow() : null),
        h('div.card', h('div.set-row.levels', h('span', 'Colour'), hues()), iconRow(),
            native?.widget ? sw('Percentage in Widget', null, prefs, 'widgetPercent') : null,
            native?.widget ? backgroundRow() : null),
        vibrationRow(),
        h('h4', 'Reading Goals'),
        h('div.card', sw('Reading Goals', 'Count minutes, streaks and finished books', goals, 'on', on => {
            if (note) note.hidden = !on
            if (!on) notification.drop()
            refresh()
        }), note,
            h('button.set-row', { type: 'button', onclick: async () => {
                if (!await confirm('Clear reading data?', `Reading time and streaks will be erased${sync.on ? ' on all your devices' : ''}.`, 'Clear')) return
                clearLog(db)
                notification.drop()
                sync.soon(1)
                save()
                refresh()
                toast('Reading data cleared')
            } }, h('span', 'Clear Reading Data'), iconEl('right'))),
        sync.on ? null : h('p.quiet', native ? 'Books stay on this phone. Your place, notes and highlights are also part of the phone’s own backup, if that is turned on.'
            : 'Books, notes and reading data stay in this browser.'))
}

/** `go` leads to a page behind this one. */
export const aboutPage = go => h('div.pad.about-page', appIcon(),
    h('div.card', h('div.set-row', h('span', 'Version'), h('em', globalThis.RECTO_VERSION ?? 'dev')),
        h('button.set-row', { type: 'button', onclick: () => { haptic(); whatsNew() } }, h('span', 'What’s New'), iconEl('right')),
        h('button.set-row', { type: 'button', onclick: () => go('Acknowledgements', thanks) }, h('span', 'Acknowledgements'), iconEl('right')),
        h('button.set-row', { type: 'button', onclick: () => { haptic(); openLink('https://github.com/Oussamalxrd/recto') } }, h('span', 'Source Code'), iconEl('right'))),
    h('p.quiet', '© 2026 Oussamalxrd. Recto is free software under the GNU AGPL, version 3, and comes without any warranty.'))

const thanks = go => h('div.pad.legal',
    h('p', 'Recto is an independent reader. It is not affiliated with, or endorsed by, any bookshop or device maker.'),
    h('h4', 'Code'), h('p', 'EPUB metadata, navigation and font handling are adapted from foliate-js by John Factotum (MIT License).'),
    h('h4', 'Icons'), h('p', 'Phosphor Icons (MIT License).'),
    h('h4', 'Fonts'), h('p', 'Literata, Source Serif, Source Sans, Gelasio, EB Garamond, Charis SIL, Tinos, Inter, Nunito Sans, Atkinson Hyperlegible and OpenDyslexic, all under the SIL Open Font License 1.1.'),
    h('h4', 'Starter book'), h('p', 'Pride and Prejudice, produced by Standard Ebooks and dedicated to the public domain.'),
    h('button.wide', { type: 'button', onclick: async () => {
        const text = await fetch('licenses.txt').then(r => r.text()).catch(() => 'The licence texts are in licenses.txt, next to the app.')
        go('Licence Texts', () => h('div.pad.legal', h('pre', text)))
    } }, 'Licence Texts'))
