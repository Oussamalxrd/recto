// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Reading themes, fonts and the stylesheet injected around a book's own CSS.
import { FONTS } from '../fontdata.js'
import { HUES, GROUNDS, WORDS, FOUND } from './highlights.js'

// Page and text. An id stays for ever: 1.3 and older show Original for one they don't know.
export const THEMES = [
    { id: 'original', name: 'Original', font: 'original', light: ['#ffffff', '#000000'], dark: ['#000000', '#ffffff'] },
    { id: 'quiet', name: 'Quiet', font: 'original', light: ['#4a4a4d', '#ebebf5'], dark: ['#000000', '#8d8d93'] },
    { id: 'paper', name: 'Paper', font: 'charis', light: ['#eeeded', '#1e1a1a'], dark: ['#1c1c1e', '#f2f2f0'] },
    { id: 'bold', name: 'Bold', font: 'inter', bold: true, light: ['#ffffff', '#1c1c1e'], dark: ['#000000', '#efeff2'] },
    { id: 'calm', name: 'Calm', font: 'garamond', light: ['#f1e2c9', '#34281c'], dark: ['#423b30', '#f9ecdb'] },
    { id: 'focus', name: 'Focus', font: 'nunito', light: ['#fffcf4', '#141200'], dark: ['#18160c', '#fff9eb'] },
    { id: 'rose', name: 'Rose', font: 'original', light: ['#fbe4eb', '#3a1c27'], dark: ['#3b2630', '#fae3ea'] },
    { id: 'sage', name: 'Sage', font: 'original', light: ['#e4ecdd', '#1f2a1b'], dark: ['#242d23', '#e3ecdd'] },
    { id: 'sky', name: 'Sky', font: 'original', light: ['#e1ebf5', '#182532'], dark: ['#1e2934', '#dfe9f3'] },
]
export const themeById = id => THEMES.find(t => t.id === id) ?? THEMES[0]

export const READING_FONTS = ['original', 'literata', 'source-serif', 'gelasio', 'charis',
    'garamond', 'tinos', 'inter', 'nunito', 'source-sans', 'atkinson', 'dyslexic', 'naskh', 'amiri']
const has = (id, letters) => FONTS[id]?.faces.some(([file]) => file.includes(`-${letters}-`))
/** The fonts that can write a book with these letters (`lettersOf()`). Those for Arabic are offered for nothing else. */
export const fontsFor = letters => READING_FONTS.filter(id => id === 'original'
    || has(id, letters) && (letters === 'arabic') === has(id, 'arabic'))
export const fontName = id => id === 'original' ? 'Original' : FONTS[id].name

export const SIZES = [.72, .8, .9, 1, 1.12, 1.25, 1.42, 1.62, 1.86, 2.15, 2.5, 3]
export const BASE_SIZE = 17

const MARGIN = 10, OLD_MARGIN = 7.5 // of the page's width, on each side; the second one up to 1.3

export const defaultCustom = theme => ({
    font: theme.font, bold: !!theme.bold,
    spacing: false, line: 1.5, char: 0, word: 0, margin: MARGIN,
    // The font for Arabic books, null as long as the reader has chosen none. It is not kept in `font`: that one stays for
    // all other books, and 1.3 would stumble over a font it doesn't have.
    arabic: null,
    justify: null, columns: true, columnsLow: false, // the second one is for low screens, as a phone on its side
})

/** What the reader has set for a theme. The margin of before was written down with everything else, also by those who never touched it. */
export const customOf = (prefs, theme) => {
    const c = { ...defaultCustom(theme), ...prefs.custom?.[theme.id] }
    if (!c.spacing && c.margin === OLD_MARGIN) c.margin = MARGIN
    return c
}

/** The font a book with these letters gets: the chosen one, or if it can't write them, one that can. */
export const fontOf = (c, letters = 'latin') => {
    const able = fontsFor(letters)
    if (letters === 'arabic' && able.includes(c.arabic)) return c.arabic
    return able.includes(c.font) ? c.font : letters === 'arabic' ? 'naskh' : 'original'
}
/** Writes down which one the reader has chosen, but nothing if the book gets it anyway. */
export const chooseFont = (c, id, letters) => {
    if (letters === 'arabic') c.arabic = null
    if (fontOf(c, letters) !== id) c[letters === 'arabic' ? 'arabic' : 'font'] = id
}

/** Whether anything about this theme is the reader's own. The spacing counts only while it is switched on. */
export const isCustom = (prefs, theme) => {
    const c = customOf(prefs, theme), own = defaultCustom(theme)
    return Object.keys(own).some(k => c[k] !== own[k] && (c.spacing || !['line', 'char', 'word', 'margin'].includes(k)))
}

