// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Publishes the version in web/js/version.js as a GitHub release; installed apps offer it as an update.
//
//   1. raise the version in web/js/version.js and add a section to CHANGELOG.md
//   2. commit
//   3. node tools/release.cjs            (--dry builds and checks, but publishes nothing)
//
// Needs the signing key (android/keystore.properties), a JDK 17+, the Android SDK and the GitHub CLI.
const { execFileSync, execSync } = require('child_process'), fs = require('fs'), path = require('path')
const root = path.join(__dirname, '..'), android = path.join(root, 'android'), dry = process.argv.includes('--dry')
const REPO = 'Oussamalxrd/recto'
const stop = why => { console.error('Not released: ' + why); process.exit(1) }
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim()

const version = fs.readFileSync(path.join(root, 'web/js/version.js'), 'utf8').match(/'([\d.]+)'/)[1], tag = 'v' + version
const notes = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').split(/^## /m).slice(1)
    .find(s => s.split(/\s/, 1)[0] === version)?.replace(/^.*\n+/, '').trim()
if (!notes) stop(`CHANGELOG.md has no section for ${version}`)
if (!fs.existsSync(path.join(android, 'keystore.properties'))) stop('android/keystore.properties is missing, see README')
if (!dry && git('status', '--porcelain')) stop('there are changes that are not committed')
if (!dry && git('ls-remote', '--tags', 'origin', tag)) stop(`${tag} exists already, raise the version`)

execSync((process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew') + ' :app:assembleRelease', { cwd: android, stdio: 'inherit' })
// the place android/build.gradle.kts chooses
const { RECTO_BUILD, LOCALAPPDATA } = process.env, out = RECTO_BUILD || LOCALAPPDATA && path.join(LOCALAPPDATA, 'recto-build')
const built = path.join(out ? path.join(out, 'app') : path.join(android, 'app/build'), `outputs/apk/release/Recto-${version}-release.apk`)
if (!fs.existsSync(built)) stop('no signed APK was built')
const apk = path.join(root, `Recto-${version}.apk`)
fs.copyFileSync(built, apk)
console.log(`Recto-${version}.apk, ${(fs.statSync(apk).size / 1e6).toFixed(1)} MB`)
if (dry) process.exit()

git('push', 'origin', 'HEAD')
try {
    execFileSync('gh', ['release', 'create', tag, apk, '--repo', REPO, '--target', git('rev-parse', 'HEAD'),
        '--title', `Recto ${version}`, '--notes', notes], { cwd: root, stdio: 'inherit' })
} catch {
    const page = new URLSearchParams({ tag, title: `Recto ${version}`, body: notes })
    stop(`GitHub did not take the release. The code is pushed; publish by hand with Recto-${version}.apk attached:\nhttps://github.com/${REPO}/releases/new?${page}`)
}
