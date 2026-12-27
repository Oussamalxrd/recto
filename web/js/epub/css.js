// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Adapts a book's own stylesheet to a paginated, zoomable page.
//  - viewport units and media queries are evaluated against the page, not the
//    very wide document that CSS columns produce
//  - page-break-* becomes column-break-*
//  - absolute font sizes follow the reader's text-size setting

const KEYWORDS = {
    'xx-small': .5625, 'x-small': .625, small: .8125, medium: 1,
    large: 1.125, 'x-large': 1.5, 'xx-large': 2, 'xxx-large': 3,
}
const ABS = /(?<![\w#.-])(\d*\.?\d+)(px|pt|pc|in|cm|mm|q)\b/gi

const scaleLengths = value => value.replace(ABS, (m, n) =>
    parseFloat(n) === 0 ? '0' : `calc(${m} * var(--rz, 1))`)

const scaleFontSize = value => {
    const k = value.trim().toLowerCase().replace(/\s*!important$/, '')
    return k in KEYWORDS ? value.toLowerCase().replace(k, `calc(${KEYWORDS[k]}rem)`) : scaleLengths(value)
}

const common = css => css
    .replace(/(?<=[{\s;])-epub-/gi, '')
    .replace(/(?<![\w#.-])(\d*\.?\d+)([sld]?v(?:w|h|i|b|min|max))\b/gi, (_, n, u) =>
        `calc(${n} * var(--${/h|b|max/i.test(u.replace(/^[sld]/i, '')) ? 'rvh' : 'rvw'}, 1px))`)
    .replace(/(?<![\w-])page-break-(after|before|inside)\s*:/gi, (_, x) => `break-${x}:`)
    .replace(/(?<![\w-])break-(after|before|inside)\s*:\s*(always|(?:avoid-)?page|left|right|recto|verso|avoid)\b/gi,
        (_, x, y) => `break-${x}: ${/^avoid/i.test(y) ? (x === 'inside' ? 'avoid' : 'avoid-column') : 'column'}`)
    .replace(/((?:^|[{;\s])font-size\s*:\s*)([^;}]+)/gi, (_, p, v) => p + scaleFontSize(v))
    .replace(/((?:^|[{;\s])line-height\s*:\s*)([^;}]+)/gi, (_, p, v) => p + scaleLengths(v))
    .replace(/((?:^|[{;\s])font\s*:\s*)([^;}]+)/gi, (_, p, v) => p + scaleLengths(v))

export const adaptInline = css => common(css)

export const adaptCSS = css => {
    css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--|-->/g, '')
    css = common(css)
    // a root font size given in % is relative to the reader's text size
    css = css.replace(/((?:^|[}\s,])(?:html|:root)\s*\{)([^}]*)\}/gi, (_, sel, body) =>
        sel + body.replace(/font-size\s*:\s*(\d*\.?\d+)(%|em|rem)/gi, (_, n, u) =>
            `font-size: calc(var(--rfs, 16px) * ${u === '%' ? n / 100 : n})`) + '}')
    return /@media/i.test(css) ? flattenMedia(css) : css
}

// Unwrap @media blocks that match the real screen and drop the others.
const flattenMedia = css => {
    const re = /@media\s*([^{]+)\{/gi
    let out = '', last = 0, m
    while ((m = re.exec(css))) {
        let depth = 1, i = re.lastIndex
        for (; i < css.length && depth; i++)
            if (css[i] === '{') depth++
            else if (css[i] === '}') depth--
        const body = css.slice(re.lastIndex, depth ? i : i - 1)
        const query = m[1].trim()
        out += css.slice(last, m.index)
        // the page's own theme decides what counts as dark, not the device
        const scheme = query.match(/prefers-color-scheme\s*:\s*(dark|light)/i)?.[1].toLowerCase()
        if (scheme) out += `@container style(--dark: ${scheme === 'dark' ? 1 : 0}) {${flattenMedia(body)}}`
        else if (matches(query)) out += flattenMedia(body)
        last = re.lastIndex = i
    }
    return out + css.slice(last)
}

const matches = query => {
    // Kindle-only and print-only rules never apply here
    if (/amzn-|print/i.test(query) && !/not\s+(amzn-|print)/i.test(query)) return false
    try { return matchMedia(query).matches } catch { return false }
}
