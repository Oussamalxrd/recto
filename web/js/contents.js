// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The page with the chapters, bookmarks and highlights of the open book.
import { db } from './store.js'
import { keyOf, dayOf } from './sync/state.js'
import { resolveStyle } from './engine/style.js'
import { sectionText } from './engine/search.js'
import { passage } from './engine/passage.js'
import { fromRight, mostlyRight } from './direction.js'
import { $, h, icon, iconEl, button, sheet, dialog, segmented, haptic } from './ui.js'

/* -------------------------------- times ------------------------------- */

const isToday = t => dayOf(new Date(t)) === dayOf(new Date())
/** The day in full; nothing for a mark from before dates were kept. */
export const dayName = t => !(t > 1) ? '' : isToday(t) ? 'Today'
    : new Date(t).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
/** The time of today, the day of any other. */
export const timeOf = t => !(t > 1) ? '' : isToday(t) ? new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

/* -------------------------------- rows -------------------------------- */

/** Swipe a row to the left to reveal and trigger Delete. */
const swipeable = (row, ondelete) => {
    const front = h('div.front', [...row.childNodes])
    const act = h('button.swipe-act', { type: 'button', onclick: () => gone() }, 'Delete')
    row.classList.add('swipe')
    row.append(act, front)
    let g = null, x = 0
    const set = (v, anim) => {
        x = v
        front.style.transition = anim ? 'transform .28s cubic-bezier(.2,.9,.3,1)' : 'none'
        front.style.transform = v ? `translateX(${v}px)` : ''
        row.classList.toggle('open', v < -2)
        if (!v && anim) setTimeout(() => x || row.classList.remove('moving'), 300)
    }
    const gone = () => {
        haptic()
        const a = row.animate([{ height: row.offsetHeight + 'px', opacity: 1 }, { height: 0, opacity: 0 }], { duration: 220, easing: 'ease' })
        a.finished.then(() => { row.remove(); ondelete() })
    }
    row.addEventListener('touchstart', e => { if (!row.closest('.picking')) g = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: x, on: null } }, { passive: true })
    row.addEventListener('touchmove', e => {
        if (!g) return
        const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y
        if (g.on === null && Math.hypot(dx, dy) > 7) {
            g.on = Math.abs(dx) > Math.abs(dy)
            if (g.on) row.classList.add('moving')
        }
        if (!g.on) return
        e.preventDefault()
        e.stopPropagation()
        const v = Math.min(0, g.at + dx)
        set(v < -96 ? -96 + (v + 96) * .5 : v)
    }, { passive: false })
    const end = () => {
        if (!g?.on) { g = null; return }
        g = null
        if (x < -190) gone()
        else set(x < -46 ? -88 : 0, true)
    }
    row.addEventListener('touchend', end)
    row.addEventListener('touchcancel', end)
    row.addEventListener('contextmenu', e => { e.preventDefault(); if (row.closest('.picking')) return; row.classList.add('moving'); set(x ? 0 : -88, true) })
    front.addEventListener('click', e => { if (x) { e.stopPropagation(); set(0, true) } }, true)
    return row
}

/** One line; too long a title loses its middle, not its end. */
const oneLine = title => {
    const cut = title.length > 26 ? title.indexOf(' ', title.length - 18) : -1 // between words, or Arabic letters would come apart
    return h('b.one-line', { dir: fromRight(title) ? 'rtl' : 'ltr' }, h('span', cut < 0 ? title : title.slice(0, cut)), cut < 0 ? null : h('span', title.slice(cut)))
}

const NAMES = { bookmarks: ['bookmark', 'bookmarks'], highlights: ['highlight', 'highlights'] }
const count = (kind, n) => `${n} ${NAMES[kind][n === 1 ? 0 : 1]}`
const TABS = [null, 'bookmarks', 'highlights']

/* -------------------------------- page -------------------------------- */

