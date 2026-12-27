// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Reads an image's pixel size from its header without decoding it.
export const imageSize = async blob => {
    const head = new DataView(await blob.slice(0, 32).arrayBuffer())
    if (head.byteLength < 24) return null
    const magic = head.getUint32(0)
    if (magic === 0x89504e47) return { width: head.getUint32(16), height: head.getUint32(20) }
    if (magic === 0x47494638) return { width: head.getUint16(6, true), height: head.getUint16(8, true) }
    if (magic === 0x52494646 && head.getUint32(8) === 0x57454250) {
        const kind = head.getUint32(12)
        if (kind === 0x56503820) return { // VP8
            width: head.getUint16(26, true) & 0x3fff, height: head.getUint16(28, true) & 0x3fff }
        if (kind === 0x5650384c) { // VP8L
            const b = head.getUint32(21, true)
            return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 }
        }
        if (kind === 0x56503858) return { // VP8X
            width: 1 + (head.getUint32(24, true) & 0xffffff),
            height: 1 + ((head.getUint32(26, true) >> 8) & 0xffffff) }
        return null
    }
    if (head.getUint16(0) !== 0xffd8) return null
    // JPEG: walk the segments to the frame header, noting EXIF rotation
    const size = Math.min(blob.size, 1 << 18)
    const d = new DataView(await blob.slice(0, size).arrayBuffer())
    let p = 2, rotated = false
    while (p + 9 < d.byteLength) {
        if (d.getUint8(p) !== 0xff) { p++; continue }
        const marker = d.getUint8(p + 1)
        if (marker === 0xff) { p++; continue }
        if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 1) { p += 2; continue }
        const len = d.getUint16(p + 2)
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
            const height = d.getUint16(p + 5), width = d.getUint16(p + 7)
            return rotated ? { width: height, height: width } : { width, height }
        }
        if (marker === 0xe1 && len > 20 && d.getUint32(p + 4) === 0x45786966) {
            const t = p + 10, le = d.getUint16(t) === 0x4949
            const ifd = t + d.getUint32(t + 4, le)
            if (ifd + 2 < d.byteLength) for (let i = 0, n = d.getUint16(ifd, le); i < n; i++) {
                const e = ifd + 2 + i * 12
                if (e + 10 > d.byteLength) break
                if (d.getUint16(e, le) === 0x112) rotated = d.getUint16(e + 8, le) >= 5
            }
        }
        p += 2 + len
    }
    return null
}
