// Fortschritt speichern: nur im localStorage dieses Browsers.
//
// Mehrere Tabs teilen sich diesen Speicher. Darum gilt: Vor jeder Änderung store.sync() aufrufen,
// dann ändern, dann speichern. Sonst überschreibt ein Tab mit altem Stand die Daten eines anderen.
//
// state.bigrams, state.tempo, state.plan, daily.newUnits, settings.fadeGuides/limitNew,
// Tagesziel 10/15/20/30. Ältere gespeicherte Stände ergänzt normalize mit Standardwerten.

const LOCAL_KEY = 'tippwerk:v1';
const PREFS_KEY = 'tippwerk:prefs';
const HIST_CAP = 400;
const BIGRAM_CAP = 600;          // höchstens so viele Buchstabenfolgen (kleinste n fliegen raus)
const BIGRAM_DECAY_AT = 300;     // ab n > 300 halbieren: neuere Daten zählen mehr
const TESTS_CAP = 365;           // Tempotests (älteste zuerst)
const MAX_LEVEL = 24;            // Stufen der Tempoleiter
const DEFAULT_GOAL = 15;         // Tagesziel in Minuten (erlaubt 10/15/20/30)

const defaults = () => ({
  v: 1, updatedAt: 0,
  lessons: {}, keys: {},
  settings: { stopOnError: true, sound: true, colored: true, hands: true, unlockAll: false, dailyGoal: DEFAULT_GOAL, fadeGuides: true, limitNew: true },
  games: { regen: 0, sprint: 0 },
  streak: { last: '', count: 0 },
  daily: { date: '', sec: 0, newUnits: [] },
  totals: { sec: 0, keys: 0, sessions: 0 },
  bigrams: {},
  tempo: { level: 0, best: 0, tests: [] },
  plan: { date: '', minutes: DEFAULT_GOAL, phase: 'course', steps: [], done: [], savedAt: 0 },
});

export function today(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function yesterday() { const d = new Date(); d.setDate(d.getDate() - 1); return today(d); }

function readLocal(key) { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch { return null; } }
function writeLocal(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* privat/gesperrt */ } }

/* ---------- Hilfen für die Felder für Tagesplan und Tempo ---------- */

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const nonNeg = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };

// Tagesziel auf 10/15/20/30 Minuten bringen (alte 5 -> 10, Unsinn -> Standard).
function normGoal(v, def = DEFAULT_GOAL) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return def;
  if (n <= 12) return 10;
  if (n <= 17) return 15;
  if (n <= 25) return 20;
  return 30;
}

// Stabile Ordnung für Schritt- und Einheiten-IDs: "s2" vor "s10", sonst nach Zeichen.
function idCmp(a, b) {
  const ma = /^(\D*)(\d+)$/.exec(a);
  const mb = /^(\D*)(\d+)$/.exec(b);
  if (ma && mb && ma[1] === mb[1] && Number(ma[2]) !== Number(mb[2])) return Number(ma[2]) - Number(mb[2]);
  return a < b ? -1 : a > b ? 1 : 0;
}
function idSet(...lists) {
  const s = new Set();
  for (const l of lists) if (Array.isArray(l)) for (const x of l) if (typeof x === 'string' && x) s.add(x);
  return [...s].sort(idCmp);
}

// Folge aus genau zwei Zeichen, keines davon ein Leerzeichen.
const isBigramKey = (k) => typeof k === 'string' && [...k].length === 2 && !/\s/.test(k);

