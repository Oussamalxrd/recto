// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// One chapter file laid out in its own sandboxed frame, either as CSS columns
// (one column = one page) or as a continuous scroll.
import { PRE, post, facesOf, fontStack } from './style.js'

const SKELETON = '<!DOCTYPE html><html><head></head><body></body></html>'
const DAMAGED = '<p style="margin:9em 0;text-align:center">This chapter can’t be shown because the file is damaged.</p>'
const XHTML = 'http://www.w3.org/1999/xhtml'
const sleep = ms => new Promise(r => setTimeout(r, ms))

export const makeFrame = parent => {
    const f = document.createElement('iframe')
    f.setAttribute('sandbox', 'allow-same-origin') // book scripts never run
    f.setAttribute('scrolling', 'no')
    f.setAttribute('aria-label', 'Page')
    f.tabIndex = -1
    parent.append(f)
    const d = f.contentDocument
    d.open()
    d.write(SKELETON)
    d.close()
    return f
}

export const settle = async (doc, ms = 3000) => {
    const waits = [...doc.images].filter(i => !i.complete).map(i => new Promise(r => {
        i.addEventListener('load', r, { once: true })
        i.addEventListener('error', r, { once: true })
    }))
    void doc.body?.offsetWidth // kicks off the font loads
    waits.push(doc.fonts.ready)
    await Promise.race([Promise.all(waits), sleep(ms)])
}

const SKIP = new Set(['script', 'style', 'template', 'title', 'object'])

/** All text nodes of a chapter with their running offsets. */
export const indexText = root => {
    const nodes = [], starts = []
    let n = 0
    if (!root) return { nodes, starts, length: 0 }
    const walker = root.ownerDocument.createTreeWalker(root,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
            acceptNode: node => node.nodeType === 3 ? NodeFilter.FILTER_ACCEPT
                : SKIP.has(node.localName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP,
        })
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
        nodes.push(t)
        starts.push(n)
        n += t.data.length
    }
    return { nodes, starts, length: n }
}

const locate = ({ nodes, starts }, offset) => {
    if (!nodes.length) return null
    let lo = 0, hi = nodes.length - 1
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (starts[mid] <= offset) lo = mid
        else hi = mid - 1
    }
    return { node: nodes[lo], i: Math.min(offset - starts[lo], nodes[lo].data.length), at: lo }
}

/** Gives passages the colour the style sheet has for their id. The document stays as it is. False where the browser can't. */
export const colourText = (doc, text, passages) => {
    const { CSS: css, Highlight } = doc.defaultView
    if (!css?.highlights || !Highlight) return false
    css.highlights.clear()
    const sets = new Map()
    for (const { id, a, b } of passages) {
        const from = locate(text, a), to = locate(text, b)
        if (!from || !to) continue
        const r = doc.createRange()
        r.setStart(from.node, from.i)
        r.setEnd(to.node, to.i)
        if (!sets.has(id)) sets.set(id, new Highlight())
        sets.get(id).add(r)
    }
    for (const [id, set] of sets) {
        set.priority = id === 'found' ? 1 : 0
        css.highlights.set(id, set)
    }
    return true
}

const BLOCK = /^(block|list-item|table-cell|table-caption|flex|grid|flow-root)$/

export class SectionView {
    pages = 1
    left = 0
    rtl = false
    ready = false
    #text = null

    constructor(book, index, { measure = false } = {}) {
        this.book = book
        this.index = index
        this.measureOnly = measure
        this.fixed = book.sections[index].fixed
        this.el = document.createElement('div')
        this.el.className = 'sec'
        this.hl = document.createElement('div')
        this.hl.className = 'hl'
        this.pins = document.createElement('div') // above the words
        this.pins.className = 'hl'
        this.el.append(this.hl)
    }

    get doc() { return this.frame?.contentDocument }

