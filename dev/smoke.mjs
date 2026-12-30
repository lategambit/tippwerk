// Rauchtest ohne Browser: lädt die Logikmodule in Node und spielt komplette Lektionen durch.
//  - TypingSession über echte textForLesson-Texte (5+ Lektionen): fehlerfrei, mit Fehlern im
//    Modus "Anhalten" und "Weiterschreiben" (inkl. Rücktaste), Zeitlimit, live()/results().
//  - starsFor gegen die Sollformel, Sterne -> Freischaltung -> currentLessonId.
//  - store.record / setGameBest / resetAll im Speicher (ohne localStorage), summary, learnedChars,
//    keyRates, weakestKeys, weaknessDrill, gameWords, sprintText, tempoText, randomParagraph.
//  - charInfo kennt jedes Zeichen aller Lektionen und Texte (Mac und Windows), keyFromEvent.
//  - normalizeOwnText (view-practice.js) mit minimalen DOM-Attrappen.
//
// Aufruf: node dev/smoke.mjs   (Exit-Code 1 bei Fehlern)

/* ---------- Umgebung: steuerbare Uhr und minimale Browser-Globals ---------- */

let clock = 1000;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true, writable: true });
const noop = () => {};
if (typeof globalThis.window === 'undefined') globalThis.window = globalThis;
if (typeof globalThis.addEventListener !== 'function') globalThis.addEventListener = noop;
if (typeof globalThis.document === 'undefined') {
  globalThis.document = { getElementById: () => null, hasFocus: () => true, addEventListener: noop, querySelectorAll: () => [] };
}

const { LESSONS, UNITS, lessonById, nextLessonId, isUnlocked, currentLessonId, charsUpToUnit } = await import('../js/course.js');
const gen = await import('../js/generator.js');
const { starsFor, keyRates, weakestKeys, summary, learnedChars } = await import('../js/stats.js');
const { TypingSession, keyFromEvent } = await import('../js/engine.js');
const { charInfo } = await import('../js/keyboard.js');
const { SENTENCES, PARAGRAPHS } = await import('../js/texts-de.js');
const { store, today } = await import('../js/storage.js');
const { normalizeOwnText } = await import('../js/view-practice.js');

/* ---------- Mini-Testrahmen ---------- */

let checks = 0;
const fails = [];
function ok(cond, msg) {
  checks += 1;
  if (!cond) fails.push(msg);
  return !!cond;
}
function eq(a, b, msg) { return ok(a === b, `${msg}: erwartet ${JSON.stringify(b)}, erhalten ${JSON.stringify(a)}`); }
function section(name) { console.log(`- ${name}`); }

const subsetOf = (text, chars) => { const s = new Set(chars); return [...text].every((c) => s.has(c)); };
const wrongFor = (ch, chars) => [...chars].find((c) => c !== ch && c !== ' ') || (ch === 'x' ? 'y' : 'x');

// Sollformel als Referenz für starsFor.
function refStars(res, target) {
  if (res.acc < 0.9) return 0;
  if (res.acc >= 0.97 && res.apm >= target * 1.25) return 3;
  if (res.acc >= 0.94 && res.apm >= target) return 2;
  return 1;
}

function checkResultShape(res, label) {
  for (const k of ['apm', 'wpm', 'acc', 'sec', 'chars', 'keystrokes', 'errors', 'perKey', 'complete']) {
    ok(k in res, `${label}: results().${k} fehlt`);
  }
  ok(Number.isFinite(res.apm) && res.apm >= 0, `${label}: apm ungültig (${res.apm})`);
  ok(res.acc >= 0 && res.acc <= 1, `${label}: acc außerhalb 0..1 (${res.acc})`);
  eq(res.wpm, Math.round(res.apm / 5), `${label}: wpm = apm/5`);
  ok(Number.isInteger(res.sec) && res.sec >= 0, `${label}: sec keine ganze Zahl (${res.sec})`);
  const s = starsFor(res, 50);
  ok(Number.isInteger(s) && s >= 0 && s <= 3, `${label}: starsFor außerhalb 0..3 (${s})`);
}

