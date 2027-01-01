// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Arabic in German, through English: that the meaning is taken and not only the English word. All entries are made up in the shape the
// sources have, as in pairs.test.mjs.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'
import { build } from '../tools/dictionary.mjs'
import { open, everything } from '../tools/dictionary/file.mjs'
import { briefly, buildPair } from '../tools/dictionary/pairs.mjs'
import { partsOf } from '../tools/dictionary/through.mjs'
import { little } from '../tools/dictionary/little.mjs'
import { ar, de, en } from '../tools/dictionary/languages.mjs'
import { find } from '../web/js/dictionary/find.js'
import { languageFor } from '../web/js/dictionary/languages.js'

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'recto-through-')), deflate = b => zlib.deflateRawSync(b), at = name => path.join(folder, name)
after(() => fs.rmSync(folder, { recursive: true, force: true }))
fs.mkdirSync(at('source/slices'), { recursive: true }); fs.mkdirSync(at('source/freedict/ara-eng'), { recursive: true })
const slice = (name, lines) => fs.writeFileSync(at(`source/slices/${name}.jsonl.gz`), zlib.gzipSync(lines.map(l => JSON.stringify(l) + '\n').join('')))

const kalima = (w, pos, glosses, more = []) => ({ word: w.replace(/[\u064b-\u0652\u0670]/g, ''), pos, lang_code: 'ar', senses: glosses.map(g => ({ glosses: [g] })), forms: [{ form: w, tags: ['canonical'] }, ...more] })
const made = async (code, lang, entries) => fs.writeFileSync(at(code + '.dictionary'), (await build(entries, lang, { date: '2026-10-30' })).bytes)
await made('ar', ar, [
    kalima('عَيْن', 'noun', ['eye (the organ)', 'spring (of water)']), kalima('عَيْن', 'noun', ['Name of the eighteenth letter of the Arabic alphabet']),
    kalima('ضِفَّة', 'noun', ['shore, bank']), kalima('مَصْرِف', 'noun', ['bank (financial institution)']), kalima('قَلْب', 'noun', ['heart']),
    kalima('كَبُرَ', 'verb', ['to be or become big']), kalima('أَكْبَر', 'adj', ['bigger']), kalima('طَيْر', 'noun', ['birds'], [{ form: 'طُيُور', tags: ['plural'] }]),
    kalima('سِوَار', 'noun', ['an ear ornament of pearl or silver']), kalima('فِي', 'prep', ['in']), kalima('بُومَة', 'noun', ['singulative of بُوم (būm): an owl']), kalima('جُبْن', 'noun', ['the dealer in cheese']),
    kalima('لِمَاذَا', 'adv', ['why']), kalima('نَهْر', 'noun', ['river']), kalima('أَيّ', 'noun', ['what, sign']),
])
const word = (word, pos, pos_title, text, more = {}) => ({ word, pos, pos_title, lang_code: 'de', senses: [{ glosses: [text], sense_index: '1' }], ...more })
await made('de', de, [word('Auge', 'noun', 'Substantiv', 'Organ zum Sehen'), word('Vogel', 'noun', 'Substantiv', 'Tier mit Federn', { forms: [{ form: 'Vögel', tags: ['nominative', 'plural'] }] }),
    word('groß', 'adj', 'Adjektiv', 'von viel Ausdehnung', { forms: [{ form: 'größer', tags: ['comparative'] }] }), word('Herz', 'noun', 'Substantiv', 'Organ, das schlägt'), word('Eule', 'noun', 'Substantiv', 'Vogel der Nacht')])
const e = (word, pos, gloss, more = {}) => ({ word, pos, lang_code: 'en', senses: [{ glosses: [gloss] }], ...more }), form = (word, pos, base, ...tags) => ({ word, pos, lang_code: 'en', senses: [{ glosses: [`${tags[0]} of ${base}`], tags: ['form-of', ...tags], form_of: [{ word: base }] }] })
await made('en', en, [e('bird', 'noun', 'animal with feathers'), form('birds', 'noun', 'bird', 'plural'), e('big', 'adj', 'of great size'), form('bigger', 'adj', 'big', 'comparative')])

