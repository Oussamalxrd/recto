// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// English, out of the English Wiktionary, which explains the words of every language: only the English ones are taken.
// prepare() gives an entry the shape source.mjs reads, the rest is what languages.mjs explains.
import { languages as spoken } from '../../web/js/dictionary/languages.js'
import { shorten } from './source.mjs'

const KIND = { noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', name: 'proper noun', intj: 'interjection', prep: 'preposition', pron: 'pronoun', det: 'determiner', conj: 'conjunction', num: 'numeral', article: 'article', particle: 'particle',
    contraction: 'contraction', phrase: 'phrase', prep_phrase: 'phrase', adv_phrase: 'phrase', proverb: 'proverb', postp: 'postposition' }
const GONE = new Set(['obsolete', 'archaic', 'dated', 'historical'])
/** Spellings nobody meets in a book, or that a book uses only to show how somebody talks. */
const WRONG = new Set(['misspelling', 'deliberate', 'Internet', 'abbreviation', 'initialism', 'clipping', 'pronunciation-spelling', 'eye-dialect', 'romanization', 'Early', 'hypercorrect', 'nonstandard', 'proscribed', 'Roman', 'Arabic', 'morse-code', 'canonical', 'table-tags', 'inflection-template', 'class', 'error-unrecognized-form'])
const NAMED = /^(?:(?:An?|The) )?(?:(?:[\w-]+ )?(?:surname|male given name|female given name|unisex given name|given name))/
const PLACE = /\b(?:town|village|hamlet|suburb|locality|census-designated|unincorporated|community|municipality|civil parish|township|borough|commune|neighbou?rhood|district|county|river|creek|lake|barangay|settlement|ghost town|raion|oblast|province|prefecture|station|estate|CDP|parish|city|area|island|street|road)\b/

