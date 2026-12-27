// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only AND MIT
// EPUB 2/3 package parser and resource loader.
//
// Metadata, navigation and font-deobfuscation code is adapted from foliate-js
// (https://github.com/johnfactotum/foliate-js), MIT License,
// Copyright (c) 2022 John Factotum. The resource loader, CSS adaptation and
// section pipeline are specific to this app.

import { Zip } from './zip.js'
import { adaptCSS, adaptInline } from './css.js'
import { imageSize } from './imagesize.js'
import { RIGHT_TO_LEFT } from '../direction.js'

const NS = {
    CONTAINER: 'urn:oasis:names:tc:opendocument:xmlns:container',
    XHTML: 'http://www.w3.org/1999/xhtml',
    OPF: 'http://www.idpf.org/2007/opf',
    EPUB: 'http://www.idpf.org/2007/ops',
    DC: 'http://purl.org/dc/elements/1.1/',
    ENC: 'http://www.w3.org/2001/04/xmlenc#',
    NCX: 'http://www.daisy.org/z3986/2005/ncx/',
    XLINK: 'http://www.w3.org/1999/xlink',
    SVG: 'http://www.w3.org/2000/svg',
}

const MIME = {
    XML: 'application/xml',
    NCX: 'application/x-dtbncx+xml',
    XHTML: 'application/xhtml+xml',
    HTML: 'text/html',
    CSS: 'text/css',
    SVG: 'image/svg+xml',
}

const PREFIX = {
    a11y: 'http://www.idpf.org/epub/vocab/package/a11y/#',
    dcterms: 'http://purl.org/dc/terms/',
    marc: 'http://id.loc.gov/vocabulary/',
    media: 'http://www.idpf.org/epub/vocab/overlays/#',
    onix: 'http://www.editeur.org/ONIX/book/codelists/current.html#',
    rendition: 'http://www.idpf.org/vocab/rendition/#',
    schema: 'http://schema.org/',
}

const camel = x => x.toLowerCase().replace(/[-:](.)/g, (_, g) => g.toUpperCase())

const squash = str => str ? str.replace(/[\t\n\f\r ]+/g, ' ').trim() : ''
const textOf = el => squash(el?.textContent)

const getAttributes = (...xs) => el =>
    el ? Object.fromEntries(xs.map(x => [camel(x), el.getAttribute(x)])) : null

const childGetter = (doc, ns) => {
    // ignore the namespace if it doesn't appear in the document at all
    const useNS = doc.lookupNamespaceURI(null) === ns || doc.lookupPrefix(ns)
        || doc.documentElement?.namespaceURI === ns
    const f = (el, name) => useNS
        ? el => el.namespaceURI === ns && el.localName === name
        : el => el.localName === name
    return {
        $: (el, name) => [...el.children].find(f(el, name)),
        $$: (el, name) => [...el.children].filter(f(el, name)),
        $$$: useNS
            ? (el, name) => [...el.getElementsByTagNameNS(ns, name)]
            : (el, name) => [...el.getElementsByTagName(name)],
    }
}

export const resolveURL = (url, relativeTo) => {
    try {
        const root = 'https://invalid.invalid/'
        const obj = new URL(url, root + (relativeTo ?? ''))
        obj.search = ''
        return decodeURI(obj.href.replace(root, ''))
    } catch { return url }
}

export const isExternal = uri => /^(?!blob|data)[a-z][\w+.-]*:/i.test(uri ?? '')

const replaceAsync = async (str, regex, f) => {
    const jobs = []
    str.replace(regex, (...args) => (jobs.push(f(...args)), ''))
    if (!jobs.length) return str
    const results = await Promise.all(jobs)
    return str.replace(regex, () => results.shift())
}

/* ------------------------------ metadata ------------------------------ */

const getPrefixes = doc => {
    const map = new Map(Object.entries(PREFIX))
    const value = doc.documentElement.getAttributeNS(NS.EPUB, 'prefix')
        || doc.documentElement.getAttribute('prefix')
    if (value) for (const [, prefix, url] of value.matchAll(/([^\s:]+):\s+(\S+)/g))
        map.set(prefix, url)
    return map
}

