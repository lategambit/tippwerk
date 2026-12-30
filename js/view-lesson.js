// Lektionsansicht (Kernstück): Info-Seite zur Grundstellung und der Tipp-Bildschirm
// für Lektionen und alle freien Übungen (Schwächen, Tempo, Zufallstext, eigener Text).
//
// Lebenszyklus: Jeder Bildschirm dieses Moduls ist ein "Screen" mit Aufräumliste.
// Er wird abgebaut, wenn wir ihn selbst verlassen (Zurück, Weiter, Nochmal) oder wenn
// irgendein anderer Code #view ersetzt (Navigation, Router). So bleiben keine
// Tasten-Handler, Intervalle, Engine-Timer, Animation-Frames oder Fokus-Listener hängen.
//
// Weitere runTyping-Optionen (alle optional, alte Aufrufe verhalten sich wie bisher):
//   guides 'full'|'fade'|'off'  Tastatur/Hände/Fingerhinweis immer, eingeklappt (bei Fehler kurz sichtbar) oder nie
//   pacerWpm                     Schrittmacher-Bahn "Ziel X WPM" über dem Text, startet mit dem ersten Anschlag
//   stopOnError                  überschreibt die Einstellung
//   primaryUnit 'wpm'|'apm'      Hauptzahl live und im Ergebnis
//   onDone(res)                  nach store.record; darf {message, chip} fürs Ergebnisfenster liefern
//   nextLabel                    Text des Weiter-Knopfs
//   unitIndex                    Zeichenvorrat (Einheit) der Übung; geht an store.record (Tempotests)

import { h, clear, view, setView, toast, starsEl, nf, pct, fmtClock, emit } from './ui.js';
import { setKeyHandler, focusSink, isFocused, onFocusChange } from './input.js';
import { go, setBusy } from './router.js';
import { keyFromEvent, TypingSession } from './engine.js';
import { FINGER_NAMES, detectPlatform, charInfo, modName, createKeyboard } from './keyboard.js';
import { createHands } from './hands.js';
import { sound } from './sound.js';
import { store } from './storage.js';
import { textForLesson } from './generator.js';
import { lessonById, nextLessonId, unitById } from './course.js';
import { starsFor } from './stats.js';
import { shouldFade } from './tempo.js';

const VISIBLE_LINES = 3;          // so viele Zeilen zeigt die Textbox
const LIVE_MS = 250;              // Takt der Live-Werte
const ENTER_GUARD_MS = 350;       // Enter direkt nach dem Ende ignorieren (kein versehentliches Weiter)
const GUIDE_FLASH_MS = 1500;      // so lange erscheinen ausgeblendete Hilfen nach einem Fehler
const GUIDE_MODES = ['full', 'fade', 'off'];
const PACE_NEAR = 0.9;            // ab 90 % des Schrittmacher-Tempos: "knapp verfehlt"
const MOD_KEY_RE = /^(Shift|Control|Alt|AltGraph|Meta|OS|CapsLock|Fn|FnLock)$/;
const ALL_FINGERS = ['lp', 'lr', 'lm', 'li', 'ri', 'rm', 'rr', 'rp', 'th'];
const MOD_FINGER = { shiftL: 'lp', shiftR: 'rp', altgr: 'th', optL: 'th', optR: 'th' };
const MOD_FINGER_TEXT = {
  shiftL: 'linker kleiner Finger', shiftR: 'rechter kleiner Finger',
  altgr: 'rechter Daumen', optL: 'linker Daumen', optR: 'rechter Daumen',
};

/* ------------------------------------------------------------------ */
/* Bildschirm-Lebenszyklus                                             */
/* ------------------------------------------------------------------ */

let active = null;
// "Tastatur zeigen" bleibt bei "Nochmal" erhalten (wird von again() gesetzt und sofort verbraucht).
let carryPinned = false;

// Vorherigen Bildschirm dieses Moduls vollständig abbauen (inkl. Tasten-Handler).
function takeOver() {
  const a = active;
  active = null;
  if (a) a.dispose(true);
}

function createScreen(root) {
  const cleanups = [];
  let alive = true;
  let keyFn = null;

  const scr = {
    get alive() { return alive; },
    add(fn) { if (alive) cleanups.push(fn); else { try { fn(); } catch (e) { console.error(e); } } },
    // Tastenlogik setzen bzw. ersetzen (Tippen -> Ergebnis-Overlay).
    keys(fn) { keyFn = fn || null; if (alive) setKeyHandler(fn ? handler : null); },
    // releaseKeys=false, wenn ein fremder Bildschirm übernommen hat: dessen Handler nicht löschen.
    dispose(releaseKeys) {
      if (!alive) return;
      alive = false;
      keyFn = null;
      if (active === scr) active = null;
      while (cleanups.length) {
        const fn = cleanups.pop();
        try { fn(); } catch (e) { console.error(e); }
      }
      if (releaseKeys) setKeyHandler(null);
    },
  };

  function handler(e) {
    if (!alive || !root.isConnected) {
      // Wird dieser Handler noch aufgerufen, ist er der aktive: er darf sich selbst abmelden.
      scr.dispose(false);
      setKeyHandler(null);
      return false;
    }
    if (!keyFn) return false;
    try { return keyFn(e) === true; } catch (err) { console.error(err); return false; }
  }

  // Ersetzt jemand #view (Navigation, Router), räumen wir sofort auf.
  const host = view();
  if (host && typeof MutationObserver === 'function') {
    const mo = new MutationObserver(() => { if (!root.isConnected) scr.dispose(false); });
    mo.observe(host, { childList: true });
    cleanups.push(() => mo.disconnect());
  }

  // Klick/Tipp irgendwo in die Übung (außer auf Bedienelemente) holt den Tastaturfokus zurück.
  const onClick = (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
    focusSink();
  };
  root.addEventListener('click', onClick);
  cleanups.push(() => root.removeEventListener('click', onClick));

  active = scr;
  return scr;
}

// Bildschirm verlassen und Ziel aufrufen; schlägt das fehl, landet man sicher im Kurs.
function leaveWith(scr, fn, fallback = () => go('kurs')) {
  scr.dispose(true);
  setBusy(false);
  try {
    if (typeof fn === 'function') fn(); else fallback();
  } catch (e) {
    console.error(e);
    try { fallback(); } catch (e2) { console.error(e2); }
  }
}

/* ------------------------------------------------------------------ */
/* Kleine Helfer                                                       */
/* ------------------------------------------------------------------ */

function isEscape(e) {
  // Magic Keyboard am iPad hat keine Esc-Taste: Cmd + Punkt gilt ebenfalls.
  return e.key === 'Escape' || e.key === 'Esc' || (e.metaKey && e.key === '.');
}

