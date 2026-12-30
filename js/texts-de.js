// Selbst geschriebene deutsche Übungstexte für Tippwerk.
// SENTENCES: einzelne Sätze (30 bis 110 Zeichen), PARAGRAPHS: längere Absätze (450 bis 800 Zeichen).
// Der Generator filtert nach erlaubten Zeichen; die Gruppen sind nur zur Übersicht sortiert.
// Nie verwenden: Tottasten (^ ´ `), typografische Anführungszeichen, Gedankenstriche,
// Auslassungszeichen, geschützte Leerzeichen, Zeilenumbrüche, doppelte Leerzeichen.
// Prüfung: node dev/check-texts.mjs

export const SENTENCES = [
  // Nur Buchstaben a bis z, Großbuchstaben, Komma und Punkt (passt ab der Großschreibung).
  'Am Morgen trinke ich einen Tee und lese in Ruhe die Zeitung.',
  'Der Wind weht kalt, aber die Sonne scheint hell am Himmel.',
  'Wir haben heute in der Schule ein neues Thema angefangen.',
  'Nach dem Training ist das ganze Team immer sehr hungrig.',
  'Meine Schwester spielt jeden Abend eine Stunde Klavier.',
  'Im Herbst werden die Tage kurz und die Abende lang.',
  'Der Zug nach Hamburg steht seit einer halben Stunde vor dem Bahnhof.',
  'Mein Laptop startet langsam, deshalb mache ich mir einen Kaffee.',
  'Die Suppe schmeckt besser, wenn man etwas Pfeffer dazugibt.',
  'Unser Lehrer hat die Klassenarbeit schon korrigiert.',
  'Das Konzert war laut, bunt und einfach wunderbar.',
  'In der Altstadt gibt es viele kleine Lokale mit gutem Essen.',
  'Es hat die ganze Nacht geregnet, deshalb sind die Wege nass.',
  'Sie arbeitet in einem Labor und testet neue Materialien.',
  'Ich habe mein Handy heute zu Hause liegen lassen.',
  'Der Hund wartet jeden Mittag geduldig am Gartentor.',
  'Mit einer guten Playlist geht das Lernen viel leichter.',
  'Beim Kochen hilft mir mein Bruder, er schneidet die Zwiebeln.',
  'Die Bibliothek bleibt am Montag den ganzen Tag geschlossen.',
  'Der Himmel ist klar, und man kann viele Sterne sehen.',
  'Mein Opa hat als junger Mann auf einem Schiff gearbeitet.',
  'Die neue App zeigt dir, wann der Bus kommt.',
  'Am Strand bauen die Kinder eine riesige Burg aus Sand.',
  'Heute Abend kochen wir Nudeln mit Tomaten und frischem Basilikum.',
  'Der Schnee liegt so hoch, dass die Schule ausfallen muss.',
  'Wer viel liest, kennt mit der Zeit immer mehr Begriffe.',
  'Die Mannschaft hat das Spiel in der letzten Minute gewonnen.',
  'Ich schreibe mir alle Termine in einen kleinen Kalender.',
  'Im Park spielen Kinder Fangen, und die Eltern sitzen auf der Bank.',
  'Der Bahnhof ist voll, denn heute beginnen die Ferien.',
  'Unsere Nachbarin hat einen Garten voller Rosen.',
  'Am Abend wird es kalt, also nimm lieber eine Jacke mit.',
  'Er hat sich ein altes Fahrrad gekauft und selbst repariert.',
  'Die Pizza kommt frisch aus dem Ofen und duftet herrlich.',
  'Wenn der Akku leer ist, lade ich das Handy in der Pause auf.',
  'Mein Freund wohnt in einer kleinen Stadt am Meer.',
  'In den Ferien haben wir eine Radtour entlang der Elbe gemacht.',
  'Sie hat den Test bestanden und freut sich riesig.',
  'Im Winter trinken wir abends gern einen warmen Kakao.',
  'Die Kollegin bringt jeden Freitag einen Kuchen mit zur Arbeit.',
  'Die Katze liegt den ganzen Tag faul in der Sonne.',
  'Morgen schreiben wir einen Test in Mathe, also lerne ich heute.',
  'Im Urlaub haben wir jeden Abend am Hafen gegessen.',
  'Der Fernseher bleibt aus, denn wir spielen lieber Karten.',
  'Das Programm speichert deine Daten automatisch in der Cloud.',
  'Mein Vater pflanzt im Garten Kartoffeln, Bohnen und Salat.',
  'Ein guter Freund hilft dir auch dann, wenn es schwierig wird.',
  'Der Wald ist still, nur ein Specht klopft an einen Baum.',
  'Im Kino lief ein spannender Film, den alle sehen wollten.',
  'Die Band probt jeden Dienstag im Keller der Schule.',
  'Das Meeting beginnt gleich, bitte schalte deine Kamera ein.',
  'Mein Bruder will Pilot werden und lernt deshalb viel Physik.',
  'Sie packt den Koffer, denn morgen geht es nach Italien.',
  'Am Ende ist nur wichtig, dass du dein Bestes gegeben hast.',
  'Wir warten an der Haltestelle, aber der Bus kommt nicht.',
  'Der Koch probiert die Sauce und gibt noch etwas Salz dazu.',
  'Ich lerne jeden Tag zehn Minuten, damit ich besser tippen kann.',
  'Die Stadt plant einen neuen Radweg entlang des Flusses.',
  'Wer ruhig und locker tippt, macht meist weniger Fehler.',
  'Wenn wir morgen frei haben, fahren wir mit dem Zug in die Berge und wandern zu einer alten Burg.',
  'Unsere Lehrerin zeigt uns, wie man ein Referat plant und vor der Klasse sicher spricht.',
  'Im Sommer sitzen wir abends lange im Garten, essen Melonen und reden, bis es dunkel wird.',

  // Mit Umlauten und ß.
  'Über den Dächern der Altstadt kreisen am Abend die Möwen.',
  'Die Straße vor unserer Schule wird im Frühling neu gebaut.',
  'Mein Großvater läuft jeden Morgen fünf Kilometer durch den Wald.',
  'Äpfel, Birnen und Pflaumen wachsen bei uns im Garten.',
  'Nach dem Spiel waren alle müde, aber glücklich.',
  'Wir müssen heute früher los, weil die Brücke gesperrt ist.',
  'Der Fußball liegt noch draußen im nassen Gras.',
  'Ich hätte gern ein Brötchen mit Käse und eine heiße Schokolade.',
  'Öffne bitte das Fenster, damit frische Luft hereinkommt.',
  'Die Schüler üben für das große Konzert am Ende des Schuljahres.',
  'Im Gebirge ändert sich das Wetter oft schneller, als man denkt.',
  'Er weiß genau, wo man in dieser Stadt die beste Pizza bekommt.',
  'Die Lösung der Aufgabe war einfacher, als wir befürchtet hatten.',
  'Unser Kater schläft am liebsten auf der warmen Heizung.',
  'Auf dem Wochenmarkt gibt es frisches Gemüse direkt vom Bauernhof.',
  'Das neue Smartphone hat einen größeren Bildschirm als mein altes.',
  'Wir übernachten in einer kleinen Hütte mitten in den Bergen.',
  'Zum Frühstück gibt es Müsli mit Joghurt und frischen Früchten.',
  'Sie träumt davon, eines Tages mit dem Rucksack um die Welt zu reisen.',
  'Die Bäume im Park tragen schon die ersten grünen Blätter.',
  'Im Büro ist es ruhig, weil viele Kollegen heute im Homeoffice sind.',
  'Mein Bruder übt jeden Tag Gitarre, und es klingt immer besser.',
  'Die Prüfung dauert zwei Stunden, also bring genug Wasser mit.',
  'Ältere Menschen erzählen oft spannende Geschichten von früher.',
  'Es ist schön, abends mit Freunden am Ufer zu sitzen und zu plaudern.',
  'Für den Kuchen brauchst du Mehl, Zucker, Eier und weiche Butter.',
  'Ölfarben trocknen langsam, deshalb braucht ein Bild oft mehrere Wochen.',
  'Übermorgen fahren wir mit dem Nachtzug nach Wien.',
  'Im Zoo füttert ein Pfleger die Pinguine mit frischem Fisch.',
  'Der Lärm auf der Baustelle hört erst am späten Nachmittag auf.',
  'Meine Freundin schickt mir Grüße aus dem sonnigen Süden.',
  'Das Gewitter zog über das Tal, und es wurde plötzlich dunkel.',
  'Das Programm stürzt ab, sobald ich zu viele Fenster öffne.',
  'Im Museum hängen Gemälde, die über hundert Jahre alt sind.',
  'Nächste Woche beginnt mein Praktikum in einer Gärtnerei.',
  'Während der Sommerferien jobbt er in einer Eisdiele und spart für den Führerschein.',
  'Als wir oben auf dem Gipfel ankamen, lag unter uns ein weißes Meer aus Wolken.',

  // Mit Zahlen (die ersten 14 nur mit den Ziffern 1 bis 5).
  'Der erste Bus fährt morgens schon um 5.45 Uhr ab.',
  'Unsere Klasse hat 25 Schüler, und 12 davon spielen im Schulorchester.',
  'Das Training beginnt um 14.15 Uhr und dauert eine Stunde.',
  'Am 3. Mai feiert meine Schwester ihren 14. Geburtstag.',
  'Ein Ticket für das Konzert am Samstag kostet 45 Euro.',
  'Bis zum See sind es etwa 3,5 Kilometer, das schaffen wir zu Fuß.',
  'Der Zug aus Köln kommt auf Gleis 4 an und hat 15 Minuten Verspätung.',
  'In unserer Straße wohnen 32 Familien in 12 Häusern.',
  'Das Rezept ist für 4 Personen und braucht 125 Gramm Butter.',
  'Unsere Schule wurde vor 125 Jahren gegründet und feiert ein großes Fest.',
  'Mein Handy hat nur noch 23 Prozent Akku, das reicht bis heute Abend.',
  'Zimmer 214 liegt im 2. Stock, gleich neben dem Aufzug.',
  'Das Spiel endete 3 zu 1, und die Fans feierten bis Mitternacht.',
  'Die Wohnung liegt im 4. Stock und hat 3 Zimmer, eine Küche und ein Bad.',
  'Der höchste Berg in unserer Gegend ist nur 980 Meter hoch.',
  'Die Stadtbibliothek hat mehr als 80.000 Bücher und 600 Filme.',
  'Der Flug nach Lissabon startet um 6.50 Uhr, also stehen wir sehr früh auf.',
  'Ein Liter Milch kostet im Laden gerade 1,19 Euro.',
  'Am 9. November 1989 fiel in Berlin die Mauer.',
  'Bei 38 Grad im Schatten bleiben wir lieber im kühlen Keller.',
  'Für den Teig brauchen wir 6 Eier, 200 Gramm Zucker und 500 Gramm Mehl.',
  'Ein Marathon ist genau 42,195 Kilometer lang.',
  'Meine Cousine ist 1,86 Meter groß und spielt Basketball im Verein.',
  'Um 20 Uhr beginnt der Film, wir treffen uns um 19.45 Uhr vor dem Kino.',

  // Mit Satzzeichen ! ? : ; " ( ) '
  'Weißt du, wie spät es ist? Mein Akku ist leer.',
  'Pass auf, die Straße ist heute Morgen glatt!',
  'Hast du heute schon deine Hausaufgaben gemacht?',
  'Sie rief laut: "Wir haben gewonnen!"',
  'Das Wetter heute: sonnig, warm und fast windstill.',
  'Es regnete stundenlang; trotzdem blieb die Stimmung gut.',
  'Der Ausflug (mit Picknick am See) findet am Samstag statt.',
  'Wie geht\'s dir nach dem langen Tag?',
  'Das gibt\'s doch nicht, der Bus ist schon wieder weg!',
  'Auf dem Schild am Teich stand: "Bitte keine Enten füttern!"',
  'Kommst du mit ins Kino, oder musst du noch lernen?',
  'Achtung: Der Unterricht beginnt morgen erst um 9 Uhr.',
  'Wir brauchen drei Dinge: Zelt, Schlafsack und Taschenlampe.',
  'Mein Lieblingsfach (neben Sport) ist Biologie.',
  '"Ich bin gleich zurück", sagte er und lief zur Tür.',
  'Warum ist der Himmel blau? Das fragt sich jedes Kind einmal.',
  'Erst die Arbeit, dann das Vergnügen; so war es bei uns schon immer.',
  'Der Film (über einen jungen Koch in Paris) war besser als erwartet.',
  'Hast du die Nachricht gelesen? Das Spiel fällt heute aus!',
  'Unser Motto für diese Woche lautet: "Lieber langsam und richtig!"',
  'Ob es morgen schneit? Laut Wetterbericht ist es gut möglich.',
  'Ich habe alles dabei: Ticket, Ausweis, Ladekabel und Kopfhörer.',
  'Sie sagte leise: "Das war der schönste Tag in diesem Sommer."',
  'Kennst du den kleinen Laden an der Ecke? Dort gibt es das beste Eis.',
  'Die Regel ist einfach: Wer zuletzt kommt, spült das Geschirr.',
  'So ein Glück, wir haben\'s gerade noch zum Zug geschafft!',
  'Wohin fahrt ihr in den Ferien, ans Meer oder in die Berge?',
  'Wer hat meinen Schlüssel gesehen? Ich finde ihn nirgends!',
  'Nach dem Spiel sagte der Trainer nur: "Gut gekämpft, Leute!"',
  'Unser Hotel (direkt am Strand) hatte sogar einen kleinen Pool.',
  'Das Zimmer ist hell, ruhig und günstig; leider fehlt ein Balkon.',
  'Mama ruft aus der Küche: "Das Essen ist fertig!"',
  'Hast du\'s gehört? Morgen fällt die erste Stunde aus.',
  'Mein Tipp für die Prüfung: genug schlafen und ruhig bleiben.',

  // Mit Symbolen (sparsam): % € @ + = & # § / *
  'Heute gibt es 30 % Rabatt auf alle Jacken im Laden.',
  'Die Pizza kostet 8,50 € und das Getränk 2,90 €.',
  'Schick die Fotos bitte an lena.berg@example.com, sie sammelt alles.',
  'In Mathe lernen wir gerade, warum a + b = b + a gilt.',
  'Die Werkstatt Berg & Sohn repariert seit vielen Jahren Fahrräder.',
  'Für die Bilder der Klassenfahrt nutzen wir den Hashtag #harzreise.',
  'Laut § 3 der Hausordnung ist das Rauchen auf dem ganzen Gelände verboten.',
  'Mit dem Schülerticket kostet die Fahrt hin/zurück nur 12 €.',
  'Kurze Kopfrechnung: 12 * 4 + 6 = 54. Stimmt das?',
];

