// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What Recto Test says about sign-in, sync, updates and downloads when it goes nowhere. Each run is a process of its own,
// because the page asks for it once, when it starts.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

/** trial.js and drive.js in an app whose bridge answers like this. */
const app = bridge => {
    const code = `globalThis.Native = ${bridge}
        const { trial, off } = await import(${JSON.stringify(new URL('../web/js/trial.js', import.meta.url).href)})
        const { available } = await import(${JSON.stringify(new URL('../web/js/sync/drive.js', import.meta.url).href)})
        console.log(JSON.stringify([trial, off, available]))`
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    return JSON.parse(r.stdout)
}

test('Recto itself is no test app, and can sign in', () => {
    assert.deepEqual(app(`{ trial: () => '' }`), [false, false, true])
    assert.deepEqual(app('{}'), [false, false, true]) // a bridge that doesn't know the question
    assert.deepEqual(app('undefined'), [false, false, true]) // a browser
})
test('Recto Test: nothing goes online without the pretend server, and with it everything works as before', () => {
    assert.deepEqual(app(`{ trial: () => 'off' }`), [true, true, false])
    assert.deepEqual(app(`{ trial: () => 'pretend' }`), [true, false, true])
})
