// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The round picture on Home and in Account: showing it, choosing one, and cutting it out in a circle.
import { me } from './me.js'
import { loadImage } from './importer.js'
import { drive } from './sync/drive.js'
import { h, fill, iconEl, native, haptic, menu, sheet, dialog, toast, slider } from './ui.js'

const SIZE = 512
const SHORT = 1536, LONG = 4096 // a photo is made this small before it is moved about; Photo.java does the same

/* --------------------------------- showing ------------------------------- */

/** The reader's own picture, else Google's, else the first letter of the name, else a person. */
const paint = (el, broken = 0) => {
    const src = me.pictures[broken], { letter } = me
    fill(el, src ? h('img', { src, alt: '', draggable: false, onerror: () => paint(el, broken + 1) }) : letter ? h('b', letter) : iconEl('user'))
    return el
}
export const face = () => paint(h('span.likeness'))
me.addEventListener('change', () => { for (const el of document.querySelectorAll('.likeness')) paint(el) })

/* --------------------------------- opening ------------------------------- */

/** Any picture, upright, on white and not larger than needed. Drawing it anew leaves behind what is hidden in the file. */
const open = async src => {
    const img = await loadImage(src), W = img.naturalWidth, H = img.naturalHeight
    if (!W || !H) throw new Error('no size')
    const k = Math.min(1, SHORT / Math.min(W, H), LONG / Math.max(W, H))
    const c = h('canvas', { width: Math.max(1, Math.round(W * k)), height: Math.max(1, Math.round(H * k)) }), x = c.getContext('2d')
    x.imageSmoothingQuality = 'high'
    x.drawImage(img, 0, 0, c.width, c.height)
    // some pictures are too large to be drawn, and the browser doesn't say so
    const probe = h('canvas', { width: 16, height: 16 }).getContext('2d', { willReadFrequently: true })
    probe.drawImage(c, 0, 0, 16, 16)
    if (!probe.getImageData(0, 0, 16, 16).data.some((v, i) => i % 4 === 3 && v)) throw new Error('nothing to see')
    x.globalCompositeOperation = 'destination-over'
    x.fillStyle = '#fff'
    x.fillRect(0, 0, c.width, c.height)
    return c
}
/** The square around the circle: k times enlarged, its middle moved by x and y, counted in circles. */
const cut = (c, { k = 1, x = 0, y = 0 } = {}) => {
    const side = Math.min(c.width, c.height) / k
    const out = h('canvas', { width: SIZE, height: SIZE }), p = out.getContext('2d')
    p.imageSmoothingQuality = 'high'
    p.drawImage(c, c.width / 2 - x * side - side / 2, c.height / 2 - y * side - side / 2, side, side, 0, 0, SIZE, SIZE)
    return out.toDataURL('image/jpeg', .9)
}

/** From sync: the address of the photo, or none if the account has no photo any more. */
export const googlePhoto = async (link, still) => {
    if (link && link === me.link && me.google) return
    const google = link ? cut(await open(await drive.photo(link.replace(/=s\d+(-\w+)*$/, `=s${SIZE}-c`)))) : null
    if (still()) me.set({ google, link: link ?? '' })
}

/* --------------------------------- choosing ------------------------------ */

const refuse = why => dialog({ title: 'This picture can’t be opened', message: why, actions: [{ label: 'OK' }] })
const take = async (src, name = '') => {
    let c
    try { c = await open(src) } catch (e) {
        console.info('picture', e)
        return refuse(/hei[cf]/i.test(name) ? 'This browser doesn’t know HEIC photos. Save it as a JPEG first, then choose that one.'
            : 'It may be damaged, empty or far too large. Try another one, or a JPEG or PNG.')
    }
    circle(c)
}
let coming = null
/** Called from the Android side, where the phone opens the picture: that knows HEIC too. */
export const picture = {
    coming() { coming = toast('Opening the picture…', 'file', { stay: 60000 }) },
    take(src) { coming?.(); return src ? take(src) : refuse('It may be damaged, or not on this phone yet. Try another one.') },
}

