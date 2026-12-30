// Tempo-Phase von Tippwerk: Stufenleiter 35 bis 150 WPM, Tempo-Schätzung, Übungstexte
// (Buchstabenfolgen, häufige Wörter, natürliche Texte, Wiederholung), Ausblenden der Hilfen
// und eine ehrliche Prognose nach dem Potenzgesetz des Übens.
// Rein: ohne DOM und ohne Speicherzugriff (Daten kommen als Parameter), in Node testbar.
//
// Begriffe: WPM = Wörter pro Minute, 1 Wort = 5 Anschläge, netto (nur richtige Zeichen).

import { SENTENCES, PARAGRAPHS } from './texts-de.js';
import { wordsForChars } from './generator.js';

// ---------------------------------------------------------------------------
// Kleine Helfer

const DAY_MS = 86400000;
const EPS = 1e-9;

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => (a && a.length ? a[rnd(a.length)] : null);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function shuffle(a) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    const t = r[i]; r[i] = r[j]; r[j] = t;
  }
  return r;
}

// items: [{t, w}] -> t (gewichteter Zufall)
function weighted(items) {
  if (!items || !items.length) return null;
  let total = 0;
  for (const it of items) total += it.w > 0 ? it.w : 0;
  if (total <= 0) return pick(items).t;
  let r = Math.random() * total;
  for (const it of items) {
    r -= it.w > 0 ? it.w : 0;
    if (r <= 0) return it.t;
  }
  return items[items.length - 1].t;
}

function toSet(chars) {
  if (chars instanceof Set) return new Set(chars);
  if (Array.isArray(chars)) return new Set([...chars.join('')]);
  return new Set([...String(chars || '')]);
}

// Zeichen für Übungstexte: das Leerzeichen trennt die Wörter und ist immer erlaubt.
function textSet(chars) {
  const s = toSet(chars);
  s.add(' ');
  return s;
}

function fits(s, set) {
  for (const c of s) if (!set.has(c)) return false;
  return true;
}

const isLowerLetter = (c) => /^[a-zäöüß]$/.test(c);
const isUpperLetter = (c) => /^[A-ZÄÖÜ]$/.test(c);
const isLetter = (c) => isLowerLetter(c) || isUpperLetter(c);
const isDigit = (c) => c >= '0' && c <= '9' && c.length === 1;

function hasUpper(set) {
  for (const c of set) if (isUpperLetter(c)) return true;
  return false;
}

function capFirst(s) {
  if (!s) return s;
  const f = s[0].toUpperCase();
  return f.length === 1 ? f + s.slice(1) : s;
}

function median(xs) {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function dayString(d) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Ziellänge in Zeichen (vernünftige Grenzen, damit nichts entgleist).
function targetLen(length, def) {
  const n = Math.round(num(length) || def);
  return clamp(n, 20, 6000);
}

// Tokens mit genau einem Leerzeichen aneinanderreihen, bis die Ziellänge erreicht ist.
// Wiederholungen der letzten `repeat` Tokens werden vermieden (solange es geht).
function fillTokens(next, L, { repeat = 3, minF = 0.85, maxF = 1.15 } = {}) {
  const min = Math.floor(L * minF);
  const max = Math.ceil(L * maxF);
  const out = [];
  let len = 0;
  let skips = 0;
  let empty = 0;
  for (let guard = 0, limit = 1000 + 40 * L; guard < limit && len < L; guard++) {
    let t = next(out);
    if (typeof t === 'string') t = t.replace(/\s+/g, ' ').trim();
    if (!t) { if (++empty > 200) break; continue; }
    empty = 0;
    if (repeat > 0 && skips < 12 && out.slice(-repeat).includes(t)) { skips += 1; continue; }
    const add = t.length + (out.length ? 1 : 0);
    if (len + add > max) {
      if (len >= min) break;
      if (t.length > max) continue;
      skips += 1;
      if (skips > 60) break;
      continue;
    }
    out.push(t);
    len += add;
    skips = 0;
  }
  return out.join(' ');
}

// Grundreihen-Taste des Fingers, der ein Zeichen tippt (deutsches Layout, nur Kleinbuchstaben).
const FINGER_HOME = {
  a: 'qay', s: 'wsx', d: 'edc', f: 'rtfgvb', j: 'zuhjnm', k: 'ik', l: 'ol', 'ö': 'pöäüß',
};
const HOME_OF = {};
for (const [home, keys] of Object.entries(FINGER_HOME)) for (const k of keys) HOME_OF[k] = home;

function anchorOf(k, set) {
  if (k === 'f' || k === 'j') return null;
  let a = HOME_OF[k] || null;
  if ('asd'.includes(k)) a = 'f';
  else if ('klö'.includes(k)) a = 'j';
  return a && a !== k && set.has(a) ? a : null;
}

// Notlösung, die sicher nur erlaubte Zeichen nutzt: Dreiergruppen und Paare.
function patternFallback(set, L) {
  let src = [...set].filter(isLowerLetter);
  if (!src.length) src = [...set].filter((c) => c !== ' ' && c.trim());
  if (!src.length) return '';
  let i = 0;
  return fillTokens(() => {
    const a = src[i % src.length];
    const b = src[(i + 1) % src.length];
    i += 1;
    return i % 2 ? a + a + a : a + b + a;
  }, L, { repeat: 0 });
}

// Ein Teilstück w[i..j) ist brauchbar, wenn es ch, ck und qu nicht zerschneidet.
function cleanCut(w, i, j) {
  const first = w[i];
  const last = w[j - 1];
  if (first === '-' || last === '-') return false;
  if ((last === 'c' || last === 'q') && j < w.length) return false;
  const prev = w[i - 1];
  if (prev === 'c' && (first === 'h' || first === 'k')) return false;
  if (prev === 'q' && first === 'u') return false;
  return true;
}

// Absatz in Sätze zerlegen (Satzende . ! ? vor Großbuchstaben, Ziffer, Klammer oder Anführung).
function splitSentences(p) {
  const out = [];
  let start = 0;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c !== '.' && c !== '!' && c !== '?') continue;
    let j = i + 1;
    while (j < p.length && (p[j] === '"' || p[j] === "'" || p[j] === ')')) j++;
    if (j >= p.length) break;
    const afterNumber = c === '.' && isDigit(p[i - 1] || '');
    if (p[j] === ' ' && /[A-ZÄÖÜ"(0-9]/.test(p[j + 1] || '') && !afterNumber) {
      out.push(p.slice(start, j).trim());
      start = j + 1;
      i = j;
    }
  }
  if (start < p.length) out.push(p.slice(start).trim());
  return out.filter(Boolean);
}

