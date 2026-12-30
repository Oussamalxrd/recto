// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What differs from language to language when a dictionary is made: which entries nobody needs, and what the labels are called.
// How a word is looked for is in web/js/dictionary/languages.js, because the app does that too.
// wiktextract turns the labels it knows into English, also in the German edition; here they get their own language back.
// A new language is one more object. edition is the Wiktionary it is taken from: for Arabic that is the English one.

import { languages as spoken } from '../../web/js/dictionary/languages.js'
import { en } from './english.mjs'
import { fr } from './french.mjs'
import { ar } from './arabic.mjs'
import { es } from './spanish.mjs'

export const de = {
    ...spoken.de, edition: 'de', source: 'Wiktionary',
    site: 'https://de.wiktionary.org/', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.de',
    // a tap in a book never lands on these: parts of words, letters, surnames. "dar" is a prefix that does stand alone: "legte dar"
    skip: { pos: ['character', 'symbol', 'suffix', 'affix', 'infix', 'interfix', 'circumfix'], title: ['Gebundenes Lexem', 'Präfixoid', 'Nachname', 'Ortsnamengrundwort', 'Straßenname', 'Buchstabe'] },
    names: ['name'],
    /** "des Hauses", "(das) Häusern", "am schlimmsten": only the word itself is a form. */
    form: s => s.replace(/^\(?(?:der|die|das|des|dem|den|ein|eine|eines|einem|einen|einer|am)\)? /, '').replace(/!$/, ''),
    /** "Dativ Plural des Substantivs Haus": what stands before the base word. */
    relation(s) {
        const step = /\b(Superlativ|Komparativ)s?\b/.exec(s); if (step) return step[1]
        if (/ (?:Deklination|Flexion)(?!\p{L})/u.test(s)) return '' // which of the 48 endings of an adjective it is helps nobody
        return s.replace(/ der (?:Neben|Haupt)satzkonjugation/, '').replace(/ (?:des|der|von|vom|zu|zum) (?:(?:Substantiv|Verb|Adjektiv|Adverb|Eigenname|Toponym|Numeral|Pronomen|Partizip|Vorname|Artikel|Positiv)\p{L}*(?![\p{L}]).*|\S+)$/u, '').replace(/ (?:Aktiv|Indikativ)(?!\p{L})/gu, '').trim()
    },
    /** All relations of one form to one word in a few words, or nothing: an adjective can have a dozen. */
    relations(all) {
        const person = new Map; for (const r of all) { const m = /^(\d)\. (Person .*)$/.exec(r), k = m ? m[2] : r; person.set(k, [...person.get(k) ?? [], ...m ? [m[1] + '.'] : []]) }
        const out = [...person].map(([k, n]) => n.length ? n.sort().join(' und ') + ' ' + k : k)
        return out.length <= 2 ? out.join('; ') : ''
    },
    participle: ['Partizip I', 'Partizip II'],
    /** Pages that only name a form. Some say so in words alone, without the link that would make them one. */
    formTitles: ['Partizip I', 'Partizip II', 'Deklinierte Form', 'Konjugierte Form', 'Komparativ', 'Superlativ', 'Erweiterter Infinitiv'],
    baseIn: s => /(?:Verbs|Substantivs|Adjektivs|Adverbs) ([\p{L}-]+)[.,;]?$/u.exec(s)?.[1],
    /** Zimmernachbar has no page of its own, Zimmernachbarin has. */
    counterpart: { feminine: 'weibliche Form', masculine: 'männliche Form' },
    gender: { masculine: 'der', feminine: 'die', neuter: 'das' },
    /** The few forms a dictionary prints at the head of an entry. All others only lead to it. */
    head: { noun: [['Genitiv', 'genitive,singular'], ['Plural', 'nominative,plural']],
        verb: [['Präsens', 'present', 'er'], ['Präteritum', 'past'], ['Partizip II', 'participle-2,perfect'], ['Hilfsverb', 'auxiliary,perfect']],
        adj: [['Komparativ', 'comparative'], ['Superlativ', 'superlative']] },
    labels: { colloquial: 'umgangssprachlich', transitive: 'transitiv', intransitive: 'intransitiv', figurative: 'übertragen', outdated: 'veraltet', archaic: 'veraltet', obsolete: 'veraltet',
        'Austrian German': 'österreichisch', historical: 'historisch', reflexive: 'reflexiv', derogatory: 'abwertend', pejorative: 'abwertend', 'no-plural': 'kein Plural', regional: 'regional', rare: 'selten', uncommon: 'selten',
        'Swiss Standard German': 'schweizerisch', 'Swiss German': 'schweizerdeutsch', literary: 'gehoben', gehoben: 'gehoben', general: 'allgemein', casual: 'salopp', jargon: 'fachsprachlich', 'short-form': 'kurz für', 'plural-normally': 'meist Plural', 'plural-only': 'nur Plural',
        Germany: 'Deutschland', humorous: 'scherzhaft', jocular: 'scherzhaft', formal: 'förmlich', usually: 'meist', often: 'oft', special: 'speziell', especially: 'besonders', 'North German': 'norddeutsch', 'South-German': 'süddeutsch', 'South German': 'süddeutsch', Bavarian: 'bairisch', Swabian: 'schwäbisch', Alemannic: 'alemannisch', 'Central German': 'mitteldeutsch', Vienna: 'wienerisch', Erzgebirgisch: 'erzgebirgisch', 'East Franconian German': 'ostfränkisch',
        impolite: 'derb', vulgar: 'vulgär', slang: 'Slang', familiär: 'familiär', childish: 'kindersprachlich', ironic: 'ironisch', euphemistic: 'verhüllend', officialese: 'Amtssprache', dialectal: 'mundartlich', poetic: 'dichterisch', impersonal: 'unpersönlich', auxiliary: 'Hilfsverb', 'auxiliary verb': 'Hilfsverb',
        'with-dative': 'mit Dativ', 'with-accusative': 'mit Akkusativ', dative: 'mit Dativ', accusative: 'mit Akkusativ', genitive: 'mit Genitiv', 'genitive prepositional': 'mit Genitiv', 'no-comparative': 'keine Steigerung', plural: 'Plural', singular: 'Singular', temporal: 'zeitlich', metonymically: 'metonymisch', metaphoric: 'übertragen', literally: 'wörtlich', diminutive: 'Verkleinerungsform', collective: 'Sammelbegriff', abstract: 'abstrakt', attributive: 'attributiv', variant: 'Variante', primarily: 'vor allem', popular: 'volkstümlich',
        geography: 'Geografie', physics: 'Physik', geometry: 'Geometrie', finance: 'Finanzwesen', law: 'Recht', military: 'Militär', medicine: 'Medizin', linguistics: 'Linguistik', programming: 'Programmierung', Ecclesiastical: 'kirchlich', botany: 'Botanik', sports: 'Sport', biology: 'Biologie', technology: 'Technik', chemistry: 'Chemie', zoology: 'Zoologie', economics: 'Wirtschaft', food: 'Gastronomie', politics: 'Politik', religion: 'Religion', mathematics: 'Mathematik', anatomy: 'Anatomie', architecture: 'Architektur', computing: 'Informatik', viticulture: 'Weinbau', astronomy: 'Astronomie', geology: 'Geologie', psychology: 'Psychologie', philosophy: 'Philosophie', agriculture: 'Landwirtschaft', history: 'Geschichte', construction: 'Bauwesen', taxonomy: 'Taxonomie', ornithology: 'Ornithologie', Christianity: 'Christentum', literature: 'Literatur', 'electrical-engineering': 'Elektrotechnik', meteorology: 'Meteorologie', arts: 'Kunst', mythology: 'Mythologie', football: 'Fußball', clothing: 'Kleidung', grammar: 'Grammatik', ecology: 'Ökologie', 'card-games': 'Kartenspiel', Internet: 'Internet', navy: 'Marine', tools: 'Werkzeug', seafaring: 'Seefahrt', nautical: 'Seefahrt', electronics: 'Elektronik', textiles: 'Textilien', weaponry: 'Waffen', morphology: 'Morphologie', business: 'Wirtschaft', systematics: 'Systematik', scientific: 'Wissenschaft' },
    /** Grammar of the form itself, which says nothing about the meaning. */
    silent: ['form-of', 'alt-of', 'no-gloss', 'active', 'present', 'past', 'indicative', 'subjunctive', 'imperative', 'nominative', 'perfect', 'main-clause', 'subordinate-clause', 'masculine', 'feminine', 'neuter', 'noun', 'verb', 'adjective', 'adverb', 'separable', 'regular', 'irregular', 'prepositional', 'indeclinable'],
    /** The raw labels were cut at every comma, so a lone "und" is left over. */
    scraps: /^(?:und|oder|auch|sonst|oder auch|sowie|bzw\.|beziehungsweise|Hilfsverb (?:haben|sein)|Plural \d.*|Singular \d.*)$/,
    old: 'alte Schreibung',
}

export { ar, en, es, fr }
export const languages = { de, en, fr, es, ar }