const fontBase = file => globalThis.RECTO_FONT_CDN
    ? `https://cdn.jsdelivr.net/npm/${file}` : new URL('../../fonts/', import.meta.url).href

const faceCache = new Map()
export const fontFaceCSS = id => {
    const f = FONTS[id]
    if (!f) return ''
    if (!faceCache.has(id)) faceCache.set(id, f.faces.map(([file, style, weight, range]) =>
        `@font-face{font-family:"${f.name}";font-style:${style};font-weight:${weight};font-display:swap;`
        + `src:url("${globalThis.RECTO_FONT_CDN ? fontBase(f.cdn + file) : fontBase() + file}") format("woff2");`
        + (range ? `unicode-range:${range};` : '') + '}').join('\n'))
    return faceCache.get(id)
}
/** The fonts a page has to know: its own, and Recto's for what the book leaves open. Arabic ones only for Arabic books. */
export const facesOf = s => [...new Set(['literata', s.font !== 'original' ? s.font : s.arabic ? 'naskh' : 'literata'])]
    .map(fontFaceCSS).join('')
export const fontStack = (id, letters) => id === 'original' ? `"Literata",${letters === 'arabic' ? '"Noto Naskh Arabic",' : ''}serif` : `"${FONTS[id].name}",${FONTS[id].generic}`

