// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The switches of the two notifications share one permission: what the page makes of Android's answers. In a process of its own,
// because the page looks for its bridge once, when it starts.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

const at = f => JSON.stringify(new URL('../web/js/' + f, import.meta.url).href)
const run = (native, code) => {
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
        globalThis.matchMedia = () => ({ matches: false, addEventListener() {} })
        globalThis.document = { documentElement: { dataset: {}, classList: { toggle() {} } }, addEventListener() {} }
        globalThis.MutationObserver = class { observe() {} }
        const log = [], phone = { wish: true, goals: false, updates: false }
        globalThis.Native = ${native}
        const { db } = await import(${at('store.js')}), { notification, updateNote } = await import(${at('notification.js')})
        const out = await (async () => { ${code} })()
        console.log(JSON.stringify(out)); process.exit(0)`], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    return JSON.parse(r.stdout.trim().split('\n').at(-1))
}
const bridge = `{ night: () => false, dictionaries: () => '{}', dictionariesComing: () => '[]', read: () => '', write() {}, postGoal() {}, dropGoal() {}, canPost: k => phone[k], askToPost: k => log.push('ask ' + k),
    updateNote: () => phone.wish, setUpdateNote: v => { phone.wish = v; log.push('wish ' + v) } }`

test('updates: on from the start, but it shows off and says so until Android lets it through', () => {
    assert.deepEqual(run(bridge, `const a = [updateNote.possible, updateNote.on, updateNote.blocked]; phone.updates = true; return [a, updateNote.on, updateNote.blocked, log]`),
        [[true, false, true], true, false, []]) // and nobody was asked
})
test('updates: the switch asks for its own channel, and off asks nothing', () => {
    assert.deepEqual(run(bridge, `updateNote.want(true); updateNote.want(false); return [log, updateNote.on, updateNote.blocked]`), [['wish true', 'ask updates', 'wish false'], false, false])
})
test('a no for one notification leaves the other alone', () => {
    assert.deepEqual(run(bridge, `db.prefs.goalNote = true; notification.answer('updates', false, true); const a = db.prefs.goalNote
        notification.answer('goals', false, true); return [a, db.prefs.goalNote, phone.wish]`), [true, false, true])
})
test('a browser has neither', () => {
    assert.deepEqual(run('undefined', `return [notification.possible, updateNote.possible]`), [false, false])
})
