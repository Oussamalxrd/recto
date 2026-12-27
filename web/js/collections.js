// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The page with all lists: the ready-made ones, and the reader's own, which can be edited here.
import { db, save, books } from './store.js'
import { sync } from './sync/sync.js'
import { inOrder } from './order.js'
import { many } from './goal.js'
import { lift, busy } from './carry.js'
import { inCollection, newCollection, openCollection, openList } from './library.js'
import { $, h, fill, iconEl, button, menu, ask, sheet, dialog, toast, haptic, move } from './ui.js'

let page = null // while it is open: { paint }
/** News from another device, or a book that was added: the page shows it too. */
export const renewLists = () => page?.paint()

const theButton = () => $('#library .acts .to-lists')
const mine = id => db.collections.find(c => c.id === id)

/** A row that comes or goes takes its height along. */
const fold = async (el, away) => {
    el.folding?.cancel()
    el.hidden = false
    el.style.overflow = 'hidden'
    const full = { height: el.offsetHeight + 'px', opacity: 1 }, none = { height: 0, minHeight: 0, paddingBlock: 0, opacity: 0 }
    const a = el.folding = move(el, away ? [full, none] : [none, full], { duration: 280, easing: 'cubic-bezier(.3,.8,.3,1)' })
    try { await a.finished } catch { return }
    el.hidden = away
    el.style.overflow = ''
    a.cancel()
}

