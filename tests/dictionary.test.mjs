// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The dictionaries for Look Up: what is taken from Wiktionary, the file, and finding a word. The entries here are made up in
// the shape wiktextract gives them, so that nothing of Wiktionary's is in the project.
import test from 'node:test'
import assert from 'node:assert/strict'
import zlib from 'node:zlib'
import { build } from '../tools/dictionary.mjs'
import { write, open } from '../tools/dictionary/file.mjs'
import { reader, shorten, quoted } from '../tools/dictionary/source.mjs'
import { link } from '../tools/dictionary/link.mjs'
import { unlink, lookUp } from '../web/js/dictionary/lookup.js'
import { de } from '../tools/dictionary/languages.mjs'
import { find as lookFor } from '../web/js/dictionary/find.js'
import { codeOf, nameOf, languages } from '../web/js/dictionary/languages.js'
import { open as openFile } from '../web/js/dictionary/file.js'

const app = languages.de
const deflate = b => zlib.deflateRawSync(b)
const inMemory = bytes => { const read = async (from, n) => { read.bytes += n; return bytes.slice(from, from + n) }; read.bytes = 0; return read }
const word = (word, pos, pos_title, texts, more = {}) => ({ word, pos, pos_title, lang_code: 'de', senses: texts.map((t, i) => ({ glosses: [t], sense_index: String(i + 1) })), ...more })
const formOf = (w, pos, title, base, ...what) => ({ word: w, pos, pos_title: title, lang_code: 'de', senses: what.map(t => ({ glosses: [t], tags: ['form-of'], form_of: [{ word: base }] })) })
const past = (w, base) => formOf(w, 'verb', 'Konjugierte Form', base, `1. Person Singular Indikativ Präteritum Aktiv des Verbs ${base}`, `3. Person Singular Indikativ Präteritum Aktiv des Verbs ${base}`)

const source = [
    word('Haus', 'noun', 'Substantiv', ['Gebäude zum Wohnen'], { tags: ['neuter'], forms: [{ form: 'des Hauses', tags: ['genitive', 'singular'] }, { form: 'Häuser', tags: ['nominative', 'plural'] }, { form: '—', tags: ['dative', 'plural'] }] }),
    formOf('Häusern', 'noun', 'Deklinierte Form', 'Haus', 'Dativ Plural des Substantivs Haus'),
    word('Häusern', 'name', 'Toponym', ['ein Dorf']),
    word('Hau', 'noun', 'Substantiv', ['Stelle, an der Holz geschlagen wird']), formOf('Haus', 'noun', 'Deklinierte Form', 'Hau', 'Genitiv Singular des Substantivs Hau'),
    word('gehen', 'verb', 'Verb', ['sich auf Füßen bewegen'], { forms: [{ form: 'gehe', tags: ['present'], pronouns: ['ich'] }, { form: 'geht', tags: ['present'], pronouns: ['er', 'sie', 'es'] }, { form: 'ging', tags: ['past'], pronouns: ['ich'] }, { form: 'gegangen', tags: ['participle-2', 'perfect'] }, { form: 'sein', tags: ['auxiliary', 'perfect'] }, { form: 'gegangen sein', tags: ['infinitive', 'perfect'], source: 'Flexion:gehen' }, { form: 'geh!', tags: ['imperative', 'singular'] }] }),
    past('ging', 'gehen'),
    word('verwirren', 'verb', 'Verb', ['durcheinanderbringen']), word('verwirrt', 'adj', 'Adjektiv', ['durcheinander']), formOf('verwirrt', 'verb', 'Partizip II', 'verwirren', 'Partizip Perfekt des Verbs verwirren'),
    word('weiß', 'adj', 'Adjektiv', ['hell wie Schnee']), word('wissen', 'verb', 'Verb', ['Kenntnis haben']), formOf('weiß', 'verb', 'Konjugierte Form', 'wissen', '1. Person Singular Indikativ Präsens Aktiv des Verbs wissen'),
    word('dass', 'conj', 'Subjunktion', ['leitet einen Nebensatz ein']), { word: 'daß', pos: 'unknown', lang_code: 'de', senses: [{ alt_of: [{ word: 'dass' }], tags: ['alt-of', 'no-gloss'] }] },
    word('müssen', 'verb', 'Verb', ['gezwungen sein']), past('musste', 'müssen'),
    word('vergessen', 'verb', 'Verb', ['nicht mehr wissen']), word('vergessen', 'adj', 'Adjektiv', ['nicht mehr bekannt']), past('vergäße', 'vergessen'),
    { word: 'vergessen', pos: 'verb', pos_title: 'Partizip II', lang_code: 'de', senses: [{ glosses: ['Partizip Perfekt des Verbs vergessen'] }] },
    word('zappeln', 'verb', 'Verb', ['sich hin und her bewegen']), formOf('zappelnd', 'verb', 'Partizip I', 'zappeln', 'Partizip Präsens des Verbs zappeln'), formOf('zappelnden', 'adj', 'Deklinierte Form', 'zappelnd', 'Dativ Plural der starken Deklination des Positivs des Adjektivs zappelnd'),
    word('suchen', 'verb', 'Verb', ['finden wollen']), { ...past('suchte', 'suchen'), forms: [{ form: 'sucht', tags: ['variant'] }] }, formOf('sucht', 'verb', 'Konjugierte Form', 'suchen', '3. Person Singular Indikativ Präsens Aktiv des Verbs suchen'),
    word('Nachbarin', 'noun', 'Substantiv', ['Frau von nebenan'], { forms: [{ form: 'Nachbar', tags: ['masculine'] }] }),
    word('Weise', 'noun', 'Substantiv', ['Art, wie etwas geschieht']), word('weise', 'adj', 'Adjektiv', ['klug aus Erfahrung']),
    word('usw.', 'abbrev', 'Abkürzung', ['und so weiter']),
    word('Müller', 'name', 'Nachname', ['Familienname']), word('ung', 'suffix', 'Suffix', ['Endung']), word('A', 'character', 'Buchstabe', ['Buchstabe']),
    { word: 'leer', pos: 'noun', pos_title: 'Substantiv', lang_code: 'de', senses: [{ tags: ['no-gloss'] }] },
    { ...word('house', 'noun', 'Substantiv', ['Haus']), lang_code: 'en' },
]
const made = await build(source, de, { date: '2026-10-30', block: 300 }), dict = await open(inMemory(made.bytes))
const find = async w => { const r = await lookUp(dict, de, w); return [r.how, ...r.list.map(x => x.entry.w + (x.relation ? ` (${x.relation})` : ''))] }

