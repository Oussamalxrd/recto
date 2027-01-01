// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Look Up in another language: how such a dictionary is made out of a language's own one and another edition, what is found in it,
// and how its grammar reads. The entries are made up in the shape wiktextract gives them, as in dictionary.test.mjs.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'
import { build } from '../tools/dictionary.mjs'
import { write, open, everything } from '../tools/dictionary/file.mjs'
import { buildPair } from '../tools/dictionary/pairs.mjs'
import { de } from '../tools/dictionary/languages.mjs'
import { find } from '../web/js/dictionary/find.js'
import { list } from '../web/js/dictionary/list.js'
import { Shelf } from '../web/js/dictionary/shelf.js'
import { languages, languageFor, partsOfId, titleOf } from '../web/js/dictionary/languages.js'
import { formIn, kindIn, aroundIn, joinedIn, genderIn } from '../web/js/dictionary/terms.js'

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'recto-pairs-')), deflate = b => zlib.deflateRawSync(b)
after(() => fs.rmSync(folder, { recursive: true, force: true }))
const inMemory = bytes => async (from, n) => bytes.slice(from, from + n)
const slice = (name, lines) => { fs.mkdirSync(path.join(folder, 'source/slices'), { recursive: true }); fs.writeFileSync(path.join(folder, 'source/slices', name + '.jsonl.gz'), zlib.gzipSync(lines.map(l => JSON.stringify(l) + '\n').join(''))) }

const word = (word, pos, pos_title, texts, more = {}) => ({ word, pos, pos_title, lang_code: 'de', senses: texts.map((t, i) => ({ glosses: [t], sense_index: String(i + 1) })), ...more })
const formOf = (w, pos, title, base, ...what) => ({ word: w, pos, pos_title: title, lang_code: 'de', senses: what.map(t => ({ glosses: [t], tags: ['form-of'], form_of: [{ word: base }] })) })
const past = (w, base) => formOf(w, 'verb', 'Konjugierte Form', base, `1. Person Singular Indikativ Präteritum Aktiv des Verbs ${base}`, `3. Person Singular Indikativ Präteritum Aktiv des Verbs ${base}`)
const german = [
    word('Ufer', 'noun', 'Substantiv', ['Rand eines Gewässers'], { tags: ['neuter'] }),
    word('hören', 'verb', 'Verb', ['mit dem Ohr wahrnehmen', 'einer Sendung folgen']), past('hörte', 'hören'),
    word('aufhören', 'verb', 'Verb', ['etwas nicht weiter tun'], { forms: [{ form: 'höre auf', tags: ['present'], pronouns: ['ich'] }, { form: 'hört auf', tags: ['present'], pronouns: ['er', 'sie', 'es'] }, { form: 'hörte auf', tags: ['past'], pronouns: ['ich'] }, { form: 'aufgehört', tags: ['participle-2', 'perfect'] }] }),
    word('Tuch', 'noun', 'Substantiv', ['Stück Stoff, mit dem man etwas abdeckt']), word('Händler', 'noun', 'Substantiv', ['jemand, der etwas verkauft und damit handelt']),
    word('Ton', 'noun', 'Substantiv', ['Erde, aus der man Töpfe macht'], { tags: ['masculine'], forms: [{ form: 'Tone', tags: ['nominative', 'plural'] }] }),
    word('Ton', 'noun', 'Substantiv', ['was man hört, Klang oder Laut', 'Art, wie jemand spricht'], { tags: ['masculine'], forms: [{ form: 'Töne', tags: ['nominative', 'plural'] }] }),
    word('Terz', 'noun', 'Substantiv', ['dritter Ton der Tonleiter']), word('terzen', 'verb', 'Verb', ['in Terzen singen']), formOf('Terz', 'verb', 'Konjugierte Form', 'terzen', 'Singular Imperativ des Verbs terzen'),
    word('gehört', 'adj', 'Adjektiv', ['mit dem Ohr aufgenommen']), formOf('gehört', 'verb', 'Partizip II', 'hören', 'Partizip Perfekt des Verbs hören'),
    word('einen', 'article', 'Artikel', ['unbestimmter Artikel im Akkusativ']), word('einen', 'verb', 'Verb', ['zu einer Einheit machen']),
]
const own = await build(german, de, { date: '2026-10-30' })
fs.writeFileSync(path.join(folder, 'de.dictionary'), own.bytes)

