// Einstieg: Routen, Navigation, Statuszeile oben.
import { register, start, go, render, current, isBusy } from './router.js';
import { h, clear, on, setView } from './ui.js';
import { setKeyHandler } from './input.js';
import { store, today } from './storage.js';
import { setSound } from './sound.js';
import { summary } from './stats.js';
import { dayProgress } from './plan.js';
import { showKeyboardHint } from './kbhint.js';
import { renderToday } from './view-today.js';
import { renderCourse } from './view-course.js';
import { renderTempo } from './view-tempo.js';
import { renderPractice } from './view-practice.js';
import { renderGames } from './view-games.js';
import { renderStats } from './view-stats.js';
import { renderSettings, applyTheme } from './view-settings.js';

const HOME = 'heute';   // Startseite: der Tagesplan
const ROUTES = [
  { name: 'heute', label: 'Heute', render: renderToday },
  { name: 'kurs', label: 'Kurs', render: renderCourse },
  { name: 'tempo', label: 'Tempo', render: renderTempo },
  { name: 'ueben', label: 'Üben', render: renderPractice },
  { name: 'spiele', label: 'Spiele', render: renderGames },
  { name: 'statistik', label: 'Statistik', render: renderStats },
  { name: 'einstellungen', label: 'Einstellungen', render: renderSettings },
];
let routeMarker = null;   // erstes Element der zuletzt gerenderten Route (Lektionen/Spiele ersetzen es)
let lastDay = today();

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const viewEl = () => document.getElementById('view');

/* ---------- Routen ---------- */

function showRouteError(name) {
  const retry = h('button', { type: 'button', class: 'btn primary' }, 'Nochmal versuchen');
  retry.addEventListener('click', () => render(name));
  const home = name !== HOME ? h('button', { type: 'button', class: 'btn' }, 'Zur Startseite') : h('button', { type: 'button', class: 'btn' }, 'Zum Kurs');
  home.addEventListener('click', () => go(name !== HOME ? HOME : 'kurs'));
  setView(h('section', { class: 'panel', role: 'alert' },
    h('h2', {}, 'Diese Seite konnte nicht geladen werden'),
    h('p', { class: 'muted' }, 'Dein Fortschritt ist gespeichert. Versuch es noch einmal.'),
    h('div', { class: 'row', style: { marginTop: '14px' } }, retry, home)));
}

// Jede Route startet sauber: kein alter Tastatur-Handler, keine liegengebliebenen Ergebnis-Overlays.
function guarded(name, fn) {
  return () => {
    setKeyHandler(null);
    for (const o of document.querySelectorAll('body > .overlay')) o.remove();
    // Der versteckte Tasten-Empfänger ist nur für Übungen und Spiele da. Auf normalen Seiten
    // würde er Leertaste und Pfeiltasten schlucken (kein Scrollen mehr), also Fokus abgeben.
    const a = document.activeElement;
    if (a && a.id === 'keysink') { try { a.blur(); } catch { /* egal */ } }
    try {
      fn();
    } catch (e) {
      console.error(`Ansicht "${name}" fehlgeschlagen`, e);
      setKeyHandler(null);
      try { showRouteError(name); } catch (e2) { console.error(e2); }
    }
    const v = viewEl();
    routeMarker = v ? v.firstChild : null;
  };
}

// Aktuelle Route neu zeichnen, aber nur, wenn gerade keine Übung/kein Spiel läuft und niemand tippt.
function rerenderIfIdle() {
  if (isBusy()) return;
  const name = current();
  const v = viewEl();
  if (!name || !v) return;
  if (v.firstChild !== routeMarker) return;
  const a = document.activeElement;
  if (a && v.contains(a) && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' || a.tagName === 'SELECT' || a.isContentEditable)) return;
  const y = window.scrollY;
  render(name);
  if (y > 0) window.scrollTo(0, y);
}

/* ---------- Navigation ---------- */

function navClick(e, name) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go(name);   // rendert auch, wenn der Hash schon stimmt (z. B. mitten in einer Lektion auf "Kurs")
}

function buildNav() {
  const nav = document.getElementById('nav');
  if (nav) {
    clear(nav);
    nav.classList.add('mn-nav');   // sieben Einträge: bricht auf schmalen Geräten um (app.css, Abschnitt Kopfleiste)
    for (const r of ROUTES) {
      const a = h('a', { href: `#${r.name}` }, r.label);
      a.addEventListener('click', (e) => navClick(e, r.name));
      nav.appendChild(a);
    }
  }
  const bar = document.querySelector('.topbar');
  if (bar) bar.classList.add('mn-topbar');
  const brand = document.querySelector('.topbar .brand');
  if (brand) {
    brand.setAttribute('href', `#${HOME}`);
    brand.addEventListener('click', (e) => navClick(e, HOME));
  }
}