test('a word is read without the rest of the file', async () => {
    const words = Array.from({ length: 5000 }, (_, i) => ['w' + String(i).padStart(5, '0'), `{"n":${i * 7919 % 10007}}`]), { bytes } = await write({ meta: { a: 1 }, words, forms: [], deflate, block: 2000 })
    const read = inMemory(bytes), d = await open(read), head = read.bytes
    assert.deepEqual(await d.word('w04321'), [`{"n":${4321 * 7919 % 10007}}`])
    assert.ok(read.bytes - head < bytes.length / 20, `${read.bytes - head} of ${bytes.length}`)
    for (const [k, v] of [words[0], words[4999], words[2500]]) assert.deepEqual(await d.word(k), [v])
    for (const k of ['', 'a', 'w00000a', 'w0432', 'zzz']) assert.deepEqual(await d.word(k), [])
    assert.deepEqual(await d.form('w04321'), [])
})
test('several entries of one word stay together, however small the blocks are', async () => {
    const words = ['a', 'b', 'c'].flatMap(k => Array.from({ length: 30 }, (_, i) => [k, String(i).padStart(3, '0')])), d = await open(inMemory((await write({ meta: {}, words, forms: [], deflate, block: 20 })).bytes))
    for (const k of ['a', 'b', 'c']) assert.equal((await d.word(k)).length, 30)
})
test('a file that is no dictionary, or only half of one, says so', async () => {
    await assert.rejects(open(inMemory(new Uint8Array(100))), /not a dictionary/); await assert.rejects(open(inMemory(new Uint8Array(3))), /not a dictionary/)
    await assert.rejects(open(inMemory(made.bytes.slice(0, 40))))
})
test('form to base word, written short and read again', () => {
    for (const [form, base] of [['anmutigem', 'anmutig'], ['häusern', 'haus'], ['ging', 'gehen'], ['a', 'a'], ['x'.repeat(60), 'y']])
        for (const kind of ['', 'v', 'a', 'n']) for (let i = 0; i < 16; i++) {
            const l = { capitalForm: !!(i & 1), capitalBase: !!(i & 2), participle: !!(i & 4), old: !!(i & 8), kind, relation: i * 97 }
            assert.deepEqual(unlink(form, link(form, base, l)), { base, ...l })
        }
})
test('inflected words lead to their base word', async () => {
    assert.deepEqual(await find('ging'), ['base', 'gehen (1. und 3. Person Singular Präteritum)'])
    assert.deepEqual(await find('gegangen'), ['base', 'gehen']); assert.deepEqual(await find('geh'), ['base', 'gehen'])
    assert.deepEqual(await find('Hauses'), ['base', 'Haus'])
    assert.deepEqual(await find('sein'), [null]) // the helping verb of gehen is no form of it
    assert.deepEqual(await find('zappelnden'), ['base', 'zappeln (Partizip Präsens)'])
    assert.deepEqual(await find('sucht'), ['base', 'suchen (3. Person Singular Präsens)'])
    assert.deepEqual(await find('Nachbar'), ['base', 'Nachbarin (männliche Form)'])
})
test('an entry of its own comes first, a village last', async () => {
    assert.deepEqual(await find('verwirrt'), ['own', 'verwirrt', 'verwirren (Partizip Perfekt)'])
    assert.deepEqual(await find('Häusern'), ['base', 'Haus (Dativ Plural)', 'Häusern'])
    assert.deepEqual(await find('weiß'), ['own', 'weiß', 'wissen (1. Person Singular Präsens)'])
    const r = await lookUp(dict, de, 'Haus'); assert.deepEqual([r.list.map(x => x.entry.w), r.also.map(x => x.entry.w)], [['Haus'], ['Hau']])
    assert.deepEqual(await find('vergäße'), ['base', 'vergessen (1. und 3. Person Singular Präteritum)'])
    assert.equal((await lookUp(dict, de, 'vergäße')).list[0].entry.p, 'Verb')
})
test('capital letters, marks round a word, soft hyphens', async () => {
    assert.deepEqual(await find('Ging'), ['base', 'gehen (1. und 3. Person Singular Präteritum)'])
    assert.deepEqual(await find('Weise'), ['own', 'Weise', 'weise']); assert.deepEqual(await find('weise'), ['own', 'weise'])
    assert.deepEqual(await find('»ver\u00adwirrt,«'), ['own', 'verwirrt', 'verwirren (Partizip Perfekt)'])
    assert.deepEqual(await find('usw.'), ['own', 'usw.']); assert.deepEqual(await find('ging.'), ['base', 'gehen (1. und 3. Person Singular Präteritum)'])
    assert.deepEqual(await find('mußte...'), ['old', 'müssen (1. und 3. Person Singular Präteritum)'])
    for (const w of ['', '…', '!?', '...', 'xyzzy']) assert.equal((await lookUp(dict, de, w)).how, null)
})
test('old spelling', async () => {
    assert.deepEqual(await find('daß'), ['old', 'dass (alte Schreibung)'])
    assert.deepEqual(await find('mußte'), ['old', 'müssen (1. und 3. Person Singular Präteritum)'])
})
test('what nobody looks up is left out, and counted', async () => {
    for (const w of ['Müller', 'ung', 'A', 'leer', 'house']) assert.deepEqual(await find(w), [null], w)
    assert.equal(made.left['meanings without a text'], 1)
    assert.equal(dict.meta.licence, 'CC BY-SA 4.0'); assert.equal(dict.meta.source, 'Wiktionary')
})
test('an entry keeps the words of its source', () => {
    const own = { text: 'Ein Satz.' }, quote = { text: '„Ein Satz aus einem Buch.“', ref: 'A. Autor: Titel. Verlag, Ort 1999, ISBN 3-123, Seite 7' }
    const e = reader(de).entry({ ...word('Wort', 'noun', 'Substantiv', ['x']), senses: [{ glosses: ['gemeinsam', 'im Besonderen ^(→ la)'], sense_index: '1a', tags: ['colloquial', 'form-of', 'neverheardof'], raw_tags: ['Musik,', 'und'], examples: [quote, own] }, { glosses: ['ohne eigenen Satz'], examples: [quote] }],
        expressions: [{ word: 'jemanden' }, { word: 'aufs Wort', note: '– sofort' }], synonyms: [{ word: 'b', sense_index: '1' }, { word: 'b', sense_index: '1' }, { word: 'c', sense_index: '1', tags: ['colloquial'], raw_tags: [''] }], etymology_texts: ['von wort ^(→ gmh), alt'] })
    assert.deepEqual(e.s, [{ t: 'im Besonderen', n: '1a', l: ['umgangssprachlich', 'Musik'], x: ['Ein Satz.'] }, { t: 'ohne eigenen Satz' }])
    assert.deepEqual([e.ph, e.sy, e.o], [[['aufs Wort', 'sofort']], [['1', ['b', ['c', 'umgangssprachlich']]]], 'von wort, alt'])
    const only = reader(de).entry({ ...word('Wort', 'noun', 'Substantiv', ['x']), senses: [{ glosses: ['x'], examples: [quote, { text: 'z'.repeat(300), ref: 'B' }] }] })
    assert.deepEqual(only.s[0].x, [['„Ein Satz aus einem Buch.“', 'A. Autor: Titel. Verlag, Ort 1999']])
})
test('what is cut is cut after a sentence or a word, and shows it', () => {
    assert.equal(shorten('Kurz.', 20), 'Kurz.'); assert.equal(shorten('Erster Satz. Zweiter Satz ist lang.', 20), 'Erster Satz. …'); assert.equal(shorten('eins zwei drei vier', 12), 'eins zwei …')
    assert.equal(quoted('Name: Titel. In: Blatt. 3. Mai 2001, abgerufen am 5. Mai'), 'Name: Titel. In: Blatt. 3. Mai 2001')
})

