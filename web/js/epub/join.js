// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Makes one EPUB out of the volumes of a work, so that it is one book in the library. Every volume stays whole, with its own title
// page and licence, in a folder of its own; only what says how a book is put together is written anew. The same volumes give the
// same file on every device, so sync takes it for one book too. For the free books, free.js.
import { Zip } from './zip.js'

const enc = new TextEncoder()
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n })
const crc32 = bytes => { let c = -1; for (const b of bytes) c = c >>> 8 ^ TABLE[(c ^ b) & 255]; return (c ^ -1) >>> 0 }

/** An archive of files that are stored or packed already. No dates: they would make every one different. */
const pack = list => {
    const parts = [], index = []
    let at = 0, long = 0
    for (const { name, method, crc, size, data } of list) {
        const n = enc.encode(name), head = new DataView(new ArrayBuffer(30)), entry = new DataView(new ArrayBuffer(46)), length = data.size ?? data.length
        head.setUint32(0, 0x04034b50, true)
        entry.setUint32(0, 0x02014b50, true)
        entry.setUint16(4, 20, true)
        for (const [d, o] of [[head, 4], [entry, 6]]) {
            d.setUint16(o, 20, true)
            d.setUint16(o + 2, 0x800, true) // names in UTF-8
            d.setUint16(o + 4, method, true)
            d.setUint16(o + 8, 0x21, true) // the first of January 1980
            d.setUint32(o + 10, crc, true)
            d.setUint32(o + 14, length, true)
            d.setUint32(o + 18, size, true)
            d.setUint16(o + 22, n.length, true)
        }
        entry.setUint32(42, at, true)
        parts.push(head, n, data)
        index.push(entry, n)
        at += 30 + n.length + length
        long += 46 + n.length
    }
    const end = new DataView(new ArrayBuffer(22))
    end.setUint32(0, 0x06054b50, true)
    end.setUint16(8, list.length, true)
    end.setUint16(10, list.length, true)
    end.setUint32(12, long, true)
    end.setUint32(16, at, true)
    return new Blob([...parts, ...index, end], { type: 'application/epub+zip' })
}

const plain = (name, text) => { const data = enc.encode(text); return { name, method: 0, crc: crc32(data), size: data.length, data } }
const safe = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
const value = (tag, name) => tag.match(new RegExp(`\\s${name}\\s*=\\s*("[^"]*"|'[^']*')`))?.[1].slice(1, -1)
const change = (tag, name, f) => tag.replace(new RegExp(`(\\s${name}\\s*=\\s*)("[^"]*"|'[^']*')`), (_, a, v) => `${a}"${f(v.slice(1, -1))}"`)
const tags = (text, name) => text.match(new RegExp(`<(?:\\w+:)?${name}(?=[\\s/>])[^>]*>`, 'g')) ?? []
const inside = (text, name) => text.match(new RegExp(`<(?:\\w+:)?${name}(?=[\\s>])[^>]*>([\\s\\S]*?)</(?:\\w+:)?${name}>`))?.[1] ?? ''
const folder = path => path.slice(0, path.lastIndexOf('/') + 1)
const wrong = () => new Error('These volumes can’t be put together.')

