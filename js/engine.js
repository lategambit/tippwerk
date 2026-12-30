// Tipp-Engine: bewertet jeden Tastendruck gegen den Zieltext.
// stopOnError: falsche Taste zählt als Fehler, Cursor bleibt stehen.
// sonst: Cursor läuft weiter, Rücktaste korrigiert.
//
// Zusätzlich:
//  - perBigram: Zeit und Fehler je Buchstabenfolge aus zwei Nicht-Leerzeichen (wie getippt).
//  - Rollover: Anteil der Übergänge, bei denen die nächste richtige Taste gedrückt wird,
//    bevor die vorherige losgelassen ist. Dafür meldet die Ansicht keyup-Ereignisse über
//    noteKeyUp(performance.now(), e.code). Ohne keyup-Daten ist results().rollover null.

const PAUSE_MS = 2000;     // längere Pause: Übergang zählt weder für Folgen noch für Rollover
const MIN_HOLD_MS = 12;    // Median-Haltedauer darunter: keyup-Zeiten sind künstlich, nicht verwertbar
const MIN_HOLDS = 8;       // ab so vielen gemessenen Haltedauern wird das geprüft
const MAX_PENDING = 32;    // Sicherheitsgrenze für gedrückte, nie losgelassene Tasten
const MOD_RE = /^(Shift|Control|Alt|AltGraph|Meta|OS|CapsLock|Fn|FnLock|NumLock|ScrollLock|Hyper|Super)/;

const isSpace = (c) => c === undefined || /\s/.test(c);

export function keyFromEvent(e) {
  if (e.isComposing) return null;
  if (e.metaKey) return null;                       // Cmd-Kürzel (Mac/iPad)
  if (e.ctrlKey && !e.altKey) return null;          // Strg-Kürzel (AltGr = Ctrl+Alt bleibt erlaubt)
  // code (physische Taste) nur mitgeben, wenn vorhanden: ordnet später das keyup zu.
  const code = typeof e.code === 'string' && e.code ? e.code : '';
  if (e.key === 'Backspace') return code ? { type: 'back', code } : { type: 'back' };
  if (e.key === 'Dead' || e.key === 'Unidentified') return null;
  if (e.key && [...e.key].length === 1) return code ? { type: 'char', ch: e.key, code } : { type: 'char', ch: e.key };
  return null;
}

export class TypingSession {
  constructor(text, opts = {}) {
    this.text = [...text];
    this.state = this.text.map(() => 0);   // 0 offen, 1 richtig, 2 korrigiert, 3 falsch
    this.missed = this.text.map(() => false);
    this.pos = 0;
    this.stopOnError = opts.stopOnError !== false;
    this.timeLimit = opts.timeLimit || 0;  // Sekunden, 0 = bis Textende
    this.keystrokes = 0;
    this.errors = 0;
    this.perKey = {};                      // Zeichen -> { hits, misses, ms }
    this.perBigram = {};                   // zwei Zeichen -> { n, ms, misses }
    this.startedAt = 0;
    this.endedAt = 0;
    this.lastAt = 0;
    this.finished = false;
    this.onChange = opts.onChange || (() => {});
    this.onFinish = opts.onFinish || (() => {});
    this._timer = null;
    // Eigene Zeitstempel (werden von Pausen-Korrekturen an startedAt/lastAt nicht verschoben).
    this._doneAt = this.text.map(() => 0); // wann das Zeichen an Stelle i richtig getippt wurde
    this._pending = [];                    // gedrückt, noch nicht losgelassen: {t, code, ok, up, lost}
    this._last = null;                     // letzter Anschlag
    this._trans = [];                      // Übergänge richtig -> richtig: {prev, t}
    this._holds = [];                      // gemessene Haltedauern (ms)
    this._ups = 0;                         // zugeordnete keyup-Ereignisse
  }

