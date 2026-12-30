// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Minimal random-access ZIP reader for EPUB files.
// Reads the central directory once, then inflates single entries on demand
// with the browser's native DecompressionStream, so a 100 MB book opens as
// fast as a 1 MB one.

const u16 = (d, o) => d.getUint16(o, true)
const u32 = (d, o) => d.getUint32(o, true)
const u64 = (d, o) => Number(d.getBigUint64(o, true))

const norm = name => {
    const out = []
    for (const part of name.replace(/\\/g, '/').split('/')) {
        if (!part || part === '.') continue
        if (part === '..') out.pop()
        else out.push(part)
    }
    return out.join('/')
}

export class Zip {
    #blob
    #entries = new Map()
    #lower = new Map()

    static async open(blob) {
        const zip = new Zip()
        zip.#blob = blob
        await zip.#readDirectory()
        return zip
    }

    async #view(start, end) {
        return new DataView(await this.#blob.slice(start, end).arrayBuffer())
    }

    async #readDirectory() {
        const size = this.#blob.size
        const tailStart = Math.max(0, size - 65557)
        const tail = await this.#view(tailStart, size)
        let eocd = -1
        for (let i = tail.byteLength - 22; i >= 0; i--)
            if (u32(tail, i) === 0x06054b50) { eocd = i; break }
        if (eocd < 0) throw new Error('This isn’t an EPUB file, or it is damaged.')
        let count = u16(tail, eocd + 10)
        let cdSize = u32(tail, eocd + 12)
        let cdOffset = u32(tail, eocd + 16)
        // ZIP64
        if ((count === 0xffff || cdOffset === 0xffffffff) && eocd >= 20
        && u32(tail, eocd - 20) === 0x07064b50) {
            const at = u64(tail, eocd - 12)
            const z = await this.#view(at, at + 56)
            if (u32(z, 0) === 0x06064b50) {
                count = u64(z, 32)
                cdSize = u64(z, 40)
                cdOffset = u64(z, 48)
            }
        }
        // some tools prepend bytes to the archive; realign on the real directory
        const realOffset = tailStart + eocd - cdSize
        const cd0 = await this.#view(cdOffset, cdOffset + 4).catch(() => null)
        const shift = cd0?.byteLength === 4 && u32(cd0, 0) === 0x02014b50 ? 0
            : realOffset - cdOffset
        const cd = await this.#view(cdOffset + shift, cdOffset + shift + cdSize)
        const utf8 = new TextDecoder()
        for (let i = 0, p = 0; i < count && p + 46 <= cd.byteLength; i++) {
            if (u32(cd, p) !== 0x02014b50) break
            const nameLen = u16(cd, p + 28), extraLen = u16(cd, p + 30)
            const commentLen = u16(cd, p + 32)
            const name = norm(utf8.decode(new Uint8Array(cd.buffer, p + 46, nameLen)))
            const e = {
                name,
                flags: u16(cd, p + 8),
                method: u16(cd, p + 10),
                crc: u32(cd, p + 16),
                compressed: u32(cd, p + 20),
                size: u32(cd, p + 24),
                offset: u32(cd, p + 42),
            }
            if (e.compressed === 0xffffffff || e.size === 0xffffffff || e.offset === 0xffffffff) {
                let q = p + 46 + nameLen
                const end = q + extraLen
                while (q + 4 <= end) {
                    const id = u16(cd, q), len = u16(cd, q + 2)
                    if (id === 1) {
                        let r = q + 4
                        if (e.size === 0xffffffff) { e.size = u64(cd, r); r += 8 }
                        if (e.compressed === 0xffffffff) { e.compressed = u64(cd, r); r += 8 }
                        if (e.offset === 0xffffffff) e.offset = u64(cd, r)
                    }
                    q += 4 + len
                }
            }
            e.offset += shift
            if (name) {
                this.#entries.set(name, e)
                this.#lower.set(name.toLowerCase(), e)
            }
            p += 46 + nameLen + extraLen + commentLen
        }
        if (!this.#entries.size) throw new Error('This EPUB is empty or damaged.')
    }

    get names() { return [...this.#entries.keys()] }

    #find(name) {
        if (!name) return null
        const n = norm(name)
        const hit = this.#entries.get(n) ?? this.#lower.get(n.toLowerCase())
        if (hit) return hit
        try {
            const d = norm(decodeURIComponent(name))
            return this.#entries.get(d) ?? this.#lower.get(d.toLowerCase()) ?? null
        } catch { return null }
    }

    has(name) { return !!this.#find(name) }
    size(name) { return this.#find(name)?.size ?? 0 }

    /** A file as it is stored, for putting it into another archive (join.js). */
    async raw(name) {
        const e = this.#find(name)
        if (!e) return null
        if (e.flags & 1) throw new Error('This EPUB is copy-protected (encrypted).')
        const head = await this.#view(e.offset, e.offset + 30)
        const start = e.offset + 30 + u16(head, 26) + u16(head, 28)
        return { method: e.method, crc: e.crc, size: e.size, data: this.#blob.slice(start, start + e.compressed) }
    }

    async blob(name, type = '') {
        const e = await this.raw(name)
        if (!e) return null
        const raw = e.data
        if (e.method === 0) return new Blob([raw], { type })
        if (e.method !== 8) throw new Error(`Unsupported compression in ${name}`)
        const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))
        const data = await new Response(stream).arrayBuffer()
        return new Blob([data], { type })
    }

    async text(name) {
        const blob = await this.blob(name)
        if (!blob) return null
        const bytes = new Uint8Array(await blob.arrayBuffer())
        return decodeText(bytes)
    }
}

const decodeText = bytes => {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
    // honour an explicit legacy encoding in the XML declaration
    const head = String.fromCharCode(...bytes.subarray(0, 160))
    const enc = head.match(/^\s*<\?xml[^>]*encoding\s*=\s*["']([\w-]+)["']/i)?.[1]
    if (enc && !/^utf-?8$/i.test(enc)) try {
        return new TextDecoder(enc).decode(bytes)
    } catch { /* unknown label: fall through to UTF-8 */ }
    return new TextDecoder().decode(bytes)
}
