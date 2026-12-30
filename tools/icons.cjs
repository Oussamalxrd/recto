// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Extracts the glyphs the interface uses from Phosphor Icons (MIT).
const fs = require('fs'), path = require('path')
const A = path.join(process.argv[2], '@phosphor-icons/core/assets')
const map = {
    home: 'house', homeFill: 'house-fill', books: 'books',
    search: 'magnifying-glass-bold', more: 'dots-three-bold', close: 'x-bold',
    bookmark: 'bookmark-simple-bold', bookmarkFill: 'bookmark-simple-fill',
    back: 'arrow-u-up-left-bold', forward: 'arrow-u-up-right-bold',
    contents: 'list-bullets-bold', themes: 'text-aa-bold', share: 'export-bold',
    sunSmall: 'sun-dim-fill', sun: 'sun-fill', moon: 'moon-fill', auto: 'circle-half-fill',
    curl: 'sticker-bold', slide: 'cards-bold', fade: 'circle-dashed-bold', scroll: 'arrows-vertical-bold',
    gear: 'gear-six-bold', plus: 'plus-bold', minus: 'minus-bold', check: 'check-bold',
    right: 'caret-right-bold', arrowLeft: 'arrow-left-bold', arrowRight: 'arrow-right-bold', left: 'caret-left-bold', down: 'caret-down-bold',
    trash: 'trash-bold', shareFill: 'export-fill', plusFill: 'plus-circle-fill', minusFill: 'minus-circle-fill', minusRound: 'minus-circle-bold',
    calendar: 'calendar-dots-bold', rename: 'cursor-text-bold', book: 'book-open-bold', cloudDown: 'cloud-arrow-down-bold', pencil: 'pencil-simple-bold', note: 'note-pencil-bold', copy: 'copy-bold', image: 'image-bold',
    translate: 'translate-bold', lookup: 'book-open-text-bold', highlight: 'highlighter-bold',
    underline: 'text-underline-bold', grid: 'squares-four-bold', rows: 'list-dashes-bold',
    star: 'star-bold', done: 'check-circle-bold', undone: 'circle-bold', folder: 'folder-simple-bold', folderPlus: 'folder-simple-plus-bold',
    user: 'user-circle-fill', info: 'info-bold', globe: 'globe-bold', file: 'file-plus-bold', clear: 'x-circle-fill',
    download: 'download-simple-bold', upload: 'upload-simple-bold', reset: 'arrow-counter-clockwise-bold', flame: 'flame-fill',
    tabDiscover: 'compass-fill',
    cloud: 'cloud', cloudDone: 'cloud-check-bold', sync: 'arrows-clockwise-bold', signOut: 'sign-out-bold', clock: 'clock-bold',
}
const out = {}
for (const [k, n] of Object.entries(map)) {
    const w = n.match(/-(bold|fill|light|thin|duotone)$/)?.[1] ?? 'regular'
    const svg = fs.readFileSync(path.join(A, w, n + '.svg'), 'utf8')
    out[k] = [...svg.matchAll(/ d="([^"]+)"/g)].map(m => m[1]).join('')
}
// drawn for this app, on the same 256-unit grid
/** A rounded bar, turned around its foot; as a hole it runs the other way round. */
const bar = (x, y, w, h, r, { turn = 0, foot = [x, y + h], hole = false } = {}) => {
    const a = turn * Math.PI / 180, at = (px, py) => {
        const dx = px - foot[0], dy = py - foot[1]
        return [foot[0] + dx * Math.cos(a) - dy * Math.sin(a), foot[1] + dx * Math.sin(a) + dy * Math.cos(a)].map(n => +n.toFixed(1)).join()
    }
    const X = x + w, Y = y + h
    const p = [at(x + r, y), at(X - r, y), at(X, y + r), at(X, Y - r), at(X - r, Y), at(x + r, Y), at(x, Y - r), at(x, y + r)]
    const arc = `A${r},${r},0,0,`
    return hole ? `M${p[0]}${arc}0,${p[7]}L${p[6]}${arc}0,${p[5]}L${p[4]}${arc}0,${p[3]}L${p[2]}${arc}0,${p[1]}Z`
        : `M${p[0]}L${p[1]}${arc}1,${p[2]}L${p[3]}${arc}1,${p[4]}L${p[5]}${arc}1,${p[6]}L${p[7]}${arc}1,${p[0]}Z`
}
const lean = { turn: -13, foot: [177, 224] }
// the tab icons all reach from 24 to 224, like the house, so they stand equally tall
// three filled spines, a label on the first and a small one on the book that leans
out.tabLibrary = bar(20, 24, 62, 200, 14) + bar(38, 58, 26, 49, 7, { hole: true }) + bar(94, 66, 49, 158, 13)
    + bar(177, 39, 55, 185, 13, lean) + bar(190.5, 75, 28, 14, 6, { ...lean, hole: true })
