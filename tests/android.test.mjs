// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The downloads of the Android app, of dictionaries and of free books: Dictionaries.java, and BookSource.java with its four sources
// themselves, run on this computer against the pretend places. Only the few Android classes they touch are made up here. Without a JDK
// (JAVA_HOME or the path) this is left out.
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import readline from 'node:readline'
import { spawn, spawnSync } from 'node:child_process'
import { dictionaries } from '../tools/pretend-dictionaries.mjs'
import { sources, bookOf } from '../tools/pretend-sources.mjs'

const exe = name => process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', name) : name
const works = name => spawnSync(exe(name), ['-version']).status === 0
const skip = !(works('javac') && works('java')) && 'no JDK here'

const made = {
    'android/content/Context': `package android.content; import java.io.File;
        public class Context { final File d; public Context(File d) { this.d = d; } public Context getApplicationContext() { return this; } public File getNoBackupFilesDir() { return d; } public File getCacheDir() { return d; } }`,
    'android/util/Log': 'package android.util; public class Log { public static int w(String t, String m, Throwable e) { return 0; } public static int w(String t, String m) { return 0; } }',
    'org/json/JSONException': 'package org.json; public class JSONException extends Exception { }',
    'org/json/JSONArray': `package org.json; import java.util.*; import java.util.stream.*;
        public class JSONArray { final List<Object> c = new ArrayList<>(); public JSONArray() { } public JSONArray(Collection<?> c) { this.c.addAll(c); }
        public JSONArray put(Object x) { c.add(x); return this; }
        public String toString() { return c.stream().map(x -> '"' + x.toString() + '"').collect(Collectors.joining(",", "[", "]")); } }`,
    'org/json/JSONObject': `package org.json; import java.util.*; import java.util.stream.*;
        public class JSONObject { final Map<String, Object> m = new LinkedHashMap<>();
        public JSONObject put(String k, Object v) throws JSONException { m.put(k, v); return this; }
        public JSONObject optJSONObject(String k) { return (JSONObject) m.get(k); }
        public int optInt(String k) { return ((Number) m.get(k)).intValue(); }
        public String toString() { return m.entrySet().stream().map(e -> '"' + e.getKey() + "\\":" + (e.getValue() instanceof String ? "\\"" + e.getValue() + '"' : e.getValue())).collect(Collectors.joining(",", "{", "}")); } }`,
    'com/oussama/recto/BuildConfig': 'package com.oussama.recto; class BuildConfig { static final boolean TRIAL = true; static final String VERSION_NAME = "9.9"; }',
    'com/oussama/recto/Drive': 'package com.oussama.recto; class Drive { static String at; static boolean pretends(android.content.Context c) { return at != null; } static String pretend(android.content.Context c) { return at; } }',
    // one order in each line; what the page would hear, and the answers, one in each line too
    'com/oussama/recto/Orders': `package com.oussama.recto; import java.io.*; import java.util.*;
        public class Orders { static synchronized void say(Object o) { System.out.println(o); }
        public static void main(String[] a) throws Exception { Drive.at = a[0];
            Dictionaries d = Dictionaries.of(new android.content.Context(new File(a[1]))); d.listen(Orders::say);
            BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
            for (String l; (l = in.readLine()) != null; ) { String[] w = l.split(" ");
                switch (w[0]) {
                    case "get": d.get(w[1], Integer.parseInt(w[2]), Long.parseLong(w[3]), w[4]); break;
                    case "stop": d.stop(w[1]); break;
                    case "remove": d.remove(w[1]); break;
                    case "state": say("{\\"have\\":" + d.have() + ",\\"coming\\":" + d.coming() + "}"); break;
                    case "piece": say("{\\"piece\\":\\"" + Base64.getEncoder().encodeToString(d.piece(w[1], w[2], w[3])) + "\\"}"); break; } }
            System.exit(0); } }`,
    'com/oussama/recto/FreeOrders': `package com.oussama.recto; import java.io.*; import org.json.*;
        public class FreeOrders { static String without(BookSource d) throws IOException { String s = Drive.at; Drive.at = null; try { return d.host(); } finally { Drive.at = s; } } // Recto Test with no pretend server
        static synchronized void say(Object o) { System.out.println(o); }
        public static void main(String[] a) throws Exception { Drive.at = a[0];
            android.content.Context c = new android.content.Context(new File(a[1])); for (BookSource x : BookSource.all(c)) x.listen(FreeOrders::say);
            BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
            for (String l; (l = in.readLine()) != null; ) { String[] w = l.split(" ");
                if (w[0].equals("state")) { JSONArray coming = new JSONArray(); JSONObject here = new JSONObject(); for (BookSource x : BookSource.all(c)) x.state(coming, here); say(new JSONObject().put("coming", coming).put("here", here)); continue; }
                BookSource d; try { d = BookSource.of(c, w[1]); } catch (IllegalArgumentException e) { say("{\\"nobody\\":\\"" + w[1] + "\\"}"); continue; }
                switch (w[0]) {
                    case "get": d.get(w[1]); break;
                    case "stop": d.stop(w[1]); break;
                    case "taken": d.taken(w[1]); break;
                    case "cover": d.fetchCover(w[1], w.length > 2 ? w[2] : ""); break;
                    case "show": say("{\\"address\\":\\"" + d.show(w[1]) + "\\"}"); break;
                    case "caught": d.caught(w[1], w[2], w[3], w[4]); break;
                    case "handed": { File f = d.room(); java.nio.file.Files.copy(java.nio.file.Paths.get(w[2]), f.toPath()); boolean ok = d.handed(w[1], f); if (!ok) f.delete(); say("{\\"handed\\":" + ok + "}"); break; }
                    case "left": d.left(w[1], false); break;
                    case "book": say("{\\"book\\":" + d.isBook(w[2], w[1]) + "}"); break;
                    case "real": say(new JSONObject().put("home", d.home()).put("host", without(d)).put("path", d.pathOf(w[1])).put("name", d.name()).put("domain", d.domain().replace("\\\\", ""))); break;
                    case "theirs": say("{\\"theirs\\":" + d.isTheirs(w[2]) + "}"); break; } }
            System.exit(0); } }`,
}

