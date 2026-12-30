// Tests für js/tempo.js und js/plan.js (ohne DOM, mit künstlichen Lernständen).
// Aufruf: node dev/test-plan.mjs   (Exit-Code 1 bei Fehlern)
//
// Geprüft wird u. a.:
//  - Stufenleiter, Tempo-Schätzung, langsame Buchstabenfolgen, häufige Wörter.
//  - Alle Texte aus bigramDrill/practiceText/reviewText/wordDrill: nur erlaubte Zeichen,
//    keine doppelten/führenden/abschließenden Leerzeichen, Länge passend.
//  - Pläne für 10/15/20/30 Minuten an vielen Kurspositionen und in der Tempo-Phase:
//    Meisterschaft vor Neuem, höchstens eine neue Einheit pro Tag, Minutensumme ±20 %,
//    Tag 1 beginnt mit der Info-Lektion, Schritte nie leer, Texte je Schritt gültig.
//  - Prognose: findet a und b eines künstlichen Potenzgesetzes wieder, robust gegen
//    Ausreißer und Nullwerte, ehrliche Status need-data/slow/reached/ok.

import {
  LEVELS, PASS_ACC, PASS_ACC_HIGH, nextLevel, levelsPassedBy, currentWpm, COMMON_BIGRAMS, slowBigrams,
  bigramDrill, practiceText, FREQUENT_WORDS, wordDrill, reviewText, shouldFade, projection,
} from '../js/tempo.js';
import {
  PLAN_MINUTES, courseDone, buildPlan, nextStep, planForToday, coursePosition, stepChars, stepText,
  stepSetup, RECORD_KIND, _debug,
} from '../js/plan.js';
import { LESSONS, UNITS, charsUpToUnit, isUnlocked, lessonById } from '../js/course.js';

