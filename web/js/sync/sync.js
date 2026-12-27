// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Keeps this device in step with the person's other devices through a "Recto" folder
// in their own Google Drive:
//
//   Recto/Author - Title.epub       the books
//   Recto/Data/<id>.webp            covers, so the shelf is complete before the books are
//   Recto/Data/Recto on ….json      one file per device: places, highlights, collections …
//
// Drive finds the files by the labels (appProperties) Recto gives them, not by name, so
// the person may rename or move them.
import { db, save, flush, files, adding, changes, combine, quietly } from '../store.js'
import { write, newDevice, renewDevice } from './state.js'
import { drive, available, DriveError } from './drive.js'
import { arrived, renewCovers } from '../importer.js'
import { me } from '../me.js'

export { available }
const ABOUT = '/drive/v3/about?fields=user(displayName,emailAddress,photoLink)'
const LARGE = 20e6 // bytes; larger books wait for Wi-Fi
const FOLDER = 'application/vnd.google-apps.folder'
const sha256 = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
    .map(b => b.toString(16).padStart(2, '0')).join('')
const q = o => new URLSearchParams(o).toString()
const has = (key, value) => `appProperties has { key='${key}' and value='${value}' }`
export const fileName = (...parts) => parts.filter(Boolean).join(' - ').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) + '.epub'
const list = () => Object.values(db.books)

