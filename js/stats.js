// Auswertung: Sterne, Fehlerquoten je Taste, Kennzahlen für Kurs- und Statistikseite.
// Reine Logik ohne DOM und ohne Speicherzugriff (Daten kommen als Parameter).

import { LESSONS, charsUpToUnit, lessonById } from './course.js';

const EPS = 1e-9;
const MIN_RATE_TRIES = 5;   // keyRates: ab so vielen Versuchen
const MIN_WEAK_TRIES = 8;   // weakestKeys: ab so vielen Versuchen
const MIN_LEARNED_UNIT = 6; // Spiele brauchen genug Wörter

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// 0 bis 3 Sterne für ein Ergebnis {apm, acc} und ein APM-Ziel.
export function starsFor(res, target) {
  if (!res) return 0;
  const acc = num(res.acc);
  const apm = num(res.apm);
  const t = Math.max(0, num(target));
  if (acc + EPS < 0.90) return 0;
  if (acc + EPS >= 0.97 && apm + EPS >= t * 1.25) return 3;
  if (acc + EPS >= 0.94 && apm + EPS >= t) return 2;
  return 1;
}

function entries(keysStats) {
  const out = [];
  if (!keysStats || typeof keysStats !== 'object') return out;
  for (const [ch, s] of Object.entries(keysStats)) {
    if (!s || typeof s !== 'object' || ch === ' ' || !ch) continue;
    const hits = Math.max(0, num(s.hits));
    const misses = Math.max(0, num(s.misses));
    const ms = Math.max(0, num(s.ms));
    out.push({ ch, hits, misses, ms, tries: hits + misses });
  }
  return out;
}

// Fehlerquote je Taste (nur Tasten mit mindestens 5 Versuchen).
export function keyRates(keysStats) {
  const out = {};
  for (const e of entries(keysStats)) {
    if (e.tries >= MIN_RATE_TRIES) out[e.ch] = e.misses / e.tries;
  }
  return out;
}

// Schwächste Tasten: absteigend nach Fehlerquote, bei Gleichstand die langsamere zuerst.
export function weakestKeys(keysStats, n = 5) {
  const list = entries(keysStats)
    .filter((e) => e.tries >= MIN_WEAK_TRIES)
    .map((e) => ({
      ch: e.ch,
      rate: e.misses / e.tries,
      hits: e.hits,
      misses: e.misses,
      msPer: e.hits ? Math.round(e.ms / e.hits) : 0,
    }));
  list.sort((a, b) => (b.rate - a.rate) || (b.msPer - a.msPer) || (b.misses - a.misses) || (a.ch < b.ch ? -1 : 1));
  const count = Math.max(0, Math.floor(num(n)));
  return list.slice(0, count);
}

function dayString(d) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Kennzahlen für Kopfzeile, Kursseite und Statistik.
// `now` ist nur für Tests gedacht.
export function summary(state, history, now = new Date()) {
  const s = state && typeof state === 'object' ? state : {};
  const hist = Array.isArray(history) ? history.filter((h) => h && typeof h === 'object') : [];
  const lessons = s.lessons && typeof s.lessons === 'object' ? s.lessons : {};

  let bestApm = 0;
  for (const h of hist) bestApm = Math.max(bestApm, num(h.apm));
  for (const l of Object.values(lessons)) if (l) bestApm = Math.max(bestApm, num(l.apm));

  const last = hist.slice(-10);
  const avgApm = last.length ? Math.round(last.reduce((a, h) => a + num(h.apm), 0) / last.length) : 0;
  const avgAcc = last.length ? last.reduce((a, h) => a + Math.min(1, Math.max(0, num(h.acc))), 0) / last.length : 0;

  const todayStr = dayString(now);
  const y = new Date(now.getTime());
  y.setDate(y.getDate() - 1);
  const yesterdayStr = dayString(y);

  const streakObj = s.streak || {};
  const streak = (streakObj.last === todayStr || streakObj.last === yesterdayStr) ? Math.max(0, num(streakObj.count)) : 0;

  const daily = s.daily || {};
  const todaySec = daily.date === todayStr ? Math.max(0, num(daily.sec)) : 0;

  const goalMin = num(s.settings && s.settings.dailyGoal) || 15;   // Standard-Tagesziel (storage.js)

  let lessonsDone = 0;
  let starsTotal = 0;
  for (const l of LESSONS) {
    const st = Math.min(3, Math.max(0, num(lessons[l.id] && lessons[l.id].stars)));
    if (st >= 1) lessonsDone += 1;
    starsTotal += st;
  }

  const totals = s.totals || {};
  return {
    bestApm: Math.round(bestApm),
    avgApm,
    avgAcc,
    totalSec: Math.max(0, num(totals.sec)),
    sessions: Math.max(0, num(totals.sessions)),
    streak,
    todaySec,
    goalSec: Math.round(goalMin * 60),
    lessonsDone,
    starsTotal,
    starsMax: LESSONS.length * 3,
  };
}

// Zeichen der höchsten Einheit mit mindestens einem Stern (mindestens Einheit u06).
export function learnedChars(state) {
  const lessons = state && state.lessons && typeof state.lessons === 'object' ? state.lessons : {};
  let top = 0;
  for (const [id, p] of Object.entries(lessons)) {
    if (!p || num(p.stars) < 1) continue;
    const l = lessonById(id);
    if (l && l.unitIndex > top) top = l.unitIndex;
  }
  return charsUpToUnit(Math.max(MIN_LEARNED_UNIT, top));
}
