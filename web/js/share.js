// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Hands the books' own files to another app.
import { files } from './store.js'
import { native, toast } from './ui.js'
import { fileName } from './sync/sync.js'

/** Named after their titles; two of the same name would look like one file, or replace each other. */
const names = list => {
    const seen = new Set()
    return list.map(b => {
        let name = fileName(b.title)
        for (let i = 2; seen.has(name.toLowerCase()); i++) name = fileName(b.title).replace(/\.epub$/, ` (${i}).epub`)
        seen.add(name.toLowerCase())
        return name
    })
}
const missing = n => toast(n === 1 ? 'The file of this book is missing' : 'The file of one of these books is missing')

export const shareBooks = async (list, app) => {
    for (const b of list) if (await app.away(b) && !await app.fetch(b.id)) return
    const called = names(list)
    if (native) return native.shareBooks(list.map(b => b.id), called) || missing(list.length)
    const blobs = await Promise.all(list.map(b => files.getBook(b.id)))
    if (blobs.some(b => !b)) return missing(list.length)
    const out = blobs.map((b, i) => new File([b], called[i], { type: 'application/epub+zip' }))
    if (navigator.canShare?.({ files: out })) try { return await navigator.share({ files: out }) } catch (e) {
        if (e.name === 'AbortError') return
        // refused, for example because a download took too long after the tap: save them instead
    }
    for (const f of out) {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(f)
        a.download = f.name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    }
}
