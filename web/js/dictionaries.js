// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The page Dictionaries: what Look Up can use, to download and to delete. It stands in Settings and opens over a book too,
// and the panel of Look Up has one of its rows where the dictionary for the book is missing.
import { h, fill, button, haptic, dialog, sheet } from './ui.js'
import { shelf } from './dictionary/shelf.js'
import { nameOf, titleOf } from './dictionary/languages.js'
import { trial, off } from './trial.js'

const megabytes = n => `${Math.max(1, Math.round(n / 1e6))}\u00a0MB`
const WRONG = {
    offline: () => trial ? 'Downloads are off in Recto Test.' : 'GitHub can’t be reached. Are you online?',
    server: () => 'GitHub doesn’t have it right now.',
    cut: () => 'The download was cut off.',
    damaged: () => 'The file arrived damaged and wasn’t kept.',
    full: size => `Not enough storage: it needs ${megabytes(size)}.`,
    place: () => 'It can’t be stored on this device.',
}

const ask = (code, dark) => dialog({ title: `Delete the ${nameOf(code)} dictionary?`, dark,
    message: 'Look Up needs it for this language. ' + (off ? 'Recto Test can’t download it again.' : 'You can download it again.'), actions: [{ label: 'Cancel', cancel: true }, { label: 'Delete', danger: true }] })

/** A language, how things stand with its dictionary, and what can be done about that. `offer`: only what is missing, for the panel. */
export const dictionaryRow = (code, { dark, offer = false } = {}) => {
    const note = h('small', { role: 'status' }), fills = h('div.coming', h('div')), does = h('div.does')
    const row = h('div.set-row.dictionary', h('span', offer && titleOf(code) === nameOf(code) ? `${nameOf(code)} Dictionary` : titleOf(code), note), does, fills)
    const act = (label, f, cls = '') => h('button' + cls, { type: 'button', 'aria-label': `${label}: ${nameOf(code)}`, onclick: () => { haptic(); f() } }, label)
    let was = null
    const paint = () => {
        const { size, here, newer, part, wrong, offered } = shelf.of(code), coming = part !== undefined
        note.textContent = coming ? `Downloading… ${Math.floor(part * 100)}\u00a0%` : wrong ? WRONG[wrong](size) : off && !here ? 'Downloads are off in Recto Test.' : `Wiktionary · ${megabytes(size)}`
        fills.hidden = !coming
        fills.style.setProperty('--p', part ?? 0)
        // built anew only when something else has to stand there, or a button would go from under a finger
        const now = [coming, wrong, here, newer].join()
        if (now === was) return
        const held = does.contains(document.activeElement)
        was = now
        const load = () => shelf.download(code)
        fill(does, coming ? act('Cancel', () => shelf.cancel(code))
            : [offered && !off && (wrong ? act('Try Again', load, '.main') : !here ? act('Download', load, '.main') : newer ? act('Update', load, '.main') : null),
                here && !offer ? act('Delete', async () => { if (await ask(code, dark)) shelf.remove(code) }, '.away') : null])
        if (held) does.querySelector('button')?.focus({ preventScroll: true })
    }
    let seen = false
    const follow = () => {
        if (row.isConnected) seen = true
        else if (seen) return shelf.removeEventListener('change', follow)
        paint()
    }
    shelf.addEventListener('change', follow)
    paint()
    return row
}

export const dictionariesPage = ({ dark } = {}) => {
    const card = h('div.card')
    const draw = () => fill(card, shelf.codes.map(code => dictionaryRow(code, { dark })))
    draw()
    shelf.look() // another window may have fetched or deleted one
    return h('div.pad', card, h('p.quiet', 'Once a dictionary is here, Look Up works without the internet. Dictionaries aren’t synced and aren’t part of a backup.'))
}

/** The same page over a book; going back leads to the book again. */
export const dictionariesSheet = dark => {
    haptic()
    const s = sheet({ title: 'Dictionaries', size: 'large', dark, left: button('left', 'Back', () => s.close(), 'round'), body: dictionariesPage({ dark }) })
    return s
}
