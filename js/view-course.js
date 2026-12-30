// Kursseite: oben der Weg zum heutigen Training (Tagesplan) und die nächste Lektion,
// darunter alle Einheiten mit Fortschritt, Sternen und gesperrten Lektionen.
// Die Kurskarte bleibt frei bedienbar (Freischaltung ab 1 Stern); der Tagesplan ist strenger.
import { h, setView, toast, starsEl, nf } from './ui.js';
import { go } from './router.js';
import { setKeyHandler } from './input.js';
import { store, today } from './storage.js';
import { UNITS, LESSONS, lessonById, isUnlocked, currentLessonId } from './course.js';
import { summary } from './stats.js';
import { dayProgress } from './plan.js';
import { openLesson } from './view-lesson.js';

const KIND_LABEL = { info: 'Info', intro: 'Neu', drill: 'Übung', combo: 'Kombi', words: 'Wörter', sentences: 'Sätze', test: 'Test' };
const LOCKED_MSG = 'Schließe zuerst die vorherige Lektion ab.';
const MAX_CAPS = 12;
const NS = 'http://www.w3.org/2000/svg';

function safe(fn, fallback) {
  try { return fn(); } catch (e) { console.error(e); return fallback; }
}
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clampStars = (v) => Math.max(0, Math.min(3, Math.round(num(v))));
const widthPct = (part, whole) => `${whole > 0 ? Math.max(0, Math.min(100, (part / whole) * 100)) : 0}%`;
const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

function icon(kind) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'crs-icon');
  const p = document.createElementNS(NS, 'path');
  if (kind === 'lock') {
    p.setAttribute('d', 'M5 7V5a3 3 0 0 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5A1.5 1.5 0 0 1 4.5 7H5zm1.5 0h3V5a1.5 1.5 0 0 0-3 0z');
    p.setAttribute('fill', 'currentColor');
    p.setAttribute('fill-rule', 'evenodd');
  } else {
    p.setAttribute('d', 'M3 8.5l3.2 3.2L13 4.8');
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '2.2');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
  }
  svg.appendChild(p);
  return svg;
}

// Tastenbeschriftung wie auf der echten Tastatur: Buchstaben groß, ß bleibt ß.
function capLabel(ch) {
  if (ch === ' ') return 'Leer';
  if (ch !== 'ß' && /^[a-zäöü]$/.test(ch)) return ch.toUpperCase();
  return ch;
}

// "Neu: F und J" -> "F und J (Neu)", "Wörter" -> "Wörter (A und Ö)".
function lessonLabel(lesson, unit) {
  const t = String(lesson && lesson.title ? lesson.title : '').trim();
  const m = t.match(/^([^:]{1,24}):\s*(.+)$/);
  if (m) return `${m[2]} (${m[1]})`;
  if (unit && unit.title && lesson.kind !== 'info' && !t.includes(unit.title)) return `${t} (${unit.title})`;
  return t || 'Nächste Lektion';
}

function unitLabel(unit) {
  return num(unit.index) === 0 ? 'Einstieg' : `Einheit ${num(unit.index)}`;
}

// Heute zum ersten Mal begonnene Einheiten (ohne Grundstellung), wenn "eine neue Einheit pro Tag" gilt.
function newUnitsToday(unitMap) {
  const st = store.state || {};
  if (st.settings && st.settings.limitNew === false) return [];
  const d = st.daily || {};
  if (d.date !== today() || !Array.isArray(d.newUnits)) return [];
  return d.newUnits.filter((id) => typeof id === 'string' && id !== 'u00').map((id) => unitMap.get(id)).filter(Boolean);
}

function goToday() {
  try { go('heute'); } catch (e) { console.error(e); }
}

function startLesson(id) {
  try {
    openLesson(id);
  } catch (e) {
    console.error('Lektion konnte nicht geöffnet werden', e);
    toast('Die Lektion konnte gerade nicht starten. Versuch es noch einmal.');
    go('kurs');
  }
}

