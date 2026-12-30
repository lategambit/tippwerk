// Statistik: Kennzahlen, Verlauf (SVG), Fehler-Heatmap, schwächste Tasten, letzte Übungen.
// Das Diagramm wird in echter Pixelbreite gezeichnet (viewBox = gemessene Breite), damit die
// Beschriftung auf dem Handy genauso lesbar bleibt wie am PC. Farben kommen nur aus .chart-Klassen.
import { h, setView, nf, pct, fmtClock, fmtDuration } from './ui.js';
import { store } from './storage.js';
import { go } from './router.js';
import { setKeyHandler } from './input.js';
import { createKeyboard, detectPlatform } from './keyboard.js';
import { summary, keyRates, weakestKeys } from './stats.js';
import { lessonById, unitById } from './course.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CHART_COUNT = 40;
const RECENT_COUNT = 15;
const WEAK_COUNT = 8;
const WEAK_MIN_TRIES = 8;          // wie in weakestKeys
const ACC_MIN = 0.8;               // zweite Skala: 80 bis 100 %
const ACC_SPAN = 0.2;

const KIND_TITLES = {
  tempo: 'Tempotest', weakness: 'Schwächen-Training', free: 'Zufälliger Text', own: 'Eigener Text',
  frei: 'Freies Üben', lesson: 'Lektion', sprint: 'Sprint', regen: 'Wortregen',
};

let chartObserver = null;
let chartFrame = 0;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const pad2 = (n) => String(n).padStart(2, '0');
const r1 = (v) => Math.round(v * 10) / 10;

// Genauigkeit immer als 0..1 behandeln (falls irgendwo Prozentwerte landen).
function accOf(v) {
  const a = Number(v);
  if (!Number.isFinite(a)) return null;
  return clamp(a > 1.001 ? a / 100 : a, 0, 1);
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

/* ---------- Datum und Titel ---------- */

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
const dayLabel = (d) => `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.`;
const timeLabel = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

function whenLabel(t) {
  const d = new Date(num(t));
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return `Heute, ${timeLabel(d)}`;
  if (sameDay(d, yest)) return `Gestern, ${timeLabel(d)}`;
  const year = d.getFullYear() !== now.getFullYear() ? String(d.getFullYear()).slice(-2) : '';
  return `${dayLabel(d)}${year}, ${timeLabel(d)}`;
}

function entryTitle(it) {
  const id = it && typeof it.id === 'string' ? it.id : '';
  let title = it && typeof it.title === 'string' ? it.title.trim() : '';
  let unit = '';
  if (/^u\d+-\d+$/.test(id)) {
    try {
      const lesson = lessonById(id);
      const u = lesson ? unitById(lesson.unit) : null;
      if (!title && lesson && lesson.title) title = String(lesson.title);
      if (u && u.title && !title.includes(u.title)) unit = String(u.title);
    } catch { /* Kursdaten nicht greifbar: nur den gespeicherten Titel zeigen */ }
  }
  if (!title) title = KIND_TITLES[id] || 'Übung';
  return { title, unit };
}

function describe(it) {
  const { title, unit } = entryTitle(it);
  const acc = accOf(it.acc);
  const parts = [`${nf(Math.round(num(it.apm)))} Anschläge/Min`];
  if (acc !== null) parts.push(`${pct(acc)} Genauigkeit`);
  return `${whenLabel(it.t)}: ${title}${unit ? ` (${unit})` : ''}, ${parts.join(', ')}`;
}

/* ---------- Kennzahlen ---------- */

function safeSummary(state, history) {
  let s = {};
  try { s = summary(state, history) || {}; } catch (e) { console.warn('Statistik: summary fehlgeschlagen', e); }
  // Ersatzwerte, falls einzelne Felder fehlen.
  const last10 = history.slice(-10);
  const apms = history.map((it) => num(it.apm));
  const accs = last10.map((it) => accOf(it.acc)).filter((a) => a !== null);
  const fb = {
    bestApm: apms.length ? Math.max(...apms) : 0,
    avgApm: last10.length ? last10.reduce((a, it) => a + num(it.apm), 0) / last10.length : 0,
    avgAcc: accs.length ? accs.reduce((a, b) => a + b, 0) / accs.length : 0,
    totalSec: num(state.totals && state.totals.sec),
    sessions: num(state.totals && state.totals.sessions),
  };
  const pick = (k) => (Number.isFinite(Number(s[k])) ? Number(s[k]) : fb[k]);
  return {
    bestApm: Math.round(pick('bestApm')),
    avgApm: Math.round(pick('avgApm')),
    avgAcc: accOf(pick('avgAcc')) ?? 0,
    totalSec: Math.max(0, pick('totalSec')),
    sessions: Math.max(0, Math.round(pick('sessions'))),
  };
}

function kpiPanel(sum, hasHistory) {
  const item = (label, value, unit) => h('div', { class: 'kpi' },
    h('span', { class: 'label', text: label }),
    h('b', { class: 'num', text: value }),
    h('span', { class: 'muted st-unit', text: unit }));
  return h('section', { class: 'panel', 'aria-label': 'Kennzahlen' },
    h('div', { class: 'kpis st-kpis' },
      item('Bestwert', nf(sum.bestApm), 'Anschläge/Min'),
      item('Ø letzte 10', nf(sum.avgApm), 'Anschläge/Min'),
      item('Ø Genauigkeit', hasHistory ? pct(sum.avgAcc) : '0 %', 'letzte 10 Übungen'),
      item('Übungszeit', fmtDuration(sum.totalSec), 'insgesamt'),
      item('Übungen', nf(sum.sessions), 'abgeschlossen')));
}

/* ---------- Verlaufsdiagramm ---------- */

// Schrittweite für genau 4 Intervalle: so liegen die APM-Linien auf 80/85/90/95/100 %
// und beide Achsen teilen sich dasselbe Gitter.
function niceStep(maxVal) {
  const raw = Math.max(maxVal * 1.02, 1) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10]) {
    const st = m * pow;
    if (st >= raw) return Math.max(5, st);
  }
  return Math.max(5, 10 * pow);
}

