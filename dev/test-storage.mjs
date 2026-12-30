// Tests für Tagesplan und Tempo in storage.js und engine.js (ohne Browser, ohne localStorage).
//  - normalize: Standardwerte der neuen Felder, Tagesziel 5 -> 10, Standard 15.
//  - gespeicherte Stände: alte Felder bleiben lesbar, Laden aus localStorage.
//  - record: perBigram mit Halbierung und Kappung, Tempotest (inkl. Rollover), neue Einheiten.
//  - setPlan, markStep (Datumsprüfung), setTempoLevel (nur erhöhen), Zurücksetzen.
//  - engine: perBigram und Rollover mit künstlichen Tastenzeiten (mit und ohne keyup).
//
// Aufruf: node dev/test-storage.mjs   (Exit-Code 1 bei Fehlern)

let clock = 1000;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true, writable: true });

const { store, today, _internal } = await import('../js/storage.js');
const { TypingSession, keyFromEvent } = await import('../js/engine.js');
const { defaults, normalize, normHist } = _internal;

let checks = 0;
const fails = [];
function ok(cond, msg) { checks += 1; if (!cond) fails.push(msg); return !!cond; }
function eq(a, b, msg) { return ok(Object.is(a, b), `${msg}: erwartet ${JSON.stringify(b)}, erhalten ${JSON.stringify(a)}`); }
function same(a, b, msg) { return ok(canon(a) === canon(b), `${msg}:\n    A ${canon(a).slice(0, 400)}\n    B ${canon(b).slice(0, 400)}`); }
function section(name) { console.log(`- ${name}`); }

function canon(v) {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  }
  const s = JSON.stringify(v);
  return s === undefined ? 'null' : s;
}
const NEW_FIELDS = (s) => ({ bigrams: s.bigrams, tempo: s.tempo, plan: s.plan, newUnits: s.daily.newUnits, daily: s.daily });

/* ---------- 1. normalize und Standardwerte ---------- */

section('normalize und Standardwerte');
{
  const d = normalize(null);
  eq(d.settings.dailyGoal, 15, 'Standard-Tagesziel 15');
  eq(d.settings.fadeGuides, true, 'fadeGuides Standard');
  eq(d.settings.limitNew, true, 'limitNew Standard');
  same(d.bigrams, {}, 'bigrams leer');
  same(d.tempo, { level: 0, best: 0, tests: [] }, 'tempo Standard');
  same(d.plan, { date: '', minutes: 15, phase: 'course', steps: [], done: [], savedAt: 0 }, 'plan Standard');
  same(d.daily, { date: '', sec: 0, newUnits: [] }, 'daily Standard');
  eq(normalize({ settings: { dailyGoal: 5 } }).settings.dailyGoal, 10, 'Tagesziel 5 -> 10');
  for (const g of [10, 15, 20, 30]) eq(normalize({ settings: { dailyGoal: g } }).settings.dailyGoal, g, `Tagesziel ${g} bleibt`);
  eq(normalize({ settings: { dailyGoal: 'x' } }).settings.dailyGoal, 15, 'Tagesziel ungültig -> 15');
  eq(normalize({ settings: { dailyGoal: 60 } }).settings.dailyGoal, 30, 'Tagesziel 60 -> 30');
  eq(normalize({ settings: { fadeGuides: false, limitNew: false } }).settings.fadeGuides, false, 'fadeGuides false bleibt');
  // Alter Stand (vor Tagesplan und Tempo) bleibt vollständig erhalten.
  const old = {
    v: 1, updatedAt: 5, lessons: { 'u01-1': { stars: 2, apm: 50, acc: 0.95, plays: 3 } }, keys: { f: { hits: 9, misses: 1, ms: 900 } },
    settings: { stopOnError: false, sound: false, colored: true, hands: false, unlockAll: true, dailyGoal: 5 },
    games: { regen: 10, sprint: 120 }, streak: { last: '2026-11-16', count: 4 }, daily: { date: '2026-11-16', sec: 300 }, totals: { sec: 900, keys: 400, sessions: 7 },
  };
  const n = normalize(old);
  eq(n.lessons['u01-1'].stars, 2, 'alter Stand: Lektionen');
  eq(n.keys.f.hits, 9, 'alter Stand: Tasten');
  eq(n.settings.stopOnError, false, 'alter Stand: Einstellung stopOnError');
  eq(n.settings.unlockAll, true, 'alter Stand: unlockAll');
  eq(n.settings.dailyGoal, 10, 'alter Stand: Tagesziel migriert');
  eq(n.settings.fadeGuides, true, 'alter Stand: fadeGuides ergänzt');
  same(n.daily.newUnits, [], 'alter Stand: newUnits ergänzt');
  eq(n.daily.sec, 300, 'alter Stand: daily.sec');
  eq(n.games.sprint, 120, 'alter Stand: Spiele');
  // Kaputte Werte
  const bad = normalize({ bigrams: { ab: { n: 3, ms: 300, misses: 1 }, 'a ': { n: 5 }, abc: { n: 9 }, xy: null, zz: { n: -4, ms: 'q', misses: 0 } }, tempo: { level: 99, best: -5, tests: [null, { t: 0 }, { t: 7, wpm: 30 }, { t: 3, wpm: 20 }] }, plan: { date: 7, phase: 'x', minutes: 5, steps: 'nein', done: ['s3', 's1', 's3', 4, 's10', 's2'] }, daily: { newUnits: 'u01' } });
  same(Object.keys(bad.bigrams), ['ab'], 'bigrams: nur gültige Paare');
  eq(bad.tempo.level, 24, 'tempo.level höchstens 24');
  eq(bad.tempo.best, 0, 'tempo.best nicht negativ');
  same(bad.tempo.tests.map((t) => t.t), [3, 7], 'tests gefiltert und sortiert');
  same(bad.plan, { date: '', minutes: 10, phase: 'course', steps: [], done: ['s1', 's2', 's3', 's10'], savedAt: 0 }, 'plan normalisiert (done sortiert, eindeutig)');
  same(bad.daily.newUnits, [], 'newUnits kein Array -> leer');
}

