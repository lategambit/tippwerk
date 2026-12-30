// Tagesplan "Heute": baut aus dem Lernstand einen Plan für 10, 15, 20 oder 30 Minuten.
// Rein: ohne DOM und ohne Speicherzugriff (Daten kommen als Parameter), in Node testbar.
//
// Lerndesign:
//  - Verteiltes Üben: kurze tägliche Einheiten statt langer Blöcke.
//  - Meisterschaft vor Neuem: Der Plan bleibt in einer Einheit, bis ihr Test mindestens
//    2 Sterne hat. Höchstens eine neue Einheit pro Tag (settings.limitNew).
//  - Wiederholung mit Abstand: Aufwärmen mit früher gelernten Tasten, schwächere öfter.
//  - Gezielte Schwächen (Tasten, in der Tempo-Phase Buchstabenfolgen).
//  - Tempo knapp über dem Wohlfühltempo (Schrittmacher) und bewusst saubere Blöcke.
//  - Messen: täglicher 1-Minuten-Test ab Einheit u04.
//
// Schritte beschreiben nur, was zu tun ist; die Texte entstehen erst beim Start
// (stepText/stepSetup unten helfen der Ansicht dabei).

import { LESSONS, UNITS, lessonById, charsUpToUnit } from './course.js';
import { weakestKeys } from './stats.js';
import { textForLesson, weaknessDrill } from './generator.js';
import {
  LEVELS, nextLevel, currentWpm, slowBigrams, bigramDrill, practiceText, wordDrill, reviewText,
} from './tempo.js';

export const PLAN_MINUTES = [10, 15, 20, 30];

// Nur für Tests: zählt Fehler beim Bauen (der Plan fällt dann auf einen sicheren Schritt zurück).
export const _debug = { errors: 0, lastError: null };

const LAST_COURSE_UNIT = 21;   // courseDone: u01 bis u21
const TEMPO_UNIT = 21;         // Zeichen der Tempo-Phase: alles bis u21
const TEST_FROM_UNIT = 4;      // täglicher 1-Minuten-Test ab u04
const MIN_APM = 40;            // Untergrenze der Tempo-Schätzung für Lektionsdauern (ab etwa u06)
const MIN_APM_LOW = 20;        // ... in den ersten Einheiten (echte Anfänger: oft 15 bis 30 Anschläge/Min)
// Untergrenze je Lektionsart als Anteil am Einheitenziel: Neue Tasten laufen am Anfang deutlich
// langsamer als das Ziel (Tag 1: Einführung oft 15 bis 30 Anschläge/Min). Nur für die
// Zeitschätzung ohne passende Messwerte; wer schneller ist, bekommt die Schätzung aus dem Verlauf.
const FLOOR_SHARE = { intro: 0.5, drill: 0.6, combo: 0.7 };
const FLOOR_SHARE_DEFAULT = 0.8;
const BLOCK_MAX = 4.5;         // längster Block in der Tempo-Phase (Minuten)
const INFO_MIN = 2;            // Info-Lektion (lesen, Grundstellung einnehmen)
const TEST_MIN = 1.5;          // 60 s Test plus Ergebnis
const OVERHEAD = 0.5;          // Start und Ergebnisfenster je Schritt

// ---------------------------------------------------------------------------
// Helfer

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const r05 = (x) => Math.max(0.5, Math.round(x * 2) / 2);   // auf halbe Minuten
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function dayString(d) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Gleiche Zuordnung wie storage.js (normGoal): 10/15/20/30, alte 5 -> 10, Unsinn -> 15.
function normMinutes(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 15;
  if (n <= 12) return 10;
  if (n <= 17) return 15;
  if (n <= 25) return 20;
  return 30;
}

function lessonsOf(state) {
  return isObj(state) && isObj(state.lessons) ? state.lessons : {};
}
function starsOf(state, id) {
  const p = lessonsOf(state)[id];
  return isObj(p) ? Math.max(0, num(p.stars)) : 0;
}
function playsOf(state, id) {
  const p = lessonsOf(state)[id];
  return isObj(p) ? Math.max(0, num(p.plays)) : 0;
}

const UNIT_LESSONS = new Map();
for (const l of LESSONS) {
  if (!UNIT_LESSONS.has(l.unitIndex)) UNIT_LESSONS.set(l.unitIndex, []);
  UNIT_LESSONS.get(l.unitIndex).push(l);
}
const lessonsOfUnit = (i) => UNIT_LESSONS.get(i) || [];
// Test einer Einheit (letzte Lektion der Art "test"; bei u00 die Info-Lektion).
function unitTest(i) {
  const ls = lessonsOfUnit(i);
  for (let k = ls.length - 1; k >= 0; k--) if (ls[k].kind === 'test') return ls[k];
  return ls[ls.length - 1] || null;
}

function isMastered(state, i) {
  if (i === 0) return starsOf(state, 'u00-1') >= 1;
  const t = unitTest(i);
  return !!t && starsOf(state, t.id) >= 2;
}
function isStarted(state, i) {
  return lessonsOfUnit(i).some((l) => starsOf(state, l.id) > 0 || playsOf(state, l.id) > 0);
}

const isLowerLetter = (c) => /^[a-zäöü]$/.test(c);
const isUpperLetter = (c) => /^[A-ZÄÖÜ]$/.test(c);

