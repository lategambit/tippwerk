// Hinweis für Geräte ohne Maus, nur mit Touch: Tippwerk braucht eine echte Tastatur.

import { h } from './ui.js';
import { store } from './storage.js';

export function showKeyboardHint() {
  if (store.prefs.kbHintClosed || !window.matchMedia?.('(hover: none) and (pointer: coarse)').matches) return;
  const close = h('button', { type: 'button', class: 'btn small' }, 'Verstanden');
  const box = h('div', { class: 'note kbhint', role: 'region', 'aria-label': 'Hinweis zur Tastatur' },
    h('p', {}, h('b', {}, 'Tippwerk braucht eine echte Tastatur.'),
      ' Öffne die Seite am besten am Computer oder verbinde eine Bluetooth-Tastatur.'),
    close);
  // Eine echte Taste blendet den Hinweis aus. Nicht gezählt: Tippen in Textfeldern (dort kann die
  // Bildschirmtastatur offen sein, bei #keysink nie) und der Weg per Tab zum Knopf.
  const onKey = (e) => {
    if (e.key === 'Tab' || e.key === 'Shift' || (e.target === close && (e.key === 'Enter' || e.key === ' '))) return;
    if (!e.target?.closest?.('input, textarea:not(#keysink)')) hide();
  };
  const hide = () => { box.remove(); window.removeEventListener('keydown', onKey, true); };
  close.addEventListener('click', () => {
    store.sync();   // Einstellungen aus anderen Tabs nicht überschreiben
    store.prefs.kbHintClosed = true;
    store.savePrefs();
    hide();
  });
  window.addEventListener('keydown', onKey, true);
  document.getElementById('view').before(box);
}
