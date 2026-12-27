// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What stands on the page when Recto can't start because the web view or the browser is too old. The modules don't even
// load there, so this runs before them, in JavaScript and CSS that any browser knows: no const, no arrows, no ?. here.
// It waits for a failure and never for a time: a slow phone may take as long as it needs.
(function () {
    var phone = window.Native, box = null

    /** What Recto needs to start and an old one doesn't have. Only asked after a start that failed. */
    function old() {
        return !window.structuredClone || !Object.hasOwn || ![].findLast || !window.CSS || !CSS.supports
            || !CSS.supports('color', 'color-mix(in srgb, red, blue)') || !CSS.supports('animation-timing-function', 'linear(0, 1)')
    }

    function paint() {
        if (window.recto && window.recto.booted) { // it did start after all
            document.body.removeChild(box)
            document.getElementById('app').style.visibility = ''
            return clearInterval(box.watch)
        }
        // Android tells a page that has started about light and dark, so this one asks
        var dark = phone ? phone.night() : window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches
        var button = box.getElementsByTagName('button')[0]
        box.style.background = dark ? '#000' : '#fff'
        box.style.color = dark ? '#fff' : '#000'
        if (!button) return
        button.style.background = dark ? '#fff' : '#000'
        button.style.color = dark ? '#000' : '#fff'
    }

    function tell() {
        if (box) return
        box = document.createElement('div')
        box.id = 'too-old'
        box.setAttribute('role', 'alert')
        box.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:99999;overflow:auto;display:flex;font:17px/1.5 system-ui,Roboto,sans-serif;text-align:center'
        var inner = document.createElement('div'), text = document.createElement('p')
        inner.style.cssText = 'margin:auto;max-width:330px;padding:28px'
        text.style.margin = '0'
        text.appendChild(document.createTextNode(phone ? 'Recto needs a newer Android System WebView. Update it in the Play Store, then open Recto again.' : 'Recto needs a newer browser.'))
        inner.appendChild(text)
        if (phone) {
            var button = document.createElement('button')
            button.type = 'button'
            button.style.cssText = 'margin:24px 0 0;padding:0 26px;min-height:48px;border:0;border-radius:24px;font:600 17px/1.3 system-ui,Roboto,sans-serif'
            button.appendChild(document.createTextNode('Open Play Store'))
            button.onclick = function () { phone.openURL('https://play.google.com/store/apps/details?id=com.google.android.webview') }
            inner.appendChild(button)
        }
        box.appendChild(inner)
        document.getElementById('app').style.visibility = 'hidden' // its empty buttons are not for a screen reader
        document.body.appendChild(box)
        paint()
        box.watch = setInterval(paint, 1000)
    }

    /** app.js calls this if it runs and then can't start. That may have other reasons, such as a damaged library. */
    window.RECTO_FAILED = function () { if (old()) tell() }

    // Up to the end of app.js, which sets recto, nothing depends on the reader's data. A file of Recto that isn't understood is new to this browser.
    addEventListener('error', function (e) {
        if (window.recto || !e.filename || e.filename.indexOf(location.href.replace(/[^\/]*([?#].*)?$/, '') + 'js/')) return
        if (e.error instanceof SyntaxError || old()) tell()
    })
    if (!('noModule' in document.createElement('script'))) tell() // it passes over modules without a word
})()
