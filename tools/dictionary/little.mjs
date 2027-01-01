// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The little words of Arabic in German and French. They are a third of every page, and English doesn't translate them but describes them
// ("used to negate verbs"), so there is nothing to look up. These few lines say in the other language what the English entry says.
// word, kind: German | French. Meanings are parted by a semicolon; "=" leaves what was found. After them the nouns, adjectives and verbs that
// are in every book: the 320 most common words of five free books were read one by one in both languages, and here is each that wasn't right
// or had too much in front of its main meaning. There the kind goes on with a word out of the English description, which says which entry it is.
const LINES = `
مِنْ prep: von, aus; einer von, etwas von; seit; als (beim Vergleich) | de, depuis; parmi, d’entre; que (dans une comparaison)
فِي prep: in, an, bei; während; über, betreffend | dans, en, à; pendant, durant; au sujet de, quant à
عَلَى prep: auf, über, an; gegen; trotz | sur; contre; malgré; à la charge de
إِلَى prep: zu, nach, in Richtung; bis | vers, à; jusqu’à
لِ prep: für, zu; gehört, haben („mir gehört“); um zu, wegen | à, pour; avoir (« لي » : j’ai); afin de, à cause de
بِ prep: mit, durch, mittels; in, an, bei | avec, par, au moyen de; à, dans, en
عَنْ prep: von, von … weg; über, betreffend; anstelle von | de, loin de; au sujet de, sur; à la place de
مَعَ prep: mit, zusammen mit; trotz | avec; malgré
أَنْ conj: dass; zu (vor einem Verb) | que; de (devant un verbe)
مَنْ pron: wer, wen; derjenige, der | qui; celui qui, ceux qui
لَا part: nicht, nein; kein; nicht! (Verbot) | ne … pas, non; aucun; ne … pas! (interdiction)
وَلَا conj: und nicht, noch, weder … noch; nicht einmal | ni, et ne … pas; pas même
لَمْ part: nicht (Vergangenheit) | ne … pas (au passé)
لَقَدْ part: schon, wirklich (betont die Vergangenheit) | déjà, bien (insiste sur le passé)
إِذَا conj: wenn, sobald; da, plötzlich | quand, lorsque; si; voilà que
لَوْ conj: wenn (nur gedacht), falls; wenn doch | si (hypothèse); si seulement
أَمَّا conj: was … betrifft | quant à, pour ce qui est de
إِنَّمَا part: nur, lediglich; vielmehr | ne … que, seulement; mais plutôt
هَلْ part: leitet eine Ja-nein-Frage ein | est-ce que?; si (question indirecte)
يَا part: o, du … (Anrede) | ô (pour appeler quelqu’un)
هُوَ pron: er; es | il, lui; c’est
هِيَ pron: sie; es | elle; c’est
هُمْ pron: sie (mehrere Männer oder eine gemischte Gruppe) | ils; eux
أَنْتَ pron: du (zu einem Mann) | tu, toi (à un homme)
وَاحِد num: eins, ein | un, une; seul, unique
مِمَّا pron: von dem, was; woraus | de ce que, de ce qui
فِيمَا conj: während; in dem, was | pendant que; en ce que
حَتَّى conj: bis; damit, sodass; sogar | jusqu’à, jusqu’à ce que; afin que; même
إِلَّا conj: außer; nur | sauf, excepté; ne … que
ثُمَّ conj: dann, danach, darauf; ferner | puis, ensuite; de plus
أَوْ conj: oder | ou, ou bien
لَمَّا conj: als, nachdem; da, weil | lorsque, quand; puisque
إِذْ conj: als, da; weil, denn; da plötzlich | lorsque, quand; puisque, car
حَيْثُ conj: wo, wohin; da, weil; sodass | où; puisque, car; de sorte que
حِينَ conj: als, wenn, während | quand, lorsque
كَيْفَ adv: wie | comment
قَبْلُ adv: vor, bevor; vorher, früher | avant; auparavant
كَذَٰلِكَ adv: ebenso, auch; so | de même, aussi; ainsi
لِمَاذَا adv: warum | pourquoi
أَوَّلًا adv: zuerst, erstens | d’abord, premièrement
أَكْثَرَ adv: mehr; öfter | plus, davantage; plus souvent
مَتَى adv: wann; wenn, sobald | quand?; quand, lorsque
هَٰكَذَا det: so, auf diese Weise; solch | ainsi, de cette façon; tel
وَلَوْ conj: auch wenn, selbst wenn, wenn auch | même si, bien que
مِثْلَمَا conj: so wie, ebenso wie | comme, de même que
أَمَامَ prep: vor; angesichts | devant; face à
نَحْوَ prep: nach, in Richtung; ungefähr, etwa; wie, zum Beispiel | vers, en direction de; environ; comme, par exemple
فَوْقَ prep: über, oberhalb, auf; mehr als | au-dessus de, sur; plus de
دُونَ prep: ohne; unter, unterhalb; weniger als | sans; au-dessous de; moins que
حَوْلَ prep: um, um … herum; über, betreffend | autour de; au sujet de
بَعْدَ prep: nach | après
أَنَا pron: ich | je, moi
نَفْسِي pron: mich selbst, ich selbst; meine Seele | moi-même; mon âme
لَ prep: Ausruf des Staunens oder Hilferuf | exclamation d’admiration ou appel à l’aide
عِنْدَ prep: bei, neben; zur Zeit von; haben („bei mir ist“) | chez, près de; au moment de; avoir (« j’ai »)
أَنَّ conj: dass | =
إِنَّ part: wahrlich, ja, gewiss (Betonung am Satzanfang); dass (nach „sagen“) | certes, vraiment (insistance en tête de phrase); que (après « dire »)
إِنْ conj: wenn, falls | =
مَا pron: was; das, was; was auch immer | ce que, ce qui; que?, quoi?; quoi que
لَيْسَ part: nicht sein, nicht | ne pas être, ne … pas
لَيْسَ verb: nicht sein, nicht | ne pas être, ne … pas
قَدْ part: schon, bereits (vor der Vergangenheit); vielleicht, manchmal (vor der Gegenwart) | déjà, bien (devant le passé); peut-être, parfois (devant le présent)
ذٰلِكَ pron: jener, das; dies | =
هٰذَا pron: dieser, dies, das hier | =
اَلَّذِي pron: der, welcher (Relativpronomen) | =
لَوْلَا conj: wenn nicht … wäre; warum nicht? | =
أَمْ conj: oder (in einer Frage) | ou, ou bien (dans une question)
إِمَّا conj/disjunction: entweder … oder | soit … soit, ou bien
كَأَنَّ conj: als ob, als wäre | =
أَ part: leitet eine Ja-nein-Frage ein | est-ce que? (introduit une question)
أَيُّهَا part: o, du … (Anrede) | =
أَيّ pron: welcher?, was für ein?; irgendein, jeder | quel?, lequel?; n’importe quel, tout
أَلَا part/verily: wahrlich, gewiss; nicht wahr? | =
وَ conj: und; während, wobei | =
هُمَا pron: sie beide | =
أَنْتِ pron: du (zu einer Frau) | =
نَحْنُ pron: wir | =
اَلْ det: der, die, das | =
بَلْ conj: sondern, vielmehr; ja sogar | mais, plutôt; au contraire, bien plus
لَعَلَّ part: vielleicht; hoffentlich | peut-être; pourvu que
عَلَّ part: vielleicht; hoffentlich | peut-être; pourvu que
اللّٰهُمَّ intj: o Gott! | ô Dieu!
عَشَرَ num: -zehn (in den Zahlen 11 bis 19) | -ze, dix- (dans les nombres de 11 à 19)
أَلَّا conj: dass nicht, damit nicht | =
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
سَلْمَى name: Salma (weiblicher Vorname) | Salma (prénom féminin)
نَفْس noun/self: selbst, derselbe; Seele, Geist; Person, Mensch | soi-même, même; âme, esprit; personne
شَيْء noun/thing: Ding, Sache, etwas; ein wenig | chose, quelque chose; un peu
قَلْب noun/heart (organ): Herz; Mitte, Kern; Gemüt, Sinn | cœur; centre, milieu; esprit, âme
يَد noun/body: Hand; Arm; Griff, Henkel | main; bras; manche, poignée
أَمْر noun/matter: Angelegenheit, Sache; Befehl, Anordnung | affaire, chose; ordre, commandement
أَمْر noun/order: Befehl, Anordnung; Verfügung, Erlass; Macht, Autorität; Imperativ | ordre, commandement; décret; pouvoir, autorité; impératif
رَجُل noun: Mann | homme
يَوْم noun: Tag | jour, journée
عَيْن noun/eye (organ): Auge; Quelle; böser Blick; Spion | œil; source; mauvais œil; espion
أَحَد noun/ellipsis: Sonntag | dimanche
مَال noun/property: Geld, Vermögen; Besitz, Eigentum; Reichtum | argent, biens; propriété; richesse
وَجْه noun/face: Gesicht; Seite, Aspekt; Art und Weise; Vorderseite | visage, face; aspect, côté; manière, façon; façade
صُورَة noun/image: Bild; Form, Gestalt; Kopie | image; forme; copie
رَأْس noun/head: Kopf; Spitze, Gipfel; Oberhaupt | tête; sommet; chef
ذَات noun/being: Wesen, Selbst; derselbe, selbst; mit, besitzend (weiblich zu „ذو“); „ذات يوم“: eines Tages | essence, être; soi, même; ayant, doué de (féminin de « ذو »); « ذات يوم » : un jour
قَوْل noun/saying: Wort, Äußerung, Rede; Aussage, Ansicht | parole, propos; discours; opinion
صَاحِب noun/companion: Freund, Gefährte; Besitzer, Herr; Anhänger | ami, compagnon; propriétaire, maître; adepte
أَهْل noun/family: Familie, Angehörige; Leute, Bewohner | famille, proches; gens, habitants
اِمْرَأَة noun: Frau; Ehefrau | femme; épouse
كَلَام noun/talking: Rede, Worte, Sprache; Gespräch | parole, propos; discours; conversation
بَاب noun/door: Tür, Tor; Kapitel, Abschnitt; Art, Kategorie | porte; chapitre; catégorie
حَقِيقَة noun/truth: Wahrheit, Wirklichkeit; Tatsache; Wesen | vérité, réalité; fait; essence
مَوْت noun/death: Tod | mort
صَدْر noun/chest: Brust; Vorderteil, Anfang; Anführer | poitrine; avant, début; chef
عَقْل noun/reason: Verstand, Vernunft; Geist | raison, intelligence; esprit
قَدْر noun/quantity: Menge, Maß; Wert, Rang; Schicksal | quantité, mesure; valeur, rang; destin
لَيْل noun/night: Nacht | nuit
لَيْلَة noun/night: Nacht, Abend | nuit, soirée
كِتَاب noun/book: Buch; Brief, Schriftstück; Koran, Bibel; Vertrag, Urkunde | livre; lettre, écrit; le Coran, la Bible; contrat, acte
فِعْل noun/activity: Tat, Handlung; Wirkung; Verb | action, acte; effet; verbe
صَوْت noun/sound: Stimme; Geräusch, Laut, Ton; Wählerstimme | voix; son, bruit; vote
خَيْر noun/goodness: Gutes, das Gute; Wohl; Reichtum; besser, bester | bien, bonté; bienfait; richesse; meilleur
مَرَّة noun/time: Mal | fois
حَقّ noun/truth: Wahrheit; Recht, Anspruch; Pflicht | vérité; droit; devoir, dû
دِمْنَة noun/dung: Dimna (Schakal in „Kalīla und Dimna“); Misthaufen; Spuren eines Lagers | Dimna (le chacal de « Kalîla et Dimna »); tas de fumier; vestiges d’un campement
حَدِيث noun/hadith: Gespräch, Rede; Erzählung, Nachricht; Hadith | conversation, propos; récit, nouvelle; hadith
عِلْم noun/knowledge: Wissen, Kenntnis; Wissenschaft | savoir, connaissance; science
نَظَر noun/vision: Blick; Sehen, Sicht; Überlegung, Betrachtung | regard; vue; réflexion, examen
عَمَل noun/action: Arbeit; Tat, Handlung | travail; action, acte, œuvre
خَمْر noun/wine: Wein; alkoholisches Getränk | vin; boisson alcoolisée
صِفَة noun/quality: Eigenschaft, Merkmal; Adjektiv | qualité, caractéristique; attribut; adjectif
جَفْن noun/eyelid: Augenlid; Weinrebe | paupière; cep de vigne
دِين noun/religion: Religion, Glaube | religion, foi
فَسَاد noun/corruption: Verderben, Verfall; Korruption; Fäulnis | corruption, dépravation; altération, pourriture
شَأْن noun/matter: Angelegenheit, Sache; Bedeutung, Rang; Zustand | affaire, chose; importance, rang; état
ثَوْب noun/garment: Kleid, Gewand, Kleidungsstück; Stoff | vêtement, robe; étoffe, tissu
قَوْم noun/people: Volk, Stamm; Leute | peuple, tribu; gens
حَدَث noun/event: Ereignis, Vorfall; Neuheit | événement, incident; nouveauté
حَال noun/condition: Zustand, Lage; Gegenwart | état, situation, condition; présent
عَبْد noun/ownership: Sklave, Diener; Mensch (als Diener Gottes) | esclave, serviteur; homme (serviteur de Dieu)
مَكَان noun/place: Ort, Platz, Stelle; Stellung, Rang | lieu, endroit, place; rang
غَايَة noun/purpose: Ziel, Zweck; Ende, Äußerstes | but, objectif; fin, extrémité
سَبِيل noun/way: Weg, Pfad; Mittel, Art und Weise | chemin, voie; moyen, manière
جُمْلَة noun/sentence: Satz; Gesamtheit, Summe | phrase; ensemble, total
بَيْت noun/house: Haus; Zelt; Wohnung, Zimmer; Familie | maison; tente; appartement, pièce; famille
مَقَام noun/place: Ort, Stelle; Rang, Stellung; Aufenthalt | lieu, place; rang, dignité; séjour
مَعْرِفَة noun/knowledge: Kenntnis, Wissen, Erkenntnis | connaissance, savoir
دُنْيَا noun/world: Welt, Diesseits | monde, ici-bas
رَأْي noun/opinion: Meinung, Ansicht; Idee, Vorstellung | opinion, avis; idée
دَهْر noun/time: Zeit, Zeitalter; Schicksal | temps, époque; destin
مَعْنًى noun/meaning: Bedeutung, Sinn; Begriff, Gedanke | sens, signification; notion, idée
فِكْر noun/thought: Denken, Gedanke; Idee | pensée, réflexion; idée
بَحْر noun/sea: Meer, See; Versmaß | mer; mètre (en poésie)
مَنْزِلَة noun/status: Rang, Stellung, Position | rang, position, statut
طَرَف noun/edge: Ende, Rand, Spitze; Seite; Teil | bout, extrémité, bord; côté; partie
نَغْمَة noun/melody: Melodie, Ton, Klang | mélodie, ton, son
حَرَكَة noun/movement: Bewegung; Vokalzeichen | mouvement; voyelle brève
شَمْس noun/sun: Sonne | soleil
كَلِمَة noun/word: Wort; Äußerung, Rede | mot; parole, propos
سَمَاء noun/sky: Himmel | ciel
كَرَامَة noun/dignity: Würde, Ehre; Wunder | dignité, honneur; miracle
شَرّ noun/evil: Böses, Übel; schlecht, schlechter | mal; mauvais, pire
طَعَام noun/food: Essen, Nahrung, Speise | nourriture, repas
فَضْل noun/grace: Gunst, Gnade; Verdienst, Vorzug | grâce, faveur; mérite, supériorité
لَحْم noun/meat: Fleisch | viande, chair
بَلَد noun/country: Land; Stadt, Ort | pays; ville, localité
خَوْف noun/fear: Angst, Furcht | peur, crainte
عُضْو noun/organ: Glied, Körperteil, Organ; Mitglied | membre; organe
خَيَال noun/imagination: Vorstellung, Fantasie; Schatten, Trugbild | imagination; ombre, silhouette; fiction
وَالِد noun/father: Vater; Elternteil | père; parent
جَمَال noun/beauty: Schönheit | beauté
طَمَع noun/greed: Gier, Habsucht; Begierde | avidité, convoitise
سَبَب noun/cause: Grund, Ursache; Mittel; Seil | cause, raison; moyen; corde
رَسُول noun/messenger: Bote, Gesandter; Apostel, Prophet | messager, envoyé; apôtre, prophète
عَاطِفَة noun/emotion: Gefühl, Empfindung; Zuneigung | sentiment, émotion; affection
جِهَة noun/side: Seite, Richtung | côté, direction
سُوء noun/evil: Übel, Schlechtigkeit; Unheil | mal, méchanceté; malheur
وَاجِب noun/duty: Pflicht, Aufgabe; notwendig | devoir, obligation; nécessaire
بَصَر noun/sight: Sehen, Sehkraft; Blick | vue; regard
كَاتِب noun/writer: Schriftsteller, Autor; Schreiber, Sekretär | écrivain, auteur; scribe, secrétaire
إِنْسَانِيَّة noun/human: Menschlichkeit; Menschheit; Humanismus | humanité; genre humain; humanisme
فَتَاة noun/female: Mädchen, junge Frau; Sklavin | jeune fille, fille; esclave
حَزْم noun/determination: Entschlossenheit, Festigkeit; Umsicht, Besonnenheit; Verpacken | fermeté, résolution; prudence; emballage
فَهْم noun/understanding: Verständnis, Verstehen | compréhension, entendement
مُطْرَان noun/bishop: Bischof, Erzbischof, Metropolit | évêque, archevêque, métropolite
آخَر adj/another: anderer, ein weiterer | autre
كَثِير adj/many: viel, zahlreich, häufig | beaucoup de, nombreux, abondant; fréquent
عَظِيم adj/great: groß, gewaltig, großartig; mächtig | grand, immense, magnifique; puissant
ضَعِيف adj/weak: schwach; mager, dünn | faible; maigre
حَسَن adj/good: gut; schön; angenehm | bon, bien; beau; agréable
أَوَّل adj/first: erster, erste | premier, première
أَوْلَى adj/worthier: würdiger, geeigneter, eher berechtigt; näher | plus digne, plus approprié; plus proche
حَيّ adj/alive: lebendig, lebend; lebhaft | vivant, en vie; vif, animé
قَرِيب adj/near: nah; verwandt; einfach | proche, voisin; apparenté; simple
أَبْيَض adj/white: weiß | blanc
جَمِيل adj/beautiful: schön, hübsch; gut, freundlich | beau, joli; bon, aimable
شَدِيد adj/strong: stark, heftig; streng, hart; kräftig | fort, intense, violent; sévère, dur; robuste
مَوْجُود adj/existing: vorhanden, existierend; anwesend | existant, présent; disponible
بَعِيد adj/far: weit, fern, entfernt; unwahrscheinlich | lointain, éloigné; invraisemblable
عَاقِل adj/reasonable: vernünftig, klug | raisonnable, sage
قَوِيّ adj/strong: stark, kräftig, mächtig; heftig | fort, puissant; intense
كَبِير adj/big: groß; bedeutend; alt, älter | grand, gros; important; âgé
قَلِيل adj/few: wenig, gering; klein | peu, peu nombreux; petit
صَالِح adj/upright: gut, rechtschaffen, fromm; geeignet, tauglich | bon, vertueux, pieux; convenable, apte
كَرِيم adj/generous: großzügig; edel, ehrenwert; kostbar | généreux; noble, honorable; précieux
بَاطِل adj/false: falsch, nichtig; vergeblich; ungültig | faux; vain, inutile; nul
سَائِر adj/the rest: übrig, alle übrigen; gehend | le reste de, tous les autres; marchant
كَانَ verb/to be: sein; existieren, es gibt; geschehen | être; exister, y avoir; arriver, avoir lieu
قَالَ verb/to say: sagen, sprechen; nennen; eintreten für | dire, parler; appeler; soutenir
عَلِمَ verb/to know: wissen; erfahren; erkennen | savoir; apprendre, être informé; connaître
وَجَدَ verb/to find: finden, antreffen; bekommen | trouver, rencontrer; obtenir
عَرَفَ verb/familiar: kennen, wissen; erkennen; erfahren | connaître, savoir; reconnaître; apprendre
سَمِعَ verb/to hear: hören, zuhören; erfahren | entendre, écouter; apprendre
نَظَرَ verb/to look: blicken, schauen, ansehen; beobachten; überlegen | regarder; observer; examiner, réfléchir
أَخَذَ verb/to take: nehmen; bekommen; ergreifen; beginnen zu | prendre; recevoir; saisir; commencer à
جَعَلَ verb/to make: machen, machen zu; legen, stellen; beginnen zu | faire, rendre; mettre, placer; commencer à
أَرَادَ verb/to want: wollen, wünschen | vouloir, désirer
بَلَغَ verb/to reach: erreichen, gelangen zu; geschlechtsreif werden | atteindre, parvenir à; devenir pubère
أَكَلَ verb/to eat: essen, fressen; aufzehren | manger, dévorer; consumer
سَأَلَ verb/to ask: fragen; bitten; verlangen | demander, interroger; prier, solliciter; réclamer
بَقِيَ verb/to last: bleiben, übrig bleiben; andauern | rester, demeurer; durer
خَرَجَ verb/to go: hinausgehen, herauskommen; weggehen | sortir; partir
طَلَبَ verb/to request: suchen; verlangen, fordern, bitten um | chercher; demander, réclamer
وَقَعَ verb/to fall: fallen; geschehen, sich ereignen; sich befinden | tomber; arriver, se produire; se trouver
عَادَ verb/to return: zurückkehren, zurückkommen; wieder werden, wieder tun | revenir, retourner; redevenir, refaire
وَضَعَ verb/to put: legen, setzen, stellen; ablegen; gebären | mettre, poser, placer; déposer; accoucher
وَقَفَ verb/standstill: stehen bleiben, anhalten; stehen; zögern | s’arrêter; être debout, se tenir; hésiter
اِسْتَطَاعَ verb/to be able: können, vermögen | pouvoir, être capable de
أَتَى verb/to come: kommen; bringen; tun, begehen | venir, arriver; apporter; commettre
جَاءَ verb/to come: kommen; bringen | venir, arriver; apporter
أَحَبَّ verb/to love: lieben, mögen | aimer
حَمَلَ verb/to carry: tragen; bringen, befördern | porter; apporter, transporter
فَعَلَ verb/to do: tun, machen | faire, agir
أَصَابَ verb/to hit: treffen; zustoßen, befallen; recht haben | atteindre, toucher; frapper, affecter; avoir raison
أَدْرَكَ verb/to reach: erreichen, einholen; begreifen, erkennen | atteindre, rattraper; comprendre, se rendre compte
ذَهَبَ verb/to go: gehen, hingehen; weggehen, verschwinden | aller; s’en aller, partir; disparaître
ذَكَرَ verb/to mention: erwähnen, nennen; sich erinnern, gedenken | mentionner, citer; se rappeler
دَخَلَ verb/to enter: eintreten, hineingehen | entrer; pénétrer
زَادَ verb/to become greater: zunehmen, wachsen; vermehren, erhöhen; hinzufügen | augmenter, croître; accroître; ajouter
دَعَا verb/to call: rufen; einladen; beten, anrufen | appeler; inviter; prier, invoquer
اِحْتَاجَ verb/to need: brauchen, benötigen | avoir besoin de
ظَنَّ verb/to think: glauben, meinen, vermuten; verdächtigen | penser, croire, supposer; soupçonner
ظَهَرَ verb/to be visible: erscheinen, sich zeigen; sichtbar werden, deutlich werden | apparaître, se montrer; devenir visible, devenir évident
حَدَّثَ verb/to tell: erzählen, berichten; sprechen mit | raconter, rapporter; parler à
حَدَثَ verb/to happen: geschehen, sich ereignen, stattfinden | se produire, arriver, avoir lieu
سَلَّمَ verb/to greet: grüßen; übergeben; sich ergeben, sich fügen; bewahren | saluer; remettre, livrer; se rendre, se soumettre; préserver
تَرَكَ verb/to leave: lassen, verlassen, aufgeben; zulassen | laisser, quitter, abandonner; permettre
بَكَى verb/to cry: weinen | pleurer
جَمَعَ verb/to gather: sammeln, versammeln; vereinen; addieren | rassembler, réunir; unir; additionner
أَصْبَحَ verb/to become: werden; aufwachen | devenir; se réveiller
جَلَسَ verb/to sit: sitzen, sich setzen | s’asseoir, être assis
شَعَرَ verb/to feel: fühlen, spüren; merken, wahrnehmen | sentir, ressentir; percevoir, se rendre compte
صَنَعَ verb/to do: machen, tun; herstellen | faire; fabriquer, produire
أَخْبَرَ verb/to notify: mitteilen, berichten, informieren | informer, annoncer, raconter
قَامَ verb/to stand up: aufstehen, sich erheben; unternehmen, ausführen | se lever, se dresser; entreprendre, accomplir
مَدَّ verb/to extend: ausstrecken, ausdehnen; unterstützen, versorgen | étendre, tendre; aider, fournir
تَكَلَّمَ verb/to talk: sprechen, reden | parler
وَلَدَ verb/to bear: gebären; zeugen; hervorbringen | mettre au monde, enfanter; engendrer; produire
قَطَعَ verb/to cut: schneiden, abschneiden; unterbrechen, aufhören | couper, trancher; interrompre, cesser
وَجَبَ verb/to be necessary: nötig sein, müssen; Pflicht sein | falloir, être nécessaire; être un devoir
عَرَضَ verb/to show: zeigen, vorlegen, anbieten; vorkommen, geschehen | montrer, présenter, offrir; arriver, se produire
قَضَى verb/to decide: entscheiden, urteilen; erfüllen, ausführen; verbringen (Zeit) | décider, juger; accomplir; passer (du temps)
رَجَعَ verb/to come back: zurückkehren, zurückkommen | revenir, retourner
حَسَّ verb/to feel: fühlen, spüren; wahrnehmen | sentir; percevoir
فَكَّرَ verb/to think: denken, nachdenken, überlegen | penser, réfléchir
وَهَبَ verb/to grant: schenken, geben, gewähren | donner, offrir, accorder
وَصَلَ verb/to arrive: ankommen, erreichen | arriver, parvenir à
أَقْبَلَ verb/to draw near: sich nähern, herankommen; sich zuwenden, sich widmen | s’approcher, arriver; se tourner vers, se consacrer à
رَدَّ verb/to return: zurückgeben, zurückbringen; antworten, erwidern; abwehren | rendre, ramener; répondre; repousser
تَحَرَّكَ verb/to move: sich bewegen; aufbrechen | bouger, se mouvoir; partir
أَلْقَى verb/to throw: werfen; vorschlagen; vortragen | jeter, lancer; proposer; prononcer (un discours)
رَضِيَ verb/to be pleased: zufrieden sein; einverstanden sein, billigen | être satisfait, être content; accepter, approuver
خَافَ verb/to fear: fürchten, Angst haben | craindre, avoir peur
ظَلَّ verb/to remain: bleiben; weiterhin tun | rester; continuer à
مَرَّ verb/to pass: vorbeigehen, vorübergehen; vergehen | passer; s’écouler
صَدَقَ verb/truth: die Wahrheit sagen; aufrichtig sein; sich bewahrheiten | dire la vérité; être sincère; se révéler vrai
نَزَلَ verb/to descend: hinabsteigen, herunterkommen; absteigen, sich aufhalten | descendre; s’arrêter, loger
اِتَّبَعَ verb/to follow: folgen, befolgen; verfolgen | suivre; poursuivre
دَرَى verb/to know: wissen, kennen | savoir
فَهِمَ verb/to understand: verstehen, begreifen | comprendre, saisir
أَمَرَ verb/to order: befehlen, anordnen; beauftragen | ordonner, commander; charger, confier
اِنْطَلَقَ verb/to set out: aufbrechen, losgehen, loslaufen; frei sein | partir, se mettre en route, s’élancer; être libre
مَلِك noun/king: König, Herrscher | roi, souverain
مَاء noun/water: Wasser; Flüssigkeit, Saft | eau; liquide, jus
إِنْسَان noun/human: Mensch | être humain, homme
اِسْم noun/name: Name; Ansehen, Ruf; Nomen, Substantiv | nom; réputation, renom; nom, substantif
فَارِس noun/horseman: Reiter; Ritter; Held | cavalier; chevalier; héros
قَدَم noun/foot: Fuß; Schritt | pied; pas
قَمَر noun/moon: Mond; Satellit | lune; satellite
شَهْر noun/month: Monat; Neumond | mois; nouvelle lune
طِفْل noun/child: Kind | enfant
زَوْج noun/spouse: Ehemann, Gatte; Ehefrau; Paar | mari, époux; épouse; paire, couple
ضَرْب noun/beating: Schlagen, Schlag; Art, Sorte | coup, action de battre; sorte, genre
رَأَى verb/perceive with: sehen; meinen, der Ansicht sein | voir; penser, être d’avis
عَمِلَ verb/to work: arbeiten; tun, machen | travailler; faire
جَرَى verb/as a river: laufen, rennen; fließen; geschehen | courir; couler; se passer
أَصْغَى verb/to listen: zuhören, lauschen | écouter, prêter l’oreille
تَعَالَى verb/to rise: erhaben sein („الله تعالى“: Gott, der Erhabene); steigen | être sublime (« الله تعالى » : Dieu le Très-Haut); s’élever
صَبِيّ noun/boy: Junge, Knabe | garçon, jeune garçon
ذَكَر noun/male: männliches Wesen, Männchen; Mann | mâle; homme
صُعُود noun/climbing: Aufstieg, Steigen | montée, ascension
غَابَ verb/to be absent: abwesend sein, fehlen; verschwinden; untergehen (Sonne) | être absent; disparaître; se coucher (soleil)
عَجَزَ verb/incapable: unfähig sein, nicht können; schwach sein | être incapable de, ne pas pouvoir; être faible
رَفَعَ verb/to lift: heben, hochheben; erhöhen | lever, soulever; élever
بَارِد adj/cold: kalt, kühl; fade, geistlos | froid; fade, sans esprit
تَارَة noun/a time: Mal („تارة … وتارة“: bald …, bald …) | fois (« تارة … وتارة » : tantôt … tantôt)
تَارَةً adv/sometimes: manchmal; einmal, bald | parfois; tantôt
عَرَب noun/Arabs: Araber | Arabes
دِينَار noun/dinar: Dinar | dinar
كَلْب noun/dog: Hund | chien
تَاجِر noun/merchant: Händler, Kaufmann | marchand, commerçant
كَوْكَب noun/star: Stern; Planet | étoile, astre; planète
أَمَل noun/hope: Hoffnung, Erwartung | espoir, espérance
فَتًى noun/male adolescent: junger Mann, Jüngling; Diener | jeune homme, garçon; serviteur
فَتَحَ verb/to open: öffnen; erobern; beginnen | ouvrir; conquérir; commencer
أَذًى noun/injury: Schaden, Leid; Ärger, Belästigung | tort, mal; gêne, désagrément
خَلَقَ verb/to create: erschaffen, schaffen; formen | créer; former
خَلْق noun/creation: Schöpfung, Erschaffung; Geschöpfe; Menschen, Leute | création; créatures; gens
خُلُق noun/natural disposition: Charakter, Wesen; Moral, Sitten | caractère, nature; morale, mœurs
أَخْلَاق noun/morals: Moral, Sitten, Ethik; Charakter | morale, mœurs, éthique; caractère
حَدَّقَ verb/to stare: anstarren, starren | fixer du regard, regarder fixement
أُمَّة noun/community: Volk, Nation; Gemeinschaft | nation, peuple; communauté
مَدَنِيّ adj/urban: städtisch; zivilisiert; bürgerlich, zivil | urbain, citadin; civilisé; civil
فَتْح noun/opening: Öffnung, Öffnen; Eroberung, Sieg | ouverture; conquête, victoire
تَمَام noun/completeness: Vollständigkeit, Gesamtheit; Vollkommenheit | totalité, intégralité; perfection
مُنْذُ conj: seit, seitdem | depuis, depuis que
مُنْذُ prep: seit; vor (mit einer Zeitspanne) | depuis; il y a (avec une durée)
مَحَاسِن noun/good qualities: gute Eigenschaften, Vorzüge; Reize | qualités, mérites; charmes
تَنَاوَلَ verb/to reach one: nehmen, ergreifen; essen, zu sich nehmen; behandeln (ein Thema) | prendre, saisir; manger; traiter (un sujet)
تَنَاوُل noun/verbal noun: Einnehmen (von Speisen), Essen; Verstehen | prise (de nourriture), consommation; compréhension
أَقَامَ verb/to raise, to lift: errichten, aufstellen; sich aufhalten, bleiben, wohnen; veranstalten | dresser, établir; séjourner, demeurer; organiser
اِمْتِدَاد noun/extension: Ausdehnung, Erstreckung | étendue, extension
رَحْمَة noun/instance noun: Barmherzigkeit, Erbarmen; Mitleid | miséricorde, pitié; compassion
صَلَاة noun/prayer: Gebet; rituelles Gebet im Islam | prière; prière rituelle de l’islam
قَدَّمَ verb/to introduce: anbieten, vorlegen; vorstellen; vorausschicken, vorziehen | présenter, offrir; avancer, mettre devant
قَدِمَ verb/to return: ankommen, kommen; zurückkehren | arriver, venir; revenir
سَنَة noun/year: Jahr | année, an
عَدَلَ verb/to act justly: gerecht sein, gerecht handeln | être juste, agir avec justice
عَدُلَ verb/to be just: gerecht sein | être juste
سَارَ verb/to step along: gehen, fahren, reisen; sich verhalten; funktionieren, laufen | marcher, aller, voyager; se conduire; fonctionner
تَبَيَّنَ verb/to be or become apparent: klar werden, sich zeigen; erkennen; prüfen | apparaître, devenir clair; discerner; vérifier
`
const KIND = { prep: /^prep/, conj: /^conj/, part: /^part/, pron: /^pron/, det: /^(?:art|det)/, num: /^num/, adj: /^adj/, verb: /^verb/, noun: /^noun/, intj: /^intj|^interj/, adv: /^adv/, name: /^proper/ }
const all = { de: [], fr: [] }
for (const line of LINES.trim().split('\n')) {
    const [, w, kind, sign, de, fr] = /^(\S+) (\w+)(?:\/(.+?))?: (.+?) \| (.+)$/.exec(line)
    for (const [into, t] of [['de', de], ['fr', fr]]) if (t !== '=') all[into].push({ w, sign, test: KIND[kind], s: t.split('; ').map(t => ({ t })) })
}
/** The meanings of a little word, if they are written here. */
export const little = (into, e) => all[into].find(o => o.w === e.w && o.test.test(e.p) && (!o.sign || e.s.some(m => m.t.includes(o.sign))))?.s