/** The real classes with the made-up ones. start(port) runs `main`, which takes orders and says what the page would hear. */
const machine = main => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recto-android-')), at = (...p) => path.join(dir, ...p)
    const said = [], waiting = []
    let app
    return {
        at, said,
        build() {
            const sources = Object.entries(made).map(([name, text]) => {
                fs.mkdirSync(path.dirname(at('src', name)), { recursive: true })
                fs.writeFileSync(at('src', name + '.java'), text)
                return at('src', name + '.java')
            })
            const real = ['Dictionaries', 'BookSource', 'Hindawi', 'Gutenberg', 'StandardEbooks', 'Thahabi'].map(n => path.join(import.meta.dirname, `../android/app/src/main/java/com/oussama/recto/${n}.java`))
            const built = spawnSync(exe('javac'), ['-nowarn', '-encoding', 'UTF-8', '-d', at('out'), ...sources, ...real], { encoding: 'utf8' })
            assert.equal(built.status, 0, built.stderr)
        },
        start(port) {
            app = spawn(exe('java'), ['-cp', at('out'), 'com.oussama.recto.' + main, `http://127.0.0.1:${port}`, at('root')], { stdio: ['pipe', 'pipe', 'inherit'] })
            readline.createInterface({ input: app.stdout }).on('line', l => {
                const x = JSON.parse(l), i = waiting.findIndex(w => w.is(x))
                if (i < 0) said.push(x)
                else waiting.splice(i, 1)[0].is(x, true)
            })
        },
        order: (...words) => app.stdin.write(words.join(' ') + '\n'),
        /** The next thing said that is like this. Nothing here measures how long it takes: what doesn't come ends the test. */
        hear: like => new Promise(resolve => {
            const i = said.findIndex(like)
            if (i >= 0) return resolve(said.splice(i, 1)[0])
            waiting.push({ is: (x, take) => take ? resolve(x) : like(x) })
        }),
        async over() { const gone = new Promise(r => app.once('exit', r)); app.stdin.end(); await gone },
        async clear() {
            if (app && app.exitCode === null) { app.kill(); await new Promise(r => app.once('exit', r)) }
            fs.rmSync(dir, { recursive: true, maxRetries: 5 })
        },
    }
}
const until = async f => { while (!f()) await new Promise(r => setTimeout(r, 10)) }

