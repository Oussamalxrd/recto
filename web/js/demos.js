// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// What "Show Me" shows, step by step. demo.js has the parts it is drawn with and plays it. For a new one: write it here, and give its
// row in news.js show: '<its name>'. Nothing else.
//
//   title   over the demonstration
//   scene   what is there at the start; it gets the stage of demo.js and says what stands on it
//   parts   what comes and goes, by name, made with the stage as well; start: those that are there from the beginning
//   steps   say: one short line; do: what happens with it; then: what goes away again before the next step
//   note    a line that comes at the end, or nothing; it may take its time
//
// What can happen, with a place on the stage (a data-at, or the words of a row or a button):
//   ['hold', at]  ['tap', at]  ['pull', from, to] down from the top, in px  ['away'] the finger leaves  ['show', part]  ['hide', part]
//   ['write', at, text] at the end of a row
//
// Six to eight seconds altogether. Every step must also be clear as a picture that stands still.
import { passageMenu } from './passagemenu.js'
import { codeOf } from './dictionary/languages.js'
import { lettersOf } from './direction.js'

/**
 * A story of our own in every language there is a dictionary for, and what Recto's dictionary finds for the marked word: a meaning
 * out of Wiktionary (CC BY-SA 4.0: licenses.txt), shortened as in the dictionaries.
 */
export const STORIES = {
    en: { source: 'Wiktionary',
        title: 'The Letter', before: 'The last boat had gone. Only one lantern still burned on the ', word: 'quay', after: ', and Nora walked towards it with the letter in her hand.',
        more: ['The sea was quiet. She had come a long way for this evening, and now that she was here, she no longer hurried.',
            '“You are late,” said the old man beside the lantern. “But so is the tide.”',
            'She laughed, and sat down on the cold stone next to him. For a while neither of them said a word.',
            'Then she gave him the letter. He held it to the light and read it slowly, from the first line to the last.',
            '“So he is coming home,” he said at last, and folded the paper as carefully as if it were made of glass.',
            '“With the first boat,” said Nora. Far out on the water, someone had lit a second lantern.'],
        found: [{ entry: { w: 'quay', p: 'noun', i: '/kiː/', s: [{ t: 'A stone or concrete structure on navigable water used for loading and unloading vessels; a wharf.', l: ['nautical'] }] } }],
    },
    ar: { source: 'Wiktionary',
        title: 'الرسالة', before: 'غادر آخر قارب الميناء قبل الغروب. أضاءت ', word: 'المنارة', after: ' الماء، ومشت ليلى نحوها ببطء والرسالة في يدها.',
        more: ['كان البحر هادئًا. لقد جاءت من مكان بعيد من أجل هذا المساء، وحين وصلت لم تعد مستعجلة.',
            'قال الشيخ الجالس عند الباب: «تأخرتِ يا ابنتي، لكنّ المدّ لم يأتِ بعد».',
            'ضحكت وجلست إلى جانبه على الحجر البارد، وبقيا صامتين قليلًا.',
            'ثم أعطته الرسالة، فقرأها على ضوء المنارة ببطء من السطر الأول إلى السطر الأخير.',
            'قال أخيرًا: «إذن سيعود إلى البيت»، وطوى الورقة بعناية كأنها من زجاج.',
            'قالت ليلى: «مع أول قارب». وبعيدًا فوق الماء أضاء أحدهم مصباحًا ثانيًا.'],
        found: [{ entry: { w: 'مَنَارَة', p: 'noun', i: 'manāra', g: 'f.', r: 'ن و ر', s: [{ t: 'lighthouse' }, { t: 'beacon' }] }, parts: [['الْ', 'the']] },
            { entry: { w: 'أَنَارَ', p: 'verb', i: 'ʔanāra', g: 'form IV', s: [{ t: 'to light, to illuminate' }] }, relation: 'passive participle', parts: [['الْ', 'the']] }],
    },
    fr: { source: 'Wiktionnaire',
        title: 'La Lettre', before: 'Le dernier bateau était parti. Une seule lanterne brûlait encore sur le ', word: 'quai', after: ', et Nora s’en approcha, la lettre à la main.',
        more: ['La mer était calme. Elle était venue de loin pour cette soirée et, maintenant qu’elle était là, elle n’était plus pressée.',
            '« Vous êtes en retard, dit le vieil homme près de la lanterne. Mais la marée aussi. »',
            'Elle rit et s’assit à côté de lui sur la pierre froide. Pendant un moment, ils ne dirent rien.',
            'Puis elle lui donna la lettre. Il l’approcha de la lumière et la lut lentement, de la première ligne à la dernière.',
            '« Alors il rentre à la maison », dit-il enfin, et il replia la feuille avec autant de soin que si elle avait été de verre.',
            '« Par le premier bateau », dit Nora. Au loin, sur l’eau, quelqu’un avait allumé une seconde lanterne.'],
        found: [{ entry: { w: 'quai', p: 'Nom commun', i: '/kɛ/', g: 'masculin', s: [{ t: 'Rivage d’un port de mer, qui sert pour le chargement et le déchargement des marchandises.', l: ['marine'] }] } }],
    },
    de: { source: 'Wiktionary',
        title: 'Der Brief', before: 'Das letzte Boot war fort. Nur eine Laterne brannte noch am ', word: 'Ufer', after: ', und Nora ging mit dem Brief in der Hand auf sie zu.',
        more: ['Das Meer war still. Sie war für diesen Abend von weit her gekommen, und jetzt, da sie hier war, hatte sie es nicht mehr eilig.',
            '„Du kommst spät“, sagte der alte Mann neben der Laterne. „Aber die Flut auch.“',
            'Sie lachte und setzte sich neben ihn auf den kalten Stein. Eine Weile sagte keiner von beiden ein Wort.',
            'Dann gab sie ihm den Brief. Er hielt ihn ans Licht und las ihn langsam, von der ersten Zeile bis zur letzten.',
            '„Er kommt also nach Hause“, sagte er schließlich und faltete das Blatt so vorsichtig zusammen, als wäre es aus Glas.',
            '„Mit dem ersten Boot“, sagte Nora. Weit draußen auf dem Wasser hatte jemand eine zweite Laterne angezündet.'],
        found: [{ entry: { w: 'Ufer', p: 'Substantiv', i: '[ˈuːfɐ]', g: 'das', s: [{ t: 'Randbereich zwischen Gewässer und Land' }] } }],
    },
    es: { source: 'Wikcionario',
        title: 'La carta', before: 'El último barco ya se había ido. En el muelle solo seguía encendido un ', word: 'farol', after: ', y Nora caminó hacia él con la carta en la mano.',
        more: ['El mar estaba en calma. Había venido de muy lejos para aquella noche y, ahora que estaba allí, ya no tenía prisa.',
            '—Llegas tarde —dijo el viejo que estaba junto al farol—. Pero la marea también.',
            'Ella se rio y se sentó a su lado en la piedra fría. Durante un rato, ninguno de los dos dijo nada.',
            'Luego le dio la carta. Él la acercó a la luz y la leyó despacio, de la primera línea a la última.',
            '—Así que vuelve a casa —dijo al fin, y dobló la hoja con tanto cuidado como si fuera de cristal.',
            '—En el primer barco —dijo Nora. A lo lejos, sobre el agua, alguien había encendido un segundo farol.'],
        found: [{ entry: { w: 'farol', p: 'Sustantivo masculino', i: '[faˈɾol]', s: [{ t: 'Especie de caja formada de vidrios o de otra materia trasparente, en que se pone la luz, para que alumbre y no se apague con el aire.' }] } }],
    },
}
/** Which of them: that of the book opened last, going by its letters too, as many Arabic files name no language or a wrong one. English
 *  if there is none for it. Before any book was opened, the language of the phone decides. */
