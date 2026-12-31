// Tests für den Tastatur-Hinweis (kbhint.js) mit DOM-Attrappen. Aufruf: node dev/test-kbhint.mjs

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)) };
let touchOnly = false;
let onKey = null;
let box = null;
globalThis.window = {
  matchMedia: () => ({ matches: touchOnly }),
  addEventListener: (type, fn) => { onKey = fn; },
  removeEventListener: () => { onKey = null; },
};
globalThis.Node = class {
  children = []; on = {};
  setAttribute() {}
  addEventListener(type, fn) { this.on[type] = fn; }
  appendChild(c) { this.children.push(c); return c; }
  remove() { box = null; }
};
globalThis.document = {
  createElement: () => new Node(),
  createTextNode: () => new Node(),
  getElementById: () => ({ before: (el) => { box = el; } }),
};

const { showKeyboardHint } = await import('../js/kbhint.js');
const { store } = await import('../js/storage.js');
// Wie im Browser: #keysink ist eine textarea, die der Selektor ausnehmen muss.
const press = (key, id) => onKey({ key, target: { closest: (sel) =>
  (id && sel.includes('textarea') && !sel.includes(`:not(#${id})`) ? {} : null) } });

showKeyboardHint();
assert.equal(box, null, 'mit Maus: kein Hinweis');

touchOnly = true;
showKeyboardHint();
assert.ok(box, 'nur Touch: Hinweis da');
press('a', 'eigenerText');
press('Tab');
onKey({ key: 'Enter', target: box.children[1] });
assert.ok(box, 'Textfeld, Tab und Enter auf dem Knopf blenden nicht aus');
press('f', 'keysink');
assert.equal(box, null, 'echte Taste blendet aus');
assert.equal(onKey, null, 'danach kein Tasten-Listener mehr');
assert.ok(!store.prefs.kbHintClosed, 'eine Taste wird nicht gemerkt');

showKeyboardHint();
saved.set('tippwerk:prefs', '{"theme":"dark"}');   // anderer Tab
box.children[1].on.click();
assert.equal(box, null, '"Verstanden" schließt');
assert.deepEqual(JSON.parse(saved.get('tippwerk:prefs')), { platform: null, theme: 'dark', kbHintClosed: true });

showKeyboardHint();
assert.equal(box, null, 'bleibt weg');

assert.match(readFileSync(new URL('../js/main.js', import.meta.url), 'utf8'), /^\s*try \{ showKeyboardHint\(\); \}/m, 'main.js ruft den Hinweis auf');
console.log('Tippwerk Tastatur-Hinweis: OK.');