// ---------------------------------------------------------------------------
// Stufenleiter

export const PASS_ACC = 0.95;        // nötige Genauigkeit für eine Stufe
export const PASS_ACC_HIGH = 0.96;   // ab 100 WPM
export const MILESTONE_WPM = 100;

// 24 Stufen in 5er-Schritten: 35, 40, ... 100 (Stufe 14, Meilenstein) ... 150.
export const LEVELS = Array.from({ length: 24 }, (_, i) => {
  const wpm = 35 + 5 * i;
  return { n: i + 1, wpm, acc: wpm >= MILESTONE_WPM ? PASS_ACC_HIGH : PASS_ACC, milestone: wpm === MILESTONE_WPM };
});

function tempoOf(state) {
  return isObj(state) && isObj(state.tempo) ? state.tempo : {};
}

function levelOf(state) {
  return clamp(Math.floor(num(tempoOf(state).level)), 0, LEVELS.length);
}

// Nächste noch nicht bestandene Stufe oder null (alle 24 geschafft).
export function nextLevel(state) {
  return LEVELS[levelOf(state)] || null;
}

// Anzahl Stufen, die ein Testergebnis erfüllt (wpm >= Stufe und Genauigkeit >= Stufengrenze).
export function levelsPassedBy(res) {
  if (!isObj(res)) return 0;
  const wpm = typeof res.wpm === 'number' && Number.isFinite(res.wpm) ? res.wpm : num(res.apm) / 5;
  const acc = num(res.acc);
  let n = 0;
  for (const lv of LEVELS) if (wpm + EPS >= lv.wpm && acc + EPS >= lv.acc) n = lv.n;
  return n;
}

// Gültige Tempotests (älteste zuerst).
function testsOf(state) {
  const t = tempoOf(state).tests;
  if (!Array.isArray(t)) return [];
  return t
    .filter((x) => isObj(x) && num(x.t) > 0 && num(x.wpm) > 0)
    .sort((a, b) => num(a.t) - num(b.t));
}

// Aktuelles Tempo in WPM: Schnitt der letzten 5 Tempotests; ohne Tests der Schnitt
// (Anschläge/Min durch 5) der letzten 10 Übungen; ohne Daten 0.
export function currentWpm(state, history) {
  const tests = testsOf(state).slice(-5);
  if (tests.length) return Math.round(tests.reduce((a, t) => a + num(t.wpm), 0) / tests.length);
  const hist = (Array.isArray(history) ? history : []).filter((h) => isObj(h) && num(h.apm) > 0).slice(-10);
  if (hist.length) return Math.round(hist.reduce((a, h) => a + num(h.apm), 0) / hist.length / 5);
  return 0;
}

// ---------------------------------------------------------------------------
// Buchstabenfolgen (Bigramme)

// Häufige Buchstabenpaare im Deutschen (nach gängigen Häufigkeitszählungen deutscher Texte,
// grob absteigend). Dient als Übungsstoff, solange es noch keine eigenen Messwerte gibt.
export const COMMON_BIGRAMS = [
  'en', 'er', 'ch', 'de', 'ei', 'te', 'in', 'nd', 'ie', 'ge', 'st', 'ne', 'be', 'es', 'un',
  're', 'an', 'he', 'au', 'di', 'se', 'it', 'ng', 'da', 'ic', 'sc', 'ht', 'ns', 'li', 'ss',
  'ri', 'le', 'ur', 'ar', 've', 'nt', 'is', 'al', 'or', 'el', 'ab', 'ti', 'ra',
  'si', 'zu', 'eu', 'na', 'me', 'we', 'ke',
].filter((x, i, a) => a.indexOf(x) === i);

// Art einer Folge, damit sie mit ähnlichen Folgen verglichen wird: Folgen mit demselben Finger
// sind grundsätzlich langsamer als Handwechsel (Salthouse 1986; Dhakal et al. 2018).
// 'same' = gleiche Taste (Doppelbuchstabe), 'finger' = gleicher Finger, 'hand' = gleiche Hand,
// 'alt' = Handwechsel, 'other' = Ziffern und Zeichen (ohne Fingerzuordnung hier).
const LEFT_HOMES = new Set(['a', 's', 'd', 'f']);
const MIN_TYPE_COUNT = 5;   // weniger Folgen eines Typs: Vergleich mit dem Median aller Folgen
function bigramType(bg) {
  const [a, b] = [...bg].map((c) => c.toLowerCase());
  if (a === b) return 'same';
  const ha = HOME_OF[a];
  const hb = HOME_OF[b];
  if (!ha || !hb) return 'other';
  if (ha === hb) return 'finger';
  return LEFT_HOMES.has(ha) === LEFT_HOMES.has(hb) ? 'hand' : 'alt';
}

