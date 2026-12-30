// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Sheets opened from the reading screen. Contents, bookmarks and highlights are in contents.js.
import { db, save, files } from './store.js'
import { system } from './system.js'
import { THEMES, SIZES, fontsFor, fontOf, chooseFont, fontName, fontStack, customOf, isCustom, themeById } from './engine/style.js'
import { search } from './engine/search.js'
import { searches } from './searches.js'
import { timeOf } from './contents.js'
import { mostlyRight } from './direction.js'
import { $, h, icon, iconEl, button, menu, sheet, dialog, toast, slider, toggle, segmented, haptic, native, move, coverPage } from './ui.js'

/* -------------------------------- notes ------------------------------- */

export const noteSheet = (reader, hl) => {
    const area = h('textarea', { value: hl.note ?? '', placeholder: 'Add a note…', 'aria-label': 'Note', dir: 'auto', rows: 1 })
    const done = button('check', 'Done', () => s.close(), 'round.main')
    const s = sheet({ title: 'Note', size: 'large', cls: 'note-sheet', dark: reader.style.dark, left: h('span'), right: done,
        body: h('div.pad', h('blockquote', { dir: mostlyRight(hl.text) ? 'rtl' : 'ltr' }, hl.text), area),
        onopen: () => area.focus(),
        onclose: () => {
            const note = area.value.trim()
            if (note !== (hl.note ?? '')) reader.changeHighlight(hl, { note: note || undefined })
        } })
    const at = timeOf(hl.t)
    if (at) $('.title', s.bar).append(h('small', at))
    return s
}

export const footnoteSheet = (reader, note, open) => {
    const s = sheet({ title: note.label ? `Note ${note.label.replace(/[[\]()]/g, '')}` : 'Note', dark: reader.style.dark, scrim: false, cls: 'foot',
        right: button('right', 'Go to note', () => { s.close(); open() }, 'round.fill'),
        body: h('div.pad', { style: { 'font-family': fontStack(reader.style.font, reader.letters) } }, note.el) })
    return s
}

/* ------------------------------- search ------------------------------- */

const SHOWN = 400
export const searchSheet = (reader, preset = '') => {
    let abort = null
    const input = h('input', { type: 'search', value: preset, placeholder: 'In this book', enterKeyHint: 'search', dir: 'auto',
        autocomplete: 'off', spellcheck: false, 'aria-label': 'Search in book' })
    const clear = h('button.clear', { type: 'button', 'aria-label': 'Clear', html: icon('clear'), onclick: () => { input.value = ''; input.focus(); run() } })
    const status = h('p.status', { role: 'status' }), list = h('div.list'), before = h('div.list.recent')
    const leave = f => () => { searches.add(input.value); s.close(); f() }

    const recent = () => {
        const all = searches.all
        before.replaceChildren(...all.length ? [
            h('header', h('h2', 'Recent Searches'), h('button', { type: 'button', onclick: () => { haptic(); searches.clear(); recent() } }, 'Clear')),
            ...all.map(q => h('button.result', { type: 'button', onclick: () => { input.value = q; input.blur(); searches.add(q); run() } },
                iconEl('search'), h('span', { dir: 'auto' }, q)))] : [])
    }
    const run = async () => {
        abort?.abort()
        const ctl = abort = new AbortController()
        const q = input.value.trim()
        clear.hidden = !input.value
        before.hidden = !!q
        list.replaceChildren()
        status.textContent = ''
        if (!q) return recent()
        s.body.scrollTop = 0
        if (/^\d{1,5}$/.test(q) && reader.counts && +q >= 1 && +q <= reader.counts.total) list.append(
            h('button.result.page', { type: 'button', onclick: () => { s.close(); reader.goTo(reader.locate(+q)) } },
                h('b', `Go to page ${+q}`), iconEl('right')))
        if (q.length < 2 && !/[^\u0000-\u05ff]/.test(q)) return
        status.textContent = 'Searching…'
        let n = 0, frag = document.createDocumentFragment(), painted = performance.now()
        const flush = () => { list.append(frag); frag = document.createDocumentFragment(); painted = performance.now() }
        for await (const r of search(reader.book, q, ctl.signal)) {
            if (ctl.signal.aborted) return
            if (++n > SHOWN) break
            const { page, chapter } = reader.whereIs(r.s, r.start)
            frag.append(h('button.result', { type: 'button', onclick: leave(() => reader.reveal(r.s, r.start, r.end)) },
                h('div.meta', h('b', { dir: 'auto' }, chapter), h('em', page ? String(page) : '')),
                h('p', { dir: mostlyRight(r.before + r.match + r.after) ? 'rtl' : 'ltr' }, r.before, h('mark', r.match), r.after)))
            if (performance.now() - painted > 60) { flush(); status.textContent = `${n} found…` }
        }
        if (ctl.signal.aborted) return
        flush()
        status.textContent = n > SHOWN ? `First ${SHOWN} results` : n ? `${n} ${n === 1 ? 'result' : 'results'}` : 'No results'
    }
    let timer = 0
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 220) })
    input.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || e.isComposing) return
        searches.add(input.value)
        input.blur()
        clearTimeout(timer)
        run()
    })
    const s = sheet({ title: 'Search Book', size: 'large', cls: 'search-sheet', dark: reader.style.dark, left: h('span'), body: [before, status, list],
        onopen: () => { if (!preset) input.focus() }, onclose: () => { clearTimeout(timer); abort?.abort() } })
    s.panel.append(h('div.search-bar', h('label.field.glass', iconEl('search'), input, clear), button('close', 'Close', () => s.close())))
    if (preset) searches.add(preset)
    run()
    return s
}

