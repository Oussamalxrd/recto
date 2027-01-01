// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The page Dictionaries: what Look Up can use, to download and to delete. It stands in Settings and opens over a book too,
// and the panel of Look Up has one of its rows where the dictionary for the book is missing.
import { h, fill, button, haptic, dialog, sheet } from './ui.js'
import { shelf } from './dictionary/shelf.js'
import { nameOf, titleOf, partsOfId } from './dictionary/languages.js'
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

/** "German", or "German explained in English". */
const saidOf = id => { const { code } = partsOfId(id); return id === code ? nameOf(code) : `${nameOf(code)} explained in ${nameOf(partsOfId(id).into)}` }
const ask = (code, dark) => dialog({ title: partsOfId(code).code === code ? `Delete the ${nameOf(code)} dictionary?` : `Delete ${saidOf(code)}?`, dark,
    message: (shelf.hereOf(partsOfId(code).code).length > 1 ? '' : 'Look Up needs it for this language. ') + (off ? 'Recto Test can’t download it again.' : 'You can download it again.'), actions: [{ label: 'Cancel', cancel: true }, { label: 'Delete', danger: true }] })

/** How a row looks: the name, a note under it, what can be done, and the bar of a download. */
export const rowOf = (name, beta, note, ...does) => h('div.set-row.dictionary', h('span', name, beta ? h('i.beta', 'Beta') : null, note), ...does)
export const weighs = size => `Wiktionary · ${megabytes(size)}`
/** A language, how things stand with its dictionary, and what can be done about that. `offer`: only what is missing, for the panel.
 *  One that explains it in another language is called after that: it stands below its own one. */
export const dictionaryRow = (code, { dark, offer = false } = {}) => {
    const pair = partsOfId(code).code !== code, note = h('small', { role: 'status' }), fills = h('div.coming', h('div')), does = h('div.does')
    const row = rowOf(pair ? nameOf(partsOfId(code).into) : offer && titleOf(code) === nameOf(code) ? `${nameOf(code)} Dictionary` : titleOf(code), shelf.of(code).beta, note, does, fills)
    const act = (label, f, cls = '') => h('button' + cls, { type: 'button', 'aria-label': `${label}: ${saidOf(code)}`, onclick: () => { haptic(); f() } }, label)
    let was = null
    const paint = () => {
        const { size, here, newer, part, wrong, offered } = shelf.of(code), coming = part !== undefined
        note.textContent = coming ? `Downloading… ${Math.floor(part * 100)}\u00a0%` : wrong ? WRONG[wrong](size) : off && !here ? 'Downloads are off in Recto Test.' : weighs(size)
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

/** A language: its own dictionary, and those that explain it in another one. */
export const cardOf = ([own, ...others]) => h('div.card', own, others.length ? h('h4', 'Explain in') : null, others)
export const dictionariesPage = ({ dark } = {}) => {
    shelf.look() // another window may have fetched or deleted one
    return h('div.pad.dictionaries', shelf.codes.map(code => cardOf(shelf.allOf(code).map(id => dictionaryRow(id, { dark })))), h('p.quiet', 'If a language has more than one, Look Up shows a switch and remembers your last choice.' + (shelf.codes.some(code => shelf.allOf(code).some(id => shelf.of(id).beta)) ? ' Beta means that many words have no meaning yet.' : '')), h('p.quiet', 'Once a dictionary is here, Look Up works without the internet. Dictionaries aren’t synced and aren’t part of a backup.'))
}

/** The same page over a book; going back leads to the book again. */
export const dictionariesSheet = dark => {
    haptic()
    const s = sheet({ title: 'Dictionaries', size: 'large', dark, left: button('left', 'Back', () => s.close(), 'round'), body: dictionariesPage({ dark }) })
    return s
}
