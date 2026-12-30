// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Google Drive as the sync code sees it. In the Android app the requests are made by
// Drive.java, in a browser with fetch() and Google's sign-in script.
import { files as local } from '../store.js'
import { CONFIG } from '../config.js'
import { off } from '../trial.js'

const native = globalThis.Native
const PHOTOS = 'https://lh3.googleusercontent.com' // also in the policy in index.html, and in Photo.java
const SCOPE = 'https://www.googleapis.com/auth/drive.file'

/** kind: offline | signin | cancelled | setup | missing | full | busy | other */
export class DriveError extends Error {
    constructor(status, text = '') {
        super(text || String(status))
        this.status = status
        this.kind = status === 0 ? 'offline' : status === -1 || status === 401 ? 'signin' : status === -2 ? 'cancelled' : status === -3 ? 'setup'
            : status === 404 ? 'missing' : status === 403 && /storageQuota/i.test(text) ? 'full'
                : status === 429 || status >= 500 || (status === 403 && /rateLimit/i.test(text)) ? 'busy' : 'other'
    }
}

/* ----------------------------- the Android app ---------------------------- */

class App {
    #n = Math.floor(Math.random() * 1e6) * 1000 // answers meant for an earlier page find nobody
    #open = new Map()
    #account = ''
    #ask(f, onprogress) {
        return new Promise((resolve, reject) => {
            const id = ++this.#n
            this.#open.set(id, { resolve, reject, onprogress })
            f(id)
        })
    }
    reply(id, status, text) {
        const c = this.#open.get(id)
        this.#open.delete(id)
        if (status >= 200 && status < 300) c?.resolve(text)
        else c?.reject(new DriveError(status, text))
    }
    progress(id, done) { this.#open.get(id)?.onprogress?.(done) }

    signIn(account, ask) {
        this.#account = account ?? ''
        return this.#ask(id => native.driveSignIn(id, this.#account, ask))
    }
    signOut() { this.#account = ''; native.driveSignOut() }
    get metered() { return native.metered() }
    /** The token lasts an hour; a new one comes without a question. */
    async #again(f, onprogress) {
        try { return await this.#ask(f, onprogress) } catch (e) {
            if (e.status !== 401) throw e
            await this.signIn(this.#account, false)
            return this.#ask(f, onprogress)
        }
    }
    text(method, path, body, type) { return this.#again(id => native.drive(id, method, path, type ?? 'application/json; charset=UTF-8', body ?? '')) }
    /** The account's photo as something an <img> can show. */
    photo(link) { return this.#ask(id => native.drivePhoto(id, link)) }
    async upload(kind, id, meta, onprogress) { return JSON.parse(await this.#again(n => native.driveUpload(n, kind === 'cover', id, JSON.stringify(meta)), onprogress)) }
    async download(kind, id, file, onprogress) { await this.#again(n => native.driveDownload(n, kind === 'cover', id, file), onprogress) }
}

/* -------------------------------- a browser ------------------------------- */

class Web {
    #token = null
    #until = 0
    metered = false
    constructor() {
        try { ({ token: this.#token = null, until: this.#until = 0 } = JSON.parse(sessionStorage.getItem('recto-drive')) ?? {}) } catch { /* signs in again */ }
    }
    #keep(token, seconds) {
        this.#token = token
        this.#until = Date.now() + (seconds - 60) * 1000
        try { sessionStorage.setItem('recto-drive', JSON.stringify({ token, until: this.#until })) } catch { /* this visit only */ }
    }
    #script
    /** Loaded early, so that the sign-in window opens straight from the click. */
    prepare() {
        return this.#script ??= new Promise((resolve, reject) => {
            const s = document.createElement('script')
            s.src = 'https://accounts.google.com/gsi/client'
            s.onload = resolve
            s.onerror = () => { this.#script = null; s.remove(); reject(new DriveError(0)) }
            document.head.append(s)
        })
    }
    async signIn(account, ask) {
        if (!ask) { if (this.#token && Date.now() < this.#until) return; throw new DriveError(-1) }
        await this.prepare()
        return new Promise((resolve, reject) => google.accounts.oauth2.initTokenClient({
            client_id: CONFIG.googleWebClient, scope: SCOPE, login_hint: account || undefined, prompt: account ? '' : 'select_account',
            callback: r => {
                if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return reject(new DriveError(-2, r.error ?? 'scope'))
                this.#keep(r.access_token, +r.expires_in)
                resolve()
            },
            error_callback: e => reject(new DriveError(-2, e.type)),
        }).requestAccessToken())
    }
    signOut() { this.#keep(null, 0) }

    async #fetch(method, url, { body, headers } = {}) {
        if (!this.#token || Date.now() > this.#until) throw new DriveError(-1)
        let r
        try { r = await fetch(url.startsWith('/') ? 'https://www.googleapis.com' + url : url, { method, body, headers: { Authorization: 'Bearer ' + this.#token, ...headers } }) }
        catch { throw new DriveError(0) }
        if (r.status === 401) this.#keep(null, 0)
        if (!r.ok) throw new DriveError(r.status, await r.text().catch(() => ''))
        return r
    }
    async text(method, path, body, type = 'application/json; charset=UTF-8') {
        return (await this.#fetch(method, path, body ? { body, headers: { 'Content-Type': type } } : {})).text()
    }
    /** Without the key: it is for the Drive only. */
    async photo(link) {
        if (new URL(link).origin !== PHOTOS) throw new DriveError(-4, 'not Google’s place for photos')
        let r
        try { r = await fetch(link, { credentials: 'omit', referrerPolicy: 'no-referrer' }) } catch { throw new DriveError(0) }
        if (!r.ok) throw new DriveError(r.status)
        return r.blob()
    }
    async upload(kind, id, meta) {
        const blob = await local[kind === 'cover' ? 'getCover' : 'getBook'](id)
        if (!blob) throw new DriveError(404, 'no local file')
        const type = kind === 'cover' ? 'image/webp' : 'application/epub+zip'
        const r = await this.#fetch('POST', '/upload/drive/v3/files?uploadType=resumable&fields=id', { body: JSON.stringify(meta),
            headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type } })
        const to = r.headers.get('Location')
        if (!to?.startsWith('https://www.googleapis.com/')) throw new DriveError(-4, 'no place to upload to')
        return (await this.#fetch('PUT', to, { body: blob, headers: { 'Content-Type': type } })).json()
    }
    async download(kind, id, file, onprogress) {
        const r = await this.#fetch('GET', `/drive/v3/files/${file}?alt=media`)
        const total = +r.headers.get('Content-Length') || 0, parts = []
        let done = 0
        try {
            for (const reader = r.body.getReader(); ;) {
                const { value, done: end } = await reader.read()
                if (end) break
                parts.push(value)
                if (total) onprogress?.((done += value.length) / total)
            }
        } catch { throw new DriveError(0) }
        const blob = new Blob(parts, { type: kind === 'cover' ? 'image/webp' : 'application/epub+zip' })
        await local[kind === 'cover' ? 'putCover' : 'putBook'](id, blob)
    }
}

export const drive = native ? new App() : new Web()
export const available = native ? CONFIG.googleAndroid && !off : !!CONFIG.googleWebClient