/* what a word is only part of, or made of */
const verb = (w, er, past, more = []) => word(w, 'verb', 'Verb', ['etwas tun'], { forms: [{ form: er, tags: ['present'], pronouns: ['er', 'sie', 'es'] }, { form: past, tags: ['past'], pronouns: ['ich'] }, ...more] })
const noun = (w, ...forms) => word(w, 'noun', 'Substantiv', ['ein Ding, das ' + w + ' heißt, und noch etwas mehr dazu'], { forms: forms.map(form => ({ form, tags: ['nominative', 'plural'] })) })
const two = await build([
    verb('hören', 'hört', 'hörte'), past('hörte', 'hören'), verb('aufhören', 'hört auf', 'hörte auf'), verb('sehen', 'sieht', 'sah'), past('sah', 'sehen'), verb('aussehen', 'sieht aus', 'sah aus'), verb('zusehen', 'sieht zu', 'sah zu'),
    verb('kommen', 'kommt', 'kam'), past('kam', 'kommen'), verb('wiederkommen', 'kommt wieder', 'kam wieder'), verb('räumen', 'räumt', 'räumte'), past('räumte', 'räumen'), verb('schweigen', 'schweigt', 'schwieg'), verb('anschweigen', 'schweigt an', 'schwieg an'),
    formOf('schweigend', 'verb', 'Partizip I', 'schweigen', 'Partizip Präsens des Verbs schweigen'), verb('stellen', 'stellt', 'stellte'), past('stellte', 'stellen'), verb('einstellen', 'stellt ein', 'stellte ein'), verb('übersetzen', 'übersetzt', 'übersetzte'), past('übersetzte', 'übersetzen'),
    verb('erschüttern', 'erschüttert', 'erschütterte'), formOf('erschütternde', 'verb', 'Partizip I', 'erschüttern', 'Partizip Präsens des Verbs erschüttern'),
    noun('Violine', 'Violinen'), noun('Spiel', 'Spiele'), noun('Kranke', 'Kranken'), noun('Kasse', 'Kassen'), noun('Krankenkasse', 'Krankenkassen'), noun('Kassenarzt'), noun('Arzt', 'Ärzte'), noun('Wohnung', 'Wohnungen'), noun('Türe', 'Türen'), noun('Möbel'),
    noun('Staub'), noun('Stau'), noun('Ecken'), noun('Becken'), noun('Fest', 'Feste'), noun('Haustür'), noun('Haus'), word('Wertheim', 'name', 'Toponym', ['eine Stadt']), noun('Wert', 'Werte'), noun('Heim', 'Heime'), noun('Kassa'),
    word('in Frage kommen', 'phrase', 'Redewendung', ['möglich sein']), word('geht’s', 'contraction', 'Kontraktion', ['geht es']),
], de), split = await openFile(inMemory(two.bytes))
const inText = async (w, sentence) => { const i = sentence.indexOf(w); return lookFor(split, de, w, { before: sentence.slice(0, i), after: sentence.slice(i + w.length) }) }
const offered = async (w, sentence) => { const { verb } = await inText(w, sentence); return verb ? [verb.entry.w, verb.sure] : null }

