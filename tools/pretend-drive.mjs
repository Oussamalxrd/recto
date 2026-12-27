// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// A pretend Google Drive and GitHub for Recto Test, kept in memory: node tools/pretend-drive.mjs [port]
// Then, with the phone connected:
//   adb reverse tcp:8099 tcp:8099
//   adb shell "run-as com.oussama.recto.test sh -c 'echo http://127.0.0.1:8099 > files/test-server'"
// GET /pretend lists what is in it, DELETE /pretend empties it. PUT /pretend/photo takes another photo of the
// account, or none if it is empty.
//
// It is the pretend GitHub too. Account > Updates in Recto Test then finds what was put there:
//   curl -T <a trial APK with a higher version> "http://127.0.0.1:8099/pretend/release?version=1.4"
// The notes are the section in CHANGELOG.md, or &notes=… . &way=slow takes ten seconds, cut ends half-way, damaged has a
// wrong byte. PUT without a file changes only the way. DELETE /pretend/release takes the release away.
import http from 'node:http'
import zlib from 'node:zlib'
import fs from 'node:fs'
import crypto from 'node:crypto'

const files = new Map()
let made = 0
const put = (meta, body = Buffer.alloc(0)) => {
    const id = 'pretend' + ++made
    files.set(id, { id, trashed: false, ...meta, body, modifiedTime: new Date().toISOString() })
    return id
}
/** A round sun over a green hill: anyone can see whether it is upright. */
const drawn = (n = 256) => {
    const rows = Buffer.alloc(n * (1 + n * 3))
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
        rows.set(Math.hypot(x - n * .68, y - n * .3) < n * .14 ? [255, 214, 90] : y > n * (.72 + .1 * Math.sin(x / n * 5)) ? [70, 130, 80] : [120, 170 + y / n * 50, 225], y * (1 + n * 3) + 1 + x * 3)
    const part = (name, data) => {
        const b = Buffer.concat([Buffer.alloc(4), Buffer.from(name), data, Buffer.alloc(4)])
        b.writeUInt32BE(data.length)
        b.writeUInt32BE(zlib.crc32(b.subarray(4, -4)), b.length - 4)
        return b
    }
    const head = Buffer.alloc(13)
    head.writeUInt32BE(n); head.writeUInt32BE(n, 4); head.set([8, 2], 8)
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(rows)), part('IEND', Buffer.alloc(0))])
}
let photo = drawn(), taken = 1
const read = async q => { const parts = []; for await (const p of q) parts.push(p); return Buffer.concat(parts) }

let release = null
const section = v => fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').split(/^## /m).find(s => s.split(/\s/, 1)[0] === v)?.replace(/^.*\n+/, '').trim() ?? ''
const gitHub = host => release ? [{ draft: false, prerelease: false, body: release.notes, assets: [{ name: `Recto-${release.version}.apk`,
    browser_download_url: `http://${host}/apk/Recto-${release.version}.apk`, digest: 'sha256:' + crypto.createHash('sha256').update(release.apk).digest('hex') }] }] : []
const sendApk = async a => {
    const { apk, way } = release, bytes = way === 'damaged' ? Buffer.from(apk) : apk, end = way === 'cut' ? bytes.length >> 1 : bytes.length
    if (way === 'damaged') bytes[bytes.length >> 1] ^= 1
    a.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Length': bytes.length })
    const step = way === 'slow' || way === 'cut' ? Math.ceil(bytes.length / 50) : bytes.length
    for (let at = 0; at < end && !a.destroyed; at += step) {
        a.write(bytes.subarray(at, Math.min(end, at + step)))
        if (step < bytes.length) await new Promise(r => setTimeout(r, 200))
    }
    if (way === 'cut') a.destroy()
    else a.end()
}

const answer = async (q, url) => {
    const body = await read(q), path = url.pathname, id = path.split('/').pop(), type = url.searchParams.get('uploadType')
    if (path === '/pretend') {
        if (q.method === 'DELETE') files.clear()
        return [...files.values()].map(({ body, ...f }) => ({ ...f, size: body.length }))
    }
    if (path === '/pretend/photo') { photo = body; return { photo: `v${++taken}`, size: body.length } }
    if (path === '/pretend/release') {
        const ask = url.searchParams
        if (q.method === 'DELETE') release = null
        if (q.method === 'PUT') {
            const version = ask.get('version') ?? release?.version
            release = { version, apk: body.length ? body : release?.apk ?? body, notes: ask.get('notes') ?? section(version), way: ask.get('way') ?? 'whole' }
        }
        return { ...release, apk: release?.apk.length }
    }
    if (/^\/repos\/.+\/releases$/.test(path)) return gitHub(q.headers.host)
    if (path === '/drive/v3/about') return { user: { displayName: 'Test Reader', emailAddress: 'test@example.com', ...photo.length && { photoLink: `http://${q.headers.host}/photo/v${taken}=s64` } } }
    if (path.startsWith('/photo/')) return photo.length ? photo : null
    if (path === '/put') { files.get(url.searchParams.get('id')).body = body; return { id: url.searchParams.get('id') } }
    if (q.method === 'GET' && path === '/drive/v3/files') {
        const ask = url.searchParams.get('q'), kinds = ['state', 'book', 'cover'].filter(k => ask.includes(`value='${k}'`))
        return { files: [...files.values()].filter(f => !f.trashed && (kinds.length ? kinds.includes(f.appProperties?.kind) : /folder/.test(f.mimeType)))
            .map(({ body, ...f }) => ({ ...f, size: String(body.length) })) }
    }
    if (q.method === 'POST') {
        if (type === 'multipart') {
            const [, meta, text] = body.toString().split(/\r\n--\S+|--\S+\r\n/).filter(s => s.includes('\r\n\r\n')).reduce((all, s) => [...all, s.slice(s.indexOf('\r\n\r\n') + 4)], [''])
            return { id: put(JSON.parse(meta), Buffer.from(text)) }
        }
        const made = put(JSON.parse(body))
        return type === 'resumable' ? { id: made, Location: `http://${q.headers.host}/put?id=${made}` } : { id: made }
    }
    const f = files.get(id)
    if (!f) return null
    if (q.method === 'GET') return f.body
    if (path.startsWith('/upload/')) f.body = body
    else Object.assign(f, JSON.parse(body))
    f.modifiedTime = new Date().toISOString()
    return { id }
}

const port = +(process.argv[2] ?? 8099)
http.createServer(async (q, a) => {
    if (q.url.startsWith('/apk/') && release) return sendApk(a)
    const r = await answer(q, new URL(q.url, 'http://x')).catch(e => { console.error(q.method, q.url, e); return null })
    if (r?.Location) a.setHeader('Location', r.Location)
    a.writeHead(r ? 200 : 404, { 'Content-Type': r === photo ? 'image/png' : Buffer.isBuffer(r) ? 'application/octet-stream' : 'application/json' })
    a.end(Buffer.isBuffer(r) ? r : JSON.stringify(r ?? { error: 'not found' }))
}).listen(port, '127.0.0.1', () => console.log('pretend Drive and GitHub on http://127.0.0.1:' + port))
