// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The pretend place for the dictionaries of Look Up, part of serve.mjs (browser) and pretend-drive.mjs (Recto Test).
// Under /recto-dictionaries/ it gives out the files as the real one will: de-1.dictionary, which is de.dictionary in
// %LOCALAPPDATA%/recto-dictionaries unless a file of that exact name lies there. How it does that is changed with
//   curl -X PUT "http://localhost:3000/pretend/dictionaries?way=slow"
// slow takes ten seconds, cut ends half-way, damaged has a wrong byte, missing says 404; whole is the normal one.
import fs from 'node:fs'; import path from 'node:path'
import { folder } from './dictionary.mjs'

/** Sends a file in one of these ways. `way` is asked again and again: one that changes meanwhile counts at once. */
export const send = async (a, bytes, way, type, pause = 200) => {
    if (way === 'damaged') { bytes = Buffer.from(bytes); bytes[bytes.length >> 1] ^= 1 }
    const end = way === 'cut' ? bytes.length >> 1 : bytes.length, step = way === 'slow' || way === 'cut' ? Math.ceil(bytes.length / 50) : bytes.length
    a.writeHead(200, { 'Content-Type': type, 'Content-Length': bytes.length, 'Cache-Control': 'no-store' })
    for (let at = 0; at < end && !a.destroyed; at += step) {
        a.write(bytes.subarray(at, Math.min(end, at + step)))
        if (step < bytes.length) await new Promise(r => setTimeout(r, pause))
    }
    if (way === 'cut') a.destroy()
    else a.end()
}

export const dictionaries = (from = folder) => {
    const state = { way: 'whole', asked: 0, pause: 200 } // pause: ms between two of the 50 pieces
    /** True if the request was for this place, and is answered. */
    const answer = (q, a) => {
        const url = new URL(q.url, 'http://x')
        if (url.pathname === '/pretend/dictionaries') {
            if (q.method === 'PUT') Object.assign(state, { way: url.searchParams.get('way') ?? 'whole', pause: +(url.searchParams.get('pause') ?? 200), asked: 0 })
            a.writeHead(200, { 'Content-Type': 'application/json' })
            a.end(JSON.stringify(state))
            return true
        }
        if (!url.pathname.startsWith('/recto-dictionaries/')) return false
        const [, code, version] = /^\/recto-dictionaries\/([a-z]+(?:-[a-z]+)?)-(\d+)\.dictionary$/.exec(url.pathname) ?? []
        const file = code && [`${code}-${version}`, code].map(n => path.join(from, n + '.dictionary')).find(f => fs.existsSync(f))
        state.asked++
        if (!file || state.way === 'missing') { a.writeHead(404); a.end(); return true }
        fs.promises.readFile(file).then(b => send(a, b, state.way, 'application/octet-stream', state.pause))
        return true
    }
    return { state, answer }
}