// Langsamste bzw. fehleranfälligste Folgen: [{bg, msPer, rate, n, score}], absteigend nach score.
// Nur Folgen mit mindestens 8 Messungen, deren beide Zeichen in chars liegen (ohne chars: alle).
// Doppelbuchstaben (gleiche Taste) zählen nicht: Sie sagen wenig über flüssiges Tippen aus.
// score = msPer / Median(msPer der Folgen gleicher Art) * (1 + 4 * Fehlerquote); hat eine Art
// weniger als 5 Folgen, gilt der Median aller Folgen.
export function slowBigrams(bigrams, chars, n = 6) {
  const set = chars === undefined || chars === null || chars === '' ? null : toSet(chars);
  const list = [];
  if (isObj(bigrams)) {
    for (const [bg, s] of Object.entries(bigrams)) {
      if (typeof bg !== 'string' || !isObj(s)) continue;
      const cs = [...bg];
      if (cs.length !== 2 || cs.some((c) => !c.trim())) continue;
      if (set && !cs.every((c) => set.has(c))) continue;
      const cnt = Math.max(0, num(s.n));
      if (cnt < 8) continue;
      const type = bigramType(bg);
      if (type === 'same') continue;
      const ms = Math.max(0, num(s.ms));
      const misses = Math.max(0, num(s.misses));
      list.push({ bg, n: cnt, msPer: ms / cnt, rate: misses / (cnt + misses), type });
    }
  }
  const med = median(list.map((e) => e.msPer));
  const byType = new Map();
  for (const e of list) {
    if (!byType.has(e.type)) byType.set(e.type, []);
    byType.get(e.type).push(e.msPer);
  }
  const typeMed = new Map();
  for (const [t, xs] of byType) typeMed.set(t, xs.length >= MIN_TYPE_COUNT ? median(xs) : med);
  for (const e of list) {
    const m = typeMed.get(e.type) || med;
    e.score = (m > 0 ? e.msPer / m : 1) * (1 + 4 * e.rate);
  }
  list.sort((a, b) => (b.score - a.score) || (b.n - a.n) || (a.bg < b.bg ? -1 : 1));
  const count = Math.max(0, Math.floor(num(n)));
  return list.slice(0, count).map((e) => ({
    bg: e.bg,
    msPer: Math.round(e.msPer),
    rate: Math.round(e.rate * 1000) / 1000,
    n: e.n,
    score: Math.round(e.score * 100) / 100,
  }));
}

// Kurze Teilstücke (3 bis 4 Zeichen) echter Wörter, die die Folge enthalten ("sch", "ich").
function bigramFragments(bg, words) {
  const counts = new Map();
  for (const w0 of words) {
    const w = w0.toLowerCase() === w0 ? w0 : null;
    if (!w || !w.includes(bg)) continue;
    for (let len = 3; len <= 4; len++) {
      for (let i = 0; i + len <= w.length; i++) {
        const f = w.slice(i, i + len);
        if (!f.includes(bg) || !cleanCut(w, i, i + len)) continue;
        counts.set(f, (counts.get(f) || 0) + 1);
      }
    }
  }
  return [...counts].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([f]) => f);
}

// Übungstext für die langsamsten Buchstabenfolgen: echte Wörter mit diesen Folgen (häufige
// Wörter bevorzugt) plus kurze Muster. Ohne eigene Messwerte: COMMON_BIGRAMS.
// Nur Zeichen aus chars, Länge etwa length.
export function bigramDrill(bigrams, chars, length) {
  const set = textSet(chars);
  const L = targetLen(length, 200);
  const letterPair = (bg) => [...bg].length === 2 && [...bg].every(isLetter);
  const targets = slowBigrams(bigrams, set, 12).filter((e) => letterPair(e.bg)).slice(0, 6)
    .map((e) => ({ bg: e.bg, w: e.score }));
  if (targets.length < 3) {
    let w = 0.9;
    for (const bg of COMMON_BIGRAMS) {
      if (targets.length >= 6) break;
      if (!fits(bg, set) || targets.some((t) => t.bg === bg)) continue;
      targets.push({ bg, w });
      w *= 0.9;
    }
  }
  const pool = wordsForChars(set).filter((w) => w.length <= 14 && !w.includes('-'));
  const freq = new Set(frequentFitting(set));
  const items = [];
  for (const t of targets) {
    const words = pool.filter((w) => w.includes(t.bg));
    const common = words.filter((w) => freq.has(w));
    const frags = bigramFragments(t.bg, pool);
    if (words.length || frags.length) items.push({ t: { ...t, words, common, frags }, w: t.w });
  }
  if (!items.length) {
    // Noch keine passenden Wörter (sehr frühe Tasten): Paare der erlaubten Buchstaben.
    const pairs = targets.map((t) => t.bg).filter((bg) => fits(bg, set));
    if (!pairs.length) return patternFallback(set, L);
    return fillTokens(() => { const bg = pick(pairs); return Math.random() < 0.5 ? bg + bg : bg + bg[0]; }, L, { repeat: 1 });
  }
  const next = () => {
    const e = weighted(items);
    const r = Math.random();
    if (e.words.length && r < 0.72) {
      return e.common.length && Math.random() < 0.5 ? pick(e.common) : pick(e.words);
    }
    if (e.frags.length) return pick(e.frags);
    return pick(e.words);
  };
  const text = fillTokens(next, L, { repeat: 3 });
  return text && fits(text, set) ? text : patternFallback(set, L);
}

// ---------------------------------------------------------------------------
// Häufige Wörter

