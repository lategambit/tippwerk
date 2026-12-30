// Häufige deutsche Wörter (Substantive großgeschrieben). Der Generator filtert nach gelernten Tasten.
const RAW = `
das als da dass falls Fall lass all Aal Saal Kalk Skala Salsa Ass Aas Fass lad sag lag half Hals Glas Gas Gala Saga Hall
ja kahl Haff Hag Hagel Schal Schlaf schlaff Flasche Lasche Kasse Masse
der die ein eine einer eines einem einen es ist sie sei sind hier wie wir ihr ich mich dich sich mir dir nie lies fiel lief Kiel Seide ideal Eis elf
leid leise heil Heide Eile eilig Seil Teil teile Feile hilf Hilfe Kiefer lade lege liege legal fidel Kegel Gelee Esel heikel fies
Fee See Allee Idee Diele Fliege dieses jede jeder jedes ihre seine diese alle alles gibt Feige Geige Seife Kissen Riese Wiese
selig ledig Ehe Ehre leer Lehre Lehrer Heer Hase Haken Segel Siegel Kiesel Feld Felge Geld Gelder Held Helden Hefe Klee Fehde
der den dem des das daher deshalb doch dort drei dürfen durch eben ebenso echt ehrlich eigen eigentlich einfach einmal endlich
erst erste fast fern fest flach frei fremd früh gar gern genau gerade gestern gleich groß gut halb hart heiß heute hoch hell
immer jetzt jung kalt kaum klar klein kurz lang laut leicht lieb links los manchmal mehr meist morgen müde nah nett neu nicht noch
nun nur oben oder oft ohne rechts ruhig schnell schon sehr selten sicher spät still stark stolz süß tief toll trotzdem über unten
viel vielleicht voll vor wann warm warum was weit weil wenig wer wieder wirklich wo wohl ziemlich zu zuerst zurück zusammen zwei
ab an auf aus bei bis für gegen hinter in mit nach neben seit um unter von während wegen zwischen und aber denn sondern also
ob wenn weil damit obwohl bevor nachdem sobald solange seitdem bereits sogar etwa außerdem dann danach dabei dafür dagegen
haben hat hatte hatten habe sein bin bist war waren werden wird wurde wurden kann können konnte muss müssen musste soll sollen
will wollen wollte mag möchte darf dürfen gehen geht ging kommen kommt kam sehen sieht sah sagen sagt sagte machen macht machte
geben gibt gab nehmen nimmt nahm finden findet fand denken denkt dachte wissen weiß wusste stehen steht stand liegen liegt lag
bleiben bleibt blieb heißen heißt hieß halten hält hielt laufen läuft lief lesen liest las schreiben schreibt schrieb sprechen spricht
fragen fragt fragte spielen spielt spielte lernen lernt lernte arbeiten arbeitet leben lebt glauben glaubt zeigen zeigt bringen bringt
brachte führen führt tragen trägt trug fahren fährt fuhr fallen fällt helfen hilft half kennen kennt kannte nennen nennt rufen ruft
setzen setzt legen legt hören hört gehören folgen folgt warten wartet suchen sucht zahlen zahlt kaufen kauft verkaufen schicken
öffnen öffnet schließen schließt beginnen beginnt begann enden endet tippen tippt üben übt treffen trifft traf schlafen schläft
essen isst aß trinken trinkt trank kochen kocht backen backt waschen wäscht putzen ändern ändert wählen wählt zählen zählt
fühlen fühlt hoffen hofft lachen lacht weinen singen singt tanzen tanzt malen malt bauen baut wohnen wohnt reisen reist fliegen fliegt
schwimmen springen rennen rennt werfen wirft fangen fängt ziehen zieht drücken drückt schieben klettern wandern feiern feiert
erklären erklärt erzählen erzählt verstehen versteht vergessen vergisst erinnern erreichen erreicht entscheiden gewinnen verlieren
benutzen benutzt brauchen braucht passen passt prüfen prüft planen plant sparen spart teilen teilt tauschen sammeln sortieren
Haus Hand Kind Mann Frau Tag Jahr Zeit Welt Leben Auge Kopf Herz Weg Wort Name Stadt Land Schule Arbeit Freund Freundin
Abend Morgen Nacht Woche Monat Stunde Minute Sekunde Uhr Datum Frage Antwort Fehler Ziel Spiel Sport Ball Tor Team Liga
Auto Bahn Bus Zug Rad Fahrrad Straße Platz Park Wald Baum Blatt Blume Gras Feld Berg See Meer Fluss Insel Strand Sand Sonne
Mond Stern Himmel Wolke Regen Schnee Wind Wetter Luft Feuer Wasser Erde Stein Eis Glas Holz Papier Buch Heft Stift Tisch Stuhl
Bett Tür Fenster Wand Boden Dach Zimmer Küche Bad Garten Hof Keller Treppe Lampe Licht Bild Foto Film Musik Lied Ton Klang
Tastatur Taste Finger Daumen Zeile Text Satz Seite Brief Karte Liste Zahl Ziffer Punkt Komma Linie Kreis Form Farbe Rot Blau Grün
Gelb Schwarz Weiß Grau Hund Katze Pferd Vogel Fisch Maus Hase Kuh Schaf Ziege Huhn Ente Bär Wolf Fuchs Löwe Tiger Affe Igel
Brot Butter Käse Milch Kaffee Tee Saft Apfel Birne Banane Kirsche Erdbeere Tomate Gurke Salat Suppe Nudel Reis Pizza Kuchen Zucker
Salz Pfeffer Ei Fleisch Wurst Essen Hunger Durst Geld Preis Euro Laden Markt Kasse Bank Post Paket Arzt Ärztin Lehrer Lehrerin
Schüler Schülerin Klasse Note Prüfung Test Aufgabe Hausaufgabe Pause Ferien Urlaub Reise Koffer Ticket Hotel Zelt Kamera Handy
Computer Bildschirm Maus Kabel Akku Strom Netz Seite Datei Ordner Programm Spiele Kurs Lektion Übung Tempo Rekord Punkte Level
Gruppe Familie Vater Mutter Eltern Bruder Schwester Sohn Tochter Oma Opa Onkel Tante Baby Leute Mensch Menschen Kopf Hals Arm Bein
Fuß Knie Rücken Bauch Nase Mund Ohr Haar Zahn Stimme Gefühl Freude Angst Glück Mut Ruhe Kraft Idee Plan Grund Sache Teil Stück
Ende Anfang Mitte Seite Ecke Rand Kante Ort Raum Rest Paar Hälfte Menge Gruppe Art Weise Fall Moment Augenblick Zukunft Gegenwart
Geschichte Sprache Deutsch Englisch Mathe Physik Chemie Biologie Kunst Erdkunde Politik Natur Technik Energie Klima Umwelt
Gymnasium System Rhythmus Typ Pony Hobby Party Yoga Taxi Text Hexe Boxen Quelle Qual Quiz Quark extra exakt fix mixen Max Lexikon
Jacke Hose Hemd Schuh Schuhe Mütze Schal Rock Kleid Tasche Brille Uhr Ring Kette Schlüssel Messer Gabel Löffel Teller Tasse
gelb grün blau rot weiß schwarz grau bunt hell dunkel leise laut alt neu jung schön hässlich gut schlecht richtig falsch wichtig
leicht schwer einfach schwierig billig teuer reich arm voll leer offen geschlossen sauber schmutzig nass trocken weich glatt rund
kurz lang breit schmal dick dünn hoch niedrig nah fern früh spät schnell langsam warm kalt heiß kühl frisch müde wach froh traurig
böse lieb nett freundlich ehrlich klug dumm lustig ernst ruhig wild sanft frech mutig stolz fleißig faul bereit fertig sicher stark
lieber besser beste mehr meisten weniger größer kleiner älter jünger länger kürzer schneller langsamer höher tiefer
`;

const UNIQUE = [...new Set(RAW.split(/\s+/).filter(Boolean))];
export const WORDS = UNIQUE;
