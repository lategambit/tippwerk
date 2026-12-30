// Deutsches QWERTZ-Layout (ISO) mit Fingerzuordnung, Mac/iPad- und Windows-Variante.

export const FINGER_NAMES = {
  lp: 'linker kleiner Finger', lr: 'linker Ringfinger', lm: 'linker Mittelfinger', li: 'linker Zeigefinger',
  ri: 'rechter Zeigefinger', rm: 'rechter Mittelfinger', rr: 'rechter Ringfinger', rp: 'rechter kleiner Finger', th: 'Daumen',
};

// [id/base, shift, altWin, altMac, finger, width]
const K = (base, shift, altWin, altMac, f, w = 1) => ({ id: base, base, shift, altWin, altMac, f, w });
const M = (id, label, f, w, mac) => ({ id, label, f, w, mod: true, mac });

const ROW0 = [
  K('^', '°', null, null, 'lp'), K('1', '!', null, null, 'lp'), K('2', '"', '²', null, 'lr'), K('3', '§', '³', null, 'lm'),
  K('4', '$', null, null, 'li'), K('5', '%', null, '[', 'li'), K('6', '&', null, ']', 'li'), K('7', '/', '{', '|', 'ri'),
  K('8', '(', '[', '{', 'rm'), K('9', ')', ']', '}', 'rr'), K('0', '=', '}', null, 'rp'), K('ß', '?', '\\', null, 'rp'),
  K('´', '`', null, null, 'rp'), M('backspace', '⌫', 'rp', 2),
];
const ROW1 = [
  M('tab', 'Tab', 'lp', 1.5),
  K('q', null, '@', null, 'lp'), K('w', null, null, null, 'lr'), K('e', null, '€', '€', 'lm'), K('r', null, null, null, 'li'),
  K('t', null, null, null, 'li'), K('z', null, null, null, 'ri'), K('u', null, null, null, 'ri'), K('i', null, null, null, 'rm'),
  K('o', null, null, null, 'rr'), K('p', null, null, null, 'rp'), K('ü', null, null, null, 'rp'), K('+', '*', '~', null, 'rp'),
  M('enter', '⏎', 'rp', 1.5),
];
const ROW2 = [
  M('caps', '⇪', 'lp', 1.75),
  K('a', null, null, null, 'lp'), K('s', null, null, null, 'lr'), K('d', null, null, null, 'lm'), K('f', null, null, null, 'li'),
  K('g', null, null, null, 'li'), K('h', null, null, null, 'ri'), K('j', null, null, null, 'ri'), K('k', null, null, null, 'rm'),
  K('l', null, null, '@', 'rr'), K('ö', null, null, null, 'rp'), K('ä', null, null, null, 'rp'), K('#', "'", null, null, 'rp'),
  M('enter2', '', 'rp', 1.25),
];
const ROW3 = [
  M('shiftL', '⇧', 'lp', 1.25), K('<', '>', '|', null, 'lp'),
  K('y', null, null, null, 'lp'), K('x', null, null, null, 'lr'), K('c', null, null, null, 'lm'), K('v', null, null, null, 'li'),
  K('b', null, null, null, 'li'), K('n', null, null, null, 'ri'), K('m', null, 'µ', null, 'ri'), K(',', ';', null, null, 'rm'),
  K('.', ':', null, null, 'rr'), K('-', '_', null, null, 'rp'), M('shiftR', '⇧', 'rp', 2.75),
];
const ROW4_WIN = [
  M('ctrlL', 'Strg', 'lp', 1.5), M('meta', 'Win', 'th', 1.25), M('altL', 'Alt', 'th', 1.25),
  { id: 'space', label: '', f: 'th', w: 7, space: true },
  M('altgr', 'AltGr', 'th', 1.25), M('ctrlR', 'Strg', 'rp', 1.5), M('spacer', '', 'th', 1.25),
];
const ROW4_MAC = [
  M('fn', 'fn', 'lp', 1.25), M('ctrlL', 'ctrl', 'lp', 1.25), M('optL', '⌥', 'th', 1.25), M('cmdL', '⌘', 'th', 1.25),
  { id: 'space', label: '', f: 'th', w: 6, space: true },
  M('cmdR', '⌘', 'th', 1.25), M('optR', '⌥', 'th', 1.25), M('spacer', '', 'th', 1.5),
];

const MAIN_ROWS = [ROW0, ROW1, ROW2, ROW3];
const ALL_KEYS = MAIN_ROWS.flat();
const HOME = new Set(['f', 'j']);

export function detectPlatform() {
  const ua = navigator.userAgent || '';
  const isApple = /Mac|iPhone|iPad|iPod/.test(ua) || (navigator.platform || '').startsWith('Mac');
  return isApple ? 'mac' : 'win';
}

