// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// A headless browser with Recto in it, for tests of the look and of what a finger does. In a test script:
//     import { browser, seed, sleep, help } from '<repo>/tools/browser.mjs'
//     const c = await browser({ w: 414, h: 896, dark: true }); await c.ev(seed(8)); await c.shot('name'); c.end()
// Always end with c.end(). Pictures go to OUT, or to recto-tests in the temporary folder. WEB=<folder> tests another copy
// of web/. A script ends by itself after LIMIT seconds (75), waiting for a free place included, so an outer timeout must be
// longer: that one kills node, which then cannot clean up.
// node tools/browser.mjs says how many test browsers are running; after a run it must be 0.
//
// Edge starts itself again under another process id, so killing the one that was started does nothing. Hence the
// flag against that, Browser.close, and a search for whatever still uses the profile.
// --disable-component-update: a new profile would otherwise download Edge's extras each time.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import net from 'node:net'; import os from 'node:os'
import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'

export const sleep = ms => new Promise(r => setTimeout(r, ms))
const BASE = path.join(fs.realpathSync.native(os.tmpdir()), 'recto-tests'), OUT = process.env.OUT ?? BASE
const LIMIT = 1000 * (process.env.LIMIT ?? 75)
fs.mkdirSync(BASE, { recursive: true })
const root = path.resolve(process.env.WEB ?? fileURLToPath(new URL('../web', import.meta.url)))
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.epub': 'application/epub+zip', '.svg': 'image/svg+xml' }

export const attach = async url => {
    const ws = new WebSocket(url); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
    let n = 0; const wait = {}, on = {}
    const errors = []
    ws.onmessage = e => { const m = JSON.parse(e.data)
        if (m.id) { wait[m.id](m); delete wait[m.id] } else { on[m.method]?.(m.params)
            if (m.method === 'Runtime.exceptionThrown') { const t = m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text; errors.push(t); console.log('EXCEPTION', t) }
            if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) console.log('CONSOLE', m.params.args.map(a => a.value ?? a.description).join(' ')) } }
    const cmd = (method, params = {}) => new Promise((r, j) => { const t = setTimeout(() => j(new Error('no answer to ' + method)), 25000); wait[++n] = m => { clearTimeout(t); r(m) }; ws.send(JSON.stringify({ id: n, method, params })) })
    const ev = async x => { const r = await cmd('Runtime.evaluate', { expression: typeof x === 'function' ? `(${x})()` : x, returnByValue: true, awaitPromise: true })
        if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'eval'); return r.result?.result?.value }
    const shot = async f => fs.writeFileSync(path.join(OUT, f + '.png'), Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'))
    for (const d of ['Page', 'Runtime']) await cmd(d + '.enable')
    const touch = (type, x, y) => cmd('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    return { cmd, ev, shot, on, errors, touch, close: () => ws.close(),
        async tap(x, y) { await touch('touchStart', x, y); await sleep(40); await touch('touchEnd') },
        async tapOn(sel) { const p = await ev(`(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})(${sel.startsWith('(') ? sel : `document.querySelector(${JSON.stringify(sel)})`})`); await this.tap(...p); return p } }
}