// Etwa 200 der häufigsten deutschen Wörter, grob nach Häufigkeit geordnet
// (Substantive großgeschrieben, sonst klein). Selbst zusammengestellt.
const FREQUENT_RAW = `
der die und in den von zu das mit sich des auf für ist im dem nicht ein eine als auch es an
werden aus er hat dass sie nach wird bei einer um am sind noch wie einem über einen so zum war
haben nur oder aber vor zur bis mehr durch man sein wurde sei hatte kann gegen vom können schon
wenn habe seine ihre dann unter wir soll ich eines Jahr zwei diese dieser wieder keine seiner
worden will zwischen immer was sagte gibt alle diesem seit muss wurden beim doch jetzt waren drei
Jahre damit bereits da ihr seinen müssen ab ihrer Menschen sehr hier ganz ihren denn etwa sondern
viele ob nun selbst bin kein ersten ihm Zeit uns mir Mann Frau neue neuen gut also wo weil Tag
mich viel wäre würde Kinder heute ohne machen geht lange Land Stadt Welt Leben Ende weiter kommt
sagt gehen kommen sehen steht lassen liegt bleibt finden geben erste andere anderen groß klein
neu alt dir dich euch ihnen unsere unser mein meine dein deine du Hand Haus Kind Weg Teil Frage
Arbeit Schule Beispiel Seite Woche Geld Grund Nacht Abend morgen später natürlich vielleicht
wirklich einfach gleich nichts alles etwas jeder jede wer dort mal konnte sollte wollte macht
weiß genau zurück Jahren Familie Freunde Name Problem dazu dabei eigentlich schnell richtig wichtig
`;

export const FREQUENT_WORDS = [...new Set(FREQUENT_RAW.split(/\s+/).filter(Boolean))];

// Häufige Wortverbindungen (werden als Einheit automatisiert).
const FREQUENT_PHRASES = [
  'in der', 'in die', 'in den', 'mit dem', 'mit der', 'auf die', 'auf dem', 'an der', 'von der',
  'für die', 'es ist', 'das ist', 'ich bin', 'ich habe', 'wir haben', 'es gibt', 'gibt es',
  'nicht mehr', 'noch nicht', 'zum Beispiel', 'vor allem', 'auf jeden Fall', 'immer wieder',
  'nach dem', 'bei der', 'und die', 'und der', 'kann man', 'jeden Tag', 'heute Abend', 'am Ende',
  'zu Hause', 'noch einmal', 'ich weiß', 'das war', 'wir sind', 'so viel', 'aus dem', 'über die',
  'durch die', 'wenn du', 'dass sie', 'ich glaube', 'ganz einfach', 'wie immer', 'nicht so',
];

function frequentFitting(set) {
  return FREQUENT_WORDS.filter((w) => fits(w, set));
}

// Text aus den häufigsten deutschen Wörtern (und Wortverbindungen), damit häufige Wortbilder
// automatisch laufen. Nur Zeichen aus chars, Länge etwa length.
export function wordDrill(chars, length) {
  const set = textSet(chars);
  const L = targetLen(length, 200);
  const rank = new Map(FREQUENT_WORDS.map((w, i) => [w, i]));
  let items = frequentFitting(set).map((w) => ({ t: w, w: 1 / Math.sqrt(rank.get(w) + 4) }));
  if (!hasUpper(set) && items.length < 12) {
    // Ohne Großbuchstaben passen Substantive nur kleingeschrieben (wie in frühen Lektionen).
    const seen = new Set(items.map((it) => it.t));
    for (const w of FREQUENT_WORDS) {
      const v = w.toLowerCase();
      if (!seen.has(v) && fits(v, set)) { seen.add(v); items.push({ t: v, w: 0.6 / Math.sqrt(rank.get(w) + 4) }); }
    }
  }
  if (items.length < 6) {
    const seen = new Set(items.map((it) => it.t));
    for (const w of wordsForChars(set).filter((x) => x.length <= 8 && !x.includes('-'))) {
      if (!seen.has(w)) { seen.add(w); items.push({ t: w, w: 0.08 }); }
    }
  }
  if (!items.length) return patternFallback(set, L);
  const phrases = FREQUENT_PHRASES.filter((p) => fits(p, set));
  const next = () => (phrases.length && Math.random() < 0.25 ? pick(phrases) : weighted(items));
  const text = fillTokens(next, L, { repeat: Math.min(4, Math.max(1, items.length - 1)) });
  return text && fits(text, set) ? text : patternFallback(set, L);
}

// ---------------------------------------------------------------------------
// Natürlicher Text

// Sätze aus erlaubten Wörtern, wenn keine echten Sätze passen (frühe Einheiten).
function wordSentences(set, L) {
  const pool = wordsForChars(set).filter((w) => w.length <= 10 && !w.includes('-'));
  const freq = frequentFitting(set);
  const fl = hasUpper(set) ? freq : freq.filter((w) => w === w.toLowerCase());
  if (!pool.length && !fl.length) return patternFallback(set, L);
  const upper = hasUpper(set);
  const comma = set.has(',');
  const period = set.has('.');
  const sentence = () => {
    const n = 4 + rnd(5);
    const ws = [];
    for (let i = 0, guard = 0; i < n && guard < 40; guard++) {
      const w = fl.length && (Math.random() < 0.5 || !pool.length) ? pick(fl) : pick(pool);
      if (ws[ws.length - 1] === w) continue;
      ws.push(w);
      i++;
    }
    if (comma && ws.length >= 5 && Math.random() < 0.3) ws[1 + rnd(ws.length - 3)] += ',';
    let s = ws.join(' ');
    if (upper) { const c = capFirst(s); if (fits(c, set)) s = c; }
    if (period) s += '.';
    return s;
  };
  const text = fillTokens(sentence, L, { repeat: 4, minF: 0.8, maxF: 1.2 });
  return text && fits(text, set) ? text : patternFallback(set, L);
}

