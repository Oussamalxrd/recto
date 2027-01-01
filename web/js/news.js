// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What is new, for the page that opens once after an update, and which version may show it. The newest one stands first.
// A small fix gets no entry and shows no page. Four rows at most, of two lines each. app: only in the Android app.
// show: a demonstration of demos.js, behind the button "Show Me"; for what has to be found or done, not for what is there to see.

export const NEWS = [
    { version: '1.6.1', rows: [
        { icon: 'lookup', title: 'Better Arabic in Look Up', text: 'Arabic explained in German and French.' },
    ] },
    { version: '1.6', rows: [
        { icon: 'lookup', title: 'Look Up in another language', text: 'German explained in English, Arabic or French.', show: 'explain' },
    ] },
    { version: '1.5', rows: [
        { icon: 'lookup', title: 'Look Up, even offline', text: 'Hold a word to see what it means.', show: 'lookup' },
        { icon: 'tabDiscover', title: 'Free books in Discover', text: 'Nearly 500, in five languages.' },
        { icon: 'clock', title: 'A calmer top bar', text: 'Just time and battery, or nothing.', app: true, show: 'clock' },
    ] },
    { version: '1.4', rows: [
        { icon: 'home', title: 'A new Home and Library', text: 'Books and goals on one page, and a Library in your own order.' },
        { icon: 'widget', title: 'A Home Screen widget', text: 'The book you’re reading and today’s goal, one tap away.', app: true },
        { icon: 'user', title: 'Your picture, your colour', text: 'Your own photo in Account, and one of five colours in Settings.', tinted: true },
        { icon: 'themes', title: 'A new reading screen', text: 'Nine themes, and pages that turn more smoothly.' },
    ] },
]

/** 1.10 is newer than 1.9; 1.7.1 is newer than 1.7. Updater.java counts the same way. */
export const newer = (a, b) => {
    const x = a.split('.').map(Number), y = b.split('.').map(Number)
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
    return false
}

/** Has the reader missed the newest page? seen: the version that ran last; before 1.4 a browser didn't note it. */
export const missed = (seen, version, [page] = NEWS) => !!page && newer(page.version, seen ?? '0') && !newer(page.version, version)

/** The notes of a release, line by line: { text, item }, without the signs of Markdown. */
export const linesOf = notes => (notes ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    .map(l => ({ item: /^[-*]\s/.test(l), text: l.replace(/^#+\s*|^[-*]\s+/, '').replace(/\*\*|`/g, '') }))

export const SHORT = 30
/** Its first line, if that is short enough for the card on Home. */
export const shortLine = notes => { const [first] = linesOf(notes); return first && [...first.text].length <= SHORT ? first.text : null }
