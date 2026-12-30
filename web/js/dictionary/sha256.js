// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// SHA-256 of something that arrives piece by piece. The browser's own (crypto.subtle) wants the whole of it in memory.
// Signed numbers, because those stay small for the browser and the unsigned ones don't: that makes it several times as fast.
const K = new Int32Array(64), START = new Int32Array(8)
for (let n = 2, i = 0; i < 64; n++) {
    let prime = true
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break }
    if (!prime) continue
    const part = x => (x - Math.floor(x)) * 2 ** 32
    if (i < 8) START[i] = part(Math.sqrt(n))
    K[i++] = part(Math.cbrt(n))
}

export class Sha256 {
    #h = START.slice()
    #w = new Int32Array(64)
    #rest = new Uint8Array(64)
    #n = 0 // bytes in #rest
    #all = 0

    add(bytes) {
        this.#all += bytes.length
        let at = 0
        if (this.#n) {
            at = Math.min(64 - this.#n, bytes.length)
            this.#rest.set(bytes.subarray(0, at), this.#n)
            this.#n += at
            if (this.#n < 64) return this
            this.#blocks(this.#rest, 0, 64)
            this.#n = 0
        }
        const end = at + ((bytes.length - at) & ~63)
        this.#blocks(bytes, at, end)
        this.#rest.set(bytes.subarray(end))
        this.#n = bytes.length - end
        return this
    }
    #blocks(b, from, to) {
        const w = this.#w, h = this.#h
        for (let p = from; p < to; p += 64) {
            for (let i = 0, j = p; i < 16; i++, j += 4) w[i] = b[j] << 24 | b[j + 1] << 16 | b[j + 2] << 8 | b[j + 3]
            for (let i = 16; i < 64; i++) {
                const x = w[i - 15], y = w[i - 2]
                w[i] = w[i - 16] + w[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10)
            }
            let [a, c, d, e, f, g, k, l] = h
            for (let i = 0; i < 64; i++) {
                const t = l + ((f >>> 6 | f << 26) ^ (f >>> 11 | f << 21) ^ (f >>> 25 | f << 7)) + (f & g ^ ~f & k) + K[i] + w[i] | 0
                const u = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & c ^ a & d ^ c & d) | 0
                l = k; k = g; g = f; f = e + t | 0; e = d; d = c; c = a; a = t + u | 0
            }
            h[0] += a; h[1] += c; h[2] += d; h[3] += e; h[4] += f; h[5] += g; h[6] += k; h[7] += l
        }
    }
    /** In hexadecimal. Nothing can be added after that. */
    end() {
        const bits = this.#all * 8, tail = new Uint8Array((this.#n < 56 ? 64 : 128) - this.#n), view = new DataView(tail.buffer)
        tail[0] = 0x80
        view.setUint32(tail.length - 8, Math.floor(bits / 2 ** 32))
        view.setUint32(tail.length - 4, bits >>> 0)
        this.add(tail)
        return [...this.#h].map(x => (x >>> 0).toString(16).padStart(8, '0')).join('')
    }
}