/** volumes: [{ blob, name }], the name for the contents. title: of the whole work. */
export const join = async (volumes, title) => {
    const out = [], items = [], spine = [], contents = []
    let open, head, about, turning, pre
    for (const [i, { blob, name }] of volumes.entries()) {
        const zip = await Zip.open(blob), v = `v${i + 1}`
        if (zip.has('META-INF/encryption.xml')) throw wrong()
        const opfPath = value(tags(await zip.text('META-INF/container.xml') ?? '', 'rootfile')[0] ?? '', 'full-path')
        const opf = (await zip.text(opfPath))?.replace(/<!--[\s\S]*?-->/g, '')
        if (!opf) throw wrong()
        const base = `${v}/${encodeURI(folder(opfPath))}`
        let nav
        for (const tag of tags(inside(opf, 'manifest'), 'item')) {
            if (value(tag, 'media-type') === 'application/x-dtbncx+xml') continue
            const has = value(tag, 'properties')?.split(/\s+/) ?? [], keep = has.filter(p => p !== 'nav' && (!i || p !== 'cover-image'))
            if (has.includes('nav')) nav = value(tag, 'href')
            let t = change(change(tag, 'id', x => `${v}-${x}`), 'href', x => base + x)
            for (const a of ['fallback', 'media-overlay']) t = change(t, a, x => `${v}-${x}`)
            items.push(keep.length ? change(t, 'properties', () => keep.join(' ')) : t.replace(/\sproperties\s*=\s*("[^"]*"|'[^']*')/, ''))
        }
        const refs = tags(opf, 'itemref')
        spine.push(...refs.map(t => change(t.replace(/\sid\s*=\s*("[^"]*"|'[^']*')/, ''), 'idref', x => `${v}-${x}`)))
        const first = items.find(t => value(t, 'id') === `${v}-${value(refs[0] ?? '', 'idref')}`)
        const navPath = nav && folder(opfPath) + decodeURI(nav), page = navPath && await zip.text(navPath)
        const toc = page?.match(/<nav\b[^>]*epub:type\s*=\s*["'][^"']*\btoc\b[^>]*>([\s\S]*?)<\/nav>/)?.[1]
        if (!first || !toc) throw wrong()
        const list = toc.slice(toc.indexOf('<ol'), toc.lastIndexOf('</ol>') + 5)
            .replace(/<a\b[^>]*>/g, a => change(a.replace(/\sid\s*=\s*("[^"]*"|'[^']*')/, ''), 'href', x => base + folder(nav) + x))
        contents.push(`<li><a href="${value(first, 'href')}">${safe(name)}</a>${list}</li>`)
        if (!i) {
            open = tags(opf, 'package')[0]
            pre = open.match(/^<(\w+:)?/)[1] ?? ''
            // prefixes such as dc may be explained here instead of in the first tag; those of the first tag aren't said again, or the
            // file of a work that was put together before would change, and with it which book it is
            head = (tags(opf, 'metadata')[0].match(/\sxmlns:[\w-]+\s*=\s*("[^"]*"|'[^']*')/g) ?? []).filter(x => !open.includes(x.trim().split(/\s*=/)[0] + '=')).join('')
            turning = value(tags(opf, 'spine')[0], 'page-progression-direction')
            // the book is called as the whole work, and nothing else is said about its title
            const ids = new Set(tags(inside(opf, 'metadata'), 'dc:title').map(t => value(t, 'id')).filter(Boolean))
            about = inside(opf, 'metadata').replace(/<dc:title(?=[\s>])[^>]*>[\s\S]*?<\/dc:title>\s*/g, '')
                .replace(/<meta\b[^>]*\brefines\s*=\s*["']#([^"']*)["'][^>]*>[\s\S]*?<\/meta>\s*/g, (all, id) => ids.has(id) ? '' : all)
                .replace(/<meta\b[^>]*\bname\s*=\s*["']cover["'][^>]*>/g, t => change(t, 'content', x => `${v}-${x}`))
            about = `<dc:title>${safe(title)}</dc:title>\n${about.trim()}`
        }
        for (const n of zip.names) if (n !== 'mimetype' && n !== opfPath && !n.startsWith('META-INF/') && !/\.ncx$/i.test(n)) out.push({ name: `${v}/${n}`, ...await zip.raw(n) })
    }
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    return pack([plain('mimetype', 'application/epub+zip'),
        plain('META-INF/container.xml', `${xml}<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
        plain('book.opf', `${xml}${open}\n<${pre}metadata${head}>\n${about}\n</${pre}metadata>\n<${pre}manifest>\n<${pre}item id="contents" href="contents.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n${items.join('\n')}\n</${pre}manifest>\n<${pre}spine${turning ? ` page-progression-direction="${turning}"` : ''}>\n${spine.join('\n')}\n</${pre}spine>\n</${pre}package>\n`),
        plain('contents.xhtml', `${xml}<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>${safe(title)}</title></head><body><nav epub:type="toc"><ol>\n${contents.join('\n')}\n</ol></nav></body></html>\n`),
        ...out])
}