/* ---------- Statuszeile ---------- */

let topEls = null;

function topNumbers() {
  try {
    const s = summary(store.state, store.history);
    if (s && typeof s === 'object') {
      const goal = num(s.goalSec);
      return { streak: num(s.streak), todaySec: num(s.todaySec), goalSec: goal > 0 ? goal : 900 };
    }
  } catch (e) { console.warn('summary fehlgeschlagen', e); }
  const st = store.state || {};
  const d = new Date(); d.setDate(d.getDate() - 1);
  const last = st.streak && st.streak.last;
  const streak = last === today() || last === today(d) ? num(st.streak.count) : 0;
  const todaySec = st.daily && st.daily.date === today() ? num(st.daily.sec) : 0;
  return { streak, todaySec, goalSec: (num(st.settings && st.settings.dailyGoal, 15) || 15) * 60 };
}

function buildTopstat() {
  const el = document.getElementById('topstat');
  if (!el) return;
  clear(el);
  topEls = {
    streak: h('span', { class: 'num' }),
    today: h('span', { class: 'num' }),
  };
  el.append(topEls.streak, topEls.today);
}

function updateTopstat() {
  if (!topEls) return;
  try {
    const n = topNumbers();
    const streak = Math.max(0, Math.round(n.streak));
    clear(topEls.streak);
    topEls.streak.hidden = streak === 0;
    if (streak) topEls.streak.append(h('b', {}, String(streak)), ` ${streak === 1 ? 'Tag' : 'Tage'} in Folge`);
    // Tagesziel wie auf der Startseite: erreicht, wenn der Tagesplan erledigt ist oder die Minuten
    // reichen (plan.js dayProgress; Planminuten enthalten Lesen und Ergebnisse, die Tippzeit nicht).
    let day = null;
    try { day = dayProgress(store.state); } catch (e) { console.warn('dayProgress fehlgeschlagen', e); }
    const goalMin = day ? Math.max(1, Math.round(num(day.goal, 15))) : Math.max(1, Math.round(n.goalSec / 60));
    const min = Math.floor(day ? Math.max(0, num(day.min)) : n.todaySec / 60);
    const reached = day ? !!day.reached : n.todaySec >= n.goalSec;
    clear(topEls.today);
    if (reached) topEls.today.append(h('b', {}, 'Tagesziel'), ' erreicht');
    else topEls.today.append('Heute ', h('b', {}, String(min)), ` / ${goalMin} Min`);
    topEls.today.title = reached ? `Tagesziel erreicht, heute etwa ${min} Minuten geübt` : `Tagesziel: ${goalMin} Minuten`;
  } catch (e) { console.warn(e); }
}

/* ---------- Einstellungen ---------- */

function applySettings() {
  try { setSound(!(store.state.settings && store.state.settings.sound === false)); } catch { /* egal */ }
}

/* ---------- Start ---------- */

function boot() {
  try { applyTheme(); } catch (e) { console.warn(e); }
  applySettings();
  try { buildNav(); } catch (e) { console.error(e); }
  try { buildTopstat(); updateTopstat(); } catch (e) { console.error(e); }

  for (const r of ROUTES) register(r.name, guarded(r.name, r.render));
  start(HOME);
  try { showKeyboardHint(); } catch (e) { console.warn(e); }

  on('progress', updateTopstat);

  // Ein anderer Tab hat gespeichert: Stand übernehmen und anzeigen. Eine laufende Übung bleibt.
  // (Nur für die Anzeige. Vor Datenverlust schützt store.sync() vor jedem Schreiben.)
  window.addEventListener('storage', (e) => {
    if (e.key && !e.key.startsWith('tippwerk:')) return;   // andere Seiten derselben Adresse
    store.sync();
    applySettings();
    applyTheme();
    updateTopstat();
    rerenderIfIdle();
  });

  // Tageswechsel: Statuszeile und Startseite aktuell halten, auch wenn die Seite lange offen bleibt.
  const tick = () => {
    updateTopstat();
    const d = today();
    if (d !== lastDay) { lastDay = d; rerenderIfIdle(); }
  };
  setInterval(tick, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
}

try { boot(); } catch (e) { console.error('Start fehlgeschlagen', e); }
