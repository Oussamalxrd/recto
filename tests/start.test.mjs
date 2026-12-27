// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// node --test tests/*.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const read = f => fs.readFileSync(new URL('../web/' + f, import.meta.url), 'utf8')
const code = read('js/start.js').replace(/\/\*[^]*?\*\/|(^|\s)\/\/.*$/gm, ' ')

test('start.js is written in JavaScript that an old browser knows', () => {
    const plain = code.replace(/'(?:\\.|[^'\\\n])*'/g, "''")
    assert.equal(plain.match(/=>|`|\?\.|\?\?|\.\.\.|\*\*|\b(let|const|class|async|await|import|export|of|globalThis)\b/)?.[0], undefined)
})

test('it stands before every other script, and is no module', () => {
    assert.match(read('index.html').match(/<script[^>]*>/)[0], /^<script src="js\/start\.js">$/)
})

/** Runs it in a made-up browser: { shown: the text or null, fail, boot }. */
const run = ({ phone, modern = true, modules = true } = {}) => {
    const el = () => ({ style: {}, kids: [], setAttribute() {}, appendChild(k) { this.kids.push(k) }, removeChild(k) { this.kids = this.kids.filter(x => x !== k) },
        getElementsByTagName() { return this.kids.flatMap(k => k.button ? [k] : k.getElementsByTagName?.() ?? []) } })
    const body = el(), app = el(), on = {}, ticks = []
    const w = { location: { href: 'https://example.com/recto/web/?a#b' }, Native: phone, SyntaxError, TypeError, addEventListener: (k, f) => { on[k] = f },
        setInterval: f => ticks.push(f), clearInterval() {}, matchMedia: () => ({ matches: false }), structuredClone: modern ? () => {} : undefined, CSS: { supports: () => modern },
        document: { body, getElementById: () => app, createTextNode: t => ({ text: t }), createElement: t => Object.assign(el(), t === 'button' && { button: true }, t === 'script' && modules && { noModule: false }) } }
    w.window = w
    vm.runInNewContext(code, w)
    const words = e => e.text ?? (e.kids ?? []).map(words).join(' ')
    return { w, app, button: () => body.getElementsByTagName()[0], tick: () => ticks.forEach(f => f()), get shown() { return body.kids.length ? words(body.kids[0]) : null },
        fail: (error, filename = 'https://example.com/recto/web/js/reader.js') => on.error({ error, filename }) }
}

test('a file that is not understood brings the message, and nothing else before it', () => {
    const r = run()
    assert.equal(r.shown, null)
    r.fail(new SyntaxError('x'))
    assert.equal(r.shown, 'Recto needs a newer browser.')
})

test('on Android it names the web view and opens its page', () => {
    let went
    const r = run({ phone: { night: () => true, openURL: u => { went = u } } })
    r.fail(new SyntaxError('x'))
    assert.equal(r.shown, 'Recto needs a newer Android System WebView. Update it in the Play Store, then open Recto again. Open Play Store')
    r.button().onclick()
    assert.equal(went, 'https://play.google.com/store/apps/details?id=com.google.android.webview')
})

test('a browser without modules gets it at once', () => assert.ok(run({ modules: false }).shown))

test('other errors do not bring it', () => {
    const r = run()
    r.fail(new TypeError('x')) // everything is there that Recto needs
    r.fail(new SyntaxError('x'), 'https://example.com/extension.js')
    r.fail(new SyntaxError('x'), '')
    r.w.RECTO_FAILED() // a damaged library
    assert.equal(r.shown, null)
    r.w.recto = {} // app.js has run
    r.fail(new SyntaxError('x'))
    assert.equal(r.shown, null)
})

test('a start that fails in an old browser brings it, and it goes if Recto starts after all', () => {
    const r = run({ modern: false })
    r.w.recto = {}
    r.w.RECTO_FAILED()
    assert.ok(r.shown)
    assert.equal(r.app.style.visibility, 'hidden')
    r.w.recto.booted = true
    r.tick()
    assert.equal(r.shown, null)
    assert.equal(r.app.style.visibility, '')
})
