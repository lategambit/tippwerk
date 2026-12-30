// Lernweg-Simulation: ein künstlicher Lernender übt 120 Tage lang mit dem echten Speicher
// (storage.js ohne localStorage), dem echten Tagesplan (plan.js) und der echten Tipp-Engine.
//
// Jeden Tag wählt er 10, 15, 20 oder 30 Minuten, holt den Plan wie die Startseite (todayPlan +
// store.setPlan), arbeitet die Schritte der Reihe nach ab (Text wie in der App erzeugt, jeder
// Anschlag einzeln durch TypingSession, inklusive Loslassen der Tasten für die Überlappung),
// speichert mit store.record (richtige kind), hakt mit store.markStep ab und besteht Tempostufen
// über levelsPassedBy/setTempoLevel. Ab und zu fällt ein Tag aus oder läuft schlecht, und an
// manchen Tagen ändert der Lernende mittendrin die Minuten (Plan wird mit keepDone neu gebaut).
//
// Lernmodell (bewusst einfach, nur für den Test): Grundtempo nach einem Potenzgesetz der reinen
// Tippzeit P (Minuten): WPM = 3,3 * (P + 8)^0,37. Neue Tasten sind langsamer und fehleranfälliger
// (Vertrautheit je Taste), Großbuchstaben/Ziffern/Zeichen schwerer, Folgen mit demselben Finger
// langsamer, Handwechsel schneller. Fehlerquote sinkt langsam mit P. Schrittmacher: etwas
// schneller und fehlerreicher; "sauber schreiben": langsamer und genauer. Tagesform schwankt.
//
// Geprüft wird:
//  - höchstens eine neue Einheit pro Tag (limitNew) und keine Lektion einer neuen Einheit, bevor
//    der Test aller früheren Einheiten mindestens 2 Sterne hat; jede Lektion ist freigeschaltet;
//  - der Kurs wird fertig und der Plan wechselt in die Tempo-Phase;
//  - Minuten der Schritte = gewählte Minuten ±25 % (jeder neu gebaute Tagesplan); beim Neubau
//    mitten am Tag bleiben erledigte Schritte erhalten, IDs eindeutig, Minuten passen weiter;
//  - echte Übungszeit pro Tag passt im Median zu den gewählten Minuten;
//  - alle Texte nur aus erlaubten Zeichen, nie leer; Tempotests speichern ihre Einheit;
//  - Prognose wird verfügbar und ist plausibel (auch gegen den späteren echten Verlauf);
//  - Zustand bleibt deutlich unter 200 KB, Verlauf und Tests gekappt, keine Fehler beim Bauen.
// Ausgabe: dev/journey.txt (Tag für Tag, plus geplante gegen echte Minuten je Schrittart).
// Aufruf: node dev/test-journey.mjs [seed]   (Exit-Code 1 bei Fehlern; JOURNEY_DEBUG=1 zeigt Details)

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/* ---------- Steuerbare Uhr und reproduzierbarer Zufall ---------- */

const SEED = Number(process.argv[2]) || 7;
function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
Math.random = mulberry32(SEED);   // auch die Textgeneratoren laufen damit reproduzierbar
const rand = mulberry32(SEED * 7919 + 1);
const gauss = () => {
  let u = 0, v = 0;
  while (!u) u = rand();
  while (!v) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

const RealDate = Date;
const START = new RealDate(2027, 0, 4, 17, 0, 0).getTime();   // Montag, 17 Uhr Ortszeit
let NOW = START;
class FakeDate extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(NOW); }
  static now() { return NOW; }
}
globalThis.Date = FakeDate;
const PERF0 = 5000;
Object.defineProperty(globalThis, 'performance', { value: { now: () => PERF0 + (NOW - START) }, configurable: true, writable: true });
const advance = (ms) => { NOW += Math.max(1, Math.round(ms)); };

const { store, today } = await import('../js/storage.js');
const { TypingSession } = await import('../js/engine.js');
const { LESSONS, UNITS, lessonById, isUnlocked } = await import('../js/course.js');
const { starsFor } = await import('../js/stats.js');
const gen = await import('../js/generator.js');
const {
  LEVELS, COMPARABLE_UNIT, levelsPassedBy, projection, currentWpm,
} = await import('../js/tempo.js');
const {
  PLAN_MINUTES, courseDone, nextStep, todayPlan, coursePosition, stepChars, stepSetup, RECORD_KIND, _debug,
} = await import('../js/plan.js');