test('a verb in two parts is found by its first half', async () => {
    assert.deepEqual(await offered('hörte', 'Sie hörte plötzlich auf, denn es war still.'), ['aufhören', true])
    assert.deepEqual(await offered('hörte', 'Er hörte auf und kam.'), ['aufhören', true])
    assert.deepEqual(await offered('sah', 'Das sah wirklich wie ein Leintuch aus.'), ['aussehen', true])
    assert.deepEqual(await offered('hörte', 'Er hörte, als sie kam, nicht mit dem Lärm auf.'), ['aufhören', true])
    assert.deepEqual(await offered('kam', 'Dann kam er wieder.'), ['wiederkommen', false]) // may be two words
    assert.equal((await lookFor(split, de, 'hörte plötzlich auf')).verb.entry.w, 'aufhören')
})
test('no verb in two parts is better than a wrong one', async () => {
    for (const [w, s] of [['hörte', 'Er hörte auf der Straße Schritte.'], ['schweigend', 'Alle sahen ihn schweigend und traurig an.'], ['stellte', 'Sie stellte den ein für allemal bestimmten Napf hin.'], ['hörte', 'Er hörte sie und sah zu.'],
        ['sah', 'Man sah vom Bett aus, daß es spät war.'], ['hören', 'Er begann zu hören und stand auf.'], ['hörte', 'Als er sie hörte, sah er auf.'], ['übersetzte', 'Er übersetzte es auf.'], ['hörte', 'Er hörte sie auf und ab gehen.']]) assert.equal(await offered(w, s), null, s)
})
test('a compound without an entry is taken apart, if there is only one way', async () => {
    const parts = async w => (await lookFor(split, de, w)).parts?.map(p => p.entry.w) ?? null
    assert.deepEqual(await parts('Violinspiel'), ['Violine', 'Spiel']); assert.deepEqual(await parts('Wohnungstüren'), ['Wohnung', 'Türe'])
    assert.deepEqual(await parts('möbelerschütternde'), ['Möbel', 'erschüttern'])
    assert.deepEqual(await parts('Krankenkassenarzt'), ['Kranke', 'Kasse', 'Arzt']) // cut in either place it is these three
    for (const w of ['Staubecken', 'Wertheimkassa', 'Samsa', 'Gegenspiel', 'Festspielx']) assert.equal(await parts(w), null, w)
    assert.equal((await lookFor(split, de, 'Haustür')).parts, undefined)
})
test('phrases, and a word a line has cut in two', async () => {
    assert.equal((await lookFor(split, de, '»in Frage\n kommen«')).list[0].entry.w, 'in Frage kommen')
    const none = await lookFor(split, de, 'das Haus und die Tür'); assert.deepEqual([none.how, none.word, none.phrase], [null, 'das Haus und die Tür', true])
    assert.equal((await inText('Haus', 'Er schloß die Haus-\ntür.')).list[0].entry.w, 'Haustür')
    assert.equal((await inText('tür', 'Er schloß die Haus- tür.')).list[0].entry.w, 'Haustür')
    assert.equal((await inText('Haus', 'Haus- und Wohnungstür')).list[0].entry.w, 'Haus')
    for (const w of ['', '…', ' - ']) assert.equal((await lookFor(split, de, w)).how, null)
})
test('what a book calls its language', () => {
    for (const [said, code] of [['de', 'de'], ['de-AT', 'de'], ['deu', 'de'], ['ger', 'de'], ['de_CH', 'de'], ['en-US', 'en'], ['und', null], ['', null], [undefined, null], ['Deutsch!', null]]) assert.equal(codeOf(said), code, String(said))
    assert.equal(nameOf('de'), 'German')
})
test('the grammar on a card is short', () => {
    for (const [whole, short] of [['1. und 3. Person Singular Präteritum', 'Präteritum'], ['2. Person Singular Imperativ Präsens; 1. Person Singular Präsens', 'Imperativ'], ['3. Person Singular Präsens', 'Präsens'], ['1. und 3. Person Singular Konjunktiv II Präteritum', 'Konjunktiv II'],
        ['2. Person Plural Präsens Konjunktiv I', 'Konjunktiv I'], ['1. und 3. Person Singular Präteritum des trennbaren Verbs durchfahren', 'Präteritum'], ['Dativ Plural', 'Dativ Plural'], ['Partizip Perfekt', 'Partizip Perfekt'], ['alte Schreibung', 'alte Schreibung'], ['', ''],
        ['[1] umgangssprachlich: 3. Person Singular Präsens', 'umgangssprachlich: Präsens'], ['Nominativ Singular Neutrum bei nicht attributivem Gebrauch des Possessivpronomens sein', 'Nominativ Singular Neutrum'], ['1. Person Singular Genitiv des Personalpronomens ich', 'Genitiv']]) assert.equal(app.brief(whole), short)
})
