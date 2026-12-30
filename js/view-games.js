// Spiele-Übersicht: Wortregen und Sprint, jeweils mit Beschreibung, Rekord und Start-Knopf.
import { h, setView, nf, toast } from './ui.js';
import { store } from './storage.js';
import { go } from './router.js';
import { setKeyHandler } from './input.js';
import { startWortregen } from './games/wortregen.js';
import { startSprint } from './games/sprint.js';
import { lessonById, charsUpToUnit } from './course.js';
import { learnedChars } from './stats.js';

const best = (v) => Math.max(0, Math.round(Number(v) || 0));

// Die Spiele nutzen mindestens die Tasten bis Einheit 6 (sonst gibt es zu wenige Wörter).
// Wer noch nicht so weit ist, erfährt ehrlich, welche Buchstaben neu sind.
function introText() {
  const base = 'Kurze Runden zwischendurch.';
  try {
    const lessons = (store.state && store.state.lessons) || {};
    let top = 0;
    for (const [id, p] of Object.entries(lessons)) {
      if (!p || !(Number(p.stars) >= 1)) continue;
      const l = lessonById(id);
      if (l && l.unitIndex > top) top = l.unitIndex;
    }
    const known = new Set(charsUpToUnit(top));
    const extra = [...new Set(String(learnedChars(store.state) || ''))]
      .filter((c) => c.trim() && !known.has(c))
      .map((c) => c.toUpperCase());
    if (!extra.length) return `${base} Es kommen nur Tasten vor, die du im Kurs schon geübt hast.`;
    const list = extra.length > 1 ? `${extra.slice(0, -1).join(', ')} und ${extra[extra.length - 1]}` : extra[0];
    return `${base} Damit genug Wörter zusammenkommen, sind auch Tasten dabei, die im Kurs erst noch kommen: ${list}.`;
  } catch (e) {
    console.warn(e);
    return base;
  }
}

function launch(start) {
  try {
    start({ onExit: () => go('spiele') });
  } catch (e) {
    console.error('Spiel konnte nicht starten', e);
    setKeyHandler(null);
    toast('Das Spiel konnte nicht starten. Versuch es noch einmal.');
    go('spiele');
  }
}

function card({ title, text, rules, record, onStart }) {
  return h('section', { class: 'panel game-card' },
    h('h2', { text: title }),
    h('p', { text }),
    h('p', { class: 'muted gm-rules', text: rules }),
    h('div', { class: 'gm-best' },
      h('span', { class: 'label', text: 'Rekord' }),
      record ? h('b', { class: 'num', text: record }) : h('span', { class: 'muted', text: 'Noch keiner' })),
    h('div', { class: 'row gm-actions' },
      h('button', { class: 'btn primary', type: 'button', onclick: onStart }, 'Spielen')));
}

export function renderGames() {
  setKeyHandler(null);
  const games = (store.state && store.state.games) || {};
  const regen = best(games.regen);
  const sprint = best(games.sprint);

  const frag = document.createDocumentFragment();
  frag.appendChild(h('header', { class: 'gm-head' },
    h('h1', { text: 'Spiele' }),
    h('p', { class: 'muted', text: introText() })));
  frag.appendChild(h('div', { class: 'grid-auto gm-grid' },
    card({
      title: 'Wortregen',
      text: 'Wörter fallen von oben. Tippe sie ab, bevor sie den Boden berühren. Alle 10 Wörter wird es schneller.',
      rules: 'Du hast 3 Leben. Jedes Wort bringt Länge mal 10 mal Level Punkte.',
      record: regen ? `${nf(regen)} Punkte` : '',
      onStart: () => launch(startWortregen),
    }),
    card({
      title: 'Sprint',
      text: 'Ein kurzer Text, so schnell es geht. Du läufst gegen deinen eigenen Rekord.',
      rules: sprint
        ? 'Fehler halten dich an. Gewertet werden Anschläge pro Minute.'
        : 'Fehler halten dich an. Ohne Rekord läuft dein Gegner mit 100 Anschlägen pro Minute.',
      record: sprint ? `${nf(sprint)} Anschläge/Min` : '',
      onStart: () => launch(startSprint),
    })));
  setView(frag);
}