/* ---------- 2. Verlauf und Tempotests ---------- */

section('Verlauf und Tempotests');
{
  same(normHist([{ t: 2 }, { t: 1 }, { t: 2 }, null, { t: 0 }]), [{ t: 1 }, { t: 2 }], 'Verlauf: nach t eindeutig und sortiert');
  same(normHist({}), [], 'Verlauf: kein Array -> leer');
  eq(normHist(Array.from({ length: 450 }, (_, i) => ({ t: i + 1 }))).length, 400, 'Verlauf auf 400 gekappt');
  const many = normalize({ tempo: { tests: Array.from({ length: 400 }, (_, i) => ({ t: i + 1, wpm: 30 })) } });
  eq(many.tempo.tests.length, 365, 'Tests auf 365 gekappt');
  eq(many.tempo.tests[0].t, 36, 'Tests: älteste fliegen raus');
}

/* ---------- 3. Gespeicherte Daten ---------- */

section('Gespeicherte Daten laden');
{
  // Stand einer früheren Fassung mit zusätzlichen Feldern: alles Übrige bleibt lesbar.
  const saved = {
    state: { v: 1, updatedAt: 5, settingsAt: 4, resetAt: 1, lessons: { 'u01-1': { stars: 3, apm: 80, acc: 1, plays: 2 } },
      settings: { sound: false }, bigrams: { en: { n: 4, ms: 400, misses: 1, v: 9 } } },
    history: [{ t: 2, id: 'u01-1', apm: 80, acc: 1, sec: 30 }],
  };
  const mem = new Map([['tippwerk:v1', JSON.stringify(saved)]]);
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  const S = (await import('../js/storage.js?laden')).store;
  eq(S.state.lessons['u01-1'].stars, 3, 'Laden: Lektionen');
  eq(S.state.settings.sound, false, 'Laden: Einstellungen');
  same(S.state.bigrams.en, { n: 4, ms: 400, misses: 1 }, 'Laden: Folgen');
  eq(S.history.length, 1, 'Laden: Verlauf');
  S.setGameBest('regen', 7);
  const back = JSON.parse(mem.get('tippwerk:v1'));
  eq(back.state.games.regen, 7, 'Speichern: sofort in localStorage');
  eq(back.history.length, 1, 'Speichern: Verlauf bleibt');
  S.resetAll();
  const empty = JSON.parse(mem.get('tippwerk:v1'));
  same(empty.state.lessons, {}, 'Zurücksetzen: Lektionen gelöscht');
  same(empty.history, [], 'Zurücksetzen: Verlauf gelöscht');
  delete globalThis.localStorage;
}

