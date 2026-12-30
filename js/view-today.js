// Startseite "Heute": der Tagesplan für 10, 15, 20 oder 30 Minuten.
// Zeigt Phase (Kurs: Einheit / Tempo: Stufe), Tagesfortschritt, Serie und die Schritte des Plans.
// Die Schritte laufen nacheinander: jeder Schritt startet runTyping (bzw. die Info-Seite zur
// Grundstellung), ein erledigter Schritt wird mit store.markStep abgehakt, "Nächster Schritt"
// führt direkt weiter, "Zurück" landet wieder hier.
//
// Plan-Logik steckt in plan.js (rein, getestet). Hier nur: Plan holen/speichern, erledigte
// Schritte bei geänderter Minutenzahl behalten, Schritte starten und Ergebnisse auswerten.
import { h, setView, toast, nf, pct, emit, view } from './ui.js';
import { go, setBusy } from './router.js';
import { setKeyHandler, focusSink } from './input.js';
import { store, today } from './storage.js';
import { LESSONS, UNITS, lessonById, isUnlocked, charsUpToUnit } from './course.js';
import { summary, starsFor } from './stats.js';
import { createKeyboard, detectPlatform } from './keyboard.js';
import { createHands } from './hands.js';
import { sound } from './sound.js';
import {
  LEVELS, MILESTONE_WPM, COMPARABLE_UNIT, nextLevel, levelsPassedBy, currentWpm, shouldFade, projection,
  reviewText, practiceText,
} from './tempo.js';
import {
  PLAN_MINUTES, buildPlan, nextStep, todayPlan, coursePosition, stepSetup, stepDesc, dayProgress, courseDone,
} from './plan.js';
import { runTyping } from './view-lesson.js';
import { startWortregen } from './games/wortregen.js';
import { openTempo, projectionLine, principleList, strengthBadge, firstSentence, shortSource } from './view-tempo.js';

const LAST_UNIT = 21;              // Kurs-Einheiten mit Tagesplan (u01 bis u21)
const LEVEL_FROM_UNIT = COMPARABLE_UNIT;   // Stufen zählen erst mit allen Buchstaben (ab Einheit 17 bzw. Tempo-Phase)
const CLEAN_GOAL = 98;             // "Sauber schreiben": Ziel in Prozent
const MILESTONE_LEVEL = (LEVELS.find((l) => l.milestone) || { n: 14 }).n;
const BONUS_LENGTH = 300;
const NS = 'http://www.w3.org/2000/svg';

const KIND_LABEL = {
  info: 'Einstieg', review: 'Wiederholung', lesson: 'Lektion', weak: 'Schwächen', bigram: 'Buchstabenfolgen',
  words: 'Häufige Wörter', push: 'Tempo-Schub', clean: 'Sauber schreiben', test: 'Test', game: 'Spiel',
};
const LESSON_KIND_LABEL = { intro: 'Neue Tasten', drill: 'Übung', combo: 'Kombinationen', words: 'Wörter', sentences: 'Sätze', test: 'Einheitentest' };
const SUMMARY_WORD = {
  info: 'Grundstellung', review: 'Wiederholung', lesson: 'Lektionen', weak: 'schwache Tasten', bigram: 'Buchstabenfolgen',
  words: 'häufige Wörter', push: 'Tempo-Schub', clean: 'sauber schreiben', game: 'ein Spiel',
};

const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sumMin = (steps) => steps.reduce((a, s) => a + num(s.minutes), 0);
const roundHalf = (x) => Math.round(x * 2) / 2;

function safe(fn, fallback) {
  try { return fn(); } catch (e) { console.error(e); return fallback; }
}

