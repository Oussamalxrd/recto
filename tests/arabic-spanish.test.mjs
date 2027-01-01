// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Finding Arabic and Spanish words, in sentences. As in dictionary.test.mjs the entries are made up in the shape wiktextract
// gives them, so that nothing of Wiktionary's is in the project. `known` stands for the translations: what is known in many
// languages is asked for more often. Arabic is explained in English, so there they are what English words are translated with.
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../tools/dictionary.mjs'
import { open } from '../tools/dictionary/file.mjs'
import { ar, es, en, fr } from '../tools/dictionary/languages.mjs'
import { find } from '../web/js/dictionary/find.js'
import { languages, forCard, nameOf, titleOf } from '../web/js/dictionary/languages.js'

const make = async (entries, lang) => { const { bytes } = await build(entries, lang, { date: '2026-10-30' }); return open(async (from, n) => bytes.slice(from, from + n)) }
const parted = sentence => { const [, before, word, after] = /^([^]*?)\[(.*?)\]([^]*)$/.exec(sentence); return [word, { before, after }] }
const all = async (look, cases) => { for (const [sentence, card] of cases) assert.equal(await look(sentence), card, sentence) }

/* -------------------------------- Arabic -------------------------------- */

const MARKS = /[\u064b-\u0652\u0670]/g
/** forms: [form, ...tags], and with 'table' among them it is out of a table. meant: the English words that are translated with it. */
const kalima = (w, pos, glosses, forms = [], { root, meant = [], tags = [] } = {}) => [
    { word: w.replace(MARKS, ''), pos, lang_code: 'ar', senses: glosses.map(g => typeof g === 'string' ? { glosses: [g] } : g), ...root && { etymology_templates: [{ name: 'ar-root', args: { 1: root } }] },
        forms: [{ form: w, tags: ['canonical', ...tags] }, ...forms.map(([form, ...t]) => ({ form, tags: t.filter(x => x !== 'table'), ...t.includes('table') && { source: 'conjugation' } }))] },
    ...meant.map(word => ({ word, pos, lang_code: 'en', senses: [{ glosses: ['-'] }], translations: [{ lang_code: 'ar', word: w }] }))]
const he = ['third-person', 'masculine', 'singular', 'table', 'active', 'indicative'], she = ['third-person', 'feminine', 'singular', 'table', 'active', 'indicative'], they = ['third-person', 'masculine', 'plural', 'table', 'active', 'indicative'], I = ['first-person', 'singular', 'table', 'active', 'indicative']
const arabic = await make([
    kalima('كِتَاب', 'noun', [{ glosses: ['book'], examples: [{ text: 'هٰذَا كِتَابٌ', translation: 'This is a book.' }] }], [['kitāb', 'romanization'], ['كُتُب', 'plural']], { root: 'ك ت ب', meant: ['book', 'book', 'book'], tags: ['masculine'] }),
    kalima('كَتَبَ', 'verb', ['to write'], [['kataba', 'romanization'], ['يَكْتُبُ', 'non-past'], ['كَتَبَتْ', 'past', ...she], ['كَتَبُوا', 'past', ...they], ['يَكْتُبُونَ', 'non-past', ...they], ['كُتِبَ', 'past', 'passive', ...he.filter(x => x !== 'active')], ['كَاتِب', 'active', 'participle', 'table'], ['مَكْتُوب', 'passive', 'participle', 'table']], { root: 'ك ت ب', meant: ['write', 'write'], tags: ['form-i'] }),
    kalima('مَدْرَسَة', 'noun', ['school'], [['مَدَارِس', 'plural']], { root: 'د ر س', meant: ['school', 'school'], tags: ['feminine'] }),
    kalima('مُعَلِّم', 'noun', ['teacher'], [['مُعَلِّمُونَ', 'plural'], ['مُعَلِّمَة', 'feminine']], { root: 'ع ل م', meant: ['teacher'], tags: ['masculine'] }),
    kalima('قَالَ', 'verb', ['to say'], [['يَقُولُ', 'non-past'], ['قُلْتُ', 'past', ...I], ['قَالُوا', 'past', ...they], ['يَقُلْ', 'jussive', ...he]], { root: 'ق و ل', meant: ['say', 'say', 'say'], tags: ['form-i'] }),
    kalima('رَأَى', 'verb', ['to see'], [['يَرَى', 'non-past'], ['رَأَيْتُ', 'past', ...I]], { root: 'ر ء ي', meant: ['see', 'see'], tags: ['form-i'] }),
    kalima('اِسْتَعْمَلَ', 'verb', ['to use'], [['يَسْتَعْمِلُ', 'non-past']], { root: 'ع م ل', meant: ['use'], tags: ['form-x'] }),
    kalima('أَنْ', 'conj', ['that, to'], [], { meant: ['that'] }), kalima('إِنْ', 'conj', ['if'], [], { meant: ['if'] }), kalima('فِي', 'prep', ['in'], [], { meant: ['in'] }), kalima('عَلَى', 'prep', ['on, over'], [], { meant: ['on'] }), kalima('لَمْ', 'particle', ['not'], [], { meant: ['not'] }), kalima('مِنْ', 'prep', ['from'], [], { meant: ['from', 'of'] }), kalima('مَنْ', 'pron', ['who'], [], { meant: ['who'] }),
    kalima('لَيْل', 'noun', ['night'], [], { meant: ['night', 'night'], tags: ['masculine'] }), kalima('وَلَد', 'noun', ['boy'], [['أَوْلَاد', 'plural']], { meant: ['boy', 'boy'], tags: ['masculine'] }), kalima('حُبّ', 'noun', ['love'], [], { meant: ['love', 'love', 'love'], tags: ['masculine'] }), kalima('حَبّ', 'noun', ['grains, seeds'], [], { meant: ['seed'], tags: ['masculine'] }),
    kalima('مَسْؤُول', 'adj', ['responsible'], [], { meant: ['responsible'] }), kalima('مَسْئُول', 'adj', ['Egypt spelling of مَسْؤُول (masʔūl)']), kalima('كَبِير', 'adj', ['big'], [['كَبِيرَة', 'feminine'], ['كِبَار', 'plural'], ['أَكْبَر', 'elative']], { root: 'ك ب ر', meant: ['big', 'big'] }), kalima('طِفْل', 'noun', ['child'], [['أَطْفَال', 'plural']], { meant: ['child'], tags: ['masculine'] }), kalima('أَنْتَ', 'pron', ['you'], [], { meant: ['you'] }), kalima('بَانَ', 'verb', ['to appear'], [['بَانَتْ', 'past', ...she]], { tags: ['form-i'] }),
    [{ word: 'كتاب', pos: 'noun', lang_code: 'fa', senses: [{ glosses: ['Persian book'] }] }, { word: 'كتب', pos: 'noun', lang_code: 'ar', forms: [{ form: 'كُتُب', tags: ['canonical'] }], senses: [{ glosses: ['plural of كِتَاب (kitāb)'], tags: ['form-of', 'plural'], form_of: [{ word: 'كِتَاب (kitāb' }] }] }],
].flat(), ar), kitab = languages.ar
const read = async sentence => (await find(arabic, kitab, ...parted(sentence))).list
/** "وَ + الْ + كِتَاب (plural) + ـهم": the first card, with the little words round it. */
const says = async sentence => {
    const x = (await read(sentence))[0]; if (!x) return null
    const parts = (x.parts ?? []).map(p => p[0]), behind = parts.filter(p => p[0] === 'ـ')
    return [...parts.filter(p => p[0] !== 'ـ'), x.entry.w + (x.relation ? ` (${kitab.brief(x.relation)})` : ''), ...behind].join(' + ')
}