/* ---------- Zwei Tabs, ein Speicher ---------- */

section('Zwei Tabs: keiner überschreibt den anderen');
{
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  const A = (await import('../js/storage.js?tabA')).store;
  const B = (await import('../js/storage.js?tabB')).store;
  const saved = () => JSON.parse(mem.get('tippwerk:v1'));
  const res = { apm: 100, wpm: 20, acc: 1, sec: 30, keystrokes: 50, perKey: {} };

  A.record(res, { lessonId: 'u01-1', stars: 3 });
  B.setPlan({ date: today(), steps: [{ id: 's1' }, { id: 's2' }] });   // Tageswechsel, ohne Klick
  eq(saved().state.lessons['u01-1']?.stars, 3, 'Plan in B: Lektion aus A bleibt');
  eq(saved().history.length, 1, 'Plan in B: Verlauf aus A bleibt');
  B.record(res, { lessonId: 'u01-2', stars: 2 });
  eq(Object.keys(saved().state.lessons).length, 2, 'Üben in B: beide Lektionen');
  eq(saved().state.totals.sessions, 2, 'Üben in B: beide Übungen gezählt');
  A.markStep('s1');
  B.markStep('s2');
  same(saved().state.plan.done, ['s1', 's2'], 'Planschritte aus beiden Tabs');
  A.setTempoLevel(5);
  B.setTempoLevel(2);
  eq(saved().state.tempo.level, 5, 'Tempostufe sinkt nicht');
  A.setGameBest('regen', 50);
  B.setGameBest('regen', 10);
  eq(saved().state.games.regen, 50, 'kleinerer Rekord überschreibt nicht');

  // Einstellungen (Design, Tastaturlayout)
  A.sync?.(); A.prefs.theme = 'dark'; A.savePrefs();
  B.sync?.(); B.prefs.platform = 'mac'; B.savePrefs();
  eq(JSON.parse(mem.get('tippwerk:prefs')).theme, 'dark', 'Design aus A bleibt');

  A.resetAll();
  B.setGameBest('sprint', 1);
  same(saved().state.lessons, {}, 'nach Zurücksetzen: keine alten Lektionen');
  same(saved().history, [], 'nach Zurücksetzen: kein alter Verlauf');

  // Speicher voll: der Tab behält, was er nicht speichern konnte.
  globalThis.localStorage.setItem = () => { throw new Error('voll'); };
  A.record(res, { lessonId: 'u01-1', stars: 1 });
  A.record(res, { lessonId: 'u01-2', stars: 1 });
  eq(A.history.length, 2, 'Speicher voll: beide Übungen noch im Tab');
  delete globalThis.localStorage;
}

/* ---------- 4. record ---------- */