  get current() { return this.text[this.pos]; }
  get elapsed() {
    if (!this.startedAt) return 0;
    return ((this.endedAt || performance.now()) - this.startedAt) / 1000;
  }
  // Zeitlimit abgelaufen, aber der Engine-Timer lief noch nicht (z. B. weil iOS oder ein
  // Hintergrund-Tab Timer verzögert hat). Wer Tasten weitergibt, ruft dann finish() statt input().
  get expired() {
    return !!(this.timeLimit && this.startedAt && !this.finished && performance.now() - this.startedAt >= this.timeLimit * 1000);
  }

  _stat(ch) { return this.perKey[ch] || (this.perKey[ch] = { hits: 0, misses: 0, ms: 0 }); }

  // Folge text[i-1] + text[i], wenn beide keine Leerzeichen sind (sonst null).
  _bg(i) {
    if (i < 1) return null;
    const a = this.text[i - 1];
    const b = this.text[i];
    if (isSpace(a) || isSpace(b)) return null;
    return a + b;
  }
  _bgStat(bg) { return this.perBigram[bg] || (this.perBigram[bg] = { n: 0, ms: 0, misses: 0 }); }
  _prevOk(i) { const s = this.state[i - 1]; return s === 1 || s === 2; }

  // Lange gehaltene Einträge (keyup verloren, z. B. Fokuswechsel) aus der Warteschlange nehmen.
  _prune(now) {
    const q = this._pending;
    while (q.length && now - q[0].t > PAUSE_MS) q.shift().lost = true;
  }

  _press(now, k) {
    this._prune(now);
    const rec = { t: now, code: (k && typeof k.code === 'string' && k.code) || '', ok: false, up: null, lost: false };
    this._pending.push(rec);
    if (this._pending.length > MAX_PENDING) this._pending.shift().lost = true;
    return rec;
  }

  input(k) {
    if (this.finished || !k) return null;
    const now = performance.now();
    // Rücktaste ohne Wirkung startet die Uhr nicht (vor dem ersten Buchstaben, Modus "Anhalten").
    if (k.type === 'back' && (this.stopOnError || this.pos === 0)) return { kind: 'noop' };
    if (!this.startedAt) {
      this.startedAt = now; this.lastAt = now;
      if (this.timeLimit) this._timer = setTimeout(() => this.finish(), this.timeLimit * 1000);
    }
    const rec = this._press(now, k);
    const prev = this._last;
    this._last = rec;
    if (k.type === 'back') {
      this.pos -= 1;
      this.state[this.pos] = 0;
      this._doneAt[this.pos] = 0;
      this.onChange(this);
      return { kind: 'back' };
    }
    this.keystrokes += 1;
    const i = this.pos;
    const target = this.text[i];
    const st = this._stat(target);
    const bg = this._bg(i);
    if (k.ch === target) {
      st.hits += 1;
      const dt = now - this.lastAt;
      if (dt < 3000) st.ms += dt; else st.ms += 3000;
      this.lastAt = now;
      // Folge: vorheriges Zeichen richtig und ohne lange Pause erledigt.
      if (bg && this._prevOk(i) && this._doneAt[i - 1] > 0) {
        const d = now - this._doneAt[i - 1];
        if (d >= 0 && d <= PAUSE_MS) { const b = this._bgStat(bg); b.n += 1; b.ms += d; }
      }
      this._doneAt[i] = now;
      // Rollover: nur Übergänge zwischen zwei direkt aufeinanderfolgenden richtigen Anschlägen.
      rec.ok = true;
      if (prev && prev.ok && now - prev.t <= PAUSE_MS) this._trans.push({ prev, t: now });
      this.state[i] = this.missed[i] ? 2 : 1;
      this.pos += 1;
      this.onChange(this);
      if (this.pos >= this.text.length) this.finish();
      return { kind: 'ok' };
    }
    this.errors += 1;
    st.misses += 1;
    if (bg && this._prevOk(i)) this._bgStat(bg).misses += 1;
    this.missed[i] = true;
    if (this.stopOnError) {
      this.onChange(this);
      return { kind: 'miss', expected: target, got: k.ch };
    }
    this.state[i] = 3;
    this.pos += 1;
    this.lastAt = now;
    this.onChange(this);
    if (this.pos >= this.text.length) this.finish();
    return { kind: 'miss', expected: target, got: k.ch };
  }

