// Üben: freies Training neben dem Kurs. Schwächen-Training, Tempotest,
// zufälliger Text und eigener Text starten alle runTyping und kehren hierher zurück.
import { h, setView, toast, nf, pct } from './ui.js';
import { go } from './router.js';
import { store } from './storage.js';
import { charInfo, detectPlatform } from './keyboard.js';
import { runTyping } from './view-lesson.js';
import { weaknessDrill, tempoText, randomParagraph } from './generator.js';
import { UNITS, lessonById, charsUpToUnit } from './course.js';

const OWN_MAX = 2000;
const RAW_MAX = 20000;
const TEMPO_OPTIONS = [1, 3, 5];

// Bleibt erhalten, solange die Seite offen ist (auch nach einer Übung).
let tempoMin = 1;
let ownDraft = '';

const back = () => go('ueben');

function safe(fn, fallback) {
  try { return fn(); } catch (e) { console.error(e); return fallback; }
}

function platform() {
  const p = store.prefs && store.prefs.platform;
  return p === 'mac' || p === 'win' ? p : safe(() => detectPlatform(), 'win');
}

function launch(cfg) {
  try {
    runTyping(cfg());
  } catch (e) {
    console.error('Übung konnte nicht starten', e);
    toast('Die Übung konnte gerade nicht starten. Versuch es noch einmal.');
    go('ueben');
  }
}

/* ---------- Eigener Text: normalisieren ---------- */

const TYPO = {
  '„': '"', '“': '"', '”': '"', '‟': '"', '«': '"', '»': '"', '″': '"', '＂': '"',
  '‚': "'", '‘': "'", '’': "'", '‛': "'", '‹': "'", '›': "'", '′': "'", '＇': "'",
  '–': '-', '—': '-', '‐': '-', '‑': '-', '‒': '-', '―': '-', '−': '-',
  '…': '...', '×': 'x', 'ẞ': 'SS',
};
// Tottasten erzeugen kein eigenes Zeichen: ersatzlos entfernen.
const DEAD = new Set(['^', '´', '`', '¨', 'ˆ', '˜', '¸']);
// Unsichtbare Zeichen still entfernen.
const INVISIBLE = /[­​-‍⁠﻿]/;
// Alles, was eine deutsche Tastatur direkt erzeugt. charInfo prüft zusätzlich die Plattform (z. B. ~ nicht auf dem Mac).
const TYPEABLE = new Set([...'abcdefghijklmnopqrstuvwxyzäöüßABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ0123456789!"§$%&/()=?°<>|,;.:-_#\'+*~@€{}[]\\µ²³']);

function typeable(ch, plat) {
  if (ch === ' ') return true;
  if (!TYPEABLE.has(ch)) return false;
  try { return !!charInfo(ch, plat); } catch { return true; }
}

function simplify(ch, plat) {
  for (const form of ['NFD', 'NFKD']) {
    let b;
    try { b = ch.normalize(form).replace(/\p{M}/gu, ''); } catch { continue; }
    if (b && b !== ch && b.trim() && [...b].every((c) => typeable(c, plat))) return b;
  }
  return '';
}

// Macht aus beliebigem Text einen, der sich auf der deutschen Tastatur direkt tippen lässt.
// Ergebnis: { text, changed (angepasste oder entfernte Zeichen), cut (auf OWN_MAX gekürzt) }.
export function normalizeOwnText(raw, plat = 'win') {
  let s = String(raw == null ? '' : raw);
  if (s.length > RAW_MAX) s = s.slice(0, RAW_MAX);
  try { s = s.normalize('NFC'); } catch { /* alte Engine */ }
  let out = '';
  let changed = 0;
  for (const ch of s) {
    if (ch === ' ') { out += ' '; continue; }
    if (INVISIBLE.test(ch)) continue;
    if (/\s/.test(ch)) { out += ' '; continue; }        // Zeilenumbrüche, Tabs, geschützte Leerzeichen
    if (typeable(ch, plat)) { out += ch; continue; }
    changed += 1;
    if (DEAD.has(ch)) continue;
    const rep = Object.prototype.hasOwnProperty.call(TYPO, ch) ? TYPO[ch] : simplify(ch, plat);
    if (rep) out += rep;
  }
  out = out.replace(/ {2,}/g, ' ').trim();
  const cps = [...out];
  let cut = false;
  if (cps.length > OWN_MAX) { out = cps.slice(0, OWN_MAX).join('').trimEnd(); cut = true; }
  return { text: out, changed, cut };
}

