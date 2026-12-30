// Sprint: ein kurzer Text, so schnell wie möglich, gegen den eigenen Rekord.
// Der Rekord-Läufer startet mit deinem ersten Anschlag und tippt mit deiner Rekord-APM:
// Wer ihn überholt, hat damit auch den Rekord geschlagen. Bei Fokusverlust ruht die Zeit.
import { h, setView, view, nf, pct, fmtClock } from '../ui.js';
import { setKeyHandler, focusSink, isFocused, onFocusChange } from '../input.js';
import { setBusy, go } from '../router.js';
import { keyFromEvent, TypingSession } from '../engine.js';
import { sound } from '../sound.js';
import { store } from '../storage.js';
import { sprintText, gameWords } from '../generator.js';
import { learnedChars } from '../stats.js';
import { detectPlatform } from '../keyboard.js';

const DEFAULT_GHOST_APM = 100;
const COUNT_MS = 700;
const VISIBLE_LINES = 3;
const FALLBACK_TEXT = 'das glas lag auf dem tisch und die seide fiel leise in das fass';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const cleanText = (t) => String(t || '').replace(/\s+/g, ' ').trim();

function makeText(chars) {
  let t = '';
  try { t = cleanText(sprintText(chars)); } catch (e) { console.warn('Sprint: sprintText fehlgeschlagen', e); }
  if (t.length < 20) {
    try { t = cleanText((gameWords(chars, 30) || []).join(' ')); } catch (e) { console.warn('Sprint: gameWords fehlgeschlagen', e); }
  }
  return t.length >= 20 ? t : FALLBACK_TEXT;
}

// Magic Keyboard am iPad hat keine Esc-Taste: Cmd + Punkt gilt ebenfalls (wie in der Lektion).
function isEscape(e) {
  return e.key === 'Escape' || e.key === 'Esc' || (e.metaKey && e.key === '.');
}

// Ältere Magic Keyboards fürs iPad haben keine Esc-Taste: dort auch Cmd + Punkt nennen.
function escName() {
  let p = store.prefs && store.prefs.platform;
  if (p !== 'mac' && p !== 'win') { try { p = detectPlatform(); } catch { p = 'win'; } }
  return p === 'mac' ? 'Esc oder ⌘ + Punkt' : 'Esc';
}

// Tab (neben Q) würde den Fokus aus dem Spiel schieben und eine Pause auslösen.
function isTab(e) { return e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey; }

// Fokussierter Knopf: Enter/Leertaste lösen seine eigene Aktion aus.
function onControl(e) {
  const t = e.target;
  return !!(t && t.closest && t.closest('button, a[href]'));
}

function recordApm() {
  return Math.max(0, Math.round(Number(store.state && store.state.games && store.state.games.sprint) || 0));
}