test('Dictionaries.java', { skip, timeout: 120000 }, async t => {
    const m = machine('Orders'), { at, said, order, hear } = m
    const bytes = crypto.randomBytes(3e6), sha = crypto.createHash('sha256').update(bytes).digest('hex')
    fs.mkdirSync(at('place'))
    for (const code of ['de', 'fr', 'es', 'it', 'pt']) fs.writeFileSync(at('place', code + '.dictionary'), bytes)
    const place = dictionaries(at('place')), mute = new Set(), asked = []
    place.state.pause = 10
    const server = http.createServer((q, a) => {
        const code = /([a-z]+)-\d+\.dictionary$/.exec(q.url)?.[1]
        asked.push(code)
        if (mute.has(code)) return // takes the call and never says a word
        if (!place.answer(q, a)) { a.writeHead(404); a.end() }
    })
    await new Promise(r => server.listen(0, '127.0.0.1', r))
    t.after(async () => { server.closeAllConnections(); server.close(); await m.clear() })
    m.build()
    fs.mkdirSync(at('root', 'dictionaries'), { recursive: true })
    for (const f of ['en-1.dictionary.3.part', 'it-1.dictionary']) fs.writeFileSync(at('root', 'dictionaries', f), 'x')
    m.start(server.address().port)
    const get = (code, size = bytes.length, sum = sha) => order('get', code, 1, size, sum)
    const end = async code => (await hear(x => x.code === code && x.kind)).kind
    const state = () => { order('state'); return hear(x => x.have) }
    const files = () => fs.readdirSync(at('root', 'dictionaries')).sort()

    await t.test('half a download from before is gone at the start, a whole dictionary stays', async () => {
        assert.deepEqual(await state(), { have: { it: { version: 1, size: 1 } }, coming: [] })
        assert.deepEqual(files(), ['it-1.dictionary'])
        order('remove', 'it')
        await state()
    })
    await t.test('complete, and read piece by piece', async () => {
        get('de')
        assert.equal(await end('de'), 'done')
        assert.deepEqual(files(), ['de-1.dictionary'])
        order('piece', 'de-1.dictionary', 1234567, 5000)
        assert.ok(Buffer.from((await hear(x => x.piece)).piece, 'base64').equals(bytes.subarray(1234567, 1239567)))
        order('remove', 'de')
        assert.deepEqual(await state(), { have: {}, coming: [] })
    })
    await t.test('cut off, damaged, not there: nothing is kept', async () => {
        for (const [way, kind] of [['cut', 'cut'], ['damaged', 'damaged'], ['missing', 'server']]) {
            place.state.way = way
            get('de')
            assert.equal(await end('de'), kind)
            assert.deepEqual(files(), [])
        }
        place.state.way = 'whole'
    })
    await t.test('cancelled in the middle: it can start again at once', async () => {
        place.state.way = 'slow'
        get('de')
        await hear(x => x.code === 'de' && x.part > 0)
        order('stop', 'de')
        place.state.way = 'whole'
        get('de')
        assert.deepEqual([await end('de'), await end('de')], ['cancelled', 'done'])
        await until(() => files().length === 1) // the first one has put its half away, and only that
        assert.ok(fs.readFileSync(at('root', 'dictionaries', 'de-1.dictionary')).equals(bytes))
        order('remove', 'de')
    })
    await t.test('downloads that have come to a halt: each can be cancelled at once, and none holds up another', { timeout: 20000 }, async () => { // sooner than the 30 s after which a silent line is given up anyway
        const stuck = ['fr', 'es', 'it', 'pt']
        stuck.forEach(c => mute.add(c))
        asked.length = 0
        stuck.forEach(c => get(c))
        await until(() => stuck.every(c => asked.includes(c)))
        get('de')
        assert.equal(await end('de'), 'done')
        assert.deepEqual((await state()).coming.sort(), [...stuck].sort())
        for (const c of [...stuck].reverse()) { order('stop', c); assert.equal(await end(c), 'cancelled') }
        assert.deepEqual((await state()).coming, [])
        get('fr'); order('stop', 'fr') // before it has begun
        assert.equal(await end('fr'), 'cancelled')
        mute.clear()
        get('fr')
        assert.equal(await end('fr'), 'done')
        await until(() => files().length === 2)
        assert.deepEqual(files(), ['de-1.dictionary', 'fr-1.dictionary'])
        assert.deepEqual(said.filter(x => x.kind), []) // each end was told once
    })
    await t.test('started again without the place, as on a train: what is here can be read, and a download says why it doesn’t come', async () => {
        const port = server.address().port
        await m.over()
        server.closeAllConnections(); await new Promise(r => server.close(r))
        m.start(port)
        assert.deepEqual(await state(), { have: { de: { version: 1, size: bytes.length }, fr: { version: 1, size: bytes.length } }, coming: [] })
        order('piece', 'fr-1.dictionary', 100, 5000)
        assert.ok(Buffer.from((await hear(x => x.piece)).piece, 'base64').equals(bytes.subarray(100, 5100)))
        get('es')
        assert.equal(await end('es'), 'offline')
        assert.deepEqual(files(), ['de-1.dictionary', 'fr-1.dictionary'])
    })
})