// Text Zeichen für Zeichen tippen. plan(i, ch) -> Liste von Aktionen vor dem richtigen Zeichen.
function typeText(text, { stopOnError = true, msPerKey = 200, errorsAt = () => null, timeLimit = 0 } = {}) {
  const finished = [];
  const changes = { n: 0 };
  const s = new TypingSession(text, { stopOnError, timeLimit, onChange: () => { changes.n += 1; }, onFinish: (r) => finished.push(r) });
  const injected = { errors: 0, fixed: 0, left: 0 };
  let guard = 0;
  while (!s.finished && guard++ < text.length * 4 + 10) {
    const i = s.pos;
    const ch = s.current;
    const plan = errorsAt(i, ch);
    if (plan) {
      clock += msPerKey;
      const r = s.input({ type: 'char', ch: plan.wrong });
      injected.errors += 1;
      if (r.kind !== 'miss') fails.push(`Fehltaste an Position ${i} nicht als miss gewertet`);
      checks += 1;
      if (stopOnError) {
        eq(s.pos, i, 'Anhalten: Cursor bleibt beim Fehler stehen');
        const b = s.input({ type: 'back' });
        eq(b.kind, 'noop', 'Anhalten: Rücktaste ohne Wirkung');
        eq(s.pos, i, 'Anhalten: Rücktaste bewegt den Cursor nicht');
      } else {
        eq(s.pos, i + 1, 'Weiterschreiben: Cursor läuft nach Fehler weiter');
        eq(s.state[i], 3, 'Weiterschreiben: Zeichen als falsch markiert');
        if (s.finished) { injected.left += 1; break; }
        if (plan.fix) {
          clock += msPerKey;
          const b = s.input({ type: 'back' });
          eq(b.kind, 'back', 'Weiterschreiben: Rücktaste wirkt');
          eq(s.pos, i, 'Weiterschreiben: Rücktaste geht ein Zeichen zurück');
          injected.fixed += 1;
        } else {
          injected.left += 1;
          continue;   // falsches Zeichen bleibt stehen
        }
      }
    }
    clock += msPerKey;
    const r = s.input({ type: 'char', ch });
    if (r && r.kind !== 'ok') fails.push(`richtige Taste "${ch}" an Position ${i} nicht ok (${r.kind})`);
    checks += 1;
  }
  return { s, finished, injected, changes };
}

/* ---------- 1. Komplette Lektionen ---------- */