let lastTab = 0
export const contentsSheet = reader => {
    const { rec, style, book } = reader
    let s = null, picked = null // the keys of the chosen ones, while choosing
    const list = h('div.list')
    const kind = () => TABS[lastTab]
    const marks = () => {
        const n = x => x ?? Infinity, by = (a, b) => a === b ? 0 : a < b ? -1 : 1
        return [...rec[kind()] ?? []].sort((a, b) => by(n(a.s), n(b.s)) || by(n(a.o ?? a.a), n(b.o ?? b.a)))
    }
    const chosen = () => marks().filter(m => picked?.has(keyOf(m)))
    const here = page => page != null && page >= reader.page && page < reader.page + (reader.pager ? reader.metrics.cols : 1)

    const chapters = () => {
        const now = reader.chapter(), go = target => { s.close(); reader.goTo(target) }
        const rows = reader.toc.map(t => h('button.toc-row' + (t === now ? '.here' : ''), {
            type: 'button', style: { '--d': Math.min(t.depth, 4) }, 'aria-current': t === now ? 'true' : null,
            onclick: () => go(t.hash ? { s: t.index, hash: t.hash } : { s: t.index, k: 0 }),
        }, h('span', { dir: 'auto' }, t.label), h('em', t.page ? String(t.page) : '')))
        if (!rows.length) rows.push(...book.sections.filter(x => x.linear).map((x, i) =>
            h('button.toc-row', { type: 'button', onclick: () => go({ s: x.index, k: 0 }) }, h('span', `Section ${i + 1}`))))
        list.replaceChildren(...rows)
    }

    // The sentence round a highlight is in the book, not in the library. A chapter is read when its rows come near the screen.
    const found = new Map(), colours = resolveStyle({ ...db.prefs, theme: 'original', appearance: style.dark ? 'dark' : 'light' }, false).marks
    const words = m => {
        const { before = '', own, after = '' } = found.get(m) ?? { own: (m.text ?? '').replace(/\s+/g, ' ').trim() }
        const c = colours[m.color] ?? colours.yellow, line = m.color === 'underline'
        return [before, h('mark' + (line ? '.lined' : ''), { style: line ? {} : { background: c.ground, color: c.ink ?? 'inherit' } }, own), after]
    }
    const write = (p, m) => {
        p.replaceChildren(...words(m).filter(Boolean))
        p.dir = mostlyRight(p.textContent) ? 'rtl' : 'ltr'
    }
    const waiting = new Map()
    let reading = false
    const read = async () => {
        if (reading) return
        reading = true
        while (waiting.size && !s.closed) {
            const [p, m] = waiting.entries().next().value
            waiting.delete(p)
            if (found.has(m) || !book.sections[m.s]) continue
            try {
                const got = passage(await sectionText(book, m.s), m.a, m.b, m.text, rec.lang)
                if (got) found.set(m, got)
            } catch { /* the words that were kept have to do */ }
            if (found.has(m) && p.isConnected) write(p, m)
        }
        reading = false
    }
    const near = new IntersectionObserver(all => {
        for (const { target, isIntersecting } of all) if (isIntersecting) { near.unobserve(target); waiting.set(target, target.mark) }
        read()
    }, { rootMargin: '400px 0px' })

    const row = m => {
        const mark = kind(), at = m.o ?? m.a, { page, chapter } = reader.whereIs(m.s, at)
        let text
        if (mark === 'bookmarks') text = [oneLine(chapter || m.text || rec.title)]
        else {
            const p = h('p.sentence')
            write(p, m)
            if (!found.has(m)) { p.mark = m; near.observe(p) }
            text = [p, m.note ? h('p.remark', { dir: 'auto' }, m.note) : null]
        }
        const day = dayName(m.t)
        const hit = h('button.hit', { type: 'button', role: picked ? 'checkbox' : null, onclick: () => {
            if (picked) return choose(m, el)
            s.close()
            if (mark === 'bookmarks') reader.goTo({ s: m.s, o: m.o })
            else reader.reveal(m.s, m.a, m.b)
        } }, h('span.pick', { 'aria-hidden': 'true', html: icon('check') }), h('div.told-by', text, day ? h('small', day) : null), h('em', page ? String(page) : ''))
        const el = swipeable(h('div.mark-row' + (here(page) ? '.here' : ''), hit), () => reader.removeMarks(mark, [m]))
        el.key = keyOf(m)
        return el
    }
    const EMPTY = {
        bookmarks: ['bookmark', 'No Bookmarks', 'Tap the bookmark at the top of a page to mark it.'],
        highlights: ['highlight', 'No Highlights', 'Touch and hold a word to highlight it or add a note.'],
    }
    const draw = () => {
        near.disconnect()
        waiting.clear()
        const all = kind() && marks()
        select.classList.toggle('gone', !all?.length)
        if (!all) return chapters()
        if (!all.length) {
            const [ic, title, text] = EMPTY[kind()]
            if (picked) pick(false)
            return list.replaceChildren(h('div.empty', iconEl(ic), h('h3', title), h('p', text)))
        }
        list.replaceChildren(...all.map(row))
        if (picked) paint()
    }

    /* choosing several */
    const select = button('listCheck', 'Select', () => { haptic(); pick(!picked) }, 'round')
    const every = h('button.every', { type: 'button', onclick: () => {
        haptic()
        const all = marks()
        picked = new Set(chosen().length < all.length ? all.map(keyOf) : [])
        paint()
    } })
    const act = (ic, label, f) => h('button.glass', { type: 'button', 'aria-label': label, title: label, onclick: () => { haptic(); f(chosen()) } }, iconEl(ic))
    const acts = h('div.select-bar', { role: 'toolbar', 'aria-label': 'Selected', inert: true },
        act('trash', 'Delete', all => remove(all)), act('share', 'Share', all => share(all)))
    const title = h('b', { dir: 'auto' }, rec.title), where = h('small')
    const paintTitle = () => {
        const { counts, page } = reader, n = chosen().length
        title.textContent = picked ? n ? `${n} Selected` : 'Select Items' : rec.title
        where.replaceChildren(...picked ? [] : counts ? ['Page ', h('span', `${page} of ${counts.total}`)] : [h('span', `${Math.round(reader.progress * 100)}%`)])
    }
    const paint = () => {
        for (const el of list.children) {
            const on = !!picked?.has(el.key)
            el.classList.toggle('picked', on)
            const hit = $('.hit', el)
            if (picked) { hit.setAttribute('role', 'checkbox'); hit.setAttribute('aria-checked', on) }
            else for (const a of ['role', 'aria-checked']) hit?.removeAttribute(a)
        }
        const n = chosen().length
        every.textContent = n && n === marks().length ? 'Deselect All' : 'Select All'
        for (const b of acts.children) b.disabled = !n
        paintTitle()
    }
    const choose = (m, el) => {
        haptic()
        if (!picked.delete(el.key)) picked.add(el.key)
        paint()
    }
    const pick = on => {
        picked = on ? new Set() : null
        s.panel.classList.toggle('picking', on)
        acts.classList.toggle('on', on)
        acts.inert = !on
        select.innerHTML = icon(on ? 'check' : 'listCheck')
        select.setAttribute('aria-label', on ? 'Done' : 'Select')
        select.title = on ? 'Done' : 'Select'
        select.classList.toggle('main', on)
        paint()
    }
    const remove = async all => {
        const what = kind(), n = all.length, notes = all.filter(m => m.note).length
        const message = [notes ? n === 1 ? 'Its note goes with it.' : notes === 1 ? 'One of them has a note.' : `${notes} of them have a note.` : '',
            db.sync ? n === 1 ? 'It is deleted on all your devices.' : 'They are deleted on all your devices.' : 'This can’t be undone.'].filter(Boolean).join(' ')
        if (!await dialog({ title: `Delete ${count(what, n)}?`, message, dark: style.dark,
            actions: [{ label: 'Cancel', cancel: true }, { label: 'Delete', danger: true }] }) || s.closed) return
        reader.removeMarks(what, all)
        if (picked) pick(false)
    }
    const share = async all => {
        const out = [rec.title, rec.author].filter(Boolean)
        let last = null
        for (const m of all) {
            const { page, chapter } = reader.whereIs(m.s, m.o ?? m.a)
            if (kind() === 'bookmarks') { out.push(...last === null ? [''] : [], `${chapter || m.text || rec.title}${page ? ` (p. ${page})` : ''}`); last = ''; continue }
            if (chapter !== last) out.push('', ...chapter ? [chapter, ''] : [])
            last = chapter
            out.push(`“${m.text ?? found.get(m)?.own ?? ''}”${page ? ` (p. ${page})` : ''}`)
            if (m.note) out.push(`   ${m.note}`)
        }
        const { shareText } = await import('./reader.js')
        shareText(out.join('\n'))
    }

    // more than once: rows that were never on the screen only have a guessed height, and move the others when they get their own
    const centre = (times = 4) => requestAnimationFrame(() => {
        $('.here', list)?.scrollIntoView({ block: 'center' })
        if (times > 1) centre(times - 1)
    })
    const show = i => {
        if (picked) pick(false)
        lastTab = i
        draw()
        s.body.scrollTop = 0
        centre()
    }
    const again = () => { draw(); paintTitle() }
    s = sheet({ title: rec.title, size: 'large', cls: 'contents', dark: style.dark, right: select,
        header: h('div.head', segmented(['Chapters', 'Bookmarks', 'Highlights'], lastTab, show, { label: 'Contents' })), body: list,
        onclose: () => {
            near.disconnect()
            for (const e of ['counted', 'marks']) reader.removeEventListener(e, again)
        } })
    s.back = () => picked && (pick(false), true) // going back ends choosing first
    s.bar.firstChild.append(every)
    $('.title', s.bar).replaceChildren(title, where)
    s.panel.append(acts)
    for (const e of ['counted', 'marks']) reader.addEventListener(e, again)
    again()
    centre()
    return s
}
