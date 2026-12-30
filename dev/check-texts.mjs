// Prüft js/texts-de.js gegen die Textregeln.
// Aufruf: node dev/check-texts.mjs [pfad/zu/texts.js]   (Exit-Code 1 bei Fehlern)
// Ohne Pfad wird js/texts-de.js geprüft.

import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const target = process.argv[2]
  ? pathToFileURL(resolve(process.argv[2])).href
  : new URL('../js/texts-de.js', import.meta.url).href;
const { SENTENCES, PARAGRAPHS } = await import(target);

const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

// Erlaubte Zeichen ($ ist absichtlich NICHT erlaubt).
const ALLOWED = new Set([
  ...'abcdefghijklmnopqrstuvwxyz',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  ...'äöüÄÖÜß0123456789',
  ...' .,;:!?"\'()-',
  ...'/&%€@+*=#§',
]);

// Ausdrücklich verbotene Zeichen mit lesbarem Namen für Fehlermeldungen.
const FORBIDDEN = {
  '^': 'Zirkumflex (Tottaste)',
  '´': 'Akut (Tottaste)',
  '`': 'Gravis (Tottaste)',
  '„': 'typografisches Anführungszeichen unten',
  '“': 'typografisches Anführungszeichen oben',
  '”': 'typografisches Anführungszeichen oben rechts',
  '‚': 'einfaches typografisches Anführungszeichen unten',
  '‘': 'einfaches typografisches Anführungszeichen links',
  '’': 'typografischer Apostroph',
  '–': 'Halbgeviertstrich',
  '—': 'Geviertstrich',
  '…': 'Auslassungszeichen',
  ' ': 'geschütztes Leerzeichen',
  ' ': 'schmales geschütztes Leerzeichen',
  ' ': 'schmales Leerzeichen',
  '​': 'Nullbreiten-Leerzeichen',
  '\n': 'Zeilenumbruch',
  '\r': 'Wagenrücklauf',
  '\t': 'Tabulator',
  '$': 'Dollarzeichen (in Texten nicht vorgesehen)',
};

const SYMBOLS = '/&%€@+*=#§';
const PUNCT = '!?:;"()\'';