section('record: Folgen, Tempotest, neue Einheiten');
const RES = (extra = {}) => ({ apm: 200, wpm: 40, acc: 0.97, sec: 60, chars: 200, keystrokes: 206, errors: 6, perKey: {}, complete: false, ...extra });
{
  store.resetAll();
  const s = store.state;
  store.record(RES({ perBigram: { en: { n: 10, ms: 1500, misses: 1 }, 'n ': { n: 3, ms: 3, misses: 0 }, xyz: { n: 1, ms: 1, misses: 0 }, ' e': { n: 1, ms: 1, misses: 0 }, Ab: { n: 2, ms: 400, misses: 0 }, qq: { n: 0, ms: 0, misses: 0 } } }), { kind: 'free', title: 'x' });
  same(Object.keys(s.bigrams).sort(), ['Ab', 'en'], 'record: nur gültige Folgen');
  same(s.bigrams.en, { n: 10, ms: 1500, misses: 1 }, 'record: Folge übernommen');
  store.record(RES({ perBigram: { en: { n: 5, ms: 600, misses: 2 } } }), { kind: 'free' });
  same(s.bigrams.en, { n: 15, ms: 2100, misses: 3 }, 'record: Folgen addiert');
  s.bigrams.en = { n: 290, ms: 40001, misses: 13 };
  store.record(RES({ perBigram: { en: { n: 11, ms: 1000, misses: 2 } } }), { kind: 'free' });
  same(s.bigrams.en, { n: 151, ms: 20501, misses: 8 }, 'record: n > 300 -> halbiert (gerundet)');
  s.bigrams.en = { n: 290, ms: 1000, misses: 0 };
  store.record(RES({ perBigram: { en: { n: 10, ms: 100, misses: 0 } } }), { kind: 'free' });
  eq(s.bigrams.en.n, 300, 'record: n = 300 wird nicht halbiert');
  ok(!('perBigram' in s), 'perBigram landet nicht im Zustand');

  store.resetAll();

  // Kappung bei 600
  store.state.bigrams = {};
  for (let i = 0; i < 600; i++) store.state.bigrams[String.fromCharCode(0x100 + i) + 'x'] = { n: 5 + (i % 50), ms: 10, misses: 0 };
  store.record(RES({ perBigram: { qu: { n: 1, ms: 100, misses: 0 } } }), { kind: 'free' });
  eq(Object.keys(store.state.bigrams).length, 600, 'Kappung: höchstens 600');
  ok(!store.state.bigrams.qu, 'Kappung: neue Folge mit kleinstem n fliegt raus');
  store.record(RES({ perBigram: { qu: { n: 80, ms: 100, misses: 0 } } }), { kind: 'free' });
  eq(Object.keys(store.state.bigrams).length, 600, 'Kappung: weiterhin 600');
  ok(!!store.state.bigrams.qu, 'Kappung: neue Folge mit großem n bleibt');
  eq(Math.min(...Object.values(store.state.bigrams).map((e) => e.n)), 5, 'Kappung: ein Eintrag mit kleinstem n ist geflogen');
  eq(Object.values(store.state.bigrams).filter((e) => e.n === 5).length, 11, 'Kappung: genau einer der n=5 fehlt');

  // Tempotest
  store.resetAll();
  const st = store.state;
  store.record(RES({ wpm: 41, apm: 205, rollover: 0.12345 }), { kind: 'tempotest', title: 'Tempotest' });
  eq(st.tempo.tests.length, 1, 'Tempotest angehängt');
  const t0 = st.tempo.tests[0];
  eq(t0.wpm, 41, 'Tempotest: wpm = res.wpm');
  eq(t0.acc, 0.97, 'Tempotest: acc');
  eq(t0.sec, 60, 'Tempotest: sec');
  eq(t0.chars, 200, 'Tempotest: chars');
  eq(t0.practiceSec, 60, 'Tempotest: practiceSec = totals.sec nach dem Test');
  eq(t0.rollover, 0.123, 'Tempotest: Rollover gerundet');
  eq(t0.t, store.history[store.history.length - 1].t, 'Tempotest: t wie im Verlauf');
  eq(store.history[store.history.length - 1].id, 'tempotest', 'Verlauf-ID tempotest');
  eq(st.tempo.best, 41, 'Tempotest: best');
  store.record(RES({ sec: 30 }), { kind: 'free' });
  eq(st.tempo.tests.length, 1, 'andere Übung: kein Test');
  store.record(RES({ wpm: 30, rollover: null }), { kind: 'tempotest' });
  eq(st.tempo.tests.length, 2, 'zweiter Test');
  eq(st.tempo.best, 41, 'best sinkt nicht');
  eq(st.tempo.tests[1].practiceSec, 150, 'practiceSec zählt alle Übungen');
  eq(st.tempo.tests[1].rollover, null, 'Rollover ohne Daten: null');
  store.record(RES({ wpm: 30 }), { kind: 'tempotest' });
  eq(st.tempo.tests[2].rollover, null, 'Rollover fehlt: null');
  st.tempo.tests = Array.from({ length: 365 }, (_, i) => ({ t: i + 1, wpm: 20 }));
  store.record(RES({ wpm: 99 }), { kind: 'tempotest' });
  eq(st.tempo.tests.length, 365, 'tests höchstens 365');
  eq(st.tempo.tests[0].t, 2, 'älteste fliegt raus');
  eq(st.tempo.tests[364].wpm, 99, 'neuester am Ende');
  eq(st.tempo.best, 99, 'best steigt');

  // Neue Einheiten
  store.resetAll();
  const nu = store.state;
  const L = (id) => ({ lessonId: id, kind: 'lesson', title: id, stars: 2 });
  store.record(RES(), L('u05-1'));
  same(nu.daily.newUnits, ['u05'], 'neue Einheit erkannt');
  eq(nu.daily.date, today(), 'daily auf heute');
  store.record(RES(), L('u05-2'));
  same(nu.daily.newUnits, ['u05'], 'zweite Lektion derselben Einheit: nicht neu');
  nu.lessons['u04-6'] = { stars: 2, apm: 80, acc: 0.96, plays: 3 };
  store.record(RES(), L('u04-1'));
  same(nu.daily.newUnits, ['u05'], 'Einheit mit früheren Plays: nicht neu');
  store.record(RES(), L('u06-3'));
  same(nu.daily.newUnits, ['u05', 'u06'], 'beliebige erste Lektion einer Einheit: neu');
  store.record(RES(), { kind: 'weak', title: 'Schwächen' });
  same(nu.daily.newUnits, ['u05', 'u06'], 'Übung ohne Lektion ändert newUnits nicht');
  nu.daily = { date: '2000-01-01', sec: 999, newUnits: ['u05', 'u06'] };
  store.record(RES({ sec: 10 }), L('u07-1'));
  same(nu.daily.newUnits, ['u07'], 'Tageswechsel: newUnits neu');
  eq(nu.daily.sec, 10, 'Tageswechsel: sec neu');
  const sec0 = nu.totals.sec;
  store.record(RES({ sec: 20 }), L('u07-2'));
  eq(nu.totals.sec, sec0 + 20, 'totals.sec weiter gezählt');
  eq(nu.lessons['u07-2'].plays, 1, 'Lektion gespeichert');
  eq(nu.streak.count >= 1, true, 'Serie gesetzt');
}