const english = (word, pos, glosses, more = {}) => ({ word, pos, lang_code: 'de', lang: 'German', senses: glosses.map(g => ({ glosses: [g] })), ...more })
const forms = (...all) => all.map(form => ({ form, tags: ['plural'] }))
slice('en-de', [
    english('hören', 'verb', ['to hear']), english('hörte', 'verb', ['first-person singular preterite of hören']), english('aufhören', 'verb', ['to stop']),
    english('Tuch', 'noun', ['cloth']), english('Händler', 'noun', ['dealer']), english('terzen', 'verb', ['to sing in thirds']), english('einen', 'verb', ['to unite']),
    english('Ton', 'noun', ['sound', 'tone'], { forms: forms('a', 'b', 'c', 'Töne') }), english('Ton', 'noun', ['clay'], { forms: forms('a', 'b', 'c', 'Tone') }),
])
const t = (c, w, s, ...tags) => ({ c, w, s, ...tags.length && { t: tags } })
slice('en-tables', [
    { word: 'shore', pos: 'noun', translations: [t('de', 'Ufer', 'land by the water'), t('ar', 'شَاطِئ', 'land by the water'), t('ar', 'شَوَاطِئ', 'land by the water', 'plural'), t('ar', 'شط', 'land by the water', 'Egyptian-Arabic')] },
    { word: 'hear', pos: 'verb', translations: [t('de', 'hören', 'to perceive'), t('ar', 'سَمِعَ', 'to perceive')] },
])
for (const c of ['ar', 'fr']) slice('en-' + c, [])

const made = {}
for (const id of ['de-en', 'de-ar']) { const { bytes } = await buildPair(folder, id, { deflate }); made[id] = { bytes, dict: await open(inMemory(bytes)) } }
const look = (id, text, round) => find(made[id].dict, languageFor(id), text, round)
const top = async (id, text, round) => { const r = await look(id, text, round), { entry, relation } = r.verb?.sure ? { entry: r.verb.entry } : r.list[0] ?? {}; return entry && [entry.w, entry.s.map(s => s.t).join(' | '), ...relation === undefined ? [] : [languageFor(id).brief(relation)]] }

