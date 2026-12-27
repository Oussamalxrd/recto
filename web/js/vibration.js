// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What can be felt in Recto. How strong, the reader chooses in Settings; which effect that is on
// this phone, RectoActivity.java finds out. A browser only knows how long a vibration lasts.
const native = globalThis.Native

export const LEVELS = ['off', 'low', 'medium', 'high']
const LENGTH = { heavy: [0, 24, 31, 40], done: [0, 18, 24, 32] }, SHORT = [0, 12, 16, 22]
const GAP = [0, 45, 57, 70] // between two ticks of the wheel, or a fast spin becomes a buzz

let level = 2, last = 0, row = 0

/** 'heavy' something is held, 'done' something is reached, 'wheel' a number passes, 'page' paper, or a light tick */
export const haptic = (kind = 'tick') => {
    if (!level || kind === 'page') return // paper is silent
    if (native) return native.haptic(kind, level)
    if (kind === 'wheel') {
        const now = performance.now()
        if (now - last < GAP[level]) return
        last = now
    }
    navigator.vibrate?.((LENGTH[kind] ?? SHORT)[level])
}

export const vibration = {
    /** 'none' without a motor, 'off' if the phone's own touch vibration is turned off, or 'on' */
    state: () => native ? native.vibration() : navigator.vibrate && matchMedia('(any-pointer: coarse)').matches ? 'on' : 'none',
    set: name => { level = LEVELS.includes(name) ? LEVELS.indexOf(name) : 2 },
    /** A short row of ticks, to feel the level. */
    show() {
        clearInterval(row)
        let n = 6
        const tick = () => { haptic('wheel'); if (!--n) clearInterval(row) }
        row = setInterval(tick, 110)
        tick()
    },
}
