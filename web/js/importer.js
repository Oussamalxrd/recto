// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Adds EPUB files to the library: reads metadata, makes a cover, stores the file.
import { Epub } from './epub/epub.js'
import { db, save, files, adding, quietly } from './store.js'
import { native } from './ui.js'
import { mix } from './engine/style.js'
import { fromRight } from './direction.js'
import { signOf, wareBySign, pictureOf, isFor } from './shelf.js'
import { groundPicture, heritagePicture } from './heritage.js'

const digest = async blob => {
    const edge = 1 << 16
    const parts = new Blob([blob.slice(0, edge), blob.slice(Math.max(0, blob.size - edge)), String(blob.size)])
    const h = await crypto.subtle.digest('SHA-256', await parts.arrayBuffer())
    return [...new Uint8Array(h).subarray(0, 10)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export const loadImage = async src => {
    const url = typeof src === 'string' ? src : URL.createObjectURL(src)
    const img = new Image()
    img.src = url
    try { await img.decode() } finally { if (url !== src) setTimeout(() => URL.revokeObjectURL(url), 1000) }
    return img
}

const GROUNDS = [['#23395b', '#f3ead7'], ['#6b2737', '#f7e9dc'], ['#2f4b3c', '#eef0dc'], ['#5a4a78', '#f3ecfa'],
    ['#8a4b2a', '#fbeedd'], ['#1f4e5f', '#e6f3f2'], ['#3d3a36', '#efe8da'], ['#7a5c1e', '#fff5dc']]

/** The colours of a drawn cover, by its title: ground and letters. */
export const groundOf = title => {
    let n = 0
    for (const ch of title) n = (n * 31 + ch.codePointAt(0)) >>> 0
    return GROUNDS[n % GROUNDS.length]
}

/** The cover for a book that comes without one: title and author in the middle of a thin frame, or as in Discover for one of thahabi.org. */
const drawCover = async ({ title, author }, ware) => {
    if (ware?.kind) return heritagePicture({ title, author }, ware.kind, await loadImage(groundPicture(ware.kind)))
    await document.fonts.load('700 40px "Recto Display"').catch(() => {})
    const W = 480, H = 720, ROOM = 380
    const c = new OffscreenCanvas(W, H), x = c.getContext('2d')
    const [bg, fg] = groundOf(title)
    const g = x.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, mix(bg, '#ffffff', .1))
    g.addColorStop(1, mix(bg, '#000000', .4))
    x.fillStyle = g
    x.fillRect(0, 0, W, H)
    x.fillStyle = x.strokeStyle = fg
    x.globalAlpha = .5
    x.lineWidth = 1.5
    x.strokeRect(26, 26, W - 52, H - 52)
    x.textAlign = 'center'
    const wrap = (text, size, weight, lines) => {
        x.font = `${weight} ${size}px "Recto Display", serif`
        const out = ['']
        for (const w of text.trim().split(/\s+/)) {
            const t = (out[out.length - 1] + ' ' + w).trim()
            if (x.measureText(t).width > ROOM && out[out.length - 1]) out.push(w)
            else out[out.length - 1] = t
        }
        return out.length <= lines && out.every(l => x.measureText(l).width <= ROOM) ? out : null
    }
    /** As large as fits; what fits at no size ends in an ellipsis. */
    const set = (text, size, least, weight, most) => {
        for (; size >= least; size -= 4) { const lines = wrap(text, size, weight, most); if (lines) return { size, lines } }
        size += 4
        let cut = [...text]
        while (cut.length > 1 && !wrap(cut.join('') + '…', size, weight, most)) cut = cut.slice(0, -1)
        return { size, lines: wrap(cut.join('') + '…', size, weight, most) ?? [] }
    }
    const paint = ({ size, lines }, y, lead) => {
        x.direction = fromRight(lines.join(' ')) ? 'rtl' : 'ltr' // all lines alike, also one with only a number or a foreign word
        lines.forEach((l, i) => x.fillText(l, W / 2, y + i * size * lead))
    }
    x.globalAlpha = 1
    x.textBaseline = 'top'
    paint(set(title, 60, 28, 700, 6), 78, 1.18)
    if (author) {
        x.globalAlpha = .66
        const a = set(author, 36, 24, 500, 3)
        x.textBaseline = 'middle'
        paint(a, H * .76 - (a.lines.length - 1) * a.size * .6, 1.2)
    }
    return c
}

const accent = canvas => {
    const c = new OffscreenCanvas(16, 16), x = c.getContext('2d', { willReadFrequently: true })
    x.drawImage(canvas, 0, 0, 16, 16)
    const d = x.getImageData(0, 0, 16, 16).data
    let r = 0, g = 0, b = 0, w = 0
    for (let i = 0; i < d.length; i += 4) {
        const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2])
        const k = .15 + (mx - mn) / 255
        r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; w += k
    }
    let rgb = [r / w, g / w, b / w]
    // dark enough for white text on top
    const lum = (.299 * rgb[0] + .587 * rgb[1] + .114 * rgb[2]) / 255
    if (lum > .4) rgb = rgb.map(v => v * .4 / lum)
    return '#' + rgb.map(v => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join('')
}

