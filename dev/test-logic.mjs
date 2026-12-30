// Logiktests für course.js, generator.js und stats.js (ohne DOM).
// Aufruf: node dev/test-logic.mjs   (Exit-Code 1 bei Fehlern)
// Schreibt außerdem je Lektion einen Beispieltext nach dev/samples.txt.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  UNITS, LESSONS, lessonById, nextLessonId, unitById, charsUpToUnit, isUnlocked, currentLessonId,
} from '../js/course.js';
import {
  textForLesson, wordsForChars, weaknessDrill, tempoText, randomParagraph, gameWords, sprintText, _debug,
} from '../js/generator.js';
import { starsFor, keyRates, weakestKeys, summary, learnedChars } from '../js/stats.js';
import { PARAGRAPHS, SENTENCES } from '../js/texts-de.js';

const RUNS = 30;
const failures = [];
let checks = 0;
function ok(cond, msg) {
  checks += 1;
  if (!cond) failures.push(msg);
  return !!cond;
}
function eq(a, b, msg) { return ok(Object.is(a, b), `${msg}: erwartet ${JSON.stringify(b)}, bekommen ${JSON.stringify(a)}`); }
const set = (s) => new Set([...s]);
const fitsIn = (s, chars) => [...s].every((c) => chars.has(c));
const bad = (s, chars) => [...new Set([...s].filter((c) => !chars.has(c)))].join('');
const nonSpace = (s) => [...s].filter((c) => c !== ' ');
function ratio(s, keys) {
  const ns = nonSpace(s);
  return ns.length ? ns.filter((c) => keys.has(c)).length / ns.length : 0;
}
function spacing(s) {
  return s === s.trim() && !s.includes('  ') && !/[\t\n\r]/.test(s);
}

// ---------------------------------------------------------------------------
// 1. Kursstruktur

const UNIT_KEYS = ['', 'fj', 'dk', 'sl', 'aö', 'gh', 'ei', 'ru', 'tz', 'wo', 'qp', 'c,', 'vm', 'x.', 'y-', 'bn', '',
  'äüß', '12345', '67890', '!?:;"()\'', '@€+*#/&%§$=', ''];
const UNIT_TARGETS = [0, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 100, 105, 70, 75, 80, 60, 140];
const L4 = ['intro', 'drill', 'combo', 'test'];
const L6 = ['intro', 'drill', 'combo', 'words', 'sentences', 'test'];
const PLAN = (i) => {
  if (i === 0) return ['info'];
  if (i <= 3) return L4;
  if (i === 18 || i === 19) return L4;
  if (i === 21) return ['intro', 'drill', 'combo', 'sentences', 'test'];
  if (i === 22) return ['test', 'test', 'test'];
  return L6;
};
const KIND_LEN = { info: 30, intro: 50, drill: 70, combo: 90, words: 110, sentences: 140, test: 180 };
const FACTOR = { intro: 0.8, drill: 0.9 };

eq(UNITS.length, 23, 'Anzahl Einheiten');
UNITS.forEach((u, i) => {
  eq(u.id, `u${String(i).padStart(2, '0')}`, `Einheit ${i} id`);
  eq(u.index, i, `Einheit ${u.id} index`);
  eq(u.keys, UNIT_KEYS[i], `Einheit ${u.id} keys`);
  eq(u.target, UNIT_TARGETS[i], `Einheit ${u.id} target`);
  ok(typeof u.title === 'string' && u.title.length > 0, `Einheit ${u.id} ohne Titel`);
  ok(typeof u.intro === 'string' && u.intro.length > 20, `Einheit ${u.id} ohne Erklärtext`);
  ok(['letters', 'shift', 'digits', 'punct', 'symbols', 'info', 'final'].includes(u.kind), `Einheit ${u.id} kind ${u.kind}`);
  ok(!/[–—…„“”‚‘’]/.test(u.intro + u.title), `Einheit ${u.id}: typografische Zeichen im Text`);
  eq(unitById(u.id), u, `unitById(${u.id})`);
});
eq(unitById('u99'), null, 'unitById unbekannt');
eq(UNITS[16].kind, 'shift', 'u16 kind');
eq(UNITS[22].kind, 'final', 'u22 kind');
eq(UNITS[0].kind, 'info', 'u00 kind');