const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
export const mix = (a, b, t) => {
    const x = hex(a), y = hex(b)
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
export const luminance = c => {
    const [r, g, b] = hex(c).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    return .2126 * r + .7152 * g + .0722 * b
}
export const contrast = (a, b) => {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
    return (x + .05) / (y + .05)
}
/** The colour itself, or as little of another in it as it takes to be read on this ground. */
export const readable = (colour, ground, towards) => {
    let t = 0
    while (t < 1 && contrast(mix(colour, towards, t), ground) < 4.5) t += .02
    return mix(colour, towards, Math.min(1, t))
}
export const rgb01 = c => hex(c).map(v => v / 255)

/** Every highlight on this page: { ground, ink }, ink only where the words need a colour of their own on it. */
const marksOf = (id, look, fg, dark) => {
    const words = (ground, own) => {
        const c = readable(own ?? fg, ground, dark ? '#ffffff' : '#000000')
        return { ground, ink: c === fg ? null : c }
    }
    const marks = Object.fromEntries(HUES.map((hue, i) => [hue, words(GROUNDS[id][look][i], WORDS[id]?.[look][i])]))
    return { ...marks, found: words(FOUND[dark ? 'dark' : 'light']) }
}

/** The grey for glass (.chrome .glass in app.css): that is lighter than the page, and a highlight may shine through it. */
export const glassGrounds = (bg, marks, dark) => [bg, ...Object.values(marks).map(m => m.ground)]
    .map(under => mix(mix(bg, '#ffffff', dark ? .2 : .42), under, .2))
const onGlass = (grey, grounds, dark) => grounds.reduce((c, ground) => readable(c, ground, dark ? '#ffffff' : '#000000'), grey)

/** Turns the saved preferences into the concrete style of a page, for a book with these letters. */
export const resolveStyle = (prefs, systemDark, letters = 'latin') => {
    const theme = themeById(prefs.theme)
    const night = prefs.appearance === 'dark' || (prefs.appearance === 'auto' && systemDark)
    const [bg, fg] = night ? theme.dark : theme.light
    const custom = customOf(prefs, theme)
    const fs = Math.round(BASE_SIZE * SIZES[prefs.size] * 4) / 4
    const dark = luminance(bg) < .2
    const muted = readable(mix(bg, fg, dark ? .5 : .46), bg, fg), marks = marksOf(theme.id, night ? 'dark' : 'light', fg, dark)
    return {
        theme: theme.id, bg, fg, dark, night, fs,
        muted,
        low: readable('#ff3b30', bg, fg), // the battery in the margin, when it is
        soft: onGlass(muted, glassGrounds(bg, marks, dark), dark),
        link: readable(dark ? '#7fb4ff' : theme.id === 'calm' ? '#8a4b12' : '#1f5fbf', bg, fg),
        marks,
        keepColors: theme.id === 'original' && !dark,
        font: fontOf(custom, letters), arabic: letters === 'arabic', bold: custom.bold,
        line: custom.spacing ? custom.line : null,
        char: custom.spacing ? custom.char : 0,
        word: custom.spacing ? custom.word : 0,
        margin: custom.spacing ? custom.margin : MARGIN,
        justify: custom.justify, columns: custom.columns, columnsLow: custom.columnsLow,
        hyphenate: prefs.hyphenate !== false,
    }
}

// Placed before the book's stylesheets: sensible defaults the book may override.
export const PRE = `@namespace epub "http://www.idpf.org/2007/ops";
html{color:var(--ink);font-family:var(--rff,serif);font-size:var(--rfs);line-height:1.5;font-kerning:normal;
 overflow-wrap:break-word;hyphenate-limit-chars:6 3 2}
body{margin:0}
p{orphans:2;widows:2}
h1,h2,h3,h4,h5,h6{line-height:1.25;hyphens:none;text-wrap:balance;break-after:avoid;break-inside:avoid}
figure{margin:1em 0;break-inside:avoid}
a:any-link{color:var(--link);text-decoration:none}
img[height]{height:auto}
pre,code,kbd,samp{font-size:.86em}
aside[epub|type~="footnote"],aside[epub\\:type~="footnote"]{display:none}
`

const TEXT = 'p,li,dd,dt,blockquote,div,section,article,td,th,figcaption'

// Placed after everything: pagination plus whatever the reader asked for.
export const post = (m, s, flow) => {
    const paged = flow === 'paged'
    const css = [`html{--dark:${s.dark ? 1 : 0};color-scheme:${s.dark ? 'dark' : 'light'}!important;
box-sizing:border-box!important;margin:0!important;border:0!important;position:static!important;float:none!important;
width:${m.W}px!important;min-width:0!important;max-width:none!important;min-height:0!important;max-height:none!important;
background:transparent!important;writing-mode:horizontal-tb!important;transform:none!important;overflow:visible!important;
-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none;
${paged ? `height:${m.ph}px!important;padding:0 ${m.mx}px!important;columns:auto!important;column-width:${m.colW}px!important;
column-gap:${m.gap}px!important;column-fill:auto!important;column-rule:none!important`
        : `height:auto!important;padding:${m.scrollPad}px ${m.mx}px!important;columns:auto!important`}}
body{display:block!important;margin:0!important;padding:0!important;border:0!important;width:auto!important;min-width:0!important;
max-width:none!important;height:auto!important;min-height:0!important;max-height:none!important;position:static!important;
float:none!important;columns:auto!important;overflow:visible!important;transform:none!important;background:transparent!important;
writing-mode:horizontal-tb!important}
img,svg,video,canvas{max-width:100%!important;max-height:${m.ph}px!important;object-fit:contain;break-inside:avoid;box-sizing:border-box!important}
math{max-width:100%}
pre{white-space:pre-wrap!important;overflow-wrap:anywhere}
table{max-width:100%}
html[data-vertical] body *{writing-mode:horizontal-tb!important;margin-left:0!important;margin-right:0!important;
padding-left:0!important;padding-right:0!important;max-height:none!important}
[data-ta=s]{text-align:justify}
[data-ta]{hyphens:${s.hyphenate ? 'auto' : 'manual'}}`]
    if (paged) css.push(`html[data-plate] body{height:${m.ph}px!important}
html[data-plate] body :is(:has(img,svg,video),img,svg:not(svg *),video){display:block!important;position:static!important;
float:none!important;width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;
max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;
break-before:auto!important;break-after:auto!important;transform:none!important}
html[data-plate] body :not(:has(img,svg,video),img,svg,svg *,video){display:none!important}
html[data-plate=small] img{object-fit:scale-down}`)
    if (s.justify != null)
        css.push(`[data-ta]{text-align:${s.justify ? 'justify' : 'start'}!important}`)
    if (s.font !== 'original') css.push(
        `html,body,body *:not(pre,code,kbd,samp,tt,var,pre *,code *,math,math *,svg *){font-family:${fontStack(s.font)}!important}`)
    if (s.bold) css.push(`body,${TEXT},span,a,em,i{font-weight:600!important}
b,strong,h1,h2,h3,h4,h5,h6,:is(b,strong,h1,h2,h3,h4,h5,h6) *{font-weight:800!important}`)
    if (s.line) css.push(`html,body,${TEXT}{line-height:${s.line}!important}`)
    if (s.char) css.push(`body,body *{letter-spacing:${s.char / 100}em!important}`)
    if (s.word) css.push(`body,body *{word-spacing:${s.word / 100}em!important}`)
    if (!s.keepColors) css.push(`html{color:var(--ink)!important}
body,body *:not(img,svg,svg *,video,canvas,math *){color:inherit!important;background-color:transparent!important;
border-color:color-mix(in srgb,currentColor 38%,transparent)!important;box-shadow:none!important;text-shadow:none!important}
a:any-link,a:any-link *{color:var(--link)!important}
svg:not(:has(image)){fill:currentColor}
[data-invert]{filter:invert(1) hue-rotate(180deg)}`)
    for (const [id, { ink }] of Object.entries(s.marks)) if (ink) css.push(`::highlight(${id}){color:${ink}}`)
    return css.join('\n')
}