const t = (c, w, s, ...tags) => ({ c, w, s, ...tags.length && { t: tags } })
slice('en-tables', [
    { word: 'eye', pos: 'noun', translations: [t('de', 'Auge', 'organ'), t('ar', 'عَيْن', 'organ'), t('de', 'Öhr', 'hole in needle')] },
    { word: 'spring', pos: 'noun', translations: [t('de', 'Frühling', 'season'), t('de', 'Feder', 'device'), t('de', 'Quelle', 'water source')] },
    { word: 'shore', pos: 'noun', translations: [t('de', 'Ufer', 'land by the water'), t('de', 'Stütze', 'prop')] },
    { word: 'bank', pos: 'noun', translations: [t('de', 'Bank', 'financial institution'), t('de', 'Ufer', 'edge of river'), t('de', 'Reihe', 'row')] },
    { word: 'heart', pos: 'noun', translations: [t('de', 'Herz', 'organ'), t('de', 'Häärz', 'organ', 'Alemannic-German')] },
    { word: 'big', pos: 'adj', translations: [t('de', 'groß', 'of great size')] }, { word: 'bird', pos: 'noun', translations: [t('de', 'Vogel', 'animal')] },
    { word: 'what', pos: 'noun', translations: [t('de', 'was', 'thing')] }, { word: 'river', pos: 'noun', translations: [t('de', 'Strom', 'large')] },
    { word: 'silver', pos: 'noun', translations: [t('de', 'Silber', 'metal')] }, { word: 'owl', pos: 'noun', translations: [t('de', 'Eule', 'bird')] },
])
slice('en-de', [{ word: 'Eule', pos: 'noun', lang_code: 'de', senses: [{ glosses: ['owl'] }] }]); slice('en-ar', []); slice('en-fr', []); slice('de-en', []); slice('de-fr', [])
slice('de-ar', [{ word: 'قلب', pos: 'noun', lang_code: 'ar', forms: [{ form: 'قَلْب' }], senses: [{ glosses: ['Umkehrung'] }, { glosses: ['Herz'] }] }, { word: 'نهر', pos: 'noun', lang_code: 'ar', forms: [{ form: 'نَهْر' }], senses: [{ glosses: ['Fluss, der in das Meer fließt'] }] }])
slice('de-tables', [{ word: 'Auge', pos: 'noun', translations: [t('ar', 'عين', 'Sehorgan')] }])
fs.writeFileSync(at('source/freedict/ara-eng/ara-eng.tei'), '<TEI><entry><form><orth>بومة</orth></form><sense><cit type="trans"><quote>Owl</quote></cit></sense></entry><entry><form><orth>جبن</orth></form><sense><cit type="trans"><quote>Owl</quote></cit></sense></entry></TEI>')

const { bytes } = await buildPair(folder, 'ar-de', { deflate }), dict = await open(async (from, n) => bytes.slice(from, from + n)), lang = languageFor('ar-de')
const first = async text => { const x = (await find(dict, lang, text)).list[0]; return x && [x.entry.w, x.entry.s.map(s => s.t).join(' | ')] }