/* ---------- 5. setPlan, markStep, setTempoLevel ---------- */

section('setPlan, markStep, setTempoLevel');
{
  store.resetAll();
  const plan = { date: today(), minutes: 20, phase: 'course', steps: [{ id: 's1', kind: 'lesson', minutes: 5, lessonId: 'u01-2' }, { id: 's2', kind: 'test', minutes: 1 }], done: [] };
  const before = store.state.updatedAt;
  clockWait();
  const saved = store.setPlan(plan);
  eq(store.state.updatedAt, before, 'setPlan: zählt nicht als Übung');
  same({ ...store.state.plan, savedAt: 0 }, { ...plan, savedAt: 0 }, 'setPlan: gespeichert');
  ok(store.state.plan.savedAt > 0, 'setPlan: savedAt gesetzt');
  eq(saved, store.state.plan, 'setPlan gibt den Plan zurück');
  plan.steps[0].minutes = 99;
  eq(store.state.plan.steps[0].minutes, 5, 'setPlan speichert eine Kopie');
  eq(store.markStep('s2'), true, 'markStep: heute -> true');
  eq(store.markStep('s1'), true, 'markStep: zweiter Schritt');
  same(store.state.plan.done, ['s1', 's2'], 'markStep: done sortiert');
  eq(store.markStep('s1'), false, 'markStep: doppelt -> false');
  same(store.state.plan.done, ['s1', 's2'], 'markStep: keine Duplikate');
  eq(store.markStep(''), false, 'markStep: leere ID');
  store.setPlan({ ...plan, date: '2000-01-01', done: [] });
  eq(store.markStep('s1'), false, 'markStep: anderes Datum -> false');
  same(store.state.plan.done, [], 'markStep: anderes Datum ändert nichts');
  store.setPlan(null);
  same({ ...store.state.plan, savedAt: 0 }, defaults().plan, 'setPlan(null) -> Standardplan');
  eq(store.markStep('s1'), false, 'markStep ohne Plan');

  eq(store.setTempoLevel(3), true, 'setTempoLevel erhöht');
  eq(store.state.tempo.level, 3, 'Stufe 3');
  eq(store.setTempoLevel(2), false, 'setTempoLevel senkt nicht');
  eq(store.setTempoLevel(3), false, 'setTempoLevel gleich: false');
  eq(store.state.tempo.level, 3, 'Stufe bleibt 3');
  eq(store.setTempoLevel(99), true, 'setTempoLevel über 24');
  eq(store.state.tempo.level, 24, 'höchstens 24');
  eq(store.setTempoLevel('x'), false, 'setTempoLevel ungültig');
  store.resetAll();
  eq(store.state.tempo.level, 0, 'resetAll setzt Stufe zurück');
}
function clockWait() { const t = Date.now(); while (Date.now() === t) { /* 1 ms warten */ } }

