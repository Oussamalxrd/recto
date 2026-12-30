// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// How often each release of Recto and Fire Remote was downloaded from GitHub, per version and in total:
//   node tools/stats.mjs
// GitHub counts by itself, and anybody may ask: nothing is written, no key is needed, and the apps know nothing of it.
// It counts downloads, not people: a new phone, an update and a second try are one each. A release that was deleted took its
// numbers along.
import { pathToFileURL } from 'node:url'

const REPOS = ['Oussamalxrd/recto', 'Oussamalxrd/fire-remote']
const APP = /\.(apk|exe)$/i // not the list of checksums beside them

/** GitHub's releases -> [{ app, total, versions: [{ version, day, files: [[name, count]], total }] }], the newest first. An app is what stands before the version. */
export const tally = releases => {
    const apps = new Map()
    for (const r of releases) {
        if (r.draft) continue
        const [, app, version] = /^(.*?)\s*v?(\d[\w.-]*)$/.exec(r.name || r.tag_name) ?? [, r.name || r.tag_name, r.tag_name]
        const files = r.assets.filter(a => APP.test(a.name)).map(a => [a.name, a.download_count]), total = files.reduce((n, [, x]) => n + x, 0)
        if (!apps.has(app)) apps.set(app, { app, total: 0, versions: [] })
        const mine = apps.get(app)
        mine.versions.push({ version, day: (r.published_at ?? '').slice(0, 10), files, total })
        mine.total += total
    }
    return [...apps.values()]
}

/** All of them: GitHub gives a hundred at a time. */
const releasesOf = async repo => {
    const all = []
    for (let page = 1; ; page++) {
        const r = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) })
        if (r.status === 403 || r.status === 429) throw new Error('GitHub answers only 60 questions an hour. Try again later.')
        if (!r.ok) throw new Error(`GitHub says ${r.status} for ${repo}`)
        const some = await r.json()
        all.push(...some)
        if (some.length < 100) return all
    }
}

const print = ({ app, total, versions }) => {
    console.log(`\n${app}: ${total} in total`)
    for (const v of versions) {
        console.log(`  ${v.version.padEnd(8)}${v.day}${String(v.total).padStart(7)}` + (v.files.length > 1 ? `   (${v.files.map(([name, n]) => `${name} ${n}`).join(', ')})` : ''))
    }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    try { for (const list of await Promise.all(REPOS.map(releasesOf))) tally(list).forEach(print) } catch (e) {
        console.error(e.cause || e.name === 'TimeoutError' ? 'GitHub can’t be reached.' : e.message)
        process.exitCode = 1
    }
}
