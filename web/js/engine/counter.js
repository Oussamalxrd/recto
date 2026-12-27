// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Counts every page of the book for the current text size, in the background,
// one chapter at a time, and only while nothing on screen is moving. Also notes
// where each page starts, so any text position has an exact page number.
import { SectionView } from './section.js'

const idle = globalThis.requestIdleCallback
    ? () => new Promise(r => requestIdleCallback(r, { timeout: 1500 }))
    : () => new Promise(r => setTimeout(r, 30))

export class PageCounter {
    constructor(book, isBusy) {
        this.book = book
        this.isBusy = isBusy
        this.host = document.createElement('div')
        this.host.className = 'counter'
        this.host.setAttribute('aria-hidden', 'true')
        document.body.append(this.host)
    }

    stop() { this.token = null }

    /** @param anchors  Map of section index -> [hash] wanted by the contents list */
    async run(metrics, style, anchors, onProgress) {
        if (this.dead) return null
        const token = this.token = {}
        // both pages of a spread are laid out alike: count them one by one
        const m = metrics.cols > 1 ? { ...metrics, W: metrics.colW + 2 * metrics.mx, step: metrics.colW + metrics.gap, cols: 1 } : metrics
        const starts = [], marks = {}
        const { book } = this
        for (const { index } of book.sections) {
            await idle()
            while (this.isBusy()) await new Promise(r => setTimeout(r, 120))
            if (token !== this.token) return null
            const v = new SectionView(book, index, { measure: true })
            try {
                await v.load(this.host, m, style)
                if (token !== this.token) { v.destroy(); return null }
                starts[index] = v.fixed ? [0]
                    : Array.from({ length: v.pages }, (_, k) => v.startOfPage(k))
                for (const hash of anchors.get(index) ?? []) marks[index + '#' + hash] = v.pageOfAnchor(hash)
            } catch (e) {
                if (this.dead) return null
                console.warn(e)
                starts[index] = [0]
            }
            v.destroy()
            onProgress?.(starts)
        }
        this.token = null
        return { starts, marks }
    }

    destroy() {
        this.dead = true
        this.stop()
        this.host.remove()
    }
}