/** A free book (shelf.js) is called as it is in Recto's list, on every device. Hindawi's names are the same in the file. */
const named = (book, ware) => {
    if (!ware || ware.from === 'hi') return book.metadata
    if (book.metadata.title !== ware.title) book.metadata.titleSort = ''
    return Object.assign(book.metadata, { title: ware.title, author: ware.author })
}

const makeCover = async (book, ware) => {
    let source = null, vector = false
    try {
        // the same as in Discover: Standard Ebooks' for many books of Project Gutenberg, one of Recto's own with a painting, and none that a
        // program has made or that isn't for everyone's eyes (`plain`), nor one that a file of thahabi.org brings along: then Recto draws one
        const c = ware?.art ? { url: pictureOf(ware) } : ware && !ware.real ? null : await book.cover()
        vector = !!c?.svg
        if (c) source = await loadImage(c.blob ?? c.url)
    } catch (e) { console.warn('cover', e) }
    const drawn = !(source?.naturalWidth > 20)
    let canvas
    if (!drawn) {
        const ratio = source.naturalHeight / source.naturalWidth
        // the size of a vector drawing says nothing: without one of its own the browser takes it for 100 pixels wide
        const w = vector ? 480 : Math.min(480, Math.max(160, source.naturalWidth)), h = Math.round(w * ratio)
        canvas = new OffscreenCanvas(w, h)
        const x = canvas.getContext('2d')
        x.fillStyle = '#fff'
        x.fillRect(0, 0, w, h)
        x.imageSmoothingQuality = 'high'
        x.drawImage(source, 0, 0, w, h)
    } else canvas = await drawCover(book.metadata, ware)
    return { blob: await canvas.convertToBlob({ type: 'image/webp', quality: .86 }), w: canvas.width, h: canvas.height, color: accent(canvas), drawn }
}

/** Whether a cover is one that Recto has put in the place of the source's, for `look` on the book. On this device only: another one may still have the old.
 *  heritage and the kind: one of thahabi.org has Recto's cover, on the ground of that kind. Without the kind the mark is from before 1.5.4 was out, when the
 *  cover in the file went first. */
const lookOf = ware => ware?.art === 'painting' ? 'painting' : ware?.plain ? 'plain' : ware?.kind ? 'heritage ' + ware.kind : undefined