// Natürlicher Text der Länge etwa length: zusammenhängende Ausschnitte aus PARAGRAPHS, wenn alle
// Zeichen erlaubt sind; sonst passende SENTENCES; sonst Sätze aus erlaubten Wörtern.
export function practiceText(chars, length) {
  const set = textSet(chars);
  const L = targetLen(length, 300);
  const paras = PARAGRAPHS.filter((p) => fits(p, set));
  if (paras.length) {
    const order = shuffle(paras);
    const seq = [];
    for (const p of order) seq.push(...splitSentences(p));
    // Start an einem Absatzanfang oder mitten im Absatz, dann der Reihe nach weiter.
    const firstLen = splitSentences(order[0]).length;
    const start = Math.random() < 0.5 ? 0 : rnd(Math.max(1, firstLen));
    let i = start;
    const text = fillTokens(() => {
      const s = seq[i % seq.length];
      i += 1;
      return s;
    }, L, { repeat: 0, minF: 0.8, maxF: 1.25 });
    if (text && fits(text, set)) return text;
  }
  const sents = SENTENCES.filter((s) => fits(s, set));
  if (sents.length >= 4) {
    let bag = shuffle(sents);
    const text = fillTokens((out) => {
      if (!bag.length) bag = shuffle(sents).filter((s) => s !== out[out.length - 1]);
      return bag.pop();
    }, L, { repeat: Math.min(3, sents.length - 1), minF: 0.8, maxF: 1.25 });
    if (text && fits(text, set)) return text;
  }
  return wordSentences(set, L);
}

// ---------------------------------------------------------------------------
// Wiederholung früher gelernter Tasten

// Kurze Gruppen für eine Taste (nur erlaubte Zeichen).
function keyGroups(k, set, pool) {
  const out = [];
  const D = [...'0123456789'].filter((d) => set.has(d));
  const shorts = ['ja', 'so', 'da', 'wo', 'du', 'er', 'es', 'gut', 'wie'].filter((w) => fits(w, set));
  const word = () => pick(pool.filter((w) => w.length <= 6 && w === w.toLowerCase())) || pick(shorts);
  const dd = () => (D.length ? pick(D.filter((d) => d !== '0')) || pick(D) : null);
  if (isLowerLetter(k)) {
    if (k === 'q' && set.has('u')) out.push('qu', 'que', 'qua');
    else if (k === 'c' && set.has('h')) out.push('ch', 'ich', 'ach');
    else if (k === 'ß') out.push('aß', 'ße', 'ieß');
    else {
      out.push(k + k + k);
      const a = anchorOf(k, set);
      if (a) out.push(a + k + a, k + a + k);
    }
    for (const w of pool) if (w.length <= 7 && w.includes(k)) { out.push(w); if (out.length > 8) break; }
  } else if (isUpperLetter(k)) {
    const low = k.toLowerCase();
    for (const w of pool) if (w.startsWith(k) && w.length <= 8) { out.push(w); if (out.length > 6) break; }
    if (set.has(low)) out.push(k + low);
  } else if (isDigit(k)) {
    const d2 = dd();
    if (d2) out.push(d2 + k, k + d2 + k);
    out.push(k + k + k);
  } else {
    const w = word();
    const d = dd();
    switch (k) {
      case ',': case '.': case ';': case ':': case '!': case '?':
        if (w) out.push(w + k);
        break;
      case '(': case ')':
        if (w && set.has('(') && set.has(')')) out.push('(' + w + ')');
        break;
      case '"': case "'":
        if (w) out.push(k + w + k);
        break;
      case '-':
        if (w) out.push(w + '-' + (word() || w));
        break;
      case '%': case '€': case '$':
        if (d) out.push(d + '0 ' + k, d + d + ' ' + k);
        break;
      case '§':
        if (d) out.push('§ ' + d);
        break;
      case '#':
        if (w) out.push('#' + w);
        break;
      case '&':
        if (w) out.push(w + ' & ' + (word() || w));
        break;
      case '@':
        if (w) out.push(w + '@' + (word() || w));
        break;
      case '+': case '=': case '*': case '/':
        if (d) { const e = dd() || d; out.push(d + k + e); }
        break;
      default:
        out.push(k + k);
    }
  }
  return out.filter((g) => g && fits(g, set));
}

