// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The pretend Hindawi, Project Gutenberg and Standard Ebooks in one, part of pretend-drive.mjs (Recto Test) and of the tests: no
// test asks the real ones. Every book is the starter book with a few bytes more, so each is one of its own, and every cover plain.
//   curl -X PUT "http://127.0.0.1:8099/pretend/sources?way=slow"
// slow takes ten seconds, cut ends half-way, missing says 404, check answers with a page that asks whether a person is there and
// gives out the book to whoever has pressed its button, page with one that claims to be a book; whole is normal.
import fs from 'node:fs'
import { send } from './pretend-dictionaries.mjs'

const sample = fs.readFileSync(new URL('../web/sample.epub', import.meta.url))
const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64')
/** The same book with its key as the comment at the end of the archive. */
export const bookOf = key => {
    const b = Buffer.concat([sample, Buffer.from(key)])
    b.writeUInt16LE(key.length, sample.length - 2)
    return b
}

const CHECK = `<!DOCTYPE html><meta name="viewport" content="width=device-width"><title>Just a moment...</title><body style="font:18px sans-serif;padding:24px"><p>A pretend check.
<button style="font:inherit;padding:12px" onclick="document.cookie='passed=1;path=/';location.reload()">I am a person</button>`

const BOOKS = [
    [/^\/books\/(\d{8})\.epub$/, m => 'hi' + m[1]],
    [/^\/cache\/epub\/(\d+)\/pg\1-images-3\.epub$/, m => 'pg' + m[1]],
    [/^\/ebooks\/([a-z0-9_/-]+)\/downloads\/([a-z0-9_-]+)\.epub$/, m => m[1].replaceAll('/', '_') === m[2] ? 'se-' + m[1].replaceAll('/', '.') : null],
]
const COVERS = /^\/(?:covers\/svg\/270x360\/(\d{8})\.svg|images\/covers\/([a-z0-9_-]+)\/[0-9a-f]{40}\/cover@2x\.jpg)$/

export const sources = () => {
    const state = { way: 'whole', asked: [], who: '', pause: 200 }
    /** True if the request was for this place, and is answered. */
    const answer = (q, a) => {
        const url = new URL(q.url, 'http://x'), at = url.pathname
        if (at === '/pretend/sources') {
            if (q.method === 'PUT') Object.assign(state, { way: url.searchParams.get('way') ?? 'whole', pause: +(url.searchParams.get('pause') ?? 200), asked: [] })
            a.writeHead(200, { 'Content-Type': 'application/json' })
            a.end(JSON.stringify(state))
            return true
        }
        // Gutenberg's link leads to the file
        const link = /^\/ebooks\/(\d+)\.epub3\.images$/.exec(at)
        if (link) { a.writeHead(302, { Location: `/cache/epub/${link[1]}/pg${link[1]}-images-3.epub` }); a.end(); return true }
        let book, cover = COVERS.exec(at)
        for (const [form, key] of BOOKS) { const m = form.exec(at); if (m) book = key(m) }
        if (!book && !cover) return false
        state.asked.push(book ?? 'cover ' + (cover[1] ?? cover[2]))
        state.who = q.headers['user-agent']
        if (state.way === 'missing') { a.writeHead(404); a.end() }
        else if (state.way === 'check' && !/passed=1/.test(q.headers.cookie ?? '')) { a.writeHead(403, { 'Content-Type': 'text/html' }); a.end(CHECK) }
        else if (state.way === 'page') { a.writeHead(200, { 'Content-Type': 'application/octet-stream' }); a.end('<title>Just a moment...</title>') }
        else if (book) send(a, bookOf(book), state.way === 'check' ? 'whole' : state.way, 'application/octet-stream', state.pause)
        else if (cover[2]) { a.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': jpeg.length }); a.end(jpeg) }
        else {
            a.writeHead(200, { 'Content-Type': 'image/svg+xml' })
            a.end(`<svg xmlns="http://www.w3.org/2000/svg" width="270pt" height="360pt" viewBox="0 0 270 360"><rect width="270" height="360" fill="hsl(${cover[1] % 360} 45% 45%)"/><circle cx="135" cy="150" r="60" fill="#fff" opacity=".8"/></svg>`)
        }
        return true
    }
    return { state, answer }
}