  // Taste losgelassen. timeMs auf derselben Uhr wie performance.now().
  // key: e.code (empfohlen) oder das KeyboardEvent selbst; ohne Angabe gilt die Reihenfolge.
  // Umschalt-, Alt-, Strg- und Cmd-Tasten werden ignoriert.
  noteKeyUp(timeMs, key) {
    const t = Number(timeMs);
    if (!Number.isFinite(t)) return;
    let code = '';
    if (key && typeof key === 'object') {
      if (typeof key.key === 'string' && MOD_RE.test(key.key)) return;
      code = typeof key.code === 'string' ? key.code : '';
    } else if (typeof key === 'string') {
      code = key;
    }
    if (code && MOD_RE.test(code)) return;
    this._prune(t);
    const q = this._pending;
    if (!q.length) return;
    let idx = -1;
    if (code) {
      idx = q.findIndex((r) => r.code === code);
      if (idx < 0) idx = q.findIndex((r) => !r.code);   // Anschläge ohne code: der Reihe nach
    } else {
      idx = 0;
    }
    if (idx < 0) return;                                  // Taste gehört nicht zu dieser Übung
    const rec = q.splice(idx, 1)[0];
    rec.up = Math.max(t, rec.t);
    this._holds.push(rec.up - rec.t);
    this._ups += 1;
  }

  _rollover() {
    if (!this._ups) return null;
    const holds = this._holds;
    if (holds.length >= MIN_HOLDS) {
      const s = [...holds].sort((a, b) => a - b);
      const mid = s.length >> 1;
      const med = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
      if (med < MIN_HOLD_MS) return null;                 // keyup kommt sofort nach keydown: keine echten Daten
    }
    const end = this.endedAt || performance.now();
    let n = 0;
    let r = 0;
    for (const tr of this._trans) {
      const p = tr.prev;
      if (p.lost) continue;
      if (p.up === null && end - p.t > PAUSE_MS) continue; // nie losgelassen gemeldet: unbekannt
      n += 1;
      if (p.up === null || p.up > tr.t) r += 1;
    }
    return n ? r / n : null;
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    const now = performance.now();
    // Mit Zeitlimit endet die Messung spätestens am Limit, auch wenn der Timer zu spät feuert.
    this.endedAt = this.timeLimit && this.startedAt ? Math.min(now, this.startedAt + this.timeLimit * 1000) : now;
    if (!this.startedAt) this.startedAt = this.endedAt;
    clearTimeout(this._timer);
    this.onChange(this);
    this.onFinish(this.results());
  }

  abort() { clearTimeout(this._timer); this.finished = true; }

  results() {
    const sec = Math.max(this.elapsed, 0.5);
    let correct = 0;
    for (let i = 0; i < this.pos; i++) if (this.state[i] === 1 || this.state[i] === 2) correct += 1;
    const apm = Math.round((correct / sec) * 60);
    const acc = this.keystrokes ? Math.max(0, (this.keystrokes - this.errors) / this.keystrokes) : 1;
    return {
      apm, wpm: Math.round(apm / 5), acc, sec: Math.round(sec), chars: correct,
      keystrokes: this.keystrokes, errors: this.errors, perKey: this.perKey,
      complete: this.pos >= this.text.length,
      perBigram: this.perBigram,
      rollover: this._rollover(),
    };
  }

  live() {
    const sec = this.elapsed;
    let correct = 0;
    for (let i = 0; i < this.pos; i++) if (this.state[i] === 1 || this.state[i] === 2) correct += 1;
    return {
      apm: sec > 1.5 ? Math.round((correct / sec) * 60) : 0,
      acc: this.keystrokes ? (this.keystrokes - this.errors) / this.keystrokes : 1,
      sec, progress: this.pos / this.text.length,
    };
  }
}