function checkCommon(where, s) {
  if (typeof s !== 'string') { err(where, 'kein String'); return false; }
  if (s.normalize('NFC') !== s) err(where, 'nicht NFC-normalisiert (kombinierende Zeichen?)');
  [...s].forEach((c, i) => {
    if (FORBIDDEN[c]) err(where, `verbotenes Zeichen ${FORBIDDEN[c]} an Stelle ${i}`);
    else if (!ALLOWED.has(c)) err(where, `nicht erlaubtes Zeichen "${c}" (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}) an Stelle ${i}`);
  });
  if (s !== s.trim()) err(where, 'führende oder abschließende Leerzeichen');
  if (/ {2,}/.test(s)) err(where, 'doppelte Leerzeichen');
  if (/ [,.;:!?)]/.test(s)) err(where, 'Leerzeichen vor Satzzeichen');
  if (/\( /.test(s)) err(where, 'Leerzeichen nach öffnender Klammer');
  if (/ - |^- | -$/.test(s)) err(where, 'Bindestrich als Gedankenstrich verwendet');
  if (/[,;:!?][^\s"')0-9]/.test(s.replace(/\S*@\S*/g, ''))) {
    // Komma zwischen Ziffern (3,5) ist ok; alles andere braucht danach ein Leerzeichen.
    const bad = s.replace(/\S*@\S*/g, '').match(/[,;:!?][^\s"')]/g) || [];
    for (const b of bad) {
      if (!/,[0-9]/.test(b)) err(where, `fehlendes Leerzeichen nach Satzzeichen bei "${b}"`);
    }
  }
  // Punkt: danach Leerzeichen, Ende, Ziffer (7.45, 80.000) oder schließendes Zeichen.
  // Punkte innerhalb von Mail-Adressen werden übersprungen.
  const noMail = s.replace(/\S*@\S*/g, 'MAIL');
  if (/\.[^\s0-9"')]/.test(noMail)) err(where, 'Punkt ohne folgendes Leerzeichen');
  // Nach Satzende (. ! ?) + Leerzeichen folgt ein Großbuchstabe, eine Ziffer oder ein Anführungszeichen.
  const m = noMail.match(/[.!?] ([^A-ZÄÖÜ0-9"(])/);
  if (m) err(where, `kleiner Satzanfang nach Satzende: "${m[0]}"`);
  // Gerade Anzahl Anführungszeichen, ausgeglichene Klammern.
  if ((s.match(/"/g) || []).length % 2) err(where, 'ungerade Anzahl Anführungszeichen');
  let depth = 0;
  for (const c of s) {
    if (c === '(') depth += 1;
    if (c === ')') { depth -= 1; if (depth < 0) break; }
  }
  if (depth !== 0) err(where, 'Klammern nicht ausgeglichen');
  if (!/^["(]?[A-ZÄÖÜ0-9]/.test(s)) err(where, 'beginnt nicht mit Großbuchstabe/Ziffer');
  if (!/[.!?]["')]?$/.test(s)) err(where, 'endet nicht mit . ! oder ?');
  return true;
}

// --- SENTENCES ---------------------------------------------------------------
if (!Array.isArray(SENTENCES)) err('SENTENCES', 'kein Array');
if (!Array.isArray(PARAGRAPHS)) err('PARAGRAPHS', 'kein Array');

const S = Array.isArray(SENTENCES) ? SENTENCES : [];
const P = Array.isArray(PARAGRAPHS) ? PARAGRAPHS : [];

if (S.length < 150 || S.length > 175) err('SENTENCES', `Anzahl ${S.length}, erwartet ca. 160 (150 bis 175)`);
if (P.length !== 14) err('PARAGRAPHS', `Anzahl ${P.length}, erwartet genau 14`);

const seen = new Map();
S.forEach((s, i) => {
  const where = `SENTENCES[${i}]`;
  if (!checkCommon(where, s)) return;
  const len = [...s].length;
  if (len < 30 || len > 110) err(where, `Länge ${len} außerhalb 30 bis 110: "${s}"`);
  const key = s.toLowerCase();
  if (seen.has(key)) err(where, `Duplikat von SENTENCES[${seen.get(key)}]`);
  else seen.set(key, i);
});

P.forEach((p, i) => {
  const where = `PARAGRAPHS[${i}]`;
  if (!checkCommon(where, p)) return;
  const len = [...p].length;
  if (len < 450 || len > 800) err(where, `Länge ${len} außerhalb 450 bis 800`);
  if (P.indexOf(p) !== i) err(where, 'Duplikat');
  for (const s of S) if (p.includes(s)) warn(where, `enthält wörtlich den Satz "${s}"`);
});

// --- Statistik ---------------------------------------------------------------
const fits = (s, chars) => [...s].every((c) => chars.has(c));
const set = (...parts) => new Set(parts.join(''));

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// Zeichen ab den Kurs-Einheiten (vgl. course.js: u04 bringt ö, u13 Punkt, u14 Bindestrich).
const U16 = set(LOWER, UPPER, 'öÖ', ' ,.-');
const U17 = set([...U16].join(''), 'äüßÄÜ');
const U18 = set([...U17].join(''), '12345');
const U19 = set([...U18].join(''), '67890');
const U20 = set([...U19].join(''), PUNCT);
const U21 = set([...U20].join(''), SYMBOLS, '$');
const PLAIN = set(LOWER, UPPER, ' ,.');

const count = (pred) => S.filter(pred).length;
const lens = S.map((s) => [...s].length);
const plens = P.map((p) => [...p].length);

console.log('Tippwerk Textprüfung');
console.log('--------------------');
console.log(`Sätze:   ${S.length} (Länge ${Math.min(...lens)} bis ${Math.max(...lens)}, Mittel ${Math.round(lens.reduce((a, b) => a + b, 0) / (lens.length || 1))})`);
console.log(`Absätze: ${P.length} (Länge ${Math.min(...plens)} bis ${Math.max(...plens)}, zusammen ${plens.reduce((a, b) => a + b, 0)} Zeichen)`);
console.log('');
console.log(`Nur [a-zA-Z ,.]:                 ${count((s) => fits(s, PLAIN))}`);
console.log(`Mit Umlauten/ß:                  ${count((s) => /[äöüÄÖÜß]/.test(s))}`);
console.log(`Mit Ziffern:                     ${count((s) => /[0-9]/.test(s))}`);
console.log(`  davon nur Ziffern 1 bis 5:     ${count((s) => /[0-9]/.test(s) && !/[06789]/.test(s))}`);
console.log(`Mit Satzzeichen ! ? : ; " ( ) ': ${count((s) => [...s].some((c) => PUNCT.includes(c)))}`);
console.log(`Mit Symbolen / & % € @ + * = # §: ${count((s) => [...s].some((c) => SYMBOLS.includes(c)))}`);
console.log('');
console.log('Passend je Kurs-Einheit (Sätze, die komplett in die Zeichen passen):');
console.log(`  u16 Großschreibung: ${count((s) => fits(s, U16))}`);
console.log(`  u17 äüß:            ${count((s) => fits(s, U17))}`);
console.log(`  u18 Ziffern 1-5:    ${count((s) => fits(s, U18))}`);
console.log(`  u19 Ziffern 6-0:    ${count((s) => fits(s, U19))}`);
console.log(`  u20 Satzzeichen:    ${count((s) => fits(s, U20))}`);
console.log(`  u21 Symbole:        ${count((s) => fits(s, U21))}`);
console.log(`  neu in u17: ${count((s) => fits(s, U17) && !fits(s, U16))}, u18: ${count((s) => fits(s, U18) && !fits(s, U17))}, u19: ${count((s) => fits(s, U19) && !fits(s, U18))}, u20: ${count((s) => fits(s, U20) && !fits(s, U19))}, u21: ${count((s) => fits(s, U21) && !fits(s, U20))}`);
console.log('');

const tempoNeed = 5 * 60 * 7.5;
const tempoHave = plens.reduce((a, b) => a + b, 0) + Math.max(0, P.length - 1);
if (tempoHave < tempoNeed) err('PARAGRAPHS', `zusammen ${tempoHave} Zeichen, Tempotest 5 Min braucht ${tempoNeed}`);

if (warnings.length) {
  console.log(`${warnings.length} Hinweis(e):`);
  for (const w of warnings) console.log('  ' + w);
  console.log('');
}
if (errors.length) {
  console.log(`FEHLER (${errors.length}):`);
  for (const e of errors) console.log('  ' + e);
  process.exit(1);
}
console.log('OK: keine Fehler gefunden.');
