// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The settings, and what Recto says about itself. Both are pages of Account.
import { db, save } from './store.js'
import { system } from './system.js'
import { sync } from './sync/sync.js'
import { clearLog } from './sync/state.js'
import { LEVELS, vibration } from './vibration.js'
import { notification, updateNote } from './notification.js'
import { hues } from './colour.js'
import { appIcon, iconRow } from './appicon.js'
import { whatsNew } from './update.js'
import { trial, off } from './trial.js'
import { openLink } from './reader.js'
import { dictionariesPage } from './dictionaries.js'
import { phoneBar, TOP, TOP_NOTE, READING } from './topbar.js'
import { free } from './free.js'
import { homeLanguages, languageChosen } from './discover.js'
import { LANGUAGES, openingLanguage } from './shelf.js'
import { h, iconEl, haptic, confirm, toast, toggle, segmented, pickRow, native } from './ui.js'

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

export const percentRow = (on, onchange) => h('div.set-row', h('span', 'Battery Percentage'), toggle(on, onchange, 'Battery Percentage'))

/** Recto's own clock and battery, topbar.js. Not in a browser, which has no bar to hide. */
const barRows = () => phoneBar.canTell && h('div.card',
    phoneBar.canHide ? pickRow('Top Bar', TOP, () => phoneBar.top, id => phoneBar.choose('topBar', id), TOP_NOTE) : null,
    phoneBar.hasBattery ? percentRow(phoneBar.percent, on => phoneBar.choose('batteryPercent', on)) : null,
    pickRow('While Reading', READING, () => phoneBar.reading, id => phoneBar.choose('readingBar', id)))

/** Shows what is really true: the phone can refuse too, now or later in its own settings. */
const notificationRow = () => {
    if (!notification.possible) return null
    const flip = toggle(notification.on, on => notification.want(on), 'Notification')
    const row = h('div.set-row', { hidden: !db.goals.on }, h('span', 'Notification', h('small', 'When you reach your daily goal')), flip)
    const follow = () => row.isConnected ? flip.set(notification.on) : system.removeEventListener('posting', follow)
    system.addEventListener('posting', follow)
    return row
}

/** Likewise. On from the start, but a phone that was never asked, or said no, lets nothing through: then the row says so. */
const updateNoteRow = () => {
    if (!updateNote.possible) return null
    const name = 'Notify Me About Updates'
    if (off) return h('div.card', h('div.set-row', h('span', name), h('em', 'Off')))
    const said = h('small'), flip = toggle(updateNote.on, on => { updateNote.want(on); show() }, name)
    const show = () => { said.textContent = updateNote.blocked ? 'Recto isn’t allowed to send notifications yet. Turn this on to allow them.' : 'When a new version of Recto is ready' }
    const row = h('div.set-row', h('span', name, said), flip)
    const follow = () => {
        if (!row.isConnected) return system.removeEventListener('posting', follow)
        flip.set(updateNote.on)
        show()
    }
    system.addEventListener('posting', follow)
    show()
    return h('div.card', row)
}

/** Discover: whether it is there, the language it opens in, and its rows on Home with theirs. */
const discoverRows = (refresh, go, tabs) => {
    if (!free.possible) return null
    const said = h('small'), show = () => { said.textContent = homeLanguages().map(l => LANGUAGES[l]).join(', ') || 'None' }
    const languages = h('button.set-row', { type: 'button', onclick: () => go('Languages on Home', () => h('div.pad',
        h('div.card', free.languages.map(l => h('div.set-row', h('span', LANGUAGES[l]), toggle(homeLanguages().includes(l), v => {
            const now = homeLanguages()
            db.prefs.freeLanguages = free.languages.filter(x => x === l ? v : now.includes(x))
            save()
            refresh()
        }, LANGUAGES[l])))),
        h('p.quiet', 'The free books on Home come in these languages. In Discover you find all of them.'))) }, h('span', 'Languages on Home', said), iconEl('right'))
    show()
    const { prefs } = db, automatic = LANGUAGES[openingLanguage('auto', system.language)]
    const language = pickRow('Language', [['auto', 'Automatic'], ...Object.entries(LANGUAGES)], () => prefs.discoverLanguage in LANGUAGES ? prefs.discoverLanguage : 'auto',
        id => { prefs.discoverLanguage = id; languageChosen(); save(); refresh() }, `Discover opens in this language. Automatic is the language of your ${native ? 'phone' : 'browser'}, or English if there are no books in it. Now that is ${automatic}.`)
    const onHome = h('div.set-row', h('span', 'Free Books on Home', h('small', 'Two rows a day, below your goal.')),
        toggle(prefs.freeBooks ?? true, v => { prefs.freeBooks = v; look(); save(); refresh() }, 'Free Books on Home'))
    /** What doesn't count at the moment isn't there. */
    const look = () => {
        language.hidden = onHome.hidden = !free.shown
        languages.hidden = !free.on
    }
    look()
    return [h('h4', 'Discover'), h('div.card', h('div.set-row', h('span', 'Show Discover', h('small', 'Free books, in a tab and on Home. Those in your Library always stay.')),
        toggle(free.shown, v => { prefs.discover = v; look(); save(); tabs?.(); refresh() }, 'Show Discover')), language, onHome, languages)]
}

