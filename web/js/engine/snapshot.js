// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Turns any page of a laid-out chapter into a bitmap for the page-turn effects.
//
// 1. Where the engine supports HTML-in-canvas (Chromium 157+), a twin of the
//    chapter lives inside a hidden <canvas content="drawable"> and is painted
//    by the browser itself, so the bitmap is identical to the live page.
// 2. Everywhere else, and until the twin is ready, a small text painter redraws
//    the page from the live layout's own line boxes.
import { settle } from './section.js'
import { NOTE } from './marks.js'

export class Snapshots {
    #twins = new Map()
    #listeners = []

    constructor() {
        const c = this.canvas = document.createElement('canvas')
        c.className = 'snap'
        c.setAttribute('content', 'drawable')
        c.setAttribute('aria-hidden', 'true')
        c.inert = true
        document.body.append(c)
        this.ctx = c.getContext('2d')
        this.native = c.content === 'drawable' && 'drawElementImage' in this.ctx && 'requestPaint' in c
            && !globalThis.Native?.simple?.()
        // Leave the paint phase before anything touches the DOM again: adding a
        // frame to the canvas from inside it crashes Chromium 159.
        if (this.native) c.addEventListener('paint', () => {
            const done = this.#listeners.splice(0)
            if (done.length) setTimeout(() => { for (const f of done) f() })
        })
    }