test('Arabic: with and without vowel signs, a long line in the word, and letters written in more than one way', () => all(says, [
    ['[كتاب]', 'كِتَاب'], ['[كِتَابٌ]', 'كِتَاب'], ['[كتــاب]', 'كِتَاب'], ['[ان]', 'أَنْ'], ['[علي]', 'عَلَى'], ['في ال[مدرسه]', 'مَدْرَسَة'], ['رجل [مسئول]', 'مَسْؤُول (Egypt spelling)'], ['[ﻛﺘﺎﺏ]', 'كِتَاب']]))
test('Arabic: the vowel signs in the book say which of two words it is', async () => {
    await all(says, [['[الحُبّ]', 'الْ + حُبّ'], ['[الحَبّ]', 'الْ + حَبّ'], ['[إن]', 'إِنْ'], ['[أن]', 'أَنْ'], ['[كَتَبَ]', 'كَتَبَ (past tense: he)'], ['[كُتُب]', 'كِتَاب (plural)'], ['[كُتِبَ]', 'كَتَبَ (past tense passive: he)']])
    assert.equal((await read('[حَبّ]')).length, 1)
})
test('Arabic: without them the likelier one comes first, and the other one is there too', async () => {
    assert.deepEqual((await read('[الحب]')).map(x => x.entry.w), ['حُبّ', 'حَبّ'])
    assert.ok((await read('[كتب]')).map(x => x.entry.w).includes('كَتَبَ') && (await read('[كتب]')).map(x => x.entry.w).includes('كِتَاب'))
})
test('Arabic: little words in front, one or several', () => all(says, [
    ['[والكتاب]', 'وَ + الْ + كِتَاب'], ['[وبالكتاب]', 'وَ + بِ + الْ + كِتَاب'], ['[للكتاب]', 'لِ + الْ + كِتَاب'], ['[لليل]', 'لِ + الْ + لَيْل'], ['[كالكتاب]', 'كَ + الْ + كِتَاب'], ['[فقال]', 'فَ + قَالَ (past tense: he)'], ['[سيكتب]', 'سَ + كَتَبَ (present tense: he)']]))
test('Arabic: only what leaves a word is taken off', () => all(says, [
    ['[ولد]', 'وَلَد'], ['[في]', 'فِي'], ['[كبير]', 'كَبِير'], ['[فبانت]', 'فَ + بَانَ (past tense: she)'], ['[وبيدبا]', null], ['[شتربة]', null]]))