section('Lektionen durchspielen');
const PICK = ['u01-1', 'u05-3', 'u11-4', 'u16-5', 'u18-4', 'u21-5', 'u22-3'];
const keysStats = {};
const history = [];
for (const id of PICK) {
  const lesson = lessonById(id);
  if (!ok(lesson, `${id}: Lektion fehlt`)) continue;
  const text = gen.textForLesson(lesson);
  ok(typeof text === 'string' && text.length > 0, `${id}: kein Text`);
  ok(subsetOf(text, lesson.chars), `${id}: Text enthält nicht erlaubte Zeichen`);
  ok(!/ {2}/.test(text) && text === text.trim(), `${id}: Leerzeichenfehler`);
  ok(Math.abs(text.length - lesson.length) <= lesson.length * 0.25, `${id}: Länge ${text.length} statt ~${lesson.length}`);
  ok([...text].every((c) => charInfo(c, 'mac') && charInfo(c, 'win')), `${id}: Zeichen ohne Tasteninfo`);
  const n = [...text].length;

  // a) fehlerfrei, zügig (200 ms je Anschlag = ca. 300 APM)
  {
    const { s, finished } = typeText(text, { msPerKey: 200 });
    const res = s.results();
    checkResultShape(res, `${id} fehlerfrei`);
    eq(finished.length, 1, `${id}: onFinish genau einmal`);
    eq(s.finished, true, `${id}: Sitzung beendet`);
    eq(res.complete, true, `${id}: complete`);
    eq(res.errors, 0, `${id}: keine Fehler`);
    eq(res.acc, 1, `${id}: Genauigkeit 100 %`);
    eq(res.chars, n, `${id}: alle Zeichen richtig`);
    eq(res.keystrokes, n, `${id}: Anschläge = Zeichen`);
    const sec = Math.max(((n - 1) * 200) / 1000, 0.5);
    eq(res.apm, Math.round((n / sec) * 60), `${id}: APM-Formel`);
    eq(res.sec, Math.round(sec), `${id}: Sekunden`);
    const hits = Object.values(res.perKey).reduce((a, k) => a + k.hits, 0);
    eq(hits, n, `${id}: perKey-Treffer`);
    eq(starsFor(res, lesson.target), refStars(res, lesson.target), `${id}: starsFor wie Sollformel`);
    eq(starsFor(res, lesson.target), 3, `${id}: schnell und fehlerfrei = 3 Sterne`);
    eq(s.input({ type: 'char', ch: 'a' }), null, `${id}: Eingabe nach Ende wird ignoriert`);
    s.finish();
    eq(finished.length, 1, `${id}: finish() nach Ende löst onFinish nicht erneut aus`);
    eq(s.live().progress, 1, `${id}: live().progress am Ende`);
  }

  // b) fehlerfrei, aber langsam (2 s je Anschlag = ca. 30 APM): 1 Stern
  {
    const { s } = typeText(text, { msPerKey: 2000 });
    const res = s.results();
    ok(res.apm < lesson.target, `${id}: langsam unter Ziel (${res.apm} < ${lesson.target})`);
    eq(starsFor(res, lesson.target), 1, `${id}: langsam, fehlerfrei = 1 Stern`);
  }

  // c) Anhalten: jedes 9. Zeichen zuerst falsch
  {
    const { s, injected } = typeText(text, { stopOnError: true, errorsAt: (i, ch) => (i % 9 === 4 ? { wrong: wrongFor(ch, lesson.chars) } : null) });
    const res = s.results();
    checkResultShape(res, `${id} anhalten`);
    eq(res.complete, true, `${id} anhalten: complete`);
    eq(res.errors, injected.errors, `${id} anhalten: Fehlerzahl`);
    eq(res.keystrokes, n + injected.errors, `${id} anhalten: Anschläge`);
    eq(res.chars, n, `${id} anhalten: korrigierte Zeichen zählen als richtig`);
    ok(Math.abs(res.acc - n / (n + injected.errors)) < 1e-9, `${id} anhalten: Genauigkeit`);
    const fixed = s.state.filter((v) => v === 2).length;
    eq(fixed, injected.errors, `${id} anhalten: Zustand 2 (korrigiert) je Fehlerstelle`);
    eq(starsFor(res, lesson.target), refStars(res, lesson.target), `${id} anhalten: starsFor wie Sollformel`);
    const misses = Object.values(res.perKey).reduce((a, k) => a + k.misses, 0);
    eq(misses, injected.errors, `${id} anhalten: perKey-Fehler`);
    for (const [ch, k] of Object.entries(res.perKey)) {
      const o = keysStats[ch] || (keysStats[ch] = { hits: 0, misses: 0, ms: 0 });
      o.hits += k.hits; o.misses += k.misses; o.ms += k.ms;
    }
    history.push({ t: 1e12 + history.length, id, title: lesson.title, apm: res.apm, acc: res.acc, sec: res.sec });
  }

  // d) Weiterschreiben: jedes 7. Zeichen falsch, jede zweite Stelle mit Rücktaste korrigiert
  {
    let k = 0;
    const { s, injected } = typeText(text, {
      stopOnError: false,
      errorsAt: (i, ch) => (i % 7 === 3 && i < n - 1 ? { wrong: wrongFor(ch, lesson.chars), fix: (k++ % 2) === 0 } : null),
    });
    const res = s.results();
    checkResultShape(res, `${id} weiter`);
    eq(res.complete, true, `${id} weiter: complete`);
    eq(res.errors, injected.errors, `${id} weiter: Fehlerzahl`);
    eq(res.keystrokes, n + injected.fixed, `${id} weiter: Anschläge (korrigierte Stellen doppelt)`);
    eq(res.chars, n - injected.left, `${id} weiter: stehengebliebene Fehler zählen nicht`);
    eq(s.state.filter((v) => v === 3).length, injected.left, `${id} weiter: Zustand 3 bleibt`);
    eq(s.state.filter((v) => v === 2).length, injected.fixed, `${id} weiter: Zustand 2 nach Korrektur`);
    ok(Math.abs(res.acc - (res.keystrokes - res.errors) / res.keystrokes) < 1e-9, `${id} weiter: Genauigkeit`);
    eq(starsFor(res, lesson.target), refStars(res, lesson.target), `${id} weiter: starsFor wie Sollformel`);
  }
}

/* ---------- 2. Zeitlimit, Rücktaste am Anfang, abort ---------- */

