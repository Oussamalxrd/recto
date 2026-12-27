// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Writes dist/: the browser version as it is published on claude.ai. Same code,
// but fonts come from jsDelivr and the starter book travels as text, because a
// published page may carry neither font files nor archives.
const fs = require('fs'), path = require('path'), zlib = require('zlib')
const WEB = path.join(__dirname, '../web'), OUT = path.join(__dirname, '../dist')
fs.rmSync(OUT, { recursive: true, force: true })
fs.cpSync(WEB, OUT, { recursive: true, filter: f => !/[\\/]fonts$|sample\.epub$/.test(f) })

// the opening chapters of the starter book, as rows of { path, text }
const zip = fs.readFileSync(path.join(WEB, 'sample.epub')), found = new Map()
let at = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
let n = zip.readUInt16LE(at + 10), dir = zip.readUInt32LE(at + 16)
while (n--) {
    const method = zip.readUInt16LE(dir + 10), size = zip.readUInt32LE(dir + 20), local = zip.readUInt32LE(dir + 42)
    const nameLen = zip.readUInt16LE(dir + 28)
    const name = zip.toString('utf8', dir + 46, dir + 46 + nameLen)
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    const raw = zip.subarray(start, start + size)
    found.set(name, () => (method ? zlib.inflateRawSync(raw) : raw).toString('utf8'))
    dir += 46 + nameLen + zip.readUInt16LE(dir + 30) + zip.readUInt16LE(dir + 32)
}
const CHAPTERS = ['I', 'II', 'III', 'IV']
const chapters = CHAPTERS.map((label, i) => ({ label, id: `chapter-${i + 1}` }))
const item = (id, href, type, more = '') => `<item id="${id}" href="${href}" media-type="${type}"${more}/>`
const rows = [
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="epub/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
    ['epub/content.opf', `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="en-GB">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:recto:pride-and-prejudice-opening-chapters</dc:identifier>
<dc:title>Pride and Prejudice: Opening Chapters</dc:title>
<dc:creator>Jane Austen</dc:creator>
<dc:language>en-GB</dc:language>
<dc:description>The first four chapters, to try the reader with. The complete book is free at standardebooks.org.</dc:description>
<meta property="dcterms:modified">2026-12-25T00:00:00Z</meta>
</metadata>
<manifest>
${[item('nav', 'toc.xhtml', 'application/xhtml+xml', ' properties="nav"'), item('cover', 'images/cover.svg', 'image/svg+xml', ' properties="cover-image"'),
        item('title-art', 'images/titlepage.svg', 'image/svg+xml'), ...['core', 'local', 'se'].map(c => item(c, `css/${c}.css`, 'text/css')),
        item('titlepage', 'text/titlepage.xhtml', 'application/xhtml+xml'), ...chapters.map(c => item(c.id, `text/${c.id}.xhtml`, 'application/xhtml+xml'))].join('\n')}
</manifest>
<spine>${['titlepage', ...chapters.map(c => c.id)].map(id => `<itemref idref="${id}"/>`).join('')}</spine>
</package>
`],
    ['epub/toc.xhtml', `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>
<li><a href="text/titlepage.xhtml">Titlepage</a></li>
${chapters.map(c => `<li><a href="text/${c.id}.xhtml">${c.label}</a></li>`).join('\n')}
</ol></nav></body></html>
`],
    ...['css/core.css', 'css/local.css', 'css/se.css', 'images/cover.svg', 'images/titlepage.svg', 'text/titlepage.xhtml', ...chapters.map(c => `text/${c.id}.xhtml`)]
        .map(f => ['epub/' + f, found.get('epub/' + f)()]),
].map(([path, text]) => ({ path, text }))
fs.writeFileSync(path.join(OUT, 'sample.json'), '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n')

fs.writeFileSync(path.join(OUT, 'js/web.js'), `// What differs in the published browser version (written by tools/artifact.cjs).
globalThis.RECTO_FONT_CDN = true

// Puts the starter book back together as an uncompressed EPUB.
globalThis.RECTO_SAMPLE = async () => {
    const rows = await (await fetch('sample.json')).json()
    const table = Uint32Array.from({ length: 256 }, (_, n) => {
        for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
        return n >>> 0
    })
    const crc = bytes => {
        let c = ~0
        for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8)
        return ~c >>> 0
    }
    const record = (...fields) => { // [value, bytes] pairs, little-endian
        const v = new DataView(new ArrayBuffer(fields.reduce((n, f) => n + f[1], 0)))
        let at = 0
        for (const [value, size] of fields) { size === 4 ? v.setUint32(at, value, true) : v.setUint16(at, value, true); at += size }
        return v.buffer
    }
    const utf8 = new TextEncoder(), body = [], index = []
    let at = 0, indexSize = 0
    for (const { path, text } of rows) {
        const name = utf8.encode(path), data = utf8.encode(text)
        const common = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x5c21, 2], [crc(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]]
        body.push(record([0x04034b50, 4], ...common), name, data)
        index.push(record([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), name)
        at += 30 + name.length + data.length
        indexSize += 46 + name.length
    }
    const end = record([0x06054b50, 4], [0, 2], [0, 2], [rows.length, 2], [rows.length, 2], [indexSize, 4], [at, 4], [0, 2])
    return new Blob([...body, ...index, end], { type: 'application/epub+zip' })
}
`)
const page = path.join(OUT, 'index.html')
fs.writeFileSync(page, fs.readFileSync(page, 'utf8')
    .replace(/<!-- books get no network[^]*?>\n<meta http-equiv="Content-Security-Policy"[^>]*>\n/, '') // claude.ai sets its own
    .replace('<script src="js/version.js"></script>', '<script src="js/version.js"></script>\n<script src="js/web.js"></script>'))
console.log(rows.length, 'parts,', (fs.statSync(path.join(OUT, 'sample.json')).size / 1e6).toFixed(2), 'MB')