test('Arabic: pronouns behind, and what the word before them looks like then', () => all(says, [
    ['[كتابه]', 'كِتَاب + ـه'], ['[مدرستهم]', 'مَدْرَسَة + ـهم'], ['[وكتبها]', 'وَ + كَتَبَ (past tense: he) + ـها'], ['[رآه]', 'رَأَى (past tense: he) + ـه'], ['[منه]', 'مِنْ + ـه']]))
test('Arabic: broken plurals, feminine, and the forms of the verbs', () => all(says, [
    ['[الأولاد]', 'الْ + وَلَد (plural)'], ['[المدارس]', 'الْ + مَدْرَسَة (plural)'], ['مدينة [كبيرة]', 'كَبِير (feminine)'], ['[أكبر] من', 'كَبِير (comparative)'], ['[قلت]', 'قَالَ (past tense: I)'], ['لم [يقل]', 'قَالَ (jussive: he)'], ['[قالوا]', 'قَالَ (past tense: they)'], ['[يستعمل]', 'اِسْتَعْمَلَ (present tense: he)'], ['[المكتوب]', 'الْ + كَتَبَ (passive participle)'], ['[يكتبون]', 'كَتَبَ (present tense: they)'], ['[طفلة]', 'طِفْل (feminine)']]))
test('Arabic: the sentence helps', () => all(says, [['[من] البيت', 'مِنْ'], ['[من] يكتبون', 'مَنْ'], ['لم [يكتب]', 'كَتَبَ (present tense: he)']]))
test('Arabic: what stands in an entry', async () => {
    const [{ entry }] = await read('[كتاب]')
    assert.deepEqual([entry.r, entry.g, entry.i, entry.s, entry.f], ['ك ت ب', 'm.', 'kitāb', [{ t: 'book', x: [['هٰذَا كِتَابٌ', 'This is a book.']] }], [['plural', 'كُتُب']]])
    assert.equal(kitab.page('مَدْرَسَة'), 'مدرسة')
    assert.equal(kitab.page('هٰذَا'), 'هذا')
})