/** How many browsers use this profile, or any test profile; with kill they are ended first. */
const using = (prof, kill) => {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-Command', `
        $ErrorActionPreference = 'Stop'
        function Find-Mine { @(Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Replace('\\', '/').Contains($env:PROFILE_PATH) }) }
        $all = Find-Mine
        if ($env:PROFILE_KILL) { for ($i = 0; $i -lt 8 -and $all.Count; $i++) {
            foreach ($p in $all) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
            Start-Sleep -Milliseconds 200; $all = Find-Mine } }
        $all.Count`], { encoding: 'utf8', env: { ...process.env, PROFILE_PATH: prof.replaceAll('\\', '/'), PROFILE_KILL: kill ? '1' : '' } })
    if (r.status !== 0) throw new Error('cannot look for browsers: ' + (r.stderr || r.error))
    return +r.stdout.trim()
}
const wipe = dir => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) } catch { /* a leftover folder harms nothing */ } }

// At most two browsers at once. A place is a local port: the system frees it when node ends, however it ends. Beside it
// stands which profile it used, so that a browser left behind by a killed node is found by the next run.
const PLACES = [47611, 47612]
const note = port => path.join(BASE, `place-${port}.txt`)
const hold = port => new Promise(r => { const s = net.createServer(); s.once('error', () => r(null)); s.listen(port, '127.0.0.1', () => r(s)) })
const tidy = port => {
    let old
    try { old = fs.readFileSync(note(port), 'utf8') } catch { return }
    if (path.dirname(old) !== BASE || !path.basename(old).startsWith('profile-')) throw new Error('not a test profile: ' + old)
    const n = using(old)
    if (using(old, true)) throw new Error('a browser of an earlier run does not end: ' + old)
    if (n) console.log(`ended ${n} processes an earlier run had left`)
    wipe(old); fs.rmSync(note(port), { force: true })
}
const place = async () => {
    for (;;) {
        let mine
        for (const port of PLACES) {
            const s = await hold(port)
            if (!s) continue
            tidy(port)
            if (mine) s.close(); else mine = port
        }
        if (mine) return mine
        await sleep(400)
    }
}

const edgePath = () => [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean)
    .map(d => path.join(d, 'Microsoft/Edge/Application/msedge.exe')).find(f => fs.existsSync(f)) ?? 'msedge.exe'

export const browser = async ({ w = 414, h = 896, dpr = 2, dark = false, calm = false, mobile = true, sat = 44, sab = 0 } = {}) => {
    let prof, port, edge, srv, at, ending, clean = true
    const stop = (code, why) => ending ??= (async () => {
        if (why) console.log(why)
        if (at) try {
            const v = await (await fetch(at + '/json/version', { signal: AbortSignal.timeout(1500) })).json(), ws = new WebSocket(v.webSocketDebuggerUrl)
            await Promise.race([new Promise(r => { ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Browser.close' })); ws.onclose = ws.onerror = r }), sleep(2500)])
            if (edge.exitCode === null) await Promise.race([new Promise(r => edge.once('exit', r)), sleep(1500)])
        } catch { /* then by force */ }
        if (prof) { sweep(); if (!clean) code = 3 }
        srv?.close()
        process.exit(code)
    })()
    // a note stays behind if a browser does: the next run tries again
    const sweep = () => {
        try { const n = using(prof, true); clean = !n; if (n) console.log('LEFT OVER', n) } catch (e) { console.log('LEFT OVER?', e.message) }
        if (clean) { wipe(prof); fs.rmSync(note(port), { force: true }) }
    }
    process.on('exit', () => { if (!clean) sweep() })
    process.on('uncaughtException', e => stop(1, 'CRASH ' + e.message))
    process.on('unhandledRejection', e => stop(1, 'CRASH ' + (e?.message ?? e)))
    for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(s, () => stop(1, 'CRASH ' + s))
    // counted from the start of the script, so waiting for a place is part of it
    setTimeout(() => stop(2, prof ? 'CRASH over the time limit' : 'CRASH over the time limit, no free place'), Math.max(0, LIMIT - process.uptime() * 1000))

    const got = await place()
    if (ending) return ending
    port = got
    prof = path.join(BASE, `profile-${port}-${process.pid}-${Date.now()}`)
    fs.writeFileSync(note(port), prof)
    clean = false
    srv = http.createServer((q, r) => {
        let p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith(path.sep)) p += 'index.html'
        if (!p.startsWith(root) || !fs.existsSync(p)) { r.writeHead(404); return r.end() }
        r.writeHead(200, { 'Content-Type': types[path.extname(p)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(r)
    })
    await new Promise(r => srv.listen(0, '127.0.0.1', r))
    edge = spawn(edgePath(), ['--headless=new', '--edge-skip-compat-layer-relaunch', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--disable-component-update', 'about:blank'], { stdio: 'ignore' })
    let t
    for (let i = 0; i < 100 && !t; i++) {
        await sleep(200)
        try { at ??= 'http://127.0.0.1:' + fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); t = (await (await fetch(at + '/json')).json()).find(x => x.type === 'page') } catch { /* not yet */ }
    }
    if (!t) return stop(1, 'CRASH no browser')
    const c = await attach(t.webSocketDebuggerUrl)
    c.look = o => { ({ w, h, dpr, dark, calm, mobile } = { w, h, dpr, dark, calm, mobile, ...o }); return Promise.all([c.cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile }),
        c.cmd('Emulation.setTouchEmulationEnabled', { enabled: mobile }),
        c.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }] })]) }
    await c.look({})
    c.open = async () => { await c.cmd('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/` })
        for (let i = 0; i < 80; i++) { await sleep(150); if (await c.ev('!!globalThis.recto?.booted').catch(() => 0)) break }
        await c.ev(`recto.insets(${sat},${sab},0,0)`) }
    c.end = () => stop(0)
    await c.open()
    return c
}

