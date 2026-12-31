// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The phone's own notifications: the goal is reached, and a new version is there. Android draws them and holds the one
// permission for both (Posting.java, GoalNote.java, UpdateNote.java); a browser has the message of the goal in the book.
import { db, save } from './store.js'
import { system } from './system.js'
import { many, todays } from './goal.js'
import { streak } from './streak.js'
import { goalColour } from './colour.js'

const native = globalThis.Native

export const notification = {
    possible: !!native?.postGoal,
    /** What the reader wants is kept on this device; the phone has the last word. */
    get on() { return !!db.prefs.goalNote && native.canPost('goals') },
    want(on) {
        db.prefs.goalNote = on
        save()
        if (on) native.askToPost('goals') // answered through answer()
    },
    /** From Android: after the question, and whenever the app comes back. */
    answer(kind, allowed, asked) {
        if (kind === 'goals' && asked && !allowed && db.prefs.goalNote) {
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

/** A new version, also found while Recto is closed. The wish is kept in Android, where no page is needed to read it, and is on
 *  until the reader turns it off. The permission is only asked for here, by the switch. */
export const updateNote = {
    possible: !!native?.setUpdateNote,
    get blocked() { return native.updateNote() && !native.canPost('updates') },
    get on() { return native.updateNote() && native.canPost('updates') },
    want(on) {
        native.setUpdateNote(on)
        if (on) native.askToPost('updates')
    },
}
