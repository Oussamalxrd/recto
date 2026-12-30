// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Finding English and French words, in sentences. As in dictionary.test.mjs the entries are made up in the shape wiktextract
// gives them, so that nothing of Wiktionary's is in the project. `known` stands for the translations: what is known in many
// languages is asked for more often.
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../tools/dictionary.mjs'
import { open } from '../tools/dictionary/file.mjs'
import { en, fr } from '../tools/dictionary/languages.mjs'
import { find } from '../web/js/dictionary/find.js'
import { languages } from '../web/js/dictionary/languages.js'

const make = async (entries, lang) => { const { bytes } = await build(entries, lang, { date: '2026-10-30' }); return open(async (from, n) => bytes.slice(from, from + n)) }
/** What the first card says for the word in brackets: "go (past tense)". A verb in two parts that is certain is that card. */
const looker = (dict, lang) => async sentence => {
    const [, before, word, after] = /^([^]*?)\[(.*?)\]([^]*)$/.exec(sentence), r = await find(dict, lang, word, { before, after }), x = r.list[0]
    return r.verb?.sure ? r.verb.entry.w : x ? x.entry.w + (x.relation ? ` (${lang.brief(x.relation)})` : '') : null
}
const all = async (look, cases) => { for (const [sentence, card] of cases) assert.equal(await look(sentence), card, sentence) }

/* -------------------------------- English -------------------------------- */