/* --------------------------- themes & settings ------------------------- */

/** Two letters that show a font. The Arabic ones would join without the mark between them. */
const letterSign = (reader, tag = 'b') => reader.letters === 'arabic'
    ? h(tag, { dir: 'rtl', lang: 'ar', 'aria-hidden': 'true' }, 'ع\u200c', h('small', 'ع')) : h(tag, { 'aria-hidden': 'true' }, 'Aa')

const TURNS = [['slide', 'Slide'], ['curl', 'Curl'], ['fade', 'Fast Fade'], ['scroll', 'Scroll']]
const LOOKS = [['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['auto', 'Match Device', 'auto']]

export const themesSheet = reader => {
    const { prefs } = db
    const dots = h('div.dots', { 'aria-hidden': 'true' }, SIZES.map(() => h('i')))
    const paintDots = () => dots.childNodes.forEach((d, i) => d.classList.toggle('on', i <= prefs.size))
    let dotTimer = 0
    const bump = d => {
        if (!reader.resize(d)) return haptic()
        haptic()
        paintDots()
        dots.classList.add('show')
        clearTimeout(dotTimer)
        dotTimer = setTimeout(() => dots.classList.remove('show'), 1400)
        small.disabled = prefs.size === 0
        large.disabled = prefs.size === SIZES.length - 1
    }
    const small = h('button', { type: 'button', 'aria-label': 'Smaller text', onclick: () => bump(-1), disabled: prefs.size === 0 }, 'A')
    const large = h('button', { type: 'button', 'aria-label': 'Larger text', onclick: () => bump(1), disabled: prefs.size === SIZES.length - 1 }, 'A')
    const turn = h('button', { type: 'button', 'aria-label': 'Page turn', html: icon(prefs.turn), onclick: () => menu({
        anchor: turn, dark: reader.style.dark, width: 250, roomy: true, cls: 'paper', items: TURNS.map(([id, label]) => ({ icon: id, label, checked: prefs.turn === id,
            action: () => { turn.innerHTML = icon(id); reader.setTurn(id) } })) }) })
    const look = h('button', { type: 'button', 'aria-label': 'Appearance', html: icon(LOOKS.find(l => l[0] === prefs.appearance)[2]), onclick: () => menu({
        anchor: look, dark: reader.style.dark, width: 250, roomy: true, cls: 'paper', items: LOOKS.map(([id, label, ic]) => ({ icon: ic, label, checked: prefs.appearance === id,
            action: () => { prefs.appearance = id; save(); look.innerHTML = icon(ic); reader.restyle() } })) }) })
    const phone = () => !!native?.canSetBrightness()
    const bright = slider({ value: phone() ? native.brightness() : prefs.brightness ?? 1, min: phone() ? .004 : .02, max: 1, label: 'Brightness', cls: 'bright',
        oninput: v => { if (!phone()) prefs.brightness = v; reader.dispatchEvent(new CustomEvent('brightness', { detail: v })) },
        onchange: async () => {
            save()
            if (!native || phone() || prefs.askedBrightness) return
            prefs.askedBrightness = true
            save()
            if (await dialog({ title: 'Move the phone’s brightness?', dark: reader.style.dark,
                message: 'Allow Recto to modify system settings on the next screen. This slider and the phone’s own then move together. Without it, this one only dims the page.',
                actions: [{ label: 'Not Now', cancel: true }, { label: 'Continue' }] })) native.askBrightness()
        } })
    const follow = ({ detail: { v, allowed } }) => {
        if (!bright.isConnected) system.removeEventListener('brightness', follow)
        else if (allowed) bright.follow(v)
    }
    if (native) system.addEventListener('brightness', follow)
    const cards = THEMES.map(t => h('button.theme', { type: 'button', 'aria-label': t.name, onclick: () => {
        haptic()
        prefs.theme = t.id
        save()
        reader.restyle()
    } }, letterSign(reader), h('span', t.name), h('i', '*')))
    const paint = () => cards.forEach((c, i) => {
        const t = THEMES[i], night = prefs.appearance === 'dark' || (prefs.appearance === 'auto' && system.dark)
        const [bg, fg] = night ? t.dark : t.light
        const cu = customOf(prefs, t)
        c.style.cssText = `--bg:${bg};--fg:${fg};--face:${fontStack(fontOf(cu, reader.letters), reader.letters)};--name:${fontStack(cu.font)};font-weight:${cu.bold ? 700 : 400}`
        c.setAttribute('aria-pressed', prefs.theme === t.id)
        const own = isCustom(prefs, t)
        c.classList.toggle('mine', own)
        c.setAttribute('aria-label', own ? `${t.name}, customised` : t.name)
        // Behind the panel the page is a little darker. That goes by light or dark, not by the page: Quiet is dark in both.
        s?.el.style.setProperty('--scrim', `rgba(0,0,0,${night ? .5 : .2})`)
    })
    const grid = h('div.theme-grid', cards)
    let s
    paintDots()
    reader.addEventListener('paint', paint) // also when the phone turns dark by itself
    s = sheet({
        title: 'Themes & Settings', dark: reader.style.dark, cls: 'themes',
        onclose: () => reader.removeEventListener('paint', paint),
        body: h('div.pad',
            h('div.controls', h('div.pair.sizes', small, large, dots), h('div.pair', turn, look)),
            h('div.brightness', iconEl('sunSmall'), bright, iconEl('sun')),
            grid,
            h('button.wide', { type: 'button', onclick: () => reader.stage?.loc && customiseSheet(reader) }, iconEl('gear'), 'Customise')),
    })
    paint()
    // the chosen card can be out of sight where the cards scroll
    const chosen = cards.find(c => c.getAttribute('aria-pressed') === 'true'), low = e => e.getBoundingClientRect().bottom
    if (chosen) grid.scrollTop = low(chosen) - low(grid)
    return s
}

/** Opens and closes a part of a card. */
const unfold = (el, on) => {
    const from = el.hidden ? 0 : el.offsetHeight
    el.hidden = false
    const to = on ? el.offsetHeight : 0
    el.classList.add('folding')
    move(el, [{ height: from + 'px', opacity: from ? 1 : 0 }, { height: to + 'px', opacity: on ? 1 : 0 }], { duration: 260, easing: 'cubic-bezier(.3,.8,.3,1)' })
        .finished.then(a => { a.cancel(); el.hidden = !on; el.classList.remove('folding') }).catch(() => {})
}

const customiseSheet = reader => {
    const { prefs } = db
    const theme = themeById(prefs.theme)
    const cu = customOf(prefs, theme), before = JSON.stringify(cu)
    const { style, letters } = reader
    const face = () => fontStack(fontOf(cu, letters), letters)
    const v = reader.stage.view()
    const o = reader.stage.offset()
    const text = v?.ready ? v.textBetween(o, Math.min(v.length, o + 420)).replace(/\s+/g, ' ') : ''
    const sample = h('p', { lang: v?.doc?.documentElement.lang || 'en', dir: v?.rtl ? 'rtl' : 'ltr' },
        text || 'The page you are reading appears here, so you can judge every change before you keep it.')
    const big = letterSign(reader)
    const preview = h('div.preview', { style: { color: style.fg } }, big, sample)
    const fontLabel = h('em')
    const paint = () => {
        const sp = cu.spacing, side = `max(16px,${sp ? cu.margin : customOf({}, theme).margin}%)`
        big.style.cssText = `font-family:${face()};font-weight:${cu.bold ? 700 : 600};padding:0 ${side}`
        sample.style.cssText = `font-family:${face()};font-weight:${cu.bold ? 600 : 400};font-size:${style.fs}px;`
            + `line-height:${sp ? cu.line : 1.5};letter-spacing:${sp ? cu.char / 100 : 0}em;word-spacing:${sp ? cu.word / 100 : 0}em;`
            + `text-align:${cu.justify ?? true ? 'justify' : 'start'};padding:0 ${side};hyphens:auto`
        fontLabel.textContent = fontName(fontOf(cu, letters))
    }
    const row = (label, ctl, sign) => h('div.set-row', sign ? h('b.glyph', { 'aria-hidden': 'true' }, sign) : null, h('span', label), ctl)
    const range = (label, sign, key, min, max, step, show) => {
        const out = h('em', show(cu[key]))
        return h('div.set-range', h('h5', label), h('div', iconEl(sign), slider({ value: cu[key], min, max, step, label,
            oninput: x => { cu[key] = x; out.textContent = show(x); paint() } }), out))
    }
    const pct = x => `${x > 0 ? '+' : ''}${Math.round(x)} %`
    const layout = h('div.fold', { hidden: !cu.spacing },
        range('Line Spacing', 'lineSpace', 'line', 1.1, 2.4, .05, x => x.toFixed(2)),
        range('Character Spacing', 'charSpace', 'char', -5, 15, 1, pct),
        range('Word Spacing', 'wordSpace', 'word', -10, 50, 2, pct),
        range('Margins', 'margins', 'margin', 3, 18, .5, x => `${x.toFixed(1)} %`))
    const spacing = toggle(cu.spacing, x => { cu.spacing = x; unfold(layout, x); paint() }, 'Customise layout')
    const fonts = h('div.fold.fonts', { role: 'radiogroup', 'aria-label': 'Font', hidden: true }, fontsFor(letters).map(id => h('button.set-row', {
        type: 'button', role: 'radio', 'aria-checked': id === fontOf(cu, letters), style: { 'font-family': fontStack(id) },
        onclick: e => {
            haptic()
            chooseFont(cu, id, letters)
            for (const b of fonts.children) b.setAttribute('aria-checked', b === e.currentTarget)
            paint()
        },
    }, h('span', fontName(id), id === 'original' ? h('small', 'The typeface chosen by the book’s publisher') : null), iconEl('check'))))
    const font = h('button.set-row.unfolds', { type: 'button', 'aria-expanded': false, onclick: () => {
        const on = font.getAttribute('aria-expanded') !== 'true'
        haptic()
        font.setAttribute('aria-expanded', on)
        unfold(fonts, on)
    } }, letterSign(reader, 'b.glyph'), h('span', 'Font'), fontLabel, iconEl('right'))
    // a low screen has its own answer, and the phone may be turned meanwhile
    const which = () => reader.low ? 'columnsLow' : 'columns'
    const two = toggle(cu[which()], x => { cu[which()] = x }, 'Two pages in landscape')
    const turned = () => two.set(cu[which()])
    addEventListener('resize', turned)
    const apply = () => {
        if (JSON.stringify(cu) !== before) {
            prefs.custom[theme.id] = cu
            save()
            reader.restyle()
        }
        s.close()
    }
    const s = sheet({
        title: 'Customise Theme', size: 'large', cls: 'customise', dark: reader.style.dark,
        onclose: () => removeEventListener('resize', turned),
        left: button('close', 'Close', () => s.close(), 'round.glass'),
        right: button('check', 'Done', apply, 'round.main'),
        header: preview,
        body: h('div.pad',
            h('h4', 'Text'),
            h('div.card', font, fonts, row('Bold Text', toggle(cu.bold, x => { cu.bold = x; paint() }, 'Bold text'), 'B')),
            h('h4', 'Accessibility & Layout Options'),
            h('div.card', row('Customise', spacing), layout),
            h('div.card',
                row('Two Pages in Landscape', two),
                row('Justify Text', toggle(cu.justify ?? true, x => { cu.justify = x; paint() }, 'Justify text'))),
            h('button.wide.danger', { type: 'button', onclick: () => {
                delete prefs.custom[theme.id]
                save()
                reader.restyle()
                s.close()
            } }, 'Reset Theme')),
    })
    paint()
    return s
}

/* ------------------------------- the end ------------------------------ */

export const finishedSheet = reader => {
    const { rec, style } = reader
    const s = sheet({ title: '', dark: style.dark, cls: 'finished',
        body: h('div.pad.center',
            rec.cover ? h('img.big-cover', { src: files.coverURL(rec.id, rec.cover), alt: '' }) : iconEl('done'),
            h('h2', 'Finished?'), h('p.quiet', `You’ve reached the end of \u2068${rec.title}\u2069.`),
            h('button.wide.main', { type: 'button', onclick: () => {
                rec.finished = Date.now()
                rec.progress = 1
                rec.want = false
                save()
                haptic('heavy')
                s.close()
                toast('Marked as finished', 'done')
                setTimeout(() => reader.dispatchEvent(new CustomEvent('exit')), 420)
            } }, 'Mark as Finished'),
            h('button.wide', { type: 'button', onclick: () => s.close() }, 'Not Yet')) })
    return s
}

/* ---------------------------- picture viewer --------------------------- */

export const imageViewer = ({ src, rect: from, invert, paper, dark }) => {
    const img = h('img', { src, alt: '', draggable: false })
    if (invert) img.style.filter = 'invert(1)'
    const back = h('div.shade'), close = button('close', 'Close', () => hide(), 'round.glass')
    const el = h('div.viewer' + (dark ? '.dark' : '.light'), back, img, close)
    back.style.background = paper
    $('#layers').append(el)
    const uncover = coverPage()
    const W = innerWidth, H = innerHeight
    const ratio = from.width / Math.max(1, from.height)
    const w = Math.min(W, H * .92 * ratio), hh = w / ratio
    const box = { x: (W - w) / 2, y: (H - hh) / 2 }
    Object.assign(img.style, { width: w + 'px', height: hh + 'px', left: box.x + 'px', top: box.y + 'px' })
    let k = 1, x = 0, y = 0
    const set = () => { img.style.transform = `translate(${x}px,${y}px) scale(${k})` }
    const rest = `translate(${from.left + from.width / 2 - W / 2}px,${from.top + from.height / 2 - H / 2}px) scale(${from.width / w})`
    move(img, [{ transform: rest }, { transform: 'none' }], { spring: [.42, .88] }).finished.then(a => a.cancel()).catch(() => {})
    move(back, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 }).finished.then(a => a.cancel()).catch(() => {})
    const glide = () => {
        const now = getComputedStyle(img).transform
        set()
        move(img, [{ transform: now }, { transform: img.style.transform || 'none' }], { spring: [.36, .9] }).finished.then(a => a.cancel()).catch(() => {})
    }
    const bound = () => {
        const mx = Math.max(0, (w * k - W) / 2), my = Math.max(0, (hh * k - H) / 2)
        x = Math.max(-mx, Math.min(mx, x))
        y = Math.max(-my, Math.min(my, y))
    }
    let done = false
    const hide = () => {
        if (done) return
        done = true
        uncover()
        const now = getComputedStyle(img).transform
        close.remove()
        move(back, [{ opacity: getComputedStyle(back).opacity }, { opacity: 0 }], { duration: 230 })
        move(img, [{ transform: now }, { transform: rest }], { spring: [.36, .95] }).finished.then(() => el.remove()).catch(() => el.remove())
    }
    const pts = new Map()
    let g = null, tapT = 0
    const start = () => {
        const p = [...pts.values()]
        g = { k, x, y, cx: p.reduce((a, b) => a + b.x, 0) / p.length, cy: p.reduce((a, b) => a + b.y, 0) / p.length,
            d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0, moved: g?.moved && pts.size > 1 }
    }
    el.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return
        e.preventDefault()
        el.setPointerCapture(e.pointerId)
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
        g = null
        start()
    })
    el.addEventListener('pointermove', e => {
        if (!pts.has(e.pointerId)) return
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const p = [...pts.values()]
        const cx = p.reduce((a, b) => a + b.x, 0) / p.length, cy = p.reduce((a, b) => a + b.y, 0) / p.length
        if (Math.hypot(cx - g.cx, cy - g.cy) > 6 || p.length > 1) g.moved = true
        if (!g.moved) return
        if (p.length > 1 && g.d) {
            const nk = Math.max(.7, Math.min(8, g.k * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / g.d))
            // zoom around the fingers
            x = cx - W / 2 - (g.cx - W / 2 - g.x) * nk / g.k
            y = cy - H / 2 - (g.cy - H / 2 - g.y) * nk / g.k
            k = nk
        } else { x = g.x + cx - g.cx; y = g.y + cy - g.cy }
        if (k <= 1) back.style.opacity = Math.max(.2, 1 - Math.abs(y) / H * 1.6)
        set()
    })
    const up = e => {
        if (!pts.delete(e.pointerId)) return
        if (pts.size) return start()
        const taken = e.type === 'pointercancel' // by Android, for a swipe back: no tap, and the step back is still to come
        if (!g.moved && !taken) {
            const now = Date.now()
            if (now - tapT < 300) {
                tapT = 0
                if (k > 1) k = 1, x = 0, y = 0
                else { k = 2.6; x = -(e.clientX - W / 2) * 1.6; y = -(e.clientY - H / 2) * 1.6; bound() }
                glide()
            } else {
                tapT = now
                setTimeout(() => { if (tapT === now) hide() }, 310)
            }
            return
        }
        if (k <= 1 && Math.abs(y) > 90 && !taken) return hide()
        if (k < 1) k = 1
        back.style.opacity = 1
        bound()
        glide()
    }
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', e => { e.preventDefault(); k = Math.max(1, Math.min(8, k * Math.exp(-e.deltaY / 400))); bound(); set() }, { passive: false })
    imageViewer.close = () => { if (done) return false; hide(); return true }
}
