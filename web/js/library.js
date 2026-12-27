// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Library and Search tabs, covers and collections. Home is in home.js.
import { db, save, books, files, quietly } from './store.js'
import { sync } from './sync/sync.js'
import { arrange, reorder, inOrder } from './order.js'
import { lift, busy, held } from './carry.js'
import { editFinished } from './finished.js'
import { shareBooks } from './share.js'
import { deleteBooks } from './delete.js'
import { bindSelect, startSelect, endSelect, selecting, selectActs, dress } from './select.js'
import { collectionsPage, renewLists } from './collections.js'
import { many } from './goal.js'
import { renewCovers } from './importer.js'
import { spineRight, quote } from './direction.js'
import { $, h, fill, icon, iconEl, button, menu, ask, sheet, dialog, toast, notice, haptic, move, longPress } from './ui.js'

let app
export const byRecent = (a, b) => Math.max(b.opened, b.added) - Math.max(a.opened, a.added)
const collate = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })
const titleKey = b => (b.sortTitle || b.title).replace(/^(the|a|an|le|la|les|l['’]|un|une|der|die|das|ein|eine)\s+/i, '')
const authorKey = b => b.sortAuthor || (b.author || '').split(',')[0].trim().split(/\s+/).reverse().join(' ')
const SORTS = {
    recent: ['Recent', byRecent],
    title: ['Title', (a, b) => collate.compare(titleKey(a), titleKey(b))],
    author: ['Author', (a, b) => collate.compare(authorKey(a), authorKey(b)) || collate.compare(titleKey(a), titleKey(b))],
}
export const percent = b => Math.max(1, Math.round((b.progress ?? 0) * 100)) + '\u00a0%'
const status = b => b.finished ? h('span.tag', 'Finished') : !b.opened ? h('span.tag.new', 'NEW') : h('span.tag', percent(b))

/* -------------------------------- covers ------------------------------- */

export const coverEl = (b, cls = '') => {
    const src = b.cover && files.coverURL(b.id, b.cover)
    return h('div.cover' + (spineRight(b) ? '.from-right' : '') + (cls && '.' + cls), { 'data-id': b.id, style: { '--r': (b.h / b.w || 1.5).toFixed(4), '--glow': src ? `url("${src}")` : 'none' } },
        src ? h('img', { src, alt: '', decoding: 'async' }) : h('div.bare', { dir: 'auto', style: { '--c': b.color ?? '#555' } }, b.title))
}
/** Next to ••• for a book that is still in Google Drive; the ring fills while it downloads. */
export const cloud = b => {
    if (!b.cloud) return null
    const el = h('div.cloud', { role: 'img', 'aria-label': 'In Google Drive' }, iconEl('cloud'))
    const show = part => { el.classList.toggle('loading', part != null); el.style.setProperty('--p', part ?? 0) }
    show(sync.partOf(b.id))
    const f = e => el.isConnected ? e.detail.id === b.id && show(e.detail.part) : sync.removeEventListener('progress', f)
    setTimeout(() => sync.addEventListener('progress', f))
    return el
}
export const openable = (b, cls) => {
    const c = coverEl(b, cls)
    const btn = h('button.cover-btn', { type: 'button', 'aria-label': `Open ${b.title}`, onclick: () => app.openBook(b.id, c) }, c)
    longPress(btn, e => canMove(btn) ? carry(b, c, btn, e) : bookMenu(b, c))
    return btn
}
export const dots = b => h('button.dots', { type: 'button', 'aria-label': `More about ${b.title}`, html: icon('more'),
    onclick: e => { e.stopPropagation(); bookMenu(b, e.currentTarget) } })

/** The row under a cover. */
export const meta = b => h('div.meta', status(b), cloud(b), dots(b))

/** Only a file that is really in Drive may leave the device. */
const inDrive = b => !b.cloud && !!b.f?.e
const dropDownload = async b => {
    await files.removeDownload(b.id)
    b.cloud = b.away = true
    save()
}

/** What deleting means for these books, and what else can be done. inside: the reader's own collection they were chosen in */
const removeBox = (list, anchor, inside) => {
    const n = list.length, one = n === 1 && list[0], they = one ? 'it' : 'them'
    const there = list.filter(b => b.cloud || (sync.on && inDrive(b))).length, down = list.filter(b => !b.cloud && sync.on && inDrive(b))
    const lost = `Deleting ${they}${down.length ? ' everywhere' : ''} also deletes your highlights and notes.`
    const name = one && quote(one.title.length > 90 ? one.title.slice(0, 88).trim() + '…' : one.title)
    const where = one ? down.length ? `${name} is on this device and in Google Drive.` : `${name} is in Google Drive.`
        : there < n ? `${there} of them ${there === 1 ? 'is' : 'are'} in Google Drive, the others only on this device.`
            : down.length === n ? 'They are on this device and in Google Drive.'
                : down.length ? `They are in Google Drive, ${down.length} of them also on this device.` : 'They are in Google Drive.'
    ask({ anchor, title: one ? null : `Delete ${n} books?`,
        text: there ? `${where} ${lost}` : `${name || 'They'} and your highlights and notes will be deleted from this device.`,
        actions: [
            ...inside ? [{ label: 'Remove from Collection', action: () => {
                setInside(list, inside, false)
                tellInside(list, inside, false)
            } }] : [],
            ...down.length ? [{ label: one ? 'Remove Download' : `Remove ${many(down.length, 'Download')}`, action: async () => {
                for (const b of down) if (db.books[b.id] === b && inDrive(b)) await dropDownload(b)
                endSelect()
                app.refresh()
            } }] : [],
            { label: there ? 'Delete Everywhere' : one ? 'Delete Book' : `Delete ${n} Books`, danger: true, action: () => {
                endSelect(true)
                const files = deleteBooks(list)
                app.refresh()
                return files
            } }] })
}

/** Asks for a new title or author. Says whether there is one. */
const rename = async (b, key = 'title', label = 'Rename') => {
    const author = key === 'author'
    const text = await dialog({ title: author ? 'Author' : 'Rename Book', input: { value: b[key], max: 300, optional: author }, actions: [{ label: 'Cancel', cancel: true }, { label }] })
    if (text == null) return false
    if (text !== b[key]) {
        b[key] = text
        b[author ? 'sortAuthor' : 'sortTitle'] = ''
        save()
        app.refresh()
        renewCovers().then(any => any && app.refresh())
    }
    return true
}

/* these take one book or several */
const setWant = (list, on) => { for (const b of list) b.want = on; save(); app.refresh() }
const setFinished = (list, on) => {
    for (const b of list) {
        if (!!b.finished === on) continue // the day it was finished stays
        if (on) { b.finished = Date.now(); b.want = false; b.opened ||= Date.now() } else { b.finished = null; b.progress = Math.min(b.progress, .99) }
    }
    save()
    app.refresh()
}
const setInside = (list, c, on) => {
    const ids = list.map(b => b.id).filter(id => c.books.includes(id) !== on)
    // put in again, a book is new there: in front of the reader's own order
    if (on && c.order?.some(x => ids.includes(x))) quietly(() => { c.order = c.order.filter(x => !ids.includes(x)) })
    c.books = [...on ? ids : [], ...c.books.filter(x => !ids.includes(x))]
    save()
    app.refresh()
}
const tell = (on, added, removed) => notice(on ? 'listCheck' : 'listMinus', on ? 'Added' : 'Removed', on ? added : removed)
/** "It's …" for one book, "3 books are …" for several. */
const says = (list, now, before) => list.length === 1 ? [`It’s ${now}`, `It’s ${before}`] : [`${list.length} books are ${now}`, `${list.length} books are ${before}`]
const tellWant = (list, on) => tell(on, ...says(list, 'on your Want to Read list now.', 'no longer on your Want to Read list.'))
const tellInside = (list, c, on) => tell(on, ...says(list, `in ${quote(c.name)} now.`, `no longer in ${quote(c.name)}.`))

export const bookMenu = (b, cover) => {
    // held on its cover, the book has the same menu in the same place
    const anchor = cover.closest('.cell, .book-row, .go-card')?.querySelector('.dots') ?? cover
    return menu({ anchor, middle: true, roomy: true, cls: 'book', items: [
        { row: [{ icon: 'shareFill', label: 'Share', action: () => shareBooks([b], app) },
            { icon: b.want ? 'minusFill' : 'plusFill', label: b.want ? 'Remove from List' : 'Want to Read', name: b.want ? 'Remove from Want to Read' : null,
                action: () => { setWant([b], !b.want); tellWant([b], b.want) } }] }, '-',
        { icon: 'listAdd', label: 'Add to Collection', action: () => collectionPicker([b]) },
        { icon: b.finished ? 'minusRound' : 'done', label: b.finished ? 'Mark as Still Reading' : 'Mark as Finished', action: () => setFinished([b], !b.finished) },
        b.finished ? { icon: 'calendar', label: 'Edit Finished Date', action: () => editFinished(b, () => app.refresh()) } : null, '-',
        { icon: 'rename', label: 'Rename…', action: () => rename(b) },
        { icon: 'info', label: 'Book Details', action: () => details(b) }, '-',
        { icon: 'trash', label: 'Remove…', danger: true, action: () => removeBox([b], anchor) },
        ...canMove(anchor) ? [[-1, 'Move Earlier'], [1, 'Move Later']].map(([by, label]) => ({ label, hidden: true, action: () => step(b, by) })) : [],
    ] })
}

const details = b => {
    const facts = [['Author', b.author], ['Translator', b.translator], ['Series', b.series?.name && b.series.name + (b.series.position ? ` · ${b.series.position}` : '')],
        ['Publisher', b.publisher], ['Published', b.published?.slice(0, 10)], ['Language', langName(b.lang)],
        ['Size', b.size > 1e6 ? (b.size / 1e6).toFixed(1) + ' MB' : amount(b.size)],
        ['Added', new Date(b.added).toLocaleDateString(undefined, { dateStyle: 'medium' })]].filter(f => f[1])
    const s = sheet({ title: 'Book Details', size: 'large',
        right: button('pencil', 'Edit title and author', async () => {
            if (await rename(b, 'title', 'Next')) await rename(b, 'author', 'Save')
            s.close()
        }, 'round.fill'),
        body: h('div.pad.center', h('div.detail-cover', coverEl(b)), h('h2', { dir: 'auto' }, b.title), h('p.quiet', { dir: 'auto' }, b.author || 'Unknown author'),
            h('button.wide.main', { type: 'button', onclick: () => { s.close(); app.openBook(b.id) } }, b.opened ? 'Continue Reading' : 'Read'),
            b.about ? h('p.about', { dir: 'auto' }, b.about) : null,
            h('div.card.facts', facts.map(([k, v]) => h('div.set-row', h('span', k), h('em', { dir: 'auto' }, v))))) })
}
const amount = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? Math.round(n / 1e6) + ' MB' : Math.round(n / 1e3) + ' KB'
const langName = code => {
    if (!code) return ''
    try { return new Intl.DisplayNames(undefined, { type: 'language' }).of(code) } catch { return code }
}

/* ------------------------------ collections ---------------------------- */

/** Unfinished books, the one opened last first. Home shows three of them. */
export const reading = () => books().filter(b => b.opened && !b.finished).sort((a, b) => b.opened - a.opened)
/** Every other book that was ever opened. */
export const previous = () => {
    const shown = reading().slice(0, 3)
    return books().filter(b => b.opened && !shown.includes(b)).sort((a, b) => b.opened - a.opened)
}
export const inCollection = id => id === 'want' ? books().filter(b => b.want)
    : id === 'finished' ? books().filter(b => b.finished)
    : id === 'previous' ? previous()
    : id === 'downloaded' ? books().filter(b => !b.cloud)
        : (db.collections.find(c => c.id === id)?.books ?? []).map(x => db.books[x]).filter(Boolean)
const collectionName = id => ({ want: 'Want to Read', finished: 'Finished', previous: 'Previous', downloaded: 'Downloaded' })[id] ?? db.collections.find(c => c.id === id)?.name ?? 'Library'

export const newCollection = async (list = []) => {
    const name = await dialog({ title: 'New Collection', input: { placeholder: 'Name' }, actions: [{ label: 'Cancel', cancel: true }, { label: 'Create' }] })
    if (!name) return null
    const c = { id: 'c' + Date.now().toString(36), name, books: list.map(b => b.id) }
    db.collections.push(c)
    save()
    app.refresh()
    return c
}
/** The lists as in Collections; a tap puts the books in or takes them out again. */
const collectionPicker = chosen => {
    const list = h('div.lists')
    // checked when all of the books are in it, pale when only some are: then a tap puts in the others
    const row = (ic, name, n, has, act) => {
        const k = has ? chosen.filter(has).length : 0, all = k === chosen.length
        return h('button.list-row', { type: 'button', disabled: !act, 'aria-pressed': act ? all ? 'true' : k ? 'mixed' : 'false' : null, onclick: () => { haptic(); act(!all); paint() } },
            iconEl(ic), h('span', { dir: 'auto' }, name), n ? h('em', String(n)) : null, h('i' + (all ? '' : '.some'), k ? iconEl('check') : null))
    }
    const paint = () => {
        const at = list.contains(document.activeElement) ? [...list.querySelectorAll('button')].indexOf(document.activeElement) : -1
        fill(list,
            h('div.list-card',
                row('star', 'Want to Read', inCollection('want').length, b => b.want, on => { setWant(chosen, on); tellWant(chosen, on) }),
                row('done', 'Finished', inCollection('finished').length, b => b.finished, on => { setFinished(chosen, on); tell(on, ...says(chosen, 'marked as finished now.', 'no longer marked as finished.')) }),
                // nobody can put a book in or out of these
                row('book', 'Books', books().length),
                sync.on ? row('cloudDown', 'Downloaded', inCollection('downloaded').length) : null),
            h('div.list-card.own', inOrder(db).map(c => row('lines', c.name, inCollection(c.id).length, b => c.books.includes(b.id), on => {
                setInside(chosen, c, on)
                tellInside(chosen, c, on)
            })), h('button.list-row', { type: 'button', onclick: async () => {
                const c = await newCollection(chosen)
                if (!c) return
                paint()
                tellInside(chosen, c, true)
            } }, iconEl('add'), h('span', 'New Collection…'))))
        list.querySelectorAll('button')[at]?.focus({ preventScroll: true })
    }
    paint()
    const s = sheet({ title: 'Add to Collection', size: 'large', cls: 'lists-page', left: h('span'), right: button('close', 'Close', () => s.close()), body: list })
}

/* -------------------------------- library ------------------------------ */

let filter = null
export const openList = () => filter
export const openCollection = id => {
    endSelect(true)
    filter = id
    app.showTab('library')
    drawLibrary()
    $('#library').scrollTo(0, 0)
    move($('#library .content'), [{ opacity: 0, transform: `translateX(${id ? 40 : -40}px)` }, { opacity: 1, transform: 'none' }], { spring: [.4, .95] })
        .finished.then(a => a.cancel()).catch(() => {})
}
export const libraryBack = () => { if (endSelect()) return true; if (!filter) return false; openCollection(null); return true }

export const emptyShelf = (title, text) => h('div.empty', iconEl('books'), h('h3', title), h('p', text),
    h('button.wide.main', { type: 'button', onclick: () => app.pick() }, iconEl('plus'), 'Add EPUB Files'))

/* A collection of the reader's own can be sorted by hand without touching the library. Until it is,
   it goes by the library's choice, as every list does. */
const own = () => db.collections.find(c => c.id === filter)
const sorting = () => {
    const { sort, sorts } = db.prefs
    return !own() ? sort : sorts[filter] ?? (sort === 'manual' ? 'recent' : sort)
}
const shown = () => {
    const list = filter ? inCollection(filter) : books(), sort = sorting()
    if (sort !== 'manual') return list.sort(SORTS[sort]?.[1] ?? byRecent)
    return own() ? arrange(list, own().order) : arrange(list, db.order, (a, b) => b.added - a.added)
}
const sortBy = k => {
    // by hand starts with what is on the screen; an order made before comes back
    if (k === 'manual' && !(own() ?? db).order) {
        if (own()) own().order = shown().map(b => b.id)
        else db.order = books().sort(SORTS[db.prefs.sort]?.[1] ?? byRecent).map(b => b.id)
    }
    if (own()) db.prefs.sorts[filter] = k
    else db.prefs.sort = k
    save()
    drawLibrary()
}
const putInOrder = ids => {
    const c = own()
    if (c) c.order = reorder(c.books, c.order, ids)
    else db.order = reorder(arrange(books(), db.order, (a, b) => b.added - a.added).map(b => b.id), db.order, ids)
    save()
}
const canMove = el => sorting() === 'manual' && !!el.closest('#library')
const carry = (b, cover, btn, e) => {
    const cells = [...$('#library').querySelectorAll('[data-book]')], item = btn.closest('[data-book]')
    lift({ e, root: $('#library'), grip: btn, cells, item, look: db.prefs.view === 'list' ? item : cover,
        open: () => bookMenu(b, cover), done: list => putInOrder(list.map(c => c.dataset.book)) })
}
const step = (b, by) => {
    const ids = shown().map(x => x.id), i = ids.indexOf(b.id), to = i + by
    if (i < 0 || to < 0 || to >= ids.length) return toast(by < 0 ? 'Already the first book' : 'Already the last book')
    ids.splice(to, 0, ...ids.splice(i, 1))
    putInOrder(ids)
    drawLibrary()
    $(`#library [data-book="${b.id}"] .dots`)?.focus()
    toast(`Place ${to + 1} of ${ids.length}`)
}

/** Books whose file can leave this device: not the open one, and none that is still on its way to Drive. */
const removable = () => books().filter(b => inDrive(b) && b.f.c && app.showing !== b.id)
const removeDownloads = (icon, label, list, anchor) => {
    const n = list.length
    return { icon, label, off: !n, sub: `${n} ${n === 1 ? 'book' : 'books'}${n ? ', ' + amount(list.reduce((sum, b) => sum + (b.size || 0), 0)) : ''}`, action: () => ask({ anchor,
        text: `${n === 1 ? 'It stays' : 'They stay'} in Google Drive with your highlights and notes.`,
        actions: [{ label: n === 1 ? 'Remove Download' : `Remove ${n} Downloads`, action: async () => {
            let gone = 0
            for (const b of list) if (db.books[b.id] === b && removable().includes(b)) { await dropDownload(b); gone++ }
            app.refresh()
            toast(gone === 1 ? 'Download removed' : `${gone} downloads removed`, 'done')
        } }] }) }
}

const viewMenu = anchor => {
    const { view } = db.prefs, sort = sorting(), down = sync.on ? removable() : []
    const look = v => { db.prefs.view = v; save(); drawLibrary() }
    menu({ anchor, morph: true, roomy: true, items: [
        ...shown().length ? [{ icon: 'done', label: 'Select', action: startSelect }, '-'] : [],
        { icon: 'grid', label: 'Grid', checked: view === 'grid', action: () => look('grid') },
        { icon: 'rows', label: 'List', checked: view === 'list', action: () => look('list') }, '-',
        { heading: 'Sort by' },
        ...[...Object.entries(SORTS).map(([k, [label]]) => [k, label]), ['manual', 'Manual']].map(([k, label]) => ({ label, checked: sort === k, action: () => sortBy(k) })),
        ...down.length ? ['-', { icon: 'trash', label: 'Remove Downloads', items: [
            removeDownloads('done', 'Finished Books', down.filter(b => b.finished), anchor), removeDownloads('books', 'All Books', down, anchor)] }] : [],
    ] })
}

const acts = () => selecting() ? selectActs() : h('div.acts', button('add', 'Add EPUB files', () => app.pick()), button('lines', 'Collections', () => collectionsPage(app), 'round.glass.to-lists'),
    button('more', 'View options', e => viewMenu(e.currentTarget), 'round.glass.more'))

export const drawLibrary = () => {
    if (busy(drawLibrary)) return
    const root = $('#library'), list = shown()
    root.classList.toggle('inside', !!filter)
    const head = h('header', filter ? button('left', 'Back to library', () => openCollection(null), 'round.glass.back') : null,
        acts())
    let body
    if (!list.length) body = filter ? h('div.empty', iconEl('folder'), h('h3', 'Nothing here yet'), h('p', filter === 'downloaded' ? 'Books you open are downloaded to this device.' : 'Use the ⋯ button under a book to add it.'))
        : emptyShelf('Your library is empty', 'Add EPUB files from this device. They stay on it, and open without a connection.')
    else if (db.prefs.view === 'list') body = h('div.rows', list.map(b => {
        const r = h('div.book-row', { 'data-book': b.id }, openable(b), h('button.info', { type: 'button', onclick: () => app.openBook(b.id, $('.cover', r)) },
            h('b', { dir: 'auto' }, b.title), h('span', { dir: 'auto' }, b.author || 'Unknown author'), status(b)), cloud(b), dots(b))
        return r
    }))
    else body = h('div.shelf', list.map(b => h('div.cell', { 'data-book': b.id }, openable(b), meta(b))))
    // a finger that carries a book must not scroll the page; elsewhere the browser need not ask first
    if (sorting() === 'manual') body.addEventListener('touchmove', e => { if (held()) e.preventDefault() }, { passive: false })
    fill(root, h('h1', filter ? collectionName(filter) : 'Library'), head, h('div.content', body))
    dress()
    renewLists()
    app.edge(root)
}

/* ---------------------------------- search ----------------------------- */

export const drawSearch = () => {
    const root = $('#search')
    if (root.firstChild) return
    const input = h('input', { type: 'search', dir: 'auto', placeholder: 'Titles, authors, notes', autocomplete: 'off', spellcheck: false, 'aria-label': 'Search your library' })
    const clear = h('button.clear', { type: 'button', hidden: true, 'aria-label': 'Clear', html: icon('clear'), onclick: () => { input.value = ''; run(); input.focus() } })
    const out = h('div.content')
    const norm = s => (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    const run = () => {
        const q = norm(input.value.trim())
        clear.hidden = !q
        if (!q) return fill(out, h('p.quiet.center', `${books().length} ${books().length === 1 ? 'book' : 'books'} in your library`))
        const words = q.split(/\s+/)
        const hits = books().filter(b => { const t = norm([b.title, b.author, b.series?.name, b.translator].join(' ')); return words.every(w => t.includes(w)) }).sort(byRecent)
        const notes = books().flatMap(b => (b.highlights ?? []).filter(x => norm(x.text + ' ' + (x.note ?? '')).includes(q)).map(x => ({ b, x }))).slice(0, 40)
        fill(out, 
            hits.length ? h('div.rows', hits.map(b => {
                const r = h('div.book-row', openable(b), h('button.info', { type: 'button', onclick: () => app.openBook(b.id, $('.cover', r)) },
                    h('b', { dir: 'auto' }, b.title), h('span', { dir: 'auto' }, b.author || 'Unknown author'), status(b)), cloud(b), dots(b))
                return r
            })) : null,
            notes.length ? h('section', h('div.sec-head', h('h2', 'Highlights & Notes')), h('div.rows', notes.map(({ b, x }) =>
                h('button.note-hit', { type: 'button', onclick: () => app.openBook(b.id, null, x) }, h('p', { dir: 'auto' }, x.text), x.note ? h('p.own', { dir: 'auto' }, x.note) : null, h('small', { dir: 'auto' }, b.title))))) : null,
            hits.length || notes.length ? null : h('div.empty', iconEl('search'), h('h3', 'No results'), h('p', `Nothing in your library matches ${quote(input.value.trim())}.`)))
    }
    input.addEventListener('input', run)
    root.append(h('header', h('h1', 'Search')), h('label.field', iconEl('search'), input, clear), out)
    root.refresh = run
    run()
    app.edge(root)
}

export const bind = a => {
    app = a
    bindSelect({ shown, acts, remove: (list, anchor) => removeBox(list, anchor, own()), addTo: collectionPicker, share: list => shareBooks(list, app) })
}
