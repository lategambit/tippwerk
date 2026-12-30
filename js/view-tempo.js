// Tempo-Seite "Weg zu 100 WPM": aktuelles Tempo, Überlappung, Stufenleiter 35 bis 150 WPM,
// eine ehrliche Prognose (Schätzung, maßstäbliches SVG), die langsamsten Buchstabenfolgen
// und die wissenschaftlichen Grundlagen (PRINCIPLES, SPEED_FACTS aus science-de.js).
//
// Das Diagramm wird in echter Pixelbreite gezeichnet (viewBox = gemessene Breite), damit die
// Beschriftung auf dem Handy genauso lesbar bleibt wie am PC. Farben nur über .chart-Klassen.
// Hilfen für die Startseite (projectionLine, principleList, strengthBadge, ...) werden mit exportiert.
import { h, setView, toast, nf, pct, view } from './ui.js';
import { go } from './router.js';
import { setKeyHandler } from './input.js';
import { store } from './storage.js';
import { LESSONS, charsUpToUnit } from './course.js';
import {
  LEVELS, PASS_ACC, PASS_ACC_HIGH, MILESTONE_WPM, COMPARABLE_UNIT, nextLevel, currentWpm, slowBigrams, bigramDrill,
  projection, shouldFade,
} from './tempo.js';
import { courseDone } from './plan.js';
import { runTyping } from './view-lesson.js';
import * as SCIENCE from './science-de.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const TEMPO_UNIT = 21;           // Zeichen der Tempo-Phase (wie plan.js)
const LEVEL_FROM_UNIT = COMPARABLE_UNIT;   // Stufen zählen erst mit allen Buchstaben (siehe view-today.js)
const ELITE_WPM = 120;           // ab hier: Spitzenbereich
const ROLLOVER_TESTS = 10;       // Ø Überlappung aus so vielen letzten Tests
const BIGRAM_SHOW = 8;
const DRILL_LENGTH = 320;
const MAX_STRETCH = 8;           // Verlängerung höchstens bis zum 8-Fachen der bisherigen Übungszeit zeichnen

const STRENGTH = {
  stark: { label: 'Belege: stark', help: 'Mehrere gute Studien, robust, direkt aufs Tippen bezogen.' },
  mittel: { label: 'Belege: mittel', help: 'Solide Belege, aber indirekt, nur Zusammenhänge oder wenige Studien.' },
  begrenzt: { label: 'Belege: begrenzt', help: 'Einzelbefunde, umstritten oder vor allem eine begründete Annahme.' },
};

let chartObserver = null;
let chartFrame = 0;
let chartLeave = null;   // beobachtet #view: verlässt man die Seite, wird das Diagramm abgemeldet
let pendingAnchor = null;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r1 = (v) => Math.round(v * 10) / 10;
const isLetter = (c) => /^[a-zäöüßA-ZÄÖÜ]$/.test(c);

function safe(fn, fallback) {
  try { return fn(); } catch (e) { console.error(e); return fallback; }
}

