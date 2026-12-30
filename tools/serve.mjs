// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Recto in a browser on this computer, with the pretend place for dictionaries (pretend-dictionaries.mjs), which on
// the internet is a page of its own beside Recto's:
//   node tools/serve.mjs          http://localhost:3000
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'
import { dictionaries } from './pretend-dictionaries.mjs'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.epub': 'application/epub+zip', '.svg': 'image/svg+xml', '.webp': 'image/webp' }

/** Answers with what is in `root`, with the dictionaries in `place`. */
export const answer = (root, place = dictionaries()) => (q, r) => {
    const no = code => { r.writeHead(code); r.end() }
    let name
    try { name = decodeURIComponent(new URL(q.url, 'http://x').pathname) } catch { return no(400) }
    if (place.answer(q, r)) return
    let p = path.join(root, name)
    if (p.endsWith(path.sep)) p += 'index.html'
    if (!p.startsWith(root) || !fs.statSync(p, { throwIfNoEntry: false })?.isFile()) return no(404)
    r.writeHead(200, { 'Content-Type': types[path.extname(p)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' })
    fs.createReadStream(p).pipe(r)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const root = fileURLToPath(new URL('../web', import.meta.url)), port = +(process.env.PORT ?? 3000)
    http.createServer(answer(root)).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`))
}
