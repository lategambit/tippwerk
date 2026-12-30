// Zentrale Tastatureingabe. Genau ein Handler ist aktiv (Lektion, Spiel …).
// Auf dem iPad bekommt der versteckte Textbereich den Fokus, damit Tastendrücke sicher ankommen.

let handler = null;
const sink = document.getElementById('keysink');
const focusFns = new Set();

export function setKeyHandler(fn) { handler = fn || null; }

window.addEventListener('keydown', (e) => {
  if (!handler) return;
  const t = e.target;
  if (t && t !== sink && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  const handled = handler(e);
  if (handled === true) e.preventDefault();
}, true);

if (sink) sink.addEventListener('input', () => { sink.value = ''; });

export function focusSink() {
  try { window.focus(); } catch { /* egal */ }
  if (sink) { try { sink.focus({ preventScroll: true }); } catch { sink.focus(); } }
}

export function isFocused() { return document.hasFocus(); }

function notify() { const f = document.hasFocus(); for (const fn of focusFns) fn(f); }
window.addEventListener('focus', () => setTimeout(notify, 0));
window.addEventListener('blur', () => setTimeout(notify, 0));
if (sink) { sink.addEventListener('focus', notify); sink.addEventListener('blur', () => setTimeout(notify, 0)); }

export function onFocusChange(fn) { focusFns.add(fn); return () => focusFns.delete(fn); }