// Wiederholung früher gelernter Tasten: gemischt, schwächere (fehleranfällige, langsame,
// selten geübte) Tasten kommen häufiger dran. Vor allem echte Wörter, dazu kurze Gruppen.
export function reviewText(state, chars, length) {
  const set = textSet(chars);
  const L = targetLen(length, 150);
  const keys = isObj(state) && isObj(state.keys) ? state.keys : {};
  const stat = (c) => {
    const s = isObj(keys[c]) ? keys[c] : {};
    return { hits: Math.max(0, num(s.hits)), misses: Math.max(0, num(s.misses)), ms: Math.max(0, num(s.ms)) };
  };
  const pool = wordsForChars(set).filter((w) => w.length <= 12 && !w.includes('-'));
  // Buchstaben: Groß- und Kleinschreibung gemeinsam bewerten.
  const letters = [...set].filter(isLowerLetter);
  const info = letters.map((k) => {
    const a = stat(k);
    const up = k.toUpperCase();
    const b = up !== k && up.length === 1 && set.has(up) ? stat(up) : { hits: 0, misses: 0, ms: 0 };
    const hits = a.hits + b.hits;
    const misses = a.misses + b.misses;
    const tries = hits + misses;
    return { k, tries, rate: tries ? misses / tries : 0, msPer: hits ? (a.ms + b.ms) / hits : 0 };
  });
  const med = median(info.filter((e) => e.tries >= 8 && e.msPer > 0).map((e) => e.msPer));
  const letterItems = info.map((e) => {
    let w = 1;
    if (e.tries >= 8) {
      w += 10 * e.rate;
      if (med > 0 && e.msPer > 0) w += 3 * Math.max(0, e.msPer / med - 1);
    }
    if (e.tries < 30) w += 0.7;   // selten geübt: öfter wiederholen
    return { t: e.k, w };
  });
  const others = [...set].filter((c) => c !== ' ' && !isLetter(c)).map((k) => {
    const s = stat(k);
    const tries = s.hits + s.misses;
    return { t: k, w: 1 + (tries >= 8 ? 4 * (s.misses / tries) : 0.5) };
  });
  const upper = hasUpper(set);
  const groupsCache = new Map();
  const groups = (k) => {
    if (!groupsCache.has(k)) groupsCache.set(k, keyGroups(k, set, pool));
    return groupsCache.get(k);
  };
  // Wörter mit der Taste, dichteste zuerst (Anteil der Taste am Wort).
  const wordsWith = new Map();
  const wordsFor = (k) => {
    if (!wordsWith.has(k)) {
      const up = k.toUpperCase();
      const has = (c) => c === k || (upper && c === up);
      const dens = (w) => [...w].filter(has).length / w.length;
      wordsWith.set(k, pool.filter((w) => [...w].some(has)).sort((a, b) => dens(b) - dens(a)));
    }
    return wordsWith.get(k);
  };
  if (!letterItems.length && !others.length) return '';
  const next = () => {
    const r = Math.random();
    if (others.length && (r < 0.15 || !letterItems.length)) return pick(groups(weighted(others)));
    if (pool.length && r < 0.3) return pick(pool);                  // gemischte Wiederholung
    const k = weighted(letterItems);
    const ws = wordsFor(k);
    if (ws.length && Math.random() < 0.7) {
      const top = ws.slice(0, Math.max(3, Math.ceil(ws.length / 3)));
      return Math.random() < 0.6 ? pick(top) : pick(ws);
    }
    return pick(groups(k)) || pick(ws);
  };
  const text = fillTokens(next, L, { repeat: 3 });
  return text && fits(text, set) ? text : patternFallback(set, L);
}

// ---------------------------------------------------------------------------
// Hilfen ausblenden

