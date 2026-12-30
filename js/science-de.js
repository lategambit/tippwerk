// Wissenschaftliche Grundlagen von Tippwerk: Lernprinzipien und eine ehrliche Einordnung von 100 WPM.
// Reine Daten (kein DOM, kein Speicher). Belege, Zahlen und Einschränkungen stehen ausführlich in
// dev/science-notes.md.
//
// strength: 'stark'    = mehrere gute Studien, robust, direkt aufs Tippen bezogen
//           'mittel'   = solide Belege, aber indirekt (andere Aufgaben), nur Zusammenhänge oder wenige Studien
//           'begrenzt' = Einzelbefunde, umstritten oder vor allem begründete Annahme
//
// Reihenfolge: Die ersten drei Prinzipien erklären den Tagesplan (für die Karte "Warum so?").

export const PRINCIPLES = [
  {
    id: 'verteilt',
    title: 'Kurz und täglich',
    text: 'Wer jeden Tag ein bisschen übt, lernt pro Übungsstunde mehr als jemand, der selten und lange übt. In einer Studie zum Tippenlernen war eine Stunde pro Tag am effizientesten, zweimal zwei Stunden pro Tag am wenigsten. Spannend: Die Ein-Stunden-Gruppe fand ihr Training am wenigsten angenehm. Kürzere Einheiten als eine Stunde wurden dort nicht getestet.',
    applied: 'Dein Tagesplan dauert 10, 15, 20 oder 30 Minuten, Standard sind 15. Lieber jeden Tag 15 Minuten als einmal pro Woche zwei Stunden. Die Serie zeigt dir, ob du dranbleibst.',
    source: 'Baddeley & Longman (1978), Ergonomics 21(8); Donovan & Radosevich (1999), Journal of Applied Psychology 84(5)',
    strength: 'mittel',
  },
  {
    id: 'meisterschaft',
    title: 'Erst sicher, dann neu',
    text: 'Beim Lernen nach dem Meisterschaftsprinzip geht es erst weiter, wenn das Bisherige sitzt. In Schule und Studium führte das in vielen Studien zu besseren Prüfungsergebnissen, besonders bei Schwächeren. Für das Tippen selbst gibt es dazu keine eigene Studie. Das Prinzip passt aber, weil neue Tasten auf den alten aufbauen.',
    applied: 'Der Tagesplan geht erst zur nächsten Einheit, wenn der Test der aktuellen Einheit mindestens 2 Sterne hat (mindestens 94 % Genauigkeit und das Tempoziel). Bis dahin wiederholst du die Lektionen mit den wenigsten Sternen. Die Kurskarte kannst du trotzdem frei benutzen.',
    source: 'Bloom (1968), Learning for Mastery, Evaluation Comment 1(2); Kulik, Kulik & Bangert-Drowns (1990), Review of Educational Research 60(2)',
    strength: 'mittel',
  },
  {
    id: 'wiederholen',
    title: 'Altes immer wieder auffrischen',
    text: 'Was man nicht mehr übt, wird langsamer: Ohne Training verloren Lernende in einer Studie nach einigen Monaten rund 30 % ihres Tempos. Laborstudien zu Bewegungsabläufen zeigen außerdem: Gemischtes Üben fühlt sich schwerer an, wird aber oft besser behalten als immer nur eine Sache am Stück.',
    applied: 'Der Tagesplan beginnt mit einer Wiederholung früher gelernter Tasten, gemischt und mit deinen schwächeren Tasten häufiger. So bleiben alte Tasten frisch, während neue dazukommen.',
    source: 'Baddeley & Longman (1978), Ergonomics 21(8); Shea & Morgan (1979), Journal of Experimental Psychology: Human Learning and Memory 5(2)',
    strength: 'mittel',
  },
  {
    id: 'schlaf',
    title: 'Neues über Nacht sacken lassen',
    text: 'In einer bekannten Studie tippten Leute eine geübte Fingerfolge nach einer Nacht Schlaf etwa 20 % schneller, nach gleich langer Wachzeit nicht. Spätere Auswertungen vieler Studien zeigen aber: Ein großer Teil davon lässt sich mit Müdigkeit am Ende des Trainings und mit der Tageszeit erklären. Wie viel der Schlaf selbst bringt, ist umstritten.',
    applied: 'Höchstens eine neue Einheit pro Tag (in den Einstellungen abschaltbar). Das ist eine vorsichtige Entscheidung: Neues bekommt Zeit, und das tägliche Üben mit Pausen ist ohnehin gut belegt.',
    source: 'Walker et al. (2002), Neuron 35(1); Pan & Rickard (2015), Psychological Bulletin 141(4)',
    strength: 'begrenzt',
  },
  {
    id: 'gezielt',
    title: 'Gezielt an Schwächen arbeiten',
    text: 'Am meisten bringt Üben, das genau dort ansetzt, wo es noch hakt, mit sofortiger Rückmeldung. Fachleute nennen das gezieltes Üben (deliberate practice). Es erklärt aber nur einen Teil der Unterschiede zwischen Menschen, nicht alles. Beim Tippen zeigt eine große Studie: Bei Schnellen laufen vor allem Buchstabenpaare mit verschiedenen Fingern flüssig, bei Langsamen hakt es genau dort.',
    applied: 'Tippwerk misst jede Taste und jedes Buchstabenpaar. Dein Plan enthält Übungen für die Tasten und Paare, bei denen du am meisten Fehler machst oder am längsten brauchst, meist in echten Wörtern.',
    source: 'Ericsson, Krampe & Tesch-Römer (1993), Psychological Review 100(3); Macnamara, Hambrick & Oswald (2014), Psychological Science 25(8); Dhakal et al. (2018), CHI',
    strength: 'mittel',
  },
  {
    id: 'woerter',
    title: 'In Wörtern denken, nicht in Buchstaben',
    text: 'Geübte tippen echte Wörter viel schneller als Buchstabensalat. Man erklärt das damit, dass sie ganze Wörter als Einheit abrufen. Ihre Augen sind dabei einige Zeichen voraus und bereiten die nächsten Anschläge vor. Kann man nicht vorauslesen, bricht das Tempo stark ein. Das ist seit Jahrzehnten gut belegt.',
    applied: 'Sobald genug Tasten da sind, übst du mit echten Wörtern und Sätzen. In der Tempo-Phase trainierst du rund 200 sehr häufige deutsche Wörter (eine eigene Auswahl), bis sie wie von selbst laufen. Der Text steht immer zeilenweise da, damit du vorauslesen kannst.',
    source: 'Salthouse (1986), Psychological Bulletin 99(3); Yamaguchi & Logan (2014), Journal of Experimental Psychology: Human Perception and Performance 40(2)',
    strength: 'stark',
  },
  {
    id: 'blind',
    title: 'Augen auf den Text, nicht auf die Tasten',
    text: 'Wer blind tippt, schaut nur etwa 20 % der Zeit auf die Tastatur, andere etwa 40 %. Am Anfang ist Hinsehen aber schneller. Das ist ein Grund, warum viele nach einem Kurs wieder ins Hinschauen zurückfallen. In einer Studie brauchten Lernende rund 8 Stunden, bis sie blind wieder so schnell waren wie vorher mit Hinsehen.',
    applied: 'Tippwerk zeigt die Tastatur auf dem Bildschirm, damit dein Blick oben beim Text bleibt. Schau nicht auf die echten Tasten, auch wenn es am Anfang langsamer ist. Die ersten Stunden sind die schwersten.',
    source: 'Feit, Weir & Oulasvirta (2016), CHI; Yechiam, Erev, Yehene & Gopher (2003), Human Factors 45(4)',
    strength: 'mittel',
  },
  {
    id: 'hilfen',
    title: 'Hilfen nach und nach weglassen',
    text: 'Wer bei jedem Versuch genau gesagt bekommt, was zu tun ist, verlässt sich darauf und lernt weniger selbstständig. So lautet eine bekannte Idee aus der Bewegungsforschung (Guidance-Hypothese). Neuere Auswertungen vieler Studien finden den Vorteil von weniger Rückmeldung allerdings nicht verlässlich. Die Belege sind also schwach, die Idee ist aber plausibel.',
    applied: 'Sitzt jedes Zeichen einer Übung sicher (mindestens 40 Treffer und höchstens 4 % Fehler je Taste), blendet Tippwerk Tastatur und Hände aus. Bei einem Fehler erscheinen sie kurz mit der richtigen Taste. Über einen Knopf holst du sie jederzeit zurück.',
    source: 'Salmoni, Schmidt & Walter (1984), Psychological Bulletin 95(3); Winstein & Schmidt (1990), Journal of Experimental Psychology: Learning, Memory, and Cognition 16(4); McKay et al. (2022), Psychology of Sport and Exercise 61',
    strength: 'begrenzt',
  },
  {
    id: 'tempo',
    title: 'Knapp über dem Wohlfühltempo, aber sauber',
    text: 'In einer Studie mit Studierenden waren die schneller, die sich im Alltag bewusst um Tempo bemühten, vor allem wenn sie auch einen Tippkurs gemacht hatten. Trainingsforscher empfehlen, so zu üben, dass es fordert, aber nicht überfordert. Wie viel schneller als bequem ideal ist, hat beim Tippen aber niemand gemessen. Gut belegt ist: Schnelle Tipper machen weniger Fehler, und jede Korrektur kostet Zeit.',
    applied: 'In der Tempo-Phase läuft ein Schrittmacher etwa 10 bis 15 % über deinem aktuellen Schnitt. Dazu kommen Blöcke, in denen nur sauberes Schreiben zählt. Der genaue Abstand ist eine begründete Annahme, kein Messergebnis.',
    source: 'Keith & Ericsson (2007), Journal of Experimental Psychology: Applied 13(3); Guadagnoli & Lee (2004), Journal of Motor Behavior 36(2); Dhakal et al. (2018), CHI',
    strength: 'begrenzt',
  },
  {
    id: 'rollover',
    title: 'Überlappend tippen (Rollover)',
    text: 'Schnelle Tipper drücken oft schon die nächste Taste, bevor sie die vorige losgelassen haben. In einer Studie mit über 168.000 Leuten taten das die meisten der Schnellsten bei 40 bis 70 % ihrer Anschläge, die Langsamsten kaum (unter 10 %). Das hängt stark mit dem Tempo zusammen. Ob man Rollover gezielt üben sollte, ist nicht untersucht. Vermutlich entsteht es von selbst, wenn Abläufe sitzen.',
    applied: 'Tippwerk misst deinen Rollover-Anteil und zeigt ihn auf der Tempo-Seite. Er ist ein Zeichen für flüssige Abläufe, kein Ziel, das du erzwingen musst.',
    source: 'Dhakal, Feit, Kristensson & Oulasvirta (2018), Observations on Typing from 136 Million Keystrokes, CHI',
    strength: 'mittel',
  },
  {
    id: 'messen',
    title: 'Messen statt raten',
    text: 'Fortschritt beim Üben folgt meist einer Kurve: Am Anfang geht es schnell voran, später immer langsamer. Forscher beschreiben das oft mit einem Potenzgesetz. Bei einzelnen Menschen passt diese Kurve aber nicht immer genau, und Phasen ohne sichtbaren Fortschritt kommen vor. Eine Prognose aus deinen Tests ist deshalb nur eine grobe Schätzung.',
    applied: 'Ab Einheit 4 machst du jeden Tag gleich nach dem Aufwärmen einen 1-Minuten-Test, also immer unter ähnlichen Bedingungen. Daraus zeichnet Tippwerk deine Fortschrittskurve. Ein geschätztes Datum für dein nächstes Ziel gibt es erst mit Tests, die alle Buchstaben enthalten, und wenn sich deine Übungszeit seitdem etwa verdoppelt hat. Auch dann ist es keine Garantie.',
    source: 'Newell & Rosenbloom (1981), Cognitive Skills and Their Acquisition; Heathcote, Brown & Mewhort (2000), Psychonomic Bulletin & Review 7(2)',
    strength: 'mittel',
  },
];