function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    el.setAttribute(k, String(v));
  }
  for (const c of kids.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/* ------------------------------------------------------------------ */
/* Gemeinsame Hilfen (auch für die Startseite "Heute")                 */
/* ------------------------------------------------------------------ */

// Gültige Prinzipien aus science-de.js (defensiv: fehlende oder kaputte Einträge fallen weg).
export function principleList() {
  const list = Array.isArray(SCIENCE.PRINCIPLES) ? SCIENCE.PRINCIPLES : [];
  return list.filter((p) => isObj(p) && typeof p.title === 'string' && p.title.trim()
    && typeof p.text === 'string' && p.text.trim());
}

function speedFacts() {
  const f = isObj(SCIENCE.SPEED_FACTS) ? SCIENCE.SPEED_FACTS : {};
  const items = (Array.isArray(f.items) ? f.items : [])
    .filter((it) => isObj(it) && typeof it.text === 'string' && it.text.trim());
  return { summary: typeof f.summary === 'string' ? f.summary.trim() : '', items };
}

// Abzeichen "Belege: stark|mittel|begrenzt".
export function strengthBadge(strength) {
  const s = STRENGTH[strength] ? strength : null;
  if (!s) return null;
  return h('span', { class: 'tpo-badge', 'data-strength': s, title: STRENGTH[s].help }, STRENGTH[s].label);
}

// Erster Satz eines Textes (Abkürzungen wie "z. B." oder "et al." trennen nicht).
export function firstSentence(text) {
  const t = String(text || '').trim();
  // Einzelbuchstabe mit Punkt ("z." in "z. B.") oder bekannte Abkürzung am Ende: kein Satzende.
  const abbr = /(?:^|[\s(])(?:[A-Za-zÄÖÜäöü]|ca|bzw|Nr|vgl|al|etc|evtl|ggf|usw|Abb)\.$/;
  const re = /[.!?](?=\s+[A-ZÄÖÜ0-9"(])/g;
  let m;
  while ((m = re.exec(t))) {
    const head = t.slice(0, m.index + 1);
    if (abbr.test(head) || /\d\.$/.test(head)) continue;
    return head;
  }
  return t;
}

// "Baddeley & Longman (1978), Ergonomics 21(8); Donovan ..." -> "Baddeley & Longman (1978) und weitere"
export function shortSource(source) {
  const s = String(source || '').trim();
  if (!s) return '';
  const parts = s.split(';').map((x) => x.trim()).filter(Boolean);
  const first = parts[0] || s;
  const m = first.match(/^(.*?\(\d{4}[a-z]?\))/);
  const head = m ? m[1] : first;
  return parts.length > 1 ? `${head} und weitere` : head;
}

function monthYear(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  try { return d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }); } catch { return `${d.getMonth() + 1}/${d.getFullYear()}`; }
}
const monthKey = (d) => `${d.getFullYear()}-${d.getMonth()}`;

function hoursText(min) {
  const hrs = Math.max(0, num(min)) / 60;
  if (hrs < 1) return 'weniger als eine Stunde';
  if (hrs < 10) return `etwa ${nf(Math.round(hrs * 2) / 2)} Stunden`;
  return `etwa ${nf(Math.round(hrs))} Stunden`;
}

function safeProjection(state, history) {
  return safe(() => projection(state, history), null);
}

// Punkt bestimmt den Trend (ältere Prognose-Objekte ohne inFit: alles außer Ausreißern).
const inTrend = (q) => (typeof q.inFit === 'boolean' ? q.inFit : !q.outlier);

// Grobe Spanne der Schätzung: Steigung b ± Unsicherheit, die Trendlinie bleibt durch den
// Schwerpunkt der verwendeten Punkte (so verhält sich eine Ausgleichsgerade auf log-log).
// Der reine Standardfehler der Steigung wäre viel zu eng: Er schrumpft mit jedem Test, kennt aber
// weder die Unsicherheit des Modells (Potenz- oder Exponentialgesetz, Heathcote et al. 2000) noch
// zusammenhängende Tagesform. Deshalb mindestens ±20 % von b (mindestens ±0,06) oder 2 SE, je
// nachdem, was größer ist; schon ±0,1 bei b ändert die nötige Übungszeit etwa um den Faktor 2.
const RANGE_REL = 0.2;
const RANGE_MIN = 0.06;
export function projectionRange(p, now = new Date()) {
  if (!isObj(p) || p.status !== 'ok' || !(num(p.a) > 0) || !(num(p.b) > 0) || !(num(p.goal) > 0)) return null;
  const pts = (Array.isArray(p.points) ? p.points : []).filter((q) => isObj(q) && inTrend(q) && num(q.min) > 0 && num(q.wpm) > 0);
  const n = pts.length;
  if (n < 3) return null;
  const xs = pts.map((q) => Math.log(num(q.min)));
  const ys = pts.map((q) => Math.log(num(q.wpm)));
  const mx = xs.reduce((a, x) => a + x, 0) / n;
  const my = ys.reduce((a, y) => a + y, 0) / n;
  const lnA = Math.log(num(p.a));
  const b = num(p.b);
  let sxx = 0, sse = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    const r = ys[i] - (lnA + b * xs[i]);
    sse += r * r;
  }
  if (!(sxx > 1e-9)) return null;
  const se = Math.sqrt(sse / (n - 2) / sxx);
  const half = Math.max(2 * (Number.isFinite(se) ? se : 0), RANGE_REL * b, RANGE_MIN);
  const freq = clamp(num(p.perWeek) / 7 || 1, 1 / 7, 1);
  const mpd = Math.max(5, num(p.minutesPerDay) || 15);
  const daysFor = (bb) => {
    if (!(bb > 0.02)) return Infinity;
    const gm = Math.exp(mx + (Math.log(num(p.goal)) - my) / bb);
    if (!Number.isFinite(gm)) return Infinity;
    const need = Math.max(0, gm - num(p.curMin));
    const pd = need > 0 ? Math.ceil(need / mpd) : 0;
    const d = pd > 0 ? Math.ceil(pd / freq) : 0;
    return d > 3 * 365 ? Infinity : d;
  };
  const toDate = (d) => {
    if (!Number.isFinite(d)) return null;
    const x = new Date(now.getTime());
    x.setHours(12, 0, 0, 0);
    x.setDate(x.getDate() + d);
    return x;
  };
  return { se, half, early: toDate(daysFor(b + half)), late: toDate(daysFor(b - half)) };
}

// Ein Satz für die Startseite (Karte "Dein Weg zu 100 WPM").
export function projectionLine(p, phase) {
  if (!isObj(p)) return 'Ab Einheit 4 misst ein täglicher 1-Minuten-Test dein Tempo.';
  const goal = num(p.goal) || MILESTONE_WPM;
  switch (p.status) {
    case 'reached': return 'Über 150 WPM. Das schaffen nur sehr wenige.';
    case 'slow': return p.reason === 'far'
      ? `Dein Tempo steigt. Bei deiner bisherigen Übungszeit läge ${goal} WPM laut Trend aber mehr als drei Jahre entfernt; mehr Minuten am Tag verkürzen das.`
      : 'Dein Trend ist gerade flach. Das ist normal und kann sich wieder ändern.';
    case 'ok': {
      if (!num(p.days)) return `Laut Trend bist du nah an ${goal} WPM. Ein guter Test kann es zeigen.`;
      const when = monthYear(p.date instanceof Date ? p.date : new Date(p.date));
      const rough = phase === 'course' || p.mixed || p.confidence === 'low' ? 'Sehr grobe Schätzung' : 'Grobe Schätzung';
      return when ? `${rough}: ${goal} WPM etwa im ${when}, wenn du so weiterübst wie bisher.` : 'Grobe Schätzung auf der Tempo-Seite.';
    }
    default: {
      const tests = (p.points || []).length;
      if (!tests && num(p.needTests) >= 5) return 'Ab Einheit 4 misst ein täglicher 1-Minuten-Test dein Tempo. Daraus entsteht deine Kurve.';
      if (p.tooSoon) return 'Noch zu früh für ein Datum. Der Trend wird mit jeder Woche genauer.';
      if (p.mixed && !num(p.needTests) && !num(p.needDays)) return 'Ein Datum gibt es erst mit Tests, die alle Buchstaben enthalten (ab Einheit 17). Bis dahin zeigt die Kurve deinen Fortschritt.';
      return 'Noch ein paar Tests an verschiedenen Tagen, dann gibt es eine erste Schätzung.';
    }
  }
}

// Ø Überlappung (Rollover) der letzten Tests, nur aus Tests mit verwertbaren Messwerten.
export function rolloverAvg(state) {
  const tests = isObj(state) && isObj(state.tempo) && Array.isArray(state.tempo.tests) ? state.tempo.tests : [];
  const vals = tests.filter((t) => isObj(t) && typeof t.rollover === 'number' && Number.isFinite(t.rollover))
    .slice(-ROLLOVER_TESTS).map((t) => clamp(t.rollover, 0, 1));
  if (!vals.length) return { value: null, n: 0 };
  return { value: vals.reduce((a, v) => a + v, 0) / vals.length, n: vals.length };
}

// Zeichen, die schon gelernt sind (nach dem Kurs: alles bis Einheit 21).
export function knownChars(state) {
  if (safe(() => courseDone(state), false)) return charsUpToUnit(TEMPO_UNIT);
  const lessons = isObj(state) && isObj(state.lessons) ? state.lessons : {};
  let top = 1;
  for (const l of LESSONS) {
    const p = lessons[l.id];
    if (isObj(p) && num(p.stars) >= 1 && l.unitIndex > top && l.unitIndex <= TEMPO_UNIT) top = l.unitIndex;
  }
  return charsUpToUnit(top);
}

// Zur Tempo-Seite springen, optional zu einem Abschnitt (z. B. 'tpo-principles').
export function openTempo(anchor) {
  pendingAnchor = typeof anchor === 'string' && anchor ? anchor : null;
  go('tempo');
}

/* ------------------------------------------------------------------ */
/* Diagramm                                                            */
/* ------------------------------------------------------------------ */

function niceStep(range, maxTicks, steps) {
  for (const s of steps) if (range / s <= maxTicks) return s;
  const last = steps[steps.length - 1];
  return last * Math.ceil(range / maxTicks / last);
}

function swatch(kind) {
  const line = kind === 'dot'
    ? svg('circle', { class: 'dot', cx: 11, cy: 5, r: 3.5 })
    : svg('line', {
      class: kind, x1: 1, x2: 21, y1: 5, y2: 5,
      'stroke-dasharray': kind.includes('tpo-ext') ? '6 4' : null,
    });
  return svg('svg', {
    class: 'chart tpo-swatch', width: 22, height: 10, viewBox: '0 0 22 10', 'aria-hidden': 'true',
    style: 'width:22px;height:10px;display:inline-block;vertical-align:middle;margin-right:6px;flex:none',
  }, line);
}

function stopChart() {
  if (chartObserver) { chartObserver.disconnect(); chartObserver = null; }
  if (chartLeave) { chartLeave.disconnect(); chartLeave = null; }
  if (chartFrame) { cancelAnimationFrame(chartFrame); chartFrame = 0; }
}

function drawProjection(wrap, p, width) {
  const pts = (Array.isArray(p.points) ? p.points : []).filter((q) => isObj(q) && num(q.min) > 0 && num(q.wpm) > 0);
  if (!pts.length) { wrap.textContent = ''; return; }
  const W = Math.max(280, Math.round(width));
  const narrow = W < 520;
  const H = narrow ? 230 : 270;
  const M = { l: 40, r: 14, t: 24, b: 30 };
  const pw = W - M.l - M.r;
  const ph = H - M.t - M.b;
  const base = M.t + ph;

  const a = num(p.a);
  const b = Number(p.b);
  const fit = a > 0 && p.b !== null && Number.isFinite(b);
  const curve = (m) => a * Math.pow(m, b);
  const firstMin = Math.min(...pts.map((q) => q.min));
  const lastMin = Math.max(...pts.map((q) => q.min));
  const now = Math.max(num(p.curMin), lastMin, 1);
  const goal = num(p.goal) || MILESTONE_WPM;
  const goalMin = num(p.goalMin);

  // Verlängerung: bis zum Ziel (höchstens bis zum 8-Fachen der bisherigen Übungszeit).
  let extEnd = 0;
  let capped = false;
  if (fit && p.status === 'ok' && goalMin > now) {
    extEnd = Math.min(goalMin, now * MAX_STRETCH);
    capped = goalMin > now * MAX_STRETCH;
  } else if (fit && (p.status === 'slow' || p.status === 'ok' || p.status === 'reached')) {
    extEnd = now * (p.status === 'slow' ? 1.5 : 1.15);
  }
  const xMax = Math.max(10, (extEnd || now) * 1.04);

  let yData = goal;
  for (const q of pts) yData = Math.max(yData, q.wpm);
  if (fit) yData = Math.max(yData, Math.min(curve(extEnd || now), goal * 1.3));
  const yStep = niceStep(yData * 1.06, narrow ? 5 : 6, [5, 10, 20, 25, 50]);
  const yTop = Math.ceil((yData * 1.06) / yStep) * yStep;
  const xAt = (m) => M.l + pw * clamp(m / xMax, 0, 1);
  const yAt = (w) => M.t + ph * (1 - clamp(w / yTop, 0, 1));

  const minW = Math.min(...pts.map((q) => q.wpm));
  const maxW = Math.max(...pts.map((q) => q.wpm));
  const label = pts.length === 1
    ? `Fortschrittskurve: ein Tageswert mit ${nf(maxW)} WPM nach ${hoursText(lastMin)} Übung.`
    : `Fortschrittskurve: ${pts.length} Tageswerte zwischen ${nf(minW)} und ${nf(maxW)} WPM, Ziel ${goal} WPM.`;
  const root = svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });

  // Gitter und y-Achse (WPM).
  const grid = svg('g', { class: 'grid' });
  const axis = svg('g', {});
  for (let v = 0; v <= yTop + 1e-9; v += yStep) {
    const y = Math.round(yAt(v)) + 0.5;
    grid.appendChild(svg('line', { x1: M.l, x2: W - M.r, y1: y, y2: y }));
    axis.appendChild(svg('text', { x: M.l - 8, y, dy: '0.32em', 'text-anchor': 'end' }, nf(v)));
  }
  axis.appendChild(svg('text', { x: 4, y: 12, 'text-anchor': 'start' }, 'WPM'));

  // x-Achse: Übungszeit (Minuten bzw. Stunden), maßstäblich ab 0.
  const hours = xMax / 60;
  const maxTicks = narrow ? 4 : 6;
  let tick;
  let fmt;
  if (hours <= 2) {
    tick = niceStep(xMax, maxTicks, [5, 10, 15, 20, 30, 60]);
    fmt = (m) => `${nf(Math.round(m))} Min`;
  } else {
    tick = niceStep(hours, maxTicks, [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500]) * 60;
    fmt = (m) => `${nf(Math.round((m / 60) * 10) / 10)} Std`;
  }
  for (let m = 0; m <= xMax + 1e-6; m += tick) {
    const x = xAt(m);
    const anchor = m === 0 ? 'start' : (W - M.r - x < 22 ? 'end' : 'middle');
    axis.appendChild(svg('text', { x: r1(m === 0 ? M.l : x), y: H - 8, 'text-anchor': anchor }, fmt(m)));
    if (m > 0) grid.appendChild(svg('line', { x1: r1(x), x2: r1(x), y1: base, y2: base + 4 }));
  }
  root.appendChild(grid);

  // Ziel-Linie.
  const gy = r1(yAt(goal));
  root.appendChild(svg('line', { class: 'acc tpo-goal', x1: M.l, x2: W - M.r, y1: gy, y2: gy, 'stroke-dasharray': '3 4' }));

  // Trend (durchgezogen) und Verlängerung (gestrichelt).
  const pathFor = (x0, x1) => {
    const N = 64;
    let d = '';
    for (let i = 0; i <= N; i++) {
      const m = x0 + ((x1 - x0) * i) / N;
      d += `${i ? 'L' : 'M'}${r1(xAt(m))} ${r1(yAt(curve(m)))} `;
    }
    return d.trim();
  };
  if (fit && now > firstMin) {
    root.appendChild(svg('path', { class: 'apm', d: pathFor(firstMin, now), fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  }
  if (fit && extEnd > now) {
    root.appendChild(svg('path', { class: 'apm tpo-ext', d: pathFor(now, extEnd), fill: 'none', 'stroke-dasharray': '6 5', 'stroke-linecap': 'round' }));
    // Markierung "heute" am Übergang.
    const nx = Math.round(xAt(now)) + 0.5;
    root.appendChild(svg('g', { class: 'grid' }, svg('line', { class: 'tpo-now', x1: nx, x2: nx, y1: M.t, y2: base, 'stroke-dasharray': '2 3' })));
    root.appendChild(svg('text', { x: nx, y: M.t - 6, 'text-anchor': nx > W - M.r - 30 ? 'end' : 'middle' }, 'heute'));
  }

  // Punkte (je Tag der erste Test); was nicht zum Trend zählt, ist hohl: Ausreißer und, sobald
  // es genug Tests mit allen Buchstaben gibt, die frühen Kurs-Tests mit wenigen Tasten.
  const rad = pts.length > 40 ? 2.5 : pts.length > 15 ? 3 : 3.5;
  const dots = svg('g', {});
  for (const q of pts) {
    const d = new Date(num(q.t));
    const when = Number.isNaN(d.getTime()) ? '' : `${d.toLocaleDateString('de-DE')}: `;
    const hollow = fit && !inTrend(q);
    const why = !hollow ? '' : q.outlier ? ' (Ausreißer, nicht im Trend)' : ' (Kurs-Test mit wenigen Tasten, nicht im Trend)';
    dots.appendChild(svg('circle', {
      class: hollow ? 'dot tpo-out' : 'dot', cx: r1(xAt(q.min)), cy: r1(yAt(q.wpm)), r: rad,
    }, svg('title', {}, `${when}${nf(q.wpm)} WPM nach ${hoursText(q.min)} Übung${why}`)));
  }
  root.appendChild(dots);

  // Beschriftungen: Ziel, letzter Wert, ggf. Ziel außerhalb des Bilds.
  const last = pts.reduce((x, q) => (num(q.t) > num(x.t) ? q : x), pts[0]);
  const lx = xAt(last.min);
  const ly = yAt(last.wpm);
  const lAnchor = lx - M.l < 16 ? 'start' : (W - M.r - lx < 16 ? 'end' : 'middle');
  root.appendChild(svg('text', { class: 'tpo-lbl', x: r1(lx), y: r1(Math.max(12, ly - 9)), 'text-anchor': lAnchor }, nf(last.wpm)));
  root.appendChild(svg('text', { class: 'tpo-lbl', x: M.l + 6, y: r1(gy - 6), 'text-anchor': 'start' }, `Ziel ${nf(goal)} WPM`));
  if (capped) {
    const ey = yAt(curve(extEnd));
    root.appendChild(svg('text', { class: 'tpo-lbl', x: W - M.r, y: r1(clamp(ey + 16, M.t + 12, base - 4)), 'text-anchor': 'end' },
      `Ziel erst bei ca. ${nf(Math.round(goalMin / 60))} Std`));
  }
  root.appendChild(axis);

  wrap.textContent = '';
  wrap.appendChild(root);
}

/* ------------------------------------------------------------------ */
/* Abschnitte                                                          */
/* ------------------------------------------------------------------ */

function kpi(label, value, sub, extra) {
  return h('div', { class: 'kpi' },
    h('span', { class: 'label', text: label }),
    h('b', { class: 'num', text: value }),
    sub ? h('span', { class: 'muted', text: sub }) : null,
    extra || null);
}

function bar(part, whole, label) {
  const w = whole > 0 ? clamp(part / whole, 0, 1) : 0;
  return h('div', {
    class: 'goal-bar', role: 'progressbar', 'aria-label': label,
    'aria-valuemin': 0, 'aria-valuemax': Math.round(whole), 'aria-valuenow': Math.round(Math.min(part, whole)),
  }, h('i', { style: { width: `${(w * 100).toFixed(1)}%` } }));
}

function statusPanel(ctx) {
  const { cur, best, level, testsCount, roll } = ctx;
  const curSub = testsCount ? `Ø letzte ${Math.min(5, testsCount)} ${testsCount === 1 ? 'Test' : 'Tests'}` : (cur ? 'geschätzt aus deinen Übungen' : 'noch keine Messung');
  const rollText = roll.value === null ? 'noch keine Messung' : `Ø ${roll.n === 1 ? 'letzter Test' : `letzte ${roll.n} Tests`}`;

  const next = ctx.next;
  const bars = h('div', { class: 'tpo-bars' });
  if (next) {
    let note;
    if (!cur) note = 'Noch kein Tempo gemessen';
    else if (cur >= next.wpm) note = `Du: ${nf(cur)} WPM. Das Tempo reicht, jetzt zählt ein Test mit mindestens ${pct(next.acc)} Genauigkeit.`;
    else note = `Du: ${nf(cur)} von ${nf(next.wpm)} WPM`;
    bars.appendChild(h('div', { class: 'tpo-bar' },
      h('span', {}, h('b', {}, `Nächste Stufe: ${nf(next.wpm)} WPM`), ` bei mindestens ${pct(next.acc)} Genauigkeit`),
      bar(cur, next.wpm, `Tempo bis Stufe ${next.n}`),
      h('span', { class: 'muted num' }, note)));
  }
  if (best < MILESTONE_WPM) {
    bars.appendChild(h('div', { class: 'tpo-bar' },
      h('span', {}, h('b', {}, 'Meilenstein: 100 WPM'), ' (500 Anschläge pro Minute)'),
      bar(cur, MILESTONE_WPM, 'Tempo bis 100 WPM'),
      h('span', { class: 'muted num' }, `${nf(cur)} von 100 WPM`)));
  }

  return h('section', { class: 'panel tpo-stack', 'aria-label': 'Dein Tempo' },
    h('div', { class: 'kpis tpo-kpis' },
      kpi('Aktuelles Tempo', `${nf(cur)} WPM`, curSub),
      kpi('Bestwert', `${nf(best)} WPM`, best ? 'im 1-Minuten-Test' : 'noch kein Test'),
      kpi('Stufen', `${nf(level)} / ${LEVELS.length}`, level ? 'geschafft' : 'noch keine geschafft'),
      kpi('Überlappung', roll.value === null ? '–' : pct(roll.value), rollText)),
    h('p', { class: 'muted tpo-explain' },
      h('b', {}, 'Überlappung (Rollover): '),
      'Anteil der Anschläge, bei denen du die nächste Taste schon drückst, bevor die vorige losgelassen ist. ',
      'In einer großen Studie lag der Durchschnitt bei etwa 25 %, die meisten der Schnellsten bei 40 bis 70 %, die Langsamsten unter 10 %. ',
      'Das entsteht mit der Übung von selbst; du musst es nicht erzwingen.',
      roll.value === null ? ' Auf manchen Geräten (z. B. am iPad) kommen dafür nicht immer verwertbare Messwerte an.' : ''),
    bars.childNodes.length ? bars : null);
}

function ladderPanel(ctx) {
  const { level } = ctx;
  const nextN = level < LEVELS.length ? level + 1 : 0;
  const cells = LEVELS.map((lv) => {
    const state = lv.n <= level ? 'passed' : lv.n === nextN ? 'next' : 'open';
    const status = state === 'passed' ? 'geschafft' : state === 'next' ? 'als Nächstes' : 'offen';
    return h('li', {
      class: 'tpo-lvl', 'data-state': state,
      'data-milestone': lv.milestone ? '1' : null,
      'data-elite': lv.wpm >= ELITE_WPM ? '1' : null,
      title: `Stufe ${lv.n}: ${lv.wpm} WPM bei mindestens ${pct(lv.acc)} Genauigkeit (${status})`,
      'aria-label': `Stufe ${lv.n}: ${lv.wpm} WPM, ${status}${lv.milestone ? ', Meilenstein' : ''}`,
    },
      h('span', { class: 'tpo-lvl-n' }, `Stufe ${lv.n}`),
      h('b', {}, nf(lv.wpm)),
      h('span', { class: 'tpo-lvl-tag' }, lv.milestone ? 'Meilenstein' : state === 'passed' ? 'geschafft' : lv.wpm >= ELITE_WPM ? 'Spitze' : 'WPM'));
  });

  const text = level >= LEVELS.length
    ? 'Alle 24 Stufen geschafft. Der tägliche Test hält dein Tempo im Blick.'
    : `Eine Stufe schaffst du mit einem 1-Minuten-Test im Tagesplan: Tempo erreicht bei mindestens ${pct(PASS_ACC)} Genauigkeit, ab 100 WPM ${pct(PASS_ACC_HIGH)}. `
      + `Stufen zählen ab Einheit ${LEVEL_FROM_UNIT}, wenn alle Buchstaben im Text vorkommen.`;

  return h('section', { class: 'panel tpo-stack', 'aria-label': 'Stufenleiter' },
    h('div', { class: 'tpo-panel-head' },
      h('h2', {}, 'Stufenleiter'),
      h('span', { class: 'muted num' }, `35 bis 150 WPM · ${nf(level)} von ${LEVELS.length} geschafft`)),
    h('p', { class: 'muted tpo-explain' }, text),
    h('ol', { class: 'tpo-ladder' }, cells),
    h('p', { class: 'muted tpo-explain' },
      `Ab etwa ${ELITE_WPM} WPM beginnt der Spitzenbereich: Dort ist man selbst unter Leuten, die gern und viel tippen, ganz vorne.`));
}

function projectionTexts(p, ctx) {
  const lines = [];
  const add = (t, cls = '') => lines.push(h('p', { class: cls || null }, t));
  const goal = num(p.goal) || MILESTONE_WPM;
  if (num(p.best) >= MILESTONE_WPM && goal > MILESTONE_WPM && p.status !== 'reached') {
    add(`100 WPM hast du schon geschafft. Nächstes Ziel: ${goal} WPM.`, 'tpo-proj-main');
  }
  if (p.status === 'reached') {
    add('Über 150 WPM. Das schaffen nur sehr wenige. Die Kurve zeigt deinen Weg dorthin.', 'tpo-proj-main');
  } else if (p.status === 'slow' && p.reason === 'far') {
    add(`Dein Tempo steigt. Bei zuletzt ${nf(p.minutesPerDay)} Minuten Tippzeit an ${nf(p.perWeek)} Tagen pro Woche läge ${goal} WPM laut Trend aber mehr als drei Jahre entfernt. Ein Datum so weit in der Zukunft wäre nur geraten.`, 'tpo-proj-main');
    add('Mehr Minuten am Tag oder mehr Übungstage pro Woche verkürzen den Weg. Wie schnell es wirklich geht, ist von Mensch zu Mensch sehr verschieden.', 'muted');
  } else if (p.status === 'slow') {
    add('Dein Trend ist gerade flach. Das ist normal und kann sich wieder ändern: Phasen ohne sichtbaren Fortschritt gehören zum Lernen. Ein Datum wäre jetzt nicht sinnvoll.', 'tpo-proj-main');
    add('Bleib bei deinem Tagesplan. Die Übungen zu deinen langsamsten Buchstabenfolgen setzen genau dort an, wo es noch hakt.', 'muted');
  } else if (p.status === 'ok') {
    const when = monthYear(p.date instanceof Date ? p.date : new Date(p.date));
    if (!num(p.days)) {
      add(`Laut deinem Trend bist du schon nah an ${goal} WPM. Ein guter Test kann es zeigen.`, 'tpo-proj-main');
    } else {
      add(`Wenn du so weiterübst wie bisher, könntest du ${goal} WPM etwa im ${when} erreichen.`, 'tpo-proj-main');
      const r = projectionRange(p);
      if (r && r.early && r.late && monthKey(r.early) !== monthKey(r.late)) {
        add(`Grobe Spanne: etwa ${monthYear(r.early)} bis ${monthYear(r.late)}. Auch das ist nur eine Schätzung, kein sicherer Rahmen.`);
      } else if (r && r.early && !r.late) {
        add(`Grobe Spanne: frühestens etwa im ${monthYear(r.early)}, das späte Ende ist offen (mehr als drei Jahre).`);
      }
      add(`Laut Trend brauchst du dafür noch ${hoursText(p.minutesNeeded)} Übung, bei zuletzt ${nf(p.minutesPerDay)} Minuten Tippzeit an ${nf(p.perWeek)} Tagen pro Woche.`, 'muted');
    }
    const conf = p.confidence === 'high'
      ? 'Sicherheit: vergleichsweise gut. Trotzdem nur eine Schätzung.'
      : p.confidence === 'medium'
        ? 'Sicherheit: mittel. Mit jeder Woche wird der Trend genauer.'
        : 'Sicherheit: gering. Es gibt noch wenige Messpunkte, oder die Schätzung reicht weit in die Zukunft.';
    add(conf, 'muted tpo-conf');
  } else {
    const points = (p.points || []).length;
    if (!points && num(p.needTests) >= 5) {
      add('Noch keine Tests. Ab Einheit 4 gehört zu deinem Tagesplan ein 1-Minuten-Test. Aus diesen Werten entsteht hier deine Kurve.', 'tpo-proj-main');
    } else if (p.tooSoon) {
      add('Noch zu früh für ein Datum: Seit deinem ersten Test mit allen Buchstaben muss sich deine Übungszeit erst etwa verdoppeln, sonst wäre jede Schätzung reines Raten. Der Trend wird mit jeder Woche genauer.', 'tpo-proj-main');
    } else if (p.mixed && !num(p.needTests) && !num(p.needDays)) {
      add('Ein Datum für 100 WPM gibt es erst mit Tests, die alle Buchstaben enthalten (ab Einheit 17), und wenn sich deine Übungszeit seitdem etwa verdoppelt hat.', 'tpo-proj-main');
      add('Im Kurs steigt dein Tempo schnell, weil jede Einheit neue Tasten vertrauter macht und die Texte sich ändern. Daraus auf 100 WPM zu schließen, wäre viel zu optimistisch. Die Kurve zeigt trotzdem schon, wie du vorankommst.', 'muted');
    } else if (!num(p.needTests) && points >= 3) {
      add('Noch etwas Geduld: Deine Messungen liegen zeitlich noch zu nah beieinander. Mit jeder Woche Übung wird der Trend genauer.', 'tpo-proj-main');
    } else {
      const tests = num(p.needTests);
      const days = num(p.needDays);
      const tt = tests === 1 ? 'einen Test' : `${nf(tests)} Tests`;
      const dd = days === 1 ? 'einem weiteren Tag' : `${nf(days)} weiteren Tagen`;
      let need;
      if (tests && days) need = `noch ${tt}, verteilt auf mindestens ${days === 1 ? 'einen weiteren Tag' : `${nf(days)} weitere Tage`}`;
      else if (tests) need = `noch ${tt}`;
      else need = `noch Tests an ${dd}`;
      add(`Für eine erste Schätzung fehlen ${need}.`, 'tpo-proj-main');
    }
  }
  if (p.status !== 'reached') {
    if (!p.mixed && ctx.phase === 'course' && (p.points || []).length) {
      add('Deine Tests enthalten noch nicht alle Tasten. Mit jeder neuen Einheit ändert sich der Text, deshalb ist jede Schätzung jetzt besonders grob.', 'muted tpo-conf');
    }
    add('Prognosen sind Schätzungen aus deinen eigenen Tests, kein Versprechen. Lernkurven einzelner Menschen verlaufen oft anders als der Durchschnitt.', 'muted tpo-conf');
  }
  return lines;
}

function projectionPanel(p, ctx) {
  const panel = h('section', { class: 'panel tpo-stack', id: 'tpo-projection', 'aria-label': 'Prognose' });
  panel.appendChild(h('div', { class: 'tpo-panel-head' },
    h('h2', {}, 'Prognose'),
    h('span', { class: 'muted' }, 'Schätzung aus deinen 1-Minuten-Tests')));
  if (!p) {
    panel.appendChild(h('p', { class: 'muted' }, 'Die Prognose konnte gerade nicht berechnet werden.'));
    return { panel, mount() {} };
  }
  const pts = (p.points || []).filter((q) => isObj(q) && num(q.min) > 0 && num(q.wpm) > 0);
  let wrap = null;
  if (pts.length) {
    const hasFit = num(p.a) > 0 && p.b !== null;
    panel.appendChild(h('div', { class: 'legend tpo-legend' },
      h('span', {}, swatch('dot'), 'Erster Test des Tages'),
      hasFit ? h('span', {}, swatch('apm'), 'Trend') : null,
      hasFit && p.status !== 'need-data' ? h('span', {}, swatch('apm tpo-ext'), 'Verlängerung (Schätzung)') : null,
      h('span', {}, swatch('acc tpo-goal'), 'Ziel')));
    wrap = h('div', { class: 'tpo-chart' });
    panel.appendChild(wrap);
    panel.appendChild(h('p', { class: 'muted tpo-explain' },
      `Waagerecht: deine gesamte Übungszeit (bisher ${hoursText(p.curMin)}). Senkrecht: WPM im 1-Minuten-Test, je Tag der erste Test. `
      + 'Die Trendkurve nimmt an, dass dein Fortschritt dem Potenzgesetz des Übens folgt: am Anfang schnell, später langsamer.'));
  }
  panel.appendChild(h('div', { class: 'tpo-proj-text' }, projectionTexts(p, ctx)));

  function mount() {
    stopChart();
    if (!wrap) return;
    let lastW = -1;
    const draw = () => {
      chartFrame = 0;
      if (!wrap.isConnected) { stopChart(); return; }
      const w = Math.round(wrap.clientWidth);
      if (w <= 0) {
        if (lastW < 0) { lastW = 0; drawProjection(wrap, p, 640); }
        return;
      }
      if (Math.abs(w - lastW) < 2) return;
      lastW = w;
      drawProjection(wrap, p, w);
    };
    draw();
    if (typeof ResizeObserver === 'function') {
      chartObserver = new ResizeObserver(() => { if (!chartFrame) chartFrame = requestAnimationFrame(draw); });
      chartObserver.observe(wrap);
      const host = view();
      if (host && typeof MutationObserver === 'function') {
        chartLeave = new MutationObserver(() => { if (!wrap.isConnected) stopChart(); });
        chartLeave.observe(host, { childList: true });
      }
    }
  }
  return { panel, mount };
}

function startBigramPractice(list) {
  const state = store.state || {};
  const chars = knownChars(state);
  const make = () => {
    const t = safe(() => bigramDrill(isObj(store.state.bigrams) ? store.state.bigrams : {}, chars, DRILL_LENGTH), '');
    return t || '';
  };
  const text = make();
  if (!text) { toast('Für diese Übung gibt es gerade keinen Text.'); return; }
  const focus = list.slice(0, 4).map((e) => e.bg);
  try {
    runTyping({
      title: 'Buchstabenfolgen',
      subtitle: 'Gezielt üben',
      text,
      note: focus.length ? `Im Fokus: ${focus.join(', ')}. Echte Wörter und kurze Muster damit. Gleichmäßig bleiben, nicht hetzen.` : undefined,
      kind: 'bigram',
      chars,
      regenerate: make,
      primaryUnit: 'wpm',
      guides: safe(() => shouldFade(store.state, chars), false) ? 'fade' : 'full',
      onBack: () => go('tempo'),
    });
  } catch (e) {
    console.error(e);
    toast('Die Übung konnte gerade nicht starten. Versuch es noch einmal.');
    go('tempo');
  }
}

function bigramPanel(ctx) {
  const state = store.state || {};
  const bigrams = isObj(state.bigrams) ? state.bigrams : {};
  const chars = ctx.chars;
  const all = safe(() => slowBigrams(bigrams, chars, 1000), []).filter((e) => [...e.bg].every(isLetter));
  const list = all.slice(0, BIGRAM_SHOW);
  const panel = h('section', { class: 'panel tpo-stack', 'aria-label': 'Langsamste Buchstabenfolgen' },
    h('h2', {}, 'Langsamste Buchstabenfolgen'));
  if (!list.length) {
    panel.appendChild(h('p', { class: 'muted' },
      'Noch zu wenige Daten. Nach ein paar Übungen mit Wörtern siehst du hier, bei welchen Buchstabenpaaren du am längsten brauchst oder dich am häufigsten vertippst.'));
    return panel;
  }
  const sorted = all.map((e) => e.msPer).sort((x, y) => x - y);
  const med = sorted.length ? sorted[sorted.length >> 1] : 0;
  panel.appendChild(h('p', { class: 'muted tpo-explain' },
    'Gemessen wird die Zeit vom ersten zum zweiten Buchstaben. Ganz oben stehen Folgen, die deutlich länger dauern als deine anderen oder oft danebengehen. Eine schnelle Folge kann also wegen ihrer Fehler in der Liste stehen.',
    med ? ` Dein typischer Wert (Median): ${nf(med)} ms.` : ''));
  panel.appendChild(h('ul', { class: 'tpo-bgs' }, list.map((e) => h('li', {
    class: 'tpo-bg',
    'aria-label': `${e.bg}: ${e.msPer} Millisekunden, ${Math.round(e.rate * 100)} Prozent Fehler, ${e.n} Messungen`,
  },
    h('b', {}, e.bg),
    h('span', {}, `${nf(e.msPer)} ms`),
    h('span', {}, e.rate > 0 ? `${pct(e.rate)} Fehler` : 'keine Fehler')))));
  panel.appendChild(h('div', { class: 'row' },
    h('button', { type: 'button', class: 'btn primary', onclick: () => startBigramPractice(list) }, 'Gezielt üben'),
    h('span', { class: 'muted tpo-explain' }, 'Etwa 300 Zeichen, vor allem echte Wörter.')));
  return panel;
}

function factsPanel() {
  const f = speedFacts();
  const panel = h('section', { class: 'panel tpo-stack', 'aria-label': 'Wie schnell sind 100 WPM?' },
    h('h2', {}, 'Wie schnell sind 100 WPM?'));
  if (f.summary) panel.appendChild(h('p', { class: 'tpo-proj-main' }, f.summary));
  if (f.items.length) {
    panel.appendChild(h('ul', { class: 'tpo-facts' }, f.items.map((it) => h('li', {},
      h('p', {}, it.text),
      typeof it.source === 'string' && it.source.trim() ? h('p', { class: 'tpo-src' }, `Quelle: ${it.source.trim()}`) : null))));
  }
  if (!f.summary && !f.items.length) panel.appendChild(h('p', { class: 'muted' }, 'Die Einordnung ist gerade nicht verfügbar.'));
  return panel;
}

function principlesPanel() {
  const list = principleList();
  const panel = h('section', { class: 'panel tpo-stack', id: 'tpo-principles', 'aria-label': 'Grundlagen' },
    h('h2', {}, 'Worauf Tippwerk aufbaut'),
    h('p', { class: 'muted tpo-explain' }, 'Jedes Prinzip mit Quelle und einer ehrlichen Einschätzung, wie gut die Belege sind.'),
    h('div', { class: 'tpo-strengths' },
      ['stark', 'mittel', 'begrenzt'].map((s) => h('span', { class: 'tpo-strength' }, strengthBadge(s), h('span', { class: 'muted' }, STRENGTH[s].help)))));
  if (!list.length) {
    panel.appendChild(h('p', { class: 'muted' }, 'Die Grundlagen sind gerade nicht verfügbar.'));
    return panel;
  }
  panel.appendChild(h('div', { class: 'tpo-princ-list' }, list.map((p) => h('details', { class: 'tpo-princ', id: p.id ? `tpo-p-${p.id}` : null },
    h('summary', {}, h('span', { class: 'tpo-princ-title' }, p.title), strengthBadge(p.strength)),
    h('div', { class: 'tpo-princ-body' },
      h('p', {}, p.text),
      typeof p.applied === 'string' && p.applied.trim()
        ? h('div', { class: 'tpo-applied' }, h('span', { class: 'label' }, 'So setzt Tippwerk das um'), h('p', {}, p.applied))
        : null,
      typeof p.source === 'string' && p.source.trim() ? h('p', { class: 'tpo-src' }, `Quelle: ${p.source.trim()}`) : null)))));
  return panel;
}

function scrollToAnchor(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (el.tagName === 'DETAILS') el.open = true;
  const bar = document.querySelector('.topbar');
  const offset = (bar ? bar.getBoundingClientRect().height : 0) + 12;
  const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
  try { window.scrollTo(0, top); } catch { /* egal */ }
}

/* ------------------------------------------------------------------ */
/* Seite                                                               */
/* ------------------------------------------------------------------ */

export function renderTempo() {
  setKeyHandler(null);
  stopChart();
  const anchor = pendingAnchor;
  pendingAnchor = null;

  const state = store.state || {};
  const history = Array.isArray(store.history) ? store.history : [];
  const tempo = isObj(state.tempo) ? state.tempo : {};
  const tests = Array.isArray(tempo.tests) ? tempo.tests.filter((t) => isObj(t) && num(t.wpm) > 0) : [];
  let best = Math.max(0, num(tempo.best));
  for (const t of tests) best = Math.max(best, num(t.wpm));
  const phase = safe(() => courseDone(state), false) ? 'tempo' : 'course';
  const ctx = {
    phase,
    cur: Math.max(0, Math.round(safe(() => currentWpm(state, history), 0))),
    best: Math.round(best),
    level: clamp(Math.floor(num(tempo.level)), 0, LEVELS.length),
    next: safe(() => nextLevel(state), null),
    testsCount: tests.length,
    roll: rolloverAvg(state),
    chars: knownChars(state),
  };
  const proj = safeProjection(state, history);

  const head = h('header', { class: 'tpo-head' },
    h('div', { class: 'tpo-head-row' },
      h('h1', {}, 'Weg zu 100 WPM'),
      h('button', { type: 'button', class: 'btn', onclick: () => go('heute') }, 'Zum heutigen Training')),
    h('p', { class: 'muted tpo-lead' },
      phase === 'tempo'
        ? 'Hier siehst du dein Tempo, deine Stufen und eine ehrliche Schätzung, wie es weitergehen könnte. Keine Garantie, aber nachvollziehbar gerechnet.'
        : 'Erst kommt der Kurs mit allen Tasten, danach die Tempo-Phase mit Stufen bis 150 WPM. Hier siehst du schon jetzt, wo du stehst.'),
    h('p', { class: 'muted tpo-explain' }, 'WPM heißt Wörter pro Minute. Ein Wort zählt als 5 Anschläge, und nur richtige Zeichen zählen.'));

  const chart = projectionPanel(proj, ctx);
  const frag = document.createDocumentFragment();
  frag.append(
    head,
    statusPanel(ctx),
    ladderPanel(ctx),
    chart.panel,
    h('div', { class: 'grid-auto tpo-split' }, bigramPanel(ctx), factsPanel()),
    principlesPanel());
  setView(frag);
  chart.mount();
  if (anchor) {
    try { requestAnimationFrame(() => scrollToAnchor(anchor)); } catch { scrollToAnchor(anchor); }
  }
}