const sentences = await make([
    kalima('عَلِمَ', 'verb', ['to know'], [], { meant: ['know', 'know', 'know', 'know'], tags: ['form-i'] }), kalima('عِلْم', 'noun', ['science'], [], { meant: ['science', 'science', 'science'] }),
    kalima('ذَكَرَ', 'verb', ['to mention'], [], { meant: ['mention', 'mention', 'mention'], tags: ['form-i'] }), kalima('ذَكَر', 'noun', ['male'], [], { meant: ['male', 'male'] }), kalima('ذِكْر', 'noun', ['remembrance'], [], { meant: ['remembrance', 'remembrance', 'remembrance'] }),
    kalima('شَاءَ', 'verb', ['to want'], [], { meant: ['want', 'want'], tags: ['form-i'] }), kalima('شَاء', 'noun', ['sheep'], [], { meant: ['sheep', 'sheep'] }),
    kalima('مَاتَ', 'verb', ['to die'], [['مَاتَتْ', 'past', ...she]], { meant: ['die', 'die'], tags: ['form-i'] }), kalima('سَمِعَ', 'verb', ['to hear'], [], { meant: ['hear', 'hear'], tags: ['form-i'] }),
    kalima('لَيْسَ', 'verb', ['not to be'], [], { meant: ['not'] }), kalima('تَعَالَ', 'verb', ['come (here)!'], [], { meant: ['come'] }), kalima('حَمِدَ', 'verb', ['(transitive) to praise'], [], { meant: ['praise'] }),
    kalima('مَا', 'pron', ['what?'], [['مَال', 'obsolete']], { meant: ['what'] }), kalima('مَال', 'noun', ['money'], [], { meant: ['money', 'money', 'money', 'money'] }),
].flat(), ar)
const first = async sentence => { const x = (await find(sentences, kitab, ...parted(sentence))).list[0]; return x && { w: x.entry.w, relation: x.relation, itself: x.itself, parts: x.parts?.map(p => p[0]) } }
test('Arabic: a noun and no verb after "that" and "no", if the next word has the article', async () => {
    const word = async sentence => (await first(sentence)).w
    await all(word, [['إن [علم] الطب نافع', 'عِلْم'], ['وأن [علم] الطب نافع', 'عِلْم'], ['ثم [علم] الملك بذلك', 'عَلِمَ'], ['[علم] الملك بذلك', 'عَلِمَ'], ['إن [علم] بذلك', 'عَلِمَ'],
        ['لا [علم] له', 'عِلْم'], ['ولا [ذكر] له', 'ذِكْر'], ['قد [ذكر] الملك', 'ذَكَرَ'], ['إن [شاء] الله', 'شَاءَ'], ['كثير ال[مال]', 'مَال'], ['من [مال] كثير', 'مَال']])
})
test('Arabic: the base form of a verb is a past tense, and says so', async () => {
    assert.deepEqual(await first('[مات] الأسد'), { w: 'مَاتَ', relation: 'past tense: he', itself: true, parts: undefined })
    assert.deepEqual(await first('[فسمع] الأسد'), { w: 'سَمِعَ', relation: 'past tense: he', itself: true, parts: ['فَ'] })
    assert.deepEqual(await first('ثم [سمعه] الأسد'), { w: 'سَمِعَ', relation: 'past tense: he', itself: true, parts: ['ـه'] })
    assert.deepEqual(await first('[ماتت] الأم'), { w: 'مَاتَ', relation: 'past tense: she', itself: undefined, parts: undefined })
    assert.equal((await first('[حمد] الناس')).relation, 'past tense: he')
    for (const w of ['ليس', 'تعال', 'علما', 'مال']) assert.notEqual((await first(`[${w}]`))?.relation, 'past tense: he', w)
})
const things = await make([
    kalima('عَلِيم', 'adj', ['having great knowledge'], [['عُلَمَاء', 'plural']], { meant: ['knowing', 'knowing', 'knowing', 'knowing'] }), kalima('عَالِم', 'noun', ['scholar'], [['عُلَمَاء', 'plural']], { meant: ['scholar', 'scholar', 'scholar'], tags: ['masculine'] }),
    kalima('مُعَاوِن', 'noun', ['helper'], [['مُعَاوِنَة', 'feminine']], { meant: ['helper', 'helper'], tags: ['masculine'] }), kalima('عَاوَنَ', 'verb', ['to help'], [['مُعَاوَنَة', 'noun-from-verb']], { meant: ['help'], tags: ['form-iii'] }),
    kalima('مُحِبّ', 'noun', ['lover'], [['مُحِبَّة', 'feminine']], { meant: ['lover', 'lover'], tags: ['masculine'] }), kalima('مَحَبَّة', 'noun', ['love'], [], { meant: ['love'], tags: ['feminine'] }),
    kalima('أَنْزَلَ', 'verb', ['to make go down'], [['مُنْزَلَة', 'participle', 'passive', 'feminine', 'table']], { meant: ['go', 'go', 'go'], tags: ['form-iv'] }), kalima('مَنْزِلَة', 'noun', ['rank'], [], { meant: ['rank'], tags: ['feminine'] }),
    kalima('آخِر', 'adj', ['last'], [['آخِرَة', 'feminine']], { meant: ['last', 'last', 'last'] }), kalima('آخِرَة', 'noun', ['hereafter'], [], { meant: ['hereafter', 'hereafter'], tags: ['feminine'] }),
    kalima('فِيل', 'noun', ['elephant'], [['فِيلَة', 'feminine'], ['فِيَلَة', 'plural']], { meant: ['elephant', 'elephant'], tags: ['masculine'] }), kalima('فِيلَة', 'noun', ['female equivalent of فِيل (fīl)'], [], { tags: ['feminine'] }),
    kalima('سَاعَة', 'noun', ['hour'], [], { meant: ['hour'], tags: ['feminine'] }), kalima('فِي', 'prep', ['in'], [], { meant: ['in'] }),
].flat(), ar)
test('Arabic: a word in ة is a thing before it is a woman, and the learned are scholars', async () => {
    const word = async sentence => { const x = (await find(things, kitab, ...parted(sentence))).list[0]; return `${x.entry.w} ${x.relation ?? ''}`.trim() }
    await all(word, [['قالت [العلماء]', 'عَالِم plural'], ['ومن [علمائهم]', 'عَالِم plural'], ['محتاج إلى [معاونتهم]', 'عَاوَنَ verbal noun'], ['موكب [المحبة]', 'مَحَبَّة'], ['قدر [منزلته]', 'مَنْزِلَة'], ['في [الآخرة]', 'آخِرَة'], ['الدنيا [والآخرة]', 'آخِرَة'],
        ['الساعة [الآخرة]', 'آخِر feminine'], ['كثير من [الفيلة]', 'فِيل plural']])
    // the other one is still there, for whoever means it
    assert.ok((await find(things, kitab, 'العلماء', { before: 'قالت ', after: '' })).list.some(x => x.entry.w === 'عَلِيم'))
})
test('Arabic says that it is explained in English, the others say nothing', () => {
    assert.equal(titleOf('ar'), 'Arabic (explained in English)')
    for (const code of ['de', 'en', 'fr', 'es', 'it']) assert.equal(titleOf(code), nameOf(code))
})