/* ---------- 6. Engine: perBigram ---------- */

section('Engine: perBigram');
// Tippt eine Liste von Aktionen: ['c', ch, dtMs] | ['back', dtMs] | ['up', dtMs, code?]
function play(text, actions, opts = {}) {
  const s = new TypingSession(text, opts);
  const out = [];
  for (const a of actions) {
    if (a[0] === 'c') { clock += a[2]; out.push(s.input({ type: 'char', ch: a[1], ...(a[3] ? { code: a[3] } : {}) })); }
    else if (a[0] === 'back') { clock += a[1]; out.push(s.input({ type: 'back' })); }
    else if (a[0] === 'up') { clock += a[1]; s.noteKeyUp(clock, a[2]); }
  }
  return { s, out, res: s.results() };
}
const typeAll = (text, ms) => [...text].map((ch) => ['c', ch, ms]);
{
  let { res } = play('ab cd', typeAll('ab cd', 100));
  same(res.perBigram, { ab: { n: 1, ms: 100, misses: 0 }, cd: { n: 1, ms: 100, misses: 0 } }, 'perBigram ohne Leerzeichen-Paare');
  eq(res.complete, true, 'Text komplett');
  eq(res.apm, Math.round((5 / 0.5) * 60), 'apm unverändert (0,4 s -> 0,5 s Mindestzeit)');
  ({ res } = play('Abba', typeAll('Abba', 150)));
  same(res.perBigram, { Ab: { n: 1, ms: 150, misses: 0 }, bb: { n: 1, ms: 150, misses: 0 }, ba: { n: 1, ms: 150, misses: 0 } }, 'perBigram unterscheidet Groß/klein');
  ({ res } = play('abab', [['c', 'a', 0], ['c', 'b', 100], ['c', 'a', 100], ['c', 'b', 120]]));
  same(res.perBigram, { ab: { n: 2, ms: 220, misses: 0 }, ba: { n: 1, ms: 100, misses: 0 } }, 'perBigram summiert gleiche Folgen');
  // Pause über 2 s
  ({ res } = play('abc', [['c', 'a', 0], ['c', 'b', 2001], ['c', 'c', 2000]]));
  same(res.perBigram, { bc: { n: 1, ms: 2000, misses: 0 } }, 'Pause > 2000 ms zählt nicht, genau 2000 ms schon');
  // Fehler im Modus Anhalten
  ({ res } = play('abc', [['c', 'a', 0], ['c', 'x', 100], ['c', 'b', 100], ['c', 'c', 100]]));
  same(res.perBigram, { ab: { n: 1, ms: 200, misses: 1 }, bc: { n: 1, ms: 100, misses: 0 } }, 'Fehler: misses + 1, Zeit bis zum richtigen Anschlag');
  eq(res.errors, 1, 'Fehlerzahl unverändert');
  same(res.perKey.b, { hits: 1, misses: 1, ms: 200 }, 'perKey unverändert');
  ({ res } = play('ab', [['c', 'x', 0], ['c', 'a', 100], ['c', 'b', 100]]));
  same(res.perBigram, { ab: { n: 1, ms: 100, misses: 0 } }, 'Fehler an Position 0: keine Folge');
  ({ res } = play('a b', [['c', 'a', 0], ['c', 'x', 100], ['c', ' ', 100], ['c', 'b', 100]]));
  same(res.perBigram, {}, 'Fehler am Leerzeichen: keine Folge');
  // Weiterschreiben: falsches Zeichen bleibt stehen -> Folge danach zählt nicht; Rücktaste korrigiert
  ({ res } = play('abcd', [['c', 'a', 0], ['c', 'x', 100], ['c', 'c', 100], ['c', 'd', 100]], { stopOnError: false }));
  same(res.perBigram, { ab: { n: 0, ms: 0, misses: 1 }, cd: { n: 1, ms: 100, misses: 0 } }, 'Weiterschreiben: nach falschem Zeichen keine Folge');
  ({ res } = play('abc', [['c', 'a', 0], ['c', 'x', 100], ['back', 100], ['c', 'b', 100], ['c', 'c', 100]], { stopOnError: false }));
  same(res.perBigram, { ab: { n: 1, ms: 300, misses: 1 }, bc: { n: 1, ms: 100, misses: 0 } }, 'Weiterschreiben mit Rücktaste');
  ({ res } = play('abc', [['c', 'a', 0], ['c', 'b', 100], ['back', 100], ['c', 'b', 100], ['c', 'c', 100]], { stopOnError: false }));
  same(res.perBigram, { ab: { n: 2, ms: 400, misses: 0 }, bc: { n: 1, ms: 100, misses: 0 } }, 'Rücktaste über richtiges Zeichen: neu gezählt');
  // Pause-Korrektur der Ansicht (startedAt/lastAt verschoben) verfälscht Folgen nicht
  {
    const s = new TypingSession('abc', {});
    clock += 10; s.input({ type: 'char', ch: 'a' });
    clock += 5000; s.startedAt += 4900; s.lastAt += 4900;   // wie resumeClock nach einer Pause
    s.input({ type: 'char', ch: 'b' });
    clock += 100; s.input({ type: 'char', ch: 'c' });
    same(s.results().perBigram, { bc: { n: 1, ms: 100, misses: 0 } }, 'Pause der Ansicht: Übergang danach zählt nicht');
  }
}

