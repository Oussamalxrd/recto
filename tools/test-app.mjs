// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Puts a new Recto Test over the one on a phone. There may be a reader's own books in it, so it is only ever replaced: never
// uninstalled, never cleared. It first looks whether Android will take the new one as an update: the same app, the same key,
// a higher version code. If not, it stops, and the old one stays as it is. Any other app is left alone.
//   cd android && gradlew.bat :app:assembleTrial
//   node tools/test-app.mjs                 what was built
//   node tools/test-app.mjs <serial>        install it; the serial number from "adb devices", always, for there may be more than one
//   node tools/test-app.mjs <old> <new>     would this APK go over that one?
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'

const APP = 'com.oussama.recto.test', android = fileURLToPath(new URL('../android/', import.meta.url))
const run = (exe, ...args) => {
    const r = spawnSync(exe, args, { encoding: 'utf8', maxBuffer: 1e8 })
    if (r.error || r.status !== 0) throw new Error(`${path.basename(exe)} ${args.slice(0, 4).join(' ')}: ${(r.error?.message ?? r.stderr + r.stdout).trim().slice(0, 500)}`)
    return r.stdout
}
const sdk = () => /^sdk\.dir=(.*)$/m.exec(fs.readFileSync(path.join(android, 'local.properties'), 'utf8'))[1].trim().replace(/\\(.)/g, '$1')
const tool = f => { const all = path.join(sdk(), 'build-tools'), v = fs.readdirSync(all).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1); return path.join(all, v, f) }

/** { app, code, version, key } of an APK. */
const about = apk => {
    const [, app, code, version] = /package: name='([^']*)' versionCode='(\d+)' versionName='([^']*)'/.exec(run(tool(process.platform === 'win32' ? 'aapt2.exe' : 'aapt2'), 'dump', 'badging', apk))
    const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java'
    return { app, code: +code, version, key: /SHA-256 digest: ([0-9a-f]{64})/.exec(run(java, '-jar', tool('lib/apksigner.jar'), 'verify', '--print-certs', apk))[1] }
}
/** Why Android, or this tool, would not put the new one over the old one; null if all is well. */
export const wrong = (old, now) => now.app !== APP ? `this is ${now.app}, not Recto Test`
    : old && old.app !== now.app ? `that is ${old.app}, not Recto Test`
        : old && old.key !== now.key ? 'it is signed with another key'
            : old && old.code >= now.code ? `its version code ${now.code} is not higher than ${old.code}` : null

const say = a => `${a.app} ${a.version}, code ${a.code}, key ${a.key.slice(0, 8)}…`
const main = async ([a, b]) => {
    const folder = process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA, 'recto-build/app') : path.join(android, 'app/build'), out = path.join(folder, 'outputs/apk/trial')
    const apk = b ?? path.join(out, JSON.parse(fs.readFileSync(path.join(out, 'output-metadata.json'), 'utf8')).elements[0].outputFile)
    const now = about(apk); console.log('new:', say(now))
    const stop = why => { if (why) throw new Error(`Not installed: ${why}. Nothing was changed.`) }
    if (b) { const old = about(a); console.log('old:', say(old)); stop(wrong(old, now)); return console.log('It would go over the old one.') }
    stop(wrong(null, now))
    if (!a) return
    const adb = (...args) => run('adb', '-s', a, ...args), sh = c => adb('shell', c)
    const at = sh(`pm path ${APP} || true`).match(/^package:(.*base\.apk)\s*$/m)?.[1]
    // what is in it, counted before and after
    const inside = () => Object.fromEntries(['files/books', 'no_backup/dictionaries'].map(d => [d, sh(`run-as ${APP} ls ${d} 2>/dev/null | wc -l`).trim()]))
    let before
    if (at) {
        const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'recto-test-')), 'old.apk')
        try { adb('pull', at, copy); const old = about(copy); console.log('old:', say(old)); stop(wrong(old, now)) } finally { fs.rmSync(path.dirname(copy), { recursive: true, force: true }) }
        before = inside()
    }
    adb('install', '-r', apk)
    console.log(at ? 'Installed over the old one.' : 'Installed, for the first time.')
    if (before) { const after = inside(); console.log('in it, before and after:', JSON.stringify(before), JSON.stringify(after)); if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Something in it is different now!') }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1 })