function scrollToEl(el) {
  if (!el) return;
  const bar = document.querySelector('.topbar');
  const offset = (bar ? bar.getBoundingClientRect().height : 0) + 12;
  const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
  try { window.scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch { window.scrollTo(0, top); }
}

// Heute schon geübt oder etwas geändert (auch die Grundstellung zählt, die nicht im Verlauf steht)?
// Dann ist "wieder da" falsch, etwa direkt nach der ersten Lektion.
function activeToday() {
  const hist = Array.isArray(store.history) ? store.history : [];
  const lastT = hist.length ? Number(hist[hist.length - 1] && hist[hist.length - 1].t) || 0 : 0;
  const last = Math.max(lastT, num(store.state && store.state.updatedAt));
  return last > 0 && safe(() => today(new Date(last)), '') === today();
}

function readSummary(fallback) {
  const s = safe(() => summary(store.state, store.history), null);
  const o = s && typeof s === 'object' ? s : {};
  // Tagesziel wie auf der Startseite (plan.js dayProgress): Tippzeit oder die geplanten Minuten
  // der erledigten Schritte, erreicht spätestens mit dem ganzen Tagesplan.
  const day = safe(() => dayProgress(store.state), null);
  const todaySec = day ? Math.max(0, num(day.min)) * 60 : num(o.todaySec, fallback.todaySec);
  const goalSec = day && num(day.goal) > 0 ? num(day.goal) * 60 : (num(o.goalSec, 0) > 0 ? num(o.goalSec) : fallback.goalSec);
  return {
    streak: num(o.streak, fallback.streak),
    todaySec,
    goalSec,
    reached: day ? !!day.reached : goalSec > 0 && todaySec >= goalSec,
    bestApm: num(o.bestApm, 0),
    starsTotal: num(o.starsTotal, fallback.starsTotal),
    starsMax: num(o.starsMax, 0) > 0 ? num(o.starsMax) : fallback.starsMax,
  };
}

function joinUnits(units) {
  const names = units.map((u) => `${unitLabel(u)} (${u.title})`);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`;
}

function kpi(label, value, unitText, extra) {
  return h('div', { class: 'kpi' },
    h('span', { class: 'label' }, label),
    h('b', {}, value),
    h('span', { class: 'muted' }, unitText),
    extra || null);
}

function buildContext() {
  const progress = (store.state && store.state.lessons) || {};
  const unlockAll = !!(store.state && store.state.settings && store.state.settings.unlockAll);
  const lessons = Array.isArray(LESSONS) ? LESSONS : [];
  const units = Array.isArray(UNITS) ? UNITS : [];
  const starsOf = (id) => clampStars(progress[id] && progress[id].stars);

  // Eine Lektion mit Sternen gilt immer als frei, auch wenn sich der Vorgänger geändert hat.
  const unlocked = new Map();
  lessons.forEach((l, i) => {
    const free = safe(() => !!isUnlocked(l, progress, unlockAll), i === 0);
    unlocked.set(l.id, free || starsOf(l.id) > 0);
  });

  const byUnit = new Map();
  for (const l of lessons) {
    if (!byUnit.has(l.unit)) byUnit.set(l.unit, []);
    byUnit.get(l.unit).push(l);
  }
  const unitMap = new Map(units.map((u) => [u.id, u]));

  const doneCount = lessons.filter((l) => starsOf(l.id) > 0).length;
  const total = lessons.length;
  const allDone = total > 0 && doneCount === total;

  const curId = safe(() => currentLessonId(progress, unlockAll), null);
  let cur = curId ? safe(() => lessonById(curId), null) : null;
  if (!cur) cur = lessons.find((l) => unlocked.get(l.id) && !starsOf(l.id)) || lessons[total - 1] || null;

  let starsTotal = 0;
  for (const l of lessons) starsTotal += starsOf(l.id);
  const st = store.state || {};
  const goalMin = num(st.settings && st.settings.dailyGoal, 15) || 15;
  const sum = readSummary({ streak: 0, todaySec: 0, goalSec: goalMin * 60, starsTotal, starsMax: total * 3 });

  return { progress, lessons, units, unitMap, byUnit, unlocked, starsOf, doneCount, total, allDone, cur, sum };
}

// Ziel des großen Knopfs: nächste offene Lektion, nach dem Kurs die erste ohne drei Sterne.
function primaryTarget(ctx) {
  if (!ctx.cur) return null;
  if (!ctx.allDone) return ctx.cur;
  return ctx.lessons.find((l) => ctx.unlocked.get(l.id) && ctx.starsOf(l.id) < 3) || null;
}

function heroSection(ctx, target) {
  const { sum, doneCount, total, allDone } = ctx;
  const goalMin = Math.max(1, Math.round(sum.goalSec / 60));
  const todayMin = Math.floor(sum.todaySec / 60);
  const goalReached = !!sum.reached;
  const streak = Math.max(0, Math.round(sum.streak));
  const targetUnit = target ? ctx.unitMap.get(target.unit) : null;

  let label = 'Als Nächstes';
  let title;
  let text;
  if (!total) {
    title = 'Der Kurs ist gerade nicht verfügbar';
    text = 'Die Lektionen konnten nicht geladen werden. Lade die Seite bitte neu.';
  } else if (doneCount === 0) {
    label = 'Dein Start';
    title = 'Tippen lernen mit zehn Fingern';
    text = `Kurze Lektionen, eine neue Taste nach der anderen. Schon ${goalMin} Minuten am Tag bringen dich spürbar voran.`;
  } else if (allDone) {
    label = 'Kurs abgeschlossen';
    title = 'Du hast den Kurs geschafft';
    text = target
      ? 'Alle Lektionen sind erledigt. Hol dir jetzt drei Sterne in jeder Lektion oder trainiere unter Üben weiter.'
      : 'Alle Lektionen mit drei Sternen. Halte dein Tempo mit Tempotests, eigenen Texten und Spielen.';
  } else if (goalReached) {
    title = 'Tagesziel geschafft';
    text = `Stark. Du hast ${doneCount} von ${total} Lektionen geschafft, alles Weitere heute ist Bonus.`;
  } else if (streak >= 2) {
    title = `${streak} Tage in Folge`;
    text = `Bleib dran. Noch ${Math.max(0, goalMin - todayMin)} Minuten bis zu deinem Tagesziel.`;
  } else if (activeToday()) {
    title = 'Weiter geht\'s';
    text = `Du hast ${doneCount} von ${total} Lektionen geschafft. Mach weiter, wo du aufgehört hast.`;
  } else {
    title = 'Schön, dass du wieder da bist';
    text = `Du hast ${doneCount} von ${total} Lektionen geschafft. Mach weiter, wo du aufgehört hast.`;
  }

  if (target && targetUnit && !allDone && doneCount > 0) {
    const inUnit = ctx.byUnit.get(target.unit) || [];
    const pos = inUnit.indexOf(target) + 1;
    label += ` · ${unitLabel(targetUnit)}`;
    if (pos > 0 && inUnit.length > 1) label += `, Lektion ${pos} von ${inUnit.length}`;
  }

  // Hauptweg: der Tagesplan. Daneben direkt die nächste Lektion der Kurskarte.
  const actions = h('div', { class: 'row crs-actions' });
  actions.appendChild(h('button', {
    type: 'button', class: 'btn primary crs-go', onclick: goToday,
  }, 'Heutiges Training'));
  if (target) {
    const label = lessonLabel(target, targetUnit);
    actions.appendChild(h('button', {
      type: 'button', class: 'btn crs-next',
      title: `${allDone ? 'Sterne sammeln' : 'Nächste Lektion'}: ${label}`,
      'aria-label': `${allDone ? 'Sterne sammeln' : 'Nächste Lektion'}: ${label}`,
      onclick: () => startLesson(target.id),
    }, allDone ? 'Sterne sammeln' : 'Nächste Lektion'));
  }
  actions.appendChild(h('span', { class: 'muted crs-hint' }, 'Enter: Heutiges Training'));
  if (allDone) {
    actions.appendChild(h('button', { type: 'button', class: 'btn ghost', onclick: () => go('ueben') }, 'Zum Üben'));
  } else if (targetUnit && num(targetUnit.index) >= 2) {
    actions.appendChild(h('button', {
      type: 'button', class: 'btn ghost small crs-jump',
      onclick: () => scrollToEl(document.getElementById(`crs-${targetUnit.id}`)),
    }, 'Zur aktuellen Einheit'));
  }

  const courseBar = total ? h('div', { class: 'crs-course' },
    h('span', { class: 'muted num' }, `${nf(doneCount)} von ${nf(total)} Lektionen geschafft`),
    h('div', {
      class: 'goal-bar', role: 'progressbar', 'aria-label': 'Kursfortschritt',
      'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': doneCount,
    }, h('i', { style: { width: widthPct(doneCount, total) } }))) : null;

  const next = target && !allDone ? h('p', { class: 'crs-unit-intro' }, `Nächste Lektion im Kurs: ${lessonLabel(target, targetUnit)}`) : null;

  // Hinweis: Heute wurde schon eine neue Einheit begonnen (der Tagesplan festigt dann zuerst).
  const fresh = newUnitsToday(ctx.unitMap);
  const freshNote = fresh.length ? h('div', { class: 'note crs-newunit', role: 'note' }, h('p', {},
    h('b', {}, 'Heute schon neu begonnen: '),
    `${joinUnits(fresh)}. Der Tagesplan bringt die nächste neue Einheit erst morgen, damit sich das Neue setzen kann. `,
    'Hier im Kurs kannst du trotzdem frei weitermachen.')) : null;

  const main = h('div', { class: 'hero-main' },
    h('span', { class: 'label crs-eyebrow' }, label),
    h('h1', {}, title),
    h('p', {}, text),
    actions,
    next,
    freshNote,
    courseBar);

  const todayBar = h('div', {
    class: 'goal-bar crs-kpi-bar', role: 'progressbar', 'aria-label': 'Tagesziel',
    'aria-valuemin': 0, 'aria-valuemax': goalMin, 'aria-valuenow': goalReached ? goalMin : Math.min(todayMin, goalMin),
  }, h('i', { style: { width: goalReached ? '100%' : widthPct(sum.todaySec, sum.goalSec) } }));

  const panel = h('div', { class: 'panel crs-stats' },
    h('div', { class: 'kpis' },
      kpi('Serie', nf(streak), streak === 1 ? 'Tag in Folge' : 'Tage in Folge'),
      kpi('Heute', `${nf(todayMin)} Min`, goalReached ? 'Tagesziel erreicht' : `von ${goalMin} Min Tagesziel`, todayBar),
      kpi('Bestwert', nf(Math.round(sum.bestApm)), 'Anschläge pro Minute'),
      kpi('Sterne', nf(sum.starsTotal), `von ${nf(sum.starsMax)}`)));

  return h('section', { class: 'hero', 'aria-label': 'Dein Stand' }, main, panel);
}

function keysRow(unit) {
  const keys = [];
  if (unit.kind === 'shift') keys.push('⇧');
  for (const c of String(unit.keys || '')) if (c.trim() && !keys.includes(c)) keys.push(c);
  if (!keys.length) return null;
  const spoken = keys.map((c) => (c === '⇧' ? 'Umschalttaste' : capLabel(c))).join(', ');
  return h('div', { class: 'unit-keys', role: 'img', 'aria-label': `Neue Tasten: ${spoken}` },
    keys.slice(0, MAX_CAPS).map((c) => h('span', { class: 'cap', 'aria-hidden': 'true' }, capLabel(c))),
    keys.length > MAX_CAPS ? h('span', { class: 'muted', 'aria-hidden': 'true' }, `+${keys.length - MAX_CAPS}`) : null);
}

function badge(state) {
  if (state === 'done') return h('span', { class: 'crs-badge', 'data-tone': 'done' }, icon('check'), 'Geschafft');
  if (state === 'current') return h('span', { class: 'crs-badge', 'data-tone': 'current' }, 'Hier bist du');
  if (state === 'locked') return h('span', { class: 'crs-badge', 'data-tone': 'locked' }, icon('lock'), 'Gesperrt');
  return null;
}

function starSum(stars, max) {
  const s = starsEl(stars > 0 ? 1 : 0, 1);
  s.removeAttribute('aria-label');
  s.setAttribute('aria-hidden', 'true');
  return h('span', { class: 'crs-starsum num', 'aria-label': `${stars} von ${max} Sternen` }, s, ` ${nf(stars)} / ${nf(max)}`);
}

function tileEl(l, ctx) {
  const stars = ctx.starsOf(l.id);
  const locked = !ctx.unlocked.get(l.id);
  const isCur = !ctx.allDone && !!ctx.cur && ctx.cur.id === l.id;
  const rec = ctx.progress[l.id];
  const apm = rec && num(rec.apm) > 0 ? Math.round(num(rec.apm)) : 0;
  const kind = KIND_LABEL[l.kind] || 'Lektion';
  const status = locked ? 'gesperrt' : stars ? `${stars} von 3 Sternen` : isCur ? 'als Nächstes dran' : 'noch offen';
  const target = num(l.target);

  let foot;
  if (locked) foot = h('span', {}, 'Gesperrt');
  else if (isCur && !stars) foot = h('span', { class: 'crs-now' }, 'Als Nächstes');
  else foot = starsEl(stars);

  return h('button', {
    type: 'button', class: 'tile',
    'data-locked': locked ? '1' : null,
    'data-current': isCur ? '1' : null,
    'data-lesson': l.id,
    'aria-disabled': locked ? 'true' : null,
    'aria-label': `${kind}: ${l.title}, ${status}`,
    title: locked ? LOCKED_MSG : (l.kind !== 'info' && target > 0 ? `Für 2 Sterne: 94 % und ${target} Anschläge pro Minute` : null),
    onclick: () => { if (locked) toast(LOCKED_MSG); else startLesson(l.id); },
  },
    h('span', { class: 't-kind crs-kind' }, h('span', {}, kind), locked ? icon('lock') : null),
    h('span', { class: 't-title' }, l.title),
    h('span', { class: 'crs-tile-foot' }, foot, !locked && apm ? h('span', { class: 'num', title: 'Anschläge pro Minute' }, `${nf(apm)} A/Min`) : null));
}

function unitSection(unit, list, ctx) {
  const total = list.length;
  const done = list.filter((l) => ctx.starsOf(l.id) > 0).length;
  const stars = list.reduce((a, l) => a + ctx.starsOf(l.id), 0);
  const complete = total > 0 && done === total;
  const isCurrent = !ctx.allDone && !!ctx.cur && ctx.cur.unit === unit.id;
  const locked = !list.some((l) => ctx.unlocked.get(l.id));
  const state = complete ? 'done' : isCurrent ? 'current' : locked ? 'locked' : 'open';
  const target = num(unit.target);

  const head = h('div', { class: 'unit-head' },
    h('div', { class: 'crs-unit-top' }, h('span', { class: 'label' }, unitLabel(unit)), badge(state)),
    h('h2', { class: 'crs-unit-title' }, unit.title || unitLabel(unit)),
    keysRow(unit),
    h('div', { class: 'crs-unit-meta' },
      h('span', { class: 'num' }, `${done} von ${total} ${total === 1 ? 'Lektion' : 'Lektionen'}`),
      starSum(stars, total * 3)),
    h('div', {
      class: 'goal-bar', role: 'progressbar', 'aria-label': `Fortschritt ${unitLabel(unit)}`,
      'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': done,
    }, h('i', { style: { width: widthPct(done, total) } })),
    isCurrent && unit.intro ? h('p', { class: 'crs-unit-intro' }, unit.intro) : null,
    isCurrent && target > 0 && unit.kind !== 'info' ? h('p', { class: 'crs-unit-intro' }, `Ziel: ${target} Anschläge pro Minute bei mindestens 94 % Genauigkeit.`) : null);

  return h('section', {
    class: 'unit crs-unit', id: `crs-${unit.id}`, 'data-state': state,
    'aria-label': `${unitLabel(unit)}: ${unit.title || ''}`,
  }, head, h('div', { class: 'tiles' }, list.map((l) => tileEl(l, ctx))));
}

export function renderCourse() {
  const ctx = buildContext();
  const target = primaryTarget(ctx);

  const hero = heroSection(ctx, target);

  const units = h('div', { class: 'crs-units' });
  const seen = new Set();
  for (const u of ctx.units) {
    const list = ctx.byUnit.get(u.id);
    if (!list || !list.length) continue;
    seen.add(u.id);
    units.appendChild(unitSection(u, list, ctx));
  }
  // Lektionen ohne bekannte Einheit trotzdem zeigen, damit nichts verschwindet.
  for (const [uid, list] of ctx.byUnit) {
    if (seen.has(uid)) continue;
    units.appendChild(unitSection({ id: uid, index: list[0].unitIndex, title: '', keys: '', kind: '' }, list, ctx));
  }

  const course = h('section', { class: 'crs-course-list', 'aria-label': 'Alle Einheiten' },
    h('div', { class: 'crs-list-head' },
      h('h2', {}, 'Dein Kurs'),
      h('span', { class: 'muted num' }, `${nf(seen.size)} Einheiten · ${nf(ctx.total)} Lektionen`)),
    units);

  const frag = document.createDocumentFragment();
  frag.append(hero, course);
  setView(frag);

  // Enter öffnet das heutige Training, solange kein Knopf oder Feld den Fokus hat.
  setKeyHandler((e) => {
    if (!hero.isConnected) return false;
    if (e.key !== 'Enter' || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
    const t = e.target;
    if (t && t.id !== 'keysink' && t.closest && t.closest('button, a, input, textarea, select, [contenteditable="true"]')) return false;
    goToday();
    return true;
  });
}
