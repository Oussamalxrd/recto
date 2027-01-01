// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The little words of Arabic in German and French. They are a third of every page, and English doesn't translate them but describes them
// ("used to negate verbs"), so there is nothing to look up. These few lines say in the other language what the English entry says.
// word, kind: German | French. Meanings are parted by a semicolon; "=" leaves what was found. At the end are some other words that are in
// every book and only described in English ("a young male human"); there the kind goes on with a word out of that description.
const LINES = `
مِنْ prep: von, aus; einer von, etwas von; seit; als (beim Vergleich) | =
فِي prep: in, an, bei; während; über, betreffend | =
عَلَى prep: auf, über, an; gegen; trotz | =
إِلَى prep: zu, nach, in Richtung; bis | =
لِ prep: für, zu; gehört, haben („mir gehört“); um zu, wegen | =
لَ prep: Ausruf des Staunens oder Hilferuf | exclamation d’admiration ou appel à l’aide
بِ prep: mit, durch, mittels; in, an, bei | =
عَنْ prep: von, von … weg; über, betreffend; anstelle von | =
مَعَ prep: mit, zusammen mit; trotz | =
عِنْدَ prep: bei, neben; zur Zeit von; haben („bei mir ist“) | chez, près de; au moment de; avoir (« j’ai »)
أَنْ conj: dass; zu (vor einem Verb) | =
أَنَّ conj: dass | =
إِنَّ part: wahrlich, ja, gewiss (Betonung am Satzanfang); dass (nach „sagen“) | certes, vraiment (insistance en tête de phrase); que (après « dire »)
إِنْ conj: wenn, falls | =
مَا pron: was; das, was; was auch immer | ce que, ce qui; que?, quoi?; quoi que
مَنْ pron: wer; der, der; derjenige, der | =
لَا part: nicht, nein; kein; nicht! (Verbot) | =
وَلَا conj: und nicht, noch, weder … noch; nicht einmal | =
لَمْ part: nicht (Vergangenheit) | =
لَيْسَ part: nicht sein, nicht | ne pas être, ne … pas
لَيْسَ verb: nicht sein, nicht | ne pas être, ne … pas
قَدْ part: schon, bereits (vor der Vergangenheit); vielleicht, manchmal (vor der Gegenwart) | déjà, bien (devant le passé); peut-être, parfois (devant le présent)
لَقَدْ part: schon, wirklich (betont die Vergangenheit) | =
ذٰلِكَ pron: jener, das; dies | =
هٰذَا pron: dieser, dies, das hier | =
اَلَّذِي pron: der, welcher (Relativpronomen) | =
إِذَا conj: wenn, sobald; da, plötzlich | =
لَمَّا conj: als, nachdem; da, weil | =
لَوْ conj: wenn (nur gedacht), falls; wenn doch | =
لَوْلَا conj: wenn nicht … wäre; warum nicht? | =
أَمَّا conj: was … betrifft | =
أَمْ conj: oder (in einer Frage) | ou, ou bien (dans une question)
إِمَّا conj: entweder … oder | soit … soit, ou bien
كَأَنَّ conj: als ob, als wäre | =
إِنَّمَا part: nur, lediglich; vielmehr | =
هَلْ part: leitet eine Ja-nein-Frage ein | =
أَ part: leitet eine Ja-nein-Frage ein | est-ce que? (introduit une question)
أَيُّهَا part: o, du … (Anrede) | =
يَا part: o, du … (Anrede) | =
أَيّ pron: welcher?, was für ein?; irgendein, jeder | quel?, lequel?; n’importe quel, tout
أَلَا part: wahrlich, gewiss; nicht wahr? | =
وَ conj: und; während, wobei | =
هُوَ pron: er; es | =
هِيَ pron: sie; es | =
هُمَا pron: sie beide | =
هُمْ pron: sie (mehrere Männer oder eine gemischte Gruppe) | =
أَنْتَ pron: du (zu einem Mann) | =
أَنْتِ pron: du (zu einer Frau) | =
نَحْنُ pron: wir | =
اَلْ det: der, die, das | =
وَاحِد num: eins, ein | =
بَلْ conj: sondern, vielmehr; ja sogar | mais, plutôt; au contraire, bien plus
لَعَلَّ part: vielleicht; hoffentlich | peut-être; pourvu que
عَلَّ part: vielleicht; hoffentlich | peut-être; pourvu que
مِمَّا pron: von dem, was; woraus | =
اللّٰهُمَّ intj: o Gott! | ô Dieu!
عَشَرَ num: -zehn (in den Zahlen 11 bis 19) | -ze, dix- (dans les nombres de 11 à 19)
أَلَّا conj: dass nicht, damit nicht | =
فِيمَا conj: während; in dem, was | =
زَالَ verb/still: aufhören; verneint („ما زال“): noch immer, weiterhin | cesser; avec une négation (« ما زال ») : encore, toujours
أَحَد noun/some: jemand, einer; verneint: niemand | quelqu’un, un; avec une négation : personne
أَحَد noun/one of: einer, eine, eins | un, une; l’un de
غُلَام noun/young: Junge, Knabe; Diener, Sklave | garçon, jeune homme; serviteur, esclave
عَمّ noun/uncle: Onkel (Bruder des Vaters); Anrede für einen Älteren | oncle (frère du père); façon de s’adresser à un homme âgé
إِيَّاكَ pron: dich (zu einem Mann); hüte dich vor | =
إِيَّاكِ pron: dich (zu einer Frau); hüte dich vor | =
غَيْر noun/other than: anders als, nicht; außer, ohne; un-, nicht- | autre que, différent de; sauf, sans; non-, in-
كُلّ noun: jeder, alle; ganz; alles | chaque, tous; tout, entier
بَعْض noun: einige, manche; ein Teil von; einander | quelques, certains; une partie de; l’un l’autre
مِثْل noun: wie, so wie; etwas Ähnliches, Ähnlichkeit | comme, tel que; chose semblable, ressemblance
جَمِيع adj/whole: alle, alles; ganz | tous, tout; entier
ذُو noun: Besitzer von; mit (einer Eigenschaft) | possesseur de; doué de, à (telle qualité)
سَوَاء noun: gleich, einerlei | égal, pareil
سِوًى noun: außer, nur; anderer als | sauf, seulement; autre que
آن noun/time: Zeit; „الآن“: jetzt | temps, moment; « الآن » : maintenant
بُدّ noun/escape: Ausweg; „لا بدّ“: unvermeidlich, man muss | échappatoire; « لا بدّ » : il est inévitable, il faut
أَمْكَنَ verb/possible: möglich sein; befähigen, erlauben | être possible; permettre, rendre capable
`
const KIND = { prep: /^prep/, conj: /^conj/, part: /^part/, pron: /^pron/, det: /^(?:art|det)/, num: /^num/, adj: /^adj/, verb: /^verb/, noun: /^noun/, intj: /^intj|^interj/ }
const all = { de: [], fr: [] }
for (const line of LINES.trim().split('\n')) {
    const [, w, kind, sign, de, fr] = /^(\S+) (\w+)(?:\/(.+?))?: (.+?) \| (.+)$/.exec(line)
    for (const [into, t] of [['de', de], ['fr', fr]]) if (t !== '=') all[into].push({ w, sign, test: KIND[kind], s: t.split('; ').map(t => ({ t })) })
}
/** The meanings of a little word, if they are written here. */
export const little = (into, e) => all[into].find(o => o.w === e.w && o.test.test(e.p) && (!o.sign || e.s.some(m => m.t.includes(o.sign))))?.s
