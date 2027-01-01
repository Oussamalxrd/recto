// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// From an entry of wiktextract (one line of kaikki.org's file) to what Recto shows of it.
//
//   entry: w word, p part of speech, i pronunciation, y syllables, g article, f [[name, form]], s meanings, n names only, k kind (v, a),
//          e the language it is explained in, if that is another one, a 1 if only the other edition has the word,
//          sy synonyms [[numbers, [word, or [word, label]]]], ph phrases [phrase, or [phrase, what it means]], o origin
//   meaning: n number, l labels, t text, x examples [sentence, or [sentence, where it is quoted from]], c cut by us
//
// Texts are shortened, never rewritten. What was left out is counted in `left`.
const MOST = { own: 2, example: 260, quote: 140, source: 80, origin: 700, synonyms: 24, phrases: 30 }

export const tidy = s => (s ?? '').replace(/ᵂᴾ/g, '').replace(/\^\((?:→ [^)]*|\[[^\]]*\]|)\)/g, '').replace(/\s+/g, ' ').replace(/ ([,;.:)])/g, '$1').replace(/\( /g, '(').trim()
/** Cut at the end of a sentence, or else of a word, and say so. */
export function shorten(s, most) {
    if (s.length <= most) return s
    const part = s.slice(0, most), end = Math.max(...['. ', '; ', '? ', '! '].map(x => part.lastIndexOf(x)))
    return end > most * .5 ? part.slice(0, end + 1) + ' …' : part.slice(0, part.lastIndexOf(' ')) + ' …'
}
/** "Author: Title. Paper, place date, ISBN …, Seite 7. Abgerufen am …" → what tells a reader where it is from. */
export const quoted = ref => shorten(tidy(ref.split('\n')[0]).replace(/https?:\S+/g, '')
    .replace(/[,;.(]?\s*(?:ISBN|ISSN|DNB|OCLC|Seiten?|S\.|Zitat(?: Seite)?|Originalausgabe|Erstveröffentlichung|abgerufen|Abgerufen|Zugriff|URL|Online)\b.*$/, '').replace(/[\s,;(]+$/, ''), MOST.source)

/** What a form can belong to: "vergäße" is the verb vergessen and not the adjective. */
const kinds = { verb: 'v', adj: 'a', noun: 'n', name: 'n' }

export function reader(lang) {
    const most = { ...MOST, ...lang.most }, from = lang.quoted ?? quoted
    const byWords = (e, s) => !s.form_of && !s.alt_of && lang.formTitles.includes(e.pos_title) ? lang.baseIn(tidy(s.glosses?.[0])) : undefined
    const left = {}, count = (what, n = 1) => { left[what] = (left[what] ?? 0) + n }, unknown = {}
    const labels = s => {
        const out = []
        for (const t of [...s.tags ?? [], ...s.topics ?? []]) {
            if (lang.silent.includes(t)) continue
            if (lang.labels[t]) out.push(lang.labels[t]); else unknown[t] = (unknown[t] ?? 0) + 1
        }
        for (const t of s.raw_tags ?? []) { const r = tidy(t).replace(/[,;:]+$/, ''); if (r && !lang.scraps.test(r)) out.push(r) }
        return [...new Set(out)]
    }
    /** Wiktionary's own sentences first. A quotation costs three times as much, so it stands only in an entry without them, and only whole. */
    const examples = (all, quotes) => {
        const good = (all ?? []).filter(x => x.text).map(x => [tidy(x.text), x.ref]), kept = good.filter(x => !x[1] && x[0].length <= most.example).slice(0, most.own).map(x => x[0])
        const quote = quotes && good.filter(x => x[1] && x[0].length <= most.quote).sort((a, b) => b[0].length - a[0].length)[0]
        if (quote) kept.push([quote[0], from(quote[1])])
        count('examples', good.length - kept.length)
        return kept
    }
    const meaning = (s, quotes) => {
        const all = (s.glosses ?? []).map(tidy).filter(Boolean); if (!all.length) return null
        const out = { t: all.at(-1) }, l = labels(s), x = examples(s.examples, quotes) // [the common part, the special one]: the common one has its own number
        if (s.sense_index) out.n = s.sense_index
        if (l.length) out.l = l
        if (x.length) out.x = x
        return out
    }
    const headForms = e => {
        const out = []
        for (const [name, tags, who] of lang.head[e.pos] ?? []) {
            const all = (e.forms ?? []).filter(f => !f.source && f.tags?.join() === tags && (!who || f.pronouns?.includes(who)) && !lang.regular?.(f.form, e.word) && !/^[—–-]+$/.test(f.form))
                .map(f => e.pos === 'noun' ? lang.form(tidy(f.form)) : tidy(f.form)).filter((f, i, a) => a.indexOf(f) === i).slice(0, 3)
            if (all.length) out.push([name, all.join(', ')])
        }
        return out
    }
    const synonyms = list => {
        const by = new Map; let n = 0
        for (const s of list ?? []) {
            const w = tidy(s.word), k = s.sense_index ?? ''; if (!w || w.length > 60) continue
            if (!by.has(k)) by.set(k, []); if (by.get(k).some(x => (Array.isArray(x) ? x[0] : x) === w)) continue
            const l = labels(s).join(', '); if (n++ < most.synonyms) by.get(k).push(l ? [w, l] : w); else count('synonyms')
        }
        return [...by].filter(x => x[1].length)
    }
    const phrases = e => {
        const all = [...e.expressions ?? [], ...e.proverbs ?? []].filter(p => / /.test(tidy(p.word))) // "jemanden" alone is a scrap of a template
        count('phrases', Math.max(0, all.length - most.phrases))
        return all.slice(0, most.phrases).map(p => { const note = tidy(p.note).replace(/^[!–\s-]+/, ''); return note ? [tidy(p.word), note] : tidy(p.word) })
    }

    /** null: nothing in it that anybody would look up. */
    function entry(e) {
        if (lang.skip.pos.includes(e.pos) || /^-|-$/.test(e.word) && e.pos !== 'adj' || lang.skip.title.includes(e.pos_title) || lang.skip.letter?.test(e.word)) { count('entries: letters, parts of words, surnames'); return null }
        const real = e.senses.filter(s => !s.form_of && !s.alt_of && !byWords(e, s)), own = real.some(m => m.examples?.some(x => x.text && !x.ref && x.text.length <= most.example)),
            s = real.map(m => meaning(m, !own)).filter(Boolean)
        if (real.length > s.length) count('meanings without a text', real.length - s.length)
        if (!s.length) { if (real.length) count('entries: without a meaning'); return null }
        const out = { w: tidy(e.word), p: e.pos_title ?? '' }, ipa = e.sounds?.find(x => x.ipa && /[^[\]\s…/]/.test(x.ipa))?.ipa
        if (lang.names.includes(e.pos)) out.n = 1
        if (kinds[e.pos] && kinds[e.pos] !== 'n') out.k = kinds[e.pos]
        if (ipa) out.i = ipa
        if (e.hyphenations?.[0]?.parts?.length > 1) out.y = e.hyphenations[0].parts.join('·')
        const g = Object.keys(lang.gender).filter(k => e.tags?.includes(k)).map(k => lang.gender[k]); if (g.length && ['noun', 'name'].includes(e.pos)) out.g = g.join(', ')
        const f = headForms(e), sy = synonyms(e.synonyms), ph = phrases(e), o = tidy(e.etymology_texts?.join('; '))
        if (f.length) out.f = f
        out.s = s
        if (sy.length) out.sy = sy
        if (ph.length) out.ph = ph
        if (o) { out.o = shorten(o, most.origin); if (o.length > most.origin) count('origins shortened') }
        return out
    }

    // forms that are no forms of the word: the helping verb and short signs, or the small counterpart, which is a word of its own
    const other = ['auxiliary', 'abbreviation', 'symbol', 'transcription', 'diminutive', 'augmentative', 'affective']
    /** { form, base, kind, participle, old, what, spare }. spare: only if the form has no entry itself. */
    function forms(e) {
        const out = [], name = lang.names.includes(e.pos)
        const add = (form, base, more) => { form = lang.form(tidy(form)); if (form && base && form !== base && !/\s/.test(form) && /\p{L}/u.test(form)) out.push({ form, base, kind: kinds[e.pos] ?? '', what: '', ...more }) }
        for (const s of e.senses) {
            const what = lang.relation(tidy(s.glosses?.[0])), participle = lang.participle.includes(e.pos_title) || !!lang.participles?.test(what), b = byWords(e, s)
            if (b) add(e.word, b, { participle, what })
            for (const b of s.form_of ?? []) add(e.word, tidy(b.word).replace(/[,;.]+$/, ''), { participle, what })
            for (const b of s.alt_of ?? []) add(e.word, tidy(b.word), { kind: '', old: true, what: lang.variant?.(tidy(s.glosses?.at(-1))) ?? lang.old })
        }
        for (const p of e.points ?? []) out.push({ form: tidy(e.word), base: p.word, kind: p.kind ?? kinds[e.pos] ?? '', what: p.what, participle: !!lang.participles?.test(p.what), loose: true })
        for (const f of e.forms ?? []) {
            const t = f.tags ?? [], variant = t.some(x => ['variant', 'alternative', 'obsolete'].includes(x)), mate = t.length === 1 && lang.counterpart[t[0]]
            if (other.some(x => x === 'auxiliary' ? t.includes(x) && !f.source : t.includes(x)) || name && (variant || mate)) continue
            if (mate) { add(f.form, tidy(e.word), { what: mate, spare: true }); continue }
            const old = t.includes('obsolete'); add(f.form, tidy(e.word), { participle: t.includes('participle-2') || t.includes('participle') || !!lang.participles?.test(f.what), old, spare: f.spare, loose: variant, what: old ? lang.old : f.what ?? '' })
        }
        return out
    }
    return { entry: lang.trim ? e => { const x = entry(e); return x && lang.trim(e, x, count) } : entry, forms, labels, left, unknown }
}