/* ---------- 7. Engine: Rollover ---------- */

section('Engine: Rollover');
{
  let r = play('abc', typeAll('abc', 100));
  eq(r.res.rollover, null, 'ohne keyup: null');
  // a runter, b runter, a hoch (Rollover a->b), b hoch, c runter (kein Rollover b->c), c hoch
  r = play('abc', [['c', 'a', 0], ['c', 'b', 100], ['up', 50], ['up', 30], ['c', 'c', 120], ['up', 80]]);
  eq(r.res.rollover, 0.5, 'FIFO: 1 von 2 Übergängen');
  // Ende: letztes keyup kommt nach finish -> trotzdem bewertet
  r = play('abc', [['c', 'a', 0], ['up', 60], ['c', 'b', 60], ['c', 'c', 60]]);
  eq(r.res.rollover, 0.5, 'b noch gedrückt, als c kam (keyup nach dem Ende)');
  // Mit code: Loslassen in anderer Reihenfolge
  r = play('abc', [['c', 'a', 0, 'KeyA'], ['c', 'b', 80, 'KeyB'], ['up', 20, 'KeyB'], ['up', 20, 'KeyA'], ['c', 'c', 100, 'KeyC'], ['up', 90, 'KeyC']]);
  eq(r.res.rollover, 0.5, 'code: a->b Rollover, b->c nicht');
  // Umschalttaste und fremde Tasten werden ignoriert
  r = play('Ab', [['c', 'A', 0, 'KeyA'], ['up', 10, 'ShiftLeft'], ['c', 'b', 90, 'KeyB'], ['up', 20, 'KeyA'], ['up', 60, 'KeyB'], ['up', 10, 'Enter']]);
  eq(r.res.rollover, 1, 'Umschalt-keyup zählt nicht als Loslassen von A');
  r = play('ab', [['c', 'a', 0], ['up', 10, { key: 'Shift', code: 'ShiftLeft' }], ['c', 'b', 90], ['up', 20], ['up', 60]]);
  eq(r.res.rollover, 1, 'Event-Objekt mit Umschalttaste ignoriert (FIFO)');
  // Übergang über einen Fehler zählt nicht
  r = play('abc', [['c', 'a', 0], ['up', 50], ['c', 'x', 50], ['up', 50], ['c', 'b', 50], ['c', 'c', 50], ['up', 30], ['up', 40]]);
  eq(r.res.rollover, 1, 'Fehler unterbricht: nur b->c zählt (Rollover)');
  // Pause > 2 s: Übergang zählt nicht
  r = play('abc', [['c', 'a', 0], ['up', 80], ['c', 'b', 2500], ['up', 80], ['c', 'c', 100], ['up', 80]]);
  eq(r.res.rollover, 0, 'nach Pause nur b->c (ohne Rollover)');
  // Verlorenes keyup (Fokuswechsel): Eintrag verfällt, keyups danach passen wieder
  r = play('abcd', [['c', 'a', 0], ['c', 'b', 3000], ['up', 80], ['c', 'c', 100], ['up', 80], ['c', 'd', 100], ['up', 80]]);
  eq(r.res.rollover, 0, 'verlorenes keyup verschiebt die Zuordnung nicht');
  // Künstliche keyups direkt nach keydown (0 ms): unbrauchbar -> null
  const fake = [];
  for (const ch of 'abcdefghij') { fake.push(['c', ch, 100]); fake.push(['up', 0]); }
  r = play('abcdefghij', fake);
  eq(r.res.rollover, null, 'Haltedauer ~0 ms: null statt 0 %');
  // Realistisch: 10 Zeichen, jedes zweite überlappt
  const real = [];
  const txt = 'abcdefghij';
  for (let i = 0; i < txt.length; i++) {
    real.push(['c', txt[i], 100, `K${i}`]);
    if (i % 2 === 1) { real.push(['up', 20, `K${i - 1}`]); real.push(['up', 40, `K${i}`]); }
  }
  r = play(txt, real);
  ok(Math.abs(r.res.rollover - 5 / 9) < 1e-9, `realistisch: 5 von 9 Übergängen (${r.res.rollover})`);
  // results ohne Anschläge
  eq(new TypingSession('ab').results().rollover, null, 'leere Sitzung: null');
  same(new TypingSession('ab').results().perBigram, {}, 'leere Sitzung: perBigram leer');
  // Weiterschreiben mit Rücktaste: Rücktaste-keyup wird zugeordnet, Übergang danach zählt nicht
  r = play('abc', [['c', 'a', 0], ['up', 50], ['c', 'x', 50], ['up', 50], ['back', 50], ['up', 50], ['c', 'b', 50], ['up', 50], ['c', 'c', 50], ['up', 50]], { stopOnError: false });
  eq(r.res.rollover, 0, 'Rücktaste: nur b->c zählt');
  // noteKeyUp mit Unsinn stört nicht
  const s = new TypingSession('ab');
  s.noteKeyUp('x'); s.noteKeyUp(NaN); s.noteKeyUp(clock);
  eq(s.results().rollover, null, 'keyup ohne Anschlag: keine Daten');
}