// Rangfolge zum Kappen: mehr n, dann mehr Fehler, dann mehr ms (kleinste n fliegen raus).
function bigramCmp(x, y) {
  return (x.n - y.n) || (x.misses - y.misses) || (x.ms - y.ms);
}
function capBigrams(map) {
  const keys = Object.keys(map);
  if (keys.length <= BIGRAM_CAP) return map;
  keys.sort((a, b) => bigramCmp(map[b], map[a]) || (a < b ? -1 : a > b ? 1 : 0));
  const out = {};
  for (const k of keys.slice(0, BIGRAM_CAP)) out[k] = map[k];
  return out;
}
function normBigrams(v) {
  const out = {};
  if (!isObj(v)) return out;
  for (const [k, e] of Object.entries(v)) {
    if (!isBigramKey(k) || !isObj(e)) continue;
    const n = nonNeg(e.n), ms = nonNeg(e.ms), misses = nonNeg(e.misses);
    if (!n && !misses) continue;
    out[k] = { n, ms, misses };
  }
  return capBigrams(out);
}

// Tempotests: nach t eindeutig, älteste zuerst, höchstens 365.
function normTests(list) {
  const map = new Map();
  for (const it of Array.isArray(list) ? list : []) {
    if (isObj(it) && Number(it.t) > 0) map.set(Number(it.t), it);
  }
  return [...map.values()].sort((a, b) => Number(a.t) - Number(b.t)).slice(-TESTS_CAP);
}
function normTempo(v) {
  const o = isObj(v) ? v : {};
  const lv = Math.floor(nonNeg(o.level));
  return { ...o, level: Math.min(MAX_LEVEL, lv), best: nonNeg(o.best), tests: normTests(o.tests) };
}

function normPlan(v) {
  const o = isObj(v) ? v : {};
  const out = {
    ...o,
    date: typeof o.date === 'string' ? o.date : '',
    minutes: normGoal(o.minutes),
    phase: o.phase === 'tempo' ? 'tempo' : 'course',
    steps: Array.isArray(o.steps) ? o.steps.filter(isObj) : [],
    done: idSet(o.done),
    savedAt: nonNeg(o.savedAt),
  };
  if (typeof out.pid !== 'string' || !out.pid) delete out.pid;
  return out;
}

const unitOf = (lessonId) => { const m = /^([^-]+)-/.exec(String(lessonId || '')); return m ? m[1] : ''; };

function normalize(p) {
  const d = defaults();
  const o = p && typeof p === 'object' ? p : {};
  const settings = { ...d.settings, ...(o.settings || {}) };
  settings.dailyGoal = normGoal(settings.dailyGoal);
  const daily = { ...d.daily, ...(o.daily || {}) };
  daily.newUnits = idSet(daily.newUnits);
  return {
    ...d, ...o,
    settings,
    games: { ...d.games, ...(o.games || {}) },
    streak: { ...d.streak, ...(o.streak || {}) },
    daily,
    totals: { ...d.totals, ...(o.totals || {}) },
    lessons: { ...(o.lessons || {}) },
    keys: { ...(o.keys || {}) },
    bigrams: normBigrams(o.bigrams),
    tempo: normTempo(o.tempo),
    plan: normPlan(o.plan),
  };
}

// Verlauf: nach t eindeutig, älteste zuerst, höchstens HIST_CAP Einträge.
function normHist(items) {
  const map = new Map();
  for (const it of Array.isArray(items) ? items : []) if (it && typeof it === 'object' && Number(it.t) > 0) map.set(it.t, it);
  return [...map.values()].sort((x, y) => x.t - y.t).slice(-HIST_CAP);
}
const plain = (v) => JSON.parse(JSON.stringify(v));

// Der gespeicherte Text, den dieser Tab zuletzt gelesen oder geschrieben hat.
let seen = null;

