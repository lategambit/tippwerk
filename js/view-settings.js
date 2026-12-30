// Einstellungen: Tippen, Darstellung, Kurs und Daten.
// Änderungen gelten sofort und werden nur in diesem Browser gespeichert.
import { h, setView, toast, emit, clear } from './ui.js';
import { go } from './router.js';
import { store } from './storage.js';
import { setSound } from './sound.js';
import { detectPlatform } from './keyboard.js';

const PLATFORM_NAME = { mac: 'iPad & Mac', win: 'Windows' };
const GOALS = [10, 15, 20, 30];

// Gleiche Zuordnung wie storage.js: 10/15/20/30, alte 5 -> 10, Unsinn -> 15.
function normGoal(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 15;
  if (n <= 12) return 10;
  if (n <= 17) return 15;
  if (n <= 25) return 20;
  return 30;
}

export function applyTheme() {
  let t = null;
  try { t = store.prefs && store.prefs.theme; } catch { t = null; }
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t;
  else delete root.dataset.theme;
}

function settings() {
  if (!store.state.settings || typeof store.state.settings !== 'object') store.state.settings = {};
  return store.state.settings;
}

function setSetting(key, value) {
  store.sync();
  settings()[key] = value;
  store.touch();
  store.save();
}

function setPref(key, value) {
  store.sync();
  if (!store.prefs || typeof store.prefs !== 'object') store.prefs = {};
  store.prefs[key] = value;
  store.savePrefs();
}

function seg(label, options, value, onPick) {
  const wrap = h('div', { class: 'seg set-seg', role: 'group', 'aria-label': label });
  const buttons = options.map((o) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(o.v === value), 'aria-label': o.aria || null }, o.t);
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-pressed') === 'true') return;
      for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
      try { onPick(o.v); } catch (e) { console.error(e); toast('Die Einstellung konnte nicht gespeichert werden.'); }
    });
    return b;
  });
  wrap.append(...buttons);
  return wrap;
}

const onOff = (label, value, onPick) => seg(label, [{ v: true, t: 'An' }, { v: false, t: 'Aus' }], value, onPick);

function row(title, desc, control) {
  return h('div', { class: 'setting set-row' },
    h('div', { class: 'set-text' },
      h('h3', {}, title),
      desc ? (desc instanceof Node ? desc : h('p', { class: 'muted set-desc' }, desc)) : null),
    control);
}

function group(title, ...rows) {
  return h('section', { class: 'panel set-panel', 'aria-label': title }, h('h2', {}, title), ...rows);
}

function platformRow() {
  const cur = store.prefs && (store.prefs.platform === 'mac' || store.prefs.platform === 'win') ? store.prefs.platform : null;
  let detected = 'win';
  try { detected = detectPlatform(); } catch { /* bleibt win */ }
  const desc = h('p', { class: 'muted set-desc' });
  const describe = (p) => {
    desc.textContent = p
      ? `Bestimmt Tastenbilder und Sonderzeichen wie @ und €. Fest eingestellt auf ${PLATFORM_NAME[p]}.`
      : `Bestimmt Tastenbilder und Sonderzeichen wie @ und €. Erkannt: ${PLATFORM_NAME[detected] || 'Windows'}.`;
  };
  describe(cur);
  const control = seg('Tastaturlayout', [
    { v: null, t: 'Automatisch' }, { v: 'mac', t: 'iPad & Mac' }, { v: 'win', t: 'Windows' },
  ], cur, (v) => { setPref('platform', v); describe(v); });
  return row('Tastaturlayout', desc, control);
}

function themeRow() {
  const t = store.prefs && store.prefs.theme;
  const cur = t === 'light' || t === 'dark' ? t : 'system';
  const control = seg('Design', [
    { v: 'system', t: 'System' }, { v: 'light', t: 'Hell' }, { v: 'dark', t: 'Dunkel' },
  ], cur, (v) => { setPref('theme', v); applyTheme(); });
  return row('Design', 'System folgt der Einstellung deines Geräts.', control);
}

function storageRow() {
  return row('Speicherort: nur in diesem Browser',
    'Fortschritt und Einstellungen werden nirgendwohin übertragen. Löschst du die Browserdaten oder wechselst du das Gerät, fängst du von vorn an.',
    null);
}