// true, wenn Hilfen ausgeblendet werden dürfen: Einstellung fadeGuides nicht aus und jedes
// Nicht-Leerzeichen in chars hat mindestens 40 Treffer bei höchstens 4 % Fehlerquote.
// chars darf auch der Übungstext selbst sein (dann zählen nur die Zeichen, die wirklich vorkommen).
export function shouldFade(state, chars) {
  if (!isObj(state)) return false;
  if (isObj(state.settings) && state.settings.fadeGuides === false) return false;
  const list = [...toSet(chars)].filter((c) => c && c.trim());
  if (!list.length) return false;
  const keys = isObj(state.keys) ? state.keys : {};
  for (const c of list) {
    const k = isObj(keys[c]) ? keys[c] : null;
    if (!k) return false;
    const hits = Math.max(0, num(k.hits));
    const misses = Math.max(0, num(k.misses));
    if (hits < 40) return false;
    if (misses / (hits + misses) > 0.04 + EPS) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Prognose (Potenzgesetz des Übens: wpm = a * Übungsminuten^b)

const MIN_TESTS = 5;
const MIN_DAYS = 3;
const MAX_CAL_DAYS = 3 * 365;
const MIN_LOG_SPREAD = Math.log(1.2);   // Trendlinie: Übungsminuten müssen sich deutlich unterscheiden
// Datum erst, wenn sich die Übungszeit seit dem ersten verwendeten Test mindestens verdoppelt hat:
// Bei kleinerer Spanne ist der Exponent b so unsicher (Standardfehler um 0,4 bei Faktor 1,2),
// dass jedes Datum bedeutungslos wäre.
const DATE_LOG_SPREAD = Math.log(2);
// Vergleichbare Tests: ab Einheit 17 kommen alle Buchstaben vor (inkl. Großschreibung, ä, ü, ß).
// Frühere Tests nutzen nur wenige Tasten; ihr Tempo hängt stark vom Text ab.
export const COMPARABLE_UNIT = 17;

function goalFor(best) {
  if (best < MILESTONE_WPM) return MILESTONE_WPM;
  return Math.min(150, Math.floor(best / 10) * 10 + 10);
}

// Kleinste Quadrate auf log-log: ln(wpm) = ln(a) + b * ln(min).
function fitPower(pts) {
  const n = pts.length;
  if (n < 2) return null;
  const xs = pts.map((p) => Math.log(p.min));
  const ys = pts.map((p) => Math.log(p.wpm));
  const mx = xs.reduce((a, x) => a + x, 0) / n;
  const my = ys.reduce((a, y) => a + y, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
    syy += (ys[i] - my) ** 2;
  }
  if (!(sxx > EPS)) return null;
  const b = sxy / sxx;
  const lnA = my - b * mx;
  let sse = 0;
  const res = [];
  for (let i = 0; i < n; i++) {
    const r = ys[i] - (lnA + b * xs[i]);
    res.push(r);
    sse += r * r;
  }
  const r2 = syy > EPS ? Math.max(0, 1 - sse / syy) : (sse < EPS ? 1 : 0);
  return { a: Math.exp(lnA), lnA, b, r2, res };
}

// Robust gegen Ausreißer: nach dem ersten Fit Punkte mit sehr großem Rest (über 3 robusten
// Standardabweichungen, mindestens 12 % im Log) entfernen (höchstens 20 %) und neu anpassen.
function robustFit(pts) {
  const first = fitPower(pts);
  if (!first) return null;
  const n = pts.length;
  const out = { ...first, kept: pts.map(() => true) };
  if (n < 5) return out;
  const med = median(first.res);
  const mad = median(first.res.map((r) => Math.abs(r - med)));
  const thr = Math.max(3 * 1.4826 * mad, 0.12);
  const maxDrop = Math.floor(n * 0.2);
  const cand = first.res
    .map((r, i) => ({ i, d: Math.abs(r - med) }))
    .filter((e) => e.d > thr)
    .sort((x, y) => y.d - x.d)
    .slice(0, maxDrop);
  if (!cand.length) return out;
  const drop = new Set(cand.map((e) => e.i));
  const keptPts = pts.filter((_, i) => !drop.has(i));
  const xs = keptPts.map((p) => Math.log(p.min));
  if (keptPts.length < 4 || Math.max(...xs) - Math.min(...xs) < MIN_LOG_SPREAD) return out;
  const second = fitPower(keptPts);
  if (!second) return out;
  return { ...second, kept: pts.map((_, i) => !drop.has(i)) };
}

// Übungsminuten pro Übungstag (letzte 14 Tage) und Anteil der Tage mit Übung.
function practiceRhythm(state, history, now) {
  const hist = (Array.isArray(history) ? history : []).filter((h) => isObj(h) && num(h.t) > 0 && num(h.sec) > 0);
  const from = new Date(now.getTime());
  from.setHours(12, 0, 0, 0);
  from.setDate(from.getDate() - 13);
  const fromStr = dayString(from);
  const todayStr = dayString(now);
  const perDay = new Map();
  let firstDay = null;
  for (const h of hist) {
    const d = dayString(new Date(num(h.t)));
    if (!firstDay || d < firstDay) firstDay = d;
    if (d < fromStr || d > todayStr) continue;
    perDay.set(d, (perDay.get(d) || 0) + num(h.sec));
  }
  let minutesPerDay;
  if (perDay.size) {
    let sum = 0;
    for (const v of perDay.values()) sum += v;
    minutesPerDay = sum / perDay.size / 60;
  } else {
    const goal = num(isObj(state) && isObj(state.settings) ? state.settings.dailyGoal : 0);
    minutesPerDay = goal > 0 ? goal : 15;
  }
  minutesPerDay = Math.max(5, Math.round(minutesPerDay * 10) / 10);
  // Anteil der Kalendertage mit Übung (seit Beginn, höchstens 14 Tage zurück).
  let freq = 1;
  if (perDay.size && firstDay) {
    const start = firstDay > fromStr ? firstDay : fromStr;
    const [y, m, d] = start.split('-').map(Number);
    const s = new Date(y, m - 1, d, 12);
    const t = new Date(now.getTime());
    t.setHours(12, 0, 0, 0);
    const span = Math.max(1, Math.min(14, Math.round((t - s) / DAY_MS) + 1));
    freq = clamp(perDay.size / span, 1 / 7, 1);
  }
  return { minutesPerDay, freq };
}

// Test mit allen Buchstaben (ab Einheit 17 bzw. Tempo-Phase)? Tests ohne Angabe gelten als
// nicht vergleichbar.
function comparableTest(t) {
  if (!isObj(t) || t.unit === null || t.unit === undefined || t.unit === '') return false;
  const u = Number(t.unit);
  return Number.isFinite(u) && u >= COMPARABLE_UNIT;
}

function logSpread(pts) {
  if (!pts.length) return 0;
  const xs = pts.map((p) => Math.log(p.min));
  return Math.max(...xs) - Math.min(...xs);
}

// Prognose bis zum nächsten Ziel (Schätzung, kein Versprechen).
// Rückgabe: {
//   status: 'need-data' | 'reached' | 'ok' | 'slow',
//   goal (100, danach 110 ... 150), best (bester Test, WPM),
//   needTests, needDays (wie viele Tests bzw. Testtage noch fehlen, sonst 0),
//   reason (bei 'slow': 'flat' = Trend flach oder fallend, 'far' = Trend steigt, aber das Ziel
//     läge bei der bisherigen Übungszeit pro Tag mehr als 3 Jahre entfernt),
//   tooSoon (true: Trend vorhanden, aber die Übungszeit hat sich seit dem ersten verwendeten
//     Test noch nicht verdoppelt; dann gibt es noch kein Datum, status bleibt 'need-data'),
//   mixed (true: es gibt noch nicht genug vergleichbare Tests ab Einheit 17; der Trend enthält
//     Kurs-Tests mit wenigen Tasten und ergibt deshalb nur eine Trendlinie, kein Datum:
//     status bleibt 'need-data'),
//   minutesPerDay (Ø Übungsminuten pro Übungstag, letzte 14 Tage, mind. 5),
//   minutesNeeded (Übungsminuten bis zum Ziel laut Trend; 0 = Trend liegt schon beim Ziel),
//   days (Kalendertage bis zum Ziel, passend zu date), practiceDays (nötige Übungstage),
//   perWeek (Übungstage pro Woche zuletzt), date (Date, geschätzter Tag),
//   a, b, r2 (Fit wpm = a * min^b; r2 auf log-Skala), curMin (bisherige Übungsminuten),
//   goalMin (Übungsminuten, bei denen der Trend das Ziel erreicht),
//   confidence ('low' | 'medium' | 'high', nur bei 'ok': Punktzahl, r2 und wie weit
//     über die bisherige Übungszeit hinaus verlängert wird),
//   points: [{t, min, wpm, outlier, early, inFit}] (je Tag der erste Test; early = Test aus der
//     Kursphase mit wenigen Tasten; inFit = Punkt bestimmt den Trend; outlier = als Ausreißer
//     aus dem Trend genommen)
// }
// Je Tag zählt der erste Test (im Tagesplan der Test nach dem Aufwärmen), nicht der beste:
// Mehrere Versuche an einem Tag würden die Kurve sonst allein durch Auswahl steiler machen.
// Ohne passende Daten sind die Zahlenfelder null.
export function projection(state, history, now = new Date()) {
  const nowD = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const s = isObj(state) ? state : {};
  const tests = testsOf(s);
  let best = Math.max(0, num(tempoOf(s).best));
  for (const t of tests) best = Math.max(best, num(t.wpm));
  const goal = best >= 150 ? 150 : goalFor(best);
  const { minutesPerDay, freq } = practiceRhythm(s, history, nowD);

  // Erster Test je Tag (nur Tests mit bekannter Übungszeit; testsOf ist nach t sortiert).
  const usable = tests.filter((t) => num(t.practiceSec) > 0);
  const byDay = new Map();
  for (const t of usable) {
    const d = dayString(new Date(num(t.t)));
    if (!byDay.has(d)) byDay.set(d, t);
  }
  const daily = [...byDay.values()].sort((a, b) => num(a.t) - num(b.t));
  const points = daily.map((t) => ({
    t: num(t.t), min: Math.max(1, num(t.practiceSec) / 60), wpm: num(t.wpm),
    outlier: false, early: !comparableTest(t), inFit: false,
  }));
  const totalMin = num(isObj(s.totals) ? s.totals.sec : 0) / 60;
  const curMin = Math.round(Math.max(totalMin, points.length ? points[points.length - 1].min : 0) * 10) / 10;

  // Nur vergleichbare Tests anpassen, sobald es davon genug gibt (genug Tests, Tage und Spanne
  // für ein Datum); sonst alle Tests, aber als "gemischt" gekennzeichnet.
  const compPts = points.filter((p) => !p.early);
  const compEnough = usable.filter(comparableTest).length >= MIN_TESTS && compPts.length >= MIN_DAYS;
  const compReady = compEnough && logSpread(compPts) >= DATE_LOG_SPREAD;
  const fitPts = compReady ? compPts : points;

  const out = {
    status: 'need-data', goal, best: Math.round(best),
    needTests: Math.max(0, MIN_TESTS - usable.length),
    needDays: Math.max(0, MIN_DAYS - points.length),
    tooSoon: false, mixed: !compReady && points.some((p) => p.early), reason: null,
    minutesPerDay, minutesNeeded: null, days: null, practiceDays: null,
    perWeek: Math.round(freq * 7 * 10) / 10, date: null,
    a: null, b: null, r2: null, curMin, goalMin: null, confidence: null, points,
  };

  let fit = null;
  const spread = logSpread(fitPts);
  if (!out.needTests && !out.needDays) {
    if (spread >= MIN_LOG_SPREAD) fit = robustFit(fitPts);
    if (!fit) out.needDays = 1;   // Übungszeit liegt noch zu eng beieinander
  }
  if (fit) {
    fit.kept.forEach((k, i) => { fitPts[i].outlier = !k; fitPts[i].inFit = k; });
    out.a = Math.round(fit.a * 1000) / 1000;
    out.b = Math.round(fit.b * 10000) / 10000;
    out.r2 = Math.round(fit.r2 * 1000) / 1000;
  }
  if (best >= 150) { out.status = 'reached'; return out; }
  if (!fit) return out;
  // Gemischte Tests (Kursphase): nur Trendlinie, kein Datum. Im Kurs steigt das Tempo schnell,
  // weil jede Einheit die neuen Tasten vertrauter macht und die Texte sich ändern; ein Fit darüber
  // ergibt oft b nahe 1 und damit 100 WPM "in wenigen Wochen". Das wäre eine falsche Hoffnung.
  if (out.mixed) {
    // Genug Tests mit allen Buchstaben, nur die Übungszeit seit dem ersten hat sich noch nicht verdoppelt.
    if (compEnough) out.tooSoon = true;
    return out;
  }
  // Trend ja, Datum noch nicht: Die Übungszeit muss sich erst etwa verdoppeln.
  if (spread < DATE_LOG_SPREAD) { out.tooSoon = true; return out; }

  if (fit.b <= 0.02) { out.status = 'slow'; out.reason = 'flat'; return out; }
  const goalMin = Math.exp((Math.log(goal) - fit.lnA) / fit.b);
  if (!Number.isFinite(goalMin)) { out.status = 'slow'; out.reason = 'flat'; return out; }
  const need = Math.max(0, goalMin - curMin);
  const practiceDays = need > 0 ? Math.ceil(need / minutesPerDay) : 0;
  const days = practiceDays > 0 ? Math.ceil(practiceDays / freq) : 0;
  if (!Number.isFinite(days) || days > MAX_CAL_DAYS) {
    // Der Trend steigt, aber bei der bisherigen Übungszeit pro Tag läge das Ziel über 3 Jahre entfernt.
    out.status = 'slow';
    out.reason = 'far';
    out.goalMin = Number.isFinite(goalMin) ? Math.round(goalMin) : null;
    out.minutesNeeded = Number.isFinite(goalMin) ? Math.round(need) : null;
    return out;
  }
  const date = new Date(nowD.getTime());
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  // Wie belastbar ist die Schätzung? Wenige Punkte, schwacher Fit oder weite
  // Verlängerung über die bisherige Übungszeit hinaus machen sie unsicherer.
  // "high" nur, wenn das Ziel höchstens bei der doppelten bisherigen Übungszeit liegt: Weiter
  // hinaus ist jede Verlängerung einer Lernkurve unsicher (Modellwahl, Plateaus).
  const kept = fit.kept.filter(Boolean).length;
  const stretch = curMin > 0 ? goalMin / curMin : Infinity;
  out.confidence = kept >= 14 && fit.r2 >= 0.7 && stretch <= 2 ? 'high'
    : kept < 7 || fit.r2 < 0.4 || stretch > 8 ? 'low' : 'medium';
  out.status = 'ok';
  out.goalMin = Math.round(goalMin);
  out.minutesNeeded = Math.round(need);
  out.practiceDays = practiceDays;
  out.days = days;
  out.date = date;
  return out;
}