/** Fills the shelf with made-up books. */
export const seed = (n, extra = '') => `(async () => {
  const { db, files, flush } = await import('/js/store.js')
  const T = ['The Garden Wall','تاريخ البحر','A Quiet Year','الفوائد القديمة','Nine Harbours','Lettres du Nord','مدينة الملح','Winter Birds','The Long Table','Paper Lanterns','Der Weg zurück','On Small Hours']
  const A = ['Ada North','سليم حداد','M. Rivers','ليلى منصور','J. Okafor','Claire Dumont']
  const C = ['#7c2f2f','#8a5a3a','#b98f45','#2c5a3c','#27466e','#5b4b86','#d8d2c4','#1d1d20','#c14b3a','#3f7f88']
  const R = [1.52,1.5,1.5,1.52,1.45,1.6,1.33,1.5,1.54,1.42]
  for (const k of Object.keys(db.books)) delete db.books[k]
  const now = Date.now()
  for (let i = 0; i < ${n}; i++) {
    const id = 'b' + String(i).padStart(4,'0'), w = 480, r = R[i % R.length], hh = Math.round(w * r)
    const c = new OffscreenCanvas(w, hh), x = c.getContext('2d'), col = C[(i * 7) % C.length]
    x.fillStyle = col; x.fillRect(0,0,w,hh); x.strokeStyle = i % 10 === 6 ? '#444' : '#e9d9a8'; x.lineWidth = 3; x.strokeRect(26,26,w-52,hh-52)
    x.fillStyle = i % 10 === 6 ? '#222' : '#fff'; x.textAlign = 'center'; x.font = '700 46px serif'; x.fillText(T[i % T.length], w/2, hh*.42); x.font = '26px serif'; x.fillText(A[i % A.length] + ' ' + i, w/2, hh*.7)
    await files.putCover(id, await c.convertToBlob({ type: 'image/webp', quality: .8 }))
    db.books[id] = { id, title: T[i % T.length] + (i >= T.length ? ' ' + (1 + i / T.length | 0) : ''), author: A[i % A.length], sortTitle: '', sortAuthor: '', added: now - i * 3600e3, opened: i % 3 ? 0 : now - i * 3600e3 - 5, progress: i % 3 ? 0 : (i % 17) / 20, size: 1e6 + i * 5e4, cover: now, w, h: hh, color: col, bookmarks: [], highlights: [] }
  }
  ${extra}
  flush(); recto.app.refresh()
})()`

/** What tests of menus and boxes need: ok(name, true?), a book's menu, a row in it, where a box stands. */
export const help = c => {
    const o = { bad: 0, ok: (n, v) => { if (!v) o.bad++; console.log(v ? 'ok  ' : 'FAIL', n) },
        item: l => `([...document.querySelectorAll('.menu .item')].findLast(b=>b.innerText.trim()===${JSON.stringify(l)}))`,
        rows: () => c.ev(`[...document.querySelectorAll('.menu .item:not(.unseen)')].map(e=>e.innerText.trim()).join(' | ')`),
        async menu(id, root = '#library') { await c.ev(`document.querySelector('${root} [data-book="${id}"]').scrollIntoView({block:'center'})`); await sleep(80); await c.tapOn(`${root} [data-book="${id}"] .dots`); await sleep(420) },
        async pick(l) { await c.tapOn(o.item(l)); await sleep(450) },
        box: s => c.ev(`(r=>r&&[r.x,r.y,r.width,r.height].map(v=>+v.toFixed(1)))(document.querySelector(${JSON.stringify(s)})?.getBoundingClientRect())`) }
    return o
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(using(path.join(BASE, 'profile-')))