    async load(parent, m, style, flow = 'paged') {
        const src = await this.book.sectionDocument(this.index, { measure: this.measureOnly })
            .catch(e => { console.warn(e); return new DOMParser().parseFromString(DAMAGED, 'text/html') })
        if (this.dead) return this
        parent.append(this.el)
        this.frame = makeFrame(this.el)
        this.el.append(this.pins)
        const { doc } = this
        const root = doc.importNode(src.documentElement, true)
        let head = root.querySelector(':scope > head')
        if (!head) root.prepend(head = doc.createElementNS(XHTML, 'head'))
        if (!root.querySelector(':scope > body')) {
            const body = doc.createElementNS(XHTML, 'body')
            body.append(...[...root.childNodes].filter(n => n !== head))
            root.append(body)
        }
        if (!root.lang && !root.getAttributeNS('http://www.w3.org/XML/1998/namespace', 'lang'))
            root.lang = this.book.metadata.language || 'en'
        const pre = doc.createElement('style'), after = doc.createElement('style')
        const faces = doc.createElement('style')
        pre.textContent = PRE
        head.prepend(faces, pre)
        root.append(after) // last in the document, so it wins ties
        this.faces = faces
        this.after = after
        doc.replaceChild(root, doc.documentElement)
        if (this.fixed) this.#readViewport()
        else this.#classify()
        await this.apply(m, style, flow)
        this.ready = !this.dead
        return this
    }

    /** (Re)applies metrics and style, waits for fonts and images, counts pages. */
    async apply(m, style, flow = 'paged') {
        if (this.dead) return
        this.m = m
        this.style = style
        this.flow = flow
        this.#write(this.doc, this.faces, this.after)
        if (style.dark && !this.measureOnly && !this.fixed) await this.#invertLineArt()
        if (this.dead) return
        await settle(this.doc)
        if (!this.dead) this.layout()
    }

