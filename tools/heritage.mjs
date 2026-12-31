// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The seven grounds for the covers of the books of thahabi.org (web/js/heritage.js): pattern, frame, corners, medallion and cartouche.
//   node tools/heritage.mjs          draws them anew into web/img/heritage
// It needs Edge, like the tests of the look. A change here is seen in the Library only on books that are added after it: change `lookOf`
// in importer.js if the others should follow.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { browser } from './browser.mjs'
import { KINDS, MEDALLION, outline } from '../web/js/heritage.js'

const WIDE = 528 // the largest one on the screen is that on the page of a book, 176 at three pixels each
const around = (n, from, r, x, y, turn = 0) => Array.from({ length: n }, (_, i) => { // a star, or with one r a polygon
    const a = turn + from + i * 2 * Math.PI / n, d = r[i % r.length]
    return `${(x + d * Math.cos(a)).toFixed(1)} ${(y + d * Math.sin(a)).toFixed(1)}`
})
const line = d => `<path fill="none" stroke="currentColor" stroke-width=".8" d="${d}"/>`
const shape = points => line(`M${points.join('L')}Z`)
/** Rings that go over and under their neighbours by turns: each of two lines, left out where the other ring lies on top. */
const rings = (step, outer, inner) => {
    const turn = Math.acos(step / 2 / ((outer + inner) / 2)) * 180 / Math.PI, d = r => {
        let path = '', on = false
        for (let a = 0; a <= 360; a++) {
            const x = r * Math.cos(a * Math.PI / 180), y = r * Math.sin(a * Math.PI / 180)
            const under = [0, 1, 2, 3].some(q => {
                const far = Math.hypot(x - step * [1, 0, -1, 0][q], y - step * [0, 1, 0, -1][q])
                return Math.abs((a - q * 90 + turn + 540) % 360 - 180) < turn && far > inner && far < outer
            })
            if (!under) path += `${on ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
            on = !under
        }
        return path
    }
    return [[0, 0], [step, 0], [0, step], [step, step]].map(([x, y]) => `<g transform="translate(${x} ${y})">${line(d(outer) + d(inner))}</g>`).join('')
}
/** One tile of each pattern: width, height, what is in it. */
const PATTERNS = {
    quran: [30, 30, shape(['30 15', '25.6 19.4', '25.6 25.6', '19.4 25.6', '15 30', '10.6 25.6', '4.4 25.6', '4.4 19.4', '0 15', '4.4 10.6', '4.4 4.4', '10.6 4.4', '15 0', '19.4 4.4', '25.6 4.4', '25.6 10.6'])
        + shape(around(16, Math.PI / 8, [7.04, 4.67], 15, 15)) + line('M0 7L3.5 3.5L7 0M30 7L26.5 3.5L23 0M0 23L7 30M30 23L23 30')],
    hadith: [36, 36, Array.from({ length: 8 }, (_, i) => `<ellipse fill="none" stroke="currentColor" stroke-width=".8" cx="18" cy="9" rx="4" ry="9" transform="rotate(${i * 45} 18 18)"/>`).join('')
        + [[0, 0], [36, 0], [0, 36], [36, 36]].map(([x, y]) => `<circle fill="none" stroke="currentColor" stroke-width=".8" cx="${x}" cy="${y}" r="7"/>`).join('')],
    law: [30, 51.96, [[0, 0], [30, 0], [15, 25.98], [0, 51.96], [30, 51.96]].map(([x, y]) => shape(around(12, Math.PI / 6, [17.32, 10], x, y)) + shape(around(6, 0, [5], x, y))).join('')],
    history: [28, 28, line('M8.2 0L19.8 0L28 8.2L28 19.8L19.8 28L8.2 28L0 19.8L0 8.2Z') + shape(around(8, 0, [10, 4.25], 14, 14)) + [[0, 0], [28, 0], [0, 28], [28, 28]].map(([x, y]) => shape(around(8, 0, [6, 2.5], x, y))).join('')],
    language: [28, 44, line('M14 0C14 12 28 12 28 22C28 32 14 32 14 44C14 32 0 32 0 22C0 12 14 12 14 0Z') + line('M14 9C14 16 21 16 21 22C21 28 14 28 14 35C14 28 7 28 7 22C7 16 14 16 14 9Z')
        + line('M0 -13C0 -6 7 -6 7 0C7 6 0 6 0 13M28 -13C28 -6 21 -6 21 0C21 6 28 6 28 13M0 31C0 38 7 38 7 44M28 31C28 38 21 38 21 44')],
    heart: [40, 40, shape(around(20, 0, [20, 12], 20, 20)) + shape(around(16, 0, [10, 6], 20, 20)) + [[0, 0], [40, 0], [0, 40], [40, 40]].map(([x, y]) => shape(around(8, 0, [8, 3], x, y))).join('')],
    science: [30, 30, rings(30, 19.5, 16.5) + shape(around(8, 0, [4.5, 1.9], 15, 15)) + [[0, 0], [30, 0], [0, 30], [30, 30]].map(([x, y]) => shape(around(8, 0, [6, 2.5], x, y))).join('')],
}
export const drawing = kind => {
    const { ground: [middle, edge], ink } = KINDS[kind], [w, h, tile] = PATTERNS[kind]
    const ring = r => `M${outline(r).map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}Z`
    const corner = (x, y, sx, sy) => `<g transform="translate(${x} ${y}) scale(${sx} ${sy})"><path d="M0 0H58C50 8 46 8 42 17C35 17 32 22 31 30C23 32 18 36 17 44C8 48 8 52 0 62Z" fill="${edge}" stroke="${ink}" stroke-width="1"/>
<path d="M5 5H40C34 12 33 13 32 20C24 21 21 25 20 32C13 34 12 36 5 44Z" fill="none" stroke="${ink}" stroke-width=".6" opacity=".7"/></g>`
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 360" width="${WIDE}" height="${WIDE * 1.5}" style="color:${ink}"><defs><pattern id="p" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${tile}</pattern>
<radialGradient id="g" cx=".5" cy=".42" r=".8"><stop offset="0" stop-color="${middle}"/><stop offset="1" stop-color="${edge}"/></radialGradient></defs>
<rect width="240" height="360" fill="url(#g)"/><rect x="18" y="18" width="204" height="324" fill="url(#p)" opacity=".34"/>
${corner(18, 18, 1, 1)}${corner(222, 18, -1, 1)}${corner(18, 342, 1, -1)}${corner(222, 342, -1, -1)}
<rect x="11" y="11" width="218" height="338" fill="none" stroke="${ink}" stroke-width="2"/><rect x="16.5" y="16.5" width="207" height="327" fill="none" stroke="${ink}" stroke-width=".7"/>
<path d="${ring(MEDALLION.outer)}" fill="${edge}" stroke="${ink}" stroke-width="1.6"/><path d="${ring(MEDALLION.inner)}" fill="none" stroke="${ink}" stroke-width=".6" opacity=".8"/>
<path d="M62 303C70 303 72 291 82 291H158C168 291 170 303 178 303C170 303 168 315 158 315H82C72 315 70 303 62 303Z" fill="${edge}" stroke="${ink}" stroke-width="1"/></svg>`
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
    const c = await browser(), folder = new URL('../web/img/heritage/', import.meta.url)
    fs.mkdirSync(folder, { recursive: true })
    for (const kind of Object.keys(KINDS)) {
        const data = await c.ev(`(async () => {
            const img = new Image()
            img.src = 'data:image/svg+xml,' + encodeURIComponent(${JSON.stringify(drawing(kind))})
            await img.decode()
            const c = new OffscreenCanvas(${WIDE}, ${WIDE * 1.5})
            c.getContext('2d').drawImage(img, 0, 0)
            const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: .82 })).arrayBuffer())
            let s = ''
            for (const b of bytes) s += String.fromCharCode(b)
            return btoa(s)
        })()`)
        fs.writeFileSync(new URL(kind + '.webp', folder), Buffer.from(data, 'base64'))
        console.log(kind, Math.round(data.length * .75 / 1024) + ' KB')
    }
    c.end()
}
