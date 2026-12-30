// Wortregen: Wörter fallen von oben, du tippst sie ab, bevor sie den Boden berühren.
// Bewegung per requestAnimationFrame mit Zeitdelta (gekappt) und transform; Position je Wort als
// Fortschritt 0..1, damit Größenänderungen (Drehen des iPads) nichts durcheinanderbringen.
// Das Grundtempo richtet sich nach dem eigenen Schnitt der letzten Übungen, damit es fair bleibt.
import { h, setView, view, nf, pct } from '../ui.js';
import { setKeyHandler, focusSink, isFocused, onFocusChange } from '../input.js';
import { setBusy, go } from '../router.js';
import { keyFromEvent } from '../engine.js';
import { sound } from '../sound.js';
import { store } from '../storage.js';
import { gameWords } from '../generator.js';
import { learnedChars } from '../stats.js';
import { detectPlatform } from '../keyboard.js';

const LIVES = 3;
const WORDS_PER_LEVEL = 10;
const POOL_SIZE = 60;
const MAX_DT = 0.1;            // s; längere Pausen zwischen zwei Bildern (Tab-Wechsel, Ruckler) werden gekappt
const GROUND = 4;              // px, Höhe von .ground
const LEVEL_STEP = 0.12;       // pro Level 12 % schneller und dichter
const EDGE = 6;                // px Abstand zum Rand
const FALLBACK_WORDS = ['das', 'als', 'lade', 'feld', 'seide', 'kahl', 'heil', 'idee', 'esel', 'sage', 'fass', 'glas'];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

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

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Durchschnittliche APM der letzten 10 Übungen (0, wenn noch nichts da ist).
function recentApm() {
  const hist = Array.isArray(store.history) ? store.history.slice(-10) : [];
  const vals = hist.map((it) => Number(it && it.apm)).filter((v) => Number.isFinite(v) && v > 0);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
}

function freshWords(chars) {
  let list = [];
  try { list = gameWords(chars, POOL_SIZE) || []; } catch (e) { console.warn('Wortregen: gameWords fehlgeschlagen', e); }
  list = list.filter((w) => typeof w === 'string' && w.length >= 2 && !/\s/.test(w));
  if (list.length) return list;
  const allowed = new Set(chars);
  const fb = chars ? FALLBACK_WORDS.filter((w) => [...w].every((c) => allowed.has(c))) : [];
  return shuffle((fb.length ? fb : FALLBACK_WORDS).slice());
}