// Welche Taste, welcher Finger, welche Zusatztasten für ein Zeichen?
export function charInfo(ch, platform = 'win') {
  if (ch === ' ') return { id: 'space', finger: 'th', mods: [] };
  if (ch === '\n') return { id: 'enter', finger: 'rp', mods: [] };
  const lower = ch.toLowerCase();
  for (const k of ALL_KEYS) {
    if (k.mod) continue;
    if (k.base === ch) return { id: k.id, finger: k.f, mods: [] };
    if (k.shift === ch || (ch !== lower && k.base === lower)) {
      return { id: k.id, finger: k.f, mods: [k.f[0] === 'l' ? 'shiftR' : 'shiftL'] };
    }
    const alt = platform === 'mac' ? k.altMac : k.altWin;
    if (alt === ch) {
      const mod = platform === 'mac' ? (k.f[0] === 'l' ? 'optR' : 'optL') : 'altgr';
      return { id: k.id, finger: k.f, mods: [mod] };
    }
  }
  if (platform === 'mac' && ch === '\\') return { id: '7', finger: 'ri', mods: ['optL', 'shiftL'] };
  return null;
}

export function modName(id, platform) {
  if (id === 'shiftL') return 'linke Umschalttaste';
  if (id === 'shiftR') return 'rechte Umschalttaste';
  if (id === 'altgr') return 'AltGr';
  if (id === 'optL') return 'linke Wahltaste ⌥';
  if (id === 'optR') return 'rechte Wahltaste ⌥';
  return id;
}

export function createKeyboard(container, opts = {}) {
  let platform = opts.platform || 'win';
  const el = document.createElement('div');
  el.className = 'kb' + (opts.colored === false ? '' : ' colored');
  el.setAttribute('aria-hidden', 'true');
  container.appendChild(el);
  let marked = [];

  function render() {
    el.textContent = '';
    const rows = [...MAIN_ROWS, platform === 'mac' ? ROW4_MAC : ROW4_WIN];
    for (const row of rows) {
      const r = document.createElement('div');
      r.className = 'kb-row';
      for (const k of row) {
        const d = document.createElement('div');
        d.className = 'key' + (k.mod ? ' mod' : '') + (HOME.has(k.id) ? ' home' : '');
        d.dataset.id = k.id;
        d.dataset.f = k.f;
        d.style.gridColumn = `span ${Math.round(k.w * 4)}`;
        if (k.id === 'spacer') d.style.visibility = 'hidden';
        if (k.mod || k.space) {
          d.textContent = k.label || '';
        } else {
          const main = /[a-zäöüß]/.test(k.base) && k.base !== 'ß' ? k.base.toUpperCase() : k.base;
          if (k.shift) {
            const s = document.createElement('span'); s.className = 'sub'; s.textContent = k.shift; d.appendChild(s);
          }
          d.appendChild(document.createTextNode(main));
          const alt = platform === 'mac' ? k.altMac : k.altWin;
          if (alt) { const a = document.createElement('span'); a.className = 'alt'; a.textContent = alt; d.appendChild(a); }
        }
        r.appendChild(d);
      }
      el.appendChild(r);
    }
  }
  render();

  const q = (id) => el.querySelector(`.key[data-id="${CSS.escape(id)}"]`);

  return {
    el,
    setPlatform(p) { if (p !== platform) { platform = p; render(); } },
    clear() { for (const k of marked) k.classList.remove('next', 'next-mod'); marked = []; },
    highlight(ch) {
      this.clear();
      const info = charInfo(ch, platform);
      if (!info) return null;
      const k = q(info.id);
      if (k) { k.classList.add('next'); marked.push(k); }
      for (const m of info.mods) { const mk = q(m); if (mk) { mk.classList.add('next-mod'); marked.push(mk); } }
      return info;
    },
    flashError(ch) {
      const info = charInfo(ch, platform);
      const k = info && q(info.id);
      if (!k) return;
      k.classList.add('flash-err');
      setTimeout(() => k.classList.remove('flash-err'), 220);
    },
    dimExcept(chars) {
      const set = new Set([...chars].map((c) => c.toLowerCase()));
      for (const k of el.querySelectorAll('.key')) {
        const id = k.dataset.id;
        const spec = ALL_KEYS.find((x) => x.id === id);
        const known = !spec || spec.mod || set.has(id) || (spec.shift && set.has(spec.shift)) ||
          (spec.altWin && set.has(spec.altWin)) || (spec.altMac && set.has(spec.altMac));
        k.classList.toggle('dim', !known);
      }
    },
    setHeat(rates) {
      el.classList.add('heat');
      el.classList.remove('colored');
      for (const k of el.querySelectorAll('.key')) { delete k.dataset.heat; k.style.removeProperty('--heat'); }
      for (const [ch, rate] of Object.entries(rates)) {
        const info = charInfo(ch, platform);
        const k = info && q(info.id);
        if (!k) continue;
        const prev = Number(k.dataset.heat || 0);
        const v = Math.max(prev, Math.min(1, rate));
        k.dataset.heat = String(v);
        k.style.setProperty('--heat', String(Math.min(.85, v * 2.2)));
      }
    },
  };
}