eq(LESSONS.length, 119, 'Anzahl Lektionen');
LESSONS.forEach((l, i) => {
  eq(l.index, i, `${l.id} index`);
  eq(lessonById(l.id), l, `lessonById(${l.id})`);
  const u = unitById(l.unit);
  ok(!!u, `${l.id}: Einheit ${l.unit} fehlt`);
  if (!u) return;
  eq(l.unitIndex, u.index, `${l.id} unitIndex`);
  eq(l.id, `${l.unit}-${l.n}`, `${l.id} id-Schema`);
  eq(l.target, Math.round(u.target * (FACTOR[l.kind] || 1)), `${l.id} target`);
  eq(l.length, u.index === 22 ? 450 : KIND_LEN[l.kind], `${l.id} length`);
  const cs = set(l.chars);
  ok(cs.has(' '), `${l.id}: Leerzeichen fehlt in chars`);
  ok(fitsIn(l.newKeys, cs), `${l.id}: newKeys nicht in chars (${bad(l.newKeys, cs)})`);
  ok(!/\s/.test(l.chars.replace(/ /g, '')), `${l.id}: Steuerzeichen in chars`);
  ok(typeof l.title === 'string' && l.title.length > 0 && l.title.length <= 24, `${l.id}: Titel "${l.title}"`);
  if (l.kind === 'intro' && u.index !== 16) ok(l.title.startsWith('Neu: '), `${l.id}: Intro-Titel "${l.title}"`);
  const hasUpper = /[A-ZÄÖÜ]/.test(l.chars);
  eq(hasUpper, u.index >= 16, `${l.id}: Großbuchstaben erst ab u16`);
  eq(/[äüÄÜß]/.test(l.chars), u.index >= 17, `${l.id}: ä ü ß erst ab u17`);
  eq(/[ÄÜ]/.test(l.chars), u.index >= 17, `${l.id}: Ä Ü erst ab u17`);
  eq(/[1-5]/.test(l.chars), u.index >= 18, `${l.id}: Ziffern 1-5 erst ab u18`);
  eq(/[06-9]/.test(l.chars), u.index >= 19, `${l.id}: Ziffern 6-0 erst ab u19`);
  eq(/[!?:;"()']/.test(l.chars), u.index >= 20, `${l.id}: Satzzeichen erst ab u20`);
  eq(/[@€+*#/&%§$=]/.test(l.chars), u.index >= 21, `${l.id}: Sonderzeichen erst ab u21`);
  eq(/,/.test(l.chars), u.index >= 11, `${l.id}: Komma erst ab u11`);
  eq(/\./.test(l.chars), u.index >= 13, `${l.id}: Punkt erst ab u13`);
  eq(/-/.test(l.chars), u.index >= 14, `${l.id}: Bindestrich erst ab u14`);
  if (u.index >= 1 && u.index !== 16 && u.index !== 22) eq(l.newKeys, u.keys, `${l.id} newKeys`);
  if (u.index === 16) {
    ok(l.newKeys.length >= 26 && [...l.newKeys].every((c) => /[A-ZÖ]/.test(c)), `${l.id}: newKeys sollen Großbuchstaben sein`);
  }
  if (u.index >= 1 && l.kind !== 'info') eq(l.chars, charsUpToUnit(u.index), `${l.id}: chars = charsUpToUnit`);
});
// Lektionsfolge je Einheit
for (const u of UNITS) {
  const kinds = LESSONS.filter((l) => l.unit === u.id).map((l) => l.kind);
  eq(kinds.join(','), PLAN(u.index).join(','), `Lektionsarten ${u.id}`);
}
// Einheiten aufsteigend, Lektionen zusammenhängend
for (let i = 1; i < LESSONS.length; i++) {
  ok(LESSONS[i].unitIndex >= LESSONS[i - 1].unitIndex, `Reihenfolge bei ${LESSONS[i].id}`);
  if (LESSONS[i].unit === LESSONS[i - 1].unit) eq(LESSONS[i].n, LESSONS[i - 1].n + 1, `${LESSONS[i].id} n fortlaufend`);
  else eq(LESSONS[i].n, 1, `${LESSONS[i].id} beginnt mit n=1`);
}
eq(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length, 'Lektions-IDs eindeutig');

// nextLessonId-Kette
{
  const seen = [];
  let id = LESSONS[0].id;
  for (let guard = 0; id && guard < 500; guard++) { seen.push(id); id = nextLessonId(id); }
  eq(seen.length, LESSONS.length, 'nextLessonId-Kette deckt alle Lektionen ab');
  eq(seen.join(','), LESSONS.map((l) => l.id).join(','), 'nextLessonId-Kette in Kursreihenfolge');
  eq(nextLessonId(LESSONS[LESSONS.length - 1].id), null, 'nextLessonId am Ende');
  eq(nextLessonId('gibt-es-nicht'), null, 'nextLessonId unbekannt');
  eq(lessonById('gibt-es-nicht'), null, 'lessonById unbekannt');
}

// charsUpToUnit
{
  let prev = new Set();
  for (let i = 1; i < UNITS.length; i++) {
    const cs = set(charsUpToUnit(i));
    ok([...prev].every((c) => cs.has(c)), `charsUpToUnit(${i}) enthält nicht alle Zeichen von ${i - 1}`);
    ok(fitsIn(UNITS[i].keys, cs), `charsUpToUnit(${i}) ohne die neuen Tasten`);
    eq(charsUpToUnit(i).length, cs.size, `charsUpToUnit(${i}) ohne Duplikate`);
    prev = cs;
  }
  eq(charsUpToUnit(6), charsUpToUnit('u06'), 'charsUpToUnit mit ID');
  eq(charsUpToUnit(99), charsUpToUnit(22), 'charsUpToUnit begrenzt nach oben');
  eq(charsUpToUnit(-5), charsUpToUnit(0), 'charsUpToUnit begrenzt nach unten');
  eq(charsUpToUnit(15).replace(' ', '').length, 30, 'u15: 26 Buchstaben + ö , . -');
  ok(set(charsUpToUnit(22)).size >= 26 * 2 + 3 + 3 + 10 + 8 + 11 + 4, 'u22 enthält alle Zeichen');
  ok(!charsUpToUnit(22).includes('ẞ') && !charsUpToUnit(22).includes('SS'), 'kein großes ß');
}

// isUnlocked / currentLessonId
{
  const L = LESSONS;
  const done = (n, stars = 1) => Object.fromEntries(L.slice(0, n).map((l) => [l.id, { stars, apm: 50, acc: 0.95, plays: 1 }]));
  eq(isUnlocked(L[0], {}, false), true, 'erste Lektion frei');
  eq(isUnlocked(L[1], {}, false), false, 'zweite Lektion gesperrt');
  eq(isUnlocked(L[1], done(1), false), true, 'zweite Lektion nach 1 Stern frei');
  eq(isUnlocked(L[2], done(1), false), false, 'dritte Lektion noch gesperrt');
  eq(isUnlocked(L[1], { [L[0].id]: { stars: 0 } }, false), false, '0 Sterne schalten nicht frei');
  eq(isUnlocked(L[50], {}, true), true, 'unlockAll schaltet alles frei');
  eq(isUnlocked(L[1].id, done(1), false), true, 'isUnlocked mit ID');
  eq(isUnlocked({ ...L[1] }, done(1), false), true, 'isUnlocked mit Kopie');
  eq(isUnlocked(null, {}, false), false, 'isUnlocked(null)');
  eq(isUnlocked(L[3], null, false), false, 'isUnlocked mit null-Fortschritt');
  eq(isUnlocked(L[0], null, false), true, 'erste Lektion mit null-Fortschritt');

  eq(currentLessonId({}, false), L[0].id, 'currentLessonId leer');
  eq(currentLessonId(null, false), L[0].id, 'currentLessonId null');
  eq(currentLessonId(done(5), false), L[5].id, 'currentLessonId nach 5 Lektionen');
  eq(currentLessonId(done(L.length), false), L[L.length - 1].id, 'currentLessonId alles erledigt');
  const gap = { ...done(5) };
  delete gap[L[2].id];
  eq(currentLessonId(gap, false), L[2].id, 'currentLessonId mit Lücke');
  eq(currentLessonId(gap, true), L[2].id, 'currentLessonId mit Lücke und unlockAll');
  const onlyLater = { [L[10].id]: { stars: 2 } };
  eq(currentLessonId(onlyLater, true), L[0].id, 'unlockAll: erste Lektion ohne Sterne');
  eq(currentLessonId(onlyLater, false), L[0].id, 'ohne unlockAll: erste freie ohne Sterne');
  for (let n = 0; n < L.length; n += 7) {
    const id = currentLessonId(done(n), false);
    eq(id, L[n].id, `currentLessonId nach ${n}`);
    ok(isUnlocked(lessonById(id), done(n), false), `currentLessonId(${n}) ist freigeschaltet`);
  }
}

// ---------------------------------------------------------------------------
// 2. Texte je Lektion

const samples = [];
const fallbacksBefore = _debug.fallbacks;
for (const l of LESSONS) {
  const cs = set(l.chars);
  const nk = set(l.newKeys);
  const lo = l.length * 0.75;
  const hi = l.length * 1.25;
  const texts = [];
  for (let r = 0; r < RUNS; r++) {
    const t = textForLesson(l);
    texts.push(t);
    const where = `${l.id} (${l.kind}) Lauf ${r + 1}`;
    if (!ok(typeof t === 'string' && t.length > 0, `${where}: leerer Text`)) continue;
    ok(fitsIn(t, cs), `${where}: unerlaubte Zeichen "${bad(t, cs)}" in "${t}"`);
    ok(spacing(t), `${where}: Leerzeichenfehler in "${t}"`);
    ok(t.length >= lo && t.length <= hi, `${where}: Länge ${t.length} statt ${l.length} (±25 %)`);
    if ((l.kind === 'intro' || l.kind === 'drill') && nk.size) {
      const q = ratio(t, nk);
      ok(q >= 0.4, `${where}: neue Tasten nur ${Math.round(q * 100)} % in "${t}"`);
    }
    if (l.unitIndex >= 16 && (l.kind === 'sentences' || l.kind === 'test')) {
      ok(/^["(]?[A-ZÄÖÜ0-9]/.test(t), `${where}: Satztext beginnt nicht groß: "${t.slice(0, 40)}"`);
      ok(/[.!?]["')]?$/.test(t), `${where}: Satztext endet nicht mit Satzzeichen: "${t.slice(-40)}"`);
    }
    if (l.kind === 'words' && l.unitIndex >= 4 && l.unitIndex !== 20) {
      const pool = new Set(wordsForChars(l.chars));
      const tokens = t.split(' ');
      const real = tokens.filter((w) => pool.has(w)).length;
      ok(real === tokens.length, `${where}: Wortlektion mit Nicht-Wörtern: ${tokens.filter((w) => !pool.has(w)).join(' ')}`);
    }
    if (l.kind !== 'info' && l.newKeys && l.kind !== 'test') {
      ok([...t].some((c) => nk.has(c)), `${where}: keine neue Taste im Text`);
    }
  }
  if (l.kind !== 'info') ok(new Set(texts).size >= Math.min(5, RUNS), `${l.id}: Texte kaum unterschiedlich (${new Set(texts).size} verschiedene)`);
  samples.push({ l, t: texts[0] });
}
eq(_debug.errors, 0, 'Fehler beim Erzeugen');
eq(_debug.fallbacks - fallbacksBefore, 0, 'Notlösungen beim Erzeugen');
ok(textForLesson('u05-3').length > 0, 'textForLesson mit ID');
eq(textForLesson('gibt-es-nicht'), '', 'textForLesson unbekannt');
eq(textForLesson(null), '', 'textForLesson(null)');

// ---------------------------------------------------------------------------
// 3. wordsForChars

{
  const c6 = charsUpToUnit(6);
  const w6 = wordsForChars(c6);
  ok(w6.length >= 30, `wordsForChars(u06) nur ${w6.length} Wörter`);
  ok(w6.every((w) => fitsIn(w, set(c6))), 'wordsForChars(u06) Zeichen');
  ok(w6.every((w) => w === w.toLowerCase()), 'wordsForChars ohne Großbuchstaben kleingeschrieben');
  eq(new Set(w6).size, w6.length, 'wordsForChars ohne Duplikate');
  const w16 = wordsForChars(charsUpToUnit(16));
  ok(w16.some((w) => /^[A-Z]/.test(w)), 'wordsForChars ab u16 mit Großschreibung');
  ok(w16.every((w) => fitsIn(w, set(charsUpToUnit(16)))), 'wordsForChars(u16) Zeichen');
  const w16l = wordsForChars(charsUpToUnit(16), { cased: false });
  ok(w16l.every((w) => w === w.toLowerCase()), 'cased:false erzwingt Kleinschreibung');
  const wp = wordsForChars(charsUpToUnit(17), { prefer: 'äüß' });
  const firstPlain = wp.findIndex((w) => !/[äüß]/.test(w));
  ok(firstPlain > 10 && wp.slice(firstPlain).every((w) => !/[äüß]/.test(w)), 'prefer sortiert bevorzugte Wörter nach vorn');
  for (let i = 4; i <= 22; i++) {
    const cs = set(charsUpToUnit(i));
    const ws = wordsForChars(charsUpToUnit(i));
    ok(ws.length >= 12, `wordsForChars(u${i}) nur ${ws.length} Wörter`);
    ok(ws.every((w) => fitsIn(w, cs)), `wordsForChars(u${i}) Zeichen`);
  }
  eq(wordsForChars('fj ').length, 0, 'wordsForChars ohne Vokale leer');
  eq(wordsForChars('').length, 0, 'wordsForChars leer');
}

// ---------------------------------------------------------------------------
// 4. Schwächen-Training, Tempo, Spiele, Sprint

{
  eq(JSON.stringify(weaknessDrill({}, charsUpToUnit(10))), JSON.stringify({ keys: [], text: '' }), 'weaknessDrill leer');
  eq(JSON.stringify(weaknessDrill(null, charsUpToUnit(10))), JSON.stringify({ keys: [], text: '' }), 'weaknessDrill null');
  eq(weaknessDrill({ e: { hits: 3, misses: 1, ms: 900 } }, charsUpToUnit(10)).keys.length, 0, 'weaknessDrill unter 8 Versuchen');
  const stats = {
    e: { hits: 100, misses: 2, ms: 20000 }, r: { hits: 40, misses: 10, ms: 12000 }, t: { hits: 30, misses: 9, ms: 9000 },
    k: { hits: 50, misses: 0, ms: 30000 }, q: { hits: 9, misses: 6, ms: 5000 }, ä: { hits: 20, misses: 10, ms: 9000 },
    A: { hits: 20, misses: 5, ms: 8000 }, '!': { hits: 10, misses: 5, ms: 6000 }, 7: { hits: 12, misses: 6, ms: 7000 },
    w: { hits: 3, misses: 4, ms: 3000 }, ' ': { hits: 500, misses: 50, ms: 1000 },
  };
  for (const unit of [8, 10, 15, 16, 17, 19, 20, 22]) {
    const chars = charsUpToUnit(unit);
    const cs = set(chars);
    for (let r = 0; r < 10; r++) {
      const wd = weaknessDrill(stats, chars);
      ok(wd.keys.length > 0 && wd.keys.length <= 5, `weaknessDrill(u${unit}) keys ${wd.keys.join('')}`);
      ok(wd.keys.every((k) => cs.has(k) && k !== ' '), `weaknessDrill(u${unit}) keys außerhalb chars: ${wd.keys.join('')}`);
      ok(!wd.keys.includes('w'), 'weaknessDrill ignoriert Tasten mit < 8 Versuchen');
      ok(fitsIn(wd.text, cs), `weaknessDrill(u${unit}) unerlaubte Zeichen "${bad(wd.text, cs)}"`);
      ok(spacing(wd.text), `weaknessDrill(u${unit}) Leerzeichenfehler`);
      ok(wd.text.length >= 180 && wd.text.length <= 250, `weaknessDrill(u${unit}) Länge ${wd.text.length}`);
      const ks = set(wd.keys.join(''));
      ok(ratio(wd.text, ks) >= 0.12, `weaknessDrill(u${unit}) schwache Tasten zu selten (${Math.round(ratio(wd.text, ks) * 100)} %)`);
    }
  }
  const wd10 = weaknessDrill(stats, charsUpToUnit(10));
  eq(wd10.keys[0], 'q', 'weaknessDrill: höchste Fehlerquote zuerst');
  const slow = weaknessDrill({ e: { hits: 50, misses: 0, ms: 9000 }, k: { hits: 50, misses: 0, ms: 30000 }, d: { hits: 50, misses: 0, ms: 12000 } }, charsUpToUnit(8));
  eq(slow.keys[0], 'k', 'weaknessDrill: ohne Fehler die langsamste Taste');
  ok(slow.text.length > 0, 'weaknessDrill: Text auch ohne Fehler');
  if (samples) samples.push({ label: 'weaknessDrill(u17)', t: weaknessDrill(stats, charsUpToUnit(17)).text });

  for (const sec of [60, 180, 300]) {
    const t = tempoText(sec);
    ok(t.length >= sec * 7.5, `tempoText(${sec}) zu kurz: ${t.length}`);
    ok(spacing(t), `tempoText(${sec}) Leerzeichen`);
    ok(fitsIn(t, set(charsUpToUnit(22))), `tempoText(${sec}) Zeichen`);
    ok(t.startsWith(t.split('. ')[0]) && PARAGRAPHS.some((p) => t.startsWith(p)), `tempoText(${sec}) beginnt nicht mit einem Absatz`);
  }
  ok(tempoText(0).length >= 450, 'tempoText(0) nutzt 60 s');
  ok(tempoText(5000).length >= 3600 * 7.5, 'tempoText begrenzt auf 1 Std, aber genug Text');
  for (let r = 0; r < 10; r++) ok(PARAGRAPHS.includes(randomParagraph()), 'randomParagraph aus PARAGRAPHS');

  for (const unit of [6, 9, 12, 15, 16, 17, 20, 22]) {
    const chars = charsUpToUnit(unit);
    const cs = set(chars);
    const gw = gameWords(chars, 60);
    eq(gw.length, 60, `gameWords(u${unit}) Anzahl`);
    ok(gw.every((w) => w.length >= 3 && w.length <= 10), `gameWords(u${unit}) Länge 3 bis 10`);
    ok(gw.every((w) => fitsIn(w, cs) && !w.includes(' ')), `gameWords(u${unit}) Zeichen`);
    ok(new Set(gw).size >= 15, `gameWords(u${unit}) zu wenig Abwechslung`);
    for (let r = 0; r < 10; r++) {
      const st = sprintText(chars);
      ok(fitsIn(st, cs), `sprintText(u${unit}) unerlaubte Zeichen "${bad(st, cs)}"`);
      ok(spacing(st), `sprintText(u${unit}) Leerzeichen`);
      ok(st.length >= 200 && st.length <= 260, `sprintText(u${unit}) Länge ${st.length}`);
    }
    if (unit === 6 || unit === 16) samples.push({ label: `sprintText(u${unit})`, t: sprintText(chars) });
    if (unit === 6) samples.push({ label: 'gameWords(u06, 20)', t: gameWords(chars, 20).join(' ') });
  }
  eq(gameWords(charsUpToUnit(10), 0).length, 0, 'gameWords(0)');
  eq(gameWords('xyz', 5).length, 5, 'gameWords mit Kunstwörtern');
  ok(gameWords('xyz', 5).every((w) => fitsIn(w, set('xyz'))), 'gameWords Kunstwörter nur aus chars');
  eq(gameWords('', 5).length, 0, 'gameWords ohne Zeichen');
  const one = gameWords(charsUpToUnit(4), 30);
  eq(one.length, 30, 'gameWords mit kleinem Wortschatz füllt auf');
}

// ---------------------------------------------------------------------------
// 5. stats.js

{
  const T = 60;
  eq(starsFor({ acc: 0.89, apm: 999 }, T), 0, 'starsFor acc < 90 %');
  eq(starsFor({ acc: 0.9, apm: 0 }, T), 1, 'starsFor 90 %');
  eq(starsFor({ acc: 0.95, apm: 59 }, T), 1, 'starsFor unter Ziel');
  eq(starsFor({ acc: 0.93, apm: 200 }, T), 1, 'starsFor acc 93 % trotz Tempo');
  eq(starsFor({ acc: 0.94, apm: 60 }, T), 2, 'starsFor 2 Sterne genau');
  eq(starsFor({ acc: 47 / 50, apm: 60 }, T), 2, 'starsFor 2 Sterne mit Bruch');
  eq(starsFor({ acc: 0.97, apm: 74 }, T), 2, 'starsFor knapp unter 3');
  eq(starsFor({ acc: 0.97, apm: 75 }, T), 3, 'starsFor 3 Sterne genau');
  eq(starsFor({ acc: 97 / 100, apm: 75 }, T), 3, 'starsFor 3 Sterne mit Bruch');
  eq(starsFor({ acc: 0.96, apm: 300 }, T), 2, 'starsFor 3 braucht 97 %');
  eq(starsFor({ acc: 1, apm: 0 }, 0), 3, 'starsFor Ziel 0');
  eq(starsFor(null, T), 0, 'starsFor(null)');
  eq(starsFor({}, T), 0, 'starsFor({})');

  const ks = { a: { hits: 8, misses: 2, ms: 100 }, b: { hits: 3, misses: 1, ms: 50 }, c: { hits: 10, misses: 0, ms: 4000 }, d: { hits: 4, misses: 4, ms: 900 }, ' ': { hits: 9, misses: 9, ms: 0 } };
  const kr = keyRates(ks);
  eq(kr.a, 0.2, 'keyRates a');
  eq(kr.b, undefined, 'keyRates unter 5 Versuchen');
  eq(kr.c, 0, 'keyRates c');
  eq(kr.d, 0.5, 'keyRates d');
  eq(kr[' '], undefined, 'keyRates ohne Leerzeichen');
  eq(JSON.stringify(keyRates(null)), '{}', 'keyRates(null)');
  const wk = weakestKeys(ks);
  eq(wk.map((e) => e.ch).join(''), 'dac', 'weakestKeys Reihenfolge (min. 8 Versuche)');
  eq(wk[0].rate, 0.5, 'weakestKeys rate');
  eq(wk[2].msPer, 400, 'weakestKeys msPer');
  eq(weakestKeys(ks, 1).length, 1, 'weakestKeys n');
  eq(weakestKeys({}).length, 0, 'weakestKeys leer');
  const tie = weakestKeys({ x: { hits: 10, misses: 0, ms: 1000 }, y: { hits: 10, misses: 0, ms: 5000 } });
  eq(tie[0].ch, 'y', 'weakestKeys Gleichstand: langsamere zuerst');

  const now = new Date(2026, 10, 17, 12, 0, 0);
  const hist = Array.from({ length: 15 }, (_, i) => ({ t: i + 1, id: 'u01-1', title: 'x', apm: 100 + i * 10, acc: i < 5 ? 0.5 : 0.95, sec: 30 }));
  const state = {
    lessons: { 'u00-1': { stars: 3, apm: 0, acc: 1, plays: 1 }, 'u01-1': { stars: 2, apm: 333, acc: 0.95, plays: 2 }, 'u01-2': { stars: 0, apm: 20, acc: 0.8, plays: 1 }, 'alt-1': { stars: 3 } },
    settings: { dailyGoal: 15 }, streak: { last: '2026-11-16', count: 4 }, daily: { date: '2026-11-17', sec: 420 },
    totals: { sec: 5000, keys: 9000, sessions: 15 },
  };
  const sm = summary(state, hist, now);
  eq(sm.bestApm, 333, 'summary bestApm (inkl. Lektionsbestwert)');
  eq(sm.avgApm, Math.round((150 + 160 + 170 + 180 + 190 + 200 + 210 + 220 + 230 + 240) / 10), 'summary avgApm letzte 10');
  ok(Math.abs(sm.avgAcc - 0.95) < 1e-9, `summary avgAcc letzte 10 (${sm.avgAcc})`);
  eq(sm.totalSec, 5000, 'summary totalSec');
  eq(sm.sessions, 15, 'summary sessions');
  eq(sm.streak, 4, 'summary streak gestern');
  eq(sm.todaySec, 420, 'summary todaySec');
  eq(sm.goalSec, 900, 'summary goalSec');
  eq(sm.lessonsDone, 2, 'summary lessonsDone');
  eq(sm.starsTotal, 5, 'summary starsTotal');
  eq(sm.starsMax, LESSONS.length * 3, 'summary starsMax');
  eq(summary({ ...state, streak: { last: '2026-11-15', count: 9 } }, hist, now).streak, 0, 'summary streak verfallen');
  eq(summary({ ...state, streak: { last: '2026-11-17', count: 5 } }, hist, now).streak, 5, 'summary streak heute');
  eq(summary({ ...state, daily: { date: '2026-11-16', sec: 999 } }, hist, now).todaySec, 0, 'summary todaySec anderer Tag');
  const empty = summary({}, [], now);
  eq(empty.bestApm + empty.avgApm + empty.avgAcc + empty.totalSec + empty.sessions + empty.streak + empty.todaySec, 0, 'summary leer');
  eq(empty.goalSec, 900, 'summary Standardziel 15 Min');
  eq(summary(null, null, now).starsTotal, 0, 'summary(null)');
  const jan1 = summary({ streak: { last: '2025-12-31', count: 3 } }, [], new Date(2026, 0, 1, 8));
  eq(jan1.streak, 3, 'summary streak über Jahreswechsel');

  eq(learnedChars({}), charsUpToUnit(6), 'learnedChars mindestens u06');
  eq(learnedChars(null), charsUpToUnit(6), 'learnedChars(null)');
  eq(learnedChars({ lessons: { 'u10-3': { stars: 1 } } }), charsUpToUnit(10), 'learnedChars u10');
  eq(learnedChars({ lessons: { 'u20-1': { stars: 0 }, 'u03-1': { stars: 2 } } }), charsUpToUnit(6), 'learnedChars ignoriert 0 Sterne');
  eq(learnedChars({ lessons: { 'u22-3': { stars: 3 }, 'u05-1': { stars: 1 } } }), charsUpToUnit(22), 'learnedChars höchste Einheit');
}

// Texte aus texts-de.js: Grundannahmen des Generators
ok(SENTENCES.length > 100 && PARAGRAPHS.length >= 10, 'Texte vorhanden');

// ---------------------------------------------------------------------------
// Beispieltexte schreiben

const out = ['Tippwerk: je Lektion ein Beispieltext (erzeugt von dev/test-logic.mjs)', ''];
for (const s of samples) {
  if (s.l) {
    out.push(`${s.l.id}  ${s.l.kind.padEnd(9)} "${s.l.title}"  [${s.t.length} / ${s.l.length} Zeichen, Ziel ${s.l.target} APM]`);
  } else {
    out.push(`${s.label}  [${s.t.length} Zeichen]`);
  }
  out.push('  ' + s.t);
  out.push('');
}
const samplePath = fileURLToPath(new URL('./samples.txt', import.meta.url));
writeFileSync(samplePath, out.join('\n'), 'utf8');

console.log(`Tippwerk Logiktests: ${checks} Prüfungen, ${LESSONS.length} Lektionen x ${RUNS} Texte`);
console.log(`Beispieltexte: ${samplePath}`);
if (failures.length) {
  const shown = failures.slice(0, 60);
  console.log(`FEHLER (${failures.length}):`);
  for (const f of shown) console.log('  ' + f);
  if (failures.length > shown.length) console.log(`  ... und ${failures.length - shown.length} weitere`);
  process.exit(1);
}
console.log('OK: alle Prüfungen bestanden.');