const RUNS = 12;
const failures = [];
let checks = 0;
function ok(cond, msg) {
  checks += 1;
  if (!cond && failures.length < 400) failures.push(msg);
  return !!cond;
}
function eq(a, b, msg) { return ok(Object.is(a, b), `${msg}: erwartet ${JSON.stringify(b)}, bekommen ${JSON.stringify(a)}`); }
function near(a, b, tol, msg) { return ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg}: erwartet ${b} ± ${tol}, bekommen ${a}`); }

const set = (s) => new Set([...s]);
const bad = (s, chars) => [...new Set([...s].filter((c) => !chars.has(c)))].join('');
const spacing = (s) => s === s.trim() && !s.includes('  ') && !/[\t\n\r]/.test(s);
const UI_FORBIDDEN = /[–—…„“”‚‘’]|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

// Seeded Zufall für reproduzierbare künstliche Daten (Math.random bleibt für die Generatoren).
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function checkText(text, chars, L, where, { minF = 0.6, maxF = 1.45, allowEmpty = false } = {}) {
  const cs = chars instanceof Set ? chars : set(chars);
  if (!ok(typeof text === 'string', `${where}: kein String`)) return;
  if (!text) { ok(allowEmpty, `${where}: leerer Text`); return; }
  ok(!bad(text, cs), `${where}: unerlaubte Zeichen "${bad(text, cs)}" in "${text.slice(0, 80)}"`);
  ok(spacing(text), `${where}: Leerzeichenfehler in "${text.slice(0, 80)}"`);
  if (L) ok(text.length >= Math.floor(L * minF) && text.length <= Math.ceil(L * maxF),
    `${where}: Länge ${text.length} statt etwa ${L}`);
}

// ---------------------------------------------------------------------------
// 1. Stufenleiter und Tempo

eq(LEVELS.length, 24, 'Anzahl Stufen');
LEVELS.forEach((l, i) => {
  eq(l.n, i + 1, `Stufe ${i + 1} n`);
  eq(l.wpm, 35 + 5 * i, `Stufe ${i + 1} wpm`);
  eq(l.acc, l.wpm >= 100 ? PASS_ACC_HIGH : PASS_ACC, `Stufe ${i + 1} acc`);
});
eq(LEVELS[0].wpm, 35, 'erste Stufe 35');
eq(LEVELS[23].wpm, 150, 'letzte Stufe 150');
eq(LEVELS.filter((l) => l.milestone).map((l) => l.wpm).join(), '100', 'Meilenstein bei 100');
eq(PASS_ACC, 0.95, 'PASS_ACC');
eq(nextLevel({}).n, 1, 'nextLevel ohne Daten');
eq(nextLevel({ tempo: { level: 13 } }).wpm, 100, 'nextLevel nach 13 Stufen');
eq(nextLevel({ tempo: { level: 24 } }), null, 'nextLevel nach allen Stufen');
eq(nextLevel({ tempo: { level: 99 } }), null, 'nextLevel zu hoch');
eq(levelsPassedBy({ wpm: 34, acc: 1 }), 0, 'levelsPassedBy unter 35');
eq(levelsPassedBy({ wpm: 35, acc: 0.95 }), 1, 'levelsPassedBy genau 35/95 %');
eq(levelsPassedBy({ wpm: 60, acc: 0.949 }), 0, 'levelsPassedBy zu ungenau');
eq(levelsPassedBy({ wpm: 104, acc: 0.955 }), 13, 'levelsPassedBy 104 WPM bei 95,5 % (100 braucht 96 %)');
eq(levelsPassedBy({ wpm: 104, acc: 0.97 }), 14, 'levelsPassedBy 104 WPM bei 97 %');
eq(levelsPassedBy({ wpm: 200, acc: 1 }), 24, 'levelsPassedBy über 150');
eq(levelsPassedBy({ apm: 250, acc: 0.98 }), 4, 'levelsPassedBy aus apm');
eq(levelsPassedBy(null), 0, 'levelsPassedBy null');

eq(currentWpm({}, []), 0, 'currentWpm ohne Daten');
eq(currentWpm({}, [{ apm: 100 }, { apm: 200 }, { apm: 0 }]), 30, 'currentWpm aus Verlauf (apm/5, ohne Nullen)');
eq(currentWpm({ tempo: { tests: [10, 20, 30, 40, 50, 60, 70].map((w, i) => ({ t: i + 1, wpm: w })) } }, [{ apm: 999 }]), 50,
  'currentWpm = Schnitt der letzten 5 Tests');
eq(currentWpm({ tempo: { tests: [{ t: 1, wpm: 42 }] } }, []), 42, 'currentWpm mit einem Test');

// ---------------------------------------------------------------------------
// 2. Buchstabenfolgen und häufige Wörter

ok(COMMON_BIGRAMS.length >= 20, 'COMMON_BIGRAMS zu kurz');
eq(new Set(COMMON_BIGRAMS).size, COMMON_BIGRAMS.length, 'COMMON_BIGRAMS ohne Doppelte');
for (const bg of COMMON_BIGRAMS) ok(/^[a-zäöüß]{2}$/.test(bg), `COMMON_BIGRAMS: "${bg}" ist kein Buchstabenpaar`);
for (const bg of ['en', 'er', 'ch', 'ei', 'ie', 'st']) ok(COMMON_BIGRAMS.includes(bg), `COMMON_BIGRAMS ohne "${bg}"`);

ok(FREQUENT_WORDS.length >= 180 && FREQUENT_WORDS.length <= 260, `FREQUENT_WORDS: ${FREQUENT_WORDS.length} Wörter`);
eq(new Set(FREQUENT_WORDS).size, FREQUENT_WORDS.length, 'FREQUENT_WORDS ohne Doppelte');
for (const w of FREQUENT_WORDS) ok(/^[A-Za-zÄÖÜäöüß]+$/.test(w), `FREQUENT_WORDS: "${w}" hat unerwartete Zeichen`);
const NOUNS = ['Jahr', 'Zeit', 'Menschen', 'Mann', 'Frau', 'Tag', 'Kinder', 'Land', 'Stadt', 'Welt', 'Leben', 'Ende', 'Haus', 'Hand', 'Schule', 'Beispiel'];
const SMALL = ['der', 'die', 'und', 'in', 'das', 'ist', 'nicht', 'dass', 'für', 'über', 'können', 'morgen', 'heute', 'ich', 'sie', 'wir'];
for (const w of NOUNS) ok(FREQUENT_WORDS.includes(w), `FREQUENT_WORDS: Substantiv "${w}" fehlt oder ist kleingeschrieben`);
for (const w of SMALL) ok(FREQUENT_WORDS.includes(w), `FREQUENT_WORDS: "${w}" fehlt oder falsch geschrieben`);
for (const w of FREQUENT_WORDS) ok(!(w !== w.toLowerCase() && SMALL.includes(w.toLowerCase())), `FREQUENT_WORDS: "${w}" falsch großgeschrieben`);
eq(FREQUENT_WORDS.slice(0, 3).join(' '), 'der die und', 'FREQUENT_WORDS beginnt mit den häufigsten Wörtern');

{
  const data = {
    en: { n: 100, ms: 100 * 150, misses: 0 },     // Median-Tempo
    ch: { n: 50, ms: 50 * 300, misses: 10 },      // langsam und fehleranfällig
    ei: { n: 40, ms: 40 * 150, misses: 0 },
    st: { n: 30, ms: 30 * 200, misses: 0 },
    xy: { n: 7, ms: 7 * 900, misses: 5 },          // zu wenige Messungen
    'e ': { n: 50, ms: 50 * 999, misses: 0 },     // mit Leerzeichen: nie
    'ßz': { n: 50, ms: 50 * 999, misses: 0 },     // Zeichen nicht erlaubt (unten)
    Da: { n: 20, ms: 20 * 250, misses: 0 },
    bad: { n: 99, ms: 1, misses: 0 },              // kein Paar
  };
  const all = slowBigrams(data, null, 10);
  eq(all[0].bg, 'ßz', 'slowBigrams: langsamste zuerst (ohne Zeichenfilter)');
  eq(slowBigrams(data, 'abcdefghijklmnopqrstuvwxyz', 10)[0].bg, 'ch', 'slowBigrams: langsam und fehlerreich zuerst');
  ok(!all.some((e) => e.bg === 'xy'), 'slowBigrams: n < 8 wird ignoriert');
  ok(!all.some((e) => e.bg === 'e ' || e.bg === 'bad'), 'slowBigrams: nur Paare ohne Leerzeichen');
  const sub = slowBigrams(data, 'abcdefghijklmnopqrstuvwxyz ', 10);
  ok(!sub.some((e) => e.bg === 'ßz' || e.bg === 'Da'), 'slowBigrams: beide Zeichen müssen erlaubt sein');
  eq(slowBigrams(data, null, 2).length, 2, 'slowBigrams: Anzahl n');
  const ch = all.find((e) => e.bg === 'ch');
  // Median der msPer von en(150) ch(300) ei(150) st(200) ßz(999) Da(250) = (200+250)/2 = 225
  near(ch.score, (300 / 225) * (1 + 4 * (10 / 60)), 0.011, 'slowBigrams: score-Formel');
  eq(ch.msPer, 300, 'slowBigrams: msPer');
  near(ch.rate, 10 / 60, 0.001, 'slowBigrams: rate');
  eq(slowBigrams(null, null).length, 0, 'slowBigrams ohne Daten');
  eq(slowBigrams({}, 'abc').length, 0, 'slowBigrams leer');

  // Vergleich mit Folgen gleicher Art: Gleicher-Finger-Folgen sind grundsätzlich langsamer und
  // landen nicht automatisch oben; Doppelbuchstaben zählen nicht.
  const typed = {
    de: { n: 40, ms: 40 * 250, misses: 0 }, ft: { n: 40, ms: 40 * 250, misses: 0 }, ju: { n: 40, ms: 40 * 250, misses: 0 },
    ki: { n: 40, ms: 40 * 250, misses: 0 }, lo: { n: 40, ms: 40 * 250, misses: 0 },
    en: { n: 40, ms: 40 * 150, misses: 0 }, ei: { n: 40, ms: 40 * 150, misses: 0 }, ch: { n: 40, ms: 40 * 150, misses: 0 },
    al: { n: 40, ms: 40 * 150, misses: 0 }, fj: { n: 40, ms: 40 * 150, misses: 0 }, ie: { n: 40, ms: 40 * 200, misses: 0 },
    ss: { n: 40, ms: 40 * 900, misses: 0 }, ll: { n: 40, ms: 40 * 900, misses: 0 },
  };
  const tl = slowBigrams(typed, null, 20);
  eq(tl[0].bg, 'ie', 'slowBigrams: langsamer Handwechsel zuerst (Vergleich je Art)');
  ok(!tl.some((e) => e.bg === 'ss' || e.bg === 'll'), 'slowBigrams: Doppelbuchstaben zählen nicht');
  near(tl.find((e) => e.bg === 'de').score, 1, 0.001, 'slowBigrams: Gleicher-Finger-Folge im Mittel ihrer Art');
}

// ---------------------------------------------------------------------------
// 3. Texte: nur erlaubte Zeichen, sauberes Leerzeichen, passende Länge

function randomKeys(chars, r) {
  const keys = {};
  for (const c of chars) {
    if (c === ' ') continue;
    if (r() < 0.2) continue;
    const hits = Math.floor(r() * 200);
    keys[c] = { hits, misses: Math.floor(r() * hits * 0.15), ms: hits * (120 + r() * 400) };
  }
  return keys;
}
function randomBigrams(chars, r) {
  const cs = [...chars].filter((c) => c !== ' ');
  const out = {};
  for (let i = 0; i < 80 && cs.length; i++) {
    const bg = cs[Math.floor(r() * cs.length)] + cs[Math.floor(r() * cs.length)];
    const n = Math.floor(r() * 60);
    out[bg] = { n, ms: n * (100 + r() * 500), misses: Math.floor(r() * 6) };
  }
  return out;
}

{
  const r = rng(7);
  const LENS = [40, 120, 300, 800];
  let texts = 0;
  for (let u = 1; u <= 22; u++) {
    const chars = charsUpToUnit(u);
    const cs = set(chars);
    for (const L of LENS) {
      for (let k = 0; k < (L >= 800 ? 3 : RUNS / 2); k++) {
        const st = { keys: randomKeys(chars, r) };
        const bgs = k % 2 ? randomBigrams(chars, r) : {};
        checkText(bigramDrill(bgs, chars, L), cs, L, `bigramDrill u${u} L${L}`);
        checkText(practiceText(chars, L), cs, L, `practiceText u${u} L${L}`, { minF: 0.6, maxF: 1.5 });
        checkText(reviewText(st, chars, L), cs, L, `reviewText u${u} L${L}`);
        checkText(reviewText({}, chars, L), cs, L, `reviewText ohne Daten u${u} L${L}`);
        checkText(wordDrill(chars, L), cs, L, `wordDrill u${u} L${L}`);
        texts += 5;
      }
    }
  }
  // Zeichensätze, die nicht aus dem Kurs stammen (das Leerzeichen ist immer erlaubt).
  for (const chars of ['fj ', 'a ', 'asdf jklö', 'abc', 'xyz ', 'ÄÖÜäöüß ', '12345 ', 'aeiou ']) {
    const cs = set(chars + ' ');
    checkText(bigramDrill({}, chars, 100), cs, 100, `bigramDrill "${chars}"`);
    checkText(practiceText(chars, 100), cs, 100, `practiceText "${chars}"`);
    checkText(reviewText({}, chars, 100), cs, 100, `reviewText "${chars}"`);
    checkText(wordDrill(chars, 100), cs, 100, `wordDrill "${chars}"`);
  }
  // Natürliche Texte in der Tempo-Phase sind echte Sätze.
  const t = practiceText(charsUpToUnit(21), 400);
  ok(/^[A-ZÄÖÜ"(]/.test(t) && /[.!?"')]$/.test(t), `practiceText: kein ganzer Satz: "${t.slice(0, 60)}"`);
  // Wortübung nutzt häufige Wörter.
  const wd = wordDrill(charsUpToUnit(21), 600).split(' ');
  const fw = new Set(FREQUENT_WORDS);
  ok(wd.filter((w) => fw.has(w)).length / wd.length > 0.5, 'wordDrill: zu wenige häufige Wörter');
  // Buchstabenfolgen-Drill enthält die Ziel-Folgen.
  const slowData = { ch: { n: 60, ms: 60 * 500, misses: 9 }, en: { n: 60, ms: 60 * 150, misses: 0 }, ei: { n: 60, ms: 60 * 160, misses: 0 } };
  const bd = bigramDrill(slowData, charsUpToUnit(21), 500);
  const chCount = (bd.match(/ch/g) || []).length;
  ok(chCount >= 8, `bigramDrill: Ziel-Folge "ch" zu selten (${chCount}x)`);
  // Wiederholung: schwache Taste kommt häufiger vor.
  const chars9 = charsUpToUnit(9);
  const weakSt = { keys: {} };
  const evenSt = { keys: {} };
  for (const c of chars9) {
    if (c === ' ') continue;
    weakSt.keys[c] = { hits: 200, misses: c === 'w' ? 60 : 2, ms: 200 * 200 };
    evenSt.keys[c] = { hits: 200, misses: 2, ms: 200 * 200 };
  }
  const shareOf = (st) => {
    const rv = Array.from({ length: 50 }, () => reviewText(st, chars9, 400)).join(' ');
    return (rv.match(/w/g) || []).length / rv.replace(/ /g, '').length;
  };
  const wWeak = shareOf(weakSt);
  const wEven = shareOf(evenSt);
  ok(wWeak > wEven * 1.35, `reviewText: schwache Taste w nicht häufiger (${(wWeak * 100).toFixed(1)} % statt ${(wEven * 100).toFixed(1)} %)`);
  console.log(`Texte geprüft: ${texts + 32}`);
}

// ---------------------------------------------------------------------------
// 4. Hilfen ausblenden

{
  const keys = {};
  for (const c of 'fj') keys[c] = { hits: 40, misses: 1, ms: 1000 };
  eq(shouldFade({ keys, settings: {} }, 'fj '), true, 'shouldFade: 40 Treffer, 2,4 % Fehler');
  eq(shouldFade({ keys, settings: { fadeGuides: false } }, 'fj '), false, 'shouldFade: Einstellung aus');
  eq(shouldFade({ keys: { f: { hits: 39, misses: 0 }, j: keys.j }, settings: {} }, 'fj '), false, 'shouldFade: 39 Treffer');
  eq(shouldFade({ keys: { f: { hits: 40, misses: 2 }, j: keys.j }, settings: {} }, 'fj'), false, 'shouldFade: 4,8 % Fehler');
  eq(shouldFade({ keys: { f: { hits: 48, misses: 2 }, j: keys.j }, settings: {} }, 'fj'), true, 'shouldFade: genau 4 % Fehler');
  eq(shouldFade({ keys, settings: {} }, 'fjd'), false, 'shouldFade: Taste ohne Daten');
  eq(shouldFade({ keys, settings: {} }, ''), false, 'shouldFade: leere Zeichen');
  eq(shouldFade(null, 'fj'), false, 'shouldFade: ohne Zustand');
  eq(shouldFade({ keys }, 'jf jf'), true, 'shouldFade: Text statt Zeichenliste');
}

// ---------------------------------------------------------------------------
// 5. Tagespläne

const DATE = '2026-11-17';
const NOW = new Date(2026, 10, 17, 18, 0, 0);
const STEP_KINDS = new Set(['info', 'review', 'lesson', 'weak', 'bigram', 'words', 'push', 'clean', 'test', 'game']);
const unitTest = (i) => LESSONS.filter((l) => l.unitIndex === i && l.kind === 'test').pop();
const stars = (st, id) => (st.lessons[id] && st.lessons[id].stars) || 0;
const mastered = (st, i) => (i === 0 ? stars(st, 'u00-1') >= 1 : stars(st, unitTest(i).id) >= 2);
const started = (st, i) => LESSONS.some((l) => l.unitIndex === i && st.lessons[l.id] && (st.lessons[l.id].plays > 0 || st.lessons[l.id].stars > 0));

// Lernstand: alle Lektionen vor Index p erledigt. mode 'good' (Tests 2 bis 3 Sterne),
// 'weakTest' (Test der letzten begonnenen Einheit nur 1 Stern), 'random' (zufällige Sterne 1 bis 3).
function makeState(p, { mode = 'good', r = Math.random, apmHist = 0, minutes = 15, keys = false, newUnits = null, limitNew = true, bigrams = false } = {}) {
  const lessons = {};
  const lastUnit = p > 0 ? LESSONS[p - 1].unitIndex : -1;
  for (const l of LESSONS) {
    if (l.index >= p) continue;
    let s = 1 + Math.floor(r() * 3);
    if (l.kind === 'info') s = 3;
    else if (l.kind === 'test' && mode === 'good') s = 2 + Math.floor(r() * 2);
    else if (l.kind === 'test' && mode === 'weakTest') s = l.unitIndex === lastUnit ? 1 : 2;
    lessons[l.id] = { stars: s, apm: Math.round(40 + r() * 200), acc: 0.95, plays: 1 + Math.floor(r() * 3) };
  }
  const chars = charsUpToUnit(Math.max(1, lastUnit));
  const state = {
    lessons,
    keys: keys ? randomKeys(chars, r) : {},
    bigrams: bigrams ? randomBigrams(chars, r) : {},
    settings: { dailyGoal: minutes, limitNew, fadeGuides: true },
    daily: { date: DATE, sec: 0, newUnits: newUnits || [] },
    totals: { sec: 0, keys: 0, sessions: 0 },
    tempo: { level: 0, best: 0, tests: [] },
  };
  const history = apmHist ? Array.from({ length: 12 }, (_, i) => ({ t: i + 1, apm: apmHist, acc: 0.96, sec: 60 })) : [];
  return { state, history };
}

function checkPlan(state, history, M, where) {
  const before = JSON.stringify(state);
  const errs = _debug.errors;
  const plan = buildPlan(state, history, { minutes: M, date: DATE });
  eq(_debug.errors, errs, `${where}: Fehler beim Bauen (${_debug.lastError && _debug.lastError.message})`);
  eq(JSON.stringify(state), before, `${where}: buildPlan verändert den Zustand`);
  eq(plan.date, DATE, `${where}: date`);
  eq(plan.minutes, M, `${where}: minutes`);
  ok(Array.isArray(plan.done) && plan.done.length === 0, `${where}: done nicht leer`);
  const done = courseDone(state);
  eq(plan.phase, done ? 'tempo' : 'course', `${where}: phase`);
  const steps = plan.steps;
  if (!ok(Array.isArray(steps) && steps.length > 0, `${where}: keine Schritte`)) return plan;
  steps.forEach((s, i) => {
    eq(s.id, `s${i + 1}`, `${where}: Schritt-ID`);
    ok(STEP_KINDS.has(s.kind), `${where}: unbekannte Art ${s.kind}`);
    ok(typeof s.title === 'string' && s.title.length > 2 && s.title.length <= 60, `${where}: Titel "${s.title}"`);
    ok(typeof s.desc === 'string' && s.desc.length > 10 && s.desc.length <= 160, `${where}: Beschreibung "${s.desc}"`);
    ok(!UI_FORBIDDEN.test(s.title + s.desc), `${where}: typografische Zeichen oder Emoji in "${s.title} ${s.desc}"`);
    // Kurze Blöcke: Lektionen höchstens etwa 5 Min, alles andere höchstens 4,5 Min.
    const maxMin = s.kind === 'lesson' ? 6 : 4.5;
    ok(Number.isFinite(s.minutes) && s.minutes > 0 && s.minutes <= maxMin, `${where}: ${s.kind} ${s.minutes} Min`);
    if (s.kind === 'lesson' || s.kind === 'info') ok(!!lessonById(s.lessonId), `${where}: Lektion ${s.lessonId} fehlt`);
    else ok(Number.isInteger(s.unitIndex) && s.unitIndex >= 1 && s.unitIndex <= 22, `${where}: unitIndex ${s.unitIndex}`);
    if (s.length !== undefined) ok(Number.isFinite(s.length) && s.length >= 20 && s.length <= 5000, `${where}: Länge ${s.length}`);
  });
  const sum = steps.reduce((a, s) => a + s.minutes, 0);
  ok(sum >= M * 0.8 - 1e-9 && sum <= M * 1.2 + 1e-9, `${where}: Summe ${sum} Min bei Ziel ${M}`);
  eq(nextStep(plan), steps[0], `${where}: nextStep`);

  if (plan.phase === 'course') {
    const pos = coursePosition(state, DATE);
    // Tag 1: Info-Lektion zuerst.
    if (stars(state, 'u00-1') < 1) eq(steps[0].kind, 'info', `${where}: Tag 1 beginnt nicht mit der Info-Lektion`);
    else ok(!steps.some((s) => s.kind === 'info'), `${where}: Info-Lektion ist schon erledigt`);
    // Erste nicht gemeisterte Einheit.
    let U = 0;
    for (let i = 1; i <= 21; i++) if (!mastered(state, i)) { U = i; break; }
    if (U) eq(pos.unit, U, `${where}: aktuelle Einheit`);
    const lessonSteps = steps.filter((s) => s.kind === 'lesson');
    ok(lessonSteps.length >= 1, `${where}: keine Lektion im Kursplan`);
    // Meisterschaft vor Neuem: nichts nach der ersten nicht gemeisterten Einheit.
    for (const s of lessonSteps) {
      const l = lessonById(s.lessonId);
      ok(l.unitIndex <= pos.unit, `${where}: ${l.id} liegt hinter der nicht gemeisterten Einheit u${pos.unit}`);
      eq(l.unitIndex, pos.workUnit, `${where}: Lektion ${l.id} gehört nicht zur Arbeitseinheit`);
    }
    // Höchstens eine neue Einheit pro Tag.
    const newUnitsInPlan = new Set(lessonSteps.map((s) => lessonById(s.lessonId).unitIndex).filter((i) => !started(state, i)));
    ok(newUnitsInPlan.size <= 1, `${where}: mehr als eine neue Einheit`);
    const others = (state.daily.newUnits || []).filter((id) => id !== 'u00' && id !== UNITS[pos.unit].id);
    if (state.settings.limitNew !== false && state.daily.date === DATE && others.length && !started(state, pos.unit) && pos.lastMastered >= 1) {
      eq(newUnitsInPlan.size, 0, `${where}: neue Einheit trotz limitNew`);
      ok(pos.blocked, `${where}: blocked erwartet`);
    }
    // Reihenfolge: jede Lektion ist freigeschaltet, wenn die vorherigen Schritte geschafft sind.
    const prog = JSON.parse(JSON.stringify(state.lessons));
    for (const s of steps) {
      if (s.kind !== 'lesson' && s.kind !== 'info') continue;
      ok(isUnlocked(s.lessonId, prog, false), `${where}: ${s.lessonId} ist an dieser Stelle gesperrt`);
      prog[s.lessonId] = { stars: Math.max(1, (prog[s.lessonId] && prog[s.lessonId].stars) || 0) };
    }
    // Wiederholung nur mit früher gelernten Tasten.
    for (const s of steps.filter((x) => x.kind === 'review')) ok(s.unitIndex <= pos.workUnit, `${where}: Wiederholung mit späteren Tasten`);
    // Täglicher 1-Minuten-Test ab u04.
    const tests = steps.filter((s) => s.kind === 'test');
    eq(tests.length, pos.unit >= 4 ? 1 : 0, `${where}: 1-Minuten-Test`);
    for (const t of tests) eq(t.timeLimit, 60, `${where}: Test 60 s`);
    // Test direkt nach der Wiederholung (ohne Wiederholung nach der ersten Lektion), vor allem anderen.
    if (tests.length) {
      const ti = steps.indexOf(tests[0]);
      const ri = steps.findIndex((s) => s.kind === 'review');
      if (ri >= 0) eq(ti, ri + 1, `${where}: Test direkt nach der Wiederholung`);
      else ok(ti >= 1 && steps[ti - 1].kind === 'lesson', `${where}: Test nach der ersten Lektion`);
    }
    // Lektionen höchstens zweimal.
    const cnt = {};
    for (const s of lessonSteps) cnt[s.lessonId] = (cnt[s.lessonId] || 0) + 1;
    ok(Object.values(cnt).every((n) => n <= 2), `${where}: Lektion mehr als zweimal`);
  } else {
    const kinds = steps.map((s) => s.kind);
    for (const k of ['review', 'bigram', 'words', 'push', 'clean', 'test']) ok(kinds.includes(k), `${where}: Tempo-Plan ohne ${k}`);
    eq(kinds[0], 'review', `${where}: Tempo-Plan beginnt mit Aufwärmen`);
    // Stufenprüfung direkt nach dem Aufwärmen: jeden Tag ausgeruht und unter gleichen Bedingungen.
    eq(kinds[1], 'test', `${where}: Stufenprüfung direkt nach dem Aufwärmen`);
    eq(kinds.filter((k) => k === 'test').length, 1, `${where}: genau eine Stufenprüfung`);
    const cw = currentWpm(state, history);
    for (const s of steps.filter((x) => x.kind === 'push')) eq(s.pace, Math.max(20, Math.round(cw * 1.12)), `${where}: Schrittmacher-Tempo`);
    for (const s of steps) {
      ok(s.minutes <= 4.5, `${where}: Block ${s.title} zu lang (${s.minutes})`);
      eq(s.unitIndex, 21, `${where}: Tempo-Schritt mit allen Zeichen`);
    }
    eq(steps.find((s) => s.kind === 'test').timeLimit, 60, `${where}: Stufenprüfung 60 s`);
    // Anteile ungefähr wie vorgesehen.
    const share = (k) => steps.filter((s) => s.kind === k).reduce((a, s) => a + s.minutes, 0) / sum;
    near(share('bigram'), 0.25, 0.08, `${where}: Anteil Buchstabenfolgen`);
    near(share('push'), 0.25, 0.08, `${where}: Anteil Schrittmacher`);
  }
  return plan;
}

function checkStepTexts(plan, state, where) {
  for (const s of plan.steps) {
    const setup = stepSetup(s, state);
    if (!ok(!!setup, `${where}: stepSetup(${s.kind}) leer`)) continue;
    const chars = set(stepChars(s));
    if (s.kind === 'info') { eq(setup.kind, 'info', `${where}: info`); continue; }
    eq(setup.kind, RECORD_KIND[s.kind], `${where}: record-kind ${s.kind}`);
    checkText(setup.text, chars, s.kind === 'lesson' ? 0 : s.length, `${where}: Text ${s.kind} ${s.title}`, { minF: 0.55, maxF: 1.5 });
    checkText(setup.regenerate(), chars, 0, `${where}: regenerate ${s.kind}`);
    if (s.kind === 'push') eq(setup.pacerWpm, s.pace, `${where}: pacerWpm`);
    if (s.kind === 'test') { eq(setup.timeLimit, 60, `${where}: timeLimit`); eq(setup.kind, 'tempotest', `${where}: Test wird als tempotest gespeichert`); }
    if (s.kind === 'clean') eq(setup.stopOnError, true, `${where}: sauber schreiben hält bei Fehlern an`);
  }
}

{
  const r = rng(42);
  let plans = 0;
  const positions = [];
  for (let p = 0; p <= LESSONS.length; p++) positions.push(p);
  for (const p of positions) {
    for (const M of PLAN_MINUTES) {
      for (const mode of ['good', 'weakTest', 'random']) {
        const apmHist = [0, 45, 120, 300][(p + M) % 4];
        const { state, history } = makeState(p, { mode, r, apmHist, minutes: M, keys: p % 3 !== 0, bigrams: p % 2 === 0 });
        const where = `p${p} ${mode} ${M}min apm${apmHist}`;
        const plan = checkPlan(state, history, M, where);
        plans += 1;
        if ((p + M) % 7 === 0 || p === LESSONS.length) checkStepTexts(plan, state, where);
      }
    }
  }
  // Höchstens eine neue Einheit: heute wurde schon eine andere Einheit begonnen.
  for (let u = 2; u <= 21; u++) {
    const first = LESSONS.find((l) => l.unitIndex === u);
    for (const M of PLAN_MINUTES) {
      const prev = `u${String(u - 1).padStart(2, '0')}`;
      const { state, history } = makeState(first.index, { r, minutes: M, keys: true, newUnits: [prev] });
      const plan = checkPlan(state, history, M, `limitNew u${u} ${M}min`);
      const pos = coursePosition(state, DATE);
      ok(pos.blocked, `limitNew u${u}: nicht blockiert`);
      ok(plan.steps.filter((s) => s.kind === 'lesson').every((s) => lessonById(s.lessonId).unitIndex === u - 1),
        `limitNew u${u}: Plan festigt nicht die vorige Einheit`);
      ok(plan.steps.some((s) => s.kind === 'lesson' && /keine neue Einheit|Festigen/.test(s.desc)), `limitNew u${u}: Hinweis fehlt`);
      // Ohne limitNew darf die neue Einheit beginnen.
      const free = makeState(first.index, { r, minutes: M, keys: true, newUnits: [prev], limitNew: false });
      const plan2 = checkPlan(free.state, free.history, M, `limitNew aus u${u} ${M}min`);
      ok(plan2.steps.some((s) => s.kind === 'lesson' && lessonById(s.lessonId).unitIndex === u), `limitNew aus u${u}: neue Einheit fehlt`);
      // Die heute schon begonnene Einheit darf weiterlaufen.
      const same = makeState(first.index + 1, { r, minutes: M, keys: true, newUnits: [`u${String(u).padStart(2, '0')}`] });
      const plan3 = checkPlan(same.state, same.history, M, `limitNew gleiche Einheit u${u} ${M}min`);
      ok(plan3.steps.some((s) => s.kind === 'lesson' && lessonById(s.lessonId).unitIndex === u), `limitNew u${u}: begonnene Einheit wird nicht fortgesetzt`);
      plans += 3;
    }
  }
  // Meisterschaft: Test der Einheit hat nur 1 Stern -> keine Lektion der nächsten Einheit.
  for (let u = 1; u <= 20; u++) {
    const next = LESSONS.find((l) => l.unitIndex === u + 1);
    for (const M of PLAN_MINUTES) {
      const { state, history } = makeState(next.index, { mode: 'weakTest', r, minutes: M, keys: true });
      const plan = checkPlan(state, history, M, `Meisterschaft u${u} ${M}min`);
      ok(plan.steps.some((s) => s.kind === 'lesson' && s.lessonId === unitTest(u).id), `Meisterschaft u${u}: Test fehlt im Plan`);
      ok(!plan.steps.some((s) => s.kind === 'lesson' && lessonById(s.lessonId).unitIndex > u), `Meisterschaft u${u}: Lektion der nächsten Einheit`);
      plans += 1;
    }
  }
  // Tag 1 mit jeder Minutenwahl und leerem Zustand.
  for (const M of PLAN_MINUTES) {
    const plan = checkPlan({ settings: { dailyGoal: M }, lessons: {}, daily: {} }, [], M, `leer ${M}min`);
    eq(plan.steps[0].lessonId, 'u00-1', `leer ${M}min: Info zuerst`);
    eq(plan.steps[1].lessonId, 'u01-1', `leer ${M}min: dann die erste Lektion`);
    checkStepTexts(plan, {}, `leer ${M}min`);
    plans += 1;
  }
  // Völlig kaputter Zustand: nie leer, nie ein Absturz.
  for (const st of [null, undefined, {}, { lessons: null, settings: null, daily: null, keys: 5 }, { lessons: { 'u01-1': 'x' } }]) {
    const plan = buildPlan(st, null, { date: DATE });
    ok(plan.steps.length > 0 && plan.minutes === 15, `kaputter Zustand ${JSON.stringify(st)}: Plan`);
    plans += 1;
  }
  // Tempo-Phase mit verschiedenen Tempi und Daten.
  for (const wpm of [0, 25, 48, 80, 104, 140, 170]) {
    for (const M of PLAN_MINUTES) {
      const { state, history } = makeState(LESSONS.length, { r, minutes: M, keys: true, bigrams: true });
      if (wpm) state.tempo.tests = Array.from({ length: 6 }, (_, i) => ({ t: i + 1, wpm, acc: 0.97, sec: 60, practiceSec: 6000 + i * 600 }));
      state.tempo.level = levelsPassedBy({ wpm, acc: 0.97 });
      const plan = checkPlan(state, history, M, `tempo ${wpm}wpm ${M}min`);
      checkStepTexts(plan, state, `tempo ${wpm}wpm ${M}min`);
      const test = plan.steps.find((s) => s.kind === 'test');
      if (state.tempo.level >= 24) ok(/Alle 24 Stufen/.test(test.desc), `tempo ${wpm}: Text nach allen Stufen`);
      else ok(test.desc.includes(`${LEVELS[state.tempo.level].wpm} WPM`), `tempo ${wpm}: Stufe im Text`);
      plans += 1;
    }
  }
  // courseDone: u01 bis u21 mit Stern reicht, u22 egal.
  {
    const { state } = makeState(LESSONS.find((l) => l.unitIndex === 22).index);
    eq(courseDone(state), true, 'courseDone nach u21');
    delete state.lessons['u21-5'];
    eq(courseDone(state), false, 'courseDone ohne u21-Test');
    eq(courseDone({}), false, 'courseDone leer');
  }
  // Minuten: 5 -> 10, Unsinn -> 15, sonst die Einstellung.
  eq(buildPlan({ settings: { dailyGoal: 5 } }, [], { date: DATE }).minutes, 10, 'dailyGoal 5 -> 10');
  eq(buildPlan({ settings: { dailyGoal: 'x' } }, [], { date: DATE }).minutes, 15, 'dailyGoal Unsinn -> 15');
  eq(buildPlan({ settings: { dailyGoal: 30 } }, [], { date: DATE }).minutes, 30, 'dailyGoal 30');
  eq(buildPlan({ settings: { dailyGoal: 30 } }, [], { minutes: 20, date: DATE }).minutes, 20, 'minutes überschreibt dailyGoal');
  console.log(`Pläne geprüft: ${plans}`);
}

// planForToday und nextStep
{
  const { state, history } = makeState(30, { keys: true, minutes: 20 });
  const fresh = planForToday(state, history, NOW);
  eq(fresh.date, DATE, 'planForToday: Datum');
  ok(fresh !== state.plan, 'planForToday: neuer Plan, wenn keiner gespeichert ist');
  state.plan = fresh;
  eq(planForToday(state, history, NOW), fresh, 'planForToday: gespeicherter Plan bleibt');
  state.plan = { ...fresh, done: ['s1', 's2'] };
  const kept = planForToday(state, history, NOW);
  eq(kept, state.plan, 'planForToday: gespeicherter Plan mit erledigten Schritten bleibt');
  eq(nextStep(kept).id, 's3', 'nextStep überspringt erledigte Schritte');
  eq(nextStep({ ...kept, done: kept.steps.map((s) => s.id) }), null, 'nextStep: alles erledigt');
  eq(nextStep(null), null, 'nextStep(null)');
  eq(nextStep({ steps: [{ id: 's1' }] }).id, 's1', 'nextStep ohne done');
  const tomorrow = new Date(NOW.getTime() + 86400000);
  ok(planForToday(state, history, tomorrow) !== state.plan, 'planForToday: neuer Tag, neuer Plan');
  eq(planForToday(state, history, tomorrow).date, '2026-11-18', 'planForToday: Datum von morgen');
  state.settings.dailyGoal = 10;
  const p10 = planForToday(state, history, NOW);
  ok(p10 !== state.plan && p10.minutes === 10, 'planForToday: andere Minuten, neuer Plan');
  state.settings.dailyGoal = 20;
  state.plan = { ...fresh, phase: 'tempo' };
  ok(planForToday(state, history, NOW) !== state.plan, 'planForToday: andere Phase, neuer Plan');
  state.plan = { ...fresh, steps: [] };
  ok(planForToday(state, history, NOW).steps.length > 0, 'planForToday: leerer gespeicherter Plan wird ersetzt');
  state.plan = { ...fresh, steps: [{ id: 's1', kind: 'lesson', lessonId: 'gibtsnicht', minutes: 3 }] };
  ok(planForToday(state, history, NOW) !== state.plan, 'planForToday: kaputter Plan wird ersetzt');
  eq(stepText({ kind: 'info', lessonId: 'u00-1' }, state), '', 'stepText info');
  eq(stepSetup(null, state), null, 'stepSetup(null)');
}

// ---------------------------------------------------------------------------
// 6. Prognose

const DAY = 86400000;
// unit 21: Tests mit allen Buchstaben (vergleichbar, siehe tempo.js COMPARABLE_UNIT).
function powerTests({ a, b, days, perDay = 20, startMin = 20, noise = 0, seed = 1, testsPerDay = 1, t0 = NOW.getTime() - days * DAY, unit = 21 }) {
  const r = rng(seed);
  const tests = [];
  for (let d = 0; d < days; d++) {
    const min = startMin + d * perDay;
    for (let k = 0; k < testsPerDay; k++) {
      // Weitere Tests am Tag sind schwächer: der Tagesbestwert folgt dem Gesetz.
      const f = (1 + noise * (2 * r() - 1)) * (k ? 0.9 : 1);
      tests.push({ t: t0 + d * DAY + k * 600000, wpm: Math.round(a * min ** b * f * 100) / 100, acc: 0.96, sec: 60, practiceSec: min * 60, unit });
    }
  }
  return tests;
}
function histFor(days, minPerDay, now = NOW) {
  const out = [];
  for (let d = 0; d < days; d++) out.push({ t: now.getTime() - d * DAY - 3600000, apm: 150, acc: 0.95, sec: minPerDay * 60 });
  return out.reverse();
}
function projState(tests, extra = {}) {
  const last = tests[tests.length - 1];
  return { tempo: { level: 0, best: Math.max(0, ...tests.map((t) => t.wpm)), tests }, totals: { sec: last ? last.practiceSec : 0 }, settings: { dailyGoal: 20 }, ...extra };
}

{
  // need-data
  let p = projection({}, [], NOW);
  eq(p.status, 'need-data', 'Prognose ohne Tests');
  eq(p.needTests, 5, 'needTests ohne Tests');
  eq(p.needDays, 3, 'needDays ohne Tests');
  eq(p.goal, 100, 'Ziel 100');
  eq(p.a, null, 'a ohne Daten');
  ok(Array.isArray(p.points) && p.points.length === 0, 'points leer');
  p = projection(projState(powerTests({ a: 8, b: 0.35, days: 4 })), histFor(4, 20), NOW);
  eq(p.status, 'need-data', 'Prognose mit 4 Tests');
  eq(p.needTests, 1, 'needTests mit 4 Tests');
  eq(p.needDays, 0, 'needDays mit 4 Tagen');
  p = projection(projState(powerTests({ a: 8, b: 0.35, days: 2, testsPerDay: 3 })), histFor(2, 20), NOW);
  eq(p.status, 'need-data', 'Prognose mit 6 Tests an 2 Tagen');
  eq(p.needTests, 0, 'needTests mit 6 Tests');
  eq(p.needDays, 1, 'needDays mit 2 Tagen');
  eq(p.points.length, 2, 'Tagesbestwerte: ein Punkt je Tag');

  // Potenzgesetz ohne Rauschen: a und b exakt.
  const exact = powerTests({ a: 8, b: 0.35, days: 40 });
  p = projection(projState(exact), histFor(14, 20), NOW);
  eq(p.status, 'ok', 'Prognose exakt: Status');
  near(p.b, 0.35, 0.001, 'Prognose exakt: b');
  near(p.a, 8, 0.02, 'Prognose exakt: a');
  near(p.r2, 1, 0.001, 'Prognose exakt: r2');
  eq(p.points.length, 40, 'Prognose exakt: Punkte');
  eq(p.minutesPerDay, 20, 'minutesPerDay aus den letzten 14 Tagen');
  // Plausibilität: a * (curMin + minutesNeeded)^b ≈ Ziel.
  near(8 * (p.curMin + p.minutesNeeded) ** 0.35, p.goal, 0.6, 'Prognose exakt: Ziel auf der Kurve');
  ok(p.date instanceof Date && p.date > NOW, 'Prognose: Datum in der Zukunft');
  eq(p.days, Math.ceil(p.minutesNeeded / p.minutesPerDay), 'Prognose: Tage bei täglichem Üben');
  ok(p.goalMin > p.curMin, 'Prognose: goalMin hinter curMin');
  ok(['low', 'medium', 'high'].includes(p.confidence), `Prognose: confidence ${p.confidence}`);
  // Weite Verlängerung (Ziel bei vielfacher Übungszeit) gilt als unsicher.
  const farTests = powerTests({ a: 3, b: 0.45, days: 20, perDay: 5, startMin: 10 });
  const far = projection(projState(farTests), histFor(14, 5), NOW);
  if (far.status === 'ok') eq(far.confidence, 'low', 'Prognose: weite Verlängerung ist unsicher');
  eq(projection({}, [], NOW).confidence, null, 'confidence ohne Daten');

  // Mit Rauschen (±8 %), mehreren Tests am Tag und einem groben Ausreißer.
  for (const seed of [1, 2, 3, 4, 5]) {
    const tests = powerTests({ a: 6, b: 0.4, days: 50, noise: 0.08, seed, testsPerDay: 2, perDay: 15 });
    const q = projection(projState(tests), histFor(14, 15), NOW);
    near(q.b, 0.4, 0.05, `Prognose Rauschen ${seed}: b`);
    near(q.a / 6, 1, 0.25, `Prognose Rauschen ${seed}: a`);
    ok(q.r2 > 0.8, `Prognose Rauschen ${seed}: r2 ${q.r2}`);
    eq(q.status, 'ok', `Prognose Rauschen ${seed}: Status`);
    // Ausreißer: ein Tag mit doppeltem Wert, einer mit einem Drittel.
    const t2 = tests.map((t) => ({ ...t }));
    t2[30].wpm *= 2.2;
    t2[61].wpm /= 3;
    t2[62].wpm /= 3;
    const o = projection(projState(t2), histFor(14, 15), NOW);
    near(o.b, 0.4, 0.06, `Prognose Ausreißer ${seed}: b`);
    ok(o.points.some((pt) => pt.outlier), `Prognose Ausreißer ${seed}: Ausreißer markiert`);
  }

  // Wenige Punkte (5 Tests an 3 Tagen) reichen für eine Schätzung.
  const few = powerTests({ a: 8, b: 0.35, days: 3, testsPerDay: 2 });
  p = projection(projState(few), histFor(3, 20), NOW);
  ok(p.status === 'ok' || p.status === 'slow', `Prognose mit 6 Tests an 3 Tagen: ${p.status}`);
  near(p.b, 0.35, 0.01, 'Prognose wenige Punkte: b');

  // Nullwerte und kaputte Einträge werden ignoriert.
  const z = exact.map((t) => ({ ...t }));
  z.push({ t: NOW.getTime() - 3 * DAY, wpm: 0, acc: 0, sec: 60, practiceSec: 99999 });
  z.push({ t: NOW.getTime() - 2 * DAY, wpm: 90, acc: 0.9, sec: 60, practiceSec: 0 });
  z.push({ t: 0, wpm: 50 }, null, 'x', { wpm: NaN, t: 5 });
  p = projection(projState(z.filter((t) => t && typeof t === 'object' && t.wpm)), histFor(14, 20), NOW);
  near(p.b, 0.35, 0.001, 'Prognose mit Nullwerten: b');
  ok(p.points.every((pt) => Number.isFinite(pt.min) && pt.min >= 1 && pt.wpm > 0), 'Prognose: Punkte ohne Nullwerte');
  p = projection({ tempo: { tests: z }, totals: { sec: 'x' } }, null, NOW);
  ok(['ok', 'slow', 'need-data'].includes(p.status), 'Prognose mit kaputten Daten stürzt nicht ab');

  // Flache Kurve: kein Fortschritt -> slow.
  const flat = powerTests({ a: 40, b: 0, days: 20 });
  p = projection(projState(flat), histFor(14, 20), NOW);
  eq(p.status, 'slow', 'Prognose flach: slow');
  eq(p.date, null, 'Prognose flach: kein Datum');
  // Fallende Kurve -> slow.
  p = projection(projState(powerTests({ a: 60, b: -0.1, days: 20 })), histFor(14, 20), NOW);
  eq(p.status, 'slow', 'Prognose fallend: slow');
  // Sehr langsamer Anstieg: über 3 Jahre -> slow.
  p = projection(projState(powerTests({ a: 20, b: 0.05, days: 30, perDay: 10 })), histFor(14, 10), NOW);
  eq(p.status, 'slow', 'Prognose über 3 Jahre: slow');
  // Seltenes Üben verschiebt das Datum (Kalendertage), nicht die Übungstage.
  const sparse = [];
  for (let d = 0; d < 14; d += 2) sparse.push({ t: NOW.getTime() - (13 - d) * DAY, apm: 150, acc: 0.95, sec: 1200 });
  const pd = projection(projState(exact), sparse, NOW);
  const pdDaily = projection(projState(exact), histFor(14, 20), NOW);
  eq(pd.practiceDays, pdDaily.practiceDays, 'Prognose: gleiche Übungstage bei gleicher Minutenzahl');
  ok(pd.days > pdDaily.days * 1.5, `Prognose: seltenes Üben dauert länger (${pd.days} vs ${pdDaily.days})`);
  near(pd.perWeek, 3.5, 0.6, 'Prognose: Übungstage pro Woche');
  // minutesPerDay mindestens 5 und ohne Verlauf aus dem Tagesziel.
  eq(projection(projState(exact), histFor(14, 2), NOW).minutesPerDay, 5, 'minutesPerDay mindestens 5');
  eq(projection(projState(exact), [], NOW).minutesPerDay, 20, 'minutesPerDay ohne Verlauf = Tagesziel');
  // Alte Einträge (vor 14 Tagen) zählen nicht.
  const old = histFor(30, 60).slice(0, 10);
  eq(projection(projState(exact), old.concat(histFor(5, 12)), NOW).minutesPerDay, 12, 'minutesPerDay nur letzte 14 Tage');

  // Je Tag zählt der erste Test, nicht der beste (kein Auswahleffekt durch mehrere Versuche).
  {
    const two = powerTests({ a: 8, b: 0.35, days: 10 });
    const extra = two.map((t) => ({ ...t, t: t.t + 600000, wpm: t.wpm * 1.5 }));
    const q = projection(projState([...two, ...extra].sort((x, y) => x.t - y.t)), histFor(10, 20), NOW);
    eq(q.points.length, 10, 'erster Test je Tag: ein Punkt je Tag');
    ok(q.points.every((pt, i) => pt.wpm === two[i].wpm), 'erster Test je Tag: späterer, besserer Versuch zählt nicht für die Kurve');
    eq(q.best, Math.round(Math.max(...extra.map((t) => t.wpm))), 'erster Test je Tag: Bestwert bleibt der beste Test');
  }

  // Nur vergleichbare Tests (ab Einheit 17) anpassen, sobald es genug davon gibt.
  {
    const early = powerTests({ a: 3, b: 0.55, days: 20, perDay: 20 }).map((t) => ({ ...t, unit: 8 }));
    const t0 = early[early.length - 1].t + DAY;
    const lateAll = Array.from({ length: 40 }, (_, d) => {
      const min = 420 + d * 20;
      return { t: t0 + d * DAY, wpm: Math.round(8 * min ** 0.35 * 100) / 100, acc: 0.96, sec: 60, practiceSec: min * 60, unit: 21 };
    });
    const nowAfter = new Date(lateAll[lateAll.length - 1].t + DAY);
    let q = projection(projState([...early, ...lateAll]), histFor(14, 20, nowAfter), nowAfter);
    eq(q.mixed, false, 'vergleichbare Tests: nicht gemischt');
    near(q.b, 0.35, 0.002, 'vergleichbare Tests: b nur aus Tests mit allen Buchstaben');
    ok(q.points.filter((pt) => pt.early).every((pt) => !pt.inFit), 'vergleichbare Tests: frühe Punkte nicht im Trend');
    ok(q.points.filter((pt) => !pt.early).every((pt) => pt.inFit), 'vergleichbare Tests: späte Punkte im Trend');
    // Zu wenige vergleichbare Tests (Spanne unter Faktor 2): alle Tests, aber als gemischt markiert.
    const lateFew = lateAll.slice(0, 8);
    const nowFew = new Date(lateFew[lateFew.length - 1].t + DAY);
    q = projection(projState([...early, ...lateFew]), histFor(14, 20, nowFew), nowFew);
    eq(q.mixed, true, 'wenige vergleichbare Tests: gemischt');
    ok(q.points.every((pt) => pt.inFit || pt.outlier), 'wenige vergleichbare Tests: alle Punkte in der Trendlinie');
    ok(q.a > 0 && q.b > 0, 'gemischte Tests: Trendlinie vorhanden');
    eq(q.status, 'need-data', 'gemischte Tests: kein Datum');
    eq(q.date, null, 'gemischte Tests: date null');
    eq(q.tooSoon, true, 'genug Tests mit allen Buchstaben, aber Übungszeit noch nicht verdoppelt: tooSoon');
    // Nur Kurs-Tests mit wenigen Tasten (steiler Anstieg, b nahe 1): nie ein Datum.
    q = projection(projState(early), histFor(14, 20, nowFew), nowFew);
    eq(q.status, 'need-data', 'nur Kurs-Tests: kein Datum');
    // Tests ohne Einheit (ältere Stände) gelten als nicht vergleichbar.
    const noUnit = exact.map((t) => ({ ...t, unit: undefined }));
    eq(projection(projState(noUnit), histFor(14, 20), NOW).mixed, true, 'Tests ohne Einheit: gemischt');
  }

  // Datum erst ab doppelter Übungszeit: Trendlinie ja, Datum nein.
  {
    const short = powerTests({ a: 8, b: 0.35, days: 6, startMin: 200, perDay: 20 });   // 200 bis 300 Min
    const q = projection(projState(short), histFor(6, 20), NOW);
    eq(q.status, 'need-data', 'Spanne unter Faktor 2: noch kein Datum');
    eq(q.tooSoon, true, 'Spanne unter Faktor 2: tooSoon');
    ok(q.a > 0 && q.b > 0, 'Spanne unter Faktor 2: Trendlinie vorhanden');
    eq(q.date, null, 'Spanne unter Faktor 2: date null');
    const long = powerTests({ a: 8, b: 0.35, days: 12, startMin: 200, perDay: 20 });   // 200 bis 420 Min
    eq(projection(projState(long), histFor(12, 20), NOW).status, 'ok', 'Spanne ab Faktor 2: Datum');
  }

  // Ziele: 100, dann das nächste Zehnerziel über dem Bestwert, höchstens 150.
  const goalOf = (best) => projection({ tempo: { best, tests: [] } }, [], NOW);
  eq(goalOf(0).goal, 100, 'Ziel bei 0');
  eq(goalOf(99.6).goal, 100, 'Ziel bei 99,6');
  eq(goalOf(100).goal, 110, 'Ziel bei 100');
  eq(goalOf(109).goal, 110, 'Ziel bei 109');
  eq(goalOf(137).goal, 140, 'Ziel bei 137');
  eq(goalOf(149).goal, 150, 'Ziel bei 149');
  eq(goalOf(149).status, 'need-data', 'bei 149 noch nicht erreicht');
  eq(goalOf(150).status, 'reached', 'reached bei 150');
  eq(goalOf(150).goal, 150, 'Ziel bleibt 150');
  eq(goalOf(180).status, 'reached', 'reached über 150');
  // Ziel 100 schon geschafft: Prognose läuft auf 110.
  const fast = powerTests({ a: 20, b: 0.25, days: 30, startMin: 600, perDay: 30 });
  p = projection(projState(fast), histFor(14, 30), NOW);
  ok(p.best >= 100 && p.goal === Math.floor(p.best / 10) * 10 + 10, `Prognose nach 100: Ziel ${p.goal} bei Bestwert ${p.best}`);
  eq(p.status, 'ok', 'Prognose nach 100: Status');
  // Bestwert über 150: reached, auch wenn der Trend flach ist.
  p = projection(projState(powerTests({ a: 155, b: 0, days: 10 })), histFor(10, 20), NOW);
  eq(p.status, 'reached', 'Prognose: reached schlägt slow');
  // Trend liegt schon beim Ziel, Bestwert knapp darunter: 0 Minuten, heute.
  const near99 = powerTests({ a: 30, b: 0.2, days: 20, startMin: 300, perDay: 20 }).map((t) => ({ ...t, wpm: Math.min(t.wpm, 99) }));
  near99[near99.length - 1].wpm = 99;
  p = projection(projState(near99), histFor(14, 20), NOW);
  ok(p.status === 'ok' || p.status === 'slow', `Prognose knapp unter 100: ${p.status}`);
  if (p.status === 'ok') ok(p.minutesNeeded >= 0 && p.days >= 0, 'Prognose knapp unter 100: keine negativen Werte');
}

// ---------------------------------------------------------------------------

console.log(`Tippwerk Plan- und Tempotests: ${checks} Prüfungen.`);
if (failures.length) {
  console.log(`\n${failures.length} Fehler:`);
  for (const f of failures.slice(0, 80)) console.log('  - ' + f);
  if (failures.length > 80) console.log(`  ... und ${failures.length - 80} weitere`);
  process.exit(1);
}
console.log('OK: alle Prüfungen bestanden.');