section('Zeitlimit und Sonderfälle');
{
  const text = gen.tempoText(60);
  ok(text.length >= 450, `tempoText(60) zu kurz (${text.length})`);
  ok(gen.tempoText(300).length >= 2250, 'tempoText(300) zu kurz');
  let res = null;
  const s = new TypingSession(text, { timeLimit: 0.15, onFinish: (r) => { res = r; } });
  eq(s.input({ type: 'back' }).kind, 'noop', 'Rücktaste am Anfang ohne Wirkung');
  for (let i = 0; i < 20; i++) { clock += 150; s.input({ type: 'char', ch: s.current }); }
  const live = s.live();
  ok(live.apm > 0 && live.progress > 0 && live.progress < 1, 'live() während des Tests');
  await new Promise((r) => setTimeout(r, 300));
  ok(res && s.finished, 'Zeitlimit beendet die Sitzung über den Engine-Timer');
  if (res) {
    eq(res.complete, false, 'Zeitlimit: Text nicht komplett');
    eq(res.chars, 20, 'Zeitlimit: getippte Zeichen');
    checkResultShape(res, 'Zeitlimit');
  }

  let called = false;
  const a = new TypingSession('abc def', { timeLimit: 0.05, onFinish: () => { called = true; } });
  a.input({ type: 'char', ch: 'a' });
  a.abort();
  await new Promise((r) => setTimeout(r, 120));
  eq(called, false, 'abort() verhindert onFinish durch den Timer');
  eq(a.input({ type: 'char', ch: 'b' }), null, 'nach abort() keine Eingabe');

  const empty = new TypingSession('', {});
  eq(empty.results().complete, true, 'leerer Text: results ohne Absturz');
  const fresh = new TypingSession('ab', {});
  eq(fresh.live().apm, 0, 'live() vor dem ersten Anschlag');
  eq(fresh.results().acc, 1, 'results() vor dem ersten Anschlag');
}

/* ---------- 3. starsFor-Grenzen ---------- */

section('starsFor-Grenzen');
{
  const t = 80;
  const cases = [
    [{ acc: 0.8999, apm: 999 }, 0], [{ acc: 0.9, apm: 0 }, 1], [{ acc: 0.9399, apm: 999 }, 1],
    [{ acc: 0.94, apm: t - 1 }, 1], [{ acc: 0.94, apm: t }, 2], [{ acc: 0.9699, apm: t * 2 }, 2],
    [{ acc: 0.97, apm: t * 1.25 - 1 }, 2], [{ acc: 0.97, apm: t * 1.25 }, 3], [{ acc: 1, apm: 999 }, 3],
    [{ acc: 47 / 50, apm: t }, 2], [{ acc: 97 / 100, apm: 100 }, 3],
  ];
  for (const [res, want] of cases) eq(starsFor(res, t), want, `starsFor(${JSON.stringify(res)}, ${t})`);
  eq(starsFor(null, t), 0, 'starsFor(null)');
}

/* ---------- 4. Kursfortschritt: Sterne schalten frei ---------- */

section('Kursfortschritt');
{
  let id = LESSONS[0].id;
  let count = 1;
  while (nextLessonId(id)) { id = nextLessonId(id); count += 1; }
  eq(count, LESSONS.length, 'nextLessonId-Kette deckt alle Lektionen ab');
  eq(LESSONS[0].kind, 'info', 'erste Lektion ist die Info-Seite');
  const progress = {};
  eq(currentLessonId(progress), LESSONS[0].id, 'neuer Nutzer startet bei der ersten Lektion');
  for (let i = 0; i < LESSONS.length; i++) {
    const cur = currentLessonId(progress);
    if (!eq(cur, LESSONS[i].id, `aktuelle Lektion nach ${i} geschafften`)) break;
    ok(isUnlocked(cur, progress), `${cur} ist freigeschaltet`);
    if (i + 1 < LESSONS.length) ok(!isUnlocked(LESSONS[i + 1], progress), `${LESSONS[i + 1].id} ist noch gesperrt`);
    progress[cur] = { stars: 1 + (i % 3), apm: 100, acc: 0.95, plays: 1 };
  }
  eq(currentLessonId(progress), LESSONS[LESSONS.length - 1].id, 'nach dem Kurs: letzte Lektion');
  ok(isUnlocked(LESSONS[50], {}, true), 'unlockAll schaltet alles frei');
  eq(UNITS.length, 23, '23 Einheiten');
}

/* ---------- 5. Speicher und Statistik (im Speicher, ohne localStorage) ---------- */

