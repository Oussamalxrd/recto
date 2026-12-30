// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// French, out of the French Wiktionary. prepare() gives an entry the shape source.mjs reads, the rest is what languages.mjs explains.
import { languages as spoken } from '../../web/js/dictionary/languages.js'
import { shorten } from './source.mjs'

const PERSON = { je: 1, tu: 2, il: 3, elle: 3, on: 3, nous: 1, vous: 2, ils: 3, elles: 3 }
const NTH = ['', '1ʳᵉ', '2ᵉ', '3ᵉ'], NUMBER = { singular: 'singulier', plural: 'pluriel' }
const TENSE = { 'indicative|present': 'présent de l’indicatif', 'indicative|imperfect': 'imparfait de l’indicatif', 'indicative|past': 'passé simple', 'indicative|future': 'futur', 'conditional|present': 'conditionnel présent',
    'subjunctive|present': 'présent du subjonctif', 'subjunctive|imperfect': 'imparfait du subjonctif', 'imperative|present': 'impératif', 'participle|present': 'participe présent', 'participle|past': 'participe passé', 'gerund|present': 'participe présent' }
const person = (n, number, tense) => `${NTH[n]} personne du ${number} ${/^[aeiéi]/.test(tense) ? 'de l’' : 'du '}${tense}`

