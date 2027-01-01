// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The words of grammar on a card, for a word that is explained in another language than its own. A dictionary says them in the language
// it describes, because finding a word goes by them ("Präteritum"), so they are put into the other one only when they are shown.
// What isn't known here stays as it is: an untranslated word is better than a wrong one.

// [how any of the four says it, English, French, German, Arabic]. The first one that fits counts, so the longer ones stand first.
const KINDS = [
    [/Hilfsverb/, 'auxiliary verb', 'verbe auxiliaire', 'Hilfsverb', 'فعل مساعد'],
    [/Vorname|Prénom/, 'given name', 'prénom', 'Vorname', 'اسم شخص'],
    [/Nachname|Nom de famille/, 'surname', 'nom de famille', 'Nachname', 'اسم عائلة'],
    [/Toponym/, 'place name', 'toponyme', 'Toponym', 'اسم مكان'],
    [/Eigenname|Nom propre|proper noun/, 'proper noun', 'nom propre', 'Eigenname', 'اسم علم'],
    [/Substantiv|Nom commun|^Forme de (?:nom|locution nominale)|Locution nominale|^noun/, 'noun', 'nom', 'Substantiv', 'اسم'],
    [/Konjunktionaladverb/, 'conjunctive adverb', 'adverbe conjonctif', 'Konjunktionaladverb', 'ظرف رابط'],
    [/Pronominaladverb/, 'pronominal adverb', 'adverbe pronominal', 'Pronominaladverb', 'ظرف ضميري'],
    [/Interrogativadverb|Adverbe interrogatif/, 'interrogative adverb', 'adverbe interrogatif', 'Interrogativadverb', 'ظرف استفهام'],
    [/[Aa]dverb|Locution adverbiale/, 'adverb', 'adverbe', 'Adverb', 'ظرف'],
    [/Possessivpronomen|possessif/, 'possessive', 'possessif', 'Possessivpronomen', 'ضمير ملكية'],
    [/Demonstrativpronomen|démonstratif/, 'demonstrative', 'démonstratif', 'Demonstrativpronomen', 'اسم إشارة'],
    [/Personalpronomen|[Pp]ronom personnel/, 'personal pronoun', 'pronom personnel', 'Personalpronomen', 'ضمير شخصي'],
    [/Relativpronomen|relatif/, 'relative pronoun', 'pronom relatif', 'Relativpronomen', 'اسم موصول'],
    [/Reflexivpronomen/, 'reflexive pronoun', 'pronom réfléchi', 'Reflexivpronomen', 'ضمير انعكاسي'],
    [/Interrogativpronomen|interrogatif/, 'interrogative', 'interrogatif', 'Interrogativpronomen', 'اسم استفهام'],
    [/Indefinitpronomen|indéfini$/, 'indefinite pronoun', 'pronom indéfini', 'Indefinitpronomen', 'ضمير مبهم'],
    [/[Pp]ronom|pronoun/, 'pronoun', 'pronom', 'Pronomen', 'ضمير'],
    [/numéral|Numéral|Numerale|numeral|zahl/, 'numeral', 'numéral', 'Numerale', 'عدد'],
    [/Artikel|[Aa]rticle/, 'article', 'article', 'Artikel', 'أداة تعريف أو تنكير'],
    [/Déterminant|determiner/, 'determiner', 'déterminant', 'Artikelwort', 'أداة محدِّدة'],
    [/Adjekti|[Aa]djecti/, 'adjective', 'adjectif', 'Adjektiv', 'صفة'],
    [/Präposition|[Pp]réposi|preposition|Postposi|postposi/, 'preposition', 'préposition', 'Präposition', 'حرف جر'],
    [/Kontraktion|contraction/, 'contraction', 'contraction', 'Kontraktion', 'صيغة مدغمة'],
    [/Subjunktion|[Kk]onjunktion|[Cc]onjon|conjunction/, 'conjunction', 'conjonction', 'Konjunktion', 'أداة ربط'],
    [/[Pp]arti[kc]/, 'particle', 'particule', 'Partikel', 'أداة'],
    [/Interje|interje|Grußformel/, 'interjection', 'interjection', 'Interjektion', 'صيغة تعجب'],
    [/Onomato/, 'onomatopoeia', 'onomatopée', 'Onomatopoetikum', 'محاكاة صوتية'],
    [/Sprichwort|[Pp]roverb/, 'proverb', 'proverbe', 'Sprichwort', 'مثل'],
    [/Redewendung|Wortverbindung|Geflügelt|Locution(?! verbale)|phrase|Formel/, 'phrase', 'locution', 'Wortverbindung', 'عبارة'],
    [/(?:Dekliniert|Konjugiert)e Form/, 'inflected form', 'forme fléchie', 'flektierte Form', 'صيغة مصرّفة'],
    [/Partizip/, 'participle', 'participe', 'Partizip', 'اسم مشتق من فعل'],
    [/Abkürzung|abbrev/, 'abbreviation', 'abréviation', 'Abkürzung', 'اختصار'],
    [/Verb|[Ff]orme de verbe|verbale|^verb/, 'verb', 'verbe', 'Verb', 'فعل'],
]

