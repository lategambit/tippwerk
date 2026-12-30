# Tippwerk – Studiengrundlagen

Grundlage für `js/science-de.js` (PRINCIPLES, SPEED_FACTS). Zu jeder Behauptung: Quelle mit DOI oder URL, Befund, Evidenzstärke und Einschränkungen.

## Legende Evidenzstärke (wie in `science-de.js`)

| Stufe | Bedeutung |
|---|---|
| stark | mehrere gute Studien oder Metaanalysen, robust, direkt aufs Tippen bezogen |
| mittel | solide Belege, aber indirekt (andere Aufgaben), nur korrelativ oder wenige Tipp-Studien |
| begrenzt | Einzelbefunde, umstrittene Befunde oder vor allem begründete Designannahme |

---

## 1. Verteiltes Üben (Prinzip `verteilt`, Stärke: mittel)

**Behauptung:** Kurze tägliche Einheiten sind pro Übungsstunde effizienter als lange, gehäufte Einheiten.

**Baddeley, A. D. & Longman, D. J. A. (1978).** The influence of length and frequency of training session on the rate of learning to type. *Ergonomics, 21*(8), 627–635. DOI: [10.1080/00140137808931764](https://doi.org/10.1080/00140137808931764) (PDF: https://www.gwern.net/doc/psychology/spaced-repetition/1978-baddeley.pdf)

- Design: 4 Gruppen à 18 Postangestellte (12 Postmen, 6 PHG), ohne Schreibmaschinen- oder Tasteninstrument-Erfahrung, zufällig zugeteilt. Material: alphanumerische Postleitzahl-Codes auf einer (modifizierten) Schreibmaschine. Pläne: 1×1 h, 2×1 h, 1×2 h, 2×2 h pro Tag, 5 Tage/Woche.
- Zeit bis zum Beherrschen der ganzen Tastatur (Mittel, tatsächliche Stunden; Tabelle 1): 1×1 h ≈ 34,9 h, 2×1 h ≈ 42,6 h, 1×2 h ≈ 43,2 h, 2×2 h ≈ 49,7 h. Der schnellste Teilnehmer der 2×2-Gruppe war langsamer als der langsamste der 1×1- und 1×2-Gruppe.
- Tempo nach nominal 60 h (richtige Anschläge/Min., Tabelle 2, Reihenfolge 1×1, 2×1, 1×2, 2×2): ca. 79,3 / 73,4 / 71,1 / 66,8. Signifikanter Haupteffekt Sitzungslänge (1 h besser als 2 h, p < .01), kleinerer Effekt Häufigkeit (1×/Tag besser als 2×/Tag, p = .05).
- Nach 80 h (ohne 1×1-Gruppe): 2×1 h 89,4; 1×2 h 82,8; 2×2 h 77,6. Die 1×1-Gruppe war nach 60 h schneller und genauer als die 2×2-Gruppe nach 80 h.
- Nicht korrigierte Fehler nach 60 h: 1,09 / 1,14 / 1,41 / 2,06 % (2×2 signifikant am schlechtesten).
- Behalten: Nachtest nach 1, 3 oder 9 Monaten ohne Übung: ca. 30 % Tempoverlust nach 9 Monaten, nach den ersten 3 Monaten kaum weiterer Verlust.
- Subjektiv: Die 1×1-Gruppe war am wenigsten zufrieden (lernte aber am effizientesten). Die Autoren warnen ausdrücklich davor, Trainingspläne nach Zufriedenheit zu wählen.
- **Einschränkungen:** Kürzeste getestete Sitzung = 1 Stunde; über 10–30 Minuten sagt die Studie nichts direkt. Kalenderzeit: Die 1×1-Gruppe brauchte 12 Wochen für 60 h, die 2×2-Gruppe 3 Wochen (pro Kalendertag kommt man mit mehr Übung natürlich weiter). Code-Material statt Fließtext, Schreibmaschine, kleine Gruppen, 1978.

**Donovan, J. J. & Radosevich, D. J. (1999).** A meta-analytic review of the distribution of practice effect: Now you see it, now you don't. *Journal of Applied Psychology, 84*(5), 795–805. DOI: [10.1037/0021-9010.84.5.795](https://doi.org/10.1037/0021-9010.84.5.795)

- 63 Studien, 112 Effektstärken, mittleres d ≈ 0,46 zugunsten verteilten Übens; Effekt größer bei einfachen motorischen Aufgaben, kleiner bei komplexen.

**Bewertung:** Der Abstandseffekt ist allgemein sehr robust; für das Tippen gibt es aber im Kern eine direkte Studie mit 1–2-Stunden-Sitzungen. Daher "mittel".

---

## 2. Meisterschaftslernen (Prinzip `meisterschaft`, Stärke: mittel)

**Behauptung:** Erst weitermachen, wenn das Bisherige sicher sitzt.

- **Bloom, B. S. (1968).** Learning for mastery. *Evaluation Comment, 1*(2), 1–12 (UCLA, kein DOI). Theoretische Grundlage.
- **Kulik, C.-L. C., Kulik, J. A. & Bangert-Drowns, R. L. (1990).** Effectiveness of mastery learning programs: A meta-analysis. *Review of Educational Research, 60*(2), 265–299. DOI: [10.3102/00346543060002265](https://doi.org/10.3102/00346543060002265). 108 kontrollierte Evaluationen; positive Effekte auf Prüfungsleistungen (College, High School, obere Grundschule); stärker bei schwächeren Lernenden; mehr Zeitaufwand; selbstgesteuerte Varianten senken im College die Abschlussquote.
- **Slavin, R. E. (1987).** Mastery learning reconsidered. *Review of Educational Research, 57*(2), 175–213. DOI: [10.3102/00346543057002175](https://doi.org/10.3102/00346543057002175). Kritik: deutlich kleinere Effekte unter realistischen Bedingungen, kaum Effekt auf standardisierte Tests.
- **Einschränkungen:** Schulisches, überwiegend kognitives Lernen, nicht Tippen. Übertragung aufs Tippen ist eine Analogie (neue Tasten bauen auf alten auf). Kein Hinweis, dass die Schwelle "2 Sterne" (94 % + Tempoziel) optimal ist.

---

## 3. Wiederholung und gemischtes Üben (Prinzip `wiederholen`, Stärke: mittel)

- **Vergessen beim Tippen:** Baddeley & Longman (1978), siehe oben: ca. 30 % Tempoverlust nach Monaten ohne Übung.
- **Shea, J. B. & Morgan, R. L. (1979).** Contextual interference effects on the acquisition, retention, and transfer of a motor skill. *Journal of Experimental Psychology: Human Learning and Memory, 5*(2), 179–187. DOI: [10.1037/0278-7393.5.2.179](https://doi.org/10.1037/0278-7393.5.2.179). Klassischer Laborbefund: Gemischtes (zufälliges) Üben verschlechtert die Leistung während des Übens, verbessert aber Behalten und Transfer gegenüber geblocktem Üben.
- **Einschränkungen:** Der Kontextinterferenz-Effekt ist im Labor gut repliziert, in angewandten Settings oft kleiner oder uneinheitlich. Für Tipp-Wiederholungen nicht direkt geprüft. Die Formulierung in der UI lautet deshalb "oft besser behalten".

---

## 4. Schlaf und Konsolidierung (Prinzip `schlaf`, Stärke: begrenzt)

**Behauptung (vorsichtig):** Neues braucht Zeit; höchstens eine neue Einheit pro Tag ist eine vorsichtige Designentscheidung.

- **Walker, M. P., Brakefield, T., Morgan, A., Hobson, J. A. & Stickgold, R. (2002).** Practice with sleep makes perfect: Sleep-dependent motor skill learning. *Neuron, 35*(1), 205–211. DOI: [10.1016/S0896-6273(02)00746-8](https://doi.org/10.1016/S0896-6273(02)00746-8). Fingertipp-Aufgabe (Fünfer-Sequenz, 30-s-Durchgänge): nach einer Nacht Schlaf ca. 20 % schneller ohne Genauigkeitsverlust, nach gleich langer Wachzeit kein signifikanter Gewinn; Zusammenhang mit Stadium-2-Schlaf spät in der Nacht.
- **Walker, M. P., Brakefield, T., Hobson, J. A. & Stickgold, R. (2003).** Dissociable stages of human memory consolidation and reconsolidation. *Nature, 425*(6958), 616–620. DOI: [10.1038/nature01930](https://doi.org/10.1038/nature01930). Stufenmodell: Stabilisierung im Wachzustand, Verbesserung im Schlaf, Reaktivierung macht Gedächtnis wieder anfällig.
- **Stickgold, R. & Walker, M. P. (2005).** Memory consolidation and reconsolidation: what is the role of sleep? *Trends in Neurosciences, 28*(8), 408–415. DOI: [10.1016/j.tins.2005.06.004](https://doi.org/10.1016/j.tins.2005.06.004). Im Text: Stabilisierung der Fingersequenz-Aufgabe über ca. 6 Stunden Wachzeit; Störung durch eine konkurrierende Aufgabe in den ersten Stunden berichtet, "although others have failed to reproduce this effect".
- **Rickard, T. C., Cai, D. J., Rieth, C. A., Jones, J. & Ard, M. C. (2008).** Sleep does not enhance motor sequence learning. *Journal of Experimental Psychology: Learning, Memory, and Cognition, 34*(4), 834–842. DOI: [10.1037/0278-7393.34.4.834](https://doi.org/10.1037/0278-7393.34.4.834). Nach Kontrolle von Störfaktoren (Mittelung, Ermüdung/reaktive Hemmung, Tageszeit) kein Schlafvorteil.
- **Pan, S. C. & Rickard, T. C. (2015).** Sleep and motor learning: Is there room for consolidation? *Psychological Bulletin, 141*(4), 812–834. DOI: [10.1037/bul0000009](https://doi.org/10.1037/bul0000009). Metaanalyse (34 Artikel, 88 Gruppen, 1.296 Personen): großer Gewinn nach Schlaf, kleinerer nach Wachzeit, aber starke Moderatoren (Mittelung von Prä-Post-Werten, aufgebaute reaktive Hemmung im Training, Testzeitpunkt, Trainingsdauer); nach Berücksichtigung kein Beleg, dass Schlaf das Lernen verbessert. Kritik von Adi-Japha & Karni (2016), Antwort Rickard & Pan (2017).
- **Bewertung:** Ob Schlaf motorisches Sequenzlernen aktiv verbessert, ist ungeklärt. Die Regel "eine neue Einheit pro Tag" ist durch diese Literatur nicht belegt, sondern eine vorsichtige Annahme, die gut zum verteilten Üben passt. Die UI sagt das so.
- **Nebenbefund mit praktischer Bedeutung:** Leistung am Ende eines langen Übungsblocks unterschätzt das Gelernte (reaktive Hemmung/Ermüdung). Relevant für den Zeitpunkt des Tagestests.

---

## 5. Gezieltes Üben / Deliberate Practice (Prinzip `gezielt`, Stärke: mittel)

- **Ericsson, K. A., Krampe, R. T. & Tesch-Römer, C. (1993).** The role of deliberate practice in the acquisition of expert performance. *Psychological Review, 100*(3), 363–406. DOI: [10.1037/0033-295X.100.3.363](https://doi.org/10.1037/0033-295X.100.3.363). Theorie: Expertise entsteht vor allem durch gezieltes, anstrengendes, auf Schwächen ausgerichtetes Üben mit Rückmeldung; Belege aus (rückblickend geschätzten) Übungsstunden von Musikstudierenden.
- **Macnamara, B. N., Hambrick, D. Z. & Oswald, F. L. (2014).** Deliberate practice and performance in music, games, sports, education, and professions: A meta-analysis. *Psychological Science, 25*(8), 1608–1618. DOI: [10.1177/0956797614535810](https://doi.org/10.1177/0956797614535810). Gezieltes Üben erklärte 26 % der Leistungsunterschiede bei Spielen, 21 % Musik, 18 % Sport, 4 % Bildung, unter 1 % Berufe. Fazit der Autoren sinngemäß: wichtig, aber weniger wichtig als behauptet.
- **Macnamara, B. N. & Maitra, M. (2019).** The role of deliberate practice in expert performance: revisiting Ericsson, Krampe & Tesch-Römer (1993). *Royal Society Open Science, 6*(8), 190327. DOI: [10.1098/rsos.190327](https://doi.org/10.1098/rsos.190327). Replikation: Effekt vorhanden, aber deutlich kleiner als im Original.
- **Keith, N. & Ericsson, K. A. (2007).** A deliberate practice account of typing proficiency in everyday typists. *Journal of Experimental Psychology: Applied, 13*(3), 135–145. DOI: [10.1037/1076-898X.13.3.135](https://doi.org/10.1037/1076-898X.13.3.135) (Preprint: https://www.humanw.tu-darmstadt.de/media/orgpsy/keithericsson2007_preprint.pdf). Tipp-spezifisch: 60 Studierende mit mehrjähriger Erfahrung; Tempo (netto) bei sinnvollem Text M = 33,0 WPM (SD 9,7), bei sinnlosem Material 23,8 WPM (SD 8,1). Gesamtmenge bisherigen Tippens sagte Tempo bei sinnvollem Text vorher (β = .37); Tapping und Zahlen-Symbol-Test nicht signifikant. Selbstberichtetes Tempoziel im Alltag korrelierte mit Tempo (r = .44, sinnvoller Text); Interaktion Kurs × Tempoziel: Bei Kursbesuchern starker Zusammenhang (β ≈ .73), ohne Kurs nicht signifikant. Kurs allein hatte keinen Haupteffekt.
- **Dhakal et al. (2018)** (Details in Abschnitt 9): IKI von Einhand- und Handwechsel-Bigrammen korreliert mit WPM um r ≈ −0,7, von Buchstabenwiederholungen nur r = −0,32. Langsame tippen Doppelbuchstaben sehr schnell, nutzen Handwechsel aber schlecht; bei Schnellen ist es umgekehrt.
- **Einschränkungen:** Tipp-Belege korrelativ (Querschnitt, Selbstauskunft, kleine Stichprobe). Dass das gezielte Üben langsamer Bigramme schneller macht, ist plausibel, aber nicht experimentell geprüft.

---

## 6. Wörter als Einheiten, Vorauslesen (Prinzip `woerter`, Stärke: stark)

**Salthouse, T. A. (1986).** Perceptual, cognitive, and motoric aspects of transcription typing. *Psychological Bulletin, 99*(3), 303–319. DOI: [10.1037/0033-2909.99.3.303](https://doi.org/10.1037/0033-2909.99.3.303) (PDF: https://uva.theopenscholar.com/files/vcap/files/perceptual_cognitive_and_motoric_aspects_of_transcription_typing_8.pdf)

Übersicht über 29 Phänomene, hier die verwendeten (Nummern wie im Artikel):

1. Tippen ist schneller als Wahlreaktionen: Median-IKI 177 ms beim Abschreiben vs. 560 ms bei einer Zwei-Wahl-Reaktionsaufgabe (dieselben Personen). Erklärung: überlappende Verarbeitung.
2. Zwei Stichproben geübter Typisten: 60 bzw. 55 WPM netto (Lesen: ca. 250 WPM).
4. Zufällig angeordnete Wörter werden fast so schnell getippt wie sinnvoller Text ("extremely robust").
5. Je zufälliger die Buchstabenfolgen, desto langsamer.
6. Eingeschränkte Vorschau bremst stark (bei Buchstabe-für-Buchstabe-Vorlage wird Tippen zu einer Folge von Reaktionszeiten).
7. Handwechsel schneller als gleiche Hand: bei durchschnittlichen Typisten 30–60 ms.
8. Häufige Buchstabenpaare werden schneller getippt.
10. Erster Anschlag eines Wortes ca. 20 % langsamer (Wortanfangseffekt).
15. Auge-Hand-Spanne 3–7 Zeichen bei durchschnittlichen bis sehr guten Typisten (Augen ca. 5 Zeichen voraus).
16. Spanne kleiner bei sinnlosem Material (3,45 vs. 1,75 Zeichen).
23. Bigramme mit zwei Händen oder zwei Fingern verbessern sich mit Können stärker als Ein-Finger-Bigramme.
25. Streuung der Anschlagsabstände sinkt mit Können (Interquartilsabstand korreliert −.69 mit Tempo).
26. Auge-Hand-Spanne wächst mit Können (r = .51; etwa 1 Zeichen mehr je 20 WPM).

**Yamaguchi, M. & Logan, G. D. (2014).** Pushing typists back on the learning curve: Revealing chunking in skilled typewriting. *Journal of Experimental Psychology: Human Perception and Performance, 40*(2), 592–612. DOI: [10.1037/a0033809](https://doi.org/10.1037/a0033809). Verwürfelte Buchstaben in Wörtern verhindern Chunking und werfen Geübte zurück; Chunking in Wahrnehmung, Kurzzeitgedächtnis und Bewegungsplanung.

**Keith & Ericsson (2007):** 33,0 vs. 23,8 WPM bei sinnvollem vs. sinnlosem Material (siehe oben).

- **Bewertung:** Die Phänomene sind über Jahrzehnte repliziert und tipp-spezifisch: "stark". Dass ein Drill der 200 häufigsten Wörter besonders effizient ist, ist eine Folgerung daraus, nicht separat geprüft.
- **Einschränkung:** Viele Befunde stammen aus der Schreibmaschinen-Ära; der Handwechselvorteil ist auf modernen Tastaturen kleiner (5–20 ms, Dhakal et al. 2018; Feit et al. 2016).

---

## 7. Blick auf den Bildschirm, nicht auf die Tasten (Prinzip `blind`, Stärke: mittel)

**Feit, A. M., Weir, D. & Oulasvirta, A. (2016).** How we type: Movement strategies and performance in everyday typing. *Proceedings of CHI 2016*, 4262–4273. DOI: [10.1145/2858036.2858233](https://doi.org/10.1145/2858036.2858233) (PDF: https://userinterfaces.aalto.fi/how-we-type/resources/HowWeType_CHI16.pdf)

- 30 Alltagstipper (34–79 WPM), Motion Capture + Eye-Tracking; 43 % hatten Zehnfingersystem gelernt.
- Tempo: Zehnfinger 57,8 WPM vs. andere 58,9 WPM (n. s.); Fehlerquote 0,98 % vs. 0,72 %.
- Blick: Anteil der Zeit auf der Tastatur 0,20 (Zehnfinger) vs. 0,41 (andere); Blickwechsel pro Satz 0,92 vs. 1,20.
- Finger: 8,5 vs. 6,2. Entropie der Finger-Tasten-Zuordnung 0,26 vs. 0,38 (Zehnfinger konsistenter).
- Vorbereitung: Abstand des ausführenden Fingers zur Zieltaste beim vorigen Anschlag 1,94 cm vs. 2,41 cm.
- Drei Prädiktoren hohen Tempos (für beide Gruppen): eindeutige Finger-Tasten-Zuordnung, Vorbereitung kommender Anschläge, wenig globale Handbewegung.
- Einleitung: Das System sei schnell erlernbar, "requires deliberate training of hundreds of hours" bis zu den in der Literatur berichteten Raten (mit Verweis auf Schneider 1985 und Yechiam et al. 2003). Nur 3 von 30 übten bewusst, alle drei Zehnfingerschreiber.
- **Einschränkungen:** n = 30, niemand über 80 WPM, Querschnitt. Zeigt: Zehnfinger ist nicht automatisch schneller; der Vorteil liegt in Blickführung und Konsistenz.

**Yechiam, E., Erev, I., Yehene, V. & Gopher, D. (2003).** Melioration and the transition from touch-typing training to everyday use. *Human Factors, 45*(4), 671–684. DOI: [10.1518/hfes.45.4.671.27085](https://doi.org/10.1518/hfes.45.4.671.27085) (PDF: https://yeldad.net.technion.ac.il/files/2016/12/type.pdf)

- 22 Studierende; vor dem Training: mit Hinsehen 18,4 WPM, blind 8,1 WPM. Nach dem Kurs blind 21,1 WPM. Im Mittel ca. 8 h Training (SD ca. 3 h), bis blind schneller als vorher mit Hinsehen.
- These "Melioration": Weil Hinsehen kurzfristig schneller ist, fallen Lernende im Alltag dahin zurück. Eine Zusatzaufgabe auf dem Bildschirm (macht Hinschauen auf den Bildschirm attraktiver) verbesserte Blindschreiben um ca. 25 % (Ende) bzw. 30 % (2 Wochen später); im Transfertest schrumpfte der Vorteil auf ca. 10 %.
- **Einschränkungen:** kleine Stichprobe; zitiert Baddeley & Longman für den Rückfall nach dem Training.

---

## 8. Hilfen ausblenden / Guidance-Hypothese (Prinzip `hilfen`, Stärke: begrenzt)

- **Salmoni, A. W., Schmidt, R. A. & Walter, C. B. (1984).** Knowledge of results and motor learning: A review and critical reappraisal. *Psychological Bulletin, 95*(3), 355–386. DOI: [10.1037/0033-2909.95.3.355](https://doi.org/10.1037/0033-2909.95.3.355). Übersicht; formuliert die Guidance-Hypothese: Häufige Rückmeldung hilft beim Üben, kann aber Abhängigkeit erzeugen; Lernen muss in späteren Tests ohne Rückmeldung gemessen werden.
- **Winstein, C. J. & Schmidt, R. A. (1990).** Reduced frequency of knowledge of results enhances motor skill learning. *Journal of Experimental Psychology: Learning, Memory, and Cognition, 16*(4), 677–691. DOI: [10.1037/0278-7393.16.4.677](https://doi.org/10.1037/0278-7393.16.4.677). Laborbewegungsaufgabe; schrittweise reduzierte Rückmeldung (ca. 50 %) führte zu besserem verzögertem Behalten als Rückmeldung nach jedem Versuch.
- **McKay, B., Hussien, J., Vinh, M.-A., Mir-Orefice, A., Brooks, H. & Ste-Marie, D. M. (2022).** Meta-analysis of the reduced relative feedback frequency effect on motor learning and performance. *Psychology of Sport and Exercise, 61*, 102165. DOI: [10.1016/j.psychsport.2022.102165](https://doi.org/10.1016/j.psychsport.2022.102165). Große Heterogenität, hohe Unsicherheit, kein signifikanter Effekt reduzierter Rückmeldefrequenz zu irgendeinem Zeitpunkt.
- **Bewertung:** Für das Ausblenden einer Bildschirmtastatur gibt es keine direkte Studie; es ist eine Analogie zur (wackligen) Guidance-Hypothese. Positiv: Eine Bildschirmtastatur hält den Blick oben (vgl. Yechiam et al. 2003), ist also anfangs vermutlich eher nützlich als schädlich. "begrenzt".

---

## 9. Große Tippdaten, Rollover, Fehler (Prinzipien `rollover`, `tempo`, `gezielt`; SPEED_FACTS)

**Dhakal, V., Feit, A. M., Kristensson, P. O. & Oulasvirta, A. (2018).** Observations on typing from 136 million keystrokes. *Proceedings of CHI 2018*, Paper 646. DOI: [10.1145/3173574.3174220](https://doi.org/10.1145/3173574.3174220) (PDF: https://www.pokristensson.com/pubs/DhakalEtAlCHI2018.pdf, Daten: https://userinterfaces.aalto.fi/136Mkeystrokes/)

- Stichprobe: 168.960 Freiwillige (von ca. 406.000 Startenden), 136.857.600 Anschläge, ca. 810 Anschläge pro Person. Alter M = 24,5 (75 % zwischen 11 und 30), 68 % USA, 72 % hatten einen Tippkurs gemacht, 98 % QWERTY. Aufgabe: 15 englische Sätze (max. 70 Zeichen), jeden Satz erst lesen und einprägen, dann so schnell und genau wie möglich tippen.
- WPM = Länge des getippten Strings (5 Zeichen = 1 Wort) / Zeit vom ersten bis letzten Anschlag.
- Tempo: M = 51,56 WPM (SD 20,20), leicht rechtsschief (Schiefe 0,513). Schnellste erreichen "120 WPM or more".
- "Fast" = oberste 10 % (über ca. 78 WPM): M = 89,56 WPM (SD 9,53), IKI 121,7 ms (SD 12), Rollover 49,9 %. "Slow" = unterste 10 % (unter ca. 26 WPM): 20,9 WPM, IKI 481 ms, Rollover 7,6 %.
- Mit Kurs vs. ohne: 54,35 vs. 49,00 WPM (d = 0,27, klein).
- IKI insgesamt M = 238,7 ms, Untergrenze ca. 60 ms; IKI korreliert r = −0,84 mit WPM. Tastendruckdauer ca. 116 ms, kaum unterschiedlich.
- Fehler: nicht korrigierte Fehler 1,17 % (schnelle 0,71 %, langsame 1,78 %), Korrekturen 6,3 % der Tastendrücke (schnelle 3,4 %, langsame 9,05 %), KSPC 1,17 (schnelle 1,10). WPM korreliert mit KSPC r = −0,40; Substitutionsfehler am stärksten (r = −0,45).
- Selbstberichtete Fingerzahl korreliert r = 0,38 mit WPM (nichtlinear); schnelle 8,4 vs. langsame 5,3 Finger.
- Bigramme: Handwechsel bei schnellen, trainierten und untrainierten Typisten 5–20 ms schneller als Einhand-Bigramme, bei langsamen umgekehrt (20–28 ms langsamer). Wiederholungen bei Langsamen über 150 ms schneller als andere Bigramme, bei Schnellen 20–40 ms langsamer.
- Rollover-Quote = Anteil der Anschläge, bei denen die vorige Taste noch gedrückt ist. M = 25 % (SD 17), r = 0,73 mit WPM; die meisten schnellen 40–70 %; Überlappung im Schnitt 30 ms, bis 100 ms; Trainierte ca. 5 Prozentpunkte mehr. Auftreten unabhängig davon, ob jemand Zehnfinger schreibt.
- Autoren-Vorschlag (ungeprüft): Übungen könnten Rollover gezielt trainieren.
- **Einschränkungen:** Selbstselektion (am Tippen interessiert), englische Sätze, kurze eingeprägte Sätze (Vorschau unbegrenzt, vermutlich höhere Werte als Fließtext mit Lesen), Gerätemix (Desktop/Laptop), Messgenauigkeit ca. 10–15 ms, alles korrelativ.

---

## 10. Tempo knapp über dem Wohlfühltempo, Plateaus (Prinzip `tempo`, Stärke: begrenzt)

- **Keith & Ericsson (2007):** Tempoziel im Alltag hängt mit Tempo zusammen (siehe Abschnitt 5). Korrelativ.
- **Guadagnoli, M. A. & Lee, T. D. (2004).** Challenge point: A framework for conceptualizing the effects of various practice conditions in motor learning. *Journal of Motor Behavior, 36*(2), 212–224. DOI: [10.3200/JMBR.36.2.212-224](https://doi.org/10.3200/JMBR.36.2.212-224). Theoretischer Rahmen: optimale Schwierigkeit hängt vom Können ab; mehr Schwierigkeit kann Übungsleistung senken und Lernen fördern. Keine Tipp-Daten.
- **Schrittmacher:** Keine der hier genannten Quellen testet Tippen mit einem Schrittmacher bei +x %.
- **Plateaus:** Bryan & Harter (1897/1899, Telegrafie) beschrieben Plateaus. **Keller, F. S. (1958).** The phantom plateau. *Journal of the Experimental Analysis of Behavior, 1*(1), 1–13. DOI: [10.1901/jeab.1958.1-1](https://doi.org/10.1901/jeab.1958.1-1) **Gray, W. D. & Lindstedt, J. K. (2017).** Plateaus, dips, and leaps: Where to look for inventions and discoveries during skilled performance. *Cognitive Science, 41*(7), 1838–1870. DOI: [10.1111/cogs.12412](https://doi.org/10.1111/cogs.12412): Einbrüche können Ausprobieren neuer Methoden anzeigen, Sprünge deren Übernahme.
- **Bewertung:** Die +10–15 % des Schrittmachers sind eine begründete Designannahme. Dass Fehler Zeit kosten und Schnelle weniger Fehler machen, ist gut belegt (korrelativ, Dhakal et al. 2018). Die UI sagt das ausdrücklich.

---

## 11. Lernkurve und Prognose (Prinzip `messen`, Stärke: mittel)

- **Newell, A. & Rosenbloom, P. S. (1981).** Mechanisms of skill acquisition and the law of practice. In J. R. Anderson (Hrsg.), *Cognitive Skills and Their Acquisition* (S. 1–55). Hillsdale, NJ: Erlbaum. Kein DOI; Neuauflage bei Routledge (https://www.taylorfrancis.com/books/9781315712796/chapters/10.4324/9781315712796-11). Potenzgesetz des Übens: Zeit pro Durchgang sinkt als Potenzfunktion der Übungsmenge; Chunking-Erklärung.
- **Heathcote, A., Brown, S. & Mewhort, D. J. K. (2000).** The power law repealed: The case for an exponential law of practice. *Psychonomic Bulletin & Review, 7*(2), 185–207. DOI: [10.3758/BF03212979](https://doi.org/10.3758/BF03212979). 40 Datensätze, 7.910 Lernreihen, 475 Personen, 24 Experimente: In **nicht gemittelten** Daten passte eine Exponentialfunktion immer besser; das Potenzgesetz ist zum Teil ein Artefakt der Mittelung. Vorschlag: APEX-Funktion.
- **Folgen für Tippwerk:** WPM ∝ 1/IKI, eine Potenzfunktion für die Zeit pro Anschlag ergibt also auch eine Potenzfunktion für WPM; das Modell `wpm = a·min^b` ist mit Newell & Rosenbloom vereinbar. Für eine einzelne Person ist die Extrapolation aber unsicher: Eine Exponentialfunktion würde auf ein Plateau zulaufen, das Potenzgesetz steigt (langsam) weiter. Prognosen weit über die vorhandenen Daten hinaus sind deshalb grob und müssen als Schätzung gekennzeichnet sein.
- **Rechenbeispiel zur Empfindlichkeit:** Bei 50 WPM nach 50 Übungsstunden braucht man bis 100 WPM das 2^(1/b)-fache der Übungszeit: b = 0,5 → 200 h, b = 0,4 → ca. 283 h, b = 0,3 → ca. 504 h. Kleine Unterschiede im geschätzten Exponenten verdoppeln die Prognose.

---

## 12. Wie selten sind 100+ WPM? Wie lange dauert der Weg? (SPEED_FACTS)

**Was belegt ist:**

| Gruppe | Tempo | Quelle |
|---|---|---|
| 168.960 Online-Freiwillige (kurze eingeprägte Sätze) | M = 51,6 WPM, SD 20,2; oberste 10 % ab ca. 78 WPM (M 89,6); Schnellste 120+ | Dhakal et al. 2018 |
| 30 Alltagstipper (Labor) | 34–79 WPM, M ca. 58 | Feit et al. 2016 |
| 60 Studierende mit Jahren Erfahrung | 33,0 WPM netto (sinnvoller Text) | Keith & Ericsson 2007 |
| Geübte Typisten (Schreibmaschine) | 55 bzw. 60 WPM netto | Salthouse 1986 (Phänomen 2) |
| Klassische Profi-Studien | ca. 60–75 WPM | zitiert in Dhakal et al. 2018 |

**Anteil über 100 WPM: nicht berichtet.** Eigene Überschlagsrechnung (nur eine grobe Schätzung):

- Normalverteilung mit M = 51,56, SD = 20,20: z = (100 − 51,56) / 20,20 = 2,40 → ca. 0,8 %.
- Über das oberste Zehntel (M = 89,56, SD = 9,53): z = 1,10 → ca. 13,6 % des Zehntels → ca. 1,4 % aller.
- Leichte Rechtsschiefe macht das obere Ende etwas dicker als bei der Normalverteilung.
- Ergebnis: **grob etwa 1 % (0,8–1,5 %)** in einer Stichprobe, die schon überdurchschnittlich am Tippen interessiert ist und mit kurzen eingeprägten Sätzen getestet wurde. In der UI als "grob geschätzt etwa 1 von 100" mit Quellenhinweis "Eigene Überschlagsrechnung".

**Lernzeit von null bis 100 WPM: unbekannt.** Keine der hier genannten Studien misst den ganzen Weg. Datenpunkte:

- ca. 8 h Training → blind ca. 21 WPM, so schnell wie vorher mit Hinsehen (Yechiam et al. 2003).
- 60–80 h Training → ca. 67–89 richtige Anschläge/Min auf Code-Material (Baddeley & Longman 1978; nicht mit Fließtext-WPM vergleichbar).
- "Hunderte Stunden" gezielten Trainings für die in der Literatur berichteten Profi-Raten (Feit et al. 2016, mit Verweis auf ältere Arbeiten).
- 100 WPM liegt über typischen Profi-Werten der Schreibmaschinenzeit. Eine konkrete Stundenzahl für 100 WPM wird hier **nicht** genannt, weil es keine belastbaren Daten gibt.
- Reine Rechnung (kein Befund): 100 h = 400 Tage bei 15 Min/Tag, 200 Tage bei 30 Min/Tag.