const word = (word, pos, known, glosses, forms = [], more = {}) => ({ word, pos, lang_code: 'en', translations: Array(known).fill({}), senses: glosses.map(g => ({ glosses: [g] })), forms: forms.map(([form, ...tags]) => ({ form, tags })), ...more })
const formOf = (w, pos, base, gloss, tags = []) => ({ word: w, pos, lang_code: 'en', senses: [{ glosses: [gloss + ' of ' + base], tags: ['form-of', ...tags], form_of: [{ word: base }] }] })
const verb = (w, known, he, past, done, ing) => word(w, 'verb', known, ['to do something: ' + w], [[he, 'present', 'singular', 'third-person'], [past, 'past'], [done, 'participle', 'past'], [ing, 'participle', 'present']])
const english = await make([
    verb('go', 90, 'goes', 'went', 'gone', 'going'), word('went', 'noun', 1, ['a way']), verb('give', 80, 'gives', 'gave', 'given', 'giving'), verb('give up', 20, 'gives up', 'gave up', 'given up', 'giving up'),
    verb('put', 80, 'puts', 'put', 'put', 'putting'), verb('put up', 8, 'puts up', 'put up', 'put up', 'putting up'), verb('put up with', 15, 'puts up with', 'put up with', 'put up with', 'putting up with'), verb('look', 80, 'looks', 'looked', 'looked', 'looking'), verb('look up', 12, 'looks up', 'looked up', 'looked up', 'looking up'),
    verb('come', 90, 'comes', 'came', 'come', 'coming'), verb('come in', 12, 'comes in', 'came in', 'come in', 'coming in'), verb('run', 80, 'runs', 'ran', 'run', 'running'), verb('run down', 9, 'runs down', 'ran down', 'run down', 'running down'),
    word('rose', 'noun', 90, ['a flower'], [['roses', 'plural']]), verb('rose', 1, 'roses', 'rosed', 'rosed', 'rosing'), verb('rise', 60, 'rises', 'rose', 'risen', 'rising'),
    word('dance', 'noun', 70, ['moving to music']), verb('dance', 60, 'dances', 'danced', 'danced', 'dancing'), word('bed', 'noun', 90, ['where one sleeps']), verb('bed', 3, 'beds', 'bedded', 'bedded', 'bedding'),
    word('mouse', 'noun', 90, ['a small animal'], [['mice', 'plural']]), word('good', 'adj', 90, ['not bad'], [['better', 'comparative'], ['best', 'superlative']]), word('man', 'noun', 90, ['a grown person'], [['men', 'plural']]), word('boy', 'noun', 90, ['a young man'], [['boys', 'plural']]),
    { ...word("don't", 'contraction', 9, ['Contraction of do not']), senses: [{ glosses: ['Contraction of do not'], tags: ['alt-of', 'contraction'], alt_of: [{ word: 'do', extra: 'not' }] }] }, verb('do', 90, 'does', 'did', 'done', 'doing'), word('they', 'pron', 50, ['more than one']), word('I', 'pron', 50, ['who speaks']),
    word('color', 'noun', 90, ['red or blue']), { word: 'colour', pos: 'noun', lang_code: 'en', senses: [{ glosses: ['British spelling of color.'], tags: ['alt-of'], alt_of: [{ word: 'color' }] }] }, word('honor', 'noun', 60, ['being respected']), verb('realize', 40, 'realizes', 'realized', 'realized', 'realizing'),
    word('today', 'adv', 90, ['on this day']), word('drawing room', 'noun', 20, ['a room for guests']), word('room', 'noun', 90, ['a part of a house']), word('gate', 'noun', 90, ['a door in a wall']), word('money', 'noun', 90, ['Hard cash in the form of coins.', 'riches']), word('moor', 'noun', 40, ['open land']), word('Moorgate', 'name', 0, ['a street']),
    word('Paris', 'name', 90, ['a city']), word('paris', 'noun', 0, ['a plant']), word('castle', 'noun', 90, ['a big old house']), word('Castle', 'name', 5, ['a place']), word('Frank', 'name', 60, ['one of a people']), word('frank', 'adj', 50, ['open, sincere']),
    { word: 'thou', pos: 'pron', lang_code: 'en', translations: Array(50).fill({}), forms: [{ form: 'ye', tags: ['plural'] }], senses: [{ glosses: ['Nominative singular of ye (“you”).'], tags: ['form-of', 'archaic'], form_of: [{ word: 'ye', extra: 'you' }] }] }, verb('thou', 20, 'thous', 'thoued', 'thoued', 'thouing'),
    word('art', 'noun', 90, ['what painters make']), word('be', 'verb', 90, ['to exist'], [['art', 'present', 'second-person', 'singular'], ['is', 'present', 'singular', 'third-person'], ['was', 'past'], ['been', 'participle', 'past']]),
    word('large', 'adj', 60, ['big']), word('it', 'pron', 60, ['the thing']), word('IT', 'noun', 30, ['work with computers']), verb('miss', 80, 'misses', 'missed', 'missed', 'missing'), word('Miss', 'noun', 30, ['A form of address.']), word('leaf', 'noun', 90, ['part of a tree']), { word: 'l.', pos: 'noun', lang_code: 'en', senses: [{ glosses: ['Abbreviation of leaf.'], tags: ['abbreviation', 'alt-of'], alt_of: [{ word: 'leaf' }] }] }, word('smoke', 'noun', 90, ['what a fire makes']), verb('smoke', 50, 'smokes', 'smoked', 'smoked', 'smoking'), verb('smoke up', 2, 'smokes up', 'smoked up', 'smoked up', 'smoking up'),
    { ...word('Haus', 'noun', 9, ['house']), lang_code: 'de' },
], en), said = looker(english, languages.en)

test('English: irregular forms, and a rare word of the same spelling behind them', () => all(said, [
    ['He [went] home.', 'go (past tense)'], ['Two [mice] ran.', 'mouse (plural)'], ['It is [better] so.', 'good (comparative)'], ['the [roses]', 'rose (plural)'], ['[Went] he?', 'go (past tense)']]))
test('English: the sentence says which word is meant', () => all(said, [
    ['a [rose] in the garden', 'rose'], ['He [rose] and bowed.', 'rise (past tense)'], ['They slowly [rose] again.', 'rise (past tense)'], ['She wished to [dance] with him.', 'dance'], ['They went to [bed] early.', 'bed'], ['the [art] of war', 'art'], ['Thou [art] my friend.', 'be (archaic present tense)'], ['Whither goest [thou]?', 'thou']]))