export const storyOf = (last, phone) => {
    const code = codeOf(last ? last.lang : phone)
    if (last && lettersOf(last) === 'arabic' && (!code || code in STORIES)) return 'ar'
    return code in STORIES ? code : 'en'
}

/** Each gets what is different from phone to phone and from reader to reader: language, whose story it is; ownBar,
 *  whether the phone's bar can be hidden here at all (topbar.js). */
export const DEMOS = {
    lookup: ({ language }) => {
        const text = STORIES[language]
        return {
            title: 'Look Up',
            scene: s => s.page(language, text),
            parts: {
                marks: s => s.marks('word'),
                menu: s => s.menu('word', passageMenu()),
                panel: s => s.lookUp(language, text),
            },
            steps: [
                { say: 'Hold a word in your book.', do: [['hold', 'word'], ['show', 'marks'], ['show', 'menu']] },
                { say: 'Tap Look Up.', do: [['tap', 'Look Up']], then: [['hide', 'menu']] },
                { say: 'See what it means, right on the page.', do: [['show', 'panel'], ['away']] },
            ],
            note: s => s.missing(language),
        }
    },
    clock: ({ ownBar }) => ownBar ? {
        title: 'The Top Bar',
        scene: s => s.settings('Top Bar', 'phone'),
        parts: {
            phone: s => s.phoneBar(),
            menu: s => s.pick('Top Bar', 'phone'),
            own: s => s.topBar('both'),
        },
        start: ['phone'],
        steps: [
            { say: 'In Account, open Settings and tap Top Bar.', do: [['tap', 'Top Bar'], ['show', 'menu']] },
            { say: 'Choose what stays at the top.', do: [['tap', 'Clock and Battery'], ['hide', 'menu'], ['away'], ['write', 'Top Bar', 'Clock and Battery'], ['hide', 'phone'], ['show', 'own']] },
            { say: 'Swipe down to see the phone’s bar.', do: [['pull', 8, 130], ['hide', 'own'], ['show', 'phone']], then: [['away'], ['hide', 'phone'], ['show', 'own']] },
        ],
    } : {
        title: 'The Clock in a Book',
        scene: s => s.settings('While Reading', 'none'),
        parts: {
            menu: s => s.pick('While Reading', 'none'),
            page: s => s.page('en', STORIES.en),
            own: s => s.marginBar('clock'),
        },
        steps: [
            { say: 'In Account, open Settings and tap While Reading.', do: [['tap', 'While Reading'], ['show', 'menu']] },
            { say: 'Choose what you want to see in a book.', do: [['tap', 'Clock']], then: [['hide', 'menu']] },
            { say: 'It stands beside the title.', do: [['away'], ['show', 'page'], ['show', 'own']] },
        ],
    },
}