const money = await make([
    kalima('مَالَ', 'verb', ['to bend, bend down'], [['يَمِيلُ', 'non-past']], { meant: ['bend', 'bend', 'bend'], tags: ['form-i'] }), kalima('مَال', 'noun', ['property, possessions'], [], { meant: ['property', 'property', 'property', 'property', 'money', 'money'], tags: ['masculine'] }),
    kalima('مَا', 'pron', ['what?'], [], { meant: ['what', 'what', 'what', 'what', 'what', 'what'] }), kalima('مَال', 'pron', [{ glosses: ['obsolete spelling of مَا (mā)'], tags: ['alt-of', 'obsolete'], alt_of: [{ word: 'مَا (mā' }] }]),
    kalima('أَمْوَال', 'noun', [{ glosses: ['plural of مَال (māl)'], tags: ['form-of', 'plural'], form_of: [{ word: 'مَال (māl' }] }]), kalima('كَمَال', 'noun', ['perfection'], [], { meant: ['perfection'] }), kalima('مَالِك', 'noun', ['owner'], [], { meant: ['owner'] }), kalima('قَدْ', 'particle', ['already'], [], { meant: ['already'] }),
].flat(), ar)
test('Arabic: very common words come before rare readings of the same letters, where the sentence lets them', async () => {
    const few = await make([
        kalima('فَهِمَ', 'verb', ['to understand'], [['فَهِمَ', 'past', ...he]], { meant: ['understand'], tags: ['form-i'] }), kalima('هُمْ', 'pron', ['they'], [], { meant: ['they', 'they', 'they', 'they'] }),
        kalima('حَدَثَ', 'verb', ['to happen'], [['حَدَثَ', 'past', ...he]], { meant: ['happen'], tags: ['form-i'] }), kalima('حَدَث', 'noun', ['event'], [], { meant: ['event', 'event'] }),
        kalima('أَحَد', 'noun', ['a person'], [], { meant: ['one'] }), kalima('أَحَد', 'noun', ['Sunday'], [], { meant: ['Sunday', 'Sunday', 'Sunday'] }), kalima('نَاس', 'noun', ['people'], [], { meant: ['people'] }),
    ].flat(), ar)
    const card = async s => { const { entry } = (await find(few, kitab, ...parted(s))).list[0]; return entry.w + ' ' + entry.s[0].t }
    await all(card, [['لو [فهم] الناس', 'فَهِمَ to understand'], ['[فهم] في البيت', 'هُمْ they'], ['ماذا [حدث] هنا', 'حَدَثَ to happen'], ['هذا [الحدث] كبير', 'حَدَث event'], ['لم أر [أحد]', 'أَحَد a person']])
})
test('Arabic: مال is money, unless the sentence says that somebody bent', async () => {
    const first = async sentence => { const [x] = (await find(money, kitab, ...parted(sentence))).list; return x.entry.w + (x.parts ?? []).filter(p => p[0][0] === 'ـ').map(p => p[0]).join('') }
    await all(first, [['وإنما [مال] العاقل عقله', 'مَال'], ['أنفق [ماله] على قوم', 'مَالـه'], ['بنفسه [وماله]، فلم', 'مَالـه'], ['سرقت [ماله]', 'مَالـه'], ['الملك [بمال] كثير', 'مَال'], ['وصرفوا [أموالهم] في', 'مَالـهم'], ['خير [مالك] ما نفعك', 'مَالـك'],
        ['قد [مال] إلى الأفول', 'مَالَ'], ['ثم [مال] على جانبه', 'مَالَ'], ['يا [مالك] الحزين', 'مَالِك'], ['علو الهمة، [وكمال] العقل', 'كَمَال']])
    const list = (await find(money, kitab, ...parted('سرقت [ماله]'))).list; assert.ok(list.slice(1).some(x => x.entry.w === 'مَا')) // the old "what for" is there, but never first
})

/* -------------------------------- Spanish -------------------------------- */