function swatch(kind) {
  return svg('svg', {
    class: `chart st-swatch`, width: 22, height: 10, viewBox: '0 0 22 10', 'aria-hidden': 'true',
    style: 'width:22px;height:10px;display:inline-block;vertical-align:middle;margin-right:6px;flex:none',
  }, svg('line', { class: kind, x1: 1, x2: 21, y1: 5, y2: 5 }));
}

function drawChart(wrap, readout, items, width) {
  const n = items.length;
  const W = Math.max(260, Math.round(width));
  const H = W < 520 ? 210 : 250;
  const M = { l: 40, r: 46, t: 18, b: 28 };
  const pw = W - M.l - M.r;
  const ph = H - M.t - M.b;
  const base = M.t + ph;

  const apm = items.map((it) => Math.max(0, num(it.apm)));
  const acc = items.map((it) => accOf(it.acc));
  const step = niceStep(Math.max(0, ...apm));
  const top = step * 4;
  const inset = n > 1 ? Math.min(12, pw / (n - 1) / 2) : 0;
  const span = pw - 2 * inset;
  const xAt = (i) => (n === 1 ? M.l + pw / 2 : M.l + inset + (span * i) / (n - 1));
  const yApm = (v) => M.t + ph * (1 - clamp(v, 0, top) / top);
  const yAcc = (a) => M.t + ph * (1 - (clamp(a, ACC_MIN, 1) - ACC_MIN) / ACC_SPAN);

  const lo = Math.min(...apm);
  const hi = Math.max(...apm);
  const label = n === 1
    ? `Verlauf: bisher eine Übung mit ${nf(hi)} Anschlägen pro Minute.`
    : `Verlauf der letzten ${n} Übungen: zwischen ${nf(lo)} und ${nf(hi)} Anschlägen pro Minute.`;
  const root = svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label, style: 'touch-action: pan-y' });

  // Gitter und beide Achsen (gemeinsame Linien, eigene Beschriftung je Seite).
  const grid = svg('g', { class: 'grid' });
  const axis = svg('g', {});
  for (let k = 0; k <= 4; k++) {
    const y = Math.round(M.t + ph * (1 - k / 4)) + 0.5;
    grid.appendChild(svg('line', { x1: M.l, x2: W - M.r, y1: y, y2: y }));
    axis.appendChild(svg('text', { x: M.l - 8, y, dy: '0.32em', 'text-anchor': 'end' }, nf(k * step)));
    axis.appendChild(svg('text', { x: W - M.r + 8, y, dy: '0.32em', 'text-anchor': 'start' }, `${Math.round((ACC_MIN + (ACC_SPAN * k) / 4) * 100)} %`));
  }

  // x-Achse: echte Zeitpunkte der ersten/mittleren/letzten Übung.
  const dates = items.map((it) => new Date(num(it.t)));
  const oneDay = sameDay(dates[0], dates[n - 1]);
  let idx;
  if (n === 1) idx = [0];
  else if (n < 7 || pw < 320) idx = [0, n - 1];
  else idx = [0, Math.round((n - 1) / 2), n - 1];
  const xText = (i) => {
    const d = dates[i];
    if (n === 1) return whenLabel(items[0].t);
    if (oneDay) return i === 0 ? `${dayLabel(d)} ${timeLabel(d)}` : timeLabel(d);
    return dayLabel(d);
  };
  const used = new Set();
  for (const i of idx) {
    const text = xText(i);
    if (i !== 0 && i !== n - 1 && used.has(text)) continue;   // gleiches Datum nicht doppelt
    used.add(text);
    let x = xAt(i);
    let anchor = 'middle';
    if (n > 1 && i === 0) { anchor = 'start'; x = M.l; }
    else if (n > 1 && i === n - 1) { anchor = 'end'; x = W - M.r; }
    axis.appendChild(svg('text', { x: r1(x), y: H - 8, 'text-anchor': anchor }, text));
  }

  root.appendChild(grid);

  // Datenlinien.
  const pts = apm.map((v, i) => [r1(xAt(i)), r1(yApm(v))]);
  if (n > 1) {
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ');
    const area = `M${pts[0][0]} ${base} ${pts.map((p) => `L${p[0]} ${p[1]}`).join(' ')} L${pts[n - 1][0]} ${base} Z`;
    root.appendChild(svg('path', { class: 'apm-area', d: area }));
    let d = '';
    let pen = false;
    acc.forEach((a, i) => {
      if (a === null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${r1(xAt(i))} ${r1(yAcc(a))} `;
      pen = true;
    });
    if (d) root.appendChild(svg('path', { class: 'acc', d: d.trim(), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    root.appendChild(svg('path', { class: 'apm', d: line, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  } else if (acc[0] !== null) {
    // Ein einzelner Punkt: kurze gestrichelte Marke statt Linie.
    const y = r1(yAcc(acc[0]));
    root.appendChild(svg('line', { class: 'acc', x1: pts[0][0] - 12, x2: pts[0][0] + 12, y1: y, y2: y }));
  }

  const rad = n === 1 ? 4.5 : n > 25 ? 2 : n > 10 ? 2.5 : 3.5;
  const dots = svg('g', {});
  for (const [x, y] of pts) dots.appendChild(svg('circle', { class: 'dot', cx: x, cy: y, r: rad }));
  root.appendChild(dots);

  // Werte an den Punkten: letzter und bester (nur tatsächlich erreichte Werte).
  const lastI = n - 1;
  let bestI = 0;
  apm.forEach((v, i) => { if (v > apm[bestI]) bestI = i; });
  const valueLabel = (i) => {
    const [x, y] = pts[i];
    let anchor = 'middle';
    let tx = x;
    if (n > 1 && x - M.l < 14) { anchor = 'start'; tx = x - 4; }
    else if (n > 1 && W - M.r - x < 14) { anchor = 'end'; tx = x + 4; }
    return svg('text', { class: 'st-val', x: r1(tx), y: r1(Math.max(11, y - 9)), 'text-anchor': anchor, 'font-weight': 700 }, nf(apm[i]));
  };
  root.appendChild(valueLabel(lastI));
  if (bestI !== lastI && Math.abs(pts[bestI][0] - pts[lastI][0]) > 34) root.appendChild(valueLabel(bestI));
  root.appendChild(axis);

  // Markierung beim Zeigen/Tippen.
  const guide = svg('line', { class: 'st-guide', x1: 0, x2: 0, y1: M.t, y2: base });
  const guideG = svg('g', { class: 'grid', visibility: 'hidden' }, guide);
  const hoverAcc = svg('line', { class: 'acc', x1: 0, x2: 0, y1: 0, y2: 0, visibility: 'hidden' });
  const hoverDot = svg('circle', { class: 'dot', cx: 0, cy: 0, r: Math.max(rad + 1.5, 4.5), visibility: 'hidden' });
  root.append(guideG, hoverAcc, hoverDot);

  const defaultText = `Zuletzt: ${describe(items[lastI])}`;
  let shown = -1;
  const show = (i) => {
    if (i === shown) return;
    shown = i;
    const [x, y] = pts[i];
    guide.setAttribute('x1', x);
    guide.setAttribute('x2', x);
    guideG.setAttribute('visibility', 'visible');
    hoverDot.setAttribute('cx', x);
    hoverDot.setAttribute('cy', y);
    hoverDot.setAttribute('visibility', 'visible');
    if (acc[i] !== null) {
      const ya = r1(yAcc(acc[i]));
      hoverAcc.setAttribute('x1', x - 9);
      hoverAcc.setAttribute('x2', x + 9);
      hoverAcc.setAttribute('y1', ya);
      hoverAcc.setAttribute('y2', ya);
      hoverAcc.setAttribute('visibility', 'visible');
    } else hoverAcc.setAttribute('visibility', 'hidden');
    readout.textContent = describe(items[i]);
  };
  const reset = () => {
    shown = -1;
    for (const el of [guideG, hoverAcc, hoverDot]) el.setAttribute('visibility', 'hidden');
    readout.textContent = defaultText;
  };
  const pick = (e) => {
    const rect = root.getBoundingClientRect();
    if (!rect.width) return -1;
    if (n === 1) return 0;
    const vx = (e.clientX - rect.left) * (W / rect.width);
    return clamp(Math.round(((vx - M.l - inset) / span) * (n - 1)), 0, n - 1);
  };
  const onPoint = (e) => { const i = pick(e); if (i >= 0) show(i); };
  root.addEventListener('pointermove', onPoint);
  root.addEventListener('pointerdown', onPoint);
  root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') reset(); });

  wrap.textContent = '';
  wrap.appendChild(root);
  reset();
}

function stopChart() {
  if (chartObserver) { chartObserver.disconnect(); chartObserver = null; }
  if (chartFrame) { cancelAnimationFrame(chartFrame); chartFrame = 0; }
}

function chartPanel(items) {
  const head = h('div', { class: 'st-panel-head' },
    h('h2', { text: 'Verlauf' }),
    h('div', { class: 'legend st-legend' },
      h('span', {}, swatch('apm'), 'Anschläge/Min (links)'),
      h('span', {}, swatch('acc'), 'Genauigkeit (rechts)')));
  const panel = h('section', { class: 'panel st-stack' }, head);

  if (!items.length) {
    panel.appendChild(h('p', { class: 'muted', text: 'Noch kein Verlauf gespeichert. Er erscheint nach deiner nächsten Übung.' }));
    return { panel, mount() {} };
  }

  const wrap = h('div', { class: 'st-chart' });
  const readout = h('p', { class: 'muted num st-readout', 'aria-live': 'polite' });
  panel.append(wrap, readout);
  if (items.length < 3) {
    panel.appendChild(h('p', { class: 'muted st-sub', text: 'Nach ein paar weiteren Übungen siehst du hier deinen Trend.' }));
  }

  function mount() {
    stopChart();
    let lastW = -1;
    const draw = () => {
      chartFrame = 0;
      if (!wrap.isConnected) { stopChart(); return; }
      const w = Math.round(wrap.clientWidth);
      if (w <= 0) {
        if (lastW < 0) { lastW = 0; drawChart(wrap, readout, items, 640); }
        return;
      }
      if (Math.abs(w - lastW) < 2) return;
      lastW = w;
      drawChart(wrap, readout, items, w);
    };
    draw();
    if (typeof ResizeObserver === 'function') {
      chartObserver = new ResizeObserver(() => { if (!chartFrame) chartFrame = requestAnimationFrame(draw); });
      chartObserver.observe(wrap);
    }
  }
  return { panel, mount };
}

/* ---------- Heatmap und schwächste Tasten ---------- */

function heatPanel(keys) {
  let rates = {};
  try { rates = keyRates(keys) || {}; } catch (e) { console.warn('Statistik: keyRates fehlgeschlagen', e); }
  const has = Object.keys(rates).length > 0;
  const host = h('div', { class: 'st-kb' });
  const panel = h('section', { class: 'panel st-stack st-heat' },
    h('h2', { text: 'Fehler-Heatmap' }),
    h('p', {
      class: 'muted',
      text: has
        ? 'Je kräftiger eine Taste rot gefärbt ist, desto öfter vertippst du dich dort.'
        : 'Sobald du ein paar Anschläge gesammelt hast, zeigt die Tastatur hier deine Fehler.',
    }),
    host);
  try {
    const platform = (store.prefs && store.prefs.platform) || detectPlatform();
    const kb = createKeyboard(host, { platform, colored: false });
    if (has) kb.setHeat(rates);
  } catch (e) { console.warn('Statistik: Tastatur fehlgeschlagen', e); }
  return panel;
}

function weakPanel(keys) {
  let list = [];
  try { list = (weakestKeys(keys, WEAK_COUNT) || []).filter((k) => k && num(k.rate) > 0); } catch (e) { console.warn('Statistik: weakestKeys fehlgeschlagen', e); }
  const enough = Object.values(keys).some((k) => k && num(k.hits) + num(k.misses) >= WEAK_MIN_TRIES);
  const panel = h('section', { class: 'panel st-stack' }, h('h2', { text: 'Schwächste Tasten' }));
  if (!list.length) {
    panel.appendChild(h('p', {
      class: 'muted',
      text: enough
        ? 'Keine Taste fällt aus der Reihe. Weiter so.'
        : `Noch zu wenig Daten. Eine Taste zählt ab ${WEAK_MIN_TRIES} Anschlägen.`,
    }));
    return panel;
  }
  const rows = list.map((k) => {
    const tries = num(k.hits) + num(k.misses);
    const ms = Number(k.msPer);
    return h('tr', {},
      h('td', {}, h('span', { class: 'cap', text: String(k.ch) })),
      h('td', { class: 'r', text: pct(num(k.rate)) }),
      h('td', { class: 'r', text: nf(tries) }),
      h('td', { class: 'r', text: Number.isFinite(ms) && ms > 0 ? `${nf(Math.round(ms))} ms` : '' }));
  });
  panel.append(
    h('div', { class: 'scroll-x' },
      h('table', { class: 'table st-table' },
        h('thead', {}, h('tr', {},
          h('th', { text: 'Taste' }), h('th', { class: 'r', text: 'Fehler' }),
          h('th', { class: 'r', text: 'Anschläge' }), h('th', { class: 'r', text: 'Ø Zeit' }))),
        h('tbody', {}, rows))),
    h('div', { class: 'row' },
      h('button', { class: 'btn small', type: 'button', onclick: () => go('ueben') }, 'Gezielt üben')));
  return panel;
}

/* ---------- Letzte Übungen ---------- */

function recentPanel(history) {
  const items = history.slice(-RECENT_COUNT).reverse();
  const head = h('div', { class: 'st-panel-head' },
    h('h2', { text: 'Letzte Übungen' }),
    history.length > RECENT_COUNT ? h('span', { class: 'muted', text: `${items.length} von ${nf(history.length)}` }) : null);
  const panel = h('section', { class: 'panel st-stack' }, head);
  if (!items.length) {
    panel.appendChild(h('p', { class: 'muted', text: 'Noch keine Einträge.' }));
    return panel;
  }
  const rows = items.map((it) => {
    const { title, unit } = entryTitle(it);
    const acc = accOf(it.acc);
    return h('tr', {},
      h('td', { text: whenLabel(it.t) }),
      h('td', { class: 'st-wrap' }, title, unit ? h('div', { class: 'muted st-sub', text: unit }) : null),
      h('td', { class: 'r', text: nf(Math.round(num(it.apm))) }),
      h('td', { class: 'r', text: acc === null ? '' : pct(acc) }),
      h('td', { class: 'r', text: fmtClock(num(it.sec)) }));
  });
  panel.appendChild(h('div', { class: 'scroll-x' },
    h('table', { class: 'table st-table' },
      h('thead', {}, h('tr', {},
        h('th', { text: 'Datum' }), h('th', { text: 'Übung' }), h('th', { class: 'r', text: 'A/Min', title: 'Anschläge pro Minute' }),
        h('th', { class: 'r', text: 'Genauigkeit' }), h('th', { class: 'r', text: 'Dauer' }))),
      h('tbody', {}, rows))));
  return panel;
}

function emptyPanel() {
  return h('section', { class: 'panel st-stack st-empty' },
    h('h2', { text: 'Noch keine Übungen' }),
    h('p', { class: 'muted', text: 'Schließe deine erste Lektion ab. Danach siehst du hier dein Tempo, deine Genauigkeit und die Tasten, bei denen du dich am häufigsten vertippst.' }),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => go('kurs') }, 'Zum Kurs')));
}

/* ---------- Seite ---------- */

export function renderStats() {
  setKeyHandler(null);
  stopChart();
  const state = store.state || {};
  const history = (Array.isArray(store.history) ? store.history : [])
    .filter((it) => it && Number.isFinite(Number(it.t)) && Number(it.t) > 0);
  const keys = state.keys && typeof state.keys === 'object' ? state.keys : {};
  const sessions = num(state.totals && state.totals.sessions);

  const frag = document.createDocumentFragment();
  frag.appendChild(h('header', { class: 'st-head' },
    h('h1', { text: 'Statistik' }),
    h('p', { class: 'muted', text: 'So entwickeln sich dein Tempo und deine Genauigkeit.' })));

  if (!history.length && !sessions && !Object.keys(keys).length) {
    frag.appendChild(emptyPanel());
    setView(frag);
    return;
  }

  const chart = chartPanel(history.slice(-CHART_COUNT));
  frag.append(
    kpiPanel(safeSummary(state, history), history.length > 0),
    chart.panel,
    h('div', { class: 'grid-auto st-split' }, heatPanel(keys), weakPanel(keys)),
    recentPanel(history));
  setView(frag);
  chart.mount();
}