/* ---------- Mini-Testrahmen ---------- */

let checks = 0;
const fails = [];
function ok(cond, msg) { checks += 1; if (!cond && fails.length < 300) fails.push(msg); return !!cond; }

const DAYS = 120;
const SKIP_P = 0.06;      // Tag fällt aus
const BAD_P = 0.08;       // schlechter Tag
const MAX_TRIES = 3;      // Lektion: so oft versucht, dann für heute aufgegeben
const MIN_WEIGHTS = [[10, 0.25], [15, 0.35], [20, 0.25], [30, 0.15]];

/* ---------- Lernmodell ---------- */

const HOME = {};
for (const [home, keys] of Object.entries({ a: 'qay1', s: 'wsx2', d: 'edc3', f: 'rtfgvb45', j: 'zuhjnm67', k: 'ik,8', l: 'ol.9', 'ö': 'pöäüß-0' })) {
  for (const k of keys) HOME[k] = home;
}
const LEFT = new Set(['a', 's', 'd', 'f']);
const learner = { P: 0, exp: {}, diff: {}, day: { speed: 1, err: 1 } };

const wpmBase = (P) => 3.3 * (P + 8) ** 0.37;
function diffOf(ch) {
  if (!(ch in learner.diff)) {
    let base = 1;
    if (/[0-9]/.test(ch)) base = 1.35;
    else if (/[A-ZÄÖÜ]/.test(ch)) base = 1.3;
    else if (!/[a-zäöüß ]/.test(ch)) base = 1.45;
    else if ('qyxpßäüöcv'.includes(ch)) base = 1.12;
    learner.diff[ch] = base * Math.exp(gauss() * 0.12);
  }
  return learner.diff[ch];
}
const expOf = (ch) => learner.exp[ch] || 0;
function bigramF(prev, ch) {
  if (!prev || prev === ' ' || ch === ' ') return 0.95;
  const a = prev.toLowerCase(), b = ch.toLowerCase();
  if (a === b) return 0.85;
  const ha = HOME[a], hb = HOME[b];
  if (!ha || !hb) return 1.05;
  if (ha === hb) return 1.25;
  return LEFT.has(ha) === LEFT.has(hb) ? 1 : 0.9;
}
const MODE = { normal: { speed: 1, err: 1 }, push: { speed: 1.06, err: 1.3 }, clean: { speed: 0.9, err: 0.55 } };
function ikiFor(prev, ch, mode) {
  const cpm = wpmBase(learner.P) * 5 * learner.day.speed * MODE[mode].speed;
  const fam = 1 + 1.2 * Math.exp(-expOf(ch) / 120);
  return Math.max(40, (60000 / cpm) * (ch === ' ' ? 0.9 : diffOf(ch)) * fam * bigramF(prev, ch) * Math.exp(gauss() * 0.22));
}
function errFor(ch, mode) {
  if (ch === ' ') return 0.006 * learner.day.err;
  const base = 0.05 * (1 + learner.P / 60) ** -0.3;
  const fam = 1 + 2 * Math.exp(-expOf(ch) / 80);
  return Math.min(0.4, Math.max(0.002, base * fam * Math.sqrt(diffOf(ch)) * learner.day.err * MODE[mode].err));
}
const codeOf = (ch) => (/^[a-zäöüß]$/i.test(ch) ? `Key${ch.toUpperCase()}` : `C${ch.codePointAt(0)}`);

function press(session, ch, iki) {
  const t0 = performance.now();
  const code = codeOf(ch);
  session.input({ type: 'char', ch, code });
  // Haltedauer: bei schnellem Tippen überlappen die Anschläge öfter (Rollover).
  session.noteKeyUp(t0 + Math.max(30, 70 + 0.3 * iki + gauss() * 25), code);
}

