// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The phone's own notification when the goal is reached. Android draws it and holds the permission
// (GoalNote.java); a browser has the message in the book.
import { db, save } from './store.js'
import { system } from './system.js'
import { many, todays } from './goal.js'
import { streak } from './streak.js'
import { goalColour } from './colour.js'

const native = globalThis.Native

export const notification = {
    possible: !!native?.postGoal,
    /** What the reader wants is kept on this device; the phone has the last word. */
    get on() { return !!db.prefs.goalNote && native.canPost() },
    want(on) {
        db.prefs.goalNote = on
        save()
        if (on) native.askToPost() // answered through answer()
    },
    /** From Android: after the question, and whenever the app comes back. */
    answer(allowed, asked) {
        if (asked && !allowed && db.prefs.goalNote) {
            db.prefs.goalNote = false
            save()
        }
        system.dispatchEvent(new Event('posting'))
    },
    show() {
        if (!this.possible || !this.on) return
        const { min } = todays(), { now } = streak(), read = `${many(min, 'minute')} today`
        native.postGoal('Goal reached', now > 1 ? `${read}, ${many(now, 'day')} in a row.` : `${read}. Read tomorrow too, and a streak begins.`,
            goalColour())
    },
    drop() { if (this.possible) native.dropGoal() },
}