const palabra = (word, pos, pos_title, known, glosses, forms = [], more = {}) => ({ word, pos, pos_title, lang_code: 'es', translations: Array(known).fill({}), senses: glosses.map(g => ({ glosses: [g] })), forms: forms.map(([form, ...tags]) => ({ form, tags })), ...more })
const nth = (n, number, ...t) => [`${n}-person`, number, ...t]
const verbo = (w, known, forms) => palabra(w, 'verb', 'Verbo transitivo', known, ['hacer algo: ' + w], forms)
const spanish = await make([
    verbo('decir', 80, [['diciendo', 'gerund'], ['dicho', 'participle'], ['dice', ...nth('third', 'singular', 'indicative', 'present')], ['dijo', ...nth('third', 'singular', 'indicative', 'present', 'perfect')], ['dijese', ...nth('third', 'singular', 'subjunctive', 'past', 'imperfect')], ['di', ...nth('second', 'singular', 'imperative', 'present')]]),
    verbo('dar', 80, [['dando', 'gerund'], ['dado', 'participle'], ['da', ...nth('third', 'singular', 'indicative', 'present')], ['da', ...nth('second', 'singular', 'imperative', 'present')]]), verbo('escribir', 60, [['escribe', ...nth('third', 'singular', 'indicative', 'present')], ['escribió', ...nth('third', 'singular', 'indicative', 'present', 'perfect')]]),
    palabra('ir', 'verb', 'Verbo intransitivo', 70, ['moverse'], [['vamos', ...nth('first', 'plural', 'imperative', 'present')], ['fuese', ...nth('third', 'singular', 'subjunctive', 'past', 'imperfect')], ['anda', ...nth('second', 'singular', 'imperative', 'present')]]), palabra('ser', 'verb', 'Verbo intransitivo', 90, ['existir'], [['fuese', ...nth('third', 'singular', 'subjunctive', 'past', 'imperfect')]]),
    palabra('andar', 'verb', 'Verbo intransitivo', 60, ['caminar'], [['anda', ...nth('third', 'singular', 'indicative', 'present')], ['andaba', ...nth('third', 'singular', 'indicative', 'past', 'imperfect')]]), verbo('casar', 40, [['casa', ...nth('third', 'singular', 'indicative', 'present')]]),
    verbo('pegar', 40, [['pegando', 'gerund']]), palabra('pegarla', 'verb', 'Verbo enclítico', 1, ['hacerse famoso'], [['pegándola', 'gerund']]),
    palabra('casa', 'noun', 'Sustantivo femenino', 90, ['donde se vive'], [['casas', 'plural']]), palabra('hombre', 'noun', 'Sustantivo masculino', 90, ['persona'], [['hombres', 'plural']]), palabra('luz', 'noun', 'Sustantivo femenino', 80, ['lo que alumbra'], [['luces', 'plural']]), palabra('bueno', 'adj', 'Adjetivo', 80, ['que no es malo'], [['buena', 'feminine', 'singular'], ['mejor', 'comparative']]), palabra('rápido', 'adj', 'Adjetivo', 60, ['que corre'], [['rápida', 'feminine', 'singular']]),
    palabra('tan', 'adv', 'Adverbio de cantidad', 5, ['Apócope de tanto.']), palabra('tanto', 'adv', 'Adverbio de cantidad', 40, ['mucho']), palabra('quién', 'pron', 'Pronombre interrogativo', 30, ['qué persona']), palabra('oscuro', 'adj', 'Adjetivo', 50, ['sin luz']), { word: 'obscuro', pos: 'adj', pos_title: 'Adjetivo', lang_code: 'es', forms: [{ form: 'obscura', tags: ['feminine', 'singular'] }], senses: [{ glosses: ['Variante de oscuro.'] }] },
    palabra('ellos', 'pron', 'Pronombre personal', 30, ['aquellas personas']), palabra('Sevilla', 'name', 'Sustantivo propio', 30, ['Ciudad de España, muy grande y conocida']), palabra('Gómez', 'name', 'Sustantivo propio', 0, ['Apellido.']),
    { ...palabra('Haus', 'noun', 'Sustantivo', 9, ['casa']), lang_code: 'de' },
], es), dice = async sentence => { const x = (await find(spanish, languages.es, ...parted(sentence))).list[0]; return x ? x.entry.w + (x.relation ? ` (${languages.es.brief(x.relation)})` : '') : null }
const base = async sentence => (await find(spanish, languages.es, ...parted(sentence))).list[0]?.entry.w ?? null

test('Spanish: pronouns behind a verb, and the accent that moves', () => all(base, [
    ['[dímelo]', 'decir'], ['[dándoselo]', 'dar'], ['[vámonos]', 'ir'], ['[decirle]', 'decir'], ['[díjole] que', 'decir'], ['[escribirlo]', 'escribir'], ['[diciéndome]', 'decir'], ['[pegarla]', 'pegar'], ['[pegándola]', 'pegar'], ['[Decíame]', null]]))
test('Spanish: old forms and spellings', () => all(base, [
    ['como si [fuese]', 'ser'], ['[decillo]', 'decir'], ['noche [obscura]', 'oscuro'], ['uno [dellos]', 'ellos']]))
test('Spanish: the tenses, plural and feminine', () => all(dice, [
    ['Ella [dijo] algo.', 'decir (pretérito perfecto simple)'], ['Él [andaba] solo.', 'andar (pretérito imperfecto)'], ['las [casas]', 'casa (plural)'], ['las [luces]', 'luz (plural)'], ['muy [buena]', 'bueno (femenino)']]))
test('Spanish: "anda" is from andar, and a house is no wedding', () => all(base, [['Él [anda] despacio.', 'andar'], ['la [casa] grande', 'casa'], ['Se [casa] mañana.', 'casar']]))
test('Spanish: signs in front, words made of others, names', () => all(base, [
    ['[¡Hombre]!', 'hombre'], ['[¿Quién] es?', 'quién'], ['[rápidamente]', 'rápido'], ['la [casita]', 'casa'], ['vivía en [Sevilla]', 'Sevilla'], ['don [Gómez]', null], ['[Haus]', null], ['[XIV]', null], ['[Paparrigópulos]', null]]))
test('Spanish: the headings and the grammar are Spanish', () => {
    assert.deepEqual([languages.es.words.synonyms, languages.es.words.origin, languages.es.name], ['Sinónimos', 'Etimología', 'Español'])
    assert.equal(languages.es.brief('1.ª y 3.ª personas del singular del pretérito imperfecto de subjuntivo').includes('persona'), false)
})

