// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The dictionaries on this device, and those on their way to it. A download goes on when the panel or the book is closed.
// Which ones exist is in list.js; where the files are, in browser.js and phone.js.
import { open } from './file.js'
import { languages, languageFor, INTO } from './languages.js'
import { list } from './list.js'
import { browser } from './browser.js'
import { phone } from './phone.js'

const OFTEN = 100 // ms between two notes about the progress

/** Tells 'change' whenever something about a dictionary is different. */
export class Shelf extends EventTarget {
    here = new Map() // language -> { version, size }
    #opened = new Map()
    #jobs = new Map()
    #place
    #list

    constructor(place, all) {
        super()
        this.#place = place
        this.#list = all
        for (const code of place.running?.() ?? []) this.download(code)
    }
    #tell() { this.dispatchEvent(new Event('change')) }

    /** Looks again which ones there are: another window may have changed that. */
    async look() {
        const now = await this.#place.have(), said = m => JSON.stringify([...m])
        const changed = said(now) !== said(this.here)
        this.here = now
        if (changed) this.#tell()
        return now
    }
    /** Every language there is a dictionary for, on this device or to download. */
    get codes() { return [...new Set([...Object.keys(this.#list), ...this.here.keys()])].filter(c => languages[c]) }

    /** All dictionaries for one language, its own first: "de", "de-en", "de-ar", "de-fr". On this device or to download. */
    allOf(code) { return [code, ...INTO.map(into => `${code}-${into}`)].filter(id => languageFor(id) && (this.#list[id] || this.here.has(id))) }
    /** Those of them that are here, as last looked. */
    hereOf(code) { return this.allOf(code).filter(id => this.here.has(id)) }

    /** What there is to say about one, as last looked. part: of a download, from 0 to 1; wrong: why the last one failed. */
    of(code) {
        const item = this.#list[code], here = this.here.get(code), { part, wrong } = this.#jobs.get(code) ?? {}
        return { size: (item ?? here)?.size, here: here?.version, newer: !!here && item?.version > here.version, part, wrong, offered: !!item, ...item?.beta && { beta: true } }
    }

    /** Ends when the dictionary is there, or doesn't come; of() then says why. */
    download(code) {
        const item = this.#list[code], old = this.#jobs.get(code)
        if (!item || old?.part !== undefined) return old?.end
        const stop = new AbortController(), job = { part: 0, stop: () => stop.abort() }
        this.#jobs.set(code, job)
        let told = 0
        job.end = this.#place.fetch(code, item, { signal: stop.signal, onpart: part => {
            job.part = part
            if (Date.now() - told < OFTEN) return
            told = Date.now()
            this.#tell()
        } }).then(() => { this.#jobs.delete(code) }, e => {
            if (e.kind === 'cancelled') return void this.#jobs.delete(code)
            console.warn(e)
            this.#jobs.set(code, { wrong: e.kind ?? 'place' })
        }).then(() => this.look()).then(() => this.#tell())
        this.#tell()
        return job.end
    }
    cancel(code) { this.#jobs.get(code)?.stop?.() }
    async remove(code) {
        this.#opened.delete(code)
        this.#jobs.delete(code)
        await this.#place.remove(code)
        await this.look()
    }

    /** The dictionary of a language, open for reading, or null if it isn't on this device. Fails if it is, but can't be read. */
    async dictionary(code) {
        const here = languageFor(code) && (await this.look()).get(code)
        if (!here) { this.#opened.delete(code); return null }
        let o = this.#opened.get(code)
        if (o?.version !== here.version) {
            o = { version: here.version, dict: this.#place.reader(code, here.version).then(open) }
            this.#opened.set(code, o)
            o.dict.catch(() => { if (this.#opened.get(code) === o) this.#opened.delete(code) }) // the next word tries again
        }
        return o.dict
    }
}
export const shelf = new Shelf(globalThis.Native ? phone : browser, list)