const choose = () => {
    if (native) return native.pickPhoto()
    const input = h('input', { type: 'file', accept: 'image/*', onchange: () => { const [f] = input.files; if (f) take(f, f.type + f.name) } })
    input.click()
}
export const pictureMenu = anchor => {
    haptic()
    const drop = () => me.set({ own: null })
    menu({ anchor, width: 240, items: [{ icon: 'image', label: 'Choose Photo', action: choose },
        // without the own one Google's comes back by itself, so one of the two is enough
        me.own && (me.google ? { icon: 'user', label: 'Use Google Photo', action: drop }
            : { icon: 'trash', label: 'Remove Photo', danger: true, action: drop })] })
}

/* ---------------------------------- cutting ------------------------------ */

/** The picture under a round window: a finger moves it, two fingers, the wheel or the slider make it larger. */
const circle = c => {
    const m = Math.min(c.width, c.height), most = Math.max(2, Math.min(8, m / 160))
    const at = { k: 1, x: 0, y: 0 }
    const hole = h('div.hole')
    const stage = h('div.crop', { tabIndex: 0, role: 'application', 'aria-label': 'Your picture. Move it with the arrow keys.', 'data-nodrag': '' }, c, hole)
    const zoom = slider({ label: 'Zoom', oninput: v => { grow(most ** v); paint() } })
    const paint = () => {
        // the circle stays full
        for (const [way, side] of [['x', c.width], ['y', c.height]]) {
            const room = (side * at.k / m - 1) / 2
            at[way] = Math.max(-room, Math.min(room, at[way]))
        }
        const d = hole.clientWidth
        c.style.width = c.width / m * d + 'px'
        c.style.transform = `translate(-50%,-50%) translate(${at.x * d}px,${at.y * d}px) scale(${at.k})`
        zoom.follow(Math.log(at.k) / Math.log(most))
    }
    /** To k times its size, seen from a place that stays where it is, counted from the middle in circles. */
    const grow = (k, px = 0, py = 0) => {
        k = Math.max(1, Math.min(most, k))
        at.x = px - (px - at.x) * k / at.k
        at.y = py - (py - at.y) * k / at.k
        at.k = k
    }
    const place = (x, y) => { const r = hole.getBoundingClientRect(); return [(x - r.left) / r.width - .5, (y - r.top) / r.width - .5] }

    const fingers = new Map()
    let last = null
    const middle = () => {
        const [a, b = a] = [...fingers.values()]
        return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, far: Math.hypot(a[0] - b[0], a[1] - b[1]) }
    }
    stage.addEventListener('pointerdown', e => {
        if (e.button || fingers.size > 1) return
        stage.setPointerCapture(e.pointerId)
        fingers.set(e.pointerId, place(e.clientX, e.clientY))
        last = middle()
    })
    stage.addEventListener('pointermove', e => {
        if (!fingers.has(e.pointerId)) return
        fingers.set(e.pointerId, place(e.clientX, e.clientY))
        const now = middle()
        at.x += now.x - last.x
        at.y += now.y - last.y
        if (now.far && last.far) grow(at.k * now.far / last.far, now.x, now.y)
        last = now
        paint()
    })
    for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, e => { if (fingers.delete(e.pointerId) && fingers.size) last = middle() })
    stage.addEventListener('wheel', e => { e.preventDefault(); grow(at.k * Math.exp(-e.deltaY * (e.deltaMode ? 33 : 1) / 400), ...place(e.clientX, e.clientY)); paint() }, { passive: false })
    stage.addEventListener('keydown', e => {
        const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
        if (!way) return
        e.preventDefault()
        at.x += way[0] * .05
        at.y += way[1] * .05
        paint()
    })
    const watch = new ResizeObserver(paint) // the phone is turned, or unfolded
    watch.observe(hole)
    const s = sheet({ title: 'Move and Zoom', cls: 'cutting', onclose: () => watch.disconnect(),
        left: h('button.word', { type: 'button', onclick: () => s.close() }, 'Cancel'),
        right: h('button.word.main', { type: 'button', onclick: () => { haptic('done'); me.set({ own: cut(c, at) }); s.close() } }, 'Done'),
        body: h('div.pad', stage, h('div.zoom', iconEl('image'), zoom, iconEl('image'))) })
    paint()
}