// Tippt einen Text Anschlag für Anschlag; gibt results() zurück.
function typeText(text, { stopOnError = true, timeLimit = 0, mode = 'normal' } = {}) {
  const session = new TypingSession(text, { stopOnError, timeLimit });
  const chars = [...text];
  const pool = [...new Set(chars.filter((c) => c !== ' '))];
  let prev = ' ';
  for (let guard = 0; !session.finished && guard < chars.length * 8 + 50; guard++) {
    const pos = session.pos;
    if (pos >= chars.length) break;
    const target = chars[pos];
    const iki = ikiFor(prev, target, mode);
    advance(iki);
    if (session.expired) { session.finish(); break; }
    if (rand() < errFor(target, mode)) {
      const others = pool.filter((c) => c !== target);
      const wrong = others.length ? others[Math.floor(rand() * others.length)] : (target === 'x' ? 'y' : 'x');
      press(session, wrong, iki);
      if (session.finished) break;
      if (stopOnError) {
        advance(iki * 0.8 + 150);                         // Fehler bemerken, richtige Taste suchen
        if (session.expired) { session.finish(); break; }
        press(session, target, iki);
      } else if (rand() < 0.55) {
        advance(iki * 1.2 + 120);
        if (session.expired) { session.finish(); break; }
        session.input({ type: 'back', code: 'Backspace' });
        advance(iki);
        if (session.expired) { session.finish(); break; }
        press(session, target, iki);
      }
    } else {
      press(session, target, iki);
    }
    prev = target;
  }
  if (!session.finished) session.finish();
  const res = session.results();
  for (const [ch, k] of Object.entries(res.perKey)) learner.exp[ch] = expOf(ch) + k.hits;
  learner.P += res.sec / 60;
  return res;
}

/* ---------- Plan wie die Startseite ---------- */

function ensurePlan() {
  const res = todayPlan(store.state, store.history);
  ok(res && res.plan && Array.isArray(res.plan.steps) && res.plan.steps.length > 0, `${today()}: Plan ohne Schritte`);
  return res.changed ? store.setPlan(res.plan) : res.plan;
}

const unitTestOf = (i) => LESSONS.filter((l) => l.unitIndex === i && l.kind === 'test').pop();
const starsOf = (id) => (store.state.lessons[id] && store.state.lessons[id].stars) || 0;
const mastered = (i) => (i === 0 ? starsOf('u00-1') >= 1 : starsOf(unitTestOf(i).id) >= 2);

function checkText(text, allowed, where) {
  if (!ok(typeof text === 'string' && text.length > 0, `${where}: leerer Text`)) return false;
  const set = new Set([...allowed, ' ']);
  const bad = [...new Set([...text].filter((c) => !set.has(c)))].join('');
  ok(!bad, `${where}: unerlaubte Zeichen "${bad}"`);
  ok(text === text.trim() && !text.includes('  '), `${where}: Leerzeichenfehler`);
  return true;
}

/* ---------- Simulation ---------- */

const lines = [];
const fmt = (x, d = 1) => (Math.round(x * 10 ** d) / 10 ** d).toLocaleString('de-DE');
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
let courseDoneDay = 0;
let tempoPlanDays = 0;
let firstOkDay = 0;
let lastLevel = 0;
let maxStateKB = 0;
let practiced = 0;
const ratios = [];   // echte Übungszeit / geplante Minuten (Tage mit komplettem Plan)
let projAtMid = null;
// Geplante gegen echte Minuten je Schritt (abgeschlossene Schritte), nach Art.
const byKind = new Map();
let timing = null;
function flushTiming() {
  if (!timing) return;
  const { step, t0 } = timing;
  timing = null;
  if (!(store.state.plan.done || []).includes(step.id)) return;
  const real = (NOW - t0) / 60000;
  const k = step.kind === 'lesson' ? `lesson:${lessonById(step.lessonId).kind}` : step.kind;
  if (!byKind.has(k)) byKind.set(k, { n: 0, plan: 0, real: 0 });
  const e = byKind.get(k);
  e.n += 1; e.plan += step.minutes; e.real += real;
}