export function startSprint({ onExit } = {}) {
  const exitTo = typeof onExit === 'function' ? onExit : () => go('spiele');
  let chars = '';
  try { chars = String(learnedChars(store.state) || ''); } catch (e) { console.warn('Sprint: learnedChars fehlgeschlagen', e); }
  const escText = escName();

  let phase = 'count';           // count | run | done
  let dead = false;
  let session = null;
  let spans = [];
  let cls = [];
  let prevPos = 0;
  let raf = 0;
  let scrollRaf = 0;
  let resizeRaf = 0;
  let paused = false;
  let pausedAt = 0;
  let ghostApm = DEFAULT_GHOST_APM;
  let laneW = 0, youW = 0, ghostW = 0;
  let lastYouX = -1, lastGhostX = -1;
  let lh = 0;
  let topLine = -1;
  let liveKey = '';
  let overlay = null;
  let lockUntil = 0;
  let offFocus = () => {};
  let ro = null;
  let mo = null;
  const timers = new Set();

  /* ---------- Aufbau ---------- */

  const apmB = h('b', { class: 'num', text: '0' });
  const accB = h('b', { class: 'num', text: '100 %' });
  const timeB = h('b', { class: 'num', text: '0:00' });
  const liveItem = (label, b) => h('div', {}, h('span', { class: 'label', text: label }), b);
  const youRunner = h('div', { class: 'runner sp-runner', text: 'Du' });
  const ghostRunner = h('div', { class: 'runner sp-runner', text: 'Rekord' });
  const laneYou = h('div', { class: 'lane sp-lane', role: 'img', 'aria-label': 'Deine Position' }, youRunner);
  const laneGhost = h('div', { class: 'lane ghost sp-lane', role: 'img', 'aria-label': 'Position des Rekords' }, ghostRunner);
  const note = h('p', { class: 'muted sp-note' });
  const inner = h('div', { class: 'inner' });
  // Sichtfenster schneidet exakt an Zeilengrenzen ab (Höhe wird gemessen).
  const frameEl = h('div', { style: { overflow: 'hidden' } }, inner);
  const veilText = h('span', { class: 'sp-veil-text' });
  const veil = h('div', { class: 'focus-veil sp-veil', onclick: () => focusSink() }, veilText);
  const textbox = h('div', { class: 'textbox sp-box', role: 'group', 'aria-label': 'Sprinttext', onclick: () => focusSink() }, frameEl, veil);
  const root = h('section', { class: 'lesson sp-wrap', 'aria-label': 'Sprint' },
    h('div', { class: 'lesson-top' },
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => leave() }, 'Zurück'),
      h('h1', { text: 'Sprint' }),
      h('div', { class: 'live' }, liveItem('Anschläge/Min', apmB), liveItem('Genauigkeit', accB), liveItem('Zeit', timeB))),
    h('div', { class: 'track' }, laneYou, laneGhost),
    note,
    textbox,
    h('p', { class: 'muted sp-help', text: `Fehler halten den Cursor an, bis du die richtige Taste triffst. ${escText} bricht ab.` }));

  /* ---------- Hilfen ---------- */

  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); if (!dead) fn(); }, ms);
    timers.add(id);
  }

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  }

  function showVeil(text, big = false) {
    veilText.textContent = text;
    veil.classList.toggle('sp-count', big);
    veil.style.display = '';
  }

  function hideVeil() { veil.style.display = 'none'; }

  function updateVeil() {
    if (phase !== 'run') return;
    const focused = isFocused();
    if (paused) showVeil(focused ? 'Pause. Schreib einfach weiter, sobald du bereit bist.' : 'Pause. Klicke hier und schreib dann weiter.');
    else if (!focused) showVeil('Hier klicken oder tippen, dann losschreiben');
    else hideVeil();
  }

  /* ---------- Text ---------- */

  function classFor(i) {
    const s = session.state[i];
    let c = session.text[i] === ' ' ? 'ch sp' : 'ch';
    if (s === 1) c += ' ok';
    else if (s === 2) c += ' fixed';
    else if (s === 3) c += ' err';
    if (i === session.pos && !session.finished) c += ' cur';
    return c;
  }

  function paintAt(i) {
    if (i < 0 || i >= spans.length) return;
    const c = classFor(i);
    if (cls[i] !== c) { cls[i] = c; spans[i].className = c; }
  }

  // Nur den Bereich zwischen alter und neuer Cursorposition neu einfärben.
  function paint() {
    const p = session.pos;
    const lo = Math.min(prevPos, p);
    const hi = Math.min(Math.max(prevPos, p), spans.length - 1);
    for (let i = lo; i <= hi; i++) paintAt(i);
    prevPos = p;
    scheduleScroll();
  }

  function markMiss() {
    const s = spans[session.pos];
    if (!s) return;
    s.classList.remove('miss');
    void s.offsetWidth;            // Animation neu starten, auch beim zweiten Fehler in Folge
    s.classList.add('miss');
    cls[session.pos] = s.className;
  }

  function measureLine() {
    try {
      const cs = getComputedStyle(inner);
      const fs = parseFloat(cs.fontSize) || 16;
      let v = parseFloat(cs.lineHeight);
      if (!Number.isFinite(v) || v <= 0) v = fs * 1.75;
      else if (v < 4) v *= fs;   // einheitenlos gemeldet
      lh = v;
      frameEl.style.maxHeight = `${Math.ceil(lh * VISIBLE_LINES)}px`;
    } catch { lh = 0; }
  }

  // Aktuelle Zeile soll die erste oder zweite sichtbare sein.
  function applyScroll() {
    scrollRaf = 0;
    if (dead || !session || !spans.length || !lh) return;
    const s = spans[Math.min(session.pos, spans.length - 1)];
    const line = Math.max(0, Math.floor((s.offsetTop + s.offsetHeight / 2) / lh));
    const want = Math.max(0, line - 1);
    if (want === topLine) return;
    topLine = want;
    inner.style.transform = want ? `translateY(${(-want * lh).toFixed(2)}px)` : '';
  }

  function scheduleScroll() {
    if (!scrollRaf && !dead) scrollRaf = requestAnimationFrame(applyScroll);
  }

  /* ---------- Bahnen und Live-Werte ---------- */

  function measureLanes() {
    laneW = laneYou.clientWidth || laneW;
    youW = youRunner.offsetWidth || youW;
    ghostW = ghostRunner.offsetWidth || ghostW;
    lastYouX = -1;
    lastGhostX = -1;
  }

  function render() {
    if (!session) return;
    const len = session.text.length || 1;
    const sec = session.startedAt ? session.elapsed : 0;
    const youP = clamp(session.pos / len, 0, 1);
    const ghostP = clamp(((ghostApm / 60) * sec) / len, 0, 1);
    const youX = 3 + youP * Math.max(0, laneW - youW - 6);
    const ghostX = 3 + ghostP * Math.max(0, laneW - ghostW - 6);
    if (Math.abs(youX - lastYouX) > 0.2) { lastYouX = youX; youRunner.style.transform = `translate3d(${youX.toFixed(1)}px, 0, 0)`; }
    if (Math.abs(ghostX - lastGhostX) > 0.2) { lastGhostX = ghostX; ghostRunner.style.transform = `translate3d(${ghostX.toFixed(1)}px, 0, 0)`; }
    const lv = session.live();
    const apm = session.startedAt ? lv.apm : 0;
    const key = `${apm}|${Math.round(lv.acc * 100)}|${Math.floor(sec)}`;
    if (key !== liveKey) {
      liveKey = key;
      apmB.textContent = nf(apm);
      accB.textContent = pct(lv.acc);
      timeB.textContent = fmtClock(Math.floor(sec));
    }
  }

  function startLoop() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  // Positionen werden aus der absoluten Zeit berechnet: keine aufsummierten Sprünge nach Tab-Wechseln.
  function frame() {
    raf = 0;
    if (dead) return;
    if (!root.isConnected) { teardown(false); return; }
    if (phase !== 'run' || paused) return;
    render();
    raf = requestAnimationFrame(frame);
  }

  function onResize() {
    if (resizeRaf || dead) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      if (dead) return;
      measureLanes();
      measureLine();
      topLine = -1;
      applyScroll();
      render();
    });
  }

  /* ---------- Ablauf ---------- */

  function setup() {
    if (dead) return;
    stopLoop();
    clearTimers();
    if (session) session.abort();
    if (overlay) { overlay.remove(); overlay = null; }
    paused = false;
    phase = 'count';

    const rec = recordApm();
    ghostApm = rec > 0 ? rec : DEFAULT_GHOST_APM;
    ghostRunner.textContent = `Rekord ${nf(ghostApm)}`;
    note.textContent = rec > 0
      ? `Der Rekord-Läufer tippt mit deinem Bestwert von ${nf(rec)} Anschlägen pro Minute. Er startet mit deinem ersten Anschlag.`
      : `Noch kein Rekord: Der Rekord-Läufer tippt mit ${DEFAULT_GHOST_APM} Anschlägen pro Minute. Er startet mit deinem ersten Anschlag.`;

    const s = new TypingSession(makeText(chars), {
      stopOnError: true,
      onChange: () => { if (s === session && !dead) paint(); },
      onFinish: (res) => { if (s === session && !dead) finish(res); },
    });
    session = s;

    const frag = document.createDocumentFragment();
    spans = new Array(s.text.length);
    cls = new Array(s.text.length);
    for (let i = 0; i < s.text.length; i++) {
      const el = document.createElement('span');
      el.className = cls[i] = s.text[i] === ' ' ? 'ch sp' : 'ch';
      el.textContent = s.text[i];
      spans[i] = el;
      frag.appendChild(el);
    }
    inner.textContent = '';
    inner.appendChild(frag);
    prevPos = 0;
    paintAt(0);
    topLine = -1;
    inner.style.transform = '';
    liveKey = '';
    measureLine();
    measureLanes();
    render();
    scheduleScroll();
    countdown();
  }

  function countdown() {
    phase = 'count';
    let n = 3;
    showVeil(String(n), true);
    const tick = () => {
      n -= 1;
      if (n > 0) { showVeil(String(n), true); later(tick, COUNT_MS); return; }
      phase = 'run';
      showVeil('Los', true);
      later(() => { if (phase === 'run' && !paused && session && !session.startedAt) updateVeil(); }, 500);
    };
    later(tick, COUNT_MS);
  }

  function pauseRun() {
    if (paused || phase !== 'run' || !session || !session.startedAt || session.finished) return;
    paused = true;
    pausedAt = performance.now();
    stopLoop();
  }

  // Pausenzeit aus der Messung herausnehmen (Startzeit und letzter Anschlag rücken nach).
  function resumeRun() {
    if (!paused) return;
    const d = performance.now() - pausedAt;
    if (session && session.startedAt && d > 0) {
      session.startedAt += d;
      if (session.lastAt) session.lastAt += d;
    }
    paused = false;
  }

  function finish(res) {
    phase = 'done';
    paused = false;
    stopLoop();
    clearTimers();
    hideVeil();
    render();
    sound.done();
    const prev = recordApm();
    let record = false;
    try { record = store.setGameBest('sprint', Math.min(1500, Math.round(Number(res.apm) || 0))) === true; } catch (e) { console.warn('Sprint: Rekord speichern fehlgeschlagen', e); }
    lockUntil = performance.now() + 450;
    showResult(res, prev, record);
  }

  function showResult(res, prev, record) {
    const apm = Math.round(Number(res.apm) || 0);
    let title;
    let text;
    if (record && prev > 0) { title = 'Neuer Rekord'; text = `Bisher waren es ${nf(prev)} Anschläge pro Minute, jetzt ${nf(apm - prev)} mehr.`; }
    else if (record) { title = 'Dein erster Rekord'; text = `Beim nächsten Sprint läuft der Rekord-Läufer mit ${nf(apm)} Anschlägen pro Minute.`; }
    else if (apm === prev) { title = 'Genau dein Rekord'; text = 'Gleich schnell wie dein Bestwert. Beim nächsten Mal knackst du ihn.'; }
    else { title = 'Geschafft'; text = `Dein Rekord: ${nf(prev)} Anschläge pro Minute. Dir fehlen noch ${nf(prev - apm)}.`; }
    const stat = (label, value) => h('div', {}, h('span', { class: 'label', text: label }), h('b', { class: 'num', text: value }));
    overlay = h('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Ergebnis', style: { overflowY: 'auto' } },
      h('div', { class: 'result' },
        h('h2', { text: title }),
        h('div', { class: 'result-nums' }, stat('Anschläge/Min', nf(apm)), stat('Genauigkeit', pct(res.acc)), stat('Zeit', fmtClock(res.sec))),
        h('p', { text }),
        Number(res.acc) < 0.9 ? h('p', { class: 'muted', text: 'Tipp: Weniger Fehler bringen mehr Tempo, denn jeder Fehler hält dich an.' }) : null,
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', type: 'button', onclick: () => again() }, 'Nochmal'),
          h('button', { class: 'btn', type: 'button', onclick: () => leave() }, 'Zurück')),
        h('p', { class: 'muted', text: `Enter: nochmal, ${escText}: zurück` })));
    root.appendChild(overlay);
  }

  function again() {
    if (dead) return;
    focusSink();
    setup();
  }

  /* ---------- Eingabe ---------- */

  function onKey(e) {
    if (dead) return false;
    if (!root.isConnected) { teardown(false); setKeyHandler(null); return false; }
    const key = e.key;
    if (isEscape(e)) { leave(); return true; }
    const k = keyFromEvent(e);
    if (phase === 'done') {
      if ((key === 'Enter' || key === ' ') && onControl(e)) return false;
      if (key === 'Enter') { if (!e.repeat && performance.now() >= lockUntil) again(); return true; }
      return k !== null;
    }
    if (phase === 'count') return k !== null || key === 'Enter' || isTab(e);
    if (key === 'Enter' || isTab(e)) return true;
    if (!k) return false;
    if (e.repeat && k.type === 'char') return true;   // gehaltene Taste nicht als Fehlerserie werten
    if (paused) resumeRun();
    const r = session.input(k);
    if (phase === 'run') {
      updateVeil();
      if (session.startedAt) startLoop();
    }
    if (r && r.kind === 'ok') { if (!session.finished) sound.key(); }
    else if (r && r.kind === 'miss') { sound.error(); markMiss(); }
    return true;
  }

  function onVisibility() {
    if (!document.hidden) return;
    pauseRun();
    updateVeil();
  }

  /* ---------- Auf- und Abbau ---------- */

  function teardown(releaseKeys) {
    if (dead) return;
    dead = true;
    stopLoop();
    if (scrollRaf) cancelAnimationFrame(scrollRaf);
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    scrollRaf = 0;
    resizeRaf = 0;
    clearTimers();
    if (session) session.abort();
    try { offFocus(); } catch { /* egal */ }
    document.removeEventListener('visibilitychange', onVisibility);
    if (ro) ro.disconnect(); else window.removeEventListener('resize', onResize);
    if (mo) mo.disconnect();
    if (releaseKeys) setKeyHandler(null);
  }

  function leave() {
    teardown(true);
    setBusy(false);
    try { exitTo(); } catch (e) { console.error(e); go('spiele'); }
  }

  setBusy(true);
  setView(root);
  try {
    hideVeil();
    setKeyHandler(onKey);
    offFocus = onFocusChange((f) => {
      if (dead) return;
      if (!f) pauseRun();
      updateVeil();
    });
    document.addEventListener('visibilitychange', onVisibility);
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(onResize);
      ro.observe(textbox);
      ro.observe(laneYou);
    } else window.addEventListener('resize', onResize);
    const host = view();
    if (host && typeof MutationObserver === 'function') {
      mo = new MutationObserver(() => { if (!root.isConnected) teardown(false); });
      mo.observe(host, { childList: true });
    }
    focusSink();
    setup();
  } catch (e) {
    console.error('Sprint konnte nicht starten', e);
    leave();
  }
}
