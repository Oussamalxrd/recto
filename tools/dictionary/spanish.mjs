// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Spanish, out of the Spanish Wiktionary. prepare() gives an entry the shape source.mjs reads, the rest is what languages.mjs explains.
import { languages as spoken } from '../../web/js/dictionary/languages.js'
import { reader, shorten } from './source.mjs'
import { en } from './english.mjs'

const NTH = { 'first-person': 1, 'second-person': 2, 'third-person': 3 }
const TENSES = ['presente de indicativo', 'pretérito imperfecto de indicativo', 'pretérito perfecto simple de indicativo', 'futuro de indicativo', 'condicional', 'presente de subjuntivo', 'pretérito imperfecto de subjuntivo', 'futuro de subjuntivo', 'imperativo']
const person = (n, number, tense) => `${n}.ª persona del ${number} del ${tense}`
/** "gerund", or the person, mood and tense of a form in the table. */
const said = t => {
    if (t.has('gerund')) return 'gerundio'
    if (t.has('participle')) return 'participio'
    const n = Object.keys(NTH).find(x => t.has(x)); if (!n) return null
    const past = t.has('imperfect') ? 'pretérito imperfecto' : t.has('perfect') ? 'pretérito perfecto simple' : t.has('future') ? 'futuro' : 'presente'
    const tense = t.has('imperative') ? 'imperativo' : t.has('conditional') ? 'condicional' : t.has('subjunctive') ? (past === 'pretérito perfecto simple' ? 'pretérito imperfecto' : past) + ' de subjuntivo' : past + ' de indicativo'
    return person(NTH[n], t.has('plural') ? 'plural' : 'singular', tense)
}
const OF = '(?:de la palabra |del verbo |del |de |d’)?[«"“]?([\\p{L}-]+)[»"”]?[₀-₉⁻₋]*(?: ?\\([^)]*\\))?\\.?$'
const FORM = new RegExp(`^(?:Gerundio|Participio|Forma (?:del |de )?(?:plural|femenin|masculin|singular|pronominal)|Plural|Femenino|Masculino|Comparativo|Superlativo|Apócope)(?: (?!de(?:l|)\\b)\\p{L}+)* ${OF}`, 'u')
const VARIANT = new RegExp(`^(?:Variante|Grafía)(?: (?!de(?:l|)\\b)\\p{L}+,?)* ${OF}`, 'u')
const VERB = '(\\p{L}+[aeiíe]r(?:se)?)', ASIDE = '(?: ?\\([^)]*\\))?', WITH = ',? con (?:el|la|los|las) (?:pronombres? |enclíticos? )+(.+?)(?: enclíticos?| \\(pronombres?\\))?'
const POINTS = [ // what is said, and which part of it is the word
    [`^(Gerundio|Participio|Infinitivo)(?: \\p{L}+)? de ${VERB}${ASIDE}(?: o(?: de)? \\p{L}+${ASIDE})?(?:${WITH})?$`, 1, 2, 3, 'v'],
    [`^\\p{L}+ \\((gerundio|imperativo|infinitivo)(?: \\p{L}+)* de ${VERB}\\)${WITH}$`, 1, 2, 3, 'v'],
    [`^${VERB}${WITH}$`, 'infinitivo', 1, 2, 'v'], [`^(\\p{L}+[áéí]) \\(vos\\)${WITH}$`, 'imperativo', 1, 2, 'v'],
    [`^${VERB} \\(uso pronominal de ?(?:\\.{2,3}|…)?\\)$`, 'uso pronominal', 1, 0, 'v'], [`^Uso pronominal de ${VERB}$`, 'uso pronominal', 1, 0, 'v'],
    [`^(Diminutivo|Aumentativo|Superlativo|Despectivo|Hipocorístico|Abreviatura|Abreviación|Acortamiento|Forma acortada|Grafía alternativa|Grafía obsoleta|Variante)(?: irregular)? de(?:l (?:adjetivo|sustantivo|verbo|nombre))? [¡«"“]?([\\p{L}-]+)[!»"”]?${ASIDE}(?:, (?:forma verbal|femenino|plural) de \\p{L}+|: (?:de forma )?sumamente .+)?$`, 1, 2, 0],
].map(([r, ...x]) => [new RegExp(r, 'u'), ...x])
/** "Di (imperativo de decir), con el enclítico me" says nothing but where to look: { word, what, kind }. */
const pointer = g => {
    for (const [r, said, word, tail, kind] of POINTS) {
        const m = r.exec(g.replace(/\.$/, '')); if (!m) continue
        const small = tail && m[tail]?.match(/(?<!\p{L})(?:me|te|se|nos|os|vos|l[aeo]s?)(?!\p{L})/gu), what = (m[said] ?? said).toLowerCase()
        return { word: kind ? m[word].toLowerCase() : m[word], what: small?.length ? `${what} con ${small.map(p => `«${p}»`).join(' y ')}` : what, ...kind && { kind } }
    }
    return null
}
const TITLES = { verb: 'Verbo', adj: 'Adjetivo', adv: 'Adverbio', intj: 'Interjección', num: 'Adjetivo numeral', pron: 'Pronombre', prep: 'Preposición', conj: 'Conjunción', det: 'Adjetivo', contraction: 'Contracción' }
const GENDER = { masculine: 'masculino', feminine: 'femenino' }
/** A page as the Spanish Wiktionary would have it, for a word only the English one has. No names, no words in several parts. */
const madeUp = raw => {
    const senses = (raw.senses ?? []).filter(s => !s.form_of && !s.alt_of && s.glosses?.length && !/^only used in /i.test(s.glosses.at(-1))), { word, pos } = raw
    if (!senses.length || /[\s\d-]/.test(word) || !(pos === 'noun' || TITLES[pos])) return null
    const says = raw.head_templates?.[0]?.expansion ?? '', of = Object.keys(GENDER).filter(g => senses.some(s => s.tags?.includes(g)) || new RegExp(` ${g[0]}\\b`).test(says.split('(')[0]))
    const sound = raw.sounds?.filter(s => s.ipa) ?? [], own = word.endsWith('se') && pos === 'verb' ? /^(?:me|te|se|nos|os) (?=\S+$)/ : null // "me arrepiento"
    return { word, pos, lang_code: raw.lang_code, senses: [], pos_title: pos === 'noun' ? ['Sustantivo', of.map(g => GENDER[g]).join(' y ')].filter(Boolean).join(' ') : TITLES[pos],
        sounds: [sound.find(s => s.ipa.startsWith('[')) ?? sound[0]].filter(Boolean), hyphenations: [{ parts: raw.hyphenations?.[0]?.parts?.flatMap(p => p.split('‧')) }],
        forms: (raw.forms ?? []).flatMap(({ form, tags = [], source }) => {
            if (tags.some(t => ['negative', 'alternative', 'obsolete', 'combined-form', 'table-tags', 'inflection-template', 'infinitive', 'diminutive', 'augmentative'].includes(t)) || pos === 'verb' && !source || pos === 'noun' && tags.includes('masculine')) return []
            return [{ form: own ? form.replace(own, '') : form, tags: tags.map(t => t === 'preterite' ? 'perfect' : t) }]
        }) }
}
const inEnglish = reader({ ...en, trim: undefined, quoted: s => s })
/** "tan" is tanto before another word, and more than a variant of it. */
const SHORT = new Set(['tan', 'tu', 'buen', 'gran', 'san', 'mal', 'primer', 'tercer', 'algún', 'ningún', 'cualquier', 'cien', 'cuan'])
let last = '', nth = 0
const PLACE = /^(?:(?:Es|es) )?(?:una? |la |el )?(?:antigua? )?(?:ciudad|localidad|municipio|pueblo|villa|aldea|comuna|distrito|provincia|departamento|capital|río|isla|sitio poblado|población|parroquia|barrio|cantón|condado|lago|región|partido)\b/i
const MADE = /^(?:Del? (?:[\p{L}-]+)(?:,| y| con| \(|\.|$)|Formado|Derivado|Compuesto|Véase|Acortamiento|Sigla|Participio|Gerundio|\.+$)/iu
const LABELS = Object.fromEntries(`colloquial coloquial|outdated anticuado|pronominal se usa también como pronominal|derogatory despectivo|rare poco usado|obsolete desusado|figurative figurado|vulgar malsonante|transitive transitivo|literary literario|plural se usa más en plural|jocular humorístico|slang jergal|Lunfardo lunfardismo|formal formal|euphemism eufemismo|academic culto|ironic irónico|childish infantil|neologism neologismo|vocative vocativo
Chile Chile|Argentina Argentina|Mexico México|Venezuela Venezuela|Spain España|Colombia Colombia|Uruguay Uruguay|Peru Perú|Río-de-la-Plata Río de la Plata|Honduras Honduras|Bolivia Bolivia|Cuba Cuba|El-Salvador El Salvador|Ecuador Ecuador|Nicaragua Nicaragua|America América|Puerto-Rico Puerto Rico|Costa-Rica Costa Rica|Guatemala Guatemala|Paraguay Paraguay|Dominican-Republic República Dominicana|Andalusia Andalucía|Panama Panamá|Central-America América Central|Aragon Aragón|Chiloé Chiloé|Salamanca Salamanca|South-America América del Sur|Canaries Canarias|Asturias Asturias|South-Cone Cono Sur|León León|Caribbean Caribe|Murcia Murcia|Cantabria Cantabria|Navarra Navarra|US Estados Unidos|Philippines Filipinas|Álava Álava|Extremadura Extremadura|Southern-Chile sur de Chile|Galicia Galicia|Castile Castilla|Yucatán Yucatán|Zamora Zamora|Burgos Burgos|Hidalgo Hidalgo|Mexico-City Ciudad de México|Palencia Palencia|Catalonia Cataluña|Valencia Valencia|Cádiz Cádiz|Michoacán Michoacán|Córdoba Córdoba|Seville Sevilla|Equatorial-Guinea Guinea Ecuatorial|Rioja La Rioja|Ceuta Ceuta|Northern-Argentina norte de Argentina|Northern-Chile norte de Chile|Brazil Brasil|Morocco Marruecos|New-Mexico Nuevo México|Central-Chile centro de Chile
medicine medicina|nautical náutica|religion religión|botany botánica|history historia|cities ciudades|architecture arquitectura|anatomy anatomía|music música|biology biología|chemistry química|food gastronomía|linguistics lingüística|computing informática|sports deporte|military milicia|zoology zoología|mammals mamíferos|geography geografía|philosophy filosofía|games juegos|economics economía|agriculture agricultura|countries países|metrology metrología|tools herramientas|art arte|construction construcción|geology geología|soccer fútbol|mythology mitología|fish peces|astronomy astronomía|psychology psicología|geometry geometría|literature literatura|mechanics mecánica|electronics electrónica|insects insectos|electricity electricidad|vehicles vehículos|meteorology meteorología|textiles tejidos|printing imprenta|heraldry heráldica|poetry poesía|dance danza|Christianity cristianismo|weaponry armas|chess ajedrez|transport transporte|theater teatro|education educación|sociology sociología|aeronautics aeronáutica|bullfighting tauromaquia|finance finanzas|physiology fisiología|mining minería|engineering ingeniería|ecology ecología|pharmacology farmacología|Internet Internet|zootomy zootomía|science ciencia|optics óptica|mineralogy mineralogía|metallurgy metalurgia|carpentry carpintería|typography tipografía|photography fotografía|biochemistry bioquímica|furniture mobiliario|mycology micología|logic lógica|topography topografía|journalism periodismo|technology tecnología|grammar gramática|astrology astrología|fishing pesca|sexuality sexualidad|statistics estadística|archeology arqueología|paleontology paleontología|cycling ciclismo|genetics genética|microbiology microbiología|fencing esgrima|cosmetics cosmética|psychiatry psiquiatría|neurology neurología|baseball béisbol|telecommunications telecomunicaciones|anthropology antropología|surgery cirugía|numismatics numismática|occultism ocultismo|oenology enología|ethics ética|Islam islam|algebra álgebra|basketball baloncesto|swimming natación|accounting contabilidad|taxonomy taxonomía|tennis tenis|odontology odontología|beekeeping apicultura|chronology cronología|tourism turismo`.split(/[|\n]/).map(x => [x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1)]))
const TIDY = [[/[₀-₉]+(?:[₋⁻-][₀-₉]+)*/g, ''], [/\s+\.(?=\s|$)/g, '.'], [/\.\.$/, '.']]
const tidy = s => TIDY.reduce((s, [a, b]) => s.replace(a, b), s ?? '').trim()