export const sync = new class extends EventTarget {
    /** off | working | idle | offline | signin | full | error */
    state = 'off'
    message = ''
    step = null         // { up, n, of } while books are moving
    waiting = 0         // large books that wait for Wi-Fi
    #run = null
    #again = false
    #timer = 0
    #due = Infinity
    #errors = 0
    #look = false       // check whether the books are still in Drive
    #loading = new Map()
    app = null          // { refresh(), reader, removed(book), photo(link, still) }

    get on() { return available && !!db.sync }
    get account() { return db.sync }

    #tell(state, message = '') {
        this.state = state
        this.message = message
        this.dispatchEvent(new Event('change'))
    }

    start(app) {
        this.app = app
        if (!available) return
        changes.addEventListener('change', () => this.soon(app.reader.book ? 45 : 3))
        addEventListener('online', () => this.soon(1))
        // the other device may be reading on right now
        setInterval(() => document.hidden || this.soon(0), 150000)
        if (this.on) { this.#tell('idle'); this.soon(.5) }
    }

    /** Runs within so many seconds, unless something sooner is planned already. */
    soon(seconds) {
        if (!this.on) return
        const due = Date.now() + seconds * 1000
        if (due >= this.#due) return
        clearTimeout(this.#timer)
        this.#due = due
        this.#timer = setTimeout(() => this.now(), seconds * 1000)
    }

    /* ------------------------------ account ----------------------------- */

    /** Call from a tap: a browser only opens Google's window then. */
    async signIn() {
        const known = db.sync
        await drive.signIn(known?.email, true)
        const { user } = JSON.parse(await drive.text('GET', ABOUT))
        if (!known || known.email !== user.emailAddress) {
            const other = db.lastAccount && db.lastAccount !== user.emailAddress
            quietly(() => {
                db.device ??= newDevice()
                if (other) { // another account's files are out of reach
                    for (const b of list()) delete b.f
                    db.logs = {}
                    db.device = newDevice()
                }
            })
            db.sync = { email: user.emailAddress, name: user.displayName ?? '', seen: {}, sent: [], done: null, own: null, trash: [], last: 0 }
            db.lastAccount = user.emailAddress
            me.forgetGoogle()
        }
        flush()
        this.now()
    }

    async signOut() {
        const { email } = db.sync
        if (this.state !== 'signin') await Promise.race([this.now(), new Promise(r => setTimeout(r, 6000))])
        clearTimeout(this.#timer)
        this.#due = Infinity
        quietly(() => {
            renewDevice(db) // the file in Drive keeps counting this device's reading time
            for (const b of list()) if (b.cloud) delete db.books[b.id]
        })
        db.lastAccount = email
        db.sync = null
        me.forgetGoogle()
        flush()
        drive.signOut()
        this.#tell('off')
        this.app.refresh()
    }

    /* -------------------------------- a run ----------------------------- */

    now() {
        if (!this.on) return Promise.resolve()
        clearTimeout(this.#timer)
        this.#due = Infinity
        if (this.#run) { this.#again = true; return this.#run }
        return this.#run = this.#cycle().finally(() => {
            this.#run = null
            if (this.#again) { this.#again = false; this.soon(2) }
        })
    }

    async #cycle() {
        const account = db.sync
        const gone = () => { if (db.sync !== account) throw new DriveError(-2, 'signed out') }
        this.#tell('working')
        try {
            await this.#pull(gone)
            this.#photo(account) // now, because the key is fresh; two that ask for a new one get in each other's way
            await this.#push(gone)
            await this.#move(gone)
            await this.#push(gone)
            this.#errors = 0
            account.last = Date.now()
            save()
            this.#tell('idle')
        } catch (e) {
            if (db.sync !== account) return
            const kind = e instanceof DriveError ? e.kind : 'other'
            if (kind === 'other') console.warn('sync', e)
            this.#tell(kind === 'offline' || kind === 'signin' || kind === 'full' ? kind : 'error',
                kind === 'setup' ? 'Google sign-in is not set up for this version' : kind === 'busy' ? 'Google Drive is busy' : kind === 'other' || kind === 'missing' ? 'Something went wrong' : '')
            if (kind !== 'signin' && kind !== 'setup') this.soon(Math.min(1800, 20 * 2 ** this.#errors++))
        } finally {
            this.step = null
        }
    }

    /** The photo of the account, looked for once a day. Nothing waits for it. */
    async #photo(account) {
        if (!this.app.photo || Math.abs(Date.now() - me.asked) < 86400e3) return
        const still = () => db.sync === account
        try {
            const { user } = JSON.parse(await drive.text('GET', ABOUT))
            if (still()) await this.app.photo(user.photoLink, still)
        } catch (e) {
            if (['offline', 'signin', 'busy'].includes(e.kind)) return // with the next run
            console.warn('photo', e)
        }
        if (still()) me.set({ asked: Date.now() })
    }

    async #list(query, fields) {
        const out = []
        let page
        do {
            const r = JSON.parse(await drive.text('GET', '/drive/v3/files?' + q({ q: `trashed=false and ${query}`, pageSize: 1000, orderBy: 'createdTime',
                fields: `nextPageToken,files(id,appProperties,${fields})`, ...page && { pageToken: page } })))
            out.push(...r.files)
            page = r.nextPageToken
        } while (page)
        return out
    }

    /** Reads the other devices' files that have changed since the last time. */
    async #pull(gone) {
        const { sync } = db
        const states = await this.#list(has('kind', 'state'), 'sha256Checksum,modifiedTime')
        gone()
        let own = null
        const news = { shelf: false, removed: [], places: new Set(), marks: new Set() }
        for (const f of states) {
            const sum = f.sha256Checksum ?? f.modifiedTime
            if (f.appProperties.device === db.device) {
                if (!f.sha256Checksum || sync.sent.includes(sum)) { own ??= f.id; continue }
                // a second phone set up from this one's backup writes to the same file: part ways
                quietly(() => renewDevice(db))
                own = sync.done = null
                sync.sent = []
            }
            if (sync.seen[f.id] === sum) continue
            let r
            try { r = combine(JSON.parse(await drive.text('GET', `/drive/v3/files/${f.id}?alt=media`))) } catch (e) {
                if (e instanceof DriveError && e.kind !== 'missing') throw e
                console.warn('unreadable device file', e)
            }
            gone()
            sync.seen[f.id] = sum
            if (!r) continue
            news.shelf ||= r.shelf
            news.removed.push(...r.removed)
            r.places.forEach(id => news.places.add(id))
            r.marks.forEach(id => news.marks.add(id))
        }
        // this device's file is gone: the folder was deleted, and the books probably with it
        this.#look ||= !!sync.own && !own
        sync.own = own
        for (const id of Object.keys(sync.seen)) if (!states.some(f => f.id === id)) delete sync.seen[id]
        for (const b of news.removed) if (!db.books[b.id]) { await this.app.removed(b); await files.remove(b.id) }
        save()
        const { reader } = this.app, open = reader.book && reader.rec.id
        if (open && news.marks.has(open)) reader.marksArrived()
        if (open && news.places.has(open)) reader.follow()
        if (news.shelf) {
            this.app.refresh()
            renewCovers().then(any => any && this.app.refresh()) // a book may have a new name
        }
    }

    /** Writes this device's file, if it would say anything new. */
    async #push(gone) {
        const { sync } = db
        flush() // dates the latest changes
        const name = `Recto on ${globalThis.Native ? 'Android' : 'the web'} (${db.device.slice(0, 4)}).json`
        const text = JSON.stringify(write(db, name)), sum = await sha256(text)
        if (sync.own && sync.done === sum) return
        // noted before sending: if the answer is lost, the file is still known as this device's own
        sync.sent = [...sync.sent.filter(s => s !== sum).slice(-3), sum]
        flush()
        if (sync.own) try {
            await drive.text('PATCH', `/upload/drive/v3/files/${sync.own}?uploadType=media&fields=id`, text)
        } catch (e) { if (e.kind !== 'missing') throw e; sync.own = null }
        if (!sync.own) {
            const meta = { name, mimeType: 'application/json', parents: [(await this.#folders()).data], appProperties: { kind: 'state', device: db.device } }
            const edge = 'recto' + newDevice()
            sync.own = JSON.parse(await drive.text('POST', '/upload/drive/v3/files?uploadType=multipart&fields=id',
                `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${edge}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${edge}--`,
                `multipart/related; boundary=${edge}`)).id
        }
        gone()
        sync.done = sum
        save()
    }

    async #folders() {
        const found = await this.#list(`mimeType='${FOLDER}'`, 'parents')
        const make = async (name, kind, parent) => JSON.parse(await drive.text('POST', '/drive/v3/files?fields=id',
            JSON.stringify({ name, mimeType: FOLDER, appProperties: { kind }, ...parent && { parents: [parent] } }))).id
        const of = kind => found.find(f => f.appProperties?.kind === kind)?.id
        const root = of('root') ?? await make('Recto', 'root')
        return { root, data: of('data') ?? await make('Data', 'data', root) }
    }

    /* ------------------------------- books ------------------------------ */

    #size(b) { return b.size > LARGE && db.prefs.wifiOnly !== false && drive.metered }

    #books() { return this.#list(`(${has('kind', 'book')} or ${has('kind', 'cover')})`, 'size') }

    async #move(gone) {
        const { sync } = db
        while (sync.trash.length) {
            try { await drive.text('PATCH', `/drive/v3/files/${sync.trash[0]}?fields=id`, '{"trashed":true}') }
            catch (e) { if (!['missing', 'other'].includes(e.kind)) throw e }
            gone()
            sync.trash.shift()
            save()
        }
        if (this.#look) {
            const there = new Set((await this.#books()).map(f => f.id))
            gone()
            for (const b of list()) if (b.f && !b.cloud && !(there.has(b.f.e) && there.has(b.f.c))) b.f = { u: Date.now() }
            save()
            this.#look = false
        }
        // covers of books that are elsewhere: the shelf fills up first
        const bare = list().filter(b => b.cloud && !b.cover && b.f?.c)
        for (const b of bare) {
            try { await drive.download('cover', b.id, b.f.c) } catch (e) { if (e.kind !== 'missing') throw e; delete b.f.c; continue }
            await this.#tidy(b.id)
            gone()
            if (db.books[b.id] === b) b.cover = Date.now()
        }
        if (bare.length) { save(); this.app.refresh() }

        const up = list().filter(b => !b.cloud && !b.lost && (!b.f?.e || !b.f.c))
        const down = () => list().filter(b => b.cloud && !b.away && b.f?.e && db.prefs.autoDownload !== false)
        this.waiting = [...up.filter(b => !b.f?.e), ...down()].filter(b => this.#size(b)).length
        if (up.length) {
            const there = await this.#books()
            const known = new Map(there.reverse().map(f => [f.appProperties.kind + f.appProperties.book, f.id]))
            const { root, data } = await this.#folders()
            for (const [i, b] of up.entries()) {
                gone()
                if (db.books[b.id] !== b) continue // removed meanwhile
                this.step = { up: true, n: i + 1, of: up.length }
                this.#tell('working')
                const f = { ...b.f }
                try {
                    f.c ??= known.get('cover' + b.id) ?? (await drive.upload('cover', b.id, { name: b.id + '.webp', parents: [data], appProperties: { kind: 'cover', book: b.id } })).id
                    if (db.books[b.id] && !this.#size(b)) f.e ??= known.get('book' + b.id) ?? (await drive.upload('book', b.id, { name: fileName(b.author, b.title), parents: [root], appProperties: { kind: 'book', book: b.id } })).id
                } catch (e) {
                    if (e.kind !== 'missing') throw e
                    b.lost = true // its file is not on this device either
                } finally {
                    // deleted during the upload: what has reached Drive goes into the bin with the next run
                    if (!db.books[b.id]) {
                        sync.trash.push(...[f.e, f.c].filter(id => id && !sync.trash.includes(id)))
                        save()
                    }
                }
                gone()
                if (db.books[b.id] !== b) continue
                if (f.c === b.f?.c && f.e === b.f?.e) continue
                b.f = { ...f, u: Date.now() }
                save()
            }
            await this.#push(gone)
        }
        for (;;) {
            const all = down().filter(b => !this.#size(b) && !b.failed)
            if (!all.length) break
            this.step = { up: false, n: 1, of: all.length }
            this.#tell('working')
            try { await this.fetch(all[0].id) } catch (e) {
                if (e instanceof DriveError && e.kind !== 'missing') throw e
                all[0].failed = true // until the app starts again, or it is tapped
            }
            gone()
        }
    }

    /** A book deleted during its download leaves no file behind. Only for the book that was just downloaded. */
    async #tidy(id) { if (!db.books[id] && !adding.has(id)) await files.remove(id) }

    /** Brings one book onto this device. */
    fetch(id) {
        const had = this.#loading.get(id)
        if (had) return had.done
        const b = db.books[id], job = { part: 0 }
        const show = () => this.dispatchEvent(new CustomEvent('progress', { detail: { id, part: job.part } }))
        job.done = (async () => {
            if (!b.f?.e) throw new Error('This book has not reached Google Drive yet. Open Recto on the device you added it on.')
            show()
            try {
                await drive.download('book', id, b.f.e, p => { job.part = p; show() })
            } catch (e) {
                if (e.kind === 'missing') { b.f = { c: b.f.c, u: Date.now() }; save() } // whoever has it uploads it again
                throw e
            }
            try { if (db.books[id]) await arrived(id) } finally { await this.#tidy(id) }
            delete b.failed
            this.app.refresh()
        })().finally(() => { this.#loading.delete(id); job.part = null; show() })
        this.#loading.set(id, job)
        return job.done
    }
    partOf(id) { return this.#loading.get(id)?.part ?? null }

    /** Everywhere: the record goes with the next run, the files into Drive's bin. */
    forget(b) {
        if (!this.on) return
        db.sync.trash.push(...[b.f?.e, b.f?.c].filter(Boolean))
        save()
    }
}