function isControlTarget(e) {
  const t = e.target;
  return !!(t && t.closest && t.closest('button, a[href]'));
}

// Tab liegt direkt neben Q; Enter drücken viele aus Gewohnheit. Beim Tippen dürfen beide weder
// den Fokus verschieben (Schleier, Rahmen verlassen) noch einen fokussierten Knopf auslösen.
function isTypingTrap(e) {
  return (e.key === 'Tab' || e.key === 'Enter') && !e.ctrlKey && !e.altKey && !e.metaKey;
}

function currentPlatform() {
  const p = store.prefs && store.prefs.platform;
  return p === 'mac' || p === 'win' ? p : detectPlatform();
}

// Ältere Magic Keyboards fürs iPad haben keine Esc-Taste: dort auch Cmd + Punkt nennen.
function escName(platform) {
  return platform === 'mac' ? 'Esc oder ⌘ + Punkt' : 'Esc';
}

// "F und J · Wörter", aber nicht "F und J · Neu: F und J".
function lessonDisplayTitle(lesson, title) {
  const t = String(title || (lesson && lesson.title) || '').trim();
  const u = unitTitleOf(lesson);
  if (!u) return t || 'Lektion';
  if (!t) return u;
  return t.includes(u) ? t : `${u} · ${t}`;
}

function normalizeText(t) {
  return String(t ?? '').replace(/[\r\n\t ]+/g, ' ').replace(/ {2,}/g, ' ').trim();
}

function setText(el, s) { if (el.textContent !== s) el.textContent = s; }

// Beschriftung wie auf der Tastenkappe: Kleinbuchstaben groß, Leertaste ausgeschrieben.
function keyLabel(ch) {
  if (ch === ' ') return 'Leertaste';
  const up = ch.toUpperCase();
  return up !== ch && [...up].length === 1 ? up : ch;
}

function chipLabel(ch) { return ch === ' ' ? 'Leertaste' : ch; }

function fingersFor(info) {
  if (!info) return [];
  return [info.finger, ...info.mods.map((m) => MOD_FINGER[m]).filter(Boolean)];
}

// "F – linker Zeigefinger" bzw. "A – rechte Umschalttaste (rechter kleiner Finger) + linker kleiner Finger"
function renderHint(el, ch, info, platform) {
  clear(el);
  if (ch == null) return;
  el.appendChild(h('b', { text: keyLabel(ch) }));
  if (!info) return;
  const parts = info.mods.map((m) => {
    const name = modName(m, platform);
    return MOD_FINGER_TEXT[m] ? `${name} (${MOD_FINGER_TEXT[m]})` : name;
  });
  parts.push(FINGER_NAMES[info.finger] || '');
  const txt = parts.filter(Boolean).join(' + ');
  if (txt) el.appendChild(document.createTextNode(` – ${txt}`));
}

function computeStars(res, target) {
  try {
    const s = starsFor(res, target);
    if (Number.isFinite(s)) return Math.max(0, Math.min(3, Math.round(s)));
  } catch (e) { console.error(e); }
  if (res.acc < 0.9) return 0;
  if (res.acc >= 0.97 && res.apm >= target * 1.25) return 3;
  if (res.acc >= 0.94 && res.apm >= target) return 2;
  return 1;
}

function goalText(stars, target) {
  if (stars >= 3) return 'Alle drei Sterne geholt. Stark!';
  if (stars === 2) return `Für 3 Sterne: 97 % und ${nf(Math.ceil(target * 1.25))} Anschläge/Min`;
  return `Für 2 Sterne: 94 % und ${nf(Math.round(target))} Anschläge/Min`;
}

function errorsText(n) {
  if (!n) return 'keine Fehler';
  return n === 1 ? '1 Fehler' : `${nf(n)} Fehler`;
}

function topMisses(perKey, max = 5) {
  const rate = (k) => k.misses / Math.max(1, k.hits + k.misses);
  return Object.entries(perKey || {})
    .filter(([, k]) => k && k.misses > 0)
    .sort((a, b) => (b[1].misses - a[1].misses) || (rate(b[1]) - rate(a[1])))
    .slice(0, max);
}

function historyBest(id) {
  let value = 0, had = false;
  for (const it of store.history || []) {
    if (it && it.id === id) { had = true; if ((it.apm || 0) > value) value = it.apm || 0; }
  }
  return { had, value };
}

function unitTitleOf(lesson) {
  try { return (lesson && unitById(lesson.unit)?.title) || ''; } catch { return ''; }
}

function unitKindOf(lesson) {
  try { return (lesson && unitById(lesson.unit)?.kind) || ''; } catch { return ''; }
}

function numBox(label, value, ...small) {
  return h('div', {},
    h('span', { class: 'label', text: label }),
    h('b', { text: value }),
    ...small.map((s) => h('span', { class: 'muted', style: { fontSize: '.8rem' }, text: s })));
}

function liveStat(label, value) {
  const b = h('b', { class: 'num', text: value });
  return [h('div', {}, h('span', { class: 'label', text: label }), b), b];
}

const isFn = (f) => typeof f === 'function';

// Hilfen-Modus: ausdrücklich gesetzt, sonst bei Lektionen nach Sicherheit der Tasten (tempo.js).
function guideMode(cfg, isLesson) {
  if (GUIDE_MODES.includes(cfg.guides)) return cfg.guides;
  if (!isLesson) return 'full';
  try { return shouldFade(store.state, String(cfg.lesson.chars || '')) ? 'fade' : 'full'; } catch (e) { console.error(e); return 'full'; }
}

function pacerOf(v) {
  const w = Number(v);
  return Number.isFinite(w) && w > 0 ? Math.max(5, Math.min(300, Math.round(w))) : 0;
}

// Antwort von onDone: {message?, chip?} – chip darf ein Text oder eine Liste von Texten sein.
function doneExtras(x) {
  const out = { message: '', chips: [] };
  if (!x || typeof x !== 'object') return out;
  if (x.message != null && String(x.message).trim()) out.message = String(x.message).trim();
  const list = Array.isArray(x.chip) ? x.chip : (x.chip != null ? [x.chip] : []);
  out.chips = list.map((c) => String(c ?? '').trim()).filter(Boolean).slice(0, 4);
  return out;
}

function paceVerdict(wpm, pace) {
  if (wpm >= pace) return 'Ziel erreicht';
  if (wpm >= pace * PACE_NEAR) return 'Knapp verfehlt';
  return 'Ziel noch nicht erreicht';
}