/** Returns { id, isNew } or throws with a message fit for the reader. ware: the free book it is, if it came from Discover. */
export const addBook = async (blob, name = '', keep, ware) => {
    const id = await digest(blob)
    if (db.books[id]?.cloud) { // known from another device, and now the file is here
        if (keep) await keep(id)
        else await files.putBook(id, blob)
        await arrived(id, blob)
        return { id, isNew: true }
    }
    if (db.books[id]) {
        // known already; but after a phone's backup is restored only its file may be missing
        if (await files.hasBook(id)) await keep?.(null)
        else if (keep) await keep(id)
        else await files.putBook(id, blob)
        return { id, isNew: false }
    }
    const book = await Epub.open(blob)
    try {
        adding.add(id)
        if (ware && !isFor(ware, book.metadata.title)) ware = undefined
        const m = named(book, ware)
        const cover = await makeCover(book, ware)
        if (keep) await keep(id)
        else await files.putBook(id, blob)
        await files.putCover(id, cover.blob)
        const now = Date.now()
        db.books[id] = {
            id, title: m.title === 'Untitled' && name ? name.replace(/\.epub$/i, '') : m.title, author: m.author,
            sortTitle: m.titleSort, sortAuthor: m.authorSort, lang: m.language, about: m.description, publisher: m.publisher,
            published: m.published, series: m.series ?? undefined, translator: m.translator || undefined,
            added: now, opened: 0, progress: 0, size: blob.size, rtl: book.rtl, cover: now, w: cover.w, h: cover.h, color: cover.color, drawn: cover.drawn, sharp: true,
            drawnAs: cover.drawn ? words({ title: m.title, author: m.author }) : undefined,
            bookmarks: [], highlights: [], free: ware && signOf(ware), look: lookOf(ware),
        }
        // deleted once and added again, it is a new book in the reader's own order too
        if (db.order?.includes(id)) quietly(() => { db.order = db.order.filter(x => x !== id) })
        save()
        return { id, isNew: true }
    } finally { adding.delete(id); book.destroy() }
}

/** The file of a book that was known before has arrived: checks it and fills in what only the file can tell. */
export const arrived = async (id, blob) => {
    blob ??= await files.getBook(id)
    if (!blob || await digest(blob) !== id) {
        await files.removeDownload(id)
        throw new Error('The file is damaged. Try again later, or add the book from this device.')
    }
    const b = db.books[id]
    const book = await Epub.open(blob)
    try {
        const ware = wareBySign(b.free), m = named(book, ware)
        Object.assign(b, { about: m.description, publisher: m.publisher, published: m.published, rtl: book.rtl })
        if (!b.cover) {
            const cover = await makeCover(book, ware)
            await files.putCover(id, cover.blob)
            Object.assign(b, { cover: Date.now(), drawn: cover.drawn, sharp: true, look: lookOf(ware) })
        }
        delete b.cloud
        delete b.away
        save()
    } finally { book.destroy() }
}

// the mark at the end: Arabic ones drawn before each line took the direction of the whole are drawn again
const words = b => b.title + '\n' + (b.author ?? '') + (fromRight(b.title) || fromRight(b.author) ? '\n←' : '')
/** A free book whose cover was drawn although there is a real one, as up to 1.5: takes that one. And one whose cover Recto has replaced since
 *  1.5.2 (`look`) takes the new one, one of thahabi.org too. Says whether it did. `drawn` is missing on a book from another device, whose cover may still be the drawn one. */
const betterCover = async b => {
    const ware = b.cover && wareBySign(b.free), look = lookOf(ware)
    if (!ware || (look ? b.look === look : b.drawn === false || ware.from !== 'pg' || !ware.real)) return false
    let book
    try {
        if (!ware.art && !ware.plain && !ware.kind) {
            const blob = await files.getBook(b.id)
            if (!blob) return false // still elsewhere
            book = await Epub.open(blob)
        }
        const cover = await makeCover(book ?? { metadata: b }, ware)
        if (cover.drawn && !ware.plain && !ware.kind || db.books[b.id] !== b) return false // or deleted meanwhile
        await files.putCover(b.id, cover.blob)
        if (!db.books[b.id] && !adding.has(b.id)) { await files.remove(b.id); return false }
        quietly(() => { Object.assign(b, { cover: Date.now(), w: cover.w, h: cover.h, color: cover.color, drawn: cover.drawn, sharp: true, look }); if (cover.drawn) b.drawnAs = words(b); else delete b.drawnAs })
        save()
        return true
    } catch (e) { console.warn('cover', e); return false } finally { book?.destroy() }
}
/**
 * Draws Recto's own covers again where it is needed: for a book with a new name, and once for those
 * from before 1.4, which had their title at the left. Says whether there was any.
 */