/* ---------- Karten ---------- */

function card(title, desc, ...body) {
  return h('section', { class: 'panel prc-card', 'aria-label': title },
    h('h2', {}, title),
    h('p', { class: 'muted' }, desc),
    ...body);
}

function seg(label, options, value, onPick) {
  const wrap = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  const buttons = options.map((o) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(o.v === value), 'aria-label': o.aria || null }, o.t);
    b.addEventListener('click', () => {
      for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
      onPick(o.v);
    });
    return b;
  });
  wrap.append(...buttons);
  return wrap;
}

function keyLabel(ch) { return ch === ' ' ? 'Leer' : ch; }

// Zeichen für das Schwächen-Training: alles bis zur höchsten Einheit mit mindestens einem Stern,
// ohne die Untergrenze der Spiele, damit keine ungeübten Tasten vorkommen. Wer ohne Kurs nur
// frei übt (Tempotest, eigene Texte), bekommt alle Zeichen, sonst fielen seine Schwächen weg.
function weaknessChars() {
  const lessons = (store.state && store.state.lessons) || {};
  let top = 0;
  for (const [id, p] of Object.entries(lessons)) {
    if (!p || !(Number(p.stars) >= 1)) continue;
    const l = safe(() => lessonById(id), null);
    if (l && l.unitIndex > top) top = l.unitIndex;
  }
  return charsUpToUnit(top >= 1 ? top : UNITS.length - 1);
}

// Warum eine Taste dabei ist: weaknessDrill wählt zuerst Tasten mit Fehlern, sonst die langsamsten.
function weakReason(ch) {
  const k = (store.state.keys || {})[ch] || {};
  const misses = Math.max(0, Number(k.misses) || 0);
  const tries = misses + Math.max(0, Number(k.hits) || 0);
  if (!misses || !tries) return { bad: false, text: 'langsam' };
  const r = misses / tries;
  return { bad: true, text: r >= 0.005 ? `${pct(r)} Fehler` : `${nf(misses)} Fehler` };
}

function weaknessCard() {
  const chars = safe(() => weaknessChars(), '');
  const preview = safe(() => weaknessDrill(store.state.keys || {}, chars), null);
  const keys = preview && Array.isArray(preview.keys) ? preview.keys.slice(0, 5) : [];
  const ready = !!(preview && preview.text && keys.length);

  let body;
  if (ready) {
    body = h('div', { class: 'chips', 'aria-label': 'Deine schwächsten Tasten' },
      keys.map((k) => {
        const why = weakReason(k);
        return h('span', { class: why.bad ? 'chip bad' : 'chip' },
          h('b', { class: 'prc-key' }, keyLabel(k)),
          h('span', {}, why.text));
      }));
  } else {
    body = h('p', { class: 'prc-empty' }, 'Noch zu wenig Daten. Tippe ein paar Lektionen, dann findest du hier deine schwächsten Tasten.');
  }

  const start = h('button', {
    type: 'button', class: 'btn primary', disabled: !ready,
    onclick: () => launch(() => {
      const d = weaknessDrill(store.state.keys || {}, chars);
      if (!d || !d.text) throw new Error('Kein Text für das Schwächen-Training');
      const focus = Array.isArray(d.keys) && d.keys.length ? `Fokus: ${d.keys.map(keyLabel).join(' ')}` : '';
      return {
        title: 'Schwächen-Training', subtitle: focus, text: d.text, kind: 'weakness', chars,
        onBack: back,
        regenerate: () => {
          const n = safe(() => weaknessDrill(store.state.keys || {}, chars), null);
          return n && n.text ? n.text : d.text;
        },
      };
    }),
  }, 'Schwächen üben');

  return card('Schwächen-Training', 'Übt gezielt die Tasten, bei denen du am häufigsten danebenliegst oder am längsten brauchst.',
    body, h('div', { class: 'row prc-actions' }, start));
}

