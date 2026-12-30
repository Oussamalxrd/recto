// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The same for the Android app: Dictionaries.java has the files, downloads them and lends a piece of one at an address.
import { fault } from './browser.js'
import { fileOf } from './list.js'

const { Native: native } = globalThis
const waiting = new Map() // language -> what is told about its download

export const phone = {
    async have() { return new Map(Object.entries(JSON.parse(native.dictionaries()))) },
    /** The languages Android is still downloading, from before this page was there. */
    running: () => JSON.parse(native.dictionariesComing()),
    async reader(code, version) {
        // the piece stands in the address: a web view may apply a Range header a second time to what it is given
        return async (from, length) => {
            const r = await fetch(`/dictionary/${fileOf(code, version)}?from=${from}&length=${length}`)
            if (!r.ok) throw fault('missing')
            return new Uint8Array(await r.arrayBuffer())
        }
    },
    fetch: (code, { version, size, sha256 }, { signal, onpart }) => new Promise((resolve, reject) => {
        const stop = () => native.stopDictionary(code), end = f => x => { waiting.delete(code); signal.removeEventListener('abort', stop); f(x) }
        waiting.set(code, { onpart, done: end(resolve), failed: end(kind => reject(fault(kind))) })
        signal.addEventListener('abort', stop)
        native.getDictionary(code, version, size, sha256)
    }),
    async remove(code) { native.removeDictionary(code) },
    /** What Android says: { code, part } on the way, { code, kind } at the end, where the kind of a good one is "done". */
    tell({ code, part, kind }) {
        const w = waiting.get(code)
        if (!w) return
        if (!kind) w.onpart(part)
        else if (kind === 'done') w.done()
        else w.failed(kind)
    },
}