export const renewCovers = async () => {
    const near = (d, i, c) => [1, 3, 5].every((at, k) => Math.abs(parseInt(c.slice(at, at + 2), 16) - d[i + k]) < 14)
    let any = false
    for (const b of Object.values(db.books)) {
        if (await betterCover(b)) { any = true; continue }
        if (!b.cover || (b.drawn ? b.drawnAs === words(b) : b.drawn !== undefined || b.w !== 480 || b.h !== 720)) continue
        try {
            const drawnAs = words(b)
            let was = b.drawn
            if (!was) {
                const img = await loadImage(files.coverURL(b.id, b.cover))
                const c = new OffscreenCanvas(480, 720), x = c.getContext('2d', { willReadFrequently: true })
                x.drawImage(img, 0, 0, 480, 720)
                const at = (px, py) => x.getImageData(px, py, 1, 1).data
                // both ends of the colour, and the small bar above the title that all of them had
                was = GROUNDS.some(([bg, fg]) => near(at(4, 4), 0, mix(bg, '#ffffff', .1)) && near(at(475, 715), 0, mix(bg, '#000000', .18))
                    && near(at(76, 74), 0, mix(mix(bg, '#ffffff', .08), fg, .55)) && near(at(30, 74), 0, mix(bg, '#ffffff', .08)))
            }
            let blob, color
            if (was) {
                const n = await drawCover(b, wareBySign(b.free))
                blob = await n.convertToBlob({ type: 'image/webp', quality: .86 })
                color = accent(n)
            }
            if (db.books[b.id] !== b) continue // deleted meanwhile
            if (was) { await files.putCover(b.id, blob); any = true }
            if (!db.books[b.id] && !adding.has(b.id)) { await files.remove(b.id); continue }
            quietly(() => Object.assign(b, { drawn: was }, was && { cover: Date.now(), color, drawnAs }))
            save()
        } catch (e) { console.warn('cover', e) }
    }
    return any
}

/**
 * Before 1.4 a cover that is a vector drawing was saved far too small: makes it again from the book, once on each device.
 * `sharp` says that a cover has been looked at. Says whether there was any.
 */
export const sharpenCovers = async () => {
    let any = false
    for (const b of Object.values(db.books)) {
        if (b.sharp || b.drawn || !b.cover || b.cloud) continue
        try {
            if ((await loadImage(files.coverURL(b.id, b.cover))).naturalWidth < 480) {
                const blob = await files.getBook(b.id)
                if (!blob) continue
                const book = await Epub.open(blob)
                let cover
                try { cover = (await book.cover())?.svg && await makeCover(book, wareBySign(b.free)) } finally { book.destroy() }
                if (db.books[b.id] !== b) continue // deleted meanwhile
                if (cover && !cover.drawn) {
                    await files.putCover(b.id, cover.blob)
                    if (!db.books[b.id] && !adding.has(b.id)) { await files.remove(b.id); continue }
                    quietly(() => Object.assign(b, { cover: Date.now(), w: cover.w, h: cover.h, color: cover.color }))
                    any = true
                }
            }
        } catch (e) { console.warn('cover', e) }
        quietly(() => { b.sharp = true })
        save()
    }
    return any
}

/** File objects from a picker or a drop. */
export const addFiles = async (list, onstep) => {
    const out = { added: [], known: [], failed: [] }
    for (const [i, f] of list.entries()) {
        onstep?.(i, list.length, f.name)
        try {
            const r = await addBook(f, f.name)
            ;(r.isNew ? out.added : out.known).push(r.id)
        } catch (e) { console.warn(e); out.failed.push({ name: f.name, why: e.message }) }
    }
    return out
}

/** Files the Android side has already copied into its inbox. */
export const addInbox = async (list, onstep) => {
    const out = { added: [], known: [], failed: [] }
    for (const [i, { file, name, ware }] of list.entries()) {
        onstep?.(i, list.length, name)
        try {
            if (!file) throw new Error('The file couldn’t be read. Save it to this device first, then add it from here.')
            const res = await fetch('/inbox/' + file)
            if (!res.ok) throw new Error('The file could not be read.')
            const blob = await res.blob()
            const r = await addBook(blob, name, async id => id ? native.adopt(file, id) : native.discard(file), ware)
            ;(r.isNew ? out.added : out.known).push(r.id)
        } catch (e) {
            console.warn(e)
            if (file) native.discard(file)
            out.failed.push({ name, why: e.message })
        }
    }
    return out
}