test('BookSource.java', { skip, timeout: 120000 }, async t => {
    const m = machine('FreeOrders'), { at, said, order, hear } = m
    const place = sources(), mute = new Set(), asked = []
    place.state.pause = 10
    let lead = null
    const server = http.createServer((q, a) => {
        const n = /^\/(?:books|covers).*?(\d{8})\./.exec(q.url)?.[1]
        asked.push(n ? 'hi' + n : q.url)
        if (mute.has('hi' + n)) return
        if (lead) { a.writeHead(302, { Location: lead }); lead = null; return a.end() }
        if (!place.answer(q, a)) { a.writeHead(404); a.end() }
    })
    await new Promise(r => server.listen(0, '127.0.0.1', r))
    t.after(async () => { server.closeAllConnections(); server.close(); await m.clear() })
    m.build()
    m.start(server.address().port)
    const end = n => hear(x => x.n === n && x.kind)
    const state = () => { order('state'); return hear(x => x.coming) }
    const files = () => fs.readdirSync(at('root', 'inbox')).sort()
    const [A, B, C, D] = ['hi10000001', 'hi10000002', 'hi10000003', 'hi10000004'], addressOf = key => `/books/${key.slice(2)}.epub`

    await t.test('a book: whole, once, and kept until the page has taken it', async () => {
        order('get', A); order('get', A) // a second tap
        const { kind, file } = await end(A)
        assert.equal(kind, 'done')
        assert.match(file, /^\d+-free1\.epub$/)
        assert.ok(fs.readFileSync(at('root', 'inbox', file)).equals(bookOf(A)))
        assert.equal(place.state.who, 'Recto/9.9 (+https://github.com/Oussamalxrd/recto)')
        assert.deepEqual(await state(), { coming: [], here: { [A]: file } })
        order('taken', A)
        assert.deepEqual(await state(), { coming: [], here: {} })
        fs.rmSync(at('root', 'inbox', file))
    })
    await t.test('cut off, not there, a page that checks for robots: nothing is kept, and it is asked once', async () => {
        said.length = 0
        for (const [way, kind] of [['cut', 'cut'], ['missing', 'server'], ['check', 'check'], ['page', 'check']]) {
            place.state.way = way
            asked.length = 0
            order('get', B)
            assert.equal((await end(B)).kind, kind, way)
            assert.deepEqual(asked, [B])
            assert.deepEqual(files(), [])
        }
        place.state.way = 'whole'
    })
    await t.test('led on: on the same host yes, to another one never', async () => {
        lead = addressOf(C)
        order('get', B)
        const { kind, file } = await end(B)
        assert.equal(kind, 'done')
        assert.ok(fs.readFileSync(at('root', 'inbox', file)).equals(bookOf(C)))
        order('taken', B); fs.rmSync(at('root', 'inbox', file))
        for (const [to, kind] of [[`http://localhost:${server.address().port}${addressOf(C)}`, 'check'], [`http://127.0.0.1:${server.address().port}.example.org${addressOf(C)}`, 'server']]) { // the second is no address
            lead = to
            order('get', B)
            assert.equal((await end(B)).kind, kind)
        }
    })
    await t.test('a check: the window opens the same address, and what it was given is fetched as that window', async () => {
        const host = `http://127.0.0.1:${server.address().port}`, address = `${host}${addressOf(B)}`
        const window = async () => { order('show', B); assert.equal((await hear(x => x.address)).address, address); assert.deepEqual((await state()).coming, [B]) }
        place.state.way = 'check'
        asked.length = 0
        await window()
        order('caught', B, `http://127.0.0.1.example.org${addressOf(B)}`, 'Window', 'passed=1') // no file of theirs
        order('caught', B, `${host}${addressOf(C)}`, 'Window', 'passed=1') // another book
        order('caught', C, `${host}${addressOf(C)}`, 'Window', 'passed=1') // nobody has asked for it
        order('caught', B, address, 'Window', 'passed=1')
        const { kind, file } = await end(B)
        assert.equal(kind, 'done')
        assert.deepEqual([asked.length, place.state.who], [1, 'Window'])
        assert.ok(fs.readFileSync(at('root', 'inbox', file)).equals(bookOf(B)))
        order('taken', B); fs.rmSync(at('root', 'inbox', file))
        await window()
        order('caught', B, address, 'Window', 'other=1') // still the page: that is the end, no window again
        assert.equal((await end(B)).kind, 'server')
        await window()
        order('left', B)
        assert.equal((await end(B)).kind, 'cancelled')
        order('left', B)
        assert.deepEqual(await state(), { coming: [], here: {} })
        for (const [url, is] of [[address, true], [host + '/check?a=|b', true], ['https://example.org/' + host, false], [host + '1/', false], [host.replace('//', '//me@'), false], ['about:blank', false]]) {
            order('theirs', B, url)
            assert.equal((await hear(x => 'theirs' in x)).theirs, is, url)
        }
        place.state.way = 'whole'
        assert.deepEqual(said.filter(x => x.kind), [])
    })
    await t.test('stopped in the middle, and those that have come to a halt: the next ones come', { timeout: 20000 }, async () => {
        place.state.way = 'slow'
        order('get', A)
        await hear(x => x.n === A && x.part > 0)
        order('stop', A)
        assert.equal((await end(A)).kind, 'cancelled')
        await until(() => !files().length)
        place.state.way = 'whole'
        ;[B, C, D].forEach(n => mute.add(n))
        asked.length = 0
        ;[B, C, D].forEach(n => order('get', n))
        await until(() => asked.length === 3)
        order('get', A) // waits for its turn: three at once
        assert.deepEqual((await state()).coming.sort(), [A, B, C, D])
        for (const n of [B, C, D]) { order('stop', n); assert.equal((await end(n)).kind, 'cancelled') }
        const { kind, file } = await end(A)
        assert.equal(kind, 'done')
        assert.deepEqual(files(), [file])
        order('taken', A); fs.rmSync(at('root', 'inbox', file))
        mute.clear()
    })
    await t.test('covers: asked for once, then they are here', async () => {
        asked.length = 0
        order('cover', A)
        assert.equal((await hear(x => x.n === A && 'cover' in x)).cover, A + '.svg')
        assert.match(fs.readFileSync(at('root', 'free-covers', A + '.svg'), 'utf8'), /<svg/)
        order('cover', A)
        assert.equal((await hear(x => x.n === A && 'cover' in x)).cover, A + '.svg')
        assert.deepEqual(asked, [A])
        place.state.way = 'check'
        order('cover', B)
        assert.equal((await hear(x => x.n === B && 'cover' in x)).cover, '')
        assert.deepEqual(fs.readdirSync(at('root', 'free-covers')), [A + '.svg'])
        place.state.way = 'whole'
        const key = 'pg1342'
        order('cover', key, 'cover.jpg')
        assert.equal((await hear(x => x.n === key && 'cover' in x)).cover, key + '.jpg')
        assert.equal(asked.at(-1), '/cache/epub/1342/images/cover.jpg')
        const sign = 'e80c9b60fbe9897d91b4d5f613ef5802ef4a6894', se = 'se-karl-marx_friedrich-engels.the-communist-manifesto.samuel-moore'
        order('cover', se, sign)
        assert.equal((await hear(x => x.n === se && 'cover' in x)).cover, se + '.jpg')
        assert.equal(asked.at(-1), `/images/covers/karl-marx_friedrich-engels_the-communist-manifesto_samuel-moore/${sign}/cover@2x.jpg`)
        fs.rmSync(at('root', 'free-covers', se + '.jpg'))
        asked.length = 0
        order('cover', 'pg1343', '../../books.jpg') // no name of a picture
        order('cover', 'pg1343') // one that a program made
        order('cover', 'se-jane-austen.persuasion') // in the app
        order('cover', 'se-jane-austen.persuasion', 'cover.jpg') // no sign
        order('cover', 'th1107', 'cover.jpg') // Recto draws it
        order('state')
        await hear(x => x.coming)
        assert.deepEqual(asked, [])
        said.length = 0
    })
    await t.test('covers: no more than 40 MB, and those go that were wanted longest ago', async () => {
        const dir = at('root', 'free-covers'), old = (n, days) => { const d = new Date(Date.now() - days * 864e5); fs.utimesSync(path.join(dir, n), d, d) }
        for (const [n, days] of [['hi20000001.svg', 3], ['hi20000002.svg', 9], ['hi20000003.svg', 6]]) { fs.writeFileSync(path.join(dir, n), Buffer.alloc(15 << 20)); old(n, days) }
        old(A + '.svg', 20)
        order('cover', A) // here already: only its date changes
        await hear(x => x.n === A && 'cover' in x)
        order('cover', 'pg1343', 'cover.jpg')
        assert.equal((await hear(x => x.n === 'pg1343' && 'cover' in x)).cover, 'pg1343.jpg')
        assert.deepEqual(fs.readdirSync(dir).sort(), [A + '.svg', 'hi20000001.svg', 'hi20000003.svg', 'pg1342.jpg', 'pg1343.jpg'])
    })
    await t.test('Project Gutenberg and Standard Ebooks: their own addresses, and where those lead', async () => {
        const host = `http://127.0.0.1:${server.address().port}`
        for (const [key, ...ways] of [['pg1342', '/ebooks/1342.epub3.images', '/cache/epub/1342/pg1342-images-3.epub'],
            ['se-karl-marx_friedrich-engels.the-communist-manifesto.samuel-moore', '/ebooks/karl-marx_friedrich-engels/the-communist-manifesto/samuel-moore/downloads/karl-marx_friedrich-engels_the-communist-manifesto_samuel-moore.epub']]) {
            asked.length = 0
            order('get', key)
            const { kind, file } = await end(key)
            assert.equal(kind, 'done')
            assert.deepEqual(asked, ways)
            assert.ok(fs.readFileSync(at('root', 'inbox', file)).equals(bookOf(key)))
            order('taken', key); fs.rmSync(at('root', 'inbox', file))
            place.state.way = 'check'
            order('show', key)
            assert.equal((await hear(x => x.address)).address, host + ways[0])
            order('caught', key, host + ways.at(-1), 'Window', 'passed=1')
            const again = await end(key)
            assert.equal(again.kind, 'done')
            order('taken', key); fs.rmSync(at('root', 'inbox', again.file))
            place.state.way = 'whole'
            for (const [url, is] of [[host + ways[0], true], [host + ways.at(-1) + '?source=download', true], [host + '/cache/epub/1343/pg1343-images-3.epub', false], ['https://example.org' + ways[0], false]]) {
                order('book', key, url)
                assert.equal((await hear(x => 'book' in x)).book, is, url)
            }
        }
    })
    await t.test('thahabi.org: Get asks no server and leads to its page, and what the reader makes there is taken', async () => {
        const host = `http://127.0.0.1:${server.address().port}`, T = 'th1107', book = at('made.epub'), none = at('none.epub')
        fs.writeFileSync(book, bookOf(T)); fs.writeFileSync(none, 'no book')
        const window = async () => { order('show', T); assert.equal((await hear(x => x.address)).address, host + '/book/1107') }
        const handed = async file => { order('handed', T, file); return (await hear(x => 'handed' in x)).handed }
        asked.length = 0
        order('get', T)
        assert.equal((await end(T)).kind, 'check')
        assert.equal(await handed(book), false) // no window is open
        await window()
        assert.equal(await handed(none), false) // the window goes on
        assert.equal(await handed(book), true)
        const { kind, file } = await end(T)
        assert.equal(kind, 'done')
        assert.deepEqual([asked, files()], [[], [file]])
        assert.ok(fs.readFileSync(at('root', 'inbox', file)).equals(bookOf(T)))
        assert.deepEqual(await state(), { coming: [], here: { [T]: file } })
        order('taken', T); fs.rmSync(at('root', 'inbox', file))
        // or it gives an address, any at this site
        await window()
        order('caught', T, 'https://example.org/files/1107.epub', 'Window', 'passed=1')
        order('caught', T, host + '/files/1107.epub?x=1', 'Window', 'passed=1')
        const other = await end(T)
        assert.equal(other.kind, 'done')
        assert.deepEqual([asked, place.state.who], [['/files/1107.epub?x=1'], 'Window'])
        order('taken', T); fs.rmSync(at('root', 'inbox', other.file))
        await window()
        order('left', T)
        assert.equal((await end(T)).kind, 'cancelled')
    })
    await t.test('each source has one host, and what is nobody\u2019s is not asked for', async () => {
        const seen = []
        for (const key of ['hi97086179', 'pg1342', 'se-jane-austen.persuasion', 'th1107']) { order('real', key); const x = await hear(x => x.home); assert.equal(x.host, x.home); seen.push(x.home + x.path, x.name, x.domain) }
        assert.deepEqual(seen, ['https://downloads.hindawi.org/books/97086179.epub', 'Hindawi', 'hindawi.org|safahat.org',
            'https://www.gutenberg.org/ebooks/1342.epub3.images', 'Project Gutenberg', 'gutenberg.org',
            'https://standardebooks.org/ebooks/jane-austen/persuasion/downloads/jane-austen_persuasion.epub', 'Standard Ebooks', 'standardebooks.org',
            'https://thahabi.org/book/1107', 'thahabi.org', 'thahabi.org'])
        for (const key of ['97086179', 'hi9708617', 'pg', 'pg1/2', 'se-jane-austen', 'se-..', 'se-a/b', 'th', 'th0', 'th1/2', '../x']) { order('get', key); assert.equal((await hear(x => x.nobody)).nobody, key) }
    })
    await t.test('without a connection it says so', async () => {
        const port = server.address().port
        await m.over()
        server.closeAllConnections(); await new Promise(r => server.close(r))
        m.start(port)
        assert.deepEqual(await state(), { coming: [], here: {} })
        order('get', A)
        assert.equal((await end(A)).kind, 'offline')
        assert.deepEqual(files(), [])
    })
})