// Read one after the other out of "Genitiv Singular" or "passé simple"; a line that holds something else stays as it is.
const FORMS = [
    [/alternative letter-case form/, 'written with another capital', 'variante de casse', 'andere Großschreibung', 'كتابة أخرى'],
    [/alte Schreibung|(?:obsolete|archaic|dated) spelling|ancienne (?:orthographe|graphie)|Alte Schreibweise/, 'old spelling', 'ancienne orthographe', 'alte Schreibung', 'كتابة قديمة'],
    [/British spelling/, 'British spelling', 'orthographe britannique', 'britische Schreibung', 'كتابة بريطانية'],
    [/American spelling/, 'American spelling', 'orthographe américaine', 'amerikanische Schreibung', 'كتابة أمريكية'],
    [/Alternative Schreibweise|altern(?:ative|ate) spelling|(?:variante|autre) (?:ortho|typo)?graph\w*|(?:pronunciation|rare|nonstandard|uncommon|informal) spelling/, 'other spelling', 'autre orthographe', 'andere Schreibung', 'كتابة أخرى'],
    [/(?:obsolete|archaic|dated) form|ancienne forme|veraltete Form/, 'old form', 'ancienne forme', 'veraltete Form', 'صيغة قديمة'],
    [/Variante für den/, 'variant:', 'variante :', 'Variante:', 'صيغة أخرى:'],
    [/Nebenform|alternative form|variante?|autre forme/, 'variant', 'variante', 'Variante', 'صيغة أخرى'],
    [/weibliche Form|female equivalent/, 'feminine form', 'forme féminine', 'weibliche Form', 'صيغة المؤنث'],
    [/männliche Form/, 'masculine form', 'forme masculine', 'männliche Form', 'صيغة المذكر'],
    [/past tense and past participle/, 'past tense and past participle', 'prétérit et participe passé', 'Präteritum und Partizip Perfekt', 'الماضي واسم المفعول'],
    [/Partizip (?:Präsens|I(?!I))|participe présent|present participle/, 'present participle', 'participe présent', 'Partizip Präsens', 'اسم الفاعل'],
    [/Partizip (?:Perfekt(?: Passiv)?|II|Präteritum)|participe passé|past participle/, 'past participle', 'participe passé', 'Partizip Perfekt', 'اسم المفعول'],
    [/active participle/, 'active participle', 'participe actif', 'Partizip Aktiv', 'اسم الفاعل'],
    [/passive participle/, 'passive participle', 'participe passif', 'Partizip Passiv', 'اسم المفعول'],
    [/verbal noun/, 'verbal noun', 'nom d’action', 'Verbalsubstantiv', 'مصدر'],
    [/[Ee]rweiterter Infinitiv(?: Präsens)?/, 'infinitive with “zu”', 'infinitif avec « zu »', 'erweiterter Infinitiv', 'المصدر مع zu'],
    [/Hilfsverb/, 'auxiliary', 'auxiliaire', 'Hilfsverb', 'الفعل المساعد'],
    [/Konjunktiv II(?: Präsens)?|Konjunktiv Präteritum/, 'subjunctive II', 'subjonctif II', 'Konjunktiv II', 'صيغة الاحتمال الثانية'],
    [/Konjunktiv I/, 'subjunctive I', 'subjonctif I', 'Konjunktiv I', 'صيغة الاحتمال الأولى'],
    [/subjonctif imparfait/, 'imperfect subjunctive', 'subjonctif imparfait', 'Subjonctif Imperfekt', 'صيغة النصب في الماضي'],
    [/subjonctif présent/, 'present subjunctive', 'subjonctif présent', 'Subjonctif Präsens', 'صيغة النصب في المضارع'],
    [/passé simple/, 'past historic', 'passé simple', 'Passé simple', 'الماضي البسيط'],
    [/imparfait/, 'imperfect', 'imparfait', 'Imperfekt', 'الماضي الناقص'],
    [/conditionnel/, 'conditional', 'conditionnel', 'Konditional', 'الصيغة الشرطية'],
    [/futur/, 'future', 'futur', 'Futur', 'المستقبل'],
    [/Präteritum/, 'past tense', 'prétérit', 'Präteritum', 'الماضي'], [/past tense|^past$/, 'past tense', 'passé', 'Vergangenheit', 'الماضي'],
    [/archaic/, 'old', 'ancien', 'alt', 'قديم'], [/singulative/, 'singulative', 'nom d’unité', 'Einzelwort', 'اسم الوحدة'],
    [/(?:nonstandard|informal|uncommon|rare|dialectal|colloquial|elongated|shortened) form/, 'variant', 'variante', 'Variante', 'صيغة أخرى'],
    [/Präsens|présent|present tense|^present$/, 'present tense', 'présent', 'Präsens', 'المضارع'],
    [/subjunctive/, 'subjunctive', 'subjonctif', 'Konjunktiv', 'المضارع المنصوب'],
    [/jussive/, 'jussive', 'apocopé', 'Jussiv', 'المضارع المجزوم'],
    [/Imperativ|impératif|imperative/, 'imperative', 'impératif', 'Imperativ', 'الأمر'],
    [/passive/, 'passive', 'passif', 'Passiv', 'المبني للمجهول'],
    [/[Kk]omparativ|comparative|comparatif/, 'comparative', 'comparatif', 'Komparativ', 'صيغة المقارنة'],
    [/[Ss]uperlative?|superlatif/, 'superlative', 'superlatif', 'Superlativ', 'صيغة التفضيل'],
    [/Genitiv/, 'genitive', 'génitif', 'Genitiv', 'حالة الإضافة'],
    [/Dativ/, 'dative', 'datif', 'Dativ', 'حالة الجر'],
    [/Akkusativ|accusative/, 'accusative', 'accusatif', 'Akkusativ', 'حالة النصب'],
    [/Nominativ|nominative/, 'nominative', 'nominatif', 'Nominativ', 'حالة الرفع'],
    [/genitive/, 'genitive', 'génitif', 'Genitiv', 'حالة الإضافة'],
    [/[Ff]éminin|[Ff]emini(?:ne|num)/, 'feminine', 'féminin', 'Femininum', 'مؤنث'],
    [/[Mm]asculin(?!e)|[Mm]as[kc]ulin(?:e|um)/, 'masculine', 'masculin', 'Maskulinum', 'مذكر'],
    [/Neutrum/, 'neuter', 'neutre', 'Neutrum', 'محايد'],
    [/[Pp]lural|[Pp]luriel/, 'plural', 'pluriel', 'Plural', 'جمع'],
    [/[Ss]ingular|[Ss]ingulier/, 'singular', 'singulier', 'Singular', 'مفرد'],
    [/dual/, 'dual', 'duel', 'Dual', 'مثنى'],
    [/diminutive/, 'diminutive', 'diminutif', 'Diminutiv', 'صيغة التصغير'],
    [/agent noun/, 'agent noun', 'nom d’agent', 'Nomen Agentis', 'اسم الفاعل'],
    [/gerund/, 'gerund', 'gérondif', 'Gerundium', 'مصدر'],
    // the persons of an Arabic verb
    [/you, she/, 'you, she', 'tu, elle', 'du, sie', ''], [/I, you, you f\./, 'I, you', 'je, tu', 'ich, du', ''], [/you two, they two|you two/, 'you two', 'vous deux', 'ihr beide', ''], [/they two/, 'they two', 'eux deux', 'sie beide', ''],
    [/you f\. pl\./, 'you f. pl.', 'vous f.', 'ihr f.', ''], [/you pl\./, 'you pl.', 'vous', 'ihr', ''], [/you f\./, 'you f.', 'tu f.', 'du f.', ''], [/they f\./, 'they f.', 'elles', 'sie f.', ''],
    [/\byou\b/, 'you', 'tu', 'du', ''], [/\bthey\b/, 'they', 'ils', 'sie', ''], [/\bshe\b/, 'she', 'elle', 'sie', ''], [/\bhe\b/, 'he', 'il', 'er', ''], [/\bwe\b/, 'we', 'nous', 'wir', ''], [/\bI\b/, 'I', 'je', 'ich', ''],
    [/\bof\b/, 'of', 'de', 'von', 'من'], [/\bet\b|\bund\b|\band\b/, 'and', 'et', 'und', 'و'],
]
// what an Arabic book writes together with a word
const JOINED = {
    fr: { and: 'et', then: 'alors', 'with, by, in': 'avec, par, dans', 'to, for': 'à, pour', like: 'comme', will: '(futur)', '?': '?', the: 'le, la', my: 'mon', me: 'me', your: 'ton', you: 'te', 'you (two)': 'vous deux', his: 'son', him: 'le', her: 'son (à elle)', their: 'leur', them: 'les', 'them (two)': 'les deux', our: 'notre', us: 'nous' },
    de: { and: 'und', then: 'dann', 'with, by, in': 'mit, durch, in', 'to, for': 'zu, für', like: 'wie', will: '(Futur)', '?': '?', the: 'der, die, das', my: 'mein', me: 'mich', your: 'dein', you: 'dich', 'you (two)': 'euch beide', his: 'sein', him: 'ihn', her: 'ihr, sie', their: 'ihr', them: 'sie', 'them (two)': 'sie beide', our: 'unser', us: 'uns' },
}