test('English: which of two entries that is', async () => {
    const kind = async s => { const [, before, w, after] = /^(.*)\[(.*)\](.*)$/.exec(s); return (await find(english, languages.en, w, { before, after })).list[0].entry.p }
    assert.deepEqual([await kind('She wished to [dance] with him.'), await kind('A [dance] began.'), await kind('They went to [bed] early.'), await kind('Whither goest [thou]?')], ['verb', 'noun', 'noun', 'pronoun'])
})
test('English: ’s, s’ and contractions', () => all(said, [
    ['the [man’s] hat', 'man'], ["the [man's] hat", 'man'], ['the [boys’] hats', 'boy (plural)'], ['the [men’s] hats', 'man (plural)'], ['I [don’t] know', "don't"], ['[They’d] gone', 'they'], ['[I’ll] go', 'I']]))
test('English: British, American and older spelling', () => all(said, [
    ['the [colour] of it', 'color (British spelling)'], ['his [honour] is lost', 'honor'], ['He [realised] it.', 'realize (past tense and past participle)'], ['He [look’d] round.', 'look (past tense and past participle)'], ['He comes [to]-day.', 'today'], ['He comes to-[day].', 'today']]))
test('English: a verb in two parts, in the same clause and only if there is one', async () => {
    await all(said, [['She [gave] it up.', 'give up'], ['She [gave] up at last.', 'give up'], ['I cannot [put] up with it.', 'put up with'], ['He [gave] the man, and looked up.', 'give (past tense)'], ['He [gave] me a hat.', 'give (past tense)'],
        ['He [ran] down the hill.', 'run (past tense)'], ['She [came] in white.', 'come (past tense)'], ['rings of [smoke] up to the roof', 'smoke']])
    assert.equal((await find(english, languages.en, 'go', { before: 'to ', after: ' up' })).verb, undefined) // no "go up" here
})
test('English: names', () => all(said, [
    ['She lived in [Paris].', 'Paris'], ['He saw the [Castle].', 'castle'], ['a [frank] word', 'frank'], ['Last night I saw [It].', 'it'], ['[Miss] Bennet came.', 'Miss'], ['[Miss] it and it is gone.', 'miss'], ['He met [Bingley].', null], ['the [moor]-gate', 'moor'], ['the drawing-[room]', 'drawing room'], ['[L]. L. stood there.', null], ['Chapter [XL]', null]]))
test('English: "in the form of coins" is a meaning, and money no other spelling of coins', async () => assert.equal((await find(english, languages.en, 'money')).list[0].entry.s.length, 2))
test('English: only the English part of its Wiktionary', async () => assert.equal(await said('[Haus]'), null))

/* -------------------------------- French -------------------------------- */