function joinList(xs) {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} und ${xs[xs.length - 1]}`;
}

function minutesText(m) {
  const v = roundHalf(Math.max(0, num(m)));
  return `${nf(v)} Min`;
}

function isEscape(e) {
  // Magic Keyboard am iPad hat keine Esc-Taste: Cmd + Punkt gilt ebenfalls.
  return e.key === 'Escape' || e.key === 'Esc' || (e.metaKey && e.key === '.');
}

function onControl(e) {
  const t = e.target;
  return !!(t && t.id !== 'keysink' && t.closest && t.closest('button, a, input, textarea, select, summary, [contenteditable="true"]'));
}

function currentPlatform() {
  const p = store.prefs && store.prefs.platform;
  return p === 'mac' || p === 'win' ? p : safe(() => detectPlatform(), 'win');
}

function icon(kind) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 16 16');
  s.setAttribute('width', '14');
  s.setAttribute('height', '14');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  if (kind === 'check') {
    p.setAttribute('d', 'M3 8.5l3.2 3.2L13 4.8');
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '2.4');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
  } else {
    p.setAttribute('d', 'M5 7V5a3 3 0 0 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5A1.5 1.5 0 0 1 4.5 7H5zm1.5 0h3V5a1.5 1.5 0 0 0-3 0z');
    p.setAttribute('fill', 'currentColor');
    p.setAttribute('fill-rule', 'evenodd');
  }
  s.appendChild(p);
  return s;
}

function capLabel(ch) {
  if (ch === ' ') return 'Leer';
  if (ch !== 'ß' && /^[a-zäöü]$/.test(ch)) return ch.toUpperCase();
  return ch;
}

/* ------------------------------------------------------------------ */
/* Plan holen und speichern                                            */
/* ------------------------------------------------------------------ */

// Heutigen Plan holen (plan.js todayPlan: gespeicherten Plan weiterverwenden oder neu bauen und
// dabei die heute erledigten Schritte behalten); neu gebaute Pläne werden gespeichert.
function ensurePlan() {
  store.sync();   // erst den Plan aus einem anderen Tab übernehmen, dann ggf. neu bauen
  const st = store.state;
  let res = safe(() => todayPlan(st, store.history), null);
  if (!res || !isObj(res.plan)) {
    const p = safe(() => buildPlan(st, store.history, { date: today() }), null);
    res = p ? { plan: p, changed: true } : null;
  }
  if (!res) return null;
  if (!res.changed) return res.plan;
  return safe(() => store.setPlan(res.plan), res.plan);
}

const planPid = (plan) => (isObj(plan) && typeof plan.pid === 'string' ? plan.pid : undefined);
const markStep = (step, plan) => !!safe(() => store.markStep(step.id, planPid(plan)), false);

// Lektionen, die seit dem Planen woanders (z. B. auf der Kurskarte) mit mindestens einem Stern
// geschafft wurden, und die Grundstellung hier ebenfalls abhaken: Die Startseite zeigt den
// echten Stand. Gezählt wird je Lektion, wie oft sie seit dem Planen geschafft wurde.
function autoMark(plan) {
  if (!isObj(plan) || plan !== store.state.plan || plan.date !== today() || !Array.isArray(plan.steps)) return;
  const done = new Set(Array.isArray(plan.done) ? plan.done : []);
  const lessons = isObj(store.state.lessons) ? store.state.lessons : {};
  const marks = [];
  for (const s of plan.steps) {
    if (s.kind === 'info' && !done.has(s.id) && num(lessons[s.lessonId] && lessons[s.lessonId].stars) >= 1) marks.push(s.id);
  }
  const since = num(plan.savedAt);
  if (since > 0) {
    const plays = new Map();
    for (const it of store.history || []) {
      if (!it || num(it.t) < since || typeof it.id !== 'string' || !/^u\d+-\d+$/.test(it.id)) continue;
      if (num(it.acc) < 0.9) continue;     // unter 90 %: kein Stern, zählt nicht
      plays.set(it.id, (plays.get(it.id) || 0) + 1);
    }
    for (const [id, count] of plays) {
      const steps = plan.steps.filter((s) => s.kind === 'lesson' && s.lessonId === id);
      let have = steps.filter((s) => done.has(s.id)).length;
      for (const s of steps) {
        if (have >= count) break;
        if (!done.has(s.id) && !marks.includes(s.id)) { marks.push(s.id); have += 1; }
      }
    }
  }
  for (const id of marks) safe(() => store.markStep(id, planPid(plan)), false);
}

function doneSet(plan) {
  return new Set(isObj(plan) && Array.isArray(plan.done) ? plan.done : []);
}

// Nächster offener Schritt, ohne den gerade beendeten (falls dessen Abhaken nicht ging).
function nextOpen(plan, skipId) {
  if (!isObj(plan) || !Array.isArray(plan.steps)) return null;
  const done = doneSet(plan);
  return plan.steps.find((s) => isObj(s) && !done.has(s.id) && s.id !== skipId) || null;
}

/* ------------------------------------------------------------------ */
/* Schritte starten                                                    */
/* ------------------------------------------------------------------ */

function stepIndex(plan, id) {
  return Math.max(0, plan.steps.findIndex((s) => s.id === id));
}

function progressChip(plan) {
  const p = isObj(store.state.plan) && store.state.plan.date === plan.date ? store.state.plan : plan;
  const total = Array.isArray(p.steps) ? p.steps.length : 0;
  const ds = doneSet(p);
  const done = total ? p.steps.filter((s) => ds.has(s.id)).length : 0;
  if (!total) return null;
  return done >= total ? 'Tagesplan geschafft' : `Tagesplan: ${done} von ${total}`;
}

// Nach "Nächster Schritt": weiter mit dem nächsten offenen Schritt, sonst zurück zur Startseite.
function continueFrom(stepId, planDate) {
  const plan = ensurePlan();
  const skip = plan && plan.date === planDate ? stepId : null;
  const next = nextOpen(plan, skip);
  if (!plan || !next) { go('heute'); return; }
  launchSafe(next.id);
}

function launchSafe(stepId) {
  try {
    const plan = ensurePlan();
    const step = plan && plan.steps.find((s) => s.id === stepId);
    if (!step) { toast('Diesen Schritt gibt es nicht mehr.'); go('heute'); return; }
    launch(step, plan);
  } catch (e) {
    console.error('Schritt konnte nicht starten', e);
    setKeyHandler(null);
    toast('Der Schritt konnte gerade nicht starten. Versuch es noch einmal.');
    go('heute');
  }
}

function stepNote(step, setup, plan) {
  if (setup.kind === 'lesson') {
    const l = setup.lesson;
    const u = l ? UNITS[l.unitIndex] : null;
    return l && l.kind === 'intro' && u && u.intro ? u.intro : undefined;
  }
  let note = String(step.desc || '').trim();
  if (step.kind === 'test') {
    note = `${note} Fehler bleiben stehen, mit der Rücktaste kannst du korrigieren.`.trim();
    if (plan.phase !== 'tempo' && num(step.unitIndex) < LEVEL_FROM_UNIT) note += ' Der Wert kommt in deine Fortschrittskurve.';
  }
  return note || undefined;
}

function launch(step, plan) {
  const idx = stepIndex(plan, step.id);
  const total = plan.steps.length;
  const subtitle = `Heute · Schritt ${idx + 1} von ${total}`;
  if (step.kind === 'info') { runInfo(step, plan, subtitle); return; }
  if (step.kind === 'game') { runGame(step, plan); return; }

  const setup = stepSetup(step, store.state);
  if (!setup) throw new Error(`Schritt ${step.id} ohne Einrichtung`);
  if (setup.kind === 'info') { runInfo(step, plan, subtitle); return; }

  const isLesson = setup.kind === 'lesson' && !!setup.lesson;
  const text = setup.text;
  const after = nextOpen(plan, step.id);
  const cfg = {
    title: step.title || (isLesson ? setup.lesson.title : 'Übung'),
    subtitle,
    text,
    note: stepNote(step, setup, plan),
    kind: setup.kind,
    chars: setup.chars,
    regenerate: setup.regenerate,
    // Zeichenvorrat des Schritts: Tempotests speichern ihn, damit die Prognose vergleichbare Tests erkennt.
    unitIndex: Number.isFinite(Number(step.unitIndex)) ? Number(step.unitIndex) : undefined,
    onBack: () => go('heute'),
    onNext: () => continueFrom(step.id, plan.date),
    nextLabel: after ? 'Nächster Schritt' : 'Tag abschließen',
    onDone: (res) => afterStep(step, setup, plan, res),
  };
  if (isLesson) {
    cfg.lesson = setup.lesson;
    cfg.target = setup.target;
  } else {
    cfg.primaryUnit = 'wpm';
    cfg.guides = safe(() => shouldFade(store.state, text), false) ? 'fade' : 'full';
  }
  if (num(setup.timeLimit) > 0) cfg.timeLimit = num(setup.timeLimit);
  if (num(setup.pacerWpm) > 0) cfg.pacerWpm = num(setup.pacerWpm);
  if (typeof setup.stopOnError === 'boolean') cfg.stopOnError = setup.stopOnError;
  if (step.kind === 'test') cfg.stopOnError = false;      // Test: weiterschreiben, wie ein echter Tempotest
  runTyping(cfg);
}

// Rückmeldung nach dem Test einer Einheit (mindestens 1 Stern; store.record ist schon gelaufen).
function unitTestMessage(lesson, stars, target) {
  const st = store.state;
  // Letzte Einheit: Mit dem ersten Stern auf allen Lektionen ist der Kurs fertig (courseDone),
  // danach kommt keine Einheit mehr, sondern die Tempo-Phase.
  if (safe(() => courseDone(st), false)) {
    return 'Kurs geschafft: Du kennst jetzt alle Tasten. Ab jetzt geht es in der Tempo-Phase um dein Tempo, Stufe für Stufe von 35 bis 150 WPM.';
  }
  if (stars < 2) {
    return `Für die nächste Einheit braucht dieser Test 2 Sterne: 94 % Genauigkeit und ${nf(target)} Anschläge/Min. Das kommt mit der Übung.`;
  }
  const pos = safe(() => coursePosition(st, today()), null);
  // Nur für die gerade gemeisterte Einheit (nicht bei einem erneuten Test einer früheren).
  const u = pos && pos.unit > num(lesson.unitIndex) && num(pos.lastMastered) === num(lesson.unitIndex) ? UNITS[pos.unit] : null;
  if (!u) return 'Einheit gemeistert.';
  if (pos.blocked) {
    return `Einheit gemeistert. Heute hast du schon eine neue Einheit begonnen, deshalb kommt Einheit ${pos.unit} (${u.title}) ab morgen dran. Bis dahin festigt dein Plan, was du kannst.`;
  }
  return `Einheit gemeistert. Als Nächstes kommt Einheit ${pos.unit}: ${u.title}.`;
}

// Nach store.record (aus runTyping): Schritt abhaken und Rückmeldung fürs Ergebnisfenster.
function afterStep(step, setup, plan, res) {
  const chips = [];
  let message = '';
  if (setup.kind === 'lesson') {
    const lesson = setup.lesson;
    const target = num(setup.target, num(lesson && lesson.target));
    const stars = safe(() => starsFor(res, target), res.acc >= 0.9 ? 1 : 0);
    if (stars >= 1) markStep(step, plan);
    if (stars < 1) {
      message = 'Im Tagesplan wird dieser Schritt mit dem ersten Stern abgehakt. Versuch es gleich noch einmal.';
    } else if (lesson && lesson.kind === 'test') {
      message = safe(() => unitTestMessage(lesson, stars, target), '');
    }
    if (stars >= 1) { const c = progressChip(plan); if (c) chips.push(c); emit('progress'); }
    return { message, chip: chips };
  }

  markStep(step, plan);
  if (step.kind === 'clean') {
    const p = Math.round(num(res.acc) * 100);
    message = p >= CLEAN_GOAL
      ? `Sauber: ${p} % Genauigkeit. Genau darum geht es hier.`
      : `${p} % Genauigkeit, Ziel waren ${CLEAN_GOAL} %. Hier zählt nur Sauberkeit: ruhig schreiben, das Tempo ist egal.`;
  } else if (step.kind === 'test') {
    const comparable = plan.phase === 'tempo' || num(step.unitIndex) >= LEVEL_FROM_UNIT;
    const before = clamp(Math.floor(num(store.state.tempo && store.state.tempo.level)), 0, LEVELS.length);
    if (comparable) {
      const n = safe(() => levelsPassedBy(res), 0);
      if (n > before && safe(() => store.setTempoLevel(n), false)) {
        const lv = LEVELS[n - 1];
        chips.push(`Stufe ${n} geschafft: ${lv.wpm} WPM`);
        if (before < MILESTONE_LEVEL && n >= MILESTONE_LEVEL) message = '100 WPM geschafft. Das erreichen nur wenige. Stark!';
        else if (n - before > 1) message = `Gleich ${n - before} Stufen auf einmal.`;
        emit('progress');
      } else {
        const nl = LEVELS[before];
        message = nl
          ? `Für Stufe ${nl.n} brauchst du ${nl.wpm} WPM bei mindestens ${pct(nl.acc)} Genauigkeit. Du: ${nf(res.wpm)} WPM, ${pct(res.acc)}.`
          : 'Alle 24 Stufen geschafft. Der Test hält dein Tempo im Blick.';
      }
    } else {
      message = `Gespeichert: ${nf(res.wpm)} WPM. Der Wert kommt in deine Fortschrittskurve. Stufen zählen ab Einheit ${LEVEL_FROM_UNIT}, wenn alle Buchstaben dabei sind.`;
    }
  }
  const c = progressChip(plan);
  if (c) chips.push(c);
  emit('progress');   // Kopfzeile: Tagesziel mit dem gerade abgehakten Schritt
  return { message, chip: chips };
}

function runGame(step, plan) {
  markStep(step, plan);
  emit('progress');
  try { startWortregen({ onExit: () => go('heute') }); } catch (e) { console.error(e); go('spiele'); }
}

/* ------------------------------------------------------------------ */
/* Info-Schritt: Grundstellung (Tag 1)                                 */
/* ------------------------------------------------------------------ */

function runInfo(step, plan, subtitle) {
  setKeyHandler(null);
  const lesson = lessonById(step.lessonId) || LESSONS[0];
  const settings = store.state.settings || {};
  const platform = currentPlatform();
  const escText = platform === 'mac' ? 'Esc oder ⌘ + Punkt' : 'Esc';

  const col = { display: 'flex', flexDirection: 'column', gap: '8px' };
  const section = (title, ...items) => h('div', { style: col },
    h('h2', { text: title }),
    h('ul', { class: 'tdy-info-list' }, items.map((it) => h('li', {}, it))));
  const caps = (s) => h('span', { class: 'unit-keys tdy-info-caps' }, [...s].map((c) => h('span', { class: 'cap', text: c })));

  const backBtn = h('button', { class: 'btn ghost small', type: 'button', title: `Zurück (${escText})` }, 'Zurück');
  const startBtn = h('button', { class: 'btn primary', type: 'button' }, 'Los geht\'s');

  const top = h('div', { class: 'lesson-top' },
    backBtn,
    h('div', { style: { minWidth: '0' } },
      h('h1', { text: lesson.title || 'Grundstellung' }),
      h('p', { class: 'muted', text: subtitle })),
    h('p', { class: 'muted', style: { marginLeft: 'auto' } }, 'Weiter mit der ', h('b', { text: 'Leertaste' })));

  const intro = h('p', { class: 'muted tdy-lead' },
    'Bevor die ersten Tasten kommen, richtest du deinen Platz ein und legst die Finger richtig auf. Das dauert eine Minute und macht alles Weitere leichter.');

  const panel = h('div', { class: 'panel' },
    h('div', { class: 'grid-auto', style: { gap: '22px' } },
      section('Gut sitzen',
        'Sitz aufrecht, beide Füße stehen flach auf dem Boden.',
        'Schultern locker, die Unterarme sind etwa waagerecht.',
        'Die Handgelenke schweben leicht und knicken nicht ab.'),
      section('Die Grundstellung',
        h('span', {}, 'Linke Hand: ', caps('ASDF')),
        h('span', {}, 'Rechte Hand: ', caps('JKLÖ')),
        'Auf F und J spürst du kleine Erhebungen. Daran findest du die Grundstellung, ohne hinzusehen.',
        'Die Daumen liegen locker über der Leertaste. Nach jedem Anschlag kehrt der Finger zurück.'),
      section('Blick auf den Text',
        'Schau auf den Bildschirm, nicht auf die Tasten. Am Anfang ist das langsamer; bleib trotzdem dabei, die ersten Stunden sind die schwersten.',
        'Die Tastatur und die Hände unten zeigen dir, welcher Finger dran ist.',
        'Vertippt? Such die richtige Taste mit dem Finger, nicht mit den Augen.'),
      section('So läuft dein Tagesplan',
        'Jeden Tag ein kurzer Plan mit 10 bis 30 Minuten. Kurz und täglich bringt pro Übungsminute mehr als selten und lange.',
        'Neue Tasten gibt es erst, wenn die alten sitzen: Der Test einer Einheit braucht 2 Sterne.',
        'Genauigkeit vor Tempo. Das Tempo kommt mit der Übung.')));

  const desk = h('div', { class: 'desk' },
    h('p', { class: 'finger-hint' }, 'Jede Farbe gehört zu einem Finger. Die Striche auf ', h('b', { text: 'F' }), ' und ', h('b', { text: 'J' }), ' sind die Tastmarken.'));
  try {
    const kb = createKeyboard(desk, { platform, colored: settings.colored !== false });
    kb.dimExcept('asdfjklö ');
    if (settings.hands !== false) createHands(desk).show(['lp', 'lr', 'lm', 'li', 'ri', 'rm', 'rr', 'rp', 'th']);
  } catch (e) { console.error(e); }

  const startBar = h('div', { class: 'note', style: { alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' } },
    h('p', {}, 'Leg deine Finger auf die Grundstellung und drück dann die ', h('b', { text: 'Leertaste' }), '.'),
    startBtn);

  const root = h('section', { class: 'lesson', 'aria-label': lesson.title || 'Grundstellung' }, top, intro, panel, desk, startBar);
  setView(root);
  setBusy(true);

  let alive = true;
  const host = view();
  let mo = null;
  const onClick = (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('button, a, input, textarea, select')) return;
    focusSink();
  };
  root.addEventListener('click', onClick);
  // Ersetzt jemand #view (Navigation), räumen wir auf; dessen Tasten-Handler bleibt unberührt.
  function dispose() {
    if (!alive) return;
    alive = false;
    if (mo) mo.disconnect();
    root.removeEventListener('click', onClick);
  }
  if (host && typeof MutationObserver === 'function') {
    mo = new MutationObserver(() => { if (!root.isConnected) dispose(); });
    mo.observe(host, { childList: true });
  }

  function leave() {
    if (!alive) return;
    dispose();
    setKeyHandler(null);
    setBusy(false);
    go('heute');
  }
  function complete() {
    if (!alive) return;
    dispose();
    setKeyHandler(null);
    try {
      store.sync();
      const lessons = store.state.lessons || (store.state.lessons = {});
      const prev = lessons[lesson.id];
      lessons[lesson.id] = { stars: 3, apm: 0, acc: 1, plays: num(prev && prev.plays) + 1 };
      store.touch();
      store.save();
    } catch (e) { console.error(e); }
    markStep(step, plan);
    emit('progress');
    try { sound.done(); } catch { /* egal */ }
    toast('Grundstellung abgeschlossen.');
    setBusy(false);
    continueFrom(step.id, plan.date);
  }
  backBtn.addEventListener('click', leave);
  startBtn.addEventListener('click', complete);

  setKeyHandler((e) => {
    if (!alive || !root.isConnected) return false;
    if (isEscape(e)) { leave(); return true; }
    if (e.key === ' ' || e.key === 'Enter') {
      if (onControl(e)) return false;     // fokussierter Knopf: normale Aktivierung
      if (!e.repeat) complete();
      return true;
    }
    return false;
  });
  focusSink();
}

/* ------------------------------------------------------------------ */
/* Bonus nach dem Plan                                                 */
/* ------------------------------------------------------------------ */

function runBonus(ctx) {
  const tempo = ctx.phase === 'tempo';
  const chars = tempo ? charsUpToUnit(LAST_UNIT) : charsUpToUnit(Math.max(1, ctx.unitIndex || 1));
  const pace = tempo ? Math.max(20, Math.round(ctx.cur * 1.12)) : 0;
  const make = tempo
    ? () => safe(() => practiceText(chars, BONUS_LENGTH), '')
    : () => safe(() => reviewText(store.state, chars, BONUS_LENGTH), '');
  const text = make();
  if (!text) { toast('Für die Bonus-Runde gibt es gerade keinen Text.'); return; }
  try {
    runTyping({
      title: tempo ? 'Bonus: Tempo-Schub' : 'Bonus: Wiederholung',
      subtitle: 'Heute · freiwillig',
      text,
      note: tempo
        ? `Schrittmacher mit ${pace} WPM. Locker bleiben, sauber vor schnell.`
        : 'Alles, was du bisher kannst, gemischt. Schwächere Tasten kommen öfter dran.',
      kind: tempo ? 'push' : 'review',
      chars,
      regenerate: make,
      primaryUnit: 'wpm',
      pacerWpm: pace || undefined,
      guides: safe(() => shouldFade(store.state, text), false) ? 'fade' : 'full',
      onBack: () => go('heute'),
    });
  } catch (e) {
    console.error(e);
    toast('Die Bonus-Runde konnte gerade nicht starten.');
    go('heute');
  }
}

/* ------------------------------------------------------------------ */
/* Seite                                                               */
/* ------------------------------------------------------------------ */

function readSummary() {
  const s = safe(() => summary(store.state, store.history), null) || {};
  const st = store.state || {};
  const goalMin = num(st.settings && st.settings.dailyGoal, 15) || 15;
  const todaySec = Number.isFinite(Number(s.todaySec)) ? Number(s.todaySec)
    : (st.daily && st.daily.date === today() ? num(st.daily.sec) : 0);
  return {
    streak: Math.max(0, Math.round(num(s.streak))),
    todaySec: Math.max(0, todaySec),
    goalSec: num(s.goalSec) > 0 ? num(s.goalSec) : goalMin * 60,
    lessonsDone: num(s.lessonsDone),
  };
}

function buildContext(plan) {
  const state = store.state || {};
  const history = Array.isArray(store.history) ? store.history : [];
  const steps = Array.isArray(plan.steps) ? plan.steps : [];
  const done = doneSet(plan);
  const next = safe(() => nextStep(plan), null);
  const phase = plan.phase === 'tempo' ? 'tempo' : 'course';
  const pos = phase === 'course' ? safe(() => coursePosition(state, today()), null) : null;
  // Einheit, an der der Plan heute arbeitet: aus den Lektionsschritten, sonst aus der Kursposition.
  let unitIndex = 0;
  for (const s of steps) if (s.kind === 'lesson' && num(s.unitIndex) > unitIndex) unitIndex = num(s.unitIndex);
  if (!unitIndex && pos) unitIndex = num(pos.workUnit) || num(pos.unit);
  const tempo = isObj(state.tempo) ? state.tempo : {};
  const lessons = isObj(state.lessons) ? state.lessons : {};
  const courseLessons = LESSONS.filter((l) => l.unitIndex >= 1 && l.unitIndex <= LAST_UNIT);
  const tests = Array.isArray(tempo.tests) ? tempo.tests : [];
  const sum = readSummary();
  // Tagesfortschritt am angezeigten Plan (Tippzeit oder geplante Minuten der erledigten Schritte).
  const day = safe(() => dayProgress({ ...state, plan }), null)
    || { goal: Math.round(sum.goalSec / 60), min: sum.todaySec / 60, reached: sum.todaySec >= sum.goalSec };
  return {
    plan, steps, done, next, phase, pos, unitIndex,
    doneCount: steps.filter((s) => done.has(s.id)).length,
    allDone: steps.length > 0 && !next,
    firstDay: steps.some((s) => s.kind === 'info' && !done.has(s.id)) && !history.length,
    sum,
    day,
    cur: Math.max(0, Math.round(safe(() => currentWpm(state, history), 0))),
    best: Math.round(Math.max(0, num(tempo.best))),
    level: clamp(Math.floor(num(tempo.level)), 0, LEVELS.length),
    nextLv: safe(() => nextLevel(state), null),
    proj: safe(() => projection(state, history), null),
    lessonsDone: courseLessons.filter((l) => num(lessons[l.id] && lessons[l.id].stars) >= 1).length,
    lessonsTotal: courseLessons.length,
    lessonStars: (id) => num(lessons[id] && lessons[id].stars),
    // Tests mit allen Zeichen der Tempo-Phase (Stufenprüfung, Einheit 21). Die 1-Minuten-Tests
    // der Kursphase zählen hier nicht: Sie laufen mit den Tasten früherer Einheiten.
    tempoTests: tests.filter((t) => isObj(t) && t.unit !== null && t.unit !== undefined && num(t.unit, -1) >= LAST_UNIT).length,
  };
}

function unitTestOf(i) {
  const ls = LESSONS.filter((l) => l.unitIndex === i && l.kind === 'test');
  return ls.length ? ls[ls.length - 1] : null;
}

function keysCaps(unit) {
  if (!unit) return null;
  const keys = [];
  if (unit.kind === 'shift') keys.push('⇧');
  for (const c of String(unit.keys || '')) if (c.trim() && !keys.includes(c)) keys.push(c);
  if (!keys.length) return null;
  return h('span', { class: 'unit-keys', 'aria-hidden': 'true' }, keys.slice(0, 10).map((c) => h('span', { class: 'cap' }, capLabel(c))));
}

function phaseLine(ctx) {
  if (ctx.phase === 'tempo') {
    const n = ctx.nextLv ? ctx.nextLv.n : LEVELS.length;
    return ctx.nextLv ? `Tempo-Phase · Stufe ${n} von ${LEVELS.length}` : `Tempo-Phase · alle ${LEVELS.length} Stufen geschafft`;
  }
  if (!ctx.unitIndex) return 'Kurs · Einstieg';
  return `Kurs · Einheit ${ctx.unitIndex} von ${LAST_UNIT}`;
}

function planSummary(ctx) {
  const words = [];
  for (const s of ctx.steps) {
    const w = s.kind === 'test' ? (ctx.phase === 'tempo' ? 'Stufenprüfung' : '1-Minuten-Test') : SUMMARY_WORD[s.kind];
    if (w && !words.includes(w)) words.push(w);
  }
  return joinList(words);
}

function heading(ctx) {
  const M = num(ctx.plan.minutes, 15);
  const left = ctx.steps.filter((s) => !ctx.done.has(s.id));
  const leftMin = roundHalf(sumMin(left));
  if (ctx.allDone) {
    return {
      title: 'Geschafft für heute',
      lead: 'Stark. Pausen und Schlaf geben dem Gelernten Zeit, sich zu setzen. Morgen wartet ein neuer Plan auf dich.',
    };
  }
  if (ctx.firstDay) {
    return {
      title: 'Dein erster Trainingstag',
      lead: `Heute: die Grundstellung und deine ersten Tasten. ${M} Minuten, Schritt für Schritt. Du musst nichts planen, Tippwerk führt dich.`,
    };
  }
  if (ctx.doneCount > 0) {
    return {
      title: 'Weiter geht\'s',
      lead: `Noch ${left.length} ${left.length === 1 ? 'Schritt' : 'Schritte'}, etwa ${nf(leftMin)} Minuten.`,
    };
  }
  if (ctx.phase === 'tempo' && !ctx.tempoTests) {
    return {
      title: 'Willkommen in der Tempo-Phase',
      lead: `Du kennst jetzt alle Tasten. Ab heute geht es um Tempo: ${M} Minuten mit ${planSummary(ctx)}.`,
    };
  }
  return {
    title: 'Dein Training für heute',
    lead: `${M} Minuten in ${ctx.steps.length} Schritten: ${planSummary(ctx)}.`,
  };
}

function focusInfo(ctx) {
  if (ctx.phase === 'tempo') {
    const nl = ctx.nextLv;
    const text = nl
      ? `Nächste Stufe: ${nl.wpm} WPM bei mindestens ${pct(nl.acc)} Genauigkeit. Die Stufenprüfung kommt gleich nach dem Aufwärmen, solange du frisch bist.`
      : 'Alle Stufen geschafft. Der Plan hält dein Tempo und deine Genauigkeit oben.';
    return h('div', { class: 'tdy-focus' }, h('p', {}, text));
  }
  const i = ctx.unitIndex;
  const unit = i >= 1 ? UNITS[i] : null;
  if (!unit) {
    return h('div', { class: 'tdy-focus' }, h('p', {}, 'Erst die Grundstellung, dann geht es mit F und J los.'));
  }
  const test = unitTestOf(i);
  const parts = [];
  const blocked = ctx.pos && ctx.pos.blocked;
  if (blocked && ctx.pos.unit !== i) {
    parts.push(`Heute hast du schon eine neue Einheit begonnen. Der Plan festigt, was du kannst; Einheit ${ctx.pos.unit} kommt im nächsten Tagesplan.`);
  } else if (test && ctx.lessonStars(test.id) >= 2) {
    parts.push('Diese Einheit ist gemeistert. Die nächste kommt mit deinem nächsten Tagesplan.');
  } else if (test && i >= LAST_UNIT) {
    parts.push(`Die letzte Einheit des Kurses. Mit ihrem Test schließt du den Kurs ab, danach beginnt die Tempo-Phase. Ziel für 2 Sterne: 94 % Genauigkeit und ${nf(test.target)} Anschläge/Min (das sind ${nf(Math.round(test.target / 5))} WPM).`);
  } else if (test) {
    parts.push(`Zur nächsten Einheit geht es, sobald der Test dieser Einheit 2 Sterne hat: 94 % Genauigkeit und ${nf(test.target)} Anschläge/Min (das sind ${nf(Math.round(test.target / 5))} WPM, 1 Wort = 5 Anschläge).`);
  }
  return h('div', { class: 'tdy-focus' },
    h('div', { class: 'tdy-unit' }, keysCaps(unit), h('b', {}, unit.title)),
    parts.length ? h('p', { class: 'muted' }, parts.join(' ')) : null);
}

function goalBar(part, whole, label) {
  const w = whole > 0 ? clamp(part / whole, 0, 1) : 0;
  return h('div', {
    class: 'goal-bar', role: 'progressbar', 'aria-label': label,
    'aria-valuemin': 0, 'aria-valuemax': Math.round(whole), 'aria-valuenow': Math.round(Math.min(part, whole)),
  }, h('i', { style: { width: `${(w * 100).toFixed(1)}%` } }));
}

function kpi(label, value, sub, extra) {
  return h('div', { class: 'kpi' },
    h('span', { class: 'label' }, label),
    h('b', {}, value),
    sub ? h('span', { class: 'muted' }, sub) : null,
    extra || null);
}

function setMinutes(m) {
  store.sync();
  const s = store.state.settings || (store.state.settings = {});
  if (num(s.dailyGoal) === m) return;
  s.dailyGoal = m;
  store.touch();
  store.save();
  emit('progress');
  const y = window.scrollY;
  const sameHash = location.hash.slice(1) === 'heute';
  go('heute');
  if (sameHash) {
    window.scrollTo(0, y);
    const b = document.querySelector(`[data-tdy-min="${m}"]`);
    if (b) { try { b.focus({ preventScroll: true }); } catch { b.focus(); } }
  }
}

function minutesControl(ctx) {
  const cur = num(ctx.plan.minutes, 15);
  const seg = h('div', { class: 'seg tdy-seg', role: 'group', 'aria-label': 'Minuten pro Tag' },
    PLAN_MINUTES.map((m) => h('button', {
      type: 'button', 'aria-pressed': String(m === cur), 'data-tdy-min': String(m), 'aria-label': `${m} Minuten pro Tag`,
      onclick: () => setMinutes(m),
    }, String(m))));
  return h('div', { class: 'tdy-minutes' },
    h('span', { class: 'label' }, 'Minuten pro Tag'),
    seg,
    h('span', { class: 'muted tdy-small' }, ctx.doneCount && !ctx.allDone
      ? 'Erledigte Schritte bleiben, der Rest passt sich an.'
      : 'Lieber jeden Tag kurz als selten lang.'));
}

function topSection(ctx) {
  const { title, lead } = heading(ctx);
  const actions = h('div', { class: 'row tdy-actions' });
  if (ctx.next) {
    const label = ctx.doneCount === 0 ? 'Training starten' : `Weiter mit: ${ctx.next.title}`;
    actions.append(
      h('button', { type: 'button', class: 'btn primary tdy-go', onclick: () => launchSafe(ctx.next.id) }, label),
      h('span', { class: 'muted tdy-hint' }, 'oder Enter drücken'));
  } else if (ctx.allDone) {
    actions.append(
      h('button', { type: 'button', class: 'btn primary', onclick: () => runBonus(ctx) }, 'Bonus-Runde'),
      (ctx.phase === 'tempo' || ctx.unitIndex >= 6) ? h('button', { type: 'button', class: 'btn', onclick: () => go('spiele') }, 'Spielen') : null,
      h('button', { type: 'button', class: 'btn ghost', onclick: () => openTempo() }, 'Fortschritt ansehen'));
  }

  // Tagesziel: erreicht, wenn der Plan erledigt ist oder die Minuten reichen (plan.js dayProgress).
  const goalMin = Math.max(1, Math.round(num(ctx.day.goal, 15)));
  const todayMin = Math.floor(Math.max(0, num(ctx.day.min)));
  const reached = !!ctx.day.reached;
  const progress = h('div', { class: 'tdy-progress' },
    h('div', { class: 'tdy-progress-row' },
      h('span', { class: 'num' }, h('b', {}, `${ctx.doneCount} von ${ctx.steps.length}`), ' Schritten'),
      h('span', { class: 'muted num' }, reached ? 'Tagesziel erreicht' : `ca. ${nf(todayMin)} von ${nf(goalMin)} Min`)),
    goalBar(ctx.doneCount, ctx.steps.length, 'Schritte des Tagesplans'));

  const main = h('div', { class: 'panel tdy-main' },
    h('span', { class: 'label tdy-eyebrow' }, phaseLine(ctx)),
    h('h1', {}, title),
    h('p', { class: 'tdy-lead' }, lead),
    ctx.allDone ? null : focusInfo(ctx),
    actions,
    progress);

  const streak = ctx.sum.streak;
  const side = h('div', { class: 'panel tdy-side' },
    h('div', { class: 'kpis' },
      kpi('Serie', nf(streak), streak === 1 ? 'Tag in Folge' : 'Tage in Folge'),
      kpi('Heute', `${nf(todayMin)} Min`, reached ? 'Tagesziel erreicht' : `von ${nf(goalMin)} Min`,
        goalBar(reached ? goalMin : todayMin, goalMin, 'Tagesziel')),
      kpi('Tempo', `${nf(ctx.cur)} WPM`, ctx.best ? `Bestwert ${nf(ctx.best)} WPM` : (ctx.cur ? 'geschätzt aus Übungen' : 'noch keine Messung')),
      ctx.phase === 'tempo'
        ? kpi('Stufen', `${nf(ctx.level)} / ${LEVELS.length}`, 'geschafft')
        : kpi('Kurs', `${nf(ctx.lessonsDone)} / ${nf(ctx.lessonsTotal)}`, 'Lektionen')),
    minutesControl(ctx));

  return h('section', { class: 'tdy-top', 'aria-label': 'Heute' }, main, side);
}

function stepState(ctx, s) {
  if (ctx.done.has(s.id)) return 'done';
  if (ctx.next && ctx.next.id === s.id) return 'current';
  return 'open';
}

function stepKind(s) {
  if (s.kind === 'lesson') {
    const l = lessonById(s.lessonId);
    return (l && LESSON_KIND_LABEL[l.kind]) || 'Lektion';
  }
  if (s.kind === 'test') return 'Test · 60 Sekunden';
  return KIND_LABEL[s.kind] || 'Übung';
}

function lockedLesson(s) {
  if (s.kind !== 'lesson') return false;
  const l = lessonById(s.lessonId);
  if (!l) return false;
  const progress = store.state.lessons || {};
  const unlockAll = !!(store.state.settings && store.state.settings.unlockAll);
  const p = progress[l.id];
  return !safe(() => isUnlocked(l, progress, unlockAll), true) && !(p && num(p.stars) >= 1);
}

function stepClick(ctx, s, state) {
  // Der nächste Schritt startet immer; spätere Lektionen erst, wenn ihre Vorgänger geschafft sind.
  if (state === 'open' && lockedLesson(s)) {
    toast('Diese Lektion ist noch gesperrt. Mach zuerst die Schritte davor.');
    return;
  }
  launchSafe(s.id);
}

function stepsSection(ctx) {
  const items = ctx.steps.map((s, i) => {
    const state = stepState(ctx, s);
    const locked = state === 'open' && lockedLesson(s);
    const status = state === 'done' ? 'erledigt' : state === 'current' ? 'als Nächstes' : locked ? 'noch gesperrt' : 'offen';
    const desc = safe(() => stepDesc(s, store.state), s.desc || '');
    const dot = h('span', { class: 'tdy-dot', 'aria-hidden': 'true' }, state === 'done' ? icon('check') : String(i + 1));
    const btn = h('button', {
      type: 'button', class: 'tdy-step', 'data-state': state, 'data-step': s.id,
      'aria-current': state === 'current' ? 'step' : null,
      'aria-label': `Schritt ${i + 1}: ${s.title}. ${desc || ''} Etwa ${minutesText(s.minutes)}, ${status}.${state === 'done' ? ' Nochmal üben.' : ''}`,
      title: state === 'done' ? 'Nochmal üben' : null,
      onclick: () => stepClick(ctx, s, state),
    },
      dot,
      h('span', { class: 'tdy-body' },
        h('span', { class: 'tdy-kind' }, stepKind(s), locked ? icon('lock') : null),
        h('span', { class: 'tdy-title' }, s.title),
        desc ? h('span', { class: 'tdy-desc' }, desc) : null),
      h('span', { class: 'tdy-min' }, state === 'done' ? 'erledigt' : `ca. ${minutesText(s.minutes)}`));
    return h('li', {}, btn);
  });
  const total = roundHalf(sumMin(ctx.steps));
  return h('section', { class: 'panel tdy-plan', 'aria-label': 'Dein Plan für heute' },
    h('div', { class: 'tdy-plan-head' },
      h('h2', {}, 'Dein Plan für heute'),
      h('span', { class: 'muted num' }, `ca. ${nf(total)} Min · ${ctx.steps.length} ${ctx.steps.length === 1 ? 'Schritt' : 'Schritte'}`)),
    h('ol', { class: 'tdy-steps' }, items),
    ctx.allDone
      ? h('p', { class: 'muted tdy-small' }, 'Erledigte Schritte kannst du antippen, um sie noch einmal zu üben.')
      : null);
}

function pathCard(ctx) {
  const target = ctx.best >= MILESTONE_WPM && ctx.proj && num(ctx.proj.goal) > MILESTONE_WPM ? num(ctx.proj.goal) : MILESTONE_WPM;
  const line = safe(() => projectionLine(ctx.proj, ctx.phase), '');
  return h('section', { class: 'panel tdy-card', 'aria-label': `Dein Weg zu ${target} WPM` },
    h('h2', {}, `Dein Weg zu ${target} WPM`),
    h('div', { class: 'tdy-path-num' },
      h('b', { class: 'num' }, nf(ctx.cur)),
      h('span', { class: 'muted' }, `von ${target} WPM`, ctx.cur && ctx.phase === 'course' && !ctx.best ? ' (geschätzt)' : '')),
    goalBar(ctx.cur, target, `Tempo bis ${target} WPM`),
    line ? h('p', { class: 'muted' }, line) : null,
    h('p', { class: 'muted tdy-small' }, '100 WPM schaffen nur wenige. Tippwerk zeigt dir ehrlich, wo du stehst, statt etwas zu versprechen.'),
    h('div', { class: 'tdy-card-foot' },
      h('button', { type: 'button', class: 'btn', onclick: () => openTempo() }, 'Tempo und Prognose')));
}

function whyCard() {
  const list = safe(() => principleList(), []).slice(0, 3);
  const card = h('section', { class: 'panel tdy-card', 'aria-label': 'Warum so?' },
    h('h2', {}, 'Warum so?'));
  if (!list.length) {
    card.appendChild(h('p', { class: 'muted' }, 'Kurz und täglich üben, erst sicher werden, dann Neues: So ist dein Plan aufgebaut.'));
  } else {
    card.appendChild(h('ul', { class: 'tdy-why-list' }, list.map((p) => h('li', {},
      h('span', { class: 'tdy-why-head' }, h('b', {}, p.title), strengthBadge(p.strength)),
      h('span', { class: 'muted' }, firstSentence(p.text)),
      p.source ? h('span', { class: 'tdy-src' }, shortSource(p.source)) : null))));
  }
  card.appendChild(h('div', { class: 'tdy-card-foot' },
    h('button', { type: 'button', class: 'btn ghost', onclick: () => openTempo('tpo-principles') }, 'Alle Grundlagen und Quellen')));
  return card;
}

function errorView() {
  setView(h('section', { class: 'panel', role: 'alert' },
    h('h2', {}, 'Der Tagesplan konnte nicht erstellt werden'),
    h('p', { class: 'muted' }, 'Dein Fortschritt ist gespeichert. Im Kurs kannst du direkt weitermachen.'),
    h('div', { class: 'row', style: { marginTop: '14px' } },
      h('button', { type: 'button', class: 'btn primary', onclick: () => go('heute') }, 'Nochmal versuchen'),
      h('button', { type: 'button', class: 'btn', onclick: () => go('kurs') }, 'Zum Kurs'))));
}

export function renderToday() {
  setKeyHandler(null);
  let plan = ensurePlan();
  if (!plan || !Array.isArray(plan.steps) || !plan.steps.length) { errorView(); return; }
  if (plan === store.state.plan) {
    autoMark(plan);
    if (isObj(store.state.plan) && store.state.plan.date === plan.date) plan = store.state.plan;
  }
  const ctx = buildContext(plan);

  const top = topSection(ctx);
  const frag = document.createDocumentFragment();
  frag.append(
    top,
    stepsSection(ctx),
    h('div', { class: 'grid-auto tdy-cards' }, pathCard(ctx), whyCard()));
  setView(frag);

  // Enter startet den nächsten Schritt, solange kein Knopf oder Feld den Fokus hat.
  setKeyHandler((e) => {
    if (!top.isConnected || !ctx.next) return false;
    if (e.key !== 'Enter' || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
    if (onControl(e)) return false;
    launchSafe(ctx.next.id);
    return true;
  });
}