const getMetadata = opf => {
    const { $ } = childGetter(opf, NS.OPF)
    const $metadata = $(opf.documentElement, 'metadata')
    if (!$metadata) return { metadata: {}, rendition: {} }
    // EPUB 2 files made for OEB 1 nest everything in <dc-metadata>
    const flat = [...$metadata.children].flatMap(el =>
        /^(dc|x)-metadata$/.test(el.localName) ? [...el.children] : [el])
    const dc = {}, metas = [], legacy = {}
    for (const el of flat) {
        if (el.namespaceURI === NS.DC) (dc[el.localName.toLowerCase()] ??= []).push(el)
        else if (el.localName === 'meta') {
            if (el.hasAttribute('name'))
                legacy[el.getAttribute('name')] = el.getAttribute('content')
            else metas.push(el)
        }
    }
    const prefixes = getPrefixes(opf)
    const expand = v => {
        const [a, b] = (v ?? '').split(':')
        return b && prefixes.has(a) ? prefixes.get(a) + b : v
    }
    const refines = new Map()
    const globals = {}
    for (const el of metas) {
        const prop = expand(el.getAttribute('property'))
        const ref = el.getAttribute('refines')
        if (ref) {
            const id = ref.replace(/^.*#/, '')
            if (!refines.has(id)) refines.set(id, {})
            ;(refines.get(id)[prop] ??= []).push(textOf(el))
        } else (globals[prop] ??= []).push({ value: textOf(el), id: el.getAttribute('id') })
    }
    const refined = (el, prop) => refines.get(el?.getAttribute?.('id') ?? el?.id)?.[prop]?.[0]

    const titles = dc.title ?? []
    const main = titles.find(el => refined(el, 'title-type') === 'main') ?? titles[0]
    const roleOf = el => refined(el, 'role') ?? el.getAttributeNS(NS.OPF, 'role')
        ?? el.getAttribute('opf:role') ?? 'aut'
    const creators = (dc.creator ?? []).map(el => ({
        name: textOf(el),
        role: roleOf(el),
        sort: refined(el, 'file-as') ?? el.getAttributeNS(NS.OPF, 'file-as')
            ?? el.getAttribute('opf:file-as') ?? '',
    })).filter(x => x.name)
    const authors = creators.filter(x => x.role === 'aut')
    const people = authors.length ? authors : creators
    const series = (globals['belongs-to-collection'] ?? []).map(x => ({
        name: x.value,
        type: refined(x, 'collection-type'),
        position: parseFloat(refined(x, 'group-position')),
    })).find(x => x.type !== 'set')
        ?? (legacy['calibre:series'] ? {
            name: legacy['calibre:series'],
            position: parseFloat(legacy['calibre:series_index']),
        } : null)
    const strip = html => html ? squash(new DOMParser()
        .parseFromString(html, 'text/html').body.textContent) : ''
    const metadata = {
        title: textOf(main) || 'Untitled',
        titleSort: refined(main, 'file-as') ?? legacy['calibre:title_sort'] ?? '',
        subtitle: textOf(titles.find(el => refined(el, 'title-type') === 'subtitle')),
        author: people.map(x => x.name).join(', '),
        authorSort: people[0]?.sort ?? '',
        translator: creators.concat((dc.contributor ?? []).map(el => ({
            name: textOf(el), role: roleOf(el) }))).find(x => x.role === 'trl')?.name ?? '',
        language: textOf(dc.language?.[0]) || '',
        description: strip(textOf(dc.description?.[0])),
        publisher: textOf(dc.publisher?.[0]),
        published: textOf(dc.date?.[0]),
        subjects: (dc.subject ?? []).map(textOf).filter(Boolean),
        identifier: textOf(opf.getElementById(
            opf.documentElement.getAttribute('unique-identifier')) ?? dc.identifier?.[0]),
        series: series?.name ? series : null,
    }
    const rendition = {}
    for (const [key, vals] of Object.entries(globals))
        if (key?.startsWith(PREFIX.rendition))
            rendition[camel(key.slice(PREFIX.rendition.length))] = vals[0].value
    if (legacy['fixed-layout'] === 'true') rendition.layout ??= 'pre-paginated'
    return { metadata, rendition, legacy }
}

/* ----------------------------- navigation ----------------------------- */

const parseNav = (doc, resolve) => {
    const { $, $$, $$$ } = childGetter(doc, NS.XHTML)
    const parseLI = $li => {
        const $a = $($li, 'a') ?? $($li, 'span')
        const $ol = $($li, 'ol')
        const href = $a?.getAttribute('href')
        return {
            label: textOf($a) || $a?.getAttribute('title') || '',
            href: href ? resolve(href) : null,
            type: $a?.getAttributeNS(NS.EPUB, 'type')?.split(/\s/),
            subitems: $ol ? $$($ol, 'li').map(parseLI) : null,
        }
    }
    const out = {}
    for (const $nav of $$$(doc, 'nav')) {
        const types = $nav.getAttributeNS(NS.EPUB, 'type')?.split(/\s/)
            ?? $nav.getAttribute('epub:type')?.split(/\s/) ?? []
        const $ol = $nav.getElementsByTagName('ol')[0]
        if (!$ol) continue
        const list = () => $$($ol, 'li').map(parseLI)
        if (types.includes('toc')) out.toc ??= list()
        else if (types.includes('landmarks')) out.landmarks ??= list()
    }
    return out
}

const parseNCX = (doc, resolve) => {
    const { $, $$ } = childGetter(doc, NS.NCX)
    const parseItem = el => {
        const src = $(el, 'content')?.getAttribute('src')
        const subs = $$(el, 'navPoint')
        return {
            label: textOf($(el, 'navLabel')),
            href: src ? resolve(src) : null,
            subitems: subs.length ? subs.map(parseItem) : null,
        }
    }
    const $map = $(doc.documentElement, 'navMap')
    return { toc: $map ? $$($map, 'navPoint').map(parseItem) : null }
}

/* ------------------------- font deobfuscation ------------------------- */

const deobfuscate = async (key, length, blob) => {
    const array = new Uint8Array(await blob.slice(0, length).arrayBuffer())
    for (let i = 0; i < array.length; i++) array[i] ^= key[i % key.length]
    return new Blob([array, blob.slice(length)], { type: blob.type })
}

const getIdentifierText = opf => textOf(
    opf.getElementById(opf.documentElement.getAttribute('unique-identifier'))
    ?? opf.getElementsByTagNameNS(NS.DC, 'identifier')[0])

const ALGORITHMS = {
    'http://www.idpf.org/2008/embedding': async opf => {
        const id = getIdentifierText(opf).replaceAll(/[\u0020\u0009\u000d\u000a]/g, '')
        const key = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(id)))
        return blob => deobfuscate(key, 1040, blob)
    },
    'http://ns.adobe.com/pdf/enc#RC': async opf => {
        const uuid = [...opf.getElementsByTagNameNS(NS.DC, 'identifier')].map(textOf)
            .map(x => x.split(':').pop())
            .find(x => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x)) ?? ''
        const hex = uuid.replaceAll('-', '')
        const key = Uint8Array.from({ length: 16 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16))
        return blob => deobfuscate(key, 1024, blob)
    },
}