/** `go` leads to a page behind this one, `tabs` draws the tab bar again. */
export const settingsPage = (refresh, go, tabs) => {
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
            native ? brightnessRow() : null,
            h('button.set-row', { type: 'button', onclick: () => go('Dictionaries', () => dictionariesPage()) }, h('span', 'Dictionaries', h('small', 'For Look Up')), iconEl('right'))),
        h('div.card', h('div.set-row.levels', h('span', 'Colour'), hues()), iconRow(),
            native?.widget ? sw('Percentage in Widget', null, prefs, 'widgetPercent') : null,
            native?.widget ? backgroundRow() : null),
        barRows(),
        vibrationRow(),
        updateNoteRow(),
        discoverRows(refresh, go, tabs),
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
        sync.on ? null : h('p.quiet', trial ? 'Books, places, notes and highlights stay on this phone, in Recto Test. They aren’t part of the phone’s own backup.' : native ? 'Books stay on this phone. Your place, notes and highlights are also part of the phone’s own backup, if that is turned on.'
            : 'Books, notes and reading data stay in this browser.'))
}

export const aboutPage = go => h('div.pad.about-page', appIcon(),
    h('div.card', h('div.set-row', h('span', 'Version'), h('em', globalThis.RECTO_VERSION ?? 'dev')),
        h('button.set-row', { type: 'button', onclick: () => { haptic(); whatsNew() } }, h('span', 'What’s New'), iconEl('right')),
        h('button.set-row', { type: 'button', onclick: () => go('Acknowledgements', thanks) }, h('span', 'Acknowledgements'), iconEl('right')),
        h('button.set-row', { type: 'button', onclick: () => { haptic(); openLink('https://github.com/Oussamalxrd/recto') } }, h('span', 'Source Code'), iconEl('right'))),
    h('p.quiet', '© 2026 Oussamalxrd. Recto is free software under the GNU AGPL, version 3, and comes without any warranty.'))

const outside = (href, name) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, name)
const thanks = go => h('div.pad.legal',
    h('p', 'Recto is an independent reader. It is not affiliated with, or endorsed by, any bookshop or device maker.'),
    h('h4', 'Code'), h('p', 'EPUB metadata, navigation and font handling are adapted from foliate-js by John Factotum (MIT License).'),
    h('h4', 'Icons'), h('p', 'Phosphor Icons (MIT License).'),
    h('h4', 'Fonts'), h('p', 'Literata, Source Serif, Source Sans, Gelasio, EB Garamond, Charis SIL, Tinos, Inter, Nunito Sans, Atkinson Hyperlegible and OpenDyslexic, all under the SIL Open Font License 1.1.'),
    h('h4', 'Dictionaries'), h('p', 'The entries in Look Up are by the authors of ', outside('https://www.wiktionary.org/', 'Wiktionary'), ', under ', outside('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0'),
        '. They were shortened and rearranged for Recto, and remain under that licence. Arabic explained in German or French also uses ', outside('https://freedict.org/', 'FreeDict'), ' and the Arabic Wordlist by Arabeyes.org, and is under ', outside('https://www.gnu.org/licenses/gpl-3.0.html', 'GPL 3.0'), '. Each entry links to its page. They were taken out of Wiktionary with ', outside('https://github.com/tatuylonen/wiktextract', 'wiktextract'), ' by Tatu Ylonen, by way of ', outside('https://kaikki.org/', 'kaikki.org'), '.'),
    h('h4', 'Free books'), h('p', 'The books in Discover come from ', outside('https://www.gutenberg.org/', 'Project Gutenberg'), ', ', outside('https://standardebooks.org/', 'Standard Ebooks'), ', the ', outside('https://www.safahat.org/', 'Hindawi Foundation'), ' and ', outside('https://thahabi.org/', 'thahabi.org'),
        ', each straight from there. Recto keeps none of them and is not affiliated with any of them. Their licences are in the books. The paintings on some covers are in the public domain, from ', outside('https://commons.wikimedia.org/', 'Wikimedia Commons'), '.'),
    h('h4', 'Starter book'), h('p', 'Pride and Prejudice, produced by Standard Ebooks and dedicated to the public domain.'),
    h('button.wide', { type: 'button', onclick: async () => {
        const text = await fetch('licenses.txt').then(r => r.text()).catch(() => 'The licence texts are in licenses.txt, next to the app.')
        go('Licence Texts', () => h('div.pad.legal', h('pre', text)))
    } }, 'Licence Texts'))