for (let day = 1; day <= DAYS; day++) {
  NOW = START + (day - 1) * 86400000 + Math.floor(rand() * 120) * 60000;
  const dateStr = today();
  const dObj = new Date();
  const label = `Tag ${String(day).padStart(3)} ${WD[dObj.getDay()]} ${dateStr}`;
  if (day > 1 && rand() < SKIP_P) { lines.push(`${label} | kein Training`); continue; }
  practiced += 1;

  // Tagesform.
  const bad = rand() < BAD_P;
  learner.day = bad ? { speed: 0.88, err: 1.8 } : { speed: Math.exp(gauss() * 0.04), err: Math.exp(gauss() * 0.1) };

  // Minuten wählen (wie die Knöpfe 10/15/20/30 auf der Startseite).
  let r = rand();
  let M = 15;
  for (const [m, w] of MIN_WEIGHTS) { if (r < w) { M = m; break; } r -= w; }
  ok(PLAN_MINUTES.includes(M), 'Minuten aus PLAN_MINUTES');
  store.state.settings.dailyGoal = M;
  store.touch();
  store.save();

  const dayStart = NOW;
  const startPos = courseDone(store.state) ? null : coursePosition(store.state, dateStr);
  let plan = ensurePlan();
  ok(plan.date === dateStr, `${label}: Plan hat falsches Datum`);
  const sumPlan = plan.steps.reduce((a, s) => a + s.minutes, 0);
  ok(sumPlan >= M * 0.75 - 1e-9 && sumPlan <= M * 1.25 + 1e-9, `${label}: Planminuten ${sumPlan} bei Ziel ${M}`);
  if (plan.phase === 'tempo') tempoPlanDays += 1;
  const phaseStart = plan.phase;

  const notes = [];
  let testText = '–';
  let gaveUp = false;
  let changedMinutes = false;
  for (let guard = 0; guard < 60; guard++) {
    const before = store.state.plan;
    const doneBefore = before && before.date === dateStr ? [...before.done] : [];
    plan = ensurePlan();
    // Plan neu gebaut (Kurs fertig, andere Minuten): erledigte Schritte bleiben, IDs eindeutig.
    if (plan !== before && doneBefore.length) {
      ok(doneBefore.every((id) => plan.done.includes(id) && plan.steps.some((s) => s.id === id)), `${label}: erledigte Schritte gingen beim Neubau verloren`);
      ok(new Set(plan.steps.map((s) => s.id)).size === plan.steps.length, `${label}: doppelte Schritt-IDs`);
      // Minuten passen weiter: Erledigtes plus Neues etwa wie die gewählten Minuten.
      const keptMin = plan.steps.filter((s) => doneBefore.includes(s.id)).reduce((a, s) => a + s.minutes, 0);
      const totalMin = plan.steps.reduce((a, s) => a + s.minutes, 0);
      if (keptMin < M - 2.5 && !ok(totalMin >= M * 0.7 && totalMin <= M * 1.25 + 1.5, `${label}: neu gebauter Plan ${totalMin} Min bei Ziel ${M} (erledigt ${keptMin})`) && process.env.JOURNEY_DEBUG) {
        console.log(JSON.stringify(plan.steps.map((x) => [x.id, x.kind, x.lessonId || x.title, x.minutes, plan.done.includes(x.id)])));
        console.log(JSON.stringify(coursePosition(store.state, dateStr)));
      }
      notes.push(`[Plan neu: ${plan.phase}, ${plan.minutes} Min]`);
    }
    // Manchmal ändert der Lernende mitten am Tag die Minuten (Knöpfe auf der Startseite).
    if (!changedMinutes && plan.done.length >= 2 && rand() < 0.04) {
      changedMinutes = true;
      const others = PLAN_MINUTES.filter((m) => m !== M);
      M = others[Math.floor(rand() * others.length)];
      store.state.settings.dailyGoal = M;
      store.touch();
      store.save();
      continue;
    }
    flushTiming();
    const step = nextStep(plan);
    if (!step) break;
    const where = `${label} ${step.id} ${step.kind} ${step.title}`;
    timing = { step, t0: NOW };
    advance(15000 + rand() * 20000);   // Schritt lesen und starten

    if (step.kind === 'info') {
      advance(80000);
      const prev = store.state.lessons['u00-1'];
      store.state.lessons['u00-1'] = { stars: 3, apm: 0, acc: 1, plays: ((prev && prev.plays) || 0) + 1 };
      store.touch();
      store.save();
      ok(store.markStep(step.id), `${where}: markStep`);
      notes.push('Grundstellung');
      continue;
    }

    const setup = stepSetup(step, store.state);
    if (!ok(!!setup, `${where}: stepSetup leer`)) break;
    const allowed = step.kind === 'lesson' ? lessonById(step.lessonId).chars : stepChars(step);

    if (step.kind === 'lesson') {
      const lesson = setup.lesson;
      // Freigeschaltet und Meisterschaft vor Neuem.
      ok(isUnlocked(lesson, store.state.lessons, false) || starsOf(lesson.id) >= 1, `${where}: Lektion gesperrt`);
      for (let i = 1; i < lesson.unitIndex; i++) ok(mastered(i), `${where}: Einheit ${i} noch nicht gemeistert (Test unter 2 Sternen)`);
      let stars = 0;
      let text = setup.text;
      for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
        if (attempt > 1) { text = setup.regenerate(); advance(8000); }
        if (!checkText(text, allowed, where)) break;
        const res = typeText(text, { stopOnError: store.state.settings.stopOnError !== false });
        stars = starsFor(res, setup.target);
        store.record(res, { lessonId: lesson.id, kind: 'lesson', title: lesson.title, stars, unitIndex: lesson.unitIndex });
        advance(10000);
        if (stars >= 1) break;
      }
      if (stars >= 1) {
        ok(store.markStep(step.id), `${where}: markStep`);
        notes.push(`${lesson.id}${'*'.repeat(stars)}`);
      } else {
        notes.push(`${lesson.id} (0 Sterne, aufgegeben)`);
        gaveUp = true;
        break;
      }
      continue;
    }

    // Übungen und Test.
    const text = setup.text;
    if (!checkText(text, allowed, where)) { store.markStep(step.id); continue; }
    ok(setup.kind === RECORD_KIND[step.kind], `${where}: record-kind`);
    const isTest = step.kind === 'test';
    const mode = step.kind === 'push' ? 'push' : step.kind === 'clean' ? 'clean' : 'normal';
    // Test: Weiterschreiben-Modus wie in view-today; sauber schreiben hält an.
    const stopOnError = isTest ? false : (typeof setup.stopOnError === 'boolean' ? setup.stopOnError : store.state.settings.stopOnError !== false);
    const res = typeText(text, { stopOnError, timeLimit: setup.timeLimit || 0, mode });
    if (isTest) ok(res.sec <= 61, `${where}: Test länger als 60 s (${res.sec})`);
    store.record(res, { kind: setup.kind, title: step.title, unitIndex: step.unitIndex });
    advance(10000);
    ok(store.markStep(step.id), `${where}: markStep`);
    if (isTest) {
      const comparable = plan.phase === 'tempo' || Number(step.unitIndex) >= COMPARABLE_UNIT;
      const before = store.state.tempo.level;
      let passed = '';
      if (comparable) {
        const n = levelsPassedBy(res);
        if (n > before && store.setTempoLevel(n)) passed = `, Stufe ${n}`;
      }
      const lastT = store.state.tempo.tests[store.state.tempo.tests.length - 1];
      ok(lastT && lastT.unit === step.unitIndex, `${where}: Test ohne Einheit gespeichert`);
      testText = `${res.wpm} WPM ${Math.round(res.acc * 100)} %${comparable ? '' : ' (Kurs)'}${passed}`;
    }
  }
  flushTiming();
  plan = store.state.plan;

  // Tageschecks.
  const done = new Set(plan.done);
  const allDone = plan.steps.every((s) => done.has(s.id));
  const realMin = (NOW - dayStart) / 60000;
  if (allDone && plan.phase === phaseStart && !changedMinutes) ratios.push(realMin / M);
  const daily = store.state.daily;
  const newUnits = daily.date === dateStr ? daily.newUnits.filter((u) => u !== 'u00') : [];
  if (store.state.settings.limitNew !== false) ok(newUnits.length <= 1, `${label}: ${newUnits.length} neue Einheiten (${newUnits.join(', ')})`);
  const level = store.state.tempo.level;
  ok(level >= lastLevel, `${label}: Stufe gesunken`);
  lastLevel = level;
  if (!courseDoneDay && courseDone(store.state)) courseDoneDay = day;
  const kb = JSON.stringify(store.state).length / 1024;
  maxStateKB = Math.max(maxStateKB, kb);

  const p = projection(store.state, store.history);
  if (p.status === 'ok' && !firstOkDay) firstOkDay = day;
  if (day === 60) projAtMid = { ...p, P: learner.P };
  let projText = p.status;
  if (p.status === 'ok') projText = `ok: ${p.goal} WPM etwa ${p.date.toLocaleDateString('de-DE', { month: 'short', year: 'numeric' })} (b=${fmt(p.b, 2)}, ${p.confidence}${p.mixed ? ', gemischt' : ''})`;
  else if (p.status === 'need-data') {
    projText = p.needTests || p.needDays ? `need-data (${p.needTests} Tests, ${p.needDays} Tage fehlen)`
      : p.tooSoon ? 'need-data (Trend, zu früh für ein Datum)' : p.mixed ? 'need-data (nur Trend: Kurs-Tests mit wenigen Tasten)' : 'need-data';
  }
  else if (p.status === 'slow') projText = `slow (${p.reason === 'far' ? 'über 3 Jahre' : 'flach'}, b=${fmt(p.b, 2)})`;

  const pos = courseDone(store.state) ? 'Tempo' : (() => { const q = coursePosition(store.state, dateStr); return `Kurs u${String(q.unit).padStart(2, '0')}${q.blocked ? ' (heute schon neu)' : ''}`; })();
  lines.push(`${label} | ${String(M).padStart(2)} Min${changedMinutes ? ' (geändert)' : ''}${bad ? ' (schlechter Tag)' : ''} | Plan ${fmt(plan.steps.reduce((a, s) => a + s.minutes, 0))} Min, ${done.size}/${plan.steps.length} erledigt${gaveUp ? ', aufgegeben' : ''} | Zeit ${fmt(realMin)} Min | ${pos}${startPos && startPos.workUnit !== startPos.unit ? '' : ''} | Test ${testText} | Tempo ${currentWpm(store.state, store.history)} WPM | Stufe ${level} | ${projText}`);
  if (notes.length) lines.push(`         ${notes.join(' ')}`);
}