const mot = (word, pos, pos_title, known, glosses, forms = [], more = {}) => ({ word, pos, pos_title, lang_code: 'fr', translations: Array(known).fill({}), senses: glosses.map(g => ({ glosses: [g] })), forms, ...more })
const forme = (w, pos, pos_title, base, ...glosses) => ({ word: w, pos, pos_title, lang_code: 'fr', senses: glosses.map(g => ({ glosses: [g], tags: ['form-of'], form_of: [{ word: base }] })) })
const person = (w, base, ...tenses) => forme(w, 'verb', 'Forme de verbe', base, ...tenses.map(t => `Troisième personne du singulier ${t} de ${base}.`))
const french = await make([
    mot('prendre', 'verb', 'Verbe', 60, ['saisir'], [{ form: 'que je prenne', tags: ['subjunctive', 'present'] }, { form: 'qu’il prît', tags: ['subjunctive', 'imperfect'] }]), person('prit', 'prendre', 'du passé simple'),
    mot('avoir', 'verb', 'Verbe', 80, ['posséder']), person('avait', 'avoir', 'de l’imparfait de l’indicatif'), person('eût', 'avoir', 'de l’imparfait du subjonctif'), mot('aller', 'verb', 'Verbe', 90, ['se déplacer']), person('va', 'aller', 'de l’indicatif présent'), forme('fus', 'verb', 'Forme de verbe', 'aller', 'Première personne du singulier du passé simple de aller.'),
    mot('être', 'verb', 'Verbe', 80, ['exister']), forme('fus', 'verb', 'Forme de verbe', 'être', 'Première personne du singulier du passé simple de être.'), person('était', 'être', 'de l’imparfait de l’indicatif'), mot('donner', 'verb', 'Verbe', 60, ['remettre']), person('donne', 'donner', 'de l’indicatif présent'), mot('donne', 'noun', 'Nom commun', 5, ['distribution des cartes']),
    mot('suivre', 'verb', 'Verbe', 50, ['aller après']), forme('suivant', 'verb', 'Forme de verbe', 'suivre', 'Participe présent de suivre.'), mot('suivant', 'prep', 'Préposition', 20, ['selon']), mot('faire', 'verb', 'Verbe', 80, ['créer']), person('faisait', 'faire', 'de l’imparfait de l’indicatif'),
    mot('beau', 'adj', 'Adjectif', 80, ['agréable à voir'], [{ form: 'belle', tags: ['singular', 'feminine'] }, { form: 'belles', tags: ['plural', 'feminine'] }]), mot('cheval', 'noun', 'Nom commun', 80, ['grand animal'], [{ form: 'chevaux', tags: ['plural'] }], { tags: ['masculine'] }), forme('chevaux', 'noun', 'Forme de nom commun', 'cheval', 'Pluriel de cheval.'),
    mot('homme', 'noun', 'Nom commun', 90, ['être humain']), mot('abbé', 'noun', 'Nom commun', 40, ['prêtre']), mot('il', 'pron', 'Pronom personnel', 40, ['lui']), mot('elle', 'pron', 'Pronom personnel', 40, ['celle dont on parle']), mot('on', 'pron', 'Pronom personnel', 30, ['quelqu’un']), mot('avec', 'prep', 'Préposition', 60, ['en compagnie de']),
    mot('aujourd’hui', 'adv', 'Adverbe', 70, ['ce jour']), mot('hui', 'adv', 'Adverbe', 5, ['ce jour, autrefois']), mot('quelqu’un', 'pron', 'Pronom indéfini', 60, ['une personne']), mot('un', 'article', 'Article indéfini', 60, ['quelconque']), mot('peut-être', 'adv', 'Adverbe', 60, ['possible']), mot('pouvoir', 'verb', 'Verbe', 60, ['être capable']), person('peut', 'pouvoir', 'de l’indicatif présent'),
    mot('cœur', 'noun', 'Nom commun', 90, ['ce qui bat']), mot('longtemps', 'adv', 'Adverbe', 60, ['pendant un long moment']), mot('temps', 'noun', 'Nom commun', 90, ['ce qui passe']), mot('Rouen', 'name', 'Nom propre', 20, ['ville de France']), mot('rouen', 'noun', 'Nom commun', 1, ['toile']), mot('moins', 'adv', 'Adverbe', 60, ['pas autant']), mot('moins', 'noun', 'Nom commun', 9, ['signe']),
    mot('M.', 'noun', 'Nom commun', 9, ['abréviation de monsieur']), mot('pomme de terre', 'noun', 'Nom commun', 60, ['tubercule']), mot('or', 'noun', 'Nom commun', 90, ['métal jaune']), mot('or', 'conj', 'Conjonction de coordination', 30, ['mais']),
    { ...mot('Haus', 'noun', 'Nom commun', 9, ['maison']), lang_code: 'de' },
], fr), dit = looker(french, languages.fr)

