// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The covers of the books of thahabi.org, which have none that Recto could show: a medallion with the title and a cartouche with the author,
// on one of seven grounds, by the kind of book (`kind` in freelist.js). Each ground is one picture for all of its books, web/img/heritage, made
// by tools/heritage.mjs; only the words are set here. All lengths are those of the drawing, 240 wide and 360 high.
// No browser needed for the sums: the tests use them too.

/** ground: in the middle and at the edge. ink: lines and letters. */
export const KINDS = {
    quran: { name: 'Quran', ground: ['#0f4a3c', '#062a22'], ink: '#e6c67a' },
    hadith: { name: 'Hadith', ground: ['#1d3f6e', '#0d2242'], ink: '#e8cf93' },
    law: { name: 'Law and Belief', ground: ['#6d2430', '#3b0f18'], ink: '#ecc98a' },
    history: { name: 'History and Lives', ground: ['#7a4a1f', '#44260c'], ink: '#f1d79c' },
    language: { name: 'Language and Poetry', ground: ['#4a3468', '#271a3c'], ink: '#e9cf9a' },
    heart: { name: 'Heart and Character', ground: ['#1f5a63', '#0c3037'], ink: '#ecd6a0' },
    science: { name: 'Science and Wisdom', ground: ['#3d4045', '#1a1c1f'], ink: '#e6c67a' },
}
export const groundPicture = kind => `img/heritage/${kind}.webp`

const W = 240, H = 360
/** The outline of the medallion: sixteen lobes, with a tip at the top and the bottom. */
export const MEDALLION = { x: 120, y: 166, outer: [80, 92], inner: [75, 87] }
export const outline = ([rx, ry]) => Array.from({ length: 360 }, (_, i) => {
    const a = i * Math.PI / 180, r = .9775 + .045 * Math.abs(Math.sin(8 * a)) + .13 * Math.max(0, 1 - Math.abs(a % Math.PI - Math.PI / 2) / .3) ** 2
    return [MEDALLION.x + rx * r * Math.cos(a), MEDALLION.y + ry * r * Math.sin(a)]
})
const inside = outline(MEDALLION.inner), ends = [Math.min(...inside.map(p => p[1])), Math.max(...inside.map(p => p[1]))]
/** How far it is from the middle to the inner line, at the narrowest place between these heights. */
export const halfBetween = (top, bottom) => top <= ends[0] || bottom >= ends[1] ? 0
    : Math.min(...inside.filter(([, y]) => y > top - 1.6 && y < bottom + 1.6).map(([x]) => Math.abs(x - MEDALLION.x)))

const TITLE = { y: H * .46, wide: W * .56, lead: 1.35, tall: .52, room: 5 } // tall: of a letter, up and down from the middle of its line
const AUTHOR = { y: H * .837, wide: 88 }
/** The largest size a title of so many letters gets. */
const sizeOf = letters => letters < 6 ? 33 : letters < 18 ? 28 : letters < 28 ? 24 : 21

/** Where the words stand, and how large. title: { size, lines }, author: { size }. measure(text, bold): its width at size 1. */
export const setWords = ({ title, author }, measure) => {
    const words = title.trim().split(/\s+/), wide = words.map(w => measure(w, true)), space = measure('\u00a0', true)
    const breaks = (size, n) => {
        const lines = []
        let at = 0
        for (let i = 0; i < n; i++) {
            const y = TITLE.y + (i - (n - 1) / 2) * TITLE.lead * size
            const room = Math.min(TITLE.wide, 2 * (halfBetween(y - TITLE.tall * size, y + TITLE.tall * size) - TITLE.room)) / size
            const from = at
            for (let w = 0; at < words.length && (w += wide[at] + (at > from ? space : 0)) <= room;) at++
            if (at === from) return null
            lines.push(words.slice(from, at).join(' '))
        }
        return at === words.length ? lines : null
    }
    let set
    for (let size = sizeOf([...title].length); !set && size > 9; size -= .5) for (let n = 1; !set && n < 7; n++) {
        const lines = breaks(size, n)
        if (lines) set = { size, lines }
    }
    set ??= { size: (TITLE.wide - 8) / measure(title, true), lines: [title] } // one word that is far too long
    return { title: set, author: author ? { size: Math.min([...author].length > 12 ? 12 : 13.5, AUTHOR.wide / measure(author, false)) } : null }
}

/* -------------------------------- in a browser ------------------------------- */

let pen, ready = false, coming
const font = (bold, size) => `${bold ? 700 : 400} ${size}px Amiri, serif`
const measure = (text, bold) => {
    pen ??= new OffscreenCanvas(1, 1).getContext('2d')
    pen.font = font(bold, 100)
    return pen.measureText(text).width / 100
}
/** The words can be measured only when their font is there. */
export const heritageReady = () => coming ??= Promise.all([700, 400].map(w => document.fonts.load(`${w} 40px Amiri`, 'كتاب : '))).catch(() => {}).then(() => { ready = true })

const known = new Map()
const placed = b => {
    const key = b.title + '\n' + (b.author ?? '')
    if (!known.has(key)) known.set(key, setWords(b, measure))
    return known.get(key)
}
/** The words for a cover in the page, over the ground that app.css puts there. Lengths in hundredths of the cover's width. */
export const heritage = (b, h) => {
    const el = h('div.heritage', { dir: 'rtl', style: { 'background-image': `url("${groundPicture(b.kind)}")`, '--on': KINDS[b.kind].ink } })
    const write = () => {
        const { title, author } = placed(b), size = s => ({ '--s': (s / W * 100).toFixed(2) })
        el.append(h('b', { style: size(title.size) }, title.lines.flatMap((l, i) => i ? [h('br'), l] : l)))
        if (author) el.append(h('span', { style: size(author.size) }, b.author))
    }
    if (ready) write()
    else heritageReady().then(write)
    return el
}
/** The same as a picture for the library. b has the title and the author as they are there, `loaded` is the ground. */
export const heritagePicture = async (b, kind, loaded) => {
    await heritageReady()
    const c = new OffscreenCanvas(480, 720), x = c.getContext('2d'), k = 480 / W
    x.imageSmoothingQuality = 'high'
    x.drawImage(loaded, 0, 0, 480, 720)
    x.fillStyle = KINDS[kind].ink
    x.textAlign = 'center'
    x.direction = 'rtl'
    const write = (text, y, size, bold) => {
        x.font = font(bold, size * k)
        const m = x.measureText(text)
        x.fillText(text, 240, y * k + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2) // the middle of its line, as the page has it
    }
    const { title, author } = placed(b)
    title.lines.forEach((l, i) => write(l, TITLE.y + (i - (title.lines.length - 1) / 2) * TITLE.lead * title.size, title.size, true))
    if (author) write(b.author, AUTHOR.y, author.size, false)
    return c
}