// How a word belongs to its base word, in Arabic. There it is one phrase in an order of its own, so it can't be put together out of single
// terms: "Dativ Plural" is جمع %، حالة الجر. % is the base word. Only what is surely right stands here; for everything else there is an arrow.
const CASES = { Nominativ: 'حالة الرفع', Genitiv: 'حالة الإضافة', Dativ: 'حالة الجر', Akkusativ: 'حالة النصب' }
const ARABIC = [
    [/^(Nominativ|Genitiv|Dativ|Akkusativ) Plural$/, c => `جمع %، ${CASES[c]}`],
    [/^(?:Variante für den )?(Nominativ|Genitiv|Dativ|Akkusativ)(?: Singular)?$/, c => `${CASES[c]} من %`],
    [/^(?:Plural|pluriel|plural)$/, 'جمع %'], [/^singulier$/, 'مفرد %'],
    [/^féminin pluriel$/, 'جمع المؤنث من %'], [/^masculin pluriel$/, 'جمع المذكر من %'],
    [/^(?:féminin(?: singulier)?|weibliche Form|female equivalent)$/, 'صيغة المؤنث من %'], [/^(?:masculin(?: singulier)?|männliche Form)$/, 'صيغة المذكر من %'],
    [/^(?:Präteritum|past tense)$/, 'صيغة الماضي من %'], [/^(?:Präsens|présent|present tense)$/, 'صيغة المضارع من %'], [/^futur$/, 'صيغة المستقبل من %'],
    [/^passé simple$/, 'صيغة الماضي البسيط من %'], [/^imparfait$/, 'صيغة الماضي الناقص من %'], [/^conditionnel$/, 'صيغة الشرط من %'], [/^(?:Imperativ|impératif)$/, 'صيغة الأمر من %'],
    [/^(?:Partizip Perfekt(?: Passiv)?|participe passé|past participle)$/, 'اسم المفعول من %'], [/^(?:Partizip Präsens|participe présent|present participle)$/, 'اسم الفاعل من %'],
    [/^past tense and past participle$/, 'صيغة الماضي واسم المفعول من %'],
    [/^(?:archaic|obsolete) present tense$/, 'صيغة المضارع القديمة من %'], [/^(?:archaic|obsolete) past tense$/, 'صيغة الماضي القديمة من %'],
    [/^(?:Komparativ|comparative)$/, 'صيغة المقارنة من %'], [/^(?:Superlativ|superlative)$/, 'صيغة التفضيل من %'],
    [/^(?:alte Schreibung|ancienne (?:orthographe|graphie)|(?:obsolete|archaic|dated) spelling)$/, 'كتابة قديمة لكلمة %'],
    [/^(?:autre (?:orthographe|graphie)|variante (?:ortho|typo)graphique|(?:alternative|pronunciation|rare|nonstandard|informal|uncommon) spelling|alternative letter-case form)$/, 'كتابة أخرى لكلمة %'],
    [/^British spelling$/, 'الكتابة البريطانية لكلمة %'], [/^American spelling$/, 'الكتابة الأمريكية لكلمة %'],
    [/^(?:(?:obsolete|archaic|dated) form|ancienne forme)$/, 'صيغة قديمة من %'], [/^(?:variante?|alternative form|autre forme)$/, 'صيغة أخرى من %'],
    [/^diminutive$/, 'تصغير %'],
]