export function startWortregen({ onExit } = {}) {
  const exitTo = typeof onExit === 'function' ? onExit : () => go('spiele');
  let chars = '';
  try { chars = String(learnedChars(store.state) || ''); } catch (e) { console.warn('Wortregen: learnedChars fehlgeschlagen', e); }
  const escText = escName();

  let state = 'ready';           // ready | play | pause | over
  let dead = false;
  let raf = 0;
  let last = null;
  let W = 0, H = 0, dropH = 0;
  let drops = [];
  let target = null;
  let queue = [];
  let score = 0, cleared = 0, level = 1, lives = LIVES, hits = 0, misses = 0;
  let spawnIn = 0;
  let lockUntil = 0;
  let baseFall = 10, baseInterval = 6;
  let offFocus = () => {};
  let ro = null;
  let mo = null;
  const timers = new Set();
  const effects = new Set();

  /* ---------- Aufbau ---------- */

  const scoreEl = h('b', { class: 'num', text: '0' });
  const levelEl = h('b', { class: 'num', text: '1' });
  const livesEl = h('b', { class: 'num', text: String(LIVES) });
  const hud = h('div', { class: 'hud wr-hud' },
    h('span', {}, 'Punkte ', scoreEl), h('span', {}, 'Level ', levelEl), h('span', {}, 'Leben ', livesEl));
  const layer = h('div', { class: 'wr-layer' });
  const ground = h('div', { class: 'ground' });
  const msg = h('div', { class: 'center-msg wr-msg' });
  const veil = h('div', {
    class: 'focus-veil wr-veil', style: { display: 'none' },
    onclick: (e) => { e.stopPropagation(); focusSink(); resume(); },
  }, h('div', { class: 'wr-veil-box' },
    h('b', { text: 'Pause' }),
    h('span', { text: 'Klicke hier oder drücke die Leertaste, um weiterzuspielen.' })));
  const stage = h('div', { class: 'stage wr-stage', 'aria-label': 'Spielfeld', onclick: () => focusSink() },
    layer, ground, hud, msg, veil);
  const pauseBtn = h('button', {
    class: 'btn ghost small', type: 'button', disabled: true,
    onclick: () => { focusSink(); if (state === 'play') pause(); else if (state === 'pause') resume(); },
  }, 'Pause');
  const root = h('section', { class: 'lesson wr-wrap', 'aria-label': 'Wortregen' },
    h('div', { class: 'lesson-top' },
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => leave() }, 'Zurück'),
      h('h1', { text: 'Wortregen' }),
      h('div', { class: 'live wr-tools' }, pauseBtn)),
    stage,
    h('p', { class: 'muted wr-help', text: `Der erste Buchstabe wählt das tiefste passende Wort. Die Rücktaste gibt es wieder frei. ${escText} beendet das Spiel.` }));

  /* ---------- Hilfen ---------- */

  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); if (!dead) fn(); }, ms);
    timers.add(id);
  }

  function addEffect(el, ms) {
    stage.appendChild(el);
    effects.add(el);
    later(() => { el.remove(); effects.delete(el); }, ms);
  }

  function clearEffects() {
    for (const el of effects) el.remove();
    effects.clear();
  }

  function measure() {
    W = stage.clientWidth || W || 600;
    H = stage.clientHeight || H || 420;
  }

  function onResize(entries) {
    if (dead) return;
    const r = entries && entries[0] && entries[0].contentRect;
    if (r && r.width > 0 && r.height > 0) { W = r.width; H = r.height; } else measure();
    for (const d of drops) d.x = clamp(d.x, 0, Math.max(0, W - d.w - EDGE));
    if (state !== 'play') draw();
  }

  function bestScore() {
    return Math.max(0, Math.round(Number(store.state && store.state.games && store.state.games.regen) || 0));
  }

  function yOf(d) { return -dropH + d.p * Math.max(0, H - GROUND); }

  /* ---------- Schwierigkeit ---------- */

  function tune() {
    const apm = clamp(recentApm() || 90, 40, 420);
    const cps = apm / 60;
    const avgLen = clamp(queue.length ? queue.reduce((a, w) => a + w.length, 0) / queue.length : 6, 3, 10);
    const typeTime = avgLen / cps + 0.7;             // Wort tippen plus Reaktionszeit
    baseFall = clamp(typeTime * 2.2 + 1.5, 4.5, 16); // Sekunden von oben bis zum Boden
    baseInterval = clamp(typeTime / 0.6, 1.4, 9);    // anfangs ca. 60 % deines Tempos
  }
  const factor = () => 1 + (level - 1) * LEVEL_STEP;
  const fallTime = () => Math.max(2.6, baseFall / factor());
  const nextInterval = () => Math.max(0.7, baseInterval / factor()) * rand(0.85, 1.15);
  const maxDrops = () => Math.min(3 + level, 9);

  /* ---------- Wörter ---------- */

  // Bevorzugt ein Wort, dessen Anfangsbuchstabe gerade nicht auf dem Feld liegt (eindeutige Wahl).
  function nextWord() {
    if (queue.length < 8) queue.push(...freshWords(chars));
    const used = new Set(drops.map((d) => d.word[0]));
    let i = queue.findIndex((w, k) => k < 8 && !used.has(w[0]));
    if (i < 0) i = 0;
    return queue.splice(i, 1)[0];
  }

  function pickX(w) {
    const maxX = W - w - EDGE;
    if (maxX <= EDGE) return Math.max(0, (W - w) / 2);
    const near = drops.filter((d) => d.p < 0.35);
    let best = EDGE;
    let bestGap = -Infinity;
    for (let k = 0; k < 10; k++) {
      const x = rand(EDGE, maxX);
      let gap = Infinity;
      for (const d of near) gap = Math.min(gap, Math.max(d.x - (x + w), x - (d.x + d.w)));
      if (gap >= 12) return x;
      if (gap > bestGap) { bestGap = gap; best = x; }
    }
    return best;
  }

  function spawn() {
    const word = nextWord();
    if (!word) return;
    const done = h('span', { class: 'done' });
    const rest = h('span', { text: word });
    const inner = h('span', { class: 'wr-word' }, done, rest);
    const el = h('div', { class: 'drop wr-drop', style: { left: '0px', transform: 'translate3d(0px, -999px, 0)' } }, inner);
    layer.appendChild(el);
    const w = el.offsetWidth || word.length * 12 + 22;
    if (!dropH) dropH = el.offsetHeight || 36;
    drops.push({ word, el, inner, done, rest, typed: 0, x: pickX(w), w, p: 0, rate: rand(0.93, 1.07) / fallTime(), flip: false });
  }

  function removeDrop(d) {
    const i = drops.indexOf(d);
    if (i >= 0) drops.splice(i, 1);
    if (target === d) target = null;
    d.el.remove();
  }

  /* ---------- Effekte ---------- */

  function pop(x, y, text, bad) {
    const el = h('div', {
      class: `wr-pop${bad ? ' bad' : ''}`, text, 'aria-hidden': 'true',
      style: { position: 'absolute', left: '0px', top: '0px', transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translateX(-50%)` },
    });
    addEffect(el, 750);
  }

  function flash(text) {
    addEffect(h('div', { class: 'wr-flash', text, 'aria-hidden': 'true' }), 1150);
  }

  function blink(el, cls, ms) {
    el.classList.add(cls);
    later(() => el.classList.remove(cls), ms);
  }

  function shake(d) {
    // Zwei gleiche Animationen im Wechsel starten die Bewegung ohne erzwungenes Layout neu.
    d.flip = !d.flip;
    d.inner.classList.remove(d.flip ? 'wr-shake-b' : 'wr-shake-a');
    d.inner.classList.add(d.flip ? 'wr-shake-a' : 'wr-shake-b');
  }

  /* ---------- Anzeige ---------- */

  function updateHud() {
    scoreEl.textContent = nf(score);
    levelEl.textContent = String(level);
    livesEl.textContent = String(Math.max(0, lives));
  }

  function setPauseBtn() {
    pauseBtn.disabled = !(state === 'play' || state === 'pause');
    pauseBtn.textContent = state === 'pause' ? 'Weiter' : 'Pause';
  }

  function draw() {
    for (const d of drops) {
      d.el.style.transform = `translate3d(${d.x.toFixed(1)}px, ${yOf(d).toFixed(1)}px, 0)`;
    }
  }

  function showMsg(node) {
    msg.textContent = '';
    msg.appendChild(node);
    msg.style.display = '';
  }

  function hideMsg() {
    msg.style.display = 'none';
    msg.textContent = '';
  }

  const stat = (label, value) => h('div', {}, h('span', { class: 'label', text: label }), h('b', { class: 'num', text: value }));

  function showReady() {
    const best = bestScore();
    showMsg(h('div', { class: 'wr-intro' },
      h('h2', { text: 'Bereit?' }),
      h('p', { text: 'Tippe die fallenden Wörter ab, bevor sie den Boden berühren. Das Tempo richtet sich nach deinem Schnitt und steigt alle 10 Wörter.' }),
      h('p', { class: 'muted', text: best ? `Dein Rekord: ${nf(best)} Punkte` : 'Noch kein Rekord. Leg los.' }),
      h('button', { class: 'btn primary', type: 'button', onclick: (e) => { e.stopPropagation(); begin(); } }, 'Starten'),
      h('p', { class: 'muted', text: 'Oder drück die Leertaste.' })));
  }

  function showOver(record, prev) {
    const best = bestScore();
    const total = hits + misses;
    let note;
    if (record) note = prev > 0 ? `Bisher waren es ${nf(prev)} Punkte.` : 'Das ist dein erster Rekord.';
    else if (best > 0) note = `Dein Rekord: ${nf(best)} Punkte.`;
    else note = 'Noch kein Rekord. Versuch es gleich noch einmal.';
    showMsg(h('div', { class: 'wr-over' },
      h('h2', { text: record ? 'Neuer Rekord' : 'Spiel vorbei' }),
      h('div', { class: 'result-nums' }, stat('Punkte', nf(score)), stat('Wörter', nf(cleared)), stat('Level', nf(level))),
      h('p', { text: total ? `${note} Genauigkeit: ${pct(hits / total)}.` : note }),
      h('div', { class: 'row wr-actions' },
        h('button', { class: 'btn primary', type: 'button', onclick: (e) => { e.stopPropagation(); begin(); } }, 'Nochmal'),
        h('button', { class: 'btn', type: 'button', onclick: (e) => { e.stopPropagation(); leave(); } }, 'Zurück')),
      h('p', { class: 'muted', text: `Enter: nochmal, ${escText}: zurück` })));
  }

  /* ---------- Spielablauf ---------- */

  function reset() {
    for (const d of drops) d.el.remove();
    drops = [];
    target = null;
    clearEffects();
    score = 0; cleared = 0; level = 1; lives = LIVES; hits = 0; misses = 0;
    queue = freshWords(chars);
    tune();
    spawnIn = 0.4;
    updateHud();
  }

  function begin() {
    if (dead || state === 'play' || state === 'pause') return;
    reset();
    hideMsg();
    measure();
    state = 'play';
    setPauseBtn();
    focusSink();
    startLoop();
    if (!isFocused()) pause();
  }

  function pause() {
    if (dead || state !== 'play') return;
    state = 'pause';
    stopLoop();
    veil.style.display = '';
    setPauseBtn();
  }

  function resume() {
    if (dead || state !== 'pause') return;
    veil.style.display = 'none';
    state = 'play';
    setPauseBtn();
    focusSink();
    startLoop();
  }

  function gameOver() {
    state = 'over';
    stopLoop();
    for (const d of drops) d.el.remove();
    drops = [];
    target = null;
    clearEffects();
    veil.style.display = 'none';
    const prev = bestScore();
    let record = false;
    try { record = store.setGameBest('regen', score) === true; } catch (e) { console.warn('Wortregen: Rekord speichern fehlgeschlagen', e); }
    if (record) sound.done(); else sound.error();
    lockUntil = performance.now() + 700;   // nachgeschobene Tasten starten nicht sofort neu
    setPauseBtn();
    showOver(record, prev);
  }

  function startLoop() {
    last = null;
    if (!raf && !dead) raf = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = null;
  }

  function frame(now) {
    raf = 0;
    if (dead || state !== 'play') return;
    if (!root.isConnected) { teardown(false); return; }
    let dt = last === null ? 0 : (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    else if (dt > MAX_DT) dt = MAX_DT;
    step(dt);
    if (state !== 'play') return;
    draw();
    raf = requestAnimationFrame(frame);
  }

  function step(dt) {
    spawnIn -= dt;
    if (!drops.length && spawnIn > 0.5) spawnIn = 0.5;   // nie lange auf ein leeres Feld starren
    if (spawnIn <= 0) {
      if (drops.length < maxDrops()) { spawn(); spawnIn = nextInterval(); } else spawnIn = 0.25;
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.p += dt * d.rate;
      if (d.p >= 1) {
        landed(d);
        if (state !== 'play') return;
      }
    }
  }

  function landed(d) {
    removeDrop(d);
    lives -= 1;
    pop(d.x + d.w / 2, Math.max(0, H - GROUND - 34), 'Verpasst', true);
    blink(ground, 'wr-hit', 260);
    updateHud();
    if (lives <= 0) { gameOver(); return; }
    sound.error();
  }

  function complete(d) {
    const pts = d.word.length * 10 * level;
    score += pts;
    cleared += 1;
    const y = yOf(d);
    removeDrop(d);
    pop(d.x + d.w / 2, Math.max(0, y), `+${nf(pts)}`, false);
    const newLevel = 1 + Math.floor(cleared / WORDS_PER_LEVEL);
    if (newLevel > level) {
      level = newLevel;
      flash(`Level ${level}`);
      sound.done();
    } else sound.key();
    updateHud();
  }

  function miss(d) {
    misses += 1;
    sound.error();
    if (d) {
      shake(d);
      blink(d.el, 'wr-bad', 220);
    } else blink(stage, 'wr-nope', 200);
  }

  function release() {
    if (!target) return;
    const d = target;
    target = null;
    d.typed = 0;
    d.done.textContent = '';
    d.rest.textContent = d.word;
    d.el.classList.remove('target');
  }

  function typeChar(ch) {
    if (!target) {
      let pick = null;
      for (const d of drops) if (d.word[0] === ch && (!pick || d.p > pick.p)) pick = d;
      if (!pick) { miss(null); return; }
      target = pick;
      pick.el.classList.add('target');
    }
    const d = target;
    if (d.word[d.typed] !== ch) { miss(d); return; }
    d.typed += 1;
    hits += 1;
    if (d.typed >= d.word.length) { complete(d); return; }
    d.done.textContent = d.word.slice(0, d.typed);
    d.rest.textContent = d.word.slice(d.typed);
    sound.key();
  }

  /* ---------- Eingabe ---------- */

  function onKey(e) {
    if (dead) return false;
    if (!root.isConnected) { teardown(false); setKeyHandler(null); return false; }
    const key = e.key;
    if (isEscape(e)) { leave(); return true; }
    const startKey = key === 'Enter' || key === ' ';
    if (state !== 'play' && startKey && onControl(e)) return false;
    if (state === 'ready' || state === 'over') {
      if (startKey) {
        if (!e.repeat && (state === 'ready' || performance.now() >= lockUntil)) begin();
        return true;
      }
      return keyFromEvent(e) !== null;
    }
    if (state === 'pause') {
      if (startKey) { if (!e.repeat) resume(); return true; }
      return keyFromEvent(e) !== null || isTab(e);
    }
    if (startKey || isTab(e)) return true;
    const k = keyFromEvent(e);
    if (!k) return false;
    if (e.repeat) return true;                 // gehaltene Taste nicht als Serie werten
    if (k.type === 'back') release(); else typeChar(k.ch);
    return true;
  }

  function onVisibility() { if (document.hidden) pause(); }

  /* ---------- Auf- und Abbau ---------- */

  // releaseKeys=false, wenn ein anderer Bildschirm schon übernommen hat (dessen Handler bleibt).
  function teardown(releaseKeys) {
    if (dead) return;
    dead = true;
    stopLoop();
    for (const id of timers) clearTimeout(id);
    timers.clear();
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
    setKeyHandler(onKey);
    offFocus = onFocusChange((f) => { if (!f) pause(); });
    document.addEventListener('visibilitychange', onVisibility);
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(onResize); ro.observe(stage); }
    else window.addEventListener('resize', onResize);
    const host = view();
    if (host && typeof MutationObserver === 'function') {
      mo = new MutationObserver(() => { if (!root.isConnected) teardown(false); });
      mo.observe(host, { childList: true });
    }
    measure();
    setPauseBtn();
    showReady();
    focusSink();
  } catch (e) {
    console.error('Wortregen konnte nicht starten', e);
    leave();
  }
}