test('French: l’, d’, qu’, j’, n’, s’, t’, m’, c’, jusqu’, lorsqu’, puisqu’, with either apostrophe', async () => {
    for (const a of ["'", '’']) await all(dit, [[`[l${a}homme] parlait`, 'homme'], [`[d${a}abbé] en abbé`, 'abbé'], [`[qu${a}elle] parle`, 'elle'], [`[j${a}avait]`, 'avoir (imparfait)'], [`il [n${a}avait] rien`, 'avoir (imparfait)'], [`[s${a}il] vient`, 'il'], [`il [t${a}avait] vu`, 'avoir (imparfait)'], [`il [m${a}avait] vu`, 'avoir (imparfait)'],
        [`[c${a}était] lui`, 'être (imparfait)'], [`[jusqu${a}avec] lui`, 'avec'], [`[lorsqu${a}il] vint`, 'il'], [`[puisqu${a}on] le dit`, 'on'], [`[L${a}homme] parlait`, 'homme'], [`Ils partent [aujourd${a}hui].`, 'aujourd’hui'], [`Il vit [quelqu${a}un].`, 'quelqu’un']])
})
test('French: the tenses of a novel, feminine and plural', () => all(dit, [
    ['Elle [prit] son sac.', 'prendre (passé simple)'], ['On [eût] dit', 'avoir (subjonctif imparfait)'], ['afin qu’il [prît]', 'prendre (subjonctif imparfait)'], ['pour que je [prenne]', 'prendre (subjonctif présent)'], ['de [belles] maisons', 'beau (féminin pluriel)'], ['les [chevaux]', 'cheval (pluriel)'], ['Je [fus] surpris.', 'être (passé simple)'], ['en [suivant] la route', 'suivre (participe présent)']]))
test('French: words behind a hyphen', () => all(dit, [
    ['Où [va]-t-il ?', 'aller (présent)'], ['[donne]-le-moi', 'donner (présent)'], ['la [donne] est bonne', 'donne'], ['Il viendra [peut]-être.', 'peut-être'], ['Il viendra peut-[être].', 'peut-être'], ['il y a long-[temps]', 'longtemps']]))
test('French: œ and oe, and the spelling of old books', () => all(dit, [
    ['son [cœur]', 'cœur'], ['son [coeur]', 'cœur'], ['il [avoit] dit', 'avoir (imparfait)'], ['il [étoit] là', 'être (imparfait)'], ['il [fesait] froid', 'faire (imparfait)']]))
test('French: names, titles and little words', () => all(dit, [
    ['Ils vivent à [Rouen].', 'Rouen'], ['[M]. Darzac', 'M.'], ['[R]. — Oui.', null], ['Chapitre [XIV]', null], ['Elle vit [Rouletabille].', null], ['du [moins]', 'moins'], ['[pomme de terre]', 'pomme de terre'], ['[Haus]', null]]))
test('the grammar on a card is short, and in the language of the dictionary', () => {
    for (const [long, short] of [['3ᵉ personne du singulier de l’imparfait de l’indicatif', 'imparfait'], ['1ʳᵉ et 2ᵉ personnes du singulier du passé simple', 'passé simple'], ['participe passé féminin pluriel', 'participe passé']]) assert.equal(languages.fr.brief(long), short)
    for (const [long, short] of [['third-person singular present', 'present tense'], ['past tense and past participle', 'past tense and past participle']]) assert.equal(languages.en.brief(long), short)
    assert.deepEqual([languages.fr.words.synonyms, languages.fr.words.origin, languages.en.words.synonyms, languages.en.words.origin], ['Synonymes', 'Étymologie', 'Synonyms', 'Origin'])
    assert.deepEqual(['prendre', 'avoir', 'homme', 'haïr'].map(languages.fr.ofWord), ['de prendre', 'd’avoir', 'd’homme', 'de haïr'])
})