out.tabSearch = 'M107,24A83,83,0,1,1,107,190A83,83,0,1,1,107,24ZM107,51A56,56,0,1,0,107,163A56,56,0,1,0,107,51Z' + bar(141, 155.5, 29, 91, 14.5, { turn: -45, foot: [155.5, 155.5] })
// for the round buttons: four thin lines with a short last one, and a plus of the same weight
out.lines = [51.5, 102.5, 153.5, 204.5].map((y, i) => bar(30.5, y - 7.5, i < 3 ? 195 : 112, 15, 7.5)).join('')
out.add = 'M120.5,47a7.5,7.5,0,0,1,15,0V120.5H209a7.5,7.5,0,0,1,0,15H135.5V209a7.5,7.5,0,0,1-15,0V135.5H47a7.5,7.5,0,0,1,0-15H120.5Z'
// a list with a sign in front: plus, check or minus, cut out of a disc
const disc = 'M18,72A48,48,0,1,1,114,72A48,48,0,1,1,18,72Z'
/** A line of this half width, as a hole. */
const cut = (pts, w) => {
    const side = s => pts.map((p, i) => {
        const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }
        const a = dir(pts[Math.max(0, i - 1)], pts[Math.max(1, i)]), b = dir(pts[Math.min(i, pts.length - 2)], pts[Math.min(i + 1, pts.length - 1)])
        const n = [-(a[1] + b[1]), a[0] + b[0]], k = s * w * 2 / (n[0] ** 2 + n[1] ** 2)
        return [p[0] + n[0] * k, p[1] + n[1] * k].map(v => +v.toFixed(1)).join()
    })
    return 'M' + [...side(1), ...side(-1).reverse()].join('L') + 'Z'
}
const behind = bar(138, 42, 100, 17, 8.5) + bar(138, 87, 100, 17, 8.5) + bar(18, 146, 220, 17, 8.5) + bar(18, 201, 220, 17, 8.5)
out.listAdd = disc + 'M59,46L59,65L40,65L40,79L59,79L59,98L73,98L73,79L92,79L92,65L73,65L73,46Z' + behind
out.listCheck = disc + cut([[44, 74], [59, 89], [89, 56]], 7) + behind
out.listMinus = disc + cut([[42, 72], [90, 72]], 7) + behind
// a wide widget over a row of apps
out.widget = bar(30, 38, 196, 112, 30) + bar(48, 56, 160, 76, 13, { hole: true }) + [30, 104, 178].map(x => bar(x, 172, 48, 48, 14)).join('')
/** An arrow with a head at both ends. */
const both = (x, y, len, up) => {
    const w = 7.5, l = 34, tip = up ? [[x, y, 135], [x, y + len, 45]] : [[x, y, 45], [x + len, y, -45]]
    return (up ? bar(x - w, y, 2 * w, len, w) : bar(x, y - w, len, 2 * w, w)) + tip.map(([px, py, t], i) => (up ? [t, -t] : [t, t + (i ? -90 : 90)])
        .map(turn => bar(px - w, py - l + w, 2 * w, l, w, { turn, foot: [px, py] })).join('')).join('')
}
// what the sliders of Customise move: lines, letters, words, margins
out.lineSpace = both(50, 42, 172, true) + [44, 97, 150, 203].map(y => bar(106, y, 132, 15, 7.5)).join('')
out.charSpace = [74, 182].map(x => bar(x - 7.5, 36, 15, 122, 7.5, { turn: 20, foot: [x, 36] }) + bar(x - 7.5, 36, 15, 122, 7.5, { turn: -20, foot: [x, 36] }) + bar(x - 28, 108, 56, 14, 7)).join('') + both(34, 212, 188)
out.wordSpace = [[92, 100], [44, 148], [120, 72], [68, 0]].map(([a, b], i) => bar(24, 44 + i * 53, a, 15, 7.5) + (b ? bar(24 + a + 16, 44 + i * 53, b, 15, 7.5) : '')).join('')
out.margins = bar(48, 20, 160, 216, 32) + bar(63, 35, 130, 186, 18, { hole: true }) + bar(82, 54, 92, 148, 7)
out.guide = 'M44,52H212a10,10,0,0,1,0,20H44a10,10,0,0,1,0-20ZM40,100H216a20,20,0,0,1,20,20v16a20,20,0,0,1-20,20H40a20,20,0,0,1-20-20V120A20,20,0,0,1,40,100ZM44,184H212a10,10,0,0,1,0,20H44a10,10,0,0,1,0-20Z'
fs.writeFileSync(path.join(__dirname, '../web/js/icons.js'),
    `// generated by tools/icons.cjs from Phosphor Icons (MIT, https://phosphoricons.com)\nconst P = ${JSON.stringify(out, null, 1)}\n`
    + 'export const icon = (name, cls = \'\') => `<svg class="i ${cls}" viewBox="0 0 256 256" aria-hidden="true"><path d="${P[name]}"/></svg>`\n')
console.log(Object.keys(out).length, 'icons')
