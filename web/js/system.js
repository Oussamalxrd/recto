// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The device's light/dark setting. The Android app reports it itself, because a
// web view does not always notice a change.
const native = globalThis.Native
const query = matchMedia('(prefers-color-scheme: dark)')
const root = document.documentElement
// a page around this one may set data-theme; otherwise the device decides
const wanted = () => native ? native.night() : root.dataset.theme ? root.dataset.theme === 'dark' : query.matches

class System extends EventTarget {
    dark = wanted()
    /** The language Recto speaks with the reader. For now that is the phone's; one of Recto's own would be asked for here and nowhere else. */
    get language() { return navigator.language }
    set(dark) {
        const changed = dark !== this.dark
        this.dark = dark
        root.classList.toggle('night', dark)
        if (changed) this.dispatchEvent(new Event('change'))
    }
}
export const system = new System()
system.set(system.dark)
if (!native) {
    query.addEventListener('change', () => system.set(wanted()))
    new MutationObserver(() => system.set(wanted())).observe(root, { attributes: true, attributeFilter: ['data-theme'] })
}