export const PARAGRAPHS = [
  // Morgen in der Stadt
  'Kurz nach sechs Uhr wacht die Stadt langsam auf. Die ersten Straßenbahnen rollen über die Gleise, und vor der Bäckerei an der Ecke bildet sich schon eine kleine Schlange. Ein Mann im Anzug trinkt im Stehen seinen Kaffee, während eine Schülerin mit großem Rucksack zum Bus rennt. Auf dem Marktplatz bauen die Händler ihre Stände auf: Gemüse, Blumen, Käse und frisches Brot. Langsam wird es heller, und die Sonne spiegelt sich in den Fenstern der alten Häuser. Wer jetzt unterwegs ist, erlebt die Stadt von ihrer ruhigsten Seite. In einer Stunde wird es hier laut und voll sein, doch noch gehört der Morgen den Frühaufstehern.',

  // Schule: Referat
  'Am Montag soll ich in Erdkunde ein Referat über Vulkane halten. Zuerst hatte ich große Angst davor, vor der ganzen Klasse zu sprechen. Dann habe ich mir einen Plan gemacht: Jeden Tag lese ich einen kurzen Text, schreibe die wichtigsten Punkte auf Karteikarten und übe den Vortrag laut vor dem Spiegel. Meine Schwester spielt das Publikum und stellt mir Fragen, die ich spontan beantworten muss. Inzwischen weiß ich, dass Vulkane nicht nur gefährlich sind, sondern auch für besonders fruchtbare Böden sorgen. Ich habe sogar ein kleines Modell aus Ton gebaut, das ich mitbringen werde. Ein bisschen nervös bin ich noch, aber mittlerweile freue ich mich fast auf meinen Auftritt.',

  // Sport: Laufen
  'Vor einem Jahr konnte ich kaum zehn Minuten am Stück laufen. Heute schaffe ich locker eine Stunde, und im Frühling möchte ich zum ersten Mal bei einem Halbmarathon starten. Das Geheimnis ist keine besondere Begabung, sondern Geduld. Ich laufe dreimal pro Woche, meistens frühmorgens, wenn die Wege im Park noch leer sind. Am Anfang bin ich viel zu schnell losgelaufen und war nach kurzer Zeit völlig erschöpft. Inzwischen achte ich auf meinen Atem und auf ein gleichmäßiges Tempo. Wichtig sind auch gute Schuhe, genug Schlaf und ausreichend Wasser. An manchen Tagen habe ich keine Lust, doch nach dem Laufen bin ich jedes Mal froh, dass ich mich aufgerafft habe.',

  // Reisen: Nachtzug
  'Mit dem Nachtzug nach Rom zu fahren, war eine der besten Ideen unseres Sommers. Wir stiegen am Abend in München ein, teilten uns ein kleines Abteil mit vier Betten und packten unser Picknick aus: Brot, Tomaten, Käse und eine große Tüte Kirschen. Draußen zogen die Berge vorbei, erst grün, dann immer dunkler, bis nur noch die Lichter einzelner Dörfer zu sehen waren. Das Schaukeln des Wagens machte uns schnell müde. Als ich am Morgen den Vorhang öffnete, sah ich Pinien, rote Dächer und einen strahlend blauen Himmel. Um 9.40 Uhr rollte der Zug in den Bahnhof Termini ein. Wir hatten kaum geschlafen, aber wir waren sofort hellwach.',

  // Natur: Herbstwald
  'Wer im Herbst durch den Wald geht, sollte sich Zeit lassen. Überall leuchten die Blätter in Gelb, Orange und Rot, und unter den Schuhen raschelt das Laub. Mit etwas Glück entdeckt man ein Eichhörnchen, das Nüsse für den Winter versteckt. Später vergisst es viele seiner Verstecke, und aus manchen Nüssen wachsen im nächsten Jahr junge Bäume. Auch Pilze gibt es jetzt in großer Zahl. Sammeln sollte man sie aber nur, wenn man sich wirklich gut auskennt; einige Arten sind sehr giftig. Am schönsten ist der Wald am frühen Morgen, wenn Nebel zwischen den Stämmen hängt und die Sonne langsam durch die Baumkronen bricht. Dann wirkt alles still und ein wenig geheimnisvoll.',

  // Technik: Smartphone
  'Unsere Großeltern mussten noch eine Telefonzelle suchen, wenn sie unterwegs jemanden anrufen wollten. Heute tragen wir einen kleinen Computer in der Hosentasche, der Fotos macht, den Weg zeigt und Nachrichten in Sekunden um die Welt schickt. Das ist praktisch, hat aber auch Nachteile. Viele Menschen schauen täglich mehrere Stunden auf ihr Display, oft ohne es zu merken. Manche Apps sind so gebaut, dass man immer weiter scrollen möchte. Es hilft, Benachrichtigungen auszuschalten und das Handy beim Lernen in einen anderen Raum zu legen. Wer ab und zu bewusst offline ist, kann sich besser konzentrieren und schläft oft ruhiger. Technik ist ein Werkzeug, und wir entscheiden selbst, wie wir es benutzen.',

  // Kochen: Pfannkuchen
  'Pfannkuchen gehören zu den einfachsten Gerichten, die man kochen kann. Für vier Portionen brauchst du 250 Gramm Mehl, einen halben Liter Milch, drei Eier und eine Prise Salz. Verrühre zuerst das Mehl mit der Milch, bis keine Klümpchen mehr zu sehen sind, und gib dann die Eier dazu. Lass den Teig etwa 15 Minuten ruhen. In der Zwischenzeit erhitzt du etwas Butter in einer Pfanne. Gib nun eine kleine Kelle Teig hinein und schwenke die Pfanne, damit sich der Teig gleichmäßig verteilt. Sobald der Rand goldbraun ist, wird der Pfannkuchen gewendet. Ob du ihn mit Apfelmus, Zucker und Zimt oder herzhaft mit Käse und Spinat isst, entscheidest du selbst. Guten Appetit!',

  // Musik: Band
  'Seit drei Monaten probe ich mit meinen Freunden in einer kleinen Band. Lukas sitzt am Schlagzeug, Mira singt, Jonas spielt Bass, und ich bin für die Gitarre zuständig. Unser Proberaum ist eigentlich die Garage von Miras Eltern, die zum Glück viel Geduld mit uns haben. Am Anfang klang alles ziemlich chaotisch, weil jeder in seinem eigenen Tempo gespielt hat. Inzwischen hören wir besser aufeinander und haben sogar zwei eigene Lieder geschrieben. Das erste handelt von einem verpassten Bus, das zweite von einem Sommer am See. Im Dezember dürfen wir beim Schulfest auftreten. Bis dahin proben wir jeden Freitag, oft so lange, bis Miras Mutter an das Garagentor klopft und "Feierabend!" ruft.',

  // Wetter: Gewitter
  'Der Wetterbericht hatte nur leichte Schauer angekündigt, doch am Nachmittag wurde der Himmel plötzlich fast schwarz. Innerhalb weniger Minuten frischte der Wind auf, Mülltonnen kippten um, und die ersten schweren Tropfen klatschten auf den Asphalt. Dann krachte der erste Donner so laut, dass die Fensterscheiben zitterten. Die Leute auf der Straße flüchteten in Hauseingänge und Geschäfte. Ein Gewitter entsteht, wenn warme, feuchte Luft schnell nach oben steigt und dort abkühlt. Dabei bilden sich riesige Wolken, in denen sich elektrische Spannung aufbaut. Nach einer halben Stunde war alles vorbei. Die Sonne kam wieder heraus, die Luft roch frisch, und über den Dächern stand ein leuchtender Regenbogen.',

  // Freundschaft
  'Meine beste Freundin Selin und ich kennen uns seit der ersten Klasse. Damals hat sie mir auf dem Schulhof ihr halbes Pausenbrot geschenkt, weil ich meins zu Hause vergessen hatte. Seitdem haben wir fast alles zusammen erlebt: den ersten Tag am Gymnasium, peinliche Momente beim Tanzkurs und lange Abende, an denen wir über Gott und die Welt geredet haben. Natürlich streiten wir uns manchmal, zum Beispiel, wenn eine von uns zu spät kommt. Aber wir vertragen uns immer schnell wieder. Letzten Sommer ist Selin mit ihrer Familie in eine andere Stadt gezogen. Jetzt telefonieren wir jeden Sonntag und schreiben uns fast täglich. Sie sagt immer: "Echte Freundschaft hält auch über viele Kilometer."',

  // Arbeit: Praktikum
  'In den Herbstferien habe ich zwei Wochen lang ein Praktikum in einer Schreinerei gemacht. Der Arbeitstag begann jeden Morgen um 7.30 Uhr, was für mich ziemlich früh war. Zuerst durfte ich nur zuschauen und die Werkstatt aufräumen. Nach ein paar Tagen zeigte mir der Meister, wie man Holz richtig misst, sägt und schleift. Am Ende habe ich ein kleines Regal aus Eiche gebaut, das jetzt in meinem Zimmer hängt. Besonders beeindruckt hat mich, wie genau man arbeiten muss: Schon ein Millimeter zu viel kann dazu führen, dass zwei Teile nicht zusammenpassen. Ich weiß noch nicht, welchen Beruf ich später wählen werde, aber ich habe gemerkt, wie viel Spaß es macht, etwas mit den eigenen Händen herzustellen.',

  // Stadtleben: Radfahren
  'Immer mehr Menschen fahren in der Stadt mit dem Fahrrad zur Arbeit oder zur Schule. Das hat viele Vorteile: Man steht nicht im Stau, spart Geld für Benzin oder Tickets und bewegt sich ganz nebenbei. Viele Städte bauen deshalb neue Radwege und mehr Abstellplätze (vor allem an Bahnhöfen). Trotzdem ist nicht alles perfekt. An manchen Kreuzungen wird es eng, und nicht jeder Autofahrer achtet auf Radfahrer. Ein Helm, helle Kleidung und ein gutes Licht sind daher wichtig, besonders im Winter, wenn es früh dunkel wird. Wer sein Rad regelmäßig pflegt, die Kette ölt und den Luftdruck prüft, hat lange Freude daran. Und wer einmal an einem sonnigen Morgen am Stau vorbeigerollt ist, möchte so schnell nicht mehr zurück.',

  // Tippen lernen
  'Zehn Finger auf der Tastatur zu benutzen, fühlt sich am Anfang ungewohnt an. Viele schauen lieber auf die Tasten und tippen mit zwei oder drei Fingern, weil das zunächst schneller geht. Doch wer das Zehnfingersystem übt, wird nach einigen Wochen deutlich sicherer. Jeder Finger hat seinen festen Bereich, und die Hände kehren immer wieder zur Grundstellung zurück: links auf A, S, D und F, rechts auf J, K, L und Ö. Die kleinen Erhebungen auf F und J helfen dabei, die richtige Position ohne Hinsehen zu finden. Wichtig ist, dass du zuerst auf Genauigkeit achtest und erst dann auf das Tempo. Schon zehn Minuten am Tag reichen, wenn du regelmäßig übst. Irgendwann denkst du nicht mehr an die Tasten, sondern nur noch an deine Gedanken.',

  // Reisen: Nordseeinsel
  'Unser Ausflug zu einer kleinen Nordseeinsel begann mit einer Wattwanderung. Bei Ebbe zieht sich das Wasser so weit zurück, dass man stundenlang über den feuchten Meeresboden laufen kann. Unsere Führerin erklärte uns, warum man das niemals allein tun sollte: Die Flut kommt schneller, als man denkt, und Nebel kann die Sicht in wenigen Minuten verschlechtern. Wir sahen Wattwürmer, kleine Krebse und Muscheln in allen Größen. Am Nachmittag radelten wir über die Insel, an Dünen und einem alten Leuchtturm vorbei. Autos gibt es dort fast keine, und die Luft schmeckt nach Salz. Abends saßen wir am Hafen, aßen Fischbrötchen und sahen zu, wie die Sonne glutrot im Meer versank.',
];