/* ---------- Abschlussprüfungen ---------- */

const st = store.state;
ok(courseDoneDay > 0, 'Kurs wird in 120 Tagen fertig');
ok(tempoPlanDays >= 10, `Tempo-Phase läuft (${tempoPlanDays} Tage)`);
ok(st.plan.phase === 'tempo', 'Plan ist am Ende in der Tempo-Phase');
ok(st.tempo.level > 0, `Tempostufen bestanden (${st.tempo.level})`);
ok(_debug.errors === 0, `plan.js: ${_debug.errors} Fehler beim Bauen (${_debug.lastError && _debug.lastError.message})`);
ok(gen._debug.errors === 0, `generator.js: ${gen._debug.errors} Fehler`);
ok(maxStateKB < 120, `Zustand ${fmt(maxStateKB)} KB (Grenze 120 KB, weit unter 200 KB)`);
const histKB = JSON.stringify(store.history).length / 1024;
ok(store.history.length <= 400, 'Verlauf gekappt');
ok(histKB < 200, `Verlauf ${fmt(histKB)} KB`);
ok(st.tempo.tests.length <= 365, 'Tests gekappt');
ok(Object.keys(st.bigrams).length <= 600, 'Folgen gekappt');

const pEnd = projection(st, store.history);
ok(firstOkDay > 0, 'Prognose mit Datum wird verfügbar');
ok(['ok', 'slow', 'reached'].includes(pEnd.status), `Prognose am Ende: ${pEnd.status}`);
ok(pEnd.points.length >= 20 && pEnd.points.every((q) => Number.isFinite(q.min) && q.min >= 1 && q.wpm > 0), 'Prognose: Punkte plausibel');
ok(pEnd.points.every((q, i, a) => !i || q.t > a[i - 1].t), 'Prognose: Punkte zeitlich geordnet');
ok(pEnd.mixed === false, 'Prognose am Ende nur aus Tests mit allen Buchstaben');
if (pEnd.status === 'ok' || pEnd.status === 'slow') {
  ok(pEnd.b > 0.05 && pEnd.b < 1, `Prognose: Exponent b=${pEnd.b} plausibel`);
  ok(pEnd.a > 0 && pEnd.r2 >= 0 && pEnd.r2 <= 1, 'Prognose: a und r2 plausibel');
  ok(pEnd.minutesPerDay >= 5 && pEnd.minutesPerDay <= 40, `Prognose: ${pEnd.minutesPerDay} Min pro Tag`);
}
if (pEnd.status === 'ok') {
  ok(pEnd.date > new Date() && pEnd.days > 0, 'Prognose: Datum in der Zukunft');
  ok(pEnd.goalMin > pEnd.curMin, 'Prognose: Ziel liegt hinter der bisherigen Übungszeit');
}
// Prognose von Tag 60 gegen den echten Stand an Tag 120 (gleiches Potenzgesetz, also sollte der
// Trend den späteren Wert grob treffen).
let midCheck = '';
if (projAtMid && projAtMid.a > 0 && projAtMid.b !== null) {
  const finalMin = st.totals.sec / 60;
  const predicted = projAtMid.a * finalMin ** projAtMid.b;
  const actual = currentWpm(st, store.history);
  const ratio = predicted / Math.max(1, actual);
  midCheck = `Prognose von Tag 60 für die Übungszeit an Tag 120 (${fmt(finalMin / 60)} Std): ${fmt(predicted)} WPM, tatsächlich ${actual} WPM (Faktor ${fmt(ratio, 2)})`;
  ok(ratio > 0.6 && ratio < 1.6, midCheck);
}
// Planminuten gegen echte Zeit (Median über Tage mit komplettem Plan).
ratios.sort((a, b) => a - b);
const medRatio = ratios.length ? ratios[ratios.length >> 1] : 0;
ok(ratios.length >= 40, `genug komplette Tage (${ratios.length})`);
ok(medRatio > 0.7 && medRatio < 1.35, `echte Übungszeit / Planminuten im Median ${fmt(medRatio, 2)}`);