export const store = {
  state: normalize(null),
  history: [],
  prefs: { platform: null, theme: 'system' },
  savePrefs() { writeLocal(PREFS_KEY, this.prefs); },

  // Übernimmt, was inzwischen gespeichert wurde (anderer Tab). Gibt true zurück, wenn sich der
  // Fortschritt geändert hat. Ist der Speicher gesperrt oder kaputt, bleibt der Stand im Tab.
  sync() {
    const prefs = readLocal(PREFS_KEY);
    if (prefs) this.prefs = { platform: null, theme: 'system', ...prefs };
    let raw;
    let data;
    try {
      raw = localStorage.getItem(LOCAL_KEY);
      if (raw === seen) return false;
      data = JSON.parse(raw);
    } catch { return false; }
    seen = raw;
    this.state = normalize(data?.state);
    this.history = normHist(data?.history);
    return true;
  },

  save() {
    const raw = JSON.stringify({ state: this.state, history: this.history });
    try { localStorage.setItem(LOCAL_KEY, raw); seen = raw; } catch { /* privat/gesperrt/voll */ }
  },

  touch() { this.state.updatedAt = Date.now(); },

  // Eine abgeschlossene Übung eintragen.
  record(res, meta = {}) {
    this.sync();
    const s = this.state;
    const day = today();
    if (s.daily.date !== day) s.daily = { date: day, sec: 0, newUnits: [] };
    if (!Array.isArray(s.daily.newUnits)) s.daily.newUnits = [];
    if (meta.lessonId) {
      // Neue Einheit: noch keine Lektion dieser Einheit wurde je gespielt.
      const unit = unitOf(meta.lessonId);
      if (unit && !Object.entries(s.lessons).some(([id, l]) => unitOf(id) === unit && l && ((l.plays || 0) > 0 || (l.stars || 0) > 0))) {
        s.daily.newUnits = idSet(s.daily.newUnits, [unit]);
      }
      const l = s.lessons[meta.lessonId] || { stars: 0, apm: 0, acc: 0, plays: 0 };
      s.lessons[meta.lessonId] = {
        stars: Math.max(l.stars, meta.stars || 0), apm: Math.max(l.apm, res.apm),
        acc: Math.max(l.acc, Math.round(res.acc * 1000) / 1000), plays: l.plays + 1,
      };
    }
    for (const [ch, k] of Object.entries(res.perKey || {})) {
      if (ch === ' ') continue;
      const o = s.keys[ch] || { hits: 0, misses: 0, ms: 0 };
      s.keys[ch] = { hits: o.hits + k.hits, misses: o.misses + k.misses, ms: Math.round(o.ms + k.ms) };
    }
    // Buchstabenfolgen einmischen; große Zähler halbieren (neuere Daten zählen mehr), dann kappen.
    if (!isObj(s.bigrams)) s.bigrams = {};
    let bgChanged = false;
    for (const [bg, b] of Object.entries(res.perBigram || {})) {
      if (!isBigramKey(bg) || !isObj(b)) continue;
      const add = { n: nonNeg(b.n), ms: nonNeg(b.ms), misses: nonNeg(b.misses) };
      if (!add.n && !add.misses) continue;
      const o = s.bigrams[bg] || { n: 0, ms: 0, misses: 0 };
      let n = nonNeg(o.n) + add.n;
      let ms = nonNeg(o.ms) + add.ms;
      let misses = nonNeg(o.misses) + add.misses;
      if (n > BIGRAM_DECAY_AT) { n = Math.round(n / 2); ms = ms / 2; misses = Math.round(misses / 2); }
      s.bigrams[bg] = { n, ms: Math.round(ms), misses };
      bgChanged = true;
    }
    if (bgChanged) s.bigrams = capBigrams(s.bigrams);
    s.totals.sec += res.sec; s.totals.keys += res.keystrokes; s.totals.sessions += 1;
    s.daily.sec += res.sec;
    if (s.streak.last !== day) s.streak = { last: day, count: s.streak.last === yesterday() ? s.streak.count + 1 : 1 };
    // Zeitstempel eindeutig und aufsteigend: Verlauf und Tempotests sind nach t eindeutig;
    // zwei Übungen in derselben Millisekunde würden sonst eine verschlucken.
    const lastHist = this.history.length ? Number(this.history[this.history.length - 1].t) || 0 : 0;
    const lastTest = isObj(s.tempo) && Array.isArray(s.tempo.tests) && s.tempo.tests.length
      ? Number(s.tempo.tests[s.tempo.tests.length - 1].t) || 0 : 0;
    const t = Math.max(Date.now(), lastHist + 1, lastTest + 1);
    const acc = Math.round(res.acc * 1000) / 1000;
    this.history.push({ t, id: meta.lessonId || meta.kind || 'frei', title: meta.title || '', apm: res.apm, acc, sec: res.sec });
    if (this.history.length > HIST_CAP) this.history = this.history.slice(-HIST_CAP);
    if (meta.kind === 'tempotest') {
      if (!isObj(s.tempo)) s.tempo = normTempo(s.tempo);
      const wpm = nonNeg(res.wpm);
      const ro = Number.isFinite(res.rollover) ? Math.round(Math.min(1, Math.max(0, res.rollover)) * 1000) / 1000 : null;
      const tests = Array.isArray(s.tempo.tests) ? s.tempo.tests : [];
      // unit: Zeichenvorrat des Tests (Einheit), damit die Prognose nur vergleichbare Tests anpassen kann.
      const u = meta.unitIndex === null || meta.unitIndex === undefined ? NaN : Math.floor(Number(meta.unitIndex));
      tests.push({ t, wpm, acc, sec: res.sec, chars: res.chars, practiceSec: s.totals.sec, rollover: ro, unit: Number.isFinite(u) && u >= 0 ? u : null });
      s.tempo.tests = tests.length > TESTS_CAP ? tests.slice(-TESTS_CAP) : tests;
      s.tempo.best = Math.max(nonNeg(s.tempo.best), wpm);
    }
    this.touch();
    this.save();
  },

  setGameBest(game, score) {
    this.sync();
    if (score > (this.state.games[game] || 0)) { this.state.games[game] = score; this.touch(); this.save(); return true; }
    return false;
  },

  // Tagesplan ablegen (Kopie, normalisiert). Gibt den gespeicherten Plan zurück.
  // Die Kennung des Plans (pid, von plan.js beim Bauen vergeben) bleibt erhalten. Kein touch():
  // Ein neu gebauter Plan ist noch keine Übung.
  setPlan(plan) {
    let p = {};
    try { p = plain(plan || {}); } catch { p = {}; }
    this.sync();
    this.state.plan = normPlan({ ...p, savedAt: Math.max(Date.now(), nonNeg(this.state.plan && this.state.plan.savedAt) + 1) });
    this.save();
    return this.state.plan;
  },

  // Schritt des heutigen Plans als erledigt markieren (nur, wenn der Plan von heute ist und, wenn
  // pid angegeben ist, noch derselbe Plan wie beim Start des Schritts).
  markStep(stepId, pid) {
    this.sync();
    const p = this.state.plan;
    if (!isObj(p) || p.date !== today() || typeof stepId !== 'string' || !stepId) return false;
    if (typeof pid === 'string' && pid && typeof p.pid === 'string' && p.pid && p.pid !== pid) return false;
    const done = Array.isArray(p.done) ? p.done : [];
    if (done.includes(stepId)) return false;
    p.done = idSet(done, [stepId]);
    this.save();
    return true;
  },

  // Bestandene Tempostufen: nur erhöhen (0 bis 24).
  setTempoLevel(n) {
    this.sync();
    if (!isObj(this.state.tempo)) this.state.tempo = normTempo(this.state.tempo);
    const v = Math.min(MAX_LEVEL, Math.floor(nonNeg(n)));
    if (v <= (this.state.tempo.level || 0)) return false;
    this.state.tempo.level = v;
    this.touch();
    this.save();
    return true;
  },

  resetAll() {
    this.state = defaults();
    this.touch();
    this.history = [];
    this.save();
  },
};
store.sync();   // beim Start den gespeicherten Stand laden

// Nur für Tests (dev/test-storage.mjs): reine Hilfsfunktionen ohne Speicherzugriff.
export const _internal = { defaults, normalize, normHist, normGoal, capBigrams };