export const es = {
    ...spoken.es, edition: 'es', source: 'Wikcionario', ranked: true,
    site: 'https://es.wiktionary.org/', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.es',
    skip: { pos: ['character', 'symbol', 'suffix', 'prefix', 'affix', 'infix', 'interfix', 'circumfix'], title: ['Letra', 'Sufijo', 'Prefijo', 'Forma de sufijo'], letter: /^[^aeouyó]$/i },
    names: ['name'],
    gone: /^(?:desusado|anticuado|poco usado|jergal|lunfardismo|Chiloé|en desuso)/,
    prepare(e) {
        const title = (e.pos_title ?? '').replace(/^undefined$/, ''), verb = e.pos === 'verb', out = { ...e, pos_title: title, tags: [] }
        out.sounds = (e.sounds ?? []).filter(s => s.ipa && !/ /.test(s.ipa)).slice(0, 1)
        const numbers = new Map; let n = 0, points = 0
        out.points = []
        out.senses = (e.senses ?? []).map(s => {
            const g = tidy((s.glosses ?? []).at(-1)), x = { ...s, glosses: g ? [g] : [], tags: (s.tags ?? []).filter(t => !(t === 'noun' || t === 'adjective')), examples: (s.examples ?? []).map(x => ({ ...x, text: x.text?.replace(/\s*\n\s*/g, ' / ') })) }
            delete x.sense_index
            if (s.form_of?.[0].word === 'ir' && /^and/.test(e.word)) return null
            if (s.form_of || s.alt_of) return s.form_of?.[0].word.length === 1 ? null : x // "es" is no plural of "e"
            const form = FORM.exec(g)?.[1], variant = !form && VARIANT.exec(g)?.[1]
            if (variant && SHORT.has(e.word)) x.form_of = [{ word: variant }]
            else if (form && form !== e.word) x.form_of = [{ word: form }]
            else if (variant && variant !== e.word) x.alt_of = [{ word: variant }]
            else if (g) {
                const p = pointer(g); if (p && p.word !== e.word && p.word.length > 1) { points++; out.points.push(p) }
                n++; if (s.sense_index) numbers.set(String(s.sense_index), String(n))
            }
            return x
        }).filter(Boolean)
        out.only = points > 0 && points === n && e.pos !== 'name' && !out.points.some(p => /^(?:abrev|acort)/.test(p.what)) // "Paco" stays a name
        out.blank = !out.senses.some(s => s.glosses.length)
        out.synonyms = (e.synonyms ?? []).map(({ word, note, sense_index }) => ({ word, ...note && note.length < 40 && { raw_tags: [note] }, ...n > 1 && numbers.has(String(sense_index)) && { sense_index: numbers.get(String(sense_index)) } }))
        out.expressions = [...e.idioms ?? [], ...e.proverbs ?? []].filter((p, i, a) => p.word !== e.word && a.findIndex(x => x.word === p.word) === i).map(({ word, sense }) => ({ word, ...sense && { note: shorten(tidy(sense), 150) } })); delete out.proverbs
        out.forms = (e.forms ?? []).flatMap(f => {
            const t = new Set(f.tags ?? []); if (/[\s-]/.test(f.form) && !/ /.test(e.word) || / /.test(e.word) || f.form.length < 2) return []
            if (verb) { const what = e.word === 'ir' && /^and/.test(f.form) ? null : said(t); // "anda" is from andar
                return what ? [{ form: f.form, tags: t.has('gerund') ? ['gerund'] : t.has('participle') ? ['participle', ...t.has('feminine') || t.has('plural') ? ['form'] : []] : [...t], what }] : [] }
            if (/^(?:Artículo|Pronombre|Contracción|Conjunción|Preposición|Adverbio|Interjección)/.test(title) || e.word === 'seer') return [] // seer is long gone
            const what = t.has('comparative') ? 'comparativo' : t.has('superlative') ? 'superlativo' : [t.has('feminine') && 'femenino', t.has('neuter') && 'neutro', t.has('plural') && 'plural'].filter(Boolean).join(' ')
            return what ? [{ form: f.form, tags: [...t], what }] : []
        })
        out.etymology_texts = (e.etymology_texts ?? []).slice(0, 2).map(tidy).filter(t => t.length > 6 && !/^\.+$/.test(t))
        return out
    },
    /** The English Wiktionary, for the words the Spanish one doesn't explain: "contemplar" has only an empty page there, "diosa" none. */
    other: { code: 'en', source: 'Wiktionary', site: 'https://en.wiktionary.org/', part: 'Spanish' },
    added: madeUp,
    /** Is what the app finds for such a word only a wrong guess? A name of the same letters, or a verb with a pronoun behind it: "bufete" is not bufar. */
    guessed: (word, { pos }, { how, list }) => pos !== 'pron' && how !== 'old' && word === word.toLowerCase() && (list.every(x => x.entry.n)
        || pos !== 'verb' && list.every(x => x.entry.k === 'v') && !/(?:[aeiáéí]r|ndo)(?:me|te|se|nos|os|l[aeo]s?)+$/.test(word)),
    explain: raw => inEnglish.entry(en.prepare({ ...raw, synonyms: [], senses: (raw.senses ?? []).map(s => ({ ...s, synonyms: [], examples: (s.examples ?? []).filter(x => x.type !== 'quotation' && x.english).map(x => ({ text: x.text, ref: x.english })) })) }))?.s,
    most: { own: 3, origin: 600, quote: 200, example: 260, synonyms: 24, phrases: 60 },
    trim(e, x, count) {
        const known = e.translations?.length ?? 0, first = x.s[0].t
        if (x.n && x.s.every(m => /^(?:Apellido|Nombre de familia)/i.test(m.t))) { count('entries: letters, parts of words, surnames'); return null }
        if (x.n && !known && x.s.every(m => PLACE.test(m.t))) { count('entries: small places'); return null }
        if (x.o && MADE.test(x.o) && x.o.length < 60 || x.o && x.n && known < 5) { delete x.o; count('origins') }
        if (/^Verbo enclítico/.test(x.p)) { count('entries: idioms that would hide a plain verb'); return null } // "pegarla" is hardly ever "to become famous"
        if (x.p === 'Sigla' && !known) { count('entries: abbreviations nobody has translated'); return null }
        let quotes = 4, own = 20
        for (const m of x.s) if (m.x) {
            m.x = m.x.filter(t => typeof t === 'string' ? own-- > 0 : quotes-- > 0 || !count('quotations'))
            if (!m.x.length) delete m.x
        }
        if (x.n && x.s.some(m => !/^Apellido/.test(m.t))) x.s = x.s.filter(m => !/^Apellido/.test(m.t))
        for (const m of x.s) if (m.t.length > 320) { m.t = shorten(m.t, 320); count('meanings shortened') }
        return x
    },
    /** "Alejo Carpentier. El reino de este mundo. Páginas 40-41. 1949" */
    quoted: ref => shorten(tidy(ref.split('\n')[0]).replace(/\.? ?(?:Páginas?|Capítulo|Editorial|ISBN|OCLC|Volumen|Edición|«Ejemplo).*$/, '').replace(/^[«"]|[»"]$/g, '').replace(/[\s,;:.(]+$/, ''), 70),
    form: s => s,
    regular: (form, word) => form === word + 's' || form === word + 'es' || form === word.replace(/z$/, 'ces') || form === word.replace(/o$/, 'a') || form === word || form === word.replace(/ón$/, 'ones') || form === word.replace(/[aei]r$/, '') + (/ar$/.test(word) ? 'ando' : 'iendo') || form === word.replace(/[aei]r$/, '') + (/ar$/.test(word) ? 'ado' : 'ido'),
    relation(s) {
        const g = s.replace(/\s+/g, ' '), m = /^(Primera|Segunda|Tercera) persona del (singular|plural)/.exec(g)
        if (m) {
            const past = /imperfecto/.test(g) ? 'pretérito imperfecto' : /perfecto/.test(g) ? 'pretérito perfecto simple' : /futuro/.test(g) ? 'futuro' : 'presente'
            const tense = /imperativo/.test(g) ? 'imperativo' : /condicional/.test(g) ? 'condicional' : past + (/subjuntivo/.test(g) ? ' de subjuntivo' : ' de indicativo')
            return person({ Primera: 1, Segunda: 2, Tercera: 3 }[m[1]], m[2], tense)
        }
        if (/^Variante/.test(g)) return 'apócope'
        const f = /^(Gerundio|Participio|Comparativo|Superlativo|Apócope)/.exec(g)?.[1].toLowerCase()
        return f ?? ([/femenin/.test(g) && 'femenino', /plural/i.test(g) && 'plural'].filter(Boolean).join(' ') || (/^Femenino/.test(g) ? 'femenino' : ''))
    },
    variant: s => /^((?:Variante|Grafía|Forma)[^.]*?) (?:de|del)\b/i.exec(s ?? '')?.[1].slice(0, 40).toLowerCase() ?? 'variante',
    /** The persons that share a form go together. */
    relations(all) {
        const by = new Map, plain = []
        for (const r of all) { const m = /^(\d)\.ª persona del (\S+) del (.*)$/.exec(r); if (!m) { if (r) plain.push(r); continue } const k = m[2] + '|' + m[3]; by.set(k, [...new Set([...by.get(k) ?? [], m[1]])]) }
        const out = [...by].map(([k, n]) => { const [number, tense] = k.split('|'), s = n.sort().map(x => x + '.ª'); return [TENSES.indexOf(tense) + (tense === 'imperativo' ? 20 : 0), `${s.length > 1 ? s.slice(0, -1).join(', ') + ' y ' + s.at(-1) + ' personas' : s[0] + ' persona'} del ${number} del ${tense}`] }).sort((a, b) => a[0] - b[0]).map(x => x[1])
        const rest = plain.filter(r => !plain.some(x => x !== r && r.startsWith(x + ' ')) && !(r === 'variante' && plain.length > 1))
        return [...out, ...rest].slice(0, 2).join('; ')
    },
    participle: ['Forma adjetiva y de participio', 'Forma de participio'], participles: /^participio/,
    formTitles: [], baseIn: () => undefined,
    counterpart: { feminine: 'femenino', masculine: 'masculino' }, gender: {},
    head: { noun: [['plural', 'plural']], verb: [['gerundio', 'gerund'], ['participio', 'participle']], adj: [['femenino', 'feminine'], ['superlativo', 'superlative']] },
    /** Wiktionary lists the phrases of a word instead of the words made of it. */
    made: raw => (raw.idioms?.length ?? 0) + (raw.proverbs?.length ?? 0) + (raw.related?.length ?? 0),
    /** Translations are counted for a whole page, so of its entries the first one counts most. */
    order(raw) { nth = raw.word === last ? nth + 1 : 0; last = raw.word; return Math.max(.3, .8 ** nth) }, adjective: 1,
    /** "sé" is saber far more often than an order to be. */
    seldom: /^2\.ª persona del singular del imperativo$/,
    usual: { quién: 'Pronombre interrogativo, masculino y femenino', cocinero: 'Sustantivo masculino y femenino', viudo: 'Adjetivo', morada: 'Sustantivo femenino', irse: 'Verbo pronominal', bastar: 'Verbo intransitivo, terciopersonal e impersonal', basta: 'Interjección', menos: 'Adverbio comparativo, de cantidad e indeterminado', apenas: 'Adverbio de cantidad', acá: 'Adverbio de lugar', aun: 'Adverbio de modo', antes: 'Adverbio de tiempo', tanto: 'Adverbio comparativo y de cantidad', un: 'Artículo indeterminado', una: 'Artículo indeterminado', les: 'Pronombre personal', las: 'Artículo determinado', mano: 'Sustantivo femenino', veras: 'Sustantivo femenino', perro: 'Sustantivo masculino y femenino', padre: 'Sustantivo masculino', amigo: 'Sustantivo masculino y femenino', pronto: 'Adverbio de tiempo',
         ser: 'Verbo intransitivo', haber: 'Verbo auxiliar', ir: 'Verbo intransitivo', estar: 'Verbo intransitivo', hacer: 'Verbo transitivo', tener: 'Verbo transitivo', poder: 'Verbo transitivo', venir: 'Verbo intransitivo', ver: 'Verbo transitivo', decir: 'Verbo transitivo', dar: 'Verbo transitivo', saber: 'Verbo transitivo', querer: 'Verbo transitivo', dejar: 'Verbo transitivo', deber: 'Verbo transitivo', parecer: 'Verbo intransitivo', sentir: 'Verbo transitivo', creer: 'Verbo transitivo', poner: 'Verbo transitivo', salir: 'Verbo intransitivo', pensar: 'Verbo transitivo', volver: 'Verbo transitivo', morir: 'Verbo intransitivo', vivir: 'Verbo intransitivo', leer: 'Verbo transitivo', oír: 'Verbo transitivo',
        ya: 'Adverbio de tiempo', muy: 'Adverbio de cantidad', así: 'Adverbio de modo', bien: 'Adverbio de modo', nada: 'Pronombre indeterminado y neutro', don: 'Sustantivo masculino y femenino', no: 'Adverbio de negación', sí: 'Adverbio de afirmación', nunca: 'Adverbio de tiempo', más: 'Adverbio de cantidad', luego: 'Adverbio de tiempo', aquí: 'Adverbio de lugar', allí: 'Adverbio de lugar', como: 'Adverbio relativo', solo: 'Adjetivo', cierto: 'Adjetivo', señor: 'Sustantivo masculino y femenino' },
    labels: LABELS, silent: ['form-of', 'alt-of', 'no-gloss', 'masculine', 'feminine', 'noun', 'adjective', 'adverb', 'verb', 'conjunction', 'singular', 'lower case', 'repeated', 'error-lua-exec'],
    scraps: /^(?:y|o|u|e|también|utci|utsf|umrep|umef|umct|undefined|Wiki)$|^.{60,}$/,
    old: 'variante',
}