section('store.record, summary, learnedChars');
{
  store.resetAll();
  eq(store.history.length, 0, 'resetAll leert den Verlauf');
  const lesson = lessonById('u10-6');
  const text = gen.textForLesson(lesson);
  const { s } = typeText(text, { msPerKey: 300, errorsAt: (i, ch) => (i % 15 === 2 ? { wrong: wrongFor(ch, lesson.chars) } : null) });
  const res = s.results();
  const stars = starsFor(res, lesson.target);
  store.record(res, { lessonId: lesson.id, kind: 'lesson', title: `${lesson.unit} · ${lesson.title}`, stars });
  const rec = store.state.lessons[lesson.id];
  ok(rec && rec.stars === stars && rec.plays === 1 && rec.apm === res.apm, 'record speichert die Lektion');
  eq(store.history.length, 1, 'record schreibt den Verlauf');
  eq(store.history[0].id, lesson.id, 'Verlauf-ID = Lektions-ID');
  ok(!(' ' in store.state.keys), 'Leertaste nicht in der Tastenstatistik');
  eq(store.state.daily.date, today(), 'Tageszeit auf heute');
  eq(store.state.streak.count, 1, 'Serie beginnt mit 1');
  // zweiter, schlechterer Versuch senkt nichts
  store.record({ ...res, apm: 10, acc: 0.5 }, { lessonId: lesson.id, kind: 'lesson', title: 'x', stars: 0 });
  eq(store.state.lessons[lesson.id].stars, stars, 'schlechterer Versuch senkt die Sterne nicht');
  eq(store.state.lessons[lesson.id].plays, 2, 'plays zählt hoch');
  store.record({ apm: 200, wpm: 40, acc: 0.98, sec: 60, chars: 200, keystrokes: 204, errors: 4, perKey: {}, complete: false }, { kind: 'tempo', title: 'Tempotest' });
  eq(store.history[store.history.length - 1].id, 'tempo', 'Tempotest im Verlauf als "tempo"');

  const sum = summary(store.state, store.history);
  eq(sum.sessions, 3, 'summary.sessions');
  eq(sum.streak, 1, 'summary.streak');
  // Standard-Tagesziel jetzt: 15 Minuten.
  ok(sum.todaySec > 0 && sum.goalSec === 900, 'summary.todaySec/goalSec');
  eq(sum.bestApm, Math.max(200, res.apm), 'summary.bestApm');
  eq(sum.lessonsDone, stars >= 1 ? 1 : 0, 'summary.lessonsDone');
  eq(sum.starsMax, LESSONS.length * 3, 'summary.starsMax');

  const lc = learnedChars(store.state);
  eq(lc, stars >= 1 ? charsUpToUnit(10) : charsUpToUnit(6), 'learnedChars nach Einheit 10');
  eq(learnedChars({}), charsUpToUnit(6), 'learnedChars mindestens Einheit 6');

  eq(store.setGameBest('regen', 500), true, 'erster Rekord');
  eq(store.setGameBest('regen', 400), false, 'kein neuer Rekord');
  eq(store.state.games.regen, 500, 'Rekord bleibt');
  store.resetAll();
  eq(store.state.games.regen, 0, 'resetAll setzt Rekorde zurück');
  eq(Object.keys(store.state.lessons).length, 0, 'resetAll setzt Lektionen zurück');
}

/* ---------- 6. Schwächen, Spiele, Texte ---------- */

section('Schwächen-Training, Spiele, Texte');
{
  const rates = keyRates(keysStats);
  ok(Object.keys(rates).length > 0, 'keyRates liefert Werte');
  ok(Object.values(rates).every((r) => r >= 0 && r <= 1), 'keyRates 0..1');
  const weak = weakestKeys(keysStats, 5);
  ok(weak.length > 0 && weak.length <= 5, 'weakestKeys liefert bis zu 5');
  for (let i = 1; i < weak.length; i++) ok(weak[i - 1].rate >= weak[i].rate, 'weakestKeys absteigend');
  for (const unit of [6, 12, 17, 21]) {
    const chars = charsUpToUnit(unit);
    const d = gen.weaknessDrill(keysStats, chars);
    ok(d.keys.every((k) => chars.includes(k)), `weaknessDrill u${unit}: Tasten in chars`);
    if (d.text) {
      ok(subsetOf(d.text, chars), `weaknessDrill u${unit}: Text in chars`);
      ok(d.text.length >= 150 && d.text.length <= 260, `weaknessDrill u${unit}: Länge ${d.text.length}`);
    }
    const words = gen.gameWords(chars, 60);
    eq(words.length, 60, `gameWords u${unit}: Anzahl`);
    ok(words.every((w) => w.length >= 3 && w.length <= 10 && subsetOf(w, chars) && !w.includes(' ')), `gameWords u${unit}: Wörter passend`);
    const sp = gen.sprintText(chars);
    ok(sp.length >= 200 && sp.length <= 260 && subsetOf(sp, chars), `sprintText u${unit}: ${sp.length} Zeichen`);
  }
  const empty = gen.weaknessDrill({}, charsUpToUnit(10));
  ok(empty.keys.length === 0 && empty.text === '', 'weaknessDrill ohne Daten');
  ok(PARAGRAPHS.includes(gen.randomParagraph()), 'randomParagraph aus PARAGRAPHS');
  eq(gen.textForLesson('gibtsnicht'), '', 'textForLesson unbekannte ID');
  ok(gen.textForLesson('u00-1').length > 0, 'Info-Lektion hat Ersatztext');
  eq(gen._debug.errors, 0, 'Generator ohne Ausnahmen');
}