/** "que je prenne", "qu’il/elle/on se lave", "en prenant": the pronouns before a form say which person it is. */
const PRONOUNS = /^(?:que |qu[’'])?(?:(je|tu|nous|vous|il\/elle\/on|ils\/elles|il|elle|on|ils|elles) |(j)[’']|en )?(?:(?:me|te|se|nous|vous) |[mts][’'])?/
const bare = (form, tags) => {
    const [all, who, j] = PRONOUNS.exec(form), word = form.slice(all.length).replace(/[- ](?:toi|nous|vous)$/, '').replace(/[ !]+$/, '')
    const tense = TENSE[tags.join('|')], p = j ? 1 : who && PERSON[who.split('/')[0]]
    if (!tense || !word || /[’']/.test(word)) return { form: word || form }
    return { form: word, what: p ? person(p, /^(?:nous|vous|ils|elles)/.test(who ?? '') ? 'pluriel' : 'singulier', tense) : tense }
}
const GENDER = { masculine: 'masculin', feminine: 'féminin' }

const TIDY = [[/référence nécessaire(?: \(résoudre le problème\))?/g, ''], [/\(?date à préciser(?: ou à vérifier)?\)?/gi, ''], [/Étymologie manquante ou incomplète\.[^.]*\.?/g, ''], [/\((?:Siècle|Date) à préciser\)/gi, ''], [/^[→\s]*voir [^.]*$/i, ''], [/^[\s,.;:]+/, '']]
const LITTLE = spoken.fr.little, start = s => s.normalize('NFD')[0].toLowerCase()
const FORM = /^(?:Première|Deuxième|Troisième|Pluriel|Féminin|Masculin|Singulier|Participe|Forme|Ancienne|Autre|Du verbe)/i
const PLACE = /^(?:\([^)]*\) ?)?(?:(?:Ancien(?:ne)?s?|Autre|Petite?|Grande?|Nom|Localité|Une?) (?:nom |de |d’|du |des |la |l’|une? )*)*(?:commune|paroisse|village|hameau|localité|section|quartier|municipalité|ville|cité|cours d’eau|rivière|ruisseau|canton|district|île|lac|montagne|arrondissement|département|région|province|comté|freguesia|lieu-dit|bourg|station|affluent|census)/i
const PEOPLE = /^(?:Habitante?|Personne|Relati[fv]e?|Relatif ou|Femme|Homme|Originaire|Nati[fv]e?|Gentilé|Qui est|Citoyen|Propre|Ce qui)[^.]*(?:commune|village|paroisse|canton|municipalité|hameau|ville|région|quartier|île|département|située?)/i
const MADE = /^(?:\([^)]*\) ?)*(?:Mot[- ])?(?:Dériv|Compos|Univerb|Du nom|De l’adj|Du verbe|Déverbal|De [\p{L}-]+(?:,| et| avec|\.|$)|Antonomase|Forme|Formé|Voir|Substantiv)/iu
const WAS = /^(?:Première|Deuxième|Troisième) personne/
const OLD = new Set(['obsolete', 'archaic', 'dated'])
// what is left at the beginning of a meaning when its labels are taken away: "(Vieilli) ou (Régional) Peu de temps avant" → "ou Peu …"
const LEFT = /^(?:[\s,.:;&}*]+(?=[\p{L}(«“\[]|$)|'(?=\p{Lu})|(?:(?:ou|et|parfois|surtout|aussi)[ ,]+)+(?=\p{Lu}|\())+/u
/** A label is cut at every comma, so one with a bracket may have lost its end. */
const whole = label => { const t = label.replace(/\^\(\[.*$/, '').replace(/^[\s:]+/, ''); return (t.match(/\(/g) ?? []).length > (t.match(/\)/g) ?? []).length ? t.replace(/[\s.,]*\([^()]*$/, '') : t }

export const fr = {
    ...spoken.fr, edition: 'fr', source: 'Wiktionnaire', ranked: true,
    site: 'https://fr.wiktionary.org/', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.fr',
    skip: { pos: ['character', 'symbol', 'suffix', 'prefix', 'affix', 'infix', 'interfix', 'circumfix', 'typographic variant'], title: ['Nom de famille', 'Lettre'], letter: /^[^àaôy]$/i },
    names: ['name'],
    gone: /désuet|archaïsme|vieilli|rare|argot|Antiquité/,
    prepare(e) {
        const title = (e.pos_title ?? '').replace(/ \d+$/, ''), verb = e.pos === 'verb'
        const out = { ...e, pos_title: title, tags: (e.tags ?? []).filter(t => GENDER[t]) }
        out.sounds = (e.sounds ?? []).filter(s => /^\\.*\\$/.test(s.ipa ?? '')).map(s => ({ ipa: '/' + s.ipa.slice(1, -1) + '/' }))
        out.forms = (e.forms ?? []).flatMap(f => {
            const t = f.tags ?? [], raw = (f.raw_tags ?? []).join(' ')
            if (f.sense || /résoudre|multiword/.test(raw + t)) return []
            if (/ /.test(e.word) && (verb || !/ /.test(f.form)) || f.form.length === 1 && f.form !== 'a') return [] // the table of "avoir l’air" is that of avoir
            if (verb) {
                if (!TENSE[t.slice(0, 2).join('|')] && t.length) return OLD.has(t[0]) ? [{ form: f.form, tags: ['obsolete'] }] : []
                const b = bare(f.form, t.slice(0, 2)); return t.length ? [{ ...b, tags: t.includes('participle') ? ['participle'] : t }] : [{ form: f.form, tags: ['variant', 'obsolete'] }]
            }
            // tables of little words, and of some others, show their whole family: "ses" stands under objet
            if (LITTLE.test(title) || start(f.form) !== start(e.word)) return []
            if (/orthographe/.test(raw) || !t.length || t.some(x => OLD.has(x) || x === 'rare')) return [{ form: f.form, tags: ['variant', 'obsolete'] }]
            const g = t.filter(x => GENDER[x]), n = t.find(x => NUMBER[x])
            if (e.pos === 'noun' && g.length === 1 && !n) return [{ form: f.form, tags: g }]
            return g.length || n ? [{ form: f.form, tags: t, what: [g.length === 1 && GENDER[g[0]], n && NUMBER[n]].filter(Boolean).join(' ') }] : []
        })
        // "Féminin de acteur." is an entry of its own there; what it says is only how it belongs to the other
        out.senses = (e.senses ?? []).map(({ form_of, ...s }) => {
            // of what a form is one, is in the first line; "Troisième personne du pluriel. Qui sont à eux." is a meaning
            const first = s.glosses?.[0] ?? '', [of] = form_of ?? []
            if (of?.word === 'aller' && /^f[uû]/.test(e.word)) return null // "je fus" is from être; "il s’en fut" is all that is left of the other
            if (of && FORM.test(first) && (!LITTLE.test(title) || first.length < 60 && start(of.word) === start(e.word))) s.form_of = [of]
            if (/plus-que-parfait|passé (?:1|2|première|deuxième)/i.test(first)) return null
            const g = (s.glosses ?? []).at(-1) ?? '', m = !s.form_of && !s.alt_of && /^(?:(?:Féminin|Masculin|Pluriel|Singulier)(?: (?:singulier|pluriel))?|Variante(?: orthographique)?|(?:Ancienne|Autre) (?:orthographe|graphie|forme)) (?:de |d[’']|du (?:mot|verbe|nom) )([\p{L}’'-]+)\s*[.:]?$/u.exec(g)
            const x = { ...s, glosses: (s.glosses ?? []).map(t => t.replace(LEFT, '')), raw_tags: s.raw_tags?.map(whole), examples: (s.examples ?? []).map(x => ({ ...x, text: x.text?.replace(/\s*\n\s*/g, ' / ') })) }
            if (m) x[/^(?:Fém|Masc|Plur|Sing)/.test(g) ? 'form_of' : 'alt_of'] = [{ word: m[1] }]
            else if (s.note && !/résoudre/.test(s.note)) x.raw_tags = [...x.raw_tags ?? [], whole(s.note)]
            return x
        }).filter(Boolean)
        // "Permission :" and what stands below it: 1, 1a, 1b
        const began = e.senses?.[0]?.glosses?.at(-1); if (began && LEFT.test(began)) out.began = began // Seine-Inférieure is no small place
        const steps = out.senses.some(s => s.glosses?.length > 1), heads = new Map
        if (steps) for (const s of out.senses) if (!s.form_of && !s.alt_of && s.glosses?.length) {
            const top = s.glosses[0]; let h = heads.get(top); if (!h) heads.set(top, h = { no: heads.size + 1, n: 0 })
            s.sense_index = h.no + (s.glosses.length > 1 ? String.fromCharCode(97 + h.n++ % 26) : '')
        }
        const fits = !steps && out.senses.every(s => !s.form_of && !s.alt_of) // or the numbers no longer fit
        out.synonyms = (e.synonyms ?? []).map(({ word, tags, raw_tags, sense_index }) => ({ word, tags, raw_tags, ...fits && sense_index && { sense_index: String(sense_index) } }))
        out.expressions = (e.proverbs ?? []).map(({ word }) => ({ word })); delete out.proverbs
        out.etymology_texts = (e.etymology_texts ?? []).slice(0, 2).map(t => TIDY.reduce((s, [a, b]) => s.replace(a, b), t.trim()).trim()).filter(t => t.length > 3)
        return out
    },
    most: { origin: 280, quote: 110, synonyms: 12 },
    /** What nobody has translated or made another word of is hardly asked for: it keeps its meanings, and little else. */
    trim(e, x, count) {
        const known = e.translations?.length ?? 0, alone = !known && !e.derived?.length, first = e.began ?? x.s[0].t
        if (x.n && known < 3 && PLACE.test(first)) { count('entries: small places'); return null }
        if (!known && x.s.every(m => PEOPLE.test(m.t))) { count('entries: people from small places'); return null }
        if (x.o && (x.n || !known) && (x.n && known < 10 || MADE.test(x.o) || x.o.length > 200)) { delete x.o; count('origins') }
        if (alone && x.p === 'Locution nominale') { count('entries: terms of several words nobody has translated'); return null }
        if (alone && x.p === 'Nom commun' && e.senses.every(s => s.topics?.length)) { count('entries: technical terms nobody has translated'); return null }
        if (alone) delete x.i
        let quotes = known > 1 ? 1 : 0, own = 8
        for (const m of x.s) if (m.x) {
            m.x = m.x.filter(t => typeof t === 'string' ? (known || t.length < 90) && own-- > 0 : quotes-- > 0 || !count('quotations'))
            if (!m.x.length) delete m.x
        }
        if (!known) for (const m of x.s) if (m.t.length > 180) { m.t = shorten(m.t, 180); count('meanings shortened') }
        return x
    },
    form: s => s,
    /** A form its ending already tells is not printed at the head. */
    regular: (form, word) => form === word + 's' || form === word + 'e' || form === word,
    relation(s) {
        const g = s.replace(/\s+/g, ' ')
        if (WAS.test(g)) {
            const n = /^Prem/.test(g) ? 1 : /^Deux/.test(g) ? 2 : 3, number = /^\S+ personne du pluriel/.test(g) ? 'pluriel' : 'singulier'
            const t = /impératif/.test(g) ? 'impératif' : /subjonctif/.test(g) ? (/imparfait/.test(g) ? 'imparfait' : 'présent') + ' du subjonctif' : /conditionnel/.test(g) ? 'conditionnel présent' : /passé simple/.test(g) ? 'passé simple' : /futur/.test(g) ? 'futur' : /imparfait/.test(g) ? 'imparfait de l’indicatif' : 'présent de l’indicatif'
            return person(n, number, t)
        }
        if (/^Participe présent/i.test(g)) return 'participe présent'
        if (/^Participe passé/i.test(g)) return ['participe passé', /féminin/.test(g) && 'féminin', /pluriel/.test(g) && 'pluriel'].filter(Boolean).join(' ')
        const m = /^((?:Masculin|Féminin|Pluriel|Singulier)(?: (?:et )?(?:masculin|féminin|singulier|pluriel))*) d/i.exec(g); return m ? m[1].toLowerCase() : ''
    },
    /** What a variant is called: "variante orthographique", "ancienne orthographe". */
    variant: s => /^((?:Variante|Ancienne|Autre|Orthographe|Forme|Graphie)[^.]*?) (?:de|du|d[’'])/i.exec(s ?? '')?.[1].slice(0, 40).toLowerCase() ?? 'variante',
    /** The persons that share a form go together, and the present of both moods. */
    relations(all) {
        const by = new Map, plain = []
        for (const r of all) { const m = /^(\d)\S+ personne du (\S+) (?:de l’|du )(.*)$/.exec(r); if (!m) { plain.push(r); continue } const k = m[2] + '|' + m[3]; by.set(k, [...by.get(k) ?? [], m[1]]) }
        const same = new Map
        for (const [k, n] of by) { const [number, tense] = k.split('|'), id = [...new Set(n)].sort().join() + '|' + number; same.set(id, [...same.get(id) ?? [], tense]) }
        const ORDER = Object.values(TENSE), out = []
        for (const [id, tenses] of same) {
            const [ns, number] = id.split('|'), n = ns.split(',')
            let t = tenses.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))
            if (t.includes('présent de l’indicatif') && t.includes('présent du subjonctif')) t = ['présent de l’indicatif et du subjonctif', ...t.filter(x => !/^présent /.test(x))]
            const said = n.map(x => NTH[x]), who = said.length > 1 ? said.slice(0, -1).join(', ') + ' et ' + said.at(-1) + ' personnes' : said[0] + ' personne'
            for (const x of t) out.push([ORDER.findIndex(o => x.startsWith(o)), `${who} du ${number} ${/^[aeiéi]/.test(x) ? 'de l’' : 'du '}${x}`])
        }
        // "participe passé" says enough beside "participe passé féminin"
        const rest = plain.filter(r => !plain.some(x => x !== r && x.startsWith(r)))
        return [...out.sort((a, b) => a[0] - b[0]).map(x => x[1]), ...rest].slice(0, 2).join('; ')
    },
    participle: [], participles: /^participe/,
    formTitles: [], baseIn: () => undefined,
    counterpart: { feminine: 'féminin', masculine: 'masculin' },
    gender: { masculine: 'masculin', feminine: 'féminin' },
    head: { noun: [['Pluriel', 'plural'], ['Féminin', 'feminine']], adj: [['Féminin', 'singular,feminine'], ['Pluriel', 'plural,masculine']] },
    // the step in "ne … pas" is asked for less often than the word that says no
    usual: { un: 'Article indéfini', fois: 'Nom commun', intérieur: 'Nom commun', extérieur: 'Nom commun', la: 'Article défini', être: 'Verbe', avoir: 'Verbe', aller: 'Verbe', faire: 'Verbe', dire: 'Verbe', venir: 'Verbe', voir: 'Verbe', savoir: 'Verbe', pouvoir: 'Verbe', devoir: 'Verbe', vouloir: 'Verbe', prendre: 'Verbe', vite: 'Adverbe', mieux: 'Adverbe', moins: 'Adverbe', tantôt: 'Adverbe', peu: 'Adverbe', aussi: 'Adverbe', tant: 'Adverbe', qui: 'Pronom relatif', bon: 'Adjectif', autour: 'Adverbe', pas: 'Adverbe', point: 'Adverbe', plus: 'Adverbe', bien: 'Adverbe', très: 'Adverbe', si: 'Conjonction', or: 'Conjonction', car: 'Conjonction', mais: 'Conjonction', comme: 'Conjonction', on: 'Pronom personnel', tout: 'Adjectif indéfini', même: 'Adjectif indéfini', en: 'Préposition', mal: 'Adverbe', encore: 'Adverbe', trop: 'Adverbe', là: 'Adverbe' },
    labels: {
        figuratively: 'sens figuré', broadly: 'par extension', familiar: 'familier', dated: 'vieilli', especially: 'en particulier', specifically: 'spécifiquement', obsolete: 'désuet', archaic: 'archaïsme', analogy: 'par analogie', slang: 'argot', pronominal: 'pronominal', pejorative: 'péjoratif', rare: 'rare', Anglicism: 'anglicisme',
        metonymically: 'par métonymie', ellipsis: 'par ellipse', colloquial: 'populaire', intransitive: 'intransitif', transitive: 'transitif', indirect: 'transitif indirect', Ancient: 'Antiquité', vulgar: 'vulgaire', literary: 'littéraire', uncountable: 'indénombrable', countable: 'dénombrable', ironic: 'ironique', hyperbole: 'hyperbole', offensive: 'injurieux', literally: 'sens propre',
        poetic: 'poétique', neologism: 'néologisme', formal: 'soutenu', collective: 'collectif', collectively: 'collectivement', rhetoric: 'rhétorique', euphemism: 'par euphémisme', generically: 'par antonomase', childish: 'enfantin', impersonal: 'impersonnel', 'Middle-Ages': 'Moyen Âge', informal: 'familier', 'very-familiar': 'très familier', reflexive: 'réfléchi', reciprocal: 'réciproque', abbreviation: 'abréviation', polite: 'par politesse', auxiliary: 'auxiliaire',
        litotes: 'par litote', 'plural-only': 'au pluriel', plural: 'au pluriel', singular: 'au singulier', common: 'courant', generally: 'en général', idiomatic: 'sens figuré', 'Ancient-Roman': 'Antiquité romaine', 'Ancient-Greek': 'Antiquité grecque', Biblical: 'Bible', Judaism: 'judaïsme', Hinduism: 'hindouisme', regional: 'régionalisme', dialectal: 'dialectal', interrogative: 'interrogatif', passive: 'passif',
        botany: 'botanique', medicine: 'médecine', geography: 'géographie', nautical: 'marine', music: 'musique', religion: 'religion', law: 'droit', military: 'militaire', history: 'histoire', chemistry: 'chimie', metrology: 'métrologie', anatomy: 'anatomie', cuisine: 'cuisine', cooking: 'cuisine', linguistic: 'linguistique', architecture: 'architecture', computing: 'informatique', zoology: 'zoologie', art: 'art', arts: 'arts', heraldry: 'héraldique',
        mathematics: 'mathématiques', agriculture: 'agriculture', technical: 'technique', politics: 'politique', electricity: 'électricité', sports: 'sport', finance: 'finance', ornithology: 'ornithologie', clothing: 'habillement', hunting: 'chasse', philosophy: 'philosophie', grammar: 'grammaire', biology: 'biologie', mechanical: 'mécanique', construction: 'construction', commerce: 'commerce', astronomy: 'astronomie', geometry: 'géométrie', geology: 'géologie',
        psychology: 'psychologie', education: 'éducation', carpentry: 'charpenterie', astronautics: 'astronautique', textiles: 'textile', telecommunications: 'télécommunications', fishing: 'pêche', forestry: 'foresterie', metallurgy: 'métallurgie', transport: 'transport', cartography: 'cartographie', ichthyology: 'ichtyologie', Christianity: 'christianisme', typography: 'typographie', automobile: 'automobile', games: 'jeux', aeronautics: 'aéronautique', masonry: 'maçonnerie',
        mineralogy: 'minéralogie', sexuality: 'sexualité', theater: 'théâtre', surgery: 'chirurgie', programming: 'programmation', entomology: 'entomologie', railways: 'chemin de fer', literature: 'littérature', equestrianism: 'équitation', mammalogy: 'mammalogie', numismatics: 'numismatique', ecology: 'écologie', film: 'cinéma', technology: 'technologie', sewing: 'couture', Catholicism: 'catholicisme', meteorology: 'météorologie', furniture: 'mobilier', oenology: 'œnologie',
        nobility: 'noblesse', theology: 'théologie', jewelry: 'bijouterie', mythology: 'mythologie', dance: 'danse', logic: 'logique', biochemistry: 'biochimie', sociology: 'sociologie', colorimetry: 'colorimétrie', mycology: 'mycologie', poetry: 'poésie', physiology: 'physiologie', biogeography: 'biogéographie', cycling: 'cyclisme', police: 'police', photography: 'photographie', chess: 'échecs', hairdressing: 'coiffure', soccer: 'football', science: 'sciences', falconry: 'fauconnerie',
        fencing: 'escrime', anthropology: 'anthropologie', journalism: 'journalisme', accounting: 'comptabilité', beverages: 'boissons', pharmacology: 'pharmacologie', psychiatry: 'psychiatrie', archeology: 'archéologie', marketing: 'marketing', television: 'télévision', rugby: 'rugby', fortification: 'fortification', billiards: 'billard', hydrology: 'hydrologie', editing: 'édition', malacology: 'malacologie', Islam: 'islam', topology: 'topologie', weaving: 'tissage', astrology: 'astrologie',
        horticulture: 'horticulture', diplomacy: 'diplomatie', pedology: 'pédologie', golf: 'golf', circus: 'cirque', plumbing: 'plomberie', arithmetic: 'arithmétique', algebra: 'algèbre', statistics: 'statistiques', mountaineering: 'alpinisme', aviation: 'aviation', physics: 'physique', physical: 'physique', economics: 'économie', linguistics: 'linguistique', tennis: 'tennis', boxing: 'boxe', gambling: 'jeux de hasard', herpetology: 'herpétologie', winemaking: 'viticulture', state: 'administration',
    },
    silent: ['form-of', 'alt-of', 'no-gloss', 'masculine', 'feminine', 'toponymic', 'conjugation', 'analytic', 'proverb', 'partitive'],
    scraps: /résoudre le problème|^(?:et|ou|(?:et |Et )?aussi|parfois|fr)$|^.{60,}$/,
    old: 'variante',
}