function tempoCard() {
  const tests = (store.history || []).filter((x) => x && x.id === 'tempo');
  const best = tests.reduce((m, x) => Math.max(m, Number(x.apm) || 0), 0);
  if (!TEMPO_OPTIONS.includes(tempoMin)) tempoMin = TEMPO_OPTIONS[0];

  const control = seg('Dauer', TEMPO_OPTIONS.map((m) => ({ v: m, t: `${m} Min`, aria: `${m} ${m === 1 ? 'Minute' : 'Minuten'}` })), tempoMin, (v) => { tempoMin = v; });

  const start = h('button', {
    type: 'button', class: 'btn primary',
    onclick: () => launch(() => {
      const min = tempoMin;
      const sec = min * 60;
      return {
        title: 'Tempotest', subtitle: `${min} ${min === 1 ? 'Minute' : 'Minuten'}`,
        text: tempoText(sec), kind: 'tempo', timeLimit: sec,
        onBack: back, regenerate: () => tempoText(sec),
      };
    }),
  }, 'Test starten');

  return card('Tempotest', 'Tippe so schnell und genau du kannst, bis die Zeit abläuft. Mit Großbuchstaben, Zahlen und Satzzeichen.',
    control,
    h('p', { class: 'prc-small muted num' }, best > 0 ? `Dein Bestwert: ${nf(best)} Anschläge pro Minute` : 'Noch kein Tempotest gemacht.'),
    h('div', { class: 'row prc-actions' }, start));
}

function randomCard() {
  const start = h('button', {
    type: 'button', class: 'btn primary',
    onclick: () => launch(() => ({
      title: 'Zufälliger Text', text: randomParagraph(), kind: 'free',
      onBack: back, regenerate: () => randomParagraph(),
    })),
  }, 'Text tippen');
  return card('Zufälliger Text', 'Ein ganzer Absatz zu einem Alltagsthema. Gut, um nach dem Kurs in Übung zu bleiben.',
    h('div', { class: 'row prc-actions' }, start));
}

function ownCard() {
  const area = h('textarea', {
    class: 'own prc-own', rows: 5, 'aria-label': 'Eigener Text',
    placeholder: 'Füge hier einen Text ein oder schreib ihn selbst.',
    autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false',
  });
  area.value = ownDraft;
  const info = h('p', { class: 'prc-small muted num', 'aria-live': 'polite' });

  const start = h('button', { type: 'button', class: 'btn primary' }, 'Text tippen');
  const wipe = h('button', { type: 'button', class: 'btn ghost small' }, 'Leeren');

  const refresh = () => {
    const r = normalizeOwnText(area.value, platform());
    const len = [...r.text].length;
    let msg = len ? `${nf(len)} von ${nf(OWN_MAX)} Zeichen` : `Noch kein Text. Höchstens ${nf(OWN_MAX)} Zeichen.`;
    if (r.cut) msg += '. Der Rest wird abgeschnitten';
    if (r.changed) msg += `. ${nf(r.changed)} Zeichen werden angepasst, damit du alles direkt tippen kannst`;
    info.textContent = len && (r.cut || r.changed) ? `${msg}.` : msg;
    start.disabled = !len;
    wipe.disabled = !area.value;
    return r;
  };

  const startOwn = () => {
    const r = refresh();
    if (!r.text) { toast('Füge zuerst einen Text ein.'); area.focus(); return; }
    const text = r.text;
    launch(() => ({ title: 'Eigener Text', text, kind: 'own', onBack: back, regenerate: () => text }));
  };

  area.addEventListener('input', () => { ownDraft = area.value; refresh(); });
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); startOwn(); }
  });
  start.addEventListener('click', startOwn);
  wipe.addEventListener('click', () => { area.value = ''; ownDraft = ''; refresh(); area.focus(); });
  refresh();

  return card('Eigener Text', 'Zum Beispiel ein Referat, eine Mail oder Vokabeln. Typografische Zeichen werden automatisch vereinfacht.',
    area, info, h('div', { class: 'row prc-actions' }, start, wipe));
}

export function renderPractice() {
  const head = h('div', { class: 'prc-head' },
    h('h1', {}, 'Üben'),
    h('p', { class: 'muted' }, 'Freies Training neben dem Kurs. Jede Übung zählt für deine Statistik und dein Tagesziel.'));

  const cards = [weaknessCard, tempoCard, randomCard, ownCard].map((make) => safe(make, null)).filter(Boolean);
  const grid = h('div', { class: 'grid-auto prc-grid' }, cards);

  const frag = document.createDocumentFragment();
  frag.append(head, grid);
  setView(frag);
}