test('of an English word with several meanings the one that is meant', async () => {
    assert.deepEqual(await first('عين'), ['عَيْن', 'Auge | Quelle']) // neither Öhr nor Frühling
    assert.deepEqual(await first('ضفة'), ['ضِفَّة', 'Ufer']) // the one "shore" and "bank" have in common
    assert.deepEqual(await first('مصرف'), ['مَصْرِف', 'Bank'])
})
test('what is the same word in Arabic letters only gets no meaning of the other', () => {
    const letter = everything(bytes).words.map(w => JSON.parse(w[1])).filter(x => x.w === 'عَيْن').find(x => !x.s.some(m => m.t === 'Auge'))
    assert.deepEqual(letter?.s, [])
})
test('a page of the German edition stays, and what English says as well goes first', async () => {
    assert.deepEqual(await first('قلب'), ['قَلْب', 'Herz | Umkehrung'])
})
test('English forms and phrases are put into German ones', async () => {
    assert.deepEqual(await first('كَبُرَ'), ['كَبُرَ', 'groß sein oder werden'])
    assert.deepEqual(await first('أكبر'), ['أَكْبَر', 'größer'])
    assert.deepEqual(await first('طير'), ['طَيْر', 'Vögel'])
})
test('the forms of a word are found as in the Arabic dictionary', async () => {
    assert.deepEqual((await find(dict, lang, 'والطيور')).list[0].entry.w, 'طَيْر')
})
test('a word out of the middle of a description is no meaning, and FreeDict helps where there is none', async () => {
    assert.deepEqual(await first('سوار'), ['سِوَار', '']) // not Silber
    assert.deepEqual(await first('بومة'), ['بُومَة', 'Eule'])
    assert.equal((await find(dict, lang, 'بومة')).list[0].entry.v, 3) // so the card names FreeDict
    assert.deepEqual(await first('جبن'), ['جُبْن', '']) // FreeDict means another word of the same letters
})
test('a small word is the meaning of a small word only', async () => {
    assert.match((await first('لماذا'))[1], /^warum/)
    assert.doesNotMatch((await first('أي'))[1], /was/)
})
test('a page of the other edition gives short translations and no descriptions', async () => {
    assert.match((await first('نهر'))[1], /^Fluss(?: |$)/)
    const of = (t, into, kind) => briefly([{ t }], into, kind).map(m => m.t).join(' | ')
    assert.equal(of("ordonner, donner ordre, commander quelque chose à quelqu'un, avec accusatif", 'fr', 'v'), "ordonner, donner ordre, commander")
    assert.equal(of('fragen, eine Frage an jemanden richten, der etwas weiß', 'de', 'v'), 'fragen')
    assert.equal(of('Wort, mit dem etwas benannt wird, eines Dinges, Ortes', 'de', 'n'), 'Wort')
    assert.equal(of('collectif sans pluriel, arbres', 'fr', 'n'), 'arbres')
})
test('the parts of an English meaning', () => {
    const of = (t, kind) => partsOf(t, kind).parts.map(p => p.adj ? `${p.put} ${p.adj}` : p.t)
    assert.deepEqual(of('matter, affair, concern', 'n'), ['matter', 'affair', 'concern'])
    assert.deepEqual(of('to promise (someone بِ (bi) something)', 'v'), ['promise'])
    assert.deepEqual(of('to be or become generous', 'v'), ['both generous'])
    assert.deepEqual(of('female equivalent of مُعَلِّم (muʕallim, “teacher”)', 'n'), ['teacher'])
})
test('the little words are written by hand in both languages', async () => {
    assert.equal((await first('في'))[1].split(' | ')[0], 'in, an, bei')
    assert.equal(little('fr', { w: 'فِي', p: 'preposition', s: [] })[0].t, 'dans, en, à')
    const amr = t => little('de', { w: 'أَمَرَ', p: 'verb', s: [{ t }] })?.[0].t; assert.match(amr('to order'), /befehlen/)
    assert.equal(amr('something else'), undefined) // the sign says which entry of the same letters it is
    assert.equal(little('de', { w: 'فِي', p: 'noun', s: [] }), undefined)
})
test('the file says what it is made from, and under which licence', () => {
    const { meta } = everything(bytes)
    assert.equal(meta.licence, 'GPL 3.0'); assert.match(meta.changes, /FreeDict/); assert.equal(meta.other.en.site, 'https://en.wiktionary.org/')
    assert.ok(everything(bytes).words.some(w => JSON.parse(w[1]).v === 1))
})
