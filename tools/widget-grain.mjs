// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The paper grain of the widget's "Soft" background: random noise, blurred a little, on the colour of the card.
//   node tools/widget-grain.mjs
// One tile for the dark and one for the light. The blur runs over the edges, so a tile goes on in its neighbour without a
// seam. The same seed gives the same tiles. They lie in nodpi: a pixel of the tile is a pixel of the screen, on any phone.
import fs from 'node:fs'
import zlib from 'node:zlib'

const SIDE = 256, BLUR = 1.7 // soft specks of 3 to 4 pixels, also where a launcher draws the widget somewhat smaller
const TILES = [['drawable-night-nodpi', [0x1C, 0x1C, 0x1E], 1.4], ['drawable-nodpi', [0xFC, 0xFC, 0xFC], 1.1]] // colour, standard deviation of 255

let seed = 20261226
const random = () => { // mulberry32
    let t = seed = seed + 0x6D2B79F5 | 0
    t = Math.imul(t ^ t >>> 15, t | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
}
const kernel = Array.from({ length: 13 }, (_, i) => Math.exp(-((i - 6) ** 2) / (2 * BLUR ** 2)))
const blur = (from, across, down) => from.map((_, i) => {
    const x = i % SIDE, y = Math.floor(i / SIDE)
    return kernel.reduce((sum, k, j) => sum + k * from[(y + (j - 6) * down + SIDE) % SIDE * SIDE + (x + (j - 6) * across + SIDE) % SIDE], 0)
})
const measure = a => { const mean = a.reduce((s, v) => s + v, 0) / a.length; return [mean, Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0) / a.length)] }

const noise = Float64Array.from({ length: SIDE * SIDE }, () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()))
const soft = blur(blur(noise, 1, 0), 0, 1), [mean, deviation] = measure(soft)

const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length)
    body.copy(out, 4)
    out.writeUInt32BE(zlib.crc32(body), body.length + 4)
    return out
}
for (const [folder, colour, wanted] of TILES) {
    const strength = Math.sqrt(wanted ** 2 - 1 / 12) // whole numbers add a little of their own
    const grain = soft.map(v => Math.round((v - mean) / deviation * strength))
    const rows = Buffer.alloc(SIDE * (SIDE * 3 + 1)) // each row begins with 0: no filter
    grain.forEach((g, i) => colour.forEach((c, k) => { rows[Math.floor(i / SIDE) * (SIDE * 3 + 1) + 1 + i % SIDE * 3 + k] = Math.min(255, c + g) }))
    const head = Buffer.alloc(13)
    head.writeUInt32BE(SIDE)
    head.writeUInt32BE(SIDE, 4)
    head.set([8, 2], 8) // 8 bits, RGB
    const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
    const dir = new URL(`../android/app/src/main/res/${folder}/`, import.meta.url)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(new URL('widget_grain.png', dir), png)
    console.log(folder, Math.round(png.length / 1024), 'kB, deviation', measure(grain)[1].toFixed(2))
}