/* ---------- 8. keyFromEvent mit code ---------- */

section('keyFromEvent');
{
  const kf = (e) => keyFromEvent({ isComposing: false, metaKey: false, ctrlKey: false, altKey: false, ...e });
  same(kf({ key: 'a', code: 'KeyA' }), { type: 'char', ch: 'a', code: 'KeyA' }, 'code wird mitgegeben');
  same(kf({ key: 'a' }), { type: 'char', ch: 'a' }, 'ohne code wie bisher');
  same(kf({ key: 'Backspace', code: 'Backspace' }), { type: 'back', code: 'Backspace' }, 'Rücktaste mit code');
  eq(kf({ key: 'Shift', code: 'ShiftLeft' }), null, 'Umschalttaste allein');
  eq(kf({ key: 'Dead', code: 'Equal' }), null, 'Tottaste');
  // code-Anschlag aus keyFromEvent passt zum keyup
  const s = new TypingSession('ab');
  clock += 10; s.input(kf({ key: 'a', code: 'KeyA' }));
  clock += 100; s.input(kf({ key: 'b', code: 'KeyB' }));
  clock += 10; s.noteKeyUp(clock, 'KeyA');
  clock += 10; s.noteKeyUp(clock, 'KeyB');
  eq(s.results().rollover, 1, 'Ablauf mit keyFromEvent und e.code');
}

/* ---------- Ergebnis ---------- */

console.log(`\nTippwerk Speicher-/Engine-Tests: ${checks} Prüfungen.`);
if (fails.length) {
  for (const f of fails.slice(0, 60)) console.log(`  FEHLER: ${f}`);
  if (fails.length > 60) console.log(`  ... und ${fails.length - 60} weitere`);
  console.log(`${fails.length} Fehler.`);
  process.exit(1);
}
console.log('OK: alle Prüfungen bestanden.');
process.exit(0);
