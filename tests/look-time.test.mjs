// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// When the app asks GitHub for a new version as it is opened: LookTime.java itself, run on this computer. Without a JDK
// (JAVA_HOME or the path) this is left out.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import { spawnSync } from 'node:child_process'

const exe = name => process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', name) : name
const works = name => spawnSync(exe(name), ['-version']).status === 0
const skip = !(works('javac') && works('java')) && 'no JDK here'

const MINUTE = 60e3, NOW = Date.UTC(2027, 0, 1, 12)
const cases = [ // what, the last answer, a fresh start, is it time
    ['a fresh start after 4 minutes', NOW - 4 * MINUTE, true, false],
    ['a fresh start after 5 minutes, not a moment more', NOW - 5 * MINUTE, true, false],
    ['a fresh start after 6 minutes', NOW - 6 * MINUTE, true, true],
    ['coming back after 6 minutes', NOW - 6 * MINUTE, false, false],
    ['coming back after 59 minutes', NOW - 59 * MINUTE, false, false],
    ['coming back after 61 minutes', NOW - 61 * MINUTE, false, true],
    ['a fresh start, the last answer in the future', NOW + MINUTE, true, true],
    ['coming back, the last answer in the future', NOW + MINUTE, false, true],
    ['a fresh start, never asked', 0, true, true],
    ['coming back, never asked', 0, false, true],
]

test('LookTime.java', { skip, timeout: 60000 }, async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recto-look-'))
    t.after(() => fs.rmSync(dir, { recursive: true, maxRetries: 5 }))
    const ask = path.join(dir, 'Ask.java')
    fs.writeFileSync(ask, `package com.oussama.recto; public class Ask { public static void main(String[] a) {
        for (int i = 0; i < a.length; i += 3) System.out.println(LookTime.due(Long.parseLong(a[i]), Long.parseLong(a[i + 1]), Boolean.parseBoolean(a[i + 2]))); } }`)
    const built = spawnSync(exe('javac'), ['-encoding', 'UTF-8', '-d', dir, ask, path.join(import.meta.dirname, '../android/app/src/main/java/com/oussama/recto/LookTime.java')], { encoding: 'utf8' })
    assert.equal(built.status, 0, built.stderr)
    const run = spawnSync(exe('java'), ['-cp', dir, 'com.oussama.recto.Ask', ...cases.flatMap(([, last, fresh]) => [NOW, last, fresh].map(String))], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const said = run.stdout.trim().split(/\r?\n/)
    for (const [i, [what, , , due]] of cases.entries()) await t.test(what, () => assert.equal(said[i], String(due)))
})