const header = [
  `Tippwerk Lernweg-Simulation (Seed ${SEED}), ${DAYS} Tage ab ${new RealDate(START).toLocaleDateString('de-DE')}`,
  'Künstlicher Lernender (Potenzgesetz der Tippzeit, neue Tasten langsamer, schwankende Tagesform). Kein Versprechen für echte Menschen.',
  `Geübt an ${practiced} Tagen, reine Tippzeit ${fmt(st.totals.sec / 3600)} Std, ${st.totals.sessions} Übungen.`,
  `Kurs fertig an Tag ${courseDoneDay || '-'}, Tempo-Phase an ${tempoPlanDays} Tagen, Stufe am Ende ${st.tempo.level} von ${LEVELS.length}, Bestwert ${Math.round(st.tempo.best)} WPM.`,
  `Erste Prognose mit Datum an Tag ${firstOkDay || '-'}; am Ende: ${pEnd.status}${pEnd.status === 'ok' ? `, ${pEnd.goal} WPM etwa ${pEnd.date.toLocaleDateString('de-DE')} (${pEnd.days} Tage, Sicherheit ${pEnd.confidence})` : ''}${pEnd.reason ? ` (${pEnd.reason})` : ''}.`,
  midCheck,
  `Echte Zeit pro Tag / gewählte Minuten: Median ${fmt(medRatio, 2)} (${ratios.length} komplette Tage). Größter Zustand ${fmt(maxStateKB)} KB, Verlauf ${fmt(histKB)} KB.`,
  `Schritte, echte / geplante Minuten: ${[...byKind].sort((a, b) => b[1].n - a[1].n).map(([k, e]) => `${k} ${fmt(e.real / e.plan, 2)} (${e.n})`).join(', ')}`,
  '',
];
const out = join(dirname(fileURLToPath(import.meta.url)), 'journey.txt');
writeFileSync(out, `${header.join('\n')}${lines.join('\n')}\n`, 'utf8');

console.log(header.slice(0, 7).filter(Boolean).join('\n'));
console.log(`Tagesprotokoll: ${out}`);
console.log(`Tippwerk Lernweg: ${checks} Prüfungen.`);
if (fails.length) {
  console.log(`\n${fails.length} Fehler:`);
  for (const f of fails.slice(0, 60)) console.log(`  - ${f}`);
  process.exit(1);
}
console.log('OK: alle Prüfungen bestanden.');