function keyLabel(c) {
  if (isLowerLetter(c)) return c.toUpperCase();
  if (isUpperLetter(c)) return `großes ${c}`;
  return c;
}
function joinList(xs) {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} und ${xs[xs.length - 1]}`;
}

// Ø Anschläge/Min der letzten 10 Übungen (0 ohne Daten).
function recentApm(history) {
  const h = (Array.isArray(history) ? history : []).filter((x) => isObj(x) && num(x.apm) > 0).slice(-10);
  return h.length ? h.reduce((a, x) => a + num(x.apm), 0) / h.length : 0;
}

// Untergrenze der Tempo-Schätzung: 40 Anschläge/Min, in den ersten Einheiten weniger
// (Anteil am Einheitenziel, siehe FLOOR_SHARE; u01: Einführung 20, Übung 24, Kombi 28, Test 32).
function apmFloor(unitIndex, kind) {
  const u = UNITS[unitIndex];
  const target = u && num(u.target) > 0 ? num(u.target) : MIN_APM / FLOOR_SHARE_DEFAULT;
  const share = FLOOR_SHARE[kind] || FLOOR_SHARE_DEFAULT;
  return clamp(Math.round(target * share), MIN_APM_LOW, MIN_APM);
}

// Geschätzte Anschläge/Min für eine Lektion (mindestens apmFloor). Einführungen mit ganz neuen
// Tasten laufen deutlich langsamer als der Schnitt (Faktor 0,65 nur für die Zeitschätzung; das
// Sterne-Ziel der Lektion bleibt 0,8 × Einheitenziel).
function lessonApm(state, lesson, avg) {
  const best = num(lessonsOf(state)[lesson.id] && lessonsOf(state)[lesson.id].apm);
  const factor = lesson.kind === 'intro' ? 0.65 : lesson.kind === 'drill' ? 0.9 : 1;
  const est = best > 0 ? 0.85 * best : avg * factor;
  return Math.max(apmFloor(lesson.unitIndex, lesson.kind), est);
}
// Lektionsdauer ≈ Länge / max(geschätzte Anschläge/Min, Untergrenze) + 0,5 Min.
function lessonMinutes(state, lesson, avg) {
  if (lesson.kind === 'info') return INFO_MIN;
  return Math.max(1, r05(lesson.length / lessonApm(state, lesson, avg) + OVERHEAD));
}

// Zeichenzahl für einen Block von `min` Minuten bei `apm` Anschlägen/Min.
const lengthFor = (min, apm, factor = 1) => Math.max(40, Math.round((min - OVERHEAD) * apm * factor));
const testLength = (apm) => clamp(Math.round(apm * 1.6), 150, 1200);

// Schwache Tasten wie weaknessDrill sie wählt (Fehler zuerst, sonst die langsamsten).
function pickWeakKeys(keysStats, chars) {
  const set = new Set([...String(chars || '')]);
  const list = weakestKeys(keysStats || {}, 1000).filter((e) => e.ch.length === 1 && e.ch !== ' ' && set.has(e.ch));
  if (!list.length) return [];
  let ks = list.filter((e) => e.misses > 0).slice(0, 5).map((e) => e.ch);
  if (!ks.length) ks = list.slice().sort((a, b) => b.msPer - a.msPer).slice(0, 3).map((e) => e.ch);
  return ks;
}

// ---------------------------------------------------------------------------
// Kursstand

// Alle Lektionen von u01 bis u21 haben mindestens einen Stern.
export function courseDone(state) {
  return LESSONS.every((l) => l.unitIndex < 1 || l.unitIndex > LAST_COURSE_UNIT || starsOf(state, l.id) >= 1);
}

// Wo steht der Plan im Kurs?
// { unit: erste noch nicht gemeisterte Einheit (1..21), workUnit: Einheit, an der heute
//   gearbeitet wird, lastMastered: höchste gemeisterte Einheit davor (0 = keine),
//   blocked: true, wenn heute schon eine neue Einheit begonnen wurde und `unit` neu wäre
//   (dann wird `workUnit` = lastMastered gefestigt), newToday: heute neu begonnene Einheiten }
export function coursePosition(state, date = dayString(new Date())) {
  let unit = 0;
  for (let i = 1; i <= LAST_COURSE_UNIT; i++) if (!isMastered(state, i)) { unit = i; break; }
  if (!unit) {
    // Alle Tests gemeistert, aber Lektionen ohne Stern (z. B. mit "Alle freischalten").
    const open = LESSONS.find((l) => l.unitIndex >= 1 && l.unitIndex <= LAST_COURSE_UNIT && starsOf(state, l.id) < 1);
    unit = open ? open.unitIndex : LAST_COURSE_UNIT;
  }
  let lastMastered = 0;
  for (let i = unit - 1; i >= 1; i--) if (isMastered(state, i)) { lastMastered = i; break; }
  const settings = isObj(state) && isObj(state.settings) ? state.settings : {};
  const daily = isObj(state) && isObj(state.daily) ? state.daily : {};
  const newToday = daily.date === date && Array.isArray(daily.newUnits)
    ? daily.newUnits.filter((id) => typeof id === 'string' && id && id !== 'u00') : [];
  let blocked = settings.limitNew !== false && !isStarted(state, unit) && newToday.length > 0
    && !newToday.includes(UNITS[unit].id);
  if (blocked && lastMastered < 1) blocked = false;   // nichts zum Festigen da
  return { unit, workUnit: blocked ? lastMastered : unit, lastMastered, blocked, newToday };
}

// ---------------------------------------------------------------------------
// Schritte

function lessonTitle(lesson) {
  if (lesson.kind === 'info' || lesson.title.includes(':')) return lesson.title;
  const u = UNITS[lesson.unitIndex];
  return `${lesson.title}: ${u.title}`;
}

const LESSON_DESC = {
  info: 'So sitzt du richtig und so liegen deine Finger. Danach geht es los.',
  intro: 'Neue Tasten kennenlernen. Langsam und genau, der Blick bleibt auf dem Text.',
  drill: 'Kurze Gruppen mit den neuen Tasten, bis die Fingerwege sitzen.',
  combo: 'Häufige Silben und Buchstabenfolgen.',
  words: 'Echte Wörter mit allen Tasten, die du schon kannst.',
  sentences: 'Sätze im Zusammenhang, ruhig und gleichmäßig.',
};

function lessonDesc(lesson, mode, stars = 0) {
  if (lesson.kind === 'test') {
    const goal = stars >= 2
      ? `Ziel: 3 Sterne (97 % und ${Math.ceil(lesson.target * 1.25)} Anschläge/Min).`
      : `Ziel: 2 Sterne (94 % und ${lesson.target} Anschläge/Min).`;
    if (mode === 'repeat') return `Noch ein Versuch. ${goal}`;
    if (mode === 'blocked') return `Festigen. ${goal}`;
    if (stars >= 2) return goal;
    // Letzte Kurs-Einheit: Mit dem ersten Stern sind alle Lektionen geschafft (courseDone),
    // danach kommt keine Einheit mehr, sondern die Tempo-Phase.
    if (lesson.unitIndex >= LAST_COURSE_UNIT) return `${goal} Mit diesem Test schließt du den Kurs ab, danach beginnt die Tempo-Phase.`;
    return `${goal} Erst dann geht es mit der nächsten Einheit weiter.`;
  }
  if (lesson.kind === 'intro' && UNITS[lesson.unitIndex].kind === 'shift' && mode === 'new') {
    return 'Großbuchstaben: Die Umschalttaste drückt der kleine Finger der anderen Hand.';
  }
  if (mode === 'blocked') return 'Heute keine neue Einheit: Festige, was du gelernt hast.';
  if (mode === 'repeat') return 'Wiederholung: macht die Tasten dieser Einheit sicherer.';
  return LESSON_DESC[lesson.kind] || 'Lektion aus dem Kurs.';
}

function lessonStep(state, lesson, avg, mode = 'new') {
  return {
    kind: lesson.kind === 'info' ? 'info' : 'lesson',
    title: lessonTitle(lesson),
    desc: lessonDesc(lesson, mode, starsOf(state, lesson.id)),
    mode,
    minutes: lessonMinutes(state, lesson, avg),
    lessonId: lesson.id,
    unitIndex: lesson.unitIndex,
    length: lesson.length,
  };
}

// Beschreibung eines Schritts für die Anzeige: Bei Lektionen mit dem aktuellen Stand der Sterne
// (der Plan wurde vielleicht vor einem geschafften Test gebaut, z. B. "Ziel: 2 Sterne" bei einer
// Wiederholung, obwohl der Test inzwischen 2 Sterne hat). Sonst die gespeicherte Beschreibung.
export function stepDesc(step, state) {
  if (!isObj(step)) return '';
  const MODES = ['new', 'repeat', 'blocked'];
  if (step.kind === 'lesson' && MODES.includes(step.mode)) {
    const l = lessonById(step.lessonId);
    if (l && l.kind !== 'info') return lessonDesc(l, step.mode, starsOf(state, l.id));
  }
  return typeof step.desc === 'string' ? step.desc : '';
}

const total = (steps) => steps.reduce((a, s) => a + s.minutes, 0);

// Kurs-Phase: (Info) -> Wiederholung -> 1-Minuten-Test (ab u04) -> Lektionen -> schwache Tasten.
// Der Test steht direkt nach dem Aufwärmen: So wird jeden Tag unter gleichen Bedingungen
// gemessen, ausgeruht statt am Ende eines unterschiedlich langen Plans (Ermüdung würde den Wert
// je nach Planlänge verschieden stark drücken). Ohne Wiederholung kommt er nach der ersten Lektion.
function buildCourse(state, history, M, date) {
  const pos = coursePosition(state, date);
  const avg = recentApm(history);
  const work = pos.workUnit;
  const est = Math.max(apmFloor(Math.max(1, work), 'review'), avg);
  const workChars = charsUpToUnit(work);

  const pre = [];
  const lessons = [];
  const post = [];

  if (starsOf(state, 'u00-1') < 1) pre.push(lessonStep(state, LESSONS[0], avg, 'new'));

  let review = null;
  if (pos.lastMastered >= 1) {
    const min = Math.max(1.5, r05(M * 0.15));
    review = {
      kind: 'review', title: 'Wiederholung',
      desc: 'Früher gelernte Tasten gemischt, schwächere kommen öfter dran.',
      minutes: min, length: lengthFor(min, est, 0.9), unitIndex: pos.lastMastered,
    };
    pre.push(review);
  }

  const keysStats = isObj(state) && isObj(state.keys) ? state.keys : {};
  const weakKeys = pickWeakKeys(keysStats, workChars);
  let weak = null;
  if (weakKeys.length) {
    const min = Math.max(1.5, r05(M * 0.15));
    const labels = [...new Set(weakKeys.map(keyLabel))].slice(0, 4);
    weak = {
      kind: 'weak', title: 'Schwache Tasten',
      desc: `Gezielt üben: ${joinList(labels)}. Wörter und kurze Gruppen damit.`,
      minutes: min, length: lengthFor(min, est, 0.85), unitIndex: work,
    };
    post.push(weak);
  }

  let test1 = null;
  if (pos.unit >= TEST_FROM_UNIT) {
    const testUnit = Math.max(TEST_FROM_UNIT, pos.lastMastered);
    test1 = {
      kind: 'test', title: '1-Minuten-Test',
      desc: 'Eine Minute so schnell und genau wie möglich, gleich nach dem Aufwärmen. Der Wert zeigt deinen Fortschritt.',
      minutes: TEST_MIN, timeLimit: 60, length: testLength(est), unitIndex: testUnit,
    };
  }
  const testList = test1 ? [test1] : [];

  // Lektionen (~55 %, plus was Wiederholung, Schwächen und Test übrig lassen).
  const budget = Math.max(1, M - total(pre) - total(post) - total(testList));
  const ls = lessonsOfUnit(work).filter((l) => l.kind !== 'info');
  const test = unitTest(work);
  const count = new Map();
  const addLesson = (l, mode) => {
    lessons.push(lessonStep(state, l, avg, mode));
    count.set(l.id, (count.get(l.id) || 0) + 1);
  };
  // Passt in das Budget (die Hälfte darf überstehen), ohne den ganzen Plan über 120 % zu bringen.
  const fixedMin = total(pre) + total(post) + total(testList);
  const fitsBudget = (x, limit) => total(lessons) + x / 2 <= limit && fixedMin + total(lessons) + x <= M * 1.2;

  const byStars = (a, b) => (starsOf(state, a.id) - starsOf(state, b.id)) || (a.index - b.index);
  if (pos.blocked) {
    // Heute schon eine neue Einheit: die Lektionen mit den wenigsten Sternen wiederholen
    // (Einführung nur, wenn es sonst nichts gibt; der Test kommt zum Schluss).
    let order = ls.filter((l) => l.kind !== 'intro');
    if (!order.length) order = ls.slice();
    order = [...order.filter((l) => l.kind !== 'test').sort(byStars), ...order.filter((l) => l.kind === 'test')];
    for (const l of order) {
      const m = lessonMinutes(state, l, avg);
      if (lessons.length && !fitsBudget(m, budget)) continue;
      addLesson(l, 'blocked');
    }
  } else {
    const fresh = ls.filter((l) => starsOf(state, l.id) < 1);
    if (fresh.length && fresh[0].kind !== 'test') {
      // Der Reihe nach (jede Lektion schaltet die nächste frei).
      for (const l of fresh) {
        const m = lessonMinutes(state, l, avg);
        if (lessons.length && !fitsBudget(m, budget)) break;
        addLesson(l, 'new');
      }
      if (lessons.length === fresh.length && test && starsOf(state, test.id) < 2 && !fresh.includes(test)) {
        const m = lessonMinutes(state, test, avg);
        if (fitsBudget(m, budget)) addLesson(test, 'repeat');
      }
    } else if (test) {
      // Als Nächstes kommt der Test (oder er braucht noch 2 Sterne): erst festigen, dann testen.
      // Bevorzugt die Lektionen mit den wenigsten Sternen, bei Gleichstand die späteren.
      const tm = lessonMinutes(state, test, avg);
      const practice = ls
        .filter((l) => l.kind !== 'test' && l.kind !== 'intro')
        .sort((a, b) => (starsOf(state, a.id) - starsOf(state, b.id)) || (b.index - a.index));
      const chosen = [];
      let used = 0;
      for (const l of practice) {
        const m = lessonMinutes(state, l, avg);
        if (used + m / 2 > budget - tm) continue;
        chosen.push(l);
        used += m;
        if (chosen.length >= 2) break;
      }
      chosen.sort((a, b) => a.index - b.index).forEach((l) => addLesson(l, 'repeat'));
      addLesson(test, starsOf(state, test.id) < 1 ? 'new' : 'repeat');
    }
    if (!lessons.length && ls.length) addLesson(ls[0], 'repeat');
  }

  // Reihenfolge: Info, Wiederholung, Test, Lektionen, Schwächen (ohne Wiederholung: Test nach
  // der ersten Lektion, damit vorher eingeschrieben wird).
  const all = () => (review || !lessons.length
    ? [...pre, ...testList, ...lessons, ...post]
    : [...pre, lessons[0], ...testList, ...lessons.slice(1), ...post]);

  // Zu kurz: Lektionen dieser Einheit ein zweites Mal (ohne Einführung), dann
  // Wiederholung/Schwächen verlängern, zuletzt freies Üben mit den bekannten Tasten.
  if (total(all()) < M * 0.9) {
    // Nur Lektionen, die heute schon drankommen oder einen Stern haben (also freigeschaltet sind);
    // Übungen vor dem Test, keine Lektion zweimal direkt hintereinander.
    const practiced = (l) => count.has(l.id) || starsOf(state, l.id) >= 1;
    const pool = ls.filter((l) => l.kind !== 'intro' && practiced(l));
    const cands = [...pool.filter((l) => l.kind !== 'test').sort(byStars), ...pool.filter((l) => l.kind === 'test')];
    for (let round = 0; round < 2; round++) {
      for (const l of cands) {
        if ((count.get(l.id) || 0) >= 2) continue;
        const last = lessons[lessons.length - 1];
        if (last && last.lessonId === l.id) continue;
        const m = lessonMinutes(state, l, avg);
        if (total(all()) + m / 2 > M) continue;
        addLesson(l, pos.blocked ? 'blocked' : 'repeat');
      }
    }
  }
  if (total(all()) < M * 0.85) {
    // Wiederholung und Schwächen höchstens auf einen Block (4,5 Min) verlängern.
    for (const s of [review, weak].filter(Boolean)) {
      const room = M - total(all());
      if (room <= 0.25) break;
      const target = Math.min(BLOCK_MAX, r05(s.minutes + room));
      if (target <= s.minutes) continue;
      s.minutes = target;
      s.length = lengthFor(s.minutes, est, s.kind === 'weak' ? 0.85 : 0.9);
    }
  }
  // Immer noch zu kurz (schnelle Schreiber, Einheit fast fertig): zusätzliche Blöcke mit
  // den Tasten der Einheit, ab u06 abwechselnd mit häufigen Wörtern.
  const extra = [];
  while (total(all()) + total(extra) < M * 0.85 && extra.length < 8) {
    const min = Math.min(BLOCK_MAX, r05(M - total(all()) - total(extra)));
    if (min < 1) break;
    const words = work >= 6 && extra.length % 2 === 0;
    extra.push(words ? {
      kind: 'words', title: 'Häufige Wörter',
      desc: 'Häufige deutsche Wörter mit deinen Tasten, bis sie flüssig laufen.',
      minutes: min, length: lengthFor(min, est, 0.95), unitIndex: work,
    } : {
      kind: 'review', title: `Freies Üben: ${UNITS[work].title}`,
      desc: 'Wörter und Gruppen mit allem, was du bisher kannst.',
      minutes: min, length: lengthFor(min, est, 0.9), unitIndex: work,
    });
  }
  // Gleiche Titel durchnummerieren.
  for (const s of extra) {
    const same = extra.filter((x) => x.title === s.title);
    if (same.length > 1) same.forEach((x, i) => { x.title = `${x.title.replace(/ \d+$/, '')} ${i + 1}`; });
  }
  lessons.push(...extra);

  // Zu lang: Wiederholung/Schwächen kürzen, dann hintere Lektionen streichen.
  for (const s of [weak, review].filter(Boolean)) {
    const over = total(all()) - M * 1.1;
    if (over <= 0) break;
    s.minutes = Math.max(1.5, r05(s.minutes - over));
    s.length = lengthFor(s.minutes, est, s.kind === 'weak' ? 0.85 : 0.9);
  }
  while (total(all()) > M * 1.2 && lessons.length > 1) lessons.pop();
  // Durch das Streichen zu kurz geworden: ein freier Block mit den Tasten der Einheit.
  const rest = M - total(all());
  if (total(all()) < M * 0.85 && rest >= 1) {
    const min = Math.min(BLOCK_MAX, r05(rest));
    lessons.push({
      kind: 'review', title: `Freies Üben: ${UNITS[work].title}`,
      desc: 'Wörter und Gruppen mit allem, was du bisher kannst.',
      minutes: min, length: lengthFor(min, est, 0.9), unitIndex: work,
    });
  }

  return all();
}

// Blöcke von höchstens 4,5 Minuten (kurze Einheiten, kleine Pausen dazwischen).
function blocks(min) {
  const k = Math.max(1, Math.ceil(min / BLOCK_MAX - 1e-9));
  return Array.from({ length: k }, () => r05(min / k));
}

// Tempo-Phase: Aufwärmen ~10 % -> Stufenprüfung (60 s) -> Buchstabenfolgen ~25 %
// -> häufige Wörter ~15 % -> Schrittmacher ~25 % und sauber schreiben ~15 % im Wechsel.
// Die Prüfung steht direkt nach dem Aufwärmen (gleiche, ausgeruhte Messbedingungen jeden Tag).
function buildTempo(state, history, M) {
  const cw = currentWpm(state, history);
  const base = Math.max(20, cw);
  const apm = base * 5;
  const pace = Math.max(20, Math.round(cw * 1.12));
  const chars = charsUpToUnit(TEMPO_UNIT);
  const bgs = slowBigrams(isObj(state) && isObj(state.bigrams) ? state.bigrams : {}, chars, 12)
    .filter((e) => [...e.bg].every((c) => /[a-zäöüßA-ZÄÖÜ]/.test(c)))
    .slice(0, 4).map((e) => e.bg);
  const steps = [];
  const U = TEMPO_UNIT;

  const warm = Math.max(1, r05(M * 0.10));
  steps.push({
    kind: 'review', title: 'Aufwärmen',
    desc: 'Locker einschreiben: gemischte Tasten, schwächere kommen öfter dran.',
    minutes: warm, length: lengthFor(warm, apm, 0.85), unitIndex: U,
  });

  const lvl = nextLevel(state);
  steps.push({
    kind: 'test', title: 'Stufenprüfung',
    desc: lvl
      ? `Stufe ${lvl.n} von ${LEVELS.length}: ${lvl.wpm} WPM bei mindestens ${Math.round(lvl.acc * 100)} % Genauigkeit.`
      : `Alle ${LEVELS.length} Stufen geschafft. Der Test hält dein Tempo im Blick.`,
    minutes: TEST_MIN, timeLimit: 60, length: testLength(Math.max(apm, pace * 5)), unitIndex: U,
  });

  const bgDesc = bgs.length
    ? `Deine langsamsten Folgen: ${joinList(bgs)}. Echte Wörter und kurze Muster damit.`
    : 'Häufige Folgen wie en, er, ch und ei in echten Wörtern.';
  blocks(M * 0.25).forEach((m, i, a) => steps.push({
    kind: 'bigram', title: a.length > 1 ? `Buchstabenfolgen ${i + 1}` : 'Buchstabenfolgen',
    desc: bgDesc, minutes: m, length: lengthFor(m, apm, 0.8), unitIndex: U,
  }));

  const wm = Math.max(1, r05(M * 0.15));
  steps.push({
    kind: 'words', title: 'Häufige Wörter',
    desc: 'Sehr häufige deutsche Wörter, bis sie wie von selbst laufen.',
    minutes: wm, length: lengthFor(wm, apm, 0.95), unitIndex: U,
  });

  const pushDesc = cw > 0
    ? `Schrittmacher mit ${pace} WPM, etwas über deinem Schnitt von ${cw} WPM. Dranbleiben, locker bleiben.`
    : `Schrittmacher mit ${pace} WPM. Dranbleiben, locker bleiben.`;
  const push = blocks(M * 0.25).map((m, i, a) => ({
    kind: 'push', title: a.length > 1 ? `Tempo-Schub ${i + 1}` : 'Tempo-Schub',
    desc: pushDesc, minutes: m, length: lengthFor(m, pace * 5, 1), pace, unitIndex: U,
  }));
  const cm = Math.max(1, r05(M * 0.15));
  const clean = {
    kind: 'clean', title: 'Sauber schreiben',
    desc: 'Ruhig und fehlerfrei, Ziel mindestens 98 % Genauigkeit. Tempo ist hier egal.',
    minutes: cm, length: lengthFor(cm, apm, 0.85), unitIndex: U,
  };
  // Schub und saubere Blöcke abwechseln.
  steps.push(push[0], clean, ...push.slice(1));
  return steps;
}

// Kennung eines neu gebauten Plans. Ein laufender Schritt wird nur in dem Plan abgehakt, aus dem er
// gestartet wurde (storage.js markStep). Ohne Math.random, wenn möglich: Die
// Textgeneratoren sollen in Tests mit festem Zufall reproduzierbar bleiben.
let pidCount = 0;
function newPid() {
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID().slice(0, 18);
  } catch { /* weiter unten */ }
  pidCount += 1;
  return `${Date.now().toString(36)}-${pidCount.toString(36)}-${Math.floor(Math.random() * 2176782336).toString(36)}`;
}

// Grundlage eines Plans: Phase und die Einheit, an der heute gearbeitet wird. Ändert sie sich im
// Lauf des Tages (Test gemeistert und die nächste Einheit ist heute erlaubt, "Höchstens eine neue
// Einheit pro Tag" umgestellt), baut
// planForToday den Rest des Plans neu; erledigte Schritte bleiben (todayPlan/keepDone).
export function planBasis(state, date = dayString(new Date())) {
  if (courseDone(state)) return 'tempo';
  return `course:${coursePosition(state, date).workUnit}`;
}

// Plan für einen Tag: {date, minutes, phase, steps, done: [], pid, basis}.
// Schritt: {id ('s1'...), kind, title, desc, minutes, lessonId?, mode?, pace?, timeLimit?, length?, unitIndex?}
// unitIndex gibt bei Nicht-Lektionen die Zeichen an: charsUpToUnit(unitIndex) (siehe stepChars).
export function buildPlan(state, history, { minutes, date } = {}) {
  const M = normMinutes(minutes ?? (isObj(state) && isObj(state.settings) ? state.settings.dailyGoal : undefined));
  const day = typeof date === 'string' && date ? date : dayString(new Date());
  const phase = courseDone(state) ? 'tempo' : 'course';
  let steps;
  try {
    steps = phase === 'tempo' ? buildTempo(state, history, M) : buildCourse(state, history, M, day);
  } catch (e) {
    _debug.errors += 1;
    _debug.lastError = e;
    steps = [];
  }
  if (!steps.length) {
    // Darf nie leer sein: zur Not die nächste Kurs-Lektion bzw. ein freier Text.
    steps = phase === 'tempo'
      ? [{ kind: 'clean', title: 'Sauber schreiben', desc: 'Ruhig und fehlerfrei schreiben.', minutes: M, length: lengthFor(M, 100), unitIndex: TEMPO_UNIT }]
      : [lessonStep(state, LESSONS[0], 0, 'new')];
  }
  steps = steps.map((s, i) => ({ id: `s${i + 1}`, ...s }));
  let basis = phase;
  try { basis = planBasis(state, day); } catch { /* bleibt die Phase */ }
  return { date: day, minutes: M, phase, steps, done: [], pid: newPid(), basis };
}

// Tagesfortschritt für Startseite, Kurs und Kopfzeile: {goal, min, typedMin, planMin, planDone, reached}.
// Die Planminuten enthalten Lesen, Start und Ergebnis (OVERHEAD, Info-Seite); die reine Tippzeit
// (daily.sec) ist deutlich kürzer. Deshalb zählt als geübt das Größere aus Tippzeit und den
// geplanten Minuten der erledigten Schritte, und das Tagesziel ist erreicht, sobald der ganze
// Plan erledigt ist (oder die Minuten reichen). So zeigt "Geschafft für heute" nie zugleich
// ein verfehltes Tagesziel.
export function dayProgress(state, now = new Date()) {
  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const date = dayString(d);
  const s = isObj(state) ? state : {};
  const goal = normMinutes(isObj(s.settings) ? s.settings.dailyGoal : undefined);
  const daily = isObj(s.daily) ? s.daily : {};
  const typedMin = daily.date === date ? Math.max(0, num(daily.sec)) / 60 : 0;
  const p = isObj(s.plan) && s.plan.date === date && Array.isArray(s.plan.steps) ? s.plan : null;
  const steps = p ? p.steps.filter(isObj) : [];
  const done = new Set(p && Array.isArray(p.done) ? p.done : []);
  const doneSteps = steps.filter((x) => done.has(x.id));
  const planMin = doneSteps.reduce((a, x) => a + Math.max(0, num(x.minutes)), 0);
  const planDone = steps.length > 0 && doneSteps.length === steps.length;
  const min = Math.max(typedMin, planMin);
  return { goal, min, typedMin, planMin, planDone, reached: planDone || min >= goal };
}

// Erster noch nicht erledigter Schritt oder null.
export function nextStep(plan) {
  if (!isObj(plan) || !Array.isArray(plan.steps)) return null;
  const done = new Set(Array.isArray(plan.done) ? plan.done : []);
  return plan.steps.find((s) => isObj(s) && !done.has(s.id)) || null;
}

const STEP_KINDS = new Set(['info', 'review', 'lesson', 'weak', 'bigram', 'words', 'push', 'clean', 'test', 'game']);
function validStep(s) {
  if (!isObj(s) || typeof s.id !== 'string' || !STEP_KINDS.has(s.kind)) return false;
  if ((s.kind === 'lesson' || s.kind === 'info') && !lessonById(s.lessonId)) return false;
  return num(s.minutes) > 0;
}

// Gespeicherten Plan von heute weiterverwenden, wenn Datum, Minuten, Phase und Grundlage
// (planBasis) passen; sonst neu bauen. Der Aufrufer speichert einen neuen Plan mit store.setPlan
// (neu gebaut, wenn das Ergebnis nicht dasselbe Objekt wie state.plan ist).
// Pläne ohne gespeicherte Grundlage (ältere Stände) gelten als passend.
export function planForToday(state, history, now = new Date()) {
  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const date = dayString(d);
  const minutes = normMinutes(isObj(state) && isObj(state.settings) ? state.settings.dailyGoal : undefined);
  const phase = courseDone(state) ? 'tempo' : 'course';
  const p = isObj(state) ? state.plan : null;
  if (isObj(p) && p.date === date && normMinutes(p.minutes) === minutes && p.phase === phase
    && Array.isArray(p.steps) && p.steps.length && p.steps.every(validStep)) {
    let same = true;
    if (typeof p.basis === 'string' && p.basis) {
      try { same = p.basis === planBasis(state, date); } catch { same = true; }
    }
    if (same) return p;
  }
  return buildPlan(state, history, { minutes, date });
}

const KEEP_MIN_REST = 2.5;   // so viele Minuten müssen übrig sein, damit neue Schritte dazukommen
const sumMinutes = (steps) => steps.reduce((a, s) => a + num(s && s.minutes), 0);

// Wurde der Plan heute neu gebaut (andere Minutenzahl, Kurs gerade abgeschlossen), bleiben die
// heute schon erledigten Schritte erhalten; neue Schritte füllen nur die restliche Zeit auf.
// Neue Schritte bekommen fortlaufende IDs nach den alten, damit keine ID doppelt vergeben wird.
export function keepDone(old, fresh, state, history) {
  if (!isObj(old) || !isObj(fresh) || old.date !== fresh.date || !Array.isArray(old.steps)) return fresh;
  const doneIds = new Set(Array.isArray(old.done) ? old.done : []);
  const kept = old.steps.filter((s) => doneIds.has(s.id) && validStep(s));
  if (!kept.length) return fresh;
  const rest = num(fresh.minutes) - sumMinutes(kept);
  let add = [];
  if (rest >= KEEP_MIN_REST) {
    const had = new Set(kept.map((s) => s.kind));
    // Info, Aufwärmen (die erste Wiederholung des Plans) und Test gibt es nur einmal am Tag;
    // spätere Wiederholungsblöcke ("Freies Üben") dürfen bleiben.
    const build = (m) => {
      let extra = null;
      try { extra = buildPlan(state, history, { minutes: m, date: fresh.date }); } catch (e) { _debug.errors += 1; _debug.lastError = e; }
      const all = (extra && Array.isArray(extra.steps)) ? extra.steps : fresh.steps;
      let warmSkipped = false;
      const list = all.filter((s) => {
        if (!validStep(s)) return false;
        if ((s.kind === 'info' || s.kind === 'test') && had.has(s.kind)) return false;
        if (s.kind === 'review' && had.has('review') && !warmSkipped) { warmSkipped = true; return false; }
        return true;
      });
      return { list, dropped: sumMinutes(all) - sumMinutes(list) };
    };
    let { list, dropped } = build(rest);
    // Fallen Wiederholung/Test weg, fehlt Zeit: einmal mit entsprechend mehr Minuten bauen.
    if (dropped > 0 && sumMinutes(list) < rest - 2) {
      const more = build(rest + dropped).list;
      if (sumMinutes(more) > sumMinutes(list)) list = more;
    }
    add = list;
    // Auf die Restzeit kürzen: hinten streichen, der Test bleibt.
    while (add.length > 1 && sumMinutes(add) > rest + 1) {
      let i = add.length - 1;
      while (i >= 0 && add[i].kind === 'test') i -= 1;
      if (i < 0) break;
      add.splice(i, 1);
    }
  }
  let maxN = 0;
  for (const s of old.steps) {
    const m = /^s(\d+)$/.exec(String(s && s.id));
    if (m) maxN = Math.max(maxN, Number(m[1]));
  }
  const renum = add.map((s, i) => ({ ...s, id: `s${maxN + i + 1}` }));
  return { ...fresh, steps: [...kept, ...renum], done: kept.map((s) => s.id) };
}

// Plan für heute, wie ihn die Startseite braucht: gespeicherten Plan weiterverwenden oder neu
// bauen und dabei die erledigten Schritte von heute behalten. {plan, changed}: bei changed
// speichert der Aufrufer den Plan mit store.setPlan.
export function todayPlan(state, history, now = new Date()) {
  const old = isObj(state) && isObj(state.plan) ? state.plan : null;
  const plan = planForToday(state, history, now);
  if (plan === old) return { plan, changed: false };
  return { plan: keepDone(old, plan, state, history), changed: true };
}

// ---------------------------------------------------------------------------
// Hilfen für die Ansicht: Zeichen, Text und runTyping-Optionen eines Schritts

// Erlaubte Zeichen eines Schritts.
export function stepChars(step) {
  if (!isObj(step)) return charsUpToUnit(TEMPO_UNIT);
  if (step.kind === 'lesson' || step.kind === 'info') {
    const l = lessonById(step.lessonId);
    if (l) return l.chars;
  }
  const u = Number(step.unitIndex);
  return charsUpToUnit(Number.isFinite(u) ? u : TEMPO_UNIT);
}

// Schwächen-Text in Wunschlänge (weaknessDrill liefert ~220 Zeichen je Aufruf).
function weakText(state, chars, length) {
  const keys = isObj(state) && isObj(state.keys) ? state.keys : {};
  const L = Math.max(40, Math.round(num(length) || 220));
  const words = [];
  let len = 0;
  for (let i = 0, n = Math.min(40, Math.ceil(L / 150) + 2); i < n && len < L; i++) {
    const t = weaknessDrill(keys, chars).text;
    if (!t) break;
    for (const w of t.split(' ')) {
      if (!w) continue;
      const add = w.length + (words.length ? 1 : 0);
      if (len + add > L * 1.15 && len >= L * 0.8) break;
      words.push(w);
      len += add;
      if (len >= L) break;
    }
  }
  return words.join(' ');
}

const isLetterPair = (bg) => [...bg].every((c) => /[a-zäöüßA-ZÄÖÜ]/.test(c));

// Schwache Tasten plus, wenn es Messwerte gibt, die langsamsten Buchstabenfolgen (etwa ein Drittel).
function weakMix(state, chars, length) {
  const L = Math.max(40, Math.round(num(length) || 220));
  const base = weakText(state, chars, L);
  const bigrams = isObj(state) && isObj(state.bigrams) ? state.bigrams : {};
  if (!base || !slowBigrams(bigrams, chars, 3).some((e) => isLetterPair(e.bg))) return base;
  const bg = bigramDrill(bigrams, chars, Math.round(L * 0.35));
  if (!bg) return base;
  // Schwächen-Text kürzen (an Wortgrenzen), sodass mit den Folgen etwa die Ziellänge herauskommt.
  const keep = Math.max(20, L - bg.length - 1);
  const out = [];
  let len = 0;
  for (const w of base.split(' ')) {
    if (!w) continue;
    if (len && len + 1 + w.length > keep) break;
    out.push(w);
    len += (len ? 1 : 0) + w.length;
  }
  const allowed = new Set([...String(chars || ''), ' ']);
  const joined = `${out.join(' ')} ${bg}`.replace(/ {2,}/g, ' ').trim();
  return [...joined].every((c) => allowed.has(c)) ? joined : base;
}

// Übungstext für einen Schritt (bei jedem Aufruf neu gemischt). Info-Schritte: ''.
export function stepText(step, state) {
  if (!isObj(step)) return '';
  const chars = stepChars(step);
  const len = num(step.length) || 200;
  switch (step.kind) {
    case 'info': return '';
    case 'lesson': { const l = lessonById(step.lessonId); return l ? textForLesson(l) : ''; }
    case 'review': return reviewText(state, chars, len);
    case 'weak': return weakMix(state, chars, len) || reviewText(state, chars, len);
    case 'bigram': return bigramDrill(isObj(state) && isObj(state.bigrams) ? state.bigrams : {}, chars, len);
    case 'words': return wordDrill(chars, len);
    case 'push':
    case 'clean':
    case 'test':
    default:
      return practiceText(chars, len);
  }
}

// kind für store.record je Schritt.
export const RECORD_KIND = {
  info: 'lesson', lesson: 'lesson', review: 'review', weak: 'weak', bigram: 'bigram',
  words: 'words', push: 'push', clean: 'clean', test: 'tempotest', game: 'game',
};

// Optionen für runTyping (ohne title/onBack/onNext): {kind, text, chars, regenerate,
// timeLimit?, pacerWpm?, stopOnError?, primaryUnit?, lesson?, target?}.
// Lektionen: kind 'lesson' mit lesson und target; Info: kind 'info' (Ansicht zeigt die Info-Seite).
export function stepSetup(step, state) {
  if (!isObj(step)) return null;
  if (step.kind === 'lesson' || step.kind === 'info') {
    const lesson = lessonById(step.lessonId);
    if (!lesson) return null;
    if (lesson.kind === 'info') return { kind: 'info', lesson, chars: lesson.chars, text: '' };
    return {
      kind: 'lesson', lesson, target: lesson.target, chars: lesson.chars,
      text: textForLesson(lesson), regenerate: () => textForLesson(lesson),
    };
  }
  const out = {
    kind: RECORD_KIND[step.kind] || 'free',
    chars: stepChars(step),
    text: stepText(step, state),
    regenerate: () => stepText(step, state),
    primaryUnit: 'wpm',
  };
  if (num(step.timeLimit) > 0) out.timeLimit = num(step.timeLimit);
  if (num(step.pace) > 0) out.pacerWpm = num(step.pace);
  if (step.kind === 'clean') out.stopOnError = true;
  return out;
}