test('a word has the meaning of the other edition’s page, or what its tables say read backwards', async () => {
    assert.deepEqual(await top('de-en', 'Tuch'), ['Tuch', 'cloth'])
    assert.deepEqual(await top('de-en', 'Ufer'), ['Ufer', 'shore'])
    assert.equal((await look('de-en', 'Ufer')).list[0].entry.b, 'shore') // whose page it is from
    assert.deepEqual(everything(made['de-en'].bytes).meta.into, 'en')
})
test('forms, verbs in two parts and compounds are found as in the language’s own dictionary', async () => {
    assert.deepEqual(await top('de-en', 'hörte', { before: 'Sie ', after: ' ihn.' }), ['hören', 'to hear', 'past tense'])
    assert.deepEqual(await top('de-en', 'hörte', { before: 'Sie ', after: ' plötzlich auf.' }), ['aufhören', 'to stop'])
    assert.deepEqual((await look('de-en', 'Tuchhändler')).parts.map(p => p.entry.s[0].t), ['cloth', 'dealer'])
})
test('two words that are written alike: the plural tells them apart, and the one there is more to say about comes first', async () => {
    assert.deepEqual((await look('de-en', 'Ton')).list.map(x => x.entry.s[0].t), ['sound', 'clay'])
})
test('a word without a meaning says so, and no other one takes its place', async () => {
    assert.deepEqual(await top('de-en', 'Terz'), ['Terz', '']) // and not "to sing in thirds"
})
test('in Arabic through the English meaning: no dialect, and no plural beside its singular', async () => {
    assert.deepEqual(await top('de-ar', 'Ufer'), ['Ufer', 'شَاطِئ'])
    assert.deepEqual(await top('de-ar', 'hörte', { before: 'Sie ', after: ' ihn.' }), ['hören', 'سَمِعَ', 'الماضي'])
    assert.equal(await top('de-ar', 'Händler'), undefined)
})
test('the grammar is in the language of the meaning, and what nobody knows stays as it is', () => {
    const all = [['de-en', 'Genitiv Singular', 'genitive singular'], ['de-fr', 'Partizip Perfekt', 'participe passé'], ['fr-de', 'passé simple', 'Passé simple'], ['fr-en', 'féminin pluriel', 'feminine plural'],
        ['en-fr', 'superlative', 'superlatif'], ['en-ar', 'plural', 'جمع'], ['ar-fr', 'present tense: you, she', 'présent: tu, elle'], ['de-en', 'vor allem in Österreich', 'vor allem in Österreich']]
    for (const [id, said, means] of all) assert.equal(formIn(partsOfId(id).into, said), means)
    for (const [into, p, means] of [['en', 'Substantiv', 'noun'], ['fr', 'adverb', 'adverbe'], ['de', 'Nom commun', 'Substantiv'], ['ar', 'Verbe', 'فعل'], ['en', 'Pronominaladverb', 'pronominal adverb'], ['en', 'Zahlzeichen', 'Zahlzeichen']]) assert.equal(kindIn(into, p), means)
})
test('the little words an Arabic book writes onto another one are said in German and French, none is left in English', () => {
    const source = fs.readFileSync(new URL('../web/js/dictionary/arabic.js', import.meta.url), 'utf8')
    const said = new Set(['BEFORE', 'BEHIND'].flatMap(name => [...new RegExp(`const ${name} = \\{(.*)\\}`).exec(source)[1].matchAll(/'([^']*)'/g)].map(m => m[1])).filter(w => w && w !== '?'))
    assert.ok(said.size > 18)
    for (const into of ['de', 'fr']) for (const w of said) assert.ok(w === 'me' || joinedIn(into, w) !== w, `${into}: ${w}`)
    assert.deepEqual([joinedIn('de', 'their'), joinedIn('fr', 'their'), joinedIn('ar', 'their')], ['ihr', 'leur', 'their'])
    assert.deepEqual([genderIn('de', 'form II'), genderIn('fr', 'form II'), genderIn('de', 'm. or f.'), genderIn('de', 'masculin')], ['Stamm II', 'forme II', 'm. oder f.', 'Maskulinum'])
})
test('only what there is a dictionary for is one: two different languages, and Arabic in English is the own one', () => {
    for (const id of Object.keys(list)) assert.ok(languageFor(id), id)
    for (const id of ['de-de', 'ar-en', 'de-xx', 'xx-en', 'de-en-fr', 'es-', '', undefined, 'constructor']) assert.equal(languageFor(id), undefined, String(id))
    assert.deepEqual(['de', 'ar', 'de-en', 'ar-fr'].map(titleOf), ['German', 'Arabic (explained in English)', 'German (explained in English)', 'Arabic (explained in French)'])
    assert.deepEqual(Object.keys(languages), ['de', 'en', 'fr', 'es', 'ar']) // what a book can be in
})
test('the shelf keeps them apart: a language is listed once, its own dictionary before the others', async () => {
    const here = new Map([['de-ar', { version: 1, size: 5 }]])
    const shelf = new Shelf({ have: async () => new Map(here), remove: async id => { here.delete(id) }, reader: async () => inMemory(made['de-ar'].bytes) }, list)
    await shelf.look()
    assert.deepEqual(shelf.codes, ['en', 'ar', 'fr', 'de', 'es'])
    assert.deepEqual([shelf.allOf('de'), shelf.allOf('ar'), shelf.allOf('es')], [['de', 'de-en', 'de-ar', 'de-fr'], ['ar', 'ar-fr', 'ar-de'], ['es']])
    assert.deepEqual(shelf.hereOf('de'), ['de-ar'])
    assert.equal((await shelf.dictionary('de-ar')).meta.into, 'ar')
    assert.deepEqual([shelf.of('ar-fr').beta, new Shelf({}, { ar: {}, 'ar-fr': { version: 1, size: 1, beta: true } }).of('ar-fr').beta], [undefined, true])
    await shelf.remove('de-ar')
    assert.equal(await shelf.dictionary('de-ar'), null)
})

test('an entry without a meaning makes room for one of the same word, and for no other', async () => {
    const heard = (await look('de-en', 'gehört')).list
    assert.deepEqual(heard.map(x => [x.entry.w, x.entry.s.length]), [['hören', 1], ['gehört', 0]])
    const { list: [first, second] } = await look('de-en', 'einen')
    assert.deepEqual([first.entry.p, first.entry.s.length, second.entry.s[0].t], ['Artikel', 0, 'to unite'])
})

test('in Arabic how a word belongs to its base word is a phrase of its own, or nothing where it isn’t sure', () => {
    const say = said => aroundIn('ar', said)?.join('Traum')
    assert.equal(say('Dativ Plural'), 'جمع Traum، حالة الجر')
    assert.equal(say('Genitiv Singular'), 'حالة الإضافة من Traum')
    assert.deepEqual(['plural', 'participe passé', 'past tense'].map(say), ['جمع Traum', 'اسم المفعول من Traum', 'صيغة الماضي من Traum'])
    for (const said of ['', 'Konjunktiv II', 'subjonctif présent', 'selten: Dativ Plural']) assert.equal(say(said), undefined)
    assert.equal(aroundIn('en', 'Dativ Plural'), null)
    assert.equal(languageFor('de-ar').around('[1] Dativ Plural; [2] Genitiv').join('Traum'), 'جمع Traum، حالة الجر')
    assert.equal(languageFor('de-en').around, undefined)
})