/* -------------------------------- book -------------------------------- */

const blobToDataURL = blob => new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
})

const placeholder = ({ width, height }) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="${NS.SVG}" width="${width}" height="${height}"/>`)}`

export class Epub {
    #zip
    #urls = new Map()
    #css = new Map()
    #decoders = new Map()
    #manifest = new Map()

    /**
     * @param {Blob} blob
     * @param {{fontsAsData?: boolean}} options  inline fonts as data: URLs when
     *   the host page's security policy refuses blob: fonts
     */
    static async open(blob, options = {}) {
        const book = new Epub()
        book.options = options
        book.#zip = await Zip.open(blob)
        await book.#init()
        return book
    }

    async #xml(path, required) {
        const str = await this.#zip.text(path)
        if (!str) {
            if (required) throw new Error(`This EPUB is missing ${path}.`)
            return null
        }
        let doc = new DOMParser().parseFromString(str.replace(/^[^<]+/, ''), MIME.XML)
        if (doc.querySelector('parsererror')) {
            // tolerate stray ampersands and unknown HTML entities
            const fixed = str.replace(/^[^<]+/, '')
                .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);)([a-z]+;)?/gi,
                    (_, ent) => ent ? decodeEntity('&' + ent) : '&amp;')
            doc = new DOMParser().parseFromString(fixed, MIME.XML)
            if (doc.querySelector('parsererror')) {
                if (required) throw new Error(`This EPUB has a damaged file: ${path}.`)
                return null
            }
        }
        return doc
    }

    async #init() {
        const container = await this.#xml('META-INF/container.xml')
        let opfPath = container && [...container.getElementsByTagNameNS('*', 'rootfile')]
            .find(el => !el.hasAttribute('media-type')
                || el.getAttribute('media-type') === 'application/oebps-package+xml')
            ?.getAttribute('full-path')
        opfPath ??= this.#zip.names.find(n => /\.opf$/i.test(n))
        if (!opfPath) throw new Error('This file does not contain a book.')
        const opf = await this.#xml(decodeURI(opfPath), true)

        await this.#initEncryption(opf)

        const { $, $$ } = childGetter(opf, NS.OPF)
        const root = opf.documentElement
        const resolve = url => resolveURL(url, opfPath)
        const byId = new Map()
        for (const el of $$($(root, 'manifest'), 'item')) {
            const item = getAttributes('href', 'id', 'media-type', 'properties')(el)
            if (!item.href) continue
            item.href = resolve(item.href)
            item.properties = item.properties?.split(/\s+/) ?? []
            byId.set(item.id, item)
            this.#manifest.set(item.href, item)
        }
        const items = [...byId.values()]
        const $spine = $(root, 'spine')

        const { metadata, rendition, legacy } = getMetadata(opf)
        this.metadata = metadata
        this.rendition = rendition
        const ibooks = await this.#xml('META-INF/com.apple.ibooks.display-options.xml')
            ?? await this.#xml('META-INF/com.kobobooks.display-options.xml')
        if (textOf(ibooks?.querySelector('option[name="fixed-layout"]')) === 'true')
            rendition.layout ??= 'pre-paginated'
        this.fixedLayout = rendition.layout === 'pre-paginated'
        this.rtl = $spine?.getAttribute('page-progression-direction') === 'rtl'
            || (!$spine?.getAttribute('page-progression-direction')
                && RIGHT_TO_LEFT.test(metadata.language))

        this.sections = []
        for (const el of $spine ? $$($spine, 'itemref') : []) {
            const item = byId.get(el.getAttribute('idref'))
            if (!item || !this.#zip.has(item.href)) continue
            const props = el.getAttribute('properties')?.split(/\s+/) ?? []
            const layout = props.includes('rendition:layout-pre-paginated') ? true
                : props.includes('rendition:layout-reflowable') ? false : this.fixedLayout
            this.sections.push({
                index: this.sections.length,
                href: item.href,
                item,
                linear: el.getAttribute('linear') !== 'no',
                fixed: layout,
                size: this.#zip.size(item.href),
            })
        }
        if (!this.sections.length) throw new Error('This EPUB has no readable chapters.')
        // vertical Japanese and Chinese is set in horizontal lines here, so its pages turn that way too
        if (/^(ja|zh)\b/i.test(metadata.language) && this.sections.some(s => !s.fixed)) this.rtl = false
        if (!this.sections.some(s => s.linear)) for (const s of this.sections) s.linear = true

        const navItem = items.find(i => i.properties.includes('nav'))
        const ncxItem = byId.get($spine?.getAttribute('toc'))
            ?? items.find(i => i.mediaType === MIME.NCX)
        if (navItem) try {
            const doc = await this.#xml(navItem.href)
            if (doc) Object.assign(this, parseNav(doc, url => resolveURL(url, navItem.href)))
        } catch (e) { console.warn(e) }
        if (!this.toc?.length && ncxItem) try {
            const doc = await this.#xml(ncxItem.href)
            if (doc) Object.assign(this, parseNCX(doc, url => resolveURL(url, ncxItem.href)))
        } catch (e) { console.warn(e) }
        this.toc ??= []
        const $guide = $(root, 'guide')
        this.landmarks ??= $guide ? $$($guide, 'reference').map(el => ({
            label: el.getAttribute('title'),
            type: el.getAttribute('type')?.split(/\s+/),
            href: resolve(el.getAttribute('href')),
        })) : []

        this.coverItem = items.find(i => i.properties.includes('cover-image'))
            ?? byId.get(legacy?.cover)
            ?? this.#manifest.get(resolve(legacy?.cover ?? '\0'))
            ?? items.find(i => /^image\//.test(i.mediaType) && /cover/i.test(i.id + i.href))
    }

    async #initEncryption(opf) {
        const doc = await this.#xml('META-INF/encryption.xml')
        if (!doc) return
        const cache = new Map()
        for (const el of doc.getElementsByTagNameNS(NS.ENC, 'EncryptedData')) {
            const algo = el.getElementsByTagNameNS(NS.ENC, 'EncryptionMethod')[0]?.getAttribute('Algorithm')
            const uri = el.getElementsByTagNameNS(NS.ENC, 'CipherReference')[0]?.getAttribute('URI')
            if (!uri) continue
            if (!ALGORITHMS[algo]) {
                // anything other than font obfuscation is DRM
                if (/\.x?html?$/i.test(uri))
                    throw new Error('This book is copy-protected (DRM) and can’t be opened outside the store’s own app.')
                continue
            }
            if (!cache.has(algo)) cache.set(algo, await ALGORITHMS[algo](opf))
            this.#decoders.set(decodeURI(uri), cache.get(algo))
        }
    }

    async #blob(href, type) {
        const blob = await this.#zip.blob(href, type)
        const decode = this.#decoders.get(href)
        return blob && decode ? decode(blob) : blob
    }

    // ---- resources ----

    #url(href, { data } = {}) {
        const key = (data ? 'd:' : 'b:') + href
        if (!this.#urls.has(key)) this.#urls.set(key, (async () => {
            const type = this.#manifest.get(href)?.mediaType ?? guessType(href)
            if (type === MIME.SVG) return this.#svgURL(href)
            const blob = await this.#blob(href, type)
            if (!blob) return ''
            return data ? blobToDataURL(blob) : URL.createObjectURL(blob)
        })().catch(e => (console.warn(e), '')))
        return this.#urls.get(key)
    }

    // an SVG used as an image can't fetch anything itself, so inline its rasters
    async #svgURL(href) {
        let str = await this.#zip.text(href)
        if (!str) return ''
        str = await replaceAsync(str, /((?:xlink:)?href\s*=\s*)(["'])(?!#|data:)([^"']+)\2/g,
            async (m, p, q, url) => {
                if (isExternal(url)) return m
                const path = resolveURL(url, href)
                return this.#zip.has(path) ? `${p}${q}${await this.#url(path, { data: true })}${q}` : m
            })
        return URL.createObjectURL(new Blob([str], { type: MIME.SVG }))
    }

    async #resolveCSS(css, base, chain) {
        // @import first (inlined, so the page needs no network and no blob: styles)
        css = await replaceAsync(css,
            /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?\s*([^;]*);/gi,
            async (_, url, media) => {
                if (isExternal(url)) return ''
                const path = resolveURL(url, base)
                if (chain.includes(path)) return ''
                const inner = await this.#stylesheet(path, chain.concat(path))
                return media.trim() ? `@media ${media} {${inner}}` : inner
            })
        return replaceAsync(css, /url\(\s*(["']?)([^"'()]*?)\1\s*\)/gi, async (m, _, url) => {
            if (!url || /^(data:|#)/i.test(url)) return m
            if (isExternal(url)) return 'url("data:,")'
            const path = resolveURL(url, base)
            const type = this.#manifest.get(path)?.mediaType ?? guessType(path)
            const isFont = /font|opentype|truetype|sfnt/i.test(type)
            const src = await this.#url(path, { data: isFont && this.options.fontsAsData })
            return `url("${src || 'data:,'}")`
        })
    }

    #stylesheet(href, chain = [href]) {
        if (!this.#css.has(href)) this.#css.set(href, (async () => {
            const css = await this.#zip.text(href)
            return css ? adaptCSS(await this.#resolveCSS(css, href, chain)) : ''
        })().catch(e => (console.warn(e), '')))
        return this.#css.get(href)
    }

    // ---- sections ----

    async rawDocument(index) {
        const { href, item } = this.sections[index]
        const str = await this.#zip.text(href) ?? ''
        if (item.mediaType === MIME.SVG) {
            const svg = new DOMParser().parseFromString(str, MIME.SVG)
            const doc = document.implementation.createHTMLDocument('')
            const out = new DOMParser().parseFromString(
                `<html xmlns="${NS.XHTML}"><head></head><body></body></html>`, MIME.XHTML)
            if (!svg.querySelector('parsererror'))
                out.documentElement.lastChild.append(out.importNode(svg.documentElement, true))
            return out ?? doc
        }
        const doc = new DOMParser().parseFromString(str, MIME.XHTML)
        if (doc.querySelector('parsererror') || !doc.documentElement?.namespaceURI
        || doc.documentElement.localName !== 'html')
            return new DOMParser().parseFromString(str, MIME.HTML)
        return doc
    }

    /**
     * Returns a parsed, sanitised document for one section with every resource
     * resolved. With `measure`, raster images are replaced by same-size
     * placeholders so page counting never decodes a picture.
     */
    async sectionDocument(index, { measure = false } = {}) {
        const { href } = this.sections[index]
        const doc = await this.rawDocument(index)
        sanitize(doc)

        const jobs = []
        const image = async (el, attr, ns) => {
            const url = ns ? el.getAttributeNS(ns, attr) : el.getAttribute(attr)
            const set = v => ns ? el.setAttributeNS(ns, 'xlink:' + attr, v) : el.setAttribute(attr, v)
            if (!url || /^data:/i.test(url)) return
            if (isExternal(url)) return set('data:,')
            const path = resolveURL(url, href)
            if (!this.#zip.has(path)) return
            if (el.localName === 'img' && (this.#manifest.get(path)?.mediaType ?? guessType(path)) === MIME.SVG)
                el.setAttribute('data-svg', '')
            if (measure && el.localName === 'img') {
                const dim = await this.#imageSize(path)
                if (dim) return set(placeholder(dim))
            }
            set(await this.#url(path))
        }
        for (const el of doc.querySelectorAll('img[src], audio[src], video[src], source[src], track[src], input[src]')) {
            if (el.localName === 'img') el.removeAttribute('loading')
            jobs.push(image(el, 'src'))
        }
        for (const el of doc.querySelectorAll('[srcset]')) el.removeAttribute('srcset')
        for (const el of doc.querySelectorAll('[poster]')) jobs.push(image(el, 'poster'))
        for (const el of doc.getElementsByTagNameNS(NS.SVG, 'image')) {
            if (el.hasAttributeNS(NS.XLINK, 'href')) jobs.push(image(el, 'href', NS.XLINK))
            if (el.hasAttribute('href')) jobs.push(image(el, 'href'))
        }
        for (const el of doc.querySelectorAll('object[data]')) jobs.push((async () => {
            // <object> is only ever used for pictures in books: show it as one
            const path = resolveURL(el.getAttribute('data'), href)
            const type = el.getAttribute('type') ?? guessType(path)
            if (!/^image\//.test(type) || !this.#zip.has(path)) return
            const img = doc.createElementNS(NS.XHTML, 'img')
            img.setAttribute('src', await this.#url(path))
            for (const a of ['class', 'id', 'style', 'width', 'height'])
                if (el.hasAttribute(a)) img.setAttribute(a, el.getAttribute(a))
            el.replaceWith(img)
        })())
        for (const el of doc.querySelectorAll('link')) {
            const rel = el.getAttribute('rel')?.toLowerCase() ?? ''
            const url = el.getAttribute('href')
            if (!rel.includes('stylesheet') || rel.includes('alternate') || !url || isExternal(url)) {
                el.remove()
                continue
            }
            const style = doc.createElementNS(NS.XHTML, 'style')
            const media = el.getAttribute('media')
            el.replaceWith(style)
            jobs.push(this.#stylesheet(resolveURL(url, href)).then(css => {
                style.textContent = media && !/^(all|screen)?$/i.test(media.trim())
                    ? (matchMedia(media).matches ? css : '') : css
            }))
        }
        for (const el of doc.querySelectorAll('style')) if (el.textContent) jobs.push(
            this.#resolveCSS(el.textContent, href, [href])
                .then(css => { el.textContent = adaptCSS(css) }))
        for (const el of doc.querySelectorAll('[style]')) {
            const css = el.getAttribute('style')
            if (/url\(/i.test(css)) jobs.push(this.#resolveCSS(css, href, [href])
                .then(css => el.setAttribute('style', adaptInline(css))))
            else el.setAttribute('style', adaptInline(css))
        }
        await Promise.all(jobs)
        return doc
    }

    async #imageSize(path) {
        const key = 's:' + path
        if (!this.#urls.has(key)) this.#urls.set(key, (async () => {
            const type = this.#manifest.get(path)?.mediaType ?? guessType(path)
            if (type === MIME.SVG) return null
            const blob = await this.#zip.blob(path, type)
            return blob ? imageSize(blob) : null
        })().catch(() => null))
        return this.#urls.get(key)
    }

    /** Resolve a link found in section `from` to { index, hash }. */
    resolve(href, from) {
        const abs = from == null ? href : resolveURL(href, this.sections[from].href)
        const [path, hash = ''] = abs.split('#')
        let index = this.sections.findIndex(s => s.href === path)
        if (index < 0) index = this.sections.findIndex(s => s.href.toLowerCase() === path.toLowerCase())
        return index < 0 ? null : { index, hash: safeDecode(hash) }
    }

    async cover() {
        const asImage = async item => {
            if (!item) return null
            if (item.mediaType === MIME.SVG) {
                const url = await this.#url(item.href)
                return url ? { url, svg: true } : null
            }
            const blob = await this.#blob(item.href, item.mediaType)
            return blob?.size ? { blob } : null
        }
        if (this.coverItem && /^image\//.test(this.coverItem.mediaType)) {
            const c = await asImage(this.coverItem)
            if (c) return c
        }
        // no declared cover: use the picture on a cover-like first page
        const first = this.sections[0]
        const doc = await this.rawDocument(0)
        const img = doc.querySelector('img[src]')
        const svgImg = doc.getElementsByTagNameNS(NS.SVG, 'image')[0]
        const src = img?.getAttribute('src') ?? svgImg?.getAttributeNS(NS.XLINK, 'href')
            ?? svgImg?.getAttribute('href')
        const text = squash(doc.body?.textContent ?? doc.documentElement.textContent)
        if (src && text.length < 200) {
            const path = resolveURL(src, first.href)
            return asImage(this.#manifest.get(path) ?? { href: path, mediaType: guessType(path) })
        }
        return null
    }

    async destroy() {
        for (const [key, p] of this.#urls) if (key[0] === 'b') {
            const url = await p
            if (url?.startsWith?.('blob:')) URL.revokeObjectURL(url)
        }
        this.#urls.clear()
        this.#css.clear()
    }
}

const safeDecode = s => { try { return decodeURIComponent(s) } catch { return s } }

const TYPES = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
    webp: 'image/webp', svg: MIME.SVG, avif: 'image/avif', bmp: 'image/bmp',
    ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
    css: MIME.CSS, mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'video/mp4', ogg: 'audio/ogg',
}
const guessType = path => TYPES[path.split('.').pop().toLowerCase()] ?? 'application/octet-stream'

let entityEl
const decodeEntity = ent => {
    entityEl ??= document.createElement('textarea')
    entityEl.innerHTML = ent
    const s = entityEl.value
    return s === ent ? ent.replace('&', '&amp;') : s
}

// Books are untrusted: no scripts, no handlers, no embedded documents.
const sanitize = doc => {
    for (const el of doc.querySelectorAll('script, iframe, frame, embed, applet, base, meta[http-equiv], form > input[type="submit"], template'))
        el.remove()
    const it = doc.createTreeWalker(doc.documentElement, NodeFilter.SHOW_ELEMENT)
    for (let el = it.currentNode; el; el = it.nextNode()) {
        for (const { name, value } of [...el.attributes ?? []])
            if (/^on/i.test(name) || (/^(href|xlink:href|src|action|formaction)$/i.test(name)
                && /^\s*javascript:/i.test(value))) el.removeAttribute(name)
        if (el.hasAttribute('autoplay')) el.removeAttribute('autoplay')
        if (el.hasAttribute('contenteditable')) el.removeAttribute('contenteditable')
    }
}