export const SPEED_FACTS = {
  summary: '100 WPM sind ein hohes Ziel, das nur wenige erreichen. Ob und wann du es schaffst, kann niemand sicher vorhersagen. Tippwerk zeigt dir deshalb eine Schätzung aus deinen eigenen Tests, kein Versprechen.',
  items: [
    {
      text: 'In der bisher größten Tipp-Studie (rund 169.000 Freiwillige, meist jung und am Tippen interessiert) lag der Schnitt bei etwa 52 WPM.',
      source: 'Dhakal, Feit, Kristensson & Oulasvirta (2018), CHI',
    },
    {
      text: 'Die schnellsten 10 % lagen dort über etwa 78 WPM, im Mittel bei rund 90 WPM. Die Allerschnellsten kamen auf 120 WPM und mehr.',
      source: 'Dhakal et al. (2018), CHI',
    },
    {
      text: 'Wie viele über 100 WPM schaffen, steht nicht in der Studie. Aus ihren Mittelwerten und Streuungen ergibt sich grob geschätzt etwa 1 von 100.',
      source: 'Eigene Überschlagsrechnung nach Dhakal et al. (2018)',
    },
    {
      text: '100 WPM heißt 500 Anschläge pro Minute (ein Wort zählt als 5 Anschläge), also im Schnitt alle 0,12 Sekunden eine Taste. So kurz waren die Abstände bei den schnellsten 10 % der Studie.',
      source: 'Dhakal et al. (2018), CHI',
    },
    {
      text: 'Geübte Schreibkräfte an der Schreibmaschine schafften in klassischen Studien meist etwa 55 bis 75 WPM.',
      source: 'Salthouse (1986), Psychological Bulletin 99(3); Dhakal et al. (2018), CHI',
    },
    {
      text: 'Zehn Finger allein machen nicht schnell: In einer Studie waren geübte Selbstlerner im Schnitt genauso schnell wie Zehnfingerschreiber. Den Unterschied machten feste Finger für jede Taste, ruhige Hände und vorausschauende Bewegungen. Genau das baut das Zehnfingersystem von Anfang an auf.',
      source: 'Feit, Weir & Oulasvirta (2016), CHI',
    },
    {
      text: 'Ein Kurs allein reicht nicht: Am schnellsten waren in einer Studie die, die einen Tippkurs gemacht hatten und sich auch im Alltag bewusst um Tempo bemühten.',
      source: 'Keith & Ericsson (2007), Journal of Experimental Psychology: Applied 13(3)',
    },
    {
      text: 'Wie lange der Weg von null bis 100 WPM dauert, hat keine Studie sauber gemessen. Bekannt ist: Nach rund 8 Stunden Kurs tippten Lernende blind etwa so schnell wie vorher mit Hinsehen, um 20 WPM. Für Profi-Tempo nennt die Fachliteratur Hunderte Stunden gezielten Trainings.',
      source: 'Yechiam et al. (2003), Human Factors 45(4); Feit, Weir & Oulasvirta (2016), CHI',
    },
    {
      text: 'Zum Einordnen: 100 Stunden Übung sind bei 15 Minuten am Tag gut 13 Monate, bei 30 Minuten gut 6 Monate.',
      source: 'Einfache Rechnung',
    },
    {
      text: 'Werte aus verschiedenen Tests sind nur grob vergleichbar. Die große Studie ließ kurze Sätze erst lesen und dann tippen. Tippwerk zählt netto, also nur richtige Zeichen, in fortlaufendem Text.',
      source: 'Dhakal et al. (2018), CHI',
    },
  ],
};