const ROLLOVER_TITLE = 'Anteil der Anschläge, bei denen du die nächste Taste schon drückst, bevor die vorige losgelassen ist. '
  + 'Geübte schnelle Schreiber überlappen meist häufiger. Das kommt mit der Übung von selbst, du musst es nicht erzwingen.';

/* ------------------------------------------------------------------ */
/* openLesson                                                          */
/* ------------------------------------------------------------------ */

// Notfall-Text, falls der Generator nichts liefert (darf nie hängen bleiben).
function fallbackText(lesson) {
  const allowed = new Set([...(lesson.chars || '')]);
  let pool = [...new Set([...(lesson.newKeys || lesson.chars || '')])].filter((c) => c !== ' ' && (!allowed.size || allowed.has(c)));
  if (!pool.length) pool = [...allowed].filter((c) => c !== ' ');
  if (!pool.length) pool = ['f', 'j'];
  const len = Math.max(30, Math.min(Number(lesson.length) || 60, 400));
  const out = [];
  let count = 0;
  while (count < len) {
    const g = 2 + Math.floor(Math.random() * 3);
    let w = '';
    for (let i = 0; i < g; i++) w += pool[Math.floor(Math.random() * pool.length)];
    out.push(w);
    count += g + 1;
  }
  return out.join(' ');
}

function lessonText(lesson) {
  let t = '';
  try { t = textForLesson(lesson); } catch (e) { console.error(e); }
  t = normalizeText(t);
  return t || fallbackText(lesson);
}

export function openLesson(id) {
  let lesson = null;
  try { lesson = lessonById(id); } catch (e) { console.error(e); }
  if (!lesson) {
    takeOver();
    toast('Diese Lektion gibt es nicht.');
    go('kurs');
    return;
  }
  let unit = null;
  try { unit = unitById(lesson.unit) || null; } catch (e) { console.error(e); }

  if (lesson.kind === 'info') { renderInfo(lesson, unit); return; }

  let nextId = null;
  try { nextId = nextLessonId(lesson.id) || null; } catch (e) { console.error(e); }
  const make = () => lessonText(lesson);

  runTyping({
    title: lesson.title || 'Lektion',
    subtitle: unit ? `Einheit ${unit.index}: ${unit.title}` : '',
    text: make(),
    note: lesson.kind === 'intro' && unit && unit.intro ? unit.intro : undefined,
    lesson,
    kind: 'lesson',
    chars: lesson.chars,
    target: lesson.target,
    regenerate: make,
    onNext: nextId ? () => openLesson(nextId) : undefined,
    onBack: () => go('kurs'),
  });
}

/* ------------------------------------------------------------------ */
/* Info-Seite (Grundstellung)                                          */
/* ------------------------------------------------------------------ */

