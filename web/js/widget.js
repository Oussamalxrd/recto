// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The widget on the Home Screen: what is on it is said here, Widget.java draws it. Only in the Android app.
import { db, today, changes } from './store.js'
import { reading, previous } from './library.js'
import { todays } from './goal.js'
import { goalColour } from './colour.js'

const native = globalThis.Native
let said = ''

const card = () => {
    const b = reading()[0] ?? previous()[0], { sec, goal } = todays()
    return {
        book: b ? { id: b.id, title: b.title ?? '', author: b.author ?? '', cover: String(b.cover ?? ''), ground: parseInt(b.color?.slice(1), 16) || undefined,
            percent: b.finished ? 100 : Math.max(1, Math.round((b.progress ?? 0) * 100)) } : null,
        goal: db.goals.on ? { day: today(), seconds: sec, minutes: goal } : null,
        colour: goalColour(),
        number: db.prefs.widgetPercent,
        background: db.prefs.widgetBackground,
    }
}

/** Says it if something is different. */
export const tellWidget = () => {
    if (!native?.widget) return
    const now = JSON.stringify(card())
    if (now !== said) native.widget(said = now)
}

/** Whatever changes is saved: the place, a goal, a name, news from another device. While a book is open, it waits until the end. */
export const startWidget = busy => {
    changes.addEventListener('saved', () => busy() || tellWidget())
    tellWidget()
}