    #write(doc, faces, after) {
        const { m, style: s, flow } = this
        const root = doc.documentElement
        const set = (k, v) => root.style.setProperty(k, v)
        this.frame.style.colorScheme = s.dark ? 'dark' : 'light'
        if (this.fixed) {
            after.textContent = 'html,body{margin:0!important;overflow:hidden!important}'
            return
        }
        const css = facesOf(s)
        if (faces.textContent !== css) faces.textContent = css
        set('--ink', s.fg)
        set('--link', s.link)
        set('--rff', fontStack('original', s.arabic && 'arabic'))
        set('--rfs', s.fs + 'px')
        set('--rz', s.fs / 16)
        set('--rvw', m.W / 100 + 'px')
        set('--rvh', m.ph / 100 + 'px')
        after.textContent = post(m, s, flow)
    }

    // Which paragraphs did the publisher leave unaligned? Those get justified.
    #classify() {
        const { doc } = this
        const { body } = doc
        const win = doc.defaultView
        const pics = body.querySelectorAll('img,svg,video')
        if (pics.length === 1 && !body.textContent.trim()) doc.documentElement.dataset.plate = ''
        if (/^(vertical|sideways)/.test(win.getComputedStyle(body).writingMode)) doc.documentElement.dataset.vertical = ''
        this.rtl = win.getComputedStyle(body).direction === 'rtl'
        if (this.rtl) doc.documentElement.style.setProperty('direction', 'rtl', 'important')
        for (const el of body.querySelectorAll('p,li,dd,blockquote,div')) {
            let direct = el.localName === 'p'
            for (let c = el.firstChild; c && !direct; c = c.nextSibling)
                direct = c.nodeType === 3 && /\S/.test(c.data)
            if (!direct || el.closest('pre,table,figcaption,h1,h2,h3,h4,h5,h6,nav')) continue
            const ta = win.getComputedStyle(el).textAlign
            if (ta === 'start' || ta === '-webkit-auto') el.dataset.ta = 's'
            else if (ta === 'justify') el.dataset.ta = 'j'
            else if (ta === (this.rtl ? 'right' : 'left')) el.dataset.ta = 'l'
        }
    }

    // Black line art on a transparent ground would vanish on a dark page.
    async #invertLineArt() {
        if (this.inverted) return
        this.inverted = true
        const imgs = [...this.doc.images].slice(0, 40)
        await Promise.race([sleep(1200), Promise.all(imgs.map(async img => {
            try {
                if (!img.complete) await img.decode()
                const c = document.createElement('canvas')
                c.width = c.height = 24
                const x = c.getContext('2d', { willReadFrequently: true })
                x.drawImage(img, 0, 0, 24, 24)
                const d = x.getImageData(0, 0, 24, 24).data
                let clear = 0, lum = 0, seen = 0
                for (let i = 0; i < d.length; i += 4) {
                    if (d[i + 3] < 24) clear++
                    else if (d[i + 3] > 40) {
                        seen++
                        lum += (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255
                    }
                }
                if (clear > 576 * .3 && seen && lum / seen < .4) img.dataset.invert = ''
            } catch { /* leave the picture alone */ }
        }))])
    }

    #readViewport() {
        const { doc } = this
        const vp = doc.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? ''
        const get = k => parseFloat(vp.match(new RegExp(`${k}\\s*=\\s*([\\d.]+)`))?.[1])
        const svg = doc.querySelector('svg[viewBox]')
        const box = svg?.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number)
        const img = doc.images[0]
        this.vw = get('width') || box?.[2] || img?.naturalWidth || 1000
        this.vh = get('height') || box?.[3] || img?.naturalHeight || 1400
    }

    // A chapter that is nothing but one picture gives it the whole page; only
    // small ornaments keep their own size.
    #plate() {
        const root = this.doc.documentElement
        if (root.dataset.plate == null) return
        const pic = this.doc.body.querySelector('img,svg,video')
        const { colW, ph } = this.m
        const { naturalWidth: w, naturalHeight: h } = pic
        if (pic.localName === 'svg' && !pic.hasAttribute('viewBox')) {
            const [a, b] = ['width', 'height'].map(k => parseFloat(pic.getAttribute(k)))
            if (a && b) pic.setAttribute('viewBox', `0 0 ${a} ${b}`)
        }
        root.dataset.plate = w && pic.dataset.svg == null && w < colW * .45 && h < ph * .45 ? 'small' : 'full'
    }

    layout() {
        const { doc, m, frame } = this
        this.#starts = null
        if (!this.fixed) this.#plate()
        this.offsetTop = m.top
        if (this.fixed) {
            const k = this.scale = Math.min(m.W / this.vw, m.H / this.vh)
            this.pages = 1
            this.fx = (m.W - this.vw * k) / 2
            this.fy = (m.H - this.vh * k) / 2
            Object.assign(frame.style, {
                width: this.vw + 'px', height: this.vh + 'px', top: this.fy + 'px',
                left: this.fx + 'px', transform: `scale(${k})`,
            })
            this.el.style.width = m.W + 'px'
            this.el.style.height = m.H + 'px'
            return
        }
        Object.assign(frame.style, { left: 0, transform: '' })
        if (this.flow !== 'paged') {
            frame.style.width = m.W + 'px'
            frame.style.top = 0
            const h = Math.ceil(doc.documentElement.getBoundingClientRect().height)
            this.height = Math.max(h, 1)
            frame.style.height = this.el.style.height = this.height + 'px'
            this.el.style.width = m.W + 'px'
            this.pages = Math.max(1, Math.ceil(h / m.ph))
            this.offsetTop = 0
            return
        }
        frame.style.width = m.W + 'px'
        frame.style.height = m.ph + 'px'
        frame.style.top = m.top + 'px'
        // oversized tables are scaled down to the column instead of cut off
        for (const t of doc.querySelectorAll('table')) {
            t.style.zoom = ''
            const w = t.scrollWidth
            if (w > m.colW + 1) t.style.zoom = Math.max(.45, m.colW / w)
        }
        this.columns = Math.max(1, doc.body.getClientRects().length)
        this.pages = Math.ceil(this.columns / m.cols)
        const w = this.width
        frame.style.width = this.el.style.width = w + 'px'
        this.el.style.height = m.H + 'px'
    }

    // ---- geometry: pages, offsets, points ----

    get width() { return (this.pages - 1) * this.m.step + this.m.W }
    /** x of page k inside this section (right-to-left chapters run backwards). */
    pageX(k) { return (this.rtl ? this.pages - 1 - k : k) * this.m.step }
    pageAtX(x) {
        const k = Math.floor((x + .5) / this.m.step)
        return Math.min(this.pages - 1, Math.max(0, this.rtl ? this.pages - 1 - k : k))
    }

    get text() { return this.#text ??= indexText(this.doc.body) }
    get length() { return this.text.length }

    locate(offset) { return locate(this.text, offset) }

    /** Words in a colour of their own, as [{ id, a, b, ink }]; kept for the bitmaps of a page. */
    colour(passages) {
        if (!passages.length && !this.coloured?.length) return
        this.coloured = colourText(this.doc, this.text, passages) ? passages : []
    }

    offsetOf(node, i = 0) {
        const { nodes, starts } = this.text
        if (node?.nodeType === 3) {
            const at = nodes.indexOf(node)
            return at < 0 ? null : starts[at] + i
        }
        // element position: first text node at or after it
        const ref = node?.childNodes?.[i] ?? node
        const at = nodes.findIndex(n => ref === n || ref.contains?.(n)
            || (ref.compareDocumentPosition(n) & 4))
        return at < 0 ? this.length : starts[at]
    }

    #charRect(node, i) {
        const r = this.doc.createRange()
        const n = node.data.length
        for (let j = i; j < Math.min(n, i + 400); j++) {
            r.setStart(node, j)
            r.setEnd(node, j + 1)
            // the first letter after a line break also reports the previous line's end
            const boxes = [...r.getClientRects()].filter(b => b.width)
            if (boxes.length) return boxes[boxes.length - 1]
        }
        return null
    }

    #nodeEndPage(at) {
        const node = this.text.nodes[at]
        if (!/\S/.test(node.data)) return null
        const r = this.doc.createRange()
        r.selectNodeContents(node)
        const rects = r.getClientRects()
        return rects.length ? this.pageAtX(rects[rects.length - 1].left) : null
    }

    pageOfOffset(offset) {
        const at = this.locate(offset)
        if (!at || this.fixed) return 0
        const { nodes } = this.text
        for (let j = at.at, i = at.i; j < nodes.length; j++, i = 0) {
            if (!/\S/.test(nodes[j].data.slice(i))) continue
            const box = this.#charRect(nodes[j], i)
            if (box) return this.flow === 'paged' ? this.pageAtX(box.left)
                : Math.min(this.pages - 1, Math.floor(box.top / this.m.ph))
        }
        return this.pages - 1
    }

    yOfOffset(offset) {
        const at = this.locate(offset)
        if (!at) return 0
        const { nodes } = this.text
        for (let j = at.at, i = at.i; j < nodes.length; j++, i = 0) {
            const box = /\S/.test(nodes[j].data.slice(i)) && this.#charRect(nodes[j], i)
            if (box) return box.top
        }
        return this.height ?? 0
    }

    #starts = null
    /** Offset of the first character shown on page k. */
    startOfPage(k) {
        if (k <= 0 || this.fixed) return 0
        this.#starts ??= new Map()
        if (this.#starts.has(k)) return this.#starts.get(k)
        const { nodes, starts, length } = this.text
        let lo = 0, hi = nodes.length // first node that reaches page k
        while (lo < hi) {
            const mid = (lo + hi) >> 1
            let j = mid, p = null
            while (j < hi && (p = this.#nodeEndPage(j)) == null) j++
            if (p == null || p >= k) hi = mid
            else lo = j + 1
        }
        while (lo < nodes.length && this.#nodeEndPage(lo) == null) lo++
        let out = length
        if (lo < nodes.length) {
            const node = nodes[lo]
            let a = 0, b = node.data.length - 1
            while (a < b) {
                const mid = (a + b) >> 1
                const box = this.#charRect(node, mid)
                if (!box || this.pageAtX(box.left) >= k) b = mid
                else a = mid + 1
            }
            out = starts[lo] + a
        }
        this.#starts.set(k, out)
        return out
    }

    range(start, end) {
        const a = this.locate(start), b = this.locate(end)
        if (!a || !b) return null
        const r = this.doc.createRange()
        r.setStart(a.node, a.i)
        r.setEnd(b.node, b.i)
        return r
    }

    textBetween(start, end) {
        const { nodes, starts } = this.text
        const a = this.locate(start), b = this.locate(end)
        if (!a || !b) return ''
        let out = '', prev = null
        for (let j = a.at; j <= b.at; j++) {
            const block = this.blockOf(nodes[j])
            if (prev && block !== prev && !/\s$/.test(out)) out += '\n'
            prev = block
            out += nodes[j].data.slice(j === a.at ? a.i : 0, j === b.at ? b.i : undefined)
        }
        return out.replace(/[\u00ad\u2060]/g, '').replace(/[ \t\r\f]*\n\s*/g, '\n').replace(/[ \t]+/g, ' ').trim()
    }

    blockOf(node) {
        let el = node.nodeType === 3 ? node.parentElement : node
        const win = this.doc.defaultView
        while (el && el !== this.doc.body && !BLOCK.test(win.getComputedStyle(el).display))
            el = el.parentElement
        return el
    }

    /** Line boxes of a text range, merged per line: [{ x, y, w, h, page }]. */
    rects(start, end) {
        const a = this.locate(start), b = this.locate(end)
        if (!a || !b || end <= start) return []
        const { nodes } = this.text
        const win = this.doc.defaultView
        const r = this.doc.createRange()
        const out = []
        for (let j = a.at; j <= b.at; j++) {
            const node = nodes[j]
            const from = j === a.at ? a.i : 0, to = j === b.at ? b.i : node.data.length
            if (to <= from || !/\S/.test(node.data.slice(from, to))) continue
            r.setStart(node, from)
            r.setEnd(node, to)
            const block = this.blockOf(node)
            const lh = parseFloat(win.getComputedStyle(block).lineHeight) || 0
            for (const c of r.getClientRects()) {
                if (c.width < .5) continue
                const pad = Math.max(0, Math.min(14, (lh - c.height) / 2))
                const box = { l: c.left, r: c.right, t: c.top - pad, b: c.bottom + pad }
                const last = out[out.length - 1]
                const mid = (box.t + box.b) / 2
                if (last && mid > last.t && mid < last.b && box.l < last.r + 40 && box.r > last.l - 40
                    && this.pageAtX(box.l) === this.pageAtX(last.l)) {
                    last.l = Math.min(last.l, box.l)
                    last.r = Math.max(last.r, box.r)
                    if (box.b - box.t > last.b - last.t) { last.t = box.t; last.b = box.b }
                } else out.push(box)
            }
        }
        return out.map(o => ({
            x: o.l, y: o.t + this.offsetTop, w: o.r - o.l, h: o.b - o.t,
            page: this.flow === 'paged' ? this.pageAtX(o.l) : 0,
        }))
    }

    /** Text position under a point given in section coordinates. */
    caretAt(x, y, { near = 0 } = {}) {
        const { doc } = this
        const py = y - this.offsetTop
        let node, i
        if (doc.caretPositionFromPoint) {
            const p = doc.caretPositionFromPoint(x, py)
            node = p?.offsetNode
            i = p?.offset
        } else {
            const r = doc.caretRangeFromPoint?.(x, py)
            node = r?.startContainer
            i = r?.startOffset
        }
        if (!node) return null
        const offset = this.offsetOf(node, i)
        if (offset == null) return null
        if (near) {
            const at = this.locate(offset)
            const boxes = [this.#exactRect(at.node, at.i), this.#exactRect(at.node, at.i - 1)].filter(Boolean)
            const hit = boxes.some(b => x > b.left - near && x < b.right + near
                && py > b.top - near && py < b.bottom + near)
            if (!hit) return null
        }
        return offset
    }

    #exactRect(node, i) {
        if (i < 0 || i >= node.data.length) return null
        const r = this.doc.createRange()
        r.setStart(node, i)
        r.setEnd(node, i + 1)
        return [...r.getClientRects()].filter(b => b.width).pop() ?? null
    }

    /** The text of the paragraph an offset is in, as the file has it, and the offset it begins at. */
    #paragraph(at) {
        const { nodes, starts } = this.text
        const block = this.blockOf(at.node)
        let a = at.at, b = at.at
        while (a > 0 && block.contains(nodes[a - 1])) a--
        while (b < nodes.length - 1 && block.contains(nodes[b + 1])) b++
        const str = nodes.slice(a, b + 1).map(n => n.data).join('')
        return { str, base: starts[a] }
    }
    /** What stands before and behind a passage in its paragraph. */
    around(start, end) {
        const at = this.locate(start)
        if (!at) return { before: '', after: '' }
        const { str, base } = this.#paragraph(at)
        return { before: str.slice(0, start - base), after: str.slice(end - base) }
    }

    /** Word boundaries around an offset, looking across inline elements. */
    wordAt(offset) {
        const at = this.locate(offset)
        if (!at) return null
        const { str, base } = this.#paragraph(at)
        const lang = this.doc.documentElement.lang || undefined
        let seg
        try { seg = new Intl.Segmenter(lang, { granularity: 'word' }) }
        catch { seg = new Intl.Segmenter(undefined, { granularity: 'word' }) }
        const segments = seg.segment(str)
        let hit = segments.containing(Math.min(str.length - 1, Math.max(0, offset - base)))
        if (hit && !hit.isWordLike && offset - base > 0) {
            const prev = segments.containing(offset - base - 1)
            if (prev?.isWordLike) hit = prev
        }
        if (!hit?.isWordLike) return null
        return { start: base + hit.index, end: base + hit.index + hit.segment.length, text: hit.segment }
    }

    elementAt(x, y) {
        return this.fixed ? this.doc.elementFromPoint((x - this.fx) / this.scale, (y - this.fy) / this.scale)
            : this.doc.elementFromPoint(x, y - this.offsetTop)
    }

    /** Screen rectangle of an element inside the chapter. */
    boxOf(el) {
        const host = this.el.getBoundingClientRect(), r = el.getBoundingClientRect()
        const [k, x, y] = this.fixed ? [this.scale, this.fx, this.fy] : [1, 0, this.offsetTop]
        return { left: host.left + x + r.left * k, top: host.top + y + r.top * k, width: r.width * k, height: r.height * k }
    }

    /** Page of an element id / name used as a link target. */
    pageOfAnchor(hash) {
        const { doc } = this
        const el = hash && (doc.getElementById(hash) ?? doc.querySelector(`[name="${CSS.escape(hash)}"]`))
        if (!el || this.fixed) return 0
        const rect = el.getClientRects()[0]
        if (rect && (rect.width || rect.height)) return this.flow === 'paged'
            ? this.pageAtX(rect.left) : Math.min(this.pages - 1, Math.floor(rect.top / this.m.ph))
        return this.pageOfOffset(this.offsetOf(el))
    }

    /** Exact copy of the laid-out chapter for off-screen snapshots. */
    clone(parent) {
        const wrap = document.createElement('div')
        wrap.className = 'sec'
        wrap.setAttribute('drawable', '')
        const hl = this.hl.cloneNode(true)
        wrap.append(hl)
        parent.append(wrap)
        const frame = makeFrame(wrap)
        const pins = this.pins.cloneNode(true)
        wrap.append(pins)
        const doc = frame.contentDocument
        doc.replaceChild(doc.importNode(this.doc.documentElement, true), doc.documentElement)
        let text = null
        const colour = () => {
            if (text || this.coloured?.length) colourText(doc, text ??= indexText(doc.body), this.coloured ?? [])
        }
        colour()
        const sync = () => {
            wrap.style.cssText = this.el.style.cssText
            wrap.style.left = 0
            wrap.style.visibility = ''
            frame.style.cssText = this.frame.style.cssText
        }
        sync()
        return { wrap, hl, pins, frame, doc, sync, colour }
    }

    destroy() {
        this.dead = true
        this.ready = false
        this.el.remove()
    }
}