export const collectionsPage = app => {
    if (page) return
    const byKey = document.activeElement?.matches?.(':focus-visible')
    const list = h('div.lists'), own = h('div.own-rows'), card = h('div.list-card.own', { role: 'group', 'aria-label': 'My Collections' })
    let editing = false, waiting = false, last = ''

    const go = id => { s.close(); openCollection(id) }
    const row = (ic, name, id, act = () => go(id)) => {
        const n = id ? inCollection(id).length : books().length
        return h('button.list-row', { type: 'button', 'aria-label': `${name}, ${many(n, 'book')}`, onclick: act },
            h('div.lead', iconEl(ic), h('span', { dir: 'auto' }, name)), h('div.tail', n ? h('em', String(n)) : null, iconEl('right')))
    }
    const ownRow = (c, i, all) => {
        const main = row('lines', c.name, c.id, () => editing ? rename(c.id) : go(c.id)), label = main.getAttribute('aria-label')
        const grip = h('button.grip', { type: 'button', 'aria-label': `Move “${c.name}”, place ${i + 1} of ${all.length}`, 'data-nodrag': '' })
        const el = h('div.own-row', { 'data-list': c.id }, h('button.minus', { type: 'button', 'aria-label': `Delete “${c.name}”`, onclick: e => remove(c.id, e.currentTarget) }), main, grip)
        el.say = () => main.setAttribute('aria-label', editing ? `Rename “${c.name}”` : label)
        el.say()
        byHand(el, grip, c.id)
        return el
    }
    const add = h('button.list-row.new', { type: 'button', onclick: async () => {
        const c = await newCollection()
        if (c) fold(own.lastChild, false)
        add.focus({ preventScroll: true })
    } }, iconEl('add'), h('span', 'New Collection…'))

    /** Draws the lists again, but only if something about them is new. */
    const paint = () => {
        if (waiting || busy(paint)) return
        const now = JSON.stringify([inOrder(db).map(c => [c.id, c.name, inCollection(c.id).length]), books().length,
            ...['want', 'finished', 'downloaded'].map(id => inCollection(id).length), sync.on])
        if (now === last) return
        last = now
        const all = [...list.querySelectorAll('button')], at = all.indexOf(document.activeElement)
        fill(own, inOrder(db).map(ownRow))
        if (!card.firstChild) card.append(own, h('div.new-box', add))
        fill(list, h('div.list-card', row('star', 'Want to Read', 'want'), row('done', 'Finished', 'finished'), row('book', 'Books', null),
            sync.on ? row('cloudDown', 'Downloaded', 'downloaded') : null), card)
        if (at >= 0) list.querySelectorAll('button')[at]?.focus({ preventScroll: true })
        s.panel.classList.toggle('none-own', !own.firstChild)
        if (!own.firstChild) edit(false)
    }

    const edit = on => {
        if (editing === on) return
        editing = on
        const held = [change, done].includes(document.activeElement)
        s.panel.classList.toggle('editing', on)
        done.setAttribute('aria-label', done.title = on ? 'Done' : 'Close')
        for (const el of own.children) el.say()
        if (held) (on || !own.firstChild ? done : change).focus({ preventScroll: true })
    }

    const rename = async id => {
        const name = await dialog({ title: 'Rename Collection', input: { value: mine(id)?.name }, actions: [{ label: 'Cancel', cancel: true }, { label: 'Rename' }] })
        const c = mine(id)
        if (name && c && name !== c.name) {
            c.name = name
            save()
            app.refresh()
        }
        if (byKey) $(`[data-list="${id}"] .list-row`, own)?.focus({ preventScroll: true })
    }
    const remove = (id, anchor) => ask({ anchor, text: 'The books stay in your library.', actions: [{ label: 'Delete Collection', danger: true, action: async () => {
        const el = $(`[data-list="${id}"]`, own), next = el?.nextSibling ?? el?.previousSibling
        db.collections = db.collections.filter(c => c.id !== id)
        save()
        waiting = true
        if (openList() === id) openCollection(null)
        else app.refresh()
        if (el) await fold(el, true)
        waiting = false
        paint()
        if (byKey) ($(`[data-list="${next?.dataset.list}"] .minus`, own) ?? done).focus({ preventScroll: true })
    } }] })

    const putInOrder = ids => {
        db.lists = ids
        save()
        app.refresh()
    }
    const step = (id, by) => {
        const ids = inOrder(db).map(c => c.id), i = ids.indexOf(id), to = i + by
        if (i < 0 || to < 0 || to >= ids.length) return
        ids.splice(to, 0, ...ids.splice(i, 1))
        putInOrder(ids)
        $(`[data-list="${id}"] .grip`, own)?.focus({ preventScroll: true })
        $(`[data-list="${id}"]`, own)?.scrollIntoView({ block: 'nearest' })
        toast(`Place ${to + 1} of ${ids.length}`)
    }
    /** The handle: dragged by a finger, with the arrow keys, or from a small menu for who can do neither. */
    const byHand = (el, grip, id) => {
        let dropped = 0
        grip.addEventListener('pointerdown', e => {
            if (e.button) return
            const start = ev => {
                if (ev.pointerId !== e.pointerId || Math.abs(ev.clientY - e.clientY) < 3) return
                off()
                if (own.children.length < 2 || busy()) return
                haptic()
                lift({ e, root: s.body, grip, cells: [...own.children], item: el, look: el, cls: 'own-hand', upright: true, done: cells => {
                    dropped = performance.now()
                    const ids = cells.map(c => c.dataset.list)
                    if (ids.join() !== inOrder(db).map(c => c.id).join()) putInOrder(ids)
                } })
            }
            const off = () => { removeEventListener('pointermove', start, true); for (const t of ['pointerup', 'pointercancel']) removeEventListener(t, off, true) }
            addEventListener('pointermove', start, true)
            for (const t of ['pointerup', 'pointercancel']) addEventListener(t, off, true)
        })
        grip.addEventListener('keydown', e => {
            const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]
            if (!by) return
            e.preventDefault()
            step(id, by)
        })
        grip.addEventListener('click', () => {
            if (performance.now() - dropped < 300) return // the mouse has let go of it
            const ids = inOrder(db).map(c => c.id), i = ids.indexOf(id)
            menu({ anchor: grip, width: 190, items: [{ label: 'Move Up', off: !i, action: () => step(id, -1) }, { label: 'Move Down', off: i === ids.length - 1, action: () => step(id, 1) }] })
        })
    }

    const change = h('button.edit-pill', { type: 'button', onclick: () => edit(true) }, 'Edit')
    const done = button('close', 'Close', () => editing ? edit(false) : s.close())
    done.append(iconEl('check'))
    const s = sheet({ title: 'Collections', size: 'large', cls: 'lists-page.all-lists', left: h('span'), right: h('div.heads', change, done), body: list, grow: theButton,
        onopen: () => s.panel.classList.add('ready'),
        onclose: () => { page = null; if (byKey) setTimeout(() => theButton()?.focus({ preventScroll: true })) } })
    s.back = () => editing && (edit(false), true) // going back ends editing first
    page = { paint }
    paint()
    if (byKey) $('.list-row', list).focus({ preventScroll: true })
}