/** "third-person singular present", "past tense and past participle": what a form in the table is. */
const said = tags => {
    const t = new Set(tags)
    if (t.has('plural') && !t.has('present') && !t.has('past')) return 'plural'
    if (t.has('participle')) return t.has('past') ? 'past participle' : 'present participle'
    if (t.has('past')) return t.has('second-person') ? 'archaic past tense' : 'past tense'
    if (t.has('comparative')) return 'comparative'
    if (t.has('superlative')) return 'superlative'
    if (t.has('present') && t.has('second-person') && (t.has('archaic') || t.has('singular'))) return 'archaic second-person singular present'
    if (t.has('present') && t.has('third-person')) return t.has('archaic') ? 'archaic third-person singular present' : 'third-person singular present'
    return ''
}
// "dated form of", but not "an ordinal form of" or "in the form of a cup": those are meanings
const VARIANT = /^((?:[\p{L}, /-]+ )?spelling|(?:(?:alternative|alternate|variant|obsolete|archaic|dated|rare|uncommon|nonstandard|informal|colloquial|dialectal|regional|elongated|emphatic|shortened|short|clipped|contracted|reduced|apheretic|aphetic|apocopic|syncopic|prevocalic|minced|mistaken|erroneous|feminist|letter|case|vernacular|early|former|modern|latinized|inflected|simple|present|past|singular|plural|first-person|second-person|third-person|and|or|African-American|American|British|Oxford|Scottish|Irish|UK|US|Northern|Southern|England)[,/ -]+)+form) of ([\p{L}'’. -]+?)(?: \(|[:;,.]|$)/iu
const LABELS = /^\(([^()]*(?:\([^()]*\)[^()]*)*)\) */
/** The labels between the brackets. A comma inside quotation marks or brackets, or before "or …" and "etc", parts none: 'with "your", "his", etc.' */
const moods = text => {
    const out = []
    for (const part of text.split(/, /)) {
        const last = out.at(-1), open = last && (last.match(/\(/g) ?? []).length > (last.match(/\)/g) ?? []).length
        if (last && (open || /^etc\.?$/.test(part) || /^(?:["“'‘]|(?:or|and|etc|but) ?\b|(?:of|at|on|up|to|by|for|her|his|ox|in|round|with)$)/.test(part) && /["”'’]$|\b(?:with|by|as|of|in|on|at|off|against|from|such|used|bull)\b/.test(last))) out[out.length - 1] = last + ', ' + part
        else out.push(part.trim())
    }
    return out
}
// what stands before a meaning by mistake: "; public talk", "# To fit frets on"
const LEFT = /^(?:[;,|#*=}\s]+(?=[\p{L}(“])|or (?=\(\w+\) \p{Lu}))/u
// labels that say nothing to a reader
const DULL = /^(?:(?:un)?countable(?: and uncountable)?|usually uncountable|not comparable|comparable|also figuratively|in the plural|transitive and intransitive|also|and|etc\.?|an?|the|to|of|on|at|en|by|obsolete form of|[^\p{L}\p{N}]*)$/iu

export const en = {
    ...spoken.en, edition: 'en', source: 'Wiktionary', ranked: true,
    site: 'https://en.wiktionary.org/', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    skip: { pos: ['character', 'symbol', 'suffix', 'prefix', 'affix', 'infix', 'interfix', 'circumfix', 'punct', 'combining_form', 'root'], title: [], letter: /^[^aio]$/i },
    names: ['name'],
    shy: new Set(['art']), // "thou art" is from be, but only after "thou"
    prepare(e) {
        const out = { word: e.word, pos: e.pos, pos_title: KIND[e.pos] ?? e.pos, lang_code: e.lang_code, tags: [], translations: e.translations, derived: e.derived }
        out.sounds = (e.sounds ?? []).filter(s => /^\/.+\/$/.test(s.ipa ?? '') && !/ /.test(s.ipa))
        const formOf = [], senses = [], heads = new Map, synonyms = []
        const loose = s => (s.tags ?? []).some(x => /^(?:nonstandard|dialectal|colloquial|slang|proscribed|obsolete|archaic)$/.test(x)), proper = e.senses?.some(s => s.form_of && !loose(s))
        for (const s of e.senses ?? []) {
            if (proper && s.form_of && loose(s)) continue // "had went"
            if (e.word === 'able' && s.form_of) continue // a participle of "can", Wiktionary says
            const t = new Set(s.tags ?? []), all = s.glosses ?? [], last = (all.at(-1) ?? '').trim().replace(LEFT, '')
            if (!last || t.has('misspelling') || /^(?:Misspelling|Eye dialect|Deliberate misspelling)/i.test(last)) continue
            const variant = !s.form_of && !/given name|surname/.test(last) && VARIANT.exec(last), of = s.form_of ?? s.alt_of ?? (variant ? [{ word: variant[2] }] : null)
            // "Contraction of it + is", "Acronym of North Atlantic Treaty Organization" and "Abbreviation of et cetera: and so on …" say all there is to say; the drive in "Dr." is no reader's
            // ... and "thou" is only "nominative singular of ye (“you”)"
            const whole = e.pos === 'pron' && !!s.form_of?.[0].extra || s.alt_of && (e.pos === 'contraction' || /^Contraction of/.test(last) || e.pos === 'phrase' && s.alt_of[0].extra || e.translations?.length > 9 && / /.test(s.alt_of[0].word) && /^(?:Acronym|Initialism) of/.test(last))
            if (s.alt_of && t.has('abbreviation') && !whole && s !== e.senses[0]) continue
            if (of && !whole && !(s.form_of && of[0].extra?.length > 20)) { // "plural of person: a body of persons considered …" is a meaning, too
                const words = of.flatMap(o => s.form_of ? o.word.split(/ and |, | or /) : [o.word]).filter(w => /^[\p{L}'’ .-]+$/u.test(w) && w !== e.word)
                for (const word of words) formOf.push({ glosses: [last], [s.form_of && !loose(s) ? 'form_of' : 'alt_of']: [{ word }] })
                if (words.length || !s.form_of && !variant) continue
            } else if (of && !whole) formOf.push({ glosses: [last.split(':')[0]], form_of: [{ word: of[0].word }] })
            // a common part and special ones: 2, 2a, 2b
            const mood = LABELS.exec((s.raw_glosses ?? []).at(-1) ?? last)?.[1], x = { glosses: [last], examples: s.examples }
            if (mood && !last.startsWith('(')) x.raw_tags = [...new Set(moods(mood).filter(l => l && !DULL.test(l)))].slice(0, 5)
            if (all.length > 1) {
                const top = all[0].trim()
                let h = heads.get(top)
                if (!h) { heads.set(top, h = { no: heads.size + 1, n: 0 }); senses.push({ glosses: [top], sense_index: String(h.no) }) }
                x.sense_index = h.no + (h.n < 26 ? String.fromCharCode(97 + h.n) : ''); h.n++
            } else { x.sense_index = String(heads.size + 1); heads.set(last, { no: heads.size + 1, n: 0 }) }
            senses.push(x)
            for (const y of (s.synonyms ?? []).slice(0, 6)) if (!/^Thesaurus:/.test(y.word)) synonyms.push({ word: y.word, sense_index: x.sense_index })
        }
        for (const y of e.synonyms ?? []) if (!/^Thesaurus:/.test(y.word) && !y.tags?.some(t => GONE.has(t))) synonyms.push({ word: y.word })
        // the list of every meaning's synonyms already has them
        const seen = new Set; out.synonyms = synonyms.filter(y => y.word !== e.word && !seen.has(y.word) && seen.add(y.word))
        if (senses.every((s, i) => s.sense_index === String(i + 1))) for (const s of senses) delete s.sense_index // counted anyway
        out.senses = [...senses, ...formOf]
        out.forms = (e.forms ?? []).flatMap(f => {
            const t = f.tags ?? []
            if (e.word === 'can' && f.form === 'able' || e.word === 'thou' && e.pos === 'pron' || / /.test(f.form) || f.form.length === 1 || f.form.endsWith('.') && !e.word.endsWith('.') && !spoken.en.capital(e.word) || t.some(x => WRONG.has(x))) return []
            if (/^[\p{Lu}.]{2,}$/u.test(f.form) && !/^[\p{Lu}.]{2,}$/u.test(e.word)) return [] // "FEB" for full English breakfast
            if (t.includes('alternative') || t.includes('obsolete')) return [{ form: f.form, tags: ['variant', 'obsolete'], spare: true }]
            const what = said(t); return what ? [{ form: f.form, tags: [what.replaceAll(' ', '-')], what }] : []
        })
        if (/^['’]\p{L}/u.test(e.word)) out.forms.push({ form: e.word.slice(1), tags: ['variant'] }) // a tap on "’tis" marks only the letters
        // the tree in front of the words "From Middle English …" is a picture that has lost its lines
        const lines = (e.etymology_text ?? '').split('\n')
        if (/^Etymology tree/.test(lines[0])) { let i = lines.findIndex((l, i) => i && (l.length > 60 || /^(?:From|Inherited|Borrowed|Learned|Coined|Blend|Compound|Clipping|Back-formation|Perhaps|Probably|Uncertain|Unknown|Equivalent|By surface)\b/.test(l))); lines.splice(0, i < 0 ? lines.length : i) }
        const origin = lines.join(' ').trim(); if (origin) out.etymology_texts = [origin]
        return out
    },
    most: { own: 2, example: 200, quote: 110, source: 60, origin: 180, synonyms: 14 },
    /** "1837, James Edward Alexander, Narrative of a Voyage …, volume 1, London: …" → year, author, title. */
    quoted: ref => shorten(ref.split('\n')[0].replace(/\[[^\]]*\]/g, '').replace(/→\w+.*$/, '').replace(/,? (?:in |chapter|volume|part|page|pages|act|canto|stanza|line|lines|book|section|translated|edited|published|edition|London|New York|episode|season|written|spoken|track|performed|letter)\b.*$/i, '').replace(/\s+/g, ' ').replace(/[\s,;:(]+$/, ''), 70),
    form: s => s,
    regular: (form, word) => form === word + 's' || form === word + 'es' || form === word + 'ed' || form === word + 'd' || form === word + 'ing' || form === word.replace(/e$/, 'ing') || form === word.replace(/y$/, 'ies') || form === word.replace(/y$/, 'ied') || form === word + 'er' || form === word + 'est' || form === word + 'r' || form === word + 'st',
    relation(s) {
        const m = /^(.*?) (?:form )?of /.exec(s)?.[1] ?? ''
        if (/plural/.test(m) && !/present|past/.test(m)) return 'plural'
        if (/simple past and past participle|past tense and past participle/.test(m)) return 'past tense and past participle'
        if (/past participle/.test(m)) return 'past participle'
        if (/present participle/.test(m)) return 'present participle'
        if (/past/.test(m)) return /archaic|second-person/.test(m) ? 'archaic past tense' : 'past tense'
        if (/third-person singular .*present/.test(m)) return /archaic/.test(m) ? 'archaic third-person singular present' : 'third-person singular present'
        if (/second-person singular .*present/.test(m)) return 'archaic second-person singular present'
        if (/present/.test(m)) return 'present tense'
        if (/comparative/.test(m)) return 'comparative'
        if (/superlative/.test(m)) return 'superlative'
        return m.length < 40 ? m[0]?.toLowerCase() + m.slice(1) || '' : ''
    },
    /** What a variant is called: "alternative spelling", "archaic form". */
    variant(s) {
        const said = VARIANT.exec(s ?? '')?.[1]; if (!said) return 'variant'
        const from = /spelling$/.test(said) && (/\b(?:US|American)\b/.test(said) ? 'American' : /\b(?:UK|British|Commonwealth)\b/.test(said) ? 'British' : '')
        return from ? from + ' spelling' : /^(?:\p{Lu}{2}|British|American|Scottish|Irish|Canadian|Australian|African|Northern)/u.test(said) ? said.slice(0, 60) : said[0].toLowerCase() + said.slice(1, 60)
    },
    relations(all) {
        const s = new Set(all)
        if ([...s].some(x => /(?:spelling|form)$/.test(x))) s.delete('variant') // which says less
        if (s.has('past tense') && s.has('past participle')) { s.delete('past tense'); s.delete('past participle'); s.add('past tense and past participle') }
        if (s.has('past tense and past participle')) { s.delete('past tense'); s.delete('past participle') }
        if ([...s].some(x => /participle|third|plural/.test(x))) s.delete('present tense') // "been" was a present once
        const now = [...s].filter(x => x && !/^archaic/.test(x)); if (now.length) return now.slice(0, 2).join('; ')
        return [...s].filter(Boolean).slice(0, 2).join('; ')
    },
    participle: [], participles: /participle/,
    formTitles: [], baseIn: () => undefined, counterpart: {}, gender: {},
    head: { noun: [['plural', 'plural']], verb: [['past', 'past-tense'], ['past participle', 'past-participle']], adj: [['comparative', 'comparative'], ['superlative', 'superlative']] },
    gone: /^(?:obsolete|archaic|rare|dated|dialectal|Scotland|slang|historical|uncommon|Internet|nonstandard)\b/,
    usual: { be: 'verb', have: 'verb', do: 'verb', go: 'verb', say: 'verb', see: 'verb', can: 'verb', will: 'verb', may: 'verb', must: 'verb', shall: 'verb', find: 'verb', make: 'verb', know: 'verb', think: 'verb', take: 'verb', come: 'verb', leave: 'verb', feel: 'verb', get: 'verb', like: 'preposition', not: 'adverb', well: 'adverb', then: 'adverb', there: 'adverb', so: 'adverb', now: 'adverb', here: 'adverb',
        just: 'adverb', very: 'adverb', even: 'adverb', still: 'adverb', ever: 'adverb', never: 'adverb', yet: 'adverb', too: 'adverb', only: 'adverb', once: 'adverb', away: 'adverb', back: 'adverb', down: 'adverb', up: 'adverb', out: 'adverb', off: 'adverb', no: 'determiner', what: 'pronoun', one: 'numeral', I: 'pronoun', a: 'article', much: 'determiner', long: 'adjective', own: 'adjective', same: 'adjective', short: 'adjective', certain: 'adjective', opposite: 'adjective', time: 'noun', post: 'noun', give: 'verb', run: 'verb', follow: 'verb', again: 'adverb', else: 'adverb', ere: 'preposition' },
    trim(e, x, count) {
        const known = e.translations?.length ?? 0, alone = !known && !e.derived?.length
        if (!/\p{Script=Latin}/u.test(x.w)) { count('entries: letters, parts of words, surnames'); return null } // Braille
        if (alone && !x.n && MODERN.test(x.w)) { count('entries: made with non-, anti-, micro- and the like, that nobody has translated'); return null }
        if (alone && (/^[\p{Lu}\d.&/-]{2,}$/u.test(x.w) || x.s.every(m => m.l?.some(l => SPECIAL.test(l))))) { count('entries: abbreviations and technical terms nobody has translated'); return null }
        const name = x.n && x.s.every(m => NAMED.test(m.t))
        if (name && /surname/.test(x.s[0].t) && x.s.length === 1) { count('entries: letters, parts of words, surnames'); return null }
        if (x.w === 'times' && x.p === 'preposition') return null // hides the times of "three times"
        if (x.n && known < 3 && x.s.every(m => PLACE.test(m.t) || NAMED.test(m.t)) && !x.s.some(m => /given name|\bcounty (?:of|in) (?:[\w-]+ ){0,2}(?:England|Scotland|Wales|Northern Ireland|Ireland|the Republic)/.test(m.t))) { count('entries: small places'); return null }
        if (alone && / /.test(x.w) && x.p !== 'verb' && x.p !== 'phrase') { count('entries: terms of several words nobody has translated'); return null }
        if (x.o && (x.n && known < 10 || !known && (MADE.test(x.o) || x.o.length > 160) || / /.test(x.w))) { delete x.o; count('origins') }
        if (alone) delete x.i
        let quotes = known > 9 || alone && x.s.some(m => m.l?.some(l => /^(?:obsolete|archaic|dated)$/.test(l))) ? 1 : 0, own = 8
        for (const m of x.s) if (m.x) {
            m.x = m.x.filter(t => typeof t === 'string' ? (known || t.length < 90) && own-- > 0 : quotes-- > 0 || !count('quotations'))
            if (!m.x.length) delete m.x
        }
        for (const m of x.s) if (m.t.length > (known ? 260 : 150)) { m.t = shorten(m.t, known ? 260 : 150); count('meanings shortened') }
        return x
    },
    labels: {}, silent: [], scraps: /^$/, old: 'variant',
}
/** What only a specialist or the internet says; a novel hardly. */
const SPECIAL = /chemistry|biochem|pharma|mineralogy|genetics|immunology|mycology|microbiology|virology|bacteriology|cytology|histology|pathology|oncology|neurolog|physiology|anatomy|surgery|medicine|biology|zoology|entomology|ichthyology|ornithology|herpetology|malacology|paleontology|taxonomy|botany|relational|combination|comput|programming|software|Internet|fandom|video games|gaming|mathematics|algebra|geometry|topology|statistics|physics|astronomy|astrophysics|geology|petrology|crystallography|electronics|engineering|telecommunications|linguistics|phon|neologism|cryptocurrency|finance|science fiction|roleplaying|texting|text messaging|Twitter|LGBT|sex|BDSM|pornography|aviation|rail transport|US politics|UK politics|furry|SEO|marketing|business|trademark|slur/i
const MODERN = /^(?:non|anti|bio|cyber|neuro|electro|micro|nano|macro|hyper|pseudo|multi|poly|photo|thermo|immuno|cardio|gastro|psycho|socio|techno|eco|geo|hydro|radio|retro|ultra|mega|giga|meta|proto|nitro|chloro|fluoro|cyclo|chemo|cyto|hemo|haemo|hepato|lipo|glyco|phospho|magneto|spectro|aero|agro|astro|auto|crypto|ethno|homo|hetero|intra|extra|inter|iso|mono|bi|tri|tetra|penta|hexa|octa|onco|osteo|patho|pharmaco|phyto|physio|post|pre|quasi|semi|sub|super|supra|tele|trans|turbo|uni|video|vaso|xeno|e)-?\p{L}{6,}(?:ation|ations|ability|ibility|ity|ize|ise|ized|ised|izing|ist|ism|ic|al|ally|ically|ive|ase|ine|ous|ology|ological|ometry|able|ible|ing|ed|ar|ary|or|er)$/u
const MADE = /^(?:Equivalent to|By surface analysis|From (?:the )?[\w’'-]+(?: \([^)]*\))? \+|From [\w’'-]+[,.]?$|Blend of|Compound of|Initialism|Clipping|See )/