// pages that only name another word, and pages without a meaning, which the English Wiktionary has: its lines come after the others
const page = (word, pos, title, known, ...glosses) => palabra(word, pos, title, known, glosses)
const pages = [
    verbo('decir', 80, [['diciendo', 'gerund']]), page('dime', 'verb', 'Forma verbal con enclítico', 0, 'Di (imperativo de decir), con el enclítico me.'), page('decirte', 'verb', 'Forma verbal', 0, 'Decir, con el enclítico te (pronombre).'), page('decime', 'verb', 'Forma verbal', 0, 'Di (imperativo de decir), con los pronombres me y lo enclíticos.'),
    verbo('mover', 60, []), page('moverse', 'verb', 'Verbo pronominal', 3, 'Mover (uso pronominal de ...)'), page('moviéndose', 'verb', 'Forma verbal', 0, 'Gerundio de mover, con el pronombre «se» enclítico.'), page('movido', 'verb', 'Forma verbal', 0, 'Participio de mover o de moverse.'),
    verbo('mueve', 1, []), page('casa', 'noun', 'Sustantivo femenino', 90, 'donde se vive'), page('casita', 'noun', 'Sustantivo femenino', 2, 'Diminutivo de casa.'), page('ventana', 'noun', 'Sustantivo femenino', 60, 'por donde entra la luz'), page('ventanilla', 'noun', 'Sustantivo femenino', 9, 'Diminutivo de ventana.', 'donde se compran billetes'),
    page('fosquito', 'adj', 'Adjetivo', 1, 'Diminutivo de fosco.'), page('Francisco', 'name', 'Sustantivo propio', 20, 'Nombre de pila de varón'), page('Paco', 'name', 'Sustantivo propio', 1, 'Hipocorístico de Francisco.'), page('andamio', 'noun', 'Sustantivo masculino', 5, 'Acción o efecto de andar.'),
    { ...page('sonreír', 'verb', 'Verbo intransitivo', 9), senses: [{}], forms: [{ form: 'sonriendo', tags: ['gerund'] }, { form: 'sonreía', tags: nth('third', 'singular', 'indicative', 'past', 'imperfect') }] }, { ...page('marcir', 'verb', 'Verbo transitivo', 9), senses: [{}] },
]
const english = [
    { word: 'sonreír', pos: 'verb', lang_code: 'es', senses: [{ glosses: ['to smile'], raw_glosses: ['(intransitive) to smile'], examples: [{ text: 'Me sonríe.', english: 'He smiles at me.' }, { text: 'Old words', english: 'Words', ref: '1800', type: 'quotation' }] }] },
    { word: 'sonreír', pos: 'noun', lang_code: 'es', senses: [{ glosses: ['another kind of word'] }] }, { word: 'casa', pos: 'noun', lang_code: 'es', senses: [{ glosses: ['house'] }] }, { word: 'marcir', pos: 'verb', lang_code: 'pt', senses: [{ glosses: ['to wither'] }] },
    { word: 'diosa', pos: 'noun', lang_code: 'es', head_templates: [{ expansion: 'diosa f (plural diosas)' }], sounds: [{ ipa: '/ˈdjosa/' }, { ipa: '[ˈd̪jo.sa]' }], forms: [{ form: 'diosas', tags: ['plural'] }, { form: 'dios', tags: ['masculine'] }], senses: [{ glosses: ['goddess'], tags: ['feminine'] }] },
    { word: 'diosa', pos: 'noun', lang_code: 'es', head_templates: [{ expansion: 'diosa f' }], senses: [{ glosses: ['another thing'] }] }, { word: 'diosas', pos: 'noun', lang_code: 'es', senses: [{ glosses: ['plural of diosa'], form_of: [{ word: 'diosa' }] }] },
    { word: 'trofear', pos: 'verb', lang_code: 'es', senses: [{ glosses: ['to win'] }], forms: [{ form: 'trofeé', tags: ['indicative', 'first-person', 'singular', 'preterite'], source: 'conjugation' }, { form: 'casa', tags: ['indicative', 'third-person', 'singular', 'present'], source: 'conjugation' }] },
    // found so far as something else: by its own rules ("dellos"), as a verb with its pronoun, by a wrong guess, as a name
    { word: 'casitas', pos: 'noun', lang_code: 'es', senses: [{ glosses: ['toys'] }] }, { word: 'moverla', pos: 'noun', lang_code: 'es', senses: [{ glosses: ['a bird'] }] }, { word: 'muevete', pos: 'noun', lang_code: 'es', senses: [{ glosses: ['a desk'] }] },
    { word: 'francisco', pos: 'adj', lang_code: 'es', senses: [{ glosses: ['of an order'] }] }, { word: 'Lima', pos: 'name', lang_code: 'es', senses: [{ glosses: ['a city'] }] }, { word: 'mesa redonda', pos: 'noun', lang_code: 'es', senses: [{ glosses: ['a talk'] }] }]