function renderInfo(lesson, unit) {
  takeOver();
  const settings = store.state.settings || {};
  const platform = currentPlatform();
  let nextId = null;
  try { nextId = nextLessonId(lesson.id) || null; } catch (e) { console.error(e); }

  const col = { display: 'flex', flexDirection: 'column', gap: '8px' };
  const section = (title, ...items) => h('div', { style: col },
    h('h2', { text: title }),
    h('ul', { style: { margin: '0', paddingLeft: '1.2em', display: 'flex', flexDirection: 'column', gap: '6px' } },
      items.map((it) => h('li', {}, it))));
  const caps = (s) => h('span', { class: 'unit-keys', style: { display: 'inline-flex', verticalAlign: 'middle', marginLeft: '4px' } },
    [...s].map((c) => h('span', { class: 'cap', text: c })));

  const backBtn = h('button', { class: 'btn ghost small', type: 'button', title: `Zurück (${escName(platform)})`, onclick: () => leave() }, 'Zurück');
  const startBtn = h('button', { class: 'btn primary', type: 'button', onclick: () => complete() }, nextId ? 'Los geht\'s' : 'Verstanden');

  const top = h('div', { class: 'lesson-top' },
    backBtn,
    h('div', { style: { minWidth: '0' } },
      h('h1', { text: lesson.title || 'Grundstellung' }),
      h('p', { class: 'muted', text: unit && unit.title && unit.title !== lesson.title ? unit.title : 'Bevor du losschreibst' })),
    h('p', { class: 'muted', style: { marginLeft: 'auto' } }, 'Weiter mit der ', h('b', { text: 'Leertaste' })));

  const intro = h('p', { class: 'muted', style: { maxWidth: '70ch' } },
    'Bevor du die ersten Tasten lernst, richtest du deinen Platz ein und legst die Finger richtig auf. Das dauert nur eine Minute und macht alles Weitere leichter.');

  const panel = h('div', { class: 'panel' },
    h('div', { class: 'grid-auto', style: { gap: '22px' } },
      section('Gut sitzen',
        'Sitz aufrecht, beide Füße stehen flach auf dem Boden.',
        'Schultern locker, die Unterarme sind etwa waagerecht.',
        'Die Handgelenke schweben leicht und knicken nicht ab.',
        'Der Bildschirm steht etwa eine Armlänge vor dir.'),
      section('Die Grundstellung',
        h('span', {}, 'Linke Hand:', caps('ASDF')),
        h('span', {}, 'Rechte Hand:', caps('JKLÖ')),
        'Auf F und J spürst du kleine Erhebungen. Daran findest du die Grundstellung, ohne hinzusehen.',
        'Beide Daumen liegen locker über der Leertaste.',
        'Nach jedem Anschlag kehrt der Finger in die Grundstellung zurück.'),
      section('Auf den Bildschirm schauen',
        'Schau beim Schreiben auf den Text, nicht auf die Tasten.',
        'Die Tastatur und die Hände unten zeigen dir, welcher Finger dran ist.',
        'Vertippt? Kein Problem. Such die richtige Taste mit dem Finger, nicht mit den Augen.'),
      section('Genauigkeit vor Tempo',
        'Schreib lieber langsam und sauber. Das Tempo kommt mit der Übung von allein.',
        'Ab 90 % Genauigkeit bekommst du den ersten Stern.',
        'Lieber jeden Tag ein paar Minuten als selten sehr lange.')));

  const desk = h('div', { class: 'desk' },
    h('p', { class: 'finger-hint' }, 'Jede Farbe gehört zu einem Finger. Die Striche auf ', h('b', { text: 'F' }), ' und ', h('b', { text: 'J' }), ' sind die Tastmarken.'));
  const kb = createKeyboard(desk, { platform, colored: settings.colored !== false });
  kb.dimExcept('asdfjklö ');
  if (settings.hands !== false) createHands(desk).show(ALL_FINGERS);

  const startBar = h('div', { class: 'note', style: { alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' } },
    h('p', {}, 'Leg deine Finger auf die Grundstellung und drück dann die ', h('b', { text: 'Leertaste' }), '.'),
    startBtn);

  const root = h('section', { class: 'lesson', 'aria-label': lesson.title || 'Grundstellung' }, top, intro, panel, desk, startBar);
  setView(root);
  setBusy(true);
  const scr = createScreen(root);
  focusSink();

  let completed = false;
  function complete() {
    if (completed || !scr.alive) return;
    completed = true;
    try {
      store.sync();
      const lessons = store.state.lessons || (store.state.lessons = {});
      const prev = lessons[lesson.id];
      lessons[lesson.id] = { stars: 3, apm: 0, acc: 1, plays: ((prev && prev.plays) || 0) + 1 };
      store.touch();
      store.save();
    } catch (e) { console.error(e); }
    emit('progress');
    sound.done();
    toast('Grundstellung abgeschlossen.');
    leaveWith(scr, nextId ? () => openLesson(nextId) : null);
  }
  function leave() { leaveWith(scr, () => go('kurs')); }

  scr.keys((e) => {
    if (isEscape(e)) { leave(); return true; }
    if (e.key === ' ' || e.key === 'Enter') {
      if (isControlTarget(e)) return false;   // fokussierter Knopf: normale Aktivierung
      if (!e.repeat) complete();
      return true;
    }
    return false;
  });
}

/* ------------------------------------------------------------------ */
/* Leerer Text (Schutz gegen einen hängenden Bildschirm)               */
/* ------------------------------------------------------------------ */

function renderNoText(cfg) {
  const backBtn = h('button', { class: 'btn ghost small', type: 'button', onclick: () => leave() }, 'Zurück');
  const root = h('section', { class: 'lesson' },
    h('div', { class: 'lesson-top' }, backBtn, h('h1', { text: cfg.title || 'Übung' })),
    h('div', { class: 'panel' }, h('p', { text: 'Für diese Übung gibt es gerade keinen Text. Geh zurück und versuch es noch einmal.' })));
  setView(root);
  setBusy(true);
  const scr = createScreen(root);
  function leave() { leaveWith(scr, cfg.onBack); }
  scr.keys((e) => {
    if (isEscape(e)) { leave(); return true; }
    return false;
  });
}

/* ------------------------------------------------------------------ */
/* runTyping                                                           */
/* ------------------------------------------------------------------ */

export function runTyping(cfg = {}) {
  const startPinned = carryPinned;
  carryPinned = false;
  takeOver();
  cfg = cfg || {};
  const text = normalizeText(cfg.text);
  if (!text) { renderNoText(cfg); return; }

  const settings = store.state.settings || {};
  const stopOnError = typeof cfg.stopOnError === 'boolean' ? cfg.stopOnError : settings.stopOnError !== false;
  const platform = currentPlatform();
  const timeLimit = Math.max(0, Number(cfg.timeLimit) || 0);
  const isLesson = cfg.kind === 'lesson' && !!cfg.lesson;
  const target = Number(cfg.target ?? (cfg.lesson && cfg.lesson.target)) || 0;
  const displayTitle = isLesson ? lessonDisplayTitle(cfg.lesson, cfg.title) : (cfg.title || 'Übung');
  const escText = escName(platform);
  const wpmMain = cfg.primaryUnit === 'wpm';
  const guides = guideMode(cfg, isLesson);
  const pace = pacerOf(cfg.pacerWpm);
  const nextLabel = String(cfg.nextLabel || '').trim() || 'Weiter';

  /* ---------- Aufbau ---------- */

  const backBtn = h('button', { class: 'btn ghost small', type: 'button', title: `Zurück (${escText})`, onclick: () => leave() }, 'Zurück');
  // Hauptzahl: Anschläge/Min (Kurs) oder WPM (Tempo-Phase, Tagesplan) mit Anschlägen als Zusatzzeile.
  const [apmBox, apmEl] = liveStat(wpmMain ? 'WPM' : 'Anschläge/Min', '0');
  const apmSub = wpmMain
    ? h('span', { class: 'muted num vl-live-sub', style: { fontSize: '.75rem', fontWeight: '600', whiteSpace: 'nowrap' }, text: '0 Anschläge/Min' })
    : null;
  if (apmSub) apmBox.appendChild(apmSub);
  const [accBox, accEl] = liveStat('Genauigkeit', pct(1));
  const [timeBox, timeEl] = liveStat(timeLimit ? 'Restzeit' : 'Zeit', fmtClock(timeLimit));
  const top = h('div', { class: 'lesson-top' },
    backBtn,
    h('div', { style: { minWidth: '0' } },
      h('h1', { text: cfg.title || 'Übung' }),
      cfg.subtitle ? h('p', { class: 'muted', text: cfg.subtitle }) : null),
    h('div', { class: 'live' }, apmBox, accBox, timeBox));

  const bar = h('i');
  const progress = h('div', { class: 'progress', 'aria-hidden': 'true' }, bar);

  let note = null;
  if (cfg.note) {
    let newKeys = isLesson && cfg.lesson.kind === 'intro' ? [...new Set([...(cfg.lesson.newKeys || '')])].filter((c) => c !== ' ') : [];
    // Großschreibung: statt 27 Großbuchstaben die eigentlich neue Taste zeigen (wie auf der Kursseite).
    if (newKeys.length && unitKindOf(cfg.lesson) === 'shift') newKeys = ['⇧'];
    // Wenige Tasten stehen links neben dem Text; viele (Satz- und Sonderzeichen) brechen darüber um,
    // sonst wird der Erklärtext zusammengedrückt und die Seite auf schmalen Geräten zu breit.
    const stacked = newKeys.length > 4;
    note = h('div', { class: 'note', style: stacked ? { flexDirection: 'column', gap: '10px' } : null },
      newKeys.length
        ? h('div', { class: 'unit-keys', style: stacked ? { minWidth: '0', maxWidth: '100%' } : { flexShrink: '0' } },
          newKeys.map((c) => h('span', { class: 'cap', text: keyLabel(c) })))
        : null,
      h('p', { text: cfg.note }));
  }

  // Text: ein span.ch je Zeichen, danach werden nur noch geänderte Spans angefasst.
  const chars = [...text];
  const n = chars.length;
  const inner = h('div', { class: 'inner' });
  const spans = new Array(n);
  const cls = new Array(n);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.className = cls[i] = chars[i] === ' ' ? 'ch sp' : 'ch';
    s.textContent = chars[i];
    spans[i] = s;
    frag.appendChild(s);
  }
  inner.appendChild(frag);
  // Sichtfenster schneidet exakt an Zeilengrenzen ab (Höhe wird gemessen, siehe measureLine).
  const frame = h('div', { style: { overflow: 'hidden' } }, inner);
  const veil = h('div', { class: 'focus-veil', style: { textAlign: 'center', padding: '0 16px' } }, 'Hier klicken oder tippen, dann losschreiben');
  const textbox = h('div', { class: 'textbox', role: 'group', 'aria-label': 'Übungstext' }, frame, veil);

  // Schrittmacher: zwei Bahnen direkt über dem Text ("Du" und "Ziel X WPM").
  let track = null, youRunner = null, paceRunner = null;
  if (pace) {
    // Position wird per rAF gesetzt; die Übergangsanimation aus app.css würde nur nachziehen.
    const runnerStyle = { transition: 'none' };
    youRunner = h('div', { class: 'runner vl-runner', style: runnerStyle, text: 'Du' });
    paceRunner = h('div', { class: 'runner vl-runner', style: runnerStyle, text: `Ziel ${nf(pace)} WPM` });
    track = h('div', { class: 'track vl-track' },
      h('div', { class: 'lane vl-lane', role: 'img', 'aria-label': 'Deine Position im Text' }, youRunner),
      h('div', { class: 'lane ghost vl-lane', role: 'img', 'aria-label': `Schrittmacher mit ${nf(pace)} WPM` }, paceRunner));
  }

  // Hilfen: 'full' wie bisher, 'fade' eingeklappt mit Knopf (bei Fehler kurz sichtbar), 'off' gar nicht.
  let hint = null, desk = null, kb = null, hands = null;
  if (guides !== 'off') {
    hint = h('div', { class: 'finger-hint' });
    desk = h('div', { class: 'desk', id: 'vl-desk' }, hint);
    kb = createKeyboard(desk, { platform, colored: settings.colored !== false });
    if (cfg.chars) kb.dimExcept(String(cfg.chars));
    hands = settings.hands !== false ? createHands(desk) : null;
    if (guides === 'fade' && !startPinned) desk.style.display = 'none';
  }
  let guideBar = null, guideBtn = null, guideNote = null;
  if (guides === 'fade') {
    guideBtn = h('button', {
      class: 'btn ghost small vl-guide-btn', type: 'button', 'aria-controls': 'vl-desk', 'aria-expanded': 'false',
      onclick: () => togglePinned(),
    }, 'Tastatur zeigen');
    guideNote = h('span', { class: 'muted vl-guide-note', text: 'Bei einem Fehler erscheint sie kurz.' });
    // Liegt unter dem Text: Ein- und Ausklappen verschiebt den Text nicht.
    guideBar = h('div', {
      class: 'vl-guidebar',
      style: { display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '4px 10px', fontSize: '.85rem' },
    }, guideBtn, guideNote);
  }

  const root = h('section', { class: 'lesson', 'aria-label': cfg.title || 'Übung' }, top, progress, note, track, textbox, guideBar, desk);
  setView(root);
  setBusy(true);
  const scr = createScreen(root);

  /* ---------- Sitzung ---------- */

  let finalRes = null;
  let finalized = false;
  let inInput = false;
  const session = new TypingSession(text, {
    stopOnError,
    timeLimit,
    onFinish: (res) => {
      if (!scr.alive) return;
      finalRes = res;
      if (!inInput) finalize();   // Zeitlimit (Engine-Timer); sonst erledigt der Tasten-Handler das
    },
  });
  scr.add(() => session.abort());

  /* ---------- Darstellung ---------- */

  let prevPos = 0;
  function paint(i) {
    if (i < 0 || i >= n) return;
    const st = session.state[i];
    let c = chars[i] === ' ' ? 'ch sp' : 'ch';
    if (st === 1) c += ' ok';
    else if (st === 2) c += ' fixed';
    else if (st === 3) c += ' err';
    if (i === session.pos && !session.finished) c += ' cur';
    if (cls[i] !== c) { cls[i] = c; spans[i].className = c; }
  }

  let barFrac = -1;
  function setBar(f) {
    const v = Math.max(0, Math.min(1, f || 0));
    if (Math.abs(v - barFrac) < 0.001) return;
    barFrac = v;
    bar.style.width = `${(v * 100).toFixed(1)}%`;
  }

  /* ---------- Hilfen (Tastatur, Hände, Fingerhinweis) ---------- */

  let pinned = guides === 'fade' && startPinned;   // "Tastatur zeigen" gedrückt
  let flashing = false;                             // nach einem Fehler kurz sichtbar
  let flashCh = null;                               // Taste, die der Fehler-Hinweis zeigt (bis zum nächsten Anschlag)
  let flashTimer = 0;
  scr.add(() => { clearTimeout(flashTimer); flashTimer = 0; });

  const deskShown = () => guides === 'full' || (guides === 'fade' && (pinned || flashing));

  let guideFor = null;    // Zeichen, für das Tastatur/Hände/Hinweis gerade stehen
  let guideDirty = true;  // eingeklappt wird nichts aktualisiert; beim Aufklappen nachziehen
  function updateGuide() {
    if (!kb) return;
    if (!deskShown()) { guideDirty = true; return; }
    const ch = session.finished ? null : (flashCh ?? session.current);
    if (!guideDirty && ch === guideFor) return;
    guideDirty = false;
    guideFor = ch;
    if (ch == null) {
      kb.clear();
      if (hands) hands.show([]);
      clear(hint);
      return;
    }
    const info = kb.highlight(ch);
    if (hands) hands.show(fingersFor(info));
    renderHint(hint, ch, info, platform);
  }

  function applyDesk() {
    if (guides !== 'fade' || !desk) return;
    const show = pinned || flashing;
    desk.style.display = show ? '' : 'none';
    setText(guideBtn, pinned ? 'Tastatur ausblenden' : 'Tastatur zeigen');
    guideBtn.setAttribute('aria-expanded', show ? 'true' : 'false');
    guideNote.style.display = pinned ? 'none' : '';
    if (show) updateGuide();
  }

  // Fehler bei eingeklappten Hilfen: Tastatur, Hände und Hinweis für die richtige Taste kurz zeigen.
  function flashGuides(ch) {
    if (guides !== 'fade' || pinned || finalized || !scr.alive) return;
    flashCh = ch == null ? null : ch;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(endFlash, GUIDE_FLASH_MS);
    if (!flashing) {
      flashing = true;
      desk.classList.remove('vl-flash');
      void desk.offsetWidth;          // Einblend-Animation neu starten
      desk.classList.add('vl-flash');
      applyDesk();
    } else {
      updateGuide();
    }
  }

  function endFlash() {
    flashTimer = 0;
    if (!scr.alive || !flashing) return;
    flashing = false;
    flashCh = null;
    if (desk) desk.classList.remove('vl-flash');
    applyDesk();
  }

  function togglePinned() {
    if (!scr.alive || guides !== 'fade') return;
    pinned = !pinned;
    clearTimeout(flashTimer);
    flashTimer = 0;
    flashing = false;
    flashCh = null;
    if (desk) desk.classList.remove('vl-flash');
    applyDesk();
    focusSink();                      // Tastendrücke wieder an die Übung (nötig fürs iPad)
    showVeil(!isFocused());
  }

  // Nur den Bereich zwischen alter und neuer Cursorposition neu einfärben.
  function sync() {
    const p = session.pos;
    const lo = Math.min(prevPos, p);
    const hi = Math.min(Math.max(prevPos, p), n - 1);
    for (let i = lo; i <= hi; i++) paint(i);
    prevPos = p;
    if (!timeLimit) setBar(p / n);
    updateGuide();
    scheduleScroll();
  }

  function markMiss() {
    const s = spans[session.pos];
    if (!s) return;
    s.classList.remove('miss');
    void s.offsetWidth;            // Animation neu starten, auch beim zweiten Fehler in Folge
    s.classList.add('miss');
    cls[session.pos] = s.className;
  }

  /* ---------- Zeilenweises Scrollen ---------- */

  let lh = 0;
  let topLine = 0;
  let raf = 0;

  function measureLine() {
    const cs = getComputedStyle(inner);
    const fs = parseFloat(cs.fontSize) || 16;
    let v = parseFloat(cs.lineHeight);
    if (!Number.isFinite(v) || v <= 0) v = fs * 1.75;   // "normal"
    else if (v < 4) v *= fs;                            // einheitenlos gemeldet
    lh = v;
    frame.style.maxHeight = `${Math.ceil(lh * VISIBLE_LINES)}px`;
  }

  function applyScroll() {
    raf = 0;
    if (!scr.alive || !lh) return;
    const s = spans[Math.min(session.pos, n - 1)];
    const line = Math.max(0, Math.floor((s.offsetTop + s.offsetHeight / 2) / lh));
    const want = Math.max(0, line - 1);   // aktuelle Zeile = erste oder zweite sichtbare
    if (want === topLine) return;
    topLine = want;
    inner.style.transform = want ? `translateY(${(-want * lh).toFixed(2)}px)` : '';
  }

  function scheduleScroll() {
    if (!raf && scr.alive) raf = requestAnimationFrame(applyScroll);
  }
  scr.add(() => { if (raf) cancelAnimationFrame(raf); raf = 0; });

  function relayout() {
    if (!scr.alive) return;
    measureLine();
    topLine = -1;          // Transform auf jeden Fall neu setzen (Zeilenhöhe kann sich geändert haben)
    scheduleScroll();
  }

  measureLine();
  if (typeof ResizeObserver === 'function') {
    // .inner beobachten: ändert sich nicht durch unser eigenes max-height am Rahmen (keine Schleife).
    const ro = new ResizeObserver(() => relayout());
    ro.observe(inner);
    scr.add(() => ro.disconnect());
  } else {
    window.addEventListener('resize', relayout);
    scr.add(() => window.removeEventListener('resize', relayout));
  }
  try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout, () => {}); } catch { /* egal */ }

  /* ---------- Fokus-Schleier ---------- */

  let veilShown = true;
  function showVeil(v) {
    const want = !!v && !finalized;
    if (want === veilShown) return;
    veilShown = want;
    veil.style.display = want ? '' : 'none';
  }

  // Ohne Zeitlimit ruht die Uhr, solange der Fokus weg ist (App- oder Tab-Wechsel, Pause):
  // Beim nächsten Anschlag rücken Start und letzter Anschlag um die Pause nach (wie im Sprint).
  // Mit Zeitlimit läuft die Zeit bewusst weiter, wie bei einem echten Test.
  let pausedAt = 0;
  function pauseClock() {
    if (timeLimit || pausedAt || finalized || session.finished || !session.startedAt) return;
    pausedAt = performance.now();
  }
  function resumeClock() {
    if (!pausedAt) return;
    const d = performance.now() - pausedAt;
    pausedAt = 0;
    if (d > 0 && session.startedAt) {
      session.startedAt += d;
      if (session.lastAt) session.lastAt += d;
    }
  }
  scr.add(onFocusChange((f) => { if (!f) pauseClock(); showVeil(!f); }));
  const onVisibility = () => { if (document.hidden) pauseClock(); };
  document.addEventListener('visibilitychange', onVisibility);
  scr.add(() => document.removeEventListener('visibilitychange', onVisibility));
  // Klick/Tipp auf Textbox oder Schleier: Fokus holen (nötig fürs iPad), Schleier sofort weg.
  textbox.addEventListener('click', () => { focusSink(); showVeil(!isFocused()); });

  /* ---------- Schrittmacher ---------- */

  // Mit Zeitlimit reicht die Bahn etwas weiter als der Schrittmacher kommt (Platz zum Überholen),
  // ohne Zeitlimit entspricht sie dem ganzen Text.
  const paceCps = pace ? (pace * 5) / 60 : 0;
  const paceSpan = pace ? (timeLimit ? Math.max(1, Math.min(n, Math.ceil(paceCps * timeLimit * 1.2))) : n) : 1;
  let paceRaf = 0;
  let lastYou = -1;
  let lastPace = -1;

  // Läufer links bündig bei 0, rechts bündig bei 1 (3 px Abstand zum Rand), ohne Messen.
  function placeRunner(el, frac, last) {
    const q = Math.round(Math.max(0, Math.min(1, frac || 0)) * 1000) / 1000;
    if (q === last) return last;
    el.style.left = `calc(${(q * 100).toFixed(1)}% + ${(3 - 6 * q).toFixed(2)}px)`;
    el.style.transform = q ? `translateX(${(-q * 100).toFixed(1)}%)` : '';
    return q;
  }

  // Gemessene Zeit; während einer Pause eingefroren (die Uhr ruht dann ebenfalls).
  function clockSec() {
    if (!session.startedAt) return 0;
    if (pausedAt) return Math.max(0, (pausedAt - session.startedAt) / 1000);
    return session.elapsed;
  }

  function renderPacer() {
    if (!pace) return;
    lastYou = placeRunner(youRunner, session.pos / paceSpan, lastYou);
    lastPace = placeRunner(paceRunner, (paceCps * clockSec()) / paceSpan, lastPace);
  }

  function pacerFrame() {
    paceRaf = 0;
    if (!scr.alive || finalized || pausedAt || !session.startedAt) return;
    renderPacer();
    paceRaf = requestAnimationFrame(pacerFrame);
  }
  // Startet mit dem ersten Anschlag; nach einer Pause mit dem nächsten.
  function startPacer() {
    if (pace && !paceRaf && scr.alive && !finalized && session.startedAt && !pausedAt) paceRaf = requestAnimationFrame(pacerFrame);
  }
  function stopPacer() { if (paceRaf) cancelAnimationFrame(paceRaf); paceRaf = 0; }
  scr.add(stopPacer);

  /* ---------- Loslassen der Tasten (Überlappung) ---------- */

  // Die Engine ordnet das Loslassen über e.code dem Anschlag zu. Umschalt-, Wahl-, AltGr- und
  // Cmd-Tasten werden nicht gemeldet: Ihr Loslassen ist nicht "die vorige Taste losgelassen".
  function onKeyUp(e) {
    if (!scr.alive || finalized || !session.startedAt || !isFn(session.noteKeyUp)) return;
    if (!e || MOD_KEY_RE.test(String(e.key || ''))) return;
    const t = e.target;
    if (t && t.id !== 'keysink' && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const code = typeof e.code === 'string' && e.code ? e.code : undefined;
    try { session.noteKeyUp(performance.now(), code); } catch (err) { console.error(err); }
  }
  const removeKeyUp = () => window.removeEventListener('keyup', onKeyUp, true);
  scr.add(removeKeyUp);

  /* ---------- Live-Werte ---------- */

  function showSpeed(apm, wpm) {
    if (wpmMain) {
      setText(apmEl, nf(wpm ?? Math.round((apm || 0) / 5)));
      setText(apmSub, `${nf(apm)} Anschläge/Min`);
    } else {
      setText(apmEl, nf(apm));
    }
  }

  function tick() {
    if (!scr.alive || finalized || !session.startedAt || pausedAt) return;
    // Zeitlimit vorbei, Engine-Timer verspätet (z. B. nach dem Zurückkommen auf dem iPad).
    if (session.expired) { session.finish(); return; }
    const l = session.live();
    showSpeed(l.apm);
    setText(accEl, pct(l.acc));
    if (timeLimit) {
      setText(timeEl, fmtClock(Math.ceil(Math.max(0, timeLimit - l.sec))));
      setBar(l.sec / timeLimit);
    } else {
      setText(timeEl, fmtClock(Math.floor(l.sec)));
    }
  }
  const iv = setInterval(tick, LIVE_MS);
  scr.add(() => clearInterval(iv));

  /* ---------- Eingabe ---------- */

  function onTypingKey(e) {
    if (isEscape(e)) { leave(); return true; }
    if (isTypingTrap(e)) return true;
    const k = keyFromEvent(e);
    if (!k) return false;
    if (veilShown) showVeil(false);      // Tasten kommen an, also haben wir den Fokus
    if (session.finished) return true;
    if (k.type === 'char' && e.repeat) return true;               // gehaltene Taste nicht wiederholen
    if (k.type === 'back' && (stopOnError || session.pos === 0)) return true;   // ohne Wirkung, Uhr nicht starten
    // Zeit ist schon um, nur der Timer kam zu spät: diese Taste zählt nicht mehr.
    if (session.expired) { session.finish(); return true; }
    resumeClock();
    flashCh = null;                      // Fehler-Hinweis gilt nur bis zum nächsten Anschlag

    let r = null;
    inInput = true;
    try { r = session.input(k); } catch (err) { console.error(err); } finally { inInput = false; }

    if (r && r.kind === 'ok') sound.key();
    sync();
    if (r && r.kind === 'miss') {
      sound.error();
      if (!session.finished) flashGuides(r.expected);
      if (kb) kb.flashError(charInfo(r.got, platform) ? r.got : r.expected);
      if (stopOnError && !session.finished) markMiss();
    }
    if (finalRes) finalize();
    else startPacer();
    return true;
  }

  /* ---------- Ende und Ergebnis ---------- */

  function finalize() {
    if (finalized || !scr.alive) return;
    const res = finalRes || session.results();
    showVeil(false);
    finalized = true;
    clearInterval(iv);
    stopPacer();
    removeKeyUp();
    clearTimeout(flashTimer);
    flashTimer = 0;
    sync();
    renderPacer();
    showSpeed(res.apm, res.wpm);
    setText(accEl, pct(res.acc));
    setText(timeEl, timeLimit ? fmtClock(Math.ceil(Math.max(0, timeLimit - session.elapsed))) : fmtClock(res.sec));
    setBar(timeLimit ? 1 : session.pos / n);

    let stars;
    let best = { had: false, value: 0, wpm: false };
    if (isLesson) {
      const prev = store.state.lessons && store.state.lessons[cfg.lesson.id];
      best = { had: !!prev && (prev.plays || 0) > 0, value: (prev && prev.apm) || 0, wpm: false };
      stars = computeStars(res, target);
    } else if (cfg.kind === 'tempo') {
      best = { ...historyBest('tempo'), wpm: false };
    } else if (cfg.kind === 'tempotest') {
      // Vor store.record lesen: record aktualisiert tempo.best (in WPM).
      const tp = store.state.tempo || {};
      const prevBest = Number(tp.best) || 0;
      best = { had: prevBest > 0 || (Array.isArray(tp.tests) && tp.tests.length > 0), value: prevBest, wpm: true };
    }
    const newBest = best.had && (best.wpm ? res.wpm : res.apm) > best.value;

    try {
      // unitIndex: Zeichenvorrat (Einheit); Tempotests speichern ihn für die Prognose.
      const unitIndex = Number.isFinite(Number(cfg.unitIndex)) && cfg.unitIndex !== null && cfg.unitIndex !== ''
        ? Number(cfg.unitIndex) : (isLesson ? cfg.lesson.unitIndex : undefined);
      store.record(res, {
        lessonId: isLesson ? cfg.lesson.id : undefined,
        kind: cfg.kind || 'free',
        title: displayTitle,
        stars,
        unitIndex,
      });
    } catch (e) { console.error(e); }
    emit('progress');

    // Aufrufer (z. B. Tagesplan) darf nach dem Speichern reagieren und dem Ergebnis etwas mitgeben.
    let extras = doneExtras(null);
    let later = null;
    if (isFn(cfg.onDone)) {
      try {
        const x = cfg.onDone(res);
        if (x && isFn(x.then)) later = x; else extras = doneExtras(x);
      } catch (e) { console.error(e); }
    }
    if (!scr.alive || !root.isConnected) return;   // onDone hat den Bildschirm verlassen
    sound.done();
    showResult(res, stars, newBest, extras, later);
  }

  function showResult(res, stars, newBest, extras, later) {
    const canNext = typeof cfg.onNext === 'function' && (!isLesson || stars >= 1);
    const enterAction = canNext ? goNext : again;
    const heading = isLesson
      ? (stars >= 1 ? 'Lektion geschafft' : 'Noch nicht ganz')
      : (timeLimit && !res.complete ? 'Die Zeit ist um' : 'Fertig');
    const titleId = 'vl-result-title';
    const misses = topMisses(res.perKey);

    const buttons = h('div', { class: 'row' },
      canNext ? h('button', { class: 'btn primary', type: 'button', onclick: goNext }, nextLabel) : null,
      h('button', { class: canNext ? 'btn' : 'btn primary', type: 'button', onclick: again }, 'Nochmal'),
      h('button', { class: 'btn ghost', type: 'button', onclick: leave }, 'Zurück'));

    // Sterne und Abzeichen (Bestwert, Schrittmacher, Rückmeldung von onDone) in einer Zeile.
    const chipTexts = new Set();
    const chip = (t) => { chipTexts.add(t); return h('span', { class: 'chip', text: t }); };
    const badges = h('div', { class: 'row' },
      isLesson ? starsEl(stars, 3, true) : null,
      newBest ? chip('Neuer Bestwert') : null,
      pace ? chip(paceVerdict(res.wpm, pace)) : null);
    const showBadges = () => { badges.style.display = badges.childNodes.length ? '' : 'none'; };

    const tempoLines = [];
    if (pace) {
      tempoLines.push(h('p', { class: 'muted vl-pace-line', text: `Ziel ${nf(pace)} WPM, du: ${nf(res.wpm)} WPM` }));
      if (res.acc < 0.92) {
        tempoLines.push(h('p', { class: 'muted', text: 'Tipp: Lieber knapp unter dem Ziel und sauber als schneller mit vielen Fehlern.' }));
      }
    }
    if (wpmMain && Number.isFinite(res.rollover)) {
      tempoLines.push(h('p', { class: 'muted' },
        h('span', { class: 'vl-roll', title: ROLLOVER_TITLE, tabindex: '0', text: `Überlappung ${pct(res.rollover)}` })));
    }

    const result = h('div', { class: 'result', style: { margin: 'auto', alignSelf: 'start' } },
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
        h('h2', { id: titleId, text: heading }),
        h('p', { class: 'muted', text: displayTitle })),
      badges,
      h('div', { class: 'result-nums' },
        wpmMain
          ? numBox('Tempo', nf(res.wpm), 'WPM', `${nf(res.apm)} Anschläge/Min`)
          : numBox('Tempo', nf(res.apm), 'Anschläge/Min', `${nf(res.wpm)} WPM`),
        numBox('Genauigkeit', pct(res.acc), errorsText(res.errors)),
        numBox('Zeit', fmtClock(res.sec), `${nf(res.chars)} Zeichen`)),
      tempoLines.length ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, tempoLines) : null,
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
        h('span', { class: 'label', text: 'Fehlertasten' }),
        misses.length
          ? h('div', { class: 'chips' }, misses.map(([ch, k]) =>
            h('span', { class: 'chip bad', title: `${k.misses} Fehler bei ${chipLabel(ch)}` }, h('b', { text: chipLabel(ch) }), `${k.misses}×`)))
          : h('p', { class: 'muted', text: 'Keine Fehler. Sauber geschrieben!' })),
      isLesson && stars === 0
        ? h('div', { class: 'note' }, h('p', {},
          h('b', { text: 'Genauigkeit vor Tempo. ' }),
          'Für den ersten Stern brauchst du mindestens 90 % Genauigkeit. Schreib etwas langsamer und dafür sauber, dann klappt es.'))
        : null,
      isLesson && target ? h('p', { class: 'muted', text: goalText(stars, target) }) : null,
      buttons,
      h('p', { class: 'muted', style: { fontSize: '.85rem' }, text: `Enter: ${canNext ? nextLabel : 'Nochmal'} · ${escText}: Zurück` }));

    // Rückmeldung von onDone: Abzeichen in die Sternzeile, Nachricht über die Knöpfe.
    function addExtras(ex) {
      if (!ex) return;
      for (const t of ex.chips) if (!chipTexts.has(t)) badges.appendChild(chip(t));
      if (ex.message) result.insertBefore(h('div', { class: 'note vl-done-msg' }, h('p', { text: ex.message })), buttons);
      showBadges();
    }
    addExtras(extras);
    showBadges();
    if (later) {
      Promise.resolve(later).then((x) => { if (scr.alive && result.isConnected) addExtras(doneExtras(x)); }, (e) => console.error(e));
    }

    const overlay = h('div', {
      class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId,
      style: { overflowY: 'auto' },
    }, result);
    root.appendChild(overlay);

    const shownAt = performance.now();
    // Ersetzt den Tipp-Handler; wird beim Verlassen mit dem Bildschirm entfernt.
    scr.keys((e) => {
      if (isEscape(e)) { leave(); return true; }
      if (e.key === 'Enter') {
        if (isControlTarget(e)) return false;          // fokussierter Knopf: seine eigene Aktion
        if (e.repeat || performance.now() - shownAt < ENTER_GUARD_MS) return true;
        enterAction();
        return true;
      }
      if (e.key === ' ') return !isControlTarget(e);   // kein Seiten-Scrollen
      if (e.key === 'Backspace') return true;
      return false;
    });
  }

  /* ---------- Navigation ---------- */

  function leave() { leaveWith(scr, cfg.onBack); }
  function goNext() { leaveWith(scr, cfg.onNext, () => leaveWith(scr, cfg.onBack)); }
  function again() {
    let next = cfg.text;
    if (typeof cfg.regenerate === 'function') {
      try { const t = normalizeText(cfg.regenerate()); if (t) next = t; } catch (e) { console.error(e); }
    }
    carryPinned = guides === 'fade' && pinned;
    runTyping({ ...cfg, text: next });   // baut diesen Bildschirm über takeOver() vollständig ab
  }

  /* ---------- Start ---------- */

  paint(0);
  setBar(0);
  applyDesk();
  updateGuide();
  renderPacer();
  window.addEventListener('keyup', onKeyUp, true);
  scr.keys(onTypingKey);
  focusSink();
  showVeil(!isFocused());
}