    resize(m, dpr) {
        const w = Math.round(m.W * dpr), h = Math.round(m.H * dpr)
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w
            this.canvas.height = h
        }
        this.canvas.style.width = m.W + 'px'
        this.canvas.style.height = m.H + 'px'
        this.m = m
        this.dpr = dpr
    }

    #painted() {
        return new Promise(resolve => {
            this.#listeners.push(resolve)
            this.canvas.requestPaint()
            setTimeout(resolve, 400)
        })
    }

    /** Builds (or refreshes) the twin of a chapter; safe to call repeatedly. */
    async prepare(view) {
        // a chapter of several hundred pages is not worth laying out twice
        if (!this.native || !view.ready || view.dead || view.length > 400000) return
        let twin = this.#twins.get(view)
        if (twin?.ready || twin?.busy) return twin.busy
        twin ??= {}
        this.#twins.set(view, twin)
        twin.busy = (async () => {
            const copy = view.clone(this.canvas)
            Object.assign(twin, copy)
            await settle(copy.doc)
            await this.#painted()
            twin.busy = null
            twin.ready = !twin.dead
        })().catch(() => { twin.busy = null })
        return twin.busy
    }

    /** Copies the highlight layer to the twin. */
    async refreshMarks(view) {
        const twin = this.#twins.get(view)
        if (!twin?.wrap) return
        twin.ready = false
        for (const k of ['hl', 'pins']) twin[k].replaceChildren(...[...view[k].childNodes].map(n => n.cloneNode(true)))
        twin.colour()
        await this.#painted()
        twin.ready = !twin.dead
    }

    has(view) { return !!this.#twins.get(view)?.ready }

    drop(view) {
        const twin = this.#twins.get(view)
        if (!twin) return
        twin.dead = true
        twin.ready = false
        twin.wrap?.remove()
        this.#twins.delete(view)
    }

    dropAll() { for (const view of [...this.#twins.keys()]) this.drop(view) }

    /** Draws page k of a chapter over a paper-coloured ground. */
    draw(view, k, paper, decorate) {
        const { ctx, canvas, m, dpr } = this
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1
        ctx.fillStyle = paper
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        const twin = this.#twins.get(view)
        let exact = false
        if (twin?.ready) try {
            ctx.drawElementImage(twin.wrap, view.pageX(k), 0, m.W, m.H, 0, 0, canvas.width, canvas.height)
            exact = true
        } catch { twin.ready = false }
        if (!exact) {
            // painted on a canvas owned by the chapter, where its fonts live
            const c = view.canvas ??= view.doc.createElement('canvas')
            c.width = canvas.width
            c.height = canvas.height
            const x = c.getContext('2d')
            x.setTransform(dpr, 0, 0, dpr, 0, 0)
            paintPage(x, view, k, m)
            ctx.drawImage(c, 0, 0)
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        decorate?.(ctx)
        return canvas
    }
}

/* ----------------------------- text painter ---------------------------- */

const CJK = '\\u2e80-\\u9fff\\uac00-\\ud7af\\uf900-\\ufaff\\uff00-\\uffef'
const WORDS = new RegExp(`[${CJK}]|[^\\s${CJK}]+`, 'g')

const svgCache = new WeakMap()
const svgImage = (svg, w, h) => {
    let img = svgCache.get(svg)
    if (!img) {
        const copy = svg.cloneNode(true)
        copy.setAttribute('width', w)
        copy.setAttribute('height', h)
        copy.style.color = getComputedStyle(svg).color
        img = new Image()
        img.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(copy))
        svgCache.set(svg, img)
    }
    return img.complete && img.naturalWidth ? img : null
}

const visible = c => c && c !== 'transparent' && !/^rgba\(.*, 0\)$/.test(c)

export const paintPage = (ctx, view, k, m) => {
    const { doc } = view
    if (!doc || view.fixed) return paintFixed(ctx, view, m)
    const win = doc.defaultView
    const x0 = view.pageX(k), x1 = x0 + m.W, top = m.top
    const dpr = ctx.getTransform().a
    const snap = v => Math.round(v * dpr) / dpr
    ctx.save()
    if ('lang' in ctx) ctx.lang = doc.documentElement.lang || 'inherit'
    ctx.beginPath()
    ctx.rect(0, 0, m.W, m.H)
    ctx.clip()

    for (const el of view.hl.children) {
        const x = parseFloat(el.style.left) - x0, w = parseFloat(el.style.width)
        if (x + w < 0 || x > m.W) continue
        const look = win.parent.getComputedStyle(el)
        ctx.fillStyle = look.backgroundColor
        ctx.beginPath()
        ctx[ctx.roundRect ? 'roundRect' : 'rect'](x, parseFloat(el.style.top), w, parseFloat(el.style.height), parseFloat(look.borderTopLeftRadius) || 0)
        ctx.fill()
    }

    const boxesOf = el => [...el.getClientRects()].filter(b => b.right > x0 && b.left < x1 && b.width && b.height)

    // boxes, rules and pictures
    for (const el of doc.body.querySelectorAll('img,svg,hr,video,canvas,table,th,td,blockquote,div,section,aside,figure,pre,p,span,code,h1,h2,h3')) {
        const cs = win.getComputedStyle(el)
        const media = /^(img|svg|video|canvas)$/.test(el.localName)
        const bg = visible(cs.backgroundColor)
        const border = ['Top', 'Right', 'Bottom', 'Left'].some(s => parseFloat(cs[`border${s}Width`]) > 0
            && cs[`border${s}Style`] !== 'none')
        if (!media && !bg && !border) continue
        if (cs.visibility === 'hidden') continue
        for (const b of boxesOf(el)) {
            const x = b.left - x0, y = b.top + top
            if (bg) { ctx.fillStyle = cs.backgroundColor; ctx.fillRect(x, y, b.width, b.height) }
            if (border) {
                const side = (s, X, Y, W, H) => {
                    const w = parseFloat(cs[`border${s}Width`])
                    if (!w || cs[`border${s}Style`] === 'none') return
                    ctx.fillStyle = cs[`border${s}Color`]
                    ctx.fillRect(X, Y, W ?? w, H ?? w)
                }
                const bw = parseFloat(cs.borderRightWidth), bh = parseFloat(cs.borderBottomWidth)
                side('Top', x, y, b.width, undefined)
                side('Bottom', x, y + b.height - bh, b.width, undefined)
                side('Left', x, y, undefined, b.height)
                side('Right', x + b.width - bw, y, undefined, b.height)
            }
            if (!media) continue
            const src = el.localName === 'svg' && !(el instanceof Image) ? svgImage(el, b.width, b.height) : el
            const nw = src?.naturalWidth ?? src?.videoWidth ?? src?.width
            const nh = src?.naturalHeight ?? src?.videoHeight ?? src?.height
            if (!src || !nw || !nh) continue
            const s = Math.min(b.width / nw, b.height / nh)
            if (cs.filter !== 'none') ctx.filter = cs.filter
            try { ctx.drawImage(src, x + (b.width - nw * s) / 2, y + (b.height - nh * s) / 2, nw * s, nh * s) } catch { /* skip */ }
            ctx.filter = 'none'
        }
    }

    // text, word by word, exactly where the layout put it
    const { nodes, starts } = view.text
    const from = view.locate(view.startOfPage(k))?.at ?? 0
    const endOffset = k + 1 >= view.pages ? view.length : view.startOfPage(k + 1)
    const to = view.locate(endOffset)?.at ?? nodes.length - 1
    const styles = new Map()
    const r = doc.createRange()
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    for (let j = from; j <= to && j < nodes.length; j++) {
        const node = nodes[j], el = node.parentElement
        if (!el || !/\S/.test(node.data)) continue
        let st = styles.get(el)
        if (!st) {
            const cs = win.getComputedStyle(el)
            let deco = '', p = el
            while (p && p !== doc.body) {
                const d = p === el ? cs : win.getComputedStyle(p)
                if (d.textDecorationLine !== 'none') deco += d.textDecorationLine
                if (/block|list-item|cell/.test(d.display)) break
                p = p.parentElement
            }
            const font = `${cs.fontStyle} ${cs.fontVariantCaps === 'small-caps' ? 'small-caps' : 'normal'} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
            ctx.font = font
            const mt = ctx.measureText('x')
            st = {
                font, deco, color: cs.color, hidden: cs.visibility === 'hidden' || cs.display === 'none',
                caps: cs.textTransform, letter: cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing,
                ascent: Math.round(mt.fontBoundingBoxAscent * dpr) / dpr, size: parseFloat(cs.fontSize),
                rtl: cs.direction === 'rtl', hyphens: cs.hyphens,
            }
            styles.set(el, st)
        }
        if (st.hidden) continue
        ctx.font = st.font
        ctx.fillStyle = st.color
        ctx.letterSpacing = st.letter
        ctx.direction = st.rtl ? 'rtl' : 'ltr'
        let colour = st.color
        const put = (text, b) => {
            if (!b || b.right <= x0 || b.left >= x1 || !b.width) return
            if (st.caps === 'uppercase') text = text.toUpperCase()
            else if (st.caps === 'lowercase') text = text.toLowerCase()
            else if (st.caps === 'capitalize') text = text.replace(/\p{L}/u, c => c.toUpperCase())
            const x = b.left - x0, y = snap(b.top + top + st.ascent)
            ctx.fillStyle = colour
            ctx.fillText(text, x, y)
            if (st.deco) {
                const h = Math.max(1, st.size / 15)
                if (st.deco.includes('underline')) ctx.fillRect(x, y + st.size * .11, b.width, h)
                if (st.deco.includes('line-through')) ctx.fillRect(x, y - st.size * .28, b.width, h)
            }
        }
        const word = w => {
            r.setStart(node, w.index)
            r.setEnd(node, w.index + w[0].length)
            const boxes = r.getClientRects()
            if (boxes.length <= 1) return put(w[0], boxes[0])
            // the word is broken over two lines: find where
            let run = '', box = null
            const flush = last => {
                if (!run) return
                const hy = !last && st.hyphens !== 'none' && /\p{L}$/u.test(run) ? '‐' : ''
                put(run.replace(/\u00ad/g, '') + (hy && ctx.measureText('‐').width ? hy : ''), box)
            }
            for (let c = 0; c < w[0].length; c++) {
                r.setStart(node, w.index + c)
                r.setEnd(node, w.index + c + 1)
                // a character that starts a line also reports the end of the last one
                const b = [...r.getClientRects()].filter(q => q.width).pop()
                if (!b) { run += w[0][c]; continue }
                if (box && Math.abs(b.top - box.top) > 2) {
                    flush(false)
                    run = ''
                    box = null
                }
                run += w[0][c]
                box = box ? { left: Math.min(box.left, b.left), right: Math.max(box.right, b.right), top: box.top, width: 1 }
                    : { left: b.left, right: b.right, top: b.top, width: b.width || 1 }
                box.width = box.right - box.left
            }
            flush(true)
        }
        const start = starts[j], inks = (view.coloured ?? []).filter(p => p.a < start + node.data.length && p.b > start)
        for (const w of node.data.matchAll(WORDS)) {
            const a = start + w.index, b = a + w[0].length, on = inks.filter(p => p.a < b && p.b > a)
            colour = on.findLast(p => p.a <= a && p.b >= b)?.ink ?? st.color
            word(w)
            if (colour !== st.color) continue
            // a highlight that begins or ends within the word: the same word once more, only there
            for (const p of on) {
                ctx.save()
                ctx.beginPath()
                for (const q of view.rects(Math.max(a, p.a), Math.min(b, p.b))) ctx.rect(q.x - x0, q.y, q.w, q.h)
                ctx.clip()
                colour = p.ink
                word(w)
                ctx.restore()
            }
        }
    }

    // list markers
    ctx.letterSpacing = '0px'
    for (const li of doc.body.querySelectorAll('li')) {
        const cs = win.getComputedStyle(li)
        if (cs.listStyleType === 'none' || cs.display !== 'list-item') continue
        const b = li.getClientRects()[0]
        if (!b || b.left >= x1 || b.right <= x0) continue
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
        ctx.fillStyle = cs.color
        const size = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight) || size * 1.4
        const y = b.top + top + lh / 2 + size * .34
        if (/decimal/.test(cs.listStyleType)) {
            const n = li.value || [...li.parentElement.children].filter(x => x.localName === 'li').indexOf(li) + 1
            ctx.textAlign = 'right'
            ctx.fillText(n + '.', b.left - x0 - size * .35, y)
            ctx.textAlign = 'left'
        } else {
            ctx.beginPath()
            ctx.arc(b.left - x0 - size * .62, y - size * .3, size * .17, 0, 7)
            ctx.fill()
        }
    }
    // the signs of notes, above the words
    ctx.lineWidth = 1.5
    ctx.lineCap = 'round'
    ctx.strokeStyle = NOTE.light
    for (const el of view.pins.children) {
        const x = parseFloat(el.style.left) - x0, y = parseFloat(el.style.top), c = NOTE.size / 2
        if (x + NOTE.size < 0 || x > m.W) continue
        ctx.save()
        ctx.translate(x, y)
        ctx.fillStyle = NOTE.disc
        ctx.beginPath()
        ctx.arc(c, c, c, 0, 7)
        ctx.fill()
        ctx.beginPath()
        ctx.arc(c, c, NOTE.ring, 0, 7)
        ctx.stroke()
        ctx.stroke(new Path2D(NOTE.lines))
        ctx.restore()
    }
    ctx.restore()
}

const paintFixed = (ctx, view, m) => {
    // fixed-layout pages are usually a single picture: draw what we can
    const { doc } = view
    if (!doc) return
    const k = Math.min(m.W / view.vw, m.H / view.vh)
    const ox = (m.W - view.vw * k) / 2, oy = (m.H - view.vh * k) / 2
    ctx.fillStyle = '#fff'
    ctx.fillRect(ox, oy, view.vw * k, view.vh * k)
    for (const img of doc.images) {
        const b = img.getBoundingClientRect()
        try { ctx.drawImage(img, ox + b.left * k, oy + b.top * k, b.width * k, b.height * k) } catch { /* skip */ }
    }
    const svg = doc.querySelector('body > svg')
    if (svg) {
        const img = svgImage(svg, view.vw, view.vh)
        if (img) ctx.drawImage(img, ox, oy, view.vw * k, view.vh * k)
    }
}