const { bytes: twoSources } = await build(pages, es, { date: '2026-10-30', more: english }), both = await open(async (from, n) => twoSources.slice(from, from + n))
const cards = async word => (await find(both, languages.es, word)).list.map(x => x.entry.w + (x.relation !== undefined ? ` (${languages.es.brief(x.relation)})` : ''))
test('Spanish: a page that only names another word leads to it', async () => {
    for (const [word, ...list] of [['dime', 'decir (imperativo con «me»)'], ['dímelo', 'decir (imperativo con «me»)'], ['decirte', 'decir (infinitivo con «te»)'], ['decime', 'decir (imperativo con «me» y «lo»)'], ['moverse', 'mover (uso pronominal)'], ['moviéndose', 'mover (gerundio con «se»)'], ['movido', 'mover (participio)'],
        ['casita', 'casa (diminutivo)'], ['ventanilla', 'ventanilla', 'ventana (diminutivo)'], ['Paco', 'Paco', 'Francisco (hipocorístico)'], ['fosquito', 'fosquito'], ['andamio', 'andamio']]) assert.deepEqual(await cards(word), list, word)
})
test('Spanish: a page without a meaning is explained in English, and says so; no other word is', async () => {
    const [{ entry }] = (await find(both, languages.es, 'sonreír')).list
    assert.deepEqual([entry.p, entry.e, entry.s], ['Verbo intransitivo', 'en', [{ t: 'to smile', l: ['intransitive'], x: [['Me sonríe.', 'He smiles at me.']] }]])
    assert.deepEqual(both.meta.other, { en: { source: 'Wiktionary', site: 'https://en.wiktionary.org/', part: 'Spanish' } })
    assert.deepEqual([await cards('sonriendo'), await cards('sonreía')], [['sonreír (gerundio)'], ['sonreír (pretérito imperfecto)']])
    const [{ entry: casa }] = (await find(both, languages.es, 'casa')).list; assert.deepEqual([casa.e, casa.s[0].t], [undefined, 'donde se vive'])
    assert.deepEqual(await cards('marcir'), [])
    assert.equal(spanish.meta.other, undefined)
})
test('Spanish: a word only the English Wiktionary has is there, and changes no other', async () => {
    const [{ entry }, ...rest] = (await find(both, languages.es, 'diosa')).list
    assert.deepEqual([rest, entry.p, entry.i, entry.e, entry.a, entry.s.map(m => m.t)], [[], 'Sustantivo femenino', '[ˈd̪jo.sa]', 'en', 1, ['goddess', 'another thing']])
    assert.deepEqual([await cards('diosas'), await cards('trofeé')], [['diosa (plural)'], ['trofear (pretérito perfecto simple)']])
    // what was found before stays: a word, a form, a diminutive, a verb with its pronoun; no names, nothing in two words
    assert.deepEqual([await cards('casa'), await cards('casitas'), await cards('moverla'), await cards('Lima'), await cards('mesa redonda')], [['casa'], ['casa (diminutivo)'], ['mover'], [], []])
    assert.deepEqual([await cards('muevete'), await cards('francisco')], [['muevete'], ['francisco', 'Francisco']]) // but not a guess
    assert.deepEqual(await cards('Francisco'), ['Francisco'])
    const [{ entry: casa }] = (await find(both, languages.es, 'casa')).list; assert.equal(casa.a, undefined)
})

/* ---------------------------- all of them ---------------------------- */

test('a meaning that ends with a colon is only half of one', () => {
    for (const code of ['de', 'en', 'fr', 'es', 'ar']) assert.deepEqual([languages[code].half('To move, in one of these ways:'), languages[code].half('To move.')], [true, false])
})
test('a card has no half meaning and none of video games, computers, the internet or slang, unless there is nothing else', () => {
    const card = (code, ...s) => forCard(languages[code], { s: s.map(([t, ...l]) => l.length ? { t, l } : { t }) }).map(m => m.t)
    assert.deepEqual(card('ar', ['king'], ['a boss', 'video games'], ['owner']), ['king', 'owner'])
    assert.deepEqual(card('de', ['in zeitlichem Sinne:'], ['weist auf die Fortdauer hin'], ['Zeichen', 'Informatik'], ['Kosewort', 'umgangssprachlich']), ['weist auf die Fortdauer hin', 'Kosewort'])
    assert.deepEqual(card('fr', ['Maison où on dort.', 'commerce'], ['Prison.', 'argot', 'Prison']), ['Maison où on dort.'])
    assert.deepEqual(card('es', ['Roedor'], ['Dispositivo', 'España', 'informática'], ['Ladrón', 'jergal']), ['Roedor'])
    assert.deepEqual(card('en', ['A device.', 'computing'], ['A thief.', 'criminal slang']), ['A device.', 'A thief.'])
    assert.deepEqual(card('en', ['To rain.', 'with dummy it'], ['A theory.', 'information theory'], ['A child.', 'informal'], ['Of cards.', 'card games'], ['Computers.', 'IT']), ['To rain.', 'A theory.', 'A child.', 'Of cards.'])
    assert.deepEqual(card('en', ['In one of these ways:']), ['In one of these ways:'])
})
test('French: no scraps of labels in front of a meaning', async () => {
    const d = await make([{ word: 'tôt', pos: 'adv', pos_title: 'Adverbe', lang_code: 'fr', translations: [], senses: [{ glosses: ['ou Peu de temps après.'] }, { glosses: [',,, De bonne heure.'] }, { glosses: ['Ou bien, sinon.'] }] }], fr)
    assert.deepEqual((await find(d, languages.fr, 'tôt')).list[0].entry.s.map(m => m.t), ['Peu de temps après.', 'De bonne heure.', 'Ou bien, sinon.'])
})
test('English has only what is English in its Wiktionary, though Arabic comes out of the same file', async () => {
    const d = await make([...kalima('كِتَاب', 'noun', ['book'], [], { meant: ['book'] })], en)
    assert.equal((await find(d, languages.en, 'book')).list.length, 1)
    assert.equal((await d.word('كتاب')).length, 0)
})