function resetRow() {
  const box = h('div', { class: 'set-reset' });

  const showStart = (focus) => {
    const b = h('button', { type: 'button', class: 'btn small' }, 'Zurücksetzen');
    b.addEventListener('click', showConfirm);
    clear(box);
    box.append(b);
    if (focus) b.focus();
  };

  const doReset = () => {
    try {
      store.resetAll();
    } catch (e) {
      console.error(e);
      toast('Zurücksetzen hat nicht geklappt. Versuch es noch einmal.');
      showStart(true);
      return;
    }
    try { setSound(!(store.state.settings && store.state.settings.sound === false)); } catch { /* egal */ }
    emit('progress');
    toast('Dein Fortschritt wurde gelöscht.');
    go('einstellungen');
  };

  function showConfirm() {
    const ok = h('button', { type: 'button', class: 'btn small set-danger' }, 'Ja, löschen');
    const cancel = h('button', { type: 'button', class: 'btn small ghost' }, 'Abbrechen');
    ok.addEventListener('click', doReset);
    cancel.addEventListener('click', () => showStart(true));
    clear(box);
    box.append(h('span', { class: 'set-ask', role: 'status' }, 'Wirklich alles löschen?'), ok, cancel);
    cancel.focus();
  }

  showStart(false);
  return row('Fortschritt zurücksetzen',
    'Löscht Sterne, Statistik, Rekorde und Einstellungen.',
    box);
}

export function renderSettings() {
  const s = settings();
  const goal = normGoal(s.dailyGoal);

  const typing = group('Tippen',
    row('Fehlermodus',
      'Anhalten: Der Text wartet, bis du die richtige Taste triffst. Weiterschreiben: Fehler bleiben stehen, die Rücktaste korrigiert.',
      seg('Fehlermodus', [{ v: true, t: 'Anhalten' }, { v: false, t: 'Weiterschreiben' }], s.stopOnError !== false,
        (v) => setSetting('stopOnError', v))),
    row('Töne', 'Leises Klicken beim Tippen, ein tiefer Ton bei Fehlern.',
      onOff('Töne', s.sound !== false, (v) => { setSetting('sound', v); setSound(v); })),
    platformRow());

  const look = group('Darstellung',
    themeRow(),
    row('Farbige Tastatur', 'Jeder Finger hat seine eigene Farbe.',
      onOff('Farbige Tastatur', s.colored !== false, (v) => setSetting('colored', v))),
    row('Hände anzeigen', 'Zeigt unter der Tastatur, welcher Finger dran ist.',
      onOff('Hände anzeigen', s.hands !== false, (v) => setSetting('hands', v))));

  const course = group('Kurs und Tagesplan',
    row('Tagesziel', 'So lange dauert dein Tagesplan ungefähr, mit Lesen und den Ergebnissen zwischen den Übungen. Ist der Plan geschafft, ist auch das Tagesziel erreicht. Lieber jeden Tag kurz als selten lang.',
      seg('Tagesziel', GOALS.map((m) => ({ v: m, t: String(m), aria: `${m} Minuten` })), goal,
        (v) => { setSetting('dailyGoal', v); emit('progress'); })),
    row('Hilfen automatisch ausblenden',
      'Tastatur und Hände verschwinden, sobald alle Tasten einer Übung sicher sitzen. Bei einem Fehler erscheinen sie kurz, über einen Knopf holst du sie jederzeit zurück.',
      onOff('Hilfen automatisch ausblenden', s.fadeGuides !== false, (v) => setSetting('fadeGuides', v))),
    row('Höchstens eine neue Einheit pro Tag',
      'Der Tagesplan beginnt höchstens eine neue Einheit pro Tag, damit sich Neues setzen kann. Die Kurskarte bleibt trotzdem frei.',
      onOff('Höchstens eine neue Einheit pro Tag', s.limitNew !== false, (v) => setSetting('limitNew', v))),
    row('Alle Lektionen freischalten', 'Für alle, die schon tippen können und gezielt springen wollen.',
      onOff('Alle Lektionen freischalten', !!s.unlockAll, (v) => setSetting('unlockAll', v))));

  const data = group('Daten', storageRow(), resetRow());

  const frag = document.createDocumentFragment();
  frag.append(h('h1', {}, 'Einstellungen'), typing, look, course, data);
  setView(frag);
}