const COLUMN = { en: 1, fr: 2, de: 3, ar: 4 }
/** "Substantiv" in English: noun. */
export const kindIn = (into, p) => KINDS.find(([test]) => test.test(p))?.[COLUMN[into]] || p
/** "der", "masculin", "form II", "f." */
export const genderIn = (into, g) => into === 'fr' ? g.replace(/^form (?=[IVX])/, 'forme ').replace(' or ', ' ou ') : into === 'de' && /^form (?=[IVX])| or /.test(g) ? g.replace(/^form (?=[IVX])/, 'Stamm ').replace(' or ', ' oder ') : /^(?:mascul|fémin)/.test(g) ? formIn(into, g) : g
/** "Genitiv Singular" in English: genitive singular. The sentence marks between them stay. */
export const formIn = (into, said) => {
    let rest = said.trim(), out = ''
    while (rest) {
        const mark = /^(?:\s*[,;:]\s*|\s+)/.exec(rest)
        if (mark) { out += mark[0]; rest = rest.slice(mark[0].length); continue }
        const hit = FORMS.map(row => [row, row[0].exec(rest)]).find(([, m]) => m?.index === 0)
        if (!hit || !/^(?!\p{L})/u.test(rest.slice(hit[1][0].length))) return said
        out += hit[0][COLUMN[into]]
        rest = rest.slice(hit[1][0].length)
    }
    return into === 'ar' ? out.replaceAll(',', '،') : out
}
export const joinedIn = (into, means) => JOINED[into]?.[means] ?? means
/** "Dativ Plural" in Arabic, round the base word: ['جمع ', '، حالة الجر']. Null if there is no sure way to say it. */
export const aroundIn = (into, said) => {
    const [test, how] = into === 'ar' && ARABIC.find(([test]) => test.test(said)) || []
    return how ? (typeof how === 'string' ? how : how(test.exec(said)[1])).split('%') : null
}