/* ---------- 7. Tasteninfo für alle Zeichen, keyFromEvent ---------- */

section('Tastatur und Tastenereignisse');
{
  const all = new Set([...LESSONS.map((l) => l.chars).join(''), ...SENTENCES.join(''), ...PARAGRAPHS.join('')]);
  const missing = [];
  for (const c of all) for (const p of ['mac', 'win']) if (!charInfo(c, p)) missing.push(`${c} (${p})`);
  ok(!missing.length, `charInfo fehlt für: ${missing.join(', ')}`);
  const kf = (e) => keyFromEvent({ isComposing: false, metaKey: false, ctrlKey: false, altKey: false, ...e });
  eq(kf({ key: 'a' })?.ch, 'a', 'keyFromEvent Buchstabe');
  eq(kf({ key: 'Ä' })?.ch, 'Ä', 'keyFromEvent Umlaut groß');
  eq(kf({ key: ' ' })?.ch, ' ', 'keyFromEvent Leertaste');
  eq(kf({ key: 'Backspace' })?.type, 'back', 'keyFromEvent Rücktaste');
  eq(kf({ key: '@', ctrlKey: true, altKey: true })?.ch, '@', 'keyFromEvent AltGr-Zeichen');
  eq(kf({ key: 'c', ctrlKey: true }), null, 'keyFromEvent Strg-Kürzel');
  eq(kf({ key: 'r', metaKey: true }), null, 'keyFromEvent Cmd-Kürzel');
  eq(kf({ key: 'Dead' }), null, 'keyFromEvent Tottaste');
  eq(kf({ key: 'Shift' }), null, 'keyFromEvent Umschalttaste allein');
  eq(kf({ key: 'Enter' }), null, 'keyFromEvent Enter');
  eq(kf({ key: 'a', isComposing: true }), null, 'keyFromEvent während IME');
}

/* ---------- 8. Eigener Text ---------- */

section('Eigener Text normalisieren');
{
  const r = normalizeOwnText('„Hallo“ – sagte\tsie…\nNeue Zeile  mit  Leer ^zeichen´ und ‚Zitat‘.', 'win');
  eq(r.text, '"Hallo" - sagte sie... Neue Zeile mit Leer zeichen und \'Zitat\'.', 'typografische Zeichen, Umbrüche, Tottasten');
  ok(r.changed > 0 && !r.cut, 'changed gezählt, nicht gekürzt');
  ok([...r.text].every((c) => charInfo(c, 'win')), 'Ergebnis komplett tippbar (Windows)');
  const mac = normalizeOwnText('Café ~ µ² Ünïcödé', 'mac');
  ok([...mac.text].every((c) => charInfo(c, 'mac')), `Ergebnis komplett tippbar (Mac): ${mac.text}`);
  const long = normalizeOwnText('a'.repeat(2500), 'win');
  ok(long.cut && [...long.text].length === 2000, 'auf 2000 Zeichen gekürzt');
  eq(normalizeOwnText(null).text, '', 'null-Eingabe');
  // Ein normalisierter eigener Text lässt sich komplett durchtippen.
  const { s } = typeText(r.text, { msPerKey: 250 });
  eq(s.results().complete, true, 'eigener Text komplett tippbar');
}

/* ---------- Ergebnis ---------- */

console.log(`\nTippwerk Rauchtest: ${checks} Prüfungen.`);
if (fails.length) {
  for (const f of fails.slice(0, 60)) console.log(`  FEHLER: ${f}`);
  if (fails.length > 60) console.log(`  ... und ${fails.length - 60} weitere`);
  console.log(`${fails.length} Fehler.`);
  process.exit(1);
}
console.log('OK: alle Prüfungen bestanden.');
process.exit(0);
